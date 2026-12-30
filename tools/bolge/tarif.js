/**
 * tools/bolge/tarif.js
 * ---------------------------------------------------------------------------
 * ILK BUYUK BOLGENIN TARIFI (Meadowbrook, 768 x 672 karo): yalniz SAYILAR.
 * Kurallar arazi.js ve sinir.js'te, dosyayi tools/gen-bolge.js yazar.
 *
 * Kaynak, kullanicinin elle cizdigi harita. Ondan gelen sekiller (yol, nehir, gol,
 * doga, kat siniri, parsel, yer) FOTOGRAF PIKSELI ile yazilidir; foto() onlari karoya
 * cevirir. Sonradan yerlestirilen seyler (kasaba, gecit, selale, kumsal) dogrudan karo.
 * TARIF'in disariya verdigi her sayi KARO'dur.
 *
 * Spec: docs/superpowers/specs/2026-12-24-buyuk-bolge-arazi-design.md bolum 5.
 * ---------------------------------------------------------------------------
 */
const OLCEK = 768 / 1120;                       // fotograftaki harita 1120 px genis
const KUZEY_KESIK = 96;                         // cizimdeki dag seridi: harita kaya sinirinda baslar
const karo = ([x, y]) => [(x - 190) * OLCEK, (y - 230) * OLCEK - KUZEY_KESIK];
const foto = (...noktalar) => noktalar.map(karo);

/* ------------------------------------------------------------------ kat sinirlari */
const KUZEY_CIZGISI = [[100, 462], [300, 473], [370, 466], [408, 460], [442, 452], [520, 447], [560, 440], [640, 441], [684, 440], [760, 444], [820, 451], [874, 466], [905, 467], [945, 466], [1060, 464], [1130, 460], [1190, 441], [1400, 440]];
const GOL_CIZGISI = [[100, 642], [290, 643], [328, 644], [366, 646], [420, 648], [482, 651], [545, 652], [600, 626], [640, 603], [740, 573], [800, 565], [832, 556], [846, 538], [853, 506], [862, 486], [874, 466]];
const OVA_CIZGISI = [[560, 1500], [560, 1352], [530, 1290], [521, 1220], [522, 1184], [560, 1112], [640, 1040], [690, 962], [744, 924], [786, 908], [880, 902], [930, 916], [976, 929], [1030, 930], [1060, 924], [1112, 923], [1180, 914], [1240, 882], [1400, 840]];
const KUZEY_KOSE = [[1400, 0], [100, 0]];
const BIRLESME = 12;                            // KUZEY_CIZGISI'nin bu noktasindan sonra kasabanin kuzeyinde kat 3 ile 1 komsu

/* ------------------------------------------------------------------ kasaba */
const PARCA = { x: 546, y: 112, w: 64, h: 48 }; // bugunku Meadowbrook'un sol ustu ve boyu

/**
 * Cizimdeki noktasindan kayan yerler: no -> merkez, KARO. Magara kuzey ucurumunun dibine, yikik kopru
 * ve sig gecit nehrin ustune, iskele ve sandal kiyiya, durak tas yolun kenarina, mese ve tarla yolun
 * ustunden yanina, mezarligin kapisi patikanin ucuna. 34-36 fotografta yok: yolculuk duraklari, yalniz karosu var.
 */
