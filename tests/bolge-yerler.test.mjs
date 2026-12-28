/**
 * YERLER BUYUK HARITADA - tools/gen-bolge.js, assets/maps/yer/*.tmj -> assets/maps/meadowbrook_ovasi.tmj. Sunucu gerekmez.
 *
 *   4.1 harita guncel: uretec bugun de ayni dosyayi verir; vermiyorsa tek satir soylenir ve durulur. Sonra, uretecten
 *       bagimsiz: her yer dosyasinin her nesnesi bir kez, kaymis yerinde, ayni yon, ozellik ve sirayla; topragin her
 *       kosesi yol
 *   4.2 yol acikligi: yerin kati nesnesi hicbir yolun ortasina 1 karodan yakin degil
 *   4.3 meydandan varilir (adacik haric): binalarin onu, harabenin, agilin, tarlanin ve mezarligin ici, sunak, iki
 *       kapinin alti
 *   4.4 iskele su ustunde yurunur, yani yurunmez; yikik koprunun uclari yurunur, arasi yurunmez
 *   4.5 yer dosyalarindaki her isikli nesne haritada isik verir; isik duvar karesinde degil
 *   4.6 bitki yer nesnesinin ustune gelmez, acilan toprakta bitmez; yer nesneleri kapali cep birakmaz
 *   4.7 arac: eksik ya da bozuk yer dosyasi uretimi durdurur; dosyadaki degisiklik haritaya gelir, yeni topragin
 *       yanindaki agac kalkar
 *   4.8 CONTENT.md 50: 36 dosya ve katmanlar
 *   6.1 yer dosyalarindaki her spawn haritada, kasabaninkilerden sonra: yerinde, turu, yonu ve ozellikleriyle;
 *       arkalarindan gelen serpilenlerin turu sayi tablolarinin birinde (canlilar ya da kaynaklar)
 *   6.5 duraklar: adi var ve tek; bir karo guneyi acik ve varilir; 6 karo icinde ates ya da fener; arabanin yeri bos
 *   6.7 insanlar: durdugu kare acik ve varilir, arabaya 2 karodan yakin degil
 *   6.8 hicbir 3 x 3 chunk'ta 100'den cok spawn yok
 *
 * Yer dosyalari Tiled'da ELLE duzenlenir. Bu yuzden nesneler ADIYLA aranir ve kontrol yalniz dosyada olanlar icin
 * kosar; sayilar dosyalardan okunur. Bir nesneyi silmek, tasimak ya da eklemek testi birakmaz: yolu kapatmak,
 * bir yeri varilmaz yapmak birakir.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { CHUNK_PX, PLAYER_HITBOX } from '../shared/constants.js';
import { footRect } from '../shared/movement.js';
import { nesneleriCoz, tabanHucreleri, cizimKutusu } from '../shared/nesne.js';
import { lightsFromMap } from '../shared/light.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { spawnAyak } from '../server/game/spawns.js';
import { bolgeId } from '../tools/dunya/bolgeDuzen.js';
import { TARIF } from '../tools/bolge/tarif.js';
import { YER_TARIFI } from '../tools/bolge/yerTarif.js';
import { yolEgrileri } from '../tools/bolge/arazi.js';
import { yerDosyasi } from '../tools/bolge/yer.js';
import { TEHLIKE_SAYILARI, KAYNAK_SAYILARI } from '../tools/bolge/yasam.js';
import { bolgeKur, yerSpawnlari } from '../tools/gen-bolge.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const REL = 'assets/maps/meadowbrook_ovasi.tmj', YER_REL = 'assets/maps/yer';
const { W, H } = TARIF, YER_W = 40, YER_H = 28;
const { stations: STATIONS } = oku('data/stations.json');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
/** Bundan sonrakiler ancak yanlis yeri soylerdi: burada durulur. */
const dur = () => { console.log(`\n${pass}/${pass + fail} gecti`); process.exit(1); };
const ilk = (liste, n = 8) => `${liste.length}${liste.length ? `: ${liste.slice(0, n).join(' | ')}` : ''}`;

console.log('=== YERLER BUYUK HARITADA ===\n');

/* ------------------------------------------------------------------ yukleme */
const haritaAc = (tmj, rel) => new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, abs(rel)) });
/** { n: cozulmus nesne, oz: ad, ayak noktasi (buyuk haritada px), yon ve kendi ozellikleri }; dx, dy: pencerenin kaymasi, px. */
function nesneleri(tmj, map, dx = 0, dy = 0) {
  const ham = new Map((tmj.layers.find((l) => l.name === 'nesneler')?.objects ?? []).map((o) => [o.id, o]));
  return nesneleriCoz(map).map((n) => ({ n, oz: JSON.stringify([n.ad, n.x + dx, n.y + dy, n.flipX, ham.get(n.id).properties ?? []]) }));
}
/** Spawn'lar oyunun okudugu gibi: { o, x, y: ayak px, oz: tur, ayak, yon ve kendi ozellikleri }. */
function spawnlari(tmj, map, dx = 0, dy = 0) {
  const ham = new Map((tmj.layers.find((l) => l.name === 'spawns')?.objects ?? []).map((o) => [o.id, o]));
  return map.spawns.map((o) => { const a = spawnAyak(o), x = a.x + dx, y = a.y + dy; return { o, x, y, oz: JSON.stringify([o.kind, x, y, o.flipX, ham.get(o.id).properties ?? []]) }; });
}
const bitOf = (map, data, i) => { const k = data?.[i] ? map.tileInfo(data[i]) : null; return k ? k.local % 16 : 0; };

