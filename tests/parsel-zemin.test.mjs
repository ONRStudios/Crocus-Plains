/**
 * SAHIPLI ARAZININ ZEMINI - shared/parselZemin.js, server/game/parselZemin.js,
 * client/js/render/parselZemin.js. Sunucu gerekmez.
 *
 * Arazi alininca ici duz topraktir; cimi isteyen kare kare doser.
 *
 *   1.x kayit metni: okuma, yazma, uymayan olcu, cizgi
 *   2.x sunucu: kim, nerede, ne doser; kayit; yeni sahip topraktan baslar; paket; eski kayit
 *   3.x icerik: iki zemin, bedava, kiralik odada yok
 *   4.x cizim: sahipsizde yok, toprak tam opak, cim karesi acik, yalniz degisince yeniden dosenir
 *   5.x harita: 44 parselin icinde kok salan sus ve spawn yok; toprakta yuruyen toz kaldirir
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePNG } from '../tools/png.js';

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
const dene = (ad, fn) => { let s; try { s = fn(); } catch (err) { s = [false, `hata: ${err.stack}`]; } ok(ad, ...s); };
console.log('=== SAHIPLI ARAZININ ZEMINI ===\n');

const { Tuval, RESIM, SAYAC } = await import('./_sahte-tuval.mjs');
globalThis.addEventListener = () => {};
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(abs(url), 'utf8')) });

const Z = await import('../shared/parselZemin.js');
const { TILE_SIZE: K, ENTITY } = await import('../shared/constants.js');
const { S2C, ERR } = await import('../shared/protocol.js');
const { Content } = await import('../server/content/content.js');
const { netPlot, loadPlots } = await import('../server/game/plots.js');
const { requestFloor } = await import('../server/game/parselZemin.js');
const { openBuildMenu, requestBuild } = await import('../server/game/build.js');
const { openDatabase, closeDatabase, getDb } = await import('../server/db/database.js');
const Depo = await import('../server/db/repositories.js');

/* --- 1) Kayit metni --------------------------------------------------------- */
dene('1.1 hic dosenmemis arazi toprak; parselin disi yok', () => [
  Z.zeminOku(null, 4, 3, 0, 0) === '.' && Z.zeminOku('cccccccccccc', 4, 3, 3, 2) === 'c'
  && [[-1, 0], [0, -1], [4, 0], [0, 3]].every(([x, y]) => Z.zeminOku(null, 4, 3, x, y) === null)]);
dene('1.2 yazilan kare okunur, disaridaki atlanir, hepsi toprak olunca kayit bosalir', () => {
  const a = Z.zeminYaz(null, 4, 3, [[1, 2], [4, 0], [-1, 1]], 'c');
  return [a === '.........c..' && Z.zeminOku(a, 4, 3, 1, 2) === 'c' && Z.zeminYaz(a, 4, 3, [[1, 2]], '.') === null, a];
});
dene('1.3 parselin olcusu degismisse eski metin kullanilmaz', () => [
  Z.zeminGecerli('c'.repeat(12), 4, 3) !== null && Z.zeminGecerli('c'.repeat(12), 5, 3) === null && Z.zeminGecerli(null, 4, 3) === null]);
dene('1.4 suruklenen farenin iki yeri arasinda bosluk kalmaz', () => {
  const hata = [];
  for (const [a, b] of [[[0, 0], [7, 3]], [[5, 5], [5, 5]], [[3, 9], [0, 0]], [[-2, 4], [6, 4]]]) {
    const c = Z.cizgiKareleri(a, b);
    if (`${c[0]}` !== `${a}` || `${c.at(-1)}` !== `${b}`) hata.push(`uc ${a}-${b}`);
    c.slice(1).forEach(([x, y], i) => { if (Math.max(Math.abs(x - c[i][0]), Math.abs(y - c[i][1])) !== 1) hata.push(`bosluk ${a}-${b}`); });
  }
  return [!hata.length, hata.join(', ')];
});

