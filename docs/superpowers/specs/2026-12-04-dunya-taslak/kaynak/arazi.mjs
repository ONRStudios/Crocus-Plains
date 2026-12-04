// Dunya taslagi - arazi dokulari ve kose tabanli gecis takimlari (16 karo / cift)
import { Tuval, hash, gurultu } from './firca.mjs';

export const PAL = {
  g0: '#33693a', g1: '#468541', g2: '#5c9f4b', g2b: '#63a650', g3: '#74b65a', g4: '#8fca6a', g5: '#b2de84',
  d0: '#7f5a37', d1: '#a27a4d', d2: '#c39a66', d3: '#d3ad79', d4: '#e4c796',
  s0: '#b8975f', s1: '#d0b37d', s2: '#e6cf9b', s3: '#f0dfb4', s4: '#f8edcb',
  w0: '#2a6894', w1: '#3580b2', w2: '#4596c4', w3: '#66b2dc', w4: '#9ad5ef', w5: '#dcf4fb',
  t0: '#4d4b58', t1: '#6c6a79', t2: '#8f8d9c', t3: '#b5b3c1',
};
const K = 16;

function doku(ciz) { const t = new Tuval(K, K); ciz(t); return t; }
const wrap = (v) => ((v % K) + K) % K;

// --- Cim: 4 cesit. Tutam = koyu taban + acik uc; desenler periyodik (dikissiz) ---
export function cim(cesit) {
  return doku((t) => {
    // Sakin zemin: tek ton + cok hafif acik lekeler. Canlilik ayri susten (ot, cicek) gelir.
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) t.koy(x, y, hash(x, y, 13 + cesit) < 0.04 ? PAL.g2b : PAL.g2);
    const tutam = [2, 3, 2, 3][cesit];
    for (let i = 0; i < tutam; i++) {
      const x = Math.floor(hash(i, 3, 50 + cesit) * K), y = Math.floor(hash(i, 7, 60 + cesit) * K);
      const p = (dx, dy, c) => t.koy(wrap(x + dx), wrap(y + dy), c);
      p(0, 0, PAL.g1); p(1, 0, PAL.g1); p(0, -1, PAL.g3); p(1, -1, PAL.g1); p(1, -2, PAL.g3);
    }
    if (cesit === 2) for (let i = 0; i < 1; i++) {             // minik beyaz cicek noktasi
      const x = Math.floor(hash(i, 9, 90) * K), y = Math.floor(hash(i, 4, 91) * K);
      t.koy(x, y, i % 2 ? '#fff6d8' : '#f6d75a'); t.koy(wrap(x + 1), y, PAL.g3);
    }
    if (cesit === 3) for (let i = 0; i < 2; i++) {             // yonca kumesi
      const x = Math.floor(hash(i, 2, 95) * K), y = Math.floor(hash(i, 8, 96) * K);
      [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1]].forEach(([a, b]) => t.koy(wrap(x + a), wrap(y + b), PAL.g4));
      t.koy(x, wrap(y + 2), PAL.g1);
    }
  });
}

export const yolDoku = doku((t) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
    const r = hash(x, y, 22);
    t.koy(x, y, r < 0.035 ? PAL.d1 : r > 0.97 ? PAL.d3 : PAL.d2);
  }
});

export const kumDoku = doku((t) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
    const r = hash(x, y, 32);                    // sakin: tek ton + seyrek kum tanesi (karo izi vermesin)
    t.koy(x, y, r < 0.045 ? PAL.s1 : r > 0.955 ? PAL.s3 : r > 0.94 ? PAL.s4 : PAL.s2);
  }
});

// Su: 3 kare. Kirisimler yana kayar, koyu derin lekeler sabit.
export const suDoku = [0, 1, 2].map((kare) => doku((t) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) t.koy(x, y, PAL.w2);
  void kare;   // isilti ayri sus olarak gelir (sahnede rastgele yerde parlar)
}));

