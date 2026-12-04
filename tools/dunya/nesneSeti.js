/**
 * tools/dunya/nesneSeti.js
 * ---------------------------------------------------------------------------
 * meadow_nesne karo setinin TABLOSU: hangi resim, kac kare, hangi Tiled ozellikleri,
 * hangi yuzey maskesi. Degerler onaylanan taslaktan (kaynak/gen.mjs) turetildi:
 *
 *   derinlik  siralama noktasi, ayaga gore (kulube 8, agaclar 4-6, saksi -4)
 *   taban     "dx,dy,w,h" px, ayak noktasina (resmin alt orta) gore carpisma kutusu
 *             - agaclar: govde, taslakta [x-4, z-6, x+4, z+1] ve z = y - derinlik
 *             - KATI tablosu: taslaktaki [oran, yukseklik] -> genislik = 2*round(W*oran)
 *             - kulube: taslaktaki engel dikdortgeni
 *             - kopru_arka: taslaktaki KOPRU_YOL ([x+2, y+10, x+68, y+24], resmin
 *               sol ustune gore) ayak noktasina cevrilmis hali
 *   engel     duvar (kulube), govde (agac, kuyu, posta, tabela), kalan alcak (fener dahil: kendi isigini kesmesin)
 *
 * Canlilar, efektler ve karakterler (kelebek, yaprak, ordek, karakter...) burada YOK;
 * 3. ve 4. alt parcalar ekler.
 * ---------------------------------------------------------------------------
 */
import * as N from './nesne.js';
import { renkKumesi } from './maske.js';

const memo = (f) => { let t = null; return () => t || (t = f()); };

// --- yuzey maskesi renk kumeleri (cizim kodundaki palet degerleri) ---
// kulube: cati kiremitleri (CATI paleti: 5 ton) TOP; pencere, kapi penceresi ve kapi yani
// fenerinin sicak cami ('#fff4c8' acik, '#f6d06a' sicak) EMIT.
const KULUBE_CATI = ['#5c2420', '#7e332b', '#a2483a', '#c3634a', '#dd8762'];
const CAM_ISIK = ['#fff4c8', '#f6d06a'];

const KATI = {
  kuyu: [0.42, 9], fici: [0.4, 5], odun: [0.45, 7], posta: [0.2, 3], fener: [0.2, 3], tabela: [0.15, 3], bank: [0.45, 5], devrik: [0.42, 7],
  kutuk: [0.35, 6], kaya_b: [0.42, 9], kaya_o: [0.42, 7], kaya_k: [0.4, 4], cit: [0.5, 4], cali: [0.4, 6], cali_bos: [0.4, 6], saksi_k: [0.3, 3], saksi_m: [0.3, 3],
};
const GOVDE_ENGEL = new Set(['kuyu', 'posta', 'tabela']);
const AGAC_DERINLIK = { cam: 4, hus: 4, hus2: 4, sogut: 6 };              // digerleri 6
const SAKSI_M = ['#8f6fc9', '#b9a0ec'];

// ad, cizim, kare, kisa etiketler
const TABLO = [
  ['kulube', () => N.kulube(), 1, 'bina'],
  ['agac_mese', () => N.agac('mese', 1), 3, 'agac'], ['agac_mese2', () => N.agac('mese', 2), 3, 'agac'], ['agac_pembe', () => N.agac('pembe', 3), 3, 'agac'],
  ['cam', () => N.cam(1), 3, 'agac'], ['hus', () => N.hus(1), 3, 'agac'], ['hus2', () => N.hus(4), 3, 'agac'], ['sogut', () => N.sogut(1), 3, 'agac'],
  ['camasir', () => N.camasir(), 3, 'camasir'],
  ['cit', () => N.cit(), 1], ['saksi_k', () => N.saksi(), 1], ['saksi_m', () => N.saksi(SAKSI_M), 1],
  ['odun', () => N.odun(), 1], ['fici', () => N.fici(), 1], ['kuyu', () => N.kuyu(), 1], ['posta', () => N.posta(), 1],
  ['fener', () => N.fener(), 1, 'fener'], ['tabela', () => N.tabela(), 1], ['bank', () => N.bank(), 1],
  ['devrik', () => N.devrikKutuk(), 1], ['kutuk', () => N.kutuk(), 1],
  ['kaya_b', () => N.kaya('b'), 1], ['kaya_o', () => N.kaya('o'), 1], ['kaya_k', () => N.kaya('k'), 1],
  ['cali', () => N.cali(true), 1], ['cali_bos', () => N.cali(false), 1], ['mantar', () => N.mantar(), 1],
  ['kopru_arka', () => N.kopruArka(), 1], ['kopru_on', () => N.kopruOn(), 1],
  ['ot', () => N.ot(), 3], ['papatya', () => N.papatya(), 3], ['cigdem', () => N.cigdem(), 3], ['safran', () => N.safran(), 3],
  ['karahindiba', () => N.karahindiba(true), 3], ['karahindiba_s', () => N.karahindiba(false), 3],
  ['cakil1', () => N.cakil(1), 1], ['cakil2', () => N.cakil(2), 1], ['cakil3', () => N.cakil(3), 1],
  ['nilufer', () => N.nilufer(), 1], ['basamak', () => N.basamak(), 2], ['saz', () => N.saz(), 3],
  ['uzun_ot', () => N.uzunOt(1), 3], ['uzun_ot2', () => N.uzunOt(7), 3],
];

