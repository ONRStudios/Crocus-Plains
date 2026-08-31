/**
 * server/game/rentals.js
 * ---------------------------------------------------------------------------
 * KIRALIK BINALAR - BLOK E4
 *
 * BLOK E: "KIRALIK BINALAR:
 *          - Dis cepheleri hazir, IC MEKAN SANDBOX
 *          - Merkeze yakin = yuksek haftalik kira, cevre = ucuz
 *          - Kullanim: buyuk dukkan, lokanta, taverna, guild salonu, atolye
 *          - Kira odenmezse: bina yeniden kiraya cikar"
 *
 * IC MEKAN NEDEN "PARSEL"?
 * -------------------------
 * BLOK E2'de arazi ici sandbox'i yazdik: cit/sandik/tezgah kurma, sinir
 * kontrolu, sahiplik, doluluk siniri - hepsi PARSEL uzerinden calisiyor.
 * Kiralik binanin ic mekani da bir sandbox. Ayni isi ikinci kez yazmak yerine
 * her ic mekana bir parsel dikdortgeni koyduk (haritada, "plots" katmaninda,
 * kind="building"). Fark tek sey: bu parsel SATILMAZ. Sahibi, binanin
 * kiracisidir - kira degisince parselin sahibi de degisir.
 *
 * BOYLECE: E2'nin insa sistemi tek satir degismeden bina icinde de calisir.
 *
 * KIRA BITINCE
 * -------------
 * Bina yeniden kiraya cikar; ic mekandaki yapilar YERINDE KALIR ve yeni
 * kiraciya gecer. BLOK E "esyalar postaya gider" diyor ama posta (BLOK I)
 * henuz yok - o gelince burasi degisecek. Simdilik kirasini odemeyen
 * icerideki seyi kaybeder.
 *
 * YETKILI SUNUCU: kira, sure ve kiraci kontrolu burada; istemci sadece
 * "kiralamak istiyorum" der.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE, INTERACT_RANGE } from '../../shared/constants.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { dist } from '../../shared/movement.js';
import { setPlotObjectsDamaged } from './upkeep.js';
import { RentalSign, PlotObject } from './entities.js';
import {
  syncBuildingDefs, buildingsOfScene, buildingsOwnedBy,
  rentBuilding, extendBuilding, releaseBuilding, setPlotOwner, logTransaction,
  markBuildingDerelict, clearBuildingDerelict, setInteriorRuinsForeign, markPlotDerelict,
} from '../db/repositories.js';

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}

/** Tiled obje katmaninin adi. */
export const BUILDING_LAYER = 'buildings';

/* ==========================================================================
 * 1) HARITADAN OKUMA
 * ========================================================================== */
export function readMapBuildings(map) {
  const objeler = map.objectLayers?.[BUILDING_LAYER] || [];
  const out = [];
  for (const o of objeler) {
    const key = (o.name || '').trim();
    if (!key || !o.props.indoor) continue;
    const cx = o.width ? o.x + o.width / 2 : o.x;
    const cy = o.height ? o.y + o.height : o.y;
    out.push({
      key,
      objectId: o.id,
      indoor: o.props.indoor,
      tier: o.props.tier || 'cevre',
      /** Ic mekandaki parselin adi - kiracilik degisince sahibi de degisir. */
      plotKey: o.props.plot || `${o.props.indoor}_floor`,
      label: o.props.label || key,
      x: cx, y: cy,
      tileX: Math.floor(cx / TILE_SIZE),
      tileY: Math.floor(cy / TILE_SIZE),
    });
  }
  return out;
}

/* ==========================================================================
 * 2) ACILIS DOGRULAMASI
 * ========================================================================== */
