// Dunya taslagi - sahne duzeni (kose haritasi) ve araziyi ciz
import { hash, gurultu } from './firca.mjs';
import { cim, acikCim, acikTakimi, yolTakimi, kumTakimi, suTakimi, derinTakimi, CESIT } from './arazi.mjs';

export const GEN = 32, YUK = 18, K = 16;   // karo

// Dere: kuzey kenarindan gole iner. Kose satiri -> su sutununun soldaki kosesi
export const DERE = [22, 22, 21, 21, 21, 21, 21, 21, 21, 22, 22, 22, 22];
// Yol: her kose sutunu icin ust satir (yol iki kose satiri genisliginde), hafif kivrilir
export const YOL_UST = (x) => (x <= 4 ? 8 : x <= 12 ? 7 : x <= 17 ? 8 : x <= 28 ? 7 : 6);
export const GOLET = { x: 24.5, y: 13.6, rx: 6, ry: 3.8 };              // kose biriminde
export const goletDeger = (x, y) => ((x - GOLET.x) / GOLET.rx) ** 2 + ((y - GOLET.y) / GOLET.ry) ** 2;

// Kose haritasi (GEN+1 x YUK+1): g cim, a acik cim, p yol, s kum, w sig su, d derin su
export const kose = Array.from({ length: YUK + 1 }, (_, y) => Array.from({ length: GEN + 1 }, (_, x) => {
  const g = goletDeger(x, y);
  if (g < 0.24) return 'd';
  if (g < 0.62) return 'w';
  const c = y < DERE.length ? DERE[y] : -9;
  if (x === c || x === c + 1) return 'w';                               // dere suyu gol kumunu keser
  if (g < 1.15) return 's';
  if (x === c - 1 || x === c + 2) return 's';
  if ([YOL_UST(x), YOL_UST(x - 1)].some((u) => y === u || y === u + 1)) return 'p';   // ana yol; kivrimda bir sira genis
  if ((x === 7 || x === 8) && y >= 5 && y <= 8) return 'p';             // kulube kolu
  if (gurultu(x, y, 64, 8, 17) > 0.58) return 'a';                     // acik cim lekeleri
  return 'g';
}));

const bit = (tx, ty, f) => (f(kose[ty][tx]) ? 1 : 0) | (f(kose[ty][tx + 1]) ? 2 : 0) | (f(kose[ty + 1][tx]) ? 4 : 0) | (f(kose[ty + 1][tx + 1]) ? 8 : 0);
export const cimCesit = (tx, ty) => { const r = hash(tx, ty, 5); return r < 0.45 ? 0 : r < 0.7 ? 1 : r < 0.85 ? 2 : 3; };
const cesitOf = (tx, ty) => Math.floor(hash(tx, ty, 77) * CESIT);

const CIM = [0, 1, 2, 3].map(cim), ACIK = [0, 1, 2, 3].map(acikCim);
export const SU_DIZI = [0, 0, 1, 2, 2, 1];          // kiyi dalgasi (Tiled: animasyonlu karo)
export function araziCiz(t, adim = 0) {
  for (let ty = 0; ty < YUK; ty++) for (let tx = 0; tx < GEN; tx++) {
    const cc = cimCesit(tx, ty), cs = cesitOf(tx, ty);
    t.bas(CIM[cc], tx * K, ty * K);
    const ab = bit(tx, ty, (c) => c === 'a');
    if (ab === 15) t.bas(ACIK[cc], tx * K, ty * K);
    else if (ab) t.bas(acikTakimi, tx * K, ty * K, { kaynak: [ab * K, cs * K, K, K] });
    const katman = [
      [yolTakimi, bit(tx, ty, (c) => c === 'p')],
      [kumTakimi, bit(tx, ty, (c) => c === 's' || c === 'w' || c === 'd')],
      [suTakimi[SU_DIZI[(adim + cs * 2) % SU_DIZI.length]], bit(tx, ty, (c) => c === 'w' || c === 'd')],
      [derinTakimi, bit(tx, ty, (c) => c === 'd')],
    ];
    for (const [takim, b] of katman) if (b) t.bas(takim, tx * K, ty * K, { kaynak: [b * K, (b === 15 ? 0 : cs) * K, K, K] });
  }
}
