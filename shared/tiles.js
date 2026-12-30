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
import { isShadowDrawing, shadowDrawingRuns } from './collision.js';

// === TILE_TABLE ===
export const TILE_NAMES = [
  'void', 'grass', 'grass_v2', 'grass_v3', 'grass_flower_w', 'grass_flower_p', 'dirt', 'dirt_v2',
  'path', 'path_v2', 'sand', 'sand_v2', 'water', 'water_deep', 'mud', 'gravel',
  'stone_floor', 'wood_floor', 'wall_stone', 'wall_stone_top', 'wall_wood', 'farm_dry', 'farm_wet', 'dark_grass',
  'dark_grass_v2', 'bridge_wood', 'fence_h', 'fence_v', 'roof_red', 'roof_red_edge', 'cliff_face', 'cliff_top',
  'cobble', 'flowers_dense', 'snow', 'ice', 'marker_red', 'marker_blue', 'marker_green', 'debug_grid',
  /* SU AKAR - animasyon kareleri. Haritaya BUNLAR KONMAZ: haritada hep
   * 'water' / 'water_deep' durur, tileset (.tsj) o tile'in animasyonunda
   * bu kareleri gosterir. Boylece harita dosyalari degismeden su akar. */
  'water_a2', 'water_a3', 'water_deep_a2', 'water_deep_a3',
];
// === /TILE_TABLE ===

export const TILESET_NAME = 'crocus_terrain';
export const TILESET_COLUMNS = 8;
export const TILE_SIZE = 16;

/**
 * AKAN SU - hangi tile hangi karelerle canlanir.
 *
 * Tiled'in kendi animasyon bicimini kullaniyoruz: .tsj icindeki tile'a
 * 'animation' eklenir, istemci onu okur. Harita dosyalarina dokunulmaz.
 *
 * frameMs: bir karenin suresi. Su AGIR akmali - hizli donen su piksel
 * sanatinda kaynayan yag gibi durur.
 */
export const TILE_ANIMATIONS = {
  water: { frames: ['water', 'water_a2', 'water_a3', 'water_a2'], frameMs: 420 },
  water_deep: { frames: ['water_deep', 'water_deep_a2', 'water_deep_a3', 'water_deep_a2'], frameMs: 520 },
};

/**
 * KATI AMA SAYDAM tile'lar (BLOK W - golgeli isik).
 *
 * Carpisma ile isik gecirmezlik AYNI SEY DEGIL: su kati (icine girilmez)
 * ama isik ustunden gecer - nehir kiyisindaki mesale suyu aydinlatmali.
 * Duvar, kaya ve cit ise ikisi de: gecilmez ve isigi keser.
 *
 * Kural burada, tek yerde. Harita yuklenirken (shared/tiledMap.js) her
 * kati tile icin bir kere bakilir; isik cizimi ve sunucunun "isikta miyim"
 * kontrolu ayni izgarayi okur.
 */
export function lightPassesTile(name) {
  return !name || name.startsWith('water') || name === 'ice'
    || name === 'su' || name === 'derin' || name === 'alcak'
    || name === 'kaya_yuzu' || name === 'su_magara' || name === 'magara_ucurum';
}

/**
 * GORUS GECIRMEZLIK: fark etme, ok ve buyu bu tam karede durur mu?
 * Isigi kesen her kare gorusu de keser. Tek fark 'kaya_yuzu': mesale magaranin kaya
 * yuzunu aydinlatsin diye isigi gecirir, ama ardindaki gorulmez.
 * Kismi golge izli kareler (cit, govde) icin karar TiledMap'tedir: onlar gorusu kesmez.
 */
export function sightBlockedByTile(name) {
  return name === 'kaya_yuzu' || !lightPassesTile(name);
}

/**
 * ON YUZ tile'lari (BLOK W2): hafif egik bakista DIKEY duran yuzler.
 *
 * Duvarin on yuzu (wall_stone), ucurumun yuzu (cliff_face), cit. Bunlar
 * onlerindeki zeminin isigini alir - mesale duvarin dibindeyse duvar
 * aydinlanir. USTLER (wall_stone_top, roof_red, cliff_top) yatay yuzeydir:
 * yerdeki bir isik onlari aydinlatmaz, karanlik kalirlar.
 *
 * Renderer bunu okur (client/js/render/renderer.js -> _drawLitFaces).
 * Yeni bir duvar tile'i eklersen buraya da yaz, yoksa karanlik kalir.
 */
const YUZ_TILELARI = new Set(['wall_stone', 'wall_wood', 'cliff_face', 'fence_h', 'fence_v', 'duvar_ahsap', 'duvar_tas']);
export function tileIsFace(name) { return YUZ_TILELARI.has(name); }

/**
 * HARITA RENGI - tile basina tek piksel.
 *
 * Iki yer okur ve IKISI DE AYNI resmi gormeli:
 *   tools/map-preview.js  - diskteki onizleme PNG'leri (hata ayiklama)
 *   client/js/ui/panels.js - oyun icindeki BOLGE HARITASI (M tusu)
 * Tabloyu burada tutmak, onizlemede dogru gorunup oyunda yanlis gorunen bir
 * harita ihtimalini bastan siliyor.
 *
 * Listede olmayan bir tile eflatun cizilir - gozden kacmasin diye kasitli.
 */
