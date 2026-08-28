/**
 * server/game/actions.js
 * ---------------------------------------------------------------------------
 * OYUNCU EYLEMLERI - hepsi SUNUCUDA dogrulanir.
 *
 * Istemci "su agaci kesmek istiyorum" der. Mesafeyi, aleti, ugras seviyesini,
 * envanter yerini, sureyi ve dusen esyayi SUNUCU belirler. Istemciden gelen
 * hicbir sayi (hasar, miktar, sure, konum) dikkate alinmaz.
 * ---------------------------------------------------------------------------
 */
import { INTERACT_RANGE, ENTITY, EQUIP_SLOTS } from '../../shared/constants.js';
import { gatherDuration, craftDuration, bonusYieldChance, mitigate } from '../../shared/formulas.js';
import { dist } from '../../shared/movement.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { ResourceNode, Mob, Npc, Station } from './entities.js';
import { logTransaction } from '../db/repositories.js';
import { openTravel } from './travel.js';
import { sellPriceOf } from './shop.js';
import { applyEffect, tickEffects } from './effects.js';

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}

function inRange(player, target, extra = 0) {
  return dist(player.x, player.y, target.x, target.y) <= INTERACT_RANGE + extra;
}

/* ==========================================================================
 * ETKILESIM DAGITICI
 * ========================================================================== */
export function handleInteract(scene, player, { targetId }) {
  const target = scene.entities.get(targetId | 0);
  if (!target) return fail(player, ERR.NOT_FOUND);

  if (target instanceof ResourceNode) return startGather(scene, player, target);
  if (target instanceof Mob) return attackMob(scene, player, target);
  if (target instanceof Npc) return talkToNpc(scene, player, target);
  if (target instanceof Station) return openStation(scene, player, target);
  if (target.type === ENTITY.DROP) return pickupDrop(scene, player, target);
  return fail(player, ERR.INVALID);
}

/* ==========================================================================
 * TOPLAMA
 * ========================================================================== */
export function startGather(scene, player, node) {
  const def = node.def;

  if (player.action) return fail(player, ERR.BUSY);
  if (node.state !== 'full') return fail(player, ERR.DEPLETED);
  if (!inRange(player, node, 6)) return fail(player, ERR.TOO_FAR);
  if (node.gatheredBy && node.gatheredBy !== player.id) return fail(player, ERR.BUSY);

  const level = player.skills.level(def.skill);
  if (level < (def.reqLevel ?? 1)) {
    return fail(player, ERR.LOW_LEVEL, { need: def.reqLevel, skill: def.skill });
  }

  // Alet cantadaysa kendiliginden ele alinir; hic yoksa is reddedilir.
  let toolPower = 0;
  if (def.tool) {
    const t = player.inventory.ensureTool(def.tool);
    if (t.power < 0) return fail(player, ERR.NO_TOOL, { tool: def.tool });
    toolPower = t.power;
    if (t.equipped) {
      player.dirtyInventory = true;
      player.refreshVitals();               // elde alet degisti -> statlar tazelensin
      const toolName = scene.content.item(player.inventory.equip.mainhand.item)?.name ?? def.tool;
      player.session.send(S2C.TOAST, { text: `${toolName} eline alindi`, kind: 'info' });
    }
  }

  const primary = def.yields?.[0]?.item;
  if (primary && player.inventory.spaceFor(primary, 1) < 1) return fail(player, ERR.NO_SPACE);

  // Toplama hizi: ekipman + AKTIF ETKILER (ac oyuncu yavas toplar - BLOK C)
  const ms = gatherDuration(def.gatherMs, level, toolPower, player.cachedStats.gatherSpeed);
  const now = Date.now();

  node.gatheredBy = player.id;
  player.facing = facingToward(player, node);
  player.action = {
    kind: 'gather',
    targetId: node.id,
    startedAt: now,
    endsAt: now + ms,
    repeat: true,
    onComplete: completeGather,
  };
  player.session.send(S2C.PROGRESS, {
    active: true, kind: 'gather', targetId: node.id,
    startedAt: now, endsAt: now + ms, label: def.name,
  });
  return true;
}

