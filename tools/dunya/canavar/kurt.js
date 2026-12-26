/**
 * tools/dunya/canavar/kurt.js
 * ---------------------------------------------------------------------------
 * KURT (mob_wolf) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Yaban domuzundan (yabandomuzu.js) uzaktan ayrilsin: SOGUK gri, ince uzun govde (derin
 * gogus, cekik karin), uzun bacak, dik sivri kulak, acik renk uzun burun ve gogus yelesi,
 * kehribar goz. Kuyruk ASAGIDA (kopek gibi havada degil), govdeden bir piksel ayrik.
 * Cizim olcusu anahat dahil: yan 26x17, on/arka 14x17.
 * Kareler: 0 = 2 duruyor; 1 ve 3 adim, govde 1 px iner. Yan bakista 1'de yakin bacaklar
 * acilir ve basar, uzak cift karnin altinda kalkik; 3'te tersi. Asagi ve yukari bakista bir
 * bacak 1 px kisa (kalkik): 1'de ekranin solundaki, 3'te sagdaki.
 * Hucre boyu 18: duran kare 17 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* A post isigi, g ana gri, G sirt ve golge, D uzak bacak ve kuyruk ucu, k kulak, W burun,
 * gogus ve pati, w onun golgesi, n burun ucu, y goz (kehribar), e goz bebegi. */
const palet = {
  A: '#c3c9d6', g: '#8d95a8', G: '#666d83', D: '#474c62', k: '#3c4054',
  W: '#e9e6de', w: '#c4bdb6', n: INK, y: '#ffc94a', e: INK,
};

/* YAN (saga bakar; sol bunun aynasi): kafa sirttan az yukarida ve ileride, bel cukur. */
const YAN_GOVDE = [
  '...............k..k.....',
  '...............gk.gk....',
  '..............AAgggg....',
  '.............AAggyegg...',
  '....AAAA...AAAggggggWWWn',
  '..GAGGGGAAAAGAAgggGWWWW.',
  '.GGgGGGGGGGggAAgwWWWw...',
  'GGGgggggggggggAAWWWw....',
  'GG.GggggggggggAAWWw.....',
  'GG.GGggGGggggggAWw......',
];
const YAN_BOS = '........................';
const YAN_BACAK = '...DD.gg....DD.gg.......';          // uzak arka, yakin arka, uzak on, yakin on
const YAN_DURAN = [
  ...YAN_GOVDE,
  'DG.GG.gg...GGGgg........',
  'DD.DD.gg....DD.gg.......',
  YAN_BACAK,
  YAN_BACAK,
  '...DD.WW....DD.WW.......',
];
const YAN_ADIM_1 = [
  YAN_BOS, ...YAN_GOVDE,
  'DG.gg.GG...GGGgg........',
  'DD.gg..DD...DD..gg......',
  '..gg....DD.DD....gg.....',
  '..WW.............WW.....',
];
const YAN_ADIM_3 = [
  YAN_BOS, ...YAN_GOVDE,
  'DG.GG.gg...GGGgg........',
  'DD.DD..gg...gg..DD......',
  '..DD....gg.gg....DD.....',
  '..DD.............DD.....',
];

/* ASAGI (yuz bize): iki sivri kulak, capraz kehribar gozler, acik burun ve gogus yelesi. */
const ON_GOVDE = [
  '.k........k.',
  '.kk......kk.',
  '.ggkAAAAkgg.',
  '.gggAggGggg.',
  'AgyegggGeygG',
  'AggWggggWgGG',
  'AAWWWggWWWAG',
  '.AAWWnnWWAG.',
  '.gAAWWWWAAG.',
  '.ggAAWWAAGG.',
  '..ggAAAAGG..',
  '..gg.GG.gg..',
];
/* YUKARI (sirt bize): ense yelesi, dar bel, genis but; kuyruk iki bacagin arasinda sarkar. */
const ARKA_GOVDE = [
  '..k......k..',
  '..kk....kk..',
  '..GgAAAAgG..',
  '..ggggggGG..',
  '.AAgggggGAG.',
  '.AAAgGGgAAG.',
  '..gAGGGGAG..',
  '..gGGGGGGG..',
  '.AggGGGGGGG.',
  '.gggGAgGGGG.',
  '.gggGAgGGGG.',
  '.gg.GggG.GG.',
];
const ON_BOS = '............';
/** Asagi bakisin dort karesi: duran, adim (sol bacak kalkik), duran, adim (sag kalkik). */
const onKareleri = (govde) => [
  [...govde, '..gg....gg..', '..gg....gg..', '..WW....WW..'],
  [ON_BOS, ...govde, '..WW....gg..', '........WW..'],
  [...govde, '..gg....gg..', '..gg....gg..', '..WW....WW..'],
  [ON_BOS, ...govde, '..gg....WW..', '..WW........'],
];
/** Yukari bakis ayni siradadir; kuyruk ucu (DD) bacaklarin arasinda. */
const arkaKareleri = (govde) => [
  [...govde, '.gg..DD..GG.', '.gg..DD..GG.', '.WW......WW.'],
  [ON_BOS, ...govde, '.WW..DD..GG.', '.....DD..WW.'],
  [...govde, '.gg..DD..GG.', '.gg..DD..GG.', '.WW......WW.'],
  [ON_BOS, ...govde, '.gg..DD..WW.', '.WW..DD.....'],
];

export const kurt = {
  ad: 'wolf',
  hucre: { en: 28, boy: 18 },
  palet,
  belge: [
    'kurt: soguk gri, ince uzun govde, uzun bacak, dik kulak, acik burun ve gogus yelesi,',
    '  kehribar goz; kuyruk asagida',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, govde 1 px iner;',
    '  yan bakista bir bacak cifti disa acilir, oteki karnin altinda kalkik (1 ve 3 ters),',
    '  asagi/yukari bakista bir bacak 1 px kisa (1 solda, 3 sagda)',
    'les: yan yatmis, bacaklar disarida, goz kapali',
  ],
  gorunus: {
    asagi: onKareleri(ON_GOVDE),
    yan: [YAN_DURAN, YAN_ADIM_1, YAN_DURAN, YAN_ADIM_3],
    yukari: arkaKareleri(ARKA_GOVDE),
  },
  // LES: yan yatmis, kafa yerde, bacaklar ayni yana serilmis, goz kapali cizgi (ee)
  olu: [
    '......AAAAAA............',
    '...AAAGGGGGGAAAA........',
    '..AGGGGGggggggAAAkk.....',
    '.GgggggggggggggAAgkgg...',
    'GGgggwWWwggggwWWAgggggg.',
    'GG.gggWWggggggWWWgeegWWn',
    'DG..DD.gg..DD.gg.WWWWWW.',
    'DD.DD.gg..DD.gg.........',
    '...DD.WW..DD.WW.........',
  ],
  golge: { en: 20, boy: 4 },
};
