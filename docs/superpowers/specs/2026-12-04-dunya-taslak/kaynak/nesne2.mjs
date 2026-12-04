// Dunya taslagi 2. tur - taslar, cakil, agac cesitleri, bahce esyalari, canlilar, kopru
import { Tuval, hash, hex } from './firca.mjs';
import { INK } from './nesne.mjs';

const yan = (n, w, h, ciz) => { const t = new Tuval(w * n, h); for (let i = 0; i < n; i++) ciz(t, i * w, i); return t; };
const GOLGE = [22, 32, 24];
// yumusak golge: ic dolu, kenar dama
export function golge(t, cx, cy, rx, ry, a = 80, ox = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
    if (d <= 0.55 || (d <= 1 && (x + y) % 2 === 0)) t.koy(ox + x, y, [...GOLGE, a]);
  }
}
const elipsIc = (x, y, [cx, cy, rx, ry]) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
const AHSAP = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47', '#b88a5c', '#d2a878'];
const GOVDE = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47'];
const TAS = ['#3b3a45', '#5c5a68', '#7b7988', '#9a98a6', '#bab8c4', '#dcdae2'];
const YOSUN = ['#3f6b34', '#5a8a3f', '#7eae52', '#a3cc6a'];
const KESIK = ['#a37c50', '#b8935f', '#d8b88a'];      // kesik agac yuzu halkalari
const CATI = ['#5c2420', '#7e332b', '#a2483a', '#c3634a', '#dd8762'];

// ---------------------------------------------------------------------------
// TASLAR: tumsekli kaya (sol-ust isik, dama gecis, yosun sapka, catlak), cakil, basamak
// ---------------------------------------------------------------------------
export function kaya(tur = 'b') {
  const O = {
    b: { W: 28, H: 21, par: [[14, 11, 10, 7.5], [7.5, 13, 6, 5], [20, 13, 6.5, 5.5], [12.5, 8, 7, 5.5]], yosun: true, catlak: [[15, 5], [15, 6], [16, 7], [16, 8], [15, 9], [16, 10]] },
    o: { W: 20, H: 15, par: [[10, 8, 7, 5], [6, 9.5, 4, 3.5], [13, 7.5, 4.5, 4]], yosun: true, catlak: [[11, 6], [12, 7], [12, 8]] },
    k: { W: 12, H: 9, par: [[6, 4.8, 4.5, 3.2], [4.5, 4.3, 3, 2.5]], yosun: false, catlak: [] },
  }[tur];
  const { W, H, par } = O, t = new Tuval(W, H), b = new Tuval(W, H);
  const ic = (x, y) => y < H - 3 && par.some((p) => elipsIc(x, y, p));
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ic(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2 - 1.5, cy = (y0 + y1) / 2 - 1, rx = (x1 - x0) / 2 + 1, ry = (y1 - y0) / 2 + 1;
  golge(t, (x0 + x1) / 2 + 1.5, y1 + 0.8, rx + 1.5, 2.4, 85);
  const ust = Array(W).fill(-1);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (ic(x, y)) { ust[x] = y; break; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!ic(x, y)) continue;
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    let v = 0.62 - nx * 0.38 - ny * 0.5 + ((x + y) % 2 ? 0.05 : -0.05) + (hash(x, y, 61) < 0.1 ? 0.08 : 0);
    if (!ic(x, y + 1)) v -= 0.25;
    b.koy(x, y, v > 0.95 ? TAS[5] : v > 0.72 ? TAS[4] : v > 0.48 ? TAS[3] : v > 0.24 ? TAS[2] : TAS[1]);
  }
  O.catlak.forEach(([x, y]) => { if (!ic(x, y)) return; b.koy(x, y, TAS[1]); if (ic(x + 1, y)) b.koy(x + 1, y, TAS[4]); });
  if (O.yosun) for (let x = 0; x < W; x++) {
    if (ust[x] < 0) continue;
    const kal = x < cx + 3 ? 2 + (hash(x, 1, 62) < 0.5 ? 1 : 0) : hash(x, 2, 63) < 0.4 ? 1 : 0;
    for (let j = 0; j < kal; j++) {
      const y = ust[x] + j; if (!ic(x, y)) break;
      b.koy(x, y, j === 0 ? (hash(x, y, 64) < 0.5 ? YOSUN[3] : YOSUN[2]) : j === kal - 1 ? YOSUN[0] : YOSUN[1]);
    }
  }
  b.kontur(TAS[0]);
  t.bas(b, 0, 0);
  if (tur !== 'k') [[x0 - 3, y1], [x1 + 2, y1 - 1]].forEach(([x, y]) => { t.koy(x, y, TAS[4]); t.koy(x + 1, y, TAS[3]); t.koy(x, y + 1, TAS[2]); t.koy(x + 1, y + 1, TAS[1]); });
  return t;
}
export function cakil(tohum = 1) {
  const t = new Tuval(12, 7);
  const renk = [['#9a98a6', '#c6c3cf', '#6c6a79'], ['#b39a7c', '#d6c2a4', '#7f6a52'], ['#8f8d9c', '#b5b3c1', '#5c5a68']];
  [[1, 2, 3, 2], [6, 3, 2, 2], [8, 1, 2, 1], [4, 0, 2, 1]].forEach(([x, y, w, h], i) => {
    if (i > 1 && hash(i, tohum, 70) < 0.3) return;
    const [a, b, c] = renk[Math.floor(hash(i, tohum, 71) * 3)];
    for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) t.koy(x + k, y + j, j === 0 && k === 0 ? b : j === h - 1 && h > 1 ? c : a);
    for (let k = 0; k < w; k++) t.koy(x + k, y + h, [30, 26, 22, 70]);
  });
  return t;
}
// sudaki basamak tasi: islak alt kenar + 2 karelik kopuk halkasi
export function basamak() {
  return yan(2, 16, 10, (t, ox, k) => {
    for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) {
      const dx = (x + 0.5 - 8) / 7.6, dy = (y + 0.5 - 5.6) / 4.2, d = dx * dx + dy * dy;
      if (d <= 1 && d > 0.6 && hash(x, y, 80 + k) < 0.6) t.koy(ox + x, y, d > 0.8 ? [220, 244, 251, 210] : [154, 213, 239, 220]);
    }
    const b = new Tuval(16, 10), p = [8, 5, 6, 3.3];
    for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) {
      if (!elipsIc(x, y, p)) continue;
      const nx = (x + 0.5 - 7) / 6, ny = (y + 0.5 - 4) / 3.3;
      const v = 0.62 - nx * 0.3 - ny * 0.55 + ((x + y) % 2 ? 0.05 : -0.05);
      b.koy(x, y, !elipsIc(x, y + 1, p) ? '#56637a' : v > 0.75 ? TAS[4] : v > 0.45 ? TAS[3] : TAS[2]);
    }
    b.kontur('#2e3442');
    t.bas(b, ox, 0);
  });
}

