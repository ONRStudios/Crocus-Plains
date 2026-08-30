/**
 * tools/gen-lights.js
 * ---------------------------------------------------------------------------
 * BLOK H - SEHIR AYDINLATMASI TOHUMLAMA
 *
 * BLOK H: "Sehir ici: bol mesale diregi + duvar mesalesi -> karanlik nokta az."
 *
 * NEDEN GEREKTI
 * -------------
 * Gece parlakligi 0.10'a indirildi (data/daycycle.json). Arazi bolgesinde
 * 120 mesale diregi vardi ama SEHIRDE HIC YOKTU - kasaba geceleri zifiri
 * karanlik kaliyordu. Tasarim tam tersini soyluyor: sehir guvenli ve aydinlik
 * olmali, karanlik disarisinin isi.
 *
 * NE YAPAR
 * --------
 * meadowbrook.tmj icindeki "spawns" katmanina mesale diregi objeleri koyar.
 * Yerleri HARITADAN hesaplanir (carpisma katmanina bakarak), yani hicbir
 * direk duvarin icine ya da dar bir koridora dusmez. Bir kere tohumlandiktan
 * sonra direkler HARITADA yasar: Tiled'da surukleyip birakabilir, silebilir,
 * yenisini ekleyebilirsin. Kod bir daha karismaz.
 *
 * TEKRAR CALISTIRILABILIR: var olan direklere dokunmaz.
 *   npm run gen:lights -- --force   (tohum direkleri yeniden yazar)
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_SIZE } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const TS = TILE_SIZE;

const MAP_REL = 'assets/maps/meadowbrook.tmj';
const KIND = 'station_torch';
const AD_ONEK = 'mesale_';

/* ==========================================================================
 * === LIGHT_PLAN ===
 * Direklerin nereye konacagi. Tek tek koordinat degil, KURAL yaziyoruz;
 * yerler haritadan hesaplaniyor ki harita degisirse direkler duvara girmesin.
 *
 * radius : data/stations.json -> station_torch.light.radius (72 px = 4.5 tile)
 * ========================================================================== */
const PLAN = {
  /** Meydanin (oyuncunun dogdugu yerin) etrafindaki siki halka. */
  meydanHalkasi: [[-3, -2], [3, -2], [-3, 2], [3, 2], [0, -5], [0, 5]],
  /** Sehir cekirdeginin izgarasi - satirlar kaydirilir ki dizilim belli olmasin. */
  cekirdek: { x0: 36, x1: 104, y0: 38, y1: 102, ara: 5, kaydirma: 2 },
  /** Kapilara giden ana yollar. */
  yollar: { ara: 6, bastan: 14, sona: 114 },
  /** Iki direk arasindaki en az mesafe (tile). */
  enAzAra: 4,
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

console.log('\nCROCUS PLAINS - sehir aydinlatmasi (BLOK H)\n');

const map = JSON.parse(fs.readFileSync(abs, 'utf8'));
const W = map.width, H = map.height;

const colLayer = map.layers.find((l) => l.name === 'collision');
if (!colLayer) { console.error('HATA: haritada "collision" katmani yok.'); process.exit(1); }
const spawnLayer = map.layers.find((l) => l.name === 'spawns');
if (!spawnLayer) { console.error('HATA: haritada "spawns" katmani yok.'); process.exit(1); }
const zoneLayer = map.layers.find((l) => l.name === 'zones');

const bos = (x, y) => (x >= 0 && y >= 0 && x < W && y < H) && (colLayer.data[y * W + x] || 0) === 0;

/**
 * ACIK ALAN: kendisi ve SEKIZ komsusu bos.
 *
 * Dort komsu yetmiyor. Mesale diregi bir CARPISMA KUTUSU tasir; iki tile
 * genisligindeki bir gecidin ortasina dikilirse gecidi yariya indirir ve
 * oyuncu orada sikisir. Uc-uce-uc bos alan sarti, direklerin sadece gercekten
 * ferah yerlere dikilmesini garanti eder.
 */
const acik = (x, y) => {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!bos(x + dx, y + dy)) return false;
  return true;
};

