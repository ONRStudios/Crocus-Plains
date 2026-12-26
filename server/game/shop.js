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
 * IDARE SADECE TIER 1 SATAR - ama HER KADEMEYI ALIR.
 *
 * (Master prompt "sadece T1 alip satar" diyordu; alis tarafi kullanicinin
 * karariyla acildi. Sebep: ust kademe bir esyayi hicbir yere satamamak
 * oyuncuyu pazar acilana kadar kilitliyordu.)
 *
 * Ust kademede alis orani DUSER (tierRate): idare bir cikis kapisi olur
 * ama KOTU bir kapi. Oyuncu pazarinda satmak hep daha karlidir - amac
 * pazarin tabanini kurmak, tavanini degil.
 *
 * YETKILI SUNUCU: fiyati istemci soylemez. Istemci "sunu almak istiyorum"
 * der; fiyat, mesafe, envanter yeri ve akce kontrolu burada yapilir.
 * ---------------------------------------------------------------------------
 */
import { INTERACT_RANGE, MAX_TRADE_QTY } from '../../shared/constants.js';
import { dist } from '../../shared/movement.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { Npc } from './entities.js';
import { logTransaction } from '../db/repositories.js';
import { valueMultiplier, qualityOf, qualifiedName } from '../../shared/quality.js';
import { NPC_BUY_RATE } from '../../shared/formulas.js';

/**
 * NPC alis carpani ARTIK BURADA TANIMLI DEGIL - shared/formulas.js'te.
 *
 * Ayni sayi iki dosyada durunca biri degisip digeri kalabiliyordu: sunucu
 * bir fiyat hesaplar, istemci/test baskasini beklerdi. Tek kaynak, buradan
 * yeniden disa aciliyor ki bu dosyayi okuyanin izini kaybetmesin.
 */
export { NPC_BUY_RATE };

/**
 * KADEME CEZASI. Her kademede alis orani bununla carpilir.
 *
 * T1 %60, T2 %45, T3 %34, T4 %25... Idare ust kademeyi alir ama ucuza;
 * boylece "hic satamiyorum" sikintisi kalkar, oyuncu pazarinin degeri
 * korunur. Kademe yukseldikce oyuncuya satmak belirgin sekilde karlidir.
 */
export const NPC_TIER_DECAY = 0.75;

/* Ust sinir shared/constants.js'te: istemci surguyu ayni sayiyla kirpiyor. */
const MAX_QTY = MAX_TRADE_QTY;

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
  const kademe = NPC_TIER_DECAY ** Math.max(0, (def.tier ?? 1) - 1);
  return Math.max(1, Math.floor((def.value ?? 0) * NPC_BUY_RATE * kademe * k));
}

/**
 * "Sat" sekmesinde gorunecek mallar: [{ item, price }].
 *
 * Dukkanin "buys" listesi varsa odur. Listesi olmayip her seyi alan dukkanda
 * (gezgin tuccar: yalniz buysAnyTier) oyuncunun cantasindakiler gelir; bos
 * liste gitseydi pencere "alinmiyor" der, sunucu alsa da mal satilamazdi.
 */
export function alisListesi(content, shop, inventory) {
  const cantadakiler = () => [...new Set(inventory.slots.filter(Boolean).map((s) => s.item))];
  const mallar = shop.buys || (shop.buysAnyTier ? cantadakiler() : []);
  return mallar.map((item) => ({ item, price: sellPriceOf(content, item) }));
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
    text: `${n} x ${scene.content.item(item)?.name ?? item}  -${toplam} akçe`, kind: 'loot',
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

  /* NE ALINIR:
   *   buysAnyTier ise  -> her sey, her kademe (bakkal / genel dukkan)
   *   degilse          -> sadece "buys" listesi (uzman dukkanlar kendi ali)
   *
   * Uzman dukkanin listesi kimligidir: kasap cevher almaz. Ama listesindeki
   * bir esyanin UST KADEMESINI de alir - fiyati kademeye gore duser. */
  const shop = npc.def.shop;
  if (!shop.buysAnyTier && !(shop.buys || []).includes(s.item)) {
    return fail(player, ERR.NOT_SOLD);
  }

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
  player.session.send(S2C.TOAST, { text: `${n} x ${ad}  +${toplam} akçe`, kind: 'loot' });
  return true;
}
