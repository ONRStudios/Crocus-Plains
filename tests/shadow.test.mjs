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
const duvar = { tile: (tx, ty) => tx === 5 && ty !== 5, rects: [] };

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
  hasLineOfSight(40, 40, 82, 40, { tile: (tx) => tx === 5, rects: [] }) === true, 'hedef x=82 -> kare 5');

const poly = visibilityPolygon(40, 40, 100, duvar, 16);
ok('8. Cokgen isin sayisi kadar nokta veriyor', poly.length === 16 * 2, `${poly.length / 2} nokta`);
/* Noktalar aciya gore sirali ama hangi acidan basladigi onemli degil -
 * en sagdaki ve en soldaki noktaya bak. */
const xler = Array.from({ length: poly.length / 2 }, (_, i) => poly[i * 2]);
ok('9. Cokgenin sag ucu duvara dayanmis', Math.abs(Math.max(...xler) - 80) < 0.01, `x=${Math.max(...xler).toFixed(1)}`);
ok('10. Sol ucu menzil sonunda', Math.abs(Math.min(...xler) - (40 - 100)) < 0.01, `x=${Math.min(...xler).toFixed(1)}`);
ok('11. Varsayilan isin sayisi makul (64-256)', SHADOW_RAYS >= 64 && SHADOW_RAYS <= 256, `${SHADOW_RAYS}`);

/* Maliyet siniri: bir isin en fazla kac kare okur? Mesale 76 px -> 5 kare,
 * en genis isik 132 px -> 9 kare. Sayac 20'yi gecmemeli. */
{
  let sayac = 0;
  castRay(40, 40, 1, 0, 132, { tile: () => { sayac++; return false; }, rects: [] });
  ok('12. Bir isin menzil boyunca en fazla ~9 kare okuyor', sayac <= 12, `${sayac} kare`);
}

/* ==========================================================================
 * 1b) ENTITY KUTULARI: PIKSEL HASSASIYETI
 *
 * Ilk surumde agac govdesi (10 px) kareye yuvarlaniyordu ve 16 px'lik kaba
 * bir golge dusuruyordu. Simdi kutuya analitik kesisim: golge tam kutunun
 * genisliginde. Kullanici "begenmezsem eskiye doneriz" dedi - test de
 * tam olarak neyin degistigini kayda geciriyor.
 * ========================================================================== */
console.log('\n--- entity kutusu: piksel hassasiyeti ---');
{
  // Isik (100,100). Govde: 10 px genis, x 155..165, y 92..100 (ayak 100)
  const govde = { l: 155, t: 92, r: 165, b: 100 };
  const occ = { tile: () => false, rects: [govde] };

  ok('12b. Isin kutunun KENARINDA duruyor (kare kenarinda degil)',
    castRay(100, 96, 1, 0, 200, occ) === 55, `${castRay(100, 96, 1, 0, 200, occ)} px (kutu x=155)`);
  ok('12c. Kutunun ustunden gecen isin kesilmiyor',
    castRay(100, 80, 1, 0, 200, occ) === 200, 'y=80, kutu y 92..100');
  ok('12d. Kutunun altindan gecen isin kesilmiyor',
    castRay(100, 104, 1, 0, 200, occ) === 200, 'y=104');

  /* Isik kutunun ICINDEYSE kutu onu kesmez: kamp atesi kendi carpisma
   * kutusunun ustunde durur, kendi kutusunda olmemeli. */
  ok('12e. Kendi kutusunun icindeki isik kesilmiyor',
    castRay(160, 96, 1, 0, 50, occ) === 50 && castRay(160, 96, -1, 0, 50, occ) === 50);

  /* KOSE ISINLARI: cokgen kutunun koselerine isin ekliyor - 128 esit isina
   * ek olarak 4 kose x 2. Ince govdenin golgesi iki isin arasinda kaybolmaz. */
  const cokgen = visibilityPolygon(100, 96, 132, occ);
  ok('12f. Yakin kutu cokgene kose isinlari ekliyor', cokgen.length / 2 > SHADOW_RAYS,
    `${cokgen.length / 2} nokta (${SHADOW_RAYS} + koseler)`);

  /* Golge genisligi: kutunun arkasinda (x=180) hangi y'ler karanlik?
   * Isiktan kutunun ust ve alt kosesinden gecen dogrular x=180'de nerede?
   * ust: (100,96)->(155,92): egim -4/55 -> y = 96 - 80*4/55 = 90.2
   * alt: (100,96)->(155,100): egim 4/55 -> y = 101.8
   * Yani golge ~11.6 px genis - 16 degil. */
  const golgeli = (py) => !hasLineOfSight(100, 96, 180, py, occ);
  ok('12g. Golge kutunun genisliginde (~12 px), kare genisliginde degil (16)',
    golgeli(96) && golgeli(91) && golgeli(101) && !golgeli(88) && !golgeli(104),
    'x=180: y 91..101 karanlik, 88 ve 104 aydinlik');

  /* Uzak kose isin dogurmaz - yaricap disindaki kutu icin bosuna hesap yok. */
  const uzak = visibilityPolygon(100, 96, 30, occ);
  ok('12h. Yaricap disindaki kutu kose isini eklemiyor', uzak.length / 2 === SHADOW_RAYS);
}

