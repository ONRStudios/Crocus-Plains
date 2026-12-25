/**
 * YERLER BUYUK HARITADA - tools/gen-bolge.js, assets/maps/yer/*.tmj -> assets/maps/meadowbrook_ovasi.tmj. Sunucu gerekmez.
 *
 *   4.1 her yer dosyasinin her nesnesi kaymis yerinde, ayni yon, ozellik ve sirayla; topragin her kosesi yol
 *   4.2 yol acikligi: yerin kati nesnesi hicbir yolun ortasina 1 karodan yakin degil
 *   4.3 meydandan varilir: binalarin onu, harabenin, agilin, tarlanin ve mezarligin ici, sunak, iki kapinin alti
 *   4.4 iskele su ustunde yurunur, yani yurunmez; yikik koprunun uclari yurunur, arasi yurunmez
 *   4.5 yer dosyalarindaki her isikli nesne haritada isik verir; isik duvar karesinde degil
 *   4.6 bitki yer nesnesinin ustune gelmez, acilan toprakta bitmez; yer nesneleri kapali cep birakmaz
 *   4.7 arac: eksik ya da bozuk yer dosyasi uretimi durdurur; dosyadaki degisiklik haritaya gelir
 *   4.8 CONTENT.md 50: 33 dosya ve katmanlar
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
import { nesneleriCoz, tabanHucreleri, cizimKutusu } from '../shared/nesne.js';
import { lightsFromMap } from '../shared/light.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { bolgeId } from '../tools/dunya/bolgeDuzen.js';
import { TARIF } from '../tools/bolge/tarif.js';
import { YER_TARIFI } from '../tools/bolge/yerTarif.js';
import { yolEgrileri } from '../tools/bolge/arazi.js';
import { yerDosyasi } from '../tools/bolge/yer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const REL = 'assets/maps/meadowbrook_ovasi.tmj', YER_REL = 'assets/maps/yer';
const { W, H } = TARIF, YER_W = 40, YER_H = 28;

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const ilk = (liste, n = 8) => `${liste.length}${liste.length ? `: ${liste.slice(0, n).join(' | ')}` : ''}`;

console.log('=== YERLER BUYUK HARITADA ===\n');

/* ------------------------------------------------------------------ yukleme */
const haritaAc = (tmj, rel) => new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, abs(rel)) });
/** { n: cozulmus nesne, oz: ad, ayak noktasi (buyuk haritada px), yon ve kendi ozellikleri }; dx, dy: pencerenin kaymasi, px. */
function nesneleri(tmj, map, dx = 0, dy = 0) {
  const ham = new Map((tmj.layers.find((l) => l.name === 'nesneler')?.objects ?? []).map((o) => [o.id, o]));
  return nesneleriCoz(map).map((n) => ({ n, oz: JSON.stringify([n.ad, n.x + dx, n.y + dy, n.flipX, ham.get(n.id).properties ?? []]) }));
}
const bitOf = (map, data, i) => { const k = data?.[i] ? map.tileInfo(data[i]) : null; return k ? k.local % 16 : 0; };

const metin = fs.readFileSync(abs(REL), 'utf8'), tmj = JSON.parse(metin), map = haritaAc(tmj, REL);
const katman = (ad) => tmj.layers.find((l) => l.name === ad);
const buyukBit = (ad, x, y) => bitOf(map, katman(ad).data, y * W + x);
const buyuk = nesneleri(tmj, map);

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
  return { no: yer.no, kx, ky, nesneler: nesneleri(t, m, kx * 16, ky * 16), boya };
});
const dosyadaki = dosyalar.flatMap(({ no, nesneler }) => nesneler.map((q) => ({ no, ...q })));

/* Yerlerin nesneleri buyuk haritada tek parca durur: once kasaba ve yapilar, sonra yerler, en sonda bitkiler. */
const bas = buyuk.findIndex((q) => q.oz === dosyadaki[0].oz), son = bas < 0 ? buyuk.length : bas + dosyadaki.length;
/** Yerlerin buyuk haritadaki nesneleri: { no, n }. */
const yerinkiler = bas < 0 ? [] : buyuk.slice(bas, son).map(({ n }, i) => ({ no: dosyadaki[i].no, n }));
const bitkiler = buyuk.slice(son).map((q) => q.n);
const olan = (...adlar) => yerinkiler.filter((q) => adlar.includes(q.n.ad));
const yeri = ({ no, n }) => `${no} ${n.ad} ${(n.x / 16).toFixed(1)},${(n.y / 16).toFixed(1)}`;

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

