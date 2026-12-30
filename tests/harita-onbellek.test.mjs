/**
 * HARITA ONBELLEGI - client/js/render/haritaOnbellek.js, main.js loadScene/enterScene, renderer.setTilemap.
 * Sunucu gerekmez.
 *
 *   4.1 son dis harita bir kez yuklenir; baska dis harita eskisinin yerine gecer
 *   4.2 ic harita tutulmaz; ice girince dis haritanin chunk resimleri birakilir, canli hucre haritasi kalir
 *   4.3 baglanti kopunca bosalir (oyun acik olmasa da): sonraki giris sunucunun haritasini yukler
 *   4.4 yukleme surerken bosaltma, hata, ayni adrese ikinci istek; ust uste iki gecis; yarim gecisin ustune giris
 *   4.5 ayni tilemap ikinci kez kurulunca nesneler (gece isiklari dahil) yeniden cozulmez, canli dunya yeniden kurulur
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
registerHooks({
  resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c); },
});

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
/** fn [kosul, ayrinti] dondurur; coker ise dosya durmaz, o test kalir. */
const dene = async (ad, fn) => {
  let s;
  try { s = await fn(); } catch (e) { s = [false, `hata: ${e.message}`]; }
  ok(ad, ...s);
};
console.log('=== HARITA ONBELLEGI ===\n');

const { Tuval } = await import('./_sahte-tuval.mjs');
globalThis.addEventListener = () => {};
const { TiledMap } = await import('../shared/tiledMap.js');
const { Data } = await import('../client/js/assets.js');
Data.lights = JSON.parse(fs.readFileSync(abs('data/lights.json'), 'utf8'));
const { readTilesetDefs } = await import('../server/game/tilesetDefs.js');
const { TilemapRenderer } = await import('../client/js/render/tilemap.js');
const { Renderer } = await import('../client/js/render/renderer.js');
const { ClientWorld } = await import('../client/js/world.js');
const { HaritaOnbellek } = await import('../client/js/render/haritaOnbellek.js').catch(() => ({ HaritaOnbellek: class { getir() { throw new Error('haritaOnbellek.js yok'); } bosalt() {} } }));

/** Sahte yukleyici: her cagriyi yazar, her seferinde yeni harita verir. `beklet` acikken sozu test cozer. */
function yukleyici() {
  const y = { istek: [], silinen: [], bekleyen: [], beklet: false };
  y.yukle = (adres) => {
    y.istek.push(adres);
    const no = y.istek.length, harita = { map: { adres, no }, tilemap: { invalidate: () => y.silinen.push(`${adres}#${no}`) } };
    if (!y.beklet) return Promise.resolve(harita);
    return new Promise((coz, red) => { y.bekleyen.push({ bitir: () => coz(harita), kir: () => red(new Error('inmedi')) }); });
  };
  y.O = new HaritaOnbellek(y.yukle);
  return y;
}
const DIS = { indoor: false }, IC = { indoor: true };

/* --- 4.1 ------------------------------------------------------------------------------------------- */
await dene('4.1a ayni dis adres iki kez: bir yukleme, ayni nesneler', async () => {
  const y = yukleyici(), a = await y.O.getir('/ova', DIS), b = await y.O.getir('/ova', DIS);
  return [y.istek.length === 1 && a.map === b.map && a.tilemap === b.tilemap && a.map.adres === '/ova', y.istek.join()];
});
await dene('4.1b baska dis adres eskisinin yerine gecer: geri donunce yeniden yuklenir', async () => {
  const y = yukleyici();
  for (const a of ['/ova', '/orman', '/orman', '/ova']) await y.O.getir(a, DIS);
  return [y.istek.join() === '/ova,/orman,/ova', y.istek.join()];
});

