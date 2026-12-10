/**
 * KARA CANLILARI - yuruyen takibi, serce (gaga, sekme, kacis, ucus, inis),
 * kelebek ve yusufcuk; renderer'in yuruyen kaynagi. Sahte saatle GERCEK
 * istemci modullerini surer (sentetik alanlar + gercek Meadowbrook); sunucu
 * gerekmez.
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
const { Yuruyenler, SICRAMA_PX, SICRAMA_HIZ } = await yukle('client/js/canli/yuruyen.js');
const { Serceler, Kelebekler, Yusufcuklar } = await yukle('client/js/canli/kara.js');
const { TAVAN, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { TiledMap } = await yukle('shared/tiledMap.js');
const { readTilesetDefs } = await yukle('server/game/tilesetDefs.js');
const { nesneleriCoz, hash } = await yukle('shared/nesne.js');
const { canliSekilleri } = await yukle('shared/canliKatman.js');
const { ENTITY } = await yukle('shared/constants.js');
const { Renderer } = await yukle('client/js/render/renderer.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const esitJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const yakin = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/* --- HARITA VE YARDIMCILAR ------------------------------------------------ */
const yol = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
const json = JSON.parse(fs.readFileSync(yol, 'utf8'));
const mb = new TiledMap(json, 'assets/maps/meadowbrook.tmj', { tilesetDefs: readTilesetDefs(json, yol) });
const nesneler = nesneleriCoz(mb);
const sekil = canliSekilleri(mb);

const DISARI = { disari: true, ambiyans: 1 };
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const TUM_HARITA = { x: 0, y: 0, w: mb.pixelWidth, h: mb.pixelHeight };
const BOS_HARITA = { isSolidPixel: () => false };
const T0 = 100;
const sistem = (d, Tur) => d.sistemler.find((s) => s instanceof Tur);
const bosListeler = () => ({ suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] });

/** Tek sistemi CanliDunya sirasiyla surer: takip, adim, topla (kendi listelerine). */
function surucu(sis, gorus = HER_YER) {
  const takip = new Yuruyenler();
  const L = bosListeler();
  const b = { gorus, ortam: DISARI, yuruyenler: takip.liste, agaclar: [] };
  return {
    L, takip,
    adim(t, kaynak = []) {
      for (const k of Object.keys(L)) L[k].length = 0;
      takip.guncelle(t, kaynak);
      sis.adim(t, b);
      sis.topla(L, t, b);
    },
  };
}

/** Bir serce gecmisinin durum gecisleri: [{ durum, t (tDurum), x, y }]. */
function gecisKaydi(sis) {
  const g = sis.serceler.map(() => []);
  return {
    g,
    kaydet() {
      sis.serceler.forEach((q, i) => {
        const son = g[i][g[i].length - 1];
        if (!son || son.durum !== q.durum || son.t !== q.tDurum) g[i].push({ durum: q.durum, t: q.tDurum, x: q.bx, y: q.by });
      });
    },
  };
}

console.log('=== KARA CANLILARI ===\n');

/* --- 5.1: YURUYEN TAKIBI ---------------------------------------------------- */
{
  const takip = new Yuruyenler();
  takip.guncelle(0, [{ id: 'a', x: 10, y: 20 }, { id: 'b', x: 50, y: 50 }]);
  const ilk = takip.liste.find((q) => q.id === 'a');
  const bKaydi = takip.liste.find((q) => q.id === 'b');
  const ilkGorulme = ilk.adim === 0 && ilk.px === 10 && ilk.py === 20 && !(ilk.sonHareket > -Infinity);
  takip.guncelle(1, [{ id: 'a', x: 15, y: 20 }]);
  const k = takip.liste[0];
  const yolParcasi = k === ilk && k.px === 10 && k.py === 20 && k.x === 15 && k.tOnce === 0 && k.uy === 0;
  // durunca adim 0, yon ve son hareket korunur
  takip.guncelle(2, [{ id: 'a', x: 15, y: 20 }]);
  const durdu = k.adim === 0 && yakin(k.ux, 1) && k.sonHareket === 1 && k.tOnce === 1;
  // yeni gelen yuruyen, silinenin kayit nesnesini yeniden kullanir
  takip.guncelle(3, [{ id: 'a', x: 15, y: 20 }, { id: 'c', x: 0, y: 0 }]);
  const yeniden = takip.liste.length === 2 && takip.liste[1] === bKaydi && bKaydi.id === 'c' && bKaydi.adim === 0;
  // 5.1'in asil olcumu (adim 1 -> 2 araligi)
  const t2 = new Yuruyenler();
  t2.guncelle(0, [{ id: 'a', x: 10, y: 20 }, { id: 'b', x: 50, y: 50 }]);
  t2.guncelle(1, [{ id: 'a', x: 15, y: 20 }]);
  const k2 = t2.liste[0];
  ok('5.1 takip: adim, yon, son hareket; kaynaktan cikan silinir',
    k2.adim === 5 && yakin(k2.ux, 1) && k2.sonHareket === 1 && t2.liste.length === 1
    && ilkGorulme && yolParcasi && durdu && yeniden,
    `ilk ${ilkGorulme}, parca ${yolParcasi}, durdu ${durdu}, yeniden ${yeniden}`);
}

