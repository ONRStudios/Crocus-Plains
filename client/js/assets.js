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

const imageCache = new Map();

export const Data = {
  items: {}, itemList: [],
  recipes: {}, recipeList: [],
  skills: {}, skillList: [], maxSkillLevel: 50,
  nodes: {}, mobs: {}, stations: {}, npcs: {},
  /** Araziye kurulabilen yapilar (BLOK E2) */
  buildables: {}, buildableList: [], buildSettings: { maxPerPlot: 60, refundRatio: 1 },
  /** Pazar standlari (BLOK E3) */
  market: { rent: 8, leaseMin: 30, maxListings: 10, maxUnitPrice: 100000 }, stallDef: null,
  /** Kiralik binalar (BLOK E4) */
  buildings: { periodMin: 336, graceMin: 60, tiers: {} }, rentSign: null,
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
  if (!res.ok) throw new Error(`${url} yuklenemedi (${res.status})`);
  return res.json();
}

const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));

/** data/*.json dosyalarini yukler. */
export async function loadContentData() {
  const [items, recipes, skills, nodes, mobs, stations, npcs, quality, builds, market, rentals, weather, worldMap, mapIcons, scenes, lights, daycycle, crops] = await Promise.all([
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
    getJson('/data/daycycle.json'),
    getJson('/data/crops.json'),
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
  Data.buildSettings = { maxPerPlot: builds.maxPerPlot ?? 60, refundRatio: builds.refundRatio ?? 1 };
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
  return Data;
}

/** Tek bir PNG yukler (onbellekli). */
export function loadImage(url) {
  if (imageCache.has(url)) return imageCache.get(url);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gorsel yuklenemedi: ${url}`));
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

/** Yuklenmis gorseli senkron al (yuklenmediyse null). */
const ready = new Map();
export function img(url) { return ready.get(url) || null; }

export async function loadImages(urls) {
  const uniq = [...new Set(urls)];
  const loaded = await Promise.all(uniq.map(async (u) => {
    try { return [u, await loadImage(u)]; }
    catch (e) { console.warn(e.message); return [u, null]; }
  }));
  for (const [u, i] of loaded) if (i) ready.set(u, i);
  return ready;
}

/* ==========================================================================
 * VARLIK YOLLARI - tek yerde
 * ========================================================================== */
export const PATHS = {
  sprite: (rel) => `/assets/sprites/${rel}`,
  character: (name) => `/assets/sprites/characters/${name}.png`,
  items: '/assets/sprites/items/items.png',
  ui: '/assets/sprites/ui/ui.png',
  weather: '/assets/sprites/ui/weather.png',
  /** Dunya haritasi cizimi - HENUZ OLMAYABILIR, yukleyici bosluga tahammullu. */
  worldMap: (rel) => `/assets/sprites/${rel}`,
  /** Harita simgeleri sayfasi (M paneli). */
  mapIcons: (rel) => `/assets/sprites/${rel}`,
};

/**
 * Oyunun ihtiyac duyacagi tum PNG listesini data dosyalarindan uretir.
 * Yeni bir kiyafet/mob/istasyon eklendiginde bu liste kendiliginden buyur.
 */
export function buildImageManifest(appearanceOptions) {
  const urls = [PATHS.items, PATHS.ui, PATHS.weather];
  if (Data.mapIcons?.sheet) urls.push(PATHS.mapIcons(Data.mapIcons.sheet));

  for (const list of Object.values(appearanceOptions)) {
    for (const n of list) urls.push(PATHS.character(n));
  }
  for (const it of Data.itemList) if (it.paperdoll) urls.push(PATHS.character(it.paperdoll));
  // Node'lar tek parca PNG: dolu ve bos halleri AYRI dosya
  for (const n of Object.values(Data.nodes)) {
    if (n.sprite) urls.push(PATHS.sprite(n.sprite));
    if (n.spriteEmpty) urls.push(PATHS.sprite(n.spriteEmpty));
  }
  for (const s of Object.values(Data.stations)) if (s.sprite) urls.push(PATHS.sprite(s.sprite));
  // Yapilar: kapinin acik ve kapali hali AYRI dosya (node'lardaki gibi)
  for (const b of Data.buildableList) {
    if (b.sprite) urls.push(PATHS.sprite(b.sprite));
    if (b.spriteOpen) urls.push(PATHS.sprite(b.spriteOpen));
    if (b.spriteRuined) urls.push(PATHS.sprite(b.spriteRuined));
  }
  // Pazar standi: DORT YON ayri PNG
  for (const rel of Object.values(Data.stallDef?.sprite || {})) urls.push(PATHS.sprite(rel));
  if (Data.rentSign?.sprite) urls.push(PATHS.sprite(Data.rentSign.sprite));
  for (const c of Object.values(Data.crops)) if (c.sprite) urls.push(PATHS.sprite(c.sprite));
  for (const m of Object.values(Data.mobs)) {
    if (m.sheet) urls.push(PATHS.sprite(m.sheet));
    // Olu hali AYRI dosya (node ve yikik yapilardaki gibi)
    if (m.spriteDead) urls.push(PATHS.sprite(m.spriteDead));
  }
  for (const npc of Object.values(Data.npcs)) for (const l of npc.layers || []) urls.push(PATHS.character(l));

  return [...new Set(urls)];
}
