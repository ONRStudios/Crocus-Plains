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
import { TILE_NAMES, tileIsFace } from '/shared/tiles.js';
import { loadImage, surfaceSplit, Data } from '../assets.js';
import { SURFACE, hasFacePixels } from '/shared/surface.js';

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
  const map = new TiledMap(json, mapUrl, { tileShadows: Data.tileShadows });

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
    /* YUZEY MASKESI (BLOK W3): crocus_terrain.yuzey.png varsa tile'lar
     * piksel piksel sinif katmanlarina bolunur; needsFace tile'in bir yuz
     * (TOP olmayan opak) pikseli var mi der. Yoksa shared/tiles.js
     * tileIsFace isim listesi (W2) calisir. */
    let surface = null;
    try {
      const mask = await loadImage(imageUrl.replace(/\.png$/, '.yuzey.png'));
      if (mask.width === image.width && mask.height === image.height) {
        const s = surfaceSplit(image, mask);
        const needsFace = new Uint8Array(def.tilecount || 0);
        const margin = def.margin || 0, spacing = def.spacing || 0;
        for (let i = 0; i < needsFace.length; i++) {
          const x0 = margin + (i % def.columns) * (def.tilewidth + spacing);
          const y0 = margin + Math.floor(i / def.columns) * (def.tileheight + spacing);
          needsFace[i] = hasFacePixels(s.rgba, s.classes, s.w, x0, y0, def.tilewidth, def.tileheight) ? 1 : 0;
        }
        surface = { layers: s.layers, needsFace };
      } else console.warn(`Tileset maskesi olcusu uymuyor, yok sayildi: ${imageUrl}`);
    } catch { /* maske yok: isim listesi */ }
    tilesets.push({
      firstgid: ts.firstgid,
      image,
      surface,
      columns: def.columns,
      tileWidth: def.tilewidth,
      tileHeight: def.tileheight,
      margin: def.margin || 0,
      spacing: def.spacing || 0,
      tileCount: def.tilecount,
      /* AKAN SU: Tiled'in kendi animasyon tanimi. localId -> kareler.
       * Harita dosyasinda hep duz 'water' durur; hangi karelerle
       * canlanacagini tileset soyler, o yuzden su akmaya baslarken tek
       * bir harita dosyasi degismedi. */
      animations: Object.fromEntries(
        (def.tiles || [])
          .filter((t) => Array.isArray(t.animation) && t.animation.length)
          .map((t) => [t.id, {
            frames: t.animation.map((f) => f.tileid),
            toplamMs: t.animation.reduce((a, f) => a + (f.duration || 100), 0),
            sureler: t.animation.map((f) => f.duration || 100),
          }]),
      ),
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

  /** Bir karedeki tile'in ADI (shared/tiles.js sirasi) - hicbir katmanda yoksa ''. */
  _tileNameAt(tx, ty) {
    if (!this.map.inBounds(tx, ty)) return '';
    const i = ty * this.map.width + tx;
    // Ustteki katman kazanir: dekor zemini orter
    for (let l = this.below.length - 1; l >= 0; l--) {
      const gid = this.below[l].data[i];
      if (!gid) continue;
      const ts = this._tilesetFor(gid);
      return ts ? (TILE_NAMES[gid - ts.firstgid] || '') : '';
    }
    return '';
  }

  /**
   * Bu karede YUZ var mi (dizi tabani / dizi uyesi olur mu)?
   * Maske varsa (BLOK W3) tile'in piksellerinden, yoksa isimden
   * (shared/tiles.js tileIsFace). Ustteki katman kazanir.
   */
  _tileNeedsFace(tx, ty) {
    if (!this.map.inBounds(tx, ty)) return false;
    const i = ty * this.map.width + tx;
    for (let l = this.below.length - 1; l >= 0; l--) {
      const gid = this.below[l].data[i];
      if (!gid) continue;
      const ts = this._tilesetFor(gid);
      if (!ts) return false;
      const local = gid - ts.firstgid;
      return ts.surface ? ts.surface.needsFace[local] === 1 : tileIsFace(TILE_NAMES[local] || '');
    }
    return false;
  }

  /**
   * ON YUZ DIZILERI (BLOK W2): ekrandaki dikey duvar yuzleri.
   *
   * Bir yuz dizisi = ayni sutunda alt alta duran yuz tile'lari
   * (_tileNeedsFace: maske ya da tileIsFace). Dizinin TABANI en alttaki yuz tile'inin
   * alt kenaridir; yuz, tabaninin hemen onundeki zeminin isigini alir.
   * Yan yana ayni tabana ve yukseklige sahip diziler tek dikdortgende
   * birlestirilir - uzun bir duvar tek cizim olsun.
   *
   * @returns Array<{ tx, ty, w, n }>  tx..tx+w-1 sutunlari, ty en alt yuz
   *          satiri, n yukseklik (tile)
   */
  faceRuns(cam) {
    const T = this.map.tileWidth;
    const tx0 = Math.max(0, Math.floor(cam.x / T) - 1);
    const tx1 = Math.min(this.map.width - 1, Math.floor((cam.x + cam.w) / T) + 1);
    const ty0 = Math.max(0, Math.floor(cam.y / T) - 1);
    const ty1 = Math.min(this.map.height - 1, Math.floor((cam.y + cam.h) / T) + 4);

    const yuz = (tx, ty) => this._tileNeedsFace(tx, ty);
    const out = [];
    for (let ty = ty0; ty <= ty1; ty++) {
      let acik = null;
      for (let tx = tx0; tx <= tx1 + 1; tx++) {
        let n = 0;
        // Dizi tabani: yuz olan ve altinda yuz OLMAYAN kare
        if (tx <= tx1 && yuz(tx, ty) && !yuz(tx, ty + 1)) {
          n = 1;
          while (yuz(tx, ty - n)) n++;
        }
        if (acik && n === acik.n) { acik.w++; continue; }
        if (acik) { out.push(acik); acik = null; }
        if (n) acik = { tx, ty, w: 1, n };
      }
      if (acik) out.push(acik);
    }
    return out;
  }

  /**
   * Tek bir kareyi (butun alt katmanlariyla) verilen ctx'e cizer.
   * cls verilirse (BLOK W3) sadece o yuzey sinifinin pikselleri: maske varsa
   * sinif katmanindan; yoksa cls===FRONT ve tileIsFace ise tile'in kendisi.
   * Yuz istemeyen tile (zemin) hic cizilmez - cit araligindan gorunen cimen
   * zeminin isigini korur.
   * @returns {boolean} bir sey cizildi mi
   */
  drawTileTo(ctx, tx, ty, dx, dy, cls = null) {
    if (!this.map.inBounds(tx, ty)) return false;
    const i = ty * this.map.width + tx;
    let cizildi = false;
    for (const layer of this.below) {
      const gid = layer.data[i];
      if (!gid) continue;
      const ts = this._tilesetFor(gid);
      if (!ts) continue;
      const local = gid - ts.firstgid;
      let image = ts.image;
      if (cls !== null) {
        if (ts.surface) {
          if (!ts.surface.needsFace[local]) continue;
          image = ts.surface.layers[cls];
          if (!image) continue;
        } else if (cls !== SURFACE.FRONT || !tileIsFace(TILE_NAMES[local] || '')) continue;
      }
      const sx = ts.margin + (local % ts.columns) * (ts.tileWidth + ts.spacing);
      const sy = ts.margin + Math.floor(local / ts.columns) * (ts.tileHeight + ts.spacing);
      ctx.drawImage(image, sx, sy, ts.tileWidth, ts.tileHeight, dx, dy, ts.tileWidth, ts.tileHeight);
      cizildi = true;
    }
    return cizildi;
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
    /* Animasyonlu tile'lar chunk'a PISIRILIR (ilk kare) ama yerleri de
     * not edilir: her karede sadece bu birkac tile yeniden cizilir.
     * Butun chunk'i her karede yeniden cizmek 32x32 tile demekti. */
    const canli = [];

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
          if (ts.animations?.[local]) canli.push({ tx, ty, ts, local, opacity: layer.opacity ?? 1 });
        }
      }
      g.globalAlpha = 1;
    }
    return drew ? { canvas: cv, canli } : null;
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
        const parca = c[group];
        if (!parca) continue;
        ctx.drawImage(parca.canvas, Math.round(cx * size - cam.x), Math.round(cy * size - cam.y));
      }
    }
  }

  /**
   * AKAN SU - animasyonlu tile'lari o anki kareyle yeniden cizer.
   *
   * Ayri bir gecis olmasinin sebebi chunk onbellegi: chunk'lar bir kere
   * cizilip saklaniyor, yoksa her karede 32x32 tile cizmek gerekirdi.
   * Burada sadece animasyonlu OLAN tile'lar (bir sahnede birkac yuz su
   * tile'i) yeniden cizilir, o da sadece ekranda gorunenler.
   *
   * draw(...'below') HEMEN ARDINDAN cagrilmali: su zeminin bir parcasi,
   * entity'lerin altinda kalmali.
   */
  drawAnimated(ctx, cam, group, timeMs) {
    const size = this.chunkPx;
    const cx0 = Math.floor(cam.x / size), cx1 = Math.floor((cam.x + cam.w) / size);
    const cy0 = Math.floor(cam.y / size), cy1 = Math.floor((cam.y + cam.h) / size);

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const parca = this._chunk(cx, cy)[group];
        if (!parca?.canli?.length) continue;

        for (const a of parca.canli) {
          const anim = a.ts.animations[a.local];
          const kare = anim.frames[this._kareIndex(anim, timeMs)];
          if (kare === a.local) continue;                  // ilk kare zaten pisirilmis
          const sx = a.ts.margin + (kare % a.ts.columns) * (a.ts.tileWidth + a.ts.spacing);
          const sy = a.ts.margin + Math.floor(kare / a.ts.columns) * (a.ts.tileHeight + a.ts.spacing);
          if (a.opacity !== 1) ctx.globalAlpha = a.opacity;
          ctx.drawImage(
            a.ts.image, sx, sy, a.ts.tileWidth, a.ts.tileHeight,
            Math.round(a.tx * this.map.tileWidth - cam.x), Math.round(a.ty * this.map.tileHeight - cam.y),
            a.ts.tileWidth, a.ts.tileHeight,
          );
          if (a.opacity !== 1) ctx.globalAlpha = 1;
        }
      }
    }
  }

  /** Zamana gore hangi kare? Kareler farkli surelerde olabilir. */
  _kareIndex(anim, timeMs) {
    let t = timeMs % anim.toplamMs;
    for (let i = 0; i < anim.sureler.length; i++) {
      t -= anim.sureler[i];
      if (t < 0) return i;
    }
    return 0;
  }

  /** Harita degistiyse (canli yeniden yukleme) onbellegi bosalt. */
  invalidate() { this.cache.clear(); }
}
