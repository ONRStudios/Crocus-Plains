/**
 * server/game/farm.js
 * ---------------------------------------------------------------------------
 * TARIM - toprak isle, tohum ek, sula, topla.
 *
 * TARLA BIR ARAZI YAPISIDIR (PlotObject, kind 'farm'). Ayri bir sistem
 * kurmadik: sahiplik, kayit, sokme ve yikinti kurallarini oldugu gibi
 * miras aliyor. Farki, insa panelinden degil CAPAYLA acilmasi.
 *
 * SURE GERCEK ZAMAN. Oyuncu ciktiginda da ekin buyur - tarlanin basinda
 * beklemek gerekmez. Bu bilincli: "oyunu acik birak" oyunu olmasin.
 *
 * SULAMA ZORUNLU DEGIL, HIZLANDIRIR. Sulanmayan ekin de olgunlasir, sadece
 * daha gec. Boylece maceraya giden oyuncu cezalandirilmaz ama tarlasiyla
 * ilgilenen odullendirilir.
 *
 * BUYUME SAKLANMAZ, HESAPLANIR. Tarlada sadece "ne zaman ekildi" ve "kac
 * kere sulandi" durur; asama her soruldugunda zamandan cikarilir. Tick
 * basina butun tarlalari gezmek gerekmiyor ve sunucu kapaliyken de zaman
 * islemis oluyor.
 * ---------------------------------------------------------------------------
 */
import { S2C, ERR } from '../../shared/protocol.js';
import { INTERACT_RANGE, TILE_SIZE } from '../../shared/constants.js';
import { dist } from '../../shared/movement.js';
import { updatePlotObjectState, deletePlotObject, logTransaction } from '../db/repositories.js';

function fail(player, code, extra) {
  player.session?.send(S2C.ERROR, { code, ...(extra || {}) });
  return false;
}

/* ==========================================================================
 * BUYUME
 * ========================================================================== */

/**
 * Ekinin toplam olgunlasma suresi (ms).
 *
 * Sulama KALAN sureyi degil TOPLAM sureyi kisaltir. Boylece hesap tek
 * satirda kaliyor ve "ne zaman suladin" saklamak gerekmiyor - kac kere
 * suladigin yeterli.
 */
export function growMs(crop, sulamaSayisi = 0) {
  const taban = (crop.growMin ?? 30) * 60000;
  const indirim = Math.min(0.75, (crop.waterBonus ?? 0) * sulamaSayisi);
  return Math.round(taban * (1 - indirim));
}

/**
 * Tarlanin o anki hali.
 * @returns {{crop:object|null, stage:number, ripe:boolean, progress:number}}
 */
export function farmState(content, e, now = Date.now()) {
  const st = e.state || {};
  const bos = { crop: null, stage: 0, ripe: false, progress: 0 };
  if (!st.crop) return bos;
  const crop = content.crop(st.crop);
  if (!crop) return bos;

  const sure = growMs(crop, st.watered ?? 0);
  const gecen = Math.max(0, now - (st.plantedAt ?? now));
  const p = sure > 0 ? Math.min(1, gecen / sure) : 1;
  const n = Math.max(2, crop.stages ?? 4);
  /* Son asama OLGUN demektir: p 1'e varmadan son asamaya ulasilmamali,
   * yoksa oyuncu olgun sanip bosa gelir. */
  const stage = p >= 1 ? n - 1 : Math.min(n - 2, Math.floor(p * (n - 1)));
  return { crop, stage, ripe: p >= 1, progress: p };
}

/** Elinde capa var mi? Tarla acmanin ve kaldirmanin tek sarti bu. */
export function hasHoe(content, player) {
  const e = player.inventory.equip.mainhand;
  return !!e && content.item(e.item)?.tool?.type === 'hoe';
}

