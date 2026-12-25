/**
 * tools/dunya/yer/ortak.js - Yer cizimlerinin ortak boyacilari (tas, ahsap, kemik paletleri; kaya, kiris, otlar).
 * yer_nesne setinin cizimleri; tablo ../yerNesneSeti.js'te.
 */
import { Tuval, hash } from '../firca.js';
import * as N from '../nesne.js';
import { orgu } from '../tasOrgu.js';
export { Tuval, hash, N };
export const { INK, AHSAP, TAS, YOSUN, KESIK, GOVDE, golge, seritKur } = N;
/** v degerini [a, b] araligina kirpar. */
export const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
/** Yosunlu eski tas: yukseltinin boz tasi; BOZ kasabanin gri tasindan sicak. */
export const BOZ = ['#403a3c', '#625a58', '#847a72', '#a3988b', '#c0b5a4', '#dcd2c0'];
export const KERESTE = ['#33211a', '#553729', '#76503a', '#97694a', '#b78a60', '#d3ab7e'];
export const ESKI = ['#2e2a28', '#45403b', '#5f5850', '#7a7166', '#968b7c', '#b0a594'];      // agarmis tahta
export const KEMIK = ['#5c5140', '#93866a', '#bfb292', '#ddd3b6', '#f0e9d3', '#fffaf0'];
export const KARANLIK = ['#0f0c12', '#1a151e', '#272029'];
/** 0..1 deger -> palet rengi; dama gecisli. en: en koyu sira. */
export const ton = (P, v, x, y, { en = 1, boy = P.length - 1, dama = 0.09 } = {}) => P[sinirla(Math.round(en + v * (boy - en) + ((x + y) % 2 ? dama : -dama) * (boy - en)), en, boy)];
/** Dolu dikdortgen; renk sabit ya da (x, y) => renk. */
export const kutu = (b, x0, y0, x1, y1, renk) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = typeof renk === 'function' ? renk(x, y) : renk; if (c) b.koy(x, y, c); } };
/** Pikselin ortasi elipsin icinde mi. */
export const elipsIc = (x, y, cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
/** Dolu elips. */
export const elips = (b, cx, cy, rx, ry, renk) => kutu(
  b, Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(cx + rx), Math.ceil(cy + ry), (x, y) => (elipsIc(x, y, cx, cy, rx, ry) ? (typeof renk === 'function' ? renk(x, y) : renk) : null)
);
/** Bos tuvale ciz, konturla, t'ye bas. */
export function parca(t, ciz, kontur = INK) { const b = new Tuval(t.w, t.h); ciz(b); if (kontur) b.kontur(kontur); t.bas(b, 0, 0); return b; }
/** Kalin cizgi: P paletinden isikli ust/sol, koyu alt/sag. */
export function cubuk(b, x0, y0, x1, y1, kal, P, { damar = 0.12, tohum = 1 } = {}) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, r = kal / 2;
  const yon = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1;                          // normalin isiga bakan yani
  for (let y = Math.floor(Math.min(y0, y1) - r - 1); y <= Math.max(y0, y1) + r + 1; y++) for (let x = Math.floor(Math.min(x0, x1) - r - 1); x <= Math.max(x0, x1) + r + 1; x++) {
    const px = x + 0.5 - x0, py = y + 0.5 - y0, u = (px * dx + py * dy) / L, v = (px * nx + py * ny) * yon;
    if (u < -0.5 || u > L + 0.5 || Math.abs(v) > r) continue;
    let k = 0.5 + (v / r) * 0.42; if (hash(Math.floor(u / 3), Math.round(v), tohum) < damar) k -= 0.25;
    b.koy(x, y, ton(P, k, x, y, { dama: 0.03 }));
  }
}
/** Dikey direk (x..x+w-1, y0..y1): sol isikli. */
export const direk = (b, x, y0, y1, w, P = KERESTE) => kutu(b, x, y0, x + w - 1, y1, (a, y) => {
  const q = a - x;
  let i = q === 0 ? 5 : q === w - 1 ? 1 : q < w / 2 ? 4 : 3;
  if (hash(a, y >> 2, 5) < 0.13) i = Math.max(1, i - 1);
  return P[i];
});
/** Yatay kiris. */
export const kiris = (b, x0, x1, y, h, P = KERESTE) => kutu(b, x0, y, x1, y + h - 1, (x, a) => {
  const q = a - y;
  let i = q === 0 ? 5 : q === h - 1 ? 1 : q < h / 2 ? 4 : 3;
  if (hash(x >> 2, a, 6) < 0.13) i = Math.max(1, i - 1);
  return P[i];
});
/**
 * Kaya kutlesi: elipslerin birlesimi, Voronoi yuzlu (kirik tas). par: [[cx, cy, rx, ry], ...]
 * yuz: tas yuzunun ortalama boyu; duz: alt satir (altinda piksel yok).
 */
