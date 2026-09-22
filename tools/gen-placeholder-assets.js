/**
 * tools/gen-placeholder-assets.js
 * ---------------------------------------------------------------------------
 * TEK SEFERLIK VARLIK URETICI  ("asset seeder")
 *
 * NEDEN VAR:
 *   Oyunun calisma zamani (client/ + server/) hicbir gorseli matematikle
 *   cizmez. Her sey diskteki .png dosyalarindan okunur. Ama proje sifirdan
 *   basladigi icin o .png dosyalarinin ILK HALINI birinin uretmesi gerekiyor.
 *   Bu arac tam olarak onu yapar: gercek PNG spritesheet'leri diske yazar.
 *
 * SANATCI ICIN:
 *   Uretilen her PNG'yi kendi cizimin ile DEGISTIREBILIRSIN. Tek kural:
 *   hucre boyutu ve izgara duzeni ayni kalsin (her klasordeki _LAYOUT.txt
 *   dosyasi duzeni anlatir). Kodda tek satir degismesi gerekmez.
 *
 * GUVENLIK:
 *   Var olan dosyanin uzerine YAZMAZ. Ustune yazmak icin: npm run gen:assets:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Canvas } from './png.js';
import { TILE_NAMES, TILESET_COLUMNS, tileIsFace } from '../shared/tiles.js';
import { SKIN_TONES } from '../shared/paperdoll.js';
import { SURFACE, SURFACE_COLORS } from '../shared/surface.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
let written = 0, skipped = 0;

function save(relPath, canvas) {
  const abs = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { skipped++; console.log(`  - atlandi (zaten var): ${relPath}`); return; }
  fs.writeFileSync(abs, canvas.toPNG());
  written++;
  console.log(`  + yazildi: ${relPath} (${canvas.w}x${canvas.h})`);
}
function saveText(relPath, text) {
  const abs = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { skipped++; return; }
  fs.writeFileSync(abs, text, 'utf8');
  written++;
  console.log(`  + yazildi: ${relPath}`);
}

/* ==========================================================================
 * YUZEY MASKESI (BLOK W3) - X.png yaninda X.yuzey.png
 *
 * Gercek sanatci maskeyi kendi boyar (renkler shared/surface.js). Placeholder
 * icin siluetten TAHMIN: opak kutunun ust %30'u TOP (kirmizi), kalan
 * satirlarda sol %25 LEFT (yesil), sag %25 RIGHT (mavi), ortasi FRONT (bos).
 * 10 px'ten alcak seyler (kutuk, yama, olta yeri) tamamen TOP - yere yapisik
 * yatay bir sey, zemin gibi aydinlanir. Alev renkleri EMIT (beyaz): mesale
 * diregi, kamp atesi, ocak agzi, glowcap gece kendi isigini verir.
 *
 * save() ile yazilir: var olan maske EZILMEZ (--force ezer). Sanatci
 * kendi maskesini koyduktan sonra arac onu bozmaz.
 * ========================================================================== */
const ALEV_RENKLERI = new Set(['214,108,40', '246,196,86', '252,236,170', '126,214,198']);
const maskeRengi = (cls) => [...SURFACE_COLORS[cls], 255];

function autoMask(cv, { ustOran = 0.30, yanOran = 0.25, duzTavan = 10 } = {}) {
  const m = new Canvas(cv.w, cv.h);
  let x0 = cv.w, x1 = -1, y0 = cv.h, y1 = -1;
  for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
    if (!cv.get(x, y)[3]) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return m;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [r, g, b, a] = cv.get(x, y);
    if (!a) continue;
    if (ALEV_RENKLERI.has(`${r},${g},${b}`)) { m.set(x, y, maskeRengi(SURFACE.EMIT)); continue; }
    if (bh <= duzTavan || (y - y0) < bh * ustOran) { m.set(x, y, maskeRengi(SURFACE.TOP)); continue; }
    if ((x - x0) < bw * yanOran) m.set(x, y, maskeRengi(SURFACE.LEFT));
    else if ((x1 - x) < bw * yanOran) m.set(x, y, maskeRengi(SURFACE.RIGHT));
  }
  return m;
}

/** Sprite'in yanina maskesini yazar. Maske istemeyen dosyalar (tarla, yaban atesi) atlanir. */
const MASKESIZ = /^(farmland|wildfire_)/;
function saveMask(relPng, cv) {
  const ad = path.basename(relPng, '.png');
  if (MASKESIZ.test(ad)) return;
  save(relPng.replace(/\.png$/, '.yuzey.png'), autoMask(cv));
}

const MASKE_NOTU =
  `\nYUZEY MASKESI (BLOK W3): her sprite'in yaninda X.yuzey.png (ayni boyut) olabilir.\n` +
  `  kirmizi=ust/yatay, yesil=sol yuz, mavi=sag yuz, beyaz=kendi isigi, bos=on yuz.\n` +
  `  Yoksa tamami on yuz sayilir. Bu arac siluetten tahmin eder, var olani ezmez.\n` +
  `  Kurallar docs/CONTENT.md bolum 39, palet shared/surface.js.\n`;

/* ==========================================================================
 * PALET  (placeholder - sanatci kendi paletini getirecek)
 * ========================================================================== */
const C = {
  none:        [0, 0, 0, 0],
  grass:       [ 90, 138,  74], grassD: [ 70, 112,  58], grassL: [116, 166,  92],
  darkGrass:   [ 62, 100,  60], darkGrassD: [ 48,  80,  48],
  dirt:        [124,  92,  62], dirtD:  [ 98,  72,  48],
  sand:        [214, 192, 140], sandD:  [190, 166, 116],
  stone:       [138, 138, 146], stoneD: [104, 104, 112], stoneL: [170, 170, 178],
  water:       [ 64, 118, 172], waterD: [ 44,  86, 136], waterL: [ 96, 152, 200],
  wood:        [122,  84,  50], woodD:  [ 92,  62,  36], woodL:  [154, 112,  70],
  leaf:        [ 74, 132,  62], leafD:  [ 54, 104,  48], leafL:  [104, 160,  80],
  pine:        [ 46, 100,  66], pineD:  [ 34,  78,  52],
  birch:       [222, 220, 208], birchD: [176, 174, 162],
  skin:        [232, 186, 138], skinD:  [196, 148, 104],
  hairBrown:   [ 96,  62,  38], hairBrownD: [ 70, 44, 26],
  hairBlonde:  [222, 186, 106], hairBlondeD:[186, 148, 74],
  hairBlack:   [ 46,  42,  48], hairBlackD: [ 30, 28, 34],
  linen:       [206, 190, 156], linenD: [172, 156, 124],
  shirtRed:    [176,  74,  62], shirtRedD: [140, 54, 46],
  shirtBlue:   [ 74, 100, 168], shirtBlueD:[ 54,  76, 136],
  wool:        [ 92,  84,  96], woolD:  [ 68,  62,  74],
  leather:     [110,  74,  44], leatherD:[ 84,  54,  32],
  pig:         [214, 148, 148], pigL:   [232, 176, 174], pigD: [166, 106, 108],
  woolWhite:   [232, 230, 220], woolWhiteD: [200, 196, 184],
  steel:       [214, 226, 246], steelD: [142, 160, 198],
  iron:        [176, 180, 190], ironD:  [128, 132, 144],
  copper:      [196, 118,  66], copperD:[152,  86,  46],
  gold:        [226, 186,  76], goldD:  [186, 148,  46],
  berry:       [186,  56,  74],
  wheat:       [214, 178,  86],
  flowerW:     [238, 238, 226],
  flowerP:     [222, 138, 176],
  herb:        [ 96, 168, 110],
  outline:     [ 34,  30,  38],
  uiBg:        [ 44,  38,  50], uiBgL: [ 62, 54, 70], uiBorder: [148, 128, 96],
  red:         [200,  60,  60], green: [ 86, 176, 86], blue: [ 76, 122, 200],
  white:       [245, 245, 240], black: [ 20, 18, 24],
};

/* deterministik gurultu - her calistirmada ayni sonuc */
let _seed = 1337;
function rnd() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }

/* ==========================================================================
 * 1) TILESET  ->  assets/tilesets/crocus_terrain.png
 *    16x16 tile, 8 sutun. Tiled'daki tile ID'leri bu sirayla eslesir.
 * ========================================================================== */
const TILE = 16;
const TILESET_COLS = TILESET_COLUMNS;

// Tile sirasi tek yerde tanimli: shared/tiles.js  (== Tiled local tile id)
const TILES = TILE_NAMES;

function drawTile(cv, ox, oy, name) {
  const P = (x, y, c) => cv.set(ox + x, oy + y, c);
  const fill = (c) => cv.rect(ox, oy, TILE, TILE, c);
  const speck = (c, n) => { for (let i = 0; i < n; i++) P((rnd() * TILE) | 0, (rnd() * TILE) | 0, c); };
  switch (name) {
    case 'void': break;
    case 'grass':          fill(C.grass); speck(C.grassD, 14); speck(C.grassL, 10); break;
    case 'grass_v2':       fill(C.grass); speck(C.grassD, 22); speck(C.grassL, 6); break;
    case 'grass_v3':       fill(C.grass); speck(C.grassL, 20);
      for (let i = 0; i < 5; i++) { const x = (rnd() * 14 | 0) + 1, y = (rnd() * 12 | 0) + 2; P(x, y, C.grassL); P(x, y + 1, C.grassL); P(x, y + 2, C.grassD); } break;
    case 'grass_flower_w': fill(C.grass); speck(C.grassD, 12);
      for (let i = 0; i < 4; i++) { const x = (rnd() * 12 | 0) + 2, y = (rnd() * 12 | 0) + 2; P(x, y, C.flowerW); P(x + 1, y, C.flowerW); P(x, y + 1, C.flowerW); } break;
    case 'grass_flower_p': fill(C.grass); speck(C.grassD, 12);
      for (let i = 0; i < 4; i++) { const x = (rnd() * 12 | 0) + 2, y = (rnd() * 12 | 0) + 2; P(x, y, C.flowerP); P(x + 1, y, C.flowerP); P(x, y + 1, C.flowerP); } break;
    case 'dirt':           fill(C.dirt); speck(C.dirtD, 26); break;
    case 'dirt_v2':        fill(C.dirt); speck(C.dirtD, 14); speck(C.sandD, 10); break;
    case 'path':           fill(C.sandD); speck(C.sand, 30); speck(C.dirtD, 8); break;
    case 'path_v2':        fill(C.sandD); speck(C.stone, 12); speck(C.dirtD, 14); break;
    case 'sand':           fill(C.sand); speck(C.sandD, 18); break;
    case 'sand_v2':        fill(C.sand); speck(C.sandD, 30); break;
    /* SU VE AKIS KARELERI.
     * Kareler arasindaki tek fark parildamanin KAYMASI: desen ayni, sadece
     * bir-iki piksel oteleniyor. Boylece su akiyor gibi durur ama tile
     * "baska bir tile'a donusmus" gibi zipla+maz. */
    case 'water':
    case 'water_a2':
    case 'water_a3': {
      const kay = name === 'water' ? 0 : name === 'water_a2' ? 1 : 2;
      fill(C.water);
      for (let y = 0; y < TILE; y += 4) {
        for (let x = 0; x < TILE; x++) if ((((x + kay * 2) + y) >> 1) % 3 === 0) P(x, (y + kay) % TILE, C.waterL);
      }
      break;
    }
    case 'water_deep':
    case 'water_deep_a2':
    case 'water_deep_a3': {
      const kay = name === 'water_deep' ? 0 : name === 'water_deep_a2' ? 1 : 2;
      fill(C.waterD);
      for (let y = 2; y < TILE; y += 5) {
        for (let x = 0; x < TILE; x++) if (((x + kay * 3) + y) % 4 === 0) P(x, (y + kay) % TILE, C.water);
      }
      break;
    }
    case 'mud':            fill(C.dirtD); speck(C.dirt, 20); break;
    case 'gravel':         fill(C.stoneD); speck(C.stone, 34); speck(C.stoneL, 10); break;
    case 'stone_floor':    fill(C.stone); cv.outline(ox, oy, TILE, TILE, C.stoneD); speck(C.stoneL, 8); break;
    case 'wood_floor':     fill(C.wood); for (let y = 0; y < TILE; y += 5) cv.rect(ox, oy + y, TILE, 1, C.woodD); speck(C.woodL, 8); break;
    case 'wall_stone':     fill(C.stoneD);
      for (let y = 0; y < TILE; y += 5) { cv.rect(ox, oy + y, TILE, 1, C.stone); for (let x = (y % 10 === 0 ? 4 : 10); x < TILE; x += 8) cv.rect(ox + x, oy + y, 1, 5, C.stone); } break;
    case 'wall_stone_top': fill(C.stone); cv.rect(ox, oy, TILE, 4, C.stoneL); cv.rect(ox, oy + 4, TILE, 1, C.stoneD); break;
    case 'wall_wood':      fill(C.woodD); for (let x = 0; x < TILE; x += 4) cv.rect(ox + x, oy, 1, TILE, C.wood); break;
    case 'farm_dry':       fill(C.dirtD); for (let y = 2; y < TILE; y += 4) cv.rect(ox, oy + y, TILE, 2, C.dirt); break;
    case 'farm_wet':       fill([ 78, 56, 38]); for (let y = 2; y < TILE; y += 4) cv.rect(ox, oy + y, TILE, 2, [96, 70, 48]); break;
    case 'dark_grass':     fill(C.darkGrass); speck(C.darkGrassD, 20); break;
    case 'dark_grass_v2':  fill(C.darkGrass); speck(C.darkGrassD, 10); speck(C.grass, 10); break;
    case 'bridge_wood':    fill(C.wood); for (let y = 0; y < TILE; y += 3) cv.rect(ox, oy + y, TILE, 1, C.woodD); cv.rect(ox, oy, 1, TILE, C.woodL); cv.rect(ox + 15, oy, 1, TILE, C.woodL); break;
    case 'fence_h':        cv.rect(ox, oy + 6, TILE, 2, C.wood); cv.rect(ox, oy + 10, TILE, 2, C.wood); cv.rect(ox + 7, oy + 3, 2, 11, C.woodD); break;
    case 'fence_v':        cv.rect(ox + 6, oy, 2, TILE, C.wood); cv.rect(ox + 10, oy, 2, TILE, C.wood); cv.rect(ox + 3, oy + 7, 11, 2, C.woodD); break;
    case 'roof_red':       fill([158, 66, 58]); for (let y = 0; y < TILE; y += 4) { cv.rect(ox, oy + y, TILE, 1, [122, 46, 42]); for (let x = 2; x < TILE; x += 6) cv.rect(ox + x, oy + y, 1, 4, [122, 46, 42]); } break;
    case 'roof_red_edge':  fill([122, 46, 42]); cv.rect(ox, oy, TILE, 3, [86, 32, 30]); break;
    case 'cliff_face':     fill(C.stoneD); for (let i = 0; i < 6; i++) { const x = rnd() * 12 | 0, y = rnd() * 12 | 0; cv.rect(ox + x, oy + y, 3, 2, C.stone); } cv.rect(ox, oy, TILE, 2, C.black); break;
    case 'cliff_top':      fill(C.grass); cv.rect(ox, oy + 12, TILE, 4, C.stoneD); speck(C.grassD, 8); break;
    case 'cobble':         fill(C.stoneD); for (let y = 0; y < TILE; y += 4) for (let x = (y % 8 === 0 ? 0 : 2); x < TILE; x += 4) cv.rect(ox + x, oy + y, 3, 3, C.stone); break;
    case 'flowers_dense':  fill(C.grass); for (let i = 0; i < 10; i++) { const x = rnd() * 14 | 0, y = rnd() * 14 | 0; P(x, y, i % 2 ? C.flowerP : C.flowerW); P(x + 1, y, i % 2 ? C.flowerP : C.flowerW); } break;
    case 'snow':           fill([230, 236, 244]); speck([206, 216, 230], 14); break;
    case 'ice':            fill([166, 200, 226]); speck([196, 224, 240], 12); break;
    case 'marker_red':     fill([200, 60, 60, 160]); cv.outline(ox, oy, TILE, TILE, C.red); break;
    case 'marker_blue':    fill([76, 122, 200, 160]); cv.outline(ox, oy, TILE, TILE, C.blue); break;
    case 'marker_green':   fill([86, 176, 86, 160]); cv.outline(ox, oy, TILE, TILE, C.green); break;
    case 'debug_grid':     cv.outline(ox, oy, TILE, TILE, [255, 255, 255, 90]); break;
    default:               fill([255, 0, 255]); break;
  }
}

