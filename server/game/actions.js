/**
 * server/game/actions.js
 * ---------------------------------------------------------------------------
 * OYUNCU EYLEMLERI - hepsi SUNUCUDA dogrulanir.
 *
 * Istemci "su agaci kesmek istiyorum" der. Mesafeyi, aleti, ugras seviyesini,
 * envanter yerini, sureyi ve dusen esyayi SUNUCU belirler. Istemciden gelen
 * hicbir sayi (hasar, miktar, sure, konum) dikkate alinmaz.
 * ---------------------------------------------------------------------------
 */
import { INTERACT_RANGE, ENTITY, EQUIP_SLOTS } from '../../shared/constants.js';
import { gatherDuration, craftDuration, bonusYieldChance, mitigate, saldiriMenzili, uzaktanVurur } from '../../shared/formulas.js';
import { dist } from '../../shared/movement.js';
import { istasyonUzakligi, istasyonMenzili } from '../../shared/stations.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { ResourceNode, Mob, Npc, Station, PlotObject, MarketStall, RentalSign, stationKeyOf } from './entities.js';
import { logTransaction } from '../db/repositories.js';
import { openTravel } from './travel.js';
import { sellPriceOf } from './shop.js';
import { applyEffect, tickEffects } from './effects.js';
import { stationFee, repairQuote, repairMainhand } from './economy.js';
import { openLandOffice } from './plots.js';
import { interactBuild } from './build.js';
import { openCorpse } from './corpse.js';
import { lesiCikar } from './izSurme.js';
import { interactFarm, fillBucket } from './farm.js';
import { interactStall } from './market.js';
import { interactRental } from './rentals.js';
import { gotur, meydan } from './uyanma.js';
import { korumaBitir } from './varis.js';
import {
  rollQuality, masteryScore, hasQuality, qualifiedName, qualityOf, statMultiplier, DEFAULT_QUALITY,
} from '../../shared/quality.js';

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}

function inRange(player, target, extra = 0) {
  return dist(player.x, player.y, target.x, target.y) <= INTERACT_RANGE + extra;
}

/* ==========================================================================
 * ETKILESIM DAGITICI
 * ========================================================================== */
/**
 * SALDIRI - sadece vurur, baska hicbir sey yapmaz.
 *
 * Olu canliya vurmak sessizce yok sayilir: oyuncu son vurusu yapmis ve
 * tusa bir kez fazla basmistir. Hata mesaji vermek gurultu olurdu.
 */
export function handleAttack(scene, player, { targetId }) {
  korumaBitir(player);                    // eylem varis korumasini bitirir (varis.js)
  const target = scene.entities.get(targetId | 0);
  if (!(target instanceof Mob)) return fail(player, ERR.NOT_FOUND);
  if (!target.isAlive()) return true;
  return attackMob(scene, player, target);
}

export function handleInteract(scene, player, { targetId }) {
  korumaBitir(player);                    // toplama, les acma ve diger E eylemleri
  const target = scene.entities.get(targetId | 0);
  if (!target) return fail(player, ERR.NOT_FOUND);

  if (target instanceof ResourceNode) return startGather(scene, player, target);
  /**
   * CANLI YARATIGA ETKILESIM YOK - SALDIRI AYRI TUSTA (BLOK T1).
   *
   * Eskiden E (ve fareyle tiklama) canli bir yaratiga denk gelince
   * attackMob'a dusuyordu: yani saldirinin IKI ayri tusu vardi. Sandigi
   * acmak isteyen oyuncu yanindaki domuza vuruyordu.
   *
   * Olu yaratik hala etkilesimdir: vurmak degil YAGMALAMAK. Ayni tus,
   * hedefin durumuna gore baska is degil - artik tek is.
   */
  if (target instanceof Mob) {
    if (!target.isAlive()) return openCorpse(scene, player, target);
    return fail(player, ERR.INVALID, { message: 'Saldırmak için Boşluk tuşu.' });
  }
  if (target instanceof Npc) return talkToNpc(scene, player, target);
  if (target instanceof Station) return openStation(scene, player, target);
  /* ARAZI YAPISI (BLOK E2). Uretim istasyonu ise sehirdeki tezgahla AYNI
   * menuyu acar - "arazimdeki ors calismiyor" olmasin. Gerisi (kapi, sandik,
   * dekor) build.js'in isi. */
  if (target instanceof PlotObject) {
    if (target.def.kind === 'station') return openStation(scene, player, target);
    // TARLA: ne olacagi tarlanin haline bagli (ek / sula / topla / kaldir)
    if (target.def.kind === 'farm') return interactFarm(scene.world, scene, player, target);
    return interactBuild(scene.world, scene, player, target);
  }
  // PAZAR STANDI (BLOK E3): bos ise kiralik, doluysa satis ya da yagma
  if (target instanceof MarketStall) return interactStall(scene.world, scene, player, target);
  // KIRALIK BINA TABELASI (BLOK E4)
  if (target instanceof RentalSign) return interactRental(scene.world, scene, player, target);
  if (target.type === ENTITY.DROP) return pickupDrop(scene, player, target);
  return fail(player, ERR.INVALID);
}

