/**
 * shared/surface.js
 * ---------------------------------------------------------------------------
 * YUZEY MASKESI (BLOK W3) - sprite'in hangi pikseli hangi yuz?
 *
 * Kodun tahmin etmesi yerine SANATCI SOYLER: `X.png` sprite'inin yanina ayni
 * boyutta `X.yuzey.png` koyar, dort-bes duz renkle boyar. Maske yoksa her
 * sey FRONT. Renk toleransi YOK - tam deger:
 *
 *   saydam / baska renk  FRONT  on yuz (varsayilan)
 *   255,0,0   kirmizi    TOP    ust / yatay. Tamami TOP olan tile ZEMINDIR: yuz almaz
 *   0,255,0   yesil      LEFT   sol yuz
 *   0,0,255   mavi       RIGHT  sag yuz
 *   255,255,255 beyaz    EMIT   kendi isigi: gece hep aydinlik (pencere, alev)
 *
 * Gece isigi bunlardan yalniz EMIT'i ve tileset'te TOP'u ayirt eder. FRONT, TOP,
 * LEFT, RIGHT sprite'ta AYNI isigi alir (ayaginin onundeki zemin): yone ve
 * yukseklige gore karartma 2026-12-15'te kalkti. Maskelerdeki renkler duruyor.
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
