/**
 * BLOK E2 - ARAZI ICI SANDBOX, KURALLAR (sunucu gerekmez).
 *
 * BLOK E: "Ici tamamen SANDBOX: ev, tarla, agil, craft istasyonu, stand, dekor.
 *          ARAZI GUVENLIGI: oyuncu kendi citini/kapisini/kilidini kurar.
 *          Baskasinin arazisine girilebilir ama YIKILAMAZ.
 *          Kilit acikssa -> iceri girilir ve YAGMALANABILIR."
 *
 * Burada iki sey sinaniyor:
 *   1. Yapi tanimlari TUTARLI mi - sprite'i var mi, malzemesi gercekten
 *      uretilebiliyor mu, arazine kurdugun istasyon gercekten bedava mi?
 *   2. KILIT KURALI dogru mu - kapali kapi kati, acik kapi degil. Bu kural
 *      hem istemcide hem sunucuda AYNI dosyadan okunur; ayrisirsa oyuncu
 *      gorunmez duvara carpar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENTITY } from '../shared/constants.js';
import { ERR, ERR_TEXT } from '../shared/protocol.js';
import { entityStationKey } from '../shared/stations.js';
import { collisionBoxFor, shadowRectsFor } from '../shared/collision.js';
import { SIGN_MAX_CHARS } from '../shared/constants.js';
import { signTemizle } from '../server/game/build.js';
import { Inventory } from '../server/game/inventory.js';
import { footprintOf, anchorOf, tileOf, parselDoldu } from '../server/game/build.js';
import { stationFee } from '../server/game/economy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

const BUILD = readData('buildables.json');
const OBJ = BUILD.objects;
const ITEMS = readData('items.json').items;
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const RECIPES = readData('recipes.json').recipes;
const NODES = readData('resource_nodes.json').nodes;
const STATIONS = readData('stations.json').stations;
const SKILLS = readData('skills.json').lines;
const MAX_LEVEL = readData('skills.json').maxLevel ?? 50;
const ECONOMY = readData('economy.json');

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== BLOK E2 - ARAZI ICI SANDBOX ===\n');

/* ==========================================================================
 * 1) TANIMLAR TUTARLI MI?
 * ========================================================================== */
// 'sign': okunacak metni olan yapi - dekordan farki E ile bir sey ACMASI
const KINDS = ['barrier', 'gate', 'storage', 'station', 'decor', 'sign', 'farm', 'floor'];

ok('1. Yapilar veride tanimli, kodda degil',
  OBJ.length >= 6, `${OBJ.length} yapi`);

ok('2. Her yapinin gecerli bir turu var',
  OBJ.every((o) => KINDS.includes(o.kind)),
  [...new Set(OBJ.map((o) => o.kind))].join(', '));

ok('3. BLOK E\'nin saydigi tur basliklari karsilaniyor',
  ['barrier', 'gate', 'storage', 'station', 'decor'].every((k) => OBJ.some((o) => o.kind === k)),
  'cit / kapi / depo / uretim / dekor');

const spriteVar = (rel) => rel && fs.existsSync(path.join(ROOT, 'assets', 'sprites', rel));
ok('4. Her yapinin PNG dosyasi diskte var',
  OBJ.every((o) => spriteVar(o.sprite)),
  OBJ.filter((o) => !spriteVar(o.sprite)).map((o) => o.id).join(', ') || 'hepsi tamam');

ok('5. Sprite olcusu tanimda YAZMIYOR (PNG\'den okunur)',
  OBJ.every((o) => o.width === undefined && o.height === undefined));

ok('6. Her yapinin malzemesi tanimli item',
  OBJ.every((o) => (o.cost || []).every((c) => byId[c.item])));

ok('7. Her yapinin ugrasi tanimli',
  OBJ.every((o) => SKILLS.some((s) => s.id === o.skill)),
  [...new Set(OBJ.map((o) => o.skill))].join(', '));