/* ==========================================================================
 * TOPLAMA
 * ========================================================================== */
export function startGather(scene, player, node) {
  const def = node.def;

  if (player.action) return fail(player, ERR.BUSY);
  if (node.state !== 'full') return fail(player, ERR.DEPLETED);
  if (!inRange(player, node, 6)) return fail(player, ERR.TOO_FAR);
  if (node.gatheredBy && node.gatheredBy !== player.id) return fail(player, ERR.BUSY);

  const level = player.skills.level(def.skill);
  if (level < (def.reqLevel ?? 1)) {
    return fail(player, ERR.LOW_LEVEL, { need: def.reqLevel, skill: def.skill });
  }

  // Alet cantadaysa kendiliginden ele alinir; hic yoksa is reddedilir.
  let toolPower = 0;
  if (def.tool) {
    const t = player.inventory.ensureTool(def.tool);
    if (t.power < 0) return fail(player, ERR.NO_TOOL, { tool: def.tool });
    toolPower = t.power;
    if (t.equipped) {
      player.dirtyInventory = true;
      player.refreshVitals();               // elde alet degisti -> statlar tazelensin
      const toolName = scene.content.item(player.inventory.equip.mainhand.item)?.name ?? def.tool;
      player.session.send(S2C.TOAST, { text: `${toolName} eline alındı`, kind: 'info' });
    }
  }

  const primary = def.yields?.[0]?.item;
  if (primary && player.inventory.spaceFor(primary, 1) < 1) return fail(player, ERR.NO_SPACE);

  // Toplama hizi: ekipman + AKTIF ETKILER (ac oyuncu yavas toplar - BLOK C)
  const ms = gatherDuration(def.gatherMs, level, toolPower, player.cachedStats.gatherSpeed);
  const now = Date.now();

  node.gatheredBy = player.id;
  player.facing = facingToward(player, node);
  player.action = {
    kind: 'gather',
    targetId: node.id,
    startedAt: now,
    endsAt: now + ms,
    repeat: true,
    onComplete: completeGather,
  };
  player.session.send(S2C.PROGRESS, {
    active: true, kind: 'gather', targetId: node.id,
    startedAt: now, endsAt: now + ms, label: def.name,
  });
  return true;
}

function completeGather(scene, player, action) {
  const node = scene.entities.get(action.targetId);
  player.action = null;

  if (!(node instanceof ResourceNode) || node.state !== 'full') {
    player.session.send(S2C.PROGRESS, { active: false });
    return;
  }
  if (!inRange(player, node, 8)) {
    node.gatheredBy = null;
    player.session.send(S2C.PROGRESS, { active: false });
    return fail(player, ERR.TOO_FAR);
  }

  const def = node.def;
  const level = player.skills.level(def.skill);
  const bonus = bonusYieldChance(level, def.reqLevel ?? 1);
  const gained = [];

  for (const y of def.yields || []) {
    if (Math.random() > (y.chance ?? 1)) continue;
    let qty = y.min + Math.floor(Math.random() * (y.max - y.min + 1));
    if (Math.random() < bonus) qty += 1;
    if (qty <= 0) continue;

    const left = player.inventory.add(y.item, qty);
    if (left > 0) scene.spawnDrop(y.item, left, player.x, player.y, player.characterId);
    gained.push({ item: y.item, qty });
    logTransaction({ kind: 'gather', characterId: player.characterId, itemId: y.item, qty, detail: { node: def.id } });
  }

  // XP
  const xp = player.skills.grantScaled(def.skill, def.xp, def.reqLevel ?? 1);
  if (xp) {
    player.session.send(S2C.XP, xp);
    if (xp.levelUp) {
      player.session.send(S2C.TOAST, {
        text: `${scene.content.skills[def.skill].name} seviye ${xp.level}!`, kind: 'levelup',
      });
    }
    player.dirtySkills = true;
  }

  // Alet asinmasi
  if (def.tool && player.inventory.wearMainhand(1)) {
    player.session.send(S2C.TOAST, { text: 'Aletin kırıldı!', kind: 'warn' });
  }

  player.dirtyInventory = true;
  player.session.send(S2C.TOAST, {
    text: gained.map((g) => `+${g.qty} ${scene.content.item(g.item)?.name ?? g.item}`).join(', '),
    kind: 'loot',
  });

  const depleted = node.consume();
  node.gatheredBy = null;
  player.session.send(S2C.PROGRESS, { active: false });

  // Otomatik tekrar: node hala doluysa ve oyuncu yerinden kalkmadiysa devam
  if (!depleted && action.repeat && !player.moving) startGather(scene, player, node);
}

