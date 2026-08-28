/**
 * BLOK D3 - kalite varyasyonu (sunucu gerekmez).
 *
 * BLOK D: "Kalite varyasyonu: ayni tarif, crafter seviyesine gore farkli
 *          kalitede cikar."
 *
 * En kritik kural: kalite item TANIMININ degil, item ORNEGININ ozelligidir.
 * Bu test onu her koldan dogrular: yiginlanma, statlar, dayaniklilik, fiyat,
 * tuketilebilirin etkisi ve zarin ustalikla iyilesmesi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Inventory } from '../server/game/inventory.js';
import {
  hasQuality, qualityOf, stackKey, sameStack, rollQuality, qualityChances,
  masteryScore, statMultiplier, valueMultiplier, qualifiedName, DEFAULT_QUALITY,
} from '../shared/quality.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const ITEMS = readData('items.json').items;
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const QUALITY = readData('quality.json');
const TIERS = QUALITY.tiers;

const content = {
  item: (id) => byId[id] || null,
  stackLimit: (id) => byId[id]?.stack ?? 1,
  isCurrency: (id) => byId[id]?.category === 'currency',
  qualityTiers: TIERS,
};

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== BLOK D3 - KALITE VARYASYONU ===\n');

/* --- 1) Kimin kalitesi olur? --------------------------------------------- */
ok('1. Kusanilabilir esyanin kalitesi olur', hasQuality(byId.sword_copper) && hasQuality(byId.axe_copper));
ok('2. Tuketilebilirin de kalitesi olur (yemek, iksir, icki)',
  hasQuality(byId.stew) && hasQuality(byId.potion_health) && hasQuality(byId.ale_mug));
ok('3. Hammadde ve tohum kalitesiz (yoksa canta yuzlerce yigina bolunur)',
  !hasQuality(byId.log_oak) && !hasQuality(byId.copper_ore) && !hasQuality(byId.seed_wheat));
ok('4. Akce kalitesiz', !hasQuality(byId.coin));

ok('5. Varsayilan kalite kademeler arasinda',
  TIERS.some((t) => t.id === QUALITY.default) && QUALITY.default === DEFAULT_QUALITY, QUALITY.default);

/* --- 2) Yiginlanma: kalite ayirir ---------------------------------------- */
ok('6. Ayni item, farkli kalite -> AYRI yigin anahtari',
  stackKey('stew', { q: 'fine' }) !== stackKey('stew', { q: 'crude' }),
  `${stackKey('stew', { q: 'fine' })} != ${stackKey('stew', { q: 'crude' })}`);
ok('7. Kalitesiz ornek varsayilanla ayni yigina girer',
  sameStack('stew', null, 'stew', { q: DEFAULT_QUALITY }));

const inv = new Inventory(content);
inv.add('stew', 3, { q: 'fine' });
inv.add('stew', 2, { q: 'fine' });
inv.add('stew', 4, { q: 'crude' });
const yiginlar = inv.slots.filter(Boolean).map((s) => `${qualityOf(s.meta)}x${s.qty}`);
ok('8. Ayni kalite birlesiyor, farkli kalite ayri duruyor',
  yiginlar.length === 2 && yiginlar.includes('fine x5'.replace(' ', '')) && yiginlar.includes('crudex4'),
  yiginlar.join(', '));

/* --- 3) Statlar ve dayaniklilik ------------------------------------------ */
const kaba = new Inventory(content);
kaba.add('sword_copper', 1, { q: 'crude' });
kaba.equipFromSlot(kaba.slots.findIndex((s) => s?.item === 'sword_copper'));

const usta = new Inventory(content);
usta.add('sword_copper', 1, { q: 'master' });
usta.equipFromSlot(usta.slots.findIndex((s) => s?.item === 'sword_copper'));

ok('9. Usta isi silah daha cok hasar veriyor',
  usta.totalStats().damage > kaba.totalStats().damage,
  `kaba ${kaba.totalStats().damage} < usta isi ${usta.totalStats().damage}`);

const kabaBalta = new Inventory(content);
kabaBalta.add('axe_copper', 1, { q: 'crude' });
const ustaBalta = new Inventory(content);
ustaBalta.add('axe_copper', 1, { q: 'exquisite' });
const d1 = kabaBalta.slots.find((s) => s)?.durability;
const d2 = ustaBalta.slots.find((s) => s)?.durability;
ok('10. Iyi isçilik alet daha uzun dayaniyor', d2 > d1, `kaba ${d1} < saheser ${d2}`);