function genTileset() {
  const rows = Math.ceil(TILES.length / TILESET_COLS);
  const cv = new Canvas(TILESET_COLS * TILE, rows * TILE);
  TILES.forEach((name, i) => drawTile(cv, (i % TILESET_COLS) * TILE, ((i / TILESET_COLS) | 0) * TILE, name));
  save('assets/tilesets/crocus_terrain.png', cv);
  /* Tileset maskesi: yuz tile'lari (tileIsFace) bos = FRONT, geri kalan her
   * sey TOP - zemin, su, cati, duvar ustu yatay yuzeydir. Duvarin ustu ile
   * onu ayri tile oldugu icin tile icinde bolme gerekmiyor. */
  const maske = new Canvas(cv.w, cv.h);
  TILES.forEach((name, i) => {
    if (tileIsFace(name)) return;
    const ox = (i % TILESET_COLS) * TILE, oy = ((i / TILESET_COLS) | 0) * TILE;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      if (cv.get(ox + x, oy + y)[3]) maske.set(ox + x, oy + y, maskeRengi(SURFACE.TOP));
    }
  });
  save('assets/tilesets/crocus_terrain.yuzey.png', maske);
  saveText('assets/tilesets/_LAYOUT.txt',
    `CROCUS PLAINS - TILESET DUZENI\n` +
    `================================\n` +
    `Dosya : crocus_terrain.png\n` +
    `Tile  : ${TILE}x${TILE} px, ${TILESET_COLS} sutun, margin 0, spacing 0\n` +
    `Tiled : crocus_terrain.tsj (harici tileset) uzerinden baglanir\n\n` +
    `Tile ID -> icerik (soldan saga, satir satir):\n` +
    TILES.map((n, i) => `  ${String(i).padStart(3)} : ${n}`).join('\n') +
    `\n\nDEGISTIRIRKEN: PNG'yi kendi cizimin ile degistirebilirsin, ama\n` +
    `tile sirasi ayni kalmali - yoksa haritalardaki tile ID'leri kayar.\n` +
    `\nYUZEY MASKESI (BLOK W3): crocus_terrain.yuzey.png - kirmizi=yatay (zemin, cati,\n` +
    `  duvar ustu), bos=dikey yuz (duvar onu, ucurum, cit). Yoksa shared/tiles.js\n` +
    `  tileIsFace isim listesi calisir. Kurallar docs/CONTENT.md bolum 39.\n`);
}

/* ==========================================================================
 * 2) KARAKTER / PAPERDOLL  ->  assets/sprites/characters/*.png
 *    Her katman ayni izgarayi kullanir:  4 frame (sutun) x 4 yon (satir)
 *    Hucre 32x32  ->  sheet 128x128   (cizim 16x16, etrafi paperdoll payi)
 *    Satirlar: 0=asagi 1=sol 2=sag 3=yukari
 *    Sutunlar: 0=idle  1=yuru A  2=idle  3=yuru B
 * ========================================================================== */
/**
 * KARAKTER HUCRESI 32x32.
 *
 * Cizimin kendisi hala 16x16 (ART). Hucre buyudu cunku paperdoll katmanlari
 * govdenin DISINA tasar: sapkanin sorgucu, omuzdan gecen mizrak, sirt cantasi,
 * savrulan pelerin. 16x16 hucrede bunlarin hepsi kirpilirdi.
 *
 * Cizim hucrenin ALT-ORTASINA oturur:
 *   yanlarda (32-16)/2 = 8 px,  ustte 32-16 = 16 px bos alan.
 * Ayak noktasi hucrenin alt kenarindadir - anchor sozlesmesi degismedi.
 *
 * Ileride 48x48 gerekirse: burada CH'yi degistir, PNG'ler buyur, KOD DEGISMEZ
 * (istemci kare olcusunu PNG'den okuyor).
 */
const CH = 32;                  // hucre
const ART = 16;                 // cizimin kendi olcusu
const PAD_X = (CH - ART) / 2;   // 8  - yatayda ortala
const PAD_Y = CH - ART;         // 16 - dikeyde ALTA yasla
const DIRS = ['down', 'left', 'right', 'up'], FRAMES = 4;

/** Iskelet: yon+frame icin govde parcalarinin yerini verir. */
function skeleton(dir, frame) {
  const bob = (frame === 1 || frame === 3) ? 1 : 0;          // yururken 1px zipla
  const legSwing = frame === 1 ? 1 : frame === 3 ? -1 : 0;    // bacak salinimi
  const side = dir === 'left' || dir === 'right';
  return {
    bob, legSwing, side, dir,
    head:  { x: side ? 5 : 4, y: 2 - bob, w: side ? 7 : 8, h: 7 },
    torso: { x: side ? 6 : 5, y: 9 - bob, w: side ? 5 : 6, h: 4 },
    armL:  { x: side ? 5 : 3, y: 9 - bob + (legSwing > 0 ? 1 : 0), w: 2, h: 4 },
    armR:  { x: side ? 9 : 11, y: 9 - bob + (legSwing < 0 ? 1 : 0), w: 2, h: 4 },
    legL:  { x: side ? 6 : 5, y: 13 - bob, w: 2, h: 3, dx: side ? legSwing : 0 },
    legR:  { x: side ? 9 : 9, y: 13 - bob, w: 2, h: 3, dx: side ? -legSwing : 0 },
    handL: { x: side ? 5 : 3, y: 12 - bob },
    handR: { x: side ? 9 : 12, y: 12 - bob },
  };
}

function eachCell(cb) {
  const cv = new Canvas(FRAMES * CH, DIRS.length * CH);
  DIRS.forEach((dir, r) => {
    // Cizim kodu hala 16x16 koordinat uzayinda dusunur; PAD ile hucrenin
    // alt-ortasina kaydiriyoruz. Boylece tek bir cizim satiri degismedi.
    for (let f = 0; f < FRAMES; f++) {
      cb(cv, f * CH + PAD_X, r * CH + PAD_Y, skeleton(dir, f), dir, f);
    }
  });
  return cv;
}

