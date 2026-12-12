/**
 * tools/dunya/karakter/sirt.js
 * ---------------------------------------------------------------------------
 * SIRT ESYALARI - deri sirt cantasi, kucuk kese, sadak (ahsap ve demir uclu ok).
 *
 * Katman sirasi K1: sirt gogus ve elden SONRA, sac/basliktan ONCE cizilir. Bu yuzden:
 *   asagi ve yan bakis  esya govdenin ARKASINDA: siluetin icine dusen pikselleri silinir
 *                       (arkadaKirp); yalniz kayis pikselleri (esya.kayis harfleri)
 *                       govdenin ustunde kalir. Siluetten tasan kisim (sadagin oklari,
 *                       cantanin yan bakista arkasi) gorunur.
 *   yukari bakis        sirt kameraya: kirpilmaz, esya govdenin ustunde, sacin altinda
 *                       (uzun sac cantanin ustune duser).
 *
 * Her esya yon basina bir izgaradir (asagi, yukari, sag; sol = ayna(sag), K2) ve izgaranin
 * capa'si ([gx, gy]; izgara disinda olabilir) figurun `sirt` tutma noktasina oturur: adim
 * pozunda govde 1 px indigi icin esya da iner. Asagi bakis izgarasi yalniz gorunecek
 * pikselleri (kayis) tasir: govdenin arkasinda kalan bicim cizilmez, adimda bacak
 * arasindan sizmasin.
 *
 * Harfler: k anahat (INK), . bos; digerleri esyanin paletinden. Modul yuklenirken denetlenir:
 * satirlar esit, harfler palette, pikseller hucrede; kayis ve yukari bakis pikselleri kafa
 * bolgesine (s,d,D,y,g,m) girmez.
 *
 *   sirtCiz(t, ox, oy, fig, cizim, kayislar)   cizim: { yon, satirlar, renk, capa }
 *                                              kayislar: korunan hucre pikselleri [[x, y]]
 *   sirtKatmani(esya)  -> Tuval(128, 128)      esya: SIRT_ESYALARI'ndan biri
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { HUCRE, YONLER, POZLAR, KAFA_SATIRI, figur } from './iskelet.js';
import { katmanCiz, arkadaKirp } from './katman.js';

const KAFA = 'sdDygm';
const ayna = (s) => [...s].reverse().join('');

/* --- paletler (ikon paletinin deri tonlari, K6 demir) ---------------------------- */
const DERI = { a: '#c58a56', A: '#94603a', B: '#6a4026', C: '#4a2c1c' };
const KAYIS = { S: '#6a4026' };   // orta koyu deri: anahat gibi degil, kayis gibi okunsun
const TOKA = { Z: '#c2c6cc' };
const OK = { o: '#d8a466' };
const CAKMAK = { u: '#8a8178', U: '#4f4842' };   // ahsap ok: koyu, sicak cakmak tasi uc
const DEMIR_UC = { u: '#c2c6cc', U: '#8a8f98' };  // demir uclu ok: parlak, soguk K6 demir

/* ==========================================================================
 * IZGARALAR - hucre koordinatlari acik poz icindir. Sirt capasi: asagi ve yukari bakista
 * (15, 26) govdenin ortasi, yan bakista (sag) (12, 26) govdenin arka kenari.
 * ========================================================================== */

/* DERI SIRT CANTASI - yukari bakista sirtin ustunu orter (x 11..20, y 24..29): kapak (a/A),
 * koyu kapak kenari ve metal toka, alt govde; ust koselerde omuza cikan kayislar. Toka
 * satiri y 27: uzun sac sirti y 25'e (ortada y 26) kadar orter, toka ve alt govde sacin
 * altindan gorunur. Asagi bakista yalniz gogusten inen iki omuz kayisi (x 13 ve 18, 6
 * piksel), yan bakista arkada canta ve omuzdan inen kayis. */