/**
 * --force ONCE calisir: tohum direkler SECIM YAPILMADAN once silinmeli.
 * Yoksa asagidaki "engeller" listesi eski direkleri de sayar, her yeni aday
 * eskisine takilir ve yeniden tohumlama neredeyse bos bir sehir birakir.
 */
let objId = map.nextobjectid || 1;
if (FORCE) {
  const silinen = spawnLayer.objects.filter((o) => String(o.name || '').startsWith(AD_ONEK)).length;
  spawnLayer.objects = spawnLayer.objects.filter((o) => !String(o.name || '').startsWith(AD_ONEK));
  if (silinen) console.log(`  - ${silinen} tohum direk silindi (--force)`);
}

/**
 * Bir tile'a dikilecek diregin AYAK NOKTASI (dunyanin geri kalaniyla ayni
 * kural: tile'in alt-ortasi). Butun mesafe hesaplari PIKSEL uzerinden yapilir -
 * tile'a yuvarlanmis hesap yarim tile'lik sapma birakiyor ve kural sinirda
 * kendi kendiyle celisiyordu.
 */
const ayakX = (tx) => tx * TS + TS / 2;
const ayakY = (ty) => ty * TS + TS;

/* Var olan objelerin uzerine ya da DIBINE konmasin (agac, kuyu, tabela,
 * durak, stant, tabela...). Iki tile'lik acikligi her iki eksende de arar. */
const engeller = [];
for (const l of map.layers) {
  if (l.type !== 'objectgroup' || l.name === 'zones') continue;
  for (const o of l.objects) engeller.push([o.x, o.y]);
}
const ACIKLIK = TS * 2;
const serbest = (tx, ty) => {
  const fx = ayakX(tx), fy = ayakY(ty);
  return engeller.every(([ox, oy]) => Math.abs(ox - fx) > ACIKLIK || Math.abs(oy - fy) > ACIKLIK);
};

/**
 * GECIT AGIZLARI YASAK BOLGE.
 *
 * Kapi ve biyom gecitlerinin onu dar bir koridordur; oraya konan bir direk
 * sehirden cikisi zorlastirir. Zone objelerinin (portal, entry, kapi)
 * cevresindeki alani tamamen bos birakiyoruz - isik zaten yanlarindaki
 * direklerden ulasiyor.
 */
/** Gecit agzina bu kadar yaklasilmaz (px). Test ayni esigi kontrol ediyor. */
const KAPI_UZAKLIK = TS * 5.5;
/** SADECE gecit ve varis noktalari. player_start ve guvenli bolge yasak degil -
 *  meydanin ortasi zaten aydinlanmasi GEREKEN yerdir. */
const GECIT_TURLERI = new Set(['portal', 'entry']);
const kapiAgizlari = (zoneLayer?.objects || [])
  .filter((o) => GECIT_TURLERI.has((o.properties || []).find((p) => p.name === 'kind')?.value))
  .map((o) => [o.x + (o.width || 0) / 2, o.y + (o.height || 0) / 2]);
const kapidanUzak = (tx, ty) => {
  const fx = ayakX(tx), fy = ayakY(ty);
  return kapiAgizlari.every(([kx, ky]) => Math.hypot(kx - fx, ky - fy) > KAPI_UZAKLIK);
};

/* Oyuncunun dogdugu yer - meydan halkasinin merkezi */
const start = zoneLayer?.objects.find((o) => (o.properties || []).some((p) => p.name === 'kind' && p.value === 'player_start'))
  || { x: (W / 2) * TS, y: (H / 2) * TS };
const SX = Math.round(start.x / TS), SY = Math.round(start.y / TS);

const secili = [];
const dene = (x, y, ara = PLAN.enAzAra) => {
  if (!acik(x, y) || !serbest(x, y) || !kapidanUzak(x, y)) return;
  if (secili.some((p) => Math.hypot(p[0] - x, p[1] - y) < ara)) return;
  secili.push([x, y]);
};

// 1) Meydan: oyuncunun dogdugu yer KESINLIKLE aydinlik olmali
for (const [dx, dy] of PLAN.meydanHalkasi) dene(SX + dx, SY + dy, 3);

