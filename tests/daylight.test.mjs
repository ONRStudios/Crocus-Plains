/**
 * BLOK H - gun dongusu, isik ve dinamik hava testi.
 *
 *   1) VERI    : fazlar kesintisiz mi, gece gercekten karanlik mi, saatler
 *                tasarimdaki saatlere oturuyor mu, hava sanslari makul mu.
 *   2) ISIK    : elde tutulan mesale zinciri (esya -> tarif -> dukkan ->
 *                paperdoll -> yaricap) baştan sona kurulu mu.
 *   3) DAVRANIS: hava ve yildirim, sahte bir sahnede GERCEK sunucu koduyla
 *                kosturulur - taklit bir hava sistemi yazilmaz.
 *
 * Sunucu gerektirmez.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENTITY } from '../shared/constants.js';
import { dayPhase, ambientLight } from '../shared/formulas.js';
import { resolveLayers } from '../shared/paperdoll.js';
import { effectiveRadius, weatherRadiusMult, lightsFromMap } from '../shared/light.js';
import { TiledMap } from '../shared/tiledMap.js';
import { nesneleriCoz } from '../shared/nesne.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { Player, ResourceNode } from '../server/game/entities.js';
import { karanlikSahne as ortakKaranlikSahne, sahtePlayer, eksikAlanlar } from './_sahne-stub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));

const gun = oku('data/daycycle.json');
const hava = oku('data/weather.json');
const content = new Content(ROOT);
const FAZ = Object.fromEntries(gun.phases.map((p) => [p.id, p]));
const TUR = Object.fromEntries(hava.types.map((t) => [t.id, t]));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/** Gun ilerlemesini (0..1) oyun saatine cevirir - HUD ile ayni hesap. */
const saate = (t) => (((t + gun.clockOffset) % 1) * 24);
const ss = (t) => {
  const h = saate(t);
  return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
};

console.log('=== BLOK H: GUN DONGUSU, ISIK VE HAVA ===\n');

/* ==========================================================================
 * 1) GUN DONGUSU
 * ========================================================================== */
console.log('--- gun dongusu ---');

ok('1. Fazlar KODDA DEGIL veride', gun.phases.length >= 4 && content.dayPhases.length === gun.phases.length,
  gun.phases.map((p) => p.id).join(' > '));

let sinir = 0, bosluk = null;
for (const p of gun.phases) {
  if (Math.abs(p.from - sinir) > 0.0001) bosluk = `${p.id}: ${sinir} -> ${p.from}`;
  sinir = p.to;
}
ok('2. Fazlar 0-1 arasini KESINTISIZ kapliyor', !bosluk && Math.abs(sinir - 1) < 0.0001,
  bosluk || `bitis ${sinir}`);

/* Tasarim saatleri (master prompt): 06-08 safak, 08-18 gunduz,
 * 18-20 aksam, 20-06 gece. Saat artik HUD'da yaziyor - kaymasi gorunur. */
const saatler = [['dawn', 6], ['day', 8], ['dusk', 18], ['night', 20]];
const sapan = saatler.filter(([id, h]) => Math.abs(saate(FAZ[id].from) - h) > 0.05);
ok('3. Faz baslangiclari tasarimdaki saatlere oturuyor', sapan.length === 0,
  saatler.map(([id]) => `${id}=${ss(FAZ[id].from)}`).join(' '));

ok('4. Gece parlakligi 0.03', FAZ.night.light === 0.03, `${FAZ.night.light}`);
ok('5. Gece gunduzden belirgin karanlik', FAZ.night.light <= FAZ.day.light * 0.2,
  `gece ${FAZ.night.light} / gunduz ${FAZ.day.light}`);

/* Fazlarin ORTASINDA blend yok - kenarina dogru bir sonrakine gecer.
 * Ortadaki deger fazin kendi degeri olmali, yoksa "gunduz de karanlik" olur. */
const ortasi = (p) => ambientLight((p.from + p.to) / 2 - (p.to - p.from) * 0.2, gun.phases);
ok('6. Gunduzun ortasi tam aydinlik', Math.abs(ortasi(FAZ.day) - 1) < 0.001, `${ortasi(FAZ.day)}`);
ok('7. Gecenin ortasi gece degerinde', Math.abs(ortasi(FAZ.night) - FAZ.night.light) < 0.001,
  `${ortasi(FAZ.night)}`);
ok('8. Faz gecisi yumusak (aksamin sonu geceye yaklasir)',
  ambientLight(FAZ.dusk.to - 0.001, gun.phases) < FAZ.dusk.light,
  `${ambientLight(FAZ.dusk.to - 0.001, gun.phases).toFixed(3)}`);

ok('9. Saat 0 noktasi 06:00', ss(0) === '06:00', ss(0));

/* ==========================================================================
 * 2) STAT CEZASI SADECE GECE
 * ========================================================================== */
console.log('\n--- stat cezasi sadece gece ---');

const np = content.nightPenalty;
ok('10. Ceza fazlari veride tanimli', Array.isArray(np.phases) && np.phases.length > 0,
  np.phases.join(', '));
ok('11. SADECE gece: safak, gunduz ve aksam stat degistirmez',
  np.phases.length === 1 && np.phases[0] === 'night', np.phases.join(', '));

/* Sahte sahne ve oyuncu ORTAK: tests/_sahne-stub.mjs.
 * Eskiden bu dosyada iki, mobs.test.mjs'te bir kopya vardi; Scene'e
 * karanlikla ilgili yeni bir alan eklenince biri sessizce eksik kaliyordu. */
const karanlikSahne = (isik, faz, isiklar = [], hava = 'clear', statik = [], atesler = []) =>
  ortakKaranlikSahne(content, { isik, faz, entityler: isiklar, hava, statik, atesler });

for (const faz of ['dawn', 'day', 'dusk']) {
  const p = sahtePlayer();
  // Isik esigin ALTINDA olsa bile: faz gece degilse ceza yok
  karanlikSahne(0.05, faz)._refreshDarkness(p, 1000);
  ok(`12.${faz} fazinda isik dusuk olsa bile ceza yok`, p.inDark === false);
}
{
  const p = sahtePlayer();
  karanlikSahne(0.05, 'night')._refreshDarkness(p, 1000);
  ok('13. Gece fazinda ceza var', p.inDark === true);
}

/* ==========================================================================
 * 2b) CAN YENILENMESI - dovus disinda, yavas, karnin tokken
 * ========================================================================== */
console.log('\n--- can yenilenmesi ---');

