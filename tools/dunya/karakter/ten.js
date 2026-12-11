/**
 * tools/dunya/karakter/ten.js
 * ---------------------------------------------------------------------------
 * TEN KATMANI - ciplak figur (K3, kullanici karari 2026-12-11).
 *
 * Butun bolgeler deri: ana renk d, golge D (iskeletin D pikselleri ve govde golgesi
 * T), yanak y, goz ve anahat INK, agiz D (taslaktaki gibi). Sac yeri (s) de deri
 * boyanir; sac katmani ustune biner. Ic giysi, atlet, sort YOK; ayrinti cizilmez -
 * giysiler bu figurun ustune bolge boyar.
 *
 *   tenCiz({ d, D, y })  -> Tuval(128, 128)
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { katmanCiz, bolgeBoya } from './katman.js';

/** Bolge -> ton anahtari (d ana, D golge, y yanak, k anahat). */
const TEN_HARITASI = {
  k: 'k', g: 'k',                      // anahat ve goz
  d: 'd', s: 'd', y: 'y',              // yuz, sac yeri, yanak
  D: 'D', m: 'D',                      // yuz golgesi, agiz
  t: 'd', T: 'D', o: 'd', e: 'd',      // govde, govde golgesi, kol, el
  w: 'd', p: 'd', a: 'D',              // bel, bacak, ayak (yere yakin, golgede)
};

export function tenCiz(ton) {
  const renk = { k: INK, ...ton };
  const harita = Object.fromEntries(Object.entries(TEN_HARITASI).map(([h, a]) => [h, renk[a]]));
  return katmanCiz((t, ox, oy, yon, kare, fig) => bolgeBoya(t, ox, oy, fig, harita));
}
