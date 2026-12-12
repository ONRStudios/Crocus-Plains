/**
 * tools/dunya/karakter/tutulan.js
 * ---------------------------------------------------------------------------
 * ELDE TUTULANLAR - yerlestirme, kirpma ve denetim. Cizimler (izgaralar ve paletler)
 * tutulanlar.js'te: balta, kazma, capa, kilic, mesale, olta, bicak, cekic, yay, iki asa,
 * iki kalkan, kova.
 *
 * Her esya yon basina kucuk bir piksel izgarasidir (asagi, yukari, sag; sol = ayna(sag),
 * K2). Izgarada tek bir '+' TUTMA pikselidir: eldeCiz izgarayi '+' figurun el capasina
 * (elAna / elYan) dusecek bicimde yerlestirir ve '+'yi BOS birakir - alttaki el gorunur,
 * sap hemen ustunde ve altinda surer ("kabza el pikselinde"). Adim pozunda el 1 px
 * indigi icin esya da onunla iner.
 *
 * Kirpma (varsayilan):
 *   yan bakista yan el (elYan) UZAK eldir (K2): esyanin siluet icindeki pikselleri silinir
 *   ('siluet'). Yukari bakista (sirt kameraya) esya govdenin ONUNDE kalir (kontrolor karari
 *   8): siluet icindeki pikselleri silinir, yalniz tutma noktasinin ustu ve alti kalir
 *   ('kabza'; kabza elde gorunsun). Bu yuzden esyalar yukari bakista govdenin YANINDA durur.
 *   Obur durumlar kirpilmaz ('yok').
 *   Esya bunu yon basina degistirebilir: esya.kirp = { asagi?, yukari?, yan? } (her biri
 *   'yok' | 'siluet' | 'kabza'); cizim.kirp ayni degeri tek cizim icin verir.
 *
 * Harfler: k anahat (INK), + tutma pikseli (bos), . bos; digerleri esyanin paletinden.
 * Modul yuklenirken her esya her yon/kare icin denetlenir: tek '+', ustu ve alti dolu
 * (esya.kabzaSerbest ile kapatilir), butun pikseller hucrenin icinde (komsu hucreye
 * tasmaz), kafayaGirmez esya kafa bolgesine (s,d,D,y,g,m) piksel koymaz.
 *
 *   eldeCiz(t, ox, oy, fig, el, cizim)   cizim: { yon, satirlar, renk, kirp? }
 *   tutulanCiz(esya)  -> Tuval(128, 128)   esya: TUTULANLAR'dan biri
 *   gorunum(esya, yon, kare) -> satirlar (sol icin sag izgarasinin aynasi)
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { HUCRE, YONLER, hucreFiguru } from './iskelet.js';
import { katmanCiz, arkadaKirp, KARE_SAYISI } from './katman.js';
import { TUTULANLAR } from './tutulanlar.js';

export { TUTULANLAR };

const KAFA = 'sdDygm';
const YAN = ['sol', 'sag'];
const KIRPMALAR = ['yok', 'siluet', 'kabza'];
const ayna = (s) => [...s].reverse().join('');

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

/** Varsayilan kirpma: yukari bakista 'kabza', yan bakista uzak el 'siluet', yoksa 'yok'. */
const varsayilanKirp = (yon, el) => (yon === 'yukari' ? 'kabza' : el === 'elYan' && YAN.includes(yon) ? 'siluet' : 'yok');
/** Esyanin bu yondeki kirpmasi (esya.kirp yon anahtari: asagi, yukari, yan). */
const esyaKirpi = (esya, yon) => esya.kirp?.[YAN.includes(yon) ? 'yan' : yon];

/**
 * Cizimi figurun el capasina oturtur; '+' bos kalir. Kirpma cizim.kirp ya da varsayilan:
 * yan bakista uzak el (elYan) ve yukari bakista her esya siluetle kirpilir (yukarida
 * kabzanin ustu ve alti kalir).
 */
