/**
 * BLOK E3 - PAZAR, CANLI SUNUCUDA. IKI OYUNCUYLA.
 *
 * BLOK E'nin dort cumlesi burada sinaniyor:
 *   "Standlar HAZIR ve BOS olarak dunyada durmali"
 *   "Cok dusuk kira, biraktigin an biter"
 *   "Satis icin standin BASINDA DURMAK zorunludur"
 *   "Esyani toplamadan cikarsan -> stantta kalir -> CALINABILIR"
 *
 * A = satici (stant kiralar, mal dizer)
 * B = musteri (satin alir; satici yokken calar)
 *
 * Pazar meydani baslangic noktasinin dibinde - yuruyus kisa.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { EXTRA_SPAWNS } from '../server/game/spawns.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const BASE = (process.env.NAME || 'Pazar').slice(0, 12);
const NAME_A = `${BASE}A`;
const NAME_B = `${BASE}B`;
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));

const MARKET = readData('market.json');
const ITEMS = Object.fromEntries(readData('items.json').items.map((i) => [i.id, i]));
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
    this.inv = []; this.stall = null;
    this.entities = new Map();
    this.errors = [];
    this.toasts = [];
  }

  send(t, p = {}) { this.ws.send(JSON.stringify({ ...p, t })); }

  connect() {
    return new Promise((resolve, reject) => {
      this.entities.clear(); this.stall = null;
      this.errors.length = 0; this.toasts.length = 0;
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      this.ws.onopen = () => this.send('hello', { v: 1, name: this.name, appearance: {} });
      this.ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data.toString());
        switch (m.t) {
          case 'welcome':
            this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y };
            this.characterId = m.you.characterId;
            resolve(m);
            break;
          case 'sceneChange': this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y }; this.entities.clear(); break;
          case 'self': this.self = { x: m.x, y: m.y }; if (m.coins !== undefined) this.coins = m.coins; break;
          case 'inventory': this.inv = m.slots || []; break;
          case 'stall': this.stall = m; break;
          case 'toast': this.toasts.push(m.text); break;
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

  countOf(itemId) { return this.inv.reduce((n, s) => n + (s && s.item === itemId ? s.qty : 0), 0); }
  slotOf(itemId) { return this.inv.findIndex((s) => s && s.item === itemId); }
  stalls() { return [...this.entities.values()].filter((e) => e.t === 'stall'); }

  async stepToward(px, py, maxTicks = 90) {
    for (let i = 0; i < maxTicks; i++) {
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

  async walkTo(px, py) {
    const yol = bfs(this.sceneId, Math.floor(this.self.x / TS), Math.floor(this.self.y / TS),
      Math.floor(px / TS), Math.floor(py / TS));
    if (!yol) return this.stepToward(px, py);
    /* ADIM 2 TILE: stepToward iki ara nokta arasinda DUZ gider, engelden kacinmaz.
     * Daha genis atlamalarda bu duz cizgi, BFS'in dolandigi bir engelin kosesini
     * kesip oyuncuyu ona yaslayabiliyor - sehre mesale direkleri eklendikten
     * sonra tam bu yasandi (indoor ve landlord testleri yuruyemedi). */
    for (let i = 2; i < yol.length; i += 2) await this.stepToward(yol[i][0] * TS + TS / 2, yol[i][1] * TS + TS / 2);
    return this.stepToward(px, py);
  }

  /** Standi ac ve panelin gelmesini bekle. */
  async ac(stallEnt) {
    this.errors.length = 0;
    this.send('interact', { targetId: stallEnt.id });
    await sleep(500);
    return this.stall;
  }
}

/* --- yol bulma --------------------------------------------------------- */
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
  for (const s of m.layers.find((l) => l.name === 'spawns')?.objects || []) {
    const b = DEFS[props(s).kind]?.collision; if (b) mark(s.x, s.y, b);
  }
  for (const e of EXTRA_SPAWNS[id] || []) { const b = DEFS[e.kind]?.collision; if (b) mark(e.tx * TS + TS / 2, e.ty * TS + TS, b); }
  // Standlarin kendisi de kati
  for (const s of m.layers.find((l) => l.name === 'stalls')?.objects || []) {
    mark(s.x, s.y, readData('market.json').stall.collision);
  }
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

/* --- veritabani kisayolu: karakteri baslangica ve bilinen esyaya getir -- */
function hazirla(characterId, { coins, esyalar }) {
  const db = new DatabaseSync(DB_PATH);
  try {
    db.prepare("UPDATE characters SET coins = ?, scene_id = 'meadowbrook', x = 1024, y = 1056 WHERE id = ?")
      .run(coins, characterId);
    db.prepare('DELETE FROM inventory WHERE character_id = ?').run(characterId);
    const st = db.prepare('INSERT INTO inventory (character_id, slot, item_id, qty, durability, meta) VALUES (?, ?, ?, ?, NULL, NULL)');
    esyalar.forEach((e, i) => st.run(characterId, i, e.item, e.qty));
  } finally { db.close(); }
}

/* ==========================================================================
 * TEST
 * ========================================================================== */
