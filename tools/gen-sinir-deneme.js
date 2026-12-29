/**
 * tools/gen-sinir-deneme.js
 * ---------------------------------------------------------------------------
 * Sinir fircalarinin deneme haritasi assets/maps/sinir_deneme.tmj (64x40 karo).
 * Normal oyunda KAPALI sahne (data/scenes.json "kapali": true, "deneme": true);
 * yalniz DENEME_SAHNE=sinir_deneme ile baslatilan sunucuda acilir, her giris buraya
 * duser (docs/CONTENT.md bolum 48). Kullanici fircalari Tiled'da burada dener.
 *
 *   bati      : derin su bandi, kumlu kiyi
 *   kuzey     : orman bandi; ortasinda (karo 28-31) yol ve harita kenarinda
 *               gate_meadowbrook yurume gecidi (toEntry yok: Meadowbrook baslangici)
 *   dogu      : ucurum bandi (kose satiri 0-32); guney yuzu 32. karo satirinda =
 *               chunk siniri (uzun karo ust chunk'a tasar)
 *   guneydogu : ucurumun dibinde kaya yigini
 *   guney     : orman bandi
 *   player_start karo (32, 20); iki fener (gece isigi sinirda kesiliyor mu)
 *
 * Kose haritasi: g cim, a acik cim, p yol, s kum, w sig su, d derin su (zemin,
 * tools/dunya/harita.js zeminKatmanlari) ve o orman, u ucurum, k kaya (sinir;
 * zemin icin cim sayilir). Bantlar koselerde ust uste biner, kosede tek harf
 * kalir: ucurum > kaya > orman > su > yol > cim. Sinir karosu sinirHucresi ile
 * (onizlemeyle ayni kural). Bantlarin ic kenari hash dalgasiyla kivrik (cetvel
 * gibi duz kenar 16 px'te tekrar eder); her bant en az 4 karo kalin (3'ten ince
 * bantta agac / yuz cimin ustunde havada kalir).
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:sinir-deneme:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { zeminKatmanlari, carpismaOto } from './dunya/harita.js';
import { gurultu } from './dunya/firca.js';
import { sinirId } from './dunya/sinirDuzen.js';
import { sinirHucresi } from './dunya/sinir.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const REL = 'assets/maps/sinir_deneme.tmj';
const abs = (rel) => path.join(ROOT, rel);

if (fs.existsSync(abs(REL)) && !FORCE) {
  console.log(`  - atlandi (zaten var): ${REL}`);
  process.exit(0);
}

const GEN = 64, YUK = 40, K = 16;

/* --- karo setleri: firstgid = onceki firstgid + (onceki en buyuk id + 1) ---
 * sinir_zemin en sonda: kullanici Meadowbrook'a eklerken de sona eklenir. */
