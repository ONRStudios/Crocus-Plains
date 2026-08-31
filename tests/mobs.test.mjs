/**
 * BLOK F - canli davranisi testi.
 *
 * Uc soruyu sorar:
 *   1) VERI dogru mu?  - mizaclar gecerli, hizlar oyuncu hizina gore dengeli,
 *      her canlinin tasmasi var, ganimet tablolari agirlikli.
 *   2) SINIF dogru mu? - vurulan canli mizacina gore tepki veriyor mu.
 *   3) DAVRANIS dogru mu? - gercek AI kodu (Scene.prototype) sahte bir sahnede
 *      kosturulur: notr saldirmaz, agresif kovalar, korkak kacar, tasmayi
 *      asan vazgecip evine doner ve cani dolar.
 *
 * Ucuncu bolum sunucu GEREKTIRMEZ ama sahte bir AI yazmaz: cagrilan
 * fonksiyonlarin hepsi oyunun kendi kodudur. Boylece test, davranisi
 * taklit etmek yerine gercekten olcer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLAYER_SPEED, PLAYER_RUN_MULT, MOB_TEMPERAMENTS, MOB_CHASE_SPEED_MAX,
  MOB_FLEE_SPEED_MAX, MOB_LEASH_RANGE, MOB_ATTACK_RANGE, ENTITY,
} from '../shared/constants.js';
import { Mob } from '../server/game/entities.js';
import { Scene } from '../server/game/scene.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { Content } from '../server/content/content.js';
import { darkEffectFor, syncEffects } from '../server/game/effects.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mobs = JSON.parse(fs.readFileSync(`${ROOT}/data/mobs.json`, 'utf8')).mobs;
const items = JSON.parse(fs.readFileSync(`${ROOT}/data/items.json`, 'utf8')).items;
const MOB = Object.fromEntries(mobs.map((m) => [m.id, m]));
const ITEM = new Set(items.map((i) => i.id));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/* Kodun uyguladigi tavanlar - veriye ne yazarsan yaz sunucu bunlari kirpar */
const kovalamaHizi = (m) => Math.min(m.speed, PLAYER_SPEED * MOB_CHASE_SPEED_MAX);
const kacisHizi = (m) => Math.min(m.fleeSpeed ?? m.speed * 1.35, PLAYER_SPEED * MOB_FLEE_SPEED_MAX);
const mizac = (m) => m.temperament || (m.hostile ? 'aggressive' : 'neutral');

console.log('=== BLOK F: CANLI DAVRANISI ===\n');
console.log(`Oyuncu: yuruyus ${PLAYER_SPEED} px/sn, kosu ${Math.round(PLAYER_SPEED * PLAYER_RUN_MULT)} px/sn\n`);

/* ==========================================================================
 * 1) VERI KURALLARI
 * ========================================================================== */
console.log('--- veri ---');

ok('1. Her canlinin gecerli bir mizaci var',
  mobs.every((m) => MOB_TEMPERAMENTS.includes(mizac(m))),
  mobs.map((m) => `${m.name}=${mizac(m)}`).join(', '));

/* Kovalayan mob yuruyen oyuncudan HIZLI olursa kacis diye bir sey kalmaz:
 * her karsilasma olumune dovuse doner. Oyunun "zorunlu savas yok" sozu
 * tam olarak bu sayidan asilir. */
const hizli = mobs.filter((m) => kovalamaHizi(m) >= PLAYER_SPEED);
ok('2. Hicbir kovalayici yuruyen oyuncudan hizli degil', hizli.length === 0,
  hizli.length ? hizli.map((m) => m.name).join(', ') : `en hizlisi ${Math.max(...mobs.map(kovalamaHizi))} px/sn`);

const korkaklar = mobs.filter((m) => mizac(m) === 'skittish');
ok('3. Korkak canli var', korkaklar.length > 0, korkaklar.map((m) => m.name).join(', '));
ok('4. Kacan hayvan yuruyenden hizli, KOSANDAN yavas',
  korkaklar.every((m) => kacisHizi(m) > PLAYER_SPEED && kacisHizi(m) < PLAYER_SPEED * PLAYER_RUN_MULT),
  korkaklar.map((m) => `${m.name}=${Math.round(kacisHizi(m))}`).join(', '));

