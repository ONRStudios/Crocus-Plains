/**
 * YURUYUS EFEKTLERI - yolda toz, kumda ayak izi, yanindan gecilen otun
 * egilmesi, uzun otta kirinti; isinlanma, kare hizi ve kalabalik. Sahte saatle
 * GERCEK istemci modullerini surer: sentetik harita gercek meadow_zemin.tsj
 * tanimiyla bellekte kurulur (8x4 karo: satir 0 yol, 1 kum, 2 su, 3 cim),
 * 8.10 ve 8.12 gercek Meadowbrook'u okur. Sunucu gerekmez.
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
const {
  YuruyusEfektleri, ottaMi, egilirIzgarasi,
  TOZ_ADIM, IZ_ADIM, OT_ADIM, EGILME_ADIM, EGILME_SN, IZ_OMUR, TOZ_OMUR,
} = await yukle('client/js/canli/yuruyus.js');
const { Yuruyenler } = await yukle('client/js/canli/yuruyen.js');
const { CanliDunya } = await yukle('client/js/canli/dunya.js');
const { TAVAN, tohumluRng } = await yukle('client/js/canli/zaman.js');
const { zeminTablosu, ayakZemini } = await yukle('shared/zeminTuru.js');
const { TiledMap } = await yukle('shared/tiledMap.js');
const { readTilesetDefs } = await yukle('server/game/tilesetDefs.js');
const { nesneleriCoz, siraAnahtari } = await yukle('shared/nesne.js');
await yukle('client/js/render/renderer.js');                 // renderer modulu yuklenebiliyor

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const yakin = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const oku = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const kaynak = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const DISARI = { disari: true, ambiyans: 1 };
const HER_YER = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
const T0 = 100;
const HIZ = 62;
const bosListeler = () => ({ suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] });

/* --- SENTETIK HARITA (gercek meadow_zemin.tsj, bellekte) ------------------- */
const ZEMIN_SET = '../tilesets/meadow_zemin.tsj';
const zeminDef = oku('assets/tilesets/meadow_zemin.tsj');
/** Wang takiminin dort kosesi dolu ilk karosu (gid); cim Wang'da yok, tipli tam karo. */
const tamKaro = (ad, def = zeminDef) => {
  if (ad === 'cim') return zeminDef.tiles.find((t) => (t.type || t.class) === 'cim').id + 1;
  const ws = def.wangsets.find((w) => w.name === ad);
  return ws.wangtiles.find((w) => [1, 3, 5, 7].every((i) => w.wangid[i] > 0)).tileid + 1;
};
function haritaKur(satirlar, set = ZEMIN_SET, def = zeminDef) {
  const W = 8, H = satirlar.length, data = [];
  for (const s of satirlar) for (let i = 0; i < W; i++) data.push(tamKaro(s, def));
  const json = {
    type: 'map', width: W, height: H, tilewidth: 16, tileheight: 16,
    tilesets: [{ firstgid: 1, source: set }],
    layers: [
      { name: 'zemin', type: 'tilelayer', width: W, height: H, data },
      { name: 'collision', type: 'tilelayer', width: W, height: H, data: new Array(W * H).fill(0) },
    ],
  };
  return new TiledMap(json, 'assets/maps/sentetik.tmj', { tilesetDefs: { [set]: def } });
}
const M = haritaKur(['yol', 'kum', 'su', 'cim']);
const MT = zeminTablosu(M);
const M2 = haritaKur(['derin', 'acik']);
const ortasi = (satir) => satir * 16 + 8;

