/**
 * SINIR DEKORU - carpisma, isik, harita rengi ve kenar sizintisi. Sunucu gerekmez.
 *
 *   3.1     acik her sahnede kenar sizintisi yok; cikis gecidinin arkasindaki esik sayilmaz (magara agzi)
 *   3.3     sentetik haritada sizinti bulucu: bant, bosluk, tek kose, gecit;
 *           3.3e bos gecme: baslangic yok ya da duvar icinde -> baslangic 0 (3.1/4.1 bunu kaldirir)
 *   3.4     carpismaOto: 2+ kose -> engel, 1 kose -> yok
 *   3.5     carpismaOto butun mevcut haritalarda dosyadaki collision_oto ile ayni; carpismasini kendi ureten
 *           haritada (uretilenCarpisma) nesnelerin tabani collision_nesne ile ayni
 *   3.6     isik: sinirin 'duvar'i isigi keser (on yuz 'alcak': tests/yukselti.test.mjs)
 *   3.7     M paneli rengi sinir rengi
 *   4.1     deneme haritasi (sinir_deneme): sizmaz, uc firca, kenarda gecit, baslangic;
 *           gecit tek cikis; delik acilmis kopyasi yakalanir
 *   4.2     dogu ucurumunun guney yuzu 32. satirda (chunk siniri)
 *   4.3-4.5 sahneleriAyir / Content: deneme sahnesi kapali, DENEME_SAHNE ile acilir
 *   4.6     girisYeri: deneme sahnesi yukluyse her giris onun baslangicina
 *   4.7     server/index.js DENEME_SAHNE'yi Content'e verir; deneme sahnesi asil oyunun veritabaniyla acilirsa uyarir
 *   4.8     uretec --force olmadan yazmaz, Math.random yok
 * Sentetik haritalar BELLEKTE kurulur, diske yazilmaz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { carpismaOto, nesneCarpismasi } from '../tools/dunya/harita.js';
import { sizintiBul } from '../tools/dunya/sizinti.js';
import { sinirId, sinirCoz } from '../tools/dunya/sinirDuzen.js';
import { doluId, ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import { bolgeHaritasiPikselleri } from '../shared/bolgeHaritasi.js';
import { tileColor, TILE_COLOR_UNKNOWN, tileShadowTable } from '../shared/tiles.js';
import { CHUNK_TILES } from '../shared/constants.js';
import { sahneleriAyir, Content } from '../server/content/content.js';
import { girisYeri } from '../server/game/girisYeri.js';
import { denemeDbUyarisi } from '../server/db/database.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== SINIR DEKORU ===\n');

const sahneler = JSON.parse(fs.readFileSync(abs('data/scenes.json'), 'utf8')).scenes;
/* Oyundaki golge tablosu (sunucu content.js ve istemci assets.js ayni yoldan okur):
 * tabloda kismi golgesi olan tur (or. govde) isini durdurmaz, haritalar onunla kurulur. */
const GOLGELER = tileShadowTable(JSON.parse(fs.readFileSync(abs('data/tile_shadows.json'), 'utf8')));
const haritaYukle = (rel) => {
  const yol = abs(rel);
  const tmj = JSON.parse(fs.readFileSync(yol, 'utf8'));
  return { tmj, map: new TiledMap(tmj, rel, { tileShadows: GOLGELER, tilesetDefs: readTilesetDefs(tmj, yol) }) };
};

