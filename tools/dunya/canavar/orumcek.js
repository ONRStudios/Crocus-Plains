/**
 * tools/dunya/canavar/orumcek.js
 * ---------------------------------------------------------------------------
 * MAGARA ORUMCEGI (mob_spider) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Basik ve genis: kul rengi yuvarlak karin, sirtinda acik bir leke (karanlikta once o
 * secilir), kapkara bas, alti goz (ikisi iri kehribar) ve iki dis. Sekiz bacak: dizler
 * govdeden yukarida, uclar yerde; bacaklarin arasini anahat doldurur, o yuzden ana renkleri
 * zeminden acik. Isik soldan: sagdaki (yanda uzaktaki) bacaklar koyu.
 * Cizim olcusu anahat dahil: her yonde 22x14.
 * Kareler: 0 = 2 duruyor; 1 ve 3 adim, bacaklar ikiserli yer degistirir (soldaki bir takim
 * acilirken sagdaki oteki takim), govde oynamaz.
 * Hucre 24x15: on bakista bacak dizleri satir 1-2'de - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { birlestir, koyuAyna } from './parca.js';

/* A karin isigi, b ana, B golge, D bas; S leke, s lekenin golgesi; L isikli bacak, l bacak,
 * d golgedeki bacak; G iri goz, g kucuk goz, W dis, n kapali goz. */
const palet = {
  A: '#a39aa2', b: '#655c68', B: '#4b4350', D: '#38313c',
  S: '#f4e3b2', s: '#c4ab7e',
  L: '#b9aba9', l: '#81757f', d: '#5b515e',
  G: '#ffb35c', g: '#e8482f', W: '#fff0d0', n: INK,
};

const EN = 20, BOY = 12;
const kare = (...parcalar) => birlestir(EN, BOY, ...parcalar);

/* --- ON ve ARKA: govde 8 en; soldaki dort bacak 7 en, sagdakiler onlarin aynasi --- */
const ON = [
  '..AAAb..',
  '.AASSbb.',
  'AAbSSbbB',
  'AbsSSsbB',
  'bbbDDbBB',
  '.DGDDGD.',
  'DgDDDDgD',
  'DDDDDDDD',
  '.DWDDWD.',
];
const ARKA = [
  '..AAAb..',
  '.AbbbbB.',
  'AbbSSbbB',
  'AbSSSSbB',
  'AbbSSbbB',
  'bbsSSsBB',
  'bbbssbBB',
  '.bbbbBB.',
  '..BBBB..',
];
const BACAK_DURAN = [
  '..LL...',
  '.L..L..',
  'l....L.',
  'l..LL.L',
  '..L..LL',
  '.l.....',
  'l..LLLL',
  'l.L....',
  '..l..LL',
  '.l..L..',
  '.l..l..',
  '....l..',
];
const BACAK_ACIK = [                                    // birinci ve ucuncu bacak disari uzanir
  '.LL....',
  'L..L...',
  'l...L..',
  '...LLLL',
  '..L..LL',
  '..l....',
  '.l.LLLL',
  '.lL....',
  '.l...LL',
  'l..LL..',
  'l..l...',
  '...l...',
];
const BACAK_KAPALI = [                                  // ikinci disari, on bacak kalkik
  '...LL..',
  '..L..L.',
  '.l....L',
  '.lLL..L',
  '.L..LLL',
  'l......',
  'l...LLL',
  '..LL...',
  '..l..LL',
  '..l..L.',
  '..l..l.',
  '.......',
];
const BIR_TON_KOYU = { L: 'l', l: 'd' };
const sagBacak = (sol) => koyuAyna(sol, BIR_TON_KOYU);
const onArkaKareleri = (govde, y) => {
  const bacakli = (sol, sag) => kare([sol, 0, 0], [sagBacak(sag), 13, 0], [govde, 6, y]);
  const duran = bacakli(BACAK_DURAN, BACAK_DURAN);
  return [duran, bacakli(BACAK_ACIK, BACAK_KAPALI), duran, bacakli(BACAK_KAPALI, BACAK_ACIK)];
};

