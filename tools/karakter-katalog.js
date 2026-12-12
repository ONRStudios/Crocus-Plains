/**
 * tools/karakter-katalog.js
 * ---------------------------------------------------------------------------
 * KARAKTER KATALOGU - goz denetimi icin tek resim: onizleme/karakter/katalog.png
 * (onizleme/ gitignore'da; oyun bu resmi kullanmaz).
 *
 *   ust bolum  ISKELET HARITASI: her yon (satir: asagi, sol, sag, yukari) ve kare
 *              (sutun 0..3) icin iskeletin bolgeleri sahte renklerle, 8x buyuk;
 *              tutma noktalari renkli halkayla. Gri cerceve figur kutusu (8..23 x 12..31).
 *   alt bolum  TAKIMLAR: assets/sprites/characters/ altindaki PNG'ler verilen sirayla
 *              (alttan uste) ust uste, 4x buyuk, golgesiyle. Diskte olmayan katman
 *              atlanir (uyari yazilir).
 *
 * Kullanim:
 *   npm run karakter:katalog
 *   npm run karakter:katalog -- base_light hair_long_blonde shirt_red   (bir takim daha)
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { decodePNG } from './png.js';
import { HUCRE, YONLER, BOLGELER, CAPALAR, FIGUR_EN, FIGUR_BOY, hucreFiguru } from './dunya/karakter/iskelet.js';
import { KARE_SAYISI, SAYFA_EN, SAYFA_BOY, karakterGolgesi } from './dunya/karakter/katman.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CIKTI = 'onizleme/karakter/katalog.png';
const KLASOR = path.join(ROOT, 'assets/sprites/characters');
const GOLGE = path.join(ROOT, 'assets/sprites/dunya/karakter_golge.png');

/* Takimlar alttan uste (sira K1: ten, bacak, ayak, gogus, boyun, el, sirt, bas, yan el, ana el). */
const TAKIMLAR = [
  { ad: 'ciplak', katmanlar: ['base_light', 'hair_short_brown'] },
  { ad: 'koylu', katmanlar: ['base_tan', 'pants_wool', 'boots_leather', 'shirt_linen', 'hair_short_black', 'head_hat_linen', 'held_hoe'] },
  // gece: yan elde mesale + ana elde balta (yan bakista alet alevi ortmemeli)
  { ad: 'gece', katmanlar: ['base_bronze', 'pants_leather', 'boots_leather', 'shirt_red', 'hair_long_blonde', 'held_torch', 'held_axe'] },
  // yuva basina tek esya: legs_greaves pantolonun, chest_cuirass gomlegin yerine gecer
  { ad: 'zirhli', katmanlar: ['base_fair', 'legs_greaves_iron', 'feet_boots_iron', 'chest_cuirass_iron',
    'hands_gauntlets_iron', 'head_helm_iron', 'off_shield_iron', 'held_sword'] },
  { ad: 'tam takim', katmanlar: ['base_olive', 'pants_leather', 'legs_greaves_steel', 'feet_boots_steel', 'shirt_red', 'chest_cuirass_steel',
    'neck_amulet_herb', 'hands_gauntlets_steel', 'back_backpack_leather', 'back_quiver_wood', 'head_helm_steel', 'off_shield_wood', 'held_sword'] },
];
const ekTakim = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (ekTakim.length) TAKIMLAR.push({ ad: 'komut satiri', katmanlar: ekTakim });

/* Sahte renkler: komsu bolgeler birbirinden kolay ayrilsin. */
const BOLGE_RENGI = {
  k: '#2a1f24', d: '#f2cba5', D: '#c98a66', y: '#ee8f8a', g: '#1d4ed8', m: '#b91c1c', s: '#8b5a2b',
  t: '#4ade80', T: '#15803d', o: '#22d3ee', e: '#facc15', w: '#a855f7', p: '#60a5fa', a: '#1e3a8a',
};
const CAPA_RENGI = { elAna: '#ff1a1a', elYan: '#ff9500', tepe: '#fff200', boyun: '#ffffff', sirt: '#ff00ff' };
const ZEMIN = '#26262e', HUCRE_ZEMIN = '#dcdce2', KUTU_ZEMIN = '#cacad3', CIM = '#5f8f4a';
const ISKELET_OLCEK = 8, TAKIM_OLCEK = 4, BOSLUK = 16;

/** PNG dosyasindan Tuval. */
function oku(dosya) {
  const p = decodePNG(fs.readFileSync(dosya));
  const t = new Tuval(p.width, p.height);
  t.d.set(p.rgba);
  return t;
}
/** En yakin komsuyla buyutur. */
function buyut(src, k) {
  const t = new Tuval(src.w * k, src.h * k);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.al(x, y); if (c) t.kutu(x * k, y * k, k, k, c);
  }
  return t;
}
const cerceve = (t, x, y, w, h, renk, kalin = 1) => {
  t.kutu(x, y, w, kalin, renk); t.kutu(x, y + h - kalin, w, kalin, renk);
  t.kutu(x, y, kalin, h, renk); t.kutu(x + w - kalin, y, kalin, h, renk);
};

