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
import { karanlikSahne, sahtePlayer } from './_sahne-stub.mjs';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { darkEffectFor, syncEffects } from '../server/game/effects.js';
import { Inventory } from '../server/game/inventory.js';
import { canLoot, corpseNet, requestCorpseLoot } from '../server/game/corpse.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mobs = JSON.parse(fs.readFileSync(`${ROOT}/data/mobs.json`, 'utf8')).mobs;
const items = JSON.parse(fs.readFileSync(`${ROOT}/data/items.json`, 'utf8')).items;
const nodes = JSON.parse(fs.readFileSync(`${ROOT}/data/resource_nodes.json`, 'utf8')).nodes;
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
 * oyunda hic gorunmez - sessiz bir bosluk olur. Canli iki yoldan gelir: kodun kapali
 * haritaya koydugu (EXTRA_SPAWNS) ya da bir haritanin spawns katmani. */
const haritalar = fs.readdirSync(`${ROOT}/assets/maps`).filter((ad) => ad.endsWith('.tmj')).map((ad) => {
  const yol = `${ROOT}/assets/maps/${ad}`, tmj = JSON.parse(fs.readFileSync(yol, 'utf8'));
  return new TiledMap(tmj, `assets/maps/${ad}`, { tilesetDefs: readTilesetDefs(tmj, yol) });
});
const konanlar = new Set([...Object.values(EXTRA_SPAWNS).flat(), ...haritalar.flatMap((m) => m.spawns)].map((s) => s.kind));
ok('12. Gece yaratigi ve menzilli canli dunyaya yerlestirilmis',
  [...geceCanlilari, ...menzilliler].every((m) => konanlar.has(m.id)),
  [...konanlar].filter((k) => k.startsWith('mob_')).join(', '));

/* Kurt ve iskelet: sayilar tasarim tablosuyla (buyuk bolge 3. asama, bolum 4) birebir. */
{
  const BEKLENEN = {
    mob_wolf: {
      name: 'Kurt', hp: 30, damage: 7, armor: 1, speed: 56, temperament: 'aggressive', aggroRange: 72, leashRange: 260,
      wanderRadius: 64, attackType: 'melee', attackRange: 22, attackMs: 1000, xp: 22, respawnMs: 90000,
      collision: { w: 16, h: 7 }, nightBuff: { hp: 1.2, damage: 1.3, aggroRange: 120 },
    },
    mob_skeleton: {
      name: 'İskelet', hp: 52, damage: 10, armor: 3, speed: 30, temperament: 'aggressive', nightOnly: true, aggroRange: 96,
      leashRange: 180, wanderRadius: 40, attackType: 'melee', attackRange: 24, attackMs: 1500, xp: 30, respawnMs: 120000,
      collision: { w: 10, h: 6 }, nightBuff: undefined,
    },
  };
  const GANIMET = {
    mob_wolf: ['leather 1-2 0.8 skinning', 'meat_raw 1-1 0.6 -'],
    mob_skeleton: ['coin 5-12 0.8 -', 'arrow_iron 1-3 0.25 -', 'ring_copper 1-1 0.02 -'],
  };
  const hatalar = [];
  for (const [id, alanlar] of Object.entries(BEKLENEN)) {
    const m = MOB[id];
    if (!m) { hatalar.push(`${id} yok`); continue; }
    for (const [alan, deger] of Object.entries(alanlar)) {
      if (JSON.stringify(m[alan]) !== JSON.stringify(deger)) hatalar.push(`${id}.${alan} ${JSON.stringify(m[alan])}, ${JSON.stringify(deger)} olmali`);
    }
    const loot = (m.loot || []).map((l) => `${l.item} ${l.min}-${l.max} ${l.chance} ${l.skill || '-'}`);
    if (loot.join() !== GANIMET[id].join()) hatalar.push(`${id}.loot ${loot.join(', ')}`);
  }
  if (MOB.mob_wolf && 'nightOnly' in MOB.mob_wolf) hatalar.push('kurt gunduz de cikmali');
  ok('12b. Kurt ve iskeletin alanlari ve ganimeti tasarim tablosuyla birebir', hatalar.length === 0, hatalar.join(' | '));
}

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
    /** Bu testte her yer uyanik: uyku davranisi tests/uyku.test.mjs'te. */
    uyanik: { has: () => true },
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
    collider: { siperVar: () => false, blocked: () => false },   // acik alan: siper ve iz surme ayri testte (siper, iz-surme)
    goruyor: () => true,                      // duvarin arkasi ayri testte (gorus.test.mjs)
    _mobAttack() { this.saldiriSayisi++; },

    _tickMobs: Scene.prototype._tickMobs,
    _tickDeadMob: Scene.prototype._tickDeadMob,
    _mobThink: Scene.prototype._mobThink,
    _mobMove: Scene.prototype._mobMove,
    _mobKovala: Scene.prototype._mobKovala,
    _mobDon: Scene.prototype._mobDon,
    _mobVardi: Scene.prototype._mobVardi,
    _mobGiveUp: Scene.prototype._mobGiveUp,
    _nearestPlayer: Scene.prototype._nearestPlayer,
    suruUyar: Scene.prototype.suruUyar,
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
    sahne._tickMobs(dtMs, now, [...sahne.entities.values()]);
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

