/**
 * tools/gen-bolge.js
 * ---------------------------------------------------------------------------
 * ILK BUYUK BOLGE: assets/maps/meadowbrook_ovasi.tmj (768 x 672 karo).
 * Sayilar tools/bolge/tarif.js'te, arazi kurallari arazi.js ve sinir.js'te; bu dosya
 * kasaba parcasini ve 36 yerin haritasini okur, Tiled JSON'unu kurar ve yazar:
 *
 *   zemin     : kose harflerinden Wang karolari (bolge/katman.js); kasabanin zemini assets/maps/
 *               meadowbrook.tmj'den birebir gelir (o dosya YALNIZ OKUNUR); yerlerin acilan
 *               topragi ve kumu assets/maps/yer/*.tmj'den (bolge/yer.js; onlar da yalniz okunur)
 *   yukselti  : kat duvarlari; gecit ve selalede karo yok, nesnesi var
 *   sinir     : kuzeyde ucurum, yanlarda orman ya da kaya; uc cikis bariyerle kapali
 *   nesneler  : parcanin nesneleri, gecitler, selaleler, kopruler, cikislar; kasabanin
 *               geri kalani (bolge/kasaba.js), yerlerin nesneleri ve bitki ortusu (bolge/bitki.js)
 *   canli     : balik, ordek yolu, kus alani (bolge/canli.js)
 *   spawns, zones, stalls, buildings : kasabanin insanlari, kapilari, tezgahlari ve kiralik
 *               binalari (bolge/kasabaSpawn.js); spawns'ta onlardan sonra yerlerinkiler (bolge/yer.js),
 *               en sonda bolgeye serpilen canlilar ve kaynaklar (bolge/yasam.js); zones'un sonunda yerlerdeki
 *               ic mekanlarin kapi ve varis noktalari (tarif.js IC_KAPILAR)
 *   plots     : 22 satilik parsel (tarif.js)
 *   collision_oto : carpismaOto (tools/dunya/harita.js)
 *
 *   npm run gen:bolge                          dosya yoksa yazar
 *   npm run gen:bolge:force                    ustune yazar - Tiled'da elle degismisse DURUR
 *   npm run gen:bolge -- --onizleme            onizleme/bolge/uretilen.png (1 karo = 2 px)
 *   npm run gen:bolge -- --pencere x,y,w,h     o pencere oyundaki karolarla (onizleme/bolge/pencere-*.png)
 *   --hedef <yol>                              baska dosyaya yazar (testler icin)
 *   --parca <yol>                              kasabayi baska dosyadan okur (testler icin)
 *   --yerler <klasor>                          yer haritalarini baska klasorden okur (testler icin)
 *
 * KORUMA: harita ozelligi `ozet`, iceriginin sha256'si. Dosya elle degisince ozet tutmaz.
 * Eksik ya da bozuk yer haritasi, tasinamayan kasaba parcasi, bir engelin ustune gelen kasaba
 * nesnesi, eksik ya da iki kez yazilmis parsel adi, cizimi bulunamayan ic mekan kapisi, yer
 * bulunamayan canli ya da kaynak: sorun soylenir, hicbir sey yazilmaz.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { nesneleriCoz, siraAnahtari } from '../shared/nesne.js';
import { tileColor } from '../shared/tiles.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { spawnAyak } from '../server/game/spawns.js';
import { decodePNG, encodePNG } from './png.js';
import { hash } from './dunya/firca.js';
import { carpismaOto } from './dunya/harita.js';
import { ozetHesapla } from './dunya/koruma.js';
import { IC_KAPILAR, TARIF } from './bolge/tarif.js';
import { araziKur, yapiNesneleri } from './bolge/arazi.js';
import { setleriOku, zeminVerileri } from './bolge/katman.js';
import { parcaCoz } from './bolge/parca.js';
import { yerDosyasi, yerleriOku } from './bolge/yer.js';
import { kasabaNesneleri } from './bolge/kasaba.js';
import { kasabaTasi, cakisanlar, SPAWN_SETI } from './bolge/kasabaSpawn.js';
import { bitkiNesneleri } from './bolge/bitki.js';
import { canliKatmani } from './bolge/canli.js';
import { yasamKur } from './bolge/yasam.js';

export { yapiNesneleri, ozetHesapla };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const REL = 'assets/maps/meadowbrook_ovasi.tmj';
const PARCA_REL = 'assets/maps/meadowbrook.tmj', YER_REL = 'assets/maps/yer';
const K = 16;

/** Buyuyen setler (nesne, spawn) sonda: yeni nesne eklenince zemin gid'leri kaymaz. */
export const SETLER = ['meadow_zemin', 'bolge_zemin', 'yukselti_zemin', 'sinir_zemin', 'meadow_engel', 'meadow_nesne', 'bolge_nesne', 'yer_nesne', SPAWN_SETI];

