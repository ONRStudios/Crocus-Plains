/**
 * tools/gen-meadow-canli.js
 * ---------------------------------------------------------------------------
 * Canli dunya cizimlerini (ordek, serce, kelebek, yaprak, dalgacik, isiklar...)
 * assets/sprites/canli/<ad>.png olarak uretir. Tablo shared/canliCizim.js, cizimler
 * tools/dunya/canli.js. Serit olcusu tabloyla uyusmazsa yazmadan durur.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:canli:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngYaz } from './dunya/firca.js';
import { CANLI_CIZIM, canliDosya } from '../shared/canliCizim.js';
import { CANLI_CIZIMLERI } from './dunya/canli.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
let yazilan = 0, atlanan = 0;

for (const [ad, t] of Object.entries(CANLI_CIZIM)) {
  const rel = `assets/sprites/${canliDosya(ad)}`;
  const dosya = path.join(ROOT, rel);
  const ciz = CANLI_CIZIMLERI[ad];
  if (!ciz) { console.error(`HATA: ${ad} için çizim yok`); process.exit(1); }
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  if (fs.existsSync(dosya) && !FORCE) { atlanan++; console.log(`  - atlandi (zaten var): ${rel}`); continue; }
  const tuval = ciz();
  if (tuval.w !== t.w * t.kare || tuval.h !== t.h) {
    console.error(`HATA: ${ad} çizimi ${tuval.w}x${tuval.h}, tablo ${t.w * t.kare}x${t.h} bekliyor`);
    process.exit(1);
  }
  pngYaz(tuval, dosya);
  yazilan++;
  console.log(`  + yazildi: ${rel}`);
}

console.log(`\nBitti. ${yazilan} dosya yazildi, ${atlanan} dosya atlandi.`);
if (!FORCE && atlanan) console.log('Ustune yazmak icin: npm run gen:canli:force');
