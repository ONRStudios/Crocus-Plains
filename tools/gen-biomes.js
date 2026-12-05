/**
 * tools/gen-biomes.js
 * ---------------------------------------------------------------------------
 * BLOK B3 - BIYOM HARITALARI VE HARITA KENARI GECITLERI
 *
 * NEDEN VAR:
 *   BLOK B, madde 1: "WILD (Dis Dunya) - Biyom bazli AYRI haritalar.
 *   Biyomlar arasi gecis: harita kenarindaki gecit noktalari."
 *   B1'de gecit motoru, B2'de bina icleri yapildi; dis dunya hala TEK
 *   haritaydi. Bu arac Meadowbrook'un cevresine komsu biyomlar acar.
 *
 * HER BIYOMUN BIR EKONOMIK KIMLIGI VAR (BLOK D):
 *   "tier'i yuksek madenci yoksa ust tier metal yok" - meslekler birbirine
 *   muhtac olacaksa hammadde de bir yerde YOGUNLASMALI. Meadowbrook her
 *   seyden biraz verir; asil kaynak komsularda:
 *     Karanlik Orman -> kereste      (oduncu)
 *     Dag Gecidi     -> cevher       (madenci)
 *     Sisli Bataklik -> ot ve mantar (simyaci/asci)
 *
 * NE URETIR:
 *   assets/maps/<biyom>.tmj    - biyom haritalari (Tiled ile acilir)
 *   data/scenes.json           - sahne satirlari
 *   assets/maps/meadowbrook.tmj- YAMA: kenar duvarini gecit yerinde acar,
 *                                yuruyus gecidi + varis noktasi koyar
 *
 * GECIT TIPI: mode="walk" - kenardaki acikliga yuruyunce gecersin.
 * Bina kapisi degil, bir yol; E'ye basmak gerekmez.
 *
 * TEKRAR CALISTIRILABILIR: var olani bozmaz. Haritayi yeniden uretmek icin:
 *   npm run gen:biomes -- --force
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

/* ==========================================================================
 * BIYOM TABLOSU
 *
 * side = biyomun Meadowbrook'a GORE yonu. Gecit ikisinin de o kenarinda acilir:
 *   side:'west'  -> Meadowbrook'un BATI kenari  <->  biyomun DOGU kenari
 * ========================================================================== */
