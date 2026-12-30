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
import { lightPassesTile, tileIsFace, tileShadowTable, TILE_NAMES } from '../shared/tiles.js';
import { occludesLight, collisionBoxFor, shadowRectsFor } from '../shared/collision.js';
import { Collider } from '../shared/movement.js';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { nesneleriCoz } from '../shared/nesne.js';
import { ENTITY, TILE_SIZE } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
/** Gercek Meadowbrook, karo setleriyle (yeni harita meadow_* setleri; engel turu karodan). */
const MB = 'assets/maps/meadowbrook.tmj';
const gercekHarita = (opts = {}) => {
  const j = oku(MB);
  return new TiledMap(j, MB, { tilesetDefs: readTilesetDefs(j, path.join(ROOT, MB)), ...opts });
};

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
 * 1c) ISIN HER YONDEN YAKIN KENARDA DURUR
 *
 * Bir ara "alttan giren isin uzak kenara gitsin" denendi (on yuz
 * aydinlansin diye). Duvarlarda kare kare kirik golgeler ve aydinlik
 * catilar birakti - cunku yuz aydinlatmasi isinin isi degil. Isin zemin
 * golgesini belirler, o kadar. Yuz, cizimde ayaginin dibindeki zeminin
 * isigini alir (renderer._drawLitFaces).
 * ========================================================================== */
