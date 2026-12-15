/**
 * KURULABILIR, EKIN, YANGIN VE HAVA CIZIMLERI - tools/dunya/yapi.js ve uretilmis
 * assets/sprites/resources/* dosyalari (diskteki PNG'ler). Sunucu gerekmez.
 *
 *   1.x  cit, kapi (kapali/acik), sandik, mesale diregi ve dort yikik
 *        - tabloda, diskteki PNG cizimle ayni, olcu, sahiplik (1.1)
 *        - cit yan yana dizilince dikissiz (K2); cit/kapi maskesi bina turu (K3)
 *        - kapi acikta ortasi bos, direkler yerinde (K4); mesalenin alevi EMIT, yikigi sonuk
 *        - taban carpisma kutusuyla ortusur (kaynak-seti 6.8 kurali); yikiklar alcak ve ayri
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePNG } from '../tools/png.js';
import { KAYNAKLAR } from '../tools/dunya/kaynakSeti.js';
import { renkKumesi } from '../tools/dunya/maske.js';
import { sahibi } from '../tools/dunya/sahiplik.js';
import { INK } from '../tools/dunya/nesne.js';
import { MESALE_ISIK } from '../tools/dunya/yapi.js';
import { SURFACE, SURFACE_COUNT, classifyMask } from '../shared/surface.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/* --- yardimcilar (dosya yollari assets/sprites/ altina gore) --------------- */
const OPAK = 128;                                        // altindaki alfa yer golgesidir
const onbellek = new Map();
/** Diskteki PNG: { w, h, rgba }. */
const png = (rel) => {
  if (!onbellek.has(rel)) {
    const d = decodePNG(fs.readFileSync(abs(path.posix.join('assets/sprites', rel))));
    onbellek.set(rel, { w: d.width, h: d.height, rgba: d.rgba });
  }
  return onbellek.get(rel);
};
const opak = (p, x, y) => p.rgba[(y * p.w + x) * 4 + 3] >= OPAK;
const renk = (p, x, y) => `#${[0, 1, 2].map((k) => p.rgba[(y * p.w + x) * 4 + k].toString(16).padStart(2, '0')).join('')}`;
/** Opak piksellerin sinir kutusu: { x0, y0, x1, y1, w, h }; bos resimde null. */
const kutu = (p) => {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (!opak(p, x, y)) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};
/** filtre(x, y, renk) gecen opak piksellerin ortalama parlakligi (0-255); hic yoksa NaN. */
const parlaklik = (p, filtre = () => true) => {
  let top = 0, n = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (!opak(p, x, y) || !filtre(x, y, renk(p, x, y))) continue;
    const i = (y * p.w + x) * 4;
    top += 0.299 * p.rgba[i] + 0.587 * p.rgba[i + 1] + 0.114 * p.rgba[i + 2]; n++;
  }
  return n ? top / n : NaN;
};
/** Yuzey sinifi (SURFACE.*) piksel piksel; cizimin maskesinden. */
const siniflar = (rel) => { const m = png(rel.replace(/\.png$/, '.yuzey.png')); return classifyMask(m.rgba, m.w * m.h); };
/** Opak piksellerin sinif sayilari. */
const sinifSay = (rel) => {
  const p = png(rel), s = siniflar(rel), say = new Array(SURFACE_COUNT).fill(0);
  for (let i = 0; i < s.length; i++) if (p.rgba[i * 4 + 3] >= OPAK) say[s[i]]++;
  return say;
};
const ayni = (a, b) => a.w === b.w && a.h === b.h && a.rgba.length === b.rgba.length && a.rgba.every((v, i) => v === b.rgba[i]);
const dizi = (n, ilk = 0) => Array.from({ length: n }, (_, i) => ilk + i);
const res = (ad) => `resources/${ad}.png`;
const tablo = (ad) => KAYNAKLAR.find((k) => k.dosya === res(ad));
const YAPI = Object.fromEntries(JSON.parse(fs.readFileSync(abs('data/buildables.json'), 'utf8')).objects.map((o) => [o.id, o]));

/* ==========================================================================
 * 1) CIT, KAPI, SANDIK, MESALE DIREGI VE YIKIKLARI
 * ========================================================================== */
console.log('=== KURULABILIR, EKIN, YANGIN VE HAVA CIZIMLERI ===\n\n--- cit, kapi, sandik, mesale ---');

