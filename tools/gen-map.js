/**
 * tools/gen-map.js
 * ---------------------------------------------------------------------------
 * TEK SEFERLIK HARITA TOHUMLAYICI  ("map seeder")
 *
 * NEDEN VAR:
 *   Oyun calisirken harita URETMEZ. Harita diskteki gercek bir Tiled dosyasidir
 *   (assets/maps/*.tmj) ve Tiled ile acilip elle duzenlenir. Bu arac sadece
 *   ILK haritayi olusturur ki uzerine calisacak bir sey olsun.
 *
 * URETTIKLERI:
 *   assets/tilesets/crocus_terrain.tsj   - harici Tiled tileset tanimi
 *   assets/maps/meadowbrook.tmj          - baslangic sahnesi (Tiled JSON harita)
 *
 * KATMANLAR (Tiled'da gorecegin sira):
 *   ground     : zemin (cim, yol, su...)          - oyuncunun ALTINDA
 *   decor      : duvar, cit, kaya duvari, bina alt katı - oyuncunun ALTINDA, KATI
 *   overlay    : cati, agac tepesi vb.            - oyuncunun USTUNDE cizilir
 *   collision  : AYRI CARPISMA KATMANI - dolu tile = gecilmez
 *   spawns     : obje katmani - agac/maden/mob/NPC/istasyon noktalari
 *   zones      : obje katmani - oyuncu baslangici, guvenli bolge
 *
 * DUZENLEME:
 *   Tiled'i ac -> assets/maps/meadowbrook.tmj. Cizimi degistir, collision
 *   katmanini firca ile boya, spawns katmanina yeni nokta koy. Sunucu bunlari
 *   okur; KOD DEGISMEZ.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:map:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_NAMES, TILESET_NAME, TILESET_COLUMNS, TILE_SIZE, T, gid } from '../shared/tiles.js';
import { eskiUreticiDur } from './dunya/koruma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');

// Yeni Meadowbrook (uretec: meadow-v2) bu ureticiyle YAZILMAZ - --force ile de; hicbir sey yazmadan durur
{
  const hub = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
  if (fs.existsSync(hub)) eskiUreticiDur('assets/maps/meadowbrook.tmj', JSON.parse(fs.readFileSync(hub, 'utf8')));
}

const W = 128, H = 128;                       // harita boyutu (tile)
const TS = TILE_SIZE;

/* deterministik rastgelelik - ayni tohum, ayni harita */
let _seed = 20260827;
const rnd = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };
const rndInt = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

/* ---------------------------------------------------------------- katmanlar */
const ground  = new Array(W * H).fill(0);
const decor   = new Array(W * H).fill(0);
const overlay = new Array(W * H).fill(0);
const solid   = new Array(W * H).fill(0);     // 1 = gecilmez
const reserved = new Array(W * H).fill(0);    // 1 = spawn koyma (yol, meydan, bina)

const idx = (x, y) => y * W + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const set = (layer, x, y, name) => { if (inside(x, y)) layer[idx(x, y)] = gid(name); };
const getGround = (x, y) => (inside(x, y) ? ground[idx(x, y)] : 0);
const block = (x, y, v = 1) => { if (inside(x, y)) solid[idx(x, y)] = v; };
const reserve = (x, y) => { if (inside(x, y)) reserved[idx(x, y)] = 1; };
const fillRect = (layer, x0, y0, w, h, nameFn) => {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    set(layer, x, y, typeof nameFn === 'function' ? nameFn(x, y) : nameFn);
  }
};

/* ========================================================================== */
/* 1) TEMEL ZEMIN - cayir                                                     */
/* ========================================================================== */
const GRASS_MIX = ['grass', 'grass', 'grass', 'grass_v2', 'grass_v3', 'grass_flower_w', 'grass_flower_p'];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(ground, x, y, pick(GRASS_MIX));

/* ========================================================================== */
/* 2) BOLGELER                                                                */
/* ========================================================================== */

