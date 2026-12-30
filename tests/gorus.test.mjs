/**
 * GORUS: canavar oyuncuyu duvarin arkasindan fark etmez; ok, buyu ve diken duvardan gecmez. Sunucu gerekmez.
 *
 * Arayi yalniz isigi TAM kesen harita karosu keser (duvar, bina, sinir kayaligi). Cit, su, agac ve sandik kesmez.
 * Gercek Scene, Mob, Player, handleAttack; zaman tick'le ilerler, zar tohumludur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { S2C } from '../shared/protocol.js';
import { MOB_SIGHT_LOST_MS } from '../shared/constants.js';
import { TiledMap } from '../shared/tiledMap.js';
import { gorusAcik, hasLineOfSight } from '../shared/shadow.js';
import { tileShadowTable } from '../shared/tiles.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Mob, Player, PlotObject, ResourceNode } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { handleAttack } from '../server/game/actions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let simdi = 1e9; Date.now = () => simdi;
let tohum = 1; Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== GORUS: DUVARIN ARKASI ===\n');

const content = new Content(ROOT), world = new World(content, ROOT, {}), EN = 96;
/** Bos sahne, hep gunduz. duvar: isigi kesen dolu karolar; su: dolu ama saydam karolar [x, y]. */
function sahne({ duvar = [], su = [] } = {}) {
  const katman = (name) => ({ name, type: 'tilelayer', width: EN, height: EN, data: new Array(EN * EN).fill(0) });
  const s = new Scene({ id: 'gorus' }, new TiledMap({ type: 'map', width: EN, height: EN, tilewidth: 16, tileheight: 16, tilesets: [], layers: ['zemin', 'collision'].map(katman) }, 'assets/maps/gorus.tmj', {}), content, world);
  s._tickPlayer = () => {}; s.isNight = () => false;
  const dolu = new Set([...duvar, ...su].map(([x, y]) => `${x},${y}`)), asil = s.map.isSolidTile.bind(s.map);
  s.map.isSolidTile = (x, y) => dolu.has(`${x},${y}`) || asil(x, y);
  for (const [x, y] of duvar) s.map.opaque[y * EN + x] = 1;
  return s;
}
const kos = (s, n, her = null) => { for (let i = 0; i < n; i++) { simdi += 50; s.tick(50, simdi); her?.(); } };
let no = 0;
const oyuncu = (s, x, y, silah = null, okTuru = null) => {
  const inventory = new Inventory(content), giden = [];
  if (silah) inventory.equip.mainhand = { item: silah, durability: null };
  if (okTuru) { inventory.equip.offhand = { item: okTuru, durability: null }; inventory.add(okTuru, 5); }
  const p = s.addPlayer(new Player({ session: { send: (t, m) => giden.push([t, m]), sendRaw() {} }, inventory, skills: new Skills(content), appearance: {}, character: { id: ++no, player_id: no, name: `D${no}`, x, y } }));
  p.x = x; p.y = y; s._indexChunk(p);
  return Object.assign(p, { giden });
};
const canli = (s, tur, x, y) => s.addEntity(new Mob(content.mobs[tur], x, y));
const uyusuk = (s, tur, x, y) => Object.assign(canli(s, tur, x, y), { nextThinkAt: Infinity });
/** x karosunda, y 20-76 arasi boydan boya duvar: dolanmak icin cok uzun. */
const PERDE = (x) => Array.from({ length: 57 }, (_, i) => [x, 20 + i]);
const X = 48, SOL = X * 16 - 40, SAG = X * 16 + 56, Y = 48 * 16 + 8;

/* --- 1. cizgi --- */
{
  const s = sahne({ duvar: [...PERDE(X), ...Array.from({ length: 20 }, (_, i) => [10 + i, 60])], su: Array.from({ length: 57 }, (_, i) => [70, 20 + i]) }), m = s.map;
  ok('1.1 Arada duvar varsa gorulmez, duvar yoksa gorulur', !gorusAcik(m, SOL, Y, SAG, Y) && gorusAcik(m, SOL, Y, SOL - 200, Y));
  ok('1.2 Iki yonde de ayni', !gorusAcik(m, SAG, Y, SOL, Y));
  // Duvar satiri 60: ustundekinin ayagi tam 960'ta (karo siniri), altindakininki govdesi sigan en yukari yerde (982)
  ok('1.3 Ayni duvara yaslanan ikisi birbirini gorur (ustunde ve altinda)', gorusAcik(m, 12 * 16, 960, 27 * 16, 960) && gorusAcik(m, 12 * 16, 982.01, 27 * 16, 982.01));
  ok('1.4 Duvarin iki yanindakiler gormez', !gorusAcik(m, 20 * 16, 960, 20 * 16, 984));
  ok('1.5 Su gorusu kesmez', gorusAcik(m, 68 * 16, Y, 74 * 16, Y));
  m.opaque[Math.floor(Y / 16) * EN + 66] = 2;
  ok('1.6 Kismi karo (cit seridi) kesmez', gorusAcik(m, 64 * 16, Y, 68 * 16, Y));
}

