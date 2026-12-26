/**
 * KURT SURUSU ve GUNDUZ SALDIRAN PUSKURTEN.
 *
 * Gercek Scene, gercek Player, gercek saldiri kodu (handleAttack) kosar; sunucu
 * ve veritabani yoktur. Yalniz _tickPlayer bos birakilir: oyuncuyu test yurutur.
 *
 * Zaman tick'le ilerler (Date.now da ayni saati okur), zar tohumludur: ayni
 * kosu her seferinde ayni sonucu verir.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MOB_PACK_KEEP } from '../shared/constants.js';
import { S2C } from '../shared/protocol.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Mob, Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { handleAttack } from '../server/game/actions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = new Content(ROOT);
const world = new World(content, ROOT, {});

let simdi = 1e9;
Date.now = () => simdi;
let tohum = 1;
Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/** 3x3 chunk'luk (1536 px) bos sahne, hep gunduz. */
function sahne() {
  const width = 96, height = 96;
  const json = {
    type: 'map', width, height, tilewidth: 16, tileheight: 16, tilesets: [],
    layers: ['zemin', 'collision'].map((name) => ({ name, type: 'tilelayer', width, height, data: new Array(width * height).fill(0) })),
  };
  const s = new Scene({ id: 'suru' }, new TiledMap(json, 'assets/maps/suru.tmj', {}), content, world);
  s._tickPlayer = () => {};
  s.isNight = () => false;
  return s;
}
const kos = (s, n, her = null) => { for (let i = 0; i < n; i++) { simdi += 50; s.tick(50, simdi); her?.(); } };

/** Yayli gercek oyuncu. Giden paketler `ham`da birikir. */
function oyuncu(s, x, y) {
  const inventory = new Inventory(content);
  inventory.equip.mainhand = { item: 'bow_simple', durability: null };
  inventory.equip.offhand = { item: 'arrow_wood', durability: null };
  inventory.add('arrow_wood', 50);
  const ham = [];
  const session = { send() {}, sendRaw(p) { ham.push(JSON.parse(p)); } };
  const p = new Player({
    session, inventory, skills: new Skills(content), appearance: {},
    character: { id: 1, player_id: 1, name: 'Deneme', x, y },
  });
  p.ham = ham;
  return s.addPlayer(p);
}
const tasi = (s, p, x, y) => { p.x = x; p.y = y; s._indexChunk(p); };
const vur = (s, p, m) => { p.attackReadyAt = 0; return handleAttack(s, p, { targetId: m.id }); };

/** Dusunme sayaci cok uzakta bir canli: kendiliginden ne dolanir ne gorur. */
const uyusuk = (s, tur, x, y) => {
  const m = s.addEntity(new Mob(content.mobs[tur], x, y));
  m.nextThinkAt = Infinity;
  return m;
};
const kurt = (s, x, y) => uyusuk(s, 'mob_wolf', x, y);
const kovalar = (m, p) => m.ai === 'chase' && m.targetId === p.id;
const bos = (m) => m.targetId === null && (m.ai === 'idle' || m.ai === 'wander');
const uzaklik = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const durum = (...l) => l.map((m) => `${m.ai}/${m.targetId}`).join(', ');

console.log('=== KURT SURUSU ===\n');

{ // Veri
  ok('3.0 Sayilar tasarimdaki gibi',
    content.mobs.mob_wolf.pack === 112 && MOB_PACK_KEEP === 280 && content.mobs.mob_spitter.temperament === 'aggressive',
    `pack ${content.mobs.mob_wolf.pack}, birakma ${MOB_PACK_KEEP}, puskurten ${content.mobs.mob_spitter.temperament}`);
}