export function kaya(b, par, { P = TAS, yuz = 9, tohum = 1, duz = 1e9, yosun = 0.5, catlak = 0.16 } = {}) {
  const x0 = Math.floor(Math.min(...par.map((p) => p[0] - p[2]))), x1 = Math.ceil(Math.max(...par.map((p) => p[0] + p[2])));
  const y0 = Math.floor(Math.min(...par.map((p) => p[1] - p[3]))), y1 = Math.min(duz, Math.ceil(Math.max(...par.map((p) => p[1] + p[3]))));
  const w = x1 - x0 + 40, nokta = [];
  for (let j = 0; j * yuz < y1 - y0 + yuz * 2; j++) for (let i = 0; i * yuz < w; i++)
    nokta.push({ x: (i + 0.15 + hash(i, j, tohum) * 0.7 + (j % 2) * 0.4) * yuz, y: (j + 0.1 + hash(i, j, tohum + 1) * 0.8) * yuz * 0.8, r: hash(i, j, tohum + 2) * 1.6, k: hash(i, j, tohum + 3) });
  const O = orgu(nokta, { P: 4000, esnek: 0.95 }), ic = (x, y) => y <= duz && par.some((p) => elipsIc(x, y, ...p));
  const H = y1 - y0 + 1, G = x1 - x0 + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!ic(x, y)) continue;
    const { n, dx, dy, ara } = O(x - x0 + 10, y - y0 + 4);
    let v = 0.56 - ((x - x0) / G - 0.5) * 0.42 - ((y - y0) / H - 0.45) * 0.42 + (n.k - 0.5) * 0.26 - (dx + dy) / yuz * 0.2;
    if (ara < 0.9) v -= catlak * 1.9; else if (ara < 1.7 && dx + dy < 0) v += 0.14;
    if (!ic(x, y - 1)) v += 0.22; if (!ic(x, y + 2)) v -= 0.18;
    b.koy(x, y, ton(P, v, x, y, { dama: 0.05 }));
  }
  if (yosun) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (ic(x, y) && !ic(x, y - 1)) {
    if (hash(x >> 2, y >> 3, tohum + 7) > yosun) continue;
    const kal = 2 + Math.floor(hash(x, 3, tohum + 8) * 3);
    for (let j = 0; j < kal && ic(x, y + j); j++) b.koy(x, y + j, YOSUN[j === 0 ? (hash(x, y, 9) < 0.5 ? 3 : 2) : j === kal - 1 ? 0 : 1]);
  }
}
/** Karanlik ag(iz): kenari tas, ici derine kararir. */
export const agiz = (b, x0, x1, ust, alt, kemer = 1) => {
  const cx = (x0 + x1 + 1) / 2, r = (x1 - x0 + 1) / 2;
  kutu(b, x0, ust, x1, alt, (x, y) => {
    const h = kemer * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - cx) / r) ** 2)) * r;
    if (y < ust + r * kemer - h) return null;
    const d = (y - ust) / (alt - ust);
    return KARANLIK[d > 0.86 && hash(x, y, 3) < 0.6 ? 2 : d > 0.62 && (x + y) % 2 ? 2 : d > 0.35 ? 1 : 0];
  });
};
/** Kesme tas duvar pikseli: sira h, blok w; donen palet sirasi 1..5. */
export function tasSira(x, y, { h = 6, w = 11, tohum = 33 } = {}) {
  const r = Math.floor(y / h), j = ((y % h) + h) % h, u = x + r * 5 + Math.floor(hash(r, 1, tohum) * 4), blok = Math.floor(u / w), bj = ((u % w) + w) % w;
  if (j === h - 1 || bj === 0) return 1;
  if (j === 0 || bj === 1) return 4;
  if (j === h - 2) return 2;
  return hash(blok, r, tohum) < 0.28 ? 2 : 3;
}
/** Otlar: dipte tutam (cizimin ayagini yere baglar). */
export function tutam(t, x, y, n = 5, tohum = 1, R = ['#2c5a30', '#3f7a3c', '#5a9a48', '#84c460']) {
  for (let i = 0; i < n; i++) {
    const boy = 3 + Math.floor(hash(i, tohum, 4) * 5), yon = (i / Math.max(1, n - 1) - 0.5) * 3;
    for (let j = 0; j < boy; j++) t.koy(Math.round(x + (i - n / 2) * 1.5 + yon * (j / boy) ** 2), y - j, R[Math.min(3, Math.floor((j / boy) * 4))]);
  }
}
/** Sarmasik: y0'dan sarkan yaprak seridi. */
export function sarmasik(b, x, y0, boy, tohum = 1) {
  const R = ['#1f4a2a', '#2f6b35', '#4f8c3f', '#74b65a'];
  for (let j = 0; j < boy; j++) {
    const cx = x + Math.round(Math.sin(j * 0.55 + tohum) * 1.6);
    for (let q = -2; q <= 2; q++) {
      if (!b.dolu(cx + q, y0 + j) || hash(cx + q, y0 + j, tohum) < 0.34 + j / boy * 0.25) continue;
      b.koy(cx + q, y0 + j, R[q < 0 ? (hash(q, j, tohum) < 0.4 ? 3 : 2) : q > 1 ? 0 : 1]);
    }
  }
}
/** Parcayi (x, y, w, h) penceresine kirpar; tuval disina tasan kisim saydam kalir. */
export const kes = (t, x, y, w, h) => { const c = new Tuval(w, h); c.bas(t, 0, 0, { kaynak: [x, y, w, h] }); return c; };
/** Kenara degen kontur ve ot kesik gorunmesin: her karenin iki yanina 2 px, ustune ust px bos pay (ayak ortasi yerinde kalir). */
export function payla(t, { ust = 0, kare = 1 } = {}) {
  const w = t.w / kare, c = new Tuval((w + 4) * kare, t.h + ust);
  for (let k = 0; k < kare; k++) c.bas(t, k * (w + 4) + 2, ust, { kaynak: [k * w, 0, w, t.h] });
  return c;
}