console.log('\n--- isin yakin kenarda durur ---');
{
  // Duvar karesi (5,3): x 80..96, y 48..64.
  const tekDuvar = { tile: (tx, ty) => tx === 5 && ty === 3, rects: [] };
  ok('12l. Alttan gelen isin duvar karesinin ALT (yakin) kenarinda duruyor',
    castRay(88, 100, 0, -1, 200, tekDuvar) === 36, `${castRay(88, 100, 0, -1, 200, tekDuvar)} px (alt kenar 36)`);
  ok('12m. Ustten gelen isin ust kenarda duruyor',
    castRay(88, 20, 0, 1, 200, tekDuvar) === 28);
  ok('12n. Yandan gelen isin yan kenarda duruyor',
    castRay(40, 56, 1, 0, 200, tekDuvar) === 40);

  const kutu = { tile: () => false, rects: [{ l: 150, t: 92, r: 160, b: 100 }] };
  ok('12o. Kutuya alttan gelen isin alt kenarda duruyor',
    castRay(155, 130, 0, -1, 200, kutu) === 30, `${castRay(155, 130, 0, -1, 200, kutu)} px`);
  ok('12p. Kutuya ustten gelen isin ust kenarda duruyor',
    castRay(155, 60, 0, 1, 200, kutu) === 32);
  ok('12q. Kutuya yandan gelen isin yan kenarda duruyor',
    castRay(100, 96, 1, 0, 200, kutu) === 50);

  /* Duvarin arkasinda duran oyuncu isikta DEGIL, onundeki isikta. */
  ok('12r. Duvarin arkasindaki oyuncu karanlikta (LOS yok)',
    hasLineOfSight(88, 100, 88, 40, tekDuvar) === false);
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

/* ON YUZ / CATI (BLOK W2): duvarin yuzu aydinlanir, ustu (cati) aydinlanmaz -
 * yerdeki isik yatay bir yuzeye dusmez. */
ok('14b. Duvar yuzu, ucurum yuzu ve cit ON YUZ sayiliyor',
  tileIsFace('wall_stone') && tileIsFace('cliff_face') && tileIsFace('fence_h') && tileIsFace('fence_v'));
ok('14c. Cati ve duvar ustu YUZ DEGIL - aydinlanmaz',
  !tileIsFace('wall_stone_top') && !tileIsFace('roof_red') && !tileIsFace('cliff_top') && !tileIsFace('grass'));

ok('15. Canli golge dusurmez (yuruyen domuzun arkasi kararmasin)',
  !occludesLight(ENTITY.MOB) && !occludesLight(ENTITY.PLAYER) && !occludesLight(ENTITY.DROP));
ok('16. Agac, yapi, istasyon golge dusurur',
  occludesLight(ENTITY.NODE) && occludesLight(ENTITY.BUILD) && occludesLight(ENTITY.STATION));

/* Gercek harita: opaque izgarasi collision'dan turuyor, su haric. */
{
  const map = gercekHarita();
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
  // Golun ortasi (56,27): kati ama saydam
  ok('19. Su karesi kati ama isigi kesmiyor',
    map.isSolidTile(56, 27) && !map.isOpaqueTile(56, 27));
  ok('20. Harita disi isigi kesiyor', map.isOpaqueTile(-1, 0) && map.isOpaqueTile(0, 9999));

  /* Collider: harita + engeller. Agac govdesi opak, domuz degil. */
  const col = new Collider(map);
  const bos = [20, 10];                                       // (20,10) acik cayir (Kale'nin batisi)
  const kutuVar = (tx, ty) => col.occluders(tx * TILE_SIZE + 8, ty * TILE_SIZE + 8, 8).rects.length > 0;
  ok('21. Bos karede opak kutu yok', !kutuVar(...bos));

  const agacKutu = collisionBoxFor(ENTITY.NODE, { collision: { w: 10, h: 8 } });
  const v0 = col.version;
  col.addBlocker(1, { x: 20 * TILE_SIZE + 8, y: 10 * TILE_SIZE + 16, w: agacKutu.w, h: agacKutu.h, opaque: occludesLight(ENTITY.NODE) });
  ok('22. Agac govdesi engel listesine giriyor', kutuVar(...bos));
  ok('23. Opak engel eklenince surum artiyor (onbellek yenilensin)', col.version > v0);

  const v1 = col.version;
  col.addBlocker(2, { x: 21 * TILE_SIZE + 8, y: 10 * TILE_SIZE + 16, w: 14, h: 6, opaque: occludesLight(ENTITY.MOB) });
  ok('24. Domuz engel listesine GIRMIYOR', !kutuVar(21, 10));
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
    && fs.readFileSync(`${ROOT}/client/js/render/isikResmi.js`, 'utf8').includes('g.clip()'));   // goruntusu: tests/isik-dither.test.mjs 5.4
  ok('28. Cokgen onbellekte, engel surumune bagli',
    r.includes('c.ver === col.version') && r.includes('this._golgeler'));
  ok('29. Sahne degisince onbellek bosaliyor', r.includes('this._golgeler.clear()'));
  ok('30. Istemci engeli golge iziyle kaydediyor (opaque + shadow)',
    w.includes('shadowRectsFor(e.t, this._defOf(e)') && w.includes('opaque: !!golge, shadow: golge'));
  ok('31. Sunucu engeli golge iziyle kaydediyor (ayni kural, ayni yer)',
    s.includes('shadowRectsFor(e.type, e.def, opts)') && s.includes('opaque: !!golge, shadow: golge'));
  ok('32. Sunucu "isikta miyim"a isinla cevap veriyor',
    /import \{[^}]*\bhasLineOfSight\b[^}]*\} from '\.\.\/\.\.\/shared\/shadow\.js'/.test(s) && s.includes('ulasir(l.x, l.y)'));

  /* Titreme tohumu metin anahtarla da calismali. Eskiden 'fire123' % 89
   * NaN veriyordu ve yildirim ateslerinin isigi hic cizilmiyordu. */
  ok('33. Metin anahtarli isik (yildirim atesi) artik NaN yaricap uretmiyor',
    r.includes('isikTohumu(tohum0)') && !r.includes('const tohum = (tohum0 % 89)'));

  /* ON YUZLER (BLOK W2): her sprite, AYAGININ DIBINDEKI zemin satirinin
   * isigini alir. Satir cokgenden geliyor: surekli, butun isiklarin toplami,
   * gorunurlugu icinde. Sprite'in ustune dikey surulur, alfa kanaliyla
   * maskelenir - saydam piksellerden gorunen arkadaki zemin golgede kalir. */
  const t = fs.readFileSync(`${ROOT}/client/js/render/tilemap.js`, 'utf8');
  const govde = r.slice(r.indexOf('_drawLitFaces(lc, list, timeMs, guc = 1, isiklar = null, kaynak = this.lightCanvas) {'), r.indexOf('  /**\n   * Maske uygun entity\'nin tek parca PNG'));
  ok('33b. On yuz gecisi var ve isik delmesinden SONRA cagriliyor',
    r.includes('this._drawLitFaces(lc, list, timeMs, guc, isiklar, ') && govde.length > 0
    && r.indexOf('this._drawLitFaces(lc, list, timeMs, guc, isiklar, ') > r.indexOf('this._punchLight(lc, L.wx'));
  ok('33c. Yuz, TABAN SERIDINDEN geliyor (isik maskesinden 1 px satir, sprite boyuna gerdirilir)',
    govde.includes('yuz.drawImage(kaynak, kx, satir, kw, 1, p.x, p.y + ust, p.w, p.h - ust)'));
  ok('33d. Serit sprite\'in KENDI alfasina hapsediliyor, sonra maskeden siliniyor',
    govde.includes("'destination-in'") && govde.includes("'destination-out'") && govde.includes('sayfa.yerlestir(gruplar.flat(), W, H)'));
  ok('33e. HARITA YUZLERI de aydinlaniyor (duvar, ucurum, cit dizileri)',
    govde.includes('this.tilemap.faceRuns(this.cam)') && t.includes('faceRuns(cam) {') && t.includes('tileIsFace('));
  ok('33f. BUTUN entity\'ler yuz gecisine giriyor - canli ve oyuncu dahil',
    govde.includes('for (const it of list)') && !govde.includes('occludesLight(it.e.t)')
    && r.includes('case ENTITY.PLAYER:\n      case ENTITY.NPC: return characterFrameSize'));
  ok('33g. Ornekleme genisligi AYAK IZI (carpisma kutusu), sprite genisligi degil',
    govde.includes('this.world._collisionBoxOf(it.e)?.w'));
  ok('33h. Yuzun karanligi yalniz zemin seridinden gelir: ustune gradyan ya da dolgu surulmez',
    !govde.includes('createLinearGradient') && !govde.includes('.fillRect(') && !govde.includes("'source-atop'"));
  ok('33i. Isin artik on yuz icin uzak kenara GITMIYOR (shared/shadow.js)',
    !fs.readFileSync(`${ROOT}/shared/shadow.js`, 'utf8').includes('alttan ?'));
}