/* ==========================================================================
 * SAVAS  (zorunlu degil - isteyen hic dovusmeden oynayabilir)
 * ========================================================================== */
export function attackMob(scene, player, mob) {
  if (!mob.isAlive()) return fail(player, ERR.NOT_FOUND);

  const now = Date.now();
  if (now < player.attackReadyAt) return false;

  const mainDef = player.inventory.equippedDefs().mainhand;
  const attackMs = mainDef?.stats?.attackMs ?? 1000;
  const skillId = mainDef?.skill ?? 'one_handed';

  if (dist(player.x, player.y, mob.x, mob.y) > saldiriMenzili(mainDef)) return fail(player, ERR.TOO_FAR);
  // Canavar citin arkasindan isiramiyor (scene._mobAttack); oyuncu da kilicla vuramaz, yoksa cit bedava av olur
  // Ok ve buyu citin ustunden gecer ama duvardan gecmez
  if (uzaktanVurur(mainDef) ? !scene.goruyor(player, mob) : scene.collider.siperVar(player.x, player.y, mob.x, mob.y)) {
    return fail(player, ERR.BLOCKED, { message: 'Arada engel var.' });
  }
  // Hedefine varamadan donen bas canavar: ok ve bekleme suresi harcanmaz
  if (mob.dokunulmaz) return fail(player, ERR.UNREACHABLE);

  /* YAY OK ISTER (BLOK V). Ok item'i bastan beri vardi ama hicbir sey
   * yapmiyordu: uretiliyor, kusaniliyor, atilmiyordu. Kontrol MENZILDEN
   * SONRA: uzaktaki bir hedefe bosuna basan oyuncunun oku eksilmesin. */
  let okBitti = false;
  if (skillId === 'archery') {
    if (!player.inventory.consumeAmmo()) return fail(player, ERR.NO_AMMO);
    player.dirtyInventory = true;
    okBitti = !player.inventory.equip.offhand;      // eldeki son ok gitti
  }

  if (player.action) scene.cancelAction(player, 'attack');

  player.facing = facingToward(player, mob);
  player.attackReadyAt = now + attackMs;
  /* Vuran da dovuse girmis sayilir: kacarken degil, KACTIKTAN SONRA
   * iyilesirsin. Hasar alan taraf icin ayni cagri scene._mobAttack'te. */
  scene.markCombat(player, now);
  // Ok ya da buyu gorunsun; hasar beklemez, asagida hemen islenir
  if (uzaktanVurur(mainDef)) scene.mermiUcur(player, mob, mainDef.projectile);

  /* Hasar KARAKTER PENCERESINDEKI sayidan gelir (shared/stats.js): silah +
   * o silahin ugras seviyesi + aktif etkiler. Buradaki tek fark hedefin zirhi.
   * Boylece "pencerede 9 yaziyor ama 4 vuruyor" durumu olmaz. */
  const buyuSilahi = mainDef?.skill === 'magic';
  let ham = buyuSilahi ? player.cachedStats.magicDamage : player.cachedStats.physicalDamage;

  /* DEMIRCILIK PASIFI: kendi dovdugun celigi tanirsin. Sadece YAKIN
   * DOVUSTE - yay ve asa demircinin isi degil. Pasif hasarin USTUNE
   * biner, karakter penceresindeki sayiyi degistirmez (pasifler etki
   * listesine girmez; ugras menusunde gorunur). */
  if (!buyuSilahi && mainDef?.skill !== 'archery') {
    const zam = player.passiveOf('melee_damage');
    if (zam > 0) ham = ham * (1 + zam / 100);
  }
  const dmg = mitigate(ham, mob.def.armor ?? 0);
  mob.hp -= dmg;
  /* Tepki MIZACA gore degisir (BLOK F): agresif ve notr karsilik verir,
   * korkak kacar. Karari mob'un kendisi verir - burada "chase" yazsaydik
   * her yeni huy icin savas kodunu da degistirmek gerekirdi.
   * Suru OLUMDEN ONCE cagrilir: tek vurusta olen kurdun esleri de doner. */
  if (mob.provoke(player.id, now)) scene.suruUyar(mob);

  scene.broadcastNear(mob.x, mob.y, S2C.TOAST, { text: `${mob.def.name}: -${dmg}`, kind: 'hit', x: mob.x, y: mob.y });

  if (mob.hp <= 0) {
    mob.hp = 0;
    mob.deadUntil = now + (mob.def.respawnMs ?? 60000);
    mob.ai = 'dead';
    mob.targetId = null;
    // Les yol kesmesin: engel kalkmazsa oldurdugun yerde gorunmez bir duvar kalir
    scene.refreshBlocker(mob);
    lesiCikar(scene, mob, player);

    /* GANIMET LESIN ICINDE KALIR - yere savrulmaz.
     * Once yere dusuyordu; cantasi dolu oyuncu ganimetini kaybediyordu ve
     * dusen esyanin bir omru vardi. Leste beklerse oyuncu cantasini
     * bosaltip donebilir, ve ne dustugunu tek tek gorup secebilir.
     *
     * Sans hesabi degismedi: her satir kendi %sansi ve min-max adediyle
     * ayri ayri atilir - ayni canliyi iki kez oldurup ayni seyi almazsin. */
    mob.corpseLoot = [];
    /* GANIMET HAKKI ILK VURANIN - oldurucu darbeyi indirenin degil.
     * Ilk vuran ayrilmissa (sahneden cikmis) hak oldurene kalir; ganimet
     * kimsenin olmamasindansa birinin olsun. */
    const ilkVuran = mob.firstHitBy != null ? scene.entities.get(mob.firstHitBy) : null;
    mob.lootOwnerId = ilkVuran?.characterId ?? player.characterId;
    mob.corpseAt = now;
    for (const l of mob.def.loot || []) {
      if (l.skill && player.skills.level(l.skill) < 1) continue;
      if (Math.random() > (l.chance ?? 1)) continue;
      const qty = l.min + Math.floor(Math.random() * (l.max - l.min + 1));
      if (qty <= 0) continue;
      mob.corpseLoot.push({ item: l.item, qty });
      /* Nadir dropun "AN"i olmali: sirasi gelmis bir bildirim degil, ayri bir
       * ses ve ayri bir renk. Esik veride: rare:true, ya da cok dusuk sans. */
      if (l.rare === true || (l.chance ?? 1) <= 0.05) {
        const ad = scene.content.item(l.item)?.name ?? l.item;
        player.session.send(S2C.TOAST, { text: `NADİR BULUŞ: ${ad} x${qty}`, kind: 'rare' });
      }
    }
    /* XP'YI SILAH BELIRLER, MOB DEGIL.
     *
     * Once "mob.def.xpSkill || skillId" idi: kargayi kilicla oldurunce
     * OKCULUK kazaniyordun, cunku karganin tanimi oyle diyordu. Salladigin
     * seyde ustalasirsin - mob'un ne oldugu bunu degistirmez. */
    const xp = player.skills.grantScaled(skillId, mob.def.xp, 1);
    if (xp) { player.session.send(S2C.XP, xp); player.dirtySkills = true; }
  }

  /* Son ok da gitti: sol el bosaldi, statlar tazelensin. VURUSTAN SONRA -
   * o vurus okun hasarini almali, sonraki vurus almamali. */
  if (okBitti) {
    player.refreshVitals();
    player.session.send(S2C.TOAST, { text: 'Okun kalmadı.', kind: 'warn' });
  }
  return true;
}

