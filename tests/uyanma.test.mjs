/**
 * UYANMA: bayilan en yakin durakta (kasabanin yakininda meydanda) kendine gelir, Donus Tomari her yerden meydana goturur.
 * Sunucu gerekmez: gercek World, gercek haritalar, gecici veritabani. Tick elle kosar, zaman tick'le ilerler.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { S2C } from '../shared/protocol.js';
import { TILE_SIZE } from '../shared/constants.js';
import { Content } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { Mob, Player, ResourceNode } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { allStops, requestTravel } from '../server/game/travel.js';
import { handleUseItem } from '../server/game/actions.js';
import { uyanmaYeri } from '../server/game/uyanma.js';
import { openDatabase, closeDatabase } from '../server/db/database.js';
import { findOrCreatePlayer, createCharacter } from '../server/db/repositories.js';

const ROOT = path.resolve(import.meta.dirname, '..'), gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-uyanma-'));
let simdi = Date.now(); Date.now = () => simdi;
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const { log } = console; console.log = () => {};
openDatabase(path.join(gecici, 't.sqlite'), ROOT);
const content = new Content(ROOT), w = new World(content, ROOT, {}).load();
console.log = log;
console.log('=== UYANMA VE DONUS TOMARI ===\n');

const ova = w.defaultScene(), dukkan = [...w.scenes.values()].find((s) => s.indoor && s.map.walkPortals.length);
const meydan = ova.startPoint, duraklar = allStops(w).filter((d) => d.scene === ova);
const durak = (ad) => duraklar.find((d) => d.station.label === ad).station;
/** Tick yalniz oyuncunun bayilmasini sinasin: canavar, hava, pazar karismaz. */
const sessizAdim = () => { console.log = () => {}; simdi += 50; try { w._step(50, simdi); } finally { console.log = log; } };
let no = 0;
function oyuncu(scene, x, y, akce = 0) {
  const ad = `Uyan${++no}`, hesap = findOrCreatePlayer({ provider: 'dev', uid: ad, displayName: ad });
  const character = { ...createCharacter({ playerId: hesap.id, name: ad, sceneId: scene.id, x, y, appearance: {} }), coins: akce };
  const giden = [], session = { sceneId: scene.id, send: (t, m) => giden.push([t, m]), sendRaw() {} };
  const p = scene.addPlayer(new Player({ session, inventory: new Inventory(content), skills: new Skills(content), appearance: {}, character }));
  p.explored = new Set();
  return Object.assign(p, { giden });
}
const cik = (p) => { for (const s of w.scenes.values()) if (s.players.has(p.id)) s.removePlayer(p); };
const bildirim = (p, kind) => p.giden.filter(([t, m]) => t === S2C.TOAST && (!kind || m.kind === kind)).map(([, m]) => m.text);
const yakinMi = (p, n, pay = 1) => Math.hypot(p.x - n.x, p.y - n.y) <= pay;

/* --- 1. yer secimi --- */
{
  ok('1.0 Haritada bes durak var', duraklar.length === 5, duraklar.map((d) => d.station.label).join(', '));
  for (const { station: d } of duraklar) {
    const y = uyanmaYeri(ova, d.x + 60, d.y + 60);
    ok(`1.1 ${d.label} yaninda bayilan orada uyanir, 1 karo guneyinde`, y.scene === ova && y.ad === d.label && y.x === d.x && y.y === d.y + TILE_SIZE, `${y.ad}`);
  }
  const m = uyanmaYeri(ova, meydan.x + 200, meydan.y - 300);
  ok('1.2 Kasabanin yakininda bayilan meydanda uyanir', m.ad === 'Kasaba Meydanı' && m.x === meydan.x && m.y === meydan.y, m.ad);
  // Butun haritayi 8 karoda bir gez: secilen her zaman en yakini
  const adaylar = [{ ad: 'Kasaba Meydanı', ...meydan }, ...duraklar.map((d) => ({ ad: d.station.label, x: d.station.x, y: d.station.y + TILE_SIZE }))];
  const yanlis = [], secilen = new Set();
  for (let y = 0; y < ova.map.height * 16; y += 128) for (let x = 0; x < ova.map.width * 16; x += 128) {
    const enYakin = Math.min(...adaylar.map((a) => Math.hypot(a.x - x, a.y - y))), s = uyanmaYeri(ova, x, y); secilen.add(s.ad);
    if (Math.abs(Math.hypot(s.x - x, s.y - y) - enYakin) > 0.001) yanlis.push(`${x / 16},${y / 16}`);
  }
  ok('1.3 Haritanin her yerinde en yakin uyanma yeri secilir, altisi da kullanilir', !yanlis.length && secilen.size === 6, `${yanlis.length} yanlis, ${[...secilen].join(', ')}`);
  const ic = [...w.scenes.values()].filter((s) => s.indoor && !s.def.disari).map((s) => uyanmaYeri(s, 50, 50));
  ok('1.4 Dukkan ve bina iclerinin hepsinden meydana', ic.length > 5 && ic.every((y) => y.scene === ova && y.x === meydan.x && y.y === meydan.y), `${ic.length} ic mekan`);
  const magara = [...w.scenes.values()].filter((s) => s.def.disari).map((s) => uyanmaYeri(s, 50, 50).ad);
  ok('1.4b "disari"si olan katlardan (magara) kapisina en yakin duraga', magara.length === 3 && magara.every((ad) => ad === 'Dağ Yolu Durağı'), magara.join());
  const kopuk = uyanmaYeri({ startPoint: { x: 11, y: 22 }, def: { name: 'Bos' }, world: null }, 500, 500);
  ok('1.5 Dunyasi ya da duragi olmayan sahnede baslangic noktasi', kopuk.x === 11 && kopuk.y === 22 && /Bos/.test(kopuk.ad), kopuk.ad);
  ok('1.6 Uyanma yerlerinin hepsi bos karoda', adaylar.every((a) => !ova.collider.blocked(a.x - 5, a.y - 6, a.x + 5, a.y)));
}