ok('8. Gereken seviyeler ugras tavaninin altinda',
  OBJ.every((o) => (o.reqLevel ?? 1) <= MAX_LEVEL));

/* --- Malzeme gercekten elde edilebiliyor mu? ------------------------------
 * Bulunamayan bir malzeme yapiyi sessizce kurulamaz yapar. */
const uretilen = new Set();
for (const r of RECIPES) for (const o of r.outputs || []) uretilen.add(o.item);
for (const n of NODES) for (const y of n.yields || []) uretilen.add(y.item);
const eksikMalzeme = [];
for (const o of OBJ) {
  for (const c of o.cost || []) if (!uretilen.has(c.item)) eksikMalzeme.push(`${o.id}:${c.item}`);
}
ok('9. Butun malzemeler oyunda uretilebiliyor/toplanabiliyor',
  eksikMalzeme.length === 0, eksikMalzeme.join(', ') || 'zincir kapali');

/* ==========================================================================
 * 2) "ARAZINE KURDUGUN ISTASYON BEDAVA" (BLOK E)
 * ========================================================================== */
const istasyonYapilari = OBJ.filter((o) => o.kind === 'station');
ok('10. Uretim istasyonlari araziye kurulabiliyor',
  istasyonYapilari.length >= 3, istasyonYapilari.map((o) => o.name).join(', '));

ok('11. Her istasyon yapisi gercek bir istasyona baglaniyor',
  istasyonYapilari.every((o) => STATIONS.some((s) => s.id === o.station && s.station)));

/** stationFee icin sahte icerik - sadece bu testin ihtiyaci kadar. */
const content = { economy: ECONOMY, stationList: STATIONS };
const orsTarifi = RECIPES.find((r) => r.station === 'anvil');
const sehirOrs = { def: STATIONS.find((s) => s.id === 'station_anvil') };
const arazidekiOrs = { def: OBJ.find((o) => o.id === 'build_anvil') };

ok('12. Sehirdeki ORTAK istasyon ucretli',
  stationFee(content, orsTarifi, sehirOrs) > 0,
  `${stationFee(content, orsTarifi, sehirOrs)} akce`);
ok('13. ARAZINE KURDUGUN istasyon BEDAVA (BLOK E)',
  stationFee(content, orsTarifi, arazidekiOrs) === 0);
ok('14. Bedava olmasi tesaduf degil - "fee": 0 veride yaziyor',
  istasyonYapilari.every((o) => o.fee === 0));

/* ==========================================================================
 * 3) KILIT KURALI  -  guvenligin tamami buna dayaniyor
 * ========================================================================== */
const kapi = OBJ.find((o) => o.kind === 'gate');
const cit = OBJ.find((o) => o.kind === 'barrier');
const sandik = OBJ.find((o) => o.kind === 'storage');

ok('15. KAPALI kapi kati - kimse gecemez',
  !!collisionBoxFor(ENTITY.BUILD, kapi, { open: false }),
  JSON.stringify(collisionBoxFor(ENTITY.BUILD, kapi, { open: false })));

ok('16. ACIK kapidan gecilir',
  collisionBoxFor(ENTITY.BUILD, kapi, { open: true }) === null);

ok('17. Kapinin acik hali AYRI PNG - kilit gozle gorunur',
  !!kapi.spriteOpen && spriteVar(kapi.spriteOpen));

ok('18. Cit her zaman kati (kilidi yok, duvar gibi)',
  !!collisionBoxFor(ENTITY.BUILD, cit, { open: true })
  && !!collisionBoxFor(ENTITY.BUILD, cit, { open: false }));

ok('19. Sandik kati - uzerinden gecilip icine basilamaz',
  !!collisionBoxFor(ENTITY.BUILD, sandik, {}));

