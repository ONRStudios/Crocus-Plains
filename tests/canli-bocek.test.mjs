/**
 * BOCEKLER VE BUYUK HARITADA CANLILAR - ari, ugur bocegi, cekirge; 768 x 672
 * karoluk yapay haritada (40 bin nesne) canlilar her yerde yasar, ekran
 * tavani asilmaz, kare isi harita boyuyla artmaz, uzaktaki canli uyur.
 * Sahte saatle GERCEK istemci modullerini surer; sunucu gerekmez.
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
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
const { KaynakIzgara, HUCRE } = await yukle('client/js/canli/izgara.js');
const { Arilar, UgurBocekleri, Cekirgeler } = await yukle('client/js/canli/bocek.js');
const { Kelebekler, Yusufcuklar, Serceler } = await yukle('client/js/canli/kara.js');
const { Baliklar, Ordekler, Kurbagalar, Akintilar } = await yukle('client/js/canli/su.js');
const { Bulutlar } = await yukle('client/js/canli/hava.js');
const { TAVAN, kutuda, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { TiledMap } = await yukle('shared/tiledMap.js');
const { readTilesetDefs } = await yukle('server/game/tilesetDefs.js');
const { nesneleriCoz, hash, fazOf } = await yukle('shared/nesne.js');
const { cizgiNoktasi } = await yukle('shared/canliKatman.js');
const { CANLI_CIZIM, canliDosya } = await yukle('shared/canliCizim.js');
const { CANLI_CIZIMLERI } = await yukle('tools/dunya/canli.js');
const { cim } = await yukle('tools/dunya/arazi.js');
const { bolgeZeminResmi } = await yukle('tools/dunya/bolgeZemin.js');
const { bolgeId } = await yukle('tools/dunya/bolgeDuzen.js');
const { decodePNG } = await yukle('tools/png.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const esitJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sistem = (d, Tur) => d.sistemler.find((s) => s instanceof Tur);
const ortanca = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];

const GUNDUZ = { disari: true, ambiyans: 1 };
const GECE = { disari: true, ambiyans: 0.1 };
const YAGMUR = { disari: true, ambiyans: 1, yagis: true };
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const T0 = 100;
const EKRAN = { w: 640, h: 360 };

/* --- HARITALAR ------------------------------------------------------------ */
const mbYol = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
const mbJson = JSON.parse(fs.readFileSync(mbYol, 'utf8'));
const mb = new TiledMap(mbJson, 'assets/maps/meadowbrook.tmj', { tilesetDefs: readTilesetDefs(mbJson, mbYol) });
const mbNesneler = nesneleriCoz(mb);

const BW = 768, BH = 672, PW = BW * 16, PH = BH * 16;
/** Yapay haritanin golleri (karo): her birinde balik, ordek yolu ve nilufer var. */
const GOLLER = [[40, 30, 70, 50], [600, 40, 90, 60], [350, 300, 80, 60], [60, 560, 70, 60], [640, 560, 80, 70]];
const KUSLAR = Array.from({ length: 14 }, (_, i) => [600 + (i % 4) * 3300, 1900 + Math.floor(i / 4) * 2400]);

function buyukHaritaKur() {
  const n = BW * BH, cimK = new Array(n).fill(1), su = new Array(n).fill(0), kati = new Array(n).fill(0);
  for (const [x0, y0, w, h] of GOLLER) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { su[y * BW + x] = 2; kati[y * BW + x] = 1; }
  }
  const canli = [];
  let id = 900001;
  const elips = (name, x, y, width, height) => canli.push({ id: id++, name, type: '', x, y, width, height, rotation: 0, visible: true, ellipse: true });
  for (const [x, y, w, h] of GOLLER) {
    for (let i = 0; i < 12; i++) elips('balik', x * 16 + 60 + (i % 4) * 110, y * 16 + 60 + Math.floor(i / 4) * 70, 72, 28);
    for (let i = 0; i < 2; i++) elips('ordek_yolu', x * 16 + 100 + i * 150, y * 16 + 90, 112, 60);
    void w; void h;
  }
  for (const [x, y] of KUSLAR) canli.push({ id: id++, name: 'kus_alani', type: '', x, y, width: 200, height: 90, rotation: 0, visible: true, properties: [{ name: 'sayi', type: 'int', value: 4 }] });
  // cok uzun, duz bir nehir: iki noktali cizgi
  canli.push({ id: id++, name: 'dere', type: '', x: 4000, y: 100, width: 0, height: 0, rotation: 0, visible: true, polyline: [{ x: 0, y: 0 }, { x: 0, y: 4600 }] });
  const katman = (i, name, data) => ({ id: i, name, type: 'tilelayer', width: BW, height: BH, data });
  return new TiledMap({
    type: 'map', width: BW, height: BH, tilewidth: 16, tileheight: 16, tilesets: [{ firstgid: 1, source: '../tilesets/z.tsj' }],
    layers: [katman(1, 'cim', cimK), katman(2, 'su', su), katman(3, 'collision', kati), { id: 4, name: 'canli', type: 'objectgroup', objects: canli }],
  }, 'assets/maps/x.tmj', { tilesetDefs: { '../tilesets/z.tsj': { name: 'z', tilecount: 2, tiles: [{ id: 0, type: 'cim' }, { id: 1, type: 'su' }] } } });
}

const TUR = {
  papatya: [7, 10, { canli: 'kelebek', egilir: true }], cigdem: [7, 10, { canli: 'kelebek', egilir: true }],
  gelincik: [24, 18, { canli: 'kelebek', egilir: true, ari: true }], lavanta: [22, 18, { canli: 'kelebek', egilir: true, ari: true }],
  kuru_ot: [20, 18, { egilir: true, cekirge: true }], ot: [9, 8, { egilir: true }],
  saz: [9, 16, { canli: 'yusufcuk', egilir: true }], agac: [44, 56, { canli: 'yaprak' }],
  karahindiba: [7, 12, { canli: 'tohum', egilir: true }], uzun_ot: [20, 18, { egilir: true, uzunOt: true }],
  nilufer: [14, 8, { canli: 'nilufer', yer: true }],
};
const nes = (id, ad, x, y) => ({ id, ad, x, y, w: TUR[ad][0], h: TUR[ad][1], kare: 3, flipX: false, faz: fazOf(id), props: TUR[ad][2] });