/* 3.1 */
/** Yurume gecitleri duvar sayilan harita: gecide basan sahneden cikar, arkasindaki kareler kapinin esigidir. */
function gecitleriKapa(map) {
  const { width: W, tileWidth: tw, tileHeight: th } = map;
  const collision = Array.from(map.collision, (v, i) => {
    const x = (i % W + 0.5) * tw, y = (Math.floor(i / W) + 0.5) * th;
    return map.walkPortals.some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) ? 1 : v;
  });
  return Object.create(map, { collision: { value: collision } });
}
const BOS_GECTI = (id) => `${id}: başlangıç noktası yok ya da duvar içinde; sızıntı testi bir şey denetlemedi`;
for (const s of sahneler) {
  if (s.kapali) continue;
  const { map } = haritaYukle(s.map);
  const { toplam, kareler, baslangic } = sizintiBul(gecitleriKapa(map));
  const ilk = kareler.slice(0, 6).map(([x, y]) => `${x},${y}`).join(' ');
  ok(`3.1 ${s.id}: kenar sızıntısı yok`, toplam === 0 && baslangic > 0,
    baslangic > 0 ? `${s.id}: ${toplam} kenar karesi geçit dışında yürünür (${ilk})` : BOS_GECTI(s.id));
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

/** baslangic: player_start karesi [x, y] (varsayilan harita ortasi); null = player_start yok. */
function kur(W, H, sinirData, zones = [], { baslangic = [Math.floor(W / 2), Math.floor(H / 2)] } = {}) {
  const tkatman = (id, name, data, ozel = {}) => ({ id, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...ozel });
  const nokta = (id, name, x, y, props) => ({ id, name, type: 'zone', point: true, x, y, width: 0, height: 0, rotation: 0, visible: true, properties: props });
  const kutu = (id, name, x, y, w, h, props) => ({ id, name, type: 'zone', point: false, x, y, width: w, height: h, rotation: 0, visible: true, properties: props });
  const p = (name, value) => ({ name, type: 'string', value });
  const objeler = [
    ...(baslangic ? [nokta(1, 'player_start', baslangic[0] * 16 + 8, baslangic[1] * 16 + 8, [p('kind', 'player_start')])] : []),
    ...zones.map((z, i) => kutu(10 + i, z.name, z.x, z.y, z.w, z.h, [p('kind', 'portal'), p('mode', 'walk'), p('to', 'baska'), p('toEntry', 'giris')])),
  ];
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
  const yap = () => new TiledMap(tmj, SAHTE_YOL, { tileShadows: GOLGELER, tilesetDefs: defler });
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

  // Bos gecme: baslangic yoksa ya da duvar icindeyse hicbir kare yayilmaz, toplam 0 olur ama hicbir sey denetlenmemistir
  ok('3.3e başlangıç sayılır: kalın bantta yürünür başlangıç 1', r.baslangic === 1, `${r.baslangic}`);
  const ici = bantli('bosluk');
  ici.d[6 * ici.W + 10] = ORMAN_IC;
  const rd = sizintiBul(kur(ici.W, ici.H, ici.d, [], { baslangic: [10, 6] }).map);
  ok('3.3e başlangıç duvar içinde: başlangıç 0, sızıntı da 0 (boş geçti)', rd.baslangic === 0 && rd.toplam === 0, `başlangıç ${rd.baslangic}, toplam ${rd.toplam}`);
  const ry = sizintiBul(kur(b.W, b.H, b.d, [], { baslangic: null }).map);
  ok('3.3e player_start yok: başlangıç 0', ry.baslangic === 0 && ry.toplam === 0, `başlangıç ${ry.baslangic}, toplam ${ry.toplam}`);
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
  koy(6, 0, 'orman', 15);    // 4 kose
  koy(7, 0, 'ucurum', 15);   // 4 kose
  const { map, oto } = kur(W, H, d);
  ok('3.4 orman 2 köşe -> duvar', oto[0] === engelGid('duvar'), `${oto[0]}`);
  ok('3.4 orman 4 köşe -> duvar', oto[6] === engelGid('duvar'), `${oto[6]}`);
  ok('3.4 orman 1 köşe -> yok', oto[1] === 0, `${oto[1]}`);
  ok('3.4 uçurum 2 köşe -> duvar', oto[2] === engelGid('duvar'), `${oto[2]}`);
  ok('3.4 kaya 2 köşe -> duvar', oto[3] === engelGid('duvar'), `${oto[3]}`);
  ok('3.4 kaya 4 köşe -> duvar', oto[4] === engelGid('duvar'), `${oto[4]}`);
  ok('3.4 uçurum 1 köşe -> yok', oto[5] === 0, `${oto[5]}`);
  ok('3.4 sinir dışı kare -> yok', oto[W + 3] === 0, `${oto[W + 3]}`);

  // Harita oyundaki golge tablosuyla kuruldu (GOLGELER): kismi golgeli tur burada yakalanir
  const katiKareler = [[0, 'orman 2'], [6, 'orman 4'], [2, 'uçurum 2'], [7, 'uçurum 4'], [3, 'kaya 2'], [4, 'kaya 4']];
  const sizan = katiKareler.filter(([x]) => !map.isOpaqueTile(x, 0)).map(([, ad]) => ad);
  ok('3.6 ışık: üç fırçanın 2 ve 4 köşeli katı kareleri ışığı tam keser (gerçek gölge tablosuyla)',
    sizan.length === 0, `ışık geçiren: ${sizan.join(', ')}`);
  ok('3.6 ışık: tek köşe karesi ışığı kesmez', !map.isOpaqueTile(1, 0) && !map.isOpaqueTile(5, 0));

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
    // Magara katinin collision_oto'su kayanin verisidir (tools/gen-ic-magara.js, tests/magara.test.mjs); nesneleri ayri katmanda
    const uretilen = map.properties.uretilenCarpisma === true, ad = uretilen ? 'collision_nesne' : 'collision_oto';
    const yeni = uretilen ? nesneCarpismasi(map) : carpismaOto(tmj, map), eski = tmj.layers.find((l) => l.name === ad).data;
    let fark = 0;
    for (let i = 0; i < yeni.length; i++) if (yeni[i] !== eski[i]) fark++;
    ok(`3.5 ${s.id}: ${ad} dosyayla aynı`, fark === 0, `${fark} kare farklı`);
  }
  ok('3.5 en az bir harita karşılaştırıldı', sayi > 0, `${sayi}`);
}

