/**
 * KURULABILIR, EKIN, YANGIN VE HAVA CIZIMLERI - tools/dunya/yapi.js ve uretilmis
 * assets/sprites/resources/* dosyalari (diskteki PNG'ler). Sunucu gerekmez.
 *
 *   1.x  cit, kapi (kapali/acik), sandik, mesale diregi ve dort yikik
 *        - tabloda, diskteki PNG cizimle ayni, olcu, sahiplik (1.1)
 *        - cit yan yana dizilince dikissiz (K2); cit/kapi maskesi bina turu (K3)
 *        - kapi acikta ortasi bos, direkler yerinde (K4); mesalenin alevi EMIT, yikigi sonuk
 *        - taban carpisma kutusuyla ortusur (kaynak-seti 6.8 kurali); yikiklar alcak ve ayri
 *   2.x  tarla ve ekinler
 *        - toprak opak ve dikissiz (K5), islak koyu; ekin dort asama, olgun rengi yalniz sonda (K6)
 *        - istemci: toprak zeminde, ekin ayak sirasinda (K7); islak toprak on yuklenir (K8).
 *          GERCEK istemci modulleri; resim ve tuval sahte (canli-gece 7.10 yontemi)
 *   3.x  yildirim atesi
 *        - iki kare, yerdeki yanmis kutuk ikisinde ayni, yalniz alev degisir (3.1)
 *        - istemci atesi gercekten cizer (K9): kare secimi, dogum, sonme, listeden dusme (3.2);
 *          iki kare de on yuklenir (3.3)
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { decodePNG } from '../tools/png.js';
import { KAYNAKLAR } from '../tools/dunya/kaynakSeti.js';
import { renkKumesi } from '../tools/dunya/maske.js';
import { sahibi } from '../tools/dunya/sahiplik.js';
import { INK } from '../tools/dunya/nesne.js';
import { ALEV } from '../tools/dunya/kaynak.js';
import { MESALE_ISIK } from '../tools/dunya/yapi.js';
import { OLGUN } from '../tools/dunya/ekin.js';
import { SURFACE, SURFACE_COUNT, classifyMask } from '../shared/surface.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

// Tarayicidaki "/shared/..." mutlak yollarini diske bagla (istemci modulleri icin)
registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier.startsWith('/shared/')
      ? { url: pathToFileURL(ROOT + specifier).href, shortCircuit: true } : nextResolve(specifier, context);
  },
});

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

/* ==========================================================================
 * 2) TARLA VE EKINLER
 * ========================================================================== */
console.log('\n--- tarla ve ekinler ---');

const EKINLER = ['wheat', 'potato', 'carrot'], ASAMA = 4;
/** Tek pikselin ve cizimin ortalama parlakligi, 0-1. */
const L = (p, x, y) => { const i = (y * p.w + x) * 4; return (0.299 * p.rgba[i] + 0.587 * p.rgba[i + 1] + 0.114 * p.rgba[i + 2]) / 255; };
const ortL = (p, filtre) => parlaklik(p, filtre) / 255;
/** Cizim tabloda, maskesiz (K7: yuzu yok) ve diskteki PNG onunla ayni mi? Hata metni ya da null. */
const tabloHatasi = (ad, w, h) => {
  const k = tablo(ad), p = png(res(ad));
  if (p.w !== w || p.h !== h) return `${ad}: ${p.w}x${p.h}, beklenen ${w}x${h}`;
  if (!k) return `${ad}: tabloda yok`;
  if (k.maske !== null || fs.existsSync(abs(`assets/sprites/resources/${ad}.yuzey.png`))) return `${ad}: maskesi olmamali`;
  const t = k.ciz();
  return ayni(p, { w: t.w, h: t.h, rgba: t.d }) ? null : `${ad}: diskteki PNG cizimle ayni degil (npm run gen:kaynak:force)`;
};

