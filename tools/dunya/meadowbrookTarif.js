/**
 * tools/dunya/meadowbrookTarif.js
 * ---------------------------------------------------------------------------
 * YENI MEADOWBROOK TARIFI (64x48 karo) - tools/gen-meadowbrook.js buradan kurar.
 * Spec 7.1 yerlesimi; kesin sayilar burada. Kullanici sonra Tiled'da degistirir
 * (o zaman bu dosya degil harita kaynaktir - bkz. docs/CONTENT.md bolum 42).
 *
 * KOORDINATLAR karo (tx, ty). Ayak noktasi = resmin alt-ortasi:
 *   bina   (tx*16+8, ty*16+8): duvar tabani karo sinirina oturur, kapi esigi ayak
 *          karesinde kalir (yurunur) - oyuncu kapiya dayanir
 *   spawn  (tx*16+8, ty*16+12): carpisma kutusu tek karoda kalir
 *   sus    kati olanin tabaninin ortasi karonun ortasinda; digerleri karo icinde
 *          hash ile kaydirilir
 * KOSE HARITASI kose biriminde: (x, y) koseleri karo (x, y)'nin sol ust kosesi;
 * yatay yol y = r + 0.5 cizgisi -> koseler r, r+1 -> karo satiri r tam yol.
 *
 * Deterministik: rastgelelik yok, her sey hash(x, y, tohum).
 * ---------------------------------------------------------------------------
 */
import { hash, gurultu } from './firca.js';
import { parseTaban, tabanHucreleri } from '../../shared/nesne.js';

export const GEN = 64, YUK = 48;
const TS = 16;

/* ==========================================================================
 * 1) BINALAR, KAPILAR, KIRALIKLAR, TEZGAHLAR, BASLANGIC
 * ========================================================================== */

/** Bina karosu ve ayak karesi. Kapi zonunun building'i karonun 'bina' ozelliginden. */
export const BINALAR = [
  { ad: 'bina_kale', tx: 30, ty: 15, etiket: 'Kale' },
  { ad: 'bina_tohumcu', tx: 9, ty: 14, etiket: 'Tohumcu' },
  { ad: 'bina_bakkal', tx: 9, ty: 22, etiket: 'Bakkal' },
  { ad: 'bina_bati_dukkan', tx: 9, ty: 30, etiket: 'Batı Dükkânı' },
  { ad: 'bina_han', tx: 46, ty: 14, etiket: 'Han' },
  { ad: 'bina_demirci', tx: 46, ty: 22, etiket: 'Demirci' },
  { ad: 'bina_asevi', tx: 46, ty: 30, etiket: 'Aşevi' },
  { ad: 'bina_kasap', tx: 16, ty: 39, etiket: 'Kasap' },
  { ad: 'bina_guney_atolye', tx: 30, ty: 39, etiket: 'Güney Atölyesi' },
  { ad: 'bina_dogu_dukkan', tx: 44, ty: 39, etiket: 'Doğu Dükkânı' },
];

/** Kiralik binalar (tabela = kapi + (-16, 16) px). Adlar ve ozellikler bugunku haritadakiyle AYNI. */
export const KIRALIKLAR = [
  { ad: 'kiralik_bati', bina: 'rent_west', tier: 'merkez', etiket: 'Batı Dükkânı' },
  { ad: 'kiralik_dogu', bina: 'rent_east', tier: 'cevre', etiket: 'Doğu Dükkânı' },
  { ad: 'kiralik_guney', bina: 'rent_south', tier: 'cevre', etiket: 'Güney Atölyesi' },
];

/** Pazar tezgahlari (ayak = spawn kurali). */
export const TEZGAHLAR = [
  { ad: 'pazar_01', tx: 26, ty: 20, yon: 'down' },
  { ad: 'pazar_02', tx: 34, ty: 20, yon: 'down' },
  { ad: 'pazar_03', tx: 26, ty: 26, yon: 'up' },
  { ad: 'pazar_04', tx: 34, ty: 26, yon: 'up' },
];

/** Oyuncunun dogdugu yer (karonun ortasi) - kuyunun hemen guneyi. */
export const BASLANGIC = { tx: 30, ty: 23 };

/** Kasabanin guvenli bolgesi (karo dikdortgeni): meydan + binalar. */
export const GUVENLI = { x0: 4, y0: 7, x1: 52, y1: 41 };

/* ==========================================================================
 * 2) ZEMIN: meydan, yollar, dere, gol, agil
 * ========================================================================== */

/** Meydan: kose dikdortgeni (uclar dahil) -> karo x 23-37, y 16-28 tam yol. */
export const MEYDAN = { x0: 23, y0: 16, x1: 38, y1: 29 };

/**
 * Yollar: kose biriminde cokgen cizgiler. Cizgiye `yari` kadar yakin her kose yol.
 * Bina onu yollari kapinin bir alt karesinden gecer (yolun ust kenari = bina resminin alti).
 */
