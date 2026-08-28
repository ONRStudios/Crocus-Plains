/**
 * server/db/repositories.js
 * ---------------------------------------------------------------------------
 * TUM SQL BURADA. Oyun mantigi hicbir yerde ham SQL yazmaz.
 * Aşama 2'de PostgreSQL'e gecerken degisecek tek dosya (ve database.js).
 * ---------------------------------------------------------------------------
 */
import { prep, tx } from './database.js';

const now = () => Date.now();

/* ==========================================================================
 * ICERIK TANIMLARI  (data/*.json -> veritabani)
 * Yeni item/tarif eklemek icin kod degistirmeye gerek yok: JSON'a ekle, yeniden baslat.
 * ========================================================================== */
export function syncItemDefs(items) {
  tx(() => {
    const st = prep(`INSERT INTO items (id, name, category, tier, stack, value, def)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(id) DO UPDATE SET
                       name=excluded.name, category=excluded.category, tier=excluded.tier,
                       stack=excluded.stack, value=excluded.value, def=excluded.def`);
    for (const it of items) {
      st.run(it.id, it.name, it.category ?? null, it.tier ?? 1, it.stack ?? 1, it.value ?? 0, JSON.stringify(it));
    }
  });
  return items.length;
}

export function syncRecipeDefs(recipes) {
  tx(() => {
    const st = prep(`INSERT INTO recipes (id, name, station, skill, req_level, def)
                     VALUES (?, ?, ?, ?, ?, ?)
                     ON CONFLICT(id) DO UPDATE SET
                       name=excluded.name, station=excluded.station, skill=excluded.skill,
                       req_level=excluded.req_level, def=excluded.def`);
    for (const r of recipes) {
      st.run(r.id, r.name, r.station ?? null, r.skill ?? null, r.reqLevel ?? 1, JSON.stringify(r));
    }
  });
  return recipes.length;
}

/* ==========================================================================
 * HESAP
 * ========================================================================== */