/* ==========================================================================
 * NPC / ISTASYON
 * ========================================================================== */
/**
 * Diyalog dugumunu yollar ve OYUNCUNUN NEREDE OLDUGUNU sunucuda tutar.
 *
 * Eskiden secim her zaman KOK dugume gore yorumlaniyordu: "goto" ile alt
 * dugume inince oyuncunun tikladigi 2. secenek, kokun 2. secenegi sanilirdi.
 * Cok adimli diyaloglar (ve onarim gibi sunucunun URETTIGI dugumler) bu
 * yuzden yanlis calisiyordu. Artik acik dugumun secenekleri burada duruyor.
 */
function sendDialog(player, npc, node, extra = {}) {
  player.dialog = node ? { npcId: npc.id, options: node.options || [] } : null;
  player.session.send(S2C.DIALOG, {
    npcId: npc.id, npcKind: npc.def.id, name: npc.def.name, node, ...extra,
  });
  return true;
}

export function talkToNpc(scene, player, npc) {
  if (!inRange(player, npc, 4)) return fail(player, ERR.TOO_FAR);
  const dialog = npc.def.dialog;
  if (!dialog) return fail(player, ERR.INVALID);
  return sendDialog(player, npc, dialog.root, { hasShop: !!npc.def.shop });
}

