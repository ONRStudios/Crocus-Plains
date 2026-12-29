/**
 * client/js/assets.js
 * ---------------------------------------------------------------------------
 * VARLIK YUKLEYICI.
 *
 * KURAL: Bu istemci hicbir sprite'i matematikle CIZMEZ. Her gorsel diskteki
 * bir PNG'den gelir. Sanatci PNG'yi degistirir, kod ayni kalir.
 *
 * Ayrica data/*.json icerik tanimlarini da buradan cekiyoruz; boylece istemci
 * item adlarini/ikonlarini bilir ama KURALLARI bilmez (kurallar sunucuda).
 * ---------------------------------------------------------------------------
 */

import { SURFACE, classifyMask, splitByClass } from '/shared/surface.js';
import { tileShadowTable } from '/shared/tiles.js';
import { canliUrlleri } from '/shared/canliCizim.js';

const imageCache = new Map();

export const Data = {
  items: {}, itemList: [],
  recipes: {}, recipeList: [],
  skills: {}, skillList: [], maxSkillLevel: 50,
  nodes: {}, mobs: {}, stations: {}, npcs: {},
  /** Araziye kurulabilen yapilar (BLOK E2) */
  buildables: {}, buildableList: [], buildSettings: { maxPerPlot: 150, refundRatio: 1 },
  /** Pazar standlari (BLOK E3) */
  market: { rent: 8, leaseMin: 30, maxListings: 10, maxUnitPrice: 100000 }, stallDef: null,
  /** Kiralik binalar (BLOK E4) */
  buildings: { periodMin: 336, graceMin: 60, tiers: {} }, rentSign: null,
  /** Arazinin resimleri: { kazik, tabela } (render/parselSus.js), { toprak, kenar } (render/parselZemin.js) */
  parselGorsel: null,
  qualityTiers: [], qualityDefault: 'common',
  /** Dinamik hava (BLOK H): istemci sadece ADINI ve IKONUNU bilir - havayi sunucu secer. */
  weatherTypes: {},
  /** Dunya haritasi isaretleri (BLOK: harita paneli). Cizimin kendisi PNG. */
  worldMap: { image: null, size: { w: 256, h: 256 }, regions: {} },
  /** Harita simgeleri: ad -> PNG hucre indeksi (data/mapicons.json). */
  mapIcons: { sheet: null, cell: 16, icons: {} },
  /** Sahne listesi: harita simgeleri hedef sahnenin mapIcon alanindan gelir. */
  scenes: {},
};

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} yüklenemedi (${res.status})`);
  return res.json();
}

const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));

/** data/*.json dosyalarini yukler. */
export async function loadContentData() {
  const [items, recipes, skills, nodes, mobs, stations, npcs, quality, builds, market, rentals, weather, worldMap, mapIcons, scenes, lights, tileShadows, daycycle, crops, plots] = await Promise.all([
    getJson('/data/items.json'),
    getJson('/data/recipes.json'),
    getJson('/data/skills.json'),
    getJson('/data/resource_nodes.json'),
    getJson('/data/mobs.json'),
    getJson('/data/stations.json'),
    getJson('/data/npcs.json'),
    getJson('/data/quality.json'),
    getJson('/data/buildables.json'),
    getJson('/data/market.json'),
    getJson('/data/buildings.json'),
    getJson('/data/weather.json'),
    getJson('/data/worldmap.json'),
    getJson('/data/mapicons.json'),
    getJson('/data/scenes.json'),
    getJson('/data/lights.json'),
    getJson('/data/tile_shadows.json'),
    getJson('/data/daycycle.json'),
    getJson('/data/crops.json'),
    getJson('/data/plots.json'),
  ]);

  Data.itemList = items.items;      Data.items = byId(items.items);
  Data.recipeList = recipes.recipes; Data.recipes = byId(recipes.recipes);
  Data.skillList = skills.lines;    Data.skills = byId(skills.lines);
  Data.maxSkillLevel = skills.maxLevel ?? 50;
  Data.nodes = byId(nodes.nodes);
  Data.mobs = byId(mobs.mobs);
  Data.stations = byId(stations.stations);
  Data.npcs = byId(npcs.npcs);
  Data.weatherTypes = byId(weather.types || []);
  /** Hava gecis suresi - sunucu da ayni sayiyi okuyor (server/content/content.js). */
  Data.weatherTransitionSec = weather.transitionSec ?? 8;
  /* GUN FAZLARI - istemci bunlari SADECE CIZIM icin okur.
   * Karari hala sunucu verir: karanlik stat cezasi orada isler ve sunucu
   * 5 saniyede bir dogru parlakligi yollayip bizi hizalar. Ama iki paket
   * ARASINI istemci doldurmazsa isik ve renk 5 saniyelik basamaklarla
   * atlar - safakta ve aksamda bu gozle gorulur. */
  /* EKINLER - cizim icin. Asama sayisini ve serit dosyasini buradan okur;
   * hangi asamada oldugunu SUNUCU soyler (istemci saatten turetmez). */
  Data.crops = byId(crops.crops || []);
  Data.dayPhases = daycycle.phases || [];
  Data.clockOffset = daycycle.clockOffset ?? 0.25;
  /* STATIK HARITA ISIKLARI: haritanin 'lights' katmanindaki noktalar olcusunu
   * buradan alir. Sunucu da ayni dosyayi okur (server/content/content.js) -
   * ikisi ayrisirsa isigin ciziminde durdugun yerde sunucu seni karanlikta
   * sayar. Cizim shared/light.js uzerinden, tek hesapla. */
  Data.lights = lights;
  /* HARITA KARELERININ GOLGE IZI (BLOK W4): cit gibi icinden gorunen kareler.
   * Sunucu da AYNI dosyayi ayni fonksiyonla okuyor (server/content/content.js);
   * ayrisirsa sunucu "golgedesin" derken istemci aydinlik cizer. */
  Data.tileShadows = tileShadowTable(tileShadows);
  Data.lightTypes = byId(lights.types || []);
  Data.playerAura = lights.player?.aura ?? 26;
  Data.worldMap = worldMap;
  Data.mapIcons = mapIcons;
  Data.scenes = byId(scenes.scenes || []);
  // Kalite kademeleri: istemci sadece GOSTERIM ve onizleme icin kullanir
  Data.qualityTiers = quality.tiers || [];
  Data.qualityDefault = quality.default || 'common';
  // Yapi tanimlari: istemci sadece cizim ve onizleme icin okur - kurma
  // izninin kendisi (sahiplik, malzeme, yer) SUNUCUDA dogrulanir.
  Data.buildableList = builds.objects || [];
  Data.buildables = byId(Data.buildableList);
  /* Istasyon yapilari carpisma kutusunu ISTASYONDAN devralir - SUNUCU DA
   * ayni devri yapiyor (server/content/content.js). Bu iki satir ayrisirsa
   * istemci "gectim" der, sunucu "engellendin" der ve oyuncu lastik bantlanir. */
  for (const b of Data.buildableList) {
    if (b.kind !== 'station' || b.collision) continue;
    const st = Data.stations[b.station];
    if (st?.collision) b.collision = st.collision;
  }
  Data.buildSettings = { maxPerPlot: builds.maxPerPlot ?? 150, refundRatio: builds.refundRatio ?? 1 };
  // Pazar: kira ve sinirlar SUNUCUDA da var - istemci sadece gosterim icin okur
  Data.market = {
    rent: market.rent ?? 8, leaseMin: market.leaseMin ?? 30,
    maxListings: market.maxListings ?? 10, maxUnitPrice: market.maxUnitPrice ?? 100000,
  };
  Data.stallDef = market.stall || null;
  Data.buildings = {
    periodMin: rentals.periodMin ?? 336, graceMin: rentals.graceMin ?? 60,
    tiers: rentals.tiers || {},
  };
  Data.rentSign = rentals.sign || null;
  Data.parselGorsel = plots.gorsel || null;   // bedel ve sartlar SUNUCUDA; burada yalniz resim adlari
  return Data;
}

/**
 * Gorsel surumu: sunucu PNG'leri 5 dakika onbellekler; bir PNG yerinde
 * degisirse (ornegin agac tek kareden 3 kareli seride gecti) eski kopya
 * yeni veriyle dilimlenmesin diye istek adresine eklenir. Gorselleri yerinde
 * degistiren bir surum cikarken BIR artir.
 */
const GORSEL_SURUMU = 'g3-11';

/** Tek bir PNG yukler (onbellekli). */
export function loadImage(url) {
  if (imageCache.has(url)) return imageCache.get(url);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Görsel yüklenemedi: ${url}`));
    img.src = `${url}${url.includes('?') ? '&' : '?'}v=${GORSEL_SURUMU}`;
  });
  imageCache.set(url, p);
  return p;
}

