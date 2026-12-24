/**
 * shared/bolgeHaritasi.js
 * ---------------------------------------------------------------------------
 * BOLGE HARITASININ PIKSELLERI (M tusu) - tile basina bir piksel.
 *
 * NEDEN PAYLASIMLI: oyundaki harita (client/js/ui/panels.js) ve diskteki
 * onizleme (tools/map-preview.js) AYNI resmi gormeli. Hesap burada durur,
 * ikisi de bunu cagirir; ayrica DOM olmadan testte sinanabilir.
 *
 * Cizim sirasi: ustten alta ilk dolu karo kazanir, sonra kati nesnelerin
 * tabani (bina, cit, duvar) NESNE_TABAN_RENGI ile ustune boyanir.
 * ---------------------------------------------------------------------------
 */
import { tileColor, NESNE_TABAN_RENGI } from './tiles.js';
import { nesneleriCoz, tabanHucreleri } from './nesne.js';

/** @returns {Uint8ClampedArray} width*height*4 RGBA */
export function bolgeHaritasiPikselleri(m) {
  // Oyuncunun altindaki katmanlar, ustten alta: ilk dolu karo kazanir
  const katlar = m.tileLayers.filter((l) => !l.aboveEntities && l.visible).reverse();
  const out = new Uint8ClampedArray(m.width * m.height * 4);
  for (let i = 0; i < m.width * m.height; i++) {
    let gid = 0;
    for (const k of katlar) { if (k.data[i]) { gid = k.data[i]; break; } }
    const [r, g, b] = tileColor(m.tileName(gid));
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
  }
  // Kati nesnelerin tabani (yurunur kopru haric)
  for (const n of nesneleriCoz(m)) {
    if (!n.tabanPx || n.props.yurunur) continue;
    for (const [x, y] of tabanHucreleri(n)) {
      if (!m.inBounds(x, y)) continue;
      const k = (y * m.width + x) * 4;
      out[k] = NESNE_TABAN_RENGI[0]; out[k + 1] = NESNE_TABAN_RENGI[1]; out[k + 2] = NESNE_TABAN_RENGI[2];
    }
  }
  return out;
}

/** Haritayi (ya da resmi) panel tuvaline SIGDIRAN olcek - en-boy orani korunur. */
export function haritaOlcegi(mapW, mapH, panelW, panelH) {
  return Math.min(panelW / mapW, panelH / mapH);
}
