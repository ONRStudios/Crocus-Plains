/**
 * SU CANLILARI - dalgacik, isilti, dere akintisi, balik, ordek ailesi, kurbaga
 * ve cizim sirasi. Sahte saatle GERCEK istemci modullerini surer (Meadowbrook
 * ve bir ic mekan haritasi); sunucu gerekmez. Renderer tarayici modulu
 * oldugu icin cizim sirasi kaynak metninden denetlenir.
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
const { CanliDunya, CANLI } = await yukle('client/js/canli/dunya.js');
const { Dalgaciklar, Isiltilar, Akintilar, Baliklar, Ordekler, Kurbagalar } = await yukle('client/js/canli/su.js');
const { TAVAN, PAY, gorusKutusu, kutuda, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { canliCiz, canliListeCiz } = await yukle('client/js/render/canliCiz.js');
const { loadImages, PATHS } = await yukle('client/js/assets.js');
const { TiledMap } = await yukle('shared/tiledMap.js');
const { readTilesetDefs } = await yukle('server/game/tilesetDefs.js');
const { nesneleriCoz } = await yukle('shared/nesne.js');
const { zeminTablosu, suIzgarasi } = await yukle('shared/zeminTuru.js');
const { canliSekilleri } = await yukle('shared/canliKatman.js');
const { CANLI_CIZIM, canliDosya } = await yukle('shared/canliCizim.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const esitJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const yakin = (a, b) => Math.abs(a - b) < 1e-6;

/* --- HARITALAR ------------------------------------------------------------ */
function harita(ad) {
  const yol = path.join(ROOT, `assets/maps/${ad}.tmj`);
  const json = JSON.parse(fs.readFileSync(yol, 'utf8'));
  return new TiledMap(json, `assets/maps/${ad}.tmj`, { tilesetDefs: readTilesetDefs(json, yol) });
}
const mb = harita('meadowbrook');
const nesneler = nesneleriCoz(mb);
const su = suIzgarasi(mb, zeminTablosu(mb));
const sekil = canliSekilleri(mb);

const GOL = { x: 800, y: 340, w: 240, h: 160 };
const KURU = { x: 64, y: 560, w: 240, h: 160 };
const DISARI = { disari: true, ambiyans: 1 };
const golGorus = gorusKutusu(GOL, PAY);
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };

/** Parcanin tabani (dalgacikta kaymadan onceki dogum yeri) bir su hucresinde mi? */
const suHucresinde = (p) => {
  const x = p.x0 ?? p.x, y = p.y0 ?? p.y;
  const tx = Math.floor(x / 16), ty = Math.floor(y / 16);
  return tx >= 0 && ty >= 0 && tx < mb.width && ty < mb.height && su[ty * mb.width + tx] > 0;
};
const gorusPayinda = (p) => kutuda(golGorus, p.x0 ?? p.x, p.y0 ?? p.y);
const sistem = (d, Tur) => d.sistemler.find((s) => s instanceof Tur);
const bosListeler = () => ({ suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] });
const baglam = (gorus) => ({ gorus, ortam: DISARI, yuruyenler: [], agaclar: [] });

const T0 = 100;
/** fps hizinda [t0, t0 + sn] boyunca adimlar; her karede fn(t). */
function kos(d, kam, t0, sn, fps, fn, ortam = DISARI) {
  const n = Math.round(sn * fps);
  for (let k = 0; k <= n; k++) {
    const t = t0 + k / fps;
    d.adim(t, kam, ortam);
    fn?.(t);
  }
}
/** Tek sistemi dogrudan surer (adim + topla, kendi listesine). */
function surSistem(s, t, L, gorus = HER_YER) {
  for (const k of Object.keys(L)) L[k].length = 0;
  const b = baglam(gorus);
  s.adim(t, b);
  s.topla(L, t, b);
}

console.log('=== SU CANLILARI ===\n');

/* --- 4.1 / 4.2: DALGACIK YALNIZ GORUNEN SUDA -------------------------------- */
const gol = new CanliDunya({ map: mb, nesneler, tohum: 11 });
const dalgaSis = sistem(gol, Dalgaciklar);
let dalgaHepYerinde = true;
kos(gol, GOL, T0, 5, 30, () => {
  if (!dalgaSis.havuz.dizi.every(suHucresinde) || !dalgaSis.havuz.dizi.every(gorusPayinda)) dalgaHepYerinde = false;
});
const dalgalar = gol.listeler.suAlti.filter((p) => dalgaSis.havuz.dizi.includes(p));
ok('4.1 dalgaciklar yalniz gorunen su hucrelerinde',
  dalgaHepYerinde && dalgalar.length > 0 && dalgalar.every(suHucresinde) && dalgalar.every(gorusPayinda),
  `${dalgalar.length} dalgacik`);

