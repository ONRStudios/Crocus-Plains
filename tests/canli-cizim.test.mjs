/**
 * CANLI CIZIMLERI - shared/canliCizim.js tablosu ve uretilmis assets/sprites/canli/*.
 * Sunucu gerekmez.
 *
 *   - tablodaki her cizim diskte, olcu w*kare x h; her karede gorunur piksel
 *   - ayak izi kumdan koyu cukur ve acik dudak, toz yol renginden acik
 *   - bulut golgesi soluk ve dithered, isiklar yumusak ve sicak
 *   - kelebek, yaprak, dalgacik renkleri taslak takimlariyla ayni
 *   - gen-meadow-canli --force olmadan yazmaz; istemci cizimleri yukler
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { CANLI_CIZIM as T, canliDosya, canliUrlleri } from '../shared/canliCizim.js';
import { ZEMIN } from '../tools/dunya/zeminDuzen.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const spr = (ad) => abs(path.posix.join('assets/sprites', canliDosya(ad)));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/* --- yardimcilar ----------------------------------------------------------- */
const onbellek = new Map();
const png = (ad) => {
  if (!onbellek.has(ad)) {
    const d = decodePNG(fs.readFileSync(spr(ad)));
    onbellek.set(ad, { w: d.width, h: d.height, rgba: d.rgba });
  }
  return onbellek.get(ad);
};
const var_ = (ad) => fs.existsSync(spr(ad));
const kaynak = (rel) => fs.readFileSync(abs(rel), 'utf8');
const calistir = (komut) => {
  try { return execSync(komut, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { console.log(`  (${komut} hata verdi: ${String(e.stderr || e.message).trim().split('\n')[0]})`); return ''; }
};
const parlak = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

const ADLAR = Object.keys(T);
const ISIKLAR = ADLAR.filter((a) => T[a].isik);

/** Bir karenin (k) alfa > 0 pikselleri: [{x, y, r, g, b, a}] */
function pikseller(ad, k = null) {
  const p = png(ad), kw = T[ad].w, cikti = [];
  const x0 = k === null ? 0 : k * kw, x1 = k === null ? p.w : x0 + kw;
  for (let y = 0; y < p.h; y++) for (let x = x0; x < x1; x++) {
    const i = (y * p.w + x) * 4;
    if (p.rgba[i + 3] > 0) cikti.push({ x, y, r: p.rgba[i], g: p.rgba[i + 1], b: p.rgba[i + 2], a: p.rgba[i + 3] });
  }
  return cikti;
}
const kareSayisi = (ad) => T[ad].kare;
const kareleriDolu = (ad) => Array.from({ length: kareSayisi(ad) }, (_, k) => k).every((k) => pikseller(ad, k).length > 0);
const kareImza = (ad, k) => {
  const p = png(ad), kw = T[ad].w, s = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < kw; x++) {
    const i = (y * p.w + k * kw + x) * 4; s.push(p.rgba[i], p.rgba[i + 1], p.rgba[i + 2], p.rgba[i + 3]);
  }
  return s.join(',');
};
const karelerFarkli = (ad) => {
  const im = Array.from({ length: kareSayisi(ad) }, (_, k) => kareImza(ad, k));
  return new Set(im).size === im.length;
};
const ortParlak = (ad) => {
  const px = pikseller(ad); return px.reduce((s, c) => s + parlak(c.r, c.g, c.b), 0) / px.length;
};
const enKoyu = (ad, k) => Math.min(...pikseller(ad, k).map((c) => parlak(c.r, c.g, c.b)));
const enAcik = (ad, k) => Math.max(...pikseller(ad, k).map((c) => parlak(c.r, c.g, c.b)));
const enCokAlfa = (ad) => Math.max(...pikseller(ad).map((c) => c.a));
const kutuSaydamOrani = (ad) => 1 - pikseller(ad).length / (png(ad).w * png(ad).h);
const merkezAlfa = (ad) => {
  const p = png(ad), cx = p.w >> 1, cy = p.h >> 1; return p.rgba[(cy * p.w + cx) * 4 + 3];
};
const kenarAlfa = (ad) => {
  const p = png(ad); let m = 0;
  for (let x = 0; x < p.w; x++) for (const y of [0, p.h - 1]) m = Math.max(m, p.rgba[(y * p.w + x) * 4 + 3]);
  for (let y = 0; y < p.h; y++) for (const x of [0, p.w - 1]) m = Math.max(m, p.rgba[(y * p.w + x) * 4 + 3]);
  return m;
};
const sicak = (ad) => { const px = pikseller(ad); return px.every((c) => c.r > c.b + 40); };
const renkVar = (ad, [r, g, b]) => pikseller(ad).some((c) => c.r === r && c.g === g && c.b === b);
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/* zemin: tam dolu kum ve yol karolarinin ortalama parlakligi */
const zemin = decodePNG(fs.readFileSync(abs('assets/tilesets/meadow_zemin.png')));
const karoParlak = (satir) => {
  const x0 = 15 * 16, y0 = satir * 16; let s = 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const i = ((y0 + y) * zemin.width + x0 + x) * 4; s += parlak(zemin.rgba[i], zemin.rgba[i + 1], zemin.rgba[i + 2]);
  }
  return s / 256;
};
const kumParlak = karoParlak(ZEMIN.satir.kum);
const yolParlak = karoParlak(ZEMIN.satir.yol);

