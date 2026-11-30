/**
 * tools/gen-giris.js
 * ---------------------------------------------------------------------------
 * GIRIS EKRANI MANZARASI -> assets/sprites/ui/giris/
 *
 * Gun batimi: karli mor daglar, dag arkasina inen gunes, parlayan gol,
 * ruzgarda sallanan safran cigdemleri (gorsel yenileme 1. parca, Task 2).
 *
 * Cizim BURADA yapilir, oyunda degil (kati kural 3: oyun PNG'den cizer).
 * Iki cesit cikti:
 *   - KATMANLAR (320x180): gok, daglar, gol, tarla. Hic kipirdamayan her sey.
 *   - PARCALAR (atlas + json): bulut, cigdem kareleri, ucan tac yapragi /
 *     safran teli / yaprak, kus kanatlari, gol parlamasi. Istemci bunlari
 *     drawImage ile yerlestirip kaydirir (client/js/ui/giris.js).
 * parcalar.json'daki "_cicekler" tarladaki cigdemlerin yeri: istemci her
 * birine sallanma karesi secer.
 *
 * Sanatci katmanlari Aseprite'ta degistirebilir; bu arac --force olmadan
 * var olan dosyanin ustune YAZMAZ.
 *
 *   npm run gen:giris            eksikleri yazar
 *   npm run gen:giris -- --force hepsini yeniden yazar
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Canvas } from './png.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const DIZIN = 'assets/sprites/ui/giris';
let yazilan = 0, atlanan = 0;

function kaydet(ad, icerik) {
  const abs = path.join(ROOT, DIZIN, ad);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { atlanan++; console.log(`  - atlandi (zaten var): ${DIZIN}/${ad}`); return; }
  fs.writeFileSync(abs, icerik);
  yazilan++;
  console.log(`  + yazildi: ${DIZIN}/${ad}`);
}

const W = 320, H = 180, UFUK = 104, GUNES = [236, 56];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** Taslaktaki (docs/superpowers/specs/2026-11-30-gorsel-taslak.html) ayni tohumlu rastgele */
function hash(a, b) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const disk = (cv, cx, cy, r, renk) => {
  const c = hex(renk);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + r) cv.set(cx + dx, cy + dy, c);
};
const dikdortgen = (cv, x, y, w, h, renk) => cv.rect(Math.round(x), Math.round(y), w, h, hex(renk));

/* --- KATMAN 1: gok + gunes (saydam piksel YOK) ---------------------------- */
function gok() {
  const cv = new Canvas(W, H);
  const bant = ['#2e2650', '#3a2d5e', '#4d356f', '#66407e', '#874c86', '#a95886',
    '#c96a84', '#e1837c', '#f0a074', '#f7bf78', '#fbd48a'];
  const bh = UFUK / bant.length;
  bant.forEach((r, i) => dikdortgen(cv, 0, Math.round(i * bh), W, Math.ceil(bh) + 1, r));
  dikdortgen(cv, 0, UFUK, W, H - UFUK, '#55477e');            // ufkun alti: gol/tarla ortsun diye dolu
  disk(cv, ...GUNES, 22, '#f9c77f'); disk(cv, ...GUNES, 17, '#fcd894');
  disk(cv, ...GUNES, 13, '#ffe9b0'); disk(cv, ...GUNES, 10, '#fff4d2');
  return cv;
}

