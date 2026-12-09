/**
 * HARITA SUSLERI - paylasilan nesne cozumu (shared/nesne.js) ve nesneden isik.
 *
 * Tiled'daki 'nesneler' katmani karo-nesnelerini ayak noktasina, ruzgar
 * karesine, siralama anahtarina ve isige cevirir. Sunucu (isik) ve istemci
 * (cizim) ayni sonucu gormeli. Sunucu gerektirmez; harita bellekte kurulur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { lightsFromMap } from '../shared/light.js';
import {
  NESNE, nesneleriCoz, parseTaban, ruzgar, salla, nesneKaresi, siraAnahtari,
  cizimKutusu, kutuGorunur, solukMu, tabanHucreleri, fazOf,
  kaynakKaresi, kaynakKutusu, izgaraKur, izgaradanGorunur,
} from '../shared/nesne.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lightData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lights.json'), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* --- FIKSTUR ------------------------------------------------------------- */
const props = (o) => Object.entries(o).map(([name, value]) => ({
  name, value, type: typeof value === 'number' ? 'int' : typeof value === 'boolean' ? 'bool' : 'string',
}));
const defs = {
  '../tilesets/nesne.tsj': {
    name: 'meadow_nesne', tilecount: 3,
    tiles: [
      { id: 0, type: 'kulube', image: '../sprites/dunya/kulube.png', imagewidth: 88, imageheight: 92,
        properties: props({ kare: 1, derinlik: 8, soluk: true, taban: '-34,-34,68,27' }) },
      { id: 1, type: 'fener', image: '../sprites/dunya/fener.png', imagewidth: 8, imageheight: 40,
        properties: props({ isik: 'lantern', isikY: 32 }) },
      { id: 2, type: 'resimsiz' }, // resmi yok
    ],
  },
};
const json = {
  type: 'map', width: 4, height: 4, tilewidth: 16, tileheight: 16,
  tilesets: [{ firstgid: 300, source: '../tilesets/nesne.tsj' }],
  layers: [
    { name: 'nesneler', type: 'objectgroup', objects: [
      { id: 10, name: '', x: 100, y: 200, width: 88, height: 92, gid: 300, properties: props({ derinlik: 3 }) },
      { id: 11, name: '', x: 100, y: 200, width: 88, height: 92, gid: 300 + 0x80000000 },
      { id: 12, name: '', x: 5, y: 5, point: true },
      { id: 13, name: '', x: 60, y: 90, width: 8, height: 40, gid: 301 },
      { id: 14, name: '', x: 70, y: 90, width: 8, height: 8, gid: 302 },
    ] },
    { name: 'lights', type: 'objectgroup', objects: [
      { id: 20, name: 'torch', type: 'torch', x: 30, y: 40, point: true },
    ] },
  ],
};
const harita = new TiledMap(json, 'assets/maps/x.tmj', { tilesetDefs: defs });

const eskiWarn = console.warn;
let uyariSayisi = 0;
console.warn = () => { uyariSayisi++; };
let liste;
try { liste = nesneleriCoz(harita); } finally { console.warn = eskiWarn; }

const duz = liste.find((v) => v.id === 10);
const ayna = liste.find((v) => v.id === 11);
const fener = liste.find((v) => v.id === 13);
const n = duz;

/* --- TESTLER -------------------------------------------------------------- */
ok('4.0 sahte entity turu', NESNE === 'nesne');
ok('4.1 ayak noktasi alt-orta', n.x === 100 + 44 && n.y === 200 && n.w === 88 && n.h === 92);
ok('4.2 dosya assets/sprites altindan', n.dosya === 'dunya/kulube.png', n.dosya);
ok('4.3 aynalama korunur, ayak ayni', ayna.flipX === true && duz.flipX === false && ayna.x === duz.x && ayna.y === duz.y);
ok('4.4 karosu/resmi olmayan nesne atlanir, digerleri kalir', liste.length === 3 && uyariSayisi === 2,
  `${liste.length} nesne, ${uyariSayisi} uyari`);
ok('4.5 nesne ozelligi karoyu ezer', n.derinlik === 3 && ayna.derinlik === 8 && n.kareMs === 200 && n.rx === 0);

const a3 = { x: 0, faz: 0, sallan: 'agac', kare: 3 };
ok('4.6 ruzgar karesi', nesneKaresi(a3, 0) === 0 && nesneKaresi(a3, 1.2467) === 2 && nesneKaresi(a3, 3.740) === 1
  && nesneKaresi({ kare: 3, kareMs: 200 }, 0.45) === 2 && nesneKaresi({ kare: 1 }, 9) === 0
  && nesneKaresi({ ...a3, flipX: true }, 1.2467) === 1 && nesneKaresi({ ...a3, flipX: true }, 3.740) === 2
  && nesneKaresi({ ...a3, flipX: true }, 0) === 0
  && typeof ruzgar(1, 2, 3) === 'number' && salla(1, 0.5) === 2 && salla(-1, 0.5) === 1 && salla(0, 0.5) === 0);