/* --- 2. fark etme --- */
const farkEder = (kur, duvar = [], su = []) => {
  const s = sahne({ duvar, su }), p = oyuncu(s, SAG, Y), m = canli(s, 'mob_nightshade', SOL, Y); kur?.(s);
  let gordu = false; kos(s, 30, () => { gordu ||= m.ai === 'chase' && m.targetId === p.id; }); return gordu;
};
{
  ok('2.1 Saldirgan canavar acikta fark eder', farkEder());
  ok('2.2 Duvarin arkasindan fark etmez', !farkEder(null, PERDE(X)));
  ok('2.3 Citin arkasindan fark eder', farkEder((s) => { for (let y = 40; y < 56; y++) s.addEntity(new PlotObject(content.buildable('fence_wood'), X * 16 + 8, y * 16 + 16, { rowId: ++no, plotId: 1, plotKey: 'x', ownerId: 1, ownerName: 'x', state: {} })); }));
  ok('2.4 Suyun karsisindan fark eder', farkEder(null, [], PERDE(X)));
  ok('2.5 Agacin arkasindan fark eder', farkEder((s) => s.addEntity(new ResourceNode(content.nodes.tree_oak, X * 16 + 8, Y + 4))));
  const s = sahne({ duvar: PERDE(X) }), yakin = oyuncu(s, SAG - 20, Y), uzak = oyuncu(s, SOL, Y + 100), m = canli(s, 'mob_nightshade', SOL, Y);
  let hedef = null; kos(s, 30, () => { hedef ??= m.targetId; });
  ok('2.6 Duvarin arkasindaki yakin oyuncuyu atlar, gordugu uzaktakini secer', hedef === uzak.id && hedef !== yakin.id);
}

/* --- 3. izini kaybetme --- */
/** Kovalayan canavarin onunde oyuncu duvarin arkasina gecer: kac ms sonra birakir? Sure son GORDUGU andan sayilir, 0,4-0,7 sn'de bir bakar. */
function birakma(tur, hazirla, sure = 6000) {
  const s = sahne({ duvar: PERDE(X) }), p = oyuncu(s, SOL - 60, Y), m = canli(s, tur, SOL - 20, Y);
  hazirla?.(s, m, p); let kovaladi = false;
  kos(s, 20, () => { p.hp = p.maxHp; kovaladi ||= m.targetId === p.id; });
  m.x = SOL; m.y = Y; p.x = SAG; p.y = Y; s._indexChunk(p); s._indexChunk(m);
  const t0 = simdi; let ms = null, yeniden = false;
  kos(s, sure / 50, () => { p.hp = p.maxHp; if (m.targetId === null) ms ??= simdi - t0; else if (ms !== null) yeniden = true; });
  return { kovaladi, ms, yeniden };
}
{
  const a = birakma('mob_nightshade');
  ok('3.1 Saldirgan canavar goremeyince 2,3-3,8 sn sonra birakir', MOB_SIGHT_LOST_MS === 3000 && a.kovaladi && a.ms >= 2300 && a.ms <= 3800, `${a.ms} ms`);
  const n = birakma('mob_boar', (s, m, p) => m.provoke(p.id, simdi));
  ok('3.2 Vurulan domuz da birakir ve kizginligi surerken yeniden baslamaz', n.kovaladi && n.ms >= 2300 && n.ms <= 3800 && !n.yeniden, `${n.ms} ms, yeniden ${n.yeniden}`);
  const s = sahne({ duvar: PERDE(X) }), p = oyuncu(s, SOL - 60, Y), m = canli(s, 'mob_nightshade', SOL - 20, Y);
  kos(s, 20, () => { p.hp = p.maxHp; });
  let birakti = false;
  for (let i = 0; i < 4; i++) {
    for (const [x, n2] of [[SAG, 40], [SOL - 60, 20]]) { p.x = x; m.x = SOL; m.y = Y; s._indexChunk(p); kos(s, n2, () => { p.hp = p.maxHp; birakti ||= m.targetId === null; }); }
  }
  ok('3.3 2 sn gozden kaybolup yeniden gorunen oyuncuyu birakmaz', !birakti);
}
for (const [ad, tur, basla] of [
  ['yeni gordugunu', 'mob_nightshade', (s, m) => { m.nextThinkAt = 0; kos(s, 1); }],
  ['vurani', 'mob_boar', (s, m, p) => m.provoke(p.id, simdi)],
]) { // Sure kovalamanin basindan sayilir: ilk dusunmeden once saklanan aninda birakilmaz
  const s = sahne({ duvar: PERDE(X) }), p = oyuncu(s, SOL - 60, Y), m = uyusuk(s, tur, SOL, Y); m.gorduAt = 0; basla(s, m, p);
  const basladi = m.targetId === p.id; p.x = SAG; s._indexChunk(p); let birakti = false;
  kos(s, 36, () => { birakti ||= m.targetId !== p.id; });
  ok(`3.5 ${ad} hemen gozden kaybeden canavar 1,8 sn sonra hala pesinde`, basladi && !birakti);
}
{ // 3.4 Suru haberi duvardan gecer, goremeyen es birakir
  const s = sahne({ duvar: PERDE(X) }), p = oyuncu(s, SOL - 60, Y), gozcu = canli(s, 'mob_wolf', SOL - 20, Y), es = canli(s, 'mob_wolf', SAG - 28, Y);
  es.nextThinkAt = Infinity; let haber = false, t0 = null, ms = null;
  kos(s, 120, () => { p.hp = p.maxHp; if (es.targetId === p.id && !haber) { haber = true; t0 = simdi; } if (haber && es.targetId === null) ms ??= simdi - t0; });
  ok('3.4 Surunun duvar arkasindaki esi haberi alir, 2,3-3,8 sn sonra birakir', haber && gozcu.targetId === p.id && ms >= 2300 && ms <= 3800, `haber ${haber}, ${ms} ms`);
}

