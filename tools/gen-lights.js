/**
 * tools/gen-lights.js
 * ---------------------------------------------------------------------------
 * SEHIR AYDINLATMASI - Meadowbrook'a STATIK ISIK NOKTALARI serper.
 *
 * BUNLAR DIREK DEGIL, ISIKTIR.
 *   Eskiden her isik bir "station_torch" entity'siydi: sprite'i, carpisma
 *   kutusu ve etkilesim menzili vardi. Sonuc: 92 tane direk sehri doldurdu,
 *   kati olduklari icin gecitleri daraltti ve testlerin yol bulmasini bozdu.
 *   Oysa gereken tek sey "su noktadan su kadar isik cikar" bilgisiydi.
 *
 *   Artik haritanin 'lights' obje katmaninda birer NOKTA duruyorlar. Cizimi
 *   yok - alevi haritanin kendi sanati tasir (duvar mesalesi, ates cukuru,
 *   isikli pencere). Carpismasi yok, 'E' ile kullanilmaz, yer kaplamaz.
 *
 * BU ARAC GECICIDIR. Nihai harita elle cizilince Tiled'da 'lights' katmanina
 * isiklari kendin koyarsin; bu tohumlama sadece sehir simdiden zifiri
 * karanlik olmasin diye var.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TILE_SIZE } from '../shared/tiles.js';
import { eskiUreticiDur } from './dunya/koruma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const TS = TILE_SIZE;

const MAP_REL = 'assets/maps/meadowbrook.tmj';
const KATMAN = 'lights';
/** data/lights.json -> types[] icindeki tur kimligi. */
const TUR = 'torch';
const AD_ONEK = 'isik_';
/** Artik var olmayan eski entity - haritada kalintisi varsa temizlenir. */
const ESKI_KIND = 'station_torch';

/* ==========================================================================
 * === LIGHT_PLAN ===
 * Isiklarin nereye konacagi. Tek tek koordinat degil, KURAL yaziyoruz;
 * yerler haritadan hesaplaniyor ki harita degisirse isik duvarin icinde
 * kalmasin.
 *
 * ARALIKLAR YARICAPA BAGLI. data/lights.json icinde torch.radius buyutulunce
 * burayi da acmak gerekir, yoksa gereksiz siklikta isik olur.
 * ========================================================================== */
const PLAN = {
  /** Meydanin (oyuncunun dogdugu yerin) etrafindaki halka. */
  meydanHalkasi: [[-5, -3], [5, -3], [-5, 3], [5, 3], [0, -7], [0, 7]],
  /** Sehir cekirdeginin izgarasi - satirlar kaydirilir ki dizilim belli olmasin. */
  cekirdek: { x0: 36, x1: 104, y0: 38, y1: 102, ara: 12, kaydirma: 6 },
  /** Kapilara giden ana yollar. */
  yollar: { ara: 12, bastan: 14, sona: 114 },
  /**
   * Iki isik arasindaki en az mesafe (tile).
   *
   * YARICAPIN IKI KATINA YAKIN OLMALI. Daha siki dizilince isik havuzlari
   * ust uste binip karanligi TAMAMEN siler ve gece sehirde gunduzden
   * ayirt edilemez olur - denendi, oyle oldu. Havuzlarin ucundan degmesi
   * hem sokaklari aydinlatir hem geceyi gece birakir.
   */
  enAzAra: 9,
  /** Kapsam raporunun bakacagi alan. */
  cekirdekKutu: { x0: 36, x1: 102, y0: 36, y1: 102 },
};
// === /LIGHT_PLAN ===

const prop = (name, value, type = 'string') => ({ name, type, value });

const abs = path.join(ROOT, MAP_REL);
if (!fs.existsSync(abs)) {
  console.error(`\nHATA: ${MAP_REL} yok. Once haritayi uret:  npm run gen:map\n`);
  process.exit(1);
}

console.log('\nCROCUS PLAINS - sehir aydinlatmasi\n');