const SETLER = [
  ['meadow_zemin', '../tilesets/meadow_zemin.tsj'],
  ['meadow_nesne', '../tilesets/meadow_nesne.tsj'],
  ['meadow_engel', '../tilesets/meadow_engel.tsj'],
  ['sinir_zemin', '../tilesets/sinir_zemin.tsj'],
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
const firstgid = Object.fromEntries(SETLER.map(([ad], i) => [ad, tilesets[i].firstgid]));

/* --- kose haritasi (YUK+1 x GEN+1) ----------------------------------------- */
// Kivrik kenar: iki olcekli hash gurultusu (yaklasik -1.5..1.5), karo cinsinden sapma
const dalga = (i, tohum) => (gurultu(i, 0, 120, 6, tohum) - 0.5) * 2 + (gurultu(i, 0, 120, 3, tohum + 7) - 0.5);
const sapma = (i, tohum, genlik) => Math.round(dalga(i, tohum) * genlik);

const YOL_ACIKLIK = [28, 32];   // kuzey bandinda bos kose sutunlari: karo 28-31 yurunur
const YUZ_SATIRI = 32;          // ucurumun son kose satiri: guney yuzu bu karo satirinda (chunk siniri)
const kuzey = (kx) => Math.max(4, 6 + sapma(kx, 11, 1.4));              // kuzey orman: ky <= kuzey
const guney = (kx) => Math.max(kx >= 46 ? 36 : 33, 34 + sapma(kx, 37, 1.4));   // guney orman: ky >= guney (ucurum yuzunun onunde 2 karo yol)
const dogu = (ky) => 53 + sapma(ky, 23, 2.2);                           // ucurum: kx >= dogu, ky <= YUZ_SATIRI
// Kaya yigini: dogu kenarda yuzun bir satir altindan baslar, batiya dogru alcalir
const kayaUst = (kx) => (kx >= 60 ? 34 : 34 + Math.max(0, Math.round((60 - kx) ** 2 / 12 + dalga(kx, 31) * 0.8)));
const derinKenar = (ky) => Math.max(2, 3 + sapma(ky, 41, 1.2));        // derin su: kx <= derinKenar
const kumKenar = (ky) => derinKenar(ky) + 4 + sapma(ky, 43, 0.7);       // iki sira sig su, sonra kum
const yolUst = Math.max(kuzey(YOL_ACIKLIK[0] - 1), kuzey(YOL_ACIKLIK[1] + 1)) + 1;
const yolOrta = (ky) => (ky <= yolUst ? 30 : 30 + sapma(ky, 53, 1.2));
const yolda = (kx, ky) => (ky <= 19 && Math.abs(kx - yolOrta(ky)) <= 1)
  || ((kx - 31) / 3.5) ** 2 + ((ky - 21) / 2.5) ** 2 <= 1;              // baslangicta kucuk meydan

const kose = Array.from({ length: YUK + 1 }, (_, ky) => Array.from({ length: GEN + 1 }, (_, kx) => {
  if (ky <= YUZ_SATIRI && kx >= dogu(ky)) return 'u';
  if (ky >= kayaUst(kx)) return 'k';
  if (ky >= guney(kx)) return 'o';
  // Kuzey orman ucuruma bir kose sutunu bosluk birakip dayanir: iki yan profil gorunur, aradaki iki
  // hucrenin ikisi de 2 sinir koseli (kati). Ust uste binseydi ucurum hucreyi alir, orman duz kesilirdi.
  if (ky <= kuzey(kx) && (kx < YOL_ACIKLIK[0] || kx > YOL_ACIKLIK[1]) && kx < dogu(ky) - 1) return 'o';
  if (kx <= derinKenar(ky)) return 'd';
  if (kx <= derinKenar(ky) + 2) return 'w';
  if (kx <= kumKenar(ky)) return 's';
  if (yolda(kx, ky)) return 'p';
  if (gurultu(kx, ky, 64, 8, 17) > 0.58) return 'a';
  return 'g';
}));

/* --- karo katmanlari --- */
const zemin = zeminKatmanlari(kose, firstgid.meadow_zemin);
const sinir = [];
for (let ty = 0; ty < YUK; ty++) {
  for (let tx = 0; tx < GEN; tx++) {
    const h = sinirHucresi([kose[ty][tx], kose[ty][tx + 1], kose[ty + 1][tx], kose[ty + 1][tx + 1]], tx, ty);
    sinir.push(h ? firstgid.sinir_zemin + sinirId(h.set, h.bit, h.cesit) : 0);
  }
}

/* --- nesneler: iki fener (ayak noktasi; meadow_nesne karo-nesnesi) --- */
let sonNesneId = 0;
const yeniId = () => ++sonNesneId;
const fenerKaro = tsj.meadow_nesne.tiles.find((t) => t.type === 'fener');
if (!fenerKaro) throw new Error("meadow_nesne'de 'fener' karosu yok");
const fenerW = fenerKaro.width ?? fenerKaro.imagewidth, fenerH = fenerKaro.height ?? fenerKaro.imageheight;
/** (tx, ty) karesinin alt-ortasinda ayak; tabani o kareye duser. */
const fener = (tx, ty) => ({
  id: yeniId(), gid: firstgid.meadow_nesne + fenerKaro.id, x: tx * K + K / 2 - fenerW / 2, y: ty * K + K,
  width: fenerW, height: fenerH, rotation: 0, visible: true, name: '', type: '',
});
const nesneler = [fener(52, 34), fener(26, 10)];   // ucurum yuzunun onu; yolun bati yani, orman kenari

/* --- bolgeler --- */
const ozellik = (name, value) => ({ name, type: 'string', value });
const zonlar = [
  {
    id: yeniId(), name: 'player_start', type: 'zone', point: true, x: 32 * K + K / 2, y: 20 * K + K / 2,
    width: 0, height: 0, rotation: 0, visible: true, properties: [ozellik('kind', 'player_start')],
  },
  {
    id: yeniId(), name: 'gate_meadowbrook', type: 'zone', point: false, x: YOL_ACIKLIK[0] * K, y: 0,
    width: (YOL_ACIKLIK[1] - YOL_ACIKLIK[0]) * K, height: 2 * K, rotation: 0, visible: true,
    properties: [ozellik('kind', 'portal'), ozellik('to', 'meadowbrook'), ozellik('mode', 'walk'), ozellik('label', 'Meadowbrook')],
  },
];

/* --- harita --- */
let katmanNo = 0;
const karoKatman = (name, data, ek = {}) => ({
  id: ++katmanNo, name, type: 'tilelayer', width: GEN, height: YUK, x: 0, y: 0, opacity: 1, visible: true, data, ...ek,
});
const nesneKatman = (name, objects) => ({
  id: ++katmanNo, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects,
});
const CARPISMA = [{ name: 'collision', type: 'bool', value: true }];
const bos = () => new Array(GEN * YUK).fill(0);

const tmj = {
  compressionlevel: -1, height: YUK, width: GEN, infinite: false, orientation: 'orthogonal',
  renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
  tilewidth: K, tileheight: K, nextlayerid: 0, nextobjectid: 0,
  properties: [{ name: 'uretec', type: 'string', value: 'sinir-deneme' }],
  tilesets,
  layers: [
    karoKatman('cim', zemin.cim),
    karoKatman('acik_cim', zemin.acik_cim),
    karoKatman('yol', zemin.yol),
    karoKatman('kum', zemin.kum),
    karoKatman('su', zemin.su),
    karoKatman('derin', zemin.derin),
    karoKatman('sinir', sinir),
    nesneKatman('nesneler', nesneler),
    nesneKatman('spawns', []),
    nesneKatman('zones', zonlar),
    nesneKatman('lights', []),
    karoKatman('collision_elle', bos(), { visible: false, properties: CARPISMA }),
    karoKatman('collision_oto', bos(), { visible: false, properties: CARPISMA }),
  ],
};
tmj.nextlayerid = katmanNo + 1;
tmj.nextobjectid = sonNesneId + 1;

/* collision_oto: haritayi bir kez kurup (bos carpismayla) su, sinir ve fenerden hesapla */
const mutlak = abs(REL);
const harita = new TiledMap(tmj, REL, { tilesetDefs: readTilesetDefs(tmj, mutlak) });
tmj.layers.find((l) => l.name === 'collision_oto').data = carpismaOto(tmj, harita);

fs.mkdirSync(path.dirname(mutlak), { recursive: true });
fs.writeFileSync(mutlak, `${JSON.stringify(tmj)}\n`, 'utf8');
console.log(`  + yazildi: ${REL} (${GEN}x${YUK}, ${sinir.filter(Boolean).length} sinir karesi)`);
