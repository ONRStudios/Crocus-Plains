/**
 * tools/dunya/karakter/zirh.js
 * ---------------------------------------------------------------------------
 * ZIRH KATMANLARI - yelek, gogusluk, eldiven, zirhli eldiven, dizlik, metal cizme.
 * Basliklar (sapka, kep, migfer) baslik.js'te.
 *
 * Giysilerle ayni makine (giysi.js kalipCiz): kalip iskeletin bolgelerinden cizilir, kenar
 * anahati INK, 1 px ayrinti yalniz ton degistirir, sol bakis sag bakisin aynasi (K2).
 * Zirhin kalibi `ek` ile bir bolgenin bir kismina ayri ton verir (omuzluk, kolcak).
 *
 * Ruling 10: gogus ve bacak yuvasinda tek esya olur (gomlek ile yelek/gogusluk, pantolon
 * ile dizlik ayni yuvada); altina bir sey giyilemedigi icin yuvanin parcasi bolgenin
 * TAMAMINI orter, deri gorunmez:
 *
 *   yelek          t/T govde + o kol (deri ceket: kollar koyu deri, bilege kadar; el acik)
 *   gogusluk       t/T + o (bilege kadar zirh kol) + omuzluk: `o`nun ust 2 satiri
 *   eldiven        e el
 *   zirhli eldiven e el + kolcak: elin hemen ustundeki `o` pikseli (el katmani gogusten
 *                  sonra cizilir, kolcak kolun ustune biner)
 *   dizlik         w bel (tasset bandi) + p bacak
 *   metal cizme    a ayak (Ruling 7: bacaga girmez; 1 px burun parlakligi ayagin icinde)
 *
 * Tonlar: A ana, B golge, C koyu (dikis); metalde ayrica P parlak (K6 en acik ton, 1 px).
 * Metal kaliplarin uc kademesi (bakir/demir/celik) ayni kalip, farkli K6 paleti: ayni alfa
 * maskesi. Deri yelek ve eldiven deri paletinden (karakterSeti.js).
 *
 *   yelekCiz, goguslukCiz, eldivenCiz, zirhliEldivenCiz, dizlikCiz, metalCizmeCiz
 *     (renk: { A, B, C } ya da metal { P, A, B, C })  -> Tuval(128, 128)
 * ---------------------------------------------------------------------------
 */
import { kalipCiz, kalipDenetle } from './giysi.js';

const bos = () => [];

/** Figurde verilen harfin pikselleri, izgara koordinatinda [gx, gy]. */
const harfler = (fig, h) => fig.satirlar.flatMap((s, gy) => [...s].flatMap((c, gx) => (c === h ? [[gx, gy]] : [])));

/* Isik sol-ustten: asagi/yukari bakista ekranin solundaki kol, yan bakista yakin kol
 * (govdenin onunde, sutun 8) isikta; obur kol golgede. */
const isikta = (yon, gx) => (yon === 'sag' ? gx < 10 : gx < 8);

/* Omuzluk: `o` bolgesinin en ust 2 satiri; isiktaki kolun ust pikseli 1 px parlak. */
function omuzluk(fig, yon) {
  const kol = harfler(fig, 'o');
  const satirlar = [...new Set(kol.map(([, gy]) => gy))].sort((a, b) => a - b).slice(0, 2);
  return kol.filter(([, gy]) => satirlar.includes(gy)).map(([gx, gy]) => {
    const ust = gy === satirlar[0];
    return [gx, gy, isikta(yon, gx) ? (ust ? 'P' : 'A') : (ust ? 'A' : 'B')];
  });
}

/* Kolcak: elin hemen ustundeki kol pikseli (her el icin); isiktaki kolda parlak. */
const kolcak = (fig, yon) => harfler(fig, 'e')
  .filter(([gx, gy]) => fig.satirlar[gy - 1]?.[gx] === 'o')
  .map(([gx, gy]) => [gx, gy - 1, isikta(yon, gx) ? 'P' : 'A']);

/* YELEK - deri ceket: govde ana ton, kollar koyu deri (yelek kollarin ustunde okunur);
 * on bakista koyu yaka ve ortada on kapanma dikisi, yan bakista onde yaka. */
