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

/* Tablo: ten (SKIN_TONES sirasiyla) ve sac (HAIR_STYLES adlariyla); sonraki adimlarda
 * giysi, tutulan, zirh, sirt ve boyun satirlari eklenir. */
export const KARAKTER_KATMANLARI = [
  ...SKIN_TONES.map(({ id }) => ({ dosya: id, tur: 'ten', ciz: () => tenCiz(TEN_PALETI[id]) })),
  { dosya: 'hair_short_brown', tur: 'sac', ciz: () => sacCiz('kisa', SAC_RENKLERI.kumral) },
  { dosya: 'hair_short_black', tur: 'sac', ciz: () => sacCiz('kisa', SAC_RENKLERI.siyah) },
  { dosya: 'hair_long_blonde', tur: 'sac', ciz: () => sacCiz('uzun', SAC_RENKLERI.sarisin) },
];
