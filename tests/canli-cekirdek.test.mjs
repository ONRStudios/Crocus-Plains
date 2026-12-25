/**
 * CANLI DUNYA CEKIRDEGI - kare hizindan bagimsiz dogum, 2 sn telafi, tavan,
 * zemin turu (Wang kose biti) ve su izgarasi. Sunucu gerektirmez; sahte saatle
 * GERCEK istemci modulunu surer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Tarayicidaki "/shared/..." mutlak yollarini diske bagla
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('/shared/')) {
      return { url: pathToFileURL(ROOT + specifier).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { zamanla, Havuz, TAVAN, TELAFI_SN, gorusKutusu, kutuda, tohumluRng, aralik, sec } =
  await import(pathToFileURL(`${ROOT}/client/js/canli/zaman.js`).href);
const { zeminTablosu, koseBiti, ayakZemini, suIzgarasi } =
  await import(pathToFileURL(`${ROOT}/shared/zeminTuru.js`).href);
const { TiledMap } = await import(pathToFileURL(`${ROOT}/shared/tiledMap.js`).href);
const { readTilesetDefs } = await import(pathToFileURL(`${ROOT}/server/game/tilesetDefs.js`).href);
const { hash } = await import(pathToFileURL(`${ROOT}/shared/nesne.js`).href);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const esitJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const yakin = (a, b) => Math.abs(a - b) < 1e-6;

/* --- SAHTE SAAT ------------------------------------------------------------ */
const T0 = 10;

/** Deneme sistemi: 0.1 sn'de bir dogum, omur 1-3 sn, kendi tohumlu akisi. */
function sistemKur() {
  const s = { saat: {}, havuz: new Havuz(30), rng: tohumluRng(7), dogan: 0, enEskiT0: Infinity };
  s.adim = (t) => {
    const n = zamanla(s.saat, 'a', 0.1, t, (td) => {
      s.dogan++;
      s.enEskiT0 = Math.min(s.enEskiT0, td);
      s.havuz.ekle({ t0: td, omur: aralik(s.rng, 1, 3) });
    });
    s.havuz.temizle(t);
    return n;
  };
  return s;
}
/** fps hizinda T0'dan T0+sn'ye adimlar; bitiste sistemi dondurur. */
function kos(fps, sn) {
  const s = sistemKur();
  const kare = Math.round(sn * fps);
  for (let k = 0; k <= kare; k++) s.adim(T0 + k / fps);
  return s;
}
const anlik = (s) => s.havuz.dizi.map((p) => [Math.round(p.t0 * 1e6) / 1e6, Math.round(p.omur * 1e6) / 1e6]);

/* --- 2.1 - 2.5: ZAMAN ------------------------------------------------------- */
const ilk = [];
zamanla({}, 'x', 0.1, 10, (t) => ilk.push(t));
ok('2.1 ilk cagri son 2 sn\'yi doldurur, dogum zamanlari yayilir',
  ilk.length === 20 && yakin(ilk[0], 8.1) && yakin(ilk[19], 10), `${ilk.length} dogum`);
ok('2.1b telafi siniri 2 sn', TELAFI_SN === 2);

ok('2.2 60 ve 4 kare/sn ayni parcaciklari verir', esitJson(anlik(kos(60, 30)), anlik(kos(4, 30))));

const bosluk = kos(60, 5);
const once = bosluk.dogan;
bosluk.enEskiT0 = Infinity;
bosluk.dogan = 0;
bosluk.adim(T0 + 5 + 5); // 5 sn kare yok
ok('2.3 5 sn bosluk: en cok 2 sn telafi', bosluk.dogan <= 20 && bosluk.enEskiT0 >= 15 - 2 - 1e-6,
  `once ${once}, bosluk ${bosluk.dogan}, en eski ${bosluk.enEskiT0.toFixed(3)}`);

