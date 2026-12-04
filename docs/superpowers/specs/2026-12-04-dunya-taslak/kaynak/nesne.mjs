// Dunya taslagi - nesneler, susler, ortam ogeleri, karakterler (hepsi PNG'ye dokulur)
import { Tuval, hash, hex } from './firca.mjs';

export const INK = '#2a1f24';
const yan = (n, w, h, ciz) => { const t = new Tuval(w * n, h); for (let i = 0; i < n; i++) ciz(t, i * w, i); return t; };

// ---------------------------------------------------------------------------
// AGAC: tepe = tumsek disklerin birlesimi; her tumsek kendi sol-ust isigini alir.
// kareler: 3 (tepe 0 / -1 / +1 piksel yana; govde sabit) -> hafif sallanma
// ---------------------------------------------------------------------------
const YAPRAK = {
  mese: ['#22472c', '#335f35', '#477d3d', '#5f9c48', '#80bd5c', '#a6da7c'],
  pembe: ['#6a3450', '#8e4a6c', '#b4668a', '#d48aa9', '#eeb2c8', '#fbd9e5'],
};
const GOVDE = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47'];
export function agac(tur = 'mese', tohum = 1) {
  const W = 44, H = 56, renk = YAPRAK[tur];
  return yan(3, W, H, (t, ox, kare) => {
    const kay = [0, -1, 1][kare];
    // golge (yere)
    for (let y = 46; y < 55; y++) for (let x = 6; x < 38; x++) {
      const dx = (x + 0.5 - 22) / 15, dy = (y + 0.5 - 50.5) / 4; if (dx * dx + dy * dy <= 1) t.koy(ox + x, y, [20, 36, 22, 80]);
    }
    // govde + kok
    const g = new Tuval(W, H);
    for (let y = 30; y < 50; y++) {
      const gen = y > 46 ? 9 : 6, x0 = 22 - Math.floor(gen / 2);
      for (let x = x0; x < x0 + gen; x++) {
        const i = x - x0; g.koy(x, y, i === 0 ? GOVDE[3] : i < gen / 2 ? GOVDE[2] : i === gen - 1 ? GOVDE[1] : GOVDE[2]);
        if (hash(x, y, 7) < 0.12) g.koy(x, y, GOVDE[1]);
      }
    }
    g.kontur(GOVDE[0]);
    t.bas(g, ox, 0);
    // tepe
    const tumsek = [[22, 22, 16, 13], [12, 22, 9, 8], [32, 21, 9, 8], [16, 13, 9, 8], [28, 12, 9, 8], [22, 9, 8, 7], [11, 28, 7, 6], [33, 28, 7, 6], [22, 30, 11, 6]];
    const c = new Tuval(W, H), kim = new Int8Array(W * H).fill(-1);
    tumsek.forEach(([cx, cy, rx, ry], i) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) kim[y * W + x] = i;
      }
    });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = kim[y * W + x]; if (i < 0) continue;
      const [cx, cy, rx, ry] = tumsek[i];
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      let isik = 0.62 - dx * 0.32 - dy * 0.55 - (y - 8) / 40 * 0.35;  // sol-ust parlak, alt koyu
      if (hash(x, y, tohum) < 0.18) isik += 0.12; else if (hash(x, y, tohum + 3) < 0.12) isik -= 0.12;  // yaprak dokusu
      const dama = (x + y) % 2 ? 0.06 : -0.06;                                                         // bant gecisi titreme
      const v = isik + dama;
      c.koy(x, y, v > 0.92 ? renk[5] : v > 0.7 ? renk[4] : v > 0.45 ? renk[3] : v > 0.2 ? renk[2] : renk[1]);
    }
    // kume ayrimi: arkadaki tumsegin, ondeki tumsegin hemen altinda kalan pikseli koyu
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
      const a = kim[y * W + x], u = kim[(y - 1) * W + x];
      if (a >= 0 && u > a) { c.koy(x, y, renk[1]); if (y + 1 < H && kim[(y + 1) * W + x] === a) c.koy(x, y + 1, renk[2]); }
    }
    // tepe altinda koyu gölge bandi (govdeye dusen)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c.dolu(x, y) && !c.dolu(x, y + 2)) c.koy(x, y, renk[1]);
    if (tur === 'mese') [[15, 17], [29, 15], [24, 25], [12, 26], [33, 24]].forEach(([x, y], i) => {   // elma
      if (i % 2 && tohum % 2) return; c.koy(x, y, '#d8483a'); c.koy(x + 1, y, '#e86a4f'); c.koy(x, y + 1, '#a8332c'); c.koy(x + 1, y + 1, '#c03d33');
    });
    c.kontur(renk[0]);
    // sallanma: tepenin ust yarisi kayar
    for (let y = 0; y < H; y++) {
      const k = y < 18 ? kay : 0;
      for (let x = 0; x < W; x++) { const p = c.al(x, y); if (p) t.koy(ox + x + k, y, p); }
    }
  });
}

