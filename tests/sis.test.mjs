/**
 * SAHNEYE OZEL KESIF SISI ve buyuk M haritasi. Sunucu gerekmez.
 *
 *   4.1 sis yazmayan sahne: izgara, acilan hucreler ve maske eskisiyle birebir
 *   4.2 eski kayitli maske ayni sahnede aynen cozulur
 *   4.3 768 x 672, hucre 8: 96 x 84, maske <= 1400 karakter
 *   4.4 acilan hucreler 40 x 22 karoluk dikdortgende (tasma en cok bir hucre)
 *   4.5 bozuk sis (sayi degil, ya da acilan alan hucrenin yarisindan dar): icerik denetiminde Turkce hata
 *   4.6 haritaOlcegi; 4.8 yakinlik kademeleri, kaydirma ve imlece yakinlasma
 *   4.7 istemci: yeni sahnenin haritasi inerken acilan hucreler kaybolmaz (araba, kapi)
 *   4.9 sunucu: acilan yer oyuncuyla birlikte kaydedilir; degisiklik yoksa yazilmaz, son hucreler kaybolmaz
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fogGridSize, fogIndexAt, fogCellsAround, encodeFog, decodeFog, sisOlcusu } from '../shared/fog.js';
import { haritaOlcegi, haritaKademeleri, haritaYeri, haritaYakinlas } from '../shared/bolgeHaritasi.js';
import { FOG_CELL_TILES, FOG_REVEAL_TILES, TILE_SIZE } from '../shared/constants.js';
import { Content, sahneleriAyir } from '../server/content/content.js';
import { fogInfo, tickExplore, gridOf, enterScene } from '../server/game/explore.js';
import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { Session } from '../server/net/session.js';
import { openDatabase, closeDatabase, getDb } from '../server/db/database.js';
import { findOrCreatePlayer, createCharacter, loadExplored } from '../server/db/repositories.js';

let pass = 0, fail = 0;
const ok = (ad, kosul, ek = '') => {
  if (kosul) { pass++; console.log(`  ok   ${ad}`); }
  else { fail++; console.log(`  HATA ${ad} ${ek}`); }
};
const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Degisiklikten ONCE eski kodla uretilmis sabit ornekler. */
const ESKI_HUCRELER = [686, 687, 688, 718, 719, 720, 721, 749, 750, 751, 752, 753, 782, 783, 784, 785, 815, 816];
const ESKI_MASKE = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMABAADAAwAA4AMAAMADAACAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

/* 4.1 */
const bos = sisOlcusu({});
ok('4.1a varsayilan olcu', esit(bos, { hucre: FOG_CELL_TILES, genis: FOG_REVEAL_TILES, yuksek: FOG_REVEAL_TILES, daire: true })
  && esit(sisOlcusu(undefined), bos));
const g = fogGridSize(128, 128, bos.hucre);
ok('4.1b izgara ayni', esit(g, { w: 32, h: 32 }) && esit(fogGridSize(128, 128), g));
ok('4.1c acilan hucreler ayni',
  esit(fogCellsAround(1000, 1500, 16, g, bos), ESKI_HUCRELER)
  && esit(fogCellsAround(1000, 1500, 16, g, 7), ESKI_HUCRELER));
const g2 = fogGridSize(100, 70);
ok('4.1d kenardaki acilis ayni',
  esit(fogCellsAround(5, 1100, 16, g2, bos), [375, 376, 400, 401, 425, 426]) && fogIndexAt(1000, 1100, 16, g2) === 440);
ok('4.1e maske ayni', encodeFog(ESKI_HUCRELER, 1024) === ESKI_MASKE, encodeFog(ESKI_HUCRELER, 1024));