function genCharacterBase(name, skin, skinD) {
  const cv = eachCell((cv, ox, oy, s, dir) => {
    const R = (b, c) => cv.rect(ox + b.x + (b.dx || 0), oy + b.y, b.w, b.h, c);
    // bacaklar + kollar + govde + kafa (hepsi ten rengi; giysi katmanlari ustune biner)
    R(s.legL, skinD); R(s.legR, skinD);
    R(s.torso, skin);
    R(s.armL, skinD); R(s.armR, skinD);
    R(s.head, skin);
    cv.rect(ox + s.head.x, oy + s.head.y + s.head.h - 1, s.head.w, 1, skinD); // cene golgesi
    // yuz
    if (dir === 'down') {
      cv.set(ox + s.head.x + 2, oy + s.head.y + 4, C.outline);
      cv.set(ox + s.head.x + 5, oy + s.head.y + 4, C.outline);
    } else if (dir === 'left') {
      cv.set(ox + s.head.x + 1, oy + s.head.y + 4, C.outline);
    } else if (dir === 'right') {
      cv.set(ox + s.head.x + 5, oy + s.head.y + 4, C.outline);
    }
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

function genHair(name, col, colD, long) {
  const cv = eachCell((cv, ox, oy, s, dir) => {
    const h = s.head;
    cv.rect(ox + h.x, oy + h.y, h.w, 3, col);
    cv.rect(ox + h.x, oy + h.y, h.w, 1, colD);
    if (dir === 'up') cv.rect(ox + h.x, oy + h.y, h.w, 6, col);
    if (dir === 'left') cv.rect(ox + h.x + h.w - 2, oy + h.y, 2, 5, col);
    if (dir === 'right') cv.rect(ox + h.x, oy + h.y, 2, 5, col);
    if (long) {
      cv.rect(ox + h.x - 1, oy + h.y + 2, 2, dir === 'up' ? 8 : 6, col);
      cv.rect(ox + h.x + h.w - 1, oy + h.y + 2, 2, dir === 'up' ? 8 : 6, col);
    }
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

function genShirt(name, col, colD) {
  const cv = eachCell((cv, ox, oy, s) => {
    cv.rect(ox + s.torso.x, oy + s.torso.y, s.torso.w, s.torso.h, col);
    cv.rect(ox + s.torso.x, oy + s.torso.y + s.torso.h - 1, s.torso.w, 1, colD);
    cv.rect(ox + s.armL.x, oy + s.armL.y, s.armL.w, 2, colD);
    cv.rect(ox + s.armR.x, oy + s.armR.y, s.armR.w, 2, colD);
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

function genPants(name, col, colD) {
  const cv = eachCell((cv, ox, oy, s) => {
    cv.rect(ox + s.legL.x + s.legL.dx, oy + s.legL.y, s.legL.w, 2, col);
    cv.rect(ox + s.legR.x + s.legR.dx, oy + s.legR.y, s.legR.w, 2, col);
    cv.rect(ox + s.torso.x, oy + s.torso.y + s.torso.h - 1, s.torso.w, 1, colD);
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

function genBoots(name, col, colD) {
  const cv = eachCell((cv, ox, oy, s) => {
    cv.rect(ox + s.legL.x + s.legL.dx, oy + s.legL.y + 2, s.legL.w, 1, col);
    cv.rect(ox + s.legR.x + s.legR.dx, oy + s.legR.y + 2, s.legR.w, 1, col);
    cv.set(ox + s.legL.x + s.legL.dx, oy + s.legL.y + 2, colD);
    cv.set(ox + s.legR.x + s.legR.dx + 1, oy + s.legR.y + 2, colD);
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

/** Elde tutulan alet/silah katmani (paperdoll ile ayni izgara). */
function genHeld(name, headCol, handleCol) {
  const cv = eachCell((cv, ox, oy, s, dir) => {
    const hand = dir === 'left' ? s.handL : s.handR;
    const hx = ox + hand.x, hy = oy + hand.y;
    cv.rect(hx, hy - 4, 1, dir === 'up' ? 5 : 6, handleCol);
    cv.rect(hx - 1, hy - 5, 3, 2, headCol);
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

/**
 * BOS ELDE TUTULAN ISIK: MESALE  (BLOK H)
 *
 * Alet katmani SAG eli kullanir; mesale bilerek DIGER ele konur, boylece
 * bir elinde balta bir elinde mesale ile gece odun kesebilirsin. Alev
 * hucrenin ustunde kalir - paperdoll payi tam bunun icin var.
 */
function genTorch(name) {
  const cv = eachCell((cv, ox, oy, s, dir, f) => {
    const hand = dir === 'left' ? s.handR : s.handL;
    const hx = ox + hand.x, hy = oy + hand.y;
    cv.rect(hx, hy - 5, 1, 7, C.woodD);                    // sap
    cv.rect(hx - 1, hy - 7, 3, 2, [96, 62, 38]);           // bez sargi
    // Alev iki kareli: yururken hafifce oynar, sabitken de canli durur
    const yuk = f === 1 || f === 3 ? 1 : 0;
    cv.rect(hx - 1, hy - 9 - yuk, 3, 2, [238, 158, 62]);
    cv.set(hx, hy - 10 - yuk, [252, 214, 118]);
    cv.set(hx, hy - 8, [252, 236, 190]);
  });
  save(`assets/sprites/characters/${name}.png`, cv);
}

/**
 * HAVA IKONLARI  (BLOK H)  -> assets/sprites/ui/weather.png
 * Tek sira, 16x16 hucre. Sira data/weather.json icindeki "icon" alanidir.
 */
function genWeatherIcons() {
  const N = 4, S = 16;
  const cv = new Canvas(N * S, S);

  // 0 - acik: gunes
  cv.circle(8, 8, 4, [238, 196, 84]);
  cv.circle(8, 8, 3, [252, 226, 140]);
  for (const [dx, dy] of [[0, -7], [0, 7], [-7, 0], [7, 0]]) cv.set(8 + dx, 8 + dy, [238, 196, 84]);

  // 1 - yagmur: bulut + damlalar
  cv.rect(S + 3, 4, 10, 4, [176, 182, 196]);
  cv.rect(S + 4, 3, 8, 2, [206, 212, 224]);
  for (const x of [S + 4, S + 8, S + 11]) { cv.rect(x, 10, 1, 3, [108, 158, 208]); }

  // 2 - sis: ust uste yatay bantlar
  for (let i = 0; i < 4; i++) {
    const y = 4 + i * 3;
    cv.rect(2 * S + 2 + (i % 2) * 2, y, 10 - (i % 2) * 2, 2, i % 2 ? [178, 184, 192] : [206, 212, 220]);
  }

  // 3 - firtina: bulut + simsek
  cv.rect(3 * S + 3, 3, 10, 4, [118, 122, 138]);
  cv.rect(3 * S + 4, 2, 8, 2, [152, 156, 172]);
  cv.rect(3 * S + 8, 8, 2, 3, [252, 226, 120]);
  cv.rect(3 * S + 6, 10, 2, 2, [252, 226, 120]);
  cv.rect(3 * S + 7, 11, 2, 3, [238, 196, 84]);

  save('assets/sprites/ui/weather.png', cv);
  saveText('assets/sprites/ui/_WEATHER.txt',
    `CROCUS PLAINS - HAVA IKONLARI\n=============================\n` +
    `weather.png  hucre 16x16, tek sira.\n\n` +
    `  0 : acik\n  1 : yagmur\n  2 : sis\n  3 : firtina\n\n` +
    `Indeks, data/weather.json icindeki "icon" alanidir.\n`);
}

/**
 * YIKIK YAPILAR  ->  assets/sprites/resources/*_ruined.png
 *
 * Aidati odenmeyen arazideki yapilar yikik cizilir (bkz. server/game/upkeep.js).
 * Her yapinin kendi yikik hali elle cizilebilir; buradaki PLACEHOLDER, ayakta
 * duran seyin yerine COKMUS bir yigin koyar.
 *
 * Olcu orijinal PNG'den okunur - cizmeye gerek yok, PNG basligindaki iki sayi
 * yeter. Boylece yapinin ayak izi degismez: yikik da ayni yere oturur.
 * Yukseklik bilerek kisa: "cokmus" hissi silueti kisaltmaktan gelir.
 */

/* ==========================================================================
 * EKIN BUYUME SERITLERI  ->  assets/sprites/resources/crop_<id>.png
 *
 * Tek serit, asamalar yan yana. Hucre genisligi = PNG genisligi / stages,
 * yani asama sayisi VERIDEN gelir ve burada tekrar yazilmaz.
 *
 * Asamalar birbirinden UZAKTAN ayirt edilebilmeli: oyuncu tarlasina
 * bakinca hangi ekinin olgunlastigini yaklasmadan gormeli. O yuzden hem
 * boy hem renk degisiyor, sadece boy degil.
 * ========================================================================== */
function genCrops() {
  const defs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/crops.json'), 'utf8')).crops;
  const HUCRE = 16;

  for (const c of defs) {
    const n = c.stages ?? 4;
    const cv = new Canvas(HUCRE * n, HUCRE);
    /* Olgun rengi VERIDEN gelir (data/crops.json -> ripeColor). Once burada
     * "havuc ise turuncu" diye yaziyordu: her yeni ekin bu dosyaya bir
     * satir daha ekletirdi. */
    const olgunRenk = c.ripeColor ?? (c.id === 'carrot' ? [226, 132, 52] : [214, 186, 96]);

    for (let i = 0; i < n; i++) {
      const ox = i * HUCRE;
      const k = i / (n - 1);                       // 0 = filiz, 1 = olgun
      const boy = Math.round(3 + k * 10);
      const yesil = [Math.round(72 + k * 40), Math.round(140 - k * 30), Math.round(76 - k * 20)];

      // Sap(lar): asama ilerledikce hem uzuyor hem cogaliyor
      const sapSayisi = 1 + Math.round(k * 2);
      for (let s = 0; s < sapSayisi; s++) {
        const sx = ox + 8 - (sapSayisi - 1) * 2 + s * 4;
        cv.rect(sx, HUCRE - boy, 1, boy, yesil);
        if (boy > 6) cv.rect(sx - 1, HUCRE - boy + 2, 3, 1, yesil);
      }

      // OLGUN asama: basak / kok rengi belirsin
      if (i === n - 1) {
        for (let s = 0; s < sapSayisi; s++) {
          const sx = ox + 8 - (sapSayisi - 1) * 2 + s * 4;
          cv.rect(sx - 1, HUCRE - boy, 3, 3, olgunRenk);
        }
      }
    }
    save(`assets/sprites/resources/crop_${c.id}.png`, cv);
  }
}

function genRuins() {
  const defs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/buildables.json'), 'utf8')).objects;
  const tas = [96, 92, 88], tasK = [64, 61, 58], tasA = [124, 118, 112];
  const odun = [104, 78, 50], odunK = [72, 54, 36];

  for (const d of defs) {
    if (!d.sprite || !d.spriteRuined) continue;
    const kaynak = path.join(ROOT, 'assets/sprites', d.sprite);
    if (!fs.existsSync(kaynak)) continue;

    // PNG basligi: 16-20 genislik, 20-24 yukseklik. Cozmeye gerek yok.
    const b = fs.readFileSync(kaynak);
    const W = b.readUInt32BE(16), H = b.readUInt32BE(20);
    const cv = new Canvas(W, H);

    /* Yigin yapinin ayak izine oturur ve yaklasik ucte birine cokerd.
     * Deterministik "rastgelelik": ayni yapi her uretimde ayni yikilir. */
    const yh = Math.max(3, Math.round(H * 0.35));
    const y0 = H - yh;
    let tohum = d.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const zar = () => (tohum = (tohum * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

    for (let y = y0; y < H; y++) {
      // Alta dogru genisleyen bir yigin
      const k = (y - y0) / Math.max(1, yh - 1);
      const genislik = Math.max(2, Math.round(W * (0.35 + 0.5 * k)));
      const x0 = Math.round((W - genislik) / 2);
      for (let x = x0; x < x0 + genislik; x++) {
        if (zar() < 0.18) continue;                    // dagilmis parcalar arasi bosluk
        const r = zar();
        cv.set(x, y, r < 0.45 ? tas : r < 0.75 ? tasK : odun);
      }
    }
    // Ayakta kalan birkac kirik parca - neyin yikildigi hissi
    for (let i = 0; i < 3; i++) {
      const x = Math.round(W * (0.25 + 0.25 * i));
      const boy = 1 + Math.round(zar() * 2);
      for (let y = y0 - boy; y < y0; y++) cv.set(x, y, zar() < 0.5 ? odunK : tasA);
    }
    // Taban golgesi: havada durmasin (BLOK K'deki cizim duzeltmesi)
    cv.rect(Math.round(W * 0.2), H - 1, Math.round(W * 0.6), 1, [0, 0, 0, 90]);

    save(`assets/sprites/${d.spriteRuined}`, cv);
    saveMask(`assets/sprites/${d.spriteRuined}`, cv);
  }
}

/**
 * HARITA SIMGELERI  ->  assets/sprites/ui/map_icons.png
 *
 * M panelindeki bolge haritasinda kapilarin, duraklarin ve standlarin uzerine
 * konur. Haritaya ISLENMEZ - ustune ayri cizilir, yani bu PNG'yi degistirmek
 * haritayi yeniden uretmeyi gerektirmez.
 *
 * Sira data/mapicons.json icindeki "icons" tablosudur. PNG'deki sirayi
 * degistirirsen orayi da degistir; baska hicbir yere dokunmak gerekmez.
 *
 * Cizimler KUCUK okunmali: harita uzerinde 12 piksele sigiyorlar, o yuzden
 * ayrinti degil SILUET onemli.
 */
function genMapIcons() {
  const S = 16, N = 16;
  const cv = new Canvas(N * S, S);
  const o = (i) => i * S;                       // hucrenin sol kenari
  const R = (i, x, y, w, h, c) => cv.rect(o(i) + x, y, w, h, c);
  const P = (i, x, y, c) => cv.set(o(i) + x, y, c);

  const tas = [150, 146, 140], tasK = [104, 100, 96];
  const ahsap = [150, 112, 70], ahsapK = [104, 76, 46];
  const alev = [238, 158, 62], altin = [226, 186, 76];

  // 0 castle - kule ve mazgal
  R(0, 3, 5, 10, 9, tas); R(0, 3, 3, 2, 3, tas); R(0, 7, 3, 2, 3, tas); R(0, 11, 3, 2, 3, tas);
  R(0, 6, 9, 4, 5, tasK);

  // 1 smith - ors
  R(1, 3, 7, 10, 3, tasK); R(1, 5, 10, 6, 2, tasK); R(1, 6, 12, 4, 2, [70, 66, 62]);
  R(1, 11, 5, 3, 2, tas);

  // 2 shop - tenteli vitrin
  R(2, 2, 4, 12, 3, [176, 74, 62]); R(2, 3, 7, 10, 7, ahsap); R(2, 6, 9, 4, 5, ahsapK);

  // 3 kitchen - tencere ve bugu
  R(3, 3, 8, 10, 5, [92, 88, 84]); R(3, 2, 7, 12, 2, tas);
  P(3, 6, 4, [200, 200, 196]); P(3, 9, 3, [200, 200, 196]); P(3, 7, 2, [200, 200, 196]);

  // 4 inn - yatak
  R(4, 2, 8, 12, 5, ahsap); R(4, 3, 6, 5, 3, [206, 190, 156]); R(4, 2, 11, 12, 2, ahsapK);

  // 5 seed - filiz
  R(5, 7, 7, 2, 7, [86, 140, 66]); R(5, 4, 6, 3, 2, [116, 172, 88]); R(5, 9, 4, 3, 2, [116, 172, 88]);
  R(5, 5, 13, 6, 1, [124, 96, 64]);

  // 6 butcher - satir
  R(6, 4, 4, 7, 6, [186, 190, 198]); R(6, 5, 10, 2, 4, ahsapK);

  // 7 door - kapi
  R(7, 4, 3, 8, 11, ahsap); R(7, 5, 4, 6, 9, ahsapK); P(7, 10, 9, altin);

  // 8 gate - iki direk arasi aciklik
  R(8, 2, 3, 3, 11, tasK); R(8, 11, 3, 3, 11, tasK); R(8, 5, 3, 6, 2, tasK);

  // 9 coach - tekerlek ve sandik
  R(9, 3, 5, 9, 5, ahsap); cv.circle(o(9) + 5, 12, 2, [60, 52, 44]); cv.circle(o(9) + 11, 12, 2, [60, 52, 44]);

  // 10 market - stant tentesi
  R(10, 2, 4, 12, 3, [206, 190, 156]);
  for (let x = 2; x < 14; x += 4) R(10, x, 4, 2, 3, [176, 74, 62]);
  R(10, 3, 7, 10, 6, ahsap);

  // 11 rental - tabela
  R(11, 7, 6, 2, 8, ahsapK); R(11, 2, 3, 12, 5, ahsap); R(11, 4, 5, 8, 1, [206, 190, 156]);

  // 12 plot - cerceve (kendi arazin)
  R(12, 2, 3, 12, 1, [143, 224, 143]); R(12, 2, 12, 12, 1, [143, 224, 143]);
  R(12, 2, 3, 1, 10, [143, 224, 143]); R(12, 13, 3, 1, 10, [143, 224, 143]);

  // 13 well - kuyu
  R(13, 3, 8, 10, 6, tas); R(13, 5, 10, 6, 4, [44, 86, 136]);
  R(13, 3, 4, 10, 2, ahsap); R(13, 4, 5, 1, 4, ahsapK); R(13, 11, 5, 1, 4, ahsapK);

  // 14 craft - cekic ve tezgah
  R(14, 2, 9, 12, 4, ahsap); R(14, 6, 4, 5, 3, tas); R(14, 8, 6, 1, 4, ahsapK);

  // 15 board - gorev panosu (BLOK G gelince kullanilacak)
  R(15, 2, 3, 12, 8, ahsap); R(15, 4, 5, 8, 1, [206, 190, 156]); R(15, 4, 7, 5, 1, [206, 190, 156]);
  R(15, 7, 11, 2, 3, ahsapK);

  // Hepsine koyu bir taban golgesi: acik haritada da secilebilsinler
  for (let i = 0; i < N; i++) R(i, 4, 14, 8, 1, [0, 0, 0]);
  // Alev rengi bir nokta: sadece kalede (bayrak) - siluet ayirt edilsin
  P(0, 7, 2, alev);

  save('assets/sprites/ui/map_icons.png', cv);
  saveText('assets/sprites/ui/_MAP_ICONS.txt',
    `CROCUS PLAINS - HARITA SIMGELERI\n================================\n` +
    `map_icons.png   hucre 16x16, TEK SIRA.\n\n` +
    `  0 castle   4 inn      8  gate     12 plot\n` +
    `  1 smith    5 seed     9  coach    13 well\n` +
    `  2 shop     6 butcher  10 market   14 craft\n` +
    `  3 kitchen  7 door     11 rental   15 board\n\n` +
    `Sira data/mapicons.json icindeki "icons" tablosudur; PNG'yi yeniden\n` +
    `duzenlersen orayi da guncelle. Bir seye simge vermek icin o seyin\n` +
    `tanimina simge ADINI yaz (scenes/stations/market/buildings -> mapIcon).\n`);
}

/**
 * TEN TONU PALETI  (BLOK C: 6-9 secenek, aciktan koyuya)
 *
 * Ton LISTESI shared/paperdoll.js icindedir (oyun onu okur); burada sadece
 * her tonun placeholder RENGI durur - yani sanatci tarafi. Sanatci bir tonun
 * PNG'sini kendi cizimiyle degistirdiginde buradaki renk bir daha kullanilmaz.
 *
 * [ ana ten , golge ]  - golge bacak/kol ve cene altinda kullanilir.
 */
const SKIN_COLORS = {
  base_porcelain: [[246, 218, 190], [214, 182, 152]],
  base_light:     [C.skin,          C.skinD],
  base_fair:      [[220, 170, 126], [184, 136,  96]],
  base_tan:       [[198, 148, 100], [162, 116,  76]],
  base_olive:     [[176, 132,  92], [142, 102,  68]],
  base_bronze:    [[158, 112,  74], [124,  84,  54]],
  base_dark:      [[140,  96,  64], [108,  72,  46]],
  base_umber:     [[112,  74,  50], [ 86,  56,  36]],
  base_ebony:     [[ 86,  56,  40], [ 64,  40,  28]],
};

function genCharacters() {
  // Ton listesi TEK YERDE: shared/paperdoll.js. Buraya yeni ton eklenmez -
  // oraya eklenir, sonra ustteki palete rengi yazilir.
  for (const tone of SKIN_TONES) {
    const renk = SKIN_COLORS[tone.id];
    if (!renk) throw new Error(`Ten tonu icin renk tanimli degil: ${tone.id} (tools/gen-placeholder-assets.js -> SKIN_COLORS)`);
    genCharacterBase(tone.id, renk[0], renk[1]);
  }
  genHair('hair_short_brown', C.hairBrown, C.hairBrownD, false);
  genHair('hair_short_black', C.hairBlack, C.hairBlackD, false);
  genHair('hair_long_blonde', C.hairBlonde, C.hairBlondeD, true);
  genShirt('shirt_linen', C.linen, C.linenD);
  genShirt('shirt_red', C.shirtRed, C.shirtRedD);
  genShirt('shirt_blue', C.shirtBlue, C.shirtBlueD);
  genPants('pants_wool', C.wool, C.woolD);
  genPants('pants_leather', C.leather, C.leatherD);
  genBoots('boots_leather', C.leatherD, C.black);
  genHeld('held_axe', C.iron, C.wood);
  genHeld('held_pickaxe', C.stoneL, C.wood);
  genHeld('held_sword', C.iron, C.woodD);
  genHeld('held_hoe', C.copper, C.wood);
  genTorch('held_torch');
  saveText('assets/sprites/characters/_LAYOUT.txt',
    `CROCUS PLAINS - KARAKTER / PAPERDOLL DUZENI\n` +
    `===========================================\n` +
    `Her katman dosyasi AYNI izgarayi kullanir:\n` +
    `  hucre : ${CH}x${CH} px\n` +
    `  sheet : ${FRAMES * CH}x${DIRS.length * CH} px  (4 sutun x 4 satir)\n` +
    `  cizim : ${ART}x${ART} px, hucrenin ALT-ORTASINA oturur.\n` +
    `          Ustte ${PAD_Y} px, yanlarda ${PAD_X} px BOS ALAN vardir -\n` +
    `          sapka sorgucu, mizrak, sirt cantasi tasmadan sigsin diye.\n\n` +
    `OLCU KODA YAZILI DEGIL: oyun kare olcusunu PNG'den okur (genislik / 4).\n` +
    `Butun katmanlari 48x48'e buyutmek istersen PNG'leri degistirmen yeter.\n\n` +
    `SATIRLAR (yon):   0=asagi  1=sol  2=sag  3=yukari\n` +
    `SUTUNLAR (frame): 0=idle   1=yuru A  2=idle  3=yuru B\n\n` +
    `KATMAN SIRASI (alttan uste, kod: shared/paperdoll.js):\n` +
    `  base -> pants -> boots -> shirt -> hair -> held\n\n` +
    `Yeni bir sac/kiyafet eklemek icin: ayni izgarada yeni PNG koy ve\n` +
    `data/items.json icinde ilgili itemin "paperdoll" alanina dosya adini yaz.\n`);
}

/* ==========================================================================
 * 3) KAYNAK NODE'LARI (agac, tas, maden...) -> assets/sprites/resources/*.png
 *    Her node AYRI PNG, boyutu serbest (agac 32x48, kutuk 32x16...).
 * ========================================================================== */
/**
 * === NODE_SPRITE_TABLE ===
 *
 * Her node HER BIRI AYRI PNG. Atlas yok, kare hucre zorunlulugu yok.
 * Boyut serbest: agac 32x48, kutuk 32x16, ot yatagi 32x8.
 *
 * Bu tablo SADECE bu uretim aracini ilgilendirir. Oyun sprite olcusunu
 * PNG dosyasinin kendisinden okur - yani bir agaci 32x64 yapmak icin sadece
 * PNG'yi degistirmen yeter, ne bu tablo ne data/*.json ne de kod ellenir.
 *
 * "file" degeri data/resource_nodes.json icindeki sprite/spriteEmpty ile eslesir.
 */
const NODE_ART = [
  { file: 'tree_oak',           w: 32, h: 48 },
  { file: 'tree_oak_stump',     w: 32, h: 16 },
  { file: 'tree_pine',          w: 32, h: 48 },
  { file: 'tree_pine_stump',    w: 32, h: 16 },
  { file: 'tree_birch',         w: 32, h: 48 },
  { file: 'tree_birch_stump',   w: 32, h: 16 },
  { file: 'bush_berry',         w: 32, h: 24 },
  { file: 'bush_berry_empty',   w: 32, h: 24 },
  { file: 'plant_fiber',        w: 32, h: 16 },
  { file: 'plant_fiber_empty',  w: 32, h: 8 },
  { file: 'ore_stone',          w: 32, h: 24 },
  { file: 'ore_stone_empty',    w: 32, h: 8 },
  { file: 'ore_copper',         w: 32, h: 24 },
  { file: 'ore_copper_empty',   w: 32, h: 8 },
  { file: 'ore_iron',           w: 32, h: 24 },
  { file: 'ore_iron_empty',     w: 32, h: 8 },
  { file: 'ore_coal',           w: 32, h: 24 },   // BLOK R1 - komurun kendi damari
  { file: 'ore_coal_empty',     w: 32, h: 8 },
  { file: 'herb_patch',         w: 32, h: 16 },
  { file: 'herb_patch_empty',   w: 32, h: 8 },
  // SADECE GECE biten mantar - gece disari cikmanin odulu
  // TARLA: islenmis toprak. Bir tile - uzerinde yurunur, engel degil.
  { file: 'farmland',           w: 16, h: 16 },
  { file: 'farmland_wet',       w: 16, h: 16 },
  { file: 'glowcap',            w: 32, h: 16 },
  { file: 'glowcap_empty',      w: 32, h: 8 },
  // BALIN VE BALMUMUNUN KAYNAGI - agac dalindan sarkan yaban kovani
  { file: 'hive',               w: 32, h: 32 },
  { file: 'hive_empty',         w: 32, h: 32 },
  /* OLTA YERI: SUYUN USTUNDE durur. Bu yuzden zemini mavi olacak - siluet
   * suya karsi okunmali, otlara karsi degil. */
  { file: 'fish_spot',          w: 32, h: 16 },
  { file: 'fish_spot_swamp',    w: 32, h: 16 },
  { file: 'fish_spot_empty',    w: 32, h: 16 },
];
// === /NODE_SPRITE_TABLE ===

/** Yapraklik. cy = tacin MERKEZI (tuval koordinati), r = yaricap. */
function drawTreeCanopy(cv, cx, cy, r, col, colD, colL, shape) {
  if (shape === 'cone') {
    const top = cy - r, hgt = r * 2;
    for (let y = 0; y < hgt; y++) {
      const w = 3 + Math.round((y / hgt) * (r * 2 - 2));
      cv.rect(cx - (w >> 1), top + y, w, 1, y % 5 === 4 ? colD : col);
    }
    cv.rect(cx - 4, cy - r + 5, 3, 7, colL);
    return;
  }
  const squash = shape === 'tall' ? 1 : 0;      // huzme daha dar
  cv.circle(cx, cy, r - squash, colD);
  cv.circle(cx - 1, cy - 1, r - 1 - squash, col);
  cv.circle(cx - 3, cy - 3, Math.max(2, (r >> 1) - squash), colL);
}

/**
 * Bir node sprite'ini KENDI tuvaline cizer.
 * Koordinatlar tuvalin ALT kenarina goredir: B(n) = alttan n px yukarisi.
 * Boylece ayni cizim 16, 24 veya 48 px yuksek bir tuvalde ayni yere oturur.
 */
function drawNodeSprite(cv, name) {
  const W = cv.w, H = cv.h;
  const cx = W >> 1;                    // yatay merkez
  const B = (n) => H - n;               // alttan yukari mesafe
  const R = (x, yFromBottom, w, h, c) => cv.rect(x, B(yFromBottom), w, h, c);

  switch (name) {
    /* --- Agaclar: 32x48. Govde uzun, tac yukarida ---------------------- */
    case 'tree_oak':
      R(cx - 2, 26, 5, 26, C.wood); R(cx - 2, 26, 1, 26, C.woodD);
      drawTreeCanopy(cv, cx, B(32), 13, C.leaf, C.leafD, C.leafL, 'round');
      break;
    case 'tree_pine':
      R(cx - 1, 20, 3, 20, C.woodD);
      drawTreeCanopy(cv, cx, B(30), 14, C.pine, C.pineD, C.leafL, 'cone');
      break;
    case 'tree_birch':
      R(cx - 1, 30, 4, 30, C.birch);
      for (let y = 4; y < 28; y += 5) cv.rect(cx - 1, B(y), 3, 1, C.birchD);
      drawTreeCanopy(cv, cx, B(34), 11, C.leafL, C.leaf, [180, 210, 130], 'tall');
      break;

    /* --- Kutukler: 32x16 ----------------------------------------------- */
    case 'tree_oak_stump':
      R(cx - 3, 7, 7, 7, C.woodD); R(cx - 3, 7, 7, 2, C.woodL); break;
    case 'tree_pine_stump':
      R(cx - 2, 6, 5, 6, C.woodD); R(cx - 2, 6, 5, 2, C.woodL); break;
    case 'tree_birch_stump':
      R(cx - 2, 6, 5, 6, C.birch); R(cx - 2, 6, 5, 2, C.birchD); break;

    /* --- Cali: 32x24 ---------------------------------------------------- */
    case 'bush_berry':
    case 'bush_berry_empty':
      cv.circle(cx, B(9), 8, C.leafD); cv.circle(cx - 1, B(10), 7, C.leaf);
      if (name === 'bush_berry') {
        [[-5, 13], [3, 11], [-2, 6], [5, 6], [0, 15]]
          .forEach(([dx, y]) => cv.rect(cx + dx, B(y), 2, 2, C.berry));
      }
      break;

    /* --- Lif: 32x16 / 32x8 ---------------------------------------------- */
    case 'plant_fiber':
      for (let i = 0; i < 7; i++) {
        const x = cx - 6 + i * 2;
        cv.rect(x, B(11 - (i % 3)), 1, 11 - (i % 3), C.grassL);
      }
      R(cx - 6, 1, 14, 1, C.grassD); break;
    case 'plant_fiber_empty':
      R(cx - 5, 2, 10, 2, C.grassD); break;

    /* --- Madenler: 32x24 / 32x8 ----------------------------------------- */
    case 'ore_stone':
      cv.circle(cx, B(8), 9, C.stoneD); cv.circle(cx - 1, B(9), 8, C.stone);
      cv.circle(cx - 4, B(12), 3, C.stoneL); break;
    /* Komur damari (BLOK R1). Bakir/demirin kucuk PARLAK beneklerinden
     * ayirt edilebilmeli: lekeler daha genis ve mat koyu. */
    case 'ore_coal': {
      cv.circle(cx, B(8), 9, C.stoneD); cv.circle(cx - 1, B(9), 8, C.stone);
      [[-5, 12, 4], [1, 10, 5], [-2, 5, 4], [4, 7, 3]].forEach(([dx, y, w]) => {
        cv.rect(cx + dx, B(y), w, 3, [44, 40, 46]);
        cv.set(cx + dx + 1, B(y + 1), [74, 70, 80]);
      });
      break;
    }
    case 'ore_coal_empty':
      R(cx - 6, 4, 12, 4, C.stoneD); R(cx - 3, 5, 5, 2, [44, 40, 46]); break;
    case 'ore_copper':
    case 'ore_iron': {
      const [ore, oreD] = name === 'ore_copper' ? [C.copper, C.copperD] : [C.iron, C.ironD];
      cv.circle(cx, B(8), 9, C.stoneD); cv.circle(cx - 1, B(9), 8, C.stone);
      [[-4, 11], [2, 10], [-1, 5], [4, 6]].forEach(([dx, y]) => {
        cv.rect(cx + dx, B(y), 3, 2, ore); cv.set(cx + dx, B(y), oreD);
      });
      break;
    }
    case 'ore_stone_empty':
      R(cx - 6, 4, 12, 4, C.stoneD); R(cx - 5, 4, 10, 1, C.stone); break;
    case 'ore_copper_empty':
    case 'ore_iron_empty':
      R(cx - 6, 4, 12, 4, C.stoneD); break;

    /* --- Ot yatagi: 32x16 / 32x8 ---------------------------------------- */
    case 'herb_patch':
      for (let i = 0; i < 5; i++) {
        const x = cx - 4 + i * 2;
        cv.rect(x, B(7), 1, 7, C.herb); cv.rect(x - 1, B(8), 3, 1, C.herb);
      }
      R(cx - 1, 10, 3, 2, C.flowerW); break;
    case 'herb_patch_empty':
      R(cx - 4, 2, 8, 2, C.herb); break;

    /* --- Ay mantari (gece): 32x16 / 32x8 --------------------------------
     * Sapi solgun, sapkasi soguk mavi-yesil. Gece cikan bir sey oldugu
     * icin bilerek OTLARDAN FARKLI bir renkte: karanlikta mesale isiginda
     * bakip "bu baska bir sey" diyebilmelisin. */
    /* --- Tarla: 16x16 --------------------------------------------------
     * Surulmus toprak: yatay karikler. Sulanmisi KOYU - oyuncu hangi
     * tarlayi suladigini bir bakista gormeli. */
    case 'farmland':
    case 'farmland_wet': {
      const islak = name === 'farmland_wet';
      const toprak = islak ? [86, 62, 42] : [132, 104, 70];
      const karik = islak ? [64, 46, 32] : [108, 84, 56];
      cv.rect(0, 0, W, H, toprak);
      for (let y = 2; y < H; y += 4) cv.rect(1, y, W - 2, 1, karik);
      cv.rect(0, 0, W, 1, karik);
      cv.rect(0, H - 1, W, 1, karik);
      break;
    }

    case 'glowcap': {
      const sapka = [126, 214, 198], sap = [214, 222, 216], koyu = [72, 150, 142];
      for (const [dx, boy] of [[-5, 5], [0, 7], [5, 4]]) {
        cv.rect(cx + dx, B(boy), 2, boy, sap);
        cv.rect(cx + dx - 2, B(boy + 2), 6, 2, sapka);
        cv.rect(cx + dx - 1, B(boy + 3), 4, 1, koyu);
      }
      break;
    }
    case 'glowcap_empty':
      R(cx - 4, 3, 2, 2, [214, 222, 216]);
      R(cx + 2, 4, 2, 1, [214, 222, 216]); break;

    /* --- Olta yeri: 32x16 ------------------------------------------------
     *
     * SUYUN USTUNDE duran tek node bu. Zemini mavi oldugu icin yesil bir
     * bitki silueti ise yaramaz; okunakli olan halka halka SU CEMBERI ve
     * ustunde bir yem/sazlik. Dolu halde bir de balik sirti gorunuyor -
     * oyuncu kiyidan bakinca "burada balik var" diyebilmeli.
     *
     * Bos hali ikisi icin de AYNI: balik gitmis, sadece dalgalar kalmis. */
    case 'fish_spot':
    case 'fish_spot_swamp': {
      const bataklik = name === 'fish_spot_swamp';
      const halka = bataklik ? [96, 138, 108] : [150, 200, 232];
      const koyu = bataklik ? [58, 92, 72] : [96, 150, 190];
      const balik = bataklik ? [64, 92, 58] : [92, 128, 156];
      /* Iki su halkasi. Elips YASSI (ry = rx/3) - suya tepeden degil
       * EGIK bakiyoruz; tam daire olsaydi su degil delik gibi dururdu. */
      const merkez = B(6);
      for (const [rx, c] of [[11, koyu], [5, halka]]) {
        for (let a = 0; a < 48; a++) {
          const t = (a / 48) * Math.PI * 2;
          cv.set(cx + Math.round(Math.cos(t) * rx), merkez + Math.round(Math.sin(t) * (rx / 3)), c);
        }
      }
      /* Sudan cikan SIRT YUZGECI - ucgen. Once dolu bir dikdortgendi ve
       * halkanin ortasinda leke gibi duruyordu; yuzgec tek bakista
       * "burada balik var" diyor. */
      for (let i = 0; i < 4; i++) R(cx - 2 + i, 7 + i, 5 - i * 2 > 0 ? 5 - i * 2 : 1, 1, balik);
      R(cx + 4, 7, 2, 1, balik);                          // kuyruk ucu
      // Sazlik: bataklikta iki yanda bol, nehirde tek tutam
      const sazlar = bataklik ? [-13, -11, 11, 13] : [-12, -10];
      for (const dx of sazlar) {
        const boy = 6 + (dx % 2 ? 2 : 0);
        R(cx + dx, boy + 1, 1, boy, bataklik ? [86, 108, 62] : [104, 136, 76]);
        cv.set(cx + dx, B(boy + 1), [156, 176, 100]);
      }
      break;
    }
    case 'fish_spot_empty':
      for (let a = 0; a < 32; a++) {
        const t = (a / 32) * Math.PI * 2;
        cv.set(cx + Math.round(Math.cos(t) * 5), B(3) + Math.round(Math.sin(t) * 2), [124, 166, 196, 170]);
      }
      break;

    /* --- Yaban kovani: 32x32 ---------------------------------------------
     * Katmanli, asagi dogru daralan bir kutle; ustunde onu tasiyan dal.
     * Doluyken etrafinda ari var ve rengi sicak; bosaldiginda ariler gider,
     * kovan solar - "bunu az once topladim" bir bakista anlasilsin. */
    case 'hive':
    case 'hive_empty': {
      const dolu = name === 'hive';
      const govde = dolu ? [206, 162, 80] : [150, 132, 98];
      const koyu = dolu ? [162, 118, 48] : [116, 102, 78];
      R(cx - 8, 2, 16, 2, C.woodD);                            // tasiyan dal
      R(cx - 1, 4, 2, 3, C.woodD);                             // sap
      for (let i = 0; i < 5; i++) {                            // katmanlar
        const w = 14 - i * 2;
        R(cx - (w >> 1), 7 + i * 4, w, 3, govde);
        R(cx - (w >> 1), 9 + i * 4, w, 1, koyu);
      }
      R(cx - 2, 20, 4, 3, koyu);                               // agiz
      if (dolu) {
        for (const [dx, dy] of [[-11, 10], [10, 14], [-9, 19]]) {
          cv.set(cx + dx, dy, [40, 36, 30]);                   // ariler
          cv.set(cx + dx + 1, dy, C.gold);
        }
      }
      break;
    }

    default: cv.rect(0, 0, W, H, [255, 0, 255]); break;
  }
}

function genNodes() {
  for (const a of NODE_ART) {
    const cv = new Canvas(a.w, a.h);
    drawNodeSprite(cv, a.file);
    save(`assets/sprites/resources/${a.file}.png`, cv);
    saveMask(`assets/sprites/resources/${a.file}.png`, cv);
  }
  saveText('assets/sprites/resources/_LAYOUT.txt',
    `CROCUS PLAINS - KAYNAK NODE SPRITE'LARI\n=======================================\n\n` +
    `ATLAS YOK. Her node KENDI PNG dosyasidir; boyutu serbesttir.\n` +
    `Anchor: PNG'nin ALT-ORTA noktasi = node'un ayak noktasi.\n` +
    `Sprite'i buyutmek istersen SADECE PNG'yi degistir - olcu PNG'den okunur,\n` +
    `ne kodda ne data/resource_nodes.json icinde bir sayi guncellenir.\n` +
    `Sprite YUKARI dogru uzar; ayak noktasi yerinde kalir.\n\n` +
    NODE_ART.map((a) => `  ${a.file.padEnd(22)} ${a.w}x${a.h}`).join('\n') +
    `\n\nDosya adlari data/resource_nodes.json icindeki sprite / spriteEmpty ile eslesir.\n` +
    `Carpisma kutusu (collision) sprite olcusunden BAGIMSIZDIR - o data dosyasinda.\n` + MASKE_NOTU);
}

/* ==========================================================================
 * 4) ITEM IKONLARI -> assets/sprites/items/items.png   (16x16, 8 sutun)
 * ========================================================================== */
const ITEM_COLS = 8;
// === ITEM_ICON_TABLE === (indeks = data/items.json icindeki "icon" degeri)
const ITEM_ICONS = [
  'unknown', 'log_oak', 'log_pine', 'log_birch', 'plank', 'stick', 'fiber', 'rope',
  'stone', 'copper_ore', 'iron_ore', 'coal', 'copper_ingot', 'iron_ingot', 'clay', 'brick',
  'berry', 'herb', 'wheat', 'seed', 'carrot', 'potato', 'mushroom', 'egg',
  'fish', 'meat_raw', 'meat_cooked', 'bread', 'stew', 'pie', 'water_flask', 'potion_red',
  'potion_green', 'potion_blue', 'axe', 'pickaxe', 'hoe', 'fishing_rod', 'hammer', 'knife',
  'sword', 'bow', 'arrow', 'staff', 'shield', 'helmet', 'chest', 'boots',
  'gloves', 'ring', 'amulet', 'coin', 'pouch', 'key', 'scroll', 'book',
  'leather', 'cloth', 'thread', 'wool', 'flower', 'honey', 'milk', 'cheese',
  'torch', 'bucket',
  /* --- BLOK V: icerik bosluklarinin ikonlari -----------------------------
   * "sekil:malzeme" biciminde yazilanlar AYNI KALIBI farkli madenle cizer.
   * Zirh uc kademede ilerliyor (bakir < demir < celik); her kademe icin
   * ayri bir cizim fonksiyonu yazmak yerine kalip bir, palet uc. */
  'steel_ingot', 'wax', 'candle', 'helmet:copper', 'helmet:steel', 'cuirass:copper', 'cuirass:iron', 'cuirass:steel',
  'greaves:copper', 'greaves:iron', 'greaves:steel', 'metalboots:copper', 'metalboots:iron', 'metalboots:steel', 'gauntlets:copper', 'gauntlets:iron',
  'gauntlets:steel', 'cuirass:leather', 'helmet:leather', 'shield_iron', 'arrow_iron', 'greatsword', 'greataxe', 'pants',
  'shirt_red', 'shirt_blue', 'staff_birch', 'hat:linen',
  // BALIKCILIK: uc balik + iki yemek. Nehir baligi (24) zaten vardi.
  'fish_carp', 'fish_eel', 'fish_grilled', 'fish_soup',
];
// === /ITEM_ICON_TABLE ===

/**
 * ZIRH KALIPLARININ PALETI. Her kademe [ana renk, golge, isik].
 *
 * Demir ile celik bilerek ayri: celik daha acik ve MAVIYE calar. Envanterde
 * yan yana duran iki gogusluk birbirinden ayirt edilebilmeli - ad okumak
 * zorunda kalmak, ikonun isini yapmamasi demektir.
 */
const ARMOR_PALETTE = {
  copper:  [C.copper,  C.copperD,  [230, 164, 104]],
  iron:    [C.iron,    C.ironD,    C.white],
  steel:   [C.steel,   C.steelD,   [240, 246, 254]],
  leather: [C.leather, C.leatherD, [140,  98,  62]],
  linen:   [C.linen,   C.linenD,   [232, 224, 202]],
};

/** "sekil:malzeme" ikonlari - kalip bir, palet farkli. */
function drawArmorIcon(cv, ox, oy, sekil, malzeme) {
  const [m, d, l] = ARMOR_PALETTE[malzeme] || ARMOR_PALETTE.iron;
  const R = (x, y, w, h, c) => cv.rect(ox + x, oy + y, w, h, c);
  switch (sekil) {
    case 'helmet':
      cv.circle(ox + 8, oy + 8, 5, m);
      R(3, 8, 10, 4, m);
      R(5, 8, 6, 2, [28, 26, 30]);              // gorus yarigi
      R(7, 1, 2, 3, l);                         // tepelik
      R(3, 12, 10, 1, d); break;
    case 'cuirass':
      R(4, 3, 8, 9, m);
      R(2, 4, 2, 4, d); R(12, 4, 2, 4, d);      // omuzluklar
      R(4, 3, 8, 1, l);
      R(4, 9, 8, 1, d);                         // kemer
      R(7, 4, 2, 5, d); break;                  // gogus cizgisi
    case 'greaves':
      R(3, 3, 4, 10, m); R(9, 3, 4, 10, m);
      R(3, 3, 4, 1, l);  R(9, 3, 4, 1, l);
      R(3, 7, 4, 2, d);  R(9, 7, 4, 2, d);      // dizlikler
      R(3, 13, 4, 1, d); R(9, 13, 4, 1, d); break;
    case 'metalboots':
      R(4, 4, 3, 7, m); R(9, 4, 3, 7, m);
      R(4, 4, 3, 1, l); R(9, 4, 3, 1, l);
      R(3, 11, 5, 2, d); R(8, 11, 5, 2, d); break;
    case 'gauntlets':
      R(4, 5, 4, 7, m); R(9, 5, 4, 7, m);
      R(4, 5, 4, 1, l); R(9, 5, 4, 1, l);
      R(4, 8, 4, 1, d); R(9, 8, 4, 1, d);       // parmak eklemleri
      R(4, 12, 4, 1, d); R(9, 12, 4, 1, d); break;
    case 'hat':
      R(2, 10, 12, 2, d);                       // kenar
      R(5, 4, 6, 6, m);
      R(5, 4, 6, 1, l);
      R(5, 9, 6, 1, d); break;                  // kurdele
    default: R(3, 3, 10, 10, [255, 0, 255]); break;
  }
}

function drawItemIcon(cv, ox, oy, name) {
  const R = (x, y, w, h, c) => cv.rect(ox + x, oy + y, w, h, c);
  const O = (x, y, w, h, c) => cv.outline(ox + x, oy + y, w, h, c);
  // "sekil:malzeme" -> ayni kalip, farkli maden (bkz. ARMOR_PALETTE)
  if (name.includes(':')) {
    const [sekil, malzeme] = name.split(':');
    return drawArmorIcon(cv, ox, oy, sekil, malzeme);
  }
  switch (name) {
    case 'unknown':      R(3, 3, 10, 10, [200, 0, 200]); O(3, 3, 10, 10, C.outline); break;
    case 'log_oak':      R(2, 5, 12, 6, C.wood); O(2, 5, 12, 6, C.woodD); R(3, 6, 3, 4, C.woodL); break;
    case 'log_pine':     R(2, 5, 12, 6, C.woodD); O(2, 5, 12, 6, C.black); R(3, 6, 3, 4, C.wood); break;
    case 'log_birch':    R(2, 5, 12, 6, C.birch); O(2, 5, 12, 6, C.birchD); R(6, 5, 1, 6, C.birchD); R(10, 5, 1, 6, C.birchD); break;
    case 'plank':        R(1, 4, 14, 3, C.woodL); R(1, 9, 14, 3, C.woodL); O(1, 4, 14, 3, C.woodD); O(1, 9, 14, 3, C.woodD); break;
    case 'stick':        R(3, 12, 10, 1, C.wood); R(4, 11, 8, 1, C.woodD); R(5, 3, 1, 9, C.wood); break;
    case 'fiber':        for (let i = 0; i < 5; i++) R(3 + i * 2, 4 + (i % 2), 1, 9, C.grassL); R(2, 12, 12, 1, C.grassD); break;
    case 'rope':         for (let y = 3; y < 13; y += 2) { R(4, y, 8, 1, C.sandD); R(5, y + 1, 6, 1, C.dirt); } break;
    case 'stone':        cv.circle(ox + 8, oy + 9, 5, C.stoneD); cv.circle(ox + 7, oy + 8, 4, C.stone); break;
    case 'copper_ore':   cv.circle(ox + 8, oy + 9, 5, C.stoneD); cv.circle(ox + 7, oy + 8, 4, C.stone); R(6, 6, 2, 2, C.copper); R(9, 9, 2, 2, C.copper); break;
    case 'iron_ore':     cv.circle(ox + 8, oy + 9, 5, C.stoneD); cv.circle(ox + 7, oy + 8, 4, C.stone); R(6, 6, 2, 2, C.iron); R(9, 9, 2, 2, C.iron); break;
    case 'coal':         cv.circle(ox + 8, oy + 9, 5, C.black); cv.circle(ox + 7, oy + 8, 3, [56, 52, 60]); break;
    case 'copper_ingot': R(2, 7, 12, 5, C.copper); R(2, 7, 12, 1, [226, 158, 96]); R(2, 11, 12, 1, C.copperD); break;
    case 'iron_ingot':   R(2, 7, 12, 5, C.iron); R(2, 7, 12, 1, C.white); R(2, 11, 12, 1, C.ironD); break;
    case 'clay':         cv.circle(ox + 8, oy + 9, 5, [156, 108, 88]); cv.circle(ox + 7, oy + 8, 3, [180, 128, 104]); break;
    case 'brick':        R(2, 6, 12, 6, [158, 78, 62]); R(2, 9, 12, 1, [110, 52, 42]); R(7, 6, 1, 3, [110, 52, 42]); break;
    case 'berry':        cv.circle(ox + 6, oy + 9, 3, C.berry); cv.circle(ox + 10, oy + 10, 3, C.berry); R(7, 3, 1, 4, C.leafD); R(8, 4, 3, 1, C.leaf); break;
    case 'herb':         for (let i = 0; i < 4; i++) { R(4 + i * 2, 6 + (i % 2), 1, 7, C.herb); } R(6, 3, 3, 2, C.flowerW); break;
    case 'wheat':        R(7, 6, 2, 8, C.woodL); for (let y = 3; y < 9; y += 2) { R(5, y, 2, 2, C.wheat); R(9, y, 2, 2, C.wheat); } break;
    case 'seed':         cv.circle(ox + 6, oy + 8, 2, C.woodL); cv.circle(ox + 10, oy + 10, 2, C.woodL); cv.circle(ox + 8, oy + 5, 2, C.wheat); break;
    case 'carrot':       for (let i = 0; i < 6; i++) R(6 - (i >> 1), 6 + i, 5 - (i >> 1), 1, [214, 122, 52]); R(6, 3, 1, 3, C.leaf); R(8, 2, 1, 4, C.leaf); break;
    case 'potato':       cv.circle(ox + 8, oy + 9, 5, [178, 142, 92]); cv.set(ox + 6, oy + 7, [140, 108, 68]); cv.set(ox + 10, oy + 10, [140, 108, 68]); break;
    case 'mushroom':     R(5, 9, 6, 5, C.linen); cv.circle(ox + 8, oy + 7, 5, [186, 66, 60]); R(5, 5, 2, 2, C.white); R(10, 7, 2, 2, C.white); break;
    case 'egg':          cv.circle(ox + 8, oy + 9, 4, C.linen); cv.circle(ox + 8, oy + 6, 3, C.linen); cv.circle(ox + 6, oy + 7, 1, C.white); break;
    case 'fish':         cv.circle(ox + 7, oy + 8, 4, [124, 158, 186]); R(11, 5, 3, 7, [96, 130, 160]); cv.set(ox + 5, oy + 7, C.black); break;
    case 'meat_raw':     cv.circle(ox + 8, oy + 9, 5, [186, 88, 88]); R(9, 3, 2, 6, C.linen); break;
    case 'meat_cooked':  cv.circle(ox + 8, oy + 9, 5, [140, 88, 54]); R(9, 3, 2, 6, C.linen); break;
    case 'bread':        cv.circle(ox + 8, oy + 9, 5, [200, 152, 88]); R(3, 9, 10, 4, [200, 152, 88]); R(5, 6, 2, 1, [164, 116, 62]); R(9, 6, 2, 1, [164, 116, 62]); break;
    case 'stew':         R(3, 7, 10, 6, C.stoneD); R(4, 7, 8, 2, [176, 108, 56]); R(2, 8, 1, 3, C.stoneD); R(13, 8, 1, 3, C.stoneD); break;
    case 'pie':          R(3, 8, 10, 5, [200, 152, 88]); R(3, 6, 10, 2, [176, 124, 66]); for (let x = 4; x < 13; x += 3) R(x, 6, 1, 2, [220, 180, 120]); break;
    case 'water_flask':  R(6, 2, 4, 3, C.stoneL); R(4, 5, 8, 9, [120, 170, 210, 220]); O(4, 5, 8, 9, C.stoneD); break;
    case 'potion_red':   R(6, 2, 4, 2, C.wood); R(4, 4, 8, 10, [200, 70, 80]); O(4, 4, 8, 10, C.outline); R(5, 5, 2, 3, [240, 150, 150]); break;
    case 'potion_green': R(6, 2, 4, 2, C.wood); R(4, 4, 8, 10, [90, 190, 100]); O(4, 4, 8, 10, C.outline); R(5, 5, 2, 3, [170, 240, 170]); break;
    case 'potion_blue':  R(6, 2, 4, 2, C.wood); R(4, 4, 8, 10, [80, 130, 210]); O(4, 4, 8, 10, C.outline); R(5, 5, 2, 3, [160, 200, 250]); break;
    case 'axe':          R(7, 4, 2, 10, C.wood); R(3, 2, 5, 5, C.iron); R(3, 2, 5, 1, C.white); break;
    case 'pickaxe':      R(7, 4, 2, 10, C.wood); R(2, 3, 12, 2, C.iron); R(2, 5, 2, 2, C.ironD); R(12, 5, 2, 2, C.ironD); break;
    case 'hoe':          R(7, 4, 2, 10, C.wood); R(3, 3, 6, 2, C.copper); break;
    case 'fishing_rod':  for (let i = 0; i < 11; i++) cv.set(ox + 3 + i, oy + 12 - i, C.wood); for (let i = 0; i < 8; i++) cv.set(ox + 13, oy + 3 + i, [200, 200, 200, 160]); break;
    case 'hammer':       R(7, 5, 2, 9, C.wood); R(4, 2, 8, 4, C.ironD); R(4, 2, 8, 1, C.iron); break;
    case 'knife':        R(7, 9, 2, 5, C.wood); R(7, 2, 2, 7, C.iron); R(7, 2, 1, 7, C.white); break;
    case 'sword':        R(7, 8, 2, 5, C.woodD); R(5, 7, 6, 1, C.gold); R(7, 1, 2, 6, C.iron); cv.set(ox + 7, oy + 1, C.white); break;
    case 'bow':          for (let i = 0; i < 12; i++) { const x = 4 + Math.round(3 * Math.sin(i / 11 * Math.PI)); cv.set(ox + x, oy + 2 + i, C.wood); } for (let i = 0; i < 12; i++) cv.set(ox + 4, oy + 2 + i, [220, 220, 200, 180]); break;
    case 'arrow':        for (let i = 0; i < 10; i++) cv.set(ox + 3 + i, oy + 12 - i, C.wood); R(11, 2, 3, 3, C.iron); R(2, 11, 3, 3, C.linen); break;
    case 'staff':        R(7, 4, 2, 11, C.woodD); cv.circle(ox + 8, oy + 3, 3, [140, 110, 210]); break;
    case 'shield':       R(3, 2, 10, 8, C.wood); for (let i = 0; i < 5; i++) R(3 + i, 10 + i, 10 - i * 2, 1, C.wood); O(3, 2, 10, 8, C.iron); cv.circle(ox + 8, oy + 7, 2, C.iron); break;
    case 'helmet':       cv.circle(ox + 8, oy + 8, 5, C.iron); R(3, 8, 10, 4, C.iron); R(6, 7, 4, 3, C.black); R(3, 12, 10, 1, C.ironD); break;
    /* KUMAS GOMLEK. Eskiden burada DEMIR gogusluk cizimi vardi ve keten
     * gomlek de, yun pantolon da, kirmizi gomlek de ayni demir plakayi
     * gosteriyordu: bes ayri esya tek ikon. Artik gomlek gomlek, pantolon
     * pantolon, zirh zirh gorunuyor. */
    case 'chest':        R(5, 3, 6, 9, C.linen); R(2, 4, 3, 4, C.linen); R(11, 4, 3, 4, C.linen);
                         R(5, 3, 6, 1, [232, 224, 202]); R(2, 4, 3, 1, C.linenD); R(11, 4, 3, 1, C.linenD);
                         R(7, 3, 2, 4, C.linenD); R(5, 11, 6, 1, C.linenD); break;
    case 'shirt_red':    R(5, 3, 6, 9, C.shirtRed); R(2, 4, 3, 4, C.shirtRed); R(11, 4, 3, 4, C.shirtRed);
                         R(5, 3, 6, 1, [212, 108, 92]); R(7, 3, 2, 4, C.shirtRedD); R(5, 11, 6, 1, C.shirtRedD); break;
    case 'shirt_blue':   R(5, 3, 6, 9, C.shirtBlue); R(2, 4, 3, 4, C.shirtBlue); R(11, 4, 3, 4, C.shirtBlue);
                         R(5, 3, 6, 1, [110, 140, 208]); R(7, 3, 2, 4, C.shirtBlueD); R(5, 11, 6, 1, C.shirtBlueD); break;
    case 'pants':        R(4, 3, 8, 3, C.wool); R(4, 3, 8, 1, [116, 106, 120]);
                         R(4, 6, 3, 8, C.wool); R(9, 6, 3, 8, C.wool);
                         R(7, 6, 2, 8, C.woolD); R(4, 13, 3, 1, C.woolD); R(9, 13, 3, 1, C.woolD); break;
    case 'steel_ingot':  R(2, 7, 12, 5, C.steel); R(2, 7, 12, 1, [240, 246, 254]); R(2, 11, 12, 1, C.steelD);
                         R(4, 8, 2, 2, [240, 246, 254]); break;
    case 'wax':          R(3, 4, 10, 9, [226, 196, 120]); O(3, 4, 10, 9, [176, 144, 74]);
                         for (let y = 5; y < 12; y += 3) for (let x = 4; x < 12; x += 3) R(x, y, 2, 2, [206, 172, 96]);
                         break;
    case 'candle':       R(6, 5, 4, 9, [240, 234, 212]); R(6, 5, 1, 9, [214, 206, 182]);
                         R(5, 13, 6, 1, [186, 178, 156]);
                         R(7, 3, 1, 2, [120, 106, 84]);                    // fitil
                         R(7, 1, 2, 3, [252, 214, 118]); cv.set(ox + 7, oy + 1, [255, 244, 200]); break;
    case 'shield_iron':  R(3, 2, 10, 8, C.iron); for (let i = 0; i < 5; i++) R(3 + i, 10 + i, 10 - i * 2, 1, C.iron);
                         O(3, 2, 10, 8, C.ironD); R(3, 2, 10, 1, C.white);
                         cv.circle(ox + 8, oy + 7, 2, C.ironD); break;
    case 'arrow_iron':   for (let i = 0; i < 9; i++) cv.set(ox + 3 + i, oy + 12 - i, C.wood);
                         R(10, 1, 4, 4, C.iron); R(10, 1, 3, 1, C.white);
                         R(2, 11, 3, 3, [124, 158, 186]); break;
    /* IKI ELLI SILAHLAR: tek elliden AYIRT EDILEBILMELI. Fark uzunluk degil
     * (16 pikselde iki piksel uzunluk kimseye bir sey anlatmaz) - fark
     * KALINLIK ve capraz durus: iki elli silah kutuya sigmiyormus gibi. */
    case 'greatsword':   R(6, 7, 4, 2, C.gold);                            // balcak
                         R(7, 9, 2, 5, C.woodD); R(7, 13, 2, 1, C.gold);   // sap
                         R(6, 1, 4, 6, C.iron); R(6, 1, 1, 6, C.white);
                         R(7, 0, 2, 1, C.iron); break;
    case 'greataxe':     R(7, 2, 2, 12, C.woodD); R(7, 2, 1, 12, C.wood);  // uzun sap
                         R(2, 3, 5, 6, C.iron); R(9, 3, 5, 6, C.iron);     // cift agiz
                         R(2, 3, 5, 1, C.white); R(9, 3, 5, 1, C.white);
                         R(2, 8, 5, 1, C.ironD); R(9, 8, 5, 1, C.ironD); break;
    /* UC BALIK, UC SILUET. Nehir baligi (24) kucuk ve gri-mavi; sazan
     * ondan GENIS ve altin pullu; yilan baligi ise bir cizgi - uzun,
     * koyu, kivrik. Envanterde yan yana durunca ad okumadan ayrilmali. */
    case 'fish_carp':    cv.circle(ox + 7, oy + 8, 5, [196, 158, 74]);
                         cv.circle(ox + 6, oy + 7, 3, [226, 194, 106]);
                         R(11, 4, 4, 9, [166, 128, 56]);                    // kuyruk
                         R(4, 4, 3, 2, [166, 128, 56]);                     // sirt yuzgeci
                         cv.set(ox + 4, oy + 7, C.black); break;            // goz
    case 'fish_eel':     for (let i = 0; i < 12; i++) {
                           const y = 3 + i, x = 5 + Math.round(2.5 * Math.sin(i / 3));
                           cv.rect(ox + x, oy + y, 3, 1, [72, 96, 64]);
                           cv.set(ox + x, oy + y, [104, 132, 88]);
                         }
                         R(4, 2, 5, 2, [88, 114, 76]);                      // kafa
                         cv.set(ox + 5, oy + 3, [226, 214, 120]); break;    // goz
    case 'fish_grilled': R(2, 13, 12, 1, [120, 96, 62]);                    // sis
                         cv.circle(ox + 7, oy + 8, 4, [176, 128, 82]);
                         R(10, 5, 4, 7, [148, 104, 64]);
                         R(4, 6, 4, 1, [212, 172, 118]); cv.set(ox + 5, oy + 8, C.black);
                         R(6, 11, 5, 1, [96, 72, 48]); break;               // izgara izi
    case 'fish_soup':    R(3, 6, 10, 7, C.stoneD); R(2, 7, 1, 4, C.stoneD); R(13, 7, 1, 4, C.stoneD);
                         R(4, 7, 8, 2, [138, 172, 186]);                    // corba
                         R(6, 7, 2, 1, [188, 148, 96]); R(9, 8, 2, 1, [188, 148, 96]);
                         R(3, 5, 10, 1, [186, 190, 198]); break;
    case 'staff_birch':  R(7, 4, 2, 11, C.birch); R(7, 4, 1, 11, C.birchD);
                         R(7, 7, 2, 1, C.birchD); R(7, 11, 2, 1, C.birchD);
                         cv.circle(ox + 8, oy + 3, 3, [126, 214, 198]); cv.set(ox + 7, oy + 2, C.white); break;
    case 'boots':        R(4, 6, 3, 6, C.leather); R(9, 6, 3, 6, C.leather); R(3, 11, 5, 2, C.leatherD); R(8, 11, 5, 2, C.leatherD); break;
    case 'gloves':       R(4, 6, 4, 6, C.leather); R(9, 6, 4, 6, C.leather); R(4, 6, 4, 1, C.leatherD); R(9, 6, 4, 1, C.leatherD); break;
    case 'ring':         O(5, 5, 7, 7, C.gold); cv.set(ox + 8, oy + 4, [120, 200, 230]); break;
    case 'amulet':       for (let i = 0; i < 5; i++) { cv.set(ox + 4 + i, oy + 3 + i, C.gold); cv.set(ox + 12 - i, oy + 3 + i, C.gold); } cv.circle(ox + 8, oy + 10, 3, [180, 90, 200]); break;
    case 'coin':         cv.circle(ox + 8, oy + 8, 5, C.goldD); cv.circle(ox + 8, oy + 8, 4, C.gold); cv.set(ox + 6, oy + 6, C.white); break;
    case 'pouch':        cv.circle(ox + 8, oy + 10, 5, C.leather); R(5, 4, 6, 4, C.leatherD); R(4, 7, 8, 1, C.sandD); break;
    case 'key':          O(3, 5, 6, 6, C.gold); R(9, 7, 5, 2, C.gold); R(12, 9, 1, 2, C.gold); break;
    case 'scroll':       R(3, 4, 10, 8, C.linen); R(2, 3, 12, 2, C.sandD); R(2, 11, 12, 2, C.sandD); R(5, 7, 6, 1, C.dirtD); break;
    case 'book':         R(3, 3, 10, 10, [140, 62, 62]); R(6, 3, 1, 10, [96, 40, 40]); R(12, 4, 1, 8, C.linen); break;
    case 'leather':      R(3, 4, 10, 8, C.leather); O(3, 4, 10, 8, C.leatherD); R(5, 6, 3, 2, [138, 96, 60]); break;
    case 'cloth':        R(3, 4, 10, 8, C.linen); O(3, 4, 10, 8, C.linenD); for (let y = 5; y < 12; y += 3) R(3, y, 10, 1, C.linenD); break;
    case 'thread':       cv.circle(ox + 8, oy + 8, 5, C.linen); for (let y = 4; y < 13; y += 2) R(4, y, 8, 1, C.linenD); break;
    case 'wool':         cv.circle(ox + 6, oy + 9, 4, C.white); cv.circle(ox + 10, oy + 8, 4, C.white); cv.circle(ox + 8, oy + 6, 3, [222, 222, 216]); break;
    case 'flower':       R(7, 8, 1, 6, C.leaf); R(8, 10, 3, 1, C.leaf); cv.circle(ox + 7, oy + 6, 3, C.flowerP); cv.set(ox + 7, oy + 6, C.gold); break;
    case 'honey':        R(4, 4, 8, 9, [226, 168, 56]); O(4, 4, 8, 9, [166, 116, 32]); R(4, 6, 8, 2, C.linen); break;
    case 'milk':         R(5, 3, 6, 10, C.white); O(5, 3, 6, 10, C.stoneD); R(6, 2, 4, 2, C.stoneL); break;
    case 'cheese':       for (let i = 0; i < 6; i++) R(3 + i, 5 + i, 11 - i, 1, C.wheat); R(3, 11, 11, 2, [186, 150, 62]); cv.set(ox + 7, oy + 8, [166, 130, 50]); break;
    case 'torch':        R(7, 6, 2, 9, C.woodD); R(6, 5, 4, 2, [96, 62, 38]);
                         R(6, 2, 4, 3, [238, 158, 62]); R(7, 1, 2, 2, [252, 214, 118]); break;
    /* Kova: daralan ahsap govde + demir cember + sap. Icindeki su gorunsun
     * ki "su tasima" oldugu bir bakista anlasilsin. */
    case 'bucket':       /* Govde HAFIF daralir (uste yakin genis). Sert daralma
                          * huni gibi gorunuyordu ve alt cember govdeden tasiyordu -
                          * cemberin genisligi bulundugu satirin genisligiyle ayni
                          * olmali. */
                         for (let i = 0; i < 8; i++) { const d = (i / 4) | 0; R(3 + d, 6 + i, 10 - d * 2, 1, C.wood); }
                         R(4, 7, 8, 2, [72, 128, 176]);                        // icindeki su
                         R(3, 6, 10, 1, [150, 150, 158]);                      // ust cember
                         R(4, 13, 8, 1, [150, 150, 158]);                      // alt cember
                         R(3, 3, 1, 3, [150, 150, 158]); R(12, 3, 1, 3, [150, 150, 158]);
                         R(4, 2, 8, 1, [150, 150, 158]); break;                // sap
    default:             R(3, 3, 10, 10, [255, 0, 255]); break;
  }
}

function genItems() {
  const rows = Math.ceil(ITEM_ICONS.length / ITEM_COLS);
  const cv = new Canvas(ITEM_COLS * 16, rows * 16);
  ITEM_ICONS.forEach((n, i) => drawItemIcon(cv, (i % ITEM_COLS) * 16, ((i / ITEM_COLS) | 0) * 16, n));
  save('assets/sprites/items/items.png', cv);
  saveText('assets/sprites/items/_LAYOUT.txt',
    `CROCUS PLAINS - ITEM IKON DUZENI\n================================\n` +
    `Dosya: items.png   Hucre: 16x16   Sutun: ${ITEM_COLS}\n\n` +
    ITEM_ICONS.map((n, i) => `  ${String(i).padStart(3)} : ${n}`).join('\n') +
    `\n\nIndeks, data/items.json icindeki "icon" alanidir.\n`);
}

/* ==========================================================================
 * 4b) ISTASYONLAR / KASABA OBJELERI -> assets/sprites/resources/*.png
 *     Her istasyon AYRI PNG. Ayak noktasi: PNG'nin ALT-ORTA noktasi.
 * ========================================================================== */
/**
 * === STATION_SPRITE_TABLE ===
 * Her istasyon AYRI PNG, boyutu serbest. Node'lardaki kural burada da gecerli:
 * olcu PNG'den okunur, dosya adi data/stations.json icindeki "sprite" ile eslesir.
 */
const STATION_ART = [
  { file: 'workbench', w: 32, h: 32 },
  { file: 'forge',     w: 32, h: 32 },
  { file: 'campfire',  w: 32, h: 32 },
  { file: 'loom',      w: 32, h: 32 },
  { file: 'anvil',     w: 32, h: 32 },
  { file: 'cauldron',  w: 32, h: 32 },
  { file: 'well',      w: 32, h: 32 },
  { file: 'signpost',  w: 32, h: 32 },
  { file: 'coach_station', w: 32, h: 40 },   // at arabasi duragi - tek tip
  { file: 'torch_post',    w: 16, h: 40 },   // BLOK E: arazi yolu kenari - aralikli, LOS isik
  // BLOK E2 - oyuncunun arazisine kurdugu yapilar
  { file: 'fence_wood',     w: 16, h: 20 },
  { file: 'gate_wood',      w: 16, h: 22 },
  { file: 'gate_wood_open', w: 16, h: 22 },
  { file: 'chest_wood',     w: 16, h: 18 },
  // BLOK E3 - pazar standi. Dort yon AYRI PNG; yonu haritadan secilir.
  { file: 'stall_down',  w: 32, h: 34 },
  { file: 'stall_up',    w: 32, h: 34 },
  { file: 'stall_left',  w: 32, h: 34 },
  { file: 'stall_right', w: 32, h: 34 },
  // BLOK E4 - kiralik bina tabelasi
  { file: 'rent_sign',   w: 16, h: 30 },
  /* BLOK S3 - yildirimin dustugu yerde kalan ates. Istasyon degil, gecici
   * bir dunya objesi; ayni "tek parca PNG" kuralini kullandigi icin burada
   * duruyor. Iki kare: cizim aralarinda gecis yaparak titrer. */
  { file: 'wildfire_a',  w: 32, h: 32 },
  { file: 'wildfire_b',  w: 32, h: 32 },
];
// === /STATION_SPRITE_TABLE ===

function drawStation(cv, ox, oy, name) {
  const R = (x, y, w, h, c) => cv.rect(ox + x, oy + y, w, h, c);
  switch (name) {
    case 'workbench':
      R(4, 14, 24, 5, C.woodL); R(4, 14, 24, 1, [180, 140, 96]);
      R(6, 19, 3, 12, C.woodD); R(23, 19, 3, 12, C.woodD);
      R(9, 10, 6, 2, C.iron); R(18, 9, 2, 5, C.stoneL); R(17, 8, 4, 2, C.woodD);
      break;
    case 'forge':
      R(4, 12, 24, 19, C.stoneD); R(4, 12, 24, 2, C.stone);
      R(9, 18, 14, 10, [40, 30, 26]);
      R(11, 22, 10, 6, [214, 108, 40]); R(13, 24, 6, 4, [246, 196, 86]);
      R(12, 4, 4, 8, C.stoneD); R(11, 2, 6, 3, C.stone);
      break;
    case 'campfire':
      cv.circle(ox + 16, oy + 26, 9, C.stoneD); cv.circle(ox + 16, oy + 26, 7, [58, 48, 44]);
      R(9, 22, 14, 3, C.woodD); R(12, 19, 8, 3, C.wood);
      R(13, 12, 6, 8, [214, 108, 40]); R(14, 8, 4, 6, [246, 196, 86]); R(15, 6, 2, 3, [252, 236, 170]);
      break;
    /* YABAN ATESI (BLOK S3): yildirimin dustugu yerde kalir. Kamp atesinden
     * farki tas cemberinin OLMAMASI - bu kurulmus bir ocak degil, yanan bir
     * agacin kalintisi. Iki kare arasinda gecis yaparak titrer. */
    case 'wildfire_a':
    case 'wildfire_b': {
      const kaydir = name.endsWith('_b') ? 1 : 0;
      R(10, 27, 12, 3, [42, 34, 30]);                       // kul
      R(13, 24, 6, 4, [70, 44, 32]); R(11, 25, 3, 3, [58, 38, 28]);  // komurlesmis kutuk
      R(11, 16, 10, 9, [206, 92, 34]);                      // alevin govdesi
      R(12 + kaydir, 11, 8 - kaydir, 6, [238, 148, 48]);
      R(14, 7 + kaydir, 5, 5, [250, 202, 92]);
      R(15 + kaydir, 4, 2, 4, [254, 240, 186]);             // en sicak uc
      R(8 - kaydir, 19, 3, 4, [230, 128, 44]);              // yandan sicrayan diller
      R(21 + kaydir, 18, 3, 5, [230, 128, 44]);
      break;
    }
    case 'loom':
      R(5, 6, 3, 25, C.woodD); R(24, 6, 3, 25, C.woodD);
      R(5, 6, 22, 3, C.wood); R(5, 27, 22, 3, C.wood);
      for (let x = 9; x < 24; x += 3) R(x, 9, 1, 18, C.linen);
      R(7, 15, 18, 3, C.linenD); R(7, 15, 18, 1, C.linen);
      break;
    case 'anvil':
      R(10, 22, 12, 9, C.stoneD);
      R(6, 14, 20, 6, C.ironD); R(6, 14, 20, 2, C.iron);
      R(2, 15, 5, 4, C.ironD); R(25, 15, 5, 4, C.ironD);
      break;
    case 'cauldron':
      R(6, 14, 20, 14, [58, 52, 58]); cv.circle(ox + 16, oy + 27, 10, [58, 52, 58]);
      R(8, 14, 16, 3, [92, 168, 110]); R(4, 12, 24, 2, [40, 36, 42]);
      R(10, 28, 3, 3, C.stoneD); R(19, 28, 3, 3, C.stoneD);
      break;
    case 'well':
      cv.circle(ox + 16, oy + 24, 10, C.stone); cv.circle(ox + 16, oy + 24, 7, C.stoneD);
      cv.circle(ox + 16, oy + 24, 5, C.waterD);
      R(7, 4, 3, 16, C.woodD); R(22, 4, 3, 16, C.woodD);
      R(5, 2, 22, 4, [158, 66, 58]); R(15, 6, 2, 6, C.wood);
      break;
    case 'signpost':
      R(15, 12, 3, 19, C.woodD);
      R(5, 8, 22, 8, C.wood); cv.outline(ox + 5, oy + 8, 22, 8, C.woodD);
      R(8, 11, 12, 1, C.linenD); R(8, 13, 8, 1, C.linenD);
      break;
    case 'coach_station': {
      // Ustu acik ahsap peron + tabela direği. Tek tip: sehir ici ve disi ayni.
      const B = (n) => cv.h - n;                       // alttan yukari
      cv.rect(ox + 4, B(10), 24, 8, C.woodD);          // peron govdesi
      cv.rect(ox + 4, B(10), 24, 2, C.woodL);          // peron ust kenari
      cv.rect(ox + 6, B(2), 3, 8, C.woodD);            // ayaklar
      cv.rect(ox + 23, B(2), 3, 8, C.woodD);
      cv.rect(ox + 15, B(26), 3, 16, C.wood);          // direk
      cv.rect(ox + 7, B(34), 18, 8, C.wood);           // tabela
      cv.outline(ox + 7, B(34), 18, 8, C.woodD);
      cv.rect(ox + 10, B(31), 12, 1, C.linenD);        // yazi izi
      cv.rect(ox + 10, B(29), 8, 1, C.linenD);
      cv.rect(ox + 12, B(12), 8, 2, C.iron);           // tekerlek izi / demir bant
      break;
    }
    case 'torch_post': {
      /* BLOK E: "Yol kenarlarinda mesale direkleri (LOS, ARALIKLI isik)."
       * Ince direk: dar yuruyus yolunu tikamasin diye carpisma kutusu da dar
       * (data/stations.json -> collision). Isik yaricapi kucuk - arazi bolgesi
       * aydinlik degil LOS olmali (BLOK H: sehir bol isik, arazi arasi los). */
      const B = (n) => cv.h - n;
      cv.rect(ox + 5, B(3), 6, 3, C.stoneD);            // taban tasi
      cv.rect(ox + 7, B(30), 2, 27, C.woodD);           // direk
      cv.rect(ox + 7, B(30), 1, 27, C.wood);            // isik alan yuz
      cv.rect(ox + 5, B(36), 6, 6, [58, 48, 44]);       // sepet
      cv.outline(ox + 5, B(36), 6, 6, C.ironD);
      cv.rect(ox + 6, B(38), 4, 3, [214, 108, 40]);     // alev
      cv.rect(ox + 7, B(40), 2, 3, [246, 196, 86]);
      break;
    }
    case 'fence_wood': {
      /* BLOK E2: "Oyuncu kendi citini/kapisini/kilidini kurar."
       * Cit KATIDIR - arazinin sinirini fiziksel olarak kapatir. */
      const B = (n) => cv.h - n;
      cv.rect(ox + 1, B(16), 3, 15, C.woodD);          // sol direk
      cv.rect(ox + 12, B(16), 3, 15, C.woodD);         // sag direk
      cv.rect(ox + 1, B(16), 1, 15, C.wood);
      cv.rect(ox + 12, B(16), 1, 15, C.wood);
      cv.rect(ox, B(14), 16, 2, C.wood);               // ust ray
      cv.rect(ox, B(9), 16, 2, C.wood);                // alt ray
      cv.rect(ox, B(14), 16, 1, C.woodL);
      break;
    }
    case 'gate_wood': {
      // KAPALI kapi: citle ayni yukseklik + capraz payanda + kilit dili
      const B = (n) => cv.h - n;
      cv.rect(ox + 1, B(17), 3, 16, C.woodD);
      cv.rect(ox + 12, B(17), 3, 16, C.woodD);
      cv.rect(ox + 4, B(15), 8, 2, C.wood);
      cv.rect(ox + 4, B(10), 8, 2, C.wood);
      for (let i = 0; i < 6; i++) cv.rect(ox + 5 + i, B(15 - i), 1, 2, C.woodL);   // payanda
      cv.rect(ox + 11, B(13), 3, 2, C.iron);           // kilit
      cv.rect(ox + 12, B(12), 1, 1, C.ironD);
      break;
    }
    case 'gate_wood_open': {
      // ACIK kapi: kanat yana yatmis, gecis serbest (carpisma kutusu yok)
      const B = (n) => cv.h - n;
      cv.rect(ox + 1, B(17), 3, 16, C.woodD);          // menteseli direk
      cv.rect(ox + 12, B(17), 3, 16, C.woodD);         // karsi direk
      cv.rect(ox + 3, B(16), 2, 13, C.wood);           // kanat yana dayanmis
      cv.rect(ox + 5, B(15), 2, 11, C.woodL);
      cv.rect(ox + 11, B(13), 3, 2, C.ironD);          // bos kilit yuvasi
      break;
    }
    case 'chest_wood': {
      /* Sandik. BLOK E: "Kilit acikssa -> iceri girilir ve YAGMALANABILIR."
       * Yagmalanacak sey budur; sandigin kendi kilidi yoktur, arazinin kapisi
       * korur. Acik birakirsan icindekini kaybedersin. */
      const B = (n) => cv.h - n;
      cv.rect(ox + 1, B(11), 14, 10, C.woodD);         // govde
      cv.rect(ox + 1, B(11), 14, 1, C.wood);
      cv.rect(ox + 1, B(16), 14, 5, C.wood);           // kapak
      cv.outline(ox + 1, B(16), 14, 5, C.woodD);
      cv.rect(ox + 1, B(12), 14, 1, C.ironD);          // demir bant
      cv.rect(ox + 7, B(13), 2, 3, C.iron);            // kilit dili
      break;
    }
    case 'stall_down': case 'stall_up': case 'stall_left': case 'stall_right': {
      /* PAZAR STANDI (BLOK E3)
       * "Standlar HAZIR ve BOS olarak dunyada durmali."
       * Dort yon AYRI PNG: tezgahin onu hangi tarafa bakiyorsa musteri oradan
       * gelir. Yonu Tiled'daki "facing" ozelligi secer - kod degismez. */
      const yon = name.slice(6);                        // down | up | left | right
      const bez = [186, 74, 66], bezB = [232, 226, 214];
      const B = (n) => cv.h - n;

      // Direkler
      cv.rect(ox + 2, B(24), 2, 22, C.woodD);
      cv.rect(ox + 28, B(24), 2, 22, C.woodD);

      // Tente - serit serit
      for (let i = 0; i < 28; i += 4) {
        cv.rect(ox + 2 + i, B(30), 4, 6, (i / 4) % 2 === 0 ? bez : bezB);
      }
      cv.rect(ox + 1, B(31), 30, 2, [140, 52, 48]);

      // Tezgah - onu hangi tarafa bakiyorsa o kenarda
      if (yon === 'down') {
        cv.rect(ox + 2, B(14), 28, 6, C.wood);
        cv.rect(ox + 2, B(14), 28, 1, C.woodL);
        cv.rect(ox + 4, B(8), 24, 6, C.woodD);
      } else if (yon === 'up') {
        cv.rect(ox + 2, B(22), 28, 6, C.wood);
        cv.rect(ox + 2, B(22), 28, 1, C.woodL);
        cv.rect(ox + 4, B(10), 24, 8, C.woodD);
      } else if (yon === 'left') {
        cv.rect(ox + 2, B(20), 10, 14, C.wood);
        cv.rect(ox + 2, B(20), 10, 1, C.woodL);
        cv.rect(ox + 13, B(16), 17, 8, C.woodD);
      } else {
        cv.rect(ox + 20, B(20), 10, 14, C.wood);
        cv.rect(ox + 20, B(20), 10, 1, C.woodL);
        cv.rect(ox + 2, B(16), 17, 8, C.woodD);
      }

      // Tezgahtaki mallar - stant bos da olsa "burada alisveris olur" desin
      cv.rect(ox + 7, B(17), 4, 3, [196, 148, 74]);
      cv.rect(ox + 13, B(18), 5, 4, [120, 158, 92]);
      cv.rect(ox + 20, B(17), 4, 3, [176, 96, 88]);
      break;
    }
    case 'rent_sign': {
      /* KIRALIK TABELASI (BLOK E4)
       * Binanin kapisinin yaninda durur. Kiralama buradan yapilir; kapi
       * herkese acik kalir cunku kiralik bina bir DUKKANDIR. */
      const B = (n) => cv.h - n;
      cv.rect(ox + 7, B(20), 2, 19, C.woodD);          // direk
      cv.rect(ox + 5, B(2), 6, 2, C.stoneD);           // taban
      cv.rect(ox + 1, B(28), 14, 9, C.wood);           // levha
      cv.outline(ox + 1, B(28), 14, 9, C.woodD);
      cv.rect(ox + 3, B(25), 10, 1, C.linenD);         // yazi izi
      cv.rect(ox + 3, B(23), 7, 1, C.linenD);
      cv.rect(ox + 10, B(22), 4, 3, [186, 74, 66]);    // muhur
      break;
    }
    default: R(8, 8, 16, 16, [255, 0, 255]); break;
  }
}

function genStations() {
  for (const a of STATION_ART) {
    const cv = new Canvas(a.w, a.h);
    drawStation(cv, 0, 0, a.file);
    save(`assets/sprites/resources/${a.file}.png`, cv);
    saveMask(`assets/sprites/resources/${a.file}.png`, cv);
  }
  saveText('assets/sprites/resources/_LAYOUT_STATIONS.txt',
    `CROCUS PLAINS - ISTASYON SPRITE'LARI\n====================================\n\n` +
    `ATLAS YOK. Her istasyon KENDI PNG dosyasidir; boyutu serbesttir.\n` +
    `Anchor: PNG'nin ALT-ORTA noktasi.\n\n` +
    STATION_ART.map((a) => `  ${a.file.padEnd(14)} ${a.w}x${a.h}`).join('\n') +
    `\n\nDosya adlari data/stations.json icindeki "sprite" alani ile eslesir.\n` + MASKE_NOTU);
}

/* ==========================================================================
 * 5) MOBLAR -> assets/sprites/mobs/*.png  (karakterle ayni 4x4 izgara)
 * ========================================================================== */
function genMob(name, cell, draw) {
  const cv = new Canvas(FRAMES * cell, DIRS.length * cell);
  DIRS.forEach((dir, r) => { for (let f = 0; f < FRAMES; f++) draw(cv, f * cell, r * cell, dir, f, cell); });
  save(`assets/sprites/mobs/${name}.png`, cv);
  genMobDead(name, cell, draw);
}

/**
 * OLU HALI - ayri bir PNG, tek kare.
 *
 * Neden sayfaya bes+inci satir eklemedik: hucre olcusu PNG'nin kendisinden
 * okunuyor (yukseklik / 4). Satir eklemek butun mob'larin hucre olcusunu
 * bozardi. Yikik yapilarda da ayni yol secilmisti (spriteRuined).
 *
 * Cizim, canlinin "asagi bakan" ilk karesinden turetilir: yatirilir ve
 * soldurulur. Boylece her yeni mob icin ayrica olu cizmek gerekmez -
 * sanatci sonra elle degistirmek isterse dosya zaten yerinde durur.
 */
function genMobDead(name, cell, draw) {
  const kaynak = new Canvas(cell, cell);
  draw(kaynak, 0, 0, 'down', 0, cell);

  const cv = new Canvas(cell, cell);
  for (let y = 0; y < cell; y++) {
    for (let x = 0; x < cell; x++) {
      const p = kaynak.get(x, y);
      if (p[3] === 0) continue;
      /* 90 derece yatir (yanina devrilmis) ve alt yariya indir: les
       * ayaktaki halinden ALCAK olmali, yoksa "duruyor" gibi gorunur. */
      const nx = Math.min(cell - 1, y);
      const ny = Math.min(cell - 1, cell - 1 - Math.round((cell - 1 - x) * 0.45));
      // Solgunlastir: cani cekilmis
      cv.set(nx, ny, [Math.round(p[0] * 0.62), Math.round(p[1] * 0.60), Math.round(p[2] * 0.62), p[3]]);
    }
  }
  save(`assets/sprites/mobs/${name}_dead.png`, cv);
}

/* ==========================================================================
 * 5b) ULASIM HAT RESIMLERI -> assets/sprites/ui/line_*.png
 *     Dunyada DEGIL, menude gorunur. Istasyonlarin kendisi tek tip;
 *     oyuncu hangi hatti sectiyse menude o hattin resmi cikar.
 * ========================================================================== */
function genTravelLineArt() {
  const W = 64, H = 40;

  // Sehir ici: tek atli hafif araba
  const cart = new Canvas(W, H);
  cart.rect(0, H - 4, W, 4, C.grassD);                       // zemin
  cart.rect(6, 20, 20, 11, C.woodD);                         // sandik
  cart.rect(6, 20, 20, 2, C.woodL);
  cart.circle(11, 33, 4, [48, 40, 34]); cart.circle(11, 33, 2, C.woodL);
  cart.circle(22, 33, 4, [48, 40, 34]); cart.circle(22, 33, 2, C.woodL);
  cart.rect(26, 24, 8, 2, C.woodD);                          // ok
  cart.rect(34, 18, 14, 10, [126, 94, 70]);                  // at govdesi
  cart.rect(46, 14, 7, 7, [126, 94, 70]);                    // at kafasi
  cart.rect(52, 18, 2, 2, [60, 46, 36]);
  cart.rect(36, 28, 3, 6, [86, 64, 48]); cart.rect(44, 28, 3, 6, [86, 64, 48]);
  cart.rect(40, 12, 3, 7, [70, 54, 42]);                     // yele

  // Sehir disi: ustu kapali karavan, iki at
  const car = new Canvas(W, H);
  car.rect(0, H - 4, W, 4, C.grassD);
  car.rect(3, 19, 26, 12, C.woodD);                          // govde
  for (let x = 3; x < 29; x += 4) car.rect(x, 12, 3, 8, C.linen);   // bez tente
  car.rect(3, 11, 26, 2, C.linenD);
  car.circle(9, 33, 4, [48, 40, 34]); car.circle(9, 33, 2, C.woodL);
  car.circle(24, 33, 4, [48, 40, 34]); car.circle(24, 33, 2, C.woodL);
  car.rect(29, 24, 6, 2, C.woodD);
  car.rect(34, 20, 12, 9, [96, 74, 56]);                     // arka at
  car.rect(38, 17, 12, 9, [126, 94, 70]);                    // on at
  car.rect(49, 13, 7, 7, [126, 94, 70]);
  car.rect(55, 17, 2, 2, [60, 46, 36]);
  car.rect(36, 29, 3, 5, [70, 54, 42]); car.rect(45, 29, 3, 5, [86, 64, 48]);

  save('assets/sprites/ui/line_cart.png', cart);
  save('assets/sprites/ui/line_caravan.png', car);
}

function genMobs() {
  genMob('slime', 16, (cv, ox, oy, dir, f) => {
    const squash = f === 1 || f === 3 ? 1 : 0;
    cv.circle(ox + 8, oy + 11 + squash, 6 - squash, [96, 176, 120]);
    cv.circle(ox + 8, oy + 10 + squash, 5 - squash, [126, 206, 148]);
    cv.rect(ox + 2, oy + 13, 12, 2, [96, 176, 120]);
    if (dir !== 'up') { cv.set(ox + 6, oy + 9 + squash, C.outline); cv.set(ox + 10, oy + 9 + squash, C.outline); }
  });
  genMob('boar', 32, (cv, ox, oy, dir, f) => {
    const bob = f === 1 || f === 3 ? 1 : 0;
    cv.rect(ox + 8, oy + 14 - bob, 16, 9, [110, 82, 62]);
    cv.rect(ox + 8, oy + 14 - bob, 16, 2, [138, 106, 80]);
    cv.rect(ox + 20, oy + 12 - bob, 7, 7, [126, 94, 70]);      // kafa
    cv.rect(ox + 26, oy + 16 - bob, 2, 2, [60, 46, 36]);       // burun
    cv.rect(ox + 25, oy + 15 - bob, 2, 1, C.linen);            // disi
    cv.rect(ox + 10, oy + 22 - bob, 3, 5, [86, 64, 48]);
    cv.rect(ox + 18, oy + 22 - bob, 3, 5, [86, 64, 48]);
    if (dir !== 'up') cv.set(ox + 23, oy + 14 - bob, C.outline);
  });
  /* EVCIL DOMUZ - yaban domuzunun yarisi kadar. Silueti bilerek FARKLI:
   * pembe, disi yok, burnu one dogru cikik. Oyuncu uzaktan bakinca "bu
   * digeri degil" diyebilmeli, yoksa kasabanin kirinda hangisine
   * saldirdigini bilemez. */
  genMob('pig', 16, (cv, ox, oy, dir, f) => {
    const bob = f === 1 || f === 3 ? 1 : 0;
    cv.rect(ox + 3, oy + 7 - bob, 9, 5, C.pig);                 // govde
    cv.rect(ox + 3, oy + 7 - bob, 9, 1, C.pigL);                // sirt isigi
    cv.rect(ox + 10, oy + 6 - bob, 4, 4, C.pigL);               // kafa
    cv.rect(ox + 13, oy + 8 - bob, 1, 2, C.pigD);               // burun
    cv.rect(ox + 10, oy + 5 - bob, 1, 1, C.pigD);               // kulak
    cv.rect(ox + 2, oy + 8 - bob, 1, 2, C.pigL);                // kuyruk
    cv.rect(ox + 4, oy + 12 - bob, 2, 3, C.pigD);               // bacaklar
    cv.rect(ox + 9, oy + 12 - bob, 2, 3, C.pigD);
    if (dir !== 'up') cv.set(ox + 12, oy + 7 - bob, C.outline);  // goz
  });
  /* KOYUN - kabarik yun kutlesi, disari cikik kafa, gorunen bacaklar.
   *
   * Ilk deneme duz bir daireydi: kafa ve bacaklar yunun ALTINDA kaliyordu,
   * uzaktan bakinca beyaz bir yumaktan ibaretti. Silueti okunakli yapan sey
   * yunun yuvarlakligi degil, ondan TASAN parcalar. Kafa da bilerek acik
   * ten renginde - koyu gri, gece ve golgede zeminle birlesiyordu. */
  genMob('sheep', 16, (cv, ox, oy, dir, f) => {
    const bob = f === 1 || f === 3 ? 1 : 0;
    cv.rect(ox + 3, oy + 12 - bob, 2, 3, [126, 112, 104]);      // bacaklar (yunun altinda)
    cv.rect(ox + 8, oy + 12 - bob, 2, 3, [126, 112, 104]);
    cv.circle(ox + 6, oy + 8 - bob, 5, C.woolWhiteD);           // yun kutlesi
    cv.circle(ox + 6, oy + 7 - bob, 4, C.woolWhite);
    cv.circle(ox + 9, oy + 9 - bob, 3, C.woolWhiteD);           // sagrisi - daire olmasin
    cv.rect(ox + 11, oy + 6 - bob, 4, 4, [158, 142, 132]);      // kafa
    cv.rect(ox + 14, oy + 8 - bob, 1, 2, [120, 104, 96]);       // burun
    cv.rect(ox + 11, oy + 5 - bob, 1, 1, [120, 104, 96]);       // kulak
    if (dir !== 'up') cv.set(ox + 13, oy + 7 - bob, C.outline); // goz
  });
  genMob('crow', 16, (cv, ox, oy, dir, f) => {
    const flap = f === 1 || f === 3 ? 2 : 0;
    cv.circle(ox + 8, oy + 9, 4, C.hairBlack);
    cv.rect(ox + 3, oy + 7 - flap, 4, 2, C.hairBlackD);
    cv.rect(ox + 9, oy + 7 - flap, 4, 2, C.hairBlackD);
    cv.rect(ox + 11, oy + 8, 2, 1, [212, 156, 62]);
    cv.set(ox + 9, oy + 7, C.white);
  });
  /* BLOK F - menzilli canli: dikenli, kok salmis bir bitki. Az yuruyor,
   * uzaktan diken atiyor; silueti bu yuzden dik ve dar. */
  genMob('spitter', 16, (cv, ox, oy, dir, f) => {
    const sway = f === 1 ? 1 : f === 3 ? -1 : 0;
    cv.rect(ox + 6, oy + 10, 4, 5, [78, 106, 62]);              // govde
    cv.rect(ox + 5, oy + 14, 6, 2, [58, 84, 48]);               // kok
    cv.circle(ox + 8 + sway, oy + 8, 4, [128, 158, 78]);        // kafa/kese
    cv.circle(ox + 8 + sway, oy + 7, 2, [176, 198, 104]);
    cv.set(ox + 6 + sway, oy + 9, [58, 84, 48]);                // diken uclari
    cv.set(ox + 10 + sway, oy + 9, [58, 84, 48]);
    if (dir !== 'up') { cv.set(ox + 7 + sway, oy + 7, C.outline); cv.set(ox + 9 + sway, oy + 7, C.outline); }
  });

  /* BLOK F - gece yaratigi: sadece karanlikta cikar, o yuzden kendisi de
   * neredeyse karanlik. Tek okunakli detay yanan gozleri. */
  genMob('nightshade', 16, (cv, ox, oy, dir, f) => {
    const drift = f === 1 || f === 3 ? 1 : 0;
    cv.circle(ox + 8, oy + 9 - drift, 5, [38, 34, 58]);         // pelerin govde
    cv.circle(ox + 8, oy + 8 - drift, 4, [56, 48, 82]);
    cv.rect(ox + 4, oy + 11 - drift, 8, 4, [30, 28, 46]);       // etek - yere degmez
    cv.rect(ox + 5, oy + 15, 6, 1, [22, 20, 34]);               // golge kuyrugu
    if (dir !== 'up') {
      cv.set(ox + 6, oy + 8 - drift, [226, 138, 92]);           // gozler
      cv.set(ox + 10, oy + 8 - drift, [226, 138, 92]);
    }
  });

  saveText('assets/sprites/mobs/_LAYOUT.txt',
    `CROCUS PLAINS - MOB SPRITE DUZENI\n=================================\n` +
    `Karakterlerle AYNI izgara: 4 sutun (frame) x 4 satir (yon).\n` +
    `Satir: 0=asagi 1=sol 2=sag 3=yukari\n\n` +
    `slime.png      : hucre 16x16\nboar.png       : hucre 32x32\ncrow.png       : hucre 16x16\n` +
    `pig.png        : hucre 16x16  (Meadowbrook'un evcil domuzu)\n` +
    `sheep.png      : hucre 16x16  (yunun tek kaynagi)\n` +
    `spitter.png    : hucre 16x16  (menzilli - BLOK F)\n` +
    `nightshade.png : hucre 16x16  (SADECE GECE - BLOK F)\n\n` +
    `Hucre boyutu PNG'nin kendisinden okunur: genislik/4 x yukseklik/4.\n`);
}

/* ==========================================================================
 * 6) UI -> assets/sprites/ui/ui.png
 *    Tek atlas: 9-slice panel, slot, secili slot, bar parcalari, ikonlar.
 * ========================================================================== */
function genUI() {
  const cv = new Canvas(128, 96);
  // (0,0) 48x48 -> 9-slice panel, kose 8px
  cv.rect(0, 0, 48, 48, C.uiBg);
  cv.outline(0, 0, 48, 48, C.uiBorder);
  cv.outline(1, 1, 46, 46, [92, 78, 60]);
  cv.rect(2, 2, 44, 3, C.uiBgL);
  // (48,0) 16x16 -> envanter slotu
  cv.rect(48, 0, 16, 16, [58, 50, 64]); cv.outline(48, 0, 16, 16, [96, 84, 72]); cv.rect(49, 1, 14, 1, [78, 68, 86]);
  // (64,0) 16x16 -> secili slot
  cv.rect(64, 0, 16, 16, [76, 66, 86]); cv.outline(64, 0, 16, 16, C.gold); cv.rect(65, 1, 14, 1, [110, 96, 120]);
  // (80,0) 16x16 -> kilitli slot
  cv.rect(80, 0, 16, 16, [40, 34, 44]); cv.outline(80, 0, 16, 16, [64, 56, 68]);
  // (96,0) 16x16 -> hedef/vurgu cercevesi
  for (let i = 0; i < 5; i++) {
    cv.set(96 + i, 0, C.gold); cv.set(96, i, C.gold);
    cv.set(111 - i, 0, C.gold); cv.set(111, i, C.gold);
    cv.set(96 + i, 15, C.gold); cv.set(96, 15 - i, C.gold);
    cv.set(111 - i, 15, C.gold); cv.set(111, 15 - i, C.gold);
  }
  // (0,48) bar cerceve 64x8 ve dolgular 64x6
  cv.rect(0, 48, 64, 8, C.black); cv.outline(0, 48, 64, 8, [86, 76, 62]);
  cv.rect(0, 56, 64, 6, [186, 62, 62]);   // can
  cv.rect(0, 62, 64, 6, [86, 176, 86]);   // stamina
  cv.rect(0, 68, 64, 6, [76, 122, 200]);  // xp
  cv.rect(0, 74, 64, 6, [214, 178, 86]);  // gather progress
  // (64,48) 16x16 kucuk ikonlar
  const icons = [[64, 48, C.red], [80, 48, C.green], [96, 48, C.blue], [112, 48, C.gold]];
  icons.forEach(([x, y, c]) => { cv.circle(x + 8, y + 8, 5, c); cv.circle(x + 6, y + 6, 2, C.white); });
  // (64,64) buton 64x16
  cv.rect(64, 64, 64, 16, [78, 66, 52]); cv.outline(64, 64, 64, 16, C.uiBorder); cv.rect(65, 65, 62, 2, [104, 90, 70]);
  // (0,80) 16x16 imlec
  cv.stamp(0, 80, [
    'X...............', 'XX..............', 'XWX.............', 'XWWX............',
    'XWWWX...........', 'XWWWWX..........', 'XWWWWWX.........', 'XWWWWWWX........',
    'XWWWWWWWX.......', 'XWWWWXXXX.......', 'XWWXWX..........', 'XWX.XWX.........',
    'XX..XWX.........', 'X....XWX........', '.....XWX........', '......XX........',
  ], { X: C.black, W: C.white });
  save('assets/sprites/ui/ui.png', cv);
  saveText('assets/sprites/ui/_LAYOUT.txt',
    `CROCUS PLAINS - UI ATLAS DUZENI\n===============================\nDosya: ui.png (128x96)\n\n` +
    `  (  0,  0) 48x48 : 9-slice panel (kose 8px)\n` +
    `  ( 48,  0) 16x16 : envanter slotu\n` +
    `  ( 64,  0) 16x16 : secili slot\n` +
    `  ( 80,  0) 16x16 : kilitli slot\n` +
    `  ( 96,  0) 16x16 : hedef vurgu cercevesi\n` +
    `  (  0, 48) 64x8  : bar cercevesi\n` +
    `  (  0, 56) 64x6  : can dolgusu\n` +
    `  (  0, 62) 64x6  : stamina dolgusu\n` +
    `  (  0, 68) 64x6  : xp dolgusu\n` +
    `  (  0, 74) 64x6  : toplama ilerleme dolgusu\n` +
    `  ( 64, 48) 16x16 : ikon A / B / C / D (x=64,80,96,112)\n` +
    `  ( 64, 64) 64x16 : buton\n` +
    `  (  0, 80) 16x16 : imlec\n\n` +
    `Koordinatlar client/js/ui/uiAtlas.js icinde tanimlidir.\n`);
}

/* ========================================================================== */
console.log('\nCROCUS PLAINS - placeholder varlik uretimi');
console.log(FORCE ? '(--force: var olan dosyalarin uzerine YAZILACAK)\n' : '(var olan dosyalar korunur; ustune yazmak icin --force)\n');
genTileset();
genCharacters();
genNodes();
genItems();
genStations();
genTravelLineArt();
genMobs();
genUI();
genWeatherIcons();
genMapIcons();
genCrops();
genRuins();
console.log(`\nBitti. ${written} dosya yazildi, ${skipped} dosya atlandi.`);
if (!FORCE && skipped) console.log('Ustune yazmak icin: npm run gen:assets:force');
