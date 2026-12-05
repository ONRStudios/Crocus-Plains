/**
 * tools/dunya/sahiplik.js
 * ---------------------------------------------------------------------------
 * YENI URETECLERIN SAHIPLENDIGI DOSYALAR.
 *
 * tools/gen-placeholder-assets.js eski yer tutucu cizimleri ayni dosya adlarina yazar
 * (resources/tree_oak.png ...). Bu dosyalarin yeni tarzdaki halini artik
 * tools/gen-meadow-kaynak.js uretir; yer tutucu uretec onlari --force ile de EZMEZ,
 * yalniz "atlandi" der. Liste tablodan (kaynakSeti.js) turetilir: tabloya yeni bir
 * cizim eklemek onu kendiliginden sahiplenir.
 *
 *   SAHIPLENILEN   'assets/sprites/...' yollari: her cizimin .png'si ve maskesi (.yuzey.png)
 *   sahipliMi(rel) proje kokune gore yol (Windows ters bolusu de olur)
 *   atlanirMi(rel, varMi, force)  yer tutucu uretecin yazma karari (saf, testli)
 * ---------------------------------------------------------------------------
 */
import { KAYNAKLAR } from './kaynakSeti.js';

const yol = (dosya) => `assets/sprites/${dosya}`;

export const SAHIPLENILEN = KAYNAKLAR.flatMap((k) => [
  yol(k.dosya), ...(k.maske ? [yol(k.dosya.replace(/\.png$/, '.yuzey.png'))] : []),
]);

const KUME = new Set(SAHIPLENILEN);

/** Bu dosya (proje kokune gore yol) yeni bir uretecin mi? */
export const sahipliMi = (rel) => KUME.has(String(rel).replace(/\\/g, '/').replace(/^\.\//, ''));

/**
 * Yer tutucu uretec (tools/gen-placeholder-assets.js) bu dosyayi yazmali mi?
 *   'sahipli' -> yeni uretecin dosyasi: force olsa da yazilmaz
 *   'var'     -> dosya zaten var ve force yok: yazilmaz
 *   false     -> yazilir
 */
export const atlanirMi = (rel, varMi, force) => (sahipliMi(rel) ? 'sahipli' : varMi && !force ? 'var' : false);
