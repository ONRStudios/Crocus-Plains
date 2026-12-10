/**
 * HAVA CANLILARI - dusen yaprak, karahindiba tohumu, bulut golgesi, baca dumani.
 * Sahte saatle GERCEK istemci modullerini surer (sentetik kaynaklar + gercek
 * Meadowbrook); sunucu gerekmez.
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

const yukle = (p) => import(pathToFileURL(`${ROOT}/${p}`).href);
const { CanliDunya } = await yukle('client/js/canli/dunya.js');
const { Yapraklar, Tohumlar, Bulutlar, Dumanlar, agacKaynagiMi } = await yukle('client/js/canli/hava.js');
const { TAVAN, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { Renderer } = await yukle('client/js/render/renderer.js');
const { Data } = await yukle('client/js/assets.js');
const { ENTITY } = await yukle('shared/constants.js');
const { TiledMap } = await yukle('shared/tiledMap.js');
const { readTilesetDefs } = await yukle('server/game/tilesetDefs.js');
const { nesneleriCoz, hash } = await yukle('shared/nesne.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const yakin = (a, b, e = 1e-6) => Math.abs(a - b) < e;

const DISARI = { disari: true, ambiyans: 1 };
const ICERI = { disari: false, ambiyans: 1 };
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const bosListeler = () => ({ suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] });

/** Tek sistemi CanliDunya sirasiyla surer; havuzdaki butun parcaciklari biriktirir. */
function surucu(sis, { gorus = HER_YER, ortam = DISARI, agaclar = [] } = {}) {
  const L = bosListeler();
  const b = { gorus, ortam, yuruyenler: [], agaclar };
  const gorulen = new Set();
  return {
    L, b, gorulen,
    adim(t) {
      for (const k of Object.keys(L)) L[k].length = 0;
      sis.adim(t, b);
      sis.topla(L, t, b);
      for (const p of L.hava) gorulen.add(p);
    },
    sur(t0, t1, dt = 1 / 30) { for (let t = t0; t <= t1 + 1e-9; t += dt) this.adim(t); },
  };
}

const nes = (id, x, y, w, h, props = {}, flipX = false) => ({ id, ad: 'x', x, y, w, h, flipX, props });

console.log('=== HAVA CANLILARI ===\n');

/* --- 6.1 / 6.2: YAPRAKLAR --------------------------------------------------- */
{
  const agaclar = [
    nes(1, 200, 300, 60, 80, { canli: 'yaprak' }),
    nes(2, 600, 300, 60, 80, { canli: 'tac' }),
    nes(3, 900, 300, 30, 30, { canli: 'tohum' }),            // yaprak kaynagi degil
  ];
  const sis = new Yapraklar({ nesneler: agaclar, rng: tohumluRng(7) });
  const d = surucu(sis);
  let enCok = 0;
  for (let t = 100; t <= 140; t += 1 / 30) { d.adim(t); enCok = Math.max(enCok, sis.havuz.dizi.length); }
  const P = [...d.gorulen];
  const kaynakta = (p, n) => Math.abs(p.x0 - n.x) <= n.w * 0.3 + 1e-9 && Math.abs(p.y0 - (n.y - n.h * 0.6)) <= 4 + 1e-9;
  const kaynakTacinda = P.length > 20 && P.every((p) => kaynakta(p, agaclar[0]) || kaynakta(p, agaclar[1]));
  const tacTum = P.filter((p) => kaynakta(p, agaclar[1])).every((p) => p.ad === 'tac');
  const yaprakTum = P.filter((p) => kaynakta(p, agaclar[0])).every((p) => ['yaprak_t', 'yaprak_y', 'yaprak_h'].includes(p.ad));
  const renkler = new Set(P.filter((p) => kaynakta(p, agaclar[0])).map((p) => p.ad));
  ok('6.1 yapraklar gorunen agaclardan; pembe agac tac, digerleri uc yaprak rengi',
    kaynakTacinda && tacTum && yaprakTum && renkler.size === 3 && P.some((p) => p.ad === 'tac'),
    `${P.length} yaprak, renk ${[...renkler].join(',')}`);

  const omurSinirda = P.every((p) => p.omur >= 3.2 && p.omur <= 4.4 && p.dusus >= 9 && p.dusus <= 15);
  // kapali fonksiyon: dusus yaprak yas*dusus kadar iner
  d.L.hava.length = 0; sis.topla(d.L, 141, d.b);
  const q = d.L.hava.find((x) => 141 - x.t0 < x.omur && 141 - x.t0 >= 0);
  const yas = q ? 141 - q.t0 : 0;
  const konumDogru = q && yakin(q.y, q.y0 + yas * q.dusus) && yakin(q.x, q.x0 + Math.sin(yas * 2.2 + q.faz) * 6 + yas * 5)
    && q.kare === Math.floor(yas * 6 + q.faz) % 4 && yakin(q.alfa, Math.min(1, (q.omur - yas) * 1.5));
  ok('6.2 yaprak omru 3.2-4.4, dusus 9-15 px/sn, tavan 24, konum t\'nin kapali fonksiyonu',
    omurSinirda && enCok <= TAVAN.yaprak && enCok > 0 && TAVAN.yaprak === 24 && konumDogru, `en cok ${enCok}`);

  // kare hizindan bagimsiz: 10 fps ile 60 fps ayni sayida dogum (1 sn'lik hata payi ile)
  const sayim = (dt) => {
    const s = new Yapraklar({ nesneler: agaclar, rng: tohumluRng(7) });
    const dd = surucu(s); dd.sur(100, 130, dt); return dd.gorulen.size;
  };
  const a = sayim(1 / 10), bb = sayim(1 / 60);
  ok('6.2b dogum kare hizindan bagimsiz (10 fps ~ 60 fps)', Math.abs(a - bb) <= 3 && a > 20, `${a} / ${bb}`);
}