const OLCU = { fence_wood: [16, 20], gate_wood: [16, 22], chest_wood: [16, 18], torch_post: [16, 40] };
const SAGLAMLAR = Object.keys(OLCU);
const DOKUZ = [...SAGLAMLAR, 'gate_wood_open', ...SAGLAMLAR.map((a) => `${a}_ruined`)];
{
  const hata = [];
  for (const ad of DOKUZ) {
    const k = tablo(ad), [w, h] = OLCU[ad.replace(/_(open|ruined)$/, '')];
    if (!k) { hata.push(`${ad}: tabloda yok`); continue; }
    const p = png(res(ad)), t = k.ciz();
    if (p.w !== w || p.h !== h) hata.push(`${ad}: ${p.w}x${p.h}, beklenen ${w}x${h}`);
    if (!ayni(p, { w: t.w, h: t.h, rgba: t.d })) hata.push(`${ad}: diskteki PNG cizimle ayni degil (npm run gen:kaynak:force)`);
  }
  ok('1.1 dokuz cizim tabloda, diskteki PNG cizimle ayni, olculer sabit', hata.length === 0, hata.join(' | '));
  const sahipsiz = ['fence_wood.png', 'fence_wood.yuzey.png', 'gate_wood_open.png', 'gate_wood_open.yuzey.png']
    .filter((d) => sahibi(`assets/sprites/resources/${d}`) !== 'gen:kaynak');
  ok('1.1b sahiplik: cit, acik kapi ve maskeleri gen:kaynak dosyasi', sahipsiz.length === 0, sahipsiz.join(', '));
}

{
  const p = png(res('fence_wood'));
  const ray = (x) => dizi(p.h).filter((y) => opak(p, x, y) && renk(p, x, y) !== INK);
  const sol = ray(0), sag = ray(15);
  ok('1.2 cit birlesmesi: ray satirlari x 0 ve x 15\'te ayni, ayni renk (dikis yok)',
    sol.length >= 4 && sol.join() === sag.join() && sol.every((y) => renk(p, 0, y) === renk(p, 15, y)), `sol ${sol.join()} | sag ${sag.join()}`);
  const boy = (xs) => xs.map((x) => dizi(p.h).filter((y) => opak(p, x, y)).length);
  const direk = boy([1, 2, 3, 12, 13, 14]), ara = boy(dizi(6, 5));
  ok('1.2b cit direkleri x 1-3 ve 12-14\'te (isik kesen desenle ayni yer), aralari acik',
    direk.every((n) => n >= 10) && Math.max(...ara) < Math.min(...direk), `direk ${direk.join()} | ara ${ara.join()}`);
}

for (const ad of ['fence_wood', 'gate_wood', 'gate_wood_open']) {
  const s = sinifSay(res(ad));
  ok(`1.3 ${ad} maskesi: ust TOP, kalan FRONT, yan yuz yok`,
    s[SURFACE.LEFT] === 0 && s[SURFACE.RIGHT] === 0 && s[SURFACE.TOP] > 0 && s[SURFACE.FRONT] > 0,
    `on ${s[SURFACE.FRONT]} ust ${s[SURFACE.TOP]} sol ${s[SURFACE.LEFT]} sag ${s[SURFACE.RIGHT]}`);
}

{
  const kapali = png(res('gate_wood')), acik = png(res('gate_wood_open'));
  const say = (p, xs, ys) => xs.reduce((n, x) => n + ys.filter((y) => opak(p, x, y)).length, 0);
  const oran = say(kapali, dizi(6, 5), dizi(12, 8)) / 72;
  ok('1.4 kapali kapi: kanat gecidi doldurur', oran >= 0.6, `%${Math.round(oran * 100)} dolu`);
  ok('1.4b acik kapi: orta bos', say(acik, dizi(5, 7), dizi(acik.h)) === 0, `${say(acik, dizi(5, 7), dizi(acik.h))} piksel`);
  const direk = (p) => dizi(3, 13).map((x) => dizi(p.h).filter((y) => opak(p, x, y)).join()).join('|');
  ok('1.4c sag direk iki halde ayni yerde', direk(kapali).length > 2 && direk(kapali) === direk(acik));
}