/* --- 2. ayni sahnede bayilma --- */
{
  const d = durak('Dağ Yolu Durağı'), p = oyuncu(ova, d.x + 500, d.y + 200, 200);
  p.inventory.add('axe_copper', 1); p.inventory.equipFromSlot(p.inventory.slots.findIndex((s) => s?.item === 'axe_copper'));
  p.hp = 0; ova._playerDown(p);
  ok('2.1 Kirda bayilan en yakin durakta, ayni anda', yakinMi(p, { x: d.x, y: d.y + 16 }) && ova.players.has(p.id), `${Math.round(p.x / 16)},${Math.round(p.y / 16)}`);
  ok('2.2 Yazi yeri soyler, sahne karti cikmaz', bildirim(p, 'down').join() === 'Bayıldın. Kendine geldiğin yer: Dağ Yolu Durağı.' && !p.giden.some(([t]) => t === S2C.SCENE_CHANGE), bildirim(p, 'down').join());
  ok('2.3 Bedel eskisi gibi: %40 can, 200 akcenin %5i, alet yipranir', p.hp === Math.round(p.maxHp * 0.4) && p.coins === 190 && bildirim(p, 'warn').some((t) => /10 akçe/.test(t) && /yıprandı/.test(t)), `${p.hp}/${p.maxHp}, ${p.coins} akce, ${bildirim(p, 'warn')}`);
  ok('2.4 Chunk kaydi yeni yerde: durakta gorunur', ova.entitiesNear(d.x, d.y, 40).includes(p) && !ova.entitiesNear(d.x + 500, d.y + 200, 40).includes(p));
  ok('2.5 Bayilma isareti asili kalmaz', !p.down); cik(p);
}

