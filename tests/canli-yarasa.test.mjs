/**
 * YARASALAR - gece magara agzi ve kovuktan cikan yarasalar (client/js/canli/
 * yarasa.js). Sahte saatle gercek istemci modulu surulur; kaynak nesneler
 * sentetiktir (henuz hicbir haritada yok). Sunucu gerekmez.
 */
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

const yukle = (p) => import(pathToFileURL(`${ROOT}/${p}`).href);
const { Yarasalar, yarasaVakti, YARASA_KAYNAK } = await yukle('client/js/canli/yarasa.js');
const { CanliDunya } = await yukle('client/js/canli/dunya.js');
const { TAVAN, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { TiledMap } = await yukle('shared/tiledMap.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const GECE = { disari: true, ambiyans: 0.1 };
const YAGMUR = { disari: true, ambiyans: 0.1, yagis: true };
const GUNDUZ = { disari: true, ambiyans: 1 };
const ICERI = { disari: false, ambiyans: 0.1 };
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const BUYUK = { pixelWidth: 8000, pixelHeight: 8000 };

const nes = (id, x, y, props = { canli: 'yarasa' }) => ({ id, ad: 'x', x, y, w: 112, h: 80, props });
/** Kaynak noktasi: nesnenin ayagindan yuksekliginin 0.35'i yukarida. */
const agiz = (n) => ({ x: n.x, y: n.y - n.h * 0.35 });
const UC = [nes(1, 400, 400), nes(2, 470, 410), nes(3, 540, 400)];

function surucu(nesneler, { tohum = 3, map = null, gorus = HER_YER, ortam = GECE } = {}) {
  const sis = new Yarasalar({ nesneler, map, rng: tohumluRng(tohum) });
  const L = { suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] };
  const b = { gorus, ortam, yuruyenler: [], agaclar: [] };
  let delik = 0;
  const adim = (t) => {
    for (const k of Object.keys(L)) L[k].length = 0;
    sis.adim(t, b);
    sis.topla(L, t, b);
    delik += L.delik.length;
  };
  return { sis, L, b, adim, get delik() { return delik; } };
}

console.log('=== YARASALAR ===\n');

/* --- 2.2: SAYI, UZAKLIK, PURUZSUZLUK ----------------------------------------- */
for (const [ad, nesneler] of [['tek kaynak', [UC[0]]], ['uc kaynak', UC]]) {
  const d = surucu(nesneler);
  const gorulen = new Set(), son = new Map();
  let enCok = 0, enUzak = 0, enSicrama = 0, enAlfa = 0, listeDisi = 0, ilkKare = null, geri = 0;
  const yok = new Set();
  for (let k = 0; k <= 60 * 60; k++) {
    d.adim(100 + k / 60);
    ilkKare ??= d.L.gece.length;
    enCok = Math.max(enCok, d.L.gece.length);
    for (const p of d.L.gece) {
      gorulen.add(p);
      if (yok.has(p)) { geri++; yok.delete(p); }
      enUzak = Math.max(enUzak, Math.min(...nesneler.map((n) => Math.hypot(p.x - agiz(n).x, p.y - agiz(n).y))));
      enAlfa = Math.max(enAlfa, p.alfa);
      if (p.ad !== 'yarasa') listeDisi++;
      const o = son.get(p);
      if (o) enSicrama = Math.max(enSicrama, Math.hypot(p.x - o[0], p.y - o[1]));
    }
    for (const p of son.keys()) if (!d.L.gece.includes(p)) yok.add(p);
    son.clear();
    for (const p of d.L.gece) son.set(p, [p.x, p.y]);
  }
  const beklenen = nesneler.length * YARASA_KAYNAK;
  ok(`2.2 gece, ${ad}: kaynak basina 6, ekranda en cok 12, 130 px icinde, 1/60 sn'de 6 px'ten cok atlamaz, girip yine cikar`,
    YARASA_KAYNAK === 6 && TAVAN.yarasa === 12 && gorulen.size > 0 && gorulen.size <= beklenen
    && gorulen.size >= Math.min(beklenen, 12) && enCok <= 12 && enCok >= Math.min(beklenen, 12) - 2
    && enUzak <= 130 && enUzak > 40 && enSicrama > 0 && enSicrama <= 6 && enAlfa <= 0.8 && enAlfa > 0.7
    && listeDisi === 0 && ilkKare === 0 && geri > 0 && d.delik === 0,
    `${gorulen.size} yarasa, en cok ${enCok}, uzak ${enUzak.toFixed(0)}, sicrama ${enSicrama.toFixed(1)}, alfa ${enAlfa.toFixed(2)}`);
}

/* --- 2.3: VAKIT --------------------------------------------------------------- */
{
  let sayi = 0, delik = 0;
  for (const ortam of [GUNDUZ, YAGMUR, ICERI]) {
    const d = surucu(UC, { ortam });
    for (let k = 0; k <= 30 * 30; k++) { d.adim(100 + k / 30); sayi += d.L.gece.length; }
    delik += d.delik;
  }
  ok('2.3 gunduz, yagmurda ve ic mekanda hic yarasa yok, delik bos', sayi === 0 && delik === 0
    && yarasaVakti(GECE) && !yarasaVakti(GUNDUZ) && !yarasaVakti(YAGMUR) && !yarasaVakti(ICERI) && !yarasaVakti(null), `${sayi}`);
}

/* --- 2.4: YAGIS BASLAR VE BITER ------------------------------------------------ */
for (const [ad, ortam] of [['yagis', YAGMUR], ['sabah', GUNDUZ]]) {
  const d = surucu(UC);
  let t = 100;
  const sur = (sn, fn) => { for (let k = 0; k < Math.round(sn * 60); k++) { t += 1 / 60; d.adim(t); fn?.(); } };
  sur(12);
  const once = d.L.gece.length, alfalar = () => d.L.gece.reduce((s, p) => s + p.alfa, 0);
  const onceAlfa = alfalar();
  d.b.ortam = ortam;
  sur(1 / 60);
  const hemen = d.L.gece.length, hemenAlfa = alfalar();
  let artan = 0, sonAlfa = hemenAlfa;
  sur(0.6, () => { const a = alfalar(); if (a > sonAlfa + 1e-9) artan++; sonAlfa = a; });
  const sonra = d.L.gece.length;
  let kalan = 0;
  sur(20, () => { kalan += d.L.gece.length; });
  d.b.ortam = GECE;
  sur(1 / 60);
  const ilk = d.L.gece.length;
  const sayilar = [];
  sur(12, () => sayilar.push(d.L.gece.length));
  const ilkSaniye = sayilar[30];
  ok(`2.4 disaridayken ${ad}: ani kaybolma yok, 0.6 sn'de solar, vakit donunce kademeli cikar`,
    once >= 4 && hemen === once && hemenAlfa > onceAlfa * 0.8 && artan === 0 && sonra === 0 && kalan === 0
    && ilk === 0 && ilkSaniye < 8 && Math.max(...sayilar) >= 6,
    `once ${once}, hemen ${hemen}, 0.6 sn sonra ${sonra}, donuste 0.5 sn'de ${ilkSaniye}, en cok ${Math.max(...sayilar)}`);
}

/* --- 2.4b: KISA YAGIS ---------------------------------------------------------- */
{
  // ayni tohumlu iki kosu: biri kuru, digerine 0.2 sn yagis girip cikar; konumlar aynidir
  const kuru = surucu(UC.slice(0, 2)), d = surucu(UC.slice(0, 2));
  let t = 100;
  const adim = () => { t += 1 / 60; kuru.adim(t); d.adim(t); };
  for (let k = 0; k < 12 * 60; k++) adim();
  const izle = [];                       // kare kare: kuru kosunun her yarasasi ve islak kosudaki esi
  for (let k = 0; k < 42; k++) {
    d.b.ortam = k >= 1 && k <= 12 ? YAGMUR : GECE;
    adim();
    izle.push(new Map(kuru.L.gece.map((p) => [p, { kuru: p.alfa, islak: d.L.gece.find((q) => q.x === p.x && q.y === p.y)?.alfa ?? 0 }])));
  }
  // butun pencerede tam alfali (cikis/giris solmasinda olmayan) yarasalar
  const tam = [...izle[0].keys()].filter((p) => izle.every((s) => s.get(p)?.kuru === 0.8));
  let adimEnCok = 0, enAz = 1, sonda = 0;
  for (const p of tam) {
    let once = 0.8;
    for (const s of izle) { const a = s.get(p).islak; adimEnCok = Math.max(adimEnCok, Math.abs(a - once)); enAz = Math.min(enAz, a); once = a; }
    if (Math.abs(once - 0.8) < 1e-9) sonda++;
  }
  ok('2.4b 0.2 sn yagis: disaridaki yarasa kaybolmaz, geri belirir, alfa ani atlamaz',
    tam.length >= 3 && sonda === tam.length && enAz > 0.3 && enAz < 0.6 && adimEnCok <= 0.8 / 60 / 0.5 + 1e-9,
    `${sonda}/${tam.length} yarasa, en az alfa ${enAz.toFixed(2)}, karede en cok ${adimEnCok.toFixed(3)}`);
}

/* --- 2.5: KARE HIZI ------------------------------------------------------------ */
{
  const olc = (fps) => {
    const d = surucu(UC.slice(0, 2), { tohum: 9 }), l = [];  // 12 yarasa: tavan sirasi (kare anina bagli) karismaz
    d.adim(100);
    for (let k = 1; k <= fps * 30; k++) {
      d.adim(100 + k / fps);
      if (k % fps === 0) l.push(d.L.gece.map((p) => [p.x, p.y, p.alfa, p.kare]));
    }
    return l;
  };
  const a = olc(30), b = olc(144);
  const ayni = a.length === b.length && a.every((s, i) => s.length === b[i].length
    && s.every((p, j) => p.every((v, c) => Math.abs(v - b[i][j][c]) < 1e-6)));
  const toplam = a.reduce((s, x) => s + x.length, 0);
  ok('2.5 30 ve 144 fps: ayni tohumla ayni anda ayni konumlar', ayni && toplam > 50, `${toplam} konum`);
}

/* --- 2.6: UYUYAN KAYNAK ------------------------------------------------------- */
{
  const uzak = { x0: 3000, y0: 3000, x1: 3640, y1: 3360 };
  const d = surucu(UC, { map: BUYUK, gorus: uzak });
  let bos = 0, t = 100;
  for (; t < 110; t += 1 / 30) { d.adim(t); bos += d.L.gece.length; }
  const uyuyor = d.sis.uyanik === 0;
  // kaynak gorusten 120 px otede uyanik, 140 px otede uyur (tek kaynakla)
  const tek = surucu([UC[0]], { map: BUYUK, gorus: { x0: 520, y0: 200, x1: 1160, y1: 560 } });
  tek.adim(100);
  const yakinda = tek.sis.uyanik;
  tek.b.gorus = { x0: 540, y0: 200, x1: 1180, y1: 560 };
  tek.adim(100.1);
  const otede = tek.sis.uyanik;
  d.b.gorus = { x0: 200, y0: 200, x1: 840, y1: 560 };
  let gelen = 0;
  for (const son = t + 10; t < son; t += 1 / 30) { d.adim(t); gelen = Math.max(gelen, d.L.gece.length); }
  ok('2.6 kaynak uzaktayken (gorus + 128 px) uyur ve liste bos; yaklasinca yarasalar cikar',
    bos === 0 && uyuyor && yakinda === 6 && otede === 0 && gelen >= 6, `uzakta ${bos}, yakinda ${yakinda}, otede ${otede}, gelen ${gelen}`);
}

/* --- 2.7: CANLI DUNYAYA BAGLI -------------------------------------------------- */
{
  const bos = new Array(64 * 48).fill(0);
  const map = new TiledMap({
    type: 'map', width: 64, height: 48, tilewidth: 16, tileheight: 16, tilesets: [],
    layers: [{ id: 1, name: 'collision', type: 'tilelayer', width: 64, height: 48, data: bos }],
  }, 'assets/maps/x.tmj', { tilesetDefs: {} });
  const dunya = new CanliDunya({ map, nesneler: [...UC, nes(9, 100, 100, {})], tohum: 4 });
  for (let k = 0; k <= 10 * 30; k++) dunya.adim(100 + k / 30, { x: 200, y: 200, w: 640, h: 360 }, GECE, [], []);
  const n = dunya.listeler.gece.filter((p) => p.ad === 'yarasa').length;
  ok('2.7 canli dunya: yarasa sistemi listenin sonunda ve gece listesine yazar',
    dunya.sistemler.at(-1) instanceof Yarasalar && n > 0 && dunya.listeler.delik.length === 0, `${n} yarasa`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
