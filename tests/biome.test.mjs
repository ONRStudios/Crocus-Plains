/**
 * BLOK B3 - biyom haritalari ve harita kenari gecitleri testi.
 *
 * Her biyom icin:
 *   - Meadowbrook'un kenarindaki aciklik YURUYEREK ulasilabilir mi
 *   - uzerine basinca biyoma gecilir mi, varis noktasi dogru mu
 *   - varis noktasi donus gecidinin ICINDE degil (ping-pong olmasin)
 *   - donus gecidine basinca Meadowbrook'a donulur mu, dogru yere mi
 *   - biyomun EKONOMIK KIMLIGI var mi (BLOK D: hammadde bir yerde yogunlasmali)
 */
import fs from 'node:fs';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { kapaliSahne, kapaliDogrula } from './_kapali.mjs';

/* Kapali sahne bekcisi: sunucuya baglanmadan once karar verir (bkz _kapali.mjs). */
if (kapaliSahne('darkwood') || kapaliSahne('stonepass') || kapaliSahne('mirefen')) {
  kapaliDogrula('biyom gecitleri', { sahneler: ['darkwood', 'stonepass', 'mirefen'] });
}
/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = process.env.NAME || 'BiyomTest';
const TICK_MS = 50;
const TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));
const zonesOf = (m) => m.layers.find((l) => l.name === 'zones').objects;
const spawnsOf = (m) => m.layers.find((l) => l.name === 'spawns').objects;

const hub = readMap('assets/maps/meadowbrook.tmj');

/** Meadowbrook'taki biyom gecitleri (bina kapilari haric: kind=portal) */
/**
 * Meadowbrook'un yuruyus gecitleri arasindan BIYOMLARI ayikla.
 * Arazi bolgesi de kenardan yuruyerek gecilen bir sahnedir ama biyom degildir:
 * icinde "plots" katmani vardir, hammadde kimligi yoktur (BLOK E1).
 */
const biyomMu = (id) => !readMap(`assets/maps/${id}.tmj`).layers.some((l) => l.name === 'plots');

const BIYOMLAR = zonesOf(hub)
  .filter((o) => props(o).kind === 'portal' && props(o).mode === 'walk' && biyomMu(props(o).to))
  .map((gate) => {
    const p = props(gate);
    const bm = readMap(`assets/maps/${p.to}.tmj`);
    return {
      ad: p.label, sahne: p.to,
      kapiRect: { x: gate.x, y: gate.y, w: gate.width, h: gate.height },
      varisIceri: zonesOf(bm).find((o) => o.name === p.toEntry),
      donusKapi: zonesOf(bm).find((o) => props(o).kind === 'portal'),
      varisDisari: zonesOf(hub).find((o) => o.name === `from_${p.to}`),
      spawnlar: spawnsOf(bm).map((s) => props(s).kind),
      boyut: { w: bm.width, h: bm.height },
    };
  });

const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
const send = (t, p = {}) => ws.send(JSON.stringify({ ...p, t }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let self = null, sceneId = null, sceneName = null, seq = 0;
let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};

ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data.toString());
  if (m.t === 'self') { self = { x: m.x, y: m.y }; return; }
  if (m.t === 'welcome') { sceneId = m.scene.id; sceneName = m.scene.name; self = { x: m.you.x, y: m.you.y }; return; }
  if (m.t === 'sceneChange') { sceneId = m.scene.id; sceneName = m.scene.name; self = { x: m.you.x, y: m.you.y }; return; }
};