/* ------------------------------------------------------------------ girdiler */
const oku = (dosya) => JSON.parse(fs.readFileSync(dosya, 'utf8'));
const haritaAc = (tmj, rel) => new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, abs(rel)) });

/** Karo setleri, dosya baska yerde olsa da PARCA_REL'in klasorune gore bulunur. */
function parcaOku(dosya = abs(PARCA_REL)) {
  const tmj = oku(dosya), map = haritaAc(tmj, PARCA_REL);
  return { ...parcaCoz(tmj, map), baslangic: map.findZone('player_start'), tmj };
}
const parcaliTarif = (parca) => ({ ...TARIF, parca: { ...TARIF.parca, kose: parca.kose, canli: parca.canli } });

/**
 * Yerleriyle birlikte arazi. Yerler yalin araziye gore denetlenir, topraklari kilit hesaplanmadan
 * koselere islenir: agac ve kaya acilan topragin dibine dusmez.
 * @returns {{ arazi: object, yerNesne: object[], yerSpawn: object[] }} arazi: araziKur ciktisi; yerNesne, yerSpawn: yer.js
 *   yerleriOku nesneleri ve spawn'lari
 */
function yerliArazi(tarif, yerKlasoru = abs(YER_REL)) {
  let yerNesne, yerSpawn;
  const arazi = araziKur(tarif, (yalin) => {
    const { toprak, nesneler, spawnlar } = yerleriOku(yerKlasoru, yalin);
    for (const { x, y, harf } of toprak) yalin.kose[y][x] = harf;
    yerNesne = nesneler; yerSpawn = spawnlar;
  });
  return { arazi, yerNesne, yerSpawn };
}

/**
 * Bolgenin arazisi (araziKur ciktisi), yerlerin topragiyla. yersiz: o toprak islenmeden; yer
 * haritalarinin altligi ve denetimi bunu ister.
 */
export const araziHazirla = ({ yersiz = false } = {}) => { const tarif = parcaliTarif(parcaOku()); return yersiz ? araziKur(tarif) : yerliArazi(tarif).arazi; };

/** Yerlerin nesneleri, buyuk haritadaki yerleriyle: [{ no, ad, x, y, flipX, properties? }], x ve y ayak noktasi, KARO. */
export const yerNesneleri = (klasor) => yerliArazi(parcaliTarif(parcaOku()), klasor).yerNesne;

/** Yerlerin spawn'lari, ayni bicimde: [{ no, kind, x, y, flipX, properties? }]. */
export const yerSpawnlari = (klasor) => yerliArazi(parcaliTarif(parcaOku()), klasor).yerSpawn;

/* ------------------------------------------------------------------ nesneler */
/** meadow_nesne setindeki agaclarin hepsi (tam ad: `camasir` ipi de "cam" ile baslar). */
const AGACLAR = ['agac_mese', 'agac_mese2', 'agac_pembe', 'cam', 'hus', 'hus2', 'sogut'];

/**
 * Parcanin buyuk haritaya gelen nesneleri. Gelmeyenler: kapali yollarin bariyer ve
 * kutukleri (yollar artik acik) ve eski harita kenarini tutan agac siralarinin cogu.
 */