export const TILE_COLORS = {
  grass: [104, 158, 74], grass_v2: [96, 150, 68], grass_v3: [112, 166, 80],
  grass_flower_w: [120, 170, 90], grass_flower_p: [124, 164, 96],
  dark_grass: [62, 96, 54], dark_grass_v2: [54, 86, 48],
  dirt: [132, 104, 70], dirt_v2: [124, 96, 64], mud: [90, 74, 54], gravel: [128, 124, 116],
  path: [168, 142, 100], path_v2: [160, 136, 96], cobble: [110, 106, 100],
  sand: [214, 196, 140], sand_v2: [206, 188, 132],
  water: [74, 132, 180], water_deep: [40, 86, 140],
  // Akis kareleri: haritada bulunmazlar ama tabloda BOSLUK kalmasin
  water_a2: [74, 132, 180], water_a3: [74, 132, 180],
  water_deep_a2: [40, 86, 140], water_deep_a3: [40, 86, 140],
  stone_floor: [146, 142, 136], wood_floor: [150, 112, 70],
  wall_stone: [96, 92, 88], wall_stone_top: [112, 108, 104], wall_wood: [118, 88, 56],
  snow: [228, 234, 240], ice: [190, 214, 230], cliff_face: [70, 64, 58], cliff_top: [92, 86, 78],
  farm_dry: [140, 110, 74], farm_wet: [110, 84, 56], bridge_wood: [156, 118, 74],
  roof_red: [168, 72, 60], roof_red_edge: [148, 60, 50], flowers_dense: [130, 172, 96],
  fence_h: [120, 92, 60], fence_v: [120, 92, 60],
  // Yeni dunya zemin seti (taslak paletinin orta tonlari)
  cim: [92, 159, 75], acik: [105, 171, 83], yol: [195, 154, 102], kum: [230, 207, 155],
  su: [69, 150, 196], derin: [53, 128, 178],
  // Ic mekan zemin seti (ic_zemin; tools/dunya/icMekan.js paletlerinin orta tonlari)
  ahsap: [180, 141, 98], tas: [178, 168, 148], duvar_ahsap: [138, 93, 61], duvar_tas: [123, 121, 136],
  duvar_kenar: [33, 26, 29],
  // Sinir fircalari (sinir_zemin; orman koyu yesil, ucurum gri, kaya koyu gri)
  sinir_orman: [38, 74, 44], sinir_ucurum: [110, 108, 122], sinir_kaya: [84, 82, 96],
  // Buyuk bolge zeminleri (bolge_zemin) ve yukselti duvari (yukselti_zemin)
  orman_taban: [76, 135, 67], bozkir: [185, 167, 88], kayalik: [161, 152, 136], toprak_yol: [195, 154, 102], tas_yol: [162, 154, 144],
  yukselti_cim: [120, 101, 82], yukselti_kuru: [152, 131, 106], yukselti_kaya: [132, 122, 114],
  // Magara zemini (boyanan resimden bolunen karolar); magara_duvar kayanin on yuzu
  magara_zemin: [98, 86, 73], magara_kaya: [20, 17, 20], magara_duvar: [76, 69, 70],
  su_magara: [32, 88, 105], magara_ucurum: [8, 8, 12],
};

/** Kati nesnelerin (bina, cit, duvar) taban rengi - bolge haritasi ve onizleme. */
export const NESNE_TABAN_RENGI = [70, 52, 40];
/** Suyun icindeki atlama taslarinin rengi (M haritasi). */
export const ATLAMA_TASI_RENGI = [178, 170, 152];

/** Tanimsiz tile - haritada gozden kacmasin diye eflatun. */
export const TILE_COLOR_UNKNOWN = [255, 0, 255];

/** Bir tile'in harita rengi (isimden). */
export function tileColor(name) { return TILE_COLORS[name] || TILE_COLOR_UNKNOWN; }

/** isim -> local tile id (0 tabanli) */
export const T = Object.fromEntries(TILE_NAMES.map((n, i) => [n, i]));

/** Tiled GID'i (firstgid=1 varsayimiyla) */
export const gid = (name) => T[name] + 1;

/**
 * HARITA KARELERININ GOLGE IZI TABLOSU (BLOK W4).
 *
 * data/tile_shadows.json ham halinden temiz bir tabloya: tile adi -> parcalar.
 * Sadece ISTISNALAR yazilir; listede olmayan kati kare bugunku gibi tum
 * karesiyle isigi keser. Bos liste ([]) "hic kesmez" demektir.
 *
 * TEK YAZIM CIZIM (W5): TAM 16 satir x 16 sutun, '#' keser, '.' gecirir -
 * karenin kendisi, piksel piksel. Ciktidaki parcalarin koordinati TILE
 * ICINDE: sol ust (0,0), y asagi. (Entity'nin golge izi AYAK NOKTASINA
 * gore - bkz. shared/collision.js shadowRectsFor. Iki baglamda iki dogal
 * sifir noktasi.)
 *
 * Olcusu tutmayan cizim de, eski parca yazimi ({x,y,w,h}) da YOK SAYILIR:
 * kare tam kapatmaya doner - yanlis yazilmis bir cit isik sizdirmasin.
 *
 * IKI TARAF DA BUNU CAGIRIR (sunucu content.js, istemci assets.js): bozuk bir
 * yazimi ikisi de ayni sekilde atar, yoksa sunucu "golgedesin" derken
 * istemci aydinlik cizer.
 */
export function tileShadowTable(json) {
  const out = {};
  for (const [ad, cizim] of Object.entries(json || {})) {
    if (ad.startsWith('_') || !Array.isArray(cizim)) continue;
    if (!cizim.length) { out[ad] = []; continue; }          // isigi hic kesmez
    if (!isShadowDrawing(cizim) || cizim.length !== TILE_SIZE || cizim.some((s) => s.length !== TILE_SIZE)) {
      console.warn(`[tile_shadows] "${ad}" ${TILE_SIZE}x${TILE_SIZE} cizim degil - yok sayildi, kare tam kapatir`);
      continue;
    }
    out[ad] = shadowDrawingRuns(cizim).parcalar;
  }
  return out;
}
