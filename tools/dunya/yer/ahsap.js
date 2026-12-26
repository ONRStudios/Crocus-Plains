/**
 * tools/dunya/yer/ahsap.js - Ahsap yerleri: degirmen, kulube, siginak, durak, cadir, iskele, sandal, yikik kopru, kamp atesi.
 * yer_nesne setinin cizimleri; tablo ../yerNesneSeti.js'te.
 */
import {
  Tuval, hash, N, INK, TAS, BOZ, YOSUN, KERESTE, ESKI, AHSAP, KESIK, KARANLIK, golge, seritKur, parca, kutu, elips, elipsIc, cubuk, direk, kiris, ton,
  tasSira, tutam, sinirla, payla,
} from './ortak.js';
import { SAZ } from '../bolgeNesne.js';
import { ALEV, KOR, KUL } from '../kaynak.js';
const DEMIR = ['#24202c', '#36323f', '#4e4a5a', '#6c6878', '#8e8a9c', '#b8b4c4'];
const BEZ = ['#a89878', '#cdbd98', '#efe4c8', '#fffaf0'], CAM = ['#fff4c8', '#f6d06a'];
/** Ahsap pul cati satiri: P[1] sira alti. */
const pul = (x, y, P, sol) => {
  const s = Math.floor(y / 4), j = ((y % 4) + 4) % 4, u = x + s * 5 + 400, p = Math.floor(u / 5);
  if (j === 3 || u % 5 === 0) return P[1];
  let i = (sol ? 3 : 2) + (hash(p, s, 43) < 0.25 ? -1 : 0);
  if (j === 0 && sol) i++;
  return P[Math.max(1, Math.min(4, i))];
};
/**
 * Yel degirmeni (kare basina 132 x 150, 4 kare): tas kaide, ahsap govde, sazdan sapka; kanatlar 4 karede 90/4 derece doner (dongu dikissiz).
 */
