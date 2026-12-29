/**
 * TARIM - toprak isle, tohum ek, sula, topla.
 *
 * Uc soru:
 *   1) VERI  : ekinler makul mu, tohumlari ve urunleri gercek mi?
 *   2) BUYUME: asamalar dogru ilerliyor mu, olgun DOGRU anda mi geliyor?
 *   3) SULAMA: hizlandiriyor ama ZORUNLU degil mi?
 *
 * Buyume hesabi GERCEK sunucu kodundan (server/game/farm.js) kosturulur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { growMs, farmState } from '../server/game/farm.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));

const CROPS = oku('data/crops.json').crops;
const ITEMS = oku('data/items.json').items;
const BUILDS = oku('data/buildables.json').objects;
const RECIPES = oku('data/recipes.json').recipes;
const ITEM = new Set(ITEMS.map((i) => i.id));

/** Ekin adindan tanimi bulan sahte icerik - sunucudakiyle ayni arayuz. */
const content = {
  crop: (id) => CROPS.find((c) => c.id === id) || null,
  cropBySeed: (s) => CROPS.find((c) => c.seed === s) || null,
  item: (id) => ITEMS.find((i) => i.id === id) || null,
};

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== TARIM ===\n');

/* ==========================================================================
 * 1) VERI
 * ========================================================================== */
console.log('--- ekinler ---');

ok('1. En az iki ekin tanimli', CROPS.length >= 2, CROPS.map((c) => c.name).join(', '));

for (const c of CROPS) {
  ok(`2. ${c.name}: tohumu gercek bir esya`, ITEM.has(c.seed), c.seed);
  const sahte = (c.yields || []).filter((y) => !ITEM.has(y.item));
  ok(`3. ${c.name}: urunleri gercek esya`, sahte.length === 0,
    sahte.map((y) => y.item).join(', ') || (c.yields || []).map((y) => y.item).join(', '));
  ok(`4. ${c.name}: buyume cizimi diskte`,
    fs.existsSync(`${ROOT}/assets/sprites/${c.sprite}`), c.sprite);
}

/* Serit PNG'nin genisligi asama sayisina TAM bolunmeli - yoksa hucreler
 * kayar ve son asama yarim gorunur. */
for (const c of CROPS) {
  const p = `${ROOT}/assets/sprites/${c.sprite}`;
  if (!fs.existsSync(p)) continue;
  const b = fs.readFileSync(p);
  const w = b.readUInt32BE(16);
  ok(`5. ${c.name}: serit genisligi asama sayisina bolunuyor`,
    w % (c.stages ?? 4) === 0, `${w} px / ${c.stages} asama`);
}

/* Tohum EKILEBILIR olmali: her tohum esyasinin bir ekini olmali, yoksa
 * oyuncu tohumu alir ama hicbir yere ekemez. */
const oksuzTohum = ITEMS
  .filter((i) => i.id.startsWith('seed_'))
  .filter((i) => !CROPS.some((c) => c.seed === i.id));
ok('6. Her tohumun bir ekini var', oksuzTohum.length === 0,
  oksuzTohum.map((i) => i.id).join(', ') || 'hepsi ekilebilir');

/* ==========================================================================
 * 2) BUYUME
 * ========================================================================== */
console.log('\n--- buyume ---');

const bugday = CROPS.find((c) => c.id === 'wheat');
const tarla = (st) => ({ state: st });
const t0 = Date.now();

ok('7. Ekilir ekilmez ilk asamada ve OLGUN DEGIL', (() => {
  const d = farmState(content, tarla({ crop: 'wheat', plantedAt: t0 }), t0);
  return d.stage === 0 && !d.ripe;
})());

/* ASAMA SIRALI ILERLEMELI - geri gitmemeli, atlamamali. */
{
  const sure = growMs(bugday, 0);
  const asamalar = [];
  for (let i = 0; i <= 20; i++) {
    const d = farmState(content, tarla({ crop: 'wheat', plantedAt: t0 }), t0 + (sure * i) / 20);
    asamalar.push(d.stage);
  }
  const geriGiden = asamalar.some((v, i) => i > 0 && v < asamalar[i - 1]);
  ok('8. Asama hic geri gitmiyor', !geriGiden, asamalar.join(''));
  ok('9. Butun asamalardan geciyor',
    new Set(asamalar).size === (bugday.stages ?? 4),
    `${new Set(asamalar).size} / ${bugday.stages} asama gorundu`);
}

/* SON ASAMA = OLGUN. Olgun olmadan son asamaya gecerse oyuncu bosa gelir. */
{
  const sure = growMs(bugday, 0);
  const hemenOnce = farmState(content, tarla({ crop: 'wheat', plantedAt: t0 }), t0 + sure - 1000);
  const tam = farmState(content, tarla({ crop: 'wheat', plantedAt: t0 }), t0 + sure);
  ok('10. Sure dolmadan son asamaya GECMIYOR',
    hemenOnce.stage < (bugday.stages - 1) && !hemenOnce.ripe,
    `asama ${hemenOnce.stage}/${bugday.stages - 1}`);
  ok('11. Sure dolunca OLGUN ve son asamada',
    tam.ripe && tam.stage === bugday.stages - 1);
}

