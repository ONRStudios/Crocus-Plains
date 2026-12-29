/**
 * ARAZI AIDATI VE YIKINTI - kurallar (sunucu gerekmez).
 *
 * Uc soru:
 *   1) VERI   : sureler GERCEK gun olcusunde mi, aidat "aktif oyuncu
 *               hissetmesin" kadar dusuk mu, ceza birikmis borc degil mi?
 *   2) DURUM  : bir arazi ne zaman saglam, ne zaman yikik, ne zaman elden
 *               gider - GERCEK sunucu koduyla kosturulur.
 *   3) KURAL  : yikik kapi kilit tutmuyor mu, yabanci yikinti tamir
 *               edilemiyor mu?
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENTITY } from '../shared/constants.js';
import { collisionBoxFor } from '../shared/collision.js';
import { PlotObject } from '../server/game/entities.js';
import { plotStatus, upkeepCost, derelictDeadline, tickUpkeep } from '../server/game/upkeep.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));

const PLOTS = oku('data/plots.json');
const BUILDINGS = oku('data/buildings.json');
const BUILDABLES = oku('data/buildables.json').objects;
const U = PLOTS.upkeep;
const GUN = 1440;                       // bir gercek gun, dakika cinsinden

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== ARAZI AIDATI VE YIKINTI ===\n');

/* ==========================================================================
 * 1) VERI
 * ========================================================================== */
console.log('--- ayarlar ---');

ok('1. Aidat ayarlari veride', !!U && U.perPeriod > 0 && U.periodMin > 0,
  U ? `${U.perPeriod} akce / ${U.periodMin / GUN} gun` : 'yok');

/* SURELER GERCEK ZAMAN. Oyun gunune baglanirsa (bir oyun gunu 48 gercek
 * dakika) bir "hafta" 5.6 gercek saat eder ve hafta sonu giren oyuncu
 * arazisini kaybeder. */
ok('2. Aidat donemi GERCEK gun olcusunde', U.periodMin >= GUN,
  `${U.periodMin / GUN} gercek gun`);
ok('3. Bina kirasi da gercek gun olcusunde', BUILDINGS.periodMin >= GUN,
  `${BUILDINGS.periodMin / GUN} gercek gun`);

/* Aidat "aktiflik sinyali" olacaksa aktif oyuncuyu zorlamamali. Bir yaban
 * domuzu 2-6 akce dusuruyor; bir donemin aidati birkac domuz etmeli. */
ok('4. Aidat AKTIF oyuncuya yuk degil (arazi bedelinin kucuk bir parcasi)',
  U.perPeriod <= PLOTS.price * 0.15,
  `${U.perPeriod} akce (arazi bedeli ${PLOTS.price})`);

ok('5. Yikinti penceresi tatili kacirmayacak kadar uzun', U.derelictMin >= 7 * GUN,
  `${U.derelictMin / GUN} gun`);

/* BIRIKMIS BORC YOK: geri donen oyuncu bir donem + sabit ceza oder. Ceza bir
 * donemin aidatindan cok buyukse "geri al" yolu kagit uzerinde kalir. */
ok('6. Gecikme cezasi odenebilir olculerde',
  U.latePenalty >= 0 && U.latePenalty <= PLOTS.price,
  `${U.latePenalty} akce (arazi bedeli ${PLOTS.price})`);

/* Iki kademe (ek sure + rezerve) BILEREK tek pencereye indirildi; eski
 * alanlarin kalmis olmasi kafa karistirir. */
ok('7. Eski iki kademeli alanlar temizlenmis',
  U.graceMin === undefined && U.reservedMin === undefined
  && BUILDINGS.graceMin === undefined && BUILDINGS.reservedMin === undefined);

/* ==========================================================================
 * 2) DURUM MAKINESI  (gercek kod)
 * ========================================================================== */
console.log('\n--- durum ---');

const content = { upkeep: U };
const gun = (n) => n * GUN * 60000;
const simdi = Date.now();
const arazi = (ek = {}) => ({
  id: 1, key: 'test_01', type: 'land', ownerId: 7,
  rentPaidUntil: simdi + gun(3), derelictSince: null, ruinsForeign: false, ...ek,
});

ok('8. Aidati odenmis arazi saglam', plotStatus(content, arazi(), simdi) === 'ok');
ok('9. Suresi gecmis arazi "gecikmis"',
  plotStatus(content, arazi({ rentPaidUntil: simdi - 1000 }), simdi) === 'due');
ok('10. Yikintiya dusmus arazi "yikik"',
  plotStatus(content, arazi({ derelictSince: simdi - 1000 }), simdi) === 'derelict');
