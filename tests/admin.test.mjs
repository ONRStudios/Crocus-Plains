/**
 * YONETIM ARACI - veriye dokunan islemler (sunucu gerekmez).
 *
 * Bu paket digerlerinden daha kritik: buradaki kod oyuncu verisi SILIYOR.
 * Elle denenerek dogrulanamaz - yanlis calisan bir "temizle" komutu
 * kullanicinin karakterini goturur.
 *
 * Testler GECICI bir veritabani kurar (gercek semayla), icini doldurur ve
 * `tools/admin-islemler.js` icindeki GERCEK fonksiyonlari kosturur.
 */
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import * as islem from '../tools/admin-islemler.js';
import { levelFromXp } from '../shared/formulas.js';
import { INVENTORY_SLOTS } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ITEMS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/items.json'), 'utf8')).items;
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/* ==========================================================================
 * GECICI DUNYA
 * ========================================================================== */

const dbYolu = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-admin-')), 'test.sqlite');
const db = new DatabaseSync(dbYolu);
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(ROOT, 'server/db/schema.sql'), 'utf8'));

/** Bir karakter ve hesabini kurar; istege bagli arazi/esya/ugras ile. */
function karakterKur(ad, { akce = 50, arazi = null, yapi = 0, esya = [] } = {}) {
  const t = Date.now();
  const p = db.prepare(
    'INSERT INTO players (auth_provider, auth_uid, created_at) VALUES (?, ?, ?)'
  ).run('dev', ad.toLowerCase(), t);
  const playerId = Number(p.lastInsertRowid);
  const c = db.prepare(
    `INSERT INTO characters (player_id, name, scene_id, x, y, coins, created_at, updated_at)
     VALUES (?, ?, 'meadowbrook', 100, 100, ?, ?, ?)`
  ).run(playerId, ad, akce, t, t);
  const id = Number(c.lastInsertRowid);

  db.prepare('INSERT INTO skill_lines (character_id, skill_id, xp, level) VALUES (?, ?, ?, ?)')
    .run(id, 'woodcutting', 0, 1);
  esya.forEach(([item, qty], i) => {
    db.prepare('INSERT INTO inventory (character_id, slot, item_id, qty) VALUES (?, ?, ?, ?)')
      .run(id, i, item, qty);
  });

  let plotId = null;
  if (arazi) {
    const r = db.prepare(
      `INSERT INTO plots (scene_id, plot_key, tile_x, tile_y, width, height, owner_id, claimed_at, created_at)
       VALUES ('homestead', ?, 0, 0, 20, 20, ?, ?, ?)`
    ).run(arazi, id, t, t);
    plotId = Number(r.lastInsertRowid);
    for (let i = 0; i < yapi; i++) {
      db.prepare('INSERT INTO plot_objects (plot_id, object_id, x, y, rotation) VALUES (?, ?, ?, ?, 0)')
        .run(plotId, 'fence_wood', i * 16, 0);
    }
  }
  return { id, playerId, plotId };
}

const say = (q, ...p) => db.prepare(q).get(...p).c | 0;

console.log('=== YONETIM ARACI ===\n');

const onur = karakterKur('Onur', { akce: 382, arazi: 'homestead_A01', yapi: 3, esya: [['stone', 5]] });
const bot1 = karakterKur('Tbot111', { akce: 50, arazi: 'homestead_B01', yapi: 2 });
const bot2 = karakterKur('Tbot222', { akce: 20 });
const swor = karakterKur('swor', { akce: 207 });

/* ==========================================================================
 * 1) OKUMA
 * ========================================================================== */
console.log('--- okuma ---');

const ozet = islem.dunyaOzeti(db);
ok('1. Dunya ozeti sayilari dogru',
  ozet.karakter === 4 && ozet.sahipliArazi === 2 && ozet.araziYapisi === 5,
  `${ozet.karakter} karakter, ${ozet.sahipliArazi} arazi, ${ozet.araziYapisi} yapi`);

ok('2. Ad PARCASIYLA arama calisiyor',
  islem.karakterAra(db, 'bot').length === 2 && islem.karakterAra(db, 'Onur').length === 1,
  `"bot" -> ${islem.karakterAra(db, 'bot').map((c) => c.name).join(', ')}`);

