/**
 * BLOK E3 - PAZAR STANDLARI, KURALLAR (sunucu gerekmez).
 *
 * BLOK E: "PAZAR MEYDANI:
 *          - Standlar HAZIR ve BOS olarak dunyada durmali (su an yok)
 *          - Stand basina ~10 farkli item cesidi
 *          - Cok dusuk kira, biraktigin an biter
 *          - KURAL: satis icin standin BASINDA DURMAK zorunludur
 *          - Esyani toplamadan cikarsan -> stantta kalir -> CALINABILIR"
 *
 * Burada standlarin DUNYADA HAZIR DURDUGU ve tanimlarin tutarli oldugu
 * sinaniyor. Alisverisin kendisi tests/bazaar.test.mjs icinde (canli).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENTITY, TILE_SIZE } from '../shared/constants.js';
import { collisionBoxFor } from '../shared/collision.js';
import { TiledMap } from '../shared/tiledMap.js';
import { readMapStalls, validateStalls, stallMode, TENANT_RANGE } from '../server/game/market.js';
import { ERR, ERR_TEXT } from '../shared/protocol.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const readMap = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

const MARKET = readData('market.json');
const BUILDINGS = readData('buildings.json');
const marketSrc = fs.readFileSync(`${ROOT}/server/game/market.js`, 'utf8');
const STALL = MARKET.stall;
const ITEMS = readData('items.json').items;
const HUB_REL = 'assets/maps/meadowbrook.tmj';

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== BLOK E3 - PAZAR STANDLARI ===\n');

/* ==========================================================================
 * 1) AYARLAR VERIDE
 * ========================================================================== */
ok('1. Pazar ayarlari data/market.json icinde',
  typeof MARKET.rent === 'number' && typeof MARKET.leaseMin === 'number',
  `kira ${MARKET.rent} akce, ${MARKET.leaseMin} dk`);

/* "Cok dusuk kira" - bir somun ekmekten pahali olmasin ki stant tutmak
 * ekonomik bir engel degil, sadece bir esik olsun. */
const ekmek = ITEMS.find((i) => i.id === 'bread');
ok('2. Kira COK DUSUK (bir somun ekmekten ucuz)',
  MARKET.rent > 0 && MARKET.rent < (ekmek?.value ?? 16),
  `${MARKET.rent} akce < ekmek ${ekmek?.value} akce`);

ok('3. Stand basina ~10 farkli item cesidi (BLOK E)',
  MARKET.maxListings >= 8 && MARKET.maxListings <= 14, `${MARKET.maxListings} cesit`);

ok('4. Azami birim fiyat sinirli (yanlislikla 9 sifir yazma)',
  MARKET.maxUnitPrice > 0 && MARKET.maxUnitPrice <= 1000000, `${MARKET.maxUnitPrice}`);

ok('5. Kira suresi makul', MARKET.leaseMin >= 5 && MARKET.leaseMin <= 24 * 60, `${MARKET.leaseMin} dk`);

/* ==========================================================================
 * 2) STANT TANIMI
 * ========================================================================== */
const spriteVar = (rel) => rel && fs.existsSync(path.join(ROOT, 'assets', 'sprites', rel));

ok('6. Dort yonun de AYRI PNG\'si var (istedigin yone bakabilsin)',
  ['down', 'up', 'left', 'right'].every((y) => spriteVar(STALL.sprite?.[y])),
  Object.keys(STALL.sprite || {}).join(', '));

ok('7. Sprite olcusu tanimda YAZMIYOR (PNG\'den okunur)',
  STALL.width === undefined && STALL.height === undefined);

ok('8. Stant kati - tezgahin icinden gecilmiyor',
  !!collisionBoxFor(ENTITY.STALL, STALL, {}),
  JSON.stringify(STALL.collision));

/* ==========================================================================
 * 3) STANDLAR DUNYADA HAZIR VE BOS DURUYOR
 * ========================================================================== */
const hubJson = readMap(HUB_REL);
const hub = new TiledMap(hubJson, HUB_REL);
const standlar = readMapStalls(hub);

ok('9. "stalls" obje katmani haritada var',
  Array.isArray(hubJson.layers.find((l) => l.name === 'stalls')?.objects));

ok('10. Meydanda hazir standlar duruyor (BLOK E: "su an yok" -> artik var)',
  standlar.length >= 3, `${standlar.length} stant`);

ok('11. Stant adlari benzersiz (kiracilik ADA bagli)',
  new Set(standlar.map((s) => s.key)).size === standlar.length,
  standlar.map((s) => s.key).join(', '));

ok('12. Stant adi koordinat icermiyor (tasiyinca kiraci kopmasin)',
  standlar.every((s) => !/\d{3,}/.test(s.key)));