/* Sunucu: tam maske ve delta, sis yazan ve yazmayan sahnede */
const sahne = (w, h, sis) => ({ map: { width: w, height: h }, def: sis ? { sis } : {} });
const oyuncu = (x, y) => {
  const giden = [];
  return { x, y, explored: new Set(), fogCheckAt: 0, giden, session: { send: (t, m) => giden.push(m) } };
};
const eski = oyuncu(1000, 1500);
tickExplore(sahne(128, 128), eski, 1000);
ok('4.1f delta ve tam maske ayni', esit(eski.giden, [{ add: ESKI_HUCRELER }])
  && esit(fogInfo(sahne(128, 128), eski), { fog: { w: 32, h: 32, cells: ESKI_MASKE } }));

const netInfo = (def) => Scene.prototype.netInfo.call({
  id: 'x', def, map: {}, timeOfDay: 0, content: {}, currentLight: () => 1, phaseId: () => 'gun',
});
ok('4.1g sis yazmayan sahne bilgisinde sis alani yok', !('sis' in netInfo({ name: 'x' })));

/* 4.2 */
const geri = decodeFog(ESKI_MASKE, g.w * g.h);
ok('4.2 eski kayit aynen cozulur', esit([...geri], ESKI_HUCRELER));

/* 4.3 */
const SIS = { hucre: 8, genis: 20, yuksek: 11 };
const olcu = sisOlcusu({ sis: SIS });
ok('4.3a sahne olcusu', esit(olcu, { ...SIS, daire: false }));
const b = fogGridSize(768, 672, olcu.hucre);
ok('4.3b izgara 96 x 84', esit(b, { w: 96, h: 84 }), JSON.stringify(b));
const hepsi = new Set(Array.from({ length: b.w * b.h }, (_, i) => i));
ok('4.3c maske <= 1400', encodeFog(hepsi, b.w * b.h).length <= 1400, `${encodeFog(hepsi, b.w * b.h).length}`);
ok('4.3d hucre indeksi 8 karoluk', fogIndexAt(384 * 16, 336 * 16, 16, b, 8) === 42 * 96 + 48);

/* 4.4 - karonun ortasinda duran oyuncu */
const [PX, PY] = [384.5 * TILE_SIZE, 336.5 * TILE_SIZE];
const acilan = fogCellsAround(PX, PY, TILE_SIZE, b, olcu);
const kutu = (liste) => {
  const xs = liste.map((i) => i % b.w), ys = liste.map((i) => Math.floor(i / b.w));
  return { x0: Math.min(...xs) * 8, x1: (Math.max(...xs) + 1) * 8, y0: Math.min(...ys) * 8, y1: (Math.max(...ys) + 1) * 8 };
};
const k = kutu(acilan);
ok('4.4a tasma en cok bir hucre', k.x0 >= 364.5 - 8 && k.x1 <= 404.5 + 8 && k.y0 >= 325.5 - 8 && k.y1 <= 347.5 + 8, JSON.stringify(k));
ok('4.4b her hucrenin merkezi dikdortgende', acilan.every((i) =>
  Math.abs((i % b.w + 0.5) * 8 - 384.5) <= 20 && Math.abs((Math.floor(i / b.w) + 0.5) * 8 - 336.5) <= 11));
ok('4.4c dikdortgen dolu (daire degil)', acilan.length === ((k.x1 - k.x0) / 8) * ((k.y1 - k.y0) / 8) && acilan.length === 10,
  `${acilan.length}`);

const buyuk = oyuncu(PX, PY);
tickExplore(sahne(768, 672, SIS), buyuk, 1000);
const tam = fogInfo(sahne(768, 672, SIS), buyuk).fog;
ok('4.4d sunucu delta ve maskede ayni izgara', esit(buyuk.giden, [{ add: acilan }])
  && tam.w === 96 && tam.h === 84 && esit([...decodeFog(tam.cells, 96 * 84)], acilan)
  && esit(gridOf(sahne(768, 672, SIS)), b));
ok('4.4e sahne bilgisi sis olcusunu tasir', esit(netInfo({ name: 'x', sis: SIS }).sis, olcu));

