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
 * ARAZI  (BLOK E1)
 *
 * PARSELIN YERI VERITABANINDA DEGIL HARITADADIR. Burada tutulan tile_x/tile_y/
 * width/height sadece haritadan okunan bir ONBELLEKTIR; her acilista tazelenir.
 * Kalici olan tek sey (scene_id, plot_key) -> owner_id baglantisidir. Parseli
 * Tiled'da tasiyinca sahibi degismez, sadece onbellek guncellenir.
 * ========================================================================== */

/**
 * Haritadan okunan parselleri veritabaniyla esitler.
 * @param sceneId sahne kimligi
 * @param defs [{ key, tileX, tileY, w, h }]
 * @returns { eklenen, tasinan, sahipsizKalan } - sahipsizKalan: veritabaninda
 *          olup haritada ARTIK OLMAYAN parseller (silinmez, bildirilir)
 */
export function syncPlotDefs(sceneId, defs) {
  return tx(() => {
    const mevcut = new Map(
      prep('SELECT id, plot_key, tile_x, tile_y, width, height, owner_id FROM plots WHERE scene_id = ?')
        .all(sceneId).map((r) => [r.plot_key, r]),
    );
    const ekle = prep(`INSERT INTO plots (scene_id, plot_key, tile_x, tile_y, width, height, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const tasi = prep('UPDATE plots SET tile_x=?, tile_y=?, width=?, height=? WHERE id=?');

    let eklenen = 0, tasinan = 0;
    for (const d of defs) {
      const r = mevcut.get(d.key);
      if (!r) { ekle.run(sceneId, d.key, d.tileX, d.tileY, d.w, d.h, now()); eklenen++; continue; }
      mevcut.delete(d.key);
      if (r.tile_x !== d.tileX || r.tile_y !== d.tileY || r.width !== d.w || r.height !== d.h) {
        tasi.run(d.tileX, d.tileY, d.w, d.h, r.id);
        tasinan++;
      }
    }
    // Haritadan kalkmis parseller: SILMIYORUZ. Sahibi varsa esyasi/sahipligi
    // durur; Tiled'da objeyi geri koyunca yerine oturur.
    const sahipsizKalan = [...mevcut.values()].filter((r) => r.owner_id != null).map((r) => r.plot_key);
    return { eklenen, tasinan, sahipsizKalan };
  });
}

/** Bir sahnedeki butun parseller + sahip adi. */
export function plotsOfScene(sceneId) {
  return prep(`SELECT p.id, p.plot_key, p.tile_x, p.tile_y, p.width, p.height,
                      p.owner_id, p.claimed_at, c.name AS owner_name
               FROM plots p LEFT JOIN characters c ON c.id = p.owner_id
               WHERE p.scene_id = ?
               ORDER BY p.plot_key`).all(sceneId);
}

/** Bu karakterin arazisi (yoksa null). Oyuncu basina en fazla 1 - BLOK E. */
export function plotOwnedBy(characterId) {
  return prep(`SELECT id, scene_id, plot_key, tile_x, tile_y, width, height, claimed_at
               FROM plots WHERE owner_id = ? LIMIT 1`).get(characterId) || null;
}

export function plotByKey(sceneId, plotKey) {
  return prep('SELECT * FROM plots WHERE scene_id = ? AND plot_key = ?').get(sceneId, plotKey) || null;
}

/**
 * Parseli bu karaktere yazar.
 *
 * YARIS KOSULU (race) KORUMASI: guncelleme SADECE parsel hala bostayken
 * gecerlidir. Ayni anda iki oyuncu ayni parseli isterse ikincisi 0 satir
 * gunceller ve reddedilir - kontrolu okuyup sonra yazmak yetmezdi.
 * @returns true = parsel alindi
 */
export function claimPlot(plotId, characterId) {
  const r = prep('UPDATE plots SET owner_id = ?, claimed_at = ? WHERE id = ? AND owner_id IS NULL')
    .run(characterId, now(), plotId);
  return (r.changes | 0) > 0;
}

/* ==========================================================================
 * ARAZI YAPILARI  (BLOK E2)
 *
 * Oyuncunun kendi arazisine kurdugu cit/kapi/sandik/tezgah. Haritanin degil
 * OYUNCUNUN esyasi - o yuzden veritabaninda durur, .tmj dosyasinda degil.
 * ========================================================================== */

/** Bir sahnedeki butun yapilar (parsel ve sahip bilgisiyle birlikte). */
export function plotObjectsOfScene(sceneId) {
  return prep(`SELECT o.id, o.plot_id, o.object_id, o.x, o.y, o.state,
                      p.plot_key, p.owner_id, c.name AS owner_name
               FROM plot_objects o
               JOIN plots p ON p.id = o.plot_id
               LEFT JOIN characters c ON c.id = p.owner_id
               WHERE p.scene_id = ?
               ORDER BY o.id`).all(sceneId);
}

export function countPlotObjects(plotId) {
  return prep('SELECT COUNT(*) c FROM plot_objects WHERE plot_id = ?').get(plotId).c | 0;
}

export function insertPlotObject({ plotId, objectId, x, y, state = null }) {
  const r = prep(`INSERT INTO plot_objects (plot_id, object_id, x, y, rotation, state)
                  VALUES (?, ?, ?, ?, 0, ?)`)
    .run(plotId, objectId, x, y, state ? JSON.stringify(state) : null);
  return Number(r.lastInsertRowid);
}

export function updatePlotObjectState(id, state) {
  prep('UPDATE plot_objects SET state = ? WHERE id = ?')
    .run(state ? JSON.stringify(state) : null, id);
}

export function deletePlotObject(id) {
  return (prep('DELETE FROM plot_objects WHERE id = ?').run(id).changes | 0) > 0;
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