const KAYAN_YERLER = { 1: [149, 17], 5: [531, 483], 10: [203, 145], 11: [144, 134], 21: [580, 262], 22: [676, 274], 23: [719, 372], 24: [300, 565], 33: [170, 256], 34: [322, 66], 35: [40, 330], 36: [722, 420] };
/** Yer adlari YALNIZ burada durur: haritaya ve M paneline yazilmaz (durak adlari haric). Merkezler tam sayi karo. */
const YERLER = [
  ['Mağara', 405, 418], ['Kamp', 510, 838], ['Terk edilmiş kule', 868, 962], ['Değirmen', 1068, 1062],
  ['Yıkık köprü', 990, 1048], ['Eski ev kalıntısı', 222, 690], ['Arı kovanları', 1250, 500], ['Eski iskelet', 332, 1066],
  ['Dev kafatası', 432, 1246], ['Dev meşe', 486, 588], ['Balıkçı iskelesi', 412, 566], ['Eski maden ocağı', 1006, 426],
  ['Oduncu kulübesi', 775, 462], ['Taş çember', 232, 520], ['Sınır taşı', 632, 408], ['Devrilmiş araba', 340, 812],
  ['Kurumuş kuyu', 398, 995], ['Kuru ağaç, kargalar', 255, 1200], ['Çoban ağılı', 690, 690], ['Yaban çiçeği tarlası', 800, 790],
  ['At arabası durağı', 1056, 752], ['Korkuluklu tarla', 1182, 782], ['Eski mezarlık', 1240, 912], ['Sığ geçit', 652, 1190],
  ['Ormandaki yıkık ev', 806, 1108], ['Demir damarı', 1086, 1236], ['Göldeki adacık', 592, 776], ['Yalnız mezar taşı', 760, 1290],
  ['Yarasalı kovuk', 1262, 1262], ['Eski çit ve bostan', 230, 1000], ['Avcı kampı', 690, 995], ['Devrilmiş dev ağaç', 786, 1008],
  ['Kıyıya vurmuş sandal', 446, 735], ['Dağ yolundaki durak'], ['Köy yolundaki durak'], ['Vadi yolundaki durak'],
].map(([ad, x, y], i) => { const [a, b] = KAYAN_YERLER[i + 1] ?? karo([x, y]); return { no: i + 1, ad, x: Math.round(a), y: Math.round(b) }; });

/**
 * Yerlerdeki ic mekan kapilari: `yer` numarali yerin dosyasindaki `cizim` nesnesi `sahne`nin kapisidir. Koordinat
 * yazilmaz: kapi cizimin ayagina konur, cizim yer dosyasinda tasininca onunla gider (gen-bolge.js icKapilari).
 */
export const IC_KAPILAR = [
  { yer: 1, cizim: 'magara_agzi', sahne: 'ic_magara_1', etiket: 'Mağara' },
];

