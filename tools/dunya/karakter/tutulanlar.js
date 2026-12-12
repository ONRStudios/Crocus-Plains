/**
 * tools/dunya/karakter/tutulanlar.js
 * ---------------------------------------------------------------------------
 * ELDE TUTULANLARIN CIZIMLERI (veri) - yerlestirme ve denetim tutulan.js'te.
 *
 * Her esya yon basina kucuk bir piksel izgarasidir (asagi, yukari, sag; sol = ayna(sag),
 * K2). Izgarada tek bir '+' TUTMA pikselidir: eldeCiz onu figurun el capasina oturtur ve
 * BOS birakir (alttaki el ya da eldiven gorunur). Hucre koordinatlari acik poz icindir;
 * adimda el 1 px indigi icin esya da iner (bu yuzden acik pozda en alt satir 30).
 *
 * Harfler: k anahat (INK), + tutma pikseli (bos), . bos; digerleri esyanin paletinden.
 *
 *   esya: { el: 'elAna' | 'elYan', renk, asagi, yukari, sag, kafayaGirmez?, kirp?, kabzaSerbest? }
 *     asagi/yukari/sag  izgara (satir dizisi) ya da kare -> izgara fonksiyonu
 *     kirp              istege bagli yon basina kirpma ({ asagi, yukari, yan }: 'yok' | 'siluet'
 *                       | 'kabza'); verilmeyen yon tutulan.js'teki varsayilani kullanir
 *     kabzaSerbest      true ise denetim tutma noktasinin ustunu ve altini aramaz
 *   Bu dosyadaki esyalarin hicbiri kirp/kabzaSerbest kullanmiyor: varsayilan kurallar
 *   (yan bakista uzak el siluetle, yukari bakista kabza disi siluetle kirpilir) yetiyor.
 * ---------------------------------------------------------------------------
 */

const ayna = (s) => [...s].reverse().join('');

/* --- paletler --------------------------------------------------------------- */
// K6 demir, acik -> koyu (alet basi notr demir)
const DEMIR = { 1: '#c2c6cc', 2: '#8a8f98', 3: '#5a5e66', 4: '#2b2d33' };
// K6 bakir, acik -> koyu (bakir bicak)
const BAKIR = { 1: '#e8a46a', 2: '#c0703f', 3: '#8a4b2c', 4: '#4a2a1c' };
// sap ahsabi (ikon paletinin mesesi): a acik, w ana, W koyu, X en koyu
const AHSAP = { a: '#d8a466', w: '#a8723f', W: '#7a4e2c', X: '#5a3820' };
// mesale: sargi (H), alev ozu (f) -> sari (F) -> turuncu (r) -> koyu turuncu (R)
const MESALE = { H: '#5a3820', f: '#fff4b8', F: '#ffd04a', r: '#f2892a', R: '#c8482a' };
// ikon paletinden: tas (cekic basi), ip/misina, samandira, mor kure, hus, yesil kristal
const TAS = { r: '#b0a89e', R: '#8a8178', q: '#66605a' };
const IP = { S: '#ece4cf' };
const KIRIS = { s: '#b9ab8c' };   // yay kirisi: misinadan soluk, govdeyi bastirmasin
const SAMANDIRA = { b: '#e04848' };
const MOR = { x: '#cdb6f2', Z: '#a283d8', z: '#6d55a3' };
const HUS = { v: '#f2ece2', V: '#c9c0b2', n: '#4a4552' };
const KRISTAL = { l: '#b4e486', L: '#6fb35a', d: '#3d7a3a' };