export function handleDialog(scene, player, { npcId, option }) {
  const npc = scene.entities.get(npcId | 0);
  if (!(npc instanceof Npc)) return fail(player, ERR.NOT_FOUND);
  if (!inRange(player, npc, 8)) return fail(player, ERR.TOO_FAR);

  const dialog = npc.def.dialog || {};
  // ANTI-CHEAT: secenek listesi SUNUCUDA acik olan dugumden gelir; istemci
  // "su dugumdeyim" diyemez, sadece kacinci secenege bastigini soyler.
  const acik = player.dialog?.npcId === npc.id ? player.dialog.options : dialog.root?.options;
  const opt = acik?.[option | 0];
  if (!opt) { player.dialog = null; player.session.send(S2C.DIALOG, { npcId, node: null }); return true; }

  if (opt.action === 'open_shop' && npc.def.shop) {
    const { sells = [], buys, buysAnyTier } = npc.def.shop;
    // Fiyatlari SUNUCU hesaplar - istemci tahmin etmesin diye alis fiyati da gonderilir
    player.session.send(S2C.SHOP, {
      npcId, npcKind: npc.def.id, name: npc.def.name,
      sells,
      buys: (buys || []).map((id) => ({ item: id, price: sellPriceOf(scene.content, id) })),
      // Listesi olmayip her seyi alan dukkan (gezgin tuccar): satirlari istemci cantadan kurar
      ...(!buys && buysAnyTier && { buysAny: true }),
    });
    player.dialog = null;
    return true;
  }
  /* TAPU MASASI (BLOK E1 - para cikisi)
   * "Bedel: sehir merkezinden tek seferlik, dusuk ucret." Masa Kale'nin
   * icinde; bos parselleri ve sartlari sunucu listeler. */
  if (opt.action === 'land_office') {
    return openLandOffice(scene.world, scene, player, npc);
  }

  if (opt.action === 'open_skills') {
    player.session.send(S2C.SKILLS, { lines: player.skills.toNet(), open: true });
    return true;
  }

  /* ONARIM (BLOK D - para cikisi)
   * Once TEKLIF verilir (ne kadar yipranmis, kaca onarilir), oyuncu onaylarsa
   * ucret alinir. Fiyati sunucu hesaplar; istemci sadece gosterir. */
  if (opt.action === 'repair_quote') {
    const teklif = repairQuote(scene.content, player.inventory.equip.mainhand);
    const node = teklif
      ? {
        text: `${teklif.name} epey yıpranmış. ${teklif.cost} akçeye yenisi gibi yaparım.`,
        options: [
          { text: `Onar (${teklif.cost} akçe)`, action: 'repair' },
          { text: 'Sonra uğrarım.', goto: null },
        ],
      }
      : {
        text: 'Elindekine bakayım... Bunda onaracak bir şey yok. Yıpranınca gel.',
        options: [{ text: 'Peki.', goto: null }],
      };
    return sendDialog(player, npc, node);
  }

  if (opt.action === 'repair') {
    const sonuc = repairMainhand(scene.content, player);
    if (!sonuc.ok && sonuc.reason === 'akce') return fail(player, ERR.NO_COINS);
    const node = sonuc.ok
      ? { text: `${sonuc.name} tamam. ${sonuc.cost} akçe.`, options: [{ text: 'Sağ ol usta.', goto: null }] }
      : { text: 'Onaracak bir şey yok.', options: [{ text: 'Peki.', goto: null }] };
    return sendDialog(player, npc, node);
  }

  // Duz gecis: "goto" ile bir alt dugume in (yoksa konusma biter)
  const next = opt.goto ? dialog[opt.goto] : null;
  return sendDialog(player, npc, next);
}

