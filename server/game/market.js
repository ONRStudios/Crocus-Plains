/**
 * server/game/market.js
 * ---------------------------------------------------------------------------
 * PAZAR STANDLARI - BLOK E3
 *
 * BLOK E: "PAZAR MEYDANI:
 *          - Standlar HAZIR ve BOS olarak dunyada durmali
 *          - Stand basina ~10 farkli item cesidi
 *          - Cok dusuk kira, biraktigin an biter
 *          - KURAL: satis icin standin BASINDA DURMAK zorunludur
 *          - Esyani toplamadan cikarsan -> stantta kalir -> CALINABILIR"
 *
 * BU DORT CUMLE TEK BIR MEKANIGE BAGLANIYOR
 * ------------------------------------------
 * Her tick "kiraci tezgahin basinda mi?" diye bakiyoruz. Cevap:
 *   EVET -> stant ACIK: baskalari satin alabilir
 *   HAYIR -> stant SAHIPSIZ: tezgahtaki mal CALINABILIR
 * Yani "basinda durma zorunlulugu" ile "toplamadan cikarsan calinir" ayni
 * gercegin iki yuzu. Ayri bir "hirsizlik" sistemi yok.
 *
 * STANDIN YERI HARITADA
 * ----------------------
 * Her stant, Tiled'daki "stalls" obje katmaninda bir noktadir; adi kiracilik
 * anahtaridir, "facing" ozelligi tezgahin yonunu secer. Yeni stant eklemek
 * kod isi degil: haritaya bir obje koy. Parsellerdeki mantigin aynisi.
 *
 * YETKILI SUNUCU: fiyat, adet, kiraci ve "satici burada mi" kontrolu burada.
 * Istemci sadece "su mali su fiyata koymak istiyorum" der.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE, INTERACT_RANGE } from '../../shared/constants.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { dist } from '../../shared/movement.js';
import { MarketStall } from './entities.js';
import { qualityOf } from '../../shared/quality.js';
import {
  syncStallDefs, stallsOfScene, rentStall, releaseStall, stallsOwnedBy,
  listingsOfStall, insertListing, takeFromListing, countListings, logTransaction,
} from '../db/repositories.js';

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}

/** Tiled obje katmaninin adi. */
export const STALL_LAYER = 'stalls';

/**
 * Saticinin "tezgahin basinda" sayilmasi icin azami mesafe.
 * Etkilesim menzilinden bir tile genis: tezgahin arkasinda durup mal
 * dizerken satis kapanmasin, ama meydanin obur ucundan satis da olmasin.
 */
export const TENANT_RANGE = INTERACT_RANGE + TILE_SIZE;

const FACINGS = ['down', 'up', 'left', 'right'];

/* ==========================================================================
 * 1) HARITADAN OKUMA
 * ========================================================================== */
