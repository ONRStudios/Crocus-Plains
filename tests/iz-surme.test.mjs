/**
 * IZ SURME VE EVE DONUS (tasarim 7.3): kovalayan canavar duz gidemezse oyuncunun izinden, donen canavar kendi
 * izinden yurur; ulasamazsa birakir; donus tikanirsa engellere bakmadan eve yurur. Sunucu gerekmez: gercek
 * Scene, Mob, Player, handleAttack. Zaman tick'le ilerler, zar tohumludur.
 */
import './_sahte-dom.mjs';
import path from 'node:path';

import {
  CANAVAR_IZ_ARALIK, ESTEN_UZAKLIK, IZ_NOKTA, MOB_CHASE_SPEED_MAX, MOB_DONUS_TIKALI_MS, MOB_DONUS_TOPLAM_MS,
  MOB_RETURN_SPEED, MOB_ULASAMAMA_MS, OYUNCU_IZ_ARALIK, PLAYER_HITBOX, PLAYER_SPEED,
} from '../shared/constants.js';
import { applyInput, footRect } from '../shared/movement.js';
import { ERR, S2C } from '../shared/protocol.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Mob, Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { handleAttack } from '../server/game/actions.js';
import { canLoot } from '../server/game/corpse.js';
import { duzYol, izSil, izYaz, sonrakiNokta, ulasamiyor } from '../server/game/izSurme.js';
import { gotur } from '../server/game/uyanma.js';
import { korumaBitir, varis } from '../server/game/varis.js';
import { izgara, yolBul } from './_yol.mjs';

const { ClientWorld } = await import('../client/js/world.js');
const { LocalPlayer } = await import('../client/js/localPlayer.js');
const { Data } = await import('../client/js/assets.js');

const ROOT = path.resolve(import.meta.dirname, '..');
let simdi = 1e9; Date.now = () => simdi;
let tohum = 1; Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== IZ SURME VE EVE DONUS ===\n');

const content = new Content(ROOT), world = new World(content, ROOT, {});
const uzaklik = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const {
  mob_wolf: KURT, mob_nightshade: GOLGE, mob_boar: DOMUZ, mob_spitter: PUSKURTEN, mob_slime: BALCIK, mob_crow: KARGA,
} = content.mobs;

/**
 * Yazi haritasindan sahne, hep gunduz. '#' kaya (gorusu de keser), 'o' dikit, '~' su (kati ama saydam);
 * baska harf ve rakam yalniz isaret: yer.A = karonun ayak noktasi.
 */
function kur(satirlar) {
  const en = Math.max(...satirlar.map((r) => r.length)), boy = satirlar.length;
  const katman = (name) => ({ name, type: 'tilelayer', width: en, height: boy, data: new Array(en * boy).fill(0) });
  const harita = new TiledMap({
    type: 'map', width: en, height: boy, tilewidth: 16, tileheight: 16, tilesets: [], layers: ['zemin', 'collision'].map(katman),
  }, 'assets/maps/iz.tmj', {});
  const yer = {};
  satirlar.forEach((satir, y) => [...satir].forEach((c, x) => {
    if ('#o~'.includes(c)) harita.collision[y * en + x] = 1;
    else if (c !== '.') yer[c] = { x: x * 16 + 8, y: y * 16 + 12 };
    if (c === '#') harita.opaque[y * en + x] = 1;
  }));
  const s = elleYurut(new Scene({ id: 'iz' }, harita, content, world));
  s.isNight = () => false;
  return { s, yer };
}
/** Oyuncuyu test yurutur (p.adim); izini gercek kod yazar. */
function elleYurut(s) {
  s._tickPlayer = (p, dt) => { p.adim?.(dt / 1000); s._indexChunk(p); izYaz(p); if (p.izsiz) izSil(p); };
  return s;
}
const ACIK = (en, boy) => Array.from({ length: boy }, () => '.'.repeat(en));
const kos = (s, sn, her = null) => {
  for (let i = 0; i < Math.round(sn * 20); i++) { simdi += 50; s.tick(50, simdi); if (her?.(i) === false) return i / 20; }
  return sn;
};

let no = 0;
function oyuncu(s, { x, y }, silah = null, okTuru = null) {
  const inventory = new Inventory(content), giden = [];
  if (silah) inventory.equip.mainhand = { item: silah, durability: null };
  if (okTuru) { inventory.equip.offhand = { item: okTuru, durability: null }; inventory.add(okTuru, 200); }
  const session = { send: (t, m) => giden.push([t, m]), sendRaw() {} };
  const character = { id: ++no, player_id: no, name: `D${no}`, x, y };
  const p = new Player({ session, inventory, skills: new Skills(content), appearance: {}, character });
  s.addPlayer(p);
  return Object.assign(p, { giden });
}
const canli = (s, def, { x, y }) => s.addEntity(new Mob(def, x, y));
const uyusuk = (s, def, yer) => Object.assign(canli(s, def, yer), { nextThinkAt: Infinity });
const kovalat = (m, p) => m.provoke(p.id, simdi);

/** Oyuncu noktalardan sirayla gecer, sonuncuda durur. */
function yuru(p, noktalar, hiz = PLAYER_SPEED) {
  const kalan = [...noktalar];
  p.adim = (dt) => {
    let yol = hiz * dt;
    while (yol > 0 && kalan.length) {
      const [h] = kalan, d = uzaklik(p, h);
      if (d <= yol) { p.x = h.x; p.y = h.y; yol -= d; kalan.shift(); }
      else { p.x += (h.x - p.x) / d * yol; p.y += (h.y - p.y) / d * yol; yol = 0; }
    }
  };
  return { bitti: () => !kalan.length };
}
const kati = (s, m) => s.collider.blocked(...footRect(m.x, m.y, m.def.collision), m.id, true);

/* --- izler --- */
{
  const { s } = kur(ACIK(80, 10));
  const p = oyuncu(s, { x: 40, y: 80 });
  yuru(p, [{ x: 1200, y: 80 }]);
  kos(s, 1);
  const aralik = p.iz.slice(1).map((n, i) => uzaklik(n, p.iz[i]));
  ok('0.1 Oyuncu gectigi yeri 16 px\'te bir yazar',
    OYUNCU_IZ_ARALIK === 16 && p.iz.length === 4 && p.iz[0].x < 45 && aralik.every((a) => a >= 16 && a < 20),
    aralik.map((a) => a.toFixed(1)).join(' '));
  kos(s, 14);
  ok('0.2 Son 40 nokta kalir, en eskisi atilir',
    IZ_NOKTA === 40 && p.iz.length === 40 && p.iz[0].x > 40 + 100 && uzaklik(p.iz.at(-1), p) < 16,
    `${p.iz.length} nokta`);
  izSil(p);
  ok('0.3 izSil bosaltir', p.iz.length === 0);
  izYaz({ x: 1, y: 1 });
  ok('0.4 izi olmayan oyuncu hata vermez', true);
}
{
  const { s } = kur(ACIK(150, 6));
  const p = oyuncu(s, { x: 100, y: 48 });
  const m = canli(s, { ...GOLGE, leashRange: 1e5, aggroRange: 1e4 }, { x: 40, y: 48 });
  yuru(p, [{ x: 2300, y: 48 }], 48);
  kos(s, 3);
  const aralik = m.iz.slice(1).map((n, i) => uzaklik(n, m.iz[i]));
  ok('0.5 Kovalayan canavar 24 px\'te bir yazar, ilki evi',
    CANAVAR_IZ_ARALIK === 24 && m.iz[0].x === 40 && m.iz[0].y === 48 && aralik.length >= 4
      && aralik.every((a) => a >= 24 && a < 28),
    aralik.map((a) => a.toFixed(1)).join(' '));
  kos(s, 30);
  ok('0.6 En cok 40 nokta, evi hic atilmaz',
    m.iz.length === 40 && m.iz[0].x === 40 && m.iz[1].x > 200,
    `${m.iz.length} nokta, ikincisi ${m.iz[1]?.x.toFixed(0)}`);
}
{ // Gercek _tickPlayer da yazar
  const { s } = kur(ACIK(40, 10));
  delete s._tickPlayer;
  const p = oyuncu(s, { x: 40, y: 80 });
  for (let i = 0; i < 20; i++) { p.inputQueue.push({ seq: i, dt: 50, right: true }); kos(s, 0.05); }
  ok('0.7 Sahnenin kendi tick\'i oyuncunun izini yazar', p.x > 95 && p.iz.length === 4, `${p.x.toFixed(0)} px, ${p.iz.length} nokta`);
}