const metin = fs.readFileSync(abs(REL), 'utf8'), tmj = JSON.parse(metin), map = haritaAc(tmj, REL);
const katman = (ad) => tmj.layers.find((l) => l.name === ad);
const buyukBit = (ad, x, y) => bitOf(map, katman(ad).data, y * W + x);
const buyuk = nesneleri(tmj, map), buyukSpawn = spawnlari(tmj, map);

/* ------------------------------------------------------------------ 4.1 harita guncel mi */
/* Yer dosyasinda ne degisirse degissin (ilk ya da son nesne, boyanan ya da silinen toprak) uretecin ciktisi haritadan
   ayrilir. Harita guncelken asagida kalan bir 4.1 satiri dosyalarin degil URETECIN hatasidir. */
{
  let taze, neden = '';
  try { taze = bolgeKur(); } catch (e) {
    if (e.constructor !== Error) throw e;                     // kod hatasi oldugu gibi duser
    neden = `uretec duruyor, once bunu duzeltin: ${e.message.replace(/\n\s*/g, ' | ')}`;
  }
  if (taze && `${JSON.stringify(taze)}\n` !== metin) {
    // Nerede: yer basina ilk fark, o yerin kendi karosuyla. Nesne listesinde yerler bitkilerden once durur
    const tazeMap = haritaAc(taze, REL), yeni = nesneleri(taze, tazeMap), [eskiler, yeniler] = [buyuk, yeni].map((l) => new Set(l.map((q) => q.oz)));
    const yeniSpawn = spawnlari(taze, tazeMap), [eskiSpawnlar, yeniSpawnlar] = [buyukSpawn, yeniSpawn].map((l) => new Set(l.map((q) => q.oz)));
    const farklar = TARIF.yerler.flatMap((yer) => {
      const kx = yer.x - 20, ky = yer.y - 16, dosya = yerDosyasi(yer.no);
      for (const ad of ['yol', 'kum']) {
        const [a, b] = [katman(ad).data, taze.layers.find((l) => l.name === ad).data];
        for (let y = 0; y < YER_H; y++) for (let x = 0; x < YER_W; x++) { const i = (ky + y) * W + kx + x; if (a[i] !== b[i]) return [`${dosya} "${ad}" ${x},${y}`]; }
      }
      const burada = (n) => n.x >= kx * 16 && n.x <= (kx + YER_W) * 16 && n.y > ky * 16 && n.y <= (ky + YER_H) * 16;
      const q = buyuk.find((o) => burada(o.n) && !yeniler.has(o.oz)) ?? yeni.find((o) => burada(o.n) && !eskiler.has(o.oz)), s = buyukSpawn.find((o) => burada(o) && !yeniSpawnlar.has(o.oz)) ?? yeniSpawn.find((o) => burada(o) && !eskiSpawnlar.has(o.oz));
      const fark = q ? { ad: q.n.ad, x: q.n.x, y: q.n.y } : s && { ad: s.o.kind, x: s.x, y: s.y };
      return fark ? [`${dosya} ${fark.ad} ${Math.floor(fark.x / 16) - kx},${Math.ceil(fark.y / 16) - 1 - ky}`] : [];
    });
    neden = `harita eski: npm run gen:bolge:force (${farklar.length ? `degisen yer ${ilk(farklar)}` : 'yerlerin disinda: tarif, kasaba ya da uretec degismis'})`;
  }
  ok('4.1 buyuk harita yer dosyalariyla guncel', !neden, neden);
  if (neden) dur();
}

/** Yer dosyalarinda carpisma katmani yok; harita okuyucu olmayinca uyarir. */
const CARPISMASIZ = { id: 0, name: 'collision', type: 'tilelayer', width: YER_W, height: YER_H, x: 0, y: 0, opacity: 1, visible: false, data: new Array(YER_W * YER_H).fill(0) };
/** Yer dosyalari, uretecten bagimsiz okunur: pencerenin sol ustu merkezin 20 karo solu, 16 karo ustu. */
const dosyalar = TARIF.yerler.map((yer) => {
  const rel = `${YER_REL}/${yerDosyasi(yer.no)}`, t = oku(rel), m = haritaAc({ ...t, layers: [...t.layers, CARPISMASIZ] }, rel), kx = yer.x - 20, ky = yer.y - 16;
  const boya = new Map();                                     // 'X,Y' (kose) -> 'yol' | 'kum'; ikisi de boyanmissa kum
  for (const ad of ['yol', 'kum']) (t.layers.find((l) => l.name === ad)?.data ?? []).forEach((g, i) => {
    const bit = g ? bitOf(m, [g], 0) : 0;
    for (let k = 0; k < 4; k++) if (bit & (1 << k)) boya.set(`${kx + (i % YER_W) + (k & 1)},${ky + Math.floor(i / YER_W) + (k >> 1)}`, ad);
  });
  return { no: yer.no, kx, ky, nesneler: nesneleri(t, m, kx * 16, ky * 16), spawnlar: spawnlari(t, m, kx * 16, ky * 16), boya, katmanlar: t.layers.map((l) => l.name) };
});
const dosyadaki = dosyalar.flatMap(({ no, nesneler }) => nesneler.map((q) => ({ no, ...q })));

