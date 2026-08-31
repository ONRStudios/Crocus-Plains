/**
 * shared/light.js
 * ---------------------------------------------------------------------------
 * ISIK MENZILI - hem sunucu hem istemci AYNI hesabi kullanir.
 *
 * NEDEN PAYLASIMLI: sunucu "karanliktasin" deyip stat dusururken istemci
 * ayni yerde aydinlik ciziyorsa oyuncu neden cezalandirildigini anlamaz.
 * Yaricap tek bir yerde hesaplanmali - burasi.
 *
 * ISIK KAYNAKLARI (data/lights.json ustundeki nota bak):
 *   statik harita isigi | arazi yapisi | tasinan esya
 * Ucu de ayni iki soruya cevap verir: yaricapi kac, hava onu etkiler mi?
 * ---------------------------------------------------------------------------
 */

/**
 * Havanin isik menziline carpani.
 *
 * Yagmur ve firtina alevi boger, menzili kisar. Ama fenerin cami vardir,
 * buyulu isik zaten alev degildir, pencere catinin altindadir - onlar muaf.
 * Bu ayrim ileride lantern/arcane eklenince kendiliginden calissin diye
 * kaynagin KENDI tanimindan (weatherProof) okunuyor, tur listesinden degil.
 *
 * @param {object|null} weatherDef  data/weather.json -> types[] icinden biri
 * @param {boolean} weatherProof    kaynak havadan etkilenmiyor mu
 */
export function weatherRadiusMult(weatherDef, weatherProof = false) {
  if (weatherProof) return 1;
  const m = weatherDef?.radiusMult;
  return typeof m === 'number' && m > 0 ? m : 1;
}

/**
 * Bir kaynagin O ANKI menzili.
 * @param {number} base            tanimdaki yaricap (piksel)
 * @param {object|null} lightDef   kaynagin isik tanimi ({ radius, weatherProof })
 * @param {object|null} weatherDef o anki hava
 */
export function effectiveRadius(base, lightDef, weatherDef) {
  if (!(base > 0)) return 0;
  return base * weatherRadiusMult(weatherDef, lightDef?.weatherProof === true);
}

/**
 * Tiled'daki 'lights' obje katmanini oyunun kullandigi hale getirir.
 *
 * Haritadaki nokta SADECE yer bildirir; yaricap/renk turden gelir
 * (data/lights.json). Boylece butun sehrin mesalelerini tek satirdan
 * ayarlayabilirsin - 90 nesneyi tek tek duzeltmek gerekmez. Tek bir isik
 * icin istisna gerekiyorsa Tiled'da 'radius' ozelligi yazmak yeter.
 *
 * @param {import('./tiledMap.js').TiledMap} map
 * @param {object} lightData  data/lights.json
 */
export function lightsFromMap(map, lightData) {
  const types = {};
  for (const t of lightData?.types || []) types[t.id] = t;
  const fallback = types[lightData?.defaultType] || lightData?.types?.[0] || null;

  return (map.objectLayers?.lights || []).map((o) => {
    const def = types[o.kind] || fallback;
    const radius = Number(o.props?.radius) || def?.radius || 0;
    return {
      id: o.id,
      kind: def?.id || o.kind || 'torch',
      x: o.x,
      y: o.y,
      radius,
      color: o.props?.color || def?.color || '#ffb45a',
      weatherProof: def?.weatherProof === true,
    };
  }).filter((l) => l.radius > 0);
}
