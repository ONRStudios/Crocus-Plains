/**
 * tools/gen-ikonlar.js
 * ---------------------------------------------------------------------------
 * ESYA IKONLARI -> assets/sprites/items/items.png  (gorsel yenileme 1. parca)
 *
 * Her ikon tools/ikonlar/esya-*.js icinde 16x16 harf izgarasi, renkleri
 * tools/ikonlar/palet.js. Hucre sirasi tools/item-icons.js (ITEM_ICONS):
 * data/items.json "icon" alani o siraya bakar - sira DEGISMEZ.
 *
 * Izgarasi henuz yazilmamis bir ikon icin ESKI atlastaki hucre aynen kalir
 * (esyaAtlasi().eksik listesi onlari sayar). Boylece ikonlar gruplar halinde
 * yenilenirken oyunda bos ikon gorunmez.
 *
 *   npm run gen:ikonlar              ne yazacagini soyler, var olani EZMEZ
 *   npm run gen:ikonlar -- --force   items.png'yi yeniden yazar
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePNG, decodePNG } from './png.js';
import { ITEM_ICONS } from './item-icons.js';
import { PALET } from './ikonlar/palet.js';
import { IKONLAR as GRUP1 } from './ikonlar/esya-1.js';
import { IKONLAR as GRUP2 } from './ikonlar/esya-2.js';
import { IKONLAR as GRUP3 } from './ikonlar/esya-3.js';
import { HAVA, HARITA, CIZGI, ROZET } from './ikonlar/hud.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HUCRE = 16, SUTUN = 8, ATLAS_W = 128, ATLAS_H = 208;
// GRUP3 sonda: greatsword:steel icin GRUP2'deki gecici sekli ezer
export const IZGARALAR = { ...GRUP1, ...GRUP2, ...GRUP3 };

const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Izgarayi (ox, oy)'ye basar. Palette olmayan harf = hata (sessizce bosluk birakmasin). */
function basIzgara(rgba, w, ox, oy, satirlar, ad) {
  satirlar.forEach((s, y) => [...s].forEach((ch, x) => {
    if (ch === '.') return;
    const renk = PALET[ch];
    if (!renk) throw new Error(`${ad}: palette olmayan harf '${ch}' (${x},${y})`);
    const o = ((oy + y) * w + ox + x) * 4;
    const [r, g, b] = rgb(renk);
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255;
  }));
}

/**
 * @param eskiRgba  eski items.png pikselleri (ayni olcu) - izgarasi olmayan hucre buradan
 * @returns { w, h, rgba, eksik: [ad] }
 */
export function esyaAtlasi(eskiRgba = null, izgaralar = IZGARALAR) {
  const rgba = new Uint8ClampedArray(ATLAS_W * ATLAS_H * 4);
  const eksik = [];
  ITEM_ICONS.forEach((ad, i) => {
    const ox = (i % SUTUN) * HUCRE, oy = Math.floor(i / SUTUN) * HUCRE;
    if (izgaralar[ad]) { basIzgara(rgba, ATLAS_W, ox, oy, izgaralar[ad], ad); return; }
    eksik.push(ad);
    if (!eskiRgba) return;
    for (let y = 0; y < HUCRE; y++) {
      const o = ((oy + y) * ATLAS_W + ox) * 4;
      rgba.set(eskiRgba.subarray(o, o + HUCRE * 4), o);
    }
  });
  return { w: ATLAS_W, h: ATLAS_H, rgba, eksik };
}

/**
 * Arayuz simge sayfalari (tools/ikonlar/hud.js): hucre siralari ya da
 * tek resim. @returns { 'assets/...png': { w, h, rgba } }
 */
export function arayuzSayfalari() {
  const siralar = (satirlar, hucre) => {
    const w = satirlar[0].length * hucre, h = satirlar.length * hucre, rgba = new Uint8ClampedArray(w * h * 4);
    satirlar.forEach((izgaralar, j) => izgaralar.forEach((g, i) => basIzgara(rgba, w, i * hucre, j * hucre, g, `satir ${j} hucre ${i}`)));
    return { w, h, rgba };
  };
  const sira = (izgaralar, hucre) => siralar([izgaralar], hucre);
  const tek = (g, ad) => {
    const w = g[0].length, h = g.length, rgba = new Uint8ClampedArray(w * h * 4);
    basIzgara(rgba, w, 0, 0, g, ad);
    return { w, h, rgba };
  };
  return {
    'assets/sprites/ui/weather.png': sira(HAVA, HUCRE),
    'assets/sprites/ui/map_icons.png': sira(Object.values(HARITA), HUCRE),
    'assets/sprites/ui/e_rozeti.png': siralar([ROZET.acik, ROZET.soluk], HUCRE),
    'assets/sprites/ui/line_cart.png': tek(CIZGI.line_cart, 'line_cart'),
    'assets/sprites/ui/line_caravan.png': tek(CIZGI.line_caravan, 'line_caravan'),
  };
}

/* --- CLI: sadece dogrudan calistirilinca --------------------------------- */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const FORCE = process.argv.includes('--force');
  const hedef = path.join(ROOT, 'assets/sprites/items/items.png');
  const eski = fs.existsSync(hedef) ? decodePNG(fs.readFileSync(hedef)) : null;
  const eskiRgba = eski ? (eski.data ?? eski.rgba ?? eski.pixels) : null;
  const atlas = esyaAtlasi(eskiRgba);
  console.log(`\nCROCUS PLAINS - esya ikonlari: ${ITEM_ICONS.length - atlas.eksik.length}/${ITEM_ICONS.length} yeni cizim`);
  if (atlas.eksik.length) console.log(`  eski cizimle kalan: ${atlas.eksik.join(', ')}`);
  if (eski && !FORCE) {
    console.log('  items.png zaten var - ustune yazmak icin: npm run gen:ikonlar -- --force');
  } else {
    fs.writeFileSync(hedef, encodePNG(atlas.w, atlas.h, atlas.rgba));
    console.log('  + yazildi: assets/sprites/items/items.png');
    // Duzen dosyasi: ikon eklemek isteyen dogru indeksi gorsun (tests/sprite-format 14)
    fs.writeFileSync(path.join(ROOT, 'assets/sprites/items/_LAYOUT.txt'),
      'CROCUS PLAINS - ITEM IKON DUZENI\n================================\n'
      + `Dosya: items.png   Hucre: ${HUCRE}x${HUCRE}   Sutun: ${SUTUN}\n`
      + 'Uretici: tools/gen-ikonlar.js (izgaralar tools/ikonlar/esya-*.js)\n\n'
      + ITEM_ICONS.map((n, i) => `  ${String(i).padStart(3)} : ${n}`).join('\n') + '\n');
    console.log('  + yazildi: assets/sprites/items/_LAYOUT.txt');
  }
  for (const [yol, s] of Object.entries(arayuzSayfalari())) {
    const abs = path.join(ROOT, yol);
    if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandi (zaten var): ${yol}`); continue; }
    fs.writeFileSync(abs, encodePNG(s.w, s.h, s.rgba));
    console.log(`  + yazildi: ${yol} (${s.w}x${s.h})`);
  }
}