export function openStation(scene, player, station) {
  /* MENZIL: sehirdeki istasyon kendi "interactRange"ini yazar (28). ARAZIYE
   * KURULAN yapida oyle bir alan yok - orada 8 varsayiliyor, tipki kapinin
   * ve sandigin kullandigi deger gibi (build.js). Onceden 0 dusuyordu: tezgah
   * istemcide 36 px'den "E ile ac" diye isaretleniyor ama sunucu 28 px'in
   * disini reddediyordu. Iki taraf ayni mesafeyi konusmali.
   * "boxRange" yazan istasyonda (atli araba) kural istemciyle ortak: shared/stations.js. */
  if (istasyonUzakligi(player.x, player.y, station.x, station.y, station.def)
    > istasyonMenzili(station.def, INTERACT_RANGE + (station.def.interactRange ?? 8))) return fail(player, ERR.TOO_FAR);

  // ULASIM DURAGI: uretim istasyonu degil. Menusu tarif degil, sefer gosterir.
  if (station.def.travel) return openTravel(scene.world, scene, player, station);

  // KUYU: elindeki kovayi doldurur. Tarim suyunun tek kaynagi.
  if (station.def.station === 'well') return fillBucket(scene.world, player);

  /* DUNYA TABELASI: metni VERIDE, degismez. Arazi tabelasindan tek farki
   * bu - orada metni sahibi yazar (build.js -> requestSignSet). Ikisi de
   * ayni pencereyi acar, oyuncu icin fark yok. */
  if (station.def.sign) {
    player.session.send(S2C.SIGN, {
      targetId: station.id,
      title: station.def.name,
      text: station.def.sign,
      canEdit: false,
      owner: null,
    });
    return true;
  }

  // Anahtar haritadaki Station'dan da, arazine kurdugun yapidan da gelebilir
  const stationKey = stationKeyOf(station);
  if (!stationKey) {
    player.session.send(S2C.TOAST, { text: station.def.name, kind: 'info' });
    return true;
  }
  const recipes = scene.content.recipeList.filter((r) => r.station === stationKey).map((r) => r.id);
  player.session.send(S2C.TOAST, { text: `${station.def.name} açıldı`, kind: 'info' });
  player.session.send(S2C.PROGRESS, { active: false });
  player.session.send(S2C.STATION, { stationId: station.id, station: stationKey, name: station.def.name, recipes });
  return true;
}

export function pickupDrop(scene, player, drop) {
  if (!inRange(player, drop, 0)) return fail(player, ERR.TOO_FAR);

  /* AKCE CANTAYA GIRMEZ. Yerde bir esya gibi gorunur ama alinca dogrudan
   * cuzdana eklenir - envanterde yer kaplamaz, slot doluysa bile alinir. */
  if (scene.content.isCurrency(drop.item)) {
    player.coins += drop.qty;
    player.session.send(S2C.TOAST, { text: `+${drop.qty} akçe`, kind: 'loot' });
    logTransaction({ kind: 'pickup_coin', characterId: player.characterId, coins: drop.qty });
    scene.removeEntity(drop);
    return true;
  }

  const left = player.inventory.add(drop.item, drop.qty);
  if (left === drop.qty) return fail(player, ERR.NO_SPACE);
  drop.qty = left;
  player.dirtyInventory = true;
  if (drop.qty <= 0) scene.removeEntity(drop);
  return true;
}

/* ==========================================================================
 * URETIM (CRAFT)
 * ========================================================================== */
export function handleCraft(scene, player, { recipeId }) {
  if (player.action) return fail(player, ERR.BUSY);

  const recipe = scene.content.recipe(String(recipeId || ''));
  if (!recipe) return fail(player, ERR.NOT_FOUND);

  const level = player.skills.level(recipe.skill);
  if (level < (recipe.reqLevel ?? 1)) return fail(player, ERR.LOW_LEVEL, { need: recipe.reqLevel, skill: recipe.skill });

  /* Istasyon yakinliği - SUNUCU kontrol eder.
   * Istasyonun KENDISINI buluyoruz cunku ucret ona bagli: sehirdeki ortak
   * tezgah paralidir, ARAZINE KURDUGUN bedavadir (BLOK E). */
  let istasyon = null;
  if (recipe.station) {
    istasyon = scene.entitiesNear(player.x, player.y, INTERACT_RANGE + 12)
      .find((e) => stationKeyOf(e) === recipe.station) || null;
    if (!istasyon) return fail(player, ERR.NO_STATION, { station: recipe.station });
  }

  if (!player.inventory.hasAll(recipe.inputs || [])) return fail(player, ERR.MISSING_ITEMS);

  for (const o of recipe.outputs || []) {
    if (player.inventory.spaceFor(o.item, o.qty) < o.qty) return fail(player, ERR.NO_SPACE);
  }

  /* ISTASYON UCRETI (BLOK D - para cikisi)
   * Sehirdeki ORTAK tezgah bedava degil. Elde yapilan tarifler her zaman
   * bedavadir; ucret data/stations.json -> "fee". Malzemeyle ayni kural:
   * baslarken alinir, iptal edersen geri verilir. */
  const ucret = stationFee(scene.content, recipe, istasyon);
  if (ucret > 0 && player.coins < ucret) return fail(player, ERR.NO_COINS);

  // ANTI-DUPE: malzemeler BASLARKEN alinir, iptal edilirse geri verilir.
  player.inventory.removeAll(recipe.inputs || []);
  player.dirtyInventory = true;
  if (ucret > 0) {
    player.coins -= ucret;
    logTransaction({
      kind: 'station_fee', characterId: player.characterId,
      coins: -ucret, detail: { recipe: recipe.id, station: recipe.station },
    });
  }

  // URETIM hizi uretim bonusundan gelir (eskiden yanlislikla toplama bonusu okunuyordu)
  const ms = craftDuration(recipe.timeMs, level, player.cachedStats.craftSpeed);
  const now = Date.now();

  player.action = {
    kind: 'craft',
    recipeId: recipe.id,
    refund: recipe.inputs || [],
    refundCoins: ucret,                    // iptal edilirse istasyon ucreti de geri
    startedAt: now,
    endsAt: now + ms,
    onComplete: completeCraft,
  };
  player.session.send(S2C.PROGRESS, {
    active: true, kind: 'craft', recipeId: recipe.id,
    startedAt: now, endsAt: now + ms, label: recipe.name,
  });
  return true;
}

