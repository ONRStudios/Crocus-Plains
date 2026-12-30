/**
 * GECE - ates bocegi, pencere ve fener parlamasi, kapi onundeki sicak havuz.
 * Sahte saatle GERCEK istemci modullerini surer (sentetik kaynaklar, gercek
 * Meadowbrook ve gercek bina maskeleri); sunucu gerekmez. Tarayici olmadigi
 * icin resim ve tuval sahte: sahte Image diskteki PNG'yi okur, sahte cizim
 * baglami her drawImage'i (ad, birlesim kipi, alfa, konum) kaydeder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePNG } from '../tools/png.js';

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

const yukle = (p) => import(pathToFileURL(`${ROOT}/${p}`).href);
const { ATES_ESIGI, atesVakti, AtesBocekleri, emitKumeleri, HAVUZ_DY, titreme, isikTohumu, parlamaAlfa } = await yukle('client/js/canli/gece.js');
const { CanliDunya } = await yukle('client/js/canli/dunya.js');
const { TAVAN, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { Renderer } = await yukle('client/js/render/renderer.js');
const { ClientWorld } = await yukle('client/js/world.js');
const { Data, loadImages, loadSurfaceMasks, PATHS } = await yukle('client/js/assets.js');
const { CANLI_CIZIM, canliUrlleri } = await yukle('shared/canliCizim.js');
const { SURFACE, classifyMask } = await yukle('shared/surface.js');
const { ambientLight } = await yukle('shared/formulas.js');
const { NESNE, nesneleriCoz } = await yukle('shared/nesne.js');
const { TiledMap } = await yukle('shared/tiledMap.js');
const { readTilesetDefs } = await yukle('server/game/tilesetDefs.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const esitJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const yakin = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const oku = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const kaynak = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const GECE = { disari: true, ambiyans: 0.1 };
const AKSAM = { disari: true, ambiyans: 0.6 };
const ICERI = { disari: false, ambiyans: 0.1 };
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const bosListeler = () => ({ suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] });

/** Tek sistemi CanliDunya sirasiyla surer; havuzda gorulen butun bocekleri biriktirir. */
function surucu(sis, { gorus = HER_YER, ortam = GECE } = {}) {
  const L = bosListeler();
  const b = { gorus, ortam, yuruyenler: [], agaclar: [] };
  const gorulen = new Set();
  return {
    L, b, gorulen,
    adim(t) {
      for (const k of Object.keys(L)) L[k].length = 0;
      sis.adim(t, b);
      sis.topla(L, t, b);
      for (const p of sis.havuz.dizi) gorulen.add(p);
    },
    sur(t0, t1, dt = 1 / 30) { for (let t = t0; t <= t1 + 1e-9; t += dt) this.adim(t); },
  };
}

const nes = (id, x, y, props = {}) => ({ id, ad: 'x', x, y, w: 16, h: 16, flipX: false, props });

console.log('=== GECE ===\n');

/* --- 7.1 / 7.2: ATES BOCEGI VAKTI ------------------------------------------- */
ok('7.1 ates bocegi vakti: disarida 0.1 evet, 0.55 hayir, ic mekanda hayir', atesVakti({ disari: true, ambiyans: 0.1 })
  && !atesVakti({ disari: true, ambiyans: 0.55 }) && !atesVakti({ disari: false, ambiyans: 0.1 })
  && ATES_ESIGI === 0.35 && atesVakti({ disari: true, ambiyans: 0.35 }) === true && atesVakti({ disari: false, ambiyans: 0.1 }) === false);

const R = kaynak('client/js/render/renderer.js');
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
const sira = (metin, parca) => { const i = metin.indexOf(parca); return i < 0 ? Infinity : i; };

ok('7.2 firtina gunduzu ates bocegi yok: renderer ambiyansIsigi kullanir', govde(R, 'render').includes('ambiyansIsigi()')
  && kaynak('client/js/world.js').includes('ambiyansIsigi()'));

