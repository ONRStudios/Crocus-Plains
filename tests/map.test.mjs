/**
 * HARITA PANELI (M) - bolge haritasi, kesif sisi ve dunya haritasi testi.
 *
 *   1) SIS      : hucre hesabi, base64 maskesi ve gidis-donus. Sunucu ile
 *                 istemci AYNI dosyayi kullaniyor; bu hesap kayarsa
 *                 "gezdigim yer hala karanlik" olur.
 *   2) RENK     : bolge haritasinin tile renkleri - onizleme araciyla oyunun
 *                 ayni tabloyu okudugu dogrulanir.
 *   3) DUNYA    : cizim yuvasi ve isaret noktalari; yonler haritadaki GERCEK
 *                 gecitlerle tutuyor mu.
 *   4) KALICILIK: acilan yerler veritabani semasinda bir yer buluyor mu.
 *
 * Sunucu gerektirmez.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { FOG_CELL_TILES, FOG_REVEAL_TILES, TILE_SIZE } from '../shared/constants.js';
import { fogGridSize, fogIndexAt, fogCellsAround, encodeFog, decodeFog } from '../shared/fog.js';
import { TILE_COLORS, tileColor, TILE_COLOR_UNKNOWN, NESNE_TABAN_RENGI } from '../shared/tiles.js';
import { bolgeHaritasiPikselleri } from '../shared/bolgeHaritasi.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== HARITA PANELI ===\n');

/* ==========================================================================
 * 1) KESIF SISI
 * ========================================================================== */
console.log('--- kesif sisi ---');

const hub = oku('assets/maps/meadowbrook.tmj');
const grid = fogGridSize(hub.width, hub.height);

ok('1. Izgara haritadan turetiliyor',
  grid.w === Math.ceil(hub.width / FOG_CELL_TILES) && grid.h === Math.ceil(hub.height / FOG_CELL_TILES),
  `${hub.width}x${hub.height} tile -> ${grid.w}x${grid.h} hucre`);

/* Sis TILE basina tutulsaydi 128x128'lik harita 16 384 bit ederdi. Hucre
 * fikrinin tamami bu sayiyi kucultmek - kucultmuyorsa bir sey yanlis. */
ok('2. Hucre sistemi maskeyi kucultuyor',
  grid.w * grid.h <= (hub.width * hub.height) / 8,
  `${grid.w * grid.h} hucre / ${hub.width * hub.height} tile`);

// Ornek nokta: haritanin dogus noktasi (harita olcusu degisse de haritanin icinde kalir)
const dogus = hub.layers.find((l) => l.name === 'zones').objects.find((o) => o.name === 'player_start');
const [PX, PY] = [dogus.x, dogus.y];
const idx = fogIndexAt(PX, PY, TILE_SIZE, grid);
ok('3. Dunya pikselinden hucreye',
  idx === Math.floor(PY / TILE_SIZE / FOG_CELL_TILES) * grid.w + Math.floor(PX / TILE_SIZE / FOG_CELL_TILES),
  `(${PX},${PY}) -> ${idx}`);
ok('4. Harita disi hucre yok', fogIndexAt(-40, 10, TILE_SIZE, grid) === -1
  && fogIndexAt(99999, 10, TILE_SIZE, grid) === -1);

const acilan = fogCellsAround(PX, PY, TILE_SIZE, grid, FOG_REVEAL_TILES);
ok('5. Bir noktanin cevresi aciliyor', acilan.length > 0, `${acilan.length} hucre`);
ok('6. Acilan alan DAIRE (kare degil)',
  acilan.length < Math.pow((FOG_REVEAL_TILES * 2 / FOG_CELL_TILES) + 2, 2),
  `${acilan.length} hucre`);

/* Gorus yaricapi ekranin gordugunden genis olursa harita, gitmedigin yeri
 * acilmis gosterir. Bir chunk'in yarisi makul bir ust sinir. */
ok('7. Gorus yaricapi abartili degil', FOG_REVEAL_TILES <= 16, `${FOG_REVEAL_TILES} tile`);