ok('3. Olmayan isim bos donuyor', islem.karakterAra(db, 'zzzyok').length === 0);

const detay = islem.oyuncuDetayi(db, onur.id);
ok('4. Oyuncu detayi arazi ve cantayi getiriyor',
  detay.araziler.length === 1 && detay.canta.length === 1 && detay.karakter.coins === 382);

/* ==========================================================================
 * 2) AKCE
 * ========================================================================== */
console.log('\n--- akce ---');

islem.akceAyarla(db, onur.id, 5000);
ok('5. Akce ayarlandi', islem.oyuncuDetayi(db, onur.id).karakter.coins === 5000);

/* Eksiye dusuremeyiz: negatif akce oyunun hicbir yerinde beklenmiyor. */
islem.akceAyarla(db, onur.id, -999);
ok('6. Akce eksiye dusmuyor', islem.oyuncuDetayi(db, onur.id).karakter.coins === 0);
islem.akceAyarla(db, onur.id, 382);

/* ==========================================================================
 * 3) UGRAS
 * ========================================================================== */
console.log('\n--- ugras ---');

const u = islem.ugrasAyarla(db, onur.id, 'mining', 30);
const satir = db.prepare('SELECT xp, level FROM skill_lines WHERE character_id = ? AND skill_id = ?')
  .get(onur.id, 'mining');
ok('7. Ugras seviyesi yazildi', satir.level === 30, `sv.${satir.level}`);

/**
 * ASIL KONTROL: xp ve level birbirini tutmali. Sadece level yazsaydik sunucu
 * acilista xp'den yeniden hesaplar ve seviye sessizce geri duserdi.
 */
ok('8. XP ile seviye birbirini tutuyor (sunucu geri dusurmez)',
  levelFromXp(satir.xp).level === 30,
  `${satir.xp} xp -> sv.${levelFromXp(satir.xp).level}`);

islem.ugrasAyarla(db, onur.id, 'mining', 7);
const dusuk = db.prepare('SELECT xp, level FROM skill_lines WHERE character_id = ? AND skill_id = ?')
  .get(onur.id, 'mining');
ok('9. Var olan ugras GUNCELLENIYOR (ikinci satir acilmiyor)',
  dusuk.level === 7 && say('SELECT COUNT(*) c FROM skill_lines WHERE character_id = ? AND skill_id = ?', onur.id, 'mining') === 1);

/* ==========================================================================
 * 4) ESYA
 * ========================================================================== */
console.log('\n--- esya ---');

const r1 = islem.esyaVer(db, onur.id, byId.stone, 10);
const tasYigin = db.prepare("SELECT slot, qty FROM inventory WHERE character_id = ? AND item_id = 'stone'").all(onur.id);
ok('10. Var olan yigina EKLENIYOR (yeni slot acmadan)',
  r1.konan === 10 && tasYigin.length === 1 && tasYigin[0].qty === 15,
  `tek slotta ${tasYigin[0].qty} tas`);

const r2 = islem.esyaVer(db, onur.id, byId.axe_copper, 1);
const balta = db.prepare("SELECT durability FROM inventory WHERE character_id = ? AND item_id = 'axe_copper'").get(onur.id);
ok('11. Aletin dayanikliligi dolu geliyor',
  r2.konan === 1 && balta.durability === byId.axe_copper.tool.durability,
  `${balta.durability} dayaniklilik`);

/* Yigin siniri asilmamali: 300 tas, sinir 200 -> iki slot. */
const r3 = islem.esyaVer(db, bot2.id, byId.stone, 300);
const botTas = db.prepare("SELECT qty FROM inventory WHERE character_id = ? AND item_id = 'stone' ORDER BY slot").all(bot2.id);
ok('12. Yigin siniri asilmiyor',
  r3.konan === 300 && botTas.every((s) => s.qty <= byId.stone.stack) && botTas.length === 2,
  botTas.map((s) => s.qty).join(' + '));

/**
 * Sirt cantasinin actigi slotlar KULLANILMAMALI: canta cikarilinca oralar
 * kilitlenir, oraya konan esya oyuncunun erisemeyecegi yerde kalirdi.
 */
