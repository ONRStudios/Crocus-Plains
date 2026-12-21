/**
 * UYUYAN CHUNK - sunucu yalniz oyunculara yakin yeri isler.
 *
 * Gercek Scene (veritabansiz) kurulur; sahte AI yok. Oyuncu stub'i sadece
 * konum ve snapshot paketi tasir, _tickPlayer bos birakilir.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Content } from '../server/content/content.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Mob, ResourceNode, Drop, PlotObject } from '../server/game/entities.js';
import { farmState } from '../server/game/farm.js';
import { S2C } from '../shared/protocol.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = new Content(ROOT);
const world = new World(content, ROOT, {});

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/** cEn x cBoy chunk'luk bos sahne (chunk = 32 tile = 512 px). */
function sahne(cEn, cBoy = cEn) {
  const width = 32 * cEn, height = 32 * cBoy;
  const json = {
    type: 'map', width, height, tilewidth: 16, tileheight: 16, tilesets: [],
    layers: [{ name: 'zemin', type: 'tilelayer', width, height, data: new Array(width * height).fill(0) }],
  };
  const s = new Scene({ id: 'uyku' }, new TiledMap(json, 'assets/maps/uyku.tmj', {}), content, world);
  s._tickPlayer = () => {};
  return s;
}
const merkez = (cx, cy) => ({ x: cx * 512 + 256, y: cy * 512 + 256 });

/** Sahte oyuncu: entity listesine EKLENMEZ, sadece players'a girer. */
function oyuncu(s, id, cx, cy) {
  const { x, y } = merkez(cx, cy);
  const o = { id, x, y, known: new Set(), paket: [], selfState: () => ({}) };
  o.session = { send(t, p) { if (t === S2C.SNAPSHOT) o.paket.push(p); }, sendRaw() {} };
  s.players.set(id, o);
  return o;
}
const kos = (s, n, now) => { for (let i = 0; i < n; i++) { now += 50; s.tick(50, now); } return now; };

const domuz = (s, x, y) => s.addEntity(new Mob(content.mobs.mob_pig, x, y));
const dolastir = (m) => { m.ai = 'wander'; m.wanderTarget = { x: m.x + 40, y: m.y }; m.nextThinkAt = Infinity; };
const kaynak = (s, x, y) => s.addEntity(new ResourceNode(content.nodeList[0], x, y));

console.log('=== UYUYAN CHUNK ===\n');

{ // 1.1
  const s = sahne(3); oyuncu(s, 'p1', 0, 0);
  const uzak = domuz(s, merkez(2, 2).x, merkez(2, 2).y);
  const yakin = domuz(s, 300, 256);
  dolastir(uzak); dolastir(yakin);
  const uzakX0 = uzak.x, yakinX0 = yakin.x;
  kos(s, 40, 1e6);
  ok('1.1 Uyuyan chunk\'taki canavar kipirdamaz, uyanik olan yurur', uzak.x === uzakX0 && yakin.x > yakinX0,
    `uzak ${uzak.x - uzakX0}, yakin ${(yakin.x - yakinX0).toFixed(1)}`);
}

{ // 1.2
  const doldur = (s) => {
    for (let cy = 0; cy < s.map.height / 32; cy++) for (let cx = 0; cx < s.map.width / 32; cx++) {
      const m = merkez(cx, cy);
      domuz(s, m.x, m.y); kaynak(s, m.x + 40, m.y);
    }
  };
  const kucuk = sahne(3), buyuk = sahne(20);
  doldur(kucuk); doldur(buyuk);
  // sahne kurulumunda haritadan dogan bir sey olursa sayac yine yalniz chunk basina sayilir
  const ek = (s) => s.islenen;
  oyuncu(kucuk, 'p', 1, 1); oyuncu(buyuk, 'p', 1, 1);
  kos(kucuk, 1, 1e6); kos(buyuk, 1, 1e6);
  ok('1.2 Islenen sayisi dunyadan bagimsiz', ek(kucuk) === 18 && ek(buyuk) === 18, `${ek(kucuk)} / ${ek(buyuk)}`);
}

{ // 1.3
  const s = sahne(3);
  const m = merkez(1, 1);
  const mob = domuz(s, m.x, m.y);
  const now = 1e6;
  mob.hp = 0; mob.deadUntil = now + 100;
  kos(s, 20, now);
  ok('1.3 Oyuncusuz sahne hicbir seyi islemez', s.islenen === 0 && mob.hp === 0, `islenen ${s.islenen}, hp ${mob.hp}`);
}

{ // 1.4
  const s = sahne(3); const o = oyuncu(s, 'p', 0, 0);
  const m = merkez(2, 2);
  const olu = domuz(s, m.x + 30, m.y);
  const node = kaynak(s, m.x - 40, m.y);
  let now = 1e6;
  olu.nextThinkAt = Infinity; // uyaninca ayni tick'te gezinmesin
  olu.hp = 0; olu.deadUntil = now + 1000;
  node.state = 'empty'; node.respawnAt = now + 1000;
  now = kos(s, 100, now);
  ok('1.4a Uyurken olu mob olu, bos kaynak bos kalir', olu.hp === 0 && node.state === 'empty');
  o.x = m.x; o.y = m.y;
  kos(s, 1, now);
  ok('1.4b Uyaninca toparlar', olu.hp === olu.maxHp && olu.x === olu.homeX && node.state === 'full',
    `hp ${olu.hp}, state ${node.state}, x ${olu.x} home ${olu.homeX} ai ${olu.ai}`);
}

