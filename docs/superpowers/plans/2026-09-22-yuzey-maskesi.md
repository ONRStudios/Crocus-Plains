# Yuzey Maskesi (BLOK W3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sprite'lar ve duvar tile'lari isigin YONUNE tepki versin: yanindaki `X.yuzey.png` maskesi hangi pikselin ust/sol/sag/on yuz ya da kendi isigi oldugunu soyler; maske yoksa bugunku (W2) davranis.

**Architecture:** Saf hesap `shared/surface.js`'de (palet, siniflandirma, yon paylari, cokgen-icinde testi); istemci `assets.js` maskeleri yukleyip sprite'i sinif katmanlarina boler; `renderer._drawLitFaces` her sinifi kendi payiyla (W2'nin taban seridi + karartma) cizer; `tilemap.js` tileset maskesiyle ayni seyi tile dizileri icin yapar; `tools/gen-placeholder-assets.js` placeholder sprite'lar icin maskeyi siluetten tahmin edip yazar.

**Tech Stack:** Vanilla ES modules, Canvas 2D, Node 24 (tools/tests), sifir bagimlilik. Test: `node tests/surface.test.mjs` (cevrimdisi) ve `npm test`.

**Spec:** `docs/superpowers/specs/2026-09-22-yuzey-maskesi-design.md`

## Global Constraints

- Kod, veri ve yorumlarda SADECE ASCII Turkce (s, c, g, i, o, u - noktasiz).
- Sprite olcusu JSON'a yazilmaz, PNG'den okunur. Maske de ayni: `X.png` -> `X.yuzey.png`, ayni boyut.
- Maske renkleri TAM deger: (255,0,0) TOP, (0,255,0) LEFT, (0,0,255) RIGHT, (255,255,255) EMIT, alfa 255; digeri/saydam FRONT.
- Maske sadece node/istasyon/yapi(tarla haric)/stant/tabela/tileset icin aranir.
- `data/lights.json` -> `"surfaces": { "enabled": true, "wrap": 0.35, "topFade": 24 }`. `enabled:false` = W2. `shadows:false` = W oncesi.
- Dal: `blok-w-golgeli-isik`. Her task sonunda commit; commit mesaji Turkce, sonunda `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.
- Var olan testler (`tests/shadow.test.mjs`, `tests/daylight.test.mjs` #77) kirilmamali; gerekirse yeni yapiya uyarlanir.

---

### Task 1: shared/surface.js - saf yuzey hesabi + cevrimdisi test

**Files:**
- Create: `shared/surface.js`
- Create: `tests/surface.test.mjs`
- Modify: `tests/run.mjs` (CEVRIMDISI listesi, `['shadow', ...]` satirindan sonra)

**Interfaces:**
- Produces:
  - `SURFACE = { FRONT:0, TOP:1, LEFT:2, RIGHT:3, EMIT:4 }`, `SURFACE_COUNT = 5`, `SURFACE_COLORS[cls] = [r,g,b]` (FRONT yok)
  - `classifyMask(rgba: Uint8-like, n: number): Uint8Array` (piksel basina sinif)
  - `splitByClass(rgba, classes, cls): Uint8ClampedArray | null`
  - `hasFacePixels(rgba, classes, stride, x0, y0, w, h): boolean`
  - `directionShares(fx, fy, lights: [{wx,wy,r,key}], gorunur?: (L)=>boolean, ownKey?: string): {front,left,right,total}`
  - `starAngles(poly: Float32Array, cx, cy): Float32Array`
  - `pointInStar(poly, angles, cx, cy, px, py): boolean`

- [ ] **Step 1: Testi yaz** - `tests/surface.test.mjs`

```js
/**
 * YUZEY MASKESI (BLOK W3) - sunucu gerekmez.
 *
 * 1. shared/surface.js saf fonksiyonlar: palet, sinif katmanlari, yon
 *    paylari, gorus cokgeni icinde-misin testi.
 * 2. Uretici aracin ciktisi: maske uygun her sprite'in maskesi var mi,
 *    olcusu ayni mi, sadece palet renkleri mi?
 * 3. Istemci kaynak metni: maske yukleme, sinif katmanlari, kapatma dugmesi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SURFACE, SURFACE_COUNT, SURFACE_COLORS, classifyMask, splitByClass, hasFacePixels,
  directionShares, starAngles, pointInStar,
} from '../shared/surface.js';
import { visibilityPolygon } from '../shared/shadow.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};
const yakin = (a, b, e = 1e-3) => Math.abs(a - b) <= e;

console.log('=== YUZEY MASKESI (BLOK W3) ===\n');

/* ==========================================================================
 * 1) PALET VE SINIFLANDIRMA
 * ========================================================================== */
console.log('--- palet ---');
const px = (...renkler) => {
  const out = new Uint8ClampedArray(renkler.length * 4);
  renkler.forEach((c, i) => out.set(c, i * 4));
  return out;
};
const maske = px([255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255], [0, 0, 0, 0], [250, 0, 0, 255], [255, 0, 0, 128], [10, 10, 10, 255]);
const sinif = classifyMask(maske, 8);
ok('1. Kirmizi = TOP, yesil = LEFT, mavi = RIGHT, beyaz = EMIT',
  sinif[0] === SURFACE.TOP && sinif[1] === SURFACE.LEFT && sinif[2] === SURFACE.RIGHT && sinif[3] === SURFACE.EMIT);
ok('2. Saydam piksel FRONT', sinif[4] === SURFACE.FRONT);
ok('3. Yakin renk (250,0,0) FRONT - tolerans yok', sinif[5] === SURFACE.FRONT);
ok('4. Yari saydam kirmizi FRONT - alfa 255 sart', sinif[6] === SURFACE.FRONT);
ok('5. Palet disi koyu renk FRONT', sinif[7] === SURFACE.FRONT);
ok('6. Palet sabitleri tam deger', SURFACE_COLORS[SURFACE.TOP].join() === '255,0,0'
  && SURFACE_COLORS[SURFACE.EMIT].join() === '255,255,255' && SURFACE_COUNT === 5);

console.log('\n--- sinif katmanlari ---');
// 2x2 sprite: sol ust kirmizi(TOP), sag ust bos(FRONT), alt satir saydam sprite pikseli
const sprite = px([10, 20, 30, 255], [40, 50, 60, 255], [0, 0, 0, 0], [70, 80, 90, 255]);
const spriteMaske = px([255, 0, 0, 255], [0, 0, 0, 0], [255, 0, 0, 255], [0, 0, 255, 255]);
const siniflar = classifyMask(spriteMaske, 4);
const ust = splitByClass(sprite, siniflar, SURFACE.TOP);
const on = splitByClass(sprite, siniflar, SURFACE.FRONT);
const sag = splitByClass(sprite, siniflar, SURFACE.RIGHT);
ok('7. TOP katmani sadece kirmizi boyali OPAK pikseli tasiyor',
  ust && ust[3] === 255 && ust[0] === 10 && ust[7] === 0 && ust[11] === 0 && ust[15] === 0);
ok('8. FRONT katmani boyanmamis pikseli tasiyor', on && on[7] === 255 && on[4] === 40 && on[3] === 0);
ok('9. RIGHT katmani alt sag pikseli tasiyor', sag && sag[15] === 255 && sag[12] === 70);
ok('10. Hic pikseli olmayan sinif null', splitByClass(sprite, siniflar, SURFACE.LEFT) === null);
ok('11. Sprite\'in saydam pikseli maskede kirmizi olsa da katmana girmez (alt sol)', ust[11] === 0);

// hasFacePixels: 4x2 seritte sol 2x2 hep TOP, sag 2x2'de bir FRONT
const serit = new Uint8ClampedArray(4 * 2 * 4).fill(255);
const seritSinif = new Uint8Array([1, 1, 1, 0, 1, 1, 1, 1]);
ok('12. Tamamen TOP olan tile yuz istemez', hasFacePixels(serit, seritSinif, 4, 0, 0, 2, 2) === false);
ok('13. Bir FRONT pikseli olan tile yuz ister', hasFacePixels(serit, seritSinif, 4, 2, 0, 2, 2) === true);
serit[3 * 4 + 3] = 0;   // o FRONT piksel saydam olsun
ok('14. FRONT ama saydam piksel sayilmaz', hasFacePixels(serit, seritSinif, 4, 2, 0, 2, 2) === false);

/* ==========================================================================
 * 2) YON PAYLARI
 * ========================================================================== */
console.log('\n--- yon paylari ---');
const L = (wx, wy, r = 100, key = 'm1') => ({ wx, wy, r, key });
let p = directionShares(0, 0, [L(0, 50)]);
ok('15. Isik ONDE (guneyde): on 1, sol 0, sag 0', yakin(p.front, 1) && p.left === 0 && p.right === 0, JSON.stringify(p));
p = directionShares(0, 0, [L(-50, 0)]);
ok('16. Isik SOLDA: sol 1, on 0, sag 0', yakin(p.left, 1) && p.front === 0 && p.right === 0);
p = directionShares(0, 0, [L(50, 0)]);
ok('17. Isik SAGDA: sag 1', yakin(p.right, 1) && p.left === 0 && p.front === 0);
p = directionShares(0, 0, [L(0, -50)]);
ok('18. Isik ARKADA (kuzeyde): hepsi 0, toplam > 0', p.front === 0 && p.left === 0 && p.right === 0 && p.total > 0);
p = directionShares(0, 0, [L(-50, 50)]);
ok('19. Capraz on-sol: on ve sol ~0.707', yakin(p.front, Math.SQRT1_2) && yakin(p.left, Math.SQRT1_2) && p.right === 0);
p = directionShares(0, 0, [L(0, 50, 100, 'a'), L(0, -50, 100, 'b')]);
ok('20. Iki esit isik, biri onde biri arkada: on 0.5', yakin(p.front, 0.5));
p = directionShares(0, 0, [L(0, 20, 100, 'a'), L(0, -80, 100, 'b')]);
ok('21. Yakin isik agir basar (1 - d/r): on > 0.5', p.front > 0.5, p.front.toFixed(3));
p = directionShares(0, 0, [L(0, 150, 100)]);
ok('22. Menzil disindaki isik sayilmaz', p.total === 0 && p.front === 0);
p = directionShares(0, 0, [L(0, 50)], () => false);
ok('23. Gorunmeyen isik (cokgen disi) sayilmaz', p.total === 0);
p = directionShares(0, 0, [L(0, -8, 100, 'e7')], () => false, 'e7');
ok('24. KENDI isigi (kamp atesi) gorunurluge bakmaz, her yuzu aydinlatir',
  yakin(p.front, 1) && yakin(p.left, 1) && yakin(p.right, 1));
p = directionShares(0, 0, []);
ok('25. Isik yoksa hepsi 0', p.front === 0 && p.total === 0);

/* ==========================================================================
 * 3) COKGEN ICINDE MI - gercek visibilityPolygon ile
 * ========================================================================== */
console.log('\n--- cokgen ---');
// Isik (100,100), sagda x=140..150 arasi 20 px'lik bir kutu (y 90..110)
const occ = { tile: () => false, rects: [{ id: 1, l: 140, t: 90, r: 150, b: 110 }] };
const poly = visibilityPolygon(100, 100, 80, occ);
const acilar = starAngles(poly, 100, 100);
ok('26. Aci dizisi cokgen kose sayisinda ve sirali',
  acilar.length === poly.length / 2 && [...acilar].every((a, i, arr) => i === 0 || a >= arr[i - 1]));
ok('27. Kutunun ONU (x=130) cokgen icinde', pointInStar(poly, acilar, 100, 100, 130, 100) === true);
ok('28. Kutunun ARKASI (x=170) cokgen disinda', pointInStar(poly, acilar, 100, 100, 170, 100) === false);
ok('29. Engelsiz yon (x=40) icinde, menzil disi (x=10) disinda',
  pointInStar(poly, acilar, 100, 100, 40, 100) === true && pointInStar(poly, acilar, 100, 100, 10, 100) === false);
ok('30. Kutunun disindan gecen capraz nokta icinde', pointInStar(poly, acilar, 100, 100, 160, 140) === true);
ok('31. Bos cokgen: hicbir nokta icinde degil', pointInStar(new Float32Array(0), new Float32Array(0), 0, 0, 1, 1) === false);

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
```

- [ ] **Step 2: Kaldigini gor**

Run: `node tests/surface.test.mjs`
Expected: `ERR_MODULE_NOT_FOUND` (shared/surface.js yok)

- [ ] **Step 3: shared/surface.js yaz**

```js
/**
 * shared/surface.js
 * ---------------------------------------------------------------------------
 * YUZEY MASKESI (BLOK W3) - sprite'in hangi pikseli hangi yuz?
 *
 * Hafif egik bakista bir sprite tek bir "tabela" degil: agacin tepesi yatay
 * bir yuzey, kayanin sol kenari sola bakan bir yuz, evin penceresi kendi
 * isigi. W2 hepsini ayni seridi (ayaginin dibindeki zeminin isigi) ile
 * aydinlatiyordu; mesale kayanin solundayken sag yuzu de ayni parlaklikta
 * kaliyordu.
 *
 * Kodun tahmin etmesi yerine SANATCI SOYLER: `X.png` sprite'inin yanina ayni
 * boyutta `X.yuzey.png` koyar, dort-bes duz renkle boyar. Maske yoksa her
 * sey FRONT = bugunku davranis. Renk toleransi YOK - tam deger:
 *
 *   saydam / baska renk  FRONT  on yuz (varsayilan)
 *   255,0,0   kirmizi    TOP    ust / yatay: yerdeki isik yukseldikce ulasmaz
 *   0,255,0   yesil      LEFT   sol yuz: isik soldaysa yanar
 *   0,0,255   mavi       RIGHT  sag yuz: isik sagdaysa yanar
 *   255,255,255 beyaz    EMIT   kendi isigi: gece hep aydinlik (pencere)
 *
 * Burasi SAF hesap: DOM yok, tuval yok. Istemci (assets.js, renderer.js)
 * tuvale cevirir; uretici arac (tools/gen-placeholder-assets.js) paleti
 * BURADAN okur; testler dogrudan cagirir.
 * ---------------------------------------------------------------------------
 */

export const SURFACE = { FRONT: 0, TOP: 1, LEFT: 2, RIGHT: 3, EMIT: 4 };
export const SURFACE_COUNT = 5;
/** Maske paleti - FRONT'un rengi yok (bos birakilir). */
export const SURFACE_COLORS = {
  [SURFACE.TOP]: [255, 0, 0],
  [SURFACE.LEFT]: [0, 255, 0],
  [SURFACE.RIGHT]: [0, 0, 255],
  [SURFACE.EMIT]: [255, 255, 255],
};
export const SURFACE_NAMES = ['front', 'top', 'left', 'right', 'emit'];

/**
 * Maske piksellerini siniflandirir.
 * @param rgba  maske pikselleri (n*4), alfa dahil
 * @param n     piksel sayisi
 * @returns {Uint8Array} piksel basina SURFACE.*
 */
export function classifyMask(rgba, n) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (rgba[o + 3] !== 255) continue;              // saydam / yari saydam = FRONT
    const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
    if (r === 255 && g === 0 && b === 0) out[i] = SURFACE.TOP;
    else if (r === 0 && g === 255 && b === 0) out[i] = SURFACE.LEFT;
    else if (r === 0 && g === 0 && b === 255) out[i] = SURFACE.RIGHT;
    else if (r === 255 && g === 255 && b === 255) out[i] = SURFACE.EMIT;
  }
  return out;
}

