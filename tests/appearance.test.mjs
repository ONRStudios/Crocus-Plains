/**
 * BLOK C1 - karakter olusturma testi (sunucu gerekmez).
 *
 * BLOK C: "Ten rengi: 6-9 secenek, aciktan koyuya."
 * KARAR (2026-08-28): ten rengi TAMAMEN KOZMETIK - hicbir pasif ve hicbir
 * fraksiyon (Pact) buna baglanmaz. Pasifler ileride BURC'lardan gelecek.
 * Bu test o karari koda BAGLAR: birisi tonlara bonus eklerse test kalir.
 *
 * Ayrica BLOK L #31 (isim kutusuna "e", "t" yazilamiyordu) icin regresyon.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SKIN_TONES, HAIR_STYLES, APPEARANCE_OPTIONS, DEFAULT_APPEARANCE, LAYER_ORDER,
  sanitizeAppearance, resolveLayers, appearanceLabel,
} from '../shared/paperdoll.js';
import { Input } from '../client/js/input.js';

/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHARS = path.join(ROOT, 'assets', 'sprites', 'characters');

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/** PNG basligindan olcu oku (IHDR: 16. bayttan itibaren). */
function pngSize(abs) {
  const b = fs.readFileSync(abs);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG degil: ' + abs);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

console.log('=== BLOK C1 - KARAKTER OLUSTURMA ===\n');

/* --- 1) Ten rengi sayisi -------------------------------------------------- */
ok('1. Ten rengi 6-9 arasinda',
  SKIN_TONES.length >= 6 && SKIN_TONES.length <= 9,
  `${SKIN_TONES.length} ton: ${SKIN_TONES.map((t) => t.label).join(', ')}`);

ok('2. Her tonun okunabilir bir adi var',
  SKIN_TONES.every((t) => typeof t.label === 'string' && t.label.length > 1),
  SKIN_TONES.map((t) => `${t.id}=${t.label}`).join(', '));

/* --- 2) Ton = SADECE gorunum (kozmetik karari) ---------------------------- */
const yasakli = ['bonus', 'passive', 'pasif', 'pact', 'stats', 'stat', 'faction', 'buff'];
const kirli = SKIN_TONES.flatMap((t) => Object.keys(t).filter((k) => yasakli.includes(k.toLowerCase())));
ok('3. Ten rengine PASIF/PACT baglanmamis (kozmetik)',
  kirli.length === 0 && SKIN_TONES.every((t) => Object.keys(t).every((k) => k === 'id' || k === 'label')),
  kirli.length ? `bulunan alanlar: ${kirli.join(', ')}` : 'sadece id + label');

/* --- 3) PNG'ler diskte, ayni izgarada ------------------------------------- */
const eksik = SKIN_TONES.concat(HAIR_STYLES)
  .filter((t) => !fs.existsSync(path.join(CHARS, `${t.id}.png`)))
  .map((t) => t.id);
ok('4. Her ten/sac secenegi icin PNG diskte var', eksik.length === 0, eksik.join(', '));

const olculer = SKIN_TONES.filter((t) => !eksik.includes(t.id))
  .map((t) => ({ id: t.id, ...pngSize(path.join(CHARS, `${t.id}.png`)) }));
const kareler = [...new Set(olculer.map((o) => `${o.w / 4}x${o.h / 4}`))];
ok('5. Butun ten PNG\'leri ayni hucre olcusunde (paperdoll ust uste binmeli)',
  kareler.length === 1, kareler.join(', '));

/* --- 4) Eski karakterler bozulmadi ---------------------------------------- */
// Veritabanindaki karakterler ve data/npcs.json bu adlari kullaniyor.
const eskiler = ['base_light', 'base_tan', 'base_dark'];
ok('6. Eski ton adlari korundu (veritabanindaki karakterler bozulmaz)',
  eskiler.every((e) => APPEARANCE_OPTIONS.base.includes(e)), eskiler.join(', '));

/* --- 5) Istemciden gelen gorunume guvenilmiyor ---------------------------- */
const uydurma = sanitizeAppearance({ base: 'base_altin', hair: '../../etc/passwd', pact: 'kirmizi' });
ok('7. ANTI-CHEAT: uydurma gorunum varsayilana dusuruluyor',
  uydurma.base === DEFAULT_APPEARANCE.base && uydurma.hair === DEFAULT_APPEARANCE.hair && uydurma.pact === undefined,
  JSON.stringify(uydurma));

const gecerli = sanitizeAppearance({ base: 'base_ebony', hair: 'hair_long_blonde' });
ok('8. Yeni tonlar kabul ediliyor',
  gecerli.base === 'base_ebony' && gecerli.hair === 'hair_long_blonde', JSON.stringify(gecerli));

ok('9. Varsayilan gorunum secenek listesinde',
  APPEARANCE_OPTIONS.base.includes(DEFAULT_APPEARANCE.base) &&
  APPEARANCE_OPTIONS.hair.includes(DEFAULT_APPEARANCE.hair),
  `${appearanceLabel(DEFAULT_APPEARANCE.base)} / ${appearanceLabel(DEFAULT_APPEARANCE.hair)}`);

/* --- 6) Katman sirasi: ten en altta, baslik saci gizler ------------------- */
/* K1: sirt esyasi gogus ve elden SONRA, sac/basliktan ONCE (asagi bakista govdenin arkasinda
 * kirpilir, yukari bakista govdenin ustunde, sacin altinda gorunur). */
const K1 = ['base', 'legs', 'feet', 'chest', 'neck', 'hands', 'back', 'head', 'offhand', 'mainhand'];
const katmanlar = resolveLayers({ base: 'base_olive', hair: 'hair_short_black' }, {
  chest: { paperdoll: 'shirt_red' }, legs: { paperdoll: 'pants_wool' }, back: { paperdoll: 'back_pouch_small' },
});
ok('10. Ten en alt katman, giysiler ustune biniyor, sirt gogusten sonra sactan once (K1)',
  katmanlar.join() === 'base_olive,pants_wool,shirt_red,back_pouch_small,hair_short_black' && LAYER_ORDER.join() === K1.join(),
  `${katmanlar.join(' -> ')} | LAYER_ORDER ${LAYER_ORDER.join(',')}`);

const baslikli = resolveLayers({ base: 'base_light', hair: 'hair_short_black' }, {
  head: { paperdoll: 'hat_linen' },
});
ok('11. Baslik takilinca sac cizilmiyor',
  baslikli.includes('hat_linen') && !baslikli.includes('hair_short_black'), baslikli.join(' -> '));

/* Bas esyasi kurali: migfer saci ORTER, sapka/kep sacin USTUNE oturur (items.json "sacUstu").
 * Tanimlar items.json'dan: sunucu ayni tanimi resolveLayers'a verir. */
const ESYALAR = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'items.json'), 'utf8')).items.map((e) => [e.id, e]));
const a = { base: 'base_light', hair: 'hair_long_blonde' };
const helmDef = ESYALAR.helm_iron, hatDef = ESYALAR.hat_linen, capDef = ESYALAR.cap_leather;
const migferli = resolveLayers(a, { head: helmDef });
ok('5.5 migferle sac cizilmez',
  !migferli.includes(a.hair) && migferli.includes('head_helm_iron'), migferli.join(' -> '));