/** Yuklenmis gorseli senkron al (yuklenmediyse null). */
const ready = new Map();
export function img(url) { return ready.get(url) || null; }
/** Biten toplu yukleme sayisi: resimlerden turetilen onbellekler (sprites.karakterSayfasi) degisince bosalir. */
export let yuklemeNo = 0;

export async function loadImages(urls) {
  const uniq = [...new Set(urls)];
  const loaded = await Promise.all(uniq.map(async (u) => {
    try { return [u, await loadImage(u)]; }
    catch (e) { console.warn(e.message); return [u, null]; }
  }));
  for (const [u, i] of loaded) if (i) ready.set(u, i);
  yuklemeNo++;
  return ready;
}

/** Resmin pikselleri (RGBA dizisi, w x h). */
function okuPiksel(im, w = im.width, h = im.height) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, w, h).data;
}

const ustBosluklar = new Map();   // adres -> ustteki bos satir sayisi
/**
 * Resmin ustunde kac satir bos (tam saydam)? Cok kareli seritte butun karelerin en ust
 * dolu satiri gecerlidir. Resimden BIR KEZ okunur; resim henuz yoksa 0, o deger saklanmaz.
 */
export function ustBosluk(url) {
  if (ustBosluklar.has(url)) return ustBosluklar.get(url);
  const image = ready.get(url);
  if (!image) return 0;
  const rgba = okuPiksel(image);
  let i = 3;                                  // ilk saydam olmayan pikselin alfasi
  while (i < rgba.length && !rgba[i]) i += 4;
  const n = Math.floor(i / 4 / image.width);
  ustBosluklar.set(url, n);
  return n;
}