/* --- 3. ic mekanda bayilma: sahne degisir --- */
{
  const p = oyuncu(dukkan, dukkan.startPoint.x, dukkan.startPoint.y, 1000);
  const m = dukkan.addEntity(new Mob(content.mobs.mob_wolf, p.x + 10, p.y)); Object.assign(m, { ai: 'chase', targetId: p.id, attackReadyAt: 0, nextThinkAt: Infinity });
  p.hp = 0; dukkan._playerDown(p);
  const can = p.hp, akce = p.coins;
  ok('3.1 Tick bitene kadar isaretli', p.down === true && dukkan.players.has(p.id));
  dukkan._playerDown(p);
  ok('3.2 Ayni tickte ikinci bayilma yok: bedel bir kez', p.coins === akce && akce === 960 && w.travelQueue.filter((t) => t.player === p).length === 1, `${akce} -> ${p.coins}`);
  dukkan._mobAttack(m, simdi, null);
  ok('3.3 Bayginken canavar vuramaz, fark edemez', p.hp === can && dukkan._nearestPlayer(m, 500) === null && dukkan._nearestPlayer(m, 500, true) === null);
  dukkan.fires.push({ x: p.x, y: p.y, until: simdi + 9999, radius: 50, dps: 9999, lightRadius: 80 }); dukkan._tickFires(simdi, 50); dukkan.fires.length = 0;
  ok('3.4 Bayginken ates yakmaz', p.hp === can);
  dukkan.removeEntity(m); sessizAdim();
  ok('3.5 Tick sonunda meydandadir, isaret kalkar', ova.players.has(p.id) && !dukkan.players.has(p.id) && yakinMi(p, meydan) && !p.down && p.session.sceneId === ova.id, `${p.session.sceneId} ${Math.round(p.x / 16)},${Math.round(p.y / 16)}`);
  const sira = p.giden.map(([t]) => t), kart = sira.indexOf(S2C.SCENE_CHANGE), yazi = p.giden.findIndex(([t, x]) => t === S2C.TOAST && x.kind === 'down'), bedel = p.giden.findIndex(([t, x]) => t === S2C.TOAST && /bedeli/.test(x.text));
  ok('3.6 Yazilar sahne degistikten sonra yollanir, birer kez', kart >= 0 && yazi > kart && bedel > kart && bildirim(p, 'down').length === 1 && bildirim(p, 'down')[0] === 'Bayıldın. Kendine geldiğin yer: Kasaba Meydanı.', `${kart} ${yazi} ${bedel} ${bildirim(p, 'down')}`);
  cik(p);
}
{ // 3.7 Kapidan gecerken bayilan kapiya degil duraga gider
  const kapi = ova.map.portals.find((k) => k.to && w.scenes.has(k.to)), p = oyuncu(ova, kapi.cx, kapi.cy + 20);
  ok('3.7a Kapi siraya girer', w.queueTravel(p, ova, kapi, 'use') === true && w.queueTravel(p, ova, kapi, 'use') === false);
  p.hp = 0; ova._playerDown(p); sessizAdim();
  ok('3.7b Kapidan gecerken bayilan yerinde uyanir, kapidan gecmez', ova.players.has(p.id) && !w.scenes.get(kapi.to).players.has(p.id) && yakinMi(p, uyanmaYeri(ova, kapi.cx, kapi.cy + 20)), `${p.session.sceneId}`); cik(p);
  const q = oyuncu(dukkan, dukkan.startPoint.x, dukkan.startPoint.y), cikis = dukkan.map.walkPortals[0];
  w.queueTravel(q, dukkan, cikis, 'walk'); q.hp = 0; dukkan._playerDown(q); sessizAdim();
  ok('3.7c Dukkandan cikarken bayilan meydanda uyanir', ova.players.has(q.id) && yakinMi(q, meydan) && bildirim(q, 'down').length === 1); cik(q);
}
{ // 3.8 Siradayken baglantisi kopan
  const p = oyuncu(dukkan, dukkan.startPoint.x, dukkan.startPoint.y); p.hp = 0; dukkan._playerDown(p); cik(p); sessizAdim();
  ok('3.8 Bayilinca kopan oyuncu hayalet birakmaz', ![...w.scenes.values()].some((s) => s.players.has(p.id)) && !w.travelQueue.length);
}

{ // 3.11 "disari"si olan ic mekanda bayilan, o noktaya en yakin durakta uyanir (Meadowbrook 149,15.5)
  const eski = dukkan.def;
  ova.map.entries.push({ name: 'deneme_disari', x: 149 * TILE_SIZE, y: 15.5 * TILE_SIZE });
  dukkan.def = { ...eski, disari: { sahne: ova.id, giris: 'deneme_disari' } };
  const p = oyuncu(dukkan, dukkan.startPoint.x, dukkan.startPoint.y); p.hp = 0; dukkan._playerDown(p); sessizAdim();
  const d = durak('Dağ Yolu Durağı'), kart = p.giden.findIndex(([t]) => t === S2C.SCENE_CHANGE), yazi = p.giden.findIndex(([t, x]) => t === S2C.TOAST && x.kind === 'down');
  ok('3.11a Dag Yolu Duragi nda uyanir', ova.players.has(p.id) && yakinMi(p, { x: d.x, y: d.y + TILE_SIZE }), `${p.session.sceneId} ${Math.round(p.x / 16)},${Math.round(p.y / 16)}`);
  ok('3.11b Bildirim sahne degisiminden sonra gider', kart >= 0 && yazi > kart && bildirim(p, 'down').join() === 'Bayıldın. Kendine geldiğin yer: Dağ Yolu Durağı.', `${kart} ${yazi} ${bildirim(p, 'down')}`);
  cik(p); dukkan.def = eski; ova.map.entries.pop();
  ok('3.11c disari si olmayan ic mekanda meydan', uyanmaYeri(dukkan, 50, 50).ad === 'Kasaba Meydanı');
}

