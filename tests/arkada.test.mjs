/**
 * ARKADA KALAN OYUNCU ve KARANLIKTAKI CAN CUBUGU - client/js/render/renderer.js.
 *
 *   1.x agacin arkasina girince agac saydamlasmaz; oyuncu agacin ustunden yari saydam gorunur (hayalet):
 *       agac yalniz bizim kadar saydam. Golgesi, adi ikinci kez cizilmez; onumuzdeki karakter hayaletin ustunde kalir
 *   2.x can cubugu isikla belirir: zifiri karanlikta yok, isikta var, duvarin golgesinde yok, gunduz hep var
 *
 * Goruntu, pikseli gercekten hesaplayan sahte tuvalde olculur (tests/_sahte-tuval.mjs). Sunucu gerekmez.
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
console.log('=== ARKADA KALAN OYUNCU, KARANLIKTA CAN CUBUGU ===\n');

const { Tuval, RESIM } = await import('./_sahte-tuval.mjs');
const { Data, PATHS, loadImages } = await import('../client/js/assets.js');
const { Renderer } = await import('../client/js/render/renderer.js');
const { ENTITY } = await import('../shared/constants.js');
const { NESNE, izgaraKur } = await import('../shared/nesne.js');
const { Collider } = await import('../shared/movement.js');

/* Karakter 24x32 (4 yon x 4 kare, kirmizi govde), agac 40x64 (yesil), kaya 24x20 (gri). */
const sayfa = (w, h, renk, bas) => { const cv = new Tuval(); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = renk; bas(g); return cv; };
RESIM.set('dn_govde.png', sayfa(96, 128, 'rgb(255, 0, 0)', (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.fillRect(x * 24 + 6, y * 32 + 4, 12, 28); }));
RESIM.set('dn_agac.png', sayfa(40, 64, 'rgb(0, 255, 0)', (g) => g.fillRect(0, 0, 40, 64)));
await loadImages([PATHS.character('dn_govde'), PATHS.sprite('dn_agac.png')]);
Data.nodes = { dn_mese: { id: 'dn_mese', sprite: 'dn_agac.png', shadowBlob: false }, dn_cali: { id: 'dn_cali', sprite: 'dn_agac.png', shadowBlob: false } };
Data.mobs = { dn_kurt: { id: 'dn_kurt', sprite: 'yok.png' } };

const agac = (x, y, ek = {}) => ({ id: 1, ad: 'agac', dosya: 'dn_agac.png', x, y, w: 40, h: 64, rx: 0, ry: 0, kare: 1, flipX: false, derinlik: 0, soluk: true, tabanPx: null, props: {}, ...ek });
const kisi = (id, x, y) => ({ id, t: ENTITY.PLAYER, n: `Kisi${id}`, ly: ['dn_govde'], rx: x, ry: y, f: 0, m: 0, animOffset: 0 });

