/**
 * BLOK D1 - idarenin dukkanlari ve meslek zinciri (sunucu gerekmez).
 *
 * BLOK D:
 *   "Idare (oyunun kendisi) sadece TIER 1 item satar ve alir.
 *    Bu yuzden sehirde MUTLAKA olmali: General Store, Demirci (T1 alet),
 *    Tohumcu, Kasap, Banka, Postane - ve bunlarin ICINE GIRILEBILIR olmasi.
 *    (su an oyuncu balta alamiyor -> agac kesemiyor -> craft yapamiyor.
 *     Zincir kopuk.)"
 *
 * Bu test zincirin kopuk olmadigini dogrular: her toplama isi icin gereken
 * alet bir yerden ALINABILIYOR mu, dukkanlar T1 sinirinda kaliyor mu ve
 * fiyatlar sonsuz para basmaya izin veriyor mu.
 *
 * Banka ve Postane BILEREK yok: arkalarinda emanet ve posta sistemi olmadan
 * bos kabuk olurlar (BLOK E / BLOK I). Geldiklerinde bu teste eklenecekler.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { npcBuyPrice } from '../shared/formulas.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const readMap = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'maps', `${id}.tmj`), 'utf8'));

const ITEMS = Object.fromEntries(readData('items.json').items.map((i) => [i.id, i]));
const NPCS = readData('npcs.json').npcs;
const NODES = readData('resource_nodes.json').nodes;
const RECIPES = readData('recipes.json').recipes;
const SKILLS = Object.fromEntries(readData('skills.json').lines.map((s) => [s.id, s]));
const SCENES = readData('scenes.json').scenes;

const DUKKANCILAR = NPCS.filter((n) => n.shop);

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== BLOK D1 - IDARENIN DUKKANLARI VE ZINCIR ===\n');

/* --- 1) Dukkanlar var mi? ------------------------------------------------ */
ok('1. Sehirde birden fazla dukkan var',
  DUKKANCILAR.length >= 4, DUKKANCILAR.map((n) => n.name).join(', '));

/* --- 2) IDARE SADECE T1 ALIR SATAR --------------------------------------- */
const ustTier = [];
for (const n of DUKKANCILAR) {
  for (const s of n.shop.sells || []) if ((ITEMS[s.item]?.tier ?? 1) > 1) ustTier.push(`${n.name} satiyor: ${s.item} (T${ITEMS[s.item].tier})`);
  for (const b of n.shop.buys || []) if ((ITEMS[b]?.tier ?? 1) > 1) ustTier.push(`${n.name} aliyor: ${b} (T${ITEMS[b].tier})`);
}
ok('2. Idare SADECE tier 1 alip satiyor (ustu oyuncu ekonomisi)',
  ustTier.length === 0, ustTier.join(' | '));

/* --- 3) ZINCIR: toplama icin gereken alet satin alinabiliyor mu? --------- */
const satilanlar = new Set(DUKKANCILAR.flatMap((n) => (n.shop.sells || []).map((s) => s.item)));
const gerekenAletler = [...new Set(NODES.map((n) => n.tool).filter(Boolean))];
const alinamayan = gerekenAletler.filter((tip) =>
  ![...satilanlar].some((id) => ITEMS[id]?.tool?.type === tip));
ok('3. Her toplama isi icin gereken alet bir dukkandan ALINABILIYOR',
  alinamayan.length === 0,
  alinamayan.length ? `alinamayan: ${alinamayan.join(', ')}` : gerekenAletler.join(', '));

const baltaSatan = DUKKANCILAR.find((n) => (n.shop.sells || []).some((s) => ITEMS[s.item]?.tool?.type === 'axe'));
ok('4. Baltayi satan belli bir dukkanci var (BLOK L #7)', !!baltaSatan, baltaSatan?.name);