export const YOLLAR = [
  { ad: 'bati yolu (Bakkal onu)', yari: 0.55, n: [[0, 23.5], [23, 23.5]] },
  { ad: 'kuzey sokak (Tohumcu onu)', yari: 0.55, n: [[8, 15.5], [23, 15.5]] },
  { ad: 'kuzey sokak (Han onu) ve dogu yolu', yari: 0.55, n: [[38, 15.5], [50, 15.5], [53.5, 19.5], [64, 19.5]] },
  { ad: 'kuzey yolu', yari: 0.55, n: [[40.5, 0], [40.5, 15.5]] },
  { ad: 'Demirci sokagi', yari: 0.55, n: [[38, 23.5], [48, 23.5]] },
  { ad: 'Asevi sokagi', yari: 0.55, n: [[38, 31.5], [48, 31.5]] },
  { ad: 'Bati Dukkani yolu', yari: 0.55, n: [[10.5, 31], [10.5, 40.5]] },
  { ad: 'guney yolu', yari: 0.55, n: [[37.5, 29], [37.5, 48]] },
  { ad: 'guney sokak (agil kapisina kadar)', yari: 0.55, n: [[10, 40.5], [51, 40.5]] },
];

/** Dere: kose satiri y -> su sutununun soldaki kosesi (kuzey kenarindan gole iner). */
export const DERE = [57, 57, 57, 56, 56, 56, 56, 56, 57, 57, 56, 56, 56, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55];
/** Gol (kose biriminde elips). Esikler taslakla ayni: derin < 0.24 < sig < 0.62 < kum < 1.15. */
export const GOL = { x: 56, y: 27, rx: 6, ry: 4 };
export const golDeger = (x, y) => ((x - GOL.x) / GOL.rx) ** 2 + ((y - GOL.y) / GOL.ry) ** 2;
/** Kopru: dogu yolu dereyi bu karo satirinda gecer. */
export const KOPRU_SATIR = 19;

// === CANLI YERLERI (3. alt parca) ===
/**
 * `canli` katmaninin nesneleri (dunya pikseli): ordek yolu, balik, dere, kus alani.
 * Gol ve dereden turetilir; uretec bunlari Tiled nesnesine cevirir.
 *   elips : { ad: 'ordek_yolu' | 'balik', sekil: 'elips', cx, cy, rx, ry, hiz }
 *   cizgi : { ad: 'dere', sekil: 'cizgi', noktalar: [{ x, y }] }   (akis noktalarin sirasiyla)
 *   alan  : { ad: 'kus_alani', sekil: 'alan', x, y, w, h, sayi }   (karo dikdortgeni, ucu dahil)
 */
function canliYerleri() {
  const gx = GOL.x * TS, gy = GOL.y * TS;
  const yerler = [{ ad: 'ordek_yolu', sekil: 'elips', cx: gx, cy: gy, rx: 56, ry: 30, hiz: 0.13 }];

  yerler.push({ ad: 'balik', sekil: 'elips', cx: gx - 16, cy: gy + 8, rx: 36, ry: 14, hiz: 0.35 });
  yerler.push({ ad: 'balik', sekil: 'elips', cx: gx + 14, cy: gy - 7, rx: 28, ry: 10, hiz: -0.5 });
  // derede balik: satir araligi boyunca dere sutunu sabit olmali (elips dik, tek karo genisliginde)
  for (const [[s0, s1], hiz] of [[[3, 7], 0.6], [[13, 17], -0.45]]) {
    const sutunlar = new Set(DERE.slice(s0, s1 + 1));
    if (sutunlar.size !== 1) {
      throw new Error(`Dere balığı: satır aralığı ${s0}-${s1} içinde dere sütunu sabit değil (${[...sutunlar].join(', ')}) - aralığı değiştir`);
    }
    yerler.push({ ad: 'balik', sekil: 'elips', cx: DERE[s0] * TS + 8, cy: ((s0 + s1) / 2) * TS, rx: 4, ry: (s1 - s0) * 8 - 8, hiz });
  }

  // dere: her kose satiri icin (su sutunu ortasi, satir ustu); ayni dogrultudaki ara noktalar atilir
  const ham = DERE.map((c, r) => ({ x: c * TS + 8, y: r * TS }));
  const noktalar = ham.filter((p, i) => {
    if (i === 0 || i === ham.length - 1) return true;
    const a = ham[i - 1], b = ham[i + 1];
    return (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x) !== 0;
  });
  yerler.push({ ad: 'dere', sekil: 'cizgi', noktalar });

  // kus alanlari: guney cayiri (canavar spawnlari) bilerek disarida
  for (const [x0, y0, x1, y1, sayi] of [[23, 30, 36, 34, 4], [13, 8, 21, 12, 3], [3, 36, 9, 41, 3]]) {
    yerler.push({ ad: 'kus_alani', sekil: 'alan', x: x0 * TS, y: y0 * TS, w: (x1 - x0 + 1) * TS, h: (y1 - y0 + 1) * TS, sayi });
  }
  return yerler;
}
export const CANLI_YERLERI = canliYerleri();
// === /CANLI YERLERI ===

