/**
 * server/game/explore.js
 * ---------------------------------------------------------------------------
 * KESIF SISI - harita paneli (M tusu) icin.
 *
 * "Gezdigin yer acilir." Kararı SUNUCU verir: oyuncunun nerede oldugunu o
 * bilir. Istemci sadece gelen maskeyi cizer - kendi kendine harita acamaz.
 *
 * AKIS
 *   sahneye girerken : veritabanindan yukle, oyuncuya TAM maskeyi yolla
 *                      (sahne bilgisinin icinde - bkz. scene.netInfo)
 *   yururken         : yeni hucre acildiysa SADECE ONU yolla (delta)
 *   sahneden cikarken: kaydet; ayrica oyuncuyla birlikte 30 saniyede bir ve
 *                      cikista (world.savePlayer)
 *
 * Sisin hucre olcusu ve gorus alani shared/constants.js'te (sahne "sis" ile
 * degistirebilir); hesabin kendisi shared/fog.js icinde - istemci de ayni
 * dosyayi kullanir, yoksa harita bir hucre kayar ve "gezdigim yer hala karanlik" olur.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE, FOG_CHECK_MS } from '../../shared/constants.js';
import { sisOlcusu, fogGridSize, fogCellsAround, encodeFog, decodeFog } from '../../shared/fog.js';
import { S2C } from '../../shared/protocol.js';
import { loadExplored, saveExplored } from '../db/repositories.js';

/** Sahnenin sis izgarasi (hucre cinsinden olcusu). */
export function gridOf(scene) {
  return fogGridSize(scene.map.width, scene.map.height, sisOlcusu(scene.def).hucre);
}

const hucreSayisi = (scene) => { const g = gridOf(scene); return g.w * g.h; };

/**
 * Oyuncu bu sahneye girdi: kaydini yukle.
 * Elindeki maske once kaydedilir - yoksa gecerken gezdigin yerler kaybolur.
 * AYNI sahneye girerken de: iki durak arasindaki araba yolculugu boyledir.
 */
export function enterScene(player, scene) {
  kesfiKaydet(player);
  const toplam = hucreSayisi(scene);
  player.exploredScene = scene.id;
  /* Hucre sayisini oyuncunun uzerinde tutuyoruz: kaydederken sahne nesnesi
   * elimizde olmayabilir (cikis, baglanti kopmasi) ama maskenin boyu lazim. */
  player.exploredCells = toplam;
  player.explored = decodeFog(loadExplored(player.characterId, scene.id), toplam);
  player.exploredDirty = false;
  player.fogCheckAt = 0;
}

/** Son kayittan beri yeni yer acildiysa yazar. Yazma hata verirse isaret kalir, sonraki kayit yeniden dener. */
export function kesfiKaydet(player) {
  if (!player.exploredScene || !player.exploredDirty) return;
  saveExplored(player.characterId, player.exploredScene,
    encodeFog(player.explored, player.exploredCells || 0));
  player.exploredDirty = false;
}

/**
 * Her tick cagrilir ama FOG_CHECK_MS'te bir is yapar.
 * Yeni hucre acildiysa oyuncuya SADECE yeni hucreleri yollar.
 */
export function tickExplore(scene, player, now) {
  if (now < player.fogCheckAt) return;
  player.fogCheckAt = now + FOG_CHECK_MS;

  const grid = gridOf(scene);
  const yeni = [];
  for (const i of fogCellsAround(player.x, player.y, TILE_SIZE, grid, sisOlcusu(scene.def))) {
    if (player.explored.has(i)) continue;
    player.explored.add(i);
    yeni.push(i);
  }
  if (!yeni.length) return;

  player.exploredDirty = true;
  player.session.send(S2C.MAP_FOG, { add: yeni });
}

/**
 * Sahne bilgisine giren TAM maske (sahneye girerken bir kere).
 * Dizi degil base64 bit maskesi: 1024 hucrelik bir harita dizi olarak ~5 KB,
 * maske olarak 172 karakter.
 */
export function fogInfo(scene, player) {
  const grid = gridOf(scene);
  return {
    fog: {
      w: grid.w, h: grid.h,
      cells: encodeFog(player.explored, grid.w * grid.h),
    },
  };
}
