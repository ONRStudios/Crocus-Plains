/**
 * tools/dunya/tasOrgu.js
 * ---------------------------------------------------------------------------
 * Duzensiz tas orgusu: en yakin nokta (Voronoi), x'te (istenirse y'de)
 * periyodik. Tas yol (bolgeZemin.js) ve yukselti yuzu (yukselti.js) kullanir.
 * ---------------------------------------------------------------------------
 */

/**
 * nokta: [{ x, y, r }] tas merkezleri (r: buyukluk). P: x periyodu; dikey > 0 ise
 * y periyodu; esnek > 1 taslari yatayda uzatir. Donen (x, y) pikseli icin:
 *   { n: en yakin tas, ox, oy: tasin periyot kaymasi, dx, dy: merkeze gore yer,
 *     ara: ikinci tasla uzaklik farki (kucukse derz) }
 */
export const orgu = (nokta, { P = 16, dikey = 0, esnek = 1.15 } = {}) => (x, y) => {
  let a = 1e9, b = 1e9, e = null;
  for (const n of nokta) for (const ox of [-P, 0, P]) for (const oy of dikey ? [-dikey, 0, dikey] : [0]) {
    const dx = (x + 0.5 - n.x - ox) / esnek, dy = y + 0.5 - n.y - oy, m = Math.hypot(dx, dy) - (n.r || 0);
    if (m < a) { b = a; a = m; e = { n, ox, oy, dx, dy }; } else if (m < b) b = m;
  }
  return { ...e, ara: b - a };
};