function completeGather(scene, player, action) {
  const node = scene.entities.get(action.targetId);
  player.action = null;

  if (!(node instanceof ResourceNode) || node.state !== 'full') {
    player.session.send(S2C.PROGRESS, { active: false });
    return;
  }
  if (!inRange(player, node, 8)) {
    node.gatheredBy = null;
    player.session.send(S2C.PROGRESS, { active: false });
    return fail(player, ERR.TOO_FAR);
  }

  const def = node.def;
  const level = player.skills.level(def.skill);
  const bonus = bonusYieldChance(level, def.reqLevel ?? 1);
  const gained = [];

  for (const y of def.yields || []) {
    if (Math.random() > (y.chance ?? 1)) continue;
    let qty = y.min + Math.floor(Math.random() * (y.max - y.min + 1));
    if (Math.random() < bonus) qty += 1;
    if (qty <= 0) continue;

    const left = player.inventory.add(y.item, qty);
    if (left > 0) scene.spawnDrop(y.item, left, player.x, player.y, player.characterId);
    gained.push({ item: y.item, qty });
    logTransaction({ kind: 'gather', characterId: player.characterId, itemId: y.item, qty, detail: { node: def.id } });
  }

  // XP
  const xp = player.skills.grantScaled(def.skill, def.xp, def.reqLevel ?? 1);
  if (xp) {
    player.session.send(S2C.XP, xp);
    if (xp.levelUp) {
      player.session.send(S2C.TOAST, {
        text: `${scene.content.skills[def.skill].name} seviye ${xp.level}!`, kind: 'levelup',
      });
    }
    player.dirtySkills = true;
  }

  // Alet asinmasi
  if (def.tool && player.inventory.wearMainhand(1)) {
    player.session.send(S2C.TOAST, { text: 'Aletin kirildi!', kind: 'warn' });
  }

  player.dirtyInventory = true;
  player.session.send(S2C.TOAST, {
    text: gained.map((g) => `+${g.qty} ${scene.content.item(g.item)?.name ?? g.item}`).join(', '),
    kind: 'loot',
  });

  const depleted = node.consume();
  node.gatheredBy = null;
  player.session.send(S2C.PROGRESS, { active: false });

  // Otomatik tekrar: node hala doluysa ve oyuncu yerinden kalkmadiysa devam
  if (!depleted && action.repeat && !player.moving) startGather(scene, player, node);
}

/* ==========================================================================
 * SAVAS  (zorunlu degil - isteyen hic dovusmeden oynayabilir)
 * ========================================================================== */
export function attackMob(scene, player, mob) {
  if (!mob.isAlive()) return fail(player, ERR.NOT_FOUND);

  const now = Date.now();
  if (now < player.attackReadyAt) return false;

  const mainDef = player.inventory.equippedDefs().mainhand;
  const attackMs = mainDef?.stats?.attackMs ?? 1000;
  const range = mainDef?.stats?.range ?? 24;
  const skillId = mainDef?.skill ?? 'one_handed';

  if (dist(player.x, player.y, mob.x, mob.y) > range + 8) return fail(player, ERR.TOO_FAR);

  if (player.action) scene.cancelAction(player, 'attack');

  player.facing = facingToward(player, mob);
  player.attackReadyAt = now + attackMs;

  /* Hasar KARAKTER PENCERESINDEKI sayidan gelir (shared/stats.js): silah +
   * o silahin ugras seviyesi + aktif etkiler. Buradaki tek fark hedefin zirhi.
   * Boylece "pencerede 9 yaziyor ama 4 vuruyor" durumu olmaz. */
  const buyuSilahi = mainDef?.skill === 'magic';
  const ham = buyuSilahi ? player.cachedStats.magicDamage : player.cachedStats.physicalDamage;
  const dmg = mitigate(ham, mob.def.armor ?? 0);
  mob.hp -= dmg;
  mob.lastHitBy = player.id;
  mob.targetId = player.id;
  mob.ai = 'chase';
  mob.nextThinkAt = 0;

  scene.broadcastNear(mob.x, mob.y, S2C.TOAST, { text: `${mob.def.name}: -${dmg}`, kind: 'hit', x: mob.x, y: mob.y });

  if (mob.hp <= 0) {
    mob.hp = 0;
    mob.deadUntil = now + (mob.def.respawnMs ?? 60000);
    mob.ai = 'dead';
    mob.targetId = null;
    // Les yol kesmesin: engel kalkmazsa oldurdugun yerde gorunmez bir duvar kalir
    scene.refreshBlocker(mob);

    for (const l of mob.def.loot || []) {
      if (l.skill && player.skills.level(l.skill) < 1) continue;
      if (Math.random() > (l.chance ?? 1)) continue;
      const qty = l.min + Math.floor(Math.random() * (l.max - l.min + 1));
      if (qty > 0) scene.spawnDrop(l.item, qty, mob.x, mob.y, player.characterId);
    }
    const xp = player.skills.grantScaled(mob.def.xpSkill || skillId, mob.def.xp, 1);
    if (xp) { player.session.send(S2C.XP, xp); player.dirtySkills = true; }
  }
  return true;
}

