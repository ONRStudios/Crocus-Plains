/**
 * tools/gen-ic-engel.js
 * ---------------------------------------------------------------------------
 * Ic mekanlarin engel karo setini uretir:
 *
 *   assets/tilesets/ic_engel.png + .tsj   (64 x 16; duvar, kaya_yuzu, su, alcak -
 *                                          Tiled'da collision katmaninda gorunen
 *                                          yari saydam isaretler)
 *
 * meadow_engel'den farki 'kaya_yuzu': isik gecer, gorus ve ok gecmez.
 * Tur sirasi tools/dunya/zeminDuzen.js IC_ENGEL_TURLERI.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:ic-engel:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { IC_ENGEL_TURLERI } from './dunya/zeminDuzen.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const K = 16;
const RENK = { duvar: [200, 60, 60, 150], kaya_yuzu: [150, 80, 200, 150], su: [60, 120, 220, 150], alcak: [230, 200, 60, 150] };

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandı (zaten var): ${rel}`); return false; }
  console.log(`  + yazıldı: ${rel}`);
  return true;
}

const resim = new Tuval(IC_ENGEL_TURLERI.length * K, K);
IC_ENGEL_TURLERI.forEach((ad, i) => resim.kutu(i * K, 0, K, K, RENK[ad]));

const tsj = {
  type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'ic_engel',
  image: 'ic_engel.png', imagewidth: resim.w, imageheight: K,
  tilewidth: K, tileheight: K, columns: IC_ENGEL_TURLERI.length, tilecount: IC_ENGEL_TURLERI.length,
  margin: 0, spacing: 0,
  // Yuzey maskesi (.yuzey.png) yok: yukleyici 404 yoklamasin
  properties: [{ name: 'yuzey', type: 'bool', value: false }],
  tiles: IC_ENGEL_TURLERI.map((type, id) => ({ id, type })),
};

const PNG = 'assets/tilesets/ic_engel.png', TSJ = 'assets/tilesets/ic_engel.tsj';
if (yazilabilir(PNG)) pngYaz(resim, path.join(ROOT, PNG));
if (yazilabilir(TSJ)) fs.writeFileSync(path.join(ROOT, TSJ), `${JSON.stringify(tsj, null, 2)}\n`, 'utf8');
