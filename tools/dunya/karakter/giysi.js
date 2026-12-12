/**
 * tools/dunya/karakter/giysi.js
 * ---------------------------------------------------------------------------
 * GIYSI KATMANLARI - gomlek, pantolon, cizme; ciplak figurun (K3) ustune bolge boyar.
 *
 * Her giysi bir kaliptir (bicim) ve bir palettir (renk); ayni kalibin her paleti ayni
 * alfa maskesini verir (uc gomlek ayni bicim). Kalip iskeletin bolgelerinden cizilir,
 * boylece her yon ve pozda figure piksel piksel oturur:
 *
 *   gomlek   t govde, T govde golgesi, o kol (uzun kol, bilege kadar; el ciplak kalir)
 *   pantolon w bel, p bacak
 *   cizme    a ayak
 *
 * Giysi, boyadigi bolgeye 4-komsu anahat (k) piksellerini INK cizer: tek basina da
 * figurun ustunde bir giysi olarak okunur. Kafa bolgesine (s,d,D,y,g,m) piksel koymaz;
 * modul yuklenirken denetlenir.
 *
 * Tonlar (taslak tarzi, iki ton + 1 px ayrinti):
 *   A ana ton   B golge tonu   C ayrinti (dikis / kirisim, 1 px)
 * Ayrinti yalniz kalibin boyadigi pikselin tonunu degistirir, bicimi degistirmez.
 *
 *   gomlekCiz({ A, B, C })  pantolonCiz({ A, B, C })  cizmeCiz({ A, B })  -> Tuval(128, 128)
 *
 * Zirh (zirh.js) ayni makineyi kullanir: kalipCiz, kalipDenetle, kalipPikselleri; zirhin
 * kalibi bolgeye ek olarak `ek` ile bolgenin bir kismini (omuzluk, kolcak) bicime katar.
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { YONLER, POZLAR, FIGUR_EN, figur } from './iskelet.js';
import { katmanCiz } from './katman.js';

const KAFA = 'sdDygm';
const KOMSU = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/*
 * Kalip: bolge {harf: ton} ve ayrinti(yon, adim) -> [[gx, gy, ton]].
 * Ayrinti izgara koordinatinda (figur kutusu, sutun 0..15, satir 0..19) asagi, yukari ve
 * sag bakis icin yazilir; sol bakis sag bakisin aynasidir (K2). adim: kapali pozda 1
 * (govde satirlari 1 px iner, bacak ve ayak satirlari yerinde kalir).
 */
const GOMLEK = {
  bolge: { t: 'A', T: 'B', o: 'B' },
  ayrinti: (yon, adim) => ({
    // yaka: boyun altinda 2 px dikis
    asagi: [[7, 12 + adim, 'C'], [8, 12 + adim, 'C']],
    // ense yakasi
    yukari: [[6, 12 + adim, 'B'], [7, 12 + adim, 'B'], [8, 12 + adim, 'B'], [9, 12 + adim, 'B']],
    // yaka onde; yakin kolun arkasindaki kirisim (kol govdeden ayrilsin)
    sag: [[10, 12 + adim, 'C'], [7, 13 + adim, 'C'], [7, 14 + adim, 'C'], [7, 15 + adim, 'C']],
  })[yon],
};
/* Bel golge tonunda (kemer bandi; gomlegin etegi ile bacak arasini ayirir), bacak ana ton. */
const PANTOLON = {
  bolge: { w: 'B', p: 'A' },
  ayrinti: (yon, adim) => ({
    asagi: [],
    yukari: [],
    // yan bakista adimda bacak catali (iki ayagin arasindaki bosluk ustunde kirisim)
    sag: adim ? [[7, 18, 'C']] : [],
  })[yon],
};
/* Cizme yalniz ayak: iskelette bacak tek satir, bilek de ortulse pantolon yalniz belde kalirdi. */
const CIZME = {
  bolge: { a: 'A' },
  ayrinti: (yon, adim) => ({
    // burun parlakligi: on bakista ic yan, yan bakista ayagin onu (adimda iki ayak)
    asagi: adim ? [[6, 19, 'B'], [9, 19, 'B']] : [[5, 19, 'B'], [10, 19, 'B']],
    yukari: [],
    sag: adim ? [[5, 19, 'B'], [10, 19, 'B']] : [[9, 19, 'B']],
  })[yon],
};

