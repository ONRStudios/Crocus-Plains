/**
 * tools/ic/magara/harita.js
 * ---------------------------------------------------------------------------
 * MAGARANIN BIR KATI: plan (plan.js) + elle konanlar (elle.js) -> Tiled haritasi ve
 * boyanmis karo seti. Dosyaya yazmaz; onu tools/gen-ic-magara.js yapar.
 *
 * Kayanin, suyun ve ucurumun engeli 'collision_oto'dadir ve plandan gelir. Nesnelerinki
 * ayri katmanda, 'collision_nesne'de: Tiled'da nesne tasininca yalniz o yenilenir
 * (npm run harita:carpisma:force). 'collision_elle' kullanicinindir, bos baslar.
 *
 * Boyanan set tilesets'te HEP SONDADIR: karo sayisi suyla birlikte degisebilir, sonda
 * oldugu icin oteki setlerin gid'leri kaymaz.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { TiledMap } from '../../../shared/tiledMap.js';
import { spawnAyak } from '../../../server/game/spawns.js';
import { setleriOku } from '../../bolge/katman.js';
import { SPAWN_SETI } from '../../bolge/kasabaSpawn.js';
import { ozetHesapla } from '../../dunya/koruma.js';
import { engelSeti, nesneCarpismasi } from '../../dunya/harita.js';
import { boya } from './boya.js';
import { ELLE } from './elle.js';
import { isle, karoSeti } from './pisir.js';
import { KATLAR } from './plan.js';
import { engeller } from './sekil.js';
import { ayakPayi, yerlestir } from './yerlesim.js';

const K = 16;
const URETEC = 'ic-magara-v1';
const ORTAK_SETLER = ['ic_engel', 'meadow_nesne', 'yer_nesne', 'ic_nesne', SPAWN_SETI];
const TILESETS = new URL('../../../assets/tilesets/', import.meta.url);

const ozellikler = (o) => Object.entries(o).map(([name, value]) => ({ name, type: typeof value === 'boolean' ? 'bool' : 'string', value }));

/**
 * Kati bastan kurar.
 * @returns {{ tmj: object, tsj: object, png: Buffer }}
 */
export function katKur(id) {
  const kat = KATLAR[id], elle = ELLE[id], setler = setleriOku(ORTAK_SETLER), resim = boya(kat);
  const yerlesim = yerlestir(kat, elle, resim, setler.karolar);
  isle(kat, resim, yerlesim.islenen);
  const { tsj, png } = karoSeti(id, kat, resim);

  const tmj = haritaJson(id, kat, setler, { ...nesneKatmanlari(kat, elle, yerlesim, setler.karolar), zemin: zeminVerisi(kat, setler.sonraki) });
  const map = haritaAc(tmj, tsj);
  katman(tmj, 'collision_oto').data = kayaCarpismasi(kat, resim.karolar, map);
  const engelsiz = [];
  katman(tmj, 'collision_nesne').data = nesneCarpismasi(map, engelsiz);
  if (engelsiz.length) {                                   // yazilamayan engelin icinden yurunurdu
    throw new Error(`${id}: engel türü ic_engel setinde olmayan nesne var (geçerli: ${engelSeti(map).turler.join(', ')}); `
      + `tools/ic/magara/elle.js'te ona { engel: '...' } ver:\n  ${engelsiz.map((u) => `${u.ad}: ${u.engel}`).join('\n  ')}`);
  }

  const kalan = kayadaKalanlar(haritaAc(tmj, tsj));
  if (kalan.length) {
    throw new Error(`${id}: elle konanlar kayada kalıyor, yerlerini tools/ic/magara/elle.js'te değiştir:\n  ${kalan.map((k) => k.metin).join('\n  ')}`);
  }
  tmj.properties.find((p) => p.name === 'ozet').value = ozetHesapla(tmj);
  return { tmj, tsj, png };
}

export const katman = (tmj, ad) => tmj.layers.find((l) => l.name === ad);

/** Zemin: her kare boyanan setteki kendi karosu. */
const zeminVerisi = (kat, ilkGid) => Array.from({ length: kat.W * kat.H }, (_, i) => ilkGid + i);

/** Plandaki engeller, haritanin kendi engel setinin karolariyla. */
function kayaCarpismasi(kat, izgara, map) {
  const { gid } = engelSeti(map);
  return engeller(kat, izgara).map((tur) => (tur ? gid(tur) : 0));
}

/** Haritayi acar; boyanan setin tanimi diskten degil, verilen tsj'den. klasor: haritanin oteki setlerinin yeri. */
export function haritaAc(tmj, tsj, klasor = TILESETS) {
  const tilesetDefs = {};
  for (const { source } of tmj.tilesets) {
    const dosya = path.basename(source);
    tilesetDefs[source] = dosya === `${tsj.name}.tsj` ? tsj : JSON.parse(fs.readFileSync(new URL(dosya, klasor), 'utf8'));
  }
  return new TiledMap(tmj, `assets/maps/${tsj.name}.tmj`, { tilesetDefs });
}

