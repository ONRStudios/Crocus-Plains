/**
 * MAGARA CANAVARLARI (tasarim 9 ve 6.6): yarasa isiga gelir ve suruyle kalkar, orumcegin isirigi yavaslatir,
 * yasli ayi bas canavardir. En onemlisi 6.4: yavaslama istemciye AYNI tick'te gider, yoksa oyuncu geri cekilir.
 * Sunucu gerekmez: gercek Scene, Mob, Player ve istemcinin gercek LocalPlayer'i. Zaman tick'le ilerler, zar
 * tohumludur. Cizimler tests/canavar-cizim.test.mjs'te.
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { PLAYER_HITBOX } from '../shared/constants.js';
import { footRect } from '../shared/movement.js';
import { C2S, S2C } from '../shared/protocol.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { Mob, Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Scene } from '../server/game/scene.js';
import { Skills } from '../server/game/skills.js';
import { World } from '../server/game/world.js';

const ROOT = path.resolve(import.meta.dirname, '..');
// Istemcinin "/shared/..." yollari diske baglanir
registerHooks({
  resolve(yol, baglam, sonraki) {
    if (!yol.startsWith('/shared/')) return sonraki(yol, baglam);
    return { url: pathToFileURL(path.join(ROOT, yol)).href, shortCircuit: true };
  },
});
const { LocalPlayer } = await import('../client/js/localPlayer.js');

let simdi = 1e9; Date.now = () => simdi;
let tohum = 1; Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== MAGARA CANAVARLARI ===\n');

const content = new Content(ROOT), world = new World(content, ROOT, {});
const { mob_bat: YARASA, mob_spider: ORUMCEK, mob_bear: AYI, mob_wolf: KURT } = content.mobs;
const TICK = 50;

/** Yazi haritasindan sahne, hep gunduz. '#' kaya (gorusu de keser). */
function kur(satirlar) {
  const en = satirlar[0].length, boy = satirlar.length;
  const katman = (name) => ({ name, type: 'tilelayer', width: en, height: boy, data: new Array(en * boy).fill(0) });
  const harita = new TiledMap({
    type: 'map', width: en, height: boy, tilewidth: 16, tileheight: 16, tilesets: [],
    layers: ['zemin', 'collision'].map(katman),
  }, 'assets/maps/magara-canavar.tmj', {});
  satirlar.forEach((satir, y) => [...satir].forEach((c, x) => {
    if (c === '#') harita.collision[y * en + x] = harita.opaque[y * en + x] = 1;
  }));
  const s = new Scene({ id: 'magara-canavar' }, harita, content, world);
  s.isNight = () => false;
  return s;
}
const ACIK = Array.from({ length: 12 }, () => '.'.repeat(60));

const kos = (s, sn, her = null) => {
  for (let i = 0; i < Math.round(sn * 1000 / TICK); i++) { simdi += TICK; s.tick(TICK, simdi); her?.(i); }
};

let no = 0;
function oyuncu(s, x, y, isik = null) {
  const inventory = new Inventory(content), giden = [];
  if (isik) inventory.equip.offhand = { item: isik, durability: null };
  const session = { send: (t, m) => giden.push([t, m]), sendRaw() {} };
  const character = { id: ++no, player_id: no, name: `D${no}`, x, y };
  const p = new Player({ session, inventory, skills: new Skills(content), appearance: {}, character });
  s.addPlayer(p);
  p.korumaUntil = 0;                                     // varis korumasi (varis.test.mjs) burada islemez
  return Object.assign(p, { giden });
}
const canli = (s, def, x, y) => s.addEntity(new Mob(def, x, y));
/** Yerinde duran ama vuran canavar: hedefi elle verilir. */
const bekci = (s, def, x, y, hedef) => Object.assign(canli(s, { ...def, speed: 0 }, x, y),
  { ai: 'chase', targetId: hedef.id, gorduAt: simdi, nextThinkAt: Infinity });
/** Oyuncuya tam bu metinle giden bildirim sayisi. */
const bildirim = (p, metin) => p.giden.filter(([t, m]) => t === S2C.TOAST && m.text === metin).length;
const BASLADI = 'Yavaşlama - Bacağına ağ dolandı', BITTI = 'Yavaşlama geçti';
const yavaslama = (p) => p.effects.filter((e) => e.id === 'slowed').length;