const tabela = OBJ.find((o) => o.id === 'build_signpost');
ok('20. Carpisma kutusu olmayan dekorun icinden gecilir',
  collisionBoxFor(ENTITY.BUILD, tabela, {}) === null);

ok('21. Sandik esya aliyor', (sandik.slots ?? 0) > 0, `${sandik.slots} yigin`);

/* ==========================================================================
 * 4) YERLESIM GEOMETRISI
 *
 * Yapilar tile izgarasina oturur. Ayak noktasi <-> tile cevrimi kaybolursa
 * kayitli yapilar geri yuklenirken kayar.
 * ========================================================================== */
let geriDonusOk = true;
const kaymalar = [];
for (const o of OBJ) {
  for (const [tx, ty] of [[10, 10], [0, 0], [137, 291]]) {
    const a = anchorOf(o, tx, ty);
    const t = tileOf(o, a.x, a.y);
    if (t.tx !== tx || t.ty !== ty) { geriDonusOk = false; kaymalar.push(`${o.id}@${tx},${ty}`); }
  }
}
ok('22. tile -> ayak noktasi -> tile cevrimi kayipsiz',
  geriDonusOk, kaymalar.join(', ') || 'hepsi yerinde');

ok('23. Cok tile\'li yapi tanimlanabiliyor (ocak 2x2)',
  OBJ.some((o) => footprintOf(o).w > 1 || footprintOf(o).h > 1),
  OBJ.filter((o) => footprintOf(o).w > 1 || footprintOf(o).h > 1).map((o) => `${o.id} ${footprintOf(o).w}x${footprintOf(o).h}`).join(', '));

const ocak = OBJ.find((o) => o.id === 'build_forge');
const oa = anchorOf(ocak, 20, 30);
ok('24. Ayak noktasi alanin ALT-ORTASI',
  oa.x === (20 + 1) * 16 && oa.y === (30 + 2) * 16, `(${oa.x}, ${oa.y})`);

/* ==========================================================================
 * 5) AYARLAR VERIDE
 * ========================================================================== */
ok('25. Parsel basina yapi siniri var',
  BUILD.maxPerPlot >= 1, `${BUILD.maxPerPlot} yapi`);
{
  // 60 iken 20 x 9 parselin cevre citi (54) hakkin tamamini yiyordu: iceri 6 parca kaliyordu
  const icKare = 18 * 7, cit = 2 * (20 + 9) - 4, kalan = BUILD.maxPerPlot - cit;
  ok('25b. Cevresi citle kapanan 20 x 9 arazinin icinin en az ucte ikisi dolabilir',
    kalan >= icKare * 2 / 3, `${kalan} parca, ic ${icKare} kare`);
  const mesale = OBJ.find((o) => o.light), citDef = OBJ.find((o) => o.id === 'fence_wood');
  const dizi = (def, n) => Array.from({ length: n }, () => ({ def }));
  const dolu = (m, def) => parselDoldu(BUILD, m, def);
  ok('25c. Parca siniri: son parca kurulur, bir fazlasi reddedilir',
    dolu(dizi(citDef, BUILD.maxPerPlot - 1), citDef) === null
    && dolu(dizi(citDef, BUILD.maxPerPlot), citDef)?.kod === ERR.PLOT_FULL
    && dolu(dizi(citDef, BUILD.maxPerPlot), citDef)?.max === BUILD.maxPerPlot);
  // Her isik ayri cizilir: 150 mesaleli tek arazi komsularin da kare hizini dorde bolerdi (olculdu)
  ok('25d. Isik siniri ayri: isiklar dolunca mesale reddedilir, cit yine kurulur',
    BUILD.maxLightsPerPlot >= 20 && BUILD.maxLightsPerPlot <= 60
    && dolu(dizi(mesale, BUILD.maxLightsPerPlot - 1), mesale) === null
    && dolu(dizi(mesale, BUILD.maxLightsPerPlot), mesale)?.kod === ERR.PLOT_LIGHTS
    && dolu(dizi(mesale, BUILD.maxLightsPerPlot), citDef) === null
    && /ışık/.test(ERR_TEXT[ERR.PLOT_LIGHTS] || ''));
}
ok('26. Sokum iadesi 0 ile 1 arasinda',
  BUILD.refundRatio >= 0 && BUILD.refundRatio <= 1, `${BUILD.refundRatio}`);

