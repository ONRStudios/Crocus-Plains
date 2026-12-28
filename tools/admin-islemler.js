/**
 * tools/admin-islemler.js
 * ---------------------------------------------------------------------------
 * YONETIM ISLEMLERI - veritabanina dokunan kisim.
 *
 * Menu, sorular ve onaylar `tools/admin.js` icinde; burasi sadece "veriye ne
 * oluyor" sorusunun cevabi. Ikisi AYRI durmali cunku bu dosya oyuncu verisi
 * SILIYOR ve silen kodun test edilebilir olmasi gerekiyor - menuye gomulu
 * olsaydi ancak elle deneyerek dogrulanabilirdi.
 *
 * Buradaki hicbir fonksiyon soru sormaz, ekrana yazmaz ve onay beklemez.
 * Tehlikeli olani cagirmadan once onay almak ve yedek almak CAGIRANIN isi.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';

import { totalXpForLevel } from '../shared/formulas.js';
import { INVENTORY_SLOTS } from '../shared/constants.js';

const say = (db, q, ...p) => db.prepare(q).get(...p).c | 0;

/* ==========================================================================
 * OKUMA
 * ========================================================================== */

export function dunyaOzeti(db) {
  return {
    karakter: say(db, 'SELECT COUNT(*) c FROM characters'),
    hesap: say(db, 'SELECT COUNT(*) c FROM players'),
    banli: say(db, 'SELECT COUNT(*) c FROM players WHERE banned_until > ?', Date.now()),
    sahipliArazi: say(db, 'SELECT COUNT(*) c FROM plots WHERE owner_id IS NOT NULL'),
    bosArazi: say(db, 'SELECT COUNT(*) c FROM plots WHERE owner_id IS NULL'),
    araziYapisi: say(db, 'SELECT COUNT(*) c FROM plot_objects'),
    kiraliStant: say(db, 'SELECT COUNT(*) c FROM market_stalls WHERE owner_id IS NOT NULL'),
    kiraliBina: say(db, 'SELECT COUNT(*) c FROM buildings WHERE owner_id IS NOT NULL'),
    ekonomiKaydi: say(db, 'SELECT COUNT(*) c FROM transactions'),
  };
}

/** Isme gore arar - tam ad sart degil, parca yeter. */
export function karakterAra(db, parca, limit = 30) {
  return db.prepare(
    `SELECT c.id, c.name, c.coins, c.player_id, p.banned_until
     FROM characters c JOIN players p ON p.id = c.player_id
     WHERE c.name LIKE ? ORDER BY c.name LIMIT ?`
  ).all(`%${parca}%`, limit);
}

export function karakterAdiyla(db, ad) {
  return db.prepare('SELECT id, name, player_id FROM characters WHERE name = ?').get(ad) || null;
}

export function oyuncuListesi(db, limit = 40) {
  return db.prepare(
    `SELECT c.id, c.name, c.coins, c.playtime_ms, p.banned_until,
            (SELECT MAX(level) FROM skill_lines s WHERE s.character_id = c.id) AS enYuksek
     FROM characters c JOIN players p ON p.id = c.player_id
     ORDER BY c.playtime_ms DESC LIMIT ?`
  ).all(limit);
}

export function oyuncuDetayi(db, id) {
  const c = db.prepare('SELECT * FROM characters WHERE id = ?').get(id);
  if (!c) return null;
  return {
    karakter: c,
    hesap: db.prepare('SELECT * FROM players WHERE id = ?').get(c.player_id),
    ugraslar: db.prepare(
      'SELECT skill_id, level, xp FROM skill_lines WHERE character_id = ? AND level > 1 ORDER BY level DESC'
    ).all(id),
    canta: db.prepare('SELECT slot, item_id, qty FROM inventory WHERE character_id = ? ORDER BY slot').all(id),
    araziler: db.prepare('SELECT id, scene_id, plot_key FROM plots WHERE owner_id = ?').all(id),
  };
}

export function sahipliAraziler(db) {
  return db.prepare(
    `SELECT p.id, p.scene_id, p.plot_key, c.name AS sahip,
            (SELECT COUNT(*) FROM plot_objects o WHERE o.plot_id = p.id) AS yapi
     FROM plots p LEFT JOIN characters c ON c.id = p.owner_id
     WHERE p.owner_id IS NOT NULL ORDER BY p.scene_id, p.plot_key`
  ).all();
}

export function banliListesi(db) {
  return db.prepare(
    `SELECT c.name, p.id AS playerId, p.banned_until FROM players p
     JOIN characters c ON c.player_id = p.id WHERE p.banned_until > ?`
  ).all(Date.now());
}

/* ==========================================================================
 * YAZMA
 * ========================================================================== */

/** Akceyi mutlak degere ayarlar. Eksiye dusmez. */
export function akceAyarla(db, characterId, yeni) {
  const deger = Math.max(0, Math.round(yeni));
  db.prepare('UPDATE characters SET coins = ?, updated_at = ? WHERE id = ?')
    .run(deger, Date.now(), characterId);
  return deger;
}