/* Tasma aggro menzilinden kisa olursa mob kovalamaya baslar baslamaz vazgecer;
 * yerinde titreyip durur. */
const tasmaHatasi = mobs.filter((m) => (m.leashRange ?? MOB_LEASH_RANGE) <= (m.aggroRange ?? 0));
ok('5. Her canlinin tasmasi aggro menzilinden uzun', tasmaHatasi.length === 0,
  tasmaHatasi.map((m) => m.name).join(', '));

/* GANIMET: sabit drop yok - her satir kendi sansi ve min-max adediyle */
const ganimetHatasi = [];
for (const m of mobs) {
  for (const l of m.loot || []) {
    if (!ITEM.has(l.item)) ganimetHatasi.push(`${m.id}: bilinmeyen item ${l.item}`);
    if (!(l.chance > 0 && l.chance <= 1)) ganimetHatasi.push(`${m.id}/${l.item}: sans 0-1 arasi olmali`);
    if (!(l.min >= 1 && l.max >= l.min)) ganimetHatasi.push(`${m.id}/${l.item}: min-max bozuk`);
  }
}
ok('6. Ganimet tablolari agirlikli (sans + min/max)', ganimetHatasi.length === 0, ganimetHatasi.join(' | '));

const nadirler = mobs.flatMap((m) => (m.loot || []).filter((l) => l.rare).map((l) => `${m.name}: ${l.item} %${l.chance * 100}`));
ok('7. Nadir ganimet var ve sansi dusuk',
  nadirler.length > 0 && mobs.every((m) => (m.loot || []).every((l) => !l.rare || l.chance <= 0.1)),
  nadirler.join(', '));

const menzilliler = mobs.filter((m) => m.attackType === 'ranged');
ok('8. Menzilli canli var ve menzili yakin dovusten belirgin uzun',
  menzilliler.length > 0 && menzilliler.every((m) => m.attackRange >= MOB_ATTACK_RANGE * 3),
  menzilliler.map((m) => `${m.name}=${m.attackRange}px`).join(', '));

const geceCanlilari = mobs.filter((m) => m.nightOnly);
ok('9. Sadece gece cikan tur var', geceCanlilari.length > 0,
  geceCanlilari.map((m) => m.name).join(', '));
ok('10. Gece canlisinin sprite dosyasi diskte',
  geceCanlilari.every((m) => fs.existsSync(`${ROOT}/assets/sprites/${m.sheet}`)),
  geceCanlilari.map((m) => m.sheet).join(', '));

/* Gece guclenmesi: sadece "daha cok vurur" degil, HUY da degisebilmeli */
const geceAgresiflesen = mobs.filter((m) => m.nightBuff?.temperament === 'aggressive');
ok('11. Gece huyu degisen canli var (gunduz notr, gece agresif)', geceAgresiflesen.length > 0,
  geceAgresiflesen.map((m) => m.name).join(', '));

/* Yeni turler dunyaya gercekten konmus mu? Tanimi olup spawn'i olmayan canli
 * oyunda hic gorunmez - sessiz bir bosluk olur. */
const konanlar = new Set(Object.values(EXTRA_SPAWNS).flat().map((s) => s.kind));
ok('12. Gece yaratigi ve menzilli canli dunyaya yerlestirilmis',
  geceCanlilari.every((m) => konanlar.has(m.id)) && menzilliler.every((m) => konanlar.has(m.id)),
  [...konanlar].filter((k) => k.startsWith('mob_')).join(', '));