/** 40 bin nesne: tek turun agir bastigi 700 tarla + serpme; gollerde nilufer obekleri. */
function buyukNesneler(map) {
  const r = tohumluRng(4242), out = [], TARLA = ['gelincik', 'papatya', 'lavanta', 'cigdem', 'kuru_ot', 'saz', 'uzun_ot'];
  const SERPME = ['ot', 'papatya', 'karahindiba', 'cigdem', 'agac', 'gelincik', 'uzun_ot', 'ot', 'kuru_ot', 'agac'];
  const koy = (ad, x, y) => { if (!map.isSolidPixel(x, y)) out.push(nes(out.length + 1, ad, Math.round(x), Math.round(y))); };
  for (const [x, y] of GOLLER) for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) out.push(nes(out.length + 1, 'nilufer', x * 16 + 80 + k * 260 + i * 30, y * 16 + 260));
  // orta golun kuzey kiyisi: her bocekten birkac tane (5.11)
  for (let i = 0; i < 120; i++) koy(['gelincik', 'papatya', 'kuru_ot', 'saz'][i % 4], GOLLER[2][0] * 16 - 100 + (i * 37) % 600, GOLLER[2][1] * 16 - 70 + (i * 13) % 66);
  for (let i = 0; i < 700; i++) {
    const ad = TARLA[Math.floor(r() * TARLA.length)], cx = r() * PW, cy = r() * PH, yari = 90 + r() * 120;
    for (let k = 0; k < 30; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * yari; koy(ad, cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
  }
  while (out.length < 40000) koy(SERPME[Math.floor(r() * SERPME.length)], r() * PW, r() * PH);
  return out;
}
const buyuk = buyukHaritaKur();
const bNesneler = buyukNesneler(buyuk);
const buyukDunya = (tohum = 7) => new CanliDunya({ map: buyuk, nesneler: bNesneler, tohum });

/** Canli turleri: ekrandaki sayimda ad -> tavan. */
const SAYIM = {
  kelebek_t: 'kelebek', kelebek_m: 'kelebek', kelebek_b: 'kelebek', yusufcuk: 'yusufcuk', ari: 'ari', ugur: 'ugur', cekirge: 'cekirge',
  serce: 'serce', balik: 'balik', ordek: 'ordek', yavru: 'ordek', kurbaga: 'kurbaga', isilti: 'isilti', bulut: 'bulut',
  akinti: 'akinti', yaprak_t: 'yaprak', yaprak_y: 'yaprak', yaprak_h: 'yaprak', tac: 'yaprak', tohum: 'tohum', duman: 'duman', ates: 'ates', yarasa: 'yarasa',
};
/** Yerinde yasayan (dogup olen parcacik olmayan) turler. */
const KALICI = ['kelebek', 'yusufcuk', 'ari', 'ugur', 'cekirge', 'serce', 'balik', 'ordek', 'kurbaga'];
const cizilenler = (d) => Object.values(d.listeler).flat();
function turSay(d) {
  const s = {};
  for (const p of cizilenler(d)) { const t = SAYIM[p.ad]; if (t) s[t] = (s[t] || 0) + 1; }
  return s;
}
const ekranda = (p, kam) => p.x >= kam.x && p.x <= kam.x + kam.w && p.y >= kam.y && p.y <= kam.y + kam.h;
/** Kamera (x, y) merkezli, harita icinde. */
const kamera = (x, y) => ({
  x: Math.round(Math.min(PW - EKRAN.w, Math.max(0, x - EKRAN.w / 2))), y: Math.round(Math.min(PH - EKRAN.h, Math.max(0, y - EKRAN.h / 2))), ...EKRAN,
});
const sur = (d, t0, sn, kam, ortam = GUNDUZ, yuruyen = [], fps = 30, fn = null) => {
  const n = Math.round(sn * fps);
  for (let k = 1; k <= n; k++) { d.adim(t0 + k / fps, kam, ortam, yuruyen, []); fn?.(t0 + k / fps); }
  return t0 + n / fps;
};

console.log('=== BOCEKLER VE BUYUK HARITA ===\n');

/* --- 5.1: BUGUNKU HARITADA SECIM DEGISMEDI ---------------------------------- */
{
  const d = new CanliDunya({ map: mb, nesneler: mbNesneler, tohum: 7 });
  const kelEski = mbNesneler.filter((n) => n.props?.canli === 'kelebek' && hash(n.id, 11) < 0.12)
    .sort((a, b) => hash(a.id, 11) - hash(b.id, 11)).slice(0, TAVAN.kelebek).map((n) => n.id);
  const sazlar = mbNesneler.filter((n) => n.props?.canli === 'yusufcuk');
  const yusEski = sazlar.sort((a, b) => hash(a.id, 13) - hash(b.id, 13)).slice(0, Math.min(TAVAN.yusufcuk, Math.ceil(sazlar.length / 8))).map((n) => n.id);
  const kel = sistem(d, Kelebekler).kelebekler.map((k) => k.cicek.id), yus = sistem(d, Yusufcuklar).yusufcuklar.map((y) => y.saz.id);
  ok('5.1 bugunku Meadowbrook: kelebek ve yusufcuk kimlikleri eski kuralla ayni',
    esitJson(kel, kelEski) && esitJson(yus, yusEski) && kel.length > 5 && yus.length > 2, `${kel.length} kelebek, ${yus.length} yusufcuk`);
}

/* --- 5.2: CICEKLI EKRAN BOS KALMAZ -------------------------------------------- */
{
  const d = buyukDunya(), r = tohumluRng(31), cicekler = bNesneler.filter((n) => n.props.canli === 'kelebek');
  let cicekli = 0, dolu = 0, t = T0, kel = 0, ari = 0;
  for (let i = 0; i < 50; i++) {
    const kam = { x: Math.round(r() * (PW - EKRAN.w)), y: Math.round(r() * (PH - EKRAN.h)), ...EKRAN };
    t = sur(d, t, 1, kam, GUNDUZ, [], 10);
    const g = { x0: kam.x, y0: kam.y, x1: kam.x + kam.w, y1: kam.y + kam.h };
    if (cicekler.filter((n) => kutuda(g, n.x, n.y)).length < 8) continue;
    cicekli++;
    const gor = d.listeler.hava.filter((p) => ekranda(p, kam));
    const k = gor.filter((p) => p.ad.startsWith('kelebek')).length, a = gor.filter((p) => p.ad === 'ari').length;
    kel += k; ari += a;
    if (k + a > 0) dolu++;
  }
  ok('5.2 768 x 672, 40 bin nesne: cicekli ekranlarin en az %80\'inde kelebek ya da ari',
    bNesneler.length === 40000 && cicekli >= 25 && dolu >= cicekli * 0.8,
    `${dolu}/${cicekli} ekran; ekran basina ${(kel / cicekli).toFixed(1)} kelebek, ${(ari / cicekli).toFixed(1)} ari`);
}

/* --- 5.3: HUCRE SINIRI ---------------------------------------------------------- */
{
  let enCok = 0, sinir = 0, gorulen = 0;
  const d = buyukDunya();
  let t = T0;
  const kalici = () => new Set(cizilenler(d).filter((p) => KALICI.includes(SAYIM[p.ad])));
  const gec = (x, y, dx, dy) => {
    const kam = { x, y, ...EKRAN };
    t = sur(d, t, 1.5, kam, GUNDUZ, [], 20);
    let once = kalici();
    for (let k = 0; k < 6; k++) {
      kam.x += dx; kam.y += dy; t += 1 / 60;
      d.adim(t, kam, GUNDUZ, [], []);
      const simdi = kalici();
      let fark = 0;
      for (const p of simdi) if (!once.has(p)) fark++;
      for (const p of once) if (!simdi.has(p)) fark++;
      enCok = Math.max(enCok, fark); gorulen = Math.max(gorulen, simdi.size); once = simdi;
    }
    sinir++;
  };
  // gorusun sol/sag (ust/alt) kenari 512 ve 1024'un katlarini, ortasi da 1024'u gecerken
  for (let i = 1; i < 11; i++) {
    const y = 700 + i * 811;
    gec(i * HUCRE - 3 + 48, y, 1, 0); gec(i * HUCRE - 3 - EKRAN.w - 48, y, 1, 0); gec(i * HUCRE - 320 - 3, y, 1, 0); gec(i * HUCRE - 512 + 3 + 48, y, -1, 0);
    if (i < 10) { gec(500 + i * 900, i * HUCRE - 3 + 48, 0, 1); gec(500 + i * 900, i * HUCRE - 180 + 3, 0, -1); }
  }
  ok('5.3 kamera hucre sinirini 1 px gecerken cizilen canlilar en cok 2 degisir', enCok <= 2 && sinir > 50 && gorulen > 10,
    `${sinir} sinir, en cok ${enCok} degisim, ekranda en cok ${gorulen} canli`);
}

/* --- 5.4: EKRAN TAVANI ------------------------------------------------------------ */
{
  // dort hucrenin birlestigi kosede tiklim tiklim bir tarla: her turden tavandan cok kaynak
  const kosede = [];
  for (let i = 0; i < 6000; i++) {
    const ad = ['gelincik', 'papatya', 'kuru_ot', 'saz', 'lavanta'][i % 5];
    kosede.push(nes(50000 + i, ad, 5 * HUCRE - 300 + (i * 97) % 600, 6 * HUCRE - 170 + (i * 61) % 340));
  }
  // 12 ayri nilufer obegi (aralari 64 px'ten genis)
  for (let i = 0; i < 36; i++) kosede.push(nes(57000 + i, 'nilufer', 5 * HUCRE - 290 + (Math.floor(i / 3) % 4) * 150 + (i % 3) * 20, 6 * HUCRE - 150 + Math.floor(i / 12) * 120));
  const canli = buyuk.objectLayers.canli;
  const ek = [];
  for (let i = 0; i < 20; i++) ek.push({ ...canli[0], id: 800000 + i, x: 5 * HUCRE - 280 + (i % 5) * 110, y: 6 * HUCRE - 150 + Math.floor(i / 5) * 70 });
  for (let i = 0; i < 4; i++) ek.push({ ...canli.find((o) => o.name === 'ordek_yolu'), id: 800100 + i, x: 5 * HUCRE - 250 + i * 120, y: 6 * HUCRE - 60 });
  for (let i = 0; i < 9; i++) ek.push({ ...canli.find((o) => o.name === 'kus_alani'), id: 800200 + i, x: 5 * HUCRE - 300 + (i % 3) * 200, y: 6 * HUCRE - 160 + Math.floor(i / 3) * 100 });
  buyuk.objectLayers.canli = [...canli, ...ek];
  const d = new CanliDunya({ map: buyuk, nesneler: [...bNesneler, ...kosede], tohum: 3 });
  buyuk.objectLayers.canli = canli;
  const asan = [], enCok = {};
  const bak = () => { for (const [tur, n] of Object.entries(turSay(d))) { enCok[tur] = Math.max(enCok[tur] || 0, n); if (n > TAVAN[tur]) asan.push(`${tur} ${n}`); } };
  let t = T0;
  const kam = { x: 5 * HUCRE - 320, y: 6 * HUCRE - 180, ...EKRAN };
  for (const ortam of [GUNDUZ, GECE]) {
    for (let k = 0; k < 900; k++) {
      kam.x = 5 * HUCRE - 320 + Math.round(400 * Math.sin(k * 0.011)); kam.y = 6 * HUCRE - 180 + Math.round(260 * Math.sin(k * 0.017));
      t += 1 / 30; d.adim(t, kam, ortam, [{ id: 1, x: kam.x + 320, y: kam.y + 180 }], []); bak();
    }
  }
  const r = tohumluRng(5);
  for (let i = 0; i < 40; i++) { t = sur(d, t, 0.5, { x: Math.round(r() * (PW - 1920)), y: Math.round(r() * (PH - 1080)), w: 1920, h: 1080 }, GUNDUZ, [], 10, bak); }
  const dolan = ['kelebek', 'yusufcuk', 'ari', 'ugur', 'cekirge', 'balik', 'ordek', 'kurbaga', 'serce'].filter((tur) => enCok[tur] === TAVAN[tur]);
  ok('5.4 ekrandaki sayi hic TAVAN\'i asmaz; kalabalik kosede tavan dolar', asan.length === 0 && dolan.length === 9,
    `${asan.slice(0, 4).join(', ') || KALICI.map((k) => `${k} ${enCok[k]}`).join(', ')}`);
}

/* --- 5.5: ARI VE UGUR BOCEGI YALNIZ GUNDUZ VE KURUYKEN ----------------------------- */
{
  const cicekler = [];
  for (let i = 0; i < 120; i++) cicekler.push(nes(100 + i, i % 2 ? 'gelincik' : 'papatya', 40 + (i % 12) * 30, 40 + Math.floor(i / 12) * 22));
  const kur = (Tur) => {
    const s = new Tur({ nesneler: cicekler, rng: tohumluRng(9) }), L = { yer: [], sirali: [], hava: [] };
    const b = { gorus: { x0: 0, y0: 0, x1: 500, y1: 400 }, ortam: GUNDUZ, yuruyenler: [], agaclar: [] };
    const say = (ortam, t0, sn) => {
      b.ortam = ortam;
      let en = 0, son = 0;
      for (let t = t0; t < t0 + sn; t += 1 / 20) { for (const l of Object.values(L)) l.length = 0; s.adim(t, b); s.topla(L, t, b); son = L.hava.length + L.sirali.length; en = Math.max(en, son); }
      return { en, son };
    };
    return say;
  };
  const sonuc = [];
  for (const Tur of [Arilar, UgurBocekleri]) {
    const gece = kur(Tur)(GECE, T0, 40).en, ic = kur(Tur)({ disari: false, ambiyans: 1 }, T0, 40).en, yag = kur(Tur)(YAGMUR, T0, 40).en;
    const s = kur(Tur), gun = s(GUNDUZ, T0, 20), basladi = s(YAGMUR, T0 + 20, 12), sonra = s(YAGMUR, T0 + 32, 20), donen = s(GUNDUZ, T0 + 52, 15);
    sonuc.push({ ad: Tur.name, gece, ic, yag, gun: gun.en, basladi: basladi.son, sonra: sonra.en, donen: donen.son });
  }
  ok('5.5 ari ve ugur bocegi gece, yagmurda ve ic mekanda dogmaz; yagmur baslayinca cekilir, dinince doner',
    sonuc.every((s) => s.gece === 0 && s.ic === 0 && s.yag === 0 && s.gun > 2 && s.basladi === 0 && s.sonra === 0 && s.donen > 2),
    sonuc.map((s) => `${s.ad} gunduz ${s.gun}, yagmur ${s.basladi}, donen ${s.donen}`).join('; '));
}

/* --- 5.6: CEKIRGE -------------------------------------------------------------------- */
{
  // sagda x >= 400 kati; kuru otlar iki yaninda
  const kati = (x, y) => x >= 400 || x < 0 || y < 0 || y > 800;
  const otlar = Array.from({ length: 400 }, (_, i) => nes(7000 + i, 'kuru_ot', 30 + (i % 20) * 18.5, 40 + Math.floor(i / 20) * 36));
  const s = new Cekirgeler({ nesneler: otlar, map: { isSolidPixel: kati }, rng: tohumluRng(12) });
  const L = { yer: [], sirali: [], hava: [] }, y = { id: 1, x: -500, y: -500, sonHareket: 0 };
  const b = { gorus: HER_YER, ortam: GUNDUZ, yuruyenler: [y], agaclar: [] };
  const adim = (t) => { for (const l of Object.values(L)) l.length = 0; s.adim(t, b); s.topla(L, t, b); };
  adim(T0);
  const cek = s.cekirgeler;
  let t = T0, ziplama = 0, hatali = [], uzakta = true;
  const r = tohumluRng(3);
  const otururken = () => cek.every((c) => c.durum !== 'otur' || !kati(c.yerX, c.yerY));
  let katiDegil = otururken();
  for (let i = 0; i < 150; i++) {
    const c = cek[i % cek.length];
    // once uzaktaki yuruyen: kimse ondan kacmaz
    y.x = -500; y.y = -500; t += 1; adim(t);
    if (c.durum !== 'otur') continue;
    const a = r() * 6.283, x0 = c.yerX, y0 = c.yerY;
    y.x = x0 + Math.cos(a) * 29; y.y = y0 + Math.sin(a) * 29; t += 1 / 60;
    const kendi = c.sonra <= t;                                  // o anda kendiliginden zipliyor olabilir
    adim(t);
    if (!kendi && c.durum !== 'otur') uzakta = false;            // 29 px: daha kacmaz
    if (c.durum !== 'otur') continue;
    y.x = x0 + Math.cos(a) * 26; y.y = y0 + Math.sin(a) * 26; t += 1 / 60; adim(t);
    if (c.durum !== 'zipla') { if (x0 < 340) hatali.push(`kacmadi (${x0.toFixed(0)}, ${y0.toFixed(0)})`); continue; }
    const once = Math.hypot(x0 - y.x, y0 - y.y), tz = t;
    let enYuksek = 0;
    y.x -= 1e4;                                                  // yuruyen gitti: tek ziplama olculur
    while (c.durum === 'zipla' && t < tz + 1) { t += 1 / 120; adim(t); enYuksek = Math.max(enYuksek, c.p.sira - c.p.y); }
    y.x += 1e4;
    const yol = Math.hypot(c.yerX - x0, c.yerY - y0), sure = t - tz;
    if (yol < 24 - 1e-6 || yol > 40 + 1e-6 || Math.abs(sure - 0.35) > 0.02 || enYuksek < 5) hatali.push(`yol ${yol.toFixed(1)} sure ${sure.toFixed(2)} yukseklik ${enYuksek.toFixed(1)}`);
    if (Math.hypot(c.yerX - y.x, c.yerY - y.y) <= once) hatali.push('yaklasti');
    if (!otururken()) katiDegil = false;
    ziplama++;
  }
  // pesinden kosulan cekirge otlara karisir, sonra evine doner
  const c = cek.find((q) => q.durum === 'otur' && q.evX > 100 && q.evX < 300 && q.evY > 200 && q.evY < 500);
  let kayboldu = false, dondu = false;
  for (let k = 0; k < 60 * 40 && !kayboldu; k++) { y.x = c.yerX - 12; y.y = c.yerY - 3; t += 1 / 60; adim(t); if (c.durum === 'gizli') kayboldu = true; }
  y.x = -500; y.y = -500;
  b.gorus = { x0: c.evX - 60, y0: c.evY - 60, x1: c.evX + 60, y1: c.evY + 60 };   // ekran tavani araya girmesin
  for (let k = 0; k < 60 * 30 && !dondu; k++) { t += 1 / 60; adim(t); dondu = c.durum === 'otur' && Math.hypot(c.yerX - c.evX, c.yerY - c.evY) < 60 && L.sirali.includes(c.p); }
  ok('5.6 cekirge: yuruyen 28 px\'e girince 0.35 sn\'de 24-40 px ziplar ve uzaklasir, kati kareye konmaz; kovalanan ota karisir, sonra doner',
    cek.length >= 10 && ziplama > 60 && !hatali.length && uzakta && katiDegil && kayboldu && dondu,
    `${cek.length} cekirge, ${ziplama} ziplama; ${hatali.slice(0, 3).join(' | ') || 'hata yok'}; 29 px'te durur ${uzakta}, kati degil ${katiDegil}, kayboldu ${kayboldu}, dondu ${dondu}`);
}

/* --- 5.7: KARE ISI -------------------------------------------------------------------- */
{
  // iki harita AYNI kosuda sirayla olculur; ortanca, makine yuklu olsa da ikisini ayni etkiler
  const kucuk = new CanliDunya({ map: mb, nesneler: mbNesneler, tohum: 7 }), genis = buyukDunya();
  const yur = [{ id: 1, x: 0, y: 0 }];
  const olc = (d, t, kam) => {
    yur[0].x = kam.x + 320; yur[0].y = kam.y + 180;
    const a = performance.now(); d.adim(t, kam, GUNDUZ, yur, []); return performance.now() - a;
  };
  const kKam = { x: 0, y: 0, ...EKRAN }, gKam = { x: 0, y: 0, ...EKRAN };
  const K = [], G = [];
  for (let i = 0; i < 1500; i++) {
    const t = T0 + i / 60;
    kKam.x = Math.round(192 + 190 * Math.sin(i * 0.01)); kKam.y = Math.round(204 + 200 * Math.cos(i * 0.007));
    gKam.x = 1500 + i * 3; gKam.y = 1200 + i * 2;                 // hucreleri gece gece caprazlama
    const once = i % 2 ? olc(kucuk, t, kKam) : NaN, g = olc(genis, t, gKam), k = i % 2 ? once : olc(kucuk, t, kKam);
    if (i >= 300) { K.push(k); G.push(g); }                       // ilk 300 adim isinma
  }
  const k = ortanca(K), g = ortanca(G);
  ok('5.7 40 bin nesnede kare isi bugunku haritanin 2 katini asmaz (ortanca; ikisi de 0.3 ms altindaysa gecer)',
    G.length >= 200 && (g <= 2 * k || (g < 0.3 && k < 0.3)), `buyuk ${g.toFixed(3)} ms, bugunku ${k.toFixed(3)} ms, ${G.length} adim`);
}

/* --- 5.8: CIZIMLER ---------------------------------------------------------------------- */
{
  const OLCU = { ari: [5, 5, 2], ugur: [5, 4, 2], cekirge: [7, 5, 2] };
  const tabloda = Object.entries(OLCU).every(([ad, [w, h, kare]]) => CANLI_CIZIM[ad]?.w === w && CANLI_CIZIM[ad].h === h && CANLI_CIZIM[ad].kare === kare);
  let dosyada = true, ayni = true, okunur = true;
  const notlar = [];
  const ort = (t, x0, y0, w, h) => { const s = [0, 0, 0]; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) for (let c = 0; c < 3; c++) s[c] += t.d[(y * t.w + x) * 4 + c]; return s.map((v) => v / (w * h)); };
  const bz = bolgeZeminResmi(), id = bolgeId('bozkir', 15, 0), z = cim(0);
  const ZEMIN = { cim: ort(z, 0, 0, 16, 16), bozkir: ort(bz, (id % 16) * 16, Math.floor(id / 16) * 16, 16, 16) };
  const cizimler = {};
  for (const ad of tabloda ? Object.keys(OLCU) : []) {
    const a = CANLI_CIZIMLERI[ad](), b = CANLI_CIZIMLERI[ad]();
    cizimler[ad] = a;
    if (Buffer.compare(Buffer.from(a.d), Buffer.from(b.d))) ayni = false;
    const yol = path.join(ROOT, 'assets/sprites', canliDosya(ad));
    if (!fs.existsSync(yol)) { dosyada = false; continue; }
    const p = decodePNG(fs.readFileSync(yol));
    if (p.width !== a.w || p.height !== a.h || Buffer.compare(Buffer.from(p.rgba), Buffer.from(a.d))) dosyada = false;
    // her karede, iki zeminde de zeminden belirgin ayri en az 6 opak piksel
    const [w, h, kare] = OLCU[ad];
    for (let k = 0; k < kare; k++) for (const [zad, c] of Object.entries(ZEMIN)) {
      let n = 0;
      for (let y = 0; y < h; y++) for (let x = k * w; x < (k + 1) * w; x++) {
        const i = (y * a.w + x) * 4;
        if (a.d[i + 3] === 255 && Math.hypot(a.d[i] - c[0], a.d[i + 1] - c[1], a.d[i + 2] - c[2]) > 60) n++;
      }
      if (n < 6) { okunur = false; notlar.push(`${ad} kare ${k} ${zad}: ${n} piksel`); }
    }
  }
  const varMi = (ad, f) => { const t = cizimler[ad]; for (let i = 0; t && i < t.d.length; i += 4) if (t.d[i + 3] && f(t.d[i], t.d[i + 1], t.d[i + 2], t.d[i + 3])) return true; return false; };
  const siyah = (r, g, b, a) => a === 255 && r + g + b < 160;
  const renkler = varMi('ari', (r, g, b, a) => a === 255 && r > 200 && g > 140 && b < 110) && varMi('ari', siyah) && varMi('ari', (r, g, b, a) => a < 255 && b > 200)
    && varMi('ugur', (r, g, b, a) => a === 255 && r > 180 && g < 90 && b < 90) && varMi('ugur', siyah)
    && varMi('cekirge', (r, g, b, a) => a === 255 && g > r && g > b + 60);
  ok('5.8 uc yeni cizim tabloda ve dosyada, iki uretim ayni; cimde ve bozkirda secilir, renkleri yerinde',
    tabloda && dosyada && ayni && okunur && renkler, `tablo ${tabloda}, dosya ${dosyada}, ayni ${ayni}, renk ${renkler} ${notlar.join('; ')}`);
}