/** Bir YuruyusEfektleri'ni CanliDunya sirasiyla surer (takip, adim, topla); doganlari biriktirir. */
function surucu({ harita = M, nesneler = [], tohum = 1, gorus = HER_YER, toprakMi } = {}) {
  const sis = new YuruyusEfektleri({ map: harita, tablo: zeminTablosu(harita), nesneler, rng: tohumluRng(tohum), toprakMi });
  const takip = new Yuruyenler();
  const L = bosListeler();
  const b = { gorus, ortam: DISARI, yuruyenler: takip.liste, agaclar: [] };
  const dogan = { toz: new Set(), iz: new Set(), ot: new Set() };
  return {
    sis, takip, L, b, dogan,
    adim(t, kaynakDizi = []) {
      for (const k of Object.keys(L)) L[k].length = 0;
      takip.guncelle(t, kaynakDizi);
      b.yuruyenler = takip.liste;
      sis.adim(t, b);
      sis.topla(L, t, b);
      for (const p of sis.tozlar.dizi) dogan.toz.add(p);
      for (const p of sis.izler.dizi) dogan.iz.add(p);
      for (const p of sis.kirintilar.dizi) dogan.ot.add(p);
    },
    /** Duz yuruyus (x0,y0) -> (x1,y1), 62 px/sn, `fps` kare/sn; her kareden sonra `her(t)`. Bitis zamanini dondurur. */
    yuru(id, x0, y0, x1, y1, { fps = 60, t0 = T0, her = null } = {}) {
      const sure = Math.hypot(x1 - x0, y1 - y0) / HIZ, n = Math.ceil(sure * fps - 1e-9);
      const k = [{ id, x: x0, y: y0 }];
      for (let i = 0; i <= n; i++) {
        const t = i === n ? t0 + sure : t0 + i / fps, f = (t - t0) / sure;
        k[0].x = x0 + (x1 - x0) * f; k[0].y = y0 + (y1 - y0) * f;
        this.adim(t, k);
        if (her) her(t);
      }
      return t0 + sure;
    },
  };
}
const sirali = (set) => [...set].sort((a, b) => a.t0 - b.t0);

console.log('=== YURUYUS EFEKTLERI ===\n');

ok('8.0 sentetik harita: satirlar yol, kum, su, cim; derin ve acik', ayakZemini(M, MT, 40, 8) === 'yol'
  && ayakZemini(M, MT, 40, 24) === 'kum' && ayakZemini(M, MT, 40, 40) === 'su' && ayakZemini(M, MT, 40, 56) === 'cim'
  && ayakZemini(M2, zeminTablosu(M2), 40, 8) === 'derin' && ayakZemini(M2, zeminTablosu(M2), 40, 24) === 'acik'
  && TOZ_ADIM === 7 && IZ_ADIM === 6 && OT_ADIM === 6 && EGILME_ADIM === 3 && EGILME_SN === 0.45 && IZ_OMUR === 8 && TOZ_OMUR === 0.6);

/* --- 8.1c: SAHIPLI ARAZININ TOPRAGI (haritada cim, ustunde toprak) ------------- */
{
  const say = (toprakMi) => { const d = surucu({ toprakMi }); d.yuru(1, 20, ortasi(3), 90.5, ortasi(3)); return d.dogan.toz.size; };
  const yari = surucu({ toprakMi: (x) => x >= 56 }); yari.yuru(1, 20, ortasi(3), 90.5, ortasi(3));
  ok('8.1c cimde toz yok, ustu arazi topragiysa var; yalniz topragin ustunde', say(undefined) === 0 && say(() => true) >= 9
    && yari.dogan.toz.size > 0 && [...yari.dogan.toz].every((p) => 20 + (p.t0 - T0) * HIZ >= 56 - 1e-6), `${say(() => true)} toz`);
}

