/**
 * tools/dunya/spawnSeti.js
 * ---------------------------------------------------------------------------
 * meadow_spawn karo setinin TABLOSU (Tiled "resim koleksiyonu").
 *
 * Haritadaki butun spawnlar 'spawns' katmaninda KARO-NESNESIDIR: kullanici
 * Tiled'da agaci, koyunu, kuyuyu resmiyle gorur ve tasir. Her spawn turu icin
 * bir karo:
 *
 *   image       verideki cizim (data/resource_nodes.json sprite, stations.json
 *               sprite, mobs.json sheet) - oyunun kendi resmi. Insanin tek resmi yoktur
 *               (giysi katmanlari ust uste cizilir): karosu icin npcOnizlemesi uretilir
 *   alt dikdortgen  ilk kare: dugum w = genislik / kare (agac, olta yeri), canavar
 *               genislik/4 x yukseklik/4 (4x4 izgara, asagi bakan ilk kare),
 *               istasyon resmin tamami
 *   kind        spawn turu (sunucu karonun ozelliginden okur)
 *   onizleme    yalniz insanda: resim Tiled icindir, istemci indirmez (client/js/render/tilemap.js)
 *   ayakPay     dugumde VERIYLE AYNI (agac govdesinin tabani resmin dibinden
 *               bu kadar yukarida; server/game/spawns.js spawnAyak bunu cikarir)
 *
 * Canavar cizimi ya da insanin giysisi degisirse npm run gen:spawn:force yeniden kosar.
 * ---------------------------------------------------------------------------
 */
import { Tuval } from './firca.js';
import { HUCRE } from './karakter/iskelet.js';

/**
 * Karosu olan spawn turleri. SIRA KIMLIKTIR: haritalar karoyu numarasiyla tutar, yeni tur
 * SONA eklenir. Ilk 14'u kasabanin (dugum, istasyon, canavar); sonrakiler buyuk bolgenin
 * (canavar, kaynak ve durak, insan); son alti magaranin.
 */
export const SPAWN_TURLERI = [
  'tree_oak', 'tree_birch', 'tree_pine', 'bush_berry', 'plant_fiber', 'herb_patch', 'hive_wild',
  'station_well', 'station_signpost', 'station_workbench',
  'mob_pig', 'mob_sheep', 'mob_slime', 'mob_crow',
  'mob_boar', 'mob_spitter', 'mob_nightshade', 'mob_wolf', 'mob_skeleton',
  'ore_stone', 'ore_copper', 'ore_coal', 'ore_iron', 'fish_spot_river', 'glowcap', 'station_coach',
  'npc_woodcutter', 'npc_miner', 'npc_shepherd', 'npc_hunter', 'npc_miller', 'npc_peddler',
  'mob_bat', 'mob_spider', 'mob_bear',
  'ore_crystal', 'cave_mushroom', 'fish_spot_cave',
];

/** Insanin Tiled onizlemesi (assets/sprites/ altina gore). */
export const onizlemeYolu = (kind) => `npc_onizleme/${kind}.png`;

/**
 * Insanin Tiled onizlemesi: giysi katmanlarinin asagi bakan duran karesi (sol-ust hucre)
 * alttan uste. Hucrenin alt-ortasi ayaktir, karo-nesnesi haritaya kaydirmasiz oturur.
 * @param katmanlar  decodePNG ciktisi sayfalar { width, height, rgba }, alttan uste
 */
export function npcOnizlemesi(katmanlar) {
  const t = new Tuval(HUCRE, HUCRE);
  for (const { width, height, rgba } of katmanlar) {
    const sayfa = new Tuval(width, height);
    sayfa.d.set(rgba);
    t.bas(sayfa, 0, 0, { kaynak: [0, 0, HUCRE, HUCRE] });
  }
  return t;
}

/**
 * Bir spawn turunun karo tanimi (id'siz).
 * @param kind   spawn turu
 * @param veri   { nodes, stations, mobs, npcs } - data/*.json dizileri
 * @param olcu   (spriteRel) -> { w, h }  - assets/sprites/ altina gore PNG olcusu
 */
export function spawnKarosu(kind, veri, olcu) {
  const node = veri.nodes.find((n) => n.id === kind);
  const station = veri.stations.find((s) => s.id === kind);
  const mob = veri.mobs.find((m) => m.id === kind);
  const npc = veri.npcs.find((n) => n.id === kind);
  const sprite = node?.sprite || station?.sprite || mob?.sheet || (npc && onizlemeYolu(kind));
  if (!sprite) throw new Error(`spawn türü "${kind}" verilerde yok ya da çizimi tanımsız`);
  const { w: W, h: H } = olcu(sprite);
  let width = W, height = H;
  if (node) width = W / (node.kare || 1);
  else if (mob) { width = W / 4; height = H / 4; }
  const properties = [{ name: 'kind', type: 'string', value: kind }];
  if (node && node.ayakPay !== undefined) properties.push({ name: 'ayakPay', type: 'int', value: node.ayakPay });
  if (npc) properties.push({ name: 'onizleme', type: 'bool', value: true });
  return {
    type: kind, image: `../sprites/${sprite}`,
    imagewidth: W, imageheight: H, x: 0, y: 0, width, height, properties,
  };
}