/* ==========================================================================
 * NPC / ISTASYON
 * ========================================================================== */
export function talkToNpc(scene, player, npc) {
  if (!inRange(player, npc, 4)) return fail(player, ERR.TOO_FAR);
  const dialog = npc.def.dialog;
  if (!dialog) return fail(player, ERR.INVALID);
  player.session.send(S2C.DIALOG, {
    npcId: npc.id, npcKind: npc.def.id, name: npc.def.name,
    node: dialog.root, hasShop: !!npc.def.shop,
  });
  return true;
}

export function handleDialog(scene, player, { npcId, option }) {
  const npc = scene.entities.get(npcId | 0);
  if (!(npc instanceof Npc)) return fail(player, ERR.NOT_FOUND);
  if (!inRange(player, npc, 8)) return fail(player, ERR.TOO_FAR);

  const dialog = npc.def.dialog || {};
  const current = dialog.root;
  const opt = current?.options?.[option | 0];
  if (!opt) { player.session.send(S2C.DIALOG, { npcId, node: null }); return true; }

  if (opt.action === 'open_shop' && npc.def.shop) {
    // Fiyatlari SUNUCU hesaplar - istemci tahmin etmesin diye alis fiyati da gonderilir
    player.session.send(S2C.SHOP, {
      npcId, npcKind: npc.def.id, name: npc.def.name,
      sells: npc.def.shop.sells || [],
      buys: (npc.def.shop.buys || []).map((id) => ({ item: id, price: sellPriceOf(scene.content, id) })),
    });
    return true;
  }
  if (opt.action === 'open_skills') {
    player.session.send(S2C.SKILLS, { lines: player.skills.toNet(), open: true });
    return true;
  }
  const next = opt.goto ? dialog[opt.goto] : null;
  player.session.send(S2C.DIALOG, { npcId, npcKind: npc.def.id, name: npc.def.name, node: next });
  return true;
}

export function openStation(scene, player, station) {
  if (!inRange(player, station, station.def.interactRange ?? 0)) return fail(player, ERR.TOO_FAR);

  // ULASIM DURAGI: uretim istasyonu degil. Menusu tarif degil, sefer gosterir.
  if (station.def.travel) return openTravel(scene.world, scene, player, station);

  const stationKey = station.def.station;
  if (!stationKey) {
    player.session.send(S2C.TOAST, { text: station.def.name, kind: 'info' });
    return true;
  }
  const recipes = scene.content.recipeList.filter((r) => r.station === stationKey).map((r) => r.id);
  player.session.send(S2C.TOAST, { text: `${station.def.name} acildi`, kind: 'info' });
  player.session.send(S2C.PROGRESS, { active: false });
  player.session.send(S2C.STATION, { stationId: station.id, station: stationKey, name: station.def.name, recipes });
  return true;
}

