/**
 * ICERIK ERISILEBILIRLIGI  (BLOK V)
 *
 * TEK SORU: "Oyunda duran bir esya, bir yoldan gercekten ELE GECIYOR MU?"
 *
 * Neden ayri bir test: bu proje icerigi VERIDEN kuruyor, kod degismeden yeni
 * esya ekleniyor. Guzel tarafi hizli olmasi; kotu tarafi bir esyanin hicbir
 * tarife, hicbir ganimete, hicbir dukkana baglanmadan orada oylece
 * durabilmesi. Oyuncuya gorunur - envanterde ikonu var, kutusunda statlari
 * var - ama ona ULASMANIN yolu yok.
 *
 * Boyle yedi esya birikmisti: cirak asasi, keten sapka, kirmizi/mavi gomlek,
 * deri eldiven, bakir yuzuk, deri pantolon. Uc tarif de olu duruyordu (yun,
 * patates, bal hicbir yerde uretilmiyordu). Uc ugras (agir zirh, cift el,
 * buyu) icerigi olmadigi icin ogrenilemiyordu.
 *
 * Test bir GRAFIK yuruyor: hammadde kaynaklarindan basla, tarifleri uygula,
 * yeni bir sey uretilemez olana kadar devam et. Sonunda hangi esyaya
 * ulasilamiyorsa onu soyler.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kapaliOzellik, acikSpawnTurleri } from './_kapali.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

const ITEMS = oku('items.json').items;
const RECIPES = oku('recipes.json').recipes;
const NODES = oku('resource_nodes.json').nodes;
const MOBS = oku('mobs.json').mobs;
const CROPS = oku('crops.json').crops;
const NPCS = oku('npcs.json').npcs;
const SKILLS = oku('skills.json').lines;

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== ICERIK ERISILEBILIRLIGI ===\n');

/* ==========================================================================
 * 1) ELE GECME GRAFIGI
 * ========================================================================== */

/**
 * BILINEN EKSIKLER - kapali bir liste.
 *
 * Buraya bir sey eklemek "bunu bilerek yapmadik" demektir ve SEBEBI yazilir.
 * Liste bos kalmasi gereken bir yer degil; sessizce buyumemesi gereken bir yer.
 */
const BILINEN_EKSIK = {
  // (bos) - buraya bir sey eklerken SEBEBINI de yaz.
};

const itemById = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const eldeVar = new Set();
const nereden = new Map();               // item -> ilk bulundugu kaynagin adi

const ekle = (id, kaynak) => {
  if (!id || !itemById[id]) return;
  if (!eldeVar.has(id)) { eldeVar.add(id); nereden.set(id, kaynak); }
};

// --- Dogadan: kaynak node'lari
for (const n of NODES) for (const y of n.yields || []) ekle(y.item, `node:${n.id}`);
// --- Avdan: canli ganimeti
for (const m of MOBS) for (const l of m.loot || []) ekle(l.item, `mob:${m.id}`);
// --- Idareden: NPC dukkanlari
for (const npc of NPCS) for (const s of npc.shop?.sells || []) ekle(s.item, `dukkan:${npc.id}`);

/* Ekinler tohuma bagli: tohumu ele gecmeyen ekin de ele gecmez. Bu yuzden
 * dongunun ICINDE degerlendiriliyorlar - tohum bir tarifle ya da dukkanla
 * gelebilir. */
let degisti = true, tur = 0;
while (degisti && tur < 50) {
  degisti = false; tur++;
  const once = eldeVar.size;

  for (const c of CROPS) {
    if (!eldeVar.has(c.seed)) continue;
    for (const y of c.yields || []) ekle(y.item, `ekin:${c.id}`);
  }
  for (const r of RECIPES) {
    if (!(r.inputs || []).every((i) => eldeVar.has(i.item))) continue;
    for (const o of r.outputs || []) ekle(o.item, `tarif:${r.id}`);
  }
  if (eldeVar.size !== once) degisti = true;
}

