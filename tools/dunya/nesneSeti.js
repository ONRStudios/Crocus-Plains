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
 *             - binalar: bina.js duvar izi (duvar +-2 px, ust kenar duvar boyunun %35'i)
 *             - kopru_arka: taslaktaki KOPRU_YOL ([x+2, y+10, x+68, y+24], resmin
 *               sol ustune gore) ayak noktasina cevrilmis hali
 *   engel     duvar (kulube, binalar), govde (agac, kuyu, posta, tabela), kalan alcak (fener dahil: kendi isigini kesmesin)
 *
 * IC MEKAN esyalari (`ic_` onekli; cizimler ve tabanlar tools/dunya/icMekan.js): duvara
 * asililar (ic_raf, ic_pencere) ve yer ortuleri (ic_hali_k, ic_hali_b, ic_paspas; yer=true)
 * tabansiz; kalanlar IC_TABAN + alcak engel. ic_pencere cami ve ic_ocak alevi EMIT.
 *
 * Canlilar, efektler ve karakterler (kelebek, yaprak, ordek, karakter...) burada YOK;
 * 3. ve 4. alt parcalar ekler.
 * ---------------------------------------------------------------------------
 */
import * as N from './nesne.js';
import * as B from './bina.js';
import * as IM from './icMekan.js';
import { OCAK_ISIK } from './kaynak.js';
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
// bariyer ve cit_dik (yeni susler): tablodan taban, alcak engel
Object.assign(KATI, { bariyer: [0.45, 5], cit_dik: [0.15, 13] });
const GOVDE_ENGEL = new Set(['kuyu', 'posta', 'tabela']);
const AGAC_DERINLIK = { cam: 4, hus: 4, hus2: 4, sogut: 6 };              // digerleri 6
const SAKSI_M = ['#8f6fc9', '#b9a0ec'];

/**
 * BINALAR: ad -> { bina, tarif }. `bina` kapi zonunun building'i (bugunku adlar, data/ ve
 * haritadaki door_<bina> ile ayni); tarif bina.js bina() girdisi. Her binanin kendi karakteri:
 *   kale      iki kule, mor bayrak, kesme tas, kemerli cift kanat kapi, basamak, sancak
 *   han       iki kat (tas + kirisli siva), balkon, asili bira tabelasi, cati penceresi, ficilar
 *   demirci   koyu tas, kursun cati, acik ocak sundurmasi (kor isigi), buyuk baca, ors tabelasi, nal
 *   bakkal    sari siva, yesil-beyaz tente, mal dolu vitrin, camli kapi, mal sandiklari
 *   asevi     seftali siva, hardal cati, tugla baca, kapi yaninda ficilar, sogan dizileri, kase levhasi
 *   tohumcu   ahsap duvar, saman cati, cicekli pencereler, saksilar, tohum cuvallari, sarmasik
 *   kasap     beyaz siva, ahsap pul cati, kirmizi-beyaz tente, asili butlu vitrin, but tabelasi
 *   bati      sade dukkan: ahsap, mor cati, bos tabela tahtasi (kiraci adini bekler)
 *   dogu      sade dukkan: gok siva, turkuaz cati, mavi kapi ve kepenk, bos tabela
 *   atolye    eski dikey tahta, genis ahir kapisi, sundurmali odunluk, kutukte balta, soba borusu
 */
export const BINALAR = {
  bina_kale: { bina: 'town_hall', tarif: {
    gen: 176, yuk: 144, duvar: 'tas', cati: 'mavi', kat: 1, duvarX: [36, 140], duvarUst: 64, catiUst: 26, sacak: 6,
    kapi: { x: 88, gen: 22, tur: 'cift' },
    pencereler: [[56, 84, 'kemer'], [120, 84, 'kemer'], [56, 114, 'kemer'], [120, 114, 'kemer']],
    ekler: ['catikapak:88:30:saat', 'sancak', 'basamak', 'kuleler', 'fener:72:106', 'fener:104:106'],
  } },
  bina_han: { bina: 'lodge', tarif: {
    gen: 128, yuk: 112, duvar: 'tas', ustDuvar: 'siva', cati: 'yesil', kat: 2, duvarX: [18, 110],
    kapi: { x: 64, gen: 14 },
    pencereler: [[34, 88, 'kepenk'], [94, 88, 'kepenk'], [32, 54, 'kutu'], [96, 54, 'kutu'], [64, 60, 'balkonKapi']],
    baca: [92, 2, 'tugla', 18],
    ekler: ['catikapak:44:14', 'balkon:20', 'tabela:han:18:74:-1', 'ficilar:111:113/1', 'fener:76:84'],
  } },
  bina_demirci: { bina: 'smithy', tarif: {
    gen: 112, yuk: 96, duvar: 'tas', duvarRenk: 'koyu', cati: 'kursun', kat: 1, duvarX: [16, 72], sacak: 6,
    kapi: { x: 34, gen: 12, renk: 'koyu' },
    pencereler: [[57, 64, 'kucuk']],
    ekler: ['nal', 'ocak:72:108', 'tabela:ors:16:58:-1'],
  } },
  bina_bakkal: { bina: 'general_shop', tarif: {
    gen: 104, yuk: 92, duvar: 'siva', duvarRenk: 'sari', cati: 'kirmizi', kat: 1,
    kapi: { x: 70, gen: 12, tur: 'camli', renk: 'yesil' },
    pencereler: [[34, 66, 'vitrin:bakkal'], [84, 62, 'kucuk']],
    ekler: ['tente:yesil:15:77:47', 'sandiklar:18', 'fener:58:66'],
  } },
  bina_asevi: { bina: 'kitchen', tarif: {
    gen: 104, yuk: 96, duvar: 'siva', duvarRenk: 'seftali', cati: 'hardal', kat: 1,
    kapi: { x: 52, gen: 12, renk: 'kirmizi' },
    pencereler: [[26, 66, 'kepenk'], [78, 66, 'kepenk']],
    baca: [74, 6, 'tugla', 18],
    ekler: ['levha', 'sogan:42:62', 'ficilar:18:31:61'],
  } },
  bina_tohumcu: { bina: 'seed_shop', tarif: {
    gen: 96, yuk: 88, duvar: 'ahsap', cati: 'saman', kat: 1,
    kapi: { x: 48, gen: 12, renk: 'yesil' },
    pencereler: [[26, 56, 'kutu'], [70, 56, 'kutu']],
    ekler: ['sarmasik', 'levha:filiz', 'saksilar:15:27', 'cuvallar:58:70'],
  } },
  bina_kasap: { bina: 'butcher', tarif: {
    gen: 96, yuk: 88, duvar: 'siva', duvarRenk: 'beyaz', cati: 'kahve', kat: 1, duvarX: [12, 80],
    kapi: { x: 66, gen: 12, renk: 'kirmizi' },
    pencereler: [[33, 62, 'vitrin:kasap']],
    baca: [26, 2, 'tugla', 18],
    ekler: ['tente:kirmizi:15:52:44', 'tabela:but:80:50:1'],
  } },
  bina_bati_dukkan: { bina: 'rent_west', tarif: {
    gen: 88, yuk: 88, duvar: 'ahsap', cati: 'mor', kat: 1, duvarX: [12, 76],
    kapi: { x: 56, gen: 12 },
    pencereler: [[28, 60, 'kepenk']],
    baca: [26, 2, 'tas'],
    ekler: ['bosTabela:18:70:44'],
  } },
  bina_dogu_dukkan: { bina: 'rent_east', tarif: {
    gen: 88, yuk: 88, duvar: 'siva', duvarRenk: 'gok', cati: 'turkuaz', kat: 1, duvarX: [12, 76],
    kapi: { x: 32, gen: 12, renk: 'mavi' },
    pencereler: [[60, 60, 'kepenk']],
    ekler: ['bosTabela:18:70:44'],
  } },
  bina_guney_atolye: { bina: 'rent_south', tarif: {
    gen: 112, yuk: 88, duvar: 'ahsap', duvarRenk: 'eski', dikey: true, cati: 'pas', kat: 1, duvarX: [8, 86], sacak: 6,
    kapi: { x: 46, gen: 28, tur: 'ahir', renk: 'koyu' },
    pencereler: [[18, 56, 'kucuk'], [75, 56, 'kucuk']],
    baca: [70, 8, 'boru'],
    ekler: ['odunluk:88:109', 'balta:76'],
  } },
};
const BINA_SONUC = Object.fromEntries(Object.entries(BINALAR).map(([ad, { tarif }]) => [ad, memo(() => B.bina(tarif))]));

// ad, cizim, kare, kisa etiketler, (maske ayari adi)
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
  ...Object.keys(BINALAR).map((ad) => [ad, () => BINA_SONUC[ad]().tuval, 1, 'bina', 'binalar']),
  ['bariyer', () => B.bariyer(), 1], ['cit_dik', () => B.citDik(), 1],
  // ic mekan esyalari
  ['ic_tezgah', () => IM.tezgah(), 1], ['ic_raf', () => IM.raf(), 1], ['ic_ocak', () => IM.ocak(), 3, 'fener', 'icOcak'],
  ['ic_yatak', () => IM.yatak(), 1], ['ic_masa', () => IM.masa(), 1], ['ic_sandalye', () => IM.sandalye(), 1],
  ['ic_kitaplik', () => IM.kitaplik(), 1], ['ic_pencere', () => IM.pencere(), 1, 'fener', 'icPencere'],
  ['ic_cuval', () => IM.cuval(), 1], ['ic_hali_k', () => IM.haliK(), 1], ['ic_hali_b', () => IM.haliB(), 1],
  ['ic_paspas', () => IM.paspas(), 1],
];

