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
 * tabani (bina, cit, duvar) NESNE_TABAN_RENGI ile ustune boyanir. Suyun ustunden
 * gecirenler (kopru, iskele, atlama tasi) kendi rengiyle: gecit haritada gorunsun.
 * ---------------------------------------------------------------------------
 */
import { tileColor, NESNE_TABAN_RENGI, ATLAMA_TASI_RENGI } from './tiles.js';
import { nesneleriCoz, tabanHucreleri } from './nesne.js';

/** Su karolari: ustunden gecilen nesne haritada kendi rengini alir. */
const SU = /^(su|derin|water|deep)/;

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
  /** Haritada bu karoda su mu gorunuyor (deniz, gol, dere)? */
  const suda = ([x, y]) => {
    for (const k of katlar) { const gid = k.data[y * m.width + x]; if (gid) return SU.test(m.tileName(gid) || ''); }
    return false;
  };
  const boya = (hucreler, [r, g, b]) => {
    for (const [x, y] of hucreler) { const k = (y * m.width + x) * 4; out[k] = r; out[k + 1] = g; out[k + 2] = b; }
  };
  const nesneler = nesneleriCoz(m).filter((n) => n.tabanPx).map((n) => [n, tabanHucreleri(n).filter(([x, y]) => m.inBounds(x, y))]);
  // Once kati olanlar, sonra gecitler: korkulugun tabani koprunun yolunu kapatmasin
  for (const [n, h] of nesneler) if (!n.props.yurunur) boya(h, NESNE_TABAN_RENGI);
  for (const [n, h] of nesneler) if (n.props.yurunur && h.some(suda)) boya(h, n.ad === 'basamak' ? ATLAMA_TASI_RENGI : tileColor('bridge_wood'));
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
