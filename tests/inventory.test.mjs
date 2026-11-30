/**
 * BLOK C4 - envanter, ekipman ve SIRT CANTASI (sunucu gerekmez).
 *
 * BLOK C - EKIPMAN & ENVANTER:
 *   "Klasik equip slotlari (kafa, govde, bacak, ayak, el, silah, aksesuar, SIRT)"
 *   "Sirt cantasi -> envanter kapasitesi artar"
 *
 * Slot dizisi her zaman ayni uzunlukta durur; sirt cantasi olmadan tabandan
 * sonrasi KILITLIDIR. Bu test kilidin her yerde tuttugunu dogrular: ekleme,
 * tasima ve cikarma yollarinin hepsinde.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Inventory } from '../server/game/inventory.js';
import {
  INVENTORY_SLOTS, MAX_INVENTORY_SLOTS, MAX_EXTRA_SLOTS, EQUIP_SLOTS, BASE_CARRY_WEIGHT,
} from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ITEMS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'items.json'), 'utf8')).items;
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** Sunucunun Content nesnesinin envanterin ihtiyac duydugu kadari. */
const content = {
  item: (id) => byId[id] || null,
  stackLimit: (id) => byId[id]?.stack ?? 1,
  isCurrency: (id) => byId[id]?.category === 'currency',
};

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/** Cantayi kusanmis bir envanter uret. */
function cantali(itemId) {
  const inv = new Inventory(content);
  const slot = inv.add(itemId, 1) === 0 ? inv.slots.findIndex((s) => s?.item === itemId) : -1;
  inv.equipFromSlot(slot);
  return inv;
}

console.log('=== BLOK C4 - ENVANTER VE SIRT CANTASI ===\n');

/* --- 1) Sirt slotu var mi? ----------------------------------------------- */
ok('1. Ekipman slotlari arasinda SIRT var', EQUIP_SLOTS.includes('back'), EQUIP_SLOTS.join(', '));
const sirtEsyalari = ITEMS.filter((i) => i.equip === 'back');
ok('2. Sirta takilan en az bir esya tanimli', sirtEsyalari.length > 0,
  sirtEsyalari.map((i) => `${i.name} (+${i.stats.carrySlots} slot)`).join(', '));

/* --- 2) Cantasiz: taban slot -------------------------------------------- */
const bos = new Inventory(content);
ok('3. Cantasiz kullanilabilir slot = taban', bos.usableSlots() === INVENTORY_SLOTS, `${bos.usableSlots()} slot`);
ok('4. Tabandan sonrasi KILITLI', !bos.isUsable(INVENTORY_SLOTS) && bos.isUsable(INVENTORY_SLOTS - 1));

/* --- 3) Canta kusanmak slot aciyor -------------------------------------- */
const kese = byId.pouch_small;
const kesli = cantali('pouch_small');
ok('5. Kese kusanildi', kesli.equip.back?.item === 'pouch_small');
ok('6. Sirt cantasi envanteri BUYUTTU',
  kesli.usableSlots() === INVENTORY_SLOTS + kese.stats.carrySlots,
  `${INVENTORY_SLOTS} -> ${kesli.usableSlots()} slot`);
ok('7. Tasima kapasitesi de artti', kesli.maxWeight() > BASE_CARRY_WEIGHT,
  `${BASE_CARRY_WEIGHT} -> ${kesli.maxWeight()} kg`);

const buyuk = cantali('backpack_leather');
ok('8. Buyuk canta daha cok slot aciyor', buyuk.usableSlots() > kesli.usableSlots(),
  `kese ${kesli.usableSlots()}, sirt cantasi ${buyuk.usableSlots()}`);
ok('9. Acilan slot sayisi tavani asamiyor',
  buyuk.usableSlots() <= MAX_INVENTORY_SLOTS && MAX_INVENTORY_SLOTS === INVENTORY_SLOTS + MAX_EXTRA_SLOTS);

/* --- 4) Kilitli slot GERCEKTEN kilitli ----------------------------------- */
const dolu = new Inventory(content);
for (let i = 0; i < INVENTORY_SLOTS; i++) dolu.add('axe_copper', 1);      // stack 1 -> her biri ayri slot
const artan = dolu.add('axe_copper', 1);
ok('10. Taban dolunca esya EKLENEMIYOR (kilitli slota tasmiyor)',
  artan === 1 && dolu.slots[INVENTORY_SLOTS] === null,
  `${dolu.slots.filter(Boolean).length} slot dolu`);

