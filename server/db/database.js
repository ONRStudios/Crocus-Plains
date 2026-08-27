/**
 * server/db/database.js
 * ---------------------------------------------------------------------------
 * VERITABANI BAGLANTISI (SQLite - Node'un yerlesik node:sqlite modulu).
 *
 * Neden SQLite? Aşama 1'de kendi PC'n sunucu olacak; ek kurulum, servis,
 * sifre istemeyen bir SQL veritabani gerekiyor. Aşama 2'de Oracle Cloud'a
 * gecerken sadece bu dosya + repositories.js degisecek.
 * ---------------------------------------------------------------------------
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let db = null;

export function openDatabase(fileRelPath, rootDir) {
  const abs = path.resolve(rootDir, fileRelPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });

  db = new DatabaseSync(abs);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');

  const schema = fs.readFileSync(path.join(rootDir, 'server/db/schema.sql'), 'utf8');
  db.exec(schema);

  console.log(`[db] acildi: ${abs}`);
  return db;
}

export function getDb() {
  if (!db) throw new Error('Veritabani henuz acilmadi (openDatabase cagrilmadi).');
  return db;
}

export function closeDatabase() {
  if (db) { db.close(); db = null; console.log('[db] kapatildi'); }
}

/** Kucuk yardimci: hazir ifade onbellegi. */
const cache = new Map();
export function prep(sql) {
  let s = cache.get(sql);
  if (!s) { s = getDb().prepare(sql); cache.set(sql, s); }
  return s;
}

export function tx(fn) {
  const d = getDb();
  d.exec('BEGIN');
  try { const r = fn(); d.exec('COMMIT'); return r; }
  catch (e) { d.exec('ROLLBACK'); throw e; }
}