/**
 * Sprite'in sadece `cls` sinifindaki (ve opak) piksellerini iceren yeni rgba.
 * O sinifta hic piksel yoksa null - katman tuvali bosuna acilmasin.
 */
export function splitByClass(rgba, classes, cls) {
  const n = classes.length;
  const out = new Uint8ClampedArray(n * 4);
  let var_ = false;
  for (let i = 0; i < n; i++) {
    if (classes[i] !== cls) continue;
    const o = i * 4;
    if (rgba[o + 3] === 0) continue;
    out[o] = rgba[o]; out[o + 1] = rgba[o + 1]; out[o + 2] = rgba[o + 2]; out[o + 3] = rgba[o + 3];
    var_ = true;
  }
  return var_ ? out : null;
}

/**
 * Dikdortgen bolgede (bir tile) YUZ pikseli var mi: TOP olmayan ve opak.
 * Tileset maskesinde zemin tile'lari tamamen TOP boyanir; onlar hicbir
 * silueta girmez, zemin isigini polygon'dan aynen alirlar.
 */
export function hasFacePixels(rgba, classes, stride, x0, y0, w, h) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = y * stride + x;
      if (classes[i] !== SURFACE.TOP && rgba[i * 4 + 3] !== 0) return true;
    }
  }
  return false;
}

/**
 * YON PAYLARI: ayaktaki noktaya ulasan isiklarin hangi yuze ne kadar dustugu.
 *
 * Her isik icin agirlik w = 1 - d/r (cizimdeki halka solmesine yakin).
 * Ayaktan isiga birim vektor v; ekran y asagi, on yuz guneye (+y) bakar:
 *   on  += w * max(0,  v.y)     sol += w * max(0, -v.x)     sag += w * max(0, v.x)
 * Paylar toplam agirliga bolunur: tek isik tam onde -> on = 1. Bu paylar
 * zemin seridinin (butun isiklarin toplami) uzerine carpan olur.
 *
 * ownKey: sprite'in KENDI isigi (kamp atesi, mesale diregi). Gorunurluge
 * bakilmaz, her yuzu aydinlatir - kendi kutusunun icinden dogan isik
 * cokgen testinde kendi ayagini goremezdi.
 *
 * @param gorunur  (L) => boolean - isik ayagi goruyor mu (cokgen icinde mi)
 */
