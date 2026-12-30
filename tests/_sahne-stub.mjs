/**
 * tests/_sahne-stub.mjs
 * ---------------------------------------------------------------------------
 * KARANLIK SAHNESI - test yardimcisi.
 *
 * Bu projede testler taklit kod yazmaz, GERCEK sunucu kodunu kosturur:
 * `Scene.prototype._refreshDarkness` sahte bir sahneye baglanip cagirilir.
 * Sahte sahne, o fonksiyonun okudugu alanlari tasiyan kucuk bir nesnedir -
 * gercek Scene kurmak harita dosyasi, entity'ler, her sey ister.
 *
 * NEDEN ORTAK BIR DOSYA:
 * Bu stub eskiden UC AYRI YERDE elle yaziliydi (daylight'ta iki, mobs'ta
 * bir). Buzdolabina yapistirilmis uc ayri alisveris listesi gibi: Scene'e
 * karanlikla ilgili yeni bir alan eklenince digerleri sessizce eksik
 * kaliyordu. Iki kere yasandi:
 *
 *   1. Haritanin statik isiklari (`lights`) eklendiginde
 *   2. Yildirim atesleri (`fires`) eklendiginde - mobs paketi cakildi
 *
 * Ikisi de COKME oldugu icin fark edildi. Asil tehlike sessiz olani:
 * eksik alanla fonksiyon cokmeden calisirsa, test kodun bir parcasini hic
 * kosturmadan "gecti" der.
 *
 * Artik tek yer var. Ustune `eksikAlanlar()` var: gercek fonksiyonun
 * kaynagini okuyup `this.X` diye ne okuyorsa stub'da var mi diye bakar -
 * yani bir dahaki alan eklendiginde test SOYLER, beklemek gerekmez.
 * ---------------------------------------------------------------------------
 */
import { Scene } from '../server/game/scene.js';

/**
 * Karanlik kontrolu icin sahte sahne.
 *
 * @param content Content nesnesi (gercegi)
 * @param {object} s
 *   isik      0..1 ortam isigi (currentLight'in donecegi deger)
 *   faz       'night' | 'day' | 'dawn' | 'dusk'
 *   entityler entitiesNear'in donecegi liste (mesale tutan oyuncular vb.)
 *   hava      'clear' | 'rain' | 'fog' | 'storm'
 *   statik    haritanin sabit isiklari
 *   atesler   yildirimin biraktigi atesler (BLOK S3)
 *   duvarlar  [[tx, ty], ...] isigi kesen kareler (BLOK W - golge)
 *   kutular   [{l, t, r, b}, ...] isigi kesen entity kutulari (piksel)
 */
export function karanlikSahne(content, s = {}) {
  const {
    isik = 1, faz = 'night', entityler = [],
    hava = 'clear', statik = [], atesler = [], duvarlar = [], kutular = [],
  } = s;
  const duvar = new Set(duvarlar.map(([tx, ty]) => `${tx},${ty}`));

  return {
    content,
    /* Hava ve isiklar gercek Scene'de constructor'da kuruluyor - stub da
     * tasimali, yoksa test kodun yarisini calistirir. */
    weather: hava,
    lights: statik,
    fires: atesler,
    /* weatherAt = 0 "gecis bitti" demek: karisim dogrudan mevcut havanin
     * tanimi olur, yani hava gecisi de gercek kodla kosar. */
    weatherPrev: 'clear',
    weatherAt: 0,
    weatherMix: Scene.prototype.weatherMix,
    currentLight: () => isik,
    entitiesNear: () => entityler,
    phaseId: () => faz,
    isNight: Scene.prototype.isNight,
    lightRadiusOf: Scene.prototype.lightRadiusOf,
    _refreshDarkness: Scene.prototype._refreshDarkness,
    /* GOLGE (BLOK W): gercek kod isiktan oyuncuya isin atiyor ve her karede
     * 'isigi keser mi' diye buraya soruyor. Duvar verilmediyse hicbir kare
     * kesmez - eski testler oldugu gibi gecer. */
    collider: { occluders: () => ({ tile: (tx, ty) => duvar.has(`${tx},${ty}`), rects: kutular }) },
  };
}

/** Karanlik kontrolunun okudugu alanlari tasiyan sahte oyuncu. */
export function sahtePlayer(x = 500, y = 500) {
  return {
    x, y,
    timedEffects: [], effects: [], hunger: 100,
    inDark: false, darkCheckAt: 0,
    refreshVitals() {}, session: { send() {} },
  };
}

/**
 * GERCEK fonksiyon stub'da OLMAYAN bir alan okuyor mu?
 *
 * `_refreshDarkness`in kaynagini okur, `this.X` seklindeki her erisimi
 * toplar ve stub'da karsiligi var mi diye bakar. Boylece "Scene'e alan
 * eklendi ama stub guncellenmedi" durumu bir dahakine COKMEYI beklemeden,
 * testin kendisi tarafindan soylenir.
 *
 * @returns eksik alan adlari (bos dizi = her sey yerinde)
 */
export function eksikAlanlar(content) {
  const kaynak = Scene.prototype._refreshDarkness.toString();
  const stub = karanlikSahne(content);
  const okunan = new Set();
  for (const m of kaynak.matchAll(/\bthis\.([A-Za-z_$][\w$]*)/g)) okunan.add(m[1]);
  return [...okunan].filter((ad) => !(ad in stub));
}