/* --- 5.9: ELLE KONAN HER YER YASAR --------------------------------------------------------- */
{
  const d = buyukDunya(), S = buyuk.objectLayers.canli;
  let t = T0;
  const eksik = [];
  const gorunur = (ad, x, y, w, h) => {
    const kam = kamera(x + w / 2, y + h / 2);
    let var_ = false;
    t = sur(d, t, 3, kam, GUNDUZ, [], 10, () => { var_ ||= cizilenler(d).some((p) => p.ad === ad && p.x >= x - 30 && p.x <= x + w + 30 && p.y >= y - 30 && p.y <= y + h + 30); });
    if (!var_) eksik.push(`${ad} (${x}, ${y})`);
  };
  const ordek = S.filter((o) => o.name === 'ordek_yolu');
  for (const o of ordek.filter((_, i) => i % 2 === 0)) gorunur('ordek', o.x, o.y, o.width, o.height);
  for (const o of S.filter((q) => q.name === 'kus_alani')) gorunur('serce', o.x, o.y, o.width, o.height);
  for (const [x, y] of GOLLER) for (let k = 0; k < 2; k++) gorunur('kurbaga', x * 16 + 80 + k * 260, y * 16 + 250, 120, 12);
  // balik: her gol ekraninda tavan kadar; golun butun baliklari yasar
  const bal = sistem(d, Baliklar).baliklar.length, ord = sistem(d, Ordekler).yollar.length;
  for (const [x, y] of GOLLER) { t = sur(d, t, 1, kamera(x * 16 + 240, y * 16 + 140), GUNDUZ, [], 10); if (turSay(d).balik !== TAVAN.balik) eksik.push(`balik gol ${x}: ${turSay(d).balik}`); }
  const serce = sistem(d, Serceler).serceler.length;
  ok('5.9 buyuk haritada her balik, ordek yolu, kus alani ve nilufer obegi yasar',
    eksik.length === 0 && bal === 60 && ord === 10 && serce === 14 * 4 && sistem(d, Kurbagalar).kurbagalar.length === 10,
    eksik.slice(0, 4).join(', ') || `${bal} balik, ${ord} ordek yolu, ${serce} serce`);
  // serce inisi: kendi cevresindeki alana, haritanin oteki ucuna degil
  const ev = new Map(sistem(d, Serceler).serceler.map((k) => [k, k.alan]));
  const [kx, ky] = KUSLAR[5];
  sur(d, t, 150, kamera(kx + 100, ky + 45), GUNDUZ, [], 10);
  ok('5.9b serce kendi cevresindeki alanda kalir', [...ev].every(([k, a]) => k.alan === a || Math.hypot(KUSLAR[k.alan][0] - KUSLAR[a][0], KUSLAR[k.alan][1] - KUSLAR[a][1]) < 1.5 * HUCRE));
}

