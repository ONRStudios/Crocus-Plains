/**
 * tools/gen-plots.js
 * ---------------------------------------------------------------------------
 * BLOK E1 - ARAZI BOLGESI
 *
 * NEDEN VAR:
 *   BLOK E: "Araziler ayri bir 'sur arasi bolgede' DEGIL, sehre KOMSU Wild
 *   haritasinin icindedir. Araziler arasi: dar yuruyus yollari + araliıkli
 *   ortak kuyular. Yol kenarlarinda mesale direkleri (los, aralikli isik).
 *   Sehir basina 200-300+ arazi. TUM ARAZILER ESIT BUYUKLUKTE olmali."
 *
 * NE URETIR:
 *   assets/maps/homestead.tmj  - arazi bolgesi (Tiled ile acilir)
 *   data/scenes.json           - sahne satiri
 *   assets/maps/meadowbrook.tmj- YAMA: DOGU kenarini acar, gecit + varis koyar
 *
 * PARSELLER "plots" OBJE KATMANINDA DURUR
 * ----------------------------------------
 * Her arazi bir DIKDORTGEN objedir; adi (ornek "homestead_A01") o parselin
 * kimligidir. Sunucu parselleri buradan okur - kodda tek bir koordinat yoktur.
 *
 *   Gercek haritayi cizdiginde: Tiled'i ac, dikdortgenleri istedigin yere
 *   surukle, buyut, sil, yenisini ekle. SAHIPLIK OBJENIN ADINA baglidir;
 *   adi ayni kaldigi surece parseli tasimak sahibini degistirmez.
 *   (Ayrinti: server/game/plots.js ve docs/CONTENT.md bolum 20.)
 *
 * TEKRAR CALISTIRILABILIR: var olani bozmaz. Yeniden uretmek icin:
 *   npm run gen:plots -- --force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILESET_NAME, TILE_SIZE, gid } from '../shared/tiles.js';
import { eskiUreticiDur } from './dunya/koruma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const TS = TILE_SIZE;

const HUB_MAP_REL = 'assets/maps/meadowbrook.tmj';
const HUB_SCENE = 'meadowbrook';

const SCENE_ID = 'homestead';
const SCENE_NAME = 'Çayır Arazileri';
const MAP_REL = `assets/maps/${SCENE_ID}.tmj`;
/** Bolge Meadowbrook'un DOGUSUNDA. Bati/kuzey/guney biyomlara ayrilmis. */
const SIDE = 'east';
const SEED = 26082026;

/* ==========================================================================
 * === PLOT_LAYOUT ===
 * Bolgenin izgarasi. Tek yerden ayarlanir, sonra: npm run gen:plots -- --force
 *
 * Master prompt'un onerisi 24x24 parsel + 3 tile yoldu; ilk bolge 20x20 ile
 * uretildi (ayni parsel sayisi, daha kucuk dosya). Degistirirsen
 * data/plots.json -> layout.expectedTiles degerini de guncelle, yoksa sunucu
 * acilista "beklenen olcu bu degildi" diye uyarir.
 * ========================================================================== */
const LAYOUT = {
  plot: { w: 20, h: 20 },   // TUM ARAZILER ESIT BUYUKLUKTE (BLOK E - dogrulanir)
  road: 3,                  // araziler arasi DAR yuruyus yolu
  cols: 15,
  rows: 14,                 // 15 x 14 = 210 arazi  ("sehir basina 200-300+")
  edge: 2,                  // bolge kenar duvari
  entry: 10,                // gecidin ic tarafinda hizmet seridi (durak, tabela)
  wellEvery: 3,             // kac kavsakta bir ORTAK KUYU
  torchEvery: 2,            // kac kavsakta bir STATIK ISIK (los, aralikli aydinlatma)
};
// === /PLOT_LAYOUT ===

/** Gecit acikliginin genisligi (tile). gen-biomes.js ile AYNI olmali. */
const GATE_W = 6;

