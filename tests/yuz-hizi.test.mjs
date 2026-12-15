/**
 * ON YUZ ISIGININ HIZI (renderer._drawLitFaces, client/js/render/yuzSayfasi.js). Sunucu gerekmez.
 *
 * KUSUR: gece, yagmurda ve siste FPS 200'den 5-30'a dusuyordu. Her sprite'in her yuzu ayni kucuk
 * tuvale cizilip HEMEN oradan kopyalaniyordu. Az once degismis bir tuvali kaynak yapmak ("kirli
 * okuma") tarayiciya o ana kadarki cizimi bitirtir: cagri basina 300-400 us, karede ~480 kere.
 * Degismemis kaynaktan kopya 5-15 us. Sure makineye gore degisir, SAYI degismez: burada sayi olculur.
 *
 *   1.x  kirli okuma sayisi sprite sayisiyla ARTMAZ; sprite basina cizim cagrisi sinirli
 *   2.x  goruntu: piksel hesaplayan sahte tuvalde sonuc dogru (siluet deler, serit tasmaz, onde duran
 *        ezer, sayfa buyuse de ayni goruntu)
 *   3.x  yuzey maskeli sprite: her sinif kendi karanligini alir, tek hucrede
 */
import fs from 'node:fs';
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
console.log('=== ON YUZ ISIGININ HIZI ===\n');

/* --- Piksel hesaplayan sahte tuval ------------------------------------------
 * Yalniz _drawLitFaces'in kullandigi islemler: en yakin komsu drawImage, fillRect, clearRect,
 * kaydirma, dikdortgen kirpma ve bes bilesim kipi. Renkler onceden carpilmis (premultiplied) 0..1. */