const kume = new Set(acilan);
const kodlu = encodeFog(kume, grid.w * grid.h);
const cozulmus = decodeFog(kodlu, grid.w * grid.h);
ok('8. Maske gidis-donuste AYNI kaliyor',
  cozulmus.size === kume.size && [...kume].every((i) => cozulmus.has(i)),
  `${kodlu.length} karakter`);
ok('9. Maske dizi gondermekten kucuk',
  kodlu.length < JSON.stringify([...kume]).length * 4,
  `maske ${kodlu.length} / tam dizi ${JSON.stringify([...Array(grid.w * grid.h).keys()]).length}`);

ok('10. Bos maske bos kume dondurur', decodeFog('', grid.w * grid.h).size === 0);
ok('11. Bozuk maske cokmez, sifirdan baslar',
  decodeFog('!!!!bozuk!!!!', grid.w * grid.h) instanceof Set);

/* Harita boyutu degisince eski maske cop gibi cozulmemeli: uzunluk tutmuyorsa bos kume */
ok('11b. Baska boyuttaki harita icin saklanmis maske bos kume doner',
  decodeFog(encodeFog(new Set([1, 5, 700, 9000]), 128 * 128), grid.w * grid.h).size === 0
  && decodeFog(encodeFog(new Set([3]), grid.w * grid.h), grid.w * grid.h).has(3));

/* Tamami acik bir harita: her hucre geri gelmeli (bit sinirlarinda kayma yok) */
const hepsi = new Set([...Array(grid.w * grid.h).keys()]);
const hepsiGeri = decodeFog(encodeFog(hepsi, grid.w * grid.h), grid.w * grid.h);
ok('12. Tamami acik harita eksiksiz geri geliyor', hepsiGeri.size === hepsi.size,
  `${hepsiGeri.size}/${hepsi.size}`);

/* ==========================================================================
 * 2) BOLGE HARITASI RENKLERI
 * ========================================================================== */
console.log('\n--- bolge haritasi ---');

/* Renk tablosu TEK YERDE olmali: onizleme PNG'si (tools/map-preview.js) ile
 * oyundaki harita ayni tabloyu okumazsa, onizlemede dogru gorunup oyunda
 * yanlis gorunen bir harita olur. */
