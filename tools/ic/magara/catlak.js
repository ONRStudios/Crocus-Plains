/**
 * tools/ic/magara/catlak.js
 * ---------------------------------------------------------------------------
 * CATLAK: ucuncu kattan yeryuzune cikan yarik. Magaranin kaya yuzune (boya.js) dayanir,
 * ayagi yuzun dibindedir; oyuncu ona guneyden yurur.
 *
 * Yapistirilmis kapi gibi durmasin diye resimde duvar YOKTUR: yalniz yarik ve iki
 * yaninda bir iki piksellik kirik dudak vardir, kaya yuzunun paletinden (doku.js
 * RENK.yuz). Gerisi saydam: altindan gercek duvar gorunur. Icindeki soluk gun isigi
 * yalniz renktir; isik kaynagi ve gece maskesi yok, karanlikta kayayla birlikte kararir.
 * ---------------------------------------------------------------------------
 */
import { hex } from '../../dunya/firca.js';
import { Tuval, elips, parca } from '../../dunya/yer/ortak.js';
import { RENK, ton, dalga } from './doku.js';
import { ayaktan } from './cizimOrtak.js';

/** Gun isigi, koyudan aciga: griye yakin, mavi olursa su gibi durur. */
const GUN = ['#242328', '#38383c', '#535457', '#737677', '#959a9a', '#b5baba', '#d3d7d6'].map(hex);

/* Satirlar: UC'tan TEPE'ye kilcal cizgi, TEPE'den AYAK'a acik yarik, TABAN'dan AYAK'a gecidin zemini. */
const EN = 32, UC = 2, TEPE = 9, TABAN = 36, AYAK = 42;
const ALT = 5;                                             // ayagin altinda: dokulmus taslar, yere vuran aydinlik
/* Kirik cizgiler [y, x]: yarigin iki kenari, icinde arkadaki aydinligin iki kenari. */
const SOL = [[UC, 20], [5, 18], [TEPE, 17], [13, 14.4], [18, 14], [23, 10.4], [29, 9.4], [35, 10.6], [AYAK, 8]];
const SAG = [[UC, 21], [5, 19], [TEPE, 19.6], [15, 20], [20, 22.4], [27, 21.6], [33, 23.6], [AYAK, 23]];
const GUN_SOL = [[TEPE, 18.4], [12, 17], [17, 16.4], [20, 13.8], [25, 14.4], [29, 12.4], [34, 13.4], [AYAK, 12.4]];
const GUN_SAG = [[TEPE, 19.4], [12, 19.4], [17, 18.8], [21, 20.6], [26, 20], [30, 20.8], [34, 19.8], [AYAK, 20.8]];
/* Yariktan kayaya yayilan ince catlaklar [x, y]. */
const INCE = [[13, 14], [12, 13], [12, 12], [11, 11], [10, 11], [22, 18], [23, 19], [24, 19], [25, 20], [25, 21], [26, 22]];
/* Dokulmus taslar [x, y, yaricap]: yarigin iki dibinde, ortasi acik. */
const TASLAR = [[5.6, 41, 3.4], [24.6, 41.6, 3], [27.6, 43, 1.7], [9.4, 43.6, 1.6]];

export function catlak() {
  const t = new Tuval(EN, AYAK + ALT);
  yereVuran(t);
  for (const [x, y] of INCE) t.koy(x, y, RENK.yuz[1]);
  for (let y = UC; y < TEPE; y++) kilcal(t, y);
  for (let y = TEPE; y < AYAK; y++) yarik(t, y);
  for (const tas of TASLAR) dokulmus(t, ...tas);
  return ayaktan(t, ALT);
}

/** Kirik cizginin y satirindaki x'i. */
function kenar(cizgi, y) {
  const i = Math.max(1, cizgi.findIndex(([v]) => v >= y)), [y0, x0] = cizgi[i - 1], [y1, x1] = cizgi[i];
  return Math.round(x0 + (x1 - x0) * (y - y0) / (y1 - y0));
}