/* --- 4) deneme haritasi ve DENEME_SAHNE ------------------------------------ */
const DENEME = 'assets/maps/sinir_deneme.tmj';
/** Haritanin sinir katmanindaki karo: { set, bit, cesit } ya da null. */
const sinirKaro = (map, kat, x, y) => {
  const g = kat?.data[y * map.width + x];
  const b = g ? map.tileInfo(g) : null;
  return b?.tileset?.def?.name === 'sinir_zemin' ? sinirCoz(b.local) : null;
};
if (!fs.existsSync(abs(DENEME))) {
  ok('4.1 sinir_deneme.tmj var', false, 'yok - npm run gen:sinir-deneme');
} else {
  /* 4.1 */
  const { tmj, map } = haritaYukle(DENEME);
  const r = sizintiBul(map);
  ok('4.1 sinir_deneme: kenar sızıntısı yok', r.toplam === 0 && r.baslangic > 0,
    r.baslangic > 0 ? `${r.toplam} kare: ${r.kareler.slice(0, 6).map(([x, y]) => `${x},${y}`).join(' ')}` : BOS_GECTI('sinir_deneme'));

  const kat = tmj.layers.find((l) => l.name === 'sinir');
  const setler = new Set();
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    const c = sinirKaro(map, kat, x, y);
    if (c) setler.add(c.set);
  }
  ok('4.1 sinir katmanında üç fırçanın da karosu var', ['orman', 'ucurum', 'kaya'].every((s) => setler.has(s)), [...setler].join(', '));

  // Isik: sinirin kati yaptigi kare (en az 2 kose) isigi ya tam keser ya da on yuzdur ('alcak',
  // gecirir). Hangisinin alcak oldugu ve isigin kenara varmadigi tests/yukselti.test.mjs 3.4'te.
  // Harita gercek golge tablosuyla kuruldu. Tek koseli sinir karesi altindaki su yuzunden kati olabilir.
  {
    let kati = 0, alcak = 0;
    const yanlis = [];
    const koseSayisi = (b) => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) + ((b >> 3) & 1);
    const oto = tmj.layers.find((l) => l.name === 'collision_oto');
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const c = sinirKaro(map, kat, x, y);
      if (!c || koseSayisi(c.bit) < 2) continue;
      kati++;
      const tur = map.tileInfo(oto.data[y * map.width + x])?.name;
      if (tur === 'alcak') alcak++;
      if (!map.isSolidTile(x, y) || map.isOpaqueTile(x, y) !== (tur === 'duvar') || (tur !== 'duvar' && tur !== 'alcak')) yanlis.push(`${x},${y}`);
    }
    ok('4.1 sinir_deneme: katı sınır karesi duvar (ışığı keser) ya da ön yüz alçak (geçirir)', alcak > 0 && alcak < kati && yanlis.length === 0,
      `${kati} katı, ${alcak} alçak; yanlış: ${yanlis.slice(0, 6).join(' ')}`);
  }

  ok('4.1 katman sırası', JSON.stringify(tmj.layers.map((l) => l.name)) === JSON.stringify(
    ['cim', 'acik_cim', 'yol', 'kum', 'su', 'derin', 'sinir', 'nesneler', 'spawns', 'zones', 'lights', 'collision_elle', 'collision_oto']),
  tmj.layers.map((l) => l.name).join(' '));

  const gecit = map.walkPortals.find((p) => p.to === 'meadowbrook');
  const kenarda = !!gecit && (gecit.x <= 0 || gecit.y <= 0 || gecit.x + gecit.w >= map.pixelWidth || gecit.y + gecit.h >= map.pixelHeight);
  ok('4.1 kenarda Meadowbrook yürüme geçidi', kenarda && gecit.mode === 'walk' && !!gecit.label,
    gecit ? `${gecit.name} ${gecit.x},${gecit.y} ${gecit.w}x${gecit.h} ${gecit.mode}` : 'geçit yok');
  ok('4.1 player_start var', !!map.findZone('player_start'));

  // Gecit tek cikis ve yuruyerek varilir: gecit kaldirilinca sizinti YALNIZ gecit karelerinde
  if (gecit) {
    const gecitsiz = haritaYukle(DENEME).map;
    gecitsiz.walkPortals = [];
    const g = sizintiBul(gecitsiz);
    const icinde = ([x, y]) => x * 16 + 8 >= gecit.x && x * 16 + 8 < gecit.x + gecit.w && y * 16 + 8 >= gecit.y && y * 16 + 8 < gecit.y + gecit.h;
    ok('4.1 geçit yürüyerek varılan tek çıkış', g.toplam > 0 && g.kareler.every(icinde),
      `${g.toplam} kare: ${g.kareler.slice(0, 8).map(([x, y]) => `${x},${y}`).join(' ')}`);
  }

  // Bilerek delik: dogu ucurumunu 14-16. satirlarda kes, collision_oto'yu yeniden hesapla
  {
    const kopya = JSON.parse(JSON.stringify(tmj));
    const sk = kopya.layers.find((l) => l.name === 'sinir');
    for (let y = 14; y <= 16; y++) for (let x = 40; x < map.width; x++) sk.data[y * map.width + x] = 0;
    const defler = readTilesetDefs(kopya, abs(DENEME));
    kopya.layers.find((l) => l.name === 'collision_oto').data = carpismaOto(kopya, new TiledMap(kopya, DENEME, { tilesetDefs: defler }));
    const d = sizintiBul(new TiledMap(kopya, DENEME, { tilesetDefs: defler }));
    ok('4.1 delik açılmış kopya yakalanır', d.toplam > 0 && d.kareler.some(([x, y]) => x === map.width - 1 && y >= 14 && y <= 16),
      `${d.toplam} kare: ${d.kareler.slice(0, 6).map(([x, y]) => `${x},${y}`).join(' ')}`);
  }

  /* 4.2 */
  const yuz = [];
  for (let x = 0; x < map.width; x++) {
    const c = sinirKaro(map, kat, x, 32);
    if (c?.set === 'ucurum' && c.bit === 3) yuz.push(x);
  }
  ok('4.2 uçurumun güney yüzü 32. satırda, chunk sınırında', yuz.length > 0 && 32 % CHUNK_TILES === 0, `yüz sütunları: ${yuz.join(',') || '-'}`);
}