const kuru = new CanliDunya({ map: mb, nesneler, tohum: 11 });
let kuruBos = true;
kos(kuru, KURU, T0, 5, 30, () => { if (kuru.listeler.suAlti.length) kuruBos = false; });
ok('4.2 kuru gorus: dalgacik, isilti, akinti dogmaz',
  kuruBos && kuru.listeler.suAlti.length === 0
  && sistem(kuru, Dalgaciklar).havuz.dizi.length === 0 && sistem(kuru, Akintilar).havuz.dizi.length === 0);

/* --- 4.3: DALGACIK KARESI VE KAYMASI ---------------------------------------- */
{
  const anlik = dalgaSis.havuz.dizi.map((q) => ({ q, x: q.x0, y: q.y0, yon: q.yon, t0: q.t0, omur: q.omur }));
  const t = T0 + 5 + 0.37;
  gol.adim(t, GOL, DISARI);
  let bakilan = 0, dogru = anlik.length > 0;
  for (const p0 of anlik) {
    const p = gol.listeler.suAlti.find((r) => r === p0.q);
    const k = (t - p0.t0) / p0.omur;
    if (k >= 1) { if (p) dogru = false; continue; }            // omru bitti: cizilmez
    if (!p) { dogru = false; continue; }
    bakilan++;
    if (!(p.kare === Math.min(4, Math.floor(k * 5)) && yakin(p.x, p0.x + p0.yon * k * 4)
      && p.y === p0.y && Math.abs(p0.yon) === 1)) dogru = false;
  }
  ok('4.3 dalgacik karesi ve kaymasi', dogru && bakilan > 0, `${bakilan} dalgacik`);
}

/* --- 4.4: DERE AKINTISI ------------------------------------------------------ */
{
  const akSis = sistem(gol, Akintilar);
  const dere = sekil.dereler[0];
  const parcaUzak = (px, py, a, b) => {
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
    const u = l2 ? Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / l2)) : 0;
    return Math.hypot(px - (a.x + vx * u), py - (a.y + vy * u));
  };
  const cizgiyeUzaklik = (p) => {
    let en = Infinity;
    for (let i = 1; i < dere.noktalar.length; i++) en = Math.min(en, parcaUzak(p.x, p.y, dere.noktalar[i - 1], dere.noktalar[i]));
    return en;
  };
  let hepsiYakin = true, sonuGecenVar = false, gorulen = 0, kareDogru = true;
  kos(gol, GOL, T0 + 6, 10, 30, (t) => {
    const akintilar = gol.listeler.suAlti.filter((p) => p.ad === 'akinti');
    gorulen = Math.max(gorulen, akintilar.length);
    if (!akintilar.every((p) => cizgiyeUzaklik(p) <= 7)) hepsiYakin = false;
    for (const p of akintilar) if (p.kare !== Math.min(3, Math.floor(((t - p.t0) / p.omurAsil) * 4))) kareDogru = false;
    for (const p of akSis.havuz.dizi) if (p.d + (t - p.t0) * p.hiz > dere.boy + 1e-9) sonuGecenVar = true;
  });
  ok('4.4 akinti dere cizgisinin 7 px yakininda, sonu gecen silinir',
    gorulen > 0 && hepsiYakin && kareDogru && !sonuGecenVar, `en cok ${gorulen} gorunur akinti`);
}

