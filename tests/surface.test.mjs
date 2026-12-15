/**
 * YUZEY MASKESI (BLOK W3) - sunucu gerekmez.
 *
 * 1. shared/surface.js saf fonksiyonlar: palet, sinif katmanlari, yon
 *    paylari, gorus cokgeni icinde-misin testi.
 * 2. Uretici aracin ciktisi: maske uygun her sprite'in maskesi var mi,
 *    olcusu ayni mi, sadece palet renkleri mi?
 * 3. Istemci kaynak metni: maske yukleme, sinif katmanlari, kapatma dugmesi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SURFACE, SURFACE_COUNT, SURFACE_COLORS, classifyMask, splitByClass, hasFacePixels,
  directionShares, starAngles, pointInStar,
} from '../shared/surface.js';
import { visibilityPolygon } from '../shared/shadow.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};
const yakin = (a, b, e = 1e-3) => Math.abs(a - b) <= e;

console.log('=== YUZEY MASKESI (BLOK W3) ===\n');

/* ==========================================================================
 * 1) PALET VE SINIFLANDIRMA
 * ========================================================================== */
console.log('--- palet ---');
const px = (...renkler) => {
  const out = new Uint8ClampedArray(renkler.length * 4);
  renkler.forEach((c, i) => out.set(c, i * 4));
  return out;
};
const maske = px([255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255], [0, 0, 0, 0], [250, 0, 0, 255], [255, 0, 0, 128], [10, 10, 10, 255]);
const sinif = classifyMask(maske, 8);
ok('1. Kirmizi = TOP, yesil = LEFT, mavi = RIGHT, beyaz = EMIT',
  sinif[0] === SURFACE.TOP && sinif[1] === SURFACE.LEFT && sinif[2] === SURFACE.RIGHT && sinif[3] === SURFACE.EMIT);
ok('2. Saydam piksel FRONT', sinif[4] === SURFACE.FRONT);
ok('3. Yakin renk (250,0,0) FRONT - tolerans yok', sinif[5] === SURFACE.FRONT);
ok('4. Yari saydam kirmizi FRONT - alfa 255 sart', sinif[6] === SURFACE.FRONT);
ok('5. Palet disi koyu renk FRONT', sinif[7] === SURFACE.FRONT);
ok('6. Palet sabitleri tam deger', SURFACE_COLORS[SURFACE.TOP].join() === '255,0,0'
  && SURFACE_COLORS[SURFACE.EMIT].join() === '255,255,255' && SURFACE_COUNT === 5);

console.log('\n--- sinif katmanlari ---');
// 2x2 sprite: sol ust kirmizi(TOP), sag ust bos(FRONT), alt sol saydam sprite pikseli, alt sag mavi(RIGHT)
const sprite = px([10, 20, 30, 255], [40, 50, 60, 255], [0, 0, 0, 0], [70, 80, 90, 255]);
const spriteMaske = px([255, 0, 0, 255], [0, 0, 0, 0], [255, 0, 0, 255], [0, 0, 255, 255]);
const siniflar = classifyMask(spriteMaske, 4);
const ust = splitByClass(sprite, siniflar, SURFACE.TOP);
const on = splitByClass(sprite, siniflar, SURFACE.FRONT);
const sag = splitByClass(sprite, siniflar, SURFACE.RIGHT);
ok('7. TOP katmani sadece kirmizi boyali OPAK pikseli tasiyor',
  ust && ust[3] === 255 && ust[0] === 10 && ust[7] === 0 && ust[11] === 0 && ust[15] === 0);
ok('8. FRONT katmani boyanmamis pikseli tasiyor', on && on[7] === 255 && on[4] === 40 && on[3] === 0);
ok('9. RIGHT katmani alt sag pikseli tasiyor', sag && sag[15] === 255 && sag[12] === 70);
ok('10. Hic pikseli olmayan sinif null', splitByClass(sprite, siniflar, SURFACE.LEFT) === null);
ok('11. Sprite\'in saydam pikseli maskede kirmizi olsa da katmana girmez (alt sol)', ust[11] === 0);

// hasFacePixels: 4x2 seritte sol 2x2 hep TOP, sag 2x2'de bir FRONT
const serit = new Uint8ClampedArray(4 * 2 * 4).fill(255);
const seritSinif = new Uint8Array([1, 1, 1, 0, 1, 1, 1, 1]);
ok('12. Tamamen TOP olan tile yuz istemez', hasFacePixels(serit, seritSinif, 4, 0, 0, 2, 2) === false);
ok('13. Bir FRONT pikseli olan tile yuz ister', hasFacePixels(serit, seritSinif, 4, 2, 0, 2, 2) === true);
serit[3 * 4 + 3] = 0;   // o FRONT piksel saydam olsun
ok('14. FRONT ama saydam piksel sayilmaz', hasFacePixels(serit, seritSinif, 4, 2, 0, 2, 2) === false);