const yeri = ({ no, n }) => `${no} ${n.ad} ${(n.x / 16).toFixed(1)},${(n.y / 16).toFixed(1)}`;

/* ------------------------------------------------------------------ 4.1 nesneler */
/* Yerlerin nesneleri buyuk haritada tek parca durur: once kasaba ve yapilar, sonra yerler, en sonda bitkiler. */
const bas = buyuk.findIndex((q) => q.oz === dosyadaki[0]?.oz), son = bas + dosyadaki.length;
{
  const uyar = bas >= 0 && dosyadaki.every((q, i) => buyuk[bas + i]?.oz === q.oz), hepsi = new Set(buyuk.map((q) => q.oz)), eksik = dosyadaki.filter((q) => !hepsi.has(q.oz)).map(yeri);
  ok('4.1 yer dosyalarindaki her nesne buyuk haritada: kaymis yerinde, yonu, ozellikleri ve sirasiyla', uyar, uyar ? `${dosyadaki.length} nesne`
    : `uretec yanlis koyuyor; haritada olmayan, yerin kendi karosuyla ${ilk(eksik)}${eksik.length ? '' : ' (sira bozuk ya da araya nesne girmis)'}`);
  if (!uyar) dur();
}
/** Yerlerin buyuk haritadaki nesneleri: { no, n }. */
const yerinkiler = buyuk.slice(bas, son).map(({ n }, i) => ({ no: dosyadaki[i].no, n }));
const bitkiler = buyuk.slice(son).map((q) => q.n);
/** Varilmasi gereken yerlerdeki nesneler, adiyla. Adacik haric: oraya hic yurunmez. */
const olan = (...adlar) => yerinkiler.filter((q) => adlar.includes(q.n.ad) && q.no !== TARIF.adacikNo);

/* ------------------------------------------------------------------ yurunurluk */
const yurunur = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !map.collision[y * W + x];
const DORT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** (x, y) karesinden 4 komsuyla yurunen kareler; kapali: ek kati kareler ('x,y'). */
function yayil(x, y, kapali = new Set()) {
  const gor = new Uint8Array(W * H), sira = [[x, y]];
  gor[y * W + x] = 1;
  for (const [a, b] of sira) for (const [dx, dy] of DORT) {
    const c = a + dx, d = b + dy;
    if (yurunur(c, d) && !gor[d * W + c] && !kapali.has(`${c},${d}`)) { gor[d * W + c] = 1; sira.push([c, d]); }
  }
  return (p, q) => p >= 0 && q >= 0 && p < W && q < H && gor[q * W + p] === 1;
}
const meydan = map.findZone('player_start'), [bx, by] = [Math.floor(meydan.x / 16), Math.floor(meydan.y / 16)];
const varilir = yayil(bx, by);
/** Nesnenin oyuncuyu durduran kareleri. */
const katiKareler = (n) => (n.props.yurunur ? [] : tabanHucreleri(n));
/** Kati nesnenin dibinde, varis fonksiyonunun kabul ettigi bir kare var mi. */
const yaninda = (n, varis) => katiKareler(n).some(([x, y]) => DORT.some(([a, b]) => varis(x + a, y + b)));

/* ------------------------------------------------------------------ 4.1 gerisi */
{
  const YER_ADLARI = new Set(oku('assets/tilesets/yer_nesne.tsj').tiles.map((t) => t.type)), yerSeti = (liste) => liste.filter(({ n }) => YER_ADLARI.has(n.ad)).length;
  const adet = (liste) => { const m = new Map(); for (const { oz } of liste) m.set(oz, (m.get(oz) ?? 0) + 1); return m; }, [haritada, dosyada] = [adet(buyuk), adet(dosyadaki)];
  const fazla = dosyadaki.filter((q) => haritada.get(q.oz) !== dosyada.get(q.oz)).map(yeri);
  ok('4.1 yerlerin nesneleri dosyalardaki sayida (fazlasi, iki kez geleni yok)', yerSeti(buyuk) === yerSeti(dosyadaki) && !fazla.length, `yer_nesne ${yerSeti(buyuk)} / ${yerSeti(dosyadaki)}; iki kez gelen ${ilk(fazla)}`);
  const KURULU = /^(kulube|kopru_genis|merdiven|rampa|esik|selale|sur_)/;
  ok('4.1 sira: kasaba ve yapilar yerlerden once, bitkiler sonra', bas > 0 && bitkiler.length > 10000 && !bitkiler.some((n) => KURULU.test(n.ad)), `${bas} once, ${bitkiler.length} bitki`);
  const alanlar = (o) => Object.keys(o).filter((a) => a !== 'properties').join(), ornek = alanlar(katman('nesneler').objects[0]);
  ok('4.1 nesnelere yer numarasi ya da adi yazilmaz', katman('nesneler').objects.every((o) => alanlar(o) === ornek && o.name === ''), ornek);

  const yolsuz = [];
  let kose = 0;
  for (const { no, boya } of dosyalar) for (const [k, ad] of boya) {
    const [x, y] = k.split(',').map(Number);
    kose++;
    if (!(buyukBit(ad, x, y) & 1) && !(buyukBit('tas_yol', x, y) & 1)) yolsuz.push(`${no} ${ad} ${k}`);     // karenin sol ust kosesi; tas yol ustte kalir
  }
  ok('4.1 yer dosyalarinda boyanan her kose buyuk haritada yol ya da kum', !yolsuz.length, `${kose} kose; ${yolsuz.length ? 'uretec eksik koyuyor: ' : ''}${ilk(yolsuz)}`);
}