/** Kovada kalan su. Kova bos olsa da YOK OLMAZ - kuyudan doldurulur. */
export function bucketWater(content, player) {
  const e = player.inventory.equip.offhand;
  if (!e) return 0;
  const def = content.item(e.item);
  if (!def?.water) return 0;
  return Math.max(0, Math.floor(e.durability ?? def.water.uses ?? 0));
}

/** Cantadaki ILK ekilebilir tohum. */
export function firstSeed(content, player) {
  for (let i = 0; i < player.inventory.slots.length; i++) {
    const s = player.inventory.slots[i];
    if (!s) continue;
    const crop = content.cropBySeed(s.item);
    if (crop) return { slot: i, item: s.item, crop };
  }
  return null;
}

/* ==========================================================================
 * ETKILESIM  (E)
 * ========================================================================== */

/**
 * Tarlaya E basildi. Ne olacagi TARLANIN HALINE bagli:
 *   bos   + elde tohum  -> ek
 *   bos   + tohum yok   -> tarlayi kaldir (capa gerekir)
 *   ekili + olgun       -> topla
 *   ekili + kovada su   -> sula
 *   ekili + digeri      -> ne kadar kaldigini soyle
 *
 * Tek tus, duruma gore anlam. Ayri tuslar ogrenilmesi gereken bir liste
 * olurdu; oyuncu zaten "buraya bir sey yapacagim" diye basiyor.
 */
export function interactFarm(world, scene, player, e, now = Date.now()) {
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + TILE_SIZE) {
    return fail(player, ERR.TOO_FAR);
  }
  if (e.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  const content = world.content;
  const durum = farmState(content, e, now);

  if (!durum.crop) {
    const tohum = firstSeed(content, player);
    if (tohum) return plant(world, scene, player, e, tohum, now);
    return removeFarm(world, scene, player, e);
  }
  if (durum.ripe) return harvest(world, scene, player, e, durum, now);
  if (bucketWater(content, player) > 0) return water(world, scene, player, e, durum, now);

  player.session.send(S2C.TOAST, {
    text: `${durum.crop.name} büyüyor - ${kalanDk(durum.crop, e.state, now)} dk kaldı`,
    kind: 'info',
  });
  return true;
}

function kalanDk(crop, st, now) {
  const kalan = growMs(crop, st.watered ?? 0) - (now - (st.plantedAt ?? now));
  return Math.max(1, Math.ceil(kalan / 60000));
}

/* ==========================================================================
 * EYLEMLER
 * ========================================================================== */

function plant(world, scene, player, e, tohum, now) {
  const crop = tohum.crop;
  const seviye = player.skills.level(crop.skill || 'farming');
  if (seviye < (crop.reqLevel ?? 1)) {
    return fail(player, ERR.LOW_LEVEL, { need: crop.reqLevel });
  }
  if (!player.inventory.removeFromSlot(tohum.slot, 1)) return fail(player, ERR.INVALID);

  e.state = { ...e.state, crop: crop.id, plantedAt: now, watered: 0, wateredDay: null, wateredCount: 0 };
  updatePlotObjectState(e.rowId, e.state);
  player.dirtyInventory = true;
  player.session.send(S2C.TOAST, {
    text: `${crop.name} ekildi - ${kalanDk(crop, e.state, now)} dk`,
    kind: 'info',
  });
  return true;
}

/**
 * SULAMA. Gunde bir kere (OYUN gunu) - fazlasi ekini hizlandirmaz.
 *
 * Sinir GUN NUMARASIYLA tutuluyor, "en son ne zaman suladin" ile degil:
 * boylece gun donunce hak kendiliginden yenilenir ve sunucu kapaliyken
 * gecen zaman da dogru sayilir.
 */