function completeCraft(scene, player, action) {
  const recipe = scene.content.recipe(action.recipeId);
  player.action = null;
  if (!recipe) return;

  /* KALITE ZARI (BLOK D)
   * "Ayni tarif, crafter seviyesine gore farkli kalitede cikar."
   * Ustalik = seviye farki + ekipman/buff kalite bonusu. Zari SUNUCU atar;
   * istemci tarif satirinda sadece IHTIMALI onizler.
   * Hammadde ve tohum kalitesizdir (bkz. shared/quality.js -> hasQuality). */
  const tiers = scene.content.qualityTiers;
  const ustalik = masteryScore(
    player.skills.level(recipe.skill), recipe.reqLevel ?? 1, player.cachedStats.craftQuality,
  );
  const kaliteler = [];

  for (const o of recipe.outputs || []) {
    const def = scene.content.item(o.item);
    let meta = null;
    if (hasQuality(def)) {
      const q = rollQuality(tiers, ustalik);
      if (q !== DEFAULT_QUALITY) meta = { q };
      kaliteler.push(q);
    }
    const left = player.inventory.add(o.item, o.qty, meta);
    if (left > 0) scene.spawnDrop(o.item, left, player.x, player.y, player.characterId);
    logTransaction({
      kind: 'craft', characterId: player.characterId, itemId: o.item, qty: o.qty,
      detail: { recipe: recipe.id, quality: kaliteler[kaliteler.length - 1] ?? null },
    });
  }

  const xp = player.skills.grantScaled(recipe.skill, recipe.xp, recipe.reqLevel ?? 1);
  if (xp) {
    player.session.send(S2C.XP, xp);
    if (xp.levelUp) {
      player.session.send(S2C.TOAST, { text: `${scene.content.skills[recipe.skill].name} seviye ${xp.level}!`, kind: 'levelup' });
    }
    player.dirtySkills = true;
  }

  player.dirtyInventory = true;
  player.session.send(S2C.PROGRESS, { active: false });

  // Kalite bildirimde de gorunsun: "+1 Usta isi Bakir Balta"
  const metin = recipe.outputs.map((o, i) => {
    const ad = scene.content.item(o.item)?.name ?? o.item;
    const q = kaliteler[i];
    return `+${o.qty} ${q ? qualifiedName(tiers, ad, { q }) : ad}`;
  }).join(', ');
  /**
   * SEVINILECEK BIR SEY CIKTI MI? Bildirim o zaman "seviye atladin" tonunda
   * gider. Eskiden kademe kimlikleri buraya YAZILIYDI ('master', 'exquisite');
   * kademe merdiveni degisince kod sessizce yanlis calisirdi - hicbir test
   * kalmaz, sadece kutlama kaybolurdu.
   *
   * Artik kimlik degil SIRA soruluyor: varsayilanin (Siradan) uzerinden iki
   * basamak ve otesi. Yeni kademe eklense de kural kendiliginden dogru kalir.
   */
  const sira = tiers.map((t) => t.id);
  const esik = sira.indexOf(scene.content.defaultQuality) + 2;
  const enIyi = kaliteler.some((q) => q && sira.indexOf(q) >= esik);
  player.session.send(S2C.TOAST, { text: metin, kind: enIyi ? 'levelup' : 'craft' });
}

/* ==========================================================================
 * ENVANTER ISLEMLERI
 * ========================================================================== */
export function handleMoveItem(scene, player, { from, to }) {
  if (player.inventory.move(from | 0, to | 0)) player.dirtyInventory = true;
  else player.dirtyInventory = true;   // istemciyi yine de senkronla
  return true;
}

