/**
 * server/game/tilesetDefs.js
 * ---------------------------------------------------------------------------
 * Bir haritanin DIS karo setlerinin (.tsj) tanimlarini diskten okur.
 * TiledMap (shared) dosya okumaz; tanimlari disaridan alir. Anahtar, haritada
 * yazildigi haliyle `source`'dur ("../tilesets/crocus_terrain.tsj").
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';

export function readTilesetDefs(mapJson, mapAbsPath) {
  const defs = {};
  for (const t of mapJson.tilesets || []) {
    if (!t.source || defs[t.source]) continue;
    const abs = path.resolve(path.dirname(mapAbsPath), t.source);
    if (!fs.existsSync(abs)) {
      throw new Error(`Karo seti bulunamadi: ${abs}\n  (harita: ${mapAbsPath})`);
    }
    defs[t.source] = JSON.parse(fs.readFileSync(abs, 'utf8'));
  }
  return defs;
}