{
  const ADLAR = ['farmland', 'farmland_wet', 'farmland_ruined'], hata = [];
  for (const ad of ADLAR) {
    const p = png(res(ad)), e = tabloHatasi(ad, 16, 16);
    if (e) hata.push(e);
    const seffaf = dizi(p.w * p.h).filter((i) => p.rgba[i * 4 + 3] !== 255).length;
    if (seffaf) hata.push(`${ad}: ${seffaf} piksel tam opak degil`);
  }
  ok('2.1 uc toprak tabloda, maskesiz, 16x16 ve tam opak', hata.length === 0, hata.join(' | '));
  const [kuru, islak, yikik] = ADLAR.map((ad) => png(res(ad)));
  ok('2.1b islak toprak kurudan belirgin koyu (en az 0.08)', ortL(kuru) - ortL(islak) >= 0.08, `kuru ${ortL(kuru).toFixed(3)}, islak ${ortL(islak).toFixed(3)}`);
  const dikis = [];
  for (const [ad, p] of [['kuru', kuru], ['islak', islak]]) for (const i of dizi(16)) {
    const yan = Math.abs(L(p, 0, i) - L(p, 15, i)), dik = Math.abs(L(p, i, 0) - L(p, i, 15));
    if (yan > 0.12) dikis.push(`${ad} satir ${i}: ${yan.toFixed(2)}`);
    if (dik > 0.2) dikis.push(`${ad} sutun ${i}: ${dik.toFixed(2)}`);
  }
  ok('2.1c kuru ve islak toprak yan yana ve alt alta dikissiz (K5)', dikis.length === 0, dikis.join(' | '));
  const yesil = dizi(256).filter((i) => { const [r, g, b] = yikik.rgba.subarray(i * 4); return g > r && g > b; }).length;
  ok('2.1d yikik tarlayi ot basmis (en az 12 yesil piksel)', yesil >= 12, `${yesil} piksel`);
}

/** Ekin seridinin i. asamasi: { w: 16, h, rgba }. */
const hucre = (p, i) => {
  const w = p.w / ASAMA, rgba = new Uint8Array(w * p.h * 4);
  for (let y = 0; y < p.h; y++) rgba.set(p.rgba.subarray((y * p.w + i * w) * 4, (y * p.w + (i + 1) * w) * 4), y * w * 4);
  return { w, h: p.h, rgba };
};
const ASAMALAR = Object.fromEntries(EKINLER.map((id) => [id, dizi(ASAMA).map((i) => hucre(png(res(`crop_${id}`)), i))]));
const metin = (h) => Buffer.from(h.rgba).toString('base64');
{
  const hata = [], boylar = [];
  for (const id of EKINLER) {
    const e = tabloHatasi(`crop_${id}`, 64, 20), H = ASAMALAR[id], boy = H.map((h) => kutu(h)?.h ?? 0);
    if (e) hata.push(e);
    boylar.push(`${id} ${boy.join('-')}`);
    if (boy.includes(0)) hata.push(`${id}: bos hucre`);
    if (new Set(H.map(metin)).size !== ASAMA) hata.push(`${id}: ayni iki asama`);
    if (boy.some((b, i) => i && b < boy[i - 1]) || boy[0] > 6 || boy[2] < 8) hata.push(`${id}: boylar ${boy.join('-')}`);
  }
  ok('2.2 ekin seritleri tabloda, 64x20, dort dolu ve farkli asama, boy hic kisalmaz', hata.length === 0, hata.join(' | ') || boylar.join(', '));
  // Buyurken de ayirt edilmeli: iki ekinin siluetleri en cok %70 ortusur
  const ortak = [], ciftler = EKINLER.flatMap((a, i) => EKINLER.slice(i + 1).map((b) => [a, b]));
  for (const i of [1, 2]) for (const [a, b] of ciftler) {
    const A = ASAMALAR[a][i], B = ASAMALAR[b][i];
    let kes = 0, bir = 0;
    for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) { const m = opak(A, x, y), n = opak(B, x, y); kes += m && n; bir += m || n; }
    ortak.push([`${a}-${b} asama ${i}`, kes / bir]);
  }
  ok('2.2b buyuyen ekinlerin silueti birbirinden farkli', ortak.every(([, o]) => o <= 0.7), ortak.map(([ad, o]) => `${ad} %${Math.round(o * 100)}`).join(', '));
}