/**
 * Ugras seviyesini ayarlar.
 *
 * XP ve LEVEL iki AYRI kolon. Sadece level yazsaydik sunucu acilista xp'den
 * yeniden hesaplar ve seviye sessizce geri duserdi - ikisi de ayni kaynaktan
 * (totalXpForLevel) yaziliyor.
 */
export function ugrasAyarla(db, characterId, skillId, seviye) {
  const xp = totalXpForLevel(seviye);
  db.prepare(
    `INSERT INTO skill_lines (character_id, skill_id, xp, level) VALUES (?, ?, ?, ?)
     ON CONFLICT(character_id, skill_id) DO UPDATE SET xp = excluded.xp, level = excluded.level`
  ).run(characterId, skillId, xp, seviye);
  return { seviye, xp };
}

/**
 * Cantaya esya koyar.
 *
 * SIRT CANTASININ ACTIGI SLOTLAR KULLANILMAZ (sadece 0..INVENTORY_SLOTS).
 * Canta cikarilinca oralar kilitlenir; oraya konan esya oyuncunun
 * erisemeyecegi bir yerde kalirdi.
 *
 * @returns { konan, kalan } - kalan > 0 ise canta doldu
 */
export function esyaVer(db, characterId, esyaDef, adet) {
  const limit = esyaDef.stack ?? 1;
  const mevcut = db.prepare(
    'SELECT slot, item_id, qty, meta FROM inventory WHERE character_id = ? ORDER BY slot'
  ).all(characterId);
  const dolu = new Set(mevcut.map((r) => r.slot));

  let kalan = Math.max(0, Math.round(adet));
  let konan = 0;

  /* Once VAR OLAN yiginlari doldur - ama sadece kalitesiz olanlari
   * (meta'si bos). Kaliteli bir yigina kalitesiz esya eklemek iki farkli
   * esyayi ayni yigina koymak olurdu. */
  for (const r of mevcut) {
    if (kalan <= 0) break;
    if (r.item_id !== esyaDef.id || r.meta) continue;
    const eklenebilir = Math.min(limit - r.qty, kalan);
    if (eklenebilir <= 0) continue;
    db.prepare('UPDATE inventory SET qty = ? WHERE character_id = ? AND slot = ?')
      .run(r.qty + eklenebilir, characterId, r.slot);
    kalan -= eklenebilir; konan += eklenebilir;
  }

  // Sonra bos slotlara yeni yigin
  const dur = esyaDef.tool?.durability ?? esyaDef.light?.burnSec ?? esyaDef.water?.uses ?? null;
  for (let s = 0; s < INVENTORY_SLOTS && kalan > 0; s++) {
    if (dolu.has(s)) continue;
    const koy = Math.min(limit, kalan);
    db.prepare(
      'INSERT INTO inventory (character_id, slot, item_id, qty, durability, meta) VALUES (?, ?, ?, ?, ?, NULL)'
    ).run(characterId, s, esyaDef.id, koy, dur);
    kalan -= koy; konan += koy;
  }

  return { konan, kalan };
}

export function vitalDoldur(db, characterId) {
  db.prepare('UPDATE characters SET hp = 100, stamina = 100, hunger = 100, updated_at = ? WHERE id = ?')
    .run(Date.now(), characterId);
}

/**
 * Bir karakterin butun arazilerini bosaltir.
 *
 * Uzerindeki yapilar da SILINIR: arazi bosalip yeni sahibine gecince eski
 * sahibin citleri ve sandiklari orada durmaya devam ederdi.
 * @returns { arazi, yapi } - kac arazi bosaldi, kac yapi silindi
 */