/* ==========================================================================
 * ESYALAR - izgaralar (hucre koordinatlari acik poz icindir; adimda hepsi 1 px iner).
 *
 * Asagi bakis: ana el ekranin solunda (x 10, y 28). Alet sapi 2:1 disa egik yukari
 *   cikar, basi kafanin solunda (x 2..9) durur; mesale yan elde (x 21) aynasi gibi saga.
 * Yukari bakis: asagi izgarasinin aynasi (ana el x 21, yan el x 10); govdenin onunde
 *   kalan sap kirpilir, bas govdenin yaninda gorunur.
 * Yan bakis (sag): ana el yakin el (x 16, y 28). Sap 1:1 one-yukari, cene hattinin
 *   1 px onunden gecer; alet basi yuzun onunde-ustunde (x 24..29, y 15..20). Mesale uzak
 *   elde (x 20, y 27): sapi cenenin onunden cikar, alevi yuzun onunde (x 22..24) - yakin
 *   eldeki alet (en ustte cizilir) alevin yalniz sag sutununu orter, alev yine gorunur.
 * ========================================================================== */

/* Asagi bakis ortak sap (hucre y 23..30): el x 10; ust ucu x 8'de basa baglanir. */
const SAP_ASAGI = [
  '.....kwk..',
  '.....kwk..',
  '......kw..',
  '......kw..',
  '.......kw.',
  '........+.',
  '.......kw.',
  '........k.',
];
/* Yan bakis ortak sap (hucre y 22..29): el x 16; cene hattina paralel 1:1. Govde
 * ustundeki sap anahatsiz (gomlek rengiyle ayrilir), disarida alt-on kenari INK. */
const SAP_SAG = [
  '.......wk......',
  '......wk.......',
  '.....wk........',
  '....w..........',
  '...w...........',
  '.ww............',
  '.+.............',
  'ww.............',
];

/* BALTA - agiz disa (asagi bakista sola, yan bakista one) bakar, arkada kisa topuz. */
const BALTA_ASAGI = [
  '..kkk.....',
  '.k112kk...',
  'k1123W3k..',
  'k1223W4k..',
  '.k23kwk...',
  '..kkkwk...',
  ...SAP_ASAGI,
];
const BALTA_SAG = [
  '..........kkk..',
  '.........k321k.',
  '.........kW211k',
  '.........kW321k',
  '.........kwk3k.',
  '........kwk.k..',
  '.......kwk.....',
  ...SAP_SAG,
];

/* KAZMA - sapin ucunda iki yana sarkan kavisli demir; disa bakan kol uzun. */
const KAZMA_ASAGI = [
  '..kkkk....',
  '.k1122k...',
  'k1kkkW3k..',
  '.k..kW3k..',
  '....kwk...',
  '....kwk...',
  '....kwk...',
  ...SAP_ASAGI,
];
const KAZMA_SAG = [
  '.........kkkkk.',
  '.........2W111k',
  '.........3Wkk2k',
  '.........kWk.k.',
  '.........kwk...',
  '........kwk....',
  '.......kwk.....',
  ...SAP_SAG,
];

/* CAPA - sapin ucundan dik inen yassi demir agiz. */
const CAPA_ASAGI = [
  '.kkkkkk...',
  'k1122Wk...',
  'k12kkWk...',
  'k12kkwk...',
  '.kk.kwk...',
  '....kwk...',
  ...SAP_ASAGI,
];
const CAPA_SAG = [
  '.........kkkk..',
  '.........kW22k.',
  '.........kWk1k.',
  '.........kWk1k.',
  '.........kwk2k.',
  '........kwk.k..',
  '.......kwk.....',
  ...SAP_SAG,
];

/* KILIC - capraz (1:1) duz bicak; kabza elde, siper elin ustunde capraz, topuz altinda.
 * Asagi bakista bicak kafanin solunda (x <= 9), yan bakista cene hattinin 1 px onunde:
 * hicbir hucrede kafa bolgesine girmez (modul denetler). */
const KILIC_ASAGI = [
  '.k..........',
  'k1k.........',
  '..12k.......',
  '...12k......',
  '....12k.....',
  '.....12k....',
  '......12k...',
  '.......12...',
  '........1.3.',
  '.........3..',
  '........3+..',
  '.........3..',
  '.........k..',
];
const KILIC_SAG = [
  '...........k..',
  '..........k1k.',
  '..........12k.',
  '.........12k..',
  '........12k...',
  '.......12k....',
  '......12k.....',
  '.....12k......',
  '..3.12........',
  '..33..........',
  '..+.3.........',
  '.33...........',
];