const map = JSON.parse(fs.readFileSync(abs, 'utf8'));
// Yeni Meadowbrook (uretec: meadow-v2) fenerden isik alir; bu uretec yazmaz
eskiUreticiDur(MAP_REL, map);
const W = map.width, H = map.height;

const colLayer = map.layers.find((l) => l.name === 'collision');
if (!colLayer) { console.error('HATA: haritada "collision" katmani yok.'); process.exit(1); }
const zoneLayer = map.layers.find((l) => l.name === 'zones');

let objId = map.nextobjectid || 1;

/**
 * ESKI DIREKLERI TEMIZLE - kosula bagli degil.
 *
 * station_torch artik data/stations.json icinde YOK. Haritada kalirsa sunucu
 * acilista tanimsiz bir istasyon tohumlamaya calisir. Bu bir goc, tercih
 * degil: eski veriyi biz birakmisiz, biz kaldiriyoruz.
 */
const spawnLayer = map.layers.find((l) => l.name === 'spawns');
let temizlenen = 0;
if (spawnLayer) {
  const eskiMi = (o) => (o.properties || []).some((p) => p.name === 'kind' && p.value === ESKI_KIND);
  temizlenen = spawnLayer.objects.filter(eskiMi).length;
  if (temizlenen) spawnLayer.objects = spawnLayer.objects.filter((o) => !eskiMi(o));
}

/** 'lights' katmani yoksa ac - Tiled bu katmani sonradan tanir. */
let lightLayer = map.layers.find((l) => l.name === KATMAN && l.type === 'objectgroup');
if (!lightLayer) {
  map.nextlayerid = (map.nextlayerid || map.layers.length + 1) + 1;
  lightLayer = {
    id: map.nextlayerid - 1,
    name: KATMAN, type: 'objectgroup', draworder: 'topdown',
    opacity: 1, visible: true, x: 0, y: 0, objects: [],
  };
  map.layers.push(lightLayer);
  console.log(`  + '${KATMAN}' obje katmani acildi`);
}

/**
 * --force ONCE calisir: tohum isiklar SECIM YAPILMADAN once silinmeli.
 * Yoksa "zaten var" sayimi eskileri gorur ve hicbir sey yazilmaz.
 */
if (FORCE) {
  const silinen = lightLayer.objects.filter((o) => String(o.name || '').startsWith(AD_ONEK)).length;
  lightLayer.objects = lightLayer.objects.filter((o) => !String(o.name || '').startsWith(AD_ONEK));
  if (silinen) console.log(`  - ${silinen} tohum isik silindi (--force)`);
}

const bos = (x, y) => (x >= 0 && y >= 0 && x < W && y < H) && (colLayer.data[y * W + x] || 0) === 0;

/**
 * Isik KATI TILE'A konmaz - duvarin icinden sizan aydinlik yanlis gorunur.
 *
 * Eskiden burada "kendisi + sekiz komsusu bos" sarti vardi; o sart DIREGIN
 * carpisma kutusu icindi. Isigin kutusu yok, dar bir sokaga da konabilir -
 * hatta sokak tam da aydinlatilmasi gereken yerdir. Tek tile yeter.
 */
const uygun = (x, y) => bos(x, y);

/** Isik noktasi tile'in TAM ORTASINDA. Sprite yok, ayak noktasi da yok. */
const merkezX = (tx) => tx * TS + TS / 2;
const merkezY = (ty) => ty * TS + TS / 2;

/* Oyuncunun dogdugu yer - meydan halkasinin merkezi */
const start = zoneLayer?.objects.find((o) => (o.properties || []).some((p) => p.name === 'kind' && p.value === 'player_start'))
  || { x: (W / 2) * TS, y: (H / 2) * TS };
const SX = Math.round(start.x / TS), SY = Math.round(start.y / TS);

const secili = [];
const dene = (x, y, ara = PLAN.enAzAra) => {
  if (!uygun(x, y)) return;
  if (secili.some((p) => Math.hypot(p[0] - x, p[1] - y) < ara)) return;
  secili.push([x, y]);
};