let kirli = 0, cagri = 0;
const KIP = {
  'source-over': (sa, da) => [1, 1 - sa], 'destination-out': (sa) => [0, 1 - sa], 'source-in': (sa, da) => [da, 0],
  'source-atop': (sa, da) => [da, 1 - sa], 'destination-in': (sa) => [0, sa],
};
const SINIRSIZ = new Set(['source-in', 'destination-in']);     // kaynagin disini da temizler (kirpma icinde)
class Tuval {
  constructor() { this._w = 0; this._h = 0; this.px = new Float32Array(0); this.okundu = true; }
  get width() { return this._w; } set width(v) { this._w = v; this._yeni(); }
  get height() { return this._h; } set height(v) { this._h = v; this._yeni(); }
  _yeni() { this.px = new Float32Array(this._w * this._h * 4); this.okundu = true; if (this.g) this.g._sifirla(); }
  getContext() { return this.g ||= new Baglam(this); }
}
class Baglam {
  constructor(cv) { this.canvas = cv; this._sifirla(); }
  _sifirla() { Object.assign(this, { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000', imageSmoothingEnabled: true, ox: 0, oy: 0, kirp: null, ters: false, yigin: [] }); }
  setTransform(a, b, c, d, e, f) { this.ox = e; this.oy = f; }
  translate(x, y) { this.ox += x; this.oy += y; }
  save() { this.yigin.push([this.globalAlpha, this.globalCompositeOperation, this.fillStyle, this.ox, this.oy, this.kirp, this.ters]); }
  restore() { const y = this.yigin.pop(); if (y) [this.globalAlpha, this.globalCompositeOperation, this.fillStyle, this.ox, this.oy, this.kirp, this.ters] = y; }
  beginPath() { this._yol = null; } rect(x, y, w, h) { this._yol = [x + this.ox, y + this.oy, x + this.ox + w, y + this.oy + h]; }
  clip() { const [a, b, c, d] = this._yol, k = this.kirp ?? [-1e9, -1e9, 1e9, 1e9]; this.kirp = [Math.max(a, k[0]), Math.max(b, k[1]), Math.min(c, k[2]), Math.min(d, k[3])]; }
  /** renk(x, y) -> [r, g, b, a] (premultiplied) ya da kaynagin disindaysa null. */
  _bas(x0, y0, x1, y1, renk) {
    const cv = this.canvas, f = KIP[this.globalCompositeOperation]; if (!f) throw new Error(`kip yok: ${this.globalCompositeOperation}`);
    const k = this.kirp ?? [0, 0, cv.width, cv.height], genis = SINIRSIZ.has(this.globalCompositeOperation);
    const a = Math.max(0, k[0], genis ? 0 : x0), b = Math.max(0, k[1], genis ? 0 : y0), c = Math.min(cv.width, k[2], genis ? 1e9 : x1), d = Math.min(cv.height, k[3], genis ? 1e9 : y1);
    for (let y = b; y < d; y++) for (let x = a; x < c; x++) {
      const i = (y * cv.width + x) * 4, ic = x >= x0 && x < x1 && y >= y0 && y < y1, s = (ic && renk(x, y)) || [0, 0, 0, 0], al = this.globalAlpha;
      const [fs_, fd] = f(s[3] * al, cv.px[i + 3]);
      for (let n = 0; n < 4; n++) cv.px[i + n] = s[n] * al * fs_ + cv.px[i + n] * fd;
    }
    cv.okundu = false;
  }
  clearRect(x, y, w, h) {
    const cv = this.canvas; x += this.ox; y += this.oy;
    for (let j = Math.max(0, y); j < Math.min(cv.height, y + h); j++) cv.px.fill(0, (j * cv.width + Math.max(0, x)) * 4, (j * cv.width + Math.min(cv.width, x + w)) * 4);
    cv.okundu = false;
  }
  fillRect(x, y, w, h) {
    const m = /rgba?\(([^)]+)\)/.exec(this.fillStyle), v = m ? m[1].split(',').map(Number) : [0, 0, 0], a = v[3] ?? 1, r = [v[0] / 255 * a, v[1] / 255 * a, v[2] / 255 * a, a];
    this._bas(x + this.ox, y + this.oy, x + this.ox + w, y + this.oy + h, () => r);
  }
  getImageData(x, y, w, h) {
    const d = new Uint8ClampedArray(w * h * 4), p = this.canvas.px;
    for (let i = 0; i < w * h; i++) { const o = ((y + Math.floor(i / w)) * this.canvas.width + x + i % w) * 4, a = p[o + 3]; d[i * 4 + 3] = a * 255; if (a) for (let n = 0; n < 3; n++) d[i * 4 + n] = p[o + n] / a * 255; }
    return { data: d, width: w, height: h };
  }
  putImageData(im, x, y) {
    const p = this.canvas.px;
    for (let i = 0; i < im.width * im.height; i++) { const o = ((y + Math.floor(i / im.width)) * this.canvas.width + x + i % im.width) * 4, a = im.data[i * 4 + 3] / 255; p[o + 3] = a; for (let n = 0; n < 3; n++) p[o + n] = im.data[i * 4 + n] / 255 * a; }
    this.canvas.okundu = false;
  }
  scale(x) { this.ters = x < 0; }
  createLinearGradient() { return { addColorStop() {}, toString: () => 'rgba(0,0,0,0)' }; }
  drawImage(im, ...a) {
    cagri++;
    const [sx, sy, sw, sh, dx, dy, dw, dh] = a.length === 2 ? [0, 0, im.width, im.height, a[0], a[1], im.width, im.height] : a;
    if (im instanceof Tuval && !im.okundu) { kirli++; im.okundu = true; }
    const ters = this.ters, X = ters ? this.ox - dx - dw : dx + this.ox, Y = dy + this.oy, kaynak = im.px, W = im.width, H = im.height;
    this._bas(X, Y, X + dw, Y + dh, (x, y) => {
      const u = Math.floor(sx + (ters ? dw - (x - X + 0.5) : x - X + 0.5) * sw / dw), v = Math.floor(sy + (y - Y + 0.5) * sh / dh);
      if (u < 0 || v < 0 || u >= W || v >= H) return null;
      const i = (v * W + u) * 4; return [kaynak[i], kaynak[i + 1], kaynak[i + 2], kaynak[i + 3]];
    });
  }
}
globalThis.document = { createElement: () => new Tuval() };
globalThis.devicePixelRatio = 1;
globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h ?? d.length / 4 / w; } };
/** Sahte resimler: adres -> tuval. Olmayan adres yuklenemez (onerror), gercekte oldugu gibi. */
const RESIM = new Map();
globalThis.Image = class extends Tuval {
  set src(v) {
    const r = [...RESIM].find(([ad]) => String(v).split('?')[0].endsWith(ad))?.[1];
    queueMicrotask(() => { if (!r) return this.onerror?.(new Error(`yok: ${v}`)); this.width = r.width; this.height = r.height; this.px.set(r.px); this.onload?.(); });
  }
};
const { Renderer } = await import('../client/js/render/renderer.js');
const { Data, PATHS, loadImages, loadSurfaceMasks } = await import('../client/js/assets.js');
const { ENTITY } = await import('../shared/constants.js');
Data.lights = { shadows: true, surfaces: { enabled: true, wrap: 0.35, topFade: 24 } };

