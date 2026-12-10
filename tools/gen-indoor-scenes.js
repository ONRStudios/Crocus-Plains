/**
 * tools/gen-indoor-scenes.js
 * ---------------------------------------------------------------------------
 * BLOK B2 - BINA ICLERI (INDOOR SAHNELER)
 *
 * NEDEN VAR:
 *   BLOK B: "Sehirde binalarin SADECE on cephesi ve catisi gorunur.
 *   Kapidan girilince AYRI bir indoor haritasi yuklenir."
 *   B1'de gecit motoru yazildi ama girilecek bir ic mekan yoktu; Meadowbrook'un
 *   5 bina kapisi "olu gecit" olarak duruyordu. Bu arac onlari acar.
 *
 * NE URETIR:
 *   assets/maps/indoor_*.tmj   - 5 ic mekan haritasi (Tiled ile acilir)
 *   data/scenes.json           - 5 sahne satiri
 *   assets/maps/meadowbrook.tmj- YAMALAR:
 *       * 5 kapiya "to" / "toEntry" / "mode" ozellikleri eklenir
 *       * her kapinin onune bir "entry" noktasi konur (disari cikinca oraya duser)
 *       * ic mekana tasinan NPC ve istasyon spawn'lari haritadan KALDIRILIR
 *
 * NPC VE ISTASYONLAR ICERI TASINIR:
 *   Prototipte hepsi binalarin ONUNDE duruyordu, cunku icerisi yoktu.
 *   Artik ait olduklari yerdeler. station_workbench DISARIDA kalir -
 *   meydandaki herkese acik uretim tezgahi olarak.
 *
 * TEKRAR CALISTIRILABILIR: var olan haritayi bozmaz, eksigi tamamlar.
 *   npm run gen:indoor
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILESET_NAME, TILE_SIZE, gid } from '../shared/tiles.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { eskiUreticiDur } from './dunya/koruma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const TS = TILE_SIZE;

const BASE_MAP_REL = 'assets/maps/meadowbrook.tmj';
const BASE_SCENE_ID = 'meadowbrook';

/* ==========================================================================
 * BINA TABLOSU
 *
 * "door" = meadowbrook.tmj icindeki kapi objesinin "building" ozelligi.
 * spawns tx/ty = ic mekan haritasinda tile koordinati (ayak noktasi).
 *
 * Yeni bir bina eklemek: buraya bir satir + disarida "door" ozellikli bir
 * kapi objesi. Kod degismez.
 * ========================================================================== */
