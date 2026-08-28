/**
 * BLOK C3 - ihtiyac sistemi ve etkiler (sunucu gerekmez).
 *
 * BLOK C - IHTIYAC SISTEMI:
 *   "Hunger/Energy belli esigin altina inince statlar duser."
 *   "Yemek bunlari doldurur, bazilari gecici buff verir."
 *   "Alkol: farkli buff/debuff dengesi."
 *
 * Esikler ve cezalar KODDA DEGIL data/effects.json icinde - bu test onu da
 * dogrular: dengeyi degistirmek icin kod degil veri duzenlenir.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyEffect, removeEffect, tickEffects, syncEffects, hungerTierFor } from '../server/game/effects.js';
import { derivedStats } from '../shared/stats.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const EFFECTS_FILE = readData('effects.json');
const ITEMS = readData('items.json').items;

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/** Sunucunun Content nesnesinin bu testin ihtiyac duydugu kadari. */
const byId = Object.fromEntries(EFFECTS_FILE.effects.map((e) => [e.id, e]));
const content = {
  effect: (id) => byId[id] || null,
  hungerTiers: [...EFFECTS_FILE.hungerTiers].sort((a, b) => a.below - b.below),
};

/** Player'in effects.js tarafindan kullanilan kadari. */
function sahteOyuncu(hunger = 100) {
  return {
    hunger,
    timedEffects: [],
    effects: [],
    toastlar: [],
    session: { send(_t, m) { this.dis.toastlar.push(m.text); } },
    refreshVitals() { this.stats = derivedStats({ effects: this.effects }); return this.stats; },
  };
}
const oyuncuYap = (hunger) => {
  const p = sahteOyuncu(hunger);
  p.session.dis = p;
  p.refreshVitals();
  return p;
};

console.log('=== BLOK C3 - IHTIYAC SISTEMI VE ETKILER ===\n');

/* --- 1) Aclik esikleri ---------------------------------------------------- */
ok('1. Karni tok karakterde aclik etkisi yok', hungerTierFor(content, 100) === null);
ok('2. Esik altina inince "Ac" basliyor', hungerTierFor(content, 50)?.id === 'hungry',
  hungerTierFor(content, 50)?.name);
ok('3. Daha da acikinca daha agir ceza', hungerTierFor(content, 20)?.id === 'very_hungry');
ok('4. Aclıktan bitkin en agiri', hungerTierFor(content, 3)?.id === 'starving');

ok('5. Esikler KODDA degil, data/effects.json icinde',
  Array.isArray(EFFECTS_FILE.hungerTiers) && EFFECTS_FILE.hungerTiers.length >= 2,
  EFFECTS_FILE.hungerTiers.map((t) => `<${t.below} -> ${t.effect}`).join(', '));

/* --- 2) Aclik STATLARI DUSURUYOR ------------------------------------------ */
const ac = oyuncuYap(20);
syncEffects(ac, content);
ok('6. Ac karakterin statlari dustu',
  ac.stats.gatherSpeed < 0 && ac.stats.moveSpeed < 0,
  `toplama %${ac.stats.gatherSpeed}, hiz %${ac.stats.moveSpeed}`);

const bitkin = oyuncuYap(2);
syncEffects(bitkin, content);
ok('7. Daha ac olan DAHA COK ceza aliyor',
  bitkin.stats.gatherSpeed < ac.stats.gatherSpeed && bitkin.stats.maxStamina < ac.stats.maxStamina,
  `toplama %${bitkin.stats.gatherSpeed}, takat ${bitkin.stats.maxStamina}`);

const tok = oyuncuYap(100);
syncEffects(tok, content);
ok('8. Tok karakterde ceza yok', tok.stats.gatherSpeed === 0 && tok.effects.length === 0);