/** Agil: cit halkasinin karolari (dahil); bati citinde kapi boslugu (satirlar). */
export const AGIL = { x0: 50, y0: 36, x1: 61, y1: 44, kapi: [40, 41] };

/** Kapali yollar: yol harita kenarina gider; bariyer + devrik kutuk (karo). */
export const KAPALI_YOLLAR = [
  { ad: 'bati', bariyer: [1, 23], devrik: [2, 22] },
  { ad: 'kuzey', bariyer: [40, 1], devrik: [39, 2] },
  { ad: 'guney', bariyer: [37, 46], devrik: [36, 45] },
  { ad: 'dogu', bariyer: [62, 19], devrik: [61, 18] },
];

/** Bir kosenin bir yol cizgisine uzakligi. */
function cizgiyeUzaklik(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

const yolKosesi = (x, y) => {
  if (x >= MEYDAN.x0 && x <= MEYDAN.x1 && y >= MEYDAN.y0 && y <= MEYDAN.y1) return true;
  return YOLLAR.some((yol) => yol.n.some((p, i) => i > 0 && cizgiyeUzaklik(x, y, yol.n[i - 1], p) <= yol.yari));
};

/** Kose harfi: g cim, a acik cim, p yol, s kum, w sig su, d derin su (taslak kurali). */
function koseHarfi(x, y) {
  const g = golDeger(x, y);
  if (g < 0.24) return 'd';
  if (g < 0.62) return 'w';
  const c = y < DERE.length ? DERE[y] : null;
  if (c !== null && (x === c || x === c + 1)) return 'w';            // dere suyu yolu ve kumu keser
  if (g < 1.15) return 's';
  if (c !== null && (x === c - 1 || x === c + 2)) return 's';
  if (yolKosesi(x, y)) return 'p';
  if (x > AGIL.x0 && x <= AGIL.x1 && y > AGIL.y0 && y <= AGIL.y1) return 'a';   // agilin ici cignenmis
  if (gurultu(x, y, 64, 8, 17) > 0.58) return 'a';                    // acik cim lekeleri
  return 'g';
}

/** Kose haritasi ((YUK+1) x (GEN+1) harf). */
export function koseHaritasi() {
  return Array.from({ length: YUK + 1 }, (_, y) => Array.from({ length: GEN + 1 }, (_, x) => koseHarfi(x, y)));
}

/* ==========================================================================
 * 3) SPAWNLAR
 * ========================================================================== */

/** Sabit spawnlar: meydan istasyonlari, agil, guney cayiri. */
export const SABIT_SPAWNLAR = [
  { kind: 'station_well', tx: 30, ty: 21 },
  { kind: 'station_signpost', tx: 33, ty: 23 },
  { kind: 'station_workbench', tx: 24, ty: 23 },
  // agil: domuz 3, koyun 5 (yunun tek kaynagi)
  { kind: 'mob_pig', tx: 52, ty: 38 }, { kind: 'mob_pig', tx: 53, ty: 42 }, { kind: 'mob_pig', tx: 55, ty: 39 },
  { kind: 'mob_sheep', tx: 57, ty: 38 }, { kind: 'mob_sheep', tx: 59, ty: 40 }, { kind: 'mob_sheep', tx: 57, ty: 42 },
  { kind: 'mob_sheep', tx: 59, ty: 43 }, { kind: 'mob_sheep', tx: 55, ty: 43 },
  // guney cayiri: balcik 5, karga 3, kovan 1 (kapilardan uzak: gezinen canli kapi agzina basmasin)
  { kind: 'mob_slime', tx: 4, ty: 45 }, { kind: 'mob_slime', tx: 11, ty: 46 }, { kind: 'mob_slime', tx: 20, ty: 46 },
  { kind: 'mob_slime', tx: 27, ty: 46 }, { kind: 'mob_slime', tx: 33, ty: 45 },
  { kind: 'mob_crow', tx: 7, ty: 43 }, { kind: 'mob_crow', tx: 16, ty: 44 }, { kind: 'mob_crow', tx: 30, ty: 43 },
  { kind: 'hive_wild', tx: 24, ty: 45 },
];

/**
 * Orman kusagi (y 0-6, x 0-50): agaclar 1, 3, 5. satirlarda uc karo arayla kafeste
 * (kaynak agaclari kafesin bir kismi, kalanina sus agaci); kucuk kaynaklar
 * aradaki 2, 4, 6. satirlarda. Kuzey yolunun koridoru bos.
 */
export const ORMAN = { x0: 0, x1: 50, y0: 0, y1: 6, yolBosluk: [38, 43] };
export const ORMAN_AGAC = { tree_oak: 14, tree_birch: 8, tree_pine: 8 };
export const ORMAN_KUCUK = { bush_berry: 6, plant_fiber: 8, herb_patch: 6, hive_wild: 2 };

/** Adaylari hash sirasina dizer (deterministik karistirma). */
const hashSira = (adaylar, tohum) => adaylar
  .map((a) => ({ a, r: hash(a[0], a[1], tohum) })).sort((p, q) => p.r - q.r).map((p) => p.a);

/** Sayilari tam tutan tur dizisi, hash ile karistirilmis. */
function turDizisi(sayilar, tohum) {
  const dizi = Object.entries(sayilar).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => [k, i]));
  return dizi.map(([k, i]) => ({ k, r: hash(k.length * 31 + i, i, tohum) })).sort((a, b) => a.r - b.r).map((d) => d.k);
}

