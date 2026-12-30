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

import { nesneleriCoz } from './nesne.js';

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
 * HAVA GECISI - eski hava ile yenisi arasindaki karisim.
 *
 * Hava degistigi an her sey yerine oturursa ekran "pat" diye atlar. Onun
 * yerine degisimden bu yana gecen sureye bakip iki tanimi karistiriyoruz;
 * parlaklik, isik menzili ve pus AYNI egriyi izledigi icin gozle hepsi tek
 * bir hareket gibi gorunur.
 *
 * ILERLEME PAKETLE YOLLANMAZ, HESAPLANIR: sunucu ve istemci "sahne kac
 * saniye once degisti" bilgisinden ayni t'yi bulur. Boylece gecis boyunca
 * saniyede 10 paket yollamak gerekmez ve iki taraf ayrisamaz - ayrisirlarsa
 * oyuncu isik icinde durup karanlik cezasi yerdi.
 *
 * @param {number} now         simdi (ms)
 * @param {number} changedAt   havanin degistigi an (ms)
 * @param {number} transitionMs gecis suresi
 * @returns {number} 0..1
 */
export function weatherProgress(now, changedAt, transitionMs) {
  if (!(transitionMs > 0) || !changedAt) return 1;
  const t = (now - changedAt) / transitionMs;
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/**
 * Iki hava tanimini karistirir. Donen nesne bir hava tanimi gibi kullanilir
 * (lightMult / radiusMult / fog) - effectiveRadius de onu oldugu gibi alir.
 *
 * Eksik alanlarin varsayilani "etkisiz": carpanlar 1, pus 0. Boylece
 * 'clear' turu hicbir alan yazmadan dogru davranir.
 */
export function blendWeather(prevDef, nextDef, t) {
  const al = (d, k, bos) => (typeof d?.[k] === 'number' ? d[k] : bos);
  const kar = (k, bos) => {
    const a = al(prevDef, k, bos), b = al(nextDef, k, bos);
    return a + (b - a) * t;
  };
  return { lightMult: kar('lightMult', 1), radiusMult: kar('radiusMult', 1), fog: kar('fog', 0) };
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
 * Istasyonun ya da kurulu yapinin isik tanimi. YIKIK yapi isik vermez: cizimi
 * sonuktur (spriteRuined), tamir edilince yeniden yanar.
 * @param {object|null} def  data/buildables.json ya da data/stations.json tanimi
 * @param {boolean} yikik    aidati odenmemis arazide mi (sunucu damaged, istemci d)
 * @returns {object|null}
 */
export function yapiIsigi(def, yikik = false) {
  return yikik ? null : def?.light || null;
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

  const yap = (id, kind, x, y, props) => {
    const def = types[kind] || fallback;
    return {
      id,
      kind: def?.id || kind || 'torch',
      x,
      y,
      radius: Number(props?.radius) || def?.radius || 0,
      color: props?.color || def?.color || '#ffb45a',
      weatherProof: def?.weatherProof === true,
      // Turun ozellikleri (data/lights.json ustundeki not)
      sabit: def?.sabit === true,
      guc: def?.guc ?? 1,
      parilti: def?.parilti || null,
      hale: def?.hale !== false,
    };
  };

  const lights = (map.objectLayers?.lights || []).map((o) => yap(o.id, o.kind, o.x, o.y, o.props));
  // 'nesneler' katmaninda 'isik' ozelligi olan nesne (fener gibi) de isik verir;
  // isik noktasi ayagin isikY piksel ustu. Tiled nesne kimlikleri harita boyunca tekil.
  const nesneIsiklari = nesneleriCoz(map).filter((n) => n.isik)
    .map((n) => yap(n.id, n.isik, n.x, n.y - (n.isikY || 0), n.props));
  return [...lights, ...nesneIsiklari].filter((l) => l.radius > 0);
}
