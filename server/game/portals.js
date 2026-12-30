/**
 * server/game/portals.js
 * ---------------------------------------------------------------------------
 * GECIT (PORTAL) SISTEMI - BLOK B'nin motoru.
 *
 * NEDEN VAR:
 *   Crocus Plains'te TEK BUYUK HARITA YOKTUR. Wild, sehir kapisi bolgesi,
 *   Inner City, bina icleri... hepsi AYRI SAHNEDIR (ESO'daki "map map" yapisi).
 *   Bu dosya sahneler arasindaki gecisi yonetir.
 *
 * SONUC OLARAK:
 *   Yeni bir harita eklemek KOD ISI DEGIL, ICERIK ISIDIR:
 *     1. Tiled ile .tmj ciz
 *     2. data/scenes.json'a bir satir ekle
 *     3. Iki haritaya karsilikli birer "portal" objesi koy
 *   Bu dosyaya dokunmana gerek kalmaz.
 *
 * GUVENLIK (yetkili sunucu):
 *   Istemci "gitmek istiyorum" der, HANGI SAHNEYE GIDECEGINE KARAR VEREMEZ.
 *   Hedef sahne, varis koordinati ve mesafe kontrolu SUNUCUDADIR.
 * ---------------------------------------------------------------------------
 */
import {
  PORTAL_USE_RANGE, PORTAL_COOLDOWN_MS, TRAVEL_INPUT_GRACE_MS, DIR_INDEX,
} from '../../shared/constants.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { dist } from '../../shared/movement.js';
import { plotsInfo } from './plots.js';
import { varis, korumaBitir } from './varis.js';
import { enterScene as fogEnter, fogInfo } from './explore.js';

function fail(player, code) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code });
  return false;
}

/* ==========================================================================
 * VARIS NOKTASI COZUMU
 * ========================================================================== */

/**
 * Hedef sahnede nereye ayak basilacak?
 *   1. Gecidin "toEntry" ozelligiyle eslesen entry objesi
 *   2. yoksa sahnenin "player_start" noktasi
 * ANTI-CHEAT: bu deger istemciden GELMEZ, haritadan okunur.
 */
export function resolveEntry(scene, entryName) {
  if (entryName) {
    const e = scene.map.findEntry(entryName);
    if (e) return { x: e.x, y: e.y, facing: e.facing };
    console.warn(`[portal] ${scene.id}: "${entryName}" adli varis noktasi yok - baslangica dusuldu`);
  }
  return { x: scene.startPoint.x, y: scene.startPoint.y, facing: '' };
}

/** Bir noktanin uzerinde duran yuruyus gecidi (varista kilitlemek icin). */
function walkPortalAt(scene, x, y) {
  for (const p of scene.map.walkPortals) if (p.contains(x, y)) return p;
  return null;
}

/* ==========================================================================
 * TETIKLEYICILER
 * ========================================================================== */

/**
 * YURUYEREK GECIS - her tick, her oyuncu icin cagrilir.
 *
 * "Uzerine basinca isinlanma" tuzagi: varis noktasi donus gecidinin icinde
 * kalirsa oyuncu ileri-geri savrulur. Bunu zaman asimiyla degil, DURUM ile
 * cozuyoruz: geldigin gecitten bir kez CIKMADAN o gecit tekrar tetiklenmez.
 */
export function checkWalkPortals(scene, player, now) {
  if (!scene.map.walkPortals.length) return;

  const inside = walkPortalAt(scene, player.x, player.y);
  if (!inside) { player.standingPortalId = null; return; }

  if (player.standingPortalId === inside.id) return;   // henuz disari cikmadi
  player.standingPortalId = inside.id;

  if (!inside.to) return;                              // hedefi olmayan gecit = olu
  if (now < player.portalCooldownUntil) return;

  scene.world?.queueTravel(player, scene, inside, 'walk');
}

/**
 * KAPIDAN GIRIS - istemci E'ye bastiginda gelir.
 * Istemci sadece HANGI KAPI oldugunu soyler; gerisini sunucu dogrular.
 */
export function requestUsePortal(scene, player, portalId) {
  korumaBitir(player);
  const portal = scene.map.portal(portalId);
  if (!portal) return fail(player, ERR.NOT_FOUND);
  if (portal.mode !== 'use') return fail(player, ERR.INVALID);
  if (!portal.to) return fail(player, ERR.NO_PORTAL);

  // ANTI-CHEAT: uzaktan kapi acilmaz
  if (dist(player.x, player.y, portal.cx, portal.cy) > PORTAL_USE_RANGE) return fail(player, ERR.TOO_FAR);
  if (Date.now() < player.portalCooldownUntil) return false;

  scene.world?.queueTravel(player, scene, portal, 'use');
  return true;
}

/* ==========================================================================
 * GECISIN KENDISI
 * ========================================================================== */

/**
 * Oyuncuyu bir sahneden digerine tasir.
 *
 * DIKKAT: Bu fonksiyon sahne tick'inin ORTASINDA cagrilmaz. World tick sonunda
 * kuyrugu bosaltir - yoksa oyuncu listesi uzerinde donerken listeyi degistirmis
 * oluruz ve ayni tick icinde iki kez islenebilir.
 */
