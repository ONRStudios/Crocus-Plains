/**
 * shared/formulas.js
 * ---------------------------------------------------------------------------
 * Tum ilerleme / sure / hasar formulleri TEK yerde.
 * Sunucu bunlari otorite olarak kullanir; istemci sadece ONIZLEME icin
 * (cubuk, tahmini sure) ayni formulu cagirir. Sonuc her zaman sunucununkidir.
 * ---------------------------------------------------------------------------
 */
import { HP_PER_LEVEL } from './constants.js';
import { MAX_SKILL_LEVEL, BASE_CARRY_WEIGHT } from './constants.js';
import { valueMultiplier } from './quality.js';

/* ==========================================================================
 * UGRAS SEVIYESI
 * Her ugrasin kendi XP havuzu var. Global level YOK.
 * ========================================================================== */

/** n. seviyeden n+1'e gecmek icin gereken XP. */
export function xpToNext(level) {
  if (level >= MAX_SKILL_LEVEL) return Infinity;
  return Math.floor(55 * Math.pow(level, 1.62) + 45);
}

/** 1. seviyeden verilen seviyeye kadar toplam XP. */
export function totalXpForLevel(level) {
  let sum = 0;
  for (let l = 1; l < level; l++) sum += xpToNext(l);
  return sum;
}

/** Toplam XP -> { level, xpIntoLevel, xpNeeded, progress } */
export function levelFromXp(totalXp) {
  let level = 1, remaining = totalXp;
  while (level < MAX_SKILL_LEVEL) {
    const need = xpToNext(level);
    if (remaining < need) break;
    remaining -= need;
    level++;
  }
  const need = xpToNext(level);
  return {
    level,
    xpIntoLevel: remaining,
    xpNeeded: need === Infinity ? 0 : need,
    progress: need === Infinity ? 1 : remaining / need,
  };
}

/* ==========================================================================
 * TOPLAMA / URETIM SURESI
 * Seviye ve alet gucu sureyi kisaltir; ceza degil odul mantigi.
 * ========================================================================== */

/**
 * @param baseMs      node/tarif temel suresi
 * @param skillLevel  ilgili ugras seviyesi (1..50)
 * @param toolPower   alet gucu (0 = elle, 1 = bakir, 2 = demir ...)
 * @param bonusPct    ekipman/buff toplam yuzdesi (ornegin 10 = %10 hizli)
 */
export function gatherDuration(baseMs, skillLevel = 1, toolPower = 0, bonusPct = 0) {
  const skillFactor = 1 - Math.min(0.45, (skillLevel - 1) * 0.009);   // 50. sv -> %44 hizli
  const toolFactor = 1 - Math.min(0.35, toolPower * 0.12);
  const bonusFactor = 1 - Math.min(0.35, bonusPct / 100);
  return Math.max(300, Math.round(baseMs * skillFactor * toolFactor * bonusFactor));
}

export function craftDuration(baseMs, skillLevel = 1, bonusPct = 0) {
  const skillFactor = 1 - Math.min(0.45, (skillLevel - 1) * 0.009);
  const bonusFactor = 1 - Math.min(0.35, bonusPct / 100);
  return Math.max(250, Math.round(baseMs * skillFactor * bonusFactor));
}

/** Seviye farki buyudukce XP azalir - "kolay node farmlama" onlenir. */
export function xpGain(baseXp, skillLevel, reqLevel) {
  const diff = skillLevel - reqLevel;
  if (diff <= 4) return baseXp;
  const decay = Math.max(0.12, 1 - (diff - 4) * 0.07);
  return Math.max(1, Math.round(baseXp * decay));
}

/** Fazladan urun sansi: yuksek seviye = ara sira ekstra. */
export function bonusYieldChance(skillLevel, reqLevel) {
  return Math.min(0.5, Math.max(0, (skillLevel - reqLevel) * 0.012));
}

/* ==========================================================================
 * HAREKET
 * ========================================================================== */

/** Tasima agirligina gore hiz carpani (asiri yuk = yavas, ama asla 0 degil). */
export function encumbranceMultiplier(weight, maxWeight = BASE_CARRY_WEIGHT) {
  if (weight <= maxWeight) return 1;
  const over = (weight - maxWeight) / maxWeight;
  return Math.max(0.35, 1 - over * 0.6);
}

export function moveSpeed(base, speedBonusPct = 0, weight = 0, maxWeight = BASE_CARRY_WEIGHT) {
  return base * (1 + speedBonusPct / 100) * encumbranceMultiplier(weight, maxWeight);
}

/* ==========================================================================
 * SAVAS
 * Felsefe: 20. seviye ciftci, 10. seviye savasciyi PvP'de YENMEZ.
 * Yani savas gucu SADECE savas ugraslari + ekipmandan gelir.
 * ========================================================================== */

/** Yakin dovus menzili, px: `stats.range` yazmayan silahta ve bos elde. */
const YAKIN_MENZIL = 24;

/** Silah uzaktan mi vuruyor (yay, asa)? Oyleyse vurusun gorunen bir mermisi olur (actions.js attackMob). */
export const uzaktanVurur = (silah) => (silah?.stats?.range ?? 0) > YAKIN_MENZIL;

