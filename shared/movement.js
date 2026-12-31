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

  /**
   * Engelin kovalari: YURUME kutusu ile GOLGE parcalarinin ortak alani.
   * Ikisi ayri olabilir (BLOK W4): agacin yurume kutusu genis, golgesi dar;
   * calinin yurume kutusu hic yok ama golgesi var. Kova, ikisini de kapsayan
   * en kucuk dikdortgenden cikar - yoksa sorgu birini kaciririr.
   */
  _keysFor(b) {
    let l = b.w > 0 ? b.x - b.w / 2 : Infinity;
    let r = b.w > 0 ? b.x + b.w / 2 : -Infinity;
    let t = b.h > 0 ? b.y - b.h : Infinity;
    let bt = b.h > 0 ? b.y : -Infinity;
    /* x/y eksik yazilmis bir parca (sadece w/h) sifir sayilir: NaN bir kova
     * anahtari golgeyi SESSIZCE yok ederdi. */
    for (const g of b.shadow || []) {
      const gx = g.x || 0, gy = g.y || 0;
      l = Math.min(l, b.x + gx - g.w / 2);
      r = Math.max(r, b.x + gx + g.w / 2);
      t = Math.min(t, b.y + gy - g.h);
      bt = Math.max(bt, b.y + gy);
    }
    if (!(r > l) || !(bt > t)) return [];
    const keys = [];
    const tx0 = Math.floor(l / TILE_SIZE), tx1 = Math.floor((r - 0.001) / TILE_SIZE);
    const ty0 = Math.floor(t / TILE_SIZE), ty1 = Math.floor((bt - 0.001) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) keys.push(`${tx},${ty}`);
    return keys;
  }

  /**
   * @param box {x,y,w,h,opaque,shadow} - x=merkez, y=ALT kenar (ayak).
   *   opaque: isigi keser mi (shared/collision.js -> occludesLight). Yoksa
   *   sadece yol keser, golge dusurmez.
   *   shadow: golge izi parcalari (shared/collision.js -> shadowRectsFor).
   *   Yoksa kutunun kendisi golge izidir. w/h 0 ise YOL KESMEZ, sadece
   *   golge dusurur (carpismasiz ama isigi kesen sey).
   *   canli: canavar mi (iki taraf da yazar) - bkz. blocked, canliyiGec.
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
          if (b.shadow) {
            // Cok parcali golge izi (BLOK W4): citin iki diregi ayri ayri
            for (const g of b.shadow) {
              const gx = g.x || 0, gy = g.y || 0;
              rects.push({ id, l: b.x + gx - g.w / 2, t: b.y + gy - g.h, r: b.x + gx + g.w / 2, b: b.y + gy });
            }
          } else if (b.w > 0 && b.h > 0) {
            rects.push({ id, l: b.x - b.w / 2, t: b.y - b.h, r: b.x + b.w / 2, b: b.y });
          }
        }
      }
    }
    /* HARITANIN KISMI KARELERI (BLOK W4): cit gibi icinden gorunen tile'lar
     * tam kare kapatmaz, kendi ince seritleriyle gelir. Tam kapatanlar
     * (duvar, kaya) hizli izgara yurumesinde kalir - bkz. shared/shadow.js. */
    for (const g of this.map.shadowRectsNear?.(x, y, r) || []) rects.push(g);
    return { tile: (tx, ty) => this.map.isOpaqueTile(tx, ty), rects };
  }

  /**
   * Iki ayak noktasi arasinda SIPER var mi? Yakin dovus icin (sunucu): cit, kapali kapi, haritanin duvari.
   * Ince bir serit bir ayaktan otekine 2 px adimla suruklenir. Serit ayak kutusu boyundadir (h): dikine
   * dizilen cit parcalarinin arasindaki 6 px bosluktan isirik sizmasin, ayni yanda duranlari da bolmesin.
   */
  siperVar(x0, y0, x1, y1, h = 6) {
    const adim = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
    for (let i = 0; i <= adim; i++) {
      const x = x0 + (x1 - x0) * i / adim, y = y0 + (y1 - y0) * i / adim;
      const l = x - 1, r = x + 1, t = y - h;
      if (this.map.rectBlocked(l, t, r, y)) return true;
      for (let ty = Math.floor(t / TILE_SIZE); ty <= Math.floor((y - 0.001) / TILE_SIZE); ty++) {
        for (let tx = Math.floor(l / TILE_SIZE); tx <= Math.floor((r - 0.001) / TILE_SIZE); tx++) {
          for (const id of this.buckets.get(`${tx},${ty}`) || []) {
            const b = this.blockers.get(id);
            if (b?.siper && b.w > 0 && l < b.x + b.w / 2 && r > b.x - b.w / 2 && t < b.y && y > b.y - b.h) return true;
          }
        }
      }
    }
    return false;
  }

  /**
   * Dikdortgen (dunya px, sol/ust/sag/alt) engelli mi?
   * canliyiGec: `canli` engeller sayilmaz. Kovalayan ve donen canavar (sunucu) ile bir canavarin icinde
   * kalan (canlininIcinde, iki taraf) boyle yurur; geri kalan herkese canavar da engeldir.
   */
  blocked(left, top, right, bottom, ignoreId = null, canliyiGec = false) {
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
          if (!b || !(b.w > 0) || !(b.h > 0)) continue;   // sadece golge dusuruyor, yol kesmiyor
          if (canliyiGec && b.canli) continue;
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
function moveAxis(state, dx, dy, hitbox, collider, ignoreId, canliyiGec) {
  if (dx === 0 && dy === 0) return;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_SUBSTEP));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    const nx = state.x + sx, ny = state.y + sy;
    const [l, t, r, b] = footRect(nx, ny, hitbox);
    if (collider.blocked(l, t, r, b, ignoreId, canliyiGec)) return;   // carptik, bu eksende dur
    state.x = nx; state.y = ny;
  }
}