export function executeTravel(world, { player, fromScene, portal, via }) {
  // Kuyruga girdikten sonra baglantisi kopmus olabilir
  if (player.removed || !fromScene.players.has(player.id)) return;

  const toScene = world.scenes.get(portal.to);
  if (!toScene) {
    console.error(`[portal] ${fromScene.id}/${portal.name} -> "${portal.to}" sahnesi yok`);
    return fail(player, ERR.NO_PORTAL);
  }

  /**
   * Varis noktasi iki sekilde gelebilir:
   *   toEntry : haritadaki bir "entry" objesinin adi (normal gecitler)
   *   at      : dogrudan koordinat (ulasim - hedef DURAGIN kendi konumu;
   *             her istasyon icin haritaya ayrica entry objesi koymak
   *             gereksiz tekrar olurdu, bkz. server/game/travel.js)
   */
  const entry = portal.at
    ? { x: portal.at.x, y: portal.at.y, facing: portal.at.facing || 'down' }
    : resolveEntry(toScene, portal.toEntry);

  fromScene.cancelAction(player, 'travel');
  fromScene.removePlayer(player);

  /* Sahne degistiren oyuncu TEMIZ baslar:
   *  - known : eski sahnenin entity'lerini "biliyor" sanmasin (istemci de siler)
   *  - inputQueue : eski sahnede basilmis tuslar yeni sahnede uygulanmasin
   *  - chunkKey : null olmazsa yeni sahnenin chunk indeksine hic girmez
   *  - _last : delta karsilastirmasi sifirdan bassin                          */
  player.known.clear();
  player.inputQueue.length = 0;
  player.chunkKey = null;
  player._last = null;
  player.removed = false;

  player.x = entry.x;
  player.y = entry.y;
  if (entry.facing) player.facing = entry.facing;

  toScene.addPlayer(player);              // findFreeSpot burada calisir
  varis(player);
  // Kesif sisi: eskisini kaydet, yenisini yukle (bkz. explore.js)
  fogEnter(player, toScene);
  player.session.sceneId = toScene.id;

  // Geldigin gecidin uzerine dustuysen, cikana kadar tekrar tetiklenmesin
  const landed = walkPortalAt(toScene, player.x, player.y);
  player.standingPortalId = landed ? landed.id : null;
  player.portalCooldownUntil = Date.now() + PORTAL_COOLDOWN_MS;
  player.inputBlockedUntil = Date.now() + TRAVEL_INPUT_GRACE_MS;

  // Hemen kaydet: gecis anindaki bir cokus oyuncuyu iki sahne arasinda birakmasin
  world.savePlayer(player, toScene.id);

  player.session.send(S2C.SCENE_CHANGE, {
    // Yeni sahnenin arazi sinirlari da sahne bilgisiyle gelir (BLOK E1)
    scene: { ...toScene.netInfo(), ...plotsInfo(toScene), ...fogInfo(toScene, player) },
    you: { x: player.x, y: player.y, f: DIR_INDEX[player.facing] ?? 0 },
    via,
  });
  // Varis yazilari (bayilma) haritadan SONRA gider: istemci onlari sahne karti kapaninca gosterir
  for (const b of portal.bildirimler ?? []) player.session.send(S2C.TOAST, b);

  console.log(`[gecit] ${player.name}: ${fromScene.id} -> ${toScene.id} (${portal.name}, ${via})`);
  return true;
}

/* ==========================================================================
 * ACILIS DOGRULAMASI
 * ========================================================================== */

/**
 * Butun sahneler yuklendikten SONRA calisir: kirik gecit varsa sunucu daha
 * acilirken net bir hatayla soyler (data/*.json dogrulamasiyla ayni felsefe).
 */
export function validatePortals(world) {
  const err = [];
  const warn = [];
  let live = 0;

  for (const scene of world.scenes.values()) {
    for (const p of scene.map.portals) {
      const where = `${scene.id}/${p.name}`;

      // Kapali sahneye giden gecit: sessizce atlanir (ne hata ne olu gecit).
      if (p.to && world.content.kapaliSahneler?.has(p.to)) continue;

      if (!p.to) { warn.push(`${where}: "to" özelliği yok - geçit şu an ölü`); continue; }

      const target = world.scenes.get(p.to);
      if (!target) {
        err.push(`${where}: "${p.to}" adlı sahne data/scenes.json içinde yok`);
        continue;
      }
      if (p.toEntry && !target.map.findEntry(p.toEntry)) {
        err.push(`${where}: "${p.to}" sahnesinde "${p.toEntry}" adlı entry objesi yok`);
        continue;
      }
      if (p.mode === 'walk' && p.isPoint) {
        err.push(`${where}: yürüyerek geçilen geçit DİKDÖRTGEN olmalı (nokta konmuş)`);
        continue;
      }
      live++;
    }
  }

  for (const w of warn) console.warn(`[portal] ${w}`);
  if (err.length) {
    throw new Error(`GEÇİT DOĞRULAMA HATASI (${err.length}):\n  - ${err.join('\n  - ')}`);
  }
  console.log(`[portal] ${live} calisan gecit, ${warn.length} olu gecit`);
}
