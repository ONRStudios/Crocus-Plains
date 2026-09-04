/**
 * shared/armor.js
 * ---------------------------------------------------------------------------
 * ZIRH SINIFI - ne giydigin, savunmanin NE VERDIGINI belirler.
 *
 * Eskiden tek bir "savunma" ugrasi vardi ve ne giydiginden bagimsiz ayni
 * seyi veriyordu; ustelik ona XP veren hicbir sey yoktu. Simdi uc ugras,
 * uc oyun tarzi:
 *
 *   hafif : hizini ve takatini korursun    (kumas, deri)
 *   orta  : darbe savusturma sansi          (takviyeli deri, kalkan)
 *   agir  : gelen hasar kirilir, agirsin    (demir, plaka)
 *
 * Ucu de AYNI yoldan kazanilir: DAYAK YIYEREK. Hafif zirh daha cok hasar
 * yer, yani daha hizli ogretir; agir korur ama daha yavas ogretir. Denge
 * kendiliginden kuruluyor.
 *
 * SINIF, GIYDIGIN TAKIMIN COGUNLUGUDUR. Karisik giyeni cezalandirmak
 * yerine "neye yakinsan osun" diyoruz; esitlikte HAFIF sayilir cunku
 * oyuncunun lehinedir (hafifin bonusu en kucugu).
 * ---------------------------------------------------------------------------
 */

/** Sinif -> o sinifin ugrasi. */
export const ARMOR_SKILL = {
  light: 'light_armor',
  medium: 'medium_armor',
  heavy: 'heavy_armor',
};

/** Hafiften agira. Esitlik bozulurken bu sira kullanilir. */
export const ARMOR_ORDER = ['light', 'medium', 'heavy'];

/**
 * Giyilen takimin SINIFI.
 *
 * @param {object[]} equippedDefs  kusanili esyalarin TANIMLARI
 * @returns {'light'|'medium'|'heavy'|null}  hic zirh yoksa null
 */
export function wornArmorClass(equippedDefs = []) {
  const say = { light: 0, medium: 0, heavy: 0 };
  let toplam = 0;
  for (const def of equippedDefs) {
    const k = def?.armorClass;
    if (!k || !(k in say)) continue;
    say[k]++; toplam++;
  }
  if (!toplam) return null;

  // Cogunluk kazanir; esitlikte HAFIF (oyuncunun lehine, bonusu en kucuk)
  let en = null;
  for (const k of ARMOR_ORDER) if (en === null || say[k] > say[en]) en = k;
  return say[en] > 0 ? en : null;
}

/** Giyilen sinifin ugrasi - XP oraya gider. */
export function wornArmorSkill(equippedDefs = []) {
  const k = wornArmorClass(equippedDefs);
  return k ? ARMOR_SKILL[k] : null;
}