/* --- testler --------------------------------------------------------------- */
const eksikler = ADLAR.filter((a) => !var_(a));
ok('1.1 tablodaki her cizim diskte, olcu w*kare x h',
  eksikler.length === 0 && ADLAR.every((a) => png(a).w === T[a].w * T[a].kare && png(a).h === T[a].h),
  eksikler.length ? `eksik: ${eksikler.join(', ')}` : `${ADLAR.length} cizim`);
if (eksikler.length === 0) {
  ok('1.2 her karede gorunur piksel; cok kareli cizimde kareler farkli',
    ADLAR.every(kareleriDolu) && ADLAR.filter((a) => T[a].kare > 1).every(karelerFarkli));
  ok('1.3 ayak izi: iki yon cizimi farkli, her birinde kumdan koyu cukur ve kumdan acik dudak',
    karelerFarkli('ayak_izi') && [0, 1].every((k) => enKoyu('ayak_izi', k) < kumParlak - 0.1 && enAcik('ayak_izi', k) > kumParlak + 0.05),
    `kum ${kumParlak.toFixed(2)}`);
  ok('1.4 toz yol renginden belirgin acik', ortParlak('toz') >= yolParlak + 0.12,
    `toz ${ortParlak('toz').toFixed(2)} yol ${yolParlak.toFixed(2)}`);
  ok('1.5 bulut golgesi soluk ve dithered', enCokAlfa('bulut') <= 64 && kutuSaydamOrani('bulut') >= 0.3);
  ok('1.6 isik cizimleri yumusak (merkez kenardan belirgin guclu); cigdem disinda sicak', ISIKLAR.length === 6 && ISIKLAR.every((a) => merkezAlfa(a) >= kenarAlfa(a) + 30) && ISIKLAR.filter((a) => a !== 'cigdem_isik').every(sicak),
    ISIKLAR.map((a) => `${a} ${merkezAlfa(a)}/${kenarAlfa(a)}`).join(' '));
  ok('1.6b ates isigi: merkez >= 200, kose 0', merkezAlfa('ates_isik') >= 200 && png('ates_isik').rgba[3] === 0);
  const alfalar = (ad) => Array.from(png(ad).rgba).filter((_, i) => i % 4 === 3).join();
  ok('1.6c ates ve cigdem halesi fener halesiyle ayni olcu ve dusus, renkleri turuncu ve mor',
    ['kor_isik', 'cigdem_isik'].every((a) => T[a]?.w === T.fener_isik.w && T[a].h === T.fener_isik.h && alfalar(a) === alfalar('fener_isik'))
    && renkVar('kor_isik', hexRgb('#ff9a3c')) && renkVar('cigdem_isik', hexRgb('#c9b2ff')));
  const yRenk = pikseller('yarasa').filter((c) => parlak(c.r, c.g, c.b) > 0.3);
  ok('1.6d yarasa 14 x 9, iki kare, koyu konturlu soluk mavi gri',
    T.yarasa.w === 14 && T.yarasa.h === 9 && T.yarasa.kare === 2 && yRenk.length > 20 && yRenk.every((c) => c.b > c.r)
    && [0, 1].every((k) => enKoyu('yarasa', k) < 0.2));
  const RENKLER = [
    ['kelebek_t', ['#f2a541', '#ffd166']], ['kelebek_m', ['#b9a0ec', '#ede6ff']], ['kelebek_b', ['#f4f1e8', '#ffffff']],
    ['yaprak_t', ['#d98a3a', '#f2b45a']], ['yaprak_y', ['#5f9c48', '#8cc95f']], ['yaprak_h', ['#c9b24a', '#ecd977']], ['tac', ['#e88fb0', '#fbd9e5']],
    ['dalga_sig', ['#9ad5ef', '#dcf4fb']], ['dalga_derin', ['#66b2dc', '#9ad5ef']],
  ];
  ok('1.7 kelebek, yaprak ve dalgacik renkleri taslak takimlariyla ayni',
    RENKLER.every(([a, renkler]) => renkler.every((r) => renkVar(a, hexRgb(r)))));
}

const once = ADLAR.filter(var_).map((a) => fs.statSync(spr(a)).mtimeMs);
const cikti = calistir('node tools/gen-meadow-canli.js');
const sonra = ADLAR.filter(var_).map((a) => fs.statSync(spr(a)).mtimeMs);
ok('1.8 --force olmadan yazmaz', cikti.includes('atlandi') && !cikti.includes('+ yazildi') && once.join() === sonra.join());

const assets = kaynak('client/js/assets.js');
ok('1.9 istemci canli cizimlerini yukler, gorsel surumu tanimli',
  assets.includes('canliUrlleri(') && /const GORSEL_SURUMU = '[^']+'/.test(assets) && canliUrlleri().length === ADLAR.length);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
