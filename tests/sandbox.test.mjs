/**
 * BLOK E2 - ARAZI ICI SANDBOX, CANLI SUNUCUDA. IKI OYUNCUYLA.
 *
 * BLOK E'nin uc cumlesi burada sinaniyor:
 *   "Oyuncu kendi citini/kapisini/kilidini kurar"
 *   "Baskasinin arazisine GIRILEBILIR ama YIKILAMAZ"
 *   "Kilit acikssa -> iceri girilir ve YAGMALANABILIR"
 *
 * Iki istemci baglanir:
 *   A = arazinin sahibi   (cit, kapi, sandik kurar)
 *   B = yabanci           (kurmaya, sokmeye, yagmalamaya calisir)
 *
 * KISAYOL NOTU: A'nin arazisini GERCEKTEN tapu masasindan almasi gerekiyor -
 * parselin sahibi sunucunun BELLEGINDE de guncellenmeli, veritabanina yazmak
 * yetmez. Ama arazinin ta ucuna yurumek testi dakikalarca uzatirdi; o yuzden
 * satin alma gercek, oraya GITME kisayolla yapiliyor (cikis yap, karakterin
 * konumunu yaz, geri bagla).
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { levelFromXp } from '../shared/formulas.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { kapaliSahne, kapaliDogrula } from './_kapali.mjs';

/* Kapali sahne bekcisi: sunucuya baglanmadan once karar verir (bkz _kapali.mjs). */
if (kapaliSahne('homestead')) kapaliDogrula('arazi ici sandbox', { sahneler: ['homestead'], ozellikler: ['station_coach'] });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const BASE = (process.env.NAME || 'Sandbox').slice(0, 12);
const NAME_A = `${BASE}A`;
const NAME_B = `${BASE}B`;
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));

const PLOTS_CFG = readData('plots.json');
const BUILDS = readData('buildables.json');
const BUILD_BY_ID = Object.fromEntries(BUILDS.objects.map((b) => [b.id, b]));
const CONFIG = JSON.parse(fs.readFileSync(`${ROOT}/config/server.config.json`, 'utf8'));
const DB_PATH = path.join(ROOT, process.env.DB_FILE || CONFIG.db.file);

let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ==========================================================================
 * ISTEMCI
 * ========================================================================== */
class Client {
  constructor(name) {
    this.name = name;
    this.ws = null;
    this.self = null; this.sceneId = null; this.seq = 0;
    this.coins = null; this.characterId = null;
    this.inv = []; this.skills = {};
    this.plots = []; this.office = null; this.buildMenu = null; this.storage = null;
    this.travel = null; this.dialog = null;
    this.entities = new Map();
    this.errors = [];
  }

  send(t, p = {}) { this.ws.send(JSON.stringify({ ...p, t })); }