/* 4.3 - 4.5 */
{
  const scenesJson = JSON.parse(fs.readFileSync(abs('data/scenes.json'), 'utf8'));
  const a = sahneleriAyir(scenesJson);
  ok('4.3 sinir_deneme kapalı', a.kapali.has('sinir_deneme') && !a.acik.some((s) => s.id === 'sinir_deneme'));
  const icerik = new Content(ROOT);
  ok('4.3 Content: sinir_deneme açık sahne listesinde yok', !icerik.sceneList.some((s) => s.id === 'sinir_deneme') && icerik.denemeSahne === '',
    `denemeSahne="${icerik.denemeSahne}"`);

  const MESAJ = 'DENEME_SAHNE=darkwood: data/scenes.json\'da "deneme": true olan bir sahne değil';
  const yanlis = sahneleriAyir(scenesJson, { denemeSahne: 'darkwood' });
  ok('4.4 deneme olmayan sahne: Türkçe hata', yanlis.hatalar[0] === MESAJ && yanlis.kapali.has('darkwood'), JSON.stringify(yanlis.hatalar));
  let atti = '';
  try { new Content(ROOT, { denemeSahne: 'darkwood' }); } catch (e) { atti = e.message; }
  ok('4.4 Content yanlış DENEME_SAHNE ile açılmaz', atti.includes(MESAJ), atti.split('\n')[0]);

  const dogru = sahneleriAyir(scenesJson, { denemeSahne: 'sinir_deneme' });
  ok('4.5 DENEME_SAHNE=sinir_deneme: açık listede, kapalıda yok, hata yok',
    !dogru.kapali.has('sinir_deneme') && dogru.acik.some((s) => s.id === 'sinir_deneme') && dogru.hatalar.length === 0
    && dogru.kapali.has('darkwood'), JSON.stringify(dogru.hatalar));
  const acik = new Content(ROOT, { denemeSahne: 'sinir_deneme' });
  ok('4.5 Content: denemeSahne dolu, sahne listesinde', acik.denemeSahne === 'sinir_deneme' && acik.sceneList.some((s) => s.id === 'sinir_deneme')
    && acik.defaultScene().id === 'meadowbrook', `"${acik.denemeSahne}" varsayılan ${acik.defaultScene().id}`);
  ok('4.5 deneme sahnesi kapalı işaretsizse hata', sahneleriAyir({ scenes: [{ id: 'd', deneme: true }] }).hatalar
    .some((h) => h.includes('deneme sahnesi "d"')));
}