const AGACLAR = new Set(['agac_mese', 'agac_mese2', 'agac_pembe', 'cam', 'hus', 'hus2', 'sogut']);
const CICEKLER = new Set(['papatya', 'cigdem', 'safran']);
const OTLAR = new Set(['ot', 'papatya', 'cigdem', 'safran', 'karahindiba', 'karahindiba_s', 'saz', 'uzun_ot', 'uzun_ot2']);
const YER = new Set(['cakil1', 'cakil2', 'cakil3', 'nilufer', 'basamak', 'kopru_arka', 'ic_hali_k', 'ic_hali_b', 'ic_paspas']);
const IC_YUZEY = new Set(['ic_ocak', 'ic_pencere']);                    // EMIT maskeli ic esyalar

/** Tiled ozellik tipleri (adi verilmeyen string). */
export const OZELLIK_TIPI = {
  kare: 'int', kareMs: 'int', derinlik: 'int', isikY: 'int', kapiX: 'int', kapiY: 'int', bacaX: 'int', bacaY: 'int',
  soluk: 'bool', egilir: 'bool', uzunOt: 'bool', yuzey: 'bool', yer: 'bool', yurunur: 'bool',
  ari: 'bool', cekirge: 'bool',                                            // buyuk bolge (bolgeNesneSeti.js)
};

