/**
 * tools/dunya/bolgeDuzen.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin iki karo setinin DUZENI (tek kaynak). Uretici
 * (tools/gen-bolge-zemin.js), cizimler (bolgeZemin.js, yukselti.js) ve
 * testler ayni sayilari buradan alir.
 *
 * bolge_zemin (256 x 240; 16 x 16 karo): her set 3 satir (satir = cesit),
 * setler sirayla. yukselti_zemin (256 x 432; 16 x 48 uzun karo, sinir_zemin
 * gibi): her palet 3 satir.
 *
 * Sutun = KOSE BITI (SolUst=1 SagUst=2 SolAlt=4 SagAlt=8); sutun 0 bos.
 * bolge_zemin'de sutun 15 tam dolu. Yukseltide dolu kose = YUKSEK taraf;
 * 0 ve 15 (duz yer) bos.
 * ---------------------------------------------------------------------------
 */

export const BOLGE = {
  sutun: 16,
  cesit: 3,
  setler: ['orman_taban', 'bozkir', 'kayalik', 'toprak_yol', 'tas_yol'],
};

export const YUKSELTI = {
  sutun: 16,
  cesit: 3,
  karoW: 16,
  karoH: 48,
  paletler: ['cim', 'kuru', 'kaya'],
};

/** Zemin karosunun yerel id'si. set: BOLGE.setler; bit 0..15; cesit 0..2. */
export const bolgeId = (set, bit, cesit) => (BOLGE.setler.indexOf(set) * BOLGE.cesit + cesit) * BOLGE.sutun + bit;

/** Yukselti karosunun yerel id'si. palet: YUKSELTI.paletler; bit 0..15; cesit 0..2. */
export const yukseltiId = (palet, bit, cesit) => (YUKSELTI.paletler.indexOf(palet) * YUKSELTI.cesit + cesit) * YUKSELTI.sutun + bit;

/** Yerel id -> { palet, bit, cesit }; yukselti setinin disindaysa null. */
export function yukseltiCoz(local) {
  if (!Number.isInteger(local) || local < 0 || local >= YUKSELTI.paletler.length * YUKSELTI.cesit * YUKSELTI.sutun) return null;
  const satir = Math.floor(local / YUKSELTI.sutun);
  return { palet: YUKSELTI.paletler[Math.floor(satir / YUKSELTI.cesit)], bit: local % YUKSELTI.sutun, cesit: satir % YUKSELTI.cesit };
}