export function readMapStalls(map) {
  const objeler = map.objectLayers?.[STALL_LAYER] || [];
  const out = [];
  for (const o of objeler) {
    const key = (o.name || '').trim();
    if (!key) continue;
    // Nokta da dikdortgen de olabilir; dikdortgense merkezini aliyoruz
    const cx = o.width ? o.x + o.width / 2 : o.x;
    const cy = o.height ? o.y + o.height : o.y;
    out.push({
      key,
      objectId: o.id,
      facing: FACINGS.includes(o.props.facing) ? o.props.facing : 'down',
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
export function validateStalls(world) {
  const err = [];
  let toplam = 0;

  for (const scene of world.scenes.values()) {
    const list = readMapStalls(scene.map);
    if (!list.length) continue;

    const gorulen = new Set();
    for (const s of list) {
      const yer = `${scene.id}/${s.key}`;
      if (gorulen.has(s.key)) err.push(`${yer}: aynı adlı iki stant var - stant adları BENZERSİZ olmalı`);
      gorulen.add(s.key);
      if (!scene.map.inBounds(s.tileX, s.tileY)) err.push(`${yer}: stant harita dışında`);
    }
    toplam += list.length;
  }

  if (err.length) throw new Error(`PAZAR DOĞRULAMA HATASI (${err.length}):\n  - ${err.join('\n  - ')}`);
  if (toplam) console.log(`[pazar] ${toplam} stant dogrulandi`);
  return toplam;
}

/* ==========================================================================
 * 3) YUKLEME
 * ========================================================================== */
export function loadStalls(world) {
  const def = world.content.stallDef;

  for (const scene of world.scenes.values()) {
    const harita = readMapStalls(scene.map);
    scene.stalls = [];
    if (!harita.length) continue;

    const sonuc = syncStallDefs(scene.id, harita);
    if (sonuc.kiracisiVar.length) {
      console.warn(
        `[pazar] ${scene.id}: haritadan kalkmış ama KİRACISI OLAN ${sonuc.kiracisiVar.length} stant ` +
        `(${sonuc.kiracisiVar.join(', ')}). Tiled'da objeyi geri koyunca yerine oturur.`,
      );
    }

    const satirlar = new Map(stallsOfScene(scene.id).map((r) => [r.stall_key, r]));
    for (const s of harita) {
      const r = satirlar.get(s.key);
      if (!r) continue;
      const stall = new MarketStall(def, s.x, s.y, {
        rowId: r.id, key: s.key, facing: s.facing,
        ownerId: r.owner_id, ownerName: r.owner_name, expiresAt: r.expires_at,
      });
      stall.listingCount = countListings(r.id);
      scene.addEntity(stall);
      scene.stalls.push(stall);
    }

    const dolu = scene.stalls.filter((s) => s.ownerId).length;
    console.log(
      `[pazar] ${scene.id}: ${scene.stalls.length} stant, ${dolu} kiralı, ${scene.stalls.length - dolu} boş` +
      (sonuc.eklenen ? ` | ${sonuc.eklenen} yeni` : '') +
      (sonuc.tasinan ? ` | ${sonuc.tasinan} taşınmış` : ''),
    );
  }
}

/* ==========================================================================
 * 4) HER TICK: kiraci basinda mi, kira doldu mu?
 * ========================================================================== */
export function tickStalls(scene, now) {
  if (!scene.stalls?.length) return;

  for (const stall of scene.stalls) {
    if (!stall.ownerId) { stall.tenantPresent = false; continue; }

    // Kira suresi doldu -> stant bosalir. MALLAR TEZGAHTA KALIR: toplamayan
    // kaybeder (BLOK E). Bosalan stant baskasina kiraya cikar.
    if (stall.expiresAt && now >= stall.expiresAt) {
      releaseStall(stall.rowId);
      console.log(`[pazar] ${scene.id}/${stall.key}: kira doldu, stant bosaldi (${stall.listingCount} mal tezgahta kaldi)`);
      stall.ownerId = null; stall.ownerName = null; stall.expiresAt = null;
      stall.tenantPresent = false;
      continue;
    }

    let burada = false;
    for (const p of scene.players.values()) {
      if (p.characterId !== stall.ownerId) continue;
      burada = dist(p.x, p.y, stall.x, stall.y) <= TENANT_RANGE;
      break;
    }
    stall.tenantPresent = burada;
  }
}

/* ==========================================================================
 * 5) STANDI ACMAK
 * ========================================================================== */
function listingsNet(stall, content) {
  return listingsOfStall(stall.rowId).map((l) => {
    let meta = null;
    try { meta = l.meta ? JSON.parse(l.meta) : null; } catch { meta = null; }
    return {
      id: l.id, item: l.item_id, qty: l.qty, price: l.unit_price,
      q: qualityOf(meta), name: content.item(l.item_id)?.name ?? l.item_id,
    };
  });
}

/**
 * Bu oyuncu bu stanta gore hangi rolde?
 *   free : bos, kiralanabilir
 *   own  : kiracisi benim
 *   buy  : baskasinin, satici basinda -> satin alinir
 *   loot : baskasinin, satici YOK -> tezgahtaki mal CALINABILIR
 */
export function stallMode(stall, player) {
  if (!stall.ownerId) return 'free';
  if (stall.ownerId === player.characterId) return 'own';
  return stall.tenantPresent ? 'buy' : 'loot';
}

export function openStall(world, scene, player, stall) {
  if (dist(player.x, player.y, stall.x, stall.y) > INTERACT_RANGE + (stall.def.interactRange ?? 0)) {
    return fail(player, ERR.TOO_FAR);
  }
  const cfg = world.content.market;
  player.session.send(S2C.STALL, {
    stallId: stall.id,
    key: stall.key,
    name: stall.def.name,
    mode: stallMode(stall, player),
    owner: stall.ownerName,
    rent: cfg.rent,
    leaseMin: cfg.leaseMin,
    maxListings: cfg.maxListings,
    maxUnitPrice: cfg.maxUnitPrice,
    expiresIn: stall.expiresAt ? Math.max(0, stall.expiresAt - Date.now()) : null,
    coins: player.coins,
    listings: listingsNet(stall, world.content),
  });
  return true;
}

/** Kisa yol: bir islemden sonra paneli tazele. */
function refresh(world, scene, player, stall) {
  stall.listingCount = countListings(stall.rowId);
  openStall(world, scene, player, stall);
}

function stallAt(scene, player, stallId) {
  const e = scene.entities.get(stallId | 0);
  if (!(e instanceof MarketStall)) return null;
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + 12) return null;
  return e;
}

/* ==========================================================================
 * 6) KIRA
 * ========================================================================== */
export function requestRent(world, scene, player, { stallId }) {
  const stall = stallAt(scene, player, stallId);
  if (!stall) return fail(player, ERR.TOO_FAR);
  if (stall.ownerId) return fail(player, ERR.STALL_TAKEN);

  const cfg = world.content.market;

  /* BIR KISI BIR STAND. Sinirsiz olsaydi erken davranan oyuncu pazarin
   * yarisini tutar, yeni gelene yer kalmazdi - pazarin degeri kit
   * olmasindan geliyor. Kiralik binalarda da ayni kural var. */
  const enCok = cfg.maxPerCharacter ?? 1;
  if (stallsOwnedBy(player.characterId).length >= enCok) {
    return fail(player, ERR.STALL_LIMIT, { max: enCok });
  }

  if (player.coins < cfg.rent) return fail(player, ERR.NO_COINS);

  const biter = Date.now() + cfg.leaseMin * 60000;
  // YARIS KOSULU: ayni anda iki kisi kiralarsa veritabani birini reddeder
  if (!rentStall(stall.rowId, player.characterId, biter)) return fail(player, ERR.STALL_TAKEN);

  player.coins -= cfg.rent;
  logTransaction({
    kind: 'stall_rent', characterId: player.characterId, coins: -cfg.rent,
    detail: { scene: scene.id, stall: stall.key },
  });

  stall.ownerId = player.characterId;
  stall.ownerName = player.name;
  stall.expiresAt = biter;
  stall.tenantPresent = true;

  player.session.send(S2C.TOAST, {
    text: `${stall.key} senin - ${cfg.leaseMin} dakika, ${cfg.rent} akçe.`, kind: 'info',
  });
  refresh(world, scene, player, stall);
  return true;
}

/**
 * Standi birak. BLOK E: "biraktigin an biter."
 * Tezgahtaki mal STANTTA KALIR - toplamadan birakirsan calinabilir.
 */
export function requestRelease(world, scene, player, { stallId }) {
  const stall = stallAt(scene, player, stallId);
  if (!stall) return fail(player, ERR.TOO_FAR);
  if (stall.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  releaseStall(stall.rowId);
  stall.ownerId = null; stall.ownerName = null; stall.expiresAt = null;
  stall.tenantPresent = false;

  player.session.send(S2C.TOAST, {
    text: stall.listingCount > 0
      ? `Standı bıraktın - tezgâhta kalan ${stall.listingCount} mal artık korumasız.`
      : 'Standı bıraktın.',
    kind: stall.listingCount > 0 ? 'warn' : 'info',
  });
  refresh(world, scene, player, stall);
  return true;
}

/* ==========================================================================
 * 7) TEZGAHA MAL KOYMA
 * ========================================================================== */
export function requestList(world, scene, player, { stallId, slot, qty, price }) {
  const stall = stallAt(scene, player, stallId);
  if (!stall) return fail(player, ERR.TOO_FAR);
  if (stall.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  const cfg = world.content.market;
  price |= 0;
  if (price < 1 || price > cfg.maxUnitPrice) return fail(player, ERR.BAD_PRICE);
  // "Stand basina ~10 farkli item cesidi" (BLOK E)
  if (countListings(stall.rowId) >= cfg.maxListings) return fail(player, ERR.STALL_FULL, { max: cfg.maxListings });

  const kaynak = player.inventory.slots[slot | 0];
  if (!kaynak) return fail(player, ERR.INVALID);
  if (world.content.isCurrency(kaynak.item)) return fail(player, ERR.INVALID);

  const alinan = player.inventory.removeFromSlot(slot | 0, Math.max(1, qty | 0));
  if (!alinan) return fail(player, ERR.INVALID);
  player.dirtyInventory = true;

  insertListing({
    stallId: stall.rowId, itemId: alinan.item, qty: alinan.qty,
    unitPrice: price,
    // Dayanikliligi ve kaliteyi meta icinde tasi - alan aynisini alsin
    meta: { ...(alinan.meta || {}), ...(alinan.durability != null ? { dur: alinan.durability } : {}) },
  });

  refresh(world, scene, player, stall);
  return true;
}

/** Listeden gelen mali cantaya koy (dayaniklilik/kalite korunur). */
function girisYap(player, scene, row, adet) {
  const meta = row.meta || {};
  const dur = meta.dur ?? null;
  const temiz = { ...meta };
  delete temiz.dur;
  const artan = player.inventory.placeEntry({
    item: row.item_id, qty: adet,
    durability: dur,
    meta: Object.keys(temiz).length ? temiz : null,
  });
  if (artan > 0) scene.spawnDrop(row.item_id, artan, player.x, player.y, player.characterId);
  player.dirtyInventory = true;
  return adet - artan;
}

/* ==========================================================================
 * 8) GERI ALMA  /  CALMA
 *
 * Ayni mesaj iki isi yapar; hangisi oldugunu SUNUCU belirler:
 *   kiraci     -> malini geri alir
 *   yabanci + satici yok -> CALAR  (BLOK E: "toplamadan cikarsan calinabilir")
 *   yabanci + satici var -> reddedilir, satin almasi gerekir
 * ========================================================================== */
export function requestTake(world, scene, player, { stallId, listingId, qty }) {
  const stall = stallAt(scene, player, stallId);
  if (!stall) return fail(player, ERR.TOO_FAR);

  const mod = stallMode(stall, player);
  if (mod === 'buy') return fail(player, ERR.INVALID);        // satici basinda: satin al
  if (mod === 'free' && stall.listingCount === 0) return fail(player, ERR.NOT_FOUND);

  const adet = Math.max(1, qty | 0);
  const row = takeFromListing(listingId | 0, adet);
  if (!row) return fail(player, ERR.NOT_FOUND);

  const gecen = girisYap(player, scene, row, adet);
  const calindi = stall.ownerId !== player.characterId;

  logTransaction({
    kind: calindi ? 'stall_theft' : 'stall_take',
    characterId: player.characterId, counterpartyId: stall.ownerId,
    itemId: row.item_id, qty: gecen, detail: { stall: stall.key },
  });

  if (calindi) {
    player.session.send(S2C.TOAST, {
      text: `Sahipsiz tezgâhtan ${gecen} ${world.content.item(row.item_id)?.name ?? row.item_id} aldın.`,
      kind: 'loot',
    });
  }
  refresh(world, scene, player, stall);
  return true;
}

/* ==========================================================================
 * 9) SATIN ALMA
 *
 * BLOK E: "Satis icin standin BASINDA DURMAK zorunludur." Satici orada
 * degilse satis olmaz - mal ortada kalir ve calinabilir.
 * ========================================================================== */
export function requestBuy(world, scene, player, { stallId, listingId, qty }) {
  const stall = stallAt(scene, player, stallId);
  if (!stall) return fail(player, ERR.TOO_FAR);
  if (!stall.ownerId) return fail(player, ERR.NOT_FOUND);
  if (stall.ownerId === player.characterId) return fail(player, ERR.INVALID);
  if (!stall.tenantPresent) return fail(player, ERR.SELLER_AWAY);

  // Satici sahnede ve tezgahin basinda - o yuzden hep canli bir oyuncu
  let satici = null;
  for (const p of scene.players.values()) if (p.characterId === stall.ownerId) { satici = p; break; }
  if (!satici) return fail(player, ERR.SELLER_AWAY);

  const adet = Math.max(1, qty | 0);
  const liste = listingsOfStall(stall.rowId).find((l) => l.id === (listingId | 0));
  if (!liste || liste.qty < adet) return fail(player, ERR.NOT_FOUND);

  const tutar = liste.unit_price * adet;
  if (player.coins < tutar) return fail(player, ERR.NO_COINS);
  if (player.inventory.spaceFor(liste.item_id, adet) < adet) return fail(player, ERR.NO_SPACE);

  // ANTI-DUPE: mal once tezgahtan DUSER; dusemezse (baskasi kaptiysa) para gitmez
  const row = takeFromListing(liste.id, adet);
  if (!row) return fail(player, ERR.NOT_FOUND);

  const gecen = girisYap(player, scene, row, adet);
  player.coins -= tutar;
  satici.coins += tutar;

  logTransaction({
    kind: 'market', characterId: player.characterId, counterpartyId: satici.characterId,
    itemId: row.item_id, qty: gecen, coins: -tutar, detail: { stall: stall.key, unit: liste.unit_price },
  });

  const ad = world.content.item(row.item_id)?.name ?? row.item_id;
  player.session.send(S2C.TOAST, { text: `${gecen} ${ad} - ${tutar} akçe`, kind: 'info' });
  satici.session.send(S2C.TOAST, { text: `${player.name}: ${gecen} ${ad} sattın, +${tutar} akçe`, kind: 'loot' });

  refresh(world, scene, player, stall);
  return true;
}

/** Etkilesim dagiticisindan gelen giris. */
export function interactStall(world, scene, player, stall) {
  return openStall(world, scene, player, stall);
}
