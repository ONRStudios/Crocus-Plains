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

/**
/** Bir tarama satirini filtreden cozer (PNG filtre 0-4). */
function unfilter(raw, off, w, h, bpp) {
  const stride = w * bpp;
  const out = Buffer.alloc(stride * h);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[off + y * (stride + 1)];
    const line = raw.subarray(off + y * (stride + 1) + 1, off + (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return out;
}

/** Adam7 gecisleri: [xBas, yBas, xAdim, yAdim] */
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

/**
 * PNG cozucu - 8 bit derinlik, butun renk turleri (gri, RGB, palet, gri+alfa,
 * RGBA), filtre 0-4, duz VE Adam7 interlace.
 *
 * Neden bu kadar genis: sanatci kendi cizdigi dosyayi hangi programdan
 * cikarirsa ciksin testler okuyabilmeli. Kullanici yuzey maskelerini
 * boyadiginda dosyalar INTERLACED geldi ve test cokmustu - oyun icinde
 * sorun yoktu (tarayici hepsini cozer), sadece bizim okuyucumuz dardi.
 * 16 bit derinlik hala desteklenmiyor; acik bir hata verir.
 *
 * Kullanim: SADECE tools/ ve tests/ - oyunun calisma zamaninda kullanilmaz.
 *
 * @returns {{width:number, height:number, rgba:Buffer}}
 */
export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG degil');
  let p = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
  const idat = [];
  let palet = null, paletAlfa = null, seffafRenk = null;
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const tur = buf.toString('ascii', p + 4, p + 8);
    const veri = buf.subarray(p + 8, p + 8 + len);
    if (tur === 'IHDR') {
      w = veri.readUInt32BE(0); h = veri.readUInt32BE(4);
      depth = veri[8]; ctype = veri[9]; interlace = veri[12];
    } else if (tur === 'PLTE') palet = veri;
    else if (tur === 'tRNS') { if (ctype === 3) paletAlfa = veri; else seffafRenk = veri; }
    else if (tur === 'IDAT') idat.push(veri);
    else if (tur === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8) throw new Error(`desteklenmeyen PNG bit derinligi ${depth} - 8 olmali`);
  const kanal = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!kanal) throw new Error(`desteklenmeyen PNG renk turu ${ctype}`);
  if (ctype === 3 && !palet) throw new Error('paletli PNG ama PLTE yok');

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(w * h * 4);

  /** Cozulmus ham pikselleri (kanal kanal) RGBA ciktisina yazar. */
  const yaz = (piksel, px, py) => {
    const o = (py * w + px) * 4;
    if (ctype === 6) { out[o] = piksel[0]; out[o + 1] = piksel[1]; out[o + 2] = piksel[2]; out[o + 3] = piksel[3]; return; }
    if (ctype === 2) {
      out[o] = piksel[0]; out[o + 1] = piksel[1]; out[o + 2] = piksel[2];
      const gizli = seffafRenk && seffafRenk[1] === piksel[0] && seffafRenk[3] === piksel[1] && seffafRenk[5] === piksel[2];
      out[o + 3] = gizli ? 0 : 255;
      return;
    }
    if (ctype === 3) {
      const i = piksel[0] * 3;
      out[o] = palet[i]; out[o + 1] = palet[i + 1]; out[o + 2] = palet[i + 2];
      out[o + 3] = paletAlfa && piksel[0] < paletAlfa.length ? paletAlfa[piksel[0]] : 255;
      return;
    }
    if (ctype === 0) {
      out[o] = out[o + 1] = out[o + 2] = piksel[0];
      out[o + 3] = seffafRenk && seffafRenk[1] === piksel[0] ? 0 : 255;
      return;
    }
    out[o] = out[o + 1] = out[o + 2] = piksel[0];       // ctype 4: gri + alfa
    out[o + 3] = piksel[1];
  };

  const gecisleri = interlace === 1 ? ADAM7 : [[0, 0, 1, 1]];
  let off = 0;
  const piksel = Buffer.alloc(kanal);
  for (const [x0, y0, dx, dy] of gecisleri) {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const cozulmus = unfilter(raw, off, pw, ph, kanal);
    off += ph * (pw * kanal + 1);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        cozulmus.copy(piksel, 0, (y * pw + x) * kanal, (y * pw + x + 1) * kanal);
        yaz(piksel, x0 + x * dx, y0 + y * dy);
      }
    }
  }
  return { width: w, height: h, rgba: out };
}