/* --- 5.2: ISINLANMA ------------------------------------------------------------ */
{
  const takip = new Yuruyenler();
  const an = () => ({ ...takip.liste[0] });
  takip.guncelle(10, [{ id: 1, x: 0, y: 0 }]);
  takip.guncelle(11, [{ id: 1, x: 10, y: 0 }]);                  // yurudu: son hareket 11
  const onceki = takip.liste[0].sonHareket;
  takip.guncelle(11.016, [{ id: 1, x: 310, y: 0 }]);             // kapi: 300 px, 16 ms
  const sicra = an();
  takip.guncelle(14.016, [{ id: 1, x: 350, y: 0 }]);             // 3 sn ara, 40 px
  const uzunAra = an();
  takip.guncelle(15.016, [{ id: 1, x: 412, y: 0 }]);             // 1 kare/sn, 62 px
  const yavas = an();
  // sinir: tam SICRAMA_PX hep yurume; ustu, hiz SICRAMA_HIZ'i asarsa isinlanma
  const s2 = new Yuruyenler();
  s2.guncelle(0, [{ id: 1, x: 0, y: 0 }]);
  s2.guncelle(0.016, [{ id: 1, x: SICRAMA_PX, y: 0 }]);                  // 32 px, 16 ms'de bile yurume
  const sinirda = s2.liste[0].adim === SICRAMA_PX;
  const ust = SICRAMA_PX + 1;
  const t2 = 0.016 + ust / (SICRAMA_HIZ * 1.5);
  s2.guncelle(t2, [{ id: 1, x: SICRAMA_PX + ust, y: 0 }]);                // 33 px, 300 px/sn
  const hizli = s2.liste[0].adim === 0;
  s2.guncelle(t2 + ust / (SICRAMA_HIZ * 0.8), [{ id: 1, x: SICRAMA_PX + 2 * ust, y: 0 }]);  // 33 px, 160 px/sn
  const hizliDegil = yakin(s2.liste[0].adim, ust);
  ok('5.2 kapi sicramasi (300 px, 16 ms) ve 3 sn aradan sonraki 40 px adim sayilmaz; 1 kare/sn 62 px yurume sayilir',
    sicra.adim === 0 && sicra.sonHareket === onceki && uzunAra.adim === 0 && yakin(yavas.adim, 62)
    && sicra.px === 310 && sicra.x === 310 && yakin(sicra.ux, 1)
    && yavas.px === 350 && yavas.tOnce === 14.016 && yavas.sonHareket === 15.016 && sinirda && hizli && hizliDegil,
    `sicra ${sicra.adim}, ara ${uzunAra.adim}, yavas ${yavas.adim}, sinir ${sinirda}, hizli ${hizli}/${hizliDegil}`);
}

/* --- 5.3: SERCE SAYISI VE BASLANGIC -------------------------------------------- */
{
  const d = new CanliDunya({ map: mb, nesneler, tohum: 7 });
  const sis = sistem(d, Serceler);
  const ss = sis.serceler;
  d.adim(T0, TUM_HARITA, DISARI);
  const alanIcinde = (q) => {
    const A = sekil.kusAlanlari[q.alan];
    return A && q.p.x >= A.x && q.p.x <= A.x + A.w && q.p.sira >= A.y && q.p.sira <= A.y + A.h
      && !mb.isSolidPixel(q.p.x, q.p.sira) && d.listeler.sirali.includes(q.p);
  };
  const alanSayilari = sekil.kusAlanlari.map((_, i) => ss.filter((q) => q.alan === i).length);
  const beklenen = sekil.kusAlanlari.map((a) => a.sayi);
  const toplam = beklenen.reduce((a, b) => a + b, 0);
  // tavan: iki alan 10'ar serce ister, en cok TAVAN.serce
  const cok = new Serceler({
    kusAlanlari: [{ id: 1, x: 0, y: 0, w: 160, h: 80, sayi: 10 }, { id: 2, x: 200, y: 0, w: 160, h: 80, sayi: 10 }],
    map: BOS_HARITA, rng: tohumluRng(3),
  });
  ok('5.3 serce sayisi alan sayilarinin toplami, hepsi alaninda baslar',
    ss.length === 10 && toplam === 10 && ss.every(alanIcinde) && esitJson(alanSayilari, beklenen)
    && cok.serceler.length === TAVAN.serce,
    `${ss.length} serce, alanlar ${alanSayilari.join('/')}, tavan ${cok.serceler.length}`);
}

