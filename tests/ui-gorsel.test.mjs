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
import { decodePNG } from '../tools/png.js';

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

/* --- 3) Giris manzarasi --------------------------------------------------- */
const GIRIS = 'assets/sprites/ui/giris';
const pngOku = (f) => (var_(f) ? decodePNG(oku(f)) : null);
const pikselleri = (p) => p.data ?? p.rgba ?? p.pixels;
const saydamVar = (p) => { const d = pikselleri(p); for (let i = 3; i < d.length; i += 4) if (d[i] === 0) return true; return false; };
{
  const katman = Object.fromEntries(['gok', 'daglar', 'gol', 'tarla'].map((k) => [k, pngOku(`${GIRIS}/${k}.png`)]));
  const olcu = Object.entries(katman).filter(([, p]) => !p || p.width !== 320 || p.height !== 180).map(([k]) => k);
  const saydamlik = katman.gok && katman.daglar && katman.gol && katman.tarla
    && !saydamVar(katman.gok) && saydamVar(katman.daglar) && saydamVar(katman.gol) && saydamVar(katman.tarla);
  ok('7. Giris katmanlari 320x180', olcu.length === 0 && saydamlik,
    olcu.length ? `olcu/yok: ${olcu.join(', ')}` : (saydamlik ? '' : 'saydamlik beklenen gibi degil'));

  const ADLAR = ['bulut_0', 'bulut_1', 'bulut_2', 'cigdem_k_0', 'cigdem_k_1', 'cigdem_k_2',
    'cigdem_b_0', 'cigdem_b_1', 'cigdem_b_2', 'tac', 'safran', 'yaprak_0', 'yaprak_1',
    'kus_0', 'kus_1', 'parilti_0', 'parilti_1'];
  const atlas = pngOku(`${GIRIS}/parcalar.png`);
  const harita = var_(`${GIRIS}/parcalar.json`) ? JSON.parse(metin(`${GIRIS}/parcalar.json`)) : null;
  const sorun = [];
  if (!atlas || !harita) sorun.push('parcalar.png/json yok');
  else for (const ad of ADLAR) {
    const r = harita[ad];
    if (!r) { sorun.push(`${ad} yok`); continue; }
    if (r.x < 0 || r.y < 0 || r.w <= 0 || r.h <= 0 || r.x + r.w > atlas.width || r.y + r.h > atlas.height) { sorun.push(`${ad} disarida`); continue; }
    const d = pikselleri(atlas);
    let dolu = false;
    for (let y = r.y; y < r.y + r.h && !dolu; y++) for (let x = r.x; x < r.x + r.w; x++) if (d[(y * atlas.width + x) * 4 + 3]) { dolu = true; break; }
    if (!dolu) sorun.push(`${ad} bos`);
  }
  ok('8. Parca atlasi tam ve sinir icinde', sorun.length === 0, sorun.join(', '));

  const cicek = harita?._cicekler || [];
  ok('9. Tarla cicek listesi dolu',
    cicek.length >= 60 && cicek.every(([, y, tur]) => y > harita._ufuk && (tur === 'k' || tur === 'b')),
    `${cicek.length} cicek, ufuk ${harita?._ufuk}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
