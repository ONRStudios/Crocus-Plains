/**
 * tools/dunya/karakter/sac.js
 * ---------------------------------------------------------------------------
 * SAC KATMANI - kisa ve uzun sac, taslagin onden karakterinin sac tarzinda
 * (ust koselerde acik ton, gerisi ana ton).
 *
 * Her bicim yon basina bir izgaradir: 18 sutun (figur sutunu -1..16; uzun sac figur
 * kutusunun disina 1 px tasabilir) ve satir 0 kafanin tepe satiri (iskeletin `tepe`
 * capasi). Adim pozunda kafa 1 px indigi icin sac da tepeyle birlikte iner.
 * Asagi ve yukari bakis sol yari + aynasi; sol bakis sag bakisin aynasi (K2).
 *
 * Harfler: A acik ton, h ana ton, G koyu ton, k anahat (INK), . dokunulmaz.
 * Sac iskeletin `s` (sac yeri) bolgesinin TAMAMINI her yon ve pozda orter; modul
 * yuklenirken denetlenir. Figurun disina tasan sac kendi anahattini cizer.
 *
 *   sacCiz(bicim, renk)  bicim: 'kisa' | 'uzun', renk: { A, h, G }  -> Tuval(128, 128)
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { YONLER, POZLAR, figur, bolgePikselleri } from './iskelet.js';
import { katmanCiz } from './katman.js';

const SAC_EN = 18, SOL_PAY = 1;   // izgara sutun 0 = figur sutunu -1
const ayna = (s) => [...s].reverse().join('');
const tamamla = (yari) => yari + ayna(yari);   // sol yari (sutun -1..7) + aynasi

/* KISA SAC - yalniz sac yeri (taslak: koselerde acik ton). */
const KISA = {
  asagi: [
    '.........', '.....AAhh', '...AAhhhh', '...Ahhhhh', '...hhhhhh', '...hhhhhh',
    '...hh..hh', '...h.....',
  ].map(tamamla),
  yukari: [
    '.........', '.....AAhh', '...AAhhhh', '...Ahhhhh', '...hhhhhh', '...hhhhhh',
    '...hhhhhh', '...hhhhhh', '...hhhhhh', '...hhhhhh', '...Ghhhhh', '....GGhhh',
  ].map(tamamla),
  sag: [
    '..................',
    '.....hAAAhhh......',
    '...AAhhhhhhhh.....',
    '...Ahhhhhhhhh.....',
    '...hhhhhhhhhh.....',
    '...hhhhhhhhhh.....',
    '...hhhhhhhhh......',
    '...hhhhhhh........',
    '...hhhhh..........',
    '...Ghhhh..........',
    '...Ghhh...........',
    '....Ghh...........',
  ],
};

/* UZUN SAC - kafanin iki yanindan omuza iner (asagi), sirtin ustunu orter (yukari),
 * yan bakista ensenin altina, sirta duser. */
const UZUN = {
  asagi: [
    '.........', '.....AAhh', '...AAhhhh', '.khAhhhhh', '.khhhhhhh', '.khhhhhhh',
    '.khhh..hh', '.khh.....', '.kh......', '.kh......', '.kG......', '.kGh.....',
    '.kGhh....', '.kGG.....',
  ].map(tamamla),
  yukari: [
    '.........', '.....AAhh', '...AAhhhh', '.khAhhhhh', '.khhhhhhh', '.khhhhhhh',
    '.khhhhhhh', '.khhhhhhh', '.khhhhhhh', '.khhhhhhh', '.khhhhhhh', '.khhhhhhh',
    '.kGhhhhhh', '.kGGhhhhh', '.....GhGh',
  ].map(tamamla),
  sag: [
    '..................',
    '.....hAAAhhh......',
    '...AAhhhhhhhh.....',
    '.khAhhhhhhhhh.....',
    '.khhhhhhhhhhh.....',
    '.khhhhhhhhhhh.....',
    '.khhhhhhhhhh......',
    '.khhhhhhhh........',
    '.khhhhhh..........',
    '.khhhhhh..........',
    '.kGhhhh...........',
    '.kGhhhh...........',
    '.kGGhh............',
    '.kGGhh............',
    '..kGGh............',
    '...kk.............',
  ],
};

export const SAC_BICIMLERI = { kisa: KISA, uzun: UZUN };

const izgara = (bicim, yon) => (yon === 'sol' ? bicim.sag.map(ayna) : bicim[yon]);

/* Bicim denetimi: modul yuklenirken - sac yerinde delik birakan bicim katman uretmesin. */
for (const [ad, bicim] of Object.entries(SAC_BICIMLERI)) {
  for (const yon of YONLER) {
    const iz = izgara(bicim, yon);
    for (const s of iz) {
      if (s.length !== SAC_EN) throw new Error(`Saç biçimi ${ad}/${yon}: ${SAC_EN} karakter olmayan satır "${s}"`);
      for (const h of s) if (!'.AhGk'.includes(h)) throw new Error(`Saç biçimi ${ad}/${yon}: bilinmeyen harf "${h}"`);
    }
    for (const poz of POZLAR) {
      const f = figur(yon, poz), tepe = f.capa.tepe[1];
      const delik = bolgePikselleri(yon, poz, 's').filter(([x, y]) => {
        const h = (iz[y - tepe] || '')[x - f.x0 + SOL_PAY];
        return !h || !'AhG'.includes(h);
      });
      if (delik.length) throw new Error(`Saç biçimi ${ad}/${yon}/${poz}: saç yeri örtülmüyor (${delik.map((p) => p.join(',')).join(' ')})`);
    }
  }
}

/** Sac katmani: bicim (kisa/uzun) ve renk ({ A: acik, h: ana, G: koyu }). */
export function sacCiz(bicimAdi, renk) {
  const bicim = SAC_BICIMLERI[bicimAdi];
  if (!bicim) throw new Error(`Bilinmeyen saç biçimi: ${bicimAdi} (${Object.keys(SAC_BICIMLERI).join(', ')})`);
  const harita = { k: INK, ...renk };
  return katmanCiz((t, ox, oy, yon, kare, fig) => {
    const tepe = fig.capa.tepe[1];   // sac kafanin tepesine oturur (adimda 1 px asagi)
    izgara(bicim, yon).forEach((s, gy) => [...s].forEach((h, i) => {
      if (h !== '.') t.koy(ox + fig.x0 - SOL_PAY + i, oy + tepe + gy, harita[h]);
    }));
  });
}