const ulasilmayan = ITEMS.map((i) => i.id).filter((id) => !eldeVar.has(id));
const beklenmedik = ulasilmayan.filter((id) => !BILINEN_EKSIK[id]);
const duzelmis = Object.keys(BILINEN_EKSIK).filter((id) => eldeVar.has(id));

ok('1. Her esya bir yoldan ele geciyor', beklenmedik.length === 0,
  beklenmedik.length
    ? `ULASILAMAYAN: ${beklenmedik.join(', ')}`
    : `${eldeVar.size}/${ITEMS.length} esya, ${tur} turda`);

/* Liste GERCEKTEN eksik olani anlatmali: duzeldiyse listeden dusmeli,
 * yoksa "bilinen eksik" etiketi zamanla yalana doner. */
ok('2. Bilinen eksikler listesi guncel', duzelmis.length === 0,
  duzelmis.length ? `artik ele geciyor, listeden cikar: ${duzelmis.join(', ')}`
    : (Object.keys(BILINEN_EKSIK).join(', ') || 'liste bos - bilerek birakilan eksik yok'));

/* TOPLAMA UGRASLARI: her birinin dunyada bir kaynagi olmali. Balikcilik tam
 * olarak bu yuzden oluydu - ugras vardi, olta vardi, ama oltayi atacak bir
 * yer yoktu. */
const nodeUgras = new Set(NODES.map((n) => n.skill));
const mobUgras = new Set(MOBS.flatMap((m) => (m.loot || []).map((l) => l.skill)).filter(Boolean));
const ekinUgras = new Set(CROPS.map((c) => c.skill));
const kaynakli = new Set([...nodeUgras, ...mobUgras, ...ekinUgras]);
const kaynaksiz = SKILLS.filter((s) => s.category === 'gathering' && !kaynakli.has(s.id));
ok('2b. Her TOPLAMA ugrasinin dunyada bir kaynagi var', kaynaksiz.length === 0,
  kaynaksiz.map((s) => s.id).join(', ') || [...kaynakli].join(', '));

/* ==========================================================================
 * 2) UGRASLAR: HER HATTIN ICERIGI VAR MI?
 *
 * Bir ugras menude gorunuyorsa, o ugrasla yapilacak/kusanilacak bir sey de
 * olmali. Uc hat (agir zirh, cift el, buyu) tam olarak bu yuzden bostu.
 * ========================================================================== */
console.log('\n--- ugras hatlari ---');

const uretim = new Set(RECIPES.map((r) => r.skill));
const bosUretim = SKILLS.filter((s) => s.category === 'crafting' && !uretim.has(s.id));
ok('3. Her uretim ugrasinin tarifi var', bosUretim.length === 0,
  bosUretim.map((s) => s.id).join(', ') || `${[...uretim].length} hat`);

/* Savas ugrasi: o ugrasa bagli, ELE GECEN bir silah olmali. */
const silahHatti = {};
for (const i of ITEMS) {
  if (!i.skill || !eldeVar.has(i.id)) continue;
  (silahHatti[i.skill] ||= []).push(i.id);
}
const silahsiz = SKILLS.filter((s) => ['one_handed', 'two_handed', 'archery', 'magic'].includes(s.id))
  .filter((s) => !(silahHatti[s.id] || []).length);
ok('4. Her savas ugrasinin ELE GECEN silahi var', silahsiz.length === 0,
  silahsiz.map((s) => s.id).join(', ')
  || Object.entries(silahHatti).map(([k, v]) => `${k}:${v.length}`).join(' '));

/* Zirh sinifi: her sinifin ele gecen parcasi olmali - yoksa o sinifin
 * ugrasi (dayak yiyerek kazanilir) hic ogrenilemez. */
const sinifParca = { light: [], medium: [], heavy: [] };
for (const i of ITEMS) {
  if (i.armorClass && eldeVar.has(i.id)) sinifParca[i.armorClass]?.push(i.id);
}
const bosSinif = Object.entries(sinifParca).filter(([, v]) => !v.length).map(([k]) => k);
ok('5. Her zirh sinifinin ELE GECEN parcasi var', bosSinif.length === 0,
  bosSinif.join(', ') || Object.entries(sinifParca).map(([k, v]) => `${k}:${v.length}`).join(' '));