const rg = content.regen;
ok('14. Yenilenme ayarlari veride', !!rg && rg.perSec > 0,
  rg ? `${rg.perSec}/sn, dovus disi ${rg.outOfCombatMs / 1000} sn, aclik esigi ${rg.minHunger}` : 'yok');

/* Takat 25 saniyede doluyor. Can ondan belirgin yavas olmali - yoksa
 * "iyilesmek bir sure alir" hissi kalmaz. */
const canSuresi = 100 / rg.perSec;
const takatSuresi = 100 / 4;
ok('15. Can takattan belirgin yavas yenileniyor', canSuresi >= takatSuresi * 3,
  `can ~${Math.round(canSuresi)} sn / takat ~${takatSuresi} sn`);

ok('16. Dovus disi beklemesi anlamli bir sure', rg.outOfCombatMs >= 4000,
  `${rg.outOfCombatMs / 1000} sn`);

/* "Ac adam iyilesmez": esik, ilk aclik kademesiyle ayni olmali - iki ayri
 * sayi olsaydi biri degisince digeri sessizce yalan soylerdi. */
const ilkAclik = Math.max(...content.hungerTiers.map((t) => t.below));
ok('17. Aclik esigi ilk aclik kademesiyle ayni', rg.minHunger === ilkAclik,
  `regen ${rg.minHunger} / hungerTiers ${ilkAclik}`);

ok('18. Bayilinca iyilesme bir sure kapali', (rg.afterFaintMs ?? 0) > rg.outOfCombatMs,
  `${(rg.afterFaintMs ?? 0) / 1000} sn`);

/* Gercek kod: sahte bir sahnede _tickRegen kosturulur. */
const regenSahne = () => ({
  content,
  _tickRegen: Scene.prototype._tickRegen,
  markCombat: Scene.prototype.markCombat,
});
const yarali = (ek = {}) => ({
  type: ENTITY.PLAYER, hp: 50, maxHp: 100, hunger: 100, regenBlockedUntil: 0, ...ek,
});

{
  const s = regenSahne();
  const p = yarali();
  s._tickRegen(p, 1000);
  ok('19. Sakin ve tok oyuncu iyilesiyor', p.hp > 50, `50 -> ${p.hp.toFixed(1)}`);
}
{
  const s = regenSahne();
  const p = yarali();
  s.markCombat(p);                            // az once vuruldu/vurdu
  s._tickRegen(p, 1000);
  ok('20. Dovusteyken iyilesme YOK', p.hp === 50, `${p.hp}`);
}
{
  const s = regenSahne();
  const p = yarali({ hunger: rg.minHunger - 1 });
  s._tickRegen(p, 1000);
  ok('21. AC oyuncu iyilesmiyor', p.hp === 50, `aclik ${p.hunger}`);
}
{
  const s = regenSahne();
  const p = yarali({ hp: 100 });
  s._tickRegen(p, 1000);
  ok('22. Tam candayken tavani asmiyor', p.hp === 100);
}
{
  // Vuran da dovuse girmis sayilir - saldiran iyilesmemeli
  const s = regenSahne();
  const p = yarali();
  s.markCombat(p, Date.now());
  ok('23. Vurmak da iyilesmeyi durduruyor (sadece vurulmak degil)',
    p.regenBlockedUntil > Date.now(), `${Math.round((p.regenBlockedUntil - Date.now()) / 1000)} sn kapali`);
}

/* ==========================================================================
 * 3) ELDE TUTULAN MESALE
 * ========================================================================== */
console.log('\n--- elde tutulan mesale ---');

const mesale = content.item('torch');
ok('24. Mesale esyasi var ve isik veriyor', !!mesale && mesale.light?.radius > 0,
  `${mesale?.light?.radius} px`);
ok('25. Bos ele takiliyor (balta ile birlikte tasinabilir)', mesale.equip === 'offhand',
  mesale.equip);
ok('26. Cizimi var (paperdoll katmani)',
  !!mesale.paperdoll && fs.existsSync(`${ROOT}/assets/sprites/characters/${mesale.paperdoll}.png`),
  mesale.paperdoll);

const tarif = content.recipeList.find((r) => (r.outputs || []).some((o) => o.item === 'torch'));
ok('27. Uretilebiliyor', !!tarif,
  tarif ? `${tarif.inputs.map((i) => `${i.qty}x${i.item}`).join(' + ')} -> ${tarif.outputs[0].qty}` : 'tarif yok');

const satan = content.npcList.filter((n) => (n.shop?.sells || []).some((s) => s.item === 'torch'));
ok('28. Idare de satiyor (gece disarida kalan mahsur kalmasin)', satan.length > 0,
  satan.map((n) => n.name).join(', '));

/* Bos el katmani cizilmezse mesale gorunmez - "kimin fener tuttugu" bilinmez */
const katmanlar = resolveLayers({ base: 'base_light' }, { offhand: mesale, mainhand: content.item('axe_copper') });
ok('29. Bos eldeki mesale karakterin uzerinde cizilir', katmanlar.includes(mesale.paperdoll),
  katmanlar.join(' > '));

/**
 * Player.lightRadius sadece envantere bakar - gercek kodu boyle cagirabiliriz.
 * lightSource'u da tasimak sart: lightRadius artik ona devrediyor, cunku
 * havanin isigi kisip kismayacagi kaynagin TANIMINA bagli (weatherProof).
 */
const isikYaricapi = (kusanilan) => Player.prototype.lightRadius.call({
  inventory: { equippedDefs: () => kusanilan },
  lightSource: Player.prototype.lightSource,
});
ok('30. Kusanilan mesale isik yaricapi veriyor',
  isikYaricapi({ offhand: mesale }) === mesale.light.radius, `${isikYaricapi({ offhand: mesale })} px`);
ok('31. Mesalesiz oyuncu isik tasimiyor', isikYaricapi({ mainhand: content.item('axe_copper') }) === 0);

/* ISIKLAR PAYLASILIR: baskasinin mesalesi de karanlik cezasini kaldirir */
{
  const p = sahtePlayer(500, 500);
  const komsu = { type: ENTITY.PLAYER, x: 530, y: 500, lightSource: () => mesale.light };
  karanlikSahne(0.05, 'night', [komsu])._refreshDarkness(p, 1000);
  ok('32. BASKASININ mesalesi de karanliktan cikarir', p.inDark === false);

  const p2 = sahtePlayer(500, 500);
  const uzak = { type: ENTITY.PLAYER, x: 900, y: 500, lightSource: () => mesale.light };
  karanlikSahne(0.05, 'night', [uzak])._refreshDarkness(p2, 1000);
  ok('33. Menzil disindaki mesale kurtarmaz', p2.inDark === true);
}

