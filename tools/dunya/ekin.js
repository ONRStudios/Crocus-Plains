// Tarla topragi (kuru, islak, yikik) ve ekinlerin buyume seritleri - nesne.js ve kaynak.js ile
// ayni tarz: sol-ust isik, dama gecis, ekinde bitki basina 1 px koyu kontur. Her fonksiyon bir
// Tuval doner; tablo kaynakSeti.js, uretec gen:kaynak.
//
// Kurallar:
//   - Toprak 16x16, TAM OPAK ve kenarsiz: yan yana tarlalar tek buyuk tarla gorunur. 8 px'te bir
//     yatay karik; dalgasi 16 px'te bir tekrar eder, alt satir altindaki karonun ustune baglanir.
//   - Islak toprak kurunun AYNI cizimi: palet koyulasir, karikte su parlar; keseklerin yeri oynamaz.
//   - Ekin seridi 4 hucre, hucre 16x20: alt 16 satir karonun kendisi, 4 px yukari tasar. Bitkiler
//     on karigin sirtinda durur.
//   - OLGUN renkleri yalniz son hucrede kullanilir: tarlaya uzaktan bakan oyuncu toplama vaktini
//     renkten anlar. Ilk uc asama yesildir.
import { Tuval } from './firca.js';
import { YOSUN } from './nesne.js';
import { parca } from './kaynak.js';

// ---------------------------------------------------------------------------
// TOPRAK
// ---------------------------------------------------------------------------
// cukurdan sirta 5 ton
const KURU = ['#5c3c28', '#704a30', '#855a39', '#976842', '#ab7b50'];
const ISLAK = ['#33221e', '#412c25', '#50372c', '#604334', '#73523f'];
const CORAK = ['#584234', '#6f5643', '#856a51', '#977b5f', '#a98d6f'];
const SU = ['#5d6672', '#8b97a6'];                        // islak karikte biriken su

/** Karigin kesiti, yukaridan asagi: isik alan sirt (4), golgeli yamac, cukur (0). Buruk sayi: dama gecis. */
const KESIT = [4, 3.5, 3, 2.5, 2, 1.5, 0.5, 0.5];
const DALGA = [0, 0, 1, 1, 1, 0, 0, 0, 0, -1, -1, -1, 0, 0, 0, 0];
/** (x, y)'nin tonu 0-4. Karonun ust ve alt kenari yamaca denk gelir: ek yeri belli olmaz. */
function karik(x, y) {
  const v = KESIT[(y + 11 - DALGA[x]) % 8];
  return Number.isInteger(v) ? v : (x + y) % 2 ? Math.ceil(v) : Math.floor(v);
}
/** Kesekler: [x, y] sol ust kosesi; 2x2, ustu aydinlik, alti golgeli. */
const KESEK = [[2, 2], [10, 1], [6, 7], [13, 8], [4, 10], [9, 14], [14, 15]];
const SU_IZI = [[3, 4], [4, 4], [11, 11], [12, 11], [13, 11]];
/** Catlaklar: boydan boya bir ana damar (sol kenar = sag kenar) ve iki kol; alt kenar ust kenara baglanir. */
const CATLAK = [[0, 9], [1, 9], [2, 10], [3, 9], [4, 8], [5, 7], [6, 7], [7, 8], [8, 9], [9, 9], [10, 8], [11, 7], [12, 7], [13, 6], [14, 7], [15, 8],
  [8, 10], [7, 11], [7, 12], [6, 13], [6, 14], [5, 15], [5, 0], [5, 1], [4, 2], [4, 3], [11, 6], [12, 5], [12, 4]];
/** Yabani ot tutamlari: [x, dip satiri, resim]. */
const TUTAM = [[10, 4, 0], [2, 14, 0], [12, 13, 1], [1, 4, 1]];
const TUTAM_RESIM = [['c.c..', 'b.b.c', '.bbb.', '.aab.'], ['..c.', 'c.b.', '.bb.', '.ab.']];

/** Tarlanin topragi. @param {'kuru'|'islak'|'yikik'} hal */
export function tarla(hal) {
  const t = new Tuval(16, 16), yikik = hal === 'yikik';
  const P = { kuru: KURU, islak: ISLAK, yikik: CORAK }[hal];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = karik(x, y);
    t.koy(x, y, P[yikik ? 1 + Math.round(v / 2) : v]);                        // yikikta karikler silinmis
  }
  KESEK.forEach(([x, y]) => [[0, 0, 4], [1, 0, 3], [0, 1, 2], [1, 1, 1]].forEach(([dx, dy, v]) => t.koy((x + dx) % 16, (y + dy) % 16, P[v])));
  if (hal === 'islak') SU_IZI.forEach(([x, y], i) => t.koy(x, y, SU[i % 2]));
  if (!yikik) return t;
  CATLAK.forEach(([x, y]) => t.koy(x, (y + 1) % 16, P[4]));                    // catlagin isik alan alt dudagi
  CATLAK.forEach(([x, y]) => t.koy(x, y, P[0]));
  TUTAM.forEach(([x, y, k]) => t.izgara(TUTAM_RESIM[k], { a: YOSUN[0], b: YOSUN[1], c: YOSUN[2] }, x - 2, y - 3));
  return t;
}