/* ==========================================================================
 * 2) YON PAYLARI
 * ========================================================================== */
console.log('\n--- yon paylari ---');
const L = (wx, wy, r = 100, key = 'm1') => ({ wx, wy, r, key });
let p = directionShares(0, 0, [L(0, 50)]);
ok('15. Isik ONDE (guneyde): on 1, sol 0, sag 0', yakin(p.front, 1) && p.left === 0 && p.right === 0, JSON.stringify(p));
/* YANDAN gelen isik on yuzu KARARTMAZ (kullanici: "yanlar ve onde sprite
 * onde kalmali"). Yon bilgisi kenar yuzlerinde okunur: soldan gelen isikta
 * sol kenar tam, sag kenar karanlik. */
p = directionShares(0, 0, [L(-50, 0)]);
ok('16. Isik SOLDA: sol 1, SAG 0, on yuz TAM (yandan gelen isik on yuzu karartmaz)',
  yakin(p.left, 1) && p.right === 0 && yakin(p.front, 1));
p = directionShares(0, 0, [L(50, 0)]);
ok('17. Isik SAGDA: sag 1, sol 0, on yuz tam', yakin(p.right, 1) && p.left === 0 && yakin(p.front, 1));
p = directionShares(0, 0, [L(-35, -35)]);
ok('17b. Isik ARKA-SOLDA: on yuz sonuyor ama bitmiyor, sol kenar hala parlak',
  p.front > 0.2 && p.front < 0.4 && p.left > 0.6, `on ${p.front.toFixed(2)} sol ${p.left.toFixed(2)}`);
p = directionShares(0, 0, [L(0, -50)]);
ok('18. Isik TAM ARKADA (kuzeyde): on yuz de sifir - burada kararmasi dogru',
  p.front === 0 && p.left === 0 && p.right === 0 && p.total > 0);
p = directionShares(0, 0, [L(-50, 50)]);
ok('19. Capraz on-sol: on tam, sol ~0.707', yakin(p.front, 1) && yakin(p.left, Math.SQRT1_2) && p.right === 0);
p = directionShares(0, 0, [L(0, 50, 100, 'a'), L(0, -50, 100, 'b')]);
ok('20. Iki esit isik, biri onde biri arkada: on 0.5', yakin(p.front, 0.5));
p = directionShares(0, 0, [L(0, 20, 100, 'a'), L(0, -80, 100, 'b')]);
ok('21. Yakin isik agir basar (1 - d/r): on > 0.5', p.front > 0.5, p.front.toFixed(3));
p = directionShares(0, 0, [L(0, 150, 100)]);
ok('22. Menzil disindaki isik sayilmaz', p.total === 0 && p.front === 0);
p = directionShares(0, 0, [L(0, 50)], () => false);
ok('23. Gorunmeyen isik (cokgen disi) sayilmaz', p.total === 0);
p = directionShares(0, 0, [L(0, -8, 100, 'e7')], () => false, 'e7');
ok('24. KENDI isigi (kamp atesi) gorunurluge bakmaz, her yuzu aydinlatir',
  yakin(p.front, 1) && yakin(p.left, 1) && yakin(p.right, 1));
p = directionShares(0, 0, []);
ok('25. Isik yoksa hepsi 0', p.front === 0 && p.total === 0);

/* ==========================================================================
 * 3) COKGEN ICINDE MI - gercek visibilityPolygon ile
 * ========================================================================== */
console.log('\n--- cokgen ---');
// Isik (100,100), sagda x=140..150 arasi 10 px'lik bir kutu (y 90..110)
const occ = { tile: () => false, rects: [{ id: 1, l: 140, t: 90, r: 150, b: 110 }] };
const poly = visibilityPolygon(100, 100, 80, occ);
const acilar = starAngles(poly, 100, 100);
ok('26. Aci dizisi cokgen kose sayisinda ve sirali',
  acilar.length === poly.length / 2 && [...acilar].every((a, i, arr) => i === 0 || a >= arr[i - 1]));
ok('27. Kutunun ONU (x=130) cokgen icinde', pointInStar(poly, acilar, 100, 100, 130, 100) === true);
ok('28. Kutunun ARKASI (x=170) cokgen disinda', pointInStar(poly, acilar, 100, 100, 170, 100) === false);
ok('29. Engelsiz yon (x=40) icinde, menzil disi (x=10) disinda',
  pointInStar(poly, acilar, 100, 100, 40, 100) === true && pointInStar(poly, acilar, 100, 100, 10, 100) === false);
