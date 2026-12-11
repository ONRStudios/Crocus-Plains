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

/* Bu tablo sonraki adimlarda dolar (ten, sac, giysi, tutulan, zirh, sirt, boyun). */
export const KARAKTER_KATMANLARI = [];
