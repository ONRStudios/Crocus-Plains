/**
 * tools/gen-dunya-deneme.js
 * ---------------------------------------------------------------------------
 * Gosterim haritasi assets/maps/dunya_deneme.tmj (32x18 karo) - onaylanan
 * dunya taslagi sahnesinin oyundaki kopyasi. ARTIK SAHNE DEGIL, TEST FIKSTURU:
 * yeni Meadowbrook (tools/gen-meadowbrook.js) gelince data/scenes.json'dan
 * cikarildi; tests/dunya-harita.test.mjs zemin, nesne ve carpisma kurallarini
 * hala bu kucuk haritada sinar.
 *
 *   zemin  : kose haritasi tools/dunya/harita.js (taslak sahne.mjs ile ayni kural)
 *   nesne  : docs/superpowers/specs/2026-12-04-dunya-taslak/sahne.json
 *            (nesne, sus, cakil, nilufer, basamak, kopru; x/y = AYAK noktasi)
 *   giris  : taslaktaki 'sen' noktasi (zones katmaninda 'giris' entry)
 *   carpisma: collision_oto burada hesaplanir; sonradan elle degisen nesneler
 *            icin npm run harita:carpisma. collision_elle bos birakilir.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:dunya-deneme:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { kose, zeminKatmanlari, carpismaOto, GEN, YUK } from './dunya/harita.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const REL = 'assets/maps/dunya_deneme.tmj';
const TASLAK = 'docs/superpowers/specs/2026-12-04-dunya-taslak/sahne.json';
const abs = (rel) => path.join(ROOT, rel);

if (fs.existsSync(abs(REL)) && !FORCE) {
  console.log(`  - atlandi (zaten var): ${REL}`);
  process.exit(0);
}

/* --- karo setleri: firstgid = onceki firstgid + (onceki en buyuk id + 1) --- */
const SETLER = [
  ['meadow_zemin', '../tilesets/meadow_zemin.tsj'],
  ['meadow_nesne', '../tilesets/meadow_nesne.tsj'],
  ['meadow_engel', '../tilesets/meadow_engel.tsj'],
];
const tsj = {};
const tilesets = [];
let siradaki = 1;
for (const [ad, source] of SETLER) {
  const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/tilesets', path.basename(source)), 'utf8'));
  tsj[ad] = def;
  tilesets.push({ firstgid: siradaki, source });
  const enBuyuk = Math.max(def.tilecount - 1, ...(def.tiles || []).map((t) => t.id));
  siradaki += enBuyuk + 1;
}
const zeminGid = tilesets[0].firstgid, nesneGid = tilesets[1].firstgid;

/* --- nesne karolari: ad -> { gid, w, h, derinlik } --- */
const karo = new Map();
for (const t of tsj.meadow_nesne.tiles) {
  const p = Object.fromEntries((t.properties || []).map((q) => [q.name, q.value]));
  karo.set(t.type, { gid: nesneGid + t.id, w: t.width ?? t.imagewidth, h: t.height ?? t.imageheight, derinlik: Number(p.derinlik) || 0 });
}

const taslak = JSON.parse(fs.readFileSync(abs(TASLAK), 'utf8'));
let sonNesneId = 0;
const yeniId = () => ++sonNesneId;

/** Ayak noktasindan Tiled karo-nesnesi. z verilmisse ve varsayilan derinlikten farkliysa 'derinlik' yazilir. */
function nesne(ad, ayakX, ayakY, z) {
  const k = karo.get(ad);
  if (!k) throw new Error(`meadow_nesne'de '${ad}' karosu yok`);
  const o = {
    id: yeniId(), gid: k.gid, x: ayakX - k.w / 2, y: ayakY, width: k.w, height: k.h,
    rotation: 0, visible: true, name: '', type: '',
  };
  if (z !== undefined && ayakY - z !== k.derinlik) {
    const d = ayakY - z;
    o.properties = [{ name: 'derinlik', type: Number.isInteger(d) ? 'int' : 'float', value: d }];
  }
  return o;
}

const nesneler = [];
for (const n of taslak.nesne) nesneler.push(nesne(n.ad, n.x, n.y, n.z));
for (const n of taslak.sus) nesneler.push(nesne(n.ad, n.x, n.y));
for (const n of taslak.cakil) nesneler.push(nesne(n.ad, n.x, n.y));
for (const n of taslak.nilufer) nesneler.push(nesne('nilufer', n.x, n.y));
for (const n of taslak.basamak) nesneler.push(nesne('basamak', n.x, n.y));
{
  const k = karo.get('kopru_arka');       // taslak kopru = SOL-UST; ayak = (x + w/2, y + h)
  nesneler.push(nesne('kopru_arka', taslak.kopru.x + k.w / 2, taslak.kopru.y + k.h));
}

/* --- katmanlar --- */
let katmanNo = 0;
const zemin = zeminKatmanlari(kose, zeminGid);
const karoKatman = (name, data, ek = {}) => ({
  id: ++katmanNo, name, type: 'tilelayer', width: GEN, height: YUK, x: 0, y: 0, opacity: 1, visible: true, data, ...ek,
});
const nesneKatman = (name, objects) => ({
  id: ++katmanNo, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects,
});
const CARPISMA = [{ name: 'collision', type: 'bool', value: true }];

const giris = {
  id: yeniId(), name: 'giris', type: 'entry', point: true, x: taslak.sen.x, y: taslak.sen.y,
  width: 0, height: 0, rotation: 0, visible: true,
};

const bos = () => new Array(GEN * YUK).fill(0);
const tmj = {
  compressionlevel: -1, height: YUK, width: GEN, infinite: false, orientation: 'orthogonal',
  renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
  tilewidth: 16, tileheight: 16, nextlayerid: 0, nextobjectid: 0,
  properties: [{ name: 'uretec', type: 'string', value: 'dunya-deneme' }],
  tilesets,
  layers: [
    karoKatman('cim', zemin.cim),
    karoKatman('acik_cim', zemin.acik_cim),
    karoKatman('yol', zemin.yol),
    karoKatman('kum', zemin.kum),
    karoKatman('su', zemin.su),
    karoKatman('derin', zemin.derin),
    nesneKatman('nesneler', nesneler),
    nesneKatman('zones', [giris]),
    nesneKatman('lights', []),
    karoKatman('collision_elle', bos(), { visible: false, properties: CARPISMA }),
    karoKatman('collision_oto', bos(), { visible: false, properties: CARPISMA }),
  ],
};
tmj.nextlayerid = katmanNo + 1;
tmj.nextobjectid = sonNesneId + 1;

/* collision_oto: haritayi bir kez kurup (bos carpismayla) nesnelerden hesapla */
const mutlak = abs(REL);
const harita = new TiledMap(tmj, REL, { tilesetDefs: readTilesetDefs(tmj, mutlak) });
tmj.layers.find((l) => l.name === 'collision_oto').data = carpismaOto(tmj, harita);

fs.mkdirSync(path.dirname(mutlak), { recursive: true });
fs.writeFileSync(mutlak, `${JSON.stringify(tmj)}\n`, 'utf8');
console.log(`  + yazildi: ${REL} (${nesneler.length} nesne)`);
