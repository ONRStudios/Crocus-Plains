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
  stackKey('stew', { q: 'uncommon' }) !== stackKey('stew', { q: 'crude' }),
  `${stackKey('stew', { q: 'uncommon' })} != ${stackKey('stew', { q: 'crude' })}`);
ok('7. Kalitesiz ornek varsayilanla ayni yigina girer',
  sameStack('stew', null, 'stew', { q: DEFAULT_QUALITY }));

const inv = new Inventory(content);
inv.add('stew', 3, { q: 'uncommon' });
inv.add('stew', 2, { q: 'uncommon' });
inv.add('stew', 4, { q: 'crude' });
const yiginlar = inv.slots.filter(Boolean).map((s) => `${qualityOf(s.meta)}x${s.qty}`);
ok('8. Ayni kalite birlesiyor, farkli kalite ayri duruyor',
  yiginlar.length === 2 && yiginlar.includes('uncommonx5') && yiginlar.includes('crudex4'),
  yiginlar.join(', '));

/* --- 3) Statlar ve dayaniklilik ------------------------------------------ */
const kaba = new Inventory(content);
kaba.add('sword_copper', 1, { q: 'crude' });
kaba.equipFromSlot(kaba.slots.findIndex((s) => s?.item === 'sword_copper'));

const usta = new Inventory(content);
usta.add('sword_copper', 1, { q: 'rare' });
usta.equipFromSlot(usta.slots.findIndex((s) => s?.item === 'sword_copper'));

ok('9. Usta isi silah daha cok hasar veriyor',
  usta.totalStats().damage > kaba.totalStats().damage,
  `kaba ${kaba.totalStats().damage} < usta isi ${usta.totalStats().damage}`);

const kabaBalta = new Inventory(content);
kabaBalta.add('axe_copper', 1, { q: 'crude' });
const ustaBalta = new Inventory(content);
ustaBalta.add('axe_copper', 1, { q: 'epic' });
const d1 = kabaBalta.slots.find((s) => s)?.durability;
const d2 = ustaBalta.slots.find((s) => s)?.durability;
ok('10. Iyi isçilik alet daha uzun dayaniyor', d2 > d1, `uyduruk ${d1} < kusursuz ${d2}`);

/* --- 4) Malzeme olarak once EN KOTUSU harcanir --------------------------- */
const matara = new Inventory(content);
matara.add('flask_water', 2, { q: 'rare' });
matara.add('flask_water', 2, { q: 'crude' });
matara.remove('flask_water', 2);
const kalanKaliteler = matara.slots.filter(Boolean).map((s) => qualityOf(s.meta));
ok('11. Tarif once kotu kaliteliyi yakiyor, iyisini sakliyor',
  !kalanKaliteler.includes('crude') && kalanKaliteler.includes('rare'),
  kalanKaliteler.join(', ') || 'bos');

/* --- 5) Fiyat ------------------------------------------------------------ */
ok('12. Kalite fiyati buyutuyor',
  valueMultiplier(TIERS, 'rare') > valueMultiplier(TIERS, DEFAULT_QUALITY) &&
  valueMultiplier(TIERS, 'crude') < valueMultiplier(TIERS, DEFAULT_QUALITY),
  `uyduruk x${valueMultiplier(TIERS, 'crude')}, ender x${valueMultiplier(TIERS, 'rare')}`);

ok('13. Kalite statlari da ayni yonde carpiyor',
  statMultiplier(TIERS, 'epic') > 1 && statMultiplier(TIERS, 'crude') < 1,
  `kusursuz x${statMultiplier(TIERS, 'epic')}`);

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

/* Varsayilanin USTUNDEKI her kademe "iyi is" sayilir - kademe kimliklerini
 * tek tek saymak, merdiven degisince testi sessizce yanlis yapardi. */
const ustKademeler = TIERS.slice(TIERS.findIndex((t) => t.id === DEFAULT_QUALITY) + 1).map((t) => t.id);
const iyiOran = (s) => ustKademeler.reduce((a, id) => a + (s[id] || 0), 0) / 4000;
ok('14. Cirak cogunlukla kaba/siradan is cikariyor',
  (cirak.crude || 0) > 0 && iyiOran(cirak) < 0.3,
  `iyi ve ustu %${Math.round(iyiOran(cirak) * 100)}`);
ok('15. Ustalik arttikca iscilik yukseliyor',
  iyiOran(ustaZar) > iyiOran(kalfa) && iyiOran(kalfa) > iyiOran(cirak),
  `cirak %${Math.round(iyiOran(cirak) * 100)} -> kalfa %${Math.round(iyiOran(kalfa) * 100)} -> usta %${Math.round(iyiOran(ustaZar) * 100)}`);
ok('16. Usta artik kaba is cikarmiyor', !ustaZar.crude, `kaba: ${ustaZar.crude || 0}`);
const enUstKademe = TIERS.at(-1).id;
ok(`17. ${TIERS.at(-1).name} her zaman nadir`, ((ustaZar[enUstKademe] || 0) / 4000) < 0.2,
  `%${Math.round(((ustaZar[enUstKademe] || 0) / 4000) * 100)}`);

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
  qualifiedName(TIERS, 'Bakir Balta', { q: 'rare' }) === 'Ender Bakir Balta' &&
  qualifiedName(TIERS, 'Bakir Balta', null) === 'Bakir Balta',
  qualifiedName(TIERS, 'Bakir Balta', { q: 'rare' }));