/* ==========================================================================
 * 1c) ON YUZ KURALI (BLOK W2): isik ONDEYSE nesnenin yuzu aydinlanir,
 *     golge ARKASINA duser
 *
 * Hafif egik bakista sprite dikey bir tabela, golge zemine duser. Isin
 * ayak izinin YAKIN kenarinda durunca nesne kendi golgesinin icinde
 * kaliyordu - onunde mesale yanan ev karanlik duruyordu. Simdi alttan
 * giren isin ayak izinin UZAK kenarina kadar gidiyor.
 * ========================================================================== */
console.log('\n--- on yuz kurali ---');
{
  // Duvar karesi (5,3): x 80..96, y 48..64. Isik altinda (88, 100).
  const tekDuvar = { tile: (tx, ty) => tx === 5 && ty === 3, rects: [] };
  const alttan = castRay(88, 100, 0, -1, 200, tekDuvar);
  ok('12l. Alttan gelen isin duvar karesinin UZAK (ust) kenarinda duruyor',
    alttan === 52, `${alttan} px (alt kenar 36, ust kenar 52)`);

  const ustten = castRay(88, 20, 0, 1, 200, tekDuvar);
  ok('12m. Ustten gelen isin (isik arkada) YAKIN kenarda duruyor',
    ustten === 28, `${ustten} px (ust kenar 28)`);

  const yandan = castRay(40, 56, 1, 0, 200, tekDuvar);
  ok('12n. Yandan gelen isin yakin kenarda duruyor (yan yuz gorunmez)',
    yandan === 40, `${yandan} px (sol kenar 40)`);

  // Entity kutusu: x 150..160, y 92..100. Isik altinda (155, 130).
  const kutu = { tile: () => false, rects: [{ l: 150, t: 92, r: 160, b: 100 }] };
  const kAlt = castRay(155, 130, 0, -1, 200, kutu);
  ok('12o. Kutuya alttan giren isin kutunun ust kenarinda duruyor',
    kAlt === 38, `${kAlt} px (alt 30, ust 38)`);
  const kUst = castRay(155, 60, 0, 1, 200, kutu);
  ok('12p. Kutuya ustten giren isin ust kenarda duruyor (arkadan isik)',
    kUst === 32, `${kUst} px`);
  const kYan = castRay(100, 96, 1, 0, 200, kutu);
  ok('12q. Kutuya yandan giren isin yakin kenarda duruyor',
    kYan === 50, `${kYan} px`);

  /* GOLGE YINE DE ARKADA: duvarin hemen arkasinda duran oyuncu isikta
   * DEGIL - isin duvarin ust kenarinda bitti, oyuncunun karesine girmedi. */
  ok('12r. Duvarin arkasindaki oyuncu yine karanlikta (LOS yok)',
    hasLineOfSight(88, 100, 88, 40, tekDuvar) === false, 'oyuncu (88,40) = kare (5,2)');
  ok('12s. Duvarin onundeki oyuncu isikta',
    hasLineOfSight(88, 100, 88, 70, tekDuvar) === true);
}