/* --- 4.5: BALIK ---------------------------------------------------------------- */
{
  const balikSis = new Baliklar({ baliklar: sekil.baliklar });
  const L = bosListeler();
  const an = (t) => { surSistem(balikSis, t, L); return L.suAlti.map((p) => ({ x: p.x, y: p.y, kare: p.kare, ayna: p.ayna, ad: p.ad })); };
  let elipsteHepsi = true, aynaHata = 0, aynaBakilan = 0;
  const degisim = sekil.baliklar.map(() => 0);
  let onceki = an(T0);
  for (let k = 1; k <= 1000; k++) {
    const t = T0 + k * 0.01;
    const simdi = an(t);
    simdi.forEach((p, i) => {
      const b = sekil.baliklar[i];
      if (p.ad !== 'balik' || Math.abs(((p.x - b.cx) / b.rx) ** 2 + ((p.y - b.cy) / b.ry) ** 2 - 1) > 1e-9) elipsteHepsi = false;
      if (p.kare !== onceki[i].kare) degisim[i]++;
    });
    onceki = simdi;
    if (k % 10 === 0) {
      const geri = an(t - 0.05), ileri = an(t + 0.05), su0 = an(t);
      su0.forEach((p, i) => {
        const dx = ileri[i].x - geri[i].x;
        if (Math.abs(dx) < 0.05) return;                 // donus noktasi: yon belirsiz
        aynaBakilan++;
        if (p.ayna !== dx > 0) aynaHata++;               // cizim sola bakar; saga giderken aynalanir
      });
    }
  }
  const baliklar = an(T0 + 3.3);
  const elipsYakininda = (p, i) => {
    const b = sekil.baliklar[i];
    return Math.abs(((p.x - b.cx) / b.rx) ** 2 + ((p.y - b.cy) / b.ry) ** 2 - 1) < 1e-9;
  };
  const kareDegisti = degisim.every((n) => n >= 49 && n <= 51);   // 10 sn x 5/sn
  const aynaYonle = aynaHata === 0 && aynaBakilan > 50;
  ok('4.5 balik elipsinde, kare 5/sn, yonune bakar',
    baliklar.length === sekil.baliklar.length && baliklar.every(elipsYakininda) && elipsteHepsi && kareDegisti && aynaYonle,
    `kare degisimi ${degisim.join('/')}, ayna ${aynaBakilan} bakis ${aynaHata} hata`);
}

/* --- 4.6: ORDEK AILESI ---------------------------------------------------------- */
{
  const yol = sekil.ordekYollari[0];
  const aci = (p) => Math.atan2((p.y - yol.cy) / yol.ry, (p.x - yol.cx) / yol.rx);
  const fark = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI; return d; };
  const yon = Math.sign(yol.hiz);
  let aile = [], gecikmeler = true;
  kos(gol, GOL, T0 + 20, 6, 30, () => {
    aile = gol.listeler.sirali.filter((p) => p.ad === 'ordek' || p.ad === 'yavru');
    if (!(aile.length === 3 && aile[0].ad === 'ordek' && aile[1].ad === 'yavru' && aile[2].ad === 'yavru'
      && yakin(fark(aci(aile[0]), aci(aile[1])), 0.34 * yon) && yakin(fark(aci(aile[0]), aci(aile[2])), 0.6 * yon)
      && aile.every((p) => p.sira === p.y))) gecikmeler = false;
  });
  // Dumen: dogrudan sistem, duzensiz kare hiziyla (gizli panel saniyede birkac kare cizer)
  const dumen = [];
  const ordekSis = new Ordekler({ ordekYollari: sekil.ordekYollari, suIzi: (x, y, t) => dumen.push({ x, y, t }) });
  const L = bosListeler();
  const adimlar = [1 / 60, 1 / 60, 0.25, 1 / 30, 0.5, 1 / 60, 0.9];
  for (let t = T0, k = 0; t < T0 + 8; t += adimlar[k++ % adimlar.length]) surSistem(ordekSis, t, L);
  const dumenAraliklari = dumen.slice(1).map((d, i) => d.t - dumen[i].t);
  // dumen anneden 8 px geride, 1 px yukarida: (x +-8, y + 1) annenin elipsinde
  const dumenYeri = dumen.every((d) => [8, -8].some((s) =>
    Math.abs(((d.x + s - yol.cx) / yol.rx) ** 2 + ((d.y + 1 - yol.cy) / yol.ry) ** 2 - 1) < 1e-6));
  ok('4.6 ordek ailesi: anne + 2 yavru 0.34/0.6 rad geride, dumen dogumlari 0.45 sn arayla', aile.length === 3 && gecikmeler
    && dumenAraliklari.length >= 10 && dumenAraliklari.every((d) => yakin(d, 0.45)) && dumenYeri,
    `${dumen.length} dumen`);
}