/* Oyuncunun kendi halesi SIFIR (kullanici karari). */
const lights = oku('data/lights.json');
ok('34. Mesalesiz oyuncunun halesi yok', lights.player?.aura === 0, `aura=${lights.player?.aura}`);

/* ==========================================================================
 * 4) GOLGE IZI (BLOK W4) - "isigi TAM OLARAK nerede keser?"
 *
 * Eskiden golge izi = carpisma kutusu (tek kutu, yurumeyle ayni sey) ya da
 * tum 16x16 kare. Artik tanimda ayri bir alan var ve BIRDEN COK parca
 * olabilir: citin iki direginin arasindan isik gecmeli.
 * ========================================================================== */
console.log('\n--- golge izi (W4) ---');

const agacDef = { collision: { w: 10, h: 8 } };
const govde = shadowRectsFor(ENTITY.NODE, agacDef);
ok('35. Alan yoksa golge izi CARPISMA KUTUSU - eski davranis surer',
  govde?.length === 1 && govde[0].w === 10 && govde[0].h === 8 && govde[0].x === 0 && govde[0].y === 0);

const citDef = { collision: { w: 16, h: 10 }, shadow: ['###.........###', '###.........###', '###.........###'] };
const direkler = shadowRectsFor(ENTITY.BUILD, citDef);
ok('36. Iki parcali golge izi iki dikdortgen veriyor',
  direkler?.length === 2 && direkler[0].x === -6 && direkler[1].x === 6 && direkler[0].w === 3);

ok('37. Bos liste = hic golge dusurmez',
  shadowRectsFor(ENTITY.NODE, { collision: { w: 10, h: 8 }, shadow: [] }) === null);
ok('38. Carpismasi olmayan sey de golge dusurebilir (cali)',
  shadowRectsFor(ENTITY.NODE, { shadow: ['######', '######', '######', '######'] })?.length === 1);
