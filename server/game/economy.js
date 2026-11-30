/**
 * server/game/economy.js
 * ---------------------------------------------------------------------------
 * PARA CIKISLARI  (BLOK D)
 *
 * BLOK D: "Para girisi: gorev odulleri + idarenin satin alimlari.
 *          Para CIKISI: arazi bedeli, bina kirasi, pazar standi kirasi,
 *          yolculuk ucreti, ONARIM, CRAFT ISTASYONU UCRETLERI, olum cezasi."
 *
 * Girisi olup cikisi olmayan ekonomi sisme. Elimizdeki cikislar:
 *   - yolculuk ucreti        (BLOK B4, travel.js)
 *   - NPC'den alisveris      (shop.js)
 *   - istasyon ucreti        BURADA
 *   - onarim                 BURADA
 *   - bayilma cezasi         BURADA
 * Arazi bedeli ve kiralar BLOK E ile gelecek.
 *
 * Denge sayilari KODDA DEGIL data/economy.json ve data/stations.json icinde.
 * ---------------------------------------------------------------------------
 */
import { logTransaction } from '../db/repositories.js';
import { S2C } from '../../shared/protocol.js';
import { qualityOf, valueMultiplier, statMultiplier, qualifiedName } from '../../shared/quality.js';

/* ==========================================================================
 * ISTASYON UCRETI
 * ========================================================================== */

/** Bir tarif icin odenecek istasyon ucreti (elde yapiliyorsa 0). */
export function stationFee(content, recipe, station = null) {
  if (!recipe.station) return 0;                        // elde yapilan bedava
  const def = station?.def
    || content.stationList.find((s) => s.station === recipe.station);
  const fee = def?.fee ?? content.economy?.stationFee?.default ?? 0;
  return Math.max(0, Math.round(fee));
}

/* ==========================================================================
 * ONARIM
 * ========================================================================== */

/** Bir alet orneginin AZAMI dayanikligi (kalite carpani dahil). */
export function maxDurabilityOf(content, def, meta) {
  const taban = def?.tool?.durability;
  if (!taban) return null;
  return Math.round(taban * statMultiplier(content.qualityTiers || [], qualityOf(meta)));
}

/**
 * Onarim ucreti: eksik dayaniklilik orani * itemin degeri * rate.
 * Kalite degeri buyuttugu icin usta isi aletin onarimi da pahalidir.
 * @returns { cost, missing, max } - onarilacak bir sey yoksa null
 */
export function repairQuote(content, entry) {
  if (!entry) return null;
  const def = content.item(entry.item);
  const max = maxDurabilityOf(content, def, entry.meta);
  if (!max) return null;
  const simdi = entry.durability ?? max;
  const eksik = Math.max(0, max - simdi);
  if (eksik <= 0) return null;

  const { rate = 0.35, minFee = 1 } = content.economy?.repair || {};
  const kaliteK = valueMultiplier(content.qualityTiers || [], qualityOf(entry.meta));
  const cost = Math.max(minFee, Math.ceil((eksik / max) * (def.value ?? 0) * kaliteK * rate));
  return { cost, missing: eksik, max, def, name: qualifiedName(content.qualityTiers || [], def.name, entry.meta) };
}

/** Elde tutulan aleti onarir. @returns odenen ucret ya da 0 */
export function repairMainhand(content, player) {
  const entry = player.inventory.equip.mainhand;
  const teklif = repairQuote(content, entry);
  if (!teklif) return { ok: false, reason: 'saglam' };
  if (player.coins < teklif.cost) return { ok: false, reason: 'akce', cost: teklif.cost };

  player.coins -= teklif.cost;
  entry.durability = teklif.max;
  player.dirtyInventory = true;

  logTransaction({
    kind: 'repair', characterId: player.characterId,
    itemId: entry.item, coins: -teklif.cost, detail: { missing: teklif.missing },
  });
  return { ok: true, cost: teklif.cost, name: teklif.name };
}

/* ==========================================================================
 * BAYILMA CEZASI
 *
 * BLOK F: "Olunce: dayaniklilik kaybi + bir miktar esya/para kaybi."
 * Crocus'ta olum yok, bayilma var. Esya DUSMEZ - sandbox oyununda envanter
 * kaybi cok sert; ceza cuzdandan ve aletin dayanikliligindan alinir.
 * ========================================================================== */
export function faintPenalty(content, player) {
  const cfg = content.economy?.faint || {};
  const kayip = Math.min(cfg.coinMax ?? 40, Math.floor(player.coins * (cfg.coinPct ?? 0)));
  const parcalar = [];

  if (kayip > 0) {
    player.coins -= kayip;
    parcalar.push(`${kayip} akçe`);
    logTransaction({ kind: 'faint', characterId: player.characterId, coins: -kayip });
  }

  const entry = player.inventory.equip.mainhand;
  const def = entry && content.item(entry.item);
  const max = maxDurabilityOf(content, def, entry?.meta);
  if (entry && max && entry.durability != null) {
    const dus = Math.max(1, Math.round(max * (cfg.durabilityLoss ?? 0)));
    entry.durability = Math.max(0, entry.durability - dus);
    parcalar.push(`${def.name} yıprandı`);
    if (entry.durability <= 0) {
      delete player.inventory.equip.mainhand;
      parcalar.push('alet kırıldı');
    }
    player.dirtyInventory = true;
  }

  if (parcalar.length) {
    player.session?.send(S2C.TOAST, { text: `Bayılma bedeli: ${parcalar.join(', ')}`, kind: 'warn' });
  }
  return { coins: kayip };
}
