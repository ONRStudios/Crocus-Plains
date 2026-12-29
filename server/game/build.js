/**
 * server/game/build.js
 * ---------------------------------------------------------------------------
 * ARAZI ICI SANDBOX - BLOK E2
 *
 * BLOK E: "Ici tamamen SANDBOX: ev, tarla, agil, craft istasyonu, stand, dekor.
 *
 *          ARAZI GUVENLIGI:
 *          - Oyuncu kendi citini/kapisini/kilidini kurar
 *          - Baskasinin arazisine girilebilir ama YIKILAMAZ
 *          - Kilit acikssa -> iceri girilir ve YAGMALANABILIR"
 *
 * UC KURAL, UCU DE SUNUCUDA
 * --------------------------
 * 1. KURMAK: sadece KENDI arazinin icine. Malzeme, ugras seviyesi, parselin
 *    siniri ve doluluk sunucuda dogrulanir.
 * 2. YIKMAK: sadece KENDI yapini. Baskasinin arazisinde tek bir tahta bile
 *    sokemezsin - "girilebilir ama YIKILAMAZ".
 * 3. YAGMA: sandik acmak icin o parselin ICINDE DURMAK gerekir. Kapi
 *    kilitliyse iceri giremezsin; acik biraktiysan sandigin bosalir.
 *
 * KAPININ KILIDI NEDEN HERKESI DURDURUR (sahibi dahil):
 *   Carpisma hem istemcide (tahmin) hem sunucuda hesaplaniyor. "Sahibi
 *   gecebilir" deseydik kural KISIYE gore degisirdi ve iki taraf ayrisirsa
 *   oyuncu gorunmez bir duvara carpip lastik bantlanirdi. Tek gercek var:
 *   kapi acik mi? Sahibi E ile acar. (bkz. shared/collision.js)
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE, INTERACT_RANGE, SIGN_MAX_CHARS } from '../../shared/constants.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { dist } from '../../shared/movement.js';
import { yapiIsigi } from '../../shared/light.js';
import { PlotObject } from './entities.js';
import { plotAt } from './plots.js';
import {
  plotObjectsOfScene, countPlotObjects, insertPlotObject,
  updatePlotObjectState, deletePlotObject, logTransaction,
} from '../db/repositories.js';
import { hasHoe } from './farm.js';

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}

/* ==========================================================================
 * GEOMETRI
 *
 * Yapilar TILE IZGARASINA oturur. Serbest piksel yerlesimi cit dizmeyi
 * iskenceye cevirirdi; izgara sayesinde citler kendiliginden hizalanir ve
 * "burasi dolu mu?" sorusu tek bir tile kumesi karsilastirmasina duser.
 * ========================================================================== */
export const footprintOf = (def) => ({ w: def.tiles?.w ?? 1, h: def.tiles?.h ?? 1 });

/** Sol-ust tile'dan entity ayak noktasi (alt-orta). */
export function anchorOf(def, tx, ty) {
  const f = footprintOf(def);
  return { x: (tx + f.w / 2) * TILE_SIZE, y: (ty + f.h) * TILE_SIZE };
}

/** Entity ayak noktasindan sol-ust tile - kayitli yapiyi geri yuklerken. */
export function tileOf(def, x, y) {
  const f = footprintOf(def);
  return { tx: Math.round(x / TILE_SIZE - f.w / 2), ty: Math.round(y / TILE_SIZE - f.h) };
}

/** Bir yapinin kapladigi tile'lar. */
function tilesUsed(def, tx, ty) {
  const f = footprintOf(def);
  const out = [];
  for (let y = ty; y < ty + f.h; y++) for (let x = tx; x < tx + f.w; x++) out.push(`${x},${y}`);
  return out;
}

/** Parselin tile cinsinden sinirlari. */
const plotBounds = (plot) => ({
  x0: plot.tileX, y0: plot.tileY, x1: plot.tileX + plot.w, y1: plot.tileY + plot.h,
});

/* ==========================================================================
 * ACILISTA YUKLEME
 * ========================================================================== */

/**
 * Kayitli yapilari sahnelere geri dogurur.
 * SIRALAMA: loadPlots'tan SONRA - parsellerin sahibi bilinmeden yapi kurulamaz.
 */
