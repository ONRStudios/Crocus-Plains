/**
 * tools/gen-rentals.js
 * ---------------------------------------------------------------------------
 * BLOK E4 - KIRALIK BINALARI TOHUMLAMA
 *
 * BLOK E: "KIRALIK BINALAR: dis cepheleri hazir, IC MEKAN SANDBOX.
 *          Merkeze yakin = yuksek haftalik kira, cevre = ucuz."
 *
 * ONCE: npm run gen:indoor   (binalarin kabugunu ve ic mekanlarini uretir)
 * SONRA: bu arac ikisini "kiralik" hale getirir:
 *   1. Sehir haritasina "buildings" obje katmani + her kapinin yanina TABELA
 *   2. Her ic mekana "plots" katmani + BIR parsel dikdortgeni (kind=building)
 *
 * IC MEKAN NEDEN PARSEL?
 *   BLOK E2'de arazi ici sandbox'i yazdik (cit/sandik/tezgah kurma, sinir,
 *   sahiplik, doluluk). Kiralik binanin ici de ayni sandbox. Ayni isi ikinci
 *   kez yazmak yerine ic mekana bir parsel koyuyoruz; sahibi binanin
 *   kiracisidir. Fark tek sey: bu parsel SATILMAZ (kind="building").
 *
 * KENDIN EKLEMEK
 *   Tiled'da sehir haritasini ac -> "buildings" katmani -> nokta obje:
 *     name   = benzersiz bina adi   <- KIRACILIK BUNA BAGLI
 *     indoor = ic mekan sahnesinin id'si
 *     tier   = merkez | cevre       <- fiyat kademesi (data/buildings.json)
 *     plot   = ic mekandaki parselin adi
 *     label  = tabelada gorunen ad
 *   Ic mekan haritasina da "plots" katmaninda kind="building" bir dikdortgen.
 *
 * TEKRAR CALISTIRILABILIR: var olanlara dokunmaz.
 *   npm run gen:rentals -- --force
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

const CITY_REL = 'assets/maps/meadowbrook.tmj';
const CITY_SCENE = 'meadowbrook';
const LAYER = 'buildings';
const PLOT_LAYER = 'plots';

/* ==========================================================================
 * === RENTAL_TABLE ===
 * Kiralik binalar. Kabuklari tools/gen-indoor-scenes.js uretiyor; burasi
 * onlari kiralik yapiyor.
 *
 * tier : data/buildings.json -> tiers icindeki kademe. BLOK E'nin "merkeze
 *        yakin pahali, cevre ucuz" kurali BURADA uygulanir - merkeze olan
 *        uzakligina gore elle secildi, Tiled'dan degistirilebilir.
 * ========================================================================== */
const RENTALS = [
  { key: 'kiralik_bati',  door: 'rent_west',  indoor: 'indoor_rent_west',  tier: 'merkez', label: 'Batı Dükkânı' },
  { key: 'kiralik_dogu',  door: 'rent_east',  indoor: 'indoor_rent_east',  tier: 'cevre',  label: 'Doğu Dükkânı' },
  { key: 'kiralik_guney', door: 'rent_south', indoor: 'indoor_rent_south', tier: 'cevre',  label: 'Güney Atölyesi' },
];
// === /RENTAL_TABLE ===

/** Tabela kapinin kac tile SOLUNA konur? */
const SIGN_OFFSET = 2;

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const writeJson = (rel, obj) => {
  // Yeni uretecle yapilmis haritaya (uretec: meadow-v2) yazmaz
  if (rel.endsWith('.tmj') && fs.existsSync(path.join(ROOT, rel))) eskiUreticiDur(rel, readJson(rel));
  fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(obj), 'utf8');
  console.log(`  + yazildi: ${rel}`);
};
const prop = (name, value, type = 'string') => ({ name, type, value });
const P = (o) => Object.fromEntries((o.properties || []).map((x) => [x.name, x.value]));

const objeKatmani = (map, ad, renk) => {
  let l = map.layers.find((x) => x.name === ad);
  if (!l) {
    l = {
      draworder: 'index', id: (map.nextlayerid || map.layers.length + 1),
      name: ad, objects: [], opacity: 1, type: 'objectgroup', visible: true,
      x: 0, y: 0, color: renk,
    };
    map.layers.push(l);
    map.nextlayerid = l.id + 1;
    console.log(`  + "${ad}" obje katmani acildi (${map === city ? CITY_REL : 'ic mekan'})`);
  }
  return l;
};

console.log('\nCROCUS PLAINS - kiralik binalar (BLOK E4)\n');