/**
 * COGUNLUK KURALI: giydigin takimin sinifi COGUNLUKTUR (shared/armor.js).
 * Bir sinifi gercekten "giyebilmek" icin en az uc parca lazim - iki parcayla
 * esitlikte hafif kazanir ve oyuncu istedigi sinifi kuramaz.
 */
const azParca = Object.entries(sinifParca).filter(([, v]) => v.length < 3).map(([k, v]) => `${k}:${v.length}`);
ok('6. Her sinifta cogunluk kurulacak kadar parca var (>=3)', azParca.length === 0,
  azParca.join(', ') || 'uc sinif da uc parcadan fazla');

/* ==========================================================================
 * 3) AGIR ZIRHIN UC KADEMESI
 * ========================================================================== */
console.log('\n--- agir zirh kademeleri ---');

const SLOTLAR = ['head', 'chest', 'legs', 'feet', 'hands'];
const kademe = (ek) => Object.fromEntries(
  ITEMS.filter((i) => i.armorClass === 'heavy' && i.id.endsWith(`_${ek}`))
    .map((i) => [i.equip, i]));

const bakir = kademe('copper'), demir = kademe('iron'), celik = kademe('steel');
const eksikSlot = [];
for (const [ad, k] of [['bakir', bakir], ['demir', demir], ['celik', celik]]) {
  for (const s of SLOTLAR) if (!k[s]) eksikSlot.push(`${ad}/${s}`);
}
ok('7. Uc kademenin de bes slotu dolu', eksikSlot.length === 0,
  eksikSlot.join(', ') || 'bakir, demir, celik: 5/5');

const artan = SLOTLAR.every((s) => bakir[s].stats.armor < demir[s].stats.armor
  && demir[s].stats.armor < celik[s].stats.armor);
ok('8. Zirh degeri kademeyle ARTIYOR', artan,
  SLOTLAR.map((s) => `${bakir[s].stats.armor}<${demir[s].stats.armor}<${celik[s].stats.armor}`).join(' '));

const toplam = (k) => SLOTLAR.reduce((t, s) => t + k[s].stats.armor, 0);
const agirlik = (k) => SLOTLAR.reduce((t, s) => t + k[s].weight, 0);
/* Emilim 100/(100+zirh*6). Tam celik takim %70'in uzerine cikmamali:
 * gelen hasarin dortte birinden azini yemek "yenilmez" demektir. */
const emilim = (z) => 1 - 100 / (100 + z * 6);
ok('9. Tam celik takim bile hasari tamamen kesmiyor', emilim(toplam(celik)) < 0.75,
  `bakir %${(emilim(toplam(bakir)) * 100).toFixed(0)}, demir %${(emilim(toplam(demir)) * 100).toFixed(0)}, celik %${(emilim(toplam(celik)) * 100).toFixed(0)}`);

/* Agir zirhin BEDELI agirlik. Tasima kapasitesi 120 kg; takim bunun
 * altida birinden agir olmali ki "agir" lafi bir sey ifade etsin. */
ok('10. Agir zirh gercekten AGIR', agirlik(celik) > 15 && agirlik(celik) < 40,
  `celik takim ${agirlik(celik).toFixed(1)} kg`);

/* Ust kademe daha zor: her slotta gereken seviye de artmali. */
const tarifSeviye = Object.fromEntries(RECIPES.map((r) => [r.outputs?.[0]?.item, r.reqLevel ?? 1]));
const seviyeArtan = SLOTLAR.every((s) => tarifSeviye[bakir[s].id] < tarifSeviye[demir[s].id]
  && tarifSeviye[demir[s].id] < tarifSeviye[celik[s].id]);
ok('11. Ust kademe daha yuksek demircilik istiyor', seviyeArtan,
  SLOTLAR.map((s) => `${tarifSeviye[bakir[s].id]}<${tarifSeviye[demir[s].id]}<${tarifSeviye[celik[s].id]}`).join(' '));

