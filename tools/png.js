/**
 * tools/png.js
 * ---------------------------------------------------------------------------
 * Bagimsiz, sifir-bagimlilikli PNG kodlayici (RGBA8).
 *
 * BU DOSYA SADECE "tools/" ICINDE, YANI TEK SEFERLIK URETIM SIRASINDA CALISIR.
 * Oyunun calisma zamaninda (client/ veya server/) ASLA kullanilmaz.
 * Amaci: diske GERCEK .png dosyalari yazmak; boylece sanatci o dosyalari
 * kendi cizimleriyle degistirdiginde tek satir kod degismez.
 * ---------------------------------------------------------------------------
 */
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** RGBA byte dizisini (w*h*4) PNG Buffer'a cevirir. */
export function encodePNG(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (width * 4 + 1);
    raw[o] = 0; // filter: None
    rgba.copy
      ? rgba.copy(raw, o + 1, y * width * 4, (y + 1) * width * 4)
      : Buffer.from(rgba.buffer, y * width * 4, width * 4).copy(raw, o + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Basit RGBA piksel tuvali. Sadece uretim araclari icin. */
export class Canvas {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.px = Buffer.alloc(width * height * 4, 0);
  }
  /** Bir pikseli oku: [r,g,b,a]. Alan disi ya da bos ise alfa 0 doner. */
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.px[i], this.px[i + 1], this.px[i + 2], this.px[i + 3]];
  }

  set(x, y, [r, g, b, a = 255]) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (a === 0) return;
    const i = (y * this.w + x) * 4;
    if (a === 255) {
      this.px[i] = r; this.px[i + 1] = g; this.px[i + 2] = b; this.px[i + 3] = 255;
      return;
    }
    const sa = a / 255, da = this.px[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    this.px[i]     = Math.round((r * sa + this.px[i]     * da * (1 - sa)) / oa);
    this.px[i + 1] = Math.round((g * sa + this.px[i + 1] * da * (1 - sa)) / oa);
    this.px[i + 2] = Math.round((b * sa + this.px[i + 2] * da * (1 - sa)) / oa);
    this.px[i + 3] = Math.round(oa * 255);
  }
  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }
  outline(x, y, w, h, color) {
    for (let i = 0; i < w; i++) { this.set(x + i, y, color); this.set(x + i, y + h - 1, color); }
    for (let j = 0; j < h; j++) { this.set(x, y + j, color); this.set(x + w - 1, y + j, color); }
  }
  circle(cx, cy, r, color) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) this.set(cx + x, cy + y, color);
    }
  }
  /** "..X.." seklinde string satirlardan piksel deseni basar. key: harf -> renk */
  stamp(x, y, rows, key) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const c = key[row[i]];
        if (c) this.set(x + i, y + j, c);
      }
    }
  }
  toPNG() { return encodePNG(this.w, this.h, this.px); }
}