function parcaNesneleri(parca) {
  const { x: px, y: py, w, h } = TARIF.parca;
  return parca.nesneler.filter((n) => {
    if (n.ad === 'bariyer' || n.ad === 'devrik') return false;
    const kenarda = n.x < 8 || n.x > w - 11 || n.y < 6 || n.y > h - 7;
    return !(kenarda && AGACLAR.includes(n.ad) && hash(Math.round(n.x * K), Math.round(n.y * K), 91) > 0.2);
  }).map((n) => ({ ...n, x: n.x + px, y: n.y + py }));
}

/**
 * Bitkilerin kilidi: arazinin kilidi (1) ve konmus nesnelerin resimleri (2: agac tepesi de ortmez).
 * olcu(ad) -> { w, h } px. Evin, bahcenin ve durak arabasinin onunde gelinecek uc satir da kapanir.
 */
function nesneKilidi({ W, H, kilit }, nesneler, olcu) {
  const cikis = kilit.slice();
  for (const { ad, x, y } of nesneler) {
    const { w, h } = olcu(ad), on = ['kulube', 'sebze_bahcesi', 'station_coach'].includes(ad) ? 3 : 0;
    for (let b = Math.max(0, Math.floor(y - h / K)); b < Math.min(H, Math.ceil(y) + on); b++) for (let a = Math.max(0, Math.floor(x - w / 2 / K)); a < Math.min(W, Math.ceil(x + w / 2 / K)); a++) cikis[b * W + a] = 2;
  }
  return cikis;
}

/**
 * Bolgenin arazisi ve konmus her sey: kurulu (kasaba, yapilar, yerNesne) ve bitki ortusu, sirayla. Bitkilerde kesilecek
 * agaclar daha secilmemistir (yasam.js). olcu(ad) -> { w, h } px.
 */
function kur(parca, tarif, olcu, yerKlasoru) {
  const { arazi, yerNesne, yerSpawn } = yerliArazi(tarif, yerKlasoru);
  const kurulu = [...parcaNesneleri(parca), ...yapiNesneleri(), ...kasabaNesneleri(arazi, tarif, olcu), ...yerNesne];
  const kilit = nesneKilidi(arazi, [...kurulu, ...yerSpawn.map((s) => ({ ...s, ad: s.kind }))], olcu);
  return { arazi, yerNesne, yerSpawn, kurulu, kilit, bitkiler: bitkiNesneleri(arazi, tarif, kilit) };
}

/** Bitki ortusu, agaclarin bir kismi kesilen agaca donmeden once: [{ ad, x, y, flipX? }], ayak noktasi, KARO. */
export const bitkiOrtusu = () => { const parca = parcaOku(), { karolar } = setleriOku(SETLER); return kur(parca, parcaliTarif(parca), (ad) => karolar.get(ad)).bitkiler; };

/* ------------------------------------------------------------------ parseller */
/** Satilan parseller, karo: her alanin ust yarisi, sonra ayni sirada alt yarilari (tarif.js parselYarisi). */
const PARSELLER = [0, TARIF.parselYarisi.h + TARIF.parselYarisi.ara].flatMap((dy) => TARIF.parseller.map(([x, y]) => [x, y + dy]));
/** Tarifin parsel adlari. Adsiz parseli sunucu sessizce atlar, ayni ad iki kez varsa hic acilmaz: ikisinde de burada hata atar. */
function parselAdlari() {
  const { parselAdlari: adlar } = TARIF, dolu = adlar.map((ad) => ad?.trim()).filter(Boolean), ikiz = [...new Set(dolu.filter((ad, i) => dolu.indexOf(ad) !== i))];
  const sayi = `tools/bolge/tarif.js: ${PARSELLER.length} parsel, ${dolu.length} ad var`;
  if (adlar.length !== PARSELLER.length || dolu.length !== adlar.length) throw new Error(`${sayi}; "parseller" listesindeki her parselin "parselAdlari" listesinde, aynı sırada bir adı olmalı`);
  if (ikiz.length) throw new Error(`${sayi} ama ${ikiz.map((ad) => `"${ad}"`).join(', ')} birden çok kez yazılmış; her parselin adı ayrı olmalı`);
  return adlar;
}

