/**
 * server/game/uyanma.js
 * ---------------------------------------------------------------------------
 * BAYILAN NEREDE UYANIR, DONUS TOMARI NEREYE GOTURUR?
 *
 * Bayilan en yakin DURAKTA kendine gelir; kasabanin yakininda meydanda. Olcu
 * kus ucusudur. Duraklarin ayri listesi yoktur: haritaya istasyon koymak yeter
 * (travel.js). Ic mekanda bayilanin yeri sahnenin "disari" noktasidir; o yoksa
 * meydana gider. Tomar her yerden kasaba meydanina goturur.
 *
 * Ayni sahnede yer hemen degisir (sahne karti cikmaz). Baska sahneye gecis
 * World.queueTravel ile tick SONUNDA olur; o ana kadar oyuncu `down` isaretlidir
 * ve canavar, ates, yildirim onu atlar.
 * ---------------------------------------------------------------------------
 */
import { PLAYER_HITBOX } from '../../shared/constants.js';
import { S2C } from '../../shared/protocol.js';
import { dist, findFreeSpot } from '../../shared/movement.js';
import { allStops, arrivalOf } from './travel.js';
import { disariNoktasi } from './icMekan.js';
import { varis } from './varis.js';

/** Kasaba meydani: varsayilan sahnenin baslangic noktasi. */
export function meydan(world) {
  const scene = world?.defaultScene();
  return scene ? { scene, x: scene.startPoint.x, y: scene.startPoint.y, ad: 'Kasaba Meydanı' } : null;
}

/** Bu sahnenin (x, y) noktasinda bayilan nerede uyanir? { scene, x, y, ad } */
export function uyanmaYeri(scene, x, y) {
  const kasaba = meydan(scene.world);
  // Acik dunyada yeri olan ic mekan: o noktadan olculur
  const dis = disariNoktasi(scene.world, scene);
  if (dis) ({ scene, x, y } = dis);
  else if (kasaba && scene.indoor) return kasaba;

  const yerler = scene.world ? allStops(scene.world).filter((d) => d.scene === scene)
    .map((d) => ({ scene, ...arrivalOf(d.station), ad: d.station.label })) : [];
  if (kasaba?.scene === scene) yerler.push(kasaba);
  // Hic uyanma yeri olmayan sahne: kendi baslangici
  if (!yerler.length) return { scene, x: scene.startPoint.x, y: scene.startPoint.y, ad: `${scene.def.name ?? scene.id} başlangıcı` };
  return yerler.reduce((a, b) => (dist(x, y, b.x, b.y) < dist(x, y, a.x, a.y) ? b : a));
}

/**
 * Oyuncuyu `yer`e goturur. Yolculugu zaten siradaysa (kapi, araba) dokunmaz ve false doner.
 * @param bildirimler [{ text, kind }] - varinca yollanir; sahne degisiyorsa SCENE_CHANGE'ten sonra
 */
export function gotur(scene, player, yer, neden, bildirimler = []) {
  if (yer.scene !== scene) {
    return scene.world.queueTravel(player, scene, { to: yer.scene.id, toEntry: null, at: { x: yer.x, y: yer.y }, name: neden, bildirimler }, neden);
  }
  if (scene.world?.yolda(player)) return false;
  scene.cancelAction(player, neden);
  const bos = findFreeSpot(yer.x, yer.y, PLAYER_HITBOX, scene.collider);
  player.x = bos.x; player.y = bos.y;
  scene._indexChunk(player);
  varis(player);
  for (const b of bildirimler) player.session.send(S2C.TOAST, b);
  return true;
}