/* --- 5.4: YERDE EYLEM ------------------------------------------------------------- */
{
  const alan = { id: 1, x: 100, y: 100, w: 320, h: 160, sayi: 4 };
  const sis = new Serceler({ kusAlanlari: [alan], map: BOS_HARITA, rng: tohumluRng(41) });
  const s = surucu(sis);
  const FPS = 240;
  const eylemAraliklari = [], sekmeler = [];
  let gaga = 0, donus = 0;
  const iz = sis.serceler.map(() => ({ durum: '', tDurum: NaN, sonra: NaN, x: NaN, y: NaN, ayna: false, kare: 0, t: NaN, hop: null }));
  for (let k = 0; k <= 60 * FPS; k++) {
    const t = T0 + k / FPS;
    s.adim(t);
    sis.serceler.forEach((q, i) => {
      const z = iz[i], p = q.p;
      const yerde = q.durum === 'yer' && z.durum === 'yer' && q.tDurum === z.tDurum;
      if (yerde) {
        // eylem araligi: yerde kesintisiz kalirken bir sonraki eylem zamani ilerledi
        if (q.sonra !== z.sonra) eylemAraliklari.push(q.sonra - z.sonra);
        // sekme: yer konumunun (x, sira) kare kare oynadigi kesintisiz parca
        const oynadi = p.x !== z.x || p.sira !== z.y;
        if (oynadi && !z.hop) z.hop = { x0: z.x, y0: z.y, t0: z.t, hMax: 0 };
        if (z.hop) z.hop.hMax = Math.max(z.hop.hMax, p.sira - p.y);
        if (!oynadi && z.hop) {
          sekmeler.push({ dx: z.x - z.hop.x0, dy: z.y - z.hop.y0, sure: z.t - z.hop.t0, hMax: z.hop.hMax });
          z.hop = null;
        }
        if (p.kare === 1 && z.kare === 0) gaga++;
        if (!oynadi && p.ayna !== z.ayna) donus++;
      } else z.hop = null;
      Object.assign(z, { durum: q.durum, tDurum: q.tDurum, sonra: q.sonra, x: p.x, y: p.sira, ayna: p.ayna, kare: p.kare, t });
    });
  }
  const dt = 1 / FPS;
  const sekmeSinirda = (h) => Math.abs(h.dx) <= 8 + 1e-9 && Math.abs(h.dy) <= 4 + 1e-9 && h.hMax > 0 && h.hMax <= 3 + 1e-9
    && h.sure >= 0.22 - 1e-9 && h.sure <= 0.22 + 2 * dt + 1e-9;
  ok('5.4 yerde 0.5-1.6 sn\'de bir eylem; sekme en cok 8x4 px, 0.22 sn',
    eylemAraliklari.length > 60 && sekmeler.length > 20 && gaga > 10 && donus > 3
    && eylemAraliklari.every((d) => d >= 0.5 && d <= 1.6) && sekmeler.every(sekmeSinirda),
    `${eylemAraliklari.length} eylem, ${sekmeler.length} sekme, ${gaga} gaga, ${donus} donus`);
}

/* --- 5.5: HAREKETLI YURUYENDEN KACIS (gercek CanliDunya baglantisi) ---------------- */
{
  const d = new CanliDunya({ map: mb, nesneler, tohum: 7 });
  const sis = sistem(d, Serceler);
  const kam = { x: 300, y: 400, w: 400, h: 240 };
  d.adim(T0, kam, DISARI, []);
  const hedef = sis.serceler.find((q) => q.alan === 0);
  const x0 = hedef.bx - 80, y0 = hedef.by;
  const kaynak = [{ id: 'yuruyen', x: x0, y: y0 }];
  let kacti = null, mesafe = NaN, baglandi = false;
  for (let k = 1; k <= 3 * 60 && !kacti; k++) {
    const t = T0 + k / 60;
    kaynak[0].x = x0 + 62 * (k / 60);
    d.adim(t, kam, DISARI, kaynak);
    if (k === 2) baglandi = d.takip.liste.length === 1 && d.takip.liste[0].sonHareket === t && sis.serceler.length === 10;
    if (hedef.durum !== 'yer') { kacti = hedef; mesafe = Math.hypot(hedef.x0 - kaynak[0].x, hedef.y0 - kaynak[0].y); }
  }
  ok('5.5 hareketli yuruyen 30 px\'e girince kacar, ters yone',
    kacti && kacti.durum === 'kalk' && Math.sign(kacti.vx) === 1 && mesafe < 30 && mesafe > 20 && baglandi
    && kacti.vx >= 58 && kacti.vx <= 72 && kacti.vy >= -16 && kacti.vy <= -6,
    `kacis mesafesi ${mesafe.toFixed(1)} px, vx ${kacti?.vx?.toFixed(1)}, takip ${baglandi}`);
}

