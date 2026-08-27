/**
 * tools/gen-test-scene.js
 * ---------------------------------------------------------------------------
 * GECIT (PORTAL) MOTORU ICIN TEST SAHNESI  -  GECICI ISKELE
 *
 * NEDEN VAR:
 *   BLOK B1'de sahneler arasi gecis motorunu yazdik ama test edecek IKINCI bir
 *   sahne yoktu. Bu arac kucuk bir oda uretir ve Meadowbrook'a bir kapi acar.
 *
 * NE URETIR:
 *   assets/maps/portal_test.tmj   - 24x18 tile'lik tas oda
 *   data/scenes.json              - "portal_test" satirini ekler (yoksa)
 *   assets/maps/meadowbrook.tmj   - YAMALAR: baslangicin yanina bir kapi koyar
 *                                   (var olan hicbir seye dokunmaz)
 *
 * IKI GECIS TIPINI DE DENER:
 *   Meadowbrook -> oda : mode="use"   (kapiya yaklas, E'ye bas)
 *   oda -> Meadowbrook : mode="walk"  (yerdeki gecidin uzerine bas)
 *
 * BU GECICIDIR: BLOK B2'de gercek indoor sahneler gelince silinebilir.
 *   Sil demeden once data/scenes.json'dan "portal_test" satirini ve
 *   meadowbrook.tmj'deki "portal_test_door" / "from_portal_test" objelerini
 *   kaldir - yoksa sunucu "gecit dogrulama hatasi" verir.
 *
 * TEKRAR CALISTIRILABILIR: var olani bozmaz, eksik olani tamamlar.
 *   npm run gen:test-scene
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_NAMES, TILESET_NAME, TILE_SIZE, gid } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TS = TILE_SIZE;

const SCENE_ID = 'portal_test';
const SCENE_NAME = 'Test Odasi';
const MAP_REL = 'assets/maps/portal_test.tmj';
const BASE_MAP_REL = 'assets/maps/meadowbrook.tmj';
const BASE_SCENE_ID = 'meadowbrook';

/* Objelerin ADLARI kimlik gorevi gorur - tekrar calistirinca bunlara bakip
 * "zaten var" diyoruz. Isimleri degistirirsen kopya obje olusur.            */
const DOOR_NAME = 'portal_test_door';
const RETURN_ENTRY = 'from_portal_test';
const ARRIVE_ENTRY = 'from_meadowbrook';
const EXIT_GATE = 'exit_gate';

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const writeJson = (rel, obj, pretty = false) => {
  fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(obj, null, pretty ? 2 : undefined), 'utf8');
  console.log(`  + yazildi: ${rel}`);
};
const prop = (name, value, type = 'string') => ({ name, type, value });

/* ==========================================================================
 * 1) TEST ODASI HARITASI
 * ========================================================================== */
const W = 24, H = 18;

