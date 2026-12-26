/**
 * tools/dunya/canavar/yabandomuzu.js
 * ---------------------------------------------------------------------------
 * YABAN DOMUZU (mob_boar) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Evcil domuzdan (domuz.js, pembe, dissiz) uzaktan ayrilsin: koyu kahve, sirtta DIKILI kil
 * yelesi, yuksek omuz ve alcak sagri, kama gibi uzun kafa, yukari kivrik fildisi disler,
 * kehribar goz. Kurttan (kurt.js) ayiran: sicak renk, kambur govde, kisa bacak.
 * Cizim olcusu anahat dahil: yan 26x17, on/arka 18x17.
 * Kareler: 0 = 2 duruyor; 1 ve 3 adim, govde 1 px iner. Yan bakista 1'de yakin bacaklar disa
 * acilir ve basar, uzak cift karnin altinda kalkik; 3'te tersi. Asagi ve yukari bakista bir
 * bacak 1 px kisa (kalkik): 1'de ekranin solundaki, 3'te sagdaki.
 * Hucre boyu 18: duran kare 17 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* A isik, b ana kil, B golge, D uzak bacak ve agiz cizgisi, m koyu yele, M yele, k kulak,
 * s burun golgesi, S burun aynasi, o burun deligi, W dis, y goz (kehribar), e goz bebegi,
 * h toynak, t kuyruk (golge rengi; izgarada ayri okunsun). */
const palet = {
  A: '#b98a62', b: '#8a5f43', B: '#6b4633', D: '#4d3128',
  m: '#3b2822', M: '#604030', k: '#75503c',
  s: '#a8806a', S: '#c79a80', o: '#4a2c2a', W: '#fff6dc', y: '#f2b84b', e: INK,
  h: '#33231f', t: '#6b4633',
};

/* YAN (saga bakar; sol bunun aynasi): en yuksek yer omuz, kafa oradan burna dogru iner. */
const YAN_GOVDE = [
  '..........m..m.m........',
  '.......m.mmMmmMmm.......',
  '.....mmmMMmMMmMMmkA.....',
  '...AAAMMAMMAMMMMmkkA....',
  '..AAAbbbAbbMbbMbmkDbA...',
  '.tAbbbbbbbbbbbbbbmbbAA..',
  '.tbbbbbBbbbbbbbbbbyebbAs',
  't.bbbbBbbbbbBbbbbbbbbWsS',
  't.BbbbbbbbbBbbbBbbbbWWSo',
  '..BBbbbbbbbbbBBBBbDDWbSS',
  '...BBBBBBBBBBBB.BBBBBB..',
];
const YAN_BOS = '........................';
const YAN_BACAK = '..DD.BB....DD.BB........';          // uzak arka, yakin arka, uzak on, yakin on
const YAN_DURAN = [...YAN_GOVDE, YAN_BACAK, YAN_BACAK, YAN_BACAK, '..hh.hh....hh.hh........'];
const YAN_ADIM_1 = [YAN_BOS, ...YAN_GOVDE, '..BB.DD....DD.BB........', '.BB...hh..hh...BB.......', '.hh............hh.......'];
const YAN_ADIM_3 = [YAN_BOS, ...YAN_GOVDE, '..DD.BB....BB.DD........', '.DD...hh..hh...DD.......', '.hh............hh.......'];

/* ASAGI (yuz bize): tepede yele, iki yanda dik kulak, iri burun aynasinin iki yaninda disler. */
const ON_GOVDE = [
  '.....m.mm.m.....',
  '..k.mmMmmMmm.k..',
  '..kkmMMMMMMmkk..',
  '..kkMMbAAbMMkk..',
  '.AAbbbbAAbbbbBB.',
  'AAbeybbbbbbyebBB',
  'AbbbbbbbbbbbbbBB',
  'bbbbsSSSSSSsbbBB',
  'bbWbSoSSSSoSbWBB',
  'bBWWSoSSSSoSWWBB',
  'BBBWsSSSSSSsWBBB',
  '..BBBBBBBBBBBB..',
];
/* YUKARI (sirt bize): yele sagriya dogru sivrilir, altinda ince kuyruk ve puskulu. */
const ARKA_GOVDE = [
  '.....m.mm.m.....',
  '..k.mmMmmMmm.k..',
  '..kkmmMMMMmmkk..',
  '...AmMMmMMMmB...',
  '.AAAbmMMmMmbbBB.',
  'AAbbbbmMMmbbbbBB',
  'AbbBbbbmMbbBbbBB',
  'bbbbbbbbAbbbbbBB',
  'bBbbBbbbbAbbbBBB',
  'bbbbbbbbbAbBbbBB',
  'BBbbbbbbmmbbbBBB',
  '..BBBBBBmBBBBB..',
];
const ON_BOS = '................';
const ON_BACAK = '...BB......BB...';
/** Asagi/yukari bakisin dort karesi: duran, adim (sol bacak kalkik), duran, adim (sag kalkik). */
const onArkaKareleri = (govde) => [
  [...govde, ON_BACAK, ON_BACAK, '...hh......hh...'],
  [ON_BOS, ...govde, '...hh......BB...', '...........hh...'],
  [...govde, ON_BACAK, ON_BACAK, '...hh......hh...'],
  [ON_BOS, ...govde, '...BB......hh...', '...hh...........'],
];

export const yabanDomuzu = {
  ad: 'boar',
  hucre: { en: 28, boy: 18 },
  palet,
  belge: [
    'yaban domuzu: koyu kahve, sirtta dikili kil yelesi, yuksek omuz, kama kafa, yukari',
    '  kivrik fildisi disler, kehribar goz; evcil domuzdan (pembe, dissiz) iri',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, govde 1 px iner;',
    '  yan bakista bir bacak cifti disa acilir, oteki karnin altinda kalkik (1 ve 3 ters),',
    '  asagi/yukari bakista bir bacak 1 px kisa (1 solda, 3 sagda)',
    'les: yan yatmis, bacaklar disarida, goz kapali, dis gorunur',
  ],
  gorunus: {
    asagi: onArkaKareleri(ON_GOVDE),
    yan: [YAN_DURAN, YAN_ADIM_1, YAN_DURAN, YAN_ADIM_3],
    yukari: onArkaKareleri(ARKA_GOVDE),
  },
  // LES: yan yatmis, kafa yerde, bacaklar ayni yana serilmis, goz kapali cizgi (ee)
  olu: [
    '......m.m..m.m..........',
    '....mmmMmmMmmMmm........',
    '..AAAMMAMMMAMMMMmm......',
    '.AbbbbbbbbbbbbbMMmkkA...',
    'tAbbbbbbbbbbbbbbbmkDbAA.',
    'tbbbbbbbbbbbbbbbbbbeebAs',
    '.BbbbbbbbbbbbBbbbbbbbWsS',
    '.BBBBBBBBBBBBBBBBBbbWWSo',
    '..BB.DD...BB.DD.BBBBDWSS',
    '.BB.DD...BB.DD..........',
    '.hh.hh...hh.hh..........',
  ],
  golge: { en: 20, boy: 5 },
};