export function araziBosalt(db, characterId) {
  const araziler = db.prepare('SELECT id FROM plots WHERE owner_id = ?').all(characterId);
  if (!araziler.length) return { arazi: 0, yapi: 0 };

  let yapi = 0;
  db.exec('BEGIN');
  try {
    for (const a of araziler) {
      yapi += db.prepare('DELETE FROM plot_objects WHERE plot_id = ?').run(a.id).changes | 0;
      db.prepare(`UPDATE plots SET owner_id = NULL, claimed_at = NULL, rent_paid_until = NULL,
                                   derelict_since = NULL, ruins_foreign = 0 WHERE id = ?`).run(a.id);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { arazi: araziler.length, yapi };
}

/**
 * Ban. `gun <= 0` ise surekli.
 *
 * Sema bir "sonsuz" degeri tanimiyor, sunucu `banned_until > now` diye
 * bakiyor (server/net/session.js) - o yuzden surekli ban cok uzak bir tarih.
 *
 * DIKKAT: ban GIRISTE kontrol edilir, her tick degil. Oyunda olan bir oyuncu
 * cikana kadar oynamaya devam eder.
 */
export function banAt(db, playerId, gun) {
  const bitis = gun <= 0
    ? Date.now() + 100 * 365 * 24 * 3600 * 1000
    : Date.now() + gun * 24 * 3600 * 1000;
  db.prepare('UPDATE players SET banned_until = ? WHERE id = ?').run(bitis, playerId);
  return bitis;
}

export function banKaldir(db, playerId) {
  db.prepare('UPDATE players SET banned_until = NULL WHERE id = ?').run(playerId);
}

/**
 * Karakteri ve ona bagli her seyi siler.
 *
 * Envanter, ekipman, ugraslar ve kesif haritasi CASCADE ile gider - ama
 * bunun icin baglantida `PRAGMA foreign_keys = ON` olmasi sart, yoksa oksuz
 * satirlar kalir. Arazi CASCADE olmaz (owner_id SET NULL), o yuzden
 * uzerindeki yapilari ONCE elle siliyoruz.
 */
export function karakterSil(db, characterId) {
  db.exec('BEGIN');
  try {
    const yapi = db.prepare(
      'DELETE FROM plot_objects WHERE plot_id IN (SELECT id FROM plots WHERE owner_id = ?)'
    ).run(characterId).changes | 0;
    const arazi = db.prepare(
      'UPDATE plots SET owner_id = NULL, claimed_at = NULL, rent_paid_until = NULL, derelict_since = NULL WHERE owner_id = ?'
    ).run(characterId).changes | 0;
    db.prepare('DELETE FROM characters WHERE id = ?').run(characterId);
    db.prepare('DELETE FROM players WHERE id NOT IN (SELECT player_id FROM characters)').run();
    db.exec('COMMIT');
    return { arazi, yapi };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/**
 * KORUNANLAR DISINDA her karakteri siler.
 *
 * Ekonomi logu (transactions) BILEREK durur - gecmis kayitlari silmiyoruz.
 * @param korunanIdler bos olamaz: bos gelirse her sey silinirdi
 */
export function toplulukTemizligi(db, korunanIdler) {
  if (!korunanIdler?.length) throw new Error('Korunacak en az bir karakter olmali');
  const yer = korunanIdler.map(() => '?').join(',');

  const silinecek = say(db, `SELECT COUNT(*) c FROM characters WHERE id NOT IN (${yer})`, ...korunanIdler);
  if (!silinecek) return { silinen: 0, arazi: 0, yapi: 0 };

  db.exec('BEGIN');
  try {
    const yapi = db.prepare(
      `DELETE FROM plot_objects WHERE plot_id IN
       (SELECT id FROM plots WHERE owner_id IS NOT NULL AND owner_id NOT IN (${yer}))`
    ).run(...korunanIdler).changes | 0;
    const arazi = db.prepare(
      `UPDATE plots SET owner_id = NULL, claimed_at = NULL, rent_paid_until = NULL, derelict_since = NULL
       WHERE owner_id IS NOT NULL AND owner_id NOT IN (${yer})`
    ).run(...korunanIdler).changes | 0;
    db.prepare(`DELETE FROM characters WHERE id NOT IN (${yer})`).run(...korunanIdler);
    db.prepare('DELETE FROM players WHERE id NOT IN (SELECT player_id FROM characters)').run();
    db.exec('COMMIT');
    return { silinen: silinecek, arazi, yapi };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/** Varsayilan sahne (data/scenes.json "default") ve haritasindaki player_start noktasi. @param kok proje koku */
export function varsayilanBaslangic(kok) {
  const oku = (rel) => JSON.parse(fs.readFileSync(path.join(kok, rel), 'utf8'));
  const sahne = oku('data/scenes.json').scenes.find((s) => s.default);
  if (!sahne) throw new Error('data/scenes.json içinde "default": true olan sahne yok.');
  const nokta = oku(sahne.map).layers.flatMap((k) => k.objects || []).find((o) =>
    [o.name, o.type, o.class, (o.properties || []).find((p) => p.name === 'kind')?.value].includes('player_start'));
  if (!nokta) throw new Error(`${sahne.map} içinde "player_start" bölgesi bulunamadı.`);
  return { sahne: sahne.id, x: nokta.x, y: nokta.y };
}

/**
 * Yeni Meadowbrook icin konum sifirlama.
 *
 * `sahneler`deki butun karakterler `hedef` konumuna tasinir; hedef sahnenin
 * kesif (sis) kayitlari silinir cunku harita degisti. Ic mekandakilere
 * dokunulmaz. Onay almak ve yedek almak CAGIRANIN isi.
 * @returns { tasinan, silinenKesif }
 */
export function konumlariSifirla(db, { sahneler, hedef }) {
  if (!sahneler.length) return { tasinan: 0, silinenKesif: 0 };
  const yer = sahneler.map(() => '?').join(',');
  let tasinan = 0, silinenKesif = 0;
  db.exec('BEGIN');
  try {
    tasinan = db.prepare(
      `UPDATE characters SET scene_id = ?, x = ?, y = ?, updated_at = ? WHERE scene_id IN (${yer})`
    ).run(hedef.sahne, hedef.x, hedef.y, Date.now(), ...sahneler).changes | 0;
    silinenKesif = db.prepare('DELETE FROM map_explored WHERE scene_id = ?').run(hedef.sahne).changes | 0;
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { tasinan, silinenKesif };
}
