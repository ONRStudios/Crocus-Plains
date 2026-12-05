/**
 * tools/gen-ic-zemin.js
 * ---------------------------------------------------------------------------
 * Ic mekan zemin karo setini uretir:
 *
 *   assets/tilesets/ic_zemin.png + .tsj   (256 x 48; ahsap / tas zemin, arka duvar
 *                                          yuzu, duvar kenarlari ve koseleri)
 *
 * Cizim kodu tools/dunya/icMekan.js; satir/sutun duzeni tools/dunya/icDuzen.js.
 * Her karoya tsj'de `type` = karo adi yazilir (TiledMap karo adini oradan okur);
 * zemin cesitleri cim gibi Tiled `probability` alir (IC_OLASILIK).
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:ic-zemin:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { zeminAhsap, zeminTas, duvarAhsap, duvarTas, kenar } from './dunya/icMekan.js';
import {
  IC, IC_OLASILIK, KENAR_YONLERI, icZeminId, icDuvarId, icKenarId, icKaroTipi,
} from './dunya/icDuzen.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const K = 16;

const REL = { png: 'assets/tilesets/ic_zemin.png', tsj: 'assets/tilesets/ic_zemin.tsj' };

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandi (zaten var): ${rel}`); return false; }
  console.log(`  + yazildi: ${rel}`);
  return true;
}

/* ---------------------------------------------------------------- PNG */
const resim = new Tuval(IC.sutun * K, IC.satirSayisi * K);
const koy = (id, t) => resim.bas(t, (id % IC.sutun) * K, Math.floor(id / IC.sutun) * K);
for (let c = 0; c < IC.cesit; c++) {
  koy(icZeminId('ahsap', c), zeminAhsap(c));
  koy(icZeminId('tas', c), zeminTas(c));
  koy(icDuvarId('ahsap', c), duvarAhsap(c));
  koy(icDuvarId('tas', c), duvarTas(c));
}
for (const yon of KENAR_YONLERI) koy(icKenarId(yon), kenar(yon));

/* ---------------------------------------------------------------- TSJ */
const tiles = [];
for (let id = 0; id < IC.sutun * IC.satirSayisi; id++) {
  const type = icKaroTipi(id);
  if (!type) continue;
  const karo = { id, type };
  if (Math.floor(id / IC.sutun) === IC.satir.zemin) karo.probability = IC_OLASILIK[(id % IC.sutun) % IC.cesit];
  tiles.push(karo);
}

/* Bu setin yuzey maskesi (.yuzey.png) yok: yukleyici 404 yoklamasin diye acikca bildirilir. */
const tsj = {
  type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'ic_zemin',
  image: 'ic_zemin.png', imagewidth: resim.w, imageheight: resim.h,
  tilewidth: K, tileheight: K, columns: IC.sutun, tilecount: IC.sutun * IC.satirSayisi,
  margin: 0, spacing: 0, properties: [{ name: 'yuzey', type: 'bool', value: false }], tiles,
};

/* ------------------------------------------------------------------ yaz */
if (yazilabilir(REL.png)) pngYaz(resim, path.join(ROOT, REL.png));
if (yazilabilir(REL.tsj)) fs.writeFileSync(path.join(ROOT, REL.tsj), `${JSON.stringify(tsj, null, 2)}\n`, 'utf8');