/* --- Izgara hesabi ------------------------------------------------------- */
const CELL_W = LAYOUT.plot.w + LAYOUT.road;
const CELL_H = LAYOUT.plot.h + LAYOUT.road;
const W = LAYOUT.edge + LAYOUT.entry + LAYOUT.cols * CELL_W + LAYOUT.road + LAYOUT.edge;
const H = LAYOUT.edge + LAYOUT.rows * CELL_H + LAYOUT.road + LAYOUT.edge;

/** c. dikey yolun ilk tile'i (c = 0..cols) */
const roadX = (c) => LAYOUT.edge + LAYOUT.entry + c * CELL_W;
/** r. yatay yolun ilk tile'i (r = 0..rows) */
const roadY = (r) => LAYOUT.edge + r * CELL_H;
/** (c, r) parselinin sol-ust tile'i */
const plotX = (c) => roadX(c) + LAYOUT.road;
const plotY = (r) => roadY(r) + LAYOUT.road;

/** Parsel adi: sutun harfi + satir numarasi -> "homestead_C07" */
const COL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const plotKey = (c, r) => `${SCENE_ID}_${COL_LETTERS[c] ?? `X${c}`}${String(r + 1).padStart(2, '0')}`;

/* --- Yardimcilar --------------------------------------------------------- */
let _seed = SEED;
const R = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };

function hash2(x, y, s) {
  let h = x * 374761393 + y * 668265263 + s * 2246822519;
  h = (h ^ (h >>> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return (h ^ (h >>> 16)) / 4294967296;
}
function noise(x, y, scale, s) {
  const fx = x / scale, fy = y / scale;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const sx = fx - x0, sy = fy - y0;
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s);
  const c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  const top = a + (b - a) * sx;
  const bot = c + (d - c) * sx;
  return top + (bot - top) * sy;
}

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const writeJson = (rel, obj, pretty = false) => {
  // Yeni uretecle yapilmis haritaya (uretec: meadow-v2) yazmaz
  if (rel.endsWith('.tmj') && fs.existsSync(path.join(ROOT, rel))) eskiUreticiDur(rel, readJson(rel));
  fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(obj, null, pretty ? 2 : undefined), 'utf8');
  console.log(`  + yazildi: ${rel}`);
};
const prop = (name, value, type = 'string') => ({ name, type, value });

const OPPOSITE = { west: 'east', east: 'west', north: 'south', south: 'north' };
const FACING_IN = { west: 'left', east: 'right', north: 'up', south: 'down' };

/* ==========================================================================
 * GECIT GEOMETRISI
 * gen-biomes.js'teki ile AYNI hesap - iki haritanin acikligi ust uste gelsin.
 * ========================================================================== */
function gateOnSide(side, w, h) {
  const cx = w >> 1, cy = h >> 1, half = GATE_W >> 1;
  if (side === 'west') return { x0: 0, x1: 1, y0: cy - half, y1: cy + half - 1 };
  if (side === 'east') return { x0: w - 2, x1: w - 1, y0: cy - half, y1: cy + half - 1 };
  if (side === 'north') return { y0: 0, y1: 1, x0: cx - half, x1: cx + half - 1 };
  return { y0: h - 2, y1: h - 1, x0: cx - half, x1: cx + half - 1 };
}
function gatePath(side, w, h) {
  const g = gateOnSide(side, w, h), out = [];
  for (let i = 2; i < 7; i++) {
    for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) {
      if (side === 'west') out.push([x + i, y]);
      else if (side === 'east') out.push([x - i, y]);
      else if (side === 'north') out.push([x, y + i]);
      else out.push([x, y - i]);
    }
  }
  return out;
}
function gateRect(side, w, h) {
  const g = gateOnSide(side, w, h);
  return { x: g.x0 * TS, y: g.y0 * TS, w: (g.x1 - g.x0 + 1) * TS, h: (g.y1 - g.y0 + 1) * TS };
}
function gateEntry(side, w, h) {
  const g = gateOnSide(side, w, h);
  const cx = ((g.x0 + g.x1) / 2) | 0, cy = ((g.y0 + g.y1) / 2) | 0;
  if (side === 'west') return { x: (g.x1 + 4) * TS + TS / 2, y: cy * TS + TS };
  if (side === 'east') return { x: (g.x0 - 4) * TS + TS / 2, y: cy * TS + TS };
  if (side === 'north') return { x: cx * TS + TS / 2, y: (g.y1 + 4) * TS + TS };
  return { x: cx * TS + TS / 2, y: (g.y0 - 4) * TS + TS };
}