/* --- 8.1: YOLDA TOZ ----------------------------------------------------------- */
{
  const d = surucu();
  d.yuru(1, 20, ortasi(0), 90.5, ortasi(0));
  const tozlar = sirali(d.dogan.toz);
  // tam 7 px'te bir: k. toz yolun 7k. pikselinde, o ana denk gelen zamanda
  const yedide = tozlar.every((p, i) => yakin(p.t0, T0 + 7 * (i + 1) / HIZ));
  const yolda = (p) => ayakZemini(M, MT, p.x0, p.y0) === 'yol';
  const yerinde = tozlar.every((p, i) => p.x0 >= 20 + 7 * (i + 1) - 5 - 1.5 - 1e-9 && p.x0 <= 20 + 7 * (i + 1) - 5 + 1.5 + 1e-9
    && Math.abs(p.y0 - ortasi(0)) <= 1 + 1e-9);
  const iki = new Set(tozlar.map((p) => p.ayna)).size === 2;
  // dikey yuruyus butun satirlari gecer: toz yalniz ayak yoldayken
  const dk = surucu();
  dk.yuru(2, 40, 2, 40, 62);
  const dikeyYolda = dk.dogan.toz.size > 0 && [...dk.dogan.toz].every((p) => 2 + (p.t0 - T0) * HIZ < 16);
  // cizim: kare = min(2, floor(k*3)), y - k*3, sira y - 1, sirali listede
  const c = surucu();
  c.yuru(3, 20, ortasi(0), 90.5, ortasi(0));
  let cizim = true, cizilen = 0;
  for (let t = T0 + 70.5 / HIZ; t < T0 + 70.5 / HIZ + 0.7; t += 1 / 60) {
    c.adim(t, [{ id: 3, x: 90.5, y: ortasi(0) }]);
    for (const p of c.L.sirali) {
      const k = (t - p.t0) / 0.6;
      cizilen++;
      if (!(p.ad === 'toz' && p.kare === Math.min(2, Math.floor(k * 3)) && yakin(p.y, p.y0 - k * 3) && p.x === p.x0
        && p.sira === p.y0 - 1 && p.alfa === 1 && k < 1)) cizim = false;
    }
  }
  const bitti = c.sis.tozlar.dizi.length === 0 && c.L.sirali.length === 0;
  ok('8.1 yolda tam 7 px\'te bir toz, toz yol disinda yok', tozlar.length === 10 && tozlar.every(yolda) && yedide && yerinde && iki
    && dikeyYolda && cizim && cizilen > 20 && bitti && d.sis.tozlar.tavan === TAVAN.toz,
    `${tozlar.length} toz, 7 px ${yedide}, dikey ${dk.dogan.toz.size}, cizim ${cizim}/${cizilen}`);
}

/* --- 8.1b: BUYUK BOLGENIN YOLLARI ----------------------------------------------- */
{
  const B = haritaKur(['toprak_yol', 'tas_yol'], '../tilesets/bolge_zemin.tsj', oku('assets/tilesets/bolge_zemin.tsj')), BT = zeminTablosu(B);
  const toz = (satir) => { const d = surucu({ harita: B }); d.yuru(1, 20, ortasi(satir), 90.5, ortasi(satir)); return d.dogan.toz.size; };
  ok('8.1b toprak yol da yol gibi 7 px\'te bir toz cikarir, tas yol cikarmaz', ayakZemini(B, BT, 40, 8) === 'toprak_yol' && ayakZemini(B, BT, 40, 24) === 'tas_yol'
    && toz(0) === 10 && toz(1) === 0, `toprak ${toz(0)}, tas ${toz(1)}`);
}

/* --- 8.2: KUMDA IZ ------------------------------------------------------------ */
{
  const y = ortasi(1);
  const d = surucu();
  d.yuru(1, 20, y, 90.5, y);
  const izler = sirali(d.dogan.iz);
  const altida = izler.every((p, i) => yakin(p.t0, T0 + 6 * (i + 1) / HIZ) && yakin(p.x, 20 + 6 * (i + 1)));
  // saga yururken (ux 1): ilk iz y + 2, sonra y - 2, sirayla
  const sagSolSirayla = altida && izler.every((p, i) => yakin(p.y, y + (i % 2 === 0 ? 2 : -2)) && p.sira === p.y);
  const yatayKare1 = izler.every((p) => p.kare === 1 && p.ad === 'ayak_izi');
  // asagi yururken (uy 1): x - 2, x + 2 sirayla, kare 0; yalniz kum satirinda
  const dk = surucu();
  dk.yuru(2, 40, 2, 40, 62);
  const dz = sirali(dk.dogan.iz);
  const dikeyKare0 = dz.length === 2 && dz.every((p, i) => p.kare === 0 && yakin(p.x, 40 + (i % 2 === 0 ? -2 : 2))
    && ayakZemini(M, MT, 40, 2 + (p.t0 - T0) * HIZ) === 'kum');
  ok('8.2 kumda tam 6 px\'te bir iz, sag-sol sirayla, yatayda kare 1 dikeyde 0', izler.length === 11 && sagSolSirayla && yatayKare1 && dikeyKare0,
    `${izler.length} iz, dikey ${dz.length}`);
}

