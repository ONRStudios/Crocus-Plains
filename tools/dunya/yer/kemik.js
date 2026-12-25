/**
 * tools/dunya/yer/kemik.js - Kemik ve mezar yerleri: dev iskelet, kafatasi, anit mezar, heykel, mezar kapisi, demir cit.
 * yer_nesne setinin cizimleri; tablo ../yerNesneSeti.js'te.
 */
import {
  Tuval, hash, N, TAS, BOZ, YOSUN, KEMIK, KARANLIK, golge, parca, kaya, kutu, elips, elipsIc, cubuk, direk, ton, tasSira, tutam, sarmasik, payla, kes,
} from './ortak.js';
const KURU = ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672'], DEMIR = ['#1c1a24', '#2c2935', '#413d4c', '#5c5868', '#7e7a8c', '#a4a0b2'];
/** Kaburga yayi: (x0,y0) omurgadan cikip yere iner; kal uca dogru incelir. */
function yay(b, x0, y0, x1, y1, bukum, kal, arka) {
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = x0 + (x1 - x0) * u + Math.sin(u * Math.PI) * bukum, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * Math.abs(bukum) * 0.35, k = kal * (1 - u * 0.5) / 2;
    for (let c = Math.floor(y - k); c <= y + k; c++) for (let a = Math.floor(x - k); a <= x + k; a++)
      if ((a + 0.5 - x) ** 2 + (c + 0.5 - y) ** 2 <= k * k + 0.3)
      b.koy(a, c, ton(KEMIK, (arka ? 0.3 : 0.66) - (a + 0.5 - x) / kal * 0.55 - u * 0.12, a, c, { dama: 0.03 }));
  }
}
/** Eski iskelet: dev bir hayvanin govdesi; kaburgalar yerden kemer gibi yukselir. */
export function iskelet() {
  const W = 156, H = 80, t = new Tuval(W, H);
  golge(t, 82, 72, 66, 6, 70);
  const om = (x) => 26 - Math.sin((x - 22) / 118 * Math.PI) * 13 + (x > 120 ? (x - 120) * 0.7 : 0), KX = [46, 60, 74, 88, 102];
  parca(t, (b) => KX.forEach((x, i) => yay(b, x + 6, om(x) + 4, x + 18, 58 - (i === 0 ? 6 : 0), 11, 5, true)), KEMIK[0]);       // arkadaki yarisi
  parca(t, (b) => {
    for (let x = 24; x < 152; x++) {
      const y = om(x), r = x > 126 ? Math.max(1, 5 - (x - 126) * 0.16) : 5, j = x % 9;
      for (let c = Math.floor(y - r - (j > 2 && j < 6 && x < 126 ? 4 : 0)); c < y + r; c++)
        b.koy(x, c, j === 0 || j === 8 ? KEMIK[2] : ton(KEMIK, 0.86 - (c - y + r) / (2 * r) * 0.6, x, c, { dama: 0.04 }));
    }
  }, KEMIK[0]);
  parca(t, (b) => KX.forEach((x, i) => yay(b, x, om(x) + 4, x - 4 + i, i === 3 ? 58 : 72, -10, 6.4, false)), KEMIK[0]);        // onde: biri kirik
  // boyun ve kafa (sola yatik, bogus boynuzlu)
  parca(t, (b) => { for (const s of [0, 1]) yay(b, 26 + s * 7, 36, 14 + s * 26, 14 + s * 4, s ? 7 : -7, 6, s === 1); }, KEMIK[0]);
  parca(t, (b) => {
    elips(b, 25, 45, 13, 12, (x, y) => ton(KEMIK, 0.78 - (x - 25) / 40 - (y - 45) / 34, x, y, { dama: 0.05 }));
    for (let y = 48; y < 66; y++) {
      const g = 8 - (y - 48) * 0.18;
      for (let x = Math.floor(16 - (y - 48) * 0.35 - g); x < 16 - (y - 48) * 0.35 + g + 2; x++) b.koy(x, y, ton(KEMIK, 0.74 - (x - 14) / 30 - (y - 48) / 60, x, y, { dama: 0.05 }));
    }
  }, KEMIK[0]);
  elips(t, 20, 45, 3.6, 4, KARANLIK[1]); elips(t, 31, 46, 3, 3.6, KARANLIK[1]); elips(t, 9, 61, 1.5, 2, KARANLIK[1]); elips(t, 14, 62, 1.4, 2, KARANLIK[1]);
  for (let x = 5; x < 19; x += 3) { t.koy(x, 66, KEMIK[4]); t.koy(x, 67, KEMIK[3]); t.koy(x + 1, 66, KEMIK[0]); }
  for (const [x, y, n, s] of [[36, 76, 6, 1], [70, 77, 5, 2], [100, 77, 6, 3], [122, 74, 5, 4], [8, 72, 5, 5]]) tutam(t, x, y, n, s, KURU);
  return t;
}
/** Dagilmis kemik. */
export function kemik() {
  const t = new Tuval(26, 14);
  parca(t, (b) => { cubuk(b, 5, 9, 20, 5, 3, KEMIK); for (const [x, y] of [[4, 8], [5, 11], [20, 3], [22, 6]]) elips(b, x, y, 2, 1.9, (a, c) => KEMIK[c < y ? 5 : 3]); }, KEMIK[0]);
  return payla(t, { ust: 2 });
}
/** Dev kafatasi: yariya kadar gomulu; goz cukurundan ot cikmis, kivrik boynuzlar. */
export function devKafatasi() {
  const W = 124, H = 96, t = new Tuval(W, H), cx = 62;
  golge(t, 62, 87, 46, 6, 85);
  parca(t, (b) => {
    for (const s of [-1, 1]) for (let i = 0; i <= 90; i++) {
      const u = i / 90, a = -0.35 + u * 2.7, x = cx + s * (27 + Math.sin(a) * 25), y = 34 - (1 - Math.cos(a)) * 13 + 14, k = 9.5 * (1 - u) + 1.2;
      for (let c = Math.floor(y - k); c <= y + k; c++) for (let q = Math.floor(x - k); q <= x + k; q++)
        if ((q + 0.5 - x) ** 2 + (c + 0.5 - y) ** 2 <= k * k)
        b.koy(q, c, ton(['#3f342b', '#5e4e3f', '#7d6a55', '#9c886d', '#bda98a'], 0.78 - (q - x) / (2.6 * k) * 0.6 - (c - y) / (2.6 * k) * 0.7 - (i % 11 < 2 ? 0.3 : 0), q, c, { en: 0, dama: 0.04 }));
    }
  }, '#2f2620');
  parca(t, (b) => {
    const ic = (x, y) => elipsIc(x, y, cx, 38, 34, 30) || (
      y > 38 && y < 88 && Math.abs(x + 0.5 - cx) < 30 - (y - 38) * 0.22 - (y > 70 ? (y - 70) * 0.12 : 0)
    ) || elipsIc(x, y, cx - 26, 56, 10, 9) || elipsIc(x, y, cx + 26, 56, 10, 9);
    for (let y = 4; y < 88; y++) for (let x = 14; x < 110; x++) {
      if (!ic(x, y)) continue;
      let v = 0.8 - (x - cx + 8) / 110 - (y - 20) / 150;
      if (!ic(x + 3, y)) v -= 0.22;
      if (!ic(x, y - 2)) v += 0.12;
      if (hash(x >> 2, y >> 2, 5) < 0.1) v -= 0.12;
      b.koy(x, y, ton(KEMIK, v, x, y, { dama: 0.05 }));
    }
  }, KEMIK[0]);
  const cukur = (x0, y0, rx, ry, eg) => {
    for (let y = Math.floor(y0 - ry - 1); y <= y0 + ry + 1; y++) for (let x = Math.floor(x0 - rx - 1); x <= x0 + rx + 1; x++) {
      const yy = y - (x - x0) * eg;
      if (elipsIc(x, yy, x0, y0, rx + 1.6, ry + 1.6) && t.al(x, y)?.[3] === 255) t.koy(
        x, y, elipsIc(x, yy, x0, y0, rx, ry) ? KARANLIK[elipsIc(x, yy, x0 + 1.5, y0 + 2, rx - 2, ry - 2) ? 0 : 2] : KEMIK[yy < y0 ? 1 : 4]
      );
    }
  };
  cukur(46, 45, 9.5, 10, 0.18); cukur(78, 45, 9.5, 10, -0.18); cukur(57.5, 66, 3, 5, 0.3); cukur(66.5, 66, 3, 5, -0.3);
  for (let x = 38; x < 87; x++) {
    const k = (x - 38) % 7;
    if (k === 0) for (let y = 77; y < 88; y++) t.koy(x, y, KEMIK[0]);
    else for (let y = 76; y < 88; y++) if (t.al(x, y)?.[3] === 255) t.koy(x, y, KEMIK[y === 76 ? 1 : k === 1 ? 5 : k > 4 ? 2 : 4]);
  }
  for (const [x, y] of [[62, 10], [63, 11], [63, 12], [62, 13], [63, 14], [64, 15], [64, 16], [65, 17], [64, 18], [61, 15], [60, 16], [59, 17], [66, 19], [67, 20], [67, 21]])
    { t.koy(x, y, KEMIK[1]); t.koy(x + 1, y, KEMIK[5]); }
  for (let x = 32; x < 58; x++) if (hash(x >> 1, 3, 8) < 0.55) for (let j = 0; j < 2 + hash(x, 1, 8) * 4; j++) {
    let y = 4;
    while (y < 40 && t.al(x, y)?.[3] !== 255) y++;
    if (t.al(x, y + 1 + j)) t.koy(x, y + 1 + j, YOSUN[2 - (j > 1 ? 1 : 0)]);
  }
  tutam(t, 46, 54, 7, 3, KURU); tutam(t, 78, 54, 5, 4, KURU);
  for (const [x, n, s] of [[22, 6, 1], [36, 5, 2], [54, 6, 3], [74, 5, 4], [90, 6, 5], [102, 5, 6]]) tutam(t, x, 91 + (s % 2), n, s, KURU);
  return t;
}
/** Mezar tasi: 0 kemerli, 1 hac (sade), 2 kirik, 3 egik levha. */
export function mezar(no) {
  const W = 26, H = 32, t = new Tuval(W, H); golge(t, 13, 27, 10, 2.6, 88);
  for (let y = 26; y < 31; y++) for (let x = 5; x < 22; x++) if (elipsIc(x, y, 13, 28, 8.5, 2.6)) t.koy(x, y, hash(x, y, 4) < 0.3 ? '#5f3f2a' : '#775034');
  parca(t, (b) => { const D = (x, y, v) => b.koy(x, y, ton(TAS, v - (hash(x >> 1, y >> 1, 9 + no) < 0.13 ? 0.17 : 0), x, y, { dama: 0.04 }));
    if (no === 0 || no === 2 || no === 3) for (let y = 4; y < 28; y++) for (let x = 0; x < W; x++) {
      const e = no === 3 ? (28 - y) * 0.16 : 0, d = x + 0.5 - 12 - e;
      if (Math.abs(d) > 7 || (y < 11 && d * d + (y - 11) ** 2 > 50)) continue;
      if (no === 2 && y < 13 + Math.abs(((x * 3) % 7) - 3) - (x > 12 ? 5 : 0)) continue;
      D(x, y, 0.7 - d / 22 + (d < -5.5 ? 0.2 : d > 5.2 ? -0.22 : 0) - (y / 90));
    }
    if (no === 1) {
      for (let y = 3; y < 28; y++) for (let x = 10; x < 15; x++) D(x, y, x === 10 ? 0.95 : x === 14 ? 0.35 : 0.66);
      for (let y = 9; y < 14; y++) for (let x = 5; x < 20; x++) D(x, y, y === 9 ? 0.95 : y === 13 ? 0.35 : 0.66);
    }
  }, TAS[0]);
  if (no === 0) { for (const y of [13, 16, 19]) for (let x = 8; x < 16; x++) if (hash(x, y, 5) < 0.75) t.koy(x, y, TAS[1]); }
  if (no === 3) { t.izgara(['.x.', 'xxx', '.x.', '.x.'], { x: TAS[1] }, 13, 10); }
  for (let x = 4; x < 12; x++) { const k = Math.floor(hash(x, no, 7) * 5); for (let j = 0; j < k; j++) if (t.al(x, 26 - j)?.[3] === 255) t.koy(x, 26 - j, YOSUN[j === k - 1 ? 2 : 1]); }
  tutam(t, 4, 30, 4, no + 1); if (no % 2 === 0) tutam(t, 21, 30, 3, no + 4);
  return payla(t);
}
/** Kilicli mezar: tek basina, ucurumu goren bir savascinin mezari; kabzaya bagli mor kumas, cigdemler. */
export function kilicliMezar() {
  const W = 40, H = 50, t = new Tuval(W, H); golge(t, 20, 44, 17, 3.6, 85);
  parca(t, (b) => { kaya(b, [[20, 42, 15, 5], [12, 43, 7, 4], [29, 43, 8, 4], [21, 39, 8, 4]], { yuz: 6, tohum: 12, yosun: 0.7 }); }, TAS[0]);
  parca(t, (b) => {
    for (let y = 13; y < 40; y++) { b.koy(19, y, '#dcdae2'); b.koy(20, y, '#9a98a6'); b.koy(21, y, '#6c6878'); }
    kutu(b, 14, 11, 26, 12, (x, y) => (y === 11 ? '#f2c14e' : '#a8812c'));
    kutu(b, 19, 4, 21, 10, (x, y) => ((y & 1) ? '#5a3a27' : '#8a5d3d'));
    elips(b, 20.5, 3, 2.2, 2, '#f2c14e');
  });
  parca(t, (b) => {
    for (let i = 0; i < 15; i++) {
      const y = 12 + i, x = 22 + Math.round(Math.sin(i / 3) * 1.6 + i * 0.35);
      kutu(b, x, y, x + 3 - (i > 11 ? 2 : 0), y, (a) => (a === x ? '#9a82d8' : '#6a4cae'));
    }
  }, '#2e1a4e');
  const c = N.cigdem(), p = N.safran(); for (const [x, y, r] of [[5, 38, c], [31, 37, c], [10, 40, p], [26, 40, c]]) t.bas(r, x, y, { kaynak: [0, 0, 7, 10] });
  return payla(t, { ust: 2 });
}
/** Demir cit, yatay parca; no=1: cubuklarindan biri kopmus, egik. */
export function demirCit(no = 0) {
  const t = new Tuval(32, 32); for (let x = 0; x < 32; x++) t.koy(x, 29, [22, 32, 24, 70]);
  parca(t, (b) => {
    for (const y of [9, 24]) kutu(b, 0, y, 31, y + 1, (x, c) => DEMIR[c === y ? 4 : 2]);
    for (let i = 0; i < 4; i++) {
      const x = 3 + i * 8;
      if (no === 1 && i === 2) { cubuk(b, x - 2, 28, x + 3, 12, 2, DEMIR); continue; }
      for (let y = 5; y < 29; y++) { b.koy(x, y, DEMIR[4]); b.koy(x + 1, y, DEMIR[2]); }
      b.koy(x, 3, DEMIR[5]);
      b.koy(x - 1, 5, DEMIR[3]);
      b.koy(x + 2, 5, DEMIR[2]);
      b.koy(x, 4, DEMIR[4]);
      b.koy(x + 1, 4, DEMIR[3]);
    }
  }, DEMIR[0]);
  return t;
}
/** Demir cidin kuzey-guney parcasi. */
export function demirCitDik() {
  const t = new Tuval(10, 40);
  parca(t, (b) => {
    for (let y = 3; y < 38; y++) { b.koy(4, y, DEMIR[4]); b.koy(5, y, DEMIR[2]); }
    for (const y of [5, 13, 21, 29]) { b.koy(3, y + 2, DEMIR[3]); b.koy(6, y + 2, DEMIR[2]); b.koy(4, y - 1, DEMIR[5]); }
  }, DEMIR[0]);
  return t;
}
/* MEZAR KAPISI (64 x 58): iki tas direk, demir kemer, acik kanat. Iki parca cizilir: direk iki yana ayni
 * resimle konur, kemer ikisinin ustune biner (yerlesim yerNesneSeti.js MEZAR_KAPI_PARCALARI). */