const arka = kos(60, 5);
arka.dogan = 0;
arka.adim(T0 + 5 + 300); // 300 sn arka sekme
ok('2.4 300 sn arka sekme: patlama yok, tavan asilmaz', arka.dogan <= 20 && arka.havuz.dizi.length <= 30,
  `dogan ${arka.dogan}, boy ${arka.havuz.dizi.length}`);

const h = new Havuz(2);
const a1 = h.ekle({ t0: 0, omur: 5 }), a2 = h.ekle({ t0: 1, omur: 5 });
const doluEkle = h.ekle({ t0: 2, omur: 5 });
const ref = h.dizi;
const olmusAtilip = h.ekle({ t0: 6, omur: 1 }) && h.dizi.length === 1 && h.dizi[0].t0 === 6;
ok('2.5 dolu havuz yeni dogumu reddeder, dogum aninda olmus olanlar once atilir',
  a1 && a2 && doluEkle === false && olmusAtilip && h.dizi === ref);

const sirali = new Havuz(10);
[[0, 1], [0, 9], [1, 1], [1, 9]].forEach(([t0, omur]) => sirali.ekle({ t0, omur }));
const siraRef = sirali.dizi;
sirali.temizle(5);
ok('2.5b temizle yerinde ve sira korunur', sirali.dizi === siraRef && esitJson(sirali.dizi.map((p) => p.omur), [9, 9]));

ok('2.5c TAVAN tablosu', TAVAN.ordek === 3 && TAVAN.iz === 140 && TAVAN.dalgacik === 30 && TAVAN.yarasa === 12 && Object.keys(TAVAN).length === 22);

ok('2.6 gorus kutusu kamera + pay', esitJson(gorusKutusu({ x: 100, y: 50, w: 320, h: 180 }, 48), { x0: 52, y0: 2, x1: 468, y1: 278 }));
const hedef = {};
ok('2.6b gorusKutusu hedefe yazar, kutuda sinirlari icerir',
  gorusKutusu({ x: 0, y: 0, w: 10, h: 10 }, 5, hedef) === hedef && kutuda(hedef, -5, 15) && !kutuda(hedef, -6, 0));

const ilk10 = (r) => Array.from({ length: 10 }, r);
ok('2.7 tohumluRng belirli ve [0,1)', esitJson(ilk10(tohumluRng(5)), ilk10(tohumluRng(5)))
  && ilk10(tohumluRng(5)).every((v) => v >= 0 && v < 1) && !esitJson(ilk10(tohumluRng(5)), ilk10(tohumluRng(6))));
ok('2.7b sec ve aralik', sec(() => 0.99, ['a', 'b', 'c']) === 'c' && aralik(() => 0.5, 2, 4) === 3);
ok('2.7c hash disari acik ve [0,1)', typeof hash === 'function' && hash(3, 4) >= 0 && hash(3, 4) < 1 && hash(3, 4) === hash(3, 4));

/* --- ZEMIN: sentetik harita -------------------------------------------------- */
const defs = {
  '../tilesets/zemin.tsj': {
    name: 'zemin', tilecount: 3,
    tiles: [{ id: 0, type: 'cim' }, { id: 1, type: 'yol' }, { id: 2, type: 'yol' }],
    wangsets: [
      { name: 'yol', type: 'corner', colors: [{ name: 'yol', tile: 1 }], wangtiles: [
        { tileid: 1, wangid: [0, 0, 0, 0, 0, 0, 0, 1] },   // yalniz sol ust
        { tileid: 2, wangid: [1, 1, 1, 1, 1, 1, 1, 1] },   // tam
      ] },
      { name: 'kenar', type: 'edge', colors: [{ name: 'yanlis' }], wangtiles: [{ tileid: 0, wangid: [1, 0, 0, 0, 0, 0, 0, 0] }] },
    ],
  },
};
const katman = (ad, data) => ({ name: ad, type: 'tilelayer', width: 2, height: 2, data });
const json = {
  type: 'map', width: 2, height: 2, tilewidth: 16, tileheight: 16,
  tilesets: [{ firstgid: 1, source: '../tilesets/zemin.tsj' }],
  layers: [
    katman('cim', [1, 1, 1, 1]),
    katman('yol', [2, 0, 0, 3]),           // (0,0) yalniz sol ust yol; (1,1) tam yol
    { ...katman('overlay', [3, 3, 3, 3]) }, // aboveEntities: sayilmaz
    katman('collision', [0, 0, 0, 0]),      // uyari vermesin
  ],
};
const m1 = new TiledMap(json, 'assets/maps/x.tmj', { tilesetDefs: defs });
const t1 = zeminTablosu(m1);