/* --- 8.3: IZIN OMRU VE TAVANI --------------------------------------------------- */
{
  const y = ortasi(1);
  const d = surucu();
  const tSon = d.yuru(1, 20, y, 90.5, y);
  const ilk = sirali(d.dogan.iz)[0];
  let sekizSonraYok = true, kontrol = 0;
  for (let t = tSon; t <= ilk.t0 + 9; t += 1 / 30) {
    d.adim(t, [{ id: 1, x: 90.5, y }]);
    kontrol += d.L.yer.length;
    const omurde = d.sis.izler.dizi.every((p) => t - p.t0 < 8);
    if (!omurde || d.L.yer.some((p) => t - p.t0 >= 8)) sekizSonraYok = false;
  }
  sekizSonraYok = sekizSonraYok && d.sis.izler.dizi.length === 0 && d.L.yer.length === 0 && kontrol > 1000;
  // alfa: ayri bir yuruyusun ilk izi, saat ileri giderek
  const e = surucu();
  e.yuru(1, 20, y, 90.5, y);
  const ilkE = sirali(e.dogan.iz)[0];
  const alfa = (yas) => {
    e.adim(ilkE.t0 + yas, [{ id: 1, x: 90.5, y }]);
    return e.L.yer.includes(ilkE) ? ilkE.alfa : NaN;
  };
  const a4 = alfa(4), a6 = alfa(6.5);
  // tavan: uc yuruyen 12 sn kumda gidip gelir (yuzlerce iz dener)
  const c = surucu();
  let enCokIz = 0;
  const ks = [0, 1, 2].map((i) => ({ id: i, x: 0, y: y - 4 + i * 4 }));
  for (let k = 0; k <= 12 * 60; k++) {
    const t = T0 + k / 60;
    for (const q of ks) { const s = (k / 60) * HIZ + q.id * 37; const m = s % 220; q.x = 6 + (m < 110 ? m : 220 - m); }
    c.adim(t, ks);
    enCokIz = Math.max(enCokIz, c.sis.izler.dizi.length);
  }
  ok('8.3 iz 8 sn\'de silinir, son 3 sn soluklasir, tavan 140', sekizSonraYok && yakin(a6, 0.5) && a4 === 1 && enCokIz <= 140
    && enCokIz === TAVAN.iz && TAVAN.iz === 140 && c.dogan.iz.size > 140,
    `alfa(6.5) ${a6}, en cok ${enCokIz}, dogan ${c.dogan.iz.size}`);
}

/* --- 8.4: SU, DERIN, CIM, ACIK, HARITA DISI ------------------------------------ */
{
  const say = (harita, y, x0 = 4, x1 = 124) => {
    const d = surucu({ harita });
    d.yuru(1, x0, y, x1, y);
    return { toz: d.dogan.toz.size, iz: d.dogan.iz.size };
  };
  const suYuruyusu = say(M, ortasi(2)), cimYuruyusu = say(M, ortasi(3));
  const derin = say(M2, ortasi(0)), acik = say(M2, ortasi(1)), disari = say(M, ortasi(0), -140, -20);
  const kontrol = say(M, ortasi(0));
  ok('8.4 su, derin ve cimde iz ve toz yok', suYuruyusu.toz === 0 && suYuruyusu.iz === 0 && cimYuruyusu.toz === 0
    && cimYuruyusu.iz === 0 && derin.toz + derin.iz + acik.toz + acik.iz + disari.toz + disari.iz === 0 && kontrol.toz > 0,
    `su ${JSON.stringify(suYuruyusu)}, cim ${JSON.stringify(cimYuruyusu)}, derin ${JSON.stringify(derin)}, acik ${JSON.stringify(acik)}`);

  // gorus kutusunun disinda dogum yok (kutu yolun sol yarisi; kenar 57 hicbir dogum noktasina denk gelmez)
  const d = surucu({ gorus: { x0: 0, y0: 0, x1: 57, y1: 64 } });
  d.yuru(1, 4, ortasi(0), 124, ortasi(0));
  d.yuru(2, 4, ortasi(1), 124, ortasi(1), { t0: T0 + 3 });
  const tz = [...d.dogan.toz], iz = [...d.dogan.iz];
  // toz 11, 18, ... 53 (7); iz 10, 16, ... 52 (8)
  ok('8.4b gorus kutusu disinda toz ve iz dogmaz', tz.length === 7 && iz.length === 8
    && tz.every((p) => 4 + (p.t0 - T0) * HIZ <= 57) && iz.every((p) => p.x <= 57),
    `${tz.length} toz, ${iz.length} iz`);
}

