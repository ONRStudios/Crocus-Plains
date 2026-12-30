/**
 * server/game/world.js
 * ---------------------------------------------------------------------------
 * DUNYA: sahneleri yukler ve OTORITER TICK DONGUSUNU calistirir.
 *
 * Dongu sabit adimlidir (TICK_RATE). Gecikme birikirse adimlar telafi edilir
 * ama bir tick'te en fazla birkac adim islenir - sunucu bogulmasin diye.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { TICK_MS, SNAPSHOT_EVERY_TICKS } from '../../shared/constants.js';
import { TiledMap } from '../../shared/tiledMap.js';
import { readTilesetDefs } from './tilesetDefs.js';
import { Scene } from './scene.js';
import { executeTravel, validatePortals } from './portals.js';
import { icMekanDogrula } from './icMekan.js';
import { kesfiKaydet } from './explore.js';
import { saveCharacter, saveSkills, saveInventory, saveEquipment } from '../db/repositories.js';

const MAX_CATCHUP_STEPS = 5;

export class World {
  constructor(content, rootDir, config) {
    this.content = content;
    this.rootDir = rootDir;
    this.config = config;
    this.scenes = new Map();
    this.tickCount = 0;
    this.running = false;
    this._acc = 0;
    this._lastAt = 0;
    this._timer = null;
    this.lastSaveAt = Date.now();

    /** Bekleyen sahne gecisleri - tick ORTASINDA degil, SONUNDA islenir. */
    this.travelQueue = [];

    /** Performans olcumu */
    this.perf = { tickMs: 0, worstMs: 0, entities: 0, players: 0 };
  }

  load() {
    for (const def of this.content.sceneList) {
      const abs = path.join(this.rootDir, def.map);
      if (!fs.existsSync(abs)) {
        throw new Error(
          `Harita bulunamadı: ${def.map}\n` +
          `  Önce haritayı üret:  npm run gen:map\n` +
          `  (Harita KOD İLE ÜRETİLMEZ; diskteki Tiled dosyasıdır.)`
        );
      }
      const json = JSON.parse(fs.readFileSync(abs, 'utf8'));
      const map = new TiledMap(json, def.map, {
        tileShadows: this.content.tileShadows,
        tilesetDefs: readTilesetDefs(json, abs),
      });
      this.scenes.set(def.id, new Scene(def, map, this.content, this));
    }
    // Gecitler ancak TUM sahneler yuklendikten sonra dogrulanabilir
    validatePortals(this);
    icMekanDogrula(this);
    return this;
  }

  defaultScene() { return this.scenes.get(this.content.defaultScene().id); }
  scene(id) { return this.scenes.get(id) || this.defaultScene(); }

  playerCount() {
    let n = 0;
    for (const s of this.scenes.values()) n += s.players.size;
    return n;
  }

  /**
   * Ada gore cevrimici oyuncu - BUTUN sahnelerde arar (BLOK U fisiltisi).
   *
   * Buyuk/kucuk harf ayirmaz: "/w ahmet" yazan oyuncu, adi "Ahmet" olan
   * kisiye ulasmali. Isimler zaten benzersiz (characters.name UNIQUE).
   */
  playerByName(ad) {
    const aranan = String(ad ?? '').trim().toLocaleLowerCase('tr');
    if (!aranan) return null;
    for (const s of this.scenes.values()) {
      for (const p of s.players.values()) {
        if (p.name.toLocaleLowerCase('tr') === aranan) return p;
      }
    }
    return null;
  }

  /* ======================================================================
   * DONGU
   * ====================================================================== */

  start() {
    if (this.running) return;
    this.running = true;
    this._lastAt = Date.now();
    const loop = () => {
      if (!this.running) return;
      const now = Date.now();
      let elapsed = now - this._lastAt;
      this._lastAt = now;
      if (elapsed > TICK_MS * 20) elapsed = TICK_MS * 20;   // uzun donmada zamani atla
      this._acc += elapsed;

      let steps = 0;
      while (this._acc >= TICK_MS && steps < MAX_CATCHUP_STEPS) {
        const t0 = performance.now();
        this._step(TICK_MS, Date.now());
        const dt = performance.now() - t0;
        this.perf.tickMs = dt;
        if (dt > this.perf.worstMs) this.perf.worstMs = dt;
        this._acc -= TICK_MS;
        steps++;
      }
      if (steps === MAX_CATCHUP_STEPS) this._acc = 0;       // geride kaldik, birakma

      const delay = Math.max(0, TICK_MS - (Date.now() - now));
      this._timer = setTimeout(loop, delay);
    };
    loop();
    console.log(`[world] tick dongusu basladi (${1000 / TICK_MS} tick/sn)`);
  }

  stop() {
    this.running = false;
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
  }

  /**
   * Bir sahne gecisi talep et. Hemen YAPILMAZ - tick sonuna kuyruklanir.
   * Boylece oyuncu listesi uzerinde donerken liste degistirilmis olmaz.
   * @returns {boolean} siraya girdi mi (ayni tick'te tek gecis; bayginin gecisi degistirilemez)
   */
  queueTravel(player, fromScene, portal, via = 'walk') {
    if (player.down || this.yolda(player)) return false;
    this.travelQueue.push({ player, fromScene, portal, via });
    return true;
  }

  /** Oyuncunun siradaki bir gecisi var mi? */
  yolda(player) { return this.travelQueue.some((t) => t.player === player); }

  /** Siradaki gecisi dusur: bayilma kapinin, arabanin ve tomarin YERINE gecer. */
  yolculukIptal(player) { this.travelQueue = this.travelQueue.filter((t) => t.player !== player); }

  _drainTravel() {
    if (!this.travelQueue.length) return;
    const queue = this.travelQueue;
    this.travelQueue = [];
    for (const t of queue) {
      try { executeTravel(this, t); }
      catch (e) { console.error(`[gecit] hata (${t.player?.name}):`, e); }
      finally { t.player.down = false; }
    }
  }

  _step(dtMs, now) {
    this.tickCount++;

    for (const scene of this.scenes.values()) scene.tick(dtMs, now);

    // Gecisler tick'ten SONRA, snapshot'tan ONCE: oyuncu ayni tick icinde
    // yeni sahnesinin ilk snapshot'ini alsin.
    this._drainTravel();

    if (this.tickCount % SNAPSHOT_EVERY_TICKS === 0) {
      for (const scene of this.scenes.values()) scene.buildAndSendSnapshots(this.tickCount);
    }

    const saveEvery = this.config.save?.intervalMs ?? 30000;
    if (now - this.lastSaveAt >= saveEvery) {
      this.lastSaveAt = now;
      this.saveAll();
    }

    if (this.tickCount % 200 === 0) {
      let ent = 0;
      for (const s of this.scenes.values()) ent += s.entities.size;
      this.perf.entities = ent;
      this.perf.players = this.playerCount();
    }
  }

  /* ======================================================================
   * KAYIT
   * ====================================================================== */

  savePlayer(player, sceneId) {
    try {
      saveCharacter(player.toCharacterRow(sceneId));
      saveSkills(player.characterId, player.skills.toRows());
      saveInventory(player.characterId, player.inventory.slots);
      saveEquipment(player.characterId, player.inventory.equip);
    } catch (e) {
      console.error(`[world] kayit hatasi (${player.name}):`, e.message);
    }
    // Kesif sisi ayri: biri hata verirse oteki yine kaydedilsin
    try { kesfiKaydet(player); }
    catch (e) { console.error(`[world] kesif kaydi hatasi (${player.name}):`, e.message); }
  }

  saveAll() {
    let n = 0;
    for (const scene of this.scenes.values()) {
      for (const p of scene.players.values()) { this.savePlayer(p, scene.id); n++; }
    }
    if (n) console.log(`[world] ${n} karakter kaydedildi`);
  }
}
