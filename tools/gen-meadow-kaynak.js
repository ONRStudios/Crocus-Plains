/**
 * tools/gen-meadow-kaynak.js
 * ---------------------------------------------------------------------------
 * Kaynak dugumleri, istasyonlar, oyuncunun kurdugu yapilar (ve yikiklari), tarla topragi ve
 * ekinler, yildirim atesi, pazar tezgahi ve kiralik tabelasi cizimlerini yeni dunya tarzinda
 * uretir:
 *
 *   assets/sprites/resources/<ad>.png          cizim (agaclar 3, ekinler 4 kare yan yana serit)
 *   assets/sprites/resources/<ad>.yuzey.png    gece yuzey maskesi (kaynakSeti.js maskeUret;
 *                                              tarla, ekin ve atesin maskesi yok)
 *
 * Dosya adlari data/ dosyalarindaki sprite adlariyla AYNI; eski yer tutucu cizimler
 * git gecmisinde. Cizimler tools/dunya/kaynak.js (kurulan yapilar yapi.js, tarla ve ekin
 * ekin.js, ates yangin.js, maden, olta yeri ve ay mantari maden.js, atli araba atliAraba.js;
 * agaclar, cali, kuyu, tabela icin nesne.js), tablo tools/dunya/kaynakSeti.js icinde. Bu dosyalari artik bu arac sahiplenir:
 * tools/gen-placeholder-assets.js onlari --force ile de ezmez (tools/dunya/sahiplik.js).
 *
 * Yer tutucu uretecte yalniz bataklik olta yeri (fish_spot_swamp) kalir.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:kaynak:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngYaz } from './dunya/firca.js';
import { KAYNAKLAR, maskeUret } from './dunya/kaynakSeti.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
let yazilan = 0, atlanan = 0;

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { atlanan++; console.log(`  - atlandi (zaten var): ${rel}`); return false; }
  yazilan++;
  console.log(`  + yazildi: ${rel}`);
  return true;
}

for (const k of KAYNAKLAR) {
  const rel = `assets/sprites/${k.dosya}`;
  const maskeRel = rel.replace(/\.png$/, '.yuzey.png');
  const png = yazilabilir(rel), maske = k.maske && yazilabilir(maskeRel);
  if (!png && !maske) continue;
  const tuval = k.ciz();
  if (tuval.w % k.kare) throw new Error(`${k.dosya}: genislik ${tuval.w} kare sayisina (${k.kare}) bolunmuyor`);
  if (png) pngYaz(tuval, path.join(ROOT, rel));
  if (maske) pngYaz(maskeUret(k), path.join(ROOT, maskeRel));
}

console.log(`\nBitti. ${yazilan} dosya yazildi, ${atlanan} dosya atlandi.`);
if (!FORCE && atlanan) console.log('Ustune yazmak icin: npm run gen:kaynak:force');