/* --- 4.7: KURBAGA ------------------------------------------------------------------ */
{
  const yalniz = { id: 99001, ad: 'nilufer', x: 200, y: 200, w: 14, h: 8, props: { canli: 'nilufer' } };
  const hepsi = [...nesneler, yalniz];
  const otur = hepsi.filter((n) => n.props?.canli === 'nilufer').map((n) => ({ x: n.x, y: n.y - n.h / 2 + 1 }));
  // 64 px baglantili gruplar (testin kendi hesabi)
  const grupNo = otur.map(() => -1);
  let grupSayisi = 0;
  for (let i = 0; i < otur.length; i++) {
    if (grupNo[i] >= 0) continue;
    grupNo[i] = grupSayisi;
    const kuyruk = [i];
    while (kuyruk.length) {
      const a = kuyruk.pop();
      for (let j = 0; j < otur.length; j++) {
        if (grupNo[j] < 0 && Math.hypot(otur[a].x - otur[j].x, otur[a].y - otur[j].y) <= 64) { grupNo[j] = grupSayisi; kuyruk.push(j); }
      }
    }
    grupSayisi++;
  }
  const noktaNo = (p) => otur.findIndex((o) => yakin(o.x, p.x) && yakin(o.y, p.y));

  const iz = [];
  const kurbSis = new Kurbagalar({ nesneler: hepsi, suIzi: (x, y, t) => iz.push({ x, y, t }), rng: tohumluRng(5) });
  const L = bosListeler();
  const durum = new Map();      // parca -> { grup, noktalar:Set, ziplarken, oncekiT, sabit }
  let sisDogru = true, grupIci = true, inisIzi = true, gozKirpti = false, inis = 0;
  for (let k = 0; k <= 60 * 30; k++) {
    const t = T0 + k / 30;
    const izOnce = iz.length;
    surSistem(kurbSis, t, L);
    for (const p of L.sirali) {
      const i = noktaNo(p);
      let d = durum.get(p);
      if (!d) { d = { grup: grupNo[i], noktalar: new Set(), ziplarken: false, ilk: { x: p.x, y: p.y }, kipirdadi: false, oncekiT: t, son: i }; durum.set(p, d); }
      if (p.x !== d.ilk.x || p.y !== d.ilk.y) d.kipirdadi = true;
      if (p.kare === 2) { d.ziplarken = true; d.oncekiT = t; continue; }
      if (d.ziplarken && i === d.son) grupIci = false;      // ayni nilufere zipladi: baska nilufer olmali
      d.son = i;
      // oturuyor: bir nilufer uzerinde, sis karesi saate gore
      if (i < 0 || p.kare !== ((t % 2.6) < 0.35 ? 1 : 0)) sisDogru = false;
      if (p.kare === 1) gozKirpti = true;
      if (i >= 0 && grupNo[i] !== d.grup) grupIci = false;
      if (i >= 0) d.noktalar.add(i);
      if (d.ziplarken) {
        // indi: bu karede tam inis noktasinda, (oncekiT, t] icinde dogmus bir su izi
        inis++;
        const izler = iz.slice(izOnce);
        if (!izler.some((z) => z.x === p.x && z.y === p.y + 2 && z.t > d.oncekiT && z.t <= t + 1e-9)) inisIzi = false;
      }
      d.ziplarken = false;
      d.oncekiT = t;
    }
  }
  const kayitlar = [...durum.values()];
  const yalnizGrup = grupNo[otur.length - 1];
  const tekGrupYerinde = kayitlar.filter((d) => d.grup === yalnizGrup).length === 1
    && kayitlar.filter((d) => d.grup === yalnizGrup).every((d) => !d.kipirdadi);
  grupIci = grupIci && kayitlar.length === grupSayisi
    && kayitlar.filter((d) => d.grup !== yalnizGrup).every((d) => d.noktalar.size >= 2);
  inisIzi = inisIzi && inis > 0 && iz.length === inis;
  // durum olay zamaninda ilerler: 60 ve 4 kare/sn ayni ziplamalari verir
  const olaylar = (fps) => {
    const z = [];
    const s = new Kurbagalar({ nesneler: hepsi, suIzi: (x, y, t) => z.push([x, y, Math.round(t * 1e6)]), rng: tohumluRng(5) });
    const L2 = bosListeler();
    for (let k = 0; k <= 60 * fps; k++) surSistem(s, T0 + k / fps, L2);
    return z;
  };
  const olayZamaninda = esitJson(olaylar(60), olaylar(4));
  ok('4.7 kurbaga: sis karesi, kendi grubunda atlar, inince su izi; tek nilufer grubu atlamaz',
    sisDogru && gozKirpti && grupIci && inisIzi && tekGrupYerinde && olayZamaninda,
    `${grupSayisi} grup, ${inis} inis, sis ${sisDogru}, grup ${grupIci}, iz ${inisIzi}, tek ${tekGrupYerinde}, olay ${olayZamaninda}`);
}

