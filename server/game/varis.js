/**
 * server/game/varis.js
 * ---------------------------------------------------------------------------
 * VARIS KORUMASI (tasarim 7.6): kapidan gecen, giren ya da bayilip uyanan
 * oyuncuyu canavarlar ilk hareketine ya da eylemine kadar, en cok
 * VARIS_KORUMA_MS boyunca fark etmez ve vurmaz. Ates ve yildirim isler.
 *
 * `varis` oyuncunun bir yere SICRADIGI tek noktadir: portals.executeTravel,
 * uyanma.gotur (ayni sahne) ve session giris. Scene.addPlayer cagirmaz.
 * Sicrayanin izi de burada silinir: canavar eski yerlerinin pesinden gitmez.
 * ---------------------------------------------------------------------------
 */
import { VARIS_KORUMA_MS } from '../../shared/constants.js';
import { izSil } from './izSurme.js';

export function varis(player, now = Date.now()) {
  player.korumaUntil = now + VARIS_KORUMA_MS;
  izSil(player);
}

/** Alan yoksa korumasiz sayilir. */
export function korumali(player, now) {
  return now < (player.korumaUntil ?? 0);
}

/** Oyuncu yurudu ya da bir eylem yapti. */
export function korumaBitir(player) {
  player.korumaUntil = 0;
}