/* ==========================================================================
 * 1) ARAZI BOLGESI HARITASI
 * ========================================================================== */
function buildRegion() {
  _seed = SEED;
  const idx = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  const ground = new Array(W * H).fill(0);
  const decor = new Array(W * H).fill(0);
  const overlay = new Array(W * H).fill(0);
  const solid = new Array(W * H).fill(0);

  const set = (layer, x, y, name) => { if (inside(x, y)) layer[idx(x, y)] = gid(name); };
  const block = (x, y) => { if (inside(x, y)) solid[idx(x, y)] = 1; };

  /* --- a) Taban: cayir --------------------------------------------------- */
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = noise(x, y, 9, SEED + 1);
    set(ground, x, y, n > 0.62 ? 'grass_v2' : n < 0.34 ? 'grass_v3' : 'grass');
  }

  /* --- b) Parsel icleri: seyrek cicek (SADECE zemin, entity degil) -------
   * BLOK E: "Ici tamamen SANDBOX." Parsellerin ustune agac/maden koymuyoruz;
   * oyuncu kendi tarlasini, evini, agilini kuracak. Cicekler sadece bos
   * arsanin olu gorunmemesi icin. */
  for (let r = 0; r < LAYOUT.rows; r++) {
    for (let c = 0; c < LAYOUT.cols; c++) {
      const x0 = plotX(c), y0 = plotY(r);
      for (let y = y0; y < y0 + LAYOUT.plot.h; y++) {
        for (let x = x0; x < x0 + LAYOUT.plot.w; x++) {
          if (noise(x, y, 4, SEED + 5) > 0.80) {
            set(decor, x, y, R() < 0.5 ? 'grass_flower_w' : 'grass_flower_p');
          }
        }
      }
    }
  }

  /* --- c) DAR YURUYUS YOLLARI (BLOK E) ----------------------------------- */
  const yolMu = new Array(W * H).fill(0);
  const yolDose = (x, y) => {
    if (!inside(x, y)) return;
    yolMu[idx(x, y)] = 1;
    decor[idx(x, y)] = 0;
    set(ground, x, y, noise(x, y, 5, SEED + 9) > 0.55 ? 'path_v2' : 'path');
  };
  for (let c = 0; c <= LAYOUT.cols; c++) {
    for (let y = LAYOUT.edge; y < H - LAYOUT.edge; y++) {
      for (let i = 0; i < LAYOUT.road; i++) yolDose(roadX(c) + i, y);
    }
  }
  for (let r = 0; r <= LAYOUT.rows; r++) {
    for (let x = LAYOUT.edge; x < W - LAYOUT.edge; x++) {
      for (let i = 0; i < LAYOUT.road; i++) yolDose(x, roadY(r) + i);
    }
  }
  // Gecidin ic tarafindaki hizmet seridi - durak ve tabela buraya sigsin
  for (let y = LAYOUT.edge; y < H - LAYOUT.edge; y++) {
    for (let x = LAYOUT.edge; x < LAYOUT.edge + LAYOUT.entry; x++) yolDose(x, y);
  }

  /* --- d) Kenar duvari (gecit acikligi haric) ---------------------------- */
  const kapiYonu = OPPOSITE[SIDE];                    // bolgenin BATI kenari
  const kapi = gateOnSide(kapiYonu, W, H);
  const kapidaMi = (x, y) => x >= kapi.x0 && x <= kapi.x1 && y >= kapi.y0 && y <= kapi.y1;

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= LAYOUT.edge && y >= LAYOUT.edge && x < W - LAYOUT.edge && y < H - LAYOUT.edge) continue;
    if (kapidaMi(x, y)) { set(ground, x, y, 'path'); decor[idx(x, y)] = 0; solid[idx(x, y)] = 0; continue; }
    set(ground, x, y, 'dark_grass');
    set(decor, x, y, 'cliff_face');
    block(x, y);
  }
  for (const [px, py] of gatePath(kapiYonu, W, H)) { set(ground, px, py, 'path'); decor[idx(px, py)] = 0; }

  /* --- e) Spawn'lar: kuyu ve ulasim duragi; ayrica statik isiklar -------- */
  const spawns = [];
  let sid = 1;
  const addSpawn = (kind, tx, ty, extra = []) => {
    spawns.push({
      id: sid++, name: kind, type: 'spawn', point: true,
      x: tx * TS + TS / 2, y: ty * TS + TS, width: 0, height: 0,
      rotation: 0, visible: true,
      properties: [prop('kind', kind), ...extra],
    });
  };

  /**
   * STATIK ISIKLAR - haritanin 'lights' katmani.
   *
   * Bunlar ENTITY DEGIL: carpismalari, sprite'lari, etkilesimleri yok.
   * Sadece "su noktadan su yaricapta isik cikar" derler; olcusu
   * data/lights.json icindeki tur tanimindan gelir. Isigin kendi cizimi
   * haritanin sanatinda durur (duvar mesalesi, ates cukuru).
   */
  const lights = [];
  let lid = 1;
  const addLight = (tur, tx, ty) => {
    lights.push({
      id: lid++, name: `isik_${String(lid - 1).padStart(3, '0')}`,
      type: 'lights', point: true,
      // Isik tile'in TAM ORTASINDA - ayak noktasi yok, cunku govdesi yok
      x: tx * TS + TS / 2, y: ty * TS + TS / 2, width: 0, height: 0,
      rotation: 0, visible: true,
      properties: [prop('kind', tur)],
    });
  };

  /**
   * KAVSAKLAR. BLOK E: "araliksiz" degil "ARALIKLI" - her kavsaga koymuyoruz.
   * Kuyu ortak kullanim noktasi, isik ise los aydinlatma. Kuyunun carpisma
   * kutusu var, isigin yok - o yuzden ayni kavsaga dusmemeleri artik bir
   * gecis meselesi degil, sadece gorunum: kuyunun dibi zaten aydinlik olur.
   */
  const orta = (LAYOUT.road - 1) >> 1;
  let kuyu = 0, mesale = 0;
  for (let r = 0; r <= LAYOUT.rows; r++) {
    for (let c = 0; c <= LAYOUT.cols; c++) {
      const tx = roadX(c) + orta, ty = roadY(r) + orta;
      const kuyuMu = c % LAYOUT.wellEvery === 1 && r % LAYOUT.wellEvery === 1;
      if (kuyuMu) { addSpawn('station_well', tx, ty); kuyu++; continue; }
      if (c % LAYOUT.torchEvery === 0 && r % LAYOUT.torchEvery === 0) { addLight('torch', tx, ty); mesale++; }
    }
  }

  /**
   * ULASIM DURAGI (BLOK E: "Bolgede bir at arabasi istasyonu olur:
   * sehre ucuz gidis-gelis"). Hizmet seridinde, gecidin biraz yaninda.
   */
  const varis = gateEntry(kapiYonu, W, H);
  const durakTx = LAYOUT.edge + LAYOUT.entry - 3;
  const durakTy = Math.floor(varis.y / TS) - 4;
  addSpawn('station_coach', durakTx, durakTy, [prop('label', SCENE_NAME)]);
  addSpawn('station_signpost', durakTx, durakTy + 8);

  /* --- f) Parseller: "plots" obje katmani -------------------------------- */
  const plots = [];
  let pid = 2000;
  for (let r = 0; r < LAYOUT.rows; r++) {
    for (let c = 0; c < LAYOUT.cols; c++) {
      plots.push({
        id: pid++, name: plotKey(c, r), type: 'plot', point: false,
        x: plotX(c) * TS, y: plotY(r) * TS,
        width: LAYOUT.plot.w * TS, height: LAYOUT.plot.h * TS,
        rotation: 0, visible: true,
        properties: [prop('kind', 'plot')],
      });
    }
  }

  /* --- g) Zone'lar: donus gecidi + varis noktasi ------------------------- */
  const zones = [];
  let zid = 500;
  const addZone = (o) => { zones.push({ id: zid++, rotation: 0, visible: true, ...o }); };

  const donusKapi = gateRect(kapiYonu, W, H);
  addZone({
    name: `from_${HUB_SCENE}`, type: 'zone', point: true,
    x: varis.x, y: varis.y, width: 0, height: 0,
    properties: [prop('kind', 'entry'), prop('facing', FACING_IN[kapiYonu])],
  });
  addZone({
    name: 'player_start', type: 'zone', point: true,
    x: varis.x, y: varis.y, width: 0, height: 0,
    properties: [prop('kind', 'player_start')],
  });
  addZone({
    name: `gate_${HUB_SCENE}`, type: 'zone', point: false,
    x: donusKapi.x, y: donusKapi.y, width: donusKapi.w, height: donusKapi.h,
    properties: [
      prop('kind', 'portal'),
      prop('to', HUB_SCENE),
      prop('toEntry', `from_${SCENE_ID}`),
      prop('mode', 'walk'),
      prop('label', 'Meadowbrook'),
    ],
  });

  const tileLayer = (id, name, data, extra = {}) => ({
    data, height: H, width: W, id, name,
    opacity: 1, type: 'tilelayer', visible: true, x: 0, y: 0, ...extra,
  });

  console.log(`    ${LAYOUT.cols}x${LAYOUT.rows} = ${plots.length} parsel, ${kuyu} kuyu, ${mesale} mesale diregi`);

  return {
    compressionlevel: -1,
    width: W, height: H, infinite: false,
    orientation: 'orthogonal', renderorder: 'right-down',
    tiledversion: '1.10.2', version: '1.10', type: 'map',
    tilewidth: TS, tileheight: TS,
    nextlayerid: 9, nextobjectid: Math.max(sid, zid, pid, lid) + 1,
    properties: [
      prop('sceneId', SCENE_ID),
      prop('displayName', SCENE_NAME),
      prop('ambient', SCENE_ID),
    ],
    tilesets: [{ firstgid: 1, source: `../tilesets/${TILESET_NAME}.tsj` }],
    layers: [
      tileLayer(1, 'ground', ground),
      tileLayer(2, 'decor', decor),
      tileLayer(3, 'overlay', overlay, { properties: [prop('aboveEntities', true, 'bool')] }),
      tileLayer(4, 'collision', solid.map((s) => (s ? gid('marker_red') : 0)), {
        opacity: 0.45, properties: [prop('collision', true, 'bool')],
      }),
      { draworder: 'topdown', id: 5, name: 'spawns', objects: spawns, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
      { draworder: 'topdown', id: 6, name: 'zones', objects: zones, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
      /* ARAZILER. Tiled'da bu katmani ac, dikdortgenleri surukle - sahiplik
       * objenin ADINA bagli oldugu icin tasimak kimseyi arazisiz birakmaz. */
      { draworder: 'index', id: 7, name: 'plots', objects: plots, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0, color: '#e2ba4c' },
      /* STATIK ISIKLAR. Tiled'da nokta koy, kind = torch/firepit/lantern/...
       * radius yazarsan turun yaricapini ezersin (data/lights.json). */
      { draworder: 'topdown', id: 8, name: 'lights', objects: lights, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0, color: '#ffb45a' },
    ],
  };
}

/* ==========================================================================
 * 2) MEADOWBROOK YAMASI - dogu kenarini ac
 * ========================================================================== */
function patchHub() {
  const map = readJson(HUB_MAP_REL);
  const zones = map.layers.find((l) => l.name === 'zones');
  const gLayer = map.layers.find((l) => l.name === 'ground');
  const dLayer = map.layers.find((l) => l.name === 'decor');
  const cLayer = map.layers.find((l) => l.name === 'collision');
  if (!zones || !gLayer || !cLayer) { console.error(`  ! ${HUB_MAP_REL}: katman eksik`); return; }

  const gateName = `gate_${SCENE_ID}`;
  if (zones.objects.some((o) => o.name === gateName)) {
    console.log(`  - atlandi (gecit zaten var): ${SCENE_NAME}`);
    return;
  }

  const hw = map.width, hh = map.height;
  const hidx = (x, y) => y * hw + x;
  let objId = map.nextobjectid || 3000;

  const g = gateOnSide(SIDE, hw, hh);
  for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) {
    gLayer.data[hidx(x, y)] = gid('path');
    if (dLayer) dLayer.data[hidx(x, y)] = 0;
    cLayer.data[hidx(x, y)] = 0;
  }
  for (const [px, py] of gatePath(SIDE, hw, hh)) {
    gLayer.data[hidx(px, py)] = gid('path');
    if (dLayer) dLayer.data[hidx(px, py)] = 0;
    cLayer.data[hidx(px, py)] = 0;
  }

  const r = gateRect(SIDE, hw, hh);
  const e = gateEntry(SIDE, hw, hh);
  zones.objects.push({
    id: objId++, name: gateName, type: 'zone', point: false,
    x: r.x, y: r.y, width: r.w, height: r.h, rotation: 0, visible: true,
    properties: [
      prop('kind', 'portal'),
      prop('to', SCENE_ID),
      prop('toEntry', `from_${HUB_SCENE}`),
      prop('mode', 'walk'),
      prop('label', SCENE_NAME),
    ],
  });
  zones.objects.push({
    id: objId++, name: `from_${SCENE_ID}`, type: 'zone', point: true,
    x: e.x, y: e.y, width: 0, height: 0, rotation: 0, visible: true,
    properties: [prop('kind', 'entry'), prop('facing', FACING_IN[SIDE])],
  });

  map.nextobjectid = objId;
  writeJson(HUB_MAP_REL, map);
  console.log(`    ${SIDE} kenari acildi -> ${SCENE_NAME}`);
}

