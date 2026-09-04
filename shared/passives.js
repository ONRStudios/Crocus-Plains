/**
 * shared/passives.js
 * ---------------------------------------------------------------------------
 * UGRAS PASIFLERI - seviyenin sessiz karsiligi.
 *
 * Her ugras, seviyesi arttikca kendi alaninda kucuk bir avantaj verir.
 * "Kucuk" onemli: pasifler oyunu KAZANDIRMAZ, tarzini belli eder. Madenci
 * karanlikta rahat calisir, demirci vurusu biraz sert olur - ama hicbiri
 * bir seviye farkinin yerini tutmaz.
 *
 * NEDEN DOGRUSAL VE TAVANLI
 * -------------------------
 * Deger = tavan x (seviye - 1) / (enYuksekSeviye - 1)
 *
 * 1. seviyede SIFIR, 50. seviyede tam tavan, arasi duz. Ucu de kasitli:
 *   - Sifirdan baslamasi: pasif bir ODULDUR, baslangic hakki degil.
 *   - Tavanli olmasi: "asiri major fark olmasin" - her pasif kendi
 *     tavanini veride soyler, kod bir sinir uydurmaz.
 *   - Dogrusal olmasi: XP egrisi ZATEN sona yigilmis (25. seviye,
 *     50'nin XP'sinin ~%16'si). Ustune azalan getirili bir egri koymak
 *     ayni freni iki kere cekmek olurdu.
 *
 * PASIFLER ETKI DEGILDIR. Karakter penceresindeki buff/debuff listesine
 * girmezler - orasi "su an basima gelen sey" listesi. Pasif kalicidir ve
 * ugrasin bir ozelligidir; ugras menusunde o ugrasin uzerine gelince
 * gorunur.
 * ---------------------------------------------------------------------------
 */

/** Seviye tavani - data/skills.json ile ayni olmali. */
export const PASSIVE_MAX_LEVEL = 50;

/**
 * Bir pasifin o seviyedeki degeri.
 *
 * @param {number} level  ugras seviyesi (1..50)
 * @param {number} max    50. seviyedeki deger (veriden gelir)
 * @param {number} maxLevel seviye tavani
 * @returns {number} 0..max arasi
 */
export function passiveValue(level, max, maxLevel = PASSIVE_MAX_LEVEL) {
  const lv = Math.max(1, Math.min(maxLevel, level || 1));
  if (maxLevel <= 1) return 0;
  return (max * (lv - 1)) / (maxLevel - 1);
}

/**
 * Gosterim icin yuvarlanmis deger. Arayuz bunu yazar.
 * Yuzdeler tam sayi, carpanlar iki hane - "%7" okunur, "%6.938" degil.
 */
export function passiveDisplay(level, def, maxLevel = PASSIVE_MAX_LEVEL) {
  const v = passiveValue(level, def.max ?? 0, maxLevel);
  if (def.unit === '%') return `%${Math.round(v)}`;
  if (def.unit === 'x') return `x${(1 + v).toFixed(2)}`;
  return `${Math.round(v * 10) / 10}${def.unit ? ` ${def.unit}` : ''}`;
}

/**
 * Bir ugrasin butun pasifleri, o seviyedeki degerleriyle.
 *
 * @param {object[]} tanimlar  data/passives.json -> passives (o ugrasinkiler)
 * @param {number} level
 */
export function passivesFor(tanimlar, level, maxLevel = PASSIVE_MAX_LEVEL) {
  /* TAVAN YOLLANMAZ. Oyuncu sadece su anki degeri gorur - pasifin nereye
   * varacagini bilmeden yukselmeli. Gosterilmeyen bir sayiyi yollamak da
   * bosuna bant genisligi ve "aslinda ogrenilebilir" bir sizinti olurdu. */
  return (tanimlar || []).map((d) => ({
    id: d.id,
    name: d.name,
    desc: d.desc,
    value: passiveValue(level, d.max ?? 0, maxLevel),
    display: passiveDisplay(level, d, maxLevel),
  }));
}

/**
 * Belirli bir etkinin toplam degeri.
 *
 * Bir etkiyi (ornegin "yakin dovus hasari") birden fazla ugras besleyebilir;
 * hepsi TOPLANIR. Carpim olsaydi iki kucuk bonus beklenmedik sekilde
 * buyurdu.
 *
 * @param {object[]} tumPasifler  [{ skill, effect, max, unit }]
 * @param {(skillId:string)=>number} level
 * @param {string} effect  aranan etki anahtari
 */
export function passiveTotal(tumPasifler, level, effect, maxLevel = PASSIVE_MAX_LEVEL) {
  let toplam = 0;
  for (const d of tumPasifler || []) {
    if (d.effect !== effect) continue;
    toplam += passiveValue(level(d.skill), d.max ?? 0, maxLevel);
  }
  return toplam;
}