/* --- Sahne: W x H isik maskesi; solda karanlik (alfa 0.8), `acik` sutunundan saga aydinlik ------- */
const RENK = [10, 16, 40], KARANLIK = 0.8;
/** Sprite'lar: w x h dolu dikdortgen, icinde `delik` sutunu saydam. sx, sy = ayak (alt orta). */
const sprite = (id, sx, sy, w = 8, h = 12, delik = -1) => ({ sx, sy, wx: sx, wy: sy, e: { id, t: ENTITY.PLAYER, w, h, delik } });
function ciz(list, { W = 120, H = 80, acik = 60, yuzler = [], dosya = null, pay = null } = {}) {
  const isik = new Tuval(); isik.width = W; isik.height = H; const lc = isik.getContext('2d');
  lc.fillStyle = `rgba(${RENK}, ${KARANLIK})`; lc.fillRect(0, 0, W, H); lc.clearRect(acik, 0, W - acik, H);
  const R = Object.assign(Object.create(Renderer.prototype), {
    lightCanvas: isik, lightCtx: lc, cam: { x: 0, y: 0, w: W, h: H },
    world: { currentTint: () => RENK, _collisionBoxOf: () => null }, _spriteFileOf: () => dosya, _spriteBoxOf: (e) => ({ w: e.w, h: e.h }),
    tilemap: yuzler.length ? { faceRuns: () => yuzler, drawTileTo(g, tx, ty, dx, dy, cls) { if (cls) return false; g.fillStyle = 'rgb(90, 90, 90)'; g.fillRect(dx, dy, 16, 16); return true; } } : null,
    _drawEntity(g, it) {
      const { w, h, delik } = it.e, x0 = it.sx - w / 2, y0 = it.sy - h; g.fillStyle = 'rgb(200, 120, 60)';
      for (let x = 0; x < w; x++) if (x !== delik) g.fillRect(x0 + x, y0, 1, h);
      g.fillRect(x0 - 3, y0 + 2, 3, 2);              // kutusundan TASAN cizim (elindeki alet gibi): komsu hucreye sizmamali
    },
  });
  if (pay) R._yuzPaylari = () => Float32Array.from(pay);
  kirli = 0; cagri = 0;
  R._drawLitFaces(lc, list, [], 0);
  const alfa = (x, y) => +isik.px[(y * W + x) * 4 + 3].toFixed(3);
  return { R, isik, alfa, kirli, cagri };
}
const dizi = (n) => Array.from({ length: n }, (_, i) => sprite(i + 1, 6 + (i * 7) % 108, 20 + (i * 11) % 58));