export function loadBuilds(world) {
  for (const scene of world.scenes.values()) {
    if (!scene.plots?.length) continue;

    const parselAdiyla = new Map(scene.plots.map((p) => [p.key, p]));
    let sayi = 0, atlanan = 0;

    for (const row of plotObjectsOfScene(scene.id)) {
      const def = world.content.buildable(row.object_id);
      if (!def) { atlanan++; continue; }          // data/buildables.json'dan cikarilmis
      const plot = parselAdiyla.get(row.plot_key);
      if (!plot) { atlanan++; continue; }         // parsel haritadan kalkmis

      let state = null;
      try { state = row.state ? JSON.parse(row.state) : null; } catch { state = null; }

      scene.addEntity(new PlotObject(def, row.x, row.y, {
        rowId: row.id, plotId: row.plot_id, plotKey: row.plot_key,
        ownerId: row.owner_id, ownerName: row.owner_name, state,
        damaged: !!row.damaged,
      }));
      sayi++;
    }

    if (sayi || atlanan) {
      console.log(`[yapi] ${scene.id}: ${sayi} yapi geri yuklendi${atlanan ? `, ${atlanan} atlandi (tanimi ya da parseli yok)` : ''}`);
    }
  }
}

/** Bir parseldeki yapilar. */
function buildsOfPlot(scene, plotKey) {
  const out = [];
  for (const e of scene.entities.values()) {
    if (e instanceof PlotObject && e.plotKey === plotKey) out.push(e);
  }
  return out;
}

/* ==========================================================================
 * INSA MENUSU
 * ========================================================================== */
export function openBuildMenu(world, scene, player) {
  const parsel = plotAt(scene, player.x, player.y);
  const benim = parsel && parsel.ownerId === player.characterId;
  const cfg = world.content.buildSettings;

  /* GIZLI YAPILAR menude cikmaz: tarla capayla acilir, dugmeyle degil.
   * Yine de bir arazi yapisi - sokme ve tamir onu da kapsar. */
  // Zemin yalniz arazide dosenir: kiralik odanin tabani kendi dosemesidir
  const oda = parsel?.type === 'building';
  const liste = world.content.buildableList.filter((def) => !def.hidden && !(oda && def.kind === 'floor')).map((def) => ({
    id: def.id,
    name: def.name,
    kind: def.kind,
    category: def.category,
    sprite: def.sprite,
    tiles: footprintOf(def),
    cost: def.cost || [],
    skill: def.skill,
    reqLevel: def.reqLevel ?? 1,
    level: player.skills.level(def.skill),
    // Malzeme kontrolu istemcide de yapiliyor ama SONUCU sunucu soyluyor
    afford: player.inventory.hasAll(def.cost || []),
  }));

  player.session.send(S2C.BUILD_MENU, {
    onPlot: !!benim,
    plotKey: benim ? parsel.key : null,
    plotRect: benim ? { tx: parsel.tileX, ty: parsel.tileY, w: parsel.w, h: parsel.h } : null,
    used: benim ? buildsOfPlot(scene, parsel.key).length : 0,
    max: cfg.maxPerPlot,
    refundRatio: cfg.refundRatio,
    objects: liste,
  });
  return true;
}

/* ==========================================================================
 * KURMA
 * ========================================================================== */
/**
 * Bu yapi parsele sigar mi? Isiklarin siniri ayridir: her isik ayri cizilir, bastan sona
 * mesale dikilmis tek arazi yanindan gecen herkesin kare hizini dusurur.
 * @returns {null|{kod: string, max: number}} null = sigar
 */
export function parselDoldu(ayar, mevcut, def) {
  if (mevcut.length >= ayar.maxPerPlot) return { kod: ERR.PLOT_FULL, max: ayar.maxPerPlot };
  if (yapiIsigi(def) && mevcut.filter((e) => yapiIsigi(e.def)).length >= ayar.maxLightsPerPlot) {
    return { kod: ERR.PLOT_LIGHTS, max: ayar.maxLightsPerPlot };
  }
  return null;
}