export function validateBuildings(world) {
  const err = [];
  let toplam = 0;

  for (const scene of world.scenes.values()) {
    const list = readMapBuildings(scene.map);
    if (!list.length) continue;

    const gorulen = new Set();
    for (const b of list) {
      const yer = `${scene.id}/${b.key}`;
      if (gorulen.has(b.key)) err.push(`${yer}: ayni adli iki bina var - bina adlari BENZERSIZ olmali`);
      gorulen.add(b.key);

      const ic = world.scenes.get(b.indoor);
      if (!ic) { err.push(`${yer}: "${b.indoor}" adli ic mekan sahnesi yok (data/scenes.json)`); continue; }

      /* IC MEKAN SANDBOX OLMALI: yoksa kiraci binayi kiralar ama icine
       * hicbir sey koyamaz - kirayi neye odedigi belirsiz kalir. */
      const parsel = (ic.plots || []).find((p) => p.key === b.plotKey);
      if (!parsel) {
        err.push(`${yer}: "${b.indoor}" icinde "${b.plotKey}" adli parsel yok - ic mekan sandbox olmaz`);
      } else if (parsel.type !== 'building') {
        err.push(`${yer}: "${b.plotKey}" parseli kind="building" olmali (yoksa tapu masasinda satilik gorunur)`);
      }

      const tier = world.content.buildings.tiers[b.tier];
      if (!tier) err.push(`${yer}: bilinmeyen kira kademesi "${b.tier}" (data/buildings.json -> tiers)`);
    }
    toplam += list.length;
  }

  if (err.length) throw new Error(`KIRALIK BINA DOGRULAMA HATASI (${err.length}):\n  - ${err.join('\n  - ')}`);
  if (toplam) console.log(`[bina] ${toplam} kiralik bina dogrulandi`);
  return toplam;
}

/* ==========================================================================
 * 3) YUKLEME
 * SIRALAMA: loadPlots'tan SONRA - ic mekan parselleri bilinmeden bina
 * kiraciligi parsele baglanamaz.
 * ========================================================================== */
export function loadRentals(world) {
  const def = world.content.rentSign;

  for (const scene of world.scenes.values()) {
    const harita = readMapBuildings(scene.map);
    scene.rentals = [];
    if (!harita.length) continue;

    const sonuc = syncBuildingDefs(scene.id, harita);
    if (sonuc.kiracisiVar.length) {
      console.warn(
        `[bina] ${scene.id}: haritadan kalkmis ama KIRACISI OLAN ${sonuc.kiracisiVar.length} bina ` +
        `(${sonuc.kiracisiVar.join(', ')}).`,
      );
    }

    const satirlar = new Map(buildingsOfScene(scene.id).map((r) => [r.building_key, r]));
    for (const b of harita) {
      const r = satirlar.get(b.key);
      if (!r) continue;
      const sign = new RentalSign(def, b.x, b.y, {
        rowId: r.id, key: b.key, label: b.label, tier: b.tier,
        indoorScene: b.indoor, plotKey: b.plotKey,
        ownerId: r.owner_id, ownerName: r.owner_name, paidUntil: r.paid_until,
        derelictSince: r.derelict_since,
      });
      scene.addEntity(sign);
      scene.rentals.push(sign);
      // Kiraci varsa ic mekan parseli de onun olmali (sunucu yeniden basladi)
      syncInteriorOwner(world, sign);
    }

    const dolu = scene.rentals.filter((s) => s.ownerId).length;
    console.log(
      `[bina] ${scene.id}: ${scene.rentals.length} kiralik bina, ${dolu} kirali, ${scene.rentals.length - dolu} bos` +
      (sonuc.eklenen ? ` | ${sonuc.eklenen} yeni` : '') +
      (sonuc.degisen ? ` | ${sonuc.degisen} guncellendi` : ''),
    );
  }
}

/**
 * Ic mekan parselinin sahibini binanin kiracisina esitler.
 *
 * Bellekteki PlotObject'lerin sahibini de tazeliyoruz: E2'nin "kendi yapini
 * sokebilirsin" kurali oradan okuyor. Tazelemezsek yeni kiraci eski kiracinin
 * birakti sandigi sokemez ve sebebini anlamaz.
 */
function syncInteriorOwner(world, sign) {
  const ic = world.scenes.get(sign.indoorScene);
  if (!ic) return;
  const parsel = (ic.plots || []).find((p) => p.key === sign.plotKey);
  if (!parsel) return;

  parsel.ownerId = sign.ownerId;
  parsel.ownerName = sign.ownerName;
  setPlotOwner(ic.id, sign.plotKey, sign.ownerId);

  for (const e of ic.entities.values()) {
    if (e instanceof PlotObject && e.plotKey === sign.plotKey) {
      e.ownerId = sign.ownerId;
      e.ownerName = sign.ownerName;
    }
  }
}

/* ==========================================================================
 * 4) HER TICK: kira doldu mu?
 * ========================================================================== */
