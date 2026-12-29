-- ===========================================================================
-- CROCUS PLAINS - VERITABANI SEMASI (SQLite lehcesi)
--
-- Aşama 1: SQLite (kurulum yok, dosya tabanli, node:sqlite ile yerlesik)
-- Aşama 2: Oracle Cloud'da PostgreSQL/MySQL'e tasima. Bu yuzden tum sorgular
--          server/db/repositories.js icinde toplandi - lehce degisince tek dosya.
--
-- ITEM ve RECIPE TANIMLARI: data/*.json dosyalarindan her acilista senkronlanir.
-- Yani yeni icerik eklemek icin ne kod ne de migration gerekir.
-- ===========================================================================

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- --- Hesap ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS players (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  auth_provider TEXT    NOT NULL DEFAULT 'dev',   -- 'dev' | 'firebase'
  auth_uid      TEXT    NOT NULL,                 -- Firebase uid ya da dev takma ad
  email         TEXT,
  display_name  TEXT,
  created_at    INTEGER NOT NULL,
  last_login_at INTEGER,
  banned_until  INTEGER,
  UNIQUE (auth_provider, auth_uid)
);

-- --- Karakter ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS characters (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL UNIQUE,
  scene_id    TEXT    NOT NULL DEFAULT 'meadowbrook',
  x           REAL    NOT NULL,
  y           REAL    NOT NULL,
  facing      TEXT    NOT NULL DEFAULT 'down',
  hp          REAL    NOT NULL DEFAULT 100,
  stamina     REAL    NOT NULL DEFAULT 100,
  hunger      REAL    NOT NULL DEFAULT 100,
  coins       INTEGER NOT NULL DEFAULT 0,
  appearance  TEXT    NOT NULL DEFAULT '{}',      -- JSON: {base, hair}
  playtime_ms INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_characters_player ON characters(player_id);

-- --- Ugras seviyeleri (LEVEL YOK, her ugras ayri) ------------------------
CREATE TABLE IF NOT EXISTS skill_lines (
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  skill_id     TEXT    NOT NULL,
  xp           INTEGER NOT NULL DEFAULT 0,
  level        INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (character_id, skill_id)
);

-- --- Envanter ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory (
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  slot         INTEGER NOT NULL,
  item_id      TEXT    NOT NULL,
  qty          INTEGER NOT NULL,
  durability   INTEGER,
  meta         TEXT,                              -- JSON: kalite, uretici, vs.
  PRIMARY KEY (character_id, slot)
);

CREATE TABLE IF NOT EXISTS equipment (
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  equip_slot   TEXT    NOT NULL,                  -- head|chest|legs|feet|hands|mainhand|offhand|ring|neck
  item_id      TEXT    NOT NULL,
  durability   INTEGER,
  meta         TEXT,
  PRIMARY KEY (character_id, equip_slot)
);

-- --- Icerik tanimlari (data/*.json'dan senkronlanir) ---------------------
CREATE TABLE IF NOT EXISTS items (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  category TEXT,
  tier     INTEGER DEFAULT 1,
  stack    INTEGER DEFAULT 1,
  value    INTEGER DEFAULT 0,
  def      TEXT NOT NULL                          -- tam JSON tanim
);

CREATE TABLE IF NOT EXISTS recipes (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  station  TEXT,
  skill    TEXT,
  req_level INTEGER DEFAULT 1,
  def      TEXT NOT NULL
);

-- --- Arazi / bina --------------------------------------------------------
-- ARAZI (BLOK E1)
--
-- SAHIPLIK KOORDINATA DEGIL ANAHTARA BAGLIDIR.
--   plot_key = Tiled haritasindaki 'plots' obje katmanindaki objenin ADI.
--   tile_x / tile_y / width / height sadece haritadan okunan ONBELLEKTIR;
--   sunucu her acilista haritadan tazeler.
-- Boylece gercek harita cizilirken parselleri Tiled'da suruklemek, buyutmek
-- ya da bastan dizmek SAHIPLIGI BOZMAZ - obje adi ayni kaldigi surece.
CREATE TABLE IF NOT EXISTS plots (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  scene_id     TEXT    NOT NULL,
  plot_key     TEXT    NOT NULL,
  -- 'land'     : tapu masasindan satin alinan arazi (BLOK E1)
  -- 'building' : kiralik binanin IC MEKANI (BLOK E4) - satilik degildir,
  --              sahipligi binanin kiraciligindan gelir
  plot_type    TEXT    NOT NULL DEFAULT 'land',
  tile_x       INTEGER NOT NULL,
  tile_y       INTEGER NOT NULL,
  width        INTEGER NOT NULL,
  height       INTEGER NOT NULL,
  owner_id     INTEGER REFERENCES characters(id) ON DELETE SET NULL,
  claimed_at   INTEGER,
  rent_paid_until INTEGER,
  -- YIKINTI (arazi kirasi): aidat odenmeyince arazi yikintiya duser.
  -- derelict_since : ne zaman yikintiya dustu (null = saglam)
  -- ruins_foreign  : uzerindeki yikiklar BASKASININ mi? 1 ise tamir edilemez,
  --                  sadece sokulur. Arazi yeni birine gecince 1 olur.
  --                  Boylece obje basina "kim kurdu" tutmaya gerek kalmaz.
  derelict_since  INTEGER,
  ruins_foreign   INTEGER NOT NULL DEFAULT 0,
  -- Dosenen zemin (shared/parselZemin.js): satir satir width*height harf; NULL = hepsi toprak
  zemin           TEXT,
  created_at   INTEGER NOT NULL,
  UNIQUE (scene_id, plot_key)
);
CREATE INDEX IF NOT EXISTS idx_plots_owner ON plots(owner_id);

CREATE TABLE IF NOT EXISTS plot_objects (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  plot_id   INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
  object_id TEXT    NOT NULL,                     -- data/*.json tanim kimligi
  x         REAL    NOT NULL,
  y         REAL    NOT NULL,
  rotation  INTEGER NOT NULL DEFAULT 0,
  state     TEXT,                                 -- JSON: buyume asamasi, icerik...
  -- Yikik mi? Arazinin aidati odenmeyince butun yapilari 1 olur; tamir
  -- edildikce tek tek 0'a doner. Yikik kapi KILIT TUTMAZ (bkz. E2).
  damaged   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_plot_objects_plot ON plot_objects(plot_id);

-- KIRALIK BINA (BLOK E4)
--
-- Arazi ve standlarla ayni mantik: binanin YERI haritada, KIRACISI burada.
--   building_key = Tiled 'buildings' katmanindaki objenin ADI
--   indoor_scene = kapinin actigi ic mekan sahnesi
--   tier         = fiyat kademesi (data/buildings.json -> tiers)
-- Kiraci NULL ise bina bostur ve kapisinda "KIRALIK" tabelasi durur.
CREATE TABLE IF NOT EXISTS buildings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  scene_id     TEXT    NOT NULL,
  building_key TEXT    NOT NULL,
  indoor_scene TEXT    NOT NULL,
  tier         TEXT    NOT NULL DEFAULT 'cevre',
  tile_x       INTEGER NOT NULL,
  tile_y       INTEGER NOT NULL,
  owner_id     INTEGER REFERENCES characters(id) ON DELETE SET NULL,
  rented_at    INTEGER,
  paid_until   INTEGER,
  -- Kira odenmeyince bina YIKINTIYA duser (arazi ile ayni model)
  derelict_since INTEGER,
  created_at   INTEGER NOT NULL,
  UNIQUE (scene_id, building_key)
);
CREATE INDEX IF NOT EXISTS idx_buildings_owner ON buildings(owner_id);

-- --- Ekonomi -------------------------------------------------------------
-- PAZAR STANDI (BLOK E3)
--
-- Arazi parselleriyle AYNI mantik: standin YERI haritada, KIRACISI burada.
--   stall_key = Tiled 'stalls' katmanindaki objenin ADI
--   tile_x / tile_y / facing sadece haritadan okunan ONBELLEK
-- Standi Tiled'da tasimak kiraciyi degistirmez. Kiraci yoksa owner_id NULL:
-- stant BOS ve hazir durur (BLOK E: "standlar HAZIR ve BOS olarak dunyada").
CREATE TABLE IF NOT EXISTS market_stalls (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  scene_id    TEXT    NOT NULL,
  stall_key   TEXT    NOT NULL,
  tile_x      INTEGER NOT NULL,
  tile_y      INTEGER NOT NULL,
  facing      TEXT    NOT NULL DEFAULT 'down',
  owner_id    INTEGER REFERENCES characters(id) ON DELETE SET NULL,
  rented_at   INTEGER,
  expires_at  INTEGER,
  created_at  INTEGER NOT NULL,
  UNIQUE (scene_id, stall_key)
);
CREATE INDEX IF NOT EXISTS idx_stalls_owner ON market_stalls(owner_id);

CREATE TABLE IF NOT EXISTS market_listings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  stall_id   INTEGER NOT NULL REFERENCES market_stalls(id) ON DELETE CASCADE,
  item_id    TEXT    NOT NULL,
  qty        INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  meta       TEXT,
  listed_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listings_item ON market_listings(item_id);

CREATE TABLE IF NOT EXISTS transactions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          INTEGER NOT NULL,
  kind        TEXT    NOT NULL,                   -- gather|craft|npc_buy|npc_sell|market|rent|drop
  character_id INTEGER,
  counterparty_id INTEGER,
  item_id     TEXT,
  qty         INTEGER,
  coins       INTEGER,
  detail      TEXT
);
CREATE INDEX IF NOT EXISTS idx_tx_at ON transactions(at);
CREATE INDEX IF NOT EXISTS idx_tx_char ON transactions(character_id);

-- --- Gorevler ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quests (
  id     TEXT PRIMARY KEY,
  name   TEXT NOT NULL,
  def    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quest_progress (
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  quest_id     TEXT    NOT NULL,
  state        TEXT    NOT NULL DEFAULT 'active', -- active|done|failed
  progress     TEXT,                              -- JSON
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (character_id, quest_id)
);

-- --- Posta ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mail (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  to_id        INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  from_id      INTEGER REFERENCES characters(id) ON DELETE SET NULL,
  subject      TEXT,
  body         TEXT,
  attach_item  TEXT,
  attach_qty   INTEGER,
  attach_coins INTEGER NOT NULL DEFAULT 0,
  sent_at      INTEGER NOT NULL,
  read_at      INTEGER,
  claimed_at   INTEGER
);
CREATE INDEX IF NOT EXISTS idx_mail_to ON mail(to_id);

-- --- Dunya durumu (node tukenmesi vb. sunucu yeniden baslasa da kalsin) ---
CREATE TABLE IF NOT EXISTS world_state (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- --- Kesif sisi (harita paneli) ------------------------------------------
-- Hangi karakterin hangi sahnede nereleri gezdigi. "cells" bir BIT MASKESI
-- (base64, bkz. shared/fog.js): 128x128'lik bir harita ~172 karakter tutar.
-- Silinirse harita yeniden kapanir - veri kaybi degil, sadece kesif sifirlanir.
CREATE TABLE IF NOT EXISTS map_explored (
  character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  scene_id     TEXT    NOT NULL,
  cells        TEXT    NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (character_id, scene_id)
);