function ozellikler(ad, W, H, kare) {
  const o = { kare };
  const agac = AGACLAR.has(ad), bina = BINALAR[ad] ? BINA_SONUC[ad]() : null;
  if (agac || ad === 'camasir') o.sallan = 'agac';
  else if (OTLAR.has(ad)) o.sallan = 'ot';
  if (kare > 1 && !o.sallan) o.kareMs = 200;
  if (ad === 'kulube') o.derinlik = 8;
  else if (bina) o.derinlik = bina.derinlik;
  else if (agac) o.derinlik = AGAC_DERINLIK[ad] ?? 6;
  else if (ad === 'saksi_k' || ad === 'saksi_m') o.derinlik = -4;
  if (ad === 'kulube' || agac || bina) o.soluk = true;
  if (CICEKLER.has(ad)) o.canli = 'kelebek';
  else if (ad === 'saz') o.canli = 'yusufcuk';
  else if (agac) o.canli = ad === 'agac_pembe' ? 'tac' : 'yaprak';
  else if (ad === 'karahindiba' || ad === 'karahindiba_s') o.canli = 'tohum';
  else if (ad === 'nilufer') o.canli = 'nilufer';
  if (OTLAR.has(ad)) o.egilir = true;
  if (ad === 'uzun_ot' || ad === 'uzun_ot2') o.uzunOt = true;
  /* Fenerin isik noktasi DIREGIN DIBI (isikY yok = ayak). Tepede (32 px yukarida)
   * iken yanindaki kuyu/fici "isik arkada" sayilip gece siyah siluet kaliyordu:
   * on yuz isigi ayagin onundeki zeminden ornekleniyor. Kullanici karari 2026-12-09. */
  if (ad === 'fener') o.isik = 'lantern';
  if (ad === 'kulube' || agac || bina || ad === 'fener' || IC_YUZEY.has(ad)) o.yuzey = true;
  if (YER.has(ad)) o.yer = true;
  if (ad === 'kopru_arka') o.yurunur = true;
  // basamak tasi: su karesinde yurunur gecit (engel yok; carpismaOto taban karesini 0 yapar)
  if (ad === 'basamak') { o.yurunur = true; o.taban = '-6,-8,12,7'; }

  // taban + engel
  if (ad === 'kulube') { o.taban = '-34,-34,68,27'; o.engel = 'duvar'; }
  else if (bina) { o.taban = bina.taban; o.engel = 'duvar'; }
  else if (agac) { o.taban = `-4,${-(o.derinlik + 6)},8,7`; o.engel = 'govde'; }
  else if (ad === 'kopru_arka') {
    // taslak KOPRU_YOL = [x+2, y+10, x+68, y+24] (sol uste gore) -> ayak noktasi (W/2, H)
    o.taban = `${2 - W / 2},${10 - H},66,14`; o.engel = 'alcak';
  } else if (KATI[ad]) {
    const [f, h] = KATI[ad], yari = Math.round(W * f);
    o.taban = `${-yari},${-(h + 2)},${2 * yari},${h + 1}`;
    o.engel = GOVDE_ENGEL.has(ad) ? 'govde' : 'alcak';
  } else if (IM.IC_TABAN[ad]) { o.taban = IM.IC_TABAN[ad]; o.engel = 'alcak'; }
  // bina: kapi esigi (kapi zonu buraya oturur), kapi zonunun binasi, baca dumaninin cikisi
  if (bina) {
    o.kapiX = bina.kapiX; o.kapiY = bina.kapiY; o.bina = BINALAR[ad].bina;
    if (bina.baca) { o.bacaX = bina.baca[0]; o.bacaY = bina.baca[1]; }
  }
  return o;
}

