/**
 * KARANLIK IC MEKAN: karanlik sahnede hep gece sayilir, karartmanin rengi sabittir, "disari" acik dunyadaki yeri soyler.
 * Sunucu gerekmez: gercek World ve gercek kod; magara sahnesi yok, karanlik sahne bellekte kurulur.
 */
import './_sahte-dom.mjs';
import fs from 'node:fs';
import path from 'node:path';

import { Content } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { Scene } from '../server/game/scene.js';
import { Mob, Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { icMekanDogrula, disariNoktasi } from '../server/game/icMekan.js';

const { ClientWorld } = await import('../client/js/world.js');
const { Panels } = await import('../client/js/ui/panels.js');
const { Data } = await import('../client/js/assets.js');

const ROOT = path.resolve(import.meta.dirname, '..');
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const { log } = console;
const sessiz = (is) => { console.log = () => {}; try { return is(); } finally { console.log = log; } };
const content = sessiz(() => new Content(ROOT)), w = sessiz(() => new World(content, ROOT, {}).load());
console.log('=== KARANLIK IC MEKAN ===\n');

const ova = w.defaultScene(), TINT = [6, 7, 12];
/** Ovanin haritasiyla kurulan sahne; saat acilista gunduzdur. */
const kur = (ek) => sessiz(() => new Scene({ ...ova.def, id: 'deneme_ic', name: 'Deneme', ...ek }, ova.map, content, w));
const karanlik = () => kur({ karanlik: true, indoorLight: 0.06, tint: TINT });
const acik = () => kur({ indoorLight: 0.82 });

function oyuncu(s) {
  const session = { sceneId: s.id, send() {}, sendRaw() {} };
  const p = new Player({ session, inventory: new Inventory(content), skills: new Skills(content), appearance: {},
    character: { id: 1, name: 'Karanlik', scene_id: s.id, x: s.startPoint.x, y: s.startPoint.y, coins: 0, hp: 100 } });
  return s.addPlayer(p);
}

/* --- 2.1 saat --- */
{
  const k = karanlik(), a = acik();
  ok('2.1a Karanlik sahnede gun ortasinda isNight true, faz gercek faz', k.phaseId() === 'day' && k.isNight() === true, `${k.phaseId()} ${k.isNight()}`);
  ok('2.1b Karanlik olmayan sahnede ikisi de eskisi gibi', a.phaseId() === 'day' && a.isNight() === false);
  a.timeOfDay = k.timeOfDay = 0.75;
  ok('2.1c Gece ikisinde de gece', a.phaseId() === 'night' && a.isNight() && k.phaseId() === 'night' && k.isNight(), a.phaseId());
  ok('2.1d netInfo: tint yalniz tanimda varsa; faz ve saat gercek', JSON.stringify(karanlik().netInfo().tint) === '[6,7,12]' && !('tint' in acik().netInfo())
    && karanlik().netInfo().phase === 'day' && karanlik().netInfo().light === 0.06);
}

/* --- 2.2 gunduz gece kurallari --- */
{
  const dene = (s) => { const p = oyuncu(s); s.lights = []; s.entitiesNear = () => [p]; s._refreshDarkness(p, 1000); return p; };
  const k = karanlik(), p = dene(k), a = acik(), q = dene(a);
  ok('2.2a Karanlik sahnede gunduz isiksiz oyuncu karanliktadir', p.inDark === true && q.inDark === false, `${p.inDark} / ${q.inDark}`);
  p.inventory.add('torch', 1); p.inventory.equipFromSlot(p.inventory.slots.findIndex((s) => s?.item === 'torch'));
  k._tickTorch(p, 50); p.darkCheckAt = 0; k._refreshDarkness(p, 2000);
  ok('2.2b Yanan mesaleyle degildir', k.lightRadiusOf(p) > 0 && p.inDark === false, `${k.lightRadiusOf(p)} px`);

  const gece = (s) => s.nightSpawns.filter((r) => r.tur === 'node' && r.id && s.entities.has(r.id)).length;
  const toplam = k.nightSpawns.filter((r) => r.tur === 'node').length;
  ok('2.2c nightOnly dugum gunduz vardir', toplam > 0 && gece(karanlik()) === toplam && gece(acik()) === 0, `${gece(karanlik())}/${toplam}`);

  const balcik = (s) => {
    const o = oyuncu(s), m = s.addEntity(new Mob(content.mobs.mob_slime, o.x + 24, o.y));
    m.nextThinkAt = 0; s.uyanik = new Set([m.chunkKey]); s.goruyor = () => true;
    s._tickMobs(50, Date.now(), [m]);
    return m;
  };
  const x = balcik(karanlik()), y = balcik(acik());
  ok('2.2d nightBuff li canli gunduz de saldirgandir', x.ai === 'chase' && y.ai !== 'chase' && x.maxHp > y.maxHp, `${x.ai} ${x.maxHp} / ${y.ai} ${y.maxHp}`);
}

/* --- 2.3 acilis dogrulamasi --- */
{
  const hata = (ek) => {
    const sahne = { id: 'ic_deneme', def: { id: 'ic_deneme', indoorLight: 0.06, ...ek }, indoor: true, map: ova.map };
    try { icMekanDogrula({ scenes: new Map([...w.scenes, ['ic_deneme', sahne]]) }); return ''; } catch (e) { return e.message; }
  };
  const giris = ova.map.entries[0].name, dukkan = [...w.scenes.values()].find((s) => s.indoor).id;
  ok('2.3a Saglam tanim hatasiz', hata({ karanlik: true, tint: TINT, disari: { sahne: ova.id, giris } }) === '');
  for (const [ad, d] of [['sahne yazilmamis', { giris }], ['olmayan sahne', { sahne: 'yok_boyle', giris }], ['kapali sahne', { sahne: 'darkwood', giris }], ['ic mekan', { sahne: dukkan, giris }]]) {
    const m = hata({ disari: d });
    ok(`2.3b disari.sahne ${ad}: hata sahneyi, alani ve ne yazilacagini soyler`, /ic_deneme/.test(m) && /disari\.sahne/.test(m) && /açık bir dış sahne/.test(m), m);
  }
  const g = hata({ disari: { sahne: ova.id, giris: 'yok_giris' } });
  ok('2.3c disari.giris haritada yok', /ic_deneme/.test(g) && /disari\.giris/.test(g) && /yok_giris/.test(g) && /giriş noktasının adını yazın/.test(g), g);
  const l = hata({ karanlik: true, tint: TINT, indoorLight: undefined });
  ok('2.3d karanlik var, indoorLight yok', /ic_deneme/.test(l) && /"indoorLight"/.test(l) && /0\.06/.test(l), l);
  for (const tint of [undefined, [6, 7], [6, 7, 256], [6, 7.5, 12], [-1, 0, 0], '6,7,12']) {
    const m = hata({ karanlik: true, tint });
    ok(`2.3e karanlik var, tint bozuk: ${JSON.stringify(tint)}`, /ic_deneme/.test(m) && /"tint"/.test(m) && /\[6, 7, 12\]/.test(m), m);
  }
  for (const karanlik of ['evet', 1, 'false', null]) {
    const m = hata({ karanlik, tint: TINT });
    ok(`2.3i karanlik true ya da false olmali: ${JSON.stringify(karanlik)}`, /ic_deneme/.test(m) && /"karanlik"/.test(m) && /true ya da false/.test(m), m);
  }
  const r = hata({ tint: [6, 7, 256] });
  ok('2.3j tint karanlik olmayan sahnede de sinanir', /ic_deneme/.test(r) && /"tint"/.test(r) && /\[6, 7, 12\]/.test(r), r);
  ok('2.3k karanlik false ya da yok, tint saglam: hata yok', hata({ karanlik: false, tint: TINT }) === '' && hata({ tint: TINT }) === '' && hata({}) === '');
  let depo = ''; try { icMekanDogrula(w); } catch (e) { depo = e.message; }
  ok('2.3f Depodaki data/scenes.json hatasiz gecer', depo === '', depo);
  const bozuk = Object.assign(Object.create(content), { sceneList: content.sceneList.map((s) => (s.id === dukkan ? { ...s, karanlik: true } : s)) });
  let acilis = ''; try { sessiz(() => new World(bozuk, ROOT, {}).load()); } catch (e) { acilis = e.message; }
  ok('2.3g Bozuk tanimda sunucu acilmaz (World.load)', acilis.includes(dukkan) && /tint/.test(acilis), acilis);
  const n = disariNoktasi(w, { def: { disari: { sahne: ova.id, giris } } });
  ok('2.3h disariNoktasi: sahne ve nokta; disari yoksa null', n.scene === ova && n.x === ova.map.entries[0].x && n.y === ova.map.entries[0].y
    && disariNoktasi(w, ova) === null && disariNoktasi(w, {}) === null && disariNoktasi(null, { def: { disari: { sahne: ova.id, giris } } }) === null);
}

/* --- 2.5 istemci rengi --- */
{
  Data.dayPhases = content.dayPhases;
  const C = new ClientWorld(); C.setMap = () => {}; C.timeOfDay = 0.15;
  const saat = JSON.stringify(C.currentTint());
  const metin = /async function loadScene[\s\S]*?\n}/.exec(fs.readFileSync(path.join(ROOT, 'client/js/main.js'), 'utf8').replaceAll('\r', ''))[0];
  const loadScene = new Function('world', 'haritaOnbellek', 'renderer', 'net', 'applySceneTime', `let yuklemeSirasi = 0;\n${metin}\nreturn loadScene;`)(
    C, { getir: async () => ({ map: {}, tilemap: {} }) }, { setTilemap() {} }, { serverTimeOffset: 0 }, () => {});
  const git = (s) => loadScene({ ...s.netInfo(), timeOfDay: 0.15 });
  await git(karanlik());
  ok('2.5a tint varken o renk', JSON.stringify(C.currentTint()) === '[6,7,12]', JSON.stringify(C.currentTint()));
  await git(acik());
  ok('2.5b Sahne degisince temizlenir, gunun saatinin rengi', JSON.stringify(C.currentTint()) === saat && C.tint === null, saat);
}

/* --- 2.6 dunya haritasi isareti --- */
{
  const eski = [Data.worldMap, Data.scenes];
  Data.worldMap = { regions: { meadowbrook: { x: 1, y: 1 } } };
  Data.scenes = { meadowbrook: {}, kat2: { disari: { sahne: 'meadowbrook', giris: 'g' } }, kat3: {}, kapali: { kapali: true }, kat4: { disari: { sahne: 'kapali', giris: 'g' } } };
  const bolge = (sceneId) => Panels.prototype._worldRegionId.call({ world: { sceneId, map: { portals: [{ to: 'kat1' }, { to: 'kat3' }] } } });
  ok('2.6a Gecitleri dis sahneye gitmeyen kat disari.sahne de isaretlenir', bolge('kat2') === 'meadowbrook', `${bolge('kat2')}`);
  ok('2.6b disari yoksa ve gecit de gitmiyorsa isaret yok', bolge('kat3') === null && bolge('kat4') === null);
  [Data.worldMap, Data.scenes] = eski;
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
