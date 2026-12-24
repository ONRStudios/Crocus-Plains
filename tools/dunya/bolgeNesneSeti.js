/**
 * tools/dunya/bolgeNesneSeti.js
 * ---------------------------------------------------------------------------
 * bolge_nesne karo setinin TABLOSU (buyuk bolgenin nesneleri): hangi cizim, kac
 * kare, hangi Tiled ozellikleri, hangi yuzey maskesi. Cizimler bolgeNesne.js'te,
 * yazici nesneYaz.js; ozelliklerin anlami nesneSeti.js'teki ile ayni. Ek olarak:
 *
 *   ari      true: gunduz cevresinde ari dolasir
 *   cekirge  true: yaklasinca cekirge ziplar
 *
 * 18 px'ten uzun tabansiz cicek (aycicegi) gece nesne basina ayri isik gecisi ister
 * (renderer YER_SUSU_BOY): seyrek konur, tarla yapilmaz. Digerleri zemin sayilir.
 *
 * taban "dx,dy,w,h" ayak noktasina (resmin alt ortasi) gore piksel. Sur parcalari
 * karo cizgisine konur: ayak, karo satirinin alt cizgisinde ya da 6 px'e kadar
 * altinda; kati olan, cizginin HEMEN USTUNDEKI satirdir (kulede iki satir).
 *
 * BIRLIKTE KONAN PARCALAR (ayaklar ayni noktaya gore, px):
 *   kopru   kopru_genis_arka ile kopru_genis_on AYNI ayaga; resim 9 x 5 karo, ayak
 *           karo cizgisinde (x: karo ortasi), yurunen 3 satir alttan 2-4. satirlar.
 *           kopru_basi: KOPRU_BASI_YERI kaymalariyla dort koseye.
 *   kapi    sur_kapi (kiris, levha) ile iki sur_direk AYNI ayak satirina; direkler
 *           kapi ortasindan -49 / +49 px'te, SAGDAKI AYNALI (flipX). Kapi ortasinin x'i
 *           KARO CIZGISINDE: direklerin kati hucreleri -64 / +64 px'e dayanir, arada 6 karo
 *           acik kalir. Bitisik kule ya da sur KAPI_YANI uzakliginda: direge degerek durur,
 *           arada ne gorunen ne yurunen bosluk olur.
 *   sur     sur_yatay 32 px arayla, sur_dikey 16 px arayla (guneydeki sonra). Kulenin ortasi
 *           bitisik sur_yatay ortasindan en cok 36 px, ayagi sur ve kapi ayagindan KULE_ALT px
 *           asagida: surun ucu acik cizilir, kule onu ve kapi kirisinin ucunu orter.
 * ---------------------------------------------------------------------------
 */
import * as C from './bolgeNesne.js';
import { renkKumesi } from './maske.js';

const memo = (f) => { let t = null; return () => t || (t = f()); };

/** Kopru ayagindan kopru basi taslarinin ayaklarina kayma [dx, dy]; resim yurunen 9 karonun disinda kalir. */
export const KOPRU_BASI_YERI = [[-79, -60], [79, -60], [-79, -9], [79, -9]];
/** Kapi ortasindan direklerin ayagina kayma: { dx, flipX }. */
export const KAPI_DIREKLERI = [{ dx: -C.KAPI.DIREK, flipX: false }, { dx: C.KAPI.DIREK, flipX: true }];
/** Kapi ortasindan bitisik parcanin ortasina uzaklik (px; iki yanda ayni). */
export const KAPI_YANI = { sur_kule: 78, sur_yatay: 73 };
/** Kule ayaginin, yanindaki sur ya da kapinin ayagindan asagiya kaymasi (px). */
export const KULE_ALT = 3;

/* Ozellik kaliplari. derinlik = resmin alt kenarindan govdenin (kazigin) dibine. */
const kuruAgac = (derinlik) => ({ derinlik, soluk: true, yuzey: true, taban: `-4,${-(derinlik + 6)},8,7`, engel: 'govde' });
const agac = (derinlik) => ({ sallan: 'agac', canli: 'yaprak', ...kuruAgac(derinlik) });
const CICEK = { sallan: 'ot', canli: 'kelebek', egilir: true, ari: true };
const KURU_OT = { sallan: 'ot', egilir: true, cekirge: true };
const GECIT = { yer: true, yurunur: true };
/* Surun boyu oyuncudan uzun: arkasina gecen oyuncu kaybolmasin diye binalar gibi soluklasir (dikey sur dar, gerekmez). */
const SUR = { derinlik: 4, soluk: true, engel: 'duvar' };

