/**
 * shared/tiledMap.js
 * ---------------------------------------------------------------------------
 * TILED (.tmj) HARITA OKUYUCU - hem sunucu hem istemci ayni kodu kullanir.
 *
 * KRITIK KURAL: Oyun harita URETMEZ. Harita diskteki Tiled dosyasidir.
 * Carpisma da kodda degil, haritadaki AYRI "collision" KATMANINDADIR;
 * boylece cizim ve engeller Tiled'dan guncellenebilir, kod degismez.
 * ---------------------------------------------------------------------------
 */

/** Tiled GID'inin ust bitleri flip bayraklaridir; temizle. */
const GID_MASK = 0x1fffffff;

function propsToObject(props) {
  const out = {};
  if (Array.isArray(props)) for (const p of props) out[p.name] = p.value;
  return out;
}

function parseObject(o) {
  const props = propsToObject(o.properties);
  return {
    id: o.id,
    name: o.name || '',
    // Tiled surumune gore sinif alani "class" ya da "type" olabilir; ucunu de dene
    kind: props.kind || o.class || o.type || o.name || '',
    x: o.x,
    y: o.y,
    width: o.width || 0,
    height: o.height || 0,
    point: !!o.point,
    props,
  };
}

export class TiledMap {
  /**
   * @param {object} json  .tmj dosyasinin JSON.parse edilmis hali
   * @param {string} sourcePath  hata mesajlari ve tileset yolu cozumu icin
   */
  constructor(json, sourcePath = '') {
    if (json.type !== 'map') throw new Error(`Tiled harita degil: ${sourcePath}`);
    if (json.infinite) throw new Error(`Sonsuz (infinite) harita desteklenmiyor: ${sourcePath}`);

    this.sourcePath = sourcePath;
    this.width = json.width;
    this.height = json.height;
    this.tileWidth = json.tilewidth;
    this.tileHeight = json.tileheight;
    this.pixelWidth = this.width * this.tileWidth;
    this.pixelHeight = this.height * this.tileHeight;
    this.backgroundColor = json.backgroundcolor || '#000000';
    this.properties = propsToObject(json.properties);
    this.tilesets = (json.tilesets || []).map((t) => ({ firstgid: t.firstgid, source: t.source, embedded: !t.source ? t : null }));

    /** Cizilecek tile katmanlari (sira onemli). */
    this.tileLayers = [];
    /** Obje katmanlari: { spawns: [...], zones: [...] } */
    this.objectLayers = {};
    /** Carpisma izgarasi: 1 = gecilmez */
    this.collision = new Uint8Array(this.width * this.height);
    this.hasCollisionLayer = false;

    for (const layer of json.layers || []) {
      const lprops = propsToObject(layer.properties);
      if (layer.type === 'tilelayer') {
        const isCollision = layer.name === 'collision' || lprops.collision === true;
        const data = layer.data.map((g) => g & GID_MASK);
        if (isCollision) {
          this.hasCollisionLayer = true;
          for (let i = 0; i < data.length; i++) if (data[i] !== 0) this.collision[i] = 1;
          // Carpisma katmani sadece editorde gorunur; oyunda cizilmez.
          continue;
        }
        this.tileLayers.push({
          name: layer.name,
          data,
          opacity: layer.opacity ?? 1,
          visible: layer.visible !== false,
          aboveEntities: lprops.aboveEntities === true || layer.name === 'overlay',
          properties: lprops,
        });
      } else if (layer.type === 'objectgroup') {
        this.objectLayers[layer.name] = (layer.objects || []).map(parseObject);
      }
    }

    if (!this.hasCollisionLayer) {
      console.warn(`[TiledMap] UYARI: "${sourcePath}" icinde 'collision' katmani yok - hicbir yer kati degil.`);
    }
  }

  get spawns() { return this.objectLayers.spawns || []; }
  get zones() { return this.objectLayers.zones || []; }

  /** Belirli bir kind'e sahip ilk zone objesini bul. */
  findZone(kind) { return this.zones.find((z) => z.kind === kind || z.props.kind === kind); }

  inBounds(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height; }

  isSolidTile(tx, ty) {
    if (!this.inBounds(tx, ty)) return true;           // harita disi = duvar
    return this.collision[ty * this.width + tx] === 1;
  }

  /** Dunya pikseli -> kati mi? */
  isSolidPixel(x, y) {
    return this.isSolidTile(Math.floor(x / this.tileWidth), Math.floor(y / this.tileHeight));
  }

  /**
   * Bir dikdortgen (dunya px) harita carpismasiyla kesisiyor mu?
   * left/top dahil, right/bottom haric mantigi icin 1px ic pay birakiyoruz.
   */
  rectBlocked(left, top, right, bottom) {
    const tx0 = Math.floor(left / this.tileWidth);
    const ty0 = Math.floor(top / this.tileHeight);
    const tx1 = Math.floor((right - 0.001) / this.tileWidth);
    const ty1 = Math.floor((bottom - 0.001) / this.tileHeight);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (this.isSolidTile(tx, ty)) return true;
      }
    }
    return false;
  }

  /** Katman adiyla tile katmanini getir. */
  layer(name) { return this.tileLayers.find((l) => l.name === name); }
}

/** Tiled harici tileset (.tsj) dosyasini normalize eder. */
export function parseTileset(json, firstgid) {
  return {
    firstgid,
    name: json.name,
    image: json.image,
    imageWidth: json.imagewidth,
    imageHeight: json.imageheight,
    tileWidth: json.tilewidth,
    tileHeight: json.tileheight,
    columns: json.columns,
    tileCount: json.tilecount,
    margin: json.margin || 0,
    spacing: json.spacing || 0,
  };
}