/* 4.5 */
const denetle = (sis) => sahneleriAyir({ scenes: [{ id: 'ova', default: true, sis }] }).hatalar;
ok('4.5a gecerli ve yazilmamis sis hatasiz', denetle(SIS).length === 0 && denetle(undefined).length === 0);
for (const [ad, sis] of [
  ['sifir', { ...SIS, hucre: 0 }], ['eksi', { ...SIS, genis: -3 }], ['metin', { ...SIS, yuksek: '11' }],
  ['eksik alan', { hucre: 8 }], ['nesne degil', 'buyuk'], ['null', null],
]) {
  const h = denetle(sis);
  ok(`4.5b bozuk sis (${ad}) Turkce hata`, h.length > 0 && h.every((m) => /sahne "ova".*"sis.*tam sayı olmalı/.test(m)), JSON.stringify(h));
}

// Hucrenin merkezi oyuncudan en cok yarim hucre uzaktadir: daha dar bir alan bulundugu hucreyi bile acmayabilir
ok('4.5c genis ve yuksek hucrenin yarisi kadar olabilir', [{ hucre: 8, genis: 4, yuksek: 4 }, { hucre: 7, genis: 4, yuksek: 4 }, { hucre: 1, genis: 1, yuksek: 1 }].every((s) => denetle(s).length === 0));
for (const [ad, sis, enAz] of [['genis', { hucre: 8, genis: 3, yuksek: 11 }, 4], ['yuksek', { hucre: 8, genis: 20, yuksek: 3 }, 4], ['tek hucre', { hucre: 7, genis: 3, yuksek: 3 }, 4]]) {
  const h = denetle(sis);
  ok(`4.5d yarim hucreden dar sis (${ad}) Turkce hata`, h.length === 1 && /sahne "ova".*"sis.*"genis" ve "yuksek" en az "hucre" değerinin yarısı/.test(h[0]) && h[0].includes(`(${enAz})`), JSON.stringify(h));
}

/* 4.6 - panel tuvali 384 x 384 (client/index.html) */
ok('4.6a 768 x 672 panele sigar', haritaOlcegi(768, 672, 384, 384) === 0.5);
ok('4.6b bugunku haritalarda bugunku olcek', [[128, 128, 3], [96, 64, 4], [24, 18, 16], [512, 512, 0.75]]
  .every(([w, h, olcek]) => haritaOlcegi(w, h, 384, 384) === olcek));

/* 4.7 - main.js'in kendi loadScene'i, gercek World ve gec inen harita ile. Sunucu tam maskeyi sahneyle, vardigin
 * yerin hucrelerini hemen ardindan yollar; ikincisi harita inerken gelir ve bir daha yollanmaz. */
{
  registerHooks({ resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: new URL(`..${s}`, import.meta.url).href, shortCircuit: true } : sonraki(s, c); } });
  const { ClientWorld } = await import('../client/js/world.js');
  const metin = /async function loadScene[\s\S]*?\n}/.exec(fs.readFileSync(new URL('../client/js/main.js', import.meta.url), 'utf8').replaceAll('\r', ''))[0];
  const world = new ClientWorld(); world.setMap = () => {}; world.applyPlots = () => {};
  let indi; const inen = new Promise((r) => { indi = r; });
  const loadScene = new Function('world', 'haritaOnbellek', 'renderer', 'net', 'applySceneTime', `let yuklemeSirasi = 0;\n${metin}\nreturn loadScene;`)(world, { getir: () => inen }, { setTilemap() {} }, { serverTimeOffset: 0 }, () => {});
  world.applyFog({ w: 32, h: 32, cells: encodeFog([1, 2, 3], 1024) }, null);
  const biter = loadScene({ id: 'ova', map: 'x.tmj', sis: SIS, fog: { w: 96, h: 84, cells: encodeFog([10, 11], 96 * 84) } });
  world.revealFog([500, 501]);
  indi({ map: {}, tilemap: {} }); await biter;
  ok('4.7 harita inerken acilan hucreler kalir, eski sahneninkiler gider', esit([...world.fog.cells].sort((a, b) => a - b), [10, 11, 500, 501]) && world.fog.w === 96 && world.fog.hucre === 8, JSON.stringify([...world.fog.cells]));
}