// ad, cizim, kare, ozellikler, yuzey maskesi
const TABLO = [
  ['yaban_mese', () => C.yabanMese('genis'), 3, agac(6), 'agac'], ['yaban_mese2', () => C.yabanMese('boylu'), 3, agac(6), 'agac'],
  ['cam_buyuk', () => C.camBuyuk(), 3, agac(4), 'agac'],
  ['akasya', () => C.akasya('semsiye'), 3, agac(5), 'agac'], ['akasya2', () => C.akasya('iki_kat'), 3, agac(5), 'agac'],
  ['kuru_agac', () => C.kuruAgac(6), 1, kuruAgac(5), 'agac'], ['kuru_agac2', () => C.kuruAgac(20), 1, kuruAgac(5), 'agac'],

  ['gelincik', C.gelincik, 3, CICEK], ['lavanta', C.lavanta, 3, CICEK], ['kantaron', C.kantaron, 3, CICEK], ['aycicegi', C.aycicegi, 3, CICEK],
  ['kuru_ot', () => C.kuruOt(1), 3, KURU_OT], ['kuru_ot2', () => C.kuruOt(2), 3, KURU_OT],
  ['bozkir_calisi', C.bozkirCalisi, 1, { taban: '-12,-8,24,7', engel: 'alcak' }],

  ['kabuk', () => C.kabuk('tarak'), 1, { yer: true }], ['kabuk2', () => C.kabuk('minare'), 1, { yer: true }],
  ['suruklenmis_dal', C.suruklenmisDal, 1, {}], ['sebze_bahcesi', C.sebzeBahcesi, 1, { yer: true }],

  ['merdiven_tas', () => C.merdivenTas(6), 1, GECIT], ['rampa4', () => C.rampa(4), 1, GECIT], ['rampa5', () => C.rampa(5), 1, GECIT],
  ['esik5', () => C.esik(5), 1, GECIT], ['esik_dik4', () => C.esik(4, { dik: true }), 1, GECIT], ['esik_dik5', () => C.esik(5, { dik: true }), 1, GECIT],
  ['selale', () => C.selale(6), 3, { yer: true, kareMs: 200 }],

  ['kopru_genis_arka', C.kopruGenisArka, 1, { yer: true, yurunur: true, taban: '-72,-64,144,48' }],
  ['kopru_genis_on', C.kopruGenisOn, 1, { derinlik: 14 }], ['kopru_basi', C.kopruBasi, 1, { derinlik: 2 }],

  ['sur_yatay', () => C.surYatay(0), 1, { ...SUR, taban: '-16,-14,32,12' }], ['sur_yatay2', () => C.surYatay(1), 1, { ...SUR, taban: '-16,-14,32,12' }],
  ...['sur_dikey', 'sur_dikey2', 'sur_dikey3'].map((ad, no) => [ad, () => C.surDikey(no), 1, { derinlik: 2, taban: '-8,-14,16,12', engel: 'duvar' }]),
  ['sur_kule', C.surKule, 1, { ...SUR, yuzey: true, taban: '-20,-32,40,28' }, 'bina', { ust: renkKumesi(C.SAZ) }],
  ['sur_direk', C.surDirek, 1, { ...SUR, taban: '-8,-14,16,12' }], ['sur_kapi', C.surKapi, 1, { derinlik: 3, soluk: true }],
];

/** BOLGE_NESNELER: [{ ad, ciz, kare, ozellik, maske?, maskeAyar? }] (nesneSeti.js NESNELER bicimi). */
export const BOLGE_NESNELER = TABLO.map(([ad, f, kare, ozellik, maske, maskeAyar = {}]) => ({
  ad, ciz: memo(f), kare, ozellik: { kare, ...ozellik }, ...(maske ? { maske, maskeAyar } : {}),
}));