/* Kapatma dugmesi: kullanici begenmezse ESKI SISTEM tek satirla geri gelir. */
{
  const lights = oku('data/lights.json');
  const r = fs.readFileSync(`${ROOT}/client/js/render/renderer.js`, 'utf8');
  const s = fs.readFileSync(`${ROOT}/server/game/scene.js`, 'utf8');
  ok('12i. Golge dugmesi veride ve ACIK', lights.shadows === true);
  ok('12j. Istemci dugmeye bakiyor (kapaliysa duz daire)',
    r.includes("Data.lights?.shadows === false) return null"));
  ok('12k. Sunucu dugmeye bakiyor (kapaliysa menzil yeter)',
    s.includes('this.content.lights?.shadows !== false'));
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
  const kutuVar = (tx, ty) => col.occluders(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, 8).rects.length > 0;
  ok('21. Bos karede opak kutu yok', !kutuVar(...bos));

  const agacKutu = collisionBoxFor(ENTITY.NODE, { collision: { w: 10, h: 8 } });
  const v0 = col.version;
  col.addBlocker(1, { x: 50 * TILE_SIZE + 8, y: 50 * TILE_SIZE + 16, w: agacKutu.w, h: agacKutu.h, opaque: occludesLight(ENTITY.NODE) });
  ok('22. Agac govdesi engel listesine giriyor', kutuVar(...bos));
  ok('23. Opak engel eklenince surum artiyor (onbellek yenilensin)', col.version > v0);

  const v1 = col.version;
  col.addBlocker(2, { x: 51 * TILE_SIZE + 8, y: 50 * TILE_SIZE + 16, w: 14, h: 6, opaque: occludesLight(ENTITY.MOB) });
  ok('24. Domuz engel listesine GIRMIYOR', !kutuVar(51, 50));
  ok('25. Opak olmayan engel surumu ARTIRMIYOR (bosuna hesap yok)', col.version === v1);

  col.removeBlocker(1);
  ok('26. Agac kesilince listeden dustu ve surum artti',
    !kutuVar(...bos) && col.version > v1);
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
    r.includes("from '/shared/shadow.js'") && r.includes('visibilityPolygon(x, y, r, occ)')
    && r.includes('lc.clip()'));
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

  /* ON YUZLER (BLOK W2): golge dusuren nesnenin sprite'i, onundeki ve ona
   * ulasan isikla aydinlanir. Siluet = sprite'in kendisi destination-out
   * ile cizilir; saydam piksellerden gorunen arkadaki zemin golgede kalir. */
  const govde = r.slice(r.indexOf('_drawLitFaces(lc, list, isiklar, timeMs) {'), r.indexOf('  _drawShots(ctx) {'));
  ok('33b. On yuz gecisi var ve isik listesinden SONRA cagriliyor',
    r.includes('this._drawLitFaces(lc, list, isiklar, timeMs);') && govde.length > 0);
  ok('33c. Sadece golge dusuren ve kati nesneler aydinlaniyor',
    govde.includes('occludesLight(it.e.t)') && govde.includes('_collisionBoxOf(it.e)'));
  ok('33d. Isik ONDE mi diye bakiliyor (ekranda asagida, ON_YUZ_PAY payiyla)',
    govde.includes('ON_YUZ_PAY') && r.includes('const ON_YUZ_PAY = 12'));
  ok('33e. Isik nesneye ULASIYOR mu diye isin atiliyor (kendi kutusu haric)',
    govde.includes('hasLineOfSight(L.wx, L.wy, it.wx, it.wy, digerleri)')
    && govde.includes('rc.id !== it.e.id'));
  ok('33f. Siluet sprite\'in kendisiyle siliniyor (destination-out + _drawEntity)',
    govde.includes("'destination-out'") && govde.includes('this._drawEntity(lc, it, timeMs)'));
  ok('33g. Parlaklik zeminle ayni basamaklardan (LIGHT_BANDS)',
    govde.includes('LIGHT_BANDS') && govde.includes('LIGHT_BAND_ALPHA'));
}

/* Oyuncunun kendi halesi SIFIR (kullanici karari). */
const lights = oku('data/lights.json');
ok('34. Mesalesiz oyuncunun halesi yok', lights.player?.aura === 0, `aura=${lights.player?.aura}`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