  connect() {
    return new Promise((resolve, reject) => {
      this.entities.clear();
      this.office = null; this.buildMenu = null; this.storage = null;
      this.travel = null; this.dialog = null; this.station = null; this.errors.length = 0;
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      this.ws.onopen = () => this.send('hello', { v: 1, name: this.name, appearance: {} });
      this.ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data.toString());
        switch (m.t) {
          case 'welcome':
            this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y };
            this.characterId = m.you.characterId; this.plots = m.scene.plots || [];
            resolve(m);
            break;
          case 'sceneChange':
            this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y };
            this.entities.clear(); this.plots = m.scene.plots || [];
            break;
          case 'self': this.self = { x: m.x, y: m.y }; if (m.coins !== undefined) this.coins = m.coins; break;
          case 'inventory': this.inv = m.slots || []; break;
          case 'skills': this.skills = m.lines || {}; break;
          case 'plots':
            for (const y of m.patch || []) {
              const i = this.plots.findIndex((q) => q.k === y.k);
              if (i >= 0) this.plots[i] = y;
            }
            break;
          case 'landOffice': this.office = m; break;
          case 'buildMenu': this.buildMenu = m; break;
          case 'storage': this.storage = m; break;
          case 'travel': this.travel = m; break;
          case 'station': this.station = m; break;
          case 'dialog': this.dialog = m.node; break;
          case 'error': this.errors.push(m.code); break;
          case 'snapshot':
            for (const a of m.add || []) this.entities.set(a.id, a);
            for (const u of m.upd || []) Object.assign(this.entities.get(u.id) || {}, u);
            for (const d of m.del || []) this.entities.delete(d);
            break;
        }
      };
      this.ws.onerror = () => reject(new Error(`${this.name}: baglanilamadi`));
    });
  }

  disconnect() { return new Promise((r) => { this.ws.onclose = () => r(); this.ws.close(); }); }

  countOf(itemId) {
    return this.inv.reduce((n, s) => n + (s && s.item === itemId ? s.qty : 0), 0);
  }
  slotOf(itemId) { return this.inv.findIndex((s) => s && s.item === itemId); }
  /**
   * Gorus alanindaki yapilar.
   * @param kind    'barrier' | 'gate' | 'storage' | 'station' (bos = hepsi)
   * @param ownerId SADECE bu karakterin yapilari (bos = herkes)
   *
   * Sahip filtresi SART: bolge tekrar tekrar test edildigi icin komsu
   * parsellerde eski kosularin yapilari duruyor ve AoI onlari da gosteriyor.
   */
  buildsHere(kind, ownerId = null) {
    return [...this.entities.values()].filter((e) => e.t === 'build'
      && (!kind || BUILD_BY_ID[e.k]?.kind === kind)
      && (ownerId == null || e.o === ownerId));
  }

  async stepToward(px, py, maxTicks = 80) {
    const bas = this.sceneId;
    for (let i = 0; i < maxTicks; i++) {
      if (this.sceneId !== bas) return true;
      const dx = px - this.self.x, dy = py - this.self.y;
      if (Math.hypot(dx, dy) < 5) return true;
      this.seq++;
      this.send('input', {
        seq: this.seq, dt: TICK_MS,
        l: dx < -2 ? 1 : 0, r: dx > 2 ? 1 : 0, u: dy < -2 ? 1 : 0, d: dy > 2 ? 1 : 0, run: 0,
      });
      await sleep(TICK_MS);
    }
    return false;
  }

  /**
   * Yapiyi kurmadan ONCE yanina yurur.
   * Sunucu uzaktan insaata izin vermiyor (ANTI-CHEAT) - gercek oyuncu da
   * kuracagi yere gider. Test bunu atlayamaz.
   */
  async kur(objectId, tx, ty) {
    const def = BUILD_BY_ID[objectId];
    const fw = def.tiles?.w ?? 1, fh = def.tiles?.h ?? 1;
    const cx = (tx + fw / 2) * TS, cy = (ty + fh) * TS;
    await this.walkTo(cx, cy + 24);
    this.errors.length = 0;
    this.send('plotBuild', { objectId, tx, ty });
    await sleep(700);
  }

  async walkTo(px, py) {
    const bas = this.sceneId;
    const yol = bfs(this.sceneId, Math.floor(this.self.x / TS), Math.floor(this.self.y / TS),
      Math.floor(px / TS), Math.floor(py / TS));
    if (!yol) return false;
    /* ADIM 2 TILE: stepToward iki ara nokta arasinda DUZ gider, engelden kacinmaz.
     * Daha genis atlamalarda bu duz cizgi, BFS'in dolandigi bir engelin kosesini
     * kesip oyuncuyu ona yaslayabiliyor - sehre mesale direkleri eklendikten
     * sonra tam bu yasandi (indoor ve landlord testleri yuruyemedi). */
    for (let i = 2; i < yol.length; i += 2) {
      if (this.sceneId !== bas) return true;
      await this.stepToward(yol[i][0] * TS + TS / 2, yol[i][1] * TS + TS / 2);
    }
    return this.stepToward(px, py);
  }
}