const dolu = karakterKur('DoluCanta');
const r4 = islem.esyaVer(db, dolu.id, byId.axe_copper, 999);   // stack 1 -> her biri ayri slot
const enBuyukSlot = db.prepare('SELECT MAX(slot) c FROM inventory WHERE character_id = ?').get(dolu.id).c;
ok('13. Kilitli slotlara esya konmuyor',
  enBuyukSlot < INVENTORY_SLOTS && r4.konan === INVENTORY_SLOTS,
  `en buyuk slot ${enBuyukSlot}, taban ${INVENTORY_SLOTS}`);
ok('14. Sigmayan miktar bildiriliyor', r4.kalan === 999 - INVENTORY_SLOTS, `${r4.kalan} sigmadi`);

/* ==========================================================================
 * 5) BAN
 * ========================================================================== */
console.log('\n--- ban ---');

islem.banAt(db, bot1.playerId, 7);
ok('15. Ban kondu', islem.banliListesi(db).length === 1, islem.banliListesi(db)[0]?.name);

const suresiz = islem.banAt(db, bot2.playerId, 0);
ok('16. Surekli ban cok uzak bir tarih (sunucu "> simdi" diye bakiyor)',
  suresiz > Date.now() + 50 * 365 * 24 * 3600 * 1000,
  new Date(suresiz).getFullYear() + '');

islem.banKaldir(db, bot1.playerId);
ok('17. Ban kaldirildi',
  islem.banliListesi(db).length === 1 && islem.banliListesi(db)[0].name === 'Tbot222');
islem.banKaldir(db, bot2.playerId);

/* ==========================================================================
 * 6) ARAZI BOSALTMA
 * ========================================================================== */
console.log('\n--- arazi ---');

ok('18. Sahipli arazi listesi sahibi ve yapi sayisini veriyor',
  islem.sahipliAraziler(db).find((a) => a.plot_key === 'homestead_A01')?.yapi === 3);

const ab = islem.araziBosalt(db, bot1.id);
const bosalan = db.prepare("SELECT owner_id, claimed_at FROM plots WHERE plot_key = 'homestead_B01'").get();
ok('19. Arazi bosaldi (owner NULL - tapu masasinda tekrar satilik)',
  ab.arazi === 1 && bosalan.owner_id === null && bosalan.claimed_at === null);
ok('20. Uzerindeki yapilar da silindi', ab.yapi === 2 && say('SELECT COUNT(*) c FROM plot_objects') === 3);

ok('21. Arazisi olmayanda hicbir sey olmuyor',
  JSON.stringify(islem.araziBosalt(db, bot2.id)) === '{"arazi":0,"yapi":0}');

/* ==========================================================================
 * 7) KARAKTER SILME
 * ========================================================================== */
console.log('\n--- silme ---');

const oncekiEnvanter = say('SELECT COUNT(*) c FROM inventory WHERE character_id = ?', bot2.id);
islem.karakterSil(db, bot2.id);

ok('22. Karakter gitti', say('SELECT COUNT(*) c FROM characters WHERE id = ?', bot2.id) === 0);
/**
 * CASCADE calisti mi? Bu, `PRAGMA foreign_keys = ON` unutuldugunda SESSIZCE
 * bozulan bir sey - karakter gider, envanteri oksuz satir olarak kalir.
 */
ok('23. Envanteri de gitti (cascade calisti)',
  oncekiEnvanter > 0 && say('SELECT COUNT(*) c FROM inventory WHERE character_id = ?', bot2.id) === 0,
  `${oncekiEnvanter} satir vardi`);
ok('24. Ugraslari da gitti',
  say('SELECT COUNT(*) c FROM skill_lines WHERE character_id = ?', bot2.id) === 0);
ok('25. Sahipsiz kalan hesap da temizlendi',
  say('SELECT COUNT(*) c FROM players WHERE id = ?', bot2.playerId) === 0);

/* Arazili birini silmek: arazi bosalmali, yapilari gitmeli. */
const araziliBot = karakterKur('Tbot333', { arazi: 'homestead_C01', yapi: 4 });
const sr = islem.karakterSil(db, araziliBot.id);
ok('26. Silinen sahibin arazisi bosaliyor, yapilari siliniyor',
  sr.arazi === 1 && sr.yapi === 4
  && db.prepare("SELECT owner_id FROM plots WHERE plot_key = 'homestead_C01'").get().owner_id === null);

/* ==========================================================================
 * 8) TOPLU TEMIZLIK  - en tehlikeli islem
 * ========================================================================== */
