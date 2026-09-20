/**
 * GOLGELI ISIK (BLOK W) - sunucu gerekmez.
 *
 * "Isik duvardan, kayadan, agac govdesinden gecmez." Uc katman sinaniyor:
 *
 *   1. ISIN ATMA (shared/shadow.js) - gercek fonksiyonlar, sahte izgara.
 *      Isin opak karede duruyor mu, kendi karesi saydam mi, cokgen dogru mu?
 *   2. NE OPAK, NE DEGIL - su kati ama saydam; canli yol keser ama golge
 *      dusurmez. Kural iki dosyada (tiles.js, collision.js), gercek harita
 *      uzerinde dogrulaniyor.
 *   3. ISTEMCI CIZIMI - kaynak uzerinden: cokgen gercekten kirpiyor mu,
 *      onbellek engel surumune bakiyor mu?
 *
 * Sunucu tarafi (_refreshDarkness'in isin atmasi) tests/daylight.test.mjs
 * icinde, gercek fonksiyonla.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { castRay, visibilityPolygon, hasLineOfSight, SHADOW_RAYS } from '../shared/shadow.js';
import { lightPassesTile } from '../shared/tiles.js';
import { occludesLight, collisionBoxFor } from '../shared/collision.js';
import { Collider } from '../shared/movement.js';
import { TiledMap } from '../shared/tiledMap.js';
import { ENTITY, TILE_SIZE } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== GOLGELI ISIK (BLOK W) ===\n');

/* ==========================================================================
 * 1) ISIN ATMA - sahte izgara: x=5 sutunu duvar, (5,5) karesi kapi
 * ========================================================================== */
console.log('--- isin atma ---');
const duvar = (tx, ty) => tx === 5 && ty !== 5;

ok('1. Isin opak karede duruyor (kare KENARINDA, icinde degil)',
  castRay(40, 40, 1, 0, 200, duvar) === 40, `${castRay(40, 40, 1, 0, 200, duvar)} px (duvar x=80, isik x=40)`);
ok('2. Onunde engel yoksa isin menzil sonuna gidiyor',
  castRay(40, 40, -1, 0, 30, duvar) === 30);
ok('3. Capraz isin da duvara takiliyor',
  castRay(40, 40, Math.SQRT1_2, Math.SQRT1_2, 200, duvar) < 200);

/* ISIGIN KENDI KARESI SAYDAM: duvara asili mesale duvarin icinde dogar,
 * dogdugu yerde olmemeli. */
ok('4. Isigin kendi karesi saydam (duvarin icindeki mesale disari sizar)',
  castRay(88, 40, 1, 0, 50, duvar) === 50, `${castRay(88, 40, 1, 0, 50, duvar)} px`);

ok('5. Kapidan bakinca gorus var',
  hasLineOfSight(40, 88, 120, 88, duvar) === true);
ok('6. Duvardan bakinca gorus yok',
  hasLineOfSight(40, 40, 120, 40, duvar) === false);
ok('7. Hedefin kendi karesi saydam (oyuncu kati karede duramaz ama kural bu)',
  hasLineOfSight(40, 40, 82, 40, (tx, ty) => tx === 5) === true, 'hedef x=82 -> kare 5');

const poly = visibilityPolygon(40, 40, 100, duvar, 16);
ok('8. Cokgen isin sayisi kadar nokta veriyor', poly.length === 16 * 2, `${poly.length / 2} nokta`);
ok('9. Cokgenin sag ucu duvara dayanmis', Math.abs(poly[0] - 80) < 0.01, `x=${poly[0].toFixed(1)}`);
ok('10. Sol ucu menzil sonunda', Math.abs(poly[16] - (40 - 100)) < 0.01, `x=${poly[16].toFixed(1)}`);
ok('11. Varsayilan isin sayisi makul (64-256)', SHADOW_RAYS >= 64 && SHADOW_RAYS <= 256, `${SHADOW_RAYS}`);

/* Maliyet siniri: bir isin en fazla kac kare okur? Mesale 76 px -> 5 kare,
 * en genis isik 132 px -> 9 kare. Sayac 20'yi gecmemeli. */
{
  let sayac = 0;
  castRay(40, 40, 1, 0, 132, () => { sayac++; return false; });
  ok('12. Bir isin menzil boyunca en fazla ~9 kare okuyor', sayac <= 12, `${sayac} kare`);
}

/* ==========================================================================
 * 2) NE OPAK, NE DEGIL
 * ========================================================================== */
console.log('\n--- opak / saydam ---');

ok('13. Su kati ama SAYDAM - kiyidaki mesale suyu aydinlatir',
  lightPassesTile('water') && lightPassesTile('water_deep') && lightPassesTile('water_a2'));
ok('14. Duvar, kaya, cit opak',
  !lightPassesTile('wall_stone') && !lightPassesTile('cliff_face') && !lightPassesTile('fence_h'));

ok('15. Canli golge dusurmez (yuruyen domuzun arkasi kararmasin)',
  !occludesLight(ENTITY.MOB) && !occludesLight(ENTITY.PLAYER) && !occludesLight(ENTITY.DROP));
