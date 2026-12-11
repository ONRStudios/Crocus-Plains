/**
 * tools/dunya/karakter/katman.js
 * ---------------------------------------------------------------------------
 * KARAKTER KATMANI CIZIM YARDIMCILARI.
 *
 * Her katman 4 sutun (kare) x 4 satir (yon) hucreli bir sayfadir; hucre HUCRE x HUCRE.
 * katmanCiz her hucre icin cizim fonksiyonunu o hucrenin figuruyle cagirir; cizimler
 * figurun bolgelerini boyar (bolgeBoya) ya da arkada kalani siler (arkadaKirp).
 *
 *   katmanCiz(cizHucre)                 -> Tuval(128, 128)
 *     cizHucre(t, ox, oy, yon, kare, fig)  (ox, oy hucrenin sayfadaki kosesi)
 *   bolgeBoya(t, ox, oy, fig, harita)   haritadaki ({harf: renk}) bolgeleri boyar
 *   arkadaKirp(t, ox, oy, fig, koru)    siluetin ustundeki boyamayi siler; koru'daki
 *                                       hucre uzayi [x, y] pikseller (kayis) kalir
 *   karakterGolgesi()                   -> Tuval(16, 4), ayagin altina (x-8, y-4) cizilir
 * ---------------------------------------------------------------------------
 */
import { Tuval } from '../firca.js';
import { HUCRE, YONLER, hucreFiguru } from './iskelet.js';

export const KARE_SAYISI = 4;   // sutunlar: 0 duruyor, 1 adim A, 2 duruyor, 3 adim B
export const SAYFA_EN = HUCRE * KARE_SAYISI, SAYFA_BOY = HUCRE * YONLER.length;

/** Butun sayfayi hucre hucre cizer. */
export function katmanCiz(cizHucre) {
  const t = new Tuval(SAYFA_EN, SAYFA_BOY);
  YONLER.forEach((yon, satir) => {
    for (let kare = 0; kare < KARE_SAYISI; kare++) cizHucre(t, kare * HUCRE, satir * HUCRE, yon, kare, hucreFiguru(yon, kare));
  });
  return t;
}

/** Figurun haritada rengi olan bolgelerini boyar (renk: '#rrggbb' ya da [r,g,b,a]). */
export function bolgeBoya(t, ox, oy, fig, harita) {
  fig.satirlar.forEach((s, gy) => [...s].forEach((h, gx) => {
    if (h !== '.' && harita[h]) t.koy(ox + fig.x0 + gx, oy + fig.y0 + gy, harita[h]);
  }));
}

/** Figurun siluetine dusen boyamayi siler (govdenin arkasinda kalan esya); koru'dakiler kalir. */
export function arkadaKirp(t, ox, oy, fig, koru = []) {
  const korunan = new Set(koru.map(([x, y]) => y * HUCRE + x));
  fig.satirlar.forEach((s, gy) => [...s].forEach((h, gx) => {
    const x = fig.x0 + gx, y = fig.y0 + gy;
    if (h !== '.' && !korunan.has(y * HUCRE + x)) t.sil(ox + x, oy + y);
  }));
}

/* KARAKTER GOLGESI (K4) - taslak formulu: merkez (8, 2.5), rx 6.5, ry 1.9;
 * r <= 0.5 dolu, r <= 1 dama. */
export const GOLGE_EN = 16, GOLGE_BOY = 4;
const GOLGE_RENK = [22, 32, 24, 90];
export function karakterGolgesi() {
  const t = new Tuval(GOLGE_EN, GOLGE_BOY);
  for (let y = 0; y < GOLGE_BOY; y++) for (let x = 0; x < GOLGE_EN; x++) {
    const dx = (x + 0.5 - 8) / 6.5, dy = (y + 0.5 - 2.5) / 1.9, r = dx * dx + dy * dy;
    if (r <= 0.5 || (r <= 1 && (x + y) % 2 === 0)) t.koy(x, y, GOLGE_RENK);
  }
  return t;
}