/* ==========================================================================
 * 3) SAHNE LISTESI
 * ========================================================================== */
function patchScenes() {
  const file = readJson('data/scenes.json');
  if (file.scenes.some((s) => s.id === SCENE_ID)) {
    console.log('  - atlandi (sahne zaten kayitli): data/scenes.json');
    return;
  }
  file.scenes.push({
    id: SCENE_ID,
    name: SCENE_NAME,
    map: MAP_REL,
    pvp: false,
    dayLengthMin: 48,
    ambient: SCENE_ID,
  });
  writeJson('data/scenes.json', file, true);
}

/* ==========================================================================
 * CALISTIR
 * ========================================================================== */
console.log('\nCROCUS PLAINS - arazi bolgesi (BLOK E1)\n');

if (!fs.existsSync(path.join(ROOT, HUB_MAP_REL))) {
  console.error(`HATA: ${HUB_MAP_REL} yok. Once ana haritayi uret:  npm run gen:map\n`);
  process.exit(1);
}
// Yeni Meadowbrook'a (uretec: meadow-v2) gecit acilmaz; hicbir sey yazmadan durur
eskiUreticiDur(HUB_MAP_REL, readJson(HUB_MAP_REL));

if (fs.existsSync(path.join(ROOT, MAP_REL)) && !FORCE) {
  console.log(`  - atlandi (zaten var): ${MAP_REL}`);
} else {
  writeJson(MAP_REL, buildRegion());
}

patchScenes();
patchHub();

console.log(`
Hazir. ${SCENE_NAME}: ${W}x${H} tile, ${LAYOUT.cols * LAYOUT.rows} esit parsel
  parsel  : ${LAYOUT.plot.w}x${LAYOUT.plot.h} tile
  yol     : ${LAYOUT.road} tile (dar yuruyus yolu)
  giris   : Meadowbrook'un DOGU kenarindan yuruyerek

  npm start

Arazi almak icin Kale'deki Tapu Memuru Rifat ile konus.
Parselleri tasimak icin Tiled'da haritayi ac -> "plots" obje katmani.

Yeniden uretmek icin:  npm run gen:plots -- --force
`);
