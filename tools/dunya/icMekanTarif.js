/**
 * tools/dunya/icMekanTarif.js
 * ---------------------------------------------------------------------------
 * IC MEKAN TARIFI - on ic mekanin olcusu, malzemesi, esyalari ve spawn yerleri.
 * tools/gen-ic-mekan.js okur. Zonlar ve parseller burada DEGIL, haritanin
 * kendisinde (uretec onlari aynen korur; olcu degisince zonlari zonYeri
 * formulune gore tasir).
 *
 *   IC_TARIF[sahne] = { zemin: 'ahsap' | 'tas', boyut?: [W, H],
 *                       spawnlar?: { <spawn adi>: [tx, ty] }, esyalar: [{ ad, tx, ty, ayna? }] }
 *
 *   zemin  : eski haritanin zemini (wood_floor -> ahsap, stone_floor -> tas);
 *            arka duvarin yuzu de ayni malzemeden.
 *   boyut  : odanin olcusu, kare, duvarlar dahil. W cift (kapi ortada iki kare).
 *            Yoksa haritanin bugunku olcusu. Her ic mekan kendi olcusunde
 *            (kullanici karari 2026-12-09): Kale buyuk kalir; kiraliklar da
 *            (kiracinin parseli esit: oyun kurali, parselli sahnenin olcusu
 *            degismez); gerisi kucuk ve dolu. Haritadakinden farkliysa uretec
 *            zonlari zonYeri ile tasir ve her spawn'in `spawnlar`da yeri olmali.
 *   spawnlar: haritadaki spawn nesnesinin ADI (name) -> AYAK KARESI [tx, ty],
 *            EXTRA_SPAWNS gibi: ayak x = tx*16+8, y = (ty+1)*16. Tur ve ozellikler
 *            haritadan aynen. Oda icinde (1..W-2, 1..H-2). Listede olmayan spawn
 *            haritadaki yerinde kalir. Tiled'da spawn tasiyacaksan once haritaya
 *            `devredildi` koy: uretec yeniden kosarsa yer buradan gelir.
 *   ad     : meadow_nesne karosu (ic_* esyalar ve dis dunyanin fici, odun,
 *            saksi, kutuk, kaya gibi kucuk susleri).
 *   tx, ty : AYAK KARESI. Ayak = karenin alt ortasi: x = tx*16+8, y = (ty+1)*16.
 *            Iki kare genisligindeki esyada (tezgah, masa, ocak, kitaplik, odun,
 *            raf, hali) tx X.5 olur: ayak iki karenin arasindaki cizgiye duser,
 *            resim iki kareye tam oturur ve taban iki kareyi kaplar (taban
 *            hucresi = merkezi tabanin icinde kalan kare; shared/nesne.js
 *            tabanHucreleri). Tek kare esya (sandalye, fici, cuval, saksi) tam
 *            sayida kalir: X.5'te tek taban hucresi resmin 6-8 px yanina kayar.
 *   ayna   : true -> Tiled'in yatay aynalama biti (sandalye sola bakar).
 *
 *   Duvara asililar (ic_raf, ic_pencere): ty 0, ayak arka duvar satirinin
 *   altinda; tabansizdir. Resimleri 1..W-2 sutunlarinda kalir: yan duvarlarin
 *   ust koseleri 13 px kapakla duvar yuzunu orter.
 *
 * KURAL (kuralHatalari - uretec bozuk tarifi YAZMAZ):
 *   Esyanin taban hucresi su karelere DEGMEZ:
 *     - varis noktasi (from_outside, player_start): oyuncunun 10x6 kutusunun kareleri
 *     - spawn noktalari (haritadaki + EXTRA_SPAWNS): ayak karesi ve onundeki
 *       iki kare (oyuncu ve testler NPC'ye alttan, ayak + 20 px'ten yaklasir)
 *     - cikis kapisi (exit_door) dikdortgeni
 *     - parsel dikdortgenleri (plots): kiraci orada kurar; kati kare kurmayi engeller
 *   Cikis paspasi (ic_paspas) exit_door dikdortgeninin ustunde (ayagi icinde).
 *   Hicbir esyanin resmi yan duvar sutunlarina (0 ve W-1) tasmaz.
 *   Kiralik binalarda yalniz duvara asililar, parsel disi koseler ve paspas:
 *   gerisini kiraci doldurur.
 *   DOLULUK SINIRI (tests/ic-mekan.test.mjs 10.5): ic alanin en az %70'i yurunur
 *   kalir; istasyonlarin carpisma kutusu da sayilir, hali ve duvara asili sayilmaz.
 *   Kucuk odayi doldururken hali, raf ve pencere bu payi yemez.
 * ---------------------------------------------------------------------------
 */
