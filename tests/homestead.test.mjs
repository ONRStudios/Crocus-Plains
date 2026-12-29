/**
 * BLOK E1 - ARAZI ALMA, CANLI SUNUCUDA.
 *
 * Satilik araziler Meadowbrook'un kendi haritasinda. Gercek bir istemci gibi
 * baglanip yolu yuruyor: kasaba meydani -> Kale -> tapu masasi -> yine disari.
 *
 * Neye bakiyor:
 *   - Arazi sinirlari sahneye girerken istemciye GELIYOR mu?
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
import { yolBul } from './_yol.mjs';
import { acikHarita, zon } from './_harita.mjs';

/** Satilik arazilerin sahnesi. */
const BOLGE = 'meadowbrook';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = process.env.NAME || 'AraziTest';
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));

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
let plotsMsg = null, office = null, dialogNode = null;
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
    plotsMsg = null; office = null; dialogNode = null;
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
const bfs = yolBul;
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

console.log('=== BLOK E1 - ARAZI ALMA (canli) ===\n');

/* --- 1) Parseller istemciye geldi mi? ---------------------------------- */
const HARITADA = acikHarita(BOLGE).map.objectLayers.plots;
const parseller = plotsMsg?.plots || [];
ok('1. Arazi listesi SAHNE BILGISIYLE geliyor (ilk giriste kaybolmuyor)',
  plotsMsg?.sceneId === BOLGE && parseller.length > 0, `sahne=${plotsMsg?.sceneId}, ${parseller.length} parsel`);
ok('2. Haritadaki her parsel listede, yeri ve olcusuyle',
  parseller.length === HARITADA.length
  && HARITADA.every((o) => parseller.some((p) => p.k === o.name && p.x === o.x && p.y === o.y && p.w === o.width && p.h === o.height)),
  `${parseller.length}/${HARITADA.length}`);
ok('3. Parsel olcusu paketle birlikte geliyor',
  plotsMsg?.size?.w * TS === parseller[0]?.w && plotsMsg?.size?.h * TS === parseller[0]?.h,
  `${plotsMsg?.size?.w}x${plotsMsg?.size?.h} tile`);
ok('4. Hepsi ayni olcude (esitlik sunucuda dogrulandi)',
  parseller.every((p) => p.w === parseller[0].w && p.h === parseller[0].h));

/* --- 2) ANTI-CHEAT: uzaktan tapu --------------------------------------- */
errors.length = 0;
send('plotClaim', { sceneId: BOLGE, plotKey: parseller[0]?.k });
await sleep(400);
ok('5. ANTI-CHEAT: tapu memuru yanimizda degilken arazi alinamiyor',
  errors.includes('too_far'), errors.join(', ') || 'hata gelmedi');

/* --- 3) Kale'deki tapu masasi ------------------------------------------ */
const kaleKapi = zon('door_town_hall');
await walkTo(kaleKapi.x, kaleKapi.y + 24);
await walkTo(kaleKapi.x, kaleKapi.y + 10);
send('usePortal', { id: kaleKapi.id });
await sleep(1000);
ok('6. Kale\'ye girildi', sceneId === 'indoor_town_hall', `sahne=${sceneId}`);

await sleep(500);
const memur = await masayiAc();
ok('7. Tapu memuru Kale\'nin icinde', !!memur, memur?.n || 'bulunamadi');
ok('8. Tapu masasi acildi', !!office, office ? `${office.regions?.length} bolge` : 'acilmadi');
ok('9. Bedel SUNUCUDAN geliyor ve data/plots.json ile ayni',
  office?.price === PLOTS_CFG.price, `${office?.price} akce`);
ok('10. Sartlar sunucudan geliyor',
  office?.requires?.anySkillLevel === PLOTS_CFG.requires.anySkillLevel
  && office?.requires?.playtimeMin === PLOTS_CFG.requires.playtimeMin,
  `sv.${office?.requires?.anySkillLevel} + ${office?.requires?.playtimeMin} dk`);

const bolge = office?.regions?.find((r) => r.sceneId === BOLGE);
ok('11. Bos araziler bolgesiyle listeleniyor',
  !!bolge && bolge.free > 0 && bolge.free <= bolge.total && bolge.plots.length > 0,
  bolge ? `${bolge.free}/${bolge.total} bos, ${bolge.plots.length} listelendi` : 'bolge yok');
ok('12. Liste kisaltilmis - butun parseller tek seferde gonderilmiyor',
  !!bolge && bolge.plots.length <= (PLOTS_CFG.office?.listLimit ?? 24));
ok('13. Yeni karakter sartlari tutmuyor (masa da boyle diyor)',
  office?.ok === false && office.missing.includes('level') && office.missing.includes('playtime'),
  office?.missing?.join(', '));
ok('14. Karakterin henuz arazisi yok', office?.mine === null);

