/**
 * KALABALIKTA CIZIM (client/js/render). Sunucu gerekmez.
 *
 * KUSUR: 100 oyunculu meydanda FPS gunduz 59, yagmurda 26, gece 25. Her karakter karede 6 katman resmi,
 * ismi her karede yeniden yaziliyordu; gunduz yagmuru (isik 0.92) de gecenin butun isik isini calistiriyordu.
 * Sure makineye gore degisir, SAYI degismez: burada sayi olculur, goruntu piksel piksel karsilastirilir.
 *
 *   1.x  onbellek ve karakter sayfasi: katmanlar bir kez birlesir, sonra kare basina tek cizim
 *   2.x  isim etiketi bir kez yazilir, sonra kopyalanir
 *   3.x  hafif karanlikta (disarida) isik delikleri, yuz isigi ve parlama calismaz; gece ve ic mekan ayni
 */
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c); },
});

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== KALABALIKTA CIZIM ===\n');

const { Tuval, RESIM, SAYAC } = await import('./_sahte-tuval.mjs');
const { Renderer } = await import('../client/js/render/renderer.js');
const { drawCharacter, karakterSayfasi } = await import('../client/js/render/sprites.js');
const { Onbellek } = await import('../client/js/render/onbellek.js');
const { geceGucu } = await import('../client/js/canli/gece.js');
const { Data, PATHS, loadImages } = await import('../client/js/assets.js');
const { ENTITY } = await import('../shared/constants.js');
const { NESNE } = await import('../shared/nesne.js');
Data.lights = { shadows: true, surfaces: { enabled: true }, types: [] };

/* --- Sahte karakter katmanlari: 4 x 4 kare, kare K px; her karenin deseni ayri --------------------- */
const K = 8;
const katman = (ad, renk, ciz, k = K) => {
  const cv = new Tuval(); cv.width = cv.height = k * 4; const g = cv.getContext('2d'); g.fillStyle = renk;
  for (let s = 0; s < 4; s++) for (let y = 0; y < 4; y++) ciz(g, s * k, y * k, s + y * 4);
  RESIM.set(`${ad}.png`, cv); return ad;
};
katman('beden', 'rgb(230, 180, 140)', (g, x, y, n) => g.fillRect(x + 2, y + 1, 4, 5 + n % 3));
katman('gomlek', 'rgb(60, 90, 200)', (g, x, y, n) => g.fillRect(x + 1 + n % 2, y + 3, 4, 3));
katman('pelerin', 'rgba(20, 200, 90, 0.5)', (g, x, y) => g.fillRect(x, y + 2, 5, 4));     // yari saydam
katman('sapka', 'rgb(200, 30, 30)', (g, x, y, n) => g.fillRect(x + 2, y, 3 + n % 2, 2));
katman('dev', 'rgb(9, 9, 9)', (g, x, y) => g.fillRect(x, y, 3, 3), 16);                   // baska olcude
const LY = ['beden', 'gomlek', 'pelerin', 'sapka'];
await loadImages(LY.map(PATHS.character));

const yuzey = (w = 24, h = 24, renk = null) => { const cv = new Tuval(); cv.width = w; cv.height = h; const g = cv.getContext('2d'); if (renk) { g.fillStyle = renk; g.fillRect(0, 0, w, h); } return { cv, g }; };
const enFark = (a, b) => a.px.reduce((m, v, i) => Math.max(m, Math.abs(v - b.px[i])), 0);
/** Eski yol: katman katman. */
const katmanKatman = (g, ly, yon, kare, x, y) => { for (const ad of ly) { const im = RESIM.get(`${ad}.png`), w = im.width / 4; g.drawImage(im, kare * w, yon * w, w, w, Math.round(x - w / 2), Math.round(y - w), w, w); } };

