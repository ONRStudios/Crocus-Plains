/**
 * tools/dunya/canavar/puskurten.js
 * ---------------------------------------------------------------------------
 * DIKEN PUSKURTEN (mob_spitter) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Kok salmis dikenli bitki: fici govde, cevresinde fildisi dikenler, tepede kizil cicek,
 * disli kizil agiz (dikeni oradan atar) ve capraz sari gozler - atmazken de tehlikeli gorunur.
 * Mavimsi yesil: cimden ve balciktan (sariya kacan yesil), bozkirin sarisindan ayrilsin.
 * Yan bakista agiz govdeden saga tasar (yon uzaktan okunur); yukari bakista yuz yok, sirt
 * dikenleri var. Cizim olcusu anahat dahil: 20x19 (sallanan karede 1 px yana).
 * Kareler: 0 = 2 duruyor; 1 ve 3'te govdenin ustu 1 px sola / saga egilir ve kokler surunur -
 * bacagi yok, yerinden az kipirdar.
 * Hucre boyu 20: duran kare 19 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* A isik, g ana govde, G golge, D koyu golge (dip), w diken ucu ve dis, t diken dibi,
 * R cicek isigi, r cicek ve dudak, o agiz ici, y goz, e goz bebegi, q kok, Q kok golgesi. */
const palet = {
  A: '#8fd0a0', g: '#4f9c7c', G: '#357560', D: '#26544b',
  w: '#fbeecb', t: '#c2a878', R: '#ef7f8e', r: '#c23f58', o: '#4a1428', y: '#ffd451', e: INK,
  q: '#8a6a48', Q: '#5f4634',
};

/* Her gorunus iki parca: UST (cicek, tepe, gozler) sallanir, ALT (agiz, karin) yerinde. */
const ON_UST = [
  '........R..R........',
  '...w...RrRRrR...w...',
  '...tw...rrrr...wt...',
  '....ttgAAAAAgGtt....',
  '.....gAAAgggggG.....',
  '.w..gAAgggggggGG..w.',
  '.twtgyyggggggyyGtwt.',
  '...gAgyeggggeygGG...',
];
const ON_ALT = [
  '...ggggggggggggGG...',
  '...ggrrrrrrrrrrGG...',
  '.wtggrwowoowowrGGtw.',
  '..tggroooooooorGGt..',
  '...gGrwowoowowrGG...',
  '....GGrrrrrrrrGG....',
  '.....GGGGGGGGDD.....',
  '...qqDDGGGGDDDqQ....',
];
const YAN_UST = [
  '.......R..R.........',
  '..w...RrRRrR..w.....',
  '..tw...rrrr..wt.....',
  '...ttgAAAAggGtt.....',
  '....gAAAggggggG.....',
  '.w.gAAggggyyggGG....',
  '.twgAggggggyyegG....',
];
const YAN_ALT = [
  '...gAggggggggggG....',
  '...gggggggggggrrrr..',
  '.wtgggggggggGrwowor.',
  '..tgggggggggGrooooo.',
  '...ggggggggGGrowowr.',
  '.wtGgggggggGGGrrrr..',
  '..t.GGggggGGGGG.....',
  '.....GGGGGGGGDD.....',
  '...qqDDGGGGDDDqQ....',
];
const ARKA_UST = [
  '........R..R........',
  '...w...RrRRrR...w...',
  '...tw...rrrr...wt...',
  '....ttgAAAAAgGtt....',
  '.....gAAAggwggG.....',
  '.w..gAAwgggtggGG..w.',
  '.twtgAgtggggggGGtwt.',
];
const ARKA_ALT = [
  '...gAgggggwgggGGG...',
  '...gggwgggtggwGGG...',
  '...gggtggggggtGGG...',
  '.wtggggggwgggGGGGtw.',
  '..tgGggggtgggwGGGt..',
  '...gGgwggggggtGGG...',
  '....GGtgggGGGGGG....',
  '.....GGGGGGGGDD.....',
  '...qqDDGGGGDDDqQ....',
];
/* Kok uclari (en alt satir): duran, sola surunen, saga surunen. */
const KOK = ['..qq.qqQ.qQ.qqQ.qQ..', '.qq.qqQ..qQ..qqQ.qQ.', '..qq..qqQ.qQ.qqQ..qQ'];
/** Satiri n px kaydirir (n < 0 sola); acilan yer bos. */
const kaydir = (s, n) => (n < 0 ? s.slice(-n) + '.'.repeat(-n) : '.'.repeat(n) + s.slice(0, s.length - n));
/** Dort kare: duran, tepe sola egik, duran, tepe saga egik. */
const kareler = (ust, alt) => {
  const egik = (n, kok) => [...ust.map((s) => kaydir(s, n)), ...alt, kok];
  return [egik(0, KOK[0]), egik(-1, KOK[1]), egik(0, KOK[0]), egik(1, KOK[2])];
};

export const puskurten = {
  ad: 'spitter',
  hucre: { en: 24, boy: 20 },
  palet,
  belge: [
    'diken puskurten: kok salmis dikenli bitki; mavimsi yesil fici govde, fildisi dikenler,',
    '  tepede kizil cicek, disli kizil agiz, sari goz; yan bakista agiz one tasar,',
    '  yukari bakista yuz yok, sirt dikenleri var',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3\'te govdenin ustu 1 px sola / saga',
    '  egilir, kokler surunur',
    'les: yana yikilmis, sonmus govde, cicek kopuk, goz kapali',
  ],
  gorunus: {
    asagi: kareler(ON_UST, ON_ALT),
    yan: kareler(YAN_UST, YAN_ALT),
    yukari: kareler(ARKA_UST, ARKA_ALT),
  },
  // LES: yana yikilmis ve sonmus; agiz yarim acik, goz kapali cizgi (ee), cicek sagda yerde
  olu: [
    '..w....w.....w......',
    '..tw..gtgg..wt......',
    '..gtAAAgggggtgG..R..',
    '.gAAggeegggggGGGrrR.',
    'wtgggrrrrrggGGGGrRr.',
    '.gggrowowrgGGGGDtrrR',
    '..GGrrrrrGGGGDDD.w..',
    'qqQqqDDDDqqDDqqQQ...',
  ],
  golge: { en: 16, boy: 4 },
};