const MASKE_AYAR = {
  bina: { ust: renkKumesi(KULUBE_CATI), isik: renkKumesi(CAM_ISIK) },
  // on bina: butun cati paletleri TOP; pencere cami ve demircinin ocak alevi EMIT
  binalar: { ust: renkKumesi(B.CATI_UST), isik: renkKumesi(B.BINA_ISIK) },
  fener: { isik: renkKumesi(CAM_ISIK) },
  // ic mekan: ocak alevi (ve sergendeki mumun alevi) ile pencere cami gece de parlar
  icOcak: { isik: renkKumesi(OCAK_ISIK) },
  icPencere: { isik: renkKumesi(IM.PENCERE_CAM) },
  agac: {},
};

/** NESNELER: [{ ad, ciz, kare, ozellik, maske?, maskeAyar? }] - ciz() bir kez cizilir ve onbellege alinir. */
export const NESNELER = TABLO.map(([ad, f, kare, tur, ayar]) => {
  const ciz = memo(f);
  const t = ciz();
  const W = t.w / kare;
  const girdi = { ad, ciz, kare, ozellik: ozellikler(ad, W, t.h, kare) };
  if (tur && tur !== 'camasir') { girdi.maske = tur; girdi.maskeAyar = MASKE_AYAR[ayar || tur]; }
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