/* --- YALNIZ YAN BAKAN CANLI (sideOnly: karga) --------------------------- */
{
  // Sahte sahnenin duz hareketi yon vermez: gercek adim, bos alanda
  const s = { collider: { blocked: () => false }, refreshBlocker() {}, _moveEntityToward: Scene.prototype._moveEntityToward };
  const k = yeni('mob_crow', 200, 200), d = yeni('mob_pig', 200, 200);
  const git = (m, dx, dy) => { s._moveEntityToward(m, m.x + dx, m.y + dy, 0.05, 40); return m.facing; };
  ok('26b. Karga dogdugunda yana bakar (on gorunus yok)', ['left', 'right'].includes(yeni('mob_crow').facing), yeni('mob_crow').facing);
  ok('26c. Karga dikine giderken son baktigi yani korur', [git(k, -50, 0), git(k, 0, 50), git(k, 0, -50), git(k, 50, 0), git(k, 0, 50)].join() === 'left,left,left,right,right');
  ok('26d. Karga caprazda gittigi yana bakar (dikey baskin olsa da)', [git(k, -30, 60), git(k, 30, -60)].join() === 'left,right');
  ok('26e. Oteki canlilar dort yone bakmayi surdurur', [git(d, 0, 50), git(d, 0, -50), git(d, -50, 0)].join() === 'down,up,left');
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

/* --- Gece BITKILERI: gecenin tehlikesi kadar odulu de olmali ------------
 * Gece "gunduzun kisik hali" olursa disari cikmak sadece bir bedeldir.
 * Sadece karanlikta biten bir bitki, o bedele karsilik bir sebep verir.
 * Ayni dogma/dagilma yolunu yaratiklarla PAYLASIR - iki ayri kod olsa
 * biri duzeltilip obiru unutulurdu. */
{
  const geceBitkileri = nodes.filter((n) => n.nightOnly);
  ok('33a. Sadece gece cikan bir toplanabilir var', geceBitkileri.length > 0,
    geceBitkileri.map((n) => n.name).join(', '));

  const s = sahteSahne();
  s.nightSpawns = [{ tur: 'node', def: geceBitkileri[0], x: 100, y: 100, id: null }];

  s._syncNightCreatures(false);
  ok('33b. Gunduz gece bitkisi dunyada YOK', s.entities.size === 0);

  s._syncNightCreatures(true);
  const cikan = [...s.entities.values()][0];
  ok('33c. Gece cokunce biter', s.entities.size === 1 && cikan?.def.id === geceBitkileri[0].id,
    cikan?.def?.name);

  /* Toplanabilir olmali - sadece susleme degil. */
  ok('33d. Toplanabiliyor ve odulu var',
    (geceBitkileri[0].yields || []).length > 0 && geceBitkileri[0].gatherMs > 0,
    (geceBitkileri[0].yields || []).map((y) => y.item).join(', '));

  s._syncNightCreatures(false);
  ok('33e. Safakta kaybolur (yarim toplanmis hali sabaha kalmaz)',
    s.entities.size === 0 && s.nightSpawns[0].id === null);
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
 * sacma olurdu. Esigin ic mekan isiginin ALTINDA kalmasi bunu garantiler.
 * "karanlik" sahne (magara) bilerek karanliktir: orada ceza isler. */
const icMekanlar = JSON.parse(fs.readFileSync(`${ROOT}/data/scenes.json`, 'utf8'))
  .scenes.filter((s) => typeof s.indoorLight === 'number' && !s.karanlik);
ok('36. Ic mekanda karanlik cezasi yok ("karanlik" sahne haric)', icMekanlar.length > 5 && icMekanlar.every((s) => s.indoorLight >= np.belowLight),
  icMekanlar.map((s) => `${s.id}=${s.indoorLight}`).slice(0, 3).join(', ') + ` / esik ${np.belowLight}`);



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
 * Stub ORTAK: tests/_sahne-stub.mjs. Eskiden her dosya kendi kopyasini
 * yaziyordu ve Scene'e karanlikla ilgili yeni bir alan eklenince biri
 * sessizce eksik kaliyordu (once lights, sonra fires). Tek yer kaldi. */
function sahteKaranlikSahne(isik, isiklar = [], faz = 'night', statik = []) {
  return karanlikSahne(content, { isik, faz, entityler: isiklar, statik });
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

/* ==========================================================================
 * LES YAGMASI - ganimet yere dusmez, lesin uzerinde kalir
 *
 * Neden degisti: dusen esya bir sure sonra kayboluyordu ve cantasi dolu
 * oyuncu ganimetini kaybediyordu. Les bekler; oyuncu cantasini bosaltip
 * donebilir ve ne dustugunu gorup SECEREK alir.
 *
 * Arayuzu sandikla paylasir (S2C.STORAGE) ama TEK YONLUDUR - lese esya
 * konulmaz.
 * ========================================================================== */
console.log("\n--- les yagmasi ---");

/** Menzilde, olu ve dolu bir les uretir. */
const lesKur = (loot = [{ item: 'meat_raw', qty: 2 }]) => {
  const m = new Mob(MOB.mob_boar, 100, 100);
  m.hp = 0;
  m.ai = 'dead';
  m.corpseLoot = loot.map((l) => ({ ...l }));
  m.lootOwnerId = 7;
  return m;
};
const lesOyuncusu = (karakterId = 7) => ({
  x: 100, y: 100, characterId: karakterId,
  inventory: new Inventory(content),
  session: { gonderilen: [], send(t, p) { this.gonderilen.push({ t, p }); } },
});
const sahneIle = (m) => ({ entities: new Map([[m.id, m]]) });

{
  const m = lesKur();
  const p = lesOyuncusu();
  ok('34. Dolu les yagmalanabilir', canLoot(sahneIle(m), p, m) === true);

  const canli = lesKur(); canli.hp = canli.maxHp;
  ok('35. CANLI mob yagmalanamaz (once oldurmek gerek)',
    canLoot(sahneIle(canli), p, canli) === false);

  const bos = lesKur([]);
  ok('36. Bos les yagmalanamaz', canLoot(sahneIle(bos), p, bos) === false);

  const uzak = lesKur(); uzak.x = 900;
  ok('37. Uzaktaki les yagmalanamaz (sunucu mesafeyi dogruluyor)',
    canLoot(sahneIle(uzak), p, uzak) === false);
}

{
  const m = lesKur();
  const net = corpseNet(m, true);
  ok('38. Les penceresi TEK YONLU (icine esya konulamaz)', net.readOnly === true);
  ok('39. Icindekiler listeleniyor',
    net.slots.length === 1 && net.slots[0].item === 'meat_raw' && net.slots[0].qty === 2,
    JSON.stringify(net.slots));
}

{
  const m = lesKur([{ item: 'meat_raw', qty: 2 }, { item: 'leather', qty: 1 }]);
  const p = lesOyuncusu();
  requestCorpseLoot(sahneIle(m), p, { targetId: m.id, slot: 0, qty: 2 });
  const cantada = p.inventory.slots.filter(Boolean).reduce((a, s) => a + (s.item === 'meat_raw' ? s.qty : 0), 0);
  ok('40. Alinan esya cantaya geciyor', cantada === 2, cantada + ' adet');
  ok('41. Alinan esya lesten dusuyor', m.corpseLoot.length === 1 && m.corpseLoot[0].item === 'leather');

  requestCorpseLoot(sahneIle(m), p, { targetId: m.id, slot: 0, qty: 1 });
  ok('42. Les bosalinca pencere kapaniyor',
    m.corpseLoot.length === 0
    && p.session.gonderilen.some((g) => g.p?.closed === true));
}

/* AKCE CANTAYA GIRMEZ: lesten de dogrudan cuzdana gecer. Canta akceyi
 * reddettigi icin once "yer yok" deyip akceyi leste birakiyordu. */
{
  const m = lesKur([{ item: 'coin', qty: 7 }, { item: 'leather', qty: 1 }]);
  const p = lesOyuncusu();
  p.coins = 10;
  const sahne = { ...sahneIle(m), content };
  requestCorpseLoot(sahne, p, { targetId: m.id, slot: 0, qty: 7 });
  ok('42b. Lesteki akce cuzdana giriyor, lesten dusuyor',
    p.coins === 17 && m.corpseLoot.length === 1 && m.corpseLoot[0].item === 'leather',
    `${p.coins} akce, leste ${JSON.stringify(m.corpseLoot)}`);
  ok('42c. Cuzdana giren akce oyuncuya bildiriliyor',
    p.session.gonderilen.some((g) => g.p?.text === '+7 akçe'));

  const dolu = lesKur([{ item: 'coin', qty: 5 }]);
  const q = lesOyuncusu();
  q.coins = 0;
  for (let i = 0; i < q.inventory.size; i++) q.inventory.slots[i] = { item: 'stone', qty: 1 };
  requestCorpseLoot({ ...sahneIle(dolu), content }, q, { targetId: dolu.id, slot: 0, qty: 3 });
  ok('42d. Canta doluyken de akce alinir; istenen kadari gecer, kalani leste durur',
    q.coins === 3 && dolu.corpseLoot[0]?.qty === 2, `${q.coins} akce, leste ${dolu.corpseLoot[0]?.qty}`);
}

/* ANTI-DUPE: cantaya sigmiyorsa lesten DUSMEMELI. Ters sirada oyuncu
 * esyayi boslugda kaybederdi. */
{
  const m = lesKur([{ item: 'meat_raw', qty: 5 }]);
  const p = lesOyuncusu();
  for (let i = 0; i < p.inventory.size; i++) p.inventory.slots[i] = { item: 'stone', qty: 1 };
  const oncekiAdet = m.corpseLoot[0].qty;
  requestCorpseLoot(sahneIle(m), p, { targetId: m.id, slot: 0, qty: 5 });
  ok('43. Canta doluysa esya leste KALIR (kaybolmaz)',
    m.corpseLoot.length === 1 && m.corpseLoot[0].qty === oncekiAdet,
    m.corpseLoot[0]?.qty + '/' + oncekiAdet);
}

/* Her mob'un olu cizimi olmali - yoksa oldurdugun sey yok olur ve
 * oyuncu ganimetin nerede oldugunu bilemez. */
{
  const cizimsiz = mobs.filter((m) => m.sheet && !m.spriteDead);
  ok('44. Her mobun olu cizimi tanimli', cizimsiz.length === 0,
    cizimsiz.map((m) => m.id).join(', '));

  const eksik = mobs.filter((m) => m.spriteDead)
    .filter((m) => !fs.existsSync(`${ROOT}/assets/sprites/${m.spriteDead}`));
  ok('45. Olu cizimlerin PNG dosyasi diskte', eksik.length === 0,
    eksik.length ? eksik.map((m) => m.spriteDead).join(', ') : mobs.filter((m) => m.spriteDead).length + ' cizim');
}


/* ==========================================================================
 * GANIMET HAKKI ILK VURANIN  (kill steal'e karsi)
 *
 * Oldurucu darbeyi kim indirdiginin degil, kim ILK saldirdiginin hakki.
 * Yoksa birinin yipratip cani bitirdigi canliya son anda vurup ganimeti
 * almak serbest olur; riski ustlenen taraf cezalandirilir.
 *
 * Kayit tutmak yetmezdi - kayit hirsizligi ONLEMEZ, sonradan gorunur
 * kilar. Bu yuzden koruma penceresi boyunca les baskasina KAPALI.
 * ========================================================================== */
console.log("\n--- ganimet hakki ---");

{
  const m = new Mob(MOB.mob_boar, 100, 100);
  m.provoke(11, 1000);          // A ilk vurdu
  m.provoke(22, 2000);          // B sonra vurdu
  m.provoke(22, 3000);
  ok('46. Ilk vuran YALNIZ BIR KERE yazilir', m.firstHitBy === 11, 'firstHitBy=' + m.firstHitBy);
  ok('47. Son vuran ayri tutuluyor (mob kimi kovalayacagini bilsin)',
    m.lastHitBy === 22, 'lastHitBy=' + m.lastHitBy);
}

{
  const simdi = Date.now();
  const m = lesKur();
  m.lootOwnerId = 7;            // hak sahibi
  m.corpseAt = simdi;
  const sahne = { entities: new Map([[m.id, m]]), content: { mobSettings: { lootProtectSec: 120 } } };

  ok('48. Hak sahibi lesi acabiliyor',
    canLoot(sahne, lesOyuncusu(7), m, simdi) === true);
  ok('49. YABANCI koruma suresinde acamiyor (kill steal engellendi)',
    canLoot(sahne, lesOyuncusu(99), m, simdi) === false);
  ok('50. Sure dolunca les herkese aciliyor',
    canLoot(sahne, lesOyuncusu(99), m, simdi + 121000) === true,
    'baglantisi kopan oyuncunun ganimeti kimseye kalmasin diye');
}


/* --- Ganimet sureleri TUTARLI mi ---------------------------------------
 * Ilk surumde koruma 120 sn, lesin omru 45-90 sn idi: koruma lesten hep
 * uzundu, yani "sure dolunca herkese acilir" asamasi HIC yasanmiyordu.
 * Sessizce yanlis calisiyordu - bu yuzden sira burada test ediliyor. */
{
  const L = JSON.parse(fs.readFileSync(`${ROOT}/data/mobs.json`, 'utf8'));
  ok('51. Ganimet sureleri VERIDE (koddan ayarlanmiyor)',
    typeof L.lootProtectSec === 'number' && typeof L.corpseSec === 'number',
    `koruma ${L.lootProtectSec} sn / les ${L.corpseSec} sn`);

  ok('52. Koruma lesin omrunden KISA (yoksa les kimseye acilmaz)',
    L.lootProtectSec < L.corpseSec,
    `${L.lootProtectSec} < ${L.corpseSec}`);

  /* Les respawn'dan uzun yasayamaz: ayni entity yeniden doguyor. */
  const enKisaRespawn = Math.min(...mobs.map((m) => (m.respawnMs ?? 60000) / 1000));
  ok('53. Les omru en kisa respawn suresini asmiyor',
    L.corpseSec <= enKisaRespawn,
    `les ${L.corpseSec} sn / en kisa respawn ${enKisaRespawn} sn`);

  /* Koruma, oldurenin lesi almasina yetecek kadar da olmali. */
  ok('54. Koruma oldurenin lesi almasina yetiyor', L.lootProtectSec >= 15,
    `${L.lootProtectSec} sn`);
}

/* Les KENDI omruyle cozulur - respawn'a bagli degil. */
{
  const L = JSON.parse(fs.readFileSync(`${ROOT}/data/mobs.json`, 'utf8'));
  const s = sahteSahne();
  s.content = { mobSettings: { corpseSec: L.corpseSec } };
  const m = new Mob(MOB.mob_boar, 100, 100);
  m.hp = 0; m.ai = 'dead';
  m.deadUntil = Date.now() + 999999;          // respawn COK uzakta
  m.corpseAt = Date.now() - (L.corpseSec + 1) * 1000;
  m.corpseLoot = [{ item: 'meat_raw', qty: 2 }];
  m.lootOwnerId = 7;
  s.entities.set(m.id, m);

  Scene.prototype._tickDeadMob.call(s, m, Date.now());
  ok('55. Omru dolan lesin ganimeti cozuluyor (respawn beklenmiyor)',
    m.corpseLoot.length === 0 && m.lootOwnerId === null);
  ok('56. Les govdesi respawn saatine kadar yerde kaliyor (bos ama duruyor)',
    m.hp === 0, 'hp=' + m.hp);
}

/* ==========================================================================
 * BLOK T1 - SALDIRININ TEK TUSU VAR
 *
 * Kullanicinin istegi: "hala e ile saldiri var bunu kapat, saldiri sadece
 * space ile olmali."
 *
 * Sebep istemcide degil SUNUCUDAYDI: handleInteract canli bir yaratiga
 * denk gelince attackMob'a dusuyordu. E de, fare tiklamasi da INTERACT
 * yolluyor - yani saldirinin uc ayri yolu vardi.
 * ========================================================================== */
console.log('\n--- saldirinin tek tusu ---');
{
  const actionsSrc = fs.readFileSync(`${ROOT}/server/game/actions.js`, 'utf8');
  const worldSrc = fs.readFileSync(`${ROOT}/client/js/world.js`, 'utf8');
  const mainSrc = fs.readFileSync(`${ROOT}/client/js/main.js`, 'utf8');

  /* handleInteract'in govdesini ayikla ve icinde saldiri var mi bak. */
  const bas = actionsSrc.indexOf('export function handleInteract');
  const govde = actionsSrc.slice(bas, actionsSrc.indexOf('\n}', bas));
  ok('57. Sunucu: etkilesim canli yaratiga SALDIRMIYOR',
    !/attackMob\(/.test(govde), 'handleInteract icinde attackMob yok');
  ok('58. Olu yaratik hala yagmalanabiliyor', /openCorpse\(/.test(govde));

  /* Saldiri hala TEK yerden gidiyor: Bosluk tusu. */
  ok('59. Istemci: saldiri sadece Bosluk tusundan',
    /input\.pressed\('Space'\)[\s\S]{0,400}C2S\.ATTACK/.test(mainSrc));
  ok('60. E tusu ATTACK yollamıyor',
    !/input\.pressed\('KeyE'\)[\s\S]{0,400}C2S\.ATTACK/.test(mainSrc));

  /* Canli yaratik ETKILESIM HEDEFI olmamali: olsaydi HUD "E ile ..." diye
   * soz verir, oyuncu da olmayan bir seyi dener. */
  ok('61. Canli yaratik etkilesim hedefi degil',
    /ENTITY\.MOB && \(e\.s !== 'dead'/.test(worldSrc));
  ok('62. Canli yaratiga TIKLAMAK da saldiri degil',
    /pickEntityAt[\s\S]{0,400}ENTITY\.MOB && e\.s !== 'dead'/.test(mainSrc));
}

/* ==========================================================================
 * BLOK T2 - "COK FAZLA ISTEK" HATASI
 *
 * Belirti: oyuncu anlamsiz sekilde "Cok fazla istek" yiyordu.
 *
 * IKI SEBEP VARDI. Birincisi BLOK P1'de cozuldu: insa paneli acilisi
 * sonsuz istek/cevap dongusune giriyordu. Ikincisi burada: hareket paketi
 * tick basina gidiyor, yani DURAN bir oyuncu bile saniyede 20 mesaj
 * yolluyor - tek bir 60'lik butcede bu, kotanin ucte biri.
 * ========================================================================== */
console.log('\n--- mesaj butcesi ---');
{
  const { CLIENT_INPUT_BUDGET_PER_SEC, CLIENT_ACTION_BUDGET_PER_SEC,
    TICK_RATE, MAX_INPUTS_PER_TICK } = await import('../shared/constants.js');
  const sessionSrc = fs.readFileSync(`${ROOT}/server/net/session.js`, 'utf8');

  /* Mesru hareket hizi = tick hizi. Butce bunun ALTINDA olamaz, yoksa
   * yurumek tek basina hata dogurur. */
  ok('63. Hareket butcesi mesru hizin uzerinde',
    CLIENT_INPUT_BUDGET_PER_SEC > TICK_RATE,
    `${TICK_RATE}/sn yolluyor, butce ${CLIENT_INPUT_BUDGET_PER_SEC}`);
  ok('64. Hareket butcesi sunucunun isleyebilecegini asmiyor',
    CLIENT_INPUT_BUDGET_PER_SEC <= TICK_RATE * MAX_INPUTS_PER_TICK,
    `tavan ${TICK_RATE * MAX_INPUTS_PER_TICK}/sn`);

  /* Eylem kotasi hareketten AYRI olmali - asil duzeltme bu. */
  ok('65. Hareket ve eylem AYRI kotada',
    /inputBudget/.test(sessionSrc) && /actionBudget/.test(sessionSrc)
    && !/CLIENT_MSG_BUDGET_PER_SEC/.test(sessionSrc));

  /* Yurumek eylem kotasindan HIC yemiyor: bir saniye boyunca yuruyen
   * oyuncunun eylem kotasi tam kalmali. */
  const inputSatiri = sessionSrc.slice(sessionSrc.indexOf('m.t === C2S.INPUT'));
  ok('66. Hareket paketi eylem kotasindan dusmuyor',
    /if \(--this\.inputBudget < 0\) return;/.test(inputSatiri.slice(0, 400)));

  /* Sel HATA YOLLAMADAN dusurulmeli: her fazla pakete bir hata cevabi
   * yollamak seli iki katina cikarir. */
  ok('67. Hareket seli sessizce dusuruluyor (hata seli dogurmuyor)',
    /inputBudget < 0\) return;/.test(sessionSrc));

  ok('68. Eylem kotasi insan eli icin yeterli', CLIENT_ACTION_BUDGET_PER_SEC >= 20,
    `${CLIENT_ACTION_BUDGET_PER_SEC}/sn`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