/* --- 2) Sunucu -------------------------------------------------------------- */
const content = new Content(ROOT);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-zemin-'));
const eskiLog = console.log;
const sessiz = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = eskiLog; } };
const db = sessiz(() => openDatabase(path.join(tmp, 'test.sqlite'), ROOT));
try {
  for (const ad of ['Ayşe', 'Mehmet']) Depo.createCharacter({ playerId: Depo.findOrCreatePlayer({ provider: 'dev', uid: ad }).id, name: ad, sceneId: 'meadowbrook', x: 0, y: 0, appearance: {} });   // 1 ve 2
  Depo.syncPlotDefs('meadowbrook', [{ key: 'A', tileX: 10, tileY: 20, w: 6, h: 4 }, { key: 'Oda', tileX: 40, tileY: 20, w: 6, h: 4, type: 'building' }]);
  const satir = (k = 'A') => Depo.plotsOfScene('meadowbrook').find((r) => r.plot_key === k);
  Depo.claimPlot(satir().id, 1, 1e13);

  const yayin = [];
  const parsel = (k, ek) => { const r = satir(k); return { key: k, id: r.id, type: r.plot_type, tileX: r.tile_x, tileY: r.tile_y, w: r.width, h: r.height, px: r.tile_x * K, py: r.tile_y * K, pw: r.width * K, ph: r.height * K, ownerId: r.owner_id, ownerName: r.owner_name, zemin: r.zemin, ...ek }; };
  const scene = { id: 'meadowbrook', plots: [parsel('A'), parsel('Oda', { ownerId: 1 })], entities: new Map(), broadcast: (t, m) => yayin.push([t, m]) };
  const dunya = { content, scenes: new Map([['meadowbrook', scene]]) };
  const oyuncu = (characterId, tx, ty) => { const p = { characterId, x: (tx + 0.5) * K, y: (ty + 0.5) * K, gelen: [], skills: { level: () => 1, gain() {} }, inventory: { slots: [], hasAll: () => true } }; p.session = { send: (t, m) => p.gelen.push([t, m]) }; return p; };
  const kod = (p) => p.gelen.filter(([t]) => t === S2C.ERROR).map(([, m]) => m.code).join();
  const [A] = scene.plots;
  const dose = (p, objectId, cells) => { p.gelen.length = 0; yayin.length = 0; return requestFloor(dunya, scene, p, { objectId, cells }); };

  const sahip = oyuncu(1, 10, 20), yabanci = oyuncu(2, 11, 21), disarida = oyuncu(1, 5, 5), odada = oyuncu(1, 41, 21);
  dene('2.1 sahibi arazinin icinden her karesine doser: kayit, bellek ve yama ayni', () => {
    dose(sahip, 'floor_grass', [[10, 20], [15, 23]]);
    const beklenen = 'c......................c', y = yayin[0]?.[1].patch[0];
    return [A.zemin === beklenen && satir().zemin === beklenen && yayin.length === 1 && y.k === 'A' && y.z === beklenen, `${satir().zemin} ${kod(sahip)}`];
  });
  dene('2.2 ayni zemini yeniden dosemek yayin da hata da uretmez', () => [dose(sahip, 'floor_grass', [[10, 20]]) === true && !yayin.length && !sahip.gelen.length]);
  dene('2.3 baskasinin arazisi, arazinin disi, kiralik oda ve zemin olmayan yapi reddedilir', () => {
    const once = A.zemin;
    const s = [[yabanci, 'floor_grass', [[11, 21]]], [disarida, 'floor_grass', [[11, 21]]], [odada, 'floor_grass', [[41, 21]]], [sahip, 'fence_wood', [[11, 21]]], [sahip, 'yok', [[11, 21]]],
      [sahip, 'floor_grass', [[16, 20], [9, 20], [10, 24]]]].map(([p, o, c]) => { dose(p, o, c); return kod(p); });
    return [s.join() === [ERR.NOT_OWNER, ERR.NOT_ON_PLOT, ERR.NOT_ON_PLOT, ERR.NOT_FOUND, ERR.NOT_FOUND, ERR.NOT_ON_PLOT].join() && A.zemin === once && satir().zemin === once && !yayin.length, s.join()];
  });
  dene('2.4 bozuk mesaj coktu demek degil; tek mesajda en cok ZEMIN_KARE kare', () => {
    for (const c of [undefined, null, 'x', 5, {}, [null], [[1]], [['10', '20']], [[10.5, 20]], [[NaN, 20]], [[1e99, 20]]]) dose(sahip, 'floor_dirt', c);
    const once = A.zemin;
    dose(sahip, 'floor_dirt', [...Array.from({ length: Z.ZEMIN_KARE }, () => [0, 0]), [10, 20]]);
    return [A.zemin === once && once === 'c......................c', A.zemin];
  });
  dene('2.5 kur mesajiyla zemin kurulmaz (yapi satiri olusmaz)', () => {
    sahip.gelen.length = 0; requestBuild(dunya, scene, sahip, { objectId: 'floor_grass', tx: 11, ty: 21 });
    return [kod(sahip) === ERR.NOT_FOUND && db.prepare('SELECT COUNT(*) n FROM plot_objects').get().n === 0, kod(sahip)];
  });
  dene('2.6 paket: zemin yalniz sahipli ve dosenmis arazide', () => [
    !('z' in netPlot({ ...A, ownerId: null })) && !('z' in netPlot({ ...A, zemin: null })) && netPlot(A).z === A.zemin]);
  dene('2.7 arazi el degistirince yeni sahip duz topraktan baslar', () => {
    Depo.releasePlotToPool(A.id);
    const alindi = Depo.claimPlot(A.id, 2, 1e13);
    return [alindi && satir().owner_id === 2 && satir().zemin === null, `${satir().zemin}`];
  });
  dene('2.8 hepsini topraga cevirmek kaydi bosaltir', () => {
    Object.assign(A, { ownerId: 2, zemin: null });
    dose(yabanci, 'floor_grass', [[11, 21]]); const ara = satir().zemin;
    dose(yabanci, 'floor_dirt', [[11, 21]]);
    return [!!ara && satir().zemin === null && A.zemin === null && !('z' in yayin[0][1].patch[0])];
  });

  dene('2.9 sunucu yeniden acilinca zemin geri yuklenir; parselin olcusu degismisse toprak', () => {
    dose(yabanci, 'floor_grass', [[12, 22]]);
    const obje = (w) => ({ name: 'A', x: 10 * K, y: 20 * K, width: w * K, height: 4 * K, type: 'land', props: {} });
    const yukle = (w) => { const s = { id: 'meadowbrook', map: { width: 100, height: 100, objectLayers: { plots: [obje(w)] } } }; sessiz(() => loadPlots({ content, scenes: new Map([[s.id, s]]) })); return s.plots[0]; };
    const ayni = yukle(6), dar = yukle(5);
    return [ayni.ownerId === 2 && ayni.zemin === A.zemin && !!A.zemin && dar.zemin === null, `${ayni.zemin} / ${dar.zemin}`];
  });
  dene('2.10 eski kayda sutun eklenir, araziler durur', () => {
    db.exec('ALTER TABLE plots DROP COLUMN zemin');
    sessiz(() => { closeDatabase(); openDatabase(path.join(tmp, 'test.sqlite'), ROOT); });
    const r = getDb().prepare("SELECT * FROM plots WHERE plot_key = 'A'").get();
    return ['zemin' in r && r.zemin === null && r.owner_id === 2];
  });

  /* --- 3) Icerik -------------------------------------------------------------- */
  const menu = (p) => { p.gelen.length = 0; openBuildMenu(dunya, scene, p); return JSON.stringify(p.gelen); };
  dene('3.1 cim ve toprak menude, kendi basliginda ve bedava; kiralik odada yok', () => {
    const z = content.buildableList.filter((d) => d.kind === 'floor'), harf = Object.fromEntries(z.map((d) => [d.id, d.zemin]));
    const arazide = menu(yabanci), oda = menu(odada);
    return [z.length === 2 && harf.floor_grass === 'c' && harf.floor_dirt === Z.TOPRAK && z.every((d) => d.category === 'zemin' && !(d.cost || []).length)
      && z.every((d) => arazide.includes(`"${d.id}"`) && !oda.includes(`"${d.id}"`)) && oda.includes('fence_wood'), JSON.stringify(harf)];
  });
} finally {
  closeDatabase();
  fs.rmSync(tmp, { recursive: true, force: true });
}