// --- Kose tabanli gecis: kose bitleri SolUst=1 SagUst=2 SolAlt=4 SagAlt=8 ---
// Cesit gurultusu sin(pi*u)*sin(pi*v) zarfiyla carpilir: kare KENARINDA sifir (cesitler
// yan yana dikissiz), ortada farkli dalga (desen tekrarlamaz).
export const CESIT = 3;
const PAD = 4;
function hamMaske(bit, x, y, tohum, cesit, kaba = 4, guc = 1, zguc = 1) {
  const c = [bit & 1, bit & 2 ? 1 : 0, bit & 4 ? 1 : 0, bit & 8 ? 1 : 0];
  const u = Math.min(1, Math.max(0, (x + 0.5) / K)), v = Math.min(1, Math.max(0, (y + 0.5) / K));
  const val = (c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[2] * (1 - u) + c[3] * u) * v;
  const zarf = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  const n = (gurultu(wrap(x), wrap(y), K, kaba, tohum) - 0.5) * 0.55 * guc            // her karoda ayni
    + (gurultu(wrap(x), wrap(y), K, kaba, tohum + 100 + cesit * 7) - 0.5) * zarf * 0.9 * zguc; // cesite ozel
  return val + n > 0.5;
}
// Maske (dolguli): tek basina kalan pikselleri temizle, ici kapat
function maskeIzgara(bit, tohum, cesit, kaba, guc, zguc, ada = 5) {
  const N = K + PAD * 2, m = [];
  for (let y = 0; y < N; y++) { m.push([]); for (let x = 0; x < N; x++) m[y].push(hamMaske(bit, x - PAD, y - PAD, tohum, cesit, kaba, guc, zguc)); }
  for (let tur = 0; tur < 2; tur++) {
    const k = m.map((r) => r.slice());
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const b = [k[y - 1][x], k[y + 1][x], k[y][x - 1], k[y][x + 1]].filter(Boolean).length;
      if (k[y][x] && b <= 1) m[y][x] = false; else if (!k[y][x] && b >= 3) m[y][x] = true;
    }
  }
  // 5 pikselden kucuk adaciklari (B ya da A) yut: kenarda baslibos leke kalmasin
  const gor = m.map((r) => r.map(() => false));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (gor[y][x]) continue;
    const deger = m[y][x], parca = [[x, y]], yigin = [[x, y]]; gor[y][x] = true;
    while (yigin.length) {
      const [a, b] = yigin.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = a + dx, Y = b + dy;
        if (X < 0 || Y < 0 || X >= N || Y >= N || gor[Y][X] || m[Y][X] !== deger) continue;
        gor[Y][X] = true; yigin.push([X, Y]); parca.push([X, Y]);
      }
    }
    const kenaraDegiyor = parca.some(([a, b]) => a === 0 || b === 0 || a === N - 1 || b === N - 1);
    if (parca.length < ada && !kenaraDegiyor) parca.forEach(([a, b]) => { m[b][a] = !deger; });
  }
  return (x, y) => { const X = Math.max(0, Math.min(N - 1, x + PAD)), Y = Math.max(0, Math.min(N - 1, y + PAD)); return m[Y][X]; };
}
function mesafe(m, x, y, ic) {  // ic=true: B icindeki pikselin A'ya uzakligi; false: tersi
  for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || Math.abs(dx) + Math.abs(dy) > r + 1) continue;
    if (m(x + dx, y + dy) !== ic) return r;
  }
  return 9;
}

/**
 * Bir ust katman takimi: satir = cesit (CESIT), sutun = kose biti (16) -> 256 x 16*CESIT.
 * boya(x, y, ic, uzaklik, dokuRengi) -> renk|null.
 */
export function takim({ dokuB, tohum, boya, kaba = 4, guc = 1, zguc = 1, ada = 5 }) {
  const t = new Tuval(K * 16, K * CESIT);
  for (let cesit = 0; cesit < CESIT; cesit++) for (let bit = 1; bit < 16; bit++) {
    const m = maskeIzgara(bit, tohum, cesit, kaba, guc, zguc, ada);
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
      const ic = bit === 15 || m(x, y);                      // tam karo: kesin dolu
      const c = boya(x, y, ic, bit === 15 ? 9 : mesafe(m, x, y, ic), dokuB.al(x, y));
      if (c) t.koy(bit * K + x, cesit * K + y, c);
    }
  }
  return t;
}

