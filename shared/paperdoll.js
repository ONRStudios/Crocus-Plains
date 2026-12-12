/**
 * shared/paperdoll.js
 * ---------------------------------------------------------------------------
 * PAPERDOLL KATMAN SIRASI.
 *
 * Karakter tek bir sprite degil, ust uste bindirilmis PNG katmanlaridir.
 * Her katman assets/sprites/characters/ altinda AYNI izgaraya sahip bir PNG:
 *   4 sutun (frame) x 4 satir (yon), hucre 32x32 (icinde 16x20 figur), sayfa 128x128.
 *
 * PNG elle cizilmez: tools/dunya/karakter/ iskeletinden uretilir. Yeni kiyafet = tablo satiri
 * (tools/dunya/karakterSeti.js) + data/items.json "paperdoll" alani; adimlar docs/CONTENT.md bolum 43.
 * Bu dosyadaki kod degismez.
 * ---------------------------------------------------------------------------
 */

/**
 * Alttan uste cizim sirasi (K1).
 * "back" (sirt cantasi, kese, sadak) giysilerden ve elden SONRA, sac/basliktan ONCE:
 * asagi ve yan bakista katman govdenin arkasinda kirpili cizilir (yalniz kayislar govdenin
 * ustunde), yukari bakista sirti orter ve sac onun ustune duser. "neck" (muska) goguslugun
 * ustunde. Adi back_ ile baslayan katman (sadak yan el yuvasindadir) sirt sirasina konur.
 * Yuzuk (ring) hic cizilmez: bu olcekte gorunmez.
 */
export const LAYER_ORDER = ['base', 'legs', 'feet', 'chest', 'neck', 'hands', 'back', 'head', 'offhand', 'mainhand'];
const SIRT_ONEKI = 'back_';

/* ==========================================================================
 * TEN RENGI - 9 secenek, aciktan koyuya  (BLOK C)
 *
 * KARAR (2026-08-28): TEN RENGI TAMAMEN KOZMETIKTIR.
 * Hicbir pasif, hicbir fraksiyon (Pact) ten rengine baglanmaz.
 *   - Pasifler ileride BURC'lardan gelecek: haritaya yerlestirilen burc
 *     taslari (ESO'daki Mundus benzeri), dokunan pasifi kazanir.
 *   - Pact secimi Faz 4'e (Alliance War) birakildi ve ten renginden
 *     BAGIMSIZ secilecek.
 * Bu yuzden burada renk disinda hicbir alan yok - olmamali da.
 *
 * Yeni bir ton eklemek: buraya bir satir + tools/dunya/karakterSeti.js TEN_PALETI'ne
 * (ten.js bu renklerle cizer) bir renk; sonra npm run gen:karakter.
 * ========================================================================== */
export const SKIN_TONES = [
  { id: 'base_porcelain', label: 'Porselen' },
  { id: 'base_light',     label: 'Açık' },
  { id: 'base_fair',      label: 'Bal' },
  { id: 'base_tan',       label: 'Buğday' },
  { id: 'base_olive',     label: 'Zeytin' },
  { id: 'base_bronze',    label: 'Bronz' },
  { id: 'base_dark',      label: 'Koyu' },
  { id: 'base_umber',     label: 'Kestane' },
  { id: 'base_ebony',     label: 'Abanoz' },
];

export const HAIR_STYLES = [
  { id: 'hair_short_brown', label: 'Kısa kumral' },
  { id: 'hair_short_black', label: 'Kısa siyah' },
  { id: 'hair_long_blonde', label: 'Uzun sarışın' },
];

/** Varsayilan gorunum (yeni karakter). */
export const DEFAULT_APPEARANCE = {
  base: 'base_light',
  hair: 'hair_short_brown',
};

export const APPEARANCE_OPTIONS = {
  base: SKIN_TONES.map((t) => t.id),
  hair: HAIR_STYLES.map((h) => h.id),
};

/** Secenek kimliginden okunabilir ad (arayuz etiketleri icin). */
export function appearanceLabel(id) {
  return (SKIN_TONES.find((t) => t.id === id) || HAIR_STYLES.find((h) => h.id === id))?.label ?? id;
}

/**
 * Gorunum + ekipmandan cizilecek PNG adlarini sirali olarak uretir.
 * @param appearance {base, hair}
 * @param equipped   { chest: itemDef|null, legs: ..., feet: ..., mainhand: ... }
 * @returns string[]  PNG dosya adlari (uzantisiz), alttan uste
 */
export function resolveLayers(appearance, equipped = {}) {
  const a = { ...DEFAULT_APPEARANCE, ...(appearance || {}) };
  const layers = [a.base];

  const push = (slot) => {
    const def = equipped[slot];
    if (def && def.paperdoll) layers.push(def.paperdoll);
  };
  /** Yan eldeki esya sirtta mi cizilir (sadak: adi back_ ile baslar)? */
  const off = equipped.offhand;
  const sirttakiYanEl = !!(off && off.paperdoll && off.paperdoll.startsWith(SIRT_ONEKI));

  push('legs');
  push('feet');
  push('chest');
  push('neck');          // muska goguslugun ustunde
  push('hands');
  push('back');          // sirt cantasi / kese
  if (sirttakiYanEl) push('offhand');   // sadak: yan el yuvasinda ama sirtta

  /**
   * Bas esyasi: migfer saci ORTER (sac cizilmez); sapka/kep sacin USTUNE oturur
   * (items.json "sacUstu": true -> once sac, sonra baslik). Bas esyasi yoksa sac.
   */
  const head = equipped.head;
  if (head && head.paperdoll) {
    if (head.sacUstu && a.hair) layers.push(a.hair);
    layers.push(head.paperdoll);
  } else if (a.hair) layers.push(a.hair);

  /**
   * BOS EL once cizilir: mesale/kalkan arka planda, alet onde kalsin.
   * Mesalenin kendi PNG'si vardir (BLOK H) - elde tutulan isik gorunmeli,
   * yoksa gece kimin fener tuttugunu anlamazsin.
   */
  if (!sirttakiYanEl) push('offhand');
  push('mainhand');
  // ring bilerek eklenmez (yuzuk cizilmez)
  return layers;
}

/** Gorunum nesnesini dogrula (istemciden gelen veriye guvenme). */
export function sanitizeAppearance(raw) {
  const out = { ...DEFAULT_APPEARANCE };
  if (raw && typeof raw === 'object') {
    if (APPEARANCE_OPTIONS.base.includes(raw.base)) out.base = raw.base;
    if (APPEARANCE_OPTIONS.hair.includes(raw.hair)) out.hair = raw.hair;
  }
  return out;
}