{ // 3.1 Goren kurt surusunu cevirir; zincir yok
  const s = sahne();
  const p = oyuncu(s, 700, 768);
  const goren = kurt(s, 768, 768);
  const es1 = kurt(s, 868, 768), es2 = kurt(s, 768, 878);
  const uzak = kurt(s, 898, 768);               // gorenden 130 px, es1'den yalniz 30 px
  const ilk1 = uzaklik(es1, p), ilk2 = uzaklik(es2, p);
  goren.nextThinkAt = 0;
  kos(s, 1);
  ok('3.1a Goren kurdun 112 px icindeki iki esi de ayni oyuncuyu kovalar',
    [goren, es1, es2].every((m) => kovalar(m, p)), durum(goren, es1, es2));
  kos(s, 10);
  ok('3.1b Haber alan dusunme sayacini beklemeden yola cikar',
    uzaklik(es1, p) < ilk1 - 20 && uzaklik(es2, p) < ilk2 - 20 && es1.nextThinkAt < Infinity,
    `${Math.round(ilk1)} -> ${Math.round(uzaklik(es1, p))}, ${Math.round(ilk2)} -> ${Math.round(uzaklik(es2, p))} px`);
  ok('3.1c 130 px\'teki kurt donmez; haber alan da ona haber vermez', bos(uzak) && uzak.x === 898, durum(uzak));
}

{ // 3.2 Okla vurulan surunun uzak uyesi vazgecmez
  const s = sahne();
  const p = oyuncu(s, 640, 768);
  const vurulan = kurt(s, 768, 768), es = kurt(s, 868, 768);
  kos(s, 1);
  const vurdu = vur(s, p, vurulan);
  ok('3.2a 128 px\'ten vurulan kurdun esi de doner',
    vurdu === true && vurulan.hp < vurulan.maxHp && kovalar(vurulan, p) && kovalar(es, p), durum(vurulan, es));
  let birakti = false;
  kos(s, 60, () => { if (!kovalar(es, p)) birakti = true; });
  ok('3.2b 228 px\'teki es 3 sn boyunca hic birakmaz, yaklasir', !birakti && uzaklik(es, p) < 100,
    `${durum(es)}, ${Math.round(uzaklik(es, p))} px`);
  ok('3.2c Haber alan vurulmus sayilmaz (ganimet hakki yazilmaz)',
    vurulan.firstHitBy === p.id && es.firstHitBy === null && es.lastHitBy === null);
}

{ // 3.2d Tek okla olen kurdun esi de doner
  const s = sahne();
  const p = oyuncu(s, 640, 768);
  const vurulan = kurt(s, 768, 768), es = kurt(s, 868, 768);
  vurulan.hp = 1;
  kos(s, 1);
  vur(s, p, vurulan);
  ok('3.2d Tek vurusta olen kurdun esi de doner', !vurulan.isAlive() && vurulan.targetId === null && kovalar(es, p),
    durum(vurulan, es));
}

{ // 3.2e Birakma siniri: suruluye 280, otekine gorme x 2.2
  const bak = (tur, mesafe) => {
    const s = sahne();
    const p = oyuncu(s, 600, 768);
    const m = uyusuk(s, tur, 600 + mesafe, 768);
    m.homeX += 40;                               // evinde degil: birakinca yola cikmali
    m.ai = 'chase'; m.targetId = p.id; m.nextThinkAt = 0;
    kos(s, 1);
    return m.ai;
  };
  const sonuc = [bak('mob_wolf', 275), bak('mob_wolf', 285), bak('mob_boar', 120), bak('mob_boar', 127)];
  ok('3.2e Kurt 280 px\'te birakir, yaban domuzu eskisi gibi 123 px\'te',
    sonuc.join() === 'chase,return,chase,return', sonuc.join(', '));
}

{ // 3.3 Tasma surude de isler
  const s = sahne();
  const p = oyuncu(s, 460, 768);
  const suru = [kurt(s, 400, 768), kurt(s, 400, 720), kurt(s, 352, 768)];
  suru[0].nextThinkAt = 0;
  kos(s, 1);
  const hepsiKovaladi = suru.every((m) => kovalar(m, p));
  for (const m of suru) m.hp = 5;
  let enUzak = 0;
  const donen = new Set(), varis = new Map();
  kos(s, 400, () => {
    // Oyuncu en ondeki kovalayanin hep 60 px onunde kosar
    const on = suru.filter((m) => m.ai === 'chase').map((m) => m.x + 60);
    if (on.length) tasi(s, p, Math.max(p.x, ...on), p.y);
    for (const m of suru) {
      enUzak = Math.max(enUzak, m.homeDist());
      if (m.ai === 'return') donen.add(m);
      else if (donen.has(m) && !varis.has(m)) {
        varis.set(m, m.homeDist() <= 4 && m.hp === m.maxHp && bos(m));
        m.nextThinkAt = Infinity;               // evinde beklesin, dolanmasin
      }
    }
  });
  ok('3.3a Tasmanin disina kacilinca hepsi vazgecip evine varir, cani dolar',
    hepsiKovaladi && donen.size === 3 && varis.size === 3 && [...varis.values()].every(Boolean) && enUzak <= 260 + 4,
    `donen ${donen.size}, varan ${varis.size}, en uzak ${Math.round(enUzak)} px`);
  tasi(s, p, 460, 768);
  suru[0].nextThinkAt = 0;
  kos(s, 1);
  ok('3.3b Yeniden yaklasinca suru yeniden kovalar', suru.every((m) => kovalar(m, p)), durum(...suru));
}

