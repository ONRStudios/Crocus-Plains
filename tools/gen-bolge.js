/**
 * tools/gen-bolge.js
 * ---------------------------------------------------------------------------
 * ILK BUYUK BOLGE: assets/maps/meadowbrook_ovasi.tmj (768 x 672 karo).
 * Sayilar tools/bolge/tarif.js'te, arazi kurallari arazi.js ve sinir.js'te; bu
 * dosya parcayi okur, Tiled JSON'unu kurar ve yazar:
 *
 *   zemin     : kose harflerinden Wang karolari; kasabanin zemini assets/maps/
 *               meadowbrook.tmj'den birebir gelir (o dosya YALNIZ OKUNUR)
 *   yukselti  : kat duvarlari; gecit ve selalede karo yok, nesnesi var
 *   sinir     : kuzeyde ucurum, yanlarda orman ya da kaya; uc cikis bariyerle kapali
 *   nesneler  : parcanin nesneleri, gecitler, selaleler, kopruler, cikislar; kasabanin
 *               geri kalani (bolge/kasaba.js) ve bitki ortusu (bolge/bitki.js)
 *   canli     : balik, ordek yolu, kus alani (bolge/canli.js)
 *   collision_oto : carpismaOto (tools/dunya/harita.js)
 *
 *   npm run gen:bolge                          dosya yoksa yazar
 *   npm run gen:bolge:force                    ustune yazar - Tiled'da elle degismisse DURUR
 *   npm run gen:bolge -- --onizleme            onizleme/bolge/uretilen.png (1 karo = 2 px)
 *   npm run gen:bolge -- --pencere x,y,w,h     o pencere oyundaki karolarla (onizleme/bolge/pencere-*.png)
 *   --hedef <yol>                              baska dosyaya yazar (testler icin)
 *   --parca <yol>                              kasabayi baska dosyadan okur (testler icin)
 *
 * KORUMA: harita ozelligi `ozet`, iceriginin sha256'si. Dosya elle degisince ozet tutmaz.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { nesneleriCoz, siraAnahtari } from '../shared/nesne.js';
import { tileColor } from '../shared/tiles.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { decodePNG, encodePNG } from './png.js';
import { hash } from './dunya/firca.js';
import { zeminKatmanlari, koseBiti, carpismaOto } from './dunya/harita.js';
import { bolgeId } from './dunya/bolgeDuzen.js';
import { KOPRU_BASI_YERI } from './dunya/bolgeNesneSeti.js';
import { TARIF } from './bolge/tarif.js';
import { araziKur, gecitAcikligi, cikisAcikligi, DOGA } from './bolge/arazi.js';
import { parcaCoz } from './bolge/parca.js';
import { kasabaNesneleri } from './bolge/kasaba.js';
import { bitkiNesneleri } from './bolge/bitki.js';
import { canliKatmani } from './bolge/canli.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const REL = 'assets/maps/meadowbrook_ovasi.tmj';
const PARCA_REL = 'assets/maps/meadowbrook.tmj';
const K = 16;

/** Buyuyen setler (nesne) sonda: yeni nesne eklenince zemin gid'leri kaymaz. */
const SETLER = ['meadow_zemin', 'bolge_zemin', 'yukselti_zemin', 'sinir_zemin', 'meadow_engel', 'meadow_nesne', 'bolge_nesne'];
const DOGA_SETI = { [DOGA.orman]: 'orman_taban', [DOGA.bozkir]: 'bozkir', [DOGA.kayalik]: 'kayalik' };

/* ------------------------------------------------------------------ girdiler */
const oku = (dosya) => JSON.parse(fs.readFileSync(dosya, 'utf8'));
const haritaAc = (tmj, rel) => new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, abs(rel)) });

/** Karo setleri, dosya baska yerde olsa da PARCA_REL'in klasorune gore bulunur. */
function parcaOku(dosya = abs(PARCA_REL)) {
  const tmj = oku(dosya), map = haritaAc(tmj, PARCA_REL);
  return { ...parcaCoz(tmj, map), baslangic: map.findZone('player_start') };
}
const parcaliTarif = (parca) => ({ ...TARIF, parca: { ...TARIF.parca, kose: parca.kose, canli: parca.canli } });

/** Bolgenin arazisi (araziKur ciktisi): testler ve olcumler icin. */
export const araziHazirla = () => araziKur(parcaliTarif(parcaOku()));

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