setTimeout(() => { console.log('KALDI  zaman asimi'); process.exit(1); }, 240000);

const A = new Client(NAME_A);
const B = new Client(NAME_B);

console.log('=== BLOK E3 - PAZAR (canli, iki oyuncu) ===\n');

/* --- Hazirlik ---------------------------------------------------------- */
await A.connect(); await sleep(800); await A.disconnect(); await sleep(500);
await B.connect(); await sleep(800); await B.disconnect(); await sleep(500);
hazirla(A.characterId, { coins: 60, esyalar: [{ item: 'bread', qty: 5 }, { item: 'stone', qty: 9 }] });
hazirla(B.characterId, { coins: 80, esyalar: [{ item: 'fiber', qty: 3 }] });

await A.connect(); await sleep(1000);

/* --- 1) Standlar dunyada hazir ve bos ---------------------------------- */
const gorulen = A.stalls();
ok('1. Standlar dunyada hazir duruyor, aralarinda BOS olan var',
  gorulen.length >= 3 && gorulen.some((s) => s.s === 'free'),
  `${gorulen.length} stant, ${gorulen.filter((s) => s.s === 'free').length} bos`);
ok('2. Standlarin yonu sunucudan geliyor',
  new Set(gorulen.map((s) => s.f)).size >= 2,
  gorulen.map((s) => s.f).join(','));

/* BOS olani sec. Test ayni dunyada tekrar tekrar kosuluyor; sabit sirayla
 * secmek onceki kosunun kiraciligina takilir. */
const STANT = gorulen.find((s) => s.s === 'free') || gorulen[0];
const yaklas = (s, c) => c.walkTo(s.x, s.y + 26);
await yaklas(STANT, A);

/* --- 2) Kira ------------------------------------------------------------ */
await A.ac(STANT);
ok('3. Bos stant KIRALIK gorunuyor', A.stall?.mode === 'free', `mod=${A.stall?.mode}`);
ok('4. Kira bedeli SUNUCUDAN geliyor', A.stall?.rent === MARKET.rent, `${A.stall?.rent} akce`);

const akceKiraOnce = A.coins;
A.send('stallRent', { stallId: STANT.id });
await sleep(700);
ok('5. STANT KIRALANDI', A.stall?.mode === 'own', A.errors.join(', ') || `mod=${A.stall?.mode}`);
ok('6. PARA CIKISI: kira cuzdandan dusuldu',
  A.coins === akceKiraOnce - MARKET.rent, `${akceKiraOnce} -> ${A.coins}`);
ok('7. Kira suresi isliyor', (A.stall?.expiresIn ?? 0) > 0,
  `~${Math.round((A.stall?.expiresIn ?? 0) / 60000)} dk`);

/* --- 3) Tezgaha mal koy -------------------------------------------------- */
const FIYAT = 12;
A.send('stallList', { stallId: STANT.id, slot: A.slotOf('bread'), qty: 3, price: FIYAT });
await sleep(600);
ok('8. Tezgaha mal konuldu',
  (A.stall?.listings || []).some((l) => l.item === 'bread' && l.qty === 3),
  A.errors.join(', ') || `${(A.stall?.listings || []).length} kalem`);
ok('9. Mal cantadan cikti', A.countOf('bread') === 2, `${A.countOf('bread')} ekmek kaldi`);

A.errors.length = 0;
A.send('stallList', { stallId: STANT.id, slot: A.slotOf('stone'), qty: 1, price: 0 });
await sleep(400);
ok('10. ANTI-CHEAT: sifir fiyat reddediliyor',
  A.errors.includes('bad_price'), A.errors.join(', ') || 'kabul edildi');

A.errors.length = 0;
A.send('stallList', { stallId: STANT.id, slot: A.slotOf('stone'), qty: 1, price: MARKET.maxUnitPrice + 1 });
await sleep(400);
ok('11. ANTI-CHEAT: tavan ustu fiyat reddediliyor', A.errors.includes('bad_price'), A.errors.join(', '));

/* --- 4) Musteri gelir ---------------------------------------------------- */
await B.connect(); await sleep(1000);
const bStant = B.stalls().find((s) => s.id === STANT.id);
await yaklas(bStant, B);
await B.ac(bStant);

ok('12. Satici tezgahin basinda - stant SATISA ACIK',
  B.stall?.mode === 'buy', `mod=${B.stall?.mode}`);
ok('13. Musteri fiyati goruyor',
  (B.stall?.listings || [])[0]?.price === FIYAT, `${(B.stall?.listings || [])[0]?.price} akce`);

B.errors.length = 0;
B.send('stallRent', { stallId: STANT.id });
await sleep(400);
ok('14. ANTI-CHEAT: kirali stant baskasina kiralanamiyor',
  B.errors.includes('stall_taken'), B.errors.join(', ') || 'kiralandi');

B.errors.length = 0;
B.send('stallList', { stallId: STANT.id, slot: B.slotOf('fiber'), qty: 1, price: 5 });
await sleep(400);
ok('15. ANTI-CHEAT: baskasinin tezgahina mal konamiyor',
  B.errors.includes('not_owner'), B.errors.join(', ') || 'kondu');