ok('11. Sahipsiz arazinin aidati islemez',
  plotStatus(content, arazi({ ownerId: null }), simdi) === 'ok');
/* Kiralik binanin IC MEKANI da parsel olarak tutuluyor ama aidati binanin
 * kirasidir - iki kere odetmeyelim. */
ok('12. Bina ici parselin ayri aidati yok',
  plotStatus(content, arazi({ type: 'building' }), simdi) === 'ok');

ok('13. Saglam arazide ceza yok', upkeepCost(content, arazi()) === U.perPeriod,
  `${upkeepCost(content, arazi())} akce`);
ok('14. Yikik arazide aidat + ceza',
  upkeepCost(content, arazi({ derelictSince: simdi })) === U.perPeriod + U.latePenalty,
  `${upkeepCost(content, arazi({ derelictSince: simdi }))} akce`);

const p = arazi({ derelictSince: simdi });
ok('15. Kaybetme ani yikintiya dusme aninden hesaplaniyor',
  derelictDeadline(content, p) === simdi + U.derelictMin * 60000,
  `${U.derelictMin / GUN} gun sonra`);
ok('16. Saglam arazinin kaybetme ani yok', derelictDeadline(content, arazi()) === null);

/* ==========================================================================
 * 3) YIKIK YAPI KURALLARI
 * ========================================================================== */
console.log('\n--- yikik yapilar ---');

const kapiDef = BUILDABLES.find((o) => o.kind === 'gate');
const citDef = BUILDABLES.find((o) => o.kind === 'barrier');

const yapi = (def, damaged, state = {}) => new PlotObject(def, 100, 100, {
  rowId: 1, plotId: 1, plotKey: 'test_01', ownerId: 7, ownerName: 'X', state, damaged,
});

/* YIKIK KAPI KILIT TUTMAZ - "guvenlik duser" tam olarak bu.
 * Yeni bir mekanik degil: E2 zaten "kilit acikssa yagmalanabilir" diyor. */
const kilitli = yapi(kapiDef, false, { open: false });
const yikikKapi = yapi(kapiDef, true, { open: false });
ok('17. Saglam ve kilitli kapi KAPALI', kilitli.open === false);
ok('18. YIKIK kapi kilit tutmaz (acik sayilir)', yikikKapi.open === true);

/* Carpisma da bunu izlemeli - yoksa istemci "gectim", sunucu "engellendin" der */
ok('19. Kilitli kapi hala engel',
  collisionBoxFor(ENTITY.BUILD, kapiDef, { open: kilitli.open }) !== null);
ok('20. Yikik kapidan gecilir',
  collisionBoxFor(ENTITY.BUILD, kapiDef, { open: yikikKapi.open }) === null);

/* Kullanicinin karari: GECILEBILIRLIK degismesin, sadece kapinin kilidi.
 * Yikik cit hala engel - arazi cevrili kalir, giris kapidan olur. */
const yikikCit = yapi(citDef, true);
ok('21. Yikik cit HALA ENGEL (sadece kapinin kilidi duser)',
  collisionBoxFor(ENTITY.BUILD, citDef, { open: yikikCit.open }) !== null);

ok('22. Yikik hali ag durumunda bildiriliyor', yikikKapi.netState().d === 1);
ok('23. Saglam yapida yikik bayragi kapali', kilitli.netState().d === 0);

/* Her yapinin yikik cizimi olmali - yoksa yikik arazi saglam gorunur ve
 * oyuncu neden yagmalandigini anlamaz. Zemin (floor) yapi degil: yikilmaz. */
const cizimsiz = BUILDABLES.filter((o) => o.sprite && !o.spriteRuined && o.kind !== 'floor');
ok('24. Her yapinin yikik cizimi tanimli', cizimsiz.length === 0,
  cizimsiz.map((o) => o.id).join(', '));

const eksikDosya = BUILDABLES
  .filter((o) => o.spriteRuined)
  .filter((o) => !fs.existsSync(`${ROOT}/assets/sprites/${o.spriteRuined}`));
ok('25. Yikik cizimlerin PNG\'si diskte', eksikDosya.length === 0,
  eksikDosya.length ? eksikDosya.map((o) => o.spriteRuined).join(', ')
    : `${BUILDABLES.filter((o) => o.spriteRuined).length} cizim`);

/* Yikik PNG orijinalle AYNI OLCUDE olmali: ayak izi degisirse yikik yapi
 * baska bir yere oturur. */
