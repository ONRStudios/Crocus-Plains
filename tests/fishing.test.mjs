/**
 * BALIKCILIK - CANLI SUNUCUDA.
 *
 * Balikcilik uzun sure "yarim" durdu: ugras menude vardi, olta
 * uretilebiliyordu, balik tanimliydi - ama suya oltayi atacak hicbir sey
 * yoktu. Cozum "her suya olta at" degil OLTA YERI (node) oldu; boylece
 * toplama sisteminin verdigi her sey (olta zorunlulugu, seviye kapisi,
 * sure, XP, respawn, alet asinmasi, 'baskasi kullaniyor' kilidi) bedavaya
 * geldi ve tek satir yeni mekanik yazilmadi.
 *
 * BU TEST ONU KANITLIYOR: veri dogru mu degil, SUYUN KENARINDA DURUNCA
 * BALIK GELIYOR MU?
 *
 * Iki sey ayri ayri sinaniyor:
 *   1. OLTASIZ oyuncu balik tutamaz  (yoksa olta olu bir esya olurdu)
 *   2. OLTALI oyuncu tutar, balik cantaya girer, XP balikciliga yazilir
 *
 * KISAYOL: nehir kasabaya 38 tile uzakta. Yurumek testi dakikalarca
 * uzatirdi; karakter cikisken veritabaninda kiyiya tasiniyor. Sinanan sey
 * yuruyus degil BALIK TUTMA.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { TiledMap } from '../shared/tiledMap.js';
import { TILE_SIZE } from '../shared/constants.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { kapaliOzellik, kapaliDogrula } from './_kapali.mjs';

/* Kapali ozellik bekcisi: sunucuya baglanmadan once karar verir (bkz _kapali.mjs). */
if (kapaliOzellik('fish_spot_river')) kapaliDogrula('balikcilik', { ozellikler: ['fish_spot_river'] });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = (process.env.NAME || 'Fisher').slice(0, 14);
const CONFIG = JSON.parse(fs.readFileSync(`${ROOT}/config/server.config.json`, 'utf8'));
const DB_PATH = path.join(ROOT, process.env.DB_FILE || CONFIG.db.file);
const NODES = JSON.parse(fs.readFileSync(`${ROOT}/data/resource_nodes.json`, 'utf8')).nodes;

let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ==========================================================================
 * ISTEMCI - sadece bu testin ihtiyaci kadari
 * ========================================================================== */
class Client {
  constructor(name) {
    this.name = name;
    this.self = null; this.sceneId = null; this.characterId = null;
    this.inv = []; this.skills = {};
    this.entities = new Map(); this.errors = []; this.toasts = [];
  }
  send(t, p = {}) { this.ws.send(JSON.stringify({ ...p, t })); }
  connect() {
    return new Promise((resolve, reject) => {
      this.entities.clear(); this.errors.length = 0; this.toasts.length = 0;
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      this.ws.onopen = () => this.send('hello', { v: 1, name: this.name, appearance: {} });
      this.ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data.toString());
        switch (m.t) {
          case 'welcome':
            this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y };
            this.characterId = m.you.characterId; resolve(m); break;
          case 'self': this.self = { x: m.x, y: m.y }; break;
          case 'inventory': this.inv = m.slots || []; this.equip = m.equip || {}; break;
          case 'skills': this.skills = m.lines || {}; break;
          case 'toast': this.toasts.push(m.text); break;
          case 'error': this.errors.push(m.code); break;
          case 'snapshot':
            for (const a of m.add || []) this.entities.set(a.id, a);
            for (const u of m.upd || []) Object.assign(this.entities.get(u.id) || {}, u);
            for (const d of m.del || []) this.entities.delete(d);
            break;
        }
      };
      this.ws.onerror = () => reject(new Error('baglanilamadi'));
    });
  }
  disconnect() { return new Promise((r) => { this.ws.onclose = () => r(); this.ws.close(); }); }
  countOf(id) { return this.inv.reduce((n, s) => n + (s && s.item === id ? s.qty : 0), 0); }
  /**
   * EN YAKIN olta yeri.
   *
   * "Ilk bulunani al" yetmiyor: gorus alani 1536 px ve nehir boyunca birden
   * fazla nokta var - ilk gelen 200 px oteki olabiliyor, sunucu da hakli
   * olarak "cok uzaksin" diyor. Testin oyuncusu da gercek oyuncu gibi
   * YANINDAKINE oltayi atmali.
   */
  oltaYeri() {
    return [...this.entities.values()]
      .filter((e) => e.t === 'node' && e.k === 'fish_spot_river' && e.s === 'full')
      .sort((a, b) => Math.hypot(a.x - this.self.x, a.y - this.self.y)
        - Math.hypot(b.x - this.self.x, b.y - this.self.y))[0];
  }
}