/* --- 4.1 takilma --- */
const KORIDOR = [
  '############',
  '#..........#',
  '#..C.P...1.#',
  '#######....#',
  ...Array(11).fill('########...#'),
  '########.2.#',
  '############'];
const DIKIT = [
  ...Array(3).fill('....................'),
  '....P......1........',
  '.......ooo..........',
  '....C..ooo.2........',
  '.......ooo..........',
  ...Array(3).fill('....................')];
for (const [ad, duzen] of [['L koridor', KORIDOR], ['3x3 dikit', DIKIT]]) {
  for (const def of [GOLGE, KURT, DOMUZ]) {
    const dene = (izsiz) => {
      const { s, yer } = kur(duzen), p = oyuncu(s, yer.P), m = uyusuk(s, { ...def, aggroRange: 1e3, leashRange: 1e4 }, yer.C);
      Object.assign(p, { izsiz });
      const yol = yuru(p, [yer[1], yer[2]]);
      kos(s, 6, () => !yol.bitti());               // oyuncu engelin arkasina gecti; canavar simdi basliyor
      kovalat(m, p);
      let sure = null;
      kos(s, 15, (i) => { p.hp = p.maxHp; if (uzaklik(m, p) <= m.attackRange()) { sure = i / 20; return false; } });
      return sure;
    };
    const izli = dene(false), izsiz = dene(true);
    ok(`4.1 ${ad}, ${def.name}: 15 sn icinde vurus menziline girer; iz bosaltilinca giremez`,
      izli !== null && izsiz === null,
      `izli ${izli} sn, izsiz ${izsiz}`);
  }
}
{ // Canavarin izi: evine donen, geldigi yoldan doner
  const dene = (izsiz) => {
    const { s, yer } = kur(DIKIT), m = uyusuk(s, GOLGE, yer.C);
    oyuncu(s, { x: 300, y: 20 }).down = true;
    Object.assign(m, { ...yer[2], ai: 'return' });
    if (!izsiz) m.iz.push({ ...yer.P }, { ...yer[1] });
    s._indexChunk(m);
    let sure = null, duvar = false;
    kos(s, 15, (i) => { duvar ||= m.engelsiz; if (m.ai !== 'return') { sure = i / 20; return false; } });
    return { sure, duvar };
  };
  const izli = dene(false), izsiz = dene(true);
  ok('4.1b Donen canavar kendi iziyle engelin cevresinden evine varir; izi yoksa takilir, engelsiz yurur',
    izli.sure !== null && !izli.duvar && izsiz.duvar,
    `izli ${izli.sure} sn, izsiz ${izsiz.sure} sn`);
}
{ // Citin dibinde: gerisi 14 px'ten kisa diye arada siper varken yol acik sayilmaz
  const { s, yer } = kur(['..........', '..........', '....C.....', '..oooo....', '....P.....', '..........', '..........']);
  const m = uyusuk(s, GOLGE, { x: yer.C.x, y: yer.C.y + 3 }), p = oyuncu(s, { x: yer.P.x, y: yer.P.y - 5.9 });
  ok('4.1c Ince duvarin iki yani duz yol degildir',
    !duzYol(s, m, p.x, p.y) && duzYol(s, m, m.x + 60, m.y),
    `${uzaklik(m, p).toFixed(0)} px`);
}

{ // Oyuncu koseyi siyirip gecti: genis govde onun bastigi yere sigmaz ama yanindan gecer
  const BOS = Array(5).fill('............'), KOSE = [...BOS, '....########', ...BOS];
  const AYI = { ...DOMUZ, collision: { w: 26, h: 14 }, aggroRange: 1e3, leashRange: 1e4 };
  const sonuc = [];
  for (let kayma = 0; kayma < 16; kayma += 3) for (const tersi of [false, true]) {
    const { s } = kur(tersi ? KOSE.map((r) => [...r].reverse().join('')) : KOSE), X = (x) => (tersi ? 192 - x : x);
    const p = oyuncu(s, { x: X(120), y: 130 + kayma }), m = uyusuk(s, AYI, { x: X(150), y: 150 });
    const yol = yuru(p, [{ x: X(56), y: 130 + kayma }, { x: X(56), y: 60 }, { x: X(150), y: 60 }]);
    kos(s, 8, () => !yol.bitti()); kovalat(m, p); m.nextThinkAt = Infinity; let sure = null;
    kos(s, 15, (i) => { p.hp = p.maxHp; if (uzaklik(m, p) <= m.attackRange()) { sure = i / 20; return false; } });
    sonuc.push(sure);
  }
  ok('4.1d Genis canavar oyuncunun siyirdigi koseden gecer', sonuc.every((t) => t !== null), sonuc.join(' '));
}

