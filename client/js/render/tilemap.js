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
import { TiledMap, resolveRel } from '/shared/tiledMap.js';
import { CHUNK_TILES } from '/shared/constants.js';
import { tileIsFace } from '/shared/tiles.js';
import { loadImage, loadImages, loadSurfaceMasks, surfaceSplit, Data } from '../assets.js';
import { canliHucre, hucreYigini } from '/shared/karoAnim.js';
import { SURFACE, hasFacePixels } from '/shared/surface.js';

const MAX_CACHED_CHUNKS = 96;

/**
 * Bir karonun hedefi, Tiled gibi: karo kendi hucresine ALT kenardan hizalanir,
 * hucreden uzunsa fazlasi YUKARI tasar. (tx0, ty0) cizim alaninin sol-ust hucresi.
 * 16x16 karoda dy = (ty - ty0) * mapTileH, yani eskisiyle ayni.
 */
export function karoHedefi(tsW, tsH, mapTileW, mapTileH, tx, ty, tx0, ty0) {
  return { dx: (tx - tx0) * mapTileW, dy: (ty - ty0 + 1) * mapTileH - tsH, w: tsW, h: tsH };
}

/** Chunk'in altinda taranacak ek satir: en uzun karonun hucreden tasan kismi (koleksiyon sayilmaz). */
export function tasmaSatiri(tilesets, mapTileH) {
  let en = 0;
  for (const ts of tilesets) {
    if (ts.koleksiyon) continue;
    en = Math.max(en, Math.ceil(ts.tileHeight / mapTileH) - 1);
  }
  return en;
}

/**
 * Hucre basina "her karede canli cizilir mi" (1/0), butun harita icin bir kez.
 * - Animasyonlu karosu olan hucre canli (karoAnim canliHucre).
 * - Uzun karosu olan hucre, tasma satirlarindan (ty-1 .. ty-n) biri canliysa canli:
 *   canli hucre her karede butun yiginiyle (opak cim once) yeniden cizilir ve
 *   oraya pisirilmis tasmayi siler (ucurum yuzunde 16x16 centik). Canli olan uzun
 *   karoyu drawAnimated yukaridan asagi, yani o hucreden SONRA cizer; tasma ustte kalir.
 * - Zincir: tasmasi boyle canli olmus bir hucreye dusen uzun karo da canli
 *   (satirlar yukaridan asagi islenir). Indeks genel: chunk sinirinda da calisir.
 */