const tasima = new Inventory(content);
tasima.add('plank', 5);
const tasindi = tasima.move(0, INVENTORY_SLOTS + 2);
ok('11. Kilitli slota TASINAMIYOR',
  tasindi === false && tasima.slots[0]?.item === 'plank' && !tasima.slots[INVENTORY_SLOTS + 2]);

/* --- 5) Canta takilinca oralar aciliyor ---------------------------------- */
const acik = cantali('pouch_small');
acik.add('plank', 5);
const acikTasima = acik.move(acik.slots.findIndex((s) => s?.item === 'plank'), INVENTORY_SLOTS + 2);
ok('12. Canta takiliyken acilan slota tasinabiliyor',
  acikTasima === true && acik.slots[INVENTORY_SLOTS + 2]?.item === 'plank');

/* --- 6) Dolu cantayi cikaramazsin ---------------------------------------- */
ok('13. Acilan slotta esya varken canta CIKARILAMIYOR',
  acik.canRemoveBack() === false && acik.unequip('back') === false);

acik.removeFromSlot(INVENTORY_SLOTS + 2, 5);
ok('14. Bosaltinca canta cikarilabiliyor',
  acik.canRemoveBack() === true && acik.unequip('back') === true);
ok('15. Canta cikinca slotlar tekrar kilitlendi',
  acik.usableSlots() === INVENTORY_SLOTS, `${acik.usableSlots()} slot`);

/* --- 7) Buyuk cantadan kucuge gecis -------------------------------------- */
const kucultme = cantali('backpack_leather');
kucultme.add('stone', 3);
kucultme.slots[INVENTORY_SLOTS + 10] = { item: 'stone', qty: 1, durability: null, meta: null };
const keseSlot = kucultme.add('pouch_small', 1) === 0
  ? kucultme.slots.findIndex((s) => s?.item === 'pouch_small') : -1;
const kuculdu = kucultme.equipFromSlot(keseSlot);
ok('16. Kucuk cantaya gecis, sigmayan esya varken engelleniyor',
  kuculdu === null && kucultme.equip.back?.item === 'backpack_leather');

kucultme.slots[INVENTORY_SLOTS + 10] = null;
ok('17. Bosaltinca kucuk cantaya gecilebiliyor',
  kucultme.equipFromSlot(keseSlot) === 'back' && kucultme.equip.back.item === 'pouch_small');

/* --- 8) Ag paketi istemciye kilidi soyluyor ------------------------------ */
const net = kesli.toNet();
ok('18. Envanter paketi kullanilabilir slot sayisini iceriyor',
  net.usable === kesli.usableSlots() && net.base === INVENTORY_SLOTS,
  `usable ${net.usable}, base ${net.base}`);
ok('19. Sirt slotu ag paketinde gorunuyor', !!net.equip.back, JSON.stringify(net.equip.back));

/* --- 9) Eski kurallar bozulmadi ------------------------------------------ */
const para = new Inventory(content);
ok('20. Akce hala cantaya girmiyor (cuzdanda durur)',
  para.add('coin', 50) === 50 && para.slots.every((s) => s === null));

const yigin = new Inventory(content);
yigin.add('plank', 5);
yigin.add('plank', 3);
ok('21. Ayni esya yiginda birlesiyor',
  yigin.slots.filter(Boolean).length === 1 && yigin.slots[0].qty === 8);

const takas = new Inventory(content);
takas.add('plank', 2); takas.add('stone', 2);
takas.move(0, 1);
ok('22. Farkli esyalar yer degistiriyor',
  takas.slots[0].item === 'stone' && takas.slots[1].item === 'plank');


/* ==========================================================================
 * MIKTAR SECICI - yigin kaza ile bitmemeli
 *
 * Hata neydi: yigin halindeki esyayi atarken, satarken, sandiga koyarken
 * HEPSI gidiyordu. 200 tas tasiyan oyuncu bir tane atmak istedigi anda
 * hepsini kaybediyordu.
 *
 * Tek pencere, her yerden kullanilir. Iki durumda hic sorulmaz: tek adet
 * varsa (secilecek bir sey yok) ve Shift basiliysa (bilerek hepsi).
 * ========================================================================== */
console.log("\n--- miktar secici ---");

const panelSrc = fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8');
const htmlSrc = fs.readFileSync(`${ROOT}/client/index.html`, 'utf8');