/* --- 4.2 tam yon ve hiz --- */
{
  const hizlar = [];
  for (const def of [KURT, PUSKURTEN, { ...KURT, speed: 200 }]) for (const aci of [0, 22, 45, 70, 90, 200]) {
    const { s } = kur(ACIK(80, 80)), a = aci * Math.PI / 180;
    const m = uyusuk(s, { ...def, aggroRange: 1e4, leashRange: 1e4 }, { x: 640, y: 640 });
    const p = oyuncu(s, { x: 640 + Math.cos(a) * 400, y: 640 + Math.sin(a) * 400 });
    kovalat(m, p); m.nextThinkAt = Infinity; kos(s, 1);
    const gidilen = Math.hypot(m.x - 640, m.y - 640), sapma = Math.abs((m.x - 640) * Math.sin(a) - (m.y - 640) * Math.cos(a));
    hizlar.push({ ad: `${def.speed}/${aci}`, oran: gidilen / s._chaseSpeed(m), sapma });
  }
  ok('4.2a Her yonde 1 sn\'lik yol kovalama hizi kadar (+-%2), dogrultudan sapmaz',
    hizlar.every((h) => Math.abs(h.oran - 1) <= 0.02 && h.sapma < 0.5),
    hizlar.map((h) => `${h.ad} ${h.oran.toFixed(3)}`).join(', '));
  const { s } = kur(ACIK(4, 4)), hizli = canli(s, { ...KURT, speed: 200 }, { x: 30, y: 30 });
  ok('4.2b Hiz tavani kodda: 200 yazilsa da oyuncunun 0,92 kati', s._chaseSpeed(hizli) === PLAYER_SPEED * MOB_CHASE_SPEED_MAX);
}
{ // Egimli dar aralik: govdenin gectigi seridin iki yaninda yarim px pay kalir
  const { s } = kur(ACIK(30, 20)), A = { x: 100, y: 100 }, B = { x: 260, y: 160 }, orta = { x: 180, y: 130 };
  const p = oyuncu(s, B), m = canli(s, { ...GOLGE, aggroRange: 1e3 }, A), { w, h } = GOLGE.collision;
  s.collider.addBlocker('ust', { x: orta.x, y: orta.y - h - 3.5, w: 6, h: 60 });
  s.collider.addBlocker('alt', { x: orta.x, y: orta.y + 63.5, w: 6, h: 60 });
  kovalat(m, p); let enSapma = 0, sure = null;
  kos(s, 6, (i) => {
    enSapma = Math.max(enSapma, Math.abs((m.x - A.x) * (B.y - A.y) - (m.y - A.y) * (B.x - A.x)) / uzaklik(A, B));
    if (uzaklik(m, p) <= m.attackRange()) { sure = i / 20; return false; }
  });
  const beklenen = (uzaklik(A, B) - m.attackRange()) / s._chaseSpeed(m);
  ok('4.2c Egimli dar araliktan sapmadan gecer',
    w === 10 && sure !== null && enSapma < 1 && sure < beklenen + 0.2,
    `${sure} sn (${beklenen.toFixed(1)}), sapma ${enSapma.toFixed(2)} px`);
}
{
  const { s } = kur(ACIK(60, 60)), m = uyusuk(s, { ...GOLGE, leashRange: 1e4 }, { x: 480, y: 480 });
  const yan = uyusuk(s, { ...GOLGE, sideOnly: true, leashRange: 1e4 }, { x: 480, y: 480 });
  const bak = (e, dx, dy) => { e.ai = 'chase'; s._moveEntityToward(e, e.x + dx, e.y + dy, 0.05, 40); return e.facing; };
  const dort = [[100, 40], [40, 100], [-100, 40], [40, -100]].map(([x, y]) => bak(m, x, y)).join();
  const iki = [[100, 40], [10, 100], [-60, 100], [5, -100]].map(([x, y]) => bak(yan, x, y)).join();
  ok('4.2d Yuzu baskin eksene bakar, sideOnly yalniz yana',
    dort === 'right,down,left,up' && iki === 'right,right,left,left',
    `${dort} / ${iki}`);
}

/* --- 4.3 eve donus --- */
/** Donen canavari izler: en buyuk adim, engelsizin basladigi an, varis. */
function donus(s, m, sn = 20) {
  const r = { enAdim: 0, engelsizAt: null, vardi: null, kayada: false }; let once = { x: m.x, y: m.y };
  kos(s, sn, (i) => {
    r.enAdim = Math.max(r.enAdim, uzaklik(m, once)); once = { x: m.x, y: m.y };
    if (m.engelsiz) r.engelsizAt ??= (i + 1) / 20;
    r.kayada ||= kati(s, m);
    if (m.ai !== 'return') { r.vardi = (i + 1) / 20; return false; }
  });
  return r;
}
const KAPALI = [ // Evi dort yani kapali bir cukurda
  '....................',
  '..#####.............',
  '..#...#.............',
  '..#.E.#......C......',
  '..#...#.............',
  '..##~##.............',
  '....................'];
for (const [ad, def, yerAdi] of [['kayanin', KURT, 'C'], ['suyun', GOLGE, 'S']]) {
  const { s, yer } = kur(yerAdi === 'S' ? [...KAPALI, '....S...............', '....................'] : KAPALI), m = uyusuk(s, def, yer.E);
  oyuncu(s, { x: 310, y: 8 }).down = true;
  Object.assign(m, { ...yer[yerAdi], ai: 'return', hp: 5 }); s._indexChunk(m);
  const r = donus(s, m), adim = def.speed * MOB_RETURN_SPEED * 0.05;
  ok(`4.3a 3 sn ilerleyemeyen ${ad} ustunden engelsiz yurur, isinlanmaz, varinca cani dolar`,
    r.engelsizAt >= MOB_DONUS_TIKALI_MS / 1000 && r.engelsizAt < 6 && r.kayada && r.enAdim <= adim + 1e-6
      && r.vardi !== null && !m.engelsiz && m.hp === m.maxHp && m.x === m.homeX && m.y === m.homeY,
    `engelsiz ${r.engelsizAt} sn, en buyuk adim ${r.enAdim.toFixed(2)}/${adim.toFixed(2)} px, varis ${r.vardi} sn`);
}
{
  const { s } = kur(ACIK(60, 10)), m = uyusuk(s, { ...GOLGE, speed: 20 }, { x: 60, y: 80 });
  oyuncu(s, { x: 500, y: 8 }).down = true;
  Object.assign(m, { x: 400, ai: 'return' }); s._indexChunk(m);
  const r = donus(s, m, 30);
  ok('4.3b Yavas ama ilerleyen canavar 8 sn dolunca engelsiz olur',
    Math.abs(r.engelsizAt - MOB_DONUS_TOPLAM_MS / 1000) <= 0.11 && r.vardi !== null && !m.engelsiz,
    `${r.engelsizAt} sn`);
}
{
  const { s } = kur(ACIK(40, 10)), m = uyusuk(s, KURT, { x: 60, y: 80 });
  oyuncu(s, { x: 500, y: 8 }).down = true;
  Object.assign(m, { x: 260, ai: 'return', hp: 3 }); m.iz.push({ x: 160, y: 80 }); s._indexChunk(m);
  const r = donus(s, m);
  ok('4.3c Onu acik canavar evine duz doner, engelsiz olmaz; hizi tick basina hiz x dt',
    r.engelsizAt === null && r.vardi < 200 / (KURT.speed * MOB_RETURN_SPEED) + 0.2
      && r.enAdim <= KURT.speed * MOB_RETURN_SPEED * 0.05 + 1e-6 && m.hp === m.maxHp && m.iz.length === 1,
    `${r.vardi} sn, adim ${r.enAdim.toFixed(2)}`);
}
{ // Kayanin icindeyken vurulan canavar orada kovalamaya baslasa bir daha kimildayamazdi
  const { s, yer } = kur([
    '....................',
    '....................',
    '.E..######..........',
    '....................',
    '...P................']);
  const m = uyusuk(s, GOLGE, yer.E), p = oyuncu(s, yer.P);
  Object.assign(m, { x: 8 * 16, y: yer.E.y, ai: 'return', engelsiz: true }); s._indexChunk(m);
  const kayada = kati(s, m); kovalat(m, p);
  let ciktiMi = false; kos(s, 8, () => { p.hp = p.maxHp; ciktiMi ||= !m.engelsiz && !kati(s, m); });
  ok('4.3d Kayanin icinde vurulan canavar once disari cikar, sonra kovalar',
    kayada && ciktiMi && uzaklik(m, p) < m.attackRange() && m.ai === 'chase',
    `${m.ai}, ${uzaklik(m, p).toFixed(0)} px`);
}

{ // Karganin on ve arka gorunusu yok
  const { s, yer } = kur(KAPALI), m = uyusuk(s, KARGA, yer.E), yonler = new Set();
  oyuncu(s, { x: 310, y: 8 }).down = true;
  Object.assign(m, { x: yer.E.x + 3, y: yer.E.y + 50, ai: 'return', engelsiz: true }); s._indexChunk(m);
  kos(s, 10, () => { yonler.add(m.facing); return m.ai === 'return'; });
  ok('4.3e Yalniz yana bakan canavar engelsiz yururken de yukari asagi bakmaz',
    m.ai === 'idle' && [...yonler].every((y) => y === 'left' || y === 'right'), [...yonler].join());
}

