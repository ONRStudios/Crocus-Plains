/**
 * VARIS KORUMASI: kapidan gecen, giren ya da bayilip uyanan oyuncuyu canavarlar ilk hareketine ya da eylemine
 * kadar, en cok 5 sn, fark etmez ve vurmaz. Sunucu gerekmez: gercek World, Scene, Session, gecici veritabani.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { C2S } from '../shared/protocol.js';
import { PROTOCOL_VERSION, TRAVEL_INPUT_GRACE_MS, VARIS_KORUMA_MS } from '../shared/constants.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { Scene } from '../server/game/scene.js';
import { Mob, Player, ResourceNode } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { executeTravel } from '../server/game/portals.js';
import { gotur } from '../server/game/uyanma.js';
import { korumali, varis } from '../server/game/varis.js';
import { Session } from '../server/net/session.js';
import { openDatabase, closeDatabase } from '../server/db/database.js';

const ROOT = path.resolve(import.meta.dirname, '..'), gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-varis-'));
let simdi = Date.now(); Date.now = () => simdi;
let tohum = 1; Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const { log } = console;
const sessiz = () => { console.log = () => {}; };
const sesli = () => { console.log = log; };

sessiz();
openDatabase(path.join(gecici, 't.sqlite'), ROOT);
const content = new Content(ROOT), world = new World(content, ROOT, {}).load();
sesli();
console.log('=== VARIS KORUMASI ===\n');

const EN = 96, X = 700, Y = 700;
/** Bos, hep gunduz olan sahne; dunyaya eklenir ki kapiyla gidilebilsin. */
function sahne(id) {
  const katman = (name) => ({ name, type: 'tilelayer', width: EN, height: EN, data: new Array(EN * EN).fill(0) });
  const harita = new TiledMap({ type: 'map', width: EN, height: EN, tilewidth: 16, tileheight: 16, tilesets: [], layers: ['zemin', 'collision'].map(katman) }, `assets/maps/${id}.tmj`, {});
  sessiz();
  const s = new Scene({ id }, harita, content, world);
  sesli();
  s.isNight = () => false;
  world.scenes.set(id, s);
  return s;
}
const kos = (s, ms) => { for (let i = 0; i < ms / 50; i++) { simdi += 50; s.tick(50, simdi); } };

/** Gercek oturum: giris HELLO ile, eylemler istemci iletisiyle. */
async function gir(ad) {
  const olay = {};
  const ws = { readyState: 1, on: (t, f) => { olay[t] = f; }, send() {}, close() { olay.close?.(); } };
  const session = new Session(ws, { world, content, config: {}, kimlik: { mode: 'dev' } });
  sessiz();
  await session._hello({ t: C2S.HELLO, v: PROTOCOL_VERSION, name: ad, appearance: {} });
  sesli();
  return session;
}
const yolla = (session, t, m = {}) => { sessiz(); session._dispatch({ t, ...m }); sesli(); };
const tus = (session, m) => yolla(session, C2S.INPUT, { seq: 1, dt: 50, ...m });

function sahneyeGit(p, hedef, x = X, y = Y) {
  const eski = [...world.scenes.values()].find((s) => s.players.has(p.id));
  sessiz();
  executeTravel(world, { player: p, fromScene: eski, portal: { to: hedef.id, at: { x, y }, name: 'deneme' }, via: 'use' });
  sesli();
}
const tur = Object.values(content.mobs).find((m) => m.temperament === 'aggressive' && !m.nightOnly && !m.projectile);
const canli = (s, dx = 20) => s.addEntity(new Mob(tur, X + dx, Y));

/* --- 3.4 uc yol --- */
const giren = await gir('Varan');
const p = giren.player;
ok('3.4a Oyuna giris korur', p.korumaUntil === simdi + VARIS_KORUMA_MS && VARIS_KORUMA_MS === 5000, `${p.korumaUntil - simdi}`);

simdi += 60000;
const yeniden = await gir('Varan');
ok('3.4b Yeniden baglanma da korur', yeniden.player !== p && korumali(yeniden.player, simdi) && yeniden.player.korumaUntil === simdi + VARIS_KORUMA_MS);

const oyuncu = yeniden.player;
const a = sahne('varis-a'), b = sahne('varis-b');
simdi += 60000;
sahneyeGit(oyuncu, a);
ok('3.4c Sahne gecisi korur', a.players.has(oyuncu.id) && oyuncu.korumaUntil === simdi + VARIS_KORUMA_MS);