/** Gecit, selale, kopru ve cikis nesneleri: { ad, x, y } ayak noktasi, KARO. */
function yapiNesneleri() {
  const liste = TARIF.gecitler.map((g) => ({ ad: g.nesne, ...gecitAcikligi(g).ayak }));
  for (const s of [TARIF.dogus, ...TARIF.selaleler]) liste.push({ ad: 'selale', x: s.x, y: s.y + 2.7 });
  for (const k of TARIF.kopruler) {
    const x = k.x + 0.5, y = k.y + 3;                      // ayak karo cizgisinde: yurunen satirlar y-1, y, y+1
    liste.push({ ad: 'kopru_genis_arka', x, y }, { ad: 'kopru_genis_on', x, y }, ...KOPRU_BASI_YERI.map(([dx, dy]) => ({ ad: 'kopru_basi', x: x + dx / K, y: y + dy / K })));
  }
  for (const c of TARIF.cikislar) {
    const a = cikisAcikligi(TARIF, c);
    liste.push(...a.engeller, { ad: 'tabela', ...a.tabela });
  }
  return liste;
}

/**
 * Bitkilerin kilidi: arazinin kilidi (1) ve konmus nesnelerin resimleri (2: agac tepesi de ortmez).
 * olcu(ad) -> { w, h } px. Evin ve bahcenin onunde kapiya gelinecek uc satir da kapanir.
 */
function nesneKilidi({ W, H, kilit }, nesneler, olcu) {
  const cikis = kilit.slice();
  for (const { ad, x, y } of nesneler) {
    const { w, h } = olcu(ad), on = ad === 'kulube' || ad === 'sebze_bahcesi' ? 3 : 0;
    for (let b = Math.max(0, Math.floor(y - h / K)); b < Math.min(H, Math.ceil(y) + on); b++) for (let a = Math.max(0, Math.floor(x - w / 2 / K)); a < Math.min(W, Math.ceil(x + w / 2 / K)); a++) cikis[b * W + a] = 2;
  }
  return cikis;
}

/* ------------------------------------------------------------------ harita */
/** Icerigin ozeti (sha256); `ozet` ozelliginin kendisi haric. */
export const ozetHesapla = (tmj) => crypto.createHash('sha256')
  .update(JSON.stringify({ ...tmj, properties: tmj.properties.filter((p) => p.name !== 'ozet') })).digest('hex');

const ozellik = (name, value) => ({ name, type: typeof value === 'boolean' ? 'bool' : 'string', value });