/* --- 4.4 canavarlar birbirine takilmaz --- */
const DAR = ['####################', '#..C.....E.....P...#', '####################'];
/** Sahnenin o anki canavarlarini agdan alan gercek istemci dunyasi. */
function istemciDunya(s) {
  Data.mobs = content.mobs;
  const w = new ClientWorld();
  w.setMap(s.map);
  w.applySnapshot({ add: [...s.entities.values()].filter((e) => e instanceof Mob).map((e) => e.netState()) });
  return w;
}
{
  const { s, yer } = kur(DAR), tikac = uyusuk(s, DOMUZ, yer.E), p = oyuncu(s, yer.P), m = uyusuk(s, GOLGE, yer.C);
  kovalat(m, p); m.nextThinkAt = Infinity;
  kos(s, 6, () => { p.hp = p.maxHp; });
  const kovaladi = uzaklik(m, p) <= m.attackRange();
  s._mobGiveUp(m); m.nextThinkAt = Infinity;
  const r = donus(s, m);
  ok('4.4a Kovalayan ve donen canavar yolu tikayan canavarin icinden gecer',
    kovaladi && r.vardi !== null && r.engelsizAt === null && tikac.x === yer.E.x,
    `donus ${r.vardi} sn`);

  const w = uyusuk(s, GOLGE, { x: yer.E.x - 40, y: yer.E.y });
  Object.assign(w, { ai: 'wander', wanderTarget: { x: yer.E.x + 60, y: yer.E.y } });
  kos(s, 4);
  ok('4.4b Bosta gezen canavar bugunku gibi takilir', w.x > yer.E.x - 40 && w.x < yer.E.x - 13, `${(yer.E.x - w.x).toFixed(1)} px`);

  const istemci = istemciDunya(s).collider;
  const surukle = (c) => {
    const o = { x: yer.P.x, y: yer.P.y };
    for (let i = 0; i < 40; i++) applyInput(o, { left: true }, 0.05, PLAYER_SPEED, PLAYER_HITBOX, c, 1);
    return o;
  };
  const a = surukle(s.collider), b = surukle(istemci);
  ok('4.4c Oyuncu canavara takilir, sunucu ve istemci ayni',
    a.x === b.x && a.y === b.y && a.x >= yer.E.x + 14 && a.x < yer.E.x + 18,
    `${(a.x - yer.E.x).toFixed(1)} px`);
}
{ // Kovalarken ust uste gelip bosta kalan ikisi birbirini tutmaz
  const { s } = kur(ACIK(20, 20)), a = uyusuk(s, KURT, { x: 160, y: 160 }), b = uyusuk(s, KURT, { x: 163, y: 161 });
  oyuncu(s, { x: 20, y: 20 }).down = true;
  Object.assign(a, { ai: 'wander', wanderTarget: { x: 100, y: 160 } });
  kos(s, 3);
  ok('4.4d Ust uste kalan iki bosta canavar ayrilabilir', a.x < 110 && b.x === 163, `${a.x.toFixed(0)}`);
}
{ // Canavar oyuncunun ustunde ya da dibinde, kaya ve su yakinda: ayni tuslar gercek istemciyi ve gercek sunucuyu ayni yere goturur
  const KAYALI = ['####################', ...Array(4).fill('#..................#'), '#.....~~......##...#', ...Array(4).fill('#..................#'), '####################'];
  const TUS = ['left', 'right', 'up', 'down'], sec = (n) => Math.floor(Math.random() * n); tohum = 11;
  let kosu = 0, ustunde = 0, ayrilan = 0, enFark = 0;
  while (kosu < 150) {
    const { s } = kur(KAYALI); delete s._tickPlayer;                          // girdiyi sunucunun kendisi islesin
    const m = uyusuk(s, sec(2) ? DOMUZ : content.mobs.mob_bear, { x: 120 + Math.random() * 100, y: 70 + Math.random() * 30 });
    const p = oyuncu(s, { x: 40, y: 40 }), x = m.x + Math.random() * 40 - 20, y = m.y + Math.random() * 24 - 12;
    if (kati(s, m) || s.collider.blocked(...footRect(x, y, PLAYER_HITBOX), p.id, true)) continue;
    Object.assign(p, { x, y }); s._indexChunk(p);
    kosu++; if (s.collider.blocked(...footRect(x, y, PLAYER_HITBOX), p.id)) ustunde++;
    const lp = new LocalPlayer(Object.assign(istemciDunya(s), { selfId: p.id }), {
      send: (t, g) => p.inputQueue.push({ seq: g.seq, dt: g.dt, up: !!g.u, down: !!g.d, left: !!g.l, right: !!g.r, run: !!g.run }),
    });
    lp.reset(x, y);
    let tus = {}, fark = 0;
    for (let i = 0; i < 24 && fark < 1e-6; i++) {
      if (i % 6 === 0) tus = { [TUS[sec(4)]]: true, [TUS[sec(4)]]: true, run: sec(3) === 0 };
      lp._step(tus); kos(s, 0.05); fark = uzaklik(lp.state, p);
    }
    if (fark >= 1e-6) ayrilan++;
    enFark = Math.max(enFark, fark);
  }
  ok('4.4e Canavar ustundeyken de sunucu ve istemci ayni', ayrilan === 0 && ustunde > 40,
    `${kosu} kosu, ${ustunde} tanesi icinde basladi; ayrilan ${ayrilan}, en buyuk fark ${enFark.toFixed(2)} px`);
}

/* --- 4.5 esinden ayrilma --- */
for (const [ad, sira] of [['ust uste', [0, 0]], ['yan yana', [0, 5]], ['arka arkaya', [6, 0]]]) {
  const { s } = kur(ACIK(30, 30)), p = oyuncu(s, { x: 240, y: 240 });
  const a = uyusuk(s, KURT, { x: 226, y: 240 }), b = uyusuk(s, KURT, { x: 226 - sira[0] / 3, y: 240 + sira[1] });
  for (const m of [a, b]) { kovalat(m, p); m.nextThinkAt = Infinity; }
  const ilk = uzaklik(a, b); let vurus = 0, enHiz = 0, eski = { x: a.x, y: a.y }, yakin = Infinity;
  const vur = s._mobAttack.bind(s); s._mobAttack = (...x) => { vurus++; vur(...x); };
  kos(s, 3, () => {
    p.hp = p.maxHp;
    enHiz = Math.max(enHiz, uzaklik(a, eski) * 20); eski = { x: a.x, y: a.y };
    yakin = Math.min(yakin, uzaklik(a, p), uzaklik(b, p));
  });
  ok(`4.5a ${ad} duran iki kurt 10 px/sn ile ayrilir, vurmayi surdurur, oyuncunun ustune cikmaz`,
    ilk < ESTEN_UZAKLIK && uzaklik(a, b) >= ESTEN_UZAKLIK && uzaklik(a, b) < 16
      && enHiz <= 10.01 && vurus >= 4 && yakin >= 13,
    `${ilk.toFixed(1)} -> ${uzaklik(a, b).toFixed(1)} px, ${vurus} vurus, ${enHiz.toFixed(1)} px/sn, `
      + `oyuncuya en yakin ${yakin.toFixed(1)}`);
}
{
  const { s, yer } = kur(['##########', '#..CP....#', '##########']), p = oyuncu(s, yer.P);
  const a = uyusuk(s, GOLGE, yer.C), b = uyusuk(s, GOLGE, yer.C); let duvarda = false;
  for (const m of [a, b]) { kovalat(m, p); m.nextThinkAt = Infinity; }
  kos(s, 3, () => { p.hp = p.maxHp; duvarda ||= kati(s, a) || kati(s, b); });
  ok('4.5b Ayrilirken duvara girmez', !duvarda, `${a.y.toFixed(1)} / ${b.y.toFixed(1)}`);
}