export function cam(tohum = 1) {
  const W = 30, H = 52, renk = ['#173a2e', '#22513a', '#2f6a45', '#418653', '#5aa365'];
  return yan(3, W, H, (t, ox, kare) => {
    const kay = [0, -1, 1][kare];
    for (let y = 44; y < 51; y++) for (let x = 3; x < 27; x++) { const dx = (x + 0.5 - 15) / 11, dy = (y + 0.5 - 47.5) / 3.2; if (dx * dx + dy * dy <= 1) t.koy(ox + x, y, [20, 36, 22, 80]); }
    const g = new Tuval(W, H); for (let y = 36; y < 48; y++) for (let x = 13; x < 17; x++) g.koy(x, y, x === 13 ? GOVDE[3] : GOVDE[2]); g.kontur(GOVDE[0]); t.bas(g, ox, 0);
    const c = new Tuval(W, H);
    const kat = [[4, 14, 7], [12, 20, 10], [20, 27, 13], [28, 34, 14]];   // [ust, alt, yari genislik]
    kat.forEach(([ust, alt, yg]) => {
      for (let y = ust; y <= alt; y++) {
        const g2 = Math.round(((y - ust) / (alt - ust)) * yg) + 1;
        for (let x = 15 - g2; x <= 15 + g2 - 1; x++) {
          const isik = 0.6 - (x - 15) / yg * 0.4 - (y - ust) / (alt - ust) * 0.5 + (hash(x, y, tohum) < 0.15 ? 0.15 : 0);
          c.koy(x, y, isik > 0.75 ? renk[4] : isik > 0.45 ? renk[3] : isik > 0.15 ? renk[2] : renk[1]);
        }
      }
    });
    c.kontur(renk[0]);
    for (let y = 0; y < H; y++) { const k = y < 16 ? kay : 0; for (let x = 0; x < W; x++) { const p = c.al(x, y); if (p) t.koy(ox + x + k, y, p); } }
  });
}