/* --- 5.6: DURAN YURUYEN ------------------------------------------------------------- */
{
  const alan = { id: 1, x: 100, y: 100, w: 64, h: 32, sayi: 1 };
  const kur = () => {
    const sis = new Serceler({ kusAlanlari: [alan], map: BOS_HARITA, rng: tohumluRng(5) });
    const s = surucu(sis);
    s.adim(T0);
    return { s, q: sis.serceler[0] };
  };
  // 20 px'te duran yuruyen: 0.33 sn bekler (ilk eylem en erken 0.5 sn'de, serce kipirdamaz)
  const A = kur();
  const kA = [{ id: 1, x: A.q.bx - 20, y: A.q.by }];
  for (let k = 1; k <= 20; k++) A.s.adim(T0 + k / 60, kA);
  const yirmi = A.q;
  // 10 px'te duran yuruyen: hemen kacirir
  const B = kur();
  B.s.adim(T0 + 1 / 60, [{ id: 1, x: B.q.bx - 10, y: B.q.by }]);
  const on = B.q;
  // 20 px'te HAREKETLI yuruyen kacirir (yaricap 30)
  const C = kur();
  const kC = [{ id: 1, x: C.q.bx - 40, y: C.q.by }];
  C.s.adim(T0 + 1 / 60, kC);
  kC[0].x = C.q.bx - 20;
  C.s.adim(T0 + 2 / 60, kC);
  ok('5.6 duran yuruyen 20 px\'te kacirmaz, 10 px\'te kacirir',
    yirmi.durum === 'yer' && on.durum === 'kalk' && Math.sign(on.vx) === 1 && C.q.durum === 'kalk',
    `20 px duran ${yirmi.durum}, 10 px duran ${on.durum}, 20 px hareketli ${C.q.durum}`);
}

/* --- 5.7: UCUS DONGUSU VE INIS ------------------------------------------------------- */
{
  // A alani duran yuruyenin 60 px icinde kalir: butun inisler B'ye, B'deki kati seridin disina
  const A = { id: 1, x: 100, y: 100, w: 40, h: 20, sayi: 2 };
  const B = { id: 2, x: 400, y: 100, w: 200, h: 100, sayi: 4 };
  const kati = (x) => x >= 448 && x < 480;
  const sis = new Serceler({ kusAlanlari: [A, B], map: { isSolidPixel: (x) => kati(x) }, rng: tohumluRng(9) });
  const s = surucu(sis);
  const yuruyen = [{ id: 'duran', x: 120, y: 110 }];
  const kayit = gecisKaydi(sis);
  for (let k = 0; k <= 300 * 30; k++) { s.adim(T0 + k / 30, yuruyen); kayit.kaydet(); }
  let donguDogru = true, tamDongu = 0;
  const inisler = [];
  const SONRAKI = { yer: 'kalk', kalk: 'bekle', bekle: 'in', in: 'yer' };
  for (const g of kayit.g) {
    for (let i = 1; i < g.length; i++) {
      const a = g[i - 1], b = g[i], d = b.t - a.t;
      if (SONRAKI[a.durum] !== b.durum) donguDogru = false;
      if (a.durum === 'kalk' && !yakin(d, 3.5)) donguDogru = false;
      if (a.durum === 'bekle' && !(d >= 4 && d <= 9)) donguDogru = false;
      if (a.durum === 'in') { if (!yakin(d, 2.6)) donguDogru = false; inisler.push(b); tamDongu++; }
    }
  }
  const alanda = (n) => [A, B].some((al) => n.x >= al.x && n.x <= al.x + al.w && n.y >= al.y && n.y <= al.y + al.h);
  const inisGecerli = (n) => alanda(n) && !kati(n.x) && Math.hypot(n.x - 120, n.y - 110) > 60;
  ok('5.7 3.5 sn ucus, 4-9 sn bekleme, 2.6 sn inis; inis alanda, kati olmayan karede, yuruyene > 60 px',
    donguDogru && tamDongu >= 12 && inisler.every(inisGecerli),
    `${tamDongu} tam dongu, ${inisler.filter(inisGecerli).length}/${inisler.length} gecerli inis`);
}