const sapkali = resolveLayers(a, { head: hatDef }), kepli = resolveLayers(a, { head: capDef });
const sacAltta = (l, baslik) => l.indexOf(a.hair) >= 0 && l.indexOf(a.hair) < l.indexOf(baslik);
ok('5.6 sapkada once sac sonra sapka',
  sacAltta(sapkali, 'head_hat_linen') && sacAltta(kepli, 'head_cap_leather'),
  `${sapkali.join(' -> ')} | ${kepli.join(' -> ')}`);

/* Tam kusam (items.json tanimlari, her yuva dolu): K1 sirasi; yuzuk hic cizilmez. */
const tam = {
  head: hatDef, chest: ESYALAR.shirt_red, legs: ESYALAR.pants_wool, feet: ESYALAR.boots_leather,
  neck: ESYALAR.amulet_herb, hands: ESYALAR.gloves_leather, back: ESYALAR.backpack_leather,
  offhand: ESYALAR.shield_wood, mainhand: ESYALAR.sword_iron, ring: { ...ESYALAR.ring_copper, paperdoll: 'ring_copper' },
};
const tamKatman = resolveLayers(a, tam);
const beklenenSira = [a.base, 'pants_wool', 'boots_leather', 'shirt_red', 'neck_amulet_herb', 'hands_gloves_leather',
  'back_backpack_leather', a.hair, 'head_hat_linen', 'off_shield_wood', 'held_sword'];
ok('6.2 sira: base<legs<feet<chest<neck<hands<back<sac<offhand<mainhand',
  tamKatman.join() === beklenenSira.join() && !tamKatman.includes('ring_copper'), tamKatman.join(' -> '));

/* Sadak (ok) yan el yuvasindadir ama adi back_ ile basladigi icin sirt sirasina konur. */
const sadakli = resolveLayers(a, { back: ESYALAR.backpack_leather, offhand: ESYALAR.arrow_wood, mainhand: ESYALAR.bow_simple });
const demirSadak = resolveLayers(a, { offhand: ESYALAR.arrow_iron, mainhand: ESYALAR.bow_simple });
ok('6.3 sadak offhand yuvasinda ama sirt sirasinda',
  ESYALAR.arrow_wood.equip === 'offhand' && ESYALAR.arrow_iron.equip === 'offhand'
  && sadakli.join() === [a.base, 'back_backpack_leather', 'back_quiver_wood', a.hair, 'held_bow'].join()
  && demirSadak.join() === [a.base, 'back_quiver_iron', a.hair, 'held_bow'].join(),
  `${sadakli.join(' -> ')} | ${demirSadak.join(' -> ')}`);

/* --- 7) BLOK L #31: isim kutusuna harf yazilabiliyor ---------------------- */
ok('12. Yazi alanina giden tuslari oyun YUTMUYOR (isim kutusu hatasi)',
  Input.isTextTarget({ tagName: 'INPUT' }) === true &&
  Input.isTextTarget({ tagName: 'TEXTAREA' }) === true &&
  Input.isTextTarget({ isContentEditable: true }) === true,
  'INPUT / TEXTAREA / contenteditable');

ok('13. Tuvale gelen tuslar oyuna gidiyor (hareket bozulmadi)',
  Input.isTextTarget({ tagName: 'CANVAS' }) === false && Input.isTextTarget(null) === false);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