{
  // Gercek gun fazlari ve hava: aksamin karanliga gecisinde firtina perdeyi esigin altina indirir
  const gun = oku('data/daycycle.json'), hava = oku('data/weather.json');
  Data.dayPhases = gun.phases;
  Data.weatherTypes = Object.fromEntries(hava.types.map((x) => [x.id, x]));
  let tGecis = null;
  for (let t = 0.5; t < 0.6 && tGecis === null; t += 0.0005) {
    const a = ambientLight(t, gun.phases);
    if (a > 0.4 && a < 0.45) tGecis = t;
  }
  const W = new ClientWorld();
  W.timeOfDay = tGecis; W.weather = 'storm'; W.weatherPrev = 'storm'; W.weatherAt = 0;
  const perde = W.currentLight(), amb = W.ambiyansIsigi();
  const carpansiz = tGecis !== null && yakin(amb, ambientLight(tGecis, gun.phases)) && perde < amb - 0.05;
  const firtinadaYok = atesVakti({ disari: true, ambiyans: perde }) && !atesVakti({ disari: true, ambiyans: amb });
  W.indoor = true; W.light = 0.2;
  const icMekan = W.ambiyansIsigi() === 0.2;
  const eskiFaz = Data.dayPhases; Data.dayPhases = []; W.indoor = false; W.light = 0.7;
  const fazsiz = W.ambiyansIsigi() === 0.7;
  Data.dayPhases = eskiFaz;
  ok('7.2b ambiyansIsigi hava carpansiz (firtinali aksamda perde esik altinda, ambiyans ustunde); ic mekanda ve fazsizken sunucu isigi',
    carpansiz && firtinadaYok && icMekan && fazsiz, `perde ${perde?.toFixed(3)}, ambiyans ${amb?.toFixed(3)}`);
}

