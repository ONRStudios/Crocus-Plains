/**
 * tools/dunya/icMekanTarif.js
 * ---------------------------------------------------------------------------
 * IC MEKAN TARIFI - on ic mekanin malzemesi ve esyalari. tools/gen-ic-mekan.js
 * okur; zonlar, spawnlar ve parseller burada DEGIL, haritanin kendisinde
 * (uretec onlari aynen korur).
 *
 *   IC_TARIF[sahne] = { zemin: 'ahsap' | 'tas', esyalar: [{ ad, tx, ty, ayna? }] }
 *
 *   zemin  : eski haritanin zemini (wood_floor -> ahsap, stone_floor -> tas);
 *            arka duvarin yuzu de ayni malzemeden.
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

  /* DEMIRCI: tas atolye. Ocagin solunda odun yiginlari, ortsun yaninda su
   * ficilari, duvarda raflar; usta Sadik tezgahinin yaninda, kosede cevher. */
  indoor_smithy: {
    zemin: 'tas',
    esyalar: [
      e('ic_pencere', 4.5, 0), e('ic_raf', 9.5, 0), e('ic_raf', 14.5, 0),
      e('odun', 1.5, 3), e('odun', 1.5, 5), e('fici', 3, 1),
      e('fici', 16, 5), e('fici', 17, 5), e('fici', 17, 4),
      e('ic_tezgah', 17.5, 8),
      e('odun', 1.5, 11), e('fici', 3, 11),
      e('kaya_o', 17, 11), e('kaya_k', 18, 11), e('kaya_k', 16, 11),
      e('ic_paspas', 9.5, 12),
    ],
  },

  /* BAKKAL: tezgahin ortasinda Tuccar Sabri, tezgah uclarinda mal; arkada
   * raflar, cuvallar ve ficilar; onunde musteri kilimi. */
  indoor_general_shop: {
    zemin: 'ahsap',
    esyalar: [
      e('ic_raf', 3.5, 0), e('ic_pencere', 7, 0), e('ic_raf', 10, 0), e('ic_pencere', 13, 0), e('ic_raf', 16.5, 0),
      e('ic_cuval', 1, 1), e('ic_cuval', 2, 1), e('ic_cuval', 1, 2),
      e('fici', 17, 1), e('fici', 18, 1), e('fici', 18, 2),
      e('ic_cuval', 7, 5), e('ic_tezgah', 8.5, 5), e('ic_tezgah', 11.5, 5, { ayna: true }), e('fici', 13, 5),
      e('ic_hali_b', 10, 7),
      e('ic_cuval', 1, 9), e('ic_cuval', 1, 10), e('fici', 18, 9), e('fici', 18, 10),
      e('ic_paspas', 9.5, 12),
    ],
  },

  /* ASEVI: tas mutfak. Arka duvarda ocak ve hazirlik masasi, iki yaninda
   * kazan ve kamp atesi istasyonlari; altta sandalyeli iki yemek masasi. */
  indoor_kitchen: {
    zemin: 'tas',
    esyalar: [
      e('ic_raf', 3.5, 0), e('ic_ocak', 8.5, 1), e('ic_raf', 13.5, 0),
      e('fici', 1, 1), e('fici', 2, 1), e('ic_masa', 5.5, 2),
      e('ic_cuval', 15, 1), e('ic_cuval', 16, 1), e('ic_cuval', 16, 2),
      e('ic_sandalye', 2, 9), e('ic_masa', 3.5, 9), e('ic_sandalye', 5, 9, { ayna: true }),
      e('ic_sandalye', 12, 9), e('ic_masa', 13.5, 9), e('ic_sandalye', 15, 9, { ayna: true }),
      e('fici', 1, 12), e('fici', 16, 12),
      e('ic_paspas', 8.5, 12),
    ],
  },

  /* HAN: ahsap. Kapinin karsisinda ocak, onunde kilim ve iki koltuk; sagda
   * iki yatak, solda dokuma tezgahi ve yun cuvallari; altta iki yemek masasi,
   * koselerde bira ficilari. */
  indoor_lodge: {
    zemin: 'ahsap',
    esyalar: [
      e('ic_pencere', 2.5, 0), e('ic_raf', 5.5, 0), e('ic_ocak', 10.5, 1), e('ic_pencere', 14.5, 0), e('ic_pencere', 18, 0),
      e('ic_hali_b', 10.5, 3), e('ic_sandalye', 8, 2), e('ic_sandalye', 13, 2, { ayna: true }),
      e('ic_yatak', 17, 2), e('ic_yatak', 19, 2), e('ic_hali_k', 18, 3),
      e('ic_cuval', 3, 5), e('ic_cuval', 4, 5),
      e('ic_sandalye', 3, 9), e('ic_masa', 4.5, 9), e('ic_sandalye', 6, 9, { ayna: true }),
      e('ic_sandalye', 14, 9), e('ic_masa', 15.5, 9), e('ic_sandalye', 17, 9, { ayna: true }),
      e('fici', 1, 12), e('fici', 2, 12), e('fici', 1, 13),
      e('fici', 20, 12), e('fici', 19, 13), e('fici', 20, 13),
      e('ic_paspas', 10.5, 14),
    ],
  },

  /* TOHUMCU: ahsap. Tezgahin ortasinda Tohumcu Zehra; arkada tohum cuvallari,
   * pencerelerin altinda, yan duvarlarda ve kapinin iki yaninda saksilar. */
  indoor_seed_shop: {
    zemin: 'ahsap',
    esyalar: [
      e('ic_pencere', 4, 0), e('ic_raf', 9, 0), e('ic_pencere', 14, 0),
      e('saksi_k', 3, 1), e('saksi_m', 4, 1), e('saksi_k', 5, 1),
      e('saksi_m', 13, 1), e('saksi_k', 14, 1), e('saksi_m', 15, 1),
      e('ic_cuval', 1, 3), e('ic_cuval', 2, 3), e('ic_cuval', 1, 4),
      e('ic_cuval', 15, 3), e('ic_cuval', 16, 3), e('ic_cuval', 16, 4),
      e('ic_tezgah', 7.5, 5), e('ic_tezgah', 10.5, 5, { ayna: true }),
      e('saksi_m', 1, 7), e('saksi_k', 1, 8), e('saksi_k', 16, 7), e('saksi_m', 16, 8),
      e('ic_cuval', 1, 11), e('ic_cuval', 2, 11), e('ic_cuval', 16, 11),
      e('saksi_m', 7, 12), e('saksi_m', 10, 12),
      e('ic_paspas', 8.5, 12),
    ],
  },

  /* KASAP: tas. Tezgahin ortasinda Kasap Niyazi; arkada et masasi, et kutugu
   * ve salamura ficilari, duvarda raflar. */
  indoor_butcher: {
    zemin: 'tas',
    esyalar: [
      e('ic_raf', 4.5, 0), e('ic_raf', 13.5, 0),
      e('fici', 1, 1), e('fici', 2, 1), e('fici', 1, 2),
      e('ic_masa', 13.5, 2), e('kutuk', 11, 2), e('fici', 16, 1), e('fici', 16, 2),
      e('ic_tezgah', 7.5, 5), e('ic_tezgah', 10.5, 5, { ayna: true }),
      e('odun', 1.5, 10), e('fici', 1, 11), e('fici', 16, 10), e('fici', 16, 11),
      e('ic_paspas', 8.5, 12),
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
