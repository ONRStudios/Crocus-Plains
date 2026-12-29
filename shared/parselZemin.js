/**
 * shared/parselZemin.js
 * ---------------------------------------------------------------------------
 * SAHIPLI ARAZININ ZEMINI: arazi alininca ici duz topraktir, cimi isteyen kare
 * kare doser (data/buildables.json, kind "floor").
 *
 * Zemin yapi DEGIL, arazinin bir parcasidir: parsel basina tek metin, satir satir
 * w*h harf (sunucuda plots.zemin, pakette parselin `z` alani). Harfi yapinin
 * `zemin` alani verir; '.' topraktir. null: hic dosenmemis, hepsi toprak.
 * ---------------------------------------------------------------------------
 */
export const TOPRAK = '.';
/** Tek mesajda en cok bu kadar kare dosenir. */
export const ZEMIN_KARE = 64;

/** Kayittan okunan metin bu parsele uyuyor mu? Uymuyorsa (parselin olcusu degismis) null. */
export const zeminGecerli = (z, w, h) => (typeof z === 'string' && z.length === w * h ? z : null);

/** (x, y) parselin sol ustune gore karo. Parsel disi: null. */
export function zeminOku(z, w, h, x, y) {
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  return z ? z[y * w + x] : TOPRAK;
}

/** Kareleri [[x, y], ...] bu harfle doser; parsel disindakiler atlanir. @returns yeni metin, hepsi topraksa null */
export function zeminYaz(z, w, h, kareler, harf) {
  const d = z ? [...z] : new Array(w * h).fill(TOPRAK);
  for (const [x, y] of kareler) if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = harf;
  return d.every((c) => c === TOPRAK) ? null : d.join('');
}

/** Iki kare arasindaki bosluksuz cizgi (iki uc dahil): hizli suruklenen fare kare atlamasin. */
export function cizgiKareleri([x0, y0], [x1, y1]) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), out = [];
  for (let i = 0; i <= n; i++) out.push([Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1))]);
  return out;
}