console.log('--- 1) kirli okuma ---');
{
  const az = ciz(dizi(5)).kirli, cok = ciz(dizi(80)).kirli;
  ok('1.1 80 sprite, 5 sprite ile ayni sayida kirli okuma yapar', cok === az, `5 sprite ${az}, 80 sprite ${cok}`);
  ok('1.2 Kirli okuma karede en cok 6 (sayfalar, isik maskesi, tepe seridi)', cok <= 6, `${cok}`);
  const d = (n) => Array.from({ length: n }, (_, i) => ({ tx: i % 7, ty: i % 5, w: 1, n: 1 }));
  const a = ciz([], { yuzler: d(3) }).kirli, b = ciz([], { yuzler: d(30) }).kirli;
  ok('1.3 Harita yuzlerinde de oyle (duvar, ucurum, cit dizileri)', a === b && b <= 6, `3 dizi ${a}, 30 dizi ${b}`);
}

console.log('\n--- 2) goruntu ---');
{
  const { alfa } = ciz([sprite(1, 90, 40), sprite(2, 20, 40, 8, 12, 3)]);
  ok('2.1 Aydinlik zeminde duran sprite aydinlik kalir (siluet maskeyi deler)', alfa(90, 35) < 0.1, `alfa ${alfa(90, 35)}`);
  ok('2.2 Karanlikta duran sprite karanlik; saydam sutunundan arkadaki perde aynen gorunur', alfa(20, 38) >= KARANLIK && alfa(19, 38) === KARANLIK, `govde ${alfa(20, 38)}, delik ${alfa(19, 38)}`);
  ok('2.3 Sprite\'in kutusu disinda perde degismez (tasan cizim de iz birakmaz)', [[14, 31], [26, 35], [20, 45], [84, 31]].every(([x, y]) => alfa(x, y) === (x < 60 ? KARANLIK : 0)));
}
{
  // Ayagi aydinlikta duran sprite, karanliktaki kutusuyla arkadaki perdenin ustune biner: perde delinir, kutu kadar
  const { alfa } = ciz([sprite(1, 62, 40, 12, 12)]);
  ok('2.4 Sinirda duran: golgede kalan piksel sutunu karanlik, aydinlikta kalan aydinlik', alfa(57, 35) > 0.7 && alfa(64, 35) < 0.1, `${alfa(57, 35)} / ${alfa(64, 35)}`);
}
{
  // Once karanlik (arkada), sonra ayni yerde onde duran aydinlik: onde duran arkadakinin karanligini ezer
  const arka = { ...sprite(1, 70, 40, 12, 12), sx: 58 }, on = sprite(2, 66, 42, 12, 12);
  const { alfa } = ciz([arka, on]);
  ok('2.5 Onde duran aydinlik sprite, arkasindakinin karanligini ezer', alfa(62, 36) < 0.1, `alfa ${alfa(62, 36)}`);
}
{
  // Sayfa kucukse buyur: serit hep DEGISMEMIS maskeden okunmali, goruntu ayni kalmali
  const { YuzSayfasi } = await import('../client/js/render/yuzSayfasi.js');
  const kucukSayfa = (list) => { const eski = YuzSayfasi.EN; YuzSayfasi.EN = 40; try { return ciz(list); } finally { YuzSayfasi.EN = eski; } };
  const fark = (a, b) => a.isik.px.reduce((n, v, i) => n + (Math.abs(v - b.isik.px[i]) > 1e-6), 0);
  const cok = dizi(60), buyuk = [sprite(1, 60, 78, 100, 70), sprite(2, 30, 70)];
  ok('2.6 Sayfaya sigmayan kare: sayfa buyur, goruntu birebir ayni', fark(ciz(cok), kucukSayfa(cok)) === 0 && kucukSayfa(cok).kirli <= 6, `${fark(ciz(cok), kucukSayfa(cok))} farkli deger, kirli okuma ${kucukSayfa(cok).kirli}`);
  ok('2.7 Sayfanin eninden genis sprite da cizilir', fark(ciz(buyuk), kucukSayfa(buyuk)) === 0, `${fark(ciz(buyuk), kucukSayfa(buyuk))} farkli deger`);
}

