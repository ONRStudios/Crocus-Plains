/**
 * KARO SETI - TiledMap karo adlarini setin kendi tanimindan okur.
 *
 * Eskiden her ad shared/tiles.js TILE_NAMES dizisinden, "tilesets[0]" varsayimiyla
 * gelirdi. Artik karonun .tsj'deki type/class alani ad verir; crocus_terrain
 * (type'siz) eski sira ile calismaya devam eder. Eski haritalar BIREBIR ayni
 * isik gecirmezlik ve golge serilerini vermeli (1.9).
 *
 * Sunucu gerektirmez; fikstur haritalar bellekte kurulur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap, resolveRel } from '../shared/tiledMap.js';
import { lightPassesTile, tileShadowTable, TILE_COLORS } from '../shared/tiles.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const atar = (fn, parca) => { try { fn(); return false; } catch (e) { return String(e.message).includes(parca); } };
const esit = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const esitJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* --- FIKSTUR ------------------------------------------------------------- */
const KOK = '../tilesets/';
const props = (o) => Object.entries(o).map(([name, value]) => ({ name, value, type: typeof value === 'number' ? 'int' : typeof value === 'boolean' ? 'bool' : 'string' }));
const defs = {
  [`${KOK}crocus_terrain.tsj`]: { name: 'crocus_terrain', tilecount: 44, tiles: [{ id: 0, properties: props({ name: 'void' }) }] },
  [`${KOK}zemin.tsj`]: {
    name: 'meadow_zemin', tilecount: 16, columns: 4,
    tiles: [{ id: 5, type: 'kum' }, { id: 6, class: 'yol' }, { id: 7, type: 'su' }],
  },
  [`${KOK}engel.tsj`]: {
    name: 'meadow_engel', tilecount: 4, columns: 4,
    tiles: [{ id: 0, type: 'duvar' }, { id: 1, type: 'govde' }, { id: 2, type: 'su' }, { id: 3, type: 'alcak' }],
  },
  [`${KOK}nesne.tsj`]: {
    name: 'meadow_nesne', tilecount: 2,
    tiles: [{ id: 0, type: 'kulube', image: '../sprites/dunya/kulube.png', imagewidth: 88, imageheight: 92,
      properties: props({ kare: 1, derinlik: 8 }) }],
  },
};
const setler = [
  { firstgid: 1, source: `${KOK}crocus_terrain.tsj` },
  { firstgid: 100, source: `${KOK}zemin.tsj` },
  { firstgid: 200, source: `${KOK}engel.tsj` },
  { firstgid: 300, source: `${KOK}nesne.tsj` },
];
const katman = (name, data) => ({ name, type: 'tilelayer', data });
const harita = (w, katmanlar) => ({
  type: 'map', width: w, height: 1, tilewidth: 16, tileheight: 16, tilesets: setler, layers: katmanlar,
});
const satir = (c) => c.repeat(16);
const tileShadows = {
  govde: tileShadowTable({ govde: [...Array(8).fill(satir('#')), ...Array(8).fill(satir('.'))] }).govde,
};
const anaJson = harita(6, [
  katman('ground', [0, 0, 0, 0, 0, 0]), katman('collision', [200, 201, 202, 203, 0, 0]),
  { name: 'spawns', type: 'objectgroup', objects: [
    { id: 1, name: '', x: 10, y: 20, width: 88, height: 92, gid: 300 + 0x80000000, properties: props({ derinlik: 3 }) },
    { id: 2, name: 'p', x: 1, y: 2, point: true },
  ] },
]);
const yeniHarita = (d = defs) => new TiledMap(anaJson, 'assets/maps/x.tmj', { tileShadows, tilesetDefs: d || undefined });
const m = yeniHarita();