/* --- 8.5: EGILME ------------------------------------------------------------------ */
const nes = (id, x, y, props = {}, flipX = false) => ({ id, ad: 'x', x, y, w: 16, h: 16, kare: 3, flipX, props });
{
  const sagdaki = nes(1, 44, 40, { egilir: true });
  const soldaki = nes(2, 36, 40, { egilir: true });
  const aynaliSagdaki = nes(3, 44, 40, { egilir: true }, true);
  const egilmez = nes(4, 44, 40, {});                          // egilir degil
  const uzak = nes(5, 47, 40, { egilir: true });               // dx 7: cicek egilmez
  const uzunUzak = nes(6, 50, 40, { egilir: true, uzunOt: true });  // dx 10: uzun ot egilir
  const asagida = nes(7, 40, 70, { egilir: true });            // yuruyus y 60'ta biter
  const d = surucu({ nesneler: [sagdaki, soldaki, aynaliSagdaki, egilmez, uzak, uzunUzak, asagida] });
  // asagi yuruyus x = 40, y 20 -> 60: ornekler 3 px'te bir (23, 26, ... 59); son tetik y = 41
  d.yuru(1, 40, 20, 40, 60);
  const egikKare = (n, t) => d.sis.egikKare(n, t);
  const t = sagdaki.egilBitis - EGILME_SN;
  ok('8.5 egilir nesne yuruyenin tersine 0.45 sn egilir; aynali 3 karelide kare aynalanir', egikKare(sagdaki, t) === 2
    && egikKare(soldaki, t) === 1 && egikKare(sagdaki, t + 0.46) === -1 && egikKare(aynaliSagdaki, t) === 1
    && yakin(t, T0 + 21 / HIZ) && egikKare(egilmez, t) === -1 && egikKare(uzak, t) === -1 && egikKare(uzunUzak, t) === 2
    && egikKare(asagida, t) === -1 && egikKare(sagdaki, t + 0.44) === 2,
    `son tetik ${(t - T0) * HIZ} px`);

  // 1 kareli resimde 1/2 karesi yok: bos kare gostermesin
  const tek = { ...nes(8, 44, 40, { egilir: true }), kare: 1 };
  const iki = { ...nes(9, 44, 40, { egilir: true }), kare: 2 };
  const d2 = surucu({ nesneler: [tek, iki] });
  d2.yuru(1, 40, 20, 40, 60);
  const t2 = tek.egilBitis - EGILME_SN;
  ok('8.5a 3 kareden az resimde egilme kare dondurmez (-1)', tek.egilBitis > t2 && d2.sis.egikKare(tek, t2) === -1
    && d2.sis.egikKare(iki, t2) === -1, `kare 1 -> ${d2.sis.egikKare(tek, t2)}, kare 2 -> ${d2.sis.egikKare(iki, t2)}`);

  const izg = egilirIzgarasi([sagdaki, egilmez, asagida], 8);
  ok('8.5b egilir izgarasi ayak karesine gore, yalniz egilir nesneler', izg instanceof Map
    && izg.get(2 * 8 + 2)?.[0] === sagdaki && izg.get(4 * 8 + 2)?.[0] === asagida && [...izg.values()].flat().length === 2);
}