/* --- 7.3 - 7.5: ATES BOCEKLERI ---------------------------------------------- */
const kaynaklar = [
  nes(1, 200, 300, { canli: 'yusufcuk' }),
  nes(2, 400, 300, { uzunOt: true }),
  nes(3, 600, 300, { canli: 'kelebek' }),          // kaynak degil
  nes(4, 800, 300, { uzunOt: false }),             // kaynak degil
];
const kaynakYakininda = (p) => kaynaklar.slice(0, 2).some((n) => p.x0 >= n.x - 12 - 1e-9 && p.x0 <= n.x + 12 + 1e-9
  && p.y0 <= n.y - 4 + 1e-9 && p.y0 >= n.y - 18 - 1e-9);
{
  const sis = new AtesBocekleri({ nesneler: kaynaklar, rng: tohumluRng(11) });
  const d = surucu(sis);
  d.sur(100, 110);
  const gece = d.gorulen.size;
  d.b.ortam = AKSAM;
  const once = new Set(d.gorulen);
  d.adim(110.5);
  const hemenSonraVar = d.L.gece.length > 0 && d.L.delik.length === d.L.gece.length;
  d.sur(110.5 + 1 / 30, 117.01);
  const sonraDogan = [...d.gorulen].filter((p) => !once.has(p)).length;
  const yediSonraBos = sis.havuz.dizi.length === 0 && d.L.gece.length === 0 && d.L.delik.length === 0;
  const ic = new AtesBocekleri({ nesneler: kaynaklar, rng: tohumluRng(11) });
  const di = surucu(ic, { ortam: ICERI });
  di.sur(100, 110);
  ok('7.3 vakit bitince yeni dogum yok, var olanlar en cok 7 sn\'de biter', sonraDogan === 0 && yediSonraBos
    && gece > 10 && hemenSonraVar && di.gorulen.size === 0,
    `gece ${gece}, sonra ${sonraDogan}, ic mekan ${di.gorulen.size}`);
}
{
  const sis = new AtesBocekleri({ nesneler: kaynaklar, rng: tohumluRng(5) });
  const d = surucu(sis);
  let enCokBocek = 0, alfaDogru = true, kontrol = 0;
  for (let t = 100; t <= 140; t += 1 / 30) {
    d.adim(t);
    enCokBocek = Math.max(enCokBocek, sis.havuz.dizi.length);
    for (const p of d.L.gece) {
      const yas = t - p.t0;
      kontrol++;
      if (!(p.ad === 'ates' && yakin(p.alfa, Math.sin(yas / p.omur * Math.PI))
        && yakin(p.x, p.x0 + Math.sin(yas * 0.9 + p.faz) * 8) && yakin(p.y, p.y0 + Math.cos(yas * 0.7 + p.faz) * 5)
        && p.kare === (Math.sin(yas * 6 + p.faz) > 0 ? 1 : 0))) alfaDogru = false;
    }
  }
  const bocekler = [...d.gorulen];
  const omurlu = bocekler.every((p) => p.omur >= 4 && p.omur <= 7);
  const t0lar = [...new Set(bocekler.map((p) => p.t0))].sort((a, b) => a - b);
  const farklar = t0lar.slice(1).map((t, i) => t - t0lar[i]);
  const araDogru = farklar.length > 20 && farklar.every((f) => yakin(f / 0.22, Math.round(f / 0.22), 1e-6))
    && yakin(Math.min(...farklar), 0.22);
  const ikiTur = bocekler.some((p) => Math.abs(p.x0 - 200) <= 12) && bocekler.some((p) => Math.abs(p.x0 - 400) <= 12);
  // yalniz gorusteki kaynaktan: gorus yalniz 1. kaynagi icine aliyor
  const dar = surucu(new AtesBocekleri({ nesneler: kaynaklar, rng: tohumluRng(5) }), { gorus: { x0: 150, y0: 250, x1: 250, y1: 350 } });
  dar.sur(100, 110);
  const darDogru = dar.gorulen.size > 10 && [...dar.gorulen].every((p) => Math.abs(p.x0 - 200) <= 12);
  ok('7.4 kaynak saz ve uzun ot, 0.22 sn, 4-7 sn, tavan 26, alfa sin', bocekler.every(kaynakYakininda) && enCokBocek <= 26 && alfaDogru
    && enCokBocek > 15 && TAVAN.ates === 26 && sis.havuz.tavan === TAVAN.ates && omurlu && araDogru && ikiTur && darDogru && kontrol > 100,
    `${bocekler.length} bocek, en cok ${enCokBocek}, ${kontrol} denetim`);

  const L = d.L;
  ok('7.5 her bocege bir parilti ve bir delik', L.gece.length === L.delik.length && L.delik.every((p) => p.ad === 'ates_isik')
    && L.gece.length > 0 && L.gece.every((p, i) => L.delik[i].x === p.x && L.delik[i].y === p.y && L.delik[i].alfa === p.alfa)
    && L.delik.every((q, i) => q !== L.gece[i]), `${L.gece.length} bocek`);
}