const olcuHatasi = [];
for (const o of BUILDABLES) {
  if (!o.sprite || !o.spriteRuined) continue;
  const a = `${ROOT}/assets/sprites/${o.sprite}`;
  const b = `${ROOT}/assets/sprites/${o.spriteRuined}`;
  if (!fs.existsSync(a) || !fs.existsSync(b)) continue;
  const ba = fs.readFileSync(a), bb = fs.readFileSync(b);
  if (ba.readUInt32BE(16) !== bb.readUInt32BE(16) || ba.readUInt32BE(20) !== bb.readUInt32BE(20)) {
    olcuHatasi.push(o.id);
  }
}
ok('26. Yikik cizim orijinalle ayni olcude (ayak izi kaymaz)',
  olcuHatasi.length === 0, olcuHatasi.join(', '));

/* ==========================================================================
 * 4) TAMIR
 * ========================================================================== */
console.log('\n--- tamir ---');

const R = PLOTS.repair;
ok('27. Tamir ayari veride', !!R && R.costRatio > 0 && R.costRatio <= 1,
  `insa malzemesinin ${R?.costRatio} kati`);
ok('28. Tamir insadan ucuz (yoksa sokup yeniden kurmak daha mantikli olurdu)',
  R.costRatio < 1, `${R.costRatio}`);

/* Tamir izni: kendi yikintin. Araziyi baskasi aldiysa yikiklar YABANCIDIR -
 * sokebilir ama onaramaz. "Miras" hissini engelleyen kural bu. */
const upkeepSrc = fs.readFileSync(`${ROOT}/server/game/upkeep.js`, 'utf8');
ok('29. Yabanci yikinti tamir edilemiyor', upkeepSrc.includes('parsel.ruinsForeign'));
ok('30. Yikinti sirasinda tamir edilemiyor (once aidat)',
  upkeepSrc.includes('parsel.derelictSince'));

/* Aidat odemek araziyi kurtarir ama yikiklari ONARMAZ - yoksa yikintinin
 * bir bedeli kalmazdi. */
ok('31. Aidat odemek yikiklari kendiliginden duzeltmiyor',
  !/payPlotUpkeep[\s\S]{0,400}setPlotObjectsDamaged\(scene, plot\.id, false\)/.test(upkeepSrc));

/* ========================================================================== */

/* ==========================================================================
 * 5) AIDATI ODENMIS ARAZI YIKINTIYA DUSMEZ
 *
 * Gercek bir hatanin testi. claimPlot veritabanina "aidat yedi gun sonra
 * bitiyor" yaziyordu ama BELLEKTEKI kopya null kaliyordu; tickUpkeep
 * bellege bakiyor. Sonuc: satin alinan arazi BIR DAKIKA icinde "aidat
 * odenmedi" diye yikintiya dusuyor, kilitleri dusuyor ve her yapisi yikik
 * sprite'a geciyordu - veritabaninda aidat odenmis gorunurken.
 *
 * Sessizce oluyordu: online testlerde ara sira "yabanci kilitli kapiyi
 * acamiyor" kaliyordu, cunku kapi artik kilitli degildi.
 * ========================================================================== */
console.log("\n--- odenmis arazi yikintiya dusmez ---");

const sahteDunya = { content: { upkeep: U } };
const sahteSahne = (parseller) => ({
  id: 'homestead',
  plots: parseller,
  entities: new Map(),
  _nextUpkeepCheck: 0,
  refreshBlocker() {},
  yayinlar: [],
  broadcast(t, p) { this.yayinlar.push({ t, p }); },
});

const GUN_MS = 1440 * 60000;
const yeniParsel = (ek = {}) => ({
  id: 999001, key: 'test_upkeep', type: 'land',
  ownerId: 7, ownerName: 'Test',
  rentPaidUntil: Date.now() + 7 * GUN_MS, derelictSince: null, ruinsForeign: false,
  ...ek,
});

{
  const p = yeniParsel();
  const s = sahteSahne([p]);
  tickUpkeep(sahteDunya, s, Date.now());
  ok('32. Yeni alinmis arazi (aidat ileri tarihli) YIKINTIYA DUSMEZ',
    p.derelictSince === null,
    p.derelictSince ? 'yikintiya dustu - HATA' : 'saglam');
}

/* Yikintiya DUSEN hali burada denenmiyor: markPlotDerelict veritabani
 * ister ve bu paket cevrimdisi. O yon zaten plotStatus testleriyle (9, 10)
 * kapali. Buradaki asil soru "odenmis arazi saglam kaliyor mu" - hata
 * tam olarak oradaydi. */

/* Satin alma yolu bellekteki tarihi de yazmali - hatanin kaynagi tam buydu. */
{
  const src = fs.readFileSync(`${ROOT}/server/game/plots.js`, 'utf8');
  ok('33. Satin alma bellekteki aidat tarihini de yaziyor',
    src.includes("parsel.rentPaidUntil = donem"));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