ok('2.8 zemin tablosu: Wang karosunun turu ve biti, tam cim 15',
  t1.get(2).tur === 'yol' && t1.get(2).bit === 1 && t1.get(3).bit === 15
  && t1.get(1).tur === 'cim' && t1.get(1).bit === 15);
ok('2.8b yalniz corner takimlari okunur (edge takimi yok sayilir)', ![...t1.values()].some((e) => e.tur === 'yanlis'));
ok('2.8c kose biti ceyrege gore', koseBiti(3, 3) === 1 && koseBiti(12, 3) === 2 && koseBiti(3, 12) === 4 && koseBiti(12, 12) === 8
  && koseBiti(16 + 3, 32 + 12) === 4);
ok('2.9 ayak zemini ceyrege gore (sentetik: cim ustune yalniz sol ust yol)',
  ayakZemini(m1, t1, 3, 3) === 'yol' && ayakZemini(m1, t1, 12, 3) === 'cim' && ayakZemini(m1, t1, 3, 12) === 'cim');
ok('2.9b tam yol karosunun her ceyregi yol, harita disi null, overlay sayilmaz',
  [[19, 19], [28, 19], [19, 28], [28, 28]].every(([x, y]) => ayakZemini(m1, t1, x, y) === 'yol')
  && ayakZemini(m1, t1, -1, 3) === null && ayakZemini(m1, t1, 99, 3) === null);

/* --- ZEMIN: gercek Meadowbrook ------------------------------------------------ */
const mbYol = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
const mbJson = JSON.parse(fs.readFileSync(mbYol, 'utf8'));
const mb = new TiledMap(mbJson, 'assets/maps/meadowbrook.tmj', { tilesetDefs: readTilesetDefs(mbJson, mbYol) });
const tb = zeminTablosu(mb);

/** Katmanda tam (bit 15) karosu `tur` olan, ustunde (daha ust katmanlarda) karo olmayan ilk hucrenin ortasi (piksel). */
function tamOrta(katmanAdi, tur) {
  const L = mb.layer(katmanAdi);
  const digerleri = mb.tileLayers.slice(mb.tileLayers.indexOf(L) + 1);
  for (let i = 0; i < L.data.length; i++) {
    const e = tb.get(L.data[i]);
    if (e && e.tur === tur && e.bit === 15 && digerleri.every((k) => !k.data[i])) return [(i % mb.width) * 16 + 8, Math.floor(i / mb.width) * 16 + 8];
  }
  return null;
}
const tamYol = tamOrta('yol', 'yol'), tamKum = tamOrta('kum', 'kum'), tamSu = tamOrta('su', 'su');
ok('2.10 Meadowbrook: tam yol, kum ve su karosunun ortasi dogru tur',
  tamYol && tamKum && tamSu
  && ayakZemini(mb, tb, ...tamYol) === 'yol' && ayakZemini(mb, tb, ...tamKum) === 'kum' && ayakZemini(mb, tb, ...tamSu) === 'su');

const su = suIzgarasi(mb, tb);
const suHucreleri = [], derinler = [];
for (let i = 0; i < su.length; i++) { if (su[i] > 0) suHucreleri.push(i); if (su[i] === 2) derinler.push(i); }
// gol ortasi: derin hucrelerin agirlik merkezine en yakin derin hucre
let mx = 0, my = 0;
for (const i of derinler) { mx += i % mb.width; my += Math.floor(i / mb.width); }
mx /= derinler.length; my /= derinler.length;
const golOrtasi = derinler.length ? derinler.reduce((en, i) =>
  (Math.hypot(i % mb.width - mx, Math.floor(i / mb.width) - my) < Math.hypot(en % mb.width - mx, Math.floor(en / mb.width) - my) ? i : en)) : -1;
