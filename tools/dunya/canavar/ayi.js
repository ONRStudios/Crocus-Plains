/**
 * tools/dunya/canavar/ayi.js
 * ---------------------------------------------------------------------------
 * YASLI AYI (mob_bear) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * Magaranin en dibindeki bas canavar: kurttan (kurt.js) bir bucuk kat uzun, iki kati kutleli.
 * Kirli koyu kahve kil; sirtin en yuksek yeri kambur omuz, bas ondan ALCAKTA ve onde. Burun
 * ve gogus acik. Yasi okunsun: bir kulagi yirtik (dis yani kopuk), bir gozu kor ve ustunden
 * yara gecer, bogrunde uc pence izi. Pencelerin ucu acik renk.
 * Cizim olcusu anahat dahil: yan 42x27, on 26x27, arka 28x28.
 * Kareler: 0 = 2 duruyor; 1 ve 3 adim, govde 1 px iner. Yan bakista 1'de yakin bacaklar
 * acilir ve basar, uzak cift karnin altinda; 3'te tersi. Asagi ve yukari bakista bir bacak
 * 1 px kisa (kalkik): 1'de ekranin solundaki, 3'te sagdaki.
 * Hucre boyu 29: arkadan duran kare 28 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* A sirt isigi, a isikli kil, b ana kil, B golge, D uzak bacak ve karin alti, k kulak ici,
 * S burun ve gogus, s onun golgesi, n burun ucu, agiz, kas, y goz (kehribar), w kor goz,
 * r taze yara, R yaranin golgesi, c pence ve dis. */
const palet = {
  A: '#a98c6c', a: '#80604a', b: '#634838', B: '#4b352b', D: '#372622', k: '#b07f6c',
  S: '#d2b18b', s: '#a07f60', n: INK, y: '#ffb84a', w: '#cfc9bd',
  r: '#dc9480', R: '#a8604f', c: '#e2d2b0',
};

/** Dort kare: duran, adim 1, duran, adim 3. Govde ortak; adimda 1 px iner, altindaki bacaklar degisir. */
const kareler = (govde, duran, adim1, adim3) => {
  const bos = '.'.repeat(govde[0].length), dur = [...govde, ...duran];
  return [dur, [bos, ...govde, ...adim1], dur, [bos, ...govde, ...adim3]];
};

/* YAN (saga bakar; sol bunun aynasi): kambur omuz ortada, yakin kulak butun, uzak kulak yirtik. */
const YAN_GOVDE = [
  '........................................',
  '.................aAAaab.................',
  '...............aaAAAAaabb...............',
  '..............aaaAAAaaabbb..............',
  '.............aAAaaaaaaabbaAa....aa......',
  '......aaaaabaAAaaaaaaaabAakkA..a..b.....',
  '....AAAAaaabaaaaaaaaabbbAkkkaaabbBb.....',
  '...AAAAaaaabaaaaaaaabbbBabkaAAaaabB.....',
  '..aaaaaaarabrabbaaabbbbBbbaAAaaraabb....',
  '.baaaaaaaarbbrbbbbbbbbbDbbaaaaararabbSS.',
  '.aaaaaaabbRbbRbbbbbbaaaDbbbaaaannrbSSSnn',
  'aaaaaaaabbbRbbRbbbbaaaaDBbbbbaayybSSSSnn',
  'bbbbbbaaaabBbbbbbbaaaaaDBbbbbbbrbSSSSSS.',
  'bbbbbaaaaabbBBbBBBaaaabDDBbbbbbbRssSSss.',
  '.bbbaaaabbbbBBBBBbbbbbbbDBBbbbbbBBssss..',
];
const YAN_DURAN = [
  '.BBbaaabbbbBBDBBBbbbbbbBBDDBBBBBDDnnn...',
  '.BBbabbbbbbBBDBDDbbbbbbBBDDDDDDDD.......',
  '..BbabbbbbBBBDDDDBabbbbbBBDDDDD.........',
  '...BabbbbbBBDDDDDDabbbbbBBDDD...........',
  '....BabbbbBDDDDDDDBabbbbBB.BDDDDD.......',
  '.....abbbBDDBDDDDD.abbbbB..BDDDDD.......',
  '.....abbbBD.BDDDDD.abbbbB..BDDDDD.......',
  '.....abbbB..BDDDDD.abbbbB..BDDDDD.......',
  '.....abbbbB.BDDDDD.abbbbBB.BDDDDD.......',
  '.....aabbbbBBBDDDDaabbbbbBBBBDDDDD......',
  '.....abbbcBcBcDDDDabbbbcBcBcDDDDDD......',
];
const YAN_ADIM_1 = [
  '.BBbaaabbbbBBDBBBbbbbbbBBDDBBBBBDDnnn...',
  '.BabbbbbBBbBBDBDDbbbbabbbbbBBDDDD.......',
  '..abbbbbBBBBBDDDDBBBbabbbbbBBDD.........',
  '...abbbbBBDDDDDDDDBbBBabbbbBB...........',
  '...abbbBBDDDDDDDDDBDDDabbbbB............',
  '...abbbBDDDDDDD....DDDabbbbB............',
  '...abbbBDDDDDDD.....DDabbbbB............',
  '...abbbbBBBDDDDD......abbbbBB...........',
  '...aabbbbBB..........aabbbbbBB..........',
  '...abbbcBcBc.........abbbbcBcBc.........',
];
const YAN_ADIM_3 = [
  '.BBbaaababbbbbBBabbbbbBBBDDBBBBBDDnnn...',
  '.BBbabbbabbbbbBBabbbbbBBBDDDDDDDD.......',
  '..BbbbbBbabbbbBDDabbbbBBDDDDDDD.........',
  '...BbbBBBabbbBDDDabbbbBDDDDDDBDDDDD.....',
  '...BBBBBBabbbBDDDabbbbBDDD...BDDDDD.....',
  '...BDDDDDabbbB...abbbbBDD....BDDDDD.....',
  '...BDDDDDabbbbB..abbbbBB.....BDDDDD.....',
  '...BDDDDDaabbbbBaabbbbbBB....BDDDDD.....',
  '...BBDDDDabbbcBcabbbbcBcBc...BBDDDDD....',
  '...BDDDDDD...................BDDDDDD....',
];