/**
 * Saldirinin en uzun mesafesi, px: silahin `stats.range`i (yazmayan silahta ve
 * bos elde 24) + 8 pay. Sunucu bununla dogrular (actions.js attackMob), istemci
 * bununla hedef arar (etkilesim.js saldiriHedefMenzili).
 * @param silah  data/items.json kaydi ya da bos
 */
export const saldiriMenzili = (silah) => (silah?.stats?.range ?? YAKIN_MENZIL) + 8;

export function attackDamage(weaponDamage, combatLevel, targetArmor) {
  const levelBonus = 1 + (combatLevel - 1) * 0.028;         // 50. sv -> ~%137
  return mitigate(weaponDamage * levelBonus, targetArmor);
}

/**
 * Zirh emilimi. Ayri durmasi onemli: karakter penceresi hasari ZIRHSIZ
 * gosterir (shared/stats.js), vurus aninda ayni sayi buradan gecirilir.
 * Boylece pencerede yazan ile sahada olan ayni hesabin iki ucudur.
 */
export function mitigate(rawDamage, targetArmor) {
  return Math.max(1, Math.round(rawDamage * (100 / (100 + Math.max(0, targetArmor) * 6))));
}

/**
 * CAN - EN YUKSEK UGRAS SEVIYENDEN gelir, savunmadan degil.
 *
 * Neden en yuksek ugras: canin bir kismi savas becerisi degil TECRUBEDIR.
 * Kirk yillik oduncu bir kurda yem olmamali. Savasin kendi ustunlugu
 * hasarda, zirhta ve zirh sinifi pasiflerinde - orada ciftci savascidan
 * geri kalir, kural bozulmaz.
 *
 * NEDEN DOGRUSAL: XP egrisi zaten agir sekilde sona yigilmis (25. seviye,
 * 50. seviyenin XP'sinin ~%16'si). Ustune karekok gibi one yigilmis bir
 * can egrisi koymak ayni seyi iki kere yapmak olurdu. Dogrusal can +
 * back-loaded XP = duzgun hissedilen ilerleme.
 *
 * OLCU: 100 -> 247 (2.5 kat), her seviye tam +3. Eskiden uyuyan formul 3
 * kattaydi (296); artik can
 * HER ugrastan geldigi icin biraz daha yumusak. Uzerine zirh indirimi ve sinif
 * pasifi binince savunma odakli karakter tazesinden ~4 kat dayanikli olur.
 *
 * Esyalarin ve pasiflerin verdigi can BUNUN USTUNE eklenir (shared/stats.js).
 *
 * @param baseHp        taban can (shared/constants.js -> BASE_MAX_HP)
 * @param highestLevel  oyuncunun EN YUKSEK ugras seviyesi
 */
export function maxHp(baseHp, highestLevel = 1) {
  const seviye = Math.max(1, highestLevel);
  return Math.round(baseHp + (seviye - 1) * HP_PER_LEVEL);
}

/* ==========================================================================
 * GUN / GECE
 * ========================================================================== */

/** 0..1 arasi gun ilerlemesi -> { phase, light } */
export function dayPhase(t, phases) {
  const x = ((t % 1) + 1) % 1;
  for (const p of phases) if (x >= p.from && x < p.to) return p;
  return phases[phases.length - 1];
}

/**
 * FAZLAR ARASI GECIS - tek yerden.
 *
 * SAFAK VE AKSAM GECISIN KENDISIDIR; gunduz ve gece sabit durur.
 *
 * Eskiden her faz kendi son %28'inde bir sonrakine geciyordu. Gunduz ve
 * gece 10'ar saat surdugu icin bu cok erken basliyordu: aksamin kizili
 * 15:12'de, safagin rengi 03:12'de. Ortada gunduz diye bir sey kalmiyordu.
 *
 * Yeni kural fazin ADIYLA tutarli:
 *   gece (20:00-06:00)  sabit karanlik
 *   safak (06:00-08:00) geceden -> KENDI degerine -> gunduze
 *   gunduz (08:00-18:00) sabit aydinlik
 *   aksam (18:00-20:00) gunduzden -> KENDI degerine -> geceye
 *
 * Gecis fazinin kendi degeri ORTA NOKTADIR, ucu degil. Boylece safak
 * "karanliktan sariya, sonra normale" gider - duz bir lerp'te o ara renk
 * hic gorunmezdi.
 *
 * steady: true olan faz harmanlanmaz (data/daycycle.json).
 *
 * @param pick  fazdan okunacak deger: (faz) => sayi ya da dizi
 * @param lerp  iki degeri karistiran fonksiyon
 */
function phaseBlend(t, phases, pick, lerp) {
  const x = ((t % 1) + 1) % 1;
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    if (x < p.from || x >= p.to) continue;
    const kendi = pick(p);
    if (p.steady) return kendi;

    const onceki = pick(phases[(i - 1 + phases.length) % phases.length]);
    const sonraki = pick(phases[(i + 1) % phases.length]);
    const span = p.to - p.from;
    const k = span > 0 ? (x - p.from) / span : 0;

    // Ilk yari: onceki fazdan bu fazin rengine. Ikinci yari: oradan sonrakine.
    return k < 0.5
      ? lerp(onceki, kendi, k * 2)
      : lerp(kendi, sonraki, (k - 0.5) * 2);
  }
  return pick(phases[phases.length - 1]);
}

