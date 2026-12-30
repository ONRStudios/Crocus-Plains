/**
 * server/game/travel.js
 * ---------------------------------------------------------------------------
 * ULASIM - AT ARABASI VE KARAVAN
 *
 * BLOK B (ULASIM): tramvay iptal edildi, tona fazla ileri teknoloji kaciyordu.
 * Yerine TEK TIP istasyon ve iki hat:
 *
 *   sehir ici  (at arabasi) : ayni haritadaki duraklar        UCUZ
 *   sehir disi (karavan)    : baska haritalardaki duraklar    ORTA
 *
 * Istasyonlarin gorunusu AYNI - dunyada tek bir sprite var. Fark sadece
 * acilan menude: hangi hattı sectiysen o hattin resmi cikar.
 *
 * TASARIM: HER ISTASYON AYNI ZAMANDA BIR DURAKTIR.
 *   Ayri bir "durak listesi" tutmuyoruz. Haritaya bir istasyon koydugun an
 *   o nokta hem kalkis hem varis olur. Yeni sehir/arazi bolgesi geldiginde
 *   yapilacak tek sey haritaya istasyon objesi koymak - burasi degismez.
 *
 * HAT SECIMI VERI DEGIL, KONUM ISIDIR:
 *   Ayni sahnedeki durak  -> sehir ici (at arabasi)
 *   Baska sahnedeki durak -> sehir disi (karavan)
 *   Boylece "bu durak hangi hatta?" diye elle isaretlemek gerekmez.
 *
 * YETKILI SUNUCU: istemci "su duraga gitmek istiyorum" der. Ucreti, mesafeyi,
 * varis koordinatini ve akce kontrolunu SUNUCU yapar.
 * ---------------------------------------------------------------------------
 */
import { INTERACT_RANGE, TILE_SIZE } from '../../shared/constants.js';
import { istasyonUzakligi, istasyonMenzili } from '../../shared/stations.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { Station } from './entities.js';
import { logTransaction } from '../db/repositories.js';

function fail(player, code) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code });
  return false;
}

/** Bir istasyon tanimi ulasim istasyonu mu? (data/stations.json -> travel) */
const isCoach = (e) => e instanceof Station && e.def?.travel === true;

/** Duragin varis noktasi: istasyonun 1 tile guneyi - ustune dusme. */
export const arrivalOf = (station) => ({ x: station.x, y: station.y + TILE_SIZE });

/* ==========================================================================
 * DURAK TOPLAMA
 * ========================================================================== */

/** Butun sahnelerdeki ulasim duraklari. */
export function allStops(world) {
  const out = [];
  for (const scene of world.scenes.values()) {
    for (const e of scene.entities.values()) {
      if (isCoach(e)) out.push({ scene, station: e });
    }
  }
  return out;
}

/**
 * Acilista dogrulama: tek basina kalan durak ISE YARAMAZ.
 * Bir sahnede tek durak varsa sehir ici hatti bostur; dunyada tek durak
 * varsa hicbir hat calismaz. Sunucuyu dusurmuyoruz ama haber veriyoruz.
 */
export function validateStops(world) {
  const stops = allStops(world);
  if (!stops.length) return;

  const perScene = new Map();
  for (const s of stops) perScene.set(s.scene.id, (perScene.get(s.scene.id) || 0) + 1);

  const yalniz = [...perScene.entries()].filter(([, n]) => n < 2).map(([id]) => id);
  if (yalniz.length && perScene.size < 2) {
    console.warn('[ulasim] hicbir hat calismiyor: en az iki durak gerekiyor');
  } else if (yalniz.length) {
    console.warn(`[ulasim] sehir ici hatti bos olan sahneler: ${yalniz.join(', ')} (tek durak var)`);
  }
  console.log(`[ulasim] ${stops.length} durak, ${perScene.size} sahne`);
}

/* ==========================================================================
 * MENU
 * ========================================================================== */