/* ------------------------------------------------------------------ 6.1 */
/** Yer dosyalarindaki spawn'lar: { no, o, x, y, oz }. Haritada kasabanin spawn'larindan sonra, ayni sirayla dururlar; arkalarindan serpilenler gelir (yasam.test.mjs). */
const yerSpawn = dosyalar.flatMap(({ no, spawnlar }) => spawnlar.map((q) => ({ no, ...q }))), spawnYeri = ({ no, o, x, y }) => `${no} ${o.kind} ${(x / 16).toFixed(1)},${(y / 16).toFixed(1)}`;
{
  const kasabadan = oku('assets/maps/meadowbrook.tmj'), kasabaSpawn = haritaAc(kasabadan, 'assets/maps/meadowbrook.tmj').spawns.filter((o) => o.kind !== 'mob_slime').length;
  const uyar = yerSpawn.every((q, i) => buyukSpawn[kasabaSpawn + i]?.oz === q.oz), orada = new Set(buyukSpawn.map((q) => q.oz));
  ok('6.1 yer dosyalarindaki her spawn haritada: kasabaninkilerden sonra, yerinde, turu, yonu ve ozellikleriyle', yerSpawn.length > 0 && uyar, `${kasabaSpawn} kasabadan, ${yerSpawn.length} yerlerden, ${buyukSpawn.length} haritada; olmayan ${ilk(yerSpawn.filter((q) => !orada.has(q.oz)).map(spawnYeri))}`);
  const uretecin = yerSpawnlari(), pay = new Map(yerSpawn.map((q) => [q.oz, q]));
  ok('6.1 yerSpawnlari ayni listeyi verir (ayak, karo)', uretecin.length === yerSpawn.length && uretecin.every((s, i) => s.no === yerSpawn[i].no && pay.has(JSON.stringify([s.kind, s.x * 16, s.y * 16, s.flipX, s.properties ?? []]))), `${uretecin.length}`);
  const tabloda = new Set([TEHLIKE_SAYILARI, KAYNAK_SAYILARI].flatMap((t) => Object.values(t).flatMap(Object.keys))), serpilen = buyukSpawn.slice(kasabaSpawn + yerSpawn.length), yabanci = serpilen.filter(({ o }) => !tabloda.has(o.kind));
  ok('6.1 serpilen her tur iki sayi tablosundan birinde', serpilen.length > 0 && !yabanci.length, `${serpilen.length} serpilen, ${tabloda.size} tur; ${ilk(yabanci.map(({ o, x, y }) => `${o.kind} ${Math.floor(x / 16)},${Math.ceil(y / 16) - 1}`))}`);
}

/* ------------------------------------------------------------------ 4.2 */
{
  const noktalar = yolEgrileri(TARIF).flatMap((e) => e.noktalar.map(([x, y]) => ({ x, y, ad: e.ad })));
  // Iki kapinin ayaklari yolun iki yaninda durur, aralarindan gecilir (4.3)
  const yakin = [];
  for (const { no, n } of yerinkiler.filter((q) => !['kapi_tasi_ayak', 'mezar_kapi_direk'].includes(q.n.ad))) for (const [x, y] of katiKareler(n)) {
    const p = noktalar.find((q) => Math.hypot(Math.max(x - q.x, 0, q.x - x - 1), Math.max(y - q.y, 0, q.y - y - 1)) < 1);
    if (p) { yakin.push(`${no} ${n.ad} ${x},${y} -> ${p.ad}`); break; }
  }
  ok('4.2 yerin kati nesnesi yolun ve patikanin ortasina 1 karodan yakin degil', noktalar.length > 4000 && !yakin.length, ilk(yakin));
}