// ---------------------------------------------------------------------------
// KULUBE: kiremit cati, siva duvar, kiris, isikli pencere, kapi, baca, cicek kutusu
// ---------------------------------------------------------------------------
// Olcu karaktere gore: kapi 22 px (karakter 20 px), pencereler omuz hizasinda.
export const KULUBE = { W: 88, H: 92, kapiX: 44, baca: [61, 6], pencere: [[24, 58], [64, 58]] };
export function kulube() {
  const { W, H } = KULUBE, t = new Tuval(W, H);
  for (let y = 82; y < 91; y++) for (let x = 4; x < W - 4; x++) { const dx = (x + 0.5 - W / 2) / (W / 2 - 4), dy = (y + 0.5 - 86.5) / 4; if (dx * dx + dy * dy <= 1) t.koy(x, y, [20, 36, 22, 80]); }
  const b = new Tuval(W, H);
  const SIVA = ['#cdb894', '#e3d3b0', '#f1e6cb'], KIRIS = ['#4a2f20', '#6b4530', '#8a5d3d', '#a8784f'], TAS = ['#5f5c68', '#807d8b', '#a5a2b0', '#c6c3cf'];
  const X0 = 12, X1 = 76, Y0 = 44, Y1 = 84;                                   // duvar
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    let c = x > X1 - 6 ? SIVA[0] : hash(x, y, 4) < 0.07 ? SIVA[0] : hash(x, y, 5) < 0.04 ? SIVA[2] : SIVA[1];
    if (y >= Y1 - 6) { const tasX = (x + ((y - (Y1 - 6)) >> 1) % 2 * 3) % 6, tasY = (y - (Y1 - 6)) % 3; c = tasX === 0 || tasY === 2 ? TAS[0] : y === Y1 - 6 ? TAS[3] : tasX === 1 ? TAS[2] : TAS[1]; }
    b.koy(x, y, c);
  }
  for (let x = X0; x < X1; x++) { b.koy(x, Y0, KIRIS[1]); b.koy(x, Y0 + 1, KIRIS[2]); b.koy(x, Y1 - 7, KIRIS[1]); }
  [X0, 32, 56, X1 - 1].forEach((x) => { for (let y = Y0; y < Y1 - 6; y++) { b.koy(x, y, x === X1 - 1 ? KIRIS[0] : KIRIS[1]); if (x !== X1 - 1) b.koy(x + 1, y, KIRIS[2]); } });
  // kapi: 12 en, 22 boy, ust kemer
  const KX = KULUBE.kapiX - 6, KY = Y1 - 22;
  for (let y = KY; y < Y1; y++) for (let x = KX; x < KX + 12; x++) {
    const ky = y - KY; if (ky < 2 && (x === KX || x === KX + 11)) continue; if (ky === 0 && (x === KX + 1 || x === KX + 10)) continue;
    const kenar = x === KX || x === KX + 11 || ky === 0 || (ky === 1 && (x === KX + 1 || x === KX + 10));
    b.koy(x, y, kenar ? KIRIS[0] : (x - KX) % 4 === 0 ? KIRIS[1] : x - KX < 3 ? KIRIS[3] : KIRIS[2]);
  }
  for (let y = KY + 2; y < KY + 9; y++) for (let x = KX + 4; x < KX + 8; x++) b.koy(x, y, y === KY + 2 || x === KX + 4 ? '#5a3a27' : '#f6d06a'); // kapi penceresi
  b.koy(KX + 9, KY + 13, '#f2cf62'); b.koy(KX + 9, KY + 14, '#a8812c');      // tokmak
  for (let x = KX - 2; x < KX + 14; x++) { b.koy(x, Y1, TAS[1]); b.koy(x, Y1 + 1, TAS[0]); }   // esik tasi
  // pencereler (sicak isik, cicek kutulu)
  KULUBE.pencere.forEach(([cx, cy]) => {
    for (let y = cy - 7; y < cy + 6; y++) for (let x = cx - 7; x < cx + 7; x++) {
      const kenar = x === cx - 7 || x === cx + 6 || y === cy - 7 || y === cy + 5, hac = x === cx || x === cx - 1 || y === cy - 1;
      b.koy(x, y, kenar ? KIRIS[0] : hac ? KIRIS[1] : y < cy - 3 ? '#fff4c8' : '#f6d06a');
    }
    for (let x = cx - 8; x < cx + 8; x++) { b.koy(x, cy + 6, KIRIS[2]); b.koy(x, cy + 7, KIRIS[1]); b.koy(x, cy + 8, KIRIS[0]); }
    [[-6, '#8f6fc9'], [-3, '#e9a93f'], [0, '#b9a0ec'], [3, '#e9a93f'], [5, '#8f6fc9']].forEach(([dx, c]) => {
      b.koy(cx + dx, cy + 5, '#4f8c3f'); b.koy(cx + dx, cy + 4, c); b.koy(cx + dx - 1, cy + 4, c); b.koy(cx + dx, cy + 3, c);
    });
  });
  // cati (kiremit sirasi, sol-ust isik)
  const CATI = ['#5c2420', '#7e332b', '#a2483a', '#c3634a', '#dd8762'];
  for (let y = 10; y < 46; y++) {
    const yg = Math.round(12 + (y - 10) * 0.92), x0 = W / 2 - yg - 4, x1 = W / 2 + yg + 4;
    for (let x = Math.max(2, x0); x < Math.min(W - 2, x1); x++) {
      const sira = Math.floor((y - 10) / 4), ofs = sira % 2 ? 3 : 0, alt = (y - 10) % 4 === 3, dikis = (x + ofs) % 6 === 0;
      let c = alt ? CATI[1] : dikis ? CATI[2] : x < W / 2 ? CATI[3] : CATI[2];
      if (!alt && (y - 10) % 4 === 0 && !dikis && x < W / 2 + 6) c = CATI[4];
      b.koy(x, y, c);
    }
  }
  for (let x = 8; x < W - 8; x++) b.koy(x, 46, CATI[0]);                      // sacak golgesi
  for (let y = 10; y < 13; y++) for (let x = W / 2 - 13; x < W / 2 + 13; x++) b.koy(x, y, y === 10 ? CATI[4] : CATI[3]); // mahya
  const [bx, by] = KULUBE.baca;                                                // baca
  for (let y = by; y < by + 16; y++) for (let x = bx - 4; x < bx + 4; x++) b.koy(x, y, y < by + 2 ? TAS[0] : ((x + (y >> 1)) % 3 ? TAS[1] : TAS[2]));
  b.kontur(INK);
  // fener (kapinin solu)
  b.koy(KX - 4, KY + 4, KIRIS[0]); b.koy(KX - 4, KY + 5, '#2a1f24'); b.kutu(KX - 5, KY + 6, 3, 4, '#f6d06a'); b.koy(KX - 4, KY + 7, '#fff4c8');
  t.bas(b, 0, 0);
  return t;
}
export function cali(meyve = true) {
  const W = 20, H = 16, t = new Tuval(W, H), c = ['#22472c', '#335f35', '#477d3d', '#5f9c48', '#80bd5c'];
  t.elips(10, 14, 8, 1.6, [20, 36, 22, 80]);
  const b = new Tuval(W, H);
  [[10, 8, 8, 6], [5, 9, 5, 4], [15, 9, 5, 4], [10, 5, 5, 4]].forEach(([cx, cy, rx, ry]) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy > 1) continue;
      const v = 0.6 - dx * 0.3 - dy * 0.5 + (hash(x, y, 8) < 0.15 ? 0.15 : 0);
      b.koy(x, y, v > 0.85 ? c[4] : v > 0.55 ? c[3] : v > 0.25 ? c[2] : c[1]);
    }
  });
  if (meyve) [[6, 8], [12, 6], [14, 10], [9, 11]].forEach(([x, y]) => { b.koy(x, y, '#5b3f9a'); b.koy(x + 1, y, '#7d5fc2'); b.koy(x, y + 1, '#3f2a6e'); });
  b.kontur(c[0]);
  t.bas(b, 0, 0);
  return t;
}
// bulut golgesi: noktali yumusak leke (zeminin uzerinde yavasca kayar)
export function bulutGolgesi() {
  const W = 140, H = 64, t = new Tuval(W, H);
  const lekeler = [[50, 34, 38, 20], [86, 30, 34, 18], [70, 22, 30, 14], [104, 38, 26, 14]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let ic = 0; lekeler.forEach(([cx, cy, rx, ry]) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; ic = Math.max(ic, 1 - (dx * dx + dy * dy)); });
    if (ic <= 0) continue;
    const a = ic > 0.35 ? 1 : ic > 0.15 ? ((x + y) % 2 ? 1 : 0) : ((x + 2 * y) % 4 === 0 ? 1 : 0);
    if (a) t.koy(x, y, [18, 40, 34, 46]);
  }
  return t;
}