/* --- 3) Yemek yiyince ceza kalkiyor --------------------------------------- */
const doyan = oyuncuYap(20);
syncEffects(doyan, content);
const cezaliHiz = doyan.stats.moveSpeed;
doyan.hunger = 95;                       // yemek yedi
tickEffects(doyan, content);
ok('9. Karni doyunca ceza kendiliginden kalkiyor',
  cezaliHiz < 0 && doyan.stats.moveSpeed === 0 && !doyan.effects.some((e) => e.source === 'hunger'),
  `%${cezaliHiz} -> %${doyan.stats.moveSpeed}`);

/* --- 4) Yemek buff'i ------------------------------------------------------ */
const yiyen = oyuncuYap(100);
applyEffect(yiyen, content, 'gather_speed');
ok('10. Yemek buff\'i statlara giriyor', yiyen.stats.gatherSpeed > 0, `toplama %${yiyen.stats.gatherSpeed}`);
ok('11. Buff karakter penceresi listesine dusuyor',
  yiyen.effects.some((e) => e.id === 'gather_speed' && e.endsAt > Date.now()));

// Suresi dolunca gitmeli
yiyen.timedEffects[0].endsAt = Date.now() - 1;
tickEffects(yiyen, content);
ok('12. Suresi dolan buff kendiliginden dusuyor',
  yiyen.effects.length === 0 && yiyen.stats.gatherSpeed === 0);

/* --- 5) Ayni buff tekrar: sure TAZELENIYOR -------------------------------- */
const tekrar = oyuncuYap(100);
applyEffect(tekrar, content, 'gather_speed', 5000);
const ilkBitis = tekrar.timedEffects[0].endsAt;
applyEffect(tekrar, content, 'gather_speed', 60000);
ok('13. Ayni buff tekrar gelince suresi uzuyor, ikiye katlanmiyor',
  tekrar.timedEffects.length === 1 && tekrar.timedEffects[0].endsAt > ilkBitis,
  `${tekrar.timedEffects.length} etki`);

/* --- 6) ALKOL: farkli buff/debuff dengesi --------------------------------- */
const icen = oyuncuYap(100);
applyEffect(icen, content, 'tipsy');
const birinci = icen.effects[0];
ok('14. Ilk bira: cakirkeyif (buff)', birinci.id === 'tipsy' && birinci.kind === 'buff',
  `${birinci.name} - zirh +${birinci.stats.armor}, kalite ${birinci.stats.craftQuality}`);

applyEffect(icen, content, 'tipsy');
const ikinci = icen.effects[0];
ok('15. Ikinci bira: sarhos (debuff) - alkolun iki yuzu',
  icen.effects.length === 1 && ikinci.id === 'drunk' && ikinci.kind === 'debuff',
  `${ikinci.name} - hiz %${ikinci.stats.moveSpeed}, kalite %${ikinci.stats.craftQuality}`);
ok('16. Sarhosun zirhi artiyor ama isi bozuluyor',
  icen.stats.armor > 0 && icen.stats.craftQuality < 0 && icen.stats.gatherSpeed < 0,
  `zirh ${icen.stats.armor}, kalite %${icen.stats.craftQuality}`);

removeEffect(icen, content, 'drunk');
ok('17. Etki zorla kaldirilabiliyor (ayilma)', icen.effects.length === 0 && icen.stats.armor === 0);

/* --- 7) Veri butunlugu ---------------------------------------------------- */
const buffluYemekler = ITEMS.filter((i) => i.buff?.id);
const tanimsiz = buffluYemekler.filter((i) => !byId[i.buff.id]).map((i) => `${i.id} -> ${i.buff.id}`);
ok('18. Buff veren her yiyecegin etkisi tanimli', tanimsiz.length === 0,
  tanimsiz.length ? tanimsiz.join(', ') : buffluYemekler.map((i) => i.name).join(', '));

const alkol = ITEMS.filter((i) => (i.tags || []).includes('alcohol'));
ok('19. Oyunda en az bir alkollu icecek var', alkol.length > 0, alkol.map((i) => i.name).join(', '));

ok('20. Aclik etkileri hep debuff, yemek etkileri buff',
  EFFECTS_FILE.hungerTiers.every((t) => byId[t.effect].kind === 'debuff') &&
  byId.well_fed.kind === 'buff');

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
