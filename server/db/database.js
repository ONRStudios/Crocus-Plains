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

/**
 * Deneme sahnesi (DENEME_SAHNE) asil oyunun veritabaniyla aciliyorsa tek satirlik uyari, yoksa ''.
 * Orada her giris deneme sahnesine konur ve kaydedilir. Sunucu yine acilir, karar kullanicinindir.
 * @param dosya  acilacak veritabani; asil: config'teki; ikisi de `kok`e gore ya da tam yol
 */
export function denemeDbUyarisi({ denemeSahne, dosya, asil, kok }) {
  // path.relative Windows'ta buyuk/kucuk harf ayirmaz: ayni dosya baska yazilsa da taninir
  if (!denemeSahne || path.relative(path.resolve(kok, dosya), path.resolve(kok, asil))) return '';
  return `[deneme] UYARI: DENEME_SAHNE açık ama veritabanı asıl oyununki (${asil}). Giren her karakter deneme sahnesine konur ve orada kaydedilir. DB_FILE ile ayrı bir dosya verin (örnek: config/dunya-deneme.env).`;
}

export function openDatabase(fileRelPath, rootDir) {
  const abs = path.resolve(rootDir, fileRelPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });

  db = new DatabaseSync(abs);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');

  const schema = fs.readFileSync(path.join(rootDir, 'server/db/schema.sql'), 'utf8');
  db.exec(schema);
  migrate(db, schema);

  console.log(`[db] acildi: ${abs}`);
  return db;
}

/**
 * GOCLER (migration)
 * ---------------------------------------------------------------------------
 * schema.sql "CREATE TABLE IF NOT EXISTS" kullanir: VAR OLAN bir tablonun
 * yapisi degistiginde hicbir sey olmaz. Bu yuzden sema degisimleri buraya
 * ayrica yazilir.
 *
 * KURAL: veri kaybettiren bir goc SESSIZCE yapilmaz. Tablo bossa yeniden
 * kurulur, doluysa surec net bir mesajla durur - kullanici ne yapacagini bilsin.
 */