ok('39. Canli ve oyuncu golge dusurmez (kural degismedi)',
  shadowRectsFor(ENTITY.MOB, { collision: { w: 8, h: 6 } }) === null
  && shadowRectsFor(ENTITY.PLAYER, {}) === null);
ok('40. Acik kapi isigi de kesmez',
  shadowRectsFor(ENTITY.BUILD, { kind: 'gate', collision: { w: 16, h: 10 } }, { open: true }) === null);
{
  /* Eski parca yazimi ({x,y,w,h}) KALKTI - tek yazim cizim. Yanlislikla
   * yazilirsa sessizce golgesiz kalmasin: hic yazilmamis gibi carpisma
   * kutusu kullanilir (ve uyari basilir). */
  const eskiUyari = console.warn; console.warn = () => {};
  const eski = shadowRectsFor(ENTITY.NODE, { collision: { w: 10, h: 8 }, shadow: [{ w: 6, h: 5 }] });
  console.warn = eskiUyari;
  ok('41. Eski parca yazimi artik OKUNMUYOR - carpisma kutusuna doner',
    JSON.stringify(eski) === JSON.stringify([{ x: 0, y: 0, w: 10, h: 8 }]), JSON.stringify(eski));
}

/* --- Collider: parcalar ayri ayri engel olur ---------------------------- */
const bosHarita = { isOpaqueTile: () => false, rectBlocked: () => false };
const col = new Collider(bosHarita);
// (100, 100) ayaginda iki direkli cit: -6 ve +6, her biri 3 px
col.addBlocker(1, { x: 100, y: 100, w: 16, h: 10, opaque: true, shadow: direkler });
const engeller = col.occluders(100, 60, 120);
ok('42. Collider iki parcayi ayri dikdortgen olarak veriyor',
  engeller.rects.length === 2, `${engeller.rects.length} dikdortgen`);
/* Isik tam ustte (100, 60): direklerin arasindan (x=100) isin gecer,
 * diregin uzerinden (x=94) gecmez. */
ok('43. Isik direklerin ARASINDAN geciyor',
  castRay(100, 60, 0, 1, 80, engeller) === 80, `${castRay(100, 60, 0, 1, 80, engeller)} px`);
ok('44. Isik DIREGE carpiyor',
  castRay(94, 60, 0, 1, 80, engeller) < 80, `${castRay(94, 60, 0, 1, 80, engeller)} px`);

const col2 = new Collider(bosHarita);
col2.addBlocker(2, { x: 100, y: 100, w: 0, h: 0, opaque: true, shadow: [{ w: 6, h: 4 }] });
ok('45. Golgesi olup carpismasi olmayan sey yol KESMIYOR',
  col2.blocked(96, 94, 104, 100) === false);
ok('46. ...ama isigi kesiyor',
  col2.occluders(100, 60, 80).rects.length === 1);

/* --- Harita: kismi kareler --------------------------------------------- */
const TS = tileShadowTable(oku('data/tile_shadows.json'));
const CIT_H = TILE_NAMES.indexOf('fence_h') + 1;      // gid = indeks + firstgid(1)
const CIMEN = TILE_NAMES.indexOf('grass') + 1;
const DUVAR = TILE_NAMES.indexOf('wall_stone') + 1;

function sahteHarita(kareler, tileShadows = TS) {
  const W = 8, H = 4;
  const zemin = new Array(W * H).fill(CIMEN);
  const dekor = new Array(W * H).fill(0);
  const kati = new Array(W * H).fill(0);
  for (const [tx, ty, gid] of kareler) { dekor[ty * W + tx] = gid; kati[ty * W + tx] = 1; }
  return new TiledMap({
    type: 'map', width: W, height: H, tilewidth: TILE_SIZE, tileheight: TILE_SIZE,
    tilesets: [{ firstgid: 1, source: '../tilesets/crocus_terrain.tsj' }],
    layers: [
      { type: 'tilelayer', name: 'ground', data: zemin },
      { type: 'tilelayer', name: 'decor', data: dekor },
      { type: 'tilelayer', name: 'collision', data: kati },
    ],
  }, 'test', { tileShadows });
}