/**
 * Bir istasyonda acilan menu.
 * Ayni sahnedeki duraklar sehir ici, digerleri sehir disi hattina duser.
 */
export function buildMenu(world, scene, player, station) {
  const cfg = world.content.travel;
  const varisNoktalari = [];

  for (const { scene: s, station: st } of allStops(world)) {
    if (st.id === station.id && s.id === scene.id) continue;      // kendisi
    const line = s.id === scene.id ? 'city' : 'road';
    varisNoktalari.push({
      stopId: st.id,
      sceneId: s.id,
      name: st.label,
      where: s.id === scene.id ? null : s.def.name,
      line,
      price: cfg.prices[line],
    });
  }

  const lines = cfg.lineOrder.map((id) => ({
    id,
    name: cfg.lines[id].name,
    image: cfg.lines[id].image,
    note: cfg.lines[id].note,
    stops: varisNoktalari.filter((d) => d.line === id)
      .sort((a, b) => a.name.localeCompare(b.name, 'tr')),
  }));

  return { stationId: station.id, name: station.label, coins: player.coins, lines };
}

/** Etkilesim: ulasim istasyonuna basildi. */
export function openTravel(world, scene, player, station) {
  player.session.send(S2C.PROGRESS, { active: false });
  player.session.send(S2C.TRAVEL, buildMenu(world, scene, player, station));
  return true;
}

/* ==========================================================================
 * YOLCULUK
 * ========================================================================== */
export function requestTravel(world, scene, player, { stationId, stopId }) {
  // 1) Gercekten bir istasyonun yaninda miyiz? (ANTI-CHEAT: uzaktan seyahat yok)
  const from = scene.entities.get(stationId | 0);
  if (!isCoach(from)) return fail(player, ERR.NOT_FOUND);
  // Menzil, menuyu acan kuralin aynisi (actions.js openStation)
  if (istasyonUzakligi(player.x, player.y, from.x, from.y, from.def)
    > istasyonMenzili(from.def, INTERACT_RANGE + 8)) return fail(player, ERR.TOO_FAR);

  // 2) Hedef durak var mi?
  const hedef = allStops(world).find((s) => s.station.id === (stopId | 0));
  if (!hedef) return fail(player, ERR.NO_ROUTE);
  if (hedef.station.id === from.id) return fail(player, ERR.INVALID);

  // 3) Ucret - FIYAT ISTEMCIDEN GELMEZ
  const line = hedef.scene.id === scene.id ? 'city' : 'road';
  const ucret = world.content.travel.prices[line];
  if (player.coins < ucret) return fail(player, ERR.NO_COINS);

  // 4) Devam eden is varsa iptal (toplama/uretim ortasinda isinlanma olmasin)
  if (player.action) scene.cancelAction(player, 'travel');

  /**
   * Gecis motorunu yeniden kullaniyoruz: executeTravel bir "gecit benzeri"
   * nesne bekliyor. Varis noktasi haritadaki bir entry degil, HEDEF DURAGIN
   * KENDI KONUMU - o yuzden toEntry yerine dogrudan koordinat veriyoruz.
   */
  const varis = arrivalOf(hedef.station);
  const sirada = world.queueTravel(player, scene, {
    to: hedef.scene.id,
    toEntry: null,
    at: varis,                          // executeTravel bunu entry'ye tercih eder
    name: `coach:${hedef.station.label}`,
  }, 'coach');
  if (!sirada) return false;            // zaten yolda: ikinci istek ucret almaz

  player.coins -= ucret;
  logTransaction({
    kind: 'travel', characterId: player.characterId, coins: -ucret,
    detail: { line, from: scene.id, to: hedef.scene.id, stop: hedef.station.label },
  });

  player.session.send(S2C.TOAST, {
    text: `${hedef.station.label} - ${ucret} akçe`, kind: 'info',
  });
  return true;
}