export function eldeCiz(t, ox, oy, fig, el, cizim) {
  const { yon, satirlar, renk } = cizim;
  const capa = fig.capa[el];
  if (!capa) throw new Error(`Bilinmeyen el: ${el} (elAna ya da elYan olmali)`);
  if (!YONLER.includes(yon)) throw new Error(`Bilinmeyen yon: ${yon}`);
  const kirp = cizim.kirp || varsayilanKirp(yon, el);
  if (!KIRPMALAR.includes(kirp)) throw new Error(`Bilinmeyen kirpma: ${kirp} (${KIRPMALAR.join(', ')})`);
  const harita = { k: INK, ...renk };
  for (const { x, y, h } of yerlesim(satirlar, capa)) {
    if (!harita[h]) throw new Error(`Elde tutulan paletinde "${h}" harfi yok`);
    if (x < 0 || y < 0 || x >= HUCRE || y >= HUCRE) throw new Error(`Elde tutulan hucre disina tasiyor (${x},${y})`);
    t.koy(ox + x, oy + y, harita[h]);
  }
  const [ax, ay] = capa;
  if (kirp === 'kabza') arkadaKirp(t, ox, oy, fig, [[ax, ay - 1], [ax, ay + 1]]);
  else if (kirp === 'siluet') arkadaKirp(t, ox, oy, fig);
}

/** Esyanin katmani: her hucrede o yon ve karenin izgarasi elde. */
export function tutulanCiz(esya) {
  return katmanCiz((t, ox, oy, yon, kare, fig) => eldeCiz(t, ox, oy, fig, esya.el,
    { yon, satirlar: gorunum(esya, yon, kare), renk: esya.renk, kirp: esyaKirpi(esya, yon) }));
}

/* Esya denetimi: modul yuklenirken - bozuk bir esya katman uretmesin. */
for (const [ad, esya] of Object.entries(TUTULANLAR)) {
  if (esya.el !== 'elAna' && esya.el !== 'elYan') throw new Error(`Elde tutulan ${ad}: el ${esya.el} (elAna ya da elYan olmali)`);
  for (const [anahtar, kirp] of Object.entries(esya.kirp || {})) {
    if (!['asagi', 'yukari', 'yan'].includes(anahtar) || !KIRPMALAR.includes(kirp)) throw new Error(`Elde tutulan ${ad}: gecersiz kirpma ${anahtar}=${kirp}`);
  }
  for (const yon of YONLER) for (let kare = 0; kare < KARE_SAYISI; kare++) {
    const satirlar = gorunum(esya, yon, kare), yer = `${ad}/${yon}/${kare}`;
    // ayna satir satir alinir: esit olmayan satirlar sol bakista kayar
    if (satirlar.some((s) => s.length !== satirlar[0].length)) throw new Error(`Elde tutulan ${yer}: satirlar esit uzunlukta degil`);
    const [tx, ty] = tutmaNoktasi(satirlar);
    const h = (x, y) => (satirlar[y] || '')[x] || '.';
    if (!esya.kabzaSerbest && (h(tx, ty - 1) === '.' || h(tx, ty + 1) === '.')) throw new Error(`Elde tutulan ${yer}: tutma noktasinin ustu ve alti dolu olmali (sap elde surer)`);
    for (const s of satirlar) for (const c of s) if (c !== '.' && c !== '+' && c !== 'k' && !esya.renk[c]) throw new Error(`Elde tutulan ${yer}: paletde olmayan harf "${c}"`);
    const fig = hucreFiguru(yon, kare);
    const kafa = new Set(fig.satirlar.flatMap((s, gy) => [...s].map((c, gx) => (KAFA.includes(c) ? (fig.y0 + gy) * HUCRE + fig.x0 + gx : -1))));
    for (const { x, y } of yerlesim(satirlar, fig.capa[esya.el])) {
      if (x < 0 || y < 0 || x >= HUCRE || y >= HUCRE) throw new Error(`Elde tutulan ${yer}: piksel hucre disinda (${x},${y})`);
      if (esya.kafayaGirmez && kafa.has(y * HUCRE + x)) throw new Error(`Elde tutulan ${yer}: kafa bolgesine piksel (${x},${y})`);
    }
  }
}
