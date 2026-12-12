/**
 * tools/dunya/canavar/domuz.js
 * ---------------------------------------------------------------------------
 * EVCIL DOMUZ (mob_pig) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * K6: pembe, DISI YOK, burun one cikik, kivrik kuyruk - uzaktan yaban domuzundan (boar,
 * kahverengi, disli) ayrilsin. Cizim olcusu anahat dahil: yan 20x13, on/arka 14x13.
 * K3: kare 0 = 2 duruyor; 1 ve 3 adim, govde 1 px iner. Yan bakista capraz bacak ciftleri:
 * 1'de yakin on + uzak arka one (arka cift toplanir, on cift acilir), 3'te tersi. Asagi ve
 * yukari bakista adimda bir bacak 1 px kisa (kalkik): 1'de ekranin solundaki, 3'te sagdaki.
 * Hucre boyu 14 (K1 hedefi 16): duran kare 13 px, ust satir 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';

/* A isik, p ana pembe, P golge, D koyu golge (uzak bacak), S burun, o burun deligi ve
 * kuyruk kivrimi, k kulak, h toynak, t kuyruk (ana pembe; izgarada ayri okunsun), e goz. */
const palet = {
  A: '#fcd9d0', p: '#f2a9a1', P: '#d98a8c', D: '#b8697a',
  S: '#e98f96', o: '#8a4352', k: '#e07f88', h: '#7a4650', t: '#f2a9a1', e: INK,
};

/* YAN (saga bakar; sol bunun aynasi): solda kivrik kuyruk, ustte one dusen kulak. */
const YAN_GOVDE = [
  '.....AAAAA...kk...',
  '.t.AApppppAAkkA...',
  't.ApppppppppkppA..',
  '.tpppppppppppepp..',
  '.pppppppppppppppSS',
  '.PppppppppppppppSo',
  '.PPpppppppppppPPS.',
  '..PPPPPPPPPPPPP...',
];
const YAN_BACAK = '...DDPP...DDPP....';             // uzak arka, yakin arka, uzak on, yakin on
const YAN_BOS = '..................';
const YAN_DURAN = [...YAN_GOVDE, YAN_BACAK, YAN_BACAK, '...hhhh...hhhh....'];
const YAN_ADIM_1 = [YAN_BOS, ...YAN_GOVDE, YAN_BACAK, '....hh...hh..hh...'];
const YAN_ADIM_3 = [YAN_BOS, ...YAN_GOVDE, YAN_BACAK, '..hh..hh...hh.....'];

/* ASAGI (yuz bize): kulaklar ust koselerde, iri burun iki delikli. */
const ON_GOVDE = [
  '.kk......kk.',
  '.kkAAAAAAkk.',
  '..kppppppk..',
  '.ppeppppepp.',
  'pppSSSSSSppp',
  'PppSoSSoSppP',
  'PPpSSSSSSpPP',
  '.PPPPPPPPPP.',
];
/* YUKARI (sirt bize): kulak uclari ustte, sagrinin ortasinda kivrik kuyruk. */
const ARKA_GOVDE = [
  '..PP....PP..',
  '.AAAAAAAAAA.',
  'AppppppppppA',
  'ppppppoopppp',
  'pppppopopppp',
  'PpppppoppppP',
  'PPpppppppppP',
  '.PPPPPPPPPP.',
];
const ON_BOS = '............';
/** Asagi/yukari bakisin dort karesi: duran, adim (sol bacak kalkik), duran, adim (sag kalkik). */
const onArkaKareleri = (govde) => [
  [...govde, '..PP....PP..', '..PP....PP..', '..hh....hh..'],
  [ON_BOS, ...govde, '..hh....PP..', '........hh..'],
  [...govde, '..PP....PP..', '..PP....PP..', '..hh....hh..'],
  [ON_BOS, ...govde, '..PP....hh..', '..hh........'],
];

export const domuz = {
  ad: 'pig',
  hucre: { en: 24, boy: 14 },
  palet,
  belge: [
    'evcil domuz (Meadowbrook): pembe, disi yok, burun one cikik, kivrik kuyruk',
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
  // LES: yan yatmis, govde basik, bacaklar karindan disari, goz kapali cizgi (ee)
  olu: [
    '......AAAAA...kk....',
    '..t.AApppppAAkkApp..',
    '.t.Appppppppppkeepp.',
    '..ppppppppppppppppSS',
    '..PPPPPPPPPPPPPPPPSo',
    '.DP..DP.....PD..PD..',
    'hh..hh.......hh..hh.',
  ],
  golge: { en: 16, boy: 4 },
};