ok('23. Miktar penceresi arayuzde var',
  htmlSrc.includes('id="qty-prompt"') && htmlSrc.includes('id="qty-range"'));

/* HER yigin islemi soruyor mu? Biri unutulursa o yol hala hepsini goturur. */
const yollar = [
  ['yere atma', 'Kaç tane atılsın?'],
  ['sandik/lesten alma', 'Kaç tane alınsın?'],
  ['dukkandan satin alma', 'Kaç tane alınsın?'],
  ['dukkana satma', 'Kaç tane satılsın?'],
  ['sandiga/tezgaha koyma', 'Kaç tane konsun?'],
];
for (const [ad, metin] of yollar) {
  ok(`24. Miktar soruluyor - ${ad}`, panelSrc.includes(metin));
}

/* "qty: s.qty" kalmis bir yol, sessizce hepsini goturen bir yoldur. */
const kalanlar = panelSrc.split("\n")
  .map((l, i) => [i + 1, l])
  .filter(([, l]) => l.includes("qty: s.qty") && !l.includes('miktarSor'));
ok('25. Hicbir yol yigini SORMADAN gondermiyor', kalanlar.length === 0,
  kalanlar.map(([n]) => 'satir ' + n).join(', ') || 'temiz');

ok('26. Tek adette ve Shift ile sorulmuyor (kestirme korunuyor)',
  panelSrc.includes('if (max === 1 || o.shift) { onay(max); return; }'));

/* Ust sinir iki tarafta AYNI sayi olmali - istemci surguyu ona gore kirpiyor. */
ok('27. Islem ust siniri paylasilan sabitte',
  panelSrc.includes('MAX_TRADE_QTY')
  && fs.readFileSync(`${ROOT}/server/game/shop.js`, 'utf8').includes('MAX_TRADE_QTY'));

/* Sandik/les izgarasindan cantaya SURUKLEME de calismali. */
ok('28. Sandik/les slotu suruklenebiliyor',
  panelSrc.includes("kind: 'storage', index: i") && panelSrc.includes("d.dataset.storage"));
ok('29. Lese esya SURUKLEYEREK de konulamiyor (tek yon)',
  panelSrc.includes('!this.storage.readOnly'));


/* ==========================================================================
 * ESYA IPUCU KUTUSU
 *
 * Tarayicinin kendi "title" ipucu tek satirlik duz yazidir: kalite rengi
 * gosteremez, stat'lari ayiramaz ve en onemlisi SURE CUBUGU cizemez.
 * "Mesalem daha ne kadar yanar" sorusuna en hizli cevap bir cubuktur.
 * ========================================================================== */
console.log("\n--- esya ipucu kutusu ---");

const tipCommonSrc = fs.readFileSync(`${ROOT}/client/js/ui/common.js`, 'utf8');
const tipHudSrc = fs.readFileSync(`${ROOT}/client/js/ui/hud.js`, 'utf8');
const tipPanelSrc = fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8');
const invSrc = fs.readFileSync(`${ROOT}/server/game/inventory.js`, 'utf8');

ok('30. Esya ipucu kutusu var', tipCommonSrc.includes('export function showItemTip'));

/* Tarayici ipucuna DONULMEMELI - donerse cubuk sessizce kaybolur. */
ok('31. Hicbir slot "title" ipucuna donmemis',
  !tipHudSrc.includes('slot.title = itemTooltip') && !tipPanelSrc.includes('.title = itemTooltip'));

ok('32. Eski yardimcilar temizlenmis (olu kod yok)',
  !tipCommonSrc.includes('export function itemTooltip')
  && !tipCommonSrc.includes('export function sayacYazisi'));

