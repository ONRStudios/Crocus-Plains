/**
 * BLOK E1 - ARAZI BOLGESI, CANLI SUNUCUDA.
 *
 * Gercek bir istemci gibi baglanip yolu yuruyor:
 *   Meadowbrook -> karavanla Cayir Arazileri -> geri -> Kale -> tapu masasi
 *
 * Neye bakiyor:
 *   - Arazi sinirlari sahneye girerken istemciye GELIYOR mu?
 *   - Bolge sehre gercekten BAGLI mi (ulasim + yuruyus gecidi)?
 *   - ANTI-CHEAT: uzaktan tapu, olmayan parsel, sahne yamasi, sartsiz alim
 *   - SATIN ALMA: sarti tutan oyuncu arazisini alabiliyor ve arazi KALICI mi?
 *
 * IKINCI ASAMA ICIN NOT: yeni bir test karakteri "5. seviye ugras + 30 dakika
 * oynama" sartini gercek yoldan dolduramaz - oyunu yarim saat oynamasi
 * gerekirdi. O yuzden ikinci asamada karakter cikis yapar, testi veritabanina
 * dogrudan yazarak "kidemli" hale getirir ve geri baglanir. Sartin KENDISI
 * degil, sart TUTUNCA NE OLDUGU sinaniyor.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { levelFromXp } from '../shared/formulas.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { kapaliSahne, kapaliDogrula } from './_kapali.mjs';

/* Kapali sahne bekcisi: sunucuya baglanmadan once karar verir (bkz _kapali.mjs). */
if (kapaliSahne('homestead')) kapaliDogrula('arazi bolgesi', { sahneler: ['homestead'], ozellikler: ['station_coach'] });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = process.env.NAME || 'AraziTest';
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));
const props = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));

const PLOTS_CFG = readData('plots.json');
const SKILLS = readData('skills.json').lines;
const CONFIG = JSON.parse(fs.readFileSync(`${ROOT}/config/server.config.json`, 'utf8'));

let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ==========================================================================
 * ISTEMCI - bir kere degil, iki kere baglanacagiz
 * ========================================================================== */
let ws = null;
let self = null, sceneId = null, seq = 0, coins = null, characterId = null;
let plotsMsg = null, office = null, travelMenu = null, dialogNode = null;
const entities = new Map();
const errors = [];

const send = (t, p = {}) => ws.send(JSON.stringify({ ...p, t }));

/** Sahne bilgisinden arazi listesini cikar (istemcinin loadScene'i gibi). */
const sahneninParselleri = (scene) => ({
  sceneId: scene.id, size: scene.plotSize, plots: scene.plots || [],
});

function connect() {
  return new Promise((resolve, reject) => {
    entities.clear();
    plotsMsg = null; office = null; travelMenu = null; dialogNode = null;
    errors.length = 0;
    ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 1, name: NAME, appearance: {} }));
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data.toString());
      switch (m.t) {
        case 'welcome':
          sceneId = m.scene.id; self = { x: m.you.x, y: m.you.y };
          characterId = m.you.characterId;
          plotsMsg = sahneninParselleri(m.scene);
          resolve(m);
          break;
        case 'sceneChange':
          sceneId = m.scene.id; self = { x: m.you.x, y: m.you.y }; entities.clear();
          plotsMsg = sahneninParselleri(m.scene);
          break;
        case 'self': self = { x: m.x, y: m.y }; if (m.coins !== undefined) coins = m.coins; break;
        /* Parsellerin TAM listesi sahne bilgisinin icinde gelir (istemci de
         * oyle okur - bkz. client/js/main.js loadScene). Bu mesaj yalnizca
         * "bir parselin sahibi degisti" yamasini tasir. */
        case 'plots':
          for (const y of m.patch || []) {
            const i = (plotsMsg?.plots || []).findIndex((q) => q.k === y.k);
            if (i >= 0) plotsMsg.plots[i] = y;
          }
          break;
        case 'landOffice': office = m; break;
        case 'travel': travelMenu = m; break;
        case 'dialog': dialogNode = m.node; break;
        case 'error': errors.push(m.code); break;
        case 'snapshot':
          for (const a of m.add || []) entities.set(a.id, a);
          for (const u of m.upd || []) Object.assign(entities.get(u.id) || {}, u);
          for (const d of m.del || []) entities.delete(d);
          break;
      }
    };
    ws.onerror = () => reject(new Error('Sunucuya baglanilamadi'));
  });
}
const disconnect = () => new Promise((r) => { ws.onclose = () => r(); ws.close(); });