/** Sol direk: taslaktaki (-2, 0) penceresi. */
export function mezarKapiDirek() {
  const t = new Tuval(64, 58), x0 = 3;
  golge(t, 9, 53, 9, 2.6, 85);
  parca(t, (b) => {
    kutu(b, x0, 18, x0 + 12, 53, (x, y) => ton(TAS, tasSira(x - x0, y, { h: 6, w: 9 }) / 5 + 0.05 - (x - x0) / 34, x, y, { dama: 0.04 }));
    kutu(b, x0 - 1, 14, x0 + 13, 18, (x, y) => TAS[y === 14 ? 5 : y === 18 ? 1 : 3]);
    elips(b, x0 + 6.5, 10, 4, 4, (x, y) => ton(TAS, 0.8 - (x - x0 - 6) / 12 - (y - 10) / 10, x, y));
  }, TAS[0]);
  sarmasik(t, 7, 18, 28, 2); tutam(t, 5, 56, 5, 1);
  return kes(t, -2, 0, 24, 58);
}
/** Demir kemer ve sola yasli acik kanat (ayak ortasi kapinin ortasi). */
export function mezarKapiKemer() {
  const t = new Tuval(64, 58);
  parca(t, (b) => {
    for (let i = 0; i <= 60; i++) {
      const u = i / 60, x = 15 + u * 34, y = 20 - Math.sin(u * Math.PI) * 13;
      for (let j = 0; j < 2; j++) { b.koy(Math.round(x), Math.round(y) + j, DEMIR[j ? 2 : 4]); b.koy(Math.round(x), Math.round(y) + 5 + j, DEMIR[j ? 2 : 4]); }
    }
    for (let x = 20; x < 46; x += 5) { const y = 20 - Math.sin((x - 15) / 34 * Math.PI) * 13; for (let j = 0; j < 6; j++) b.koy(x, Math.round(y) + j, DEMIR[3]); }
    b.koy(32, 3, DEMIR[5]);
    b.koy(32, 4, DEMIR[4]);
    b.koy(32, 5, DEMIR[4]);
    b.koy(31, 4, DEMIR[4]);
    b.koy(33, 4, DEMIR[3]);
  }, DEMIR[0]);
  // acik kanat
  parca(t, (b) => {
    for (let i = 0; i < 4; i++) { const x = 17 + i * 2; for (let y = 26 + i; y < 51 - i * 0; y++) b.koy(x, y, DEMIR[i % 2 ? 2 : 4]); }
    for (const y of [30, 46]) kutu(b, 16, y, 24, y + 1, DEMIR[3]);
  }, DEMIR[0]);
  return t;
}
/** Kucuk anit mezar: sutunlu, aralik kapili, uzerinde tas cigdem. */
export function anitMezar() {
  const W = 84, H = 88, t = new Tuval(W, H); golge(t, 42, 81, 38, 5, 88);
  parca(t, (b) => { kutu(b, 12, 32, 71, 76, (x, y) => ton(TAS, tasSira(x, y) / 5 - (x > 64 ? 0.2 : 0), x, y, { dama: 0.03 })); }, TAS[0]);
  parca(t, (b) => {
    for (let y = 8; y < 28; y++) {
      const yg = (y - 8) * 1.75 + 2;
      for (let x = Math.floor(42 - yg); x < 42 + yg; x++) {
        const d = (x + 0.5 - 42) / yg, kn = Math.abs(d) > 1 - 6 / yg || y > 24;
        b.koy(x, y, ton(TAS, kn ? (d < 0 ? 0.92 : 0.62) : 0.42, x, y, { dama: 0.04 }));
      }
    }
    kutu(b, 6, 27, 77, 33, (x, y) => TAS[y === 27 ? 5 : y === 33 ? 1 : y === 32 ? 2 : 4]);
  }, TAS[0]);
  t.izgara(['..a...a..', '.aba.aba.', '.abbabbc.', '.bbbabcc.', '.bbbbbcc.', '..bbbbc..', '...bcc...'], { a: TAS[5], b: TAS[4], c: TAS[2] }, 38, 16);
  for (const x0 of [14, 60]) parca(t, (b) => {
    kutu(b, x0, 38, x0 + 8, 72, (x, y) => TAS[[4, 5, 3, 4, 3, 2, 3, 2, 1][x - x0]]);
    kutu(b, x0 - 2, 34, x0 + 10, 38, (x, y) => TAS[y === 34 ? 5 : 3]);
    kutu(b, x0 - 2, 72, x0 + 10, 77, (x, y) => TAS[y === 72 ? 5 : 3]);
  }, TAS[0]);
  kutu(t, 31, 42, 52, 76, (x, y) => {
    const d = Math.hypot(x + 0.5 - 42, Math.min(0, y - 53));
    return d < 11 ? (d > 8.6 || Math.abs(x + 0.5 - 42) > 8.6 ? TAS[d > 10 ? 1 : 5] : KARANLIK[y > 66 && (x + y) % 2 ? 2 : 0]) : null;
  });
  parca(t, (b) => { kutu(b, 34, 48, 41, 76, (x, y) => (y < 50 && x < 36 ? null : TAS[x === 41 ? 1 : (y % 9 === 0) ? 2 : 3])); b.koy(39, 63, '#f2cf62'); b.koy(39, 64, '#a8812c'); }, TAS[0]);
  parca(t, (b) => { kutu(b, 8, 77, 75, 79, (x, y) => TAS[y === 77 ? 5 : 3]); kutu(b, 5, 80, 78, 83, (x, y) => TAS[y === 80 ? 4 : 2]); }, TAS[0]);
  for (const x of [28, 55]) { parca(t, (b) => { kutu(b, x, 73, x + 2, 76, '#efe2c4'); }, null); t.koy(x + 1, 72, '#fff4c8'); t.koy(x + 1, 71, '#f6d06a'); }
  for (let x = 6; x < 44; x++) for (let y = 8; y < 34; y++) if (t.al(x, y)?.[3] === 255 && t.al(x, y - 2)?.[3] !== 255 && hash(x >> 1, 2, 6) < 0.5) t.koy(x, y, YOSUN[hash(x, y, 7) < 0.5 ? 2 : 1]);
  sarmasik(t, 10, 33, 38, 3); sarmasik(t, 72, 34, 30, 6); tutam(t, 6, 85, 5, 1); tutam(t, 78, 85, 5, 2);
  return t;
}
/** Adacik heykeli: elinde cigdem tutan yosunlu tas kadin; avucundaki cicek gece isildar. */
export const HEYKEL_ISIK = ['#c9b2ff', '#efe6ff'];
/** Adak heykeli: kaide, cubbeli govde, avucta isikli cigdem. */
export function heykel() {
  const W = 52, H = 82, t = new Tuval(W, H); golge(t, 26, 76, 22, 4.4, 88);
  parca(t, (b) => {
    kutu(b, 9, 62, 42, 76, (x, y) => ton(BOZ, y === 62 ? 0.98 : tasSira(x, y, { h: 7, w: 12 }) / 5 - (x > 36 ? 0.2 : 0), x, y, { dama: 0.03 }));
    kutu(b, 13, 57, 38, 61, (x, y) => BOZ[y === 57 ? 5 : y === 61 ? 2 : 4]);
  }, BOZ[0]);
  // cubbe: omuzdan etege acilir, dikey kivrimli
  parca(t, (b) => {
    for (let y = 21; y < 57; y++) {
      const u = (y - 21) / 36, yg = u < 0.18 ? 6 + u * 22 : u < 0.5 ? 10 - (u - 0.18) * 7 : 7.8 + (u - 0.5) * 9.5;
      for (let x = Math.floor(26 - yg); x < 26 + yg; x++) {
        const d = (x + 0.5 - 26) / yg;
        let v = 0.74 - (d + 0.2) * 0.42 - u * 0.06;
        if (u > 0.46) { const k = Math.sin(d * 7.5 + 0.6); if (k > 0.75) v -= 0.3; else if (k < -0.8) v += 0.14; }
        b.koy(x, y, ton(TAS, v, x, y, { dama: 0.04 }));
      }
    }
  }, TAS[0]);
  // baslik ve egik, huzurlu yuz
  parca(t, (b) => {
    for (let y = 5; y < 26; y++) {
      const u = (y - 5) / 21, yg = u < 0.4 ? Math.sqrt(1 - ((0.4 - u) / 0.4) ** 2) * 7.6 : 7.6 + (u - 0.4) * 2.4;
      for (let x = Math.floor(26 - yg); x < 26 + yg; x++) { const d = (x + 0.5 - 26) / yg; b.koy(x, y, ton(TAS, 0.82 - (d + 0.3) * 0.42 - u * 0.12, x, y, { dama: 0.04 })); }
    }
  }, TAS[0]);
  elips(t, 26, 16.5, 5, 6.6, TAS[1]); elips(t, 26, 17, 4, 5.4, (x, y) => TAS[x < 26 ? 5 : x < 29 ? 4 : 3]);
  for (const x of [23, 24, 27, 28]) t.koy(x, 17, TAS[2]); t.koy(26, 19, TAS[3]); t.koy(25, 21, TAS[2]); t.koy(26, 21, TAS[2]);
  // kollar one gelir, eller kase gibi birlesir
  parca(t, (b) => { cubuk(b, 17.5, 27, 21, 40, 5.4, TAS); }, TAS[0]); parca(t, (b) => { cubuk(b, 34.5, 27, 31, 40, 5.4, TAS.map((c, k) => TAS[Math.max(0, k - 1)])); }, TAS[0]);
  parca(t, (b) => { elips(b, 26, 40, 6, 2.8, (x, y) => TAS[y < 40 ? 5 : 3]); }, TAS[0]);
  parca(t, (b) => {
    b.izgara(['.a...a.', '.ab.ba.', 'abbabbc', 'abbbbbc', '.bbobc.', '..bbc..', '...y...'], { a: HEYKEL_ISIK[1], b: HEYKEL_ISIK[0], c: '#9d7fdb', o: '#f2b23f', y: '#5a8a3f' }, 23, 31);
  }, '#4a3a70');
  for (let x = 8; x < 44; x++) for (let y = 8; y < 77; y++) if (t.al(x, y)?.[3] === 255 && x < 29 && hash(x >> 1, y >> 2, 26) < 0.16 && y > 44) t.koy(x, y, YOSUN[(x + y) % 3 ? 1 : 2]);
  sarmasik(t, 13, 58, 18, 3); sarmasik(t, 33, 44, 24, 5); tutam(t, 9, 79, 5, 1); tutam(t, 42, 79, 5, 2);
  return t;
}
