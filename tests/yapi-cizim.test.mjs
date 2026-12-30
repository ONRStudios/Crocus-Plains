/**
 * KURULABILIR, EKIN, YANGIN VE HAVA CIZIMLERI - tools/dunya/yapi.js, ekin.js, yangin.js,
 * canli.js ve uretilmis assets/sprites/resources/* ile canli/* dosyalari (diskteki
 * PNG'ler). Sunucu gerekmez.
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
 *          iki kare de on yuklenir (3.3); ayak sirasina girer (3.4), dustugu sahnede kalir (3.5)
 *   4.x  yagmur, sis ve simsek
 *        - damla dustugu yone egik, sicrama acilir, simsek parcalari dikissiz dizilir (4.1)
 *        - yagis konumlari (client/js/canli/yagis.js): sayi, hareket, dunyaya baglilik,
 *          kenarda belirip kaybolmama, iki hava bir arada (4.2 - 4.6)
 *        - istemci: resim yokken ve bilinmeyen turde hata yok (4.7), yildirim (4.8),
 *          cizim sirasi (4.9); gercek Renderer yontemleri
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
import { CANLI_CIZIMLERI } from '../tools/dunya/canli.js';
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
const { YAGIS, Yagis, simsekParcalari } = await istemci('client/js/canli/yagis.js');
const { CANLI_CIZIM, canliDosya } = await istemci('shared/canliCizim.js');
const { ENTITY } = await istemci('shared/constants.js');

await loadContentData();
const onYukleme = buildImageManifest({});
// Cizim testleri yalniz ON YUKLEME LISTESINDEKI resimleri gorur: listede olmayan, oyundaki gibi cizilmez
await loadImages(onYukleme.filter((u) => /farmland|crop_|wildfire_|tree_oak|fence_wood/.test(u)));
await loadImages([PATHS.sprite(KARAKTER_GOLGE), PATHS.character('base_light')]);

/**
 * drawImage'in iki bicimini de (3 ve 9 degerli) o anki saydamlikla kaydeden sahte cizim baglami.
 * Aynali cizim (translate + scale(-1, 1)) sonuctaki ekran kutusuyla yazilir. Vektor cizim
 * yontemleri (beginPath, stroke...) BILEREK yok: cagiran kod hata verir.
 */
