/**
 * shared/stats.js
 * ---------------------------------------------------------------------------
 * KARAKTER STATLARI - hepsinin hesaplandigi TEK yer.  (BLOK C)
 *
 * BLOK C, karakter penceresinde su statlarin gorunmesini istiyor:
 *   Can / Takat / Enerji(Aclik), tasima kapasitesi, fiziksel & buyu hasari,
 *   direnc, toplama hizi, uretim kalite sansi, aktif buff/debuff listesi.
 *
 * KURAL: bu dosya SAF hesaptir - ne oyuncuyu ne envanteri tanir. Sunucu
 * otorite olarak cagirir ve sonucu istemciye yollar; istemci sadece GOSTERIR.
 * Boylece "istemci kendi statini uydurur" diye bir sey olamaz.
 *
 * STATLAR NEREDEN GELIR:
 *   1. Taban sabitler          (shared/constants.js)
 *   2. Ugras seviyeleri        (savunma -> can, silah ugrasi -> hasar)
 *   3. Kusanilan esya          (data/items.json -> "stats")
 *   4. Aktif etkiler           (yemek/iksir buff'i, aclik cezasi - BLOK C3)
 *   5. (ileride) BURC pasifi   - haritaya konan burc taslari, Faz sonrasi
 *      KARAR (2026-08-28): pasif TEN RENGINDEN gelmez. Kaynak eklendiginde
 *      derivedStats'a yeni bir "kaynak" olarak girer, gerisi degismez.
 * ---------------------------------------------------------------------------
 */
import {
  BASE_MAX_HP, BASE_MAX_STAMINA, BASE_MAX_HUNGER,
} from './constants.js';
import { maxHp as maxHpFor, attackDamage } from './formulas.js';

/**
 * Kusanilan esyanin verebilecegi stat alanlari.
 *
 * YENI STAT EKLEMEK KOD ISI DEGIL: buraya bir anahtar ekle, data/items.json
 * icinde "stats": { ... } altinda kullan. Toplama otomatik yapilir.
 * (carrySlots burada YOK - o tasima kapasitesini ayrica buyutur.)
 */
export const EQUIP_STAT_KEYS = [
  'armor',        // fiziksel direnc
  'magicResist',  // buyu direnci
  'damage',       // fiziksel hasar
  'magicDamage',  // buyu hasari
  'hpMax',        // ek can
  'staminaMax',   // ek takat
  'moveSpeed',    // % hareket hizi
  'gatherSpeed',  // % toplama hizi
  'craftSpeed',   // % uretim hizi
  'craftQuality', // % uretim kalite sansi
  'block',        // kalkan
];

/** Arayuzde gorunecek adlar - sunucu ve istemci ayni sozlugu kullanir. */
export const STAT_LABELS = {
  armor: 'Zırh',
  magicResist: 'Büyü direnci',
  damage: 'Fiziksel hasar',
  magicDamage: 'Büyü hasarı',
  hpMax: 'Ek can',
  staminaMax: 'Ek takat',
  moveSpeed: 'Hareket hızı',
  gatherSpeed: 'Toplama hızı',
  craftSpeed: 'Üretim hızı',
  craftQuality: 'Üretim kalitesi',
  block: 'Blok',
  /* Asagidakiler items.json'da var ama karakter penceresinde toplanmiyor
   * (silaha ozgu sayilar). Esya kutusu bunlari da yaziyor. */
  attackMs: 'Vuruş aralığı',
  range: 'Menzil',
  carrySlots: 'Çanta slotu',
};

/**
 * KUCUK OLANI IYI olan statlar.
 *
 * Esya karsilastirmasinda fark yesil mi kirmizi mi olacak buna bakilir.
 * `attackMs` iki vurus arasindaki bekleme: 900 -> 800 daha HIZLI vurmak
 * demek, yani IYILESME. Duz "buyuk olan iyidir" kurali burada tersine
 * calisir ve oyuncuya tam ters bilgi verirdi.
 */
export const STAT_LOWER_IS_BETTER = new Set(['attackMs']);

/** Yuzde olarak yazilan statlar (deger 3 ise "%3"). */
export const STAT_PERCENT = new Set(['moveSpeed', 'gatherSpeed', 'craftSpeed', 'craftQuality']);

/**
 * TOPLANMAYAN, YERINE GECEN statlar - bunlarin basina "+" konmaz.
 *
 * Zirh 2 ise toplamina 2 EKLENIR, o yuzden "+2" dogru okunur. Ama vurus
 * araligi ve menzil silahin kendi degeridir, sunucu tabanin yerine dogrudan
 * onu koyar (actions.js). "+900 ms" yazmak "900 ms daha yavas vuracaksin"
 * gibi okunurdu - tam tersi bir anlam.
 */
export const STAT_ABSOLUTE = new Set(['attackMs', 'range']);

/** Bir stat degerini okunakli yazar: gerekiyorsa isaretli, yuzdeli, birimli. */
export function formatStat(key, v) {
  const isaret = (v > 0 && !STAT_ABSOLUTE.has(key)) ? '+' : '';
  if (STAT_PERCENT.has(key)) return `${isaret}%${Math.round(v)}`;
  if (key === 'attackMs') return `${v} ms`;
  if (key === 'range') return `${v} px`;
  return `${isaret}${v}`;
}

/** Bos stat toplami. */
export function emptyStats() {
  return Object.fromEntries(EQUIP_STAT_KEYS.map((k) => [k, 0]));
}