// 2) Sehir cekirdegi
const c = PLAN.cekirdek;
for (let y = c.y0, sira = 0; y <= c.y1; y += c.ara, sira++) {
  for (let x = c.x0 + (sira % 2) * c.kaydirma; x <= c.x1; x += c.ara) dene(x, y);
}

/**
 * 3) Kapilara giden ana yollar - direkler YOLUN KENARINA dikilir.
 *
 * Yolun tam ortasina dikilen direk gecisi daraltir; oyuncu (ve yol bulan
 * testler) tam o tile'a basmaya calisip takilir. Bu yuzden her direk yol
 * cizgisinden iki tile yana kayik ve iki yan DONUSUMLU kullaniliyor -
 * boylece yol iki taraftan da aydinlaniyor.
 */
const yo = PLAN.yollar;
const YOL_KENARI = 2;
let taraf = 0;
for (let x = yo.bastan; x <= yo.sona; x += yo.ara) {
  dene(x, SY + 3 + (taraf++ % 2 ? YOL_KENARI : -YOL_KENARI));
}
for (let y = yo.bastan; y <= yo.sona; y += yo.ara) {
  dene(SX + 5 + (taraf++ % 2 ? YOL_KENARI : -YOL_KENARI), y);
}

/* --- Haritaya yaz ------------------------------------------------------- */
const varOlan = spawnLayer.objects.filter((o) => String(o.name || '').startsWith(AD_ONEK)).length;
let eklenen = 0;

if (varOlan) {
  console.log(`  - atlandi: haritada zaten ${varOlan} mesale diregi var`);
} else {
  for (const [tx, ty] of secili) {
    spawnLayer.objects.push({
      id: objId++, name: `${AD_ONEK}${String(++eklenen).padStart(2, '0')}`,
      type: 'spawn', point: true,
      // Ayak noktasi: tile'in ALT-ORTASI (dunyanin geri kalaniyla ayni kural)
      x: tx * TS + TS / 2, y: ty * TS + TS,
      width: 0, height: 0, rotation: 0, visible: true,
      properties: [prop('kind', KIND)],
    });
  }
  map.nextobjectid = objId;
  fs.writeFileSync(abs, JSON.stringify(map), 'utf8');
  console.log(`  + yazildi: ${MAP_REL}  (${eklenen} mesale diregi)`);
}

/* --- Kapsam raporu ------------------------------------------------------ */
const stations = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/stations.json'), 'utf8')).stations;
const R = stations.find((s) => s.id === KIND)?.light?.radius ?? 72;

const hepsi = spawnLayer.objects
  .filter((o) => (o.properties || []).some((p) => p.name === 'kind' && p.value === KIND))
  .map((o) => [o.x / TS, (o.y - TS) / TS]);

const kutu = PLAN.cekirdekKutu;
let toplam = 0, isikli = 0;
for (let y = kutu.y0; y <= kutu.y1; y++) {
  for (let x = kutu.x0; x <= kutu.x1; x++) {
    if (!bos(x, y)) continue;
    toplam++;
    if (hepsi.some((p) => Math.hypot((p[0] - x) * TS, (p[1] - y) * TS) <= R)) isikli++;
  }
}
const yuzde = toplam ? Math.round((isikli / toplam) * 100) : 0;
const dogduguYerIsikta = hepsi.some((p) => Math.hypot((p[0] - SX) * TS, (p[1] - SY) * TS) <= R);

console.log(`
Hazir. Meadowbrook'ta ${hepsi.length} mesale diregi duruyor.

  Sehir cekirdegi kapsami : %${yuzde}   (BLOK H: "karanlik nokta az")
  Dogus noktasi isikta mi : ${dogduguYerIsikta ? 'evet' : 'HAYIR - bu bir hata'}
  Direk yaricapi          : ${R} px  (data/stations.json)

Direkler artik HARITADA. Tiled'i ac -> "spawns" katmani -> surukle, sil,
yenisini koy (kind = ${KIND}). Kod bir daha karismaz.

Yeniden tohumlamak icin:  npm run gen:lights -- --force
`);
