/**
 * server/game/upkeep.js
 * ---------------------------------------------------------------------------
 * ARAZI AIDATI VE YIKINTI
 *
 * NEDEN VAR
 * ---------
 * Arazi tek seferlik bedelle alinsaydi, oynamayi birakan her oyuncunun
 * arazisi sonsuza kadar onun kalirdi; bir sure sonra bolge kimsenin
 * oturmadigi olu parsellerden olusur ve yeni oyuncuya yer kalmazdi.
 *
 * Aidat bir VERGI degil AKTIFLIK SINYALIDIR: oynamayan zaten odemez. Tek
 * mekanizma hem para cikisi hem terk edilmis arazi temizligi yapar - ve
 * "son giris tarihi" diye ayri bir sey tutmaya gerek kalmaz.
 *
 * TEK PENCERE
 * -----------
 * Aidat gunu gecince arazi YIKINTIYA duser ve pencere baslar:
 *   - kilitler tutmaz (yikik kapi acik sayilir), yapilar yikik gorunur,
 *     iceri girilip sandiklar bosaltilabilir
 *   - ama arazi HALA SAHIBININDIR: baskasi alamaz, sahibi de yeni arazi
 *     alamaz, istedigi an odeyip kurtarir
 * Pencere dolarsa arazi elden gider ve havuza duser. Yapilar YERINDE KALIR
 * ama artik YABANCI yikintidir: yeni sahip onlari tamir edemez, sadece
 * sokup kendi duzenini kurar.
 *
 * Once iki kademe tasarlanmisti (once "ek sure", sonra "eski sahibine
 * rezerve") ama ikisi oyuncu acisindan ayni seydi; ustelik ikinci kademede
 * arazi "kimsenin" olunca oyuncu basina 1 arazi kurali delinebiliyordu.
 * ---------------------------------------------------------------------------
 */
import { markPlotDerelict, releasePlotToPool, payPlotUpkeep, repairPlotObject, logTransaction } from '../db/repositories.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { TILE_SIZE, INTERACT_RANGE, ENTITY } from '../../shared/constants.js';
import { dist } from '../../shared/movement.js';
import { netPlot } from './plots.js';

/**
 * Aidat odemenin bedeli.
 * Gecikmisse ceza eklenir ama BIRIKMIS BORC istenmez: uc ay kaybolan
 * oyuncuya 12 haftalik fatura cikarmak geri donusu imkansiz kilardi.
 */
export function upkeepCost(content, plot) {
  const u = content.upkeep;
  if (!u) return 0;
  return u.perPeriod + (plot?.derelictSince ? (u.latePenalty || 0) : 0);
}

/** Aidat ne zaman gecikmis sayilir? (yoksa aidat sistemi kapali demektir) */
export function upkeepDue(content, plot) {
  const u = content.upkeep;
  if (!u || !plot?.ownerId || plot.type !== 'land') return null;
  return plot.rentPaidUntil ?? null;
}

/** Yikinti penceresi ne zaman doluyor? */
export function derelictDeadline(content, plot) {
  const u = content.upkeep;
  if (!u || !plot.derelictSince) return null;
  return plot.derelictSince + u.derelictMin * 60000;
}

/**
 * Bir arazinin durumu - hem sunucu kararlari hem tapu masasi paneli icin.
 *   ok       : aidati odenmis
 *   derelict : gecikti, yikintiya dustu (hala sahibinin)
 */
export function plotStatus(content, plot, now = Date.now()) {
  if (!content.upkeep || !plot?.ownerId || plot.type !== 'land') return 'ok';
  if (plot.derelictSince) return 'derelict';
  return (plot.rentPaidUntil ?? 0) < now ? 'due' : 'ok';
}

/**
 * Bir arazinin yapilarini yikik/saglam yapar.
 * Bellekteki entity'ler de guncellenir - yoksa istemci yeniden baglanana
 * kadar eski hali gorur ve kapi hala kilitli sanir.
 */