/* --- 4) Cizim --------------------------------------------------------------- */
const { Data, PATHS, loadContentData, buildImageManifest, buildMaskManifest, loadImages, img } = await import('../client/js/assets.js');
const { ParselZemin } = await import('../client/js/render/parselZemin.js');
const { ClientWorld } = await import('../client/js/world.js');
const G = JSON.parse(fs.readFileSync(abs('data/plots.json'), 'utf8')).gorsel;
const URL_ = { toprak: PATHS.sprite(G.toprak), kenar: PATHS.sprite(G.kenar) };
for (const url of Object.values(URL_)) {
  const p = decodePNG(fs.readFileSync(abs(url))), cv = new Tuval();
  cv.width = p.width; cv.height = p.height;
  cv.getContext('2d').putImageData({ data: p.rgba, width: p.width, height: p.height }, 0, 0);
  RESIM.set(url, cv);
}
await loadContentData();
dene('4.0 toprak ve kenar on yuklemede; zemin resimlerine isik maskesi istenmez (dosyasi yok)', () => {
  const r = buildImageManifest({}), m = buildMaskManifest(), zemin = [...Object.values(URL_), PATHS.sprite('resources/floor_grass.png'), PATHS.sprite('resources/floor_dirt.png')];
  return [zemin.every((u) => r.includes(u) && !m.some((x) => x.includes(path.basename(u, '.png')))) && m.some((x) => x.includes('plot_stake'))];
});
const PW = 6, PH = 4;
const paket = (oid, zemin = null, k = 'A', tx = 2, ty = 3) => netPlot({ key: k, px: tx * K, py: ty * K, pw: PW * K, ph: PH * K, ownerId: oid, ownerName: 'Ayşe', derelictSince: null, zemin });
const cam = { x: 0, y: 0, w: 200, h: 160 };
const tuval = () => { const c = new Tuval(); c.width = cam.w; c.height = cam.h; return c; };
const alfa = (c, x, y) => c.px[(y * c.width + x) * 4 + 3];
const ciz = (Zm, plots) => { const c = tuval(); Zm.ciz(c.getContext('2d'), plots, cam); return c; };
dene('4.1 resim yuklenmeden cizilmez, hata yok', () => { const c = ciz(new ParselZemin(), [paket(1)]); return [!c.px.some(Boolean)]; });
await loadImages(Object.values(URL_));
/** Karede acik (saydam) piksel sayisi, tuvalin sol ustunden karo olarak. */
const acikPiksel = (c, tx, ty) => { let n = 0; for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) if (!alfa(c, tx * K + x, ty * K + y)) n++; return n; };
dene('4.2 sahipsiz arazi cim kalir; sahipli arazinin her pikseli toprak, disina tasmaz', () => {
  const bos = ciz(new ParselZemin(), [paket(null)]), dolu = ciz(new ParselZemin(), [paket(1)]);
  let ic = 0, dis = 0;
  for (let y = 0; y < cam.h; y++) for (let x = 0; x < cam.w; x++) if (alfa(dolu, x, y)) { if (x >= 2 * K && y >= 3 * K && x < (2 + PW) * K && y < (3 + PH) * K) ic++; else dis++; }
  return [!bos.px.some(Boolean) && ic === PW * PH * K * K && dis === 0, `${ic} ic, ${dis} dis`];
});
dene('4.3 cim dosenen kare acik kalir (haritanin cimi gorunur), komsulari kapali', () => {
  const c = ciz(new ParselZemin(), [paket(1, Z.zeminYaz(null, PW, PH, [[2, 1], [3, 1]], 'c'))]), hata = [];
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const cim = y === 1 && (x === 2 || x === 3), n = acikPiksel(c, 2 + x, 3 + y); if (n !== (cim ? K * K : 0)) hata.push(`${x},${y}: ${n}`); }
  return [!hata.length, hata.join(' ')];
});
dene('4.4 topragin cime bakan kenari ve capraz kosesi cimli, ortasi degil', () => {
  const c = ciz(new ParselZemin(), [paket(1, Z.zeminYaz(null, PW, PH, [[2, 1]], 'c'))]);
  const yesil = (x, y) => { const i = (y * c.width + x) * 4; return c.px[i + 1] > c.px[i]; };
  const say = (tx, ty) => { let n = 0; for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) if (yesil(tx * K + x, ty * K + y)) n++; return n; };
  const alt = say(2 + 2, 3 + 2), capraz = say(2 + 3, 3 + 2), orta = say(2 + 4, 3 + 2), sinir = say(2 + 4, 3);
  return [alt >= K && capraz > 0 && capraz < 6 && orta === 0 && sinir >= K, `alt ${alt}, capraz ${capraz}, orta ${orta}, parsel siniri ${sinir}`];
});
dene('4.5 arazi basina bir tuval, yalniz degisince yeniden dosenir; kare basina tek cizim', () => {
  const Zm = new ParselZemin(), W = new ClientWorld();
  W.sceneId = 'meadowbrook'; W.applyPlots({ sceneId: 'meadowbrook', plots: [paket(1), paket(2, null, 'B', 9, 3), paket(null, null, 'C', 2, 8)] });
  const olc = (fn) => { const a = { ...SAYAC }; fn(); return [SAYAC.cagri - a.cagri, SAYAC.tuval - a.tuval]; };
  const g = tuval().getContext('2d'), kare = () => Zm.ciz(g, W.plots, cam);
  const ilk = olc(kare), sonra = olc(kare);
  W.applyPlots({ sceneId: 'meadowbrook', patch: [paket(1, Z.zeminYaz(null, PW, PH, [[0, 0]], 'c'))] });
  const yama = olc(kare), yine = olc(kare);
  Zm.ciz(g, W.plots, { ...cam, x: 5000 });
  return [ilk[1] === 2 && sonra.join() === '2,0' && yama[1] === 0 && yama[0] > 20 && yine.join() === '2,0', `ilk ${ilk}, sonra ${sonra}, yama ${yama}, yine ${yine}`];
});