/* --- GOLGE (BLOK W): isik duvardan gecmez ------------------------------
 * Menzilde olmak yetmez, isik SANA ULASMALI. Sunucu isiktan oyuncuya tek
 * isin atiyor; arada opak bir kare varsa o isik seni aydinlatmiyor.
 * Istemci ayni izgarayla ayni golgeyi ciziyor - gordugun ile cezan
 * ayrismasin diye. Burada GERCEK _refreshDarkness kosuyor. */
console.log('\n--- golge: isik duvardan gecmez ---');
{
  const golgeli = (duvarlar, entityler = [], statik = []) =>
    ortakKaranlikSahne(content, { isik: 0.05, faz: 'night', entityler, statik, duvarlar });

  // Oyuncu (500,500) = kare (31,31). Mesaleli komsu (560,500) = kare (35,31).
  // Aradaki (33,31) karesi duvar olunca isik gecmez.
  const komsu = { type: ENTITY.PLAYER, x: 560, y: 500, lightSource: () => mesale.light };

  const acik = sahtePlayer(500, 500);
  golgeli([], [komsu])._refreshDarkness(acik, 1000);
  ok('33b. Duvar yokken komsunun mesalesi ulasir', acik.inDark === false);

  const arkada = sahtePlayer(500, 500);
  golgeli([[33, 31]], [komsu])._refreshDarkness(arkada, 1000);
  ok('33c. DUVARIN ARKASINDA mesale kurtarmaz (menzilde olsa da)', arkada.inDark === true);

  /* Duvar isinin YOLUNDA degilse kesmez - yanindaki kare fark etmez. */
  const yanda = sahtePlayer(500, 500);
  golgeli([[33, 29]], [komsu])._refreshDarkness(yanda, 1000);
  ok('33d. Yoldan sapan duvar isigi kesmez', yanda.inDark === false);

  /* KENDI mesalen icin isin atilmaz: kendine hep ulasirsin - duvarin
   * icinde bile olsan (olamazsin ama kural boyle). */
  const kendi = sahtePlayer(500, 500);
  kendi.type = ENTITY.PLAYER; kendi.lightSource = () => mesale.light;
  golgeli([[31, 31]], [kendi])._refreshDarkness(kendi, 1000);
  ok('33e. Kendi mesalen hicbir zaman kesilmez', kendi.inDark === false);

  /* Statik harita isigi da ayni kurala uyar. Isik (600,500) = kare (37,31),
   * yaricap 104 -> menzilde; (34,31) duvarsa ulasmaz. */
  const sokak = [{ x: 600, y: 500, radius: 104, weatherProof: false }];
  const s1 = sahtePlayer(500, 500);
  golgeli([], [], sokak)._refreshDarkness(s1, 1000);
  const s2 = sahtePlayer(500, 500);
  golgeli([[34, 31]], [], sokak)._refreshDarkness(s2, 1000);
  ok('33f. Sokak mesalesi de duvardan gecmiyor', s1.inDark === false && s2.inDark === true,
    `acik: ${s1.inDark ? 'karanlik' : 'aydinlik'}, duvarli: ${s2.inDark ? 'karanlik' : 'aydinlik'}`);

  /* ENGELLER TEMBEL TOPLANIR (kullanici karari 2026-12-09: sunucu yuku). Cevredeki
   * engelleri toplamak kontrolun en pahali kismi (olcum: 34 us vs 1 us). Menzilde
   * hic isik yoksa toplanmaz; birden cok aday isik varsa BIR kez toplanir. Kural
   * ayni: sonuc (inDark) degismiyor, yalniz gereksiz is yapilmiyor. */
  const sayacli = (sahne) => {
    const asil = sahne.collider.occluders;
    sahne.toplama = 0;
    sahne.collider = { occluders: (...a) => { sahne.toplama++; return asil(...a); } };
    return sahne;
  };
  const uzakIsik = [{ x: 900, y: 500, radius: 104, weatherProof: false }];
  const ss = sayacli(golgeli([[33, 31]], [], uzakIsik));
  const yalniz = sahtePlayer(500, 500);
  ss._refreshDarkness(yalniz, 1000);
  ok('33g. Menzilde isik yokken engel TOPLANMIYOR (karanlik sonucu ayni)',
    ss.toplama === 0 && yalniz.inDark === true, `toplama ${ss.toplama}, ${yalniz.inDark ? 'karanlik' : 'aydinlik'}`);

  const ss2 = sayacli(golgeli([[33, 31], [34, 31]], [komsu], sokak));
  const ikiAday = sahtePlayer(500, 500);
  ss2._refreshDarkness(ikiAday, 1000);
  ok('33h. Iki aday isik (ikisi de duvar arkasinda): engeller BIR kez toplanir, sonuc karanlik',
    ss2.toplama === 1 && ikiAday.inDark === true, `toplama ${ss2.toplama}, ${ikiAday.inDark ? 'karanlik' : 'aydinlik'}`);
}