/* --- 6.3: KAYNAK AGACI ------------------------------------------------------ */
{
  const sis = new Yapraklar({ nesneler: [], rng: tohumluRng(3) });
  const agaclar = [{ x: 500, y: 500, w: 40, h: 60 }];
  const d = surucu(sis, { agaclar });
  d.sur(100, 120);
  const P = [...d.gorulen];
  const entityAgacindanDogdu = P.length > 10 && P.every((p) => Math.abs(p.x0 - 500) <= 12 + 1e-9 && Math.abs(p.y0 - (500 - 36)) <= 4 + 1e-9);
  const bos = new Yapraklar({ nesneler: [], rng: tohumluRng(3) });
  const d2 = surucu(bos); d2.sur(100, 120);
  ok('6.3 kaynak agaci yaprak dokur, tukenmis kutuk dokmez',
    agacKaynagiMi({ sallan: 'agac' }, 'full') && !agacKaynagiMi({ sallan: 'agac' }, 'empty')
    && !agacKaynagiMi({ sallan: 'ot' }, 'full') && !agacKaynagiMi(undefined, 'full') && entityAgacindanDogdu && d2.gorulen.size === 0,
    `${P.length} yaprak`);
}

/* --- 6.4: TOHUMLAR ---------------------------------------------------------- */
{
  const ciceklar = [];
  for (let i = 0; i < 40; i++) ciceklar.push(nes(100 + i, 100 + i * 10, 300, 16, 20, { canli: 'tohum' }));
  const sis = new Tohumlar({ nesneler: ciceklar, rng: tohumluRng(5) });
  const d = surucu(sis);
  let enCok = 0;
  for (let t = 100; t <= 150; t += 1 / 30) { d.adim(t); enCok = Math.max(enCok, sis.havuz.dizi.length); }
  const P = [...d.gorulen];
  const karahindibadan = P.length > 10 && P.every((p) => p.ad === 'tohum' && p.y0 === 300 - 20 + 2 && ciceklar.some((n) => n.x === p.x0));
  const omurlu = P.every((p) => p.omur >= 7 && p.omur <= 10);
  d.L.hava.length = 0; sis.topla(d.L, 151, d.b);
  const q = d.L.hava[0];
  const yas = q ? 151 - q.t0 : 0;
  const sagaYukari = q && q.x > q.x0 - 4 + yas * 7 - 1e-6 + 0 && yakin(q.x, q.x0 + yas * 7 + Math.sin(yas * 1.3 + q.faz) * 4)
    && yakin(q.y, q.y0 - yas * 2.4 + Math.sin(yas * 2.1 + q.faz) * 2) && q.kare === Math.floor(yas * 2) % 2
    && yakin(q.alfa, Math.min(1, yas * 2, (q.omur - yas) / 1.5));
  ok('6.4 tohum karahindibadan, 7-10 sn, saga ve yukari suzulur, tavan 12',
    karahindibadan && omurlu && sagaYukari && enCok <= TAVAN.tohum && enCok > 0 && TAVAN.tohum === 12, `en cok ${enCok}`);
}