function sahne({ ben = [60, 80], nesneler = [], varliklar = [], isik = 1, isiklar = [], duvarlar = [] } = {}) {
  const W = 120, H = 120, cv = new Tuval(), ana = new Tuval(); cv.width = ana.width = W; cv.height = ana.height = H;
  const duvar = new Set(duvarlar), map = { objectLayers: { lights: isiklar.map((l, i) => ({ id: i + 1, kind: 'lantern', x: l.x, y: l.y, props: { radius: l.r } })) }, isOpaqueTile: (x, y) => duvar.has(`${x},${y}`), tileShadesRow: (x, y) => duvar.has(`${x},${y}`) };
  const local = { renderX: () => ben[0], renderY: () => ben[1], state: { facing: 'down', moving: false } };
  const R = Object.assign(Object.create(Renderer.prototype), {
    ctx: ana.getContext('2d'), lightCanvas: cv, lightCtx: cv.getContext('2d'), cam: { x: 0, y: 0, w: W, h: H }, fires: [], tilemap: null, canli: null, canvas: { clientWidth: W, clientHeight: H }, zoom: 1,
    _golgeler: new Map(), _npcYon: new Map(), _isiklar: [], _local: local, _emitNoktalari: () => null, _isikParca: {}, _dikNesneler: nesneler, _dikIzgara: izgaraKur(nesneler),
    world: { map, collider: new Collider(map), indoor: false, sceneId: 'a', selfId: 1, plots: [], currentLight: () => isik, currentTint: () => [8, 13, 34], weatherMix: () => null, entities: new Map([kisi(1, ...ben), ...varliklar].map((e) => [e.id, e])), _collisionBoxOf: () => null },
  });
  const liste = () => R._collectVisible(local, 0).sort((a, b) => a.sira - b.sira || a.sx - b.sx);
  /** Yalniz varliklar (golge ve isik yok): [r, g, b] 0..1. */
  const ciz = () => { const L = liste(); for (const it of L) R._drawEntity(R.ctx, it, 0); return (x, y) => [0, 1, 2].map((k) => +ana.px[(y * W + x) * 4 + k].toFixed(2)); };
  return { R, cv, liste, ciz };
}

console.log('--- 1) arkada kalan oyuncu ---');
{
  const acik = sahne({ nesneler: [agac(60, 60)] }), onde = acik.ciz();
  ok('1.1 agacin onunde: oyuncu bir kez, tam gorunur', acik.liste().filter((it) => it.isSelf).length === 1 && onde(60, 70).join() === '1,0,0' && onde(45, 30).join() === '0,1,0');
  const s = sahne({ nesneler: [agac(60, 100)] }), px = s.ciz();
  ok('1.2 arkasinda: agac yalniz oyuncunun oldugu yerde yari saydam, gerisi opak', px(60, 70).join() === '0.5,0.5,0' && [[45, 70], [60, 95], [75, 45]].every(([x, y]) => px(x, y).join() === '0,1,0'), `oyuncuda ${px(60, 70)}, yaninda ${px(45, 70)}`);
  // Iki agac ust uste: hayalet en ondekinin de ustunde
  const iki = sahne({ nesneler: [agac(60, 90, { id: 1 }), agac(62, 104, { id: 2 })] }), p2 = iki.ciz();
  ok('1.3 iki agacin arkasinda da gorunur, tek hayalet', p2(60, 70).join() === '0.5,0.5,0' && iki.liste().filter((it) => it.hayalet).length === 1);
  ok('1.4 yarisi disarida kalan oyuncu: disaridaki yari tam gorunur', (() => { const q = sahne({ nesneler: [agac(82, 100)] }).ciz(); return q(56, 70).join() === '1,0,0' && q(64, 70).join() === '0.5,0.5,0'; })());
  const kaya = sahne({ nesneler: [agac(60, 100, { soluk: false })] });
  ok('1.5 soluk olmayan nesne (kaya, duvar) oyuncuyu gostermez', !kaya.liste().some((it) => it.hayalet) && kaya.ciz()(60, 70).join() === '0,1,0');
  const dugum = sahne({ varliklar: [{ id: 5, t: ENTITY.NODE, k: 'dn_mese', s: 'full', rx: 60, ry: 100 }] });
  ok('1.6 kesilen agacin (kaynak) arkasinda da ayni', dugum.ciz()(60, 70).join() === '0.5,0.5,0');
  const arkadas = sahne({ nesneler: [agac(60, 100)], varliklar: [kisi(2, 60, 110)] });
  ok('1.7 agacin onunde duran baska oyuncu hayaletin altinda kalmaz', arkadas.ciz()(60, 90).join() === '1,0,0' && arkadas.liste().at(-1).e.id === 2);
  // Golge ve ad ikinci kez cizilmez
  let golge = 0; const g = sahne({ nesneler: [agac(60, 100)] }), hay = g.liste().find((it) => it.hayalet);
  g.R._drawShadow(new Proxy({}, { get: () => { golge++; return () => {}; }, set: () => true }), hay);
  const yazilan = []; Object.assign(g.R, { cssScale: 1, _drawPlotLabels() {}, _cizimTepesi: () => 32, _hedefYeri: () => null, _etiketYaz: (c, ad) => yazilan.push(ad) });
  g.R._drawLabels({}, g.liste(), null, 0);
  ok('1.8 hayaletin golgesi ve adi yok (ad bir kez)', golge === 0 && yazilan.join() === 'Kisi1', yazilan.join());
}
{
  // Gece: isik agacin ARKASINDA. Agacin yuzu karanlik kalir, arkasindaki oyuncu (isikta) secilir
  const s = sahne({ nesneler: [agac(60, 110)], isik: 0.03, isiklar: [{ x: 60, y: 84, r: 60 }] }), L = s.liste(); for (let i = 0; i < 3; i++) s.R._drawLight(L, 0);
  const k = (x, y) => s.cv.px[(y * 120 + x) * 4 + 3];
  ok('1.9 gece de: isikta duran oyuncunun hayaleti, onundeki agacin yuzunden aydinlik ya da onun kadar', k(60, 70) <= k(44, 70) + 0.02, `oyuncuda karanlik ${k(60, 70).toFixed(2)}, agacta ${k(44, 70).toFixed(2)}`);
}