/**
 * KATI SPAWN GECIT AGZINA KONMAZ.
 *
 * Bir kere yasandi: Sisli Bataklik'in varis noktasinin iki tile yanina
 * puskurten konmustu. Puskurten gezinirken varis tile'ina basiyor, sahneye
 * gelen oyuncu bos yer aramasi yuzunden bir tile yana itiliyordu - "varis
 * noktasi dogru" testi bazen geciyor bazen kaliyordu.
 *
 * Kural: KATI bir spawn'in gezinme yaricapi, gecit/varis noktalarina
 * degmemeli. Ayni kural mesale direkleri icin de gecerli (tests/daylight).
 */
{
  const TS = 16;
  const NODE = Object.fromEntries(
    JSON.parse(fs.readFileSync(`${ROOT}/data/resource_nodes.json`, 'utf8')).nodes.map((n) => [n.id, n]));
  const STATION = Object.fromEntries(
    JSON.parse(fs.readFileSync(`${ROOT}/data/stations.json`, 'utf8')).stations.map((s) => [s.id, s]));
  const tanim = (kind) => MOB[kind] || NODE[kind] || STATION[kind];

  const ihlal = [];
  for (const [sahne, liste] of Object.entries(EXTRA_SPAWNS)) {
    let harita;
    try { harita = JSON.parse(fs.readFileSync(`${ROOT}/assets/maps/${sahne}.tmj`, 'utf8')); } catch { continue; }
    const kind = (o) => (o.properties || []).find((p) => p.name === 'kind')?.value;
    const zonlar = (harita.layers.find((l) => l.name === 'zones')?.objects || [])
      .filter((o) => ['entry', 'portal', 'door', 'player_start'].includes(kind(o)));

    for (const s of liste) {
      const def = tanim(s.kind);
      if (!def?.collision) continue;                 // kati degilse kimseyi engellemez
      const gez = def.wanderRadius || 0;             // gezen canli daha genis bir alani kaplar
      const fx = s.tx * TS + TS / 2, fy = s.ty * TS + TS;
      for (const z of zonlar) {
        const zx = z.x + (z.width || 0) / 2, zy = z.y + (z.height || 0) / 2;
        // Esik "uzerine BASABILIR mi": kendi yeri + gezinme yaricapi.
        // Sabit duran bir kuyu iki tile otede sorun degil - hep orada, hicbir
        // zaman varis tile'ina gelmiyor. Tehlike GEZEN kati seylerde.
        if (Math.hypot(zx - fx, zy - fy) - gez < TS * 2) {
          ihlal.push(`${sahne}/${s.kind} (${s.tx},${s.ty}) <-> ${z.name || kind(z)}`);
        }
      }
    }
  }
  ok('13. Kodda eklenen kati spawn gecit agzini kapatmiyor', ihlal.length === 0, ihlal.join(' | '));
}

/* ==========================================================================
 * 2) MOB SINIFI - vurulunca ne oluyor
 * ========================================================================== */
console.log('\n--- vurulma tepkisi ---');

const yeni = (id, x = 0, y = 0) => new Mob(MOB[id], x, y);
const simdi = Date.now();

const karga = yeni('mob_crow');
karga.provoke(999, simdi);
ok('14. Vurulan KORKAK kacar', karga.ai === 'flee' && karga.fleeFromId === 999, `ai=${karga.ai}`);

const balcik = yeni('mob_slime');
ok('15. Notr canli baslangicta kimseyi hedeflemez', balcik.ai === 'idle' && balcik.targetId === null);
balcik.provoke(999, simdi);
ok('16. Vurulan NOTR karsilik verir', balcik.ai === 'chase' && balcik.targetId === 999, `ai=${balcik.ai}`);

const golge = yeni('mob_nightshade');
ok('17. Agresif canlinin mizaci tanimdan geliyor', golge.temperament === 'aggressive');

const puskurten = yeni('mob_spitter');
ok('18. Menzilli canlinin vurus menzili uzun',
  puskurten.isRanged() && puskurten.attackRange() === MOB.mob_spitter.attackRange,
  `${puskurten.attackRange()} px`);
ok('19. Yakin dovuscunun menzili kisa',
  !balcik.isRanged() && balcik.attackRange() <= MOB_ATTACK_RANGE, `${balcik.attackRange()} px`);

const uzak = yeni('mob_boar', 300, 400);
uzak.x = 380; uzak.y = 400;
ok('20. Evinden uzakligi olculebiliyor', Math.round(uzak.homeDist()) === 80, `${Math.round(uzak.homeDist())} px`);

/* ==========================================================================
 * 3) DAVRANIS - gercek AI kodu sahte bir sahnede
 *
 * Scene.prototype'in AI fonksiyonlari sadece entities/players/_moveEntityToward
 * kullanir. Bu yuzden sunucu, veritabani ve harita olmadan da GERCEK kodu
 * kosturabiliriz - taklit bir AI yazmaya gerek yok.
 * ========================================================================== */
