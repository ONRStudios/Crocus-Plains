/**
 * client/js/render/parselZemin.js
 * ---------------------------------------------------------------------------
 * SAHIPLI ARAZININ ZEMINI: haritanin cimi ustune duz toprak. Sahipsiz arazi
 * haritadaki gibi cim kalir; satilinca toprak kendiliginden gelir.
 *
 * Cim dosenen kare CIZILMEZ, ACIK BIRAKILIR: alttan haritanin kendi cimi
 * gorunur, disaridakiyle arasinda ek yeri olmaz. Topragin cime bakan kenarina
 * cim uclari sarkar (plot_dirt_edge.png; dizilisi tools/dunya/parselZemin.js).
 *
 * Arazi basina bir tuval saklanir ve yalniz o arazi degisince yeniden dosenir:
 * karede is, gorunen arazi basina tek drawImage'dir.
 * ---------------------------------------------------------------------------
 */
import { Data, PATHS, img } from '../assets.js';
import { TILE_SIZE as K } from '/shared/constants.js';
import { TOPRAK, zeminOku } from '/shared/parselZemin.js';

/** Toprak karosunun cesit agirliklari: sakin karo cok, cakilli az. Uzunlugu resimdeki cesit sayisi. */
const AGIRLIK = [0.5, 0.28, 0.16, 0.06];
const CESIT = AGIRLIK.length;
/** Kenar resminin sag yarisi: karolarin topraktaki golgesi. */
const GOLGE = K * CESIT;
/** Kenar satirlari: cimin tarafi. */
const YON = [[0, -1], [0, 1], [-1, 0], [1, 0]];
/** Kose uclari (resmin 4. satiri): caprazin yonu ve oradaki iki kenarin YON sirasi. */
const KOSE = [[-1, -1, 0, 2], [1, -1, 0, 3], [-1, 1, 1, 2], [1, 1, 1, 3]];

const sayi = (x, y, t) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(t, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function cesit(x, y) {
  let r = sayi(x, y, 1), i = 0;
  while (i < CESIT - 1 && (r -= AGIRLIK[i]) >= 0) i++;
  return i;
}

/** Arazinin zeminini tuvale doser. p: paketteki parsel (world.plots). */
export function parselDose(g, p, toprak, kenar) {
  const w = Math.round(p.w / K), h = Math.round(p.h / K), tx = Math.round(p.x / K), ty = Math.round(p.y / K);
  const cim = (x, y) => (zeminOku(p.z, w, h, x, y) ?? 'dis') !== TOPRAK;
  const kenarlar = [];                                   // [kaynak x, kaynak y, hedef x, hedef y]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (cim(x, y)) continue;
    g.drawImage(toprak, cesit(tx + x, ty + y) * K, 0, K, K, x * K, y * K, K, K);
    const yan = YON.map(([dx, dy]) => cim(x + dx, y + dy));
    KOSE.forEach(([dx, dy, a, b], i) => { if (!yan[a] && !yan[b] && cim(x + dx, y + dy)) kenarlar.push([i * K, 4 * K, x * K, y * K]); });
    yan.forEach((v, i) => { if (v) kenarlar.push([Math.floor(sayi(tx + x, ty + y, 2 + i) * CESIT) * K, i * K, x * K, y * K]); });
  }
  // Once butun golgeler: kosede birinin golgesi otekinin cimini ortmesin
  for (const ofs of [GOLGE, 0]) for (const [sx, sy, x, y] of kenarlar) g.drawImage(kenar, sx + ofs, sy, K, K, x, y, K, K);
}

export class ParselZemin {
  constructor() { this._tuval = new Map(); }            // parsel adi -> { p, tuval }

  /** Sahne degisti: parsel adlari baska haritada yine gecebilir. */
  temizle() { this._tuval.clear(); }

  ciz(ctx, plots, cam) {
    if (!plots?.length) return;
    const g = Data.parselGorsel;
    const toprak = g?.toprak ? img(PATHS.sprite(g.toprak)) : null, kenar = g?.kenar ? img(PATHS.sprite(g.kenar)) : null;
    if (!toprak || !kenar) return;
    for (const p of plots) {
      if (!p.oid || p.x + p.w < cam.x || p.x > cam.x + cam.w || p.y + p.h < cam.y || p.y > cam.y + cam.h) continue;
      let o = this._tuval.get(p.k);
      if (o?.p !== p) {                                  // yama yeni nesne getirir (world.applyPlots)
        const tuval = o?.tuval ?? document.createElement('canvas');
        tuval.width = p.w; tuval.height = p.h;           // olcu atamak tuvali de temizler
        const t = tuval.getContext('2d');
        t.imageSmoothingEnabled = false;
        parselDose(t, p, toprak, kenar);
        this._tuval.set(p.k, o = { p, tuval });
      }
      ctx.drawImage(o.tuval, Math.round(p.x - cam.x), Math.round(p.y - cam.y));
    }
  }
}