/* ASAGI (yuz bize): bas omuzlarin onunde, sagdaki kulak yirtik, sagdaki goz kor, altta gogus. */
const ON_GOVDE = [
  '..........................',
  '....aAAa....aa...b........',
  '...aAkkA.AAAaaabbbb.......',
  '...AakkkaAAAaaaabkb..B....',
  '...AakkaaAAAAaaabkkbbB....',
  '....BaaaAAaaaaaabbbbB.....',
  '.....aaaaaaaaaaabrbBB.....',
  '.....anaaaaaaaaabrnbB.....',
  '.....abnnaaaaaabnnrbB.....',
  '.....abyynaSSSSnwwrbB.....',
  '....aabbbaSSSSSSbbrbBB....',
  '...aAbbbbSSSnnSSsbRBBbB...',
  '..baaBbbbSSnnnnSsbbBDBBD..',
  '.bbbaaBbbSSSnnSSsbBBBBBDD.',
  '.bbbbaBBbsSSSSSssBBDBBBDD.',
  '.bbbbaaDBBnnnnnnBBDBBBDDD.',
  '.bbbbbbbDDcssscDDDBBDBDDD.',
];
const ON_DURAN = [
  '.bbbbbbBbbbbbbBBBBBDDDDDD.',
  '.BbbbbbBbbBSSSSBDDBBDDDDD.',
  '..abbbbbBsSSSSSsbbbbbBBD..',
  '..abbbbbBBssSSsBbbbbbBB...',
  '..abbbbbBDDDssDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..aabbbbbB......babbbbBB..',
  '..acbcbcbB......bcbcbcbB..',
];
const ON_ADIM_1 = [
  '.babbbbbBbbbbbBBBBBDDDDDD.',
  '.BabbbbbBbBSSSSBbbbbbBBDD.',
  '..abbbbbBsSSSSSsbbbbbBBD..',
  '..abbbbbBBssSSsBbbbbbBB...',
  '..abbbbbBDDDssDDbbbbbBB...',
  '..aabbbbbBDDDDDDbbbbbBB...',
  '..acbcbcbBDDDDDDbabbbbBB..',
  '................bcbcbcbB..',
];
const ON_ADIM_3 = [
  '.bbbbbbBbbbbbbBBbbbbbBBDD.',
  '.BabbbbbBbBSSSSBbbbbbBBDD.',
  '..abbbbbBsSSSSSsbbbbbBBD..',
  '..abbbbbBBssSSsBbbbbbBB...',
  '..abbbbbBDDDssDDbbbbbBB...',
  '..abbbbbBDDDDDDDbabbbbBB..',
  '..aabbbbbBDDDDDDbcbcbcbB..',
  '..acbcbcbB................',
];

/* YUKARI (sirt bize): ustte yirtik kulakli bas, omuz kamburu (sol ustu isikli), ortasinda sirt cizgisi kisa kuyruga
 * iner; altta iki yanda kalca, aralari golgede. Yirtik kulak solda. */