/* --- TESTLER -------------------------------------------------------------- */
ok('1.1 type alanindan ad', m.tileName(100 + 5) === 'kum' && m.tileInfo(105).typed === true);
ok('1.2 class alani da ad verir', m.tileName(100 + 6) === 'yol');
ok('1.3 defs yoksa eski sira', yeniHarita(null).tileName(13) === 'water');
ok('1.4 crocus_terrain tanimi varken de eski sira, typed=false',
  m.tileName(13) === 'water' && m.tileInfo(13).typed === false);

const bilgi = m.tileInfo(300);
ok('1.5 resim koleksiyonu karosu', bilgi.image === 'assets/sprites/dunya/kulube.png'
  && bilgi.rect.w === 88 && bilgi.rect.h === 92 && bilgi.props.kare === 1,
  JSON.stringify([bilgi.image, bilgi.rect]));

const n = m.objectLayers.spawns[0];
ok('1.6 karo-nesnesi gid/flip/kind/props', n.gid === 300 && n.flipX === true && n.flipY === false
  && n.kind === 'kulube' && n.props.derinlik === 3 && n.props.kare === 1 && n.tile === bilgi,
  JSON.stringify([n.gid, n.flipX, n.kind, n.props]));
const p = m.objectLayers.spawns[1];
ok('1.6b karosuz nesne bugunku gibi', p.gid === 0 && p.tile === null && p.kind === 'p' && p.flipX === false);

ok('1.7 isik: typed su/alcak gecirir, duvar keser, govde kismi',
  m.opaque[2] === 0 && m.opaque[3] === 0 && m.opaque[0] === 1 && m.opaque[1] === 2
  && m.shadowRects.length > 0, Array.from(m.opaque).join(''));
ok('1.7b collisionLayers tutuluyor, cizilmiyor',
  m.collisionLayers.length === 1 && m.collisionLayers[0].name === 'collision'
  && m.collisionLayers[0].data[0] === 200 && !m.layer('collision'));

const m2 = new TiledMap(harita(2, [katman('ground', [13, 2]), katman('collision', [37, 37])]), 'x.tmj', { tilesetDefs: defs });
ok('1.8 typed olmayan carpisma (marker_red) bugunku gibi: alttaki su gecirir, cim keser',
  m2.opaque[0] === 0 && m2.opaque[1] === 1);

// Eski haritalar: yalniz crocus_terrain kullananlar (meadow setli yeni haritalar defssiz yuklenemez)
const sahneler = oku('data/scenes.json').scenes.map((s) => s.id)
  .filter((id) => oku(`assets/maps/${id}.tmj`).tilesets.every((t) => /crocus_terrain/.test(t.source || 'crocus_terrain')));
const yukle = (defli) => sahneler.map((id) => {
  const json = oku(`assets/maps/${id}.tmj`);
  return new TiledMap(json, `assets/maps/${id}.tmj`, {
    tileShadows: tileShadowTable(oku('data/tile_shadows.json')),
    tilesetDefs: defli ? readTilesetDefs(json, abs(`assets/maps/${id}.tmj`)) : undefined,
  });
});
const a = yukle(true), b = yukle(false);
ok('1.9 eski haritalar defs ile AYNI', a.every((x, i) => esit(x.opaque, b[i].opaque)
  && esitJson(x.shadowRects, b[i].shadowRects) && esit(x.collision, b[i].collision)
  && x.opaque.some((v) => v === 1)), `${a.length} harita`);

const m3 = new TiledMap(harita(2, [katman('ground', [107, 105]), katman('collision', [37, 37])]), 'x.tmj', { tilesetDefs: defs });
ok('1.10 ikinci setteki gorunen karonun adi isikta kullanilir', m3.opaque[0] === 0 && m3.opaque[1] === 1);

// Meadowbrook artik meadow_* setlerini kullaniyor; crocus_terrain'i hala kullanan gercek harita (kapali sahne, dosyasi degismez)
const mb = oku('assets/maps/homestead.tmj');
ok('1.11 readTilesetDefs gercek dosyayi okur',
  readTilesetDefs(mb, abs('assets/maps/homestead.tmj'))['../tilesets/crocus_terrain.tsj'].name === 'crocus_terrain');