const CANTA = {
  asagi: { capa: [2, 2], satirlar: [
    'S....S',
    'S....S',
    'S....S',
  ] },
  yukari: { capa: [4, 2], satirlar: [
    '.SkkkkkkS.',
    'kaAAAAAABk',
    'kAAAAAAABk',
    'kCCCZZCCCk',
    'kaAAAAABBk',
    '.kkkkkkkk.',
  ] },
  sag: { capa: [5, 3], satirlar: [
    '.kkkk..',
    'kaAABkS',
    'kAAABkS',
    'kCCZCkS',
    'kAAABk.',
    'kAABBk.',
    '.kkkk..',
  ] },
};

/* SADAK - sirtta capraz deri kilif (Q/q, agzi R; sag kalcadan sol omuza), agzindan iki ok
 * (o) cikar, uclari (U taban, u sivri uc) sol omzun ustunden kafanin YANINDA gorunur:
 * asagi bakista ekranin sagi (x 23..26, uzun sacin disinda x >= 24), yukari bakista solu.
 * Oklarin kafanin arkasindan gecen kismi cizilmez (yukari bakista sac ustte, asagi ve yan
 * bakista siluetle kirpilir): yuzun ustune hic dusmez. Asagi bakista gogusten capraz gecen
 * kayis kayis pikselidir. Ahsap ve demir sadak ayni; yalniz ok ucunun rengi farkli. */
const SADAK = {
  asagi: { capa: [0, 12], satirlar: [
    '...........u',
    '..........U.',
    '.........o.u',
    '........o.U.',
    '.........o..',
    '........o...',
    '............',
    '............',
    '............',
    '............',
    '....S.......',
    '...S........',
    '..S.........',
    '.S..........',
    'S...........',
  ] },
  yukari: { capa: [10, 12], satirlar: [
    'u..............',
    '.U.............',
    'u.o............',
    '.U.o...........',
    '..o............',
    '...o...........',
    '...............',
    '...............',
    '...............',
    '...............',
    '.......kRRk....',
    '........kQqk...',
    '.........kQqk..',
    '..........kQqk.',
    '...........kQqk',
    '............kkk',
  ] },
  sag: { capa: [7, 10], satirlar: [
    'u........',
    '.U.......',
    'u.o......',
    '.U.o.....',
    '..o.o....',
    '...o.o...',
    '...kRRk..',
    '...kQqk..',
    '...kQqk..',
    '....kQqk.',
    '....kQqk.',
    '.....kQqk',
    '.....kQqk',
    '......kk.',
  ] },
};

/* KUCUK KESE - kalcada (yukari bakista sag kalca) kapakli kucuk torba, tek kayis
 * sol omza capraz cikar. Asagi bakista yalniz gogusten gecen kayis. */
const KESE = {
  asagi: { capa: [-1, 2], satirlar: [
    '...S',
    '..S.',
    '.S..',
    'S...',
  ] },
  yukari: { capa: [2, 2], satirlar: [
    'SS.......',
    '..S......',
    '...Skkkk.',
    '...kaAAAk',
    '...kCZCCk',
    '...kAAABk',
    '....kkkk.',
  ] },
  sag: { capa: [3, 1], satirlar: [
    '....S',
    '.kkkS',
    'kaAk.',
    'kCZk.',
    'kABk.',
    '.kk..',
  ] },
};

const sadak = (uc) => ({ renk: { ...DERI, ...KAYIS, ...OK, ...uc, Q: DERI.A, q: DERI.B, R: DERI.a }, kayis: 'S', ...SADAK });

export const SIRT_ESYALARI = {
  canta: { renk: { ...DERI, ...KAYIS, ...TOKA }, kayis: 'S', ...CANTA },
  kese: { renk: { ...DERI, ...KAYIS, ...TOKA }, kayis: 'S', ...KESE },
  sadakAhsap: sadak(CAKMAK),
  sadakDemir: sadak(DEMIR_UC),
};

/* ========================================================================== */

/** Gorunumun izgarasi ve capasi: sol = ayna(sag). */
export function sirtGorunum(esya, yon) {
  const g = esya[yon === 'sol' ? 'sag' : yon];
  if (yon !== 'sol') return g;
  const en = g.satirlar[0].length;
  return { satirlar: g.satirlar.map(ayna), capa: [en - 1 - g.capa[0], g.capa[1]] };
}

