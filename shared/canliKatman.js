/**
 * shared/canliKatman.js
 * ---------------------------------------------------------------------------
 * HARITANIN `canli` KATMANI - canli dunyanin YERLERI (ordek yolu, balik, dere,
 * kus alani) Tiled'dan okunur; istemci koduna yer yazilmaz.
 *
 *   ordek_yolu : elips (ya da dikdortgen: sinir kutusu alinir)  - ordekler turlar
 *   balik      : elips                                          - balik dairesel yuzer
 *   dere       : cizgi (polyline), akis noktalarin sirasiyla    - su zerreleri akar
 *   kus_alani  : dikdortgen                                     - kuslar kona kona gezer
 *
 * Ozellikler: `hiz` (float, rad/sn; isaret yonu belirler) ve `sayi` (int).
 * Yanlis ad ya da yanlis sekil oyunu bozmaz: Turkce uyari uretilir, nesne atlanir.
 * ---------------------------------------------------------------------------
 */

import { hash, fazOf } from './nesne.js';

export const CANLI_ADLARI = ['ordek_yolu', 'balik', 'dere', 'kus_alani'];

const ORDEK_HIZ = 0.13;
const BALIK_HIZ = 0.35;
const KUS_SAYI = 3;

/** Sayisal ozellik; yoksa ya da sayi degilse `varsayilan`. */
function sayiOzellik(o, ad, varsayilan) {
  const v = o.props?.[ad];
  return typeof v === 'number' && Number.isFinite(v) ? v : varsayilan;
}

/** Sinir kutusundan elips. */
function elips(o, hiz) {
  return {
    id: o.id,
    cx: o.x + o.width / 2, cy: o.y + o.height / 2,
    rx: o.width / 2, ry: o.height / 2,
    hiz, faz: fazOf(o.id),
  };
}

/** Noktalardan cizgi: birikim[i] = i. noktaya kadar yol, boy = toplam. */
function cizgi(o) {
  const noktalar = o.polyline.map((q) => ({ x: q.x, y: q.y }));
  const birikim = [0];
  for (let i = 1; i < noktalar.length; i++) {
    birikim.push(birikim[i - 1] + Math.hypot(noktalar[i].x - noktalar[i - 1].x, noktalar[i].y - noktalar[i - 1].y));
  }
  return { id: o.id, noktalar, birikim, boy: birikim[birikim.length - 1] };
}

/**
 * Haritanin `canli` katmanini sekillere cevirir. Katman yoksa her sey bos ve
 * uyari yok (eski haritalar etkilenmez).
 */
export function canliSekilleri(map) {
  const s = { ordekYollari: [], baliklar: [], dereler: [], kusAlanlari: [], uyarilar: [] };
  for (const o of map.objectLayers.canli || []) {
    if (!CANLI_ADLARI.includes(o.name)) {
      s.uyarilar.push(`canli katmanı: "${o.name}" (nesne ${o.id}) tanınmıyor, yok sayıldı (geçerli adlar: ${CANLI_ADLARI.join(', ')})`);
      continue;
    }
    if (o.name === 'dere') {
      if (!o.polyline || o.polyline.length < 2) {
        s.uyarilar.push(`canli katmanı: "dere" (nesne ${o.id}) çizgi (polyline) olmalı, yok sayıldı`);
        continue;
      }
      s.dereler.push(cizgi(o));
      continue;
    }
    if (!(o.width > 0 && o.height > 0)) {
      s.uyarilar.push(`canli katmanı: "${o.name}" (nesne ${o.id}) boyutsuz, yok sayıldı`);
      continue;
    }
    if (o.name === 'ordek_yolu') s.ordekYollari.push(elips(o, sayiOzellik(o, 'hiz', ORDEK_HIZ)));
    else if (o.name === 'balik') s.baliklar.push(elips(o, sayiOzellik(o, 'hiz', BALIK_HIZ * (hash(o.id) < 0.5 ? -1 : 1))));
    else s.kusAlanlari.push({ id: o.id, x: o.x, y: o.y, w: o.width, h: o.height, sayi: Math.round(sayiOzellik(o, 'sayi', KUS_SAYI)) });
  }
  return s;
}

/**
 * Cizgi uzerinde `d` px ilerideki nokta ve birim yon: hedef = { x, y, dx, dy }.
 * `d`, [0, boy]'a kirpilir. Yeni nesne yaratmaz (sicak dongu).
 */
export function cizgiNoktasi(c, d, hedef) {
  const dd = d < 0 ? 0 : d > c.boy ? c.boy : d;
  const nk = c.noktalar, bk = c.birikim;
  let i = 1;
  while (i < nk.length - 1 && bk[i] < dd) i++;
  const a = nk[i - 1], b = nk[i];
  const uzun = bk[i] - bk[i - 1];
  const t = uzun > 0 ? (dd - bk[i - 1]) / uzun : 0;
  hedef.x = a.x + (b.x - a.x) * t;
  hedef.y = a.y + (b.y - a.y) * t;
  hedef.dx = uzun > 0 ? (b.x - a.x) / uzun : 0;
  hedef.dy = uzun > 0 ? (b.y - a.y) / uzun : 0;
  return hedef;
}
