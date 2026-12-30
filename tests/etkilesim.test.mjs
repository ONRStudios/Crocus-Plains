/**
 * ETKILESIM CIZIMI - yakindaki hedefin ustunde beliren "E" tusu rozeti
 * (tools/ikonlar/hud.js ROZET, assets/sprites/ui/e_rozeti.png, drawRozet) ve onu oyuna baglayan
 * kurallar (client/js/etkilesim.js, renderer _drawLabels, main.js updateTarget). Sunucu gerekmez.
 *
 *   1.x  rozet sayfasi: 3 sutun (belirme karesi) x 2 satir (0 = acik, 1 = soluk), hucre 16x16
 *        - diskteki PNG uretecle ayni (1.1), hucreye oturur (1.2), belirme (1.3)
 *        - harf "E" ve okunur, iki satir ilk bakista ayrilir (1.4)
 *        - istemci: on yuklenir (1.5), drawRozet dogru hucreyi dogru yere basar (1.6).
 *          GERCEK istemci modulleri; resim ve tuval sahte (yapi-cizim yontemi)
 *   2.x  rozet oyunda
 *        - hedef bilgisi (gercek data/*.json): soluk mu, ust bantta ne yazar (2.1 - 2.4)
 *        - gercek render(): sira (2.5), kapi (2.6), gorunen tepe (2.7, 2.12), leke (2.12b), ad ve etiketler
 *          (2.8), belirme (2.9), tam sayi cihaz pikseli (2.10), ekranin ust kenari ve HUD (2.11)
 *        - gercek Hud, sahte sayfa: ust ortayi orten kutulari ne zaman olcer (2.11d)
 *        - sari kutunun yetimleri gitti (2.13); main.js hedefi dogru bilgiyle veriyor (2.14)
 *        - istasyon menzili: istemci ve sunucu ayni kural; araba kutusundan, otekiler ayaktan (2.14g, 2.15)
 *        - saldiri menzili: Bosluk eldeki silahin uzandigi yere kadar hedef arar, sunucu kurali ayni (2.16)
 *   3.x  NPC yakindaki oyuncuya doner (yalniz cizim)
 *        - yon hesabi: ana yonler (3.1), caprazda titremez (3.2)
 *        - gercek render(): doner, birakir (3.3), yaklasinca baslar (3.4), NPC'ler karismaz (3.5)
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { decodePNG } from '../tools/png.js';
import { arayuzSayfalari } from '../tools/gen-ikonlar.js';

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

console.log('=== ETKILESIM CIZIMI ===\n\n--- E rozeti ---');

/* ==========================================================================
 * 1) E ROZETI
 * ========================================================================== */
const ROZET_YOLU = 'assets/sprites/ui/e_rozeti.png';
const HUCRE = 16, KARELER = [0, 1, 2], SATIRLAR = ['acik', 'soluk'];

/** Diskteki sayfa; dosya yoksa bos sayfa (testler cokmeden KALDI desin). */
const diskte = fs.existsSync(abs(ROZET_YOLU)) ? decodePNG(fs.readFileSync(abs(ROZET_YOLU))) : null;
const sayfa = diskte ?? { width: 48, height: 32, rgba: new Uint8ClampedArray(48 * 32 * 4) };

/** Sayfadaki hucre: 16x16 renk dizisi ('#rrggbb' ya da saydam yerde null). */
const hucre = (kare, satir) => Array.from({ length: HUCRE }, (_, y) => Array.from({ length: HUCRE }, (_, x) => {
  const i = ((satir * HUCRE + y) * sayfa.width + kare * HUCRE + x) * 4;
  return sayfa.rgba[i + 3] ? `#${[0, 1, 2].map((k) => sayfa.rgba[i + k].toString(16).padStart(2, '0')).join('')}` : null;
}));
const HUCRELER = SATIRLAR.map((_, s) => KARELER.map((k) => hucre(k, s)));
const pikseller = (h) => h.flatMap((r, y) => r.map((c, x) => ({ x, y, c }))).filter((p) => p.c);
/** Dolu piksellerin siniri: { sol, sag, ust, alt, boy }; bos hucrede null. */
const sinir = (h) => {
  const p = pikseller(h);
  if (!p.length) return null;
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y), ust = Math.min(...ys), alt = Math.max(...ys);
  return { sol: Math.min(...xs), sag: HUCRE - 1 - Math.max(...xs), ust, alt, boy: alt - ust + 1 };
};
const SINIRLAR = HUCRELER.map((r) => r.map(sinir));
const hepsiDolu = SINIRLAR.flat().every(Boolean);

/** Dis cizgi: saydam yere (ya da hucre kenarina) degen pikseller. */
const kenarda = (h, { x, y }) => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([i, j]) => !h[j]?.[i]);
/** Tus yuzunun rengi: dis cizginin icinde en cok gecen renk. */
const yuzRengi = (h) => {
  const say = new Map();
  for (const p of pikseller(h)) if (!kenarda(h, p)) say.set(p.c, (say.get(p.c) || 0) + 1);
  return [...say].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};
/**
 * Yuzun ORTASINDAKI cizim (harf): yuz renginde olmayan ve dis cizgiden yuz rengine
 * basmadan ulasilamayan pikseller. Isik kenari ve yan yuz dis cizgiye degdigi icin girmez.
 */
