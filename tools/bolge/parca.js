/**
 * tools/bolge/parca.js
 * ---------------------------------------------------------------------------
 * PARCA: elle (Tiled'da) duzenlenen kucuk harita, buyuk bolgeye buradan girer.
 * parcaCoz, tools/dunya/harita.js zeminKatmanlari'nin TERSIDIR: karo katmanlarindan
 * kose harflerini geri okur, nesneleri ad, ayak noktasi ve kendi ozellikleriyle verir.
 * Parca haritasi yalniz okunur; gecis karolari buyuk haritayla birlikte yeniden secilir.
 *
 * El isi SESSIZCE KAYBOLMAZ: buyuk haritaya gelemeyecek bir karo ya da taninmayan bir
 * katman varsa parcaCoz hata verir ve uretim durur.
 * ---------------------------------------------------------------------------
 */
import { nesneleriCoz } from '../../shared/nesne.js';
import { ZEMIN } from '../dunya/zeminDuzen.js';

/** Alttan uste: ust katman kosenin harfini ezer. */
const HARF = { acik_cim: 'a', yol: 'p', kum: 's', su: 'w', derin: 'd' };
const ZEMIN_SETI = 'meadow_zemin';

/** Buyuk haritaya gelen katmanlar. */
export const TASINAN = [...Object.keys(HARF), 'nesneler', 'spawns', 'canli', 'zones', 'stalls', 'buildings'];
/**
 * BILEREK gelmeyenler (docs/CONTENT.md 49 ayni listeyi anlatir): cim ve collision_oto
 * buyuk haritada yeniden uretilir; lights ve collision_elle bugun bos. Gelen spawns
 * ve zones'tan ayiklananlar: kasabaSpawn.js.
 */
export const TASINMAYAN = ['cim', 'lights', 'collision_elle', 'collision_oto'];

/** Parcada olup buyuk haritaya gelemeyecek her sey, katmani ve karesiyle. */
function gelemeyenler(tmj, map) {
  const liste = tmj.layers.filter((l) => !TASINAN.includes(l.name) && !TASINMAYAN.includes(l.name))
    .map((l) => `"${l.name}" katmanı tanınmıyor; taşınan katmanlar: ${TASINAN.join(', ')}`);
  for (const ad of ['cim', ...Object.keys(HARF)]) {
    const yabanci = new Map();                 // karonun adi ve seti -> { ilk, adet }
    (tmj.layers.find((l) => l.name === ad)?.data || []).forEach((gid, i) => {
      const bilgi = gid ? map.tileInfo(gid) : null, set = bilgi?.tileset.def?.name;
      if (!gid || set === ZEMIN_SETI) return;
      const karo = `"${bilgi?.name || gid}" karosu (${set ?? 'bilinmeyen set'})`;
      if (!yabanci.has(karo)) yabanci.set(karo, { ilk: `${i % map.width},${Math.floor(i / map.width)}`, adet: 0 });
      yabanci.get(karo).adet++;
    });
    for (const [karo, { ilk, adet }] of yabanci) liste.push(`"${ad}" katmanı ${ilk}${adet > 1 ? ` ve ${adet - 1} kare daha` : ''}: ${karo}; zemine yalnız ${ZEMIN_SETI} karosu konur`);
  }
  return liste;
}

/**
 * @param {object} tmj parcanin ham JSON'u
 * @param {import('../../shared/tiledMap.js').TiledMap} map ayni haritanin okunmus hali
 * @returns {{ kose: string[][], nesneler: {ad: string, x: number, y: number, flipX: boolean, properties?: object[]}[], canli: object[] }}
 *   kose: (H+1) x (W+1) harf, 'g' bos; nesneler: ayak noktasi, parcanin sol ustunden KARO,
 *   properties: nesnenin Tiled'da kendisine verilen ozellikler (karosununkiler degil);
 *   canli: `canli` katmaninin ham nesneleri (parcanin pikselinde)
 */
export function parcaCoz(tmj, map) {
  const sorunlar = gelemeyenler(tmj, map);
  if (sorunlar.length) throw new Error(`${map.sourcePath} büyük bölgeye taşınamıyor:\n  ${sorunlar.slice(0, 40).join('\n  ')}`);
  const W = map.width, H = map.height;
  const kose = Array.from({ length: H + 1 }, () => new Array(W + 1).fill('g'));
  for (const [ad, harf] of Object.entries(HARF)) {
    const veri = tmj.layers.find((l) => l.name === ad)?.data || [];
    veri.forEach((gid, i) => {
      if (!gid) return;
      const { local } = map.tileInfo(gid);
      const bit = local < ZEMIN.sutun ? 15 : local % ZEMIN.sutun;      // ilk satir: tam dolu karolar
      const x = i % W, y = Math.floor(i / W);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b], k) => { if (bit & (1 << k)) kose[y + b][x + a] = harf; });
    });
  }
  const ozellikler = new Map((tmj.layers.find((l) => l.name === 'nesneler')?.objects || []).map((o) => [o.id, o.properties]));
  const nesneler = nesneleriCoz(map).map((n) => ({
    ad: n.ad, x: n.x / map.tileWidth, y: n.y / map.tileHeight, flipX: n.flipX,
    ...(ozellikler.get(n.id)?.length ? { properties: ozellikler.get(n.id) } : {}),
  }));
  return { kose, nesneler, canli: tmj.layers.find((l) => l.name === 'canli')?.objects || [] };
}