/* --- yol bulma (economy/biome testleriyle ayni) ------------------------ */
const DEFS = {};
for (const [f, a] of [['resource_nodes', 'nodes'], ['stations', 'stations'], ['mobs', 'mobs']]) {
  for (const d of readData(`${f}.json`)[a]) DEFS[d.id] = d;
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
  const sp = m.layers.find((l) => l.name === 'spawns')?.objects || [];
  for (const s of sp) { const b = DEFS[props(s).kind]?.collision; if (b) mark(s.x, s.y, b); }
  for (const e of EXTRA_SPAWNS[id] || []) { const b = DEFS[e.kind]?.collision; if (b) mark(e.tx * TS + TS / 2, e.ty * TS + TS, b); }
  const g = {
    w: m.width, h: m.height,
    solid: (tx, ty) => tx < 0 || ty < 0 || tx >= m.width || ty >= m.height
      || (col[ty * m.width + tx] || 0) !== 0 || eng.has(ty * m.width + tx),
  };
  gridCache.set(id, g); return g;
}
function bfs(id, fx, fy, tx, ty) {
  const g = gridOf(id);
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

/* ==========================================================================
 * VERITABANI KISAYOLLARI
 * Testin sinadigi sey OYNAMA degil, KURALLAR. Yarim saat oduncululuk yapmak
 * yerine karakteri kidemli ve malzemeli hale getiriyoruz.
 * ========================================================================== */
function withDb(fn) {
  const db = new DatabaseSync(DB_PATH);
  try { return fn(db); } finally { db.close(); }
}

function hazirla(characterId, { level = 5, coins = 500, dakika = 60, esyalar = [], sahne, x, y }) {
  withDb((db) => {
    const alanlar = ['coins = ?', 'playtime_ms = ?'];
    const degerler = [coins, dakika * 60000];
    if (sahne) { alanlar.push('scene_id = ?'); degerler.push(sahne); }
    if (x != null) { alanlar.push('x = ?', 'y = ?'); degerler.push(x, y); }
    db.prepare(`UPDATE characters SET ${alanlar.join(', ')} WHERE id = ?`).run(...degerler, characterId);

    let xp = 0;
    while (levelFromXp(xp).level < level) xp += 25;
    for (const s of ['construction', 'woodcutting']) {
      db.prepare(`INSERT INTO skill_lines (character_id, skill_id, xp, level) VALUES (?, ?, ?, ?)
                  ON CONFLICT(character_id, skill_id) DO UPDATE SET xp=excluded.xp, level=excluded.level`)
        .run(characterId, s, xp, levelFromXp(xp).level);
    }

    if (esyalar.length) {
      db.prepare('DELETE FROM inventory WHERE character_id = ?').run(characterId);
      const st = db.prepare('INSERT INTO inventory (character_id, slot, item_id, qty, durability, meta) VALUES (?, ?, ?, ?, ?, ?)');
      esyalar.forEach((e, i) => st.run(characterId, i, e.item, e.qty, e.dur ?? null, null));
    }
  });
}

/* ==========================================================================
 * TEST
 * ========================================================================== */
setTimeout(() => { console.log('KALDI  zaman asimi'); process.exit(1); }, 300000);

const A = new Client(NAME_A);
const B = new Client(NAME_B);

console.log('=== BLOK E2 - ARAZI ICI SANDBOX (canli, iki oyuncu) ===\n');

/* --- 0) A karakterini kur ve arazi al ---------------------------------- */
await A.connect();
await sleep(900);
await A.disconnect();
await sleep(600);

hazirla(A.characterId, {
  level: 5, coins: PLOTS_CFG.price + 200, dakika: PLOTS_CFG.requires.playtimeMin + 10,
  esyalar: [
    { item: 'plank', qty: 40 }, { item: 'stick', qty: 40 },
    { item: 'rope', qty: 4 }, { item: 'axe_copper', qty: 1, dur: 9 },
    { item: 'log_oak', qty: 6 },
  ],
});

await A.connect();
await sleep(900);

// Kale'ye yuru, tapu memurundan arazi al
const kaleKapi = readMap('assets/maps/meadowbrook.tmj').layers.find((l) => l.name === 'zones')
  .objects.find((o) => props(o).building === 'town_hall');
await A.walkTo(kaleKapi.x, kaleKapi.y + 48);
await A.walkTo(kaleKapi.x, kaleKapi.y + 10);
A.send('usePortal', { id: kaleKapi.id });
await sleep(1000);

const memur = [...A.entities.values()].find((e) => e.t === 'npc' && /Tapu/i.test(e.n || ''));
if (memur) {
  await A.walkTo(memur.x, memur.y + 20);
  A.send('interact', { targetId: memur.id });
  await sleep(500);
  const i = (A.dialog?.options || []).findIndex((o) => /arazi/i.test(o.text));
  A.send('dialog', { npcId: memur.id, option: i });
  await sleep(700);
}
const hedefParsel = A.office?.regions?.find((r) => r.sceneId === 'homestead')?.plots?.[0];
A.send('plotClaim', { sceneId: 'homestead', plotKey: hedefParsel?.key });
await sleep(900);
const ARAZI = A.office?.mine;
ok('0. Hazirlik: A arazisini aldi', !!ARAZI, ARAZI?.key || A.errors.join(', '));
if (!ARAZI) { console.log(`\n${pass}/${pass + fail} gecti`); process.exit(1); }

// Arazinin ortasina isinla (yurumek dakikalar surerdi)
const merkezX = (ARAZI.tileX + ARAZI.w / 2) * TS;
const merkezY = (ARAZI.tileY + ARAZI.h / 2) * TS;
await A.disconnect();
await sleep(600);
hazirla(A.characterId, {
  level: 5, coins: 200, dakika: PLOTS_CFG.requires.playtimeMin + 10,
  sahne: 'homestead', x: merkezX, y: merkezY,
  esyalar: [
    { item: 'plank', qty: 40 }, { item: 'stick', qty: 40 },
    { item: 'rope', qty: 4 }, { item: 'axe_copper', qty: 1, dur: 9 },
    { item: 'log_oak', qty: 6 },
  ],
});
await A.connect();
await sleep(1000);

/* --- 1) Insa menusu ---------------------------------------------------- */
A.send('buildOpen', {});
await sleep(500);
ok('1. A kendi arazisinin uzerinde', A.buildMenu?.onPlot === true, `parsel=${A.buildMenu?.plotKey}`);
ok('2. Insa menusu sunucudan geliyor',
  (A.buildMenu?.objects || []).length >= 6, `${A.buildMenu?.objects?.length} yapi`);
ok('3. Malzemesi olan/olmayan sunucuda isaretleniyor',
  A.buildMenu.objects.find((o) => o.id === 'fence_wood')?.afford === true);

/* --- 2) Cit kur -------------------------------------------------------- */
// Parselin ortasina yakin kur - A oraya dogar, kisa yuruyusle ulasir
const t0 = { tx: ARAZI.tileX + Math.floor(ARAZI.w / 2) - 2, ty: ARAZI.tileY + Math.floor(ARAZI.h / 2) - 2 };
const tahtaOnce = A.countOf('plank');
const insaatOnce = A.skills.construction?.xp ?? 0;
await A.kur('fence_wood', t0.tx, t0.ty);

const citler = A.buildsHere('barrier', A.characterId);
ok('4. CIT KURULDU', citler.length === 1, citler.length ? `id=${citler[0].id}` : A.errors.join(', '));
ok('5. Malzeme cantadan dusuldu',
  A.countOf('plank') === tahtaOnce - 1, `${tahtaOnce} -> ${A.countOf('plank')} tahta`);
ok('6. Insaat ugrasi puan verdi',
  (A.skills.construction?.xp ?? 0) > insaatOnce,
  `${insaatOnce} -> ${A.skills.construction?.xp}`);
ok('7. Yapinin sahibi kayitli', citler[0]?.o === A.characterId);

/* --- 3) Yerlestirme kurallari ------------------------------------------ */
A.errors.length = 0;
A.send('plotBuild', { objectId: 'fence_wood', tx: t0.tx, ty: t0.ty });
await sleep(400);
ok('8. Ayni tile\'a ikinci yapi kurulamiyor',
  A.errors.includes('blocked'), A.errors.join(', ') || 'hata gelmedi');

A.errors.length = 0;
A.send('plotBuild', { objectId: 'fence_wood', tx: ARAZI.tileX - 3, ty: ARAZI.tileY - 3 });
await sleep(400);
ok('9. Parselin DISINA kurulamiyor',
  A.errors.includes('not_on_plot') || A.errors.includes('not_owner'), A.errors.join(', '));

A.errors.length = 0;
A.send('plotBuild', { objectId: 'fence_wood', tx: ARAZI.tileX + ARAZI.w - 1, ty: ARAZI.tileY + 1 });
await sleep(400);
const tasan = A.errors.length === 0;
A.errors.length = 0;
A.send('plotBuild', { objectId: 'build_forge', tx: ARAZI.tileX + ARAZI.w - 1, ty: ARAZI.tileY + 1 });
await sleep(400);
ok('10. Cok tile\'li yapi parsel kenarindan TASAMIYOR',
  A.errors.includes('not_on_plot') || A.errors.includes('blocked'), A.errors.join(', '));

/* --- 4) Kapi ve kilit --------------------------------------------------- */
await A.kur('gate_wood', t0.tx + 2, t0.ty);
const kapilar = A.buildsHere('gate', A.characterId);
ok('11. KAPI KURULDU', kapilar.length === 1, kapilar.length ? `durum=${kapilar[0].s}` : A.errors.join(', '));
ok('12. Yeni kapi ACIK basliyor', kapilar[0]?.s === 'open');

if (kapilar[0]) { A.send('interact', { targetId: kapilar[0].id }); await sleep(500); }
ok('13. Sahibi kapiyi KILITLEYEBILIYOR',
  A.entities.get(kapilar[0].id)?.s === 'locked', `durum=${A.entities.get(kapilar[0].id)?.s}`);

/* --- 5) Sandik ---------------------------------------------------------- */
await A.kur('chest_wood', t0.tx, t0.ty + 2);
const sandiklar = A.buildsHere('storage', A.characterId);
ok('14. SANDIK KURULDU', sandiklar.length === 1, sandiklar.length ? '' : A.errors.join(', '));

if (!sandiklar.length) { console.log(`
${pass}/${pass + fail} gecti`); process.exit(1); }
const SANDIK = sandiklar[0];
await A.walkTo(SANDIK.x, SANDIK.y + 18);
A.send('interact', { targetId: SANDIK.id });
await sleep(500);
ok('15. Sahibi sandigi acabiliyor', A.storage?.mine === true, `${A.storage?.size} yigin`);

const baltaSlot = A.slotOf('axe_copper');
A.send('storageMove', { targetId: SANDIK.id, dir: 'in', slot: baltaSlot, qty: 1 });
await sleep(500);
ok('16. Esya sandiga konuldu',
  (A.storage?.slots || []).some((s) => s && s.item === 'axe_copper'),
  `${(A.storage?.slots || []).filter(Boolean).length} yigin`);
ok('17. Yipranmis alet dayanikliligini KORUYOR',
  (A.storage?.slots || []).find((s) => s && s.item === 'axe_copper')?.dur === 9,
  `dayaniklilik ${(A.storage?.slots || []).find((s) => s && s.item === 'axe_copper')?.dur}`);
ok('18. Esya cantadan cikti', A.countOf('axe_copper') === 0);

A.errors.length = 0;
A.send('plotRemove', { targetId: SANDIK.id });
await sleep(400);
ok('19. DOLU sandik sokulemiyor (icerik yok olmasin)',
  A.errors.includes('not_empty'), A.errors.join(', ') || 'hata gelmedi');

/* --- 6) Kalicilik ------------------------------------------------------- */
await A.disconnect();
await sleep(700);
await A.connect();
await sleep(1200);
const kalanYapilar = A.buildsHere(null, A.characterId);
ok('20. Yapilar cikip girince duruyor (kalici)',
  kalanYapilar.length === 3, `${kalanYapilar.length} yapi`);
ok('21. Kapinin kilidi de kalici',
  kalanYapilar.find((e) => BUILD_BY_ID[e.k]?.kind === 'gate')?.s === 'locked');

/* ==========================================================================
 * 7) YABANCI  -  "girilebilir ama YIKILAMAZ"
 * ========================================================================== */
await B.connect();
await sleep(900);
await B.disconnect();
await sleep(600);
// B'yi A'nin parselinin HEMEN DISINA koy
hazirla(B.characterId, {
  level: 5, coins: 100, dakika: 60,
  sahne: 'homestead',
  x: (ARAZI.tileX - 2) * TS, y: merkezY,
  esyalar: [{ item: 'plank', qty: 10 }, { item: 'stick', qty: 10 }],
});
await B.connect();
await sleep(1200);

ok('22. B ayni bolgede, A\'nin parselinin disinda',
  B.sceneId === 'homestead' && !B.plots.find((p) => p.k === ARAZI.key
    && B.self.x >= p.x && B.self.x < p.x + p.w),
  `(${Math.round(B.self.x)}, ${Math.round(B.self.y)})`);

B.errors.length = 0;
B.send('buildOpen', {});
await sleep(400);
ok('23. B kendi arazisinde olmadigini goruyor', B.buildMenu?.onPlot === false);

B.errors.length = 0;
B.send('plotBuild', { objectId: 'fence_wood', tx: ARAZI.tileX + 5, ty: ARAZI.tileY + 5 });
await sleep(400);
ok('24. YABANCI baskasinin arazisine YAPI KURAMIYOR',
  B.errors.includes('not_owner'), B.errors.join(', ') || 'hata gelmedi');

// B, A'nin yapilarini gorebilmeli (ayni sahne) - once yaklas
await B.walkTo(SANDIK.x - 40, SANDIK.y);
await sleep(500);
const bGorduguCit = B.buildsHere('barrier', A.characterId)[0];
ok('25. B, A\'nin yapilarini goruyor', !!bGorduguCit, bGorduguCit ? `id=${bGorduguCit.id}` : 'gormedi');

B.errors.length = 0;
B.send('plotRemove', { targetId: bGorduguCit?.id });
await sleep(400);
ok('26. "GIRILEBILIR AMA YIKILAMAZ" - yabanci yapi sokemiyor',
  B.errors.includes('not_owner'), B.errors.join(', ') || 'hata gelmedi');

const bKapi = B.buildsHere('gate', A.characterId)[0];
// Kapiya yaklas - yoksa reddin sebebi "kilitli" degil "cok uzaksin" olur
if (bKapi) await B.walkTo(bKapi.x, bKapi.y + 22);
B.errors.length = 0;
B.send('interact', { targetId: bKapi?.id });
await sleep(400);
ok('27. Yabanci KILITLI kapiyi acamiyor',
  B.errors.includes('locked'), B.errors.join(', ') || 'hata gelmedi');

/* --- 8) YAGMA: once disaridan, sonra iceriden ------------------------- */
const disarida = B.plots.find((p) => p.k === ARAZI.key);
await B.stepToward(disarida.x - 24, disarida.y + disarida.h / 2, 60);
B.errors.length = 0;
B.send('interact', { targetId: SANDIK.id });
await sleep(400);
ok('28. Yabanci parselin DISINDAN sandiga uzanamiyor',
  B.errors.includes('not_owner') || B.errors.includes('too_far'),
  B.errors.join(', ') || 'sandik acildi (olmamaliydi)');

// Iceri gir (cit sadece birkac tile - arazi henuz kapali degil)
await B.walkTo(SANDIK.x, SANDIK.y + 18);
B.errors.length = 0;
B.send('interact', { targetId: SANDIK.id });
await sleep(500);
ok('29. "KILIT ACIKSA ICERI GIRILIR" - yabanci iceride sandigi aciyor',
  B.storage?.targetId === SANDIK.id,
  B.storage?.targetId === SANDIK.id ? `${B.storage.name} acildi` : (B.errors.join(', ') || 'acilmadi'));
ok('30. Sandik yabancinin degil diye isaretli', B.storage?.mine === false);

/* Yabanci sandiga esya KOYABILIR - bilerek. Acik biraktigin sandiga birinin
 * cop doldurmasi da, hediye birakmasi da mumkun; ikisi de oyuncunun secimi. */
B.errors.length = 0;
const bTahtaOnce = B.countOf('plank');
B.send('storageMove', { targetId: SANDIK.id, dir: 'in', slot: B.slotOf('plank'), qty: 1 });
await sleep(500);
ok('31. Yabanci sandiga esya BIRAKABILIYOR (hediye de cop de)',
  B.countOf('plank') === bTahtaOnce - 1
  && (B.storage?.slots || []).some((x) => x && x.item === 'plank'),
  `${bTahtaOnce} -> ${B.countOf('plank')} tahta, sandikta ${(B.storage?.slots || []).filter(Boolean).length} yigin`);

B.errors.length = 0;
const baltaIdx = (B.storage?.slots || []).findIndex((s) => s && s.item === 'axe_copper');
B.send('storageMove', { targetId: SANDIK.id, dir: 'out', slot: baltaIdx, qty: 1 });
await sleep(600);
ok('32. "YAGMALANABILIR" - yabanci sandigi bosaltabiliyor',
  B.countOf('axe_copper') === 1, `balta: ${B.countOf('axe_copper')}`);
ok('33. Yagmalanan alet yipranmis haliyle gecti',
  B.inv.find((s) => s && s.item === 'axe_copper')?.dur === 9,
  `dayaniklilik ${B.inv.find((s) => s && s.item === 'axe_copper')?.dur}`);
ok('34. Alinan yigin sandiktan dustu (birakilan tahta duruyor)',
  !(B.storage?.slots || []).some((x) => x && x.item === 'axe_copper')
  && (B.storage?.slots || []).some((x) => x && x.item === 'plank'),
  `sandikta: ${(B.storage?.slots || []).filter(Boolean).map((x) => x.item).join(', ') || 'bos'}`);

/* --- 9) Sokum ve iade --------------------------------------------------- */
await A.walkTo(bGorduguCit.x, bGorduguCit.y + 18);
const tahtaSokumOnce = A.countOf('plank');
const dalSokumOnce = A.countOf('stick');
A.errors.length = 0;
A.send('plotRemove', { targetId: bGorduguCit.id });
await sleep(600);
ok('35. Sahibi kendi yapisini sokebiliyor',
  !A.entities.has(bGorduguCit.id), A.errors.join(', '));
const cit = BUILD_BY_ID.fence_wood;
const bekTahta = Math.floor(cit.cost.find((c) => c.item === 'plank').qty * BUILDS.refundRatio);
const bekDal = Math.floor(cit.cost.find((c) => c.item === 'stick').qty * BUILDS.refundRatio);
ok('36. Malzeme geri geldi',
  A.countOf('plank') === tahtaSokumOnce + bekTahta && A.countOf('stick') === dalSokumOnce + bekDal,
  `+${bekTahta} tahta, +${bekDal} dal`);

/* --- 10) Arazine kurdugun istasyon BEDAVA ------------------------------ */
await A.kur('build_workbench', t0.tx + 4, t0.ty + 4);
const tezgah = A.buildsHere('station', A.characterId)[0];
ok('37. Uretim istasyonu araziye kurulabiliyor', !!tezgah, A.errors.join(', '));

if (tezgah) {
  await A.walkTo(tezgah.x, tezgah.y + 20);
  const akceOnce = A.coins;
  // Sehirdeki tezgahta bu tarif ucretli (data/stations.json -> fee). Burada
  // malzeme gercekten harcanmali ki "uretim basladi ama para gitmedi" diyelim.
  const tarif = readData('recipes.json').recipes.find((r) => r.id === 'plank_oak');
  const kutukOnce = A.countOf('log_oak');
  A.errors.length = 0;
  A.send('craft', { recipeId: tarif.id });
  await sleep(700);
  ok('38. Arazideki tezgahta uretim BASLIYOR',
    A.countOf('log_oak') < kutukOnce, A.errors.join(', ') || `${kutukOnce} -> ${A.countOf('log_oak')} kutuk`);
  ok('39. ARAZINE KURDUGUN ISTASYON BEDAVA (sehirdeki paraliydi)',
    A.coins === akceOnce, `${akceOnce} -> ${A.coins} akce`);
  A.send('cancel', {});
  await sleep(300);

  /* --- E ile ACILIYOR MU, hem de ISTEMCININ hedefledigi mesafeden -------
   *
   * Sikayet: "cayir arazilerinde tezgahimi kullanamiyorum."
   *
   * Istemci bir yapiyi 36 px'e kadar "E ile ac" diye isaretliyor
   * (INTERACT_RANGE + 8). Sunucu ise arazi yapisinda 28 px'in disini
   * reddediyordu: iki taraf ayni mesafeyi konusmuyordu. Buradaki 34 px
   * tam o araliga denk geliyor - eski kodda TOO_FAR gelirdi. */
  await A.walkTo(tezgah.x, tezgah.y + 34);
  A.errors.length = 0; A.station = null;
  A.send('interact', { targetId: tezgah.id });
  await sleep(400);
  ok('40. Arazideki tezgah E ile aciliyor (istemcinin hedefledigi mesafeden)',
    !!A.station, A.station ? A.station.name : (A.errors.join(', ') || 'istasyon penceresi gelmedi'));
  ok('41. Acilan pencere TARIFLERI de getiriyor',
    (A.station?.recipes || []).includes('plank_oak'),
    `${(A.station?.recipes || []).length} tarif`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
A.ws.close(); B.ws.close();
process.exit(fail ? 1 : 0);
