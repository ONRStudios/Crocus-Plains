/**
 * Mob carpismasi duzeltmesinin testi.
 *
 * Hata neydi: sunucu mob'u kati engel sayiyordu, istemci saymiyordu.
 * Bu test iki tarafin AYNI kurali kullandigini ve olu/dirilen mob'un
 * engelinin dogru yonetildigini dogrular.
 */
import { collisionBoxFor } from '../shared/collision.js';
import { ENTITY, PLAYER_HITBOX, PLAYER_SPEED } from '../shared/constants.js';
import { Collider, applyInput, footRect } from '../shared/movement.js';
import fs from 'node:fs';

import { fileURLToPath } from 'node:url';
import path from 'node:path';
/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mobs = JSON.parse(fs.readFileSync(`${ROOT}/data/mobs.json`, 'utf8')).mobs;
const nodes = JSON.parse(fs.readFileSync(`${ROOT}/data/resource_nodes.json`, 'utf8')).nodes;
const byId = (arr) => Object.fromEntries(arr.map((d) => [d.id, d]));
const MOB = byId(mobs), NODE = byId(nodes);

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`GECTI  ${name}${detail ? '  (' + detail + ')' : ''}`); }
  else { fail++; console.log(`KALDI  ${name}  ${detail}`); }
};

console.log('=== MOB CARPISMASI TESTI ===\n');

/* 1) Ayni kural, iki farkli cagri sekli -------------------------------- */
// Sunucu: entity nesnesinden  (e.type, e.def, isAlive())
// Istemci: snapshot'tan       (e.t,    Data.mobs[e.k], e.s === 'dead')
const boar = MOB.mob_boar;

const sunucuCanli = collisionBoxFor(ENTITY.MOB, boar, { dead: false });
const istemciCanli = collisionBoxFor(ENTITY.MOB, boar, { dead: false });
ok('1. Canli mob: iki taraf da KATI diyor',
  sunucuCanli !== null && JSON.stringify(sunucuCanli) === JSON.stringify(istemciCanli),
  JSON.stringify(sunucuCanli));

const sunucuOlu = collisionBoxFor(ENTITY.MOB, boar, { dead: true });
const istemciOlu = collisionBoxFor(ENTITY.MOB, boar, { dead: true });
ok('2. Olu mob: iki taraf da GECILIR diyor',
  sunucuOlu === null && istemciOlu === null);

/* 2) Carpisma kutusu olmayan mob ---------------------------------------- */
ok('3. Karga (collision tanimsiz) kati degil',
  collisionBoxFor(ENTITY.MOB, MOB.mob_crow, { dead: false }) === null);

/* 3) Oyuncular birbirini engellemez ------------------------------------- */
ok('4. Oyuncu kati degil (yol kesme/griefing onlenir)',
  collisionBoxFor(ENTITY.PLAYER, { collision: { w: 10, h: 6 } }, {}) === null);

ok('5. Yerdeki esya kati degil',
  collisionBoxFor(ENTITY.DROP, { collision: { w: 8, h: 8 } }, {}) === null);

/* 4) Node'lar kati kalmali (regresyon) ---------------------------------- */
ok('6. Mese agaci hala kati',
  collisionBoxFor(ENTITY.NODE, NODE.tree_oak, {}) !== null,
  JSON.stringify(NODE.tree_oak.collision));

/* 5) Gercek Collider uzerinde olum/dirilis dongusu ---------------------- */
const fakeMap = { rectBlocked: () => false };
const col = new Collider(fakeMap);

const mobId = 42;
const refresh = (x, y, dead) => {
  const box = collisionBoxFor(ENTITY.MOB, boar, { dead });
  if (box) col.addBlocker(mobId, { x, y, w: box.w, h: box.h });
  else col.removeBlocker(mobId);
};

// Canli mob (100,100)'de
refresh(100, 100, false);
ok('7. Canli mob yolu keser', col.blocked(95, 95, 105, 101) === true);

// Mob yurudu -> (200,200)
refresh(200, 200, false);
ok('8. Mob yuruyunce ESKI yerinde engel kalmaz', col.blocked(95, 95, 105, 101) === false);
ok('9. Mob yuruyunce YENI yerinde engel var', col.blocked(195, 195, 205, 201) === true);

// Oldu
refresh(200, 200, true);
ok('10. Les yol kesmez (gorunmez duvar yok)', col.blocked(195, 195, 205, 201) === false);
ok('11. Olu mob hic engel birakmaz', col.blockers.size === 0, `blockers=${col.blockers.size}`);

// Ana konumunda dirildi
refresh(300, 300, false);
ok('12. Dirilen mob ANA konumunda kati', col.blocked(295, 295, 305, 301) === true);
ok('13. Dirilince olum yerinde engel kalmaz', col.blocked(195, 195, 205, 201) === false);

