/**
 * tools/dunya/zeminDuzen.js
 * ---------------------------------------------------------------------------
 * meadow_zemin karo setinin DUZENI: hangi karo hangi satirda, sutunda.
 * Uretici (tools/gen-meadow-zemin.js) ve testler ayni sayilari buradan alir;
 * sayilar iki yerde elle tekrarlanmaz.
 *
 * PNG duzeni (256 x 352, 16 sutun, 22 satir):
 *   satir 0       : tam dolu karolar. Sutun 0-3 cim cesitleri, 4-7 acik cim tam cesitleri.
 *   satir 1-3     : acik cim gecisi   (satir = cesit)
 *   satir 4-6     : yol
 *   satir 7-9     : kum
 *   satir 10-12   : su kare 0 (kiyi dalgasi)    satir 13-15: kare 1    satir 16-18: kare 2
 *   satir 19-21   : derin su
 *   Gecis satirlarinda sutun = KOSE BITI (SolUst=1 SagUst=2 SolAlt=4 SagAlt=8);
 *   sutun 0 bos, sutun 15 tam dolu.
 * ---------------------------------------------------------------------------
 */

export const ZEMIN = {
  sutun: 16,
  cesit: 3,
  satirSayisi: 22,
  satir: { dolu: 0, acik: 1, yol: 4, kum: 7, su: 10, derin: 19 },
  suKareSatir: [10, 13, 16],
  doluSutun: { cim: 0, acik: 4 },
};

/** Kiyi dalgasi: 6 adimlik dizi (kare indeksi). Cesit c, diziye 2c kayarak girer. */
export const SU_DIZI = [0, 0, 1, 2, 2, 1];
export const SU_KARE_MS = 340;
/** Cim tam karo cesitlerinin secilme olasiligi (Tiled probability). */
export const CIM_OLASILIK = [0.45, 0.25, 0.15, 0.15];

/** Gecis seti karosunun id'si. set: acik|yol|kum|su|derin; bit 1..15; kare yalniz su icin. */
export function zeminId(set, bit, cesit, kare = 0) {
  const satir = set === 'su' ? ZEMIN.suKareSatir[kare] : ZEMIN.satir[set];
  return (satir + cesit) * ZEMIN.sutun + bit;
}

/** Tam dolu karo (satir 0). set: 'cim' | 'acik'; cesit 0..3. */
export const doluId = (set, cesit) => ZEMIN.doluSutun[set] + cesit;

/** meadow_engel.tsj: yerel id = indeks. */
export const ENGEL_TURLERI = ['duvar', 'govde', 'su', 'alcak'];
/** ic_engel.tsj (ic mekanlar): yerel id = indeks. Ayri set: meadow_engel'e karo eklemek karo numaralarini kaydirirdi. */
export const IC_ENGEL_TURLERI = ['duvar', 'kaya_yuzu', 'su', 'alcak'];