/* MESALE - yan elde; sap, katranli sargi (H), alev. Alevin ucu kare 1'de bir yana,
 * kare 3'te obur yana 1 px oynar (kare 0 ve 2 ayni: duran karakter kipirdamaz). */
const alevUcu = (orta, kare) => {
  const s = [...'.'.repeat(orta.length)];
  s[orta.indexOf('r') + (kare === 1 ? -1 : kare === 3 ? 1 : 0)] = 'r';
  return s.join('');
};
const MESALE_ASAGI = (kare) => [
  alevUcu('....r...', kare),
  '...rFr..',
  '...rfF..',
  '...rfr..',
  '...RFR..',
  '...kHk..',
  '...kHk..',
  '..kwk...',
  '..kwk...',
  '.kwk....',
  '..wk....',
  '.w......',
  '.+......',
  '.wk.....',
  '.k......',
];
const MESALE_SAG = (kare) => [
  alevUcu('.....r...', kare),
  '....rFr..',
  '....rfF..',
  '....rfr..',
  '....RFR..',
  '....kHk..',
  '....kHk..',
  '...kwk...',
  '...kwk...',
  '..kwk....',
  '..kwk....',
  '..w......',
  '..+......',
  '..w......',
];

/* OLTA - ince ahsap kamis 2:1 disa egik (asagi), yan bakista 1:1 one; ucundan 1 px misina
 * (S) sarkar, altinda kirmizi samandira (b). Sap elin altinda koyu sargi (X). */
const OLTA_ASAGI = [
  '.a.......',
  'S.a......',
  'S.a......',
  'S..w.....',
  'S..w.....',
  'S...w....',
  'S...w....',
  'S....w...',
  'S....w...',
  'b.....W..',
  '......W..',
  '.......W.',
  '.......W.',
  '........W',
  '........+',
  '........X',
  '........k',
];
const OLTA_SAG = [
  '............a.',
  '...........w.S',
  '..........w..S',
  '.........w...S',
  '........w....S',
  '.......W.....S',
  '......W......S',
  '.....W.......S',
  '....W........S',
  '...W.........b',
  '.WW...........',
  '.+............',
  '.X............',
  'k.............',
];

/* BICAK - kisa bakir bicak (K6 bakir): kabza elde, siper ustunde, bicak 1:1 disa-yukari. */
const BICAK_ASAGI = [
  '.k...',
  'k1k..',
  '.12k.',
  '..12.',
  '...34',
  '....+',
  '....W',
  '....k',
];
const BICAK_SAG = [
  '......k',
  '.....1k',
  '....12.',
  '...12k.',
  '.34k...',
  '.+.....',
  'WW.....',
  'k......',
];

/* TAS CEKIC - kisa sap, ucunda yassi tas (TAS); asagi bakista bas kafanin solunda. */
const CEKIC_ASAGI = [
  '.kkkkk...',
  'krrrrRk..',
  'krRRRqk..',
  '.kkkwkk..',
  '...kw....',
  '....kw...',
  '.....kw..',
  '......kw.',
  '.......+.',
  '......kw.',
  '.......k.',
];
const CEKIC_SAG = [
  '........kkk..',
  '.......krrRk.',
  '.......krRRqk',
  '........kRqk.',
  '.......wkkk..',
  '......wk.....',
  '.....wk......',
  '....w........',
  '...w.........',
  '.ww..........',
  '.+...........',
  'ww...........',
];

/* YAY - dikey (asagi/yukari bakis): govde (w) elde, kiris (S) disarida 1 px; uclar INK.
 * Kabza alt ucta: el kalcada, hucrenin altinda alt kola yer kalmaz. Yan bakista yay one
 * egik tutulur (dik yay yuzu orterdi): govde one-yukari, kiris onun altinda. */