const harf = (h) => {
  const yuz = yuzRengi(h), al = (x, y) => h[y]?.[x] ?? null, gorulen = new Set(), sira = [];
  const ekle = (x, y) => { const k = y * HUCRE + x; if (al(x, y) && al(x, y) !== yuz && !gorulen.has(k)) { gorulen.add(k); sira.push([x, y]); } };
  for (const p of pikseller(h)) if (kenarda(h, p)) ekle(p.x, p.y);
  while (sira.length) { const [x, y] = sira.pop(); ekle(x - 1, y); ekle(x + 1, y); ekle(x, y - 1); ekle(x, y + 1); }
  return pikseller(h).filter((p) => p.c !== yuz && !gorulen.has(p.y * HUCRE + p.x));
};
/** Harfin satirlari '#' ve '.' ile, kendi sinir kutusunda. */
const harfSekli = (p) => {
  if (!p.length) return [];
  const x0 = Math.min(...p.map((q) => q.x)), x1 = Math.max(...p.map((q) => q.x));
  const y0 = Math.min(...p.map((q) => q.y)), y1 = Math.max(...p.map((q) => q.y));
  return Array.from({ length: y1 - y0 + 1 }, (_, j) => Array.from({ length: x1 - x0 + 1 }, (_, i) => (p.some((q) => q.x === x0 + i && q.y === y0 + j) ? '#' : '.')).join(''));
};
/** "E" mi: her satir soldan kesintisiz; ustte, ortada ve altta kol, aralarinda yalniz govde. */
const eMi = (s) => {
  if (s.length < 5 || !s.every((r) => /^#+\.*$/.test(r))) return false;
  const en = s.map((r) => r.lastIndexOf('#') + 1), govde = Math.min(...en);
  return /^K+G+K+G+K+$/.test(en.map((n) => (n >= govde + 2 ? 'K' : n === govde ? 'G' : '?')).join(''));
};
const kanallar = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const wcagL = (c) => {
  const [r, g, b] = kanallar(c).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const kontrast = (a, b) => { const [u, d] = [wcagL(a), wcagL(b)].sort((p, q) => q - p); return (u + 0.05) / (d + 0.05); };
/** Harfin, sekiz yanindaki harf disi renklere karsi EN DUSUK kontrasti. */
const harfKontrasti = (h) => {
  const p = harf(h), icinde = new Set(p.map((q) => q.y * HUCRE + q.x));
  let enAz = Infinity;
  for (const { x, y, c } of p) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const yan = h[y + j]?.[x + i];
    if (yan && !icinde.has((y + j) * HUCRE + x + i)) enAz = Math.min(enAz, kontrast(c, yan));
  }
  return p.length ? enAz : 0;
};
/**
 * Yassi tusun ustundeki iz (piksel): dis cizginin ici duz yatay seritlerdir, seridinin renginde
 * olmayan her piksel izdir. Serit rengi: satirda en cok gecen, dis cizgiden ACIK renk; boylece
 * satirin cogunu ya da tamamini kaplayan koyu bir harf serit sayilmaz. Ici bos tusta Infinity.
 */
const yassiIz = (h) => {
  const p = pikseller(h), ic = p.filter((q) => !kenarda(h, q));
  const cizgi = Math.max(...p.filter((q) => kenarda(h, q)).map((q) => wcagL(q.c)));
  let iz = ic.length ? 0 : Infinity;
  for (const y of new Set(ic.map((q) => q.y))) {
    const satir = ic.filter((q) => q.y === y), say = new Map();
    for (const { c } of satir) if (wcagL(c) > cizgi) say.set(c, (say.get(c) || 0) + 1);
    iz += satir.length - Math.max(0, ...say.values());
  }
  return iz;
};
/** Dolu piksellerin ortalama parlakligi (0-255). */
const parlaklik = (hucreler) => {
  const p = hucreler.flatMap(pikseller).map(({ c }) => { const [r, g, b] = kanallar(c); return 0.299 * r + 0.587 * g + 0.114 * b; });
  return p.reduce((a, b) => a + b, 0) / (p.length || 1);
};

{
  const u = arayuzSayfalari()[ROZET_YOLU];
  const ayni = !!u && !!diskte && u.rgba.length === diskte.rgba.length && u.rgba.every((v, i) => v === diskte.rgba[i]);
  ok('1.1 e_rozeti.png 48x32 ve uretecin ciktisiyla ayni', diskte?.width === 48 && diskte?.height === 32 && u?.w === 48 && u?.h === 32 && ayni,
    `dosya ${diskte ? `${diskte.width}x${diskte.height}` : 'yok'}, uretec ${u ? `${u.w}x${u.h}` : 'yok'}, ayni: ${ayni}`);
}
ok('1.2 her hucre dolu, yatayda ortali ve alt satira degiyor',
  hepsiDolu && SINIRLAR.flat().every((s) => Math.abs(s.sol - s.sag) <= 1 && s.alt === HUCRE - 1),
  SINIRLAR.map((r, i) => `${SATIRLAR[i]}: ${r.map((s) => (s ? `sol ${s.sol} sag ${s.sag} alt ${s.alt}` : 'bos')).join(', ')}`).join(' | '));
{
  const metin = (h) => JSON.stringify(h), siluet = (h) => JSON.stringify(h.map((r) => r.map(Boolean)));
  const iyi = hepsiDolu && SINIRLAR.every(([a, b, c]) => a.boy < c.boy && c.boy < b.boy + 1 && b.ust < a.ust && b.ust < c.ust);
  ok('1.3 belirme: kucuk, yukari sicrar, oturur; uc kare farkli', iyi && HUCRELER.every((r) => new Set(r.map(metin)).size === 3),
    SINIRLAR.map((r, i) => `${SATIRLAR[i]}: boy ${r.map((s) => s?.boy ?? 0).join('-')}, ust ${r.map((s) => s?.ust ?? '-').join('-')}`).join(' | '));
  ok('1.3b kucuk tusta harf yok (en cok 3 piksel iz); soluk tusun sekli acikla ayni',
    hepsiDolu && HUCRELER.every((r) => yassiIz(r[0]) <= 3) && KARELER.every((k) => siluet(HUCRELER[0][k]) === siluet(HUCRELER[1][k])),
    `iz ${HUCRELER.map((r) => yassiIz(r[0])).join(' / ')}`);
}
{
  const son = HUCRELER.map((r) => r[2]), sekil = son.map((h) => harfSekli(harf(h))), k = son.map(harfKontrasti);
  ok('1.4 son karede harf "E", iki satirda ayni', sekil.every(eMi) && sekil[0].join() === sekil[1].join(), sekil.map((s) => s.join('/') || 'harf yok').join(' | '));
  ok('1.4b harf okunur: kontrast acikta >= 4.5, solukta >= 3', k[0] >= 4.5 && k[1] >= 3, k.map((v, i) => `${SATIRLAR[i]} ${v.toFixed(1)}`).join(', '));
  const fark = [HUCRELER, son.map((h) => [h])].map(([a, s]) => [parlaklik(a), parlaklik(s)]).map(([a, s]) => (a ? (a - s) / a : 0));
  ok('1.4c soluk satir acik satirdan en az %20 koyu (butun satir ve duran kare)', fark.every((f) => f >= 0.2), fark.map((f) => `%${Math.round(f * 100)}`).join(' / '));
}

/* --- istemci: gercek moduller, sahte resim ve tuval ------------------------ */
// Sahte Image: diskteki gercek PNG'yi okur (adres "/assets/...?v=..."); sahte fetch data/*.json'i
const UYDURMA = new Map();                               // adres -> { width, height, rgba }: diskte olmayan deneme resmi
globalThis.Image = class {
  set src(v) {
    this._src = v;
    const adres = v.split('?')[0];
    setTimeout(() => {
      if (!UYDURMA.has(adres) && !fs.existsSync(abs(adres))) { this.onerror(); return; }
      Object.assign(this, UYDURMA.get(adres) ?? decodePNG(fs.readFileSync(abs(adres))));
      this.onload();
    }, 0);
  }
};
// Harf basina 6 px; yazi tipi etiketinki degilse 0: once font, sonra olcum
const olcum = (font, yazi) => ({ width: /\b11px\b/.test(font) ? yazi.length * 6 : 0 });
// Sahte tuval: okunan pikseller cizilen resmin kendi pikselleridir. Ustune cizilen resim ve yazilari
// saklar (isim etiketi, birlesik karakter sayfasi): asagidaki tuval() onlari kopyalandigi yerde acar.
globalThis.document = {
  createElement: () => {
    const cv = { resimler: [], yazilar: [], getContext: () => g };
    const g = {
      font: '', drawImage(im) { this.im = im; cv.resimler.push(im); }, getImageData() { return { data: this.im.rgba }; },
      setTransform(a, b, c, d, e, f) { this.o = [a, e, f]; }, measureText(yazi) { return olcum(this.font, yazi); }, strokeText() {},
      fillText(yazi, x, y) { const [k, ox, oy] = this.o; cv.yazilar.push({ yazi, x: ox + x * k, y: oy + y * k, renk: this.fillStyle, font: this.font }); },
    };
    return cv;
  },
};
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(abs(url), 'utf8')) });
const istemci = (rel) => import(pathToFileURL(abs(rel)).href);
const { Data, PATHS, KARAKTER_GOLGE, loadContentData, buildImageManifest, loadImages } = await istemci('client/js/assets.js');
const { drawRozet, KARAKTER_TEPE } = await istemci('client/js/render/sprites.js');
const { Renderer } = await istemci('client/js/render/renderer.js');
const { ParselZemin } = await istemci('client/js/render/parselZemin.js');
const { ClientWorld } = await istemci('client/js/world.js');
const { ENTITY, DIRECTIONS, INTERACT_RANGE, PORTAL_USE_RANGE } = await istemci('shared/constants.js');
const E = await istemci('client/js/etkilesim.js');

/** drawImage cagrilarini kaydeder; baska cizim yontemi BILEREK yok: cagiran kod hata verir. */
const kayitci = () => ({ log: [], drawImage(im, ...a) { this.log.push({ ad: /(\w+)\.png/.exec(im._src)[1], a: a.join(',') }); } });
/** drawRozet'in cizdikleri; islev yoksa null. */
const ciz = (...a) => { if (!drawRozet) return null; const c = kayitci(); drawRozet(c, ...a); return c.log; };

await loadContentData();
ok('1.5 rozet on yukleme listesinde', PATHS.rozet === `/${ROZET_YOLU}` && buildImageManifest({}).includes(PATHS.rozet), `PATHS.rozet = ${PATHS.rozet}`);
{
  const once = ciz(2, true, 100, 60, 3);
  if (PATHS.rozet) await loadImages([PATHS.rozet]);
  const sonra = ciz(2, true, 100, 60, 3);
  ok('1.6 drawRozet: tek drawImage, alt-orta noktasi (x, y); resim yokken cizim yok',
    once?.length === 0 && sonra?.length === 1 && sonra[0].ad === 'e_rozeti' && sonra[0].a === '32,16,16,16,76,12,48,48',
    drawRozet ? `resim yokken ${once.length} cagri; sonra ${JSON.stringify(sonra)}` : 'drawRozet yok');
  const acik = [0, 1, 2].map((k) => ciz(k, false, 24, 32, 2)?.[0]?.a);
  ok('1.6b acik satir ust satirdan, sutun belirme karesinden', acik.join(' ') === '0,0,16,16,8,0,32,32 16,0,16,16,8,0,32,32 32,0,16,16,8,0,32,32', acik.join(' | '));
}

/* ==========================================================================
 * 2) ROZET OYUNDA
 * ========================================================================== */
console.log('\n--- hedef bilgisi ---');

/** ok() gibi, ama fn [kosul, ayrinti] dondurur: fn coker ise dosya durmaz, o test kalir. */
const dene = (ad, fn) => {
  let s;
  try { s = fn(); } catch (err) { s = [false, `hata: ${err.message}`]; }
  ok(ad, ...s);
};
const adi = (e) => ClientWorld.prototype.displayName.call({}, e);
const BEN = 5, KOMSU = 9;                                // karakter kimlikleri
/** hedefBilgisi'nin ikinci degeri: gercek icerik; yuksek seviye, butun aletler, ayni parsel. */
const ortam = (ek = {}) => ({ Data, ad: adi, benimId: BEN, seviye: () => 50, aletVar: () => true, ayniParsel: true, ...ek });
const bilgi = (e, ek) => E.hedefBilgisi({ e, kapi: null }, ortam(ek));
const kapiBilgi = (kapi) => E.hedefBilgisi({ e: null, kapi }, ortam());
const varlik = (t, k, ek = {}) => ({ id: 40, t, k, rx: 100, ry: 90, x: 100, y: 90, f: 0, animOffset: 0, ...ek });
const kaynak = (k, ek) => varlik(ENTITY.NODE, k, { s: 'full', ...ek });
const yapi = (k, ek) => varlik(ENTITY.BUILD, k, { s: 'set', d: 0, o: BEN, n: 'Ayşe', ...ek });
const npc = (ek) => varlik(ENTITY.NPC, 'npc', { n: 'Demirci Rıza', ly: ['base_light'], ...ek });
const stant = (ek) => varlik(ENTITY.STALL, 'market_stall', { s: 'free', ...ek });
const tabela = (ek) => varlik(ENTITY.RENTAL, 'rent_sign', { s: 'free', n: 'Batı Dükkânı', o: null, ...ek });
const les = (k) => varlik(ENTITY.MOB, k, { s: 'dead', l: 1 });
const KAPI = { id: 12, label: 'Demirci', to: 'smithy', mode: 'use', cx: 100, cy: 90 };

dene('2.1 rozetKaresi: 0-59 ms -> 0, 60-119 -> 1, sonra hep 2', () => {
  const k = [0, 59, 60, 119, 120, 99999].map((ms) => E.rozetKaresi(ms));
  return [k.join() === '0,0,1,1,2,2', k.join()];
});