/* --- Sehir aydinlatmasi -------------------------------------------------
 * BLOK H: "Sehir ici: bol isik -> karanlik nokta az."
 * Gece 0.05'e inince bu bir suslemeden cikip ZORUNLULUK oldu: isiksiz bir
 * kasaba, yeni oyuncuyu dogdugu yerde karanlikta birakir.
 *
 * ISIKLAR ARTIK ENTITY DEGIL. Eskiden station_torch direkleriydi: 92 tanesi
 * sehri doldurdu, KATI olduklari icin gecitleri daraltti ve testlerin yol
 * bulmasini bozdu. Simdi haritanin 'lights' katmaninda birer nokta - yer
 * kaplamiyorlar. Asagidaki 37. madde tam da bu geri donusu bekliyor.
 * ------------------------------------------------------------------------ */
{
  /* Yeni Meadowbrook: isik 'lights' katmanindaki noktalar + 'nesneler'deki fenerler
   * (fener karosunun isik ozelligi; isik noktasi diregin dibi). Oyun ikisini de
   * lightsFromMap ile okur; test de oyle. Carpisma ve spawn turu karo setlerinden. */
  const MB = 'assets/maps/meadowbrook.tmj';
  const json = oku(MB);
  const harita = new TiledMap(json, MB, { tilesetDefs: readTilesetDefs(json, `${ROOT}/${MB}`) });
  const isiklar = lightsFromMap(harita, oku('data/lights.json'));
  const R = content.lightTypes.torch.radius;

  ok('34. Sehirde statik isik var', isiklar.length > 20, `${isiklar.length} isik`);

  const dogus = harita.findZone('player_start');
  const dogusIsikta = isiklar.some((d) => Math.hypot(d.x - dogus.x, d.y - dogus.y) <= R);
  ok('35. Oyuncunun dogdugu yer ISIKTA (gece karanlikta uyanmaz)', dogusIsikta,
    `en yakin isik ${Math.round(Math.min(...isiklar.map((d) => Math.hypot(d.x - dogus.x, d.y - dogus.y))))} px`);

  /* Isik duvarin icine konmaz: icerden sizan aydinlik yanlis gorunur. ISIK GECIRMEYEN
   * (opak) kare sayilir: fenerin isik noktasi kendi diregin dibinde, diregin karesi
   * 'alcak' - yurunmez ama isigi kesmez (shared/tiles.js lightPassesTile). */
  const duvarda = isiklar.filter((d) => harita.isOpaqueTile(Math.floor(d.x / 16), Math.floor(d.y / 16)));
  ok('36. Isiklar isik gecirmeyen kare icine konmamis', duvarda.length === 0, `${duvarda.length} duvar ici`);

  /* ASIL KURAL: isik YER KAPLAMAZ. Haritada isik adina bir entity kaldiysa
   * carpisma kutusu geri gelmis demektir - once tam da bu gecitleri
   * daraltip testlerin yuruyusunu bozmustu. */
  const entityKalmis = harita.spawns.filter((o) => String(o.kind || '').includes('torch'));
  ok('37. Isiklar ENTITY degil (carpisma kutusu tasimiyorlar)',
    entityKalmis.length === 0 && !content.stations.station_torch,
    `${entityKalmis.length} spawn kalinti`);

  /* Tur tanimi olmayan bir isik cizilmez - sessizce kaybolur. Ham turler: lightsFromMap
   * bilinmeyen turu varsayilana cevirir, o yuzden kaynaktan okunur. */
  const turler = [...(harita.objectLayers.lights || []).map((o) => o.kind),
    ...nesneleriCoz(harita).filter((n) => n.isik).map((n) => n.isik)];
  const tanimsiz = turler.filter((k) => k && !content.lightTypes[k]);
  ok('38. Her isigin tur tanimi var', tanimsiz.length === 0,
    [...new Set(tanimsiz)].join(', ') || `${Object.keys(content.lightTypes).length} tur`);

  /* Arazi bolgesi de aydinlanmali - orada da gece var. */
  const ev = oku('assets/maps/homestead.tmj');
  const evIsik = ev.layers.find((l) => l.name === 'lights')?.objects || [];
  ok('39. Arazi bolgesinde de statik isik var', evIsik.length > 10, `${evIsik.length} isik`);
}

/* ==========================================================================
 * 5) HAVA - VERI
 * ========================================================================== */
console.log('\n--- hava (veri) ---');

ok('40. "acik" bir hava turudur', !!TUR.clear);
ok('41. Yagmur, sis ve firtina tanimli', !!TUR.rain && !!TUR.fog && !!TUR.storm);

const sansDefault = hava.default;
ok('42. Firtina digerlerinden BELIRGIN dusuk sansli',
  sansDefault.storm.chance < sansDefault.rain.chance && sansDefault.storm.chance < sansDefault.fog.chance,
  Object.entries(sansDefault).map(([k, v]) => `${k}=%${(v.chance * 100).toFixed(0)}`).join(' '));
ok('43. Hicbir hava kesin degil - dunya cogu zaman acik',
  Object.values(sansDefault).reduce((a, v) => a + v.chance, 0) < 0.6,
  `toplam %${(Object.values(sansDefault).reduce((a, v) => a + v.chance, 0) * 100).toFixed(0)}`);

const sureHatasi = Object.entries(sansDefault).filter(([, v]) => !(v.durationMin?.[0] > 0 && v.durationMin[1] >= v.durationMin[0]));
ok('44. Surelerin hepsi [en az, en cok]', sureHatasi.length === 0, sureHatasi.map(([k]) => k).join(', '));

/* Master prompt: sis GORUSU kisar, stat dusurmez. Yagmur ve firtina ikisini de. */
ok('45. Sisin bedeli gormemek - stat etkisi yok', !TUR.fog.effect && TUR.fog.fog > 0.4,
  `pus ${TUR.fog.fog}`);
ok('46. Yagmur ve firtinanin stat etkisi var',
  !!content.effect(TUR.rain.effect) && !!content.effect(TUR.storm.effect),
  `${TUR.rain.effect}, ${TUR.storm.effect}`);
ok('47. Firtina yagmurdan daha agir',
  TUR.storm.lightMult < TUR.rain.lightMult
  && content.effect(TUR.storm.effect).stats.moveSpeed < content.effect(TUR.rain.effect).stats.moveSpeed,
  `isik ${TUR.storm.lightMult} < ${TUR.rain.lightMult}`);

const ly = TUR.storm.lightning;
ok('48. Yildirim sadece firtinada', !!ly && !TUR.rain.lightning && !TUR.fog.lightning);
ok('49. Yildirimin alani en cok 3x3 tile', ly.radius <= 16 * 1.5, `${ly.radius} px`);
ok('50. Yildirim AGIR hasar veriyor', ly.damage >= 30, `${ly.damage}`);
ok('51. Yanan agac normalden gec geri geliyor', (ly.treeRespawnMult ?? 1) > 1, `x${ly.treeRespawnMult}`);

/* Haritaya gore ayar: yazilmayan turler varsayilandan gelmeli */
const bataklik = content.weatherChancesFor('mirefen');
ok('52. Sahne ayari varsayilanla BIRLESIYOR (yazilmayan tur kaybolmuyor)',
  bataklik.fog.chance > sansDefault.fog.chance
  && bataklik.rain.chance === sansDefault.rain.chance,
  `bataklikta sis %${(bataklik.fog.chance * 100).toFixed(0)}, yagmur varsayilan`);

/* ==========================================================================
 * 5) HAVA - DAVRANIS (gercek sunucu kodu)
 * ========================================================================== */
console.log('\n--- hava (gercek kod) ---');