console.log('\n--- 2) karanlikta can cubugu ---');
{
  const kurt = { id: 9, t: ENTITY.MOB, k: 'dn_kurt', s: 'idle', hp: 5, mhp: 10, rx: 60, ry: 60 };
  /** Cubugun cizildigi en yuksek alfa; hic cizilmediyse 0. */
  const cubuk = (ek, mob = {}) => {
    const s = sahne({ ben: [20, 110], varliklar: [{ ...kurt, ...mob }], ...ek }), L = s.liste(); s.R._drawLight(L, 0);
    let a = 0; const ctx = { globalAlpha: 1, fillRect() { a = Math.max(a, this.globalAlpha); } };
    Object.assign(s.R, { cssScale: 1, _drawPlotLabels() {}, _cizimTepesi: () => 32, _spriteHeightOf: () => 20, _hedefYeri: () => null, _etiketYaz() {} });
    s.R._drawLabels(ctx, L, null, 0); return { a, son: ctx.globalAlpha };
  };
  const yakin = { isik: 0.03, isiklar: [{ x: 70, y: 60, r: 60 }] };
  const gunduz = cubuk({}), gece = cubuk({ isik: 0.03 }), isikta = cubuk(yakin), uzak = cubuk({ isik: 0.03, isiklar: [{ x: 60, y: 118, r: 60 }] });
  ok('2.1 gunduz tam, sonra tuvalin alfasi 1', gunduz.a === 1 && gunduz.son === 1 && isikta.son === 1);
  ok('2.2 zifiri gecede hic cizilmez', gece.a === 0, `${gece.a}`);
  ok('2.3 isigin icindeki canavarda gorunur, kenarda soluk', isikta.a > 0.9 && uzak.a < 0.6, `ortada ${isikta.a.toFixed(2)}, kenarda ${uzak.a.toFixed(2)}`);
  ok('2.4 isik duvarin arkasindaysa gorunmez', cubuk({ ...yakin, isiklar: [{ x: 90, y: 60, r: 60 }], duvarlar: ['4,2', '4,3', '4,4'] }).a === 0 && cubuk({ ...yakin, isiklar: [{ x: 90, y: 60, r: 60 }] }).a > 0.5);
  ok('2.5 sagligi tam ya da olu canavarda hic yok', cubuk({}, { hp: 10 }).a === 0 && cubuk({}, { s: 'dead' }).a === 0);
  Data.lights = { ...Data.lights, shadows: false };
  ok('2.6 golgeler kapaliyken de isikta gorunur, karanlikta gorunmez', cubuk(yakin).a > 0.9 && cubuk({ isik: 0.03 }).a === 0);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
