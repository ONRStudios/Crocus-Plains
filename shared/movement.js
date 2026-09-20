/**
 * shared/movement.js
 * ---------------------------------------------------------------------------
 * HAREKET + CARPISMA - sunucu ile istemcinin AYNI kodu.
 *
 * Sunucu: otorite. Istemciden gelen konum ASLA kullanilmaz, sadece tuş durumu.
 * Istemci: ayni fonksiyonu "prediction" (tahmin) icin cagirir, sonra sunucudan
 *          gelen otoriter konumla "reconciliation" (uzlastirma) yapar.
 *
 * Konum sozlesmesi: (x, y) karakterin AYAK noktasidir (sprite'in alt-ortasi).
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE } from './constants.js';

const MAX_SUBSTEP = 4;   // px - tunel gecisini onlemek icin adim boyu

/**
 * Harita carpismasi + dinamik engelleri (agac govdesi, tezgah...) birlestiren
 * carpisma sorgulayicisi. Engeller tile kovalarinda tutulur -> O(1)'e yakin.
 */
export class Collider {
  constructor(map) {
    this.map = map;
    this.blockers = new Map();               // id -> {x, y, w, h, opaque}
    this.buckets = new Map();                // "tx,ty" -> Set<id>
    /**
     * ENGEL SURUMU (BLOK W). Her ekleme/cikarma bunu artirir. Istemcideki
     * golge onbellegi bu sayiya bakar: sayi degismediyse isigin golgesi de
     * degismemistir, yeniden hesaplanmaz. Sokak mesalesi boylece oyun boyunca
     * bir kere hesaplanir - oyuncu yanina bir cit kurana kadar.
     */
    this.version = 0;
  }

  _keysFor(b) {
    const keys = [];
    const tx0 = Math.floor((b.x - b.w / 2) / TILE_SIZE);
    const tx1 = Math.floor((b.x + b.w / 2 - 0.001) / TILE_SIZE);
    const ty0 = Math.floor((b.y - b.h) / TILE_SIZE);
    const ty1 = Math.floor((b.y - 0.001) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) keys.push(`${tx},${ty}`);
    return keys;
  }

  /**
   * @param box {x,y,w,h,opaque} - x=merkez, y=ALT kenar (ayak).
   *   opaque: isigi keser mi (shared/collision.js -> occludesLight). Yoksa
   *   sadece yol keser, golge dusurmez.
   */
  addBlocker(id, box) {
    this.removeBlocker(id);
    this.blockers.set(id, box);
    for (const k of this._keysFor(box)) {
      let s = this.buckets.get(k);
      if (!s) { s = new Set(); this.buckets.set(k, s); }
      s.add(id);
    }
    if (box.opaque) this.version++;
  }

  removeBlocker(id) {
    const b = this.blockers.get(id);
    if (!b) return;
    for (const k of this._keysFor(b)) {
      const s = this.buckets.get(k);
      if (s) { s.delete(id); if (!s.size) this.buckets.delete(k); }
    }
    this.blockers.delete(id);
    if (b.opaque) this.version++;
  }

  clearBlockers() { this.blockers.clear(); this.buckets.clear(); this.version++; }