{
  const hata = [], ozet = [], topraklar = [ortL(png(res('farmland'))), ortL(png(res('farmland_wet')))];
  for (const id of EKINLER) {
    const olgun = renkKumesi(OLGUN[id]), H = ASAMALAR[id];
    const say = H.map((h) => dizi(h.w * h.h).filter((i) => opak(h, i % h.w, Math.floor(i / h.w)) && olgun.has(renk(h, i % h.w, Math.floor(i / h.w)))).length);
    const par = ortL(H[ASAMA - 1], (x, y, r) => olgun.has(r));
    ozet.push(`${id} ${say.at(-1)} piksel, parlaklik ${par.toFixed(2)}`);
    if (say.at(-1) < 12) hata.push(`${id}: son asamada ${say.at(-1)} olgun piksel`);
    if (say.slice(0, -1).some(Boolean)) hata.push(`${id}: olgun renk erken gorunuyor (${say.join('-')})`);
    if (!topraklar.every((t) => Math.abs(par - t) >= 0.15)) hata.push(`${id}: olgun renk toprakta secilmiyor (${par.toFixed(2)}; toprak ${topraklar.map((t) => t.toFixed(2)).join(', ')})`);
  }
  ok('2.3 olgun renk yalniz son asamada ve iki toprakta da secilir', hata.length === 0, hata.join(' | ') || ozet.join(', '));
  ok('2.3b ekinlerin olgun hali birbirinden farkli', new Set(EKINLER.map((id) => metin(ASAMALAR[id][ASAMA - 1]))).size === EKINLER.length);
}

/* --- istemci: gercek renderer, sahte resim ve tuval ------------------------ */
// Sahte Image: diskteki gercek PNG'yi okur (adres "/assets/...?v=..."); sahte fetch data/*.json'i
globalThis.Image = class {
  set src(v) {
    this._src = v;
    const dosya = abs(v.split('?')[0]);
    setTimeout(() => {
      if (!fs.existsSync(dosya)) { this.onerror(); return; }
      const d = decodePNG(fs.readFileSync(dosya));
      this.width = d.width; this.height = d.height;
      this.onload();
    }, 0);
  }
};
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(abs(url), 'utf8')) });
const istemci = (rel) => import(pathToFileURL(abs(rel)).href);
const { Data, PATHS, KARAKTER_GOLGE, loadContentData, buildImageManifest, loadImages } = await istemci('client/js/assets.js');
const { Renderer } = await istemci('client/js/render/renderer.js');
const { ENTITY } = await istemci('shared/constants.js');

await loadContentData();
const onYukleme = buildImageManifest({});
// Cizim testleri yalniz ON YUKLEME LISTESINDEKI resimleri gorur: listede olmayan, oyundaki gibi cizilmez
await loadImages(onYukleme.filter((u) => /farmland|crop_|wildfire_/.test(u)));
await loadImages([PATHS.sprite(KARAKTER_GOLGE), PATHS.character('base_light')]);