/* ------------------------------------------------------------------ ic mekan kapilari */
/**
 * IC_KAPILAR'in yerleri, KARO: [{ sahne, etiket, x, y }]. Nokta, cizimin ayagi. Cizim o yerin dosyasinda yoksa ya da
 * birden coksa kapinin yeri belli degildir: hata atar.
 */
function icKapilari(yerNesne) {
  const sorunlar = [];
  const kapilar = IC_KAPILAR.map(({ yer, cizim, sahne, etiket }) => {
    const bulunan = yerNesne.filter((n) => n.no === yer && n.ad === cizim);
    if (bulunan.length !== 1) sorunlar.push(`yer/${yerDosyasi(yer)}: "${cizim}" çizimi ${bulunan.length ? `${bulunan.length} tane, tek olmalı` : 'yok'}; "${sahne}" sahnesinin kapısı onun ayağına konur`);
    return { sahne, etiket, x: bulunan[0]?.x, y: bulunan[0]?.y };
  });
  if (sorunlar.length) throw new Error(`iç mekân kapıları konamıyor (tools/bolge/tarif.js IC_KAPILAR); çizimi yer dosyasında düzeltin ya da listeyi değiştirin:\n  ${sorunlar.join('\n  ')}`);
  return kapilar;
}
/** Disari cikan, kapinin bu kadar guneyinde durur, karo. */
const KAPI_ONU = 1.5;

/* ------------------------------------------------------------------ harita */
const ozellik = (name, value) => ({ name, type: typeof value === 'boolean' ? 'bool' : 'string', value });

