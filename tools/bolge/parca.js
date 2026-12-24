/**
 * tools/bolge/parca.js
 * ---------------------------------------------------------------------------
 * PARCA: elle (Tiled'da) duzenlenen kucuk harita, buyuk bolgeye buradan girer.
 * parcaCoz, tools/dunya/harita.js zeminKatmanlari'nin TERSIDIR: karo katmanlarindan
 * kose harflerini geri okur, nesneleri ad ve ayak noktasiyla verir. Parca haritasi
 * yalniz okunur; gecis karolari buyuk haritayla birlikte yeniden secilir.
 * ---------------------------------------------------------------------------
 */
import { nesneleriCoz } from '../../shared/nesne.js';
import { ZEMIN } from '../dunya/zeminDuzen.js';

/** Alttan uste: ust katman kosenin harfini ezer. */
const HARF = { acik_cim: 'a', yol: 'p', kum: 's', su: 'w', derin: 'd' };

/**
 * @param {object} tmj parcanin ham JSON'u
 * @param {import('../../shared/tiledMap.js').TiledMap} map ayni haritanin okunmus hali
 * @returns {{ kose: string[][], nesneler: {ad: string, x: number, y: number, flipX: boolean}[], canli: object[] }}
 *   kose: (H+1) x (W+1) harf, 'g' bos; nesneler: ayak noktasi, parcanin sol ustunden KARO;
 *   canli: `canli` katmaninin ham nesneleri (parcanin pikselinde)
 */
export function parcaCoz(tmj, map) {
  const W = map.width, H = map.height;
  const kose = Array.from({ length: H + 1 }, () => new Array(W + 1).fill('g'));
  for (const [ad, harf] of Object.entries(HARF)) {
    const veri = tmj.layers.find((l) => l.name === ad)?.data || [];
    veri.forEach((gid, i) => {
      const karo = gid ? map.tileInfo(gid) : null;
      if (karo?.tileset.def?.name !== 'meadow_zemin') return;
      const bit = karo.local < ZEMIN.sutun ? 15 : karo.local % ZEMIN.sutun;      // ilk satir: tam dolu karolar
      const x = i % W, y = Math.floor(i / W);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b], k) => { if (bit & (1 << k)) kose[y + b][x + a] = harf; });
    });
  }
  const nesneler = nesneleriCoz(map).map((n) => ({ ad: n.ad, x: n.x / map.tileWidth, y: n.y / map.tileHeight, flipX: n.flipX }));
  return { kose, nesneler, canli: tmj.layers.find((l) => l.name === 'canli')?.objects || [] };
}