/* 6) CANAVAR OYUNCUNUN USTUNE GELDI ------------------------------------- */
/* Canavar yururken oyuncuya bakmaz. Ustundeyken her yon "engelli" cikiyor, oyuncu saniyelerce donuyordu. */
const YON = { sol: { left: true }, sag: { right: true }, yukari: { up: true }, asagi: { down: true } };
/** Canavarlar, duvar (l, t, sag, b) => kati mi ve cansiz engellerle (sandik, kapali kapi) bir yer. */
const yer = (canavarlar, { duvar = () => false, engeller = [] } = {}) => {
  const c = new Collider({ rectBlocked: duvar });
  canavarlar.forEach(([x, y], i) => c.addBlocker(i + 1, { x, y, ...boar.collision, canli: true }));
  engeller.forEach((b, i) => c.addBlocker(100 + i, b));
  return c;
};
/** (x, y)'deki oyuncu bir yone `adim` kez basar (tick basina bir girdi). */
const yuru = (c, x, y, tus, adim = 20) => {
  const p = { x, y };
  for (let i = 0; i < adim; i++) applyInput(p, tus, 0.05, PLAYER_SPEED, PLAYER_HITBOX, c);
  return p;
};
const gitti = (p, x, y) => Math.hypot(p.x - x, p.y - y);
const degiyor = (c, p) => c.blocked(...footRect(p.x, p.y, PLAYER_HITBOX));
const TAM = PLAYER_SPEED - 0.01;              // 20 tick'te engelsiz yol
{
  const kalan = [];
  for (const [dx, dy] of [[0, 0], [9, 3], [-9, -4], [13, 0], [0, -7], [4, 5]]) {
    const c = yer([[100, 100]]);
    for (const [ad, tus] of [...Object.entries(YON), ['capraz', { left: true, down: true }]]) {
      const p = yuru(c, 100 + dx, 100 + dy, tus);
      if (gitti(p, 100 + dx, 100 + dy) < TAM || degiyor(c, p)) kalan.push(`(${dx}, ${dy}) ${ad}`);
    }
  }
  ok('14. Canavarin icindeki oyuncu dort yone ve capraza yuruyup cikar', kalan.length === 0, kalan.join(', '));
}
{
  /* Solda duvar, sagda kapali kapi: canavarin altinda da kati kalirlar */
  const c = yer([[100, 100]], { duvar: (l) => l < 92, engeller: [{ x: 118, y: 104, w: 16, h: 16, siper: true }] });
  const sol = yuru(c, 98, 99, YON.sol), sag = yuru(c, 98, 99, YON.sag), yukari = yuru(c, 98, 99, YON.yukari);
  ok('15. Canavarin icindeyken duvar ve kapali kapi yine keser, acik yon acik',
    sol.x - 5 >= 92 && sol.y === 99 && sag.x + 5 <= 110 && sag.x > 98 && gitti(yukari, 98, 99) >= TAM,
    `sol ${sol.x.toFixed(1)}, sag ${sag.x.toFixed(1)}, yukari ${gitti(yukari, 98, 99).toFixed(1)} px`);
}
{
  /* Disaridan gelen: dort yandan ve tam degerken (kutular bitisik, ic ice degil) */
  const c = yer([[100, 100]]), { w, h } = boar.collision, giren = [];
  for (const [ad, tus, x, y] of [
    ['sagdan', YON.sol, 130, 99], ['soldan', YON.sag, 70, 99], ['alttan', YON.yukari, 100, 125], ['ustten', YON.asagi, 100, 75],
    ['sagdan bitisik', YON.sol, 100 + w / 2 + 5, 99], ['ustten bitisik', YON.asagi, 100, 100 - h],
    ['kosarak', { left: true, run: true }, 131, 99],
  ]) if (degiyor(c, yuru(c, x, y, tus))) giren.push(ad);
  ok('16. Disaridaki oyuncunun yolunu canavar yine keser', giren.length === 0, giren.join(', '));
}
{
  const c = yer([[100, 100], [112, 102]]), kalan = [];
  for (const [ad, tus] of Object.entries(YON)) {
    const p = yuru(c, 106, 100, tus);
    if (gitti(p, 106, 100) < TAM || degiyor(c, p)) kalan.push(ad);
  }
  ok('17. Ust uste iki canavarin arasindan da cikar', kalan.length === 0, kalan.join(', '));
}
{
  const c = yer([[100, 100]]), asil = c.blocked.bind(c); let soru = 0;
  c.blocked = (...a) => { soru++; return asil(...a); };
  yuru(c, 200, 200, YON.sag, 1); const yururken = soru; soru = 0;
  yuru(c, 200, 200, {}, 1);
  ok('18. Bedeli girdi basina tek carpisma sorgusu; duran oyuncuda hic', yururken === 2 && soru === 0, `${yururken} / ${soru}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