const YAY_ASAGI = [
  '.k....',
  '.sW...',
  '.sW...',
  '.s.W..',
  '.s.W..',
  '.s.W..',
  '.s.W..',
  '..s.W.',
  '..s.W.',
  '..s.W.',
  '..s.W.',
  '..s..W',
  '..s..+',
  '...s.W',
  '....k.',
];
const YAY_SAG = [
  '...........Wk',
  '.........WWs.',
  '.......WW.s..',
  '......W..s...',
  '....WW..s....',
  '...W...s.....',
  '..W...s......',
  '.W...s.......',
  '.+..s........',
  '.W.s.........',
  '..k..........',
];

/* ASALAR - uzun dik sap, ust ucu kafanin ustune cikar (hucre icinde). Cirak asasi ahsap,
 * basinda ahsap pencelerin tuttugu mor kure; hus asa beyaz, benekli, basinda sivri yesil
 * kristal. Yan bakista 1:1 one egik (dik asa yuzu orterdi), bas yuzun onunde-ustunde. */
const asaSapi = (w, W) => [
  ...Array.from({ length: 15 }, () => `..k${w}...`),
  `...k${w}..`,
  `...k${w}..`,
  `...k${W}..`,
  `....k${W}.`,
  '.....+.',
  `....k${W}.`,
  '.....k.',
];
// hus kabugu: duzensiz aralikla birkac koyu benek (duzenli olsa kesik cizgi gibi okunur)
const benekli = (sap) => sap.map((s, i) => ([2, 7, 11].includes(i) ? s.replace('v', 'n') : s));
const CIRAK_ASAGI = [
  '..kkk..',
  '.kxZZk.',
  '.kZZzk.',
  '.kZzzk.',
  '.wkkkw.',
  '..wkw..',
  ...asaSapi('w', 'W'),
];
const HUS_ASAGI = [
  '...k...',
  '..klk..',
  '.klLdk.',
  '.kLLdk.',
  '.kLddk.',
  '..kdk..',
  ...benekli(asaSapi('v', 'V')),
];
/* Yan bakis asa sapi (hucre y 18..29, x 15..30): yukarida 'kwk', govde ustunde anahatsiz;
 * aletlerin sapi gibi cene hattinin 1 px onunden (x + y = 44) gecer. */
const asaSapiSag = (w, W) => [
  `..........k${w}k...`,
  `.........k${w}k....`,
  `........k${w}k.....`,
  `.......k${w}k......`,
  `.......${w}k.......`,
  `......${w}k........`,
  `.....${w}k.........`,
  `....${w}...........`,
  `...${w}............`,
  `.${W}${W}.............`,
  '.+..............',
  `${W}${W}..............`,
];
const CIRAK_SAG = [
  '...........kkk..',
  '..........kxZZk.',
  '..........kZZzk.',
  '..........kZzzk.',
  '..........wkkkw.',
  '...........wkw..',
  ...asaSapiSag('w', 'W'),
];
const HUS_SAG = [
  '............k...',
  '...........klk..',
  '..........klLdk.',
  '..........kLLdk.',
  '..........kLddk.',
  '...........kdk..',
  ...asaSapiSag('v', 'V').map((s, i) => (i === 1 || i === 3 ? s.replace('v', 'n') : s)),
];

/* KALKAN - yan elde; yuvarlak, el kalkanin ic kenarinda (tutma noktasi kenar pikseli).
 * Ahsap ve demir AYNI bicim (ayni alfa maskesi): R kenar, F/f yuz (ahsapta tahtalar),
 * B gobek, P gobek parlakligi; yukari bakista kalkanin arkasi (b arka yuz, H kayis).
 * Yan bakista uzak elde: govdenin arkasinda kalan kismi kirpilir, on kenari gorunur. */