/* --- 4.2 ------------------------------------------------------------------------------------------- */
await dene('4.2a ic harita tutulmaz; girince dis haritanin chunklari bir kez birakilir, donunce yukleme yok', async () => {
  const y = yukleyici(), once = await y.O.getir('/ova', DIS);
  await y.O.getir('/dukkan', IC);
  const silinen = y.silinen.join(), sonra = await y.O.getir('/ova', DIS);
  await y.O.getir('/dukkan', IC);
  return [silinen === '/ova#1' && sonra.map === once.map && y.istek.join() === '/ova,/dukkan,/dukkan', `yuklenen ${y.istek}, birakilan ${silinen}`];
});
await dene('4.2b ayni dis adres art arda (at arabasi): chunklar kalir', async () => {
  const y = yukleyici();
  for (let i = 0; i < 3; i++) await y.O.getir('/ova', DIS);
  return [y.silinen.length === 0 && y.istek.length === 1, `birakilan ${y.silinen.length}`];
});
await dene('4.2c dis harita yokken ic mekanda baslamak (iceride cikis yapmis oyuncu) hata vermez', async () => {
  const y = yukleyici(), ic = await y.O.getir('/dukkan', IC), dis = await y.O.getir('/ova', DIS);
  return [ic.map.adres === '/dukkan' && dis.map.adres === '/ova' && y.silinen.length === 0, y.istek.join()];
});
await dene('4.2d invalidate pisirilmis chunklari birakir, haritadan cikan canli hucre tablosunu tutar', () => {
  const layer = (name) => ({ name, type: 'tilelayer', visible: true, opacity: 1, width: 32, height: 32, data: new Array(1024).fill(0) });
  const map = new TiledMap({ type: 'map', width: 32, height: 32, tilewidth: 16, tileheight: 16, tilesets: [], layers: [layer('ground'), layer('collision')] }, 'x');
  const r = new TilemapRenderer(map, []), c1 = r._chunk(0, 0), tablo = r._canli(r.below);
  r.invalidate();
  const bos = r.cache.size, c2 = r._chunk(0, 0);
  return [bos === 0 && c2 !== c1 && r._canli(r.below) === tablo, `${bos} chunk kaldi`];
});

/* --- 4.3 ve 4.4: main.js'in kendi parcalari ------------------------------------------------------------ */
const ANA = fs.readFileSync(abs('client/js/main.js'), 'utf8').replaceAll('\r', '');
const parca = (re) => re.exec(ANA)?.[0] ?? '';
await dene('4.3a bosalttiktan sonra ayni adres yeniden yuklenir', async () => {
  const y = yukleyici(), a = await y.O.getir('/ova', DIS);
  y.O.bosalt();
  const b = await y.O.getir('/ova', DIS);
  return [y.istek.length === 2 && a.map !== b.map, `${y.istek.length} yukleme`];
});
await dene('4.3b baglanti kopunca bosalir: oyun acikken de, giris surerken de (running false)', () => {
  const govde = /net\.on\('close', \(\) => \{([\s\S]*?)\n {2}\}\);/.exec(ANA)?.[1] ?? '';
  const kop = (running) => {
    let n = 0;
    new Function('haritaOnbellek', 'running', 'loginScreen', 'girisSahnesi', 'playBtn', 'girisAkisi', 'statusLine', govde)(
      { bosalt: () => n++ }, running, { classList: { remove() {} } }, { baslat() {} }, {}, null, {});
    return n;
  };
  return [kop(true) === 1 && kop(false) === 1, `acikken ${kop(true)}, giriste ${kop(false)}`];
});

await dene('4.4a yukleme surerken bosaltilirsa biten harita doner ama saklanmaz', async () => {
  const y = yukleyici(); y.beklet = true;
  const ilk = y.O.getir('/ova', DIS);
  y.O.bosalt(); y.bekleyen[0].bitir();
  const a = await ilk; y.beklet = false;
  const b = await y.O.getir('/ova', DIS);
  return [a.map.no === 1 && b.map.no === 2 && y.istek.length === 2, `${y.istek.length} yukleme`];
});
await dene('4.4b bosaltmadan sonra baslayan yeni yukleme eskisinin gec bitmesiyle bozulmaz', async () => {
  const y = yukleyici(); y.beklet = true;
  const eski = y.O.getir('/ova', DIS); y.O.bosalt();
  const yeni = y.O.getir('/ova', DIS); y.bekleyen[1].bitir(); await yeni; y.bekleyen[0].bitir(); await eski;
  const son = await y.O.getir('/ova', DIS);
  return [son.map.no === 2 && y.istek.length === 2, `kalan #${son.map.no}`];
});
await dene('4.4c yukleme hatasi saklanmaz, sonraki istek yeniden dener', async () => {
  const y = yukleyici(); y.beklet = true;
  const p = y.O.getir('/ova', DIS); y.bekleyen[0].kir();
  const hata = await p.then(() => '', (e) => e.message); y.beklet = false;
  const b = await y.O.getir('/ova', DIS);
  return [hata === 'inmedi' && b.map.no === 2, hata];
});
await dene('4.4d ayni harita inerken ikinci istek: iki kopya inmez', async () => {
  const y = yukleyici(); y.beklet = true;
  const p = y.O.getir('/ova', DIS), q = y.O.getir('/ova', DIS); y.bekleyen.forEach((b) => b.bitir());
  const [a, b] = await Promise.all([p, q]);
  return [y.istek.length === 1 && a.map === b.map, `${y.istek.length} yukleme`];
});