// === INDOOR_TABLE ===
const BUILDINGS = [
  {
    door: 'town_hall', id: 'indoor_town_hall', name: 'Kale',
    w: 24, h: 18, floor: 'stone_floor', wall: 'wall_stone', rug: 'cobble',
    spawns: [
      { kind: 'npc_elder', tx: 12, ty: 5 },
    ],
  },
  {
    door: 'smithy', id: 'indoor_smithy', name: 'Demirci',
    w: 20, h: 14, floor: 'stone_floor', wall: 'wall_stone', rug: 'gravel',
    spawns: [
      { kind: 'station_forge', tx: 5, ty: 5 },
      { kind: 'station_anvil', tx: 13, ty: 5 },
      { kind: 'npc_trainer', tx: 9, ty: 7 },
      // BLOK D1: T1 alet satan dukkanci. Demirci binasi vardi ama icinde
      // alet satan kimse yoktu - "balta alamiyorum" zincirinin kopuk halkasi.
      { kind: 'npc_smith', tx: 16, ty: 8 },
    ],
  },
  {
    door: 'general_shop', id: 'indoor_general_shop', name: 'Bakkal',
    w: 20, h: 14, floor: 'wood_floor', wall: 'wall_wood', rug: 'path',
    spawns: [
      { kind: 'npc_merchant', tx: 10, ty: 5 },
    ],
  },
  {
    door: 'kitchen', id: 'indoor_kitchen', name: 'Aşevi',
    w: 18, h: 14, floor: 'stone_floor', wall: 'wall_stone', rug: 'cobble',
    spawns: [
      { kind: 'station_campfire', tx: 5, ty: 5 },
      { kind: 'station_cauldron', tx: 12, ty: 5 },
    ],
  },
  {
    door: 'lodge', id: 'indoor_lodge', name: 'Han',
    w: 22, h: 16, floor: 'wood_floor', wall: 'wall_wood', rug: 'path',
    spawns: [
      { kind: 'station_loom', tx: 6, ty: 5 },
    ],
  },

  /* BLOK D1 - IDARENIN T1 DUKKANLARI
   * "Sehirde MUTLAKA olmali: General Store, Demirci (T1 alet), Tohumcu,
   *  Kasap ... ve bunlarin ICINE GIRILEBILIR olmasi."
   * Bu iki bina haritada YOKTU; "outside" verildigi icin arac cepheyi de
   * cizer ve kapiyi acar. Banka ve Postane bilerek beklemede: arkalarinda
   * emanet ve posta sistemi olmadan bos kabuk olurlar (BLOK E / BLOK I). */
  {
    door: 'seed_shop', id: 'indoor_seed_shop', name: 'Tohumcu',
    w: 18, h: 14, floor: 'wood_floor', wall: 'wall_wood', rug: 'farm_dry',
    outside: { x: 48, y: 78, w: 7, h: 6 },       // ciftlige komsu - tohum orada lazim
    spawns: [
      { kind: 'npc_seedsman', tx: 9, ty: 5 },
    ],
  },
  {
    door: 'butcher', id: 'indoor_butcher', name: 'Kasap',
    w: 18, h: 14, floor: 'stone_floor', wall: 'wall_stone', rug: 'gravel',
    outside: { x: 78, y: 78, w: 7, h: 6 },
    spawns: [
      { kind: 'npc_butcher', tx: 9, ty: 5 },
    ],
  },
  /* --- KIRALIK BINALAR (BLOK E4) --------------------------------------
   * Bunlarin ICI BOS. Idarenin degil, oyuncunun: kapisindaki tabeladan
   * kiralanir, ici E2'nin insa sistemiyle doldurulur.
   * Kira kademesi ve tabela yeri tools/gen-rentals.js icinde. */
  {
    door: 'rent_west', id: 'indoor_rent_west', name: 'Batı Dükkânı',
    w: 18, h: 12, floor: 'wood_floor', wall: 'wall_wood', rug: 'path',
    outside: { x: 36, y: 60, w: 7, h: 6 },
    spawns: [],
  },
  {
    door: 'rent_east', id: 'indoor_rent_east', name: 'Doğu Dükkânı',
    w: 18, h: 12, floor: 'wood_floor', wall: 'wall_wood', rug: 'path',
    outside: { x: 90, y: 60, w: 7, h: 6 },
    spawns: [],
  },
  {
    door: 'rent_south', id: 'indoor_rent_south', name: 'Güney Atölyesi',
    w: 20, h: 14, floor: 'stone_floor', wall: 'wall_stone', rug: 'cobble',
    outside: { x: 36, y: 90, w: 7, h: 6 },
    spawns: [],
  },
];
// === /INDOOR_TABLE ===

/**
 * IC MEKAN ISIGI: gun dongusunu izlemez, sabittir.
 * Yoksa gece dukkanin ici zifiri karanlik olurdu.
 */
const INDOOR_LIGHT = 0.82;

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const writeJson = (rel, obj, pretty = false) => {
  // Yeni uretecle yapilmis haritaya (uretec: meadow-v2) yazmaz
  if (rel.endsWith('.tmj') && fs.existsSync(path.join(ROOT, rel))) eskiUreticiDur(rel, readJson(rel));
  fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(obj, null, pretty ? 2 : undefined), 'utf8');
  console.log(`  + yazildi: ${rel}`);
};
const prop = (name, value, type = 'string') => ({ name, type, value });

/** Bir binanin disaridaki varis noktasinin adi (kapidan CIKINCA duseceğin yer). */
const outEntryName = (b) => `from_${b.id}`;
/** Bir binanin icerideki varis noktasinin adi (kapidan GIRINCE duseceğin yer). */
const inEntryName = () => 'from_outside';

/* ==========================================================================
 * 1) IC MEKAN HARITASI
 * ========================================================================== */
