/**
 * BLOK D4 - PARA CIKISLARI (sunucu gerekmez).
 *
 * BLOK D: "Para girisi: gorev odulleri + idarenin satin alimlari.
 *          Para CIKISI: arazi bedeli, bina kirasi, pazar standi kirasi,
 *          yolculuk ucreti, ONARIM, CRAFT ISTASYONU UCRETLERI, olum cezasi."
 *
 * Girisi olup cikisi olmayan ekonomi siser. Bu test cikislarin gercekten
 * calistigini ve ayarlarin KODDA DEGIL veride durdugunu dogrular.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Inventory } from '../server/game/inventory.js';
import { stationFee, repairQuote, repairMainhand, maxDurabilityOf, faintPenalty } from '../server/game/economy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const ITEMS = readData('items.json').items;
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const STATIONS = readData('stations.json').stations;
const RECIPES = readData('recipes.json').recipes;
const ECONOMY = readData('economy.json');
const TIERS = readData('quality.json').tiers;

const content = {
  item: (id) => byId[id] || null,
  stackLimit: (id) => byId[id]?.stack ?? 1,
  isCurrency: (id) => byId[id]?.category === 'currency',
  qualityTiers: TIERS,
  stationList: STATIONS,
  economy: ECONOMY,
};

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/** Sunucudaki Player'in bu testin ihtiyac duydugu kadari. */
function sahteOyuncu(coins = 100) {
  const inv = new Inventory(content);
  return {
    coins, characterId: 0, inventory: inv, dirtyInventory: false,
    toastlar: [],
    session: { send(_t, m) { if (m?.text) this.dis.toastlar.push(m.text); } },
  };
}
const oyuncuYap = (coins) => { const p = sahteOyuncu(coins); p.session.dis = p; return p; };

console.log('=== BLOK D4 - PARA CIKISLARI ===\n');

/* --- 1) Istasyon ucreti --------------------------------------------------- */
const ucretliler = STATIONS.filter((s) => (s.fee ?? 0) > 0);
ok('1. Sehirdeki ortak istasyonlarin ucreti var',
  ucretliler.length >= 3, ucretliler.map((s) => `${s.name}:${s.fee}`).join(', '));

const eldeTarif = RECIPES.find((r) => !r.station);
const istasyonTarif = RECIPES.find((r) => r.station === 'anvil');
ok('2. Elde yapilan tarif BEDAVA (fakir oyuncu kilitlenmesin)',
  stationFee(content, eldeTarif) === 0, eldeTarif.name);
ok('3. Istasyon tarifi ucretli',
  stationFee(content, istasyonTarif) > 0,
  `${istasyonTarif.name} -> ${stationFee(content, istasyonTarif)} akce`);

ok('4. Ucret KODDA DEGIL data/stations.json icinde',
  STATIONS.some((s) => Object.prototype.hasOwnProperty.call(s, 'fee')),
  'fee alani');

/* --- 2) Onarim ------------------------------------------------------------ */
const p = oyuncuYap(200);
p.inventory.add('axe_copper', 1);
p.inventory.equipFromSlot(p.inventory.slots.findIndex((s) => s?.item === 'axe_copper'));
const azami = maxDurabilityOf(content, byId.axe_copper, null);

ok('5. Saglam alette onarilacak bir sey yok', repairQuote(content, p.inventory.equip.mainhand) === null);

p.inventory.equip.mainhand.durability = Math.round(azami * 0.25);   // %75 yipranmis
const teklif = repairQuote(content, p.inventory.equip.mainhand);
ok('6. Yipranmis alete fiyat cikiyor', teklif && teklif.cost > 0,
  `${teklif?.cost} akce (${teklif?.missing}/${teklif?.max} eksik)`);

const oncekiAkce = p.coins;
const sonuc = repairMainhand(content, p);
ok('7. Onarim ucreti CUZDANDAN dusuyor',
  sonuc.ok && p.coins === oncekiAkce - teklif.cost, `${oncekiAkce} -> ${p.coins}`);
ok('8. Alet tam dolduruldu', p.inventory.equip.mainhand.durability === azami, `${azami} dayaniklilik`);