/** Buyuk bolgenin Tiled JSON'u. Ayni girdi ayni baytlari verir. */
export function bolgeKur(parcaDosyasi) {
  const parca = parcaOku(parcaDosyasi), tarif = parcaliTarif(parca), arazi = araziKur(tarif), { W, H, kose, doga } = arazi, { parca: P } = TARIF;

  /* --- karo setleri: firstgid = onceki firstgid + (onceki en buyuk id + 1) --- */
  const ilkGid = {}, tilesets = [], karolar = new Map();
  let siradaki = 1;
  for (const ad of SETLER) {
    const def = oku(abs(`assets/tilesets/${ad}.tsj`));
    ilkGid[ad] = siradaki;
    tilesets.push({ firstgid: siradaki, source: `../tilesets/${ad}.tsj` });
    if (ad.endsWith('_nesne')) for (const t of def.tiles) karolar.set(t.type, { gid: siradaki + t.id, w: t.width ?? t.imagewidth, h: t.height ?? t.imageheight });
    siradaki += Math.max(def.tilecount - 1, ...(def.tiles || []).map((t) => t.id)) + 1;
  }

  /* --- zemin --- */
  const zemin = zeminKatmanlari(kose, ilkGid.meadow_zemin);
  const cesit = (x, y) => Math.floor(hash(x, y, 77) * 3);
  const bolge = (set, bit, x, y) => (bit ? ilkGid.bolge_zemin + bolgeId(set, bit, cesit(x, y)) : 0);
  const dogaVeri = [], tas = [], dogaKose = Array.from({ length: H + 1 }, (_, y) => doga.subarray(y * (W + 1), (y + 1) * (W + 1)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.max(dogaKose[y][x], dogaKose[y][x + 1], dogaKose[y + 1][x], dogaKose[y + 1][x + 1]);
    dogaVeri.push(d ? bolge(DOGA_SETI[d], koseBiti(dogaKose, x, y, (v) => v === d), x, y) : 0);
    tas.push(bolge('tas_yol', koseBiti(kose, x, y, (c) => c === 't'), x, y));
    // Parcanin disindaki yol cim sacaksiz karodur; tas yola degdigi karede altina kadar surer (arada cim seridi kalmaz)
    if (x >= P.x && x < P.x + P.w && y >= P.y && y < P.y + P.h) continue;
    const toprak = koseBiti(kose, x, y, (c) => c === 'p');
    zemin.yol[y * W + x] = toprak ? bolge('toprak_yol', koseBiti(kose, x, y, (c) => c === 'p' || c === 't'), x, y) : 0;
  }
  const yerel = (dizi, set) => Array.from(dizi, (id) => (id < 0 ? 0 : ilkGid[set] + id));

  /* --- nesneler --- */
  let sonId = 0;
  const yeniId = () => ++sonId, AYNA = 0x80000000;
  const nesne = ({ ad, x, y, flipX, properties }) => {
    const k = karolar.get(ad);
    if (!k) throw new Error(`nesne setlerinde '${ad}' karosu yok`);
    return { id: yeniId(), gid: flipX ? k.gid + AYNA : k.gid, x: x * K - k.w / 2, y: y * K, width: k.w, height: k.h, rotation: 0, visible: true, name: '', type: '', ...(properties && { properties }) };
  };
  const olcu = (ad) => karolar.get(ad);
  const kurulu = [...parcaNesneleri(parca), ...yapiNesneleri(), ...kasabaNesneleri(arazi, tarif, olcu)];
  const bitkiler = bitkiNesneleri(arazi, tarif, nesneKilidi(arazi, kurulu, olcu));
  const nesneler = [...kurulu, ...bitkiler].map(nesne);
  const xs = TARIF.kasaba.sinir.map((p) => p[0]), ys = TARIF.kasaba.sinir.map((p) => p[1]);
  const [gx, gy] = [Math.min(...xs), Math.min(...ys)];
  const zon = (name, kind, ek) => ({ id: yeniId(), name, type: 'zone', point: false, width: 0, height: 0, rotation: 0, visible: true, ...ek, properties: [ozellik('kind', kind)] });
  const zonlar = [
    zon('player_start', 'player_start', { point: true, x: parca.baslangic.x + P.x * K, y: parca.baslangic.y + P.y * K }),
    zon('kasaba', 'safe', { x: gx * K, y: gy * K, width: (Math.max(...xs) - gx) * K, height: (Math.max(...ys) - gy) * K }),
  ];

  const canlilar = canliKatmani(arazi, tarif).map((o) => ({ id: yeniId(), ...o }));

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
      karo('cim', zemin.cim), karo('acik_cim', zemin.acik_cim), karo('doga', dogaVeri), karo('yol', zemin.yol), karo('tas_yol', tas),
      karo('kum', zemin.kum), karo('su', zemin.su), karo('derin', zemin.derin),
      karo('yukselti', yerel(arazi.yukselti, 'yukselti_zemin')), karo('sinir', yerel(arazi.sinir, 'sinir_zemin')),
      grup('nesneler', nesneler), grup('spawns', []), grup('canli', canlilar), grup('zones', zonlar), grup('lights', []),
      karo('collision_elle', bos(), carpisma()), karo('collision_oto', bos(), carpisma()),
    ],
  };
  tmj.nextlayerid = katmanNo + 1;
  tmj.nextobjectid = sonId + 1;
  tmj.layers.at(-1).data = carpismaOto(tmj, haritaAc(tmj, REL));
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

/** Pencere, oyundaki karolar ve nesnelerle (isik, golge ve ruzgar yok). */
function pencereOnizleme(tmj, map, [x0, y0, w, h]) {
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
  const nesneler = nesneleriCoz(map).filter((n) => Math.abs(n.x / K - x0 - w / 2) < w / 2 + 8 && n.y / K > y0 - 1 && n.y / K < y0 + h + 10);
  for (const n of [...nesneler.filter((q) => q.yer), ...nesneler.filter((q) => !q.yer).sort((a, b) => siraAnahtari(a) - siraAnahtari(b))]) {
    bas(resim(abs(`assets/sprites/${n.dosya}`)), n.rx, 0, n.w, n.h, Math.round(n.x - n.w / 2) - x0 * K, Math.round(n.y - n.h) - y0 * K, n.flipX);
  }
  return encodePNG(gen, yuk, px);
}

/* ------------------------------------------------------------------ komut satiri */
function calistir(arg) {
  const deger = (ad) => { const i = arg.indexOf(ad); return i >= 0 ? arg[i + 1] : undefined; };
  const force = arg.includes('--force'), parca = deger('--parca'), hedef = deger('--hedef') ? path.resolve(deger('--hedef')) : abs(REL), gosterilen = deger('--hedef') ? hedef : REL;

  if (arg.includes('--onizleme') || arg.includes('--pencere')) {
    const tmj = bolgeKur(parca), map = haritaAc(tmj, REL);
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
  const tmj = bolgeKur(parca), metin = `${JSON.stringify(tmj)}\n`;
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  fs.writeFileSync(hedef, metin, 'utf8');
  console.log(`  + yazıldı: ${gosterilen} (${tmj.width} x ${tmj.height} karo, ${(Buffer.byteLength(metin) / 1e6).toFixed(1)} MB)`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = calistir(process.argv.slice(2));