console.log('\n--- toplu temizlik ---');

for (let i = 0; i < 5; i++) karakterKur(`Cop${i}`, { akce: 1 });
const toplamOnce = islem.dunyaOzeti(db).karakter;

/* Korunacak liste BOS gelirse her sey silinirdi - o yuzden reddedilmeli. */
let patladi = false;
try { islem.toplulukTemizligi(db, []); } catch { patladi = true; }
ok('27. Bos koruma listesi REDDEDILIYOR (yoksa her sey silinir)', patladi);
ok('28. Reddedilince hicbir sey silinmedi', islem.dunyaOzeti(db).karakter === toplamOnce);

const tr = islem.toplulukTemizligi(db, [onur.id, swor.id]);
const kalanlar = db.prepare('SELECT name FROM characters ORDER BY name').all().map((c) => c.name);
ok('29. Sadece korunanlar kaldi',
  kalanlar.length === 2 && kalanlar.includes('Onur') && kalanlar.includes('swor'),
  kalanlar.join(', '));
ok('30. Silinen sayisi dogru bildirildi', tr.silinen === toplamOnce - 2, `${tr.silinen} silindi`);

/* Korunan karakterin HICBIR SEYI kaybolmamali - asil korku bu. */
const onurSon = islem.oyuncuDetayi(db, onur.id);
ok('31. Korunan karakterin arazisi duruyor',
  onurSon.araziler.length === 1 && onurSon.araziler[0].plot_key === 'homestead_A01');
ok('32. Korunan karakterin yapilari duruyor', say('SELECT COUNT(*) c FROM plot_objects') === 3);
ok('33. Korunan karakterin cantasi duruyor', onurSon.canta.length >= 2);
ok('34. Korunan karakterin akcesi duruyor', onurSon.karakter.coins === 382);

ok('35. Oksuz hesap kalmadi',
  say('SELECT COUNT(*) c FROM players WHERE id NOT IN (SELECT player_id FROM characters)') === 0);
ok('36. Oksuz envanter/ugras satiri kalmadi',
  say('SELECT COUNT(*) c FROM inventory WHERE character_id NOT IN (SELECT id FROM characters)') === 0
  && say('SELECT COUNT(*) c FROM skill_lines WHERE character_id NOT IN (SELECT id FROM characters)') === 0);

/* ==========================================================================
 * 9) KONUMLARI SIFIRLA (yeni Meadowbrook)
 * ========================================================================== */
console.log('\n--- konumlari sifirla ---');

const konum = (k) => db.prepare('SELECT scene_id, x, y FROM characters WHERE id = ?').get(k.id);
const kA = karakterKur('Konum_a');
const kB = karakterKur('Konum_b');
const kIc = karakterKur('Konum_ic');
db.prepare("UPDATE characters SET scene_id = 'meadowbrook', x = 1024, y = 1056 WHERE id = ?").run(kA.id);
db.prepare("UPDATE characters SET scene_id = 'homestead', x = 300, y = 300 WHERE id = ?").run(kB.id);
db.prepare("UPDATE characters SET scene_id = 'indoor_smithy', x = 50, y = 60 WHERE id = ?").run(kIc.id);
db.prepare("INSERT INTO map_explored (character_id, scene_id, cells, updated_at) VALUES (?, 'meadowbrook', 'x', 0)").run(kA.id);
db.prepare("INSERT INTO map_explored (character_id, scene_id, cells, updated_at) VALUES (?, 'indoor_smithy', 'x', 0)").run(kIc.id);
const kr = islem.konumlariSifirla(db, { sahneler: ['meadowbrook', 'homestead'], hedef: { sahne: 'meadowbrook', x: 512, y: 384 } });
ok('konumlariSifirla: meadowbrook ve kapali sahnedekiler hedefe, ic mekandaki yerinde, kesif silinir',
  kr.tasinan >= 2 && konum(kA).scene_id === 'meadowbrook' && konum(kA).x === 512 && konum(kB).x === 512
  && konum(kB).scene_id === 'meadowbrook' && konum(kIc).scene_id === 'indoor_smithy'
  && db.prepare("SELECT COUNT(*) n FROM map_explored WHERE scene_id='meadowbrook'").get().n === 0
  && db.prepare("SELECT COUNT(*) n FROM map_explored WHERE scene_id='indoor_smithy'").get().n === 1,
  `${kr.tasinan} tasindi, ${kr.silinenKesif} kesif`);
