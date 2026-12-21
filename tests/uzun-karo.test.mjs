/**
 * UZUN KARO - hucreden uzun karo (16x48 gibi) Tiled'daki gibi cizilir: alt kenar
 * hucrenin alt kenarina oturur, fazlasi yukariya tasar; chunk sinirini da gecer.
 * Istemci modulu gercek, tuval sahte (drawImage cagrilari kaydedilir). Sunucu gerekmez.
 */
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier.startsWith('/shared/')
      ? { url: pathToFileURL(ROOT + specifier).href, shortCircuit: true } : nextResolve(specifier, context);
  },
});

/* Cizim cagrilarini kaydeden sahte document */
const CAGRILAR = [];
globalThis.document = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => ({ drawImage: (...a) => CAGRILAR.push(a), imageSmoothingEnabled: true, globalAlpha: 1 }),
  }),
};
globalThis.performance ??= { now: () => 0 };

const { TilemapRenderer, karoHedefi, tasmaSatiri } = await import('../client/js/render/tilemap.js');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('=== UZUN KARO ===\n');

// 2.1 / 2.2 saf yerlestirme
const a1 = karoHedefi(16, 16, 16, 16, 5, 7, 0, 0);
ok('2.1 16x16 karo eskisi gibi', eq(a1, { dx: 80, dy: 112, w: 16, h: 16 }), JSON.stringify(a1));
ok('2.2 16x48 karo alta hizali', karoHedefi(16, 48, 16, 16, 5, 7, 0, 0).dy === 80);

// 2.5 tasma satiri
ok('2.5a yalniz 16x16 -> 0', tasmaSatiri([{ tileHeight: 16 }], 16) === 0);
ok('2.5b 16 ve 48 -> 2', tasmaSatiri([{ tileHeight: 16 }, { tileHeight: 48 }], 16) === 2);
ok('2.5c koleksiyon sayilmaz', tasmaSatiri([{ tileHeight: 16 }, { koleksiyon: true, tileHeight: 96 }], 16) === 0);

// Sahte harita: 64x64, tek karo katmani
const harita = (hucreler) => {
  const W = 64, H = 64, data = new Array(W * H).fill(0);
  for (const [x, y, gid] of hucreler) data[y * W + x] = gid;
  return {
    width: W, height: H, tileWidth: 16, tileHeight: 16,
    tileLayers: [{ visible: true, aboveEntities: false, opacity: 1, data }],
    inBounds: (x, y) => x >= 0 && y >= 0 && x < W && y < H,
  };
};
const IMG = { width: 16, height: 48 };
const IMG16 = { width: 16, height: 16 };

// 2.3 chunk sinirindaki uzun karo
{
  CAGRILAR.length = 0;
  const uzun = { firstgid: 1, image: IMG, columns: 1, tileWidth: 16, tileHeight: 48, margin: 0, spacing: 0, animations: {} };
  const r = new TilemapRenderer(harita([[3, 32, 1]]), [uzun]);
  r._renderLayerSet(r.below, 0, 0);
  ok('2.3a (0,0) pisirilirken dy 480', CAGRILAR.length === 1 && CAGRILAR[0][6] === 480 && CAGRILAR[0][5] === 48,
    JSON.stringify(CAGRILAR.map((c) => c.slice(5, 7))));
  CAGRILAR.length = 0;
  r._renderLayerSet(r.below, 0, 1);
  ok('2.3b (0,1) pisirilirken dy -32', CAGRILAR.length === 1 && CAGRILAR[0][6] === -32,
    JSON.stringify(CAGRILAR.map((c) => c.slice(5, 7))));
}

// 2.4 16x16: ek satir taranmaz, cagri sayisi dolu kare sayisi
{
  CAGRILAR.length = 0;
  const kucuk = { firstgid: 1, image: IMG16, columns: 1, tileWidth: 16, tileHeight: 16, margin: 0, spacing: 0, animations: {} };
  const r = new TilemapRenderer(harita([[1, 1, 1], [2, 31, 1], [3, 32, 1]]), [kucuk]);
  r._renderLayerSet(r.below, 0, 0);
  ok('2.4 16x16 cagri sayisi = dolu kare', r.tasma === 0 && CAGRILAR.length === 2, `${CAGRILAR.length}`);
}

// 2.6 drawAnimated: ekranin hemen altindaki animasyonlu hucrenin uzun karosu yukari tasip gorunur
{
  const su = { firstgid: 1, image: IMG16, columns: 2, tileWidth: 16, tileHeight: 16, margin: 0, spacing: 0,
    animations: { 0: { frames: [0, 1], toplamMs: 200, sureler: [100, 100] } } };
  const uzun = { firstgid: 3, image: IMG, columns: 1, tileWidth: 16, tileHeight: 48, margin: 0, spacing: 0, animations: {} };
  const m = harita([[3, 10, 1], [3, 12, 1]]);
  const uzunKatman = new Array(64 * 64).fill(0);
  uzunKatman[10 * 64 + 3] = 3; uzunKatman[12 * 64 + 3] = 3;
  m.tileLayers.push({ visible: true, aboveEntities: false, opacity: 1, data: uzunKatman });
  const r = new TilemapRenderer(m, [su, uzun]);
  r._chunk(0, 0);
  CAGRILAR.length = 0;
  const ctx = { globalAlpha: 1, drawImage: (...a) => CAGRILAR.push(a) };
  r.drawAnimated(ctx, { x: 0, y: 0, w: 160, h: 160 }, 'below', 0);
  const uzunlar = CAGRILAR.filter((c) => c[4] === 48 && c[8] === 48);
  ok('2.6a ekran altindaki hucrenin uzun karosu gorunur (dy 128)', uzunlar.length >= 1 && uzunlar.some((c) => c[6] === 128),
    JSON.stringify(uzunlar.map((c) => c[6])));
  ok('2.6b tasma satirindan uzaktaki hucre cizilmez', uzunlar.length === 1 && !CAGRILAR.some((c) => c[6] === 192),
    JSON.stringify(CAGRILAR.map((c) => c.slice(5, 7))));
}