/* --- 4. menzilli canavar --- */
{
  const s = sahne({ duvar: PERDE(X) }), p = oyuncu(s, X * 16 + 30, Y), m = uyusuk(s, 'mob_spitter', X * 16 - 30, Y), can = p.hp;
  Object.assign(m, { ai: 'chase', targetId: p.id, attackReadyAt: 0 }); s._mobAttack(m, simdi, null);
  ok('4.1 Puskurten duvarin arkasina atamaz, bekleme suresi yanmaz', p.hp === can && m.attackReadyAt === 0, `${can - p.hp} can`);
  p.x = m.x - 60; s._mobAttack(m, simdi, null);
  ok('4.2 Gordugune atar', p.hp < can);
}
{ // Yurumesi sinanir; duz gittigi icin her duvari dolanamaz, o zaman 3 sn sonra birakir
  const s = sahne({ duvar: [[X, 48]] }), p = oyuncu(s, X * 16 + 40, Y + 6), m = uyusuk(s, 'mob_spitter', X * 16 - 24, Y + 6), can = p.hp;
  Object.assign(m, { ai: 'chase', targetId: p.id, attackReadyAt: 0 }); const y0 = m.y, x0 = m.x;
  let yurudu = false; for (let i = 0; i < 10; i++) { simdi += 50; s._mobMove(m, 0.05, simdi, null); yurudu ||= m.x !== x0 || m.y !== y0; }
  ok('4.3 Goremeyince menzilde olsa da durmaz, yurur', yurudu && p.hp === can, `${m.x.toFixed(0)},${m.y.toFixed(0)}`);
}

/* --- 5. oyuncunun yayi ve asasi --- */
for (const [ad, silah, okTuru] of [['yay', 'bow_simple', 'arrow_wood'], ['asa', 'staff_apprentice', null]]) {
  for (const [nerede, secenek, beklenen] of [['duvarin arkasina', { duvar: PERDE(X) }, false], ['suyun karsisina', { su: PERDE(X) }, true], ['acikta', {}, true]]) {
    const s = sahne(secenek), p = oyuncu(s, SOL, Y, silah, okTuru), m = uyusuk(s, 'mob_wolf', SAG, Y), can = m.hp;
    const oklar = () => p.inventory.slots.reduce((n, x) => n + (x?.item === okTuru ? x.qty : 0), 0) + (p.inventory.equip.offhand ? 1 : 0), once = okTuru ? oklar() : 0;
    handleAttack(s, p, { targetId: m.id });
    const hata = p.giden.find(([t]) => t === S2C.ERROR)?.[1]?.message ?? '', harcanan = okTuru ? once - oklar() : 0;
    ok(`5. ${ad}, ${nerede}: ${beklenen ? 'vurur' : 'vuramaz, nedenini yazar, ok ve sure harcanmaz'}`,
      (m.hp < can) === beklenen && (beklenen ? !hata && harcanan === (okTuru ? 1 : 0) : hata === 'Arada engel var.' && harcanan === 0 && !(p.attackReadyAt > simdi)), `can ${can} -> ${m.hp}, ok ${harcanan}, "${hata}"`);
  }
}

