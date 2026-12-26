/**
 * tools/bolge/yerTarif.js
 * ---------------------------------------------------------------------------
 * 36 YERIN ILK KURULUSU. gen-yerler.js, assets/maps/yer/ altinda OLMAYAN dosyayi bu tablodan
 * yazar. Dosya bir kez yazilinca bu tablo ona karismaz: yer artik Tiled'da duzenlenir.
 *
 *   dosya  dosya adinin sonu (3 -> 03-kule.tmj)
 *   yol    acilan toprak, elipsler: [dx, dy, yaricap x, yaricap y]; yalniz cimi acar, suya ve kuma degmez
 *   nesne  [ad, dx, dy, aynali?]: ayak noktasi. Sira onemli: yere serilenler (doseme) once
 *   spawn  [tur, dx, dy, { label }?]: insan, hayvan, canavar, maden, balik yeri ya da durak arabasi, ayak
 *          noktasi. Turler meadow_spawn setinden; label duragin menudeki adi
 *
 * dx, dy yerin merkezinden (tarif.js YERLER) KARO; dy asagi dogru artar. Pencere 40 x 28 karo:
 * dx -20..20, dy -16..12. Adlar meadow_nesne, bolge_nesne ve yer_nesne setlerinden.
 * ---------------------------------------------------------------------------
 */
import { KAPI_TASI_PARCALARI, MEZAR_KAPI_PARCALARI } from '../dunya/yerNesneSeti.js';

const K = 16;

