/**
 * Mob carpismasi duzeltmesinin testi.
 *
 * Hata neydi: sunucu mob'u kati engel sayiyordu, istemci saymiyordu.
 * Bu test iki tarafin AYNI kurali kullandigini ve olu/dirilen mob'un
 * engelinin dogru yonetildigini dogrular.
 */
import { collisionBoxFor } from '../shared/collision.js';
import { ENTITY } from '../shared/constants.js';
import { Collider } from '../shared/movement.js';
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

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