// ---------------------------------------------------------------------------
// SUSLER (3 kare ruzgar): ot, cigdem, safran, papatya, saz, nilufer, tas, mantar, cit
// ---------------------------------------------------------------------------
export function ot() {
  return yan(3, 9, 8, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    const yap = [[1, 7, -1], [3, 7, 0], [4, 6, 0], [5, 7, 1], [7, 7, 1]];
    yap.forEach(([x, y0, yon], i) => {
      const boy = [4, 6, 7, 5, 4][i];
      for (let j = 0; j < boy; j++) {
        const x2 = x + Math.round((yon + egim) * j / boy * 1.5);
        t.koy(ox + x2, y0 - j, j > boy - 2 ? '#c4ec8e' : j > boy - 4 ? '#84c460' : j === 0 ? '#2c5a30' : '#3f7a3c');
      }
    });
  });
}
function cicek(yaprak, orta) {
  return yan(3, 7, 10, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    for (let j = 0; j < 6; j++) t.koy(ox + 3 + (j > 3 ? egim : 0), 9 - j, j < 2 ? '#3f7a3c' : '#5a9a48');
    t.koy(ox + 2, 7, '#5a9a48'); t.koy(ox + 1, 6, '#74b65a');                       // yaprak
    const cx = 3 + egim, cy = 2;
    [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]].forEach(([a, b]) => t.koy(ox + cx + a, cy + b, yaprak[(a + b + 3) % yaprak.length]));
    t.koy(ox + cx, cy, orta);
  });
}
export const cigdem = () => cicek(['#5d4a86', '#8f6fc9', '#b9a0ec'], '#e9a93f');
export const safran = () => cicek(['#c9741f', '#e9a93f', '#f6cf6a'], '#d0524a');
export const papatya = () => cicek(['#e8e4d8', '#ffffff', '#f4f0e4'], '#f6c84a');
export function saz() {
  return yan(3, 9, 16, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    [[2, 13, 0], [4, 15, 1], [6, 11, 0]].forEach(([x, boy, kamis]) => {
      for (let j = 0; j < boy; j++) t.koy(ox + x + (j > boy - 5 ? egim : 0), 15 - j, j > boy - 3 ? '#8fbf5a' : '#4f8c3f');
      if (kamis) for (let j = 0; j < 3; j++) { t.koy(ox + x + egim, 15 - boy + 2 + j, '#7a4a2c'); t.koy(ox + x + egim + 1, 15 - boy + 2 + j, '#5a3420'); }
    });
  });
}
export function nilufer() {
  const t = new Tuval(14, 8);
  t.elips(7, 4.5, 6.5, 3.2, '#3f8a46'); t.elips(6.5, 4, 5, 2.4, '#5aa858');
  for (let i = 0; i < 4; i++) t.sil(7 + i, 4);                                       // yarik
  t.koy(4, 3, '#f3b6cc'); t.koy(5, 3, '#fbd9e5'); t.koy(4, 2, '#f3b6cc'); t.koy(5, 2, '#e88fb0'); t.koy(6, 3, '#f3b6cc');
  t.kontur('#24502c');
  return t;
}
export function tas(buyuk = false) {
  const W = buyuk ? 14 : 8, H = buyuk ? 10 : 6, t = new Tuval(W, H);
  t.elips(W / 2, H / 2 + 0.5, W / 2 - 1, H / 2 - 1, '#8f8d9c'); t.elips(W / 2 - 1, H / 2 - 0.5, W / 2 - 3, H / 2 - 2, '#b5b3c1');
  t.koy(W / 2 - 2, 2, '#d8d6e0');
  t.kontur('#4d4b58');
  return t;
}
export function mantar() {
  const t = new Tuval(8, 8);
  t.kutu(3, 4, 2, 3, '#efe2c4'); t.elips(4, 3, 3.5, 2.2, '#d0524a'); t.koy(2, 2, '#fff6e8'); t.koy(5, 1, '#fff6e8'); t.koy(4, 3, '#fff6e8');
  t.kontur('#3a1f22');
  return t;
}
export function cit() {
  const t = new Tuval(16, 16), f = new Tuval(16, 16);
  const A = ['#5a3a27', '#8a5d3d', '#a8784f'];
  for (let x = 0; x < 16; x++) { t.koy(x, 14, [22, 32, 24, 80]); if ((x + 15) % 2 === 0) t.koy(x, 15, [22, 32, 24, 60]); }  // temas golgesi
  [[1], [13]].forEach(([x]) => { for (let y = 2; y < 13; y++) { f.koy(x, y, A[2]); f.koy(x + 1, y, A[1]); } });
  [4, 8].forEach((y) => { for (let x = 0; x < 16; x++) { f.koy(x, y, A[2]); f.koy(x, y + 1, A[1]); } });
  f.kontur('#2e1d14');
  t.bas(f, 0, 0);
  return t;
}