/* ==========================================================================
 * 6) SANDIKTAN ALIRKEN ESYA BOZULMUYOR
 *
 * Sandiktan yipranmis bir alet alirken normal add() kullanilsaydi alet
 * sifirdan saglam cikardi - bedava onarim. placeEntry bunu engeller.
 * ========================================================================== */
const envIcerik = {
  item: (id) => byId[id] || null,
  stackLimit: (id) => byId[id]?.stack ?? 1,
  isCurrency: (id) => byId[id]?.category === 'currency',
};
const env = new Inventory(envIcerik);
env.placeEntry({ item: 'axe_copper', qty: 1, durability: 7, meta: { q: 'uncommon' } });
const konan = env.slots.find((s) => s && s.item === 'axe_copper');
ok('27. Sandiktan alinan alet YIPRANMIS haliyle geliyor',
  konan?.durability === 7, `dayaniklilik ${konan?.durability}`);
ok('28. Kalitesi de korunuyor', konan?.meta?.q === 'uncommon');

const env2 = new Inventory(envIcerik);
env2.placeEntry({ item: 'plank', qty: 5, durability: null, meta: null });
env2.placeEntry({ item: 'plank', qty: 3, durability: null, meta: null });
const tahta = env2.slots.filter((s) => s && s.item === 'plank');
ok('29. Dayanikligi olmayan esya normalde yiginlaniyor',
  tahta.length === 1 && tahta[0].qty === 8, `${tahta.length} yigin, ${tahta[0]?.qty} adet`);

/* --- Ozet ---------------------------------------------------------------- */

/* ==========================================================================
 * INSA PANELI VERISIZ ACILMAMALI
 *
 * Hata neydi: menu SADECE B tusuna basilinca sunucudan isteniyordu.
 * HUD'daki "Insa" dugmesi paneli aciyor ama veri istemiyordu; panel de
 * veri yoksa hicbir sey cizmeden donuyordu. Arazisi olan oyuncu bos bir
 * pencere goruyor ve hicbir sey insa edemiyordu.
 *
 * Online testler bunu goremezdi: onlar plotBuild mesajini DOGRUDAN
 * yolluyor, panelden gecmiyor.
 * ========================================================================== */
console.log("\n--- insa paneli ---");

const panelSrc = fs.readFileSync(`${ROOT}/client/js/ui/panels.js`, 'utf8');
const mainSrc = fs.readFileSync(`${ROOT}/client/js/main.js`, 'utf8');

/* Panel her acilista sunucudan istemeli: icerik ANLIK duruma bagli
 * (hangi parseldesin, cantanda malzeme var mi, seviyen yetiyor mu). */
ok('30. Panel acilirken menu sunucudan isteniyor',
  panelSrc.includes("this.net.send(C2S.BUILD_OPEN, {})"));

/* Tus ve HUD dugmesi AYNI yoldan gecmeli - biri calisip obiru calismasin. */
ok('31. B tusu da ayni yoldan geciyor (panels.open)',
  mainSrc.includes("if (input.pressed('KeyB')) panels.open('build');"),
  'tus artik dogrudan mesaj yollamiyor');

/* Veri gelmeden panel BOS kalmamali - kullanici neyi bekledigini bilsin. */
ok('32. Veri gelmeden bilgilendirme ciziliyor (sessiz bos pencere yok)',
  panelSrc.includes("İnşa listesi alınıyor..."));

