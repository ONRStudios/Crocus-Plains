/**
 * shared/collision.js
 * ---------------------------------------------------------------------------
 * "BU SEY SU AN KATI MI?" - TEK KAYNAK.
 *
 * Bu dosya neden var: kural daha once iki yerde AYRI AYRI yaziliydi.
 * server/game/scene.js her `def.collision` tanimini engel yapiyordu;
 * client/js/world.js ise mob'lar icin acikca `null` donduruyordu. Ikisi
 * ayrisinca sunucu "engellendin", istemci "gectim" der ve saniyede 10 kez
 * duzeltme gelir - oyuncu gorunmez bir seye surekli carpiyormus gibi
 * lastik bantlanir.
 *
 * Kural degisecekse SADECE burada degisir. Iki taraf da bunu cagirir.
 * ---------------------------------------------------------------------------
 */
import { ENTITY } from './constants.js';

/**
 * @param type  ENTITY.* - entity tipi
 * @param def   data/*.json tanimi (collision alanini tasiyan nesne) | null
 * @param opts  { dead } - mob olu mu?
 * @returns {{w:number,h:number}|null}  null = katı degil, icinden gecilir
 */
export function collisionBoxFor(type, def, opts = {}) {
  // Oyuncular birbirini ENGELLEMEZ: yoksa biri kapiya durup yol keser.
  if (type === ENTITY.PLAYER) return null;
  // Yerdeki esya uzerinden yurunur.
  if (type === ENTITY.DROP) return null;
  // Les yol kesmez.
  if (type === ENTITY.MOB && opts.dead) return null;

  return def?.collision || null;
}