/* --- YAN (saga bakar; sol bunun aynasi): kubbe karin solda, alcak bas sagda --- */
const YAN = [
  '..AAAAb......',
  '.AbSSSbb.....',
  'AbSSSSsbB....',
  'AbbSSsbbB....',
  'bbbbsbbbBDDD.',
  'bbbbbbbBDDDDD',
  '.bbbbBBBDgDDG',
  '..BBBB.DDDDDD',
  '........DDDW.',
];
/* Uzak bacaklar govdenin arkasinda: solda ve sagda birer yuksek diz. */
const UZAK_DURAN = [
  '................ll..',
  '..............ld..d.',
  '.ll...........d...d.',
  'd..d.........d.....d',
  'd...d........d.....d',
  'd..................d',
  'd..................d',
  'd..................d',
  '...................d',
];
const UZAK_1 = [
  '...............lll..',
  '.ll...........d...d.',
  'd..d..........d...d.',
  'd...d........d.....d',
  'd............d.....d',
  'd..................d',
  'd..................d',
  'd...................',
  'd...................',
];
const UZAK_3 = [
  '....................',
  '...............ll...',
  '..............d..d..',
  '..ll.........d....d.',
  '.d..d........d....d.',
  '.d................d.',
  '.d................d.',
  'd.................d.',
  '..................d.',
];
/* Yakin bacaklar govdenin onunde. */
const YAKIN_DURAN = [
  '...LL...............',
  '..L..LL.............',
  '.L.....LL...........',
  '.L....LLLLL.LL.LL...',
  'l....L....L...L..L..',
  'l....l....l...l..l..',
  'l...l.....l...l..l..',
];
const YAKIN_1 = [
  '....LL..............',
  '...L..LL............',
  '..L.....LL..........',
  '..L....LLLL.LL.LLL..',
  '.l.....L..L..L....L.',
  '.l.....l..l..l.....l',
  '.l.....l...l.l......',
];
const YAKIN_3 = [
  '....................',
  '..LLL...............',
  '.L...LLLL...........',
  '.L.....LLLL.LL.L....',
  '.l...LL...L...L.L...',
  '..l.l.....l...l.L...',
  '....l....l.....l.l..',
];
const yanKare = (uzak, yakin) => kare([uzak, 0, 0], [YAN, 4, 1], [yakin, 0, 5]);
const YAN_DURAN = yanKare(UZAK_DURAN, YAKIN_DURAN);

export const orumcek = {
  ad: 'spider',
  hucre: { en: 24, boy: 15 },
  palet,
  belge: [
    'magara orumcegi: basik, kul rengi karin, sirtinda acik leke, kapkara bas, alti goz;',
    '  sekiz bacak, dizler govdeden yukarida',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, bacaklar ikiserli yer degistirir',
    '  (3, 1\'in tersi), govde oynamaz',
    'les: sirt ustu, bacaklar ice kivrik',
  ],
  gorunus: {
    asagi: onArkaKareleri(ON, 2),
    yan: [YAN_DURAN, yanKare(UZAK_1, YAKIN_1), YAN_DURAN, yanKare(UZAK_3, YAKIN_3)],
    yukari: onArkaKareleri(ARKA, 1),
  },
  // LES: sirt ustu (leke gorunmez), bacaklar dort yanda ice kivrik, bas sagda, goz kapali (n)
  olu: [
    '..LL..........ll..',
    '.L..L.AAAbb..l..l.',
    '.L.L.AAbbbbb..l.l.',
    '..L.AAbbbbbbB..l..',
    'LL.LAbBBBBBbBDDDD.',
    '..LLbbbbbbbbBDDnDD',
    '.LL.bbBBBBBBBDDDDD',
    'L.L..bbbbbBB..DDD.',
    'L..L..BBBB..l.l...',
    '.LL..L....l..ll...',
    '......LL.ll.......',
  ],
  golge: { en: 16, boy: 4 },
};
