/**
 * tools/gen-sinir-zemin.js
 * ---------------------------------------------------------------------------
 * Sinir fircalarinin karo setini uretir:
 *
 *   assets/tilesets/sinir_zemin.png + .tsj   (256 x 432; 16 x 48 uzun karolar,
 *                                            orman / ucurum / kaya Wang setleri)
 *
 * Cizim tools/dunya/sinir.js, duzen tools/dunya/sinirDuzen.js icinde.
 * Rastgelelik yok: ayni kod ayni bayti uretir (test bunu denetler).
 *
 *   --onizleme   onizleme/sinir/firca-onizleme.png: taslaklarla ayni sahne
 *                (ust kenarda orman bandi, altinda ucurum bandi, kosede kaya
 *                yigini, bantlarin ortasinda bosluk) Tiled gibi dizilmis.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:sinir:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngYaz } from './dunya/firca.js';
import { sinirResmi, sinirTsj, sinirOnizleme } from './dunya/sinir.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const ONIZLEME = process.argv.includes('--onizleme');

const REL = {
  png: 'assets/tilesets/sinir_zemin.png',
  tsj: 'assets/tilesets/sinir_zemin.tsj',
  onizleme: 'onizleme/sinir/firca-onizleme.png',
};

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandı (zaten var): ${rel}`); return false; }
  console.log(`  + yazıldı: ${rel}`);
  return true;
}

/* Onizleme sahnesi: kose haritasi ('.' bos, 'o' orman, 'u' ucurum, 'k' kaya); 41 x 27 kose = 40 x 26 hucre. */
const ONIZLEME_KOSE = [
  'ooooooooooooooooo.......ooooooooooooooooo',
  'ooooooooooooooooo.......ooooooooooooooooo',
  'oooooooooooooooo.........oooooooooooooooo',
  'ooooooooooooooo...........ooooooooooooooo',
  'oooooooooo.....................oooooooooo',
  'ooooooooo.......................ooooooooo',
  'oooooo.............................oooooo',
  '.........................................',
  '............................oooo.........',
  '...........................ooooo.........',
  '...........................ooooo.........',
  '............................ooo..........',
  '.........................................',
  'uuuuuuuuuuuuuuu.........uuuuuuuuuuuuuuuuu',
  'uuuuuuuuuuuuuuu.........uuuuuuuuuuuuuuuuu',
  'uuuuuuuuuuuuuuuu.......uuuuuuuuuuuuuuuuuu',
  'uuuuuuuuuuuuuuuu.......uuuuuuuuuuuuuuuuuu',
  'uuuuuuuuuuuuuuuuu.....uuuuuuuuuuuuuuuuuuu',
  'uuuuuuuuuuu...................uuuuuuuuuuu',
  'uuuuuuuuuu.....................uuuuuuuuuu',
  '.........................................',
  '.........................................',
  'kkkkkk...................................',
  'kkkkkkk..................................',
  'kkkkkkkkk................................',
  'kkkkkkkkkk...............................',
  'kkkkkkkkkk...............................',
];

const resim = sinirResmi();
if (yazilabilir(REL.png)) pngYaz(resim, path.join(ROOT, REL.png));
if (yazilabilir(REL.tsj)) fs.writeFileSync(path.join(ROOT, REL.tsj), `${JSON.stringify(sinirTsj(resim), null, 2)}\n`, 'utf8');
if (ONIZLEME) {
  const abs = path.join(ROOT, REL.onizleme);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  pngYaz(sinirOnizleme(ONIZLEME_KOSE), abs);
  console.log(`  + önizleme: ${REL.onizleme}`);
}