/* --- 4.6 gorup de ulasamazsa --- */
const NEHIR = [
  '....................',
  '........P...........',
  '~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~',
  '........C...........',
  '....................',
  '....................',
  '....................'];
/** Silahli oyuncu; p.at(m) hazirsa bir kez vurur: { hasar, ok, hata }, degilse null. */
function vuran(s, yer, silah, okTuru = null) {
  const p = oyuncu(s, yer, silah, okTuru);
  const oklar = () => p.inventory.slots.reduce((n, x) => n + (x?.item === 'arrow_wood' ? x.qty : 0), 0);
  p.at = (m) => {
    if (simdi < p.attackReadyAt) return null;
    const can = m.hp, ok1 = oklar();
    p.giden.length = 0;
    handleAttack(s, p, { targetId: m.id });
    return { hasar: can - m.hp, ok: ok1 - oklar(), hata: p.giden.find(([t]) => t === S2C.ERROR)?.[1] };
  };
  return p;
}
const okcu = (s, yer) => vuran(s, yer, 'bow_simple', 'arrow_wood');

/** Oyuncu yatayda `genlik` px gidip gelir. */
function gidipGel(p, genlik = 40) {
  const x = p.x; let yon = 1;
  p.adim = (dt) => {
    p.x += yon * PLAYER_SPEED * dt;
    if (Math.abs(p.x - x) > genlik) yon = -Math.sign(p.x - x);
  };
}
/** Karsi kiyida gidip gelen, okla vuran oyuncu; canavar birakana dek (en cok 8 sn). */
function kiyida(def, { ates = true } = {}) {
  const { s, yer } = kur(NEHIR), p = okcu(s, yer.P), m = canli(s, { ...def, hp: 5000 }, yer.C), t0 = simdi;
  let birakti = null, once = null;
  gidipGel(p); kovalat(m, p);
  kos(s, 8, () => {
    p.hp = p.maxHp;
    if (m.ai === 'return') { birakti = (simdi - t0) / 1000; return false; }
    if (ates) once = p.at(m) ?? once;
  });
  return { s, p, m, at: () => p.at(m), birakti, once };
}
for (const def of [KURT, GOLGE, DOMUZ]) {
  const k = kiyida(def), vurus = (kos(k.s, 0.05), k.p.attackReadyAt = 0, k.at());
  ok(`4.6a Kiyidaki ${def.name} okla vurulsa da 4 sn sonra birakir; donerken vurulabilir`,
    k.birakti >= MOB_ULASAMAMA_MS / 1000 && k.birakti <= 4.2 && k.once?.hasar > 0 && vurus.hasar > 0 && vurus.ok === 1
      && !k.m.dokunulmaz,
    `${k.birakti} sn, donerken ${vurus.hasar} hasar`);
}
{
  const k = kiyida({ ...KURT, bas: true }); k.m.x = k.m.homeX + 60; k.s._indexChunk(k.m); k.p.attackReadyAt = 0;
  const vurus = k.at();
  ok('4.6b Bas canavar kovalarken vurulur, o donuste dokunulmazdir: "Ulaşılamıyor.", ok harcanmaz',
    k.birakti !== null && k.once?.hasar > 0 && vurus.hasar === 0 && vurus.ok === 0 && vurus.hata?.code === ERR.UNREACHABLE
      && vurus.hata.message === 'Ulaşılamıyor.' && k.p.attackReadyAt === 0 && k.m.ai === 'return',
    JSON.stringify(vurus));
  k.p.down = true; kos(k.s, 5, () => k.m.ai === 'return'); k.p.down = false; k.p.attackReadyAt = 0;
  const evde = k.at();
  ok('4.6c Bas evine varinca cani dolu ve yine vurulabilir', !k.m.dokunulmaz && evde.hasar > 0 && k.m.hp === k.m.maxHp - evde.hasar);
  k.s._mobGiveUp(k.m);
  ok('4.6d Izini kaybedip donen bas dokunulmaz degildir', k.m.ai === 'return' && !k.m.dokunulmaz);
}
/* Tasmanin bittigi yerin hemen disinda duran okcu: canavar gelir, doner. Donerken de vurulabilen bas hic vurmadan olurdu. */
for (const bas of [true, false]) {
  const { s } = kur(ACIK(30, 8)), p = okcu(s, { x: 180, y: 64 });
  const m = canli(s, { ...KURT, bas, pack: 0, hp: 5000, leashRange: 60 }, { x: 60, y: 64 });
  const gelirken = { hasar: 0, ok: 0, red: 0 }, donerken = { hasar: 0, ok: 0, red: 0 }; let bekleme = true;
  kovalat(m, p);
  kos(s, 8, () => {
    p.hp = p.maxHp;
    if (m.ai !== 'chase' && m.ai !== 'return') return false;             // evinde
    const donuyor = m.ai === 'return', v = p.at(m), n = donuyor ? donerken : gelirken;
    if (v) { n.hasar += v.hasar; n.ok += v.ok; n.red += v.hata?.code === ERR.UNREACHABLE && v.hata.message === 'Ulaşılamıyor.' ? 1 : 0; }
    if (donuyor && v) bekleme &&= p.attackReadyAt <= simdi;
  });
  const can = m.hp; p.attackReadyAt = 0;
  const evde = p.at(m), ayrinti = `gelirken ${JSON.stringify(gelirken)}, donerken ${JSON.stringify(donerken)}, evde can ${can}`;
  if (bas) {
    ok('4.6d2 Tasmasi bitip donen bas dokunulmazdir: "Ulaşılamıyor.", ok ve bekleme harcanmaz; evinde cani dolar, yine vurulur',
      gelirken.hasar > 0 && donerken.red > 0 && donerken.hasar === 0 && donerken.ok === 0 && bekleme
        && m.homeDist() <= 4 && can === m.maxHp && evde.hasar > 0 && evde.ok === 1, ayrinti);
  } else ok('4.6d3 Bas olmayan tasmadan donerken de vurulur', donerken.hasar > 0 && donerken.ok > 0 && donerken.red === 0, ayrinti);
}
{ // Gercek in: tasmanin (300 px) hemen disinda, ayiya acik uc yer. Oyuncu ayiyi bir okla uyandirir, yerine doner, durup atar
  const ID = 'ic_magara_3', { map } = izgara(ID), def = content.sceneList.find((d) => d.id === ID); tohum = 7;
  const sonuc = [[96, 70], [79, 89], [114, 74]].map(([kx, ky]) => {
    const s = elleYurut(new Scene(def, map, content, world)), canlilar = [...s.entities.values()].filter((e) => e instanceof Mob);
    const ayi = canlilar.find((m) => m.def.bas), yol = yolBul(ID, kx, ky, 100, 88).map(([x, y]) => ({ x: x * 16 + 8, y: y * 16 + 12 }));
    for (const m of canlilar) if (m !== ayi) s.removeEntity(m);
    const p = okcu(s, yol[0]); yuru(p, yol); korumaBitir(p); let donus = null, isabet = 0, red = 0;
    kos(s, 60, () => {
      p.hp = p.maxHp;
      if (donus && !donus.bitti()) return;
      const v = p.at(ayi); if (v?.hasar > 0) isabet++; if (v?.hata?.code === ERR.UNREACHABLE) red++;
      if (!donus && isabet) donus = yuru(p, yol.slice(0, yol.findIndex((n) => uzaklik(n, p) < 17) + 1).reverse());
      return ayi.isAlive();
    });
    return { can: ayi.hp, evde: ayi.homeDist() < 60 && ayi.ai !== 'return', isabet, red };
  });
  ok('4.6d4 Magaranin ayisi ininin disinda duran okcuya bedava av olmaz: 60 sn sonra evinde, cani dolu',
    sonuc.every((r) => r.can === content.mobs.mob_bear.hp && r.evde && r.isabet > 1 && r.red > 0), sonuc.map((r) => JSON.stringify(r)).join(' '));
}
{
  const k = kiyida(PUSKURTEN, { ates: false });
  ok('4.6e Yaklasamayan ama vuran menzilli canavar birakmaz', k.birakti === null && k.m.ai === 'chase');
}
for (const hiz of [PLAYER_SPEED, 90]) {
  const { s } = kur(ACIK(120, 6)), p = oyuncu(s, { x: 120, y: 48 });
  const m = canli(s, { ...KURT, aggroRange: 1e3, leashRange: 1e4 }, { x: 60, y: 48 });
  yuru(p, [{ x: 1900, y: 48 }], hiz); kovalat(m, p); let birakti = false;
  kos(s, 10, () => { birakti ||= m.ai !== 'chase'; });
  ok(`4.6f ${hiz} px/sn kosanin pesindeki kurt 10 sn birakmaz`, !birakti && m.homeDist() > 500, `${m.homeDist().toFixed(0)} px`);
}
{ // Dar gecit: oyuncu gecti, genis canavar sigmaz. Iz noktalari arasinda gidip gelmek ilerleme sayilmaz
  const GECIT = [...Array(6).fill('...............'), 'ooooooo.ooooooo', ...Array(7).fill('...............')], sonuc = [];
  for (let kayma = 0; kayma < 16; kayma++) for (const hiz of [40, PLAYER_SPEED, 90]) {
    const { s } = kur(GECIT), x = 7 * 16 + 8, p = oyuncu(s, { x, y: 40 + kayma });
    const m = uyusuk(s, { ...DOMUZ, aggroRange: 1e3 }, { x: x - 30, y: 24 });
    yuru(p, [{ x, y: 180 }], hiz); kovalat(m, p); m.nextThinkAt = Infinity; let sure = null;
    kos(s, 20, (i) => { if (m.ai === 'return') { sure = i / 20; return false; } });
    sonuc.push(sure);
  }
  ok('4.6g Oyuncunun gectigi aralikten sigmayan domuz da birakir',
    DOMUZ.collision.w === 18 && sonuc.every((t) => t !== null && t >= 4 && t <= 9),
    `${Math.min(...sonuc.map((t) => t ?? 0))}-${Math.max(...sonuc.map((t) => t ?? 99))} sn, `
      + `${sonuc.filter((t) => t === null).length} birakmayan`);
}