/** Plandaki ust bant tablosu: [satir, bilgi, soluk, ust, uyari]. */
const tablo = () => {
  const acemi = { seviye: () => 1 }, aletsiz = { aletVar: () => false }, baska = { o: KOMSU, n: 'Mehmet' };
  return [
    ['kapi', kapiBilgi(KAPI), false, null, false],
    ['kaynak tamam', bilgi(kaynak('tree_birch')), false, null, false],
    ['alet istemeyen kaynak', bilgi(kaynak('plant_fiber'), aletsiz), false, null, false],
    ['seviye yetmiyor', bilgi(kaynak('tree_birch'), acemi), true, '<b>Huş Ağacı</b> — Odunculuk sv.8 gerekli', true],
    ['ne seviye ne alet', bilgi(kaynak('ore_coal'), { ...acemi, ...aletsiz }), true, '<b>Kömür Damarı</b> — Madencilik sv.3 gerekli', true],
    ['balta yok', bilgi(kaynak('tree_oak'), aletsiz), true, '<b>Meşe Ağacı</b> — balta gerekli', true],
    ['kazma yok', bilgi(kaynak('ore_stone'), aletsiz), true, '<b>Taş Yatağı</b> — kazma gerekli', true],
    ['olta yok', bilgi(kaynak('fish_spot_river'), aletsiz), true, '<b>Nehir Olta Yeri</b> — olta gerekli', true],
    ['les', bilgi(les('pig')), false, null, false],
    ['NPC', bilgi(npc()), false, null, false],
    ['istasyon', bilgi(varlik(ENTITY.STATION, 'station_forge')), false, null, false],
    ['yerdeki esya', bilgi(varlik(ENTITY.DROP, undefined, { it: 'log_oak', q: 2 })), false, null, false],
    ['kendi kapisi acik', bilgi(yapi('gate_wood', { s: 'open' })), false, '<b>Ahşap Kapı</b> — açık', false],
    ['kendi kapisi kilitli', bilgi(yapi('gate_wood', { s: 'locked' })), false, '<b>Ahşap Kapı</b> — kilitli', false],
    ['baskasinin kapisi acik', bilgi(yapi('gate_wood', { s: 'open', ...baska })), true, '<b>Ahşap Kapı</b> — açık · Mehmet', false],
    ['baskasinin kapisi kilitli', bilgi(yapi('gate_wood', { s: 'locked', ...baska })), true, '<b>Ahşap Kapı</b> — kilitli · Mehmet', false],
    ['baskasinin kapisi, adi bos', bilgi(yapi('gate_wood', { s: 'locked', ...baska, n: '' })), true, '<b>Ahşap Kapı</b> — kilitli', false],
    ['baskasinin tarlasi', bilgi(yapi('farm_plot', baska)), true, '<b>Tarla</b> · Mehmet', false],
    ['baskasinin sandigi, parselin icinden', bilgi(yapi('chest_wood', baska)), false, '<b>Sandık</b> · Mehmet', false],
    ['baskasinin sandigi, disaridan', bilgi(yapi('chest_wood', baska), { ayniParsel: false }), true, '<b>Sandık</b> · Mehmet', false],
    ['baskasinin orsu, disaridan', bilgi(yapi('build_anvil', baska), { ayniParsel: false }), false, '<b>Örs</b> · Mehmet', false],
    ['baskasinin tabelasi, adi bos', bilgi(yapi('build_signpost', { ...baska, n: '' })), false, '<b>Tabela</b>', false],
    ['kendi tarlasi', bilgi(yapi('farm_plot')), false, null, false],
    ['kendi sandigi', bilgi(yapi('chest_wood'), { ayniParsel: false }), false, null, false],
    ['kendi orsu', bilgi(yapi('build_anvil')), false, null, false],
    ['kiralik tabela, bos', bilgi(tabela()), false, '<b>Batı Dükkânı</b> — kiralık', false],
    ['kiralik tabela, dolu', bilgi(tabela({ s: 'rented', ...baska })), false, null, false],
    ['bos stant', bilgi(stant()), false, null, false],
    ['baskasinin standi', bilgi(stant({ s: 'open', ...baska })), false, null, false],
  ];
};
dene('2.2 ust bant tablosunun her satiri: soluk, ust, uyari', () => {
  const satirlar = tablo(), hata = satirlar.filter(([, b, soluk, ust, uyari]) => b.soluk !== soluk || b.ust !== ust || b.uyari !== uyari);
  return [hata.length === 0, hata.map(([ad, b]) => `${ad}: soluk ${b.soluk}, ust ${b.ust}, uyari ${b.uyari}`).join(' | ') || `${satirlar.length} satir`];
});
dene('2.2b hedef yokken null; hicbir satirda "E ile" yok', () => {
  const eIle = tablo().filter(([, b]) => /\bE\b(<\/b>)? ile/.test(b.ust ?? '')).map(([ad]) => ad);
  return [E.hedefBilgisi({ e: null, kapi: null }, ortam()) === null && eIle.length === 0, eIle.join(', ')];
});
dene('2.2c ad ve kimlik: ayni numarali entity ile kapi karismaz; adsiz kapi "Geçit"', () => {
  const agac = kaynak('tree_oak', { id: 12 }), a = bilgi(agac), k = kapiBilgi(KAPI), adsiz = kapiBilgi({ ...KAPI, label: '' });
  return [a.kimlik === 'e:12' && a.e === agac && a.kapi === null && a.ad === 'Meşe Ağacı'
    && k.kimlik === 'k:12' && k.kapi === KAPI && k.e === null && k.ad === 'Demirci' && adsiz.ad === 'Geçit', [a, k, adsiz].map((b) => `${b.kimlik} ${b.ad}`).join(', ')];
});
dene('2.3 resource_nodes.json icindeki her alet turunun Turkce adi var', () => {
  const turler = [...new Set(Object.values(Data.nodes).map((n) => n.tool).filter(Boolean))];
  return [turler.length >= 3 && turler.every((t) => E.ALET_ADI[t]), turler.map((t) => `${t} = ${E.ALET_ADI[t]}`).join(', ')];
});
dene('2.4 tanimi bilinmeyen hedef: hata yok, soluk degil', () => {
  const b = [ENTITY.NODE, ENTITY.STATION, ENTITY.MOB, ENTITY.BUILD].map((t) => bilgi(varlik(t, 'olmayan_tur', { o: BEN }), { aletVar: () => false }));
  return [b.every((x) => x.soluk === false && x.uyari === false && x.ad === 'olmayan_tur'), b.map((x) => `${x.ad} ${x.soluk}`).join(', ')];
});
{
  const [durak, adsiz] = [{ n: 'Batı Kapısı' }, {}].map((ek) => adi(varlik(ENTITY.STATION, 'station_coach', ek)));
  ok('2.4b istasyonun kendi adi varsa o, yoksa tanimdaki ad', durak === 'Batı Kapısı' && adsiz === 'At Arabası İstasyonu', `${durak}, ${adsiz}`);
}

console.log('\n--- rozet ekranda ---');

/**
 * Sahte cizim baglami: resimleri ve yazilari CIHAZ pikselinde kaydeder (setTransform'un olcegi
 * carpilmis). Vektor cizim yontemleri bilerek yok: cagiran kod hata verir.
 */
function tuval() {
  const yigin = [];
  let k = 1;
  return {
    log: [], globalAlpha: 1, fillStyle: '', font: '',
    setTransform(a) { k = a; },
    save() { yigin.push([this.globalAlpha, this.fillStyle, k]); }, restore() { [this.globalAlpha, this.fillStyle, k] = yigin.pop(); },
    drawImage(im, ...a) {
      if (im.yazilar?.length) { for (const y of im.yazilar) this.log.push({ ...y, x: a[0] * k + y.x, y: a[1] * k + y.y }); return; }
      if (im.resimler) { for (const r of im.resimler) this.drawImage(r, ...a); return; }      // birlesik karakter: katmanlari
      const [sx, sy, , , dx, dy, dw, dh] = a.length === 2 ? [0, 0, 0, 0, ...a, im.width, im.height] : a;
      this.log.push({ ad: /(\w+)\.png/.exec(im._src)[1], im, sx, sy, x: dx * k, y: dy * k, w: dw * k, h: dh * k });
    },
    measureText(yazi) { return olcum(this.font, yazi); },
    strokeText() {}, fillText(yazi, x, y) { this.log.push({ yazi, x: x * k, y: y * k, renk: this.fillStyle, font: this.font }); },
    fillRect() {},
  };
}
/**
 * Gercek Renderer, yapicisiz (tarayici yok); piksel olcegi gercek resize()'dan. Isik ve hava yalniz
 * iz birakir. harita: { pixelWidth, pixelHeight } verilirse kamera kenarina dayanir.
 * ekran: tuvalin css boyu. ustPay: HUD'un ust ortada orttugu yer (css px).
 * Donen kare(hedef, t, yer) o karede cizilenleri verir; sahne ayni kaldigi icin belirme surer.
 * yer: yerel oyuncunun o karedeki konumu (verilmezse ben).
 */
function sahneKur(varliklar = [], { ben: [bx, by] = [100, 96], dpr = 1, harita = null, ekran: [en, boy] = [800, 600], ustPay = 0 } = {}) {
  const oyuncu = { id: 1, t: ENTITY.PLAYER, n: 'Deneme', rx: bx, ry: by, ly: ['base_light'], animOffset: 0 };
  const R = Object.assign(Object.create(Renderer.prototype), {
    world: { map: harita, indoor: false, selfId: 1, plots: [], ambiyansIsigi: () => 1, entities: new Map([oyuncu, ...varliklar].map((e) => [e.id, e])) },
    zoom: 3, cam: { x: 0, y: 0, w: 0, h: 0 }, canvas: { clientWidth: en, clientHeight: boy }, ustPay, ctx: {}, lightCanvas: {},
    _emitler: new Map(), _npcYon: new Map(), _canliOrtam: {}, _parselZemin: new ParselZemin(), zamanOfs: 0, canli: null, tilemap: null, ghost: null, shots: [], fires: [], _drawSicramalar() {}, _drawParilti() {},
    _drawLight() { this.ctx.log.push({ ad: 'isik' }); }, _drawWeather() { this.ctx.log.push({ ad: 'hava' }); }, _drawBolts() {}, _isiklar: [],
  });
  globalThis.devicePixelRatio = dpr;
  R.resize();
  return {
    R,
    kare(hedef, t = 5000, [x, y] = [bx, by]) {
      R.ctx = tuval();
      R.render({ renderX: () => x, renderY: () => y, state: { facing: 'down', moving: false } }, hedef, t);
      return R.ctx.log;
    },
  };
}
const DPRLER = [1, 1.25, 1.5, 2];
const rozetler = (log) => log.filter((k) => k.ad === 'e_rozeti');
const yazilar = (log) => log.filter((k) => k.yazi);
const yakin = (a, b) => Math.abs(a - b) <= 1;
const alti = (k) => k.y + k.h;
/** Hedefi tek basina ciz: { R, log, rozet }. */
const tekCiz = (h, ayar) => { const s = sahneKur(h.e ? [h.e] : [], ayar), log = s.kare(h); return { R: s.R, log, rozet: rozetler(log)[0] }; };
/** Resmin (butun karelerinde) ustteki bos satir sayisi, PNG'nin kendisinden. */
const bosSatir = (im) => Math.floor(im.rgba.findIndex((v, i) => i % 4 === 3 && v > 0) / 4 / im.width);
/** Varligin kendi cizimi: isiktan onceki son resim (oyuncu ve golgeler haric). */
const cizimi = (log) => log.slice(0, log.findIndex((k) => k.ad === 'isik')).filter((k) => !/^base_light$|_golge$|^hava$/.test(k.ad)).at(-1);
/** Varligin ekranda GORUNEN tepesi (cihaz px, piksel olcegi 3): gercekten cizilen resimden olculur. */
const gorunenTepe = (log) => { const k = cizimi(log); return k.y + bosSatir(k.im) * 3; };

