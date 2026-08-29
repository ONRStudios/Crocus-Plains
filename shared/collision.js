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
 * @param opts  { dead, open } - mob olu mu? / kapi acik mi?
 * @returns {{w:number,h:number}|null}  null = katı degil, icinden gecilir
 */
export function collisionBoxFor(type, def, opts = {}) {
  // Oyuncular birbirini ENGELLEMEZ: yoksa biri kapiya durup yol keser.
  if (type === ENTITY.PLAYER) return null;
  // Yerdeki esya uzerinden yurunur.
  if (type === ENTITY.DROP) return null;
  // Les yol kesmez.
  if (type === ENTITY.MOB && opts.dead) return null;

  /* KAPI (BLOK E2)
   * Acik kapidan HERKES gecer, kapali kapidan HIC KIMSE - sahibi dahil.
   * Sahibi E ile acar.
   *
   * Neden "sahibi gecebilsin" demiyoruz: carpisma istemcide de sunucuda da
   * hesaplaniyor. Kural kisiye gore degisirse iki taraf ayni sonucu uretmek
   * icin "bu oyuncu kim" bilgisini de tasimak zorunda kalir; bir yerde
   * ayrisirsa oyuncu gorunmez bir seye carpip lastik bantlanir. Herkes icin
   * TEK bir gercek var: kapi acik mi, degil mi. */
  if (type === ENTITY.BUILD && def?.kind === 'gate') {
    return opts.open ? null : (def.collision || null);
  }

  return def?.collision || null;
}