/* Sunucu tarafi: menu her cagrildiginda listeyi TAZE kuruyor mu? */
const OBJECTS = BUILD.objects;
const buildSrc = fs.readFileSync(`${ROOT}/server/game/build.js`, 'utf8');
ok('33. Sunucu listeyi her istekte tazeliyor (afford/level anlik)',
  buildSrc.includes('afford: player.inventory.hasAll') && buildSrc.includes('level: player.skills.level'));


/* ==========================================================================
 * TABELA VE ETKILESIM
 *
 * Uc sikayet, tek yerden: "tabelaya E'ye basiyorum bir sey olmuyor",
 * "citin golgesine ve etkilesim noduna gerek yok".
 *
 * Kural artik VERIDE: her yapi "interact" ve "shadow" alanini tasiyor.
 * Kodda "kind barrier ise" diye varsayilmiyor - yeni bir yapi turu
 * eklendiginde kodu degil veriyi yazacaksin.
 * ========================================================================== */
console.log("\n--- tabela ve etkilesim ---");


const worldSrc = fs.readFileSync(`${ROOT}/client/js/world.js`, 'utf8');
const rendererSrc = fs.readFileSync(`${ROOT}/client/js/render/renderer.js`, 'utf8');

/* --- Hangi yapi etkilesir --- */
const tCit = OBJECTS.find((o) => o.id === 'fence_wood');
const tTabela = OBJECTS.find((o) => o.id === 'build_signpost');
const tSandik = OBJECTS.find((o) => o.id === 'chest_wood');

ok('34. Cit ETKILESMEZ (E rozeti cikmasin)', tCit.interact === false);
/* DIKKAT iki ayri alan: "shadowBlob" sprite'in altindaki dekoratif leke,
 * "shadow" ise isigin kesildigi yer (BLOK W4). Once ikisi de "shadow"
 * adiniydi; cit icin biri "leke cizme", digeri "iki direk" demek istiyor. */
ok('35. Citin LEKESI yok (yassi yapinin altinda pislik gibi duruyordu)', tCit.shadowBlob === false);
/* Ham veri cizim de olabilir (W5) - sayilan sey OYUNUN gordugu parcalar. */
const citGolge = shadowRectsFor(ENTITY.BUILD, tCit);
ok('35b. Citin GOLGE IZI iki direk - arasindan isik gecer (BLOK W4)',
  citGolge?.length === 2 && citGolge[0].x < 0 && citGolge[1].x > 0, JSON.stringify(citGolge));
ok('35c. Hicbir tanimda eski "shadow: false" bicimi kalmadi',
  OBJECTS.every((o) => o.shadow === undefined || Array.isArray(o.shadow)),
  OBJECTS.filter((o) => o.shadow !== undefined && !Array.isArray(o.shadow)).map((o) => o.id).join(', '));
ok('36. Tabela etkilesir ve kendi turu var', tTabela.interact === true && tTabela.kind === 'sign');
ok('37. Sandik hala etkilesir (gerilemedik)', tSandik.interact === true);

/* Her yapi bir karar TASIMALI - eksik kalan sessizce etkilesmez olur. */
const tKararsiz = OBJECTS.filter((o) => typeof o.interact !== 'boolean');
ok('38. Her yapinin etkilesim karari veride', tKararsiz.length === 0,
  tKararsiz.map((o) => o.id).join(', ') || 'hepsi tanimli');

/* --- Istemci ve sunucu ayni bayragi okuyor mu --- */
ok('39. Istemci etkilesmeyeni HEDEFLEMIYOR',
  worldSrc.includes('Data.buildables[e.k]?.interact'));
ok('40. Istemci lekesizi CIZMIYOR',
  rendererSrc.includes("Data.buildables[e.k]?.shadowBlob === false"));

/* --- Tabela --- */
ok('41. Tabela E ile aciliyor (sunucu tarafi)',
  buildSrc.includes("if (e.def.kind === 'sign') return openSign"));