const yok = { tilesets: [{ firstgid: 1, source: '../tilesets/yok_boyle_bir_set.tsj' }] };
ok('1.12 eksik set acik hata verir', atar(() => readTilesetDefs(yok, abs('assets/maps/x.tmj')), 'Karo seti bulunamadı'));
// Tek setli bellek haritasi; tanim VERILMEZ (def null)
const setli = (source) => new TiledMap({
  type: 'map', width: 1, height: 1, tilewidth: 16, tileheight: 16,
  tilesets: [{ firstgid: 1, source }], layers: [katman('ground', [0])],
}, 'assets/maps/x.tmj');
ok('1.16 tanim yokken yalniz crocus_terrain.tsj eski sirayi alir',
  setli('../tilesets/meadow_zemin.tsj').tileName(1 + 12) === '' && setli('../tilesets/crocus_terrain.tsj').tileName(1 + 12) === 'water');

// collision_elle / collision_oto: elle boyanan tur aracin hesapladigini ezer (isikta)
const iki = new TiledMap(harita(3, [
  katman('ground', [0, 0, 0]),
  { ...katman('collision_elle', [203, 0, 201]), properties: props({ collision: true }) },   // elle: alcak, bos, govde
  { ...katman('collision_oto', [200, 200, 203]), properties: props({ collision: true }) },  // oto (ustte): duvar, duvar, alcak
]), 'x.tmj', { tileShadows, tilesetDefs: defs });
ok('1.17 collision_elle kazanir: elle alcak + oto duvar -> isik gecer', iki.opaque[0] === 0);
ok('1.18 elle bos + oto duvar -> keser; elle govde + oto alcak -> kismi',
  iki.opaque[1] === 1 && iki.opaque[2] === 2, Array.from(iki.opaque).join(''));
ok('1.13 resolveRel', resolveRel('assets/maps/x.tmj', '../tilesets/n.tsj') === 'assets/tilesets/n.tsj'
  && resolveRel('/assets/maps/x.tmj', '../tilesets/n.tsj') === '/assets/tilesets/n.tsj'
  && resolveRel('assets/tilesets/n.tsj', '../sprites/dunya/a.png') === 'assets/sprites/dunya/a.png');
ok('1.14 lightPassesTile yeni adlar', ['su', 'derin', 'alcak'].every(lightPassesTile)
  && !['duvar', 'govde', 'cim'].some(lightPassesTile));
ok('1.19 magara karolari: su, ucurum, kaya yuzu isigi gecirir; kaya ve duvar keser',
  ['su_magara', 'magara_ucurum', 'kaya_yuzu'].every(lightPassesTile) && !['magara_kaya', 'magara_duvar'].some(lightPassesTile));
const MAGARA_RENK = { magara_zemin: [98, 86, 73], magara_kaya: [20, 17, 20], su_magara: [32, 88, 105], magara_ucurum: [8, 8, 12], magara_duvar: [76, 69, 70] };
ok('1.20 magara harita renkleri', Object.entries(MAGARA_RENK).every(([ad, renk]) => esitJson(TILE_COLORS[ad], renk)));
const tsj = (ad) => (fs.existsSync(abs(`assets/tilesets/${ad}.tsj`)) ? oku(`assets/tilesets/${ad}.tsj`) : null);
const turler = (set) => set?.tiles.map((t) => t.type).join();
ok('1.21 meadow_engel degismedi', tsj('meadow_engel').tilecount === 4 && turler(tsj('meadow_engel')) === 'duvar,govde,su,alcak');
const ic = tsj('ic_engel');
ok('1.22 ic_engel: 4 karo, sirasi sabit, yuzey yok', ic?.tilecount === 4 && turler(ic) === 'duvar,kaya_yuzu,su,alcak'
  && ic.properties.some((p) => p.name === 'yuzey' && p.value === false) && fs.existsSync(abs('assets/tilesets/ic_engel.png')), turler(ic));
ok('1.15 tileName(0) bos', m.tileName(0) === '' && m.tileInfo(0) === null);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