// --- Orman (kuzeydogu) -------------------------------------------------------
const FOREST = { x0: 82, y0: 6, x1: 126, y1: 54 };
for (let y = FOREST.y0; y <= FOREST.y1; y++) for (let x = FOREST.x0; x <= FOREST.x1; x++) {
  const edge = Math.min(x - FOREST.x0, FOREST.x1 - x, y - FOREST.y0, FOREST.y1 - y);
  if (edge < 2 && rnd() < 0.5) continue;      // kenarlari yumusat
  set(ground, x, y, rnd() < 0.25 ? 'dark_grass_v2' : 'dark_grass');
}

// --- Tasli yamac (guneydogu) -------------------------------------------------
const QUARRY = { x0: 88, y0: 78, x1: 124, y1: 122 };
for (let y = QUARRY.y0; y <= QUARRY.y1; y++) for (let x = QUARRY.x0; x <= QUARRY.x1; x++) {
  const edge = Math.min(x - QUARRY.x0, QUARRY.x1 - x, y - QUARRY.y0, QUARRY.y1 - y);
  if (edge < 2 && rnd() < 0.6) continue;
  set(ground, x, y, rnd() < 0.3 ? 'dirt_v2' : 'gravel');
}
// tasli yamacin arkasindaki kaya duvari (harita siniri gibi davranir)
for (let x = QUARRY.x0 + 6; x <= QUARRY.x1; x++) {
  set(decor, x, QUARRY.y0 - 1, 'cliff_face');
  set(ground, x, QUARRY.y0 - 2, 'cliff_top');
  block(x, QUARRY.y0 - 1); block(x, QUARRY.y0 - 2);
  reserve(x, QUARRY.y0 - 1); reserve(x, QUARRY.y0 - 2);
}

// --- Nehir (batidan asagi akar) ---------------------------------------------
function riverCenter(y) { return 14 + Math.round(4 * Math.sin(y / 13) + 2 * Math.sin(y / 5)); }
for (let y = 0; y < H; y++) {
  const c = riverCenter(y);
  for (let d = -3; d <= 3; d++) {
    const x = c + d;
    const name = Math.abs(d) <= 1 ? 'water_deep' : 'water';
    set(ground, x, y, name);
    block(x, y); reserve(x, y);
  }
  set(ground, c - 4, y, 'sand'); set(ground, c + 4, y, 'sand_v2');
  reserve(c - 4, y); reserve(c + 4, y);
}

// --- Golet (kuzeybatida, cayirda) -------------------------------------------
(() => {
  const cx = 36, cy = 30, r = 7;
  for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d <= r - 2) { set(ground, x, y, 'water_deep'); block(x, y); reserve(x, y); }
    else if (d <= r) { set(ground, x, y, 'water'); block(x, y); reserve(x, y); }
    else if (d <= r + 1) { set(ground, x, y, 'sand'); reserve(x, y); }
  }
})();

/* ========================================================================== */
/* 3) YOLLAR + KOPRU                                                          */
/* ========================================================================== */
const PATH_MIX = ['path', 'path', 'path_v2'];

// Ana dogu-bati yolu
for (let x = 0; x < W; x++) for (let y = 62; y <= 65; y++) {
  set(ground, x, y, pick(PATH_MIX)); reserve(x, y);
}
// Kuzey-guney yolu
for (let y = 24; y <= 112; y++) for (let x = 62; x <= 65; x++) {
  set(ground, x, y, pick(PATH_MIX)); reserve(x, y);
}
// Nehir uzerindeki ahsap kopru (yolu kesmesin diye carpismayi kaldiriyoruz)
for (let y = 61; y <= 66; y++) {
  const c = riverCenter(y);
  for (let d = -5; d <= 5; d++) {
    const x = c + d;
    set(ground, x, y, 'bridge_wood');
    block(x, y, 0);
    reserve(x, y);
  }
}