{ // 3.4 Yalniz kendi turu, yalniz `pack`li tur
  const s = sahne();
  const p = oyuncu(s, 660, 768);
  const d1 = uyusuk(s, 'mob_boar', 768, 768), d2 = uyusuk(s, 'mob_boar', 800, 768);
  kos(s, 1);
  vur(s, p, d1);
  const yalnizVurulan = kovalar(d1, p) && bos(d2);
  kos(s, 20);
  ok('3.4a Vurulan yaban domuzunun yanindaki domuz donmez', yalnizVurulan && bos(d2), durum(d1, d2));

  const s2 = sahne();
  const p2 = oyuncu(s2, 640, 768);
  const k1 = kurt(s2, 768, 768), k2 = kurt(s2, 830, 768), d3 = uyusuk(s2, 'mob_boar', 800, 768);
  kos(s2, 1);
  vur(s2, p2, k1);
  const hemen = bos(d3);                         // sonradan uzak diye birakmis olmasin
  kos(s2, 20);
  ok('3.4b Kurdun yanindaki yaban domuzu donmez, esi doner', hemen && bos(d3) && kovalar(k2, p2), durum(d3, k2));
}

{ // 3.5 Puskurten gunduz de saldirir
  const s = sahne();
  const p = oyuncu(s, 868, 768);
  const m = uyusuk(s, 'mob_spitter', 768, 768);
  m.nextThinkAt = 0;
  kos(s, 60);
  const atis = p.ham.filter((h) => h.t === S2C.SHOT).length;
  ok('3.5a Puskurten gunduz 100 px\'teki oyuncuya kendiliginden atar', kovalar(m, p) && atis > 0 && p.hp < p.maxHp,
    `${atis} atis, can ${p.hp}/${p.maxHp}`);

  const s2 = sahne();
  const p2 = oyuncu(s2, 768 + 108, 768);
  const uzak = uyusuk(s2, 'mob_spitter', 768, 768);
  uzak.nextThinkAt = 0;
  kos(s2, 1);
  ok('3.5b 104 px\'in otesindekine bakmaz', bos(uzak) && p2.hp === p2.maxHp, durum(uzak));
}

/** Kovalamaya baslamis uc kurtluk suru. */
function kovalayanSuru(s, p) {
  const suru = [kurt(s, p.x + 60, p.y), kurt(s, p.x + 100, p.y - 30), kurt(s, p.x + 100, p.y + 30)];
  suru[0].nextThinkAt = 0;
  kos(s, 2);
  return { suru, hazir: suru.every((m) => kovalar(m, p)) };
}

{ // 3.6a Oyuncu cikti, baska biri hala orada (chunk'lar uyanik)
  const s = sahne();
  const p = oyuncu(s, 700, 768), q = oyuncu(s, 200, 768);
  const { suru, hazir } = kovalayanSuru(s, p);
  kos(s, 10);
  s.removePlayer(p);
  kos(s, 20);
  const birakti = suru.every((m) => m.targetId === null && m.ai !== 'chase');
  kos(s, 200);
  const evde = suru.every((m) => bos(m) && m.homeDist() <= m.def.wanderRadius * Math.SQRT2 + 4);
  kos(s, 20, () => tasi(s, q, suru[0].x - 40, suru[0].y));   // dolanan kurdun hep 40 px yaninda
  ok('3.6a Oyuncu cikinca hicbir kurt kilitli kalmaz, sonraki geleni kovalar',
    hazir && birakti && evde && kovalar(suru[0], q), durum(...suru));
}