/* Dort slot turu de baglanmali: hotbar, canta, ekipman, sandik. */
ok('33. Dort slot turu de kutuya bagli',
  (tipHudSrc.match(/ipucuBagla\(/g) || []).length >= 1
  && (tipPanelSrc.match(/ipucuBagla\(/g) || []).length >= 3,
  `hotbar ${(tipHudSrc.match(/ipucuBagla\(/g) || []).length}, panel ${(tipPanelSrc.match(/ipucuBagla\(/g) || []).length}`);

/* Dinleyici BIR KERE baglanmali: slotlar her tazelemede yeniden
 * dolduruluyor, her seferinde eklenirse dinleyiciler yigilir. */
ok('34. Dinleyici yigilmiyor (bir kere baglaniyor)',
  tipHudSrc.includes('node._tipBagli') && tipPanelSrc.includes('node._tipBagli'));

/* CUBUGUN PAYDASI SUNUCUDAN gelmeli: iscilik carpani orada hesaplaniyor,
 * istemci "usta isi baltanin tavani ne" sorusunu kendi cevaplayamaz. */
ok('35. Sayac tavani sunucudan yollaniyor',
  invSrc.includes('_durMax(') && invSrc.includes('durMax: this._durMax(v)'));

ok('36. Tavan ISCILIGE gore buyuyor (kaliteli alet dayanikli)',
  invSrc.includes('statMultiplier(this.content.qualityTiers'));

/* Uc ayri kaynak ayni alani kullaniyor - ucu de tavan verebilmeli. */
for (const [ad, alan] of [['alet', 'tool.durability'], ['mesale', 'light.burnSec'], ['kova', 'water.uses']]) {
  ok(`37. Tavan ${ad} icin de hesaplaniyor`, invSrc.includes(alan));
}

/* Tavan yoksa cubuk CIZILMEMELI - yanlis payda ile cizmektense hic
 * cizmemek dogru (ekmegin dayanikliligi yok). */
ok('38. Tavani olmayan esyada cubuk cizilmiyor',
  tipCommonSrc.includes('s.dur != null && s.durMax > 0'));

/* Renk DOLULUKTAN turetilmeli: basamakli olsaydi (yesil/sari/kirmizi)
 * oyuncu esigin hangi tarafinda oldugunu kestiremezdi. */
ok('39. Cubuk rengi doluluktan surekli turetiliyor',
  tipCommonSrc.includes('Math.round(oran * 120)'));

/* ==========================================================================
 * BLOK O1 - YIGINDAN TEK PARCA KUSANMAK
 *
 * Eskiden kusanma slotu komple bosaltiyordu: bes mesalenin birini takinca
 * kalan dordu sessizce yok oluyordu. Kusanma bir "tasi" degil "cikar"
 * islemidir - mesaleYigini yerinde kalir.
 * ========================================================================== */
console.log('\n--- yigindan tek parca kusanmak ---');

const mesaleYigini = new Inventory(content);
mesaleYigini.add('torch', 5);
const mesaleSlot = mesaleYigini.slots.findIndex((s) => s?.item === 'torch');
ok('40. Bes mesale tek yiginda duruyor', mesaleYigini.slots[mesaleSlot]?.qty === 5);

ok('41. Yigindan bir mesale takildi', mesaleYigini.equipFromSlot(mesaleSlot) === 'offhand'
  && mesaleYigini.equip.offhand?.item === 'torch');
ok('42. Geri kalan yigin CANTADA DURUYOR', mesaleYigini.countOf('torch') === 4,
  `cantada ${mesaleYigini.countOf('torch')} tane`);
ok('43. Hicbir mesale kaybolmadi', mesaleYigini.countOf('torch') + 1 === 5,
  `${mesaleYigini.countOf('torch')} cantada + 1 elde`);

/* Elde mesale varken yigindan bir tane daha takmak: eldeki geri doner,
 * yigin bir azalir, toplam yine ayni kalir. */
mesaleYigini.equipFromSlot(mesaleYigini.slots.findIndex((s) => s?.item === 'torch'));
ok('44. Yigindan takas da kayipsiz', mesaleYigini.countOf('torch') + 1 === 5,
  `${mesaleYigini.countOf('torch')} cantada + 1 elde`);

/* Cikan esyayi koyacak yer yoksa: kusanma HIC olmamali. Esyayi ucurmaktansa
 * "yer yok" demek dogru. */
const tikaBasa = new Inventory(content);
tikaBasa.add('torch', 1);
tikaBasa.equipFromSlot(tikaBasa.slots.findIndex((s) => s?.item === 'torch'));
tikaBasa.add('torch', 5);
const yiginSlot = tikaBasa.slots.findIndex((s) => s?.item === 'torch');
for (let i = 0; i < tikaBasa.usableSlots(); i++) {
  if (i !== yiginSlot && tikaBasa.slots[i] === null) tikaBasa.slots[i] = { item: 'stone', qty: 1, durability: null, meta: null };
}
const oncekiMesale = tikaBasa.countOf('torch');
ok('45. Yer yokken kusanma REDDEDILIR', tikaBasa.equipFromSlot(yiginSlot) === null);
ok('46. Reddedilince hicbir sey degismedi',
  tikaBasa.countOf('torch') === oncekiMesale && tikaBasa.equip.offhand?.item === 'torch',
  `${tikaBasa.countOf('torch')} cantada + 1 elde`);

/* Yiginlanmayan esyada eski davranis aynen surmeli: slot bosalir. */
const tek = new Inventory(content);
tek.add('axe_copper', 1);
const baltaSlot = tek.slots.findIndex((s) => s?.item === 'axe_copper');
tek.equipFromSlot(baltaSlot);
ok('47. Tek parca esyada slot bosaliyor (eski davranis korundu)',
  tek.slots[baltaSlot] === null && tek.equip.mainhand?.item === 'axe_copper');

/* ==========================================================================
 * BLOK Q - ESYA KUTUSU: OKUNAKLILIK VE KARSILASTIRMA
 *
 * Kutu artik ham alan adlarini dokmuyor. Buradaki testler iki turlu:
 * bicimleme fonksiyonlari GERCEKTEN kosuluyor (shared/stats.js Node'da
 * ice aktarilabiliyor), arayuz kismi ise kaynak uzerinden dogrulaniyor
 * (client/js/ui/common.js tarayici yollari kullandigi icin ice aktarilamaz).
 * ========================================================================== */
console.log('\n--- esya kutusu ---');
{
  const kutuSrc = fs.readFileSync(`${ROOT}/client/js/ui/common.js`, 'utf8');
  const htmlKaynak = fs.readFileSync(`${ROOT}/client/index.html`, 'utf8');
  const cssSrc = fs.readFileSync(`${ROOT}/client/css/style.css`, 'utf8');

  /* --- Q2: kademe (tier) gorunmuyor ------------------------------------- */
  ok('49. Kutuda KADEME yazmiyor',
    !kutuSrc.includes('Kademe ') && !kutuSrc.includes('d.tier'));

  /* --- Q3/Q4: ham alan adlari yerine insan dili ------------------------- */
  ok('50. Ekipman slotu Turkce yaziliyor ("mainhand" degil)',
    kutuSrc.includes('EQUIP_SLOT_NAMES') && kutuSrc.includes("mainhand: 'Silah eli'")
    && !kutuSrc.includes('`Kusanilir: ${d.equip}`'));
  ok('51. Alet turu Turkce yaziliyor ("axe" degil)',
    kutuSrc.includes('TOOL_NAMES') && kutuSrc.includes("axe: 'Balta'"));
  ok('52. Statlar paylasilan sozlukten adlandiriliyor',
    kutuSrc.includes('STAT_LABELS'), 'shared/stats.js tek kaynak');

  /* --- Q5: karsilastirma ------------------------------------------------ */
  ok('53. Karsilastirma kutusu arayuzde var', htmlKaynak.includes('id="item-tip-cmp"'));
  ok('54. Iyi/kotu farkin rengi tanimli',
    cssSrc.includes('.tip-fark.iyi') && cssSrc.includes('.tip-fark.kotu'));
  ok('55. Karsilastirma kaynagi panelden veriliyor',
    kutuSrc.includes('setEquippedSource')
    && fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8').includes('setEquippedSource('));
  /* Iki kutu BIRLIKTE gizlenmeli - biri ekranda unutulursa hayalet kalir. */
  ok('56. Kutu gizlenince karsilastirma da gizleniyor',
    /hideItemTip\(\)[\s\S]{0,200}item-tip-cmp[\s\S]{0,60}add\('hidden'\)/.test(kutuSrc));

  /* --- Q6: agirlik ------------------------------------------------------ */
  ok('57. Yigin toplam agirligi yaziliyor',
    kutuSrc.includes("'Ağırlık'") && kutuSrc.includes('yığın '));

  /* --- Kalite kutuda dogru yansiyor ------------------------------------- */
  ok('58. Kalitesiz esya NOTR renk aliyor (Efsanevi Kutuk yok)',
    kutuSrc.includes('itemNameColor') && kutuSrc.includes('hasQuality(def)')
    && kutuSrc.includes('--tip-notr'));
}

/* --- Bicimleme: gercek fonksiyonlar kosuluyor ---------------------------- */
{
  const { formatStat, STAT_LOWER_IS_BETTER, STAT_ABSOLUTE, STAT_LABELS: L } =
    await import('../shared/stats.js');

  ok('59. Bonus statlar ISARETLI yaziliyor', formatStat('armor', 4) === '+4', formatStat('armor', 4));
  ok('60. Yuzde statlari yuzde isaretiyle', formatStat('moveSpeed', 3) === '+%3', formatStat('moveSpeed', 3));

  /**
   * "Vurus araligi +900 ms" YANLIS okunurdu: silahin kendi degeri, tabana
   * eklenen bir bonus degil (actions.js tabanin yerine dogrudan onu koyuyor).
   */
  ok('61. Yerine gecen statlarda ARTI ISARETI YOK',
    formatStat('attackMs', 900) === '900 ms' && formatStat('range', 128) === '128 px',
    `${formatStat('attackMs', 900)} / ${formatStat('range', 128)}`);
  ok('62. Yerine gecen statlar isaretlenmis', STAT_ABSOLUTE.has('attackMs') && STAT_ABSOLUTE.has('range'));

  /**
   * KUCUK OLANI IYI olan tek stat: vurus araligi. Duz "buyuk iyidir" kurali
   * burada tam ters bilgi verir - 900'den 1100'e cikan bir silah YAVASLAR
   * ama yesil gorunurdu.
   */
  ok('63. Vurus araliginda KUCUK olan iyi sayiliyor', STAT_LOWER_IS_BETTER.has('attackMs'));
  ok('64. Hasarda buyuk olan iyi sayiliyor', !STAT_LOWER_IS_BETTER.has('damage'));

  /* Esyalarda gecen HER stat anahtarinin bir adi olmali, yoksa kutuda ham
   * anahtar gorunur ("carrySlots +2" gibi). */
  const kullanilan = new Set();
  ITEMS.forEach((i) => { if (i.stats) Object.keys(i.stats).forEach((k) => kullanilan.add(k)); });
  const adsiz = [...kullanilan].filter((k) => !L[k]);
  ok('65. Esyalarda gecen her statin Turkce adi var', adsiz.length === 0,
    adsiz.length ? adsiz.join(', ') : `${kullanilan.size} stat`);
}

/* ==========================================================================
 * KUTU SATIN ALMADAN VE URETMEDEN ONCE DE ACILMALI
 *
 * Sikayet: "kiliclarin ne kadar hasar verdigi oyun icinde yazmiyor."
 * Dogruydu: kutu SADECE cantada, ekipmanda, hotbarda ve sandikta vardi.
 * Yani bir silahin hasarini ancak SATIN ALDIKTAN sonra gorebiliyordun -
 * "alayim mi" sorusunun sorulduğu yerlerde (dukkan, uretim listesi, pazar
 * tezgahi) hicbir sayi yoktu.
 * ========================================================================== */
console.log('\n--- kutu: alis, uretim ve pazar ---');
{
  const p = fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8');
  /* Metodun GOVDESI - cagri yerini degil TANIMI buluyoruz (satir basinda
   * "  renderShop() {"). Cagri yeri once geldigi icin duz arama yanlis
   * blogu keserdi. */
  const govde = (ad) => {
    const i = p.search(new RegExp(`^\\s*${ad}\\(\\)\\s*\\{`, 'm'));
    if (i < 0) return '';
    const acilis = p.indexOf('{', i);
    let derinlik = 0;
    for (let j = acilis; j < p.length; j++) {
      if (p[j] === '{') derinlik++;
      else if (p[j] === '}' && --derinlik === 0) return p.slice(acilis, j + 1);
    }
    return '';
  };

  ok('66. Dukkan satirinda esya kutusu var', /ipucuBagla\(row, \{ item: itemId/.test(govde('renderShop')));
  ok('67. Uretim listesinde CIKAN esyanin kutusu var',
    /ipucuBagla\(icon, \{ item: out\.item/.test(govde('renderRecipes')));
  ok('68. Pazar tezgahinda esya kutusu var',
    /ipucuBagla\(row, \{ item: l\.item/.test(govde('renderStall')));

  /* Kutu KALITEYI de tasimali: pazarda "Ender Demir Kilic" satiliyorsa
   * kutuda da Ender statlari gorunmeli, siradan olani degil. */
  ok('69. Pazar kutusu kaliteyi de tasiyor', /ipucuBagla\(row, \{ item: l\.item, qty: l\.qty, q: l\.q \}\)/.test(p));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