function kayitci() {
  const yigin = [];
  let k = { x: 0, y: 0, ayna: false };
  return {
    log: [], dolgu: 0, globalAlpha: 1,
    drawImage(im, ...a) {
      const [sx, sy, w, h, dx, dy] = a.length === 2 ? [0, 0, im.width, im.height, ...a] : a;
      this.log.push({
        ad: /(\w+)\.png/.exec(im._src)[1], sx, sy, w, h,
        dx: k.ayna ? k.x - dx - w : k.x + dx, dy: k.y + dy, alfa: this.globalAlpha, ayna: k.ayna,
      });
    },
    save() { yigin.push([this.globalAlpha, k]); }, restore() { [this.globalAlpha, k] = yigin.pop(); },
    translate(x, y) { k = { ...k, x: k.x + x, y: k.y + y }; }, scale(x) { k = { ...k, ayna: x < 0 }; },
    setTransform() {}, strokeRect() {}, fillRect() { this.dolgu++; },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
}
const adlar = (c) => c.log.map((k) => k.ad).join(', ');
const tarlaE = (ek) => ({ id: 7, t: ENTITY.BUILD, k: 'farm_plot', rx: 40, ry: 48, animOffset: 0, ...ek });
/** Gercek Renderer yontemleri, yapicisiz (tarayici yok). */
const sahteR = (ek = {}) => Object.assign(Object.create(Renderer.prototype), {
  cam: { x: 0, y: 0, w: 200, h: 150 }, yagis: new Yagis(), bolts: [], _simsek: [], fires: [], _atesOgeler: [], world: {}, ...ek,
});
/** Sahnenin havasi (world.js arayuzu): t = gecisin ilerlemesi, onceki = sonen hava. */
const hava = (weather, weatherPrev = 'clear', t = 1) => ({
  weather, weatherPrev, weatherT: () => t, weatherMix: () => Data.weatherTypes[weather] || null,
});
/**
 * Gercek render(). Varsayilan: oyuncu ekili tarlanin ustunde (ayagi karonun alt kenarindan 4 px
 * yukarida). ben: oyuncunun yeri (kamera ortasi), varliklar: oteki entity'ler, sahne: sahne kimligi,
 * t: cizim zamani (ms); kalani Renderer alanlari.
 */
function kareCiz(havasi, { ben: [bx, by] = [40, 44], varliklar = [tarlaE({ c: 'wheat', g: 2 })], sahne = 'a', t = 0, ...ek } = {}) {
  const c = kayitci(), bos = () => {};
  const oyuncu = { id: 1, t: ENTITY.PLAYER, rx: bx, ry: by, ly: ['base_light'], animOffset: 0 };
  const world = {
    map: null, indoor: false, selfId: 1, sceneId: sahne, ambiyansIsigi: () => 1, currentLight: () => 0.3, currentTint: () => [10, 16, 40],
    entities: new Map([oyuncu, ...varliklar].map((e) => [e.id, e])), ...havasi,
  };
  const s = sahteR({
    ctx: c, canvas: { width: 600, height: 450 }, world, pixelScale: 3, dpr: 1, zamanOfs: 0, canli: null, tilemap: null,
    ghost: null, shots: [], _canliOrtam: {}, _drawPlots: (g) => g.log.push({ ad: 'parsel' }),
    _drawLight: () => c.log.push({ ad: 'isik' }), _drawParilti: bos, _drawLabels: bos, ...ek,
  });
  s.render({ renderX: () => bx, renderY: () => by, state: { facing: 'down', moving: false } }, null, t);
  return c;
}
/** Cizim adlari, art arda ayni olanlar bir kez. */
const adSirasi = (c) => c.log.map((k) => k.ad).filter((a, i, d) => a !== d[i - 1]).join(', ');
const entityCiz = (ek) => { const c = kayitci(); sahteR()._drawEntity(c, { e: tarlaE(ek), sx: 40, sy: 48 }, 0); return c; };
const zeminCiz = (ek) => { const c = kayitci(); sahteR()._drawTarlaZemini(c, [{ e: tarlaE(ek), sx: 40, sy: 48 }]); return c; };

{
  const c = kareCiz(hava('clear'));
  ok('2.4 cizim sirasi (K7): parsel siniri, toprak, golge, oyuncu, ekin',
    adlar(c) === 'parsel, farmland, karakter_golge, base_light, crop_wheat, isik', adlar(c));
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

/** addBolt'un biraktigi kayit: ates t0'da gorunur, until'de biter. */
const ates = (ek = {}) => ({ x: 100, y: 90, t0: 10000, until: 23000, r: 88, sahne: 'a', ...ek });

{
  // Gercek render(): oyuncu 130,99'da, kamera 30,20'ye oturur
  const ciz = (t, fires = [ates()]) => {
    const c = kareCiz(hava('clear'), { ben: [130, 99], varliklar: [], fires, t });
    return { c, log: c.log.filter((k) => k.ad.startsWith('wildfire')), fires };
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

{
  // Ates ayagina gore siralanir: kendi kutugunun (ayni x, y) ustunde, onunde duranin altinda
  const kutuk = { id: 9, t: ENTITY.NODE, k: 'tree_oak', s: 'empty', x: 100, y: 90, rx: 100, ry: 90 };
  const citE = { id: 8, t: ENTITY.BUILD, k: 'fence_wood', s: 'set', rx: 100, ry: 96, animOffset: 0 };
  const kare = (by, varliklar, fires = [ates()]) => kareCiz(hava('clear'), { ben: [100, by], varliklar, fires, t: 12000 });
  const sade = (c) => adSirasi(c).replaceAll('wildfire_b', 'wildfire_a').replace(/^parsel, karakter_golge, |, isik$/g, '');
  const onde = kare(100, [kutuk]), arkada = kare(80, [kutuk]), hizada = kare(90.5, [kutuk]);
  ok('3.4 atesin onundeki (10 px guney) oyuncu atesi orter: kutuk, ates, oyuncu, sonra isik',
    sade(onde) === 'tree_oak_stump, wildfire_a, base_light' && sade(hizada) === sade(onde) && adlar(onde).endsWith('isik'), adSirasi(onde));
  ok('3.4b atesin arkasindaki (10 px kuzey) oyuncuyu ates orter', sade(arkada) === 'base_light, tree_oak_stump, wildfire_a', adSirasi(arkada));
  const citli = kare(80, [citE, kutuk]);
  ok('3.4c atesin onundeki cit atesi orter', sade(citli) === 'base_light, tree_oak_stump, wildfire_a, fence_wood', adSirasi(citli));
  ok('3.4d atesin yer lekesi yok', onde.dolgu === kare(100, [kutuk], []).dolgu, `${onde.dolgu} dolgu`);
  const s = sahteR({ fires: [ates()], world: { sceneId: 'a', entities: new Map() } }), al = () => s._collectVisible({}, 12000);
  const [once, sonra] = [al(), al()];
  ok('3.4e kare basina yeni nesne yok: sonraki karede ayni oge', once.length === 1 && once[0] === sonra[0], `${once.length} oge`);
}

{
  // Ates dustugu sahnede kalir: baska sahnede ne cizimi ne isigi var, saati isler, donunce yine yanar
  const simdi = 50000, R = sahteR({ world: { sceneId: 'a' }, zamanOfs: 0 });
  performance.now = () => simdi;
  try { R.addBolt({ x: 100, y: 90, fire: { ms: 13000, r: 88 } }); } finally { delete performance.now; }
  const bak = (sahne, t) => {
    const isik = [];
    const c = kareCiz(hava('storm'), {
      ben: [100, 100], varliklar: [], fires: R.fires, sahne, t, _drawLight: Renderer.prototype._drawLight,
      lightCanvas: { width: 200, height: 150, _src: 'isik.png' }, lightCtx: { ...kayitci(), clearRect() {} },
      _punchLight: (lc, x, y, r, ms, anahtar) => { isik.push(String(anahtar)); }, _duzPerde: () => null, _drawLitFaces() {}, _delikleriAc() {},
    });
    return { ates: c.log.filter((k) => k.ad.startsWith('wildfire')).length, isik: isik.filter((k) => k.startsWith('fire')).length, kalan: R.fires.length };
  };
  const [disarida, iceride, donuste] = [bak('a', 53000), bak('b', 54000), bak('a', 55000)], bicim = (o) => `${o.ates} ates ${o.isik} isik`;
  ok('3.5 ates baska sahnede ne cizilir ne isik verir; donunce yine yanar',
    bicim(disarida) === '1 ates 1 isik' && bicim(iceride) === '0 ates 0 isik' && bicim(donuste) === bicim(disarida),
    `dustugu sahne: ${bicim(disarida)} | baska sahne: ${bicim(iceride)} | donuste: ${bicim(donuste)}`);
  ok('3.5b baska sahnedeyken de suresi isler', iceride.kalan === 1 && bak('b', 63000).kalan === 0, `${R.fires.length} ates kaldi`);
  // Yeni sahnenin yildirimi harita inerken gelebilir: kimlik ilk await'ten once degismeli
  const gir = /async function enterScene[\s\S]*?\n}/.exec(fs.readFileSync(abs('client/js/main.js'), 'utf8').replaceAll('\r', ''))[0];
  const yeri = gir.indexOf('world.sceneId = m.scene.id');
  ok('3.5c sahne kimligi harita beklenmeden degisir (yildirim yanlis sahneye yazilmaz)', yeri > 0 && yeri < gir.indexOf('await load'), `yer ${yeri}`);
}

/* ==========================================================================
 * 4) YAGMUR, SIS VE SIMSEK
 * ========================================================================== */
console.log('\n--- yagmur, sis ve simsek ---');

// Olcu, kare sayisi ve capa CANLI_CIZIM tablosundan okunur; burada yalniz cizim kurallari denetlenir
const HAVA_ADLARI = ['yagmur_damla', 'firtina_damla', 'sicrama', 'sis_tul', 'simsek', 'simsek_vurus'];
/** Yatay seridin k. karesi: { w, h, rgba }. */
const kareAl = (ad, k) => {
  const p = png(canliDosya(ad)), { w } = CANLI_CIZIM[ad], rgba = new Uint8Array(w * p.h * 4);
  for (let y = 0; y < p.h; y++) rgba.set(p.rgba.subarray((y * p.w + k * w) * 4, (y * p.w + (k + 1) * w) * 4), y * w * 4);
  return { w, h: p.h, rgba };
};
const kareler = (ad) => dizi(CANLI_CIZIM[ad].kare).map((k) => kareAl(ad, k));
const alfaAl = (p, x, y) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? 0 : p.rgba[(y * p.w + x) * 4 + 3]);
const ort = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
{
  const eksik = HAVA_ADLARI.filter((ad) => !fs.existsSync(abs(`assets/sprites/${canliDosya(ad)}`)));
  ok('4.1 alti hava cizimi uretilmis', eksik.length === 0, eksik.join(', '));
  if (!eksik.length) {
    const hata = HAVA_ADLARI.filter((ad) => {
      const t = CANLI_CIZIMLERI[ad](), p = png(canliDosya(ad)), c = CANLI_CIZIM[ad];
      return !ayni(p, { w: t.w, h: t.h, rgba: t.d }) || p.w !== c.w * c.kare || p.h !== c.h || c.isik;
    });
    ok('4.1b diskteki PNG cizimle ayni, olcusu tablodaki gibi (w x kare, h), isik katmanina girmez', hata.length === 0, hata.join(', '));

    const egim = ['yagmur_damla', 'firtina_damla'].map((ad) => {
      const p = kareAl(ad, 0), dolu = dizi(p.h).map((y) => dizi(p.w).filter((x) => opak(p, x, y))).filter((s) => s.length);
      return [ad, ort(dolu[0]), ort(dolu.at(-1)), dolu.length];
    });
    ok('4.1c damla dustugu yone egik (K10): ustu altindan sagda', egim.every(([, ust, alt]) => ust > alt),
      egim.map(([ad, ust, alt, n]) => `${ad} ${ust} -> ${alt}, ${n} opak satir`).join(' | '));

    const acilma = kareler('sicrama').map((p) => kutu(p)?.w ?? 0);
    ok('4.1d sicrama uc karede acilir', acilma.length === 3 && acilma[0] > 0 && acilma[0] < acilma[1] && acilma[1] < acilma[2], acilma.join(' -> '));

    const tul = kareler('sis_tul').map((p) => {
      const enCok = Math.max(...dizi(p.w * p.h).map((i) => p.rgba[i * 4 + 3]));
      const kenar = dizi(p.h).every((y) => alfaAl(p, 0, y) === 0 && alfaAl(p, p.w - 1, y) === 0);
      // dama: dort komsusu saydam ama capraz komsusu dolu piksel
      const dama = dizi(p.w * p.h).filter((i) => {
        const x = i % p.w, y = Math.floor(i / p.w);
        return alfaAl(p, x, y) > 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => alfaAl(p, x + a, y + b) === 0)
          && [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => alfaAl(p, x + a, y + b) > 0);
      }).length;
      return { enCok, kenar, dama };
    });
    ok('4.1e sis tulu soluk (en cok alfa 90), kenari dama gecisli, yan sutunlari saydam',
      tul.every((t) => t.enCok > 0 && t.enCok <= 90 && t.kenar && t.dama >= 20), tul.map((t) => `alfa ${t.enCok}, dama ${t.dama}`).join(' | '));

    const S = CANLI_CIZIM.simsek, orta = [S.w / 2 - 1, S.w / 2], dip = `${orta[0]},${S.h - 1}`;
    const simsek = kareler('simsek').map((p) => {
      const uc = [0, p.h - 1].map((y) => dizi(p.w).filter((x) => opak(p, x, y)).join());
      // kol dibinden tepesine opak piksellerden kopmadan gidiliyor mu?
      const gorulen = new Set([dip]), sira = [[orta[0], S.h - 1]];
      while (sira.length) {
        const [x, y] = sira.pop();
        for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
          const [u, v] = [x + a, y + b];
          if (u < 0 || v < 0 || u >= p.w || v >= p.h || !opak(p, u, v) || gorulen.has(`${u},${v}`)) continue;
          gorulen.add(`${u},${v}`); sira.push([u, v]);
        }
      }
      return { uc: uc.join(' / '), kopuksuz: gorulen.has(`${orta[0]},0`), p };
    });
    ok('4.1f simsek parcasi: ilk ve son satirda yalniz orta iki sutun opak, arasi kopuksuz; capasi orta alt',
      simsek.every((s) => s.uc === `${orta} / ${orta}` && s.kopuksuz) && S.ox === S.w / 2 && S.oy === S.h, simsek.map((s) => s.uc).join(' | '));
    // Ust uste ve aynali dizilince dikis olmasin: uc satirlari butun karelerde ayni ve simetrik
    const satir = (p, y) => dizi(p.w).map((x) => [renk(p, x, y), alfaAl(p, x, y)].join('/'));
    const uclar = simsek.flatMap(({ p }) => [satir(p, 0), satir(p, p.h - 1)]);
    ok('4.1g simsek uclari butun karelerde ayni ve simetrik', new Set(uclar.map(String)).size === 1 && String(uclar[0]) === String([...uclar[0]].reverse()));
  }
}