/* --- 8.6: UZUN OTTA KIRINTI ---------------------------------------------------------- */
{
  const ot = nes(1, 60, 60, { egilir: true, uzunOt: true });
  const y = ortasi(3);
  const d = surucu({ nesneler: [ot] });
  // dusus: x0 + vx*yas, min(zemin, y0 + vy*yas + 80*yas^2), alfa min(1, (omur - yas)*4), hava listesinde
  let formul = true, zeminde = 0, asmadi = true, gorulen = 0;
  const denetle = (t) => {
    for (const p of d.L.hava) {
      const yas = t - p.t0, py = p.y0 + p.vy * yas + 80 * yas * yas;
      gorulen++;
      if (!(yakin(p.x, p.x0 + p.vx * yas) && yakin(p.y, Math.min(p.zemin, py)) && yakin(p.alfa, Math.min(1, (p.omur - yas) * 4))
        && p.sira === p.y && yas < p.omur)) formul = false;
      if (p.y > p.zemin + 1e-9) asmadi = false;
      if (p.y === p.zemin) zeminde++;
    }
  };
  // x 20 -> 90.5: ot noktalari 26, 32, ... 86; ottakiler (51 < x < 69) 56, 62, 68
  const tSon = d.yuru(1, 20, y, 90.5, y, { fps: 120, her: denetle });
  for (let t = tSon; t < tSon + 1; t += 1 / 120) { d.adim(t, [{ id: 1, x: 90.5, y }]); denetle(t); }
  const kirintilar = sirali(d.dogan.ot);
  const noktalar = [56, 62, 68];
  const yerinde = kirintilar.length === 6 && kirintilar.every((p, i) => {
    const x = noktalar[i >> 1];
    return yakin(p.t0, T0 + (x - 20) / HIZ) && p.kare === i % 2 && p.ad === 'ot_parca'
      && p.x0 >= x - 5 - 1e-9 && p.x0 <= x + 5 + 1e-9 && p.y0 >= y - 8 - 1e-9 && p.y0 <= y - 3 + 1e-9
      && p.vx >= -20 && p.vx <= 20 && p.vy >= -38 && p.vy <= -20 && p.zemin >= y - 2 && p.zemin <= y + 2
      && p.omur >= 0.5 && p.omur <= 0.85;
  });
  const zemindeDurdu = asmadi && zeminde > 0;
  ok('8.6 uzun otta ~6 px\'te 2 kirinti, kirinti zemine duser', kirintilar.length >= 2 && kirintilar.every((p) => p.vy < 0) && zemindeDurdu
    && yerinde && formul && gorulen > 100 && d.sis.kirintilar.tavan === TAVAN.otParca
    && ottaMi(ot, 60, 52.5) && !ottaMi(ot, 60, 52) && ottaMi(ot, 60, 61) && !ottaMi(ot, 60, 61.5) && !ottaMi(ot, 69, 56) && ottaMi(ot, 51.5, 56)
    && !ottaMi(nes(2, 60, 60, { egilir: true }), 60, 56),
    `${kirintilar.length} kirinti, formul ${formul}, ${zeminde} zeminde`);
}

/* --- 8.7: ISINLANMA ---------------------------------------------------------------- */
{
  const d = surucu();
  const kum = { id: 'kum', x: 6, y: ortasi(1) }, yol = { id: 'yol', x: 6, y: ortasi(0) };
  const K = [kum, yol];
  let t = T0;
  // 6 -> 21: iz 12 ve 18'de, toz 13 ve 20'de
  for (; kum.x < 21; t += 1 / 60) { kum.x = Math.min(21, 6 + (t - T0) * HIZ); yol.x = kum.x; d.adim(t, K); }
  const izOnce = d.dogan.iz.size, tozOnce = d.dogan.toz.size;
  kum.x += 100; yol.x += 100;                     // kapi: 100 px, tek karede 16 ms
  d.adim(t + 0.016, K);
  const tekKare = { iz: d.dogan.iz.size, toz: d.dogan.toz.size };
  for (let k = 1; k <= 30; k++) d.adim(t + 0.016 + k / 60, K);   // yerinde durur
  const isinlanmaSonrasi = { iz: d.dogan.iz.size, toz: d.dogan.toz.size };
  ok('8.7 isinlanma (kumda 100 px, tek karede 16 ms) iz ve toz birakmaz', isinlanmaSonrasi.iz === izOnce && isinlanmaSonrasi.toz === tozOnce
    && tekKare.iz === izOnce && tekKare.toz === tozOnce && izOnce === 2 && tozOnce === 2,
    `once iz ${izOnce} toz ${tozOnce}, sonra iz ${isinlanmaSonrasi.iz} toz ${isinlanmaSonrasi.toz}`);
}

