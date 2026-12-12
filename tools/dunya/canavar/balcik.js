/**
 * tools/dunya/canavar/balcik.js
 * ---------------------------------------------------------------------------
 * CAYIR BALCIGI (mob_slime) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * K6: cayir yesili, cimden ACIK ve sariya kacan (cim zemin ~[92,159,75]; kurbaga cim renginde,
 * bacakli ve gozleri tepede - balcik bacaksiz, damla kubbe, gozleri govdenin icinde).
 * K7: govde yari saydam (alfa 200-220, isiktan golgeye artar); anahat, gozler ve parlama tam
 * opak. Gozler asagi ve yan bakista, yukari bakista (sirt) goz yok.
 * Cizim olcusu anahat dahil: duran 12x9 (yan bakista arkada 1 px sizinti: 13x9).
 * K3: 0 dinlenir; 1 gerilir (daralir, 2 px uzar); 2 havada (dinlenme bicimi 3 px yukarida);
 * 3 basik (genisler, 2 px alcalir). Golge ayri PNG, yerde kalir.
 * Hucre 16x14 (K1 hedefi): havadaki karenin anahati satir 2'de - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* a govde isigi, g ana govde, d govde golgesi (alt ve sag), W parlama, e goz;
 * les icin daha saydam ayni renkler: b isik, c ana, f golge. */
const ISIK = [204, 244, 142], ANA = [150, 222, 98], GOLGE = [100, 176, 74];
const palet = {
  a: [...ISIK, 200], g: [...ANA, 210], d: [...GOLGE, 220],
  W: '#f8ffe6', e: INK,
  b: [...ISIK, 150], c: [...ANA, 160], f: [...GOLGE, 175],
};

/* Kare izgarasi 12x10: dinlenme bicimi (10x7) 3 px havaya kalkabilsin, basik bicim 12 eninde. */
const EN = 12, BOY = 10;
const BOS = '.'.repeat(EN);
const ortala = (s) => {
  const sol = Math.floor((EN - s.length) / 2);
  return '.'.repeat(sol) + s + '.'.repeat(EN - sol - s.length);
};
/** Bicimi karenin altina (altta bosAlt bos satir birakarak) ortali yerlestirir. */
const yerlestir = (bicim, bosAlt = 0) => [
  ...Array(BOY - bicim.length - bosAlt).fill(BOS), ...bicim.map(ortala), ...Array(bosAlt).fill(BOS),
];
/** Dort kare: 0 dinlenir, 1 gerilir, 2 havada (dinlenme bicimi 3 px yukarida), 3 basik. */
const kareler = (duran, gerilmis, basik) => [yerlestir(duran), yerlestir(gerilmis), yerlestir(duran, 3), yerlestir(basik)];
/** Sirt: ayni bicim, gozler govde rengine doner. */
const gozsuz = (bicim) => bicim.map((s) => s.replace(/e/g, 'g'));

/* ASAGI (yuz bize): damla kubbe, sol ustte parlama, iki goz ortada. */
const ON_DURAN = [
  '...aaaa...',
  '.aWWaaagg.',
  'aWaagggggd',
  'aageggeggd',
  'gggeggeggd',
  'gggggggggd',
  'dddddddddd',
];
const ON_GERILMIS = [
  '..aaaa..',
  '.aWWaag.',
  'aWaagggd',
  'aagggggd',
  'aaeggegd',
  'ggeggegd',
  'gggggggd',
  'gggggggd',
  '.dddddd.',
];
const ON_BASIK = [
  '...aaaaaa...',
  '.aWWaaaaggg.',
  'aWageggegggd',
  'ggggeggegggd',
  'dddddddddddd',
];

/* YAN (saga bakar; sol bunun aynasi): gozler one kaymis, arkada yere 1 px sizinti. Duran
 * bicim 11 eninde: sizinti izgaranin sutun 0'inda, govde asagi bakistaki gibi sutun 1-10'da. */
const YAN_DURAN = [
  '....aaaa...',
  '..aWWaaag..',
  '.aWaaggggd.',
  '.aaggggeged',
  '.ggggggeged',
  '.gggggggggd',
  'ddddddddddd',
];
const YAN_GERILMIS = [
  '..aaaa..',
  '.aWWaaa.',
  'aWaagggd',
  'aagggggd',
  'aaggeged',
  'ggggeged',
  'gggggggd',
  'gggggggd',
  '.dddddd.',
];
const YAN_BASIK = [
  '...aaaaaa...',
  '.aWWaaaaggg.',
  'aWagggggeged',
  'ggggggggeged',
  'dddddddddddd',
];

export const balcik = {
  ad: 'slime',
  hucre: { en: 16, boy: 14 },
  palet,
  belge: [
    'cayir balcigi (Meadowbrook): cayir yesili damla kubbe, bacaksiz; govde yari saydam',
    '  (alfa 200-220), anahat, gozler ve parlama tam opak; yukari bakista (sirt) goz yok',
    'kareler: 0 dinlenir; 1 gerilir (daralir, 2 px uzar); 2 havada (dinlenme bicimi',
    '  3 px yukarida); 3 basik (genisler, alcalir) - golge yerde kalir',
    'les: yayilmis yassi birikinti, daha saydam, gozler x',
  ],
  gorunus: {
    asagi: kareler(ON_DURAN, ON_GERILMIS, ON_BASIK),
    yan: kareler(YAN_DURAN, YAN_GERILMIS, YAN_BASIK),
    yukari: kareler(gozsuz(ON_DURAN), gozsuz(ON_GERILMIS), gozsuz(ON_BASIK)),
  },
  // LES: yayilmis yassi birikinti (daha saydam b/c/f), parlama, gozler x
  olu: [
    '...bbbbbbbb...',
    '.bWebebcececc.',
    'bbbbebcccecccf',
    'cccececcececcf',
    'ffffffffffffff',
  ],
  golge: { en: 12, boy: 3 },
};