export const yolTakimi = takim({
  dokuB: yolDoku, tohum: 71,
  boya: (x, y, ic, uz, c) => {
    if (!ic) return null;
    if (uz === 1) return hash(x, y, 72) < 0.45 ? PAL.g3 : PAL.d0;     // cim ucu yola tasar / koyu kenar
    if (uz === 2) return hash(x, y, 73) < 0.5 ? PAL.d1 : c;
    return c;
  },
});
export const kumTakimi = takim({
  dokuB: kumDoku, tohum: 81,
  boya: (x, y, ic, uz, c) => {
    if (!ic) return null;
    if (uz === 1) return hash(x, y, 82) < 0.4 ? PAL.g3 : PAL.s1;
    if (uz === 2) return hash(x, y, 83) < 0.35 ? PAL.s1 : c;
    return c;
  },
});
export const suTakimi = [0, 1, 2].map((kare) => takim({
  dokuB: suDoku[kare], tohum: 91,
  boya: (x, y, ic, uz, c) => {
    const r = hash(x, y, 92 + kare), d = (x + y) % 2;
    if (ic) {
      if (kare === 0) {                                                       // cekilmis: sakin kopuk cizgisi
        if (uz === 1) return r < 0.88 ? PAL.w5 : PAL.w4;
        if (uz === 2) return r < 0.22 ? PAL.w5 : PAL.w4;
        if (uz === 3) return PAL.w3;
        if (uz === 4) return d ? PAL.w3 : c;
        return c;
      }
      if (kare === 1) {                                                       // yukseliyor: kopuk kalinlasir
        if (uz === 1) return PAL.w5;
        if (uz === 2) return r < 0.5 ? PAL.w5 : PAL.w4;
        if (uz === 3) return r < 0.35 ? PAL.w4 : PAL.w3;
        if (uz === 4) return PAL.w3;
        return c;
      }
      if (uz === 1) return r < 0.7 ? PAL.w4 : PAL.w5;                         // tepe: su kumu orttu
      if (uz === 2) return r < 0.3 ? PAL.w5 : PAL.w4;
      if (uz === 3) return d ? PAL.w4 : PAL.w3;
      if (uz === 4) return d ? PAL.w3 : c;
      return c;
    }
    if (kare === 0) {                                                         // geride islak kum izi
      if (uz === 1) return PAL.s0;
      if (uz === 2) return hash(x, y, 98) < 0.5 ? PAL.s1 : null;
      return null;
    }
    if (kare === 1) {
      if (uz === 1) return r < 0.55 ? PAL.w4 : PAL.s0;                        // ince su filmi
      if (uz === 2) return PAL.s0;
      if (uz === 3) return hash(x, y, 98) < 0.4 ? PAL.s1 : null;
      return null;
    }
    if (uz === 1) return r < 0.85 ? PAL.w5 : PAL.w4;                          // kopuk kumda
    if (uz === 2) return r < 0.45 ? PAL.w4 : PAL.s0;
    if (uz === 3) return PAL.s0;
    if (uz === 4) return hash(x, y, 98) < 0.4 ? PAL.s1 : null;
    return null;
  },
  kaba: 8, guc: 0.6, zguc: 0.85, ada: 48,
}));
// Derin su: sig suyun ustune; kenar dama (dither) ile erir, ic koyu
export const derinDoku = doku((t) => { for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) t.koy(x, y, PAL.w1); });
export const derinTakimi = takim({
  dokuB: derinDoku, tohum: 61, kaba: 8, guc: 0.35, zguc: 1.7, ada: 48,
  boya: (x, y, ic, uz, c) => {
    if (!ic) return null;
    if (uz === 1) return (x + y) % 2 && y % 2 ? c : null;     // seyrek dama
    if (uz === 2) return (x + y) % 2 ? c : null;              // sik dama
    return c;
  },
});

// Acik cim bolgeleri: cimin acik tonlu kopyasi (4 cesit) + yumusak dama kenarli gecis takimi
const ACIK_RENK = { [PAL.g2]: '#69ab53', [PAL.g2b]: '#70b259', [PAL.g1]: '#529846', [PAL.g3]: PAL.g4, [PAL.g4]: '#a6d77a' };
const anahtar = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
export function acikCim(cesit) {
  const kaynak = cim(cesit), t = new Tuval(K, K);
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const c = kaynak.al(x, y); if (c) t.koy(x, y, ACIK_RENK[anahtar(c)] || c); }
  return t;
}
export const acikTakimi = takim({
  dokuB: acikCim(0), tohum: 51, kaba: 8, guc: 0.7, zguc: 1.0, ada: 30,
  boya: (x, y, ic, uz, c) => {
    if (!ic) return null;
    if (uz === 1) return x % 2 === 0 && y % 2 === 0 ? c : null;   // seyrek dama
    if (uz === 2) return (x + y) % 2 ? c : null;                  // sik dama
    return c;
  },
});