{ // 1.5
  const s = sahne(3); const o = oyuncu(s, 'p', 1, 1);
  const m = merkez(1, 1);
  const donen = domuz(s, m.x - 100, m.y - 100);
  donen.x = donen.homeX + 60; donen.hp = 1; donen.ai = 'return'; donen.nextThinkAt = Infinity;
  const dolanan = domuz(s, m.x + 100, m.y); dolastir(dolanan);
  const olu = domuz(s, m.x, m.y + 100);
  let now = 1e6;
  olu.hp = 0; olu.deadUntil = now + 1e9;
  now = kos(s, 2, now);
  const dolananX1 = dolanan.x;
  o.x = -5000;
  kos(s, 1, now);
  ok('1.5a Donen canavar uyuyunca evinde tam canla idle', donen.x === donen.homeX && donen.hp === donen.maxHp && donen.ai === 'idle');
  ok('1.5b Dolanan canavar uyudugu yerde kalir', dolanan.ai === 'wander' && dolanan.x === dolananX1);
  ok('1.5c Olu canavar olu kalir', olu.hp === 0);
}

{ // 1.6
  const s = sahne(3); oyuncu(s, 'p', 0, 0);
  const h = merkez(2, 0);
  const mob = domuz(s, h.x, h.y);
  mob.x = 1020; s._indexChunk(mob); mob.ai = 'return'; mob.nextThinkAt = Infinity;
  kos(s, 60, 1e6);
  ok('1.6 Uyuyan chunk\'a yuruyen donen canavar evine isinlanir', mob.x === mob.homeX && mob.ai === 'idle',
    `x ${mob.x}, ai ${mob.ai}`);
}

{ // 1.6b Kovalayan ve kacan canavar da uyuyunca temiz bir bosta duruma doner
  const s = sahne(3); oyuncu(s, 'p', 0, 0);
  const h = merkez(2, 0);
  const kovalayan = domuz(s, h.x, h.y), kacan = domuz(s, h.x, h.y + 100);
  for (const mob of [kovalayan, kacan]) {
    mob.x = 1020; mob.hp = 1; mob.nextThinkAt = Infinity; s._indexChunk(mob);
  }
  kovalayan.ai = 'chase'; kovalayan.targetId = 'p';
  kacan.ai = 'flee'; kacan.fleeFromId = 'p';
  kos(s, 60, 1e6);
  const temiz = (mob) => mob.x === mob.homeX && mob.y === mob.homeY && mob.hp === mob.maxHp
    && mob.ai === 'idle' && mob.targetId === null && mob.fleeFromId === null;
  ok('1.6b Uyuyan chunk\'ta kovalayan/kacan canavar evde, tam canla, hedefsiz',
    temiz(kovalayan) && temiz(kacan),
    `kovalayan ${kovalayan.ai}/${kovalayan.targetId}, kacan ${kacan.ai}/${kacan.fleeFromId}`);
}

{ // 1.7
  const s = sahne(3); oyuncu(s, 'p', 0, 0);
  let now = 1e6;
  const yakinEsya = s.addEntity(new Drop('wood', 1, 200, 200));
  const m = merkez(2, 2);
  const uzakEsya = s.addEntity(new Drop('wood', 1, m.x, m.y));
  yakinEsya.expiresAt = now + 100; uzakEsya.expiresAt = now + 500;
  now = kos(s, 3, now);
  ok('1.7a Uyanik chunk\'taki esya suresi dolunca aninda silinir', !s.entities.has(yakinEsya.id));
  now = kos(s, 37, now);
  ok('1.7b Uyuyan chunk\'taki esya da seyrek taramayla silinir', !s.entities.has(uzakEsya.id));
}

{ // 1.8
  const s = sahne(3);
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) { const m = merkez(cx, cy); domuz(s, m.x, m.y); }
  oyuncu(s, 'a', 1, 1); oyuncu(s, 'b', 1, 2);
  kos(s, 1, 1e6);
  ok('1.8 Ortusen alanda entity bir kez sayilir', s.islenen === 9, `islenen ${s.islenen}`);
}

{ // 1.9
  const s = sahne(3); const o = oyuncu(s, 'p', 0, 0);
  const m = merkez(2, 2);
  let now = 1e9;
  const ekin = s.addEntity(new PlotObject(content.buildable('farm_plot'), m.x, m.y, {
    rowId: 1, plotId: 1, plotKey: 'k', ownerId: 1, ownerName: 'x',
    state: { crop: 'wheat', plantedAt: now - 41 * 60000 },
  }));
  now = kos(s, 2, now);
  o.x = m.x; o.y = m.y;
  now = kos(s, 1, now);
  const d = farmState(content, ekin, now);
  ok('1.9 Ekin uyaninca hemen tazelenir', ekin.farmStage === d.stage && d.ripe, `asama ${ekin.farmStage}`);
}