/* --- 7) ANTI-CHEAT: masanin basinda ama sartsiz ------------------------ */
errors.length = 0;
send('plotClaim', { sceneId: BOLGE, plotKey: bolge?.plots?.[0]?.key });
await sleep(500);
ok('15. ANTI-CHEAT: sartsiz oyuncu masanin basinda da alamiyor',
  errors.includes('not_eligible'), errors.join(', ') || 'hata gelmedi');

errors.length = 0;
send('plotClaim', { sceneId: BOLGE, plotKey: 'Kuzey 999' });
await sleep(400);
ok('16. ANTI-CHEAT: olmayan parsel reddediliyor',
  errors.includes('not_found'), errors.join(', ') || 'hata gelmedi');

errors.length = 0;
send('plotClaim', { sceneId: 'indoor_town_hall', plotKey: bolge?.plots?.[0]?.key });
await sleep(400);
ok('17. ANTI-CHEAT: parsel adi baska sahneye yamanamiyor',
  errors.includes('not_found'), errors.join(', ') || 'hata gelmedi');

const akceRedSonrasi = coins;
ok('18. Basarisiz denemeler cuzdana dokunmadi',
  akceRedSonrasi === CONFIG.world.startingCoins,
  `${CONFIG.world.startingCoins} -> ${akceRedSonrasi}`);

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
ok('19. Geri baglanildi, karakter Kale\'de kaldigi yerden devam etti',
  sceneId === 'indoor_town_hall', `sahne=${sceneId}`);

await masayiAc();
ok('20. Sart tutunca masa yesil yaniyor',
  office?.ok === true, office ? `eksik: ${office.missing.join(', ') || 'yok'}` : 'masa acilmadi');

const hedef = office?.regions?.find((r) => r.sceneId === BOLGE)?.plots?.[0];
const akceOnce = coins;
errors.length = 0;
send('plotClaim', { sceneId: BOLGE, plotKey: hedef?.key });
await sleep(900);

ok('21. ARAZI ALINDI', office?.mine?.key === hedef?.key,
  office?.mine ? `${office.mine.sceneName} - ${office.mine.key}` : (errors.join(', ') || 'alinamadi'));
ok('22. PARA CIKISI: bedel cuzdandan dusuldu',
  coins === akceOnce - PLOTS_CFG.price, `${akceOnce} -> ${coins} (bedel ${PLOTS_CFG.price})`);
ok('23. Arazi bos listesinden dustu',
  !office?.regions?.find((r) => r.sceneId === BOLGE)?.plots?.some((p) => p.key === hedef?.key));

errors.length = 0;
const ikinci = office?.regions?.find((r) => r.sceneId === BOLGE)?.plots?.[0];
send('plotClaim', { sceneId: BOLGE, plotKey: ikinci?.key });
await sleep(500);
ok('24. HER OYUNCUYA EN FAZLA 1 ARAZI - ikincisi reddediliyor',
  errors.includes('plot_limit'), errors.join(', ') || 'hata gelmedi');

/* --- Kalicilik: cikip girince arazi hala benim mi? --------------------- */
await disconnect();
await sleep(800);
await connect();
await sleep(1000);
await masayiAc();
ok('25. Arazi KALICI - cikip girince hala kayitli',
  office?.mine?.key === hedef?.key, office?.mine?.key || 'kayboldu');

/* --- Sinirlar bolgede gorunuyor mu? ------------------------------------ */
const kaleCikis = readMap('assets/maps/indoor_town_hall.tmj').layers.find((l) => l.name === 'zones')
  .objects.find((o) => o.name === 'exit_door');
await walkTo(kaleCikis.x + kaleCikis.width / 2, kaleCikis.y + kaleCikis.height / 2);
await sleep(900);

const benimParsel = (plotsMsg?.plots || []).find((p) => p.k === hedef?.key);
ok('26. Bolgede parselin uzerinde SAHIP ADI gorunuyor',
  sceneId === BOLGE && benimParsel?.o === NAME,
  benimParsel ? `${benimParsel.k} -> ${benimParsel.o}` : `sahne=${sceneId}`);
/* Aldigim parsel BENIM, digerlerine dokunulmadi. Mutlak sayiya bakmiyoruz:
   * ayni bolgede daha once kosmus testlerin parselleri de duruyor. */
const benimSayim = (plotsMsg?.plots || []).filter((p) => p.oid === characterId).length;
ok('27. Sadece aldigim parsel bana yazildi, digerlerine dokunulmadi',
  benimSayim === 1 && (plotsMsg?.plots || []).some((p) => !p.oid),
  `benim: ${benimSayim}, toplam sahipli: ${(plotsMsg?.plots || []).filter((p) => p.oid).length}`);

console.log(`\n${pass}/${pass + fail} gecti`);
ws.close();
process.exit(fail ? 1 : 0);