/* --- Yol bulma (carpisma + entity engelleri) ---------------------------- */
const DEFS = {};
for (const [f, a] of [['resource_nodes', 'nodes'], ['stations', 'stations'], ['mobs', 'mobs']]) {
  for (const d of JSON.parse(fs.readFileSync(`${ROOT}/data/${f}.json`, 'utf8'))[a]) DEFS[d.id] = d;
}
const gridCache = new Map();
function gridOf(id) {
  if (gridCache.has(id)) return gridCache.get(id);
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
  gridCache.set(id, g);
  return g;
}
function bfs(id, fx, fy, tx, ty) {
  const g = gridOf(id);
  if (g.solid(tx, ty)) return null;
  const key = (x, y) => y * g.w + x;
  const prev = new Map([[key(fx, fy), null]]);
  const q = [[fx, fy]];
  let head = 0;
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
async function walkTo(tx, ty) {
  const bas = sceneId;
  const yol = bfs(sceneId, Math.floor(self.x / TS), Math.floor(self.y / TS), Math.floor(tx / TS), Math.floor(ty / TS));
  if (!yol) return false;
  /* ADIM 2 TILE: stepToward iki ara nokta arasinda DUZ gider, engelden kacinmaz.
   * Daha genis atlamalarda bu duz cizgi, BFS'in dolandigi bir engelin kosesini
   * kesip oyuncuyu ona yaslayabiliyor - sehre mesale direkleri eklendikten
   * sonra tam bu yasandi (indoor ve landlord testleri yuruyemedi). */
  for (let i = 2; i < yol.length; i += 2) {
    if (sceneId !== bas) return true;
    await stepToward(yol[i][0] * TS + TS / 2, yol[i][1] * TS + TS / 2);
  }
  if (sceneId !== bas) return true;
  return stepToward(tx, ty);
}
const yakin = (a, b, tol = 2) => Math.abs(a - b) <= tol;
const icinde = (x, y, r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

ws.onopen = async () => {
  send('hello', { v: 1, name: NAME, appearance: {} });
  await sleep(900);

  console.log('=== BLOK B3 - BIYOM GECITLERI TESTI ===\n');
  ok('0. Meadowbrook\'a giris', sceneId === 'meadowbrook');
  ok('0b. Uc biyom gecidi acilmis', BIYOMLAR.length === 3, `${BIYOMLAR.length} gecit`);

  let n = 0;
  for (const b of BIYOMLAR) {
    n++;
    console.log(`\n--- ${n}. ${b.ad} (${b.sahne}) ---`);

    // Kenardaki acikligin ortasina yuru
    const gx = b.kapiRect.x + b.kapiRect.w / 2, gy = b.kapiRect.y + b.kapiRect.h / 2;
    const ulasildi = await walkTo(gx, gy);
    ok(`${n}.1 kenar acikligi yuruyerek ulasilabilir`, ulasildi !== false);
    await sleep(700);

    ok(`${n}.2 biyoma gecildi (uzerine basarak, E'siz)`, sceneId === b.sahne, `sahne=${sceneId} "${sceneName}"`);
    if (sceneId !== b.sahne) { console.log('    (gecilemedi - kalan adimlar atlaniyor)'); continue; }

    ok(`${n}.3 varis noktasi dogru`,
      yakin(self.x, b.varisIceri.x) && yakin(self.y, b.varisIceri.y),
      `beklenen (${b.varisIceri.x}, ${b.varisIceri.y}) gelen (${self.x}, ${self.y})`);

    ok(`${n}.4 varis noktasi donus gecidinin ICINDE degil`,
      !icinde(self.x, self.y, b.donusKapi));

    const sx = self.x, sy = self.y;
    await sleep(700);
    ok(`${n}.5 variste savrulma/ping-pong yok`,
      sceneId === b.sahne && yakin(self.x, sx, 1) && yakin(self.y, sy, 1),
      `sahne=${sceneId}`);

    // Biyom kimligi: hangi hammadde baskin?
    const say = {};
    for (const k of b.spawnlar) say[k] = (say[k] || 0) + 1;
    const grup = (on) => Object.entries(say).filter(([k]) => k.startsWith(on)).reduce((a, [, v]) => a + v, 0);
    const agac = grup('tree_'), cevher = grup('ore_'), ot = say.herb_patch || 0;
    const baskin = agac >= cevher && agac >= ot ? 'agac' : cevher >= ot ? 'cevher' : 'ot';
    const beklenenBaskin = { darkwood: 'agac', stonepass: 'cevher', mirefen: 'ot' }[b.sahne];
    ok(`${n}.6 biyomun ekonomik kimligi var (${beklenenBaskin} baskin)`,
      baskin === beklenenBaskin,
      `agac ${agac}, cevher ${cevher}, ot ${ot} -> baskin: ${baskin}`);

    // Donus gecidine yuru
    const rx = b.donusKapi.x + b.donusKapi.width / 2, ry = b.donusKapi.y + b.donusKapi.height / 2;
    await walkTo(rx, ry);
    await sleep(700);

    ok(`${n}.7 Meadowbrook'a donuldu`, sceneId === 'meadowbrook', `sahne=${sceneId}`);
    ok(`${n}.8 kapinin ic tarafina dusuldu`,
      yakin(self.x, b.varisDisari.x) && yakin(self.y, b.varisDisari.y),
      `beklenen (${b.varisDisari.x}, ${b.varisDisari.y}) gelen (${self.x}, ${self.y})`);

    const ds = sceneId;
    await sleep(700);
    ok(`${n}.9 donunce hemen geri gitmiyor`, sceneId === ds, `sahne=${sceneId}`);

    const hx = self.x, hy = self.y;
    for (let i = 0; i < 10; i++) { seq++; send('input', { seq, dt: TICK_MS, r: 1, l: 0, u: 0, d: 0, run: 0 }); await sleep(TICK_MS); }
    await sleep(200);
    ok(`${n}.10 gecisten sonra hareket calisiyor`, Math.hypot(self.x - hx, self.y - hy) > 4,
      `(${hx.toFixed(0)},${hy.toFixed(0)}) -> (${self.x.toFixed(0)},${self.y.toFixed(0)})`);
  }

  console.log(`\n${pass}/${pass + fail} gecti`);
  ws.close();
  process.exit(fail ? 1 : 0);
};

setTimeout(() => { console.log('\nZAMAN ASIMI'); process.exit(1); }, 300000);
