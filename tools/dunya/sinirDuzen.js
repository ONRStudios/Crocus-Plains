/**
 * tools/dunya/sinirDuzen.js
 * ---------------------------------------------------------------------------
 * sinir_zemin karo setinin DUZENI (tek kaynak): sinir fircalari orman, ucurum
 * ve kaya yigini. Uretici (tools/gen-sinir-zemin.js), cizim (tools/dunya/sinir.js),
 * carpisma araci ve testler ayni sayilari buradan alir.
 *
 * PNG duzeni (256 x 432, 16 sutun, 9 satir; her karo 16 x 48):
 *   satir 0-2 : orman   (satir = cesit)
 *   satir 3-5 : ucurum
 *   satir 6-8 : kaya
 *   Sutun = KOSE BITI (SolUst=1 SagUst=2 SolAlt=4 SagAlt=8); sutun 0 bos,
 *   sutun 15 ic (dolu) - meadow_zemin ile ayni.
 *
 * Uzun karo: karonun KENDI hucresi resmin alt 16 pikseli (y 32..47); ustu
 * (y 0..31) tasma alani. Tiled uzun karoyu hucrenin altina hizalar ve yukari
 * tasirir; istemci de oyle cizer.
 * ---------------------------------------------------------------------------
 */

export const SINIR = {
  sutun: 16,
  cesit: 3,
  karoW: 16,
  karoH: 48,
  hucre: 16,
  setler: ['orman', 'ucurum', 'kaya'],
  satir: { orman: 0, ucurum: 3, kaya: 6 },
  satirSayisi: 9,
};

/** Ic karonun (bit 15) uc cesidinin Tiled olasiligi: genis bantta tekrar goze batmasin. */
export const IC_OLASILIK = [0.55, 0.3, 0.15];

/** Gecis karosunun yerel id'si. set: orman|ucurum|kaya; bit 0..15; cesit 0..2. */
export const sinirId = (set, bit, cesit) => (SINIR.satir[set] + cesit) * SINIR.sutun + bit;

/** Yerel id -> { set, bit, cesit }; karo setinin disindaysa null. */
export function sinirCoz(local) {
  if (!Number.isInteger(local) || local < 0 || local >= SINIR.sutun * SINIR.satirSayisi) return null;
  const satir = Math.floor(local / SINIR.sutun), bit = local % SINIR.sutun;
  const set = SINIR.setler.find((s) => satir >= SINIR.satir[s] && satir < SINIR.satir[s] + SINIR.cesit);
  return set ? { set, bit, cesit: satir - SINIR.satir[set] } : null;
}

/**
 * Sinirin carpisma turu (meadow_engel ENGEL_TURLERI'nden): ucu de 'duvar', isigi
 * TAM keser - gece fener isigi sinirin arkasina sizmaz. 'govde' olmaz: golge
 * tablosunda (data/tile_shadows.json) govdenin golgesi karenin ortasinda kucuk bir
 * leke, kismi kare isini durdurmaz; orman bandinin sutun aralarindan isik gecerdi.
 *
 * ISTISNA, on yuz: guneye bakan kare ve hemen kuzeyindeki kare 'alcak' olur
 * (yurunmez ama isigi gecirir; fener dibindeki agac ya da ucurum yuzu aydinlanir),
 * yeter ki onlarin da kuzeyinde 'duvar' kalan bir sinir karesi olsun; haritanin
 * dis halkasindaki kare hep 'duvar'. Isik hala
 * obur tarafa gecmez (tools/dunya/sizinti.js isikSizintisiBul). Kural:
 * tools/dunya/harita.js carpismaOto.
 */
export const SINIR_ENGEL = { orman: 'duvar', ucurum: 'duvar', kaya: 'duvar' };

/** Kose biti guneye bakiyor mu: dolu ust kose sayisi alttan cok (yan kenar 5 ve 10 bakmaz). */
export const guneyeBakar = (bit) => (bit & 1) + ((bit >> 1) & 1) > ((bit >> 2) & 1) + ((bit >> 3) & 1);

/** Karonun tsj `type` alani (TiledMap karo adini buradan okur; M paneli rengi de). */
export const sinirTuru = (set) => 'sinir_' + set;
