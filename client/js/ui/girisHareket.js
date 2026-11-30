/**
 * client/js/ui/girisHareket.js
 * ---------------------------------------------------------------------------
 * GIRIS MANZARASININ HAREKET HESABI - saf, DOM yok (Node testleri dogrudan
 * import eder: tests/ui-gorsel.test.mjs).
 *
 * Burada HICBIR SEY CIZILMEZ. Sadece "bu parca su an nerede, hangi karede"
 * sorusu cevaplanir; cizim PNG parcasinin kendisidir (client/js/ui/giris.js).
 * Donen konumlar TAM SAYI: piksel sanat yarim pikselde bulaniklasir.
 * ---------------------------------------------------------------------------
 */

/** Manzaranin mantiksal olcusu (tools/gen-giris.js ile ayni). */
export const GIRIS_W = 320;
export const GIRIS_H = 180;

/**
 * Ekrani KAPLAYAN tam sayi olcek: tuval en az ekran kadar genis VE yuksek
 * olur, tasan kenar ortadan kirpilir. Kesirli olcek pikselleri bulandirirdi.
 */
export function olcekHesapla(ekranW, ekranH) {
  return Math.max(1, Math.ceil(Math.max(ekranW / GIRIS_W, ekranH / GIRIS_H)));
}

/** x'i [0, w) araligina sarar - negatif de dahil (sola kayan bulut). */
export function sarmala(x, w) {
  return ((x % w) + w) % w;
}

/**
 * Cigdemin sallanma karesi: 0 orta, 1 sola, 2 saga egik.
 * `faz` her cicegin kendi gecikmesi (yan yana iki cicek ayni anda egilmesin),
 * `ruzgar` hepsine ortak itis (-1..1).
 */
export function cicekKaresi(t, faz, ruzgar) {
  const s = Math.round(Math.sin(t * 2.2 + faz) * 0.8 + ruzgar * 0.6);
  return s === 0 ? 0 : s < 0 ? 1 : 2;
}

/**
 * Ruzgarla ucusan parca (tac yapragi, safran teli, yaprak): saga suzulur,
 * ekranin sagindan cikinca solundan girer, dikeyde dalgalanir.
 * @param p { x0, y0, v (px/sn), faz, genlik (px) }
 */
export function parcaKonumu(p, t, W) {
  return {
    x: Math.round(sarmala(p.x0 + t * p.v, W + 10)) - 5,
    y: Math.round(p.y0 + Math.sin(t * 1.8 + p.faz) * p.genlik),
  };
}

/** Tekrarlanabilir rastgele (0..1) - uretici aracla ayni tohum ailesi. */
export function tohum(a, b) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