/** Buyuk bolgenin Tiled JSON'u. Ayni girdi ayni baytlari verir; tasinamayan parca ya da yer haritasinda, cakisan kasaba nesnesinde, yeri bulunamayan canlida hata atar. */
export function bolgeKur(parcaDosyasi, yerKlasoru) {
  const adlar = parselAdlari();
  const parca = parcaOku(parcaDosyasi), tarif = parcaliTarif(parca), { tilesets, ilkGid, karolar } = setleriOku(SETLER), olcu = (ad) => karolar.get(ad);
  const { arazi, yerNesne, yerSpawn, kurulu, kilit, bitkiler } = kur(parca, tarif, olcu, yerKlasoru), { W, H } = arazi, { parca: P } = TARIF;
  const icKapilar = icKapilari(yerNesne);
  const zemin = zeminVerileri(arazi, ilkGid, P);

  /* --- nesneler --- */
  let sonId = 0;
  const yeniId = () => ++sonId, AYNA = 0x80000000;
  const nesne = ({ id = yeniId(), ad, x, y, flipX, properties }) => {
    const k = karolar.get(ad);
    if (!k) throw new Error(`nesne setlerinde '${ad}' karosu yok`);
    return { id, gid: flipX ? k.gid + AYNA : k.gid, x: x * K - k.w / 2, y: y * K + k.pay, width: k.w, height: k.h, rotation: 0, visible: true, name: '', type: '', ...(properties && { properties }) };
  };
  // Bitkinin numarasi agac secilmeden verilir: kesilen agaca donenin numarasi bos kalir, otekilerin ruzgar fazi kaymaz
  const kuruluNesneler = kurulu.map(nesne), numarali = bitkiler.map((b) => ({ ...b, id: yeniId() }));
  const xs = TARIF.kasaba.sinir.map((p) => p[0]), ys = TARIF.kasaba.sinir.map((p) => p[1]);
  const [gx, gy] = [Math.min(...xs), Math.min(...ys)];
  const zon = (name, kind, ek, ozellikler = {}) => ({ id: yeniId(), name, type: 'zone', point: false, width: 0, height: 0, rotation: 0, visible: true, ...ek, properties: Object.entries({ kind, ...ozellikler }).map(([ad, v]) => ozellik(ad, v)) });
  const zonlar = [
    zon('player_start', 'player_start', { point: true, x: parca.baslangic.x + P.x * K, y: parca.baslangic.y + P.y * K }),
    zon('kasaba', 'safe', { x: gx * K, y: gy * K, width: (Math.max(...xs) - gx) * K, height: (Math.max(...ys) - gy) * K }),
  ];

  const canlilar = canliKatmani(arazi, tarif).map((o) => ({ id: yeniId(), ...o }));

  /* --- kasabanin calisan parcalari, parseller ve yerlerin spawn'lari (numaralari sonda: bitkilerin ruzgar fazi numarasindan gelir) --- */
  const kasaba = kasabaTasi(parca.tmj, P, ilkGid[SPAWN_SETI]), kimlikli = (liste) => liste.map((o) => ({ ...o, id: yeniId() }));
  const [spawnlar, kapilar, tezgahlar, binalar] = [kasaba.spawnlar, kasaba.zonlar, kasaba.tezgahlar, kasaba.binalar].map(kimlikli);
  const parseller = PARSELLER.map(([x, y], i) => ({ id: yeniId(), name: adlar[i], type: 'plot', point: false, x: x * K, y: y * K, width: TARIF.parselBoy * K, height: TARIF.parselYarisi.h * K, rotation: 0, visible: true, properties: [ozellik('kind', 'plot')] }));
  const yerdekiler = yerSpawn.map((s) => nesne({ ...s, ad: s.kind }));

  /* --- katmanlar --- */
  let katmanNo = 0;
  const karo = (name, data, ek = {}) => ({ id: ++katmanNo, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...ek });
  const grup = (name, objects) => ({ id: ++katmanNo, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects });
  const carpisma = () => ({ visible: false, properties: [ozellik('collision', true)] });
  const bos = () => new Array(W * H).fill(0);
  const tmj = {
    compressionlevel: -1, height: H, width: W, infinite: false, orientation: 'orthogonal',
    renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
    tilewidth: K, tileheight: K, nextlayerid: 0, nextobjectid: 0, backgroundcolor: '#1a2b1e',
    properties: [ozellik('ambient', 'meadow'), ozellik('displayName', 'Meadowbrook'), ozellik('ozet', ''), ozellik('sceneId', 'meadowbrook_ovasi'), ozellik('uretec', 'bolge-v1')],
    tilesets,
    layers: [
      karo('cim', zemin.cim), karo('acik_cim', zemin.acik_cim), karo('doga', zemin.doga), karo('yol', zemin.yol), karo('tas_yol', zemin.tas_yol),
      karo('kum', zemin.kum), karo('su', zemin.su), karo('derin', zemin.derin),
      karo('yukselti', zemin.yukselti), karo('sinir', zemin.sinir),
      grup('nesneler', [...kuruluNesneler, ...numarali.map(nesne)]), grup('spawns', [...spawnlar, ...yerdekiler]), grup('canli', canlilar), grup('zones', [...zonlar, ...kapilar]),
      grup('stalls', tezgahlar), grup('buildings', binalar), grup('plots', parseller), grup('lights', []),
      karo('collision_elle', bos(), carpisma()), karo('collision_oto', bos(), carpisma()),
    ],
  };
  tmj.nextlayerid = katmanNo + 1;
  const carpismaYaz = () => { const map = haritaAc(tmj, REL); tmj.layers.at(-1).data = carpismaOto(tmj, map); return map; };

  /* --- serpilen canlilar ve kaynaklar: oyunun okuyacagi carpismaya bakarak; sonra kesilen agaclarin kareleri acilir --- */
  const sabitSpawnlar = carpismaYaz().spawns.map((o) => { const a = spawnAyak(o); return { kind: o.kind, x: a.x / K, y: a.y / K }; });
  const yasam = yasamKur({ arazi, tarif, nesneler: kurulu, bitkiler: numarali, sabitSpawnlar, kati: tmj.layers.at(-1).data, kilit, baslangic: { x: zonlar[0].x / K, y: zonlar[0].y / K }, olcu });
  const katman = (ad) => tmj.layers.find((l) => l.name === ad);
  katman('nesneler').objects = [...kuruluNesneler, ...yasam.bitkiler.map(nesne)];
  katman('spawns').objects.push(...yasam.spawnlar.map((s) => nesne({ ...s, ad: s.kind })));
  // Ic mekan kapilarinin numaralari hepsinden sonra: eklenen kapi hicbir nesnenin numarasini kaydirmaz
  for (const { sahne, etiket, x, y } of icKapilar) {
    katman('zones').objects.push(
      zon(`kapi_${sahne}`, 'door', { point: true, x: x * K, y: y * K }, { to: sahne, toEntry: 'from_outside', mode: 'use', label: etiket }),
      zon(`giris_${sahne}`, 'entry', { point: true, x: x * K, y: (y + KAPI_ONU) * K }, { facing: 'down' }),
    );
  }
  tmj.nextobjectid = sonId + 1;
  carpismaYaz();
  const sorunlar = [...kasaba.sorunlar, ...cakisanlar(parca.tmj, haritaAc(tmj, REL), P)];
  if (sorunlar.length) throw new Error(`${PARCA_REL} büyük bölgeye taşınamıyor:\n  ${sorunlar.slice(0, 40).join('\n  ')}`);
  tmj.properties.find((p) => p.name === 'ozet').value = ozetHesapla(tmj);
  return tmj;
}

