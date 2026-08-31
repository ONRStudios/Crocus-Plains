/**
 * BLOK B2 - ic mekan sahneleri otomatik testi.
 *
 * Gercek bir WebSocket istemcisi gibi baglanir ve BES BINAYA DA girip cikar.
 * Her bina icin dogrular:
 *   - kapiya yaklasip E'ye basinca dogru sahneye gecilir
 *   - varis noktasi dogrudur (paspasin ustunde degil, bir ustunde)
 *   - icerideki NPC/istasyonlar snapshot'ta gercekten gorunur
 *   - paspasa basinca disari cikilir ve KAPININ ONUNE dusulur
 *   - gecis sonrasi hareket calisir
 */
import fs from 'node:fs';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';

import { fileURLToPath } from 'node:url';
import path from 'node:path';
/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = process.env.NAME || 'IcMekanTest';
const TICK_MS = 50;
const TS = 16;

/* --- Haritalardan beklenen degerleri oku ------------------------------- */
const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));
const zonesOf = (m) => m.layers.find((l) => l.name === 'zones').objects;
const spawnsOf = (m) => m.layers.find((l) => l.name === 'spawns').objects;

const base = readMap('assets/maps/meadowbrook.tmj');
const scenes = JSON.parse(fs.readFileSync(`${ROOT}/data/scenes.json`, 'utf8')).scenes;

const BINALAR = zonesOf(base)
  .filter((o) => props(o).kind === 'door' && props(o).to)
  .map((door) => {
    const p = props(door);
    const ic = readMap(`assets/maps/${p.to}.tmj`);
    const entryDisari = zonesOf(base).find((o) => o.name === `from_${p.to}`);
    const entryIceri = zonesOf(ic).find((o) => o.name === p.toEntry);
    return {
      ad: p.label, sahne: p.to, doorId: door.id,
      kapi: { x: door.x, y: door.y },
      varisIceri: { x: entryIceri.x, y: entryIceri.y },
      varisDisari: { x: entryDisari.x, y: entryDisari.y },
      cikis: zonesOf(ic).find((o) => o.name === 'exit_door'),
      // Bir odadaki icerik IKI kaynaktan gelir: haritanin spawns katmani ve
      // server/game/spawns.js -> EXTRA_SPAWNS. Ikisini de saymazsak kodla
      // eklenen her NPC (ornegin BLOK E1'in tapu memuru) "fazla" gorunur.
      beklenenEntity: [
        ...spawnsOf(ic).map((s) => props(s).kind),
        ...(EXTRA_SPAWNS[p.to] || []).map((e) => e.kind),
      ].sort(),
      indoorLight: scenes.find((s) => s.id === p.to)?.indoorLight,
    };
  });