/** Izgaranin hucre uzayindaki pikselleri ('.' haric): [{ x, y, h }]. */
function yerlesim(satirlar, [cx, cy], [sx, sy]) {
  const cikti = [];
  satirlar.forEach((s, gy) => [...s].forEach((h, gx) => {
    if (h !== '.') cikti.push({ x: sx - cx + gx, y: sy - cy + gy, h });
  }));
  return cikti;
}

/**
 * Cizimi figurun sirt capasina oturtur. Asagi ve yan bakista siluetin icindeki pikseller
 * silinir, kayislar (hucre uzayi [x, y]) kalir; yukari bakista kirpilmaz.
 */
export function sirtCiz(t, ox, oy, fig, cizim, kayislar = []) {
  const { yon, satirlar, renk, capa } = cizim;
  if (!YONLER.includes(yon)) throw new Error(`Bilinmeyen yon: ${yon}`);
  const harita = { k: INK, ...renk };
  for (const { x, y, h } of yerlesim(satirlar, capa, fig.capa.sirt)) {
    if (!harita[h]) throw new Error(`Sirt esyasi paletinde "${h}" harfi yok`);
    if (x < 0 || y < 0 || x >= HUCRE || y >= HUCRE) throw new Error(`Sirt esyasi hucre disina tasiyor (${x},${y})`);
    t.koy(ox + x, oy + y, harita[h]);
  }
  if (yon !== 'yukari') arkadaKirp(t, ox, oy, fig, kayislar);
}

/** Esyanin kayis pikselleri (hucre uzayi) bu figurde. */
const kayisPikselleri = (esya, g, fig) => yerlesim(g.satirlar, g.capa, fig.capa.sirt)
  .filter(({ h }) => esya.kayis.includes(h)).map(({ x, y }) => [x, y]);

/** Esyanin katmani: her hucrede o yonun izgarasi sirtta. */
export function sirtKatmani(esya) {
  return katmanCiz((t, ox, oy, yon, kare, fig) => {
    const g = sirtGorunum(esya, yon);
    sirtCiz(t, ox, oy, fig, { yon, satirlar: g.satirlar, renk: esya.renk, capa: g.capa }, kayisPikselleri(esya, g, fig));
  });
}

/* Esya denetimi: modul yuklenirken - bozuk bir esya katman uretmesin. */
for (const [ad, esya] of Object.entries(SIRT_ESYALARI)) {
  for (const yon of YONLER) for (const poz of POZLAR) {
    const g = sirtGorunum(esya, yon), yer = `${ad}/${yon}/${poz}`;
    if (!g || !Array.isArray(g.capa) || g.capa.length !== 2) throw new Error(`Sirt esyasi ${yer}: izgara ya da capa yok`);
    if (g.satirlar.some((s) => s.length !== g.satirlar[0].length)) throw new Error(`Sirt esyasi ${yer}: satirlar esit uzunlukta degil`);
    const fig = figur(yon, poz), adim = poz === 'kapali' ? 1 : 0;
    const harf = (x, y) => (fig.satirlar[y - fig.y0] || '')[x - fig.x0] || '.';
    // kafa: kafa bolgesi harfleri ve kafa satirlarindaki anahat (yukari bakista kisa sac anahati ortmez)
    const kafada = (x, y) => KAFA.includes(harf(x, y)) || (harf(x, y) === 'k' && y - fig.y0 < KAFA_SATIRI + adim);
    for (const { x, y, h } of yerlesim(g.satirlar, g.capa, fig.capa.sirt)) {
      if (h !== 'k' && !esya.renk[h]) throw new Error(`Sirt esyasi ${yer}: paletde olmayan harf "${h}"`);
      if (x < 0 || y < 0 || x >= HUCRE || y >= HUCRE) throw new Error(`Sirt esyasi ${yer}: piksel hucre disinda (${x},${y})`);
      const kalir = yon === 'yukari' || esya.kayis.includes(h);   // kirpilmayan piksel
      if (kalir && kafada(x, y)) throw new Error(`Sirt esyasi ${yer}: kafa bolgesine piksel (${x},${y})`);
    }
  }
}