import { nesneleriCoz, tabanHucreleri } from '../../shared/nesne.js';
import { EXTRA_SPAWNS, spawnAyak } from '../../server/game/spawns.js';

const K = 16;

/**
 * Ayak duzeltmesi (px, y). ic_ocak ve bank'in tabani 6 px boyunda ve ayaktan
 * 1 px yukarida biter (-x,-7,w,6): ayak karenin alt kenarinda olursa hicbir hucre
 * merkezini icine almaz, taban tek hucreye duser (oyuncu esyanin yarisina girer).
 * 1 px yukari: iki hucre. (Ocagin tepesi duvarin kapak cizgisine 1 px biner.)
 */
export const AYAK_DY = { ic_ocak: -1, bank: -1 };

/**
 * ZON FORMULU (W x H oda, duvarlar dahil; butun ic mekanlar buna uyar). Olcusu
 * degisen odada uretec zonlari buradan konumlar; bilinmeyen zon adi -> null.
 *   from_outside, player_start : nokta x = W/2*16, y = (H-4)*16: ayak H-5. satirda,
 *                                ortadaki iki karenin arasinda, kapinin ustunde
 *   exit_door                  : alt duvarin ortasinda 2x2 kare, yarim kare yukarida
 *                                (paspas ic_paspas: tx W/2-0.5, ty H-2)
 */
export function zonYeri(ad, W, H) {
  if (ad === 'from_outside' || ad === 'player_start') return { x: (W / 2) * K, y: (H - 4) * K, width: 0, height: 0 };
  if (ad === 'exit_door') return { x: (W / 2 - 1) * K, y: (H - 2.5) * K, width: 2 * K, height: 2 * K };
  return null;
}

const e = (ad, tx, ty, ek = {}) => ({ ad, tx, ty, ...ek });