function buildInterior(b) {
  const { w: W, h: H } = b;
  const idx = (x, y) => y * W + x;

  const ground = new Array(W * H).fill(gid(b.floor));
  const decor = new Array(W * H).fill(0);
  const overlay = new Array(W * H).fill(0);
  const solid = new Array(W * H).fill(0);

  // Duvar cercevesi
  for (let x = 0; x < W; x++) {
    for (const y of [0, H - 1]) { decor[idx(x, y)] = gid(b.wall); solid[idx(x, y)] = 1; }
  }
  for (let y = 0; y < H; y++) {
    for (const x of [0, W - 1]) { decor[idx(x, y)] = gid(b.wall); solid[idx(x, y)] = 1; }
  }
  // Arka duvarin ust kenari - derinlik hissi
  for (let x = 1; x < W - 1; x++) decor[idx(x, 1)] = gid('wall_stone_top');

  const cx = W >> 1;
  const matY = H - 3;          // paspasin ust satiri (duvarin bir ic yani)

  // Cikis paspasi: goze carpsin diye zemin farkli
  for (let y = matY; y <= H - 2; y++) {
    for (let x = cx - 1; x <= cx; x++) ground[idx(x, y)] = gid(b.rug);
  }

  const objects = [];
  let objId = 1;
  const add = (o) => { objects.push({ id: objId++, rotation: 0, visible: true, ...o }); };

  /**
   * GIRISTE duseceğin nokta - paspasin IKI tile ustu.
   *
   * Bir tile yeterli degil: paspas bolgesi tile'in 8 px icinden basliyor,
   * yani bir tile yukarida duran oyuncunun ayagi bolgeye 8 px mesafede
   * kaliyordu. Odanin alt sirasinda YANA dogru yurumek bile oyuncuyu
   * disari atiyordu (test bunu yakaladi: demirciye girip ustaya dogru
   * yururken sokakta buluyordun kendini). Iki tile ile arada 24 px var.
   */
  const entryY = (matY - 2) * TS + TS;
  add({
    name: inEntryName(), type: 'zone', point: true,
    x: cx * TS, y: entryY, width: 0, height: 0,
    properties: [prop('kind', 'entry'), prop('facing', 'up')],
  });
  // Yedek: entry bulunamazsa sunucu buraya duser
  add({
    name: 'player_start', type: 'zone', point: true,
    x: cx * TS, y: entryY, width: 0, height: 0,
    properties: [prop('kind', 'player_start')],
  });
  // CIKIS: paspasa basinca disari
  add({
    name: 'exit_door', type: 'zone', point: false,
    x: (cx - 1) * TS, y: matY * TS + 8, width: 2 * TS, height: 2 * TS,
    properties: [
      prop('kind', 'portal'),
      prop('to', BASE_SCENE_ID),
      prop('toEntry', outEntryName(b)),
      prop('mode', 'walk'),
      prop('label', 'Dışarı'),
    ],
  });

  // NPC / istasyon spawn'lari
  const spawnObjects = b.spawns.map((s, i) => ({
    id: 1000 + i, name: s.kind, type: 'spawn', point: true,
    x: s.tx * TS + TS / 2, y: s.ty * TS + TS, width: 0, height: 0,
    rotation: 0, visible: true,
    properties: [prop('kind', s.kind)],
  }));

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
    nextlayerid: 7, nextobjectid: 1000 + spawnObjects.length,
    backgroundcolor: '#0d0b0a',
    properties: [
      prop('sceneId', b.id),
      prop('displayName', b.name),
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
      { draworder: 'topdown', id: 5, name: 'spawns', objects: spawnObjects, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
      { draworder: 'topdown', id: 6, name: 'zones', objects, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
    ],
  };
}

/* ==========================================================================
 * 1b) VAR OLAN IC MEKANA EKSIK SPAWN EKLE
 *
 * Ic mekan haritasi bir kere uretildikten sonra ustune YAZILMAZ (sanatci ve
 * tasarimci orada calisiyor olabilir). Ama tabloya yeni bir NPC eklenirse
 * onun da iceri girmesi gerekir. Bu yuzden var olan haritada EKSIK OLAN
 * spawn'lar eklenir; baska hicbir seye dokunulmaz.
 * ========================================================================== */
function patchInterior(rel, b) {
  const map = readJson(rel);
  const spawns = map.layers.find((l) => l.name === 'spawns');
  if (!spawns) { console.warn(`  ! ${rel}: "spawns" katmani yok - atlandi`); return; }

  const P = (o) => Object.fromEntries((o.properties || []).map((x) => [x.name, x.value]));
  const varOlan = new Set(spawns.objects.map((o) => P(o).kind));
  const eksik = b.spawns.filter((s) => !varOlan.has(s.kind));
  if (!eksik.length) return;

  let objId = Math.max(1000, ...spawns.objects.map((o) => o.id || 0)) + 1;
  for (const s of eksik) {
    spawns.objects.push({
      id: objId++, name: s.kind, type: 'spawn', point: true,
      x: s.tx * TS + TS / 2, y: s.ty * TS + TS, width: 0, height: 0,
      rotation: 0, visible: true,
      properties: [prop('kind', s.kind)],
    });
  }
  map.nextobjectid = Math.max(map.nextobjectid || 0, objId);
  writeJson(rel, map);
  console.log(`    ${b.name}: ${eksik.map((s) => s.kind).join(', ')} iceri eklendi`);
}

/* ==========================================================================
 * 2) MEADOWBROOK YAMASI
 *    - kapisi olmayan bina icin CEPHE ciz (outside verilmisse)
 *    - kapilara hedef sahne bilgisi
 *    - kapi onune varis noktasi
 *    - iceri tasinan spawn'lari kaldir
 * ========================================================================== */

/**
 * Disaridaki bina cephesi: ust satirlar CATI (overlay - oyuncu arkasindan
 * gecer), alt iki satir DUVAR (decor + carpisma). Kapi tile'i duvarda kalir;
 * iceri E ile girilir, yani kapinin kendisi gecilmez olmalidir.
 *
 * gen-map.js ilk haritayi tohumlarken ayni sekli ciziyor; burasi SONRADAN
 * bina eklemek icin. Var olan haritanin geri kalanina dokunmaz.
 */
function drawFacade(map, b) {
  const { x, y, w, h } = b.outside;
  const W = map.width;
  const L = (n) => map.layers.find((l) => l.name === n);
  const decor = L('decor'), overlay = L('overlay'), collision = L('collision');
  if (!decor || !overlay || !collision) { console.warn(`  ! ${BASE_MAP_REL}: katman eksik`); return null; }
  const set = (layer, tx, ty, name) => { layer.data[ty * W + tx] = gid(name); };

  const roofH = h - 2;
  for (let ty = y; ty < y + roofH; ty++) {
    for (let tx = x; tx < x + w; tx++) set(overlay, tx, ty, ty === y + roofH - 1 ? 'roof_red_edge' : 'roof_red');
  }
  for (let ty = y + roofH; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      set(decor, tx, ty, ty === y + roofH ? 'wall_stone_top' : b.wall === 'wall_wood' ? 'wall_wood' : 'wall_stone');
      set(collision, tx, ty, 'marker_red');
    }
  }
  const doorX = x + (w >> 1), doorY = y + h - 1;
  set(decor, doorX, doorY, 'wood_floor');       // kapi kanadi (yine de gecilmez)

  /**
   * KAPININ ONU BOS OLMALI.
   * Disari cikinca duseceğin nokta kapinin iki tile guneyidir; oraya cit,
   * kaya ya da baska bir engel denk gelirse oyuncu yan tarafa savrulur ve
   * "kapinin onune dusme" sozlesmesi bozulur. Onun icin 3x3'luk bir on alan
   * temizlenir (sadece decor + carpisma; zemin ve cati oldugu gibi kalir).
   */
  const temizlenen = [];
  for (let ty = doorY + 1; ty <= doorY + 3; ty++) {
    for (let tx = doorX - 1; tx <= doorX + 1; tx++) {
      const i = ty * W + tx;
      if (decor.data[i] || collision.data[i]) temizlenen.push(`${tx},${ty}`);
      decor.data[i] = 0;
      collision.data[i] = 0;
    }
  }
  if (temizlenen.length) console.log(`    ${b.name}: kapi onu acildi (${temizlenen.join(', ')})`);

  // Binanin oturdugu yerdeki agac/cali/mob spawn'larini kaldir
  const spawns = L('spawns');
  const P = (o) => Object.fromEntries((o.properties || []).map((q) => [q.name, q.value]));
  const once = spawns.objects.length;
  const kaldirilan = [];
  spawns.objects = spawns.objects.filter((o) => {
    const tx = Math.floor(o.x / TS), ty = Math.floor(o.y / TS);
    const icinde = tx >= x - 1 && tx <= x + w && ty >= y - 1 && ty <= y + h + 1;
    if (icinde) kaldirilan.push(`${P(o).kind}@${tx},${ty}`);
    return !icinde;
  });
  if (once !== spawns.objects.length) {
    console.log(`    ${b.name}: bina yerindeki ${kaldirilan.length} spawn kaldirildi (${kaldirilan.join(', ')})`);
  }
  return { doorX, doorY };
}