/* --- 4) Dukkanlarin kimligi ayrisiyor ------------------------------------ */
const satisSahibi = {};
const cakisan = [];
for (const n of DUKKANCILAR) {
  for (const s of n.shop.sells || []) {
    if (satisSahibi[s.item]) cakisan.push(`${s.item}: ${satisSahibi[s.item]} + ${n.name}`);
    satisSahibi[s.item] = n.name;
  }
}
ok('5. Ayni mali iki dukkan birden satmiyor (her dukkanin kendi kimligi)',
  cakisan.length === 0, cakisan.join(' | '));

const kimlik = {
  npc_smith: (n) => (n.shop.sells || []).every((s) => ITEMS[s.item]?.tool || ITEMS[s.item]?.category === 'weapon'),
  npc_seedsman: (n) => (n.shop.sells || []).every((s) => ITEMS[s.item]?.category === 'seed'),
  npc_butcher: (n) => (n.shop.sells || []).every((s) => ITEMS[s.item]?.category === 'food'),
};
const kimlikHatasi = Object.entries(kimlik)
  .filter(([id, kural]) => { const n = NPCS.find((x) => x.id === id); return !n || !kural(n); })
  .map(([id]) => id);
ok('6. Demirci alet, Tohumcu tohum, Kasap yiyecek satiyor',
  kimlikHatasi.length === 0, kimlikHatasi.join(', ') || 'uc dukkan da kendi isinde');

/* --- 5) EKONOMI: sonsuz para basilamiyor --------------------------------- */
// Bir mali idareden ucuza alip yine idareye pahaliya satabiliyorsan para
// yoktan var olur. En dusuk SATIS fiyati, en yuksek ALIS fiyatindan buyuk olmali.
const arbitraj = [];
for (const [itemId, _] of Object.entries(satisSahibi)) {
  const enUcuzSatis = Math.min(...DUKKANCILAR
    .flatMap((n) => (n.shop.sells || []).filter((s) => s.item === itemId).map((s) => s.price)));
  const alanlar = DUKKANCILAR.filter((n) => (n.shop.buys || []).includes(itemId));
  if (!alanlar.length) continue;
  const enYuksekAlis = npcBuyPrice(ITEMS[itemId]?.value ?? 0);
  if (enYuksekAlis >= enUcuzSatis) arbitraj.push(`${itemId}: al ${enUcuzSatis} / sat ${enYuksekAlis}`);
}
ok('7. Idareden alip idareye satarak para basilamiyor', arbitraj.length === 0, arbitraj.join(' | '));

const hammaddeAlan = DUKKANCILAR.filter((n) => (n.shop.buys || []).length);
ok('8. Para GIRISI acik: hammadde alan dukkanlar var',
  hammaddeAlan.length >= 3,
  hammaddeAlan.map((n) => `${n.name} (${n.shop.buys.length} kalem)`).join(', '));

/* --- 6) Her dukkan bir BINANIN ICINDE ------------------------------------ */
const icMekanlar = SCENES.filter((s) => s.id.startsWith('indoor_'));
const icerdekiNpcler = new Set();
for (const s of icMekanlar) {
  const m = readMap(s.id);
  for (const o of m.layers.find((l) => l.name === 'spawns')?.objects || []) {
    const kind = Object.fromEntries((o.properties || []).map((p) => [p.name, p.value])).kind;
    if (kind) icerdekiNpcler.add(kind);
  }
}
const disarda = DUKKANCILAR.filter((n) => !icerdekiNpcler.has(n.id)).map((n) => n.name);
ok('9. Her dukkanci bir BINANIN ICINDE (girilebilir)', disarda.length === 0, disarda.join(', '));

/* --- 7) Binalarin kapisi haritada ---------------------------------------- */
const base = readMap('meadowbrook');
const kapilar = (base.layers.find((l) => l.name === 'zones')?.objects || [])
  .map((o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value])))
  .filter((p) => p.building);