/** Yarim kalmis uretim: malzeme ve ucret geri verilecek. */
const uretiyor = (p) => { p.action = { kind: 'craft', targetId: null, endsAt: simdi + 9999, refund: [{ item: 'bread', qty: 2 }], refundCoins: 7 }; return p; };
const adet = (p, id) => p.inventory.slots.reduce((n, s) => n + (s?.item === id ? s.qty : 0), 0);
for (const [ad, scene] of [['kirda', ova], ['dukkanda', dukkan]]) {
  const p = uretiyor(oyuncu(scene, scene === ova ? meydan.x + 600 : dukkan.startPoint.x, scene === ova ? meydan.y : dukkan.startPoint.y)); p.hp = 0; scene._playerDown(p); sessizAdim();
  ok(`3.9 Uretirken ${ad} bayilanin malzemesi ve ucreti bir kez geri gelir`, p.action === null && adet(p, 'bread') === 2 && p.coins === 7, `${adet(p, 'bread')} ekmek, ${p.coins} akce`); cik(p);
}
{ // 3.10 Yildirim baygini carpmaz
  const p = oyuncu(ova, meydan.x + 100, meydan.y + 100), agac = new ResourceNode(content.nodes.tree_oak, p.x, p.y), eski = [ova.weather, ova.entitiesNear, ova.nextBoltAt, ova.fires];
  Object.assign(ova, { weather: 'storm', entitiesNear: () => [agac], fires: [] });
  const carp = (down) => { p.hp = p.maxHp; p.down = down; agac.state = 'full'; ova.nextBoltAt = 1; ova._tickLightning(simdi); return p.maxHp - p.hp; };
  const baygin = carp(true), ayik = carp(false); delete ova.entitiesNear; [ova.weather, , ova.nextBoltAt, ova.fires] = eski;
  ok('3.10 Yildirim baygini atlar, ayaktakini carpar', baygin === 0 && ayik > 0, `${baygin} / ${ayik} can`); cik(p);
}

/* --- 4. Donus Tomari --- */
const tomarli = (scene, x, y) => { const p = oyuncu(scene, x, y); p.inventory.add('scroll_recall', 2); return p; };
const tomar = (p) => p.inventory.slots.reduce((n, s) => n + (s?.item === 'scroll_recall' ? s.qty : 0), 0), yuva = (p) => p.inventory.slots.findIndex((s) => s?.item === 'scroll_recall');
{
  const p = tomarli(ova, durak('Vadi Yolu Durağı').x, durak('Vadi Yolu Durağı').y + 40);
  const sonuc = handleUseItem(ova, p, { slot: yuva(p) });
  ok('4.1 Kirda: meydana, bir tomar harcanir, kart cikmaz', sonuc === true && yakinMi(p, meydan) && tomar(p) === 1 && ova.entitiesNear(meydan.x, meydan.y, 40).includes(p) && !p.giden.some(([t]) => t === S2C.SCENE_CHANGE), `${tomar(p)} tomar`); cik(p);
  const q = tomarli(dukkan, dukkan.startPoint.x, dukkan.startPoint.y);
  const s2 = handleUseItem(dukkan, q, { slot: yuva(q) }); sessizAdim();
  ok('4.2 Dukkanda: kasaba meydanina, bir tomar harcanir', s2 === true && ova.players.has(q.id) && yakinMi(q, meydan) && tomar(q) === 1, `${q.session.sceneId}, ${tomar(q)} tomar`); cik(q);
  const r = tomarli(dukkan, dukkan.startPoint.x, dukkan.startPoint.y);
  w.queueTravel(r, dukkan, dukkan.map.walkPortals[0], 'walk');
  const s3 = handleUseItem(dukkan, r, { slot: yuva(r) });
  ok('4.3 Yolculuk zaten siradaysa tomar harcanmaz', s3 === false && tomar(r) === 2); sessizAdim(); cik(r);
}

{ // Yolculuk sirasi: araba ve tomar
  const d = durak('Köy Yolu Durağı'), p = tomarli(ova, d.x, d.y + 16); p.coins = 100;
  const git = () => requestTravel(w, ova, p, { stationId: d.id, stopId: durak('Kasaba Durağı').id });
  const ilk = git(), ikinci = git(), ucret = content.travel.prices.city;
  ok('4.4 Ayni anda iki kez istenen araba bir kez ucret alir', ilk === true && ikinci === false && p.coins === 100 - ucret, `${p.coins} akce, ucret ${ucret}`);
  ok('4.5 Araba siradayken kirda tomar harcanmaz', handleUseItem(ova, p, { slot: yuva(p) }) === false && tomar(p) === 2 && yakinMi(p, { x: d.x, y: d.y + 16 }, 20));
  sessizAdim(); ok('4.6 Araba yine duragina goturur', yakinMi(p, { x: durak('Kasaba Durağı').x, y: durak('Kasaba Durağı').y + 16 }, 20)); cik(p);
  const u = uretiyor(tomarli(ova, meydan.x + 600, meydan.y)); handleUseItem(ova, u, { slot: yuva(u) });
  ok('4.7 Uretirken tomar: is iptal, malzeme geri gelir, meydandadir', u.action === null && adet(u, 'bread') === 2 && u.coins === 7 && yakinMi(u, meydan)); cik(u);
}

closeDatabase(); fs.rmSync(gecici, { recursive: true, force: true });
console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