// ---------------------------------------------------------------------------
// AGACLAR: ortak tepe boyacisi (meseyle ayni yontem) + huş, söğüt, devrik kütük, kütük
// ---------------------------------------------------------------------------
function tepe(W, H, tumsek, renk, tohum) {
  const c = new Tuval(W, H), kim = new Int8Array(W * H).fill(-1);
  const ust = Math.min(...tumsek.map((p) => p[1] - p[3])), alt = Math.max(...tumsek.map((p) => p[1] + p[3]));
  tumsek.forEach((p, i) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (elipsIc(x, y, p)) kim[y * W + x] = i; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = kim[y * W + x]; if (i < 0) continue;
    const [cx, cy, rx, ry] = tumsek[i], dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    let v = 0.62 - dx * 0.32 - dy * 0.55 - (y - ust) / (alt - ust) * 0.35;
    if (hash(x, y, tohum) < 0.18) v += 0.12; else if (hash(x, y, tohum + 3) < 0.12) v -= 0.12;
    v += (x + y) % 2 ? 0.06 : -0.06;
    c.koy(x, y, v > 0.92 ? renk[5] : v > 0.7 ? renk[4] : v > 0.45 ? renk[3] : v > 0.2 ? renk[2] : renk[1]);
  }
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const a = kim[y * W + x], u = kim[(y - 1) * W + x];
    if (a >= 0 && u > a) { c.koy(x, y, renk[1]); if (y + 1 < H && kim[(y + 1) * W + x] === a) c.koy(x, y + 1, renk[2]); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c.dolu(x, y) && !c.dolu(x, y + 2)) c.koy(x, y, renk[1]);
  c.kontur(renk[0]);
  return c;
}
const sallaBas = (t, c, ox, kay, esik) => { for (let y = 0; y < c.h; y++) { const k = y < esik ? kay : 0; for (let x = 0; x < c.w; x++) { const p = c.al(x, y); if (p) t.koy(ox + x + k, y, p); } } };

const HUS = ['#2c4a26', '#3f6a2e', '#5a8c3a', '#7aae4a', '#9fcc62', '#c4e488'];
export function hus(tohum = 1) {
  const W = 32, H = 58;
  const c = tepe(W, H, [[16, 17, 10, 9], [9, 21, 6, 5.5], [23, 20, 7, 6], [12, 11, 6, 5], [20, 10, 6, 5], [16, 25, 7, 4], [16, 6, 5, 4]], HUS, tohum);
  return yan(3, W, H, (t, ox, kare) => {
    golge(t, 16, 53.5, 11, 3, 80, ox);
    const g = new Tuval(W, H);
    for (let y = 22; y < 55; y++) {
      const gen = y > 51 ? 5 : 4, x0 = 16 - (gen >> 1), r = hash(y, 0, tohum + 40);
      for (let x = x0; x < x0 + gen; x++) {
        const i = x - x0;
        let col = i === 0 ? '#ffffff' : i === gen - 1 ? '#b9b0a2' : '#e9e3d6';
        if ((r < 0.16 && i < 2) || (r > 0.16 && r < 0.28 && i > 0 && i < 3)) col = '#2f2a28';   // kara serit
        g.koy(x, y, col);
      }
    }
    [[15, 25, -1], [17, 23, 1]].forEach(([x, y, yon]) => { for (let j = 0; j < 4; j++) g.koy(x + yon * j, y - j, '#d6cfc0'); });
    g.kontur('#4a4038');
    t.bas(g, ox, 0);
    sallaBas(t, c, ox, [0, -1, 1][kare], 20);
  });
}

