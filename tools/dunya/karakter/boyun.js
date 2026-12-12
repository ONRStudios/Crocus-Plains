/**
 * tools/dunya/karakter/boyun.js
 * ---------------------------------------------------------------------------
 * BOYUN - ot muskasi. Katman sirasi K1: gogusten sonra, elden once (zirhin ustunde).
 *
 * Muska figurun `boyun` tutma noktasinin hemen altinda 1-2 px yesil tastir: asagi bakista
 * yakanin altinda 2 px (sol ustten isik: acik + ana ton), yan bakista gogsun onunde 1 px.
 * Yukari bakista sirt kameraya: muska gorunmez, hucre bos. Adim pozunda govdeyle iner.
 * sol bakis sag bakisin aynasi (K2).
 *
 *   muskaCiz()  -> Tuval(128, 128)
 * ---------------------------------------------------------------------------
 */
import { YONLER, POZLAR, figur } from './iskelet.js';
import { katmanCiz } from './katman.js';

// ikon paletinin yesili: l acik, L ana
const RENK = { l: '#b4e486', L: '#6fb35a' };
const KAFA = 'sdDygm';

/* boyun capasina gore [dx, dy, ton]; yukari bos */
const MUSKA = {
  asagi: [[0, 1, 'l'], [1, 1, 'L']],
  yukari: [],
  sag: [[0, 1, 'L']],
};
const noktalar = (yon) => (yon === 'sol' ? MUSKA.sag.map(([dx, dy, h]) => [-dx, dy, h]) : MUSKA[yon]);

/* Denetim: muska govdede (kafaya ve bos piksele dusmez), 1-2 px. */
for (const yon of YONLER) for (const poz of POZLAR) {
  const fig = figur(yon, poz), [bx, by] = fig.capa.boyun, n = noktalar(yon);
  if (yon !== 'yukari' && (n.length < 1 || n.length > 2)) throw new Error(`Muska ${yon}: ${n.length} piksel (1-2 olmali)`);
  for (const [dx, dy] of n) {
    const h = (fig.satirlar[by + dy - fig.y0] || '')[bx + dx - fig.x0] || '.';
    if (h === '.' || KAFA.includes(h)) throw new Error(`Muska ${yon}/${poz}: (${bx + dx},${by + dy}) govdede degil ("${h}")`);
  }
}

export function muskaCiz() {
  return katmanCiz((t, ox, oy, yon, kare, fig) => {
    const [bx, by] = fig.capa.boyun;
    for (const [dx, dy, h] of noktalar(yon)) t.koy(ox + bx + dx, oy + by + dy, RENK[h]);
  });
}
