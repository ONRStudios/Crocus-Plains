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

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