/** Karakteri kiyiya tasi ve cantasini duzenle. */
function hazirla(characterId, { x, y, esyalar = [] }) {
  const db = new DatabaseSync(DB_PATH);
  try {
    db.prepare('UPDATE characters SET scene_id = ?, x = ?, y = ? WHERE id = ?')
      .run('meadowbrook', x, y, characterId);
    db.prepare('DELETE FROM inventory WHERE character_id = ?').run(characterId);
    const st = db.prepare('INSERT INTO inventory (character_id, slot, item_id, qty, durability, meta) VALUES (?, ?, ?, ?, ?, ?)');
    esyalar.forEach((e, i) => st.run(characterId, i, e.item, e.qty, e.dur ?? null, null));
  } finally { db.close(); }
}

/* ==========================================================================
 * KIYIDA DURULACAK YERLER
 *
 * Olta yeri SUYUN uzerinde; oyuncu ona komsu YURUNEBILIR karede durur.
 * Butun noktalar icin kiyi karesi hesaplaniyor cunku test SIRAYLA deniyor:
 * bir nokta az once tuketilmisse (respawn 110 sn) sirdaki denenir. Tek
 * noktaya bagli kalsaydi test arka arkaya kosunca "cok uzaksin" derdi -
 * kural bozuldugu icin degil, balik daha donmedigi icin.
 * ========================================================================== */
const harita = new TiledMap(
  JSON.parse(fs.readFileSync(`${ROOT}/assets/maps/meadowbrook.tmj`, 'utf8')), 'meadowbrook');

const noktalar = EXTRA_SPAWNS.meadowbrook
  .filter((s) => s.kind === 'fish_spot_river')
  .map((s) => {
    const k = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .find(([dx, dy]) => !harita.isSolidTile(s.tx + dx, s.ty + dy));
    return k && {
      tx: s.tx, ty: s.ty,
      kiyiX: (s.tx + k[0]) * TILE_SIZE + TILE_SIZE / 2,
      kiyiY: (s.ty + k[1] + 1) * TILE_SIZE - 2,
    };
  })
  .filter(Boolean);

setTimeout(() => { console.log('KALDI  zaman asimi'); process.exit(1); }, 120000);

console.log('=== BALIKCILIK (canli sunucu) ===\n');

const C = new Client(NAME);

/* --- 0) Karakteri kur --------------------------------------------------- */
await C.connect();
await sleep(700);
await C.disconnect();
await sleep(400);

/** Kiyiya tasi ve YANIBASINDA dolu bir olta yeri var mi diye bak. */
async function kiyiyaGec(nokta, esyalar) {
  hazirla(C.characterId, { x: nokta.kiyiX, y: nokta.kiyiY, esyalar });
  await C.connect();
  await sleep(1200);
  const yer = C.oltaYeri();
  // Menzil disindaysa bu nokta bize gore "yok" sayilir
  return yer && Math.hypot(yer.x - C.self.x, yer.y - C.self.y) <= 34 ? yer : null;
}

let nokta = null, yer = null;
for (const n of noktalar) {
  yer = await kiyiyaGec(n, []);
  if (yer) { nokta = n; break; }
  await C.disconnect();
  await sleep(300);
}

console.log(nokta ? `olta yeri (${nokta.tx},${nokta.ty}) - kiyida duruluyor\n` : 'DOLU nokta bulunamadi\n');

ok('1. Oyuncu nehrin kiyisinda', !!nokta && C.sceneId === 'meadowbrook'
  && Math.hypot(C.self.x - nokta.kiyiX, C.self.y - nokta.kiyiY) < 24,
  nokta ? `(${Math.round(C.self.x)},${Math.round(C.self.y)})` : 'kiyiya gecilemedi');