const YELEK = {
  bolge: { t: 'A', T: 'B', o: 'C' },
  ayrinti: (yon, adim) => ({
    asagi: [[7, 12 + adim, 'C'], [8, 12 + adim, 'C'], [7, 13 + adim, 'B'], [7, 14 + adim, 'B'], [7, 15 + adim, 'B'], [7, 16 + adim, 'B']],
    yukari: [[6, 12 + adim, 'B'], [7, 12 + adim, 'B'], [8, 12 + adim, 'B'], [9, 12 + adim, 'B']],
    sag: [[10, 12 + adim, 'C'], [10, 13 + adim, 'C'], [6, 16 + adim, 'B']],
  })[yon],
};

/* GOGUSLUK - gogus plakasi: boyun oyugu koyu, ortada sirt (1 px parlak, yaninda golge),
 * alt kenar golge bandi; omuzluk, altinda bilege kadar zirh kol (golge tonu). Arkada
 * omurga cizgisi. */
const ALT_BANT = [4, 5, 6, 7, 8, 9, 10, 11];
const GOGUSLUK = {
  bolge: { t: 'A', T: 'B', o: 'B' },
  ek: omuzluk,
  ayrinti: (yon, adim) => ({
    asagi: [[7, 12 + adim, 'C'], [8, 12 + adim, 'C'], [7, 13 + adim, 'P'], [8, 14 + adim, 'B'], [8, 15 + adim, 'B'],
      ...ALT_BANT.map((gx) => [gx, 16 + adim, 'B'])],
    yukari: [[7, 12 + adim, 'B'], [8, 12 + adim, 'B'], [5, 13 + adim, 'P'], [8, 14 + adim, 'B'], [8, 15 + adim, 'B'],
      ...ALT_BANT.map((gx) => [gx, 16 + adim, 'B'])],
    sag: [[10, 12 + adim, 'C'], [9, 13 + adim, 'P'], [5, 16 + adim, 'B'], [6, 16 + adim, 'B']],
  })[yon],
};

const ELDIVEN = { bolge: { e: 'A' }, ayrinti: bos };
const ZIRHLI_ELDIVEN = { bolge: { e: 'A' }, ek: kolcak, ayrinti: bos };

/* DIZLIK - bel tasset bandi (koyu) ve tek satir bacak: her bacagin solu parlak, sagdaki
 * bacagin sagi golge. */
const DIZLIK = {
  bolge: { w: 'C', p: 'A' },
  ayrinti: (yon, adim) => {
    const on = adim ? [[5, 18, 'P'], [10, 18, 'B']] : [[4, 18, 'P'], [11, 18, 'B']];
    return { asagi: on, yukari: on, sag: adim ? [[4, 18, 'P'], [8, 18, 'P'], [10, 18, 'B']] : [[6, 18, 'P'], [9, 18, 'B']] }[yon];
  },
};

/* METAL CIZME - yalniz ayak; burun parlakligi deri cizmeyle ayni yerde (P). */
const METAL_CIZME = {
  bolge: { a: 'A' },
  ayrinti: (yon, adim) => ({
    asagi: adim ? [[6, 19, 'P'], [9, 19, 'B']] : [[5, 19, 'P'], [10, 19, 'B']],
    yukari: adim ? [[6, 19, 'B'], [9, 19, 'B']] : [[5, 19, 'B'], [10, 19, 'B']],
    sag: adim ? [[5, 19, 'P'], [10, 19, 'P'], [4, 19, 'B']] : [[9, 19, 'P'], [6, 19, 'B']],
  })[yon],
};

const ZIRH_KALIPLARI = {
  yelek: YELEK, gogusluk: GOGUSLUK, eldiven: ELDIVEN, zirhliEldiven: ZIRHLI_ELDIVEN, dizlik: DIZLIK, metalCizme: METAL_CIZME,
};
for (const [ad, kalip] of Object.entries(ZIRH_KALIPLARI)) kalipDenetle(ad, kalip);

export const yelekCiz = (renk) => kalipCiz(YELEK, renk);
export const goguslukCiz = (renk) => kalipCiz(GOGUSLUK, renk);
export const eldivenCiz = (renk) => kalipCiz(ELDIVEN, renk);
export const zirhliEldivenCiz = (renk) => kalipCiz(ZIRHLI_ELDIVEN, renk);
export const dizlikCiz = (renk) => kalipCiz(DIZLIK, renk);
export const metalCizmeCiz = (renk) => kalipCiz(METAL_CIZME, renk);
