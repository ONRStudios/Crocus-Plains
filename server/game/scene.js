/**
 * server/game/scene.js
 * ---------------------------------------------------------------------------
 * BIR SAHNENIN SIMULASYONU.
 *
 * - Her sahne AYRI simule edilir.
 * - Sahne icinde CHUNK bazli ilgi alani (AoI): oyuncu sadece kendi chunk'i +
 *   komsularindaki entity guncellemelerini alir.
 * - Snapshot'lar DELTA'dir: bir onceki duruma gore degisen alanlar gonderilir.
 * - Istemciden gelen HICBIR sonuc kabul edilmez; sadece tus durumu (input).
 * ---------------------------------------------------------------------------
 */
import {
  CHUNK_PX, AOI_CHUNK_RADIUS, TICK_MS, MAX_INPUTS_PER_TICK, MAX_INPUT_DT_MS,
  PLAYER_SPEED, PLAYER_RUN_MULT, PLAYER_HITBOX, RUN_STAMINA_PER_SEC, STAMINA_REGEN_PER_SEC,
  HUNGER_DRAIN_PER_MIN, STARVING_HP_LOSS_PER_MIN, PICKUP_RANGE, DAY_PHASES, ENTITY,
} from '../../shared/constants.js';
import { Collider, applyInput, footRect, dist, findFreeSpot } from '../../shared/movement.js';
import { collisionBoxFor } from '../../shared/collision.js';
import { moveSpeed, ambientLight, dayPhase, attackDamage } from '../../shared/formulas.js';
import { S2C, msg } from '../../shared/protocol.js';
import { ResourceNode, Mob, Npc, Station, Drop } from './entities.js';
import { collectSpawns } from './spawns.js';
import { checkWalkPortals } from './portals.js';
import { tickEffects } from './effects.js';
import { faintPenalty } from './economy.js';
import { tickStalls } from './market.js';
import { tickRentals } from './rentals.js';

const chunkKey = (x, y) => `${Math.floor(x / CHUNK_PX)},${Math.floor(y / CHUNK_PX)}`;

export class Scene {
  constructor(def, map, content, world = null) {
    this.id = def.id;
    this.def = def;
    this.map = map;
    this.content = content;
    /** Sahneler arasi gecis icin World'e geri referans (bkz. portals.js). */
    this.world = world;
    this.collider = new Collider(map);

    this.entities = new Map();      // id -> entity
    this.players = new Map();       // id -> Player
    this.chunks = new Map();        // "cx,cy" -> Set<entity>

    /** Gun ilerlemesi 0..1 (0 = safak). */
    this.timeOfDay = 0.15;
    this.dayLengthMs = (def.dayLengthMin ?? 48) * 60000;
    this.lastTimeBroadcast = 0;

    this.startPoint = this._resolveStartPoint();
    this._spawnFromMap();

    const gates = map.portals.length ? `, ${map.portals.length} gecit` : '';
    console.log(`[scene:${this.id}] ${map.width}x${map.height} tile, ${this.entities.size} entity${gates}, baslangic (${this.startPoint.x | 0}, ${this.startPoint.y | 0})`);
  }

  /* ======================================================================
   * KURULUM
   * ====================================================================== */

  _resolveStartPoint() {
    const z = this.map.findZone('player_start');
    if (z) return { x: z.x, y: z.y };
    return { x: this.map.pixelWidth / 2, y: this.map.pixelHeight / 2 };
  }

  _spawnFromMap() {
    const list = collectSpawns(this.id, this.map, this.content);
    for (const s of list) {
      const { type, def } = s.entry;
      let e = null;
      if (type === 'node') e = new ResourceNode(def, s.x, s.y);
      else if (type === 'mob') e = new Mob(def, s.x, s.y);
      else if (type === 'npc') e = new Npc(def, s.x, s.y);
      else if (type === 'station') e = new Station(def, s.x, s.y, s.props);
      if (e) this.addEntity(e);
    }
  }

  /* ======================================================================
   * ENTITY YONETIMI + CHUNK INDEKSI
   * ====================================================================== */