// === BIOME_TABLE ===
const BIOMES = [
  {
    id: 'darkwood', name: 'Karanlık Orman', side: 'west',
    w: 96, h: 96, seed: 20260827,
    dayLengthMin: 48,
    /**
     * ZEMIN VE AGACLAR AYNI GURULTUYU PAYLASIR (scale 13, salt 7).
     * Acik yesil leke = aciklik = agacsiz. Iki ayri gurultu kullanirsak
     * "aciklik" gibi gorunen yerde agac biter, goz tutarsizlik yakalar.
     */
    ground: {
      base: 'dark_grass',
      patch: [
        { tile: 'dark_grass_v2', scale: 11, above: 0.52, salt: 1 },
        { tile: 'grass_v3', scale: 13, below: 0.34, salt: 7 },      // aciklik
      ],
    },
    // Kereste biyomu. Agaclar KORU halinde - aralarinda aciklik var,
    // yoksa gecilmez bir duvar olur (ilk denemede 595 agac cikmisti).
    scatter: [
      { kind: () => (R() < 0.5 ? 'tree_pine' : R() < 0.8 ? 'tree_oak' : 'tree_birch'),
        step: 4, chance: 0.85, foot: 2, clump: { scale: 13, below: 0.34, salt: 7 } },
      { kind: () => (R() < 0.6 ? 'bush_berry' : 'plant_fiber'), step: 6, chance: 0.4 },
      { kind: () => 'herb_patch', step: 10, chance: 0.25 },
      // SADECE GECE biter (nightOnly) - karanlikta disari cikmanin odulu
      { kind: () => 'glowcap', step: 13, chance: 0.30 },
      { kind: () => 'ore_stone', step: 15, chance: 0.28 },
      { kind: () => (R() < 0.6 ? 'mob_boar' : 'mob_crow'), step: 12, chance: 0.6 },
    ],
  },
  {
    id: 'stonepass', name: 'Dağ Geçidi', side: 'north',
    w: 96, h: 96, seed: 771103,
    dayLengthMin: 48,
    // Cakil tabani; toprak lekeleri ve tas duzlukler. Kar ayrica ekleniyor.
    ground: {
      base: 'gravel',
      patch: [
        { tile: 'dirt', scale: 10, above: 0.58, salt: 3 },
        { tile: 'stone_floor', scale: 6, above: 0.70, salt: 4 },
      ],
    },
    // Cevher biyomu: kaya kumeleri, seyrek cam agaci
    rock: true,
    scatter: [
      /* Komur burada BOL (BLOK R1): stonepass cevher biyomu, komurun asil
       * evi orasi. Sehir tas ocaginda daha seyrek bulunur. */
      { kind: () => (R() < 0.38 ? 'ore_stone' : R() < 0.60 ? 'ore_copper' : R() < 0.84 ? 'ore_coal' : 'ore_iron'),
        step: 5, chance: 0.7, clump: { scale: 10, below: 0.28, salt: 11 } },
      { kind: () => 'tree_pine', step: 10, chance: 0.35, foot: 2, clump: { scale: 14, below: 0.45, salt: 12 } },
      { kind: () => 'plant_fiber', step: 12, chance: 0.2 },
      { kind: () => (R() < 0.7 ? 'mob_boar' : 'mob_crow'), step: 13, chance: 0.55 },
    ],
  },
  {
    id: 'mirefen', name: 'Sisli Bataklık', side: 'south',
    w: 96, h: 96, seed: 90210,
    dayLengthMin: 48,
    // Camur tabani, aralarda koyu cim adacigi
    ground: {
      base: 'mud',
      patch: [
        { tile: 'dark_grass', scale: 9, above: 0.5, salt: 5 },
        { tile: 'dark_grass_v2', scale: 5, above: 0.72, salt: 6 },
      ],
    },
    // Ot biyomu: su birikintileri, bol ot
    pools: true,
    scatter: [
      { kind: () => 'herb_patch', step: 5, chance: 0.7, clump: { scale: 9, below: 0.3, salt: 21 } },
      // Bataklik ay mantari icin en uygun yer - nemli ve karanlik
      { kind: () => 'glowcap', step: 9, chance: 0.42, clump: { scale: 11, below: 0.38, salt: 31 } },
      { kind: () => (R() < 0.7 ? 'plant_fiber' : 'bush_berry'), step: 6, chance: 0.42 },
      { kind: () => (R() < 0.7 ? 'tree_birch' : 'tree_oak'),
        step: 9, chance: 0.4, foot: 2, clump: { scale: 12, below: 0.42, salt: 22 } },
      { kind: () => (R() < 0.75 ? 'mob_slime' : 'mob_crow'), step: 10, chance: 0.6 },
    ],
  },
];
// === /BIOME_TABLE ===

/** Gecit acikliginin genisligi (tile). Yol gibi dursun diye tek sayi degil. */
const GATE_W = 6;

/* --- Yardimcilar -------------------------------------------------------- */
let _seed = 1;
const R = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };
const rndInt = (a, b) => a + Math.floor(R() * (b - a + 1));
const pick = (arr) => arr[Math.floor(R() * arr.length)];

