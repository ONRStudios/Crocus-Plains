/**
 * BLOK E1 - ARAZI SISTEMI (sunucu gerekmez).
 *
 * BLOK E: "ARAZI SISTEMI (oyunun kalbi):
 *   - Her oyuncuya en fazla 1 arazi
 *   - Sart: en az bir skill line'da belirli seviye + belirli oynama suresi
 *   - Bedel: sehir merkezinden tek seferlik, dusuk ucret
 *   - Sehir basina 200-300+ arazi
 *   - TUM ARAZILER ESIT BUYUKLUKTE olmali - BU DOGRULANMALI
 *   - Araziler arasi: dar yuruyus yollari + aralikli ortak kuyular
 *   - Yol kenarlarinda mesale direkleri"
 *
 * Bu testin asil derdi iki sey:
 *   1. Parsellerin YERI KODDA DEGIL HARITADA - Tiled'da tasinabilir olmali.
 *   2. Esitlik dogrulamasi GERCEKTEN calisiyor - bozuk bir dizilim
 *      sunucuyu acilista durdurmali, oyunun icinde degil.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readMapPlots, validatePlots, eligibility } from '../server/game/plots.js';
import { kapaliSahne } from './_kapali.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

const PLOTS_CFG = readJson('data/plots.json');
const SCENES = readJson('data/scenes.json').scenes;
const SKILLS = readJson('data/skills.json').lines;
const NPCS = readJson('data/npcs.json').npcs;
const STATIONS = readJson('data/stations.json').stations;
const LIGHTS = readJson('data/lights.json');

const TS = 16;
const REGION = 'homestead';
const MAP_REL = `assets/maps/${REGION}.tmj`;

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== BLOK E1 - ARAZI SISTEMI ===\n');

/* ==========================================================================
 * 1) AYARLAR VERIDE, KODDA DEGIL
 * ========================================================================== */
ok('1. Arazi ayarlari data/plots.json icinde',
  typeof PLOTS_CFG.price === 'number' && typeof PLOTS_CFG.maxPerCharacter === 'number',
  `bedel=${PLOTS_CFG.price} akce, oyuncu basina=${PLOTS_CFG.maxPerCharacter}`);

ok('2. Sart: bir ugrasta seviye + oynama suresi (global level YOK)',
  PLOTS_CFG.requires?.anySkillLevel >= 1 && PLOTS_CFG.requires?.playtimeMin >= 0,
  `sv.${PLOTS_CFG.requires?.anySkillLevel} + ${PLOTS_CFG.requires?.playtimeMin} dk`);

ok('3. Sart erisilebilir - ugras tavaninin ustunde degil',
  PLOTS_CFG.requires.anySkillLevel <= (readJson('data/skills.json').maxLevel ?? 50));

const memur = NPCS.find((n) => n.id === PLOTS_CFG.office?.npc);
ok('4. Tapu memuru tanimli ve arazi masasini aciyor',
  !!memur && JSON.stringify(memur.dialog).includes('land_office'),
  memur?.name || 'yok');

/* ==========================================================================
 * 2) BOLGE HARITASI
 * ========================================================================== */
const mapJson = readJson(MAP_REL);
const map = new TiledMap(mapJson, MAP_REL);
const parseller = readMapPlots(map);

ok('5. Arazi bolgesi data/scenes.json icinde kayitli',
  SCENES.some((s) => s.id === REGION), SCENES.find((s) => s.id === REGION)?.name || 'yok');

ok('6. Parseller HARITADA duruyor ("plots" obje katmani)',
  parseller.length > 0 && Array.isArray(mapJson.layers.find((l) => l.name === 'plots')?.objects),
  `${parseller.length} parsel`);

ok('7. Sehir basina 200-300+ arazi (BLOK E)',
  parseller.length >= 200, `${parseller.length} parsel`);

const ilk = parseller[0];
ok('8. TUM ARAZILER ESIT BUYUKLUKTE',
  parseller.every((p) => p.w === ilk.w && p.h === ilk.h),
  `${ilk.w}x${ilk.h} tile`);

ok('9. Parsel adlari benzersiz (sahiplik ADA bagli)',
  new Set(parseller.map((p) => p.key)).size === parseller.length);

ok('10. Parsel adi koordinat icermiyor (tasiyinca sahiplik kopmasin)',
  parseller.every((p) => !/\d{3,}/.test(p.key)),
  `ornek: ${ilk.key}`);

/* ==========================================================================
 * 3) DOGRULAMA GERCEKTEN CALISIYOR MU?
 *
 * "Bu dogrulanmali" maddesi ancak bozuk veriyi REDDEDIYORSA karsilanmis olur.
 * Saglam harita gecmeli, kasten bozulmus harita SUNUCUYU DURDURMALI.
 * ========================================================================== */
