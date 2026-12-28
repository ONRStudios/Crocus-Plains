/**
 * tests/_harita.mjs - acik sahnenin haritasi, bolgeleri ve baslangic noktasi.
 *
 * Sunuculu testler koordinati elle yazmaz, harita yolunu bilmez: sahnenin
 * haritasi data/scenes.json'dan okunur. Harita degisince testler de onunla gider.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sahneleriAyir } from '../server/content/content.js';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const onbellek = new Map();

/** @returns {{ json: object, map: TiledMap, rel: string }}  rel: proje kokune gore yol */
export function acikHarita(id = 'meadowbrook') {
  if (onbellek.has(id)) return onbellek.get(id);
  const sahneler = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8'));
  const sahne = sahneleriAyir(sahneler).acik.find((s) => s.id === id);
  if (!sahne) throw new Error(`Acik sahne yok: ${id}`);
  const abs = path.join(ROOT, sahne.map);
  const json = JSON.parse(fs.readFileSync(abs, 'utf8'));
  const harita = {
    json,
    map: new TiledMap(json, sahne.map, { tilesetDefs: readTilesetDefs(json, abs) }),
    rel: sahne.map,
  };
  onbellek.set(id, harita);
  return harita;
}

/** "zones" katmanindaki adli bolge (kapi, giris...). Yoksa hata. */
export function zon(ad, id = 'meadowbrook') {
  const z = acikHarita(id).map.zones.find((o) => o.name === ad);
  if (!z) throw new Error(`${id} haritasinda "${ad}" diye bir bolge yok`);
  return z;
}

/** Yeni karakterin dogdugu nokta (px) - sunucudaki Scene ile ayni bolge. */
export function baslangic() {
  const z = acikHarita().map.findZone('player_start');
  if (!z) throw new Error('haritada player_start bolgesi yok');
  return { x: z.x, y: z.y };
}