/* --- 7.6 / 7.7: EMIT KUMELERI ----------------------------------------------- */
const E = SURFACE.EMIT;
/** w x h sinif dizisine [x, y] piksellerini EMIT yazar. */
const boya = (cls, imgW, pikseller) => { for (const [x, y] of pikseller) cls[y * imgW + x] = E; return cls; };
const kare2 = (x, y) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
// 12x8: iki 2x2 pencere (x 2-3 ve 8-9, y 2-3), tek basina bir piksel (5,6), bir de TOP kumesi
const sentetik = boya(new Uint8Array(12 * 8), 12, [...kare2(2, 2), ...kare2(8, 2), [5, 6]]);
sentetik[7 * 12 + 0] = SURFACE.TOP; sentetik[7 * 12 + 1] = SURFACE.TOP; sentetik[7 * 12 + 2] = SURFACE.TOP;
// 24x8 serit: 0. kare sentetikle ayni, 1. karede tek pencere (yerel x 0-1, y 4-5: kare sinirinda, 0. kareye tasmaz)
const serit = new Uint8Array(24 * 8);
for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) serit[y * 24 + x] = sentetik[y * 12 + x];
boya(serit, 24, [...kare2(12, 4), [11, 4], [11, 5]]);
const ikinciKare = emitKumeleri(serit, 24, 12, 12, 8);
ok('7.6 emitKumeleri: iki pencere iki kume, tek piksel sayilmaz, kare ofseti', esitJson(emitKumeleri(sentetik, 12, 0, 12, 8),
  [{ dx: -3, dy: -5, n: 4 }, { dx: 3, dy: -5, n: 4 }]) && emitKumeleri(sentetik, 12, 0, 12, 8).length === 2 && ikinciKare.length === 1
  && esitJson(ikinciKare, [{ dx: -5, dy: -3, n: 4 }]),
  JSON.stringify(ikinciKare));

// 12x8: kayitli (kafesli) pencere - dort 2x2 cam, aralarinda 1 px EMIT olmayan kayit (x 2-3 | 5-6, y 1-2 | 4-5);
// sagda 3 px bosluklu ayri bir pencere (x 10-11, y 1-2) birlesmez
const kafes = boya(new Uint8Array(12 * 8), 12, [...kare2(2, 1), ...kare2(5, 1), ...kare2(2, 4), ...kare2(5, 4), ...kare2(10, 1)]);
const kafesK = emitKumeleri(kafes, 12, 0, 12, 8);
ok('7.6b kayitli pencere tek aciklik: 2 px\'e kadar bosluklu kumeler birlesir, n toplanir, merkez n agirlikli',
  esitJson(kafesK, [{ dx: -1, dy: -4, n: 16 }, { dx: 5, dy: -6, n: 4 }]), JSON.stringify(kafesK));

const maskeOku = (rel) => {
  const d = decodePNG(fs.readFileSync(path.join(ROOT, rel)));
  return { w: d.width, h: d.height, cls: classifyMask(d.rgba, d.width * d.height) };
};
const hanM = maskeOku('assets/sprites/dunya/bina_han.yuzey.png');
const hanKume = emitKumeleri(hanM.cls, hanM.w, 0, 128, 112);
const icinde = (k) => k.n >= 3 && k.dx >= -64 && k.dx <= 64 && k.dy <= 0 && k.dy >= -112;
const fenerM = maskeOku('assets/sprites/dunya/fener.yuzey.png');
const fenerKume = emitKumeleri(fenerM.cls, fenerM.w, 0, 12, 38);
/** Iki kumenin merkezleri (Chebyshev) en az `px` uzakta mi? Kayitli pencerenin camlari 5-7 px arayla dizilir. */
const ayriKumeler = (K, px) => K.every((a, i) => K.every((b, j) => j <= i || Math.max(Math.abs(a.dx - b.dx), Math.abs(a.dy - b.dy)) > px));
const demirciM = maskeOku('assets/sprites/dunya/bina_demirci.yuzey.png');
const demirciKume = emitKumeleri(demirciM.cls, demirciM.w, 0, demirciM.w, demirciM.h);
ok('7.7 gercek bina maskesi: en az 2 pencere, hepsi resmin icinde', hanKume.length >= 2 && hanKume.every(icinde)
  && ayriKumeler(hanKume, 4) && ayriKumeler(hanKume, 8) && ayriKumeler(demirciKume, 8)
  && hanKume.some((k) => -k.dy <= HAVUZ_DY) && hanKume.some((k) => -k.dy > HAVUZ_DY) && HAVUZ_DY === 48
  && hanKume.every((k, i) => i === 0 || hanKume[i - 1].dx <= k.dx)
  && fenerKume.length === 1 && fenerKume[0].dx === 0 && fenerKume[0].dy < -HAVUZ_DY / 2,
  `han ${hanKume.length} kume (${hanKume.filter((k) => -k.dy <= HAVUZ_DY).length} zeminde), demirci ${demirciKume.length}, fener ${JSON.stringify(fenerKume)}`);