/* 4.8 - M haritasi yakinlasir: ilk kademe bolgenin tamami, sonrakiler karo basina TAM SAYI piksel */
{
  const K = haritaKademeleri(768, 672, 444, 444);
  ok('4.8a buyuk bolge: tamami, sonra 1 2 3 4', K[0] === 444 / 768 && esit(K.slice(1), [1, 2, 3, 4]), JSON.stringify(K));
  ok('4.8b kucuk harita tam sayi olcekte durur', esit(haritaKademeleri(128, 128, 444, 444), [3, 4]) && esit(haritaKademeleri(24, 18, 444, 444), [18]));
  ok('4.8c sik ekranda kademeler de iki kat', esit(haritaKademeleri(768, 672, 888, 888, 2).slice(1), [2, 4, 6, 8]));
  ok('4.8d sigan harita ortada', esit(haritaYeri(128, 128, 444, 444, 3, 5, 5), { ox: 30, oy: 30, cx: 64, cy: 64 }));
  const orta = haritaYeri(768, 672, 444, 444, 2, 566, 128), kose = haritaYeri(768, 672, 444, 444, 2, 0, 9999);
  ok('4.8e izlenen karo ortada, konum tam piksel', orta.ox === 222 - 1132 && orta.oy === 222 - 256 && orta.cx === 566 && orta.cy === 128, JSON.stringify(orta));
  ok('4.8f harita kenarindan disari kaydirilmaz', kose.ox === 0 && kose.oy === 444 - 1344 && kose.cx === 111, JSON.stringify(kose));
  // imlecin altindaki karo yakinlasinca da imlecin altinda kalir (kenara dayanmadikca)
  const once = haritaYeri(768, 672, 444, 444, 2, 400, 300), m = haritaYakinlas(once, 2, 3, 100, 330, 444, 444), sonra = haritaYeri(768, 672, 444, 444, 3, m.cx, m.cy);
  ok('4.8g imlece yakinlasir', Math.abs((100 - once.ox) / 2 - (100 - sonra.ox) / 3) < 0.5 && Math.abs((330 - once.oy) / 2 - (330 - sonra.oy) / 3) < 0.5);
}

