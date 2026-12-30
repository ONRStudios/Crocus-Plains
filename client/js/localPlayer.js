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
import { TICK_MS, PLAYER_SPEED, PLAYER_RUN_MULT, PLAYER_HITBOX, DIR_INDEX, BASE_CARRY_WEIGHT } from '/shared/constants.js';
import { applyInput } from '/shared/movement.js';
import { moveSpeed } from '/shared/formulas.js';
import { C2S } from '/shared/protocol.js';

const MAX_PENDING = 120;
const SNAP_DISTANCE = 48;      // bu kadar buyuk fark = isinlanma, aninda uygula
const YUVARLAMA = 0.06;        // sunucu konumu 0.1 px'e yuvarlar: bu kadar fark duzeltme degil, gurultudur

export class LocalPlayer {
  constructor(world, net) {
    this.world = world;
    this.net = net;
    this.state = { x: 0, y: 0, facing: 'down', moving: false };
    /**
     * Bir onceki simulasyon adiminin konumu.
     *
     * Simulasyon 20 Hz'de (TICK_MS) sabit adimlarla ilerler ama cizim 60 Hz'de
     * olur. Ham `state` cizilirse karakter saniyede 20 kez ~3 px sicrar -
     * hareket "parca parca" gorunur. Cizim, prev ile state ARASINDA
     * interpolasyon yapar; boylece 20 Hz simulasyon 60 Hz'de yumusak akar.
     *
     * Bedeli: gorunti en fazla bir tick (50 ms) geriden gelir. Ileri tahmin
     * (extrapolation) bu gecikmeyi kapatirdi ama duvara carpma ve ani yon
     * degisiminde tasma yapar - lastik bantlanma hissi yaratir.
     */
    this.prev = { x: 0, y: 0 };
    this.pending = [];
    this.seq = 0;
    this.acc = 0;
    /**
     * HIZIN BUTUN GIRDILERI - sunucununkiyle BIREBIR AYNI olmali.
     *
     * Burasi eskiden sadece ekipmanin % bonusunu tutuyordu. Sunucu ise
     * ekipmani, AKTIF ETKILERI (aclik, karanlik, yagmur) ve TASIMA
     * AGIRLIGINI hesaba katiyordu. Fark, her tick'te bir duzeltme demekti:
     * istemci ileri gidiyor, sunucu geri cekiyor - oyuncu bunu "kasma" ya da
     * "yurumuyor" diye hissediyordu. Yuk arttikca ya da gece/yagmurda
     * belirginlesiyordu, cunku sapma o zaman buyuyor.
     *
     * moveSpeedPct : STATS paketinden (ekipman + etkiler birlikte)
     * weight/max   : INVENTORY paketinden (her esya degisiminde gelir)
     */
    this.moveSpeedPct = 0;
    this.weight = 0;
    this.maxWeight = BASE_CARRY_WEIGHT;
    this.canRun = true;
    this.stamina = 100;
    /** Duzeltme farkini aninda degil, yumusatarak kapat (titremeyi onler). */
    this.errX = 0; this.errY = 0;
  }

  reset(x, y, facing = 'down') {
    this.state.x = x; this.state.y = y; this.state.facing = facing;
    this.prev.x = x; this.prev.y = y;
    this.pending.length = 0;
    this.acc = 0;
    this.errX = this.errY = 0;
  }

  /** Iki simulasyon adimi arasinda neredeyiz? 0 = onceki adim, 1 = suanki. */
  _alpha() { return Math.min(1, this.acc / TICK_MS); }

  /** Cizim icin: ara kare interpolasyonu + yumusatilan hata payi. */
  renderX() { const a = this._alpha(); return this.prev.x + (this.state.x - this.prev.x) * a + this.errX; }
  renderY() { const a = this._alpha(); return this.prev.y + (this.state.y - this.prev.y) * a + this.errY; }

  /**
   * Sabit adimli guncelleme. Her adimda bir input uretilir, yerel uygulanir
   * ve sunucuya gonderilir - sunucu ile AYNI adim boyutu kullanilir.
   */
  update(dtMs, keys, locked) {
    // Hata payini yumusakca sifirla - 60 Hz'de kare basina 0.82, baska ekranlarda ayni surede ayni kadar
    const kalan = Math.pow(0.82, dtMs / (1000 / 60));
    this.errX *= kalan; this.errY *= kalan;
    if (Math.abs(this.errX) < 0.01) this.errX = 0;
    if (Math.abs(this.errY) < 0.01) this.errY = 0;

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

    // Interpolasyonun cikis noktasi: adimdan ONCEKI konum
    this.prev.x = this.state.x; this.prev.y = this.state.y;

    // Sunucu da tam olarak bunu cagiriyor (server/game/scene.js) - ayrisamazlar
    const speed = moveSpeed(PLAYER_SPEED, this.moveSpeedPct, this.weight, this.maxWeight)
      * (input.run ? PLAYER_RUN_MULT : 1);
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

  /**
   * STATS paketi: yuzde ekipmani VE aktif etkileri (aclik, karanlik, yagmur, isirik) birlikte tasir - sunucunun hiz
   * hesabinda kullandigi sayinin ta kendisi. Sayi paketin "stats" blogunda (server/game/entities.js statsNet).
   */
  onServerStats(m) { this.moveSpeedPct = m.stats?.moveSpeed ?? 0; }

  /** Sunucudan otoriter durum geldi -> uzlastir. */
  onServerSelf(s) {
    // Duzeltmeden onceki TAHMIN - sunucunun soyledigi bundan ne kadar farkli?
    const tahminX = this.state.x, tahminY = this.state.y;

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

    /* Fark buyukse aninda uygula (isinlanma/olum). Kucukse adimin IKI UCUNU da
     * ayni kadar kaydir, farki errX/errY erisin: ekrandaki konum degismez ve
     * yarim kalan adim kaldigi yerden surer. Capayi burada SILME: tahmin dogruyken
     * bile her pakette (saniyede 10) karakter adimin sonuna firlayip bekliyordu. */
    const dx = this.state.x - tahminX, dy = this.state.y - tahminY;
    if (Math.abs(dx) <= YUVARLAMA && Math.abs(dy) <= YUVARLAMA) {
      this.state.x = tahminX; this.state.y = tahminY;   // tahmin dogru: birikmez, her pakette yeniden bakilir
    } else if (Math.hypot(dx, dy) > SNAP_DISTANCE) {
      this.prev.x = this.state.x; this.prev.y = this.state.y;
      this.errX = 0; this.errY = 0;
    } else {
      this.prev.x += dx; this.prev.y += dy;
      this.errX -= dx; this.errY -= dy;
    }

    this.stamina = s.st ?? this.stamina;
  }
}

const EMPTY_INPUT = { up: false, down: false, left: false, right: false, run: false };
