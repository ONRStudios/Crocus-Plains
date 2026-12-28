/**
 * SIPER: yakin dovus citin, kapali kapinin ve duvarin arkasina ISLEMEZ. Sunucu gerekmez.
 *
 * Canavar vururken yalniz uzakliga bakiliyordu: arazisini citle ceviren oyuncu citin icinde de isiriliyordu.
 * Kural iki yonlu: oyuncu da citin arkasindan kilicla vuramaz (yoksa cit bedava av olurdu). Ok, buyu ve
 * diken ustunden gecer. Agac siper degildir: ince govdenin arkasinda durmak dokunulmazlik vermesin.
 * Gercek Scene, Mob, Player, PlotObject ve handleAttack.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { S2C } from '../shared/protocol.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Mob, Player, PlotObject, ResourceNode } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { handleAttack } from '../server/game/actions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== SIPER: CITIN ARKASI ===\n');

const content = new Content(ROOT), world = new World(content, ROOT, {}), EN = 64;
/** Bos sahne, hep gunduz. duvar: kati karo listesi [x, y]. */
const sahne = (duvar = []) => {
  const katman = (name) => ({ name, type: 'tilelayer', width: EN, height: EN, data: new Array(EN * EN).fill(0) });
  const s = new Scene({ id: 'siper' }, new TiledMap({ type: 'map', width: EN, height: EN, tilewidth: 16, tileheight: 16, tilesets: [], layers: ['zemin', 'collision'].map(katman) }, 'assets/maps/siper.tmj', {}), content, world);
  s.isNight = () => false;
  const asil = s.map.isSolidTile.bind(s.map);
  s.map.isSolidTile = (x, y) => duvar.some(([a, b]) => a === x && b === y) || asil(x, y);
  return s;
};
let no = 0;
const oyuncu = (s, x, y, silah = null, okTuru = null) => {
  const inventory = new Inventory(content), giden = [];
  if (silah) inventory.equip.mainhand = { item: silah, durability: null };
  if (okTuru) { inventory.equip.offhand = { item: okTuru, durability: null }; inventory.add(okTuru, 5); }
  const p = s.addPlayer(new Player({ session: { send: (t, m) => giden.push([t, m]), sendRaw() {} }, inventory, skills: new Skills(content), appearance: {}, character: { id: ++no, player_id: no, name: `Deneme${no}`, x, y, hp: 100, hunger: 100, facing: 'down', coins: 0 } }));
  p.x = x; p.y = y; s._indexChunk(p);
  return Object.assign(p, { giden });
};
const canli = (s, tur, x, y) => Object.assign(s.addEntity(new Mob(content.mobs[tur], x, y)), { nextThinkAt: Infinity });
/** Karoya kurulu yapi (ayak noktasi karonun alt ortasi). */
const yapi = (s, id, tx, ty, state = {}) => s.addEntity(new PlotObject(content.buildable(id), tx * 16 + 8, ty * 16 + 16, { rowId: ++no, plotId: 1, plotKey: 'x', ownerId: 1, ownerName: 'x', state }));
const KAPI = content.buildableList.find((b) => b.kind === 'gate').id;
/** Canavar bir kere vurmayi dener; oyuncunun kaybettigi can. */
const isir = (s, m, p) => { const can = p.hp; m.targetId = p.id; m.ai = 'chase'; m.attackReadyAt = 0; s._mobAttack(m, Date.now(), null); return can - p.hp; };