ok('12. Cok bekleyen ekin bozulmuyor (olgun kaliyor)', (() => {
  const d = farmState(content, tarla({ crop: 'wheat', plantedAt: t0 }), t0 + growMs(bugday, 0) * 10);
  return d.ripe && d.progress === 1;
})());

ok('13. Bos tarlada ekin yok', (() => {
  const d = farmState(content, tarla({}), t0);
  return d.crop === null && !d.ripe;
})());

ok('14. Tanimsiz ekin cokme yapmiyor', (() => {
  const d = farmState(content, tarla({ crop: 'olmayan_ekin', plantedAt: t0 }), t0);
  return d.crop === null;
})());

/* ==========================================================================
 * 3) SULAMA
 * ========================================================================== */
console.log('\n--- sulama ---');

ok('15. Sulamayan da olgunlasir (sadece daha gec)', growMs(bugday, 0) > 0,
  `${growMs(bugday, 0) / 60000} dk`);

ok('16. Sulama sureyi KISALTIYOR', growMs(bugday, 1) < growMs(bugday, 0),
  `${growMs(bugday, 0) / 60000} dk -> ${growMs(bugday, 1) / 60000} dk`);

ok('17. Her sulama biraz daha kisaltiyor',
  growMs(bugday, 2) < growMs(bugday, 1));

/* Sulama sureyi SIFIRA indirmemeli - yoksa kova tasiyan oyuncu ekini
 * aninda toplar ve bekleme diye bir sey kalmaz. */
ok('18. Cok sulama bile sureyi sifirlamiyor',
  growMs(bugday, 99) >= growMs(bugday, 0) * 0.25,
  `en fazla %75 indirim -> ${growMs(bugday, 99) / 60000} dk`);

/* Sulanmis ekin DAHA ERKEN olgunlasmali - matematigin gozle gorulur karsiligi */
{
  const sulu = growMs(bugday, 1);
  const kuru = farmState(content, tarla({ crop: 'wheat', plantedAt: t0, watered: 0 }), t0 + sulu);
  const islak = farmState(content, tarla({ crop: 'wheat', plantedAt: t0, watered: 1 }), t0 + sulu);
  ok('19. Ayni anda: sulanan OLGUN, sulanmayan degil',
    islak.ripe && !kuru.ripe,
    `sulanan %100, sulanmayan %${Math.round(kuru.progress * 100)}`);
}

/* ==========================================================================
 * 4) KURALLAR  (kaynak duzeyinde - DB gerektirmeyen kontroller)
 * ========================================================================== */
console.log('\n--- kurallar ---');

const farmSrc = fs.readFileSync(`${ROOT}/server/game/farm.js`, 'utf8');
const buildSrc = fs.readFileSync(`${ROOT}/server/game/build.js`, 'utf8');

const tarlaDef = BUILDS.find((o) => o.id === 'farm_plot');
ok('20. Tarla bir ARAZI YAPISI (sahiplik ve kayit miras aliniyor)',
  !!tarlaDef && tarlaDef.kind === 'farm');
ok('21. Tarla insa panelinde GORUNMEZ (capayla acilir)', tarlaDef.hidden === true);
ok('22. Insa menusu gizli yapilari eliyor',
  buildSrc.includes('filter((def) => !def.hidden &&'));
ok('23. Tarla acmak CAPA istiyor',
  buildSrc.includes("def.kind === 'farm' && !hasHoe"));
ok('24. Tarla engel degil (uzerinde yurunur)', tarlaDef.collision === null);

ok('25. Sulama gunde bir kere (oyun gunu)',
  farmSrc.includes('scene.dayNumber(now)') && farmSrc.includes('waterPerDay'));
ok('26. Kova bosalinca YOK OLMUYOR (kuyudan doldurulur)',
  farmSrc.includes('fillBucket') && !farmSrc.includes('delete player.inventory.equip.offhand'));
ok('27. Toplarken ANTI-DUPE: sigmayan urun tarlada kaliyor',
  farmSrc.includes('if (!kazanilan.length) return fail(player, ERR.NO_SPACE);'));
ok('28. Yabancinin tarlasina karisilamiyor',
  farmSrc.includes('if (e.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);'));

/* Kova ve capa URETILEBILIR olmali - yoksa tarim baslamaz. */
const kovaTarif = RECIPES.find((r) => (r.outputs || []).some((o) => o.item === 'bucket'));
const capaTarif = RECIPES.find((r) => (r.outputs || []).some((o) => o.item?.includes('hoe')));
ok('29. Kovanin tarifi var', !!kovaTarif, kovaTarif ? `${kovaTarif.station} / ${kovaTarif.skill}` : '');
ok('30. Capanin tarifi var', !!capaTarif, capaTarif ? `${capaTarif.station} / ${capaTarif.skill}` : '');

const kova = ITEMS.find((i) => i.id === 'bucket');
ok('31. Kova birden fazla sulama tasiyor', (kova?.water?.uses ?? 0) > 1,
  `${kova?.water?.uses} sulama`);
ok('32. Kova mesalenin yerini almiyor mu? (ikisi de sol el)',
  kova?.equip === 'offhand',
  'bilincli: gece tarla sulamak isteyen isiktan vazgecer');

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
