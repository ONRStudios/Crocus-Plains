// Dunya taslagi - cizim yardimcilari (onaylanan taslak kaynagi; sadece arac tarafi)
import fs from 'node:fs';
import { encodePNG } from '../png.js';
export const hex = (h) => {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), s.length > 6 ? parseInt(s.slice(6, 8), 16) : 255];
};

export class Tuval {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h * 4); }
  ic(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  al(x, y) { if (!this.ic(x, y)) return null; const i = (y * this.w + x) * 4; return this.d[i + 3] ? [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]] : null; }
  dolu(x, y) { return this.ic(x, y) && this.d[(y * this.w + x) * 4 + 3] > 0; }
  koy(x, y, renk) {
    x |= 0; y |= 0; if (!this.ic(x, y) || !renk) return;
    const c = typeof renk === 'string' ? hex(renk) : renk; const i = (y * this.w + x) * 4;
    if (c[3] === 255 || this.d[i + 3] === 0) { this.d.set(c, i); if (c[3] !== 255 && this.d[i + 3] === 0) this.d[i + 3] = c[3]; return; }
    const a = c[3] / 255; for (let k = 0; k < 3; k++) this.d[i + k] = Math.round(this.d[i + k] * (1 - a) + c[k] * a);
  }
  sil(x, y) { if (this.ic(x, y)) this.d.fill(0, (y * this.w + x) * 4, (y * this.w + x) * 4 + 4); }
  kutu(x, y, w, h, renk) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.koy(x + i, y + j, renk); }
  elips(cx, cy, rx, ry, renk) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) this.koy(x, y, renk);
    }
  }
  bas(src, dx, dy, { kaynak = [0, 0, src.w, src.h], aynala = false } = {}) {
    const [sx, sy, sw, sh] = kaynak;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const c = src.al(sx + (aynala ? sw - 1 - x : x), sy + y); if (c) this.koy(dx + x, dy + y, c);
    }
  }
  // Izgara: harf -> renk haritasi; '.' bos
  izgara(satirlar, harita, ox = 0, oy = 0) {
    satirlar.forEach((s, y) => [...s].forEach((h, x) => { if (h !== '.' && h !== ' ') { if (!harita[h]) throw new Error(`renk yok: ${h}`); this.koy(ox + x, oy + y, harita[h]); } }));
  }
  // dis cizgi: dolu piksellerin bos 4-komsularina renk
  kontur(renk, { capraz = false } = {}) {
    const ek = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.dolu(x, y)) continue;
      const k = [[1, 0], [-1, 0], [0, 1], [0, -1], ...(capraz ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [])];
      if (k.some(([a, b]) => this.dolu(x + a, y + b))) ek.push([x, y]);
    }
    ek.forEach(([x, y]) => this.koy(x, y, renk));
  }
}

// deterministik kucuk hash -> [0,1)
export const hash = (x, y, t = 0) => {
  let h = (x * 374761393 + y * 668265263 + t * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
};
// periyodik deger gurultusu (P'de tekrar eder) - karo kenarlari dikissiz
export const gurultu = (x, y, P = 16, kafes = 4, t = 0) => {
  const n = P / kafes, gx = x / kafes, gy = y / kafes;
  const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const k = (i, j) => hash(((i % n) + n) % n, ((j % n) + n) % n, t);
  const s = (v) => v * v * (3 - 2 * v), u = s(fx), v = s(fy);
  return (k(x0, y0) * (1 - u) + k(x0 + 1, y0) * u) * (1 - v) + (k(x0, y0 + 1) * (1 - u) + k(x0 + 1, y0 + 1) * u) * v;
};

// Tuvali PNG dosyasi olarak yazar (RGBA8)
export const pngYaz = (tuval, dosya) => fs.writeFileSync(dosya, encodePNG(tuval.w, tuval.h, tuval.d));
