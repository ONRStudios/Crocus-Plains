/**
 * shared/surface.js
 * ---------------------------------------------------------------------------
 * YUZEY MASKESI (BLOK W3) - sprite'in hangi pikseli hangi yuz?
 *
 * Hafif egik bakista bir sprite tek bir "tabela" degil: agacin tepesi yatay
 * bir yuzey, kayanin sol kenari sola bakan bir yuz, evin penceresi kendi
 * isigi. W2 hepsini ayni seritle (ayaginin dibindeki zeminin isigi)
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
  let dolu = false;
  for (let i = 0; i < n; i++) {
    if (classes[i] !== cls) continue;
    const o = i * 4;
    if (rgba[o + 3] === 0) continue;
    out[o] = rgba[o]; out[o + 1] = rgba[o + 1]; out[o + 2] = rgba[o + 2]; out[o + 3] = rgba[o + 3];
    dolu = true;
  }
  return dolu ? out : null;
}

/**
 * Dikdortgen bolgede (bir tile) YUZ pikseli var mi: TOP olmayan ve opak.
 * Tileset maskesinde zemin tile'lari tamamen TOP boyanir; onlar hicbir
 * silueta girmez, zemin isigini cokgenden aynen alirlar.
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
 *   sol += w * max(0, -v.x)     sag += w * max(0, v.x)
 *   on  += w * (v.y >= 0 ? 1 : max(0, 1 + v.y))
 *
 * ON YUZ NEDEN DUZ LAMBERT DEGIL: sprite dik bir tabela gibi hesaplanirsa
 * (max(0, v.y)) YANDAN gelen isik on yuzu tamamen karartir - ARKADAN gelmis
 * gibi. Oysa ekranda gordugumuz sey duz bir levha degil, hacimli bir sey:
 * soldan aydinlanan kaya karanlik bir leke degil, aydinlik bir kayadir.
 * Kullanici bildirdi: "yanlar ve onde sprite onde kalmali, arkadan gelende
 * kapatabilir." Bu yuzden on yuz, isik ONDE ya da YANDAYKEN tam; sadece
 * isik arkaya gectikce soner (tam kuzeyde 0). Yonun okunmasi kenar
 * yuzlerinde (LEFT/RIGHT) kalir - zaten onlar bunun icin boyaniyor.
 *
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
    on += w * (vy >= 0 ? 1 : Math.max(0, 1 + vy));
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
  for (let i = 0; i < n; i++) {
    let v = Math.atan2(poly[i * 2 + 1] - cy, poly[i * 2] - cx);
    /* Ilk isin tam -pi'de atilir; kosesi yuvarlanip dy = +0 olunca atan2
     * +pi der ve dizi "sirasiz" olur. Cokgen [-pi, pi) araligindadir: +pi
     * diye bir kose olamaz, -pi'ye katla. */
    if (v >= Math.PI - 1e-9) v = -Math.PI;
    a[i] = v;
  }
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