const lerpSayi = (a, b, u) => a + (b - a) * u;
const lerpRenk = (a, b, u) => [0, 1, 2].map((j) => Math.round(a[j] + (b[j] - a[j]) * u));

/** Gunun o anki parlakligi. */
export function ambientLight(t, phases) {
  if (!phases?.length) return 1;
  return phaseBlend(t, phases, (p) => p.light ?? 1, lerpSayi);
}

/**
 * KARARTMANIN RENGI - fazlar arasi gecen renk.
 *
 * Gece "daha az isik" degil BASKA BIR ISIK'tir. Duz siyahtan aydinliga
 * gitmek gunun saatini anlatmaz; safagin sarisi ve aksamin kizili anlatir.
 * Bu yuzden karartma katmaninin RENGI de parlaklikla birlikte kayar:
 *
 *   gece  -> soguk lacivert     safak -> sicak amber
 *   gunduk -> renksiz (zaten saydam)   aksam -> kizil
 *
 * Gecis egrisi ambientLight ile AYNI (son %28'de bir sonrakine gecer) -
 * yoksa renk ile parlaklik farkli hizda kayar ve gozle iki ayri olay gibi
 * gorunur.
 *
 * @param t       gunun ilerlemesi 0..1
 * @param phases  data/daycycle.json -> phases (her birinde tint: [r,g,b])
 * @returns {[number,number,number]}
 */
export function ambientTint(t, phases) {
  const VARSAYILAN = [10, 16, 40];
  if (!phases?.length) return VARSAYILAN;
  const renk = (p) => (Array.isArray(p?.tint) && p.tint.length === 3 ? p.tint : VARSAYILAN);
  // Parlaklikla AYNI egri - ikisi ayri hizda kayarsa iki olay gibi gorunur
  return phaseBlend(t, phases, renk, lerpRenk);
}

/* ==========================================================================
 * EKONOMI
 * ========================================================================== */

/**
 * NPC ALIS ORANI - idare esyanin degerinin bu kadarini oder.
 *
 * TEK YERDE durur. Eskiden ayni sayi UC yerde yaziliydi (burada, shop.js'te
 * ve economy testinde); biri degisip digerleri kalsa sunucu bir fiyat
 * hesaplar, test baska bir fiyat bekler, oyuncu ucuncusunu gorurdu.
 *
 * NEDEN DUSUK (0.60 -> 0.25): idare bir "cop kutusu" olmali, kazanc kapisi
 * degil. Kar oyuncu pazarindan gelsin. Bu degisiklik YENI OYUNCUYU
 * ETKILEMEZ: asagidaki 1 akce tabani yuzunden ucuz hammadde (kutuk, dal,
 * lif, tas) hangi oranda olursa olsun 1 akce eder. Vuran taraf DEGERLI
 * ve ISLENMIS mal: bakir kilic 54 -> 22, sirt cantasi 144 -> 60.
 */
export const NPC_BUY_RATE = 0.25;

/**
 * KADEME CEZASI. Her kademede alis orani bununla carpilir.
 *
 * T1 %25, T2 %19, T3 %14... Idare ust kademeyi alir ama ucuza; boylece "hic
 * satamiyorum" sikintisi kalkar, oyuncu pazarinin degeri korunur.
 */
export const NPC_TIER_DECAY = 0.75;

/**
 * NPC'nin bir esyaya odedigi birim fiyat: deger, kademe ve kalite (BLOK D: usta isi
 * mal daha cok eder). Satista sunucu, her seyi alan dukkanin satirlarinda istemci
 * bunu cagirir - yazan fiyat odenen fiyattir.
 * @param tiers  kalite kademeleri (data/quality.json)
 * @param q      cantadaki ornegin kalitesi; bos = siradan
 */
export function npcBuyPriceOf(def, tiers = [], q = null) {
  const kademe = NPC_TIER_DECAY ** Math.max(0, (def.tier ?? 1) - 1);
  return Math.max(1, Math.floor((def.value ?? 0) * NPC_BUY_RATE * kademe * valueMultiplier(tiers, q)));
}

/** Her seyi alan dukkan (buysAnyTier) bunu alir mi? Akce mal degildir, degersiz esyaya para verilmez. */
export function npcTakesAny(def) { return !!def && def.category !== 'currency' && def.value > 0; }

/** 1. kademe siradan malin alis fiyati - oyuncu pazarinin TABANI, tavani degil. */
export function npcBuyPrice(itemValue) { return npcBuyPriceOf({ value: itemValue }); }
/** NPC satis fiyati - oyuncu pazarindan pahali olmali ki oyuncular kazansin. */
export function npcSellPrice(itemValue) { return Math.max(1, Math.ceil(itemValue * 1.8)); }
/** Pazar tezgahi komisyonu. */
export function marketFee(price) { return Math.max(1, Math.ceil(price * 0.05)); }