ok('konumlariSifirla: bos sahne listesi hicbir seye dokunmaz',
  islem.konumlariSifirla(db, { sahneler: [], hedef: { sahne: 'meadowbrook', x: 1, y: 1 } }).tasinan === 0);

/* Hedef, acik sahnenin haritasindan: kucuk haritanin (488,376) noktasi buyuk haritada kirin kosesidir */
const vb = islem.varsayilanBaslangic(ROOT);
ok('varsayilanBaslangic: scenes.json default sahnesinin haritasindaki baslangic',
  vb.sahne === 'meadowbrook' && vb.x === 9224 && vb.y === 2168, JSON.stringify(vb));

/* ==========================================================================
 * 10) ARACIN KENDISI: dosyayi baska bir surec tutuyorsa (baska portta sunucu)
 *     Gecici bir proje kopyasinda kosar; gercek veritabanina dokunmaz.
 * ========================================================================== */
console.log('\n--- arac, dosyayi baskasi tutarken ---');
{
  const kopya = path.join(path.dirname(dbYolu), 'proje'), dosya = path.join(kopya, 'data/db/crocus.sqlite');
  for (const k of ['tools/admin.js', 'tools/admin-islemler.js', 'server/db', 'shared', 'package.json']) fs.cpSync(path.join(ROOT, k), path.join(kopya, k), { recursive: true });
  for (const f of ['items.json', 'skills.json']) fs.cpSync(path.join(ROOT, 'data', f), path.join(kopya, 'data', f));
  fs.mkdirSync(path.dirname(dosya)); fs.mkdirSync(path.join(kopya, 'config'));
  const bosPort = await new Promise((coz) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => coz(port)); }); });
  fs.writeFileSync(path.join(kopya, 'config/server.config.json'), JSON.stringify({ port: bosPort, db: { file: 'data/db/crocus.sqlite' } }));
  db.prepare('VACUUM INTO ?').run(dosya);

  const tutan = new DatabaseSync(dosya);
  tutan.exec('PRAGMA journal_mode = WAL');
  tutan.prepare('SELECT COUNT(*) FROM characters').get();
  const p = spawn(process.execPath, [path.join(kopya, 'tools/admin.js')], { cwd: kopya, stdio: ['pipe', 'pipe', 'pipe'] }), bitti = new Promise((coz) => p.once('close', coz));
  let yeni = '';
  for (const a of [p.stdout, p.stderr]) a.on('data', (d) => { yeni += d; });
  /** Beklenen yazi gelince cevap yazar; o ana kadarki ciktiyi doner. */
  const cevap = async (soru, yaz) => {
    for (let i = 0; i < 200 && !yeni.includes(soru) && p.exitCode === null; i++) await new Promise((r) => setTimeout(r, 50));
    const gelen = yeni; yeni = '';
    p.stdin.write(`${yaz}\n`);
    return gelen;
  };
  try {
    const menu = await cevap('Secim:', '4');
    const red = await cevap('Enter...', '');
    ok('Dosyayi baskasi tutarken arac acilir ama islem yapilmaz, sebebi yazilir',
      menu.includes('KAPALI') && red.includes('başka bir program kullanıyor') && !red.includes('Karakter adi'), red.trim().split('\n')[0]);
    await cevap('Secim:', '1');
    const ozet = await cevap('Enter...', '');
    ok('Bakma islemleri o sirada da calisir', ozet.includes('DUNYA OZETI'));
    tutan.close();
    await cevap('Secim:', '4');
    const kabul = await cevap('Karakter adi', '');
    ok('Oteki kapaninca islem yapilir', kabul.includes('Karakter adi') && !kabul.includes('başka bir program'));
    await cevap('Enter...', ''); await cevap('Secim:', '0');
  } finally { if (tutan.isOpen) tutan.close(); p.stdin.end(); setTimeout(() => p.kill(), 3000).unref(); await bitti; }
}

/* ==========================================================================
 * TEMIZLIK
 * ========================================================================== */
db.close();
try { fs.rmSync(path.dirname(dbYolu), { recursive: true, force: true }); } catch { /* onemli degil */ }

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