ok('30. Kutunun disindan gecen capraz nokta icinde', pointInStar(poly, acilar, 100, 100, 160, 140) === true);
ok('31. Bos cokgen: hicbir nokta icinde degil', pointInStar(new Float32Array(0), new Float32Array(0), 0, 0, 1, 1) === false);

/* ==========================================================================
 * 4) URETILEN MASKELER - maske uygun her sprite icin var, olcusu ayni,
 *    sadece palet renkleri. Tileset: zemin TOP, duvar onu FRONT.
 * ========================================================================== */
console.log('\n--- uretilen maskeler ---');
const { decodePNG } = await import('../tools/png.js');
const SPR = path.join(ROOT, 'assets/sprites');
const nodes = oku('data/resource_nodes.json').nodes;
const stations = oku('data/stations.json').stations;
const builds = oku('data/buildables.json').objects;
const market = oku('data/market.json');
const rentals = oku('data/buildings.json');

const uygun = new Set();
for (const n of nodes) { if (n.sprite) uygun.add(n.sprite); if (n.spriteEmpty) uygun.add(n.spriteEmpty); }
for (const s of stations) if (s.sprite) uygun.add(s.sprite);
for (const b of builds) {
  if (b.kind === 'farm') continue;
  for (const f of [b.sprite, b.spriteOpen, b.spriteRuined]) if (f) uygun.add(f);
}
for (const f of Object.values(market.stall?.sprite || {})) uygun.add(f);
if (rentals.sign?.sprite) uygun.add(rentals.sign.sprite);

const paletMi = (r, g, b) => Object.values(SURFACE_COLORS).some((c) => c[0] === r && c[1] === g && c[2] === b);
const eksik = [], olcuFarkli = [], paletDisi = [];
const toplamSinif = new Uint32Array(SURFACE_COUNT);
for (const rel of uygun) {
  const mrel = rel.replace(/\.png$/, '.yuzey.png');
  const mabs = path.join(SPR, mrel);
  if (!fs.existsSync(mabs)) { eksik.push(rel); continue; }
  const s = decodePNG(fs.readFileSync(path.join(SPR, rel)));
  const m = decodePNG(fs.readFileSync(mabs));
  if (s.width !== m.width || s.height !== m.height) { olcuFarkli.push(`${rel} ${s.width}x${s.height} vs ${m.width}x${m.height}`); continue; }
  for (let i = 0; i < m.width * m.height; i++) {
    const o = i * 4;
    if (m.rgba[o + 3] === 0) continue;
    if (m.rgba[o + 3] !== 255 || !paletMi(m.rgba[o], m.rgba[o + 1], m.rgba[o + 2])) { paletDisi.push(rel); break; }
  }
  const cls = classifyMask(m.rgba, m.width * m.height);
  for (let i = 0; i < cls.length; i++) if (s.rgba[i * 4 + 3]) toplamSinif[cls[i]]++;
}
ok('32. Maske uygun her sprite\'in yuzey maskesi var', eksik.length === 0, eksik.join(', '));
ok('33. Her maske sprite\'iyla ayni olcude', olcuFarkli.length === 0, olcuFarkli.join(', '));
ok('34. Maskelerde sadece palet renkleri (tam deger, alfa 255)', paletDisi.length === 0, paletDisi.join(', '));
ok('35. Uretilen maskelerde dort yuz sinifi da kullaniliyor',
  toplamSinif[SURFACE.TOP] > 0 && toplamSinif[SURFACE.LEFT] > 0 && toplamSinif[SURFACE.RIGHT] > 0 && toplamSinif[SURFACE.EMIT] > 0,
  `on ${toplamSinif[0]} ust ${toplamSinif[1]} sol ${toplamSinif[2]} sag ${toplamSinif[3]} isik ${toplamSinif[4]}`);

// Mesale diregi: alev EMIT, direk FRONT. Mese: tepe TOP, govde FRONT.
const sinifSay = (rel) => {
  const s = decodePNG(fs.readFileSync(path.join(SPR, rel)));
  const m = decodePNG(fs.readFileSync(path.join(SPR, rel.replace(/\.png$/, '.yuzey.png'))));
  const cls = classifyMask(m.rgba, m.width * m.height);
  const say = new Uint32Array(SURFACE_COUNT);
  for (let i = 0; i < cls.length; i++) if (s.rgba[i * 4 + 3]) say[cls[i]]++;
  return say;
};
const direk = sinifSay('resources/torch_post.png');
ok('36. Mesale diregi: alev kendi isigi (EMIT), direk on yuz', direk[SURFACE.EMIT] > 0 && direk[SURFACE.FRONT] > 0);
const mese = sinifSay('resources/tree_oak.png');
ok('37. Mese: tepe TOP, kenarlar LEFT/RIGHT, govde FRONT',
  mese[SURFACE.TOP] > 0 && mese[SURFACE.LEFT] > 0 && mese[SURFACE.RIGHT] > 0 && mese[SURFACE.FRONT] > 0);
