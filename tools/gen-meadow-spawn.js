/**
 * tools/gen-meadow-spawn.js
 * ---------------------------------------------------------------------------
 * Spawn karo setini uretir: assets/tilesets/meadow_spawn.tsj (Tiled "resim
 * koleksiyonu"). Her spawn turu bir karo; resmi oyunun kendi cizimi
 * (data/*.json'daki sprite/sheet), ozellikleri kind ve (dugumde) ayakPay.
 * Insanin tek resmi olmadigi icin Tiled onizlemesi de burada yazilir:
 * assets/sprites/npc_onizleme/<kimlik>.png (data/npcs.json layers; oyun kullanmaz).
 * Tablo ve kurallar tools/dunya/spawnSeti.js icinde.
 *
 * KALICI KIMLIK: Var olan meadow_spawn.tsj HER ZAMAN okunur (--force ile de);
 * tur -> id aynen kalir, yeni turler sona eklenir. Kullanicinin Tiled'da
 * koydugu spawnlar set yeniden uretilince kaymaz.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:spawn:force
 * (or. canavar cizimleri degisince karonun dikdortgeni yenilenmeli).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPAWN_TURLERI, spawnKarosu, npcOnizlemesi, onizlemeYolu } from './dunya/spawnSeti.js';
import { pngYaz } from './dunya/firca.js';
import { decodePNG } from './png.js';
import { kimlikleriKoru } from './dunya/nesneSeti.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const TSJ = 'assets/tilesets/meadow_spawn.tsj';
const abs = (rel) => path.join(ROOT, rel);
const veriOku = (ad) => JSON.parse(fs.readFileSync(abs(`data/${ad}.json`), 'utf8'));

const tsjAbs = abs(TSJ);
if (fs.existsSync(tsjAbs) && !FORCE) {
  console.log(`  - atlandı (zaten var): ${TSJ}`);
  process.exit(0);
}

const veri = {
  nodes: veriOku('resource_nodes').nodes, stations: veriOku('stations').stations, mobs: veriOku('mobs').mobs, npcs: veriOku('npcs').npcs,
};
/** PNG olcusu IHDR'den (assets/sprites/ altina gore yol). */
const olcu = (rel) => {
  const b = fs.readFileSync(abs(`assets/sprites/${rel}`));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

/* Insanlarin onizlemesi karolardan ONCE: karo olcusu PNG'den okunur */
const insanlar = veri.npcs.filter((n) => SPAWN_TURLERI.includes(n.id));
const katman = (ad) => decodePNG(fs.readFileSync(abs(`assets/sprites/characters/${ad}.png`)));
fs.mkdirSync(abs('assets/sprites/npc_onizleme'), { recursive: true });
for (const n of insanlar) pngYaz(npcOnizlemesi(n.layers.map(katman)), abs(`assets/sprites/${onizlemeYolu(n.id)}`));
console.log(`  + yazıldı: assets/sprites/npc_onizleme/ (${insanlar.length} insan)`);

const eskiTsj = fs.existsSync(tsjAbs) ? JSON.parse(fs.readFileSync(tsjAbs, 'utf8')) : null;
const kimlik = kimlikleriKoru(eskiTsj, SPAWN_TURLERI);
const tiles = SPAWN_TURLERI.map((kind) => ({ id: kimlik.get(kind), ...spawnKarosu(kind, veri, olcu) }))
  .sort((a, b) => a.id - b.id);

const tsj = {
  type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'meadow_spawn',
  columns: 0, tilecount: tiles.length,
  tilewidth: Math.max(...tiles.map((t) => t.width)), tileheight: Math.max(...tiles.map((t) => t.height)),
  margin: 0, spacing: 0, grid: { orientation: 'orthogonal', width: 1, height: 1 },
  // Oyun bu setin karolari icin gece yuzey maskesi aramasin (resimler entity cizimi)
  properties: [{ name: 'yuzey', type: 'bool', value: false }],
  tiles,
};
fs.mkdirSync(path.dirname(tsjAbs), { recursive: true });
fs.writeFileSync(tsjAbs, `${JSON.stringify(tsj, null, 2)}\n`, 'utf8');
console.log(`  + yazıldı: ${TSJ} (${tiles.length} spawn türü)`);