/* ------------------------------------------------------------------ onizleme */
/** Karo renkleriyle butun bolge, 1 karo = 2 px (kati nesneler cizilmez). */
function genelOnizleme(tmj, map) {
  const { width: W, height: H } = tmj, px = Buffer.alloc(W * 2 * H * 2 * 4, 255);
  const katlar = tmj.layers.filter((l) => l.data && l.visible).reverse();
  for (let i = 0; i < W * H; i++) {
    const l = katlar.find((k) => k.data[i]), renk = tileColor(map.tileName(l.data[i]));
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = ((Math.floor(i / W) * 2 + b) * W * 2 + (i % W) * 2 + a) * 4; for (let k = 0; k < 3; k++) px[o + k] = renk[k]; }
  }
  return encodePNG(W * 2, H * 2, px);
}

/** Pencere, oyundaki karolar, nesneler ve spawn'larla (isik, golge ve ruzgar yok; spawn Tiled'daki resmiyle). */
export function pencereOnizleme(tmj, map, [x0, y0, w, h]) {
  const gen = w * K, yuk = h * K, px = Buffer.alloc(gen * yuk * 4, 255), resimler = new Map();
  const resim = (dosya) => { if (!resimler.has(dosya)) resimler.set(dosya, decodePNG(fs.readFileSync(dosya))); return resimler.get(dosya); };
  const bas = (r, sx, sy, sw, sh, dx, dy, ayna) => {
    for (let y = Math.max(0, -dy); y < Math.min(sh, yuk - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(sw, gen - dx); x++) {
      const s = ((sy + y) * r.width + sx + (ayna ? sw - 1 - x : x)) * 4, d = ((dy + y) * gen + dx + x) * 4, a = r.rgba[s + 3] / 255;
      if (a) for (let k = 0; k < 3; k++) px[d + k] = Math.round(px[d + k] * (1 - a) + r.rgba[s + k] * a);
    }
  };
  const setler = tmj.tilesets.map((t) => ({ ...t, def: oku(abs(`assets/tilesets/${path.basename(t.source)}`)) }));
  for (const l of tmj.layers) {
    if (!l.data || !l.visible) continue;
    for (let y = Math.max(0, y0); y < Math.min(tmj.height, y0 + h + 2); y++) for (let x = Math.max(0, x0); x < Math.min(tmj.width, x0 + w); x++) {
      const gid = l.data[y * tmj.width + x];
      if (!gid) continue;
      const { firstgid, def } = setler.findLast((s) => s.firstgid <= gid), id = gid - firstgid;
      bas(resim(abs(`assets/tilesets/${def.image}`)), (id % def.columns) * K, Math.floor(id / def.columns) * def.tileheight, K, def.tileheight, (x - x0) * K, (y - y0 + 1) * K - def.tileheight);
    }
  }
  const spawnlar = map.spawns.filter((o) => o.tile?.image).map((o) => ({ dosya: o.tile.image.replace(/^\/?assets\/sprites\//, ''), rx: o.tile.rect.x, w: o.tile.rect.w, h: o.tile.rect.h, x: o.x + o.width / 2, y: o.y, flipX: o.flipX }));
  const nesneler = [...nesneleriCoz(map), ...spawnlar].filter((n) => Math.abs(n.x / K - x0 - w / 2) < w / 2 + 8 && n.y / K > y0 - 1 && n.y / K < y0 + h + 10);
  for (const n of [...nesneler.filter((q) => q.yer), ...nesneler.filter((q) => !q.yer).sort((a, b) => siraAnahtari(a) - siraAnahtari(b))]) {
    bas(resim(abs(`assets/sprites/${n.dosya}`)), n.rx, 0, n.w, n.h, Math.round(n.x - n.w / 2) - x0 * K, Math.round(n.y - n.h) - y0 * K, n.flipX);
  }
  return encodePNG(gen, yuk, px);
}

/* ------------------------------------------------------------------ komut satiri */
function calistir(arg) {
  const deger = (ad) => { const i = arg.indexOf(ad); return i >= 0 ? arg[i + 1] : undefined; };
  const force = arg.includes('--force'), parca = deger('--parca'), yerler = deger('--yerler'), hedef = deger('--hedef') ? path.resolve(deger('--hedef')) : abs(REL), gosterilen = deger('--hedef') ? hedef : REL;

  if (arg.includes('--onizleme') || arg.includes('--pencere')) {
    const tmj = bolgeKur(parca, yerler), map = haritaAc(tmj, REL);
    fs.mkdirSync(abs('onizleme/bolge'), { recursive: true });
    const yaz = (ad, png) => { fs.writeFileSync(abs(`onizleme/bolge/${ad}`), png); console.log(`  + onizleme/bolge/${ad}`); };
    if (arg.includes('--onizleme')) yaz('uretilen.png', genelOnizleme(tmj, map));
    arg.forEach((a, i) => {
      if (a !== '--pencere') return;
      const p = String(arg[i + 1]).split(',').map(Number);
      if (p.length !== 4 || p.some((v) => !Number.isInteger(v))) throw new Error('--pencere x,y,w,h (karo) ister');
      yaz(`pencere-${p.join('-')}.png`, pencereOnizleme(tmj, map, p));
    });
    return 0;
  }
  if (fs.existsSync(hedef)) {
    if (!force) { console.log(`  - atlandı (zaten var): ${gosterilen}`); return 0; }
    let eski = null;
    try { eski = oku(hedef); } catch { /* okunamayan dosya elle degismis sayilir */ }
    const kayitli = eski?.properties?.find?.((p) => p.name === 'ozet')?.value;
    if (!kayitli || kayitli !== ozetHesapla(eski)) {
      console.log(`  ! ${gosterilen}: harita Tiled'da elle değiştirilmiş, üstüne yazılmadı. `
        + 'Değişikliğin kalsın istiyorsan üreteci çalıştırma; yeniden üretmek için önce dosyayı başka yere taşı.');
      return 1;
    }
  }
  const tmj = bolgeKur(parca, yerler), metin = `${JSON.stringify(tmj)}\n`;
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  fs.writeFileSync(hedef, metin, 'utf8');
  console.log(`  + yazıldı: ${gosterilen} (${tmj.width} x ${tmj.height} karo, ${(Buffer.byteLength(metin) / 1e6).toFixed(1)} MB)`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = calistir(process.argv.slice(2)); } catch (e) {
    // Girdinin sorunlarini duz Error soyler: araci kullanana yalniz iletisi gerek. Kod hatasi (TypeError...) oldugu gibi duser
    if (e.constructor !== Error) throw e;
    console.log(`  ! ${e.message}`);
    process.exitCode = 1;
  }
}
