/**
 * shared/quality.js
 * ---------------------------------------------------------------------------
 * KALITE - ayni tarif, farkli isçilik.  (BLOK D)
 *
 * BLOK D: "Kalite varyasyonu: ayni tarif, crafter seviyesine gore farkli
 *          kalitede cikar."
 *
 * TEMEL KARAR: kalite item TANIMININ degil, item ORNEGININ ozelligidir.
 * Cantadaki her yigin kendi kalitesini tasir (meta.q). Bu yuzden:
 *   - "Kaba Bakir Balta" ile "Usta isi Bakir Balta" AYNI YIGINA GIRMEZ
 *   - ayni tarif her seferinde farkli kalite verebilir
 *   - oyuncu ekonomisinin kimligi buradan dogar: usta bir demircinin balta-
 *     si ile ciragin baltasi pazarda ayni fiyata gitmez
 *
 * KIMIN KALITESI OLUR: kusanilabilir (equip) ve tuketilebilir (food/use/buff)
 * itemler. Hammadde, tohum ve akce kalitesizdir - yoksa envanter yuzlerce
 * ayri yigina bolunur ve hicbir sey birlesmezdi.
 *
 * Kademeler ve dusme agirliklari data/quality.json icindedir; bu dosya
 * sadece HESAP yapar. Sunucu otorite olarak zar atar, istemci ayni fonksiyonu
 * SADECE onizleme icin (tarif satirindaki kalite ihtimali) kullanir.
 * ---------------------------------------------------------------------------
 */

export const DEFAULT_QUALITY = 'common';

/** Bir item orneginin kalitesi (meta yoksa varsayilan). */
export function qualityOf(meta) {
  return (meta && typeof meta.q === 'string') ? meta.q : DEFAULT_QUALITY;
}

/** Kalite kademesi tanimi. Bilinmeyen kimlik -> varsayilan kademe. */
export function tierOf(tiers, id) {
  return tiers.find((t) => t.id === id)
    || tiers.find((t) => t.id === DEFAULT_QUALITY)
    || tiers[0];
}

/** Statlari ve dayanikliligi carpan. */
export function statMultiplier(tiers, id) { return tierOf(tiers, id)?.stat ?? 1; }
/** Fiyati carpan. */
export function valueMultiplier(tiers, id) { return tierOf(tiers, id)?.value ?? 1; }

/**
 * Bu itemin kalitesi olur mu?
 * Kusanilabilir ya da tuketilebilir olmali. Hammadde/tohum/akce haric.
 */
export function hasQuality(def) {
  if (!def) return false;
  if (def.category === 'currency') return false;
  return !!(def.equip || def.food || def.use || def.buff);
}

/**
 * USTALIK PUANI: seviye farki + ekipman/buff kalite bonusu.
 * Tarifin gerektirdigi seviyenin ustune cikan her seviye ise yarar; kalite
 * bonusu (yuzde) ise onda biri kadar sayilir.
 */
export function masteryScore(skillLevel, reqLevel, qualityBonusPct = 0) {
  return Math.max(0, (skillLevel - (reqLevel ?? 1))) + (qualityBonusPct || 0) / 10;
}

/**
 * Kademelerin o anki agirliklari (dusme sansi tablosu).
 * @returns [{ id, name, weight }] - agirligi 0 olanlar da listede kalir
 */
export function qualityWeights(tiers, mastery) {
  return tiers.map((t) => {
    let w = (t.weight ?? 0) + (t.gain ?? 0) * mastery;
    if (t.min !== undefined) w = Math.max(t.min, w);
    if (t.max !== undefined) w = Math.min(t.max, w);
    return { id: t.id, name: t.name, weight: Math.max(0, w) };
  });
}

/** Agirliklari yuzdeye cevirir (arayuzde "%12 usta isi" diye gostermek icin). */
export function qualityChances(tiers, mastery) {
  const w = qualityWeights(tiers, mastery);
  const toplam = w.reduce((a, b) => a + b.weight, 0) || 1;
  return w.map((t) => ({ ...t, pct: (t.weight / toplam) * 100 }));
}

/**
 * ZAR: sonucu SUNUCU atar.
 * @param rnd test edilebilirlik icin disaridan verilebilir (0..1)
 */
export function rollQuality(tiers, mastery, rnd = Math.random) {
  const w = qualityWeights(tiers, mastery);
  const toplam = w.reduce((a, b) => a + b.weight, 0);
  if (toplam <= 0) return DEFAULT_QUALITY;
  let x = rnd() * toplam;
  for (const t of w) {
    x -= t.weight;
    if (x <= 0) return t.id;
  }
  return w[w.length - 1].id;
}

/**
 * YIGIN ANAHTARI: iki item ornegi ayni yiginda birlesebilir mi?
 * Kalitesi farkli olanlar BIRLESMEZ - "usta isi" ile "kaba" ayni kutuya
 * girerse hangisini sattigin belirsizlesir.
 */
export function stackKey(itemId, meta) {
  const q = qualityOf(meta);
  return q === DEFAULT_QUALITY ? itemId : `${itemId}#${q}`;
}

/** Iki ornek ayni yigina girer mi? */
export function sameStack(itemId, metaA, itemIdB, metaB) {
  return itemId === itemIdB && qualityOf(metaA) === qualityOf(metaB);
}

/** "Usta isi Bakir Balta" - arayuzde gosterilecek tam ad. */
export function qualifiedName(tiers, itemName, meta) {
  const q = qualityOf(meta);
  if (q === DEFAULT_QUALITY) return itemName;
  const t = tierOf(tiers, q);
  return t ? `${t.name} ${itemName}` : itemName;
}