/**
 * Kalibin bir figurdeki pikselleri: Map(gy * FIGUR_EN + gx -> ton); ton 'k' INK anahattir.
 * Sol bakis sag bakisin aynasidir (K2). Istege bagli kalip.ek(fig, yon, adim) bicime figurun
 * bolge pikselleri ekler ([[gx, gy, ton]]; ornek: zirhin omuzlugu `o` bolgesinin bir kismi).
 */
export function kalipPikselleri(kalip, yon, poz) {
  if (yon === 'sol') {
    const sag = kalipPikselleri(kalip, 'sag', poz), ayna = new Map();
    for (const [i, ton] of sag) ayna.set(i - (i % FIGUR_EN) + FIGUR_EN - 1 - (i % FIGUR_EN), ton);
    return ayna;
  }
  const fig = figur(yon, poz), adim = poz === 'kapali' ? 1 : 0;
  const h = (x, y) => (fig.satirlar[y] || '')[x] || '.';
  const piksel = new Map();
  fig.satirlar.forEach((s, gy) => [...s].forEach((c, gx) => { if (kalip.bolge[c]) piksel.set(gy * FIGUR_EN + gx, kalip.bolge[c]); }));
  for (const [gx, gy, ton] of kalip.ek ? kalip.ek(fig, yon, adim) : []) {
    if (h(gx, gy) === '.' || h(gx, gy) === 'k') throw new Error(`Giysi eki ${yon}/${poz} (${gx},${gy}): figurun bolge pikselinde degil`);
    piksel.set(gy * FIGUR_EN + gx, ton);
  }
  // kenar anahati: boyanan piksele 4-komsu anahat pikseli
  const bicim = new Set(piksel.keys());   // anahat kendi komsusunu buyutmesin
  const boyali = (x, y) => x >= 0 && x < FIGUR_EN && bicim.has(y * FIGUR_EN + x);
  fig.satirlar.forEach((s, gy) => [...s].forEach((c, gx) => {
    if (c === 'k' && KOMSU.some(([dx, dy]) => boyali(gx + dx, gy + dy))) piksel.set(gy * FIGUR_EN + gx, 'k');
  }));
  for (const [gx, gy, ton] of kalip.ayrinti(yon, adim)) {
    const i = gy * FIGUR_EN + gx;
    // ayrinti bicimi degistirmez: yalniz kalibin boyadigi (anahat disi) pikselin tonu
    if (!piksel.has(i) || piksel.get(i) === 'k') throw new Error(`Giysi ayrıntısı ${yon}/${poz} (${gx},${gy}): kalıbın boyadığı pikselde değil`);
    piksel.set(i, ton);
  }
  return piksel;
}

/** Kalip denetimi (modul yuklenirken cagrilir): kafaya tasan giysi katman uretmesin. */
export function kalipDenetle(ad, kalip) {
  for (const yon of YONLER) for (const poz of POZLAR) {
    const fig = figur(yon, poz);
    for (const i of kalipPikselleri(kalip, yon, poz).keys()) {
      const gx = i % FIGUR_EN, gy = Math.floor(i / FIGUR_EN), c = fig.satirlar[gy][gx];
      if (KAFA.includes(c)) throw new Error(`Giysi kalıbı ${ad}/${yon}/${poz}: kafa bölgesine piksel (${gx},${gy} "${c}")`);
    }
  }
}

const GIYSI_KALIPLARI = { gomlek: GOMLEK, pantolon: PANTOLON, cizme: CIZME };
for (const [ad, kalip] of Object.entries(GIYSI_KALIPLARI)) kalipDenetle(ad, kalip);

/** Giysi katmani: kalip ve palet ({ A, B, C ... }; kalibin kullandigi her ton). */
export function kalipCiz(kalip, renk) {
  const harita = { k: INK, ...renk };
  return katmanCiz((t, ox, oy, yon, kare, fig) => {
    for (const [i, ton] of kalipPikselleri(kalip, yon, kare % 2 ? 'kapali' : 'acik')) {
      if (!harita[ton]) throw new Error(`Giysi paletinde "${ton}" tonu yok`);   // eksik ton maskeyi delmesin
      t.koy(ox + fig.x0 + (i % FIGUR_EN), oy + fig.y0 + Math.floor(i / FIGUR_EN), harita[ton]);
    }
  });
}

export const gomlekCiz = (renk) => kalipCiz(GOMLEK, renk);
export const pantolonCiz = (renk) => kalipCiz(PANTOLON, renk);
export const cizmeCiz = (renk) => kalipCiz(CIZME, renk);
