/**
 * tools/ikonlar/firca.js
 * ---------------------------------------------------------------------------
 * IKON IZGARASI CIZIM YARDIMCILARI - sadece URETIM ARACINDA kullanilir
 * (oyun bunlari gormez, PNG'yi gorur).
 *
 * Bir ikon iki yoldan yazilir:
 *   1) Duz harf izgarasi (16 satir x 16 harf) - tam piksel denetimi.
 *   2) Fircayla: bos izgara + dolgu sekilleri + konturla() - dis cizgi
 *      otomatik gelir, butun ikonlarda ayni kalinlikta.
 * Sonuc her iki yolda da ayni sey: 16 satirlik harf dizisi.
 * ---------------------------------------------------------------------------
 */
export const N = 16;

/** Bos izgara - varsayilan 16x16 ikon; yolculuk resimleri gibi buyukler icin w/h. */
export function bos(w = N, h = w) {
  return Array.from({ length: h }, () => Array(w).fill('.'));
}

/** Duz satirlari (x, y)'den itibaren basar; '.' alttakini silmez. */
export function bas(g, x, y, satirlar) {
  satirlar.forEach((s, j) => [...s].forEach((ch, i) => { if (ch !== '.') nokta(g, x + i, y + j, ch); }));
  return g;
}

export function nokta(g, x, y, c) {
  if (x >= 0 && y >= 0 && y < g.length && x < g[0].length) g[y][x] = c;
}

export function kutu(g, x, y, w, h, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) nokta(g, x + i, y + j, c);
}

/** Bresenham cizgisi. */
export function cizgi(g, x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    nokta(g, x0, y0, c);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}

/**
 * Golgeli yuvarlak: sol ust ISIK, orta, sag alt GOLGE (+ istege bagli parlama).
 * rx/ry ayri: yumurta, patates gibi oval seyler.
 */
export function top(g, cx, cy, rx, ry, [isik, orta, golge], parlama = null) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    const k = (x * x) / (rx * rx + 0.6) + (y * y) / (ry * ry + 0.6);
    if (k > 1) continue;
    const yon = x / rx + y / ry;                  // -2 sol ust .. +2 sag alt
    nokta(g, cx + x, cy + y, yon < -0.75 ? isik : yon > 0.7 ? golge : orta);
  }
  if (parlama) nokta(g, cx - Math.ceil(rx / 2), cy - Math.ceil(ry / 2), parlama);
  return g;
}

/** Bos (saydam) ve dolu komsulu her kareye dis cizgi; dolu = K disinda bir sey. */
export function konturla(g, c = 'K') {
  const H = g.length, W = g[0].length;
  const dolu = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y][x] !== '.' && g[y][x] !== c;
  const ekle = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== '.') continue;
    if (dolu(x - 1, y) || dolu(x + 1, y) || dolu(x, y - 1) || dolu(x, y + 1)) ekle.push([x, y]);
  }
  for (const [x, y] of ekle) g[y][x] = c;
  return g;
}

/** Harf degistir: sablondaki yer tutuculari malzemenin harfleriyle boyar. */
export function boya(satirlar, harita) {
  return satirlar.map((s) => [...s].map((ch) => harita[ch] ?? ch).join(''));
}

/** Yatay ayna (sola bakan -> saga bakan). */
export function ayna(satirlar) {
  return satirlar.map((s) => [...s].reverse().join(''));
}

export const bitir = (g) => g.map((r) => r.join(''));
