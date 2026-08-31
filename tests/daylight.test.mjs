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
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { Player, ResourceNode } from '../server/game/entities.js';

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

ok('4. Gece parlakligi 0.10', FAZ.night.light === 0.10, `${FAZ.night.light}`);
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

const sahtePlayer = (x = 500, y = 500) => ({
  x, y, timedEffects: [], effects: [], hunger: 100, inDark: false, darkCheckAt: 0,
  refreshVitals() {}, session: { send() {} },
});
const karanlikSahne = (isik, faz, isiklar = []) => ({
  content,
  currentLight: () => isik,
  entitiesNear: () => isiklar,
  phaseId: () => faz,
  lightRadiusOf: Scene.prototype.lightRadiusOf,
  _refreshDarkness: Scene.prototype._refreshDarkness,
});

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

/** Player.lightRadius sadece envantere bakar - gercek kodu boyle cagirabiliriz. */
const isikYaricapi = (kusanilan) => Player.prototype.lightRadius.call({ inventory: { equippedDefs: () => kusanilan } });
ok('30. Kusanilan mesale isik yaricapi veriyor',
  isikYaricapi({ offhand: mesale }) === mesale.light.radius, `${isikYaricapi({ offhand: mesale })} px`);
ok('31. Mesalesiz oyuncu isik tasimiyor', isikYaricapi({ mainhand: content.item('axe_copper') }) === 0);

/* ISIKLAR PAYLASILIR: baskasinin mesalesi de karanlik cezasini kaldirir */
{
  const p = sahtePlayer(500, 500);
  const komsu = { type: ENTITY.PLAYER, x: 530, y: 500, lightRadius: () => mesale.light.radius };
  karanlikSahne(0.05, 'night', [komsu])._refreshDarkness(p, 1000);
  ok('32. BASKASININ mesalesi de karanliktan cikarir', p.inDark === false);

  const p2 = sahtePlayer(500, 500);
  const uzak = { type: ENTITY.PLAYER, x: 900, y: 500, lightRadius: () => mesale.light.radius };
  karanlikSahne(0.05, 'night', [uzak])._refreshDarkness(p2, 1000);
  ok('33. Menzil disindaki mesale kurtarmaz', p2.inDark === true);
}

/* --- Sehir aydinlatmasi -------------------------------------------------
 * BLOK H: "Sehir ici: bol mesale diregi -> karanlik nokta az."
 * Gece 0.10'a inince bu bir suslemeden cikip ZORUNLULUK oldu: isiksiz bir
 * kasaba, yeni oyuncuyu dogdugu yerde karanlikta birakir.
 * ------------------------------------------------------------------------ */
{
  const harita = oku('assets/maps/meadowbrook.tmj');
  const TSZ = 16;
  const spawnlar = harita.layers.find((l) => l.name === 'spawns').objects;
  const kind = (o) => (o.properties || []).find((p) => p.name === 'kind')?.value;
  /* Entity konumu AYAK NOKTASIDIR (sprite'in alt-ortasi) - isik da,
   * carpisma da oradan olculur. Testin de ayni noktayi kullanmasi sart,
   * yoksa arac ile test yarim tile kayar ve sinirda birbirini yalanlar. */
  const direkler = spawnlar.filter((o) => kind(o) === 'station_torch')
    .map((o) => ({ x: o.x, y: o.y }));
  const R = content.stationList.find((s) => s.id === 'station_torch').light.radius;

  ok('34. Sehirde mesale diregi var', direkler.length > 20, `${direkler.length} direk`);

  const zonlar = harita.layers.find((l) => l.name === 'zones').objects;
  const dogus = zonlar.find((o) => kind(o) === 'player_start');
  const dogusIsikta = direkler.some((d) => Math.hypot(d.x - dogus.x, d.y - dogus.y) <= R);
  ok('35. Oyuncunun dogdugu yer ISIKTA (gece karanlikta uyanmaz)', dogusIsikta,
    `en yakin direk ${Math.round(Math.min(...direkler.map((d) => Math.hypot(d.x - dogus.x, d.y - dogus.y))))} px`);

  /* Direk CARPISMA KUTUSU tasir - dar bir yere dikilirse gecisi daraltir ve
   * oyuncu orada sikisir. Iki kural bunu engelliyor: baska hicbir seyin
   * dibinde olmayacak ve gecit agizlarindan uzak duracak.
   * (Ikisi de bir kere ihlal edildi ve testler yuruyemedi - bu yuzden burada.) */
  const digerleri = spawnlar.filter((o) => kind(o) !== 'station_torch');
  const cakisan = direkler.filter((d) => digerleri.some((o) => Math.abs(o.x - d.x) <= TSZ * 2 && Math.abs(o.y - d.y) <= TSZ * 2));
  ok('36. Direkler baska bir seyin dibine dikilmemis', cakisan.length === 0, `${cakisan.length} cakisma`);

  const gecitler = zonlar.filter((o) => ['portal', 'entry'].includes(kind(o)));
  const kapiTikayan = direkler.filter((d) => gecitler.some((g) => {
    const gx = g.x + (g.width || 0) / 2, gy = g.y + (g.height || 0) / 2;
    return Math.hypot(gx - d.x, gy - d.y) <= TSZ * 5;
  }));
  ok('37. Direkler gecit agizlarini daraltmiyor', kapiTikayan.length === 0,
    `${gecitler.length} gecit, ${kapiTikayan.length} tikayan direk`);
}