const kapisiz = icMekanlar.filter((s) => !kapilar.some((k) => k.to === s.id)).map((s) => s.name);
ok('10. Her ic mekanin haritada bir kapisi var', kapisiz.length === 0,
  kapisiz.length ? kapisiz.join(', ') : `${kapilar.length} kapi`);

/* --- 8) Yeni meslek hatti: icki uretimi ---------------------------------- */
ok('11. Icki uretimi ayri bir ugras hatti oldu', !!SKILLS.brewing, SKILLS.brewing?.name);
const ickiTarifleri = RECIPES.filter((r) => r.skill === 'brewing');
ok('12. Icki hattinin tarifleri var', ickiTarifleri.length >= 2,
  ickiTarifleri.map((r) => `${r.name} (sv.${r.reqLevel})`).join(', '));

const alkolluler = Object.values(ITEMS).filter((i) => (i.tags || []).includes('alcohol'));
const yanlisHat = alkolluler.filter((i) => {
  const tarif = RECIPES.find((r) => (r.outputs || []).some((o) => o.item === i.id));
  return tarif && tarif.skill !== 'brewing';
}).map((i) => i.name);
ok('13. Butun alkollu icecekler icki hattindan uretiliyor', yanlisHat.length === 0,
  yanlisHat.join(', ') || alkolluler.map((i) => i.name).join(', '));

/* --- 9) Kaydedilmis kapsam disi: Banka / Postane -------------------------- */
ok('14. Banka ve Postane henuz yok - bilerek (BLOK E / BLOK I bekliyor)',
  !SCENES.some((s) => s.id === 'indoor_bank' || s.id === 'indoor_post'),
  'sistemleri gelince eklenecek');

/* ==========================================================================
 * BLOK P2 - SATISTAN SONRA ADET GUNCELLENMIYORDU
 *
 * Dukkan penceresindeki "Sat (5)" yazisi CANTADAN okunuyor. Yeni envanter
 * paketi geldiginde tazelenen paneller tek tek sayiliyordu (canta, uretim,
 * sandik, stant) ve DUKKAN o listede yoktu: satis oluyordu, akce geliyordu,
 * ama sayi ekranda oldugu gibi kaliyordu. Panel kapanip acilinca duzelmesi
 * verinin degil GORUNUMUN eski oldugunu soyluyordu.
 * ========================================================================== */
console.log('\n--- satistan sonra adet tazeleniyor mu ---');

const panelSrc = fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8');

/** Kaynaktan bir metodun govdesini keser (suslu parantez sayarak). */
function metotGovdesi(src, ad) {
  const bas = src.indexOf(`\n  ${ad}(`);
  if (bas < 0) return null;
  const acilis = src.indexOf('{', bas);
  let derinlik = 0;
  for (let i = acilis; i < src.length; i++) {
    if (src[i] === '{') derinlik++;
    else if (src[i] === '}' && --derinlik === 0) return src.slice(acilis, i + 1);
  }
  return null;
}

const govdeSetInv = metotGovdesi(panelSrc, 'setInventory');
ok('15. setInventory kaynakta bulundu', !!govdeSetInv);

/* Sayi CANTADAN geliyor - yoksa tazelemenin bir anlami olmazdi. */
ok('16. "Sat (n)" sayisi cantadan okunuyor',
  /Sat \(\$\{adet\}\)/.test(panelSrc) && /this\.inventory\.slots\[slot\]\.qty/.test(panelSrc));

/* Asil duzeltme: yeni envanter gelince acik dukkan da yeniden ciziliyor. */
ok('17. Yeni envanter gelince ACIK dukkan yeniden ciziliyor',
  !!govdeSetInv && /renderShop\(\)/.test(govdeSetInv));

/* Kapali panel bosuna cizilmemeli - her paket icin dort panel cizmek gereksiz. */
ok('18. Kapali dukkan bosuna cizilmiyor',
  !!govdeSetInv && /elShop\.classList\.contains\('hidden'\)/.test(govdeSetInv));

