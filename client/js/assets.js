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
  qualityTiers: [], qualityDefault: 'common',
};

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} yuklenemedi (${res.status})`);
  return res.json();
}

const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));

/** data/*.json dosyalarini yukler. */
export async function loadContentData() {
  const [items, recipes, skills, nodes, mobs, stations, npcs, quality] = await Promise.all([
    getJson('/data/items.json'),
    getJson('/data/recipes.json'),
    getJson('/data/skills.json'),
    getJson('/data/resource_nodes.json'),
    getJson('/data/mobs.json'),
    getJson('/data/stations.json'),
    getJson('/data/npcs.json'),
    getJson('/data/quality.json'),
  ]);

  Data.itemList = items.items;      Data.items = byId(items.items);
  Data.recipeList = recipes.recipes; Data.recipes = byId(recipes.recipes);
  Data.skillList = skills.lines;    Data.skills = byId(skills.lines);
  Data.maxSkillLevel = skills.maxLevel ?? 50;
  Data.nodes = byId(nodes.nodes);
  Data.mobs = byId(mobs.mobs);
  Data.stations = byId(stations.stations);
  Data.npcs = byId(npcs.npcs);
  // Kalite kademeleri: istemci sadece GOSTERIM ve onizleme icin kullanir
  Data.qualityTiers = quality.tiers || [];
  Data.qualityDefault = quality.default || 'common';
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
};

/**
 * Oyunun ihtiyac duyacagi tum PNG listesini data dosyalarindan uretir.
 * Yeni bir kiyafet/mob/istasyon eklendiginde bu liste kendiliginden buyur.
 */
export function buildImageManifest(appearanceOptions) {
  const urls = [PATHS.items, PATHS.ui];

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
  for (const m of Object.values(Data.mobs)) if (m.sheet) urls.push(PATHS.sprite(m.sheet));
  for (const npc of Object.values(Data.npcs)) for (const l of npc.layers || []) urls.push(PATHS.character(l));

  return [...new Set(urls)];
}