/** drawImage'in iki bicimini de (3 ve 9 degerli) o anki saydamlikla kaydeden sahte cizim baglami. */
function kayitci() {
  const yigin = [];
  return {
    log: [], globalAlpha: 1,
    drawImage(im, ...a) {
      const [sx, sy, w, h, dx, dy] = a.length === 2 ? [0, 0, im.width, im.height, ...a] : a;
      this.log.push({ ad: /(\w+)\.png/.exec(im._src)[1], sx, sy, w, h, dx, dy, alfa: this.globalAlpha });
    },
    save() { yigin.push(this.globalAlpha); }, restore() { this.globalAlpha = yigin.pop(); },
    setTransform() {}, fillRect() {}, strokeRect() {},
  };
}
const adlar = (c) => c.log.map((k) => k.ad).join(', ');
const tarlaE = (ek) => ({ id: 7, t: ENTITY.BUILD, k: 'farm_plot', rx: 40, ry: 48, animOffset: 0, ...ek });
/** Gercek Renderer yontemleri, yapicisiz (tarayici yok). */
const sahteR = (ek = {}) => Object.assign(Object.create(Renderer.prototype), { cam: { x: 0, y: 0, w: 200, h: 150 }, ...ek });
const entityCiz = (ek) => { const c = kayitci(); sahteR()._drawEntity(c, { e: tarlaE(ek), sx: 40, sy: 48 }, 0); return c; };
const zeminCiz = (ek) => { const c = kayitci(); sahteR()._drawTarlaZemini(c, [{ e: tarlaE(ek), sx: 40, sy: 48 }]); return c; };

{
  // Oyuncu ekili tarlanin ustunde (ayagi karonun alt kenarindan 4 px yukarida); gercek render()
  const c = kayitci(), bos = () => {};
  const oyuncu = { id: 1, t: ENTITY.PLAYER, rx: 40, ry: 44, ly: ['base_light'], animOffset: 0 };
  const world = { map: null, indoor: false, selfId: 1, ambiyansIsigi: () => 1, entities: new Map([[1, oyuncu], [7, tarlaE({ c: 'wheat', g: 2 })]]) };
  const s = sahteR({
    ctx: c, canvas: { width: 600, height: 450 }, world, pixelScale: 3, dpr: 1, zamanOfs: 0, canli: null, tilemap: null,
    ghost: null, shots: [], fires: [], _canliOrtam: {}, _drawPlots: (g) => g.log.push({ ad: 'parsel' }),
    _drawLight: bos, _drawParilti: bos, _drawWeather: bos, _drawLabels: bos,
  });
  s.render({ renderX: () => 40, renderY: () => 44, state: { facing: 'down', moving: false } }, null, 0);
  ok('2.4 cizim sirasi (K7): parsel siniri, toprak, golge, oyuncu, ekin',
    adlar(c) === 'parsel, farmland, karakter_golge, base_light, crop_wheat', adlar(c));
  const ekinli = entityCiz({ c: 'wheat', g: 2 }), ekinsiz = entityCiz({});
  ok('2.4b _drawEntity tarlada yalniz ekini cizer, topragi degil', adlar(ekinli) === 'crop_wheat' && adlar(ekinsiz) === '', `ekili: ${adlar(ekinli)} | ekinsiz: ${adlar(ekinsiz)}`);
  // Gece yuz isigi ekini _spriteBoxOf boyundaki tuvale cizer: kutu ekin hucresinin kendisi olmali
  const kutulu = sahteR()._spriteBoxOf(tarlaE({ c: 'wheat', g: 2 })), k = ekinli.log.at(-1);
  ok('2.4c _spriteBoxOf: ekili tarlada ekin hucresi (16x20) ve ekin tam o kutuya cizilir; asama hucresi dogru',
    kutulu?.w === 16 && kutulu?.h === 20 && k.sx === 32 && k.dx === 40 - 8 && k.dy === 48 - 20 && k.w === 16 && k.h === 20,
    `kutu ${JSON.stringify(kutulu)}, cizim ${JSON.stringify(k)}`);
  ok('2.4d _spriteBoxOf: ekinsiz tarlada null (toprak dik yuz sayilmaz)', sahteR()._spriteBoxOf(tarlaE({})) === null, JSON.stringify(sahteR()._spriteBoxOf(tarlaE({}))));
  // Kutusuz entity ekran kirpmasinda ayak + 64 px kuralina duser: kenardaki tarla kaybolmaz
  const gorunen = (x) => { const e = tarlaE({ rx: x }); return sahteR({ world: { entities: new Map([[7, e]]) } })._collectVisible({}, 0).length; };
  ok('2.4e ekinsiz tarla ekran kenarinda listede kalir, uzakta elenir', gorunen(-6) === 1 && gorunen(206) === 1 && gorunen(400) === 0);
  const g = kayitci();
  sahteR({ ghost: { def: Data.buildables.farm_plot, tx: 2, ty: 2, ok: true } })._drawGhost(g);
  ok('2.4f capa onizlemesi kuru topragi gosterir', adlar(g) === 'farmland' && g.log[0].dx === 32 && g.log[0].dy === 32, JSON.stringify(g.log));
}