/* ==========================================================================
 * DEGER GURULTUSU (value noise)
 *
 * Zemini tile basina RASTGELE secmek tuz-biber gurultusu uretir: her tile
 * komsusundan bagimsiz, goz hicbir sekil goremiyor. BLOK K "dusuk yogunluklu,
 * okunakli" diyor. Gurultu ile tile'lar KUME halinde degisir - cim lekesi,
 * kar ortusu, agaclik ve aciklik gibi.
 *
 * Ayni zamanda agac YOGUNLUGUNU da bu belirliyor: koru ve aciklik olusur,
 * ormanin icinden gecilebilir.
 * ========================================================================== */
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(s | 0, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 0..1 arasi yumusak gurultu. scale buyudukce lekeler buyur. */
function noise(x, y, scale, s) {
  const fx = x / scale, fy = y / scale;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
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

/** Gecit adlari - iki harita da ayni ismi kullanmali. */
const gateName = (b) => `gate_${b.id}`;
const entryFromHub = (b) => `from_${HUB_SCENE}`;
const entryFromBiome = (b) => `from_${b.id}`;

/* ==========================================================================
 * 1) BIYOM HARITASI
 * ========================================================================== */
function buildBiome(b) {
  _seed = b.seed;
  const W = b.w, H = b.h;
  const idx = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  const ground = new Array(W * H).fill(0);
  const decor = new Array(W * H).fill(0);
  const overlay = new Array(W * H).fill(0);
  const solid = new Array(W * H).fill(0);
  const reserved = new Array(W * H).fill(0);

  const set = (layer, x, y, name) => { if (inside(x, y)) layer[idx(x, y)] = gid(name); };
  const block = (x, y) => { if (inside(x, y)) solid[idx(x, y)] = 1; };
  const reserve = (x, y) => { if (inside(x, y)) reserved[idx(x, y)] = 1; };

  /* --- Zemin: taban tile + gurultuyle lekeler --- */
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let tile = b.ground.base;
    for (const p of b.ground.patch || []) {
      const n = noise(x, y, p.scale, b.seed + (p.salt || 0));
      const uyar = p.above !== undefined ? n > p.above : n < p.below;
      if (uyar) tile = p.tile;
    }
    set(ground, x, y, tile);
  }

  /* --- Biyoma ozel araziler --- */
  if (b.rock) {
    // Kaya kumeleri: gecilmez, silueti kirar
    for (let i = 0; i < 26; i++) {
      const cx = rndInt(6, W - 7), cy = rndInt(6, H - 7), r = rndInt(2, 4);
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        set(ground, x, y, 'stone_floor'); set(decor, x, y, 'cliff_face');
        block(x, y); reserve(x, y);
      }
    }
    // Kar ortusu: kuzeye dogru artar, kenari gurultuyle dagilir (duz cizgi olmasin)
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      if (solid[idx(x, y)]) continue;
      const yukseklik = 1 - y / H;                       // 1 = en kuzey
      if (yukseklik * 1.5 + noise(x, y, 7, b.seed + 31) * 0.55 > 1.05) set(ground, x, y, 'snow');
    }
  }
  if (b.pools) {
    // Su birikintileri: sig su gecilir, derin su gecilmez
    for (let i = 0; i < 20; i++) {
      const cx = rndInt(8, W - 9), cy = rndInt(8, H - 9), r = rndInt(2, 5);
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d > r * r) continue;
        if (d < (r - 1.5) ** 2) { set(ground, x, y, 'water_deep'); block(x, y); }
        else set(ground, x, y, 'water');
        reserve(x, y);
      }
    }
  }

  /* --- Kenar duvari (gecit acikligi haric) --- */
  const kapi = gateOnSide(OPPOSITE[b.side], W, H);
  const kapidaMi = (x, y) => x >= kapi.x0 && x <= kapi.x1 && y >= kapi.y0 && y <= kapi.y1;

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= 2 && y >= 2 && x < W - 2 && y < H - 2) continue;
    if (kapidaMi(x, y)) {
      // Aciklik: yol dose, engeli KALDIR
      set(ground, x, y, 'path'); decor[idx(x, y)] = 0; solid[idx(x, y)] = 0; reserve(x, y);
      continue;
    }
    set(ground, x, y, 'dark_grass'); set(decor, x, y, 'cliff_face');
    block(x, y); reserve(x, y);
  }
  // Aciklikitan iceri dogru kisa bir yol - nereye gidilecegi belli olsun
  for (const [px, py] of gatePath(OPPOSITE[b.side], W, H)) {
    set(ground, px, py, 'path'); reserve(px, py);
  }

  /* --- Spawn'lar --- */
  const spawns = [];
  let sid = 1;
  const addSpawn = (kind, tx, ty) => {
    spawns.push({
      id: sid++, name: kind, type: 'spawn', point: true,
      x: tx * TS + TS / 2, y: ty * TS + TS, width: 0, height: 0,
      rotation: 0, visible: true,
      properties: [prop('kind', kind)],
    });
  };
  /**
   * ULASIM DURAGI: gecidin hemen icinde.
   * Her biyomda bir durak olmasi karavan hattini calisir kilar; olmazsa
   * biyoma sadece yuruyerek gidilir, donus icin de yurumek gerekir.
   * scatter'dan ONCE ekleniyor ki yeri rezerve edilsin, uzerine agac dusmesin.
   */
  {
    const kenar = OPPOSITE[b.side];
    const v = gateEntry(kenar, W, H);
    /**
     * Durak KORIDORUN YANINDA durur, icinde degil.
     * Gecit acikligi GATE_W tile genisliginde; duragin carpisma kutusu
     * (26x12) tam ortaya gelirse oyuncu gecide giderken yandan siyrilmak
     * zorunda kalir. Gecise dik yonde kaydiriyoruz.
     */
    const yatayGecit = kenar === 'west' || kenar === 'east';
    const tx = Math.floor(v.x / TS) + (yatayGecit ? 0 : GATE_W - 2);
    const ty = Math.floor(v.y / TS) + (yatayGecit ? GATE_W - 2 : 0);
    addSpawn('station_coach', tx, ty);
    spawns[spawns.length - 1].properties.push(prop('label', b.name));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) reserve(tx + dx, ty + dy);
  }

  for (const s of b.scatter) {
    const foot = s.foot || 1;
    for (let y = 4; y < H - 4; y += s.step) {
      for (let x = 4; x < W - 4; x += s.step) {
        /**
         * YOGUNLUK GURULTUSU: duz bir "chance" degeri her yeri esit doldurur -
         * orman gecilmez bir duvar olur, aciklik hic olmaz. Gurultuyle
         * carpinca KORU ve ACIKLIK olusur; icinden yol bulunabilir.
         */
        let sans = s.chance;
        if (s.clump) {
          const n = noise(x, y, s.clump.scale ?? 12, b.seed + (s.clump.salt ?? 7));
          sans *= n < s.clump.below ? 0 : (n - s.clump.below) / (1 - s.clump.below);
        }
        if (R() > sans) continue;
        const tx = x + rndInt(-1, 1), ty = y + rndInt(-1, 1);
        let ok = true;
        for (let dy = 0; dy < foot && ok; dy++) for (let dx = 0; dx < foot; dx++) {
          const cx = tx + dx, cy = ty + dy;
          if (!inside(cx, cy) || solid[idx(cx, cy)] || reserved[idx(cx, cy)]) { ok = false; break; }
        }
        if (!ok) continue;
        addSpawn(s.kind(), tx, ty);
        for (let dy = 0; dy < foot; dy++) for (let dx = 0; dx < foot; dx++) reserve(tx + dx, ty + dy);
      }
    }
  }

  /* --- Zone objeleri: donus gecidi + varis noktasi --- */
  const zones = [];
  let zid = 500;
  const addZone = (o) => { zones.push({ id: zid++, rotation: 0, visible: true, ...o }); };

  const donusKapi = gateRect(OPPOSITE[b.side], W, H);
  const varis = gateEntry(OPPOSITE[b.side], W, H);

  addZone({
    name: entryFromHub(b), type: 'zone', point: true,
    x: varis.x, y: varis.y, width: 0, height: 0,
    properties: [prop('kind', 'entry'), prop('facing', FACING_IN[OPPOSITE[b.side]])],
  });
  addZone({
    name: 'player_start', type: 'zone', point: true,
    x: varis.x, y: varis.y, width: 0, height: 0,
    properties: [prop('kind', 'player_start')],
  });
  addZone({
    name: gateName(b), type: 'zone', point: false,
    x: donusKapi.x, y: donusKapi.y, width: donusKapi.w, height: donusKapi.h,
    properties: [
      prop('kind', 'portal'),
      prop('to', HUB_SCENE),
      prop('toEntry', entryFromBiome(b)),
      prop('mode', 'walk'),
      prop('label', 'Meadowbrook'),
    ],
  });

  const tileLayer = (id, name, data, extra = {}) => ({
    data, height: H, width: W, id, name,
    opacity: 1, type: 'tilelayer', visible: true, x: 0, y: 0, ...extra,
  });

  return {
    compressionlevel: -1,
    width: W, height: H, infinite: false,
    orientation: 'orthogonal', renderorder: 'right-down',
    tiledversion: '1.10.2', version: '1.10', type: 'map',
    tilewidth: TS, tileheight: TS,
    nextlayerid: 7, nextobjectid: Math.max(sid, zid) + 1,
    properties: [
      prop('sceneId', b.id),
      prop('displayName', b.name),
      prop('ambient', b.id),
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
    ],
  };
}