/* --- 5.10: BULUT GOLGESI -------------------------------------------------------------------- */
{
  const ortalama = (genislik, yukseklik, w, h) => {
    const s = new Bulutlar({ genislik, yukseklik }), r = tohumluRng(8), L = { bulut: [] };
    let n = 0, en = 0;
    for (let i = 0; i < 3000; i++) {
      const x = r() * (genislik - w), y = r() * (yukseklik - h);
      L.bulut.length = 0; s.topla(L, 500 + i * 37, { gorus: { x0: x, y0: y, x1: x + w, y1: y + h }, ortam: GUNDUZ });
      n += L.bulut.length; en = Math.max(en, L.bulut.length);
    }
    return { ort: n / 3000, en };
  };
  const bugun = ortalama(mb.pixelWidth, mb.pixelHeight, 640, 360), genis = ortalama(PW, PH, 640, 360), dev = ortalama(PW, PH, 1920, 1080);
  // kamera kayinca bulut dunyada yerinde kalir (gorunen bulut sicramaz)
  const s = new Bulutlar({ genislik: PW, yukseklik: PH }), L = { bulut: [] };
  const b = { gorus: { x0: 0, y0: 5000, x1: 736, y1: 5456 }, ortam: GUNDUZ };
  let sicrama = 0, degisim = 0, onceki = new Map();
  for (let x = 0; x < 6000; x++) {
    b.gorus.x0 = x; b.gorus.x1 = x + 736; L.bulut.length = 0; s.topla(L, 1000, b);
    const simdi = new Map(L.bulut.map((p) => [p, p.x]));
    for (const [p, px] of simdi) if (onceki.has(p) && onceki.get(p) !== px) sicrama++;
    let f = 0; for (const p of simdi.keys()) if (!onceki.has(p)) f++; for (const p of onceki.keys()) if (!simdi.has(p)) f++;
    if (x) degisim = Math.max(degisim, f);
    onceki = simdi;
  }
  ok('5.10 bulut golgesi buyuk haritanin her yerinde bugunku siklikta; kamera kayinca sicramaz',
    genis.ort > bugun.ort * 0.8 && genis.ort < bugun.ort * 1.25 && genis.en <= TAVAN.bulut && dev.en <= TAVAN.bulut && dev.ort > 4 && !sicrama && degisim <= 2,
    `ekran basina bugun ${bugun.ort.toFixed(2)}, buyuk ${genis.ort.toFixed(2)}, 1920 px gorus ${dev.ort.toFixed(2)}; sicrama ${sicrama}`);
}