/* ==========================================================================
 * 4) IKI ELLI SILAH VE OK
 * ========================================================================== */
console.log('\n--- iki elli silah ve ok ---');

const ikiElli = ITEMS.filter((i) => i.twoHanded);
ok('12. Iki elli silah var ve hepsi Cift El ugrasinda', ikiElli.length >= 1
  && ikiElli.every((i) => i.skill === 'two_handed'),
  ikiElli.map((i) => i.id).join(', '));

ok('13. Iki elli silahlarin hepsi SAG ele takiliyor',
  ikiElli.every((i) => i.equip === 'mainhand'));

/**
 * IKI ELLININ TAKASI: kalkani birakiyorsun, karsiliginda daha sert vuruyorsun.
 * Ayni kademedeki tek elli silahtan daha yuksek HASAR vermiyorsa hicbir
 * sebep kalmaz - vurus araligi zaten daha uzun.
 */
const tekElliHasar = { 1: 7, 2: 14, 3: 22 };   // bakir / demir / celik kilic
const zayif = ikiElli.filter((i) => i.stats.damage <= (tekElliHasar[i.tier] ?? 0));
ok('14. Iki elli, ayni kademedeki tek elliden sert vuruyor', zayif.length === 0,
  zayif.map((i) => i.id).join(', ')
  || ikiElli.map((i) => `${i.stats.damage} > ${tekElliHasar[i.tier]}`).join(', '));

const oklar = ITEMS.filter((i) => i.category === 'ammo');
ok('15. Oklarin hasari var (artik gercekten atiliyorlar)',
  oklar.length >= 2 && oklar.every((i) => i.stats?.damage > 0),
  oklar.map((i) => `${i.id}:${i.stats?.damage}`).join(', '));

ok('16. Ok sol ele takiliyor', oklar.every((i) => i.equip === 'offhand'));

/* Sunucu okun harcandigini gercekten yaziyor mu? Veride hasar olup kodda
 * tuketim olmasaydi ok yine olu bir esya olurdu. */
const actionsSrc = fs.readFileSync(`${ROOT}/server/game/actions.js`, 'utf8');
const invSrc = fs.readFileSync(`${ROOT}/server/game/inventory.js`, 'utf8');
ok('17. Yay her atista bir ok harciyor',
  actionsSrc.includes("if (!player.inventory.consumeAmmo()) return fail(player, ERR.NO_AMMO);")
  && invSrc.includes('consumeAmmo()'));

/* Okun hasari SADECE yayla sayilmali - elinde ok tutan kilicli oyuncunun
 * kilici sertlesmemeli. */
const statsSrc = fs.readFileSync(`${ROOT}/shared/stats.js`, 'utf8');
ok('18. Okun hasari sadece yayla sayiliyor',
  statsSrc.includes("offhand?.category === 'ammo'") && statsSrc.includes('okculuk ? 0 : cephaneHasari'));

/* Iki elli silahin sol eli kapatmasi da KODDA olmali - veride bir bayrak
 * olup kodda karsiligi olmasaydi pala + kalkan tasinabilirdi. */
ok('19. Iki elli silah sol eli kapatiyor (kodda)',
  invSrc.includes("def.equip === 'offhand'") && invSrc.includes('twoHanded'));

/* Ret SEBEBIYLE soylenmeli: 'Gecersiz istek' diyen bir pencere oyuncuya
 * kalkanin neden takilmadigini ogretmez. */
ok('20. Ret sebebi ayri bir hata olarak donuyor',
  actionsSrc.includes('ERR.TWO_HANDED'));

/* Kutu bunu ALMADAN once soylemeli - yoksa oyuncu palasini alir, kalkanini
 * takamaz ve sebebini ancak denedigi an ogrenir. */
ok('21. Esya kutusu iki elli oldugunu yaziyor',
  fs.readFileSync(`${ROOT}/client/js/ui/common.js`, 'utf8').includes('d.twoHanded'));

