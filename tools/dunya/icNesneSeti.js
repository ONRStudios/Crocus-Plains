/**
 * tools/dunya/icNesneSeti.js
 * ---------------------------------------------------------------------------
 * ic_nesne karo setinin TABLOSU (ic mekanlarin nesneleri; simdilik magaranin ayakta
 * duran susleri): hangi cizim, kac kare, hangi Tiled ozellikleri, hangi yuzey maskesi.
 * Cizimler tools/ic/magara/cizim.js, yazici nesneYaz.js; ozelliklerin anlami
 * nesneSeti.js ve yerNesneSeti.js'teki ile ayni.
 *
 * KIMLIK = SIRA. Haritalar karoyu numarasiyla tutar: yeni nesne yalniz SONA eklenir.
 *
 * AYAK ve RESMIN ALTI ayri yerdir: ayagin altinda birkac satir golge ya da etek kalir.
 * `derinlik` bu paydir (cizimden okunur). Haritada nesne resmin altindan tutulur:
 * nesnenin y'si = ayagin y'si + derinlik.
 * Uc karo tutanlar (obek, sutun, halat_inis) x = n,5 karoya konur: kapanan uc karo ancak
 * orada cizimin altinda ortalanir, tam sayida biri sagda bos gorunen yere duser.
 *
 * taban "dx,dy,w,h" resmin alt ortasina gore. Kapladigi karo sayisi, nesne nereye
 * konursa konsun aynidir (tests/ic-nesne 9.2): 48 px her yerde uc sutun, 16 px'ten dar
 * olan tek karo tutar. Uclulerde -23: ayak tam karo cizgisindeyse orta karo sagdakidir,
 * tek karolularla ayni kural.
 * Hepsi 'alcak': isik, gorus ve ok gecer; karanlikta bir dikit salonu ikiye bolmesin.
 *
 * Isikli olanlar (mum, isildayan mantar) isigini kendi `isik` alanindan verir; ayni yere
 * haritanin `lights` katmaninda isik konmaz. Yuzey maskesi yalniz onlarda vardir: maskesi
 * olup isigi olmayan nesne pencere sayilir ve sicak hale alir. Kazilan kristal burada
 * degil, bir kaynaktir (kaynakSeti.js).
 * ---------------------------------------------------------------------------
 */
import { Tuval } from './firca.js';
import { renkKumesi } from './maske.js';
import * as C from '../ic/magara/cizim.js';

const memo = (f) => { let t = null; return () => t || (t = f()); };

/* Ozellik kaliplari. */
const kati = (taban, ek) => ({ taban, engel: 'alcak', ...ek });
/* Uzunlar soluk: arkasinda kalan oyuncu ustlerinden yari saydam gorunur. */
const UZUN = { soluk: true };
const KUCUK = '-6,-9,12,7', TEK = '-7,-9,14,7', UCLU = '-23,-16,48,16', INIS = '-23,-32,48,32';
/*
 * Catlak kayanin parcasidir. `yer`: zeminle birlikte cizilir, boylece ardindaki boyali
 * duvarla AYNI isigi alir (ayakta duranin yuzu ayaginin onundeki yerden aydinlanir, duvar
 * oyle degil: yarik kayadan ayri parlardi). Tabani yok: durdugu kaya zaten kati, taban
 * onundeki yurunen karoyu da kapatabilirdi.
 */
const DUVARDA = { yer: true };

const MANTAR = { isik: 'mantar', isikY: 6, yuzey: true };
const MUM = { kareMs: 170, isik: 'mum', isikY: 9, yuzey: true };
const parlayan = (renkler) => ({ isik: renkKumesi(renkler) });

/** 1..n: ad1, ad2... */
const cesit = (n, satir) => Array.from({ length: n }, (_, i) => satir(i + 1));

// ad, cizim(ler): her oge bir kare, ozellikler, parlayan renkler
const TABLO = [
  ...cesit(4, (i) => [`dikit_k${i}`, () => [C.dikit(i, 7 + i % 2, 11 + i * 2)], kati(KUCUK)]),
  ...cesit(4, (i) => [`dikit_o${i}`, () => [C.dikit(i + 4, 10 + i % 3, 20 + i * 3)], kati(TEK)]),
  ...cesit(4, (i) => [`dikit_b${i}`, () => [C.dikit(i + 8, 14 + i % 3, 34 + i * 4)], kati(TEK, UZUN)]),
  ...cesit(4, (i) => [`obek${i}`, () => [C.dikitObek(i)], kati(UCLU, UZUN)]),
  ...cesit(4, (i) => [`sutun${i}`, () => [C.sutun(i)], kati(UCLU, UZUN)]),
  ...cesit(3, (i) => [`isikmantar${i}`, () => [C.minikMantar(i, 'isik')], MANTAR, C.MANTAR_ISIGI]),
  ...cesit(3, (i) => [`kese${i}`, () => [C.kese(i)], kati(TEK)]),
  ['mum', () => [0, 1, 2, 1].map(C.mum), MUM, C.MUM_ALEVI],
  ['halat_inis', () => [C.halatInis()], kati(INIS)],
  ['halat_cikis', () => [C.halatCikis()], kati(TEK, UZUN)],
  ['catlak', () => [C.catlak()], DUVARDA],
];

/** Kareleri yan yana tek seride basar. */
function serit(kareler) {
  const [{ t: ilk }] = kareler, t = new Tuval(ilk.w * kareler.length, ilk.h);
  kareler.forEach((k, i) => t.bas(k.t, i * ilk.w, 0));
  return t;
}

/** IC_NESNELER: [{ ad, ciz, kare, ozellik, maske?, maskeAyar? }] (nesneSeti.js NESNELER bicimi). */
export const IC_NESNELER = TABLO.map(([ad, f, ozellik, isikli]) => {
  const kareler = f(), [{ t, oy }] = kareler;
  return {
    ad, ciz: memo(() => serit(kareler)), kare: kareler.length,
    ozellik: { kare: kareler.length, derinlik: t.h - oy, ...ozellik },
    ...(isikli ? { maske: 'fener', maskeAyar: parlayan(isikli) } : {}),
  };
});
