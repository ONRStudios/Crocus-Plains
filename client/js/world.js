/**
 * client/js/world.js
 * ---------------------------------------------------------------------------
 * ISTEMCI TARAFI DUNYA DURUMU.
 *
 * Sunucudan gelen DELTA snapshot'lari burada birlestirilir. Istemci hicbir
 * seye karar vermez; sadece gelen durumu saklar, aradaki kareleri
 * INTERPOLASYON ile yumusatir ve carpisma tahmini icin bir kopya tutar.
 * ---------------------------------------------------------------------------
 */
import { INTERP_DELAY_MS, DIRECTIONS, ENTITY, FOG_CELL_TILES, TILE_SIZE } from '/shared/constants.js';
import { decodeFog } from '/shared/fog.js';
import { ambientLight, ambientTint } from '/shared/formulas.js';
import { weatherProgress, blendWeather } from '/shared/light.js';
import { Collider } from '/shared/movement.js';
import { collisionBoxFor, shadowRectsFor } from '/shared/collision.js';
import { istasyonUzakligi, istasyonMenzili } from '/shared/stations.js';
import { TOPRAK, zeminOku } from '/shared/parselZemin.js';
import { Data } from './assets.js';

const BUFFER_MS = 1000;

export class ClientWorld {
  constructor() {
    this.entities = new Map();
    this.map = null;
    this.collider = null;
    this.selfId = null;
    this.sceneId = null;
    this.sceneName = '';
    this.timeOfDay = 0.2;
    this.light = 1;
    this.phase = 'day';
    /** Sahnenin sabit karartma rengi [r,g,b]; yoksa null (gunun rengi). */
    this.tint = null;
    /** Bulundugun sahnenin havasi (BLOK H). Karari SUNUCU verir. */
    this.weather = 'clear';
    /**
     * Hava GECISI. Degisim pat diye olmaz; eski hava bir sure yenisiyle
     * karisir. Ilerlemeyi sunucu paketle yollamaz - "ne zaman degisti"
     * bilgisinden iki taraf ayni t'yi hesaplar (shared/light.js).
     */
    this.weatherPrev = 'clear';
    this.weatherAt = 0;

    /**
     * KESIF SISI (harita paneli).
     * Neyin acildigina SUNUCU karar verir; burasi sadece gelen maskeyi tutar.
     * { w, h, cells: Set<number>, hucre } - hucre hesabi shared/fog.js icinde.
     */
    this.fog = { w: 0, h: 0, cells: new Set() };

    this.serverTimeOffset = 0;      // sunucu saati - yerel saat

    /**
     * ARAZI SINIRLARI (BLOK E1)
     * Parseller entity DEGILDIR - haritanin parcasidir. Snapshot'a girmezler;
     * sahneye girerken bir kere gelir, sahiplik degisince tek satirlik yama
     * ile tazelenir. { k, x, y, w, h, o(sahip adi), oid(sahip id) }
     */
    this.plots = [];
    this.plotSize = null;
  }

  /* ======================================================================
   * KESIF SISI (harita paneli)
   * Neyin acildigina SUNUCU karar verir; burasi sadece maskeyi tutar.
   * ====================================================================== */

  /** Sahneye girerken gelen TAM maske (base64 bit dizisi - shared/fog.js). */
  applyFog(info, sis) {
    if (!info?.w) { this.fog = { w: 0, h: 0, cells: new Set() }; return; }
    this.fog = {
      w: info.w, h: info.h, cells: decodeFog(info.cells, info.w * info.h),
      hucre: sis?.hucre ?? FOG_CELL_TILES,      // hucre boyu (karo) - sahne bilgisinden
    };
  }

  /* ======================================================================
   * GUNUN SAATI - iki sunucu paketi arasini istemci doldurur
   * ====================================================================== */

  /**
   * Saati yerel olarak ilerlet. Sunucu 5 saniyede bir hizalar; arasini
   * doldurmazsak isik ve renk 5 saniyelik basamaklarla atlar.
   */
  tickClock(dtMs) {
    if (!this.dayLengthMs) return;
    this.timeOfDay = (this.timeOfDay + dtMs / this.dayLengthMs) % 1;
  }