export function handleDropItem(scene, player, { slot, qty }) {
  const taken = player.inventory.removeFromSlot(slot | 0, Math.max(1, qty | 0));
  if (!taken) return fail(player, ERR.INVALID);
  // Baktigin yone, bir tile onune birak; 3 sn boyunca otomatik toplanmaz
  const off = { down: [0, 14], up: [0, -10], left: [-14, 0], right: [14, 0] }[player.facing] || [0, 14];
  scene.spawnDrop(taken.item, taken.qty, player.x + off[0], player.y + off[1], player.characterId, 3000);
  player.dirtyInventory = true;
  logTransaction({ kind: 'drop', characterId: player.characterId, itemId: taken.item, qty: taken.qty });
  return true;
}

export function handleEquip(scene, player, { slot }) {
  /* IKI ELLI SILAH: sol el kapalidir. Reddi AYRI bir hata olarak soylemek
   * gerekiyor - "Gecersiz istek" diyen bir pencere oyuncuya bir sey
   * ogretmez, o kalkanin neden takilmadigini merak eder. */
  const def = scene.content.item(player.inventory.slots[slot | 0]?.item);
  if (def?.equip === 'offhand'
    && scene.content.item(player.inventory.equip.mainhand?.item)?.twoHanded) {
    return fail(player, ERR.TWO_HANDED);
  }

  const equipped = player.inventory.equipFromSlot(slot | 0);
  if (!equipped) return fail(player, ERR.INVALID);
  player.dirtyInventory = true;
  player.refreshVitals();                  // zirh/silah degisti -> statlar hemen
  return true;
}

export function handleUnequip(scene, player, { equipSlot }) {
  if (!EQUIP_SLOTS.includes(equipSlot)) return fail(player, ERR.INVALID);
  // Sirt cantasi cikarilinca acilmis slotlar kilitlenir - once bosaltilmali
  if (equipSlot === 'back' && !player.inventory.canRemoveBack()) {
    return fail(player, ERR.NO_SPACE, { message: 'Önce çantanın açtığı fazladan slotları boşalt.' });
  }
  if (!player.inventory.unequip(equipSlot)) return fail(player, ERR.NO_SPACE);
  player.dirtyInventory = true;
  player.refreshVitals();
  return true;
}

export function handleUseItem(scene, player, { slot }) {
  korumaBitir(player);                    // tomardan ONCE: sicrama korumayi yeniden verir
  const s = player.inventory.slots[slot | 0];
  if (!s) return fail(player, ERR.INVALID);
  const def = scene.content.item(s.item);
  if (!def) return fail(player, ERR.NOT_FOUND);

  // Giyilebilir -> kusan
  if (def.equip) return handleEquip(scene, player, { slot });

  const eff = def.food || def.use;
  if (!eff && !def.buff) return fail(player, ERR.INVALID);

  // DONUS TOMARI: her yerden kasaba meydanina. Once yolculuk siraya girer, sonra tomar harcanir
  if (eff?.recall && !gotur(scene, player, meydan(scene.world), 'recall')) return false;

  /* KALITE TUKETILEBILIRDE DE ISLER (BLOK D):
   * usta isi bir guvec daha cok doyurur, saheser bir iksir daha cok can verir,
   * buff'i da daha uzun surer. Carpan itemin KENDI ornegininkidir. */
  const tiers = scene.content.qualityTiers;
  const q = qualityOf(s.meta);
  const k = statMultiplier(tiers, q);
  const olcek = (v) => Math.round((v || 0) * k);

  if (eff?.hp) player.hp = Math.min(player.maxHp, player.hp + olcek(eff.hp));
  if (eff?.stamina) player.stamina = Math.min(player.maxStamina, player.stamina + olcek(eff.stamina));
  if (eff?.hunger) player.hunger = Math.min(player.maxHunger, player.hunger + olcek(eff.hunger));

  player.inventory.removeFromSlot(slot | 0, 1);
  player.dirtyInventory = true;
  player.session.send(S2C.TOAST, {
    text: `${qualifiedName(tiers, def.name, s.meta)} kullanıldı`, kind: 'use',
  });

  /* BLOK C - IHTIYAC SISTEMI
   * "Yemek bunlari doldurur, BAZILARI GECICI BUFF verir."
   * Hangi yemegin ne verdigi data/items.json -> "buff" alanindadir; icki de
   * ayni yoldan gecer (bir tane cakirkeyif, ikincisi sarhos eder). */
  if (def.buff?.id) {
    const sure = def.buff.durationMs ? Math.round(def.buff.durationMs * k) : null;
    applyEffect(player, scene.content, def.buff.id, sure);
  }

  // Karnin doymasi aclik cezasini ANINDA kaldirsin - bir sonraki tick'i bekleme
  tickEffects(player, scene.content);
  return true;
}

/* ==========================================================================
 * YARDIMCI
 * ========================================================================== */
function facingToward(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'down' : 'up';
  return dx > 0 ? 'right' : 'left';
}
