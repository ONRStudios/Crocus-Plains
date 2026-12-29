// Sahipli arazinin zemini: duz toprak karolari ve cevredeki cimin topraga sarkan kenari. Tarz
// arazi.js ile ayni (sakin zemin, seyrek leke, kenarda cim ucu + koyu dudak). Oyunda
// client/js/render/parselZemin.js dosenir; tablo kaynakSeti.js, uretec gen:kaynak.
//
// Kurallar:
//   - Toprak yoldan (d2) koyu, tarladan (karikli, koyu) acik ve DUZDUR: ucu yan yana ayirt edilir.
//   - Toprak karolari tam opak ve kenarsizdir; her cesit her cesidin yanina gelir.
//   - Kenar karolari saydamdir ve TOPRAK karesinin ustune gelir. Ek yerinde (karonun iki ucu) cim
//     boyu her cesitte aynidir: hangi cesit yan yana gelirse gelsin kirilma olmaz.
import { Tuval, hash, gurultu } from './firca.js';
import { PAL, acikCim } from './arazi.js';

const K = 16;
export const TOPRAK = { taban: '#b28b5d', koyu: '#a27c50', acik: '#bd986a', dip: '#8f6b45' };
/** Toprak ve kenar cesidi sayisi. */
export const CESIT = 4;

/** 4 toprak karosu yan yana (64x16). Cogu bos: lekeler seyrek, tekrar gozu yormaz. */
export function toprak() {
  const t = new Tuval(K * CESIT, K);
  for (let c = 0; c < CESIT; c++) {
    const koy = (x, y, r) => t.koy(c * K + ((x % K) + K) % K, ((y % K) + K) % K, r);
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
      const r = hash(x, y, 300 + c);
      koy(x, y, r < 0.025 ? TOPRAK.koyu : r > 0.975 ? TOPRAK.acik : TOPRAK.taban);
    }
    // Kesek: ustu isik alan, alti golgeli minik kabartma. 0. cesitte yok (sakin karo)
    for (let i = 0; i < [0, 1, 2, 1][c]; i++) {
      const x = 2 + Math.floor(hash(i, 5, 310 + c) * 11), y = 2 + Math.floor(hash(i, 8, 320 + c) * 11);
      koy(x, y, TOPRAK.acik); koy(x + 1, y, TOPRAK.acik); koy(x, y + 1, TOPRAK.koyu); koy(x + 1, y + 1, TOPRAK.koyu); koy(x + 2, y + 1, TOPRAK.koyu);
    }
    if (c === 3) { koy(10, 11, PAL.t3); koy(11, 11, PAL.t2); koy(10, 12, TOPRAK.dip); koy(11, 12, TOPRAK.dip); }   // cakil
  }
  return t;
}

/** Cimin (i)'inci sutunda topraga sarktigi boy, 1-3 px. Uclarda her cesitte 2. */
const boy = (i, c, t) => (i === 0 || i === K - 1 ? 2 : 1 + Math.floor(gurultu(i, c * 7, K, 4, t) * 2.99));

/**
 * Kenarlar 128x80: sutun cesit, satir yon. Satir 0 ustte cim, 1 altta, 2 solda, 3 sagda;
 * satir 4 yalniz caprazi cim olan kose: sol ust, sag ust, sol alt, sag alt.
 * Sol yari (64 px) CIM, sag yari ayni karolarin topraktaki GOLGESI: iki kenarin bulustugu kosede
 * birinin golgesi otekinin cimini ortmesin diye once butun golgeler, sonra butun cimler basilir.
 */
export function toprakKenar() {
  const t = new Tuval(K * CESIT * 2, K * 5), GOLGE = K * CESIT;
  const cimRenk = (x, y) => (hash(x, y, 341) < 0.3 ? PAL.g4 : PAL.g3);
  for (let c = 0; c < CESIT; c++) {
    for (let yon = 0; yon < 4; yon++) {
      const dik = yon > 1, ters = yon % 2 === 1;
      for (let i = 0; i < K; i++) {
        const b = boy(i, c, 330 + yon);
        for (let d = 0; d <= b + 1; d++) {
          const e = ters ? K - 1 - d : d, x = dik ? e : i, y = dik ? i : e;
          const renk = d < b - 1 ? cimRenk(x, y) : d === b - 1 ? PAL.g2 : d === b ? TOPRAK.dip : hash(x, y, 342 + yon) < 0.5 ? TOPRAK.koyu : null;
          if (renk) t.koy((d < b ? 0 : GOLGE) + c * K + x, yon * K + y, renk);
        }
      }
    }
    // Kose ucu: iki komsusu da toprak, caprazi cim
    const sag = c % 2, alt = c > 1;
    const UC = ['gGd', 'Gdk', 'dk.'];
    UC.forEach((sat, y) => [...sat].forEach((h, x) => {
      const renk = { g: PAL.g3, G: PAL.g2, d: TOPRAK.dip, k: TOPRAK.koyu }[h];
      if (renk) t.koy(('gG'.includes(h) ? 0 : GOLGE) + c * K + (sag ? K - 1 - x : x), 4 * K + (alt ? K - 1 - y : y), renk);
    }));
  }
  return t;
}

/** Kurma menusunun ve yerlestirme onizlemesinin 16x16 resimleri. */
export const cimKaresi = () => acikCim(0);
export function toprakKaresi() {
  const t = new Tuval(K, K), k = toprak();
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) t.koy(x, y, k.al(K * 2 + x, y));
  return t;
}