simdi += 60000;
gotur(a, oyuncu, { scene: a, x: X, y: Y }, 'down');
ok('3.4d Ayni sahnede uyanma korur', oyuncu.korumaUntil === simdi + VARIS_KORUMA_MS);

const yalin = new Player({ session: { send() {}, sendRaw() {} }, inventory: new Inventory(content), skills: new Skills(content), appearance: {}, character: { id: 999, player_id: 999, name: 'Yalin', x: X, y: Y } });
a.addPlayer(yalin);
ok('3.4e addPlayer tek basina korumaz; alan yoksa korumasiz sayilir', !korumali(yalin, simdi) && !korumali({}, simdi), `${yalin.korumaUntil}`);
a.removePlayer(yalin);

/* --- 3.1 kapidan gecen --- */
{
  sahneyeGit(oyuncu, b);
  const m = canli(b);
  const can = oyuncu.hp = oyuncu.maxHp;
  kos(b, 4900);
  ok('3.1a 4,9 sn boyunca 20 px yanindaki agresif canavar ne kovalar ne vurur', m.ai !== 'chase' && m.targetId === null && oyuncu.hp === can, `${tur.name}: ${m.ai}, ${oyuncu.hp}/${can}`);
  // Dolasip uzaklasmis olmasin: sure dolarken yine yaninda
  Object.assign(m, { x: oyuncu.x + 20, y: oyuncu.y, ai: 'idle', wanderTarget: null, nextThinkAt: 0 });
  b._indexChunk(m);
  simdi += 150;                            // 5,05 sn: sure doldu
  kos(b, 50);
  ok('3.1b 5,1 sn de kovalar', m.ai === 'chase' && m.targetId === oyuncu.id, m.ai);
  b.removeEntity(m);
}

/* --- 3.2 bitiren ve bitirmeyenler --- */
{
  const koru = () => { varis(oyuncu, simdi); oyuncu.action = null; };
  const bitti = () => !korumali(oyuncu, simdi);
  const bekle = () => { oyuncu.inputBlockedUntil = 0; };

  for (const yon of ['u', 'd', 'l', 'r']) {
    koru(); bekle();
    tus(yeniden, { [yon]: true });
    const once = !bitti();
    kos(b, 50);
    ok(`3.2a Yon tusu (${yon}) islenince koruma biter`, once && bitti());
  }

  koru(); bekle();
  tus(yeniden, {}); tus(yeniden, { run: true });
  kos(b, 100);
  ok('3.2b Yonsuz girdi bitirmez', !bitti() && oyuncu.inputQueue.length === 0);

  koru();
  yolla(yeniden, C2S.CHAT, { text: 'selam' });
  yolla(yeniden, C2S.PING, { ts: 1 });
  yolla(yeniden, C2S.CANCEL);
  yolla(yeniden, C2S.MOVE_ITEM, { from: 0, to: 1 });
  ok('3.2c Sohbet, yoklama, iptal ve canta duzeni bitirmez', !bitti());

  const av = canli(b, 14);
  koru(); yolla(yeniden, C2S.ATTACK, { targetId: av.id });
  ok('3.2d Vurma bitirir', bitti() && av.hp < av.maxHp);

  Object.assign(av, { hp: 0, ai: 'dead', deadUntil: simdi + 60000, lootOwnerId: oyuncu.characterId, corpseLoot: [{ item: 'berry', qty: 1 }], corpseAt: simdi });
  koru(); oyuncu.openStorageId = null;
  yolla(yeniden, C2S.INTERACT, { targetId: av.id });
  ok('3.2e Les acma bitirir', bitti() && oyuncu.openStorageId === av.id);
  b.removeEntity(av);

  const dugum = Object.values(content.nodes).find((n) => !n.tool && (n.reqLevel ?? 1) <= 1);
  const d = b.addEntity(new ResourceNode(dugum, oyuncu.x + 10, oyuncu.y));
  koru(); yolla(yeniden, C2S.INTERACT, { targetId: d.id });
  ok('3.2f Toplama bitirir', bitti() && oyuncu.action?.kind === 'gather', dugum.name);
  b.cancelAction(oyuncu, 'user'); b.removeEntity(d);

  oyuncu.inventory.add('berry', 1);
  const slot = oyuncu.inventory.slots.findIndex((s) => s?.item === 'berry');
  koru(); yolla(yeniden, C2S.USE_ITEM, { slot });
  ok('3.2g Esya kullanma bitirir', bitti());

  b.map.portals.push({ id: 991, name: 'halat', mode: 'use', to: a.id, at: { x: X, y: Y }, cx: oyuncu.x, cy: oyuncu.y });
  b.map.portal = (id) => b.map.portals.find((g) => g.id === id);
  koru(); oyuncu.portalCooldownUntil = 0;
  yolla(yeniden, C2S.USE_PORTAL, { id: 991 });
  ok('3.2h Kapi ve halat kullanma bitirir', bitti() && world.yolda(oyuncu));
  world.yolculukIptal(oyuncu);

  // Donus tomari ayni sahnede: eylem korumayi bitirir, sicrama yeniden verir
  const meydanda = world.defaultScene();
  sahneyeGit(oyuncu, meydanda, meydanda.startPoint.x, meydanda.startPoint.y);
  const tomar = Object.values(content.items).find((i) => (i.use ?? i.food)?.recall);
  oyuncu.inventory.add(tomar.id, 1);
  simdi += 60000;
  yolla(yeniden, C2S.USE_ITEM, { slot: oyuncu.inventory.slots.findIndex((s) => s?.item === tomar.id) });
  ok('3.2i Ayni sahnede tomarla sicrayan yeniden korunur', korumali(oyuncu, simdi));
}