  addEntity(e) {
    this.entities.set(e.id, e);
    this._indexChunk(e);
    if (e.type === ENTITY.PLAYER) this.players.set(e.id, e);
    this.refreshBlocker(e);
    return e;
  }

  /**
   * Engeli guncel konuma tasir; artik kati degilse kaldirir.
   * KURAL shared/collision.js'te - istemci de ayni yeri okur, ikisi sapamaz.
   */
  refreshBlocker(e) {
    const box = collisionBoxFor(e.type, e.def, {
      dead: e.isAlive ? !e.isAlive() : false,
      open: e.open === true,          // kapi acikssa kati degil (BLOK E2)
    });
    if (box) this.collider.addBlocker(e.id, { x: e.x, y: e.y, w: box.w, h: box.h });
    else this.collider.removeBlocker(e.id);
  }

  removeEntity(e) {
    if (!this.entities.has(e.id)) return;
    this.entities.delete(e.id);
    this.players.delete(e.id);
    this.collider.removeBlocker(e.id);
    const set = this.chunks.get(e.chunkKey);
    if (set) { set.delete(e); if (!set.size) this.chunks.delete(e.chunkKey); }
    // Artik hicbir chunk indeksinde degil. Bunu SIFIRLAMAK sart: entity baska
    // bir sahneye tasinirsa (gecit) _indexChunk ayni anahtari gorup "zaten
    // dogru yerdesin" diye erken cikar ve entity hicbir yere kaydolmaz.
    e.chunkKey = null;
    e.removed = true;
  }

  _indexChunk(e) {
    const key = chunkKey(e.x, e.y);
    if (key === e.chunkKey) return;
    if (e.chunkKey) {
      const old = this.chunks.get(e.chunkKey);
      if (old) { old.delete(e); if (!old.size) this.chunks.delete(e.chunkKey); }
    }
    let set = this.chunks.get(key);
    if (!set) { set = new Set(); this.chunks.set(key, set); }
    set.add(e);
    e.chunkKey = key;
  }

  visibleChunkKeys(x, y) {
    const cx = Math.floor(x / CHUNK_PX), cy = Math.floor(y / CHUNK_PX);
    const keys = [];
    for (let dy = -AOI_CHUNK_RADIUS; dy <= AOI_CHUNK_RADIUS; dy++) {
      for (let dx = -AOI_CHUNK_RADIUS; dx <= AOI_CHUNK_RADIUS; dx++) keys.push(`${cx + dx},${cy + dy}`);
    }
    return keys;
  }

  entitiesNear(x, y, radius) {
    const out = [];
    for (const key of this.visibleChunkKeys(x, y)) {
      const set = this.chunks.get(key);
      if (!set) continue;
      for (const e of set) if (dist(x, y, e.x, e.y) <= radius) out.push(e);
    }
    return out;
  }

  /* ======================================================================
   * OYUNCU GIRIS / CIKIS
   * ====================================================================== */

  addPlayer(player) {
    const spot = findFreeSpot(player.x, player.y, PLAYER_HITBOX, this.collider);
    player.x = spot.x; player.y = spot.y;
    this.addEntity(player);
    return player;
  }

  removePlayer(player) {
    // DIKKAT: burada diger oyuncularin "known" listesinden SILME.
    // Silinen entity'nin gittigi haberi (snapshot "del" listesi) tam da o
    // listeden hesaplanir: known'da olup artik gorunmeyen = silindi. Onceden
    // silersen haber hic gitmez ve entity istemcide HAYALET olarak kalir.
    // removeEntity onu chunk indeksinden dusurmesi yeterli.
    this.removeEntity(player);
  }

  broadcast(type, payload, exceptId = null) {
    const packet = msg(type, payload);
    for (const p of this.players.values()) {
      if (p.id === exceptId) continue;
      p.session.sendRaw(packet);
    }
  }

  /** Sadece belirli bir noktayi gorenlere yolla. */
  broadcastNear(x, y, type, payload) {
    const keys = new Set(this.visibleChunkKeys(x, y));
    const packet = msg(type, payload);
    for (const p of this.players.values()) {
      if (keys.has(chunkKey(p.x, p.y))) p.session.sendRaw(packet);
    }
  }

  /* ======================================================================
   * TICK
   * ====================================================================== */