// Cit (30,30) karosunda: kutusu y 486-496. Kuzeyinde canavar, guneyinde oyuncu, ikisi de cite yapisik
const KUZEY = [488, 485], GUNEY = [488, 505];
for (const [ad, kur, beklenen] of [
  ['arada bir sey yok: vurur', () => {}, true],
  ['arada cit: vuramaz', (s) => yapi(s, 'fence_wood', 30, 30), false],
  ['arada kapali kapi: vuramaz', (s) => yapi(s, KAPI, 30, 30, { open: false }), false],
  ['arada acik kapi: vurur', (s) => yapi(s, KAPI, 30, 30, { open: true }), true],
  ['arada agac: vurur', (s) => s.addEntity(new ResourceNode(content.nodes.tree_oak, 488, 496)), true],
]) {
  const s = sahne(); kur(s);
  const p = oyuncu(s, ...GUNEY), m = canli(s, 'mob_wolf', ...KUZEY), hasar = isir(s, m, p);
  ok(`1. Kurt, ${ad}`, (hasar > 0) === beklenen, `${hasar} can`);
  ok(`1b. ${ad}: bosa giden isirik bekleme suresi yakmaz`, beklenen === (m.attackReadyAt > 0), `${m.attackReadyAt}`);
}
{
  const s = sahne([[30, 30]]), p = oyuncu(s, 499, 494), m = canli(s, 'mob_wolf', 475, 494);
  ok('1c. Haritanin duvari (dolu karo) da siperdir', isir(s, m, p) === 0);
}
{
  // Dikine cit: parcalarin kutulari arasinda 6 px bosluk var, isirik oradan sizmamali
  const s = sahne(); for (let y = 27; y < 34; y++) yapi(s, 'fence_wood', 30, y);
  const sizan = [];
  for (let y = 470; y < 500; y++) { const p = oyuncu(s, 501, y), m = canli(s, 'mob_wolf', 478, y); if (isir(s, m, p) > 0) sizan.push(y); s.removeEntity(p); s.removeEntity(m); }
  ok('1d. Dikine citin parcalari arasindan da isiramaz', sizan.length <= 2, `sizan satir: ${sizan.join(' ') || 'yok'}`);
}
{
  // Ikisi de citin AYNI yaninda ve cite yapisik: siper aralarinda degil
  const s = sahne(); for (let x = 28; x < 33; x++) yapi(s, 'fence_wood', x, 30);
  const kuzey = isir(s, canli(s, 'mob_wolf', 480, 486), oyuncu(s, 500, 486));
  const guney = isir(s, canli(s, 'mob_wolf', 480, 504), oyuncu(s, 500, 504));
  ok('1e. Citin ayni yaninda dovus surer', kuzey > 0 && guney > 0, `kuzey ${kuzey}, guney ${guney}`);
}
{
  const s = sahne(); yapi(s, 'fence_wood', 30, 30);
  const p = oyuncu(s, 488, 540), m = canli(s, 'mob_spitter', 488, 480);
  ok('2. Puskurtenin dikeni citin ustunden gecer', isir(s, m, p) > 0);
}

/* --- oyuncunun vurusu --- */
for (const [ad, silah, okTuru, cit, beklenen] of [
  ['kilic, cit yok', 'sword_copper', null, false, true], ['kilic, arada cit', 'sword_copper', null, true, false], ['bos el, arada cit', null, null, true, false],
  ['yay, arada cit', 'bow_simple', 'arrow_wood', true, true], ['asa, arada cit', 'staff_apprentice', null, true, true],
]) {
  const s = sahne(); if (cit) yapi(s, 'fence_wood', 30, 30);
  const p = oyuncu(s, ...GUNEY, silah, okTuru), m = canli(s, 'mob_wolf', ...KUZEY), can = m.hp;
  handleAttack(s, p, { targetId: m.id });
  const hata = p.giden.find(([t]) => t === S2C.ERROR)?.[1];
  ok(`3. Oyuncu: ${ad} -> ${beklenen ? 'vurur' : 'vuramaz, nedeni yazar'}`,
    (m.hp < can) === beklenen && (beklenen ? !hata : /engel/i.test(hata?.message || '') && p.attackReadyAt <= Date.now()), `can ${can} -> ${m.hp}, ${hata?.message ?? ''}`);
}

/* --- canavar citin dibinde donup kalmaz: ucundan dolanabiliyorsa dolanir --- */
{
  // Oyuncu citin dogu ucunun hemen altinda: iskelet menzilde ama cizgi citin kosesini kesiyor
  const s = sahne(); yapi(s, 'fence_wood', 30, 30);
  const p = oyuncu(s, 503, 500), m = canli(s, 'mob_skeleton', 492, 486), can = p.hp;
  m.targetId = p.id; m.ai = 'chase'; m.attackReadyAt = 0;
  let t = Date.now(), ilk = null; for (let i = 0; i < 20 * 3 && ilk === null; i++) { t += 50; s._mobMove(m, 0.05, t, null); if (p.hp < can) ilk = i; }
  ok('4. Iskelet citin ucundan dolanip vurur', ilk !== null && ilk > 0, `${ilk === null ? 'vuramadi' : `${(ilk / 20).toFixed(1)} sn`}, son yer ${m.x.toFixed(0)},${m.y.toFixed(0)}`);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