function migrate(db, schema) {
  const kolonlar = (tablo) => db.prepare(`PRAGMA table_info(${tablo})`).all().map((r) => r.name);
  const sayi = (tablo) => db.prepare(`SELECT COUNT(*) c FROM ${tablo}`).get().c;

  /* --- BLOK E1: plots.plot_key ---------------------------------------------
   * Arazi sahipligi artik koordinata degil ANAHTARA bagli (bkz. schema.sql).
   * Eski sema plot_key kolonunu bilmiyordu. Arazi sistemi bu blokla geldigi
   * icin tablo her zaman bostur; yine de kontrol edip oyle davraniyoruz. */
  if (!kolonlar('plots').includes('plot_key')) {
    if (sayi('plots') > 0) {
      throw new Error(
        'Veritabanı göçü gerekiyor: plots tablosunda "plot_key" kolonu yok ama içinde kayıt var.\n' +
        '  Yedek al, sonra:  npm run db:reset -- --yes'
      );
    }
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('DROP TABLE IF EXISTS plot_objects; DROP TABLE IF EXISTS plots;');
    db.exec(schema);
    db.exec('PRAGMA foreign_keys = ON;');
    console.log('[db] goc: plots tablosu plot_key ile yeniden kuruldu (tablo bostu)');
  }

  /* --- BLOK E3: market_stalls.stall_key ------------------------------------
   * Standin kiraciligi da koordinata degil ANAHTARA bagli oldu. Pazar bu
   * blokla geldigi icin tablo her zaman bostur; yine de kontrol ediyoruz. */
  if (!kolonlar('market_stalls').includes('stall_key')) {
    if (sayi('market_stalls') > 0) {
      throw new Error(
        'Veritabanı göçü gerekiyor: market_stalls tablosunda "stall_key" kolonu yok ama içinde kayıt var.' + String.fromCharCode(10) +
        '  Yedek al, sonra:  npm run db:reset -- --yes'
      );
    }
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('DROP TABLE IF EXISTS market_listings; DROP TABLE IF EXISTS market_stalls;');
    db.exec(schema);
    db.exec('PRAGMA foreign_keys = ON;');
    console.log('[db] goc: market_stalls tablosu stall_key ile yeniden kuruldu (tablo bostu)');
  }

  /* --- BLOK E4: plots.plot_type --------------------------------------------
   * Kiralik binalarin IC MEKANI da bir "parsel" olarak tutuluyor (E2'nin insa
   * sistemi oldugu gibi calissin diye) ama SATILIK DEGIL. Ayirt etmek icin tur
   * kolonu geldi. Bu goc veri kaybettirmez: var olan her satir 'land' olur. */
  if (!kolonlar('plots').includes('plot_type')) {
    db.exec("ALTER TABLE plots ADD COLUMN plot_type TEXT NOT NULL DEFAULT 'land'");
    console.log('[db] goc: plots.plot_type eklendi (var olan parseller "land" sayildi)');
  }

  /* --- BLOK E4: buildings tablosu ------------------------------------------
   * Eski sema binayi bir parsele bagliyordu (Ba Sing Se modeli). O model
   * iptal edildi; bina artik sehir haritasindaki bir obje. Kiralik bina
   * sistemi bu blokla geldigi icin tablo bostur. */
  if (!kolonlar('buildings').includes('building_key')) {
    if (sayi('buildings') > 0) {
      throw new Error(
        'Veritabanı göçü gerekiyor: buildings tablosunda "building_key" kolonu yok ama içinde kayıt var.' + String.fromCharCode(10) +
        '  Yedek al, sonra:  npm run db:reset -- --yes'
      );
    }
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('DROP TABLE IF EXISTS buildings;');
    db.exec(schema);
    db.exec('PRAGMA foreign_keys = ON;');
    console.log('[db] goc: buildings tablosu building_key ile yeniden kuruldu (tablo bostu)');
  }

  /* --- ARAZI KIRASI VE YIKINTI ---------------------------------------------
   * Aidat odenmeyen arazi/bina YIKINTIYA duser: kilitler tutmaz, yapilar
   * yikik gorunur. Uc yeni kolon; ucu de VARSAYILANLI, yani veri kaybi yok -
   * var olan her parsel "saglam", her yapi "yikik degil" sayilir. */
  if (!kolonlar('plots').includes('derelict_since')) {
    db.exec('ALTER TABLE plots ADD COLUMN derelict_since INTEGER');
    db.exec('ALTER TABLE plots ADD COLUMN ruins_foreign INTEGER NOT NULL DEFAULT 0');
    console.log('[db] goc: plots.derelict_since + ruins_foreign eklendi (var olan parseller saglam sayildi)');
  }
  if (!kolonlar('plot_objects').includes('damaged')) {
    db.exec('ALTER TABLE plot_objects ADD COLUMN damaged INTEGER NOT NULL DEFAULT 0');
    console.log('[db] goc: plot_objects.damaged eklendi (var olan yapilar saglam sayildi)');
  }
  if (!kolonlar('buildings').includes('derelict_since')) {
    db.exec('ALTER TABLE buildings ADD COLUMN derelict_since INTEGER');
    console.log('[db] goc: buildings.derelict_since eklendi');
  }

  if (!kolonlar('plots').includes('zemin')) {
    db.exec('ALTER TABLE plots ADD COLUMN zemin TEXT');
    console.log('[db] goc: plots.zemin eklendi (sahipli arazilerin ici toprak)');
  }

  /* --- BLOK Q1: kalite kademesi kimlikleri ---------------------------------
   * Kademe adlari standart merdivene gecti (Siradan / Kaliteli / Ender /
   * Kusursuz / Efsanevi) ve KIMLIKLER de onunla hizalandi. Kimlik esyanin
   * meta'sinda JSON metni olarak duruyor: {"q":"fine"}.
   *
   * Goc olmasaydi eski esyalar sessizce varsayilana duserdi (tierOf bilinmeyen
   * kimligi 'common' sayiyor) - yani usta isi bir balta "Siradan" olur,
   * statlari da x1.35'ten x1.00'a inerdi. Sessiz kayip en kotusudur.
   *
   * Sadece kimligi DEGISEN uc kademe var; crude ve common oldugu gibi kaldi. */
  const kaliteGocu = { fine: 'uncommon', master: 'rare', exquisite: 'epic' };
  const metaTablolari = ['inventory', 'equipment', 'market_listings'];
  let tasinan = 0;
  for (const tablo of metaTablolari) {
    for (const [eski, yeni] of Object.entries(kaliteGocu)) {
      const r = db.prepare(
        `UPDATE ${tablo} SET meta = replace(meta, '"q":"${eski}"', '"q":"${yeni}"')
          WHERE meta LIKE '%"q":"${eski}"%'`
      ).run();
      tasinan += r.changes ?? 0;
    }
  }
  if (tasinan) console.log(`[db] goc: ${tasinan} esyanin kalite kimligi yeni merdivene tasindi`);
}

export function getDb() {
  if (!db) throw new Error('Veritabanı henüz açılmadı (openDatabase çağrılmadı).');
  return db;
}

export function closeDatabase() {
  if (!db) return;
  db.close();
  db = null;
  cache.clear();              // ifadeler kapanan veritabanina aitti
  console.log('[db] kapatildi');
}

/**
 * Veritabanini bizden baska kullanan varsa firlatir. Port denetimi yetmez:
 * ayni dosyayi kullanan eski sunucu baska portta acik olabilir.
 *
 * WAL kipinden cikmak dosyada tek olmayi ister: onu okumus baska bir baglanti
 * varsa SQLite "database is locked" (5) der ve kip degismez. Zorla kapatilmis
 * surecten kalan -wal/-shm engel degildir. Acik islemin (tx) icinde cagrilmaz.
 * @param d  acik DatabaseSync (yonetim araci kendi baglantisini verir)
 */
export function tekBaglantiOlmali(d = getDb()) {
  let kip;
  try {
    d.prepare('PRAGMA journal_mode = DELETE').get();
    kip = d.prepare('PRAGMA journal_mode = WAL').get().journal_mode;
  } catch (e) {
    if (e.errcode !== 5) throw e;
    throw new Error('Veritabanını başka bir program kullanıyor.\n' +
      '  Olabilecekler: başka portta açık kalmış eski sunucu, yönetim aracı (npm run admin), SQLite tarayıcısı.\n' +
      '  Hepsini kapat, sonra yeniden aç.', { cause: e });
  }
  if (kip !== 'wal') throw new Error(`Veritabanı WAL kipine dönmedi (${kip}).`);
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
  catch (e) {
    // Disk dolunca SQLite islemi kendisi geri alir; ikinci ROLLBACK'in hatasi asil sebebi (e) ortmesin
    try { d.exec('ROLLBACK'); }
    catch (g) { if (d.isTransaction) console.error('[db] geri alma hatasi, islem acik kaldi:', g.message); }
    throw e;
  }
}
