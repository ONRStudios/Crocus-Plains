/**
 * tools/dunya/yerNesneSeti.js
 * ---------------------------------------------------------------------------
 * yer_nesne karo setinin TABLOSU (buyuk bolgedeki "yerlerin" nesneleri: kule,
 * degirmen, magara agzi...): hangi cizim, kac kare, hangi Tiled ozellikleri,
 * hangi yuzey maskesi. Cizimler yer/*.js, yazici nesneYaz.js; ozelliklerin
 * anlami nesneSeti.js ve bolgeNesneSeti.js'teki ile ayni. Haritalar nesneyi
 * ADIYLA koyar: adlar degismez.
 *
 * taban "dx,dy,w,h" ayak noktasina (resmin alt ortasi) gore piksel.
 * isikY ayagin kac px ustu; NEGATIF: isik ayagin onunde (altinda) kalir, boylece
 * yapinin kendi duvar tabani isigi yutmaz.
 *
 * IKI PARCALI KAPILAR (kapi tasi, mezar kapisi): iki ayak/direk ile ust parca.
 * Yerlesim KAPI_TASI_PARCALARI / MEZAR_KAPI_PARCALARI: kapinin ayak ortasina gore
 * px kayma. Kapi ortasinin x'i KARO CIZGISINDE, y'si karo alt cizgisinin 0-6 px
 * altinda: ortada 2 karo acik kalir. Ayaklarin derinligi ustten buyuk (4 > 3):
 * ust parca ayaklarin USTUNE cizilir. Ayaklar aynalanmaz (isik soldan).
 * ---------------------------------------------------------------------------
 */
import * as T from './yer/tas.js';
import * as Y from './yer/yikinti.js';
import * as A from './yer/ahsap.js';
import * as K from './yer/kemik.js';
import * as D from './yer/doga.js';
import { ALEV } from './kaynak.js';
import { renkKumesi } from './maske.js';

const memo = (f) => { let t = null; return () => t || (t = f()); };

/** Kapi tasinin parcalari: kapinin ayak ortasina gore kayma (px). */
export const KAPI_TASI_PARCALARI = [{ ad: 'kapi_tasi_ayak', dx: -21, dy: 0 }, { ad: 'kapi_tasi_ayak', dx: 21, dy: 0 }, { ad: 'kapi_tasi_ust', dx: 0, dy: 0 }];
/** Mezar kapisinin parcalari; ayni kural. */
export const MEZAR_KAPI_PARCALARI = [{ ad: 'mezar_kapi_direk', dx: -22, dy: 0 }, { ad: 'mezar_kapi_direk', dx: 23, dy: 0 }, { ad: 'mezar_kapi_kemer', dx: 0, dy: 0 }];

/* Ozellik kaliplari. */
const kati = (engel, taban, ek) => ({ taban, engel, ...ek });
const duvar = (taban, ek) => kati('duvar', taban, ek);
const alcak = (taban, ek) => kati('alcak', taban, ek);
const govde = (taban, ek) => kati('govde', taban, ek);
const YAPI = { soluk: true };
const YER = { yer: true };
const GECIT = (taban) => ({ yer: true, yurunur: true, taban });
/* Kapinin ust parcasi havada: tabansiz, altindan gecilir, oyuncuyu orterse soluklasir. */
const KAPI_UST = { soluk: true, derinlik: 3 };
const EKIN = { sallan: 'ot', egilir: true };
/* Isikli nesneler: isik turu data/lights.json'da. */
const FENER = { isik: 'lantern', isikY: -6, yuzey: true };
const PENCERE = renkKumesi(['#fff4c8', '#f6d06a']);
const CAM = { isik: PENCERE };
const ALEV_ISIK = { isik: renkKumesi(ALEV.slice(1)) };
const CICEK_ISIK = { isik: renkKumesi(K.HEYKEL_ISIK) };