/** Uydurma kaynak: w x h kareler yan yana, her karenin ustunde bosluklar[i] bos satir, gerisi opak. */
const uydur = (id, w, h, bosluklar) => {
  const en = w * bosluklar.length, rgba = new Uint8ClampedArray(en * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < en; x++) if (y >= bosluklar[Math.floor(x / w)]) rgba[(y * en + x) * 4 + 3] = 255;
  UYDURMA.set(PATHS.sprite(`resources/${id}.png`), { width: en, height: h, rgba });
  Data.nodes[id] = { id, name: id, sprite: `resources/${id}.png`, kare: bosluklar.length, shadowBlob: false };
};
{
  const durak = varlik(ENTITY.STATION, 'station_coach'), tepe = () => sahneKur().R._cizimTepesi?.(durak), once = tepe();
  uydur('deneme_dolu', 32, 24, [0]);
  uydur('deneme_bosluk', 32, 24, [7]);
  uydur('deneme_serit', 32, 24, [10, 3]);
  await loadImages(buildImageManifest({}).filter((u) => /resources\/|mobs\/|e_rozeti/.test(u)));
  await loadImages([PATHS.sprite(KARAKTER_GOLGE), PATHS.character('base_light')]);
  const { im } = cizimi(tekCiz(bilgi(durak)).log);
  ok('2.12 resim yuklenmeden yedek yukseklik; yanlis deger saklanmaz, resim gelince dogrusu', once === 32 && tepe() === im.height - bosSatir(im), `once ${once}, sonra ${tepe()}`);
  // shadowBlob: false - atli araba golgesini resminde tasir, altina leke konmaz; tezgahin lekesi durur
  const leke = (k) => { let n = 0; sahneKur().R._drawShadow({ save() {}, restore() {}, fillRect() { n++; } }, { e: varlik(ENTITY.STATION, k), sx: 50, sy: 50 }); return n; };
  ok('2.12b veride shadowBlob: false olan istasyonun altina leke cizilmez', leke('station_coach') === 0 && leke('station_workbench') > 0, `araba ${leke('station_coach')}, tezgah ${leke('station_workbench')}`);
}

dene('2.5 rozet bir kez, isik ve havadan sonra; hedef yokken hic', () => {
  const agac = kaynak('tree_oak'), s = sahneKur([agac]), log = s.kare(bilgi(agac)), yer = log.findIndex((k) => k.ad === 'e_rozeti');
  return [rozetler(log).length === 1 && yer > log.findIndex((k) => k.ad === 'isik') && yer > log.findIndex((k) => k.ad === 'hava') && rozetler(s.kare(null)).length === 0,
    log.map((k) => k.ad ?? 'yazi').join(', ')];
});
dene('2.6 kapida rozetin alti ayaktan 40 dunya + 21 css px yukarida, ortasi kapinin ortasinda', () => {
  const o = DPRLER.map((dpr) => {
    const { R, log, rozet: r } = tekCiz(kapiBilgi(KAPI), { dpr }), ps = R.pixelScale, ad = yazilar(log).filter((k) => k.yazi === 'Demirci');
    const fark = (KAPI.cy - R.cam.y) * ps - alti(r);
    return { iyi: yakin(fark, 40 * ps + 21 * dpr) && yakin(r.x + r.w / 2, (KAPI.cx - R.cam.x) * ps) && ad.length === 1, metin: `dpr ${dpr}: ${fark} px` };
  });
  return [o.every((q) => q.iyi), o.map((q) => q.metin).join(', ')];
});

dene('2.7 her etkilesilir cizimde rozetin alti GORUNEN tepenin 21 css px ustunde', () => {
  const hepsi = [
    ...Object.keys(Data.nodes).map((k) => kaynak(k)), ...Object.keys(Data.stations).map((k) => varlik(ENTITY.STATION, k)),
    ...Data.buildableList.filter((b) => b.interact && b.kind !== 'farm').flatMap((b) => [yapi(b.id), yapi(b.id, { d: 1 })]), yapi('gate_wood', { s: 'open' }),
    yapi('farm_plot'), yapi('farm_plot', { d: 1 }), ...Object.keys(Data.crops).flatMap((c) => [0, 3].map((g) => yapi('farm_plot', { c, g }))),
    ...[0, 1, 2, 3].map((f) => stant({ f })), tabela(), ...Object.values(Data.mobs).filter((m) => m.spriteDead).map((m) => les(m.id)),
  ];
  const hata = [];
  for (const e of hepsi) {
    const { log, rozet } = tekCiz(bilgi(e)), beklenen = gorunenTepe(log) - 21;
    if (!rozet || !yakin(alti(rozet), beklenen)) hata.push(`${e.k}${e.d ? ' yikik' : ''}${e.c ? ` ${e.c} ${e.g}` : ''}: alti ${rozet && alti(rozet)}, beklenen ${beklenen}`);
  }
  return [hepsi.length > 40 && hata.length === 0, hata.join(' | ') || `${hepsi.length} cizim`];
});
dene('2.7b bos satiri olan ve olmayan ayni boyda iki resim ayni gorunen tepede ayni yukseklikte rozet alir', () => {
  // ustte 7 bos satiri olan resim, 7 px asagidaki dolu resimle ayni tepede gorunur
  const [a, b] = [kaynak('deneme_bosluk'), kaynak('deneme_dolu', { ry: 97, y: 97 })].map((e) => tekCiz(bilgi(e)));
  return [bosSatir(cizimi(a.log).im) === 7 && cizimi(a.log).h === cizimi(b.log).h && gorunenTepe(a.log) === gorunenTepe(b.log) && a.rozet.y === b.rozet.y, `rozet y ${a.rozet.y} / ${b.rozet.y}`];
});
dene('2.7c yikik tabelada rozet havada kalmaz; cok kareli seritte en ust dolu satir gecerli', () => {
  const R = sahneKur().R, t = [yapi('build_signpost'), yapi('build_signpost', { d: 1 }), kaynak('deneme_serit')].map((e) => R._cizimTepesi(e));
  return [t.join() === '26,9,21', `saglam ${t[0]}, yikik ${t[1]}, serit ${t[2]}`];
});

dene('2.8 NPC: ad bir kez, kendi yerinde; rozet o yazinin 15 css px ustunde', () => {
  const o = DPRLER.map((dpr) => {
    const e = npc(), { R, log, rozet } = tekCiz(bilgi(e), { dpr }), ad = yazilar(log).filter((k) => k.yazi === e.n), ayak = (e.ry - R.cam.y) * R.pixelScale;
    return { iyi: ad.length === 1 && yakin(ad[0].y, ayak - KARAKTER_TEPE * R.pixelScale - 6 * dpr) && yakin(alti(rozet), ad[0].y - 15 * dpr), metin: `dpr ${dpr}: ${ad.length} yazi` };
  });
  return [o.every((q) => q.iyi), o.map((q) => q.metin).join(', ')];
});
dene('2.8b stant ve kiralik tabela: yazi cizimin ustunde (hedef olsa da olmasa da), ad ikinci kez yazilmaz', () => {
  const o = [stant(), stant({ s: 'open', o: KOMSU, n: 'Mehmet' }), tabela(), tabela({ s: 'rented', o: KOMSU, n: 'Mehmet' })].map((e) => {
    const s = sahneKur([e]), oku = (log) => ({ tepe: gorunenTepe(log), y: yazilar(log).filter((k) => k.yazi !== 'Deneme') });
    const hedefsiz = oku(s.kare(null)), log = s.kare(bilgi(e)), hedefli = oku(log);
    return [hedefsiz, hedefli].every((q) => q.y.length === 1 && yakin(q.y[0].y, q.tepe - 6)) && yakin(alti(rozetler(log)[0]), hedefli.y[0].y - 15) ? '' : `${e.t} ${e.s}: ${hedefli.y.map((k) => k.yazi).join(' + ')}`;
  });
  return [o.every((m) => !m), o.filter(Boolean).join(' | ')];
});
dene('2.8c etiketsiz hedefte ad rozetin altinda, etiketlerle ayni yazi; soluksa soluk renk; ad ve rozet en son cizilir', () => {
  const agac = kaynak('tree_oak'), s = sahneKur([agac, npc({ id: 41, rx: 112 })]);
  const o = [['#f0e6d2', 0, {}], ['#b8aca0', 16, { aletVar: () => false }]].map(([renk, satir, ek]) => {
    const log = s.kare(bilgi(agac, ek)), y = yazilar(log), ad = y.at(-1), r = log.at(-1);
    return y.filter((k) => k.yazi === 'Meşe Ağacı').length === 1 && ad.yazi === 'Meşe Ağacı' && ad.renk === renk && ad.font === y[0].font && y.length === 3
      && r.ad === 'e_rozeti' && r.sy === satir && yakin(alti(r), ad.y - 15) && yakin(ad.x, r.x + r.w / 2) ? '' : `${renk}: ${JSON.stringify(ad)}, son cizilen ${r.ad}`;
  });
  return [o.every((m) => !m), o.filter(Boolean).join(' | ')];
});
dene('2.8d hedefin kendi yazisi en son yazilir: listede sonra gelen etiket ustune binmez', () => {
  const o = [npc(), stant(), tabela()].map((e) => {
    const s = sahneKur([e, npc({ id: 41, n: 'Komşu', rx: 108, ry: 94 })]), oku = (log) => yazilar(log).map((k) => k.yazi);
    const hedefsiz = oku(s.kare(null)), log = s.kare(bilgi(e)), hedefli = oku(log);
    return hedefsiz[0] !== 'Komşu' && hedefsiz[1] === 'Komşu' && hedefli.length === 3 && hedefli.at(-1) === hedefsiz[0] && log.at(-1).ad === 'e_rozeti' ? '' : `${e.t}: ${hedefsiz} -> ${hedefli}`;
  });
  return [o.every((m) => !m), o.filter(Boolean).join(' | ')];
});