/* --- 5.8: KENDILIGINDEN KALKIS ------------------------------------------------------- */
{
  const alan = { id: 1, x: 100, y: 100, w: 200, h: 100, sayi: 5 };
  const sis = new Serceler({ kusAlanlari: [alan], map: BOS_HARITA, rng: tohumluRng(17) });
  const s = surucu(sis);
  const kayit = gecisKaydi(sis);
  for (let k = 0; k <= 300 * 30; k++) { s.adim(T0 + k / 30); kayit.kaydet(); }
  // inisten sonraki yerde kalis (ilk kalkis kademeli, 5.8b)
  const kalkislar = [];
  for (const g of kayit.g) {
    for (let i = 2; i < g.length; i++) if (g[i - 2].durum === 'in' && g[i - 1].durum === 'yer') kalkislar.push(g[i].t - g[i - 1].t);
  }
  ok('5.8 yuruyen yokken kendiliginden kalkis inisten 12-26 sn sonra',
    kalkislar.length >= 15 && kalkislar.every((d) => d >= 12 && d <= 26),
    `${kalkislar.length} kalkis, en kisa ${Math.min(...kalkislar).toFixed(2)}, en uzun ${Math.max(...kalkislar).toFixed(2)}`);
}

/* --- 5.8b: ILK KALKIS KADEMELI (taslak: 10 + i * 7) ---------------------------------- */
{
  // alan icindeki k. serce ilk kez t0 + 10 + 7k + [0, 3] sn'de kalkar: bir alan birden bosalmaz
  const alanlar = [{ id: 1, x: 100, y: 100, w: 200, h: 100, sayi: 4 }, { id: 2, x: 400, y: 100, w: 200, h: 100, sayi: 3 }];
  const sis = new Serceler({ kusAlanlari: alanlar, map: BOS_HARITA, rng: tohumluRng(23) });
  const alanSirasi = sis.serceler.map((q, i) => sis.serceler.slice(0, i).filter((r) => r.alan === q.alan).length);
  const ilkAlan = sis.serceler.map((q) => q.alan);
  const s = surucu(sis);
  const ilk = sis.serceler.map(() => NaN);
  for (let k = 0; k <= 60 * 30; k++) {
    s.adim(T0 + k / 30);
    sis.serceler.forEach((q, i) => { if (Number.isNaN(ilk[i]) && q.durum === 'kalk') ilk[i] = q.tDurum - T0; });
  }
  const pencerede = ilk.every((d, i) => d >= 10 + 7 * alanSirasi[i] - 1e-9 && d <= 13 + 7 * alanSirasi[i] + 1e-9);
  const dortlu = ilk.filter((_, i) => ilkAlan[i] === 0);
  const ayrik = dortlu.length === 4 && dortlu.every((a, i) => dortlu.every((b, j) => i === j || Math.abs(a - b) >= 5));
  ok('5.8b ilk kalkis kademeli: alandaki k. serce t0 + 10 + 7k + 0-3 sn\'de; 4 serceli alanda ikiser en az 5 sn arayla',
    pencerede && ayrik, `ilk kalkislar ${ilk.map((d) => d.toFixed(2)).join(', ')} sn`);
}

/* --- 5.9: KARE HIZINDAN BAGIMSIZLIK -------------------------------------------------- */
{
  let gecis = 0;
  const sercAnlik = (fps) => {
    const d = new CanliDunya({ map: mb, nesneler, tohum: 21 });
    const sis = sistem(d, Serceler);
    const once = sis.serceler.map((q) => q.durum);
    for (let k = 0; k <= 120 * fps; k++) {
      d.adim(T0 + k / fps, TUM_HARITA, DISARI);
      sis.serceler.forEach((q, i) => { if (q.durum !== once[i]) { once[i] = q.durum; if (fps === 60) gecis++; } });
    }
    return sis.serceler.map((q) => (q.durum === 'bekle'
      ? { durum: q.durum, t: q.tDurum, donus: q.donus }
      : { durum: q.durum, t: q.tDurum, alan: q.alan, x: q.p.x, y: q.p.y, sira: q.p.sira, kare: q.p.kare, ayna: q.p.ayna }));
  };
  const a = sercAnlik(60), b = sercAnlik(4);
  ok('5.9 serce durumu kare hizindan bagimsiz (60 ve 4 kare/sn, yuruyensiz, 120 sn)',
    esitJson(a, b) && gecis >= 20, `${gecis} durum gecisi`);
}