const citHarita = sahteHarita([[2, 1, CIT_H], [3, 1, CIT_H], [4, 1, CIT_H]]);
ok('47. Cit karesi TAM KARE kapatmiyor (kismi)',
  citHarita.isOpaqueTile(3, 1) === false && citHarita.opaque[1 * 8 + 3] === 2);
ok('48. Yan yana uc cit karesi TEK dikdortgende birlesti',
  citHarita.shadowRects.length === 1 && citHarita.shadowRects[0].l === 32 && citHarita.shadowRects[0].r === 80,
  JSON.stringify(citHarita.shadowRects));

const ayrikHarita = sahteHarita([[1, 1, CIT_H], [5, 1, CIT_H]]);
ok('49. Ayri duran iki cit birlesmiyor', ayrikHarita.shadowRects.length === 2);

const duvarHarita = sahteHarita([[3, 1, DUVAR]]);
ok('50. Listede olmayan tile hala TAM KARE kesiyor (varsayilan degismedi)',
  duvarHarita.isOpaqueTile(3, 1) === true && duvarHarita.shadowRects.length === 0);

const citCol = new Collider(citHarita);
const citEngel = citCol.occluders(56, 8, 100);
/* Cit seridi tile icinde y=5..10, yani dunyada y=21..26 (ty=1 -> 16+5).
 * Ustten (y=8) asagi atilan isin serite carpar; seridin ALTINDAN yanlamasina
 * gecen isin carpmaz. */
ok('51. Harita citi isigi kesiyor',
  castRay(56, 8, 0, 1, 60, citEngel) < 60, `${castRay(56, 8, 0, 1, 60, citEngel)} px`);
ok('52. Citin serit disindaki bosluktan isik geciyor (kare tamamen kapali degil)',
  castRay(56, 18, 0, -1, 15, citEngel) === 15);

/* --- Gercek harita: kismi kareler -------------------------------------- *
 * Yeni Meadowbrook'ta cit 'alcak' (isigi kesmez); kismi kareler agac govdeleri
 * ('govde' cizimi). Govdeler birbirine bitismedigi icin seritler birlesmez
 * (birlesme 48'de sentetik citle sinanir). */
const gercek = gercekHarita({ tileShadows: TS });
const kismiSayi = gercek.opaque.reduce((a, v) => a + (v === 2 ? 1 : 0), 0);
ok('53. Gercek haritada agac govdesi kareleri kismi oldu',
  kismiSayi > 50 && gercek.shadowRects.length > 0,
  `${kismiSayi} kare -> ${gercek.shadowRects.length} dikdortgen`);
ok('54. Yaricap disindaki seritler sorguya girmiyor',
  (gercek.shadowRectsNear(0, 0, 32) || []).length < gercek.shadowRects.length);

/* --- GOVDE GOLGESI NESNENIN GOVDESINDEN BASLAR -------------------------- *
 * Kullanici: "yeni agaclarin golgesi tabanina gelmeli". Leke karenin ortasindaydi; buyuk haritada
 * agaclar kareye oturmaz, golge govdeden 11 px'e kadar kayip agaci havada gosteriyordu. */