ok('42. Arazi tabelasini SADECE SAHIBI yazabiliyor',
  buildSrc.includes('if (e.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);')
  && buildSrc.includes('requestSignSet'));

/* Metin SUNUCUDA kirpilir - istemci ne yazdigina karar veremez. */
const kontrolLu = 'Merhaba' + String.fromCharCode(0) + String.fromCharCode(7) + '\ndunya';
ok('43. Gorunmez kontrol karakterleri atiliyor, satir sonu KALIYOR',
  signTemizle(kontrolLu) === 'Merhaba\ndunya',
  JSON.stringify(signTemizle(kontrolLu)));

ok('44. Metin ust sinirla kirpiliyor',
  signTemizle('a'.repeat(SIGN_MAX_CHARS + 200)).length === SIGN_MAX_CHARS,
  `${SIGN_MAX_CHARS} karakter`);

ok('45. Bos/eksik metin cokme yapmiyor', signTemizle(null) === '' && signTemizle(undefined) === '');

/* Dunya tabelasinin metni VERIDE ve degismez. */
const dunyaTabela = STATIONS.find((s) => s.id === 'station_signpost');
ok('46. Dunya tabelasinin metni veride', typeof dunyaTabela.sign === 'string' && dunyaTabela.sign.length > 0,
  dunyaTabela.sign?.split('\n')[0]);
ok('47. Dunya tabelasi DUZENLENEMEZ (canEdit false)',
  fs.readFileSync(`${ROOT}/server/game/actions.js`, 'utf8').includes('canEdit: false'));

/* ==========================================================================
 * BLOK P1 - INSA PANELI KAPANMIYORDU
 *
 * Kok sebep bir ISTEK/CEVAP DONGUSU idi: paneli acmak sunucudan menuyu
 * istiyor (refresh -> BUILD_OPEN), gelen cevap ise paneli yeniden ACIYORDU
 * (showBuildMenu -> open) - bu da yeni bir istek dogurunca dongu hic
 * durmuyordu. Kapatma dugmesi calisiyordu ama panel bir sonraki cevapta
 * hemen geri aciliyordu; ustelik istemci saniyelik mesaj butcesini asip
 * "Cok fazla istek" hatasi aliyordu.
 *
 * Testler METIN degil YAPI olcuyor: ilgili metodun govdesini kesip icinde
 * ne CAGRILDIGINA bakiyor. Boyle bir dongu bir daha kurulursa yakalanir.
 * ========================================================================== */
console.log('\n--- insa paneli: istek/cevap dongusu ---');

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

const govdeShow = metotGovdesi(panelSrc, 'showBuildMenu');
const govdeRefresh = metotGovdesi(panelSrc, 'refresh');
ok('48. showBuildMenu ve refresh kaynakta bulundu', !!govdeShow && !!govdeRefresh);