console.log('\n--- davranis (gercek AI kodu) ---');

function sahteSahne() {
  return {
    entities: new Map(),
    players: new Map(),
    nightSpawns: [],
    _nightCreaturesOut: false,
    saldiriSayisi: 0,
    olculenHizlar: [],

    isNight: () => false,
    _indexChunk() {},
    refreshBlocker() {},
    addEntity(e) { this.entities.set(e.id, e); if (e.type === ENTITY.PLAYER) this.players.set(e.id, e); return e; },
    removeEntity(e) { this.entities.delete(e.id); this.players.delete(e.id); e.removed = true; },
    /** Gercek carpisma yerine duz hareket - burada sinanan sey AI karari. */
    _moveEntityToward(e, tx, ty, dtSec, speed) {
      this.olculenHizlar.push(speed);
      const dx = tx - e.x, dy = ty - e.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * speed * dtSec;
      e.y += (dy / len) * speed * dtSec;
      e.moving = true;
    },
    _mobAttack() { this.saldiriSayisi++; },

    _tickMobs: Scene.prototype._tickMobs,
    _tickDeadMob: Scene.prototype._tickDeadMob,
    _mobThink: Scene.prototype._mobThink,
    _mobMove: Scene.prototype._mobMove,
    _mobGiveUp: Scene.prototype._mobGiveUp,
    _nearestPlayer: Scene.prototype._nearestPlayer,
    _chaseSpeed: Scene.prototype._chaseSpeed,
    _fleeSpeed: Scene.prototype._fleeSpeed,
    _syncNightCreatures: Scene.prototype._syncNightCreatures,
  };
}

const sahteOyuncu = (x, y) => ({ id: 500, type: ENTITY.PLAYER, x, y, removed: false });
const mesafe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** dtMs'lik adimlarla ilerlet; her adimda gozlemciyi cagir. */
function kostur(sahne, adim, dtMs = 50, gozlemci = null) {
  const t0 = Date.now();
  for (let i = 0; i < adim; i++) {
    const now = t0 + i * dtMs;
    sahne._tickMobs(dtMs, now);
    gozlemci?.(i, now);
  }
}

/* --- Notr canli kendiliginden saldirmaz -------------------------------- */
{
  const s = sahteSahne();
  const m = s.addEntity(yeni('mob_boar', 200, 200));
  const p = s.addEntity(sahteOyuncu(210, 200));       // dibinde duruyor
  kostur(s, 60);
  ok('21. NOTR canli yanindaki oyuncuya kendiliginden saldirmaz',
    s.saldiriSayisi === 0 && m.ai !== 'chase',
    `ai=${m.ai}, saldiri=${s.saldiriSayisi}, mesafe=${Math.round(mesafe(m, p))}`);
}

/* --- Vurulan notr karsilik verir --------------------------------------- */
{
  const s = sahteSahne();
  const m = s.addEntity(yeni('mob_boar', 200, 200));
  s.addEntity(sahteOyuncu(240, 200));
  m.provoke(500, Date.now());
  kostur(s, 40);
  ok('22. Vurulan NOTR canli saldirana yuruyup vuruyor',
    m.ai === 'chase' && s.saldiriSayisi > 0, `saldiri=${s.saldiriSayisi}`);
}

/* --- Agresif kovalar ---------------------------------------------------- */
{
  const s = sahteSahne();
  const m = s.addEntity(yeni('mob_nightshade', 200, 200));
  const p = s.addEntity(sahteOyuncu(300, 200));       // aggro menzili 132
  const ilk = mesafe(m, p);
  kostur(s, 30);
  ok('23. AGRESIF canli menzile gireni kovalar',
    m.ai === 'chase' && mesafe(m, p) < ilk - 20,
    `${Math.round(ilk)} -> ${Math.round(mesafe(m, p))} px`);
  ok('24. Kovalama hizi yuruyen oyuncunun altinda',
    s.olculenHizlar.every((h) => h < PLAYER_SPEED),
    `en yuksek ${Math.round(Math.max(...s.olculenHizlar))} px/sn`);
}

