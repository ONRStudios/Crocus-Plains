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
 * Renkler: zemin/dekor tile'i, uzerine spawn noktalari (agac koyu yesil,
 * cevher turuncu, ot mor, mob kirmizi, NPC mavi, istasyon beyaz).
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
import { TILE_NAMES } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || path.join(ROOT, 'onizleme');
fs.mkdirSync(OUT, { recursive: true });
const C = {
  grass:[104,158,74], grass_v2:[96,150,68], grass_v3:[112,166,80],
  grass_flower_w:[120,170,90], grass_flower_p:[124,164,96],
  dark_grass:[62,96,54], dark_grass_v2:[54,86,48],
  dirt:[132,104,70], dirt_v2:[124,96,64], mud:[90,74,54], gravel:[128,124,116],
  path:[168,142,100], path_v2:[160,136,96], cobble:[110,106,100],
  sand:[214,196,140], sand_v2:[206,188,132],
  water:[74,132,180], water_deep:[40,86,140],
  stone_floor:[146,142,136], wood_floor:[150,112,70],
  wall_stone:[96,92,88], wall_stone_top:[112,108,104], wall_wood:[118,88,56],
  snow:[228,234,240], ice:[190,214,230], cliff_face:[70,64,58], cliff_top:[92,86,78],
  farm_dry:[140,110,74], farm_wet:[110,84,56], bridge_wood:[156,118,74],
  roof_red:[168,72,60], roof_red_edge:[148,60,50], flowers_dense:[130,172,96],
  fence_h:[120,92,60], fence_v:[120,92,60],
};
const SPAWN_C = {
  tree_:[24,60,28], ore_:[240,180,60], herb_patch:[220,120,220],
  bush_:[180,60,80], plant_:[200,220,120], mob_:[255,40,40],
  npc_:[80,200,255], station_:[255,255,255],
};

const SAHNELER = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8')).scenes;

for (const { id } of SAHNELER) {
  const m = JSON.parse(fs.readFileSync(`${ROOT}/assets/maps/${id}.tmj`, 'utf8'));
  const W = m.width, H = m.height, S = 3;                 // tile basina 3 px
  const cv = new Canvas(W * S, H * S);
  const g = m.layers.find(l => l.name === 'ground').data;
  const d = m.layers.find(l => l.name === 'decor').data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dg = d[y*W+x], gg = g[y*W+x];
    const name = TILE_NAMES[(dg ? dg : gg) - 1] || 'grass';
    cv.rect(x*S, y*S, S, S, C[name] || [255,0,255]);
  }
  const sp = m.layers.find(l => l.name === 'spawns');
  for (const o of sp.objects) {
    const kind = (o.properties||[]).find(p=>p.name==='kind')?.value || '';
    const col = Object.entries(SPAWN_C).find(([k]) => kind.startsWith(k))?.[1];
    if (!col) continue;
    cv.rect(Math.floor(o.x/16)*S, Math.floor(o.y/16)*S, S, S, col);
  }
  // Gecitleri parlak sari kutu ile isaretle
  for (const o of m.layers.find(l=>l.name==='zones').objects) {
    const p = Object.fromEntries((o.properties||[]).map(q=>[q.name,q.value]));
    if (p.kind !== 'portal' && p.kind !== 'door') continue;
    const x0 = Math.floor(o.x/16)*S, y0 = Math.floor(o.y/16)*S;
    const w = Math.max(S*2, Math.floor((o.width||16)/16)*S), h = Math.max(S*2, Math.floor((o.height||16)/16)*S);
    cv.outline(x0-1, y0-1, w+2, h+2, p.to ? [255,240,0] : [255,0,255]);
  }
  fs.writeFileSync(`${OUT}/${id}.png`, cv.toPNG());
  console.log(`  ${id.padEnd(14)} ${W}x${H} tile -> ${OUT}/${id}.png`);
}
