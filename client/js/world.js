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
import { INTERP_DELAY_MS, DIRECTIONS, ENTITY } from '/shared/constants.js';
import { decodeFog } from '/shared/fog.js';
import { Collider } from '/shared/movement.js';
import { collisionBoxFor } from '/shared/collision.js';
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
    /** Bulundugun sahnenin havasi (BLOK H). Karari SUNUCU verir. */
    this.weather = 'clear';

    /**
     * KESIF SISI (harita paneli).
     * Neyin acildigina SUNUCU karar verir; burasi sadece gelen maskeyi tutar.
     * { w, h, cells: Set<number> } - hucre hesabi shared/fog.js icinde.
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
  applyFog(info) {
    if (!info?.w) { this.fog = { w: 0, h: 0, cells: new Set() }; return; }
    this.fog = { w: info.w, h: info.h, cells: decodeFog(info.cells, info.w * info.h) };
  }

  /** Yururken acilan yeni hucreler (delta). */
  revealFog(cells) {
    for (const i of cells || []) this.fog.cells.add(i);
  }

  /** Sunucudan gelen arazi listesi ya da tek parsellik yama. */
  applyPlots(m) {
    if (m.sceneId && m.sceneId !== this.sceneId) return;    // eski sahnenin paketi
    if (m.size) this.plotSize = m.size;
    if (Array.isArray(m.patch)) {
      for (const p of m.patch) {
        const i = this.plots.findIndex((q) => q.k === p.k);
        if (i >= 0) this.plots[i] = p; else this.plots.push(p);
      }
      return;
    }
    this.plots = m.plots || [];
  }

  /** Bir dunya noktasi hangi parselin icinde? (yoksa null) */
  plotAt(x, y) {
    for (const p of this.plots) {
      if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) return p;
    }
    return null;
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
    if (box) this.collider.addBlocker(e.id, { x: e.x, y: e.y, w: box.w, h: box.h });
    else this.collider.removeBlocker(e.id);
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
      if (e.t === ENTITY.MOB && e.s === 'dead') continue;
      const d = Math.hypot(x - e.rx, y - e.ry);
      if (d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  /** En yakin canli mob (saldiri icin). */
  nearestMob(x, y, maxDist = 40) {
    let best = null, bestD = maxDist;
    for (const e of this.entities.values()) {
      if (e.t !== ENTITY.MOB || e.s === 'dead') continue;
      const d = Math.hypot(x - e.rx, y - e.ry);
      if (d < bestD) { best = e; bestD = d; }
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
      case ENTITY.STATION: return Data.stations[e.k]?.name ?? e.k;
      case ENTITY.BUILD: return Data.buildables[e.k]?.name ?? e.k;
      case ENTITY.STALL: return Data.stallDef?.name ?? 'Pazar Standi';
      case ENTITY.RENTAL: return e.n || (Data.rentSign?.name ?? 'Kiralik');
      case ENTITY.DROP: return `${Data.items[e.it]?.name ?? e.it} x${e.q}`;
      default: return '';
    }
  }

  facingName(e) { return DIRECTIONS[e.f ?? 0] || 'down'; }
}