export const IC_TARIF = {
  /* KALE: buyuk tas salon, kapidan Ihtiyar Vesile'nin kursusune uzanan kilim
   * yolu. Solda tapu memurunun arsivi (kitapliklar) ve masasi, sagda kilimli
   * oturma kosesi, iki yanda sandalyeli uzun meclis masalari; kapinin iki
   * yaninda saksilar. */
  indoor_town_hall: {
    zemin: 'tas',
    esyalar: [
      e('ic_kitaplik', 1.5, 1), e('ic_kitaplik', 3.5, 1), e('saksi_m', 5, 1),
      e('ic_pencere', 7, 0), e('ic_raf', 9.5, 0), e('ic_pencere', 11.5, 0), e('ic_raf', 13.5, 0), e('ic_pencere', 16, 0),
      e('saksi_m', 18, 1), e('ic_kitaplik', 19.5, 1), e('ic_kitaplik', 21.5, 1),
      e('ic_masa', 5.5, 5),                                  // memurun masasi; memur onunde (6,6)
      e('ic_sandalye', 17, 6), e('ic_hali_k', 18.5, 6), e('ic_sandalye', 20, 6, { ayna: true }),
      e('ic_hali_b', 11.5, 6), e('ic_hali_b', 11.5, 8), e('ic_hali_b', 11.5, 10), e('ic_hali_b', 11.5, 12),
      e('ic_sandalye', 2, 10), e('ic_masa', 3.5, 10), e('ic_masa', 5.5, 10), e('ic_sandalye', 7, 10, { ayna: true }),
      e('ic_sandalye', 16, 10), e('ic_masa', 17.5, 10), e('ic_masa', 19.5, 10), e('ic_sandalye', 21, 10, { ayna: true }),
      e('saksi_m', 1, 16), e('saksi_m', 10, 16), e('saksi_m', 13, 16), e('saksi_m', 22, 16),
      e('ic_paspas', 11.5, 16),
    ],
  },

  /* DEMIRCI (16x12): tas atolye. Sol arkada ocak, yaninda komur ve odun; ocakla
   * ors arasinda su ficisi, orsun yaninda Usta Dursun; sag arkada Usta Sadik
   * tezgahinin yaninda; sag duvarda ficilar, alt koselerde cevher ve kutuk. */
  indoor_smithy: {
    zemin: 'tas',
    boyut: [16, 12],
    spawnlar: { station_forge: [3, 2], station_anvil: [6, 4], npc_trainer: [8, 4], npc_smith: [12, 2] },
    esyalar: [
      e('ic_pencere', 6, 0), e('ic_raf', 9.5, 0), e('ic_raf', 13.5, 0),
      e('kaya_k', 1, 1), e('kaya_k', 1, 2), e('odun', 5.5, 2), e('ic_tezgah', 13.5, 2),
      e('fici', 4, 4), e('odun', 1.5, 5), e('odun', 1.5, 7),
      e('fici', 14, 4), e('fici', 14, 5), e('fici', 13, 5),
      e('kaya_o', 2, 9), e('kaya_k', 1, 10), e('kaya_k', 3, 10), e('kaya_k', 4, 10),
      e('kutuk', 11, 9), e('fici', 13, 9), e('fici', 14, 9), e('fici', 14, 10), e('kaya_o', 12, 10),
      e('ic_paspas', 7.5, 10),
    ],
  },

  /* BAKKAL (16x11): tezgahin ortasinda Tuccar Sabri, tezgah uclarinda mal;
   * arkada kitapliklar, cuvallar ve ficilar; onunde musteri kilimi, yanlarda
   * teshir masalari, cuval ve fici yiginlari. */
  indoor_general_shop: {
    zemin: 'ahsap',
    boyut: [16, 11],
    spawnlar: { npc_merchant: [8, 3] },
    esyalar: [
      e('ic_pencere', 2, 0), e('ic_raf', 8, 0), e('ic_pencere', 13.5, 0),
      e('ic_cuval', 1, 1), e('ic_cuval', 2, 1), e('ic_cuval', 1, 2),
      e('ic_kitaplik', 4.5, 1), e('ic_kitaplik', 11.5, 1),
      e('fici', 13, 1), e('fici', 14, 1), e('fici', 14, 2),
      e('ic_cuval', 5, 3), e('ic_tezgah', 6.5, 3), e('ic_tezgah', 9.5, 3, { ayna: true }), e('fici', 11, 3),
      e('ic_hali_b', 8, 5),
      e('ic_masa', 2.5, 5), e('ic_cuval', 1, 7), e('ic_cuval', 2, 7),
      e('fici', 14, 5), e('ic_masa', 12.5, 7), e('fici', 14, 7),
      e('ic_cuval', 1, 9), e('fici', 14, 9), e('saksi_m', 6, 9), e('saksi_m', 9, 9),
      e('ic_paspas', 7.5, 9),
    ],
  },

  /* ASEVI (16x11): tas mutfak. Arka duvarda ocak ve onunde kilim, iki yaninda
   * hazirlik masalari; altlarinda kamp atesi ve kazan istasyonlari; yanda odun,
   * kilerde fici ve cuval; altta sandalyeli iki yemek masasi. */
  indoor_kitchen: {
    zemin: 'tas',
    boyut: [16, 11],
    spawnlar: { station_campfire: [4, 4], station_cauldron: [11, 4] },
    esyalar: [
      e('ic_raf', 2.5, 0), e('ic_ocak', 7.5, 1), e('ic_raf', 12.5, 0),
      e('fici', 1, 1), e('fici', 1, 2), e('ic_masa', 4.5, 2), e('ic_masa', 10.5, 2),
      e('ic_cuval', 13, 1), e('ic_cuval', 14, 1), e('ic_cuval', 14, 2),
      e('ic_hali_k', 7.5, 3),
      e('odun', 1.5, 4), e('fici', 14, 4),
      e('ic_sandalye', 1, 7), e('ic_masa', 2.5, 7), e('ic_sandalye', 4, 7, { ayna: true }),
      e('ic_sandalye', 11, 7), e('ic_masa', 12.5, 7), e('ic_sandalye', 14, 7, { ayna: true }),
      e('fici', 1, 9), e('fici', 14, 9),
      e('ic_paspas', 7.5, 9),
    ],
  },

  /* HAN (20x14): ahsap. Kapinin karsisinda ocak; kapidan ocaga kilim yolu,
   * ocagin onunde iki koltuk. Sol arkada dokuma tezgahi ve yun cuvallari, sag
   * arkada iki yatak; yolun iki yaninda DAGINIK yemek masalari (8 masa: solda
   * uzun bir sofra, tek sandalyeli kose masasi, farkli satirlarda ikiliyle
   * masalar; kullanici karari 2026-12-09 "masalari biraz dagit"), alt
   * koselerde bira ficilari, kapinin iki yaninda saksilar. */
  indoor_lodge: {
    zemin: 'ahsap',
    boyut: [20, 14],
    spawnlar: { station_loom: [3, 2] },
    esyalar: [
      e('ic_pencere', 3, 0), e('ic_raf', 6.5, 0), e('ic_ocak', 9.5, 1), e('ic_raf', 12.5, 0), e('ic_pencere', 16, 0),
      e('ic_cuval', 1, 1), e('ic_cuval', 1, 2), e('ic_cuval', 5, 2),
      e('ic_hali_b', 9.5, 3), e('ic_sandalye', 8, 2), e('ic_sandalye', 11, 2, { ayna: true }),
      e('ic_hali_b', 9.5, 5), e('ic_hali_b', 9.5, 7), e('ic_hali_b', 9.5, 9),
      e('ic_yatak', 15, 2), e('ic_yatak', 17, 2), e('ic_hali_k', 16, 3), e('ic_cuval', 18, 2),
      // yemek masalari, daginik: sol (sandalye | masa | sandalye)
      e('ic_masa', 6.5, 4), e('ic_sandalye', 8, 4, { ayna: true }),               // tek kisilik
      e('ic_sandalye', 2, 6), e('ic_masa', 3.5, 6), e('ic_masa', 5.5, 6), e('ic_sandalye', 7, 6, { ayna: true }), // uzun sofra
      e('ic_sandalye', 1, 9), e('ic_masa', 2.5, 9), e('ic_sandalye', 4, 9, { ayna: true }),
      e('ic_sandalye', 4, 11), e('ic_masa', 5.5, 11), e('ic_sandalye', 7, 11, { ayna: true }),
      // sag
      e('ic_sandalye', 12, 4), e('ic_masa', 13.5, 4), e('ic_sandalye', 15, 4, { ayna: true }),
      e('ic_sandalye', 11, 7), e('ic_masa', 12.5, 7), e('ic_sandalye', 14, 7, { ayna: true }),
      e('ic_sandalye', 15, 9), e('ic_masa', 16.5, 9), e('ic_sandalye', 18, 9, { ayna: true }),
      e('fici', 18, 5), e('fici', 18, 6),                                       // bira ficilari
      e('fici', 1, 11), e('fici', 2, 11), e('fici', 1, 12),
      e('fici', 18, 11), e('fici', 17, 12), e('fici', 18, 12),
      e('saksi_m', 8, 12), e('saksi_m', 11, 12),
      e('ic_paspas', 9.5, 12),
    ],
  },

  /* TOHUMCU (14x10): ahsap. Tezgahin ortasinda Tohumcu Zehra, onunde kilim;
   * arkada tohum cuvallari ve saksilar, yan duvarlarda saksi siralari,
   * kapinin iki yaninda saksilar. */
  indoor_seed_shop: {
    zemin: 'ahsap',
    boyut: [14, 10],
    spawnlar: { npc_seedsman: [7, 3] },
    esyalar: [
      e('ic_pencere', 3, 0), e('ic_raf', 6.5, 0), e('ic_pencere', 10, 0),
      e('ic_cuval', 1, 1), e('ic_cuval', 2, 1), e('ic_cuval', 1, 2),
      e('saksi_k', 4, 1), e('saksi_m', 5, 1), e('saksi_m', 9, 1), e('saksi_k', 10, 1),
      e('ic_cuval', 11, 1), e('ic_cuval', 12, 1), e('ic_cuval', 12, 2),
      e('ic_tezgah', 5.5, 3), e('ic_tezgah', 8.5, 3, { ayna: true }),
      e('ic_hali_b', 7, 5),
      e('saksi_m', 1, 4), e('saksi_k', 1, 5), e('saksi_m', 1, 6),
      e('saksi_k', 12, 4), e('saksi_m', 12, 5), e('saksi_k', 12, 6),
      e('ic_cuval', 1, 8), e('ic_cuval', 2, 8), e('ic_cuval', 12, 8),
      e('saksi_m', 5, 8), e('saksi_m', 8, 8),
      e('ic_paspas', 6.5, 8),
    ],
  },

  /* KASAP (14x10): tas. Tezgahin ortasinda Kasap Niyazi; arkada et kutugu, et
   * masasi ve salamura ficilari, duvarda raflar; yanlarda tuz cuvallari ve
   * ficilar, kosede odun, kapinin iki yaninda saksilar. */
  indoor_butcher: {
    zemin: 'tas',
    boyut: [14, 10],
    spawnlar: { npc_butcher: [7, 3] },
    esyalar: [
      e('ic_raf', 3.5, 0), e('ic_pencere', 7, 0), e('ic_raf', 10.5, 0),
      e('fici', 1, 1), e('fici', 2, 1), e('fici', 1, 2),
      e('kutuk', 4, 1), e('ic_masa', 10.5, 1), e('fici', 12, 1), e('fici', 12, 2),
      e('ic_tezgah', 5.5, 3), e('ic_tezgah', 8.5, 3, { ayna: true }),
      e('ic_cuval', 1, 5), e('ic_cuval', 1, 6), e('ic_cuval', 2, 6),
      e('fici', 12, 5), e('fici', 12, 6), e('fici', 11, 6),
      e('odun', 1.5, 8), e('fici', 12, 8), e('fici', 11, 8),
      e('saksi_m', 5, 8), e('saksi_m', 8, 8),
      e('ic_paspas', 6.5, 8),
    ],
  },

  /* KIRALIK BINALAR: ici bos, kiraci doldurur. Yalniz duvara asililar,
   * parsel disi alt koseler ve cikis paspasi. */
  indoor_rent_west: {
    zemin: 'ahsap',
    esyalar: [
      e('ic_pencere', 4.5, 0), e('ic_raf', 8.5, 0), e('ic_pencere', 12.5, 0),
      e('fici', 1, 10), e('ic_cuval', 16, 10),
      e('ic_paspas', 8.5, 10),
    ],
  },
  indoor_rent_east: {
    zemin: 'ahsap',
    esyalar: [
      e('ic_raf', 4.5, 0), e('ic_pencere', 8.5, 0), e('ic_raf', 12.5, 0),
      e('ic_cuval', 1, 10), e('fici', 16, 10),
      e('ic_paspas', 8.5, 10),
    ],
  },
  indoor_rent_south: {
    zemin: 'tas',
    esyalar: [
      e('ic_pencere', 4.5, 0), e('ic_raf', 9.5, 0), e('ic_pencere', 14.5, 0),
      e('odun', 1.5, 12), e('fici', 18, 12),
      e('ic_paspas', 9.5, 12),
    ],
  },
};

