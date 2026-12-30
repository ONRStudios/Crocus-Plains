/**
 * tools/dunya/canavar/adlar.js
 * ---------------------------------------------------------------------------
 * YENI TARZ CANAVARLARIN ADLARI VE DOSYALARI - yalniz veri, hicbir sey import etmez.
 *
 * tools/dunya/sahiplik.js bu modulu okur (cizim modullerini degil): yarim kalmis bir canavar
 * cizimi dogrulama hatasi verse de yer tutucu uretec (gen:assets) dusmez.
 *
 *   CANAVAR_ADLARI        oyunun butun canavarlari; data/mobs.json'daki dosya adlari
 *                         (mob_<ad> -> mobs/<ad>.png). Tablo (canavarSeti.js) bu sirada.
 *   canavarDosyalari(ad)  assets/sprites/ altina gore: sayfa, les, golge
 * ---------------------------------------------------------------------------
 */
export const CANAVAR_ADLARI = [
  'pig', 'sheep', 'slime', 'crow', 'boar', 'spitter', 'nightshade', 'wolf', 'skeleton',
  'bat', 'spider', 'bear',                              // magara
];

export const canavarDosyalari = (ad) => [`mobs/${ad}.png`, `mobs/${ad}_dead.png`, `mobs/${ad}_golge.png`];