/* ==========================================================================
 * BLOK Q1 - KALITE MERDIVENI
 *
 * Kullanicinin verdigi siralama: Uyduruk < Siradan < Kaliteli < Ender <
 * Kusursuz < Efsanevi. "Siradan" TABAN (x1.00); altindaki "Uyduruk" bilerek
 * 1'in altinda - acemi zanaatkarin isi ise yaramali ama iyi olmamali.
 * ========================================================================== */
console.log('\n--- kalite merdiveni ---');

const BEKLENEN = [
  ['crude', 'Uyduruk'], ['common', 'Siradan'], ['uncommon', 'Kaliteli'],
  ['rare', 'Ender'], ['epic', 'Kusursuz'], ['legendary', 'Efsanevi'],
];
ok('21. Alti kademe, dogru sirada',
  TIERS.length === BEKLENEN.length && BEKLENEN.every(([id], i) => TIERS[i].id === id),
  TIERS.map((t) => t.id).join(' < '));
ok('22. Turkce adlar yerinde',
  BEKLENEN.every(([, ad], i) => TIERS[i].name === ad),
  TIERS.map((t) => t.name).join(' < '));

/* TABAN: varsayilan kademe hicbir seyi carpmamali. Carpsaydi "kalitesiz"
 * bir esya bile gizlice guclu/pahali olurdu. */
const taban = TIERS.find((t) => t.id === DEFAULT_QUALITY);
ok('23. Varsayilan kademe TABAN (x1.00 / x1.00)', taban.stat === 1 && taban.value === 1,
  `${taban.name}: stat x${taban.stat}, deger x${taban.value}`);

/* Tek asagi kademe var ve gercekten asagida. */
const altindakiler = TIERS.filter((t) => t.stat < 1);
ok('24. Tabanin ALTINDA tek kademe var (Uyduruk)',
  altindakiler.length === 1 && altindakiler[0].id === 'crude',
  altindakiler.map((t) => `${t.name} x${t.stat}`).join(', '));

/* Merdiven monoton olmali: her basamak oncekinden hem daha guclu hem daha
 * degerli. Bir yerde ters donse oyuncu "daha iyi" olani atmayi tercih ederdi. */
const artiyor = (alan) => TIERS.every((t, i) => i === 0 || t[alan] > TIERS[i - 1][alan]);
ok('25. Statlar kademe kademe ARTIYOR', artiyor('stat'), TIERS.map((t) => t.stat).join(' < '));
ok('26. Degerler kademe kademe ARTIYOR', artiyor('value'), TIERS.map((t) => t.value).join(' < '));

/* Renk merdiveni: her kademenin AYRI rengi olmali, yoksa oyuncu ayirt edemez. */
const renkler = TIERS.map((t) => t.color);
ok('27. Her kademenin ayri bir rengi var',
  renkler.every(Boolean) && new Set(renkler).size === renkler.length, renkler.join(' '));

/* En ust kademe NADIR kalmali - "Efsanevi bir alet bir hikaye olmali". */
const efsane = TIERS.at(-1);
ok('28. Efsanevi tavani en dusuk (en nadir kademe)',
  efsane.max != null && TIERS.every((t) => t.max == null || t.max >= efsane.max),
  `Efsanevi max %${efsane.max}`);

/**
 * Kademe KIMLIGIYLE KARSILASTIRMA koda yazilmamali.
 *
 * Gercek bir hataydi: actions.js uretim bildiriminde `q === 'master' ||
 * q === 'exquisite'` ariyordu. Merdiven degisince bu kod hicbir test
 * kaldirmadan sessizce yanlis calisirdi - sadece kutlama bildirimi
 * kaybolurdu, kimse fark etmezdi.
 *
 * Aranan sey KARSILASTIRMA: `=== 'rare'`, `.includes('epic')` gibi. Duz
 * atama (`kind: 'rare'` - bir bildirim stili) kalite kimligi degildir,
 * onu yakalamak yanlis alarm olurdu.
 */
const aramaKaynaklari = ['server/game/actions.js', 'server/game/shop.js', 'server/game/inventory.js'];
const gomulu = [];
for (const dosya of aramaKaynaklari) {
  const src = fs.readFileSync(path.join(ROOT, dosya), 'utf8');
  const kod = src.split('\n')
    .filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//'))
    .join('\n');
  for (const t of TIERS) {
    const kalip = new RegExp(`(===?\\s*|includes\\(\\s*|indexOf\\(\\s*)['"]${t.id}['"]`);
    if (kalip.test(kod)) gomulu.push(`${dosya}: ${t.id}`);
  }
}
ok('29. Kademe kimligiyle karsilastirma sunucu koduna GOMULU DEGIL',
  gomulu.length === 0, gomulu.join(', '));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
