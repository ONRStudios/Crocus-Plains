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
import { C2S, S2C } from '../shared/protocol.js';
import { resolveLayers } from '../shared/paperdoll.js';
import { Content } from '../server/content/content.js';
import { Npc } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { handleDialog } from '../server/game/actions.js';
import { buyFromNpc, sellPriceOf, sellToNpc } from '../server/game/shop.js';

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
/** Gezici olmayanlar: kasabadaki dukkanlar. 5 ve 9 yalniz onlari baglar. */
const KASABALILAR = DUKKANCILAR.filter((n) => !n.shop.gezici);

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
for (const n of KASABALILAR) {
  for (const s of n.shop.sells || []) {
    if (satisSahibi[s.item]) cakisan.push(`${s.item}: ${satisSahibi[s.item]} + ${n.name}`);
    satisSahibi[s.item] = n.name;
  }
}
ok('5. Ayni mali kasabada iki dukkan birden satmiyor (her dukkanin kendi kimligi)',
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
for (const itemId of satilanlar) {
  const enUcuzSatis = Math.min(...DUKKANCILAR
    .flatMap((n) => (n.shop.sells || []).filter((s) => s.item === itemId).map((s) => s.price)));
  const alanlar = DUKKANCILAR.filter((n) => n.shop.buysAnyTier || (n.shop.buys || []).includes(itemId));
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
const disarda = KASABALILAR.filter((n) => !icerdekiNpcler.has(n.id)).map((n) => n.name);
ok('9. Gezici olmayan her dukkanci bir BINANIN ICINDE (girilebilir)', disarda.length === 0, disarda.join(', '));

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

/* ==========================================================================
 * GEZICI INSANLAR (buyuk bolge)
 *
 * Kasabanin disinda yasayan alti insan. shop.gezici onlari 5 ve 9'dan muaf
 * tutar; T1 kurali (2) ve para basma (7) onlari da baglar.
 * ========================================================================== */
console.log('\n--- gezici insanlar ---');
{
  const ALTI = ['npc_woodcutter', 'npc_miner', 'npc_shepherd', 'npc_hunter', 'npc_miller', 'npc_peddler'];
  const geziciler = DUKKANCILAR.filter((n) => n.shop.gezici === true);

  const kasabaFiyati = new Map(KASABALILAR.flatMap((n) => (n.shop.sells || []).map((s) => [s.item, s.price])));
  const ortak = geziciler.flatMap((n) => (n.shop.sells || []).filter((s) => kasabaFiyati.has(s.item)).map((s) => ({ n, ...s })));
  const farkli = ortak.filter((s) => s.price !== kasabaFiyati.get(s.item));
  ok('24. Gezici dukkanda kasabada da satilan malin fiyati kasabadakiyle ayni', ortak.length > 0 && farkli.length === 0,
    farkli.map((s) => `${s.n.name} ${s.item}: ${s.price}, kasabada ${kasabaFiyati.get(s.item)}`).join(' | ') || `${ortak.length} mal`);

  ok('25. Gezici dukkan yalniz bu altisi', geziciler.map((n) => n.id).join() === ALTI.join(), geziciler.map((n) => n.name).join(', '));

  /* Selam kok dugumdur; ipucu selamdan bir secenekle acilan baska bir dugum. Olmayan dugume giden
   * secenek konusmayi sessizce kapatirdi. */
  const konusma = geziciler.flatMap((n) => {
    const { root, ...digerleri } = n.dialog;
    const ipucu = digerleri[root?.options?.find((o) => o.goto)?.goto];
    const kayip = [root, ...Object.values(digerleri)].flatMap((d) => d?.options || []).filter((o) => o.goto && !n.dialog[o.goto]);
    const hata = [];
    if (!root?.text) hata.push('selam yok');
    if (!ipucu?.text) hata.push('ipucu yok');
    if (!root?.options?.some((o) => o.action === 'open_shop')) hata.push('dukkan acilmiyor');
    if (!root?.options?.some((o) => o.goto === null && !o.action)) hata.push('vedalasma yok');
    if (kayip.length) hata.push(`olmayan dugum: ${kayip.map((o) => o.goto)}`);
    return hata.map((h) => `${n.name}: ${h}`);
  });
  ok('26. Altisinin selami, ipucu ve dukkan secenegi var', geziciler.length === 6 && konusma.length === 0, konusma.join(' | '));

  /* Oyunda mumkun bir giyim: katmanlar, ayni esyalari giymis oyuncununkiyle ayni sirada. */
  const giyim = (n) => n.layers.filter((l) => !l.startsWith('base_') && !l.startsWith('hair_')).join();
  const giyimHatasi = geziciler.flatMap((n) => {
    const hata = n.layers.filter((l) => !fs.existsSync(path.join(ROOT, 'assets/sprites/characters', `${l}.png`))).map((l) => `${l}.png yok`);
    const takili = {};
    for (const i of Object.values(ITEMS)) if (i.paperdoll && n.layers.includes(i.paperdoll)) takili[i.equip] = i;
    const sira = resolveLayers({ base: n.layers[0], hair: n.layers.find((l) => l.startsWith('hair_')) ?? null }, takili);
    if (sira.join() !== n.layers.join()) hata.push(`katman sirasi ${sira.join(' ')} olmali`);
    const es = geziciler.find((d) => d !== n && giyim(d) === giyim(n));
    if (es) hata.push(`${es.name} ile ayni giyim`);
    return hata.map((h) => `${n.name}: ${h}`);
  });
  ok('27. Giysileri ikiserli farkli, katman dosyalari var, sira oyuncununkiyle ayni', geziciler.length === 6 && giyimHatasi.length === 0,
    giyimHatasi.join(' | '));
}

/* ==========================================================================
 * DUKKAN PENCERESI, GERCEK PANEL VE GERCEK ALISVERIS
 *
 * Gezgin tuccarin "buys" listesi yok, her seyi alir: satirlari cantadan kurulur.
 * Acilistaki cantayi gosterseydi pencere acikken gelen mal (ondan alinan da)
 * ancak kapatip acinca gorunurdu. Burada paketler gercek: handleDialog paneli
 * acar, dugme buyFromNpc / sellToNpc'ye gider, canta geri panele yazilir.
 * ========================================================================== */
console.log('\n--- dukkan penceresi ---');
{
  const { dukkanPenceresi, sekmeyeBas } = await import('./_sahte-dom.mjs');
  const eskiFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, url), 'utf8')) });
  const { loadContentData } = await import('../client/js/assets.js');
  await loadContentData();
  globalThis.fetch = eskiFetch;
  const { Panels } = await import('../client/js/ui/panels.js');

  // Alisveris kaydi veritabanina yazilir; burada veritabani yok, onun bir kerelik uyarisi susturulur
  const eskiWarn = console.warn;
  console.warn = (...a) => { if (!String(a[0]).startsWith('[db] ekonomi logu')) eskiWarn(...a); };

  const content = new Content(ROOT);
  const kopya = (o) => JSON.parse(JSON.stringify(o));      // agdan gecen hal
  /** Dukkani acar. canta: [esya, adet, kalite]. */
  const dukkanAc = (npcId, canta = [], coins = 0) => {
    const npc = new Npc(content.npcs[npcId], 0, 0);
    npc.id = 7;
    const inventory = new Inventory(content), hatalar = [], scene = { entities: new Map([[7, npc]]), content };
    const d = { inventory, hatalar, paket: null };
    d.topla = (id, adet, q) => { inventory.add(id, adet, q ? { q } : null); d.panel.setInventory(kopya(inventory.toNet())); };
    d.oyuncu = {
      x: 0, y: 0, characterId: 1, coins, inventory, dialog: null,
      session: { send(tur, m) { if (tur === S2C.SHOP) d.panel.showShop(d.paket = kopya(m)); else if (tur === S2C.ERROR) hatalar.push(m.code); } },
    };
    const net = {
      send(tur, m) {
        if (tur === C2S.BUY) buyFromNpc(scene, d.oyuncu, m); else if (tur === C2S.SELL) sellToNpc(scene, d.oyuncu, m);
        d.panel.setInventory(kopya(inventory.toNet()));
      },
    };
    d.sat = (slot, qty) => sellToNpc(scene, d.oyuncu, { npcId: 7, slot, qty });
    d.panel = new Panels(net, { get coinCount() { return d.oyuncu.coins; }, input: { setTextFocus() {} } });
    for (const c of canta) d.topla(...c);
    handleDialog(scene, d.oyuncu, { npcId: 7, option: npc.def.dialog.root.options.findIndex((o) => o.action === 'open_shop') });
    return d;
  };
  const HEPSI = { shiftKey: true };                        // Shift: kac tane diye sormadan yiginin hepsi
  const ozet = () => dukkanPenceresi().satirlar.map((r) => `${r.ad} ${r.fiyat} ${r.dugme}`).join(', ');

  {
    const d = dukkanAc('npc_peddler', [], 26);
    sekmeyeBas('buys');
    const bos = dukkanPenceresi();
    ok('28. Gezgin tuccar, bos canta: "satacak bir sey yok" yazar, "alinmiyor" demez',
      bos.satirlar.length === 0 && bos.yazi === 'Çantanda satacak bir şey yok.', `${bos.yazi}`);

    sekmeyeBas('sells');
    dukkanPenceresi().satirlar.find((r) => r.ad === 'Ekmek').bas();
    sekmeyeBas('buys');
    const [ekmek, ...fazla] = dukkanPenceresi().satirlar;
    const once = d.oyuncu.coins;
    ok('29. Ondan alinan mal satis satirlarina girer', once === 0 && ekmek?.ad === 'Ekmek' && ekmek.dugme === 'Sat (1)' && !ekmek.kapali && fazla.length === 0, ozet());
    ekmek?.bas();
    ok('29b. Satis tam yazan fiyati oder, biten malin satiri kalkar',
      ekmek && d.oyuncu.coins - once === ekmek.fiyat && dukkanPenceresi().satirlar.length === 0 && dukkanPenceresi().yazi === bos.yazi,
      `yazan ${ekmek?.fiyat}, odenen ${d.oyuncu.coins - once}`);
  }

  {
    const d = dukkanAc('npc_peddler', [['wool', 2]]);
    sekmeyeBas('buys');
    const once = ozet();
    d.topla('iron_ore', 3);
    d.topla('axe_copper', 1); d.topla('axe_copper', 1, 'rare'); d.topla('axe_copper', 1);
    d.topla('sword_iron', 1, 'uncommon'); d.topla('bread', 4, 'crude'); d.topla('glowcap', 5);
    const adlar = dukkanPenceresi().satirlar.map((r) => r.ad);
    ok('30. Pencere acikken toplanan mal gorunur; kalitesi baska olan ayri, ayni olan tek satir', once.startsWith('Yün ')
      && adlar.join() === 'Yün,Demir Cevheri,Bakır Balta,Ender Bakır Balta,Kaliteli Demir Kılıç,Uyduruk Ekmek,Ay Mantarı', ozet());

    const yanlis = [];
    let satis = 0;
    for (let r; (r = dukkanPenceresi().satirlar[0]) && satis < 20; satis++) {
      const akce = d.oyuncu.coins, adet = Number(/\d+/.exec(r.dugme)?.[0]);
      r.bas(HEPSI);
      if (d.oyuncu.coins - akce !== r.fiyat * adet) yanlis.push(`${r.ad}: yazan ${r.fiyat} x ${adet}, odenen ${d.oyuncu.coins - akce}`);
    }
    ok('31. Her satirin fiyati sunucunun odedigidir (kademe ve kalite dahil), sonunda canta bosalir',
      satis === 8 && yanlis.length === 0 && d.inventory.slots.every((q) => q === null), yanlis.join(' | ') || `${satis} satis`);
  }

  {
    /* Akce oyunda cantaya girmez (Inventory.add almaz) ama yonetim araci "Esya ver" ile veritabanina yazabilir. */
    const d = dukkanAc('npc_peddler');
    sekmeyeBas('buys');
    d.inventory.slots[3] = { item: 'coin', qty: 50, durability: null, meta: null };
    d.topla('stick', 1);
    ok('32. Cantadaki akce satir olmaz, sunucu da almaz', ozet() === 'Dal 1 Sat (1)' && d.sat(3, 50) === false
      && d.hatalar.join() === 'not_sold' && d.oyuncu.coins === 0 && d.inventory.slots[3]?.qty === 50, `${ozet()}; ${d.hatalar}, ${d.oyuncu.coins} akce`);
  }

  {
    /* Listeli dukkan: paketteki fiyat zaten yuvarlanmis; istemci onu kaliteyle carpip bir daha yuvarlayinca
     * kaliteli malda yazan fiyat odenenden 1-3 akce sapiyordu. Her dukkan, listesindeki her mal, her kalite. */
    const sapan = []; let bakilan = 0;
    for (const [id, n] of Object.entries(content.npcs)) for (const item of n.shop?.buys || []) for (const { id: q } of content.qualityTiers) {
      if (!n.dialog?.root?.options.some((o) => o.action === 'open_shop')) continue;
      const d = dukkanAc(id, [[item, 1, q]]);
      sekmeyeBas('buys');
      const r = dukkanPenceresi().satirlar[n.shop.buys.indexOf(item)];
      r.bas(HEPSI); bakilan++;
      if (d.oyuncu.coins !== r.fiyat) sapan.push(`${n.name}: ${r.ad} yazan ${r.fiyat}, odenen ${d.oyuncu.coins}`);
    }
    ok('32b. Listeli dukkanda da yazan fiyat odenen fiyattir, her kalitede', bakilan > 50 && sapan.length === 0, `${bakilan} satis, ${sapan.length} sapma${sapan.length ? `: ${sapan.slice(0, 3).join(' | ')}` : ''}`);
  }

  {
    /* ESC. Pencere listesi elle yaziliydi; dukkan, araba, tapu ve tabela unutulmustu: Esc onlari kapatmiyordu.
     * Liste index.html'den okunur ki yeni eklenen pencere de unutulmasin. */
    const d = dukkanAc('npc_peddler'), p = d.panel;
    const adlar = [...fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8').matchAll(/id="panel-([a-z]+)" class="panel window/g)].map((m) => m[1]);
    p.closeAll();
    const acikKalan = adlar.filter((ad) => { const e = document.querySelector(`#panel-${ad}`); e.classList.remove('hidden'); const gordu = p.anyOpen(); p.closeAll(); const kapandi = e.classList.contains('hidden'); e.classList.add('hidden'); return !gordu || !kapandi; });
    ok('32c. Esc butun pencereleri gorur ve kapatir', adlar.length >= 14 && adlar.includes('shop') && acikKalan.length === 0 && !p.anyOpen(), `${adlar.length} pencere${acikKalan.length ? `, kapanmayan: ${acikKalan.join(', ')}` : ''}`);
  }

  for (const [no, id] of [['33', 'npc_merchant'], ['34', 'npc_miner']]) {
    const { buys, sells } = content.npcs[id].shop, ilk = buys[2];
    const d = dukkanAc(id, [[ilk, 5], ['wool', 2], ['axe_copper', 1]]);
    sekmeyeBas('buys');
    const beklenen = (adet) => buys.map((b) => `${ITEMS[b].name} ${sellPriceOf(content, b)} ${b === ilk && adet ? `Sat (${adet})` : 'Yok'}`).join(', ');
    const acilis = ozet();
    dukkanPenceresi().satirlar[2].bas(HEPSI);
    ok(`${no}. ${content.npcs[id].name}: paket ve satirlar eskisi gibi, biten mal "Yok" olarak kalir`,
      acilis === beklenen(5) && ozet() === beklenen(0)
      && JSON.stringify(d.paket) === JSON.stringify({ npcId: 7, npcKind: id, name: content.npcs[id].name, sells, buys: buys.map((item) => ({ item, price: sellPriceOf(content, item) })) }),
      acilis);
  }
  console.warn = eskiWarn;
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
