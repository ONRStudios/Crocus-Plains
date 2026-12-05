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
  meadowbrook: [
    // Kasaba meydaninin dort kosesine sus agaci
    { kind: 'tree_oak', tx: 57, ty: 57 },
    { kind: 'tree_oak', tx: 71, ty: 57 },
    { kind: 'tree_oak', tx: 57, ty: 71 },
    { kind: 'tree_oak', tx: 71, ty: 71 },
    // Meydanda kuyu ve tabela
    // NOT: kuyu baslangic noktasinin tam kuzeyinde - meydanin ortasi orasi.
    { kind: 'station_well', tx: 64, ty: 62 },
    { kind: 'station_signpost', tx: 66, ty: 66 },

    /* ULASIM DURAKLARI (BLOK B - at arabasi hatti)
     * Her istasyon ayni zamanda bir DURAKTIR; "label" menude gorunen addir.
     * Ayni sahnedeki duraklar arasi = sehir ici (ucuz), baska sahne = karavan.
     * Kapi agizlarindaki duraklar ileride arazi bolgesine acilacak. */
    { kind: 'station_coach', tx: 68, ty: 62, label: 'Kasaba Meydanı' },
    // Kapi duraklari KORIDORUN YANINDA durur, icinde degil.
    // Gecit acikligi 6 tile (merkez +-3); durak orada olursa oyuncu
    // gecide giderken yandan siyrilmak zorunda kalir.
    { kind: 'station_coach', tx: 10, ty: 69, label: 'Batı Kapısı' },
    { kind: 'station_coach', tx: 69, ty: 10, label: 'Kuzey Kapısı' },
    { kind: 'station_coach', tx: 69, ty: 118, label: 'Güney Kapısı' },
    // BLOK E1: dogu kapisi arazi bolgesine acilir - sehir <-> arazi gidis
    // gelisi UCUZ olmali, yoksa kimse arazisinde oturmaz.
    { kind: 'station_coach', tx: 118, ty: 69, label: 'Doğu Kapısı' },
    // Ors ve kazan BLOK B2'de IC MEKANA tasindi:
    //   station_anvil    -> indoor_smithy
    //   station_cauldron -> indoor_kitchen
    // Buraya geri eklersen ayni istasyon hem iceride hem disarida olur.

    /* BLOK F - kasabanin KUZEYDOGU kirlari.
     * Gece golgeleri kasabaya degil, kirin icine konur: sehirde gece guvenli
     * olmali, disarisi olmamali. Diken puskurtenler menzilli - yaklasmadan
     * vururlar, o yuzden acikliga konuyorlar. */
    { kind: 'mob_nightshade', tx: 80, ty: 12 },
    { kind: 'mob_nightshade', tx: 78, ty: 21 },
    { kind: 'mob_nightshade', tx: 92, ty: 36 },
    { kind: 'mob_spitter', tx: 96, ty: 10 },
    { kind: 'mob_spitter', tx: 88, ty: 28 },

    /* KOYUN SURUSU - kasabanin BATI cayirinda.
     *
     * Yunun tek kaynagi. Kuzeyde karga, guneyde balcik, doguda domuz var;
     * bati cayiri bosti ve sehre en yakin guvenli kir orasi - yun toplamak
     * icin cikan terzi adayi yolda bir seye yem olmasin.
     *
     * Suru halinde ama sikisik degil: koyun korkak, urkunce kaciyor;
     * ust uste konsalardi biri urkunce hepsi birden dagilirdi. */
    { kind: 'mob_sheep', tx: 26, ty: 52 },
    { kind: 'mob_sheep', tx: 39, ty: 52 },
    { kind: 'mob_sheep', tx: 26, ty: 58 },
    { kind: 'mob_sheep', tx: 32, ty: 58 },
    { kind: 'mob_sheep', tx: 33, ty: 52 },
    { kind: 'mob_sheep', tx: 26, ty: 64 },
    { kind: 'mob_sheep', tx: 30, ty: 66 },
    { kind: 'mob_sheep', tx: 24, ty: 66 },

    /* YABAN KOVANLARI - kuzeybati ormaninda, SEYREK.
     *
     * Balin ve balmumunun tek kaynagi. Kasabaya yakin dort tane var ki
     * asci ilk turtasini yapabilsin; gerisi Karanlik Orman'da. Toplayicilik
     * sv.5 istiyor - kovan, yeni oyuncunun ilk ugragi olmasin. */
    { kind: 'hive_wild', tx: 27, ty: 22 },
    { kind: 'hive_wild', tx: 48, ty: 18 },
    { kind: 'hive_wild', tx: 44, ty: 28 },
    { kind: 'hive_wild', tx: 28, ty: 36 },

    /* OLTA YERLERI - nehrin kiyisinda.
     *
     * Balikciligin tek kapisi. Noktalar KIYIYA KOMSU su karelerine kondu:
     * su kati oldugu icin oyuncu suya giremez, karada durup oltayi atar.
     *
     * Nehir kasabanin kuzeybatisinda; en yakin kiyi meydana ~38 tile.
     * Yurumek 10 saniye - agac ve damar da benzer uzaklikta. */
    { kind: 'fish_spot_river', tx: 36, ty: 23 },
    { kind: 'fish_spot_river', tx: 36, ty: 37 },
    { kind: 'fish_spot_river', tx: 22, ty: 12 },
    { kind: 'fish_spot_river', tx: 13, ty: 30 },
    { kind: 'fish_spot_river', tx: 11, ty: 44 },
    { kind: 'fish_spot_river', tx: 5,  ty: 58 },
    { kind: 'fish_spot_river', tx: 12, ty: 2 },

    /* KOMUR DAMARLARI (BLOK R1) - sehrin tas ocaginda, SEYREK.
     * Yeni oyuncu ilk kulcesini dokebilsin diye kasabaya yakin birkac tane
     * var; bolu Tasli Gecit'te (stonepass). */
    { kind: 'ore_coal', tx: 91, ty: 89 },
    { kind: 'ore_coal', tx: 108, ty: 90 },
    { kind: 'ore_coal', tx: 101, ty: 96 },
    { kind: 'ore_coal', tx: 112, ty: 103 },
    { kind: 'ore_coal', tx: 99, ty: 110 },
  ],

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