export function setPlotObjectsDamaged(scene, plotId, damaged) {
  for (const e of scene.entities.values()) {
    if (e.plotId !== plotId || e.damaged === damaged) continue;
    e.damaged = damaged;
    // Kilit durumu carpismaya da yansir: yikik kapi artik engel degil
    scene.refreshBlocker(e);
  }
}

/**
 * HER SAHNEDE, ARADA BIR: aidati geceni yikintiya dusur, penceresi dolani
 * havuza birak.
 *
 * Saniyede degil dakikada bir bakilir - aidat gunleri GERCEK GUN olcusunde,
 * bir dakikalik gecikmenin hicbir onemi yok.
 */
export function tickUpkeep(world, scene, now) {
  const u = world.content.upkeep;
  if (!u || !scene.plots?.length) return;
  if (now < (scene._nextUpkeepCheck || 0)) return;
  scene._nextUpkeepCheck = now + 60000;

  for (const plot of scene.plots) {
    if (!plot.ownerId || plot.type !== 'land' || !plot.id) continue;

    // 1) Aidat gecikti -> yikintiya dus
    if (!plot.derelictSince && (plot.rentPaidUntil ?? 0) < now) {
      plot.derelictSince = now;
      markPlotDerelict(plot.id, now);
      setPlotObjectsDamaged(scene, plot.id, true);
      scene.broadcast(S2C.PLOTS, { sceneId: scene.id, patch: [netPlot(plot)] });
      console.log(`[arazi] ${scene.id}/${plot.key}: aidat odenmedi, YIKINTIYA dustu (${u.derelictMin / 1440} gun penceresi basladi)`);
      continue;
    }

    // 2) Pencere doldu -> arazi elden gider, yikiklar YABANCI olur
    if (plot.derelictSince && now >= plot.derelictSince + u.derelictMin * 60000) {
      const eskiSahip = plot.ownerName;
      releasePlotToPool(plot.id);
      plot.ownerId = null;
      plot.ownerName = null;
      plot.claimedAt = null;
      plot.rentPaidUntil = null;
      plot.derelictSince = null;
      plot.ruinsForeign = true;
      scene.broadcast(S2C.PLOTS, { sceneId: scene.id, patch: [netPlot(plot)] });
      console.log(`[arazi] ${scene.id}/${plot.key}: yikinti penceresi doldu, arazi havuza dondu (eski sahip: ${eskiSahip || '?'})`);
    }
  }
}

/* ==========================================================================
 * AIDAT ODEME  (tapu memurunda)
 *
 * Arazi sehir merkezinden alinir; aidati da orada odenir. Uzaktan odeme yok -
 * kapida duran memur bir yer olsun ki "vergi dairesine gitmek" bir eylem
 * olsun. Ulasim zaten ucuz (sehir ici at arabasi).
 * ========================================================================== */