console.log('--- 1) karakter sayfasi ---');
{
  const O = new Onbellek(3), uret = (k) => () => ({ k }), a = O.al('a', uret('a')); O.al('b', uret('b')); O.al('c', uret('c'));
  ok('1.1 onbellek ayni anahtarda ayni nesneyi verir', O.al('a', () => { throw new Error('yeniden uretildi'); }) === a);
  O.al('d', uret('d')); let yeni = 0;
  ok('1.2 dolunca en uzun suredir kullanilmayan duser, kullanilan kalir', O.al('a', () => { yeni++; }) === a && yeni === 0 && O.al('b', () => { yeni++; return 1; }) === 1 && yeni === 1);
  let n = 0; const P = new Onbellek(3); for (let i = 0; i < 2; i++) P.al('bos', () => { n++; return null; });
  ok('1.3 "uretilemedi" (null) da saklanir: her karede yeniden denenmez', n === 1);
}
{
  const h = yuzey(); drawCharacter(h.g, LY, 0, 0, 12, 20); SAYAC.cagri = 0;
  for (let i = 0; i < 100; i++) drawCharacter(h.g, [...LY], i % 4, i % 4, 12, 20);
  ok('1.4 dort katmanli karakter kare basina TEK cizim', SAYAC.cagri === 100, `100 karakter, ${SAYAC.cagri} cizim`);
  const kotu = [];
  for (const zemin of [null, 'rgb(90, 140, 70)']) for (let yon = 0; yon < 4; yon++) for (let kare = 0; kare < 4; kare++) {
    const a = yuzey(24, 24, zemin), b = yuzey(24, 24, zemin); drawCharacter(a.g, LY, yon, kare, 12.4, 19.6); katmanKatman(b.g, LY, yon, kare, 12.4, 19.6);
    if (enFark(a.cv, b.cv) > 1e-5 || !a.cv.px.some((v) => v > 0)) kotu.push(`${yon}/${kare}`);
  }
  ok('1.5 goruntu katman katman cizimle ayni: 4 yon x 4 kare, yari saydam katman dahil', kotu.length === 0, kotu.join(' '));
  ok('1.6 ayni giyim ayni sayfayi paylasir, kiyafet degisince baska sayfa', karakterSayfasi(LY) === karakterSayfasi([...LY]) && karakterSayfasi(LY) !== karakterSayfasi(LY.slice(0, 3)));
}
{
  // Resmi henuz olmayan katman: kalanlar gorunur; resim sonradan yuklenince karakter de yenilenir
  const ly = ['beden', 'kemer'], bak = () => { const a = yuzey(); drawCharacter(a.g, ly, 1, 2, 12, 20); return a.cv; }, b1 = yuzey(); katmanKatman(b1.g, ['beden'], 1, 2, 12, 20);
  const once = enFark(bak(), b1.cv) < 1e-5;
  katman('kemer', 'rgb(250, 250, 0)', (g, x, y) => g.fillRect(x + 1, y + 4, 6, 1)); await loadImages([PATHS.character('kemer')]);
  const b2 = yuzey(); katmanKatman(b2.g, ly, 1, 2, 12, 20);
  ok('1.7 eksik resim digerlerini gizlemez; sonradan yuklenince gorunur', once && enFark(bak(), b2.cv) < 1e-5);
  await loadImages([PATHS.character('dev')]);
  const c = yuzey(), d = yuzey(); drawCharacter(c.g, ['beden', 'dev'], 1, 1, 12, 20); katmanKatman(d.g, ['beden', 'dev'], 1, 1, 12, 20);
  ok('1.8 olcusu farkli katman: eski yolla cizilir, goruntu bozulmaz', karakterSayfasi(['beden', 'dev']) === null && enFark(c.cv, d.cv) < 1e-5);
  ok('1.9 hicbir katmani olmayan karakter hata vermez', (() => { const a = yuzey(); drawCharacter(a.g, ['yok'], 0, 0, 12, 20); return !a.cv.px.some((v) => v > 0); })());
}

