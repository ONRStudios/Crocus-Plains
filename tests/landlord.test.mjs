/**
 * BLOK E4 - KIRALIK BINALAR, CANLI SUNUCUDA. IKI OYUNCUYLA.
 *
 * BLOK E'nin uc cumlesi burada sinaniyor:
 *   "Dis cepheleri hazir, IC MEKAN SANDBOX"
 *   "Merkeze yakin = yuksek haftalik kira, cevre = ucuz"
 *   "Kira odenmezse: bina yeniden kiraya cikar"
 *
 * A = ilk kiraci   (kiralar, icini kurar, sonra birakir)
 * B = ikinci kiraci (once reddedilir, A birakinca kiralar ve iceriyi devralir)
 *
 * SURE ASIMI NOTU: kira suresinin dolmasini beklemek 5 saat surerdi. Ayni
 * kodu calistiran YOL "binayi birak"tir (rentals.js: requestLeave ve
 * tickRentals ayni releaseBuilding + syncInteriorOwner cagrisini yapar);
 * test o yoldan gidiyor. Sayacin kendisi uc satir.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { EXTRA_SPAWNS } from '../server/game/spawns.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const BASE = (process.env.NAME || 'Kiraci').slice(0, 11);
const NAME_A = `${BASE}A`;
const NAME_B = `${BASE}B`;
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));

const CFG = readData('buildings.json');
const CONFIG = JSON.parse(fs.readFileSync(`${ROOT}/config/server.config.json`, 'utf8'));
const DB_PATH = path.join(ROOT, process.env.DB_FILE || CONFIG.db.file);

/**
 * Hedef bina KOSARKEN secilir.
 * Test ayni dunyada tekrar tekrar kosuluyor; sabit bir bina secmek onceki
 * kosunun kiraciligina takilir. Sehirde birden fazla kiralik bina var,
 * bostakini aliyoruz.
 */
let HEDEF = null, KIRA = 0, SIGN = null, DOOR = null, EXIT = null, PLOT = null;