export const TARIF = {
  W: 768, H: 672,
  parca: PARCA,
  yerler: YERLER,
  adacikNo: 27,

  /**
   * Yollar: `yari` genisligin yarisi (kose birimi). tur: 'toprak' ve 'sokak' surekli,
   * 'tas' ayri karo, 'patika' kesik kesik (kesik yeri de yurunur, engel konmaz).
   */
  yollar: [
    { ad: 'bati_yolu', tur: 'toprak', yari: 1.7, noktalar: foto([868, 540], [835, 522], [790, 519], [745, 506], [715, 482], [650, 475], [560, 486], [500, 492], [462, 478], [425, 452], [408, 428], [407, 393]) },
    { ad: 'dag_yolu', tur: 'toprak', yari: 1.7, noktalar: foto([650, 475], [664, 430], [698, 388], [718, 345], [728, 285], [732, 205]) },
    { ad: 'koy_yolu', tur: 'toprak', yari: 1.7, noktalar: foto([512, 492], [555, 530], [568, 575], [545, 620], [470, 660], [420, 680], [380, 695], [320, 725], [293, 746], [308, 790], [290, 840], [245, 862], [175, 878]) },
    { ad: 'vadi_yolu', tur: 'tas', yari: 2.2, noktalar: foto([1041, 622], [1048, 680], [1022, 760], [1020, 830], [1050, 895], [1110, 945], [1240, 990], [1335, 1008]) },
    { ad: 'patika_ova', tur: 'patika', yari: 1.2, noktalar: foto([1020, 812], [900, 858], [800, 880], [735, 888], [640, 868], [512, 850], [400, 828], [308, 800]) },
    { ad: 'patika_kule', tur: 'patika', yari: 1.2, noktalar: foto([1052, 898], [960, 930], [880, 958]) },
    { ad: 'patika_degirmen', tur: 'patika', yari: 1.2, noktalar: foto([1112, 948], [1088, 1000], [1062, 1052], [1010, 1062], [962, 1052]) },
    { ad: 'patika_maden', tur: 'patika', yari: 1.2, noktalar: foto([830, 518], [838, 482], [846, 448], [905, 438], [1000, 432]) },
    { ad: 'patika_gol', tur: 'patika', yari: 1.2, noktalar: foto([560, 555], [490, 582], [402, 572]) },
    { ad: 'patika_guney', tur: 'patika', yari: 1.2, noktalar: foto([505, 860], [470, 930], [400, 1000], [335, 1062], [360, 1160], [432, 1238], [540, 1205], [626, 1196], [720, 1190], [800, 1118], [900, 1180], [1080, 1232]) },
    { ad: 'patika_yikik', tur: 'patika', yari: 1.2, noktalar: foto([930, 1180], [965, 1092]) },
    { ad: 'patika_dogu', tur: 'patika', yari: 1.2, noktalar: foto([1024, 772], [1100, 790], [1180, 792], [1235, 850], [1238, 905]) },
    { ad: 'patika_kovan', tur: 'patika', yari: 1.2, noktalar: foto([1182, 792], [1226, 738], [1241, 640], [1239, 565], [1250, 512]) },
    { ad: 'patika_kalinti', tur: 'patika', yari: 1.2, noktalar: foto([320, 728], [260, 715], [225, 692]) },
    { ad: 'patika_avci', tur: 'patika', yari: 1.2, noktalar: foto([712, 884], [680, 930], [672, 965], [690, 1000], [740, 1010], [790, 1012]) },
    // Kasabanin sokaklari (karo). Parcaya bagli uclar parcanin kendi yolunun ortasinda biter.
    { ad: 'sokak_bati', tur: 'sokak', yari: 1.9, noktalar: [[461, 115], [468, 122], [474, 131], [488, 135], [504, 134], [524, 136], [538, 135.5], [546, 135.5]] },
    { ad: 'sokak_kuzey', tur: 'sokak', yari: 1.3, noktalar: [[505, 134], [509, 125], [519, 118], [534, 114], [549, 106], [566, 103], [579, 103], [586, 107], [586.5, 112]] },
    { ad: 'sokak_guney', tur: 'sokak', yari: 1.3, noktalar: [[511, 135], [514, 146], [522, 155], [536, 161], [556, 165], [572, 166], [583, 166]] },
    { ad: 'sokak_kapi', tur: 'sokak', yari: 1.9, noktalar: [[583.5, 160], [583.5, 166], [584, 175], [584, 179]] },
    { ad: 'sokak_dogu', tur: 'sokak', yari: 1.5, noktalar: [[610, 131.5], [620, 131], [634, 127], [647, 120], [660, 119]] },
    { ad: 'sokak_halka', tur: 'sokak', yari: 1.2, noktalar: [[625, 130], [637, 137], [646, 146], [641, 154], [624, 157], [607, 162], [594, 165], [584, 166]] },
  ],

  /* ---------------------------------------------------------------- su */
  nehir: { yari: 4.4, noktalar: foto([478, 372], [484, 436], [460, 480], [420, 505], [360, 522], [335, 560], [340, 612], [360, 650], [380, 694], [402, 735], [450, 757], [512, 762], [575, 780], [640, 806], [690, 846], [735, 888], [790, 945], [826, 1000]) },
  kollar: [
    { yari: 5.3, noktalar: foto([826, 1000], [800, 1030], [720, 1085], [652, 1150], [622, 1220], [636, 1290], [668, 1375]) },
    { yari: 5.3, noktalar: foto([826, 1000], [880, 1030], [960, 1070], [1040, 1098], [1120, 1114], [1330, 1142]) },
  ],
  goller: [[335, 560, 62, 48], [575, 782, 76, 46]].map(([x, y, a, b]) => [...karo([x, y]), a * OLCEK, b * OLCEK]),   // merkez, yaricaplar
  pinar: [603.5, 104.5, 5.5, 3.4],                                         // kasabanin deresi buradan dogar
  darYari: 2.9,                                                            // kopru ve selalede nehrin yarisi
  /** Genis kopru: yurunen 9 x 3 karonun ORTA karosu. */
  kopruler: [[185, 74], [130, 222], [373, 355]].map(([x, y]) => ({ x, y })),
  sigGecit: karo([626, 1196]),
  yikikKopru: karo([964, 1072]),                                          // gecilmez (tests/bolge.test.mjs 6.11)

  /* ---------------------------------------------------------------- kumsal */
  /** Adli kumsallar: [x, y, yaricap, merkezde eklenen en]. Taban ve gurultu arazi.js'te. */
  kumsallar: [[58, 70, 26, 6], [140, 150, 22, 7], [90, 178, 20, 5], [214, 205, 26, 7], [300, 206, 24, 6], [262, 232, 30, 8], [318, 170, 20, 5], [150, 215, 18, 4], [432, 440, 18, 5], [330, 520, 26, 5], [560, 455, 26, 5], [300, 600, 24, 5]],

  /* ---------------------------------------------------------------- katlar */
  /** Kat bolgeleri (cokgen); araziKur'un `kat` maskeleri bu sirada. Ic ice: 3 kuzey, 2 gol ormani ve koy yukseltisi, 1 ova, disi 0. */
  katlar: [
    { ad: 'kuzey', seviye: 3, sinir: foto(...KUZEY_CIZGISI, ...KUZEY_KOSE) },
    { ad: 'gol', seviye: 2, sinir: foto(...GOL_CIZGISI, ...KUZEY_CIZGISI.slice(BIRLESME), ...KUZEY_KOSE) },
    { ad: 'koy', seviye: 2, sinir: foto([100, 770], [290, 776], [326, 779], [352, 783], [374, 806], [384, 846], [370, 900], [300, 940], [100, 950]) },
    { ad: 'ova', seviye: 1, sinir: foto(...OVA_CIZGISI, [1400, 0], [0, 0], [0, 1500]) },
  ],
  katBirlesme: karo(GOL_CIZGISI.at(-1))[0],                                // bu x'ten doguda 'gol' siniri 'kuzey' siniriyla ayni
  /**
   * 12 gecit. (x, y): duvarin son YUKSEK kosesi; yuz: duvarin baktigi yon; gen: acik karo.
   * Acilan kareler ve orta nokta icin arazi.js gecitAcikligi().
   */
  gecitler: [
    { yol: 'bati_yolu', kat: 'gol', x: 451, y: 108, yuz: 'dogu', gen: 5, nesne: 'esik_dik5' },
    { yol: 'bati_yolu', kat: 'kuzey', x: 163, y: 58, yuz: 'guney', gen: 5, nesne: 'rampa5' },
    { yol: 'dag_yolu', kat: 'kuzey', x: 322, y: 48, yuz: 'guney', gen: 5, nesne: 'rampa5' },
    { yol: 'koy_yolu', kat: 'gol', x: 205, y: 193, yuz: 'guney', gen: 5, nesne: 'rampa5' },
    { yol: 'koy_yolu', kat: 'koy', x: 79, y: 279, yuz: 'kuzey', gen: 5, nesne: 'esik5' },
    { yol: 'vadi_yolu', kat: 'ova', x: 608, y: 380, yuz: 'guney', gen: 6, nesne: 'merdiven_tas' },
    { yol: 'patika_ova', kat: 'koy', x: 129, y: 310, yuz: 'dogu', gen: 4, nesne: 'esik_dik4' },
    { yol: 'patika_kule', kat: 'ova', x: 534, y: 382, yuz: 'guney', gen: 4, nesne: 'rampa4' },
    { yol: 'patika_maden', kat: 'kuzey', x: 446, y: 59, yuz: 'guney', gen: 4, nesne: 'rampa4' },
    { yol: 'patika_guney', kat: 'ova', x: 227, y: 577, yuz: 'dogu', gen: 4, nesne: 'esik_dik4' },
    { yol: 'patika_dogu', kat: 'ova', x: 720, y: 352, yuz: 'guney', gen: 4, nesne: 'rampa4' },
    { yol: 'patika_avci', kat: 'ova', x: 334, y: 421, yuz: 'guney', gen: 4, nesne: 'rampa4' },
  ],
  /** Nehrin guneye bakan duvari astigi uc yer; (x, y) gecitteki gibi, x nehrin ortasi. */
  selaleler: [{ kat: 'kuzey', x: 199, y: 55 }, { kat: 'gol', x: 115, y: 189 }, { kat: 'ova', x: 394, y: 375 }],

  /* ---------------------------------------------------------------- doga */
  orman: [
    foto([345, 470], [440, 440], [560, 415], [640, 430], [780, 430], [850, 470], [835, 540], [800, 575], [720, 590], [650, 600], [560, 640], [480, 670], [405, 680], [395, 650], [410, 600], [405, 520], [350, 505]),
    foto([180, 600], [270, 612], [325, 650], [335, 685], [260, 672], [180, 655]),
    foto([1170, 385], [1320, 375], [1320, 650], [1265, 650], [1232, 600], [1222, 480], [1170, 450]),
    foto([800, 893], [950, 900], [965, 1010], [905, 1022], [840, 985], [775, 925]),
    foto([640, 1000], [700, 950], [745, 935], [790, 985], [760, 1040], [690, 1075], [650, 1070]),
    foto([755, 1085], [820, 1035], [900, 1062], [940, 1100], [880, 1130], [780, 1135], [735, 1145]),
  ],
  bozkir: [
    foto([180, 735], [350, 728], [400, 772], [480, 780], [500, 850], [480, 905], [300, 912], [180, 912]),
    foto([180, 1000], [480, 1000], [640, 1015], [620, 1075], [565, 1140], [585, 1230], [610, 1360], [180, 1360]),
    foto([1135, 985], [1320, 965], [1320, 1100], [1180, 1098], [1120, 1060]),
  ],
  kayalik: [
    foto([180, 440], [340, 455], [345, 490], [290, 530], [268, 590], [180, 600]),
    foto([850, 380], [1160, 380], [1160, 452], [1000, 468], [855, 458]),
    foto([830, 1215], [990, 1145], [1160, 1150], [1320, 1170], [1320, 1360], [850, 1360]),
  ],

  /* ---------------------------------------------------------------- tehlike bolgeleri */
  /**
   * Canavarlarin ve kaynaklarin dagildigi on bolge (yasam.js; sayilar orada). duzey: 1 sakin, 2 dikkatli,
   * 3 tehlikeli, 4 en zor. doga: o bolgede noktalarin kondugu zemin (arazi.js DOGA). Cokgen disi "bolgesiz"dir.
   */
  tehlike: [
    { ad: 'Kuzey kayalığı', duzey: 1, doga: 'kayalik', sinir: [[455, 10], [667, 10], [660, 48], [620, 61], [540, 63], [478, 64], [452, 58]] },
    { ad: 'Çayır', duzey: 1, doga: 'cayir', sinir: [[440, 70], [686, 66], [706, 190], [712, 330], [560, 352], [410, 338], [345, 268], [330, 196], [398, 150], [440, 128]] },
    { ad: 'Kuzey ormanı', duzey: 2, doga: 'orman', sinir: [[105, 48], [440, 44], [440, 128], [398, 150], [300, 172], [205, 190], [150, 178], [150, 100]] },
    { ad: 'Doğu ormanı', duzey: 2, doga: 'orman', sinir: [[672, 10], [762, 10], [762, 186], [716, 186], [690, 66]] },
    { ad: 'Batı kayalığı', duzey: 2, doga: 'kayalik', sinir: [[10, 46], [98, 56], [98, 78], [60, 112], [58, 150], [10, 158]] },
    { ad: 'Kuzey bozkırı', duzey: 3, doga: 'bozkir', sinir: [[10, 250], [112, 246], [204, 282], [206, 330], [196, 368], [10, 372]] },
    { ad: 'Delta ormanı', duzey: 3, doga: 'orman', sinir: [[406, 362], [530, 368], [534, 440], [490, 450], [514, 498], [390, 522], [312, 478], [322, 420], [372, 388]] },
    { ad: 'Vadi bozkırı', duzey: 3, doga: 'bozkir', sinir: [[648, 420], [762, 404], [762, 500], [672, 500], [640, 478]] },
    { ad: 'Büyük bozkır', duzey: 4, doga: 'bozkir', sinir: [[10, 436], [312, 440], [288, 500], [260, 520], [282, 664], [10, 664]] },
    { ad: 'Güney kayalığı', duzey: 4, doga: 'kayalik', sinir: [[444, 576], [560, 540], [630, 530], [762, 544], [762, 664], [448, 664]] },
  ],

  /* ---------------------------------------------------------------- cicek ve canlilar */
  /** Adli cicek tarlalari [x, y, yaricap, tur]: yol boyunda gorulen yerler. Gerisi gurultudan cikar (bitki.js). */
  cicekTarlalari: [
    [462, 92, 13, 'cigdem'], [584, 252, 17, 'gelincik'], [546, 300, 18, 'lavanta'], [602, 326, 16, 'papatya'], [418, 288, 21, 'karisik'], [727, 88, 15, 'lavanta'],
    [268, 198, 17, 'gelincik'], [470, 322, 16, 'safran'], [322, 334, 17, 'kantaron'], [205, 388, 16, 'gelincik'], [452, 540, 17, 'papatya'], [660, 302, 15, 'kantaron'],
    [178, 24, 15, 'cigdem'], [342, 26, 15, 'papatya'], [688, 178, 14, 'safran'], [560, 408, 17, 'cigdem'], [350, 560, 16, 'lavanta'], [276, 278, 7, 'karisik'],
  ],
  /** Kucuk aycicegi obekleri [x, y, adet]. Az tutulur: gece her biri ayri isik gecisi ister. */
  aycicegiObekleri: [[680, 284, 9], [27, 431, 6], [733, 94, 5], [613, 298, 6], [246, 206, 5]],
  /** canli katmani (karo): ordekYolu ve balik [merkez x, y, yaricap x, y]; kusAlani [x, y, w, h, kus sayisi]. */
  canli: {
    ordekYolu: [[124, 132, 5, 2.4], [258, 305, 4.5, 2.1]],
    balik: [
      [128, 141, 2.4, 1.1], [120, 112, 2.4, 1], [66, 132, 2.2, 1.1], [100, 155, 2.6, 1],                       // kuzey golu
      [232, 268, 2.6, 1.1], [255, 254, 2.4, 1], [280, 262, 2.4, 1], [300, 289, 2.4, 1.1],                      // guney golu
      [200, 27, 1.3, 2.4], [169, 89, 1.8, 1.1], [109, 174, 1.2, 1.8], [119.5, 204.5, 1.5, 1.5], [190, 267, 2, 1.2], [330, 315, 1.8, 1.2],   // nehir
      [383, 475, 2, 1.4], [310, 546, 1.5, 2.2], [297, 597, 1.5, 2.4], [414, 456, 2, 1.4], [519, 476, 2.2, 1.4], [600, 503.5, 2.2, 1.4], [718, 521, 2.4, 1.3],
    ],
    kusAlani: [
      [533, 126, 11, 5, 3], [618, 134, 12, 7, 4], [552, 168, 13, 5, 3],                                       // kasaba
      [456, 96, 10, 6, 3], [580, 246, 10, 6, 4], [414, 284, 12, 7, 4], [262, 194, 10, 6, 3], [480, 326, 10, 6, 3], [318, 330, 10, 6, 3],
      [656, 298, 10, 6, 3], [448, 536, 10, 6, 3], [340, 22, 9, 6, 3],
    ],
  },

  /* ---------------------------------------------------------------- parseller */
  /** Arazi alaninin kenari, karo: doga, yol ve canlilar bu kareden uzak durur. */
  parselBoy: 20,
  /**
   * Her alan ust uste iki YATAY parseldir (20 x 9), aralarinda iki karo patika payi kalir.
   * Boy bilerek kucuk: 20 x 20'nin cevresi 76 cit ister, 20 x 9'unki 54 (sinir: data/buildables.json).
   */
  parselYarisi: { h: 9, ara: 2 },
  /** 22 alanin sol ust karosu. */
  parseller: foto([915, 500], [965, 488], [1012, 484], [1065, 484], [1120, 482], [1178, 488], [1205, 532], [1192, 604], [1192, 655], [862, 570], [870, 612], [868, 660], [915, 657], [965, 655], [1010, 651], [1084, 647], [1134, 641], [900, 706], [950, 702], [1000, 696], [1084, 706], [1134, 688])
    .map(([x, y]) => [Math.round(x) - 10, Math.round(y) - 10]),
  /**
   * Parsellerin adlari: once alanlarin UST yarilari `parseller` sirasinda, sonra ayni sirada ALT yarilari.
   * AD KALICI ANAHTARDIR: sahiplik veritabaninda ada yazilir (server/game/plots.js). Yayindan sonra ad
   * degistirilmez, bir ad baska yere verilmez. Parselin yeri degisebilir, sahibi onunla gider.
   */
  parselAdlari: ['Kuzey 1', 'Kuzey 2', 'Kuzey 3', 'Kuzey 4', 'Kuzey 5', 'Kuzey 6', 'Doğu 1', 'Doğu 2', 'Doğu 3', 'Batı 1', 'Batı 2', 'Batı 3',
    'Güney 1', 'Güney 2', 'Güney 3', 'Güney 4', 'Güney 5', 'Güney 6', 'Güney 7', 'Güney 8', 'Güney 9', 'Güney 10',
    'Kuzey 7', 'Kuzey 8', 'Kuzey 9', 'Kuzey 10', 'Kuzey 11', 'Kuzey 12', 'Doğu 4', 'Doğu 5', 'Doğu 6', 'Batı 4', 'Batı 5', 'Batı 6',
    'Güney 11', 'Güney 12', 'Güney 13', 'Güney 14', 'Güney 15', 'Güney 16', 'Güney 17', 'Güney 18', 'Güney 19', 'Güney 20'],

  /* ---------------------------------------------------------------- sinir ve cikislar */
  /**
   * Dis sinir, kose satiri sayisiyla. Kuzey ucurumun son yuksek kose satiri `kuzey`; yan ve
   * guney bantlar en az `enAz` kose kalin. Hicbir sinir karesi dis `enCok` karodan iceri girmez.
   */
  sinir: { kuzey: 7, taban: 6, enAz: 5, enCok: 12 },
  /** Nehrin ucurum yuzunden dogdugu yer: x nehrin ortasi, y ucurumun son yuksek kosesi. */
  dogus: { x: 198, y: 7 },
  /**
   * Sinirdan gecen uc yol. orta: yolun ortasi (kuzeyde x, yanlarda y); gen: acik karo sayisi.
   * Kapali: acikligi bariyer tutar, yaninda tabela durur.
   */
  cikislar: [
    { ad: 'daglarin_otesi', yol: 'dag_yolu', kenar: 'kuzey', orta: 354, gen: 6 },
    { ad: 'koy', yol: 'koy_yolu', kenar: 'bati', orta: 345, gen: 6 },
    { ad: 'vadi', yol: 'vadi_yolu', kenar: 'dogu', orta: 433, gen: 6 },
  ],

  /* ---------------------------------------------------------------- kasaba (acik yerlesim) */
  kasaba: {
    /** Kullanicinin cizimindeki girintili sekil: dogayi ayiklar, guvenli bolgeyi belirler; uzerine sur/cit konmaz. */
    sinir: [[485, 130], [490, 113], [511, 107], [532, 104], [545, 101], [562, 97], [580, 95], [598, 94], [617, 101], [634, 97], [646, 96], [665, 104], [673, 127], [670, 150], [646, 163], [618, 162], [604, 168], [592, 175], [576, 176], [563, 172], [545, 166], [524, 173], [497, 168], [486, 152]],
    /**
     * Sur PARCA PARCA; y her yerde surun oturdugu karo cizgisi. kule ve kapinin `sol`, `sag` sayisi: o yana
     * dizilen sur_yatay (2 karo) adedi. dikey [x, ilk y, son y, sagEk]: sagEk alt ucundan saga donen yatay adedi.
     * Batida ve doguda iki kule arasi acik giristir.
     */
    sur: {
      kapi: [584, 174, 5, 6],
      kule: [[487.25, 113, 0, 7], [487.25, 130, 0, 0], [487.25, 142, 0, 0], [597, 95, 4, 4], [672.75, 111, 5, 0], [672.75, 127, 0, 0], [672.75, 135, 0, 0], [672.75, 148, 5, 0]],
      dikey: [[486.5, 114, 128, 0], [486.5, 143, 154, 3], [602.5, 168, 174, 0], [673.5, 112, 125, 0], [673.5, 136, 146, 0]],
    },
    /** Evlerin ayak noktasi ve bahcenin yonu (1 sag, -1 sol). */
    evler: [[499, 127, -1], [521, 130, 1], [531, 108, -1], [504, 149, -1], [533, 153, 1], [513, 164, 1], [540, 123, -1], [621, 124, 1], [638, 118, -1], [654, 113, -1], [660, 130, -1], [632, 150, 1], [652, 157, 1], [616, 152, 1]],
    /** Citli insaat yerleri: [ad, orta x, alt y, genislik (cift), yukseklik]. */
    insaat: [['katedral', 661, 143, 14, 8], ['banka', 524, 148, 10, 7], ['postane', 512, 114, 10, 6]],
  },
};