const KALKAN_ASAGI = [
  '..kkk..',
  '.kRRRk.',
  'kRFfFRk',
  'kRfPfRk',
  'kRFBFRk',
  '+RFfFRk',
  'kRRRRRk',
  '.kkkkk.',
];
const KALKAN_YUKARI = [
  '..kkk..',
  '.kRRRk.',
  'kRbbbRk',
  'kRbHbRk',
  'kRbHbRk',
  'kRbbbR+',
  'kRRRRRk',
  '.kkkkk.',
];
const KALKAN_SAG = [
  '...kk..',
  '..kRRk.',
  '.kRFFRk',
  '.kRfPRk',
  '.kRFBRk',
  '.k+fFRk',
  '.kRFfRk',
  '..kRRk.',
  '...kk..',
];
const kalkan = (renk) => ({ el: 'elYan', renk, asagi: KALKAN_ASAGI, yukari: KALKAN_YUKARI, sag: KALKAN_SAG });

/* KOVA - yan elde; ahsap cita (A/w), demir cember (I), ustten su (8/9/0), demir kulp (j).
 * El kovanin ic duvarinda; kulp ustte kemer. */
const KOVA_ASAGI = [
  '..jjj..',
  '.j...j.',
  'kkkkkkk',
  'k89990k',
  'kIIIIIk',
  '+awawak',
  'kIIIIIk',
  '.kkkkk.',
];
const KOVA_SAG = [
  '...jjj.',
  '..j...j',
  '.kkkkkk',
  '.k8990k',
  '.+IIIIk',
  '.kawawk',
  '.kIIIIk',
  '..kkkk.',
];

/** Ana eldeki esya: yukari bakis asagi bakisin aynasi. */
const anaElde = (renk, asagi, sag, ek = {}) => ({ el: 'elAna', renk, asagi, yukari: asagi.map(ayna), sag, ...ek });

export const TUTULANLAR = {
  balta: anaElde({ ...DEMIR, ...AHSAP }, BALTA_ASAGI, BALTA_SAG),
  kazma: anaElde({ ...DEMIR, ...AHSAP }, KAZMA_ASAGI, KAZMA_SAG),
  capa: anaElde({ ...DEMIR, ...AHSAP }, CAPA_ASAGI, CAPA_SAG),
  kilic: anaElde(DEMIR, KILIC_ASAGI, KILIC_SAG, { kafayaGirmez: true }),
  mesale: { el: 'elYan', renk: { ...AHSAP, ...MESALE }, asagi: MESALE_ASAGI, yukari: (kare) => MESALE_ASAGI(kare).map(ayna), sag: MESALE_SAG },
  olta: anaElde({ ...AHSAP, ...IP, ...SAMANDIRA }, OLTA_ASAGI, OLTA_SAG),
  bicak: anaElde({ ...BAKIR, ...AHSAP }, BICAK_ASAGI, BICAK_SAG),
  cekic: anaElde({ ...TAS, ...AHSAP }, CEKIC_ASAGI, CEKIC_SAG),
  yay: anaElde({ ...AHSAP, ...KIRIS }, YAY_ASAGI, YAY_SAG),
  cirakAsasi: anaElde({ ...AHSAP, ...MOR }, CIRAK_ASAGI, CIRAK_SAG, { kafayaGirmez: true }),
  husAsa: anaElde({ ...HUS, ...KRISTAL }, HUS_ASAGI, HUS_SAG, { kafayaGirmez: true }),
  kalkanAhsap: kalkan({ R: AHSAP.W, F: AHSAP.a, f: AHSAP.w, B: AHSAP.X, P: AHSAP.W, b: AHSAP.w, H: AHSAP.X }),
  kalkanDemir: kalkan({ R: DEMIR[3], F: DEMIR[2], f: DEMIR[2], B: DEMIR[3], P: DEMIR[1], b: AHSAP.w, H: AHSAP.X }),
  kova: { el: 'elYan', renk: { ...AHSAP, I: DEMIR[2], j: DEMIR[3], 8: '#b0e0ff', 9: '#4a9ae0', 0: '#2a5a9a' },
    asagi: KOVA_ASAGI, yukari: KOVA_ASAGI.map(ayna), sag: KOVA_SAG },
};