/* ==========================================================================
 * YOL BULMA  (economy/biome testleriyle ayni yaklasim)
 * ========================================================================== */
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
  const yol = bfs(sceneId, Math.floor(self.x / TS), Math.floor(self.y / TS), Math.floor(px / TS), Math.floor(py / TS));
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
const nearestOf = (fn) => [...entities.values()].filter(fn)
  .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y))[0];

/** Tapu memuruyla konusup masayi acar. */
async function masayiAc() {
  const memur = nearestOf((e) => e.t === 'npc' && /Tapu/i.test(e.n || ''));
  if (!memur) return null;
  await walkTo(memur.x, memur.y + 20);
  send('interact', { targetId: memur.id });
  await sleep(500);
  const idx = (dialogNode?.options || []).findIndex((o) => /arazi/i.test(o.text));
  send('dialog', { npcId: memur.id, option: idx });
  await sleep(700);
  return memur;
}

/* ==========================================================================
 * TEST
 * ========================================================================== */
setTimeout(() => { console.log('KALDI  zaman asimi'); process.exit(1); }, 180000);

await connect();
await sleep(1200);

console.log('=== BLOK E1 - ARAZI BOLGESI (canli) ===\n');

/* --- 1) Sehirde arazi yok, ama paket geliyor --------------------------- */
ok('1. Arazi listesi SAHNE BILGISIYLE geliyor (ilk giriste kaybolmuyor)',
  plotsMsg !== null && plotsMsg.sceneId === 'meadowbrook',
  `sahne=${plotsMsg?.sceneId}, ${plotsMsg?.plots?.length ?? '-'} parsel`);
ok('2. Sehrin kendisinde parsel yok (araziler Wild tarafinda)',
  (plotsMsg?.plots?.length ?? 0) === 0);

/* --- 2) Karavanla arazi bolgesine -------------------------------------- */
const durak = nearestOf((e) => e.k === 'station_coach');
if (durak) {
  await walkTo(durak.x, durak.y + 24);
  send('interact', { targetId: durak.id });
  await sleep(600);
}
const hat = travelMenu?.lines?.find((l) => l.id === 'road');
const varis = hat?.stops?.find((s) => s.sceneId === 'homestead');
ok('3. Arazi bolgesi karavan hattinda gorunuyor',
  !!varis, varis ? `${varis.name} - ${varis.price} akce` : (travelMenu ? 'menude yok' : 'menu acilmadi'));

if (varis) {
  send('travel', { stationId: travelMenu.stationId, stopId: varis.stopId });
  await sleep(1500);
}
ok('4. Arazi bolgesine varildi', sceneId === 'homestead', `sahne=${sceneId}`);

/* --- 3) Parseller istemciye geldi mi? ---------------------------------- */
await sleep(400);
const parseller = plotsMsg?.plots || [];
ok('5. Bolgenin parselleri istemciye geldi',
  plotsMsg?.sceneId === 'homestead' && parseller.length >= 200, `${parseller.length} parsel`);
ok('6. Parsel olcusu paketle birlikte geliyor',
  !!plotsMsg?.size?.w && !!plotsMsg?.size?.h, `${plotsMsg?.size?.w}x${plotsMsg?.size?.h} tile`);
ok('7. Hepsi ayni olcude (esitlik sunucuda dogrulandi)',
  parseller.every((p) => p.w === parseller[0].w && p.h === parseller[0].h));

/* --- 4) ANTI-CHEAT: uzaktan tapu --------------------------------------- */
errors.length = 0;
send('plotClaim', { sceneId: 'homestead', plotKey: parseller[0]?.k });
await sleep(400);
ok('8. ANTI-CHEAT: tapu memuru yanimizda degilken arazi alinamiyor',
  errors.includes('too_far'), errors.join(', ') || 'hata gelmedi');

/* --- 5) Yuruyus gecidi de calisiyor mu? -------------------------------- */
const donusKapi = readMap('assets/maps/homestead.tmj').layers.find((l) => l.name === 'zones')
  .objects.find((o) => o.name === 'gate_meadowbrook');
await walkTo(donusKapi.x + donusKapi.width + 40, donusKapi.y + donusKapi.height / 2);
await walkTo(donusKapi.x + donusKapi.width / 2, donusKapi.y + donusKapi.height / 2);
await sleep(1000);
ok('9. Kenardaki gecitten yuruyerek sehre donuldu', sceneId === 'meadowbrook', `sahne=${sceneId}`);

