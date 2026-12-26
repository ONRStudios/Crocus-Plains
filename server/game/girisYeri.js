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
 *
 * Deneme sunucusu (DENEME_SAHNE, bkz. content.js sahneleriAyir): deneme sahnesi
 * yukluyse HER giris onun baslangicina. DENEME_SAHNE olmadan ayni karakter
 * yine 'kapali' yoluyla varsayilan sahneye duser. Buyuk harita ise kasabanin
 * YERINE gecer (scenes.json "yerine"): karakter 'meadowbrook' kimligi ve buyuk
 * haritanin koordinatiyla kaydedilir, normal oyunda o koordinat kucuk haritanin
 * disinda kalinca 'disarida' yoluyla kasabanin baslangicina duser.
 * ---------------------------------------------------------------------------
 */
import { PLAYER_HITBOX, TILE_SIZE } from '../../shared/constants.js';
import { footRect } from '../../shared/movement.js';

/**
 * @returns { scene, x, y, duzeltildi, neden }  neden: '' | 'deneme' | 'kapali' | 'disarida' | 'duvar'
 */
export function girisYeri(world, character) {
  const deneme = world.content?.denemeSahne ? world.scenes.get(world.content.denemeSahne) : null;
  if (deneme) return { scene: deneme, x: deneme.startPoint.x, y: deneme.startPoint.y, duzeltildi: true, neden: 'deneme' };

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