const kutuk = sinifSay('resources/tree_oak_stump.png');
ok('38. Kutuk (alcak): tamamen TOP - zemin gibi aydinlanir', kutuk[SURFACE.TOP] > 0 && kutuk[SURFACE.FRONT] === 0 && kutuk[SURFACE.LEFT] === 0);

// Tileset
const { TILE_NAMES, TILESET_COLUMNS, TILE_SIZE, tileIsFace } = await import('../shared/tiles.js');
const tsAbs = path.join(ROOT, 'assets/tilesets/crocus_terrain.png');
const tsMaskAbs = path.join(ROOT, 'assets/tilesets/crocus_terrain.yuzey.png');
ok('39. Tileset maskesi var', fs.existsSync(tsMaskAbs));
if (fs.existsSync(tsMaskAbs)) {
  const ts = decodePNG(fs.readFileSync(tsAbs)), tm = decodePNG(fs.readFileSync(tsMaskAbs));
  ok('40. Tileset maskesi ayni olcude', ts.width === tm.width && ts.height === tm.height);
  const cls = classifyMask(tm.rgba, tm.width * tm.height);
  const yuzIster = (name) => {
    const i = TILE_NAMES.indexOf(name);
    return hasFacePixels(ts.rgba, cls, ts.width, (i % TILESET_COLUMNS) * TILE_SIZE, Math.floor(i / TILESET_COLUMNS) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
  };
  ok('41. Duvar onu (wall_stone), ucurum yuzu, cit yuz istiyor',
    yuzIster('wall_stone') && yuzIster('cliff_face') && yuzIster('fence_h') && yuzIster('fence_v'));
  ok('42. Cimen, su, cati, duvar ustu yuz istemiyor (TOP)',
    !yuzIster('grass') && !yuzIster('water') && !yuzIster('roof_red') && !yuzIster('wall_stone_top') && !yuzIster('cliff_top'));
  const uyumsuz = TILE_NAMES.filter((n) => n !== 'void' && yuzIster(n) !== tileIsFace(n));
  ok('43. Tileset maskesi isim listesiyle (tileIsFace) birebir uyumlu', uyumsuz.length === 0, uyumsuz.join(', '));
}

/* ==========================================================================
 * 5) ISTEMCI - kaynak metin (tarayici yok)
 * ========================================================================== */
console.log('\n--- istemci ---');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const a = src('client/js/assets.js'), mn = src('client/js/main.js');
const maskeListesi = a.slice(a.indexOf('export function buildMaskManifest()'), a.indexOf('export async function loadSurfaceMasks('));
ok('44. assets: maske sadece uygun sprite\'lar icin araniyor (node, istasyon, yapi, stant, tabela; karakter/canli degil)',
  maskeListesi.length > 0 && maskeListesi.includes("b.kind === 'farm'") && maskeListesi.includes('Data.stallDef?.sprite')
  && maskeListesi.includes('Data.rentSign?.sprite') && !maskeListesi.includes('PATHS.character(') && !maskeListesi.includes('Data.mobs'));
ok('45. assets: maske URL\'si X.png -> X.yuzey.png', a.includes(".replace(/\\.png$/, '.yuzey.png')"));
ok('46. assets: maskesi olmayan sprite hata degil, tek satir bilgi',
  a.includes('console.info(') && a.includes('export async function loadSurfaceMasks('));
ok('47. assets: sinif katmanlari shared/surface.js ile kesiliyor',
  a.includes("from '/shared/surface.js'") && a.includes('classifyMask(') && a.includes('splitByClass('));
ok('48. assets: olcusu uymayan maske yok sayiliyor (uyari)',
  a.includes('mask.width === image.width && mask.height === image.height') && a.includes('mask && !uyumlu') && a.includes('console.warn('));
ok('49. main: maskeler gorsellerden sonra yukleniyor',
  mn.includes('await loadImages(buildImageManifest(APPEARANCE_OPTIONS));') && mn.includes('await loadSurfaceMasks(buildMaskManifest());'));
const lightsJson = oku('data/lights.json');
ok('50. lights.json: surfaces ayari (enabled, wrap, topFade)',
  !!lightsJson.surfaces && typeof lightsJson.surfaces.enabled === 'boolean'
  && lightsJson.surfaces.wrap >= 0 && lightsJson.surfaces.wrap <= 1 && lightsJson.surfaces.topFade > 0);

const t = src('client/js/render/tilemap.js');
ok('51. tilemap: tileset maskesi deneniyor, yoksa isim listesi (tileIsFace) devrede',
  t.includes("'.yuzey.png'") && t.includes('ts.surface') && t.includes('tileIsFace(') && t.includes('needsFace'));
ok('52. tilemap: dizi tabani _tileNeedsFace ile',
  t.includes('_tileNeedsFace(tx, ty) {') && t.includes('const yuz = (tx, ty) => this._tileNeedsFace(tx, ty);'));
ok('53. tilemap: drawTileTo sinif alip o katmandan ciziyor, yuz istemeyen tile hic cizilmiyor',
  t.includes('drawTileTo(ctx, tx, ty, dx, dy, cls = null)') && t.includes('ts.surface.layers[cls]') && t.includes('needsFace[local]'));

const r = src('client/js/render/renderer.js');
const govde = r.slice(r.indexOf('  _drawLitFaces('), r.indexOf('  /**\n   * Bir sprite\'in yuz paylari'));
/* SILUET ve YUZ AYRI KATMAN OLMAK ZORUNDA: aydinlik bir yuz saydamdir ve
 * saydamlik maskede delik acamaz. Tek katmana indirildiginde isigin tam
 * onundeki sprite zifiri kaliyordu (kullanici bildirdi). */
ok('54. renderer: siluet ve yuz ayri sayfada, EMIT sadece maskeyi deliyor',
  govde.includes('sayfa.sil.g') && govde.includes('sayfa.yuz.g') && govde.includes('p.c === SURFACE.EMIT) continue;')
  && govde.includes('kopya(yuz, p, HAZIR.ISIK)'));
ok('54b. Maskedeki delik SILUETTEN aciliyor, yuzden degil',
  govde.indexOf("lc.globalCompositeOperation = 'destination-out'") > 0
  && govde.indexOf("lc.globalCompositeOperation = 'destination-out'") < govde.indexOf('lc.drawImage(sayfa.sil.cv')
  && govde.indexOf('lc.drawImage(sayfa.sil.cv') < govde.indexOf('lc.drawImage(sayfa.yuz.cv'));
ok('55. renderer: pay = wrap + (1-wrap) * yon payi; surfaces.enabled=false -> her sey FRONT pay 1',
  r.includes('sarma + (1 - sarma) * s.front') && govde.includes('ayar.enabled !== false') && govde.includes('yonlu ? this._spriteFileOf(it.e) : null'));
ok('56. renderer: TOP yukseldikce soner (topFade), digerlerinde W2 tepe kararmasi kalir',
  govde.includes('ustSolma') && govde.includes('YUZ_TEPE_KARARMA'));
ok('57. renderer: gorunurluk isigin cokgeninden (pointInStar), aci dizisi isik basina bir kere',
  r.includes('pointInStar(') && r.includes('golge.acilar ||') && r.includes('L.golge = this._punchLight('));
ok('58. renderer: maskesiz sprite W2 gibi - _drawEntity ile FRONT, pay 1',
  govde.includes('this._drawEntity(sil, it, timeMs)') && govde.includes('c: SURFACE.FRONT, pay: 1'));
/* Kullanici bildirdi: karakterin arkasindaki DUVARDA sprite karesi boyunda
 * soluk bir kutu kaliyordu. Sebep: serit ortak katmanda kirpiliyordu, yani
 * bir sprite'in dikdortgeni komsusunun piksellerine tasiyordu. Her sprite
 * artik ortak sayfada KENDI hucresinde durur ve butun sayfa siluetlere
 * hapsedilir ('destination-in'). Piksel denetimi: tests/yuz-hizi.test.mjs. */
ok('58b. Her sprite kendi alfasina hapsediliyor - komsu duvarin uzerine tasmiyor',
  govde.includes("yuz.globalCompositeOperation = 'destination-in';\n    yuz.drawImage(sayfa.sil.cv")
  && govde.includes('sayfa.yerlestir(P)'));
ok('58c. Onde duran sprite arkasindakinin yuzunu eziyor (destination-out)',
  govde.includes('for (const kat of katlar('));
ok('59. renderer: kendi isigi olan sprite (kamp atesi) kendi yuzunu karartmiyor',
  govde.includes('`e${it.e.id}`'));

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