/* --- 5.11: UZAKTAKI CANLI UYUR, DONUNCE AKLI BASINDA --------------------------------------------- */
{
  const d = buyukDunya(21), [gx, gy] = GOLLER[2];
  const A = kamera(gx * 16 + 200, gy * 16 + 100), [kx, ky] = KUSLAR[13], B = kamera(kx + 100, ky + 45);
  let t = sur(d, T0, 20, A, GUNDUZ, [], 30);
  // uzaga: A'daki canlilarin durumu 600 sn boyunca kipirdamaz
  const gorunur = (k) => k.p && ekranda(k.p, A);
  const kisi = [Serceler, Yusufcuklar, Kurbagalar, Arilar, UgurBocekleri, Cekirgeler].flatMap((T) => { const s = sistem(d, T); return s.serceler || s.yusufcuklar || s.kurbagalar || s.arilar || s.ugurlar || s.cekirgeler; });
  const aDakiler = kisi.filter(gorunur);
  const ozet = () => JSON.stringify(aDakiler.map((k) => [k.durum, k.tDurum, k.t0, k.sonra, k.bitis, k.p.x, k.p.y]));
  t = sur(d, t, 1, B, GUNDUZ, [], 10);
  const once = ozet();
  t = sur(d, t, 600, B, GUNDUZ, [], 2);
  const uyudu = once === ozet();
  // donus: ilk karede dogum patlamasi yok, sonra kimse isinlanmaz
  let enUzun = 0, kim = '', son = new Map(), ilk = null;
  sur(d, t, 6, A, GUNDUZ, [], 60, () => {
    const s = turSay(d);
    ilk ||= { ...s, iz: d.listeler.suAlti.filter((p) => p.ad.startsWith('dalga')).length };
    const simdi = new Map(cizilenler(d).filter((p) => KALICI.includes(SAYIM[p.ad])).map((p) => [p, [p.x, p.y]]));
    for (const [p, [x, y]] of simdi) { const o = son.get(p); if (o) { const m = Math.hypot(x - o[0], y - o[1]); if (m > enUzun) { enUzun = m; kim = p.ad; } } }
    son = simdi;
  });
  ok('5.11 uzaktaki canli uyur (durumu degismez); kamera donunce ne dogum patlamasi ne isinlanma',
    aDakiler.length >= 6 && new Set(aDakiler.map((k) => k.p.ad)).size >= 4 && uyudu && enUzun < 7 && (ilk.yaprak || 0) <= 7 && (ilk.tohum || 0) <= 3 && ilk.iz <= 24 && ilk.balik === TAVAN.balik,
    `${aDakiler.length} canli (${[...new Set(aDakiler.map((k) => k.p.ad))].join(' ')}) uyudu ${uyudu}, karede en uzun ${enUzun.toFixed(1)} px (${kim}), ilk kare ${JSON.stringify(ilk)}`);
}