/* --- 7.8: PARLAMA VE TITREME ------------------------------------------------ */
const titremeler = [];
for (let t = 0; t < 30; t += 0.013) for (const faz of [0, 1.7, 4.2]) titremeler.push(titreme(t, faz));
ok('7.8 parlama: gunduz 0, aksam ~0.49, gece 1; titreme 0.65-1', parlamaAlfa(1) === 0 && yakin(parlamaAlfa(0.55), 0.489, 0.01)
  && parlamaAlfa(0.1) === 1 && titremeler.every((v) => v >= 0.65 && v <= 1)
  && parlamaAlfa(0.98) === 0 && parlamaAlfa(0) === 1
  && Math.max(...titremeler) - Math.min(...titremeler) > 0.2);

/* --- 7.9: CIZIM SIRASI (kaynak denetimi) ----------------------------------- */
const dl = govde(R, '_isiklariIsle'), perde = govde(R, '_drawLight'), r = govde(R, 'render');      // yardimcilar Task 4'teki gibi
ok('7.9 renderer: delik isik tuvaline destination-out, parilti perdeden sonra', sira(dl, '_drawLitFaces(') < sira(dl, 'delik')
  && sira(dl, 'delik') < Infinity && sira(perde, '_isiklariIsle(') < sira(perde, 'drawImage(this.lightCanvas') && sira(r, '_drawLight(list') < sira(r, '_drawParilti('));
// Yagmur perdenin ustundeyken zifiri gecede beyaz beyaz yagiyordu: hava perdeden once, yalniz yildirim sonra
ok('7.9b yagmur ve sis karanligin altinda, yildirim ustunde', sira(r, '_drawEntity(') < sira(r, '_drawWeather(') && sira(r, '_drawWeather(') < sira(r, '_drawLight(list')
  && sira(r, '_drawParilti(') < sira(r, '_drawBolts(') && sira(govde(R, '_drawWeather'), '_drawBolts(') === Infinity);

/* --- 7.10 - 7.12: RENDERER (sahte resim, sahte tuval) ---------------------- */
// Sahte Image: diskteki gercek PNG'yi okur (adres "/assets/...?v=...")
globalThis.Image = class {
  set src(v) {
    this._src = v;
    const yol = path.join(ROOT, v.split('?')[0]);
    setTimeout(() => {
      if (!fs.existsSync(yol)) { this.onerror(); return; }
      const d = decodePNG(fs.readFileSync(yol));
      this.width = d.width; this.height = d.height; this.rgba = d.rgba;
      this.onload();
    }, 0);
  }
  get src() { return this._src; }
};
// Sahte tuval: surfaceSplit'in okudugu pikseller resmin kendi pikselleri
globalThis.document = {
  createElement: () => {
    const g = { _im: null, drawImage(im) { this._im = im; }, getImageData() { return { data: this._im.rgba }; }, putImageData() {} };
    return { width: 0, height: 0, getContext: () => g };
  },
};
globalThis.ImageData = class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };

const mb = (() => {
  const yol = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
  const json = JSON.parse(fs.readFileSync(yol, 'utf8'));
  return new TiledMap(json, 'assets/maps/meadowbrook.tmj', { tilesetDefs: readTilesetDefs(json, yol) });
})();
const nesneler = nesneleriCoz(mb);
const han = nesneler.find((n) => n.dosya === 'dunya/bina_han.png');
const fener = nesneler.find((n) => n.isik && n.dosya === 'dunya/fener.png');
const papatya = nesneler.find((n) => n.dosya === 'dunya/papatya.png');

