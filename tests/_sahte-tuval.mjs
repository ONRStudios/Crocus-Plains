/**
 * Tarayicisiz canvas: pikseli gercekten hesaplar, pahali okumayi (SAYAC.kirli), cizim cagrisini (SAYAC.cagri),
 * yazi cizimini (SAYAC.yazi), cokgenle kirpmayi (SAYAC.kirp) ve kurulan tuvali (SAYAC.tuval) sayar.
 * Ice aktarilinca document, Image ve ImageData yerine gecer.
 * Kullananlar: yuz-hizi, kalabalik, isik-dither.
 */
/* --- Piksel hesaplayan sahte tuval ------------------------------------------
 * Yalniz gece isiginin ve karakter cizimin kullandigi islemler: en yakin komsu drawImage, fillRect, clearRect,
 * kaydirma, dikdortgen ya da cokgen kirpma (piksel ortasi icerideyse) ve alti bilesim kipi (lighter toplar, 1'de keser). Renkler onceden carpilmis (premultiplied) 0..1. */
export const SAYAC = { kirli: 0, cagri: 0, yazi: 0, kirp: 0, tuval: 0 };
const KIP = {
  'source-over': (sa, da) => [1, 1 - sa], 'destination-out': (sa) => [0, 1 - sa], 'source-in': (sa, da) => [da, 0],
  'source-atop': (sa, da) => [da, 1 - sa], 'destination-in': (sa) => [0, sa], lighter: () => [1, 1],
};
/** Nokta cokgenin icinde mi (kose listesi [x0, y0, x1, y1, ...]). */
export function icinde(x, y, p) {
  let ic = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) ic = !ic;
  }
  return ic;
}
const SINIRSIZ = new Set(['source-in', 'destination-in']);     // kaynagin disini da temizler (kirpma icinde)
export class Tuval {
  constructor() { this._w = 0; this._h = 0; this.px = new Float32Array(0); this.okundu = true; }
  get width() { return this._w; } set width(v) { this._w = v; this._yeni(); }
  get height() { return this._h; } set height(v) { this._h = v; this._yeni(); }
  _yeni() { this.px = new Float32Array(this._w * this._h * 4); this.okundu = true; if (this.g) this.g._sifirla(); }
  getContext() { return this.g ||= new Baglam(this); }
}
class Baglam {
  constructor(cv) { this.canvas = cv; this._sifirla(); }
  _sifirla() { Object.assign(this, { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000', imageSmoothingEnabled: true, ox: 0, oy: 0, kirp: null, cokgen: null, ters: false, yigin: [] }); }
  setTransform(a, b, c, d, e, f) { this.ox = e; this.oy = f; }
  translate(x, y) { this.ox += x; this.oy += y; }
  save() { this.yigin.push([this.globalAlpha, this.globalCompositeOperation, this.fillStyle, this.ox, this.oy, this.kirp, this.ters, this.cokgen]); }
  restore() { const y = this.yigin.pop(); if (y) [this.globalAlpha, this.globalCompositeOperation, this.fillStyle, this.ox, this.oy, this.kirp, this.ters, this.cokgen] = y; }
  beginPath() { this._yol = null; this._kose = null; } closePath() {}
  moveTo(x, y) { (this._kose ||= []).push(x + this.ox, y + this.oy); } lineTo(x, y) { this._kose.push(x + this.ox, y + this.oy); }
  rect(x, y, w, h) { this._yol = [x + this.ox, y + this.oy, x + this.ox + w, y + this.oy + h]; }
  clip() { if (this._kose) { SAYAC.kirp++; this.cokgen = [...(this.cokgen ?? []), this._kose]; return; } const [a, b, c, d] = this._yol, k = this.kirp ?? [-1e9, -1e9, 1e9, 1e9]; this.kirp = [Math.max(a, k[0]), Math.max(b, k[1]), Math.min(c, k[2]), Math.min(d, k[3])]; }
  /** renk(x, y) -> [r, g, b, a] (premultiplied) ya da kaynagin disindaysa null. */
  _bas(x0, y0, x1, y1, renk) {
    const cv = this.canvas, f = KIP[this.globalCompositeOperation]; if (!f) throw new Error(`kip yok: ${this.globalCompositeOperation}`);
    const k = this.kirp ?? [0, 0, cv.width, cv.height], genis = SINIRSIZ.has(this.globalCompositeOperation);
    const a = Math.max(0, k[0], genis ? 0 : x0), b = Math.max(0, k[1], genis ? 0 : y0), c = Math.min(cv.width, k[2], genis ? 1e9 : x1), d = Math.min(cv.height, k[3], genis ? 1e9 : y1);
    for (let y = b; y < d; y++) for (let x = a; x < c; x++) {
      if (this.cokgen && !this.cokgen.every((p) => icinde(x + 0.5, y + 0.5, p))) continue;
      const i = (y * cv.width + x) * 4, ic = x >= x0 && x < x1 && y >= y0 && y < y1, s = (ic && renk(x, y)) || [0, 0, 0, 0], al = this.globalAlpha;
      const [fs_, fd] = f(s[3] * al, cv.px[i + 3]);
      for (let n = 0; n < 4; n++) cv.px[i + n] = Math.min(1, s[n] * al * fs_ + cv.px[i + n] * fd);
    }
    cv.okundu = false;
  }
  clearRect(x, y, w, h) {
    const cv = this.canvas; x += this.ox; y += this.oy;
    for (let j = Math.max(0, y); j < Math.min(cv.height, y + h); j++) cv.px.fill(0, (j * cv.width + Math.max(0, x)) * 4, (j * cv.width + Math.min(cv.width, x + w)) * 4);
    cv.okundu = false;
  }
  fillRect(x, y, w, h) {
    const m = /rgba?\(([^)]+)\)/.exec(this.fillStyle), v = m ? m[1].split(',').map(Number) : [0, 0, 0], a = v[3] ?? 1, r = [v[0] / 255 * a, v[1] / 255 * a, v[2] / 255 * a, a];
    this._bas(x + this.ox, y + this.oy, x + this.ox + w, y + this.oy + h, () => r);
  }
  getImageData(x, y, w, h) {
    const d = new Uint8ClampedArray(w * h * 4), p = this.canvas.px;
    for (let i = 0; i < w * h; i++) { const o = ((y + Math.floor(i / w)) * this.canvas.width + x + i % w) * 4, a = p[o + 3]; d[i * 4 + 3] = a * 255; if (a) for (let n = 0; n < 3; n++) d[i * 4 + n] = p[o + n] / a * 255; }
    return { data: d, width: w, height: h };
  }
  putImageData(im, x, y) {
    const p = this.canvas.px;
    for (let i = 0; i < im.width * im.height; i++) { const o = ((y + Math.floor(i / im.width)) * this.canvas.width + x + i % im.width) * 4, a = im.data[i * 4 + 3] / 255; p[o + 3] = a; for (let n = 0; n < 3; n++) p[o + n] = im.data[i * 4 + n] / 255 * a; }
    this.canvas.okundu = false;
  }
  scale(x) { this.ters = x < 0; }
  measureText(yazi) { return { width: yazi.length * 6 }; }
  strokeText() {} fillText(yazi, x, y) { SAYAC.yazi++; (this.canvas.yazilar ||= []).push({ yazi, x: x + this.ox, y: y + this.oy, renk: this.fillStyle }); }
  createRadialGradient() { return { addColorStop() {}, toString: () => 'rgba(0,0,0,0)' }; }
  createLinearGradient() { return { addColorStop() {}, toString: () => 'rgba(0,0,0,0)' }; }
  drawImage(im, ...a) {
    SAYAC.cagri++;
    const [sx, sy, sw, sh, dx, dy, dw, dh] = a.length === 2 ? [0, 0, im.width, im.height, a[0], a[1], im.width, im.height] : a;
    if (im instanceof Tuval && !im.okundu) { SAYAC.kirli++; im.okundu = true; }
    const ters = this.ters, X = ters ? this.ox - dx - dw : dx + this.ox, Y = dy + this.oy, kaynak = im.px, W = im.width, H = im.height;
    this._bas(X, Y, X + dw, Y + dh, (x, y) => {
      const u = Math.floor(sx + (ters ? dw - (x - X + 0.5) : x - X + 0.5) * sw / dw), v = Math.floor(sy + (y - Y + 0.5) * sh / dh);
      if (u < 0 || v < 0 || u >= W || v >= H) return null;
      const i = (v * W + u) * 4; return [kaynak[i], kaynak[i + 1], kaynak[i + 2], kaynak[i + 3]];
    });
  }
}
globalThis.document = { createElement: () => { SAYAC.tuval++; return new Tuval(); } };
globalThis.devicePixelRatio = 1;
globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h ?? d.length / 4 / w; } };
/** Sahte resimler: adres -> tuval. Olmayan adres yuklenemez (onerror), gercekte oldugu gibi. */
export const RESIM = new Map();
globalThis.Image = class extends Tuval {
  set src(v) {
    const r = [...RESIM].find(([ad]) => String(v).split('?')[0].endsWith(ad))?.[1];
    queueMicrotask(() => { if (!r) return this.onerror?.(new Error(`yok: ${v}`)); this.width = r.width; this.height = r.height; this.px.set(r.px); this.onload?.(); });
  }
};