function sahteSahne(id = 'meadowbrook', indoor = false) {
  return {
    id, content, indoor,
    def: { indoorLight: indoor ? 0.82 : undefined },
    phases: content.dayPhases,
    timeOfDay: 0.3,                       // gunduz - isik hesabi net olsun
    entities: new Map(),
    players: new Map(),
    weather: 'clear', weatherUntil: 0, weatherEffectId: null,
    /* Hava GECISI de gercek kodla kossun: weatherAt=0 "gecis bitti" demek,
     * yani karisim dogrudan mevcut havanin tanimidir. */
    weatherPrev: 'clear',
    weatherAt: 0,
    weatherMix: Scene.prototype.weatherMix,
    nextWeatherRoll: 0, nextBoltAt: 0,
    fires: [],                            // BLOK S3 - yildirimin biraktigi atesler
    yayinlar: [],
    broadcast(t, p) { this.yayinlar.push({ t, p }); },
    broadcastNear(x, y, t, p) { this.yayinlar.push({ t, p }); },
    entitiesNear(x, y, r) { return [...this.entities.values()]; },
    _playerDown() { this.bayilan = true; },
    markCombat: Scene.prototype.markCombat,
    _tickWeather: Scene.prototype._tickWeather,
    _rollWeather: Scene.prototype._rollWeather,
    _setWeather: Scene.prototype._setWeather,
    _tickLightning: Scene.prototype._tickLightning,
    _tickFires: Scene.prototype._tickFires,
    _refreshDarkness: Scene.prototype._refreshDarkness,
    lightRadiusOf: Scene.prototype.lightRadiusOf,
    lights: [],
    /* GOLGE (BLOK W): _refreshDarkness engelleri buradan aliyor. Hava
     * stub'inda duvar yok - her isik ulasir. (Karanlik stub'i ayri dosyada,
     * tests/_sahne-stub.mjs; orada duvar koyulabiliyor.) */
    collider: { occluders: () => ({ tile: () => false, rects: [] }) },
    currentLight: Scene.prototype.currentLight,
    phaseId: Scene.prototype.phaseId,
    isNight: Scene.prototype.isNight,
  };
}

{
  const s = sahteSahne();
  const acikIsik = s.currentLight();
  const t0 = Date.now();
  s._setWeather('storm', t0 + 60000);

  /* HAVA PAT DIYE DEGISMEZ (kullanicinin istegi): degisimin hemen ardindan
   * isik hala eski degerindedir, gecis boyunca kayar. Bu yuzden asagida
   * "hemen kisildi mi" degil "gecis bitince kisildi mi" soruluyor. */
  ok('53a. Hava degisimi ANINDA sicramiyor',
    Math.abs(s.currentLight() - acikIsik) < 0.01,
    `${acikIsik.toFixed(3)} -> ${s.currentLight().toFixed(3)}`);

  const gecis = content.weatherTransitionMs;
  const orta = s.weatherMix(t0 + gecis / 2).lightMult;
  const son = s.weatherMix(t0 + gecis).lightMult;
  ok('53b. Gecisin ortasi iki hava ARASINDA', orta < 1 && orta > son,
    `acik 1.00 -> orta ${orta.toFixed(2)} -> firtina ${son.toFixed(2)}`);

  /* Menzil de AYNI egriyi izlemeli - kullanici "isik boylari da bu arada
   * yavasca ayni hizda degissin" dedi. Ikisi ayri hizda kayarsa gecis
   * tek bir hareket gibi gorunmez. */
  const isikOrta = s.weatherMix(t0 + gecis / 2).radiusMult;
  const isikSon = s.weatherMix(t0 + gecis).radiusMult;
  const oran = (x, a, b) => (x - a) / (b - a);
  ok('53c. Isik menzili parlaklikla AYNI egride',
    Math.abs(oran(orta, 1, son) - oran(isikOrta, 1, isikSon)) < 0.02,
    `parlaklik %${Math.round(oran(orta, 1, son) * 100)} / menzil %${Math.round(oran(isikOrta, 1, isikSon) * 100)}`);

  ok('53. Firtina isigi kisiyor (gecis bitince)', s.weatherMix(t0 + gecis).lightMult < 1,
    `${acikIsik.toFixed(2)} -> ${(acikIsik * son).toFixed(2)}`);
  ok('54. Hava degisimi oyunculara YAYINLANIYOR',
    s.yayinlar.some((y) => y.t === 'weather' && y.p.id === 'storm'));
  ok('55. Havanin stat etkisi sahneye yaziliyor', s.weatherEffectId === TUR.storm.effect,
    s.weatherEffectId);
}

{
  // Suresi dolan hava kendiliginden acilir
  const s = sahteSahne();
  const now = Date.now();
  s._setWeather('rain', now - 1);
  s.nextWeatherRoll = now + 999999;      // yeni zar atilmasin
  s._tickWeather(now);
  ok('56. Suresi dolan hava aciyor', s.weather === 'clear' && s.weatherEffectId === null);
}

{
  // Ic mekan hava almaz
  const s = sahteSahne('indoor_smithy', true);
  s.nextWeatherRoll = 1;
  s._tickWeather(Date.now());
  ok('57. Catinin altinda yagmur yagmaz', s.weather === 'clear' && s.yayinlar.length === 0);
}

{
  // Zar: sansi 0 olan hic cikmaz, 1 olan hep cikar
  const sifir = sahteSahne();
  sifir.content = { ...content, weatherChancesFor: () => ({ rain: { chance: 0, durationMin: [1, 2] } }), weatherType: (i) => content.weatherType(i) };
  sifir._rollWeather(Date.now());
  ok('58. Sansi 0 olan hava hic cikmaz', sifir.weather === 'clear');

  const kesin = sahteSahne();
  kesin.content = { ...content, weatherChancesFor: () => ({ rain: { chance: 1, durationMin: [3, 5] } }), weatherType: (i) => content.weatherType(i) };
  const t0 = Date.now();
  kesin._rollWeather(t0);
  ok('59. Sansi 1 olan hava kesin cikar ve suresi veriden geliyor',
    kesin.weather === 'rain' && kesin.weatherUntil >= t0 + 3 * 60000 && kesin.weatherUntil <= t0 + 5 * 60000,
    `${Math.round((kesin.weatherUntil - t0) / 60000)} dk`);
}

