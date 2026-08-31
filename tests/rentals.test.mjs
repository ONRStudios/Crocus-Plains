/**
 * BLOK E4 - KIRALIK BINALAR, KURALLAR (sunucu gerekmez).
 *
 * BLOK E: "KIRALIK BINALAR:
 *          - Dis cepheleri hazir, IC MEKAN SANDBOX
 *          - Merkeze yakin = YUKSEK haftalik kira, cevre = UCUZ
 *          - Kira odenmezse: bina yeniden kiraya cikar"
 *
 * Iki sey sinaniyor:
 *   1. Kira kademeleri gercekten farkli ve merkez daha pahali mi?
 *   2. Her kiralik binanin IC MEKANI sandbox mu - yani icinde insa
 *      edilebilecek bir parseli var mi, ve o parsel SATILIK DEGIL mi?
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readMapPlots } from '../server/game/plots.js';
import { readMapBuildings, rentalMode } from '../server/game/rentals.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const readMap = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

const CFG = readData('buildings.json');
const SCENES = readData('scenes.json').scenes;
const CITY_REL = 'assets/maps/meadowbrook.tmj';

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== BLOK E4 - KIRALIK BINALAR ===\n');

/* ==========================================================================
 * 1) AYARLAR VERIDE
 * ========================================================================== */
ok('1. Kira ayarlari data/buildings.json icinde',
  CFG.periodMin > 0 && CFG.derelictMin > 0,
  `donem ${CFG.periodMin / 1440} gun, yikinti penceresi ${CFG.derelictMin / 1440} gun`);

const kademeler = Object.entries(CFG.tiers);
ok('2. En az iki kira kademesi var', kademeler.length >= 2,
  kademeler.map(([k, t]) => `${k}:${t.rent}`).join(', '));

/* BLOK E'nin ACIK kurali: "Merkeze yakin = YUKSEK kira, cevre = UCUZ." */
ok('3. MERKEZ, CEVREDEN PAHALI (BLOK E kurali)',
  (CFG.tiers.merkez?.rent ?? 0) > (CFG.tiers.cevre?.rent ?? 0),
  `merkez ${CFG.tiers.merkez?.rent} > cevre ${CFG.tiers.cevre?.rent}`);

ok('4. Her kademenin gorunen bir adi var',
  kademeler.every(([, t]) => !!t.name));

/* SURELER GERCEK ZAMANDIR, oyun saatiyle degil. Oyun gunune baglanirsa
 * (bir oyun gunu 48 gercek dakika) bir hafta 5.6 gercek saat eder: cuma
 * aksami cikip cumartesi donen oyuncu dukkanini kaybeder. */
ok('5. Kira donemi GERCEK gun olcusunde (oyun gunu degil)',
  CFG.periodMin >= 1440, `${CFG.periodMin / 1440} gercek gun`);

/* Kira gecince bina hemen elden gitmez: once YIKINTIYA duser (kilitler
 * tutmaz, icerisi yagmalanabilir) ama hala kiracinindir - gelip odeyince
 * kurtarir. Pencere dolarsa yeniden kiraya cikar. */
ok('6. Yikinti penceresi var ve kira doneminden kisa degil',
  CFG.derelictMin >= CFG.periodMin, `${CFG.derelictMin / 1440} gun`);

ok('7. Gecikme cezasi tanimli ama birikmis borc degil',
  CFG.latePenalty >= 0 && CFG.latePenalty <= CFG.tiers.merkez.rent,
  `${CFG.latePenalty} akce (bir donem kira ${CFG.tiers.merkez.rent})`);

const tabela = CFG.sign;
ok('8. Kiralik tabelasinin PNG\'si diskte var',
  !!tabela?.sprite && fs.existsSync(path.join(ROOT, 'assets', 'sprites', tabela.sprite)),
  tabela?.sprite);

/* ==========================================================================
 * 2) BINALAR HARITADA
 * ========================================================================== */
const cityJson = readMap(CITY_REL);
const city = new TiledMap(cityJson, CITY_REL);
const binalar = readMapBuildings(city);

ok('9. "buildings" obje katmani haritada var',
  Array.isArray(cityJson.layers.find((l) => l.name === 'buildings')?.objects));

ok('10. Sehirde kiralik bina var', binalar.length >= 2, `${binalar.length} bina`);

ok('11. Bina adlari benzersiz (kiracilik ADA bagli)',
  new Set(binalar.map((b) => b.key)).size === binalar.length,
  binalar.map((b) => b.key).join(', '));

