/**
 * tools/map-preview.js
 * ---------------------------------------------------------------------------
 * HARITA ONIZLEMESI - tile basina 1 piksel (3x buyutulmus).
 *
 * NEDEN ISE YARIYOR:
 *   Bir harita uretip Tiled ile acmadan once neyin yanlis oldugunu gosterir.
 *   Biyomlari ilk urettigimde zemin tuz-biber gurultusuydu ve Karanlik Orman
 *   gecilmez bir agac duvariydi - ikisi de bu onizlemede ANINDA gorundu.
 *
 * Renkler: zemin/dekor tile'i, 'nesneler' katmanindaki kati nesnelerin taban
 * kareleri (bina, cit, agac govdesi) koyu kahve, uzerine spawn noktalari (agac
 * koyu yesil, cevher turuncu, ot mor, mob kirmizi, NPC mavi, istasyon beyaz).
 * Spawn karo-nesnesiyse (resimli, yeni Meadowbrook) turu karodan, yeri ayaktan.
 * Gecitler sari cerceve; hedefi olmayan "olu" gecit mor cerceve.
 *
 *   npm run map:preview                 -> onizleme/ klasorune
 *   node tools/map-preview.js <klasor>  -> baska yere
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Canvas } from './png.js';
import { tileColor, NESNE_TABAN_RENGI } from '../shared/tiles.js';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { spawnAyak } from '../server/game/spawns.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || path.join(ROOT, 'onizleme');
fs.mkdirSync(OUT, { recursive: true });
/* Renk tablosu ARTIK shared/tiles.js icinde: oyun icindeki bolge haritasi
 * (M tusu) da ayni tabloyu okuyor. Ikisi ayrisirsa onizlemede dogru gorunup
 * oyunda yanlis gorunen bir harita olurdu. */
const SPAWN_C = {
  tree_:[24,60,28], ore_:[240,180,60], herb_patch:[220,120,220],
  bush_:[180,60,80], plant_:[200,220,120], mob_:[255,40,40],
  npc_:[80,200,255], station_:[255,255,255],
};

const SAHNELER = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8')).scenes;

for (const { id } of SAHNELER) {
  const mapPath = `${ROOT}/assets/maps/${id}.tmj`;
  const m = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
  const tm = new TiledMap(m, `assets/maps/${id}.tmj`, { tilesetDefs: readTilesetDefs(m, mapPath) });
  // Oyuncunun altindaki katmanlar, ustten alta: ilk dolu karo kazanir
  const katlar = tm.tileLayers.filter((l) => !l.aboveEntities && l.visible).reverse();
  const W = m.width, H = m.height, S = 3;                 // tile basina 3 px
  const cv = new Canvas(W * S, H * S);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let gid = 0;
    for (const k of katlar) { if (k.data[y*W+x]) { gid = k.data[y*W+x]; break; } }
    const name = tm.tileName(gid) || 'grass';
    cv.rect(x*S, y*S, S, S, tileColor(name));
  }
  // Kati nesnelerin tabani (yurunur kopru haric)
  for (const n of nesneleriCoz(tm)) {
    if (!n.tabanPx || n.props.yurunur) continue;
    for (const [x, y] of tabanHucreleri(n)) if (tm.inBounds(x, y)) cv.rect(x*S, y*S, S, S, NESNE_TABAN_RENGI);
  }
  for (const o of tm.spawns) {
    const col = Object.entries(SPAWN_C).find(([k]) => o.kind.startsWith(k))?.[1];
    if (!col) continue;
    const a = spawnAyak(o);
    cv.rect(Math.floor(a.x/16)*S, Math.floor((a.y-1)/16)*S, S, S, col);
  }
  // Gecitleri parlak sari kutu ile isaretle
  for (const o of m.layers.find(l=>l.name==='zones')?.objects || []) {
    const p = Object.fromEntries((o.properties||[]).map(q=>[q.name,q.value]));
    if (p.kind !== 'portal' && p.kind !== 'door') continue;
    const x0 = Math.floor(o.x/16)*S, y0 = Math.floor(o.y/16)*S;
    const w = Math.max(S*2, Math.floor((o.width||16)/16)*S), h = Math.max(S*2, Math.floor((o.height||16)/16)*S);
    cv.outline(x0-1, y0-1, w+2, h+2, p.to ? [255,240,0] : [255,0,255]);
  }
  fs.writeFileSync(`${OUT}/${id}.png`, cv.toPNG());
  console.log(`  ${id.padEnd(14)} ${W}x${H} tile -> ${OUT}/${id}.png`);
}
