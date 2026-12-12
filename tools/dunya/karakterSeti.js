/**
 * tools/dunya/karakterSeti.js
 * ---------------------------------------------------------------------------
 * KARAKTER KATMANLARI TABLOSU - tools/gen-karakter.js bu tablodaki her satiri
 * assets/sprites/characters/<dosya>.png olarak yazar (128x128, 4 kare x 4 yon).
 * Cizimler tools/dunya/karakter/ altinda, hepsi ayni iskeletten (iskelet.js).
 *
 *   KARAKTER_KATMANLARI  [{ dosya, tur, ciz: () => Tuval }]
 *                        tur: ten | sac | giysi | tutulan | zirh | sirt | boyun
 *   TEN_PALETI           { <ten kimligi>: { d: deri, D: deri golge, y: yanak } }
 *
 * Tabloya satir eklemek dosyayi kendiliginden sahiplenir: yer tutucu uretec
 * (tools/gen-placeholder-assets.js) onu --force ile de ezmez (tools/dunya/sahiplik.js).
 * ---------------------------------------------------------------------------
 */
import { SKIN_TONES } from '../../shared/paperdoll.js';
import { hex } from './firca.js';
import { tenCiz } from './karakter/ten.js';
import { sacCiz } from './karakter/sac.js';
import { gomlekCiz, pantolonCiz, cizmeCiz } from './karakter/giysi.js';
import { TUTULANLAR, tutulanCiz } from './karakter/tutulan.js';
import { yelekCiz, goguslukCiz, eldivenCiz, zirhliEldivenCiz, dizlikCiz, metalCizmeCiz } from './karakter/zirh.js';
import { baslikCiz } from './karakter/baslik.js';
import { SIRT_ESYALARI, sirtKatmani } from './karakter/sirt.js';
import { muskaCiz } from './karakter/boyun.js';

export const KATMAN_TURLERI = ['ten', 'sac', 'giysi', 'tutulan', 'zirh', 'sirt', 'boyun'];

/* TEN PALETI - deri ve golgesi bugunku tonlarla ayni (eski yer tutucu SKIN_COLORS);
 * yanak deri ile #ee9a96'nin %35 karisimi. Ton listesi tek yerde: shared/paperdoll.js. */
const TEN_TONLARI = {
  base_porcelain: ['#f6dabe', '#d6b698'],
  base_light:     ['#e8ba8a', '#c49468'],
  base_fair:      ['#dcaa7e', '#b88860'],
  base_tan:       ['#c69464', '#a2744c'],
  base_olive:     ['#b0845c', '#8e6644'],
  base_bronze:    ['#9e704a', '#7c5436'],
  base_dark:      ['#8c6040', '#6c482e'],
  base_umber:     ['#704a32', '#563824'],
  base_ebony:     ['#563828', '#40281c'],
};
const YANAK = '#ee9a96', YANAK_PAYI = 0.35;
const karistir = (a, b, p) => `#${hex(a).slice(0, 3).map((v, i) => Math.round(v * (1 - p) + hex(b)[i] * p).toString(16).padStart(2, '0')).join('')}`;

export const TEN_PALETI = Object.fromEntries(SKIN_TONES.map(({ id }) => {
  const ton = TEN_TONLARI[id];
  if (!ton) throw new Error(`Ten tonu için renk tanımlı değil: ${id} (tools/dunya/karakterSeti.js -> TEN_TONLARI)`);
  return [id, { d: ton[0], D: ton[1], y: karistir(ton[0], YANAK, YANAK_PAYI) }];
}));
for (const id of Object.keys(TEN_TONLARI)) {
  if (!TEN_PALETI[id]) throw new Error(`TEN_TONLARI içinde SKIN_TONES'ta olmayan ton: ${id}`);
}

/* SAC PALETI - acik ton (A), ana ton (h), koyu ton (G). Kumral ve sarisin taslaktan
 * (KOYLU ve GEZGIN saclari); siyahin acik ve ana tonu anahattan (INK) acik kalir, sac okunsun. */
const SAC_RENKLERI = {
  kumral:  { A: '#9a6a3e', h: '#6b4530', G: '#4e3226' },
  siyah:   { A: '#4e4244', h: '#3a3030', G: '#261e1f' },
  sarisin: { A: '#f2d27a', h: '#d6a84a', G: '#a87c38' },
};

/* GIYSI PALETLERI - ana ton (A), golge tonu (B), 1 px ayrinti (C: yaka, kirisim). Renk
 * aileleri eski yer tutucu ile ayni (keten, kirmizi, mavi; yun, deri). Cizme taslagin cizme
 * rengi (A) ve burun parlakligi (B); ayrinti tonu yok. */
const GIYSI_RENKLERI = {
  keten:   { A: '#d6c6a0', B: '#b09d78', C: '#8c7a5a' },
  kirmizi: { A: '#c4553f', B: '#963b30', C: '#6e2a24' },
  mavi:    { A: '#5276bc', B: '#3b5796', C: '#2b3f70' },
  yun:     { A: '#625a68', B: '#4a4352', C: '#36303c' },
  deri:    { A: '#7a5234', B: '#5c3d26', C: '#42291a' },
  cizme:   { A: '#3e2c24', B: '#5c4232' },
};

/* METAL PALETLERI (K6, koyudan aciga): C koyu, B golge, A ana, P 1 px parlaklik.
 * Ayni kalibin uc kademesi yalniz bu paletle ayrilir (ayni alfa maskesi). */