/** Listeden sirayla (basa donerek) ya da tek ad. */
const sirayla = (ad, i) => (Array.isArray(ad) ? ad[i % ad.length] : ad);
/** x0'dan x1'e yan yana. */
const sira = (ad, x0, x1, y, adim = 1) => Array.from({ length: Math.floor((x1 - x0) / adim + 0.01) + 1 }, (_, i) => [sirayla(ad, i), x0 + i * adim, y]);
/** y0'dan y1'e alt alta. */
const dik = (ad, x, y0, y1, adim = 1) => Array.from({ length: Math.floor((y1 - y0) / adim + 0.01) + 1 }, (_, i) => [ad, x, y0 + i * adim]);
/** (cx, cy) cevresinde n nesnelik halka. */
const halka = (ad, n, rx, ry, faz = 0, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => { const a = faz + (i / n) * Math.PI * 2; return [sirayla(ad, i), cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
/** Bugday tarlasi: iki cesit dama gibi. */
const tarla = (x0, y0, sutun, satir) => Array.from({ length: sutun * satir }, (_, n) => { const i = n % sutun, j = Math.floor(n / sutun); return [(i + j) % 2 ? 'bugday2' : 'bugday', x0 + i * 2, y0 + j * 0.75]; });
/** Uc parcali kapi; (dx, dy) kapinin ayak ortasi. dx tam sayi: ortada iki karo acik kalir. */
const kapi = (parcalar, dx, dy) => parcalar.map((p) => [p.ad, dx + p.dx / K, dy + p.dy / K, p.flipX]);

export const YER_TARIFI = {
  // Ucurumun dibinde magara agzi, iki yaninda kaya ve kemik, onunde uyari levhasi; yol agza kadar
  1: {
    dosya: 'magara',
    yol: [[0, -1.6, 2.6, 1.6], [0, 1, 1.8, 3], [0.5, 5, 1.8, 3], [0, 8.4, 1.8, 3.4]],
    nesne: [
      ['magara_agzi', 0, -3], ['kaya_b', -5.4, -1.4], ['kaya_o', -6.8, -0.6], ['kaya_b', 5.6, -1],
      ['kemik', -3.2, -0.2], ['kemik', 2.8, -0.8], ['tabela', 3.6, 1.8], ['mantar', -4, -0.8], ['mantar', 4.4, -1.8],
    ],
  },
  // Iki bez cadir, ortada yanan ates, iki oturak kutuk; solda ficilar, sagda odun, balta ve fener
  2: {
    dosya: 'kamp',
    yol: [[0, 1.4, 5.5, 3], [2, 5, 1.6, 3], [3.4, 8.4, 2.4, 1.8]],
    nesne: [
      ['cadir_kirmizi', -4.4, 0], ['cadir_krem', 3.8, -1], ['kamp_atesi', 0, 2.6], ['oturak_kutuk', -3, 3.2], ['oturak_kutuk', 3, 3.4, true],
      ['odun', 6.8, 1], ['fici', -7.6, 0.6], ['fici', -7, 1.3], ['ic_cuval', 0.3, -0.8], ['fener', 7.4, -0.2], ['kutuk_balta', 5.8, 2.6],
    ],
    spawn: [['npc_peddler', 0.9, 4.3]],
  },
  // Tepesi yikik kule, cevresinde moloz ve mantar
  3: {
    dosya: 'kule',
    yol: [[-0.4, 1.4, 4, 2], [5, 0, 2, 1.3], [8.4, -2, 2, 1.3], [12, -4.6, 2.4, 1.4]],
    nesne: [
      ['yikik_kule', 0, 0], ['kaya_b', -4.6, 1.2], ['harabe_on2', 6.8, 2.6], ['mantar', -3.6, 1.8], ['fici', -3.8, 0.2],
      ['devrik', -6, 3.4], ['dikilitas_kirik', -6.6, -1], ['mantar', 3.4, 2.4],
    ],
    spawn: [['mob_skeleton', -4.2, 5.2], ['mob_skeleton', 4.6, 3.8], ['mob_skeleton', -7, -3], ['mob_skeleton', 5.4, -2.6]],
  },
  // Yel degirmeni; solda saman ve yemlik, sagda citli bugday tarlasi, arada balkabagi; kuzeybatida patikanin kenarinda durak
  4: {
    dosya: 'degirmen',
    yol: [[0, 1.4, 4, 2.2], [-4, 0, 2, 1.4], [-6, -3, 1.4, 2.4]],
    nesne: [
      ['yel_degirmeni', 0, 0], ['saman_yigini', -8, 2], ['saman_yigini', -10.2, 3],
      ...tarla(6, 0, 4, 7), ...sira('cit', 5, 12.6, 5.8), ...dik('cit_dik', 13.6, -0.4, 5.6),
      ['fici', -3.4, 1.2], ['ic_cuval', 3.4, 1.4], ['yemlik', -5.4, 4.2], ['balkabagi', 4.2, 2.8], ['balkabagi', 3.6, 4], ['araba_duragi', -14.4, -6.2],
    ],
    spawn: [['npc_miller', 1.6, 1.6], ['station_coach', -9.2, -6.4, { label: 'Değirmen Durağı' }]],
  },
  // Koprunun iki yakada kalan uclari; ortasi yok, gecilmez
  5: {
    dosya: 'yikik-kopru',
    yol: [[0, 9, 1.8, 2.2], [0.4, 10.6, 1.8, 1.3], [0.6, -10, 1.6, 2.2]],
    nesne: [['yikik_kopru_k', 0, -3.4], ['yikik_kopru_g', 0, 6.6]],
  },
  // Harabe: doseme, uc duvar, icine girilen on; icinde masa ve ot, iki yaninda kirik cit
  6: {
    dosya: 'eski-ev',
    yol: [[1.4, 0.6, 2.6, 1.6], [2.6, 2, 1.4, 1.2]],
    nesne: [
      ['harabe_doseme', 1.4, -1.4], ['harabe_arka', 1.4, -4], ['harabe_yan', -1.95, -0.9], ['harabe_yan2', 4.75, -0.9],
      ['harabe_on', -0.8, -0.5], ['harabe_on2', 3.6, -0.5], ['agac_mese2', -4.6, -3], ['kaya_o', 6.4, -2.4], ['ic_masa', 2.6, -2.5],
      ['kirik_cit2', 8.6, 0.6], ['cit', 7.6, 0.6], ['kirik_cit', 9.6, 0.6], ['kirik_cit3', -4.2, 0.6], ['cit', -5.2, 0.6], ['ot', 0.4, -2],
    ],
  },
  // Bes kovan citin onunde sirali, cevrede lavanta, solda tomruk, sagda bank
  7: {
    dosya: 'ari-kovanlari',
    yol: [[0, 2.6, 5, 1.5], [0.6, 5.4, 1.6, 3]],
    nesne: [
      ['sepet_kovan', -4.6, 1], ['kutu_kovan', -2.2, 0.6], ['sepet_kovan', 0.2, 1], ['kutu_kovan', 2.6, 0.6], ['sepet_kovan', 5, 1],
      ['tomruk_istifi', -7.4, 2.2], ...sira('cit', -6, 6, -1.4),
      ['lavanta', -5.4, 4.6], ['lavanta', -4, 5], ['lavanta', 3.6, 4.8], ['lavanta', 5, 4.5], ['fici', 6.6, 1.4], ['bank', 5.6, 3],
    ],
  },
  // Dev hayvan iskeleti, patikanin batisinda; dagilmis kemikler
  8: {
    dosya: 'iskelet',
    nesne: [['dev_iskelet', -6.4, 1], ['kemik', -13, 2], ['kemik', -3, 3], ['kuru_agac', -12.6, -2], ['bozkir_calisi', -8, -3], ['kaya_o', -8, 3.4]],
  },
  // Yarisi gomulu boynuzlu kafatasi
  9: {
    dosya: 'kafatasi',
    nesne: [['dev_kafatasi', 0, 1.4], ['kemik', 5.4, 2.2], ['kemik', -5.6, 2.8], ['kuru_agac2', -7.4, -1], ['bozkir_calisi', 6.6, -0.6], ['kaya_k', 3.6, 3]],
  },
  // Yolun ustundeki dev mese, golgesinde tas bank, mantar ve cicek
  10: {
    dosya: 'dev-mese',
    nesne: [
      ['dev_mese', 0, -2], ['tas_bank', -6.4, -2.4], ['cigdem', -4.4, -1.6], ['cigdem', -5, -1.2], ['mantar', 3.4, -1.4], ['mantar', 4.6, -1.8],
      ['uzun_ot', -8.6, -2], ['papatya', 6.4, -2.2], ['cigdem', 7, -1.8],
    ],
  },
  // Batiya, golun ustune uzanan uc parca iskele; biri suda iki sandal; kiyida balik askisi ve cadir
  11: {
    dosya: 'iskele',
    nesne: [
      ['iskele', -3.5, 1], ['iskele', -6.5, 1], ['iskele_ucu', -9.5, 1], ['sandal', -7.5, 4.6], ['balik_askisi', 2, -2.4],
      ['fici', 0.4, 0], ['fici', 1.1, 0.7], ['sandal_delik', 0.6, 6.6], ['cadir_krem', 6.4, -1.2], ['oturak_kutuk', 4.8, 1.4], ['fener', -1.6, -1.4],
    ],
    spawn: [['fish_spot_river', -9.8, -2.6], ['fish_spot_river', -6.7, -2.2]],
  },
  // Kereste agizli maden, onunde ray ve maden arabasi, iki yaninda tas ve bakir
  12: {
    dosya: 'maden',
    yol: [[0, 1, 3, 1.6], [-3, 3.6, 3, 1.4], [-5, 5, 3, 1.4]],
    nesne: [
      ['maden_agzi', 0, 0], ['ray_dik', 0, 1.6], ['ray_dik', 0, 3.6], ['maden_arabasi', 2.8, 3],
      ['odun', -4, 1.8], ['kaya_o', 5.2, 2.6], ['fici', 4.2, 1.2], ['kaya_b', -7.4, 2.4],
    ],
    spawn: [['npc_miner', -1.6, 1.6], ['ore_stone', -5.8, 1], ['ore_copper', 6.8, 0.6], ['ore_copper', -9.6, 0.4], ['ore_stone', 8, 3.4]],
  },
  // Tomruk kulube; istifler, balta, kesik kutukler
  13: {
    dosya: 'oduncu',
    yol: [[-0.6, 1.4, 4.2, 1.8], [0, 5, 1.6, 4]],
    nesne: [
      ['oduncu_kulubesi', 0, 0], ['tomruk_istifi', 6.6, 0.6], ['tomruk_istifi', 7.2, 2.8], ['kutuk_balta', -5.4, 1.8], ['odun', -6.6, 0.2],
      ['kutuk', -7.4, 3.4], ['kutuk', 4.4, 4.6], ['kutuk', -4, 5], ['fener', -3.9, 1.6], ['oturak_kutuk', 3.2, 2.8],
    ],
    spawn: [['npc_woodcutter', 4, 1.3]],
  },
  // Dikilitas halkasi; guneyde altindan gecilen kapi tasi, ortada cicekli sunak
  14: {
    dosya: 'tas-cember',
    yol: [[0, 1.2, 2.8, 1.6], [0, 5.4, 1.2, 2.6]],
    nesne: [
      ...kapi(KAPI_TASI_PARCALARI, 0, 7),
      ['dikilitas', -7.6, 4.2], ['dikilitas2', -9, 0.6], ['dikilitas_kirik', -6.2, -2.6], ['dikilitas', 0, -3.6],
      ['dikilitas2', 5.8, -2.8, true], ['dikilitas_devrik', 9, 1], ['dikilitas', 7.6, 4.4, true],
      ['tas_bank', 0, 1.4], ['cigdem', -2.4, 2.2], ['cigdem', 2.4, 2.2], ['cigdem', -3, 1.2], ['cigdem', 3, 1.1],
      ['safran', -2, -0.6], ['cigdem', 2, -0.6], ['safran', 3.6, 2.6],
    ],
    spawn: [['mob_skeleton', -4.4, 3.8], ['mob_skeleton', 4.6, 3.8], ['mob_skeleton', -3.2, -2.4], ['mob_skeleton', 3, -2]],
  },
  // Cigdem armali sinir tasi, yaninda fener ve bank
  15: {
    dosya: 'sinir-tasi',
    yol: [[0, 1.4, 2.6, 1.2]],
    nesne: [['sinir_tasi', 0, 0], ['fener', -2.6, 0.2], ['tas_bank', 3.4, 0.6], ['cigdem', -1.4, 0.8], ['cigdem', 1.3, 0.7], ['safran', -1.8, 1.4], ['cigdem', 1.9, 1.3]],
  },
  // Patikanin kuzeyinde yan yatmis araba; yuku yolun iki yanina sacilmis
  16: {
    dosya: 'devrik-araba',
    nesne: [['devrik_araba', 1.2, -3.2], ['fici', -3.4, 1.6], ['fici', 4.6, 3.6], ['ic_cuval', 3, 3], ['kemik', -5.6, 0.8], ['bozkir_calisi', -6.4, -5], ['kaya_o', 6, -4]],
  },
  // Cati diregi kirik kuyu, solunda kirik cit, saginda kuru agac
  17: {
    dosya: 'kuru-kuyu',
    yol: [[0, 1, 2.8, 1.6]],
    nesne: [
      ['kuru_kuyu', 0, 0], ['kuru_agac', 8.4, -0.2], ['kirik_cit', -7.4, 0.8], ['cit', -6.4, 0.8], ['kirik_cit3', -5.4, 0.8], ['kirik_cit2', -3.8, 0.9],
      ['kaya_o', -2.6, -1.4], ['bozkir_calisi', -5, -2.4], ['dikilitas_kirik', 6.4, 2.2],
    ],
  },
  // Dalinda uc karga duran kuru agac
  18: {
    dosya: 'kargali-agac',
    nesne: [['kargali_agac', 0, 0], ['kemik', 2.6, 1.2], ['kaya_b', -3.4, 0.6], ['bozkir_calisi', 5, -0.4]],
  },
  // Citle cevrili agil: arkada siginak, onde kapi araligi, icinde yemlikler; disinda saman ve kuyu
  19: {
    dosya: 'coban-agili',
    yol: [[0, 2.6, 5.4, 2.8], [0, 7.4, 1.4, 2]],
    nesne: [
      ['agil_siginagi', 0, 0], ...sira('cit', -7.5, -2.5, -0.4), ...sira('cit', 2.5, 7.5, -0.4),
      ...dik('cit_dik', -8.4, 0.6, 6.6), ...dik('cit_dik', 8.4, 0.6, 6.6), ...sira('cit', -7.5, -1.5, 6.6), ...sira('cit', 1.5, 7.5, 6.6),
      ['yemlik', -4.8, 3.4], ['yemlik', 4.6, 4.2], ['saman_yigini', 11, 1], ['saman_yigini', 12.6, 2.2], ['kuyu', -11, 3],
    ],
    // Koyunlar kapidan uzakta: gezinirken (88 px) kapinin araligina girmesinler
    spawn: [
      ['npc_shepherd', 2.2, 5.4], ['mob_sheep', -7, 2.4], ['mob_sheep', -7.1, 5.4], ['mob_sheep', -4.2, 0.5], ['mob_sheep', 4.7, 0.5], ['mob_sheep', 7.1, 1.9], ['mob_sheep', 6.9, 5],
    ],
  },
  // Cicek tarlasinin ortasinda pembe agac, tas bank, bir kovan
  20: {
    dosya: 'cicek-tarlasi',
    nesne: [
      ['agac_pembe', 0, 0], ['tas_bank', 2.8, 0.4], ['gelincik', -3.4, 1.4], ['lavanta', -2, 1.8], ['kantaron', 4.8, 1.8], ['gelincik', 1.2, 2.2],
      ['lavanta', 3.4, 2.4], ['sepet_kovan', -4.4, -0.6], ['papatya', -1, 1.2], ['papatya', 0.4, 1.4],
    ],
  },
  // Tas yolun kenarinda sundurmali durak; yol levhasi, yemlik, saman ve kuyu
  21: {
    dosya: 'araba-duragi',
    yol: [[-1, 1.4, 6.5, 2], [-6, 1.4, 4, 1.8]],
    nesne: [
      ['araba_duragi', 0, 0], ['yol_levhasi', -4.6, 0.2], ['yemlik', 5.6, 0.6], ['saman_yigini', 8.4, 0], ['fener', 3.3, 0.8], ['kuyu', 10.4, 2.4],
      ['fici', -3.2, 0.9], ['ic_cuval', -2.4, 1.3],
    ],
    spawn: [['station_coach', 0.4, 3.2, { label: 'Kasaba Durağı' }]],
  },
  // Dort yani citli bugday tarlasi, ortasinda korkuluk; onde giris ve balkabagi, solda saman
  22: {
    dosya: 'korkuluklu-tarla',
    yol: [[1, 6.8, 1.4, 2.6], [3, 9, 2.6, 1.3], [6, 9.6, 2.4, 1.4]],
    nesne: [
      ...tarla(-5, -1.8, 6, 8), ['korkuluk', 0, 0.9],
      ...sira('cit', -6.5, 6.5, -3.4), ...dik('cit_dik', 7.4, -2.4, 4.6), ...dik('cit_dik', -7.4, -2.4, 4.6), ...sira('cit', -6.5, -1.5, 4.9), ...sira('cit', 2.5, 6.5, 4.9),
      ['balkabagi', -2, 6], ['balkabagi', -3.4, 6.4], ['balkabagi', 4, 6.2], ['saman_yigini', -10, 0], ['saman_yigini', -11.6, 1.4], ['yemlik', -9.8, 3.4],
    ],
    spawn: [['mob_crow', -6.6, -0.4], ['mob_crow', 0.8, 4.5], ['mob_crow', -8.6, 5.4]],
  },
  // Demir citli mezarlik: kuzeyde kemerli kapi, solda anit mezar, sagda dokuz tas
  23: {
    dosya: 'mezarlik',
    yol: [[0, -4, 1.5, 3], [0, 0.6, 1.5, 3], [-3, 2.6, 3.4, 1.4]],
    nesne: [
      ['anit_mezar', -5, 1.4], ...kapi(MEZAR_KAPI_PARCALARI, 0, -4.2),
      ...sira('demir_cit', -8, -4, -4.3, 2), ['demir_cit2', -2.9, -4.3], ...sira('demir_cit', 4, 8, -4.3, 2), ['demir_cit', 2.9, -4.3],
      ...dik('demir_cit_dik', -9.5, -1.8, 6.2, 2), ...dik('demir_cit_dik', 9.5, -1.8, 6.2, 2), ...sira(['demir_cit', 'demir_cit', 'demir_cit2'], -8, 8, 6.8, 2),
      ['mezar_tasi', 3.4, -0.8], ['mezar_tasi2', 5.6, -0.6], ['mezar_tasi4', 7.6, -0.8], ['mezar_tasi3', 3.4, 2.2], ['mezar_tasi', 5.6, 2.4], ['mezar_tasi2', 7.6, 2.2],
      ['mezar_tasi4', 1.4, 5.2], ['mezar_tasi', 4.4, 5.4], ['mezar_tasi3', 6.8, 5.2],
      ['kuru_agac', -7.4, 5.8], ['cigdem', 4.2, -0.4], ['cigdem', 6.4, 2.8], ['fener', 2, -2.8],
    ],
    spawn: [['mob_skeleton', -1.4, 4.7], ['mob_skeleton', 4.5, 1.2], ['mob_skeleton', -4, 3.6], ['mob_skeleton', 2.6, 3.8], ['mob_skeleton', 8.2, 4]],
  },
  // Sig gecidi gosteren dort bezli direk ve basamak taslari
  24: {
    dosya: 'sig-gecit',
    nesne: [
      ['gecit_diregi', -7, -1.6], ['gecit_diregi', -7, 4.4], ['gecit_diregi', 6, -1.6], ['gecit_diregi', 6, 3.8],
      ['basamak', -4, 0.4], ['basamak', -2, 1], ['basamak', 0, 0.3], ['basamak', 2, 0.9], ['basamak', 4, 0.4], ['yol_levhasi', 9.4, -1.4], ['kaya_b', -10, -2.6],
    ],
  },
  // Catisi cokmus kulube; kirik cit, kuru kuyu, mantar
  25: {
    dosya: 'yikik-kulube',
    yol: [[0, 1.4, 2.4, 1.4], [-1, 4, 1.4, 2.6]],
    nesne: [
      ['yikik_kulube', 0, 0], ['kirik_cit', -6.6, 1.8], ['cit', -5.6, 1.8], ['kirik_cit3', -4.6, 1.8], ['kirik_cit2', 4.6, 2.2], ['kirik_cit', 6, 2.2],
      ['kuru_kuyu', 6.2, -0.4], ['mantar', -3.6, 1], ['mantar', 2.8, 1.4], ['kutuk', -6.6, -0.4],
    ],
  },
  // Dort demir damari (kazilir), aralarinda kayalar, terk edilmis maden arabasi
  26: {
    dosya: 'demir-damari',
    nesne: [
      ['kaya_b', -3, 1.8], ['kaya_o', 2.6, 2],
      ['cakil1', 0.4, 1.4], ['cakil2', -1.4, 2.2], ['maden_arabasi', 7.4, 1.6],
    ],
    spawn: [['ore_iron', 0, 0], ['ore_iron', 4.6, 0.6], ['ore_iron', -5, 0.4], ['ore_iron', 1.2, -3.6]],
  },
  // Goldeki adacik: cigdem tutan heykel, onunde ic ice iki yarim halka cicek, bank, sogut, delik sandal
  27: {
    dosya: 'adacik',
    nesne: [
      ['adak_heykeli', 0, 0], ['tas_bank', -3, 1.4], ['sogut', 4.2, 0.6],
      ...halka(['cigdem', 'safran', 'cigdem'], 9, 2, 1.1, 0.2, 0, 0.5).filter(([, , dy]) => dy > 0.2),
      ...halka(['cigdem', 'safran', 'cigdem'], 24, 4, 2.4, 0, 0, 0.8).filter(([, , dy]) => dy > 1.5), ['sandal_delik', -6.6, 2.2],
    ],
  },
  // Tasa saplanmis kilic, gelincikler
  28: {
    dosya: 'mezar-tasi',
    nesne: [['kilicli_tas', 0, 0], ['yaban_mese2', -3.4, -0.8], ['gelincik', 2.4, 0.6], ['gelincik', -1.8, 1.2], ['cigdem', 1.4, 1], ['cigdem', -0.6, 1.4], ['kaya_o', 3.6, -0.6]],
  },
  // Karanliginda gozler parlayan kovuk
  29: {
    dosya: 'yarasali-kovuk',
    nesne: [['yarasa_kovugu', 0, 0], ['kuru_agac2', 5, -0.8], ['kemik', -2.4, 1.6], ['kaya_b', -4.8, 0.6], ['kaya_o', 3.8, 1.4], ['cakil3', 1, 1.6]],
  },
  // Yabanilesmis bostan: iki sira kirik cit arasinda uc tarh, balkabagi, aycicegi, korkuluk
  30: {
    dosya: 'eski-bostan',
    nesne: [
      ['bostan_yabani', -2.2, 1], ['bostan_yabani', 2.4, 1], ['bostan_yabani', -2.2, 3.8], ['balkabagi', -3, 0.6], ['balkabagi', 1.6, 2.8], ['balkabagi', 3.8, 0.2],
      ['kirik_cit', -5.4, -1.6], ['cit', -4.4, -1.6], ['cit', -3.4, -1.6], ['kirik_cit2', -2.2, -1.6], ['kirik_cit3', 0.4, -1.6], ['cit', 1.4, -1.6], ['kirik_cit', 2.6, -1.6], ['kirik_cit2', 4.6, -1.6],
      ['kirik_cit3', -5.4, 4.8], ['cit', -4.4, 4.8], ['kirik_cit2', 1, 4.9], ['kirik_cit', 5.2, 4.8],
      ['aycicegi', 5, 2.6], ['aycicegi', -5, 2.4], ['korkuluk', 6.8, 1.6], ['fici', -6.8, 0],
    ],
  },
  // Deri cadir, yanan ates, iki deri germe cercevesi
  31: {
    dosya: 'avci-kampi',
    yol: [[2, -0.2, 4.4, 1.9], [0, 2, 2, 1.4]],
    nesne: [
      ['cadir_deri', -1.4, -2.2], ['kamp_atesi', 2.6, 0], ['deri_germe', 6, -2], ['deri_germe', 9, -1.4], ['oturak_kutuk', 5.4, 0.6, true],
      ['odun', 8.6, 1], ['kutuk_balta', -0.4, 0], ['kemik', 4, 1.6], ['fici', 1.4, -2.2],
    ],
    spawn: [['npc_hunter', 0.8, 1.4]],
  },
  // Koku sokulmus yosunlu dev govde, dibinde mantarlar
  32: {
    dosya: 'devrik-agac',
    nesne: [['devrik_dev_agac', 0, 0.6], ['mantar', -3, 1.6], ['mantar', -2.2, 1.9], ['mantar', 3.4, 1.7], ['uzun_ot', 6.6, 1.4], ['cali', -7, -0.6], ['kaya_o', -6.6, -2.4]],
  },
  // Kumsala vurmus delik sandal, suruklenmis dal
  33: {
    dosya: 'sandal',
    nesne: [['sandal_delik', -0.4, 1.5], ['fici', 3.6, 2.4], ['suruklenmis_dal', -4.6, -0.4], ['kabuk', 2.2, 2.6], ['kirik_cit2', 5, 1.8]],
  },
  // Dag yolunun dirseginde durak: araba yolun kuzeyinde bekler; levha dirsekte, fener arabanin onunde
  34: {
    dosya: 'dag-duragi',
    yol: [[3.4, 2.6, 7, 2.6], [-1.4, 3, 3, 2.2]],
    nesne: [['araba_duragi', 0.4, 0.4], ['fener', 9, 1], ['yol_levhasi', -2.4, 2.4], ['saman_yigini', 11.8, 0.4]],
    spawn: [['station_coach', 5.8, 1.6, { label: 'Dağ Yolu Durağı' }]],
  },
  // Koy yolunun kuzeyinde durak; araba yolun kavsinin ustunde
  35: {
    dosya: 'koy-duragi',
    yol: [[-3, 3.4, 6.4, 2.6], [2.4, 2.4, 3.6, 2.2]],
    nesne: [['araba_duragi', 0.2, -0.2], ['fener', -2.9, 0.6], ['yol_levhasi', 4.4, 1.4], ['yemlik', -10.2, 1.8]],
    spawn: [['station_coach', -5.9, 2.6, { label: 'Köy Yolu Durağı' }]],
  },
  // Tas vadi yolunun kuzeyinde durak; araba yolun kenarinda, doguya donuk
  36: {
    dosya: 'vadi-duragi',
    yol: [[3, 1.8, 6.6, 1.9], [-2, 1.4, 3, 1.6]],
    nesne: [['araba_duragi', 0.2, -0.6], ['fener', 9.2, 1.2], ['yol_levhasi', -3.6, 0.8], ['kuyu', -7, -0.8], ['ic_cuval', 3, 0.2]],
    spawn: [['station_coach', 5.9, 1.7, { label: 'Vadi Yolu Durağı' }]],
  },
};