/* --- 6.2 orumcek isirigi --- */
{
  const s = kur(ACIK), p = oyuncu(s, 200, 100), hizOnce = p.cachedStats.moveSpeed;
  const m = bekci(s, ORUMCEK, 215, 100, p);
  let isirik = 0, etkisiz = 0, enCok = 0, enYavas = 0;
  let can = p.hp;
  kos(s, 6, () => {
    if (p.hp < can) {
      isirik++;
      if (p.timedEffects.find((e) => e.id === 'slowed')?.endsAt !== simdi + 2000) etkisiz++;
    }
    p.hp = can = p.maxHp;
    enCok = Math.max(enCok, yavaslama(p));
    enYavas = Math.min(enYavas, p.cachedStats.moveSpeed - hizOnce);
  });
  ok('6.2a Can yakan her isirik "slowed" verir ya da sureyi 2 sn\'ye tazeler', isirik === 5 && etkisiz === 0,
    `${isirik} isirik, ${etkisiz} etkisiz`);
  ok('6.2b Hiz -%15; art arda isirik ust uste binmez', enCok === 1 && enYavas === -15, `${enCok} etki, ${enYavas}`);
  ok(`6.2c "${BASLADI}" bir kez cikar, tazelenince tekrarlanmaz`, bildirim(p, BASLADI) === 1 && bildirim(p, BITTI) === 0,
    `${bildirim(p, BASLADI)} bildirim`);

  s.removeEntity(m);
  const son = p.timedEffects[0]?.endsAt ?? 0;
  let bitti = null;
  kos(s, 3, () => { if (bitti === null && !yavaslama(p)) bitti = simdi; });
  ok(`6.2d Son isiriktan 2 sn sonra "${BITTI}" ile biter, hiz eski haline doner`,
    bitti === son && p.cachedStats.moveSpeed === hizOnce && bildirim(p, BITTI) === 1, `${bitti - son} ms`);

  bekci(s, ORUMCEK, 215, 100, p);
  kos(s, 0.1);
  ok('6.2e Bittikten sonraki isirik yeniden bildirir', bildirim(p, BASLADI) === 2);
}
{
  const s = kur(ACIK), p = oyuncu(s, 200, 100);
  bekci(s, KURT, 215, 100, p);
  kos(s, 2);
  ok('6.2f Isirigi olmayan canavar yavaslatmaz', p.hp < p.maxHp && yavaslama(p) === 0);
}
{
  const s = kur(ACIK), p = oyuncu(s, 200, 100);
  p.passiveOf = (ad) => (ad === 'dodge_chance' ? 100 : 0);
  bekci(s, ORUMCEK, 215, 100, p);
  kos(s, 2);
  ok('6.2g Savusturulan isirik can yakmaz, yavaslatmaz', p.hp === p.maxHp && yavaslama(p) === 0
    && bildirim(p, 'Savuşturdun!') === 2);
}

/* --- 6.3 isiga gelir --- */
/** Kipirdamayan canavar uzaktaki oyuncuyu 5 sn icinde fark etti mi? */
function farkEtti(def, uzaklik, isik, satirlar = ACIK) {
  const s = kur(satirlar);
  const p = oyuncu(s, 100 + uzaklik, 100, isik), m = canli(s, { ...def, speed: 0 }, 100, 100);
  let gordu = false;
  kos(s, 5, () => { gordu ||= m.targetId === p.id; });
  return gordu;
}
ok('6.3a Yarasa mesaleliyi 120 px\'ten fark eder; siniri 140',
  farkEtti(YARASA, 120, 'torch') && farkEtti(YARASA, 138, 'torch') && !farkEtti(YARASA, 145, 'torch'));
ok('6.3b Mum da isiktir', farkEtti(YARASA, 120, 'candle'));
ok('6.3c Isiksiz oyuncuyu yalniz 80 px icinde fark eder', farkEtti(YARASA, 75, null) && !farkEtti(YARASA, 85, null)
  && !farkEtti(YARASA, 120, null));
ok('6.3d Isiga gelmeyen canavar mesaleye aldirmaz', !farkEtti(ORUMCEK, 120, 'torch') && farkEtti(ORUMCEK, 65, null));
{
  const DUVAR = ACIK.map((r) => `${r.slice(0, 8)}#${r.slice(9)}`);      // x 128-144
  ok('6.3e Duvarin arkasindakini ne isikla ne isiksiz fark eder',
    !farkEtti(YARASA, 120, 'torch', DUVAR) && !farkEtti(YARASA, 70, null, DUVAR));
}