{ // 2.1 Safakta dagilan gece canavari hayalet olmaz
  const s = sahne(3); oyuncu(s, 'p', 1, 1);
  let gece = true;
  s.isNight = () => gece;
  const def = Object.values(content.mobs).find((d) => d.nightOnly) || content.mobs.mob_pig;
  const m = merkez(1, 1);
  s.nightSpawns.push({ tur: 'mob', def, x: m.x, y: m.y, id: null });
  const now = kos(s, 2, 1e6);
  const id = s.nightSpawns[0].id;
  const vardi = !!id && s.entities.has(id);
  gece = false;
  kos(s, 2, now);
  const indekste = [...s.chunks.values()].some((set) => [...set].some((e) => e.id === id));
  ok('1.10 Safakta dagilan gece canavari chunk indeksine ve engel listesine geri girmez',
    vardi && !s.entities.has(id) && !indekste && !s.collider.blockers.has(id));
}

{ // 2.1 + 2.2 Gecitle gelen oyuncunun ilk paketi eksiksiz (dunya sirasi: tick, gecit, snapshot)
  const s = sahne(3); oyuncu(s, 1, 0, 0);
  let now = 1e9;
  const beklenen = [];
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) {
    const m = merkez(cx, cy);
    const mob = domuz(s, m.x, m.y);
    if (cx >= 1 && cy >= 1) beklenen.push(mob.id);
  }
  const m22 = merkez(2, 2);
  const ekin = s.addEntity(new PlotObject(content.buildable('farm_plot'), m22.x + 60, m22.y, {
    rowId: 1, plotId: 1, plotKey: 'k', ownerId: 1, ownerName: 'x',
    state: { crop: 'wheat', plantedAt: now - 41 * 60000 },
  }));
  now = kos(s, 4, now);
  const B = oyuncu(s, 2, 2, 2);
  s.buildAndSendSnapshots(1, now);
  const ekl = B.paket[0].add;
  ok('2.1 Gecitle gelen oyuncunun ilk paketi eksiksiz',
    ekl.every(Boolean) && beklenen.every((id) => ekl.some((a) => a.id === id)), `${ekl.length} add`);
  ok('2.2 Uyuyan chunk\'taki ekin ilk pakette dogru asamada',
    ekl.find((a) => a.id === ekin.id)?.g === farmState(content, ekin, now).stage);
}

{ // 2.5 + 2.6 Gec gelen oyuncu: suresi dolmus olu mob ve bos kaynak ilk pakette taze
  const s = sahne(3); oyuncu(s, 1, 0, 0);
  let now = 1e9;
  const m = merkez(2, 2);
  const olu = domuz(s, m.x, m.y);
  const canli = domuz(s, m.x + 80, m.y);
  const node = kaynak(s, m.x - 60, m.y);
  olu.x = m.x + 150; s._indexChunk(olu);              // oldugu yer eve gore farkli
  olu.hp = 0; olu.deadUntil = now + 1000;
  node.state = 'empty'; node.respawnAt = now + 1000;
  now = kos(s, 100, now);                              // 5 sn: sureler uyurken doldu
  const B = oyuncu(s, 2, 2, 2);                        // tick'ten SONRA geldi
  s.buildAndSendSnapshots(1, now);
  const ekl = B.paket[0].add;
  const o = ekl.find((a) => a.id === olu.id), c = ekl.find((a) => a.id === canli.id);
  const n = ekl.find((a) => a.id === node.id);
  ok('2.5 Gec gelene suresi dolmus olu canavar canli ve evinde gelir',
    o && c && o.s === c.s && o.s === 'alive' && o.hp === olu.maxHp && o.x === olu.homeX && o.y === olu.homeY,
    JSON.stringify(o));
  ok('2.6 Gec gelene suresi dolmus kaynak dolu gelir', n && n.s === 'full', JSON.stringify(n));
}

{ // 2.3 Ag durumu yalniz gorulen chunk'lar icin hesaplanir
  const s = sahne(20);
  for (let cy = 0; cy < 20; cy++) for (let cx = 0; cx < 20; cx++) { const m = merkez(cx, cy); domuz(s, m.x, m.y); }
  oyuncu(s, 'p', 1, 1);
  s.buildAndSendSnapshots(1, 1e6);
  ok('2.3 Ag durumu yalniz gorulen chunk\'lar icin hesaplanir', s.snapshotIslenen === 9, `${s.snapshotIslenen}`);
}

{ // 2.4 Fark hala gidiyor
  const s = sahne(3); const o = oyuncu(s, 'p', 0, 0);
  const mob = domuz(s, 300, 256); dolastir(mob);
  let now = 1e6;
  s.buildAndSendSnapshots(1, now);
  now = kos(s, 10, now);
  s.buildAndSendSnapshots(2, now);
  const p2 = o.paket[1];
  ok('2.4 Yuruyen mob ikinci snapshot\'ta fark olarak gider', !!p2 && p2.upd.some((u) => u.id === mob.id && u.x !== undefined));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
