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

/** En yakin kademe: karo basina bu kadar piksel (sik ekranda `birim` kati). */
const EN_YAKIN = 4;

/**
 * M haritasinin yakinlik kademeleri, karo basina tuval pikseli. Ilki bolgenin TAMAMI;
 * sonrakiler tam sayidir ki pixel art bozulmasin. Sigan kucuk harita da tam sayi olcekte durur.
 * birim: sik ekranda (dpr 2) bir "harita pikseli" kac tuval pikseli.
 */
export function haritaKademeleri(mapW, mapH, panelW, panelH, birim = 1) {
  const sigan = haritaOlcegi(mapW, mapH, panelW, panelH), ilk = sigan >= birim ? Math.floor(sigan / birim) * birim : sigan;
  const out = [ilk];
  for (let k = 1; k <= EN_YAKIN; k++) if (k * birim > ilk) out.push(k * birim);
  return out;
}

/**
 * (cx, cy) karosu ortada olacak sekilde haritanin tuvaldeki yeri. Kenardan disari kaydirilmaz,
 * sigan eksen ortalanir. @returns {{ox, oy, cx, cy}} ox/oy tam piksel; cx/cy gercekte ortada kalan karo
 */
export function haritaYeri(mapW, mapH, panelW, panelH, k, cx, cy) {
  const eksen = (boy, panel, c) => {
    if (boy * k <= panel) return [Math.round((panel - boy * k) / 2), boy / 2];
    const o = Math.round(Math.min(0, Math.max(panel - boy * k, panel / 2 - c * k)));
    return [o, (panel / 2 - o) / k];
  };
  const [ox, x] = eksen(mapW, panelW, cx), [oy, y] = eksen(mapH, panelH, cy);
  return { ox, oy, cx: x, cy: y };
}

/** k'den yeniK'ye gecerken tuvaldeki (mx, my) noktasinin altindaki karo yerinde kalsin: yeni orta karo. */
export function haritaYakinlas(yer, k, yeniK, mx, my, panelW, panelH) {
  return { cx: (mx - yer.ox) / k + (panelW / 2 - mx) / yeniK, cy: (my - yer.oy) / k + (panelH / 2 - my) / yeniK };
}
