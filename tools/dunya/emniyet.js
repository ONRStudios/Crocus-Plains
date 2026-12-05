/**
 * tools/dunya/emniyet.js
 * ---------------------------------------------------------------------------
 * HARITA EMNIYET DENETIMLERI - Tiled'da yapilan bir hatayi npm test Turkce
 * soylesin diye. Testler (tests/meadowbrook.test.mjs, ic mekan testi) ve
 * kullanici ayni metni gorur.
 *
 * Her fonksiyon TiledMap alir ve Turkce hata satirlarinin listesini dondurur;
 * bos liste = temiz.
 *
 *   kapiHatalari(map)          kapi zonu binanin cizimdeki kapisinda mi
 *   tabanHatalari(map)         kati nesnenin tabaninin altinda carpisma var mi
 *   kapaliGecitHatalari(map, kapaliSahneler)   kapali sahneye gecit var mi
 * ---------------------------------------------------------------------------
 */
import { nesneleriCoz, tabanHucreleri } from '../../shared/nesne.js';

/** Kapi zonu bina kapisinin esigine en cok bu kadar uzak olabilir (px). */
export const KAPI_PAYI = 8;

/**
 * Bina karo-nesnesinin kapi esigi (dunya px). Tiled karo-nesnesi: x sol kenar,
 * y ALT kenar; kapiX/kapiY resmin sol ustune gore. Aynali (flipX) binada kapi da aynalanir.
 */
export function kapiEsigi(o) {
  const w = o.tile?.rect?.w ?? o.width, h = o.tile?.rect?.h ?? o.height;
  const kx = Number(o.props.kapiX) || 0, ky = Number(o.props.kapiY) || 0;
  return { x: o.flipX ? o.x + w - kx : o.x + kx, y: o.y - h + ky };
}

const merkez = (z) => (z.width || z.height ? { x: z.x + z.width / 2, y: z.y + z.height / 2 } : { x: z.x, y: z.y });

/**
 * Her door_* zonu: 'bina' ozelligi zonun building'i olan nesnenin kapi esigine
 * KAPI_PAYI'ndan uzaksa ya da oyle bir nesne yoksa hata. Ayni binadan birden
 * fazla varsa en yakini sayilir.
 */
export function kapiHatalari(map) {
  const binalar = (map.objectLayers?.nesneler || []).filter((o) => o.props?.bina);
  const out = [];
  for (const z of map.zones) {
    if (z.kind !== 'door' && !String(z.name).startsWith('door_')) continue;
    const bina = z.props.building;
    const adaylar = binalar.filter((o) => o.props.bina === bina);
    if (!bina || !adaylar.length) {
      out.push(`${z.name}: "${bina ?? ''}" binası haritada yok`);
      continue;
    }
    const k = merkez(z);
    const d = Math.min(...adaylar.map((o) => { const e = kapiEsigi(o); return Math.hypot(k.x - e.x, k.y - e.y); }));
    if (d > KAPI_PAYI) {
      out.push(`${z.name}: binanın kapısından ${Math.round(d)} px uzakta (Tiled'da kapı noktasını binanın kapısına taşı)`);
    }
  }
  return out;
}

/**
 * Tabanli (taban ozelligi olan) ve yurunur olmayan her nesnenin taban hucreleri
 * carpismali olmali (collision_elle ya da collision_oto). Nesne basina ilk eksik
 * hucre soylenir; harita disindaki hucreler sayilmaz.
 */
export function tabanHatalari(map) {
  const out = [];
  for (const n of nesneleriCoz(map)) {
    if (!n.tabanPx || n.props.yurunur) continue;
    const eksik = tabanHucreleri(n).find(([x, y]) => map.inBounds(x, y) && !map.collision[y * map.width + x]);
    if (eksik) out.push(`nesne ${n.id} (${n.ad}): (${eksik[0]},${eksik[1]}) karesinde çarpışma yok - npm run harita:carpisma:force`);
  }
  return out;
}

/** Hedefi kapali sahne olan her gecit (kapi ya da yuruyus) hata. */
export function kapaliGecitHatalari(map, kapaliSahneler) {
  const kapali = kapaliSahneler instanceof Set ? kapaliSahneler : new Set(kapaliSahneler || []);
  return map.portals.filter((g) => g.to && kapali.has(g.to)).map((g) => `${g.name}: kapalı sahneye ("${g.to}") geçit var`);
}
