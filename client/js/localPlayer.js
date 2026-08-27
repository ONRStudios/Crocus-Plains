/**
 * client/js/localPlayer.js
 * ---------------------------------------------------------------------------
 * YEREL OYUNCU: TAHMIN (prediction) + UZLASTIRMA (reconciliation)
 *
 * Neden gerekli? Sunucu otoriter oldugu icin tus basildiktan sonra konumun
 * degismesi bir gidis-donus (ping) suruyor. Bunu gizlemek icin:
 *   1. Tusa basildigi anda AYNI shared/movement.js kodunu yerel olarak calistir
 *   2. Gonderilen her inputu "beklemede" listesinde tut
 *   3. Sunucudan "senin son isledigim input X idi, konumun Y" gelince
 *      konumu Y yap ve X'ten sonraki inputlari YENIDEN OYNAT
 *
 * Sonuc: girdi aninda tepki verir, ama son soz her zaman SUNUCUNUNDUR.
 * ---------------------------------------------------------------------------
 */
import { TICK_MS, PLAYER_SPEED, PLAYER_RUN_MULT, PLAYER_HITBOX, DIR_INDEX } from '/shared/constants.js';
import { applyInput } from '/shared/movement.js';
import { C2S } from '/shared/protocol.js';

const MAX_PENDING = 120;
const SNAP_DISTANCE = 48;      // bu kadar buyuk fark = isinlanma, aninda uygula

export class LocalPlayer {
  constructor(world, net) {
    this.world = world;
    this.net = net;
    this.state = { x: 0, y: 0, facing: 'down', moving: false };
    this.pending = [];
    this.seq = 0;
    this.acc = 0;
    this.speedBonus = 0;         // ekipmandan gelen % hiz (sunucu da ayni degeri kullanir)
    this.canRun = true;
    this.stamina = 100;
    /** Duzeltme farkini aninda degil, yumusatarak kapat (titremeyi onler). */
    this.errX = 0; this.errY = 0;
  }

  reset(x, y, facing = 'down') {
    this.state.x = x; this.state.y = y; this.state.facing = facing;
    this.pending.length = 0;
    this.errX = this.errY = 0;
  }

  /** Cizim icin: tahmini konum + yumusatilan hata payi. */
  renderX() { return this.state.x + this.errX; }
  renderY() { return this.state.y + this.errY; }

  /**
   * Sabit adimli guncelleme. Her adimda bir input uretilir, yerel uygulanir
   * ve sunucuya gonderilir - sunucu ile AYNI adim boyutu kullanilir.
   */
  update(dtMs, keys, locked) {
    // Hata payini yumusakca sifirla
    this.errX *= 0.82; this.errY *= 0.82;
    if (Math.abs(this.errX) < 0.05) this.errX = 0;
    if (Math.abs(this.errY) < 0.05) this.errY = 0;

    this.acc += dtMs;
    let steps = 0;
    while (this.acc >= TICK_MS && steps < 4) {
      this.acc -= TICK_MS;
      steps++;
      this._step(locked ? EMPTY_INPUT : keys);
    }
  }

  _step(keys) {
    const input = {
      up: !!keys.up, down: !!keys.down, left: !!keys.left, right: !!keys.right,
      run: !!keys.run && this.stamina > 1,
    };
    this.seq++;

    const speed = PLAYER_SPEED * (1 + this.speedBonus / 100) * (input.run ? PLAYER_RUN_MULT : 1);
    applyInput(this.state, input, TICK_MS / 1000, speed, PLAYER_HITBOX, this.world.collider, this.world.selfId);

    this.pending.push({ seq: this.seq, input, speed });
    if (this.pending.length > MAX_PENDING) this.pending.shift();

    this.net.send(C2S.INPUT, {
      seq: this.seq, dt: TICK_MS,
      u: input.up ? 1 : 0, d: input.down ? 1 : 0,
      l: input.left ? 1 : 0, r: input.right ? 1 : 0,
      run: input.run ? 1 : 0,
    });
  }

  /** Sunucudan otoriter durum geldi -> uzlastir. */
  onServerSelf(s) {
    const before = { x: this.state.x + this.errX, y: this.state.y + this.errY };

    // Sunucunun bildirdigi konumdan basla
    this.state.x = s.x; this.state.y = s.y;
    if (s.f !== undefined) {
      const dirs = Object.keys(DIR_INDEX);
      this.state.facing = dirs[s.f] || this.state.facing;
    }

    // Islenmis inputlari at, kalanlari yeniden oynat
    this.pending = this.pending.filter((p) => p.seq > s.seq);
    for (const p of this.pending) {
      applyInput(this.state, p.input, TICK_MS / 1000, p.speed, PLAYER_HITBOX, this.world.collider, this.world.selfId);
    }

    // Fark buyukse aninda uygula (isinlanma/olum), kucukse yumusat
    const dx = before.x - this.state.x, dy = before.y - this.state.y;
    if (Math.hypot(dx, dy) > SNAP_DISTANCE) { this.errX = 0; this.errY = 0; }
    else { this.errX = dx; this.errY = dy; }

    this.stamina = s.st ?? this.stamina;
  }
}

const EMPTY_INPUT = { up: false, down: false, left: false, right: false, run: false };