const ormanBos = (tx) => tx < ORMAN.yolBosluk[0] || tx > ORMAN.yolBosluk[1];

/** Orman agac kafesi: [tx, ty] listesi. */
function ormanKafesi() {
  const yer = [];
  for (const [ty, bas] of [[1, 1], [3, 2], [5, 0]]) {
    for (let tx = bas; tx <= ORMAN.x1; tx += 3) if (ormanBos(tx)) yer.push([tx, ty]);
  }
  return yer;
}

/** Orman spawnlari ve kafeste bos kalan agac yerleri (sus agaci icin). */
function ormanPlani() {
  const kafes = hashSira(ormanKafesi(), 43);
  const agaclar = turDizisi(ORMAN_AGAC, 41);
  const spawnlar = kafes.slice(0, agaclar.length).map(([tx, ty], i) => ({ kind: agaclar[i], tx, ty }));
  const susYeri = kafes.slice(agaclar.length);

  // Kucukler: 2, 4, 6. satirlarda; Kale'nin kuleleri (6. satir, x 24-36) bos
  const kucukYer = [];
  for (const [ty, bas] of [[2, 3], [4, 1], [6, 2]]) {
    for (let tx = bas; tx <= ORMAN.x1; tx += 3) {
      if (!ormanBos(tx) || (ty === 6 && tx >= 24 && tx <= 36)) continue;
      kucukYer.push([tx, ty]);
    }
  }
  const kucukler = turDizisi(ORMAN_KUCUK, 47);
  hashSira(kucukYer, 53).slice(0, kucukler.length).forEach(([tx, ty], i) => spawnlar.push({ kind: kucukler[i], tx, ty }));
  return { spawnlar, susYeri };
}

/** Spawnin ayak pikseli. */
export const spawnAyagi = (s) => ({ x: s.tx * TS + TS / 2, y: s.ty * TS + 12 });

/* ==========================================================================
 * 4) SUSLER
 * ========================================================================== */

/**
 * Elle konan susler: [ad, tx, ty, dx?, dy?]. Kati olanin tabani (tx, ty) karesinin
 * ortasina oturur; tabansizin ayagi karonun alt-ortasina yakin. dx/dy piksel kaydirma.
 */
export const SUSLER = [
  // --- fenerler (isik verir): yol kenarinda cimde; kuyunun iki yani dogus noktasini aydinlatir
  ['fener', 22, 16], ['fener', 38, 16], ['fener', 22, 29], ['fener', 38, 30],
  ['fener', 28, 22], ['fener', 32, 22],
  ['fener', 3, 22], ['fener', 14, 14], ['fener', 17, 22], ['fener', 12, 33],
  ['fener', 41, 6], ['fener', 39, 11], ['fener', 51, 14], ['fener', 59, 18],
  ['fener', 39, 24], ['fener', 42, 32], ['fener', 36, 34], ['fener', 13, 41],
  ['fener', 24, 41], ['fener', 36, 41], ['fener', 49, 39], ['fener', 38, 45],

  // --- meydan: banklar, ficilar, saksilar
  ['bank', 29, 27], ['bank', 31, 27], ['bank', 23, 25], ['bank', 37, 25],
  ['fici', 24, 20], ['fici', 36, 20], ['fici', 36, 21],
  ['saksi_m', 27, 15], ['saksi_k', 33, 15], ['saksi_k', 25, 15], ['saksi_m', 35, 15],
  ['posta', 36, 16],

  // --- bina onleri
  ['saksi_m', 7, 14], ['saksi_k', 11, 14],                     // Tohumcu
  ['saksi_k', 8, 22], ['saksi_m', 12, 22], ['fici', 13, 21],   // Bakkal
  ['saksi_m', 12, 30], ['fici', 6, 30],                         // Bati Dukkani
  ['fici', 50, 13], ['fici', 50, 14], ['odun', 43, 14],         // Han
  ['odun', 50, 21], ['fici', 51, 22], ['kutuk', 42, 21],        // Demirci
  ['fici', 49, 30], ['odun', 43, 30], ['saksi_k', 44, 30],      // Asevi
  ['saksi_m', 15, 39], ['fici', 20, 39],                        // Kasap
  ['odun', 34, 39], ['fici', 26, 39],                           // Guney Atolyesi
  ['saksi_k', 46, 39], ['saksi_m', 40, 39],                     // Dogu Dukkani
  ['camasir', 4, 12],                                           // Tohumcu'nun yani

  // --- agil: kapinin yaninda yem ficisi ve odun
  ['fici', 49, 42], ['odun', 48, 37],

  // --- gol kiyisi: bank, kaya, sogut
  ['bank', 50, 27], ['kaya_o', 51, 32], ['kaya_k', 61, 24], ['kaya_b', 63, 29],
  ['sogut', 49, 34], ['sogut', 62, 33],
];

