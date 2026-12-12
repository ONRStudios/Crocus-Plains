/**
 * tools/dunya/karakter/tutulan.js
 * ---------------------------------------------------------------------------
 * ELDE TUTULANLAR - balta, kazma, capa, kilic, mesale.
 *
 * Her esya yon basina kucuk bir piksel izgarasidir (asagi, yukari, sag; sol = ayna(sag),
 * K2). Izgarada tek bir '+' TUTMA pikselidir: eldeCiz izgarayi '+' figurun el capasina
 * (elAna / elYan) dusecek bicimde yerlestirir ve '+'yi BOS birakir - alttaki el gorunur,
 * sap hemen ustunde ve altinda surer ("kabza el pikselinde"). Adim pozunda el 1 px
 * indigi icin esya da onunla iner.
 *
 * Kirpma:
 *   yan bakista yan el (elYan) UZAK eldir (K2): esyanin siluet icindeki pikselleri silinir.
 *   yukari bakista (sirt kameraya) esya govdenin ONUNDE kalir (kontrolor karari 8):
 *   siluet icindeki pikselleri silinir, yalniz tutma noktasinin ustu ve alti kalir
 *   (kabza elde gorunsun). Bu yuzden esyalar yukari bakista govdenin YANINDA durur.
 *
 * Harfler: k anahat (INK), + tutma pikseli (bos), . bos; digerleri esyanin paletinden.
 * Alet basi notr demir (K6 demir), sap ahsap: ayni PNG bakir ve demir kademede kullanilir.
 * Modul yuklenirken her esya her yon/kare icin denetlenir: tek '+', ustu ve alti dolu,
 * butun pikseller hucrenin icinde (komsu hucreye tasmaz), kafayaGirmez esya kafa
 * bolgesine (s,d,D,y,g,m) piksel koymaz.
 *
 *   eldeCiz(t, ox, oy, fig, el, cizim)   cizim: { yon, satirlar, renk }
 *   tutulanCiz(esya)  -> Tuval(128, 128)   esya: TUTULANLAR'dan biri
 *   gorunum(esya, yon, kare) -> satirlar (sol icin sag izgarasinin aynasi)
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { HUCRE, YONLER, hucreFiguru } from './iskelet.js';
import { katmanCiz, arkadaKirp, KARE_SAYISI } from './katman.js';

const KAFA = 'sdDygm';
const YAN = ['sol', 'sag'];
const ayna = (s) => [...s].reverse().join('');

/* --- paletler --------------------------------------------------------------- */
// K6 demir, acik -> koyu (alet basi notr demir)
const DEMIR = { 1: '#c2c6cc', 2: '#8a8f98', 3: '#5a5e66', 4: '#2b2d33' };
// sap ahsabi (ikon paletinin mesesi): a acik, w ana, W koyu
const AHSAP = { a: '#d8a466', w: '#a8723f', W: '#7a4e2c' };
// mesale: sargi (H), alev ozu (f) -> sari (F) -> turuncu (r) -> koyu turuncu (R)
const MESALE = { H: '#5a3820', f: '#fff4b8', F: '#ffd04a', r: '#f2892a', R: '#c8482a' };

/* ==========================================================================
 * ESYALAR - izgaralar (hucre koordinatlari acik poz icindir; adimda hepsi 1 px iner).
 *
 * Asagi bakis: ana el ekranin solunda (x 10, y 28). Alet sapi 2:1 disa egik yukari
 *   cikar, basi kafanin solunda (x 2..9) durur; mesale yan elde (x 21) aynasi gibi saga.
 * Yukari bakis: asagi izgarasinin aynasi (ana el x 21, yan el x 10); govdenin onunde
 *   kalan sap kirpilir, bas govdenin yaninda gorunur.
 * Yan bakis (sag): ana el yakin el (x 16, y 28). Sap 1:1 one-yukari, cene hattinin
 *   1 px onunden gecer; alet basi yuzun onunde-ustunde (x 24..29, y 15..20). Mesale uzak
 *   elde (x 20, y 27): sapi cenenin onunden cikar, alevi yuzun onunde (x 22..24) - yakin
 *   eldeki alet (en ustte cizilir) alevin yalniz sag sutununu orter, alev yine gorunur.
 * ========================================================================== */

/* Asagi bakis ortak sap (hucre y 23..30): el x 10; ust ucu x 8'de basa baglanir. */
const SAP_ASAGI = [
  '.....kwk..',
  '.....kwk..',
  '......kw..',
  '......kw..',
  '.......kw.',
  '........+.',
  '.......kw.',
  '........k.',
];
/* Yan bakis ortak sap (hucre y 22..29): el x 16; cene hattina paralel 1:1. Govde
 * ustundeki sap anahatsiz (gomlek rengiyle ayrilir), disarida alt-on kenari INK. */
const SAP_SAG = [
  '.......wk......',
  '......wk.......',
  '.....wk........',
  '....w..........',
  '...w...........',
  '.ww............',
  '.+.............',
  'ww.............',
];