/* --- 5.12: KAYNAK IZGARASI ----------------------------------------------------------------------- */
{
  const r = tohumluRng(77), K = Array.from({ length: 5000 }, (_, i) => ({ i, x: r() * 9000 - 500, y: r() * 7000 - 300 })), iz = new KaynakIzgara(K);
  let ayni = true, sayi = true, bul = true;
  for (let i = 0; i < 300; i++) {
    const x0 = r() * 10000 - 1000, y0 = r() * 8000 - 1000, kutu = i === 0 ? HER_YER : { x0, y0, x1: x0 + r() * 1500, y1: y0 + r() * 900 };
    const beklenen = K.filter((k) => kutuda(kutu, k.x, k.y)), cikan = [];
    iz.gez(kutu, (k) => cikan.push(k));
    if (cikan.length !== beklenen.length || cikan.some((k, j) => k !== beklenen[j])) ayni = false;
    if (iz.say(kutu) !== beklenen.length) sayi = false;
    const s = Math.floor(r() * (beklenen.length + 1));
    if (iz.bul(kutu, s) !== (beklenen[s] ?? null)) bul = false;
  }
  const bos = new KaynakIzgara([]);
  let bosta = 0;
  bos.gez(HER_YER, () => bosta++);
  ok('5.12 izgara tam taramayla ayni kaynaklari, dizinin sirasinda verir; bos izgara hata vermez',
    ayni && sayi && bul && bosta === 0 && bos.say(HER_YER) === 0 && bos.bul(HER_YER, 0) === null, `gez ${ayni}, say ${sayi}, bul ${bul}`);
}