{
  const sahte = { _emitler: new Map(), _emitNesne: new WeakMap() };
  const emit = (n) => Renderer.prototype._emitNoktalari.call(sahte, n);
  const yuklenmeden = emit(han);
  const tekrarDener = yuklenmeden === null && sahte._emitler.size === 0 && !sahte._emitNesne.has(han);
  await loadImages([han, fener, papatya].map((n) => PATHS.sprite(n.dosya)));
  await loadSurfaceMasks([han, fener].map((n) => PATHS.sprite(n.dosya)));
  const e1 = emit(han), e2 = emit(han), ep = emit(papatya), ef = emit(fener);
  // ayni resimli baska nesne ortak (metin anahtarli) onbellekten ayni diziyi alir
  const kopya = { ...han };
  const ortak = emit(kopya) === e1 && sahte._emitler.size === 3;
  // nesneye yazilmis sonuc: ortak onbellek bosalsa da ayni dizi doner (metin anahtari kurulmaz, yeniden hesap yok)
  sahte._emitler.clear();
  const nesnede = emit(han) === e1 && emit(kopya) === e1 && sahte._emitNesne.get(han) === e1 && sahte._emitler.size === 0;
  ok('7.10 _emitNoktalari: resim yokken null (hicbir onbellege yazmaz), sonra gercek maskenin kumeleri; nesneye ve resme onbellekli, maskesiz []',
    tekrarDener && esitJson(e1, hanKume) && e1 === e2 && Array.isArray(ep) && ep.length === 0 && ep === emit(papatya)
    && esitJson(ef, fenerKume) && ortak && nesnede, `once ${yuklenmeden}, han ${e1?.length}, papatya ${ep?.length}, ortak ${ortak}, nesnede ${nesnede}`);
}

await loadImages(canliUrlleri().map(PATHS.sprite));

/** drawImage'i (ad, kip, alfa, hedef) kaydeden sahte cizim baglami; save/restore kip ve alfayi tasir. */
function kayitci() {
  return {
    globalCompositeOperation: 'source-over', globalAlpha: 1, log: [], _yigin: [],
    save() { this._yigin.push([this.globalCompositeOperation, this.globalAlpha]); },
    restore() { [this.globalCompositeOperation, this.globalAlpha] = this._yigin.pop(); },
    translate() {}, scale() {}, setTransform() {},
    drawImage(im, sx, sy, sw, sh, dx, dy) {
      this.log.push({ ad: /canli\/(\w+)\.png/.exec(im._src)?.[1], kip: this.globalCompositeOperation, alfa: this.globalAlpha, dx, dy });
    },
  };
}
const hanAyna = { ...han, x: 300, flipX: true };
const ogeler = [han, fener, hanAyna, papatya].map((n) => ({ e: { t: NESNE, id: `n${n.id}`, n }, sx: 0, sy: 0 }));
ogeler.push({ e: { t: 'canli' }, sx: 0, sy: 0 });
const bocek = { ad: 'ates', kare: 1, x: 500, y: 400, ayna: false, alfa: 0.6, sira: 400 };
const bocekIsik = { ad: 'ates_isik', kare: 0, x: 500, y: 400, ayna: false, alfa: 0.6, sira: 400 };
const cam = { x: 0, y: 0, w: 1024, h: 768 };
const sahteR = (isik) => ({
  world: { currentLight: () => isik }, cam, canli: { listeler: { gece: [bocek], delik: [bocekIsik] } },
  _emitler: new Map(), _emitNesne: new WeakMap(), _isikParca: { ad: '', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 },
  _emitNoktalari: Renderer.prototype._emitNoktalari, _geceGucu: Renderer.prototype._geceGucu,
});
const hedef = (ad, x, y) => ({ dx: Math.round(x - CANLI_CIZIM[ad].ox - cam.x), dy: Math.round(y - CANLI_CIZIM[ad].oy - cam.y) });
const ayniYer = (k, h) => k.dx === h.dx && k.dy === h.dy;

