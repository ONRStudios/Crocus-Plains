/**
 * tests/_yol.mjs - cevrimici testlerin ORTAK yol bulucusu.
 *
 * Eskiden sekiz test dosyasi kendi gridOf/bfs/mark kopyasini tasiyordu ve
 * yalniz tek "collision" katmanini ile nokta spawn'i okuyordu. Burada harita
 * TiledMap ile okunur: kati = harita disi || map.collision (butun carpisma
 * katmanlarinin birlesimi) || spawn engeli. Spawn engeli, ayak noktasindaki
 * (spawnAyak) kaynak/istasyon/mob carpisma kutusunun kapladigi karelerdir;
 * bunlar carpisma katmaninda GORUNMEZ ama oyuncuyu durdurur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { EXTRA_SPAWNS, spawnAyak } from '../server/game/spawns.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TS = 16;
const veri = (ad) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', ad), 'utf8'));

// Carpisma kutulari: agac, kaya, tezgah, mob...
const DEFS = {};
for (const [dosya, alan] of [['resource_nodes', 'nodes'], ['stations', 'stations'], ['mobs', 'mobs']]) {
  for (const d of veri(`${dosya}.json`)[alan]) DEFS[d.id] = d;
}
const TEZGAH_KUTU = veri('market.json').stall?.collision;

const onbellek = new Map();

/** sceneId: sahne kimligi ya da '.tmj' ile biten harita yolu (sahne olmayan kaynak harita). */
export function izgara(sceneId) {
  if (onbellek.has(sceneId)) return onbellek.get(sceneId);
  const def = sceneId.endsWith('.tmj') ? { map: sceneId } : veri('scenes.json').scenes.find((s) => s.id === sceneId);
  if (!def) throw new Error(`Sahne yok: ${sceneId}`);
  const abs = path.join(ROOT, def.map);
  const json = JSON.parse(fs.readFileSync(abs, 'utf8'));
  const map = new TiledMap(json, def.map, { tilesetDefs: readTilesetDefs(json, abs) });

  const eng = new Set();
  const isaretle = (x, y, b) => {
    for (let ty = Math.floor((y - b.h) / TS); ty <= Math.floor(y / TS); ty++)
      for (let tx = Math.floor((x - b.w / 2) / TS); tx <= Math.floor((x + b.w / 2) / TS); tx++)
        if (map.inBounds(tx, ty)) eng.add(ty * map.width + tx);   // kenarda: diger satira tasmasin
  };
  for (const o of map.spawns) {
    const b = DEFS[o.kind]?.collision;
    if (!b) continue;
    const a = spawnAyak(o);
    isaretle(a.x, a.y, b);
  }
  // Haritada olmayan, kodda tanimli ek spawn'lar (kuyu gibi)
  for (const e of EXTRA_SPAWNS[sceneId] || []) {
    if (!map.inBounds(e.tx, e.ty)) continue;
    const b = DEFS[e.kind]?.collision;
    if (b) isaretle(e.tx * TS + TS / 2, e.ty * TS + TS, b);
  }
  // Pazar tezgahlarinin kendisi de kati
  if (TEZGAH_KUTU) {
    for (const o of map.objectLayers.stalls || []) isaretle(o.x, o.y, TEZGAH_KUTU);
  }

  const g = {
    w: map.width, h: map.height, map,
    solid: (tx, ty) => !map.inBounds(tx, ty) || map.collision[ty * map.width + tx] !== 0
      || eng.has(ty * map.width + tx),
  };
  onbellek.set(sceneId, g);
  return g;
}

/** 4 komsulu BFS; hedef doluysa 4 kareye kadar en yakin bos kareye gider. */
export function yolBul(sceneId, fx, fy, tx, ty) {
  const g = izgara(sceneId);
  const key = (x, y) => y * g.w + x;
  if (g.solid(tx, ty)) {
    let found = null;
    for (let r = 1; r <= 4 && !found; r++)
      for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r && !found; dx++)
        if (!g.solid(tx + dx, ty + dy)) found = [tx + dx, ty + dy];
    if (!found) return null;
    [tx, ty] = found;
  }
  const prev = new Map([[key(fx, fy), null]]);
  const q = [[fx, fy]]; let head = 0;
  while (head < q.length) {
    const [x, y] = q[head++];
    if (x === tx && y === ty) {
      const yol = []; let cx = x, cy = y, k = key(x, y);
      while (true) { yol.push([cx, cy]); const p = prev.get(k); if (!p) break; [cx, cy] = p; k = key(cx, cy); }
      return yol.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (g.solid(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), [x, y]); q.push([nx, ny]);
    }
  }
  return null;
}