{
  // Cicek/ot: tabani yok (ustunden yurunur) ve kisa -> zemin sayilir, perde ustunde aynen kalir, cagri harcamaz
  const { NESNE } = await import('../shared/nesne.js');
  const sus = (h, tabanPx) => ({ sx: 20, sy: 60, wx: 20, wy: 60, e: { id: 1, t: NESNE, w: 8, h, n: { w: 8, h, tabanPx } } });
  const say = (x) => ciz([x]).cagri;
  ok('2.8 Yerdeki cicek ve ot yuz gecisine girmez (ormanda nesnelerin ucte ikisi)', say(sus(10, null)) === 0 && say(sus(18, null)) === 0, `${say(sus(10, null))} cagri`);
  ok('2.9 Tabani olan kisa sus (fici, saksi) ve tabansiz uzun sus (camasir ipi) girer', say(sus(12, { w: 6, h: 4 })) > 0 && say(sus(32, null)) > 0);
}

console.log('\n--- 3) yuzey maskeli sprite ---');
{
  /* 10 x 48 sprite, iki kare yan yana; sutunlar: 0-1 sol yuz, 2-5 on yuz, 6-7 sag yuz, 8 kendi isigi, 9 saydam.
   * Ilk 20 satir yatay yuzey (catisi). Ikinci karede sutun 9 dolu (on yuz), gerisi bos. */
  const BOY = 48, resim = new Tuval(), maske = new Tuval();
  for (const cv of [resim, maske]) { cv.width = 20; cv.height = BOY; }
  const g = resim.getContext('2d'), m = maske.getContext('2d'), kutu = (b, r, x, y, w, h) => { b.fillStyle = r; b.fillRect(x, y, w, h); };
  kutu(g, 'rgb(90, 120, 60)', 0, 0, 9, BOY); kutu(g, 'rgb(90, 120, 60)', 19, 0, 1, BOY);
  kutu(m, 'rgb(0, 255, 0)', 0, 20, 2, 28); kutu(m, 'rgb(0, 0, 255)', 6, 20, 2, 28); kutu(m, 'rgb(255, 255, 255)', 8, 20, 1, 28); kutu(m, 'rgb(255, 0, 0)', 0, 0, 9, 20);
  RESIM.set('deneme_maskeli.png', resim); RESIM.set('deneme_maskeli.yuzey.png', maske);
  const dosya = 'deneme_maskeli.png', adres = PATHS.sprite(dosya);
  await loadImages([adres]); await loadSurfaceMasks([adres]);
  const { NESNE } = await import('../shared/nesne.js');
  const nesne = (id, sx, sy, ek = {}) => ({ sx, sy, wx: sx, wy: sy, kare: ek.kare ?? 0, soluk: ek.soluk, e: { id, t: ek.t ?? NESNE, w: 10, h: BOY, n: { dosya, rx: 0, w: 10, h: BOY, flipX: !!ek.flipX, tabanPx: { w: 8, h: 4 } } } });
  const PAY = [0.8, 1, 0.5, 0.2, 1], AYAK = 79;     // on, ust, sol, sag, kendi isigi
  /** Zemini yari karanlik sahnede tek sprite: beklenen alfa = serit, sonra yon payi, sonra tepe/cati karanligi. */
  const sahne = (list) => ciz(list, { acik: 120, dosya, pay: PAY });
  const tepe = (y, n) => 1 - (Math.floor((y + 0.5) * 64 / n) + 0.5) / 64;
  const { alfa } = sahne([nesne(1, 45, AYAK)]), ust = 0.30, Y0 = AYAK - BOY, yakin = (a, b) => Math.abs(a - b) < 0.012;
  // Seridin alfasi KARANLIK: ustune kendi pikselleri icinde (atop) eklenen karanlik ALFAYI degistirmez, rengi tint'e ceker
  ok('3.1 Dolu pikseller seridin alfasini tasir, saydam sutun zemini aynen birakir', [40, 43, 46].every((x) => yakin(alfa(x, Y0 + 40), KARANLIK)) && alfa(49, Y0 + 40) === KARANLIK);
  ok('3.2 Kendi isigi olan sutun maskeyi tamamen deler', alfa(48, Y0 + 40) < 0.01, `alfa ${alfa(48, Y0 + 40)}`);
  const ayna = sahne([nesne(1, 45, AYAK, { flipX: true })]).alfa;
  ok('3.3 Aynali sprite: kendi isigi oteki yanda', ayna(41, Y0 + 40) < 0.01 && yakin(ayna(48, Y0 + 40), KARANLIK));
  ok('3.4 Ikinci kare kendi dilimini cizer', (() => { const a = ciz([nesne(1, 45, AYAK, { kare: 1 })], { acik: 0, dosya, pay: PAY }).R; const s = a._yuzSayfasi.sil.cv; return s.px[3] === 0 && s.px[(10 * s.width + 9) * 4 + 3] === 1; })());
  // EK KARANLIK sayfasi: alfa = 1 - pay * (1 - tepe) ; cati = solma seridi
  const R = sahne([nesne(1, 45, AYAK)]).R, E = R._yuzSayfasi.ek?.cv, ek = (x, y) => (E ? E.px[(y * E.width + x) * 4 + 3] : -1);
  const bek = (pay, y) => 1 - pay * (1 - ust * tepe(y, BOY));
  ok('3.5 On, sol ve sag yuz kendi yon payini alir', [[3, 0.8], [0, 0.5], [7, 0.2]].every(([x, p]) => [24, 46].every((y) => yakin(ek(x, y), bek(p, y)))), `on ${ek(3, 46).toFixed?.(3)}, sol ${ek(0, 46).toFixed?.(3)}, sag ${ek(7, 46).toFixed?.(3)}`);
  ok('3.6 Yatay yuzey (cati) yon payi almaz, ayaktan 24 px yukarida tam karanlik', [0, 3, 7].every((x) => yakin(ek(x, 10), 1)), `${ek(3, 10)}`);
  const P = [1, 1, 1, 1, 1], ayni = ciz([nesne(1, 45, AYAK)], { acik: 120, dosya, pay: P }).R._yuzSayfasi.ek?.cv;
  ok('3.7 Yon payi tamken yalniz tepe kararmasi kalir', !!ayni && yakin(ayni.px[(46 * ayni.width + 3) * 4 + 3], bek(1, 46)));
  ok('3.8 Yari saydam (soluk) sprite maskeyi yarim deler', yakin(ciz([nesne(1, 45, AYAK, { soluk: true })], { acik: 120, dosya, pay: PAY }).alfa(48, Y0 + 40), KARANLIK / 2));
  // Onde duran maskesiz sayilan degil, AYNI turden nesne: arkadakinin catisi ondekinin on yuzunun ustune binmez
  const on = nesne(2, 45, AYAK), arka = nesne(1, 45, AYAK - 20), iki = sahne([arka, on]).isik, tek = sahne([on]).isik; let f = 0;
  for (let y = Y0; y < AYAK; y++) for (let x = 40; x < 49; x++) for (let n = 0; n < 4; n++) if (Math.abs(iki.px[(y * 120 + x) * 4 + n] - tek.px[(y * 120 + x) * 4 + n]) > 1e-6) f++;
  ok('3.9 Onde duran nesne arkadakinin BUTUN yuzlerini ezer (arka cati ondekinin ustune binmez)', f === 0, `${f} farkli deger`);
  const n10 = sahne(Array.from({ length: 10 }, (_, i) => nesne(i + 1, 10 + i * 10, AYAK))).cagri, n40 = sahne(Array.from({ length: 40 }, (_, i) => nesne(i + 1, 10 + (i % 10) * 10, AYAK - i % 4))).cagri, basi = (n40 - n10) / 30;
  ok('3.10 Dort yuzlu nesne basina en cok 9 cizim cagrisi (parca parca iken 27)', basi <= 9, `${basi}`);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