/* ------------------------------------------------------------------ 4.3 */
/** Kapinin altindan gecilen kareler: ust parcanin ayak satirinda, ortasina 1 karodan yakin (kapi karo cizgisindeyse iki kare). */
const kapiKareleri = (n) => { const o = n.x / 16, y = Math.ceil(n.y / 16) - 1; return [-2, -1, 0, 1].map((i) => Math.floor(o) + i).filter((x) => Math.abs(x + 0.5 - o) < 1).map((x) => [x, y]); };
{
  /** Dosyalarda olan nesneler icin; hicbiri yoksa kontrol gecer ve oyle soylenir. */
  const hepsi = (ad, liste, kosul) => {
    const kalan = liste.filter((q) => !kosul(q.n));
    ok(`4.3 ${ad}`, !kalan.length, liste.length ? `${liste.length} nesne; varilmayan ${ilk(kalan.map(yeri))}` : 'dosyalarda yok');
  };
  // Binanin onu: ayagin bir alt satirinda ortadaki uc karodan biri (onune fici koymak hata degildir)
  hepsi('binalarin onune varilir', olan('yikik_kule', 'yel_degirmeni', 'oduncu_kulubesi', 'agil_siginagi', 'araba_duragi', 'magara_agzi', 'maden_agzi', 'yarasa_kovugu', 'yikik_kulube', 'anit_mezar'),
    (n) => [-1, 0, 1].some((a) => varilir(Math.floor(n.x / 16) + a, Math.ceil(n.y / 16))));
  hepsi('harabenin icine girilir', olan('harabe_doseme'), (n) => { const k = cizimKutusu(n), y = Math.floor((k.y + k.h / 2) / 16); for (let x = Math.ceil(k.x / 16); x < (k.x + k.w) / 16 - 1; x++) if (varilir(x, y)) return true; return false; });
  const icinde = (no, ...adlar) => olan(...adlar).filter((q) => q.no === no), MEZAR = ['anit_mezar', 'mezar_tasi', 'mezar_tasi2', 'mezar_tasi3', 'mezar_tasi4'];
  hepsi('coban agilinin icine girilir (yemliklere varilir)', icinde(19, 'yemlik'), (n) => yaninda(n, varilir));
  hepsi('tarlanin icine girilir (korkuluga varilir)', icinde(22, 'korkuluk'), (n) => yaninda(n, varilir));
  hepsi('mezarligin icine girilir (mezarlara varilir)', icinde(23, ...MEZAR), (n) => yaninda(n, varilir));
  hepsi('tas cemberin sunagina varilir', icinde(14, 'tas_bank'), (n) => yaninda(n, varilir));
  hepsi('kapi tasinin ve mezarlik kapisinin altindan gecilir', olan('kapi_tasi_ust', 'mezar_kapi_kemer'), (n) => { const k = kapiKareleri(n); return k.length > 0 && k.every(([x, y]) => varilir(x, y)); });

  // Mezarlik yalniz kapisindan girilir: cit ilk surumdeki gibi duruyorsa (kullanici citte gedik acabilir)
  const CIT = /^(demir_cit|mezar_kapi)/, m = TARIF.yerler[22], citler = yerinkiler.filter((q) => q.no === 23 && CIT.test(q.n.ad)).map((q) => q.n);
  const elDegmemis = YER_TARIFI[23].nesne.filter(([ad]) => CIT.test(ad)).every(([ad, dx, dy]) => citler.some((n) => n.ad === ad && Math.abs(n.x - (m.x + dx) * 16) <= 1 && Math.abs(n.y - (m.y + dy) * 16) <= 1));
  const kapali = yayil(bx, by, new Set(citler.filter((n) => n.ad === 'mezar_kapi_kemer').flatMap(kapiKareleri).map(String)));
  const sizan = elDegmemis ? icinde(23, ...MEZAR).filter((q) => yaninda(q.n, kapali)) : [];
  ok('4.3 mezarligin kapisi kapaninca icine varilmaz', !sizan.length, elDegmemis ? ilk(sizan.map(yeri)) : 'cit elle degismis, bakilmadi');
}

/* ------------------------------------------------------------------ 4.4 */
{
  const suda = (x, y) => buyukBit('su', x, y) === 15, kuru = [], islak = [];
  let ustunde = 0;
  const iskeleler = olan('iskele', 'iskele_ucu'), tahta = new Set(yerinkiler.filter((q) => q.n.props.yurunur).flatMap((q) => tabanHucreleri(q.n)).map(String));
  for (const q of iskeleler) {
    const kareler = tabanHucreleri(q.n), ys = kareler.map(([, y]) => y);
    for (const [x, y] of kareler) { if (!varilir(x, y)) kuru.push(`${yeri(q)}: ${x},${y}`); if (suda(x, y)) ustunde++; }
    for (const x of new Set(kareler.map(([a]) => a))) for (const y of [Math.min(...ys) - 1, Math.max(...ys) + 1]) if (suda(x, y) && !tahta.has(`${x},${y}`) && yurunur(x, y)) islak.push(`${x},${y}`);
  }
  ok('4.4 iskelenin her tahtasina varilir, altinda su var', !kuru.length && (!iskeleler.length || ustunde > 0), `${iskeleler.length} parca, su ustunde ${ustunde} kare; ${ilk(kuru)}`);
  ok('4.4 iskelenin iki yanindaki su yurunmez', !islak.length, ilk(islak));

  const uclar = olan('yikik_kopru_k', 'yikik_kopru_g'), kopuk = uclar.filter((q) => !tabanHucreleri(q.n).every(([x, y]) => varilir(x, y))).map(yeri);
  ok('4.4 yikik koprunun saglam tahtalarina kendi kiyisindan varilir', !kopuk.length, ilk(kopuk));
  const kuzey = olan('yikik_kopru_k')[0], k = kuzey?.n, g = olan('yikik_kopru_g').find((q) => q.no === kuzey?.no)?.n;
  if (k && g) {
    const satir = (n, f) => f(...tabanHucreleri(n).map(([, y]) => y)), sutun = [...new Set([k, g].flatMap((n) => tabanHucreleri(n).map(([x]) => x)))];
    let kapali = 0, enUzun = 0;                               // ust uste, hicbir sutunu yurunmeyen satirlar (kiyinin kumu tahtanin onune tasabilir)
    for (let y = satir(k, Math.max) + 1; y < satir(g, Math.min); y++) { kapali = sutun.some((x) => yurunur(x, y)) ? 0 : kapali + 1; enUzun = Math.max(enUzun, kapali); }
    ok('4.4 yikik koprunun iki ucu arasinda en az 4 satir yurunmez', enUzun >= 4, `${enUzun} satir`);
  }
}