/** Yagis nesneleri yeniden kullanir: sonuc karsilastirilacaksa kopyasi alinir. */
const kopya = (liste) => liste.map((p) => ({ ...p }));
const kam = (w, h, x = 0, y = 0) => ({ x, y, w, h });
const YAGANLAR = ['rain', 'storm'];
{
  const hata = [], oran = [];
  for (const tur of YAGANLAR) {
    const { alan } = YAGIS[tur], boy = [];
    for (const c of [kam(320, 180, 731, 412), kam(640, 360, 731.5, 412.25), kam(40, 30, -20, -8), kam(2560, 200, 100, 5)]) for (const [t, guc] of [[0, 1], [7.3, 1], [51234.567, 0.5]]) {
      const L = new Yagis().damlalar(tur, guc, t, c), bek = Math.round(c.w * c.h / alan * guc);
      if (L.length !== bek) hata.push(`${tur} ${c.w}x${c.h} guc ${guc}: ${L.length} damla, beklenen ${bek}`);
      const tasan = L.filter((p) => !(p.x >= c.x - 12 && p.x <= c.x + c.w + 12 && p.y >= c.y - 12 && p.y <= c.y + c.h + 12)).length;
      if (tasan) hata.push(`${tur} ${c.w}x${c.h}: ${tasan} damla gorusten uzakta`);
      const ceyrek = new Set(L.filter((p) => p.x >= c.x && p.x < c.x + c.w && p.y >= c.y && p.y < c.y + c.h).map((p) => `${p.x < c.x + c.w / 2},${p.y < c.y + c.h / 2}`));
      if (c.w >= 320 && ceyrek.size !== 4) hata.push(`${tur} ${c.w}x${c.h} t ${t}: ${ceyrek.size} ceyrekte damla var`);
      if (t === 0) boy.push(L.length);
    }
    oran.push([tur, boy[0], boy[1]]);
  }
  ok('4.2 damla sayisi alana gore, hepsi gorus + 12 px icinde, dort ceyrekte de var', hata.length === 0, hata.slice(0, 4).join(' | '));
  ok('4.2b 640x360\'ta 320x180\'in 4 kati damla', oran.every(([, a, b]) => Math.abs(b / a - 4) < 0.02), oran.map((o) => o.join(' ')).join(' | '));
}

