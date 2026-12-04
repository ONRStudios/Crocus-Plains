/**
 * tools/gen-meadow-zemin.js
 * ---------------------------------------------------------------------------
 * Yeni dunya zemin karo setini ve engel karo setini uretir:
 *
 *   assets/tilesets/meadow_zemin.png + .tsj   (256 x 352; cim, acik cim, yol, kum,
 *                                              su (3 kiyi karesi), derin su)
 *   assets/tilesets/meadow_engel.png + .tsj   (64 x 16; duvar, govde, su, alcak -
 *                                              Tiled'da collision katmaninda gorunen
 *                                              yari saydam isaretler)
 *
 * Cizim kodu onaylanan taslaktan tasindi (tools/dunya/firca.js, arazi.js);
 * satir/sutun duzeni tools/dunya/zeminDuzen.js icinde.
 *
 * Her karoya tsj'de `type` = takim adi yazilir (TiledMap karo adini oradan okur).
 * Wang setleri kose tabanlidir: wangid = [0, SagUst, 0, SagAlt, 0, SolAlt, 0, SolUst].
 * Su'nun kare 1 ve kare 2 satirlari Wang'a girmez; yalniz kiyi animasyonunun kareleridir.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:zemin:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { PAL, cim, acikCim, acikTakimi, yolTakimi, kumTakimi, suTakimi, derinTakimi } from './dunya/arazi.js';
import {
  ZEMIN, SU_DIZI, SU_KARE_MS, CIM_OLASILIK, zeminId, doluId, ENGEL_TURLERI,
} from './dunya/zeminDuzen.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const K = 16;

const REL = {
  zeminPng: 'assets/tilesets/meadow_zemin.png', zeminTsj: 'assets/tilesets/meadow_zemin.tsj',
  engelPng: 'assets/tilesets/meadow_engel.png', engelTsj: 'assets/tilesets/meadow_engel.tsj',
};

/** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
function yazilabilir(rel) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs) && !FORCE) { console.log(`  - atlandi (zaten var): ${rel}`); return false; }
  console.log(`  + yazildi: ${rel}`);
  return true;
}
const yazJson = (rel, nesne) => { if (yazilabilir(rel)) fs.writeFileSync(path.join(ROOT, rel), `${JSON.stringify(nesne, null, 2)}\n`, 'utf8'); };

/* ---------------------------------------------------------------- zemin PNG */
const resim = new Tuval(ZEMIN.sutun * K, ZEMIN.satirSayisi * K);
for (let c = 0; c < 4; c++) {
  resim.bas(cim(c), (ZEMIN.doluSutun.cim + c) * K, 0);
  resim.bas(acikCim(c), (ZEMIN.doluSutun.acik + c) * K, 0);
}
resim.bas(acikTakimi, 0, ZEMIN.satir.acik * K);
resim.bas(yolTakimi, 0, ZEMIN.satir.yol * K);
resim.bas(kumTakimi, 0, ZEMIN.satir.kum * K);
suTakimi.forEach((t, kare) => resim.bas(t, 0, ZEMIN.suKareSatir[kare] * K));
resim.bas(derinTakimi, 0, ZEMIN.satir.derin * K);

/* ---------------------------------------------------------------- zemin TSJ */
const tiles = [];
const ekle = (id, ek) => tiles.push({ id, ...ek });
for (let c = 0; c < 4; c++) {
  ekle(doluId('cim', c), { type: 'cim', probability: CIM_OLASILIK[c] });
  ekle(doluId('acik', c), { type: 'acik' });
}
tiles.sort((a, b) => a.id - b.id);

const SETLER = ['acik', 'yol', 'kum', 'su', 'derin'];
const RENK = { acik: PAL.g3, yol: PAL.d2, kum: PAL.s2, su: PAL.w2, derin: PAL.w1 };
const wangId = (bit) => [0, bit & 2 ? 1 : 0, 0, bit & 8 ? 1 : 0, 0, bit & 4 ? 1 : 0, 0, bit & 1 ? 1 : 0];

const wangsets = SETLER.map((set) => {
  const wangtiles = [];
  if (set === 'acik') for (let c = 0; c < 4; c++) wangtiles.push({ tileid: doluId('acik', c), wangid: [1, 1, 1, 1, 1, 1, 1, 1] });
  for (let c = 0; c < ZEMIN.cesit; c++) for (let bit = 1; bit < 16; bit++) {
    wangtiles.push({ tileid: zeminId(set, bit, c), wangid: wangId(bit) });
  }
  const temsil = zeminId(set, 15, 0);
  return {
    name: set, type: 'corner', tile: temsil,
    colors: [{ name: set, color: RENK[set], probability: 1, tile: temsil }],
    wangtiles,
  };
});

// gecis karolari: type + (su kare 0 icin) kiyi animasyonu
for (const set of SETLER) {
  const kareSayisi = set === 'su' ? 3 : 1;
  for (let kare = 0; kare < kareSayisi; kare++) for (let c = 0; c < ZEMIN.cesit; c++) for (let bit = 1; bit < 16; bit++) {
    const ek = { type: set };
    if (set === 'su' && kare === 0 && bit < 15) {
      ek.animation = SU_DIZI.map((_, k) => ({ tileid: zeminId('su', bit, c, SU_DIZI[(k + 2 * c) % 6]), duration: SU_KARE_MS }));
    }
    ekle(zeminId(set, bit, c, kare), ek);
  }
}
tiles.sort((a, b) => a.id - b.id);

/* Bu setlerin yuzey maskesi (.yuzey.png) yok: yukleyici 404 yoklamasin diye acikca bildirilir. */
const YUZEYSIZ = [{ name: 'yuzey', type: 'bool', value: false }];

const zeminTsj = {
  type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'meadow_zemin',
  image: 'meadow_zemin.png', imagewidth: resim.w, imageheight: resim.h,
  tilewidth: K, tileheight: K, columns: ZEMIN.sutun, tilecount: ZEMIN.sutun * ZEMIN.satirSayisi,
  margin: 0, spacing: 0, properties: YUZEYSIZ, tiles, wangsets,
};

/* --------------------------------------------------------------- engel seti */
const ENGEL_RENK = { duvar: [200, 60, 60, 150], govde: [140, 90, 40, 150], su: [60, 120, 220, 150], alcak: [230, 200, 60, 150] };
const engelResim = new Tuval(ENGEL_TURLERI.length * K, K);
ENGEL_TURLERI.forEach((ad, i) => engelResim.kutu(i * K, 0, K, K, ENGEL_RENK[ad]));
const engelTsj = {
  type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'meadow_engel',
  image: 'meadow_engel.png', imagewidth: engelResim.w, imageheight: K,
  tilewidth: K, tileheight: K, columns: ENGEL_TURLERI.length, tilecount: ENGEL_TURLERI.length,
  margin: 0, spacing: 0, properties: YUZEYSIZ, tiles: ENGEL_TURLERI.map((type, id) => ({ id, type })),
};

/* ------------------------------------------------------------------ yaz */
if (yazilabilir(REL.zeminPng)) pngYaz(resim, path.join(ROOT, REL.zeminPng));
yazJson(REL.zeminTsj, zeminTsj);
if (yazilabilir(REL.engelPng)) pngYaz(engelResim, path.join(ROOT, REL.engelPng));
yazJson(REL.engelTsj, engelTsj);