const ARKA_GOVDE = [
  '............bb......bb....',
  '....a...aaaaabbbbb.bbbB...',
  '...Aa..aAAaabbbbbbbbkkB...',
  '...aabaAAaaabbbbbbbBBbB...',
  '....BbbbbbbbbbbbbbBBBB....',
  '....BbaaAAAAaBabbbbBBD....',
  '...BaaAAAAAAaBaabbbbBBD...',
  '...aAAAAAAAaaBaaabbbBBD...',
  '...aAAAAAAaabBaaabbbbBD...',
  '...baAAAAaaabBabbbbbBBD...',
  '...BbaaaaabbbBbbbbbBBBD...',
  '..aabbbbbbbbbBbbbBBBBbbD..',
  '.aAAaaBBbbbbbBbBBBaaabbBD.',
  '.AAAAaabBBbbbbBBbaaaabbBD.',
  'aAArAArAabBbAAbBaaaabbbBDD',
  'aAAArAArbbBAAabBaaabbbbBDD',
  'baaaaRaaRbBaabBBbabbbbBBDD',
  '.bbaaaabbbDBBBDBbbbbbBBDD.',
  '.BbbbbbbbBDDDDDBBbbbBBDDD.',
];
const ARKA_DURAN = [
  '..bbbbbbbBDDDDDBbbbbBBBD..',
  '..BbbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..aabbbbbB......babbbbBB..',
  '..abbbbbbB......bbbbbbBB..',
];
const ARKA_ADIM_1 = [
  '..abbbbbBDDDDDDBbbbbBBBD..',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..aabbbbbBDDDDDDbbbbbBB...',
  '..abbbbbbBDDDDDDbabbbbBB..',
  '................bbbbbbBB..',
];
const ARKA_ADIM_3 = [
  '..bbbbbbBDDDDDDDbbbbbBBD..',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbbbbbBB...',
  '..abbbbbBDDDDDDDbabbbbBB..',
  '..aabbbbbBDDDDDDbbbbbbBB..',
  '..abbbbbbB................',
];

export const ayi = {
  ad: 'bear',
  hucre: { en: 44, boy: 29 },
  palet,
  belge: [
    'yasli ayi (magaranin bas canavari): kirli koyu kahve, kambur omuz, alcak bas, acik burun',
    '  ve gogus; bir kulagi yirtik, bir gozu kor, bogrunde uc pence izi',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, govde 1 px iner;',
    '  yan bakista bir bacak cifti disa acilir, oteki karnin altinda (1 ve 3 ters),',
    '  asagi/yukari bakista bir bacak 1 px kisa (1 solda, 3 sagda)',
    'les: karin ustu yigilmis, on pence one uzanmis, goz kapali',
  ],
  gorunus: {
    asagi: kareler(ON_GOVDE, ON_DURAN, ON_ADIM_1, ON_ADIM_3),
    yan: kareler(YAN_GOVDE, YAN_DURAN, YAN_ADIM_1, YAN_ADIM_3),
    yukari: kareler(ARKA_GOVDE, ARKA_DURAN, ARKA_ADIM_1, ARKA_ADIM_3),
  },
  // LES: karin ustu yigilmis, bas yerde, on pence cenenin altindan one uzanir, goz kapali (nn)
  olu: [
    '..................Aaaa..................',
    '...............AaaAAaabbb...............',
    '.........aaaaaaaaAAAaaabbb..............',
    '.....aaAAAAaaaaaaAAaaaabbbaAa....aa.....',
    '...aAAaaaaaaaaAAaaabaabbbAakkA..a..b....',
    '..aaaaaaaraaraaabbbaabbbbAkkkaaabbBb....',
    '.baaaaaaaarbbrbabababbbbBabkaAAaaabB....',
    'bbaaaaaabbRbbRbbbbbbbbbBBbbaAAaaraabb...',
    'bbbbbbbbbbbbbbbbbbbbbBbBDbbaaaaararabbSS',
    'bbbbbbbbbbbbbBbbbbbBBbBBDbbbaaaabbrbSSSn',
    '.bbbbbbbBBbBBBbbbbBBBBBDDBbbbbaannbSSSSn',
    '..abbbbbbbBBBBBBBabbbbbBDBbbbbbbrbSSSSSS',
    '..BabbbbbbbbbDDDDBabbbbbbbbbbbbbbRssSSss',
    '...BBbbbbbbBcBcDDDBBbbbbbbbbbBcBcBBssss.',
    '.........DDDDDDD.DDDDDD.................',
  ],
  golge: { en: 28, boy: 6 },
};
