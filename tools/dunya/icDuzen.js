/**
 * tools/dunya/icDuzen.js
 * ---------------------------------------------------------------------------
 * ic_zemin karo setinin DUZENI: hangi karo hangi satirda, sutunda.
 * Uretici (tools/gen-ic-zemin.js), ic mekan ureteci ve testler ayni sayilari
 * buradan alir; sayilar iki yerde elle tekrarlanmaz.
 *
 * PNG duzeni (256 x 48, 16 sutun, 3 satir; 8-15. sutunlar bos):
 *   satir 0 : tam dolu zemin.  sutun 0-3 `ahsap` cesitleri, 4-7 `tas` cesitleri
 *             (Tiled `probability` cim gibi: IC_OLASILIK).
 *   satir 1 : tam dolu duvar yuzu (arka duvar). sutun 0-3 `duvar_ahsap`, 4-7 `duvar_tas`.
 *             Tek 16 px satirda butun duvar: ustte kapak bandi (duvarin ustu, kenar
 *             karolarinin kapagiyla ayni), altinda yuz, en altta supurgelik.
 *   satir 2 : `duvar_kenar` - sutun 0 sol, 1 sag, 2 alt, 3 sol-alt kose, 4 sag-alt kose,
 *             5 sol-ust kose, 6 sag-ust kose.
 *
 * KENARLAR USTE BINER: kenar ve kose karolari duvarin ustunu (kapak) cizer, kalani
 * saydamdir; alttaki katman gorunur. Sol, sag, alt kenar ve alt koseler zeminin
 * ustune konur (odanin ic tarafinda zemin ve sol duvarin golgesi gorunur).
 * UST KOSELER (solUst, sagUst) arka duvar sirasindadir ve DUVAR YUZUNUN ustune
 * biner: kose hucresinde alttaki katmanda duvar yuzu karosu olmali (or. zemin
 * katmaninin ust sirasi duvar yuzu); ic taraflarinda duvar yuzu, ustune sol
 * duvarin golgesi gorunur. Kenar seti ahsap ve tas duvarda ortaktir.
 *
 * Tipik oda (W x H karo):  satir 0 duvar yuzu (koselerde ust kose),
 *   sutun 0 / W-1 sol / sag kenar, satir H-1 alt kenar (koselerde alt kose).
 * ---------------------------------------------------------------------------
 */

export const IC = {
  sutun: 16,
  satirSayisi: 3,
  cesit: 4,
  satir: { zemin: 0, duvar: 1, kenar: 2 },
  turSutun: { ahsap: 0, tas: 4 },
};

/** Zemin cesitlerinin secilme olasiligi (Tiled probability; meadow_zemin cimi gibi). */
export const IC_OLASILIK = [0.45, 0.25, 0.15, 0.15];

/** Kenar yonleri, sutun sirasiyla (satir 2). */
export const KENAR_YONLERI = ['sol', 'sag', 'alt', 'solAlt', 'sagAlt', 'solUst', 'sagUst'];

const turSutunu = (tur) => {
  const s = IC.turSutun[tur];
  if (s === undefined) throw new Error(`bilinmeyen ic mekan malzemesi: ${tur}`);
  return s;
};
const cesitSutunu = (cesit) => {
  if (!Number.isInteger(cesit) || cesit < 0 || cesit >= IC.cesit) throw new Error(`gecersiz cesit: ${cesit}`);
  return cesit;
};

/** Zemin karosu (satir 0). tur: 'ahsap' | 'tas'; cesit 0..3. */
export const icZeminId = (tur, cesit) => IC.satir.zemin * IC.sutun + turSutunu(tur) + cesitSutunu(cesit);

/** Arka duvar yuzu karosu (satir 1). tur: 'ahsap' | 'tas'; cesit 0..3. */
export const icDuvarId = (tur, cesit) => IC.satir.duvar * IC.sutun + turSutunu(tur) + cesitSutunu(cesit);

/** Duvar kenari / kosesi (satir 2). yon: KENAR_YONLERI'nden biri. */
export function icKenarId(yon) {
  const s = KENAR_YONLERI.indexOf(yon);
  if (s < 0) throw new Error(`bilinmeyen duvar kenari: ${yon}`);
  return IC.satir.kenar * IC.sutun + s;
}

/** Karo tipi (tsj `type`): satir/sutundan; bos sutunda null. */
export function icKaroTipi(id) {
  const satir = Math.floor(id / IC.sutun), sutun = id % IC.sutun;
  if (satir === IC.satir.kenar) return sutun < KENAR_YONLERI.length ? 'duvar_kenar' : null;
  if (satir !== IC.satir.zemin && satir !== IC.satir.duvar) return null;
  if (sutun >= IC.turSutun.tas + IC.cesit) return null;
  const tur = sutun < IC.turSutun.tas ? 'ahsap' : 'tas';
  return satir === IC.satir.zemin ? tur : `duvar_${tur}`;
}