/* ------------------------------------------------------------------ 4.5 */
{
  const veri = oku('data/lights.json'), TURLER = veri.types.map((t) => t.id), isiklar = new Map(lightsFromMap(map, veri).map((l) => [l.id, l])), say = {}, isiksiz = [], yutulan = [];
  const isikli = dosyadaki.map((q, i) => ({ no: q.no, tur: q.n.isik, n: yerinkiler[i].n })).filter((q) => q.tur);
  for (const { no, tur, n } of isikli) {
    const l = isiklar.get(n?.id);
    if (!l || l.kind !== tur || l.x !== n.x || l.y !== n.y - n.isikY) { isiksiz.push(`${yeri({ no, n })}: isik "${tur}"${TURLER.includes(tur) ? '' : `, boyle bir tur yok (${TURLER.join(', ')})`}`); continue; }
    say[tur] = (say[tur] || 0) + 1;
    const x = Math.floor(l.x / 16), y = Math.floor(l.y / 16), g = katman('collision_oto').data[y * W + x];
    if (g && map.tileInfo(g).name === 'duvar') yutulan.push(`${yeri({ no, n })}: ${x},${y}`);
  }
  ok('4.5 yer dosyalarindaki her isikli nesne haritada kendi turunde isik verir', !isiksiz.length, `${JSON.stringify(say)}; ${ilk(isiksiz)}`);
  ok('4.5 isik duvar karesinde degil (duvar isigi yutar)', !yutulan.length, ilk(yutulan));
}

/* ------------------------------------------------------------------ 6.5, 6.7, 6.8 */
{
  const kutu = (kind) => STATIONS.find((s) => s.id === kind).collision, kareler = ([l, t, r, b]) => { const l2 = []; for (let y = Math.floor(t / 16); y * 16 < b; y++) for (let x = Math.floor(l / 16); x * 16 < r; x++) l2.push([x, y]); return l2; };
  const araba = yerSpawn.filter((q) => q.o.kind === 'station_coach').map((q) => ({ ...q, ad: String(q.o.props.label ?? '').trim(), kutu: footRect(q.x, q.y, kutu('station_coach')) }));
  const adlar = buyukSpawn.filter((q) => q.o.kind === 'station_coach').map((q) => String(q.o.props.label ?? '').trim());
  ok('6.5 her duragin adi var, ayni ad iki kez yok', adlar.every(Boolean) && new Set(adlar).size === adlar.length, adlar.join(', '));
  // Gelen yolcu arabanin bir karo guneyine konur (server/game/travel.js): orada ayagi hicbir seye degmemeli
  const kotu = araba.filter(({ x, y }) => !varilir(Math.floor(x / 16), Math.floor((y + 15) / 16)) || !kareler(footRect(x, y + 16, PLAYER_HITBOX)).every(([a, b]) => varilir(a, b)));
  ok('6.5 duragin bir karo guneyi yurunur ve meydandan varilir', !kotu.length, ilk(kotu.map(spawnYeri)));
  const isiklar = lightsFromMap(map, oku('data/lights.json')).filter((l) => ['firepit', 'lantern'].includes(l.kind)), uzaklik = (q) => Math.min(...isiklar.map((l) => Math.hypot(l.x - q.x, l.y - q.y))) / 16;
  ok('6.5 her duragin 6 karo icinde ates ya da fener var', araba.every((q) => uzaklik(q) <= 6), araba.map((q) => `${q.ad} ${uzaklik(q).toFixed(1)}`).join(', '));
  const dolu = araba.filter((q) => kareler(q.kutu).some(([x, y]) => !yurunur(x, y)));
  ok('6.5 arabanin durdugu yerde kati nesne, su, duvar yok', !dolu.length, ilk(dolu.map(spawnYeri)));

  const insanlar = yerSpawn.filter((q) => q.o.kind.startsWith('npc_')), kapali = insanlar.filter(({ x, y }) => !kareler(footRect(x, y, PLAYER_HITBOX)).every(([a, b]) => varilir(a, b)));
  ok('6.7 insanin durdugu yer acik, oraya varilir', !kapali.length, `${insanlar.length} insan; ${ilk(kapali.map(spawnYeri))}`);
  const yakin = insanlar.filter(({ x, y }) => araba.some(({ kutu: [l, t, r, b] }) => Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b)) < 32));
  ok('6.7 insan arabaya 2 karodan yakin degil (E tusunu araba kapmasin)', !yakin.length, ilk(yakin.map(spawnYeri)));

  const say = new Map();
  for (const { x, y } of buyukSpawn) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = `${Math.floor(x / CHUNK_PX) + a},${Math.floor(y / CHUNK_PX) + b}`; say.set(k, (say.get(k) ?? 0) + 1); }
  const [nerede, cok] = [...say].reduce((a, b) => (b[1] > a[1] ? b : a));
  ok('6.8 bir oyuncunun gordugu 3 x 3 chunk\'ta en cok 100 spawn', cok <= 100, `${cok}, ortasi chunk ${nerede}`);
}

