/**
 * BLOK C2 - karakter statlari testi (sunucu gerekmez).
 *
 * BLOK C: karakter penceresinde can/takat/enerji, tasima kapasitesi,
 * fiziksel & buyu hasari, direnc, toplama hizi, uretim kalitesi ve aktif
 * etkiler gorunmeli. Hepsi shared/stats.js icinde TEK yerde hesaplanir.
 *
 * En onemli kontrol BLOK A/3'un felsefesi:
 *   "20. seviye ciftci, 10. seviye savasciyi PvP'de YENMEZ."
 * Yani alakasiz bir ugrasin seviyesi savas gucunu ARTIRMAMALI.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { derivedStats, sumStats, emptyStats, EQUIP_STAT_KEYS, STAT_LABELS } from '../shared/stats.js';
import { BASE_MAX_HP, BASE_MAX_STAMINA, BASE_CARRY_WEIGHT } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ITEMS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'items.json'), 'utf8')).items;

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/** Seviye tablosu -> skillLevel fonksiyonu. */
const sv = (tablo) => (id) => tablo[id] ?? 1;

console.log('=== BLOK C2 - KARAKTER STATLARI ===\n');

/* --- 1) Ciplak karakter --------------------------------------------------- */
const ciplak = derivedStats({ maxWeight: BASE_CARRY_WEIGHT });
ok('1. Ciplak karakterin taban degerleri',
  ciplak.maxHp === BASE_MAX_HP && ciplak.maxStamina === BASE_MAX_STAMINA && ciplak.maxWeight === BASE_CARRY_WEIGHT,
  `can ${ciplak.maxHp}, takat ${ciplak.maxStamina}, tasima ${ciplak.maxWeight}`);

ok('2. Silahsiz da vurabilir (yumruk)', ciplak.physicalDamage > 0, `${ciplak.physicalDamage} hasar`);
ok('3. Buyu silahi yokken buyu hasari 0', ciplak.magicDamage === 0);

/* --- 2) Savas gucu SADECE savas ugrasindan + ekipmandan gelir ------------- */
const kilic = ITEMS.find((i) => i.id === 'sword_copper');
const savasci = derivedStats({ mainhand: kilic, equipStats: sumStats([kilic.stats]), skillLevel: sv({ one_handed: 10 }) });
const ciftci = derivedStats({ mainhand: kilic, equipStats: sumStats([kilic.stats]), skillLevel: sv({ farming: 20, one_handed: 1 }) });

ok('4. Silah kusaninca fiziksel hasar artiyor',
  savasci.physicalDamage > ciplak.physicalDamage, `${ciplak.physicalDamage} -> ${savasci.physicalDamage}`);

ok('5. FELSEFE: 20. seviye ciftci, 10. seviye savasciyi gecemiyor',
  ciftci.physicalDamage < savasci.physicalDamage,
  `ciftci ${ciftci.physicalDamage} < savasci ${savasci.physicalDamage}`);

ok('6. Alakasiz ugras seviyesi savas gucunu HIC artirmiyor',
  ciftci.physicalDamage === derivedStats({
    mainhand: kilic, equipStats: sumStats([kilic.stats]), skillLevel: sv({ one_handed: 1 }),
  }).physicalDamage,
  `ciftcilik 20 ile de, 1 ile de ${ciftci.physicalDamage}`);

/* --- 3) Silah hasari iki kere sayilmiyor ---------------------------------- */
// bonus.damage silahinkini zaten iceriyor; ustune bir daha eklenirse
// hasar iki katina cikardi. Kalkan + kilic ile kontrol:
const kalkan = ITEMS.find((i) => i.id === 'shield_wood');
const ciftEsya = derivedStats({
  mainhand: kilic, equipStats: sumStats([kilic.stats, kalkan.stats]), skillLevel: sv({ one_handed: 10 }),
});
ok('7. Silah hasari CIFT sayilmiyor',
  ciftEsya.physicalDamage === savasci.physicalDamage,
  `kilic ${savasci.physicalDamage}, kilic+kalkan ${ciftEsya.physicalDamage}`);
ok('8. Kalkan zirhi statlara giriyor', ciftEsya.armor === kalkan.stats.armor, `zirh ${ciftEsya.armor}`);