export function requestBuild(world, scene, player, { objectId, tx, ty }) {
  const def = world.content.buildable(String(objectId || ''));
  if (!def || def.kind === 'floor') return fail(player, ERR.NOT_FOUND);   // zemin: parselZemin.js

  /* TARLA CAPAYLA ACILIR, DUGMEYLE DEGIL.
   *
   * Yerlestirme dogrulamasi (kendi arazin mi, sinirlarin icinde mi, yer bos
   * mu, sinir asildi mi) tarla icin de aynen gecerli - o yuzden ayri bir
   * mesaj yazmak yerine buraya tek sart eklendi. Yeni bir "alet gerektiren
   * yapi" turu cikarsa ayni satir onu da karsilar. */
  if (def.kind === 'farm' && !hasHoe(world.content, player)) {
    player.session.send(S2C.TOAST, { text: 'Toprak işlemek için çapa gerek.', kind: 'warn' });
    return false;
  }

  tx |= 0; ty |= 0;
  const f = footprintOf(def);

  // 1) KENDI arazin mi? Yapinin DORT KOSESI de ayni parselin icinde olmali -
  //    yoksa cit parselin disina tasar, komsunun yolunu keser.
  const merkez = anchorOf(def, tx, ty);
  const parsel = plotAt(scene, merkez.x, merkez.y - 1);
  if (!parsel) return fail(player, ERR.NOT_ON_PLOT);
  if (parsel.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  const s = plotBounds(parsel);
  if (tx < s.x0 || ty < s.y0 || tx + f.w > s.x1 || ty + f.h > s.y1) return fail(player, ERR.NOT_ON_PLOT);

  // 2) ANTI-CHEAT: uzaktan insaat yok - kurdugun yerin yaninda duracaksin
  if (dist(player.x, player.y, merkez.x, merkez.y) > INTERACT_RANGE + TILE_SIZE * 3) {
    return fail(player, ERR.TOO_FAR);
  }

  // 3) Yer bos mu? (hem baska yapi hem haritanin kendi engelleri)
  const dolu = new Set();
  const mevcut = buildsOfPlot(scene, parsel.key);
  for (const e of mevcut) {
    const t = tileOf(e.def, e.x, e.y);
    for (const k of tilesUsed(e.def, t.tx, t.ty)) dolu.add(k);
  }
  for (const k of tilesUsed(def, tx, ty)) {
    if (dolu.has(k)) return fail(player, ERR.BLOCKED);
    const [kx, ky] = k.split(',').map(Number);
    if (scene.map.isSolidTile(kx, ky)) return fail(player, ERR.BLOCKED);
  }

  // 4) Parsel doldu mu?
  const doldu = parselDoldu(world.content.buildSettings, mevcut, def);
  if (doldu) return fail(player, doldu.kod, { max: doldu.max });

  // 5) Ugras seviyesi ve malzeme
  const seviye = player.skills.level(def.skill);
  if (seviye < (def.reqLevel ?? 1)) return fail(player, ERR.LOW_LEVEL, { need: def.reqLevel, skill: def.skill });
  if (!player.inventory.hasAll(def.cost || [])) return fail(player, ERR.MISSING_ITEMS);

  player.inventory.removeAll(def.cost || []);
  player.dirtyInventory = true;

  // 6) Kaydet ve dunyaya koy. Once VERITABANI: kayit basarisizsa dunyada
  //    hayalet bir yapi kalmasin.
  const state = def.kind === 'gate' ? { open: true } : def.kind === 'storage' ? { items: [] } : null;
  const rowId = insertPlotObject({
    plotId: parsel.id, objectId: def.id, x: merkez.x, y: merkez.y, state,
  });

  const e = new PlotObject(def, merkez.x, merkez.y, {
    rowId, plotId: parsel.id, plotKey: parsel.key,
    ownerId: player.characterId, ownerName: player.name, state,
  });
  scene.addEntity(e);

  const xp = player.skills.grantScaled(def.skill, def.xp ?? 0, def.reqLevel ?? 1);
  if (xp) {
    player.session.send(S2C.XP, xp);
    if (xp.levelUp) {
      player.session.send(S2C.TOAST, { text: `${world.content.skills[def.skill].name} seviye ${xp.level}!`, kind: 'levelup' });
    }
    player.dirtySkills = true;
  }

  logTransaction({
    kind: 'build', characterId: player.characterId, itemId: def.id, qty: 1,
    detail: { plot: parsel.key, tx, ty },
  });
  player.session.send(S2C.TOAST, { text: `${def.name} kuruldu`, kind: 'craft' });
  openBuildMenu(world, scene, player);            // menu tazelensin (malzeme azaldi)
  return true;
}

/* ==========================================================================
 * SOKME
 *
 * "Baskasinin arazisine girilebilir ama YIKILAMAZ" - bu fonksiyonun tek
 * isi o cumleyi korumak.
 * ========================================================================== */
export function requestRemove(world, scene, player, { targetId }) {
  const e = scene.entities.get(targetId | 0);
  if (!(e instanceof PlotObject)) return fail(player, ERR.NOT_FOUND);
  if (e.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + TILE_SIZE * 2) return fail(player, ERR.TOO_FAR);

  // Dolu sandigi sokmek icerigi yok ederdi
  if (e.def.kind === 'storage' && e.itemCount() > 0) return fail(player, ERR.NOT_EMPTY);

  const oran = world.content.buildSettings.refundRatio;
  const iade = [];
  for (const c of e.def.cost || []) {
    const adet = Math.floor(c.qty * oran);
    if (adet <= 0) continue;
    const kalan = player.inventory.add(c.item, adet);
    if (kalan > 0) scene.spawnDrop(c.item, kalan, e.x, e.y, player.characterId);
    iade.push(`${adet} ${world.content.item(c.item)?.name ?? c.item}`);
  }

  deletePlotObject(e.rowId);
  scene.removeEntity(e);
  player.dirtyInventory = true;

  logTransaction({
    kind: 'unbuild', characterId: player.characterId, itemId: e.def.id, qty: 1,
    detail: { plot: e.plotKey },
  });
  player.session.send(S2C.TOAST, {
    text: iade.length ? `${e.def.name} söküldü: ${iade.join(', ')}` : `${e.def.name} söküldü`,
    kind: 'info',
  });
  openBuildMenu(world, scene, player);
  return true;
}

/* ==========================================================================
 * ETKILESIM  (E tusu)
 * ========================================================================== */
export function interactBuild(world, scene, player, e) {
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + (e.def.interactRange ?? 8)) {
    return fail(player, ERR.TOO_FAR);
  }
  if (e.def.kind === 'gate') return toggleGate(scene, player, e);
  if (e.def.kind === 'storage') return openStorage(scene, player, e);
  if (e.def.kind === 'sign') return openSign(scene, player, e);
  /* Etkilesmeyen yapi (cit, mesale diregi): sessizce hicbir sey. Eskiden
   * adini yazan bir bildirim ciliyordu - hicbir ise yaramayan bir cevap
   * oyuncuya "bir sey oldu" hissi veriyordu. */
  return true;
}

