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

import { TILE_NAMES, lightPassesTile, sightBlockedByTile } from './tiles.js';
import { parseTaban, tabanHucreleri } from './nesne.js';

/** Tiled GID'inin ust bitleri flip bayraklaridir; temizle. */
const GID_MASK = 0x1fffffff;

function propsToObject(props) {
  const out = {};
  if (Array.isArray(props)) for (const p of props) out[p.name] = p.value;
  return out;
}

const FLIP_X = 0x80000000;
const FLIP_Y = 0x40000000;

/**
 * Dosya yolu `base`'e gore `rel` yolunu cozer: dirname(base)/rel, '.' ve '..'
 * temizlenir, bastaki '/' korunur. (Tarayicida ve sunucuda ayni kod.)
 */
export function resolveRel(base, rel) {
  const mutlak = base.startsWith('/');
  const parcalar = base.split('/').slice(0, -1);
  for (const p of rel.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') { if (parcalar.length && parcalar[parcalar.length - 1] !== '..') parcalar.pop(); else parcalar.push('..'); }
    else parcalar.push(p);
  }
  const yol = parcalar.filter((p) => p !== '').join('/');
  return mutlak ? `/${yol}` : yol;
}

/** `map` karo bilgisini cozmek icin (tileInfo); karo-nesnesi (gid) icin gerekli. */
function parseObject(o, map) {
  const props = propsToObject(o.properties);
  const raw = o.gid || 0;
  const gid = raw & GID_MASK;
  const tile = gid ? map.tileInfo(gid) : null;
  // Tiled surumune gore sinif alani "class" ya da "type" olabilir; ucunu de dene
  let kind = props.kind || o.class || o.type || o.name || '';
  let allProps = props;
  if (tile) {
    allProps = { ...tile.props, ...props };
    kind = props.kind || o.class || o.type || tile.props.kind || tile.name || o.name || '';
  }
  return {
    id: o.id,
    name: o.name || '',
    kind,
    x: o.x,
    y: o.y,
    width: o.width || 0,
    height: o.height || 0,
    point: !!o.point,
    ellipse: !!o.ellipse,
    // cizgi noktalari nesne konumuna gore goreli gelir; mutlak dunya pikseline cevrilir
    polyline: Array.isArray(o.polyline) ? o.polyline.map((q) => ({ x: o.x + q.x, y: o.y + q.y })) : null,
    props: allProps,
    gid,
    flipX: (raw & FLIP_X) !== 0,
    flipY: (raw & FLIP_Y) !== 0,
    tile,
  };
}

/** Bir zone objesinin merkezi. Nokta zone icin objenin kendisi. */
function zoneCenter(z) {
  if (z.point || (!z.width && !z.height)) return { x: z.x, y: z.y };
  return { x: z.x + z.width / 2, y: z.y + z.height / 2 };
}

/**
 * GECIT (portal) objesini normalize eder.
 *
 * Tiled'da "zones" katmanina bir obje koy, ozelliklerini gir:
 *   kind     = "portal"          (eski haritalardaki "door" da kabul edilir)
 *   to       = hedef sahne id'si     ("shirefield_indoor")
 *   toEntry  = hedef sahnedeki entry objesinin ADI  ("from_meadowbrook")
 *   mode     = "walk" | "use"    (bos birakilirsa: dikdortgen->walk, nokta->use)
 *   label    = ekranda gorunecek yazi ("Demirhane")
 *
 * mode="walk" : uzerine BASINCA gecersin -> biyom kenari, sehir kapisi
 * mode="use"  : E ile GIRERSIN            -> bina kapisi
 */
function normalizePortal(z) {
  const c = zoneCenter(z);
  const isPoint = z.point || (!z.width && !z.height);
  return {
    id: z.id,
    name: z.name || `portal_${z.id}`,
    to: z.props.to || '',
    toEntry: z.props.toEntry || '',
    mode: z.props.mode || (isPoint ? 'use' : 'walk'),
    label: z.props.label || z.props.building || '',
    x: z.x, y: z.y, w: z.width, h: z.height,
    cx: c.x, cy: c.y,
    isPoint,
    /** Bir dunya noktasi bu gecidin icinde mi? */
    contains(px, py) {
      if (this.isPoint) return false;      // nokta gecit yuruyerek tetiklenmez
      return px >= this.x && px < this.x + this.w && py >= this.y && py < this.y + this.h;
    },
  };
}