/* Dongunun kirildigi yer: CEVAP yeniden ISTEK dogurmamali. */
ok('49. Sunucunun cevabi paneli yeniden ACMIYOR',
  !!govdeShow && !/\bthis\.open\(/.test(govdeShow) && !/BUILD_OPEN/.test(govdeShow));

/* Istegi yalnizca kullanicinin ACMA eylemi baslatir - tek cikis noktasi. */
ok('50. BUILD_OPEN istegi SADECE acma yolundan gidiyor',
  (panelSrc.match(/C2S\.BUILD_OPEN/g) || []).length === 1 && /BUILD_OPEN/.test(govdeRefresh || ''));

/* Cevap yoldayken panel kapatildiysa geri acilmamali - cizim gorunurluge bagli. */
ok('51. Kapali panel cevapla geri acilmiyor',
  !!govdeShow && /elBuild\.classList\.contains\('hidden'\)/.test(govdeShow));

/* Sunucu tarafinda da tek tetikleyici olmali: menuyu kendiliginden itmiyor. */
const buildSunucuSrc = fs.readFileSync(`${ROOT}/server/game/build.js`, 'utf8');
ok('52. Sunucu insa menusunu kendiliginden ITMIYOR',
  (buildSunucuSrc.match(/S2C\.BUILD_MENU/g) || []).length === 1,
  'sadece istege cevap olarak');

/* ==========================================================================
 * ARAZIYE KURULAN TEZGAH GERCEKTEN KULLANILABILIYOR MU?
 *
 * Sikayet: "cayir arazilerinde acikta baskasinin veya kendi craft
 * nodelerimi kullanamiyorum."
 *
 * Hata istemcideydi ve sinsiydi: E'ye basinca sunucu uretim penceresini
 * DOGRU aciyordu, ama bir sonraki karede "yanimda hangi istasyon var"
 * taramasi SADECE sehirdeki istasyonlari (ENTITY.STATION) sayiyor,
 * araziye kurulan yapiyi (ENTITY.BUILD) gormuyordu. Pencere aninda
 * "elde yapilabilenler"e dusuyor, tarifler kayboluyordu.
 *
 * Bu yuzden ceviri artik shared/stations.js icinde ve BURADA gercekten
 * KOSUYOR - kaynak metni okuyup "sanirim dogru" demiyoruz.
 * ========================================================================== */
console.log('\n--- araziye kurulan tezgah ---');

const veri = {
  stations: Object.fromEntries(STATIONS.map((s) => [s.id, s])),
  buildables: Object.fromEntries(OBJ.map((o) => [o.id, o])),
};

const sehirTezgah = entityStationKey({ t: ENTITY.STATION, k: 'station_workbench' }, veri);
ok('53. Sehirdeki tezgah "workbench" veriyor', sehirTezgah === 'workbench', String(sehirTezgah));

const araziTezgah = entityStationKey({ t: ENTITY.BUILD, k: 'build_workbench' }, veri);
ok('54. ARAZIYE kurulan tezgah da "workbench" veriyor', araziTezgah === 'workbench',
  String(araziTezgah));

/* Her istasyon yapisi bir anahtara cozulmeli - biri null kalirsa o yapi
 * kurulur, acilir, ama tarifleri hic gorunmez. */
const cozulmeyen = OBJ.filter((o) => o.kind === 'station')
  .filter((o) => !entityStationKey({ t: ENTITY.BUILD, k: o.id }, veri));
ok('55. Her istasyon yapisi bir tarif anahtarina cozuluyor', cozulmeyen.length === 0,
  cozulmeyen.map((o) => o.id).join(', ') || `${OBJ.filter((o) => o.kind === 'station').length} yapi`);

/* Istasyon OLMAYAN yapi null vermeli - cite yaklasinca uretim penceresi
 * acilmasin. */
ok('56. Cit ve sandik istasyon sayilmiyor',
  !entityStationKey({ t: ENTITY.BUILD, k: 'fence_wood' }, veri)
  && !entityStationKey({ t: ENTITY.BUILD, k: 'chest_wood' }, veri));

/* Istemci taramasi tek yerden gecmeli: ENTITY.STATION filtresi geri
 * gelirse arazi tezgahlari yine kaybolur. */
ok('57. Istemci taramasi ortak cozumleyiciyi kullaniyor',
  mainSrc.includes('entityStationKey(e, Data)')
  && mainSrc.includes("import { entityStationKey } from '/shared/stations.js'"));

/* MENZIL: istemci 36 px'de "E ile ac" diyor, sunucu da 36 px'e kadar
 * kabul etmeli. Onceden arazi yapisinda 0 dusuyordu (28 px) - iki taraf
 * ayni mesafeyi konusmuyordu. */
const actionsSrc = fs.readFileSync(`${ROOT}/server/game/actions.js`, 'utf8');
ok('58. Sunucu arazi istasyonunda da istemciyle ayni menzili kullaniyor',
  actionsSrc.includes('station.def.interactRange ?? 8'));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