/* ==========================================================================
 * TABELA
 *
 * Iki tur tabela var ve FARKI SAHIPLIKTIR:
 *   dunya tabelasi  - haritada duran istasyon, metni VERIDE, degismez
 *   arazi tabelasi  - oyuncunun kurdugu yapi, metnini SADECE SAHIBI yazar
 *
 * Metin sunucuda kirpilir ve saklanir; istemci ne yazdigina karar veremez.
 * Yoksa bir oyuncu baskasinin arazisine istedigini yazdirabilirdi.
 * ========================================================================== */
export function openSign(scene, player, e) {
  player.session.send(S2C.SIGN, {
    targetId: e.id,
    title: e.def.name,
    text: e.state?.text || '',
    canEdit: e.ownerId === player.characterId,
    owner: e.ownerName || null,
  });
  return true;
}

/**
 * Metni temizler.
 *
 * Satir sonu KORUNUR (tabela cok satirli olabilir), gorunmez kontrol
 * karakterleri atilir. Kod noktasiyla suzuluyor - kacis dizili bir regex
 * yazmaktansa niyeti dogrudan soylemek daha okunakli.
 */
export function signTemizle(text) {
  const SATIR_SONU = 10;
  return [...String(text ?? '')]
    .filter((ch) => { const c = ch.codePointAt(0); return c === SATIR_SONU || c >= 32; })
    .join('')
    .slice(0, SIGN_MAX_CHARS);
}

/** Arazi tabelasina yazar. SADECE SAHIBI - tabela arazinin sesidir. */
export function requestSignSet(scene, player, { targetId, text }) {
  const e = scene.entities.get(targetId | 0);
  if (!(e instanceof PlotObject) || e.def.kind !== 'sign') return fail(player, ERR.NOT_FOUND);
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + (e.def.interactRange ?? 8)) {
    return fail(player, ERR.TOO_FAR);
  }
  if (e.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  const temiz = signTemizle(text);
  e.state = { ...e.state, text: temiz };
  updatePlotObjectState(e.rowId, e.state);
  player.session.send(S2C.SIGN, {
    targetId: e.id, title: e.def.name, text: temiz, canEdit: true, owner: e.ownerName || null,
  });
  player.session.send(S2C.TOAST, { text: 'Tabela yazıldı.', kind: 'info' });
  return true;
}

/** Kapiyi ac/kilitle. SADECE SAHIBI - kilit bir sey ifade etsin. */
function toggleGate(scene, player, e) {
  if (e.ownerId !== player.characterId) {
    return fail(player, e.open ? ERR.INVALID : ERR.LOCKED);
  }
  e.state = { ...e.state, open: !e.open };
  updatePlotObjectState(e.rowId, e.state);
  // Kilit degisti -> CARPISMA degisti. Blocker'i tazelemezsek kapali kapidan
  // gecilir (ya da acik kapi gorunmez duvar olarak kalir).
  scene.refreshBlocker(e);
  player.session.send(S2C.TOAST, {
    text: e.open ? 'Kapı açıldı - arazine girilebilir.' : 'Kapı kilitlendi.',
    kind: e.open ? 'warn' : 'info',
  });
  return true;
}