/* Hedef her vurusta vurana doner (Mob.provoke): sayac hedefle bastan baslasaydi sirayla atan iki okcu
 * canavari sonsuza dek karsi kiyida tutardi. */
for (const kac of [2, 3]) {
  const { s, yer } = kur(NEHIR), m = canli(s, { ...KURT, hp: 5000, bas: true, pack: 0 }, yer.C), t0 = simdi;
  const okcular = Array.from({ length: kac }, (_, i) => okcu(s, { x: yer.P.x + (i - 1) * 24, y: yer.P.y }));
  let birakti = null, degisme = 0, once = null; const donuste = { hasar: 0, ok: 0, red: 0 };
  for (const p of okcular) gidipGel(p, 20);
  kos(s, 12, (i) => {
    if (m.ai === 'return' && birakti === null) { birakti = (simdi - t0) / 1000; m.x = m.homeX + 100; s._indexChunk(m); }
    okcular.forEach((p, j) => {
      p.hp = p.maxHp;
      const donuyor = m.ai === 'return', v = i >= j * 22 / kac ? p.at(m) : null;    // yay 1100 ms: atislar esit aralikli
      if (!v || !donuyor) return;
      donuste.hasar += v.hasar; donuste.ok += v.ok; donuste.red += v.hata?.code === ERR.UNREACHABLE ? 1 : 0;
    });
    if (birakti === null && m.targetId !== once) { degisme++; once = m.targetId; }
  });
  ok(`4.6h Karsi kiyidan sirayla atan ${kac} okcu da bas canavari tutamaz: 4 sn'de birakir, donuste hasar almaz`,
    birakti >= 4 && birakti <= 4.7 && degisme >= 6 && donuste.hasar === 0 && donuste.ok === 0 && donuste.red > 0,
    `${birakti} sn, ${degisme} hedef degisimi, ${JSON.stringify(donuste)}`);
}
{ // Ikisi de ayni dar gecitten gecti; genis canavar birinin izinden otekininkine gidip gelerek "ilerlemis" sayilmaz
  const GECIT = [...Array(6).fill('...............'), 'ooooooo.ooooooo', ...Array(7).fill('...............')], sonuc = [];
  for (let kayma = 0; kayma < 16; kayma += 2) for (const ara of [500, 1000]) {
    const { s } = kur(GECIT), x = 7 * 16 + 8;
    const [a, b] = [0, 8].map((fark) => oyuncu(s, { x, y: 30 + kayma + fark }));
    const m = uyusuk(s, { ...DOMUZ, aggroRange: 1e3, leashRange: 1e4 }, { x: x - 30, y: 24 });
    yuru(a, [{ x, y: 150 }, { x: x - 30, y: 180 }]); yuru(b, [{ x, y: 150 }, { x: x + 30, y: 180 }]);
    kos(s, 3); let sure = null;
    kos(s, 20, (i) => {
      if (m.ai === 'return') { sure = i / 20; return false; }
      if (i % (ara / 50) === 0) kovalat(m, i / (ara / 50) % 2 ? a : b);
    });
    sonuc.push(sure);
  }
  ok('4.6i Ayni araliktan gecen iki oyuncuya sigmayan canavar sirayla vurulsa da birakir',
    sonuc.every((t) => t !== null && t <= 9), sonuc.join(' '));
}
{ // Biri yaninda dovusurken oteki karsi kiyidan atar: ulasabildigi biri varken birakmaz
  const sonuc = [];
  for (let gecikme = 0; gecikme < 22; gecikme++) {
    const { s, yer } = kur(NEHIR), m = canli(s, { ...KURT, hp: 5000, bas: true, pack: 0 }, yer.C);
    const p = okcu(s, yer.P), q = vuran(s, { x: yer.C.x + 16, y: yer.C.y + 20 }, 'sword_copper');
    let vurus = 0, birakti = null; const vur = s._mobAttack.bind(s);
    s._mobAttack = (...x) => { const can = q.hp; vur(...x); if (q.hp < can) vurus++; };
    q.adim = (dt) => {                                    // canavarin dibinden ayrilmaz
      const d = uzaklik(q, m), yol = Math.min(PLAYER_SPEED * dt, Math.max(0, d - 16));
      if (d > 0) { q.x += (m.x - q.x) / d * yol; q.y += (m.y - q.y) / d * yol; }
    };
    kos(s, 20, (i) => {
      p.hp = p.maxHp; q.hp = q.maxHp; q.at(m);
      if (i >= gecikme) p.at(m);
      if (m.ai === 'return') { birakti = i / 20; return false; }
    });
    sonuc.push({ birakti, vurus });
  }
  ok('4.6j Yaninda dovusen varken karsi kiyidaki okcu canavari biraktirmaz, canavar vurmayi surdurur',
    sonuc.every((x) => x.birakti === null && x.vurus >= 5), sonuc.map((x) => x.birakti ?? `+${x.vurus}`).join(' '));
}
/** Duvarla ayrilmis canavar; yol `acilMs` sonra acilir. Birakti mi? */
function gecAcilan(def, acilMs) {
  const { s } = kur(ACIK(30, 12)), p = oyuncu(s, { x: 400, y: 100 });
  const m = uyusuk(s, { ...def, pack: 0, attackType: 'melee', attackRange: 20, aggroRange: 1e4, leashRange: 1e4 }, { x: 60, y: 100 });
  s.collider.addBlocker('duvar', { x: 200, y: 400, w: 10, h: 800 });
  m.x = 185; s._indexChunk(m); kovalat(m, p); m.nextThinkAt = Infinity;
  const t0 = simdi; let birakti = null;
  kos(s, 6, () => {
    if (simdi - t0 >= acilMs) s.collider.removeBlocker('duvar');
    if (m.ai === 'return') { birakti = (simdi - t0) / 1000; return false; }
  });
  return birakti;
}
for (const def of [KURT, BALCIK, PUSKURTEN]) {
  const anlar = Array.from({ length: 21 }, (_, i) => 3000 + i * 50), birakan = anlar.filter((t) => gecAcilan(def, t) !== null);
  const kapali = gecAcilan(def, Infinity);
  ok(`4.6k ${def.name} (hiz ${def.speed}): 4 sn dolmadan acilan yola girer; hic acilmazsa yine 4 sn'de birakir`,
    birakan.length === 0 && kapali >= 4 && kapali <= 4.2, `birakan ${birakan.join(' ') || 'yok'}, kapali ${kapali} sn`);
}
{ // Eski hedefin sayaci dolmak uzereyken ulasilabilen biri vurdu
  const sonuc = [];
  for (const def of [KURT, BALCIK]) for (let an = 3000; an < 4000; an += 50) {
    const { s, yer } = kur(NEHIR), p = oyuncu(s, yer.P), q = oyuncu(s, { x: yer.C.x + 90, y: yer.C.y + 40 });
    const m = canli(s, { ...def, pack: 0, aggroRange: 200 }, yer.C), t0 = simdi; let vurdu = false;
    const vur = s._mobAttack.bind(s); s._mobAttack = (...x) => { vurdu ||= m.targetId === q.id; vur(...x); };
    kovalat(m, p);
    kos(s, 9, () => {
      p.hp = p.maxHp; q.hp = q.maxHp;
      if (m.targetId === p.id && simdi - t0 >= an) kovalat(m, q);
      return m.ai !== 'return' && !vurdu;
    });
    sonuc.push(vurdu);
  }
  ok('4.6l Sayac dolarken ulasilabilen hedefe donen canavar ona varip vurur', sonuc.every(Boolean),
    `${sonuc.filter(Boolean).length}/${sonuc.length}`);
}
{ // Yol bir acilip bir kapanir ama canavar ilerlemez: ek sure bir kez verilir
  const { s } = kur(ACIK(20, 20)), p = oyuncu(s, { x: 200, y: 100 });
  const dene = (acikTick, kapaliTick) => {
    const m = uyusuk(s, KURT, { x: 100, y: 100 }), t0 = simdi; kovalat(m, p);
    for (let i = 0; i < 400; i++) {
      const acik = i % (acikTick + kapaliTick) >= kapaliTick;
      if (!acik) m.x += i % 2 ? 2 : -2;                  // kiyida suruklenir
      if (ulasamiyor(m, acik, simdi)) return (simdi - t0) / 1000;
      simdi += 50;
    }
    return Infinity;
  };
  const sonuc = [];
  for (let a = 1; a <= 14; a++) for (let k = 1; k <= 14; k++) sonuc.push(dene(a, k));
  ok('4.6m Acilip kapanan yol canavari tutamaz: en gec 4,6 sn\'de birakir', Math.min(...sonuc) >= 4 && Math.max(...sonuc) <= 4.65,
    `${Math.min(...sonuc)}-${Math.max(...sonuc)} sn`);

  const m = uyusuk(s, KURT, { x: 100, y: 100 }); kovalat(m, p);
  /** 3,9 sn kapali, sonra acik: ek sure icinde 8 px ilerlerse sayac da ek sure hakki da yenilenir. */
  const tur = () => {
    for (let i = 0; i < 78; i++) { if (ulasamiyor(m, false, simdi)) return false; simdi += 50; }
    for (let i = 0; i < 10; i++) { m.x += i === 9 ? 9 : 0; if (ulasamiyor(m, true, simdi)) return false; simdi += 50; }
    return true;
  };
  ok('4.6n Gercekten ilerleyince ek sure hakki yenilenir', tur() && tur());

  // Yolu acik gorunen ama sigmadigi icin yerinde sayan canavara, sure dolarken baskasi vurdu
  const q = oyuncu(s, { x: 40, y: 100 }), k = uyusuk(s, DOMUZ, { x: 100, y: 100 });
  kovalat(k, p);
  for (let i = 0; i < 79; i++) { ulasamiyor(k, true, simdi); simdi += 50; }
  kovalat(k, q); let sure = 0;
  while (!ulasamiyor(k, true, simdi)) { simdi += 50; sure += 50; }
  ok('4.6o Son anda hedef degisince de yeni hedefe yurumeye 600 ms kalir', sure === 600, `${sure} ms`);
}

