/**
 * tools/dunya/yer/yikinti.js - Yikinti yerleri: kule, ev kalintisi parcalari, yikik kulube, kuru kuyu, devrik araba.
 * yer_nesne setinin cizimleri; tablo ../yerNesneSeti.js'te.
 */
import {
  Tuval, hash, N, BOZ, YOSUN, KERESTE, ESKI, KARANLIK, golge, parca, kutu, elips, elipsIc, cubuk, direk, ton, tasSira, tutam, sarmasik, sinirla, payla,
} from './ortak.js';
/** Kirik duvar ustu: basamak basamak inen tas siralari. egri(x) ust satir. */
const kirik = (egri, h = 6, w = 11) => (x) => { const r = Math.floor(x / (w * 0.5)); return Math.round((egri(r * w * 0.5) + (hash(r, 1, 77) - 0.5) * 7) / h) * h; };
/** Yikik tas duvar parcasi; P palet, ust(x): ilk dolu satir. pencere: [[cx, y0, y1, yari], ...] */
function duvar(b, x0, x1, alt, ust, { P = BOZ, pencere = [], ofs = 0, golgeSag = 5, yosun = 0.35 } = {}) {
  const bos = (x, y) => pencere.some(([cx, p0, p1, r]) => { const d = Math.abs(x + 0.5 - cx); return d < r && y <= p1 && y >= p0 + r - Math.sqrt(Math.max(0, r * r - d * d)); });
  for (let x = x0; x <= x1; x++) { const u = ust(x); for (let y = u; y <= alt; y++) {
    if (bos(x, y)) continue;
    let i = tasSira(x + ofs, y - alt + 600); if (y === u) i = 5; else if (y === u + 1) i = Math.max(i, 4);
    if (x > x1 - golgeSag && i > 1) i--; if (bos(x + 1, y) || bos(x, y + 1)) i = 2; if (bos(x - 1, y)) i = 5; if (y > alt - 2) i = Math.max(1, i - 1);
    if (hash(x, y, 14) < 0.035) i = Math.max(1, i - 1);
    b.koy(x, y, P[i]);
  } }
  for (let x = x0; x <= x1; x++) {
    if (hash(x >> 2, 2, 31 + ofs) > yosun) continue;
    const u = ust(x), k = 2 + Math.floor(hash(x, 4, 32) * 3);
    for (let j = 0; j < k; j++) if (!bos(x, u + j)) b.koy(x, u + j, YOSUN[j === 0 ? 3 : j === k - 1 ? 0 : 1]);
  }
  for (let x = x0; x <= x1; x++) if (hash(x >> 1, 3, 33) < 0.3) {
    const k = 1 + Math.floor(hash(x, 6, 34) * 5);
    for (let j = 0; j < k; j++) if (!bos(x, alt - j)) b.koy(x, alt - j, YOSUN[j === k - 1 ? 2 : j ? 1 : 0]);
  }
}
/** Dokulmus kesme tas parcalari: [[x, y, rx, ry], ...]. */
const tasYigini = (t, liste, P = BOZ) => liste.forEach(([x, y, rx, ry], i) => parca(t, (b) => {
  for (let a = Math.floor(x - rx); a <= x + rx; a++) for (let c = Math.floor(y - ry); c <= y + ry; c++) {
    if (Math.abs(a - x) > rx - 0.6 && Math.abs(c - y) > ry - 0.6) continue;
    b.koy(a, c, P[c < y - ry * 0.3 ? 5 : a > x + rx * 0.4 ? 2 : hash(a, c, i) < 0.15 ? 2 : 3]);
  }
}, P[0]));
/** Terk edilmis kule: yuvarlak tas kule, tepesi yikik, kapisi kararmis, sarmasikli. */
export function kule() {
  const W = 92, H = 140, t = new Tuval(W, H), cx = 44, R = 28, ALT = 130;
  golge(t, 48, 131, 40, 6, 90);
  const ust = (x) => {
    const u = (x + 0.5 - cx) / R;
    const k = [14, 10, 12, 6, 8, 20, 26, 38, 46, 52, 46];
    const i = sinirla(Math.floor((u + 1) / 2 * k.length), 0, k.length - 1);
    return k[i] + (hash(x >> 2, 1, 3) < 0.4 ? 3 : 0);
  };
  // icinin arka yuzu: tepedeki yikiktan gorunur
  parca(t, (b) => {
    for (let x = cx - R + 3; x < cx + R - 3; x++) for (let y = 24; y < 62; y++) {
      const d = (x + 0.5 - cx) / R;
      if (y < 32 - Math.sqrt(Math.max(0, 1 - d * d)) * 8 + (x > cx ? (x - cx) * 0.7 : 0)) continue;
      b.koy(x, y, [BOZ[1], BOZ[1], BOZ[1], BOZ[2], BOZ[2], BOZ[2]][tasSira(x, y)] ?? BOZ[1]);
    }
  }, BOZ[0]);
  parca(t, (b) => {
    for (let y = 4; y < ALT; y++) { const gen = R + (y > ALT - 12 ? (y - ALT + 12) * 0.35 : 0) + (y > 70 && y < 74 ? 2 : 0); for (let x = Math.floor(cx - gen); x < cx + gen; x++) {
      const d = (x + 0.5 - cx) / gen; if (Math.abs(d) >= 1 || y < ust(x)) continue;
      const u = Math.asin(d) * R + 200; let i = tasSira(Math.floor(u), y, { w: 12 }); if (y < ust(x) + 2) i = 5;
      let v = i / 5 + 0.1 - (d + 0.25) * 0.3 - (d > 0.55 ? 0.12 : 0) - (d < -0.9 ? 0.1 : 0); if (y >= 70 && y < 74) v = y === 70 ? 0.95 - d * 0.3 : y === 73 ? 0.1 : 0.6 - d * 0.3;
      if (hash(x, y, 15) < 0.04) v -= 0.18; b.koy(x, y, ton(BOZ, v, x, y, { dama: 0.05 }));
    } }
  }, BOZ[0]);
  const mazgal = (x, y, h) => {
    kutu(t, x - 1, y - 1, x + 5, y + h, BOZ[1]);
    kutu(t, x, y, x + 4, y + h - 1, (a, c) => (a === x ? KARANLIK[2] : KARANLIK[0]));
    kutu(t, x - 2, y + h, x + 6, y + h + 1, (a, c) => BOZ[c === y + h ? 5 : 2]);
  };
  mazgal(28, 48, 12); mazgal(48, 84, 12);
  // kapi: kemer taslari, kararmis ic, menteseden sarkan tahta
  kutu(t, 32, 96, 56, 129, (x, y) => {
    const d = Math.hypot(x + 0.5 - 44.5, Math.min(0, y - 108));
    return d < 12.6 && Math.abs(x + 0.5 - 44.5) < 12.6 ? (
      d > 9.4 || Math.abs(x + 0.5 - 44.5) > 9.4 ? BOZ[
        (Math.floor(Math.atan2(y - 108, x - 44.5) * 4) + 20) % 2 || y % 6 === 0 ? 5 : 2
      ] : KARANLIK[y > 122 && hash(x, y, 5) < 0.5 ? 2 : y > 112 ? 1 : 0]
    ) : null;
  });
  parca(t, (b) => {
    for (let y = 101; y < 129; y++) for (let x = 36; x < 43; x++) {
      if (y < 104 && x < 38) continue;
      const k = Math.round((y - 101) * 0.12);
      b.koy(x - k + 2, y, ESKI[(x - 36) % 4 === 3 ? 1 : hash(x, y >> 2, 6) < 0.2 ? 2 : 3]);
    }
    for (const y of [107, 121]) for (let x = 35; x < 42; x++) b.koy(x, y, '#4e4a5a');
  });
  parca(t, (b) => { cubuk(b, 58, 46, 80, 34, 4, ESKI, { tohum: 4 }); cubuk(b, 60, 60, 74, 58, 3, ESKI, { tohum: 5 }); });                    // disari sarkan kirisler
  sarmasik(t, 20, 56, 40, 2); sarmasik(t, 24, 50, 58, 4); sarmasik(t, 64, 72, 44, 7); sarmasik(t, 68, 86, 34, 9); sarmasik(t, 40, 14, 30, 5);
  tasYigini(t, [[74, 127, 7, 5], [82, 131, 5, 4], [66, 131, 5, 4], [76, 118, 5, 4], [12, 131, 5, 4], [87, 126, 3, 3], [22, 134, 4, 3]]);
  for (const [x, y, n, s] of [[8, 135, 5, 1], [28, 134, 6, 2], [60, 136, 5, 3], [84, 137, 5, 4]]) tutam(t, x, y, n, s);
  return payla(t);
}
/** Ev kalintisi parcalari: arka duvar (pencere + ocak bacasi), yanlar, onde iki alcak parca, zemin. */
export function evArka() {
  const W = 116, H = 78, t = new Tuval(W, H);
  kutu(t, 4, 71, 114, 76, (x, y) => (y < 74 || (x + y) % 2 ? [22, 32, 24, 80] : null));
  parca(
    t,
    (b) => duvar(b, 4, 110, 71, kirik((x) => (x < 14 ? 18 : x < 34 ? 24 + (x - 14) * 0.5 : x < 58 ? 30 : x < 66 ? 24 : x < 88 ? 14 : 24 + (x - 88) * 1.4)), { pencere: [[28, 44, 58, 7]] }),
    BOZ[0]
  );
  parca(t, (b) => { duvar(b, 64, 92, 74, (x) => (x < 68 || x > 88 ? 34 : 5 + (hash(x >> 2, 9, 4) < 0.5 ? 4 : 0)), { ofs: 5, yosun: 0.2 }); }, BOZ[0]);   // ocak bacasi
  kutu(t, 70, 56, 86, 74, (x, y) => (y < 59 && (x < 72 || x > 84) ? null : y > 71 ? (hash(x, y, 2) < 0.5 ? '#4a4246' : '#3a3434') : KARANLIK[y < 62 ? 0 : 1]));
  kutu(t, 67, 52, 89, 55, (x, y) => BOZ[y === 52 ? 5 : y === 55 ? 1 : 3]);
  kutu(t, 19, 59, 37, 61, (x, y) => BOZ[y === 59 ? 5 : 2]);
  sarmasik(t, 12, 20, 38, 3); sarmasik(t, 48, 32, 26, 6); sarmasik(t, 104, 48, 20, 2);
  return t;
}
/** Yan duvar; sag=true: ortasi yikik cesit. */
export function evYan(sag = false) {
  const W = 18, H = 70, t = new Tuval(W, H);
  parca(t, (b) => { for (let y = 4; y < 64; y++) {
    const son = 58, bosluk = sag ? y > 30 && y < 40 : false;
    if (y > son || bosluk) continue;
    for (let x = 3; x < 14; x++) {
      const j = Math.floor(y / 7), i = y % 7 === 6 ? 1 : x === 3 ? 5 : x === 13 ? 1 : (x + j * 4) % 9 === 0 ? 2 : hash(x, j, 5) < 0.2 ? 3 : 4;
      b.koy(x, y, BOZ[i]);
    }
  }
    for (let x = 3; x < 14; x++) for (let y = 53; y < 66; y++) b.koy(x, y, BOZ[y === 53 ? 5 : tasSira(x, y)]); }, BOZ[0]);
  for (let y = 5; y < 52; y++) for (let x = 3; x < 14; x++) if (t.al(x, y)?.[3] === 255 && hash(x >> 2, y >> 2, sag ? 6 : 7) < 0.22) t.koy(x, y, YOSUN[(x + y) % 3 ? 1 : 2]);
  tutam(t, 5, 68, 4, 2); tutam(t, 13, 68, 3, 4);
  return t;
}
/** Onde alcak duvar parcasi; sag=true: aynasi yonde inen cesit. */
export function evOn(sag = false) {
  const W = 44, H = 34, t = new Tuval(W, H);
  golge(t, 22, 29, 20, 3, 80);
  parca(t, (b) => duvar(b, 3, 38, 29, kirik((x) => (sag ? 28 - x * 0.55 : 8 + x * 0.45)), { ofs: sag ? 3 : 8, golgeSag: 3 }), BOZ[0]);
  tasYigini(t, sag ? [[6, 28, 4, 3], [13, 30, 3, 2]] : [[36, 28, 4, 3], [30, 30, 3, 2]]);
  tutam(t, 8, 32, 5, 3); tutam(t, 34, 32, 5, 6);
  return t;
}
/** Eski dosemenin kalani: tahtalar arasindan ot cikar (yer). */
export function evZemin() {
  const W = 96, H = 48, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = Math.floor(y / 6), k = Math.min(x, W - 1 - x, y, H - 1 - y), ek = (x + s * 23) % 34;
    if (hash(x >> 3, y >> 2, 8) < 0.2 + (k < 6 ? 0.35 : 0) || hash(x >> 1, y >> 1, 9) < 0.1 + (k < 3 ? 0.4 : 0)) {
      if (hash(x, y, 10) < 0.55 && k > 1) t.koy(x, y, hash(x, y, 11) < 0.3 ? '#6b5136' : '#7d6242');
      continue;
    }
    t.koy(x, y, ESKI[y % 6 === 5 || ek === 0 ? 1 : y % 6 === 0 ? 5 : hash(x >> 2, y, 12) < 0.18 ? 3 : 4]);
  }
  for (const [x, y] of [[14, 20], [38, 34], [62, 14], [80, 38], [48, 46]]) tutam(t, x, y, 6, x);
  return t;
}
/** Ormandaki yikik kulube: catisi cokmus, icinden agac filizi cikmis. */
export function kulubeYikik() {
  const W = 104, H = 100, t = new Tuval(W, H), { SIVA, KIRIS } = N.KULUBE_PALET, S = ['#8f8468', '#b0a484', '#c9bfa0'], CATI = ['#2e2a24', '#4a4236', '#6a5d48', '#877858', '#a4946e'];
  golge(t, 52, 93, 48, 5, 85);
  // icerisi ve arka duvar
  parca(t, (b) => { kutu(b, 14, 40, 89, 90, (x, y) => (y < 62 ? KARANLIK[(x >> 2) % 3 ? 1 : 0] : KARANLIK[1])); });
  parca(t, (b) => {                                                                            // siva duvar, dokulmus; altinda tas
    for (let x = 14; x < 90; x++) { const u = x < 40 ? 48 : x < 62 ? 50 + (x - 40) * 1.1 : x < 74 ? 74 - (x - 62) * 0.8 : 62; for (let y = Math.floor(u); y < 91; y++) {
      const tas = y > 82 || hash(x >> 3, y >> 3, 21) < 0.34;
      let c = tas ? BOZ[tasSira(x, y, { h: 5, w: 8 })] : S[x > 84 ? 0 : hash(x, y, 4) < 0.12 ? 0 : hash(x, y, 5) < 0.06 ? 2 : 1];
      b.koy(x, y, c);
      } }
    for (const x of [14, 40, 62, 88]) for (let y = 50; y < 84; y++) if (b.dolu(x, y)) { b.koy(x, y, ESKI[1]); b.koy(x + 1, y, ESKI[3]); }
  });
  kutu(t, 46, 68, 58, 90, (x, y) => (x === 46 || x === 58 || y === 68 ? ESKI[0] : KARANLIK[y > 84 && (x + y) % 2 ? 2 : 0]));                                            // kapisiz giris
  kutu(t, 22, 58, 34, 70, (x, y) => (x === 22 || x === 34 || y === 58 || y === 70 ? ESKI[0] : KARANLIK[0])); cubukla(t, 23, 60, 34, 68);
  // cati: solda duran yari, sagda cokup sarkan yari, acikta kalan mertekler
  parca(t, (b) => { for (const x of [50, 58, 66, 74, 82]) cubuk(b, 48, 14, x + 12, 58 - (x - 50) * 0.1, 3, ESKI, { tohum: x }); cubuk(b, 28, 14, 74, 17, 4, ESKI, { tohum: 2 }); });
  parca(t, (b) => {
    for (let y = 12; y < 52; y++) {
      const yg = 12 + (y - 12) * 0.98, x0 = Math.max(4, Math.round(44 - yg)), x1 = 52 - Math.floor((y - 12) * 0.12) - (hash(y >> 2, 1, 3) * 9 | 0);
      for (let x = x0; x < x1; x++) {
        const s = (y - 12) >> 2, j = (y - 12) & 3;
        if (hash((x + s * 3) >> 2, s, 24) < 0.07 && y > 18) continue;
        let i = j === 3 ? 1 : (x + s * 3) % 6 === 0 ? 2 : hash((x + s * 3) / 6 | 0, s, 25) < 0.3 ? 2 : 3;
        if (j === 0 && i === 3) i = 4;
        b.koy(x, y, CATI[i]);
      }
    }
  }, CATI[0]);
  parca(t, (b) => {
    for (let i = 0; i < 26; i++) for (let j = 0; j < 22; j++) {
      const x = 70 + i - (j >> 1), y = 52 + j + (i >> 1);
      if (hash(i >> 2, j >> 2, 26) < 0.16) continue;
      b.koy(x, y, CATI[j % 4 === 3 ? 1 : (i + (j >> 2) * 3) % 6 === 0 ? 2 : 3]);
    }
  }, CATI[0]);
  for (let x = 6; x < 50; x++) for (let y = 12; y < 50; y++) if (t.al(x, y)?.[3] === 255 && hash(x >> 2, y >> 2, 27) < 0.26 && hash(x, y, 28) < 0.75) t.koy(x, y, YOSUN[(x * 3 + y) % 5 < 2 ? 2 : 1]);
  sarmasik(t, 18, 50, 34, 2); sarmasik(t, 84, 74, 16, 4); sarmasik(t, 38, 44, 30, 7);
  const tac = N.tepe(W, H, [[72, 14, 10, 8], [62, 18, 8, 7], [82, 19, 8, 7], [72, 23, 12, 6]], ['#1f4229', '#2d5a32', '#3f7439', '#558f43', '#73ad53', '#9bcb70'], 12);
  parca(t, (b) => { for (let y = 26; y < 58; y++) { b.koy(72, y, N.GOVDE[3]); b.koy(73, y, N.GOVDE[2]); b.koy(74, y, N.GOVDE[1]); } }, N.GOVDE[0]); t.bas(tac, 0, 0);
  tasYigini(t, [[94, 91, 5, 4], [87, 95, 4, 3], [98, 95, 3, 2], [10, 94, 4, 3]]);
  for (const [x, y, n, s] of [[8, 98, 5, 1], [28, 97, 6, 2], [42, 96, 4, 7], [66, 97, 6, 3], [80, 98, 5, 4]]) tutam(t, x, y, n, s);
  return t;
}
/** Bos pencereye capraz cakili tahta. */
const cubukla = (t, x0, y0, x1, y1) => { parca(t, (b) => { cubuk(b, x0 - 3, y0, x1 + 2, y1, 3, ESKI); }, ESKI[0]); };
/** Kuru kuyu: cati direginin biri kirik, kovasi yanda, ici kum. */
export function kuruKuyu() {
  const W = 46, H = 48, t = new Tuval(W, H);
  golge(t, 21, 41.5, 18, 4, 88);
  parca(t, (b) => { direk(b, 7, 6, 28, 3, ESKI); cubuk(b, 7, 9, 26, 4, 3, ESKI); });
  parca(t, (b) => {
    for (let y = 26; y <= 41; y++) for (let x = 5; x <= 36; x++) {
      const d = (x + 0.5 - 21) / 16;
      if (Math.abs(d) > 1) continue;
      const e = Math.sqrt(1 - d * d);
      if (y > 36 + e * 5) continue;
      const u = Math.asin(d) * 16 + 100;
      let v = tasSira(Math.floor(u), y + 4, { h: 5, w: 8 }) / 5 + 0.08 - d * 0.28;
      b.koy(x, y, ton(BOZ, v, x, y, { dama: 0.05 }));
    }
    elips(
      b, 21, 26, 16, 5.6,
      (x, y) => (elipsIc(x, y, 21, 26, 11.5, 3.6) ? (y > 26 ? '#8a744a' : y > 24 ? '#5c4a2e' : KARANLIK[1]) : BOZ[(Math.floor(Math.atan2((y - 26) * 3, x - 21) * 3.4) + 30) % 2 ? 5 : 4])
    );
  }, BOZ[0]);
  for (const [x, y] of [[11, 24], [30, 30], [27, 38]]) { t.koy(x, y, BOZ[1]); t.koy(x + 1, y + 1, BOZ[1]); t.koy(x + 1, y + 2, BOZ[1]); }
  parca(t, (b) => {
    for (let y = 36; y < 44; y++) for (let x = 36; x < 45; x++) {
      if ((x === 36 || x === 44) && (y === 36 || y === 43)) continue;
      b.koy(x, y, x > 42 ? KARANLIK[2] : y === 38 || y === 42 ? '#6c6878' : ESKI[y < 39 ? 5 : 3]);
    }
  });
  for (let i = 0; i < 14; i++) t.koy(26 + i * 0.8, 30 + Math.sin(i / 2) * 1.6 + i * 0.5, i % 2 ? '#c9ad74' : '#8a744a');
  tasYigini(t, [[4, 42, 3, 2], [30, 44, 3, 2]]);
  tutam(t, 14, 45, 4, 2, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']); tutam(t, 40, 47, 3, 5, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']);
  return payla(t);
}
/** Tekerlek (cx, cy, r): jant, 8 cubuk, gobek. basik: yandan bakista dikey ezilme. */
function teker(b, cx, cy, r, basik = 1, eksik = 0) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) / basik, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (d > r) continue;
    if (eksik && a > 0.3 && a < 0.3 + eksik) continue;
    if (d > r - 2.3) b.koy(x, y, KERESTE[d > r - 0.9 ? 2 : dx + dy < 0 ? 5 : 3]);
    else if (d < 2) b.koy(x, y, d < 0.9 ? '#24202c' : KERESTE[4]);
    else if (Math.abs(Math.sin(a * 4)) * d < 1) b.koy(x, y, KERESTE[4]);
  }
}
/** Devrilmis araba: yan yatmis kasa, havada bir teker, dokulen cuval ve elmalar. */
export function devrikAraba() {
  const W = 92, H = 56, t = new Tuval(W, H), C = ['#6a5638', '#8c7650', '#ab966c', '#c8b48a'];
  golge(t, 42, 48, 38, 5, 88);
  parca(t, (b) => { cubuk(b, 58, 34, 86, 44, 3.4, KERESTE, { tohum: 2 }); cubuk(b, 58, 26, 84, 31, 3.4, KERESTE, { tohum: 3 }); });                                        // oklar
  parca(t, (b) => teker(b, 26, 13, 11.5, 1));
  parca(t, (b) => {                                                                                                                                    // kasanin alti yukari bakar
    for (let y = 16; y < 48; y++) for (let x = 10; x < 62; x++) {
      const k = y < 22 ? (22 - y) * 0.8 : 0;
      if (x < 10 + k || x > 61 - k) continue;
      const ust = y < 24;
      const j = ust ? (x - 10) % 8 : (y - 24) % 8;
      let i = ust ? (j === 7 ? 1 : j === 0 ? 5 : 4) : j === 7 ? 1 : j === 0 ? 4 : 3;
      if (hash(x >> 2, y >> 1, 7) < 0.12) i = Math.max(1, i - 1);
      if (!ust && hash(x >> 3, y >> 3, 9) < 0.08) { b.koy(x, y, KARANLIK[1]); continue; }
      b.koy(x, y, KERESTE[i]);
    }
    for (const x of [12, 35, 57]) kutu(b, x, 22, x + 3, 47, (a) => KERESTE[a === x ? 5 : a === x + 3 ? 1 : 4]);
  });
  parca(t, (b) => { teker(b, 74, 41, 10, 0.42, 1.1); });
  for (const [x, y, e] of [[66, 48, 0], [54, 50, 1]]) parca(t, (b) => elips(b, x, y - 3, 7, 5, (a, c) => ton(C, 0.75 - (a - x) / 16 - (c - y + 3) / 12, a, c, { en: 0 })));
  for (const [x, y] of [[76, 50], [80, 47], [72, 52], [84, 51], [62, 53], [46, 52]]) parca(t, (b) => elips(b, x, y, 1.9, 1.8, (a, c) => (a + c < x + y - 0.5 ? '#ee6a52' : '#b8332a')));
  tutam(t, 10, 51, 5, 1, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']); tutam(t, 32, 52, 5, 3, ['#5c4f22', '#7a6529', '#a98c3a', '#dcc672']);
  return t;
}