/* ==========================================================================
 * YUZEY MASKELERI (BLOK W3)
 *
 * X.png'nin yaninda X.yuzey.png varsa pikselleri siniflanir (kurallar
 * shared/surface.js); gece ise yarayani EMIT, yani kendi isigi (pencere,
 * alev). Maske yoksa sprite tek parca FRONT'tur. Bu yuzden 404 bir hata degil: sanatci maskeyi
 * boyadikca gorunum iyilesir, boyamadikca hicbir sey bozulmaz.
 * ========================================================================== */
const maskReady = new Map();    // sprite url -> maske Image
const layerCache = new Map();   // sprite url -> { image, isik, cati, catiSatir, govde, masked, classes, w }
const maskUrlOf = (url) => url.replace(/\.png$/, '.yuzey.png');

/** Cati hizasini asan duvar bu kadar satira kadar sacak sayilir (saçak, oluk cizgisi). */
const CATI_SACAK = 3;

/**
 * Sprite + maske -> piksel siniflari, tuvaller (olmayan null) ve catiSatir:
 *   isik       kendi isigi olan pikseller (beyaz: pencere, alev)
 *   cati       ust/yatay pikseller (kirmizi: cati, agac tepesi)
 *   catiSatir  cati ustte duz bir bantsa bandin satir sayisi (son kirmizi satir + 1): bu satirlar
 *              gece seridin ortalamasini alir, ayri hucre gerekmez. Yandan bir duvar (kale kulesi,
 *              demircinin yan duvari) cati hizasini asip asagi iniyorsa 0: bant duvari ikiye bolerdi.
 *   govde      catiSatir 0 iken catisi cikarilmis sprite; cati kendi hucresinde islenir
 */