function patchBaseMap() {
  const map = readJson(BASE_MAP_REL);
  // Yeni Meadowbrook'un (uretec: meadow-v2) kapilari Tiled'da; bu yama yazmaz
  eskiUreticiDur(BASE_MAP_REL, map);
  const zones = map.layers.find((l) => l.name === 'zones');
  const spawns = map.layers.find((l) => l.name === 'spawns');
  if (!zones || !spawns) { console.error(`  ! ${BASE_MAP_REL}: "zones"/"spawns" katmani yok`); return; }

  const P = (o) => Object.fromEntries((o.properties || []).map((x) => [x.name, x.value]));
  const setProp = (o, name, value) => {
    o.properties = o.properties || [];
    const found = o.properties.find((p) => p.name === name);
    if (found) found.value = value;
    else o.properties.push(prop(name, value));
  };

  let objId = map.nextobjectid || 2000;
  let acilan = 0, eklenenEntry = 0, kaldirilanSpawn = 0;

  for (const b of BUILDINGS) {
    let door = zones.objects.find((o) => P(o).building === b.door);

    // Kapi yoksa ve tabloda "outside" varsa: binayi HARITAYA CIZ, kapiyi ac.
    if (!door && b.outside) {
      const yer = drawFacade(map, b);
      if (yer) {
        door = {
          id: objId++, name: `door_${b.door}`, type: 'zone', point: true,
          x: yer.doorX * TS + TS / 2, y: yer.doorY * TS + TS, width: 0, height: 0,
          rotation: 0, visible: true,
          properties: [prop('kind', 'door'), prop('building', b.door)],
        };
        zones.objects.push(door);
        console.log(`    ${b.name}: bina cizildi (tile ${b.outside.x},${b.outside.y}) ve kapisi acildi`);
      }
    }
    if (!door) { console.warn(`  ! "${b.door}" kapisi haritada yok - atlandi`); continue; }

    // Kapiyi canlandir
    setProp(door, 'to', b.id);
    setProp(door, 'toEntry', inEntryName());
    setProp(door, 'mode', 'use');
    setProp(door, 'label', b.name);
    acilan++;

    // Kapidan CIKINCA duseceğin nokta: kapinin 2 tile guneyi.
    // Kapinin ustune degil - yoksa cikar cikmaz tekrar girme riski olur.
    const ad = outEntryName(b);
    if (!zones.objects.some((o) => o.name === ad)) {
      zones.objects.push({
        id: objId++, name: ad, type: 'zone', point: true,
        x: door.x, y: door.y + 2 * TS, width: 0, height: 0,
        rotation: 0, visible: true,
        properties: [prop('kind', 'entry'), prop('facing', 'down')],
      });
      eklenenEntry++;
    }
  }

  // Iceri tasinanlari disaridan kaldir
  const iceriTasinan = new Set(BUILDINGS.flatMap((b) => b.spawns.map((s) => s.kind)));
  const once = spawns.objects.length;
  spawns.objects = spawns.objects.filter((o) => !iceriTasinan.has(P(o).kind));
  kaldirilanSpawn = once - spawns.objects.length;

  map.nextobjectid = objId;
  writeJson(BASE_MAP_REL, map);
  console.log(`    ${acilan} kapi acildi, ${eklenenEntry} varis noktasi eklendi, ${kaldirilanSpawn} spawn iceri tasindi`);

  /* SPAWN'IN IKINCI KAYNAGI: server/game/spawns.js icindeki EXTRA_SPAWNS.
   * Bu arac sadece HARITAYI duzenleyebilir; kodda elle yazilmis spawn'lari
   * silemez. Silmezsek ayni istasyon hem iceride hem disarida durur - sessiz
   * bir kopyalanma. O yuzden en azindan HABER VERIYORUZ. */
  const kalanlar = (EXTRA_SPAWNS[BASE_SCENE_ID] || [])
    .filter((e) => iceriTasinan.has(e.kind));
  if (kalanlar.length) {
    console.warn(
      `\n  ! DIKKAT: su spawn'lar hala DISARIDA duruyor (server/game/spawns.js -> EXTRA_SPAWNS):\n` +
      kalanlar.map((e) => `      ${e.kind}  tile (${e.tx}, ${e.ty})`).join('\n') +
      `\n    Ic mekana tasindilar; elle kaldirmazsan ayni istasyondan IKI TANE olur.\n`);
  }
}