/* --- 5.9b: UCUS VE INIS SOLMASI (havada yok olma/belirme yok) ----------------------- */
{
  const alan = { id: 1, x: 100, y: 100, w: 200, h: 100, sayi: 1 };
  const sis = new Serceler({ kusAlanlari: [alan], map: BOS_HARITA, rng: tohumluRng(5) });
  const s = surucu(sis);
  const k = sis.serceler[0];
  let yerAlfa = true, ucusSonu = null, inisBasi = null, inisSonra = null, yerGecti = false;
  for (let i = 0; i <= 80 * 100; i++) {
    const t = T0 + i / 100;
    s.adim(t);
    if (k.durum === 'yer') { if (k.p.alfa !== 1) yerAlfa = false; if (k.g.alfa !== 1) yerAlfa = false; }
    if (k.durum === 'kalk' && t - k.tDurum > 3.4 && !ucusSonu) ucusSonu = { pa: k.p.alfa, ga: k.g.alfa };
    if (k.durum === 'in' && t - k.tDurum < 0.02 && !inisBasi) inisBasi = { pa: k.p.alfa, ga: k.g.alfa };
    if (k.durum === 'in' && t - k.tDurum > 0.3 && inisBasi && !inisSonra) inisSonra = { pa: k.p.alfa, ga: k.g.alfa };
    if (k.durum === 'in' && t - k.tDurum > 1.0 && k.p.alfa < 1) yerGecti = true;
  }
  ok('5.9b ucus sonunda serce ve golgesi solar (alfa < 1)',
    ucusSonu && ucusSonu.pa < 1 && ucusSonu.ga < 1, JSON.stringify(ucusSonu));
  ok('5.9b inis basinda alfa ~0, sonra yukselir',
    inisBasi && inisBasi.pa < 0.1 && inisBasi.ga < 0.1 && inisSonra && inisSonra.pa > inisBasi.pa && inisSonra.ga > inisBasi.ga && !yerGecti,
    `${JSON.stringify(inisBasi)} -> ${JSON.stringify(inisSonra)}`);
  ok('5.9b yerdeki serce ve golgesi tam opak (alfa 1)', yerAlfa);
}

/* --- 5.10: KELEBEK ------------------------------------------------------------------- */
{
  const RENK = ['t', 'm', 'b'];
  const kel = (tohum) => sistem(new CanliDunya({ map: mb, nesneler, tohum }), Kelebekler).kelebekler
    .map((k) => [k.cicek.id, k.p.ad]);
  const secim = kel(1);
  const renkDogru = secim.every(([id, ad]) => ad === `kelebek_${RENK[Math.floor(hash(id, 12) * 3)]}`)
    && secim.every(([id]) => hash(id, 11) < 0.12);
  // tavan: 600 sentetik cicekten hash sirasiyla ilk 24
  const cok = Array.from({ length: 600 }, (_, i) => ({ id: 5000 + i, x: (i % 30) * 20, y: Math.floor(i / 30) * 20, faz: i * 0.1, props: { canli: 'kelebek' } }));
  const beklenen = cok.filter((n) => hash(n.id, 11) < 0.12).sort((p, q) => hash(p.id, 11) - hash(q.id, 11)).slice(0, 24).map((n) => n.id);
  const tavanli = new Kelebekler({ nesneler: cok }).kelebekler.map((k) => k.cicek.id);
  const tavanDogru = beklenen.length === TAVAN.kelebek && esitJson(tavanli, beklenen);
  // ucus: cicegin 26 px yakininda (yatay ve dikey), formul ve kare taslaktan; gorus disi cizilmez
  const sis = new Kelebekler({ nesneler });
  const ilk = sis.kelebekler[0].cicek;
  const gorus = { x0: ilk.x - 30, y0: ilk.y - 40, x1: ilk.x + 30, y1: ilk.y + 10 };
  const s = surucu(sis, gorus);
  let hepYakin = true, formul = true, gorusDogru = true, goruldu = 0;
  for (let k = 0; k <= 30 * 30; k++) {
    const t = T0 + k / 30;
    s.adim(t);
    for (const kb of sis.kelebekler) {
      const n = kb.cicek, p = kb.p, f = n.faz;
      const x = n.x + Math.sin(t * 0.7 + f) * 20 + Math.sin(t * 1.9 + f) * 5;
      const y = n.y - 12 + Math.cos(t * 1.1 + f) * 9 + Math.sin(t * 3.3 + f) * 2;
      const icinde = x >= gorus.x0 && x <= gorus.x1 && y >= gorus.y0 && y <= gorus.y1;
      if (s.L.hava.includes(p) !== icinde) gorusDogru = false;
      if (!icinde) continue;
      goruldu++;
      if (!(yakin(p.x, x) && yakin(p.y, y) && p.kare === Math.floor(t * 9 + f) % 2)) formul = false;
      if (Math.abs(p.x - n.x) > 26 || Math.abs(p.y - n.y) > 26) hepYakin = false;
    }
  }
  ok('5.10 kelebek: belirli secim, en cok 24, cicegin 26 px yakininda',
    esitJson(kel(1), kel(2)) && kel(1).length <= 24 && secim.length > 0 && hepYakin && renkDogru && tavanDogru && formul && gorusDogru && goruldu > 0,
    `${secim.length} kelebek, renk ${renkDogru}, tavan ${tavanDogru}, formul ${formul}, gorus ${gorusDogru}`);
}

