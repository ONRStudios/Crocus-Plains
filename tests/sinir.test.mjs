/**
 * SINIR DEKORU - carpisma, isik, harita rengi ve kenar sizintisi. Sunucu gerekmez.
 *
 *   3.1/3.2 acik her sahnede kenar sizintisi yok (Meadowbrook ISTISNA)
 *   3.3     sentetik haritada sizinti bulucu: bant, bosluk, tek kose, gecit
 *   3.4     carpismaOto: 2+ kose -> engel, 1 kose -> yok
 *   3.5     carpismaOto butun mevcut haritalarda dosyadaki collision_oto ile ayni
 *   3.6     isik: sinir engeli isigi keser
 *   3.7     M paneli rengi sinir rengi
 * Sentetik haritalar BELLEKTE kurulur, diske yazilmaz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { carpismaOto } from '../tools/dunya/harita.js';
import { sizintiBul } from '../tools/dunya/sizinti.js';
import { sinirId } from '../tools/dunya/sinirDuzen.js';
import { doluId, ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import { bolgeHaritasiPikselleri } from '../shared/bolgeHaritasi.js';
import { tileColor, TILE_COLOR_UNKNOWN } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== SINIR DEKORU ===\n');

const sahneler = JSON.parse(fs.readFileSync(abs('data/scenes.json'), 'utf8')).scenes;
const haritaYukle = (rel) => {
  const yol = abs(rel);
  const tmj = JSON.parse(fs.readFileSync(yol, 'utf8'));
  return { tmj, map: new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, yol) }) };
};

/* 3.1 / 3.2 */
const ISTISNA = { meadowbrook: 'kenarı henüz boyanmadı; harita kullanıcının (bölüm 48)' };
for (const s of sahneler) {
  if (s.kapali) continue;
  const { map } = haritaYukle(s.map);
  const { toplam, kareler } = sizintiBul(map);
  const ilk = kareler.slice(0, 6).map(([x, y]) => `${x},${y}`).join(' ');
  if (ISTISNA[s.id]) {
    ok(`3.2 ${s.id}: istisna hâlâ sızıyor`, toplam > 0, toplam ? `${toplam} kare: ${ilk}` : `${s.id}: artık sızmıyor, ISTISNA listesinden sil`);
  } else {
    ok(`3.1 ${s.id}: kenar sızıntısı yok`, toplam === 0, `${s.id}: ${toplam} kenar karesi geçit dışında yürünür (${ilk})`);
  }
}

/* --- sentetik harita (bellekte) ------------------------------------------ */
const SAHTE_YOL = 'assets/maps/_sinir_sentetik.tmj';
const SETLER = [['meadow_zemin', '../tilesets/meadow_zemin.tsj'], ['sinir_zemin', '../tilesets/sinir_zemin.tsj'], ['meadow_engel', '../tilesets/meadow_engel.tsj']];
const defOku = (k) => JSON.parse(fs.readFileSync(abs(`assets/tilesets/${path.basename(k)}`), 'utf8'));
const tilesets = [];
{
  let fg = 1;
  for (const [, kaynak] of SETLER) { tilesets.push({ firstgid: fg, source: kaynak }); fg += defOku(kaynak).tilecount; }
}
const FG = { zemin: tilesets[0].firstgid, sinir: tilesets[1].firstgid, engel: tilesets[2].firstgid };
const engelGid = (tur) => FG.engel + ENGEL_TURLERI.indexOf(tur);
const ORMAN_IC = FG.sinir + sinirId('orman', 15, 0);

function kur(W, H, sinirData, zones = []) {
  const tkatman = (id, name, data, ozel = {}) => ({ id, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...ozel });
  const nokta = (id, name, x, y, props) => ({ id, name, type: 'zone', point: true, x, y, width: 0, height: 0, rotation: 0, visible: true, properties: props });
  const kutu = (id, name, x, y, w, h, props) => ({ id, name, type: 'zone', point: false, x, y, width: w, height: h, rotation: 0, visible: true, properties: props });
  const p = (name, value) => ({ name, type: 'string', value });
  const objeler = [nokta(1, 'player_start', Math.floor(W / 2) * 16 + 8, Math.floor(H / 2) * 16 + 8, [p('kind', 'player_start')]), ...zones.map((z, i) => kutu(10 + i, z.name, z.x, z.y, z.w, z.h, [p('kind', 'portal'), p('mode', 'walk'), p('to', 'baska'), p('toEntry', 'giris')]))];
  const sifir = () => new Array(W * H).fill(0);
  const tmj = {
    type: 'map', version: '1.10', tiledversion: '1.11.0', orientation: 'orthogonal', renderorder: 'right-down', infinite: false,
    width: W, height: H, tilewidth: 16, tileheight: 16, nextlayerid: 10, nextobjectid: 100, tilesets,
    layers: [
      tkatman(1, 'cim', new Array(W * H).fill(FG.zemin + doluId('cim', 0))),
      tkatman(2, 'sinir', sinirData),
      { id: 3, name: 'zones', type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects: objeler },
      tkatman(4, 'collision_elle', sifir(), { visible: false, properties: [{ name: 'collision', type: 'bool', value: true }] }),
      tkatman(5, 'collision_oto', sifir(), { visible: false, properties: [{ name: 'collision', type: 'bool', value: true }] }),
    ],
  };
  const defler = {};
  for (const [, kaynak] of SETLER) defler[kaynak] = defOku(kaynak);
  const yap = () => new TiledMap(tmj, SAHTE_YOL, { tilesetDefs: defler });
  const oto = carpismaOto(tmj, yap());
  tmj.layers.find((l) => l.name === 'collision_oto').data = oto;
  return { tmj, map: yap(), oto };
}