/* -------------------------------------------------------------- nesne katmanlari */
/** Karo olcusundeki yerlesimden Tiled nesneleri. Numaralar sirayla: nesneler, spawnlar, zonlar, isiklar. */
function nesneKatmanlari(kat, elle, { nesneler, spawnlar }, karolar) {
  let sonId = 0;
  const temel = (ek) => ({ id: ++sonId, name: '', type: '', rotation: 0, visible: true, ...ek });
  /** Karo-nesne: Tiled resmin sol altindan tutar; pay, ayagin resmin altindan yuksekligi (px). */
  const karoNesne = (ad, x, y, pay, ek) => {
    const { gid, w, h } = karolar.get(ad);
    return temel({ gid, x: Math.round(x * K - w / 2), y: Math.round(y * K) + pay, width: w, height: h, ...ek });
  };
  const nokta = (x, y, ek) => temel({ point: true, x: Math.round(x * K), y: Math.round(y * K), width: 0, height: 0, ...ek });

  // Yukaridakiler once: cizim sirasi zaten ayaga gore, liste Tiled'da okunakli olsun
  const sirali = [...nesneler].sort((p, q) => p[2] - q[2]);
  const cikis = {
    nesneler: sirali.map(([ad, x, y, ek]) => karoNesne(ad, x, y, ayakPayi(karolar.get(ad)), ek && { properties: ozellikler(ek) })),
    spawns: spawnlar.map(([tur, x, y]) => karoNesne(tur, x, y, karolar.get(tur).pay)),
  };
  const zon = (name, props, x, y, alan) => nokta(x, y, {
    name, type: 'zone', ...(alan && { point: false, width: alan[0] * K, height: alan[1] * K }), properties: ozellikler(props),
  });
  const [ilk] = elle.girisler;
  cikis.zones = [
    zon('player_start', { kind: 'player_start' }, ilk.x, ilk.y),
    ...elle.girisler.map((g) => zon(g.ad, { kind: 'entry', facing: g.yon }, g.x, g.y)),
    ...elle.gecitler.map((g) => zon(g.ad, {
      kind: g.alan ? 'portal' : 'door', to: g.hedef, toEntry: g.varis, mode: g.alan ? 'walk' : 'use', label: g.etiket,
    }, g.x, g.y, g.alan)),
  ];
  const isik = (tur, x, y) => nokta(x, y, { properties: ozellikler({ kind: tur }) });
  cikis.lights = [
    ...(elle.agiz ? [isik('agiz', ...elle.agiz)] : []),
    ...spawnlar.filter(([tur]) => tur === 'ore_crystal').map(([, x, y]) => isik('kristal', x, y)),
  ];
  return cikis;
}

/* ------------------------------------------------------------------ harita JSON */
function haritaJson(id, kat, { tilesets, sonraki }, veri) {
  const { W, H } = kat;
  let katmanNo = 0;
  const karo = (name, data, ek) => ({ id: ++katmanNo, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...ek });
  const grup = (name) => ({ id: ++katmanNo, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects: veri[name] });
  const carpisma = (name) => karo(name, new Array(W * H).fill(0), { visible: false, properties: ozellikler({ collision: true }) });
  const layers = [
    karo('zemin', veri.zemin), grup('nesneler'), grup('spawns'), grup('zones'), grup('lights'),
    carpisma('collision_elle'), carpisma('collision_nesne'), carpisma('collision_oto'),
  ];
  const sonId = Math.max(...layers.flatMap((l) => l.objects || []).map((o) => o.id));
  return {
    compressionlevel: -1, height: H, width: W, infinite: false, orientation: 'orthogonal',
    renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
    tilewidth: K, tileheight: K, nextlayerid: katmanNo + 1, nextobjectid: sonId + 1, backgroundcolor: '#0b0a0d',
    properties: ozellikler({
      ambient: 'indoor', devredildi: false, displayName: kat.ad, ozet: '', sceneId: id, uretec: URETEC, uretilenCarpisma: true,
    }),
    tilesets: [...tilesets, { firstgid: sonraki, source: `../tilesets/${id}.tsj` }],
    layers,
  };
}

/* --------------------------------------------------------------------- denetim */
/** Yeri zemin degil kaya yuzu olan nesneler. */
const DUVARDAKILER = ['catlak', 'ic_raf'];
/** Beklenen engel turu -> tutmazsa soylenen. */
const SORUN = { '': 'yürünen zeminde değil', kaya_yuzu: 'kaya yüzünde değil', su: 'suda değil' };

/**
 * Plandan gelen kayanin (suyun, ucurumun) icinde kalan nesne, canavar, kaynak ve kapilar: [{ no, metin }]. no: Tiled'in
 * nesne numarasi; metin: Turkce, yeriyle. Duvarda asili nesne tersine kayada, olta yeri suda olmalidir. Plan degisip kaya kayinca ise yarar.
 */
export function kayadaKalanlar(map) {
  const kaya = map.collisionLayers.find((l) => l.name === 'collision_oto').data, out = [];
  const bak = (katmanAdi, no, ad, x, y, beklenen) => {
    const a = Math.floor(x / K), b = Math.floor(y / K), tur = map.inBounds(a, b) ? map.tileName(kaya[b * map.width + a]) : 'harita dışı';
    if (!beklenen.includes(tur)) out.push({ no, metin: `${katmanAdi}: ${ad} (${a}, ${b}) ${SORUN[beklenen[0]]}${tur ? ` [${tur}]` : ''}` });
  };
  // Ayak karo cizgisindeyse nesne ustundeki karodadir (tabani gibi): bir piksel yukaridan bakilir
  for (const o of map.objectLayers.nesneler || []) {
    const ad = o.tile?.name || o.name || `nesne ${o.id}`, pay = ayakPayi({ set: o.tile?.tileset.def.name, ozellik: o.props });
    bak('nesneler', o.id, ad, o.x + (o.tile?.rect.w ?? o.width) / 2, o.y - pay - 1, DUVARDAKILER.includes(ad) ? ['kaya_yuzu', 'duvar'] : ['']);
  }
  for (const o of map.spawns) {
    const ayak = spawnAyak(o);
    bak('spawns', o.id, o.kind, ayak.x, ayak.y - 1, o.kind.startsWith('fish_spot') ? ['su'] : ['']);
  }
  for (const z of map.zones) bak('zones', z.id, z.name, z.x + z.width / 2, z.y + z.height / 2, ['']);
  return out;
}