/* --- 5.13: ARI VE UGUR BOCEGININ DAVRANISI ---------------------------------------------------------- */
{
  const cicekler = [];
  for (let i = 0; i < 160; i++) cicekler.push(nes(300 + i, i % 2 ? 'lavanta' : 'papatya', 60 + (i % 16) * 34, 60 + Math.floor(i / 16) * 30));
  const kati = (x, y) => x > 300 && x < 332 && y > 100 && y < 260;
  const surSis = (s, sn, fps, fn) => {
    const L = { yer: [], sirali: [], hava: [] }, b = { gorus: HER_YER, ortam: GUNDUZ, yuruyenler: [], agaclar: [] };
    for (let k = 0; k <= sn * fps; k++) { for (const l of Object.values(L)) l.length = 0; s.adim(T0 + k / fps, b); s.topla(L, T0 + k / fps, b); fn?.(L); }
  };
  const uzak = (p, ad) => Math.min(...cicekler.filter((n) => n.ad === ad).map((n) => Math.hypot(p.x - n.x, p.y - n.y)));
  // ari: cicekten cicege; havada, lavantanin 30 px yakininda ya da iki cicek arasinda
  const a = new Arilar({ nesneler: cicekler, rng: tohumluRng(5) });
  const ziyaret = a.arilar.map(() => new Set());
  let ariYerinde = true, ariKonuk = 0, ayna = true;
  let onceki = new Map();
  surSis(a, 40, 30, (L) => {
    a.arilar.forEach((k, i) => { if (k.durum === 'asili') { ziyaret[i].add(`${k.cicek.x},${k.cicek.y}`); if (L.hava.includes(k.p)) ariKonuk++; if (uzak(k.p, 'lavanta') > 30) ariYerinde = false; } });
    for (const p of L.hava) { const o = onceki.get(p); if (o !== undefined && Math.abs(p.x - o) > 1.2 && p.ayna !== p.x > o) ayna = false; }
    onceki = new Map(L.hava.map((p) => [p, p.x]));
  });
  ok('5.13 ari lavantada asili kalir, cicekten cicege ucar, gittigi yone bakar',
    a.arilar.length >= 5 && ariYerinde && ariKonuk > 500 && ziyaret.every((z) => z.size >= 3) && ayna, `${a.arilar.length} ari, en az ${Math.min(...ziyaret.map((z) => z.size))} cicek, ayna ${ayna}`);
  const u = new UgurBocekleri({ nesneler: cicekler, map: { isSolidPixel: kati }, rng: tohumluRng(5) });
  let yurudu = 0, uctu = 0, katida = 0, hizli = 0, uzaklasti = 0;
  onceki = new Map();
  surSis(u, 90, 30, (L) => {
    for (const p of L.sirali) {
      const o = onceki.get(p);
      if (o) { const m = Math.hypot(p.x - o[0], p.y - o[1]); if (m > 0) yurudu++; if (m > 8 / 30) hizli++; }
      if (kati(p.x, p.y)) katida++;
      if (uzak(p, 'papatya') > 16) uzaklasti++;
    }
    uctu += L.hava.length;
    onceki = new Map(L.sirali.map((p) => [p, [p.x, p.y]]));
  });
  ok('5.13b ugur bocegi papatyanin dibinde yavas yurur, bazen ucar, kati kareye girmez',
    u.ugurlar.length >= 4 && yurudu > 1000 && uctu > 30 && uctu < yurudu && !katida && !hizli && !uzaklasti,
    `${u.ugurlar.length} ugur, yuruyus ${yurudu}, ucus ${uctu}, katida ${katida}, hizli ${hizli}, uzak ${uzaklasti}`);
  // ayni tohum ayni hareket; kare hizindan bagimsiz (60 ve 5 kare/sn)
  const izle = (Tur, fps) => { const s = new Tur({ nesneler: [...cicekler, ...cicekler.map((n) => ({ ...nes(n.id + 5000, 'kuru_ot', n.x, n.y) }))], rng: tohumluRng(6) }); let son = null; surSis(s, 60, fps, (L) => { son = [...L.hava, ...L.sirali].map((p) => [p.ad, Math.round(p.x * 100), Math.round(p.y * 100), p.kare, p.ayna]); }); return son; };
  ok('5.13c uc bocek de kare hizindan bagimsiz (60 ve 5 kare/sn)', [Arilar, UgurBocekleri, Cekirgeler].every((T) => { const x = izle(T, 60); return x.length > 2 && esitJson(x, izle(T, 5)); }));
}