{
  const zeminde = hanKume.filter((k) => -k.dy <= HAVUZ_DY);
  const lc = kayitci();
  lc.globalAlpha = 0.3;                          // onceki gecisten kalan alfa sifirlanmali
  Renderer.prototype._delikleriAc.call(sahteR(0.1), lc, ogeler, 0.1);
  const zemin = lc.log.filter((k) => k.ad === 'zemin_isik');
  const beklenen = [
    ...zeminde.map((k) => hedef('zemin_isik', han.x + k.dx, han.y + 4)),
    ...zeminde.map((k) => hedef('zemin_isik', hanAyna.x - k.dx, hanAyna.y + 4)),
  ];
  const delik = lc.log.filter((k) => k.ad === 'ates_isik');
  const yerler = zemin.length === beklenen.length && zemin.every((k, i) => ayniYer(k, beklenen[i]));
  const lc2 = kayitci();
  Renderer.prototype._delikleriAc.call(sahteR(0.55), lc2, ogeler, 0.55);
  const aksamAlfa = lc2.log.filter((k) => k.ad === 'zemin_isik').every((k) => yakin(k.alfa, 0.7 * parlamaAlfa(0.55)));
  ok('7.11 isik tuvali: bocek delikleri ve isiksiz binanin zemin pencerelerine sicak havuz (destination-out, 0.7 x parlama, aynali binada -dx); kip ve alfa geri doner',
    delik.length === 1 && delik[0].kip === 'destination-out' && yakin(delik[0].alfa, 0.6) && ayniYer(delik[0], hedef('ates_isik', 500, 400))
    && zeminde.length > 0 && yerler && zemin.every((k) => k.kip === 'destination-out' && yakin(k.alfa, 0.7))
    && lc.log.every((k) => k.ad === 'zemin_isik' || k.ad === 'ates_isik') && aksamAlfa
    && lc.globalCompositeOperation === 'source-over' && lc.globalAlpha === 1,
    `${zemin.length} havuz, ${delik.length} delik`);
}

{
  const t = 12.345;
  const ctx = kayitci();
  const s = sahteR(0.1); s.ctx = ctx;
  Renderer.prototype._drawParilti.call(s, ogeler, t * 1000);
  const pencere = ctx.log.filter((k) => k.ad === 'pencere_isik');
  const fenerIsik = ctx.log.filter((k) => k.ad === 'fener_isik');
  const ates = ctx.log.filter((k) => k.ad === 'ates');
  const beklenenPencere = [
    ...hanKume.map((k) => hedef('pencere_isik', han.x + k.dx, han.y + k.dy)),
    ...hanKume.map((k) => hedef('pencere_isik', hanAyna.x - k.dx, hanAyna.y + k.dy)),
  ];
  const pencereDogru = pencere.length === beklenenPencere.length && pencere.every((k, i) => ayniYer(k, beklenenPencere[i])
    && k.kip === 'lighter' && k.alfa === 1);
  const fenerDogru = fenerIsik.length === 1 && fenerIsik[0].kip === 'lighter'
    && yakin(fenerIsik[0].alfa, titreme(t, isikTohumu(`m${fener.id}`))) && ayniYer(fenerIsik[0], hedef('fener_isik', fener.x + fenerKume[0].dx, fener.y + fenerKume[0].dy));
  const sonda = ates.length === 1 && ates[0].kip === 'source-over' && ctx.log.indexOf(ates[0]) === ctx.log.length - 1;

  const ctx2 = kayitci(); const s2 = sahteR(0.55); s2.ctx = ctx2;
  Renderer.prototype._drawParilti.call(s2, ogeler, t * 1000);
  const a = parlamaAlfa(0.55);
  const aksam = ctx2.log.filter((k) => k.ad === 'pencere_isik').every((k) => yakin(k.alfa, a))
    && ctx2.log.filter((k) => k.ad === 'fener_isik').every((k) => yakin(k.alfa, a * titreme(t, isikTohumu(`m${fener.id}`))));
  const ctx3 = kayitci(); const s3 = sahteR(0.99); s3.ctx = ctx3;
  Renderer.prototype._drawParilti.call(s3, ogeler, t * 1000);
  ok('7.12 parilti: pencere halesi (lighter, alfa a), fenere titreyen hale, sonra ates bocekleri source-over; gunduz hic; kip geri doner',
    pencereDogru && fenerDogru && sonda && aksam && ctx3.log.length === 0
    && ctx.globalCompositeOperation === 'source-over' && ctx.globalAlpha === 1,
    `${pencere.length} pencere, ${fenerIsik.length} fener, ${ates.length} bocek`);
}