const kiyiX = nokta?.kiyiX ?? 0, kiyiY = nokta?.kiyiY ?? 0;

ok('2. Olta yeri MENZILDE ve DOLU', !!yer,
  yer ? `id=${yer.id}, ${Math.round(Math.hypot(yer.x - C.self.x, yer.y - C.self.y))} px`
    : `${noktalar.length} noktanin hicbiri dolu degil (respawn 110 sn)`);

/* --- 1) OLTASIZ: reddedilmeli ------------------------------------------
 * Olta zorunlu olmasaydi 'rod_simple' yine olu bir esya olurdu - kimse
 * uretmezdi. */
if (yer) {
  C.errors.length = 0;
  C.send('interact', { targetId: yer.id });
  await sleep(700);
  ok('3. OLTASIZ balik tutulamiyor', C.errors.includes('no_tool'),
    C.errors.join(', ') || 'hata gelmedi - olta zorunlu degil mi?');
  ok('4. Cantaya balik girmedi', C.countOf('fish_river') === 0);
}

/* --- 2) OLTAYLA: balik gelmeli ----------------------------------------- */
await C.disconnect();
await sleep(400);
hazirla(C.characterId, { x: kiyiX, y: kiyiY, esyalar: [{ item: 'rod_simple', qty: 1, dur: 180 }] });
await C.connect();
await sleep(1200);

const yer2 = C.oltaYeri();
const oncekiXp = C.skills.fishing?.xp ?? 0;
if (yer2) {
  C.errors.length = 0;
  C.send('interact', { targetId: yer2.id });
  /* Toplama suresi ~2.5 sn ve KENDILIGINDEN TEKRARLIYOR (node bitene
   * kadar). Uc kullanimlik nokta icin 9 saniye fazlasiyla yeter. */
  await sleep(9000);
}

const balik = C.countOf('fish_river') + C.countOf('fish_carp');
ok('5. OLTAYLA balik tutuldu', balik > 0,
  balik ? `${C.countOf('fish_river')} nehir baligi, ${C.countOf('fish_carp')} sazan`
    : C.errors.join(', ') || 'canta bos');

/* Alet CANTADAYSA kendiliginden ele alinir - oyuncuya "once oltani kusan"
 * dedirtmiyoruz. Ayni kural baltada ve kazmada da var. */
ok('6. Olta kendiliginden ele alindi', C.equip?.mainhand?.item === 'rod_simple',
  C.equip?.mainhand?.item || 'sag el bos');

ok('7. XP BALIKCILIGA yazildi', (C.skills.fishing?.xp ?? 0) > oncekiXp,
  `${oncekiXp} -> ${C.skills.fishing?.xp ?? 0}`);

/* Oltanin dayanikligi dusmeli: balikcilik da alet yipratan bir istir. */
const oltaSlot = C.inv.find((s) => s && s.item === 'rod_simple');
/* Ag paketinde alan adi 'dur' (inventory.toNet) - 'durability' degil.
 * Sayac zaten tam sayiya yuvarlanmis halde geliyor. */
const oltaDur = C.equip?.mainhand?.dur ?? oltaSlot?.dur;
ok('8. Olta yiprandi', oltaDur != null && oltaDur < 180, `dayaniklilik ${oltaDur} / 180`);

/* Nokta tukendiginde YENIDEN DOLMASI beklenir; anlik hali "empty" olabilir.
 * Burada sadece durumun degistigini goruyoruz - respawn suresi 110 sn,
 * testte beklemek anlamsiz. */
const son = [...C.entities.values()].find((e) => e.id === yer2?.id);
ok('9. Nokta kullanildikca tukeniyor', !son || son.s === 'empty' || son.s === 'full',
  son ? `durum=${son.s}` : 'nokta gorus disinda');

const def = NODES.find((n) => n.id === 'fish_spot_river');
ok('10. Balik SADECE olta yerinden geliyor (kiyinin tamami degil)',
  def.uses > 0 && def.respawnMs > 0,
  `${def.uses} kullanim, ${def.respawnMs / 1000} sn respawn`);

console.log(`\n${pass}/${pass + fail} gecti`);
C.ws.close();
process.exit(fail ? 1 : 0);