function water(world, scene, player, e, durum, now) {
  const gun = scene.dayNumber(now);
  const enCok = durum.crop.waterPerDay ?? 1;
  const buGun = e.state.wateredDay === gun ? (e.state.wateredCount ?? 1) : 0;
  if (buGun >= enCok) {
    player.session.send(S2C.TOAST, { text: 'Bu tarla bugün sulandı.', kind: 'warn' });
    return true;
  }

  const kova = player.inventory.equip.offhand;
  kova.durability = Math.max(0, (kova.durability ?? 0) - 1);

  e.state = {
    ...e.state,
    watered: (e.state.watered ?? 0) + 1,
    wateredDay: gun,
    wateredCount: buGun + 1,
    /* Gorsel: sulanmis toprak bir sure koyu durur. Sadece cizim icin -
     * buyume hesabina girmez. */
    wetUntil: now + 180000,
  };
  updatePlotObjectState(e.rowId, e.state);
  player.dirtyInventory = true;

  player.session.send(S2C.TOAST, {
    text: `Sulandı - ${kalanDk(durum.crop, e.state, now)} dk kaldı. Kovada ${kova.durability} sulama.`,
    kind: 'info',
  });
  return true;
}

function harvest(world, scene, player, e, durum, now) {
  const crop = durum.crop;

  /* ANTI-DUPE: once cantaya sigan kadarini al, SONRA tarlayi bosalt.
   * Hicbir sey sigmadiysa ekin tarlada kalir - dolu cantayla gelen oyuncu
   * emegini kaybetmesin. */
  const kazanilan = [];
  for (const y of crop.yields || []) {
    if (Math.random() > (y.chance ?? 1)) continue;
    const n = y.min + Math.floor(Math.random() * (y.max - y.min + 1));
    if (n <= 0) continue;
    const artan = player.inventory.placeEntry({ item: y.item, qty: n });
    if (artan >= n) continue;
    kazanilan.push({ item: y.item, qty: n - artan });
  }
  if (!kazanilan.length) return fail(player, ERR.NO_SPACE);

  e.state = { ...e.state, crop: null, plantedAt: null, watered: 0, wateredDay: null, wateredCount: 0 };
  updatePlotObjectState(e.rowId, e.state);
  player.dirtyInventory = true;

  const xp = player.skills.grantScaled(crop.skill || 'farming', crop.xp ?? 0, crop.reqLevel ?? 1);
  if (xp) { player.session.send(S2C.XP, xp); player.dirtySkills = true; }

  logTransaction({
    kind: 'harvest', characterId: player.characterId,
    itemId: kazanilan[0].item, qty: kazanilan[0].qty, detail: { crop: crop.id },
  });
  player.session.send(S2C.TOAST, {
    text: kazanilan.map((g) => `+${g.qty} ${world.content.item(g.item)?.name ?? g.item}`).join(', '),
    kind: 'loot',
  });
  return true;
}

/** Bos tarlayi kaldirir - tarlayi acan sey neyse onu kapatir da: capa. */
function removeFarm(world, scene, player, e) {
  if (!hasHoe(world.content, player)) {
    player.session.send(S2C.TOAST, { text: 'Tarlayı kaldırmak için çapa gerek.', kind: 'warn' });
    return true;
  }
  deletePlotObject(e.rowId);
  scene.removeEntity(e);
  player.session.send(S2C.TOAST, { text: 'Tarla kaldırıldı.', kind: 'info' });
  return true;
}

/* ==========================================================================
 * KOVA DOLDURMA  (kuyu)
 * ========================================================================== */

export function fillBucket(world, player) {
  const e = player.inventory.equip.offhand;
  const def = e && world.content.item(e.item);
  if (!def?.water) {
    player.session.send(S2C.TOAST, { text: 'Önce kovayı eline al.', kind: 'warn' });
    return true;
  }
  const enCok = def.water.uses ?? 8;
  if ((e.durability ?? 0) >= enCok) {
    player.session.send(S2C.TOAST, { text: 'Kova zaten dolu.', kind: 'info' });
    return true;
  }
  e.durability = enCok;
  player.dirtyInventory = true;
  player.session.send(S2C.TOAST, { text: `Kova doldu - ${enCok} sulama.`, kind: 'info' });
  return true;
}
