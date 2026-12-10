/**
 * tools/gen-meadowbrook.js
 * ---------------------------------------------------------------------------
 * Yeni Meadowbrook: assets/maps/meadowbrook.tmj (64x48 karo, uretec: meadow-v2).
 * Yerlesim, sayilar ve kose haritasi tools/dunya/meadowbrookTarif.js'te; bu
 * dosya yalniz Tiled JSON'unu kurar:
 *
 *   zemin   : cim, acik_cim, yol, kum, su, derin (kose haritasindan Wang karolari)
 *   nesneler: binalar (tek parca karo-nesnesi), susler, kopru, cit, bariyer
 *   spawns  : karo-nesnesi (meadow_spawn seti; kind ve ayakPay karodan)
 *   canli   : ordek yolu, balik, dere, kus alani (CANLI_YERLERI; 3. alt parca)
 *   zones   : player_start, town_safe_zone, door_* ve from_indoor_* noktalari
 *   stalls / buildings : pazar tezgahlari, kiralik tabelalari
 *   lights  : bos (fenerler nesneden isik verir)
 *   collision_elle bos; collision_oto su ve nesne tabanlarindan hesaplanir
 *
 * GUVENLIK:
 *   - Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:meadowbrook:force
 *   - Harita 'devredildi: true' ozelligi tasiyorsa (kullanici artik Tiled'da
 *     duzenliyor) --force ile de yazmaz, cikis 1.
 *   - --hedef <yol>: baska bir dosyaya yazar (yalniz testler icin).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { zeminKatmanlari, carpismaOto } from './dunya/harita.js';
import { GEN, YUK, koseHaritasi, yerlesim, CANLI_YERLERI } from './dunya/meadowbrookTarif.js';
import { devredildiMi } from './dunya/koruma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const REL = 'assets/maps/meadowbrook.tmj';
const abs = (rel) => path.join(ROOT, rel);
const hedefNo = process.argv.indexOf('--hedef');
const HEDEF = hedefNo >= 0 && process.argv[hedefNo + 1] ? path.resolve(process.argv[hedefNo + 1]) : abs(REL);
const gosterilen = hedefNo >= 0 ? HEDEF : REL;

if (fs.existsSync(HEDEF)) {
  if (!FORCE) {
    console.log(`  - atlandi (zaten var): ${gosterilen}`);
    process.exit(0);
  }
  let eski = null;
  try { eski = JSON.parse(fs.readFileSync(HEDEF, 'utf8')); } catch { /* bozuk dosya: ustune yazilabilir */ }
  if (eski && devredildiMi(eski)) {
    console.log(`  ! ${gosterilen}: harita devredildi (devredildi: true) - üreteç --force ile de yazmıyor. `
      + 'Değişiklik için Tiled\'ı kullan; yeniden üretmek istiyorsan önce Tiled\'da bu özelliği sil.');
    process.exit(1);
  }
}

/* --- karo setleri: firstgid = onceki firstgid + (onceki en buyuk id + 1) --- */
const SETLER = [
  ['meadow_zemin', '../tilesets/meadow_zemin.tsj'],
  ['meadow_nesne', '../tilesets/meadow_nesne.tsj'],
  ['meadow_engel', '../tilesets/meadow_engel.tsj'],
  ['meadow_spawn', '../tilesets/meadow_spawn.tsj'],
];
const tsj = {};
const tilesets = [];
const ilkGid = {};
let siradaki = 1;
for (const [ad, source] of SETLER) {
  const def = JSON.parse(fs.readFileSync(abs(`assets/tilesets/${path.basename(source)}`), 'utf8'));
  tsj[ad] = def;
  ilkGid[ad] = siradaki;
  tilesets.push({ firstgid: siradaki, source });
  const enBuyuk = Math.max(def.tilecount - 1, ...(def.tiles || []).map((t) => t.id));
  siradaki += enBuyuk + 1;
}

