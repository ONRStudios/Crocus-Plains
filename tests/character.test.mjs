/**
 * BLOK C - karakter sistemi, GERCEK SUNUCUYA baglanarak.
 *
 * Cevrimdisi testler formulleri dogruluyor (stats, effects); bu test ayni
 * seylerin AGDAN gecerken de dogru oldugunu gosterir:
 *   - karakter penceresi paketi (STATS) geliyor mu
 *   - kusaninca statlar ve gorunum tazeleniyor mu
 *   - yemek/icki buff'i sunucuda uygulanip pencereye dusuyor mu
 *   - canta ANINDA guncelleniyor mu (BLOK L #14)
 *   - istemci stat/etki UYDURAMIYOR mu
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = process.env.NAME || 'KarakterTest';
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));

const EFFECTS = Object.fromEntries(readData('effects.json').effects.map((e) => [e.id, e]));

const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
const send = (t, p = {}) => ws.send(JSON.stringify({ ...p, t }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let self = null, sceneId = null, seq = 0;
let inv = [], equip = {}, stats = null, statsSayaci = 0, invNet = {};
const entities = new Map();
const errors = [];
const toasts = [];
let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};

ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data.toString());
  switch (m.t) {
    case 'welcome': sceneId = m.scene.id; self = { x: m.you.x, y: m.you.y }; break;
    case 'sceneChange': sceneId = m.scene.id; self = { x: m.you.x, y: m.you.y }; entities.clear(); break;
    case 'self': self = { x: m.x, y: m.y, hp: m.hp, mhp: m.mhp, st: m.st, hu: m.hu, coins: m.coins }; break;
    case 'inventory': inv = m.slots || []; equip = m.equip || {}; invNet = m; break;
    case 'stats': stats = m; statsSayaci++; break;
    case 'toast': toasts.push(m.text); break;
    case 'error': errors.push(m.code); break;
    case 'snapshot':
      for (const a of m.add || []) entities.set(a.id, a);
      for (const u of m.upd || []) Object.assign(entities.get(u.id) || {}, u);
      for (const d of m.del || []) entities.delete(d);
      break;
  }
};

/* --- yol bulma (economy testindekiyle ayni yaklasim) --------------------- */
const DEFS = {};
for (const [f, a] of [['resource_nodes', 'nodes'], ['stations', 'stations'], ['mobs', 'mobs']]) {
  for (const d of readData(`${f}.json`)[a]) DEFS[d.id] = d;
}
const spawnsOf = (m) => m.layers.find((l) => l.name === 'spawns').objects;
const gridCache = new Map();
async function gridOf(id) {
  if (gridCache.has(id)) return gridCache.get(id);
  const { EXTRA_SPAWNS } = await import('../server/game/spawns.js');
  const m = readMap(`assets/maps/${id}.tmj`);
  const col = m.layers.find((l) => l.name === 'collision').data;
  const eng = new Set();
  const mark = (x, y, b) => {
    for (let ty = Math.floor((y - b.h) / TS); ty <= Math.floor(y / TS); ty++)
      for (let tx = Math.floor((x - b.w / 2) / TS); tx <= Math.floor((x + b.w / 2) / TS); tx++)
        eng.add(ty * m.width + tx);
  };
  for (const s of spawnsOf(m)) { const b = DEFS[props(s).kind]?.collision; if (b) mark(s.x, s.y, b); }
  for (const e of EXTRA_SPAWNS[id] || []) { const b = DEFS[e.kind]?.collision; if (b) mark(e.tx * TS + TS / 2, e.ty * TS + TS, b); }
  const g = { w: m.width, h: m.height, solid: (tx, ty) =>
    tx < 0 || ty < 0 || tx >= m.width || ty >= m.height ||
    (col[ty * m.width + tx] || 0) !== 0 || eng.has(ty * m.width + tx) };
  gridCache.set(id, g); return g;
}
async function bfs(id, fx, fy, tx, ty) {
  const g = await gridOf(id);
  const key = (x, y) => y * g.w + x;
  if (g.solid(tx, ty)) {
    let found = null;
    for (let r = 1; r <= 4 && !found; r++)
      for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r && !found; dx++)
        if (!g.solid(tx + dx, ty + dy)) found = [tx + dx, ty + dy];
    if (!found) return null;
    [tx, ty] = found;
  }
  const prev = new Map([[key(fx, fy), null]]);
  const q = [[fx, fy]]; let head = 0;
  while (head < q.length) {
    const [x, y] = q[head++];
    if (x === tx && y === ty) {
      const yol = []; let cx = x, cy = y, k = key(x, y);
      while (true) { yol.push([cx, cy]); const p = prev.get(k); if (!p) break; [cx, cy] = p; k = key(cx, cy); }
      return yol.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (g.solid(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), [x, y]); q.push([nx, ny]);
    }
  }
  return null;
}
async function stepToward(px, py, maxTicks = 70) {
  const bas = sceneId;
  for (let i = 0; i < maxTicks; i++) {
    if (sceneId !== bas) return true;
    const dx = px - self.x, dy = py - self.y;
    if (Math.hypot(dx, dy) < 5) return true;
    seq++;
    send('input', { seq, dt: TICK_MS, l: dx < -2 ? 1 : 0, r: dx > 2 ? 1 : 0, u: dy < -2 ? 1 : 0, d: dy > 2 ? 1 : 0, run: 0 });
    await sleep(TICK_MS);
  }
  return false;
}
async function walkTo(px, py) {
  const bas = sceneId;
  const yol = await bfs(sceneId, Math.floor(self.x / TS), Math.floor(self.y / TS), Math.floor(px / TS), Math.floor(py / TS));
  if (!yol) return false;
  /* ADIM 2 TILE: stepToward iki ara nokta arasinda DUZ gider, engelden kacinmaz.
   * Daha genis atlamalarda bu duz cizgi, BFS'in dolandigi bir engelin kosesini
   * kesip oyuncuyu ona yaslayabiliyor - sehre mesale direkleri eklendikten
   * sonra tam bu yasandi (indoor ve landlord testleri yuruyemedi). */
  for (let i = 2; i < yol.length; i += 2) {
    if (sceneId !== bas) return true;
    await stepToward(yol[i][0] * TS + TS / 2, yol[i][1] * TS + TS / 2);
  }
  return stepToward(px, py);
}
const nearest = (t) => [...entities.values()].filter((e) => e.t === t)
  .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y))[0];

