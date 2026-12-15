/**
 * ETKILESIM CIZIMI - yakindaki hedefin ustunde beliren "E" tusu rozeti
 * (tools/ikonlar/hud.js ROZET, assets/sprites/ui/e_rozeti.png, drawRozet). Sunucu gerekmez.
 *
 *   1.x  rozet sayfasi: 3 sutun (belirme karesi) x 2 satir (0 = acik, 1 = soluk), hucre 16x16
 *        - diskteki PNG uretecle ayni (1.1), hucreye oturur (1.2), belirme (1.3)
 *        - harf "E" ve okunur, iki satir ilk bakista ayrilir (1.4)
 *        - istemci: on yuklenir (1.5), drawRozet dogru hucreyi dogru yere basar (1.6).
 *          GERCEK istemci modulleri; resim ve tuval sahte (yapi-cizim yontemi)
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
const { PATHS, loadContentData, buildImageManifest, loadImages } = await istemci('client/js/assets.js');
const { drawRozet } = await istemci('client/js/render/sprites.js');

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

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