const K6 = {
  copper: ['#4a2a1c', '#8a4b2c', '#c0703f', '#e8a46a'],
  iron:   ['#2b2d33', '#5a5e66', '#8a8f98', '#c2c6cc'],
  steel:  ['#26303a', '#4f6272', '#8aa2b4', '#dde8f0'],
};
const METAL = Object.fromEntries(Object.entries(K6).map(([kademe, [C, B, A, P]]) => [kademe, { C, B, A, P }]));
const kademeli = (ad, ciz) => Object.entries(METAL).map(([kademe, renk]) => ({ dosya: `${ad}_${kademe}`, tur: 'zirh', ciz: () => ciz(renk) }));

/* Tablo: ten (SKIN_TONES sirasiyla), sac (HAIR_STYLES adlariyla), giysi, elde tutulan,
 * zirh ve baslik, sonra yeni tutulanlar (held_, yan elde off_), sirt (back_) ve boyun
 * (neck_) - K7 adlari.
 * Elde tutulanlarin eli items.json yuvasiyla ayni: aletler, silahlar ve asalar ana elde
 * (mainhand), mesale, kalkan ve kova yan elde (offhand; mum da mesale PNG'sini kullanir).
 * Alet basi notr demir: ayni PNG bakir ve demir kademede. Deri yelek, kep ve eldiven deri
 * pantolonun paletinden, keten sapka keten gomlegin; metal parcalar K6 kademeleri. Sadak
 * (ok) yan el yuvasindadir ama sirtta cizilir (shared/paperdoll.js back_ kurali). */
export const KARAKTER_KATMANLARI = [
  ...SKIN_TONES.map(({ id }) => ({ dosya: id, tur: 'ten', ciz: () => tenCiz(TEN_PALETI[id]) })),
  { dosya: 'hair_short_brown', tur: 'sac', ciz: () => sacCiz('kisa', SAC_RENKLERI.kumral) },
  { dosya: 'hair_short_black', tur: 'sac', ciz: () => sacCiz('kisa', SAC_RENKLERI.siyah) },
  { dosya: 'hair_long_blonde', tur: 'sac', ciz: () => sacCiz('uzun', SAC_RENKLERI.sarisin) },
  { dosya: 'shirt_linen', tur: 'giysi', ciz: () => gomlekCiz(GIYSI_RENKLERI.keten) },
  { dosya: 'shirt_red', tur: 'giysi', ciz: () => gomlekCiz(GIYSI_RENKLERI.kirmizi) },
  { dosya: 'shirt_blue', tur: 'giysi', ciz: () => gomlekCiz(GIYSI_RENKLERI.mavi) },
  { dosya: 'pants_wool', tur: 'giysi', ciz: () => pantolonCiz(GIYSI_RENKLERI.yun) },
  { dosya: 'pants_leather', tur: 'giysi', ciz: () => pantolonCiz(GIYSI_RENKLERI.deri) },
  { dosya: 'boots_leather', tur: 'giysi', ciz: () => cizmeCiz(GIYSI_RENKLERI.cizme) },
  { dosya: 'held_axe', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.balta) },
  { dosya: 'held_pickaxe', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.kazma) },
  { dosya: 'held_hoe', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.capa) },
  { dosya: 'held_sword', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.kilic) },
  { dosya: 'held_torch', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.mesale) },
  { dosya: 'head_hat_linen', tur: 'zirh', ciz: () => baslikCiz('sapka', GIYSI_RENKLERI.keten) },
  { dosya: 'head_cap_leather', tur: 'zirh', ciz: () => baslikCiz('kep', GIYSI_RENKLERI.deri) },
  ...kademeli('head_helm', (renk) => baslikCiz('migfer', renk)),
  { dosya: 'chest_vest_leather', tur: 'zirh', ciz: () => yelekCiz(GIYSI_RENKLERI.deri) },
  ...kademeli('chest_cuirass', goguslukCiz),
  { dosya: 'hands_gloves_leather', tur: 'zirh', ciz: () => eldivenCiz(GIYSI_RENKLERI.deri) },
  ...kademeli('hands_gauntlets', zirhliEldivenCiz),
  ...kademeli('legs_greaves', dizlikCiz),
  ...kademeli('feet_boots', metalCizmeCiz),
  { dosya: 'held_rod', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.olta) },
  { dosya: 'held_knife', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.bicak) },
  { dosya: 'held_hammer', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.cekic) },
  { dosya: 'held_bow', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.yay) },
  { dosya: 'held_staff_apprentice', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.cirakAsasi) },
  { dosya: 'held_staff_birch', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.husAsa) },
  { dosya: 'off_shield_wood', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.kalkanAhsap) },
  { dosya: 'off_shield_iron', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.kalkanDemir) },
  { dosya: 'off_bucket', tur: 'tutulan', ciz: () => tutulanCiz(TUTULANLAR.kova) },
  { dosya: 'back_quiver_wood', tur: 'sirt', ciz: () => sirtKatmani(SIRT_ESYALARI.sadakAhsap) },
  { dosya: 'back_quiver_iron', tur: 'sirt', ciz: () => sirtKatmani(SIRT_ESYALARI.sadakDemir) },
  { dosya: 'back_pouch_small', tur: 'sirt', ciz: () => sirtKatmani(SIRT_ESYALARI.kese) },
  { dosya: 'back_backpack_leather', tur: 'sirt', ciz: () => sirtKatmani(SIRT_ESYALARI.canta) },
  { dosya: 'neck_amulet_herb', tur: 'boyun', ciz: muskaCiz },
];