/* ========================================================================== */
/* 4) KASABA: Meadowbrook meydani + binalar                                   */
/* ========================================================================== */
const TOWN = { x0: 52, y0: 52, x1: 76, y1: 76 };
for (let y = 56; y <= 72; y++) for (let x = 56; x <= 72; x++) {
  set(ground, x, y, rnd() < 0.15 ? 'stone_floor' : 'cobble'); reserve(x, y);
}

/**
 * Bina: ust satirlar CATI -> overlay katmani (oyuncu arkasindan gecebilir),
 *       alt 2 satir DUVAR -> decor katmani + carpisma.
 */
function house(x0, y0, w, h) {
  const roofH = h - 2;
  for (let y = y0; y < y0 + roofH; y++) for (let x = x0; x < x0 + w; x++) {
    set(overlay, x, y, y === y0 + roofH - 1 ? 'roof_red_edge' : 'roof_red');
    reserve(x, y);
  }
  for (let y = y0 + roofH; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    set(decor, x, y, y === y0 + roofH ? 'wall_stone_top' : 'wall_stone');
    block(x, y); reserve(x, y);
  }
  const doorX = x0 + (w >> 1);
  set(decor, doorX, y0 + h - 1, 'wood_floor');   // kapi (ic mekan sahnesi ileride)
  return { doorX, doorY: y0 + h - 1 };
}

// === BUILDING_LAYOUT ===  (Tiled'da tasimak serbest; burasi sadece ilk tohum)
const HOUSES = [
  { name: 'town_hall',   x: 58, y: 44, w: 12, h: 8 },
  { name: 'smithy',      x: 44, y: 56, w: 7,  h: 6 },
  { name: 'general_shop',x: 78, y: 56, w: 7,  h: 6 },
  { name: 'kitchen',     x: 44, y: 68, w: 7,  h: 6 },
  { name: 'lodge',       x: 78, y: 68, w: 7,  h: 6 },
];
// === /BUILDING_LAYOUT ===
const houseDoors = HOUSES.map((hh) => ({ ...hh, ...house(hh.x, hh.y, hh.w, hh.h) }));

// Meydan cevresine cit degil, birkac fener/agac icin bosluk birak
for (let x = TOWN.x0; x <= TOWN.x1; x++) { reserve(x, TOWN.y0); reserve(x, TOWN.y1); }

/* ========================================================================== */
/* 5) CIFTLIK ALANI (guneybati)                                               */
/* ========================================================================== */
const FARM = { x0: 24, y0: 86, x1: 46, y1: 108 };
for (let y = FARM.y0; y <= FARM.y1; y++) for (let x = FARM.x0; x <= FARM.x1; x++) {
  set(ground, x, y, 'farm_dry'); reserve(x, y);
}
for (let x = FARM.x0 - 1; x <= FARM.x1 + 1; x++) {
  for (const y of [FARM.y0 - 1, FARM.y1 + 1]) {
    if (x === FARM.x0 + 11) continue;                       // giris bosluğu
    set(decor, x, y, 'fence_h'); block(x, y); reserve(x, y);
  }
}
for (let y = FARM.y0 - 1; y <= FARM.y1 + 1; y++) {
  for (const x of [FARM.x0 - 1, FARM.x1 + 1]) {
    set(decor, x, y, 'fence_v'); block(x, y); reserve(x, y);
  }
}

/* ========================================================================== */
/* 6) HARITA SINIRI                                                           */
/* ========================================================================== */
for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
  if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) {
    set(ground, x, y, 'dark_grass'); set(decor, x, y, 'cliff_face');
    block(x, y); reserve(x, y);
  }
}

/* ========================================================================== */
/* 7) SPAWN NOKTALARI                                                         */
/*    Bunlar Tiled'da "spawns" obje katmaninda gorunur ve elle tasinabilir.    */
/*    Sunucu bunlari data/resource_nodes.json + data/mobs.json ile eslestirir. */
/* ========================================================================== */
const spawns = [];
let objId = 1;
function addSpawn(kind, tx, ty, extra = {}) {
  spawns.push({
    id: objId++,
    name: kind,
    type: 'spawn',
    point: true,
    rotation: 0,
    visible: true,
    width: 0, height: 0,
    x: tx * TS + TS / 2,
    y: ty * TS + TS,                            // ayak noktasi: tile'in alt kenari
    properties: [
      { name: 'kind', type: 'string', value: kind },
      ...Object.entries(extra).map(([k, v]) => ({
        name: k, type: typeof v === 'number' ? 'int' : 'string', value: v,
      })),
    ],
  });
}