/* --- 6) Kale'deki tapu masasi ------------------------------------------ */
const kaleKapi = readMap('assets/maps/meadowbrook.tmj').layers.find((l) => l.name === 'zones')
  .objects.find((o) => props(o).building === 'town_hall');
await walkTo(kaleKapi.x, kaleKapi.y + 48);
await walkTo(kaleKapi.x, kaleKapi.y + 10);
send('usePortal', { id: kaleKapi.id });
await sleep(1000);
ok('10. Kale\'ye girildi', sceneId === 'indoor_town_hall', `sahne=${sceneId}`);

await sleep(500);
const memur = await masayiAc();
ok('11. Tapu memuru Kale\'nin icinde', !!memur, memur?.n || 'bulunamadi');
ok('12. Tapu masasi acildi', !!office, office ? `${office.regions?.length} bolge` : 'acilmadi');
ok('13. Bedel SUNUCUDAN geliyor ve data/plots.json ile ayni',
  office?.price === PLOTS_CFG.price, `${office?.price} akce`);
ok('14. Sartlar sunucudan geliyor',
  office?.requires?.anySkillLevel === PLOTS_CFG.requires.anySkillLevel
  && office?.requires?.playtimeMin === PLOTS_CFG.requires.playtimeMin,
  `sv.${office?.requires?.anySkillLevel} + ${office?.requires?.playtimeMin} dk`);

const bolge = office?.regions?.find((r) => r.sceneId === 'homestead');
ok('15. Bos araziler bolgesiyle listeleniyor',
  !!bolge && bolge.free > 0 && bolge.free <= bolge.total && bolge.plots.length > 0,
  bolge ? `${bolge.free}/${bolge.total} bos, ${bolge.plots.length} listelendi` : 'bolge yok');
ok('16. Liste kisaltilmis - 200 satir tek seferde gonderilmiyor',
  !!bolge && bolge.plots.length <= (PLOTS_CFG.office?.listLimit ?? 24));
ok('17. Yeni karakter sartlari tutmuyor (masa da boyle diyor)',
  office?.ok === false && office.missing.includes('level') && office.missing.includes('playtime'),
  office?.missing?.join(', '));
ok('18. Karakterin henuz arazisi yok', office?.mine === null);

/* --- 7) ANTI-CHEAT: masanin basinda ama sartsiz ------------------------ */
errors.length = 0;
send('plotClaim', { sceneId: 'homestead', plotKey: bolge?.plots?.[0]?.key });
await sleep(500);
ok('19. ANTI-CHEAT: sartsiz oyuncu masanin basinda da alamiyor',
  errors.includes('not_eligible'), errors.join(', ') || 'hata gelmedi');

errors.length = 0;
send('plotClaim', { sceneId: 'homestead', plotKey: 'homestead_ZZ99' });
await sleep(400);
ok('20. ANTI-CHEAT: olmayan parsel reddediliyor',
  errors.includes('not_found'), errors.join(', ') || 'hata gelmedi');

errors.length = 0;
send('plotClaim', { sceneId: 'meadowbrook', plotKey: bolge?.plots?.[0]?.key });
await sleep(400);
ok('21. ANTI-CHEAT: parsel adi baska sahneye yamanamiyor',
  errors.includes('not_found'), errors.join(', ') || 'hata gelmedi');

const akceRedSonrasi = coins;
ok('22. Basarisiz denemeler cuzdana dokunmadi',
  akceRedSonrasi === CONFIG.world.startingCoins - 15,
  `${CONFIG.world.startingCoins} -> ${akceRedSonrasi} (sadece yolculuk ucreti)`);

/* ==========================================================================
 * IKINCI ASAMA - SARTI TUTAN OYUNCU
 *
 * Karakteri "kidemli" yapmak icin cikis yapip veritabanina yaziyoruz. Cikis
 * SART: sunucu oyuncuyu bellekte tutuyor, acikken yazarsak uzerine yazar.
 * Karakter Kale'de kaydedildigi icin geri baglaninca dogrudan memurun
 * yaninda dogar - yolu bir daha yurumeye gerek yok.
 * ========================================================================== */
await disconnect();
await sleep(800);

const REQ = PLOTS_CFG.requires;
const kidemliSkill = SKILLS[0].id;
let xp = 0;
while (levelFromXp(xp).level < REQ.anySkillLevel) xp += 25;

const db = new DatabaseSync(path.join(ROOT, process.env.DB_FILE || CONFIG.db.file));
db.prepare('UPDATE characters SET coins = ?, playtime_ms = ? WHERE id = ?')
  .run(PLOTS_CFG.price + 40, (REQ.playtimeMin + 5) * 60000, characterId);