/* ==========================================================================
 * KURAL DENETIMI
 * ========================================================================== */

const karesi = (x, y) => `${Math.floor(x / K)},${Math.floor(y / K)}`;

/** Dikdortgenin (dunya px) kapladigi kareler. */
function dikdortgenKareleri(r) {
  const out = [];
  for (let ty = Math.floor(r.y / K); ty < Math.ceil((r.y + r.h) / K); ty++) {
    for (let tx = Math.floor(r.x / K); tx < Math.ceil((r.x + r.w) / K); tx++) out.push(`${tx},${ty}`);
  }
  return out;
}

/**
 * Kurulmus haritada tarif kurali (yukarida). map: TiledMap (karo setleri
 * cozulmus); sahne: sahne kimligi (EXTRA_SPAWNS icin). Turkce hata satirlari;
 * bos liste = temiz.
 */
export function kuralHatalari(map, sahne) {
  const korunan = new Map();                 // "x,y" -> neden
  const koru = (k, neden) => { if (!korunan.has(k)) korunan.set(k, neden); };

  for (const z of map.zones) {
    if (z.kind !== 'entry' && z.kind !== 'player_start') continue;
    // Oyuncunun carpisma kutusu (10x6) ayagin ustunde
    for (const k of dikdortgenKareleri({ x: z.x - 5, y: z.y - 6, w: 10, h: 6 })) koru(k, `varış noktası (${z.name})`);
  }
  const spawnlar = [
    ...map.spawns.map((o) => ({ kind: o.kind, ...spawnAyak(o) })),
    ...(EXTRA_SPAWNS[sahne] || []).map((s) => ({ kind: s.kind, x: s.tx * K + K / 2, y: (s.ty + 1) * K })),
  ];
  for (const s of spawnlar) {
    for (let d = 0; d <= 2; d++) koru(karesi(s.x, s.y - 1 + d * K), `${s.kind} ${d ? 'önü' : 'ayağı'}`);
  }
  const cikislar = map.portals.filter((p) => !p.isPoint);
  for (const p of cikislar) for (const k of dikdortgenKareleri(p)) koru(k, `çıkış kapısı (${p.name})`);
  for (const p of map.objectLayers.plots || []) {
    for (const k of dikdortgenKareleri({ x: p.x, y: p.y, w: p.width, h: p.height })) koru(k, `parsel (${p.name})`);
  }

  const out = [];
  const nesneler = nesneleriCoz(map);
  for (const n of nesneler) {
    if (n.x - n.w / 2 < K || n.x + n.w / 2 > (map.width - 1) * K) {
      out.push(`${sahne}: ${n.ad} (nesne ${n.id}) resmi yan duvarın üstüne taşıyor`);
    }
    if (!n.tabanPx) continue;
    for (const [x, y] of tabanHucreleri(n)) {
      const neden = korunan.get(`${x},${y}`);
      if (neden) out.push(`${sahne}: ${n.ad} (nesne ${n.id}) tabanı (${x},${y}) karesinde - ${neden}`);
    }
  }
  const icinde = (n, p) => n.x >= p.x && n.x < p.x + p.w && n.y - 1 >= p.y && n.y - 1 < p.y + p.h;
  if (!cikislar.length) out.push(`${sahne}: çıkış kapısı (exit_door) yok`);
  else if (!nesneler.some((n) => n.ad === 'ic_paspas' && cikislar.some((p) => icinde(n, p)))) {
    out.push(`${sahne}: çıkış paspası (ic_paspas) çıkış kapısının üstünde değil`);
  }
  return out;
}
