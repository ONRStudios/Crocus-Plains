/**
 * CANLI DUNYA CIZIMLERI - assets/sprites/canli/<ad>.png tablosu.
 * w x h bir karenin olcusu, kareler yatay serit; (ox, oy) cizim capasi: bir
 * Parca'nin (x, y) noktasi karenin sol ustunden (ox, oy) uzaktadir.
 * isik: true olanlar 'lighter' ile karanlik katmanina eklenen yumusak isiklardir.
 * Cizimler tools/dunya/canli.js icinde; tablo ile serit olculeri test edilir.
 */
export const CANLI_CIZIM = {
  dalga_sig:    { w: 10, h: 2, kare: 5, ox: 5, oy: 1 },
  dalga_derin:  { w: 10, h: 2, kare: 5, ox: 5, oy: 1 },
  isilti:       { w: 5, h: 5, kare: 4, ox: 2, oy: 2 },
  akinti:       { w: 3, h: 7, kare: 4, ox: 1, oy: 3 },
  balik:        { w: 11, h: 5, kare: 2, ox: 5, oy: 2 },
  ordek:        { w: 16, h: 12, kare: 2, ox: 8, oy: 12 },
  yavru:        { w: 9, h: 8, kare: 2, ox: 4, oy: 8 },
  kurbaga:      { w: 9, h: 7, kare: 3, ox: 4, oy: 6 },   // 0 otur, 1 sis, 2 zipla
  serce:        { w: 9, h: 8, kare: 4, ox: 4, oy: 8 },   // 0 dur, 1 gaga, 2-3 ucus
  kus_golge:    { w: 7, h: 3, kare: 1, ox: 3, oy: 2 },
  kelebek_t:    { w: 7, h: 5, kare: 2, ox: 3, oy: 2 },
  kelebek_m:    { w: 7, h: 5, kare: 2, ox: 3, oy: 2 },
  kelebek_b:    { w: 7, h: 5, kare: 2, ox: 3, oy: 2 },
  yusufcuk:     { w: 11, h: 5, kare: 2, ox: 5, oy: 2 },
  ari:          { w: 5, h: 5, kare: 2, ox: 2, oy: 2 },
  ugur:         { w: 5, h: 4, kare: 2, ox: 2, oy: 4 },   // 0 yurur, 1 kanat acik
  cekirge:      { w: 7, h: 5, kare: 2, ox: 3, oy: 5 },   // 0 oturur, 1 ziplar
  yaprak_t:     { w: 5, h: 5, kare: 4, ox: 2, oy: 2 },
  yaprak_y:     { w: 5, h: 5, kare: 4, ox: 2, oy: 2 },
  yaprak_h:     { w: 5, h: 5, kare: 4, ox: 2, oy: 2 },
  tac:          { w: 5, h: 5, kare: 4, ox: 2, oy: 2 },
  tohum:        { w: 5, h: 5, kare: 2, ox: 2, oy: 2 },
  duman:        { w: 9, h: 9, kare: 3, ox: 4, oy: 4 },
  bulut:        { w: 140, h: 64, kare: 1, ox: 0, oy: 0 },
  toz:          { w: 11, h: 8, kare: 3, ox: 5, oy: 7 },
  ayak_izi:     { w: 4, h: 4, kare: 2, ox: 2, oy: 3 },   // 0 dikey, 1 yatay yurume
  ot_parca:     { w: 3, h: 3, kare: 2, ox: 1, oy: 1 },
  ates:         { w: 5, h: 5, kare: 2, ox: 2, oy: 2 },
  ates_isik:    { w: 13, h: 13, kare: 1, ox: 6, oy: 6, isik: true },
  pencere_isik: { w: 28, h: 20, kare: 1, ox: 14, oy: 10, isik: true },
  fener_isik:   { w: 48, h: 40, kare: 1, ox: 24, oy: 20, isik: true },
  zemin_isik:   { w: 44, h: 16, kare: 1, ox: 22, oy: 8, isik: true },
  kor_isik:     { w: 48, h: 40, kare: 1, ox: 24, oy: 20, isik: true },  // kamp atesi halesi
  cigdem_isik:  { w: 48, h: 40, kare: 1, ox: 24, oy: 20, isik: true },  // cicek isigi halesi
  yarasa:       { w: 14, h: 9, kare: 2, ox: 7, oy: 4 },                 // 0 kanat yukari, 1 asagi
  // Hava (client/js/canli/yagis.js): damla yere yakin ucundan, simsek vurdugu noktadan tutulur
  yagmur_damla: { w: 3, h: 9, kare: 1, ox: 0, oy: 9 },
  firtina_damla: { w: 6, h: 12, kare: 1, ox: 0, oy: 12 },
  sicrama:      { w: 7, h: 4, kare: 3, ox: 3, oy: 3 },
  sis_tul:      { w: 96, h: 24, kare: 2, ox: 48, oy: 12 },
  simsek:       { w: 24, h: 48, kare: 3, ox: 12, oy: 48 },  // kol parcasi: ust uste dizilir
  simsek_vurus: { w: 28, h: 14, kare: 1, ox: 14, oy: 10 },
};

export const canliDosya = (ad) => `canli/${ad}.png`;
export const canliUrlleri = () => Object.keys(CANLI_CIZIM).map(canliDosya);