export function surfaceSplit(image, mask) {
  const w = image.width, h = image.height;
  const rgba = okuPiksel(image);
  const classes = classifyMask(okuPiksel(mask, w, h), w * h);
  const tuval = (px) => {
    if (!px) return null;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
    return cv;
  };
  const isik = tuval(splitByClass(rgba, classes, SURFACE.EMIT));
  const catiPx = splitByClass(rgba, classes, SURFACE.TOP);
  const dolu = (i) => rgba[i * 4 + 3] !== 0;
  let catiSatir = 0, govdePx = null;
  if (catiPx) {
    let son = 0;
    for (let i = 0; i < w * h; i++) if (classes[i] === SURFACE.TOP && dolu(i)) son = Math.floor(i / w);
    // Son kirmizi satirin altinda dolu olan her sutunda, ustundeki kirmizi olmayan dolu kosu
    let duvar = 0;
    for (let x = 0; x < w && son + 1 < h; x++) {
      if (!dolu((son + 1) * w + x)) continue;
      let n = 0;
      for (let y = son; y >= 0 && dolu(y * w + x) && classes[y * w + x] !== SURFACE.TOP; y--) n++;
      duvar = Math.max(duvar, n);
    }
    if (duvar <= CATI_SACAK) catiSatir = son + 1;
    else {
      govdePx = new Uint8ClampedArray(rgba);
      for (let i = 0; i < w * h; i++) if (classes[i] === SURFACE.TOP) govdePx[i * 4 + 3] = 0;
    }
  }
  return { isik, cati: tuval(catiPx), catiSatir, govde: tuval(govdePx), rgba, classes, w, h };
}

/**
 * Yuklenmis sprite'in yuzey bilgisi (tembel): `isik` kendi isigi olan
 * pikseller, `cati`/`catiSatir`/`govde` catinin bilgisi (surfaceSplit), `classes` piksel
 * basina SURFACE sinifi (resim genisligi `w`) - pencere/fener EMIT kumeleri bundan
 * okunur. Maskesizde hepsi null.
 */
export function surfaceOf(url) {
  let s = layerCache.get(url);
  if (s) return s;
  const image = ready.get(url);
  if (!image) return null;
  const mask = maskReady.get(url);
  const uyumlu = !!mask && mask.width === image.width && mask.height === image.height;
  if (mask && !uyumlu) {
    console.warn(`Yuzey maskesi olcusu uymuyor, yok sayildi: ${url} ${image.width}x${image.height} vs ${mask.width}x${mask.height}`);
  }
  if (uyumlu) {
    const { isik, cati, catiSatir, govde, classes, w } = surfaceSplit(image, mask);
    s = { image, isik, cati, catiSatir, govde, masked: true, classes, w };
  } else s = { image, isik: null, cati: null, catiSatir: 0, govde: null, masked: false, classes: null, w: image.width };
  layerCache.set(url, s);
  return s;
}

/** Arazinin resimleri. Kazik ve tabela dik durur, maskeleri var; toprak ve kenari zemindir, maskesiz. */
const parselUrlleri = (...alan) => alan.map((a) => Data.parselGorsel?.[a]).filter(Boolean).map(PATHS.sprite);

/** Maske aranacak sprite URL'leri: node, istasyon, yapi (tarla haric), stant, tabela, parsel kazigi. */
export function buildMaskManifest() {
  const urls = [];
  for (const n of Object.values(Data.nodes)) {
    if (n.sprite) urls.push(PATHS.sprite(n.sprite));
    if (n.spriteEmpty) urls.push(PATHS.sprite(n.spriteEmpty));
  }
  for (const s of Object.values(Data.stations)) if (s.sprite) urls.push(PATHS.sprite(s.sprite));
  for (const b of Data.buildableList) {
    if (b.kind === 'farm' || b.kind === 'floor') continue;     // zemin; ekin de maskesiz
    for (const f of [b.sprite, b.spriteOpen, b.spriteRuined]) if (f) urls.push(PATHS.sprite(f));
  }
  for (const rel of Object.values(Data.stallDef?.sprite || {})) urls.push(PATHS.sprite(rel));
  if (Data.rentSign?.sprite) urls.push(PATHS.sprite(Data.rentSign.sprite));
  urls.push(...parselUrlleri('kazik', 'tabela'));
  return [...new Set(urls)];
}

export async function loadSurfaceMasks(urls) {
  const eksik = [];
  await Promise.all(urls.map(async (u) => {
    try { maskReady.set(u, await loadImage(maskUrlOf(u))); }
    catch { eksik.push(u); }
  }));
  layerCache.clear();
  if (eksik.length) {
    const adlar = eksik.slice(0, 4).map((u) => u.split('/').pop()).join(', ');
    console.info(`Yuzey maskesi olmayan ${eksik.length} sprite on yuz sayilacak: ${adlar}${eksik.length > 4 ? ', ...' : ''}`);
  }
  return maskReady;
}

/* ==========================================================================
 * VARLIK YOLLARI - tek yerde
 * ========================================================================== */