// 2.7 canli (animasyonlu) hucrenin altindaki uzun karo. Canli hucre her karede butun yiginini
// (opak cim once) yeniden cizer: uzun karonun o hucreye pisirilmis tasmasi silinir, centik kalirdi.
// Cozum: tasma satirlarinda canli hucre olan uzun karo da canli; drawAnimated yukaridan asagi cizer.
{
  const su = { firstgid: 1, image: IMG16, columns: 2, tileWidth: 16, tileHeight: 16, margin: 0, spacing: 0,
    animations: { 0: { frames: [0, 1], toplamMs: 200, sureler: [100, 100] } } };
  const uzun = { firstgid: 3, image: IMG, columns: 1, tileWidth: 16, tileHeight: 48, margin: 0, spacing: 0, animations: {} };
  const SU = 1, CIM = 2, UZUN = 3;   // CIM: su setinin animasyonsuz karosu (opak zemin yerine)
  // (3,10) su; (3,11) hemen altinda uzun karo; (3,13) zincir (tasmasi canli olan (3,11)'e duser);
  // (5,31)/(5,32) chunk siniri; (8,20) ustunde canli hucre olmayan uzun karo (pisirilir)
  const m = harita([[3, 10, SU], [3, 11, CIM], [3, 12, CIM], [3, 13, CIM], [5, 31, SU], [5, 32, CIM], [8, 20, CIM]]);
  const uk = new Array(64 * 64).fill(0);
  for (const [x, y] of [[3, 11], [3, 13], [5, 32], [8, 20]]) uk[y * 64 + x] = UZUN;
  m.tileLayers.push({ visible: true, aboveEntities: false, opacity: 1, data: uk });
  const r = new TilemapRenderer(m, [su, uzun]);
  const hucre = (c, ty0) => `${c[5] / 16},${(c[6] + 32) / 16 + ty0}`;   // 48'lik cizimin hucresi

  CAGRILAR.length = 0;
  const c0 = r._chunk(0, 0).below;
  const pisen0 = CAGRILAR.filter((c) => c[4] === 48).map((c) => hucre(c, 0));
  CAGRILAR.length = 0;
  const c1 = r._chunk(0, 1).below;
  const pisen1 = CAGRILAR.filter((c) => c[4] === 48).map((c) => hucre(c, 32));
  const canli0 = c0.canli.map((a) => `${a.tx},${a.ty}`), canli1 = c1.canli.map((a) => `${a.tx},${a.ty}`);

  ok('2.7a canli hucrenin hemen altindaki uzun karo canli, pisirilmez',
    canli0.includes('3,11') && !pisen0.includes('3,11'), `canli: ${canli0.join(' ')}; pisen: ${pisen0.join(' ')}`);
  ok('2.7b zincir: tasmasi canli cizilen hucreye dusen uzun karo da canli', canli0.includes('3,13') && !pisen0.includes('3,13'),
    `canli: ${canli0.join(' ')}`);
  ok('2.7c ustunde canli hucre olmayan uzun karo eskisi gibi pisirilir', pisen0.includes('8,20') && !canli0.includes('8,20'),
    `pisen: ${pisen0.join(' ')}`);
  ok('2.7d chunk siniri: alt chunk in uzun karosu canli, ust chunk ek satirinda pisirilmez',
    canli1.includes('5,32') && !pisen0.includes('5,32') && !pisen1.includes('5,32'),
    `alt canli: ${canli1.join(' ')}; ust pisen: ${pisen0.join(' ')}; alt pisen: ${pisen1.join(' ')}`);

  CAGRILAR.length = 0;
  const ctx = { globalAlpha: 1, drawImage: (...a) => CAGRILAR.push(a) };
  r.drawAnimated(ctx, { x: 0, y: 0, w: 256, h: 560 }, 'below', 0);
  const sira = (sh, dx, dy) => CAGRILAR.findIndex((c) => c[4] === sh && c[5] === dx && c[6] === dy);
  const su310 = sira(16, 48, 160), uzun311 = sira(48, 48, 144), uzun313 = sira(48, 48, 176);
  const su531 = sira(16, 80, 496), uzun532 = sira(48, 80, 480);
  ok('2.7e drawAnimated uzun karoyu canli hucreden SONRA cizer (tasma ustte kalir)',
    su310 >= 0 && uzun311 > su310 && uzun313 > uzun311 && su531 >= 0 && uzun532 > su531,
    `sira: su(3,10) ${su310}, uzun(3,11) ${uzun311}, uzun(3,13) ${uzun313}, su(5,31) ${su531}, uzun(5,32) ${uzun532}`);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