const sahteDunya = (m) => ({
  content: { plots: PLOTS_CFG },
  scenes: new Map([[REGION, { id: REGION, map: m, def: { name: 'Test' } }]]),
});

let saglamGecti = true;
try { validatePlots(sahteDunya(map)); } catch { saglamGecti = false; }
ok('11. Saglam bolge dogrulamadan geciyor', saglamGecti);

function bozukHarita(degistir) {
  const kopya = JSON.parse(JSON.stringify(mapJson));
  degistir(kopya.layers.find((l) => l.name === 'plots').objects);
  return new TiledMap(kopya, 'test');
}
const reddediyorMu = (m) => {
  try { validatePlots(sahteDunya(m)); return false; } catch { return true; }
};

ok('12. Esit olmayan parsel REDDEDILIYOR',
  reddediyorMu(bozukHarita((o) => { o[3].width += 4 * TS; })));

ok('13. Ayni adli iki parsel REDDEDILIYOR',
  reddediyorMu(bozukHarita((o) => { o[5].name = o[4].name; })));

ok('14. Ust uste binen parsel REDDEDILIYOR',
  reddediyorMu(bozukHarita((o) => { o[7].x = o[6].x; o[7].y = o[6].y; })));

ok('15. Harita disina tasan parsel REDDEDILIYOR',
  reddediyorMu(bozukHarita((o) => { o[9].x = (map.width - 2) * TS; })));

/* ==========================================================================
 * 4) BOLGENIN KENDISI: SANDBOX ICI, DAR YOLLAR, KUYU, MESALE
 * ========================================================================== */
const parselIciBos = parseller.every((p) => {
  for (let ty = p.tileY; ty < p.tileY + p.h; ty++) {
    for (let tx = p.tileX; tx < p.tileX + p.w; tx++) if (map.isSolidTile(tx, ty)) return false;
  }
  return true;
});
ok('16. Parsel icleri bombos - "ici tamamen SANDBOX" (BLOK E)', parselIciBos);

// Yan yana iki parsel arasindaki bosluk = yol. Dar olmali ve YURUNEBILIR.
const ayniSatir = parseller.filter((p) => p.tileY === ilk.tileY).sort((a, b) => a.tileX - b.tileX);
const yolGenisligi = ayniSatir.length > 1 ? ayniSatir[1].tileX - (ayniSatir[0].tileX + ayniSatir[0].w) : 0;
ok('17. Araziler arasi DAR yuruyus yolu var',
  yolGenisligi >= 2 && yolGenisligi <= 4, `${yolGenisligi} tile`);

let yolYurunur = true;
for (let ty = ilk.tileY; ty < ilk.tileY + ilk.h && yolYurunur; ty++) {
  for (let i = 0; i < yolGenisligi; i++) {
    if (map.isSolidTile(ayniSatir[0].tileX + ayniSatir[0].w + i, ty)) { yolYurunur = false; break; }
  }
}
ok('18. Yol yurunebilir (harita carpismasi kapali)', yolYurunur);

const spawnKind = (o) => o.props?.kind;
const sayac = {};
for (const o of map.spawns) sayac[spawnKind(o)] = (sayac[spawnKind(o)] || 0) + 1;

ok('19. Aralikli ORTAK KUYULAR var (BLOK E)',
  (sayac.station_well || 0) >= 4, `${sayac.station_well || 0} kuyu`);

/* ISIK ENTITY DEGIL: haritanin 'lights' katmaninda birer nokta. Carpismasi,
 * sprite'i, etkilesimi yok - sadece "buradan su yaricapta isik cikar". */
const isiklar = map.objectLayers.lights || [];
ok('20. Yol kavsaklarinda STATIK ISIK var',
  isiklar.length >= 8, `${isiklar.length} isik`);

const mesaleDef = LIGHTS.types.find((t) => t.id === 'torch');
/* BLOK E: arazi bolgesinin aydinlatmasi "los, aralikli" olmali - sehir gibi
 * her kose degil. Bu artik YARICAPLA degil SIKLIKLA saglaniyor: ayni tur
 * isik kullaniliyor ama kavsaklarin sadece bir kismina konuyor. */
const alan = map.width * map.height;
const isikBasinaTile = alan / Math.max(1, isiklar.length);
ok('21. Aydinlatma LOS - isiklar seyrek',
  isikBasinaTile > (mesaleDef.radius / 16) ** 2 * Math.PI,
  `isik basina ${Math.round(isikBasinaTile)} tile`);