export function directionShares(fx, fy, lights, gorunur = null, ownKey = null) {
  let on = 0, sol = 0, sag = 0, toplam = 0;
  for (const L of lights) {
    if (!(L.r > 0)) continue;
    const dx = L.wx - fx, dy = L.wy - fy;
    const d = Math.hypot(dx, dy);
    if (d >= L.r) continue;
    const w = 1 - d / L.r;
    if (ownKey !== null && L.key === ownKey) { on += w; sol += w; sag += w; toplam += w; continue; }
    if (gorunur && !gorunur(L)) continue;
    if (d < 1e-6) { on += w; toplam += w; continue; }
    const vx = dx / d, vy = dy / d;
    on += w * Math.max(0, vy);
    sol += w * Math.max(0, -vx);
    sag += w * Math.max(0, vx);
    toplam += w;
  }
  if (toplam <= 0) return { front: 0, left: 0, right: 0, total: 0 };
  return { front: on / toplam, left: sol / toplam, right: sag / toplam, total: toplam };
}

/**
 * Gorus cokgeninin koselerinin merkeze gore acilari. visibilityPolygon
 * koseleri zaten aciya gore sirali verir ([-pi, pi)); burada sadece
 * atan2 hesaplanir ve saklanir - isik basina bir kere.
 */
export function starAngles(poly, cx, cy) {
  const n = poly.length >> 1;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = Math.atan2(poly[i * 2 + 1] - cy, poly[i * 2] - cx);
  return a;
}

/**
 * (px, py) isigin gorus cokgeninin icinde mi?
 *
 * Cokgen YILDIZ sekilli (merkezden her yonde tek kenar), koseler aciya gore
 * sirali: noktanin acisinda ikili arama, iki komsu kosenin buyuk yaricapi
 * ile karsilastirma. Kose isinlari (shadow.js) engel kenarlarini iki
 * yandan sardigi icin komsu koseler hemen hep ayni taraftadir; buyugunu
 * almak sinirdaki sprite'i karanlikta degil isikta birakir.
 */
export function pointInStar(poly, angles, cx, cy, px, py) {
  const n = angles.length;
  if (!n) return false;
  const a = Math.atan2(py - cy, px - cx);
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (angles[mid] <= a) lo = mid; else hi = mid - 1;
  }
  const i0 = angles[lo] <= a ? lo : n - 1;   // a en kucuk acidan da kucukse: son kose (sarma)
  const i1 = (i0 + 1) % n;
  const r0 = Math.hypot(poly[i0 * 2] - cx, poly[i0 * 2 + 1] - cy);
  const r1 = Math.hypot(poly[i1 * 2] - cx, poly[i1 * 2 + 1] - cy);
  const d = Math.hypot(px - cx, py - cy);
  return d <= Math.max(r0, r1) + 0.5;
}
```

- [ ] **Step 4: Testi kos** - `node tests/surface.test.mjs` -> `31 gecti, 0 kaldi`

- [ ] **Step 5: run.mjs'e kaydet** - `['shadow', ...]` satirindan sonra:

```js
  ['surface', 'yuzey maskesi - palet, sinif katmanlari, yon paylari, uretilen maskeler'],
```

- [ ] **Step 6: Commit**

```bash
git add shared/surface.js tests/surface.test.mjs tests/run.mjs docs/superpowers
git commit -m "Yuzey maskesi hesabi: palet, sinif katmanlari, yon paylari (BLOK W3)"
```

---

### Task 2: Uretici arac maskeleri yazar + PNG cozucu + cikti testi

**Files:**
- Modify: `tools/png.js` (sonuna `decodePNG`)
- Modify: `tools/gen-placeholder-assets.js` (`autoMask`, `saveMask`, genNodes/genStations/genRuins/genTileset cagrilari, `_LAYOUT` notlari)
- Modify: `tests/surface.test.mjs` (bolum 4: uretilen maskeler)
- Create (uretilir): `assets/sprites/resources/*.yuzey.png`, `assets/tilesets/crocus_terrain.yuzey.png`

**Interfaces:**
- Consumes: `SURFACE, SURFACE_COLORS, classifyMask, hasFacePixels` (Task 1)
- Produces: `decodePNG(buf) -> { width, height, rgba: Buffer }` (8-bit RGBA, interlace yok; filtre 0-4)

- [ ] **Step 1: Testi genislet** - `tests/surface.test.mjs` sonuna (`console.log(\`\\n${pass}...` satirindan ONCE):

```js
/* ==========================================================================
 * 4) URETILEN MASKELER - maske uygun her sprite icin var, olcusu ayni,
 *    sadece palet renkleri. Tileset: zemin TOP, duvar onu FRONT.
 * ========================================================================== */
console.log('\n--- uretilen maskeler ---');
const { decodePNG } = await import('../tools/png.js');
const SPR = path.join(ROOT, 'assets/sprites');
const nodes = oku('data/resource_nodes.json').nodes;
const stations = oku('data/stations.json').stations;
const builds = oku('data/buildables.json').objects;
const market = oku('data/market.json');
const rentals = oku('data/buildings.json');

const uygun = new Set();
for (const n of nodes) { if (n.sprite) uygun.add(n.sprite); if (n.spriteEmpty) uygun.add(n.spriteEmpty); }
for (const s of stations) if (s.sprite) uygun.add(s.sprite);
for (const b of builds) {
  if (b.kind === 'farm') continue;
  for (const f of [b.sprite, b.spriteOpen, b.spriteRuined]) if (f) uygun.add(f);
}
for (const f of Object.values(market.stall?.sprite || {})) uygun.add(f);
if (rentals.sign?.sprite) uygun.add(rentals.sign.sprite);

const paletMi = (r, g, b) => Object.values(SURFACE_COLORS).some((c) => c[0] === r && c[1] === g && c[2] === b);
const eksik = [], olcuFarkli = [], paletDisi = [];
let toplamSinif = new Uint32Array(SURFACE_COUNT);
for (const rel of uygun) {
  const mrel = rel.replace(/\.png$/, '.yuzey.png');
  const mabs = path.join(SPR, mrel);
  if (!fs.existsSync(mabs)) { eksik.push(rel); continue; }
  const s = decodePNG(fs.readFileSync(path.join(SPR, rel)));
  const m = decodePNG(fs.readFileSync(mabs));
  if (s.width !== m.width || s.height !== m.height) { olcuFarkli.push(`${rel} ${s.width}x${s.height} vs ${m.width}x${m.height}`); continue; }
  for (let i = 0; i < m.width * m.height; i++) {
    const o = i * 4;
    if (m.rgba[o + 3] === 0) continue;
    if (m.rgba[o + 3] !== 255 || !paletMi(m.rgba[o], m.rgba[o + 1], m.rgba[o + 2])) { paletDisi.push(rel); break; }
  }
  const cls = classifyMask(m.rgba, m.width * m.height);
  for (let i = 0; i < cls.length; i++) if (s.rgba[i * 4 + 3]) toplamSinif[cls[i]]++;
}
ok('32. Maske uygun her sprite\'in yuzey maskesi var', eksik.length === 0, eksik.join(', '));
ok('33. Her maske sprite\'iyla ayni olcude', olcuFarkli.length === 0, olcuFarkli.join(', '));
ok('34. Maskelerde sadece palet renkleri (tam deger, alfa 255)', paletDisi.length === 0, paletDisi.join(', '));
ok('35. Uretilen maskelerde dort yuz sinifi da kullaniliyor',
  toplamSinif[SURFACE.TOP] > 0 && toplamSinif[SURFACE.LEFT] > 0 && toplamSinif[SURFACE.RIGHT] > 0 && toplamSinif[SURFACE.EMIT] > 0,
  `on ${toplamSinif[0]} ust ${toplamSinif[1]} sol ${toplamSinif[2]} sag ${toplamSinif[3]} isik ${toplamSinif[4]}`);

// Mesale diregi: alev EMIT, direk FRONT. Mese: tepe TOP, govde FRONT.
const sinifSay = (rel) => {
  const s = decodePNG(fs.readFileSync(path.join(SPR, rel)));
  const m = decodePNG(fs.readFileSync(path.join(SPR, rel.replace(/\.png$/, '.yuzey.png'))));
  const cls = classifyMask(m.rgba, m.width * m.height);
  const say = new Uint32Array(SURFACE_COUNT);
  for (let i = 0; i < cls.length; i++) if (s.rgba[i * 4 + 3]) say[cls[i]]++;
  return say;
};
const direk = sinifSay('resources/torch_post.png');
ok('36. Mesale diregi: alev kendi isigi (EMIT), direk on yuz', direk[SURFACE.EMIT] > 0 && direk[SURFACE.FRONT] > 0);
const mese = sinifSay('resources/tree_oak.png');
ok('37. Mese: tepe TOP, kenarlar LEFT/RIGHT, govde FRONT',
  mese[SURFACE.TOP] > 0 && mese[SURFACE.LEFT] > 0 && mese[SURFACE.RIGHT] > 0 && mese[SURFACE.FRONT] > 0);
const kutuk = sinifSay('resources/tree_oak_stump.png');
ok('38. Kutuk (alcak): tamamen TOP - zemin gibi aydinlanir', kutuk[SURFACE.TOP] > 0 && kutuk[SURFACE.FRONT] === 0 && kutuk[SURFACE.LEFT] === 0);

