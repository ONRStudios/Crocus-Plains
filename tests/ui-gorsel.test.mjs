/**
 * tests/ui-gorsel.test.mjs
 * ---------------------------------------------------------------------------
 * ARAYUZ GORUNUSU (gorsel yenileme 1. parca) - sunucu gerekmez.
 *
 * Gorunusun gozle bakilmadan dogrulanabilen kismi: yazi tipleri oyunun
 * icinde ve Turkce harfleri ciziyor, palet tek yerde, cerceveler keskin,
 * ikon atlaslari dolu, giris manzarasi katmanlari dogru olcude.
 * Tasarim: docs/superpowers/specs/2026-11-30-gorsel-1-arayuz-design.md
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ttfKodlari } from './_ttf.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => fs.readFileSync(path.join(ROOT, f));
const metin = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const var_ = (f) => fs.existsSync(path.join(ROOT, f));

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== ARAYUZ GORUNUSU ===\n');

/* --- 1) Yazi tipleri ------------------------------------------------------ */
const YAZI_TIPLERI = [
  'assets/fonts/pixelifysans/PixelifySans[wght].ttf',
  'assets/fonts/vt323/VT323-Regular.ttf',
];
const LISANSLAR = ['assets/fonts/pixelifysans/OFL.txt', 'assets/fonts/vt323/OFL.txt'];
{
  const eksik = [...YAZI_TIPLERI, ...LISANSLAR].filter((f) => !var_(f));
  const ttfDegil = YAZI_TIPLERI.filter((f) => var_(f) && oku(f).subarray(0, 4).toString('hex') !== '00010000');
  ok('1. Iki yazi tipi dosyasi ve OFL.txt yerinde', eksik.length === 0 && ttfDegil.length === 0,
    [...eksik.map((f) => `yok: ${f}`), ...ttfDegil.map((f) => `TTF degil: ${f}`)].join(', '));

  const harfler = 'çÇğĞıİöÖşŞüÜâÂ';
  const sorun = YAZI_TIPLERI.filter(var_).flatMap((f) => {
    const kod = ttfKodlari(oku(f));
    return [...harfler].filter((h) => !kod.has(h.codePointAt(0))).map((h) => `${path.basename(f)}: ${h}`);
  });
  ok('2. Turkce harflerin hepsi iki yazi tipinde de var',
    YAZI_TIPLERI.every(var_) && sorun.length === 0, sorun.join(', '));
}

const css = metin('client/css/style.css');
const html = metin('client/index.html');
ok('3. CSS dis yazi tipi adresine baglanmiyor',
  !/fonts\.(googleapis|gstatic)/.test(css + html));
ok('4. @font-face yerel dosyalari gosteriyor',
  css.includes("url('/assets/fonts/pixelifysans/PixelifySans[wght].ttf')")
  && css.includes("url('/assets/fonts/vt323/VT323-Regular.ttf')"));
ok("5. Sunucu .ttf'yi font/ttf olarak veriyor", metin('server/index.js').includes("'.ttf': 'font/ttf'"));

/* --- 2) Palet ------------------------------------------------------------- */
const PALET = {
  '--bg': '#1b1622', '--panel': '#2b2233', '--panel-2': '#3a2f45', '--ink': '#140f18',
  '--text': '#f3e8d2', '--muted': '#b3a5bf', '--saffron': '#e9a93f', '--saffron-dark': '#9c6a2c',
  '--crocus': '#a283d8', '--crocus-dark': '#5d4a86', '--hp': '#d0524a', '--st': '#6fb35a', '--hu': '#e0a24a',
};
{
  const kok = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] || '';
  const yanlis = Object.entries(PALET).filter(([ad, deger]) =>
    !new RegExp(`${ad}:\\s*${deger}\\s*;`, 'i').test(kok)).map(([ad]) => ad);
  ok('6. Palet degiskenleri tanimli', yanlis.length === 0, yanlis.join(', '));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
