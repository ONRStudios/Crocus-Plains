/**
 * GIRIS EMNIYET AGI (Gorsel 3 / 2. alt parca) - sunucu gerekmez.
 *
 * Kapali sahnede, harita disinda ya da duvar icinde kayitli karakter giriste
 * varsayilan sahnenin baslangicina konur. Ayrica spawn ayak noktasi ve harita
 * disi EXTRA_SPAWNS davranisi. Harita bellekte kurulur (gercek TiledMap).
 */
import { TiledMap } from '../shared/tiledMap.js';
import { girisYeri } from '../server/game/girisYeri.js';
import { spawnAyak, collectSpawns } from '../server/game/spawns.js';

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};
const esitXY = (p, x, y) => p.x === x && p.y === y;

/** w x h harita: kenarda duvar, ortada bos; player_start (40, 40). */
function haritaKur(w, h) {
  const collision = new Array(w * h).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) collision[y * w + x] = 1;
  }
  return new TiledMap({
    type: 'map', width: w, height: h, tilewidth: 16, tileheight: 16, infinite: false,
    tilesets: [],
    layers: [
      { type: 'tilelayer', name: 'collision', width: w, height: h, data: collision, properties: [{ name: 'collision', type: 'bool', value: true }] },
      { type: 'objectgroup', name: 'zones', objects: [{ id: 1, name: 'player_start', type: 'player_start', x: 40, y: 40, point: true }] },
    ],
  }, 'bellek');
}
function dunyaKur(w, h) {
  const map = haritaKur(w, h);
  const sahne = { id: 'meadowbrook', map, startPoint: { x: 40, y: 40 } };
  return { scenes: new Map([['meadowbrook', sahne]]), defaultScene() { return sahne; } };
}
const dunya = dunyaKur(8, 6);
const dunyaYeni = dunyaKur(64, 48);

ok('3.1 kapali sahnedeki karakter varsayilan sahnenin baslangicina', (() => {
  const y = girisYeri(dunya, { scene_id: 'homestead', x: 500, y: 500 });
  return y.scene.id === 'meadowbrook' && y.x === 40 && y.y === 40 && y.neden === 'kapali' && y.duzeltildi; })());
ok('3.2 harita disindaki konum baslangica', girisYeri(dunya, { scene_id: 'meadowbrook', x: 1500, y: 1900 }).neden === 'disarida');
ok('3.3 duvar icindeki konum baslangica', girisYeri(dunya, { scene_id: 'meadowbrook', x: 8, y: 16 }).neden === 'duvar');
ok('3.4 yurunur konum aynen kalir', (() => { const y = girisYeri(dunya, { scene_id: 'meadowbrook', x: 56, y: 60 });
  return !y.duzeltildi && y.neden === '' && y.x === 56 && y.y === 60; })());
ok('3.5 eski 128x128 koordinati (1024,1056) yeni 64x48 haritada baslangica',
  girisYeri(dunyaYeni, { scene_id: 'meadowbrook', x: 1024, y: 1056 }).duzeltildi);
ok('3.6 nokta spawn ayagi aynen', esitXY(spawnAyak({ x: 40, y: 64, gid: 0, props: {} }), 40, 64));
ok('3.7 karo-nesnesi spawn ayagi alt-orta eksi ayakPay',
  esitXY(spawnAyak({ x: 100, y: 200, width: 40, gid: 7, props: { ayakPay: 6 } }), 120, 194));

/* 3.8 harita disi EXTRA_SPAWNS: gercek girdiler 8x6 haritaya sigmaz. Yeni Meadowbrook'un
 * ek listesi bos (spawnlar haritada); stonepass'in komur damarlari (hepsi tx >= 18) kullanilir. */
const uyarilar = [];
const eskiWarn = console.warn;
console.warn = (...a) => { uyarilar.push(a.join(' ')); };
const icerik = { spawnKinds: new Map(['tree_oak', 'station_well', 'station_signpost', 'station_coach', 'mob_nightshade',
  'mob_spitter', 'mob_sheep', 'hive_wild', 'fish_spot_river', 'ore_coal'].map((k) => [k, { type: 'node', def: {} }])) };
const liste = collectSpawns('stonepass', haritaKur(8, 6), icerik);
console.warn = eskiWarn;
ok('3.8 harita disi EXTRA_SPAWNS uyarilip atlanir',
  uyarilar.some((u) => u.includes('harita disinda - atlandi')) && !liste.some((s) => s.x > 8 * 16), `${uyarilar.length} uyari`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