/* ==========================================================================
 * 5) HAVA - VERI
 * ========================================================================== */
console.log('\n--- hava (veri) ---');

ok('38. "acik" bir hava turudur', !!TUR.clear);
ok('39. Yagmur, sis ve firtina tanimli', !!TUR.rain && !!TUR.fog && !!TUR.storm);

const sansDefault = hava.default;
ok('40. Firtina digerlerinden BELIRGIN dusuk sansli',
  sansDefault.storm.chance < sansDefault.rain.chance && sansDefault.storm.chance < sansDefault.fog.chance,
  Object.entries(sansDefault).map(([k, v]) => `${k}=%${(v.chance * 100).toFixed(0)}`).join(' '));
ok('41. Hicbir hava kesin degil - dunya cogu zaman acik',
  Object.values(sansDefault).reduce((a, v) => a + v.chance, 0) < 0.6,
  `toplam %${(Object.values(sansDefault).reduce((a, v) => a + v.chance, 0) * 100).toFixed(0)}`);

const sureHatasi = Object.entries(sansDefault).filter(([, v]) => !(v.durationMin?.[0] > 0 && v.durationMin[1] >= v.durationMin[0]));
ok('42. Surelerin hepsi [en az, en cok]', sureHatasi.length === 0, sureHatasi.map(([k]) => k).join(', '));

/* Master prompt: sis GORUSU kisar, stat dusurmez. Yagmur ve firtina ikisini de. */
ok('43. Sisin bedeli gormemek - stat etkisi yok', !TUR.fog.effect && TUR.fog.fog > 0.4,
  `pus ${TUR.fog.fog}`);
ok('44. Yagmur ve firtinanin stat etkisi var',
  !!content.effect(TUR.rain.effect) && !!content.effect(TUR.storm.effect),
  `${TUR.rain.effect}, ${TUR.storm.effect}`);
ok('45. Firtina yagmurdan daha agir',
  TUR.storm.lightMult < TUR.rain.lightMult
  && content.effect(TUR.storm.effect).stats.moveSpeed < content.effect(TUR.rain.effect).stats.moveSpeed,
  `isik ${TUR.storm.lightMult} < ${TUR.rain.lightMult}`);

const ly = TUR.storm.lightning;
ok('46. Yildirim sadece firtinada', !!ly && !TUR.rain.lightning && !TUR.fog.lightning);
ok('47. Yildirimin alani en cok 3x3 tile', ly.radius <= 16 * 1.5, `${ly.radius} px`);
ok('48. Yildirim AGIR hasar veriyor', ly.damage >= 30, `${ly.damage}`);
ok('49. Yanan agac normalden gec geri geliyor', (ly.treeRespawnMult ?? 1) > 1, `x${ly.treeRespawnMult}`);