/* --- 5) Alisveris -------------------------------------------------------- */
const kalem = (B.stall.listings || [])[0];
const bAkceOnce = B.coins, aAkceOnce = A.coins;
B.errors.length = 0;
B.send('stallBuy', { stallId: STANT.id, listingId: kalem.id, qty: 2 });
await sleep(800);

ok('16. SATIN ALINDI - mal aliciya gecti',
  B.countOf('bread') === 2, B.errors.join(', ') || `${B.countOf('bread')} ekmek`);
ok('17. Alicinin akcesi gitti',
  B.coins === bAkceOnce - FIYAT * 2, `${bAkceOnce} -> ${B.coins}`);
ok('18. SATICININ AKCESI ARTTI (oyuncudan oyuncuya)',
  A.coins === aAkceOnce + FIYAT * 2, `${aAkceOnce} -> ${A.coins}`);
ok('19. Tezgahtan dusuldu',
  (B.stall?.listings || [])[0]?.qty === 1, `${(B.stall?.listings || [])[0]?.qty} adet kaldi`);

/* --- 6) "Satis icin standin BASINDA DURMAK zorunludur" ------------------- */
await A.walkTo(STANT.x + 160, STANT.y + 120);      // satici uzaklasir
await sleep(900);

await B.ac(bStant);
ok('20. Satici ayrilinca stant SAHIPSIZ gorunuyor',
  B.stall?.mode === 'loot', `mod=${B.stall?.mode}`);

B.errors.length = 0;
B.send('stallBuy', { stallId: STANT.id, listingId: kalem.id, qty: 1 });
await sleep(500);
ok('21. Satici yokken SATIS OLMUYOR (BLOK E kurali)',
  B.errors.includes('seller_away'), B.errors.join(', ') || 'satis oldu');

/* --- 7) "Toplamadan cikarsan CALINABILIR" -------------------------------- */
const bEkmekOnce = B.countOf('bread');
const bAkceCalmaOnce = B.coins;
B.errors.length = 0;
B.send('stallTake', { stallId: STANT.id, listingId: kalem.id, qty: 1 });
await sleep(700);
ok('22. SAHIPSIZ MAL CALINABILIYOR (BLOK E)',
  B.countOf('bread') === bEkmekOnce + 1, B.errors.join(', ') || `${B.countOf('bread')} ekmek`);
ok('23. Calarken para odenmiyor', B.coins === bAkceCalmaOnce, `${B.coins} akce`);
ok('24. Tezgah bosaldi', (B.stall?.listings || []).length === 0);

/* --- 8) Satici doner ----------------------------------------------------- */
await A.walkTo(STANT.x, STANT.y + 26);
await sleep(900);
await A.ac(STANT);
ok('25. Satici dondu, stant yine YONETILEBILIR', A.stall?.mode === 'own', `mod=${A.stall?.mode}`);

// Geri alma da calisiyor mu?
A.send('stallList', { stallId: STANT.id, slot: A.slotOf('stone'), qty: 4, price: 3 });
await sleep(600);
const tasKalem = (A.stall?.listings || []).find((l) => l.item === 'stone');
ok('26. Yeni mal konuldu', !!tasKalem, `${(A.stall?.listings || []).length} kalem`);

const tasOnce = A.countOf('stone');
A.send('stallTake', { stallId: STANT.id, listingId: tasKalem.id, qty: 4 });
await sleep(600);
ok('27. Kiraci malini GERI ALABILIYOR',
  A.countOf('stone') === tasOnce + 4, `${tasOnce} -> ${A.countOf('stone')} tas`);

/* --- 9) "Biraktigin an biter" -------------------------------------------- */
A.send('stallRelease', { stallId: STANT.id });
await sleep(700);
ok('28. Stant birakildi - yine KIRALIK', A.stall?.mode === 'free', `mod=${A.stall?.mode}`);

await B.ac(bStant);
ok('29. Birakilan standi baskasi kiralayabiliyor',
  B.stall?.mode === 'free', `mod=${B.stall?.mode}`);
B.errors.length = 0;
B.send('stallRent', { stallId: STANT.id });
await sleep(700);
ok('30. Yeni kiraci stanti aldi', B.stall?.mode === 'own', B.errors.join(', ') || `mod=${B.stall?.mode}`);

/* --- 10) Idarenin dukkani hala ayri bir kanal ---------------------------- */
ok('31. Pazar akcesi oyuncudan oyuncuya akti (NPC arada yok)',
  A.coins > CONFIG.world.startingCoins - MARKET.rent,
  `satici: ${A.coins} akce`);

console.log(`\n${pass}/${pass + fail} gecti`);
/* --- Temizlik: standi geri birak -----------------------------------------
 * Test ayni dunyada tekrar tekrar kosuluyor. Kiraladigi stanti birakmazsa
 * bir sonraki kosu "stant dolu" diye kalir. */
B.send('stallRelease', { stallId: STANT.id });
await sleep(500);
ok('32. Test kendi standini geri birakti', B.stall?.mode === 'free', `mod=${B.stall?.mode}`);

A.ws.close(); B.ws.close();
process.exit(fail ? 1 : 0);
