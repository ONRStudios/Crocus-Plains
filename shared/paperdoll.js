/**
 * shared/paperdoll.js
 * ---------------------------------------------------------------------------
 * PAPERDOLL KATMAN SIRASI.
 *
 * Karakter tek bir sprite degil, ust uste bindirilmis PNG katmanlaridir.
 * Her katman assets/sprites/characters/ altinda AYNI izgaraya sahip bir PNG:
 *   4 sutun (frame) x 4 satir (yon), hucre 16x16.
 *
 * Yeni kiyafet eklemek = yeni PNG + data/items.json icinde "paperdoll" alani.
 * Kod degismez.
 * ---------------------------------------------------------------------------
 */

/** Alttan uste cizim sirasi. */
export const LAYER_ORDER = ['base', 'legs', 'feet', 'chest', 'hands', 'head', 'mainhand'];

/** Varsayilan gorunum (yeni karakter). */
export const DEFAULT_APPEARANCE = {
  base: 'base_light',
  hair: 'hair_short_brown',
};

export const APPEARANCE_OPTIONS = {
  base: ['base_light', 'base_tan', 'base_dark'],
  hair: ['hair_short_brown', 'hair_short_black', 'hair_long_blonde'],
};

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

  push('legs');
  push('feet');
  push('chest');
  push('hands');

  // Sac, baslik yoksa gorunur
  const head = equipped.head;
  if (head && head.paperdoll) layers.push(head.paperdoll);
  else if (a.hair) layers.push(a.hair);

  push('mainhand');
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