// Gercek veri: su hucresi kati, YALNIZ kopru ve basamak tasi altindakiler (yurunebilir) haric
const kopruKutulari = mbJson.layers.find((l) => l.name === 'nesneler').objects
  .filter((o) => o.gid && /^(kopru|basamak)/.test(mb.tileName(o.gid)))
  .map((o) => ({ x0: o.x, y0: o.y - o.height, x1: o.x + o.width, y1: o.y }));
const kopruAltinda = (i) => {
  const cx = (i % mb.width) * 16 + 8, cy = Math.floor(i / mb.width) * 16 + 8;
  return kopruKutulari.some((k) => cx >= k.x0 && cx <= k.x1 && cy >= k.y0 && cy <= k.y1);
};
const yurunebilirSu = suHucreleri.filter((i) => !mb.collision[i]);
ok('2.11 su izgarasi: su hucresi carpismada kati (kopru ve basamak tasi altinda haric), derin su icinde, gol ortasi derin',
  suHucreleri.length > 0 && yurunebilirSu.every(kopruAltinda) && derinler.every((i) => su[i] > 0) && su[golOrtasi] === 2,
  `su ${suHucreleri.length}, derin ${derinler.length}, kopru altinda ${yurunebilirSu.length}`);
ok('2.11b izgara boyutu harita kadar, kara hucresi 0',
  su.length === mb.width * mb.height && su.some((v) => v === 0));

/* --- 2.11c: SU IZGARASI BUTUN HARITALARDA KABA YOLLA AYNI ------------------------ */
for (const ad of ['meadowbrook', 'sinir_deneme', 'meadowbrook_ovasi']) {
  const yol = path.join(ROOT, `assets/maps/${ad}.tmj`), j = JSON.parse(fs.readFileSync(yol, 'utf8'));
  const m = new TiledMap(j, `assets/maps/${ad}.tmj`, { tilesetDefs: readTilesetDefs(j, yol) }), t = zeminTablosu(m);
  let sorgu = 0;
  const sayan = new Map(t); sayan.get = (g) => { sorgu++; return t.get(g); };
  const izgara = suIzgarasi(m, sayan);
  // Kaba yol: her karonun dort ceyregi tek tek sorulur
  let fark = 0, sulu = 0;
  for (let i = 0; i < izgara.length; i++) {
    const x = (i % m.width) * 16, y = Math.floor(i / m.width) * 16;
    const dort = [[4, 4], [12, 4], [4, 12], [12, 12]].map(([a, b]) => ayakZemini(m, t, x + a, y + b));
    if (izgara[i] !== (dort.every((q) => q === 'derin') ? 2 : dort.every((q) => q === 'su' || q === 'derin') ? 1 : 0)) fark++;
    if (['su', 'derin'].some((k) => m.layer(k)?.data[i])) sulu++;
  }
  ok(`2.11c ${ad}: su izgarasi kaba yolla birebir ayni`, izgara.length === m.width * m.height && fark === 0 && (sulu > 0) === izgara.some((v) => v > 0), `${fark} fark, ${sulu} sulu karo`);
  ok(`2.11d ${ad}: susuz karonun zemini sorulmaz (buyuk haritada acilis suresi)`, sorgu <= sulu * 4 * m.tileLayers.length, `${sorgu} sorgu, ${sulu} sulu karo`);
}