/* 4.6 */
{
  const deneme = { id: 'sinir_deneme', startPoint: { x: 520, y: 328 } };
  const mb = { id: 'meadowbrook', startPoint: { x: 40, y: 40 }, map: { inBounds: () => true, rectBlocked: () => false } };
  const dunya = (denemeSahne, ...sahneler) => ({
    content: { denemeSahne }, scenes: new Map(sahneler.map((s) => [s.id, s])), defaultScene: () => mb,
  });
  const y = girisYeri(dunya('sinir_deneme', mb, deneme), { scene_id: 'meadowbrook', x: 100, y: 100 });
  ok('4.6 deneme sahnesi yüklüyse giriş onun başlangıcına', y.scene === deneme && y.x === 520 && y.y === 328 && y.neden === 'deneme' && y.duzeltildi,
    `${y.scene.id} ${y.x},${y.y} ${y.neden}`);
  const y2 = girisYeri(dunya('', mb), { scene_id: 'meadowbrook', x: 100, y: 100 });
  ok('4.6 DENEME_SAHNE yokken giriş değişmez', y2.scene === mb && !y2.duzeltildi && y2.neden === '', `${y2.neden}`);
  const y3 = girisYeri(dunya('', mb), { scene_id: 'sinir_deneme', x: 100, y: 100 });
  ok('4.6 deneme sahnesinde kalan karakter normal sunucuda varsayılana', y3.scene === mb && y3.neden === 'kapali', `${y3.neden}`);
}