const etkiVarMi = (id) => (stats?.stats?.effects || []).some((e) => e.id === id);

ws.onopen = async () => {
  send('hello', { v: 1, name: NAME, appearance: { base: 'base_olive', hair: 'hair_short_black' } });
  await sleep(1200);

  console.log('=== BLOK C - KARAKTER SISTEMI (CEVRIMICI) ===\n');

  /* --- 1) Karakter penceresi paketi --------------------------------- */
  ok('1. Girişte STATS paketi geliyor', !!stats, stats ? `${statsSayaci} paket` : 'gelmedi');
  const s = stats?.stats || {};
  ok('2. Pencerede olmasi gereken tum alanlar dolu',
    ['maxHp', 'maxStamina', 'maxWeight', 'physicalDamage', 'armor', 'gatherSpeed', 'craftQuality'].every((k) => typeof s[k] === 'number'),
    Object.keys(s).join(', '));
  ok('3. Secilen ten rengi karaktere islendi',
    (stats?.layers || []).includes('base_olive'), (stats?.layers || []).join(' -> '));
  /* Yeni karakterin KENDINDEN gelen bir etkisi olmamali: ne yedigi bir buff
   * ne de aclik cezasi. Ama CEVRESEL etkiler (yagmur, firtina, gece karanligi)
   * karakterin degil DUNYANIN ozelligidir - yagmurda dogan karakter de
   * "yagmurda" olur ve bu dogrudur. Onlari saymiyoruz; yoksa test havaya
   * gore bazen geciyor bazen kaliyordu. Kaynak ayrimi effects.js'te:
   * timed/hunger = karakterin, dark/weather = dunyanin. */
  const kendinden = (s.effects || []).filter((e) => e.source === 'timed' || e.source === 'hunger');
  ok('4. Yeni karakterde kendinden gelen etki yok (buff/aclik)',
    kendinden.length === 0,
    (s.effects || []).map((e) => `${e.id}/${e.source}`).join(', ') || 'hic etki yok');

  /* --- 2) Kusanma statlari tazeliyor -------------------------------- */
  const oncekiSayac = statsSayaci;
  const baltaSlot = inv.findIndex((x) => x && x.item === 'axe_copper');
  send('equip', { slot: baltaSlot });
  await sleep(500);
  ok('5. Kusaninca STATS yeniden geliyor', statsSayaci > oncekiSayac, `${oncekiSayac} -> ${statsSayaci}`);
  ok('6. Kusanilan alet gorunume islendi (paperdoll)',
    (stats?.layers || []).includes('held_axe'), (stats?.layers || []).join(' -> '));
  ok('7. Elde tutulan alet ekipman slotunda', equip.mainhand?.item === 'axe_copper');

  /* --- 3) Canta ANINDA guncelleniyor (BLOK L #14) ------------------- */
  const ekmekOnce = inv.find((x) => x && x.item === 'bread')?.qty ?? 0;
  const ekmekSlot = inv.findIndex((x) => x && x.item === 'bread');
  send('useItem', { slot: ekmekSlot });
  await sleep(400);
  const ekmekSonra = inv.find((x) => x && x.item === 'bread')?.qty ?? 0;
  ok('8. Yemek yiyince canta ANINDA guncellendi (yeniden girmek gerekmiyor)',
    ekmekSonra === ekmekOnce - 1, `${ekmekOnce} -> ${ekmekSonra} ekmek`);

  /* --- 4) ALKOL: buff -> debuff  (BLOK C ihtiyac sistemi) ----------- */
  const kapi = readMap('assets/maps/meadowbrook.tmj').layers.find((l) => l.name === 'zones')
    .objects.find((o) => props(o).building === 'general_shop');
  await walkTo(kapi.x, kapi.y + 32);
  await walkTo(kapi.x, kapi.y + 10);
  send('usePortal', { id: kapi.id });
  await sleep(900);
  await sleep(400);
  const tuccar = nearest('npc');
  if (tuccar) {
    await walkTo(tuccar.x, tuccar.y + 20);
    send('interact', { targetId: tuccar.id });
    await sleep(400);
    send('dialog', { npcId: tuccar.id, option: 0 });
    await sleep(500);
    send('buy', { npcId: tuccar.id, item: 'ale_mug', qty: 1 });
    await sleep(600);
  }
  const biraSlot = inv.findIndex((x) => x && x.item === 'ale_mug');
  ok('9. Bakkaldan bira alindi', biraSlot >= 0, biraSlot >= 0 ? `${inv[biraSlot].qty} bira` : `sahne=${sceneId}`);

  if (biraSlot >= 0) {
    const zirhOnce = stats.stats.armor;
    send('useItem', { slot: biraSlot });
    await sleep(600);
    ok('10. Bir bira: cakirkeyif etkisi pencereye dustu', etkiVarMi('tipsy'),
      (stats.stats.effects || []).map((e) => e.name).join(', '));
    ok('11. Etkinin stat karsiligi da geldi', stats.stats.armor > zirhOnce,
      `zirh ${zirhOnce} -> ${stats.stats.armor}`);
    ok('12. Etkinin bitis zamani var (sayac islesin diye)',
      (stats.stats.effects.find((e) => e.id === 'tipsy')?.endsAt ?? 0) > Date.now());

    // Ikinci bira: ayni etki degil, USTU
    send('buy', { npcId: tuccar.id, item: 'ale_mug', qty: 1 });
    await sleep(500);
    const ikinci = inv.findIndex((x) => x && x.item === 'ale_mug');
    if (ikinci >= 0) {
      send('useItem', { slot: ikinci });
      await sleep(600);
      ok('13. Ikinci bira sarhos etti (alkolun iki yuzu)',
        etkiVarMi('drunk') && !etkiVarMi('tipsy'),
        (stats.stats.effects || []).map((e) => `${e.name}/${e.kind}`).join(', '));
      ok('14. Sarhosken uretim kalitesi dustu',
        stats.stats.craftQuality < 0, `kalite %${stats.stats.craftQuality}`);
    } else {
      ok('13. Ikinci bira alinamadi (akce yetmedi) - atlandi', true, `${self.coins} akce`);
      ok('14. Atlandi', true);
    }
  } else {
    ok('10. Bira alinamadi - atlandi', true); ok('11. Atlandi', true);
    ok('12. Atlandi', true); ok('13. Atlandi', true); ok('14. Atlandi', true);
  }

  /* --- 5) ANTI-CHEAT ------------------------------------------------ */
  errors.length = 0;
  send('stats', { stats: { armor: 9999, physicalDamage: 9999 } });   // istemci stat uyduramaz
  await sleep(300);
  ok('15. ANTI-CHEAT: istemci STATS gonderemiyor', errors.includes('bad_protocol'), errors.join(', '));
  ok('16. Uydurma paket statlari degistirmedi', stats.stats.armor < 100, `zirh ${stats.stats.armor}`);

  errors.length = 0;
  send('useItem', { slot: 999 });
  await sleep(250);
  ok('17. ANTI-CHEAT: olmayan slot kullanilamiyor', errors.includes('invalid'), errors.join(', '));

  /* --- 6) Aclik esikleri veride ------------------------------------- */
  ok('18. Aclik esikleri ve cezalari data/effects.json icinde (kodda degil)',
    Object.keys(EFFECTS).includes('hungry') && Object.keys(EFFECTS).includes('starving'),
    Object.keys(EFFECTS).join(', '));

  /* --- 7) Envanter: sirt cantasi kilidi (BLOK C4) -------------------- */
  ok('19. Envanter paketi kilit bilgisini tasiyor (istemci ne cizecegini bilsin)',
    typeof invNet.usable === 'number' && invNet.usable === invNet.base,
    `usable ${invNet.usable}, base ${invNet.base} (sirt cantasi yok)`);

  const doluSlot = inv.findIndex((x) => x);
  const kilitliSlot = invNet.usable + 2;
  send('moveItem', { from: doluSlot, to: kilitliSlot });
  await sleep(400);
  ok('20. ANTI-CHEAT: kilitli slota tasima sunucuda reddedildi',
    !!inv[doluSlot] && !inv[kilitliSlot],
    `slot ${doluSlot} yerinde, slot ${kilitliSlot} bos`);

  const bosSlot = inv.findIndex((x, i) => i > doluSlot && i < invNet.usable && !x);
  send('moveItem', { from: doluSlot, to: bosSlot });
  await sleep(400);
  ok('21. Acik slota tasima calisiyor (surukle-birak bunu kullanir)',
    !!inv[bosSlot] && !inv[doluSlot], `slot ${doluSlot} -> ${bosSlot}`);

  console.log(`\n${pass}/${pass + fail} gecti`);
  ws.close();
  process.exit(fail ? 1 : 0);
};

setTimeout(() => { console.log('\nZAMAN ASIMI'); process.exit(1); }, 180000);