/* --- 6.4 istemcinin hizi --- */
/**
 * Oyuncu saga yurur, yolun kenarindaki iki orumcek onu isirir. Istemcinin gercek tahmini sunucuyla ayni girdileri
 * isler; hic konum duzeltmesi almaz, yani her hiz farki yolda birikir.
 * @param gecikme  tek yon, ms
 * @param kayma    isirik cift ya da tek tick'e denk gelsin
 * @returns fark: ayni girdiden sonraki en buyuk konum farki (px); degisim: hiz kac kez degisti; geciken: kacinda
 *          STATS ayni tick'te gitmedi
 */
function yuruyus({ gecikme, kayma }) {
  const s = kur(Array.from({ length: 12 }, () => '.'.repeat(80))), p = oyuncu(s, 40, 100);
  for (const x of [120, 240]) bekci(s, { ...ORUMCEK, attackMs: 60000 }, x, 112, p);
  const yolda = { sunucuya: [], istemciye: [] };
  const gonder = (kutu, t, m) => kutu.push({ varis: simdi + gecikme, t, m });
  const teslim = (kutu, al) => { while (kutu.length && kutu[0].varis <= simdi) { const { t, m } = kutu.shift(); al(t, m); } };

  const istemci = new LocalPlayer({ collider: s.collider, selfId: p.id }, { send: (t, m) => gonder(yolda.sunucuya, t, m) });
  istemci.reset(p.x, p.y);
  p.session.send = (t, m) => gonder(yolda.istemciye, t, m);
  const girdi = (t, m) => {
    if (t === C2S.INPUT) p.inputQueue.push({ seq: m.seq, dt: m.dt, up: !!m.u, down: !!m.d, left: !!m.l, right: !!m.r, run: !!m.run });
  };

  const sonuc = { fark: 0, degisim: 0, geciken: 0 };
  const yer = new Map([[0, p.x]]);                        // girdi numarasi -> istemcinin konumu
  let hiz = p.cachedStats.moveSpeed;
  for (let tick = 1 + kayma; tick <= 140 + kayma; tick++) {
    istemci.update(TICK, { right: true }, false);
    yer.set(istemci.seq, istemci.state.x);
    teslim(yolda.sunucuya, girdi);
    simdi += TICK;
    const once = yolda.istemciye.length;
    s.tick(TICK, simdi);
    if (p.cachedStats.moveSpeed !== hiz) {
      hiz = p.cachedStats.moveSpeed;
      sonuc.degisim++;
      const gitti = yolda.istemciye.slice(once).some(({ t, m }) => t === S2C.STATS && m.stats.moveSpeed === hiz);
      if (!gitti) sonuc.geciken++;
    }
    if (tick % 2 === 0) s.buildAndSendSnapshots(tick);
    teslim(yolda.istemciye, (t, m) => { if (t === S2C.STATS) istemci.onServerStats(m); });
    sonuc.fark = Math.max(sonuc.fark, Math.abs(yer.get(p.lastSeq) - p.x));
  }
  return sonuc;
}
{
  const kosular = [0, 1].map((kayma) => yuruyus({ gecikme: 0, kayma }));
  const degisim = kosular.map((k) => k.degisim), geciken = kosular.map((k) => k.geciken);
  const fark = Math.max(...kosular.map((k) => k.fark));
  ok('6.4a Yavaslama baslarken ve biterken STATS ayni tick\'te gider (tek ve cift tick)',
    degisim.join() === '4,4' && geciken.join() === '0,0', `degisim ${degisim}, geciken ${geciken}`);
  ok('6.4b Istemcinin yurudugu yol sunucununkiyle ayni, fark < 2 px', degisim.join() === '4,4' && fark < 2,
    `en cok ${fark.toFixed(2)} px`);
}
{
  const kosular = [0, 1].map((kayma) => yuruyus({ gecikme: 50, kayma }));
  const fark = Math.max(...kosular.map((k) => k.fark));
  ok('6.4c 100 ms gidis donuste de fark < 2 px', kosular.every((k) => k.degisim === 4) && fark < 2,
    `en cok ${fark.toFixed(2)} px`);
}
{
  const main = fs.readFileSync(path.join(ROOT, 'client/js/main.js'), 'utf8');
  const isleyen = main.slice(main.indexOf('net.on(S2C.STATS'), main.indexOf('net.on(S2C.INVENTORY'));
  ok('6.4d Oyun STATS paketini LocalPlayer.onServerStats\'a verir', isleyen.includes('local.onServerStats(m)')
    && !main.includes('moveSpeedPct'));
}