{
  const hata = [], c = kam(320, 180, 700, 300);
  for (const tur of YAGANLAR) {
    const Y = new Yagis(), { hiz, egim } = YAGIS[tur];
    const a = kopya(Y.damlalar(tur, 1, 12.5, c)), b = kopya(Y.damlalar(tur, 1, 12.51, c));
    const suren = a.map((p, i) => [b[i].x - p.x, b[i].y - p.y]).filter(([x, y]) => Math.abs(x) < 50 && Math.abs(y) < 50);
    if (!a.length || suren.length < a.length * 0.8) hata.push(`${tur}: ${suren.length}/${a.length} damla sarmadan suruyor`);
    if (!suren.every(([x, y]) => Math.abs(x + hiz * egim * 0.01) < 1e-6 && Math.abs(y - hiz * 0.01) < 1e-6)) hata.push(`${tur}: adim ${suren[0]}`);
    // Oyuncu yurur: iki goruste de kalan damla dunyada yerinde durur (yagmur ekranla kaymaz)
    const c2 = kam(320, 180, 710, 306), d = kopya(Y.damlalar(tur, 1, 12.5, c2));
    const icte = (p, k) => p.x > k.x - 12 && p.x < k.x + k.w + 12 && p.y > k.y - 12 && p.y < k.y + k.h + 12;
    const kalan = a.map((p, i) => [p, d[i]]).filter(([p]) => icte(p, c2));
    if (kalan.length < a.length * 0.8 || !kalan.every(([p, q]) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6)) hata.push(`${tur}: kamera kayinca damla da kaydi (${kalan.length} damla)`);
  }
  ok('4.3 damla sag ustten sol alta duser ve dunyaya bagli (K10)', hata.length === 0, hata.join(' | '));
}

