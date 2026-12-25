/**
 * tools/dunya/yer/tas.js - Tas yerleri: magara, kovuk, maden, ray, dikilitas, kapi tasi (ayak + ust), sinir tasi, demir damari.
 * yer_nesne setinin cizimleri; tablo ../yerNesneSeti.js'te.
 */
import {
  Tuval, hash, INK, TAS, BOZ, YOSUN, KERESTE, KARANLIK, golge, parca, kaya, agiz, kutu, elips, elipsIc, cubuk, direk, kiris, ton, tutam, sarmasik, payla,
  kes,
} from './ortak.js';
const PAS = ['#3e2220', '#5e322a', '#7e4433', '#a05f42', '#c48a62'];
/** Magara agzi: sinir ucurumunun onune oturan kaya burun, kemerli karanlik agiz, iki yanda yikinti. */
export function magara() {
  const W = 128, H = 92, t = new Tuval(W, H);
  golge(t, 64, 86, 60, 5, 85);
  parca(t, (b) => {
    kaya(
      b,
      [[46, 27, 17, 25], [72, 23, 15, 21], [92, 38, 17, 29], [24, 50, 17, 30], [36, 40, 18, 26], [110, 62, 16, 25], [103, 54, 14, 24], [12, 70, 11, 17], [64, 58, 50, 29], [60, 72, 56, 15]],
      { yuz: 12, tohum: 5, duz: 85, yosun: 0.62, catlak: 0.2 }
    );
  }, TAS[0]);
  parca(t, (b) => {
    kutu(b, 40, 32, 87, 86, (x, y) => {
      const cx = 64, r = 23.5, h = Math.sqrt(Math.max(0, 1 - ((x + 0.5 - cx) / r) ** 2)) * 26;
      return y >= 58 - h && Math.abs(x + 0.5 - cx) < r - hash(y >> 3, x < 64 ? 1 : 2, 8) * 3 ? TAS[1] : null;
    });
  }, null);
  agiz(t, 44, 83, 37, 85, 1.15);
  // sarkit
  parca(t, (b) => {
    for (const [x, y, l] of [[50, 47, 7], [55, 42, 6], [62, 39, 9], [70, 40, 6], [76, 45, 8]]) {
      for (let j = 0; j < l; j++) for (let q = -Math.floor((l - j) / 4); q <= Math.floor((l - j) / 4); q++) b.koy(x + q, y + j, TAS[q < 0 ? 3 : q > 0 ? 1 : 2]);
    }
  }, TAS[0]);
  // iceri uzanan toprak
  kutu(t, 46, 78, 81, 85, (x, y) => {
    const d = (y - 78) / 8, k = Math.abs(x - 63.5) / 18;
    return hash(x, y, 12) < d * 1.15 - k * 0.35 ? (hash(x, y, 13) < 0.3 ? '#7d6a55' : '#5d4e42') : null;
  });
  parca(t, (b) => { kaya(b, [[36, 80, 11, 9], [28, 84, 8, 6]], { yuz: 7, tohum: 21, yosun: 0.7 }); }, TAS[0]);
  parca(t, (b) => { kaya(b, [[92, 81, 10, 8], [102, 84, 9, 6]], { yuz: 7, tohum: 31, yosun: 0.7 }); }, TAS[0]);
  for (const [x, y] of [[84, 87], [45, 88], [77, 89]]) parca(t, (b) => { elips(b, x, y, 2.4, 1.8, (a, c) => TAS[c < y ? 4 : 2]); }, TAS[0]);
  for (const [x, y, n, s] of [[16, 87, 6, 1], [22, 88, 5, 2], [109, 88, 6, 3], [116, 87, 5, 4]]) tutam(t, x, y, n, s);
  sarmasik(t, 40, 22, 22, 3); sarmasik(t, 90, 20, 26, 5); sarmasik(t, 72, 12, 17, 8);
  return payla(t);
}
/** Yarasali kovuk: alcak kaya, egri dar yarik; yaninda kuru dal. */
export function kovuk() {
  const W = 80, H = 62, t = new Tuval(W, H);
  golge(t, 40, 57, 38, 4, 85);
  parca(t, (b) => kaya(b, [[34, 25, 15, 20], [48, 31, 14, 20], [20, 38, 13, 20], [63, 44, 14, 14], [9, 50, 7, 9], [40, 46, 32, 14]], { yuz: 10, tohum: 44, duz: 56, yosun: 0.3, P: BOZ }), BOZ[0]);
  kutu(t, 24, 24, 52, 56, (x, y) => {
    const u = (y - 24) / 32, c = 40 - u * 5 + Math.sin(y / 4) * 1.2, r = 2.5 + Math.sin(Math.min(1, u * 1.15) * 1.9) * 9.5;
    const d = Math.abs(x + 0.5 - c);
    return d < r ? (d > r - 1.6 ? BOZ[1] : KARANLIK[u > 0.8 && hash(x, y, 4) < 0.5 ? 2 : u > 0.45 ? 1 : 0]) : null;
  });
  for (const [x, y] of [[33, 40], [41, 35], [37, 47]]) { t.koy(x, y, '#e8b84a'); t.koy(x + 3, y, '#e8b84a'); }               // karanlikta gozler
  parca(t, (b) => kaya(b, [[62, 54, 8, 5]], { yuz: 6, tohum: 9, yosun: 0, P: BOZ }), BOZ[0]);
  tutam(t, 8, 58, 5, 2, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']); tutam(t, 72, 58, 5, 5, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']);
  return t;
}
/** Maden agzi: kaya yamacinda kereste cerceve, asili fener, icerden cikan ray. */
export function maden() {
  const W = 112, H = 88, t = new Tuval(W, H);
  golge(t, 56, 79, 52, 5, 85);
  parca(
    t,
    (b) => kaya(
      b, [[42, 25, 17, 21], [66, 21, 15, 18], [84, 34, 16, 25], [22, 42, 16, 26], [98, 56, 13, 22], [11, 62, 9, 17], [56, 50, 46, 29]],
      { yuz: 11, tohum: 61, duz: 78, yosun: 0.25, P: BOZ, catlak: 0.2 }
    ),
    BOZ[0]
  );
  agiz(t, 36, 75, 34, 78, 0.2);
  for (const [y, k] of [[73, 0], [68, 1], [64, 2]]) kutu(t, 47 + k, y, 64 - k, y + 1, (x) => KERESTE[k > 1 ? 0 : 1]);         // ic traversler
  for (let y = 56; y < 79; y++) { const k = Math.round((78 - y) * 0.16); t.koy(49 + k, y, y > 66 ? '#8e8a9c' : '#4e4a5a'); t.koy(62 - k, y, y > 66 ? '#8e8a9c' : '#4e4a5a'); }
  parca(t, (b) => { direk(b, 32, 34, 79, 7); direk(b, 73, 34, 79, 7); kiris(b, 27, 84, 27, 8); cubuk(b, 38, 44, 45, 35, 3, KERESTE); cubuk(b, 73, 44, 66, 35, 3, KERESTE); });
  parca(t, (b) => { kiris(b, 42, 69, 18, 8, KERESTE); b.koy(44, 21, '#24202c'); b.koy(67, 21, '#24202c'); });
  kutu(t, 47, 20, 64, 23, (x, y) => ('.x..x.xx.x.x.xx.x.'[x - 47] === 'x' && (y === 21 || y === 22) ? KERESTE[1] : null));    // silinmis yazi
  parca(t, (b) => {
    for (let y = 35; y < 39; y++) b.koy(56, y, '#4e4a5a');
    kutu(b, 54, 39, 58, 45, (x, y) => (y === 39 || y === 45 || x === 54 || x === 58 ? '#4e4a5a' : y < 42 ? '#fff4c8' : '#f6d06a'));
  });
  parca(t, (b) => { kaya(b, [[92, 76, 10, 7], [101, 79, 7, 5]], { yuz: 6, tohum: 71, yosun: 0, P: BOZ }); }, BOZ[0]);
  parca(t, (b) => { kaya(b, [[16, 77, 9, 6]], { yuz: 6, tohum: 72, yosun: 0, P: BOZ }); }, BOZ[0]);
  return payla(t);
}
/** Ray (dogu-bati) ve (kuzey-guney). */
export function ray(dik = false) {
  const L = 32, E = 20, t = dik ? new Tuval(E, L) : new Tuval(L, E), koy = (a, b, c) => (dik ? t.koy(b, a, c) : t.koy(a, b, c));
  for (let i = 0; i < 4; i++) for (let a = 1 + i * 8; a < 6 + i * 8; a++) for (let b = 1; b < 19; b++) {
    const k = a - 1 - i * 8;
    if (hash(i, b >> 1, 3) < 0.08) continue;
    koy(a, b, KERESTE[k === 0 || k === 4 || b === 1 || b === 18 ? 0 : k === 1 ? 4 : hash(a, b >> 2, 7) < 0.2 ? 2 : 3]);
  }
  for (let a = 0; a < L; a++) for (const b of [5, 14]) { koy(a, b, '#c0bccb'); koy(a, b + 1, '#6c6878'); koy(a, b + 2, '#24202c'); koy(a, b - 1, '#36323f'); }
  return t;
}
/** Maden arabasi: cevher dolu. */
export function madenArabasi() {
  const t = new Tuval(38, 34), D = ['#24202c', '#36323f', '#4e4a5a', '#6c6878', '#8e8a9c', '#b8b4c4'];
  golge(t, 19, 30, 16, 3, 85);
  parca(t, (b) => {
    kaya(b, [[14, 10, 7, 6], [24, 9, 7, 6], [19, 7, 6, 5]], { yuz: 6, tohum: 5, yosun: 0 });
    for (const [x, y] of [[13, 8], [22, 7], [26, 11], [18, 5], [17, 11]]) { b.koy(x, y, PAS[3]); b.koy(x + 1, y, PAS[2]); b.koy(x, y + 1, PAS[1]); }
  }, TAS[0]);
  parca(t, (b) => {
    for (let y = 12; y < 26; y++) {
      const k = Math.floor((y - 12) / 4);
      for (let x = 4 + k; x < 34 - k; x++) b.koy(x, y, y < 14 ? D[5] : y > 23 ? D[1] : x < 7 + k ? D[4] : x > 30 - k ? D[1] : hash(x, y >> 1, 4) < 0.1 ? PAS[1] : D[y < 19 ? 3 : 2]);
    }
    for (const x of [10, 19, 27]) for (let y = 14; y < 24; y++) b.koy(x, y, D[1]);
    for (const x of [12, 21, 29]) b.koy(x, 16, D[5]);
  });
  for (const cx of [12, 26]) parca(t, (b) => { elips(b, cx, 27.5, 4.4, 4.2, (x, y) => (elipsIc(x, y, cx, 27.5, 1.4, 1.4) ? D[5] : elipsIc(x, y, cx, 27.5, 3, 3) ? D[1] : D[3])); });
  return t;
}
/** Dikilitas: sekil 0 uzun, 1 kalin egik, 2 kirik, 3 devrik. */
export function dikilitas(s) {
  const [W, H] = [[30, 58], [34, 50], [32, 34], [54, 26]][s], t = new Tuval(W, H);
  golge(t, W / 2 + 1, H - 5, W / 2 - 1, 3.6, 90);
  parca(t, (b) => {
    if (s === 3) {
      for (let y = 4; y < 21; y++) for (let x = 4; x < 50; x++) {
        const k = Math.min(x - 4, 49 - x), us = 6 - Math.min(2, k / 3) + Math.sin(x / 7), al = 20 - (k < 2 ? 2 : 0);
        if (y < us || y > al) continue;
        let v = y < us + 5 ? 0.86 - (x / W) * 0.2 : 0.42 - (x / W) * 0.1;
        if (hash(x >> 1, y >> 1, 3) < 0.14) v -= 0.18;
        b.koy(x, y, ton(TAS, v, x, y, { dama: 0.05 }));
      }
    }
    else for (let y = 2; y < H - 4; y++) {
      const u = (y - 2) / (H - 6), egim = s === 1 ? (1 - u) * 5 : s === 0 ? Math.sin(u * 3) * 0.8 : 0;
      const yg = [7.5 + u * 3.2 - (u < 0.08 ? (0.08 - u) * 60 : 0), 9.5 + u * 2.5 - (u < 0.1 ? (0.1 - u) * 60 : 0), 9 + u * 3][s];
      for (let x = 0; x < W; x++) {
        const d = x + 0.5 - (W / 2 - 1 + egim); if (Math.abs(d) > yg) continue;
        if (s === 2 && y < 9 + Math.abs(((x * 5) % 9) - 4) * 1.2 + (x > 17 ? 5 : 0)) continue;
        let v = d < yg * 0.45 ? 0.72 - u * 0.22 : 0.34 - u * 0.12; if (d < -yg + 2) v += 0.2;
        if (hash(x >> 1, y >> 2, 11 + s) < 0.16) v -= 0.17; if (hash(x, y, 12 + s) < 0.05) v += 0.2;
        b.koy(x, y, ton(TAS, v, x, y, { dama: 0.05 }));
      }
    }
  }, TAS[0]);
  const yosunla = (x0, x1, dy) => {
    for (let x = x0; x < x1; x++) for (let y = 0; y < H; y++) if (t.al(x, y)?.[3] === 255) {
      const k = 2 + Math.floor(hash(x, 1, 40 + s) * dy);
      for (let j = 1; j <= k; j++) if (t.al(x, y + j)?.[3] === 255) t.koy(x, y + j, YOSUN[j === 1 ? 3 : j === k ? 0 : 1]);
      break;
    }
  };
  if (s === 3) yosunla(8, 30, 3); else yosunla(0, W / 2 + (s === 2 ? 2 : 0), 4);
  // kazinmis cigdem izi
  if (s === 0) {
    const R = ['..o..', '.o.o.', 'o...o', '.o.o.', '..o..', '..o..', '..o..'];
    R.forEach((q, j) => [...q].forEach((c, i) => { if (c === 'o') { t.koy(9 + i, 20 + j, '#8f6fc9'); t.koy(10 + i, 20 + j, TAS[4]); } }));
  }
  if (s === 1) [
    [13, 18], [14, 18], [15, 19], [16, 20], [16, 21], [15, 22], [14, 22], [13, 21], [13, 20], [14, 26], [14, 27], [14, 28], [12, 28], [16, 28]
  ].forEach(([x, y]) => { t.koy(x, y, TAS[1]); });
  tutam(t, 5, H - 3, 5, s + 1); if (s < 2) tutam(t, W - 6, H - 3, 4, s + 5);
  return payla(t);
}
/* KAPI TASI (72 x 64): iki dikme, ustunde yatik tas (cemberin ana kapisi; altindan gecilir). Iki parca cizilir:
 * ayak iki yana ayni resimle konur, ust ikisinin ustune biner (yerlesim yerNesneSeti.js KAPI_TASI_PARCALARI). */