/* BALTA - agiz disa (asagi bakista sola, yan bakista one) bakar, arkada kisa topuz. */
const BALTA_ASAGI = [
  '..kkk.....',
  '.k112kk...',
  'k1123W3k..',
  'k1223W4k..',
  '.k23kwk...',
  '..kkkwk...',
  ...SAP_ASAGI,
];
const BALTA_SAG = [
  '..........kkk..',
  '.........k321k.',
  '.........kW211k',
  '.........kW321k',
  '.........kwk3k.',
  '........kwk.k..',
  '.......kwk.....',
  ...SAP_SAG,
];

/* KAZMA - sapin ucunda iki yana sarkan kavisli demir; disa bakan kol uzun. */
const KAZMA_ASAGI = [
  '..kkkk....',
  '.k1122k...',
  'k1kkkW3k..',
  '.k..kW3k..',
  '....kwk...',
  '....kwk...',
  '....kwk...',
  ...SAP_ASAGI,
];
const KAZMA_SAG = [
  '.........kkkkk.',
  '.........2W111k',
  '.........3Wkk2k',
  '.........kWk.k.',
  '.........kwk...',
  '........kwk....',
  '.......kwk.....',
  ...SAP_SAG,
];

/* CAPA - sapin ucundan dik inen yassi demir agiz. */
const CAPA_ASAGI = [
  '.kkkkkk...',
  'k1122Wk...',
  'k12kkWk...',
  'k12kkwk...',
  '.kk.kwk...',
  '....kwk...',
  ...SAP_ASAGI,
];
const CAPA_SAG = [
  '.........kkkk..',
  '.........kW22k.',
  '.........kWk1k.',
  '.........kWk1k.',
  '.........kwk2k.',
  '........kwk.k..',
  '.......kwk.....',
  ...SAP_SAG,
];

/* KILIC - capraz (1:1) duz bicak; kabza elde, siper elin ustunde capraz, topuz altinda.
 * Asagi bakista bicak kafanin solunda (x <= 9), yan bakista cene hattinin 1 px onunde:
 * hicbir hucrede kafa bolgesine girmez (modul denetler). */
const KILIC_ASAGI = [
  '.k..........',
  'k1k.........',
  '..12k.......',
  '...12k......',
  '....12k.....',
  '.....12k....',
  '......12k...',
  '.......12...',
  '........1.3.',
  '.........3..',
  '........3+..',
  '.........3..',
  '.........k..',
];
const KILIC_SAG = [
  '...........k..',
  '..........k1k.',
  '..........12k.',
  '.........12k..',
  '........12k...',
  '.......12k....',
  '......12k.....',
  '.....12k......',
  '..3.12........',
  '..33..........',
  '..+.3.........',
  '.33...........',
];

/* MESALE - yan elde; sap, katranli sargi (H), alev. Alevin ucu kare 1'de bir yana,
 * kare 3'te obur yana 1 px oynar (kare 0 ve 2 ayni: duran karakter kipirdamaz). */
const alevUcu = (orta, kare) => {
  const s = [...'.'.repeat(orta.length)];
  s[orta.indexOf('r') + (kare === 1 ? -1 : kare === 3 ? 1 : 0)] = 'r';
  return s.join('');
};
const MESALE_ASAGI = (kare) => [
  alevUcu('....r...', kare),
  '...rFr..',
  '...rfF..',
  '...rfr..',
  '...RFR..',
  '...kHk..',
  '...kHk..',
  '..kwk...',
  '..kwk...',
  '.kwk....',
  '..wk....',
  '.w......',
  '.+......',
  '.wk.....',
  '.k......',
];
const MESALE_SAG = (kare) => [
  alevUcu('.....r...', kare),
  '....rFr..',
  '....rfF..',
  '....rfr..',
  '....RFR..',
  '....kHk..',
  '....kHk..',
  '...kwk...',
  '...kwk...',
  '..kwk....',
  '..kwk....',
  '..w......',
  '..+......',
  '..w......',
];

/** Ana eldeki esya: yukari bakis asagi bakisin aynasi. */
const anaElde = (renk, asagi, sag, ek = {}) => ({ el: 'elAna', renk, asagi, yukari: asagi.map(ayna), sag, ...ek });

export const TUTULANLAR = {
  balta: anaElde({ ...DEMIR, ...AHSAP }, BALTA_ASAGI, BALTA_SAG),
  kazma: anaElde({ ...DEMIR, ...AHSAP }, KAZMA_ASAGI, KAZMA_SAG),
  capa: anaElde({ ...DEMIR, ...AHSAP }, CAPA_ASAGI, CAPA_SAG),
  kilic: anaElde(DEMIR, KILIC_ASAGI, KILIC_SAG, { kafayaGirmez: true }),
  mesale: { el: 'elYan', renk: { ...AHSAP, ...MESALE }, asagi: MESALE_ASAGI, yukari: (kare) => MESALE_ASAGI(kare).map(ayna), sag: MESALE_SAG },
};

/* ========================================================================== */

