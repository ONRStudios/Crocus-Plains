/**
 * tools/gen-meadow-nesne.js
 * ---------------------------------------------------------------------------
 * Yeni dunya NESNE karo setini uretir (Tiled "resim koleksiyonu"):
 *
 *   assets/sprites/dunya/<ad>.png          nesnenin kare kare yan yana seridi
 *   assets/sprites/dunya/<ad>.yuzey.png    gece yuzey maskesi (kulube, agaclar, fener)
 *   assets/tilesets/meadow_nesne.tsj       her resim bir karo; type = ad
 *
 * Cizim kodu onaylanan taslaktan tasindi (tools/dunya/nesne.js); tablo ve ozellik
 * degerleri tools/dunya/nesneSeti.js icinde; maske kurali tools/dunya/maske.js icinde.
 *
 * KALICI KIMLIK: Var olan meadow_nesne.tsj HER ZAMAN okunur (--force ile de); ad -> id
 * aynen kalir, yeni adlar sona eklenir. Boylece kullanicinin Tiled'da koydugu
 * nesneler set buyuyunce ya da yeniden uretilince kaymaz.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:nesne:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngYaz } from './dunya/firca.js';
import { otoMaske } from './dunya/maske.js';
import { NESNELER, OZELLIK_TIPI, kimlikleriKoru } from './dunya/nesneSeti.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const SPRITE_DIR = 'assets/sprites/dunya';
const TSJ = 'assets/tilesets/meadow_nesne.tsj';

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandi (zaten var): ${rel}`); return false; }
  console.log(`  + yazildi: ${rel}`);
  return true;
}

const tsjAbs = path.join(ROOT, TSJ);
const eskiTsj = fs.existsSync(tsjAbs) ? JSON.parse(fs.readFileSync(tsjAbs, 'utf8')) : null;
const kimlik = kimlikleriKoru(eskiTsj, NESNELER.map((n) => n.ad));
if (eskiTsj && !FORCE) {
  const eskiAdlar = new Set((eskiTsj.tiles || []).map((t) => t.type));
  const yeniler = NESNELER.map((n) => n.ad).filter((ad) => !eskiAdlar.has(ad));
  if (yeniler.length) {
    console.log(`  ! tsj'de olmayan ${yeniler.length} yeni nesne var (${yeniler.join(', ')}): eklemek için npm run gen:nesne:force`);
  }
}

const tiles = [];
for (const n of NESNELER) {
  const tuval = n.ciz();
  const rel = `${SPRITE_DIR}/${n.ad}.png`;
  if (yazilabilir(rel)) pngYaz(tuval, path.join(ROOT, rel));
  if (n.maske) {
    const maskeRel = `${SPRITE_DIR}/${n.ad}.yuzey.png`;
    if (yazilabilir(maskeRel)) pngYaz(otoMaske(tuval, n.kare, { tur: n.maske, ...n.maskeAyar }), path.join(ROOT, maskeRel));
  }
  tiles.push({
    id: kimlik.get(n.ad), type: n.ad, image: `../sprites/dunya/${n.ad}.png`,
    imagewidth: tuval.w, imageheight: tuval.h, x: 0, y: 0, width: tuval.w / n.kare, height: tuval.h,
    properties: Object.entries(n.ozellik).map(([name, value]) => ({ name, type: OZELLIK_TIPI[name] || 'string', value })),
  });
}
tiles.sort((a, b) => a.id - b.id);

const tsj = {
  type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'meadow_nesne',
  columns: 0, tilecount: tiles.length,
  tilewidth: Math.max(...tiles.map((t) => t.width)), tileheight: Math.max(...tiles.map((t) => t.height)),
  margin: 0, spacing: 0, grid: { orientation: 'orthogonal', width: 1, height: 1 }, tiles,
};
if (yazilabilir(TSJ)) fs.writeFileSync(tsjAbs, `${JSON.stringify(tsj, null, 2)}\n`, 'utf8');
