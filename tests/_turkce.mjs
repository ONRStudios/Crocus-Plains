/**
 * Turkce harf denetimi icin ortak yardimci (testler paylasir).
 * ui-gorsel.test.mjs import edilince testlerini calistirip cikar; bu yuzden
 * paylasilan kisim burada.
 */
export const ASCII_KALIPLAR = ['Canta', 'Ugras', 'Ugraslar', 'akce', 'Uretim', 'Insa', 'Dukkan', 'Kusan',
  'Kos', 'Tikla', 'Surukle', 'birak', 'adin', 'Sac', 'Yon', 'tuslari', 'Bosluk', 'yakinlastir', 'uzaklastir'];
export const kalipBul = (metinDizisi, kaliplar, bayrak = 'iu') => {
  const bulunan = new Set();
  for (const k of kaliplar) if (new RegExp(`(^|[^\\p{L}])${k}($|[^\\p{L}])`, bayrak).test(metinDizisi)) bulunan.add(k);
  return [...bulunan];
};