const SOGUT = ['#25421f', '#3d6a2c', '#56893a', '#74a84a', '#98c862', '#bfe08a'];
export function sogut(tohum = 1) {
  const W = 64, H = 70;
  const c = tepe(W, H, [[32, 15, 16, 9], [21, 19, 10, 7], [43, 19, 10, 7], [32, 8, 10, 6]], SOGUT, tohum);
  // dallar YALNIZ tacin altindan ve tacin icinden baslar; disa tasmaz (sallanirken de tac genisligiyle sinirli)
  let solX = W, sagX = 0;
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (c.dolu(x, y)) { solX = Math.min(solX, x); sagX = Math.max(sagX, x); }
  const dallar = [];
  for (let x = solX + 2; x <= sagX - 2; x++) {
    if (hash(x, 1, tohum + 50) < 0.14) continue;
    let ust = -1, alt = -1; for (let y = 0; y < H; y++) if (c.dolu(x, y)) { if (ust < 0) ust = y; alt = y; }
    if (ust < 0) continue;
    const kenar = Math.min(1, Math.abs(x - 32) / (sagX - 32));
    const y0 = Math.max(ust + 3, alt - 8) + Math.floor(hash(x, 3, tohum + 54) * 4);
    const L = Math.min(H - 8 - y0, Math.round(14 + (1 - kenar * kenar) * 18 + hash(x, 2, tohum + 51) * 6));
    dallar.push([x, y0, L, hash(x, 4, tohum + 55) < 0.3, kenar]);
  }
  const dal = (d, [x, y0, L, arka, kenar], i, egim) => {
    const kenarda = kenar > 0.85;
    for (let j = 0; j < L; j++) {
      const yy = y0 + j, u = j / L;
      const kx = Math.max(solX + 1, Math.min(sagX - 1, x + Math.round(egim * Math.pow(u, 1.3) * (i % 2 ? 2.4 : 1.8) * (1 - kenar * 0.5))));
      let v = 0.95 - u * 0.62 + (hash(x, yy, tohum + 52) < 0.25 ? 0.14 : 0) - (arka ? 0.3 : 0) - (i % 4 === 0 ? 0.1 : 0) - (kenarda ? 0.35 : 0);
      d.koy(kx, yy, v > 0.85 ? SOGUT[5] : v > 0.68 ? SOGUT[4] : v > 0.5 ? SOGUT[3] : v > 0.32 ? SOGUT[2] : SOGUT[1]);
      if (!arka && !kenarda && hash(x, yy, tohum + 53) < 0.12) d.koy(kx + (i % 2 ? 1 : -1), yy, SOGUT[3]);
    }
    d.koy(Math.max(solX + 1, Math.min(sagX - 1, x + Math.round(egim * 2))), y0 + L, SOGUT[1]);
  };
  return yan(3, W, H, (t, ox, kare) => {
    golge(t, 32, 64.5, 27, 4.5, 80, ox);
    const g = new Tuval(W, H);
    for (let y = 32; y < 64; y++) {
      const gen = y > 60 ? 12 : y > 56 ? 9 : 8, x0 = 32 - (gen >> 1);
      for (let x = x0; x < x0 + gen; x++) { const i = x - x0; g.koy(x, y, hash(x, y, 9) < 0.15 ? GOVDE[1] : i === 0 ? GOVDE[3] : i === gen - 1 ? GOVDE[1] : GOVDE[2]); }
    }
    g.kontur(GOVDE[0]);
    t.bas(g, ox, 0);
    const egim = [0, -1, 1][kare], arka = new Tuval(W, H), on = new Tuval(W, H);
    dallar.forEach((d, i) => dal(d[3] ? arka : on, d, i, egim));
    t.bas(arka, ox, 0);
    sallaBas(t, c, ox, egim, 14);
    t.bas(on, ox, 0);
  });
}

const KAB = ['#3a2519', '#4f3726', '#6e4e35', '#8a6544', '#a07a55'];
function halka(b, cx, cy, rx, ry, x0, x1, y0, y1, dis) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1) continue;
    b.koy(x, y, d > 0.82 ? dis : d > 0.62 ? KESIK[2] : d > 0.45 ? KESIK[1] : d > 0.22 ? KESIK[2] : KESIK[0]);
  }
}
function mantarCiz(b, x, y) { b.koy(x, y + 1, '#efe2c4'); b.koy(x - 1, y, '#b0703a'); b.koy(x, y, '#d9985a'); b.koy(x + 1, y, '#b0703a'); b.koy(x, y - 1, '#c27c42'); }
export function devrikKutuk() {
  const W = 40, H = 19, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 19, 15.5, 17, 2.6, 80);
  for (let y = 6; y <= 13; y++) for (let x = 3; x <= 32; x++) {
    if (x < 6 && (y * 2 + x) % 5 < 2) continue;                     // kirik sol uc
    const s = y - 6; let col = s === 0 ? KAB[4] : s < 3 ? KAB[3] : s < 6 ? KAB[2] : KAB[1];
    if (hash(x >> 1, y, 90) < 0.16) col = KAB[1];
    b.koy(x, y, col);
  }
  halka(b, 34, 9.8, 3.4, 4.6, 30, 38, 4, 15, KAB[2]);
  for (let x = 7; x <= 27; x++) {                                    // yosun
    if (hash(x, 1, 91) < 0.55) b.koy(x, 6, YOSUN[2]);
    if (hash(x, 2, 92) < 0.3) b.koy(x, 5, YOSUN[3]);
    if (hash(x, 3, 93) < 0.35) b.koy(x, 7, YOSUN[1]);
  }
  mantarCiz(b, 13, 4); mantarCiz(b, 17, 4); mantarCiz(b, 24, 13);
  b.kontur('#2e1d14');
  t.bas(b, 0, 0);
  return t;
}
export function kutuk() {
  const W = 20, H = 18, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 10, 15, 8.5, 2.2, 80);
  for (let y = 6; y <= 14; y++) for (let x = 4; x <= 15; x++) {
    const i = x - 4; let col = i < 2 ? KAB[3] : i > 9 ? KAB[1] : KAB[2];
    if (hash(x, y >> 1, 94) < 0.2) col = KAB[1];
    b.koy(x, y, col);
  }
  [[3, 13], [2, 14], [3, 14], [16, 13], [16, 14], [17, 14]].forEach(([x, y]) => b.koy(x, y, KAB[2]));
  halka(b, 10, 6.2, 6.2, 3, 3, 16, 3, 9, KAB[2]);
  [[4, 8], [4, 9], [5, 9], [4, 11], [5, 12], [4, 12]].forEach(([x, y], i) => b.koy(x, y, i % 2 ? YOSUN[1] : YOSUN[2]));
  mantarCiz(b, 16, 11);
  b.kontur('#2e1d14');
  t.bas(b, 0, 0);
  return t;
}