ok('4.13 aynali 2 kareli sallanmayan nesne zamanla doner, takas yok',
  nesneKaresi({ kare: 2, sallan: '', flipX: true, kareMs: 200, x: 0, faz: 0 }, 0.25) === 1);
ok('4.14 fazOf belirli, nesneleriCoz ayni fazi verir', fazOf(7) === fazOf(7) && liste.every((v) => v.faz === fazOf(v.id)));

const CAM = { x: 0, y: 0, w: 100, h: 100 };
ok('4.7 uzun agac ayagi ekran altindayken gorunur',
  kutuGorunur(cizimKutusu({ x: 50, y: 140, w: 44, h: 56 }), CAM)
  && !kutuGorunur(cizimKutusu({ x: 50, y: 160, w: 44, h: 56 }), CAM));
ok('4.8 siralama anahtari', siraAnahtari({ y: 107, derinlik: 8 }) === 99);

const kul = { x: 120, y: 107, w: 88, h: 92, derinlik: 8, soluk: true };
const kaya = { ...kul, soluk: false };
const oyuncuKutusu = (fx, fy) => ({ x: fx - 8, y: fy - 32, w: 16, h: 32 });
ok('4.9 soluk: arkadaysa evet, ondeyse hayir, soluk degilse hayir',
  solukMu(kul, oyuncuKutusu(120, 90), 90) && !solukMu(kul, oyuncuKutusu(120, 110), 110)
  && !solukMu(kaya, oyuncuKutusu(120, 90), 90));

const beklenen = [[5, 5], [6, 5], [7, 5], [8, 5], [9, 5]];
ok('4.10 taban hucreleri',
  esit(tabanHucreleri({ x: 120, y: 107, tabanPx: parseTaban('-34,-34,68,27') }), beklenen)
  && tabanHucreleri({ x: 40, y: 164, tabanPx: parseTaban('-1,-5,2,4') }).length === 1
  && esit(tabanHucreleri({ x: 1, y: 1, tabanPx: null }), [])
  && parseTaban('a,b') === null && esit(parseTaban('1,2,3,4'), { dx: 1, dy: 2, w: 3, h: 4 }));
// Ayagin 20 px sagina kayik taban (x 110..170); aynali nesnede ayagin soluna (x 70..130) gecer
const kayik = { x: 120, y: 107, tabanPx: parseTaban('-10,-34,60,27') };
ok('4.10b aynali nesnenin tabani ayagin etrafinda aynalanir',
  esit(tabanHucreleri(kayik), [[7, 5], [8, 5], [9, 5], [10, 5]])
  && esit(tabanHucreleri({ ...kayik, flipX: true }), [[4, 5], [5, 5], [6, 5], [7, 5]]),
  JSON.stringify(tabanHucreleri({ ...kayik, flipX: true })));

console.warn = () => {};
let isiklar;
try { isiklar = lightsFromMap(harita, lightData); } finally { console.warn = eskiWarn; }
ok('4.11 isikli nesne isik noktasi uretir', isiklar.some((l) => l.kind === 'lantern' && l.x === fener.x
  && l.y === fener.y - 32 && l.radius === lightData.types.find((t) => t.id === 'lantern').radius && l.id === 13), JSON.stringify(isiklar));
ok('4.12 lights katmani da calisir', isiklar.some((l) => l.kind === 'torch' && l.id === 20));

/* --- KAYNAK AGACI + IZGARA (Gorev 5; plan 4.10-4.14 -> 4.15-4.19) ------------ */
const mese = { kare: 3, sallan: 'agac', ayakPay: 6 };
ok('4.15 bos kaynak ve tek kareli kaynak 0. kare', kaynakKaresi(mese, 'empty', { x: 0, id: 1 }, 3) === 0
  && kaynakKaresi({}, 'full', { x: 0, id: 1 }, 3) === 0);
ok('4.16 kaynak ruzgari nesneyle ayni islev', [0, 0.7, 1.3, 2.9].every((t) =>
  kaynakKaresi(mese, 'full', { x: 200, id: 9 }, t) === nesneKaresi({ kare: 3, sallan: 'agac', x: 200, faz: fazOf(9) }, t)));
ok('4.17 serit kutusu kare genisliginde, pay iki halde ayni', esit(kaynakKutusu(mese, 'full', 120, 56), { w: 40, h: 56, pay: 6 })
  && kaynakKutusu(mese, 'empty', 32, 20).w === 32 && kaynakKutusu(mese, 'empty', 32, 20).pay === 6);
const buyuk = { x: 300, y: 600, w: 400, h: 300 };
const uzak = { x: 5000, y: 5000, w: 40, h: 40 };
ok('4.18 izgara: buyuk nesne degdigi her hucrede, sonuc tekil', (() => {
  const g = izgaraKur([buyuk], 256); const v = izgaradanGorunur(g, { x: 0, y: 0, w: 1024, h: 768 }, 8);
  return g.size >= 2 && v.length === 1; })());
ok('4.19 izgara: kamera disindaki nesne donmez',
  !izgaradanGorunur(izgaraKur([uzak]), { x: 0, y: 0, w: 1024, h: 768 }, 8).length);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
