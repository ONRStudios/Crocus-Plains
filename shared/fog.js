/**
 * shared/fog.js
 * ---------------------------------------------------------------------------
 * KESIF SISI - bolge haritasinda gezmedigin yer karanlik durur.
 *
 * SUNUCU VE ISTEMCI AYNI KODU KULLANIR. Neyin acildigina SUNUCU karar verir
 * (oyuncunun nerede oldugunu o bilir); istemci sadece gelen maskeyi cizer.
 * Iki taraf ayni hucre hesabini kullanmazsa harita bir tile kayar ve
 * "gezdigim yer hala karanlik" olur - o yuzden hesap burada, tek yerde.
 *
 * HUCRE, TILE DEGIL
 * -----------------
 * Sis tile basina degil HUCRE basina tutulur (varsayilan FOG_CELL_TILES kare,
 * buyuk sahneler scenes.json "sis" ile degistirir - bkz. sisOlcusu). Sebep
 * boyut: 128x128 tile'lik bir harita tile basina 16 384 bit tutar; 4x4'luk
 * hucrelerde 1024 bit = 128 bayt. Hem veritabaninda hem ag paketinde fark
 * buyuk, gorsel fark ise yok denecek kadar az - sis zaten kaba bir seydir.
 *
 * BICIM
 * -----
 * Maske bir bit dizisidir, base64 olarak tasinir ve saklanir. Hucre sirasi
 * satir satir: index = cy * genislik + cx.
 * ---------------------------------------------------------------------------
 */
import { FOG_CELL_TILES, FOG_REVEAL_TILES } from './constants.js';

/**
 * Sahnenin sis olcusu (data/scenes.json istege bagli "sis": {hucre, genis, yuksek}).
 * genis/yuksek: acilan dikdortgenin yari eni/boyu (karo). Yazilmamissa
 * eski davranis: FOG_CELL_TILES'lik hucre, FOG_REVEAL_TILES yaricapli daire.
 */
export function sisOlcusu(sahne) {
  const s = sahne?.sis;
  if (!s) return { hucre: FOG_CELL_TILES, genis: FOG_REVEAL_TILES, yuksek: FOG_REVEAL_TILES, daire: true };
  return { hucre: s.hucre, genis: s.genis, yuksek: s.yuksek, daire: false };
}

/** Bir haritanin kac hucre genisliginde/yuksekliginde oldugu. */
export function fogGridSize(mapTilesW, mapTilesH, hucre = FOG_CELL_TILES) {
  return {
    w: Math.ceil(mapTilesW / hucre),
    h: Math.ceil(mapTilesH / hucre),
  };
}

/** Dunya pikselinden hucre indeksine. Harita disi -> -1. */
export function fogIndexAt(px, py, tileSize, grid, hucre = FOG_CELL_TILES) {
  const cx = Math.floor(px / tileSize / hucre);
  const cy = Math.floor(py / tileSize / hucre);
  if (cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h) return -1;
  return cy * grid.w + cx;
}

/**
 * Bir noktanin cevresinde acilacak hucreler.
 * @param olcu sayi: FOG_CELL_TILES'lik hucrede daire yaricapi (tile);
 *             nesne: sisOlcusu() sonucu - daire degilse dikdortgen.
 */
export function fogCellsAround(px, py, tileSize, grid, olcu) {
  const o = typeof olcu === 'number'
    ? { hucre: FOG_CELL_TILES, genis: olcu, yuksek: olcu, daire: true }
    : olcu;
  const out = [];
  const cx = px / tileSize / o.hucre;
  const cy = py / tileSize / o.hucre;
  const rx = o.genis / o.hucre;
  const ry = o.yuksek / o.hucre;
  const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) continue;
      // Hucre MERKEZI menzil icinde mi
      const dx = (x + 0.5) - cx, dy = (y + 0.5) - cy;
      if (o.daire ? Math.hypot(dx, dy) > rx + 0.5 : Math.abs(dx) > rx || Math.abs(dy) > ry) continue;
      out.push(y * grid.w + x);
    }
  }
  return out;
}

/* ==========================================================================
 * BASE64 BIT MASKESI
 *
 * Ne JSON dizisi ne de "1,5,9,..." metni: 1024 hucrelik bir harita dizi
 * olarak ~5 KB, bit maskesi olarak 172 karakter. Sahneye her giriste giden
 * bir paket icin fark onemli.
 * ========================================================================== */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Hucre indeksi kumesi -> base64 maske. */
export function encodeFog(cells, cellCount) {
  const bytes = new Uint8Array(Math.ceil(cellCount / 8));
  for (const i of cells) {
    if (i < 0 || i >= cellCount) continue;
    bytes[i >> 3] |= 1 << (i & 7);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  return out;
}

/** base64 maske -> hucre indeksi kumesi. Bozuk veri bos kume dondurur. */
export function decodeFog(str, cellCount) {
  const cells = new Set();
  if (typeof str !== 'string' || !str) return cells;
  // Harita boyutu degismisse eski maske baska bir izgaraya ait: cop gibi cozme
  if (str.length !== 4 * Math.ceil(Math.ceil(cellCount / 8) / 3)) return cells;
  const bytes = new Uint8Array(Math.ceil(cellCount / 8));
  let bi = 0;
  for (let i = 0; i < str.length; i += 4) {
    const n = (B64.indexOf(str[i]) << 18) | (B64.indexOf(str[i + 1]) << 12)
            | (B64.indexOf(str[i + 2]) << 6) | B64.indexOf(str[i + 3]);
    if (n < 0) return new Set();                    // bozuk - sifirdan basla
    if (bi < bytes.length) bytes[bi++] = (n >> 16) & 255;
    if (bi < bytes.length) bytes[bi++] = (n >> 8) & 255;
    if (bi < bytes.length) bytes[bi++] = n & 255;
  }
  for (let i = 0; i < cellCount; i++) {
    if (bytes[i >> 3] & (1 << (i & 7))) cells.add(i);
  }
  return cells;
}
