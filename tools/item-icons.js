/**
 * tools/item-icons.js
 * ---------------------------------------------------------------------------
 * ESYA IKON SIRASI - items.png hucre indeksi = bu dizideki sira.
 * data/items.json "icon" alani buraya bakar. SIRAYI DEGISTIRME: yeni ikonu
 * SONA ekle, yoksa butun esyalarin ikonu kayar.
 *
 * Iki arac okur: tools/gen-placeholder-assets.js (eski cizim) ve
 * tools/gen-ikonlar.js (harf izgarasi cizim, gorsel yenileme 1. parca).
 * ---------------------------------------------------------------------------
 */
export const ITEM_ICONS = [
  'unknown', 'log_oak', 'log_pine', 'log_birch', 'plank', 'stick', 'fiber', 'rope',
  'stone', 'copper_ore', 'iron_ore', 'coal', 'copper_ingot', 'iron_ingot', 'clay', 'brick',
  'berry', 'herb', 'wheat', 'seed', 'carrot', 'potato', 'mushroom', 'egg',
  'fish', 'meat_raw', 'meat_cooked', 'bread', 'stew', 'pie', 'water_flask', 'potion_red',
  'potion_green', 'potion_blue', 'axe', 'pickaxe', 'hoe', 'fishing_rod', 'hammer', 'knife',
  'sword', 'bow', 'arrow', 'staff', 'shield', 'helmet', 'chest', 'boots',
  'gloves', 'ring', 'amulet', 'coin', 'pouch', 'key', 'scroll', 'book',
  'leather', 'cloth', 'thread', 'wool', 'flower', 'honey', 'milk', 'cheese',
  'torch', 'bucket',
  /* --- BLOK V: icerik bosluklarinin ikonlari -----------------------------
   * "sekil:malzeme" biciminde yazilanlar AYNI KALIBI farkli madenle cizer.
   * Zirh uc kademede ilerliyor (bakir < demir < celik); her kademe icin
   * ayri bir cizim fonksiyonu yazmak yerine kalip bir, palet uc. */
  'steel_ingot', 'wax', 'candle', 'helmet:copper', 'helmet:steel', 'cuirass:copper', 'cuirass:iron', 'cuirass:steel',
  'greaves:copper', 'greaves:iron', 'greaves:steel', 'metalboots:copper', 'metalboots:iron', 'metalboots:steel', 'gauntlets:copper', 'gauntlets:iron',
  'gauntlets:steel', 'cuirass:leather', 'helmet:leather', 'shield_iron', 'arrow_iron', 'greatsword', 'greataxe', 'pants',
  'shirt_red', 'shirt_blue', 'staff_birch', 'hat:linen',
  // BALIKCILIK: uc balik + iki yemek. Nehir baligi (24) zaten vardi.
  'fish_carp', 'fish_eel', 'fish_grilled', 'fish_soup',
  // Kademe ikonlari (gorsel yenileme 1): ayni ikonu paylasan esyalar ayrildi
  'axe:iron', 'pickaxe:iron', 'sword:iron', 'sword:steel', 'greatsword:steel',
  // Ay mantari: dunyada turkuaz, cantada kirmizi mantar simgesiyle duruyordu
  'glowcap',
  'cave_crystal',
];