/* --- 8.8: KARE HIZINDAN BAGIMSIZLIK ------------------------------------------------ */
{
  const kos = (fps) => {
    const d = surucu();
    let t = d.yuru(1, 4, ortasi(1), 124, ortasi(1), { fps });
    t = d.yuru(1, 124, ortasi(1), 124, 2, { fps, t0: t });           // yukari: kumdan yola
    t = d.yuru(1, 124, 2, 30, 30, { fps, t0: t });                   // capraz
    return { iz: sirali(d.dogan.iz), toz: sirali(d.dogan.toz) };
  };
  const a = kos(60), b = kos(4);
  const izler60 = a.iz, izler4 = b.iz;
  const izlerYakin = (A, B, e) => A.every((p, i) => Math.abs(p.x - B[i].x) <= e && Math.abs(p.y - B[i].y) <= e
    && p.kare === B[i].kare && yakin(p.t0, B[i].t0));
  const tozAyni = a.toz.length === b.toz.length && a.toz.every((p, i) => yakin(p.x0, b.toz[i].x0) && yakin(p.y0, b.toz[i].y0)
    && p.ayna === b.toz[i].ayna && yakin(p.t0, b.toz[i].t0));
  ok('8.8 60 ve 4 kare/sn duz yuruyus ayni izleri birakir (0.5 px)', izler60.length === izler4.length && izlerYakin(izler60, izler4, 0.5)
    && izler60.length > 20 && new Set(izler60.map((p) => p.kare)).size === 2 && tozAyni && a.toz.length > 3,
    `${izler60.length}/${izler4.length} iz, ${a.toz.length}/${b.toz.length} toz`);
}

/* --- 8.9: KALABALIK ---------------------------------------------------------------- */
{
  // cim satirinda her 16 px'te bir uzun ot: o satirda yuruyen hep ottadir
  const otlar = Array.from({ length: 8 }, (_, i) => nes(100 + i, 8 + i * 16, 60, { egilir: true, uzunOt: true }));
  const d = surucu({ nesneler: otlar });
  const SATIR = [0, 1, 3];
  const yuruyenler = Array.from({ length: 50 }, (_, i) => ({
    o: { id: `y${i}`, x: 0, y: ortasi(SATIR[i % 3]) }, giris: T0 + i * 0.1, cikis: T0 + 6 + i * 0.1,
  }));
  const kaynakDizi = [];
  let enCok = { toz: 0, iz: 0, ot: 0 }, enCokTakip = 0, enCokBirik = 0;
  for (let k = 0; k <= 14 * 60; k++) {
    const t = T0 + k / 60;
    kaynakDizi.length = 0;
    for (let i = 0; i < yuruyenler.length; i++) {
      const w = yuruyenler[i];
      if (t < w.giris || t >= w.cikis) continue;
      const m = ((t - w.giris) * HIZ + i * 13) % 236;
      w.o.x = 4 + (m < 118 ? m : 236 - m);
      kaynakDizi.push(w.o);
    }
    d.adim(t, kaynakDizi);
    enCok = { toz: Math.max(enCok.toz, d.sis.tozlar.dizi.length), iz: Math.max(enCok.iz, d.sis.izler.dizi.length), ot: Math.max(enCok.ot, d.sis.kirintilar.dizi.length) };
    enCokTakip = Math.max(enCokTakip, d.takip.liste.length);
    enCokBirik = Math.max(enCokBirik, d.sis.biriktiriciler.size);
  }
  const tavanlarTuttu = enCok.toz === TAVAN.toz && enCok.iz === TAVAN.iz && enCok.ot === TAVAN.otParca;
  const takip = d.takip;
  const biriktiriciBos = d.sis.biriktiriciler.size === 0 && enCokBirik === 50;
  ok('8.9 kalabalik: 50 yuruyen gelir gider, tavanlar tutar, takip unutur', tavanlarTuttu && takip.liste.length === 0 && biriktiriciBos
    && enCokTakip === 50,
    `en cok toz ${enCok.toz}, iz ${enCok.iz}, kirinti ${enCok.ot}; takip ${enCokTakip}, biriktirici ${enCokBirik} -> ${d.sis.biriktiriciler.size}`);

  // ayni kimlik geri gelirse temiz baslar: ilk toz yine tam 7 px'te
  const g = surucu();
  g.yuru('a', 20, ortasi(0), 23, ortasi(0));              // 3 px: toz yok, biriktirici 3
  g.adim(T0 + 1, []);                                      // ayrildi
  const ayrildi = g.sis.biriktiriciler.size === 0;
  g.yuru('a', 20, ortasi(0), 30, ortasi(0), { t0: T0 + 2 });
  const tz = sirali(g.dogan.toz);
  ok('8.9b ayrilip donen yuruyenin biriktiricisi sifirdan', ayrildi && tz.length === 1 && yakin(tz[0].t0, T0 + 2 + 7 / HIZ),
    `${tz.length} toz`);
}