/* ==========================================================================
 * 3) SAHNE LISTESI
 * ========================================================================== */
function patchScenes() {
  const file = readJson('data/scenes.json');
  let eklenen = 0;
  for (const b of BUILDINGS) {
    if (file.scenes.some((s) => s.id === b.id)) continue;
    file.scenes.push({
      id: b.id,
      name: b.name,
      map: `assets/maps/${b.id}.tmj`,
      pvp: false,
      dayLengthMin: 48,
      ambient: 'indoor',
      indoorLight: INDOOR_LIGHT,
    });
    eklenen++;
  }
  if (!eklenen) { console.log('  - atlandi (sahneler zaten kayitli): data/scenes.json'); return; }
  file._comment = [
    'CROCUS PLAINS - SAHNE LISTESI',
    'Her sahne AYRI simule edilir (kendi entity listesi, kendi AoI chunk izgarasi).',
    'map          : Tiled .tmj dosyasinin proje koku ne gore yolu',
    'default      : yeni karakterin baslayacagi sahne',
    'dayLengthMin : bir tam gun-gece dongusunun gercek dakika olarak uzunlugu',
    'indoorLight  : VARSA gun dongusu yok sayilir, isik bu sabit degerde kalir.',
    '               Ic mekanlar icin: gece dukkanin ici zifiri karanlik olmasin.',
  ];
  writeJson('data/scenes.json', file, true);
}