/* --- 5.14: UZUN NEHRIN AKINTISI ------------------------------------------------------------------------ */
{
  const d = buyukDunya(), nehir = sistem(d, Akintilar).dereler[0], n = {};
  let t = T0, az = Infinity, cok = 0;
  for (const oran of [0.1, 0.5, 0.9]) {
    cizgiNoktasi(nehir, nehir.boy * oran, n);
    const kam = kamera(n.x, n.y);
    t = sur(d, t, 6, kam, GUNDUZ, [], 20);
    const g = d.listeler.suAlti.filter((p) => p.ad === 'akinti' && ekranda(p, kam)).length;
    az = Math.min(az, g); cok = Math.max(cok, g);
  }
  // bugunku dere: 410 px'te ~27 zerre; 360 px'lik gorusten ~24 gecer
  ok('5.14 cok uzun nehirde akinti her yerde bugunku siklikta', az >= 12 && cok <= TAVAN.akinti, `4600 px nehir, ekranda ${az}-${cok} zerre`);
}

/* --- 5.15: BAGLANTI --------------------------------------------------------------------------------------- */
{
  const R = fs.readFileSync(path.join(ROOT, 'client/js/render/renderer.js'), 'utf8');
  const d = new CanliDunya({ map: mb, nesneler: mbNesneler, tohum: 7 });
  const son4 = d.sistemler.slice(-4).map((s) => s.constructor.name).join();
  ok('5.15 yeni sistemler listenin sonunda; renderer yagisi canli dunyaya soyler',
    son4 === 'Arilar,UgurBocekleri,Cekirgeler,Yarasalar' && /this\._canliOrtam\.yagis = /.test(R) && TAVAN.ari === 14 && TAVAN.ugur === 6 && TAVAN.cekirge === 10, son4);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