  /**
   * O anki parlaklik. Sunucudan gelen deger DOGRUDUR ama 5 saniyede bir
   * gelir; aradaki kareleri faz tablosundan kendimiz hesaplariz. Ic
   * mekanlarda faz islemez - orada sunucunun sabit degeri gecerlidir.
   */
  currentLight() {
    if (this.indoor || !Data.dayPhases?.length) return this.light;
    return ambientLight(this.timeOfDay, Data.dayPhases) * (this.weatherMix()?.lightMult ?? 1);
  }

  /**
   * Gunun KENDI karanligi - currentLight'in hava carpani olmadan hali.
   * Canli dunya (ates bocegi vakti) bunu okur: firtina gunduzu karartir ama
   * gece yapmaz, ates bocegi cikmaz. Ic mekanda ve faz yoksa sunucu degeri.
   */
  ambiyansIsigi() {
    if (this.indoor || !Data.dayPhases?.length) return this.light;
    return ambientLight(this.timeOfDay, Data.dayPhases);
  }

  /** Hava gecisinin ilerlemesi 0..1 (sunucuyla ayni hesap). */
  weatherT() {
    return weatherProgress(Date.now(), this.weatherAt, (Data.weatherTransitionSec ?? 8) * 1000);
  }

  /**
   * O anki hava - gecis ortasindaysak eskisiyle yenisinin karisimi.
   * Sunucu da ayni fonksiyonu ayni t ile cagirir (server/game/scene.js).
   */
  weatherMix() {
    const t = this.weatherT();
    if (t >= 1) return Data.weatherTypes?.[this.weather] || null;
    return blendWeather(Data.weatherTypes?.[this.weatherPrev], Data.weatherTypes?.[this.weather], t);
  }

  /**
   * Karartma katmaninin RENGI. Gece soguk lacivert, safak amber, aksam
   * kizil - parlaklikla AYNI egride kayar (shared/formulas.js).
   */
  currentTint() {
    if (this.tint) return this.tint;                // karanlik ic mekan: sabit renk
    if (!Data.dayPhases?.length) return [10, 16, 40];
    return ambientTint(this.timeOfDay, Data.dayPhases);
  }

  /** Yururken acilan yeni hucreler (delta). */
  revealFog(cells) {
    for (const i of cells || []) this.fog.cells.add(i);
  }

  /** Yeni sahnenin arazileri, haritasi inmeden: o sirada gelen yamalar bu listeye islenir. */
  gelenPlots(info) { this._gelenPlots = { sceneId: info.id, plotSize: info.plotSize || null, plots: [...(info.plots || [])] }; }

  /** Harita indi: bekleyen liste yururluge girer. */
  plotsYerles() {
    this.plots = this._gelenPlots.plots;
    this.plotSize = this._gelenPlots.plotSize;
    this._gelenPlots = null;
  }

  /** Sunucudan gelen arazi listesi ya da tek parsellik yama. */
  applyPlots(m) {
    const gelen = this._gelenPlots;
    if (gelen && gelen.sceneId === m.sceneId) { this._plotsIsle(gelen, m); return; }
    if (m.sceneId && m.sceneId !== this.sceneId) return;    // eski sahnenin paketi
    this._plotsIsle(this, m);
  }

  _plotsIsle(hedef, m) {
    if (m.size) hedef.plotSize = m.size;
    if (Array.isArray(m.patch)) {
      for (const p of m.patch) {
        const i = hedef.plots.findIndex((q) => q.k === p.k);
        if (i >= 0) hedef.plots[i] = p; else hedef.plots.push(p);
      }
      return;
    }
    hedef.plots = m.plots || [];
  }