/** Sol dikme: taslaktaki (-1, 14) penceresi, ayak ortasi dikmenin ortasi. */
export function kapiTasiAyak() {
  const t = new Tuval(72, 64), cx = 15, s = 3;
  golge(t, cx, 59, 14, 3.6, 90);
  parca(t, (b) => {
    for (let y = 16; y < 60; y++) {
      const yg = 8 + (y - 16) * 0.05;
      for (let x = Math.floor(cx - yg); x < cx + yg; x++) {
        const d = x + 0.5 - cx;
        let v = d < 3 ? 0.7 : 0.33;
        v -= (y - 16) / 44 * 0.2;
        if (d < -yg + 2) v += 0.18;
        if (hash(x >> 1, y >> 2, s) < 0.17) v -= 0.17;
        b.koy(x, y, ton(TAS, v, x, y, { dama: 0.05 }));
      }
    }
  }, TAS[0]);
  sarmasik(t, 11, 18, 20, 2);
  tutam(t, 6, 61, 5, 1); tutam(t, 25, 61, 4, 2);
  return kes(t, -1, 14, 32, 50);
}
/** Kapak tasi (ayak ortasi kapinin ortasi): yosunu ve sarkan sarmasigiyla. */
export function kapiTasiUst() {
  const W = 72, H = 64, t = new Tuval(W, H);
  parca(t, (b) => {
    for (let y = 3; y < 20; y++) for (let x = 2; x < 70; x++) {
      const us = 5 + Math.sin(x / 9) * 1.4 + (x < 5 || x > 66 ? 2 : 0), al = 18 - (x < 4 || x > 67 ? 2 : 0) + Math.round(Math.sin(x / 6) * 0.7);
      if (y < us || y > al) continue;
      let v = y < us + 5 ? 0.88 - (x / W) * 0.18 : 0.46 - (x / W) * 0.12;
      if (hash(x >> 1, y >> 1, 23) < 0.15) v -= 0.17;
      b.koy(x, y, ton(TAS, v, x, y, { dama: 0.05 }));
    }
  }, TAS[0]);
  for (let x = 4; x < 46; x++) {
    if (hash(x >> 2, 1, 50) < 0.25) continue;
    const y = Math.ceil(5 + Math.sin(x / 9) * 1.4), k = 2 + Math.floor(hash(x, 2, 51) * 4);
    for (let j = 0; j < k; j++) t.koy(x, y + j, YOSUN[j === 0 ? 3 : j === k - 1 ? 0 : 1]);
  }
  sarmasik(t, 11, 18, 20, 2); sarmasik(t, 61, 18, 13, 6);
  return t;
}
/** Sinir tasi: cigdem armasi kazili, dibi yosunlu, tepesi yuvarlak. */
export function sinirTasi() {
  const W = 30, H = 46, t = new Tuval(W, H);
  golge(t, 15, 41, 14, 3.4, 90);
  parca(t, (b) => {
    kutu(b, 3, 34, 26, 41, (x, y) => ton(BOZ, y === 34 ? 0.95 : 0.55 - (x - 3) / 60 - (y - 34) * 0.05, x, y));
    for (let y = 3; y < 35; y++) for (let x = 5; x < 25; x++) {
      const d = x + 0.5 - 15;
      if (y < 13 && d * d + (y - 12.5) ** 2 > 96) continue;
      let v = 0.66 - d / 28 - (y / 46) * 0.12;
      if (Math.abs(d) > 8.4) v += d < 0 ? 0.2 : -0.2;
      if (hash(x >> 1, y >> 1, 9) < 0.1) v -= 0.15;
      b.koy(x, y, ton(BOZ, v, x, y, { dama: 0.05 }));
    }
  }, BOZ[0]);
  const A = ['..a...a..', '.aba.aba.', '.abbabbc.', '.bbbabcc.', '.bbbobcc.', '..bbobc..', '...bcc...', '....y....', '.y..y..y.', '.Yy.y.yY.', '..YyyyY..'];
  A.forEach((s, j) => [...s].forEach((c, i) => { const r = { a: '#cbb6f0', b: '#9d7fdb', c: '#5d4a86', o: '#f2b23f', y: '#3f7a3c', Y: '#5a8a3f' }[c]; if (r) t.koy(10 + i, 10 + j, r); }));
  for (const y of [25, 28]) for (let x = 9; x < 21; x++) if (hash(x, y, 3) < 0.7) t.koy(x, y, BOZ[1]);
  for (let x = 3; x < 14; x++) { const k = 1 + Math.floor(hash(x, 5, 60) * 5); for (let j = 0; j < k; j++) if (t.al(x, 40 - j)?.[3] === 255) t.koy(x, 40 - j, YOSUN[j === k - 1 ? 2 : j ? 1 : 0]); }
  tutam(t, 4, 43, 5, 3); tutam(t, 26, 43, 5, 6);
  return payla(t);
}
/** Demir damari ve kucugu: pasli damarli kaya. */
export function demirDamari(buyuk = true) {
  const [W, H] = buyuk ? [76, 56] : [36, 28], t = new Tuval(W, H);
  golge(t, W / 2, H - 5, W / 2 - 2, buyuk ? 4 : 3, 88);
  const par = buyuk ? [[34, 28, 26, 22], [54, 36, 18, 16], [16, 40, 13, 11], [36, 40, 32, 12]] : [[17, 14, 12, 10], [11, 18, 8, 6], [24, 18, 8, 6]];
  const g = parca(t, (b) => kaya(b, par, { yuz: buyuk ? 11 : 8, tohum: buyuk ? 81 : 85, duz: H - 6, yosun: 0, P: BOZ }), BOZ[0]);
  const damar = buyuk ? [[14, 34, 60, 22, 1.6], [24, 14, 44, 44, 1.4], [46, 30, 66, 40, 1.3], [10, 44, 28, 38, 1]] : [[8, 18, 27, 10, 1.3], [14, 7, 22, 21, 1]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g.al(x, y)?.[3] !== 255 || y > H - 6) continue;
    for (const [x0, y0, x1, y1, k] of damar) {
      const L = Math.hypot(x1 - x0, y1 - y0), u = ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / L;
      if (u < 0 || u > L) continue;
      const v = ((x - x0) * (y1 - y0) - (y - y0) * (x1 - x0)) / L + Math.sin(u / 4 + x0) * 2.2, r = k + hash(Math.floor(u / 3), x0, 6) * 2.4 - 0.4;
      if (Math.abs(v) < r && hash(Math.floor(u / 4), x0, 16) > 0.12) { t.koy(x, y, PAS[v > r - 1 ? 1 : v < -r + 1.2 ? 4 : hash(x, y, 8) < 0.3 ? 3 : 2]); break; }
    }
  }
  for (const [x, y] of buyuk ? [[8, 51], [66, 51], [46, 52]] : [[30, 25]]) parca(t, (b) => elips(b, x, y, 2.6, 1.8, (a, c) => PAS[c < y ? 3 : 1]), INK);
  return t;
}