const cityAbs = path.join(ROOT, CITY_REL);
if (!fs.existsSync(cityAbs)) {
  console.error(`\nHATA: ${CITY_REL} yok. Once:  npm run gen:map\n`);
  process.exit(1);
}
const city = readJson(CITY_REL);
// Yeni Meadowbrook'un (uretec: meadow-v2) kiralik tabelalari Tiled'da; hicbir sey yazmadan durur
eskiUreticiDur(CITY_REL, city);
const cityZones = city.layers.find((l) => l.name === 'zones');
const cityCollision = city.layers.find((l) => l.name === 'collision');
const binaKatmani = objeKatmani(city, LAYER, '#4a90c4');
let objId = city.nextobjectid || 6000;
let cityDegisti = false;

/* ==========================================================================
 * 1) SEHIR: her kapinin yanina tabela
 * ========================================================================== */
for (const r of RENTALS) {
  const varsa = binaKatmani.objects.find((o) => o.name === r.key);
  if (varsa && !FORCE) { console.log(`  - atlandi (zaten var): ${r.key}`); continue; }
  if (varsa) binaKatmani.objects = binaKatmani.objects.filter((o) => o.name !== r.key);

  const kapi = cityZones.objects.find((o) => P(o).building === r.door);
  if (!kapi) {
    console.warn(`  ! "${r.door}" kapisi haritada yok - once: npm run gen:indoor`);
    continue;
  }

  const kapiTx = Math.round(kapi.x / TS), kapiTy = Math.round(kapi.y / TS);
  let tx = kapiTx - SIGN_OFFSET;
  // Sol taraf kapaliysa saga koy - tabela duvarin icinde kalmasin
  if (cityCollision.data[kapiTy * city.width + tx]) tx = kapiTx + SIGN_OFFSET;
  if (cityCollision.data[kapiTy * city.width + tx]) {
    console.warn(`  ! ${r.key}: kapinin iki yani da kapali, tabela yine de konuldu`);
  }

  binaKatmani.objects.push({
    id: objId++, name: r.key, type: 'building', point: true,
    x: tx * TS + TS / 2, y: kapiTy * TS + TS,
    width: 0, height: 0, rotation: 0, visible: true,
    properties: [
      prop('indoor', r.indoor),
      prop('tier', r.tier),
      prop('plot', `${r.indoor}_floor`),
      prop('label', r.label),
    ],
  });
  cityDegisti = true;
  console.log(`    ${r.label.padEnd(16)} tabela tile (${tx}, ${kapiTy})  kademe: ${r.tier}`);
}

if (cityDegisti) { city.nextobjectid = objId; writeJson(CITY_REL, city); }

/* ==========================================================================
 * 2) IC MEKANLAR: sandbox parseli
 *
 * Parsel zeminin tamamini kaplar ama CIKIS PASPASINI birakir - yoksa kiraci
 * kapinin onune cit dizip kendini disari kilitleyebilir.
 * ========================================================================== */
for (const r of RENTALS) {
  const rel = `assets/maps/${r.indoor}.tmj`;
  if (!fs.existsSync(path.join(ROOT, rel))) {
    console.warn(`  ! ${rel} yok - once: npm run gen:indoor`);
    continue;
  }
  const ic = readJson(rel);
  const katman = objeKatmani(ic, PLOT_LAYER, '#e2ba4c');
  const ad = `${r.indoor}_floor`;

  if (katman.objects.some((o) => o.name === ad)) {
    if (!FORCE) { console.log(`  - atlandi (parseli zaten var): ${r.indoor}`); continue; }
    katman.objects = katman.objects.filter((o) => o.name !== ad);
  }

  const w = ic.width - 2;                 // duvarlar haric
  const h = ic.height - 4;                // duvarlar + cikis koridoru haric
  katman.objects.push({
    id: (ic.nextobjectid || 900) + katman.objects.length, name: ad,
    type: 'plot', point: false,
    x: 1 * TS, y: 1 * TS, width: w * TS, height: h * TS,
    rotation: 0, visible: true,
    // kind="building": bu parsel SATILIK DEGIL, kiralik binanin ici
    properties: [prop('kind', 'building')],
  });
  ic.nextobjectid = (ic.nextobjectid || 900) + katman.objects.length + 1;
  writeJson(rel, ic);
  console.log(`    ${r.indoor.padEnd(20)} ic parsel ${w}x${h} tile`);
}

console.log(`
Hazir. ${RENTALS.length} kiralik bina: kapisinin yanindaki tabeladan kiralanir,
ici BLOK E2'nin insa sistemiyle doldurulur.

  npm start

Kendin eklemek icin Tiled'da sehir haritasini ac -> "${LAYER}" katmani -> nokta obje
(name / indoor / tier / plot / label), ic mekana da kind="building" bir parsel.

Yeniden tohumlamak icin:  npm run gen:rentals -- --force
`);