// ---------------------------------------------------------------------------
// EKINLER
// ---------------------------------------------------------------------------
/** Buyuyen ekinin yesili, koyudan aciga: her ekinin yesili ayri. */
const YESIL = {
  wheat: ['#4a7030', '#6f9a3c', '#98c050', '#c2dc78'],
  potato: ['#2c5a30', '#3f7a3c', '#5a9a48', '#84c460'],
  carrot: ['#357a34', '#55a043', '#86cc5c', '#b8ea86'],
};
const BASAK = ['#c08a2e', '#e0b040', '#f6d46c', '#fff0ae'];
const YUMRU = ['#a87f4a', '#ceaa6c', '#ecd29c'];                             // ortasi crops.json ripeColor
const HAVUC = ['#cc5a1e', '#ee8130', '#ffae5c'];
/** Yalniz olgun hucrede bulunan renkler (tests/yapi-cizim.test.mjs 2.3). */
export const OLGUN = { wheat: BASAK, potato: YUMRU, carrot: HAVUC };

/** Izgara harfleri: a-d ekinin yesili, 0-3 olgun rengi (ikisi de koyudan aciga). */
const harfler = (id) => ({
  ...Object.fromEntries(YESIL[id].map((c, i) => ['abcd'[i], c])), ...Object.fromEntries(OLGUN[id].map((c, i) => [i, c])),
});

/**
 * Ekin tarifi: `bitki` yerleri [orta x, dip satiri] arkadan one; `asama` her asamada TEK
 * bitkinin izgarasi (son satiri dip satirina, ortasi orta x'e gelir); `onde` yalniz olgun
 * hucrede bitkilerin onune konan parcalar.
 */
const TARIF = {
  // Bugday: dik ve ince, dar uc sap
  wheat: {
    bitki: [[8, 16], [3, 17], [13, 17]],
    asama: [
      ['.d.', '.cb', '.b.'],
      ['..d', 'c.c', 'cbc', 'bb.', '.bb', '.a.', '.a.'],
      ['.d.', 'dcb', 'cba', 'dcb', 'cba', 'cb.', '.bc', '.b.', 'cb.', '.a.', '.a.', '.a.'],
      ['.3.', '32.', '321', '210', '321', '210', '.1.', '.1.', '21.', '.12', '.1.', '.1.', '.0.', '.0.'],
    ],
  },
  // Patates: alcak, genis, yuvarlak yaprakli oba
  potato: {
    bitki: [[11, 16], [5, 17]],
    asama: [
      ['.cd.', 'bccb'],
      ['.dc.d.', 'dcbdcb', 'cbacba', '.b.bb.'],
      ['..dc.dc.', '.dcbdcb.', 'dcbacbad', 'cbadcbcb', '.bdcbabb', '.cbbaab.', '..ba.b..'],
      ['..dc.dc.', '.dcbdcb.', 'dcbacbad', 'cbadcbcb', '.bdcbabb', '.cbbaab.', '..ba.b..'],
    ],
    onde: { yer: [[8, 16], [3, 17], [13, 17]], izgara: ['.21.', '2110', '.10.'] },   // sokulen yumrular
  },
  // Havuc: dar dipten yelpaze gibi acilan tuylu yapraklar
  carrot: {
    bitki: [[11, 16], [4, 17]],
    asama: [
      ['c..c', '.bb.'],
      ['d...d', '.c.c.', '.bcb.', '..b..', '..a..'],
      ['.d..d..', 'd.c.c.d', '.c.c.c.', 'c.bcb.c', '.b.b.b.', '..bbb..', '..bab..', '...a...', '...a...'],
      ['.d..d..', 'd.c.c.d', '.c.c.c.', 'c.bcb.c', '.b.b.b.', '..bbb..', '..bab..', '.2211..', '.2110..', '..10...'],
    ],
  },
};

/** Ekinin buyume seridi (64x20, dort asama). @param {'wheat'|'potato'|'carrot'} id */
export function ekin(id) {
  const { bitki, asama, onde } = TARIF[id], t = new Tuval(64, 20), renk = harfler(id);
  asama.forEach((izgara, i) => {
    const h = new Tuval(16, 20);
    const koy = (resim) => ([x, dip]) => parca(h, (b) => b.izgara(resim, renk, x - (resim[0].length >> 1), dip - resim.length + 1));
    bitki.forEach(koy(izgara));
    if (onde && i === asama.length - 1) onde.yer.forEach(koy(onde.izgara));
    t.bas(h, i * 16, 0);
  });
  return t;
}