/** girisCekirdegi'nin tarayici ve oyun parcalari: is yapmayan sahteler. */
const GIRIS_SAHTE = `const bos = () => {}, sinif = { classList: { add: bos, remove: bos } }, statusLine = {}, nameInput = { value: 'Oyuncu' }, playBtn = {}, loginScreen = sinif, girisSahnesi = { durdur: bos };
  const loadImages = bos, loadSurfaceMasks = bos, buildImageManifest = bos, buildMaskManifest = bos, wireNet = bos, loop = bos, requestAnimationFrame = bos;
  const APPEARANCE_OPTIONS = {}, appearance = {}, Data = {}, canvas = {}, window = {}, localStorage = { setItem: bos }, input = { attach: bos }, eskiHud = hud, eskiPanel = panels, zeminFircasi = { birak: bos };
  function Hud() { return Object.assign(Object.create(eskiHud), { show: bos }); } function Panels() { return Object.create(eskiPanel); } let running = false;`;
/** main.js'in loadScene, enterScene ve girisCekirdegi'si, gercek onbellekle; yalniz tarayici parcalari sahte. */
function gecisKur() {
  const y = yukleyici(), gunluk = []; y.beklet = true;
  const dunya = new ClientWorld(); dunya.setMap = (m) => { dunya.map = m; };
  const S = new Function('world', 'haritaOnbellek', 'renderer', 'net', 'applySceneTime', 'local', 'hud', 'panels', 'setBuildMode', 'showTransition', 'transitionHold', 'DIRECTIONS', 'console', `
    let transitioning = false, target = null, portalTarget = null, hedef = null, yuklemeSirasi = 0, gecisNo = 0, bekleyenBildirim = [];
    ${parca(/function bildir[\s\S]*?\n}/)}
    ${parca(/async function loadScene[\s\S]*?\n}/)}
    ${parca(/async function enterScene[\s\S]*?\n}/)}
    ${GIRIS_SAHTE}
    ${parca(/async function girisCekirdegi[\s\S]*?\n}/)}
    return { loadScene, enterScene, bildir, giris: () => girisCekirdegi(null), kilit: () => transitioning, durum: statusLine };`)(
    dunya, y.O, { setTilemap: (t) => { y.cizilen = t; } }, { serverTimeOffset: 0, ready: () => 0, connect: async () => y.karsila }, () => {}, { reset: (x) => gunluk.push(`yer ${x}`) },
    { setTarget() {}, setProgress() {}, setTime() {}, addChat: (m) => gunluk.push(m.text), toast: (m) => gunluk.push(`UYARI ${m}`) }, { closeAll() {} }, () => {},
    (acik) => gunluk.push(acik ? 'kart' : 'kart kalkti'), () => Promise.resolve(), ['down'], { error() {} });
  const sahne = (id, indoor, x) => ({ scene: { id, name: id, map: `${id}.tmj`, indoor }, you: { x, y: 0, f: 0 } });
  y.karsila = { scene: sahne('ova', false, 7).scene, you: { id: 1, name: 'Oyuncu', x: 7, y: 0 } };
  return { y, dunya, gunluk, S, OVA: sahne('ova', false, 1), DUKKAN: sahne('dukkan', true, 2) };
}
const tur = () => new Promise((r) => setTimeout(r));
await dene('4.4e dukkan inerken disari cikan oyuncu: gec biten dukkan ne cizilir ne dunyaya yazilir', async () => {
  const g = gecisKur(), { y, S } = g;
  const a = S.enterScene(g.OVA); y.bekleyen[0].bitir(); await a;
  const b = S.enterScene(g.DUKKAN), c = S.enterScene(g.OVA); await c; await tur();
  g.gunluk.length = 0; y.bekleyen[1].bitir(); await b;
  return [g.dunya.map.adres === '/ova.tmj' && g.dunya.sceneId === 'ova' && g.dunya.indoor === false && y.cizilen.invalidate && y.istek.length === 2 && g.gunluk.length === 0 && !S.kilit(),
    `cizilen ${g.dunya.map.adres}, sonradan: ${g.gunluk.join(' / ') || 'yok'}`];
});
await dene('4.4e2 harita inerken gelen arazi yamasi kaybolmaz', async () => {
  const g = gecisKur(), { y, S, dunya } = g, p = (z) => ({ k: 'A', x: 0, y: 0, w: 32, h: 16, oid: 1, ...(z ? { z } : {}) });
  g.OVA.scene.plots = [p()]; const a = S.enterScene(g.OVA);
  dunya.applyPlots({ sceneId: 'ova', patch: [p('c.')] }); y.bekleyen[0].bitir(); await a;
  return [dunya.plots.length === 1 && dunya.plots[0].z === 'c.', JSON.stringify(dunya.plots)];
});
await dene('4.4f eski gecis once biterse kart yeni harita hazir olana kadar kalkmaz', async () => {
  const g = gecisKur(), { y, S } = g;
  const a = S.enterScene(g.DUKKAN), b = S.enterScene(g.OVA); y.bekleyen[0].bitir(); await a; await tur();
  const ara = [S.kilit(), g.gunluk.join('/')]; y.bekleyen[1].bitir(); await b;
  return [ara[0] === true && ara[1] === 'kart/kart' && g.gunluk.join('/') === 'kart/kart/yer 1/ova/kart kalkti' && !S.kilit(), g.gunluk.join('/')];
});
await dene('4.4f2 sahne karti ekrandayken gelen bildirim kart kalkinca, sirayla gosterilir; kart yokken hemen', async () => {
  const g = gecisKur(), { y, S } = g; S.bildir({ text: 'once', kind: 'info' });
  const a = S.enterScene(g.OVA); S.bildir({ text: 'bayildin', kind: 'down' }); S.bildir({ text: 'bedel', kind: 'warn' });
  const ara = g.gunluk.join('/'); y.bekleyen[0].bitir(); await a; S.bildir({ text: 'sonra', kind: 'info' });
  return [ara === 'UYARI once/kart' && g.gunluk.join('/').endsWith('kart kalkti/UYARI bayildin/UYARI bedel/UYARI sonra'), g.gunluk.join('/')];
});
await dene('4.4f4 sunucunun bildirimi bu siradan gecer (main.js baglantisi)', () => [!!parca(/net\.on\(S2C\.TOAST, bildir\);/)]);
await dene('4.4f3 kopan oturumdan bekleyen bildirim yeni girise tasinmaz', async () => {
  const g = gecisKur(), { y, S } = g; S.enterScene(g.DUKKAN); S.bildir({ text: 'eski', kind: 'down' });
  const giris = S.giris(); await tur(); for (const b of y.bekleyen.slice(1)) b.bitir(); await giris; y.bekleyen[0].bitir(); await tur();
  const s = S.enterScene(g.OVA); for (const b of y.bekleyen) b.bitir(); await s;
  return [!g.gunluk.includes('UYARI eski'), g.gunluk.join('/')];
});
await dene('4.4g gecisin ortasinda kopup yeniden giren: gec gelen eski harita yazilmaz, kilit acilir', async () => {
  const g = gecisKur(), { y, S } = g;
  const a = S.enterScene(g.DUKKAN); y.O.bosalt();
  const giris = S.loadScene(g.OVA.scene); y.bekleyen[1].bitir(); await giris; y.bekleyen[0].bitir(); await a;
  return [g.dunya.map.adres === '/ova.tmj' && g.dunya.sceneId === 'ova' && !S.kilit(), g.dunya.map.adres];
});
await dene('4.4h guncel gecisin haritasi inmezse uyari cikar, eskiyen gecisinki sessiz kalir', async () => {
  const g = gecisKur(), { y, S } = g;
  const a = S.enterScene(g.DUKKAN), b = S.enterScene(g.OVA); y.bekleyen[0].kir(); await a;
  const sessiz = !g.gunluk.some((m) => m.startsWith('UYARI')); y.bekleyen[1].kir(); await b;
  return [sessiz && g.gunluk.filter((m) => m.startsWith('UYARI')).length === 1 && !S.kilit(), g.gunluk.join('/')];
});

