/**
 * server/game/parselZemin.js
 * ---------------------------------------------------------------------------
 * ARAZININ ZEMININI DOSEME (bkz. shared/parselZemin.js).
 *
 * Istemci "su karelere su zemini dose" der; arazinin kimin oldugu ve karelerin
 * onun icinde kaldigi burada bakilir. Bedava, ugras puani yok, yapi sinirina
 * sayilmaz: ustune cit de tarla da kurulur. Oyuncu arazisinin icindeyse her
 * karesine uzanir - 180 kareyi yanina yuruyerek dosemek iskence olurdu.
 * ---------------------------------------------------------------------------
 */
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { ZEMIN_KARE, zeminYaz } from '../../shared/parselZemin.js';
import { plotAt, broadcastPlot } from './plots.js';
import { setPlotFloor } from '../db/repositories.js';

function fail(player, code, message = ERR_TEXT[code] || code) {
  player.session.send(S2C.ERROR, { code, message });
  return false;
}

/** @param cells  [[tx, ty], ...] harita karosu */
export function requestFloor(world, scene, player, { objectId, cells }) {
  const def = world.content.buildable(String(objectId || ''));
  if (def?.kind !== 'floor') return fail(player, ERR.NOT_FOUND);
  if (player.skills.level(def.skill) < (def.reqLevel ?? 1)) return fail(player, ERR.LOW_LEVEL);

  const parsel = plotAt(scene, player.x, player.y);
  if (!parsel || parsel.type !== 'land') return fail(player, ERR.NOT_ON_PLOT, 'Zemin döşemek için arazinin içinde dur.');
  if (parsel.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);

  const kareler = (Array.isArray(cells) ? cells : []).slice(0, ZEMIN_KARE)
    .filter((k) => Array.isArray(k) && Number.isInteger(k[0]) && Number.isInteger(k[1]))
    .map(([tx, ty]) => [tx - parsel.tileX, ty - parsel.tileY])
    .filter(([x, y]) => x >= 0 && y >= 0 && x < parsel.w && y < parsel.h);
  if (!kareler.length) return fail(player, ERR.NOT_ON_PLOT, 'Zemin yalnız kendi arazine döşenir.');

  const yeni = zeminYaz(parsel.zemin, parsel.w, parsel.h, kareler, def.zemin);
  if (yeni === parsel.zemin) return true;
  setPlotFloor(parsel.id, yeni);
  parsel.zemin = yeni;
  broadcastPlot(scene, parsel);
  return true;
}