/* ==========================================================================
 * 4b) OLTA YERLERI: SUYUN KENARINDA VE ERISILEBILIR MI?
 *
 * Balikcilik "her suya olta at" degil, NODE olarak yapildi: toplama
 * sisteminin verdigi her sey (olta zorunlulugu, seviye, sure, XP, respawn,
 * alet asinmasi) bedavaya geliyor.
 *
 * Ama node'un yeri kritik: su KATI, oyuncu suya giremiyor. Nokta suyun
 * ortasina konursa kiyidan menzile girilemez ve balikcilik yine calismaz -
 * bu sefer sessizce. Test her noktayi tek tek yuruyor.
 * ========================================================================== */
console.log('\n--- olta yerleri ---');
{
  const { TiledMap } = await import('../shared/tiledMap.js');
  const { TILE_NAMES } = await import('../shared/tiles.js');
  const { EXTRA_SPAWNS } = await import('../server/game/spawns.js');
  const { INTERACT_RANGE, TILE_SIZE } = await import('../shared/constants.js');

  const oltaNodeleri = NODES.filter((n) => n.skill === 'fishing');
  ok('19b. Balikciligin node\'u var', oltaNodeleri.length > 0,
    oltaNodeleri.map((n) => n.id).join(', '));

  /* Olta ZORUNLU olmali - yoksa balikcilik "elle balik yakalama" olur ve
   * oltanin (rod_simple) tarifi yine oluda kalir. */
  ok('19c. Olta yeri OLTA istiyor',
    oltaNodeleri.every((n) => n.tool === 'rod') && eldeVar.has('rod_simple'),
    oltaNodeleri.map((n) => `${n.id}:${n.tool}`).join(', '));

  /* Yerlesim denetimleri kapaliOzellikler turlerini saymaz: o turler yeni
   * haritalar gelene kadar hicbir acik sahneye konmaz (data/scenes.json). */
  const acikOlta = oltaNodeleri.filter((n) => !kapaliOzellik(n.id));
  const hatalar = [];
  let sayilan = 0;
  for (const [sahne, liste] of Object.entries(EXTRA_SPAWNS)) {
    const noktalar = liste.filter((s) => acikOlta.some((n) => n.id === s.kind));
    if (!noktalar.length) continue;
    const json = JSON.parse(fs.readFileSync(`${ROOT}/assets/maps/${sahne}.tmj`, 'utf8'));
    const map = new TiledMap(json, sahne);
    const zemin = map.tileLayers.find((l) => l.name === 'ground');
    const adAt = (x, y) => TILE_NAMES[(zemin.data[y * map.width + x] || 0) - 1] || '';

    for (const s of noktalar) {
      sayilan++;
      if (!adAt(s.tx, s.ty).startsWith('water')) {
        hatalar.push(`${sahne} (${s.tx},${s.ty}) su degil: ${adAt(s.tx, s.ty) || 'bos'}`);
        continue;
      }
      /* Kiyida durabilecek bir kare var mi - ve orada duran oyuncu
       * menzile giriyor mu? Node'un ayak noktasi tile'in ALT-ORTASI. */
      const nx = s.tx * TILE_SIZE + TILE_SIZE / 2, ny = (s.ty + 1) * TILE_SIZE;
      const erisilir = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        if (map.isSolidTile(s.tx + dx, s.ty + dy)) return false;
        const px = (s.tx + dx) * TILE_SIZE + TILE_SIZE / 2, py = (s.ty + dy + 1) * TILE_SIZE;
        return Math.hypot(px - nx, py - ny) <= INTERACT_RANGE + 6;   // startGather menzili
      });
      if (!erisilir) hatalar.push(`${sahne} (${s.tx},${s.ty}) kiyidan ERISILEMIYOR`);
    }
  }
  ok('19d. Her olta yeri suyun uzerinde ve kiyidan erisilebiliyor', hatalar.length === 0,
    hatalar.join(' | ') || `${sayilan} nokta`);

  /* Her olta node'u dunyaya KONMUS olmali: tanimi olup spawn'i olmayan
   * node oyunda hic gorunmez. */
  const konan = acikSpawnTurleri();
  const konmayan = acikOlta.filter((n) => !konan.has(n.id));
  ok('19e. Tanimli her olta yeri dunyaya konmus', konmayan.length === 0,
    konmayan.map((n) => n.id).join(', ') || [...konan].filter((k) => k.startsWith('fish_')).join(', '));

  /* Balik CIG kalmasin: pisirme yolu olmayan balik sadece satilik mal olur. */
  const baliklar = ITEMS.filter((i) => i.id.startsWith('fish_') && i.tags?.includes('raw'));
  const pisirilemeyen = baliklar.filter((b) => !RECIPES.some((r) => (r.inputs || []).some((i) => i.item === b.id)));
  ok('19f. Her baligin bir pisirme yolu var', pisirilemeyen.length === 0,
    pisirilemeyen.map((b) => b.id).join(', ') || baliklar.map((b) => b.id).join(', '));
}

