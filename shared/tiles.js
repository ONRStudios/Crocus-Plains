/**
 * shared/tiles.js
 * ---------------------------------------------------------------------------
 * TILESET SOZLUGU - tek dogruluk kaynagi.
 *
 * Buradaki DIZI SIRASI = tileset PNG'sindeki tile sirasi = Tiled'daki local id.
 * Hem varlik ureticisi (tools/gen-placeholder-assets.js) hem harita ureticisi
 * (tools/gen-map.js) hem de sunucu bu dosyayi kullanir.
 *
 * DIKKAT: Var olan bir ismin SIRASINI DEGISTIRME. Yeni tile'lari sona ekle,
 * yoksa kayitli haritalardaki tile id'leri kayar.
 * ---------------------------------------------------------------------------
 */

// === TILE_TABLE ===
export const TILE_NAMES = [
  'void', 'grass', 'grass_v2', 'grass_v3', 'grass_flower_w', 'grass_flower_p', 'dirt', 'dirt_v2',
  'path', 'path_v2', 'sand', 'sand_v2', 'water', 'water_deep', 'mud', 'gravel',
  'stone_floor', 'wood_floor', 'wall_stone', 'wall_stone_top', 'wall_wood', 'farm_dry', 'farm_wet', 'dark_grass',
  'dark_grass_v2', 'bridge_wood', 'fence_h', 'fence_v', 'roof_red', 'roof_red_edge', 'cliff_face', 'cliff_top',
  'cobble', 'flowers_dense', 'snow', 'ice', 'marker_red', 'marker_blue', 'marker_green', 'debug_grid',
];
// === /TILE_TABLE ===

export const TILESET_NAME = 'crocus_terrain';
export const TILESET_COLUMNS = 8;
export const TILE_SIZE = 16;

/** isim -> local tile id (0 tabanli) */
export const T = Object.fromEntries(TILE_NAMES.map((n, i) => [n, i]));

/** Tiled GID'i (firstgid=1 varsayimiyla) */
export const gid = (name) => T[name] + 1;