/* --- Korkak kacar ------------------------------------------------------- */
{
  const s = sahteSahne();
  const m = s.addEntity(yeni('mob_crow', 200, 200));
  const p = s.addEntity(sahteOyuncu(230, 200));       // urkme menzili 56
  let enUzak = mesafe(m, p);
  kostur(s, 60, 50, () => { enUzak = Math.max(enUzak, mesafe(m, p)); });
  ok('25. KORKAK canli yaklasani gorunce uzaklasir', enUzak > 30 + 40,
    `30 -> ${Math.round(enUzak)} px`);
  ok('26. Kacis hizi kosan oyuncunun altinda (avlanabilir kalir)',
    s.olculenHizlar.every((h) => h < PLAYER_SPEED * PLAYER_RUN_MULT),
    `en yuksek ${Math.round(Math.max(...s.olculenHizlar))} px/sn`);
}

/* --- TASMA: kovalayan mob alaninin disina cikmaz ----------------------- */
{
  const s = sahteSahne();
  const m = s.addEntity(yeni('mob_nightshade', 200, 200));
  const p = s.addEntity(sahteOyuncu(280, 200));
  m.hp = m.maxHp - 20;                               // yarali - donunce dolmali
  m.provoke(500, Date.now());

  let enUzakEv = 0, vazgecti = false;
  // Oyuncu duraksamadan uzaklasiyor (kosan oyuncu)
  kostur(s, 400, 50, () => {
    p.x += PLAYER_SPEED * PLAYER_RUN_MULT * 0.05;
    enUzakEv = Math.max(enUzakEv, m.homeDist());
    if (m.ai === 'return') vazgecti = true;
  });

  ok('27. TASMA: mob evinden tasma menzilinden fazla uzaklasmaz',
    enUzakEv <= m.leashRange + 12,
    `en uzak ${Math.round(enUzakEv)} px / tasma ${m.leashRange} px`);
  /* Evine varinca normal hayatina doner: yakinda dolanir ama artik kovalamaz.
   * "Tam ev noktasinda duruyor" beklemek yanlis olur - varista dolanma basliyor. */
  ok('28. Vazgecip evine doner ve kendi alaninda kalir',
    vazgecti && m.ai !== 'chase' && m.homeDist() <= (m.def.wanderRadius ?? 48),
    `ev mesafesi ${Math.round(m.homeDist())} px, dolasma yaricapi ${m.def.wanderRadius}, ai=${m.ai}`);
  ok('29. Evine donen mobun cani dolar (tasmada yipratmak taktik degil)',
    m.hp === m.maxHp, `${m.hp}/${m.maxHp}`);
  ok('30. Vazgecen mob hedefini ve kizginligini birakir',
    m.targetId === null && m.lastHitBy === null && m.angryUntil === 0);
}

/* --- Gece yaratiklari cikar ve dagilir --------------------------------- */
{
  const s = sahteSahne();
  s.nightSpawns = [{ def: MOB.mob_nightshade, x: 100, y: 100, id: null }];

  s._syncNightCreatures(false);
  ok('31. Gunduz gece yaratigi dunyada YOK', s.entities.size === 0);

  s._syncNightCreatures(true);
  const cikan = [...s.entities.values()][0];
  ok('32. Gece cokunce dunyaya cikar',
    s.entities.size === 1 && cikan?.def.id === 'mob_nightshade');

  s._syncNightCreatures(false);
  ok('33. Safakta dagilir', s.entities.size === 0 && s.nightSpawns[0].id === null);
}

/* ==========================================================================
 * 4) GECE ETKISI - karanlikta disarida kalmanin bedeli
 * ========================================================================== */
console.log('\n--- gece karanligi ---');

const content = new Content(ROOT);
const np = content.nightPenalty;

ok('34. Karanlik cezasi tanimli', !!np && !!content.effect(np.effect),
  np ? `isik < ${np.belowLight} -> ${np.effect}` : 'yok');
ok('35. Ceza gercekten CEZA (butun statlari dusuruyor)',
  Object.values(content.effect(np.effect).stats).every((v) => v < 0),
  JSON.stringify(content.effect(np.effect).stats));