// ad, cizim, kare, ozellikler, yuzey maskesi, maske ayari
const TABLO = [
  // tas
  ['magara_agzi', T.magara, 1, duvar('-56,-44,112,38', { ...YAPI, canli: 'yarasa' })],
  ['yarasa_kovugu', T.kovuk, 1, duvar('-36,-28,72,24', { ...YAPI, canli: 'yarasa' })],
  ['maden_agzi', T.maden, 1, duvar('-50,-38,100,32', { ...YAPI, ...FENER }), 'fener', CAM],
  ['ray', () => T.ray(), 1, YER], ['ray_dik', () => T.ray(true), 1, YER],
  ['maden_arabasi', T.madenArabasi, 1, alcak('-14,-14,28,11')],
  ['dikilitas', () => T.dikilitas(0), 1, duvar('-12,-12,24,10')], ['dikilitas2', () => T.dikilitas(1), 1, duvar('-14,-12,27,10')],
  ['dikilitas_kirik', () => T.dikilitas(2), 1, duvar('-13,-12,25,10')], ['dikilitas_devrik', () => T.dikilitas(3), 1, alcak('-25,-12,48,10')],
  ['kapi_tasi_ayak', T.kapiTasiAyak, 1, duvar('-11,-13,22,10', { derinlik: 4 })],
  ['kapi_tasi_ust', T.kapiTasiUst, 1, KAPI_UST],
  ['sinir_tasi', T.sinirTasi, 1, duvar('-13,-12,26,10')],
  ['demir_damari', () => T.demirDamari(), 1, duvar('-33,-24,66,20')], ['demir_damari_k', () => T.demirDamari(false), 1, duvar('-15,-14,30,11')],
  // yikinti
  ['yikik_kule', Y.kule, 1, duvar('-41,-40,82,34', YAPI)],
  ['yikik_kulube', Y.kulubeYikik, 1, duvar('-46,-42,92,36', YAPI)],
  ['harabe_arka', Y.evArka, 1, duvar('-54,-18,108,14', YAPI)],
  ['harabe_yan', () => Y.evYan(), 1, duvar('-7,-62,14,56')], ['harabe_yan2', () => Y.evYan(true), 1, duvar('-7,-62,14,56')],
  ['harabe_on', () => Y.evOn(), 1, alcak('-19,-12,38,10')], ['harabe_on2', () => Y.evOn(true), 1, alcak('-19,-12,38,10')],
  ['harabe_doseme', Y.evZemin, 1, YER],
  ['kuru_kuyu', Y.kuruKuyu, 1, govde('-20,-18,40,14')],
  ['devrik_araba', Y.devrikAraba, 1, alcak('-38,-20,76,16')],
  // ahsap
  ['yel_degirmeni', A.degirmen, 4, duvar('-36,-34,72,28', { ...YAPI, kareMs: 180, yuzey: true }), 'bina', CAM],
  ['oduncu_kulubesi', A.oduncu, 1, duvar('-47,-42,92,34', { ...YAPI, yuzey: true, bacaX: 31, bacaY: 4 }), 'bina', CAM],
  ['agil_siginagi', A.siginak, 1, duvar('-39,-26,78,20', YAPI)],
  ['araba_duragi', A.durak, 1, duvar('-38,-24,76,18', { ...YAPI, ...FENER }), 'fener', CAM],
  ['cadir_kirmizi', () => A.cadir('kirmizi'), 1, duvar('-31,-22,62,18', YAPI)],
  ['cadir_krem', () => A.cadir('krem'), 1, duvar('-31,-22,62,18', YAPI)],
  ['cadir_deri', () => A.cadir('deri'), 1, duvar('-31,-22,62,18', YAPI)],
  // yikik koprunun tabani yalniz saglam tahtalarin karolari (kirik uc sudur)
  ['yikik_kopru_k', () => A.yikikKopruDik(0), 1, GECIT('-24,-80,48,32')], ['yikik_kopru_g', () => A.yikikKopruDik(1), 1, GECIT('-24,-32,48,32')],
  ['tomruk_istifi', A.tomruk, 1, alcak('-27,-18,52,14')], ['kutuk_balta', A.baltaKutuk, 1, alcak('-11,-10,22,8')],
  ['yemlik', A.yemlik, 1, alcak('-17,-11,34,9')],
  ['saman_yigini', A.saman, 1, duvar('-19,-16,39,13')],
  ['yol_levhasi', A.yolLevhasi, 1, govde('-6,-8,12,6')],
  ['iskele', () => A.iskele(), 1, GECIT('-24,-48,48,32')], ['iskele_ucu', () => A.iskele(true), 1, GECIT('-24,-48,48,32')],
  ['sandal', () => A.sandal(), 1, {}],
  ['sandal_delik', () => A.sandal(true), 1, alcak('-27,-16,53,12')],
  ['balik_askisi', A.balikAskisi, 1, alcak('-23,-9,46,7')],
  ['oturak_kutuk', A.oturak, 1, alcak('-15,-12,30,8')],
  ['kamp_atesi', A.ates, 4, alcak('-12,-14,24,11', { kareMs: 130, isik: 'firepit', isikY: 6, yuzey: true }), 'fener', ALEV_ISIK],
  ['deri_germe', A.deriCerceve, 1, alcak('-17,-9,34,7')],
  ['kirik_cit', () => A.citKirik(0), 1, alcak('-8,-9,16,8')],
  ['kirik_cit2', () => A.citKirik(1), 1, {}], ['kirik_cit3', () => A.citKirik(2), 1, {}],          // ustunden gecilir
  // kemik ve mezar
  ['dev_iskelet', K.iskelet, 1, alcak('-72,-20,120,16', YAPI)],
  ['dev_kafatasi', K.devKafatasi, 1, duvar('-44,-32,88,27', YAPI)],
  ['kemik', K.kemik, 1, YER],
  ['anit_mezar', K.anitMezar, 1, duvar('-40,-40,80,35', YAPI)],
  ['adak_heykeli', K.heykel, 1, duvar('-20,-20,40,16', { ...YAPI, isik: 'cigdem', isikY: -6, yuzey: true }), 'fener', CICEK_ISIK],
  ['mezar_kapi_direk', K.mezarKapiDirek, 1, duvar('-8,-12,16,10', { derinlik: 4 })],
  ['mezar_kapi_kemer', K.mezarKapiKemer, 1, KAPI_UST],
  ['demir_cit', () => K.demirCit(0), 1, alcak('-16,-10,32,8')], ['demir_cit2', () => K.demirCit(1), 1, alcak('-16,-10,32,8')],
  ['demir_cit_dik', K.demirCitDik, 1, alcak('-3,-33,6,32')],
  ...['mezar_tasi', 'mezar_tasi2', 'mezar_tasi3', 'mezar_tasi4'].map((ad, no) => [ad, () => K.mezar(no), 1, alcak('-11,-9,21,7')]),
  ['kilicli_tas', K.kilicliMezar, 1, alcak('-14,-12,30,9')],
  // doga
  ['dev_mese', D.devMese, 3, govde('-26,-16,52,13', { ...YAPI, sallan: 'agac', canli: 'yaprak', yuzey: true }), 'agac'],
  ['devrik_dev_agac', D.devrikAgac, 1, govde('-82,-28,162,22', YAPI)],
  ['kargali_agac', D.kargaliAgac, 2, govde('-9,-9,19,7', { ...YAPI, kareMs: 700 })],
  ['korkuluk', D.korkuluk, 1, alcak('-7,-8,14,6')],
  ['bugday', () => D.bugday(1), 3, EKIN], ['bugday2', () => D.bugday(4), 3, EKIN],
  ['balkabagi', D.balkabagi, 1, alcak('-8,-9,16,7')],
  ['bostan_yabani', D.bostanYabani, 1, YER],
  ['sepet_kovan', D.sepetKovan, 1, alcak('-12,-11,24,9', { ari: true })], ['kutu_kovan', D.kutuKovan, 1, alcak('-12,-11,24,9', { ari: true })],
  ['gecit_diregi', D.gecitDirek, 1, alcak('-5,-7,6,5')],
  ['tas_bank', D.tasBank, 1, alcak('-19,-12,38,9')],
];

/** YER_NESNELER: [{ ad, ciz, kare, ozellik, maske?, maskeAyar? }] (nesneSeti.js NESNELER bicimi). */
export const YER_NESNELER = TABLO.map(([ad, f, kare, ozellik, maske, maskeAyar = {}]) => ({
  ad, ciz: memo(f), kare, ozellik: { kare, ...ozellik }, ...(maske ? { maske, maskeAyar } : {}),
}));