  tick(dtMs, now) {
    this._tickTime(dtMs, now);
    for (const p of this.players.values()) this._tickPlayer(p, dtMs, now);
    this._tickNodes(now);
    this._tickMobs(dtMs, now);
    this._tickDrops(now);
    // Pazar: kiraci tezgahin basinda mi, kira doldu mu? (BLOK E3)
    tickStalls(this, now);
    // Kiralik bina: kira odenmediyse yeniden kiraya cikar (BLOK E4)
    tickRentals(this.world, this, now);
  }

  _tickTime(dtMs, now) {
    this.timeOfDay = (this.timeOfDay + dtMs / this.dayLengthMs) % 1;
    if (now - this.lastTimeBroadcast > 5000) {
      this.lastTimeBroadcast = now;
      const phase = dayPhase(this.timeOfDay, DAY_PHASES);
      this.broadcast(S2C.TIME, {
        tod: Math.round(this.timeOfDay * 1000) / 1000,
        phase: phase.id,
        light: Math.round(this.currentLight() * 100) / 100,
      });
    }
  }

  isNight() { return dayPhase(this.timeOfDay, DAY_PHASES).id === 'night'; }

  /* --- Oyuncu -------------------------------------------------------- */

  _tickPlayer(p, dtMs, now) {
    // Once etkiler: suresi dolan buff'lar dusmeli, aclik esigi degistiyse
    // cezasi bu tick'in hareketine ve toplamasina yansimali.
    tickEffects(p, this.content, now);
    this._processInputs(p, dtMs);
    this._tickSurvival(p, dtMs);
    this._tickAction(p, now);
    this._autoPickup(p);
    this._indexChunk(p);
    // Yuruyerek gecilen gecitler (biyom kenari, sehir kapisi). Gecisin kendisi
    // burada YAPILMAZ; kuyruga girer, World tick sonunda bosaltir.
    checkWalkPortals(this, p, now);
  }

  _processInputs(p, dtMs) {
    // Sahne gecisinden hemen sonra: istemci SCENE_CHANGE'i gormeden once yola
    // cikmis tuslar yeni sahnede uygulanmasin, yoksa varis noktasindan kayar.
    if (Date.now() < p.inputBlockedUntil) {
      p.inputQueue.length = 0;
      p.moving = false;
      return;
    }

    // ANTI-CHEAT: birikmis input kuyrugu makul degilse at (hiz hilesi girisimi)
    if (p.inputQueue.length > 30) p.inputQueue.length = 0;

    let processed = 0;
    let movedThisTick = false;

    while (p.inputQueue.length && processed < MAX_INPUTS_PER_TICK) {
      const inp = p.inputQueue.shift();
      processed++;

      // ANTI-CHEAT: dt istemciden gelir ama SUNUCU kirpar
      const dtSec = Math.min(Math.max(inp.dt ?? TICK_MS, 0), MAX_INPUT_DT_MS) / 1000;

      // Hiz: ekipman + AKTIF ETKILER (ac oyuncu yavaslar - BLOK C)
      const stats = p.cachedStats;
      let speed = moveSpeed(PLAYER_SPEED, stats.moveSpeed, p.inventory.weight(), p.inventory.maxWeight());

      const wantsRun = !!inp.run && p.stamina > 1;
      if (wantsRun) {
        speed *= PLAYER_RUN_MULT;
        p.stamina = Math.max(0, p.stamina - RUN_STAMINA_PER_SEC * dtSec);
      }

      applyInput(p, inp, dtSec, speed, PLAYER_HITBOX, this.collider, p.id);
      p.lastSeq = inp.seq | 0;
      if (p.moving) movedThisTick = true;
    }

    if (!p.inputQueue.length && !movedThisTick) p.moving = false;

    // Hareket eden oyuncunun devam eden isi iptal olur (toplama/uretim)
    if (movedThisTick && p.action) this.cancelAction(p, 'moved');
  }