// Tileset
const { TILE_NAMES, TILESET_COLUMNS, TILE_SIZE, tileIsFace } = await import('../shared/tiles.js');
const tsAbs = path.join(ROOT, 'assets/tilesets/crocus_terrain.png');
const tsMaskAbs = path.join(ROOT, 'assets/tilesets/crocus_terrain.yuzey.png');
ok('39. Tileset maskesi var', fs.existsSync(tsMaskAbs));
if (fs.existsSync(tsMaskAbs)) {
  const ts = decodePNG(fs.readFileSync(tsAbs)), tm = decodePNG(fs.readFileSync(tsMaskAbs));
  ok('40. Tileset maskesi ayni olcude', ts.width === tm.width && ts.height === tm.height);
  const cls = classifyMask(tm.rgba, tm.width * tm.height);
  const yuzIster = (name) => {
    const i = TILE_NAMES.indexOf(name);
    return hasFacePixels(ts.rgba, cls, ts.width, (i % TILESET_COLUMNS) * TILE_SIZE, Math.floor(i / TILESET_COLUMNS) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
  };
  ok('41. Duvar onu (wall_stone), ucurum yuzu, cit yuz istiyor',
    yuzIster('wall_stone') && yuzIster('cliff_face') && yuzIster('fence_h') && yuzIster('fence_v'));
  ok('42. Cimen, su, cati, duvar ustu yuz istemiyor (TOP)',
    !yuzIster('grass') && !yuzIster('water') && !yuzIster('roof_red') && !yuzIster('wall_stone_top') && !yuzIster('cliff_top'));
  const hepsiUyumlu = TILE_NAMES.every((n) => n === 'void' || yuzIster(n) === tileIsFace(n));
  ok('43. Tileset maskesi isim listesiyle (tileIsFace) birebir uyumlu', hepsiUyumlu);
}
```

- [ ] **Step 2: Kos, kaldigini gor** - `node tests/surface.test.mjs` -> `decodePNG` yok / maskeler eksik (32, 39 KALDI)

- [ ] **Step 3: tools/png.js sonuna decodePNG ekle**

```js
/**
 * PNG cozucu - SADECE bizim urettigimiz bicim: 8-bit RGBA, interlace yok.
 * Filtre 0-4 hepsi acilir (sanatcinin Aseprite/Paint ciktisi da genelde
 * boyle). Baska renk turu (RGB, palet, gri) -> hata; testler soyler.
 *
 * Kullanim: testler (maske olcusu ve paleti), gelecekte araclar.
 */
export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG degil');
  let p = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
  const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; interlace = data[12]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || ctype !== 6 || interlace !== 0) {
    throw new Error(`desteklenmeyen PNG (bit ${depth}, renk turu ${ctype}, interlace ${interlace}) - 8-bit RGBA olmali`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = 4, stride = w * bpp;
  const out = Buffer.alloc(stride * h);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { width: w, height: h, rgba: out };
}
```

- [ ] **Step 4: Uretici araca maske uretimi ekle**

`tools/gen-placeholder-assets.js` basindaki import'lara:
```js
import { SURFACE, SURFACE_COLORS } from '../shared/surface.js';
```
(dosyada `TILE_NAMES` vb. `../shared/tiles.js`'ten geliyor; ayni yere.)

`saveText`'ten sonra:
```js
/* ==========================================================================
 * YUZEY MASKESI (BLOK W3) - X.png yaninda X.yuzey.png
 *
 * Gercek sanatci maskeyi kendi boyar (renkler shared/surface.js). Placeholder
 * icin siluetten TAHMIN: opak kutunun ust %30'u TOP (kirmizi), kalan
 * satirlarda sol %25 LEFT (yesil), sag %25 RIGHT (mavi), ortasi FRONT (bos).
 * 10 px'ten alcak seyler (kutuk, yama, olta yeri) tamamen TOP - yere yapisik
 * yatay bir sey, zemin gibi aydinlanir. Alev renkleri EMIT (beyaz): mesale
 * diregi, kamp atesi, ocak agzi gece kendi isigini verir.
 *
 * save() ile yazilir: var olan maske EZILMEZ (--force ezer). Sanatci
 * kendi maskesini koyduktan sonra arac onu bozmaz.
 * ========================================================================== */
const ALEV_RENKLERI = new Set(['214,108,40', '246,196,86', '252,236,170', '126,214,198']);
const ust = (cls) => [...SURFACE_COLORS[cls], 255];

function autoMask(cv, { ustOran = 0.30, yanOran = 0.25, duzTavan = 10 } = {}) {
  const m = new Canvas(cv.w, cv.h);
  let x0 = cv.w, x1 = -1, y0 = cv.h, y1 = -1;
  for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
    if (!cv.get(x, y)[3]) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return m;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [r, g, b, a] = cv.get(x, y);
    if (!a) continue;
    if (ALEV_RENKLERI.has(`${r},${g},${b}`)) { m.set(x, y, ust(SURFACE.EMIT)); continue; }
    if (bh <= duzTavan || (y - y0) < bh * ustOran) { m.set(x, y, ust(SURFACE.TOP)); continue; }
    if ((x - x0) < bw * yanOran) m.set(x, y, ust(SURFACE.LEFT));
    else if ((x1 - x) < bw * yanOran) m.set(x, y, ust(SURFACE.RIGHT));
  }
  return m;
}

