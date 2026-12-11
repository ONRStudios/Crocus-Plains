/**
 * tools/dunya/sahiplik.js
 * ---------------------------------------------------------------------------
 * YENI URETECLERIN SAHIPLENDIGI DOSYALAR.
 *
 * tools/gen-placeholder-assets.js eski yer tutucu cizimleri ayni dosya adlarina yazar
 * (resources/tree_oak.png, characters/base_light.png ...). Bu dosyalarin yeni tarzdaki
 * halini artik yeni ureteclerin biri uretir; yer tutucu uretec onlari --force ile de
 * EZMEZ, yalniz "atlandi" der.
 *   - kaynak/istasyon cizimleri: tools/gen-meadow-kaynak.js (tablo kaynakSeti.js)
 *   - karakter katmanlari: tools/gen-karakter.js (tablo karakterSeti.js). Karakter
 *     klasorunun TAMAMI (her PNG ve _LAYOUT.txt) onek kuraliyla sahipli: tabloya
 *     henuz girmemis eski bir katman da yer tutucu cizimle ezilmez.
 * Liste tablolardan turetilir: tabloya yeni bir cizim eklemek onu kendiliginden sahiplenir.
 *
 *   SAHIPLENILEN   'assets/sprites/...' yollari: her cizimin .png'si ve maskesi (.yuzey.png)
 *   sahipliMi(rel) proje kokune gore yol (Windows ters bolusu de olur)
 *   sahibi(rel)    dosyanin ureteci ('gen:kaynak' | 'gen:karakter') ya da null
 *   atlanirMi(rel, varMi, force)  yer tutucu uretecin yazma karari (saf, testli)
 * ---------------------------------------------------------------------------
 */
import { KAYNAKLAR } from './kaynakSeti.js';
import { KARAKTER_KATMANLARI } from './karakterSeti.js';

const yol = (dosya) => `assets/sprites/${dosya}`;
const KARAKTER_KLASORU = yol('characters/');

const KAYNAK_DOSYALARI = KAYNAKLAR.flatMap((k) => [
  yol(k.dosya), ...(k.maske ? [yol(k.dosya.replace(/\.png$/, '.yuzey.png'))] : []),
]);
const KARAKTER_DOSYALARI = [
  ...KARAKTER_KATMANLARI.map((k) => `${KARAKTER_KLASORU}${k.dosya}.png`),
  `${KARAKTER_KLASORU}_LAYOUT.txt`,
];

export const SAHIPLENILEN = [...KAYNAK_DOSYALARI, ...KARAKTER_DOSYALARI];

const KAYNAK_KUMESI = new Set(KAYNAK_DOSYALARI);
const duzelt = (rel) => String(rel).replace(/\\/g, '/').replace(/^\.\//, '');

/** Dosyanin yeni ureteci (proje kokune gore yol); sahipsizse null. */
export function sahibi(rel) {
  const r = duzelt(rel);
  if (r.startsWith(KARAKTER_KLASORU)) return 'gen:karakter';
  return KAYNAK_KUMESI.has(r) ? 'gen:kaynak' : null;
}

/** Bu dosya (proje kokune gore yol) yeni bir uretecin mi? */
export const sahipliMi = (rel) => sahibi(rel) !== null;

/**
 * Yer tutucu uretec (tools/gen-placeholder-assets.js) bu dosyayi yazmali mi?
 *   'sahipli' -> yeni uretecin dosyasi: force olsa da yazilmaz
 *   'var'     -> dosya zaten var ve force yok: yazilmaz
 *   false     -> yazilir
 */
export const atlanirMi = (rel, varMi, force) => (sahipliMi(rel) ? 'sahipli' : varMi && !force ? 'var' : false);