/* ==========================================================================
 * CALISTIR
 * ========================================================================== */
console.log('\nCROCUS PLAINS - ic mekan sahneleri (BLOK B2)\n');

if (!fs.existsSync(path.join(ROOT, BASE_MAP_REL))) {
  console.error(`HATA: ${BASE_MAP_REL} yok. Once ana haritayi uret:  npm run gen:map\n`);
  process.exit(1);
}

// === ON DENETIM: yeni üreteçle yapılmış harita varsa, hiçbir dosyaya yazmadan dur ===
eskiUreticiDur(BASE_MAP_REL, readJson(BASE_MAP_REL));
for (const b of BUILDINGS) {
  const rel = `assets/maps/${b.id}.tmj`;
  if (fs.existsSync(path.join(ROOT, rel))) eskiUreticiDur(rel, readJson(rel));
}
// === /ON DENETIM ===

for (const b of BUILDINGS) {
  const rel = `assets/maps/${b.id}.tmj`;
  if (fs.existsSync(path.join(ROOT, rel)) && !FORCE) {
    console.log(`  - atlandi (zaten var): ${rel}`);
    // Ustune YAZMAYIZ ama tabloya sonradan eklenen NPC/istasyon iceri girsin
    patchInterior(rel, b);
    continue;
  }
  writeJson(rel, buildInterior(b));
}

patchScenes();
patchBaseMap();

console.log(`
Hazir. ${BUILDINGS.length} bina girilebilir:
${BUILDINGS.map((b) => `  ${b.name.padEnd(14)} ${b.w}x${b.h} tile   ${b.spawns.map((s) => s.kind).join(', ') || '(bos)'}`).join('\n')}

  npm start

Kapiya yaklas, adi cikinca E'ye bas. Cikmak icin kapinin onundeki paspasa bas.
Tiled ile ac: assets/maps/indoor_*.tmj

Var olan haritalari YENIDEN uretmek icin:  npm run gen:indoor -- --force
`);