/* --- 4.7 menzilli canavar --- */
{
  const { s, yer } = kur([
    '..........',
    '...P..1...',
    '....#.....',
    '..C.#..2..',
    '....#.....',
    '....#.....',
    '..........']);
  const p = oyuncu(s, yer.P), m = canli(s, PUSKURTEN, yer.C);
  yuru(p, [yer[1], yer[2]]); Object.assign(m, { attackReadyAt: simdi + 1500 }); kovalat(m, p);
  let gormedi = false, atis = null; const vur = s._mobAttack.bind(s);
  s._mobAttack = (...x) => { const can = p.hp; vur(...x); if (p.hp < can) atis ??= s.goruyor(m, p); };
  kos(s, 8, () => { p.hp = p.maxHp; gormedi ||= !s.goruyor(m, p); return atis === null; });
  ok('4.7 Menzilli canavar duvarin cevresinden gorecek yere gelir ve atar',
    gormedi && atis === true,
    `${m.x.toFixed(0)},${m.y.toFixed(0)}`);
}

/* --- 4.8 sicrama --- */
{
  const { s, yer } = kur([
    '..................',
    '..C...P...........',
    '..................',
    '..........########',
    '..........#.......',
    '..........#...S...',
    '..........#.......']);
  const p = oyuncu(s, yer.P), m = canli(s, { ...GOLGE, aggroRange: 1e3 }, yer.C);
  yuru(p, [{ x: yer.P.x + 60, y: yer.P.y }]); kovalat(m, p); kos(s, 0.5);
  const vardi = p.iz.length; p.adim = null;
  m.nextThinkAt = simdi + 700;                            // karar sirasi uzak: durduran _mobKovala olsun
  gotur(s, p, { scene: s, ...yer.S }, 'down');
  const konum = { x: m.x, y: m.y };
  ok('4.8a Sicrayanin izi silinir', vardi > 1 && p.iz.length === 0);
  kos(s, 0.05); const durdu = uzaklik(m, konum) === 0; kos(s, 0.05);
  ok('4.8b Kovalayan, hedefi sicrayinca hemen birakir', durdu && m.ai !== 'chase' && m.targetId === null, m.ai);
  korumaBitir(p); kos(s, 0.05); s._mobGiveUp(m); kovalat(m, p);
  const n = sonrakiNokta(s, m, p, simdi);
  ok('4.8c Eski noktalara gidilmez: yol yoksa hedefin kendisi, acik degil',
    n.acik === false && n.x === p.x && n.y === p.y,
    JSON.stringify(n));
}
{ // Korunan hedefin yanindaki baska oyuncuyu gormezden gelmez
  const { s } = kur(ACIK(30, 10)), p = oyuncu(s, { x: 200, y: 80 }), q = oyuncu(s, { x: 130, y: 100 });
  const m = canli(s, GOLGE, { x: 100, y: 80 });
  kovalat(m, p); m.nextThinkAt = simdi + 700; varis(p, simdi); kos(s, 0.15);
  ok('4.8d Hedefi sicrayan saldirgan yanindaki oyuncuya doner', m.ai === 'chase' && m.targetId === q.id, `${m.ai}/${m.targetId}`);
}