/* Ic mekanlar sabit isiklidir: dukkanda otururken karanlik cezasi yemek
 * sacma olurdu. Esigin ic mekan isiginin ALTINDA kalmasi bunu garantiler. */
const icMekanlar = JSON.parse(fs.readFileSync(`${ROOT}/data/scenes.json`, 'utf8'))
  .scenes.filter((s) => typeof s.indoorLight === 'number');
ok('36. Ic mekanda karanlik cezasi yok', icMekanlar.every((s) => s.indoorLight >= np.belowLight),
  icMekanlar.map((s) => `${s.id}=${s.indoorLight}`).slice(0, 3).join(', ') + ` / esik ${np.belowLight}`);

const sahtePlayer = () => ({
  timedEffects: [], effects: [], hunger: 100, inDark: false,
  refreshVitals() {}, session: { send() {} },
});

{
  const p = sahtePlayer();
  ok('37. Aydinlikta karanlik etkisi yok', darkEffectFor(content, p) === null);
  p.inDark = true;
  ok('38. Karanlikta etki devreye girer', darkEffectFor(content, p)?.id === np.effect);
  syncEffects(p, content);
  ok('39. Etki karakter penceresine "dark" kaynagiyla giriyor',
    p.effects.some((e) => e.source === 'dark' && e.id === np.effect),
    p.effects.map((e) => `${e.id}(${e.source})`).join(', '));
}

/* Sahnenin karar mantigi: isik esigi + yakindaki mesale.
 * Gercek kod (Scene.prototype._refreshDarkness) sahte bir sahnede kosturulur.
 *
 * weather ve lights alanlari gercek Scene'de constructor'da kuruluyor. Stub
 * onlari tasimazsa test kodun sadece bir parcasini calistirir - burada da
 * tam oyle oldu ve statik isiklar eklenince patladi. */
function sahteKaranlikSahne(isik, isiklar = [], faz = 'night', statik = []) {
  return {
    content,
    weather: 'clear',
    lights: statik,
    currentLight: () => isik,
    entitiesNear: () => isiklar,
    phaseId: () => faz,
    lightRadiusOf: Scene.prototype.lightRadiusOf,
    _refreshDarkness: Scene.prototype._refreshDarkness,
  };
}
const mesale = (x, y, radius = 84) => ({ x, y, def: { light: { radius } } });

{
  const p = sahtePlayer(); p.x = 500; p.y = 500;
  sahteKaranlikSahne(1.0, [], 'day')._refreshDarkness(p, 1000);
  ok('40. Gunduz disarida ceza yok', p.inDark === false);

  p.darkCheckAt = 0;
  sahteKaranlikSahne(0.18)._refreshDarkness(p, 2000);
  ok('41. Gece isiksiz kirda ceza var', p.inDark === true);

  p.darkCheckAt = 0;
  sahteKaranlikSahne(0.18, [mesale(540, 500)])._refreshDarkness(p, 3000);
  ok('42. Yanan mesalenin altinda ceza yok (isiklar paylasilir)', p.inDark === false);

  p.darkCheckAt = 0;
  sahteKaranlikSahne(0.18, [mesale(700, 500)])._refreshDarkness(p, 4000);
  ok('43. Mesalenin menzili disinda ceza geri gelir', p.inDark === true);
}

/* --- Gece guclenmesi: can carpani -------------------------------------- */
{
  const s = sahteSahne();
  const m = s.addEntity(yeni('mob_slime', 400, 400));      // nightBuff.hp = 1.4
  kostur(s, 1);
  const gunduzMax = m.maxHp;

  s.isNight = () => true;
  m.hp = Math.round(m.maxHp / 2);                          // yarim canla aksama giriyor
  kostur(s, 1);
  ok('44. Gece canlinin cani artiyor', m.maxHp > gunduzMax,
    `${gunduzMax} -> ${m.maxHp}`);
  ok('45. Gecen gun cani DOLDURMUYOR - oran korunuyor',
    Math.abs(m.hp / m.maxHp - 0.5) < 0.05, `${m.hp}/${m.maxHp}`);
}

/* ========================================================================== */
console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