/* --- 4.8: ISILTI -------------------------------------------------------------------- */
{
  const a = new CanliDunya({ map: mb, nesneler, tohum: 11 });
  const b = new CanliDunya({ map: mb, nesneler, tohum: 99 });
  const isilti = (d) => d.listeler.suAlti.filter((p) => p.ad === 'isilti');
  const ozet = (d) => isilti(d).map((p) => [p.x, p.y, p.kare]);
  let t8 = null;
  for (let k = 0; k < 200 && t8 === null; k++) {
    const t = T0 + k * 0.05;
    a.adim(t, GOL, DISARI);
    if (isilti(a).length) t8 = t;
  }
  if (t8 !== null) b.adim(t8, GOL, DISARI);
  // tavan: her yeri su olan yapay izgara, butun harita gorus icinde
  const en = 64, boy = 64;
  const genis = new Isiltilar({ map: { width: en, height: boy }, su: new Uint8Array(en * boy).fill(1) });
  const L = bosListeler();
  let enCokIsilti = 0;
  for (let k = 0; k < 60; k++) { surSistem(genis, T0 + k * 0.05, L); enCokIsilti = Math.max(enCokIsilti, L.suAlti.length); }
  ok('4.8 isiltilar belirli, yalniz su hucresinde, tavan 12',
    t8 !== null && esitJson(ozet(a), ozet(b)) && isilti(a).every(suHucresinde) && enCokIsilti <= 12 && enCokIsilti === TAVAN.isilti,
    `${isilti(a).length} isilti, yapay izgarada en cok ${enCokIsilti}`);
}

/* --- 4.9: TAVANLAR ------------------------------------------------------------------- */
{
  const d = new CanliDunya({ map: mb, nesneler, tohum: 3 });
  const dalga = sistem(d, Dalgaciklar), akinti = sistem(d, Akintilar);
  const say = (ad) => { let n = 0; for (const k of Object.keys(d.listeler)) for (const p of d.listeler[k]) if (ad.includes(p.ad)) n++; return n; };
  const r = tohumluRng(77);
  const kam = { x: 800, y: 340, w: 240, h: 160 };
  let tavanlarTuttu = true, kare = 0, enCok = { dalga: 0, akinti: 0 };
  for (let t = T0; t < T0 + 120; kare++) {
    // gezen kamera: dereden gole; duzensiz kare hizi ve bir kez 5 sn bosluk
    kam.x = 760 + 80 * Math.sin((t - T0) * 0.05);
    kam.y = 40 + 300 * (0.5 + 0.5 * Math.sin((t - T0) * 0.07));
    d.adim(t, kam, DISARI);
    enCok.dalga = Math.max(enCok.dalga, dalga.havuz.dizi.length);
    enCok.akinti = Math.max(enCok.akinti, akinti.havuz.dizi.length);
    if (dalga.havuz.dizi.length > TAVAN.dalgacik || dalga.izHavuz.dizi.length > TAVAN.suIzi
      || akinti.havuz.dizi.length > TAVAN.akinti
      || say(['isilti']) > TAVAN.isilti || say(['balik']) > TAVAN.balik
      || say(['ordek', 'yavru']) > TAVAN.ordek || say(['kurbaga']) > TAVAN.kurbaga
      || say(['akinti']) > TAVAN.akinti || say(['dalga_sig', 'dalga_derin']) > TAVAN.dalgacik + TAVAN.suIzi) tavanlarTuttu = false;
    t += kare === 200 ? 5 : 1 / 60 + r() * 0.4;
  }
  ok('4.9 120 sn boyunca hicbir havuz tavanini asmaz', tavanlarTuttu,
    `${kare} kare, en cok ${enCok.dalga} dalgacik, ${enCok.akinti} akinti`);
}