await dene('4.4i yarim gecisin ustune yeniden giris: kart ve kilit hemen kalkar, eski yuklemenin hatasi uyari cikarmaz', async () => {
  const g = gecisKur(), { y, S } = g;
  const a = S.enterScene(g.DUKKAN); y.O.bosalt();
  const giris = S.giris(), basta = [S.kilit(), g.gunluk.at(-1)]; await tur();
  y.bekleyen[1].bitir(); await giris; y.bekleyen[0].kir(); await a;
  return [basta.join() === 'false,kart kalkti' && !g.gunluk.some((m) => m.startsWith('UYARI')) && !S.kilit() && g.dunya.map?.adres === '/ova.tmj' && g.gunluk.filter((m) => m.startsWith('yer')).join() === 'yer 7',
    `${basta} | ${g.gunluk.join('/')} | ${S.durum.textContent}`];
});
await dene('4.4j giris haritasi inerken baska sahneye gecilirse giristeki konum yeni sahneye yazilmaz', async () => {
  const g = gecisKur(), { y, S } = g;
  const giris = S.giris(); await tur();
  const b = S.enterScene(g.DUKKAN); y.bekleyen[1].bitir(); await b; y.bekleyen[0].bitir(); await giris;
  return [g.dunya.sceneId === 'dukkan' && g.dunya.map?.adres === '/dukkan.tmj' && g.gunluk.filter((m) => m.startsWith('yer')).join() === 'yer 2', `${g.dunya.sceneId}: ${g.gunluk.join('/')} | ${S.durum.textContent}`];
});