/* --- KATMAN 2: uzak daglar (karli), orta tepeler, serviler ---------------- */
function daglar() {
  const cv = new Canvas(W, H);
  for (let x = 0; x < W; x++) {
    const y = Math.round(70 + 13 * Math.sin(x * 0.028) + 9 * Math.sin(x * 0.067 + 1.3) + 4 * Math.sin(x * 0.17 + 2)
      - (x > 60 && x < 130 ? 14 * Math.sin((x - 60) / 70 * Math.PI) : 0));
    dikdortgen(cv, x, y, 1, UFUK - y, '#6a4f8e');
    if (Math.sin(x * 0.028) > 0) dikdortgen(cv, x, y, 1, 3, '#7d62a3');      // gunese bakan yamac
    if (y < 68) {
      const kar = Math.min(4, 68 - y + 1);
      dikdortgen(cv, x, y, 1, kar, '#efe5f7'); dikdortgen(cv, x, y + kar, 1, 1, '#c9b8e0');
    }
  }
  for (let x = 0; x < W; x++) {
    const y = Math.round(94 + 5 * Math.sin(x * 0.045 + 2) + 3 * Math.sin(x * 0.12));
    dikdortgen(cv, x, y, 1, UFUK - y + 2, '#4b5c7e');
  }
  for (const [x, y] of [[18, 92], [26, 94], [150, 95], [158, 97], [290, 93]]) {
    for (let k = 0; k < 9; k++) {
      const e = Math.floor((k + 1) / 3);
      dikdortgen(cv, x - e, y - 9 + k, 1 + 2 * e, 1, '#2f3d5a');
    }
  }
  return cv;
}

/* --- KATMAN 3: gol bantlari + gunes yansimasi ------------------------------ */
function gol() {
  const cv = new Canvas(W, H);
  ['#b77b97', '#9a6a95', '#7e5c8e', '#665087', '#55477e'].forEach((r, i) => dikdortgen(cv, 0, UFUK + i * 5, W, 5, r));
  for (let y = UFUK + 1; y < UFUK + 20; y += 3) dikdortgen(cv, GUNES[0] - 7 + (y % 2), y, Math.round(14 - (y - UFUK) / 2), 1, '#e6a98f');
  return cv;
}

/* --- KATMAN 4: on tepe, cimen ---------------------------------------------- */
function tarla() {
  const cv = new Canvas(W, H);
  for (let x = 0; x < W; x++) {
    const y = Math.round(127 + 5 * Math.sin(x * 0.035) + 2 * Math.sin(x * 0.11 + 1));
    dikdortgen(cv, x, y, 1, 2, '#3f6b3a');
    dikdortgen(cv, x, y + 2, 1, H - y, '#5b8f48');
    const alt = y + 14 + Math.round(3 * Math.sin(x * 0.07));
    dikdortgen(cv, x, alt, 1, H - alt, '#4b7d3e');
  }
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(hash(i, 1) * W), y = 132 + Math.floor(hash(i, 2) * 48);
    dikdortgen(cv, x, y, 1, 2, hash(i, 3) > 0.5 ? '#6ea456' : '#47763a');
  }
  return cv;
}

/* --- PARCALAR -------------------------------------------------------------- */
/* Her parca harf izgarasi: '.' saydam. Cigdem kareleri ALT-ORTA hizali:
 * istemci (cx - floor(w/2), cy - h + 1) noktasina basar. */