// ---------------------------------------------------------------------------
// BAHCE: kuyu, posta kutusu, fici, odun yigini, camasir ipi, saksi, bank, tabela, fener
// ---------------------------------------------------------------------------
export function kuyu() {
  const W = 30, H = 38, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 15, 34.5, 14, 3, 85);
  for (let y = 22; y <= 33; y++) for (let x = 3; x <= 26; x++) {
    const s = Math.floor((y - 22) / 3), tx = (x - 3 + (s % 2 ? 2 : 0)) % 5, ty = (y - 22) % 3;
    b.koy(x, y, tx === 0 || ty === 2 ? TAS[1] : ty === 0 ? TAS[4] : x < 8 ? TAS[4] : x > 22 ? TAS[2] : TAS[3]);
  }
  for (let y = 17; y <= 26; y++) for (let x = 1; x <= 28; x++) {
    if (!elipsIc(x, y, [15, 22, 12.5, 4])) continue;
    const icte = elipsIc(x, y, [15, 21.6, 9, 2.6]);
    b.koy(x, y, icte ? (y < 21 ? '#14263a' : '#1d3550') : (x + y) % 4 === 0 ? TAS[2] : y < 21 ? TAS[5] : TAS[4]);
  }
  b.koy(17, 22, '#4f7fa8'); b.koy(18, 22, '#4f7fa8');
  [4, 24].forEach((x) => { for (let y = 7; y <= 22; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); } });
  for (let x = 6; x <= 23; x++) b.koy(x, 10, AHSAP[1]);                        // makara mili
  for (let y = 11; y <= 14; y++) b.koy(15, y, '#d8cfb0');                       // ip
  for (let y = 15; y <= 18; y++) for (let x = 13; x <= 17; x++) b.koy(x, y, y === 16 ? TAS[2] : x === 13 ? AHSAP[4] : AHSAP[3]);
  for (let y = 1; y <= 8; y++) {                                                // cati
    const yg = Math.round(2 + (y - 1) * 1.9);
    for (let x = 15 - yg; x <= 14 + yg; x++) {
      const alt = y === 8, dikis = (x + (y % 2 ? 2 : 0)) % 4 === 0;
      b.koy(x, y, alt ? CATI[1] : dikis ? CATI[2] : x < 15 ? CATI[3] : CATI[2]);
    }
  }
  b.koy(14, 0, CATI[4]); b.koy(15, 0, CATI[4]);
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function posta() {
  const W = 12, H = 22, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 6, 20, 3.5, 1.2, 85);
  for (let y = 9; y <= 20; y++) { b.koy(5, y, AHSAP[4]); b.koy(6, y, AHSAP[2]); }
  for (let y = 2; y <= 8; y++) for (let x = 1; x <= 9; x++) {
    if (y === 2 && (x === 1 || x === 9)) continue;
    b.koy(x, y, y === 2 || x === 1 ? '#e2785f' : x === 9 || y === 8 ? '#8e2f2a' : '#c0453a');
  }
  for (let x = 2; x <= 5; x++) b.koy(x, 5, '#5c1f1c');                         // agiz
  b.koy(10, 3, '#f2c14e'); b.koy(11, 3, '#f2c14e'); b.koy(10, 4, '#c99a2e'); b.koy(10, 5, '#5a3a27'); b.koy(10, 6, '#5a3a27'); // bayrak
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function fici() {
  const W = 13, H = 16, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 6.5, 14, 6, 1.6, 85);
  for (let y = 3; y <= 13; y++) for (let x = 1; x <= 11; x++) {
    if ((y === 3 || y === 13) && (x === 1 || x === 11)) continue;
    let col = x <= 2 ? AHSAP[4] : x >= 10 ? AHSAP[1] : x % 3 === 0 ? AHSAP[2] : AHSAP[3];
    if (y === 5 || y === 11) col = x <= 3 ? TAS[4] : TAS[1];
    b.koy(x, y, col);
  }
  for (let y = 1; y <= 4; y++) for (let x = 1; x <= 11; x++) if (elipsIc(x, y, [6.5, 2.6, 5.2, 1.7])) b.koy(x, y, elipsIc(x, y, [6.5, 2.6, 3.6, 1]) ? AHSAP[5] : AHSAP[3]);
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function odun() {
  const W = 26, H = 18, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 13, 15.6, 12, 2.2, 85);
  [[5, 12], [10.5, 12], [16, 12], [21.5, 12], [7.75, 7.6], [13.25, 7.6], [18.75, 7.6], [10.5, 3.2], [16, 3.2]].forEach(([cx, cy]) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > 2.7) continue;
      b.koy(x, y, d > 2.1 ? AHSAP[1] : d > 1.4 ? KESIK[2] : d > 0.7 ? KESIK[1] : KESIK[2]);
    }
  });
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
// camasir ipi: giysilerin alt ucu ruzgarla salinir (3 kare)
export function camasir() {
  const W = 62, H = 32;
  const ip = (x) => 4 + Math.round(3 * Math.sin((Math.PI * (x - 4)) / 54));
  const giysi = [
    { x0: 9, w: 10, h: 11, R: ['#3d64a6', '#5b8fd6', '#86b5ec'], tur: 'gomlek' },
    { x0: 22, w: 14, h: 15, R: ['#cdbd98', '#efe4c8', '#fffaf0'], tur: 'carsaf' },
    { x0: 39, w: 3, h: 7, R: ['#a8402f', '#d8664c', '#ee8a6c'], tur: 'corap' },
    { x0: 44, w: 3, h: 7, R: ['#a8402f', '#d8664c', '#ee8a6c'], tur: 'corap' },
    { x0: 49, w: 7, h: 10, R: ['#c48a2a', '#e9b949', '#f6d77a'], tur: 'havlu' },
  ];
  return yan(3, W, H, (t, ox, kare) => {
    const egim = [0, -1, 1][kare];
    golge(t, 3.5, 30.5, 3, 1.2, 80, ox); golge(t, 58.5, 30.5, 3, 1.2, 80, ox);
    const d = new Tuval(W, H);
    [2, 57].forEach((x) => { for (let y = 2; y <= 30; y++) { d.koy(x, y, AHSAP[4]); d.koy(x + 1, y, AHSAP[2]); } for (let i = -2; i <= 3; i++) d.koy(x + i, 2, AHSAP[3]); });
    d.kontur(INK);
    t.bas(d, ox, 0);
    for (let x = 4; x <= 56; x++) t.koy(ox + x, ip(x), '#e8dcc0');
    const c = new Tuval(W, H);
    giysi.forEach(({ x0, w, h, R, tur }) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        if (tur === 'gomlek' && j >= 4 && (i < 2 || i > w - 3)) continue;           // kollar sadece ustte
        if (tur === 'corap' && (j < 4 ? i > 1 : false)) continue;
        if (tur === 'carsaf' && j === h - 1 && hash(i, 0, 101) < 0.3) continue;      // dalgali etek
        const kx = x0 + i + Math.round(egim * (j / h) * 1.8), ky = ip(x0 + i) + 1 + j;
        let col = i === 0 ? R[2] : i === w - 1 ? R[0] : R[1];
        if (j === h - 1) col = R[0];
        if (tur === 'carsaf' && (i === 5 || i === 10) && j > 2) col = R[0];          // kivrim
        if (tur === 'havlu' && j % 4 === 2) col = '#d8664c';
        if (tur === 'gomlek' && i === Math.floor(w / 2) && j > 0 && j < h - 1) col = R[0];
        c.koy(kx, ky, col);
      }
    });
    c.kontur(INK);
    t.bas(c, ox, 0);
    giysi.forEach(({ x0, w }) => { t.koy(ox + x0, ip(x0), AHSAP[3]); t.koy(ox + x0 + w - 1, ip(x0 + w - 1), AHSAP[3]); });  // mandal
  });
}
export function saksi(renk = ['#d0524a', '#f08a7a']) {
  const t = new Tuval(10, 12), b = new Tuval(10, 12);
  golge(t, 5, 10.6, 4, 1.4, 85);
  [[3, 4], [4, 3], [5, 3], [6, 4], [2, 5], [7, 5], [4, 5], [5, 4], [3, 5], [6, 5]].forEach(([x, y]) => b.koy(x, y, (x + y) % 2 ? '#4f8c3f' : '#74b65a'));
  [[3, 2], [6, 2], [4, 1], [7, 3], [2, 3], [5, 2]].forEach(([x, y], i) => b.koy(x, y, renk[i % 2]));
  for (let x = 1; x <= 8; x++) b.koy(x, 6, x < 4 ? '#e89a6a' : '#c0683f');
  for (let y = 7; y <= 9; y++) for (let x = 2; x <= 7; x++) b.koy(x, y, x === 2 ? '#dc8a5c' : x === 7 ? '#8e4a2e' : '#c0683f');
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function bank() {
  const W = 26, H = 16, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 13, 13.6, 11.5, 2, 80);
  for (let x = 2; x <= 23; x++) { b.koy(x, 1, AHSAP[5]); b.koy(x, 2, AHSAP[4]); b.koy(x, 4, AHSAP[4]); b.koy(x, 5, AHSAP[3]); }
  [3, 22].forEach((x) => { for (let y = 1; y <= 7; y++) b.koy(x, y, AHSAP[2]); });
  for (let x = 1; x <= 24; x++) { b.koy(x, 7, AHSAP[5]); b.koy(x, 8, AHSAP[4]); b.koy(x, 9, AHSAP[2]); }
  [3, 21].forEach((x) => { for (let y = 10; y <= 12; y++) { b.koy(x, y, AHSAP[2]); b.koy(x + 1, y, AHSAP[1]); } });
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function tabela() {
  const W = 23, H = 28, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 11, 26, 5, 1.5, 85);
  for (let y = 3; y <= 26; y++) { b.koy(10, y, AHSAP[4]); b.koy(11, y, AHSAP[2]); }
  const ok = (x0, x1, y0, yon) => {
    for (let y = y0; y <= y0 + 4; y++) for (let x = x0; x <= x1; x++) b.koy(x, y, y === y0 ? AHSAP[5] : y === y0 + 4 ? AHSAP[2] : AHSAP[4]);
    const uc = yon > 0 ? x1 + 1 : x0 - 1;
    for (let y = y0 + 1; y <= y0 + 3; y++) b.koy(uc, y, AHSAP[4]); b.koy(uc + yon, y0 + 2, AHSAP[4]);
    for (let x = x0 + 2; x <= x1 - 2; x++) if (hash(x, y0, 110) < 0.75) b.koy(x, y0 + 2, AHSAP[1]);   // yazi
  };
  ok(11, 19, 4, 1); ok(3, 10, 11, -1);
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function fener() {
  const W = 12, H = 38, t = new Tuval(W, H), b = new Tuval(W, H), D = ['#1f1b26', '#2f2b36', '#4a4556', '#6a6478'];
  golge(t, 6, 36, 4, 1.3, 85);
  for (let x = 3; x <= 8; x++) { b.koy(x, 35, D[1]); b.koy(x, 34, x < 5 ? D[3] : D[2]); }
  for (let x = 4; x <= 7; x++) b.koy(x, 33, D[2]);
  for (let y = 10; y <= 32; y++) { b.koy(5, y, D[3]); b.koy(6, y, D[2]); }
  b.koy(4, 10, D[2]); b.koy(7, 10, D[2]);
  for (let x = 4; x <= 7; x++) b.koy(x, 1, D[3]); b.koy(5, 0, D[2]); b.koy(6, 0, D[2]);
  for (let x = 3; x <= 8; x++) { b.koy(x, 2, D[2]); b.koy(x, 9, D[2]); }
  for (let y = 3; y <= 8; y++) for (let x = 3; x <= 8; x++) b.koy(x, y, x === 3 || x === 8 ? D[1] : y < 5 ? '#fff4c8' : '#f6d06a');
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
// aksam isiklari ('lighter' katmani): fener basi parlamasi + yerdeki isik havuzu
export function fenerIsigi() {
  const W = 48, H = 40, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2));
    const a = r < 0.28 ? 120 : r < 0.55 ? ((x + y) % 2 ? 80 : 42) : r < 0.8 ? ((x + y) % 2 ? 42 : 0) : r < 1 ? ((x + y) % 4 === 0 ? 30 : 0) : 0;
    if (a) t.koy(x, y, [255, 190, 100, a]);
  }
  return t;
}
export function zeminIsigi() {
  const W = 44, H = 16, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2));
    const a = r < 0.5 ? 58 : r < 0.8 ? ((x + y) % 2 ? 40 : 0) : r < 1 ? ((x + y) % 4 === 0 ? 26 : 0) : 0;
    if (a) t.koy(x, y, [255, 196, 110, a]);
  }
  return t;
}