  /**
   * ISIGIN ENGELLERI (BLOK W) - shared/shadow.js'in bekledigi nesne.
   *
   * Iki tur engel, iki cozunurluk:
   *   tile  : haritanin duvari/kayasi (tiledMap.opaque - su haric), KARE KARE.
   *           Duvarlar zaten kare; kare kenari tam dogru sonuc.
   *   rects : (x, y) cevresinde r icindeki OPAK entity kutulari, PIKSEL
   *           hassasiyetinde. Agac govdesi 10 px ise golgesi 10 px.
   *           Canli engeller kovada durur ama opaque=false, listeye girmez.
   *
   * Kutu listesi kovalardan toplanir: (2r/16)^2 kova, en genis isikta ~290.
   * Istemci sonucu onbellekliyor (renderer._golgeCokgeni), sunucu yarim
   * saniyede bir kuruyor - ikisi de ucuz.
   */
  occluders(x, y, r) {
    const rects = [];
    const gorulen = new Set();
    const tx0 = Math.floor((x - r) / TILE_SIZE), tx1 = Math.floor((x + r) / TILE_SIZE);
    const ty0 = Math.floor((y - r) / TILE_SIZE), ty1 = Math.floor((y + r) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const s = this.buckets.get(`${tx},${ty}`);
        if (!s) continue;
        for (const id of s) {
          if (gorulen.has(id)) continue;
          gorulen.add(id);
          const b = this.blockers.get(id);
          if (!b?.opaque) continue;
          rects.push({ id, l: b.x - b.w / 2, t: b.y - b.h, r: b.x + b.w / 2, b: b.y });
        }
      }
    }
    return { tile: (tx, ty) => this.map.isOpaqueTile(tx, ty), rects };
  }

  /** Dikdortgen (dunya px, sol/ust/sag/alt) engelli mi? */
  blocked(left, top, right, bottom, ignoreId = null) {
    if (this.map.rectBlocked(left, top, right, bottom)) return true;
    const tx0 = Math.floor(left / TILE_SIZE), tx1 = Math.floor((right - 0.001) / TILE_SIZE);
    const ty0 = Math.floor(top / TILE_SIZE), ty1 = Math.floor((bottom - 0.001) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const s = this.buckets.get(`${tx},${ty}`);
        if (!s) continue;
        for (const id of s) {
          if (id === ignoreId) continue;
          const b = this.blockers.get(id);
          if (!b) continue;
          const bl = b.x - b.w / 2, br = b.x + b.w / 2, bt = b.y - b.h, bb = b.y;
          if (left < br && right > bl && top < bb && bottom > bt) return true;
        }
      }
    }
    return false;
  }
}

/** Ayak noktasindan carpisma dikdortgeni. */
export function footRect(x, y, hitbox) {
  return [x - hitbox.w / 2, y - hitbox.h, x + hitbox.w / 2, y];
}

/** Bir eksende kayarak hareket - duvara surtunerek gecis (wall sliding). */
function moveAxis(state, dx, dy, hitbox, collider, ignoreId) {
  if (dx === 0 && dy === 0) return;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_SUBSTEP));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    const nx = state.x + sx, ny = state.y + sy;
    const [l, t, r, b] = footRect(nx, ny, hitbox);
    if (collider.blocked(l, t, r, b, ignoreId)) return;   // carptik, bu eksende dur
    state.x = nx; state.y = ny;
  }
}

/**
 * Tek bir input adimini uygular. SUNUCU VE ISTEMCI AYNI SONUCU URETMELI.
 *
 * @param state    {x, y, facing, moving}  - yerinde degistirilir
 * @param input    {up, down, left, right} - sadece tus durumlari
 * @param dtSec    adim suresi (sn) - sunucu bunu MAX_INPUT_DT_MS ile kirpar
 * @param speed    px/sn
 * @param hitbox   {w, h}
 * @param collider Collider
 * @param ignoreId carpismada yok sayilacak engel id'si (kendisi)
 */
export function applyInput(state, input, dtSec, speed, hitbox, collider, ignoreId = null) {
  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

  if (dx !== 0 && dy !== 0) { const inv = Math.SQRT1_2; dx *= inv; dy *= inv; }

  state.moving = dx !== 0 || dy !== 0;
  if (!state.moving) return state;

  // Yon: baskin eksene bak (esitlikte dikey kazanir - klasik top-down his)
  if (Math.abs(dy) >= Math.abs(dx)) state.facing = dy > 0 ? 'down' : 'up';
  else state.facing = dx > 0 ? 'right' : 'left';

  const dist = speed * dtSec;
  moveAxis(state, dx * dist, 0, hitbox, collider, ignoreId);
  moveAxis(state, 0, dy * dist, hitbox, collider, ignoreId);
  return state;
}

/** Iki nokta arasi mesafe (etkilesim menzili kontrolu icin). */
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

/** Bir noktanin cevresinde bos (kati olmayan) en yakin yeri bul - spawn/takilma icin. */
export function findFreeSpot(x, y, hitbox, collider, maxRadius = 96) {
  const [l, t, r, b] = footRect(x, y, hitbox);
  if (!collider.blocked(l, t, r, b)) return { x, y };
  for (let radius = TILE_SIZE; radius <= maxRadius; radius += TILE_SIZE) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const nx = x + Math.cos(ang) * radius, ny = y + Math.sin(ang) * radius;
      const [l2, t2, r2, b2] = footRect(nx, ny, hitbox);
      if (!collider.blocked(l2, t2, r2, b2)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}