function buildRoom() {
  const idx = (x, y) => y * W + x;
  const ground = new Array(W * H).fill(gid('wood_floor'));
  const decor = new Array(W * H).fill(0);
  const overlay = new Array(W * H).fill(0);
  const solid = new Array(W * H).fill(0);

  // Tas duvar cercevesi
  for (let x = 0; x < W; x++) {
    for (const y of [0, H - 1]) { decor[idx(x, y)] = gid('wall_stone'); solid[idx(x, y)] = 1; }
  }
  for (let y = 0; y < H; y++) {
    for (const x of [0, W - 1]) { decor[idx(x, y)] = gid('wall_stone'); solid[idx(x, y)] = 1; }
  }
  // Duvarin ust kenari (gorsel derinlik)
  for (let x = 1; x < W - 1; x++) decor[idx(x, 1)] = gid('wall_stone_top');

  // Cikis gecidinin zemini: goze carpsin diye tas yol
  for (let y = 12; y <= 15; y++) for (let x = 11; x <= 12; x++) ground[idx(x, y)] = gid('cobble');

  const objects = [];
  let objId = 1;
  const add = (o) => { objects.push({ id: objId++, rotation: 0, visible: true, ...o }); };

  // Varis noktasi: Meadowbrook'tan gelen buraya duser
  add({
    name: ARRIVE_ENTRY, type: 'zone', point: true,
    x: 12 * TS, y: 5 * TS + TS, width: 0, height: 0,
    properties: [prop('kind', 'entry'), prop('facing', 'down')],
  });
  // Yedek baslangic (entry bulunamazsa sunucu buraya duser)
  add({
    name: 'player_start', type: 'zone', point: true,
    x: 12 * TS, y: 5 * TS + TS, width: 0, height: 0,
    properties: [prop('kind', 'player_start')],
  });
  // CIKIS: yuruyerek gecilen gecit - uzerine basinca Meadowbrook'a donersin
  add({
    name: EXIT_GATE, type: 'zone', point: false,
    x: 11 * TS, y: 12 * TS + 8, width: 2 * TS, height: 3 * TS,
    properties: [
      prop('kind', 'portal'),
      prop('to', BASE_SCENE_ID),
      prop('toEntry', RETURN_ENTRY),
      prop('mode', 'walk'),
      prop('label', 'Disari'),
    ],
  });

  const tileLayer = (id, name, data, extra = {}) => ({
    data, height: H, width: W, id, name,
    opacity: 1, type: 'tilelayer', visible: true, x: 0, y: 0, ...extra,
  });

  return {
    compressionlevel: -1,
    width: W, height: H, infinite: false,
    orientation: 'orthogonal', renderorder: 'right-down',
    tiledversion: '1.10.2', version: '1.10', type: 'map',
    tilewidth: TS, tileheight: TS,
    nextlayerid: 7, nextobjectid: objId,
    backgroundcolor: '#0d0b0a',
    properties: [
      prop('sceneId', SCENE_ID),
      prop('displayName', SCENE_NAME),
      prop('ambient', 'indoor'),
    ],
    tilesets: [{ firstgid: 1, source: `../tilesets/${TILESET_NAME}.tsj` }],
    layers: [
      tileLayer(1, 'ground', ground),
      tileLayer(2, 'decor', decor),
      tileLayer(3, 'overlay', overlay, { properties: [prop('aboveEntities', true, 'bool')] }),
      tileLayer(4, 'collision', solid.map((s) => (s ? gid('marker_red') : 0)), {
        opacity: 0.45, properties: [prop('collision', true, 'bool')],
      }),
      { draworder: 'topdown', id: 5, name: 'spawns', objects: [], opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
      { draworder: 'topdown', id: 6, name: 'zones', objects, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
    ],
  };
}

/* ==========================================================================
 * 2) MEADOWBROOK'A KAPI EKLE
 *    Var olan haritaya DOKUNMADAN sadece iki obje ekler.
 * ========================================================================== */

/** Baslangic noktasinin yakinindaki bos (carpismasiz) tile'i spiral ile bul. */
function findFreeTile(map, fromTx, fromTy) {
  const layer = map.layers.find((l) => l.name === 'collision');
  const solid = (tx, ty) => {
    if (tx < 1 || ty < 1 || tx >= map.width - 1 || ty >= map.height - 1) return true;
    return (layer?.data[ty * map.width + tx] || 0) !== 0;
  };
  // Kapinin onunde durabilmek icin 3 tile'lik dikey bir seridin bos olmasi lazim
  const usable = (tx, ty) => !solid(tx, ty) && !solid(tx, ty + 1) && !solid(tx, ty + 2);

  for (let r = 2; r < 24; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (usable(fromTx + dx, fromTy + dy)) return { tx: fromTx + dx, ty: fromTy + dy };
      }
    }
  }
  return null;
}