/** Bir setin karolari: ad (type) -> { gid, w, h, props }. */
function karolar(set) {
  const m = new Map();
  for (const t of tsj[set].tiles) {
    const props = Object.fromEntries((t.properties || []).map((q) => [q.name, q.value]));
    m.set(t.type, { gid: ilkGid[set] + t.id, w: t.width ?? t.imagewidth, h: t.height ?? t.imageheight, props });
  }
  return m;
}
const nesneKarosu = karolar('meadow_nesne');
const spawnKarosu = karolar('meadow_spawn');
const karo = (ad) => {
  const k = nesneKarosu.get(ad);
  if (!k) throw new Error(`meadow_nesne'de '${ad}' karosu yok`);
  return k;
};

const y = yerlesim(karo);

let sonNesneId = 0;
const yeniId = () => ++sonNesneId;
const ozellik = (name, value) => ({
  name, type: typeof value === 'boolean' ? 'bool' : Number.isInteger(value) ? 'int' : typeof value === 'number' ? 'float' : 'string', value,
});

/** Ayak noktasindan karo-nesnesi (x = sol kenar, y = alt kenar). */
const karoNesnesi = (k, ayakX, altY, name = '') => ({
  id: yeniId(), gid: k.gid, x: ayakX - k.w / 2, y: altY, width: k.w, height: k.h,
  rotation: 0, visible: true, name, type: '',
});
/** Nokta nesnesi. */
const nokta = (name, type, x, yy, props) => ({
  id: yeniId(), name, type, point: true, x, y: yy, width: 0, height: 0, rotation: 0, visible: true,
  properties: Object.entries(props).map(([k, v]) => ozellik(k, v)),
});

/* --- nesneler: binalar, sonra susler --- */
const nesneler = [
  ...y.binalar.map((b) => karoNesnesi(karo(b.ad), b.x, b.y)),
  ...y.susler.map((s) => karoNesnesi(karo(s.ad), s.x, s.y)),
];

/* --- spawnlar: karonun alt kenari = ayak + ayakPay --- */
const spawnlar = y.spawnlar.map((s) => {
  const k = spawnKarosu.get(s.kind);
  if (!k) throw new Error(`meadow_spawn'da '${s.kind}' karosu yok - npm run gen:spawn:force`);
  return karoNesnesi(k, s.x, s.y + (Number(k.props.ayakPay) || 0));
});

/* --- zonlar --- */
const zonlar = [
  nokta('player_start', 'zone', y.baslangic.x, y.baslangic.y, { kind: 'player_start' }),
  {
    id: yeniId(), name: 'town_safe_zone', type: 'zone', point: false, x: y.guvenli.x, y: y.guvenli.y,
    width: y.guvenli.w, height: y.guvenli.h, rotation: 0, visible: true, properties: [ozellik('kind', 'safe')],
  },
];
for (const k of y.kapilar) {
  zonlar.push(nokta(k.ad, 'zone', k.x, k.y, {
    kind: 'door', building: k.bina, to: `indoor_${k.bina}`, toEntry: 'from_outside', mode: 'use', label: k.etiket,
  }));
  const g = y.girisler.find((e) => e.ad === `from_indoor_${k.bina}`);
  zonlar.push(nokta(g.ad, 'zone', g.x, g.y, { kind: 'entry', facing: 'down' }));
}
const tezgahlar = y.tezgahlar.map((t) => nokta(t.ad, 'stall', t.x, t.y, { facing: t.yon }));
const kiraliklar = y.kiraliklar.map((r) => nokta(r.ad, 'building', r.x, r.y, {
  indoor: `indoor_${r.bina}`, tier: r.tier, plot: `indoor_${r.bina}_floor`, label: r.etiket,
}));

/* --- canli: ordek yolu, balik (elips), dere (cizgi), kus alani (dikdortgen).
 * Kimlikleri en sona verilir: diger katmanlarin nesne kimlikleri degismez. --- */