/** Tepe: koyu cizgi. Alcak bir yuzde kayanin karanlik ustune tassa da gorunmez. */
function kilcal(t, y) {
  for (let x = kenar(SOL, y); x < kenar(SAG, y); x++) t.koy(x, y, RENK.yuz[1]);
}

/** Yarigin bir satiri: dudak, kayanin kalinligi, arkadaki aydinlik (altta gecidin zemini), kalinlik, dudak. */
function yarik(t, y) {
  const sol = kenar(SOL, y), sag = kenar(SAG, y), gunSol = kenar(GUN_SOL, y), gunSag = kenar(GUN_SAG, y);
  dudak(t, y, sol, sag);
  for (let x = sol; x < gunSol; x++) t.koy(x, y, icDuvar(x, y, x - sol, gunSol - 1 - x, 0.2));
  for (let x = gunSag; x < sag; x++) t.koy(x, y, icDuvar(x, y, sag - 1 - x, x - gunSag, 1.4));
  for (let x = gunSol; x < gunSag; x++) {
    const kenarda = x === gunSol || x === gunSag - 1;
    t.koy(x, y, y >= TABAN ? gecitZemini(x, y) : gunIsigi(x, y, kenarda));
  }
}

/** Kirik kenarlar: soldaki golgede kalir, sagdaki sol ustten gelen isiga bakar. */
function dudak(t, y, sol, sag) {
  const kalin = (yan) => 1 + Math.round(dalga(yan * 40, y, 5, 421) * 1.6);
  for (let i = 1; i <= kalin(0); i++) t.koy(sol - i, y, ton(RENK.yuz, i === 1 ? 2.6 : 4.2, sol - i, y, 0.6));
  for (let i = 0; i < kalin(1); i++) t.koy(sag + i, y, ton(RENK.yuz, i === 0 ? 6.3 : 5, sag + i, y, 0.6));
}

/**
 * Kayanin kalinligi, girintili cikintili. disa / ice: yarigin kenarina ve aydinliga uzaklik (px);
 * acik: o yanin temel tonu. Aydinliga degen piksel ondan pay alir.
 */
function icDuvar(x, y, disa, ice, acik) {
  if (ice === 0 && y > TEPE + 3) return ton(RENK.yuz, 4.6 + acik * 0.6 - y * 0.04, x, y, 0.8);
  const cikinti = dalga(x * 2, y, 6, 432) > 0.62 ? 0.9 : 0;
  return ton(RENK.yuz, acik + disa * 0.4 + cikinti, x, y, 0.7);
}

/** Arkadaki soluk gun isigi: ortada en acik, dar tepede ve asagida soner. */
function gunIsigi(x, y, kenarda) {
  const sonme = Math.max(0, 14 - y) * 0.25 + Math.max(0, y - 20) * 0.14 + (kenarda ? 0.9 : 0);
  return ton(GUN, 6.3 - sonme + (dalga(x, y, 7, 433) - 0.5) * 0.8, x, y);
}

/** Gecidin zemini: aydinlik arkadan vurur, one dogru koyulasir. */
function gecitZemini(x, y) {
  return ton(RENK.zemin, 6.6 - (y - TABAN) * 0.55 + (dalga(x, y * 2, 4, 434) - 0.5) * 1.4, x, y, 0.8);
}

/** Esigin onunde yere vuran aydinlik: zemini hafifce acar, kenarda seyrelir. */
function yereVuran(t) {
  const renk = [...RENK.zemin[7].slice(0, 3), 110];
  for (let y = AYAK; y < AYAK + ALT; y++) for (let x = 0; x < EN; x++) {
    const q = Math.hypot((x + 0.5 - EN / 2) / 9, (y + 0.5 - AYAK) / 4.6);
    if (q < 0.6 || (q < 1 && (x + y) % 2 === 0)) t.koy(x, y, renk);
  }
}

/** Yariktan dokulmus tas; isik sol ustten. */
function dokulmus(t, cx, cy, yari) {
  const renk = (x, y) => ton(RENK.yuz, 5 - (x - cx) / yari * 1.1 - (y - cy) / yari * 1.6, x, y, 0.5);
  parca(t, (b) => elips(b, cx, cy, yari, yari * 0.8, renk), RENK.yuz[1]);
}