ok('13. Yonu haritadan geliyor, kodda degil',
  standlar.every((s) => ['down', 'up', 'left', 'right'].includes(s.facing)),
  standlar.map((s) => `${s.key}:${s.facing}`).join(' '));

ok('14. Farkli yonlere bakan standlar var (istedigin yone koyabiliyorsun)',
  new Set(standlar.map((s) => s.facing)).size >= 2);

/* Standin onunde musteri duracak yer olmali - tezgahin dibi kati olmasin */
let onuAcik = true;
const kapali = [];
for (const s of standlar) {
  const on = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[s.facing];
  if (hub.isSolidTile(s.tileX + on[0], s.tileY + on[1])) { onuAcik = false; kapali.push(s.key); }
}
ok('15. Her standin onunde musteri duracak yer var', onuAcik, kapali.join(', ') || 'hepsi acik');

/* Standlar ust uste degil */
let ayri = true;
for (let i = 0; i < standlar.length; i++) {
  for (let j = i + 1; j < standlar.length; j++) {
    if (standlar[i].tileX === standlar[j].tileX && standlar[i].tileY === standlar[j].tileY) ayri = false;
  }
}
ok('16. Standlar ust uste konmamis', ayri);

/* ==========================================================================
 * 4) ACILIS DOGRULAMASI CALISIYOR MU?
 * ========================================================================== */
const sahteDunya = (m) => ({ scenes: new Map([['meadowbrook', { id: 'meadowbrook', map: m }]]) });
let saglamGecti = true;
try { validateStalls(sahteDunya(hub)); } catch { saglamGecti = false; }
ok('17. Saglam pazar dogrulamadan geciyor', saglamGecti);

function bozuk(degistir) {
  const kopya = JSON.parse(JSON.stringify(hubJson));
  degistir(kopya.layers.find((l) => l.name === 'stalls').objects);
  return new TiledMap(kopya, 'test');
}
const reddediyorMu = (m) => {
  try { validateStalls(sahteDunya(m)); return false; } catch { return true; }
};

ok('18. Ayni adli iki stant REDDEDILIYOR',
  reddediyorMu(bozuk((o) => { o[1].name = o[0].name; })));
ok('19. Harita disindaki stant REDDEDILIYOR',
  reddediyorMu(bozuk((o) => { o[0].x = -64; o[0].y = -64; })));

/* ==========================================================================
 * 5) "SATICI BASINDA MI?" - dort halin kaynagi
 * ========================================================================== */
const sahteStant = (ownerId, present) => ({ ownerId, tenantPresent: present, listingCount: 0 });
const A = { characterId: 7 }, B = { characterId: 9 };

ok('20. Bos stant KIRALIK gorunuyor', stallMode(sahteStant(null, false), A) === 'free');
ok('21. Kendi standin YONETILEBILIR', stallMode(sahteStant(7, true), A) === 'own');
ok('22. Satici basindaysa SATIS acik (BLOK E kurali)',
  stallMode(sahteStant(7, true), B) === 'buy');
ok('23. Satici yoksa mal SAHIPSIZ - calinabilir (BLOK E)',
  stallMode(sahteStant(7, false), B) === 'loot');

ok('24. "Basinda durmak" makul bir mesafe',
  TENANT_RANGE > TILE_SIZE && TENANT_RANGE < TILE_SIZE * 6,
  `${TENANT_RANGE} px (~${(TENANT_RANGE / TILE_SIZE).toFixed(1)} tile)`);

/* --- Ozet ---------------------------------------------------------------- */

/* ==========================================================================
 * BIR KISI BIR STAND
 *
 * Sinirsiz olsaydi erken davranan oyuncu pazarin yarisini tutar, yeni
 * gelene yer kalmazdi - pazarin degeri KIT olmasindan geliyor. Kiralik
 * binalarda zaten ayni kural vardi (maxPerCharacter).
 * ========================================================================== */
console.log("\n--- stand limiti ---");

ok('25. Kisi basi stand limiti VERIDE', (MARKET.maxPerCharacter ?? 0) >= 1,
  MARKET.maxPerCharacter + ' stand');

ok('26. Limit kurali sunucuda uygulaniyor',
  marketSrc.includes('stallsOwnedBy(player.characterId).length >= enCok'));

ok('27. Reddin kendi hata kodu var (oyuncu sebebi anlasin)',
  marketSrc.includes('ERR.STALL_LIMIT') && !!ERR_TEXT[ERR.STALL_LIMIT],
  ERR_TEXT[ERR.STALL_LIMIT] || 'metin yok');

/* Bina limitiyle AYNI olcude olmali - iki farkli sayi kafa karistirir. */
ok('28. Bina limitiyle tutarli',
  (MARKET.maxPerCharacter ?? 1) === (BUILDINGS.maxPerCharacter ?? 1),
  `stand ${MARKET.maxPerCharacter} / bina ${BUILDINGS.maxPerCharacter}`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