/** Cizim kutusu gorusun disinda mi? (1 px yuvarlama payi) */
const disarida = (p, c) => {
  const o = CANLI_CIZIM[p.ad], l = p.x - o.ox, u = p.y - o.oy;
  return l + o.w <= c.x + 1 || l >= c.x + c.w - 1 || u + o.h <= c.y + 1 || u >= c.y + c.h - 1;
};
{
  // Sarma (bir kenardan cikip otekinden girme) yalniz gorunmezken olur: ne zamanla ne yuruyunce
  const hata = [], Y = new Yagis();
  const izle = (ad, uret, adim) => {
    let once = null, sarma = 0;
    for (let i = 0; i < 1500; i++) {
      const [L, c] = uret(i), simdi = kopya(L);
      if (once) simdi.forEach((p, k) => {
        const o = once.L[k];
        if (Math.abs(p.x - o.x) < adim && Math.abs(p.y - o.y) < adim) return;
        sarma++;
        if (!disarida(o, once.c) || !disarida(p, c)) hata.push(`${ad}: (${o.x.toFixed(1)}, ${o.y.toFixed(1)}) -> (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
      });
      once = { L: simdi, c };
    }
    if (!sarma) hata.push(`${ad}: hic sarma olmadi, test bir sey olcmuyor`);
  };
  const sabit = kam(320, 180, 90, 40), yurur = (i) => kam(320, 180, 90 + i, 40 + i * 0.6);
  for (const tur of YAGANLAR) {
    izle(`${tur} zamanla`, (i) => [Y.damlalar(tur, 1, i / 1000, sabit), sabit], 5);
    izle(`${tur} yuruyunce`, (i) => [Y.damlalar(tur, 1, 3, yurur(i)), yurur(i)], 5);
  }
  izle('sis zamanla', (i) => [Y.sisler(1, i / 20, sabit), sabit], 5);
  izle('sis yuruyunce', (i) => [Y.sisler(1, 3, yurur(i)), yurur(i)], 5);
  ok('4.3b damla ve sis tulu kenarda birden belirip kaybolmaz', hata.length === 0, `${hata.length} hata; ${hata.slice(0, 3).join(' | ')}`);
}

{
  const hata = [];
  let sayi = 0, dongu = 0;
  for (const tur of YAGANLAR) {
    const Y = new Yagis(), c = kam(320, 180, 500, 200), izler = [];
    for (let i = 0; i < 400; i++) Y.sicramalar(tur, 1, 20 + i / 100, c).forEach((p, k) => {
      const iz = (izler[k] ||= []), son = iz.at(-1);
      if (son && son.x === p.x && son.y === p.y) son.kare.push(p.kare); else iz.push({ x: p.x, y: p.y, kare: [p.kare] });
    });
    sayi += izler.length;
    if (izler.length !== Math.round(320 * 180 / YAGIS[tur].sicramaAlan)) hata.push(`${tur}: ${izler.length} sicrama`);
    for (const iz of izler) for (const d of iz.slice(1, -1)) {     // ilk ve son dongu yarim olabilir
      dongu++;
      if (d.kare.filter((v, i) => v !== d.kare[i - 1]).join() !== '0,1,2') hata.push(`${tur}: kareler ${d.kare.join('')}`);
    }
    if (izler.some((iz) => iz.length < 4)) hata.push(`${tur}: sicrama yer degistirmiyor`);
    if (izler.every((iz) => Math.abs(iz[1].kare.length - iz[0].kare.length) < 1)) hata.push(`${tur}: butun sicramalar ayni anda basliyor`);
    // yuruyunce de yerinde
    const a = kopya(Y.sicramalar(tur, 1, 20, c)), b = kopya(Y.sicramalar(tur, 1, 20, kam(320, 180, 510, 206)));
    const ayniYer = a.filter((p, i) => Math.abs(p.x - b[i].x) < 1e-6 && Math.abs(p.y - b[i].y) < 1e-6).length;
    if (ayniYer < a.length * 0.7) hata.push(`${tur}: kamera kayinca sicrama da kaydi`);
  }
  ok('4.4 sicrama bir dongu boyunca ayni dunya noktasinda 0 -> 1 -> 2, sonraki dongude baska yerde', hata.length === 0 && dongu > 100, hata.slice(0, 4).join(' | ') || `${sayi} sicrama, ${dongu} dongu`);
}

{
  const Y = new Yagis(), c = kam(640, 360, 300, 200), hata = [];
  const a = kopya(Y.sisler(1, 40, c)), b = kopya(Y.sisler(1, 40.5, c)), y = kopya(Y.sisler(0.5, 40, c));
  if (!(a.length >= 4 && a.length <= 12 && a.every((p) => p.ad === 'sis_tul'))) hata.push(`${a.length} tul`);
  const hizlar = a.map((p, i) => Math.abs(b[i].x - p.x) / 0.5).filter((v) => v < 100);
  if (!hizlar.length || hizlar.some((v) => v < 4 || v > 14)) hata.push(`hizlar ${hizlar.map((v) => v.toFixed(1)).join(', ')}`);
  if (a.some((p, i) => !(p.alfa > 0) || Math.abs(y[i].alfa - p.alfa / 2) > 1e-9)) hata.push('alfa guc ile orantili degil');
  if (new Set(a.map((p) => p.kare)).size !== CANLI_CIZIM.sis_tul.kare) hata.push('butun tul cizimleri kullanilmali');
  const d = kopya(Y.sisler(1, 40, kam(640, 360, 310, 206))), duran = a.filter((p, i) => Math.abs(p.x - d[i].x) < 1e-6 && Math.abs(p.y - d[i].y) < 1e-6).length;
  if (duran < a.length * 0.7) hata.push('kamera kayinca tul de kaydi');
  if (Y.sisler(0.01, 40, c).length) hata.push('guc 0.01\'de tul var');
  ok('4.5 sis tulu: en cok 12, yavas kayar (4-14 px/sn), guc kadar gorunur, dunyaya bagli', hata.length === 0, hata.join(' | ') || `${a.length} tul, hiz ${Math.min(...hizlar).toFixed(1)}-${Math.max(...hizlar).toFixed(1)}`);
}

{
  const Y = new Yagis(), c = kam(320, 180), hata = [];
  const bak = (tur, guc) => {
    const { damla, alan, sicramaAlan } = YAGIS[tur], D = Y.damlalar(tur, guc, 5, c), S = Y.sicramalar(tur, guc, 5, c);
    if (D.length !== Math.round(57600 / alan * guc) || D.some((p) => p.ad !== damla || p.alfa !== guc)) hata.push(`${tur} ${guc}: ${D.length} ${D[0]?.ad} alfa ${D[0]?.alfa}`);
    if (S.length !== Math.round(57600 / sicramaAlan * guc) || S.some((p) => p.ad !== 'sicrama' || p.alfa !== guc)) hata.push(`${tur} ${guc}: ${S.length} sicrama`);
    return [...D, ...S];
  };
  // Gecis: ayni karede once sonen hava, sonra acilan; liste yeniden kullanildigi halde karismaz
  bak('rain', 0.3);
  const ilk = new Set(bak('storm', 0.7));
  bak('rain', 0.3);
  const ikinci = bak('storm', 0.7);
  ok('4.6 ayni Yagis ile arka arkaya iki hava: her cagri kendi adini, sayisini ve gucunu verir', hata.length === 0, hata.join(' | '));
  ok('4.6b kare basina yeni nesne yok: sonraki karede ayni Parcalar', ikinci.length > 0 && ikinci.every((p) => ilk.has(p)), `${ikinci.filter((p) => !ilk.has(p)).length} yeni nesne`);
  const dolu = [['rain', 0], ['rain', 0.01], ['storm', -0.2], ['clear', 1], ['fog', 1], ['dolu_yagisi', 1], [undefined, 1]]
    .filter(([tur, guc]) => Y.damlalar(tur, guc, 5, c).length || Y.sicramalar(tur, guc, 5, c).length);
  ok('4.6c gucu bitmis, acik, sisli ve bilinmeyen havada damla ve sicrama yok', dolu.length === 0, JSON.stringify(dolu));
}

{
  const havaCiz = (w, ek = {}) => { const c = kayitci(); const s = sahteR({ ctx: c, world: w, ...ek }); s._drawSicramalar(2000); s._drawWeather(2000); s._drawBolts(); return { c, s }; };
  const yildirim = () => ({ bolts: [{ x: 100, y: 130, t0: performance.now(), seed: 321.5 }] });
  const dene = (islem) => { try { return islem(); } catch (err) { return { hata: err.message }; } };
  const resimsiz = ['rain', 'storm', 'fog'].map((t) => dene(() => havaCiz(hava(t), yildirim())));
  ok('4.7 hava resimleri yuklenmemisken hata yok, perde ve parlama yine var', resimsiz.every((s) => !s.hata && s.c.log.length === 0 && s.c.dolgu === 2), resimsiz.map((s) => s.hata || `${s.c.log.length} cizim, ${s.c.dolgu} dolgu`).join(' | '));

  await loadImages(onYukleme.filter((u) => HAVA_ADLARI.some((ad) => u.includes(canliDosya(ad)))));
  const bilinmeyen = [hava('dolu_yagisi'), hava('dolu_yagisi', 'baska', 0.5), hava(undefined, undefined, 1)].map((w) => dene(() => havaCiz(w)));
  ok('4.7b bilinmeyen havada hata yok, hicbir sey cizilmez', bilinmeyen.every((s) => !s.hata && s.c.log.length === 0), bilinmeyen.map((s) => s.hata || adlar(s.c)).join(' | '));
  const govdeler = ['_drawWeather', '_drawSicramalar', '_drawBolts'].filter((ad) => /\.stroke\(|\.lineTo\(/.test(Renderer.prototype[ad]));
  ok('4.7c yagmur ve simsek cizgi cizmez, yalniz PNG', govdeler.length === 0 && !('_drawYagis' in Renderer.prototype), govdeler.join(', '));

  const say = (c, ad) => c.log.filter((k) => k.ad === ad);
  const yagmurlu = havaCiz(hava('rain')).c, gecis = havaCiz(hava('storm', 'rain', 0.7)).c;
  ok('4.7d yagmurda damla ve sicrama gorunur', say(yagmurlu, 'yagmur_damla').length >= 20 && say(yagmurlu, 'sicrama').length >= 3 && !say(yagmurlu, 'sis_tul').length, adSirasi(yagmurlu));
  const r = say(gecis, 'yagmur_damla'), f = say(gecis, 'firtina_damla'), az = (a, b) => Math.abs(a - b) < 1e-9;
  ok('4.7e gecis: sonen yagmur ile acilan firtina birlikte, her biri kendi gucuyle',
    r.length >= 5 && f.length >= 30 && r.every((k) => az(k.alfa, 0.3)) && f.every((k) => az(k.alfa, 0.7)), `${r.length} yagmur, ${f.length} firtina damlasi`);
  const sisli = [havaCiz(hava('fog')), havaCiz(hava('clear', 'fog', 0.75)), havaCiz(hava('fog', 'fog', 0.4))].map((s) => say(s.c, 'sis_tul'));
  ok('4.7f sis tulu yalniz sisin payiyla, acilirken solar', sisli.every((L) => L.length) && [1, 0.25, 1].every((a, i) => sisli[i].every((k) => az(k.alfa, a))), sisli.map((L) => `${L.length} tul alfa ${L[0]?.alfa}`).join(' | '));
}

{
  // Yildirim performance.now() ile yasar: saat dusmesinden `gecen` ms sonrada durdurulur
  const ciz = (gecen, ek = {}) => {
    const c = kayitci(), s = sahteR({ ctx: c, cam: { x: 30.5, y: 20.25, w: 200, h: 150 }, bolts: [{ x: 100, y: 130, seed: 321.5, t0: 5000, ...ek }] });
    performance.now = () => 5000 + gecen;
    try { s._drawBolts(); } finally { delete performance.now; }
    return { c, s, P: c.log.filter((k) => k.ad === 'simsek'), V: c.log.filter((k) => k.ad === 'simsek_vurus') };
  };
  const K = CANLI_CIZIM.simsek, U = CANLI_CIZIM.simsek_vurus;
  const { P, V, c } = ciz(0), [hx, hy] = [Math.round(100 - K.ox - 30.5) + K.ox, Math.round(130 - K.oy - 20.25) + K.oy];
  ok('4.8 simsek vurus noktasindan ekranin ustune kesintisiz dizilir',
    P.length >= 3 && P.every((k, i) => k.dx === hx - K.ox && k.w === K.w && k.h === K.h && k.dy + K.h === (i ? P[i - 1].dy : hy)) && P.at(-1).dy <= 0 && P.at(-1).dy > -K.h,
    `vurus ${hx},${hy}; ${P.map((k) => `${k.dy}..${k.dy + K.h}`).join(', ')}`);
  ok('4.8b yerde vurus parlamasi, ekranda beyaz parlama', V.length === 1 && Math.abs(V[0].dx + U.ox - hx) <= 1 && Math.abs(V[0].dy + U.oy - hy) <= 1 && c.dolgu === 1, JSON.stringify(V));
  const bicim = (s) => s.P.map((k) => `${k.sx}${k.ayna ? 'a' : ''}`).join(' '), tekrar = [0, 40, 80].map((ms) => bicim(ciz(ms)));
  const cesit = new Set(dizi(12).map((i) => bicim(ciz(0, { seed: i * 77.7 }))));
  ok('4.8c yildirim gorunurken bicim degistirmez; her yildirim baska, aynalilar da var', new Set(tekrar).size === 1 && cesit.size >= 6 && [...cesit].join().includes('a'), `${tekrar[0]} | ${cesit.size} bicim`);
  const [orta, sonra, biten] = [62, 150, 700].map((ms) => ciz(ms));
  ok('4.8d kol ilk 124 ms\'de soner, sonra yalniz parlama, 620 ms\'de listeden duser',
    Math.abs(orta.P[0]?.alfa - 0.5) < 1e-9 && orta.c.globalAlpha === 1 && sonra.c.log.length === 0 && sonra.c.dolgu === 1 && sonra.s.bolts.length === 1 && biten.s.bolts.length === 0 && biten.c.dolgu === 0,
    `62 ms alfa ${orta.P[0]?.alfa.toFixed(2)}, 150 ms ${sonra.c.log.length} cizim ${sonra.c.dolgu} dolgu, 700 ms ${biten.s.bolts.length} yildirim`);
  const L = [], ust = simsekParcalari({ x: 50, y: -30, seed: 5 }, kam(200, 150), L);
  ok('4.8e vurus ekranin ustundeyse kol yok; verilen dizi doner', ust === L && !L.some((p) => p.ad === 'simsek'), L.map((p) => p.ad).join());
  // addBolt'un kaydiyla: 'a' sahnesine dusen yildirim 'b'de gorunmez
  const D = sahteR({ zamanOfs: 0, world: { sceneId: 'a' } });
  const bak = (gecen, sahne) => {
    performance.now = () => 5000 + gecen;
    try { D.ctx = kayitci(); D.world.sceneId = sahne; if (!gecen) D.addBolt({ x: 100, y: 130 }); D._drawBolts(); } finally { delete performance.now; }
    return `${D.ctx.log.length ? 'kol' : 'kol yok'}, ${D.ctx.dolgu} parlama, listede ${D.bolts.length}`;
  };
  const yerler = [bak(0, 'a'), bak(20, 'b'), bak(40, 'a'), bak(700, 'b')];
  ok('4.8f yildirim baska sahnede ne kol ne parlama cizer, suresi yine biter',
    yerler.join(' | ') === 'kol, 1 parlama, listede 1 | kol yok, 0 parlama, listede 1 | kol, 1 parlama, listede 1 | kol yok, 0 parlama, listede 0', yerler.join(' | '));
}

{
  const yagmur = adSirasi(kareCiz(hava('rain'))), sis = adSirasi(kareCiz(hava('fog')));
  ok('4.9 cizim sirasi (K11): sicrama topragin ustunde, golgelerden once; damla ve sis catidan sonra, karanliktan once',
    yagmur === 'parsel, farmland, sicrama, karakter_golge, base_light, crop_wheat, yagmur_damla, isik'
    && sis === 'parsel, farmland, karakter_golge, base_light, crop_wheat, sis_tul, isik', `${yagmur} | ${sis}`);
}

{
  const yaricap = (ek) => sahteR({ _havaKarisim: () => null })._lightRadiusOf({ e: { id: 7, t: ENTITY.BUILD, k: 'build_torch', rx: 40, ry: 48, ...ek } });
  const r = [yaricap({}), yaricap({ d: 0 }), yaricap({ d: 1 })];
  ok('5.1 yikik mesale diregi istemcide de isik vermez (sunucu: daylight 93)',
    r[0] === YAPI.build_torch.light.radius && r[1] === r[0] && r[2] === 0, r.join(' / '));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