ok('16. Agac, yapi, istasyon golge dusurur',
  occludesLight(ENTITY.NODE) && occludesLight(ENTITY.BUILD) && occludesLight(ENTITY.STATION));

/* Gercek harita: opaque izgarasi collision'dan turuyor, su haric. */
{
  const map = new TiledMap(oku('assets/maps/meadowbrook.tmj'), 'meadowbrook');
  let kati = 0, opak = 0, saydamKati = 0;
  for (let i = 0; i < map.collision.length; i++) {
    if (map.collision[i]) kati++;
    if (map.opaque[i]) opak++;
    if (map.collision[i] && !map.opaque[i]) saydamKati++;
  }
  ok('17. Haritada opak izgara var ve katidan kucuk', opak > 0 && opak < kati,
    `kati ${kati}, opak ${opak}, saydam-kati (su) ${saydamKati}`);
  ok('18. Opak olan her kare kati (tersi degil)',
    [...map.opaque].every((o, i) => !o || map.collision[i]));
  // Nehirdeki olta yeri karesi: kati ama saydam
  ok('19. Nehir karesi kati ama isigi kesmiyor',
    map.isSolidTile(36, 23) && !map.isOpaqueTile(36, 23));
  ok('20. Harita disi isigi kesiyor', map.isOpaqueTile(-1, 0) && map.isOpaqueTile(0, 9999));

  /* Collider: harita + engeller. Agac govdesi opak, domuz degil. */
  const col = new Collider(map);
  const bos = [50, 50];                                       // (50,50) acik cayir
  ok('21. Bos kare isigi kesmiyor', !col.opaqueTile(...bos));

  const agacKutu = collisionBoxFor(ENTITY.NODE, { collision: { w: 10, h: 8 } });
  const v0 = col.version;
  col.addBlocker(1, { x: 50 * TILE_SIZE + 8, y: 50 * TILE_SIZE + 16, w: agacKutu.w, h: agacKutu.h, opaque: occludesLight(ENTITY.NODE) });
  ok('22. Agac govdesi kareyi opak yapiyor', col.opaqueTile(...bos));
  ok('23. Opak engel eklenince surum artiyor (onbellek yenilensin)', col.version > v0);

  const v1 = col.version;
  col.addBlocker(2, { x: 51 * TILE_SIZE + 8, y: 50 * TILE_SIZE + 16, w: 14, h: 6, opaque: occludesLight(ENTITY.MOB) });
  ok('24. Domuz kareyi opak YAPMIYOR', !col.opaqueTile(51, 50));
  ok('25. Opak olmayan engel surumu ARTIRMIYOR (bosuna hesap yok)', col.version === v1);

  col.removeBlocker(1);
  ok('26. Agac kesilince kare yeniden saydam ve surum artti',
    !col.opaqueTile(...bos) && col.version > v1);
}

/* ==========================================================================
 * 3) ISTEMCI CIZIMI (kaynak uzerinden - tarayici yollari ice aktarilamaz)
 * ========================================================================== */
console.log('\n--- istemci cizimi ---');
{
  const r = fs.readFileSync(`${ROOT}/client/js/render/renderer.js`, 'utf8');
  const w = fs.readFileSync(`${ROOT}/client/js/world.js`, 'utf8');
  const s = fs.readFileSync(`${ROOT}/server/game/scene.js`, 'utf8');

  ok('27. Isik daire degil GORUS COKGENIYLE kirpiliyor',
    r.includes("import { visibilityPolygon } from '/shared/shadow.js'") && r.includes('lc.clip()'));
  ok('28. Cokgen onbellekte, engel surumune bagli',
    r.includes('c.ver === col.version') && r.includes('this._golgeler'));
  ok('29. Sahne degisince onbellek bosaliyor', r.includes('this._golgeler.clear()'));
  ok('30. Istemci engeli kaydederken opak bayragini yaziyor', w.includes('opaque: occludesLight(e.t)'));
  ok('31. Sunucu engeli kaydederken opak bayragini yaziyor', s.includes('opaque: occludesLight(e.type)'));
  ok('32. Sunucu "isikta miyim"a isinla cevap veriyor',
    s.includes("import { hasLineOfSight } from '../../shared/shadow.js'") && s.includes('ulasir(l.x, l.y)'));

  /* Titreme tohumu metin anahtarla da calismali. Eskiden 'fire123' % 89
   * NaN veriyordu ve yildirim ateslerinin isigi hic cizilmiyordu. */
  ok('33. Metin anahtarli isik (yildirim atesi) artik NaN yaricap uretmiyor',
    r.includes('tohumSayisi(tohum0)') && !r.includes('const tohum = (tohum0 % 89)'));
}

/* Oyuncunun kendi halesi SIFIR (kullanici karari). */
const lights = oku('data/lights.json');
ok('34. Mesalesiz oyuncunun halesi yok', lights.player?.aura === 0, `aura=${lights.player?.aura}`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