/**
 * Basamak taslari [tx, ty, dx?]: dere ve gol kiyisinda yurunur gecit (yer nesnesi, kopuk halkali).
 * Taslar yurunur: carpismaOto taban karesini 0 yapar, yani su karesinde bile gecilir.
 * Dere uc satirda (4, 15, 22) derenin kati genisligi boyunca uc tasla gecilir; golde iskele.
 * Kare en az 2 su kosesi ('w'/'d') icermeli ve bos olmali.
 */
export const BASAMAKLAR = [
  [55, 4, -1], [56, 4, 1], [57, 4, 0],        // dere: ormanin dogusu
  [54, 15, 1], [55, 15, -1], [56, 15, 0],     // dere: kopru ile meydan yolu arasi
  [54, 22, 0], [55, 22, 1], [56, 22, -1],     // derenin gole dokuldugu yer
  [51, 26, 0], [52, 26, 1],                   // gol bati kiyisi: iskele, bankin onu
];

/** Kasaba ici sus agaclari [ad, tx, ty]: meydanin cevresi ve bina aralari. */
export const SUS_AGACLARI = [
  ['agac_pembe', 19, 18], ['agac_mese', 21, 25], ['agac_mese2', 21, 32], ['agac_pembe', 40, 27],
  ['agac_mese', 25, 32], ['agac_mese2', 33, 32], ['hus', 39, 35], ['agac_pembe', 22, 36],
  ['agac_mese', 5, 34], ['hus2', 54, 8], ['cam', 52, 4], ['agac_mese2', 38, 9],
];

/** Cicek bahceleri: cit halkasi (karo, dahil) ve alt kenarda kapi sutunu; ici cicek. */
export const BAHCELER = [
  { x0: 14, y0: 26, x1: 19, y1: 31, kapi: 16, cicek: ['papatya', 'cigdem', 'safran'] },
];

/** Agac kusaklari (karo dikdortgeni, dahil): orman disinda harita kenarlari. */
export const KUSAKLAR = [
  { x0: 0, y0: 7, x1: 2, y1: 47 },       // bati kenari
  { x0: 51, y0: 0, x1: 54, y1: 11 },     // ormanin dogusu, dereye kadar
  { x0: 59, y0: 0, x1: 63, y1: 16 },     // derenin dogusu
  { x0: 0, y0: 47, x1: 63, y1: 47, seyrek: true },   // guney kenari (cayir gorunsun)
  { x0: 48, y0: 45, x1: 63, y1: 47 },    // agilin alti
];
const KUSAK_AGAC = ['agac_mese', 'agac_mese2', 'agac_mese', 'cam', 'hus', 'hus2', 'agac_mese2', 'cam'];
const CICEK = ['papatya', 'cigdem', 'safran', 'karahindiba', 'karahindiba_s'];

/* ==========================================================================
 * 5) YERLESIM - her seyi piksel ayaklarla kurar
 * ========================================================================== */

/** Kati susun tabanini (tx, ty) karesinin ortasina oturtan ayak; tabansizlar karonun alt-ortasina yakin. */
function hizaliAyak(karo, tx, ty) {
  const t = parseTaban(karo.props.taban);
  if (!t) return { x: tx * TS + TS / 2, y: ty * TS + 14 };
  return { x: Math.round(tx * TS + TS / 2 - (t.dx + t.w / 2)), y: Math.round(ty * TS + TS / 2 - (t.dy + t.h / 2)) };
}

/** Bir nesnenin (ayak + karo) taban hucreleri. */
const hucreler = (karo, ayak) => tabanHucreleri({ x: ayak.x, y: ayak.y, tabanPx: parseTaban(karo.props.taban) });

/**
 * Yerlesimi kurar. karo(ad) -> { w, h, props } (meadow_nesne karosu).
 * Donen: { binalar, susler, spawnlar, kapilar, girisler, tezgahlar, kiraliklar, baslangic, guvenli }
 * (hepsi piksel; susler/binalar { ad, x, y } ayak noktasi).
 */
