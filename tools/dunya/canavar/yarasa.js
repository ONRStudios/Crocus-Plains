/**
 * tools/dunya/canavar/yarasa.js
 * ---------------------------------------------------------------------------
 * YARASA (mob_bat) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * UCAR (ucar: true): yere basmaz, govde yerden 6-8 px yukarida; golge yerde. Gece disaridaki
 * minik yarasalardan (tools/dunya/canli.js, mavi leke) iri ve yuzlu: koyu mor-kahve, sivri
 * uzun kulak, capraz iki kor goz, iki dis. Kanat zari duz mor, kenarinda ve parmaklarinda
 * acik kemik; zarin alti parmak uclarinda sivri. Isik soldan: sag kanat bir ton koyu.
 * Cizim olcusu anahat dahil: on/arka 22x13-15, yan 14-18 en.
 * Kareler (kanat cirpar, DORDU de farkli): 0 kanat yukarida, 1 acik, 2 asagida (govde 1 px
 * yukselir), 3 toplanmis. Duran yarasa da cirpar (mobs.json "ucar": true).
 * Hucre 24x23: kanat yukaridayken ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { birlestir, koyuAyna } from './parca.js';

/* L kanat kemigi, M isikli zar, m zar, v golgeli zar; A isikli kil, f ana kil, F golge,
 * B koyu golge, k kulak ici, O kor goz, o gozun ic ucu, W dis, n burun ve kapali goz, l ayak. */
const palet = {
  L: '#b78fa6', M: '#87607e', m: '#694862', v: '#4e344b',
  A: '#b58d7d', f: '#84605a', F: '#674649', B: '#4d323b',
  k: '#d79c90', O: '#ff9a3c', o: '#b84a2c', W: '#fff3dc', n: INK, l: '#8a6a62',
};

const EN = 20, BOY = 20;                                // alttaki bos satirlar ucus payi
const kare = (...parcalar) => birlestir(EN, BOY, ...parcalar);

/* --- ON ve ARKA: govde 8 en; sol kanat 7 en, sagi onun aynasi --- */
const ON = [
  'A......F',
  'Ak....kF',
  'AkA..FkF',
  '.AfffFF.',
  'AOffffOB',
  'ffoffoFB',
  'ffFnnFFB',
  '.fFWWFB.',
  '.AAffFB.',
  '..fFFB..',
  '..l..l..',
];
const ARKA = [
  'A......F',
  'AA....FF',
  'AAA..FFF',
  '.AfffFF.',
  'AAfffFFB',
  'AffffFFB',
  'fffffFFB',
  '.ffFfFB.',
  '.fFfFFB.',
  '..fFFB..',
  '..l..l..',
];
const KANAT_YUKARI = [
  'L......',
  'LL.....',
  'LML....',
  'LmML...',
  'LmmML..',
  '.LmmML.',
  '.LLmmML',
  '..LmmmL',
  '...LLmm',
];
const KANAT_ACIK = [
  '...LL..',
  '.LLMMLL',
  'LMMLMmm',
  'LmmLmmm',
  'LmmLmmL',
  'Lm.Lm.L',
  'L..L..L',
];
const KANAT_ASAGI = [
  '....LLL',
  '..LLMMm',
  '.LMMLmm',
  '.LmmLmm',
  'LmmLmm.',
  'LmmLm..',
  'LmL....',
  'LL.....',
];
const KANAT_TOPLU = [
  '.L.....',
  'LML....',
  'LmML...',
  'LmmML..',
  '.LmmMLL',
  '..LLmmm',
  '....Lmm',
];
/** Sag kanat: solun aynasi, bir ton koyu. */
const BIR_TON_KOYU = { L: 'M', M: 'm', m: 'v' };
const sagKanat = (sol) => koyuAyna(sol, BIR_TON_KOYU);
const ciftKanat = (sol, y, govde, govdeY) => kare([sol, 0, y], [sagKanat(sol), 13, y], [govde, 6, govdeY]);
const onArkaKareleri = (govde) => [
  ciftKanat(KANAT_YUKARI, 0, govde, 2),
  ciftKanat(KANAT_ACIK, 3, govde, 1),
  ciftKanat(KANAT_ASAGI, 5, govde, 1),
  ciftKanat(KANAT_TOPLU, 3, govde, 2),
];

/* --- YAN (saga bakar; sol bunun aynasi): govde capraz, bas sag ustte; yakin kanat onde --- */
const YAN = [
  '......A..F..',
  '......Ak.Fk.',
  '......AkAFk.',
  '.....AAffff.',
  '....AAfffOff',
  '...AAffffofB',
  '..AAfffffFFn',
  '..AffffFFFW.',
  '.AfffFFFFB..',
  '.fFFFFFBB...',
  '.BFFFBB.....',
  '..l.l.......',
];
const YAN_YUKARI = [                                    // sagdaki koyu parca uzak kanat
  'L.....m...',
  'LL....mm..',
  'LML...mvm.',
  'LmML..mvvm',
  'LmmML.mvvm',
  '.LmmML.vvm',
  '.LLmmMLvvm',
  '..LmmmMLm.',
  '...LLmmL..',
  '.....LL...',
];
const YAN_ACIK = [
  '...LLLL..',
  '.LLMMMML.',
  'LMMLMmLmL',
  'LmmLmmLm.',
  'Lm.Lm.L..',
  'L..L.....',
];
const YAN_ASAGI = [
  '...LLL',
  '..LMMm',
  '.LMLmm',
  'LMmLmm',
  'LmmLm.',
  'LmLm..',
  'LL....',
  'L.....',
];
const YAN_TOPLU = [
  '.L......',
  'LML.....',
  'LmML....',
  'LmmMLL..',
  '.LmLmML.',
  '..LLmmm.',
  '....LL..',
];

export const yarasa = {
  ad: 'bat',
  hucre: { en: 24, boy: 23 },
  palet,
  ucar: true,
  belge: [
    'yarasa (magara): koyu mor-kahve, sivri uzun kulak, capraz iki kor goz (sirtta yok), iki',
    '  dis; UCAR: cizimin alti yerden 6-8 px yukarida, golge yerde',
    'kareler: dordu de farkli - 0 kanat yukarida, 1 acik, 2 asagida (govde 1 px yukarida),',
    '  3 toplanmis; duran yarasa da kanat cirpar (mobs.json "ucar")',
    'les: yere serilmis, kanatlar iki yanda acik, goz kapali',
  ],
  gorunus: {
    asagi: onArkaKareleri(ON),
    yan: [
      kare([YAN, 6, 1], [YAN_YUKARI, 3, 0]),
      kare([YAN, 6, 0], [YAN_ACIK, 2, 4]),
      kare([YAN, 6, 0], [YAN_ASAGI, 6, 5]),
      kare([YAN, 6, 1], [YAN_TOPLU, 4, 3]),
    ],
    yukari: onArkaKareleri(ARKA),
  },
  // LES: yere serilmis, kanat zarlari iki yanda, kulaklar dusuk, goz kapali cizgi (nn)
  olu: [
    '......A.....F......',
    '.LLL..AkfffkF.MMM..',
    'LMMMLLAfffffFFmmmM.',
    'LmmLmmAnnfnnFBvmmvM',
    'LmmLmLffFnFFFBmvmvm',
    'Lm.Lm..fFFFFB..mv.m',
    'L..L....BBBB...m..m',
  ],
  golge: { en: 8, boy: 3 },
};