/* 4.9 - gercek World.savePlayer/saveAll ve Session kapanisi, gecici veritabani. Yazmalari veritabani sayar (tetikleyici). */
{
  const KOK = path.resolve(import.meta.dirname, '..'), gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-sis-')), { log, error } = console;
  console.log = () => {}; openDatabase(path.join(gecici, 'sis.sqlite'), KOK); console.log = log;
  const db = getDb(), content = new Content(KOK), w = new World(content, KOK, {});
  db.exec('CREATE TABLE yazma (n INTEGER); INSERT INTO yazma VALUES (0)');
  for (const olay of ['INSERT', 'UPDATE']) db.exec(`CREATE TRIGGER say_${olay} AFTER ${olay} ON map_explored BEGIN UPDATE yazma SET n = n + 1; END`);
  const yazma = () => db.prepare('SELECT n FROM yazma').get().n;
  const ova = { id: 'meadowbrook', ...sahne(768, 672, SIS), players: new Map(), removePlayer(p) { this.players.delete(p.id); }, broadcast() {} };
  w.scenes.set(ova.id, ova); w.defaultScene = () => ova;
  let no = 0;
  const gir = (oturum = { send() {} }) => {
    const satir = createCharacter({ playerId: findOrCreatePlayer({ provider: 'dev', uid: `sis${++no}` }).id, name: `Sis${no}`, sceneId: ova.id, x: PX, y: PY, appearance: {} });
    const p = new Player({ session: oturum, character: satir, inventory: new Inventory(content), skills: new Skills(content), appearance: {} });
    p.id = no; ova.players.set(p.id, p); enterScene(p, ova); return p;
  };
  /** Oyuncu o karoya yurumus gibi: cevresindeki hucreler acilir. */
  const gez = (p, tx) => { Object.assign(p, { x: tx * TILE_SIZE, y: PY, fogCheckAt: 0 }); tickExplore(ova, p, Date.now()); };
  const kayitli = (p) => esit([...decodeFog(loadExplored(p.characterId, ova.id), 96 * 84)], [...p.explored].sort((a, b) => a - b));

  const p = gir();
  w.savePlayer(p, ova.id);
  ok('4.9a hicbir yer acilmadan kayit: sis yazilmaz', yazma() === 0 && loadExplored(p.characterId, ova.id) === '');
  gez(p, 384); w.savePlayer(p, ova.id);
  ok('4.9b savePlayer acilan yeri yazar', yazma() === 1 && p.explored.size > 0 && kayitli(p), `${yazma()} yazma, ${p.explored.size} hucre`);
  w.savePlayer(p, ova.id); gez(p, 384); w.savePlayer(p, ova.id);
  ok('4.9c degisiklik yoksa yazilmaz', yazma() === 1, `${yazma()} yazma`);
  const once = p.explored.size; gez(p, 500); w.savePlayer(p, ova.id);
  ok('4.9d kayittan sonra acilan hucre sonraki kayitta yazilir', yazma() === 2 && p.explored.size > once && kayitli(p), `${yazma()} yazma, ${once} -> ${p.explored.size}`);
  gez(p, 600); console.log = () => {}; w.saveAll(); console.log = log;
  ok('4.9e saveAll (30 saniyede bir, sunucu kapanirken) yazar', yazma() === 3 && kayitli(p), `${yazma()} yazma`);

  // Yazma hata verirse "kaydedildi" sayilmaz; karakter kaydi da onu, o da karakter kaydini durdurmaz
  const hatalar = []; console.error = (...m) => hatalar.push(m.join(' '));
  gez(p, 700); db.exec("CREATE TRIGGER bozuk BEFORE UPDATE ON map_explored BEGIN SELECT RAISE(ABORT, 'disk dolu'); END");
  p.coins = 77; w.savePlayer(p, ova.id);
  const bozukken = { dirty: p.exploredDirty, akce: db.prepare('SELECT coins FROM characters WHERE id = ?').get(p.characterId).coins, hata: hatalar.length };
  db.exec('DROP TRIGGER bozuk'); w.savePlayer(p, ova.id);
  ok('4.9f yazma hata verirse sonraki kayitta yeniden denenir', bozukken.dirty && bozukken.akce === 77 && bozukken.hata === 1 && yazma() === 4 && kayitli(p), JSON.stringify(bozukken));
  gez(p, 100); db.exec("CREATE TRIGGER bozuk BEFORE UPDATE ON characters BEGIN SELECT RAISE(ABORT, 'disk dolu'); END");
  w.savePlayer(p, ova.id); db.exec('DROP TRIGGER bozuk');
  ok('4.9g karakter kaydi hata verse de acilan yer yazilir', yazma() === 5 && kayitli(p) && hatalar.length === 2, `${yazma()} yazma, ${hatalar.length} hata`);
  console.error = error;

  // Baglanti kopusu: son acilan hucreler bir kez yazilir
  const oturum = new Session({ on() {}, readyState: 1, send() {}, close() {} }, { world: w, content, config: {} }), q = gir(oturum);
  Object.assign(oturum, { player: q, sceneId: ova.id });
  gez(q, 384); w.savePlayer(q, ova.id); const kopmadan = yazma(); gez(q, 420);
  console.log = () => {}; oturum._onClose(); oturum._onClose(); console.log = log;
  ok('4.9h baglanti kopunca son hucreler bir kez yazilir', yazma() === kopmadan + 1 && kayitli(q) && !ova.players.has(q.id), `${yazma() - kopmadan} yazma`);
  const r = gir(oturum); gez(r, 384); w.savePlayer(r, ova.id); const temiz = yazma();
  console.log = () => {}; Object.assign(oturum, { player: r, closed: false }); oturum._onClose(); console.log = log;
  ok('4.9i kopusta yeni hucre yoksa yazilmaz', yazma() === temiz, `${yazma() - temiz} yazma`);

  console.log = () => {}; closeDatabase(); console.log = log; fs.rmSync(gecici, { recursive: true, force: true });
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