/** Bir bolgeye izgara + jitter ile dagit; dolu/rezerve tile'lari atlar. */
function scatter(region, step, chance, kindFn, footprint = 1) {
  for (let y = region.y0; y <= region.y1; y += step) {
    for (let x = region.x0; x <= region.x1; x += step) {
      if (rnd() > chance) continue;
      const tx = x + rndInt(-1, 1), ty = y + rndInt(-1, 1);
      let ok = true;
      for (let dy = 0; dy < footprint && ok; dy++) for (let dx = 0; dx < footprint; dx++) {
        const cx = tx + dx, cy = ty + dy;
        if (!inside(cx, cy) || solid[idx(cx, cy)] || reserved[idx(cx, cy)]) { ok = false; break; }
      }
      if (!ok) continue;
      addSpawn(kindFn(tx, ty), tx, ty);
      for (let dy = 0; dy < footprint; dy++) for (let dx = 0; dx < footprint; dx++) reserve(tx + dx, ty + dy);
    }
  }
}

// === TREE_SPAWNS ===
scatter(FOREST, 3, 0.72, () => (rnd() < 0.45 ? 'tree_oak' : rnd() < 0.7 ? 'tree_pine' : 'tree_birch'), 2);
scatter({ x0: 20, y0: 8, x1: 58, y1: 50 }, 7, 0.35, () => (rnd() < 0.7 ? 'tree_oak' : 'tree_birch'), 2);
scatter({ x0: 22, y0: 70, x1: 58, y1: 118 }, 8, 0.30, () => 'tree_oak', 2);
scatter({ x0: 70, y0: 84, x1: 86, y1: 118 }, 6, 0.35, () => 'tree_pine', 2);
// === /TREE_SPAWNS ===

// === BUSH_AND_PLANT_SPAWNS ===
scatter({ x0: FOREST.x0 - 4, y0: FOREST.y0, x1: FOREST.x0 + 8, y1: FOREST.y1 }, 4, 0.35, () => 'bush_berry');
scatter({ x0: 20, y0: 20, x1: 58, y1: 58 }, 5, 0.28, () => (rnd() < 0.6 ? 'plant_fiber' : 'bush_berry'));
scatter({ x0: 24, y0: 68, x1: 58, y1: 118 }, 5, 0.30, () => 'plant_fiber');
scatter({ x0: 26, y0: 22, x1: 48, y1: 44 }, 4, 0.25, () => 'herb_patch');   // golet cevresi
scatter({ x0: 6, y0: 8, x1: 26, y1: 118 }, 6, 0.25, () => 'herb_patch');    // nehir kiyisi
// === /BUSH_AND_PLANT_SPAWNS ===

// === ORE_SPAWNS ===
/* Komurun KENDI damari var (BLOK R1). Eskiden sadece bakir/demir damarindan
 * yan urun olarak dusuyordu: komur uc tarifin girdisi oldugu icin (bakir
 * kulce, demir kulce, tugla) "bakir islemek icin once bakir kazmak" gibi
 * kendi kuyrugunu isiran bir dongu vardi. */
scatter(QUARRY, 4, 0.5, () => (rnd() < 0.45 ? 'ore_stone' : rnd() < 0.68 ? 'ore_copper' : rnd() < 0.86 ? 'ore_coal' : 'ore_iron'), 1);
scatter({ x0: 66, y0: 96, x1: 88, y1: 120 }, 6, 0.3, () => 'ore_stone');
// === /ORE_SPAWNS ===