/** (dx, dy) px kaydirir: once yatay, sonra dikey; engele surtunerek gecer. Yone ve `moving`e dokunmaz. */
export function kaydir(state, dx, dy, hitbox, collider, ignoreId = null, canliyiGec = false) {
  moveAxis(state, dx, 0, hitbox, collider, ignoreId, canliyiGec);
  moveAxis(state, 0, dy, hitbox, collider, ignoreId, canliyiGec);
}

/** Yon: baskin eksene bak (esitlikte dikey kazanir - klasik top-down his). */
export function yuzDon(state, dx, dy) {
  if (Math.abs(dy) >= Math.abs(dx)) state.facing = dy > 0 ? 'down' : 'up';
  else state.facing = dx > 0 ? 'right' : 'left';
}

/**
 * Su an YALNIZ canavarlara mi degiyor? Canavar yururken oyuncuya bakmaz, ustune gelebilir: o zaman her yon
 * "engelli" cikar, oyuncu canavar cekilene dek donardi. Duvara, suya, kapiya da degiyorsa hayir.
 */
function canlininIcinde(state, hitbox, collider, ignoreId) {
  const [l, t, r, b] = footRect(state.x, state.y, hitbox);
  return collider.blocked(l, t, r, b, ignoreId) && !collider.blocked(l, t, r, b, ignoreId, true);
}

/**
 * Tek bir input adimini uygular. SUNUCU VE ISTEMCI AYNI SONUCU URETMELI.
 * Bir canavarin icinde baslayan adim canavarlara takilmaz (canlininIcinde); disarida baslayan takilir.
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

  yuzDon(state, dx, dy);
  const dist = speed * dtSec;
  kaydir(state, dx * dist, dy * dist, hitbox, collider, ignoreId, canlininIcinde(state, hitbox, collider, ignoreId));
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
