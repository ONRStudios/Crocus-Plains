/**
 * client/js/render/renderer.js
 * ---------------------------------------------------------------------------
 * CIZIM HATTI (render pipeline)
 *
 *   1. zemin tile katmanlari (chunk onbellekli)
 *   2. golge + entity sprite'lari (ayak y'sine gore siralanir = derinlik)
 *   3. ustte kalan tile katmani (cati vb. - arkasindan gecebilirsin)
 *   4. isik/karanlik katmani (gece Don't Starve baskisi)
 *   4b. hava (yagmur / sis / firtina + yildirim) - isigin USTUNDE, cunku
 *       gece yagan yagmuru gormek gerekir
 *   5. ekran uzayinda etiketler (isim, can cubugu, hedef cercevesi)
 *
 * Pixel-art netligi: tuval dpr'a gore olceklenir, kamera TAM PIKSELE oturur,
 * imageSmoothing kapalidir.
 * ---------------------------------------------------------------------------
 */
import {
  ENTITY, DIRECTIONS, TILE_SIZE,
  LIGHT_BANDS, LIGHT_BAND_ALPHA, LIGHT_FLICKER,
} from '/shared/constants.js';
import { Data } from '../assets.js';
import { lightsFromMap, effectiveRadius } from '/shared/light.js';
import { visibilityPolygon } from '/shared/shadow.js';
import { gokGurultusu } from '../ui/sfx.js';
import {
  drawCharacter, drawNode, drawMob, drawMobDead, mobDeadSize, drawStation, drawBuild, drawFarm, buildSpriteFile,
  drawStall, stallSpriteFile, drawItemIcon, drawWorldSprite,
  drawTargetRing, walkFrame,
  worldSpriteSize, mobFrameSize, characterFrameSize, nodeSpriteFile,
} from './sprites.js';

/**
 * Gecenin duz karartma perdesinin TAVANI.
 *
 * Tam 1.0 olsaydi isiksiz bir yerde ekran simsiyah olurdu - oyuncu kendi
 * karakterini bile goremezdi. Kenarlarin tamamen kararmasini vinyet
 * saglar (bkz. _drawLight), duz perde degil.
 */
const DUZ_PERDE_TAVANI = 0.92;

/**
/**
 * YUZ TEPE KARARMASI (BLOK W2): sprite'in tepesi tabanindan bu kadar daha
 * karanlik (48 px'lik sprite icin), tavan YUZ_TEPE_KARARMA_TAVAN. Yerdeki
 * isik yukari ciktikca uzaklasir; 16 px'lik duvar neredeyse hic, 48 px'lik
 * agacin tepesi belirgin ama bastirmayan bir kararma.
 */
const YUZ_TEPE_KARARMA = 0.30;
const YUZ_TEPE_KARARMA_TAVAN = 0.45;

/**
 * Titreme tohumu: isik anahtarindan (metin) kucuk bir sayi. Ayni anahtar
 * hep ayni tohum; komsu anahtarlar ('e12' / 'e21') farkli tohum - yan yana
 * iki mesale ayni anda titremesin.
 */
function tohumSayisi(t) {
  if (typeof t === 'number') return t;
  let n = 5381;
  const m = String(t);
  for (let i = 0; i < m.length; i++) n = ((n * 33) ^ m.charCodeAt(i)) >>> 0;
  return n % 1000;
}