const canliNesneleri = CANLI_YERLERI.map((c) => {
  const temel = { id: yeniId(), name: c.ad, type: '', rotation: 0, visible: true };
  if (c.sekil === 'elips') {
    return {
      ...temel, ellipse: true, x: c.cx - c.rx, y: c.cy - c.ry, width: c.rx * 2, height: c.ry * 2,
      properties: [ozellik('hiz', c.hiz)],
    };
  }
  if (c.sekil === 'cizgi') {
    const [ilk] = c.noktalar;
    return {
      ...temel, x: ilk.x, y: ilk.y, width: 0, height: 0,
      polyline: c.noktalar.map((p) => ({ x: p.x - ilk.x, y: p.y - ilk.y })),
    };
  }
  return { ...temel, x: c.x, y: c.y, width: c.w, height: c.h, properties: [ozellik('sayi', c.sayi)] };
});

/* --- katmanlar --- */
let katmanNo = 0;
const zemin = zeminKatmanlari(koseHaritasi(), ilkGid.meadow_zemin);
const karoKatman = (name, data, ek = {}) => ({
  id: ++katmanNo, name, type: 'tilelayer', width: GEN, height: YUK, x: 0, y: 0, opacity: 1, visible: true, data, ...ek,
});
const nesneKatman = (name, objects) => ({
  id: ++katmanNo, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects,
});
const CARPISMA = [ozellik('collision', true)];
const bos = () => new Array(GEN * YUK).fill(0);

const tmj = {
  compressionlevel: -1, height: YUK, width: GEN, infinite: false, orientation: 'orthogonal',
  renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
  tilewidth: 16, tileheight: 16, nextlayerid: 0, nextobjectid: 0, backgroundcolor: '#1a2b1e',
  properties: [
    ozellik('sceneId', 'meadowbrook'), ozellik('displayName', 'Meadowbrook'),
    ozellik('ambient', 'meadow'), ozellik('uretec', 'meadow-v2'),
  ],
  tilesets,
  layers: [
    karoKatman('cim', zemin.cim),
    karoKatman('acik_cim', zemin.acik_cim),
    karoKatman('yol', zemin.yol),
    karoKatman('kum', zemin.kum),
    karoKatman('su', zemin.su),
    karoKatman('derin', zemin.derin),
    nesneKatman('nesneler', nesneler),
    nesneKatman('spawns', spawnlar),
    nesneKatman('canli', canliNesneleri),
    nesneKatman('zones', zonlar),
    nesneKatman('stalls', tezgahlar),
    nesneKatman('buildings', kiraliklar),
    nesneKatman('lights', []),
    karoKatman('collision_elle', bos(), { visible: false, properties: CARPISMA }),
    karoKatman('collision_oto', bos(), { visible: false, properties: CARPISMA }),
  ],
};
tmj.nextlayerid = katmanNo + 1;
tmj.nextobjectid = sonNesneId + 1;

/* collision_oto: haritayi bir kez kurup (bos carpismayla) su ve nesnelerden hesapla.
 * Karo setleri her zaman gercek harita yolundan cozulur (--hedef baska klasorde olabilir). */
const harita = new TiledMap(tmj, REL, { tilesetDefs: readTilesetDefs(tmj, abs(REL)) });
const uyarilar = [];
tmj.layers.find((l) => l.name === 'collision_oto').data = carpismaOto(tmj, harita, uyarilar);
for (const u of uyarilar) console.log(`  ! nesne ${u.id} (${u.ad}): bilinmeyen engel türü "${u.engel}" - çarpışma yazılmadı`);

fs.mkdirSync(path.dirname(HEDEF), { recursive: true });
fs.writeFileSync(HEDEF, `${JSON.stringify(tmj)}\n`, 'utf8');
console.log(`  + yazildi: ${gosterilen} (${nesneler.length} nesne, ${spawnlar.length} spawn, ${zonlar.length} zon)`);