/** Birden fazla stat kaynagini toplar (ekipman + etkiler + ileride burc). */
export function sumStats(sources) {
  const out = emptyStats();
  for (const src of sources) {
    if (!src) continue;
    for (const k of EQUIP_STAT_KEYS) if (src[k]) out[k] += src[k];
  }
  return out;
}

const yuvarla = (v) => Math.round(v * 10) / 10;

/**
 * Turetilmis stat blogu.
 *
 * @param skillLevel  (skillId) => seviye
 * @param equipStats  kusanilan esyalarin toplami (sumStats sonucu)
 * @param mainhand    elde tutulan item TANIMI (null olabilir)
 * @param weight      cantadaki agirlik
 * @param maxWeight   tasima kapasitesi (sirt cantasi vb. dahil)
 * @param effects     aktif buff/debuff listesi: [{ id, name, kind, stats, endsAt, source }]
 * @param highestLevel EN YUKSEK ugras seviyesi - can bundan gelir
 */
export function derivedStats({
  skillLevel = () => 1,
  equipStats = emptyStats(),
  mainhand = null,
  offhand = null,
  weight = 0,
  maxWeight = 0,
  effects = [],
  highestLevel = 1,
  passiveMoveSpeed = 0,
} = {}) {
  const bonus = sumStats([equipStats, ...effects.map((e) => e.stats)]);

  /* --- Hasar ---------------------------------------------------------
   * Silahin hasari ZATEN bonus.damage icinde; iki kez saymamak icin
   * silahinkini ayirip, "diger parcalardan gelen" hasari ustune koyuyoruz.
   * Felsefe (BLOK A/3): savas gucu SADECE savas ugraslari + ekipmandan gelir.
   * 20. seviye ciftci, 10. seviye savasciyi yenmez.
   */
  const silahUgrasi = mainhand?.skill ?? 'one_handed';
  const buyuSilahi = silahUgrasi === 'magic';
  const silahHasari = mainhand?.stats?.damage ?? 0;

  /**
   * CEPHANE (ok) SADECE YAYLA SAYILIR.
   *
   * Ok sol elde durur ve kusanili her esya gibi statlari toplanir; okun
   * hasari da bonus.damage icinde. Ama elinde ok tutan KILICLI bir oyuncunun
   * kilici sertlesmemeli - ok yaydan atilan seydir, kilica katilan sey degil.
   * Yay tasiyorsa sayilir, tasimiyorsa dusulur.
   */
  const cephaneHasari = offhand?.category === 'ammo' ? (offhand.stats?.damage ?? 0) : 0;
  const okculuk = silahUgrasi === 'archery';
  const digerHasar = Math.max(0, bonus.damage - silahHasari - (okculuk ? 0 : cephaneHasari));
  const YUMRUK = 2;

  const hamFiziksel = buyuSilahi ? digerHasar : (silahHasari || YUMRUK) + digerHasar;
  const hamBuyu = (buyuSilahi ? silahHasari : 0) + bonus.magicDamage;

  const fiziksel = hamFiziksel > 0
    ? attackDamage(hamFiziksel, skillLevel(buyuSilahi ? 'one_handed' : silahUgrasi), 0) : 0;
  const buyu = hamBuyu > 0 ? attackDamage(hamBuyu, skillLevel('magic'), 0) : 0;

  return {
    /* Ust sinirlar */
    /* CAN EN YUKSEK UGRASTAN. Once 'defense' seviyesinden geliyordu ama o
     * ugrasa XP veren hicbir sey yoktu - can karakter omru boyunca 100'de
     * cakiliydi. Artik tecrube canin bir parcasi; savasin ustunlugu
     * hasarda, zirhta ve zirh sinifi pasiflerinde kaliyor. */
    maxHp: maxHpFor(BASE_MAX_HP, highestLevel) + bonus.hpMax,
    maxStamina: BASE_MAX_STAMINA + bonus.staminaMax,
    maxHunger: BASE_MAX_HUNGER,

    /* Tasima */
    weight: yuvarla(weight),
    maxWeight: yuvarla(maxWeight),

    /* Savas */
    physicalDamage: fiziksel,
    magicDamage: buyu,
    attackMs: mainhand?.stats?.attackMs ?? 1000,
    armor: bonus.armor,
    magicResist: bonus.magicResist,

    /* Is gucu (yuzde) */
    gatherSpeed: bonus.gatherSpeed,
    craftSpeed: bonus.craftSpeed,
    craftQuality: bonus.craftQuality,
    /* Pasif hiz bonusu buraya girer: SAYI olarak, etki olarak degil.
     * Boylece istemci de ayni hizi tahmin eder. */
    moveSpeed: bonus.moveSpeed + passiveMoveSpeed,

    /* Kaynak dokumu - pencerede "nereden geliyor" diye gostermek icin */
    equip: equipStats,
    effects: effects.map((e) => ({
      id: e.id, name: e.name, kind: e.kind ?? 'buff',
      endsAt: e.endsAt ?? null, stats: e.stats ?? null, note: e.note ?? null,
      /* KAYNAK: etki karakterin mi dunyanin mi?
       *   timed / hunger  -> karakterin (yedigi buff, acligi)
       *   dark / weather   -> dunyanin (gece karanligi, yagmur)
       * Arayuz ikisini ayni listede gosterir ama ayirt edebilmek gerekir:
       * yagmurda dogan karakterin "etkisi var" demek yaniltici olur. */
      source: e.source ?? null,
    })),
  };
}