/* Cantaya bakan butun acik paneller tazelenmeli - biri unutulursa ayni hata
 * baska bir pencerede tekrar eder. */
for (const [ad, cagri] of [['canta', 'renderInventory'], ['uretim', 'renderRecipes'],
  ['sandik', 'renderStorage'], ['stant', 'renderStall'], ['dukkan', 'renderShop']]) {
  ok(`19. Envanter degisince ${ad} paneli tazeleniyor`,
    !!govdeSetInv && govdeSetInv.includes(`${cagri}()`));
}

/* ==========================================================================
 * BLOK R2 - IDARE UCUZA ALIR
 *
 * Kullanicinin kurali: "herseyin fiyati NPC'ye satarken dusuk olsun."
 * Idare bir cop kutusu, kazanc kapisi degil - kar oyuncu pazarindan gelir.
 * ========================================================================== */
console.log('\n--- idare ucuza alir ---');
{
  const { NPC_BUY_RATE, npcBuyPrice, npcSellPrice } = await import('../shared/formulas.js');
  const shopSrc = fs.readFileSync(`${ROOT}/server/game/shop.js`, 'utf8');
  const ekoSrc = fs.readFileSync(`${ROOT}/tests/economy.test.mjs`, 'utf8');

  ok('20. Idare degerin yarisindan azini oduyor', NPC_BUY_RATE <= 0.35,
    `%${Math.round(NPC_BUY_RATE * 100)}`);

  /**
   * ORAN TEK YERDE. Ayni sayi eskiden UC yerde yaziliydi: shop.js, formulas.js
   * ve economy testi. Biri degisip digerleri kalsa sunucu bir fiyat hesaplar,
   * test baska bir fiyat bekler, oyuncu ucuncusunu gorurdu - ve testin
   * sucladigi yer yanlis olurdu.
   */
  /* Yorumlari at: aciklama satirindaki bir sayi "gomulu sabit" degildir.
   * (Ilk halinde bu testi kendi yorumum kaldirmisti.) */
  const koduAyikla = (src) => src.split('\n')
    .filter((l) => { const t = l.trim(); return !t.startsWith('*') && !t.startsWith('//') && !t.startsWith('/*'); })
    .join('\n');

  const gomulu = [];
  if (/NPC_BUY_RATE\s*=\s*[\d.]/.test(koduAyikla(shopSrc))) gomulu.push('shop.js kendi oranini tanimliyor');
  if (/\*\s*0\.\d+\b/.test(koduAyikla(ekoSrc))) gomulu.push('economy testi sabit carpan kullaniyor');
  ok('21. Alis orani TEK YERDE tanimli', gomulu.length === 0, gomulu.join(', '));

  /**
   * 1 AKCE TABANI YENI OYUNCUYU KORUYOR: ucuz hammadde hangi oranda olursa
   * olsun 1 akce eder. Oran dusurmek sadece DEGERLI mali vurur - ilk
   * saatteki oduncu bundan etkilenmez.
   */
  for (const id of ['log_oak', 'stick', 'fiber', 'stone']) {
    ok(`22. ${id} hala 1 akce ediyor (baslangic ekonomisi korunuyor)`,
      npcBuyPrice(ITEMS[id].value) >= 1, `${ITEMS[id].value} -> ${npcBuyPrice(ITEMS[id].value)} akce`);
  }

  /* Idareden alip idareye satmak HER ZAMAN zarar - yoksa sonsuz para. */
  const arbitraj = Object.values(ITEMS).filter((i) => npcBuyPrice(i.value) >= npcSellPrice(i.value));
  ok('23. Idareden alip idareye satmak zarar ettiriyor', arbitraj.length === 0,
    arbitraj.map((i) => i.id).join(', ') || `${Object.keys(ITEMS).length} esya kontrol edildi`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