const onizleme = fs.readFileSync(`${ROOT}/tools/map-preview.js`, 'utf8');
ok('13. Onizleme araci paylasilan renk tablosunu kullaniyor',
  onizleme.includes("from '../shared/tiles.js'") && onizleme.includes('tileColor(')
  && !/const C = \{[\s\S]*?grass:/.test(onizleme),
  'kendi tablosu kalmamis');

const panel = fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8');
ok('14. Oyun icindeki harita da paylasilan bolge haritasi hesabini kullaniyor',
  panel.includes("from '/shared/bolgeHaritasi.js'") && panel.includes('bolgeHaritasiPikselleri('));

/* Haritalarda GERCEKTEN kullanilan tile'larin rengi olmali; olmayan tile
 * eflatun cizilir ve haritada goze batar. */
const kullanilan = new Set();
for (const { id } of oku('data/scenes.json').scenes) {
  const json = oku(`assets/maps/${id}.tmj`);
  const m = new TiledMap(json, `assets/maps/${id}.tmj`, {
    tilesetDefs: readTilesetDefs(json, `${ROOT}/assets/maps/${id}.tmj`),
  });
  for (const l of m.tileLayers) for (const g of l.data) if (g) kullanilan.add(m.tileName(g));
}
const renksiz = [...kullanilan].filter((n) => n && !TILE_COLORS[n]);
ok('15. Haritalarda kullanilan her tile\'in bir harita rengi var', renksiz.length === 0,
  renksiz.length ? renksiz.join(', ') : `${kullanilan.size} tile`);
ok('16. Tanimsiz tile eflatun (gozden kacmasin)',
  tileColor('boyle_bir_tile_yok') === TILE_COLOR_UNKNOWN);

/* Kati nesneler (bina, cit) bolge haritasinda gorunmeli: altindaki cimen
 * rengiyle kalirsa kasaba bos bir cayir gibi cizilir. Ayni hesap hem oyunda
 * hem testte (shared/bolgeHaritasi.js) calisir. */
{
  const yol = 'assets/maps/meadowbrook.tmj';
  const json = oku(yol);
  const mb = new TiledMap(json, yol, { tilesetDefs: readTilesetDefs(json, `${ROOT}/${yol}`) });
  const px = bolgeHaritasiPikselleri(mb);
  const kati = nesneleriCoz(mb).filter((n) => n.tabanPx && !n.props.yurunur);
  let toplam = 0, boyali = 0;
  for (const n of kati) for (const [x, y] of tabanHucreleri(n)) {
    if (!mb.inBounds(x, y)) continue;
    toplam++;
    const k = (y * mb.width + x) * 4;
    if (px[k] === NESNE_TABAN_RENGI[0] && px[k + 1] === NESNE_TABAN_RENGI[1] && px[k + 2] === NESNE_TABAN_RENGI[2]) boyali++;
  }
  ok('16b. Bolge haritasi kati nesne tabanlarini boyuyor', toplam > 100 && boyali === toplam, `${boyali}/${toplam} hucre`);
  const kapi = (mb.objectLayers.zones || []).find((z) => z.name === 'door_smithy');
  const kx = Math.floor(kapi.x / 16), ky = Math.floor((kapi.y - 1) / 16);
  // kapinin hemen ustundeki kare binanin duvari: cimen rengi OLMAMALI
  const k0 = ((ky - 1) * mb.width + kx) * 4;
  const cimen = tileColor('cim');
  ok('16c. Demirci binasinin kapi ustu hucresi cimen renginde degil',
    !(px[k0] === cimen[0] && px[k0 + 1] === cimen[1] && px[k0 + 2] === cimen[2]), `(${kx},${ky - 1})`);
}

/* Suyun ustunden gecirenler (kopru, iskele, atlama tasi): M haritasinda yol suda kopuk gorunmesin. */
for (const ad of ['meadowbrook', 'meadowbrook_ovasi']) {
  const yol = `assets/maps/${ad}.tmj`, json = oku(yol);
  const m = new TiledMap(json, yol, { tilesetDefs: readTilesetDefs(json, `${ROOT}/${yol}`) });
  const px = bolgeHaritasiPikselleri(m), su = ['su', 'derin'].map((t) => tileColor(t).join());
  const gecit = nesneleriCoz(m).filter((n) => n.props.yurunur && /kopru|iskele|basamak/.test(n.ad) && n.tabanPx);
  const renk = ([x, y]) => { const k = (y * m.width + x) * 4; return [px[k], px[k + 1], px[k + 2]].join(); };
  const islak = gecit.filter((n) => tabanHucreleri(n).some((h) => su.includes(renk(h))));
  const kopru = gecit.filter((n) => /^kopru/.test(n.ad)), ahsap = tileColor('bridge_wood').join();
  ok(`16d. ${ad}: kopru, iskele ve atlama taslari haritada su gorunmez, kopru ahsap renginde`,
    gecit.length > 5 && kopru.length > 0 && islak.length === 0 && kopru.every((n) => tabanHucreleri(n).every((h) => renk(h) === ahsap)),
    `${gecit.length} gecit, ${kopru.length} kopru, ${islak.length} islak`);
}

/* ==========================================================================
 * 3) HARITA SIMGELERI
 * ========================================================================== */
console.log('\n--- simgeler ---');

const mi = oku('data/mapicons.json');
ok('17. Simge sayfasi ve tablosu tanimli',
  !!mi.sheet && mi.cell > 0 && Object.keys(mi.icons || {}).length > 0,
  `${mi.sheet}, ${Object.keys(mi.icons).length} simge`);

const sheetYolu = `${ROOT}/assets/sprites/${mi.sheet}`;
ok('18. Simge PNG\'si diskte', fs.existsSync(sheetYolu));

/* Hucre sayisi tabloyu KARSILAMALI: son simge PNG'nin disinda kalirsa
 * haritada bos bir kare cizilir ve sebebi hic anlasilmaz. */
if (fs.existsSync(sheetYolu)) {
  const b = fs.readFileSync(sheetYolu);
  const enBuyuk = Math.max(...Object.values(mi.icons));
  ok('19. PNG butun simgeleri kapsiyor', b.readUInt32BE(16) >= (enBuyuk + 1) * mi.cell,
    `${b.readUInt32BE(16)}x${b.readUInt32BE(20)} px, en buyuk indeks ${enBuyuk}`);
}

const indeksler = Object.values(mi.icons);
ok('20. Iki simge ayni hucreyi paylasmiyor', new Set(indeksler).size === indeksler.length);

/* Bir seye simge vermek = o seyin tanimina ADINI yazmak. Ad tabloda yoksa
 * simge sessizce cizilmez - o yuzden acilista degil, burada yakaliyoruz. */
const bilinmeyenSimge = [];
const simgeKontrol = (ad, nereden) => {
  if (ad && mi.icons[ad] === undefined) bilinmeyenSimge.push(`${nereden}: "${ad}"`);
};
for (const s of oku('data/scenes.json').scenes) simgeKontrol(s.mapIcon, `scenes/${s.id}`);
for (const s of oku('data/stations.json').stations) simgeKontrol(s.mapIcon, `stations/${s.id}`);
simgeKontrol(oku('data/market.json').stall?.mapIcon, 'market/stall');
simgeKontrol(oku('data/buildings.json').sign?.mapIcon, 'buildings/sign');
ok('21. Her mapIcon tabloda karsiligi olan bir ad', bilinmeyenSimge.length === 0,
  bilinmeyenSimge.join(', '));

/* Kapidan girilen her yerin bir simgesi olmali - yoksa haritada siradan bir
 * nokta olur ve "nereye giriyorum" sorusu cevapsiz kalir. */
const kapiHedefleri = new Set();
for (const { id } of oku('data/scenes.json').scenes) {
  let m; try { m = oku(`assets/maps/${id}.tmj`); } catch { continue; }
  const zl = m.layers.find((l) => l.name === 'zones');
  for (const o of zl?.objects || []) {
    const p = Object.fromEntries((o.properties || []).map((q) => [q.name, q.value]));
    if ((p.kind === 'door' || p.kind === 'portal') && p.to) kapiHedefleri.add(p.to);
  }
}
const sahneSimge = Object.fromEntries(oku('data/scenes.json').scenes.map((s) => [s.id, s.mapIcon]));
const simgesizKapi = [...kapiHedefleri].filter((id) => sahneSimge[id] === undefined && id !== 'meadowbrook');
ok('22. Kapidan girilen her yerin simgesi var', simgesizKapi.length === 0,
  simgesizKapi.length ? simgesizKapi.join(', ') : `${kapiHedefleri.size} hedef`);

/* IPUCU METNI: kapilarin uzerine gelince cikan ad haritadaki "label"dan
 * gelir. Etiketi olmayan kapi haritada adsiz kalir. */
const etiketsiz = [];
for (const { id } of oku('data/scenes.json').scenes) {
  let m; try { m = oku(`assets/maps/${id}.tmj`); } catch { continue; }
  const zl = m.layers.find((l) => l.name === 'zones');
  for (const o of zl?.objects || []) {
    const p = Object.fromEntries((o.properties || []).map((q) => [q.name, q.value]));
    if ((p.kind === 'door' || p.kind === 'portal') && !p.label) etiketsiz.push(`${id}/${o.name}`);
  }
}
ok('23. Her kapi ve gecidin ipucu metni (label) var', etiketsiz.length === 0,
  etiketsiz.slice(0, 4).join(', '));

/* Sisin altindaki simgenin ADI da cikmamali - yoksa haritaya fare tutarak
 * gezmedigin yerleri ogrenmek sisi delerdi. */
ok('24. Sisin altindaki simgenin adi cikmiyor',
  panel.includes('_kesfedildi(wx, wy)') && panel.includes('this._mapMarks.push'));

/* ==========================================================================
 * 4) DUNYA HARITASI
 * ========================================================================== */
console.log('\n--- dunya haritasi ---');

const wm = oku('data/worldmap.json');
ok('25. Cizim yuvasi tanimli', !!wm.image && !!wm.size?.w && !!wm.size?.h,
  `${wm.image} @ ${wm.size?.w}x${wm.size?.h}`);

/* Cizim SENIN isin - dosya yoksa panel bos cerceve gosterir, oyun kirilmaz.
 * Test dosyanin VARLIGINI degil, yoklugunun sorun OLMADIGINI kontrol eder. */
ok('26. Cizim yoksa panel yine de calisir (bos cerceve)',
  panel.includes('_worldImage') && panel.includes('map-placeholder'),
  fs.existsSync(`${ROOT}/assets/sprites/${wm.image}`) ? 'cizim eklenmis' : 'cizim bekleniyor');

const bolgeler = Object.keys(wm.regions || {});
ok('27. Bolgelerin isaret noktalari var', bolgeler.length >= 4, bolgeler.join(', '));

const sahneler = oku('data/scenes.json').scenes;
const bilinmeyen = bolgeler.filter((id) => !sahneler.some((s) => s.id === id));
ok('28. Her isaret gercek bir sahneye ait', bilinmeyen.length === 0, bilinmeyen.join(', '));

/* Ic mekanlarin dunya haritasinda kendi noktasi OLMAMALI - bina icindeyken
 * carpi, binanin acildigi bolgede durur (istemci gecitten buluyor). */
const icMekan = bolgeler.filter((id) => typeof sahneler.find((s) => s.id === id)?.indoorLight === 'number');
ok('29. Ic mekanlarin ayri noktasi yok', icMekan.length === 0, icMekan.join(', '));

/**
 * ISARETLER GERCEK YONLERE UYMALI.
 * Meadowbrook'un hangi kenarindan hangi bolgeye cikiliyorsa, dunya
 * haritasinda da o yonde durmali - yoksa harita yalan soyler.
 */
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));
const merkez = wm.regions.meadowbrook;
const yonHatasi = [];
for (const z of hub.layers.find((l) => l.name === 'zones').objects) {
  const p = props(z);
  if (p.kind !== 'portal' || p.mode !== 'walk') continue;
  const hedef = wm.regions[p.to];
  if (!hedef) continue;

  // Gecidin Meadowbrook haritasindaki kenari
  const haritaYon = z.x < hub.width * 8 / 4 ? 'bati'
    : z.x > hub.width * 16 * 0.75 ? 'dogu'
      : z.y < hub.height * 16 * 0.25 ? 'kuzey' : 'guney';
  const cizimYon = Math.abs(hedef.x - merkez.x) > Math.abs(hedef.y - merkez.y)
    ? (hedef.x < merkez.x ? 'bati' : 'dogu')
    : (hedef.y < merkez.y ? 'kuzey' : 'guney');
  if (haritaYon !== cizimYon) yonHatasi.push(`${p.to}: harita ${haritaYon}, cizim ${cizimYon}`);
}
ok('30. Isaretler haritadaki gecit yonleriyle tutuyor', yonHatasi.length === 0,
  yonHatasi.join(' | ') || 'dort yon de dogru');