/** Sprite'in yanina maskesini yazar. Maske istemeyen dosyalar (tarla, yaban atesi) atlanir. */
const MASKESIZ = /^(farmland|wildfire_)/;
function saveMask(relPng, cv) {
  const ad = path.basename(relPng, '.png');
  if (MASKESIZ.test(ad)) return;
  save(relPng.replace(/\.png$/, '.yuzey.png'), autoMask(cv));
}
```

`genNodes` icinde `save(\`assets/sprites/resources/${a.file}.png\`, cv);` satirindan sonra:
```js
    saveMask(`assets/sprites/resources/${a.file}.png`, cv);
```
`genStations` icinde ayni sekilde `save(...)` sonrasina:
```js
    saveMask(`assets/sprites/resources/${a.file}.png`, cv);
```
`genRuins` icinde `save(\`assets/sprites/${d.spriteRuined}\`, cv);` sonrasina:
```js
    saveMask(`assets/sprites/${d.spriteRuined}`, cv);
```

`genTileset` icinde `save('assets/tilesets/crocus_terrain.png', cv);` sonrasina:
```js
  /* Tileset maskesi: yuz tile'lari (tileIsFace) bos = FRONT, geri kalan her
   * sey TOP - zemin, su, cati, duvar ustu yatay yuzeydir. Duvarin ustu ile
   * onu ayri tile oldugu icin tile icinde bolme gerekmiyor. */
  const maske = new Canvas(cv.w, cv.h);
  TILES.forEach((name, i) => {
    if (tileIsFace(name)) return;
    const ox = (i % TILESET_COLS) * TILE, oy = ((i / TILESET_COLS) | 0) * TILE;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      if (cv.get(ox + x, oy + y)[3]) maske.set(ox + x, oy + y, ust(SURFACE.TOP));
    }
  });
  save('assets/tilesets/crocus_terrain.yuzey.png', maske);
```
(`tileIsFace` importu: `../shared/tiles.js` satirina ekle.)

`_LAYOUT.txt` metinlerine (resources ve stations) su satiri ekle:
```
YUZEY MASKESI: her sprite'in yaninda X.yuzey.png (ayni boyut) olabilir.
  kirmizi=ust, yesil=sol yuz, mavi=sag yuz, beyaz=kendi isigi, bos=on yuz.
  Yoksa tamami on yuz sayilir. Kurallar docs/CONTENT.md bolum 39.
```
Tileset `_LAYOUT.txt`'e:
```
YUZEY MASKESI: crocus_terrain.yuzey.png - kirmizi=yatay (zemin, cati, duvar ustu),
  bos=dikey yuz (duvar onu, ucurum, cit). Yoksa shared/tiles.js tileIsFace listesi.
```

- [ ] **Step 5: Uret ve dogrula**

Run: `node tools/gen-placeholder-assets.js` (--force YOK: var olan sprite'lar korunur, sadece maskeler yazilir)
Expected: `+ yazildi: assets/sprites/resources/tree_oak.yuzey.png (32x48)` gibi ~70 satir, `crocus_terrain.yuzey.png`.

Run: `node tests/surface.test.mjs` -> `43 gecti, 0 kaldi`
Run: `node tests/sprite-format.test.mjs` -> hala geciyor (maskeler `.yuzey.png` olarak sprite listelerine girmiyor).

- [ ] **Step 6: Commit**

```bash
git add tools/png.js tools/gen-placeholder-assets.js tests/surface.test.mjs assets/sprites/resources/*.yuzey.png assets/tilesets/crocus_terrain.yuzey.png assets/sprites/resources/_LAYOUT.txt assets/sprites/resources/_LAYOUT_STATIONS.txt assets/tilesets/_LAYOUT.txt
git commit -m "Uretici arac yuzey maskelerini siluetten tahmin edip yaziyor; PNG cozucu"
```

---

### Task 3: Istemci maske yukleme + sinif katmanlari (assets.js, main.js, lights.json)

**Files:**
- Modify: `client/js/assets.js` (import, `maskReady`/`layerCache`, `surfaceSplit`, `surfaceLayers`, `buildMaskManifest`, `loadSurfaceMasks`)
- Modify: `client/js/main.js:281` (loadImages'tan sonra maske yukleme)
- Modify: `data/lights.json` (`surfaces` blogu)
- Modify: `tests/surface.test.mjs` (bolum 5: kaynak metin)

**Interfaces:**
- Consumes: `SURFACE, SURFACE_COUNT, classifyMask, splitByClass` (Task 1)
- Produces:
  - `surfaceSplit(image, mask) -> { layers: (HTMLCanvasElement|null)[5], rgba: Uint8ClampedArray, classes: Uint8Array, w, h }`
  - `surfaceLayers(url) -> { layers, masked: boolean } | null` (tembel, onbellekli)
  - `buildMaskManifest() -> string[]` (sprite URL'leri, maske aranacaklar)
  - `loadSurfaceMasks(urls) -> Promise<Map>`
  - `Data.lights.surfaces` = `{ enabled, wrap, topFade }`

- [ ] **Step 1: Kaynak-metin testini yaz** - `tests/surface.test.mjs` sonuna:

```js
/* ==========================================================================
 * 5) ISTEMCI - kaynak metin (tarayici yok)
 * ========================================================================== */
console.log('\n--- istemci ---');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const a = src('client/js/assets.js'), mn = src('client/js/main.js');
ok('44. assets: maske sadece uygun sprite'lar icin araniyor (node, istasyon, yapi, stant, tabela)',
  a.includes('export function buildMaskManifest()') && a.includes("b.kind === 'farm'") && !a.includes('PATHS.character(') === false
  && a.includes('Data.stallDef?.sprite') && a.includes('Data.rentSign?.sprite'));
ok('45. assets: maske URL\'si X.png -> X.yuzey.png', a.includes(".replace(/\\.png$/, '.yuzey.png')"));
ok('46. assets: maskesi olmayan sprite hata degil, tek satir bilgi',
  a.includes('console.info(') && a.includes('export async function loadSurfaceMasks('));
ok('47. assets: sinif katmanlari shared/surface.js ile kesiliyor',
  a.includes("from '/shared/surface.js'") && a.includes('classifyMask(') && a.includes('splitByClass('));
ok('48. assets: olcusu uymayan maske yok sayiliyor (uyari)',
  a.includes('mask.width !== image.width') && a.includes('console.warn('));
ok('49. main: maskeler gorsellerden sonra yukleniyor',
  mn.includes('await loadImages(buildImageManifest(APPEARANCE_OPTIONS));') && mn.includes('await loadSurfaceMasks(buildMaskManifest());'));
const lightsJson = oku('data/lights.json');
ok('50. lights.json: surfaces ayari (enabled, wrap, topFade)',
  lightsJson.surfaces && typeof lightsJson.surfaces.enabled === 'boolean'
  && lightsJson.surfaces.wrap >= 0 && lightsJson.surfaces.wrap <= 1 && lightsJson.surfaces.topFade > 0);
```

- [ ] **Step 2: Kos, 44-50 KALDI**

- [ ] **Step 3: assets.js**

Import (dosya basina, `const imageCache` ustune):
```js
import { SURFACE_COUNT, classifyMask, splitByClass } from '/shared/surface.js';
```

`loadImages`'tan sonra:
```js
/* ==========================================================================
 * YUZEY MASKELERI (BLOK W3)
 *
 * X.png'nin yaninda X.yuzey.png varsa sprite sinif katmanlarina bolunur
 * (kurallar shared/surface.js). Maske yoksa sprite tek parca FRONT'tur -
 * bugunku davranis. Bu yuzden 404 bir hata degil: sanatci maskeyi
 * boyadikca gorunum iyilesir, boyamadikca hicbir sey bozulmaz.
 * ========================================================================== */
const maskReady = new Map();    // sprite url -> maske Image
const layerCache = new Map();   // sprite url -> { layers, masked }
const maskUrlOf = (url) => url.replace(/\.png$/, '.yuzey.png');

/** Sprite + maske -> sinif basina tuval (o sinifta piksel yoksa null). */
export function surfaceSplit(image, mask) {
  const w = image.width, h = image.height;
  const okuPiksel = (im) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, w, h).data;
  };
  const rgba = okuPiksel(image);
  const classes = classifyMask(okuPiksel(mask), w * h);
  const layers = [];
  for (let c = 0; c < SURFACE_COUNT; c++) {
    const part = splitByClass(rgba, classes, c);
    if (!part) { layers.push(null); continue; }
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').putImageData(new ImageData(part, w, h), 0, 0);
    layers.push(cv);
  }
  return { layers, rgba, classes, w, h };
}

/** Yuklenmis sprite'in sinif katmanlari (tembel). Maskesizse FRONT = sprite'in kendisi. */
export function surfaceLayers(url) {
  let s = layerCache.get(url);
  if (s) return s;
  const image = ready.get(url);
  if (!image) return null;
  const mask = maskReady.get(url);
  if (mask && (mask.width !== image.width || mask.height !== image.height)) {
    console.warn(`Yuzey maskesi olcusu uymuyor, yok sayildi: ${url} ${image.width}x${image.height} vs ${mask.width}x${mask.height}`);
  }
  s = mask && mask.width === image.width && mask.height === image.height
    ? { layers: surfaceSplit(image, mask).layers, masked: true }
    : { layers: [image, null, null, null, null], masked: false };
  layerCache.set(url, s);
  return s;
}

/** Maske aranacak sprite URL'leri: node, istasyon, yapi (tarla haric), stant, tabela. */
export function buildMaskManifest() {
  const urls = [];
  for (const n of Object.values(Data.nodes)) {
    if (n.sprite) urls.push(PATHS.sprite(n.sprite));
    if (n.spriteEmpty) urls.push(PATHS.sprite(n.spriteEmpty));
  }
  for (const s of Object.values(Data.stations)) if (s.sprite) urls.push(PATHS.sprite(s.sprite));
  for (const b of Data.buildableList) {
    if (b.kind === 'farm') continue;     // tarla: toprak + ekin katmanli cizim, yuzu yok
    for (const f of [b.sprite, b.spriteOpen, b.spriteRuined]) if (f) urls.push(PATHS.sprite(f));
  }
  for (const rel of Object.values(Data.stallDef?.sprite || {})) urls.push(PATHS.sprite(rel));
  if (Data.rentSign?.sprite) urls.push(PATHS.sprite(Data.rentSign.sprite));
  return [...new Set(urls)];
}

export async function loadSurfaceMasks(urls) {
  const eksik = [];
  await Promise.all(urls.map(async (u) => {
    try { maskReady.set(u, await loadImage(maskUrlOf(u))); }
    catch { eksik.push(u); }
  }));
  layerCache.clear();
  if (eksik.length) {
    console.info(`Yuzey maskesi olmayan ${eksik.length} sprite on yuz sayilacak: ${eksik.slice(0, 4).map((u) => u.split('/').pop()).join(', ')}${eksik.length > 4 ? ', ...' : ''}`);
  }
  return maskReady;
}
```

- [ ] **Step 4: main.js** - import satirina `loadSurfaceMasks, buildMaskManifest` ekle; `await loadImages(buildImageManifest(APPEARANCE_OPTIONS));` satirindan sonra:
```js
    // Yuzey maskeleri (BLOK W3): yoksa sprite on yuz sayilir, oyun bekletmez
    await loadSurfaceMasks(buildMaskManifest());
```

- [ ] **Step 5: lights.json** - `"shadows": true` satirinin yanina:
```json
  "surfaces": {
    "_comment": [
      "YUZEY MASKESI (BLOK W3): X.yuzey.png ile sprite'in ust/sol/sag/on yuzu ayri aydinlanir.",
      "enabled=false: maskeler yok sayilir, her sey on yuz (W2 gorunumu).",
      "wrap: yuzun isikla acisi 90 dereceyi gecince bile kalan pay (0 = tam Lambert, 1 = yon yok).",
      "topFade: yatay yuzey (kirmizi) ayaktan bu kadar px yukseldiginde tamamen karanlik."
    ],
    "enabled": true,
    "wrap": 0.35,
    "topFade": 24
  },
```

- [ ] **Step 6: Kos** - `node tests/surface.test.mjs` -> `50 gecti`; `node tests/daylight.test.mjs` hala geciyor.

- [ ] **Step 7: Commit**

```bash
git add client/js/assets.js client/js/main.js data/lights.json tests/surface.test.mjs
git commit -m "Istemci yuzey maskelerini yukleyip sprite'i sinif katmanlarina boluyor"
```

---

### Task 4: Tileset maskesi (tilemap.js)

**Files:**
- Modify: `client/js/render/tilemap.js` (import, tileset yukleme, `_tileNeedsFace`, `faceRuns`, `drawTileTo`)
- Modify: `tests/surface.test.mjs` (bolum 5 devam)

**Interfaces:**
- Consumes: `surfaceSplit` (Task 3), `hasFacePixels, SURFACE` (Task 1)
- Produces: `ts.surface = { layers, needsFace: Uint8Array } | null`; `drawTileTo(ctx, tx, ty, dx, dy, cls = null) -> boolean` (bir sey cizdi mi); `_tileNeedsFace(tx, ty)`

- [ ] **Step 1: Test** - bolum 5'e ekle:
```js
const t = src('client/js/render/tilemap.js');
ok('51. tilemap: tileset maskesi deneniyor, yoksa isim listesi (tileIsFace) devrede',
  t.includes("'.yuzey.png'") && t.includes('ts.surface') && t.includes('tileIsFace(') && t.includes('needsFace'));
ok('52. tilemap: dizi tabani _tileNeedsFace ile', t.includes('_tileNeedsFace(tx, ty)') && t.includes('const yuz = (tx, ty) => this._tileNeedsFace(tx, ty);'));
ok('53. tilemap: drawTileTo sinif alip o katmandan ciziyor, yuz istemeyen tile hic cizilmiyor',
  t.includes('drawTileTo(ctx, tx, ty, dx, dy, cls = null)') && t.includes('ts.surface.layers[cls]') && t.includes('needsFace[local]'));
```

- [ ] **Step 2: Kos, 51-53 KALDI**

- [ ] **Step 3: tilemap.js**

Import: `import { loadImage, surfaceSplit } from '../assets.js';` ve `import { SURFACE, hasFacePixels } from '/shared/surface.js';`

Tileset yuklemede `const image = await loadImage(imageUrl);` sonrasina:
```js
    /* YUZEY MASKESI (BLOK W3): crocus_terrain.yuzey.png varsa tile'lar
     * piksel piksel sinif katmanlarina bolunur; needsFace tile'in bir yuz
     * (TOP olmayan opak) pikseli var mi der. Yoksa shared/tiles.js
     * tileIsFace isim listesi (W2) calisir. */
    let surface = null;
    try {
      const mask = await loadImage(imageUrl.replace(/\.png$/, '.yuzey.png'));
      if (mask.width === image.width && mask.height === image.height) {
        const s = surfaceSplit(image, mask);
        const needsFace = new Uint8Array(def.tilecount || 0);
        const margin = def.margin || 0, spacing = def.spacing || 0;
        for (let i = 0; i < needsFace.length; i++) {
          const x0 = margin + (i % def.columns) * (def.tilewidth + spacing);
          const y0 = margin + Math.floor(i / def.columns) * (def.tileheight + spacing);
          needsFace[i] = hasFacePixels(s.rgba, s.classes, s.w, x0, y0, def.tilewidth, def.tileheight) ? 1 : 0;
        }
        surface = { layers: s.layers, needsFace };
      } else console.warn(`Tileset maskesi olcusu uymuyor, yok sayildi: ${imageUrl}`);
    } catch { /* maske yok: isim listesi */ }
```
ve `tilesets.push({ ... image, surface, ...`.

`_tileNameAt`'tan sonra:
```js
  /**
   * Bu karede YUZ var mi (dizi tabani / dizi uyesi olur mu)?
   * Maske varsa piksellerden, yoksa isimden. Ustteki katman kazanir.
   */
  _tileNeedsFace(tx, ty) {
    if (!this.map.inBounds(tx, ty)) return false;
    const i = ty * this.map.width + tx;
    for (let l = this.below.length - 1; l >= 0; l--) {
      const gid = this.below[l].data[i];
      if (!gid) continue;
      const ts = this._tilesetFor(gid);
      if (!ts) return false;
      const local = gid - ts.firstgid;
      return ts.surface ? ts.surface.needsFace[local] === 1 : tileIsFace(TILE_NAMES[local] || '');
    }
    return false;
  }
```
`faceRuns` icinde: `const yuz = (tx, ty) => this._tileNeedsFace(tx, ty);`

`drawTileTo`:
```js
  /**
   * Tek bir kareyi (butun alt katmanlariyla) verilen ctx'e cizer.
   * cls verilirse (BLOK W3) sadece o yuzey sinifinin pikselleri: maske varsa
   * sinif katmanindan; yoksa cls===FRONT ve tileIsFace ise tile'in kendisi.
   * Yuz istemeyen tile (zemin) hic cizilmez - cit araligindan gorunen cimen
   * zeminin isigini korur.
   * @returns {boolean} bir sey cizildi mi
   */
  drawTileTo(ctx, tx, ty, dx, dy, cls = null) {
    if (!this.map.inBounds(tx, ty)) return false;
    const i = ty * this.map.width + tx;
    let cizildi = false;
    for (const layer of this.below) {
      const gid = layer.data[i];
      if (!gid) continue;
      const ts = this._tilesetFor(gid);
      if (!ts) continue;
      const local = gid - ts.firstgid;
      let image = ts.image;
      if (cls !== null) {
        if (ts.surface) {
          if (!ts.surface.needsFace[local]) continue;
          image = ts.surface.layers[cls];
          if (!image) continue;
        } else if (cls !== SURFACE.FRONT || !tileIsFace(TILE_NAMES[local] || '')) continue;
      }
      const sx = ts.margin + (local % ts.columns) * (ts.tileWidth + ts.spacing);
      const sy = ts.margin + Math.floor(local / ts.columns) * (ts.tileHeight + ts.spacing);
      ctx.drawImage(image, sx, sy, ts.tileWidth, ts.tileHeight, dx, dy, ts.tileWidth, ts.tileHeight);
      cizildi = true;
    }
    return cizildi;
  }
```

- [ ] **Step 4: Kos** - `node tests/surface.test.mjs` 53 gecti; `node tests/shadow.test.mjs` hala geciyor (33e: `faceRuns(cam) {` ve `tileIsFace(` hala var).

- [ ] **Step 5: Commit**
```bash
git add client/js/render/tilemap.js tests/surface.test.mjs
git commit -m "Tileset yuzey maskesi: duvar dizileri piksel piksel sinif katmanlarindan ciziliyor"
```

---

### Task 5: Renderer - sinif katmanlariyla on yuz cizimi

**Files:**
- Modify: `client/js/render/renderer.js` (import, ctor tuvaller, `resize`, `_punchLight` donus, `_drawLight` cagri, `_drawLitFaces`, `_yuzPaylari`, `_cokgenIcinde`, `_spriteFileOf`, `_spriteBoxOf`)
- Modify: `tests/shadow.test.mjs` (33b, 33c, 33f kontrolleri yeni yapiya)
- Modify: `tests/surface.test.mjs` (bolum 5 devam)

**Interfaces:**
- Consumes: `surfaceLayers, PATHS` (Task 3), `SURFACE, SURFACE_COUNT, directionShares, starAngles, pointInStar` (Task 1), `drawTileTo(..., cls)` (Task 4)
- Produces: `_drawLitFaces(lc, list, isiklar, timeMs)`; `_punchLight(...) -> golge kaydi | null`; `isiklar[i].golge`

- [ ] **Step 1: Testler**

`tests/shadow.test.mjs` 33b/33c/33f satirlarini soyle degistir:
```js
  ok('33b. Isik gecisi on yuzleri de aydinlatiyor (sinif katmanlari, W3)',
    r.includes('this._drawLitFaces(lc, list, isiklar, timeMs);') && govde.length > 0
    && govde.includes('yuzler[c].g.drawImage(this.lightCanvas, kx, satir, kw, 1, dx, dy, w, h)'));
  ok('33c. Yuz katmani siluetle kirpiliyor, maskede siluetin alti temizleniyor, yuz basiliyor',
    govde.includes("'destination-in'") && govde.includes("'destination-out'") && govde.includes('siller[c].cv'));
```
(33f'deki `case ENTITY.PLAYER:\n      case ENTITY.NPC: return characterFrameSize` kalir - `_spriteBoxOf` bu satiri korur.)

`tests/surface.test.mjs` bolum 5'e:
```js
const r = src('client/js/render/renderer.js');
const govde = r.slice(r.indexOf('  _drawLitFaces('), r.indexOf('  _yuzPaylari('));
ok('54. renderer: her sinif icin yuz ve siluet katmani, EMIT sadece maskeyi deliyor',
  r.includes('this._yuzKatman') && r.includes('this._silKatman') && govde.includes('c !== SURFACE.EMIT'));
ok('55. renderer: pay = wrap + (1-wrap) * yon payi; surfaces.enabled=false -> her sey FRONT pay 1',
  r.includes('sarma + (1 - sarma) * s.front') && r.includes('ayar.enabled !== false') && govde.includes('!yonlu ||'));
ok('56. renderer: TOP yukseldikce soner (topFade), digerlerinde W2 tepe kararmasi kalir',
  govde.includes('ustSolma') && govde.includes('YUZ_TEPE_KARARMA'));
ok('57. renderer: gorunurluk isigin cokgeninden (pointInStar), aci dizisi isik basina bir kere',
  r.includes('pointInStar(') && r.includes('golge.acilar ||') && r.includes('L.golge = this._punchLight('));
ok('58. renderer: maskesiz sprite W2 gibi - _drawEntity ile FRONT, pay 1',
  govde.includes('this._drawEntity(siller[SURFACE.FRONT].g, it, timeMs)'));
ok('59. renderer: kendi isigi olan sprite (kamp atesi) kendi yuzunu karartmiyor',
  govde.includes('`e${it.e.id}`'));
```

- [ ] **Step 2: Kos, 54-59 ve shadow 33b/33c KALDI**

- [ ] **Step 3: renderer.js**

Import'lar:
```js
import { Data, surfaceLayers, PATHS } from '../assets.js';
import { SURFACE, SURFACE_COUNT, directionShares, starAngles, pointInStar } from '/shared/surface.js';
```
(`Data` importu zaten var - o satiri genislet.)

Ctor: `_faceCanvas/_silCanvas` dort satiri yerine:
```js
    /* On yuz gecisi (BLOK W2/W3): sinif basina bir yuz katmani (FRONT, TOP,
     * LEFT, RIGHT) ve bir siluet katmani (+EMIT). Hepsi maskeyle ayni boyda. */
    const katman = () => { const cv = document.createElement('canvas'); return { cv, g: cv.getContext('2d') }; };
    this._yuzKatman = Array.from({ length: SURFACE_COUNT }, katman);
    this._silKatman = Array.from({ length: SURFACE_COUNT }, katman);
```
`resize`: `for (const cv of [this._faceCanvas, this._silCanvas])` yerine:
```js
    for (const k of [...this._yuzKatman, ...this._silKatman]) {
      k.cv.width = this.lightCanvas.width; k.cv.height = this.lightCanvas.height;
      k.g.imageSmoothingEnabled = false;
    }
```

`_punchLight` sonu: `lc.restore();` sonrasina `return golge;` ve basinda `const golge = this._golgeBilgisi(...)`, `const poly = golge?.poly;`.

`_drawLight`: `for (const L of isiklar) this._punchLight(...)` yerine:
```js
    for (const L of isiklar) L.golge = this._punchLight(lc, L.wx - this.cam.x, L.wy - this.cam.y, L.r, timeMs, L.key);
```
ve `this._drawLitFaces(lc, list, isiklar, timeMs);`

`_drawLitFaces` tamamen:
```js
  /**
   * ON YUZLER (BLOK W2 + W3): her sprite, AYAGININ DIBINDEKI zeminin isigini
   * alir; maskesi varsa yuzleri AYRI AYRI.
   *
   * W2: hafif egik bakista sprite dikey bir tabela, golge zemine duser.
   * Yuzun isigi = tabaninin onundeki zemin satiri (surekli, butun isiklarin
   * toplami, gorunurluk dahil). Serit sprite'in ustune dikey surulur, alfa
   * ile maskelenir.
   *
   * W3: sprite'in yaninda X.yuzey.png varsa (shared/surface.js) pikseller
   * bes sinifa ayrilir ve her sinif kendi PAYIYLA cizilir:
   *   FRONT/LEFT/RIGHT  serit x (sarma + (1-sarma) x yon payi) - isik hangi
   *                     yandaysa o yuz yanar (directionShares)
   *   TOP               serit, ama ayaktan topFade px yukseldiginde tamamen
   *                     karanlik: kaya ustu yari aydinlik, cati karanlik
   *   EMIT              maskede alti temizlenir - kendi isigi
   * Maskesiz sprite (canli, oyuncu, tarla, boyanmamis sanat) tamamen FRONT,
   * pay 1: W2 ile ayni. surfaces.enabled=false her seyi bu yola sokar.
   *
   * Katmanlar: sinif basina bir yuz tuvali (serit + karartma) ve bir siluet
   * tuvali. Sonda sinif basina: yuz &= siluet; maske -= siluet; maske += yuz.
   * Entity basina sinif sayisi kadar kucuk drawImage - W2'deki ucu bese
   * cikar, tam-boy islemler 9+13. 100 entity'de hedef <= 5 ms.
   */
  _drawLitFaces(lc, list, isiklar, timeMs) {
    if (Data.lights?.shadows === false) return;
    const W = this.lightCanvas.width, H = this.lightCanvas.height;
    const ayar = Data.lights?.surfaces || {};
    const yonlu = ayar.enabled !== false;
    const sarma = Math.min(1, Math.max(0, ayar.wrap ?? 0.35));
    const ustSolma = Math.max(1, ayar.topFade ?? 24);
    const [tr, tg, tb] = this.world.currentTint();
    const renk = `rgb(${tr}, ${tg}, ${tb})`;
    const yuzler = this._yuzKatman, siller = this._silKatman;
    for (let c = 0; c < SURFACE_COUNT; c++) {
      for (const k of [yuzler[c], siller[c]]) {
        k.g.globalCompositeOperation = 'source-over'; k.g.globalAlpha = 1; k.g.clearRect(0, 0, W, H);
      }
      yuzler[c].g.fillStyle = renk;
    }
    const kullanildi = new Uint8Array(SURFACE_COUNT);
    const kararma = this._tepeKararmaSeridi();
    const ekranda = (dx, dy, w, h) => !(dx + w <= 0 || dx >= W || dy + h <= 0 || dy >= H);

    /** Sinif c: taban seridini (satir sy, genislik fw) sprite kutusuna gerdir, payla karart. */
    const yuz = (c, sx, sy, w, h, fw, pay) => {
      const g = yuzler[c].g;
      const satir = Math.round(sy);
      if (satir < 0 || satir >= H) return;
      const dx = Math.round(sx - w / 2), dy = Math.round(sy - h);
      const kx = Math.max(0, Math.min(W - 1, Math.round(sx - fw / 2)));
      const kw = Math.max(1, Math.min(fw, W - kx));
      g.globalAlpha = 1;
      g.drawImage(this.lightCanvas, kx, satir, kw, 1, dx, dy, w, h);
      if (c === SURFACE.TOP) {
        // YATAY YUZEY: ayakta zemin kadar aydinlik, ustSolma px yukarida karanlik
        const n = Math.min(h, ustSolma);
        if (h > n) g.fillRect(dx, dy, w, h - n);
        g.drawImage(kararma, 0, 0, 1, kararma.height, dx, dy + h - n, w, n);
        return;
      }
      // Yuze dusmeyen pay kadar ek karanlik (source-over: 1 - pay * (1 - D))
      if (pay < 0.995) { g.globalAlpha = 1 - pay; g.fillRect(dx, dy, w, h); }
      // Yukari dogru hafif kararma: tepe isiktan uzak (W2)
      const ust = Math.min(YUZ_TEPE_KARARMA_TAVAN, h * YUZ_TEPE_KARARMA / 48);
      if (ust > 0.01) { g.globalAlpha = ust; g.drawImage(kararma, 0, 0, 1, kararma.height, dx, dy, w, h); }
    };

    // a) HARITA YUZLERI - duvar, ucurum, cit dizileri (maske varsa piksel piksel)
    if (this.tilemap) {
      const T = TILE_SIZE;
      for (const r of this.tilemap.faceRuns(this.cam)) {
        const w = r.w * T, h = r.n * T;
        const sx = r.tx * T - this.cam.x + w / 2, sy = (r.ty + 1) * T - this.cam.y;
        const dx = Math.round(sx - w / 2), dy = Math.round(sy - h);
        if (!ekranda(dx, dy, w, h)) continue;
        const p = this._yuzPaylari(r.tx * T + w / 2, (r.ty + 1) * T, isiklar, null, sarma, yonlu);
        for (let c = 0; c < SURFACE_COUNT; c++) {
          if (!yonlu && c !== SURFACE.FRONT) break;
          let cizildi = false;
          for (let i = 0; i < r.w; i++) for (let j = 0; j < r.n; j++) {
            if (this.tilemap.drawTileTo(siller[c].g, r.tx + i, r.ty - j, dx + i * T, dy + (r.n - 1 - j) * T, yonlu ? c : null)) cizildi = true;
          }
          if (!cizildi) continue;
          kullanildi[c] = 1;
          if (c !== SURFACE.EMIT) yuz(c, sx, sy, w, h, w, p[c]);
        }
      }
    }

    // b) ENTITY'LER - maskeli olanlar sinif sinif, digerleri tek parca FRONT
    for (const it of list) {
      const kutu = this._spriteBoxOf(it.e);
      if (!kutu) continue;
      const dx = Math.round(it.sx - kutu.w / 2), dy = Math.round(it.sy - kutu.h);
      if (!ekranda(dx, dy, kutu.w, kutu.h)) continue;
      const fw = this.world._collisionBoxOf(it.e)?.w ?? Math.min(kutu.w, 8);
      const dosya = this._spriteFileOf(it.e);
      const katman = dosya ? surfaceLayers(PATHS.sprite(dosya)) : null;
      if (!yonlu || !katman?.masked) {
        this._drawEntity(siller[SURFACE.FRONT].g, it, timeMs);
        kullanildi[SURFACE.FRONT] = 1;
        yuz(SURFACE.FRONT, it.sx, it.sy, kutu.w, kutu.h, fw, 1);
        continue;
      }
      const p = this._yuzPaylari(it.wx, it.wy, isiklar, `e${it.e.id}`, sarma, yonlu);
      for (let c = 0; c < SURFACE_COUNT; c++) {
        const im = katman.layers[c];
        if (!im) continue;
        siller[c].g.drawImage(im, dx, dy);
        kullanildi[c] = 1;
        if (c !== SURFACE.EMIT) yuz(c, it.sx, it.sy, kutu.w, kutu.h, fw, p[c]);
      }
    }

    // c) Sinif basina: yuz &= siluet; maske -= siluet; maske += yuz (EMIT: sadece delik)
    for (let c = 0; c < SURFACE_COUNT; c++) {
      if (!kullanildi[c]) continue;
      const sil = siller[c].cv;
      if (c !== SURFACE.EMIT) {
        const g = yuzler[c].g;
        g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(sil, 0, 0);
      }
      lc.globalAlpha = 1;
      lc.globalCompositeOperation = 'destination-out';
      lc.drawImage(sil, 0, 0);
      if (c !== SURFACE.EMIT) { lc.globalCompositeOperation = 'source-over'; lc.drawImage(yuzler[c].cv, 0, 0); }
    }
    lc.globalCompositeOperation = 'source-over';
  }

  /**
   * Bir sprite'in yuz paylari [FRONT, TOP, LEFT, RIGHT, EMIT] - 0..1.
   * Yonsuz modda (surfaces.enabled=false) hepsi 1. Ayak noktasinin yarim
   * piksel onu sinanir: nokta kendi carpisma kutusunun alt kenarinda durur,
   * kutunun icine dusmesin.
   */
  _yuzPaylari(fx, fy, isiklar, kendiKey, sarma, yonlu) {
    const p = new Float32Array(SURFACE_COUNT).fill(1);
    if (!yonlu) return p;
    const py = fy + 0.5;
    const s = directionShares(fx, py, isiklar, (L) => !L.golge || this._cokgenIcinde(L.golge, fx, py), kendiKey);
    p[SURFACE.FRONT] = sarma + (1 - sarma) * s.front;
    p[SURFACE.LEFT] = sarma + (1 - sarma) * s.left;
    p[SURFACE.RIGHT] = sarma + (1 - sarma) * s.right;
    return p;
  }

  /** Nokta isigin gorus cokgeninde mi? Aci dizisi kayda bir kere yazilir. */
  _cokgenIcinde(golge, px, py) {
    golge.acilar ||= starAngles(golge.poly, golge.x, golge.y);
    return pointInStar(golge.poly, golge.acilar, golge.x, golge.y, px, py);
  }

  /**
   * Maske uygun entity'nin tek parca PNG dosyasi (assets/sprites'a gore);
   * degilse null. Tarla katmanli cizildigi (toprak + ekin) icin disarida.
   */
  _spriteFileOf(e) {
    switch (e.t) {
      case ENTITY.NODE: return nodeSpriteFile(Data.nodes[e.k] || {}, e.s) || null;
      case ENTITY.STATION: return Data.stations[e.k]?.sprite || null;
      case ENTITY.BUILD: {
        const def = Data.buildables[e.k];
        return def && def.kind !== 'farm' ? buildSpriteFile(def, e.s, e.d === 1) : null;
      }
      case ENTITY.STALL: return Data.stallDef ? stallSpriteFile(Data.stallDef, e.f ?? 0) : null;
      case ENTITY.RENTAL: return Data.rentSign?.sprite || null;
      default: return null;
    }
  }
```
`_spriteBoxOf`:
```js
  /** Sprite kutusu {w, h} - alt-orta anchor. Yere dusen esya sayilmaz. */
  _spriteBoxOf(e) {
    const dosya = this._spriteFileOf(e);
    if (dosya) return worldSpriteSize(dosya);
    switch (e.t) {
      case ENTITY.BUILD: return worldSpriteSize(buildSpriteFile(Data.buildables[e.k] || {}, e.s, e.d === 1));
      case ENTITY.MOB: return e.s === 'dead' ? mobDeadSize(Data.mobs[e.k]) : mobFrameSize(Data.mobs[e.k]);
      case ENTITY.PLAYER:
      case ENTITY.NPC: return characterFrameSize(e.ly?.[0] || 'base_light');
      default: return null;
    }
  }
```

- [ ] **Step 4: Kos** - `node tests/surface.test.mjs` 59 gecti; `node tests/shadow.test.mjs` hepsi gecti; `node tests/daylight.test.mjs` 77 gecti (`_drawLitFaces` hala `_drawLight`'tan sonra).

- [ ] **Step 5: Gorsel dogrulama** - `npm run dev:night` (preview `dev-night`, 8098). Meadowbrook'ta mesale tasiyan karakterle agacin sol/sag/onune git; duvar dibine git. Bak: kaya/agac tepe karanlik, isik soldayken sol yuz aydinlik; mesale diregi alevi gece parlak; cimen (cit araligi) zemin isigi; konsolda hata yok; `performance.now()` ile `_drawLitFaces` suresi <= 5 ms (javascript_tool ile olc). Ekran goruntusu al.

- [ ] **Step 6: Commit**
```bash
git add client/js/render/renderer.js tests/shadow.test.mjs tests/surface.test.mjs
git commit -m "On yuzler sinif katmanlariyla: sol/sag/ust/on yuz isigin yonune tepki veriyor"
```

---

### Task 6: Dokumantasyon, tam test, hafiza

**Files:**
- Modify: `docs/CONTENT.md` (bolum 39, `### KAPATMA DUGMESI` ustune yeni alt bolum)
- Modify: `README.md` (varsa isik/golge satiri - tek cumle)
- Memory: `crocus-plains-blok-w-golge.md`

- [ ] **Step 1: CONTENT.md** - `### KAPATMA DUGMESI` basligindan ONCE:

```markdown
### YUZEY MASKESI (W3): sanatci hangi pikselin hangi yuz oldugunu soyler

W2 her sprite'i tek tabela sayiyordu: mesale kayanin solundayken sag yuzu
de ayni parlaklikta, agacin tepesi govdesiyle bir. Kod tahmin etmesin diye
maske: `X.png` yaninda ayni boyutta `X.yuzey.png`, dort-bes duz renk
(`shared/surface.js`, tolerans YOK):

| renk | sinif | ne olur |
|---|---|---|
| bos / baska | on yuz | ayaginin dibindeki zeminin isigi x (sarma + (1-sarma) x on pay) |
| 255,0,0 | ust / yatay | zemin isigi, ayaktan `topFade` px yukarida sifir: kaya ustu yarim, cati karanlik |
| 0,255,0 | sol yuz | isik soldaysa yanar |
| 0,0,255 | sag yuz | isik sagdaysa yanar |
| 255,255,255 | kendi isigi | gece hep aydinlik (pencere, alev) |

Pay hesabi `directionShares`: ayaga ulasan (gorus cokgeninin icindeki)
her isik icin agirlik `1 - d/r`, ayaktan isiga birim vektorun on/sol/sag
bileseni. Sprite'in KENDI isigi (kamp atesi) gorunurluge bakmaz, her yuzu
aydinlatir. Ayarlar `data/lights.json` -> `surfaces`: `enabled` (false =
W2), `wrap` (yon disi kalan pay, 0.35), `topFade` (24 px).

**Maske sadece** node, istasyon, yapi (tarla haric), pazar standi, tabela
ve tileset icin aranir. Canli ve oyuncu tabeladir - on yuz. Maske yoksa
404 normal, sprite on yuz sayilir; **boyanmamis sanat hicbir seyi
bozmaz.** Olcusu uymayan maske uyariyla yok sayilir.

**Tileset:** `crocus_terrain.yuzey.png`. Zemin, su, cati, duvar ustu
kirmizi (yatay); duvar onu, ucurum yuzu, cit bos. Yatay-yalniz tile hicbir
silueta girmez: cit araligindan gorunen cimen zemin isigini korur. Maske
yoksa `tileIsFace` isim listesi (W2) calisir.

**Placeholder maskeleri** `tools/gen-placeholder-assets.js` siluetten
tahmin eder (ust %30 kirmizi, yan %25 yesil/mavi, 10 px'ten alcak sey
tamamen kirmizi, alev renkleri beyaz) ve var olan maskeyi EZMEZ. Gercek
sanatci maskeyi kendisi boyar; format ayni, kod degismez.

Cizim (`renderer._drawLitFaces`): sinif basina bir yuz ve bir siluet
katmani; entity basina sinif kadar drawImage. Test: `tests/surface.test.mjs`.
```

- [ ] **Step 2: Tam test** - `npm test` arka planda (~30 dk). Beklenen: butun paketler gecti (surface dahil 34 paket).

- [ ] **Step 3: Hafiza** - `crocus-plains-blok-w-golge.md`'ye W3 bolumu: maske formati, kullanicinin uc karari, kapatma dugmesi `surfaces.enabled`, uretici arac tahmini, "kullanici bakacak" durumu.

- [ ] **Step 4: Commit**
```bash
git add docs/CONTENT.md
git commit -m "CONTENT.md: yuzey maskesi kurallari (BLOK W3)"
```