// ---------------------------------------------------------------------------
// COK: uzun ot obegi, karahindiba (beyaz top / sari), ucusan tohum
// ---------------------------------------------------------------------------
export function uzunOt(tohum = 1) {
  const R = ['#24502c', '#3f7a3c', '#5a9a48', '#84c460', '#c4ec8e'];
  return yan(3, 20, 18, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    for (let i = 0; i < 22; i++) {
      const x = 2 + Math.floor(hash(i, 1, tohum + 20) * 16), boy = 9 + Math.floor(hash(i, 2, tohum + 21) * 8), yon = (hash(i, 3, tohum + 22) - 0.5) * 2;
      for (let j = 0; j < boy; j++) {
        const u = j / boy, x2 = x + Math.round((yon + egim * 1.5) * u * u * 2.2);
        t.koy(ox + x2, 17 - j, u > 0.86 ? R[4] : u > 0.62 ? R[3] : u > 0.32 ? R[2] : u > 0.12 ? R[1] : R[0]);
        if (j < 3) t.koy(ox + x2 + 1, 17 - j, R[j === 0 ? 0 : 1]);
      }
    }
  });
}
export function karahindiba(beyaz = true) {
  return yan(3, 7, 12, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    for (let j = 0; j < 7; j++) t.koy(ox + 3 + (j > 4 ? egim : 0), 11 - j, j < 2 ? '#3f7a3c' : '#5a9a48');
    t.koy(ox + 2, 10, '#5a9a48'); t.koy(ox + 1, 9, '#74b65a'); t.koy(ox + 4, 10, '#74b65a');
    const cx = 3 + egim, cy = 3;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const d = dx * dx + dy * dy; if (d > 5 || (d === 5 && (dx + dy + k) % 2)) continue;
      const col = beyaz ? (dx + dy < 0 ? '#ffffff' : dx + dy > 1 ? '#cfd6df' : '#eef1f5') : d <= 1 ? '#e8a83a' : dx + dy < 0 ? '#fbe27a' : '#f2c94a';
      t.koy(ox + cx + dx, cy + dy, col);
    }
  });
}
export function tohum() {
  return yan(2, 5, 5, (t, ox, k) => t.izgara(k ? ['.....', '.w.w.', '..W..', '..s..', '.....'] : ['.....', '..w..', '.wWw.', '..s..', '.....'],
    { w: [255, 255, 255, 170], W: '#ffffff', s: [200, 192, 168, 210] }, ox, 0));
}

