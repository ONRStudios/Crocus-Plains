/**
 * tools/dunya/canavar/iskelet.js
 * ---------------------------------------------------------------------------
 * ISKELET (mob_skeleton) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Insan boyunda ve ince: iri kafatasi (karakterin kafasi kadar), altinda kaburga, tek sira
 * bel kemigi, legen ve ince kol bacak. Kapkara catik goz cukurlari, disler; gozde ISIK YOK
 * (parlak goz gece golgesinindir, golge.js - uzaktan karismasinlar). Kafatasinin altindaki
 * koyu satir (D) kafayi govdeden ayirir. Yan bakista goz cukuru, cene ve sarkan kol onde;
 * yukari bakista yuz yok, kafatasinda catlak var.
 * Cizim olcusu anahat dahil: on/arka 13x21, yan 14x21 (adimda acilan elle 15 en).
 * Kareler: 0 = 2 duruyor; 1 ve 3 adim, govde 1 px iner. Asagi ve yukari bakista bir bacak
 * kalkik ve karsi el asagida (1'de ekranin solundaki bacak, 3'te sagdaki); yan bakista 1'de
 * yakin bacak onde ve kol geride, 3'te tersi (el one uzanir).
 * Hucre boyu 22: duran kare 21 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */

/* A kemik isigi, b ana kemik, B golge, D koyu golge (uzak bacak, catlak, cene alti),
 * x kaburga arasi, e goz cukuru, burun ve dis arasi. */
const palet = {
  A: '#fffaea', b: '#e6dcc3', B: '#bfae92', D: '#8a7867', x: '#4a3740', e: '#1d1319',
};

/* Kafataslari (13 en): goz cukurlari disa dogru yukselir (catik). */
const ON_KAFA = [
  '...AAAbbbb...',
  '.AAAAbbbbbbB.',
  '.AAAbbbbbbBB.',
  '.AbeebbbeebB.',
  '.bbeeebeeebB.',
  '.bbeeebeeeBB.',
  '..BbbebebbB..',
  '...bebebeb...',
  '....bbbbB....',
];
const ARKA_KAFA = [
  '...AAAbbDb...',
  '.AAAAbbbDbbB.',
  '.AAAbbbDbbBB.',
  '.AbbbbbbDbbB.',
  '.bbbbbbDbbBB.',
  '.bbbbbbbbbBB.',
  '..BbbbbbbBB..',
  '...BBbbBBB...',
  '.....BbB.....',
];
const YAN_KAFA = [
  '...AAAbbb....',
  '.AAAAbbbbbb..',
  '.AAbbbbbbbbb.',
  '.AbbbbbbeebB.',
  '.bbbbbbbeeeb.',
  '.Bbbbbbbeeeb.',
  '.BBbbbbbbbeb.',
  '..BBBbbebebe.',
  '....BBbbbbb..',
];

/* Asagi ve yukari bakisin govdesi (omuz, kaburga, bel): kollar duran / sag el / sol el asagida. */
const ON_GOVDE = {
  duran: ['..bbDDDDDbB..', '.bb.xbAbx.BB.', '.b.bbbAbbB.B.', '.b..xxbxx..B.', '.b..bbbbB..B.', '.bb...b...BB.'],
  sagEl: ['..bbDDDDDbB..', '.bb.xbAbx.BB.', '.b.bbbAbbB.B.', '.bb.xxbxx..B.', '....bbbbB..B.', '......b....BB'],
  solEl: ['..bbDDDDDbB..', '.bb.xbAbx.BB.', '.b.bbbAbbB.B.', '.b..xxbxx.BB.', '.b..bbbbB....', 'bb....b......'],
};
/* Legen ve bacaklar: duran, sol bacak kalkik, sag bacak kalkik. */
const ON_BACAK = {
  duran: ['....bbbbB....', '....b...B....', '....b...B....', '...bb...BB...'],
  solKalkik: ['....bbbbB....', '...bb...B....', '........BB...'],
  sagKalkik: ['....bbbbB....', '....b...BB...', '...bb........'],
};
/* Yan govde: yakin kol sarkik (duran), geride, one uzanmis. */
const YAN_GOVDE = {
  duran: ['...bDDDDDb...', '...Bxxxb.b...', '...Bbbbb.b...', '...Bxxb..bb..', '....bbb...bb.', '....B........'],
  geride: ['...bDDDDDb...', '...Bxxxb.b...', '...Bbbbb.b...', '...Bxxb..b...', '....bbb..bb..', '....B........'],
  onde: ['...bDDDDDb...', '...Bxxxb.b...', '...Bbbbb.bbb.', '...Bxxb.....b', '....bbb......', '....B........'],
};
/* Yan bacaklar (D uzak, b yakin): bitisik, yakin bacak onde, uzak bacak onde. */
const YAN_BACAK = {
  duran: ['...bbbb......', '...D.b.......', '...D.b.......', '...DDbb......'],
  yakinOnde: ['...bbbb......', '..D...b......', '.DD...bb.....'],
  uzakOnde: ['...bbbb......', '..b...D......', '.bb...DD.....'],
};
const BOS = '.............';
/** Asagi/yukari bakisin dort karesi: duran, adim (sol bacak kalkik), duran, adim (sag kalkik). */
const onArkaKareleri = (kafa) => {
  const duran = [...kafa, ...ON_GOVDE.duran, ...ON_BACAK.duran];
  return [
    duran, [BOS, ...kafa, ...ON_GOVDE.sagEl, ...ON_BACAK.solKalkik],
    duran, [BOS, ...kafa, ...ON_GOVDE.solEl, ...ON_BACAK.sagKalkik],
  ];
};
const YAN_DURAN = [...YAN_KAFA, ...YAN_GOVDE.duran, ...YAN_BACAK.duran];
const YAN_ADIM_1 = [BOS, ...YAN_KAFA, ...YAN_GOVDE.geride, ...YAN_BACAK.yakinOnde];
const YAN_ADIM_3 = [BOS, ...YAN_KAFA, ...YAN_GOVDE.onde, ...YAN_BACAK.uzakOnde];

export const iskelet = {
  ad: 'skeleton',
  hucre: { en: 20, boy: 22 },
  palet,
  belge: [
    'iskelet (yalniz gece): insan boyunda, ince, acik kemik; iri kafatasi, kapkara catik goz',
    '  cukurlari (isik yok), kaburga ve bel kemigi; yukari bakista kafatasinda catlak',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, govde 1 px iner;',
    '  asagi/yukari bakista bir bacak kalkik, karsi el asagida (1 solda, 3 sagda),',
    '  yan bakista 1 yakin bacak onde, 3 uzak bacak onde ve el one uzanir',
    'les: dagilmis kemik yigini, solda kaburga, sagda kafatasi',
  ],
  gorunus: {
    asagi: onArkaKareleri(ON_KAFA),
    yan: [YAN_DURAN, YAN_ADIM_1, YAN_DURAN, YAN_ADIM_3],
    yukari: onArkaKareleri(ARKA_KAFA),
  },
  // LES: kemik yigini - solda yana devrilmis kaburga, sagda kafatasi, onde iki uzun kemik
  olu: [
    '............AAAbb..',
    '...b.b.b...AAbbbbb.',
    '..AxbxbxB..AbeebeeB',
    '.bAxbxbxBb.bbeebeeB',
    'bb.BbBbBBb..BbbebB.',
    'b..xxbxxB...BebebB.',
    'AbbbbbbB..bbbbbbbbA',
    'A......B..A......bB',
  ],
  golge: { en: 12, boy: 4 },
};