/* --- Yildirim ---------------------------------------------------------- */
{
  const s = sahteSahne();
  const now = Date.now();
  s._setWeather('storm', now + 600000);

  const mese = content.node('tree_oak');
  const agac = new ResourceNode(mese, 400, 400);
  s.entities.set(agac.id, agac);

  const yakin = { type: ENTITY.PLAYER, x: 410, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  const uzak = { type: ENTITY.PLAYER, x: 900, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  s.players.set(1, yakin); s.players.set(2, uzak);

  s.nextBoltAt = now - 1;                 // zamani geldi
  s._tickLightning(now);

  ok('60. Yildirim agaci YOK ETTI', agac.state === 'empty', agac.state);
  ok('61. Yanan agac normalden cok daha gec geri gelecek',
    agac.respawnAt - now >= (mese.respawnMs ?? 0) * (ly.treeRespawnMult ?? 1) - 5,
    `${Math.round((agac.respawnAt - now) / 1000)} sn (normal ${Math.round((mese.respawnMs ?? 0) / 1000)} sn)`);
  ok('62. Dibindeki oyuncu AGIR hasar aldi', yakin.hp === 100 - ly.damage, `${yakin.hp}/100`);
  ok('63. Uzaktaki oyuncu etkilenmedi', uzak.hp === 100, `${uzak.hp}/100`);
  ok('64. Carpma oyunculara bildirildi', s.yayinlar.some((y) => y.t === 'bolt'));
}

{
  // Firtina yokken yildirim de yok
  const s = sahteSahne();
  const agac = new ResourceNode(content.node('tree_oak'), 400, 400);
  s.entities.set(agac.id, agac);
  s.players.set(1, { type: ENTITY.PLAYER, x: 405, y: 400, hp: 100, maxHp: 100, session: { send() {} } });
  s.nextBoltAt = Date.now() - 1;
  s._tickLightning(Date.now());
  ok('65. Acik havada yildirim dusmez', agac.state === 'full' && !s.yayinlar.some((y) => y.t === 'bolt'));
}

/* ==========================================================================
 * BLOK O2 - YANMA SAYACI EKRANA YANSIYOR MU
 *
 * Sayac hep isliyordu ama envanter paketi sadece "degisince" gidiyor ve
 * _tickTorch onu yalnizca mesale BITTIGINDE isaretliyordu. Sonuc: takiliyken
 * sayi donuyor, cikarinca (o eylem paketi tetikledigi icin) birden dusmus
 * geliyordu. Asagidaki testler hem yansimayi hem de yansimanin ag trafigini
 * sismemesini olcer.
 * ========================================================================== */
console.log('\n--- mesale sayaci ekrana yansiyor mu ---');
{
  const mesaleliOyuncu = () => ({
    inventory: { equip: { offhand: { item: 'torch', durability: null, meta: null } } },
    passiveOf: () => 0,
    refreshVitals() {}, session: { send() {} },
    dirtyInventory: false, dirtyInventoryView: false, darkCheckAt: 0,
  });
  const tikla = (p, ms) => Scene.prototype._tickTorch.call({ content }, p, ms);

  const p = mesaleliOyuncu();
  tikla(p, 100);
  ok('66. Sayac tembel baslatiliyor (kusanma anini beklemeden)',
    p.inventory.equip.offhand.durability > 0, `${mesale.light.burnSec} sn tavan`);

  /* Yarim saniye: GORUNEN sayi (tam sayi) degismedi -> paket gitmemeli */
  const yarim = mesaleliOyuncu();
  yarim.inventory.equip.offhand.durability = 100.0;
  tikla(yarim, 400);
  ok('67. Gorunen sayi degismediyse paket YOK',
    yarim.dirtyInventoryView === false && yarim.dirtyInventory === false,
    `${yarim.inventory.equip.offhand.durability.toFixed(2)} sn`);

  /* Bir saniye: tam sayi degisti -> istemci tazelenmeli */
  const birSn = mesaleliOyuncu();
  birSn.inventory.equip.offhand.durability = 100.0;
  tikla(birSn, 1000);
  ok('68. Gorunen sayi degisince istemci tazeleniyor', birSn.dirtyInventoryView === true,
    `${birSn.inventory.equip.offhand.durability.toFixed(2)} sn`);

  /* Tazeleme SADECE GORUNUM olmali: ust sinirlari degistiren bir sey
   * olmadigi icin stat hesabi (dirtyInventory -> refreshVitals) tetiklenmemeli. */
  ok('69. Tazeleme stat hesabi tetiklemiyor', birSn.dirtyInventory === false);

  /* Olcunun asil sebebi: paket sayisi TICK ile degil SANIYE ile buyusun.
   * On saniyede yaklasik on paket bekleriz - kayan noktali sayac tam
   * sinirda bir eksik/fazla dusebilir, o yuzden tam esitlik aranmiyor. */
  const sayac = mesaleliOyuncu();
  sayac.inventory.equip.offhand.durability = 100.0;
  let paket = 0;
  for (let i = 0; i < 100; i++) {                 // 100 tick x 100 ms = 10 sn
    tikla(sayac, 100);
    if (sayac.dirtyInventoryView) { paket++; sayac.dirtyInventoryView = false; }
  }
  ok('70. Paket sayisi tick ile degil SANIYE ile buyuyor', paket >= 9 && paket <= 11,
    `${paket} paket / 100 tick (10 sn)`);

  /* Bitince eski yol aynen islemeli: mesale sonuyor, stat hesabi yapiliyor. */
  const biten = mesaleliOyuncu();
  biten.inventory.equip.offhand.durability = 0.5;
  tikla(biten, 1000);
  ok('71. Sayac bitince mesale sonuyor', !biten.inventory.equip.offhand);
  ok('72. Sonunce stat hesabi yapiliyor (karanlik cezasi geri gelsin)',
    biten.dirtyInventory === true && biten.darkCheckAt === 0);
}

/* ==========================================================================
 * SAHTE SAHNE GERCEGINI TAKIP EDIYOR MU?
 *
 * Testler gercek `_refreshDarkness`i sahte bir sahnede kosturuyor. Sahne'ye
 * karanlikla ilgili yeni bir alan eklenip stub guncellenmezse test kodun
 * bir parcasini HIC kosturmaz - ve bunu soylemez.
 *
 * Iki kere yasandi: once haritanin statik isiklari (`lights`), sonra
 * yildirim atesleri (`fires`). Ikisi de cokme oldugu icin fark edildi;
 * cokmeyen bir eksik sessizce gecerdi.
 *
 * Bu kontrol gercek fonksiyonun KAYNAGINI okuyup `this.X` diye ne
 * okuduguna bakiyor - yani bir dahakine cokmeyi beklemeye gerek yok.
 * ========================================================================== */
console.log('\n--- sahte sahne gercegi takip ediyor mu ---');
{
  const eksik = eksikAlanlar(content);
  ok('72b. Sahte sahne, gercek fonksiyonun okudugu her alani tasiyor',
    eksik.length === 0,
    eksik.length ? `EKSIK: ${eksik.join(', ')} - tests/_sahne-stub.mjs guncellenmeli` : 'tam');
}

/* ==========================================================================
 * BLOK S2 - SISIN VE KARANLIGIN KENARLARI
 *
 * Kullanicinin istegi: "sisin kenar taraflari %100 opak olsun merkez
 * opakligi iyi. Benzer sekilde karanlik tam oldugunda kenarlar %100
 * karanlik olsun isik kaynagi falan olmadikca orda."
 * ========================================================================== */
console.log('\n--- sisin ve karanligin kenarlari ---');
{
  const rendererSrc = fs.readFileSync(`${ROOT}/client/js/render/renderer.js`, 'utf8');

  ok('73. Sisin kenari TAM kapali (veri)', TUR.fog.fog === 1, `fog: ${TUR.fog.fog}`);
  /* Yagmur ve firtina sis DEGIL - onlarin kenari kapanmamali, yoksa her
   * yagmurda ufuk kaybolur. */
  ok('74. Yagmur ve firtinanin kenari kapali degil',
    (TUR.rain.fog ?? 0) < 1 && (TUR.storm.fog ?? 0) < 1,
    `yagmur ${TUR.rain.fog}, firtina ${TUR.storm.fog}`);
  /* Merkez kenardan belirgin acik kalmali: kullanici "merkez opakligi iyi"
   * dedi, yani sis bir perde degil bir huni. */
  ok('75. Sisin merkezi kenardan acik kaliyor',
    /addColorStop\(0,[^)]*pus \* 0\.[0-4]/.test(rendererSrc), 'merkez pus * 0.35');

  ok('76. Karanlikta vinyet var', rendererSrc.includes('_vinyetGrad'));
  /* Vinyet duz perdeden SONRA, isik delmesinden ONCE gelmeli. Sirasi
   * bozulursa ya mesale vinyeti delemez ya da vinyet hic gorunmez. */
  const iDuz = rendererSrc.indexOf('g.fillRect(0, 0, W, H + alt)');
  const iVinyet = rendererSrc.indexOf('_vinyetGrad');
  const iDelme = rendererSrc.indexOf("globalCompositeOperation = 'destination-out'");
  ok('77. Vinyet perdeden SONRA, isik delmesinden ONCE',
    iDuz > 0 && iVinyet > iDuz && iDelme > iVinyet);
  /* Tam karanlikta dis halka 1.0 olmali - yoksa "kenar %100" olmaz. */
  ok('78. Tam karanlikta vinyetin disi tamamen kapali',
    rendererSrc.includes('karanlik / DUZ_PERDE_TAVANI'));
}

/* ==========================================================================
 * BLOK S3 - YILDIRIM ATES BIRAKIYOR
 *
 * Kullanici: "dustugu yerde ates spritesi ve isik cikmasi eksik en azindan
 * 10-15sn" + "ates alaninda olursa oyuncu cok buyuk hasar yer".
 * ========================================================================== */
console.log('\n--- yildirim atesi ---');
{
  const at = TUR.storm.lightning.fire;
  ok('79. Ates ayarlari veride', !!at && at.durationSec > 0 && at.dps > 0,
    at ? `${at.durationSec} sn, ${at.dps} dps, ${at.radius} px` : 'yok');
  ok('80. Yanma suresi istenen araliği tutuyor (10-15 sn)',
    at.durationSec >= 10 && at.durationSec <= 15, `${at.durationSec} sn`);
  /* Atesin yakma alani carpmanin kendi alanindan KUCUK: alev govdesi kadar,
   * yoksa "yanindan gectim yandim" olur. */
  ok('81. Ates alani carpma alanindan kucuk',
    at.radius < TUR.storm.lightning.radius, `${at.radius} < ${TUR.storm.lightning.radius}`);

  /* Sprite'lar PNG olarak VAR olmali - kodda cizim yok (kati kural). */
  for (const kare of ['wildfire_a', 'wildfire_b']) {
    ok(`82. ${kare}.png uretilmis`,
      fs.existsSync(`${ROOT}/assets/sprites/resources/${kare}.png`));
  }

  /* --- Gercek kod: carpma ates birakiyor mu? --- */
  const s = sahteSahne();
  s.weather = 'storm';
  const agac = new ResourceNode(content.node('tree_oak'), 400, 400);
  s.entities.set(agac.id, agac);
  /* Oyuncular carpmadan ONCE sahnede olmali: yildirim adaylarini
   * "oyuncularin yakinindaki agaclar" diye topluyor, bos sahnede dusmez. */
  const icinde = { type: ENTITY.PLAYER, x: 405, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  const uzakta = { type: ENTITY.PLAYER, x: 600, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  s.players.set(1, icinde); s.players.set(2, uzakta);
  const now = Date.now();
  s.nextBoltAt = now - 1;
  s._tickLightning(now);
  /* Carpmanin KENDI hasari da var (42) - ates hasarini ondan ayirmak icin
   * canlari geri dolduruyoruz. */
  icinde.hp = 100; uzakta.hp = 100;

  ok('83. Carpma yere ATES birakti', s.fires.length === 1,
    s.fires.length ? `(${s.fires[0].x}, ${s.fires[0].y})` : 'birakmadi');
  ok('84. Ates istemciye de bildirildi',
    s.yayinlar.some((y) => y.t === 'bolt' && y.p?.fire?.ms > 0),
    `${s.yayinlar.find((y) => y.t === 'bolt')?.p?.fire?.ms} ms`);

  /* --- Icinde duran yanar --- */
  s._tickFires(now, 1000);                                  // bir saniye
  ok('85. Alevin icindeki yandi', icinde.hp < 100, `${Math.round(icinde.hp)}/100`);
  ok('86. Uzaktaki etkilenmedi', uzakta.hp === 100, `${uzakta.hp}/100`);

  /* "Cok buyuk hasar" ama kacacak vakit: bir saniyede olmemeli, birkac
   * saniyede dusmeli. Ikisi de kullanicinin istegi. */
  ok('87. Bir saniye oldurmuyor (kacacak vakit var)', icinde.hp > 0,
    `1 sn sonra ${Math.round(icinde.hp)}/100`);
  const saniye = Math.ceil(100 / at.dps);
  ok('88. Icinde durursan birkac saniyede dusersin', saniye >= 2 && saniye <= 6,
    `100 can ~${saniye} saniyede biter`);

  /* --- Hasar TICK HIZINA degil zamana bagli --- */
  const a = { type: ENTITY.PLAYER, x: 400, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  const b = { type: ENTITY.PLAYER, x: 400, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  const s2 = sahteSahne();
  s2.fires = [{ x: 400, y: 400, until: now + 9000, radius: at.radius, dps: at.dps, lightRadius: at.lightRadius }];
  s2.players.set(1, a);
  s2._tickFires(now, 1000);                                 // tek 1000 ms tick
  const s3 = sahteSahne();
  s3.fires = [{ x: 400, y: 400, until: now + 9000, radius: at.radius, dps: at.dps, lightRadius: at.lightRadius }];
  s3.players.set(1, b);
  for (let i = 0; i < 20; i++) s3._tickFires(now, 50);       // 20 x 50 ms = ayni sure
  ok('89. Hasar SANIYEYE bagli, tick sayisina degil',
    Math.abs(a.hp - b.hp) < 0.01, `tek tick ${a.hp.toFixed(1)} / yirmi tick ${b.hp.toFixed(1)}`);

  /* --- Suresi dolan ates soner --- */
  const s4 = sahteSahne();
  const c = { type: ENTITY.PLAYER, x: 400, y: 400, hp: 100, maxHp: 100, session: { send() {} } };
  s4.fires = [{ x: 400, y: 400, until: now + 500, radius: at.radius, dps: at.dps, lightRadius: at.lightRadius }];
  s4.players.set(1, c);
  s4._tickFires(now + 600, 100);
  ok('90. Suresi dolan ates sondu', s4.fires.length === 0 && c.hp === 100,
    `${s4.fires.length} ates kaldi`);

  /* --- Ates ISIK veriyor: alevin dibinde karanlikta sayilmazsin --- */
  const s5 = sahteSahne();
  s5.currentLight = () => 0.05;
  s5.phaseId = () => 'night';
  s5.fires = [{ x: 500, y: 500, until: now + 9000, radius: at.radius, dps: at.dps, lightRadius: at.lightRadius }];
  const yakin = sahtePlayer(520, 500);
  s5._refreshDarkness(yakin, now);
  ok('91. Atesin isigi karanliktan cikariyor', yakin.inDark === false);

  const uzak = sahtePlayer(500 + at.lightRadius + 60, 500);
  s5._refreshDarkness(uzak, now);
  ok('92. Menzil disinda hala karanlik', uzak.inDark === true);
}

/* --- Yikik mesale diregi isik vermez; tamir edilince yeniden verir (sunucu) --- */
{
  const s = sahteSahne();
  s.currentLight = () => 0.05;
  s.phaseId = () => 'night';
  const direk = { id: 77, type: ENTITY.BUILD, x: 500, y: 500, def: content.buildable('build_torch'), damaged: false };
  s.entities.set(direk.id, direk);
  const p = sahtePlayer(520, 500);
  let an = Date.now();      // karanlik yarim saniyede bir hesaplanir: her bakista saat ilerler
  const karanlik = (yikik) => { direk.damaged = yikik; s._refreshDarkness(p, an += 1000); return p.inDark; };
  const sonuc = [karanlik(false), karanlik(true), karanlik(false)];
  ok('93. Saglam mesalenin dibi aydinlik, yikiginki karanlik, tamir edilince yine aydinlik',
    sonuc.join() === 'false,true,false', `karanlik mi: ${sonuc.join(' -> ')}`);
}

/* --- Kisik isik (kristal, mantar) cezayi kaldirmaz; mum kaldirir ------------------------- */
console.log('\n--- kisik isik ve karanlik cezasi ---');
{
  /** Gercek lightsFromMap'ten gecen tek isik, (500, 500)'de; oyuncu mesalesiz, `uzak` px saginda. */
  const karanlikMi = (kind, uzak) => {
    const statik = lightsFromMap({ objectLayers: { lights: [{ id: 1, kind, x: 500, y: 500, props: {} }] } }, content.lights);
    const p = sahtePlayer(500 + uzak, 500);
    ortakKaranlikSahne(content, { isik: 0.05, faz: 'night', statik })._refreshDarkness(p, 1000);
    return p.inDark;
  };
  ok('T5.3a guc 0.35 olan isigin dibindeki mesalesiz oyuncu karanliktadir', karanlikMi('kristal', 0) === true && karanlikMi('mantar', 2) === true);
  ok('T5.3b mumun 13 px icindeki oyuncu karanlikta degil, disindaki karanlikta', karanlikMi('mum', 12) === false && karanlikMi('mum', 14) === true);
  ok('T5.3c gun isigi cezayi kaldirir', karanlikMi('agiz', 40) === false);
}

/* --- Isik turu dogrulamasi (content.js) ---------------------------------------------- */
console.log('\n--- isik turu dogrulamasi ---');
{
  const hata = (ek) => {
    const types = content.lights.types.map((t) => (t.id === 'kristal' ? { ...t, ...ek } : t));
    try { Object.assign(Object.create(content), { lights: { ...content.lights, types } }).validate(); return ''; } catch (e) { return e.message; }
  };
  ok('T5.7a depodaki data/lights.json hatasiz', hata({}) === '' && hata({ guc: 1 }) === '' && hata({ parilti: [0, 0, 255] }) === '');
  for (const guc of [0, -0.1, 1.01, '0.5', null]) {
    const m = hata({ guc });
    ok(`T5.7b guc bozuk: ${JSON.stringify(guc)}`, /kristal/.test(m) && /"guc"/.test(m) && /0'dan büyük, en çok 1/.test(m), m);
  }
  for (const parilti of [[1, 2], [1, 2, 3, 4], [1, 2, 256], [1.5, 2, 3], [-1, 0, 0], '1,2,3']) {
    const m = hata({ parilti });
    ok(`T5.7c parilti bozuk: ${JSON.stringify(parilti)}`, /kristal/.test(m) && /"parilti"/.test(m) && /üç tam sayı/.test(m), m);
  }
  ok('T5.7d sabit ve hale true da false da olur', [true, false].every((v) => hata({ sabit: v, hale: v }) === ''));
  for (const alan of ['sabit', 'hale']) for (const deger of ['false', 0, 1, null]) {
    const m = hata({ [alan]: deger });
    ok(`T5.7e ${alan} bozuk: ${JSON.stringify(deger)}`, /kristal/.test(m) && m.includes(`"${alan}"`) && /true ya da false olmalı/.test(m), m);
  }
}

/* ========================================================================== */
console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