const AGACLAR = new Set(['agac_mese', 'agac_mese2', 'agac_pembe', 'cam', 'hus', 'hus2', 'sogut']);
const CICEKLER = new Set(['papatya', 'cigdem', 'safran']);
const OTLAR = new Set(['ot', 'papatya', 'cigdem', 'safran', 'karahindiba', 'karahindiba_s', 'saz', 'uzun_ot', 'uzun_ot2']);
const YER = new Set(['cakil1', 'cakil2', 'cakil3', 'nilufer', 'basamak', 'kopru_arka']);

/** Tiled ozellik tipleri (adi verilmeyen string). */
export const OZELLIK_TIPI = {
  kare: 'int', kareMs: 'int', derinlik: 'int', isikY: 'int',
  soluk: 'bool', egilir: 'bool', uzunOt: 'bool', yuzey: 'bool', yer: 'bool', yurunur: 'bool',
};

function ozellikler(ad, W, H, kare) {
  const o = { kare };
  const agac = AGACLAR.has(ad);
  if (agac || ad === 'camasir') o.sallan = 'agac';
  else if (OTLAR.has(ad)) o.sallan = 'ot';
  if (kare > 1 && !o.sallan) o.kareMs = 200;
  if (ad === 'kulube') o.derinlik = 8;
  else if (agac) o.derinlik = AGAC_DERINLIK[ad] ?? 6;
  else if (ad === 'saksi_k' || ad === 'saksi_m') o.derinlik = -4;
  if (ad === 'kulube' || agac) o.soluk = true;
  if (CICEKLER.has(ad)) o.canli = 'kelebek';
  else if (ad === 'saz') o.canli = 'yusufcuk';
  else if (agac) o.canli = ad === 'agac_pembe' ? 'tac' : 'yaprak';
  else if (ad === 'karahindiba' || ad === 'karahindiba_s') o.canli = 'tohum';
  else if (ad === 'nilufer') o.canli = 'nilufer';
  if (OTLAR.has(ad)) o.egilir = true;
  if (ad === 'uzun_ot' || ad === 'uzun_ot2') o.uzunOt = true;
  if (ad === 'fener') { o.isik = 'lantern'; o.isikY = 32; }
  if (ad === 'kulube' || agac || ad === 'fener') o.yuzey = true;
  if (YER.has(ad)) o.yer = true;
  if (ad === 'kopru_arka') o.yurunur = true;

  // taban + engel
  if (ad === 'kulube') { o.taban = '-34,-34,68,27'; o.engel = 'duvar'; }
  else if (agac) { o.taban = `-4,${-(o.derinlik + 6)},8,7`; o.engel = 'govde'; }
  else if (ad === 'kopru_arka') {
    // taslak KOPRU_YOL = [x+2, y+10, x+68, y+24] (sol uste gore) -> ayak noktasi (W/2, H)
    o.taban = `${2 - W / 2},${10 - H},66,14`; o.engel = 'alcak';
  } else if (KATI[ad]) {
    const [f, h] = KATI[ad], yari = Math.round(W * f);
    o.taban = `${-yari},${-(h + 2)},${2 * yari},${h + 1}`;
    o.engel = GOVDE_ENGEL.has(ad) ? 'govde' : 'alcak';
  }
  return o;
}

const MASKE_AYAR = {
  bina: { ust: renkKumesi(KULUBE_CATI), isik: renkKumesi(CAM_ISIK) },
  fener: { isik: renkKumesi(CAM_ISIK) },
  agac: {},
};

/** NESNELER: [{ ad, ciz, kare, ozellik, maske?, maskeAyar? }] - ciz() bir kez cizilir ve onbellege alinir. */
export const NESNELER = TABLO.map(([ad, f, kare, tur]) => {
  const ciz = memo(f);
  const t = ciz();
  const W = t.w / kare;
  const girdi = { ad, ciz, kare, ozellik: ozellikler(ad, W, t.h, kare) };
  if (tur && tur !== 'camasir') { girdi.maske = tur; girdi.maskeAyar = MASKE_AYAR[tur]; }
  return girdi;
});

/**
 * Kalici kimlikler: eski tsj'deki ad -> id AYNEN kalir, yeni adlar en buyuk kimlikten
 * sonra siraya eklenir. (Kullanicinin Tiled'da koydugu nesneler, set buyuyunce kaymaz.)
 */
export function kimlikleriKoru(eskiTsj, adlar) {
  const harita = new Map();
  let enBuyuk = -1;
  for (const t of eskiTsj?.tiles || []) {
    if (typeof t.type !== 'string' || !Number.isInteger(t.id)) continue;
    harita.set(t.type, t.id);
    if (t.id > enBuyuk) enBuyuk = t.id;
  }
  for (const ad of adlar) if (!harita.has(ad)) harita.set(ad, ++enBuyuk);
  return harita;
}