// ---------------------------------------------------------------------------
// CANLILAR (sola bakar; saga giderken aynalanir)
// ---------------------------------------------------------------------------
const SU_HALKA = [[154, 213, 239, 200], [220, 244, 251, 170]];
export function ordek() {
  const R = { g: '#2f6b45', G: '#4c9a5f', e: INK, y: '#f0b43c', Y: '#c98a2a', w: '#f4f1e8', c: '#8a5236', C: '#a8683f', b: '#bdb4a2', B: '#d8d0bf', d: '#8c8475', D: '#6e675b', t: '#3b3a45', T: '#f4f1e8' };
  const govde = [
    '................',
    '...gg...........',
    '..gGGg..........',
    'yygegg..........',
    '.Yggg...........',
    '...ww...bbb.....',
    '..CccbBBBBBbbTt.',
    '..ccbBBBBbbbbtt.',
    '..ccbbdddDDbbt..',
    '...cbbbbbbbbb...',
  ];
  return yan(2, 16, 12, (t, ox, k) => {
    const b = new Tuval(16, 12);
    b.izgara(govde, R, 0, k);
    b.kontur('#2a2630');
    t.bas(b, ox, 0);
    const halka = k ? '.a.aa.a.aa.a.a..' : '..a.aa.a.aa.a...';
    [...halka].forEach((h, x) => { if (h === 'a') t.koy(ox + x, 11, SU_HALKA[(x + k) % 2]); });
  });
}
export function yavru() {
  const R = { y: '#e8c45a', Y: '#f6dc86', k: '#b78d3a', e: INK, o: '#e8913a' };
  const g = ['..yy.....', '.yYey....', 'oyyy.....', '..yYYYy..', '.yYYYyyk.', '..kkkkk..'];
  return yan(2, 9, 8, (t, ox, k) => {
    const b = new Tuval(9, 8);
    b.izgara(g, R, 0, k);
    b.kontur('#4a3424');
    t.bas(b, ox, 0);
    const halka = k ? '.a.a.a.a.' : 'a.a.a.a..';
    [...halka].forEach((h, x) => { if (h === 'a') t.koy(ox + x, 7, SU_HALKA[0]); });
  });
}
export function balik() {
  const s = [18, 50, 82, 105];
  return yan(2, 11, 5, (t, ox, k) => t.izgara(k
    ? ['..ssss.....', '.sssssss..s', 'sssssssss..', '.sssssss..s', '..ssss.....']
    : ['..ssss.....', '.sssssss.s.', 'ssssssssss.', '.sssssss.s.', '..ssss.....'], { s }, ox, 0));
}
export function yusufcuk() {
  const R = { h: '#2a6e9a', b: '#3aa0c8', B: '#5fc4e0', w: [225, 240, 255, 150], W: [240, 250, 255, 190] };
  return yan(2, 11, 5, (t, ox, k) => t.izgara(k
    ? ['...........', '..WWw.WWw..', '.hbBbBbBbbb', '..WWw.WWw..', '...........']
    : ['...ww.ww...', '...Ww.Ww...', '.hbBbBbBbbb', '...Ww.Ww...', '...ww.ww...'], R, ox, 0));
}
export function kurbaga() {
  const R = { g: '#5aa848', G: '#7cc45e', W: '#f4f1e8', p: INK, L: '#bfe08a', d: '#3f7a3c' };
  const K = [
    ['..WW.WW..', '.gWpgWpg.', '.ggggggg.', 'gGgggggGg', '.gLLLLLg.', 'dd.ggg.dd', '.........'],
    ['..WW.WW..', '.gWpgWpg.', '.ggggggg.', 'gGgggggGg', '.gLLLLLg.', 'dd.LLL.dd', '...LLL...'],
    ['..WW.WW..', '.gWpgWpg.', '.ggggggg.', '.GgggggG.', '..gLLLg..', '.g.ggg.g.', 'd.......d'],
  ];
  return yan(3, 9, 7, (t, ox, k) => { const b = new Tuval(9, 7); b.izgara(K[k], R, 0, 0); b.kontur('#24502c'); t.bas(b, ox, 0); });
}
export function serce() {
  const R = { H: '#6b4530', e: INK, k: '#3a2a20', c: '#efe4cc', b: '#9a6c47', d: '#5a3a27', t: '#4a3424', B: '#e6d3b0', l: '#4a3424', w: '#8a5d3d' };
  const K = [
    ['.........', '..HH.....', '.kHeH....', '..cHbbbb.', '..BBbbddt', '...BBbdt.', '....l.l..', '.........'],
    ['.........', '.........', '....bbbb.', '..HHbbddt', '.kHeHbdt.', '..cBBb...', '....l.l..', '.........'],
    ['...ww....', '...www...', '..HHwwb..', '.kHebbbbt', '..cBBbdt.', '.........', '.........', '.........'],
    ['.........', '.........', '..HH.....', '.kHebbbbt', '..cBBbdt.', '...www...', '...ww....', '.........'],
  ];
  return yan(4, 9, 8, (t, ox, k) => t.izgara(K[k], R, ox, 0));
}
export function kusGolge() { const t = new Tuval(7, 3); golge(t, 3.5, 1.5, 3, 1.2, 70); return t; }
// akinti cizgisi (dere boyunca akar; 4 kare dogar-uzar-kopar)
export function akinti() {
  const R = { a: [154, 213, 239, 200], b: '#dcf4fb' };
  return yan(4, 3, 7, (t, ox, k) => t.izgara([
    ['...', '...', '.a.', '.a.', '...', '...', '...'],
    ['...', '.a.', '.b.', '.a.', '.a.', '...', '...'],
    ['.a.', '.b.', '.b.', '.a.', '...', '.a.', '...'],
    ['...', '.a.', '...', '...', '.a.', '...', '.a.'],
  ][k], R, ox, 0));
}