/* --- Yuz isigi gecisinde karakter ------------------------------------------------------------------ */
const RENK = [10, 16, 40];
const oyuncu = (id, sx, sy, ek = {}) => ({ sx, sy, wx: sx, wy: sy, e: { id, t: ENTITY.PLAYER, f: id % 4, m: 1, ly: LY, animOffset: id * 137, rx: sx, ry: sy, ...ek } });
function yuzGecisi(list, { eskiYol = false } = {}) {
  // Karanlik satir satir degisir: yoksa yuz ile arkasi ayni tonda kalir, siluetin yanlis karesi bile fark etmez
  const { cv, g } = yuzey(120, 80);
  for (let y = 0; y < 80; y++) { g.fillStyle = `rgba(${RENK}, ${((y * 7) % 10) / 10})`; g.fillRect(0, y, 120, 1); }
  const R = Object.assign(Object.create(Renderer.prototype), { lightCanvas: cv, lightCtx: g, cam: { x: 0, y: 0, w: 120, h: 80 }, tilemap: null, _npcYon: new Map(), world: { currentTint: () => RENK, _collisionBoxOf: () => null } });
  if (eskiYol) { const asil = R._karakterHali; R._drawEntity = function (c, it, t) { const h = asil.call(this, it, t); katmanKatman(c, h.ly, h.yon, h.kare, it.sx, it.sy); }; R._karakterHali = () => null; }
  SAYAC.cagri = 0; R._drawLitFaces(g, list, 5000); return { cv, cagri: SAYAC.cagri };
}
{
  const list = Array.from({ length: 40 }, (_, i) => oyuncu(i + 1, 6 + (i * 13) % 108, 12 + (i * 7) % 64, i % 5 ? {} : { t: ENTITY.NPC })).sort((a, b) => a.sy - b.sy);
  const yeni = yuzGecisi(list), eski = yuzGecisi(list, { eskiYol: true });
  ok('1.10 gece yuz isigi: birlesik sayfayla maske eskisiyle birebir ayni', enFark(yeni.cv, eski.cv) < 1e-5 && yeni.cv.px.some((v) => v > 0), `en buyuk fark ${enFark(yeni.cv, eski.cv)}`);
  const kisi = (yuzGecisi(list).cagri - yuzGecisi(list.slice(0, 10)).cagri) / 30;
  ok('1.11 gecede karakter basina 4 cizim (siluet, serit, iki maske kopyasi)', kisi <= 4, `${kisi}`);
}

console.log('\n--- 2) isim etiketi ---');
{
  const yap = (dpr) => { const { cv, g } = yuzey(400, 100); return { cv, g, R: Object.assign(Object.create(Renderer.prototype), { dpr }) }; };
  const { cv, g, R } = yap(1), basilan = []; const asil = g.drawImage; g.drawImage = function (im, dx, dy) { basilan.push({ im, dx, dy, ox: this.ox }); return asil.call(this, im, dx, dy); };
  SAYAC.yazi = 0; for (let t = 0; t < 10; t++) for (let i = 0; i < 20; i++) R._etiketYaz(g, `Oyuncu${i}`, '#fff', 100 + t, 50);
  ok('2.1 20 isim 10 karede 20 kez yazilir (200 degil)', SAYAC.yazi === 20 && basilan.length === 200 && !cv.yazilar, `${SAYAC.yazi} yazi, ${basilan.length} kopya`);
  R._etiketYaz(g, 'Oyuncu0', '#f00', 100, 50); R._etiketYaz(g, 'Oyuncu0', '#fff', 100, 50);
  ok('2.2 renk degisince yeni yazi, eskisi durur', SAYAC.yazi === 21 && basilan.at(-1).im === basilan[0].im && basilan.at(-2).im !== basilan[0].im);
  const hata = [];
  for (const dpr of [1, 1.25, 1.5, 2]) {
    const s = yap(dpr), log = []; s.g.drawImage = function (im, dx, dy) { log.push({ im, dx, dy, ox: this.ox }); };
    s.R._etiketYaz(s.g, 'Komşu', '#fff', 80.3, 40.7);
    const { im, dx, dy } = log[0], y = im.yazilar[0];
    if (Math.abs(dx + y.x - 80.3 * dpr) > 1 || Math.abs(dy + y.y - 40.7 * dpr) > 1) hata.push(`${dpr}: yer ${dx + y.x}, ${dy + y.y}`);
    if (!Number.isInteger(dx) || !Number.isInteger(dy)) hata.push(`${dpr}: tam piksel degil`);                  // kesirli yer yaziyi bulandirir
    if (im.width < ('Komşu'.length * 6 + 3) * dpr) hata.push(`${dpr}: yazi sigmaz (${im.width})`);
  }
  ok('2.3 yazi dogru yerde, tam cihaz pikselinde, kirpilmadan (dpr 1, 1.25, 1.5, 2)', hata.length === 0, hata.join(' | '));
  const s = yap(1.5); let son = null; s.g.setTransform = function (a) { son = a; }; s.g.drawImage = () => {}; s.R._etiketYaz(s.g, 'Oyuncu0', '#fff', 1, 1);
  ok('2.4 cagiranin olcegi (dpr) geri konur', son === 1.5);
}