/* --- 8.10 - 8.12: GERCEK MEADOWBROOK VE RENDERER ---------------------------------- */
const mb = (() => {
  const yol = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
  const json = JSON.parse(fs.readFileSync(yol, 'utf8'));
  return new TiledMap(json, 'assets/maps/meadowbrook.tmj', { tilesetDefs: readTilesetDefs(json, yol) });
})();
const nesneler = nesneleriCoz(mb);
{
  const uzunlar = nesneler.filter((n) => n.props?.uzunOt === true);
  const ot = uzunlar.find((n) => n.dosya === 'dunya/uzun_ot.png');
  /** Uzun otun icindeki ayak noktalari: |x - ot.x| < 9, ot.y - 8 < y < ot.y (0.5 px adimla). */
  const noktalar = (n) => {
    const out = [];
    for (let x = n.x - 8.5; x <= n.x + 8.5; x += 0.5) for (let y = n.y - 7.5; y < n.y; y += 0.5) out.push([x, y]);
    return out;
  };
  const ottaNoktalar = noktalar(ot);
  ok('8.10 uzun otun icindeki yuruyen otun arkasinda cizilir', ottaNoktalar.every(([x, y]) => siraAnahtari(ot) > y)
    && ottaNoktalar.every(([x, y]) => ottaMi(ot, x, y)) && uzunlar.length > 20
    && uzunlar.every((n) => noktalar(n).every(([x, y]) => siraAnahtari(n) > y)),
    `${uzunlar.length} uzun ot, ${ottaNoktalar.length} nokta`);
}

const Rd = 'client/js/render/renderer.js';
const R = kaynak(Rd);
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
ok('8.11 renderer: nesne kareleri egikKare\'ye bakar, yuruyenler oyuncu + NPC', (kaynak(Rd).match(/egikKare\(/g) || []).length >= 2
  && govde(R, '_yuruyenleriTopla').includes('ENTITY.NPC') && govde(R, '_yuruyenleriTopla').includes('ENTITY.PLAYER')
  && (govde(R, 'render').match(/egikKare\(/g) || []).length === 1 && (govde(R, '_collectVisible').match(/egikKare\(/g) || []).length === 1);

{
  const dunya = new CanliDunya({ map: mb, nesneler, tohum: 1234 });
  const ad = (s) => s.constructor.name;
  const eski = 'Baliklar,Akintilar,Dalgaciklar,Isiltilar,Ordekler,Kurbagalar,Serceler,Kelebekler,Yusufcuklar,Yapraklar,Tohumlar,Bulutlar,Dumanlar,AtesBocekleri';
  // gercek haritada bir cicek: yaninda (dx 3) asagi yuru
  const tb = zeminTablosu(mb);
  const cicek = nesneler.find((n) => n.props?.egilir === true && !n.props?.uzunOt && ayakZemini(mb, tb, n.x - 3, n.y) !== null);
  const kam = { x: cicek.x - 120, y: cicek.y - 80, w: 240, h: 160 };
  const k = [{ id: 'ben', x: cicek.x - 3, y: cicek.y - 20 }];
  let t = T0;
  for (let i = 0; i <= 40; i++) { t = T0 + i / 60; k[0].y = cicek.y - 20 + i * (HIZ / 60); dunya.adim(t, kam, DISARI, k, []); }
  const son = dunya.sistemler[14];                         // ardindan yalniz bocekler gelir (canli-bocek 5.15)
  // cicek yuruyenin saginda: saga (2) yatar; aynali 3 kareli resimde kare aynalanir (1)
  const beklenen = cicek.flipX && cicek.kare >= 3 ? 1 : 2;
  ok('8.12 canli dunya: yuruyus efektleri eski sistemlerin ardinda (eski akislar aynen), egikKare devreder', son instanceof YuruyusEfektleri
    && dunya.sistemler.slice(0, 14).map(ad).join(',') === eski && dunya.egikKare(cicek, t) === beklenen && dunya.egikKare(cicek, t + 1) === -1
    && dunya.egikKare(nesneler.find((n) => n !== cicek && !n.props?.egilir), t) === -1,
    `cicek ${cicek.dosya} (${cicek.x}, ${cicek.y}), kare ${dunya.egikKare(cicek, t)}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