{
  const beklenen = [[{}, 'farmland'], [{ w: 1 }, 'farmland_wet'], [{ d: 1 }, 'farmland_ruined'], [{ d: 1, w: 1 }, 'farmland_ruined'], [{ d: 1, w: 1, c: 'carrot', g: 3 }, 'farmland_ruined']];
  const cikan = beklenen.map(([ek]) => zeminCiz(ek));
  ok('2.5 _drawTarlaZemini: kuru, islak, yikik; yikik islagi yener', cikan.every((c, i) => adlar(c) === beklenen[i][1] && c.log[0].dx === 32 && c.log[0].dy === 32),
    beklenen.map(([ek], i) => `${JSON.stringify(ek)} -> ${adlar(cikan[i]) || 'hicbir sey'}`).join(' | '));
  const e = entityCiz({ d: 1, w: 1, c: 'carrot', g: 3 });
  ok('2.5b yikik + ekili tarlada ekin yine cizilir', adlar(e) === 'crop_carrot' && e.log[0].sx === 48, JSON.stringify(e.log));
}

{
  Data.crops.deneme = { id: 'deneme', sprite: 'resources/crop_deneme.png', stages: 4 };   // resmi yuklenmemis ekin
  const hata = [];
  for (const c of ['deneme', 'olmayan_ekin']) {
    try {
      const e = entityCiz({ c, g: 1 }), k = sahteR()._spriteBoxOf(tarlaE({ c, g: 1 })), z = zeminCiz({ c, g: 1 });
      if (e.log.length || k !== null) hata.push(`${c}: ${adlar(e)}, kutu ${JSON.stringify(k)}`);
      if (adlar(z) !== 'farmland') hata.push(`${c}: topragi yok`);
    } catch (err) { hata.push(`${c}: ${err.message}`); }
  }
  delete Data.crops.deneme;
  ok('2.6 resmi yuklenmemis ya da bilinmeyen ekin: hata yok, ekin cizilmez, toprak durur', hata.length === 0, hata.join(' | '));
}

ok('2.7 on yukleme listesinde tarlanin uc hali de var (K8)',
  ['farmland', 'farmland_wet', 'farmland_ruined'].every((ad) => onYukleme.includes(PATHS.sprite(res(ad)))),
  onYukleme.filter((u) => u.includes('farmland')).map((u) => u.split('/').pop()).join(', '));

/* ==========================================================================
 * 3) YILDIRIM ATESI
 * ========================================================================== */
console.log('\n--- yildirim atesi ---');