export function yerlesim(karo) {
  const k = koseHaritasi();
  const koseler = (tx, ty) => [k[ty][tx], k[ty][tx + 1], k[ty + 1][tx], k[ty + 1][tx + 1]];
  const icinde = (tx, ty) => tx >= 0 && ty >= 0 && tx < GEN && ty < YUK;
  const yolMu = (tx, ty) => koseler(tx, ty).some((c) => c === 'p');
  const tamYol = (tx, ty) => koseler(tx, ty).every((c) => c === 'p');
  const suMu = (tx, ty) => koseler(tx, ty).some((c) => c === 's' || c === 'w' || c === 'd');
  const tamSu = (tx, ty) => koseler(tx, ty).every((c) => c === 'w' || c === 'd');
  const sig = (tx, ty) => koseler(tx, ty).every((c) => c === 'w');

  // Isgal izgaralari: kati = carpismasi olan kare; ayrik = sus konmaz (bina, kapi, spawn...);
  // golge = kati sus konmaz (bina resminin cevresi, tezgah onu)
  const N = GEN * YUK;
  const kati = new Uint8Array(N), ayrik = new Uint8Array(N), golge = new Uint8Array(N);
  const isaret = (izgara, tx, ty) => { if (icinde(tx, ty)) izgara[ty * GEN + tx] = 1; };
  const var_ = (izgara, tx, ty) => icinde(tx, ty) && izgara[ty * GEN + tx] === 1;
  const alan = (izgara, x0, y0, x1, y1) => {
    for (let y = Math.floor(y0); y <= Math.floor(y1); y++) for (let x = Math.floor(x0); x <= Math.floor(x1); x++) isaret(izgara, x, y);
  };

  // --- binalar, kapilar, girisler, kiraliklar, tezgahlar, spawnlar
  const binalar = BINALAR.map((b) => ({ ad: b.ad, x: b.tx * TS + TS / 2, y: b.ty * TS + TS / 2, etiket: b.etiket }));
  const kapilar = [], girisler = [];
  for (const b of binalar) {
    const kb = karo(b.ad);
    const bina = kb.props.bina;
    const x = b.x - kb.w / 2 + Number(kb.props.kapiX), y = b.y - kb.h + Number(kb.props.kapiY);
    kapilar.push({ ad: `door_${bina}`, bina, x, y, etiket: b.etiket });
    girisler.push({ ad: `from_indoor_${bina}`, x, y: y + 24 });
    const [l, t, r, a] = [(b.x - kb.w / 2) / TS, (b.y - kb.h) / TS, (b.x + kb.w / 2 - 1) / TS, (b.y - 1) / TS];
    alan(ayrik, l, t, r, a);
    alan(golge, l - 1, t - 1, r + 1, a + 1);
    for (const [hx, hy] of hucreler(kb, b)) isaret(kati, hx, hy);
    alan(ayrik, x / TS - 1, y / TS, x / TS + 1, y / TS + 2);              // kapi agzi ve donus noktasi
  }
  const kiraliklar = KIRALIKLAR.map((r) => {
    const kapi = kapilar.find((q) => q.bina === r.bina);
    return { ...r, x: kapi.x - 16, y: kapi.y + 16 };
  });
  for (const r of kiraliklar) alan(ayrik, r.x / TS - 1, r.y / TS - 1, r.x / TS + 1, r.y / TS + 1);
  const tezgahlar = TEZGAHLAR.map((t) => ({ ...t, ...spawnAyagi(t) }));
  for (const t of TEZGAHLAR) {
    alan(ayrik, t.tx - 1, t.ty - 2, t.tx + 1, t.ty);
    alan(golge, t.tx - 2, t.ty - 3, t.tx + 2, t.ty + 2);
    alan(kati, t.tx - 1, t.ty, t.tx + 1, t.ty);
  }
  const plan = ormanPlani();
  const spawnListe = [...SABIT_SPAWNLAR, ...plan.spawnlar];
  const spawnlar = spawnListe.map((s) => ({ kind: s.kind, ...spawnAyagi(s) }));
  for (const s of spawnListe) {
    isaret(ayrik, s.tx, s.ty);
    isaret(kati, s.tx, s.ty);
    if (!s.kind.startsWith('mob_')) alan(golge, s.tx - 1, s.ty - 1, s.tx + 1, s.ty + 1);
  }
  alan(ayrik, BASLANGIC.tx - 1, BASLANGIC.ty - 1, BASLANGIC.tx + 1, BASLANGIC.ty + 1);
  alan(golge, AGIL.x0 - 1, AGIL.y0 - 1, AGIL.x1 + 1, AGIL.y1 + 1);
  alan(ayrik, AGIL.x0, AGIL.y0, AGIL.x1, AGIL.y1);

  const susler = [];
  /** Susu koyar; kati ise taban hucrelerini isaretler. */
  const koy = (ad, ayak) => {
    susler.push({ ad, x: ayak.x, y: ayak.y });
    const kr = karo(ad);
    if (kr.props.taban && !kr.props.yurunur) for (const [hx, hy] of hucreler(kr, ayak)) isaret(kati, hx, hy);
  };
  /** Kati susun (tx, ty)'ye konabilir mi: kare bos, sekiz komsusu katisiz, yol ve su degil. */
  const katiKonur = (tx, ty) => {
    if (!icinde(tx, ty) || var_(ayrik, tx, ty) || var_(golge, tx, ty) || yolMu(tx, ty) || suMu(tx, ty)) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (var_(kati, tx + dx, ty + dy)) return false;
    return true;
  };
  const katiKoy = (ad, tx, ty) => {
    if (!katiKonur(tx, ty)) return false;
    koy(ad, hizaliAyak(karo(ad), tx, ty));
    isaret(ayrik, tx, ty);
    return true;
  };
  /** Tabansiz sus: karo icinde hash ile kaydirilmis ayak. */
  const serbestKoy = (ad, tx, ty, tohum) => {
    const kr = karo(ad);
    const pay = Math.max(0, Math.floor((TS - Math.min(kr.w, TS)) / 2));
    const dx = Math.round((hash(tx, ty, tohum) - 0.5) * 2 * pay);
    const dy = Math.round(hash(tx, ty, tohum + 1) * 6);
    koy(ad, { x: tx * TS + TS / 2 + dx, y: ty * TS + 9 + dy });
    isaret(ayrik, tx, ty);
  };

  // --- yapilar: kapali yollar, kopru, agil citi, bahce citleri
  for (const y of KAPALI_YOLLAR) {
    koy('bariyer', hizaliAyak(karo('bariyer'), ...y.bariyer));
    koy('devrik', hizaliAyak(karo('devrik'), ...y.devrik));
    alan(ayrik, y.bariyer[0] - 1, y.bariyer[1] - 1, y.bariyer[0] + 1, y.bariyer[1] + 1);
    alan(ayrik, y.devrik[0] - 1, y.devrik[1], y.devrik[0] + 1, y.devrik[1]);
  }
  {
    const x = (DERE[KOPRU_SATIR] + 0.5) * TS, y = (KOPRU_SATIR + 1) * TS + 5;
    koy('kopru_arka', { x, y });
    koy('kopru_on', { x, y: y - 2 });
  }
  const citHalka = (x0, y0, x1, y1, bosluk) => {
    for (let tx = x0; tx <= x1; tx++) {
      if (!bosluk.ust?.includes(tx)) koy('cit', hizaliAyak(karo('cit'), tx, y0));
      if (!bosluk.alt?.includes(tx)) koy('cit', hizaliAyak(karo('cit'), tx, y1));
    }
    for (let ty = y0 + 1; ty < y1; ty++) {
      if (!bosluk.sol?.includes(ty)) koy('cit_dik', { x: x0 * TS + 2, y: ty * TS + 12 });
      if (!bosluk.sag?.includes(ty)) koy('cit_dik', { x: x1 * TS + 14, y: ty * TS + 12 });
    }
    alan(ayrik, x0, y0, x1, y1);
  };
  citHalka(AGIL.x0, AGIL.y0, AGIL.x1, AGIL.y1, { sol: AGIL.kapi });
  for (const b of BAHCELER) {
    citHalka(b.x0, b.y0, b.x1, b.y1, { alt: [b.kapi] });
    alan(golge, b.x0 - 1, b.y0 - 1, b.x1 + 1, b.y1 + 1);
    for (let ty = b.y0 + 1; ty < b.y1; ty++) {
      for (let tx = b.x0 + 1; tx < b.x1; tx++) {
        const ad = b.cicek[(ty - b.y0 - 1) % b.cicek.length];
        for (const [ox, oy] of [[-4, -3], [3, 1]]) koy(ad, { x: tx * TS + 8 + ox, y: ty * TS + 10 + oy });
      }
    }
  }

  // --- elle konan susler ve kasaba agaclari
  for (const [ad, tx, ty, dx = 0, dy = 0] of SUSLER) {
    const a = hizaliAyak(karo(ad), tx, ty);
    koy(ad, { x: a.x + dx, y: a.y + dy });
    isaret(ayrik, tx, ty);
  }
  for (const [ad, tx, ty] of SUS_AGACLARI) {
    if (!katiKoy(ad, tx, ty)) throw new Error(`SUS_AGACLARI: ${ad} (${tx},${ty}) konamadı - kare yol, su, bina cevresi ya da kati komsulu`);
  }
  for (const [tx, ty, dx = 0] of BASAMAKLAR) {
    if (!icinde(tx, ty) || koseler(tx, ty).filter((c) => c === 'w' || c === 'd').length < 2 || var_(ayrik, tx, ty)) {
      throw new Error(`BASAMAKLAR: (${tx},${ty}) konamadı - karede en az 2 su köşesi yok ya da kare dolu`);
    }
    koy('basamak', { x: tx * TS + TS / 2 + dx, y: ty * TS + 13 });
    isaret(ayrik, tx, ty);
  }

  // --- orman: kafesin bos yerleri sus agaci, aralara cali/kutuk/uzun ot/mantar
  plan.susYeri.forEach(([tx, ty], i) => katiKoy(KUSAK_AGAC[i % KUSAK_AGAC.length], tx, ty));
  for (let ty = ORMAN.y0; ty <= ORMAN.y1; ty++) {
    for (let tx = ORMAN.x0; tx <= ORMAN.x1; tx++) {
      if (!ormanBos(tx) || var_(ayrik, tx, ty)) continue;
      const r = hash(tx, ty, 61);
      if (r < 0.10) katiKoy(r < 0.06 ? 'cali' : 'kutuk', tx, ty);
      else if (r < 0.42 && !yolMu(tx, ty)) serbestKoy(r < 0.2 ? 'uzun_ot' : r < 0.3 ? 'uzun_ot2' : r < 0.33 ? 'mantar' : 'ot', tx, ty, 63);
    }
  }

  // --- kenar kusaklari: seyrek agac (iki karo arayla, hash kaydirmali)
  for (const ks of KUSAKLAR) {
    for (let ty = ks.y0; ty <= ks.y1; ty++) {
      for (let tx = ks.x0; tx <= ks.x1; tx++) {
        const r = hash(tx, ty, 71);
        if (r < (ks.seyrek ? 0.3 : 0.55)) katiKoy(KUSAK_AGAC[Math.floor(hash(tx, ty, 73) * KUSAK_AGAC.length)], tx, ty);
      }
    }
  }

  // --- gol ve dere kiyisi: kumda saz, sig suda nilufer
  for (let ty = 0; ty < YUK; ty++) {
    for (let tx = 0; tx < GEN; tx++) {
      if (var_(ayrik, tx, ty) || var_(kati, tx, ty)) continue;
      if (suMu(tx, ty) && !tamSu(tx, ty) && !yolMu(tx, ty) && hash(tx, ty, 81) < 0.35) serbestKoy('saz', tx, ty, 83);
      else if (sig(tx, ty) && golDeger(tx + 0.5, ty + 0.5) < 1 && hash(tx, ty, 85) < 0.3) serbestKoy('nilufer', tx, ty, 87);
    }
  }

  // --- cayir: kayalar, calilar (kati, seyrek) ve cicek/ot lekeleri (gurultuyle)
  for (let ty = 0; ty < YUK; ty++) {
    for (let tx = 0; tx < GEN; tx++) {
      if (var_(ayrik, tx, ty) || var_(kati, tx, ty) || yolMu(tx, ty) || suMu(tx, ty)) continue;
      const r = hash(tx, ty, 91);
      if (r < 0.025) { katiKoy(['kaya_k', 'kaya_o', 'cali', 'kaya_k', 'kutuk'][Math.floor(hash(tx, ty, 93) * 5)], tx, ty); continue; }
      const leke = gurultu(tx, ty, 64, 6, 95);
      if (leke > 0.6 && r < 0.55) serbestKoy(CICEK[Math.floor(hash(tx, ty, 97) * CICEK.length)], tx, ty, 99);
      else if (r < 0.16) serbestKoy(r < 0.08 ? 'ot' : r < 0.12 ? 'uzun_ot' : 'uzun_ot2', tx, ty, 101);
    }
  }

  // --- yol: seyrek cakil (yer nesnesi, carpismasiz)
  for (let ty = 0; ty < YUK; ty++) {
    for (let tx = 0; tx < GEN; tx++) {
      if (!tamYol(tx, ty) || var_(ayrik, tx, ty) || var_(kati, tx, ty)) continue;
      const r = hash(tx, ty, 111);
      if (r < 0.07) koy(['cakil1', 'cakil2', 'cakil3'][Math.floor(r / 0.07 * 3)], {
        x: tx * TS + 8 + Math.round((hash(tx, ty, 113) - 0.5) * 6), y: ty * TS + 10 + Math.round(hash(tx, ty, 115) * 4),
      });
    }
  }

  return {
    binalar, susler, spawnlar, kapilar, girisler, tezgahlar, kiraliklar,
    baslangic: { x: BASLANGIC.tx * TS + TS / 2, y: BASLANGIC.ty * TS + TS / 2 },
    guvenli: { x: GUVENLI.x0 * TS, y: GUVENLI.y0 * TS, w: (GUVENLI.x1 - GUVENLI.x0 + 1) * TS, h: (GUVENLI.y1 - GUVENLI.y0 + 1) * TS },
  };
}