/* ==========================================================================
 * 5) YENI HAMMADDELER GERCEKTEN BIR YERDEN GELIYOR
 * ========================================================================== */
console.log('\n--- olu tariflerin hammaddesi ---');

for (const [id, ad] of [['wool', 'yun'], ['honey', 'bal'], ['potato', 'patates'], ['wax', 'balmumu'], ['steel_ingot', 'celik']]) {
  ok(`22. ${ad} bir kaynaga bagli`, eldeVar.has(id), nereden.get(id) || 'YOK');
}

/* Bu uc tarif eskiden malzemesi olmadigi icin yapilamiyordu. */
for (const rid of ['pants_wool', 'stew', 'pie']) {
  const r = RECIPES.find((x) => x.id === rid);
  const yapilir = (r.inputs || []).every((i) => eldeVar.has(i.item));
  ok(`23. Tarif artik yapilabiliyor: ${r.name}`, yapilir,
    (r.inputs || []).map((i) => i.item).join(' + '));
}

/* ==========================================================================
 * 6) MAGARANIN TOPLANACAKLARI (ic mekanlar tasarimi 10)
 * ========================================================================== */
console.log('\n--- magara ---');
{
  const { npcBuyPriceOf } = await import('../shared/formulas.js');
  const NODE = Object.fromEntries(NODES.map((n) => [n.id, n]));
  const ozet = (n) => n && [n.name, n.skill, n.reqLevel, n.tool, n.gatherMs, n.xp, n.uses, n.respawnMs, !!n.nightOnly,
    (n.yields || []).map((y) => `${y.item}:${y.min}-${y.max}:${y.chance}`).join(' ')].join('|');
  const BEKLENEN = {
    ore_crystal: 'Mağara Kristali|mining|8|pickaxe|3000|26|2|300000|false|cave_crystal:1-1:1',
    cave_mushroom: 'Mağara Mantarı|foraging|1||1400|6|2|120000|false|mushroom:1-2:1',
    fish_spot_cave: 'Mağara Olta Yeri|fishing|8|rod|3400|26|2|160000|false|fish_eel:1-2:1 fish_river:1-1:0.35',
  };
  for (const [id, deger] of Object.entries(BEKLENEN)) ok(`24. ${id} tasarimdaki degerlerde`, ozet(NODE[id]) === deger, ozet(NODE[id]) || 'YOK');
  const k = itemById.cave_crystal;
  ok('25. Magara kristali: kademe 2, yigin 100, deger 30, agirlik 0,5', !!k && k.name === 'Mağara Kristali' && k.tier === 2
    && k.stack === 100 && k.category === 'material' && k.value === 30 && k.weight === 0.5 && k.tags.join() === 'gem');
  ok('26. Kristal kazilarak ele gecer', nereden.get('cave_crystal') === 'node:ore_crystal', nereden.get('cave_crystal') || 'YOK');
  ok('27. Idareye satisi 5 akce (kademe 2)', !!k && npcBuyPriceOf(k) === 5, `${k && npcBuyPriceOf(k)} akce`);
  const haritada = acikSpawnTurleri();
  ok('28. Uc dugum acik haritalarda (magara), kapaliOzellikler\'de degil', Object.keys(BEKLENEN).every((id) => haritada.has(id) && !kapaliOzellik(id)));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