/* --- 6.5 yarasa surusu --- */
{
  const s = kur(ACIK), p = oyuncu(s, 200, 100);
  for (let i = 0; i < 5; i++) canli(s, { ...YARASA, speed: 0, damage: 0 }, 230 + i * 12, 100);
  const bos = ![...s.entities.values()].some((e) => e instanceof Mob
    && s.collider.blocked(...footRect(e.x, e.y, PLAYER_HITBOX), p.id));
  for (let i = 1; i <= 40; i++) { p.inputQueue.push({ seq: i, dt: TICK, right: true }); kos(s, TICK / 1000); }
  ok('6.5a Yarasa kimsenin yolunu kesmez', bos && Math.abs(p.x - 200 - 2 * 62) < 1, `2 sn'de ${(p.x - 200).toFixed(0)} px`);
}
{
  const s = kur(ACIK), p = oyuncu(s, 100, 100, 'torch');
  const suru = [220, 260, 300].map((x) => canli(s, { ...YARASA, speed: 0 }, x, 100));
  const uzak = canli(s, { ...YARASA, speed: 0 }, 330, 100), orumcek = canli(s, { ...ORUMCEK, speed: 0 }, 240, 100);
  for (const m of [...suru, uzak, orumcek]) m.nextThinkAt = Infinity;
  suru[0].nextThinkAt = 0;                               // yalniz birincisi bakar
  kos(s, 0.05);
  ok('6.5b Biri isigi fark edince 96 px icindeki esleri de kalkar; uzaktaki ve baska tur kalkmaz',
    suru.every((m) => m.ai === 'chase' && m.targetId === p.id) && !uzak.targetId && !orumcek.targetId,
    [...suru, uzak, orumcek].map((m) => m.ai).join(' '));
}

/* --- 6.6 veri --- */
{
  const hatalar = (id, degisen) => {
    const mobList = content.mobList.map((m) => (m.id === id ? { ...m, ...degisen } : m));
    try { Object.assign(Object.create(content), { mobList, warnings: [] }).validate(); return ''; } catch (e) { return e.message; }
  };
  const bekle = (ad, id, degisen, ...parcalar) => {
    const ileti = hatalar(id, degisen);
    ok(ad, parcalar.every((s) => ileti.includes(s)), ileti.split('\n')[1]?.trim() ?? 'hata yok');
  };
  ok('6.6a Verinin kendisi gecer', hatalar('mob_spider', {}) === '');
  bekle('6.6b Bilinmeyen etki', 'mob_spider', { isirik: { effect: 'yavas', ms: 2000 } }, 'mobs/mob_spider.isirik', '"yavas"');
  bekle('6.6c Etkisi yazilmamis isirik', 'mob_spider', { isirik: { ms: 2000 } }, 'mobs/mob_spider.isirik', '"effect"');
  for (const ms of [0, -5, '2000', undefined]) {
    bekle(`6.6d Suresi ${JSON.stringify(ms)} olan isirik`, 'mob_spider', { isirik: { effect: 'slowed', ms } }, 'mobs/mob_spider.isirik', '"ms"');
  }
  for (const isigaGelir of [0, -10, '140', null]) {
    bekle(`6.6e isigaGelir ${JSON.stringify(isigaGelir)}`, 'mob_bat', { isigaGelir }, 'mobs/mob_bat', '"isigaGelir"');
  }
  ok('6.6f Ucu de henuz hicbir haritada yok, kapaliOzellikler\'de; sirasi mobs.json\'un sonunda',
    ['mob_bat', 'mob_spider', 'mob_bear'].every((id, i) => content.kapaliOzellikler.has(id)
      && content.mobList.at(i - 3).id === id));
}

/* --- 6.7 dovus --- */
for (const def of [YARASA, ORUMCEK, AYI]) {
  const s = kur(ACIK), p = oyuncu(s, 200, 100);
  canli(s, def, 260, 100);
  let ilk = null;
  kos(s, 6, () => { if (ilk === null && p.hp < p.maxHp) ilk = p.maxHp - p.hp; });
  ok(`6.7 ${def.name} oyuncuyu fark eder, yanina gelir ve vurur`, ilk === def.damage, `ilk vurus ${ilk}`);
}
{
  const s = kur(ACIK), m = canli(s, AYI, 200, 100);
  Object.assign(m, { ai: 'return', ulasamadi: true });
  ok('6.8 Yasli ayi bas canavardir: ulasamayip eve donerken dokunulmaz', AYI.bas === true && m.dokunulmaz);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