// ---------------------------------------------------------------------------
// KOPRU: arka (korkuluk + tabla, zemin katmani) ve on korkuluk (siralanir)
// ---------------------------------------------------------------------------
const DIREK = [3, 34, 65];
export function kopruArka() {
  const W = 70, H = 29, t = new Tuval(W, H), b = new Tuval(W, H);
  for (let x = 2; x <= 67; x++) { t.koy(x, 26, [10, 30, 50, 95]); if (x % 2) t.koy(x, 27, [10, 30, 50, 70]); }
  for (let y = 7; y <= 25; y++) for (let x = 2; x <= 67; x++) {
    const p = Math.floor((x - 2) / 4), i = (x - 2) % 4;
    let col = i === 3 ? AHSAP[1] : i === 0 ? (p % 2 ? AHSAP[4] : AHSAP[5]) : p % 2 ? AHSAP[3] : AHSAP[4];
    if (y === 7) col = AHSAP[5];
    if (y >= 24) col = y === 24 ? AHSAP[2] : AHSAP[1];
    if (i !== 3 && y < 24 && hash(x, y, 120) < 0.05) col = AHSAP[2];
    if ((y === 9 || y === 22) && i === 1) col = AHSAP[0];
    b.koy(x, y, col);
  }
  DIREK.forEach((x) => { for (let y = 0; y <= 8; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); } });
  for (let x = 3; x <= 66; x++) { b.koy(x, 2, AHSAP[5]); b.koy(x, 3, AHSAP[3]); }
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function kopruOn() {
  const W = 70, H = 12, t = new Tuval(W, H), b = new Tuval(W, H);
  DIREK.forEach((x) => { for (let y = 0; y <= 10; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); } });
  for (let x = 3; x <= 66; x++) { b.koy(x, 2, AHSAP[5]); b.koy(x, 3, AHSAP[3]); }
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
void hex;