ok('12. Her binanin kademesi tanimli',
  binalar.every((b) => !!CFG.tiers[b.tier]),
  binalar.map((b) => `${b.key}:${b.tier}`).join(' '));

ok('13. Farkli kademelerde bina var (ucuzu da pahalisi da)',
  new Set(binalar.map((b) => b.tier)).size >= 2);

ok('14. Her binanin ic mekan sahnesi kayitli',
  binalar.every((b) => SCENES.some((s) => s.id === b.indoor)),
  binalar.map((b) => b.indoor).join(', '));

/* Kapisi acik mi? Kiralik bina bir DUKKANDIR - musteri girebilmeli. */
const kapilar = city.portals.filter((p) => p.mode === 'use');
ok('15. Her kiralik binanin KAPISI acik (musteri girebilsin)',
  binalar.every((b) => kapilar.some((k) => k.to === b.indoor)),
  `${kapilar.length} kapi`);

/* Tabela kapinin yaninda mi? */
let tabelaYakin = true;
const uzaklar = [];
for (const b of binalar) {
  const kapi = kapilar.find((k) => k.to === b.indoor);
  if (!kapi) continue;
  const d = Math.hypot(b.x - kapi.cx, b.y - kapi.cy);
  if (d > 16 * 5) { tabelaYakin = false; uzaklar.push(`${b.key}:${Math.round(d)}px`); }
}
ok('16. Tabela binanin kapisinin yaninda', tabelaYakin, uzaklar.join(', ') || 'hepsi yakin');

/* ==========================================================================
 * 3) IC MEKAN SANDBOX MU?  (BLOK E'nin ikinci cumlesi)
 * ========================================================================== */
let hepsiSandbox = true, hepsiKiralik = true;
const eksik = [], yanlisTur = [];
for (const b of binalar) {
  const icJson = readMap(`assets/maps/${b.indoor}.tmj`);
  const ic = new TiledMap(icJson, b.indoor);
  const parseller = readMapPlots(ic);
  const parsel = parseller.find((p) => p.key === b.plotKey);
  if (!parsel) { hepsiSandbox = false; eksik.push(b.key); continue; }
  if (parsel.type !== 'building') { hepsiKiralik = false; yanlisTur.push(b.key); }
}
ok('17. Her kiralik binanin ICINDE insa parseli var (sandbox)',
  hepsiSandbox, eksik.join(', ') || 'hepsinde var');
ok('18. Bu parseller SATILIK DEGIL (kind="building")',
  hepsiKiralik, yanlisTur.join(', ') || 'hepsi kiralik');

/* Ic parsel cikis paspasini kapatmiyor mu? Kiraci kendini kilitlemesin. */
let cikisAcik = true;
const kapali = [];
for (const b of binalar) {
  const ic = new TiledMap(readMap(`assets/maps/${b.indoor}.tmj`), b.indoor);
  const parsel = readMapPlots(ic).find((p) => p.key === b.plotKey);
  const cikis = ic.portals.find((p) => p.to);
  if (!parsel || !cikis) continue;
  const icinde = cikis.cx >= parsel.px && cikis.cx < parsel.px + parsel.pw
    && cikis.cy >= parsel.py && cikis.cy < parsel.py + parsel.ph;
  if (icinde) { cikisAcik = false; kapali.push(b.key); }
}
ok('19. Ic parsel CIKISI kapatmiyor (kiraci kendini kilitleyemez)',
  cikisAcik, kapali.join(', ') || 'hepsinin cikisi acik');

/* Arazi parselleri ile bina icleri KARISMIYOR mu? */
const homestead = new TiledMap(readMap('assets/maps/homestead.tmj'), 'homestead');
ok('20. Arazi bolgesindeki parseller hala "land"',
  readMapPlots(homestead).every((p) => p.type === 'land'));

/* ==========================================================================
 * 4) UC HAL
 * ========================================================================== */
const sahte = (ownerId) => ({ ownerId });
const A = { characterId: 3 }, B = { characterId: 8 };
ok('21. Bos bina KIRALIK gorunuyor', rentalMode(sahte(null), A) === 'free');
ok('22. Kendi binan YONETILEBILIR', rentalMode(sahte(3), A) === 'own');
ok('23. Baskasinin binasi sadece BILGI', rentalMode(sahte(3), B) === 'taken');

ok('24. Oyuncu basina bina siniri var', CFG.maxPerCharacter >= 1, `${CFG.maxPerCharacter}`);

/* --- Ozet ---------------------------------------------------------------- */
console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