for (const id of ['meadowbrook_ovasi', 'meadowbrook']) {
  const rel = `assets/maps/${id}.tmj`, tmj = oku(rel);
  const m = new TiledMap(tmj, rel, { tileShadows: TS, tilesetDefs: readTilesetDefs(tmj, `${ROOT}/${rel}`) });
  const govdeler = nesneleriCoz(m).filter((n) => n.props.engel === 'govde' && n.tabanPx), kotu = [];
  for (const n of govdeler) {
    const t = n.tabanPx, l = n.x + (n.flipX ? -(t.dx + t.w) : t.dx), u = n.y + t.dy, cx = l + t.w / 2, cy = u + t.h / 2;
    const s = m.shadowRectsNear(cx, cy, 1).filter((g) => g.l >= l - 0.01 && g.r <= l + t.w + 0.01 && g.t >= u - 0.01 && g.b <= u + t.h + 0.01);
    if (!s.some((g) => Math.abs(g.l - l) < 0.01 && Math.abs(g.r - l - t.w) < 0.01)) kotu.push(`${n.ad} ${(n.x / 16).toFixed(1)},${(n.y / 16).toFixed(1)}`);
  }
  ok(`54e. ${id}: her govdenin golgesi kendi tabanindan baslar`, govdeler.length > 20 && kotu.length === 0, `${govdeler.length} govde, ${kotu.length} kayik ${kotu.slice(0, 3).join(' | ')}`);
}
{
  // Nesnesiz 'govde' karesi (kullanici collision_elle'ye elle boyadi): karenin ortasindaki leke kalir
  const rel = 'assets/maps/meadowbrook.tmj', tmj = oku(rel), tanim = readTilesetDefs(tmj, `${ROOT}/${rel}`);
  const ts = tmj.tilesets.find((q) => /meadow_engel/.test(q.source)), no = oku('assets/tilesets/meadow_engel.tsj').tiles.find((q) => q.type === 'govde').id;
  tmj.layers = tmj.layers.filter((q) => q.type === 'tilelayer' && !/^collision/.test(q.name));
  tmj.layers.push({ type: 'tilelayer', name: 'collision_elle', properties: [{ name: 'collision', type: 'bool', value: true }], data: Array.from({ length: tmj.width * tmj.height }, (_, i) => (i === 5 * tmj.width + 7 ? ts.firstgid + no : 0)) });
  const m = new TiledMap(tmj, rel, { tileShadows: TS, tilesetDefs: tanim });
  ok('54f. Nesnesiz govde karesi eski lekesini korur', m.shadowRects.length === TS.govde.length && m.shadowRects.every((g) => g.l >= 7 * 16 && g.r <= 8 * 16 && g.t >= 5 * 16 && g.b <= 6 * 16), JSON.stringify(m.shadowRects));
}

/* --- AYAK SATIRI KENDI GOLGESININ SINIRIDIR ---------------------------- *
 *
 * Yuz aydinlatmasi (renderer._drawLitFaces) tabanin ONUNDEKI zemin satirini
 * ornekler, tam ayak satirini degil. Sebep burada olculuyor: golge izi
 * kutusunun ALT kenari tam ayak noktasindadir, yani ayak satiri golgenin
 * basladigi yerdir. Isik guneydeyse (nesnenin on yuzu isiga bakiyorsa) o
 * satirda yuvarlama bir piksel golgeye kayabilir ve butun on yuz kararir -
 * kullanici "ustteki kayalarin onu aydinlanmiyor" diye bildirdi. */
{
  const col3 = new Collider(bosHarita);
  col3.addBlocker(9, { x: 100, y: 100, w: 14, h: 8, opaque: true, shadow: [{ x: 0, y: 0, w: 14, h: 8 }] });
  const occ3 = col3.occluders(100, 140, 100);          // isik 40 px GUNEYDE
  ok('54b. Ayagin BIR PIKSEL ustu kendi golgesinde',
    hasLineOfSight(100, 140, 100, 99, occ3) === false);
  ok('54c. Ayagin ONU (bir piksel asagisi) aydinlik - yuz ornegi oradan alinir',
    hasLineOfSight(100, 140, 100, 101, occ3) === true);
  const r = fs.readFileSync(`${ROOT}/client/js/render/renderer.js`, 'utf8');
  ok('54d. Renderer serit satirini tabanin ONUNDEN aliyor (yuvarlama degil)',
    r.includes('const YUZ_ONU = 1;') && r.includes('Math.floor(p.sy) + (p.onu ?? YUZ_ONU)')
    && !r.includes('const satir = Math.round(sy);'));
}

/* Veri dosyasi saglam mi: adlar gercek, parcalar kare icinde */
const hamTablo = oku('data/tile_shadows.json');
/* gecerli adlar: eski set + yeni engel setinin karo tipleri (duvar, govde, ...) */
const gecerliAdlar = [...TILE_NAMES, ...oku('assets/tilesets/meadow_engel.tsj').tiles.map((t) => t.type)];
const bilinmeyen = Object.keys(hamTablo).filter((k) => !k.startsWith('_') && !gecerliAdlar.includes(k));
ok('55. tile_shadows.json icindeki her ad gercek bir tile',
  bilinmeyen.length === 0, bilinmeyen.join(', '));