// ---------------------------------------------------------------------------
// YURUYUS EFEKTLERI: yol tozu (3 kare), kumda ayak izi, ucusan ot kirintisi (2 kare)
// ---------------------------------------------------------------------------
export function toz() {
  // yol tozundan acik, ust kenari aydinlik kucuk bulut: kabarir, sonra dagilir
  const R = { a: [226, 204, 164, 235], b: [248, 238, 214, 230], c: [226, 204, 164, 160], o: [196, 168, 124, 200] };
  return yan(3, 11, 8, (t, ox, k) => t.izgara([
    ['...........', '...........', '...........', '....bb.....', '...abba....', '...aaaa....', '....oo.....', '...........'],
    ['...........', '...bb.bb...', '..abbaabba.', '..aabbbbaa.', '..aaaaaaao.', '...oaaaoo..', '....o.o....', '...........'],
    ['..c.....c..', '...........', '.c..cc...c.', '....c..c...', '..c.....c..', '.....c.....', '...........', '...........'],
  ][k], R, ox, 0));
}
export function ayakIzi() {
  // kuma basilmis cukur: koyu ic, altta itilen acik kum dudagi. kare 0 dikey yuruyus, kare 1 yatay
  const R = { a: [176, 142, 94, 200], b: [138, 104, 64, 225], l: [250, 240, 208, 215] };
  return yan(2, 4, 4, (t, ox, k) => t.izgara(k ? ['....', '.aa.', 'abba', '.ll.'] : ['.a..', 'aba.', 'aba.', '.l..'], R, ox, 0));
}
export function otParca() {
  return yan(2, 3, 3, (t, ox, k) => t.izgara(k ? ['...', '.g.', 'G..'] : ['.g.', 'G.g', '...'], { g: '#84c460', G: '#5a9a48' }, ox, 0));
}