/** Gorunumun izgarasi: sol = ayna(sag); izgara dizi ya da kare -> dizi fonksiyonu. */
export function gorunum(esya, yon, kare) {
  let g = esya[yon === 'sol' ? 'sag' : yon];
  if (typeof g === 'function') g = g(kare);
  return yon === 'sol' ? g.map(ayna) : g;
}

/** Izgaradaki tek '+' [gx, gy]; yoksa ya da birden fazlaysa hata. */
function tutmaNoktasi(satirlar) {
  const bulunan = [];
  satirlar.forEach((s, gy) => [...s].forEach((h, gx) => { if (h === '+') bulunan.push([gx, gy]); }));
  if (bulunan.length !== 1) throw new Error(`Elde tutulan izgarasinda ${bulunan.length} tutma noktasi ('+') var, tek olmali`);
  return bulunan[0];
}

/** Izgaranin hucre uzayindaki pikselleri ('+' ve '.' haric): [{ x, y, h }]. */
function yerlesim(satirlar, [ax, ay]) {
  const [tx, ty] = tutmaNoktasi(satirlar), cikti = [];
  satirlar.forEach((s, gy) => [...s].forEach((h, gx) => {
    if (h !== '.' && h !== '+') cikti.push({ x: ax - tx + gx, y: ay - ty + gy, h });
  }));
  return cikti;
}

/**
 * Cizimi figurun el capasina oturtur; '+' bos kalir. Yan bakista uzak el (elYan) ve
 * yukari bakista her esya siluetle kirpilir (yukarida kabzanin ustu ve alti kalir).
 */
export function eldeCiz(t, ox, oy, fig, el, cizim) {
  const { yon, satirlar, renk } = cizim;
  const capa = fig.capa[el];
  if (!capa) throw new Error(`Bilinmeyen el: ${el} (elAna ya da elYan olmali)`);
  if (!YONLER.includes(yon)) throw new Error(`Bilinmeyen yon: ${yon}`);
  const harita = { k: INK, ...renk };
  for (const { x, y, h } of yerlesim(satirlar, capa)) {
    if (!harita[h]) throw new Error(`Elde tutulan paletinde "${h}" harfi yok`);
    if (x < 0 || y < 0 || x >= HUCRE || y >= HUCRE) throw new Error(`Elde tutulan hucre disina tasiyor (${x},${y})`);
    t.koy(ox + x, oy + y, harita[h]);
  }
  const [ax, ay] = capa;
  if (yon === 'yukari') arkadaKirp(t, ox, oy, fig, [[ax, ay - 1], [ax, ay + 1]]);
  else if (el === 'elYan' && YAN.includes(yon)) arkadaKirp(t, ox, oy, fig);
}

/** Esyanin katmani: her hucrede o yon ve karenin izgarasi elde. */
export function tutulanCiz(esya) {
  return katmanCiz((t, ox, oy, yon, kare, fig) => eldeCiz(t, ox, oy, fig, esya.el, { yon, satirlar: gorunum(esya, yon, kare), renk: esya.renk }));
}

/* Esya denetimi: modul yuklenirken - bozuk bir esya katman uretmesin. */
for (const [ad, esya] of Object.entries(TUTULANLAR)) {
  if (esya.el !== 'elAna' && esya.el !== 'elYan') throw new Error(`Elde tutulan ${ad}: el ${esya.el} (elAna ya da elYan olmali)`);
  for (const yon of YONLER) for (let kare = 0; kare < KARE_SAYISI; kare++) {
    const satirlar = gorunum(esya, yon, kare), yer = `${ad}/${yon}/${kare}`;
    // ayna satir satir alinir: esit olmayan satirlar sol bakista kayar
    if (satirlar.some((s) => s.length !== satirlar[0].length)) throw new Error(`Elde tutulan ${yer}: satirlar esit uzunlukta degil`);
    const [tx, ty] = tutmaNoktasi(satirlar);
    const h = (x, y) => (satirlar[y] || '')[x] || '.';
    if (h(tx, ty - 1) === '.' || h(tx, ty + 1) === '.') throw new Error(`Elde tutulan ${yer}: tutma noktasinin ustu ve alti dolu olmali (sap elde surer)`);
    for (const s of satirlar) for (const c of s) if (c !== '.' && c !== '+' && c !== 'k' && !esya.renk[c]) throw new Error(`Elde tutulan ${yer}: paletde olmayan harf "${c}"`);
    const fig = hucreFiguru(yon, kare);
    const kafa = new Set(fig.satirlar.flatMap((s, gy) => [...s].map((c, gx) => (KAFA.includes(c) ? (fig.y0 + gy) * HUCRE + fig.x0 + gx : -1))));
    for (const { x, y } of yerlesim(satirlar, fig.capa[esya.el])) {
      if (x < 0 || y < 0 || x >= HUCRE || y >= HUCRE) throw new Error(`Elde tutulan ${yer}: piksel hucre disinda (${x},${y})`);
      if (esya.kafayaGirmez && kafa.has(y * HUCRE + x)) throw new Error(`Elde tutulan ${yer}: kafa bolgesine piksel (${x},${y})`);
    }
  }
}