const tasan = Object.entries(TS).flatMap(([ad, ps]) =>
  ps.filter((p) => p.x + p.w > TILE_SIZE || p.y + p.h > TILE_SIZE).map(() => ad));
ok('56. Parcalar tile sinirlarinin icinde', tasan.length === 0, tasan.join(', '));

/* ==========================================================================
 * GOLGE IZI CIZIMI (W5): koordinat yerine satir satir resim.
 *
 * Kullanici: "golge kodlarini alttan satir satir yapsak". '#' isigi keser,
 * '.' gecirir. Entity'de EN ALT satir ayak satiri, satirin ORTASI ayak
 * noktasi. Ayni sutunlardaki ardisik satirlar tek dikdortgen olur - yuvarlak
 * bir kutuk 5 degil 3 parca, isik hesabi sismez.
 * ========================================================================== */
console.log('\n--- golge izi cizimi (W5) ---');

const yuvarlak = ['.####.', '######', '######', '######', '.####.'];
const yp = shadowRectsFor(ENTITY.NODE, { shadow: yuvarlak });
ok('57. Yuvarlak kutuk UC parcaya donusuyor (ust serit, govde, alt serit)',
  JSON.stringify(yp) === JSON.stringify([
    { x: 0, y: -4, w: 4, h: 1 },
    { x: 0, y: -1, w: 6, h: 3 },
    { x: 0, y: 0, w: 4, h: 1 },
  ]), JSON.stringify(yp));

const kareCizim = shadowRectsFor(ENTITY.NODE, { shadow: ['######', '######', '######', '######', '######'] });
ok('58. Dolu kare cizim TEK dikdortgen, alt kenari ayakta',
  JSON.stringify(kareCizim) === JSON.stringify([{ x: 0, y: 0, w: 6, h: 5 }]), JSON.stringify(kareCizim));

const direkCizim = shadowRectsFor(ENTITY.BUILD, { shadow: ['###.......###', '###.......###', '###.......###'] });
ok('59. Cit direkleri: iki parca, ortanin iki yaninda',
  JSON.stringify(direkCizim) === JSON.stringify([{ x: -5, y: 0, w: 3, h: 3 }, { x: 5, y: 0, w: 3, h: 3 }]),
  JSON.stringify(direkCizim));

ok('60. Alttaki bos satir golgeyi ayaktan YUKARI kaydiriyor',
  JSON.stringify(shadowRectsFor(ENTITY.NODE, { shadow: ['##', '..'] })) === JSON.stringify([{ x: 0, y: -1, w: 2, h: 1 }]));
ok('61. Tamamen bos cizim = hic golge dusurmez',
  shadowRectsFor(ENTITY.NODE, { collision: { w: 10, h: 8 }, shadow: ['...', '...'] }) === null);
ok('62. Canli yine golge dusurmez (cizim olsa bile)',
  shadowRectsFor(ENTITY.MOB, { shadow: yuvarlak }) === null);

/* Asil fark: capraz isik. (100,100) ayakli 6x5 kutuk dunyada x 97..103,
 * y 95..100 kaplar. x+y = 192.5 dogrusu karenin SOL UST kosesini keser;
 * yuvarlakta o kose kesik (en kucuk x+y = 193), isin gecer. */
{
  const kosedenIsin = (shadow) => {
    const c = new Collider(bosHarita);
    c.addBlocker(1, { x: 100, y: 100, w: 0, h: 0, opaque: true, shadow });
    const occ = c.occluders(100, 100, 120);
    return castRay(80, 112.5, Math.SQRT1_2, -Math.SQRT1_2, 60, occ);
  };
  const kareIsin = kosedenIsin(kareCizim), yuvIsin = kosedenIsin(yp);
  ok('63. Kare kutugun KOSESI capraz isigi kesiyor', kareIsin < 60, `${kareIsin.toFixed(1)} px`);
  ok('64. Yuvarlak kutugun kesik kosesinden capraz isik GECIYOR', yuvIsin === 60, `${yuvIsin.toFixed(1)} px`);
}

