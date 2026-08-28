/**
 * server/game/shop.js
 * ---------------------------------------------------------------------------
 * NPC ALIM-SATIM - EKONOMININ PARA GIRISI
 *
 * BLOK D: "Para girisi: gorev odulleri + IDARENIN (NPC) SATIN ALIMLARI.
 *          Para cikisi: arazi bedeli, kira, YOLCULUK UCRETI, onarim, olum cezasi."
 *
 * Bu dosya girisin NPC ayagi. Olmadan oyuncunun hic akcesi olmaz ve butun
 * para cikislari (ulasim dahil) kullanilamaz hale gelir.
 *
 * IDARE SADECE TIER 1 ALIP SATAR. Ust tier tamamen oyuncu ekonomisine
 * birakilir - amac oyuncu pazarinin TABANINI kurmak, tavanini degil.
 * Bu yuzden NPC alis fiyati items.json'daki "value"nun altindadir.
 *
 * YETKILI SUNUCU: fiyati istemci soylemez. Istemci "sunu almak istiyorum"
 * der; fiyat, mesafe, envanter yeri ve akce kontrolu burada yapilir.
 * ---------------------------------------------------------------------------
 */
import { INTERACT_RANGE } from '../../shared/constants.js';
import { dist } from '../../shared/movement.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { Npc } from './entities.js';
import { logTransaction } from '../db/repositories.js';
import { valueMultiplier, qualityOf, qualifiedName } from '../../shared/quality.js';

/** NPC alis carpani: value'nun bu kadarini oder. Oyuncu pazarinin tabani. */
export const NPC_BUY_RATE = 0.6;

/** En fazla kac adet tek islemde alinip satilabilir (kaza ve spam koruması). */
const MAX_QTY = 999;

function fail(player, code) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code });
  return false;
}

/**
 * Bir NPC'nin oyuncudan alacagi birim fiyat.
 *
 * KALITE FIYATA YANSIR (BLOK D): usta isi mal daha cok eder. Carpan item
 * ORNEGININ kalitesinden gelir; idare yine de tavan degil TABAN kurar.
 */
export function sellPriceOf(content, itemId, meta = null) {
  const def = content.item(itemId);
  if (!def) return 0;
  const k = valueMultiplier(content.qualityTiers || [], qualityOf(meta));
  return Math.max(1, Math.floor((def.value ?? 0) * NPC_BUY_RATE * k));
}

/** Etkilesim menzilinde, dukkani olan NPC'yi bul. */
function shopNpcNear(scene, player, npcId) {
  const npc = scene.entities.get(npcId | 0);
  if (!(npc instanceof Npc) || !npc.def.shop) return null;
  if (dist(player.x, player.y, npc.x, npc.y) > INTERACT_RANGE + 8) return 'far';
  return npc;
}

/* ==========================================================================
 * SATIN ALMA
 * ========================================================================== */
export function buyFromNpc(scene, player, { npcId, item, qty }) {
  const npc = shopNpcNear(scene, player, npcId);
  if (!npc) return fail(player, ERR.NOT_FOUND);
  if (npc === 'far') return fail(player, ERR.TOO_FAR);

  const n = Math.min(MAX_QTY, Math.max(1, qty | 0));

  // FIYAT ISTEMCIDEN GELMEZ - satis listesinden okunur
  const entry = (npc.def.shop.sells || []).find((s) => s.item === item);
  if (!entry) return fail(player, ERR.NOT_SOLD);

  const toplam = entry.price * n;
  if (player.coins < toplam) return fail(player, ERR.NO_COINS);
  if (player.inventory.spaceFor(item, n) < n) return fail(player, ERR.NO_SPACE);

  player.coins -= toplam;
  player.inventory.add(item, n);
  player.dirtyInventory = true;

  logTransaction({
    kind: 'npc_buy', characterId: player.characterId,
    itemId: item, qty: n, coins: -toplam, detail: { npc: npc.def.id },
  });
  player.session.send(S2C.TOAST, {
    text: `${n} x ${scene.content.item(item)?.name ?? item}  -${toplam} akce`, kind: 'loot',
  });
  return true;
}

/* ==========================================================================
 * SATMA
 * ========================================================================== */
export function sellToNpc(scene, player, { npcId, slot, qty }) {
  const npc = shopNpcNear(scene, player, npcId);
  if (!npc) return fail(player, ERR.NOT_FOUND);
  if (npc === 'far') return fail(player, ERR.TOO_FAR);

  const s = player.inventory.slots[slot | 0];
  if (!s) return fail(player, ERR.NOT_FOUND);

  // NPC her seyi almaz: sadece "buys" listesindekileri (idare = TIER 1)
  if (!(npc.def.shop.buys || []).includes(s.item)) return fail(player, ERR.NOT_SOLD);

  const n = Math.min(s.qty, Math.max(1, qty | 0));
  const birim = sellPriceOf(scene.content, s.item, s.meta);
  const toplam = birim * n;

  const itemId = s.item;
  const kalite = s.meta;
  const cikan = player.inventory.removeFromSlot(slot | 0, n);
  if (!cikan) return fail(player, ERR.INVALID);

  player.coins += toplam;
  player.dirtyInventory = true;

  logTransaction({
    kind: 'npc_sell', characterId: player.characterId,
    itemId, qty: n, coins: toplam, detail: { npc: npc.def.id },
  });
  const ad = qualifiedName(scene.content.qualityTiers || [], scene.content.item(itemId)?.name ?? itemId, kalite);
  player.session.send(S2C.TOAST, { text: `${n} x ${ad}  +${toplam} akce`, kind: 'loot' });
  return true;
}