export function degirmen() {
  const W = 132, H = 150, cx = 66, HUB = [66, 50], g = new Tuval(W, H);
  golge(g, 66, 143, 38, 5.5, 90);
  parca(g, (b) => {                                                                             // govde: yukari daralan
    for (let y = 40; y < 143; y++) { const u = (y - 40) / 103, yg = 17 + u * 15; for (let x = Math.floor(cx - yg); x < cx + yg; x++) {
      const d = (x + 0.5 - cx) / yg; let c;
      if (y > 112) { const k = Math.floor(Math.asin(sinirla(d, -1, 1)) * yg) + 200; c = ton(BOZ, tasSira(k, y) / 5 + 0.06 - d * 0.28, x, y, { dama: 0.05 }); }
      else {
        const j = (y - 40) % 6, ek = (Math.floor(d * yg) + Math.floor((y - 40) / 6) * 13 + 300) % 23 === 0;
        let v = (j === 5 || ek ? 0.18 : j === 0 ? 0.92 : 0.7) - (d + 0.2) * 0.34;
        if (hash(x >> 2, y, 3) < 0.08) v -= 0.15;
        c = ton(KERESTE, v, x, y, { dama: 0.03 });
      }
      b.koy(x, y, c); } }
    for (let y = 40; y < 112; y++) {
      const yg = 17 + (y - 40) / 103 * 15;
      for (const s of [-1, 1]) for (let q = 0; q < 3; q++) b.koy(Math.round(cx + s * (yg - 2) + (s > 0 ? q - 2 : q)), y, KERESTE[s < 0 ? [5, 4, 2][q] : [3, 2, 1][q]]);
    }
    kutu(b, cx - 31, 108, cx + 30, 112, (x, y) => KERESTE[y === 108 ? 5 : y === 112 ? 1 : 3]);
  });
  parca(g, (b) => {
    for (let y = 10; y < 46; y++) {
      const u = (y - 10) / 36, yg = 3 + Math.sin(u * 1.35) * 22;
      for (let x = Math.floor(cx - yg); x < cx + yg; x++) {
        const d = (x + 0.5 - cx) / yg, r = (y - 10) % 7;
        let v = 0.72 - (d + 0.2) * 0.42 - (r > 5 ? 0.35 : 0) + (hash(x, y >> 1, 5) - 0.5) * 0.35;
        b.koy(x, y, ton(SAZ, v, x, y, { dama: 0.04, boy: 4 }));
      }
    }
  }, SAZ[0]);
  // kapi, pencere, merdiven basamagi, dayali un cuvali
  parca(g, (b) => {
    kutu(b, 58, 117, 74, 142, (x, y) => (y < 120 && (x < 60 || x > 72) ? null : (x - 58) % 5 === 4 ? KERESTE[1] : KERESTE[x < 62 ? 4 : 3]));
    for (const y of [123, 135]) kutu(b, 58, y, 72, y + 1, DEMIR[3]);
    b.koy(71, 129, '#f2cf62');
    b.koy(71, 130, '#a8812c');
  });
  kutu(g, 55, 143, 77, 145, (x, y) => TAS[y === 143 ? 5 : 2]);
  for (const [x, y] of [[59, 84]]) parca(g, (b) => {
    kutu(
      b, x, y, x + 13, y + 14,
      (a, c) => (a < x + 2 || a > x + 11 || c < y + 2 || c > y + 12 ? KERESTE[c < y + 2 ? 5 : 2] : a === x + 6 || a === x + 7 || c === y + 7 ? KERESTE[1] : c < y + 6 ? CAM[0] : CAM[1])
    );
  });
  for (const [x, y, s] of [[86, 142, 1], [95, 143, 2], [90, 135, 3]]) parca(g, (b) => {
    const C = ['#6a5638', '#8c7650', '#ab966c', '#c8b48a', '#e2d2ac'];
    for (let c = y - 9; c <= y; c++) for (let a = x - 5; a <= x + 5; a++) {
      if (Math.abs(a - x) > 4.6 - (c < y - 6 ? (y - 6 - c) * 1.3 : 0) + (c > y - 5 ? 0.5 : 0)) continue;
      b.koy(a, c, ton(C, 0.8 - (a - x + 4) / 14 - (c - y + 9) / 26, a, c, { dama: 0.05 }));
    }
    b.koy(x, y - 9, '#d8432f');
    b.koy(x + 1, y - 9, '#8f1f1a');
  });
  tutam(g, 34, 146, 6, 2); tutam(g, 100, 147, 5, 3); tutam(g, 47, 147, 5, 6);
  return seritKur(4, W, H, (t, ox, kare) => {
    t.bas(g, ox, 0);
    const k = new Tuval(W, H), a0 = 0.32 + (kare / 4) * (Math.PI / 2), R = 46;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - HUB[0], dy = y + 0.5 - HUB[1], r = Math.hypot(dx, dy); if (r > R) continue;
      for (let q = 0; q < 4; q++) { const a = a0 + q * Math.PI / 2, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a); if (u < 0) continue;
        const isik = Math.cos(a + 2.2) * 0.12;
        if (Math.abs(v) < 1.5) { k.koy(x, y, KERESTE[v < 0 ? 5 : 2]); break; }
        if (u > 11 && u < R - 1 && v > 0 && v < 11) {
          const cita = Math.floor(u) % 9 < 1.2 || v > 9.7, yirtik = q === 1 && u > 33 && v > 4 + hash(Math.floor(u / 2), 1, 6) * 4;
          if (cita) k.koy(x, y, KERESTE[3]);
          else if (!yirtik) k.koy(x, y, BEZ[sinirla(Math.round(2 + isik * 6 - (v > 7 ? 0.6 : 0) + (hash(Math.floor(u / 3), Math.floor(v / 3), 8 + q) < 0.14 ? -1 : 0)), 0, 3)]);
          break;
        }
      }
    }
    k.kontur(INK); t.bas(k, ox, 0);
    const h = new Tuval(W, H); elips(h, HUB[0], HUB[1], 4.6, 4.6, (x, y) => DEMIR[x + y < HUB[0] + HUB[1] - 2 ? 5 : 3]); elips(h, HUB[0], HUB[1], 1.6, 1.6, DEMIR[1]); h.kontur(INK); t.bas(h, ox, 0);
  });
}
/** Yatay kutuk duvar pikseli (6 satirlik yuvarlak tomruk). */
const tomrukYuz = (b, x0, x1, y0, y1, P = KERESTE) => kutu(b, x0, y0, x1, y1, (x, y) => {
  const j = (y - y0) % 6, s = Math.floor((y - y0) / 6);
  let i = [5, 4, 4, 3, 2, 1][j];
  if (hash(x >> 2, s * 7 + j, 5) < 0.13) i = Math.max(1, i - 1);
  if (x > x1 - 5) i = Math.max(1, i - 1);
  return P[i];
});
/** Tomrugun kesik ucu (halkali). */
const kutukUcu = (b, cx, cy, r, P = KERESTE) => elips(b, cx, cy, r, r, (x, y) => {
  const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
  return d > 0.82 ? P[1] : d > 0.58 ? KESIK[2] : d > 0.34 ? KESIK[1] : KESIK[2];
});
/** Oduncu kulubesi: tomruk duvar, ahsap pul cati, tas baca, sundurmada istif, kapida geyik boynuzu. */
export function oduncu() {
  const W = 116, H = 106, t = new Tuval(W, H), P = ['#2a2a1e', '#3f4a2c', '#55663a', '#6d8248', '#8da35e'];
  golge(t, 56, 98, 52, 5.5, 88);
  parca(t, (b) => { tomrukYuz(b, 18, 86, 50, 97); for (let s = 0; s < 8; s++) for (const x of [15, 88]) kutukUcu(b, x + 0.5, 53 + s * 6, 3); });
  // sundurmada istif
  parca(t, (b) => { direk(b, 104, 58, 97, 4); for (let r = 0; r < 4; r++) for (let i = 0; i < 3 - (r === 3 ? 1 : 0); i++) kutukUcu(b, 94 + i * 5 + (r % 2) * 1, 94 - r * 6, 2.9); });
  parca(t, (b) => {
    kutu(b, 40, 70, 56, 97, (x, y) => ((x - 40) % 6 === 5 ? KERESTE[0] : KERESTE[x < 45 ? 3 : 2]));
    for (const y of [76, 90]) kutu(b, 40, y, 53, y + 1, DEMIR[3]);
    b.koy(54, 84, '#f2cf62');
    b.koy(54, 85, '#a8812c');
  });
  parca(t, (b) => { kutu(b, 64, 66, 79, 80, (a, c) => (a < 66 || a > 77 || c < 68 || c > 78 ? KERESTE[c < 68 ? 5 : 2] : a === 71 || a === 72 || c === 73 ? KERESTE[1] : c < 72 ? CAM[0] : CAM[1])); });
  parca(t, (b) => {
    for (let y = 5; y < 34; y++) for (let x = 24; x < 38; x++) b.koy(x, y, ton(BOZ, tasSira(x, y, { h: 5, w: 8 }) / 5 - (x > 34 ? 0.2 : 0), x, y, { dama: 0.03 }));
    kutu(b, 22, 4, 39, 7, (x, y) => BOZ[y === 4 ? 5 : y === 7 ? 1 : 4]);
  }, BOZ[0]);
  parca(t, (b) => {
    for (let y = 16; y < 56; y++) {
      const yg = 26 + (y - 16) * 0.72, x1 = Math.round(52 + yg + (y > 44 ? (y - 44) * 1.0 : 0));
      for (let x = Math.max(4, Math.round(52 - yg)); x < Math.min(112, x1); x++) b.koy(x, y, pul(x, y - 16, P, x < 54));
    }
  }, P[0]);
  kutu(t, 26, 16, 78, 18, (x, y) => P[y === 16 ? 4 : 3]);
  for (let x = 18; x < 88; x++) if (t.al(x, 57)?.[3] === 255) t.koy(x, 57, [30, 18, 14, 110]);
  // boynuz
  parca(t, (b) => {
    [
      [48, 66], [47, 65], [46, 64], [45, 62], [44, 60], [43, 62], [42, 61], [50, 65], [51, 64], [52, 62], [53, 60], [54, 62], [55, 61], [49, 66], [49, 67], [48, 67], [46, 61], [51, 61]
    ].forEach(([x, y]) => b.koy(x, y, '#e8dcc0'));
  }, '#4a3a2a');
  for (let x = 8; x < 60; x++) for (let y = 18; y < 54; y++) if (t.al(x, y)?.[3] === 255 && hash(x >> 2, y >> 1, 27) < 0.1) t.koy(x, y, YOSUN[(x + y) % 3 ? 2 : 3]);
  kutu(t, 37, 98, 59, 100, (x, y) => BOZ[y === 98 ? 5 : 2]);
  tutam(t, 14, 101, 5, 2); tutam(t, 72, 101, 6, 3); tutam(t, 86, 102, 4, 6);
  return t;
}
/** Tomruk yigini ve balta sapli kutuk. */
export function tomruk() {
  const W = 60, H = 36, t = new Tuval(W, H);
  golge(t, 30, 31, 28, 3.6, 88);
  const kut = (x0, y, L) => parca(t, (b) => {
    kutu(b, x0, y - 5, x0 + L, y + 5, (x, a) => {
      const j = a - y + 5;
      let i = [4, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1][j];
      if (hash(x >> 2, a, y) < 0.16) i = Math.max(1, i - 1);
      return AHSAP[i];
    });
    elips(b, x0 + L + 1, y + 0.5, 4, 5.6, (x, a) => {
      const d = Math.hypot((x + 0.5 - x0 - L - 1) / 4, (a - y) / 5.6);
      return d > 0.8 ? AHSAP[1] : d > 0.55 ? KESIK[2] : d > 0.3 ? KESIK[1] : KESIK[2];
    });
  });
  kut(4, 25, 42); kut(9, 14, 40); kut(2, 27, 46);
  parca(t, (b) => { for (const x of [12, 38]) direk(b, x, 6, 31, 3, KERESTE); });
  tutam(t, 6, 34, 5, 2); tutam(t, 50, 34, 5, 4);
  return t;
}
/** Balta saplanmis kutuk. */
export function baltaKutuk() {
  const t = new Tuval(32, 34); t.bas(N.kutuk(), 4, 15);
  parca(t, (b) => { cubuk(b, 15, 19, 27, 6, 2.4, KERESTE); });
  parca(t, (b) => {
    [
      [12, 15], [13, 14], [14, 14], [15, 15], [16, 16], [11, 16], [12, 16], [13, 15], [14, 15], [15, 16], [12, 17], [13, 16], [14, 16], [13, 17], [14, 17], [13, 18], [14, 18], [15, 17],
      [12, 18]
    ].forEach(([x, y], i) => b.koy(x, y, DEMIR[x + y < 29 ? 5 : 3]));
  });
  for (const [x, y] of [[3, 30], [27, 31], [6, 32], [24, 29]]) { t.koy(x, y, KESIK[2]); t.koy(x + 1, y, KESIK[0]); }
  return t;
}
/** Koyun siginagi: onu acik, tek egimli saz cati, icinde saman. */
export function siginak() {
  const W = 92, H = 74, t = new Tuval(W, H);
  golge(t, 46, 66, 42, 5, 85);
  parca(t, (b) => { kutu(b, 8, 30, 83, 64, (x, y) => KERESTE[(x - 8) % 7 === 6 ? 0 : hash(x, y >> 2, 4) < 0.15 ? 0 : 1]); });
  parca(t, (b) => {
    for (let x = 12; x < 80; x++) {
      const u = 56 - Math.sin((x - 12) / 68 * 3.1) * 11 - hash(x >> 1, 1, 5) * 3;
      for (let y = Math.floor(u); y < 66; y++) b.koy(x, y, ton(['#7a5a24', '#a3803a', '#cda34e', '#ecc970', '#fbe6a0'], 0.95 - (y - u) / 14 - (hash(x, y, 6) < 0.3 ? 0.25 : 0), x, y, { en: 0 }));
    }
  }, '#6b4a1c');
  parca(t, (b) => { for (const x of [6, 32, 56, 82]) direk(b, x, 26, 67, 4); kiris(b, 4, 87, 24, 5); });
  parca(t, (b) => {
    for (let y = 4; y < 30; y++) {
      const s = (y - 4) * 0.22;
      for (let x = Math.round(8 - s); x < 84 + s; x++) {
        const r = (y - 4) % 8;
        b.koy(x, y, ton(SAZ, 0.78 - (x / W) * 0.3 - (r > 6 ? 0.4 : 0) + (hash(x, y >> 1, 5) - 0.5) * 0.4, x, y, { dama: 0.04, boy: 4 }));
      }
    }
    for (let x = 3; x < 89; x += 2) if (hash(x, 1, 7) < 0.6) b.koy(x, 30, SAZ[2]);
  }, SAZ[0]);
  tutam(t, 10, 71, 5, 2); tutam(t, 82, 71, 5, 5);
  return t;
}
/** Yemlik: saman dolu ahsap tekne. */
export function yemlik() {
  const t = new Tuval(42, 26); golge(t, 21, 22, 19, 3, 85);
  parca(t, (b) => {
    for (let x = 5; x < 37; x++) {
      const u = 8 - Math.sin((x - 5) / 32 * 3.1) * 4 - hash(x, 2, 5) * 2;
      for (let y = Math.floor(u); y < 13; y++) b.koy(x, y, ton(['#7a5a24', '#a3803a', '#cda34e', '#ecc970', '#fbe6a0'], 0.9 - (hash(x, y, 6) < 0.35 ? 0.35 : 0) - (y - u) / 14, x, y, { en: 0 }));
    }
  }, '#6b4a1c');
  parca(t, (b) => {
    for (let y = 11; y < 20; y++) {
      const k = Math.floor((y - 11) / 3);
      kutu(b, 3 + k, y, 38 - k, y, (x) => KERESTE[y === 11 ? 5 : y === 15 ? 1 : y > 17 ? 2 : hash(x >> 2, y, 4) < 0.15 ? 2 : 3]);
    }
    for (const x of [7, 32]) direk(b, x, 16, 23, 3);
  });
  return t;
}
/** Saman yigini: konik, tepesi bagli. */
export function saman() {
  const W = 48, H = 48, t = new Tuval(W, H), S = ['#6b4a1c', '#8f6a2a', '#b98e40', '#dcb45c', '#f3d78a', '#fdeeb8']; golge(t, 24, 43, 21, 4, 88);
  parca(t, (b) => {
    for (let y = 4; y < 44; y++) {
      const u = (y - 4) / 40, yg = 3 + Math.sin(u * 1.45) * 17.5 - (y > 40 ? (y - 40) : 0);
      for (let x = Math.floor(24 - yg); x < 24 + yg; x++) {
        const d = (x + 0.5 - 24) / yg;
        let v = 0.74 - (d + 0.2) * 0.42 - u * 0.1 + (hash(Math.round(x + d * y * 0.2), y >> 2, 5) - 0.5) * 0.5;
        if (y > 9 && y < 13) v = y === 10 ? 0.35 : 0.2;
        b.koy(x, y, ton(S, v, x, y, { dama: 0.04 }));
      }
    }
  }, S[0]);
  for (const [x, y] of [[5, 42], [42, 43], [10, 45], [38, 45], [30, 46]]) for (let i = 0; i < 4; i++) t.koy(x + i, y - (i >> 1), S[4 - (i & 1)]);
  return t;
}
/** At arabasi duragi: sirt tahtali cati, bank, asili fener, tekerlek armali levha. */
export function durak() {
  const W = 88, H = 80, t = new Tuval(W, H), P = ['#3a2036', '#52304c', '#6c4264', '#88587e', '#a8789c'];
  golge(t, 44, 73, 40, 5, 85);
  parca(t, (b) => { kutu(b, 12, 32, 75, 56, (x, y) => KERESTE[(y - 32) % 6 === 5 ? 1 : (y - 32) % 6 === 0 ? 4 : hash(x >> 2, y, 4) < 0.14 ? 2 : 3]); });
  kutu(t, 13, 32, 74, 36, [30, 18, 14, 110]);
  parca(t, (b) => { kutu(b, 20, 56, 67, 59, (x, y) => KERESTE[y === 56 ? 5 : y === 59 ? 1 : 4]); for (const x of [22, 62]) direk(b, x, 60, 68, 3); });
  parca(t, (b) => { for (const x of [8, 76]) direk(b, x, 26, 74, 4); });
  parca(t, (b) => {
    for (let y = 6; y < 32; y++) { const s = (y - 6) * 0.3; for (let x = Math.round(12 - s); x < 76 + s; x++) b.koy(x, y, pul(x, y - 6, P, x < 46)); }
    kutu(b, 11, 4, 76, 6, (x, y) => P[y === 4 ? 4 : 3]);
  }, P[0]);
  parca(t, (b) => { kutu(b, 34, 36, 53, 50, (x, y) => KERESTE[y === 36 ? 5 : 4]); });
  parca(t, (b) => {
    for (let a = 0; a < 44; a++) { const q = a / 44 * Math.PI * 2; b.koy(Math.round(43.5 + Math.cos(q) * 5), Math.round(43 + Math.sin(q) * 5), KERESTE[1]); }
    for (let i = -4; i < 5; i++) { b.koy(43 + i, 43, KERESTE[1]); b.koy(43, 43 + i, KERESTE[1]); }
  }, null);
  parca(t, (b) => { b.koy(66, 32, DEMIR[2]); b.koy(66, 33, DEMIR[2]); kutu(b, 64, 34, 68, 41, (x, y) => (y === 34 || y === 41 || x === 64 || x === 68 ? DEMIR[2] : y < 37 ? CAM[0] : CAM[1])); });
  tutam(t, 8, 77, 5, 2); tutam(t, 80, 77, 5, 5);
  return t;
}
/** Yol levhasi: uc kollu direk. */
export function yolLevhasi() {
  const t = new Tuval(48, 52); golge(t, 24, 47, 9, 2.4, 88);
  parca(t, (b) => {
    direk(b, 22, 4, 48, 4);
    const ok = (x0, x1, y, yon, P) => {
      kutu(b, x0, y, x1, y + 7, (x, c) => P[c === y ? 5 : c === y + 7 ? 2 : 4]);
      for (let i = 0; i < 4; i++) kutu(b, yon > 0 ? x1 + 1 + i : x0 - 1 - i, y + i, yon > 0 ? x1 + 1 + i : x0 - 1 - i, y + 7 - i, P[4]);
      for (let x = x0 + 3; x < x1 - 2; x++) if (hash(x, y, 11) < 0.62) b.koy(x, y + 3 + (hash(x, y, 12) < 0.4 ? 1 : 0), P[1]);
    };
    ok(20, 40, 8, 1, KERESTE);
    ok(6, 27, 18, -1, ESKI);
    ok(20, 37, 28, 1, KERESTE);
  });
  tutam(t, 18, 50, 4, 2); tutam(t, 30, 50, 4, 3);
  return t;
}
/** Iskele parcasi (dogu-bati, yer): tahtalar kuzey-guney uzanir; uc: suya bakan son parca. */
export function iskele(uc = false) {
  const W = 48, H = 50, t = new Tuval(W, H);
  kutu(t, 0, 36, W - 1, 45, (x, y) => (y < 42 || (x + y) % 2 ? [16, 40, 70, y < 41 ? 120 : 75] : null));
  parca(t, (b) => { for (const x of uc ? [3, 26] : [10, 34]) direk(b, x, 32, 46, 5, ESKI); }, ESKI[0]);
  for (let x = 0; x < W; x++) {
    const no = Math.floor(x / 6), k = x % 6, kis = Math.floor(hash(no, 2, 5) * 2);
    if (uc && x < 1) continue;
    for (let y = 4 + kis; y < 34 + kis; y++) {
      let i = k === 5 ? 1 : k === 0 ? 5 : hash(no, 1, 6) < 0.3 ? 3 : 4;
      if (k > 0 && k < 5 && hash(x, y >> 2, 7 + no) < 0.1) i = Math.max(2, i - 1);
      if (y === 4 + kis || (uc && x === 1)) i = 0;
      if ((y === 9 || y === 28) && k === 2) { t.koy(x, y, DEMIR[1]); continue; }
      t.koy(x, y, ESKI[i]);
    }
    [0, 2, 1, 0].forEach((i, j) => t.koy(x, 34 + kis + j, ESKI[i]));
  }
  if (uc) for (const y of [2, 24]) parca(t, (b) => { direk(b, 3, y, y + 13, 5, ESKI); kutu(b, 2, y + 4, 8, y + 6, (x, c) => (c === y + 5 ? '#8a744a' : '#e6d09a')); }, ESKI[0]);
  for (const x of uc ? [5, 28] : [12, 36]) for (let q = -4; q < 5; q++) if (hash(q, x, 9) < 0.75) t.koy(x + q, 47 + (Math.abs(q) > 2 ? 0 : 1), '#dcf4fb');
  return t;
}
/** Sandal: suda; karada: yana yatmis, delik, icinde yosun. */
export function sandal(karada = false) {
  const W = 66, H = karada ? 42 : 34, t = new Tuval(W, H), P = karada ? ESKI : ['#33211a', '#5a2f28', '#86443a', '#b0644e', '#cf8c6a', '#ecc09a'];
  if (karada) golge(t, 33, 35, 29, 4, 85); else kutu(t, 3, 21, 62, 30, (x, y) => (elipsIc(x, y, 33, 24, 30, 6) && (y < 28 || (x + y) % 2) ? [16, 40, 70, 110] : null));
  const govde = (y, us) => { const u = (y - us) / 15; return [33 - (29 - u * u * 13), 33 + (29 - u * u * 13)]; }, us = karada ? 15 : 10;
  parca(t, (b) => {
    elips(b, 33, us, 29, 7.5, (x, y) => (elipsIc(x, y, 33, us + 0.5, 25.5, 5.4) ? (y < us - 2 ? P[1] : (x >> 2) % 3 === 0 ? P[1] : P[2]) : y < us ? P[4] : P[5]));
    for (let y = us + 1; y < us + 16; y++) {
      const [a, c] = govde(y, us);
      for (let x = Math.floor(a); x < c; x++) {
        if (y < us + 7 && elipsIc(x, y, 33, us, 29, 7.4)) continue;
        const j = (y - us) % 5;
        let i = j === 4 ? 1 : j === 0 ? 4 : 3;
        if (x > 46) i = Math.max(1, i - 1);
        if (hash(x >> 2, y, 6) < 0.1) i = Math.max(1, i - 1);
        b.koy(x, y, P[i]);
      }
    }
  }, P[0]);
  for (const x of [22, 41]) kutu(t, x, us - 5, x + 4, us + 5, (a, c) => P[c === us + 5 ? 1 : a === x ? 5 : 4]);
  if (karada) {
    kutu(t, 44, 22, 52, 28, (x, y) => (elipsIc(x, y, 48, 25, 4.5, 3) ? KARANLIK[(x + y) % 3 ? 0 : 2] : null));
    parca(t, (b) => cubuk(b, 8, 8, 40, 2, 2.2, ESKI), ESKI[0]);
    for (let x = 6; x < 26; x++) for (let j = 0; j < 3; j++) if (hash(x, j, 9) < 0.5) t.koy(x, us + 8 + j + (x % 3), YOSUN[1 + (j === 0 ? 1 : 0)]);
    tutam(t, 10, 39, 6, 2);
    tutam(t, 55, 39, 5, 4);
  }
  else {
    for (let x = 2; x < 64; x++) if (hash(x, 1, 8) < 0.6 && (x < 8 || x > 57 || x % 3)) t.koy(x, 27 + Math.round(Math.sin(x / 6)), '#9ad5ef');
    parca(t, (b) => { cubuk(b, 14, 4, 52, 12, 2.2, KERESTE); });
  }
  return karada ? payla(t, { ust: 2 }) : t;
}
/** Balik askisi: iki catal direk, sirik, kuruyan baliklar; yanda ag. */
export function balikAskisi() {
  const t = new Tuval(56, 46); golge(t, 28, 41, 24, 3, 82);
  parca(t, (b) => { for (const x of [6, 47]) { cubuk(b, x, 42, x + 2, 4, 3, KERESTE); cubuk(b, x + 1, 9, x - 3, 3, 2, KERESTE); } kiris(b, 3, 53, 9, 3); });
  [[14, 0], [21, 1], [28, 0], [35, 1], [42, 0]].forEach(([x, s]) => {
    t.koy(x, 12, '#e6d09a');
    parca(t, (b) => {
      const R = s ? ['#3d5a78', '#5f86a8', '#94b8d0', '#dcecf2'] : ['#7a5238', '#b0785a', '#d8a888', '#f3dcc8'];
      for (let y = 13; y < 30; y++) {
        const u = (y - 13) / 17, g = u < 0.72 ? Math.sin(u / 0.72 * 3.1) * 2.6 + 0.6 : (u - 0.72) * 11;
        for (let q = -Math.floor(g); q <= g; q++) b.koy(x + q, y, R[q < 0 ? 3 : q === 0 ? 2 : 1]);
      }
      b.koy(x - 1, 16, INK);
    });
  });
  return t;
}
/** Cadir: renk 'kirmizi' cizgili bez, 'krem' yamali, 'deri' avci cadiri. */
export function cadir(renk = 'kirmizi') {
  const W = 76, H = 62, t = new Tuval(W, H), R = {
    kirmizi: ['#6a201e', '#8e2f2a', '#c0453a', '#e2785f'], krem: ['#7d6c4c', '#a89878', '#cdbd98', '#efe4c8'], deri: ['#3d2a1e', '#5d4230', '#80603f', '#a58258']
  }[renk], IKI = { kirmizi: ['#a89878', '#cdbd98', '#efe4c8', '#fffaf0'], krem: null, deri: null }[renk];
  golge(t, 38, 55, 34, 4.6, 88);
  parca(t, (b) => { for (const s of [-1, 1]) cubuk(b, 38 + s * 2, 13, 38 - s * 5, 2, 2.4, KERESTE); });
  parca(t, (b) => {
    for (let y = 8; y < 56; y++) {
      const u = (y - 8) / 48, yg = 2 + u * 27 + Math.sin(u * 3.1) * -3;
      for (let x = Math.floor(38 - yg - u * 5); x < 38 + yg + u * 5; x++) {
        const d = (x + 0.5 - 38) / (yg + u * 5);
        const P = IKI && Math.floor((d + 1.02) * 4.2) % 2 ? IKI : R;
        let v = 0.74 - (d + 0.15) * 0.5 + (y < 11 ? 0.1 : 0);
        if (Math.abs(d) > 0.94) v -= 0.2;
        if (renk === 'deri' && hash(x >> 2, y >> 2, 6) < 0.18) v -= 0.22;
        if (hash(x + (y >> 1), y >> 3, 7) < 0.08) v -= 0.15;
        b.koy(x, y, ton(P, v, x, y, { en: 0, dama: 0.05 }));
      }
    }
  });
  for (let y = 22; y < 56; y++) {
    const k = (y - 22) * 0.31;
    for (let x = Math.floor(38 - k); x < 38 + k; x++) t.koy(x, y, KARANLIK[y > 48 ? 2 : y > 36 ? 1 : 0]);
    for (const [s, i] of [[-1, 3], [1, 1]]) for (let q = 0; q < 3; q++) t.koy(Math.round(38 + s * (k + q)), y, R[Math.max(0, i - (q > 1 ? 1 : 0))]);
  }
  kutu(t, 32, 51, 44, 55, (x, y) => (hash(x >> 1, y >> 1, 4) < 0.8 ? ({ kirmizi: '#4a5680', krem: '#8e2f2a', deri: '#6a5638' })[renk] : null));             // iceride yaygi
  if (renk === 'krem') parca(t, (b) => { kutu(b, 50, 34, 57, 41, (x, y) => (x === 50 || y === 34 || x === 57 || y === 41 ? '#8e5a3a' : '#b98a5c')); }, null);
  if (renk === 'deri') for (let y = 14; y < 22; y += 5) t.koy(38, y, '#e6d09a');             // bagcik: kapi acikliginin ustunde
  parca(t, (b) => { for (const [x, y] of [[4, 56], [71, 56]]) kutu(b, x, y - 4, x + 1, y, KERESTE[4]); });
  for (const [x0, x1] of [[5, 14], [71, 62]]) for (let i = 0; i <= 9; i++) t.koy(Math.round(x0 + (x1 - x0) * i / 9), 52 - i * 1.6, '#e6d09a');
  tutam(t, 12, 59, 5, 2); tutam(t, 64, 59, 5, 5);
  return payla(t, { ust: 2 });
}
/** Oturak kutuk, yatik. */
export function oturak() {
  const t = new Tuval(36, 20);
  golge(t, 18, 16, 16, 2.6, 85);
  parca(t, (b) => {
    kutu(b, 3, 5, 29, 14, (x, y) => { const j = y - 5; let i = [5, 5, 4, 4, 3, 3, 2, 2, 1, 1][j]; if (hash(x >> 2, y, 3) < 0.14) i = Math.max(1, i - 1); return AHSAP[i]; });
    elips(b, 30, 10, 3.4, 5.2, (x, y) => { const d = Math.hypot((x + 0.5 - 30) / 3.4, (y + 0.5 - 10) / 5.2); return d > 0.8 ? AHSAP[1] : d > 0.5 ? KESIK[2] : KESIK[1]; });
  });
  return t;
}
/** Kamp atesi (4 kare): tas cember, capraz odun, oynayan alev. */
export function ates() {
  const W = 34, H = 38;
  return seritKur(4, W, H, (s, ox, kare) => {
    const t = new Tuval(W, H), cx = 17, cy = 30; golge(t, cx, cy + 1, 14, 4, 80);
    const taslar = Array.from({ length: 11 }, (_, i) => {
      const a = i / 11 * Math.PI * 2 + 0.2;
      return [cx + 11 * Math.cos(a), cy + 4 * Math.sin(a), Math.sin(a)];
    }), tas = ([x, y]) => parca(t, (b) => elips(b, x, y, 2.8, 2.2, (a, c) => TAS[c < y - 0.6 ? 4 : a > x ? 2 : 3]), TAS[0]);
    taslar.filter((q) => q[2] < 0).forEach(tas); elips(t, cx, cy, 8.5, 2.9, (x, y) => (hash(x, y, 2 + kare) < 0.25 ? ALEV[0] : KUL[(x + y) % 3 ? 0 : 1]));
    parca(t, (b) => { cubuk(b, 9, 27, 24, 32, 3.4, AHSAP); cubuk(b, 25, 27, 10, 32, 3.4, AHSAP); });
    const al = [[17, 5, 5.4, 0], [12.5, 13, 3.6, 1.7], [22, 12, 3.6, 3.1]], f = new Tuval(W, H);
    for (const [ax, ust, r, faz] of al) {
      const u0 = ust + [0, 2, -1, 1][(kare + Math.round(faz)) % 4];
      for (let y = Math.floor(u0); y < 31; y++) {
        const u = (y - u0) / (31 - u0), g = r * Math.sin(Math.min(1, u * 1.12) * 2.6) * (0.35 + u * 0.75), k = Math.sin(y / 3.2 + kare * 1.57 + faz) * (1 - u) * 2;
        for (let x = Math.floor(ax + k - g); x <= ax + k + g; x++) {
          const d = Math.abs(x + 0.5 - ax - k) / Math.max(0.6, g), v = u * 1.1 + (1 - d) * 0.75;
          f.koy(x, y, ALEV[v > 1.45 ? 4 : v > 1.12 ? 3 : v > 0.72 ? 2 : v > 0.4 ? 1 : 0]);
        }
      }
    }
    f.kontur(KOR[1]); t.bas(f, 0, 0);
    for (let i = 0; i < 4; i++) { const y = 14 - ((kare * 4 + i * 5) % 16); if (y > 0) t.koy(10 + (i * 7 + kare * 2) % 15, y, ALEV[3 - (i & 1)]); }
    taslar.filter((q) => q[2] >= 0).forEach(tas); s.bas(t, ox, 0);
  });
}
/** Deri germe cercevesi: ustune gerilmis post. */
export function deriCerceve() {
  const t = new Tuval(44, 50); golge(t, 22, 45, 18, 3, 82);
  parca(t, (b) => { cubuk(b, 7, 46, 11, 3, 3, KERESTE); cubuk(b, 37, 46, 33, 3, 3, KERESTE); kiris(b, 6, 37, 7, 3); kiris(b, 5, 38, 38, 3); });
  parca(t, (b) => {
    for (let y = 12; y < 36; y++) {
      const u = (y - 12) / 24, yg = 8.5 + Math.sin(u * 6.3) * 1.8 + (u < 0.12 || u > 0.88 ? 2 : 0);
      for (let x = Math.floor(22 - yg); x < 22 + yg; x++) {
        const d = Math.abs(x + 0.5 - 22) / yg;
        b.koy(x, y, ton(['#5d3a24', '#80522f', '#a8733f', '#c99a62', '#e6c794'], 0.35 + d * 0.5 + (hash(x, y >> 1, 4) - 0.5) * 0.25, x, y, { en: 0 }));
      }
    }
  }, '#3d2416');
  for (const [x0, y0, x1, y1] of [[12, 13, 10, 10], [32, 13, 34, 10], [12, 34, 9, 38], [32, 34, 35, 38], [13, 24, 9, 24], [31, 24, 35, 24], [22, 12, 22, 9], [22, 36, 22, 38]]) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) t.koy(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), '#e6d09a');
  }
  return t;
}
/** Yikik kopru, kuzey-guney. taraf 0: kuzey yakada kalan uc (asagi kirik), 1: guney yaka (yukari kirik). */
export function yikikKopruDik(taraf) {
  const W = 72, H = 88, t = new Tuval(W, H), kuzey = taraf === 0;
  const x0 = 12, x1 = 59, bas = kuzey ? 6 : 34, bit = kuzey ? 56 : 84;
  if (kuzey) kutu(t, x0 + 2, 58, x1 + 4, 74, (x, y) => (y < 70 || (x + y) % 2 ? [16, 40, 70, y < 66 ? 120 : 80] : null));
  if (kuzey) parca(t, (b) => { for (const x of [x0 + 3, 33, x1 - 8]) direk(b, x, 48, x === 33 ? 78 : 74, 6, ESKI); }, ESKI[0]);
  else parca(t, (b) => { direk(b, x0 + 2, 14, 40, 6, ESKI); direk(b, 46, 6, 40, 6, ESKI); }, ESKI[0]);               // suda kalan kaziklar
  for (let y = bas; y < bit; y++) {
    const no = Math.floor((y - bas) / 6), k = (y - bas) % 6, son = Math.floor((bit - bas) / 6) - 1, uc = kuzey ? son - no : no;   // uc: kirik uca uzaklik
    if (uc !== 0 && hash(no, taraf, 41) < 0.14 && uc < 5) continue;
    const a = uc < 3 ? x0 + Math.floor(hash(no, 1, 42 + taraf) * (3 - uc) * 9) : x0, c = uc < 3 ? x1 - Math.floor(hash(no, 2, 43 + taraf) * (3 - uc) * 10) : x1;
    for (let x = a; x <= c; x++) {
      let i = k === 5 ? 1 : k === 0 ? 5 : hash(no, 3, 44) < 0.3 ? 3 : 4;
      if (hash(x >> 2, y, 45) < 0.12) i = Math.max(2, i - 1);
      if (x === a || x === c) i = 0;
      if (k === 2 && (x === x0 + 4 || x === x1 - 4)) { t.koy(x, y, DEMIR[1]); continue; }
      t.koy(x, y, ESKI[i]);
    }
    if (kuzey && uc === 0) for (let x = a; x <= c; x++) t.koy(x, y + 1, ESKI[0]);
  }
  parca(t, (b) => {
    for (const x of [x0 - 5, x1 + 1]) {
      const ys = kuzey ? [0, 26] : [40, 66];
      cubuk(b, x + 2.5, ys[0] + 6, x + 2.5, ys[1] + 8, 2.6, ESKI, { tohum: x });
      for (const y of ys) direk(b, x, y, y + 17, 5, ESKI);
      if (kuzey) cubuk(b, x + 2.5, ys[1] + 6, x + (x < 30 ? 7 : -4), 58, 2.6, ESKI, { tohum: x + 1 });
    }
  }, ESKI[0]);
  if (kuzey) for (const x of [x0 + 6, 36, x1 - 5]) for (let q = -5; q < 6; q++) if (hash(q, x, 9) < 0.7) t.koy(x + q, (x === 36 ? 79 : 75) + (Math.abs(q) > 3 ? -1 : 0), '#dcf4fb');
  if (!kuzey) for (const [x, y] of [[x0 + 5, 32], [49, 30]]) for (let q = -5; q < 6; q++) if (hash(q, x, 9) < 0.7 && !t.dolu(x + q, y)) t.koy(x + q, y, '#dcf4fb');
  for (let y = bas; y < bit; y++) if (hash(y >> 2, 5, 9) < 0.4) for (let j = 0; j < 3; j++) if (t.dolu(x0 + 1 + j, y)) t.koy(x0 + 1 + j, y, YOSUN[2 - (j > 1 ? 1 : 0)]);
  return t;
}
/** Kirik cit (22 x 20 px, cesit 0..2). */
export function citKirik(no) {
  const t = new Tuval(18, 20), A = ['#2e2a28', '#5f5850', '#7a7166', '#968b7c', '#b0a594', '#c9bfae']; golge(t, 9, 17, 8, 1.6, 75);
  parca(t, (b) => {
    if (no === 0) { direk(b, 2, 3, 16, 3, ESKI); cubuk(b, 3, 7, 17, 14, 2.4, ESKI); }
    if (no === 1) { cubuk(b, 4, 16, 8, 4, 3, ESKI); cubuk(b, 0, 14, 17, 15, 2.4, ESKI); }
    if (no === 2) { direk(b, 13, 5, 16, 3, ESKI); cubuk(b, 0, 6, 15, 8, 2.4, ESKI); cubuk(b, 1, 15, 12, 13, 2.2, ESKI); }
  }, A[0]);
  tutam(t, 6, 18, 4, no + 2);
  return payla(t);
}