/* --- Harita kareleri: cizim TAM 16x16, sol ust (0,0) ------------------- */
const citCizimi = Array.from({ length: 16 }, (_, y) => (y >= 5 && y < 10 ? '#'.repeat(16) : '.'.repeat(16)));
const tsCizim = tileShadowTable({ fence_h: citCizimi });
ok('65. Tile cizimi eski { x:0, y:5, w:16, h:5 } seridiyle ayni',
  JSON.stringify(tsCizim.fence_h) === JSON.stringify([{ x: 0, y: 5, w: 16, h: 5 }]), JSON.stringify(tsCizim.fence_h));
{
  const cizimHarita = sahteHarita([[2, 1, CIT_H], [3, 1, CIT_H], [4, 1, CIT_H]], tsCizim);
  ok('66. Cizimle tanimli cit sirasi da TEK dikdortgende birlesiyor',
    cizimHarita.shadowRects.length === 1, JSON.stringify(cizimHarita.shadowRects));
}
{
  const eskiUyari = console.warn; console.warn = () => {};
  const kotu = tileShadowTable({ fence_h: ['####', '####'] });
  console.warn = eskiUyari;
  ok('67. 16x16 olmayan tile cizimi YOK SAYILIR (tam kare varsayilani surer, isik sizmaz)',
    !('fence_h' in kotu));
}
{
  const eskiUyari = console.warn; console.warn = () => {};
  const eski = tileShadowTable({ fence_h: [{ x: 0, y: 5, w: 16, h: 5 }], fence_v: [] });
  console.warn = eskiUyari;
  ok('67b. Tile icin eski parca yazimi da OKUNMUYOR - kare tam kapatir',
    !('fence_h' in eski), JSON.stringify(eski));
  ok('67c. Bos liste ([]) hala "isigi hic kesmez" demek',
    Array.isArray(eski.fence_v) && eski.fence_v.length === 0);
}

/* --- Veri dosyalari: her cizim duzgun mu -------------------------------- */
{
  const hatalar = [];
  const cizimMi = (s) => Array.isArray(s) && s.length > 0 && s.every((x) => typeof x === 'string');
  const eskiYazim = (s) => Array.isArray(s) && s.length > 0 && !cizimMi(s);
  const denetle = (yer, cizim, tile) => {
    if (cizim.some((x) => /[^#.]/.test(x))) hatalar.push(`${yer}: sadece '#' ve '.' kullanilir`);
    if (new Set(cizim.map((x) => x.length)).size !== 1) hatalar.push(`${yer}: satirlar ayni uzunlukta olmali`);
    if (tile && (cizim.length !== TILE_SIZE || cizim[0].length !== TILE_SIZE)) hatalar.push(`${yer}: tile cizimi 16x16 olmali`);
  };
  let sayi = 0;
  for (const dosya of fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.json'))) {
    const gez = (o, yol) => {
      if (Array.isArray(o)) { o.forEach((v, i) => gez(v, `${yol}[${i}]`)); return; }
      if (!o || typeof o !== 'object') return;
      for (const [k, v] of Object.entries(o)) {
        if (k === 'shadow' && cizimMi(v)) { sayi++; denetle(`${dosya} ${yol}.${o.id || ''}`, v, false); }
        else if (k === 'shadow' && eskiYazim(v)) hatalar.push(`${dosya} ${o.id || yol}: eski {x,y,w,h} yazimi - cizime cevir`);
        else gez(v, `${yol}.${k}`);
      }
    };
    gez(oku(`data/${dosya}`), '');
  }
  for (const [ad, v] of Object.entries(hamTablo)) {
    if (!ad.startsWith('_') && cizimMi(v)) { sayi++; denetle(`tile_shadows ${ad}`, v, true); }
    if (!ad.startsWith('_') && eskiYazim(v)) hatalar.push(`tile_shadows ${ad}: eski {x,y,w,h} yazimi - cizime cevir`);
  }
  ok('68. Veri dosyalarindaki her golge cizimi duzgun (# . / esit satir / tile 16x16)',
    hatalar.length === 0, hatalar.join(' | ') || `${sayi} cizim`);
  ok('69. Gercek veride en az bir cizim var (ornekler yerinde)', sayi > 0, `${sayi} cizim`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