/* --- 3.3 gecis sirasinda atilan eski girdiler --- */
{
  sahneyeGit(oyuncu, b);
  ok('3.3a Gecis girdi engelini kurar', oyuncu.inputBlockedUntil === simdi + TRAVEL_INPUT_GRACE_MS);
  oyuncu.inputBlockedUntil = simdi + 2000;
  for (let i = 0; i < 39; i++) { tus(yeniden, { r: true }); kos(b, 50); }
  ok('3.3b 2 sn boyunca atilan eski girdiler korumayi bitirmez', korumali(oyuncu, simdi) && oyuncu.x === X, `${oyuncu.x}`);
}

/* --- 3.5 kovalayan canavar --- */
{
  oyuncu.inputBlockedUntil = 0;
  simdi += 60000;
  const m = canli(b);
  m.nextThinkAt = 0;
  kos(b, 100);
  const kovaladi = m.targetId === oyuncu.id;
  oyuncu.hp = oyuncu.maxHp;
  varis(oyuncu, simdi);
  m.attackReadyAt = 0;
  b._mobAttack(m, simdi);
  ok('3.5a Koruma suresince vurus islenmez', oyuncu.hp === oyuncu.maxHp);
  b._mobThink(m, 'aggressive', tur.aggroRange, simdi);
  ok('3.5b Kovalayan canavar korunan hedefi birakir', kovaladi && m.targetId === null && m.ai !== 'chase', m.ai);

  const notr = canli(b);
  Object.assign(notr, { lastHitBy: oyuncu.id, angryUntil: simdi + 8000 });
  b._mobThink(notr, 'neutral', 56, simdi);
  ok('3.5c Kizgin canli korunani hedeflemez', notr.targetId === null && notr.ai !== 'chase');

  const surulu = Object.values(content.mobs).find((v) => v.pack);
  const bas = b.addEntity(new Mob(surulu, X + 40, Y)), es = b.addEntity(new Mob(surulu, X + 60, Y));
  b.uyanik.add(es.chunkKey);
  Object.assign(bas, { ai: 'chase', targetId: oyuncu.id });
  b.suruUyar(bas, simdi);
  ok('3.5d Suru haberiyle de hedef olmaz', es.targetId === null && es.ai !== 'chase');
  b.suruUyar(bas, simdi + VARIS_KORUMA_MS + 1);
  ok('3.5e Sure dolunca suru haberi yine gecer', es.targetId === oyuncu.id);

  // Ates korumadan etkilenmez
  varis(oyuncu, simdi);
  b.fires.push({ x: oyuncu.x, y: oyuncu.y, until: simdi + 1000, radius: 20, dps: 25 });
  const once = oyuncu.hp = oyuncu.maxHp;
  kos(b, 500);
  ok('3.5f Ates korumadan etkilenmez', oyuncu.hp < once, `${oyuncu.hp}/${once}`);
}

sessiz(); closeDatabase(); sesli();
fs.rmSync(gecici, { recursive: true, force: true });
console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
