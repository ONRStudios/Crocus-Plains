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

/** Ad esitligi icin katla: i, I, İ, ı hepsi ayni sinif (Ali = ALI = Alı). */
const adKatla = (ad) => String(ad).toLocaleLowerCase('tr').replace(/ı/g, 'i');

/** Ad baska bir karakterde var mi? Turkce buyuk/kucuk harf (I/i, İ/ı) ayrimi
 *  yapilmadan karsilastirilir. Karakter acilirken calisir, seyrek. */
export function adAlinmisMi(ad) {
  const hedef = adKatla(ad);
  return prep('SELECT name FROM characters').all().some((r) => adKatla(r.name) === hedef);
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
      prep('SELECT id, plot_key, plot_type, tile_x, tile_y, width, height, owner_id FROM plots WHERE scene_id = ?')
        .all(sceneId).map((r) => [r.plot_key, r]),
    );
    const ekle = prep(`INSERT INTO plots (scene_id, plot_key, plot_type, tile_x, tile_y, width, height, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const tasi = prep('UPDATE plots SET plot_type=?, tile_x=?, tile_y=?, width=?, height=? WHERE id=?');

    let eklenen = 0, tasinan = 0;
    for (const d of defs) {
      const r = mevcut.get(d.key);
      const tur = d.type || 'land';
      if (!r) { ekle.run(sceneId, d.key, tur, d.tileX, d.tileY, d.w, d.h, now()); eklenen++; continue; }
      mevcut.delete(d.key);
      if (r.plot_type !== tur || r.tile_x !== d.tileX || r.tile_y !== d.tileY || r.width !== d.w || r.height !== d.h) {
        tasi.run(tur, d.tileX, d.tileY, d.w, d.h, r.id);
        // Zemin metni satir satir, eski ene gore yazili: olcu degisince ise yaramaz
        if (r.width !== d.w || r.height !== d.h) setPlotFloor(r.id, null);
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
  return prep(`SELECT p.id, p.plot_key, p.plot_type, p.tile_x, p.tile_y, p.width, p.height,
                      p.owner_id, p.claimed_at, p.rent_paid_until, p.derelict_since,
                      p.ruins_foreign, p.zemin, c.name AS owner_name
               FROM plots p LEFT JOIN characters c ON c.id = p.owner_id
               WHERE p.scene_id = ?
               ORDER BY p.plot_key`).all(sceneId);
}

/**
 * Bu karakterin ARAZISI (yoksa null). Oyuncu basina en fazla 1 - BLOK E.
 *
 * Kiralik binalarin ic mekani da parsel olarak tutuluyor (E2'nin insa sistemi
 * oldugu gibi calissin diye) ama o bir arazi DEGILDIR: bina kiralamak
 * "arazin var" saydirmamali.
 */
export function plotOwnedBy(characterId) {
  return prep(`SELECT id, scene_id, plot_key, tile_x, tile_y, width, height, claimed_at
               FROM plots WHERE owner_id = ? AND plot_type = 'land' LIMIT 1`).get(characterId) || null;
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
/**
 * @param paidUntil ilk aidat doneminin bitisi. Bunu VERMEZSEN arazi daha
 *   alinir alinmaz gecikmis sayilir ve ilk dakikada yikintiya duser.
 */
export function claimPlot(plotId, characterId, paidUntil = null) {
  /* ruins_foreign'a DOKUNULMAZ: havuza dusmus bir arazide eski sahibin
   * yikintilari duruyor olabilir ve onlar yeni sahibe yabancidir - tamir
   * edemez, sadece sokar. Bayrak son yikinti da sokulunce duser. */
  const r = prep(`UPDATE plots SET owner_id = ?, claimed_at = ?, rent_paid_until = ?,
                                   derelict_since = NULL, zemin = NULL
                  WHERE id = ? AND owner_id IS NULL`)
    .run(characterId, now(), paidUntil, plotId);
  return (r.changes | 0) > 0;
}

/** Arazinin dosenen zemini (shared/parselZemin.js). Yeni sahip topraktan baslar: claimPlot siler. */
export function setPlotFloor(plotId, zemin) {
  prep('UPDATE plots SET zemin = ? WHERE id = ?').run(zemin, plotId);
}

/* ==========================================================================
 * ARAZI YAPILARI  (BLOK E2)
 *
 * Oyuncunun kendi arazisine kurdugu cit/kapi/sandik/tezgah. Haritanin degil
 * OYUNCUNUN esyasi - o yuzden veritabaninda durur, .tmj dosyasinda degil.
 * ========================================================================== */

/** Bir sahnedeki butun yapilar (parsel ve sahip bilgisiyle birlikte). */
export function plotObjectsOfScene(sceneId) {
  return prep(`SELECT o.id, o.plot_id, o.object_id, o.x, o.y, o.state, o.damaged,
                      p.plot_key, p.owner_id, p.ruins_foreign, c.name AS owner_name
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
 * PAZAR STANDLARI  (BLOK E3)
 *
 * Standin YERI haritada, KIRACISI burada. Parsellerle ayni mantik:
 * (scene_id, stall_key) -> owner_id. Standi Tiled'da tasimak kiraciyi
 * degistirmez; tile_x/tile_y/facing sadece haritadan okunan onbellektir.
 * ========================================================================== */

/** Haritadan okunan standlari veritabaniyla esitler. */
export function syncStallDefs(sceneId, defs) {
  return tx(() => {
    const mevcut = new Map(
      prep('SELECT id, stall_key, tile_x, tile_y, facing, owner_id FROM market_stalls WHERE scene_id = ?')
        .all(sceneId).map((r) => [r.stall_key, r]),
    );
    const ekle = prep(`INSERT INTO market_stalls (scene_id, stall_key, tile_x, tile_y, facing, created_at)
                       VALUES (?, ?, ?, ?, ?, ?)`);
    const tasi = prep('UPDATE market_stalls SET tile_x=?, tile_y=?, facing=? WHERE id=?');

    let eklenen = 0, tasinan = 0;
    for (const d of defs) {
      const r = mevcut.get(d.key);
      if (!r) { ekle.run(sceneId, d.key, d.tileX, d.tileY, d.facing, now()); eklenen++; continue; }
      mevcut.delete(d.key);
      if (r.tile_x !== d.tileX || r.tile_y !== d.tileY || r.facing !== d.facing) {
        tasi.run(d.tileX, d.tileY, d.facing, r.id);
        tasinan++;
      }
    }
    const kiracisiVar = [...mevcut.values()].filter((r) => r.owner_id != null).map((r) => r.stall_key);
    return { eklenen, tasinan, kiracisiVar };
  });
}

export function stallsOfScene(sceneId) {
  return prep(`SELECT s.id, s.stall_key, s.tile_x, s.tile_y, s.facing,
                      s.owner_id, s.expires_at, c.name AS owner_name
               FROM market_stalls s LEFT JOIN characters c ON c.id = s.owner_id
               WHERE s.scene_id = ? ORDER BY s.stall_key`).all(sceneId);
}

/** Bu karakterin kiraladigi standlar (sinir koymak istersen buradan bakilir). */
export function stallsOwnedBy(characterId) {
  return prep('SELECT id, scene_id, stall_key FROM market_stalls WHERE owner_id = ?').all(characterId);
}

/**
 * Standi kiraya verir.
 * YARIS KOSULU: guncelleme sadece stant HALA BOSSA gecerli - ayni anda iki
 * kisi kiralarsa ikincisi 0 satir gunceller ve reddedilir.
 */
export function rentStall(stallId, characterId, expiresAt) {
  const r = prep(`UPDATE market_stalls SET owner_id = ?, rented_at = ?, expires_at = ?
                  WHERE id = ? AND owner_id IS NULL`)
    .run(characterId, now(), expiresAt, stallId);
  return (r.changes | 0) > 0;
}

/** Kiraciligi bitirir. MALLAR STANTTA KALIR - toplamayan kaybeder (BLOK E). */
export function releaseStall(stallId) {
  prep('UPDATE market_stalls SET owner_id = NULL, rented_at = NULL, expires_at = NULL WHERE id = ?')
    .run(stallId);
}

/* --- Tezgahtaki mallar --------------------------------------------------- */
export function listingsOfStall(stallId) {
  return prep(`SELECT id, item_id, qty, unit_price, meta, listed_at
               FROM market_listings WHERE stall_id = ? ORDER BY id`).all(stallId);
}

export function allListings(stallIds) {
  if (!stallIds.length) return [];
  const yer = stallIds.map(() => '?').join(',');
  return prep(`SELECT id, stall_id, item_id, qty, unit_price, meta, listed_at
               FROM market_listings WHERE stall_id IN (${yer}) ORDER BY id`).all(...stallIds);
}

export function insertListing({ stallId, itemId, qty, unitPrice, meta = null }) {
  const r = prep(`INSERT INTO market_listings (stall_id, item_id, qty, unit_price, meta, listed_at)
                  VALUES (?, ?, ?, ?, ?, ?)`)
    .run(stallId, itemId, qty, unitPrice, meta ? JSON.stringify(meta) : null, now());
  return Number(r.lastInsertRowid);
}

/**
 * Maldan belirli bir adet dusurur; bitince satiri siler.
 * ANTI-DUPE: dusme SADECE yeterli adet varsa gecerli - iki alici ayni anda
 * son parcayi isterse ikincisi bos doner.
 */
export function takeFromListing(listingId, qty) {
  return tx(() => {
    const row = prep('SELECT id, stall_id, item_id, qty, unit_price, meta FROM market_listings WHERE id = ?').get(listingId);
    if (!row || row.qty < qty) return null;
    if (row.qty === qty) prep('DELETE FROM market_listings WHERE id = ?').run(listingId);
    else prep('UPDATE market_listings SET qty = qty - ? WHERE id = ?').run(qty, listingId);
    return { ...row, meta: row.meta ? JSON.parse(row.meta) : null, taken: qty };
  });
}

export function countListings(stallId) {
  return prep('SELECT COUNT(*) c FROM market_listings WHERE stall_id = ?').get(stallId).c | 0;
}

/** Karakterin cuzdani - satici cevrimdisiyken kullanilmaz ama dursun. */
export function addCoins(characterId, amount) {
  prep('UPDATE characters SET coins = coins + ? WHERE id = ?').run(amount, characterId);
}

/* ==========================================================================
 * KIRALIK BINALAR  (BLOK E4)
 *
 * Binanin YERI haritada, KIRACISI burada. Arazi ve standlarla ayni mantik:
 * (scene_id, building_key) -> owner_id. Binayi Tiled'da tasimak kiraciyi
 * degistirmez.
 * ========================================================================== */

/** Haritadan okunan binalari veritabaniyla esitler. */
export function syncBuildingDefs(sceneId, defs) {
  return tx(() => {
    const mevcut = new Map(
      prep('SELECT id, building_key, indoor_scene, tier, tile_x, tile_y, owner_id FROM buildings WHERE scene_id = ?')
        .all(sceneId).map((r) => [r.building_key, r]),
    );
    const ekle = prep(`INSERT INTO buildings (scene_id, building_key, indoor_scene, tier, tile_x, tile_y, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const tazele = prep('UPDATE buildings SET indoor_scene=?, tier=?, tile_x=?, tile_y=? WHERE id=?');

    let eklenen = 0, degisen = 0;
    for (const d of defs) {
      const r = mevcut.get(d.key);
      if (!r) { ekle.run(sceneId, d.key, d.indoor, d.tier, d.tileX, d.tileY, now()); eklenen++; continue; }
      mevcut.delete(d.key);
      if (r.indoor_scene !== d.indoor || r.tier !== d.tier || r.tile_x !== d.tileX || r.tile_y !== d.tileY) {
        tazele.run(d.indoor, d.tier, d.tileX, d.tileY, r.id);
        degisen++;
      }
    }
    const kiracisiVar = [...mevcut.values()].filter((r) => r.owner_id != null).map((r) => r.building_key);
    return { eklenen, degisen, kiracisiVar };
  });
}

export function buildingsOfScene(sceneId) {
  return prep(`SELECT b.id, b.building_key, b.indoor_scene, b.tier, b.tile_x, b.tile_y,
                      b.owner_id, b.rented_at, b.paid_until, c.name AS owner_name
               FROM buildings b LEFT JOIN characters c ON c.id = b.owner_id
               WHERE b.scene_id = ? ORDER BY b.building_key`).all(sceneId);
}

/** Bu karakterin kiraladigi binalar (oyuncu basina sinir icin). */
export function buildingsOwnedBy(characterId) {
  return prep('SELECT id, scene_id, building_key, indoor_scene, paid_until FROM buildings WHERE owner_id = ?')
    .all(characterId);
}

/**
 * Binayi kiraya verir.
 * YARIS KOSULU: guncelleme sadece bina HALA BOSSA gecerli.
 */
export function rentBuilding(buildingId, characterId, paidUntil) {
  const r = prep(`UPDATE buildings SET owner_id = ?, rented_at = ?, paid_until = ?
                  WHERE id = ? AND owner_id IS NULL`)
    .run(characterId, now(), paidUntil, buildingId);
  return (r.changes | 0) > 0;
}

export function extendBuilding(buildingId, paidUntil) {
  prep('UPDATE buildings SET paid_until = ? WHERE id = ?').run(paidUntil, buildingId);
}

/** Kiraciligi bitirir. IC MEKANDAKI YAPILAR YERINDE KALIR (bkz. data/buildings.json). */
export function releaseBuilding(buildingId) {
  prep('UPDATE buildings SET owner_id = NULL, rented_at = NULL, paid_until = NULL WHERE id = ?')
    .run(buildingId);
}

/** Bir ic mekan parselinin sahibini dogrudan yazar (kiracilik degisince). */
export function setPlotOwner(sceneId, plotKey, characterId) {
  prep('UPDATE plots SET owner_id = ?, claimed_at = ? WHERE scene_id = ? AND plot_key = ?')
    .run(characterId, characterId ? now() : null, sceneId, plotKey);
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

export function deleteWorldState(key) {
  prep('DELETE FROM world_state WHERE key = ?').run(key);
}

/**
 * Bir sahnenin parsellerinin kira ve yikinti saatlerini ms kadar ileri alir
 * (sahne kapali kaldigi sure icin). NULL saatler NULL kalir. Degisen satir sayisi.
 */
export function shiftPlotTimes(sceneId, ms) {
  const r = prep(`UPDATE plots SET rent_paid_until = rent_paid_until + ?,
                  derelict_since = derelict_since + ? WHERE scene_id = ?`).run(ms, ms, sceneId);
  return Number(r.changes);
}

/* ==========================================================================
 * ARAZI AIDATI VE YIKINTI
 *
 * Aidat odenmeyen arazi YIKINTIYA duser: uzerindeki butun yapilar "damaged"
 * olur (kilitler tutmaz, yikik cizilir) ama arazi HALA SAHIBININDIR - pencere
 * boyunca odeyip kurtarabilir. Pencere dolarsa arazi elden gider.
 * ========================================================================== */

/** Aidat odendi: yikinti kalkar, sure ileri atilir. */
export function payPlotUpkeep(plotId, paidUntil) {
  prep('UPDATE plots SET rent_paid_until = ?, derelict_since = NULL WHERE id = ?')
    .run(paidUntil, plotId);
}

/**
 * Arazi yikintiya dustu.
 * Yapilarin hepsi TEK sorguyla isaretlenir - binlerce satiri tek tek yazmak
 * gereksiz olurdu.
 */
export function markPlotDerelict(plotId, now) {
  tx(() => {
    prep('UPDATE plots SET derelict_since = ? WHERE id = ?').run(now, plotId);
    prep('UPDATE plot_objects SET damaged = 1 WHERE plot_id = ?').run(plotId);
  });
}

/**
 * Yikinti penceresi doldu: arazi elden gider.
 * Yapilar YERINDE KALIR ama artik YABANCI yikintidir - yeni sahip onlari
 * tamir edemez, sadece sokup kendi duzenini kurar. "Miras" hissini engelleyen
 * kural bu; obje basina "kim kurdu" tutmaya gerek birakmiyor.
 */
export function releasePlotToPool(plotId) {
  prep(`UPDATE plots SET owner_id = NULL, claimed_at = NULL, rent_paid_until = NULL,
                         derelict_since = NULL, ruins_foreign = 1
        WHERE id = ?`).run(plotId);
}

/** Bina yikintiya dustu (kira odenmedi). */
export function markBuildingDerelict(buildingId, now) {
  prep('UPDATE buildings SET derelict_since = ? WHERE id = ?').run(now, buildingId);
}

/** Bina kirasi odendi: yikinti kalkar. */
export function clearBuildingDerelict(buildingId) {
  prep('UPDATE buildings SET derelict_since = NULL WHERE id = ?').run(buildingId);
}

/** Ic mekandaki yikiklari YABANCI isaretle (yeni kiraci tamir edemez). */
export function setInteriorRuinsForeign(plotId) {
  prep('UPDATE plots SET ruins_foreign = 1, derelict_since = NULL WHERE id = ?').run(plotId);
}

/** Bir yapi onarildi. */
export function repairPlotObject(rowId) {
  prep('UPDATE plot_objects SET damaged = 0 WHERE id = ?').run(rowId);
}

/** Arazide kac yikik yapi kaldi? (hepsi bitince yabanci yikinti bayragi duser) */
export function countDamagedObjects(plotId) {
  return prep('SELECT COUNT(*) c FROM plot_objects WHERE plot_id = ? AND damaged = 1').get(plotId).c | 0;
}

/** Yabanci yikinti bayragini kaldir (yeni sahip hepsini soktu/temizledi). */
export function clearForeignRuins(plotId) {
  prep('UPDATE plots SET ruins_foreign = 0 WHERE id = ?').run(plotId);
}

/* ==========================================================================
 * KESIF SISI  (harita paneli)
 *
 * Karakter basina, sahne basina tek satir. Icerik bir BIT MASKESI (base64) -
 * bkz. shared/fog.js. Kayit yoksa oyuncu orayi hic gezmemis demektir.
 * ========================================================================== */
export function loadExplored(characterId, sceneId) {
  const r = prep('SELECT cells FROM map_explored WHERE character_id = ? AND scene_id = ?')
    .get(characterId, sceneId);
  return r ? r.cells : '';
}

export function saveExplored(characterId, sceneId, cells) {
  prep(`INSERT INTO map_explored (character_id, scene_id, cells, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(character_id, scene_id) DO UPDATE SET
          cells = excluded.cells, updated_at = excluded.updated_at`)
    .run(characterId, sceneId, cells, Date.now());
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