/* --- 4.10: IC MEKAN ------------------------------------------------------------------- */
{
  const ic = harita('indoor_lodge');
  let icListelerBos = true, hataAtti = false, hata = '';
  try {
    const d = new CanliDunya({ map: ic, nesneler: nesneleriCoz(ic), tohum: 11 });
    kos(d, { x: 0, y: 0, w: 240, h: 160 }, T0, 10, 30, () => {
      for (const k of Object.keys(d.listeler)) if (d.listeler[k].length) icListelerBos = false;
    }, { disari: false, ambiyans: 1 });
  } catch (e) { hataAtti = true; hata = e.message; }
  ok('4.10 ic mekan haritasi: canli yok, hata yok', icListelerBos && !hataAtti, hata);

  // canli katmanindaki yanlis nesne: kurulusta her uyari bir kez console.warn
  const yanlis = new TiledMap({
    type: 'map', width: 4, height: 4, tilewidth: 16, tileheight: 16, tilesets: [],
    layers: [
      { id: 1, name: 'cim', type: 'tilelayer', width: 4, height: 4, data: new Array(16).fill(0) },
      { id: 3, name: 'collision', type: 'tilelayer', width: 4, height: 4, data: new Array(16).fill(0) },
      { id: 2, name: 'canli', type: 'objectgroup', objects: [{ id: 9, name: 'kurt', type: '', x: 0, y: 0, width: 16, height: 16, rotation: 0, visible: true }] },
    ],
  }, 'assets/maps/x.tmj');
  const uyarilar = [];
  const eskiWarn = console.warn;
  console.warn = (...a) => uyarilar.push(a.join(' '));
  try {
    const d = new CanliDunya({ map: yanlis, nesneler: [], tohum: 1 });
    d.adim(T0, { x: 0, y: 0, w: 64, h: 64 }, DISARI);
    d.adim(T0 + 1, { x: 0, y: 0, w: 64, h: 64 }, DISARI);
  } finally { console.warn = eskiWarn; }
  ok('4.10b canli katmani uyarilari kurulusta bir kez console.warn ile',
    uyarilar.length === 1 && uyarilar[0].includes('"kurt" (nesne 9) tanınmıyor'), uyarilar.join(' | '));
}

/* --- 4.11: CIZIM SIRASI (kaynak denetimi) --------------------------------------------- */
const R = fs.readFileSync(path.join(ROOT, 'client/js/render/renderer.js'), 'utf8');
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
const r = govde(R, 'render');
ok('4.11 cizim sirasi: su alti zemin animasyonundan sonra, yer nesnelerinden once; CANLI golge/yuz/etiket almaz',
  sira(r, "drawAnimated(ctx, this.cam, 'below'") < sira(r, 'suAlti') && sira(r, 'suAlti') < sira(r, 'yerGorunen')
  && ['_drawShadow', '_drawLitFaces', '_drawLabels'].every((f) => govde(R, f).includes('CANLI')));
ok('4.11b canli adimi kameradan sonra; hava ve bulut mermilerden sonra, catidan once; hepsi isiktan once',
  sira(r, '_kamerayiOturt(') < sira(r, 'this.canli?.adim(') && sira(r, 'this.canli?.adim(') < sira(r, "draw(ctx, this.cam, 'below')")
  && sira(r, 'yerGorunen') < sira(r, '.yer,') && sira(r, '.yer,') < sira(r, 'this._collectVisible(')
  && sira(r, 'this._drawShots(ctx)') < sira(r, '.hava,') && sira(r, '.hava,') < sira(r, '.bulut,')
  && sira(r, '.bulut,') < sira(r, "draw(ctx, this.cam, 'above')") && sira(r, '.bulut,') < sira(r, 'this._drawLight(')
  && govde(R, 'setTilemap').includes('new CanliDunya({ map, nesneler: hepsi })')
  && govde(R, '_collectVisible').includes('o.sira = p.sira - cy') && govde(R, '_drawEntity').includes('case CANLI:'));