/* --- ISKELET HARITASI ------------------------------------------------------ */
function iskeletHaritasi() {
  const k = ISKELET_OLCEK, t = new Tuval(SAYFA_EN * k, SAYFA_BOY * k);
  YONLER.forEach((yon, satir) => {
    for (let kare = 0; kare < KARE_SAYISI; kare++) {
      const fig = hucreFiguru(yon, kare), ox = kare * HUCRE * k, oy = satir * HUCRE * k;
      t.kutu(ox, oy, HUCRE * k, HUCRE * k, HUCRE_ZEMIN);
      t.kutu(ox + fig.x0 * k, oy + fig.y0 * k, FIGUR_EN * k, FIGUR_BOY * k, KUTU_ZEMIN);
      fig.satirlar.forEach((s, gy) => [...s].forEach((h, gx) => {
        if (h !== '.') t.kutu(ox + (fig.x0 + gx) * k, oy + (fig.y0 + gy) * k, k, k, BOLGE_RENGI[h]);
      }));
      for (const ad of CAPALAR) {
        const [x, y] = fig.capa[ad];
        cerceve(t, ox + x * k, oy + y * k, k, k, CAPA_RENGI[ad], 2);
      }
      cerceve(t, ox, oy, HUCRE * k, HUCRE * k, '#8a8a96');
    }
  });
  return t;
}
/** Renk anahtari: bolgeler (BOLGELER sirasiyla), sonra tutma noktalari (CAPALAR sirasiyla). */
function anahtar(boy) {
  const kutu = 24, t = new Tuval(kutu * 2, boy);
  Object.keys(BOLGELER).forEach((h, i) => t.kutu(0, i * (kutu + 6), kutu, kutu, BOLGE_RENGI[h]));
  CAPALAR.forEach((ad, i) => {
    const y = (Object.keys(BOLGELER).length + 1 + i) * (kutu + 6);
    t.kutu(0, y, kutu, kutu, HUCRE_ZEMIN); cerceve(t, 0, y, kutu, kutu, CAPA_RENGI[ad], 4);
  });
  return t;
}

/* --- TAKIMLAR -------------------------------------------------------------- */
const golge = fs.existsSync(GOLGE) ? oku(GOLGE) : karakterGolgesi();
function takim({ ad, katmanlar }) {
  const t = new Tuval(SAYFA_EN, SAYFA_BOY);
  t.kutu(0, 0, SAYFA_EN, SAYFA_BOY, CIM);
  for (let y = 0; y < SAYFA_BOY; y += HUCRE) for (let x = 0; x < SAYFA_EN; x += HUCRE) t.bas(golge, x + HUCRE / 2 - 8, y + HUCRE - 4);
  const eksik = [];
  for (const katman of katmanlar) {
    const dosya = path.join(KLASOR, `${katman}.png`);
    if (!fs.existsSync(dosya)) { eksik.push(katman); continue; }
    const k = oku(dosya);
    if (k.w !== SAYFA_EN || k.h !== SAYFA_BOY) { console.log(`  ! ${katman}.png ${k.w}x${k.h}, ${SAYFA_EN}x${SAYFA_BOY} değil - atlandı`); continue; }
    t.bas(k, 0, 0);
  }
  console.log(`  ${ad}: ${katmanlar.length - eksik.length} katman${eksik.length ? ` (diskte yok, atlandı: ${eksik.join(', ')})` : ''}`);
  const b = buyut(t, TAKIM_OLCEK);
  for (let y = 0; y < b.h; y += HUCRE * TAKIM_OLCEK) for (let x = 0; x < b.w; x += HUCRE * TAKIM_OLCEK) cerceve(b, x, y, HUCRE * TAKIM_OLCEK, HUCRE * TAKIM_OLCEK, '#4a6e3a');
  return b;
}

/* --- birlestir ------------------------------------------------------------- */
console.log('\nKarakter kataloğu');
const harita = iskeletHaritasi();
const renkAnahtari = anahtar(harita.h);
const takimlar = TAKIMLAR.map(takim);
const altEn = takimlar.reduce((s, b) => s + b.w + BOSLUK, BOSLUK);
const W = Math.max(BOSLUK + harita.w + BOSLUK + renkAnahtari.w + BOSLUK, altEn);
const H = BOSLUK + harita.h + BOSLUK + Math.max(...takimlar.map((b) => b.h)) + BOSLUK;
const sayfa = new Tuval(W, H);
sayfa.kutu(0, 0, W, H, ZEMIN);
sayfa.bas(harita, BOSLUK, BOSLUK);
sayfa.bas(renkAnahtari, BOSLUK * 2 + harita.w, BOSLUK);
let x = BOSLUK;
for (const b of takimlar) { sayfa.bas(b, x, BOSLUK * 2 + harita.h); x += b.w + BOSLUK; }

const dosya = path.join(ROOT, CIKTI);
fs.mkdirSync(path.dirname(dosya), { recursive: true });
pngYaz(sayfa, dosya);
console.log(`\nRenk anahtarı (yukarıdan aşağı): ${Object.entries(BOLGELER).map(([h, a]) => `${h}=${a}`).join(', ')};`);
console.log(`tutma noktası halkaları: ${CAPALAR.map((a) => `${a} ${CAPA_RENGI[a]}`).join(', ')}`);
console.log(`Takımlar (soldan sağa): ${TAKIMLAR.map((t) => t.ad).join(', ')}`);
console.log(`+ yazildi: ${CIKTI} (${W}x${H})`);