/* --- 2.1: ISIK TURUNE GORE HALE --------------------------------------------- */
{
  const t = 3.21;
  const hale = (isik) => {
    const ctx = kayitci(); const s = sahteR(0.1); s.ctx = ctx; s.canli = null;
    const n = { ...fener, isik };
    Renderer.prototype._drawParilti.call(s, [{ e: { t: NESNE, id: 'h', n }, sx: 0, sy: 0 }], t * 1000);
    return ctx.log;
  };
  const dogru = [['lantern', 'fener_isik'], ['firepit', 'kor_isik'], ['cigdem', 'cigdem_isik']].every(([isik, ad]) => {
    const l = hale(isik);
    return l.length === 1 && l[0].ad === ad && l[0].kip === 'lighter' && yakin(l[0].alfa, titreme(t, isikTohumu(`m${fener.id}`)))
      && ayniYer(l[0], hedef(ad, fener.x + fenerKume[0].dx, fener.y + fenerKume[0].dy));
  });
  const isiksiz = hale('');
  ok('2.1 hale rengi isik turunden: lantern fener_isik, firepit kor_isik, cigdem cigdem_isik (titreyen); isiksiz pencere_isik',
    dogru && isiksiz.length === 1 && isiksiz[0].ad === 'pencere_isik' && yakin(isiksiz[0].alfa, 1));
}

/* --- 7.13: CANLI DUNYA (gercek Meadowbrook) -------------------------------- */
{
  const dunya = new CanliDunya({ map: mb, nesneler, tohum: 1234 });
  const ad = (s) => s.constructor.name;
  // gece sistemi 13. sirada: arkasina yalniz yuruyus efektleri eklendi (Gorev 8)
  const son = dunya.sistemler[13];
  const kaynakSayisi = nesneler.filter((n) => n.props?.canli === 'yusufcuk' || n.props?.uzunOt === true).length;
  const eski = 'Baliklar,Akintilar,Dalgaciklar,Isiltilar,Ordekler,Kurbagalar,Serceler,Kelebekler,Yusufcuklar,Yapraklar,Tohumlar,Bulutlar,Dumanlar';
  const kam = { x: 800, y: 340, w: 240, h: 160 };
  for (let t = 100; t <= 110; t += 1 / 30) dunya.adim(t, kam, GECE, [], []);
  const geceSayi = dunya.listeler.gece.length;
  const gunduz = new CanliDunya({ map: mb, nesneler, tohum: 1234 });
  for (let t = 100; t <= 110; t += 1 / 30) gunduz.adim(t, kam, AKSAM, [], []);
  ok('7.13 canli dunya: ates bocekleri eski akislardan sonra (eski akislar aynen), kaynak saz + uzun ot; golde gece var, aksam yok',
    son instanceof AtesBocekleri && dunya.sistemler.slice(0, 13).map(ad).join(',') === eski
    && son.kaynaklar.length === kaynakSayisi && kaynakSayisi > 50 && geceSayi > 0
    && dunya.listeler.delik.length === geceSayi && gunduz.listeler.gece.length === 0 && gunduz.listeler.delik.length === 0,
    `${kaynakSayisi} kaynak, golde ${geceSayi} bocek`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