  _tickSurvival(p, dtMs) {
    const dtMin = dtMs / 60000;
    p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN_PER_MIN * dtMin);
    if (p.hunger <= 0) {
      p.hp = Math.max(1, p.hp - STARVING_HP_LOSS_PER_MIN * dtMin);
    }
    if (!p.moving) {
      p.stamina = Math.min(p.maxStamina, p.stamina + STAMINA_REGEN_PER_SEC * (dtMs / 1000));
    }
  }

  _tickAction(p, now) {
    const a = p.action;
    if (!a) return;
    if (now < a.endsAt) return;
    // Is bitti -> tamamlanmasini actions.js yapar (geri cagri)
    a.onComplete?.(this, p, a);
  }

  cancelAction(p, reason = 'cancel') {
    if (!p.action) return;
    const a = p.action;
    const target = this.entities.get(a.targetId);
    if (target instanceof ResourceNode && target.gatheredBy === p.id) target.gatheredBy = null;

    // ANTI-DUPE karsiligi: uretim iptal edilirse malzemeler GERI VERILIR.
    if (a.kind === 'craft' && Array.isArray(a.refund)) {
      for (const i of a.refund) p.inventory.add(i.item, i.qty);
      p.dirtyInventory = true;
      // Istasyon ucreti de geri (BLOK D) - iptal ceza degil
      if (a.refundCoins > 0) p.coins += a.refundCoins;
    }

    p.action = null;
    p.session.send(S2C.PROGRESS, { active: false, reason });
  }

  _autoPickup(p) {
    for (const e of this.entitiesNear(p.x, p.y, PICKUP_RANGE)) {
      if (e.type !== ENTITY.DROP) continue;
      const now = Date.now();
      if (now < (e.pickupAfter || 0)) continue;
      if (e.ownerCharId && e.ownerCharId !== p.characterId && now < e.protectedUntil) continue;
      const left = p.inventory.add(e.item, e.qty);
      const taken = e.qty - left;
      if (taken <= 0) continue;
      e.qty = left;
      p.dirtyInventory = true;
      p.session.send(S2C.TOAST, { text: `+${taken} ${this.content.item(e.item)?.name ?? e.item}`, kind: 'loot' });
      if (e.qty <= 0) this.removeEntity(e);
    }
  }

  /* --- Node'lar ------------------------------------------------------ */

  _tickNodes(now) {
    for (const e of this.entities.values()) {
      if (e instanceof ResourceNode) e.tryRespawn(now);
    }
  }

  /* --- Mob AI -------------------------------------------------------- */

  _tickMobs(dtMs, now) {
    const night = this.isNight();
    const dtSec = dtMs / 1000;

    for (const e of this.entities.values()) {
      if (!(e instanceof Mob)) continue;

      // Olu -> yeniden dogma sayaci
      if (!e.isAlive()) {
        if (now >= e.deadUntil) {
          e.hp = e.maxHp;
          e.x = e.homeX; e.y = e.homeY;
          e.ai = 'idle';
          e.targetId = null;
          this._indexChunk(e);
          // Yeniden dogan mob tekrar KATI olur - ve engeli ANA KONUMUNA
          // tasinir. Bu satir olmazsa engel oldugu yerde asili kalir:
          // _moveEntityToward ancak mob YURUDUGUNDE engeli tazeliyor.
          this.refreshBlocker(e);
        }
        continue;
      }

      const buff = night && e.def.nightBuff ? e.def.nightBuff : null;
      const hostile = buff?.hostile ?? e.def.hostile;
      const aggroRange = buff?.aggroRange ?? e.def.aggroRange ?? 0;

      // Dusunme araligi
      if (now >= e.nextThinkAt) {
        e.nextThinkAt = now + 400 + Math.random() * 300;

        let target = e.targetId ? this.entities.get(e.targetId) : null;
        if (target && (target.removed || dist(e.x, e.y, target.x, target.y) > aggroRange * 2.2)) target = null;

        if (!target && (hostile || e.lastHitBy)) {
          // En yakin oyuncuyu ara
          let best = null, bestD = aggroRange;
          for (const p of this.players.values()) {
            const d = dist(e.x, e.y, p.x, p.y);
            if (d < bestD) { best = p; bestD = d; }
          }
          if (e.lastHitBy) {
            const attacker = this.entities.get(e.lastHitBy);
            if (attacker && dist(e.x, e.y, attacker.x, attacker.y) < 180) best = attacker;
          }
          target = best;
        }

        if (target) {
          e.targetId = target.id;
          e.ai = 'chase';
        } else {
          e.targetId = null;
          if (Math.random() < 0.55) {
            const r = e.def.wanderRadius ?? 48;
            e.wanderTarget = {
              x: e.homeX + (Math.random() * 2 - 1) * r,
              y: e.homeY + (Math.random() * 2 - 1) * r,
            };
            e.ai = 'wander';
          } else {
            e.wanderTarget = null;
            e.ai = 'idle';
          }
        }
      }

      // Hareket
      let tx = null, ty = null;
      if (e.ai === 'chase' && e.targetId) {
        const t = this.entities.get(e.targetId);
        if (t) { tx = t.x; ty = t.y; }
      } else if (e.ai === 'wander' && e.wanderTarget) {
        tx = e.wanderTarget.x; ty = e.wanderTarget.y;
      }

      if (tx !== null) {
        const d = dist(e.x, e.y, tx, ty);
        const stopAt = e.ai === 'chase' ? 14 : 4;
        if (d > stopAt) {
          this._moveEntityToward(e, tx, ty, dtSec, e.speed);
        } else {
          e.moving = false;
          if (e.ai === 'chase' && now >= e.attackReadyAt) {
            this._mobAttack(e, now, buff);
          }
        }
      } else {
        e.moving = false;
      }

      this._indexChunk(e);
    }
  }

  _moveEntityToward(e, tx, ty, dtSec, speed) {
    const dx = tx - e.x, dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    const input = {
      right: dx / len > 0.25, left: dx / len < -0.25,
      down: dy / len > 0.25, up: dy / len < -0.25,
    };
    const box = e.def.collision || { w: 8, h: 6 };
    applyInput(e, input, dtSec, speed, box, this.collider, e.id);
    this.refreshBlocker(e);
  }

  _mobAttack(mob, now, buff) {
    const target = this.entities.get(mob.targetId);
    if (!target || target.type !== ENTITY.PLAYER) return;
    if (dist(mob.x, mob.y, target.x, target.y) > 22) return;

    const dmg = Math.max(1, Math.round((mob.def.damage || 1) * (buff?.damage ?? 1)));
    // Zirh: ekipman + aktif etkiler (BLOK C)
    const applied = attackDamage(dmg, 1, target.cachedStats.armor);
    target.hp = Math.max(0, target.hp - applied);
    mob.attackReadyAt = now + (mob.def.attackMs || 1200);

    target.session.send(S2C.TOAST, { text: `-${applied} can (${mob.def.name})`, kind: 'damage' });

    if (target.hp <= 0) this._playerDown(target);
  }

  _playerDown(p) {
    // Olum yok - "bayilma": kasabaya donersin, biraz aclik kaybi. Sert ama tatli.
    p.hp = Math.round(p.maxHp * 0.4);
    p.hunger = Math.max(0, p.hunger - 15);
    p.x = this.startPoint.x; p.y = this.startPoint.y;
    this.cancelAction(p, 'down');
    this._indexChunk(p);
    p.session.send(S2C.TOAST, { text: `Bayildin. ${this.def.name} baslangicinda kendine geldin.`, kind: 'down' });
    // BLOK D/F - bayilmanin bedeli: cuzdandan bir miktar + aletin yipranmasi.
    // Esya DUSMEZ; oran data/economy.json icinde.
    faintPenalty(this.content, p);
  }

  /* --- Yere dusen esya ----------------------------------------------- */

  _tickDrops(now) {
    for (const e of this.entities.values()) {
      if (e.type === ENTITY.DROP && now >= e.expiresAt) this.removeEntity(e);
    }
  }

  /**
   * @param pickupDelayMs oyuncunun kendi biraktigi esyayi hemen geri
   *        toplamamasi icin bekleme (varsayilan 0 = aninda toplanabilir)
   */
  spawnDrop(itemId, qty, x, y, ownerCharId = null, pickupDelayMs = 0) {
    const spot = findFreeSpot(x, y, { w: 6, h: 4 }, this.collider, 48);
    const drop = new Drop(itemId, qty, spot.x, spot.y, ownerCharId);
    drop.pickupAfter = Date.now() + pickupDelayMs;
    return this.addEntity(drop);
  }

  /* ======================================================================
   * SNAPSHOT (DELTA + AoI)
   * ====================================================================== */

  buildAndSendSnapshots(tick) {
    // 1) Her entity icin guncel ag durumu ve bir oncekine gore fark
    const cur = new Map();
    const delta = new Map();
    for (const e of this.entities.values()) {
      const s = e.netState();
      cur.set(e.id, s);
      const last = e._last;
      if (!last) { delta.set(e.id, null); continue; }
      let d = null;
      for (const k of Object.keys(s)) {
        const a = s[k], b = last[k];
        const same = Array.isArray(a) && Array.isArray(b)
          ? a.length === b.length && a.every((v, i) => v === b[i])
          : a === b;
        if (!same) { (d ||= { id: e.id }); d[k] = a; }
      }
      delta.set(e.id, d);
    }

    // 2) Her oyuncuya kendi ilgi alanina gore paket
    for (const p of this.players.values()) {
      const visibleKeys = this.visibleChunkKeys(p.x, p.y);
      const visible = new Set();
      const add = [], upd = [];

      for (const key of visibleKeys) {
        const set = this.chunks.get(key);
        if (!set) continue;
        for (const e of set) {
          visible.add(e.id);
          if (!p.known.has(e.id)) add.push(cur.get(e.id));
          else { const d = delta.get(e.id); if (d) upd.push(d); }
        }
      }

      const del = [];
      for (const id of p.known) if (!visible.has(id)) del.push(id);

      p.known = visible;

      if (add.length || upd.length || del.length) {
        p.session.send(S2C.SNAPSHOT, { tick, add, upd, del });
      }

      // Sadece bu oyuncuya ozel durum (uzlastirma icin her snapshot'ta)
      p.session.send(S2C.SELF, p.selfState());

      // Envanter/ugras degistiyse UST SINIRLAR da degismis olabilir (zirh
      // kusandin, savunma seviyen atladi). Tek cikis noktasi burasi olsun ki
      // her eylemde tek tek hatirlamak gerekmesin.
      if (p.dirtyInventory) {
        p.session.send(S2C.INVENTORY, p.inventory.toNet());
        p.dirtyInventory = false;
        p.refreshVitals();
      }
      if (p.dirtySkills) {
        p.session.send(S2C.SKILLS, { lines: p.skills.toNet() });
        p.dirtySkills = false;
        p.refreshVitals();
      }
      if (p.dirtyStats) { p.session.send(S2C.STATS, p.statsNet()); p.dirtyStats = false; }
    }

    // 3) Bir sonraki fark icin son durumu sakla
    for (const [id, s] of cur) {
      const e = this.entities.get(id);
      if (e) e._last = s;
    }
  }

  /** WELCOME icin sahne bilgisi. */
  /**
   * Sahnenin su anki isik seviyesi (0..1).
   *
   * IC MEKANLAR GUN DONGUSUNU IZLEMEZ. data/scenes.json icinde "indoorLight"
   * verilmisse o sabit deger kullanilir. Yoksa dukkanin ici gece zifiri
   * karanlik olurdu: disarisi karariyor diye tezgahtari goremezdin.
   * BLOK B'nin "her sahne ayri isiklandirma" gerekcesi tam olarak bu.
   *
   * Gun SAATI yine de akar (netInfo'daki timeOfDay) - iceride ne kadar
   * kaldigini bilirsin, sadece parlaklik sabittir.
   */
  currentLight() {
    if (typeof this.def.indoorLight === 'number') return this.def.indoorLight;
    return ambientLight(this.timeOfDay, DAY_PHASES);
  }

  netInfo() {
    return {
      id: this.id,
      name: this.def.name,
      map: this.def.map,
      pixelWidth: this.map.pixelWidth,
      pixelHeight: this.map.pixelHeight,
      timeOfDay: Math.round(this.timeOfDay * 1000) / 1000,
      light: Math.round(this.currentLight() * 100) / 100,
      phase: dayPhase(this.timeOfDay, DAY_PHASES).id,
    };
  }
}