/* --- Baglanti ---------------------------------------------------------- */
const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
const send = (t, p = {}) => ws.send(JSON.stringify({ ...p, t }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let self = null, sceneId = null, sceneLight = null, seq = 0;
const entities = new Map();
let pass = 0, fail = 0;
const ok = (label, cond, detail = '') => {
  if (cond) { pass++; console.log(`GECTI  ${label}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`KALDI  ${label}  ${detail}`); }
};

ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data.toString());
  if (m.t === 'self') { self = { x: m.x, y: m.y }; return; }
  if (m.t === 'welcome') {
    sceneId = m.scene.id; sceneLight = m.scene.light; self = { x: m.you.x, y: m.you.y }; return;
  }
  if (m.t === 'sceneChange') {
    sceneId = m.scene.id; sceneLight = m.scene.light; self = { x: m.you.x, y: m.you.y };
    entities.clear();
    return;
  }
  if (m.t === 'snapshot') {
    for (const a of m.add || []) entities.set(a.id, a);
    for (const d of m.del || []) entities.delete(d);
    return;
  }
};

/* --- Gercek yol bulma --------------------------------------------------
 * Duz cizgi yurumek yetmiyor: sehirde binalar var, oyuncu duvarin arkasinda
 * takilip kaliyor ve "kapiya yakinim" olcumu YANLIS TARAFTAN gecebiliyor.
 * Carpisma katmani elimizde oldugu icin gercek bir BFS yolu cikariyoruz.
 */
/** data/*.json'daki carpisma kutulari - agac, kaya, tezgah... */
const DEFS = {};
for (const [dosya, alan] of [['resource_nodes', 'nodes'], ['stations', 'stations'], ['mobs', 'mobs']]) {
  for (const d of JSON.parse(fs.readFileSync(`${ROOT}/data/${dosya}.json`, 'utf8'))[alan]) DEFS[d.id] = d;
}

const gridCache = new Map();
function gridOf(id) {
  if (gridCache.has(id)) return gridCache.get(id);
  const rel = `assets/maps/${id}.tmj`;
  const m = readMap(rel);
  const col = m.layers.find((l) => l.name === 'collision').data;
  const engelli = new Set();

  // TILE carpismasi yetmez: agac govdesi, kaya, tezgah entity engelidir ve
  // collision katmaninda GORUNMEZ. Onlari bilmezsek yol bulucu "burasi bos"
  // der, oyuncu gorunmez bir seye takilir ve test yanlis yerde olcum yapar.
  const isaretle = (x, y, box) => {
    const tx0 = Math.floor((x - box.w / 2) / TS), tx1 = Math.floor((x + box.w / 2) / TS);
    const ty0 = Math.floor((y - box.h) / TS), ty1 = Math.floor(y / TS);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) engelli.add(ty * m.width + tx);
  };
  for (const s of spawnsOf(m)) {
    const box = DEFS[props(s).kind]?.collision;
    if (box) isaretle(s.x, s.y, box);
  }
  // SPAWN'IN IKINCI KAYNAGI: server/game/spawns.js icindeki EXTRA_SPAWNS.
  // Kuyu tam da burada tanimli - haritada YOK. Bunu atlarsak yol bulucu
  // meydanin ortasindaki kuyuyu gormez.
  for (const e of EXTRA_SPAWNS[id] || []) {
    const box = DEFS[e.kind]?.collision;
    if (box) isaretle(e.tx * TS + TS / 2, e.ty * TS + TS, box);
  }

  const g = {
    w: m.width, h: m.height,
    solid: (tx, ty) => tx < 0 || ty < 0 || tx >= m.width || ty >= m.height ||
      (col[ty * m.width + tx] || 0) !== 0 || engelli.has(ty * m.width + tx),
  };
  gridCache.set(id, g);
  return g;
}

function bfsPath(id, fromTx, fromTy, toTx, toTy) {
  const g = gridOf(id);
  if (g.solid(toTx, toTy)) return null;
  const key = (x, y) => y * g.w + x;
  const prev = new Map();
  const q = [[fromTx, fromTy]];
  prev.set(key(fromTx, fromTy), null);
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === toTx && y === toTy) {
      const yol = [];
      let k = key(x, y), cx = x, cy = y;
      while (k !== null) { yol.push([cx, cy]); const p = prev.get(k); if (!p) break; [cx, cy] = p; k = key(cx, cy); }
      return yol.reverse();
    }
    for (const [dx, dy] of D) {
      const nx = x + dx, ny = y + dy;
      if (g.solid(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), [x, y]);
      q.push([nx, ny]);
    }
  }
  return null;
}

/** Tek bir noktaya dogru yurur (kisa mesafe, engelsiz oldugu varsayilir). */
async function stepToward(px, py, maxTicks = 60) {
  const bas = sceneId;
  for (let i = 0; i < maxTicks; i++) {
    if (sceneId !== bas) return true;
    const dx = px - self.x, dy = py - self.y;
    if (Math.hypot(dx, dy) < 5) return true;
    seq++;
    send('input', {
      seq, dt: TICK_MS,
      l: dx < -2 ? 1 : 0, r: dx > 2 ? 1 : 0,
      u: dy < -2 ? 1 : 0, d: dy > 2 ? 1 : 0, run: 0,
    });
    await sleep(TICK_MS);
  }
  return false;
}

/** Carpisma haritasi uzerinden GERCEK yol bulup hedefe yurur. */
async function walkTo(tx, ty) {
  const bas = sceneId;
  const yol = bfsPath(sceneId, Math.floor(self.x / TS), Math.floor(self.y / TS),
    Math.floor(tx / TS), Math.floor(ty / TS));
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

ws.onopen = async () => {
  send('hello', { v: 1, name: NAME, appearance: {} });
  await sleep(900);

  console.log('=== BLOK B2 - IC MEKAN TESTI ===\n');
  ok('0. Meadowbrook\'a giris', sceneId === 'meadowbrook', `sahne=${sceneId}`);
  // Bina sayisi sabit degil: data/scenes.json'daki her ic mekan acik olmali
  const icMekanSayisi = scenes.filter((x) => x.id.startsWith('indoor_')).length;
  ok('0b. Butun ic mekanlarin kapisi acik', BINALAR.length === icMekanSayisi,
    `${BINALAR.length} kapi / ${icMekanSayisi} ic mekan`);

  let n = 0;
  for (const b of BINALAR) {
    n++;
    console.log(`\n--- ${n}. ${b.ad} (${b.sahne}) ---`);

    /* Kapinin onune yuru (kapinin 2 tile guneyi = disari varis noktasi).
     * Binalar haritaya yayildikca aralarindaki mesafe buyudu; tek yuruyus
     * adim butcesini doldurabiliyor, o yuzden yaklasana kadar tekrar dene. */
    for (let deneme = 0; deneme < 4; deneme++) {
      await walkTo(b.varisDisari.x, b.varisDisari.y);
      if (Math.hypot(self.x - b.varisDisari.x, self.y - b.varisDisari.y) < 8) break;
    }
    ok(`${n}.1 kapinin onune varildi`,
      sceneId === 'meadowbrook' && Math.hypot(self.x - b.kapi.x, self.y - b.kapi.y) < 40,
      `kapiya uzaklik ${Math.hypot(self.x - b.kapi.x, self.y - b.kapi.y).toFixed(1)} px`);

    // Kapiya iyice yaklas, sonra gir
    await walkTo(b.kapi.x, b.kapi.y + 10);
    send('usePortal', { id: b.doorId });
    await sleep(700);

    ok(`${n}.2 iceri girildi`, sceneId === b.sahne, `sahne=${sceneId}`);
    ok(`${n}.3 varis noktasi dogru`,
      yakin(self.x, b.varisIceri.x) && yakin(self.y, b.varisIceri.y),
      `beklenen (${b.varisIceri.x}, ${b.varisIceri.y}) gelen (${self.x}, ${self.y})`);

    // Varis noktasi cikis paspasinin ICINDE olmamali
    const c = b.cikis;
    const paspasIcinde = self.x >= c.x && self.x <= c.x + c.width &&
                         self.y >= c.y && self.y <= c.y + c.height;
    ok(`${n}.4 varis noktasi cikis paspasinin icinde DEGIL`, !paspasIcinde);

    // Isik sabit mi?
    ok(`${n}.5 ic mekan isigi gun dongusunden bagimsiz`,
      sceneLight === b.indoorLight, `light=${sceneLight}, beklenen=${b.indoorLight}`);

    // Icerideki NPC / istasyonlar gorunuyor mu?
    //
    // Sahne degisiminden SONRA eski sahnenin geciken bir snapshot'i gelebilir;
    // o entity'ler bu odanin sinirlarinin disinda kalir. Ic mekan haritasi
    // kucuk (ornegin 384x288 px), Meadowbrook ise 2048x2048 - sinir kontrolu
    // ikisini temiz sekilde ayirir.
    await sleep(500);
    const icM = readMap(`assets/maps/${b.sahne}.tmj`);
    const eninde = (e) => e.x >= 0 && e.y >= 0 &&
      e.x <= icM.width * TS && e.y <= icM.height * TS;
    /* Oyuncunun kurdugu yapilar (BLOK E2/E4) ICERIK DEGILDIR: kiralik binanin
     * icine kiracisi sandik koyabilir. Bu kontrol odanin ICERIK yerlesimini
     * dogruluyor - oyuncu esyasini disarida birak. */
    const gorunen = [...entities.values()]
      .filter((e) => e.k && eninde(e) && e.t !== 'build' && e.t !== 'stall' && e.t !== 'rental')
      .map((e) => e.k).sort();
    const eksik = b.beklenenEntity.filter((k) => !gorunen.includes(k));
    const fazla = gorunen.filter((k) => !b.beklenenEntity.includes(k));
    ok(`${n}.6 odada TAM OLARAK beklenen NPC/istasyonlar var`,
      eksik.length === 0 && fazla.length === 0,
      [eksik.length ? `eksik: ${eksik.join(', ')}` : '',
        fazla.length ? `fazla: ${[...entities.values()].filter((e) => fazla.includes(e.k)).map((e) => `${e.k}@(${e.x},${e.y}) id=${e.id}`).join(', ')}` : '']
        .filter(Boolean).join(' | ') || (gorunen.join(', ') || '(bos oda)'));

    // Savrulma kontrolu: bir sure bekle, konum kaymamali
    const oncekiSahne = sceneId, oncekiX = self.x, oncekiY = self.y;
    await sleep(600);
    ok(`${n}.7 variste savrulma yok`,
      sceneId === oncekiSahne && yakin(self.x, oncekiX, 1) && yakin(self.y, oncekiY, 1));

    // Paspasa bas -> disari
    const mx = c.x + c.width / 2, my = c.y + c.height / 2;
    await walkTo(mx, my);
    await sleep(700);

    ok(`${n}.8 disari cikildi (paspasa basarak)`, sceneId === 'meadowbrook', `sahne=${sceneId}`);
    ok(`${n}.9 kapinin ONUNE dusuldu`,
      yakin(self.x, b.varisDisari.x) && yakin(self.y, b.varisDisari.y),
      `beklenen (${b.varisDisari.x}, ${b.varisDisari.y}) gelen (${self.x}, ${self.y})`);

    // Cikinca hemen tekrar iceri girmemeli
    const cikisSahne = sceneId;
    await sleep(600);
    ok(`${n}.10 cikar cikmaz tekrar girmiyor`, sceneId === cikisSahne, `sahne=${sceneId}`);

    // Hareket hala calisiyor mu?
    const hx = self.x, hy = self.y;
    for (let i = 0; i < 8; i++) { seq++; send('input', { seq, dt: TICK_MS, d: 1, u: 0, l: 0, r: 0, run: 0 }); await sleep(TICK_MS); }
    await sleep(200);
    ok(`${n}.11 gecisten sonra hareket calisiyor`,
      Math.hypot(self.x - hx, self.y - hy) > 4,
      `(${hx.toFixed(0)},${hy.toFixed(0)}) -> (${self.x.toFixed(0)},${self.y.toFixed(0)})`);
  }

  console.log(`\n${pass}/${pass + fail} gecti`);
  ws.close();
  process.exit(fail ? 1 : 0);
};

setTimeout(() => { console.log('\nZAMAN ASIMI'); process.exit(1); }, 60000 + BINALAR.length * 45000);
/* Sure siniri BINA SAYISINA gore olceklenir. Test binadan binaya YURUYOR;
 * BLOK E4'un kiralik binalari eklenince 7 bina 10 oldu ve son bina haritanin
 * obur ucunda kaldi. Bu bir TAVAN, bekleme degil - test isi bitince hemen
 * kapanir, suiti yavaslatmaz. */