{
  const ADLAR = ['wildfire_a', 'wildfire_b'], kareler = ADLAR.map((ad) => png(res(ad)));
  const hata = ADLAR.map((ad) => tabloHatasi(ad, 32, 32)).filter(Boolean);
  ok('3.1 iki ates karesi tabloda, maskesiz, 32x32', hata.length === 0, hata.join(' | '));
  const yer = kareler.map((p) => p.rgba.subarray((p.h - 5) * p.w * 4));       // alttaki 5 satir: yanmis kutuk ve kul
  ok('3.1b iki karenin alevi farkli, alttaki 5 satiri birebir ayni', !ayni(...kareler) && Buffer.compare(...yer) === 0);
  const olcum = kareler.map((p) => {
    const dolu = dizi(p.w * p.h).filter((i) => opak(p, i % p.w, Math.floor(i / p.w)));
    const renkler = new Set(dolu.map((i) => renk(p, i % p.w, Math.floor(i / p.w))));
    return { ton: ALEV.filter((c) => renkler.has(c)).length, alt: kutu(p).y1, merkez: dolu.reduce((n, i) => n + (i % p.w) + 0.5, 0) / dolu.length };
  });
  ok('3.1c iki karede de en az dort alev tonu; alt satir dolu; agirlik merkezi x 16 +- 2',
    olcum.every((o) => o.ton >= 4 && o.alt === 31 && Math.abs(o.merkez - 16) <= 2), olcum.map((o) => `${o.ton} ton, alt satir ${o.alt}, merkez ${o.merkez.toFixed(1)}`).join(' | '));
}

{
  // addBolt'un biraktigi kayit: ates t0'da gorunur, until'de biter. Kamera kaymis: hedef ekran pikseli
  const ates = (ek = {}) => ({ x: 100, y: 90, t0: 10000, until: 23000, r: 88, ...ek });
  const ciz = (t, fires = [ates()]) => {
    const c = kayitci();
    sahteR({ ctx: c, cam: { x: 30, y: 20, w: 200, h: 150 }, fires })._drawFires(t);
    return { c, log: c.log, fires };
  };
  const ozet = (log) => log.map((k) => `${k.ad} ${k.dx},${k.dy} alfa ${k.alfa}`).join(' + ') || 'hicbir sey';
  const ardisik = dizi(4).map((i) => ciz(12000 + i * 110).log), [ilk, ikinci] = ardisik.map((l) => l[0]?.ad);
  ok('3.2 yanan ates cizilir (K9) ve 110 ms\'de bir oteki kareye gecer',
    [ilk, ikinci].sort().join() === 'wildfire_a,wildfire_b' && ardisik.every((l, i) => l.length === 1 && l[0].ad === (i % 2 ? ikinci : ilk)), ardisik.map(ozet).join(' | '));
  ok('3.2b ates ayagindan oturur: hedef x - 16, y - 32, tam 32x32 resim',
    ardisik.every(([k]) => k?.dx === 100 - 30 - 16 && k.dy === 90 - 20 - 32 && k.w === 32 && k.h === 32), ozet(ardisik[0]));
  const erken = ciz(9999), dogum = ciz(10000);
  ok('3.2c t0\'dan once cizilmez ama listede bekler, t0\'da gorunur', !erken.log.length && erken.fires.length === 1 && dogum.log.length === 1, `once: ${ozet(erken.log)} | t0: ${ozet(dogum.log)}`);
  const tam = ciz(23000 - 900), yari = ciz(23000 - 450), son = ciz(23000 - 45);
  ok('3.2d son 900 ms\'de solar, saydamlik cizimden sonra geri gelir',
    tam.log[0]?.alfa === 1 && Math.abs(yari.log[0]?.alfa - 0.5) < 1e-9 && son.log[0]?.alfa < 0.1 && yari.c.globalAlpha === 1, [tam, yari, son].map((s) => ozet(s.log)).join(' | '));
  const biten = ciz(23000, [ates({ x: 60 }), ates({ until: 30000 }), ates({ x: 140 })]);
  ok('3.2e suresi dolan listeden duser, yanan kalir', biten.fires.length === 1 && biten.fires[0].until === 30000 && biten.log.length === 1 && biten.log[0].dx === 54,
    `${biten.fires.length} ates, cizilen: ${ozet(biten.log)}`);
}

ok('3.3 on yukleme listesinde atesin iki karesi de var (K9)',
  ['wildfire_a', 'wildfire_b'].every((ad) => onYukleme.includes(PATHS.sprite(res(ad)))), onYukleme.filter((u) => u.includes('wildfire')).join(', '));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