export function pickupDrop(scene, player, drop) {
  if (!inRange(player, drop, 0)) return fail(player, ERR.TOO_FAR);

  /* AKCE CANTAYA GIRMEZ. Yerde bir esya gibi gorunur ama alinca dogrudan
   * cuzdana eklenir - envanterde yer kaplamaz, slot doluysa bile alinir. */
  if (scene.content.isCurrency(drop.item)) {
    player.coins += drop.qty;
    player.session.send(S2C.TOAST, { text: `+${drop.qty} akce`, kind: 'loot' });
    logTransaction({ kind: 'pickup_coin', characterId: player.characterId, coins: drop.qty });
    scene.removeEntity(drop);
    return true;
  }

  const left = player.inventory.add(drop.item, drop.qty);
  if (left === drop.qty) return fail(player, ERR.NO_SPACE);
  drop.qty = left;
  player.dirtyInventory = true;
  if (drop.qty <= 0) scene.removeEntity(drop);
  return true;
}

/* ==========================================================================
 * URETIM (CRAFT)
 * ========================================================================== */
export function handleCraft(scene, player, { recipeId }) {
  if (player.action) return fail(player, ERR.BUSY);

  const recipe = scene.content.recipe(String(recipeId || ''));
  if (!recipe) return fail(player, ERR.NOT_FOUND);

  const level = player.skills.level(recipe.skill);
  if (level < (recipe.reqLevel ?? 1)) return fail(player, ERR.LOW_LEVEL, { need: recipe.reqLevel, skill: recipe.skill });

  // Istasyon yakinliği - SUNUCU kontrol eder
  if (recipe.station) {
    const near = scene.entitiesNear(player.x, player.y, INTERACT_RANGE + 12)
      .some((e) => e instanceof Station && e.def.station === recipe.station);
    if (!near) return fail(player, ERR.NO_STATION, { station: recipe.station });
  }

  if (!player.inventory.hasAll(recipe.inputs || [])) return fail(player, ERR.MISSING_ITEMS);

  for (const o of recipe.outputs || []) {
    if (player.inventory.spaceFor(o.item, o.qty) < o.qty) return fail(player, ERR.NO_SPACE);
  }

  // ANTI-DUPE: malzemeler BASLARKEN alinir, iptal edilirse geri verilir.
  player.inventory.removeAll(recipe.inputs || []);
  player.dirtyInventory = true;

  // URETIM hizi uretim bonusundan gelir (eskiden yanlislikla toplama bonusu okunuyordu)
  const ms = craftDuration(recipe.timeMs, level, player.cachedStats.craftSpeed);
  const now = Date.now();

  player.action = {
    kind: 'craft',
    recipeId: recipe.id,
    refund: recipe.inputs || [],
    startedAt: now,
    endsAt: now + ms,
    onComplete: completeCraft,
  };
  player.session.send(S2C.PROGRESS, {
    active: true, kind: 'craft', recipeId: recipe.id,
    startedAt: now, endsAt: now + ms, label: recipe.name,
  });
  return true;
}

function completeCraft(scene, player, action) {
  const recipe = scene.content.recipe(action.recipeId);
  player.action = null;
  if (!recipe) return;

  for (const o of recipe.outputs || []) {
    const left = player.inventory.add(o.item, o.qty);
    if (left > 0) scene.spawnDrop(o.item, left, player.x, player.y, player.characterId);
    logTransaction({ kind: 'craft', characterId: player.characterId, itemId: o.item, qty: o.qty, detail: { recipe: recipe.id } });
  }

  const xp = player.skills.grantScaled(recipe.skill, recipe.xp, recipe.reqLevel ?? 1);
  if (xp) {
    player.session.send(S2C.XP, xp);
    if (xp.levelUp) {
      player.session.send(S2C.TOAST, { text: `${scene.content.skills[recipe.skill].name} seviye ${xp.level}!`, kind: 'levelup' });
    }
    player.dirtySkills = true;
  }

  player.dirtyInventory = true;
  player.session.send(S2C.PROGRESS, { active: false });
  player.session.send(S2C.TOAST, {
    text: recipe.outputs.map((o) => `+${o.qty} ${scene.content.item(o.item)?.name ?? o.item}`).join(', '),
    kind: 'craft',
  });
}