/* --- 4.9 uyku ve geri gelme --- */
{
  const { s } = kur(ACIK(96, 96));
  const kirli = (m) => Object.assign(m, {
    x: m.homeX + 50, engelsiz: true, ulasamadi: true, iz: [...m.iz, { x: 1, y: 1 }, { x: 2, y: 2 }], ai: 'return',
  });
  const temiz = (m) => m.iz.length === 1 && m.iz[0].x === m.homeX && m.iz[0].y === m.homeY
    && !m.engelsiz && !m.ulasamadi && !m.takip && !m.dokunulmaz && m.x === m.homeX;
  const uyuyan = kirli(uyusuk(s, KURT, { x: 300, y: 300 })); s._mobEveDon(uyuyan);
  const olen = kirli(uyusuk(s, KURT, { x: 400, y: 300 }));
  Object.assign(olen, { hp: 0, ai: 'dead', deadUntil: simdi - 1 });
  s._tickDeadMob(olen, simdi);
  ok('4.9a Uyuyan bolgede eve konan ve geri gelen canavar iz, engelsiz ve ulasamama bilgisi tasimaz',
    temiz(uyuyan) && temiz(olen) && olen.hp === olen.maxHp);

  const p = oyuncu(s, { x: 760, y: 768 }), m = canli(s, { ...GOLGE, aggroRange: 200 }, { x: 700, y: 768 });
  kos(s, 1); s._mobEveDon(m); p.down = true; kos(s, 10); p.down = false; Object.assign(m, { x: 700, y: 768 }); kovalat(m, p);
  let birakti = false; kos(s, 3, () => { p.hp = p.maxHp; birakti ||= m.ai !== 'chase'; });
  ok('4.9b Ara veren canavar yeniden kovalarken sayaci bastan baslar', !birakti);
}

/* --- 4.11 les --- */
for (const [ad, c] of [['kayanin', 'o'], ['suyun', '~']]) {
  const satir = `....${c.repeat(12)}....`, { s, yer } = kur([
    '....................',
    ...Array(4).fill(satir),
    `.E..${c.repeat(12)}..P.`,
    ...Array(4).fill(satir),
    '....................']);
  const sonuc = [];
  for (let x = 70; x < 250; x += 9) {
    const p = okcu(s, yer.P), m = uyusuk(s, { ...KURT, loot: [{ item: 'arrow_wood', min: 1, max: 1 }] }, yer.E);
    Object.assign(m, { x, ai: 'return', engelsiz: true, hp: 1 }); s._indexChunk(m); s.refreshBlocker(m);
    p.x = Math.min(x + 125, yer.P.x);
    const icinde = kati(s, m), v = p.at(m), kaydi = Math.hypot(m.x - x, m.y - yer.E.y);
    // En yakin bos yer: ustten, alttan ya da yandan cikis; findFreeSpot karo adimiyla arar
    const enYakin = Math.min(x - 64, 256 - x, 5 * 16 + 12 - 16, 10 * 16 + 6 - yer.E.y) + 8;
    Object.assign(p, { x: m.x, y: m.y });
    const durur = !s.collider.blocked(...footRect(m.x, m.y, PLAYER_HITBOX), m.id, true);
    const dizinde = [...s.entitiesNear(m.x, m.y, 8)].includes(m);
    const yagma = m.ai === 'dead' && durur && dizinde && canLoot(s, p, m, simdi);
    sonuc.push({ iyi: icinde && v?.hasar > 0 && yagma && kaydi <= enYakin + 24, x, kaydi });
    s.removeEntity(m); s.removeEntity(p);
  }
  const kaymalar = sonuc.map((x) => x.kaydi), bozuk = sonuc.filter((x) => !x.iyi).map((x) => x.x);
  ok(`4.11a ${ad} icinde olen canavarin lesi en yakin bos yere konur, yagmalanir`,
    sonuc.length === 20 && bozuk.length === 0,
    `kayma ${Math.min(...kaymalar).toFixed(0)}-${Math.max(...kaymalar).toFixed(0)} px, bozuk ${bozuk.join(' ') || 'yok'}`);
}
{
  const { s } = kur(ACIK(20, 20)), p = okcu(s, { x: 200, y: 100 }), m = uyusuk(s, KURT, { x: 120, y: 100 });
  uyusuk(s, KURT, { x: 124, y: 101 });                    // ustune binen esi yer kapatmis sayilmaz
  m.hp = 1; p.at(m);
  ok('4.11b Acikta olen canavarin lesi oldugu yerde kalir', m.ai === 'dead' && m.x === 120 && m.y === 100, `${m.x},${m.y}`);
}

{ // Her yer kaya, tek bos karo vuranin durdugu: aramanin 16 yonu de onu kacirir
  const kaya = 'o'.repeat(24), { s, yer } = kur([...Array(6).fill(kaya), `${'o'.repeat(16)}P${'o'.repeat(7)}`, ...Array(5).fill(kaya)]);
  const p = okcu(s, yer.P), m = uyusuk(s, KURT, { x: p.x - 100, y: p.y - 20 });
  m.hp = 1; p.at(m);
  ok('4.11c Yakinda bos yer bulunamazsa les vuranin yanina konur', m.ai === 'dead' && m.x === p.x && m.y === p.y, `${uzaklik(m, p)} px`);
}

/* --- 4.10 hiz --- */
{
  const karo = (x, y) => (y % 6 === 3 && x % 9 > 1 ? '#' : y % 6 === 0 && x % 11 === 5 ? 'o' : '.');
  const satirlar = Array.from({ length: 48 }, (_, y) => Array.from({ length: 64 }, (_, x) => karo(x, y)).join(''));
  const { s } = kur(satirlar), p = oyuncu(s, { x: 500, y: 360 }), turler = [KURT, GOLGE, DOMUZ, PUSKURTEN];
  const suru = Array.from({ length: 26 }, (_, i) => canli(s,
    { ...turler[i % 4], pack: 0, aggroRange: 1e4, leashRange: 1e4 },
    { x: 120 + (i % 7) * 120, y: 120 + Math.floor(i / 7) * 96 }));
  let a = 0; p.adim = (dt) => { a += dt * 0.6; p.x = 500 + Math.cos(a) * 110; p.y = 360 + Math.sin(a) * 90; };
  const olc = () => {
    for (const m of suru) if (m.ai !== 'chase') kovalat(m, p);
    const t = performance.now();
    simdi += 50; s.tick(50, simdi); p.hp = p.maxHp;
    return performance.now() - t;
  };
  for (let i = 0; i < 100; i++) olc();
  let toplam = 0; for (let i = 0; i < 100; i++) toplam += olc();
  ok('4.10 26 canavar birden kovalarken tick 1 ms\'nin altinda', toplam / 100 < 1, `${(toplam / 100).toFixed(3)} ms`);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
