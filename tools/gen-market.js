/**
 * tools/gen-market.js
 * ---------------------------------------------------------------------------
 * BLOK E3 - PAZAR MEYDANI TOHUMLAMA
 *
 * BLOK E: "Standlar HAZIR ve BOS olarak dunyada durmali (su an yok)."
 *
 * NE YAPAR:
 *   assets/maps/meadowbrook.tmj icine "stalls" obje katmani acar ve birkac
 *   stant koyar. Sadece TOHUMLAR - asil is Tiled'da yapilir.
 *
 * STANDI SEN EKLERSIN
 * --------------------
 * Tiled'i ac, "stalls" katmanini sec, bir NOKTA obje koy:
 *   name    = standin adi        ("pazar_07")  <- KIRACILIK BUNA BAGLI
 *   facing  = "down"|"up"|"left"|"right"       <- tezgahin onu nereye baksin
 * Kac tane istersen, nereye istersen, hangi yone istersen. Kod degismez.
 * Standi tasimak kiraciyi degistirmez; ADINI degistirmek kiraciligi koparir.
 *
 * TEKRAR CALISTIRILABILIR: var olan standlara dokunmaz.
 *   npm run gen:market -- --force   (tohum standlari yeniden yazar)
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_SIZE } from '../shared/tiles.js';
import { eskiUreticiDur } from './dunya/koruma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const TS = TILE_SIZE;

const MAP_REL = 'assets/maps/meadowbrook.tmj';
const LAYER = 'stalls';

/* ==========================================================================
 * === MARKET_STALLS ===
 * Tohum standlar. Meydanin guneyinde karsilikli iki sira; aralarinda gecis
 * yolu kalsin diye 3 tile bosluk var.
 *
 * Bunlar sadece BASLANGIC. Yenisini Tiled'da eklemek daha kolay - buraya
 * donmen gerekmez.
 * ========================================================================== */
const STALLS = [
  { name: 'pazar_01', tx: 59, ty: 69, facing: 'down' },
  { name: 'pazar_02', tx: 62, ty: 69, facing: 'down' },
  { name: 'pazar_03', tx: 59, ty: 73, facing: 'up' },
  { name: 'pazar_04', tx: 62, ty: 73, facing: 'up' },
];
// === /MARKET_STALLS ===

const prop = (name, value, type = 'string') => ({ name, type, value });

const abs = path.join(ROOT, MAP_REL);
if (!fs.existsSync(abs)) {
  console.error(`\nHATA: ${MAP_REL} yok. Once haritayi uret:  npm run gen:map\n`);
  process.exit(1);
}

console.log('\nCROCUS PLAINS - pazar standlari (BLOK E3)\n');

const map = JSON.parse(fs.readFileSync(abs, 'utf8'));
// Yeni Meadowbrook'un (uretec: meadow-v2) tezgahlari Tiled'da; bu uretec yazmaz
eskiUreticiDur(MAP_REL, map);
let layer = map.layers.find((l) => l.name === LAYER);
let objId = map.nextobjectid || 5000;

if (!layer) {
  layer = {
    draworder: 'index',
    id: (map.nextlayerid || map.layers.length + 1),
    name: LAYER,
    objects: [],
    opacity: 1,
    type: 'objectgroup',
    visible: true,
    x: 0, y: 0,
    color: '#c44a42',
  };
  map.layers.push(layer);
  map.nextlayerid = layer.id + 1;
  console.log(`  + "${LAYER}" obje katmani acildi`);
}

if (FORCE) {
  const silinen = layer.objects.filter((o) => STALLS.some((s) => s.name === o.name)).length;
  layer.objects = layer.objects.filter((o) => !STALLS.some((s) => s.name === o.name));
  if (silinen) console.log(`  - ${silinen} tohum stant silindi (--force)`);
}

let eklenen = 0;
for (const s of STALLS) {
  if (layer.objects.some((o) => o.name === s.name)) {
    console.log(`  - atlandi (zaten var): ${s.name}`);
    continue;
  }
  layer.objects.push({
    id: objId++, name: s.name, type: 'stall', point: true,
    // Ayak noktasi: tile'in ALT-ORTASI (dunyanin geri kalaniyla ayni kural)
    x: s.tx * TS + TS / 2, y: s.ty * TS + TS,
    width: 0, height: 0, rotation: 0, visible: true,
    properties: [prop('facing', s.facing)],
  });
  eklenen++;
  console.log(`    ${s.name.padEnd(10)} tile (${s.tx}, ${s.ty})  yon: ${s.facing}`);
}

if (eklenen || FORCE) {
  map.nextobjectid = objId;
  fs.writeFileSync(abs, JSON.stringify(map), 'utf8');
  console.log(`  + yazildi: ${MAP_REL}`);
}

console.log(`
Hazir. Meadowbrook meydaninda ${layer.objects.length} stant duruyor - bos ve kiralik.

  npm start

Yenisini eklemek icin Tiled'da haritayi ac -> "${LAYER}" katmani -> nokta obje:
  name   = benzersiz stant adi  (kiracilik buna bagli)
  facing = down | up | left | right

Yeniden tohumlamak icin:  npm run gen:market -- --force
`);