// === MOB_SPAWNS ===
/* KASABANIN KIRINDA YABAN DOMUZU DEGIL EVCIL DOMUZ.
 * Yaban domuzu (32 can, 8 hasar, karsilik veren huy) baslangic sahnesinde
 * fazlaydi: yeni oyuncu ilk etini ve ilk derisini alamiyordu. Yaban domuzu
 * aynen duruyor - ama Karanlik Orman ve Dag Gecidi'nde (tools/gen-biomes.js).
 * Koyunlar ve ari kovanlari EXTRA_SPAWNS'ta (server/game/spawns.js). */
scatter({ x0: 76, y0: 10, x1: 96, y1: 50 }, 8, 0.6, () => 'mob_pig');
scatter({ x0: 30, y0: 74, x1: 60, y1: 118 }, 9, 0.6, () => 'mob_slime');
scatter({ x0: 86, y0: 76, x1: 122, y1: 120 }, 10, 0.5, () => 'mob_slime');
scatter({ x0: 20, y0: 10, x1: 60, y1: 46 }, 12, 0.5, () => 'mob_crow');
// === /MOB_SPAWNS ===

// === TOWN_NPC_AND_STATION_SPAWNS ===  (kasaba meydani - elle yerlestirildi)
//
// DIKKAT: Asagidakiler BLOK B2'de BINA ICINE tasindi. Buraya geri eklersen
// ayni NPC/istasyondan IKI TANE olur - biri meydanda, biri binanin icinde:
//   npc_elder        -> indoor_town_hall      station_forge    -> indoor_smithy
//   npc_merchant     -> indoor_general_shop   station_campfire -> indoor_kitchen
//   npc_trainer      -> indoor_smithy         station_loom     -> indoor_lodge
// Ic mekan yerlesimleri: tools/gen-indoor-scenes.js -> INDOOR_TABLE
//
// Meydanda kalan tek istasyon: herkese acik uretim tezgahi.
addSpawn('station_workbench', 60, 58);
// === /TOWN_NPC_AND_STATION_SPAWNS ===

/* ========================================================================== */
/* 8) BOLGELER (zones) - oyuncu baslangici, guvenli bolge                     */
/* ========================================================================== */
const zones = [
  {
    id: objId++, name: 'player_start', type: 'zone', point: true,
    x: 64 * TS, y: 66 * TS, width: 0, height: 0, rotation: 0, visible: true,
    properties: [{ name: 'kind', type: 'string', value: 'player_start' }],
  },
  {
    id: objId++, name: 'town_safe_zone', type: 'zone', point: false,
    x: TOWN.x0 * TS, y: TOWN.y0 * TS,
    width: (TOWN.x1 - TOWN.x0) * TS, height: (TOWN.y1 - TOWN.y0) * TS,
    rotation: 0, visible: true,
    properties: [{ name: 'kind', type: 'string', value: 'safe' }],
  },
  ...houseDoors.map((h) => ({
    id: objId++, name: `door_${h.name}`, type: 'zone', point: true,
    x: h.doorX * TS + TS / 2, y: h.doorY * TS + TS, width: 0, height: 0,
    rotation: 0, visible: true,
    properties: [
      { name: 'kind', type: 'string', value: 'door' },
      { name: 'building', type: 'string', value: h.name },
    ],
  })),
];

/* ========================================================================== */
/* 9) CARPISMA KATMANI                                                        */
/*    AYRI bir tile katmani. Dolu = gecilmez. Tiled'da kirmizi kare gorunur.  */
/* ========================================================================== */
const collision = solid.map((s) => (s ? gid('marker_red') : 0));

