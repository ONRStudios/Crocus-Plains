/**
 * tools/dunya/canavar/koyun.js
 * ---------------------------------------------------------------------------
 * KOYUN (mob_sheep) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * K6: kabarik krem yun (dama desenli golge), kafa ve bacaklar yundan TASAR - silueti yunun
 * yuvarlakligi degil disari cikan parcalar okutur (eski uretecte duz yuvarlak "beyaz top"
 * okunuyordu). Kafa ACIK ten rengi (eski koyu gri kafa gece zeminle birlesiyordu; test 2.2).
 * Yan bakista kafa yunun onunden ileri ve yukari cikar, asagi bakista kulaklar yanlara ve
 * burun yunun altina tasar, yukari bakista kulaklar ve kuyruk puskulu tasar.
 * Cizim olcusu anahat dahil: yan 20x15, on/arka 15x15.
 * K3: kare 0 = 2 duruyor; 1 ve 3 adim, govde 1 px iner. Yan bakista capraz bacak ciftleri:
 * 1'de arka cift toplanir (uzak arka one), on cift acilir (yakin on one); 3'te tersi.
 * Asagi ve yukari bakista adimda bir bacak 1 px kisa (kalkik): 1'de ekranin solundaki,
 * 3'te sagdaki.
 * Hucre boyu 16 (K1 hedefi 17): duran kare 15 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* W yun parlak, w ana yun, c yun golgesi, C koyu yun golgesi (alt sacak), f yuz (acik ten),
 * F yuz golgesi, k kulak, n burun, l yakin bacak, L uzak bacak, h toynak, e goz. */
const palet = {
  W: '#fffbf0', w: '#f2e9d4', c: '#d9cbae', C: '#b9a78a',
  f: '#eac6a4', F: '#cf9f7e', k: '#b98466', n: '#8e5a4e',
  l: '#d6a988', L: '#a97c62', h: '#5e4444', e: INK,
};

/* YAN (saga bakar; sol bunun aynasi): ust kenari topak topak yun, onde yundan tasan kafa
 * (tepesinde yun percemi, arkasinda kulak), altta sacakli yun kenari. */
const YAN_GOVDE = [
  '...wWw.wWw...wWw..',
  '..wWWwwWWwwkkffff.',
  '.wWWwWWwWWwkkffeff',
  'wwWwwwwwwwwwFffffn',
  'wwwwWwwwwWwwwFffFF',
  '.wwwwwwwwwwwwcFFF.',
  '.cwwcwwcwwcwc.....',
  '..cCccCccCcc......',
  '...C.CC.CC........',
];
const YAN_BOS = '..................';
const YAN_BACAK = '...Ll....Ll.......';                // uzak arka, yakin arka, uzak on, yakin on
const YAN_DURAN = [...YAN_GOVDE, YAN_BACAK, YAN_BACAK, YAN_BACAK, '...hh....hh.......'];
const YAN_ADIM_1 = [YAN_BOS, ...YAN_GOVDE, YAN_BACAK, '....l...L..l......', '....h...h..h......'];
const YAN_ADIM_3 = [YAN_BOS, ...YAN_GOVDE, YAN_BACAK, '..L..l....l.......', '..h..h....h.......'];

/* ASAGI (yuz bize): tepede yun percemi, kulaklar yanlara tasar, burun yunun altina iner. */
const ON_GOVDE = [
  '....wWwWw....',
  '..wwWWwWWww..',
  '.wWWwWwWwWWw.',
  'kkkfwwWwwfkkk',
  '.kkfefffefkk.',
  'wwwfffffffwww',
  '.wWFfffffFWw.',
  'wcwcFfffFcwcw',
  '.ccc.FnF.ccc.',
];
/* YUKARI (sirt bize): bas arkasi yunlu, kulaklar yanlara, altta kuyruk puskulu tasar. */
const ARKA_GOVDE = [
  '....wWwWw....',
  '..wwWWwWWww..',
  '.wWWwWwWwWWw.',
  'kkkwWwwwWwkkk',
  '.kkwwWwWwwkk.',
  'wwwWwwwwwWwww',
  '.wwwwwcwwwww.',
  'wcwcwcwcwcwcw',
  '.ccc.cWc.ccc.',
];
const ON_BOS = '.............';
const ON_BACAK = '...l.....l...';
/** Asagi/yukari bakisin dort karesi: duran, adim (sol bacak kalkik), duran, adim (sag kalkik). */
const onArkaKareleri = (govde) => [
  [...govde, ON_BACAK, ON_BACAK, ON_BACAK, '...h.....h...'],
  [ON_BOS, ...govde, ON_BACAK, '...h.....l...', '.........h...'],
  [...govde, ON_BACAK, ON_BACAK, ON_BACAK, '...h.....h...'],
  [ON_BOS, ...govde, ON_BACAK, '...l.....h...', '...h.........'],
];

export const koyun = {
  ad: 'sheep',
  hucre: { en: 24, boy: 16 },
  palet,
  belge: [
    'koyun (Meadowbrook): kabarik krem yun (dama golgeli); kafa ve bacaklar yundan tasar,',
    '  kafa acik ten rengi (koyu kafa gece zeminle birlesiyordu)',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 adim, govde 1 px iner;',
    '  yan bakista capraz bacak ciftleri one/arkaya (1 ve 3 birbirinin tersi),',
    '  asagi/yukari bakista bir bacak 1 px kisa (1 solda, 3 sagda)',
    'les: yan yatmis, bacaklar disarida, goz kapali',
  ],
  gorunus: {
    asagi: onArkaKareleri(ON_GOVDE),
    yan: [YAN_DURAN, YAN_ADIM_1, YAN_DURAN, YAN_ADIM_3],
    yukari: onArkaKareleri(ARKA_GOVDE),
  },
  // LES: yan yatmis, yun basik, bacaklar karindan disari acik, goz kapali cizgi (ee)
  olu: [
    '...wWw.wWw.wWw........',
    '.wwWWwwWWwwWWwwk......',
    'wwWwwwWwwwwWwwkkfff...',
    'wwwwwwwwwwwwwwkFfffff.',
    'wcwwwcwwwcwwwwcFeefffn',
    '.cCcCcCcCcCcCc.FFFFF..',
    '.lL..lL...lL..lL......',
    'hh..hh.....hh..hh.....',
  ],
  golge: { en: 16, boy: 4 },
};
