/**
 * tools/gen-bolge-zemin.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin zemin ve yukselti karo setlerini uretir:
 *
 *   assets/tilesets/bolge_zemin.png + .tsj      (256 x 240; orman tabani,
 *                                               bozkir, kayalik, toprak yol, tas yol)
 *   assets/tilesets/yukselti_zemin.png + .tsj   (256 x 432; 16 x 48 uzun
 *                                               karolar, cim / kuru / kaya)
 *
 * Cizim tools/dunya/bolgeZemin.js ve yukselti.js, duzen bolgeDuzen.js icinde.
 * Rastgelelik yok: ayni kod ayni bayti uretir (test bunu denetler).
 *
 *   --onizleme   onizleme/bolge/karo-onizleme.png: cim uzerinde bes zemin ve
 *                uc yukselti duzlugu (kose, yan, yuz bir arada), 3 kat buyuk.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak:
 * npm run gen:bolge-zemin:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, hash, pngYaz } from './dunya/firca.js';
import { cim } from './dunya/arazi.js';
import { BOLGE, YUKSELTI, bolgeId, yukseltiId } from './dunya/bolgeDuzen.js';
import { bolgeZeminResmi, bolgeZeminTsj } from './dunya/bolgeZemin.js';
import { yukseltiResmi, yukseltiTsj } from './dunya/yukselti.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const ONIZLEME = process.argv.includes('--onizleme');
const K = 16;

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandı (zaten var): ${rel}`); return false; }
  console.log(`  + yazıldı: ${rel}`);
  return true;
}
function yazSet(ad, resim, tsj) {
  const png = `assets/tilesets/${ad}.png`, json = `assets/tilesets/${ad}.tsj`;
  if (yazilabilir(png)) pngYaz(resim, path.join(ROOT, png));
  if (yazilabilir(json)) fs.writeFileSync(path.join(ROOT, json), `${JSON.stringify(tsj, null, 2)}\n`, 'utf8');
}

/* Onizleme: ustte bes zemin lekesi, altta uc yukselti duzlugu. Harita kose izgarasi. */
function onizleme(zemin, yukselti) {
  const W = 48, H = 30, t = new Tuval(W * K, H * K), cimler = [0, 1, 2, 3].map(cim);
  // oval leke: merkez (cx, cy), yaricap (rx, ry), kosede hafif kirpik kenar
  const leke = (cx, cy, rx, ry) => (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry) + (hash(x, y, 31) - 0.5) * 0.25 < 1;
  const alanlar = {
    orman_taban: leke(6, 5, 5, 4), bozkir: leke(17, 5, 5, 4), kayalik: leke(28, 5, 5, 4),
    toprak_yol: (x, y) => (y >= 10 && y <= 12) || (x >= 34 && x <= 36 && y <= 12),
    tas_yol: (x, y) => (x >= 41 && x <= 43 && y <= 13) || (y >= 3 && y <= 5 && x >= 37),
  };
  // duzlukler: girintili cikintili cokgen (basamakli yuz, yan duvar, arka dudak)
  const duzluk = (ox) => (x, y) => { const u = x - ox, v = y - 16; return (u >= 2 && u <= 11 && v >= 1 && v <= 7) || (u >= 5 && u <= 8 && v >= 0 && v <= 10) || (u >= 0 && u <= 3 && v >= 3 && v <= 5); };
  const bit = (f, x, y) => (f(x, y) ? 1 : 0) | (f(x + 1, y) ? 2 : 0) | (f(x, y + 1) ? 4 : 0) | (f(x + 1, y + 1) ? 8 : 0);
  const cesit = (x, y) => Math.floor(hash(x, y, 77) * 3);
  const bas = (resim, id, h, x, y) => t.bas(resim, x * K, y * K - (h - K), { kaynak: [(id % 16) * K, Math.floor(id / 16) * h, K, h] });

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    t.bas(cimler[Math.floor(hash(x, y, 5) * 4)], x * K, y * K);
    // palet sirasiyla duzlugun uzerindeki zemin: kuru -> bozkir, kaya -> kayalik
    for (const set of BOLGE.setler) {
      const alt = set === 'bozkir' ? duzluk(18) : set === 'kayalik' ? duzluk(34) : null;
      const b = bit((a, c) => alanlar[set](a, c) || !!alt?.(a, c), x, y);
      if (b) bas(zemin, bolgeId(set, b, cesit(x, y)), K, x, y);
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) YUKSELTI.paletler.forEach((ad, i) => {
    const b = bit(duzluk(2 + i * 16), x, y);
    if (b && b < 15) bas(yukselti, yukseltiId(ad, b, cesit(x, y)), YUKSELTI.karoH, x, y);
  });

  const O = 3, buyuk = new Tuval(t.w * O, t.h * O);
  for (let y = 0; y < buyuk.h; y++) for (let x = 0; x < buyuk.w; x++) buyuk.koy(x, y, t.al(Math.floor(x / O), Math.floor(y / O)));
  return buyuk;
}

const zemin = bolgeZeminResmi(), yukselti = yukseltiResmi();
yazSet('bolge_zemin', zemin, bolgeZeminTsj(zemin));
yazSet('yukselti_zemin', yukselti, yukseltiTsj(yukselti));
if (ONIZLEME) {
  const rel = 'onizleme/bolge/karo-onizleme.png';
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  pngYaz(onizleme(zemin, yukselti), path.join(ROOT, rel));
  console.log(`  + önizleme: ${rel}`);
}