/* --- 4.12: canliCiz (sahte tuval, sahte resim) ----------------------------------------- */
{
  // Sahte Image: olcu tablodan; 'yavru' bilerek iki kat genis (kare genisligi resimden okunmali)
  globalThis.Image = class {
    set src(v) {
      this._src = v;
      const ad = /canli\/(\w+)\.png/.exec(v)?.[1];
      const c = CANLI_CIZIM[ad];
      this.width = c ? c.w * c.kare * (ad === 'yavru' ? 2 : 1) : 0;
      this.height = c ? c.h : 0;
      setTimeout(() => (c ? this.onload() : this.onerror()), 0);
    }
    get src() { return this._src; }
  };
  const tuval = () => {
    const g = { globalAlpha: 1, kip: 'source-over', yigin: [], cagri: [] };
    Object.defineProperty(g, 'globalCompositeOperation', { get() { return this.kip; }, set(v) { this.cagri.push(['kip', v]); this.kip = v; } });
    g.save = () => { g.yigin.push(g.globalAlpha); g.cagri.push(['save']); };
    g.restore = () => { g.globalAlpha = g.yigin.pop(); g.cagri.push(['restore']); };
    g.translate = (...a) => g.cagri.push(['translate', ...a]);
    g.scale = (...a) => g.cagri.push(['scale', ...a]);
    g.drawImage = (im, ...a) => g.cagri.push(['drawImage', ...a, g.globalAlpha]);
    return g;
  };
  const P = (ad, ek = {}) => ({ ad, kare: 0, x: 100.4, y: 50, ayna: false, alfa: 1, sira: 50, ...ek });
  const g0 = tuval();
  const yokken = canliCiz(g0, P('ordek'), 10, 20) === false && canliCiz(g0, P('olmayan'), 0, 0) === false && g0.cagri.length === 0;
  await loadImages(['ordek', 'yavru'].map((ad) => PATHS.sprite(canliDosya(ad))));

  const g1 = tuval();
  const duz = canliCiz(g1, P('ordek', { kare: 1 }), 10, 20)
    && esitJson(g1.cagri, [['drawImage', 16, 0, 16, 12, 82, 18, 16, 12, 1]]);   // 100.4-8-10, 50-12-20
  const g2 = tuval();
  canliCiz(g2, P('yavru', { kare: 1 }), 0, 0);
  const resimden = esitJson(g2.cagri, [['drawImage', 18, 0, 18, 8, 96, 42, 18, 8, 1]]);  // 36 px serit / 2 kare
  const g3 = tuval();
  canliCiz(g3, P('ordek', { ayna: true }), 10, 20);
  const ayna = esitJson(g3.cagri, [['save'], ['translate', 98, 18], ['scale', -1, 1], ['drawImage', 0, 0, 16, 12, 0, 0, 16, 12, 1], ['restore']]);
  const g4 = tuval();
  g4.globalAlpha = 0.8;
  canliCiz(g4, P('ordek', { alfa: 0.5 }), 10, 20);
  const alfa = g4.cagri.length === 3 && g4.cagri[0][0] === 'save' && yakin(g4.cagri[1][9], 0.4) && g4.cagri[2][0] === 'restore'
    && g4.globalAlpha === 0.8 && !g4.cagri.some((c) => c[0] === 'kip');
  const g5 = tuval();
  canliListeCiz(g5, [P('ordek'), P('ordek', { x: 5000 }), P('balik')], { x: 10, y: 20, w: 240, h: 160 });
  const liste = g5.cagri.length === 1;
  ok('4.12 canliCiz: resim yoksa false; kare genisligi resimden, ayna, alfa save/restore, birlesim kipi degismez; kamera disi atlanir',
    yokken && duz && resimden && ayna && alfa && liste, `yok ${yokken} duz ${duz} resim ${resimden} ayna ${ayna} alfa ${alfa} liste ${liste}`);
}

/* --- 4.13: SOZLESME -------------------------------------------------------------------- */
{
  const d = new CanliDunya({ map: mb, nesneler, tohum: 11 });
  const L = d.listeler;
  const adlar = Object.keys(L).join(',');
  const dizi = L.sirali;
  d.adim(T0, GOL, DISARI);
  const dolu = L.sirali.length > 0;
  // harita disi gorus: hicbir canli gorunmez (KURU gorusunde artik bir kus alani var)
  d.adim(T0 + 0.5, { x: -4000, y: -4000, w: 240, h: 160 }, DISARI);
  ok('4.13 Listeler kalici ve her adimda bosalir; egikKare -1; CANLI turu',
    adlar === 'suAlti,yer,sirali,hava,bulut,gece,delik' && L.sirali === dizi && dolu && L.sirali.length === 0
    && d.egikKare({ id: 1 }, T0) === -1 && CANLI === 'canli');
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