/* --- 6. isik ile gorus ayri bayrak: kaya yuzu isigi gecirir, gorusu keser --- */
{
  const W = 12, H = 6, TURLER = ['duvar', 'kaya_yuzu', 'su', 'alcak'];
  const data = new Array(W * H).fill(0); // sutun 2, 4, 6, 8: yukaridaki siraya gore
  for (let y = 0; y < H; y++) TURLER.forEach((_, i) => { data[y * W + 2 + 2 * i] = 1 + i; });
  const source = '../tilesets/engel.tsj';
  const m = new TiledMap({ type: 'map', width: W, height: H, tilewidth: 16, tileheight: 16, tilesets: [{ firstgid: 1, source }],
    layers: [{ name: 'collision_oto', type: 'tilelayer', data, properties: [{ name: 'collision', type: 'bool', value: true }] }] },
  'assets/maps/x.tmj', { tilesetDefs: { [source]: { name: 'engel', tilecount: 4, tiles: TURLER.map((type, id) => ({ id, type })) } } });
  const sutunlar = [2, 4, 6, 8], hepsi = (x, fn) => Array.from({ length: H }, (_, y) => fn(x, y));
  const bayrak = (fn) => sutunlar.map((x) => { const d = new Set(hepsi(x, fn)); return d.size === 1 ? [...d][0] : 'karisik'; }).join();
  ok('6.1 isOpaqueTile: yalniz duvar', bayrak((x, y) => m.isOpaqueTile(x, y)) === 'true,false,false,false', bayrak((x, y) => m.isOpaqueTile(x, y)));
  ok('6.2 gorusKeser: duvar ve kaya yuzu', bayrak((x, y) => m.gorusKeser(x, y)) === 'true,true,false,false', bayrak((x, y) => m.gorusKeser(x, y)));
  ok('6.3 Dordu de kati', bayrak((x, y) => m.isSolidTile(x, y)) === 'true,true,true,true');
  ok('6.4 Harita disi gorusu keser, bos karo kesmez', m.gorusKeser(-1, 0) && m.gorusKeser(0, H) && !m.gorusKeser(0, 0));
  const orta = (x) => x * 16 + 8, gorur = (x) => gorusAcik(m, orta(x - 1), 40, orta(x + 1), 40);
  ok('6.5 gorusAcik: kaya yuzunun iki yani gormez, su ve alcakta gorur', !gorur(4) && gorur(6) && gorur(8));
  ok('6.6 Hedefin kendi karosu sayilmaz', gorusAcik(m, orta(3), 40, orta(4), 40));
  ok('6.7 Isik kaya yuzunden gecer, duvardan gecmez',
    hasLineOfSight(orta(3), 40, orta(5), 40, { tile: (x, y) => m.isOpaqueTile(x, y), rects: [] })
    && !hasLineOfSight(orta(1), 40, orta(3), 40, { tile: (x, y) => m.isOpaqueTile(x, y), rects: [] }));
}
{ // Var olan haritalarda iki bayrak ayni. ic_engel kullananlar (magara) bunu bilerek ayirir.
  const golge = tileShadowTable(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tile_shadows.json'), 'utf8')));
  const dosyalar = ['assets/maps', 'assets/maps/yer'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.tmj')).map((f) => `${d}/${f}`));
  let bakilan = 0, keskin = 0; const farkli = [];
  const uyar = console.warn; console.warn = () => {}; // yer haritalarinda collision katmani yok
  for (const rel of dosyalar) {
    const json = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    if (json.tilesets.some((t) => /ic_engel/.test(t.source || ''))) continue;
    const m = new TiledMap(json, rel, { tileShadows: golge, tilesetDefs: readTilesetDefs(json, path.join(ROOT, rel)) });
    bakilan++; let fark = 0;
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
      const k = m.gorusKeser(x, y);
      if (k) keskin++;
      if (k !== m.isOpaqueTile(x, y)) fark++;
    }
    if (fark) farkli.push(`${rel}: ${fark}`);
  }
  console.warn = uyar;
  ok('6.8 Var olan haritalarda gorusKeser === isOpaqueTile', bakilan > 40 && keskin > 0 && !farkli.length, `${bakilan} harita ${farkli.join(', ')}`);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