const R = {
  b: '#d99bb0', B: '#f4c8cf',                                   // bulut golge / isik
  v: '#7b5fb5', V: '#a283d8', l: '#c2a8ee', o: '#f0782a', y: '#ffc94a', g: '#3f6b3a',
  t: '#b89be6', s: '#f0782a', Y: '#7fb066', G: '#5b8f48', k: '#3a2d5e',
  p: '#e8c2d6', P: '#fff4d2',
};
const cigdemKucuk = (s) => {
  const satir = (dolu) => { const r = ['.', '.', '.', '.', '.']; dolu.forEach(([i, c]) => { r[i] = c; }); return r.join(''); };
  return [
    satir([[1 + s, 'V'], [2 + s, 'o'], [3 + s, 'V']]),
    satir([[1 + s, 'V'], [2 + s, 'V'], [3 + s, 'V']]),
    satir([[2, 'g']]), satir([[2, 'g']]), satir([[2, 'g']]), satir([[2, 'g']]),
  ];
};
const cigdemBuyuk = (s) => {
  const bos = () => ['.', '.', '.', '.', '.', '.', '.'];
  const rows = Array.from({ length: 9 }, bos);
  const koy = (x, y, c) => { if (x >= 0 && x < 7) rows[y][x] = c; };
  for (let y = 1; y <= 4; y++) for (let x = 1; x <= 5; x++) koy(x + s, y, 'v');
  for (let y = 0; y <= 4; y++) for (let x = 2; x <= 4; x++) koy(x + s, y, 'V');
  koy(2 + s, 0, 'l'); koy(2 + s, 1, 'l');
  koy(3 + s, 1, 'y'); koy(3 + s, 2, 'o'); koy(3 + s, 3, 'o');
  for (let y = 5; y <= 8; y++) koy(3, y, 'g');
  return rows.map((r) => r.join(''));
};
const PARCALAR = {
  bulut_0: ['................BBBBBBBBBBBB......', '....BBBBBBBBBBBBBBBBBBBBBBBB......', '....BBBBBBBBBBBBBBBBBBBBBBBBBB....',
    'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB..', 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'],
  bulut_1: ['......BBBBBBBB......', '..BBBBBBBBBBBBBBBB..', 'BBBBBBBBBBBBBBBBBBBB', 'bbbbbbbbbbbbbbbbbbbb'],
  bulut_2: ['...BBBBBB...', 'BBBBBBBBBBBB', 'bbbbbbbbbbbb'],
  cigdem_k_0: cigdemKucuk(0), cigdem_k_1: cigdemKucuk(-1), cigdem_k_2: cigdemKucuk(1),
  cigdem_b_0: cigdemBuyuk(0), cigdem_b_1: cigdemBuyuk(-1), cigdem_b_2: cigdemBuyuk(1),
  tac: ['tt'],
  safran: ['s', 's'],
  yaprak_0: ['.Y', 'YY', 'YY'],
  yaprak_1: ['.G', 'GG', 'GG'],
  kus_0: ['k.k', '.k.'],
  kus_1: ['...', 'kkk'],
  parilti_0: ['ppp'],
  parilti_1: ['PPPPP'],
};

function parcaAtlasi() {
  // Raf yerlestirme: 64 px genis, parcalar arasinda 1 px bosluk
  const GEN = 64;
  const yer = {};
  let x = 0, y = 0, raf = 0;
  for (const [ad, rows] of Object.entries(PARCALAR)) {
    const w = rows[0].length, h = rows.length;
    if (x + w > GEN) { x = 0; y += raf + 1; raf = 0; }
    yer[ad] = { x, y, w, h };
    x += w + 1; raf = Math.max(raf, h);
  }
  const cv = new Canvas(GEN, y + raf);
  const anahtar = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, hex(v)]));
  for (const [ad, r] of Object.entries(yer)) cv.stamp(r.x, r.y, PARCALAR[ad], anahtar);

  const cicekler = Array.from({ length: 70 }, (_, i) => {
    const cy = 134 + Math.floor(hash(i, 11) * 44);
    return [Math.floor(hash(i, 12) * W), cy, cy > 158 ? 'b' : 'k'];
  }).sort((a, b) => a[1] - b[1]);
  return { cv, json: { ...yer, _ufuk: UFUK, _gunesX: GUNES[0], _cicekler: cicekler } };
}

console.log('\nCROCUS PLAINS - giris manzarasi');
console.log(FORCE ? '(--force: var olan dosyalarin uzerine YAZILACAK)\n' : '(var olan dosyalar korunur; ustune yazmak icin --force)\n');
kaydet('gok.png', gok().toPNG());
kaydet('daglar.png', daglar().toPNG());
kaydet('gol.png', gol().toPNG());
kaydet('tarla.png', tarla().toPNG());
const { cv, json } = parcaAtlasi();
kaydet('parcalar.png', cv.toPNG());
kaydet('parcalar.json', JSON.stringify(json, null, 1) + '\n');
console.log(`\nBitti. ${yazilan} dosya yazildi, ${atlanan} dosya atlandi.`);