console.log('\n--- 3) hafif karanlik ---');
{
  const g = [1, 0.98, 0.92, 0.86, 0.85].map((v) => geceGucu(v)), dizi = Array.from({ length: 101 }, (_, i) => geceGucu(1 - i / 100));
  ok('3.1 gunduz yagmuru (0.92) ve sisinde (0.86) 0; 0.75 ve altinda 1', g.every((v) => v === 0) && Math.abs(geceGucu(0.75) - 1) < 1e-9 && geceGucu(0.1) === 1, g.join(' '));
  ok('3.2 arada basamaksiz artar (ziplama yok)', dizi.every((v, i) => !i || (v >= dizi[i - 1] && v - dizi[i - 1] <= 0.11)));
}
/** Gercek _drawLight; alt adimlar yalniz sayilir. */
function isikKaresi(isik, indoor = false) {
  const { cv, g } = yuzey(64, 36), ana = yuzey(64, 36, 'rgb(255, 255, 255)'), is = { delik: 0, yuz: [], havuz: 0 };
  g.createRadialGradient = () => ({ addColorStop() {}, toString: () => 'rgba(0, 0, 0, 0)' });
  const R = Object.assign(Object.create(Renderer.prototype), {
    ctx: ana.g, lightCanvas: cv, lightCtx: g, cam: { x: 0, y: 0, w: 64, h: 36 }, fires: [], _local: { renderX: () => 0, renderY: () => 0 },
    world: { indoor, currentLight: () => isik, currentTint: () => RENK, weatherMix: () => null, entities: new Map(), sceneId: 'a', selfId: 1 },
    _mapLights: () => [{ id: 1, x: 30, y: 20, radius: 20 }], _punchLight(lc) { is.delik++; is.bant = lc.globalAlpha; }, _drawLitFaces(lc, l, t, guc) { is.yuz.push(guc ?? 1); }, _delikleriAc() { is.havuz++; },
  });
  R._drawLight([], 1000); return { ...is, beyaz: ana.cv.px[(18 * 64 + 32) * 4] };
}
{
  const y = isikKaresi(0.92), s = isikKaresi(0.86), f = isikKaresi(0.7), gece = isikKaresi(0.1);
  ok('3.3 gunduz yagmur ve siste isik deligi, yuz isigi, kapi havuzu yok', [y, s].every((k) => k.delik === 0 && k.yuz.length === 0 && k.havuz === 0), JSON.stringify(y));
  ok('3.4 hava yine de kararir: perde durur', y.beyaz < 0.95 && y.beyaz > 0.9 && s.beyaz < y.beyaz, `yagmur ${y.beyaz.toFixed(3)}, sis ${s.beyaz.toFixed(3)}`);
  ok('3.5 gunduz firtinasi ve gece tam calisir', [f, gece].every((k) => k.delik === 1 && k.yuz.join() === '1' && k.havuz === 1 && Math.abs(k.bant - gece.bant) < 1e-9), JSON.stringify(f));
  const ic = isikKaresi(0.82, true), alaca = isikKaresi(0.8);
  ok('3.6 ic mekan (isik 0.82) degismez: ocak ve lamba ayni', ic.delik === 1 && ic.yuz.join() === '1' && ic.havuz === 1 && Math.abs(ic.bant - gece.bant) < 1e-9, JSON.stringify(ic));
  ok('3.7 alacakaranlikta isik ve yuz ayni gucle yavas gelir', Math.abs(alaca.yuz[0] - 0.5) < 1e-9 && Math.abs(alaca.bant - gece.bant / 2) < 1e-9, JSON.stringify(alaca));
}
{
  const bak = (isik, indoor = false) => {
    let n = 0; const ctx = new Proxy({}, { get: (_, k) => (k === 'drawImage' ? () => { n++; } : () => {}), set: () => true });
    const R = Object.assign(Object.create(Renderer.prototype), { ctx, cam: { x: 0, y: 0, w: 64, h: 36 }, canli: null, world: { indoor, currentLight: () => isik }, _isikParca: {}, _emitNoktalari: () => { n++; return []; } });
    R._drawParilti([{ e: { t: NESNE, n: {} } }], 1000); return n;
  };
  ok('3.8 pencere ve fener parlamasi da gunduz yagmurda hesaplanmaz; gece ve ic mekanda var', bak(0.92) === 0 && bak(0.86) === 0 && bak(0.1) === 1 && bak(0.82, true) === 1);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
