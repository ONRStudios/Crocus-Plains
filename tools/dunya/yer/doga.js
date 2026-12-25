/**
 * tools/dunya/yer/doga.js - Doga yerleri: dev mese, devrik agac, kargali agac, tarla, bostan, kovan, gecit diregi, bank.
 * yer_nesne setinin cizimleri; tablo ../yerNesneSeti.js'te.
 */
import {
  Tuval, hash, N, INK, TAS, YOSUN, KERESTE, ESKI, KESIK, KARANLIK, golge, seritKur, parca, kutu, elips, elipsIc, cubuk, direk, kiris, ton, tutam,
  sarmasik, sinirla, payla,
} from './ortak.js';
const SALLA = [0, -1, 1], YAP = ['#1b3d27', '#28542f', '#3a6e36', '#4f8a40', '#6caa4e', '#95c868'];
/** Dev mese (3 kare): kalin kivrimli govde, yere yayilan kokler, kovugunda baykus, dalda salincak. */
export function devMese() {
  const W = 144, H = 152, cx = 72, g = new Tuval(W, H);
  parca(g, (b) => {
    const P = ['#33211a', '#4b3226', '#664533', '#835b42', '#a07554', '#bd926c'];
    for (let y = 72; y < 141; y++) {
      const u = (y - 72) / 69, yg = 12.5 + (u < 0.2 ? (0.2 - u) * 26 : 0) + (u > 0.62 ? (u - 0.62) ** 2 * 118 : 0);
      for (let x = Math.floor(cx - yg); x < cx + yg; x++) {
        const d = (x + 0.5 - cx) / yg;
        let v = 0.66 - (d + 0.15) * 0.42;
        const iz = Math.sin(d * 9 + Math.sin(y / 9) * 1.3 + hash(Math.floor((d + 1) * 6), 1, 4) * 6);
        if (iz > 0.72) v -= 0.3;
        else if (iz < -0.8) v += 0.12;
        b.koy(x, y, ton(P, v, x, y, { dama: 0.05 }));
      }
    }
    for (const [x0, y0, x1, y1, k] of [[60, 128, 32, 143, 7], [84, 128, 113, 142, 7], [66, 133, 52, 147, 6], [78, 133, 92, 147, 6], [58, 80, 26, 56, 8], [86, 80, 118, 54, 8], [72, 78, 66, 46, 9]])
      cubuk(b, x0, y0, x1, y1, k, P, { tohum: x1 });
  }, '#231610');
  elips(g, 73, 100, 5.4, 7, (x, y) => (elipsIc(x, y, 73, 100, 4.2, 5.8) ? KARANLIK[1] : '#4b3226'));                        // kovuk ve baykus
  parca(g, (b) => { elips(b, 73, 102, 3.4, 4, (x, y) => (y > 102 ? '#a8845a' : '#7a5a3c')); }, null);
  for (const x of [71, 75]) { g.koy(x, 100, '#ffd86a'); g.koy(x - 1, 100, '#ffd86a'); g.koy(x, 101, '#2a1f24'); }
  g.koy(73, 102, '#e8a03a');
  for (let y = 84; y < 142; y++) for (let x = 36; x < 72; x++) if (g.al(x, y)?.[3] === 255 && hash(x >> 1, y >> 2, 6) < 0.26 && (y > 118 || x < 66)) g.koy(x, y, YOSUN[(x + y) % 3 ? 1 : 2]);
  const tac = N.tepe(
    W, H,
    [
      [72, 22, 27, 19], [44, 32, 24, 18], [100, 31, 24, 18], [26, 50, 21, 17], [118, 49, 21, 17], [72, 42, 34, 22], [46, 58, 26, 17], [99, 58, 26, 17], [18, 66, 14, 11], [126, 65, 14, 11],
      [72, 66, 28, 14]
    ],
    YAP, 31, { kararma: 0.32 }
  );
  return seritKur(3, W, H, (t, ox, kare) => {
    golge(t, cx, 141, 62, 9.5, 85, ox); t.bas(g, ox, 0); N.sallaBas(t, tac, ox, SALLA[kare], 46);
    const s = new Tuval(W, H), k = SALLA[kare] * 2;
    parca(s, (b) => {
      for (const x of [103, 116]) for (let y = 70; y < 118; y++) b.koy(Math.round(x + k * (y - 70) / 48), y, (y & 1) ? '#e6d09a' : '#a88c58');
      kutu(b, 101 + k, 118, 118 + k, 120, (x, y) => KERESTE[y === 118 ? 5 : y === 120 ? 1 : 3]);
    });
    golge(t, 110, 134, 10, 2.4, 70, ox); t.bas(s, ox, 0);
    for (const [x, y, n, q] of [[34, 146, 6, 1], [58, 149, 5, 2], [90, 149, 6, 3], [114, 145, 5, 4]]) tutam(t, ox + x, y, n, q);
  });
}
/** Kargali agac (2 kare): iri kuru agac; dallarda uc karga, biri baskasina bakar. */
export function kargaliAgac() {
  const W = 92, H = 92, D = 4, R = ['#2f2823', '#54483e', '#776858', '#9a8a76'], g = new Tuval(W, H);
  // taslak 84 px idi ve dallar kenarda kesiliyordu: govde ve dallar D px saga boyanir (kabuk dokusunun hash'i degismez)
  const kay = { koy: (x, y, c) => g.koy(x + D, y, c) };
  const dal = (x, y, a, boy, kal, no) => {
    const P = [];
    for (let i = 0; i < boy; i++) {
      x += Math.cos(a);
      y -= Math.sin(a);
      a += (hash(i, no, 3) - 0.5) * 0.26;
      const k = Math.max(1, Math.round(kal * (1 - i / boy * 0.4)));
      for (let q = 0; q < k; q++) kay.koy(Math.round(x - k / 2 + q), Math.round(y), R[q === 0 ? 3 : q === k - 1 ? 1 : 2]);
      P.push([x, y]);
    }
    if (kal > 1.2) { dal(x, y, a + 0.5 + hash(no, 1, 3) * 0.35, boy * 0.72, kal * 0.62, no * 2 + 1); dal(x, y, a - 0.45 - hash(no, 2, 3) * 0.35, boy * 0.7, kal * 0.6, no * 2 + 2); }
  };
  N.govdeBoya(kay, 42, 66, 84, 4, R);
  dal(42, 68, 1.62, 20, 7, 1);
  dal(42, 60, 2.75, 22, 3, 40);
  dal(43, 56, 0.35, 21, 3, 60);
  cubuk(kay, 42, 82, 30, 88, 3, R.concat(R[3], R[3]));
  cubuk(kay, 44, 82, 57, 87, 3, R.concat(R[3], R[3]));
  g.kontur(R[0]);
  const K = ['#0f0d16', '#1f1c2b', '#35314a', '#54506e'];
  const karga = (t, x, y, yon, kare) => parca(t, (b) => {
    const s = (a, c, r) => b.koy(x + a * yon, y + c, r);
    for (let a = -4; a <= 3; a++) for (let c = -4; c <= 0; c++) if (((a + 0.5) / 4.4) ** 2 + ((c + 2) / 2.7) ** 2 <= 1) s(a, c, K[c < -3 ? 3 : a < -1 ? 1 : 2]);
    for (let i = 0; i < 4; i++) { s(-5 - i, -1 + Math.floor(i / 2), K[1]); s(-5 - i, Math.floor(i / 2), K[1]); }
    const by = kare ? 1 : 0;
    for (let a = 2; a <= 5; a++) for (let c = -8; c <= -4; c++) if (((a - 3.4) / 2.4) ** 2 + ((c + 6) / 2.5) ** 2 <= 1) s(a, c + by, K[c < -6 ? 3 : 2]);
    s(6, -6 + by, '#8a8478');
    s(7, -6 + by, '#8a8478');
    s(6, -5 + by, '#5c574e');
    s(4, -7 + by, '#ffd86a');
    s(-1, 1, '#8a8478');
    s(1, 1, '#8a8478');
  }, '#08070c');
  return seritKur(2, W, H, (o, ox, kare) => {
    const t = new Tuval(W, H);
    golge(t, 43 + D, 86, 24, 5, 85);
    t.bas(g, 0, 0);
    karga(t, 22 + D, 45, -1, kare);
    karga(t, 63 + D, 39, -1, 1 - kare);
    karga(t, 45 + D, 21, 1, kare);
    tutam(t, 28 + D, 90, 5, 1, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']);
    tutam(t, 58 + D, 90, 5, 3, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']);
    o.bas(t, ox, 0);
  });
}
/** Devrilmis dev agac: sokulmus kok tablasi solda, yosunlu govde, mantarlar, kirik dallar. */
export function devrikAgac() {
  const W = 184, H = 88, t = new Tuval(W, H), P = ['#33211a', '#4b3226', '#664533', '#835b42', '#a07554', '#bd926c'];
  golge(t, 98, 76, 82, 7, 85);
  parca(t, (b) => {
    for (const [x0, y0, x1, y1, k] of [[124, 52, 144, 18, 6], [137, 31, 160, 15, 3.4], [138, 28, 133, 9, 3], [96, 50, 104, 22, 5], [102, 30, 115, 19, 2.6], [154, 58, 177, 40, 5]])
      cubuk(b, x0, y0, x1, y1, k, P, { tohum: x1 });
  }, '#231610');
  parca(t, (b) => {
    for (let x = 34; x < 176; x++) {
      const u = (x - 34) / 142, r = 18 - u * 9, cy = 54 + u * 6 + Math.sin(x / 15) * 1.2;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        const d = (y - cy) / r;
        let v = 0.72 - d * 0.5;
        const iz = Math.sin(d * 7 + Math.sin(x / 11) * 1.2 + hash(Math.floor((d + 1) * 5), 2, 4) * 6);
        if (iz > 0.75) v -= 0.28;
        b.koy(x, y, ton(P, v, x, y, { dama: 0.05 }));
      }
    }
    elips(b, 175, 60, 4, 8.6, (x, y) => { const d = Math.hypot((x + 0.5 - 175) / 4, (y + 0.5 - 60) / 8.6); return d > 0.8 ? P[1] : d > 0.5 ? KESIK[2] : KESIK[1]; });
  }, '#231610');
  // kok tablasi: toprak kutlesi, kivrilan ve catallanan kokler
  const kokCiz = (b, x, y, a, boy, kal, no) => {
    for (let i = 0; i < boy; i++) {
      a += Math.sin(i / 5 + no) * 0.13;
      x += Math.cos(a) * 0.72;
      y += Math.sin(a);
      const k = Math.max(0.9, kal * (1 - i / boy));
      elips(b, x, y, k, k, (p, q) => P[p - x + q - y < -k * 0.3 ? 5 : p - x + q - y > k * 0.5 ? 1 : 3]);
      if (i === Math.floor(boy * 0.5) && kal > 2) kokCiz(b, x, y, a + (no % 2 ? 0.8 : -0.8), boy * 0.45, kal * 0.55, no + 7);
    }
  };
  parca(t, (b) => {
    [
      [-2.7, 25, 3], [-2.1, 31, 3.6], [-1.6, 27, 3], [-1.05, 24, 3.2], [2.8, 22, 2.8], [2.25, 27, 3.4], [1.7, 25, 3], [1.15, 22, 3], [3.4, 17, 2.4]
    ].forEach(([a, boy, kal], i) => kokCiz(b, 27 + Math.cos(a) * 7, 48 + Math.sin(a) * 15, a, boy, kal, i));
  }, '#231610');
  parca(t, (b) => {
    for (let y = 24; y < 74; y++) for (let x = 10; x < 46; x++) {
      const a = Math.atan2(y - 48, (x - 28) * 1.7), r = Math.hypot((x - 28) * 1.7, y - 48);
      if (r > 20 + Math.sin(a * 5) * 2.2 + hash(Math.floor(a * 7), 1, 5) * 3.5) continue;
      b.koy(x, y, ton(['#33211a', '#4a3020', '#5f3f2a', '#775034', '#8f6442'], 0.62 - (x - 28) / 44 - (y - 48) / 70 + (hash(x >> 1, y >> 1, 8) - 0.5) * 0.45, x, y));
    }
  }, '#231610');
  parca(t, (b) => { for (const [a, k] of [[-2.2, 11], [-0.9, 10], [0.6, 10], [2.2, 11]]) cubuk(b, 28, 48, 28 + Math.cos(a) * k * 0.7, 48 + Math.sin(a) * k, 2.4, P); }, null);
  for (const [x, y] of [[22, 38], [33, 56], [25, 62], [30, 34]]) parca(t, (b) => elips(b, x, y, 2.6, 2.2, (a, c) => TAS[c < y ? 4 : 2]), TAS[0]);
  for (let x = 46; x < 172; x++) {
    const u = (x - 34) / 142, us = Math.round(54 + u * 6 + Math.sin(x / 15) * 1.2 - (18 - u * 9));
    if (hash(x >> 3, 1, 9) < 0.72) { const k = 3 + Math.floor(hash(x, 2, 9) * 6); for (let j = 0; j < k; j++) t.koy(x, us + j, YOSUN[j === 0 ? 3 : j < 2 ? 2 : j === k - 1 ? 0 : 1]); }
  }
  for (const [x, y, r] of [[70, 58, 4], [77, 62, 3], [66, 64, 3], [120, 60, 3.4], [126, 63, 2.6]]) parca(t, (b) => {
    elips(b, x, y, r, r * 0.55, (a, c) => (c < y - 0.4 ? '#e9b27a' : '#c27c42'));
    kutu(b, x - r + 1, Math.round(y + r * 0.5), x + r - 2, Math.round(y + r * 0.5), '#f0dcc0');
  }, '#5a3420');
  for (const [x, y] of [[90, 34], [150, 46]]) { const m = N.mantar(); t.bas(m, x, y - 1); }
  sarmasik(t, 56, 40, 30, 2); sarmasik(t, 110, 44, 26, 5);
  for (const [x, y, n, s] of [[14, 82, 6, 1], [44, 80, 6, 2], [84, 80, 5, 3], [112, 80, 6, 4], [146, 78, 5, 5], [168, 77, 5, 6]]) tutam(t, x, y, n, s);
  return t;
}
/** Bugday obegi (3 kare; 18 px: gece zemin susu sayilir): yan yana konunca tarla olur. */
export function bugday(tohum = 1) {
  const S = ['#6b5420', '#97762c', '#c49a3c', '#e6bf5a', '#f8e08c'];
  return seritKur(3, 32, 18, (t, ox, kare) => {
    for (let sira = 0; sira < 3; sira++) for (let i = 0; i < 17; i++) {
      const x = i * 1.9 + hash(i, sira, tohum) * 1.5, dip = 11 + sira * 3, boy = 9 + Math.floor(hash(i, sira, tohum + 1) * 4), eg = (hash(i, sira, tohum + 2) - 0.4) * 2 + SALLA[kare] * 1.3;
      for (let j = 0; j < boy && dip - j >= 0; j++) {
        const u = j / boy, a = ox + Math.round(x + eg * u * u);
        if (a < ox || a >= ox + 32) continue;
        t.koy(a, dip - j, S[u < 0.2 ? 0 : u < 0.45 ? 1 : u < 0.6 ? 2 : (j & 1) ? 3 : 4]);
        if (u > 0.6 && (j & 1) && a + 1 < ox + 32) t.koy(a + 1, dip - j, S[2]);
      }
    }
  });
}
/** Korkuluk: saman dolu, hasir sapkali; omzunda karga. */
export function korkuluk() {
  const W = 46, H = 60, t = new Tuval(W, H); golge(t, 23, 55, 12, 3, 85);
  parca(t, (b) => { direk(b, 22, 14, 56, 3); kiris(b, 4, 41, 24, 3); });
  parca(t, (b) => {
    for (let y = 22; y < 44; y++) {
      const yg = 7.5 + (y - 22) * 0.16;
      for (let x = Math.floor(23 - yg); x < 23 + yg; x++) {
        if (y > 41 && hash(x, 1, 4) < 0.45) continue;
        const ek = (Math.floor(x / 6) + Math.floor(y / 6)) % 2;
        b.koy(x, y, ton(ek ? ['#24405e', '#34608a', '#4f82b0', '#7aa8d0'] : ['#5a2a24', '#8e3a2e', '#b8553f', '#d8785a'], 0.75 - (x - 18) / 22, x, y, { en: 0, dama: 0.05 }));
      }
    }
    for (const s of [-1, 1]) for (let q = 0; q < 12; q++) for (let j = 0; j < 7 - (q > 9 ? 1 : 0); j++)
      b.koy(23 + s * (7 + q) - (s < 0 ? 1 : 0), 22 + j + (q > 8 ? 1 : 0), ['#7aa8d0', '#4f82b0', '#4f82b0', '#34608a', '#34608a', '#24405e', '#24405e'][j]);
  });
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const x = 23 + s * (19 + (i % 3)); t.koy(x, 23 + i, '#ecc970'); t.koy(x + s, 24 + i, '#b98e40'); }
  for (let x = 16; x < 31; x++) if (hash(x, 3, 5) < 0.7) { t.koy(x, 43, '#ecc970'); t.koy(x, 44, '#cda34e'); if (x % 2) t.koy(x, 45, '#a3803a'); }
  parca(t, (b) => { elips(b, 23, 15.5, 6, 6.4, (x, y) => ton(['#8c7650', '#ab966c', '#c8b48a', '#e2d2ac'], 0.85 - (x - 20) / 16 - (y - 12) / 26, x, y, { en: 0 })); });
  for (const x of [21, 25]) { t.koy(x, 15, INK); t.koy(x, 16, INK); }
  for (let x = 20; x < 27; x++) t.koy(x, 19 + (x === 20 || x === 26 ? -1 : 0), (x & 1) ? INK : '#8e2f2a');
  parca(t, (b) => {
    elips(b, 23, 10, 10.5, 2.8, (x, y) => (y < 10 ? '#e6cc7c' : '#ad8a3c'));
    for (let y = 2; y < 10; y++) { const g = 3.2 + (y - 2) * 0.42; for (let x = Math.floor(23 - g); x < 23 + g; x++) b.koy(x, y, y > 7 ? '#8e2f2a' : x < 22 ? '#e6cc7c' : '#cdaa55'); }
  });
  tutam(t, 17, 58, 4, 2); tutam(t, 29, 58, 4, 3);
  return payla(t);
}
/** Bal kabagi. */
export function balkabagi() {
  const t = new Tuval(24, 20);
  golge(t, 12, 16, 9.5, 2.4, 85);
  parca(t, (b) => {
    elips(b, 12, 11, 9, 6.4, (x, y) => {
      const k = Math.abs(((x - 12) / 3.2) % 1);
      return ton(['#8a3d14', '#b8602a', '#e07a24', '#f6a04a', '#ffc87c'], 0.82 - (x - 9) / 22 - (y - 8) / 16 - (Math.abs(x - 12) % 4 === 3 ? 0.25 : 0), x, y, { en: 0, dama: 0.05 });
    });
    kutu(b, 11, 2, 13, 6, (x) => ['#7eae52', '#5a8a3f', '#3f6b34'][x - 11]);
    b.koy(14, 3, '#5a8a3f');
    b.koy(15, 2, '#5a8a3f');
  });
  return t;
}
/** Yabanilesmis bostan (yer). */
export function bostanYabani() {
  const W = 64, H = 40, t = new Tuval(W, H), T = ['#4a3020', '#5f3f2a', '#775034', '#8f6442'];
  for (let y = 4; y < H; y++) for (let x = 0; x < W; x++) {
    const k = Math.min(x, W - 1 - x, y - 4, H - 1 - y);
    if (hash(x >> 2, y >> 1, 5) < 0.3 + (k < 4 ? 0.35 : 0) || k < 1) continue;
    t.koy(x, y, T[sinirla([2, 3, 2, 1, 1, 0, 0, 1][(y + 2) % 8] + (hash(x, y, 6) < 0.12 ? 1 : 0), 0, 3)]);
  }
  for (let i = 0; i < 60; i++) {
    const u = i / 60, x = 6 + u * 52, y = 16 + Math.sin(u * 9) * 7;
    t.koy(Math.round(x), Math.round(y), '#3f6b34');
    if (i % 5 === 0) parca(t, (b) => { elips(b, x, y - 2, 3.4, 2.4, (a, c) => (c < y - 2 ? '#74b65a' : '#4f8c3f')); }, '#24502c');
  }
  for (const [x, y] of [[10, 34], [30, 37], [52, 33], [40, 14], [20, 12]]) tutam(t, x, y, 6, x);
  return t;
}
/** Hasir kovan (ayakli) ve yan yana ahsap kovan. */
export function sepetKovan() {
  const t = new Tuval(30, 40), S = ['#6b4a1c', '#8f6a2a', '#b98e40', '#dcb45c', '#f3d78a'];
  golge(t, 15, 36, 12, 2.6, 85);
  parca(t, (b) => { for (const x of [6, 21]) direk(b, x, 27, 36, 3); kiris(b, 3, 26, 25, 4); });
  parca(t, (b) => {
    for (let y = 5; y < 25; y++) {
      const u = (y - 5) / 20, g = 10.5 * Math.sin(0.35 + u * 1.25), j = (y - 5) % 4;
      for (let x = Math.floor(15 - g); x < 15 + g; x++) {
        const d = (x + 0.5 - 15) / g;
        b.koy(x, y, ton(S, (j === 3 ? 0.2 : j === 0 ? 0.9 : 0.68) - (d + 0.2) * 0.36 + ((x + (y >> 2) * 2) % 4 === 0 ? -0.1 : 0), x, y, { en: 0, dama: 0.03 }));
      }
    }
    kutu(b, 14, 2, 16, 5, S[2]);
  }, S[0]);
  elips(t, 15, 21, 2.8, 2.4, KARANLIK[0]);
  return t;
}
/** Ahsap kovan. */
export function kutuKovan() {
  const t = new Tuval(32, 42);
  golge(t, 16, 38, 13, 2.6, 85);
  parca(t, (b) => {
    for (const x of [5, 24]) direk(b, x, 32, 38, 3);
    kutu(
      b, 4, 12, 27, 32,
      (x, y) => ton(
        ['#8a7a4a', '#c9b06a', '#e9d48e', '#f8ebb8'], (y === 21 || y === 22 ? 0.1 : y === 12 || y === 23 ? 0.95 : 0.66) - (x > 22 ? 0.25 : 0) - (hash(x >> 2, y, 4) < 0.12 ? 0.15 : 0), x, y,
        { en: 0, dama: 0.03 }
      )
    );
    kutu(b, 11, 29, 20, 30, KARANLIK[1]);
    kutu(b, 2, 7, 29, 11, (x, y) => ['#a8c0d8', '#7f9cbc', '#7f9cbc', '#5f7c9c', '#47617e'][y - 7]);
  });
  kutu(t, 13, 16, 18, 17, '#8a7a4a');
  return t;
}
/** Gecit isareti: suya saplanmis direk, tepesinde kirmizi bez. */
export function gecitDirek() {
  const t = new Tuval(24, 42);
  parca(t, (b) => { cubuk(b, 9, 40, 11, 3, 3, ESKI); }, ESKI[0]);
  parca(t, (b) => {
    for (let y = 5; y < 13; y++) for (let x = 13; x < 21 - Math.abs(y - 8.5) * 0.4 - (hash(y, 1, 3) * 2 | 0); x++) b.koy(x, y + Math.round(Math.sin(x / 2.4) * 0.9), y < 8 ? '#d8664c' : '#a8402f');
  });
  return t;
}
/** Tas bank. */
export function tasBank() {
  const t = new Tuval(46, 26);
  golge(t, 23, 22, 20, 2.8, 85);
  parca(t, (b) => {
    for (const x of [7, 33]) kutu(b, x, 13, x + 6, 22, (a, y) => TAS[a === x ? 4 : a > x + 4 ? 1 : 3]);
    kutu(b, 3, 7, 42, 13, (x, y) => ton(TAS, (y < 10 ? 0.92 : 0.5) - (x / 46) * 0.2 - (hash(x >> 1, y, 4) < 0.1 ? 0.18 : 0), x, y, { dama: 0.04 }));
  }, TAS[0]);
  for (let x = 4; x < 20; x++) if (hash(x >> 1, 1, 5) < 0.6) for (let j = 0; j < 2 + hash(x, 2, 5) * 3; j++) t.koy(x, 7 + j, YOSUN[j ? 1 : 3]);
  tutam(t, 8, 24, 5, 1);
  tutam(t, 38, 24, 4, 2);
  return t;
}
