/**
 * tools/dunya/koruma.js
 * ---------------------------------------------------------------------------
 * URETEC KORUMASI - hangi uretec hangi haritaya yazabilir.
 *
 *   uretec: "meadow-v2"   yeni ureteclerin (gen-meadowbrook, gen-ic-mekan) yazdigi
 *                         harita. ESKI ureticiler (gen-map, gen-biomes,
 *                         gen-indoor-scenes, gen-plots, gen-market, gen-rentals,
 *                         gen-lights) bu haritaya --force ile de YAZMAZ.
 *   devredildi: true      harita Tiled'a devredildi (kullanici elle duzenliyor);
 *                         yeni ureticiler de --force ile bile yazmaz.
 *   ozet: "<sha256>"      dosyanin iceriginden hesaplanir (gen-bolge, gen-ic-magara).
 *                         Dosya elle degisince tutmaz; uretec o dosyanin ustune yazmaz.
 *
 * Ozellikler Tiled'in harita ozelliklerinden okunur ([{ name, type, value }]).
 * ---------------------------------------------------------------------------
 */

import crypto from 'node:crypto';

export const YENI_URETEC = 'meadow-v2';

/** Haritanin iceriginin ozeti (sha256); `ozet` ozelliginin kendisi haric. */
export const ozetHesapla = (tmj) => crypto.createHash('sha256')
  .update(JSON.stringify({ ...tmj, properties: tmj.properties.filter((p) => p.name !== 'ozet') })).digest('hex');

/** Ham .tmj JSON'unun harita ozelligi (Tiled dizisi ya da duz nesne). */
function ozellik(json, ad) {
  const p = json?.properties;
  if (Array.isArray(p)) return p.find((q) => q.name === ad)?.value;
  return p?.[ad];
}

/** Harita yeni uretecle mi yapildi (uretec === 'meadow-v2')? */
export const yeniUretecHaritasi = (json) => ozellik(json, 'uretec') === YENI_URETEC;

/** Harita Tiled'a devredildi mi (devredildi === true)? */
export const devredildiMi = (json) => ozellik(json, 'devredildi') === true;

/**
 * Eski uretec, hedef haritayi yazmadan once cagirir: harita yeni uretecinse
 * Turkce soyler ve surecten 1 ile cikar (--force olsa da). json yoksa (dosya
 * henuz yok) bir sey yapmaz.
 */
export function eskiUreticiDur(rel, json) {
  if (!json || !yeniUretecHaritasi(json)) return;
  // Ic mekanlarin yeni ureteci ayri (tools/gen-ic-mekan.js)
  const yeni = /(^|[\\/])indoor_[^\\/]*\.tmj$/.test(rel) ? 'npm run gen:ic-mekan' : 'npm run gen:meadowbrook';
  console.log(`${rel}: bu harita yeni üreteçle yapıldı (uretec: ${YENI_URETEC}) - eski üreteç yazmıyor. Değişiklik için Tiled'ı ya da ${yeni} kullan.`);
  process.exit(1);
}