/** 20x12; kenar boyunca 2 kalin orman bandi. ust: 'tam' | 'bosluk' | 'tek' */
function bantli(ust) {
  const W = 20, H = 12, d = new Array(W * H).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (y < 2 || y >= H - 2 || x < 2 || x >= W - 2) d[y * W + x] = ORMAN_IC;
  }
  if (ust === 'bosluk') for (let y = 0; y < 2; y++) for (let x = 8; x <= 10; x++) d[y * W + x] = 0;
  if (ust === 'tek') {
    for (let x = 2; x < W - 2; x++) { d[x] = FG.sinir + sinirId('orman', 3, 0); d[W + x] = 0; }
  }
  return { W, H, d };
}

/* 3.3 */
{
  const a = bantli('tam');
  const r = sizintiBul(kur(a.W, a.H, a.d).map);
  ok('3.3a kalın bant: sızıntı yok', r.toplam === 0, `${r.toplam}`);

  const b = bantli('bosluk');
  const rb = sizintiBul(kur(b.W, b.H, b.d).map);
  ok('3.3b boyanmamış boşluk: sızıntı var, boşluğun üst kareleri',
    rb.toplam === 3 && JSON.stringify(rb.kareler) === JSON.stringify([[8, 0], [9, 0], [10, 0]]), JSON.stringify(rb.kareler));

  const t = bantli('tek');
  const rt = sizintiBul(kur(t.W, t.H, t.d).map);
  ok('3.3d tek köşe kalın üst bant: sızıntı yok', rt.toplam === 0, `${rt.toplam}: ${JSON.stringify(rt.kareler.slice(0, 6))}`);

  const rc = sizintiBul(kur(b.W, b.H, b.d, [{ name: 'gecit', x: 8 * 16, y: 0, w: 3 * 16, h: 32 }]).map);
  ok('3.3c boşluğu kapsayan yürüme geçidi: sızıntı sayılmaz', rc.toplam === 0, `${rc.toplam}`);
}

/* 3.4 - 3.6 - 3.7 */
{
  const W = 8, H = 4, d = new Array(W * H).fill(0);
  const koy = (x, y, set, bit) => { d[y * W + x] = FG.sinir + sinirId(set, bit, 0); };
  koy(0, 0, 'orman', 3);     // 2 kose
  koy(1, 0, 'orman', 1);     // 1 kose
  koy(2, 0, 'ucurum', 12);   // 2 kose
  koy(3, 0, 'kaya', 5);      // 2 kose
  koy(4, 0, 'kaya', 15);     // 4 kose
  koy(5, 0, 'ucurum', 8);    // 1 kose
  koy(6, 0, 'orman', 15);
  const { map, oto } = kur(W, H, d);
  ok('3.4 orman 2 köşe -> gövde', oto[0] === engelGid('govde'), `${oto[0]}`);
  ok('3.4 orman 1 köşe -> yok', oto[1] === 0, `${oto[1]}`);
  ok('3.4 uçurum 2 köşe -> duvar', oto[2] === engelGid('duvar'), `${oto[2]}`);
  ok('3.4 kaya 2 köşe -> duvar', oto[3] === engelGid('duvar'), `${oto[3]}`);
  ok('3.4 kaya 4 köşe -> duvar', oto[4] === engelGid('duvar'), `${oto[4]}`);
  ok('3.4 uçurum 1 köşe -> yok', oto[5] === 0, `${oto[5]}`);
  ok('3.4 sinir dışı kare -> yok', oto[W + 3] === 0, `${oto[W + 3]}`);

  ok('3.6 ışık: orman ve uçurum katı kareleri ışığı keser',
    map.isOpaqueTile(0, 0) && map.isOpaqueTile(2, 0) && map.isOpaqueTile(3, 0), `${[0, 2, 3].map((x) => map.isOpaqueTile(x, 0))}`);
  ok('3.6 ışık: tek köşe karesi ışığı kesmez', !map.isOpaqueTile(1, 0));

  const px = bolgeHaritasiPikselleri(map);
  const renk = (x, y) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
  const beklenen = tileColor('sinir_orman');
  ok('3.7 harita rengi: sınır karesi sinir_orman rengi',
    JSON.stringify(renk(0, 0)) === JSON.stringify([...beklenen].slice(0, 3)) && JSON.stringify(renk(0, 0)) !== JSON.stringify([...TILE_COLOR_UNKNOWN].slice(0, 3)),
    `${renk(0, 0)} bekl. ${[...beklenen]}`);
}

/* 3.5 */
{
  let sayi = 0;
  for (const s of sahneler) {
    const { tmj, map } = haritaYukle(s.map);
    const kat = tmj.layers.find((l) => l.name === 'collision_oto');
    if (!kat) continue;
    sayi++;
    const yeni = carpismaOto(tmj, map);
    let fark = 0;
    for (let i = 0; i < yeni.length; i++) if (yeni[i] !== kat.data[i]) fark++;
    ok(`3.5 ${s.id}: collision_oto dosyayla aynı`, fark === 0, `${fark} kare farklı`);
  }
  ok('3.5 en az bir harita karşılaştırıldı', sayi > 0, `${sayi}`);
}

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