/**
 * Yikik tabela (gorunen boyu 9 px) ve yerel oyuncu: oyuncunun adi hedefin adindan `fark` dunya px
 * yukarida, hedef `dx` px sagda. Iki ad da 6 harf = 36 css px, rozet 48 css px.
 */
const yanYana = (fark, dx = 0, { yan = [], ...ayar } = {}) => {
  const ry = 96 - KARAKTER_TEPE + 9 + fark, e = yapi('build_signpost', { d: 1, rx: 100 + dx, x: 100 + dx, ry, y: ry });
  const s = sahneKur([e, ...yan], ayar), log = s.kare(bilgi(e)), var_ = (ad, l = log) => yazilar(l).some((k) => k.yazi === ad);
  return { log, kendi: var_('Deneme'), hedef: var_('Tabela'), komsu: var_('Komşu'), hedefsiz: var_('Deneme', s.kare(null)) };
};
/** [fark, dx, oyuncunun adi yazilir mi] satirlarini dener; hedefin adi hep yazilir, rozet yerinde durur. */
const adlar = (satirlar) => {
  const hata = satirlar.filter(([fark, dx, gorunur]) => {
    const q = yanYana(fark, dx);
    return q.kendi !== gorunur || !q.hedef || !yakin(alti(rozetler(q.log)[0]), gorunenTepe(q.log) - 21);
  });
  return [hata.length === 0, hata.map(([fark, dx, gorunur]) => `fark ${fark}, dx ${dx}: beklenen ${gorunur}`).join(' | ') || `${satirlar.length} yer`];
};
dene('2.8e yerel oyuncunun adi hedefin adina binerse yazilmaz, binmezse yazilir', () => {
  const [iyi, ayrinti] = adlar([[0, 0, false], [3, 0, false], [-3, 0, false], [-4, 0, true], [0, 11, false], [0, -11, false], [0, 13, true], [0, -13, true]]);
  const dprler = DPRLER.filter((dpr) => yanYana(0, 0, { dpr }).kendi);
  return [iyi && dprler.length === 0, dprler.length ? `dpr ${dprler}: ad duruyor` : ayrinti];
});
dene('2.8f yerel oyuncunun adi rozete binerse yazilmaz, binmezse yazilir', () =>
  adlar([[4, 0, false], [10, 0, false], [20, 0, false], [22, 0, true], [10, 13, false], [10, -13, false], [10, 15, true], [10, -15, true]]));
dene('2.8g baska oyuncunun adi hedefe binse de yazilir; yuksek hedefte ve hedef yokken kendi adi durur', () => {
  const komsu = { id: 2, t: ENTITY.PLAYER, n: 'Komşu', rx: 100, ry: 96, ly: ['base_light'], animOffset: 0 };
  const a = yanYana(0, 0, { yan: [komsu] }), b = yanYana(10, 0, { yan: [komsu] }), agac = yazilar(tekCiz(bilgi(kaynak('tree_oak'))).log).map((k) => k.yazi);
  return [a.komsu && b.komsu && a.hedefsiz && agac.join() === 'Deneme,Meşe Ağacı', `komsu ${a.komsu}/${b.komsu}, hedefsiz ${a.hedefsiz}, agacta ${agac}`];
});

dene('2.9 belirme: 60 ms\'de bir kare, sonra durur; hedef degisince ya da gidip gelince bastan', () => {
  const agac = kaynak('tree_oak'), tas = kaynak('ore_stone', { id: 41, rx: 120 }), s = sahneKur([agac, tas]), kapi = kapiBilgi({ ...KAPI, id: 41 });
  const kare = (h, t) => rozetler(s.kare(h, t))[0].sx / 16;
  const ilk = [1000, 1059, 1060, 1119, 1120, 9999].map((t) => kare(bilgi(agac), t));
  const degisen = [10000, 10070].map((t) => kare(bilgi(tas), t)), kapida = [10080, 10200].map((t) => kare(kapi, t));
  s.kare(null, 10300);
  const donen = kare(kapi, 10310);
  return [ilk.join() === '0,0,1,1,2,2' && degisen.join() === '0,1' && kapida.join() === '0,2' && donen === 0, `${ilk} | ${degisen} | ${kapida} | ${donen}`];
});
dene('2.9b ayni hedef soluklasinca belirme basa donmez, satir degisir', () => {
  const agac = kaynak('tree_oak'), s = sahneKur([agac]), oku = (ek, t) => rozetler(s.kare(bilgi(agac, ek), t))[0];
  const o = [oku({}, 1000), oku({}, 1070), oku({ aletVar: () => false }, 1080), oku({}, 1130)].map((k) => `${k.sx / 16}/${k.sy / 16}`);
  return [o.join() === '0/0,1/0,1/1,2/0', o.join(' ')];
});
dene('2.9c yeni sahnede ayni numarali kapi bastan belirir (kapi numarasi haritaya ozel)', () => {
  const s = sahneKur(), kare = (t) => rozetler(s.kare(kapiBilgi(KAPI), t))[0].sx / 16, once = [1000, 2000].map(kare);
  s.R.setTilemap(null);
  const sonra = kare(3000);
  return [once.join() === '0,2' && sonra === 0, `${once}, yeni sahne ${sonra}`];
});

dene('2.10 her ekran olceginde rozet tam sayi cihaz pikselinde, dunyanin piksel olceginde', () => {
  const kesirli = { rx: 100.37, ry: 90.61, x: 100.37, y: 90.61 }, hata = [];
  for (const dpr of DPRLER) for (const h of [bilgi(kaynak('tree_oak', kesirli)), bilgi(npc(kesirli)), bilgi(stant(kesirli)), kapiBilgi({ ...KAPI, cx: 100.37, cy: 90.61 })]) {
    const { R, rozet: r } = tekCiz(h, { dpr }), q = [r.x, r.y, r.w, r.h];
    if (!q.every(Number.isInteger) || r.w !== 16 * R.pixelScale || r.h !== r.w || !yakin(r.x + r.w / 2, (100.37 - R.cam.x) * R.pixelScale)) hata.push(`dpr ${dpr} ${h.ad}: ${q}`);
  }
  return [hata.length === 0, hata.join(' | ')];
});
dene('2.11 ekranin ust kenarinda rozet tasmaz, yazi ile birlikte kayar', () => {
  const harita = { pixelWidth: 2000, pixelHeight: 2000 }, ust = (y) => ({ ry: y, y }), hata = [];
  for (const dpr of DPRLER) for (const y of [4, 20, 45]) {
    for (const h of [bilgi(kaynak('tree_oak', ust(y))), bilgi(npc(ust(y))), bilgi(stant(ust(y))), kapiBilgi({ ...KAPI, cy: y })]) {
      const { R, log, rozet: r } = tekCiz(h, { dpr, harita, ben: [100, 30] }), ad = yazilar(log).filter((k) => k.yazi !== 'Deneme');
      if (R.cam.y !== 0 || !(r.y >= 0) || ad.length !== 1 || !yakin(ad[0].y - alti(r), 15 * dpr)) hata.push(`dpr ${dpr} ${h.ad} y ${y}: rozet ${r.y}, yazi ${ad[0]?.y}`);
    }
  }
  return [hata.length === 0, hata.join(' | ')];
});
dene('2.11b ustte HUD varken rozet onun altinda, yazi birlikte kayar; ekranin ortasindaki hedef oynamaz', () => {
  // Telefon: esya cubugunun alti cercevesiyle 162 css px
  const telefon = { ekran: [375, 812], ustPay: 162 }, harita = { pixelWidth: 2000, pixelHeight: 2000 }, ust = (y) => ({ ry: y, y }), hata = [];
  for (const dpr of [1, 1.5]) {
    for (const y of [4, 20, 45]) for (const h of [bilgi(kaynak('tree_oak', ust(y))), bilgi(npc(ust(y))), bilgi(stant(ust(y))), kapiBilgi({ ...KAPI, cy: y })]) {
      const { log, rozet: r } = tekCiz(h, { ...telefon, dpr, harita, ben: [100, 30] }), ad = yazilar(log).at(-1);
      if (!(r.y >= 162 * dpr) || !yakin(r.y, 164 * dpr) || !yakin(ad.y - alti(r), 15 * dpr)) hata.push(`dpr ${dpr} ${h.ad} y ${y}: rozet ${r.y}, yazi ${ad.y}`);
    }
    for (const h of [bilgi(kaynak('ore_stone')), bilgi(npc()), bilgi(stant()), kapiBilgi(KAPI)]) {
      const [a, b] = [telefon, { ...telefon, ustPay: 0 }].map((ayar) => tekCiz(h, { ...ayar, dpr })).map((q) => `${q.rozet.y} ${yazilar(q.log).at(-1).y}`);
      if (a !== b) hata.push(`dpr ${dpr}: ortadaki ${h.ad} oynadi, ${b} -> ${a}`);
    }
  }
  return [hata.length === 0, hata.join(' | ')];
});