export function tickRentals(world, scene, now) {
  if (!scene.rentals?.length) return;
  const cfg = world.content.buildings;

  for (const sign of scene.rentals) {
    if (!sign.ownerId || !sign.paidUntil) continue;

    /* 1) KIRA GECIKTI -> BINA YIKINTIYA DUSER.
     * Arazi ile AYNI model (bkz. server/game/upkeep.js): kilitler tutmaz,
     * icerideki yapilar yikik gorunur, musteri degil YAGMACI girer - ama
     * bina hala kiracinindir, gelip odeyince kurtarir.
     * Eskiden burada bina dogrudan elden gidiyor ve icerideki yapilar YENI
     * KIRACIYA geciyordu; o "miras" davranisi bilerek kaldirildi. */
    if (!sign.derelictSince && now >= sign.paidUntil) {
      sign.derelictSince = now;
      markBuildingDerelict(sign.rowId, now);
      damageInterior(world, sign, true);
      console.log(`[bina] ${scene.id}/${sign.key}: kira odenmedi, YIKINTIYA dustu (${cfg.derelictMin / 1440} gun penceresi basladi)`);
      continue;
    }

    // 2) Pencere doldu -> bina yeniden kiraya cikar, yikiklar YABANCI olur
    if (sign.derelictSince && now >= sign.derelictSince + cfg.derelictMin * 60000) {
      console.log(`[bina] ${scene.id}/${sign.key}: yikinti penceresi doldu, bina yeniden kiraya cikti`);
      releaseBuilding(sign.rowId);
      sign.ownerId = null; sign.ownerName = null; sign.paidUntil = null;
      sign.derelictSince = null;
      syncInteriorOwner(world, sign);
      markInteriorRuinsForeign(world, sign);
    }
  }
}

/** Bina icindeki yapilari yikik/saglam yapar (ic mekan da bir "parsel"). */
function damageInterior(world, sign, damaged) {
  const ic = world.scenes.get(sign.indoorScene);
  const parsel = ic?.plots?.find((p) => p.key === sign.plotKey);
  if (!parsel?.id) return;
  if (damaged) markPlotDerelict(parsel.id, Date.now());
  setPlotObjectsDamaged(ic, parsel.id, damaged);
}

/**
 * Bina elden gitti: icerideki yikiklar artik YENI KIRACIYA YABANCI.
 * Tamir edemez, sadece sokup kendi duzenini kurar - "miras" hissini
 * engelleyen kural bu.
 */
function markInteriorRuinsForeign(world, sign) {
  const ic = world.scenes.get(sign.indoorScene);
  const parsel = ic?.plots?.find((p) => p.key === sign.plotKey);
  if (!parsel?.id) return;
  parsel.ruinsForeign = true;
  setInteriorRuinsForeign(parsel.id);
}

/* ==========================================================================
 * 5) TABELA
 * ========================================================================== */
export function rentalMode(sign, player) {
  if (!sign.ownerId) return 'free';
  return sign.ownerId === player.characterId ? 'own' : 'taken';
}

function rentalNet(world, sign, player) {
  const cfg = world.content.buildings;
  const tier = cfg.tiers[sign.tier] || { name: sign.tier, rent: 0 };
  const now = Date.now();
  return {
    signId: sign.id,
    key: sign.key,
    name: sign.label,
    mode: rentalMode(sign, player),
    tier: sign.tier,
    tierName: tier.name,
    tierNote: tier.note || '',
    rent: tier.rent,
    periodMin: cfg.periodMin,
    graceMin: cfg.graceMin,
    owner: sign.ownerName,
    paidIn: sign.paidUntil ? sign.paidUntil - now : null,
    coins: player.coins,
    // Kiracisi olmayan bina icin bile ic mekanin adini gonderiyoruz: oyuncu
    // "neyi kiraliyorum" diye kapidan girip bakabilsin.
    indoor: sign.indoorScene,
  };
}

export function openRental(world, scene, player, sign) {
  if (dist(player.x, player.y, sign.x, sign.y) > INTERACT_RANGE + (sign.def.interactRange ?? 0)) {
    return fail(player, ERR.TOO_FAR);
  }
  player.session.send(S2C.RENTAL, rentalNet(world, sign, player));
  return true;
}

function signAt(scene, player, signId) {
  const e = scene.entities.get(signId | 0);
  if (!(e instanceof RentalSign)) return null;
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + 14) return null;
  return e;
}

/* ==========================================================================
 * 6) KIRALAMA
 * ========================================================================== */