db.prepare(`INSERT INTO skill_lines (character_id, skill_id, xp, level) VALUES (?, ?, ?, ?)
            ON CONFLICT(character_id, skill_id) DO UPDATE SET xp=excluded.xp, level=excluded.level`)
  .run(characterId, kidemliSkill, xp, levelFromXp(xp).level);
db.close();

await connect();
await sleep(1200);
ok('23. Geri baglanildi, karakter Kale\'de kaldigi yerden devam etti',
  sceneId === 'indoor_town_hall', `sahne=${sceneId}`);

await masayiAc();
ok('24. Sart tutunca masa yesil yaniyor',
  office?.ok === true, office ? `eksik: ${office.missing.join(', ') || 'yok'}` : 'masa acilmadi');

const hedef = office?.regions?.find((r) => r.sceneId === 'homestead')?.plots?.[0];
const akceOnce = coins;
errors.length = 0;
send('plotClaim', { sceneId: 'homestead', plotKey: hedef?.key });
await sleep(900);

ok('25. ARAZI ALINDI', office?.mine?.key === hedef?.key,
  office?.mine ? `${office.mine.sceneName} - ${office.mine.key}` : (errors.join(', ') || 'alinamadi'));
ok('26. PARA CIKISI: bedel cuzdandan dusuldu',
  coins === akceOnce - PLOTS_CFG.price, `${akceOnce} -> ${coins} (bedel ${PLOTS_CFG.price})`);
ok('27. Arazi bos listesinden dustu',
  !office?.regions?.find((r) => r.sceneId === 'homestead')?.plots?.some((p) => p.key === hedef?.key));

errors.length = 0;
const ikinci = office?.regions?.find((r) => r.sceneId === 'homestead')?.plots?.[0];
send('plotClaim', { sceneId: 'homestead', plotKey: ikinci?.key });
await sleep(500);
ok('28. HER OYUNCUYA EN FAZLA 1 ARAZI - ikincisi reddediliyor',
  errors.includes('plot_limit'), errors.join(', ') || 'hata gelmedi');

/* --- Kalicilik: cikip girince arazi hala benim mi? --------------------- */
await disconnect();
await sleep(800);
await connect();
await sleep(1000);
await masayiAc();
ok('29. Arazi KALICI - cikip girince hala kayitli',
  office?.mine?.key === hedef?.key, office?.mine?.key || 'kayboldu');

/* --- Sinirlar bolgede gorunuyor mu? ------------------------------------ */
const kaleCikis = readMap('assets/maps/indoor_town_hall.tmj').layers.find((l) => l.name === 'zones')
  .objects.find((o) => o.name === 'exit_door');
await walkTo(kaleCikis.x + kaleCikis.width / 2, kaleCikis.y + kaleCikis.height / 2);
await sleep(900);

const durak2 = nearestOf((e) => e.k === 'station_coach');
if (durak2) {
  await walkTo(durak2.x, durak2.y + 24);
  send('interact', { targetId: durak2.id });
  await sleep(600);
  const v2 = travelMenu?.lines?.find((l) => l.id === 'road')?.stops?.find((s) => s.sceneId === 'homestead');
  if (v2) { send('travel', { stationId: travelMenu.stationId, stopId: v2.stopId }); await sleep(1500); }
}
await sleep(500);
const benimParsel = (plotsMsg?.plots || []).find((p) => p.k === hedef?.key);
ok('30. Bolgede parselin uzerinde SAHIP ADI gorunuyor',
  sceneId === 'homestead' && benimParsel?.o === NAME,
  benimParsel ? `${benimParsel.k} -> ${benimParsel.o}` : `sahne=${sceneId}`);
/* Aldigim parsel BENIM, digerlerine dokunulmadi. Mutlak sayiya bakmiyoruz:
   * ayni bolgede daha once kosmus testlerin parselleri de duruyor. */
const benimSayim = (plotsMsg?.plots || []).filter((p) => p.oid === characterId).length;
ok('31. Sadece aldigim parsel bana yazildi, digerlerine dokunulmadi',
  benimSayim === 1 && (plotsMsg?.plots || []).some((p) => !p.oid),
  `benim: ${benimSayim}, toplam sahipli: ${(plotsMsg?.plots || []).filter((p) => p.oid).length}`);

console.log(`\n${pass}/${pass + fail} gecti`);
ws.close();
process.exit(fail ? 1 : 0);