export const PATHS = {
  sprite: (rel) => `/assets/sprites/${rel}`,
  character: (name) => `/assets/sprites/characters/${name}.png`,
  items: '/assets/sprites/items/items.png',
  weather: '/assets/sprites/ui/weather.png',
  /** Yakindaki hedefin ustundeki "E" tusu (sprites.js drawRozet). */
  rozet: '/assets/sprites/ui/e_rozeti.png',
  /** Dunya haritasi cizimi - HENUZ OLMAYABILIR, yukleyici bosluga tahammullu. */
  worldMap: (rel) => `/assets/sprites/${rel}`,
  /** Harita simgeleri sayfasi (M paneli). */
  mapIcons: (rel) => `/assets/sprites/${rel}`,
};

/** Oyuncu ve NPC golgesi (16x4 PNG, tools/gen-karakter.js); ayagin altina cizilir. */
export const KARAKTER_GOLGE = 'dunya/karakter_golge.png';
/** Yildirim atesinin iki karesi (32x32, tools/dunya/yangin.js); renderer _drawAtes sirayla cizer. */
export const YANGIN = ['resources/wildfire_a.png', 'resources/wildfire_b.png'];

/**
 * Oyunun ihtiyac duyacagi tum PNG listesini data dosyalarindan uretir.
 * Yeni bir kiyafet/mob/istasyon eklendiginde bu liste kendiliginden buyur.
 */
export function buildImageManifest(appearanceOptions) {
  const urls = [PATHS.items, PATHS.weather, PATHS.rozet];
  if (Data.mapIcons?.sheet) urls.push(PATHS.mapIcons(Data.mapIcons.sheet));

  for (const list of Object.values(appearanceOptions)) {
    for (const n of list) urls.push(PATHS.character(n));
  }
  for (const it of Data.itemList) if (it.paperdoll) urls.push(PATHS.character(it.paperdoll));
  urls.push(PATHS.sprite(KARAKTER_GOLGE));
  for (const f of YANGIN) urls.push(PATHS.sprite(f));
  // Node'lar tek parca PNG: dolu ve bos halleri AYRI dosya
  for (const n of Object.values(Data.nodes)) {
    if (n.sprite) urls.push(PATHS.sprite(n.sprite));
    if (n.spriteEmpty) urls.push(PATHS.sprite(n.spriteEmpty));
  }
  for (const s of Object.values(Data.stations)) if (s.sprite) urls.push(PATHS.sprite(s.sprite));
  // Yapilar: kapinin acik, tarlanin sulanmis hali AYRI dosya (node'lardaki gibi).
  // Burada olmayan resim hic yuklenmez ve oyunda sessizce cizilmez.
  for (const b of Data.buildableList) {
    if (b.sprite) urls.push(PATHS.sprite(b.sprite));
    if (b.spriteOpen) urls.push(PATHS.sprite(b.spriteOpen));
    if (b.spriteWet) urls.push(PATHS.sprite(b.spriteWet));
    if (b.spriteRuined) urls.push(PATHS.sprite(b.spriteRuined));
  }
  // Pazar standi: DORT YON ayri PNG
  for (const rel of Object.values(Data.stallDef?.sprite || {})) urls.push(PATHS.sprite(rel));
  if (Data.rentSign?.sprite) urls.push(PATHS.sprite(Data.rentSign.sprite));
  urls.push(...parselUrlleri('kazik', 'tabela', 'toprak', 'kenar'));
  for (const c of Object.values(Data.crops)) if (c.sprite) urls.push(PATHS.sprite(c.sprite));
  for (const m of Object.values(Data.mobs)) {
    if (m.sheet) urls.push(PATHS.sprite(m.sheet));
    // Olu hali AYRI dosya (node ve yikik yapilardaki gibi)
    if (m.spriteDead) urls.push(PATHS.sprite(m.spriteDead));
    // Golgesi de AYRI PNG (istemci sekil cizmez); kapali harita canavarlarinda yok
    if (m.spriteShadow) urls.push(PATHS.sprite(m.spriteShadow));
  }
  for (const npc of Object.values(Data.npcs)) for (const l of npc.layers || []) urls.push(PATHS.character(l));
  // Canli dunya cizimleri (ordek, serce, yaprak, isiklar...) - shared/canliCizim.js tablosu
  urls.push(...canliUrlleri().map(PATHS.sprite));

  return [...new Set(urls)];
}
