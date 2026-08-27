/**
 * client/js/render/tilemap.js
 * ---------------------------------------------------------------------------
 * TILED HARITA CIZIMI.
 *
 * - Harita KOD ILE URETILMEZ: /assets/maps/*.tmj dosyasindan okunur.
 * - Tileset PNG'si Tiled'in .tsj dosyasindan cozulur.
 * - PERFORMANS: her chunk (32x32 tile = 512x512 px) bir kez offscreen canvas'a
 *   cizilir ve onbellege alinir. Kamera hareket ettikce sadece hazir chunk
 *   goruntuleri blit edilir - tile basina drawImage yok.
 * - "collision" katmani cizilmez (o katman sadece carpisma icindir).
 * - "overlay" katmani oyuncunun USTUNE cizilir (cati arkasindan gecebilmek icin).
 * ---------------------------------------------------------------------------
 */
import { TiledMap } from '/shared/tiledMap.js';
import { CHUNK_TILES } from '/shared/constants.js';
import { loadImage } from '../assets.js';

const MAX_CACHED_CHUNKS = 96;

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} yuklenemedi (${res.status})`);
  return res.json();
}

/** ".tmj" yolunu ve icindeki goreli tileset yolunu cozer. */
function resolveRelative(baseUrl, rel) {
  return new URL(rel, new URL(baseUrl, location.origin)).pathname;
}

/**
 * Haritayi + tileset gorsellerini yukler.
 * @returns { map: TiledMap, tilesets: [...] }
 */
export async function loadTiledMap(mapUrl) {
  const json = await getJson(mapUrl);
  const map = new TiledMap(json, mapUrl);

  const tilesets = [];
  for (const ts of map.tilesets) {
    let def, baseUrl;
    if (ts.source) {
      const tsUrl = resolveRelative(mapUrl, ts.source);
      def = await getJson(tsUrl);
      baseUrl = tsUrl;
    } else {
      def = ts.embedded;
      baseUrl = mapUrl;
    }
    const imageUrl = resolveRelative(baseUrl, def.image);
    const image = await loadImage(imageUrl);
    tilesets.push({
      firstgid: ts.firstgid,
      image,
      columns: def.columns,
      tileWidth: def.tilewidth,
      tileHeight: def.tileheight,
      margin: def.margin || 0,
      spacing: def.spacing || 0,
      tileCount: def.tilecount,
    });
  }
  tilesets.sort((a, b) => a.firstgid - b.firstgid);
  return { map, tilesets };
}

export class TilemapRenderer {
  constructor(map, tilesets) {
    this.map = map;
    this.tilesets = tilesets;
    this.chunkPx = CHUNK_TILES * map.tileWidth;
    this.cache = new Map();          // "cx,cy" -> { below, above, usedAt }

    // Katmanlari "oyuncunun altinda" / "ustunde" diye ayir
    this.below = map.tileLayers.filter((l) => l.visible && !l.aboveEntities);
    this.above = map.tileLayers.filter((l) => l.visible && l.aboveEntities);
  }

  _tilesetFor(gid) {
    for (let i = this.tilesets.length - 1; i >= 0; i--) {
      if (gid >= this.tilesets[i].firstgid) return this.tilesets[i];
    }
    return null;
  }

  _renderLayerSet(layers, cx, cy) {
    const { map } = this;
    const size = this.chunkPx;
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;

    const tx0 = cx * CHUNK_TILES, ty0 = cy * CHUNK_TILES;
    let drew = false;

    for (const layer of layers) {
      if (layer.opacity !== 1) g.globalAlpha = layer.opacity;
      for (let ty = ty0; ty < ty0 + CHUNK_TILES; ty++) {
        if (ty < 0 || ty >= map.height) continue;
        for (let tx = tx0; tx < tx0 + CHUNK_TILES; tx++) {
          if (tx < 0 || tx >= map.width) continue;
          const gid = layer.data[ty * map.width + tx];
          if (!gid) continue;
          const ts = this._tilesetFor(gid);
          if (!ts) continue;
          const local = gid - ts.firstgid;
          const sx = ts.margin + (local % ts.columns) * (ts.tileWidth + ts.spacing);
          const sy = ts.margin + Math.floor(local / ts.columns) * (ts.tileHeight + ts.spacing);
          g.drawImage(
            ts.image, sx, sy, ts.tileWidth, ts.tileHeight,
            (tx - tx0) * map.tileWidth, (ty - ty0) * map.tileHeight,
            ts.tileWidth, ts.tileHeight,
          );
          drew = true;
        }
      }
      g.globalAlpha = 1;
    }
    return drew ? cv : null;
  }

  _chunk(cx, cy) {
    const key = `${cx},${cy}`;
    let c = this.cache.get(key);
    if (!c) {
      c = {
        below: this._renderLayerSet(this.below, cx, cy),
        above: this._renderLayerSet(this.above, cx, cy),
      };
      this.cache.set(key, c);
      if (this.cache.size > MAX_CACHED_CHUNKS) {
        // En eski kullanilani at (basit LRU)
        let oldestKey = null, oldest = Infinity;
        for (const [k, v] of this.cache) if ((v.usedAt || 0) < oldest) { oldest = v.usedAt || 0; oldestKey = k; }
        if (oldestKey && oldestKey !== key) this.cache.delete(oldestKey);
      }
    }
    c.usedAt = performance.now();
    return c;
  }

  /**
   * @param group 'below' | 'above'
   * @param cam   { x, y, w, h }  gorunur dunya dikdortgeni (px)
   */
  draw(ctx, cam, group) {
    const size = this.chunkPx;
    const cx0 = Math.floor(cam.x / size), cx1 = Math.floor((cam.x + cam.w) / size);
    const cy0 = Math.floor(cam.y / size), cy1 = Math.floor((cam.y + cam.h) / size);

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = this._chunk(cx, cy);
        const canvas = c[group];
        if (!canvas) continue;
        ctx.drawImage(canvas, Math.round(cx * size - cam.x), Math.round(cy * size - cam.y));
      }
    }
  }

  /** Harita degistiyse (canli yeniden yukleme) onbellegi bosalt. */
  invalidate() { this.cache.clear(); }
}
