/**
 * KAPALI SAHNELER (Gorsel 3 / 2. alt parca) - sunucu gerekmez.
 *
 * Kapali sahne (data/scenes.json "kapali": true) yuklenmez, ona giden gecit
 * sessizce atlanir, parsel kira/yikinti saatleri kapali sure boyunca donar,
 * tapu masasi "kapali" der. Kapali .tmj dosyalari DEGISMEZ (altin ozet).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { Content, sahneleriAyir } from '../server/content/content.js';
import { validatePortals } from '../server/game/portals.js';
import { kapaliSaatleriniIsle } from '../server/game/kapali.js';
import { openLandOffice } from '../server/game/plots.js';
import { openDatabase, closeDatabase } from '../server/db/database.js';
import { getWorldState, syncPlotDefs } from '../server/db/repositories.js';
import { S2C } from '../shared/protocol.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const sha256 = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

const GUN = 86400000;
const ALTIN = {
  'assets/maps/homestead.tmj': '1ebc964891f90b7baa710a9179fc54d0633e5f53908ee06512860a67a74b2ba6',
  'assets/maps/darkwood.tmj': '975a7b515260b61f6b8e4d2a305ec437d6509155d21011dc739eabe1cbf6ec8a',
  'assets/maps/stonepass.tmj': '886b8369b31de2ddb0a160a7c98eae33b0bb4dcc57002c9b40ced3ca415038e1',
  'assets/maps/mirefen.tmj': 'a070cbbc89e823e1ec478397084c1b7c8a611d7d271d37b6e696fdbbc5518cb1',
};

const content = new Content(ROOT);
const ayir = sahneleriAyir(oku('data/scenes.json'));

// Deneme haritalari ("deneme": true, bolum 48) da kapali; burada sayilmaz
const oyunKapali = [...ayir.kapali].filter((id) => !ayir.tum.find((s) => s.id === id)?.deneme);
ok('2.1 dort oyun sahnesi kapali, acik liste onlarsiz', oyunKapali.length === 4
  && ['homestead', 'darkwood', 'stonepass', 'mirefen'].every((id) => ayir.kapali.has(id))
  && !ayir.acik.some((s) => ayir.kapali.has(s.id)) && ayir.tum.length === ayir.acik.length + ayir.kapali.size, oyunKapali.join(', '));

ok('2.2 varsayilan sahne kapali olamaz',
  sahneleriAyir({ scenes: [{ id: 'a', default: true, kapali: true }] }).hatalar
    .some((h) => h.includes('varsayılan sahne "a" kapalı')));

ok('2.3 Content yalniz acik sahneleri listeler, kapalinin adi bulunur',
  !content.sceneList.some((s) => s.kapali) && content.scenes.homestead?.name === 'Çayır Arazileri'
  && [...content.kapaliOzellikler].join() === 'fish_spot_swamp,mob_bat,mob_spider,mob_bear,ore_crystal,cave_mushroom,fish_spot_cave');

/* 2.4: tek sahneli dunya, portal kapali sahneye bakiyor */
{
  let uyariSayisi = 0, atti = false;
  const eskiWarn = console.warn, eskiLog = console.log;
  console.warn = () => { uyariSayisi++; };
  console.log = () => {};
  try {
    const dunya = {
      content: { kapaliSahneler: new Set(['darkwood']) },
      scenes: new Map([['meadowbrook', { id: 'meadowbrook', map: { portals: [{ name: 'to_dark', to: 'darkwood' }] } }]]),
    };
    validatePortals(dunya);
  } catch { atti = true; }
  console.warn = eskiWarn; console.log = eskiLog;
  ok('2.4 kapali sahneye gecit sessizce atlanir', uyariSayisi === 0 && !atti);
}

/* 2.5-2.7: gecici veritabani (mutlak yol: sema yine proje kokunden okunur) */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-kapali-'));
  const eskiLog = console.log;
  console.log = () => {};
  const db = openDatabase(path.join(tmp, 'test.sqlite'), ROOT);
  console.log = eskiLog;
  try {
    const T0 = 1_800_000_000_000, R0 = T0 + 10 * GUN, D0 = T0 - 2 * GUN;
    syncPlotDefs('homestead', [
      { key: 'p1', tileX: 1, tileY: 1, w: 4, h: 4 },
      { key: 'p2', tileX: 8, tileY: 1, w: 4, h: 4 },
    ]);
    db.prepare("UPDATE plots SET rent_paid_until = ?, derelict_since = ? WHERE plot_key = 'p1'").run(R0, D0);

    const kapaliIcerik = { sceneListTum: [{ id: 'homestead' }], kapaliSahneler: new Set(['homestead']) };
    const acikIcerik = { sceneListTum: [{ id: 'homestead' }], kapaliSahneler: new Set() };

    const ilk = kapaliSaatleriniIsle(kapaliIcerik, T0);
    const ikinci = kapaliSaatleriniIsle(kapaliIcerik, T0 + GUN);
    ok('2.5 kapanis damgasi bir kez vurulur', ilk.damgalanan.includes('homestead') && ikinci.damgalanan.length === 0
      && getWorldState('kapali_since:homestead') === T0);

    // 2.6: homestead ACIK, now = T0 + 5 gun
    const acilis = kapaliSaatleriniIsle(acikIcerik, T0 + 5 * GUN);
    const satir = db.prepare("SELECT * FROM plots WHERE plot_key = 'p1'").get();
    const bosSatir = db.prepare("SELECT * FROM plots WHERE plot_key = 'p2'").get();
    ok('2.6 acilinca kira ve yikinti saati kapali sure kadar ileri, NULL NULL kalir',
      satir.rent_paid_until === R0 + 5 * GUN && satir.derelict_since === D0 + 5 * GUN
      && bosSatir.rent_paid_until === null && bosSatir.derelict_since === null
      && acilis.telafi.length === 1 && acilis.telafi[0].ms === 5 * GUN);

    const ucuncu = kapaliSaatleriniIsle(acikIcerik, T0 + 9 * GUN);
    const satir2 = db.prepare("SELECT * FROM plots WHERE plot_key = 'p1'").get();
    ok('2.7 telafi bir kez: damga silinir, tekrar kosunca degisiklik yok',
      getWorldState('kapali_since:homestead') === null && ucuncu.telafi.length === 0
      && satir2.rent_paid_until === R0 + 5 * GUN);
  } finally {
    closeDatabase();
  }
}

/* 2.8: arazi yoksa tapu masasi kapali der */
{
  const gonderilen = [];
  const oyuncu = { dialog: {}, session: { send: (type, p) => gonderilen.push({ type, p }) } };
  const dunya = { scenes: new Map(), content: { plots: {} } };
  const don = openLandOffice(dunya, null, oyuncu, null);
  ok('2.8 arazi yoksa tapu masasi "kapali" der, panel acmaz',
    don === true && gonderilen.length === 1 && gonderilen[0].type === S2C.TOAST
    && gonderilen[0].p.text === 'Arazi bölgesi şimdilik kapalı.' && oyuncu.dialog === null);
}

const panelKaynagi = fs.readFileSync(path.join(ROOT, 'client/js/ui/panels.js'), 'utf8');
ok('2.9 dunya haritasi kapali bolgeyi saymaz', panelKaynagi.includes('.kapali'));

ok('2.10 kapali haritalar degismedi (altin ozet)',
  Object.entries(ALTIN).every(([rel, h]) => sha256(rel) === h));

ok('2.11 kapaliOzellikler bilinen spawn turleri', [...ayir.ozellik].every((k) => content.spawnKinds.has(k)));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