/* ========================================================================== */
/* 10) DOSYALARI YAZ                                                          */
/* ========================================================================== */
function writeIfAbsent(relPath, content) {
  const abs = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandi (zaten var): ${relPath}`); return false; }
  fs.writeFileSync(abs, content, 'utf8');
  console.log(`  + yazildi: ${relPath}`);
  return true;
}

const tilesetRows = Math.ceil(TILE_NAMES.length / TILESET_COLUMNS);
const tsj = {
  columns: TILESET_COLUMNS,
  image: `${TILESET_NAME}.png`,
  imagewidth: TILESET_COLUMNS * TS,
  imageheight: tilesetRows * TS,
  margin: 0,
  name: TILESET_NAME,
  spacing: 0,
  tilecount: TILE_NAMES.length,
  tiledversion: '1.10.2',
  tileheight: TS,
  tilewidth: TS,
  type: 'tileset',
  version: '1.10',
  // Tiled'da her tile'in adi gorunsun diye ozellik olarak yaziyoruz
  tiles: TILE_NAMES.map((n, i) => {
    const t = { id: i, properties: [{ name: 'name', type: 'string', value: n }] };
    /* AKAN SU: animasyon TILESET'te tanimli, haritada degil. Haritada hep
     * duz 'water' durur; hangi karelerle canlanacagini burasi soyler.
     * Boylece su akmaya baslarken tek bir harita dosyasi degismedi. */
    const anim = TILE_ANIMATIONS[n];
    if (anim) {
      t.animation = anim.frames.map((f) => ({
        tileid: TILE_NAMES.indexOf(f),
        duration: anim.frameMs,
      }));
    }
    return t;
  }),
};

const tileLayer = (id, name, data, extra = {}) => ({
  data, height: H, width: W, id, name,
  opacity: 1, type: 'tilelayer', visible: true, x: 0, y: 0, ...extra,
});

const tmj = {
  compressionlevel: -1,
  height: H,
  width: W,
  infinite: false,
  orientation: 'orthogonal',
  renderorder: 'right-down',
  tiledversion: '1.10.2',
  tileheight: TS,
  tilewidth: TS,
  type: 'map',
  version: '1.10',
  nextlayerid: 7,
  nextobjectid: objId,
  backgroundcolor: '#1a2b1e',
  properties: [
    { name: 'sceneId', type: 'string', value: 'meadowbrook' },
    { name: 'displayName', type: 'string', value: 'Meadowbrook' },
    { name: 'ambient', type: 'string', value: 'meadow' },
  ],
  tilesets: [{ firstgid: 1, source: `../tilesets/${TILESET_NAME}.tsj` }],
  layers: [
    tileLayer(1, 'ground', ground),
    tileLayer(2, 'decor', decor),
    tileLayer(3, 'overlay', overlay, { properties: [{ name: 'aboveEntities', type: 'bool', value: true }] }),
    tileLayer(4, 'collision', collision, {
      opacity: 0.45, visible: true,
      properties: [{ name: 'collision', type: 'bool', value: true }],
    }),
    {
      draworder: 'topdown', id: 5, name: 'spawns', objects: spawns,
      opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0,
    },
    {
      draworder: 'topdown', id: 6, name: 'zones', objects: zones,
      opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0,
    },
  ],
};

console.log('\nCROCUS PLAINS - harita tohumlama');
console.log(FORCE ? '(--force: var olan dosyalarin uzerine YAZILACAK)\n' : '(var olan dosyalar korunur; ustune yazmak icin --force)\n');
writeIfAbsent(`assets/tilesets/${TILESET_NAME}.tsj`, JSON.stringify(tsj, null, 1));
writeIfAbsent('assets/maps/meadowbrook.tmj', JSON.stringify(tmj));

const counts = spawns.reduce((m, s) => { m[s.name] = (m[s.name] || 0) + 1; return m; }, {});
console.log(`\nHarita: ${W}x${H} tile (${W * TS}x${H * TS} px)`);
console.log(`Carpisma tile sayisi: ${solid.reduce((a, b) => a + b, 0)}`);
console.log('Spawn noktalari:');
Object.entries(counts).sort().forEach(([k, v]) => console.log(`  ${k.padEnd(20)} ${v}`));
console.log(`  TOPLAM               ${spawns.length}`);
console.log('\nTiled ile ac: assets/maps/meadowbrook.tmj');