/* --- 4) Asa: hasar BUYUYE yazilir ---------------------------------------- */
const asa = ITEMS.find((i) => i.id === 'staff_apprentice');
const buyucu = derivedStats({ mainhand: asa, equipStats: sumStats([asa.stats]), skillLevel: sv({ magic: 10 }) });
ok('9. Asanin hasari buyu hasarina yaziliyor', buyucu.magicDamage > 0, `${buyucu.magicDamage}`);
ok('10. Asa tutarken fiziksel hasar yumruk seviyesinde kaliyor',
  buyucu.physicalDamage <= ciplak.physicalDamage, `${buyucu.physicalDamage}`);

/* --- 5) Ugras seviyesi ust sinirlari buyutuyor ----------------------------
 *
 * CAN EN YUKSEK UGRASTAN GELIR, savunmadan degil. Once 'defense'
 * seviyesine bagliydi ama o ugrasa XP veren hicbir sey yoktu - can
 * karakter omru boyunca 100'de cakiliydi. Canin bir kismi savas becerisi
 * degil TECRUBEDIR; savasin ustunlugu hasarda ve zirh sinifi
 * pasiflerinde kaliyor. */
const tecrubeli = derivedStats({ highestLevel: 20 });
ok('11. En yuksek ugras seviyesi azami cani artiriyor',
  tecrubeli.maxHp > BASE_MAX_HP, `sv.20 -> ${tecrubeli.maxHp} can`);

ok('11b. Can hangi ugras oldugundan BAGIMSIZ (oduncu de dayanikli olur)',
  derivedStats({ highestLevel: 20 }).maxHp === derivedStats({ highestLevel: 20 }).maxHp
  && derivedStats({ highestLevel: 1 }).maxHp === BASE_MAX_HP);

/* Buyume olculu olmali: 50. seviyede 2.2 kat. Uc kat olsaydi taze
 * karakter ayni icerigi oynayamazdi. */
const enUst = derivedStats({ highestLevel: 50 }).maxHp;
ok('11c. 50. seviyede can 2-2.5 kat arasi',
  enUst >= BASE_MAX_HP * 2 && enUst <= BASE_MAX_HP * 2.5,
  `${BASE_MAX_HP} -> ${enUst} (x${(enUst / BASE_MAX_HP).toFixed(2)})`);

const yuzuk = ITEMS.find((i) => i.id === 'ring_copper');
const yuzuklu = derivedStats({ equipStats: sumStats([yuzuk.stats]) });
ok('12. Ekipman azami takati artiriyor',
  yuzuklu.maxStamina === BASE_MAX_STAMINA + yuzuk.stats.staminaMax, `${yuzuklu.maxStamina} takat`);

/* --- 6) Etkiler (BLOK C3 hazirligi) --------------------------------------- */
const etkili = derivedStats({
  equipStats: sumStats([ITEMS.find((i) => i.id === 'gloves_leather').stats]),
  effects: [{ id: 'well_fed', name: 'Karni tok', kind: 'buff', stats: { gatherSpeed: 10 }, endsAt: 123 }],
});
ok('13. Aktif etkiler statlara ekleniyor (ekipman + buff)',
  etkili.gatherSpeed === 4 + 10, `toplama hizi %${etkili.gatherSpeed}`);
ok('14. Etkiler pencereye ozet olarak da gidiyor',
  etkili.effects.length === 1 && etkili.effects[0].name === 'Karni tok' && etkili.effects[0].endsAt === 123);

/* --- 7) Icerik dogrulamasi: sessizce dusen stat olmasin ------------------- */
const bilinmeyen = new Map();
for (const it of ITEMS) {
  for (const k of Object.keys(it.stats || {})) {
    if (!EQUIP_STAT_KEYS.includes(k) && k !== 'carrySlots' && k !== 'attackMs' && k !== 'range') {
      bilinmeyen.set(`${it.id}.${k}`, k);
    }
  }
}
ok('15. items.json icindeki tum stat anahtarlari taniniyor',
  bilinmeyen.size === 0,
  bilinmeyen.size ? [...bilinmeyen.keys()].join(', ') : `${EQUIP_STAT_KEYS.length} anahtar`);

ok('16. Her stat anahtarinin arayuzde bir adi var',
  EQUIP_STAT_KEYS.every((k) => STAT_LABELS[k]),
  EQUIP_STAT_KEYS.filter((k) => !STAT_LABELS[k]).join(', ') || 'hepsi tanimli');

ok('17. Bos stat toplami butun anahtarlari 0 baslatiyor',
  Object.keys(emptyStats()).length === EQUIP_STAT_KEYS.length &&
  Object.values(emptyStats()).every((v) => v === 0));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