/* ==========================================================================
 * ENVANTER ISLEMLERI
 * ========================================================================== */
export function handleMoveItem(scene, player, { from, to }) {
  if (player.inventory.move(from | 0, to | 0)) player.dirtyInventory = true;
  else player.dirtyInventory = true;   // istemciyi yine de senkronla
  return true;
}

export function handleDropItem(scene, player, { slot, qty }) {
  const taken = player.inventory.removeFromSlot(slot | 0, Math.max(1, qty | 0));
  if (!taken) return fail(player, ERR.INVALID);
  // Baktigin yone, bir tile onune birak; 3 sn boyunca otomatik toplanmaz
  const off = { down: [0, 14], up: [0, -10], left: [-14, 0], right: [14, 0] }[player.facing] || [0, 14];
  scene.spawnDrop(taken.item, taken.qty, player.x + off[0], player.y + off[1], player.characterId, 3000);
  player.dirtyInventory = true;
  logTransaction({ kind: 'drop', characterId: player.characterId, itemId: taken.item, qty: taken.qty });
  return true;
}

export function handleEquip(scene, player, { slot }) {
  const equipped = player.inventory.equipFromSlot(slot | 0);
  if (!equipped) return fail(player, ERR.INVALID);
  player.dirtyInventory = true;
  player.refreshVitals();                  // zirh/silah degisti -> statlar hemen
  return true;
}

export function handleUnequip(scene, player, { equipSlot }) {
  if (!EQUIP_SLOTS.includes(equipSlot)) return fail(player, ERR.INVALID);
  // Sirt cantasi cikarilinca acilmis slotlar kilitlenir - once bosaltilmali
  if (equipSlot === 'back' && !player.inventory.canRemoveBack()) {
    return fail(player, ERR.NO_SPACE, { message: 'Once cantanin actigi fazladan slotlari bosalt.' });
  }
  if (!player.inventory.unequip(equipSlot)) return fail(player, ERR.NO_SPACE);
  player.dirtyInventory = true;
  player.refreshVitals();
  return true;
}

export function handleUseItem(scene, player, { slot }) {
  const s = player.inventory.slots[slot | 0];
  if (!s) return fail(player, ERR.INVALID);
  const def = scene.content.item(s.item);
  if (!def) return fail(player, ERR.NOT_FOUND);

  // Giyilebilir -> kusan
  if (def.equip) return handleEquip(scene, player, { slot });

  const eff = def.food || def.use;
  if (!eff && !def.buff) return fail(player, ERR.INVALID);

  if (eff?.hp) player.hp = Math.min(player.maxHp, player.hp + eff.hp);
  if (eff?.stamina) player.stamina = Math.min(player.maxStamina, player.stamina + eff.stamina);
  if (eff?.hunger) player.hunger = Math.min(player.maxHunger, player.hunger + eff.hunger);
  if (eff?.recall) { player.x = scene.startPoint.x; player.y = scene.startPoint.y; }

  player.inventory.removeFromSlot(slot | 0, 1);
  player.dirtyInventory = true;
  player.session.send(S2C.TOAST, { text: `${def.name} kullanildi`, kind: 'use' });

  /* BLOK C - IHTIYAC SISTEMI
   * "Yemek bunlari doldurur, BAZILARI GECICI BUFF verir."
   * Hangi yemegin ne verdigi data/items.json -> "buff" alanindadir; icki de
   * ayni yoldan gecer (bir tane cakirkeyif, ikincisi sarhos eder). */
  if (def.buff?.id) applyEffect(player, scene.content, def.buff.id, def.buff.durationMs);

  // Karnin doymasi aclik cezasini ANINDA kaldirsin - bir sonraki tick'i bekleme
  tickEffects(player, scene.content);
  return true;
}

/* ==========================================================================
 * YARDIMCI
 * ========================================================================== */
function facingToward(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'down' : 'up';
  return dx > 0 ? 'right' : 'left';
}