/* --- 6.5: BULUTLAR ---------------------------------------------------------- */
{
  const sis = new Bulutlar({ genislik: 1024, yukseklik: 768 });
  const d = surucu(sis);
  d.adim(250);
  const sayi = d.L.bulut.length;
  const beklenenX = (i, t) => ((t * (4 + hash(i, 22)) + hash(i, 23) * (1024 + 180)) % (1024 + 140 + 40)) - 140 - 20;
  const beklenenY = (i) => (i + hash(i, 21)) / 5 * 768 - 32;
  const b0 = d.L.bulut.find((p) => yakin(p.y, beklenenY(0)));
  ok('6.5a bulut sayisi alana gore (1024x768 -> 5), x ve y formulu',
    sayi === 5 && b0 && yakin(b0.x, beklenenX(0, 250)) && b0.ad === 'bulut'
    && new Bulutlar({ genislik: 100, yukseklik: 100 }).bulutlar.length === 2
    && new Bulutlar({ genislik: 9999, yukseklik: 9999 }).bulutlar.length === TAVAN.bulut, `sayi ${sayi}`);

  const ic = surucu(new Bulutlar({ genislik: 1024, yukseklik: 768 }), { ortam: ICERI });
  ic.adim(250);
  const dar = surucu(new Bulutlar({ genislik: 1024, yukseklik: 768 }), { gorus: { x0: 0, y0: 0, x1: 50, y1: 50 } });
  dar.adim(250);
  ok('6.5b ic mekanda bulut yok; yalniz gorusle kesisenler', ic.L.bulut.length === 0 && dar.L.bulut.length < 5
    && dar.L.bulut.every((p) => p.x + 140 >= 0 && p.x <= 50 && p.y + 64 >= 0 && p.y <= 50), `dar ${dar.L.bulut.length}`);
}

/* --- 6.6: DUMAN ------------------------------------------------------------- */
{
  const bina = nes(1, 300, 400, 120, 100, { bacaX: 92, bacaY: 2 }, false);
  const ayna = nes(2, 700, 400, 120, 100, { bacaX: 92, bacaY: 2 }, true);
  const diger = nes(3, 900, 400, 50, 50, {});
  const sis = new Dumanlar({ nesneler: [bina, ayna, diger], rng: tohumluRng(9) });
  const d = surucu(sis);
  d.sur(100, 110);
  const P = [...d.gorulen];
  const bx = 300 - 60 + 92, ax = 700 - 60 + (120 - 92), by = 400 - 100 + 2;
  const bacada = P.length > 20 && P.every((p) => p.ad === 'duman' && p.y0 === by && (p.x0 === bx || p.x0 === ax));
  const aynaliDogru = P.some((p) => p.x0 === ax) && P.some((p) => p.x0 === bx);
  // her baca 0.55 sn'de bir
  const t0lar = P.filter((p) => p.x0 === bx).map((p) => p.t0).sort((a, c) => a - c);
  const aralikDogru = t0lar.length > 10 && t0lar.slice(1).every((t, i) => yakin(t - t0lar[i], 0.55, 1e-6));
  d.L.hava.length = 0; sis.topla(d.L, 111, d.b);
  const q = d.L.hava.find((x) => x.x0 === bx);
  const yas = q ? 111 - q.t0 : 0;
  const yukseliyor = q && q.omur === 3 && yakin(q.y, by - yas * 9) && yakin(q.x, bx + Math.sin(yas * 1.5 + q.faz) * 3 + yas * 4)
    && q.kare === Math.min(2, Math.floor(yas * 1.2)) && yakin(q.alfa, Math.max(0, 0.85 - yas / 3.2));
  ok('6.6 duman bacadan cikar (aynali binada aynali), 0.55 sn, 3 sn, yukselir',
    bacada && aynaliDogru && aralikDogru && yukseliyor && sis.havuz.tavan === TAVAN.duman, `${P.length} duman`);
}

/* --- 6.6b: BACALAR AYNI KAREDE GORUNSE DE ESZAMANLI TUTMAZ ----------------- */
{
  const a = nes(11, 300, 400, 120, 100, { bacaX: 92, bacaY: 2 });
  const c = nes(12, 700, 400, 120, 100, { bacaX: 92, bacaY: 2 });
  const sis = new Dumanlar({ nesneler: [a, c], rng: tohumluRng(9) });
  const d = surucu(sis);
  d.sur(100, 110);
  const ax = 300 - 60 + 92, cx = 700 - 60 + 92;
  const ta = [...d.gorulen].filter((p) => p.x0 === ax).map((p) => p.t0);
  const tc = [...d.gorulen].filter((p) => p.x0 === cx).map((p) => p.t0);
  const ortak = ta.filter((t) => tc.some((u) => Math.abs(t - u) < 0.01));
  ok('6.6b ayni karede gorunen iki baca ayni anlarda tutmaz (faz ofseti), her biri 0.55 sn',
    ta.length > 10 && tc.length > 10 && ortak.length === 0, `${ta.length}/${tc.length} duman, ortak ${ortak.length}`);
}