/* ------------------------------------------------------------------ 4.1 */
{
  const eksik = dosyadaki.filter((q, i) => buyuk[bas + i]?.oz !== q.oz).map((q) => `${yeri(q)} (yerin kendi karosu)`);
  ok('4.1 yer dosyalarindaki her nesne buyuk haritada: kaymis yerinde, yonu, ozellikleri ve sirasiyla', bas >= 0 && !eksik.length, `${dosyadaki.length} nesne; eksik ${ilk(eksik)}`);
  const YER_ADLARI = new Set(oku('assets/tilesets/yer_nesne.tsj').tiles.map((t) => t.type)), yerSeti = (liste) => liste.filter(({ n }) => YER_ADLARI.has(n.ad)).length;
  ok('4.1 yer_nesne sayisi dosyalardakiyle esit (fazlasi, iki kez geleni yok)', yerSeti(buyuk) === yerSeti(dosyadaki), `${yerSeti(buyuk)} / ${yerSeti(dosyadaki)}`);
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
  ok('4.1 yer dosyalarinda boyanan her kose buyuk haritada yol ya da kum', !yolsuz.length, `${kose} kose; ${ilk(yolsuz)}`);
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
  ok('4.2 yerin kati nesnesi yolun ve patikanin ortasina 1 karodan yakin degil', yerinkiler.length > 0 && noktalar.length > 4000 && !yakin.length, ilk(yakin));
}