export function canliHarita(layers, W, H, mapTileH, tilesetFor) {
  const out = new Uint8Array(W * H);
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx;
      if (canliHucre(layers, i, tilesetFor)) { out[i] = 1; continue; }
      let n = 0;
      for (const layer of layers) {
        const gid = layer.data[i];
        if (!gid) continue;
        const ts = tilesetFor(gid);
        if (ts && !ts.koleksiyon) n = Math.max(n, Math.ceil(ts.tileHeight / mapTileH) - 1);
      }
      for (let k = 1; k <= n && ty - k >= 0; k++) if (out[i - k * W]) { out[i] = 1; break; }
    }
  }
  return out;
}

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} yüklenemedi (${res.status})`);
  return res.json();
}

/**
 * Haritayi + tileset gorsellerini yukler.
 * @returns { map: TiledMap, tilesets: [...] }
 */
export async function loadTiledMap(mapUrl) {
  const json = await getJson(mapUrl);
  /* Once butun dis setlerin tanimi (karo adlari bunlardan gelir), sonra harita. */
  const tilesetDefs = {};
  for (const t of json.tilesets || []) {
    if (t.source && !tilesetDefs[t.source]) tilesetDefs[t.source] = await getJson(resolveRel(mapUrl, t.source));
  }
  const map = new TiledMap(json, mapUrl, { tileShadows: Data.tileShadows, tilesetDefs });

  const tilesets = [];
  for (const ts of map.tilesets) {
    const def = ts.def;
    const baseUrl = ts.source ? resolveRel(mapUrl, ts.source) : mapUrl;
    /* RESIM KOLEKSIYONU (meadow_nesne): tek bir sayfa resmi yok, her karonun
     * kendi PNG'si var. Sprite'lar nesne cizimi icin onbellege alinir
     * (URL = tsj'ye gore cozulmus tile.image = PATHS.sprite(...)); yuzey
     * maskesi isaretli (yuzey: true) olanlar icin maske de yuklenir.
     * `onizleme` isaretli karo (meadow_spawn'daki insanlar) yalniz Tiled icindir:
     * oyunda insan giysi katmanlariyla cizilir, resmi indirilmez. */
    if (!def.image) {
      const resimler = [], maskeli = [];
      for (const t of def.tiles || []) {
        const isaretli = (ad) => (t.properties || []).some((p) => p.name === ad && p.value === true);
        if (!t.image || isaretli('onizleme')) continue;
        const u = resolveRel(baseUrl, t.image);
        resimler.push(u);
        if (isaretli('yuzey')) maskeli.push(u);
      }
      await loadImages(resimler);
      await loadSurfaceMasks(maskeli);
      tilesets.push({ firstgid: ts.firstgid, koleksiyon: true });
      continue;
    }
    const imageUrl = resolveRel(baseUrl, def.image);
    const image = await loadImage(imageUrl);
    /* YUZEY MASKESI (BLOK W3): crocus_terrain.yuzey.png varsa tile'lar
     * piksel piksel siniflanir; needsFace tile'in bir yuz
     * (TOP olmayan opak) pikseli var mi der. Yoksa shared/tiles.js
     * tileIsFace isim listesi (W2) calisir. */
    let surface = null;
    /* Tileset duzeyinde bool 'yuzey' ozelligi: false ise maske YOKTUR, 404
     * yoklamasi yapma. Ozellik yoksa (eski setler) eskisi gibi yokla. */
    const yuzeyVar = (def.properties || []).find((p) => p.name === 'yuzey')?.value !== false;
    if (yuzeyVar) try {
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
        surface = { isik: s.isik, needsFace };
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
    this.tasma = tasmaSatiri(tilesets, map.tileHeight);   // uzun karolar icin chunk altindaki ek satir
    this._canliOnbellek = new Map();  // katman takimi -> canliHarita (ilk pisirmede)
    this.susler = null;               // haritanin cizime hazir nesne listeleri (renderer.setTilemap doldurur)
    this.isiklar = null;              // haritanin duran isiklari (renderer._mapLights doldurur)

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
      return this.map.tileName(gid);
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
      if (!ts || ts.koleksiyon) return false;
      const local = gid - ts.firstgid;
      return ts.surface ? ts.surface.needsFace[local] === 1 : tileIsFace(this.map.tileName(gid));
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
   * Tek bir karenin YUZ isteyen karolarini (duvar, ucurum, cit) verilen ctx'e
   * cizer: maske varsa needsFace, yoksa tileIsFace. Yuz istemeyen tile (zemin)
   * cizilmez - cit araligindan gorunen cimen zeminin isigini korur.
   * cls === SURFACE.EMIT ise yalniz kendi isigi olan pikseller (maskede varsa).
   */
  drawTileTo(ctx, tx, ty, dx, dy, cls = null) {
    if (!this.map.inBounds(tx, ty)) return;
    const i = ty * this.map.width + tx;
    for (const layer of this.below) {
      const gid = layer.data[i];
      if (!gid) continue;
      const ts = this._tilesetFor(gid);
      if (!ts) continue;
      if (ts.koleksiyon) { this._koleksiyonUyar(); continue; }
      const local = gid - ts.firstgid;
      if (!(ts.surface ? ts.surface.needsFace[local] : tileIsFace(this.map.tileName(gid)))) continue;
      const image = cls === SURFACE.EMIT ? ts.surface?.isik : ts.image;
      if (!image) continue;
      const sx = ts.margin + (local % ts.columns) * (ts.tileWidth + ts.spacing);
      const sy = ts.margin + Math.floor(local / ts.columns) * (ts.tileHeight + ts.spacing);
      const h = karoHedefi(ts.tileWidth, ts.tileHeight, this.map.tileWidth, this.map.tileHeight, 0, 0, 0, 0);
      ctx.drawImage(image, sx, sy, ts.tileWidth, ts.tileHeight, dx + h.dx, dy + h.dy, h.w, h.h);
    }
  }

  /** Katman takiminin canli hucre haritasi (canliHarita); ilk chunk pisirilirken bir kez. */
  _canli(layers) {
    let h = this._canliOnbellek.get(layers);
    if (!h) {
      h = canliHarita(layers, this.map.width, this.map.height, this.map.tileHeight, (gid) => this._tilesetFor(gid));
      this._canliOnbellek.set(layers, h);
    }
    return h;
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
    /* Animasyonlu tile iceren bir karenin HICBIR katmani chunk'a pisirilmez:
     * yeri not edilir ve drawAnimated karenin butun katmanlarini her karede
     * alttan uste cizer (saydam kare alttaki pisirilmis kareyi gostermez,
     * alttaki animasyon ust katmani ortmez). Butun chunk'i her karede
     * yeniden cizmek 32x32 tile demekti; burada sadece birkac kare var.
     * Tasmasi canli bir hucreye dusen uzun karo da canli (canliHarita). */
    const canli = [];
    const canliMi = this._canli(layers);
    for (let ty = ty0; ty < ty0 + CHUNK_TILES; ty++) {
      if (ty < 0 || ty >= map.height) continue;
      for (let tx = tx0; tx < tx0 + CHUNK_TILES; tx++) {
        if (tx < 0 || tx >= map.width) continue;
        const i = ty * map.width + tx;
        if (canliMi[i]) { canli.push({ tx, ty, i }); drew = true; }
      }
    }

    for (const layer of layers) {
      if (layer.opacity !== 1) g.globalAlpha = layer.opacity;
      /* Chunk satirlari + altindaki tasma satirlari: alttaki chunk'in uzun karosunun
       * ust kismi bu chunk'a tasar. Ek satirlarda yalniz hucreden uzun karo cizilir
       * (16x16 olanlar alttaki chunk'in). Ust satir once, alt satir uste boyanir.
       * Canli hucre (ek satirda da) pisirilmez: drawAnimated cizer. */
      for (let ty = ty0; ty < ty0 + CHUNK_TILES + this.tasma; ty++) {
        if (ty < 0 || ty >= map.height) continue;
        const ek = ty >= ty0 + CHUNK_TILES;
        for (let tx = tx0; tx < tx0 + CHUNK_TILES; tx++) {
          if (tx < 0 || tx >= map.width) continue;
          const i = ty * map.width + tx;
          if (canliMi[i]) continue;
          const gid = layer.data[i];
          if (!gid) continue;
          const ts = this._tilesetFor(gid);
          if (!ts) continue;
          if (ts.koleksiyon) { this._koleksiyonUyar(); continue; }
          if (ek && ts.tileHeight <= map.tileHeight) continue;
          const local = gid - ts.firstgid;
          const sx = ts.margin + (local % ts.columns) * (ts.tileWidth + ts.spacing);
          const sy = ts.margin + Math.floor(local / ts.columns) * (ts.tileHeight + ts.spacing);
          const h = karoHedefi(ts.tileWidth, ts.tileHeight, map.tileWidth, map.tileHeight, tx, ty, tx0, ty0);
          g.drawImage(ts.image, sx, sy, ts.tileWidth, ts.tileHeight, h.dx, h.dy, h.w, h.h);
          drew = true;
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
    const cy0 = Math.floor(cam.y / size);
    /* Alttaki chunk'in uzun animasyonlu karosu bu ekrana tasabilir: bir chunk satiri fazla */
    const cy1 = Math.floor((cam.y + cam.h) / size) + (this.tasma ? 1 : 0);
    const layers = group === 'above' ? this.above : this.below;
    const tf = (gid) => this._tilesetFor(gid);

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const parca = this._chunk(cx, cy)[group];
        if (!parca?.canli?.length) continue;

        for (const a of parca.canli) {
          // Gorunen parcanin icinde bile kamera disindaki hucreyi atla (uzun karo yukari tasar: alt kenardan tasma kadar pay)
          const ax = a.tx * this.map.tileWidth, ay = a.ty * this.map.tileHeight;
          if (ax + this.map.tileWidth <= cam.x || ax >= cam.x + cam.w
            || ay + this.map.tileHeight <= cam.y || ay >= cam.y + cam.h + this.tasma * this.map.tileHeight) continue;
          for (const d of hucreYigini(layers, a.i, tf, timeMs)) {
            const t = d.ts;
            if (t.koleksiyon) { this._koleksiyonUyar(); continue; }
            const sx = t.margin + (d.local % t.columns) * (t.tileWidth + t.spacing);
            const sy = t.margin + Math.floor(d.local / t.columns) * (t.tileHeight + t.spacing);
            if (d.opacity !== 1) ctx.globalAlpha = d.opacity;
            const h = karoHedefi(t.tileWidth, t.tileHeight, this.map.tileWidth, this.map.tileHeight, a.tx, a.ty, 0, 0);
            ctx.drawImage(
              t.image, sx, sy, t.tileWidth, t.tileHeight,
              Math.round(h.dx - cam.x), Math.round(h.dy - cam.y), h.w, h.h,
            );
            if (d.opacity !== 1) ctx.globalAlpha = 1;
          }
        }
      }
    }
  }

  /** Karo katmaninda resim koleksiyonu karosu cizilemez (nesne katmani icindir); bir kere uyar. */
  _koleksiyonUyar() {
    if (this._koleksiyonUyardi) return;
    this._koleksiyonUyardi = true;
    console.warn('Karo katmaninda resim koleksiyonu karosu var; atlandi (nesne katmanina konmali).');
  }

  /**
   * Pisirilmis chunk resimlerini birakir (haritaOnbellek.js: oyuncu ice girdi). Canli hucre
   * tablosu kalir: harita ayni, tablo 1 MB, yeniden hesaplanmasi donuste bir takilmadir.
   */
  invalidate() { this.cache.clear(); }
}