  /** Bir dunya noktasi hangi parselin icinde? (yoksa null) */
  plotAt(x, y) {
    for (const p of this.plots) {
      if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) return p;
    }
    return null;
  }

  /** Bu noktada sahipli bir arazinin topragi mi var? (cim dosenen kare degil) */
  parselTopragi(x, y) {
    const p = this.plotAt(x, y);
    if (!p?.oid) return false;
    const T = TILE_SIZE;
    return zeminOku(p.z, Math.round(p.w / T), Math.round(p.h / T), Math.floor((x - p.x) / T), Math.floor((y - p.y) / T)) === TOPRAK;
  }

  setMap(map) {
    this.map = map;
    this.collider = new Collider(map);
    // Var olan entity'lerin engellerini yeniden kaydet
    for (const e of this.entities.values()) this._registerBlocker(e);
  }

  /**
   * SAHNE DEGISTIRIRKEN: eski sahnenin entity'lerini tamamen unut.
   * Sunucu yeni sahnenin her seyini "add" olarak bastan gonderecek.
   */
  clearEntities() {
    this.entities.clear();
    this.collider?.clearBlockers();
    this.plots = [];
    this.plotSize = null;
  }

  /** Snapshot entity'sinin data/*.json tanimi. */
  _defOf(e) {
    if (e.t === ENTITY.NODE) return Data.nodes[e.k];
    if (e.t === ENTITY.STATION) return Data.stations[e.k];
    if (e.t === ENTITY.MOB) return Data.mobs[e.k];
    if (e.t === ENTITY.BUILD) return Data.buildables[e.k];
    if (e.t === ENTITY.STALL) return Data.stallDef;
    if (e.t === ENTITY.RENTAL) return Data.rentSign;
    return null;
  }

  /** Carpisma kutusu. KURAL shared/collision.js'te - sunucu da ayni yeri okur. */
  _collisionBoxOf(e) {
    // Kapinin acikligi carpismayi belirler - sunucu da AYNI yeri okur
    return collisionBoxFor(e.t, this._defOf(e), { dead: e.s === 'dead', open: e.s === 'open' });
  }

  /** Engeli guncel konuma tasir; artik engel degilse tamamen kaldirir. */
  _registerBlocker(e) {
    if (!this.collider) return;
    const box = this._collisionBoxOf(e);
    /* opaque: golge dusurur mu, shadow: TAM OLARAK NEREDE keser (BLOK W/W4).
     * Kural shared/collision.js - sunucu da ayni yeri okuyor (scene.js). */
    const golge = shadowRectsFor(e.t, this._defOf(e), { dead: e.s === 'dead', open: e.s === 'open' });
    if (box || golge) {
      this.collider.addBlocker(e.id, {
        x: e.x, y: e.y, w: box?.w ?? 0, h: box?.h ?? 0,
        opaque: !!golge, shadow: golge,
        canli: e.t === ENTITY.MOB,       // canavarin icinde kalan yurur (shared/movement.js), sunucu da boyle isaretler
      });
    } else this.collider.removeBlocker(e.id);
  }

  /* ======================================================================
   * SNAPSHOT BIRLESTIRME
   * ====================================================================== */

  applySnapshot({ add = [], upd = [], del = [] }) {
    const now = performance.now();

    for (const s of add) {
      const e = {
        ...s,
        buf: [{ t: now, x: s.x, y: s.y }],
        rx: s.x, ry: s.y,          // cizim konumu (interpolasyonlu)
        animOffset: (s.id * 137) % 600,
      };
      this.entities.set(e.id, e);
      this._registerBlocker(e);
    }

    for (const d of upd) {
      const e = this.entities.get(d.id);
      if (!e) continue;
      const moved = (d.x !== undefined && d.x !== e.x) || (d.y !== undefined && d.y !== e.y);
      // Durum degisimi de engeli etkiler: olen mob artik yol kesmez,
      // tukenmis node hala keser. Sadece "moved" bakmak yetmez.
      const stateChanged = d.s !== undefined && d.s !== e.s;
      Object.assign(e, d);
      if (moved) {
        e.buf.push({ t: now, x: e.x, y: e.y });
        while (e.buf.length > 2 && now - e.buf[0].t > BUFFER_MS) e.buf.shift();
      }
      if (moved || stateChanged) this._registerBlocker(e);
    }

    for (const id of del) {
      if (this.collider) this.collider.removeBlocker(id);
      this.entities.delete(id);
    }
  }

  /** Kayitli entity'leri INTERP_DELAY_MS geriden oynatarak yumusat. */
  interpolate() {
    const renderTime = performance.now() - INTERP_DELAY_MS;
    for (const e of this.entities.values()) {
      if (e.id === this.selfId) continue;          // kendimiz tahminle ciziliyor
      const buf = e.buf;
      if (buf.length === 1) { e.rx = buf[0].x; e.ry = buf[0].y; continue; }

      let a = buf[0], b = buf[buf.length - 1];
      for (let i = 0; i < buf.length - 1; i++) {
        if (buf[i].t <= renderTime && buf[i + 1].t >= renderTime) { a = buf[i]; b = buf[i + 1]; break; }
      }
      if (renderTime >= b.t) { e.rx = b.x; e.ry = b.y; continue; }
      const span = b.t - a.t;
      const k = span > 0 ? (renderTime - a.t) / span : 1;
      e.rx = a.x + (b.x - a.x) * k;
      e.ry = a.y + (b.y - a.y) * k;
    }
  }

  /* ======================================================================
   * SORGULAR
   * ====================================================================== */

  self() { return this.entities.get(this.selfId) || null; }

  /** Etkilesime girilebilecek en yakin entity (oyuncu/dusen esya haric). */
  nearestInteractable(x, y, maxDist = 34) {
    let best = null, bestD = maxDist;
    for (const e of this.entities.values()) {
      if (e.id === this.selfId) continue;
      if (e.t === ENTITY.PLAYER) continue;
      if (e.t === ENTITY.NODE && e.s === 'empty') continue;
      /**
       * CANLI YARATIK ETKILESIM HEDEFI DEGILDIR (BLOK T1).
       *
       * Saldiri BOSLUK tusunun isi. Canli yaratik burada kalinca E onu
       * hedefliyor, HUD "E ile ..." diye soz veriyor ve sunucu bunu
       * saldiriya ceviriyordu - yani saldirinin iki tusu vardi.
       *
       * Olu yaratik UZERINDE GANIMET VARSA hedeftir: 'l' bayragi lesin
       * dolu oldugunu soyler (server entities.js). Bos lese E'ye basmak
       * hicbir sey yapmazdi, o yuzden o eleniyor.
       */
      if (e.t === ENTITY.MOB && (e.s !== 'dead' || !e.l)) continue;
      /* ETKILESMEYEN YAPI HEDEF DEGILDIR. Cit ve mesale direginde yapacak
       * bir sey yok; ustlerinde "E" rozeti cikmasi oyuncuya olmayan bir
       * sey vaat ederdi. Karar VERIDE (data/buildables.json -> interact),
       * kodda "kind barrier ise" diye varsayilmiyor. */
      if (e.t === ENTITY.BUILD && !Data.buildables[e.k]?.interact) continue;
      const d = this.hedefUzakligi(x, y, e);
      if (e.t === ENTITY.STATION && d > istasyonMenzili(Data.stations[e.k], maxDist)) continue;
      if (d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  /** E hedefinin uzakligi: ayak noktasina; istasyonda sunucuyla ortak kural (shared/stations.js). */
  hedefUzakligi(x, y, e) {
    return e.t === ENTITY.STATION ? istasyonUzakligi(x, y, e.rx, e.ry, Data.stations[e.k]) : Math.hypot(x - e.rx, y - e.ry);
  }

  /** En yakin canli mob (saldiri icin). olur(e): yalniz bunu gecenler. */
  nearestMob(x, y, maxDist = 40, olur = null) {
    let best = null, bestD = maxDist;
    for (const e of this.entities.values()) {
      if (e.t !== ENTITY.MOB || e.s === 'dead') continue;
      const d = Math.hypot(x - e.rx, y - e.ry);
      if (d < bestD && (!olur || olur(e))) { best = e; bestD = d; }
    }
    return best;
  }

  /** Bir entity icin ekranda gosterilecek ad. */
  displayName(e) {
    switch (e.t) {
      case ENTITY.PLAYER: return e.n;
      case ENTITY.NPC: return e.n;
      case ENTITY.NODE: return Data.nodes[e.k]?.name ?? e.k;
      case ENTITY.MOB: return Data.mobs[e.k]?.name ?? e.k;
      // Duraklarin kendi adi var ("Bati Kapisi"); sunucu yalniz tanimdakinden farkliysa yollar
      case ENTITY.STATION: return e.n || (Data.stations[e.k]?.name ?? e.k);
      case ENTITY.BUILD: return Data.buildables[e.k]?.name ?? e.k;
      case ENTITY.STALL: return Data.stallDef?.name ?? 'Pazar Standı';
      case ENTITY.RENTAL: return e.n || (Data.rentSign?.name ?? 'Kiralık');
      case ENTITY.DROP: return `${Data.items[e.it]?.name ?? e.it} x${e.q}`;
      default: return '';
    }
  }

  facingName(e) { return DIRECTIONS[e.f ?? 0] || 'down'; }
}