/* --- 5.11: YUSUFCUK ------------------------------------------------------------------ */
{
  const sazlar = nesneler.filter((n) => n.props?.canli === 'yusufcuk');
  const sis = new Yusufcuklar({ nesneler, rng: tohumluRng(8) });
  const Y = sis.yusufcuklar;
  const sayiDogru = Y.length === Math.min(TAVAN.yusufcuk, Math.ceil(sazlar.length / 8)) && Y.length > 0;
  const evler = sazlar.slice().sort((a, b) => hash(a.id, 13) - hash(b.id, 13)).slice(0, Y.length).map((n) => n.id);
  const evDogru = esitJson(Y.map((y) => y.saz.id), evler);
  const s = surucu(sis);
  const once = Y.map((y) => ({ durum: y.durum, t: y.tDurum }));
  const atilislar = [];
  let asiliSinirda = true, kareDogru = true, aynaDogru = true, asiliKare = 0;
  // titreme fazi: her yusufcugun ev sazinin fazi (baska saza gecse de degismez)
  const evFaz = Y.map((y) => sazlar.find((n) => n.id === y.saz.id).faz);
  let fazDogru = true, ayriKare = 0, ayriFaz = true;
  const ofs = Y.map(() => ({ dx: 0, dy: 0 }));
  for (let k = 0; k <= 60 * 60; k++) {
    const t = T0 + k / 60;
    s.adim(t);
    Y.forEach((y, i) => {
      const p = y.p;
      if (!s.L.hava.includes(p) || (p.kare !== 0 && p.kare !== 1) || p.kare !== Math.floor(t * 24) % 2) kareDogru = false;
      if (y.durum === 'asili') {
        asiliKare++;
        // titreme: bir sazin 1.2 x 1 px cevresinde, sazin 18 px ustunde
        if (!sazlar.some((n) => Math.abs(p.x - n.x) <= 1.2 + 1e-9 && Math.abs(p.y - (n.y - 18)) <= 1 + 1e-9)) asiliSinirda = false;
        const f = evFaz[i];
        if (!(yakin(p.x, y.saz.x + Math.sin(t * 6 + f) * 1.2) && yakin(p.y, y.saz.y - 18 + Math.cos(t * 4.3 + f) * 1))) fazDogru = false;
      }
      ofs[i].dx = p.x - y.saz.x; ofs[i].dy = p.y - (y.saz.y - 18);
    });
    // ayni anda asili iki yusufcugun titreme kaymasi farkli
    const asili = Y.map((y, i) => i).filter((i) => Y[i].durum === 'asili');
    if (asili.length >= 2) {
      ayriKare++;
      for (const a of asili) for (const b of asili) {
        if (a < b && Math.abs(ofs[a].dx - ofs[b].dx) < 1e-9 && Math.abs(ofs[a].dy - ofs[b].dy) < 1e-9) ayriFaz = false;
      }
    }
    Y.forEach((y, i) => {
      const p = y.p;
      const o = once[i];
      if (o.durum === 'atil' && y.durum === 'asili') {
        atilislar.push({ mesafe: Math.hypot(y.saz.x - y.onceki.x, y.saz.y - y.onceki.y), sure: y.tDurum - o.t });
      }
      // cizim sola bakar (tools/dunya/canli.js): saga atilirken aynalanir
      if (o.durum === 'asili' && y.durum === 'atil' && p.ayna !== (y.saz.x > y.onceki.x)) aynaDogru = false;
      o.durum = y.durum; o.t = y.tDurum;
    });
  }
  // komsusu olmayan saz: yerinde kalir
  const yalniz = new Yusufcuklar({ nesneler: [{ id: 1, x: 50, y: 50, props: { canli: 'yusufcuk' } }], rng: tohumluRng(2) });
  const sy = surucu(yalniz);
  let yerinde = yalniz.yusufcuklar.length === 1;
  for (let k = 0; k <= 30 * 30; k++) {
    sy.adim(T0 + k / 30);
    const y = yalniz.yusufcuklar[0];
    if (y.durum !== 'asili' || Math.abs(y.p.x - 50) > 1.2 + 1e-9 || Math.abs(y.p.y - 32) > 1 + 1e-9) yerinde = false;
  }
  // olay zamaninda: 60 ve 4 kare/sn her yusufcugun ayni atilislari
  const olaylar = (fps) => {
    const z = new Yusufcuklar({ nesneler, rng: tohumluRng(8) });
    const sz = surucu(z);
    const out = z.yusufcuklar.map(() => []);
    const durum = z.yusufcuklar.map(() => '');
    for (let k = 0; k <= 60 * fps; k++) {
      sz.adim(T0 + k / fps);
      z.yusufcuklar.forEach((y, i) => { if (y.durum !== durum[i]) { durum[i] = y.durum; out[i].push([y.durum, y.saz.id, y.tDurum]); } });
    }
    return out;
  };
  const olayZamaninda = esitJson(olaylar(60), olaylar(4));
  ok('5.11 yusufcuk: saz ustunde titrer, 96 px icindeki saza 0.45 sn\'de atilir',
    asiliSinirda && atilislar.length >= 20 && atilislar.every((a) => a.mesafe <= 96 && a.mesafe > 0 && yakin(a.sure, 0.45))
    && sayiDogru && evDogru && kareDogru && aynaDogru && asiliKare > 0 && yerinde && olayZamaninda,
    `${Y.length} yusufcuk, ${atilislar.length} atilis, ev ${evDogru}, kare ${kareDogru}, ayna ${aynaDogru}, yalniz ${yerinde}, olay ${olayZamaninda}`);
  ok('5.11b her yusufcuk ev sazinin faziyla titrer: ayni anda iki yusufcugun kaymasi farkli',
    fazDogru && ayriFaz && ayriKare > 0, `faz ${fazDogru}, ${ayriKare} karede ikiden cok asili, ayri ${ayriFaz}`);
}