/* ==========================================================================
 * 5) KALICILIK
 * ========================================================================== */
console.log('\n--- kalicilik ---');

const sema = fs.readFileSync(`${ROOT}/server/db/schema.sql`, 'utf8');
ok('31. Gezilen yerler icin tablo var', /CREATE TABLE IF NOT EXISTS map_explored/.test(sema));
ok('32. Karakter basina, sahne basina tek satir',
  /PRIMARY KEY \(character_id, scene_id\)/.test(sema.slice(sema.indexOf('map_explored'))));
ok('33. Karakter silinince kesfi de gider',
  /character_id[\s\S]{0,120}ON DELETE CASCADE/.test(sema.slice(sema.indexOf('map_explored'))));

const repo = fs.readFileSync(`${ROOT}/server/db/repositories.js`, 'utf8');
ok('34. Yukleme ve kaydetme fonksiyonlari var',
  repo.includes('export function loadExplored') && repo.includes('export function saveExplored'));

/* Sisi ISTEMCI acamamali: karari sunucu verir, istemci sadece maskeyi cizer. */
const explore = fs.readFileSync(`${ROOT}/server/game/explore.js`, 'utf8');
const istemci = fs.readFileSync(`${ROOT}/client/js/world.js`, 'utf8');
ok('35. Neyin acildigina SUNUCU karar veriyor',
  explore.includes('fogCellsAround') && !istemci.includes('fogCellsAround'),
  'istemcide acma mantigi yok');
ok('36. Istemci sadece gelen maskeyi tutuyor',
  istemci.includes('decodeFog') && istemci.includes('revealFog'));

/* ========================================================================== */
console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