/* --- 5) Harita ve yuruyen ----------------------------------------------------- */
dene('5.1 arazilerin icinde kok salan sus, toplanacak ya da canavar yok', () => {
  const h = JSON.parse(fs.readFileSync(abs('assets/maps/meadowbrook_ovasi.tmj'), 'utf8'));
  const duz = (l) => l.flatMap((k) => (k.type === 'group' ? duz(k.layers) : [k]));
  const kat = duz(h.layers), plots = kat.find((l) => l.name === 'plots').objects, hata = [];
  let bakilan = 0;
  for (const l of kat.filter((k) => k.type === 'objectgroup' && k.name !== 'plots')) for (const o of l.objects) {
    if (!o.gid && l.name !== 'spawns') continue;
    bakilan++;
    const x = o.x + (o.gid ? o.width / 2 : (o.width ?? 0) / 2), y = o.gid ? o.y - 1 : o.y + (o.height ?? 0) / 2;
    const p = plots.find((q) => x > q.x && x < q.x + q.width && y > q.y && y < q.y + q.height);
    if (p) hata.push(`${p.name}: ${l.name} ${o.name || o.gid} ${Math.round(x / K)},${Math.round(y / K)}`);
  }
  return [plots.length === 44 && bakilan > 1000 && !hata.length, hata.slice(0, 5).join(' | ') || `${bakilan} nesne, ${plots.length} arazi`];
});
dene('5.2 yuruyen sahipli toprakta toz kaldirir; sahipsizde ve dosenmis cimde degil', () => {
  const W = new ClientWorld(); W.sceneId = 'meadowbrook';
  const bak = (p, x, y) => { W.applyPlots({ sceneId: 'meadowbrook', plots: [p] }); return W.parselTopragi(x * K + 8, y * K + 8); };
  const z = Z.zeminYaz(null, PW, PH, [[1, 1]], 'c');
  return [bak(paket(1), 2, 3) && !bak(paket(null), 2, 3) && !bak(paket(1, z), 3, 4) && bak(paket(1, z), 4, 4) && !bak(paket(1), 1, 3) && !bak(paket(1), 2 + PW, 3)];
});

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