export function findOrCreatePlayer({ provider, uid, email = null, displayName = null }) {
  const found = prep('SELECT * FROM players WHERE auth_provider = ? AND auth_uid = ?').get(provider, uid);
  if (found) {
    prep('UPDATE players SET last_login_at = ?, email = COALESCE(?, email), display_name = COALESCE(?, display_name) WHERE id = ?')
      .run(now(), email, displayName, found.id);
    return { ...found, last_login_at: now() };
  }
  const res = prep('INSERT INTO players (auth_provider, auth_uid, email, display_name, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(provider, uid, email, displayName, now(), now());
  return prep('SELECT * FROM players WHERE id = ?').get(res.lastInsertRowid);
}

/* ==========================================================================
 * KARAKTER
 * ========================================================================== */
export function getCharacterByPlayer(playerId) {
  return prep('SELECT * FROM characters WHERE player_id = ? ORDER BY id LIMIT 1').get(playerId) || null;
}

export function getCharacterByName(name) {
  return prep('SELECT * FROM characters WHERE name = ? COLLATE NOCASE').get(name) || null;
}

export function createCharacter({ playerId, name, sceneId, x, y, appearance }) {
  const t = now();
  const res = prep(`INSERT INTO characters (player_id, name, scene_id, x, y, facing, appearance, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, 'down', ?, ?, ?)`)
    .run(playerId, name, sceneId, x, y, JSON.stringify(appearance || {}), t, t);
  return prep('SELECT * FROM characters WHERE id = ?').get(res.lastInsertRowid);
}

export function saveCharacter(c) {
  prep(`UPDATE characters SET scene_id=?, x=?, y=?, facing=?, hp=?, stamina=?, hunger=?,
        coins=?, appearance=?, playtime_ms=?, updated_at=? WHERE id=?`)
    .run(c.sceneId, c.x, c.y, c.facing, c.hp, c.stamina, c.hunger,
         c.coins, JSON.stringify(c.appearance || {}), c.playtimeMs | 0, now(), c.id);
}

/* ==========================================================================
 * UGRASLAR
 * ========================================================================== */
export function loadSkills(characterId) {
  const rows = prep('SELECT skill_id, xp, level FROM skill_lines WHERE character_id = ?').all(characterId);
  const out = {};
  for (const r of rows) out[r.skill_id] = { xp: r.xp, level: r.level };
  return out;
}

export function saveSkills(characterId, skills) {
  tx(() => {
    const st = prep(`INSERT INTO skill_lines (character_id, skill_id, xp, level) VALUES (?, ?, ?, ?)
                     ON CONFLICT(character_id, skill_id) DO UPDATE SET xp=excluded.xp, level=excluded.level`);
    for (const [id, s] of Object.entries(skills)) st.run(characterId, id, s.xp | 0, s.level | 0);
  });
}

/* ==========================================================================
 * ENVANTER / EKIPMAN
 * ========================================================================== */
export function loadInventory(characterId) {
  const rows = prep('SELECT slot, item_id, qty, durability, meta FROM inventory WHERE character_id = ?').all(characterId);
  return rows.map((r) => ({
    slot: r.slot, item: r.item_id, qty: r.qty,
    durability: r.durability ?? null,
    meta: r.meta ? JSON.parse(r.meta) : null,
  }));
}

export function loadEquipment(characterId) {
  const rows = prep('SELECT equip_slot, item_id, durability, meta FROM equipment WHERE character_id = ?').all(characterId);
  const out = {};
  for (const r of rows) out[r.equip_slot] = { item: r.item_id, durability: r.durability ?? null, meta: r.meta ? JSON.parse(r.meta) : null };
  return out;
}

/** Envanteri komple yeniden yazar (slot sayisi kucuk, en guvenli yol). */
export function saveInventory(characterId, slots) {
  tx(() => {
    prep('DELETE FROM inventory WHERE character_id = ?').run(characterId);
    const st = prep('INSERT INTO inventory (character_id, slot, item_id, qty, durability, meta) VALUES (?, ?, ?, ?, ?, ?)');
    slots.forEach((s, i) => {
      if (!s) return;
      st.run(characterId, i, s.item, s.qty, s.durability ?? null, s.meta ? JSON.stringify(s.meta) : null);
    });
  });
}

export function saveEquipment(characterId, equip) {
  tx(() => {
    prep('DELETE FROM equipment WHERE character_id = ?').run(characterId);
    const st = prep('INSERT INTO equipment (character_id, equip_slot, item_id, durability, meta) VALUES (?, ?, ?, ?, ?)');
    for (const [slot, e] of Object.entries(equip)) {
      if (!e) continue;
      st.run(characterId, slot, e.item, e.durability ?? null, e.meta ? JSON.stringify(e.meta) : null);
    }
  });
}

/* ==========================================================================
 * EKONOMI LOGU  (her uretim/tuketim buraya duser -> enflasyon takibi)
 * ========================================================================== */
const txStmtSql = `INSERT INTO transactions (at, kind, character_id, counterparty_id, item_id, qty, coins, detail)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
let _txUyarildi = false;
export function logTransaction({ kind, characterId = null, counterpartyId = null, itemId = null, qty = null, coins = null, detail = null }) {
  /**
   * Log yazamamak OYUNU DURDURMAZ. Bu bir muhasebe kaydidir; veritabani
   * acilmadiysa (ornegin cevrimdisi bir test) ya da yazma hata verirse
   * oyuncunun eylemi yarida kalmamali - bir kere uyarip devam ediyoruz.
   */
  try {
    prep(txStmtSql).run(now(), kind, characterId, counterpartyId, itemId, qty, coins, detail ? JSON.stringify(detail) : null);
  } catch (e) {
    if (!_txUyarildi) {
      _txUyarildi = true;
      console.warn(`[db] ekonomi logu yazilamiyor (${e.message}) - oyun devam ediyor, bu uyari bir kere gosterilir`);
    }
  }
}

/* ==========================================================================
 * DUNYA DURUMU
 * ========================================================================== */
export function getWorldState(key, fallback = null) {
  const r = prep('SELECT value FROM world_state WHERE key = ?').get(key);
  if (!r) return fallback;
  try { return JSON.parse(r.value); } catch { return fallback; }
}

export function setWorldState(key, value) {
  prep(`INSERT INTO world_state (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, JSON.stringify(value));
}

/* ==========================================================================
 * ISTATISTIK (yonetim paneli / debug icin)
 * ========================================================================== */
export function stats() {
  return {
    players: prep('SELECT COUNT(*) c FROM players').get().c,
    characters: prep('SELECT COUNT(*) c FROM characters').get().c,
    items: prep('SELECT COUNT(*) c FROM items').get().c,
    recipes: prep('SELECT COUNT(*) c FROM recipes').get().c,
    transactions: prep('SELECT COUNT(*) c FROM transactions').get().c,
  };
}