const fakir = oyuncuYap(0);
fakir.inventory.add('axe_copper', 1);
fakir.inventory.equipFromSlot(fakir.inventory.slots.findIndex((s) => s?.item === 'axe_copper'));
fakir.inventory.equip.mainhand.durability = 5;
const fakirSonuc = repairMainhand(content, fakir);
ok('9. Parasi yetmeyene onarim yapilmiyor',
  !fakirSonuc.ok && fakirSonuc.reason === 'akce' && fakir.inventory.equip.mainhand.durability === 5,
  `${fakirSonuc.cost} akce isteniyor`);

// Kaliteli alet daha pahaliya onarilir
const ustaOyuncu = oyuncuYap(500);
ustaOyuncu.inventory.add('axe_copper', 1, { q: 'rare' });
ustaOyuncu.inventory.equipFromSlot(ustaOyuncu.inventory.slots.findIndex((s) => s?.item === 'axe_copper'));
const ustaAzami = maxDurabilityOf(content, byId.axe_copper, { q: 'rare' });
ustaOyuncu.inventory.equip.mainhand.durability = Math.round(ustaAzami * 0.25);
const ustaTeklif = repairQuote(content, ustaOyuncu.inventory.equip.mainhand);
ok('10. Usta isi aletin onarimi daha pahali (kalite fiyata yansiyor)',
  ustaTeklif.cost > teklif.cost, `siradan ${teklif.cost} < usta isi ${ustaTeklif.cost}`);

/* --- 3) Bayilma cezasi ---------------------------------------------------- */
const bayilan = oyuncuYap(300);
bayilan.inventory.add('axe_copper', 1);
bayilan.inventory.equipFromSlot(bayilan.inventory.slots.findIndex((s) => s?.item === 'axe_copper'));
const durOnce = bayilan.inventory.equip.mainhand.durability;
const ceza = faintPenalty(content, bayilan);

ok('11. Bayilinca cuzdandan ceza aliniyor',
  ceza.coins > 0 && bayilan.coins === 300 - ceza.coins, `${ceza.coins} akce, kalan ${bayilan.coins}`);
ok('12. Ceza tavanla sinirli (buyuk servet tek bayilmada gitmiyor)',
  ceza.coins <= (ECONOMY.faint.coinMax ?? Infinity), `tavan ${ECONOMY.faint.coinMax}`);
ok('13. Alet de yipraniyor',
  bayilan.inventory.equip.mainhand.durability < durOnce,
  `${durOnce} -> ${bayilan.inventory.equip.mainhand.durability}`);
ok('14. Esya DUSMUYOR (sandboxta envanter kaybi cok sert)',
  bayilan.inventory.slots.filter(Boolean).length === 0 && !!bayilan.inventory.equip.mainhand,
  'canta ve ekipman yerinde');

const bespara = oyuncuYap(0);
const ceza2 = faintPenalty(content, bespara);
ok('15. Parasi olmayan bayilinca borca girmiyor', ceza2.coins === 0 && bespara.coins === 0);

/* --- 4) Ayarlar veride ---------------------------------------------------- */
ok('16. Onarim ve ceza oranlari data/economy.json icinde',
  typeof ECONOMY.repair?.rate === 'number' && typeof ECONOMY.faint?.coinPct === 'number',
  `onarim x${ECONOMY.repair.rate}, ceza %${ECONOMY.faint.coinPct * 100}`);

/* --- 5) Ekonominin iki ucu ------------------------------------------------ */
const girisler = ['npc_sell', 'pickup_coin', 'corpse_coin'];
const cikislar = ['npc_buy', 'travel', 'station_fee', 'repair', 'faint'];
const kod = fs.readFileSync(path.join(ROOT, 'server', 'game', 'economy.js'), 'utf8')
  + fs.readFileSync(path.join(ROOT, 'server', 'game', 'actions.js'), 'utf8')
  + fs.readFileSync(path.join(ROOT, 'server', 'game', 'corpse.js'), 'utf8')
  + fs.readFileSync(path.join(ROOT, 'server', 'game', 'shop.js'), 'utf8')
  + fs.readFileSync(path.join(ROOT, 'server', 'game', 'travel.js'), 'utf8');
const eksikKayit = [...girisler, ...cikislar].filter((k) => !kod.includes(`'${k}'`));
ok('17. Her para hareketi ekonomi loguna yaziliyor',
  eksikKayit.length === 0, eksikKayit.length ? `kayit yok: ${eksikKayit.join(', ')}` : cikislar.join(', '));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
