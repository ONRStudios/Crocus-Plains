/**
 * server/game/spawns.js
 * ---------------------------------------------------------------------------
 * SPAWN (YERLESIM) LISTESI
 *
 * IKI KAYNAK BIRLESTIRILIR:
 *   1) HARITA  - assets/maps/*.tmj icindeki "spawns" obje katmani.
 *                Tiled ile suruklenip birakilarak duzenlenir. ANA KAYNAK budur.
 *   2) BU DOSYA - kodda hizlica ekleme/kapatma yapmak icin. Asagidaki
 *                BELIRGIN ISARETCILER arasina yaz; kolayca bulunur.
 *
 * Koordinat birimi: TILE (px degil). Merkez, tile'in alt-ortasi kabul edilir.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE } from '../../shared/constants.js';

/* ==========================================================================
 * === EXTRA_SPAWNS ===
 * Haritaya DOKUNMADAN eklemek istedigin noktalar. Sahne kimligine gore.
 * Ornek:  { kind: 'tree_oak', tx: 40, ty: 30 }
 * ========================================================================== */
export const EXTRA_SPAWNS = {
  /* MEADOWBROOK (Gorsel 3 - yeni 64x48 harita)
   * Bos: kasabanin butun spawnlari (kuyu, tabela, tezgah, agaclar, agil...)
   * haritanin 'spawns' katmaninda RESIMLI karo-nesnesi - Tiled'da gorulur ve
   * tasinir (docs/CONTENT.md bolum 42). Eski 128x128 haritanin ek noktalari
   * (at arabasi duragi, kasaba komuru, kovanlar) o haritayla birlikte kalkti:
   * duragin ve komurun ozellikleri kapali (data/scenes.json kapaliOzellikler).
   * Buraya yine eklenebilir; ama haritada gorunmez, Tiled'da yer secerken unutma.
   * Deneme sunucusunda bu kimlik BUYUK haritadir (scenes.json "yerine"): buraya
   * yazilan karo orada baska yere duser. Ikisinde de cikacak sey haritaya konur. */
  meadowbrook: [],

  /* KARANLIK ORMAN (BLOK B3 + F)
   * Adi ustunde: gece yaratiklarinin yogunlastigi yer. Kereste icin buraya
   * gelen oduncu, karanlik basmadan cikmayi ogrenir. */
  darkwood: [
    { kind: 'mob_nightshade', tx: 18, ty: 4 },
    { kind: 'mob_nightshade', tx: 42, ty: 5 },
    { kind: 'mob_nightshade', tx: 78, ty: 4 },
    { kind: 'mob_nightshade', tx: 20, ty: 17 },

    /* KOVANIN ASIL EVI. Bal burada bol - ama gece golgelerinin arasinda.
     * Turta yapmak isteyen asci, karanlik basmadan girip cikmayi ogrenir;
     * komurun Tasli Gecit'te olmasiyla ayni fikir. */
    { kind: 'hive_wild', tx: 14, ty: 14 },
    { kind: 'hive_wild', tx: 34, ty: 18 },
    { kind: 'hive_wild', tx: 60, ty: 12 },
    { kind: 'hive_wild', tx: 25, ty: 30 },
    { kind: 'hive_wild', tx: 60, ty: 34 },
  ],

  /* SISLI BATAKLIK (BLOK B3 + F)
   * Diken puskurtenlerin vatani: ot toplayan buraya girmek zorunda,
   * menzilli canli da onu uzaktan karsiliyor. */
  mirefen: [
    /* DIKKAT: bataklıga VARIS NOKTASI (48,6) civarina kati bir canli konmaz.
     * Buradaki (46,5) once oyleydi: puskurtenin gezinme yaricapi varis
     * noktasini kapsiyordu, sahneye gelen oyuncu bir tile yana itiliyordu.
     * Kural: kati spawn + gezinme yaricapi, gecit/varis noktasindan uzak. */
    { kind: 'mob_spitter', tx: 37, ty: 6 },
    { kind: 'mob_spitter', tx: 24, ty: 12 },
    { kind: 'mob_spitter', tx: 68, ty: 6 },
    { kind: 'mob_spitter', tx: 78, ty: 6 },

    /* BATAKLIK OLTA YERLERI - yilan baliginin tek kaynagi.
     * Balikcilik sv.8 ister: once nehirde ogrenilir, sonra buraya gelinir.
     * Ustelik burasi puskurtenlerin vatani - oltayi atmadan once etrafa
     * bakmak gerekir. Kazanc da o yuzden yuksek. */
    { kind: 'fish_spot_swamp', tx: 13, ty: 6 },
    { kind: 'fish_spot_swamp', tx: 33, ty: 8 },
    { kind: 'fish_spot_swamp', tx: 61, ty: 15 },
    { kind: 'fish_spot_swamp', tx: 79, ty: 19 },
    { kind: 'fish_spot_swamp', tx: 42, ty: 27 },
    { kind: 'fish_spot_swamp', tx: 8,  ty: 34 },
  ],

  /* TASLI GECIT (BLOK B3) - KOMURUN ASIL EVI (BLOK R1)
   *
   * Komur artik kendi damarindan cikiyor. Damarlar buraya BOL kondu: cevher
   * biyomu burasi, madencinin sefer duzenledigi yer. Sehrin tas ocaginda da
   * var ama seyrek - komur icin yola cikmak bir sey ifade etsin.
   *
   * Noktalar harita uzerinde OLCULEREK secildi: her birinin sekiz komsusu
   * bos, hicbiri mevcut bir spawn'in iki tile yakininda degil ve kenardan
   * uzak. Kati bir obje (damarin carpisma kutusu var) yolun ortasina
   * konursa testlerin yol bulmasi bozuluyor - BLOK H'nin birinci tuzagi. */
  stonepass: [
    { kind: 'ore_coal', tx: 18, ty: 18 },
    { kind: 'ore_coal', tx: 34, ty: 17 },
    { kind: 'ore_coal', tx: 58, ty: 18 },
    { kind: 'ore_coal', tx: 74, ty: 20 },
    { kind: 'ore_coal', tx: 21, ty: 37 },
    { kind: 'ore_coal', tx: 38, ty: 38 },
    { kind: 'ore_coal', tx: 58, ty: 38 },
    { kind: 'ore_coal', tx: 78, ty: 38 },
    { kind: 'ore_coal', tx: 18, ty: 58 },
    { kind: 'ore_coal', tx: 38, ty: 58 },
    { kind: 'ore_coal', tx: 59, ty: 59 },
    { kind: 'ore_coal', tx: 77, ty: 54 },
    { kind: 'ore_coal', tx: 18, ty: 78 },
    { kind: 'ore_coal', tx: 34, ty: 74 },
    { kind: 'ore_coal', tx: 58, ty: 78 },
    { kind: 'ore_coal', tx: 78, ty: 78 },
  ],

  /* KALE'NIN ICI (BLOK E1)
   * Arazi "sehir merkezinden" alinir - tapu masasi Kale'de. Ihtiyar Vesile
   * sagda duruyor (harita spawns katmani), memur solda. */
  indoor_town_hall: [
    { kind: 'npc_land_clerk', tx: 6, ty: 6 },
  ],
};
/* === /EXTRA_SPAWNS === */