/* Haritaya gore ayar: yazilmayan turler varsayilandan gelmeli */
const bataklik = content.weatherChancesFor('mirefen');
ok('50. Sahne ayari varsayilanla BIRLESIYOR (yazilmayan tur kaybolmuyor)',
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
    nextWeatherRoll: 0, nextBoltAt: 0,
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
    currentLight: Scene.prototype.currentLight,
    phaseId: Scene.prototype.phaseId,
  };
}

{
  const s = sahteSahne();
  const acikIsik = s.currentLight();
  s._setWeather('storm', Date.now() + 60000);
  ok('51. Firtina isigi kisiyor (gorus dusuyor)', s.currentLight() < acikIsik,
    `${acikIsik.toFixed(2)} -> ${s.currentLight().toFixed(2)}`);
  ok('52. Hava degisimi oyunculara YAYINLANIYOR',
    s.yayinlar.some((y) => y.t === 'weather' && y.p.id === 'storm'));
  ok('53. Havanin stat etkisi sahneye yaziliyor', s.weatherEffectId === TUR.storm.effect,
    s.weatherEffectId);
}

{
  // Suresi dolan hava kendiliginden acilir
  const s = sahteSahne();
  const now = Date.now();
  s._setWeather('rain', now - 1);
  s.nextWeatherRoll = now + 999999;      // yeni zar atilmasin
  s._tickWeather(now);
  ok('54. Suresi dolan hava aciyor', s.weather === 'clear' && s.weatherEffectId === null);
}

{
  // Ic mekan hava almaz
  const s = sahteSahne('indoor_smithy', true);
  s.nextWeatherRoll = 1;
  s._tickWeather(Date.now());
  ok('55. Catinin altinda yagmur yagmaz', s.weather === 'clear' && s.yayinlar.length === 0);
}

{
  // Zar: sansi 0 olan hic cikmaz, 1 olan hep cikar
  const sifir = sahteSahne();
  sifir.content = { ...content, weatherChancesFor: () => ({ rain: { chance: 0, durationMin: [1, 2] } }), weatherType: (i) => content.weatherType(i) };
  sifir._rollWeather(Date.now());
  ok('56. Sansi 0 olan hava hic cikmaz', sifir.weather === 'clear');

  const kesin = sahteSahne();
  kesin.content = { ...content, weatherChancesFor: () => ({ rain: { chance: 1, durationMin: [3, 5] } }), weatherType: (i) => content.weatherType(i) };
  const t0 = Date.now();
  kesin._rollWeather(t0);
  ok('57. Sansi 1 olan hava kesin cikar ve suresi veriden geliyor',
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

  ok('58. Yildirim agaci YOK ETTI', agac.state === 'empty', agac.state);
  ok('59. Yanan agac normalden cok daha gec geri gelecek',
    agac.respawnAt - now >= (mese.respawnMs ?? 0) * (ly.treeRespawnMult ?? 1) - 5,
    `${Math.round((agac.respawnAt - now) / 1000)} sn (normal ${Math.round((mese.respawnMs ?? 0) / 1000)} sn)`);
  ok('60. Dibindeki oyuncu AGIR hasar aldi', yakin.hp === 100 - ly.damage, `${yakin.hp}/100`);
  ok('61. Uzaktaki oyuncu etkilenmedi', uzak.hp === 100, `${uzak.hp}/100`);
  ok('62. Carpma oyunculara bildirildi', s.yayinlar.some((y) => y.t === 'bolt'));
}

{
  // Firtina yokken yildirim de yok
  const s = sahteSahne();
  const agac = new ResourceNode(content.node('tree_oak'), 400, 400);
  s.entities.set(agac.id, agac);
  s.players.set(1, { type: ENTITY.PLAYER, x: 405, y: 400, hp: 100, maxHp: 100, session: { send() {} } });
  s.nextBoltAt = Date.now() - 1;
  s._tickLightning(Date.now());
  ok('63. Acik havada yildirim dusmez', agac.state === 'full' && !s.yayinlar.some((y) => y.t === 'bolt'));
}

/* ========================================================================== */
console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