/* ==========================================================================
 * GECIT GEOMETRISI
 * Bir kenarin ortasinda GATE_W genisliginde aciklik.
 * ========================================================================== */
function gateOnSide(side, W, H) {
  const cx = W >> 1, cy = H >> 1, half = GATE_W >> 1;
  if (side === 'west')  return { x0: 0, x1: 1, y0: cy - half, y1: cy + half - 1 };
  if (side === 'east')  return { x0: W - 2, x1: W - 1, y0: cy - half, y1: cy + half - 1 };
  if (side === 'north') return { y0: 0, y1: 1, x0: cx - half, x1: cx + half - 1 };
  return { y0: H - 2, y1: H - 1, x0: cx - half, x1: cx + half - 1 };   // south
}

/** Aciklikitan iceri dogru 4 tile'lik yol. */
function gatePath(side, W, H) {
  const g = gateOnSide(side, W, H), out = [];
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

/** Yuruyus gecidi dikdortgeni (dunya px) - acikligin tam uzerinde. */
function gateRect(side, W, H) {
  const g = gateOnSide(side, W, H);
  return {
    x: g.x0 * TS, y: g.y0 * TS,
    w: (g.x1 - g.x0 + 1) * TS, h: (g.y1 - g.y0 + 1) * TS,
  };
}

/**
 * Varis noktasi: acikligin 3 tile ICERISI.
 *
 * Gecidin UZERINE dusurmuyoruz. Motor "geldigin gecitten cikmadan tekrar
 * tetiklenmez" kuralini uyguluyor ama karsilikli iki gecitte oyuncuyu
 * gecidin icine birakmak gereksiz risk - bir adim geri atinca geri gonderir.
 */
function gateEntry(side, W, H) {
  const g = gateOnSide(side, W, H);
  const cx = ((g.x0 + g.x1) / 2) | 0, cy = ((g.y0 + g.y1) / 2) | 0;
  if (side === 'west')  return { x: (g.x1 + 4) * TS + TS / 2, y: cy * TS + TS };
  if (side === 'east')  return { x: (g.x0 - 4) * TS + TS / 2, y: cy * TS + TS };
  if (side === 'north') return { x: cx * TS + TS / 2, y: (g.y1 + 4) * TS + TS };
  return { x: cx * TS + TS / 2, y: (g.y0 - 4) * TS + TS };            // south
}

/* ==========================================================================
 * 2) MEADOWBROOK YAMASI - kenari ac, gecit ve varis noktasi koy
 * ========================================================================== */
function patchHub() {
  const map = readJson(HUB_MAP_REL);
  const zones = map.layers.find((l) => l.name === 'zones');
  const gLayer = map.layers.find((l) => l.name === 'ground');
  const dLayer = map.layers.find((l) => l.name === 'decor');
  const cLayer = map.layers.find((l) => l.name === 'collision');
  if (!zones || !gLayer || !cLayer) { console.error(`  ! ${HUB_MAP_REL}: katman eksik`); return; }

  const W = map.width, H = map.height;
  const idx = (x, y) => y * W + x;
  let objId = map.nextobjectid || 3000;
  let acilan = 0;

  for (const b of BIOMES) {
    if (zones.objects.some((o) => o.name === gateName(b))) {
      console.log(`  - atlandi (gecit zaten var): ${b.name}`);
      continue;
    }

    // Kenar duvarini ac + iceri dogru yol dose
    const g = gateOnSide(b.side, W, H);
    for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) {
      gLayer.data[idx(x, y)] = gid('path');
      if (dLayer) dLayer.data[idx(x, y)] = 0;
      cLayer.data[idx(x, y)] = 0;
    }
    for (const [px, py] of gatePath(b.side, W, H)) {
      gLayer.data[idx(px, py)] = gid('path');
      if (dLayer) dLayer.data[idx(px, py)] = 0;
      cLayer.data[idx(px, py)] = 0;
    }

    const r = gateRect(b.side, W, H);
    const e = gateEntry(b.side, W, H);
    zones.objects.push({
      id: objId++, name: gateName(b), type: 'zone', point: false,
      x: r.x, y: r.y, width: r.w, height: r.h, rotation: 0, visible: true,
      properties: [
        prop('kind', 'portal'),
        prop('to', b.id),
        prop('toEntry', entryFromHub(b)),
        prop('mode', 'walk'),
        prop('label', b.name),
      ],
    });
    zones.objects.push({
      id: objId++, name: entryFromBiome(b), type: 'zone', point: true,
      x: e.x, y: e.y, width: 0, height: 0, rotation: 0, visible: true,
      properties: [prop('kind', 'entry'), prop('facing', FACING_IN[b.side])],
    });
    acilan++;
    console.log(`    ${b.side.padEnd(5)} kenari acildi -> ${b.name}`);
  }

  if (!acilan) return;
  map.nextobjectid = objId;
  writeJson(HUB_MAP_REL, map);
}