{ // 3.6b Oyuncu bayildi: baslangica tasinir, sahnede kalir
  const s = sahne();
  s.startPoint = { x: 1400, y: 1400 };
  const p = oyuncu(s, 700, 768);
  const { suru, hazir } = kovalayanSuru(s, p);
  p.hp = 1;
  let bayildi = 0;
  for (let i = 0; i < 100 && !bayildi; i++) { kos(s, 1); if (p.x === 1400) bayildi = i + 1; }
  kos(s, 20);
  const birakti = suru.every((m) => m.targetId === null && m.ai !== 'chase');
  kos(s, 200);
  ok('3.6b Oyuncu bayilinca hicbir kurt kilitli kalmaz, evine doner',
    hazir && bayildi > 0 && birakti && suru.every((m) => bos(m) && m.hp === m.maxHp), durum(...suru));
}

{ // 3.6c Kovalama ortasinda uyuyan suru
  const s = sahne();
  const p = oyuncu(s, 700, 768);
  const { suru, hazir } = kovalayanSuru(s, p);
  kos(s, 10);
  s.removePlayer(p);
  kos(s, 1);
  ok('3.6c Kovalarken uyuyan suru evinde, bosta uyur', hazir && suru.every((m) => bos(m) && m.homeDist() === 0), durum(...suru));
}

{ // 3.7 Mesgul, donen ve olu es cevrilmez
  const s = sahne();
  const a = oyuncu(s, 700, 850), b = oyuncu(s, 650, 768);
  const k1 = kurt(s, 768, 768), mesgul = kurt(s, 800, 830), serbest = kurt(s, 860, 768);
  const donen = kurt(s, 800, 700), olu = kurt(s, 830, 740);
  for (const m of [k1, mesgul]) { m.ai = 'chase'; m.targetId = a.id; }
  donen.x = 840; donen.ai = 'return';
  olu.hp = 0; olu.ai = 'dead'; olu.deadUntil = Infinity;
  kos(s, 1);
  vur(s, b, k1);
  ok('3.7 Baskasini kovalarken vurulan kurt vurana doner; yalniz bos esi cagirir',
    kovalar(k1, b) && kovalar(serbest, b) && kovalar(mesgul, a)
      && donen.ai === 'return' && donen.targetId === null && olu.ai === 'dead' && olu.targetId === null,
    durum(k1, serbest, mesgul, donen, olu));
}

{ // 3.8 Uyuyan chunk'taki es: oyuncu tick'ten SONRA gecitle geldi ve hemen vurdu
  const s = sahne();
  oyuncu(s, 256, 768);                           // chunk 0: uyanik olan 0 ve 1
  const k1 = kurt(s, 1010, 768), uyanikEs = kurt(s, 980, 768), uyuyanEs = kurt(s, 1040, 768);
  kos(s, 1);
  const p = oyuncu(s, 900, 768);
  vur(s, p, k1);
  ok('3.8 Uyuyan chunk\'taki es uyandirilmaz', kovalar(uyanikEs, p) && bos(uyuyanEs) && uyuyanEs.nextThinkAt === Infinity,
    durum(k1, uyanikEs, uyuyanEs));
}

{ // 3.9 Tarama yalniz kovalama basinda
  const s = sahne();
  const p = oyuncu(s, 700, 768);
  for (let i = 0; i < 30; i++) uyusuk(s, 'mob_boar', 600 + i * 12, 1000);
  let tarama = 0;
  s.entitiesNear = (...a) => { tarama++; return Scene.prototype.entitiesNear.apply(s, a); };
  const { suru } = kovalayanSuru(s, p);
  kos(s, 60);
  vur(s, p, suru[0]);                            // zaten kovaliyor: yeni baslangic degil
  ok('3.9 Uc kurt 3 sn kovalar, cevre bir kez taranir', suru.every((m) => kovalar(m, p)) && tarama === 1, `${tarama} tarama`);
}

{ // 3.10 Dogrulama
  const dene = (pack) => {
    const c = new Content(ROOT);
    c.mobs.mob_wolf.pack = pack;
    try { c.validate(); return ''; } catch (e) { return e.message; }
  };
  const iletiler = [0, -5, '112', null].map(dene);
  ok('3.10 Gecersiz `pack` acilista yakalanir', dene(112) === '' && iletiler.every((i) => i.includes('mobs/mob_wolf: "pack"')),
    iletiler[0].split('\n').pop().trim());
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