/* ==========================================================================
 * SANDIK  (yagmanin hedefi)
 * ========================================================================== */

/** Bu oyuncu sandiga uzanabilir mi? */
function canReachChest(scene, player, e) {
  if (e.ownerId === player.characterId) return true;
  /* YABANCI: sandiga uzanmak icin PARSELIN ICINDE DURMAK sart.
   * Yoksa citin disindan uzanip komsunun sandigini bosaltmak mumkun olurdu -
   * kapi ve cit hicbir sey ifade etmezdi. */
  const parsel = plotAt(scene, player.x, player.y);
  return !!parsel && parsel.key === e.plotKey;
}

function storageNet(e, mine) {
  return {
    targetId: e.id,
    name: e.def.name,
    owner: e.ownerName || null,
    mine,
    slots: (e.state.items || []).map((s) => (s
      ? { item: s.item, qty: s.qty, dur: s.durability ?? null, q: s.meta?.q ?? null }
      : null)),
    size: e.def.slots ?? 12,
  };
}

export function openStorage(scene, player, e) {
  if (!canReachChest(scene, player, e)) return fail(player, ERR.NOT_OWNER);
  const mine = e.ownerId === player.characterId;
  player.openStorageId = e.id;
  if (!mine) {
    player.session.send(S2C.TOAST, { text: `${e.ownerName || 'Birinin'} sandığı - kapı açık kalmış.`, kind: 'warn' });
  }
  player.session.send(S2C.STORAGE, storageNet(e, mine));
  return true;
}

/**
 * Sandik <-> canta esya tasima.
 * dir = 'in'  : cantadan sandiga
 * dir = 'out' : sandiktan cantaya (sahibi her zaman, yabanci ise YAGMA)
 *
 * YABANCI DA KOYABILIR - bilerek. Acik biraktigin sandiga birinin cop
 * doldurmasi da, hediye birakmasi da mumkun; ikisi de oyuncunun secimi.
 * Sinir sandigin slot sayisi: doldurabilir ama sonsuza kadar degil.
 */
export function requestStorageMove(world, scene, player, { targetId, dir, slot, qty }) {
  const e = scene.entities.get(targetId | 0);
  if (!(e instanceof PlotObject) || e.def.kind !== 'storage') return fail(player, ERR.NOT_FOUND);
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + 8) return fail(player, ERR.TOO_FAR);
  if (!canReachChest(scene, player, e)) return fail(player, ERR.NOT_OWNER);

  const mine = e.ownerId === player.characterId;
  const items = (e.state.items ||= []);
  const adet = Math.max(1, qty | 0);
  slot |= 0;

  if (dir === 'in') {
    const kaynak = player.inventory.slots[slot];
    if (!kaynak) return fail(player, ERR.INVALID);
    if (items.filter(Boolean).length >= (e.def.slots ?? 12)) return fail(player, ERR.NO_SPACE);

    const alinan = player.inventory.removeFromSlot(slot, adet);
    if (!alinan) return fail(player, ERR.INVALID);
    items.push({ item: alinan.item, qty: alinan.qty, durability: alinan.durability ?? null, meta: alinan.meta ?? null });
    player.dirtyInventory = true;
    if (!mine) {
      logTransaction({
        kind: 'chest_drop', characterId: player.characterId, counterpartyId: e.ownerId,
        itemId: alinan.item, qty: alinan.qty, detail: { plot: e.plotKey },
      });
    }
  } else {
    const kaynak = items[slot];
    if (!kaynak) return fail(player, ERR.INVALID);
    const cikan = Math.min(kaynak.qty, adet);
    // ANTI-DUPE: once cantaya sigiyor mu diye bak, sonra sandiktan dus
    const artan = player.inventory.placeEntry({ ...kaynak, qty: cikan });
    if (artan >= cikan) return fail(player, ERR.NO_SPACE);
    kaynak.qty -= (cikan - artan);
    if (kaynak.qty <= 0) items.splice(slot, 1);
    player.dirtyInventory = true;

    if (!mine) {
      logTransaction({
        kind: 'loot', characterId: player.characterId, counterpartyId: e.ownerId,
        itemId: kaynak.item, qty: cikan - artan, detail: { plot: e.plotKey },
      });
    }
  }

  updatePlotObjectState(e.rowId, e.state);
  player.session.send(S2C.STORAGE, storageNet(e, mine));
  return true;
}