/* --- 4) Malzeme olarak once EN KOTUSU harcanir --------------------------- */
const matara = new Inventory(content);
matara.add('flask_water', 2, { q: 'master' });
matara.add('flask_water', 2, { q: 'crude' });
matara.remove('flask_water', 2);
const kalanKaliteler = matara.slots.filter(Boolean).map((s) => qualityOf(s.meta));
ok('11. Tarif once kotu kaliteliyi yakiyor, saheseri saklıyor',
  !kalanKaliteler.includes('crude') && kalanKaliteler.includes('master'),
  kalanKaliteler.join(', ') || 'bos');

/* --- 5) Fiyat ------------------------------------------------------------ */
ok('12. Kalite fiyati buyutuyor',
  valueMultiplier(TIERS, 'master') > valueMultiplier(TIERS, DEFAULT_QUALITY) &&
  valueMultiplier(TIERS, 'crude') < valueMultiplier(TIERS, DEFAULT_QUALITY),
  `kaba x${valueMultiplier(TIERS, 'crude')}, usta isi x${valueMultiplier(TIERS, 'master')}`);

ok('13. Kalite statlari da ayni yonde carpiyor',
  statMultiplier(TIERS, 'exquisite') > 1 && statMultiplier(TIERS, 'crude') < 1,
  `saheser x${statMultiplier(TIERS, 'exquisite')}`);

/* --- 6) Zar: ustalik arttikca iscilik yukseliyor ------------------------- */
const dagilim = (mastery, n = 4000) => {
  let i = 0;
  const sayac = {};
  const rnd = () => { i = (i * 1103515245 + 12345) % 2147483648; return i / 2147483648; };
  for (let k = 0; k < n; k++) { const q = rollQuality(TIERS, mastery, rnd); sayac[q] = (sayac[q] || 0) + 1; }
  return sayac;
};
const cirak = dagilim(0);
const kalfa = dagilim(8);
const ustaZar = dagilim(20);

const iyiOran = (s) => ((s.fine || 0) + (s.master || 0) + (s.exquisite || 0)) / 4000;
ok('14. Cirak cogunlukla kaba/siradan is cikariyor',
  (cirak.crude || 0) > 0 && iyiOran(cirak) < 0.3,
  `iyi ve ustu %${Math.round(iyiOran(cirak) * 100)}`);
ok('15. Ustalik arttikca iscilik yukseliyor',
  iyiOran(ustaZar) > iyiOran(kalfa) && iyiOran(kalfa) > iyiOran(cirak),
  `cirak %${Math.round(iyiOran(cirak) * 100)} -> kalfa %${Math.round(iyiOran(kalfa) * 100)} -> usta %${Math.round(iyiOran(ustaZar) * 100)}`);
ok('16. Usta artik kaba is cikarmiyor', !ustaZar.crude, `kaba: ${ustaZar.crude || 0}`);
ok('17. Saheser her zaman nadir', ((ustaZar.exquisite || 0) / 4000) < 0.2,
  `%${Math.round(((ustaZar.exquisite || 0) / 4000) * 100)}`);

/* --- 7) Ustalik puani ve onizleme ---------------------------------------- */
ok('18. Ustalik = seviye farki + kalite bonusu/10',
  masteryScore(12, 2, 20) === 12 && masteryScore(1, 5, 0) === 0,
  `sv.12 tarif sv.2 + %20 bonus -> ${masteryScore(12, 2, 20)}`);

const yuzdeler = qualityChances(TIERS, 6);
const toplam = yuzdeler.reduce((a, b) => a + b.pct, 0);
ok('19. Onizleme yuzdeleri 100 ediyor (arayuzde gosterilebilir)',
  Math.abs(toplam - 100) < 0.001, `${yuzdeler.map((t) => `${t.name} %${t.pct.toFixed(0)}`).join(', ')}`);

/* --- 8) Ad ---------------------------------------------------------------- */
ok('20. Kaliteli esyanin adi kademeyle anilir',
  qualifiedName(TIERS, 'Bakir Balta', { q: 'master' }) === 'Usta isi Bakir Balta' &&
  qualifiedName(TIERS, 'Bakir Balta', null) === 'Bakir Balta',
  qualifiedName(TIERS, 'Bakir Balta', { q: 'master' }));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
