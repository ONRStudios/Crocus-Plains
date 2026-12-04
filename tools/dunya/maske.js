/**
 * tools/dunya/maske.js
 * ---------------------------------------------------------------------------
 * Nesne sprite'larindan YUZEY MASKESI (X.yuzey.png) uretir. Maske sprite seridiyle
 * ayni olcudedir; renkler shared/surface.js SURFACE_COLORS'tan (TOP kirmizi, LEFT
 * yesil, RIGHT mavi, EMIT beyaz; FRONT = saydam, yazilmaz).
 *
 * Turler:
 *   bina   `ust` renkleri TOP, `isik` renkleri EMIT, kalan opak pikseller FRONT
 *          (kulube: cati kiremitleri TOP, pencere/kapi cami EMIT).
 *   agac   tools/gen-placeholder-assets.js autoMask kurali, KARE KARE: ust %30 TOP,
 *          kalan satirlarda sol %25 LEFT, sag %25 RIGHT, orta FRONT.
 *   fener  `isik` renkleri EMIT (cam), kalan FRONT.
 *
 * Sprite golgesi (yari saydam yumusak leke) siluetin parcasi sayilmaz: yalniz
 * alfa >= 128 pikseller "opak". Boylece golge agac govdesinin sinirini sisirmez.
 * ---------------------------------------------------------------------------
 */
import { Tuval, hex } from './firca.js';
import { SURFACE, SURFACE_COLORS } from '../../shared/surface.js';

const OPAK_ESIK = 128;
const renk = (cls) => [...SURFACE_COLORS[cls], 255];
const hexAnahtar = (p) => `#${p.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
/** '#C3634A' gibi yazilmis renkleri kucuk harfe indirip kume yapar. */
export const renkKumesi = (liste) => new Set(liste.map((h) => hexAnahtar(hex(h))));

const opakMi = (p) => p && p[3] >= OPAK_ESIK;

/** agac kurali: tek karenin (ox, ox+kw) maskesi. */
function agacKare(tuval, m, ox, kw, { ustOran = 0.30, yanOran = 0.25, duzTavan = 10 } = {}) {
  let x0 = kw, x1 = -1, y0 = tuval.h, y1 = -1;
  for (let y = 0; y < tuval.h; y++) for (let x = 0; x < kw; x++) {
    if (!opakMi(tuval.al(ox + x, y))) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!opakMi(tuval.al(ox + x, y))) continue;
    if (bh <= duzTavan || (y - y0) < bh * ustOran) { m.koy(ox + x, y, renk(SURFACE.TOP)); continue; }
    if ((x - x0) < bw * yanOran) m.koy(ox + x, y, renk(SURFACE.LEFT));
    else if ((x1 - x) < bw * yanOran) m.koy(ox + x, y, renk(SURFACE.RIGHT));
  }
}

/**
 * otoMaske(tuval, kareSayisi, { tur, ust, isik }) -> Tuval (ayni olcu)
 *   ust, isik: renkKumesi() ile yapilmis hex kumeleri (bina icin ust, bina/fener icin isik).
 */
export function otoMaske(tuval, kareSayisi, { tur, ust = new Set(), isik = new Set() } = {}) {
  const m = new Tuval(tuval.w, tuval.h);
  const kw = tuval.w / kareSayisi;
  if (!Number.isInteger(kw)) throw new Error(`kare sayisi sprite genisligine bolunmuyor: ${tuval.w} / ${kareSayisi}`);
  if (tur === 'agac') {
    for (let k = 0; k < kareSayisi; k++) agacKare(tuval, m, k * kw, kw);
    return m;
  }
  if (tur !== 'bina' && tur !== 'fener') throw new Error(`bilinmeyen maske turu: ${tur}`);
  for (let y = 0; y < tuval.h; y++) for (let x = 0; x < tuval.w; x++) {
    const p = tuval.al(x, y);
    if (!opakMi(p)) continue;
    const h = hexAnahtar(p);
    if (isik.has(h)) m.koy(x, y, renk(SURFACE.EMIT));
    else if (tur === 'bina' && ust.has(h)) m.koy(x, y, renk(SURFACE.TOP));
  }
  return m;
}