/* ------------------------------------------------------------------ 4.3 */
/** Kapinin altindan gecilen kareler: ust parcanin ayak satirinda, ortasina 1 karodan yakin (kapi karo cizgisindeyse iki kare). */
const kapiKareleri = (n) => { const o = n.x / 16, y = Math.ceil(n.y / 16) - 1; return [-2, -1, 0, 1].map((i) => Math.floor(o) + i).filter((x) => Math.abs(x + 0.5 - o) < 1).map((x) => [x, y]); };
{
  /** Dosyalarda olan nesneler icin; hicbiri yoksa kontrol gecer ve oyle soylenir. */
  const hepsi = (ad, liste, kosul) => {
    const kalan = liste.filter((q) => !kosul(q.n));
    ok(`4.3 ${ad}`, yerinkiler.length > 0 && !kalan.length, liste.length ? `${liste.length} nesne; varilmayan ${ilk(kalan.map(yeri))}` : 'dosyalarda yok');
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
  ok('4.3 mezarligin kapisi kapaninca icine varilmaz', yerinkiler.length > 0 && !sizan.length, elDegmemis ? ilk(sizan.map(yeri)) : 'cit elle degismis, bakilmadi');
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
  ok('4.4 iskelenin her tahtasina varilir, altinda su var', yerinkiler.length > 0 && !kuru.length && (!iskeleler.length || ustunde > 0), `${iskeleler.length} parca, su ustunde ${ustunde} kare; ${ilk(kuru)}`);
  ok('4.4 iskelenin iki yanindaki su yurunmez', yerinkiler.length > 0 && !islak.length, ilk(islak));

  const uclar = olan('yikik_kopru_k', 'yikik_kopru_g'), kopuk = uclar.filter((q) => !tabanHucreleri(q.n).every(([x, y]) => varilir(x, y))).map(yeri);
  ok('4.4 yikik koprunun saglam tahtalarina kendi kiyisindan varilir', yerinkiler.length > 0 && !kopuk.length, ilk(kopuk));
  const [k, g] = ['yikik_kopru_k', 'yikik_kopru_g'].map((ad) => olan(ad)[0]?.n);
  if (k && g) {
    const satir = (n, f) => f(...tabanHucreleri(n).map(([, y]) => y)), sutun = [...new Set([k, g].flatMap((n) => tabanHucreleri(n).map(([x]) => x)))];
    let kapali = 0, enUzun = 0;                               // ust uste, hicbir sutunu yurunmeyen satirlar (kiyinin kumu tahtanin onune tasabilir)
    for (let y = satir(k, Math.max) + 1; y < satir(g, Math.min); y++) { kapali = sutun.some((x) => yurunur(x, y)) ? 0 : kapali + 1; enUzun = Math.max(enUzun, kapali); }
    ok('4.4 yikik koprunun iki ucu arasinda en az 4 satir yurunmez', enUzun >= 4, `${enUzun} satir`);
  }
}

/* ------------------------------------------------------------------ 4.5 */
{
  const isiklar = new Map(lightsFromMap(map, oku('data/lights.json')).map((l) => [l.id, l])), say = {}, isiksiz = [], yutulan = [];
  const isikli = dosyadaki.map((q, i) => ({ no: q.no, tur: q.n.isik, n: yerinkiler[i]?.n })).filter((q) => q.tur);
  for (const { no, tur, n } of isikli) {
    const l = isiklar.get(n?.id);
    if (!l || l.kind !== tur || l.x !== n.x || l.y !== n.y - n.isikY) { isiksiz.push(`${no} ${tur}`); continue; }
    say[tur] = (say[tur] || 0) + 1;
    const x = Math.floor(l.x / 16), y = Math.floor(l.y / 16), g = katman('collision_oto').data[y * W + x];
    if (g && map.tileInfo(g).name === 'duvar') yutulan.push(`${yeri({ no, n })}: ${x},${y}`);
  }
  ok('4.5 yer dosyalarindaki her isikli nesne haritada kendi turunde isik verir', !isiksiz.length, `${JSON.stringify(say)}; ${ilk(isiksiz)}`);
  ok('4.5 isik duvar karesinde degil (duvar isigi yutar)', yerinkiler.length > 0 && !yutulan.length, ilk(yutulan));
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
  ok('4.6 hicbir bitkinin ayagi yer nesnesinin resminde degil', yerinkiler.length > 0 && !ustunde.length, ilk(ustunde));
  ok('4.6 yer nesnesinin tabanina binen bitki yok', yerinkiler.length > 0 && !binen.length, ilk(binen));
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
  ok('4.6 yer nesneleri kapali cep birakmaz (adacik haric)', yerinkiler.length > 0 && !cepler.length, ilk(cepler));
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
      return { durdu: r.status === 1 && yazilan === (eski ?? null), cikti: (r.stdout + r.stderr).trim(), tmj: r.status === 0 && yazilan ? JSON.parse(yazilan) : null };
    };
    const eksik = uret(() => fs.rmSync(dosya(9)), metin);
    ok('4.7 eksik yer dosyasi: cikis 1, dosyayi ve ne yapilacagini soyler, eski harita kalir', eksik.durdu && /yer\/09-kafatasi\.tmj: dosya yok.*npm run gen:yerler/.test(eksik.cikti), eksik.cikti.slice(0, 400));
    ok('4.7 sorun yalniz iletiyle soylenir, kod satiri basilmaz', !/\n\s+at /.test(eksik.cikti), eksik.cikti.slice(0, 400));
    const yabanci = uret((ac) => ac(3, (t) => { t.layers.push({ id: 900, name: 'notlar', type: 'objectgroup', objects: [], visible: true, opacity: 1, x: 0, y: 0 }); }));
    ok('4.7 yabanci katman: cikis 1, dosyayi ve katmani soyler, yazmaz', yabanci.durdu && /yer\/03-kule\.tmj "notlar" katmanı tanınmıyor/.test(yabanci.cikti), yabanci.cikti.slice(0, 400));

    // Kulenin haritasinda bir nesne bir karo kayar ve ozellik alir; el degmemis bir yere toprak boyanir
    const yer = TARIF.yerler[2], [kx, ky] = [yer.x - 20, yer.y - 16], OZELLIK = [{ name: 'ari', type: 'bool', value: true }];
    let tasinan, boyanan;
    const elle = uret((ac) => ac(yer.no, (t, kat) => {
      tasinan = kat('nesneler').objects.find((o) => o.x > 32 && o.x + o.width < YER_W * 16 - 32);
      tasinan.x += 16; tasinan.properties = OZELLIK;
      // Butun komsulari yalin cim olan ilk kare
      const dolu = (i) => t.layers.some((l) => l.data?.[i] && !['altlik_cim', 'altlik_acik_cim', 'altlik_doga'].includes(l.name));
      for (let y = 4; y < YER_H - 4 && !boyanan; y++) for (let x = 4; x < YER_W - 4 && !boyanan; x++) if ([-1, 0, 1].every((b) => [-1, 0, 1].every((a) => !dolu((y + b) * YER_W + x + a)))) boyanan = [x, y];
      kat('yol').data[boyanan[1] * YER_W + boyanan[0]] = t.tilesets.find((s) => s.source.includes('bolge_zemin')).firstgid + bolgeId('toprak_yol', 15, 0);
    }));
    const m = elle.tmj && haritaAc(elle.tmj, REL), gelen = m ? nesneleri(elle.tmj, m) : [], ayak = { x: tasinan.x + tasinan.width / 2 + kx * 16, y: tasinan.y + ky * 16 };
    const burada = gelen.filter(({ n }) => n.x === ayak.x && n.y === ayak.y && n.w === tasinan.width && n.h === tasinan.height);
    ok('4.7 dosyada tasinan nesne ciktida yeni yerinde, ozelligiyle; eskisi kalmaz', burada.length === 1 && burada[0].oz.endsWith(`${JSON.stringify(OZELLIK)}]`)
      && !gelen.some(({ n }) => n.ad === burada[0].n.ad && n.x === ayak.x - 16 && n.y === ayak.y), burada.length ? burada[0].oz : elle.cikti.slice(0, 400));
    const [ax, ay] = [kx + boyanan[0], ky + boyanan[1]], yolda = m ? bitOf(m, elle.tmj.layers.find((l) => l.name === 'yol').data, ay * W + ax) : 0;
    const dibinde = gelen.slice(m ? gelen.length - 10000 : 0).filter(({ n }) => tabanHucreleri(n).some(([x, y]) => Math.hypot(x - ax, y - ay) <= 2)).map(({ n }) => n.ad);
    ok('4.7 dosyada boyanan toprak ciktida yol; agac, kaya dibine dusmez', yolda === 15 && !dibinde.length, `${ax},${ay}; ${ilk(dibinde)}`);
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }
}

/* ------------------------------------------------------------------ 4.8 */
{
  const belge = fs.readFileSync(abs('docs/CONTENT.md'), 'utf8').split(/^## 50\. /m)[1]?.split(/^## /m)[0] ?? '';
  const eksik = [...TARIF.yerler.map((y) => yerDosyasi(y.no)), '`yol`', '`kum`', '`nesneler`', '`altlik_'].filter((s) => !belge.includes(s));
  ok('4.8 CONTENT.md 50: 33 dosya adi ve katmanlar', !eksik.length, ilk(eksik));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