// ---------------------------------------------------------------------------
// ORTAM: kelebek (2 kare, 3 renk), yaprak & tac yaprak (4 kare donus), isilti, duman
// ---------------------------------------------------------------------------
export function kelebek(renk) {
  const R = { a: renk[0], A: renk[1], k: INK };
  return yan(2, 7, 5, (t, ox, k) => t.izgara(k === 0
    ? ['aa...aa', 'aAakaAa', '.aakaa.', '..a.a..', '.......']
    : ['...k...', '..aka..', '..aka..', '...k...', '.......'], R, ox, 0));
}
export function yaprak(renk) {
  return yan(4, 5, 5, (t, ox, k) => t.izgara([
    ['.ll..', 'lLll.', '.lLl.', '..l..', '.....'],
    ['.....', '.lll.', 'lLLl.', '.ll..', '.....'],
    ['..l..', '.lLl.', '.lLll', '..ll.', '.....'],
    ['.....', '..ll.', '.lLLl', '.lll.', '.....'],
  ][k], { l: renk[0], L: renk[1] }, ox, 0));
}
export function isilti() {
  return yan(4, 5, 5, (t, ox, k) => t.izgara([
    ['.....', '.....', '..w..', '.....', '.....'],
    ['.....', '..w..', '.wWw.', '..w..', '.....'],
    ['..w..', '..W..', 'wWWWw', '..W..', '..w..'],
    ['.....', '..w..', '.w.w.', '..w..', '.....'],
  ][k], { w: '#bfe8f6', W: '#ffffff' }, ox, 0));
}
// su yuzeyi dalgacigi: kisa cizgi dogar, ortada tepe olur, ikiye ayrilip soner (5 kare)
export function dalgacik([a, b]) {
  const c = [...hex(a).slice(0, 3), 130];
  return yan(5, 10, 2, (t, ox, k) => t.izgara([
    ['..........', '....aa....'],
    ['..........', '...abba...'],
    ['....bb....', '..aa..aa..'],
    ['..........', '.aa....aa.'],
    ['..........', 'c........c'],
  ][k], { a, b, c }, ox, 0));
}
export function atesBocegi() {
  return yan(2, 5, 5, (t, ox, k) => t.izgara(k === 0
    ? ['.....', '..a..', '.aWa.', '..a..', '.....']
    : ['..a..', '.aAa.', 'aAWAa', '.aAa.', '..a..'], { a: [232, 255, 138, 70], A: [232, 255, 138, 150], W: '#fbffd2' }, ox, 0));
}
// pencere parlamasi: noktali (dither) yumusak hale, aksamin 'lighter' katmani icin
export function pencereIsigi() {
  const W = 28, H = 20, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x + 0.5 - W / 2) / (W / 2), dy = (y + 0.5 - H / 2) / (H / 2), r = Math.sqrt(dx * dx + dy * dy);
    const a = r < 0.45 ? 110 : r < 0.75 ? ((x + y) % 2 ? 70 : 30) : r < 1 ? ((x + y) % 4 === 0 ? 40 : 0) : 0;
    if (a) t.koy(x, y, [255, 196, 104, a]);
  }
  return t;
}
export function duman() {
  return yan(3, 9, 9, (t, ox, k) => {
    const r = [2.2, 3.2, 4.2][k];
    t.elips(ox + 4.5, 4.5, r, r, [226, 222, 230, 200]); t.elips(ox + 3.8, 3.8, r * 0.55, r * 0.55, [246, 244, 250, 210]);
  });
}