/* ------------------------------------------------------------------ 4.6 */
{
  // Bitkinin ayagi yer nesnesinin resminde ya da tabani onun tabaninda mi: nesneler 16 px karelere dagitilir
  const resimde = new Map(), tabanda = new Map();
  for (const q of yerinkiler) {
    const k = cizimKutusu(q.n);
    for (let y = Math.floor(k.y / 16); y <= (k.y + k.h) / 16; y++) for (let x = Math.floor(k.x / 16); x <= (k.x + k.w) / 16; x++) { const a = `${x},${y}`; if (!resimde.has(a)) resimde.set(a, []); resimde.get(a).push(q); }
    for (const [x, y] of tabanHucreleri(q.n)) tabanda.set(`${x},${y}`, q);
  }
  const ustunde = [], binen = [], topraktaki = [];
  const acilan = new Set(dosyalar.flatMap(({ boya }) => [...boya].filter(([, ad]) => ad === 'yol').map(([k]) => k)));
  for (const n of bitkiler) {
    const x = Math.floor(n.x / 16), y = Math.floor(n.y / 16);
    const q = (resimde.get(`${x},${y}`) ?? []).find(({ n: m }) => { const k = cizimKutusu(m); return n.x > k.x && n.x < k.x + k.w && n.y > k.y && n.y < k.y + k.h; });
    if (q) ustunde.push(`${n.ad} -> ${yeri(q)}`);
    const t = tabanHucreleri(n).map((k) => tabanda.get(String(k))).find(Boolean);
    if (t) binen.push(`${n.ad} -> ${yeri(t)}`);
    // Yolun cakili toprakta durur; gerisi topraga degen kareye konmaz
    const b = Math.floor((n.y - 1) / 16);
    if (!/^cakil/.test(n.ad) && [[x, b], [x + 1, b], [x, b + 1], [x + 1, b + 1]].some(([c, d]) => acilan.has(`${c},${d}`))) topraktaki.push(`${n.ad} ${x},${b}`);
  }
  ok('4.6 hicbir bitkinin ayagi yer nesnesinin resminde degil', !ustunde.length, ilk(ustunde));
  const ortulen = yerSpawn.filter(({ o, x, y }) => bitkiler.some((n) => Math.abs(n.x - x) < o.width / 2 && n.y > y - o.height && n.y <= y)).map(spawnYeri);
  ok('4.6 hicbir bitkinin ayagi yer spawn\'inin resminde degil', !ortulen.length, ilk(ortulen));
  ok('4.6 yer nesnesinin tabanina binen bitki yok', !binen.length, ilk(binen));
  ok('4.6 yerin actigi toprakta bitki bitmez (yol cakili haric)', acilan.size > 0 && !topraktaki.length, ilk(topraktaki));

  // Cep: yer nesnesine degen, yurunen ama varilmayan kareler. Adacik butunuyle ulasilmazdir
  const cepler = [], gorulen = new Set();
  for (const q of yerinkiler.filter((p) => p.no !== TARIF.adacikNo)) for (const [x, y] of katiKareler(q.n)) for (const [a, b] of DORT) {
    const k = `${x + a},${y + b}`;
    if (gorulen.has(k) || !yurunur(x + a, y + b) || varilir(x + a, y + b)) continue;
    const cep = yayil(x + a, y + b);
    let n = 0;
    for (let d = 0; d < H; d++) for (let c = 0; c < W; c++) if (cep(c, d)) { gorulen.add(`${c},${d}`); n++; }
    cepler.push(`${yeri(q)} yaninda ${k} (${n} kare)`);
  }
  ok('4.6 yer nesneleri kapali cep birakmaz (adacik haric)', !cepler.length, ilk(cepler));
}