/* ESKI TUZAK: bunlar station_torch entity'siyken carpisma kutulari dar
 * yollari daraltiyordu. Artik kutu YOK - kural bir daha geri gelmesin. */
ok('22. Isiklar dar yolu tikamiyor (carpisma kutulari yok)',
  !STATIONS.some((st) => st.id === 'station_torch')
  && !map.spawns.some((o) => String(o.props?.kind || '').includes('torch')),
  `${isiklar.length} isik, 0 entity`);

ok('23. Bolgede at arabasi duragi var (sehre ucuz gidis-gelis)',
  (sayac.station_coach || 0) >= 1);

/* ==========================================================================
 * 5) SEHRE BAGLI MI?
 * ========================================================================== */
const hub = new TiledMap(readJson('assets/maps/meadowbrook.tmj'), 'meadowbrook');
const hubKapi = hub.portals.find((p) => p.to === REGION);
const bolgeKapi = map.portals.find((p) => p.to === 'meadowbrook');

if (kapaliSahne(REGION)) {
  /* Arazi bolgesi kapali: sehirden gecit sart degil, yalniz bayrak denetlenir.
   * (Harita dosyasi durur ama sahne yuklenmez; kapali haritalar kapali.test'te.) */
  ok('24. Arazi bolgesi kapali isaretli (gecit sart degil)', kapaliSahne(REGION));
  ok('25. Kapali bolgenin harita dosyasi yerinde duruyor', fs.existsSync(path.join(ROOT, MAP_REL)));
  ok('26. Kapali bolgenin parselleri haritada duruyor (acilinca geri gelir)', parseller.length > 0);
} else {
  ok('24. Meadowbrook -> arazi bolgesi gecidi acik',
    !!hubKapi && !!map.findEntry(hubKapi.toEntry), hubKapi?.label || 'yok');
  ok('25. Arazi bolgesi -> Meadowbrook donusu acik',
    !!bolgeKapi && !!hub.findEntry(bolgeKapi.toEntry));
  ok('26. Gecit yuruyerek gecilir (kapi degil, yol)',
    hubKapi?.mode === 'walk' && bolgeKapi?.mode === 'walk');
}

/* ==========================================================================
 * 6) SARTLAR - eligibility() dogru kapiyi aciyor mu?
 * ========================================================================== */
const content = {
  plots: PLOTS_CFG,
  skills: Object.fromEntries(SKILLS.map((s) => [s.id, s])),
};
const REQ = PLOTS_CFG.requires;

/** Sunucudaki Player'in bu testin ihtiyac duydugu kadari. */
function oyuncu({ level = 1, dakika = 0, coins = 0 } = {}) {
  return {
    coins,
    playtimeMs: dakika * 60000,
    joinedAt: Date.now(),
    skills: { topLines: () => [{ id: SKILLS[0].id, level }] },
  };
}

const yeterli = { level: REQ.anySkillLevel, dakika: REQ.playtimeMin, coins: PLOTS_CFG.price };

ok('27. Yeni karakter arazi ALAMAZ',
  !eligibility(content, oyuncu(), null).ok,
  eligibility(content, oyuncu(), null).missing.join(', '));

ok('28. Seviyesi dusuk olan reddediliyor',
  eligibility(content, oyuncu({ ...yeterli, level: REQ.anySkillLevel - 1 }), null).missing.includes('level'));

ok('29. Yeterince oynamamis olan reddediliyor',
  eligibility(content, oyuncu({ ...yeterli, dakika: REQ.playtimeMin - 1 }), null).missing.includes('playtime'));

ok('30. Parasi yetmeyen reddediliyor',
  eligibility(content, oyuncu({ ...yeterli, coins: PLOTS_CFG.price - 1 }), null).missing.includes('coins'));

ok('31. Sartlari tutan alabiliyor',
  eligibility(content, oyuncu(yeterli), null).ok);

ok('32. HER OYUNCUYA EN FAZLA 1 ARAZI (BLOK E)',
  eligibility(content, oyuncu({ ...yeterli, coins: 99999 }), { id: 1 }).missing.includes('limit'));

ok('33. Ugras hangisi olursa olsun kapi ayni (class yok, level yok)',
  SKILLS.slice(0, 4).every((s) => eligibility(
    { ...content },
    { ...oyuncu(yeterli), skills: { topLines: () => [{ id: s.id, level: REQ.anySkillLevel }] } },
    null,
  ).ok),
  SKILLS.slice(0, 4).map((s) => s.name).join(', '));

/* --- Ozet ---------------------------------------------------------------- */
console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