/* 4.7 */
ok('4.7 sunucu DENEME_SAHNE ortam değişkenini Content\'e verir',
  /new Content\(ROOT, \{ denemeSahne: process\.env\.DENEME_SAHNE \|\| '' \}\)/.test(fs.readFileSync(abs('server/index.js'), 'utf8')));

{
  const asil = JSON.parse(fs.readFileSync(abs('config/server.config.json'), 'utf8')).db.file;
  /** Sunucunun acilista gordugu iki deger: ortam (env dosyasindaki gibi) ve config. */
  const uyari = (env) => denemeDbUyarisi({ denemeSahne: env.DENEME_SAHNE, dosya: env.DB_FILE || asil, asil, kok: ROOT });
  const envDosyasi = (rel) => Object.fromEntries(fs.readFileSync(abs(rel), 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  const D = 'sinir_deneme', ayni = [{ DENEME_SAHNE: D }, { DENEME_SAHNE: D, DB_FILE: asil }, { DENEME_SAHNE: D, DB_FILE: `./config/../${asil}` }, { DENEME_SAHNE: D, DB_FILE: abs(asil) }].map(uyari);
  const UYARI = `[deneme] UYARI: DENEME_SAHNE açık ama veritabanı asıl oyununki (${asil}). Giren her karakter deneme sahnesine konur ve orada kaydedilir. DB_FILE ile ayrı bir dosya verin (örnek: config/dunya-deneme.env).`;
  ok('4.7 deneme sahnesi asıl veritabanıyla: tek satır Türkçe uyarı, dosya adı ve çözümüyle', ayni.every((u) => u === UYARI), ayni[0]);
  const sessiz = [{}, { DB_FILE: asil }, { DENEME_SAHNE: '' }, { DENEME_SAHNE: D, DB_FILE: 'data/db/baska.sqlite' }, envDosyasi('config/dunya-deneme.env'), envDosyasi('config/dunya-deneme-gece.env')];
  ok('4.7 normal oyunda, ayrı veritabanında ve iki deneme ayar dosyasıyla uyarı yok', sessiz.every((e) => uyari(e) === '') && sessiz.slice(-2).every((e) => e.DB_FILE && !('DENEME_SAHNE' in e)), sessiz.map(uyari).filter(Boolean).join(' | '));
  ok('4.7 uyarı veritabanı açılmadan önce yazılır', /const dbUyarisi = denemeDbUyarisi\(\{ denemeSahne: process\.env\.DENEME_SAHNE, dosya: DB_FILE, asil: config\.db\.file, kok: ROOT \}\);\s*if \(dbUyarisi\) console\.warn\(dbUyarisi\);\s*openDatabase\(DB_FILE, ROOT\)/.test(fs.readFileSync(abs('server/index.js'), 'utf8')));
}

/* 4.8 */
{
  const URETEC = 'tools/gen-sinir-deneme.js';
  if (!fs.existsSync(abs(URETEC)) || !fs.existsSync(abs(DENEME))) {
    ok('4.8 üretici var', false, `${URETEC} ya da ${DENEME} yok`);
  } else {
    const once = fs.statSync(abs(DENEME)).mtimeMs;
    const cikti = execSync(`node ${URETEC}`, { cwd: ROOT, encoding: 'utf8' });
    ok('4.8 üretici --force olmadan yazmaz', cikti.includes('atland') && fs.statSync(abs(DENEME)).mtimeMs === once, cikti.trim());
    ok('4.8 üreticide Math.random yok', !fs.readFileSync(abs(URETEC), 'utf8').includes('Math.random'));
  }
}

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