/** Hangi bina secilirse secilsin yetsin diye: en pahali kiranin uc kati. */
const BOL_AKCE = Math.max(...Object.values(CFG.tiers).map((t) => t.rent)) * 4;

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
    this.inv = []; this.rental = null; this.buildMenu = null;
    this.entities = new Map();
    this.errors = [];
  }

  send(t, p = {}) { this.ws.send(JSON.stringify({ ...p, t })); }

  connect() {
    return new Promise((resolve, reject) => {
      this.entities.clear();
      this.rental = null; this.buildMenu = null; this.errors.length = 0;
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
          case 'sceneChange':
            this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y }; this.entities.clear();
            break;
          case 'self': this.self = { x: m.x, y: m.y }; if (m.coins !== undefined) this.coins = m.coins; break;
          case 'inventory': this.inv = m.slots || []; break;
          case 'rental': this.rental = m; break;
          case 'buildMenu': this.buildMenu = m; break;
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
  /**
   * TEST BINASININ tabelasi.
   *
   * Sehirde uc kiralik bina var ve gorus alani (3x3 chunk) birden fazlasini
   * birden kapsiyor; "ilk buldugunu al" demek yanlis binaya yurumek demek.
   * Hedef tabelanin KONUMUNA en yakin olani aliyoruz.
   */
  signHere() {
    let best = null, bestD = 64;
    for (const e of this.entities.values()) {
      if (e.t !== 'rental') continue;
      const d = Math.hypot(e.x - SIGN.x, e.y - SIGN.y);
      if (d < bestD) { best = e; bestD = d; }
    }
    return best;
  }
  /** Gorus alanindaki yapilar; ownerId verilirse SADECE onunkiler.
   * Ayni ic mekanda onceki kosularin sandiklari da duruyor olabilir. */
  buildsHere(ownerId = null) {
    return [...this.entities.values()].filter((e) => e.t === 'build'
      && (ownerId == null || e.o === ownerId));
  }

  async stepToward(px, py, maxTicks = 110) {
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
   * BFS yolunu ARA NOKTALARIYLA yurur.
   *
   * Adim 2, 4 degil. Sebep: stepToward iki ara nokta arasinda DUZ gider,
   * engelden kacinmaz. Dort tile'lik atlamalarda bu duz cizgi, BFS'in
   * dolandigi bir engelin kosesini kesebiliyor ve oyuncu ona yaslanip
   * kaliyor. Sehre 92 mesale diregi eklendikten sonra tam bu oldu: yol
   * bulunuyordu ama yurunemiyordu. Iki tile'lik adimda duz cizgi, BFS'in
   * actigi koridorun icinde kaliyor.
   */
  async walkTo(px, py) {
    const bas = this.sceneId;
    const yol = bfs(this.sceneId, Math.floor(this.self.x / TS), Math.floor(this.self.y / TS),
      Math.floor(px / TS), Math.floor(py / TS));
    if (!yol) return this.stepToward(px, py);
    for (let i = 2; i < yol.length; i += 2) {
      if (this.sceneId !== bas) return true;
      await this.stepToward(yol[i][0] * TS + TS / 2, yol[i][1] * TS + TS / 2, 40);
    }
    return this.stepToward(px, py);
  }

  /** Tabelaya olan mesafe - hata mesajlarinda ve yaklasma dongusunde. */
  tabelaMesafesi() { return Math.hypot(this.self.x - SIGN.x, this.self.y - SIGN.y); }

  /**
   * Tabelanin id'si.
   *
   * Tabela GORUS ALANINDA degilse signHere() null doner; eskiden cagiran yer
   * dogrudan `.id` okuyordu ve test anlasilmaz bicimde ASILI KALIYORDU.
   * Artik ne oldugu yaziyor: yanina varilamadi, su kadar uzakta kaldi.
   */
  tabelaId() {
    const t = this.signHere();
    if (!t) throw new Error(`tabelaya varilamadi - ${Math.round(this.tabelaMesafesi())} px uzakta kaldi`);
    return t.id;
  }

  /** Tabelaya yaklas ve panelini ac. */
  async tabelayaGit() {
    /* Uzak mesafede tek yuruyus yetmeyebilir (adim sayaci doluyor) - yaklasana
     * kadar tekrar dene. Sunucu 42 px'ten uzaktan etkilesime izin vermiyor.
     * BUTUN PAKET birden kosarken sunucu ve istemci daha yuklu oluyor; adimlar
     * arasindaki gecikme buyuyor ve dort deneme yetmeyebiliyor. Sinir bu
     * yuzden genis - vardiysa zaten ilk turda cikiyor. */
    let onceki = Infinity;
    for (let i = 0; i < 8; i++) {
      await this.walkTo(SIGN.x, SIGN.y + 22);
      const mesafe = this.tabelaMesafesi();
      if (mesafe < 34) break;
      // Yaklasmiyorsak tekrar denemek zaman kaybi - bir yere takilmisizdir
      if (mesafe > onceki - 4) break;
      onceki = mesafe;
      await sleep(150);              // birikmis snapshot'lar insin
    }
    await sleep(300);
    const taze = this.signHere();
    if (!taze) return null;
    this.errors.length = 0;
    this.send('interact', { targetId: taze.id });
    await sleep(500);
    return this.rental;
  }

  /** Kapidan gir. */
  async iceriGir() {
    await this.walkTo(DOOR.x, DOOR.y + 40);
    await this.walkTo(DOOR.x, DOOR.y + 12);
    this.send('usePortal', { id: DOOR.id });
    await sleep(1000);
    return this.sceneId;
  }

  /** Paspasa basarak disari cik. */
  async disariCik() {
    // Zaten disaridaysak yurume: ic mekan koordinatlarina dogru yurumek
    // sehir haritasinda oyuncuyu alakasiz bir yere goturur.
    if (this.sceneId !== HEDEF.indoor) return this.sceneId;
    await this.walkTo(EXIT.x + EXIT.w / 2, EXIT.y + EXIT.h / 2);
    await sleep(900);
    return this.sceneId;
  }
}

/* --- harita noktalari: HER kiralik bina icin -------------------------- */
const cityMap = readMap('assets/maps/meadowbrook.tmj');
const cityZones = cityMap.layers.find((l) => l.name === 'zones').objects;

const BINALAR = cityMap.layers.find((l) => l.name === 'buildings').objects.map((o) => {
  const pr = props(o);
  const icMap = readMap(`assets/maps/${pr.indoor}.tmj`);
  const kapi = cityZones.find((z) => props(z).to === pr.indoor);
  const cikis = icMap.layers.find((l) => l.name === 'zones').objects.find((z) => z.name === 'exit_door');
  const parsel = icMap.layers.find((l) => l.name === 'plots').objects[0];
  return {
    key: o.name, indoor: pr.indoor, tier: pr.tier,
    sign: { x: o.x, y: o.y },
    door: { id: kapi.id, x: kapi.x, y: kapi.y },
    exit: { x: cikis.x, y: cikis.y, w: cikis.width || 16, h: cikis.height || 16 },
    plot: {
      key: parsel.name,
      tx: Math.round(parsel.x / TS), ty: Math.round(parsel.y / TS),
      w: Math.round(parsel.width / TS), h: Math.round(parsel.height / TS),
    },
  };
});

/** Secilen binayi test boyunca kullanilan noktalara yaz. */
function binayiSec(b) {
  HEDEF = b; KIRA = CFG.tiers[b.tier].rent;
  SIGN = b.sign; DOOR = b.door; EXIT = b.exit; PLOT = b.plot;
}

/* --- yol bulma ---------------------------------------------------------- */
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

/* --- veritabani kisayolu ------------------------------------------------ */
function hazirla(characterId, coins) {
  const db = new DatabaseSync(DB_PATH);
  try {
    db.prepare("UPDATE characters SET coins = ?, scene_id = 'meadowbrook', x = 1024, y = 1056 WHERE id = ?")
      .run(coins, characterId);
    db.prepare(`INSERT INTO skill_lines (character_id, skill_id, xp, level) VALUES (?, 'construction', 400, 4)
                ON CONFLICT(character_id, skill_id) DO UPDATE SET xp=400, level=4`).run(characterId);
    db.prepare('DELETE FROM inventory WHERE character_id = ?').run(characterId);
    const st = db.prepare('INSERT INTO inventory (character_id, slot, item_id, qty, durability, meta) VALUES (?, ?, ?, ?, NULL, NULL)');
    [{ item: 'plank', qty: 20 }, { item: 'stick', qty: 20 }].forEach((e, i) => st.run(characterId, i, e.item, e.qty));
    // Kiraciligi sifirla - test tekrar tekrar kosuluyor
    // Veritabanindaki eski kiracilik izleri (sunucu bellegi ayri konu -
    // onun icin asagida BOS bina seciyoruz)
    db.prepare('UPDATE buildings SET owner_id = NULL, rented_at = NULL, paid_until = NULL WHERE owner_id IS NOT NULL').run();
  } finally { db.close(); }
}

/* ==========================================================================
 * TEST
 * ========================================================================== */
setTimeout(() => { console.log('KALDI  zaman asimi'); process.exit(1); }, 300000);

const A = new Client(NAME_A);
const B = new Client(NAME_B);

console.log('=== BLOK E4 - KIRALIK BINALAR (canli, iki oyuncu) ===\n');

await A.connect(); await sleep(800); await A.disconnect(); await sleep(500);
await B.connect(); await sleep(800); await B.disconnect(); await sleep(500);
hazirla(A.characterId, BOL_AKCE);
hazirla(B.characterId, BOL_AKCE);
await A.connect(); await sleep(1400);

/* --- 0) BOS bir kiralik bina sec ---------------------------------------
 * Gorus alanindaki tabelalara bakip bostakini aliyoruz; onceki kosularin
 * kiraciligi sunucu bellegonde duruyor olabilir. */
const gorunen = [...A.entities.values()].filter((e) => e.t === 'rental');
let secilen = null;
for (const e of gorunen) {
  if (e.s !== 'free') continue;
  const b = BINALAR.find((x) => Math.hypot(x.sign.x - e.x, x.sign.y - e.y) < 8);
  if (b) { secilen = b; break; }
}
ok('0. Sehirde bos kiralik bina var', !!secilen,
  gorunen.map((e) => `${e.s}`).join(', ') || 'tabela gorunmuyor');
if (!secilen) { console.log(`
${pass}/${pass + fail} gecti`); process.exit(1); }
binayiSec(secilen);
console.log(`       (secilen bina: ${HEDEF.key} · ${HEDEF.tier} · ${KIRA} akce)
`);

/* --- 1) Tabela --------------------------------------------------------- */
await A.tabelayaGit();
ok('1. Kiralik tabelasi dunyada duruyor', !!A.signHere(), A.signHere() ? `id=${A.tabelaId()}` : 'yok');
ok('2. Bos bina KIRALIK gorunuyor', A.rental?.mode === 'free', `mod=${A.rental?.mode}`);
ok('3. Kira kademesi ve bedeli SUNUCUDAN geliyor',
  A.rental?.tier === HEDEF.tier && A.rental?.rent === KIRA,
  `${A.rental?.tierName} · ${A.rental?.rent} akce (veri: ${CFG.tiers[HEDEF.tier].rent})`);
ok('4. Kira suresi bildiriliyor', A.rental?.periodMin === CFG.periodMin, `${A.rental?.periodMin} dk`);

/* --- 2) Kiralama -------------------------------------------------------- */
const akceOnce = A.coins;
A.errors.length = 0;
A.send('rentBuilding', { signId: A.tabelaId() });
await sleep(800);
ok('5. BINA KIRALANDI', A.rental?.mode === 'own', A.errors.join(', ') || `mod=${A.rental?.mode}`);
ok('6. PARA CIKISI: kira cuzdandan dusuldu', A.coins === akceOnce - KIRA, `${akceOnce} -> ${A.coins}`);
ok('7. Kira sayaci isliyor', (A.rental?.paidIn ?? 0) > 0,
  `~${Math.round((A.rental?.paidIn ?? 0) / 60000)} dk`);

/* --- 3) IC MEKAN SANDBOX (BLOK E'nin ikinci cumlesi) -------------------- */
await A.iceriGir();
ok('8. Binaya girildi', A.sceneId === HEDEF.indoor, `sahne=${A.sceneId}`);

A.send('buildOpen', {});
await sleep(500);
ok('9. IC MEKAN SANDBOX - kiraci icerde insa edebiliyor',
  A.buildMenu?.onPlot === true && A.buildMenu?.plotKey === PLOT.key,
  `parsel=${A.buildMenu?.plotKey}`);

/* Bos bir tile bul: onceki kosularin sandiklari duruyor olabilir. */
let SANDIK = null;
for (let i = 0; i < 5 && !SANDIK; i++) {
  const tx = PLOT.tx + 2 + i * 2, ty = PLOT.ty + 2;
  await A.walkTo((tx + 0.5) * TS, (ty + 1) * TS + 24);
  A.errors.length = 0;
  A.send('plotBuild', { objectId: 'chest_wood', tx, ty });
  await sleep(800);
  SANDIK = A.buildsHere(A.characterId)[0] || null;
}
ok('10. Kiraci icine sandik kurdu', !!SANDIK, A.errors.join(', ') || `id=${SANDIK?.id}`);
if (!SANDIK) { console.log(`
${pass}/${pass + fail} gecti`); process.exit(1); }

/* --- 4) Yabanci -------------------------------------------------------- */
await B.connect(); await sleep(1000);
await B.tabelayaGit();
ok('11. Yabanci binanin kirali oldugunu goruyor',
  B.rental?.mode === 'taken' && B.rental?.owner === NAME_A, `mod=${B.rental?.mode}, kiraci=${B.rental?.owner}`);

B.errors.length = 0;
B.send('rentBuilding', { signId: B.tabelaId() });
await sleep(500);
ok('12. ANTI-CHEAT: kirali bina baskasina kiralanamiyor',
  B.errors.includes('building_taken'), B.errors.join(', ') || 'kiralandi');

await B.iceriGir();
ok('13. Kapi HERKESE acik (kiralik bina bir dukkandir)',
  B.sceneId === HEDEF.indoor, `sahne=${B.sceneId}`);

B.send('buildOpen', {});
await sleep(500);
ok('14. Yabanci icerde kendi arazisinde degil', B.buildMenu?.onPlot === false);

await B.walkTo(SANDIK.x - 40, SANDIK.y);
B.errors.length = 0;
B.send('plotBuild', { objectId: 'chest_wood', tx: PLOT.tx + 6, ty: PLOT.ty + 2 });
await sleep(500);
ok('15. Yabanci kiraliknin icine YAPI KURAMIYOR',
  B.errors.includes('not_owner'), B.errors.join(', ') || 'kurdu');

B.errors.length = 0;
B.send('plotRemove', { targetId: SANDIK.id });
await sleep(500);
ok('16. Yabanci kiracinin esyasini SOKEMIYOR',
  B.errors.includes('not_owner'), B.errors.join(', ') || 'soktu');

/* --- 5) Kirayi yenile --------------------------------------------------- */
await A.disariCik();
await A.tabelayaGit();
const akceYenileOnce = A.coins;
const sureOnce = A.rental?.paidIn ?? 0;
A.errors.length = 0;
A.send('payRent', { signId: A.tabelaId() });
await sleep(700);
ok('17. Kira yenilendi - sure uzadi', (A.rental?.paidIn ?? 0) > sureOnce,
  `${Math.round(sureOnce / 60000)} -> ${Math.round((A.rental?.paidIn ?? 0) / 60000)} dk`);
ok('18. PARA CIKISI: yenileme de ucretli',
  A.coins === akceYenileOnce - KIRA, `${akceYenileOnce} -> ${A.coins}`);

/* --- 6) "Kira odenmezse bina yeniden kiraya cikar" ----------------------
 * Ayni kod yolu: birakma da sure asimi da releaseBuilding + ic parselin
 * sahibini sifirlama yapiyor. */
A.errors.length = 0;
A.send('leaveBuilding', { signId: A.tabelaId() });
await sleep(800);
ok('19. Bina birakildi - YENIDEN KIRALIK', A.rental?.mode === 'free',
  A.errors.join(', ') || `mod=${A.rental?.mode}`);

await A.iceriGir();
A.send('buildOpen', {});
await sleep(500);
ok('20. Eski kiraci artik icerde insa EDEMIYOR', A.buildMenu?.onPlot === false);
ok('21. Biraktigi sandik ICERIDE KALDI (postaya gitmedi)',
  A.entities.has(SANDIK.id), A.entities.has(SANDIK.id) ? 'sandik yerinde' : 'kayboldu');
await A.disariCik();

/* --- 7) Yeni kiraci iceriyi devralir ------------------------------------ */
await B.disariCik();
await B.tabelayaGit();
const bAkceOnce = B.coins;
B.errors.length = 0;
B.send('rentBuilding', { signId: B.tabelaId() });
await sleep(800);
ok('22. Bosalan binayi baskasi kiralayabiliyor', B.rental?.mode === 'own',
  B.errors.join(', ') || `mod=${B.rental?.mode}`);
ok('23. Yeni kiraci da kirayi odedi', B.coins === bAkceOnce - KIRA, `${bAkceOnce} -> ${B.coins}`);

await B.iceriGir();
B.send('buildOpen', {});
await sleep(500);
ok('24. Yeni kiraci icerde insa edebiliyor', B.buildMenu?.onPlot === true, `parsel=${B.buildMenu?.plotKey}`);

await B.walkTo(SANDIK.x, SANDIK.y + 20);
const bTahtaOnce = B.countOf('plank');
B.errors.length = 0;
B.send('plotRemove', { targetId: SANDIK.id });
await sleep(700);
ok('25. Icerideki esya YENI KIRACIYA gecti (sokebiliyor)',
  B.countOf('plank') > bTahtaOnce, B.errors.join(', ') || `${bTahtaOnce} -> ${B.countOf('plank')} tahta`);

/* --- 8) Bina siniri ----------------------------------------------------- */
await B.disariCik();
ok('26. Oyuncu basina bina siniri veride', CFG.maxPerCharacter >= 1, `${CFG.maxPerCharacter}`);

/* --- Temizlik: binayi geri birak ---------------------------------------- */
await B.tabelayaGit();
B.send('leaveBuilding', { signId: B.tabelaId() });
await sleep(600);
ok('27. Test kendi binasini geri birakti', B.rental?.mode === 'free', `mod=${B.rental?.mode}`);

console.log(`\n${pass}/${pass + fail} gecti`);
A.ws.close(); B.ws.close();
process.exit(fail ? 1 : 0);