export function requestUpkeepPayment(world, scene, player, clerkNear) {
  const content = world.content;
  const u = content.upkeep;
  if (!u) return fail(player, ERR.INVALID);

  // 1) ANTI-CHEAT: tapu memurunun yaninda miyiz?
  if (!clerkNear) return fail(player, ERR.TOO_FAR);

  // 2) Arazisi var mi? (oyuncu basina bir arazi - aramaya gerek yok)
  const bulunan = findOwnedPlot(world, player.characterId);
  if (!bulunan) return fail(player, ERR.NOT_FOUND);
  const { scene: plotScene, plot } = bulunan;

  // 3) Bedel
  const bedel = upkeepCost(content, plot);
  if (player.coins < bedel) return fail(player, ERR.NO_COINS, { need: bedel });

  /* 4) Sure ILERI atilir, sifirlanmaz: erken odeyen oyuncu gun kaybetmesin.
   *    Gecikmisse "simdi"den baslar - gecmise donuk borc yok. */
  const now = Date.now();
  const taban = Math.max(now, plot.rentPaidUntil ?? 0);
  const yeni = taban + u.periodMin * 60000;

  const yikiktiysa = !!plot.derelictSince;
  player.coins -= bedel;
  payPlotUpkeep(plot.id, yeni);
  plot.rentPaidUntil = yeni;
  plot.derelictSince = null;

  logTransaction({
    kind: 'plot_upkeep', characterId: player.characterId, coins: -bedel,
    detail: { scene: plotScene.id, plot: plot.key, late: yikiktiysa },
  });

  /* YIKIKLAR KENDILIGINDEN DUZELMEZ. Aidati odemek araziyi kurtarir; yapilari
   * tek tek onarmak ayri bir is (bkz. requestRepair). Yoksa "odedim, her sey
   * eskisi gibi" olurdu ve yikintinin bir bedeli kalmazdi. */
  plotScene.broadcast(S2C.PLOTS, { sceneId: plotScene.id, patch: [netPlot(plot)] });

  player.session.send(S2C.TOAST, {
    text: yikiktiysa
      ? `Arazi kurtarildi - ${bedel} akce. Yikik yapilari tek tek onarman gerek.`
      : `Aidat odendi - ${bedel} akce.`,
    kind: yikiktiysa ? 'levelup' : 'info',
  });
  console.log(`[arazi] ${player.name}: ${plotScene.id}/${plot.key} aidati odendi (${bedel} akce${yikiktiysa ? ', yikintidan kurtarildi' : ''})`);
  return true;
}

/* ==========================================================================
 * TAMIR
 *
 * Yikik yapiyi onarmak MALZEME ister (insa maliyetinin bir orani). Insa
 * etmek gibi ANINDA olur - isin kendisi malzemeyi toplamaktir.
 *
 * TAMIR SADECE KENDI YIKINTINDIR. Araziyi baskasi aldiysa uzerindeki
 * yikiklar ona yabancidir: sokebilir ama onaramaz. "Miras" hissini engelleyen
 * kural bu - yeni gelen hazir kurulmus bir araziye konmaz.
 * ========================================================================== */
export function requestRepair(world, scene, player, { targetId }) {
  const content = world.content;
  const r = content.repair;
  if (!r) return fail(player, ERR.INVALID);

  const e = scene.entities.get(targetId | 0);
  if (!e || e.type !== ENTITY.BUILD) return fail(player, ERR.NOT_FOUND);
  if (!e.damaged) return fail(player, ERR.INVALID);

  const parsel = scene.plots?.find((p) => p.key === e.plotKey);
  if (!parsel) return fail(player, ERR.NOT_FOUND);
  if (parsel.ownerId !== player.characterId) return fail(player, ERR.NOT_OWNER);
  // Yabanci yikinti: sokebilirsin ama onaramazsin
  if (parsel.ruinsForeign) return fail(player, ERR.NOT_OWNER);
  // Arazi hala yikintidaysa once aidat odenmeli
  if (parsel.derelictSince) return fail(player, ERR.INVALID);

  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + TILE_SIZE * 3) {
    return fail(player, ERR.TOO_FAR);
  }

  const bedel = (e.def.cost || [])
    .map((c) => ({ item: c.item, qty: Math.max(1, Math.ceil(c.qty * r.costRatio)) }));
  if (!player.inventory.hasAll(bedel)) return fail(player, ERR.MISSING_ITEMS, { need: bedel });

  player.inventory.removeAll(bedel);
  player.dirtyInventory = true;

  e.damaged = false;
  repairPlotObject(e.rowId);
  // Onarilan kapi yeniden kilit tutar - carpisma da buna gore tazelenir
  scene.refreshBlocker(e);

  player.session.send(S2C.TOAST, { text: `${e.def.name} onarildi.`, kind: 'info' });
  return true;
}

/** Oyuncunun arazisini butun sahnelerde arar (oyuncu basina bir arazi var). */
function findOwnedPlot(world, characterId) {
  for (const scene of world.scenes.values()) {
    const plot = scene.plots?.find((p) => p.type === 'land' && p.ownerId === characterId);
    if (plot) return { scene, plot };
  }
  return null;
}

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}