/* --- 2.12 / 2.13: HATA AYIKLAMA KANCALARI ------------------------------------ */
const { CanliDunya } = await import(pathToFileURL(`${ROOT}/client/js/canli/dunya.js`).href);
const { nesneleriCoz } = await import(pathToFileURL(`${ROOT}/shared/nesne.js`).href);
const kaynak = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
/** `ad(` ile baslayan metot tanimindan eslesen kapanis suslu parantezine kadar. */
function govde(metin, ad) {
  const m = new RegExp(`^[ \\t]*${ad}\\(`, 'm').exec(metin);
  if (!m) return '';
  let i = m.index + m[0].length, derin = 1;
  while (i < metin.length && derin > 0) { if (metin[i] === '(') derin++; else if (metin[i] === ')') derin--; i++; }
  let d = 0;
  for (let j = metin.indexOf('{', i); j >= 0 && j < metin.length; j++) {
    if (metin[j] === '{') d++;
    else if (metin[j] === '}' && --d === 0) return metin.slice(m.index, j + 1);
  }
  return '';
}

const mbNesneler = nesneleriCoz(mb);
const KAM = { x: 780, y: 340, w: 240, h: 160 };           // gol + dere
const ORTAM = { disari: true, ambiyans: 1 };
const YURUYEN = [{ id: 'oyuncu', x: 900, y: 430 }];
const KARE = 600;                                          // 10 sn
const TB = 100;

/** Butun sistem durumu: harita ve kapanislar atilir, sayilar 1e-3'e yuvarlanir. */
const ATLA = new Set(['map', 'tablo', 'su', 'nesneler', 'rng', 'izgara']);
function dok(v, ata = new Set()) {
  if (typeof v === 'number') return Math.round(v * 1e3) / 1e3;
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
  if (ata.has(v)) return '<ref>';        // ayni nesne bir kez yazilir (dongu ve komsu agi)
  ata.add(v);
  return Array.isArray(v) ? v.map((x) => dok(x, ata))
    : Object.fromEntries(Object.keys(v).filter((k) => !ATLA.has(k)).map((k) => [k, dok(v[k], ata)]));
}
const durum = (d) => dok(d.sistemler);
const listeBoylari = (d) => Object.fromEntries(Object.entries(d.listeler).map(([k, v]) => [k, v.length]));

const adimlarla = new CanliDunya({ map: mb, nesneler: mbNesneler, tohum: 99 });
for (let k = 0; k <= KARE; k++) adimlarla.adim(TB + k / 60, KAM, ORTAM, YURUYEN, []);
const ileriyle = new CanliDunya({ map: mb, nesneler: mbNesneler, tohum: 99 });
ileriyle.adim(TB, KAM, ORTAM, YURUYEN, []);
const yeniT = ileriyle.ileri(KARE / 60);
const dolu = JSON.stringify(durum(adimlarla)).length > 2000;
ok('2.12 ileri(10) 60 kare/sn adimlariyla ayni canli durumunu verir',
  esitJson(durum(ileriyle), durum(adimlarla)) && esitJson(listeBoylari(ileriyle), listeBoylari(adimlarla)) && dolu && yakin(yeniT, TB + KARE / 60),
  `${JSON.stringify(listeBoylari(adimlarla))}`);
const bos = new CanliDunya({ map: mb, nesneler: mbNesneler, tohum: 99 });
const bosSonuc = (() => { try { return bos.ileri(1); } catch { return 'hata'; } })();
ok('2.12b adim\'dan once ileri 0 dondurur ve bir sey yapmaz',
  bosSonuc === 0 && Object.values(bos.listeler).every((l) => l.length === 0), `dondu ${bosSonuc}`);

const RS = kaynak('client/js/render/renderer.js');
ok('2.13 hata ayiklama kancalari bagli', kaynak('client/js/main.js').includes('ileri: (sn) => renderer.ileri(sn)')
  && govde(RS, 'render').includes('this.zamanOfs') && govde(RS, 'kirp').includes('toDataURL'));

ok('2.14 ileriden sonra dogan ates zamanOfs kadar kaydirilir (ilk karede silinmez)',
  /const ts = simdi \+ this\.zamanOfs;[\s\S]{0,80}t0: ts \+ 180, until: ts \+ m\.fire\.ms/.test(govde(RS, 'addBolt')));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