// ---------------------------------------------------------------------------
// KARAKTER (32x32 hucre, figur 16 en x 20 boy, kafa 14). Asagi bakis; sol yari cizilip
// aynalanir. Kareler: 0 duruyor (bacak ACIK), 1 adim (bacak kapali, govde 1 px asagi),
// 2 duruyor, 3 adim. Duran karakter yalniz kare 0'i kullanir (kipirdamaz).
// ---------------------------------------------------------------------------
const KAFA = [
  '....kkkk', '..kkHHhh', '.kHHhhhh', '.kHhhhhh', '.khhhhhh', '.khhhhhh',
  '.khhsshh', '.khsssss', '.kssesss', '.kssesss', '.kcsssss', '..ksssss',
];
const GOVDE_SOL = ['...ktttt', '..kTtttt', '.kTTtttt', '.kTttttt', '.ksktttt', '..kppppp'];
const BACAK_ACIK = ['...kppk.', '...kbbk.'];
const BACAK_KAPALI = ['....kppk', '....kbbk'];
const ayna = (s) => s + [...s].reverse().join('');
function figur(bacak) {
  const satir = [...KAFA, ...GOVDE_SOL, ...bacak].map(ayna);
  satir[10] = satir[10].slice(0, 7) + 'SS' + satir[10].slice(9);   // kucuk agiz
  return satir;
}
export function karakter(renk) {
  const R = { k: INK, e: INK, ...renk };
  return yan(4, 32, 32, (t, ox, k) => {
    const adim = k % 2 === 1;
    const g = figur(adim ? BACAK_KAPALI : BACAK_ACIK);
    // golge
    for (let y = 28; y < 32; y++) for (let x = 8; x < 24; x++) {             // yumusak golge: ic dolu, kenar dama
      const dx = (x + 0.5 - 16) / 6.5, dy = (y + 0.5 - 30.5) / 1.9, r = dx * dx + dy * dy;
      if (r <= 0.5 || (r <= 1 && (x + y) % 2 === 0)) t.koy(ox + x, y, [22, 32, 24, 90]);
    }
    if (adim) {   // gövde 1 px asagi, bacaklar ayni yerde (kisalir)
      t.izgara(g.slice(0, 18), R, ox + 8, 12 + 1);
      t.izgara(g.slice(18), R, ox + 8, 12 + 18);
    } else t.izgara(g, R, ox + 8, 12);
  });
}
export const KOYLU = { H: '#9a6a3e', h: '#6b4530', s: '#f2cba5', S: '#d39a78', c: '#ee9f9a', t: '#d8664c', T: '#b04a3a', p: '#5a4a3c', b: '#3e2c24' };
export const GEZGIN = { H: '#f2d27a', h: '#d6a84a', s: '#e8b68e', S: '#c88e68', c: '#ec8f88', t: '#5b8fd6', T: '#4572b8', p: '#6b543f', b: '#3e2c24' };