function patchBaseMap() {
  const map = readJson(BASE_MAP_REL);
  const zones = map.layers.find((l) => l.name === 'zones');
  if (!zones) { console.error(`  ! ${BASE_MAP_REL} icinde "zones" katmani yok - atlandi`); return false; }

  const has = (name) => zones.objects.some((o) => o.name === name);
  if (has(DOOR_NAME) && has(RETURN_ENTRY)) {
    console.log(`  - atlandi (kapi zaten var): ${BASE_MAP_REL}`);
    return false;
  }

  const start = zones.objects.find((o) => o.name === 'player_start');
  const startTx = Math.floor((start?.x ?? map.width * TS / 2) / TS);
  const startTy = Math.floor((start?.y ?? map.height * TS / 2) / TS);

  const spot = findFreeTile(map, startTx, startTy);
  if (!spot) { console.error('  ! baslangic yakininda bos yer bulunamadi - atlandi'); return false; }

  let objId = map.nextobjectid || 1;
  const add = (o) => { zones.objects.push({ id: objId++, rotation: 0, visible: true, ...o }); };

  if (!has(DOOR_NAME)) {
    add({
      name: DOOR_NAME, type: 'zone', point: true,
      x: spot.tx * TS + TS / 2, y: spot.ty * TS + TS, width: 0, height: 0,
      properties: [
        prop('kind', 'portal'),
        prop('to', SCENE_ID),
        prop('toEntry', ARRIVE_ENTRY),
        prop('mode', 'use'),
        prop('label', SCENE_NAME),
      ],
    });
  }
  if (!has(RETURN_ENTRY)) {
    // Kapidan CIKINCA onunde durursun - kapinin ustune degil, 2 tile asagisina
    add({
      name: RETURN_ENTRY, type: 'zone', point: true,
      x: spot.tx * TS + TS / 2, y: (spot.ty + 2) * TS + TS, width: 0, height: 0,
      properties: [prop('kind', 'entry'), prop('facing', 'down')],
    });
  }

  map.nextobjectid = objId;
  writeJson(BASE_MAP_REL, map);
  console.log(`    kapi konumu: tile (${spot.tx}, ${spot.ty})`);
  return true;
}

/* ==========================================================================
 * 3) SAHNE LISTESINE EKLE
 * ========================================================================== */
function patchScenes() {
  const file = readJson('data/scenes.json');
  if (file.scenes.some((s) => s.id === SCENE_ID)) {
    console.log('  - atlandi (sahne zaten kayitli): data/scenes.json');
    return false;
  }
  file.scenes.push({
    id: SCENE_ID,
    name: SCENE_NAME,
    map: MAP_REL,
    pvp: false,
    dayLengthMin: 48,
    ambient: 'indoor',
  });
  writeJson('data/scenes.json', file, true);
  return true;
}

/* ==========================================================================
 * CALISTIR
 * ========================================================================== */
console.log('\nCROCUS PLAINS - gecit test sahnesi\n');

if (!fs.existsSync(path.join(ROOT, BASE_MAP_REL))) {
  console.error(`HATA: ${BASE_MAP_REL} yok. Once ana haritayi uret:  npm run gen:map\n`);
  process.exit(1);
}
if (TILE_NAMES.length === 0) { console.error('HATA: tileset sozlugu bos.'); process.exit(1); }

if (fs.existsSync(path.join(ROOT, MAP_REL))) console.log(`  - atlandi (zaten var): ${MAP_REL}`);
else writeJson(MAP_REL, buildRoom());

patchScenes();
patchBaseMap();

console.log(`
Hazir. Sunucuyu baslat ve dene:

  npm start

  1. Oyuna gir, baslangicin yakinindaki kapiyi bul
     ("${SCENE_NAME}" yazisi cikinca E'ye bas)
  2. Odaya girersin (mode="use")
  3. Odadaki tas yolun uzerine bas -> geri donersin (mode="walk")

Tiled ile ac: ${MAP_REL}
`);