// 1) Meydan: oyuncunun dogdugu yer KESINLIKLE aydinlik olmali
for (const [dx, dy] of PLAN.meydanHalkasi) dene(SX + dx, SY + dy, 4);

// 2) Sehir cekirdegi
const c = PLAN.cekirdek;
for (let y = c.y0, sira = 0; y <= c.y1; y += c.ara, sira++) {
  for (let x = c.x0 + (sira % 2) * c.kaydirma; x <= c.x1; x += c.ara) dene(x, y);
}

// 3) Kapilara giden ana yollar
const yo = PLAN.yollar;
for (let x = yo.bastan; x <= yo.sona; x += yo.ara) dene(x, SY + 3);
for (let y = yo.bastan; y <= yo.sona; y += yo.ara) dene(SX + 5, y);

/* --- Haritaya yaz ------------------------------------------------------- */
const varOlan = lightLayer.objects.filter((o) => String(o.name || '').startsWith(AD_ONEK)).length;
let eklenen = 0;

if (varOlan) {
  console.log(`  - atlandi: haritada zaten ${varOlan} tohum isik var`);
  if (temizlenen) {
    map.nextobjectid = objId;
    fs.writeFileSync(abs, JSON.stringify(map), 'utf8');
    console.log(`  + ${temizlenen} eski ${ESKI_KIND} nesnesi silindi ve harita yazildi`);
  }
} else {
  for (const [tx, ty] of secili) {
    lightLayer.objects.push({
      id: objId++, name: `${AD_ONEK}${String(++eklenen).padStart(2, '0')}`,
      type: KATMAN, point: true,
      x: merkezX(tx), y: merkezY(ty),
      width: 0, height: 0, rotation: 0, visible: true,
      properties: [prop('kind', TUR)],
    });
  }
  map.nextobjectid = objId;
  fs.writeFileSync(abs, JSON.stringify(map), 'utf8');
  console.log(`  + yazildi: ${MAP_REL}  (${eklenen} isik${temizlenen ? `, ${temizlenen} eski direk silindi` : ''})`);
}

/* --- Kapsam raporu ------------------------------------------------------ */
const lightData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lights.json'), 'utf8'));
const R = lightData.types.find((t) => t.id === TUR)?.radius ?? 104;

const hepsi = lightLayer.objects
  .filter((o) => (o.properties || []).some((p) => p.name === 'kind' && p.value === TUR))
  .map((o) => [o.x / TS, o.y / TS]);

const kutu = PLAN.cekirdekKutu;
let toplam = 0, isikli = 0;
for (let y = kutu.y0; y <= kutu.y1; y++) {
  for (let x = kutu.x0; x <= kutu.x1; x++) {
    if (!bos(x, y)) continue;
    toplam++;
    if (hepsi.some((p) => Math.hypot((p[0] - x - 0.5) * TS, (p[1] - y - 0.5) * TS) <= R)) isikli++;
  }
}
const yuzde = toplam ? Math.round((isikli / toplam) * 100) : 0;
const dogduguYerIsikta = hepsi.some((p) => Math.hypot((p[0] - SX) * TS, (p[1] - SY) * TS) <= R);

console.log(`
Hazir. Meadowbrook'ta ${hepsi.length} statik isik var.

  Sehir cekirdegi kapsami : %${yuzde}
  Dogus noktasi isikta mi : ${dogduguYerIsikta ? 'evet' : 'HAYIR - bu bir hata'}
  Isik yaricapi           : ${R} px  (data/lights.json -> ${TUR})

Isiklar HARITADA. Tiled'i ac -> '${KATMAN}' katmani -> surukle, sil, yenisini
koy. Ozellikler:  kind = tur kimligi (torch/firepit/lantern/window/arcane)
                  radius = istege bagli, turun yaricapini ezer

Yeniden tohumlamak icin:  npm run gen:lights -- --force
`);
