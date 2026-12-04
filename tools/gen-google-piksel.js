/**
 * tools/gen-google-piksel.js
 * ---------------------------------------------------------------------------
 * GOOGLE "G" - PIKSEL CIZIM (12x12) -> assets/ui/google/g-piksel.png
 *
 * KULLANICI KARARI (2026-12-04): "Google ile giris yap" dugmesi oyunun piksel
 * dilinde olsun, G dahil. Google'in marka kurali (logo degistirilmez) BILEREK
 * asildi; ileride magaza/dogrulama "duzelt" derse resmi logo
 * assets/ui/google/g-logo.png'de duruyor: index.html'de src'yi degistirmek yeter.
 *
 * Halka 2 piksel kalin; sagda aciklik, ortadan saga mavi kol. Renkler Google'in
 * kendi dort rengi. Dis cizgi YOK (beyaz dugme zemini uzerinde durur).
 *
 *   npm run gen:google             yoksa yazar
 *   npm run gen:google -- --force  var olanin ustune yazar
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePNG } from './png.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HEDEF = 'assets/ui/google/g-piksel.png';

export const RENKLER = {
  R: [0xEA, 0x43, 0x35],   // kirmizi - ust
  Y: [0xFB, 0xBC, 0x05],   // sari    - sol
  G: [0x34, 0xA8, 0x53],   // yesil   - alt
  B: [0x42, 0x85, 0xF4],   // mavi    - sag + kol
};

export const IZGARA = [
  '....RRRR....',
  '..RRRRRRRR..',
  '.RRR....RRR.',
  '.RR.........',
  'YY..........',
  'YY....BBBBBB',
  'YY....BBBBBB',
  'YY........BB',
  '.GG......BB.',
  '.GGG....GGG.',
  '..GGGGGGGG..',
  '....GGGG....',
];

export function gPiksel() {
  const N = IZGARA.length;
  const rgba = new Uint8Array(N * N * 4);
  IZGARA.forEach((satir, y) => {
    if (satir.length !== N) throw new Error(`satir ${y} ${satir.length} harf, ${N} olmali`);
    [...satir].forEach((h, x) => {
      if (h === '.') return;
      const renk = RENKLER[h];
      if (!renk) throw new Error(`bilinmeyen harf '${h}' (satir ${y})`);
      rgba.set([...renk, 255], (y * N + x) * 4);
    });
  });
  return { w: N, h: N, rgba };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const FORCE = process.argv.includes('--force');
  const abs = path.join(ROOT, HEDEF);
  if (fs.existsSync(abs) && !FORCE) {
    console.log(`${HEDEF} zaten var - ustune yazmak icin: npm run gen:google -- --force`);
  } else {
    const { w, h, rgba } = gPiksel();
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, encodePNG(w, h, rgba));
    console.log(`yazildi: ${HEDEF} (${w}x${h})`);
  }
}