const kutu = (left, right, top, bottom) => ({ left, right, top, bottom }), GIZLI = kutu(0, 0, 0, 0);
dene('2.11c ustPay: ekranin ust yarisinda, yatay ortayi orten kutularin en alti; yoksa 0', () => {
  const cubuk = kutu(52, 323, 112, 160), bant = kutu(60, 315, 164, 196), kose = kutu(14, 184, 14, 200), altCubuk = kutu(200, 600, 526, 590);
  const o = [
    ['telefonda esya cubugu', [cubuk], 375, 812, 160], ['telefonda ust bant da acik', [bant, cubuk], 375, 812, 196], ['telefonda ust bant gizli', [cubuk, GIZLI], 375, 812, 160],
    ['masaustunde cubuk altta', [altCubuk], 800, 600, 0], ['masaustunde ust bant acik', [altCubuk, kutu(300, 500, 14, 46)], 800, 600, 46], ['masaustunde ust bant gizli', [altCubuk, GIZLI], 800, 600, 0],
    ['ortaya varmayan kose kutulari', [kose, kutu(237, 361, 14, 200)], 375, 812, 0], ['kose kutusu ve cubuk', [kose, cubuk], 375, 812, 160],
    ['yatik telefonda bant ekranin ortasina sarkar', [cubuk, bant].map((k) => ({ ...k, left: k.left + 146, right: k.right + 146 })), 667, 375, 196], ['kutu yok', [], 375, 812, 0],
  ];
  const hata = o.filter(([, kutular, en, boy, beklenen]) => E.ustPay(kutular, en, boy) !== beklenen);
  return [hata.length === 0, hata.map(([ad, kutular, en, boy, beklenen]) => `${ad}: ${E.ustPay(kutular, en, boy)}, beklenen ${beklenen}`).join(' | ') || `${o.length} hal`];
});

const { Hud } = await istemci('client/js/ui/hud.js');
/**
 * Gercek Hud, sahte sayfada. yerler: secici -> gorunurkenki kutu. Gizli ogenin (ya da gizli #hud'un
 * icindekinin) kutusu sifirdir, tarayicidaki gibi. sayac: #target-info'ya dokunma ve yer olcme sayisi.
 */