/* ==========================================================================
 * 3) SAHNE LISTESI
 * ========================================================================== */
function patchScenes() {
  const file = readJson('data/scenes.json');
  let eklenen = 0;
  for (const b of BIOMES) {
    if (file.scenes.some((s) => s.id === b.id)) continue;
    file.scenes.push({
      id: b.id, name: b.name,
      map: `assets/maps/${b.id}.tmj`,
      pvp: false,
      dayLengthMin: b.dayLengthMin,
      ambient: b.id,
    });
    eklenen++;
  }
  if (!eklenen) { console.log('  - atlandi (sahneler zaten kayitli): data/scenes.json'); return; }
  writeJson('data/scenes.json', file, true);
}

/* ==========================================================================
 * CALISTIR
 * ========================================================================== */
console.log('\nCROCUS PLAINS - biyom haritalari (BLOK B3)\n');

if (!fs.existsSync(path.join(ROOT, HUB_MAP_REL))) {
  console.error(`HATA: ${HUB_MAP_REL} yok. Once ana haritayi uret:  npm run gen:map\n`);
  process.exit(1);
}
// Yeni Meadowbrook'a (uretec: meadow-v2) gecit acilmaz; hicbir sey yazmadan durur
eskiUreticiDur(HUB_MAP_REL, readJson(HUB_MAP_REL));

for (const b of BIOMES) {
  const rel = `assets/maps/${b.id}.tmj`;
  if (fs.existsSync(path.join(ROOT, rel)) && !FORCE) {
    console.log(`  - atlandi (zaten var): ${rel}`);
    continue;
  }
  writeJson(rel, buildBiome(b));
}

patchScenes();
patchHub();

console.log(`
Hazir. Meadowbrook'un kenarlarindan cikilabilir:
${BIOMES.map((b) => `  ${b.side.padEnd(6)} -> ${b.name.padEnd(16)} ${b.w}x${b.h} tile`).join('\n')}

  npm start

Kenardaki acikliga dogru yuru - E'ye basmak gerekmez, uzerine basinca gecersin.
Tiled ile ac: assets/maps/<biyom>.tmj

Yeniden uretmek icin:  npm run gen:biomes -- --force
`);