export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.world = world;
    this.tilemap = null;

    this.zoom = 3;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    /**
     * Bir dunya pikseli (texel) kac CIHAZ pikseli? TAM SAYI OLMAK ZORUNDA.
     *
     * Eskiden olcek dogrudan zoom*dpr idi. Windows'ta ekran olceklemesi %125
     * ise dpr=1.25, olcek 3.75 olur; texel'ler cihaz pikseline oturmaz ve
     * kamera kaydikca kimi piksel sirasi 4, kimi 3 cihaz pikseli genisliginde
     * cizilir -> hareket ederken titreme. Tam sayiya yuvarlayinca her texel
     * her karede ayni genislikte kalir.
     */
    this.pixelScale = 3;
    /** Bir dunya pikseli kac CSS pikseli (fare/etiket hesaplari icin). */
    this.cssScale = 3;
    this.cam = { x: 0, y: 0, w: 0, h: 0 };

    /** Isik katmani icin ayri tuval (gece karanligi + ates isiklari). */
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');

    /** Insaat onizlemesi: { def, tx, ty, ok } - main.js doldurur (BLOK E2). */
    this.ghost = null;

    /**
     * Ucan mermiler (BLOK F). Menzilli canli atis yapinca sunucu haber verir;
     * bunlar entity DEGIL, sadece kisa omurlu bir cizimdir - hasar sunucuda
     * coktan islendi. Bu yuzden AoI'ye, snapshot'a, carpismaya girmezler.
     */
    this.shots = [];

    /** Dusen yildirimlar (BLOK H): kisa omurlu, sadece cizim. */
    this.bolts = [];
    /** BLOK S3: yildirimin biraktigi atesler. Sunucu bir kere haber
     *  verir, sureyi istemci sayar - her tick paket yollamaya gerek yok. */
    this.fires = [];
    /** Isik golgeleri onbellegi: anahtar -> { x, y, r, ver, poly } (BLOK W). */
    this._golgeler = new Map();
    /** On yuz gecisi (BLOK W2): yuz katmani ve siluet katmani, maskeyle ayni boyda. */
    this._faceCanvas = document.createElement('canvas');
    this._faceCtx = this._faceCanvas.getContext('2d');
    this._silCanvas = document.createElement('canvas');
    this._silCtx = this._silCanvas.getContext('2d');

    this.showCollision = false;   // F3 ile ac/kapa - Tiled collision katmanini gosterir
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setTilemap(tilemapRenderer) { this.tilemap = tilemapRenderer; }

  setZoom(z) {
    this.zoom = Math.max(1, Math.min(6, z));
    this.resize();
  }

  resize() {
    const cssW = this.canvas.clientWidth || innerWidth;
    const cssH = this.canvas.clientHeight || innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);

    // Texel basina TAM SAYI cihaz pikseli - pixel-art'in netligi buna bagli
    this.pixelScale = Math.max(1, Math.round(this.zoom * this.dpr));
    this.cssScale = this.pixelScale / this.dpr;

    // Gorunur alan dunya pikseli cinsinden
    this.cam.w = this.canvas.width / this.pixelScale;
    this.cam.h = this.canvas.height / this.pixelScale;

    /**
     * ISIK MASKESI DUNYA PIKSELINDE (BLOK H): ekran cozunurlugunde degil.
     * Sonra yumusatma kapali buyutulur, boylece isigin kenari tile'larla
     * ayni izgaraya oturur. Ayrica maske 9 kat kucuk oldugu icin her karede
     * cizmesi de ucuzdur.
     */
    this.lightCanvas.width = Math.ceil(this.cam.w);
    this.lightCanvas.height = Math.ceil(this.cam.h);
    for (const cv of [this._faceCanvas, this._silCanvas]) {
      cv.width = this.lightCanvas.width; cv.height = this.lightCanvas.height;
      cv.getContext('2d').imageSmoothingEnabled = false;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  /** Dunya noktasini ekran (CSS px) noktasina cevirir. */
  toScreen(x, y) {
    return { x: (x - this.cam.x) * this.cssScale, y: (y - this.cam.y) * this.cssScale };
  }

  /** Ekran (CSS px) noktasini dunya noktasina cevirir. */
  toWorld(sx, sy) {
    return { x: sx / this.cssScale + this.cam.x, y: sy / this.cssScale + this.cam.y };
  }

  _updateCamera(cx, cy) {
    const map = this.world.map;
    let x = cx - this.cam.w / 2;
    let y = cy - this.cam.h / 2;
    if (map) {
      if (map.pixelWidth > this.cam.w) x = Math.max(0, Math.min(map.pixelWidth - this.cam.w, x));
      else x = (map.pixelWidth - this.cam.w) / 2;
      if (map.pixelHeight > this.cam.h) y = Math.max(0, Math.min(map.pixelHeight - this.cam.h, y));
      else y = (map.pixelHeight - this.cam.h) / 2;
    }
    /**
     * Kamerayi TAM DUNYA PIKSELINE otur. pixelScale tam sayi oldugu icin bu,
     * her texel'in tam sayi cihaz pikseline oturmasi demektir - kamera
     * kayarken hicbir sey yeniden orneklenmez, yani titreme olmaz.
     */
    this.cam.x = Math.round(x);
    this.cam.y = Math.round(y);
  }

  /**
   * @param local  LocalPlayer (tahmini konum)
   * @param target etkilesim hedefi (vurgulanacak entity) | null
   */
  render(local, target, timeMs) {
    const ctx = this.ctx;
    const scale = this.pixelScale;

    this._local = local;
    this._updateCamera(local.renderX(), local.renderY() - 4);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#101a12';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 1) Zemin
    if (this.tilemap) {
      this.tilemap.draw(ctx, this.cam, 'below');
      // Akan su: chunk onbellegine pisirilmez, her karede o anki karesiyle cizilir
      this.tilemap.drawAnimated(ctx, this.cam, 'below', timeMs);
    }

    // 1b) Arazi sinirlari (BLOK E1) - zeminin ustunde, entity'lerin altinda:
    // uzerinde yuruyorsun, arkasindan gecmiyorsun.
    this._drawPlots(ctx);

    // 2) Entity'ler - ayak y'sine gore sirala
    const list = this._collectVisible(local);
    list.sort((a, b) => a.sy - b.sy || a.sx - b.sx);

    for (const it of list) this._drawShadow(ctx, it);
    for (const it of list) this._drawEntity(ctx, it, timeMs);

    // 2b) Ucan mermiler - canlilarin ustunde, catinin altinda (BLOK F)
    this._drawShots(ctx);

    // 3) Ustte kalan katman (cati vb.)
    if (this.tilemap) {
      this.tilemap.draw(ctx, this.cam, 'above');
      this.tilemap.drawAnimated(ctx, this.cam, 'above', timeMs);
    }

    // 3b) Insaat onizlemesi (BLOK E2)
    this._drawGhost(ctx);

    // 3c) Hata ayiklama: carpisma katmani
    if (this.showCollision) this._drawCollisionDebug(ctx);

    // 3d) Yildirim atesleri - isiktan ONCE cizilir ki kendi isiklari
    //     karanligi onlarin uzerinde de delsin
    this._drawFires(timeMs);

    // 4) Isik / karanlik
    this._drawLight(list, timeMs);

    // 4b) Hava - isigin USTUNDE: gece yagan yagmuru da gormelisin
    this._drawWeather(timeMs);

    // 5) Ekran uzayinda etiketler
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._drawLabels(ctx, list, target, local);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  _collectVisible(local) {
    const pad = 64;
    const out = [];
    const { x: cx, y: cy, w, h } = this.cam;

    for (const e of this.world.entities.values()) {
      const isSelf = e.id === this.world.selfId;
      const wx = isSelf ? local.renderX() : e.rx;
      const wy = isSelf ? local.renderY() : e.ry;
      if (wx < cx - pad || wx > cx + w + pad || wy < cy - pad || wy > cy + h + pad) continue;
      out.push({ e, isSelf, wx, wy, sx: wx - cx, sy: wy - cy });
    }
    return out;
  }

  /**
   * Bir entity'nin sprite YUKSEKLIGI (dunya px). Olcu PNG'den gelir, bu yuzden
   * sanatci sprite'i buyuttugunde can cubugu ve hedef cercevesi kendiliginden
   * dogru yere kayar - hicbir sayi elle guncellenmez.
   */
  _spriteHeightOf(e) {
    switch (e.t) {
      case ENTITY.NODE:
        return worldSpriteSize(nodeSpriteFile(Data.nodes[e.k] || {}, e.s))?.h ?? 32;
      case ENTITY.STATION:
        return worldSpriteSize(Data.stations[e.k]?.sprite)?.h ?? 32;
      case ENTITY.BUILD:
        return worldSpriteSize(buildSpriteFile(Data.buildables[e.k] || {}, e.s, e.d === 1))?.h ?? 24;
      case ENTITY.STALL:
        return worldSpriteSize(stallSpriteFile(Data.stallDef, e.f ?? 0))?.h ?? 34;
      case ENTITY.RENTAL:
        return worldSpriteSize(Data.rentSign?.sprite)?.h ?? 30;
      case ENTITY.MOB: {
        const def = Data.mobs[e.k];
        // Les YATIK ve alcaktir: halka canli olcusuyle cizilirse havada kalir
        if (e.s === 'dead') return mobDeadSize(def)?.h ?? 12;
        return mobFrameSize(def)?.h ?? 16;
      }
      case ENTITY.PLAYER:
      case ENTITY.NPC:
        return characterFrameSize(e.ly?.[0] || 'base_light')?.h ?? 32;
      default:
        return 16;
    }
  }

  /** Golge: bir SPRITE degil, isik efektidir - bu yuzden burada cizilir. */
  _drawShadow(ctx, it) {
    const e = it.e;
    if (e.t === ENTITY.DROP) return;
    // Yassi yapilarin (cit) golgesi altlarinda leke gibi duruyor - veride kapali
    if (e.t === ENTITY.BUILD && Data.buildables[e.k]?.shadow === false) return;
    let rx = 5;
    if (e.t === ENTITY.NODE) rx = (Data.nodes[e.k]?.collision?.w ?? 8) / 1.6;
    else if (e.t === ENTITY.MOB) rx = (mobFrameSize(Data.mobs[e.k])?.w ?? 16) / 4;
    else if (e.t === ENTITY.STATION) rx = (Data.stations[e.k]?.collision?.w ?? 16) / 2.2;
    else if (e.t === ENTITY.BUILD) rx = (Data.buildables[e.k]?.collision?.w ?? 12) / 2.2;
    else if (e.t === ENTITY.STALL) rx = (Data.stallDef?.collision?.w ?? 28) / 2.2;
    else if (e.t === ENTITY.RENTAL) rx = 4;

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000';
    this._pikselElips(ctx, it.sx, it.sy - 1, rx, rx * 0.42);
    ctx.restore();
  }

  /**
   * PIKSEL ELIPS - golgeler de oyunun izgarasina otursun.
   *
   * ctx.ellipse() bir VEKTOR sekildir: tuval cizimden once olcekledigi icin
   * kenari cihaz cozunurlugunde yumusatilir. Sonuc, kare kare bir dunyada
   * airbrush'la cizilmis gibi duran bir golge olur - isik icin cozdugumuz
   * problemin aynisi.
   *
   * Burada elipsi SATIR SATIR kendimiz dolduruyoruz: her satir tam bir dunya
   * pikseli yuksekliginde, genisligi tam sayiya yuvarli. Kenar basamak
   * basamak cikar. Yaricaplar kucuk oldugu icin (3-8 px) satir sayisi da
   * kucuk - maliyeti tek bir fill'den farksiz.
   */
  _pikselElips(ctx, cx, cy, rx, ry) {
    const x0 = Math.round(cx), y0 = Math.round(cy);
    const yr = Math.max(1, Math.round(ry));
    for (let dy = -yr; dy <= yr; dy++) {
      const k = 1 - (dy / (yr + 0.5)) ** 2;
      if (k <= 0) continue;
      const w = Math.round(rx * Math.sqrt(k));
      if (w <= 0) continue;
      ctx.fillRect(x0 - w, y0 + dy, w * 2, 1);
    }
  }

  _drawEntity(ctx, it, timeMs) {
    const e = it.e;
    const x = it.sx, y = it.sy;

    switch (e.t) {
      case ENTITY.PLAYER: {
        // Kendi karakterimizde yon/hareket TAHMIN durumundan okunur (aninda tepki),
        // digerlerinde sunucudan gelen snapshot alanlarindan.
        const dir = it.isSelf
          ? Math.max(0, DIRECTIONS.indexOf(this._local.state.facing))
          : (e.f ?? 0);
        const moving = it.isSelf ? this._local.state.moving : e.m === 1;
        drawCharacter(ctx, e.ly || ['base_light'], dir, walkFrame(moving, timeMs, e.animOffset), x, y);
        break;
      }
      case ENTITY.NPC: {
        drawCharacter(ctx, e.ly || ['base_light'], e.f ?? 0, 0, x, y);
        break;
      }
      case ENTITY.MOB: {
        const def = Data.mobs[e.k];
        if (!def) break;
        // Olu canli yok olmaz: lesi kalir ve uzerindekiler E ile alinir
        if (e.s === 'dead') { drawMobDead(ctx, def, x, y); break; }
        drawMob(ctx, def, e.f ?? 0, walkFrame(e.m === 1, timeMs, e.animOffset), x, y);
        break;
      }
      case ENTITY.NODE: {
        const def = Data.nodes[e.k];
        if (def) drawNode(ctx, def, e.s, x, y);
        break;
      }
      case ENTITY.STATION: {
        const def = Data.stations[e.k];
        if (def) drawStation(ctx, def, x, y);
        break;
      }
      case ENTITY.BUILD: {
        // Arazi yapisi (BLOK E2). Kapinin acik hali AYRI PNG - durumu e.s tasir.
        const def = Data.buildables[e.k];
        if (!def) break;
        // Tarla: toprak sulanmisliga, ekin asamaya gore cizilir
        if (def.kind === 'farm') {
          drawFarm(ctx, def, x, y, {
            crop: e.c ? Data.crops?.[e.c] : null, stage: e.g ?? 0, wet: e.w === 1, damaged: e.d === 1,
          });
          break;
        }
        drawBuild(ctx, def, e.s, x, y, e.d === 1);
        break;
      }
      case ENTITY.STALL: {
        // Pazar standi (BLOK E3). Yonu e.f tasir; dort yon ayri PNG.
        if (Data.stallDef) drawStall(ctx, Data.stallDef, e.f ?? 0, x, y);
        break;
      }
      case ENTITY.RENTAL: {
        // Kiralik bina tabelasi (BLOK E4)
        if (Data.rentSign) drawStation(ctx, Data.rentSign, x, y);
        break;
      }
      case ENTITY.DROP: {
        const bob = Math.sin((timeMs + e.animOffset) / 320) * 1.5;
        drawItemIcon(ctx, Data.items[e.it]?.icon ?? 0, x, y - 2 + bob, 0.75);
        break;
      }
      default: break;
    }
  }

  /**
   * Bir entity ne kadar genis isik yayiyor? (yoksa 0)
   *
   * SUNUCUYLA AYNI IKI KAYNAK: yapinin/istasyonun kendi tanimi ve oyuncunun
   * kusandigi esya (netState -> lt). Sunucu tarafi scene.lightRadiusOf.
   * Ikisi ayrisirsa "isigin icinde duruyorum ama hala karanliktayim" olur.
   */
  _lightRadiusOf(it) {
    const e = it.e;
    const hava = this._havaKarisim();
    if (e.t === ENTITY.STATION) {
      const l = Data.stations[e.k]?.light;
      return effectiveRadius(l?.radius ?? 0, l, hava);
    }
    if (e.t === ENTITY.BUILD) {
      const l = Data.buildables[e.k]?.light;
      return effectiveRadius(l?.radius ?? 0, l, hava);
    }
    // OYUNCU ISIKLARI PAYLASILIR (BLOK H): kimin tuttugu onemli degil, ekranda
    // herkesin mesalesi karanligi deler. Kendi halen mesalen yoksa da vardir.
    if (e.t === ENTITY.PLAYER) {
      // lt HAM yaricap, lw "havadan etkilenmez" bayragi (entities.js netState)
      const tasinan = effectiveRadius(e.lt || 0, { weatherProof: e.lw === 1 }, hava);
      /* Kendi halen HAVADAN ETKILENMEZ: o bir isik kaynagi degil, "kendi
       * burnunu gorursun" payi. Yagmurda onu da kisarsak oyuncu firtinada
       * kor olur ve bu ceza degil eziyet olur. */
      return Math.max(tasinan, it.isSelf ? (Data.playerAura ?? 26) : 0);
    }
    return 0;
  }

  /**
   * O anki hava - GECIS ortasindaysak eskisiyle yenisinin karisimi.
   *
   * Parlaklik, isik menzili ve pus ayni t'yi kullanir; boylece hava
   * degisimi tek bir hareket gibi gorunur, uc ayri sicrama gibi degil.
   * Sunucu da ayni fonksiyonu ayni t ile cagiriyor (server/game/scene.js).
   */
  _havaKarisim() { return this.world.weatherMix(); }

  /** Gecis ilerlemesi 0..1 - yagmurun capraz gecisi de bunu kullanir. */
  _havaT() { return this.world.weatherT(); }

  /**
   * Sahnenin STATIK isiklari - haritanin 'lights' obje katmanindan.
   * Harita basina bir kere cozulur; her karede yeniden kurmak bosuna is.
   */
  _mapLights() {
    const map = this.world.map;
    if (!map) return [];
    if (this._lightMap !== map) {
      this._lightMap = map;
      this._lightCache = lightsFromMap(map, Data.lights);
      this._golgeler.clear();          // yeni sahne, eski golgeler gecersiz
    }
    return this._lightCache;
  }

  /**
   * Karanlik maskesinde bir isik deligi acar.
   *
   * TITREME: cok hafif. Iki farkli periyot ust uste binince duzenli bir
   * nabiz yerine canli bir alev olur; genlik yuzde birkac, goz yormaz.
   * Tohum kaynak kimliginden geliyor - yan yana iki mesale ayni anda
   * titrerse alev degil nabiz gibi gorunur.
   */
  _punchLight(lc, sx, sy, taban, timeMs, tohum0) {
    /* Tohum sayi da olabilir (entity id) metin de (yildirim atesi: 'fire123').
     * Eskiden metin dogrudan % 89'a giriyordu: NaN cikiyor, yaricap NaN
     * oluyor ve arc() sessizce HIC CIZMIYORDU - yildirim ateslerinin isigi
     * sunucuda sayiliyor ama ekranda gorunmuyordu. */
    const tohum = (tohumSayisi(tohum0) % 89) * 0.7;
    const titre = 1
      + LIGHT_FLICKER * 0.6 * Math.sin(timeMs / 205 + tohum)
      + LIGHT_FLICKER * 0.4 * Math.sin(timeMs / 89 + tohum * 2);
    const r = taban * titre;
    const cx = Math.round(sx), cy = Math.round(sy);

    /* GOLGE (BLOK W): once isigin ULASABILDIGI alan kirpilir, daireler onun
     * icine cizilir. Cokgen titremeyi kapsayacak kadar genis hesaplanir
     * (taban x (1 + titreme)) ki alev buyuyunce kenari asmasin. */
    const poly = this._golgeBilgisi(tohum0, cx + this.cam.x, cy + this.cam.y, taban * (1 + LIGHT_FLICKER))?.poly;
    lc.save();
    if (poly) {
      lc.beginPath();
      lc.moveTo(poly[0] - this.cam.x, poly[1] - this.cam.y);
      for (let i = 2; i < poly.length; i += 2) lc.lineTo(poly[i] - this.cam.x, poly[i + 1] - this.cam.y);
      lc.closePath();
      lc.clip();
    }
    for (let i = LIGHT_BANDS; i >= 1; i--) {
      lc.beginPath();
      lc.arc(cx, cy, r * (i / LIGHT_BANDS), 0, Math.PI * 2);
      lc.fill();
    }
    lc.restore();
  }

  /**
   * Bir isigin GORUS COKGENI - onbellekli.
   *
   * Isinlar her karede yeniden atilmaz. Cokgen sadece su ucunden biri
   * degisince hesaplanir: isik yer degistirdi (elde tutulan mesale),
   * yaricapi degisti (hava), ya da engeller degisti (biri cit kurdu -
   * collider.version). Sokak mesalesi boylece oyun boyunca BIR kere
   * hesaplanir; yuruyen oyuncunun mesalesi ise piksel basina bir kere -
   * ayni pikselde dururken hic.
   *
   * Konum TAM SAYIYA yuvarlanir: yarim piksel oynamak golgeyi degistirmez,
   * ama her karede yeni bir anahtar dogururdu.
   *
   * Sahne degisince tablo sifirlanir (bkz. _mapLights).
   */
  _golgeBilgisi(anahtar, wx, wy, r) {
    const col = this.world.collider;
    // KAPATMA DUGMESI: data/lights.json -> shadows:false = eski duz daire
    if (!col || Data.lights?.shadows === false) return null;
    const x = Math.round(wx), y = Math.round(wy);
    const c = this._golgeler.get(anahtar);
    if (c && c.x === x && c.y === y && c.r === r && c.ver === col.version) return c;
    /* Engeller de saklanir: on yuz gecisi (_drawLitFaces) ayni engellerle
     * isin atiyor - ikinci kez kova taramaya gerek yok. */
    const occ = col.occluders(x, y, r);
    const kayit = { x, y, r, ver: col.version, poly: visibilityPolygon(x, y, r, occ), occ };
    this._golgeler.set(anahtar, kayit);
    return kayit;
  }


  /**
   * GECE KARANLIGI VE ISIK KAYNAKLARI  (BLOK H)
   *
   * Maske EKRAN cozunurlugunde degil DUNYA PIKSELI cozunurlugunde cizilir,
   * sonra yumusatma kapali olarak buyutulur. Sonuc: isigin kenari oyunun
   * kendi piksel izgarasina oturur - airbrush degil, pixel-art aydinlik.
   * Yumusak gecis yerine LIGHT_BANDS basamak var; her basamak ust uste
   * binerek merkeze dogru karanligi siliyor.
   */
  _drawLight(list, timeMs) {
    const light = this.world.currentLight() ?? 1;
    if (light >= 0.98) return;

    const lc = this.lightCtx;
    const W = this.lightCanvas.width, H = this.lightCanvas.height;

    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, W, H);
    lc.globalCompositeOperation = 'source-over';
    /* KARARTMANIN RENGI FAZA GORE DEGISIR: gece soguk lacivert, safak
     * amber, aksam kizil. Sabit lacivertle gun dogumu ile gun batimi ayni
     * gorunuyordu - oysa ikisi gunun iki ayri hissi. */
    const [tr, tg, tb] = this.world.currentTint();
    const karanlik = Math.min(DUZ_PERDE_TAVANI, 1 - light);
    lc.fillStyle = `rgba(${tr}, ${tg}, ${tb}, ${karanlik})`;
    lc.fillRect(0, 0, W, H);

    /* VINYET: karanlik bastirdiginda ekranin KENARLARI tamamen kararsin.
     *
     * Duz perde her yeri esit karartiyordu: oyuncu ekranin kosesinde de tam
     * ortasinda da ayni kadar goruyordu. Vinyet "isigin ulastigi yer" ile
     * "ulasmadigi yer" ayrimini geri getiriyor - merkezde mevcut karanlik,
     * kenarda tam.
     *
     * Isik kaynaklari bunu da DELER: delme (destination-out) bundan sonra
     * geliyor, yani mesalenin cevresi vinyetin icinden de acilir. Kural
     * boylece "kenar karanlik" degil, "isigin olmadigi kenar karanlik".
     *
     * Gradyan her karede yeniden kurulmaz - sadece pencere, karanlik ya da
     * fazin rengi degisince (sisde de ayni kalip kullaniliyor). */
    if (karanlik > 0.02) {
      const anahtar = `${W}x${H}|${karanlik.toFixed(3)}|${tr},${tg},${tb}`;
      if (this._vinyetAnahtar !== anahtar) {
        /* Kenar tam kapansin diye: tavandaki karanlikta dis halka 1.0 olur.
         * Merkez saydam kalir, yani ortadaki parlaklik degismez. */
        const g = lc.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30,
                                          W / 2, H / 2, Math.max(W, H) * 0.62);
        g.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0)`);
        g.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, ${(karanlik / DUZ_PERDE_TAVANI).toFixed(3)})`);
        this._vinyetGrad = g; this._vinyetAnahtar = anahtar;
      }
      lc.fillStyle = this._vinyetGrad;
      lc.fillRect(0, 0, W, H);
    }

    lc.globalCompositeOperation = 'destination-out';
    lc.globalAlpha = LIGHT_BAND_ALPHA;
    lc.fillStyle = '#000';

    /* ISIK LISTESI - uc kaynak, tek liste. Once hepsi karanligi deler,
     * sonra ayni liste on yuzleri aydinlatir (_drawLitFaces).
     *
     * a) STATIK HARITA ISIKLARI - sokak mesaleleri, ates cukurlari, isikli
     *    pencereler. Entity degiller: haritanin 'lights' katmanindan gelirler.
     * a2) YILDIRIM ATESLERI (BLOK S3) - kendi listelerinde. Sunucu da ayni
     *    effectiveRadius'u kullaniyor, iki taraf ayni cevabi veriyor.
     * b) ENTITY ISIKLARI - arazi yapilari, istasyonlar, mesaleler.
     *    -8: isik ayaktan degil govdeden ciksin.
     * Ekran disindakiler elenir - maskeyi kirpmak zaten yapiyor ama bosuna
     * isin atmayalim. */
    const hava = this._havaKarisim();
    const isiklar = [];
    const ekranda = (sx, sy, r) => !(sx < -r || sy < -r || sx > W + r || sy > H + r);
    for (const l of this._mapLights()) {
      const r = effectiveRadius(l.radius, l, hava);
      if (r && ekranda(l.x - this.cam.x, l.y - this.cam.y, r)) isiklar.push({ wx: l.x, wy: l.y, r, key: `m${l.id}` });
    }
    for (const f of this.fires) {
      if (timeMs < f.t0 || timeMs >= f.until) continue;
      const r = effectiveRadius(f.r, null, hava);
      if (r && ekranda(f.x - this.cam.x, f.y - this.cam.y, r)) isiklar.push({ wx: f.x, wy: f.y - 8, r, key: `fire${(f.t0 | 0)}` });
    }
    for (const it of list) {
      const taban = this._lightRadiusOf(it);
      if (taban) isiklar.push({ wx: it.wx, wy: it.wy - 8, r: taban, key: `e${it.e.id}` });
    }

    for (const L of isiklar) this._punchLight(lc, L.wx - this.cam.x, L.wy - this.cam.y, L.r, timeMs, L.key);

    // c) ON YUZLER (BLOK W2): isik ondeyse nesne aydinlanir, golge arkasinda
    this._drawLitFaces(lc, list, timeMs);

    lc.globalAlpha = 1;
    lc.globalCompositeOperation = 'source-over';

    // ctx donusumu zaten scale(pixelScale); yumusatma kapali oldugu icin
    // maske komsu-piksel yontemiyle buyur - kenarlar kare kare kalir.
    this.ctx.drawImage(this.lightCanvas, 0, 0);
  }

  /**
   * ON YUZLER (BLOK W2): her sprite, AYAGININ DIBINDEKI zeminin isigini alir.
   *
   * Hafif egik bakista sprite dikey bir tabela, golge ise zemine duser.
   * Cokgen zemini dogru aydinlatiyor; sprite'in kendisi - ayak izinin
   * uzerinde ve arkasinda yukselen govde - ise ekranda arkadaki zeminin
   * golgesine denk geliyordu: onunde mesale yanan agac karanlik bir leke,
   * ev karanlik bir duvardi. Bir ara isin duvar karesinin icinden gecirildi;
   * o da duvarda kare kare kirik golgeler ve aydinlik catilar birakti.
   *
   * DOGRUSU: yuzun isigi = tabaninin hemen onundeki zemin satirinin isigi.
   * O satir zaten SUREKLI (cokgenden geliyor, kare kare degil), butun
   * isiklarin TOPLAMI ve gorunurlugu icinde tasiyor. Yapilan tek sey o bir
   * pikselli seridi sprite'in ustune dikey olarak SURMEK ve sprite'in alfa
   * kanaliyla maskelemek: saydam piksellerden gorunen arkadaki zemin kendi
   * golgesinde kalir. Isik arkadaysa on satir golgede kalir, yuz de.
   *
   * Uc adim (temp tuvalde):
   *   1) taban seridini sprite boyuna gerdir (+ ustte hafif kararma: yuksek
   *      yer isiktan uzak)
   *   2) destination-in ile sprite'in kendisini ciz -> siluet disi silinir
   *   3) maskede sprite'in altini temizle (destination-out), temp'i bas
   *
   * KIMLER: harita yuzleri (wall_stone, cliff_face, cit - shared/tiles.js
   * tileIsFace) ve BUTUN entity'ler - agac, tezgah, yapi, canli, oyuncu.
   * Canli da bir tabeladir: duvarin dibinde duran oyuncunun kafasi, arkadaki
   * duvarin golgesine denk geldi diye kararmasin. Catilar (wall_stone_top,
   * roof_*) yuz degil: dokunulmaz, karanlik kalir.
   *
   * ORNEKLEME GENISLIGI: entity'de ayak izi (carpisma kutusu) genisligi,
   * sprite'a yatay gerdirilir. Agacin tepesi 32 px ama govdesi 10 px: isik
   * arkadaysa govdenin onundeki 10 px golgede, agac butunuyle karanlik.
   * Tepenin ucundaki lekelere bakilsaydi arkadan aydinlanan agacin
   * kenarlari parlardi.
   */
  _drawLitFaces(lc, list, timeMs) {
    if (Data.lights?.shadows === false) return;
    const W = this.lightCanvas.width, H = this.lightCanvas.height;
    const yc = this._faceCtx, sc = this._silCtx;

    /* IKI KATMAN, TEK GECIS. Entity basina ayri tuval + alti bilesim modu
     * degisimi + gradyan kurmak pahaliydi (100 entity'de ~22 ms). Simdi:
     *   yuz katmani   <- her sprite icin taban seridi gerdirilir (+ tepe kararmasi)
     *   siluet katmani <- her sprite oldugu gibi cizilir
     * sonra dort tam-boy islem: yuz &= siluet, maske -= siluet, maske += yuz.
     * Entity basina uc kucuk drawImage kalir. */
    yc.globalCompositeOperation = 'source-over'; yc.globalAlpha = 1; yc.clearRect(0, 0, W, H);
    sc.globalCompositeOperation = 'source-over'; sc.globalAlpha = 1; sc.clearRect(0, 0, W, H);
    const kararma = this._tepeKararmaSeridi();

    /** Taban seridini (satir sy, genislik fw) sprite kutusuna gerdir. */
    const yuz = (sx, sy, w, h, fw) => {
      const satir = Math.round(sy);
      if (satir < 0 || satir >= H) return false;
      const dx = Math.round(sx - w / 2), dy = Math.round(sy - h);
      if (dx + w <= 0 || dx >= W || dy + h <= 0 || dy >= H) return false;
      const kx = Math.max(0, Math.min(W - 1, Math.round(sx - fw / 2)));
      const kw = Math.max(1, Math.min(fw, W - kx));
      yc.globalAlpha = 1;
      yc.drawImage(this.lightCanvas, kx, satir, kw, 1, dx, dy, w, h);
      // Yukari dogru hafif kararma: tepe isiktan uzak
      const ust = Math.min(YUZ_TEPE_KARARMA_TAVAN, h * YUZ_TEPE_KARARMA / 48);
      if (ust > 0.01) { yc.globalAlpha = ust; yc.drawImage(kararma, 0, 0, 1, kararma.height, dx, dy, w, h); }
      return true;
    };

    // a) HARITA YUZLERI - duvar, ucurum, cit dizileri (catilar yuz degil)
    if (this.tilemap) {
      const T = TILE_SIZE;
      for (const r of this.tilemap.faceRuns(this.cam)) {
        const w = r.w * T, h = r.n * T;
        const sx = r.tx * T - this.cam.x + w / 2, sy = (r.ty + 1) * T - this.cam.y;
        if (!yuz(sx, sy, w, h, w)) continue;
        const ox = Math.round(sx - w / 2), oy = Math.round(sy - h);
        for (let i = 0; i < r.w; i++) for (let j = 0; j < r.n; j++) {
          this.tilemap.drawTileTo(sc, r.tx + i, r.ty - j, ox + i * T, oy + (r.n - 1 - j) * T);
        }
      }
    }

    // b) ENTITY'LER - hepsi: golge dusuren de, canli da, oyuncu da
    for (const it of list) {
      const kutu = this._spriteBoxOf(it.e);
      if (!kutu) continue;
      const fw = this.world._collisionBoxOf(it.e)?.w ?? Math.min(kutu.w, 8);
      if (!yuz(it.sx, it.sy, kutu.w, kutu.h, fw)) continue;
      this._drawEntity(sc, it, timeMs);
    }

    // c) Yuz katmanini siluetle kirp, maskede siluetin altini temizle, yuzu bas
    yc.globalAlpha = 1;
    yc.globalCompositeOperation = 'destination-in';
    yc.drawImage(this._silCanvas, 0, 0);
    lc.globalAlpha = 1;
    lc.globalCompositeOperation = 'destination-out';
    lc.drawImage(this._silCanvas, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    lc.drawImage(this._faceCanvas, 0, 0);
  }

  /**
   * Tepe kararmasi seridi: 1 px genis, altta saydam ustte tam, gunun rengiyle.
   * Gunun rengi (tint) degisince yeniden kurulur - her karede degil.
   */
  _tepeKararmaSeridi() {
    const [tr, tg, tb] = this.world.currentTint();
    const anahtar = `${tr},${tg},${tb}`;
    if (this._kararmaAnahtar === anahtar) return this._kararmaCanvas;
    const cv = this._kararmaCanvas || (this._kararmaCanvas = document.createElement('canvas'));
    cv.width = 1; cv.height = 64;
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 64, 0, 0);
    grad.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0)`);
    grad.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, 1)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 1, 64);
    this._kararmaAnahtar = anahtar;
    return cv;
  }

  /** Sprite kutusu {w, h} - alt-orta anchor. Yere dusen esya sayilmaz. */
  _spriteBoxOf(e) {
    const s = (file) => worldSpriteSize(file);
    switch (e.t) {
      case ENTITY.NODE: return s(nodeSpriteFile(Data.nodes[e.k] || {}, e.s));
      case ENTITY.STATION: return s(Data.stations[e.k]?.sprite);
      case ENTITY.BUILD: return s(buildSpriteFile(Data.buildables[e.k] || {}, e.s, e.d === 1));
      case ENTITY.STALL: return s(stallSpriteFile(Data.stallDef, e.f ?? 0));
      case ENTITY.RENTAL: return s(Data.rentSign?.sprite);
      case ENTITY.MOB: return e.s === 'dead' ? mobDeadSize(Data.mobs[e.k]) : mobFrameSize(Data.mobs[e.k]);
      case ENTITY.PLAYER:
      case ENTITY.NPC: return characterFrameSize(e.ly?.[0] || 'base_light');
      default: return null;
    }
  }

  /* ==========================================================================
   * HAVA  (BLOK H)
   *
   * Havayi SUNUCU secer; burasi sadece cizer. Yagmur damlalari saklanmaz -
   * konumlari zamandan ve damla numarasindan HESAPLANIR. Boylece pencere
   * boyutu degisince yeniden kurulacak bir parcacik havuzu olmaz.
   * ========================================================================== */

  _drawWeather(timeMs) {
    const w = this.world;
    const t = this._havaT();
    const yeniDef = Data.weatherTypes[w.weather || 'clear'];
    const eskiDef = t >= 1 ? null : Data.weatherTypes[w.weatherPrev || 'clear'];
    const karisim = this._havaKarisim();

    const ctx = this.ctx;
    const W = this.cam.w, H = this.cam.h;

    /* SIS: dibini birakir, uzagi kapatir. "Gorus dususu" tam olarak budur -
     * ekrani duz gri yapmak degil, ufku almak.
     *
     * Yogunluk KARISIMDAN gelir, yani sis acilirken/kapanirken yumusak
     * gecer. Gradyan her karede yeniden kurulmaz: sadece pencere boyu ya da
     * yogunluk degisince - her kare createRadialGradient cagirmak bosunaydi. */
    const pus = karisim?.fog ?? 0;
    if (pus > 0.002) {
      if (this._pusW !== W || this._pusH !== H || Math.abs((this._pusY ?? -1) - pus) > 0.004) {
        /* Sisin ORTASI DA PUSLU olmali - sadece kenari kapatmak "her yer
         * goruluyor" hissi veriyordu. Merkez temiz kalinca oyuncu cevresini
         * net goruyor ve sis bir cerceve suslemesine donusuyordu.
         *
         * Merkezde puslu ama secilebilir (0.35), yariyolda belirgin (0.72),
         * kenarda tam. Kapanan alan da genisledi: 0.60 -> 0.42. */
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.04,
                                           W / 2, H / 2, Math.max(W, H) * 0.42);
        g.addColorStop(0, `rgba(202, 210, 220, ${pus * 0.35})`);
        g.addColorStop(0.55, `rgba(202, 210, 220, ${pus * 0.72})`);
        g.addColorStop(1, `rgba(202, 210, 220, ${pus})`);
        this._pusGrad = g; this._pusW = W; this._pusH = H; this._pusY = pus;
      }
      ctx.fillStyle = this._pusGrad;
      ctx.fillRect(0, 0, W, H);
    }

    /* YAGIS CAPRAZ GECER: eskisi sonerken yenisi aciliyor. Tek bir "aktif
     * hava" cizilseydi yagmur bitince damlalar pat diye kaybolurdu. */
    this._drawYagis(eskiDef, 1 - t, timeMs);
    this._drawYagis(yeniDef, t, timeMs);

    this._drawBolts();
  }

  /**
   * Yagmur/firtina damlalari. Saklanmaz - konumlari zamandan ve damla
   * numarasindan HESAPLANIR, boylece pencere boyutu degisince yeniden
   * kurulacak bir parcacik havuzu olmaz.
   *
   * @param {object|null} def  hava turu
   * @param {number} guc       0..1 - gecis sirasindaki siddet
   */
  _drawYagis(def, guc, timeMs) {
    if (!def || guc <= 0.01) return;
    if (def.id !== 'rain' && def.id !== 'storm') return;

    const ctx = this.ctx;
    const W = this.cam.w, H = this.cam.h;
    const firtina = def.id === 'storm';
    // Damla SAYISI da siddetle artar: yagmur once seyrek baslar, sonra siklasir
    const adet = Math.round((W * H) / (firtina ? 420 : 900) * guc);
    if (adet < 1) return;
    const hiz = firtina ? 620 : 420;
    const egim = firtina ? 0.45 : 0.28;
    const t = timeMs / 1000;
    const alfa = (firtina ? 0.55 : 0.42) * guc;

    ctx.strokeStyle = firtina ? `rgba(186, 206, 232, ${alfa})` : `rgba(176, 200, 228, ${alfa})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < adet; i++) {
      // Altin oran adimlari: damlalar duzenli bir izgaraya oturmaz
      const x0 = ((i * 0.6180339887) % 1) * W;
      const y0 = ((i * 0.7548776662) % 1) * H;
      const y = (y0 + t * hiz) % H;
      const x = (((x0 - t * hiz * egim) % W) + W) % W;
      const boy = firtina ? 12 : 9;
      ctx.moveTo(x, y);
      ctx.lineTo(x + boy * egim, y + boy);
    }
    ctx.stroke();
  }

  /**
   * YILDIRIM. Sunucu "su noktaya dustu" der; hasar ve agacin yok olmasi
   * orada coktan islendi. Buradaki tek is carpma hissi: kisa bir beyaz
   * parlama ve gokten inen zikzak.
   */
  addBolt(m) {
    const simdi = performance.now();
    this.bolts.push({ x: m.x, y: m.y, t0: simdi, seed: Math.random() * 1000 });
    if (this.bolts.length > 6) this.bolts.shift();
    /* Ates carpmadan biraz SONRA gorunur: once simsek, sonra tutusma. */
    if (m.fire) {
      this.fires.push({ x: m.x, y: m.y, t0: simdi + 180, until: simdi + m.fire.ms, r: m.fire.r });
      if (this.fires.length > 8) this.fires.shift();
    }
    gokGurultusu();
  }

  /**
   * YANAN ATES (BLOK S3). Sureleri dolani atar, kalanlari cizer.
   *
   * Iki kare arasinda gecis yaparak titrer; kare secimi ZAMANDAN
   * hesaplanir, saklanan bir sayac yok. Son saniyede sonuyormus gibi
   * solar ki pat diye kaybolmasin.
   */
  _drawFires(timeMs) {
    if (!this.fires.length) return;
    const ctx = this.ctx;
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      if (timeMs >= f.until) { this.fires.splice(i, 1); continue; }
      if (timeMs < f.t0) continue;
      const kalan = f.until - timeMs;
      ctx.save();
      if (kalan < 900) ctx.globalAlpha = kalan / 900;
      const kare = ((timeMs / 110) | 0) % 2 ? 'wildfire_b' : 'wildfire_a';
      drawWorldSprite(ctx, kare, f.x - this.cam.x, f.y - this.cam.y);
      ctx.restore();
    }
  }

  _drawBolts() {
    if (!this.bolts.length) return;
    const ctx = this.ctx;
    const now = performance.now();
    const W = this.cam.w, H = this.cam.h;

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      const k = (now - b.t0) / 620;
      if (k >= 1) { this.bolts.splice(i, 1); continue; }

      // Ekran carpmasi: aninda parlar, hizla soner
      if (k < 0.30) {
        ctx.fillStyle = `rgba(255, 250, 232, ${0.5 * (1 - k / 0.30)})`;
        ctx.fillRect(0, 0, W, H);
      }

      // Zikzak: gokten agaca
      if (k < 0.20) {
        const hx = b.x - this.cam.x, hy = b.y - this.cam.y;
        ctx.strokeStyle = `rgba(255, 246, 200, ${1 - k / 0.20})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        let x = hx, y = hy;
        for (let s = 0; y > -8; s++) {
          y -= 10 + ((b.seed + s * 37) % 7);
          x += (((b.seed + s * 53) % 11) - 5);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  /**
   * ARAZI SINIRLARI  (BLOK E1)
   *
   * Parseller entity degildir; sunucudan gelen dikdortgen listesidir
   * (world.plots). Cit ve kilit BLOK E2'nin isi - burada sadece sinir ve
   * sahiplik gorunur: bos parsel soluk altin, baskasininki mavi, seninki
   * yesil ve hafif dolgulu.
   */
  _drawPlots(ctx) {
    const list = this.world.plots;
    if (!list?.length) return;
    const benim = this.world.selfCharacterId;
    const cam = this.cam;

    ctx.save();
    ctx.lineWidth = 1;
    for (const p of list) {
      // Kamera disindakini cizme - 200+ parselde tek tek cizmek israf
      if (p.x + p.w < cam.x || p.x > cam.x + cam.w || p.y + p.h < cam.y || p.y > cam.y + cam.h) continue;

      const seninki = benim != null && p.oid === benim;
      const dolu = !!p.oid;
      const x = Math.round(p.x - cam.x) + 0.5;
      const y = Math.round(p.y - cam.y) + 0.5;

      if (seninki) {
        ctx.fillStyle = 'rgba(120, 230, 140, 0.10)';
        ctx.fillRect(x, y, p.w - 1, p.h - 1);
      }
      ctx.strokeStyle = seninki ? 'rgba(140, 240, 160, 0.85)'
        : dolu ? 'rgba(130, 175, 255, 0.45)'
          : 'rgba(226, 186, 76, 0.35)';
      ctx.strokeRect(x, y, p.w - 1, p.h - 1);

      // Kose isaretleri: sinir cizgisi soluk kaldiginda bile parsel okunsun
      const k = 5;
      ctx.beginPath();
      ctx.moveTo(x, y + k); ctx.lineTo(x, y); ctx.lineTo(x + k, y);
      ctx.moveTo(x + p.w - 1 - k, y); ctx.lineTo(x + p.w - 1, y); ctx.lineTo(x + p.w - 1, y + k);
      ctx.moveTo(x, y + p.h - 1 - k); ctx.lineTo(x, y + p.h - 1); ctx.lineTo(x + k, y + p.h - 1);
      ctx.moveTo(x + p.w - 1 - k, y + p.h - 1); ctx.lineTo(x + p.w - 1, y + p.h - 1); ctx.lineTo(x + p.w - 1, y + p.h - 1 - k);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Parselin ust kenarina sahip adi - ekran uzayinda, metin net kalsin. */
  _drawPlotLabels(ctx) {
    const list = this.world.plots;
    if (!list?.length) return;
    const benim = this.world.selfCharacterId;
    const z = this.cssScale;
    const cam = this.cam;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 3;

    for (const p of list) {
      if (p.x + p.w < cam.x || p.x > cam.x + cam.w || p.y + p.h < cam.y || p.y > cam.y + cam.h) continue;
      const seninki = benim != null && p.oid === benim;
      // Bos parsellerin adini her karede yazmiyoruz - 200 parselde yazi cormesi olur.
      if (!p.o && !seninki) continue;

      const sx = (p.x + p.w / 2 - cam.x) * z;
      const sy = (p.y - cam.y) * z - 3;
      const yazi = seninki ? (p.o || 'Senin') + ' - arazin' : p.o;
      ctx.strokeStyle = 'rgba(0,0,0,.85)';
      ctx.strokeText(yazi, sx, sy);
      ctx.fillStyle = seninki ? '#8ce89a' : '#9dc0ff';
      ctx.fillText(yazi, sx, sy);
    }
  }

  /**
   * INSAAT HAYALETI  (BLOK E2)
   *
   * Yerlestirme modunda imlecin altindaki tile'a yari saydam bir onizleme
   * cizer. Yesil = buraya sigar gibi gorunuyor, kirmizi = sigmaz.
   *
   * DIKKAT: buradaki renk bir TAHMINDIR, izin degil. Kurulup kurulamayacagina
   * SUNUCU karar verir; hayalet sadece nisan almani kolaylastirir.
   */
  /**
   * MENZILLI VURUSUN MERMISI (BLOK F).
   * Sunucu "su noktadan su noktaya, su kadar surede bir atis oldu" der; hasar
   * o an zaten islenmistir. Mermi bu yuzden tamamen gorseldir - carpisma da,
   * hedef sorgusu da yoktur. Suresi dolan kendini listeden siler.
   */
  addShot(m) {
    this.shots.push({ ...m, t0: performance.now() });
    if (this.shots.length > 32) this.shots.shift();
  }

  _drawShots(ctx) {
    if (!this.shots.length) return;
    const now = performance.now();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const k = (now - s.t0) / Math.max(1, s.ms);
      if (k >= 1) { this.shots.splice(i, 1); continue; }

      const at = (u) => ({ x: s.x + (s.tx - s.x) * u - this.cam.x, y: s.y + (s.ty - s.y) * u - this.cam.y });
      const uc = at(k);
      const kuyruk = at(Math.max(0, k - 0.14));   // nereden geldigi okunsun

      ctx.strokeStyle = 'rgba(154, 190, 96, .5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(kuyruk.x, kuyruk.y);
      ctx.lineTo(uc.x, uc.y);
      ctx.stroke();

      ctx.fillStyle = '#cfe487';
      ctx.fillRect(Math.round(uc.x) - 1, Math.round(uc.y) - 1, 2, 2);
    }
  }

  _drawGhost(ctx) {
    const g = this.ghost;
    if (!g?.def) return;
    const t = TILE_SIZE;
    const fw = g.def.tiles?.w ?? 1, fh = g.def.tiles?.h ?? 1;
    const px = g.tx * t - this.cam.x;
    const py = g.ty * t - this.cam.y;

    ctx.save();
    ctx.globalAlpha = 0.75;
    // Sprite'in kendisi - ayak noktasi alanin ALT-ORTASI
    drawBuild(ctx, g.def, g.def.kind === 'gate' ? 'open' : 'set',
      px + (fw * t) / 2, py + fh * t);
    ctx.globalAlpha = 1;

    ctx.lineWidth = 1;
    ctx.strokeStyle = g.ok ? 'rgba(140, 240, 160, .95)' : 'rgba(240, 120, 110, .95)';
    ctx.fillStyle = g.ok ? 'rgba(140, 240, 160, .16)' : 'rgba(240, 120, 110, .18)';
    ctx.fillRect(px, py, fw * t, fh * t);
    ctx.strokeRect(Math.round(px) + 0.5, Math.round(py) + 0.5, fw * t - 1, fh * t - 1);
    ctx.restore();
  }

  _drawCollisionDebug(ctx) {
    const map = this.world.map;
    if (!map) return;
    const t = map.tileWidth;
    const x0 = Math.floor(this.cam.x / t), x1 = Math.ceil((this.cam.x + this.cam.w) / t);
    const y0 = Math.floor(this.cam.y / t), y1 = Math.ceil((this.cam.y + this.cam.h) / t);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ff2d2d';
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (map.isSolidTile(tx, ty)) ctx.fillRect(tx * t - this.cam.x, ty * t - this.cam.y, t, t);
      }
    }
    ctx.fillStyle = '#2d7dff';
    for (const b of this.world.collider.blockers.values()) {
      ctx.fillRect(b.x - b.w / 2 - this.cam.x, b.y - b.h - this.cam.y, b.w, b.h);
    }
    ctx.restore();
  }

  /** Isim, can cubugu, hedef cercevesi - ekran uzayinda net metin. */
  _drawLabels(ctx, list, target, local) {
    const z = this.cssScale;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    this._drawPlotLabels(ctx);

    for (const it of list) {
      const e = it.e;
      const sx = it.sx * z, sy = it.sy * z;

      // Hedef vurgusu
      if (target && e.id === target.id) {
        ctx.save();
        ctx.setTransform(this.pixelScale, 0, 0, this.pixelScale, 0, 0);
        drawTargetRing(ctx, it.sx, it.sy, this._spriteHeightOf(e));
        ctx.restore();
      }

      // Mob can cubugu (yaralandiysa)
      if (e.t === ENTITY.MOB && e.s !== 'dead' && e.hp < e.mhp) {
        const w = 26, h = 4;
        const bx = sx - w / 2, by = sy - this._spriteHeightOf(e) * z - 8;
        ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
        ctx.fillStyle = '#3a1414'; ctx.fillRect(bx, by, w, h);
        ctx.fillStyle = '#c94040'; ctx.fillRect(bx, by, w * (e.hp / e.mhp), h);
      }

      // Isim
      let label = null, color = '#f0e6d2';
      if (e.t === ENTITY.PLAYER) { label = e.n; color = it.isSelf ? '#e2ba4c' : '#cfe6ff'; }
      else if (e.t === ENTITY.NPC) { label = e.n; color = '#a8e6a0'; }
      else if (e.t === ENTITY.RENTAL) {
        // Kiralik bina: bos ise dikkat cekmeli, kiraliysa kimin oldugu yazsin
        if (e.s === 'free') { label = 'KIRALIK'; color = '#e2ba4c'; }
        else { label = e.n || 'Kirali'; color = '#9dc0ff'; }
      }
      else if (e.t === ENTITY.STALL) {
        // Pazar standi: bos mu, satici basinda mi, mal sahipsiz mi?
        if (e.s === 'free') { label = 'KIRALIK'; color = '#e2ba4c'; }
        else if (e.s === 'open') { label = e.n || 'Satici'; color = '#8ce89a'; }
        else { label = `${e.n || 'Sahipsiz'} · sahipsiz`; color = '#e89a8c'; }
      }
      if (!label) continue;

      const cell = 16;
      const ly = sy - cell * z - (e.t === ENTITY.MOB ? 14 : 6);
      ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.85)';
      ctx.strokeText(label, sx, ly);
      ctx.fillStyle = color;
      ctx.fillText(label, sx, ly);
    }
  }
}