/* --- 4.5: gercek Renderer, gercek (kucuk) harita ----------------------------------------------------------- */
function kur() {
  const rel = 'assets/maps/meadowbrook.tmj', json = JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
  const map = new TiledMap(json, rel, { tilesetDefs: readTilesetDefs(json, abs(rel)) }), katman = map.objectLayers.nesneler;
  let okunan = 0;
  Object.defineProperty(map.objectLayers, 'nesneler', { get() { okunan++; return katman; } });
  const cv = new Tuval(); cv.clientWidth = 320; cv.clientHeight = 200;
  const dunya = new ClientWorld();
  return { map, dunya, R: new Renderer(cv, dunya), tm: new TilemapRenderer(map, []), okunan: () => okunan };
}
await dene('4.5 ayni tilemap ikinci kez: nesneler yeniden cozulmez, listeler ayni; canli dunya yeni', () => {
  const { R, tm, okunan } = kur();
  const al = () => [R._yerNesneler, R._dikNesneler, R._yerIzgara, R._dikIzgara];
  R.setTilemap(tm);
  const ilk = al(), canli = R.canli, bir = okunan();
  R.setTilemap(null);
  const bosken = [R._dikNesneler.length, R._dikIzgara.size, R.canli];
  R.setTilemap(tm);
  const ayni = al().every((l, i) => l === ilk[i]);
  return [bir === 1 && okunan() === 1 && ayni && ilk[1].length > 100 && ilk[3].size > 0 && R.canli && R.canli !== canli && R.tilemap === tm && bosken.join() === '0,0,',
    `${okunan()} cozme, ${ilk[0].length + ilk[1].length} nesne`];
});
await dene('4.5b gece isiklari da haritayla kalir: donunce ayni liste, eski sahnenin golgeleri silinir', () => {
  const { map, R, dunya, tm, okunan } = kur();
  dunya.map = map; R.setTilemap(tm);
  const ilk = R._mapLights(), bir = okunan();
  const ic = new TiledMap({ type: 'map', width: 4, height: 4, tilewidth: 16, tileheight: 16, tilesets: [], layers: [{ name: 'collision', type: 'tilelayer', data: new Array(16).fill(0) }] }, 'ic');
  dunya.map = ic; R.setTilemap(new TilemapRenderer(ic, []));
  const iceride = R._mapLights().length;
  dunya.map = map; R.setTilemap(tm); R._golgeler.set('x', {});
  const donunce = R._mapLights();
  return [ilk.length > 0 && iceride === 0 && donunce === ilk && okunan() === bir && R._golgeler.size === 0, `${ilk.length} isik, ${okunan()} cozme`];
});

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