/* ------------------------------------------------------------------ 4.7 */
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-bolge-yerler-'));
  try {
    const yerKlasoru = path.join(klasor, 'yer'), hedef = path.join(klasor, 'bolge.tmj'), dosya = (no) => path.join(yerKlasoru, yerDosyasi(no));
    /** Yer dosyalarinin degismis kopyasindan uretir. eski: hedefte once duran metin. */
    const uret = (degis, eski) => {
      fs.rmSync(yerKlasoru, { recursive: true, force: true });
      fs.cpSync(abs(YER_REL), yerKlasoru, { recursive: true });
      degis((no, f) => { const t = JSON.parse(fs.readFileSync(dosya(no), 'utf8')); f(t, (ad) => t.layers.find((l) => l.name === ad)); fs.writeFileSync(dosya(no), JSON.stringify(t)); });
      if (eski) fs.writeFileSync(hedef, eski); else fs.rmSync(hedef, { force: true });
      const r = spawnSync(process.execPath, [abs('tools/gen-bolge.js'), '--yerler', yerKlasoru, '--hedef', hedef, '--force'], { encoding: 'utf8' });
      const yazilan = fs.existsSync(hedef) ? fs.readFileSync(hedef, 'utf8') : null;
      return { durdu: r.status === 1 && yazilan === (eski ?? null), cikti: (r.stdout + r.stderr).trim(), yazilan, tmj: r.status === 0 && yazilan ? JSON.parse(yazilan) : null };
    };
    const eksik = uret(() => fs.rmSync(dosya(9)), metin);
    ok('4.7 eksik yer dosyasi: cikis 1, dosyayi ve ne yapilacagini soyler, eski harita kalir', eksik.durdu && /yer\/09-kafatasi\.tmj: dosya yok.*npm run gen:yerler/.test(eksik.cikti), eksik.cikti.slice(0, 400));
    ok('4.7 sorun yalniz iletiyle soylenir, kod satiri basilmaz', !/\n\s+at /.test(eksik.cikti), eksik.cikti.slice(0, 400));
    const yabanci = uret((ac) => ac(3, (t) => { t.layers.push({ id: 900, name: 'notlar', type: 'objectgroup', objects: [], visible: true, opacity: 1, x: 0, y: 0 }); }));
    ok('4.7 yabanci katman: cikis 1, dosyayi ve katmani soyler, yazmaz', yabanci.durdu && /yer\/03-kule\.tmj "notlar" katmanı tanınmıyor/.test(yabanci.cikti), yabanci.cikti.slice(0, 400));

    // Bugun kati bir bitkinin iki karo yanina toprak boyanir: karesi topraga degmez, onu yalniz yol kilidi kaldirir.
    // Aranan yer bugunku haritadan bulunur, dosyalarda ne oldugu fark etmez
    const YALIN = ['yol', 'tas_yol', 'kum', 'su', 'derin', 'yukselti', 'sinir'].map((ad) => katman(ad).data), YAN = [-1, 0, 1];
    const acik = (x, y) => YAN.every((b) => YAN.every((a) => YALIN.every((veri) => !veri[(y + b) * W + x + a])));
    const katiBitkiler = bitkiler.map((n) => katiKareler(n)).filter((k) => k.length === 1).map(([k]) => k);
    let hedefYer, boyanan;
    for (const yer of TARIF.yerler.filter((_, i) => ['yol', 'nesneler'].every((ad) => dosyalar[i].katmanlar.includes(ad)))) for (const [x, y] of hedefYer ? [] : katiBitkiler) for (const [a, b] of DORT) {
      const [X, Y] = [x + a * 2, y + b * 2], [p, q] = [X - yer.x + 20, Y - yer.y + 16];
      if (!hedefYer && p > 0 && q > 0 && p < YER_W - 1 && q < YER_H - 1 && acik(X, Y)) { hedefYer = yer; boyanan = [X, Y]; }
    }
    const [kx, ky] = [hedefYer.x - 20, hedefYer.y - 16], dibinde = (liste) => liste.filter((n) => katiKareler(n).some(([x, y]) => Math.hypot(x - boyanan[0], y - boyanan[1]) <= 2)).map((n) => n.ad);
    // Testin kendi ficisi, yerin ortasinda: orada bitki yok, kilidi baska bir seyi kaldirmaz
    const OZELLIK = [{ name: 'deneme', type: 'string', value: 'testin ficisi' }], fici = oku('assets/tilesets/meadow_nesne.tsj').tiles.find((t) => t.type === 'fici');
    const setGid = (t, set) => t.tilesets.find((s) => s.source.includes(`${set}.`)).firstgid;
    const ficili = (ac, x, boya) => ac(hedefYer.no, (t, kat) => {
      kat('nesneler').objects.push({ id: t.nextobjectid++, gid: setGid(t, 'meadow_nesne') + fici.id, x: x * 16 - fici.imagewidth / 2, y: 16 * 16, width: fici.imagewidth, height: fici.imageheight, rotation: 0, visible: true, name: '', type: '', properties: OZELLIK });
      if (boya) kat('yol').data[(boyanan[1] - ky) * YER_W + boyanan[0] - kx] = setGid(t, 'bolge_zemin') + bolgeId('toprak_yol', 15, 0);
    });
    const ficileri = (r) => (r.tmj ? nesneleri(r.tmj, haritaAc(r.tmj, REL)).filter(({ n }) => n.props.deneme) : []), yerinde = (l, x) => l.length === 1 && l[0].oz === JSON.stringify(['fici', (kx + x) * 16, (ky + 16) * 16, false, OZELLIK]);
    const once = uret((ac) => ficili(ac, 18)), sonra = uret((ac) => ficili(ac, 22, true), once.yazilan), [ilki, ikincisi] = [ficileri(once), ficileri(sonra)];
    ok('4.7 dosyaya eklenen nesne ciktida yerinde, ozelligiyle; tasininca yeni yerinde, eskisi kalmaz', yerinde(ilki, 18) && yerinde(ikincisi, 22), `yer ${hedefYer.no}; ${ilki.map((q) => q.oz)} -> ${ikincisi.map((q) => q.oz)}${sonra.tmj ? '' : sonra.cikti.slice(0, 400)}`);
    const m = sonra.tmj && haritaAc(sonra.tmj, REL), yolda = m ? bitOf(m, sonra.tmj.layers.find((l) => l.name === 'yol').data, boyanan[1] * W + boyanan[0]) : 0;
    const onceki = dibinde(bitkiler), kalan = m ? dibinde(nesneleriCoz(m).slice(son + 1)) : [];
    ok('4.7 dosyada boyanan toprak ciktida yol; iki karo yanindaki agac, kaya kalkar', yolda === 15 && onceki.length > 0 && !kalan.length, `${boyanan}; once ${onceki}, sonra ${ilk(kalan)}`);
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }
}

/* ------------------------------------------------------------------ 4.8 */
{
  const belge = fs.readFileSync(abs('docs/CONTENT.md'), 'utf8').split(/^## 50\. /m)[1]?.split(/^## /m)[0] ?? '';
  const eksik = [...TARIF.yerler.map((y) => yerDosyasi(y.no)), '`yol`', '`kum`', '`nesneler`', '`spawns`', '`altlik_'].filter((s) => !belge.includes(s));
  ok('4.8 CONTENT.md 50: 36 dosya adi ve katmanlar', !eksik.length, ilk(eksik));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