/**
 * VARIS NOKTASI (entry): baska bir sahneden gelen oyuncunun ayak basacagi yer.
 *   kind = "entry", name = "<benzersiz ad>", facing = "down|left|right|up"
 */
function normalizeEntry(z) {
  const c = zoneCenter(z);
  return { id: z.id, name: z.name, x: c.x, y: c.y, facing: z.props.facing || '' };
}

/**
 * GOVDE GOLGESI (agac, tabela, kuyu): isigi kesen leke nesnenin KENDI tabanidir, altindaki karenin
 * ortasi degil. Nesneler kareye oturmaz: leke karede kalsaydi golge govdeden 11 px'e kadar kayar,
 * agac havada gorunurdu. Koseler yuvarlak: ilk ve son satir ikiser px dar.
 * Lekesi konan kareler izgaradan silinir; nesnesiz 'govde' karesi (elle boyanmis) kendi lekesini korur.
 */
function govdeSeritleri(izgara, map) {
  const out = [];
  for (const o of map.objectLayers.nesneler || []) {
    if (o.props.engel !== 'govde' || !o.tile?.rect) continue;
    const t = parseTaban(o.props.taban);
    if (!t) continue;
    const n = { x: o.x + o.tile.rect.w / 2, y: o.y, flipX: o.flipX, tabanPx: t };
    let degdi = false;
    for (const [x, y] of tabanHucreleri(n, map.tileWidth)) {
      if (map.inBounds(x, y) && izgara[y * map.width + x]) { izgara[y * map.width + x] = 2; degdi = true; }
    }
    if (!degdi) continue;
    const l = n.x + (n.flipX ? -(t.dx + t.w) : t.dx), r = l + t.w, u = n.y + t.dy, b = u + t.h;
    if (t.w < 6 || t.h < 4) { out.push({ l, t: u, r, b }); continue; }
    out.push({ l: l + 2, t: u, r: r - 2, b: u + 1 }, { l, t: u + 1, r, b: b - 1 }, { l: l + 2, t: b - 1, r: r - 2, b });
  }
  for (let i = 0; i < izgara.length; i++) if (izgara[i] === 2) izgara[i] = 0;
  return out;
}

/**
 * KISMI KARELERIN SERITLERINI BIRLESTIRIR (BLOK W4).
 *
 * Yan yana 25 cit karesinin her birini ayri dikdortgen yapmak pahali: her
 * dikdortgen gorus cokgenine sekiz kose isini ekler (shared/shadow.js), 25
 * kare 200 isin demek. Uzun cit sirasi TEK dikdortgen olmali.
 *
 * Birlestirme sadece parca kare KENARINA DEGIYORSA dogrudur:
 *   tam genislik (x=0, w=16) -> yatayda birlesir  (cit sirasi)
 *   tam yukseklik (y=0, h=16) -> dikeyde birlesir (dikey cit)
 * Ortada duran kucuk bir parca (ornegin tek direk) komsusuyla birlesmez,
 * cunku aralarinda bosluk var - isik o bosluktan gecmeli.
 */
function tileRectRuns(izgara, map, p) {
  const W = map.width, H = map.height, TW = map.tileWidth, TH = map.tileHeight;
  const yatayBirlesir = p.x === 0 && p.w === TW;
  const dikeyBirlesir = p.y === 0 && p.h === TH;
  const dunya = (tx, ty, nx, ny) => ({
    l: tx * TW + p.x, t: ty * TH + p.y,
    r: tx * TW + p.x + p.w + (nx - 1) * TW,
    b: ty * TH + p.y + p.h + (ny - 1) * TH,
  });

  const kosular = [];                    // { tx, ty, n } - yatay kosular
  for (let ty = 0; ty < H; ty++) {
    let bas = -1;
    for (let tx = 0; tx <= W; tx++) {
      const dolu = tx < W && izgara[ty * W + tx] === 1;
      if (dolu && !yatayBirlesir) { kosular.push({ tx, ty, n: 1 }); continue; }
      if (dolu) { if (bas < 0) bas = tx; continue; }
      if (bas >= 0) { kosular.push({ tx: bas, ty, n: tx - bas }); bas = -1; }
    }
  }
  if (!dikeyBirlesir) return kosular.map((k) => dunya(k.tx, k.ty, k.n, 1));

  // Ayni sutun ve uzunluktaki ardisik kosulari dikeyde birlestir
  const gruplar = new Map();
  for (const k of kosular) {
    const anahtar = `${k.tx},${k.n}`;
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, []);
    gruplar.get(anahtar).push(k.ty);
  }
  const out = [];
  for (const [anahtar, satirlar] of gruplar) {
    const [tx, n] = anahtar.split(',').map(Number);
    satirlar.sort((a, b) => a - b);
    let bas = satirlar[0], onceki = satirlar[0];
    for (let i = 1; i <= satirlar.length; i++) {
      const ty = satirlar[i];
      if (ty === onceki + 1) { onceki = ty; continue; }
      out.push(dunya(tx, bas, n, onceki - bas + 1));
      bas = ty; onceki = ty;
    }
  }
  return out;
}