export function requestRent(world, scene, player, { signId }) {
  const sign = signAt(scene, player, signId);
  if (!sign) return fail(player, ERR.TOO_FAR);
  if (sign.ownerId) return fail(player, ERR.BUILDING_TAKEN);

  const cfg = world.content.buildings;
  if (buildingsOwnedBy(player.characterId).length >= cfg.maxPerCharacter) {
    return fail(player, ERR.BUILDING_LIMIT, { max: cfg.maxPerCharacter });
  }

  const tier = cfg.tiers[sign.tier];
  if (!tier) return fail(player, ERR.INVALID);
  if (player.coins < tier.rent) return fail(player, ERR.NO_COINS);

  const biter = Date.now() + cfg.periodMin * 60000;
  // YARIS KOSULU: ayni anda iki kisi kiralarsa veritabani birini reddeder
  if (!rentBuilding(sign.rowId, player.characterId, biter)) return fail(player, ERR.BUILDING_TAKEN);

  player.coins -= tier.rent;
  logTransaction({
    kind: 'building_rent', characterId: player.characterId, coins: -tier.rent,
    detail: { scene: scene.id, building: sign.key, tier: sign.tier },
  });

  sign.ownerId = player.characterId;
  sign.ownerName = player.name;
  sign.paidUntil = biter;
  syncInteriorOwner(world, sign);

  player.session.send(S2C.TOAST, {
    text: `${sign.label} senin - ${tier.rent} akce. Icini istedigin gibi kur.`, kind: 'levelup',
  });
  return openRental(world, scene, player, sign);
}

/** Kirayi bir donem daha ode - BLOK D'nin "bina kirasi" para cikisi. */
export function requestPayRent(world, scene, player, { signId }) {
  const sign = signAt(scene, player, signId);
  if (!sign) return fail(player, ERR.TOO_FAR);
  if (sign.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  const cfg = world.content.buildings;
  const tier = cfg.tiers[sign.tier];
  /* Gecikmisse ceza eklenir ama BIRIKMIS BORC istenmez (arazi ile ayni kural). */
  const yikiktiysa = !!sign.derelictSince;
  const bedel = tier.rent + (yikiktiysa ? (cfg.latePenalty || 0) : 0);
  if (player.coins < bedel) return fail(player, ERR.NO_COINS, { need: bedel });

  /* Erken oderesen sure BITISTEN itibaren uzar, "simdiden" degil - erken
   * odeyen oyuncu ceza yemesin. Kira coktan dolduysa bugunden baslar. */
  const taban = Math.max(Date.now(), sign.paidUntil || 0);
  const biter = taban + cfg.periodMin * 60000;

  player.coins -= bedel;
  extendBuilding(sign.rowId, biter);
  sign.paidUntil = biter;
  /* Bina kurtuldu ama YIKIKLAR KENDILIGINDEN DUZELMEZ - iceridekiler tek tek
   * onarilir (arazi ile ayni kural, bkz. upkeep.js). */
  if (yikiktiysa) { sign.derelictSince = null; clearBuildingDerelict(sign.rowId); }

  logTransaction({
    kind: 'building_rent', characterId: player.characterId, coins: -bedel,
    detail: { scene: scene.id, building: sign.key, renew: true, late: yikiktiysa },
  });
  player.session.send(S2C.TOAST, {
    text: yikiktiysa ? `Bina kurtarildi - ${bedel} akce. Icerideki yikiklari onarman gerek.` : `Kira odendi - ${bedel} akce.`,
    kind: yikiktiysa ? 'levelup' : 'info',
  });
  return openRental(world, scene, player, sign);
}

/** Binayi birak. Icerideki yapilar YERINDE KALIR (bkz. data/buildings.json). */
export function requestLeave(world, scene, player, { signId }) {
  const sign = signAt(scene, player, signId);
  if (!sign) return fail(player, ERR.TOO_FAR);
  if (sign.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  releaseBuilding(sign.rowId);
  sign.ownerId = null; sign.ownerName = null; sign.paidUntil = null;
  syncInteriorOwner(world, sign);

  player.session.send(S2C.TOAST, {
    text: `${sign.label} birakildi - iceride biraktigin her sey orada kaldi.`, kind: 'warn',
  });
  return openRental(world, scene, player, sign);
}

/** Etkilesim dagiticisindan gelen giris. */
export function interactRental(world, scene, player, sign) {
  return openRental(world, scene, player, sign);
}