{
  const p = png(res('torch_post')), y = png(res('torch_post_ruined'));
  const s = siniflar(res('torch_post')), alev = renkKumesi(MESALE_ISIK);
  const alevli = [], farkli = [];
  for (let i = 0; i < s.length; i++) {
    const x = i % p.w, yy = Math.floor(i / p.w), a = opak(p, x, yy) && alev.has(renk(p, x, yy));
    if (a) alevli.push(yy);
    if (a !== (s[i] === SURFACE.EMIT)) farkli.push(`${x},${yy}`);
  }
  ok('1.5 mesale: EMIT pikselleri alev renklileriyle birebir ayni', farkli.length === 0, farkli.slice(0, 5).join(' '));
  ok('1.5b alev en az 8 piksel ve hepsi ust yarida', alevli.length >= 8 && alevli.every((v) => v < p.h / 2), `${alevli.length} piksel`);
  const isikli = parlaklik(p, (a, b, r) => alev.has(r)), govde = parlaklik(p, (a, b, r) => !alev.has(r));
  ok('1.5c alev govdeden belirgin parlak (en az 1.5 kat)', isikli >= 1.5 * govde, `alev ${Math.round(isikli)}, govde ${Math.round(govde)}`);
  const kalan = dizi(y.w * y.h).filter((i) => opak(y, i % y.w, Math.floor(i / y.w)) && alev.has(renk(y, i % y.w, Math.floor(i / y.w))));
  ok('1.5d yikik mesale sonmus: alev rengi yok', kalan.length === 0 && !siniflar(res('torch_post_ruined')).includes(SURFACE.EMIT), `${kalan.length} piksel`);
}

/**
 * Taban kurali (kaynak-seti 6.8): carpisma kutusu ayak noktasina (alt orta) oturur. Kutu
 * satirlarindaki opak pikseller kutunun iki yanindan en cok 2 px ayrilir; cizimin alt kenari
 * kutunun altindan, ust kenari kutunun ustunden en cok 2 px uzakta kalir.
 */
{
  const tasma = [];
  for (const id of ['fence_wood', 'gate_wood', 'chest_wood', 'build_torch']) {
    const { sprite, collision: c } = YAPI[id], p = png(sprite), k = kutu(p);
    const xs = dizi(p.w).filter((x) => dizi(c.h, p.h - c.h).some((y) => opak(p, x, y)));
    const sol = Math.abs(xs[0] - (p.w / 2 - c.w / 2)), sag = Math.abs(xs.at(-1) - (p.w / 2 + c.w / 2 - 1));
    const alt = p.h - 1 - k.y1, ust = Math.max(0, k.y0 - (p.h - c.h));
    if (!(sol <= 2 && sag <= 2 && alt <= 2 && ust <= 2)) tasma.push(`${id}: x ${xs[0]}..${xs.at(-1)}, kutu ${c.w}x${c.h}; sol ${sol}, sag ${sag}, alt ${alt}, ust ${ust}`);
  }
  ok('1.6 taban carpisma kutusuyla ortusur (en cok 2 px)', tasma.length === 0, tasma.join(' | '));
}

{
  const hata = [];
  for (const ad of SAGLAMLAR) {
    const s = png(res(ad)), y = png(res(`${ad}_ruined`)), ks = kutu(s), ky = kutu(y);
    if (!(ky.h <= 0.6 * ks.h)) hata.push(`${ad}: yikik ${ky.h} px, saglam ${ks.h} px`);
    if (ky.y1 !== y.h - 1) hata.push(`${ad}: yikigin alt satiri bos`);
    if (ayni(s, y)) hata.push(`${ad}: yikik saglamla ayni`);
  }
  ok('1.7 yikiklar alcak (en cok 0.6), yere oturur, saglamdan farkli', hata.length === 0, hata.join(' | '));
  const anahtar = SAGLAMLAR.map((ad) => {                // resim olculeri zaten farkli: cizimi tabandan karsilastir
    const p = png(res(`${ad}_ruined`));
    return Buffer.from(p.rgba.subarray((p.h - 10) * p.w * 4)).toString('base64');
  });
  ok('1.7b dort yikik birbirinden farkli', new Set(anahtar).size === SAGLAMLAR.length);
}

{
  const surum = /const GORSEL_SURUMU = '([^']+)'/.exec(fs.readFileSync(abs('client/js/assets.js'), 'utf8'))?.[1];
  const sv = /^g(\d+)-(\d+)$/.exec(surum || '');
  ok('1.8 GORSEL_SURUMU g3-6 ya da sonrasi', !!sv && (Number(sv[1]) > 3 || (Number(sv[1]) === 3 && Number(sv[2]) >= 6)), `surum=${surum}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
