/**
 * tools/dunya/canavar/orumcek.js
 * ---------------------------------------------------------------------------
 * MAGARA ORUMCEGI (mob_spider) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Basik ve genis: kul rengi yuvarlak karin, sirtinda acik bir leke (karanlikta once o
 * secilir), kapkara bas, dort goz (ikisi iri kehribar, ikisi kizil) ve iki dis. Bacaklarin
 * arasini anahat doldurur: renkleri zeminden acik, yandan bakista araliklari genis (sekiz
 * bacagin dordu yakin ve acik, uzaktakilerden en cok ikisi, koyu). Onden dizler govde
 * boyunda. Isik soldan: sagdaki bacaklar koyu.
 * Cizim olcusu anahat dahil: her yonde 22x14.
 * Kareler: 0 = 2 duruyor; 1 ve 3 adim. On ve arka: bacaklar ikiserli yer degistirir (soldaki
 * bir takim acilirken sagdaki oteki), govde oynamaz. Yan: govde 1 px iner; 1'de dis bacaklar
 * acilir ve orta ikisi birlesir, 3'te onde ve arkada ikiser toplanir.
 * Hucre 24x15: on bakista bacak dizleri satir 1-2'de - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { birlestir, koyuAyna } from './parca.js';

/* A karin isigi, b ana, B golge, D bas; S leke, s lekenin golgesi; L isikli bacak, l bacak,
 * d golgedeki bacak, u yandan bakista uzak bacak; G iri goz, g kucuk goz, W dis, n kapali goz. */
const palet = {
  A: '#a39aa2', b: '#655c68', B: '#4b4350', D: '#38313c',
  S: '#f4e3b2', s: '#c4ab7e',
  L: '#b9aba9', l: '#81757f', d: '#5b515e', u: '#4a404c',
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

/* --- YAN (saga bakar; sol bunun aynasi): kubbe karin solda, alcak bas sagda, aralarinda bos sutun (anahat) ---
 * Dort yakin bacak acik renk; uzaktakilerden yalniz biri, adim 3'te ikisi gorunur ve koyudur (u). */
const YAN_DURAN = [
  '....AAAb............',
  '...AbSSbb...........',
  '..AbSSSSbB..........',
  '..AbSSSSbB..........',
  '.LbbbSsbbB......LLL.',
  '.LLbbbbbbB.BBD.L...L',
  'l..LbbbbB.BDDDL....l',
  'l...LBBB.BDgDDG....l',
  'l..u....LLDDDDD....l',
  'l..u...l...lDW.....l',
  'l..u...l....l......l',
  'l......l....l......l',
];
const YAN_ADIM_1 = [                                    // dis bacaklar acilir, orta ikisi birlesir
  '....................',
  '....AAAb............',
  '...AbSSbb...........',
  '..AbSSSSbB..........',
  '..AbSSSSbB..........',
  '..bbbSsbbB..........',
  '..bbbbbbbB.BBD.LL...',
  '..LLbbbbB.BDDDL..L..',
  '.L..LBBB.BDgDDG...L.',
  '.L..u....lDDDDD....L',
  'l...u....l.DlW.....l',
  'l........l.l.......l',
];
const YAN_ADIM_3 = [                                    // bacaklar onde ve arkada ikiser toplanir
  '....................',
  '....AAAb............',
  '...AbSSbb...........',
  '..AbSSSSbB..........',
  '..AbSSSSbB.....Ll...',
  '..lbbSsbbB.....Ll...',
  '..lLbbbbbB.BBDL.l...',
  '..lbLbbbB.BDDDLulu..',
  '.uluLBBB.BDgDDG.l.u.',
  'u.l....LLLDDDDD.l..u',
  'u.l..lL....DLLl.l..u',
  '.....l........l.....',
];

export const orumcek = {
  ad: 'spider',
  hucre: { en: 24, boy: 15 },
  palet,
  belge: [
    'magara orumcegi: basik, kul rengi karin, sirtinda acik leke, kapkara bas, dort goz;',
    '  sekiz bacak (yandan dordu acik, uzaktakiler koyu ve az)',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, bacaklar ikiserli yer degistirir;',
    '  yandan govde 1 px iner, 1\'de dis bacaklar acik, 3\'te onde ve arkada ikiser toplu',
    'les: sirt ustu, bacaklar ice kivrik',
  ],
  gorunus: {
    asagi: onArkaKareleri(ON, 2),
    yan: [YAN_DURAN, YAN_ADIM_1, YAN_DURAN, YAN_ADIM_3],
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