function hudKur(yerler) {
  const sayac = { dom: 0, olcum: 0 }, ogeler = new Map(), dinleyen = {};
  const oge = (secici) => {
    const sinif = new Set(/^#(hud|target-info|progress|weather|chat-input)$/.test(secici) ? ['hidden'] : []), dokun = () => { if (secici === '#target-info') sayac.dom++; };
    return {
      children: [], dataset: {}, style: {}, append() {}, appendChild() {}, addEventListener() {}, querySelector: (s) => oge(`${secici} ${s}`),
      classList: { add: (c) => { dokun(); sinif.add(c); }, remove: (c) => { dokun(); sinif.delete(c); }, toggle: (c, f) => { dokun(); sinif[f ? 'add' : 'delete'](c); }, contains: (c) => sinif.has(c) },
      get innerHTML() { return this._html; }, set innerHTML(v) { dokun(); this._html = v; },
      getBoundingClientRect() { sayac.olcum++; return sinif.has('hidden') || al('#hud').classList.contains('hidden') ? GIZLI : yerler[secici]; },
    };
  };
  const al = (s) => { if (!ogeler.has(s)) ogeler.set(s, oge(s)); return ogeler.get(s); };
  globalThis.document = { querySelector: al, createElement: () => oge('') };
  globalThis.addEventListener = (tur, fn) => { dinleyen[tur] = fn; };
  return { hud: new Hud({}, {}), sayac, bant: al('#target-info'), boyutla(en, boy) { [globalThis.innerWidth, globalThis.innerHeight] = [en, boy]; dinleyen.resize?.(); } };
}
dene('2.11d Hud: gosterilince, pencere ve ust bant degisince olcer (4 px cerceve dahil); ayni yazida ne DOM ne olcum', () => {
  const belge = globalThis.document, yerler = { '#hotbar': kutu(52, 323, 112, 156), '#target-info': kutu(60, 315, 164, 192) };
  try {
    [globalThis.innerWidth, globalThis.innerHeight] = [375, 812];
    const { hud, sayac, bant, boyutla } = hudKur(yerler), o = [hud.ustPay];
    /** Cagriyi yap; { pay, dokunma, olcum } */
    const yap = (fn) => { Object.assign(sayac, { dom: 0, olcum: 0 }); fn(); return `${hud.ustPay}:${+(sayac.dom > 0)}${+(sayac.olcum > 0)}`; };
    const yaz = (...a) => yap(() => hud.setTarget(...a));
    o.push(yap(() => hud.show()), yaz(null), yaz('<b>Tabela</b>'), yaz('<b>Tabela</b>'), yaz('<b>Tabela</b>', true));
    const uyari = bant.innerHTML;
    yerler['#target-info'] = kutu(60, 315, 164, 220);                   // uzun ad iki satira kirilir
    o.push(yaz('<b>Uzun</b>'), yaz('<b>Uzun</b>', false), yaz(null), yaz(null));
    Object.assign(yerler, { '#hotbar': kutu(200, 600, 530, 586), '#target-info': kutu(300, 500, 14, 42) });
    o.push(yap(() => boyutla(800, 600)), yaz('<b>A-1</b>'));
    return [o.join(' ') === '0 160:01 160:00 196:11 196:00 196:11 224:11 224:00 160:11 160:00 0:01 46:11' && uyari === '<span class="req"><b>Tabela</b></span>', o.join(' ')];
  } finally { globalThis.document = belge; delete globalThis.addEventListener; }
});

console.log('\n--- baglanti ---');

{
  const dosyalar = (kok) => fs.readdirSync(abs(kok), { recursive: true }).map((f) => `${kok}/${f}`.replaceAll('\\', '/')).filter((f) => /\.(js|css|html)$/.test(f));
  const kalan = [...dosyalar('client'), ...dosyalar('tools')].filter((f) => /drawTargetRing|targetRing|drawUI\b|genUI\b|PATHS\.ui\b|\/ui\.png/.test(fs.readFileSync(abs(f), 'utf8')));
  const diskteKalan = ['ui.png', '_LAYOUT.txt'].filter((f) => fs.existsSync(abs(`assets/sprites/ui/${f}`)));
  ok('2.13 sari kutudan kalan kod ve dosya yok', kalan.length === 0 && diskteKalan.length === 0 && PATHS.ui === undefined, [...kalan, ...diskteKalan].join(', '));
}

/* main.js tarayici ister; hedefi secen iki islev kaynagindan alinip sahte dunyayla calistirilir. */
const ANA = fs.readFileSync(abs('client/js/main.js'), 'utf8').replaceAll('\r', '');
const kaynagi = (ad) => new RegExp(`(?:async )?function ${ad}\\([\\s\\S]*?\\n}`).exec(ANA)[0];
/** updateTarget'i calistir: { target, portalTarget, hedef, yazi, uyari }. Oyuncu (100, 100)'de, karakteri BEN. */
function hedefSec({ e = null, kapilar = [], plots = [], slots = [], equip = {}, seviye = 50 } = {}) {
  let bant = null, istasyonBakildi = 0;
  const ad = {
    Data, ENTITY, INTERACT_RANGE, PORTAL_USE_RANGE, ...E,
    local: { renderX: () => 100, renderY: () => 100 },
    world: {
      plots, plotAt: ClientWorld.prototype.plotAt, displayName: adi, selfCharacterId: BEN, map: { portals: kapilar }, entities: new Map(),
      nearestInteractable: (x, y, menzil) => (menzil === 36 ? e : null), hedefUzakligi: ClientWorld.prototype.hedefUzakligi,
    },
    hud: { setTarget: (...a) => { bant = a; } },
    panels: { skills: { woodcutting: { level: seviye } }, inventory: { slots, equip }, setNearStation: () => { istasyonBakildi++; } },
  };
  const govde = `let target = null, portalTarget = null, hedef = null;\n${kaynagi('nearestUsePortal')}\n${kaynagi('updateTarget')}\nupdateTarget();\nreturn { target, portalTarget, hedef };`;
  return { ...new Function(...Object.keys(ad), govde)(...Object.values(ad)), yazi: bant[0], uyari: !!bant[1], istasyonBakildi };
}
dene('2.14 alet elde ya da cantadaysa yeter, baska alet yetmez; seviye o ugrasin seviyesi', () => {
  const agac = kaynak('tree_birch'), balta = { item: 'axe_copper' };
  const o = [{}, { equip: { mainhand: balta } }, { slots: [null, balta] }, { slots: [{ item: 'pick_iron' }, { item: 'log_oak' }] }, { slots: [balta], seviye: 2 }].map((ek) => hedefSec({ e: agac, ...ek }));
  return [o.map((q) => q.yazi ?? '').join('|') === '<b>Huş Ağacı</b> — balta gerekli|||<b>Huş Ağacı</b> — balta gerekli|<b>Huş Ağacı</b> — Odunculuk sv.8 gerekli'
    && o.map((q) => +q.uyari).join('') === '10011' && o.every((q) => q.hedef.e === agac && q.istasyonBakildi === 1), o.map((q) => q.yazi).join(' | ')];
});
dene('2.14b baskasinin sandigi: parselin icinden acik, disindan soluk; parselin en alt sirasindaki sandikta da', () => {
  const parsel = (x) => [{ k: 'A-1', x, y: 60, w: 60, h: 48, oid: KOMSU, o: 'Mehmet' }];          // alt kenari y 108
  const sandik = (y) => yapi('chest_wood', { o: KOMSU, n: 'Mehmet', rx: 112, ry: y, x: 112, y });  // ayak = karonun alt kenari
  const o = [90, 104].flatMap((x) => [92, 108].map((y) => hedefSec({ e: sandik(y), plots: parsel(x) }).hedef.soluk));
  return [o.join() === 'false,false,true,true', `icinden soluk: ${o.slice(0, 2)}; disindan: ${o.slice(2)}`];
});
dene('2.14c kapi yakinsa kapi, entity yakinsa entity hedeftir; kapida bant bos', () => {
  const kapi = { ...KAPI, cx: 100, cy: 90 }, uzak = kaynak('tree_oak', { rx: 100, ry: 80 }), dibinde = kaynak('tree_oak', { rx: 100, ry: 98 });
  const [a, b] = [uzak, dibinde].map((e) => hedefSec({ e, kapilar: [kapi], slots: [{ item: 'axe_copper' }] }));
  return [a.portalTarget === kapi && a.target === null && a.hedef.kimlik === 'k:12' && !a.yazi && b.portalTarget === null && b.target === dibinde && b.hedef.kimlik === 'e:40', `${a.hedef.kimlik}, ${b.hedef.kimlik}`];
});
dene('2.14g arabanin ucunda kapidan once araba secilir: uzaklik kutudan olculur', () => {
  // oyuncu (100, 100) arabanin sol ucuna degiyor (ayaga 38 px, kutuya 5 px); kapi 20 px otede
  const araba = varlik(ENTITY.STATION, 'station_coach', { rx: 138, ry: 100 }), kapi = { ...KAPI, cx: 100, cy: 80 }, q = hedefSec({ e: araba, kapilar: [kapi] });
  return [q.target === araba && q.portalTarget === null, q.hedef.kimlik];
});
dene('2.14d hedef yokken arazi yazisi bugunku gibi', () => {
  const o = [null, { oid: BEN, o: 'Ayşe' }, { oid: KOMSU, o: 'Mehmet' }, { oid: null, o: '' }].map((p) => hedefSec({ plots: p ? [{ k: 'A-1', x: 0, y: 0, w: 200, h: 200, ...p }] : [] }));
  return [o.every((q) => q.hedef === null && !q.uyari) && o[0].yazi === null && o.slice(1).map((q) => q.yazi).join('|')
    === "<b>A-1</b> — senin arazin|<b>A-1</b> — Mehmet adına kayıtlı|<b>A-1</b> — boş arazi, Kale'deki tapu masasından alınır", o.map((q) => q.yazi).join(' | ')];
});
dene('2.14e cizime hedef bilgisi gider; sahne degisirken harita beklenmeden sifirlanir', () => {
  const gir = kaynagi('enterScene'), yer = gir.search(/\bhedef = null;/);
  return [kaynagi('loop').includes('renderer.render(local, hedef, now)') && yer > 0 && yer < gir.indexOf('await load'), `yer ${yer}`];
});
dene('2.14f cizimden once HUD\'un ust payi renderer\'a verilir', () => {
  const dongu = kaynagi('loop'), yer = dongu.indexOf('renderer.ustPay = hud.ustPay;');
  return [yer > 0 && yer < dongu.indexOf('renderer.render('), `yer ${yer}`];
});

console.log('\n--- istasyon menzili ---');

/* Uc yer ayni soruyu sorar: istemci (hedef), sunucu pencereyi acarken ve yolculugu onaylarken.
 * Uc yerin de GERCEK kodu calisir; oyuncu arabaya gercek carpismayla yurutulur. */
const { handleInteract } = await istemci('server/game/actions.js');
const { requestTravel } = await istemci('server/game/travel.js');
const { Station } = await istemci('server/game/entities.js');
const { Collider, applyInput } = await istemci('shared/movement.js');
const { ERR, C2S } = await istemci('shared/protocol.js');
const { PLAYER_HITBOX, TILE_SIZE } = await istemci('shared/constants.js');
const YOLCULUK = JSON.parse(fs.readFileSync(abs('data/travel.json'), 'utf8'));
/** Oyuncu (x, y)'de, istasyon (0, 0)'da: [istemci hedef gosterir, sunucu acar, sunucu yolculugu onaylar (duraksa)]. */
function uzanir(id, x, y) {
  const def = Data.stations[id], ist = new Station(def, 0, 0), hatalar = [];
  const scene = { id: 'a', def: { name: 'A' }, entities: new Map([[ist.id, ist]]), content: { recipeList: [], travel: YOLCULUK, item: () => null } };
  scene.world = { scenes: new Map([['a', scene]]), content: scene.content };
  const oyuncu = { x, y, coins: 0, inventory: { equip: {} }, session: { send: (tur, m) => { if (m?.code) hatalar.push(m.code); } } };
  const uzakMi = (yap) => { hatalar.length = 0; yap(); return hatalar.includes(ERR.TOO_FAR); };
  const dunya = Object.assign(Object.create(ClientWorld.prototype), { selfId: 1, entities: new Map([[40, varlik(ENTITY.STATION, id, { rx: 0, ry: 0 })]]) });
  const o = [dunya.nearestInteractable(x, y, E.HEDEF_MENZILI) !== null, !uzakMi(() => handleInteract(scene, oyuncu, { targetId: ist.id }))];
  // akcesi yok: menzil gecerse yolculuk ucretten doner, hicbir sey yazilmaz
  if (def.travel) o.push(!uzakMi(() => requestTravel(scene.world, scene, oyuncu, { stationId: ist.id, stopId: ist.id })));
  return o;
}
/** (x, y)'den tus yonunde arabaya carpana kadar yurur; durdugu yer. */
function yuruyup(x, y, tus) {
  const c = new Collider({ rectBlocked: () => false, isOpaqueTile: () => false }), p = { x, y };
  c.addBlocker(1, { x: 0, y: 0, ...Data.stations.station_coach.collision });
  for (let i = 0; i < 200; i++) applyInput(p, { [tus]: true }, 0.05, 40, PLAYER_HITBOX, c);
  return [p.x, p.y];
}
const UC = Data.stations.station_coach.collision.w / 2;
dene('2.15 atli arabaya her yanindan binilir: iki ucuna, onune, arkasina degerken ve uclarin bir karo guneyinde', () => {
  const yerler = { sol: yuruyup(-90, -4, 'right'), sag: yuruyup(90, -4, 'left'), on: yuruyup(0, 60, 'up'), arka: yuruyup(0, -60, 'down'),
    'sol on kose': yuruyup(-UC, 60, 'up'), 'sag arka kose': yuruyup(UC, -60, 'down'), 'solun guneyi': [-UC, TILE_SIZE], 'sagin guneyi': [UC, TILE_SIZE], varis: [0, TILE_SIZE] };
  const o = Object.entries(yerler).map(([ad, [x, y]]) => [ad, uzanir('station_coach', x, y), `${Math.round(x)},${Math.round(y)}`]);
  return [Math.abs(yerler.sol[0]) < UC + 7 && Math.abs(yerler.sag[0]) < UC + 7 && o.every(([, q]) => q.join() === 'true,true,true'), o.map(([ad, q, yer]) => `${ad} ${yer} ${q.map(Number).join('')}`).join(', ')];
});
dene('2.15b arabanin ucundan iki karo otede kimse uzanmaz; her noktada istemci ve sunucu ayni cevabi verir', () => {
  const uzak = [[-UC - 32, -4], [UC + 32, -4], [0, 32], [0, -44]].map(([x, y]) => uzanir('station_coach', x, y).map(Number).join('')), ayri = [];
  for (let y = -60; y <= 60; y += 3) for (let x = -90; x <= 90; x += 3) if (new Set(uzanir('station_coach', x, y)).size !== 1) ayri.push(`${x},${y}`);
  return [uzak.every((q) => q === '000') && ayri.length === 0, `uzakta ${uzak}; ayrisan ${ayri.length} nokta ${ayri.slice(0, 4).join(' ')}`];
});
dene('2.15c oteki istasyonlarin menzili eskisi gibi: istemci ayaktan 36 px, sunucu 28 + interactRange', () => {
  const idler = Object.keys(Data.stations).filter((id) => id !== 'station_coach'), fark = [];
  for (const id of idler) for (let y = -66; y <= 66; y += 4) for (let x = -66; x <= 66; x += 4) {
    const d = Math.hypot(x, y), [istemcide, sunucuda] = uzanir(id, x, y);
    if (istemcide !== d < 36 || sunucuda !== d <= 28 + (Data.stations[id].interactRange ?? 8)) fark.push(`${id} ${x},${y}`);
  }
  return [idler.length >= 8 && fark.length === 0, `${idler.length} istasyon, fark ${fark.length} ${fark.slice(0, 3).join(' | ')}`];
});

console.log('\n--- saldiri menzili ---');

/* Iki tarafin da GERCEK kodu: istemcide main.js handleActions, sunucuda handleAttack.
 * Onceden Bosluk her silahla 36 px ariyordu: yay ve asa uzaktan hic atilamiyordu. */
const { handleAttack } = await istemci('server/game/actions.js');
const { Mob } = await istemci('server/game/entities.js');
/** Oyuncu (100, 100)'de `esya`yla Bosluk'a basar; kurtlar [saga uzaklik, hal]. Yollananlar. */
function bosluk(esya, ...kurtlar) {
  const yollanan = [], entities = new Map(kurtlar.map(([d, s], i) => [i + 1, varlik(ENTITY.MOB, 'mob_wolf', { id: i + 1, s, rx: 100 + d, ry: 100 })]));
  const ad = {
    Data, ENTITY, INTERACT_RANGE, HOTBAR_SLOTS: 8, C2S, ...E, buildMode: null, target: null, portalTarget: null, renderer: {},
    local: { renderX: () => 100, renderY: () => 100 },
    world: { entities, nearestMob: ClientWorld.prototype.nearestMob },
    hud: { chatOpen: false }, input: { pressed: (tus) => tus === 'Space', mouse: { clicked: false } },
    panels: { inventory: { equip: esya ? { mainhand: { item: esya } } : {}, slots: [] } },
    net: { send: (tur, m) => yollanan.push([tur, m.targetId].join(':')) },
  };
  new Function(...Object.keys(ad), `${kaynagi('handleActions')}\nhandleActions();`)(...Object.values(ad));
  return yollanan.join();
}
/** Sunucu d px otedeki kurda bu silahla vurmayi "uzak" diye geri cevirir mi? */
function sunucuUzak(silah, d) {
  const hatalar = [], DUR = {}, kurt = new Mob(Data.mobs.mob_wolf, d, 0);
  const scene = { entities: new Map([[kurt.id, kurt]]), collider: { siperVar: () => false }, goruyor: () => true, markCombat: () => { throw DUR; } };            // menzil gecildi: gerisi bu testin isi degil
  const oyuncu = { x: 0, y: 0, attackReadyAt: 0, session: { send: (tur, m) => hatalar.push(m?.code) }, inventory: { equippedDefs: () => (silah ? { mainhand: silah } : {}), consumeAmmo: () => false } };
  try { handleAttack(scene, oyuncu, { targetId: kurt.id }); } catch (e) { if (e !== DUR) throw e; }
  return hatalar.includes(ERR.TOO_FAR);
}
dene('2.16 Bosluk: yay 136, cirak asasi 120 px\'e kadar yollar; kilicla, elde aletle ve bos elle bugunku 36', () => {
  const o = [['bow_simple', 136], ['staff_apprentice', 120], ['staff_birch', 136], ['sword_copper', 36], ['axe_copper', 36], [null, 36]]
    .map(([esya, sinir]) => [esya, bosluk(esya, [sinir - 0.5]), bosluk(esya, [sinir + 0.5])]);
  return [o.every(([, ic, dis]) => ic === `${C2S.ATTACK}:1` && dis === ''), o.map(([esya, ic, dis]) => `${esya ?? 'bos el'} ${ic || '-'}/${dis || '-'}`).join(', ')];
});
dene('2.16b yayla da en yakin CANLI canavar secilir; listede olmayan esya cokertmez, bos el sayilir', () => {
  const o = [bosluk('bow_simple', [120], [40, 'dead'], [90]), bosluk('silinmis_esya', [35]), bosluk('silinmis_esya', [37])];
  return [o.join('|') === `${C2S.ATTACK}:3|${C2S.ATTACK}:1|`, o.join('|')];
});
dene('2.16d yay ve asa duvarin arkasindaki canavari atlar; gorunen yoksa en yakini yollar (sunucu nedenini soyler); kilic eskisi gibi', () => {
  // Duvar 7. karo sutununda (x 112-127): oyuncu 100'de, 130'daki arkada, 40'taki solda ve acikta
  const map = { isOpaqueTile: (tx) => tx === 7 }, kur = (...xs) => ({ map, nearestMob: ClientWorld.prototype.nearestMob, entities: new Map(xs.map((x, i) => [i + 1, varlik(ENTITY.MOB, 'mob_wolf', { id: i + 1, rx: x, ry: 100 })])) });
  const sec = (esya, ...xs) => E.saldiriHedefi(kur(...xs), 100, 100, { mainhand: { item: esya } }, Data.items)?.id ?? null;
  const o = [sec('bow_simple', 130, 40), sec('staff_apprentice', 130, 40), sec('bow_simple', 130), sec('sword_copper', 130, 40), sec('bow_simple')];
  return [o.join() === '2,2,1,1,', JSON.stringify(o)];
});
dene('2.16c sunucunun siniri eskisi gibi: silahin menzili (yoksa 24) + 8, sinirin kendisi dahil; istemci hicbirinde daha kisa degil', () => {
  const eller = [null, ...Object.values(Data.items).filter((i) => i.equip === 'mainhand')], hata = [];
  for (const s of eller) {
    const sinir = (s?.stats?.range ?? 24) + 8;
    if (sunucuUzak(s, sinir) || !sunucuUzak(s, sinir + 0.01)) hata.push(`${s?.id} sunucu`);
    if (bosluk(s?.id, [sinir - 0.01]) === '') hata.push(`${s?.id} istemci`);
  }
  return [eller.length >= 15 && hata.length === 0, `${eller.length} el, ${hata.join(', ')}`];
});

/* ==========================================================================
 * 3) NPC YAKINDAKI OYUNCUYA DONER
 * ========================================================================== */
console.log('\n--- NPC donusu ---');

const [ASAGI, SOL, SAG, YUKARI] = ['down', 'left', 'right', 'up'].map((d) => DIRECTIONS.indexOf(d));
await loadImages(['base_dark', 'shirt_blue'].map((k) => PATHS.character(k)));
/** (x, 96)'da duran NPC; katmanlari oyuncununkinden (base_light) ayri ki cizimi secilsin. */
const duran = (x, ek) => npc({ rx: x, ry: 96, x, y: 96, f: YUKARI, ly: ['base_dark', 'shirt_blue'], ...ek });
/** NPC'nin cizilen sayfa satiri; katmanlari ayri satirlardaysa hepsi, cizilmediyse bos. */
const satiri = (log, e) => [...new Set(log.filter((k) => e.ly.includes(k.ad)).map((k) => k.sy / (k.im.height / 4)))].join('+');
/** Yerel oyuncu sirayla (x, 96)'lara gider: her yerde NPC'nin cizilen satiri. */
const yuru = (s, e, xler) => xler.map((x) => satiri(s.kare(null, 5000, [x, 96]), e)).join();

dene('3.1 npcYonu: buyuk eksen secer, esitlikte dikey; iki eksen de 2 px\'ten kucukse onceki yon', () => {
  const yonler = [[0, 20, ASAGI], [-20, 0, SOL], [20, 0, SAG], [0, -20, YUKARI], [5, 20, ASAGI], [-20, 5, SOL], [20, -5, SAG], [-5, -20, YUKARI], [2, 0, SAG], [0, -2, YUKARI]];
  const hata = [];
  const bak = (onceki, dx, dy, yon) => { const y = E.npcYonu(onceki, dx, dy); if (y !== yon) hata.push(`onceki ${onceki} (${dx}, ${dy}): ${y}, beklenen ${yon}`); };
  for (const onceki of [ASAGI, SOL, SAG, YUKARI]) {
    for (const [dx, dy, yon] of yonler) bak(onceki, dx, dy, yon);
    for (const [dx, dy] of [[0, 0], [1, -1], [-1.9, 1.9]]) bak(onceki, dx, dy, onceki);
  }
  bak(SOL, 20, 20, ASAGI);                               // oyuncu onceki yonun tarafinda degil
  bak(SAG, -20, -20, YUKARI);
  return [hata.length === 0, hata.join(' | ')];
});
dene('3.2 caprazda 1.3 katina varmadan donmez; tam caprazda oynayan oyuncuda en cok bir kez doner', () => {
  const tek = [[SAG, 20, 21], [SAG, 20, 27], [ASAGI, 21, 20], [ASAGI, 27, 20]].map((a) => E.npcYonu(...a));
  let enCok = 0;
  for (const [ix, iy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const ilk of [ASAGI, SOL, SAG, YUKARI]) {
    let yon = ilk, donus = 0;
    for (let i = 0; i < 60; i++) {                        // +-1 px: dokuz komsu nokta sirayla
      const y = E.npcYonu(yon, ix * 20 + i % 3 - 1, iy * 20 + Math.floor(i / 3) % 3 - 1);
      if (y !== yon) donus++;
      yon = y;
    }
    enCok = Math.max(enCok, donus);
  }
  return [tek.join() === [SAG, ASAGI, ASAGI, SAG].join() && enCok === 1, `${tek}; 60 karede en cok ${enCok} donus`];
});
dene('3.3 30 px solda sola bakar, 40 px\'te hala sol, 50 px\'te e.f; donunce 40 px\'te e.f; e hic degismez', () => {
  const e = duran(100), once = JSON.stringify(e), o = yuru(sahneKur([e]), e, [70, 60, 50, 60]);
  return [o === [SOL, SOL, YUKARI, YUKARI].join() && JSON.stringify(e) === once, `${o}; e.f ${e.f}`];
});
dene('3.3b ayni karede ikinci cizim (gece yuz isigi) ayni yonu verir; yerel oyuncu yokken e.f', () => {
  const e = duran(100), s = sahneKur([e]), ciz = (R) => { const c = tuval(); R._drawEntity(c, { e, sx: 0, sy: 0 }, 0); return satiri(c.log, e); };
  const o = [70, 60, 50].map((x) => `${yuru(s, e, [x])}/${ciz(s.R)}`).join(), yalniz = ciz(Object.create(Renderer.prototype));
  return [o === [SOL, SOL, YUKARI].map((y) => `${y}/${y}`).join() && yalniz === String(YUKARI), `${o}; oyuncusuz ${yalniz}`];
});
dene('3.4 40 px\'ten yaklasirken e.f, 35 px\'te doner', () => {
  const e = duran(100), o = yuru(sahneKur([e]), e, [60, 65]);
  return [o === [YUKARI, SOL].join(), o];
});
dene('3.5 iki NPC\'nin yonu birbirine karismaz', () => {
  const a = duran(60, { ly: ['base_dark'] }), b = duran(120, { id: 41, ly: ['shirt_blue'] }), s = sahneKur([a, b]);
  // Oyuncu 100'de: a 40 px uzakta ve hic donmedi, b dondu. Her yerde iki kare: ilki otekinin izini birakir
  const o = [100, 80, 100].map((x) => { s.kare(null, 5000, [x, 96]); const log = s.kare(null, 5000, [x, 96]); return `${satiri(log, a)}${satiri(log, b)}`; });
  return [o.join() === [[YUKARI, SOL], [SAG, SOL], [SAG, SOL]].map((y) => y.join('')).join(), o.join()];
});
dene('3.5b yeni sahnede ayni numarali NPC eskisinin donusunu tasimaz', () => {
  const s = sahneKur([duran(100)]), yeni = duran(100, { f: ASAGI }), once = yuru(s, yeni, [70]);
  s.R.setTilemap(null);
  s.R.world.entities.set(yeni.id, yeni);
  const sonra = yuru(s, yeni, [60]);
  return [once === String(SOL) && sonra === String(ASAGI), `${once}, yeni sahne ${sonra}`];
});
dene('3.5c yalniz yerel oyuncuya bakar, yanindaki baska oyuncuya degil', () => {
  const e = duran(100), o = yuru(sahneKur([{ id: 2, t: ENTITY.PLAYER, n: 'Komşu', rx: 90, ry: 96, ly: ['base_light'], animOffset: 0 }, e]), e, [40, 130]);
  return [o === [YUKARI, SAG].join(), o];
});

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
