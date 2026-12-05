/**
 * server/game/girisYeri.js
 * ---------------------------------------------------------------------------
 * GIRIS EMNIYET AGI
 *
 * Karakter satirindaki sahne/konum her zaman guvenilir degil: sahne kapatilmis
 * olabilir, harita degismis (eski 128x128 koordinati yeni 64x48 haritada
 * disarida kalir) ya da konum yeni bir duvarin icine denk gelmis olabilir.
 * Bu durumlarda karakter varsayilan sahnenin (ya da kendi sahnesinin)
 * baslangic noktasina konur.
 *
 * Yalniz HARITA carpismasi sayilir. Baska entity'nin engelini addPlayer
 * icindeki findFreeSpot cozer.
 * ---------------------------------------------------------------------------
 */
import { PLAYER_HITBOX, TILE_SIZE } from '../../shared/constants.js';
import { footRect } from '../../shared/movement.js';

/**
 * @returns { scene, x, y, duzeltildi, neden }  neden: '' | 'kapali' | 'disarida' | 'duvar'
 */
export function girisYeri(world, character) {
  const kayitli = world.scenes.get(character.scene_id);
  if (!kayitli) {
    // Kapali ya da bilinmeyen sahne: yuklu degil
    const s = world.defaultScene();
    return { scene: s, x: s.startPoint.x, y: s.startPoint.y, duzeltildi: true, neden: 'kapali' };
  }

  const { x, y } = character;
  const map = kayitli.map;
  const tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
  // Ayak karesi harita disinda (NaN da buraya duser)
  if (!(map.inBounds(tx, ty))) {
    return { scene: kayitli, x: kayitli.startPoint.x, y: kayitli.startPoint.y, duzeltildi: true, neden: 'disarida' };
  }
  if (map.rectBlocked(...footRect(x, y, PLAYER_HITBOX))) {
    return { scene: kayitli, x: kayitli.startPoint.x, y: kayitli.startPoint.y, duzeltildi: true, neden: 'duvar' };
  }
  return { scene: kayitli, x, y, duzeltildi: false, neden: '' };
}