/* --- 5.12: RENDERER YURUYEN KAYNAGI VE CANLI OGE HAVUZU ------------------------------ */
{
  const R = fs.readFileSync(path.join(ROOT, 'client/js/render/renderer.js'), 'utf8');
  /** `ad(` ile baslayan metot tanimindan eslesen kapanis suslu parantezine kadar. */
  const govde = (metin, ad) => {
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
  };
  const ent = new Map([
    [7, { id: 7, t: ENTITY.PLAYER, rx: 999, ry: 999 }],   // kendimiz: tahmini konum kullanilir
    [8, { id: 8, t: ENTITY.PLAYER, rx: 30, ry: 40 }],
    [9, { id: 9, t: ENTITY.NPC, rx: 50, ry: 60 }],
    [10, { id: 10, t: ENTITY.MOB, rx: 70, ry: 80 }],
    [11, { id: 11, t: ENTITY.NODE, rx: 90, ry: 99 }],
  ]);
  const sahte = {
    world: { selfId: 7, entities: ent }, _local: { renderX: () => 100, renderY: () => 50 },
    _yuruyenDizi: [], _yuruyenNesne: [],
  };
  const topla = (r) => Renderer.prototype._yuruyenleriTopla.call(r);
  const d1 = topla(sahte);
  const ilk = d1.map((o) => ({ ...o }));
  const nesne1 = d1[1];
  ent.get(8).rx = 31;
  ent.delete(9);
  const d2 = topla(sahte);
  const yuruyenDogru = esitJson(ilk, [{ id: 7, x: 100, y: 50 }, { id: 8, x: 30, y: 40 }, { id: 9, x: 50, y: 60 }]);
  const yeniden = d1 === d2 && d2[1] === nesne1 && d2[1].x === 31 && d2.length === 2;
  // sirali canli ogeleri havuzdan: iki karede ayni nesneler
  const p1 = { ad: 'serce', kare: 0, x: 10, y: 20, ayna: false, alfa: 1, sira: 20 };
  const p2 = { ad: 'serce', kare: 0, x: 30, y: 25, ayna: false, alfa: 1, sira: 25 };
  const sahte2 = {
    world: { selfId: null, entities: new Map() }, cam: { x: 5, y: 5, w: 100, h: 100 },
    canli: { listeler: { sirali: [p1, p2] } }, _canliOgeler: [],
  };
  const c1 = Renderer.prototype._collectVisible.call(sahte2, null, 0).slice();
  const c2 = Renderer.prototype._collectVisible.call(sahte2, null, 0);
  const havuzlu = c1.length === 2 && c2[0] === c1[0] && c2[1] === c1[1] && c2[0].c === p1 && c2[0].sira === 15
    && c2[1].sx === 25 && c2[0].e.t === 'canli';
  const g = govde(R, '_yuruyenleriTopla');
  const kaynak = govde(R, 'render').includes('this.canli?.adim(timeMs / 1000, this.cam, this._canliOrtam, this._yuruyenleriTopla(), this._agaclariTopla())')
    && g.includes('ENTITY.PLAYER') && g.includes('ENTITY.NPC') && !g.includes('ENTITY.MOB');
  ok('5.12 renderer: yuruyenler yerel oyuncu + diger oyuncular + NPC (canavar yok), dizi ve nesneler yeniden kullanilir; canli ogeleri havuzdan',
    yuruyenDogru && yeniden && havuzlu && kaynak, `yuruyen ${yuruyenDogru}, yeniden ${yeniden}, havuz ${havuzlu}, kaynak ${kaynak}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