/* ==========================================================================
 * === DISABLED_SPAWNS ===
 * Haritadaki bir spawn'u silmeden KAPATMAK icin obje id'sini buraya yaz.
 * (Obje id'sini Tiled'da objeye tiklayinca gorursun.)
 * meadowbrook: deneme sunucusunda buyuk haritadir ve numaralari baskadir.
 * ========================================================================== */
export const DISABLED_OBJECT_IDS = {
  meadowbrook: [],
};
/* === /DISABLED_SPAWNS === */

/* ==========================================================================
 * === SPAWN_TUNING ===
 * Node/mob yogunlugunu tek sayidan ayarla (1.0 = haritadaki gibi).
 * Test ederken dusur, kalabalik dunya istersen yukselt.
 * ========================================================================== */
export const SPAWN_DENSITY = {
  node: 1.0,
  mob: 1.0,
};
/* === /SPAWN_TUNING === */

/**
 * Harita spawn nesnesinin AYAK noktasi (dunya px).
 * Karo-nesnesi (Tiled'da resim olarak konan, gid'li): Tiled y'si resmin ALT
 * kenaridir, x'i SOL kenaridir -> ayak = alt-orta, istege bagli ayakPay kadar
 * yukari (agac govdesi tabani resmin dibinde olmaz). Nokta nesne aynen.
 */
export function spawnAyak(o) {
  if (o.gid) return { x: o.x + o.width / 2, y: o.y - (Number(o.props?.ayakPay) || 0) };
  return { x: o.x, y: o.y };
}

/**
 * Haritadaki + koddaki spawn noktalarini birlestirip normalize eder.
 * @returns Array<{ kind, x, y, objectId, props }>   (x,y = dunya pikseli, ayak noktasi)
 */
export function collectSpawns(sceneId, map, content) {
  const disabled = new Set(DISABLED_OBJECT_IDS[sceneId] || []);
  const out = [];
  let skippedUnknown = 0;

  const push = (kind, x, y, objectId = null, props = {}) => {
    const entry = content.spawnKinds.get(kind);
    if (!entry) { skippedUnknown++; return; }
    const density = entry.type === 'mob' ? SPAWN_DENSITY.mob : entry.type === 'node' ? SPAWN_DENSITY.node : 1;
    if (density < 1 && Math.random() > density) return;
    out.push({ kind, x, y, objectId, props, entry });
    // Yogunluk 1'in ustundeyse cevreye kopya ekle
    if (density > 1) {
      const extra = Math.floor(density) - 1 + (Math.random() < density % 1 ? 1 : 0);
      for (let i = 0; i < extra; i++) {
        out.push({
          kind,
          x: x + (Math.random() * 2 - 1) * TILE_SIZE * 2,
          y: y + (Math.random() * 2 - 1) * TILE_SIZE * 2,
          objectId: null, props, entry,
        });
      }
    }
  };

  for (const o of map.spawns) {
    if (disabled.has(o.id)) continue;
    const ayak = spawnAyak(o);
    push(o.kind, ayak.x, ayak.y, o.id, o.props);
  }

  for (const e of EXTRA_SPAWNS[sceneId] || []) {
    if (!map.inBounds(e.tx, e.ty)) {
      console.warn(`[spawns] ${sceneId}: EXTRA_SPAWNS (${e.tx},${e.ty}) ${e.kind} harita disinda - atlandi`);
      continue;
    }
    push(e.kind, e.tx * TILE_SIZE + TILE_SIZE / 2, e.ty * TILE_SIZE + TILE_SIZE, null, e);
  }

  if (skippedUnknown) {
    console.warn(`[spawns] ${sceneId}: ${skippedUnknown} spawn atlandi - data/*.json icinde tanimi yok`);
  }
  return out;
}