/* --- 6.3b: RENDERER _agaclariTopla ----------------------------------------- */
{
  Data.nodes = { agac: { sallan: 'agac', ayakPay: 3 }, tas: { sallan: '' } };
  const ent = (id, k, s, x, y) => [id, { id, t: ENTITY.NODE, k, s, rx: x, ry: y }];
  const sahte = {
    world: { entities: new Map([ent(1, 'agac', 'full', 100, 200), ent(2, 'agac', 'empty', 110, 200), ent(3, 'tas', 'full', 120, 200), ent(4, 'agac', 'full', 5000, 5000)]) },
    cam: { x: 0, y: 0, w: 480, h: 270 }, _agacDizi: [], _agacNesne: [],
    _spriteBoxOf: () => ({ w: 40, h: 60 }),
  };
  const a1 = Renderer.prototype._agaclariTopla.call(sahte);
  const o1 = a1[0], ilkDizi = a1;
  const a2 = Renderer.prototype._agaclariTopla.call(sahte);
  ok('6.3b renderer: yalniz dolu kaynak agaci, gorus icinde, ayak + ayakPay; dizi ve nesne yeniden kullanilir',
    a1.length === 1 && o1.x === 100 && o1.y === 203 && o1.w === 40 && o1.h === 60 && a2 === ilkDizi && a2[0] === o1,
    JSON.stringify(a1));

  // uzak agac icin kutu hesabi (nesne uretimi) yapilmaz; yuksek tacli yakin agac yine alinir
  let kutuSayisi = 0;
  const sahte2 = {
    world: { entities: new Map([ent(1, 'agac', 'full', 100, 200), ent(2, 'agac', 'full', 5000, 5000), ent(3, 'agac', 'full', -4000, 100), ent(4, 'agac', 'full', 200, 9000),
      ent(5, 'agac', 'full', 240, 270 + 48 + 150)]) },
    cam: { x: 0, y: 0, w: 480, h: 270 }, _agacDizi: [], _agacNesne: [],
    _spriteBoxOf: () => { kutuSayisi++; return { w: 40, h: 200 }; },
  };
  const a3 = Renderer.prototype._agaclariTopla.call(sahte2);
  ok('6.3c renderer: gorus disindaki agac icin sprite kutusu hesaplanmaz; yuksek tacli agac (ayak pay disinda, tepe iceride) alinir',
    kutuSayisi <= 3 && a3.length === 2 && a3.some((o) => o.x === 100) && a3.some((o) => o.x === 240), `${kutuSayisi} kutu, ${a3.length} agac`);
}

/* --- 6.7: GORUS DISI -------------------------------------------------------- */
{
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/maps/meadowbrook.tmj'), 'utf8'));
  const yol = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
  const mb = new TiledMap(json, 'assets/maps/meadowbrook.tmj', { tilesetDefs: readTilesetDefs(json, yol) });
  const nesneler = nesneleriCoz(mb);
  const dunya = new CanliDunya({ map: mb, nesneler, tohum: 1234 });
  const uzak = { x: -9000, y: -9000, w: 480, h: 270 };
  for (let t = 100; t <= 120; t += 1 / 30) dunya.adim(t, uzak, DISARI, [], [{ x: 5000, y: 5000, w: 40, h: 60 }]);
  const uzakHava = dunya.listeler.hava.length;
  // sistem sirasi: dort hava sistemi 9-12. sirada, su ve karadan SONRA (eski
  // rastgele akislar korunur; gece sistemi bunlarin da arkasina eklendi)
  const ad = (s) => s.constructor.name;
  const son4 = dunya.sistemler.slice(9, 13).map(ad).join(',');
  // gercek haritada baca ve agac kaynagi var; ormanda yaprak, binada duman
  const say = (cam) => {
    const dn = new CanliDunya({ map: mb, nesneler, tohum: 1234 });
    const sayac = {};
    for (let t = 100; t <= 120; t += 1 / 30) {
      dn.adim(t, cam, DISARI, [], []);
    }
    for (const p of dn.listeler.hava) sayac[p.ad] = (sayac[p.ad] || 0) + 1;
    for (const p of dn.listeler.bulut) sayac.bulut = (sayac.bulut || 0) + 1;
    return sayac;
  };
  const bacali = nesneler.filter((n) => n.props?.bacaX !== undefined);
  const evler = bacali[0] ? say({ x: bacali[0].x - 200, y: bacali[0].y - 200, w: 400, h: 300 }) : {};
  ok('6.7 gorus disindaki baca ve agac dogurmaz; yeni sistemler sonda',
    uzakHava === 0 && son4 === 'Yapraklar,Tohumlar,Bulutlar,Dumanlar' && (evler.duman || 0) > 0,
    `uzak ${uzakHava}, sonlar ${son4}, ev ${JSON.stringify(evler)}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
