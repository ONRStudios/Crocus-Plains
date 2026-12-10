/**
 * CANLI KATMANI - elips ve cizgi ayristirma, adlar, Turkce uyarilar.
 * Bellekte kurulan kucuk haritalarla GERCEK okuyucu (shared/canliKatman.js)
 * ve parseObject surulur; sunucu gerekmez.
 */
import { TiledMap } from '../shared/tiledMap.js';
import { CANLI_ADLARI, canliSekilleri, cizgiNoktasi } from '../shared/canliKatman.js';
import { hash } from '../shared/nesne.js';

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const yakin = (a, b) => Math.abs(a - b) < 1e-6;

console.log('=== CANLI KATMANI ===\n');

const ozellik = (name, value) => ({ name, type: Number.isInteger(value) ? 'int' : 'float', value });
const nesne = (id, name, x, y, w, h, ek = {}) => ({
  id, name, type: '', x, y, width: w, height: h, rotation: 0, visible: true, ...ek,
});
/** Yalniz `canli` katmani olan, 4x4 karoluk bos harita. */
function haritaKur(nesneler) {
  const bosKatman = (id, name) => ({ id, name, type: 'tilelayer', width: 4, height: 4, data: new Array(16).fill(0) });
  const layers = [bosKatman(1, 'cim'), bosKatman(3, 'collision')];
  if (nesneler) layers.push({ id: 2, name: 'canli', type: 'objectgroup', objects: nesneler });
  return new TiledMap({ type: 'map', width: 4, height: 4, tilewidth: 16, tileheight: 16, tilesets: [], layers }, 'assets/maps/x.tmj');
}

/* --- parseObject ---------------------------------------------------------- */
const m1 = haritaKur([
  nesne(1, 'balik', 10, 20, 40, 20, { ellipse: true }),
  nesne(2, 'dere', 100, 150, 0, 0, { polyline: [{ x: 0, y: 0 }, { x: 10, y: 55 }, { x: 10, y: 100 }] }),
  nesne(3, 'kus_alani', 0, 0, 32, 32),
  nesne(4, 'ordek_yolu', 5, 6, 0, 0, { point: true }),
]);
const [e, c, r, p] = m1.objectLayers.canli;
ok('3.1 elips nesnesi ellipse=true, olcu korunur', e.ellipse === true && e.width === 40 && e.height === 20);
ok('3.2 cizgi noktalari mutlak dunya pikseli', c.polyline.length === 3 && c.polyline[1].x === 110 && c.polyline[1].y === 205);
ok('3.3 dikdortgen ve nokta degismez', r.ellipse === false && r.polyline === null && p.point === true);

/* --- okuyucu -------------------------------------------------------------- */
const bos = canliSekilleri(haritaKur(null));
ok('3.4 canli katmani yoksa bos sonuc, uyari yok',
  bos.ordekYollari.length === 0 && bos.baliklar.length === 0 && bos.dereler.length === 0
  && bos.kusAlanlari.length === 0 && bos.uyarilar.length === 0);

const u = canliSekilleri(haritaKur([
  nesne(9, 'kurt', 0, 0, 16, 16),
  nesne(8, 'balik', 0, 0, 0, 0),
  nesne(10, 'balik', 32, 16, 40, 20, { ellipse: true }),
]));
ok('3.5 bilinmeyen ad ve boyutsuz nesne Turkce uyariyla atlanir',
  u.uyarilar.includes('canli katmanı: "kurt" (nesne 9) tanınmıyor, yok sayıldı (geçerli adlar: ordek_yolu, balik, dere, kus_alani)')
  && u.uyarilar.includes('canli katmanı: "balik" (nesne 8) boyutsuz, yok sayıldı')
  && u.baliklar.length === 1 && u.uyarilar.length === 2, u.uyarilar.join(' | '));

const d = canliSekilleri(haritaKur([
  nesne(5, 'dere', 0, 0, 64, 32),
  nesne(6, 'ordek_yolu', 16, 16, 64, 32, { ellipse: true }),
]));
ok('3.6 dikdortgen dere uyari verir, ordek yolu yine calisir', d.dereler.length === 0
  && d.uyarilar.includes('canli katmanı: "dere" (nesne 5) çizgi (polyline) olmalı, yok sayıldı') && d.ordekYollari.length === 1);

const o = canliSekilleri(haritaKur([
  nesne(1, 'ordek_yolu', 0, 0, 40, 20, { ellipse: true, properties: [ozellik('hiz', -0.2)] }),
  nesne(2, 'kus_alani', 0, 0, 32, 32, { properties: [ozellik('sayi', 5)] }),
]));
const v = canliSekilleri(haritaKur([
  nesne(1, 'ordek_yolu', 0, 0, 40, 20, { ellipse: true }),
  nesne(2, 'kus_alani', 0, 0, 32, 32),
  nesne(3, 'balik', 0, 0, 20, 10, { ellipse: true }),
]));
const b = v.baliklar[0];
ok('3.7 hiz ve sayi ozellikleri okunur, yoksa varsayilan', o.ordekYollari[0].hiz === -0.2 && o.kusAlanlari[0].sayi === 5
  && v.ordekYollari[0].hiz === 0.13 && v.kusAlanlari[0].sayi === 3
  && b.hiz === 0.35 * (hash(3) < 0.5 ? -1 : 1), `balik hizi ${b.hiz}`);

const el = v.ordekYollari[0];
ok('3.7b elips sinir kutusundan: merkez, yaricap, faz kimlikten',
  el.cx === 20 && el.cy === 10 && el.rx === 20 && el.ry === 10 && el.id === 1 && el.faz > 0 && el.faz < 2 * Math.PI
  && CANLI_ADLARI.join() === 'ordek_yolu,balik,dere,kus_alani');

const cz = canliSekilleri(haritaKur([
  nesne(7, 'dere', 100, 100, 0, 0, { polyline: [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }] }),
])).dereler[0];
const n = {};
const don = cizgiNoktasi(cz, 50, n);
ok('3.8 cizgiNoktasi boy boyunca ilerler, yon birim', don === n && yakin(n.x, 100) && yakin(n.y, 150) && yakin(Math.hypot(n.dx, n.dy), 1)
  && yakin(cizgiNoktasi(cz, 1e9, {}).y, 200));
ok('3.8b boy, birikim, ikinci kesit yonu, negatif d basa kirpilir',
  cz.boy === 200 && cz.birikim.length === 3 && cz.birikim[0] === 0 && cz.birikim[1] === 100 && cz.birikim[2] === 200
  && (cizgiNoktasi(cz, 150, n), yakin(n.x, 150) && yakin(n.y, 200) && yakin(n.dx, 1) && yakin(n.dy, 0))
  && (cizgiNoktasi(cz, -5, n), yakin(n.x, 100) && yakin(n.y, 100)));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