export class TiledMap {
  /**
   * @param {object} json  .tmj dosyasinin JSON.parse edilmis hali
   * @param {string} sourcePath  hata mesajlari ve tileset yolu cozumu icin
   * @param {object} opts  { tileShadows } - data/tile_shadows.json (BLOK W4).
   *        Tile adi -> golge parcalari. Listede olmayan tile TAM KARE keser
   *        (bugunku davranis), yani dosya bos olabilir.
   *        { tilesetDefs } - { [source]: .tsj JSON'u }; anahtar haritada
   *        yazildigi haliyle `source`. Verilmezse tum setler crocus_terrain
   *        sayilir (eski davranis).
   */
  constructor(json, sourcePath = '', opts = {}) {
    if (json.type !== 'map') throw new Error(`Tiled harita değil: ${sourcePath}`);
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
    const defs = opts.tilesetDefs || {};
    this.tilesets = (json.tilesets || [])
      .map((t) => ({
        firstgid: t.firstgid, source: t.source, embedded: !t.source ? t : null,
        def: t.source ? (defs[t.source] ?? null) : t,
      }))
      .sort((a, b) => a.firstgid - b.firstgid);
    this._tileInfoCache = new Map();
    this._tileById = new Map();      // tileset -> Map<local id, .tsj tile>

    /** Cizilecek tile katmanlari (sira onemli). */
    this.tileLayers = [];
    /** Obje katmanlari: { spawns: [...], zones: [...] } */
    this.objectLayers = {};
    /** Carpisma izgarasi: 1 = gecilmez */
    this.collision = new Uint8Array(this.width * this.height);
    this.hasCollisionLayer = false;
    /** Carpisma katmanlari (maskeli gid'ler); cizilmez ama karo adlari isikta okunur. */
    this.collisionLayers = [];

    for (const layer of json.layers || []) {
      const lprops = propsToObject(layer.properties);
      if (layer.type === 'tilelayer') {
        const isCollision = layer.name === 'collision' || lprops.collision === true;
        const data = layer.data.map((g) => g & GID_MASK);
        if (isCollision) {
          this.hasCollisionLayer = true;
          for (let i = 0; i < data.length; i++) if (data[i] !== 0) this.collision[i] = 1;
          // Carpisma katmani sadece editorde gorunur; oyunda cizilmez.
          this.collisionLayers.push({ name: layer.name, data });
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
        this.objectLayers[layer.name] = (layer.objects || []).map((o) => parseObject(o, this));
      }
    }

    /* ISIK GECIRMEZLIK IZGARASI (BLOK W - golgeli isik).
     *
     * Kati her tile isigi kesmez: su kati ama saydam, duvar ve kaya ikisi de.
     * Kural shared/tiles.js -> lightPassesTile. Burada bir kere hesaplanir;
     * isik cizimi (istemci) ve 'isikta miyim' kontrolu (sunucu) AYNI izgarayi
     * okur - iki taraf ayni golgeyi gormeli. */
    this.opaque = new Uint8Array(this.width * this.height);
    /** Isigi gecirdigi halde gorusu kesen kareler (kaya yuzu); gorusKeser opaque ile birlikte okur. */
    this.yalnizGorusKesen = new Uint8Array(this.width * this.height);
    /** Kismi karelerin golge seritleri (BLOK W4), dunya px: {l,t,r,b}. */
    this.shadowRects = [];
    {
      /* TILE ADI EN USTTEKI KATMANDAN okunur. Eskiden sadece 'ground'
       * katmanina bakiliyordu: duvar ve cit DECOR katmanindadir, yani
       * "kati ve altindaki zemin su degil -> opak" diye dogru sonuca
       * TESADUFEN variliyordu. Citin ince serit istedigini anlamak icin
       * karenin gercek adi lazim. */
      const kat = this.tileLayers.filter((l) => !l.aboveEntities);
      const adAt = (i) => {
        /* Once carpisma katmanlari: engel setinin type'li karosu (duvar, govde,
         * su, alcak) isigin ne yapacagini KENDISI soyler. Type'siz karo
         * (eski marker_red) sayilmaz; o zaman alttaki gorunen karo bakar.
         * Kullanicinin elle boyadigi (collision_elle) tur aracin hesapladigini ezer;
         * ondan sonra diger carpisma katmanlari ustten alta. */
        const tur = (kl) => {
          const gid = kl.data[i];
          const bilgi = gid ? this.tileInfo(gid) : null;
          return bilgi?.typed ? bilgi.name : '';
        };
        for (const kl of this.collisionLayers) {
          if (kl.name === 'collision_elle') { const a = tur(kl); if (a) return a; }
        }
        for (let l = this.collisionLayers.length - 1; l >= 0; l--) {
          const a = tur(this.collisionLayers[l]);
          if (a) return a;
        }
        for (let l = kat.length - 1; l >= 0; l--) {
          const gid = kat[l].data[i];
          if (gid) return this.tileName(gid);
        }
        return '';
      };
      const tablo = opts.tileShadows || {};
      const kismi = new Map();                 // ad -> Uint8Array (hangi karelerde)
      for (let i = 0; i < this.opaque.length; i++) {
        if (!this.collision[i]) continue;
        const ad = adAt(i);
        if (lightPassesTile(ad)) {             // su, buz, kaya yuzu: kati ama isik gecer
          if (sightBlockedByTile(ad)) this.yalnizGorusKesen[i] = 1;
          continue;
        }
        const parcalar = tablo[ad];
        if (!parcalar) { this.opaque[i] = 1; continue; }
        if (!parcalar.length) continue;        // [] = isigi hic kesmiyor
        /* 2 = KISMI: izgara yurumesi burada durmaz, serit dikdortgenleri
         * (shadowRects) isi gorur. */
        this.opaque[i] = 2;
        let g = kismi.get(ad);
        if (!g) { g = new Uint8Array(this.opaque.length); kismi.set(ad, g); }
        g[i] = 1;
      }
      for (const [ad, izgara] of kismi) {
        if (ad === 'govde') this.shadowRects.push(...govdeSeritleri(izgara, this));
        for (const p of tablo[ad]) this.shadowRects.push(...tileRectRuns(izgara, this, p));
      }
    }

    if (!this.hasCollisionLayer) {
      console.warn(`[TiledMap] UYARI: "${sourcePath}" icinde 'collision' katmani yok - hicbir yer kati degil.`);
    }

    /* --- GECITLER (BLOK B: sahneden sahneye baglanti) ---------------------
     * Bunlar entity DEGILDIR; haritanin bir parcasidir. Yeni bir gecit acmak
     * icin Tiled'da bir obje koyman yeter - KOD DEGISMEZ.
     * ------------------------------------------------------------------- */
    this.portals = this.zones
      .filter((z) => z.kind === 'portal' || z.kind === 'door')
      .map(normalizePortal);
    this.walkPortals = this.portals.filter((p) => p.mode === 'walk');
    this.entries = this.zones.filter((z) => z.kind === 'entry').map(normalizeEntry);
  }

  get spawns() { return this.objectLayers.spawns || []; }
  /** Statik isik noktalari (shared/light.js -> lightsFromMap ile cozulur). */
  get lights() { return this.objectLayers.lights || []; }
  get zones() { return this.objectLayers.zones || []; }

  /** Belirli bir kind'e sahip ilk zone objesini bul. */
  findZone(kind) { return this.zones.find((z) => z.kind === kind || z.props.kind === kind); }

  /** Adiyla varis noktasi. */
  findEntry(name) { return this.entries.find((e) => e.name === name) || null; }

  /** Tiled obje id'siyle gecit. */
  portal(id) { return this.portals.find((p) => p.id === (id | 0)) || null; }

  /**
   * Bir gid'in karo bilgisi (gid 0 ya da set yok -> null). Gid basina onbellekte.
   * ad = karonun type/class alani; yoksa ve set crocus_terrain ise (tanim yok ya
   * da adi crocus_terrain) eski TILE_NAMES sirasi; yoksa ''.
   */
  tileInfo(gid) {
    gid &= GID_MASK;
    if (!gid) return null;
    if (this._tileInfoCache.has(gid)) return this._tileInfoCache.get(gid);
    let ts = null;
    for (let i = this.tilesets.length - 1; i >= 0; i--) {
      if (gid >= this.tilesets[i].firstgid) { ts = this.tilesets[i]; break; }
    }
    let info = null;
    if (ts) {
      const local = gid - ts.firstgid;
      let byId = this._tileById.get(ts);
      if (!byId) {
        byId = new Map((ts.def?.tiles || []).map((t) => [t.id, t]));
        this._tileById.set(ts, byId);
      }
      const t = byId.get(local) || null;
      const typed = !!(t && (t.type || t.class));
      let name = typed ? (t.type || t.class) : '';
      // eski sira yalniz eski sette: tanim varsa adi, yoksa dosya adi crocus_terrain
      const eskiSet = ts.def ? ts.def.name === 'crocus_terrain' : /(^|\/)crocus_terrain\.tsj$/.test(ts.source || '');
      if (!typed && eskiSet) name = TILE_NAMES[local] || '';
      let image = null, rect = null;
      if (t?.image) {
        const tabanDosya = ts.source ? resolveRel(this.sourcePath, ts.source) : this.sourcePath;
        image = resolveRel(tabanDosya, t.image);
        rect = {
          x: t.x ?? 0, y: t.y ?? 0,
          w: t.width ?? t.imagewidth, h: t.height ?? t.imageheight,
        };
      }
      info = { name, typed, local, props: propsToObject(t?.properties), tileset: ts, image, rect };
    }
    this._tileInfoCache.set(gid, info);
    return info;
  }

  /** Bir gid'in adi; bilinmiyorsa ''. */
  tileName(gid) { return this.tileInfo(gid)?.name ?? ''; }

  inBounds(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height; }

  isSolidTile(tx, ty) {
    if (!this.inBounds(tx, ty)) return true;           // harita disi = duvar
    return this.collision[ty * this.width + tx] === 1;
  }

  /**
   * (x, y) cevresinde r yaricapi icindeki KISMI kare seritleri (BLOK W4).
   * Cogu haritada bu liste bos ya da birkac dikdortgen; duz tarama yeter.
   */
  shadowRectsNear(x, y, r) {
    if (!this.shadowRects.length) return null;
    const l = x - r, t = y - r, sag = x + r, alt = y + r;
    const out = [];
    for (const g of this.shadowRects) {
      if (g.r <= l || g.l >= sag || g.b <= t || g.t >= alt) continue;
      out.push(g);
    }
    return out;
  }

  /** Isigi keser mi? Harita disi = duvar. Su kati ama saydam (bkz. opaque). */
  isOpaqueTile(tx, ty) {
    if (!this.inBounds(tx, ty)) return true;
    return this.opaque[ty * this.width + tx] === 1;
  }

  /** Gorusu keser mi? Isigi tam kesen her kare, ayrica kaya yuzu. Harita disi = duvar. */
  gorusKeser(tx, ty) {
    return this.isOpaqueTile(tx, ty) || this.yalnizGorusKesen[ty * this.width + tx] === 1;
  }

  /**
   * (tx, ty) karosunun y satirindaki (dunya px) zemin, karonun KENDI golgesinin icinde mi?
   * Isigi tam kesen karoda her satir; kismi karoda (opaque 2) yalniz seridinin satirlari.
   * Nesne yuzunun ornek satiri icin (shared/nesne.js yuzOnu). Seritler karo basina bir kez
   * dizilir, ilk soruda: buyuk haritada 16 bin serit var, her nesne icin hepsi taranmaz.
   */
  tileShadesRow(tx, ty, y) {
    if (this.isOpaqueTile(tx, ty)) return true;
    if (this.opaque[ty * this.width + tx] !== 2) return false;
    if (!this._karoSeritleri) {
      const m = this._karoSeritleri = new Map(), TW = this.tileWidth, TH = this.tileHeight;
      for (const r of this.shadowRects) {
        for (let b = Math.floor(r.t / TH); b * TH < r.b; b++) for (let a = Math.floor(r.l / TW); a * TW < r.r; a++) {
          const i = b * this.width + a, liste = m.get(i);
          if (liste) liste.push(r); else m.set(i, [r]);
        }
      }
    }
    return (this._karoSeritleri.get(ty * this.width + tx) || []).some((r) => y >= r.t && y < r.b);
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
