/**
 * tools/admin.js
 * ---------------------------------------------------------------------------
 * YONETIM ARACI  ("npm run admin")
 *
 * Menuden numara secersin, sorulari cevaplarsin, is biter. SQL yazmak,
 * tablo adi bilmek, komut ezberlemek gerekmez.
 *
 * NEDEN BOYLE BIR SEY GEREKIYOR:
 * Oyunda "yonetici" rolu yok - her sey veritabaninda duruyor. Veritabanina
 * elle dokunmak ise uc yerden tehlikeli:
 *
 *   1. SUNUCU AYAKTAYKEN oyundaki bir oyuncunun akcesini degistirirsen,
 *      sunucu 30 saniyede bir bellekteki ESKI degeri diske yazar ve yaptigin
 *      is buharlasir. Arazi/yapi ise acilista bellege yuklendigi icin
 *      degisiklik hic gorunmez.
 *   2. SQLite'ta yabanci anahtarlar VARSAYILAN OLARAK KAPALI. Acmadan
 *      karakter silersen envanteri, ekipmani ve ugraslari oksuz satir olarak
 *      veritabaninda kalir.
 *   3. Yedek almadan yapilan bir hatanin geri donusu yok.
 *
 * Arac ucunu de kendisi halleder: sunucunun ayakta olup olmadigina bakar,
 * tehlikeli islemleri sunucu acikken YAPTIRMAZ, yabanci anahtarlari acar,
 * silme/temizleme oncesi otomatik yedek alir.
 *
 * Veriye dokunan kod burada DEGIL - `tools/admin-islemler.js` icinde, cunku
 * silen kodun test edilebilmesi gerekiyor (tests/admin.test.mjs).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { MAX_SKILL_LEVEL } from '../shared/constants.js';
import * as islem from './admin-islemler.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/server.config.json'), 'utf8'));
const DB_FILE = path.resolve(ROOT, config.db.file);
const PORT = config.port || 8080;

const ITEMS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/items.json'), 'utf8')).items;
const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const SKILLS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/skills.json'), 'utf8')).lines;

/* ==========================================================================
 * ALTYAPI
 * ========================================================================== */

if (!fs.existsSync(DB_FILE)) {
  console.log(`\nVeritabani bulunamadi: ${DB_FILE}`);
  console.log('Once sunucuyu bir kere calistir (npm start) - dosyayi o kurar.\n');
  process.exit(1);
}

const db = new DatabaseSync(DB_FILE);
/* Bu ayar SQLite'ta BAGLANTI BASINADIR ve varsayilani kapalidir. Acmazsak
 * "karakteri sil" dedigimizde envanteri geride kalir. */
db.exec('PRAGMA foreign_keys = ON');

const rl = readline.createInterface({ input: stdin, output: stdout });
/* Girdi biterse (Ctrl+D) yigin izi basmak yerine sessizce bos donup cikalim. */
let kapandi = false;
rl.on('close', () => { kapandi = true; });
const sor = async (q) => {
  if (kapandi) return '';
  try { return await rl.question(q); } catch { kapandi = true; return ''; }
};

let durum = { acik: false, oyuncu: 0 };

async function sunucuDurumu() {
  try {
    const r = await fetch(`http://localhost:${PORT}/status`, { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return { acik: false, oyuncu: 0 };
    const j = await r.json();
    return { acik: true, oyuncu: j.players ?? 0 };
  } catch {
    return { acik: false, oyuncu: 0 };
  }
}

/**
 * Sunucu acikken yapilmamasi gereken islemler icin kapi.
 * Uyarmak yerine ENGELLIYORUZ: uyariyi gecen kullanici isinin buharlastigini
 * ancak saatler sonra fark eder.
 */
function sunucuKapaliOlmali(neden) {
  if (!durum.acik) return true;
  console.log(`\n  YAPILAMAZ: sunucu su an CALISIYOR (${durum.oyuncu} oyuncu bagli).`);
  console.log(`  ${neden}`);
  console.log('  Sunucuyu durdur (calistigi pencerede Ctrl+C), sonra bu araci yeniden ac.\n');
  return false;
}

/** Yedek al. Silme/temizleme oncesi kendiliginden cagrilir. */
function yedekAl(etiket = 'yedek') {
  const damga = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const hedef = `${DB_FILE}.${etiket}-${damga}.bak`;
  /* WAL'daki degisiklikler ana dosyaya yazilmadan kopyalarsak yedek eksik
   * kalir - once kontrol noktasi. */
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* WAL yoksa sorun degil */ }
  fs.copyFileSync(DB_FILE, hedef);
  console.log(`  Yedek alindi: ${path.basename(hedef)}`);
  return hedef;
}

async function onayla(mesaj) {
  console.log(`\n  ${mesaj}`);
  const c = await sor('  Devam etmek icin EVET yaz (baska bir sey = iptal): ');
  if (c.trim() !== 'EVET') { console.log('  Iptal edildi.\n'); return false; }
  return true;
}

/** Ad parcasiyla karakter arar; birden fazlaysa sectirir. */
async function karakterSec(soruMetni = '  Karakter adi (parcasi yeter): ') {
  const q = (await sor(soruMetni)).trim();
  if (!q) return null;

  const bulunan = islem.karakterAra(db, q);
  if (!bulunan.length) { console.log('  Boyle bir karakter yok.\n'); return null; }
  if (bulunan.length === 1) return bulunan[0];

  console.log(`\n  ${bulunan.length} sonuc:`);
  bulunan.forEach((c, i) => {
    const ban = c.banned_until && c.banned_until > Date.now() ? '  [BANLI]' : '';
    console.log(`   ${String(i + 1).padStart(2)}) ${c.name.padEnd(20)} ${String(c.coins).padStart(7)} akce${ban}`);
  });
  const s = Number(await sor('  Hangisi? (numara, bos = vazgec): '));
  return bulunan[s - 1] || null;
}

/* ==========================================================================
 * MENU ISLEMLERI  (soru sorar; isi admin-islemler.js yapar)
 * ========================================================================== */

function gosterDunyaOzeti() {
  const o = islem.dunyaOzeti(db);
  console.log('\n  --- DUNYA OZETI ---');
  console.log(`  Karakter        : ${o.karakter}`);
  console.log(`  Hesap           : ${o.hesap}`);
  console.log(`  Banli hesap     : ${o.banli}`);
  console.log(`  Sahipli arazi   : ${o.sahipliArazi}`);
  console.log(`  Bos arazi       : ${o.bosArazi}`);
  console.log(`  Arazi yapisi    : ${o.araziYapisi}`);
  console.log(`  Kirali stant    : ${o.kiraliStant}`);
  console.log(`  Kirali bina     : ${o.kiraliBina}`);
  console.log(`  Ekonomi kaydi   : ${o.ekonomiKaydi}`);
  console.log(`  Veritabani      : ${(fs.statSync(DB_FILE).size / 1024 / 1024).toFixed(1)} MB\n`);
}

function gosterOyuncuListesi() {
  const satirlar = islem.oyuncuListesi(db);
  console.log(`\n  --- EN COK OYNAYAN ${satirlar.length} KARAKTER ---`);
  console.log('     id  isim                   akce  sv    sure  durum');
  for (const c of satirlar) {
    const ban = c.banned_until && c.banned_until > Date.now() ? 'BANLI' : '';
    console.log(`   ${String(c.id).padStart(4)}  ${c.name.padEnd(20)} ${String(c.coins).padStart(6)}  ${String(c.enYuksek ?? 1).padStart(2)}  ${String(Math.round(c.playtime_ms / 60000)).padStart(5)}dk  ${ban}`);
  }
  console.log();
}

async function gosterOyuncuDetayi() {
  const k = await karakterSec();
  if (!k) return;
  const d = islem.oyuncuDetayi(db, k.id);
  const c = d.karakter;
  console.log(`\n  --- ${c.name} (id ${c.id}) ---`);
  console.log(`  Akce      : ${c.coins}`);
  console.log(`  Konum     : ${c.scene_id} (${Math.round(c.x)}, ${Math.round(c.y)})`);
  console.log(`  Can/Karin : ${Math.round(c.hp)} / ${Math.round(c.hunger)}`);
  console.log(`  Oynama    : ${Math.round(c.playtime_ms / 60000)} dakika`);
  const b = d.hesap.banned_until;
  console.log(`  Durum     : ${b && b > Date.now() ? `BANLI - bitis ${new Date(b).toLocaleString('tr-TR')}` : 'temiz'}`);
  console.log(`  Ugraslar  : ${d.ugraslar.length ? d.ugraslar.map((s) => `${s.skill_id} sv.${s.level}`).join(', ') : 'hepsi 1. seviye'}`);
  console.log(`  Canta     : ${d.canta.length ? d.canta.map((i) => `${ITEM[i.item_id]?.name ?? i.item_id} x${i.qty}`).join(', ') : 'bos'}`);
  console.log(`  Arazi     : ${d.araziler.length ? d.araziler.map((a) => `${a.scene_id}/${a.plot_key}`).join(', ') : 'yok'}\n`);
}

async function akceIslemi() {
  if (!sunucuKapaliOlmali('Oyuncu oyundaysa sunucu 30 saniye icinde eski akceyi geri yazar.')) return;
  const k = await karakterSec();
  if (!k) return;
  console.log(`\n  ${k.name} su an ${k.coins} akceye sahip.`);
  const y = (await sor('  Yeni akce (basina + ya da - koyarsan EKLER/CIKARIR): ')).trim();
  if (!y) return;

  const yeni = (y.startsWith('+') || y.startsWith('-')) ? k.coins + Number(y) : Number(y);
  if (!Number.isFinite(yeni)) { console.log('  Sayi anlasilmadi.\n'); return; }

  const sonuc = islem.akceAyarla(db, k.id, yeni);
  console.log(`  ${k.name}: ${k.coins} -> ${sonuc} akce\n`);
}

async function ugrasIslemi() {
  if (!sunucuKapaliOlmali('Oyuncu oyundaysa sunucu eski seviyeyi geri yazar.')) return;
  const k = await karakterSec();
  if (!k) return;

  console.log('\n  Ugraslar:');
  for (let i = 0; i < SKILLS.length; i += 2) {
    console.log('   ' + SKILLS.slice(i, i + 2)
      .map((s) => `${s.id.padEnd(15)} ${(s.name || '').padEnd(18)}`).join(''));
  }
  const id = (await sor('\n  Hangi ugras? (kimlik yaz, ornek: mining) ')).trim();
  if (!SKILLS.some((s) => s.id === id)) { console.log('  Boyle bir ugras yok.\n'); return; }

  const sv = Number(await sor(`  Seviye (1-${MAX_SKILL_LEVEL}): `));
  if (!(sv >= 1 && sv <= MAX_SKILL_LEVEL)) { console.log('  Gecersiz seviye.\n'); return; }

  const r = islem.ugrasAyarla(db, k.id, id, sv);
  console.log(`  ${k.name}: ${id} artik seviye ${r.seviye} (${r.xp} xp)\n`);
}

async function esyaIslemi() {
  if (!sunucuKapaliOlmali('Oyuncu oyundaysa sunucu eski cantayi geri yazar.')) return;
  const k = await karakterSec();
  if (!k) return;

  const ara = (await sor('  Esya adi ya da kimligi (parcasi yeter): ')).trim().toLowerCase();
  if (!ara) return;
  const adaylar = ITEMS.filter((i) =>
    i.id.toLowerCase().includes(ara) || i.name.toLowerCase().includes(ara));
  if (!adaylar.length) { console.log('  Boyle bir esya yok.\n'); return; }

  let esya = adaylar[0];
  if (adaylar.length > 1) {
    console.log();
    adaylar.slice(0, 20).forEach((i, n) => console.log(`   ${String(n + 1).padStart(2)}) ${i.name.padEnd(22)} (${i.id})`));
    esya = adaylar[Number(await sor('  Hangisi? ')) - 1];
    if (!esya) return;
  }

  const adet = Math.max(1, Math.round(Number(await sor(`  Kac tane ${esya.name}? `)) || 1));
  const r = islem.esyaVer(db, k.id, esya, adet);
  console.log(`  ${k.name} cantasina ${r.konan} ${esya.name} kondu.`);
  if (r.kalan > 0) console.log(`  ${r.kalan} tanesi SIGMADI - canta dolu.`);
  console.log();
}

async function vitalIslemi() {
  if (!sunucuKapaliOlmali('Oyuncu oyundaysa sunucu eski degerleri geri yazar.')) return;
  const k = await karakterSec();
  if (!k) return;
  islem.vitalDoldur(db, k.id);
  console.log(`  ${k.name}: can, takat ve karin dolduruldu.\n`);
}

function gosterArazileri() {
  const satirlar = islem.sahipliAraziler(db);
  console.log(`\n  --- SAHIPLI ARAZILER (${satirlar.length}) ---`);
  for (const a of satirlar) {
    console.log(`   ${a.scene_id.padEnd(12)} ${a.plot_key.padEnd(16)} ${(a.sahip ?? '(sahipsiz)').padEnd(20)} ${a.yapi} yapi`);
  }
  console.log();
}

async function araziIslemi() {
  if (!sunucuKapaliOlmali('Araziler acilista bellege yuklenir; sunucu acikken degisiklik gorunmez.')) return;
  const k = await karakterSec('  Kimin arazileri bosaltilsin? ');
  if (!k) return;

  const d = islem.oyuncuDetayi(db, k.id);
  if (!d.araziler.length) { console.log(`  ${k.name} arazi tutmuyor.\n`); return; }

  console.log(`\n  ${k.name} ${d.araziler.length} arazi tutuyor: ${d.araziler.map((a) => a.plot_key).join(', ')}`);
  console.log('  Uzerlerindeki yapilar (cit, sandik, tezgah...) da silinecek.');
  if (!await onayla('Bu araziler bosaltilacak.')) return;

  yedekAl('arazi');
  const r = islem.araziBosalt(db, k.id);
  console.log(`  ${r.arazi} arazi bosaldi, ${r.yapi} yapi silindi. Tapu masasinda tekrar satilikta.\n`);
}

async function banIslemi() {
  const k = await karakterSec('  Kim banlansin? ');
  if (!k) return;
  console.log('\n  Sure: gun sayisi yaz (ornek 7). Surekli ban icin 0 yaz.');
  const gun = Number(await sor('  Kac gun? '));
  if (!Number.isFinite(gun)) { console.log('  Sayi anlasilmadi.\n'); return; }

  const bitis = islem.banAt(db, k.player_id, gun);
  console.log(`  ${k.name} banlandi. Bitis: ${gun <= 0 ? 'surekli' : new Date(bitis).toLocaleString('tr-TR')}`);
  if (durum.acik) {
    console.log('  NOT: ban GIRISTE kontrol ediliyor. Oyuncu su an oyundaysa cikana kadar oynar.');
  }
  console.log();
}

async function banKaldirIslemi() {
  const banlilar = islem.banliListesi(db);
  if (!banlilar.length) { console.log('\n  Banli kimse yok.\n'); return; }
  console.log('\n  Banli hesaplar:');
  banlilar.forEach((b, i) =>
    console.log(`   ${String(i + 1).padStart(2)}) ${b.name.padEnd(20)} bitis ${new Date(b.banned_until).toLocaleString('tr-TR')}`));
  const secilen = banlilar[Number(await sor('  Hangisinin bani kalksin? (numara): ')) - 1];
  if (!secilen) return;
  islem.banKaldir(db, secilen.playerId);
  console.log(`  ${secilen.name} artik girebilir.\n`);
}

async function silmeIslemi() {
  if (!sunucuKapaliOlmali('Silinen karakter oyundaysa sunucu onu tekrar diske yazar.')) return;
  const k = await karakterSec('  Kim silinsin? ');
  if (!k) return;

  const d = islem.oyuncuDetayi(db, k.id);
  console.log(`\n  ${k.name} silinecek. Beraberinde gidenler:`);
  console.log('    envanter, ekipman, ugraslar, kesif haritasi');
  console.log(`    ${d.araziler.length} arazi BOSALACAK (uzerindeki yapilar da silinecek)`);
  if (!await onayla('Bu geri alinamaz.')) return;

  yedekAl('silme');
  const r = islem.karakterSil(db, k.id);
  console.log(`  ${k.name} silindi. ${r.arazi} arazi bosaldi, ${r.yapi} yapi kaldirildi.\n`);
}

async function konumSifirlaIslemi() {
  if (!sunucuKapaliOlmali('Oyuncu oyundaysa sunucu eski konumu geri yazar.')) return;

  const sahneDosyasi = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8'));
  const kapaliSahneler = (sahneDosyasi.scenes || []).filter((s) => s.kapali).map((s) => s.id);
  const sahneler = ['meadowbrook', ...kapaliSahneler];

  /* Hedef: yeni haritanin player_start noktasi (Tiled'da kind ozelligi). */
  const haritaYolu = path.join(ROOT, 'assets/maps/meadowbrook.tmj');
  const harita = JSON.parse(fs.readFileSync(haritaYolu, 'utf8'));
  const ozellik = (o, ad) => (o.properties || []).find((p) => p.name === ad)?.value;
  let baslangic = null;
  for (const katman of harita.layers || []) {
    for (const o of katman.objects || []) {
      if (o.name === 'player_start' || o.type === 'player_start' || o.class === 'player_start'
          || ozellik(o, 'kind') === 'player_start') baslangic = o;
    }
  }
  if (!baslangic) { console.log('\n  HATA: meadowbrook.tmj içinde "player_start" bölgesi bulunamadı.\n'); return; }
  const hedef = { sahne: 'meadowbrook', x: baslangic.x, y: baslangic.y };

  const yer = sahneler.map(() => '?').join(',');
  const sayi = db.prepare(`SELECT COUNT(*) c FROM characters WHERE scene_id IN (${yer})`).get(...sahneler).c | 0;
  console.log(`\n  Sıfırlanacak sahneler: ${sahneler.join(', ')}`);
  console.log(`  Hedef: ${hedef.sahne} (${hedef.x}, ${hedef.y}). Meadowbrook keşif kayıtları da silinir.`);
  if (!sayi) { console.log('  Taşınacak karakter yok.\n'); return; }
  if (!await onayla(`${sayi} karakter yeni Meadowbrook başlangıcına taşınacak.`)) return;

  yedekAl('konum');
  const r = islem.konumlariSifirla(db, { sahneler, hedef });
  console.log(`  ${r.tasinan} karakter taşındı, ${r.silinenKesif} keşif kaydı silindi.\n`);
}

async function temizlikIslemi() {
  if (!sunucuKapaliOlmali('Silme islemi bellekteki oyuncularla catisir.')) return;

  console.log('\n  --- TEST KARAKTERLERINI TEMIZLE ---');
  console.log('  KORUNACAK karakterlerin adlarini virgulle yaz.');
  console.log('  Yazmadigin HER karakter silinir.\n');

  const girdi = (await sor('  Korunacak isimler (ornek: Onur, swor): ')).trim();
  if (!girdi) { console.log('  Bos birakildi - hicbir sey yapilmadi.\n'); return; }

  const adlar = girdi.split(',').map((s) => s.trim()).filter(Boolean);
  const bulunan = [];
  let eksik = false;
  for (const ad of adlar) {
    const c = islem.karakterAdiyla(db, ad);
    if (c) bulunan.push(c);
    else { eksik = true; console.log(`  UYARI: "${ad}" diye bir karakter YOK - yazim hatasi olabilir.`); }
  }
  /* Yanlis yazilan bir isim, korumak istedigin karakterin silinmesi demek.
   * O yuzden tek harf hatasinda bile devam etmiyoruz. */
  if (eksik) { console.log('\n  Bulunamayan isim var. Once duzelt.\n'); return; }

  const toplam = islem.dunyaOzeti(db).karakter;
  console.log(`\n  Korunacak (${bulunan.length}): ${bulunan.map((c) => c.name).join(', ')}`);
  console.log(`  Silinecek : ${toplam - bulunan.length} karakter (toplam ${toplam})`);
  if (toplam === bulunan.length) { console.log('  Silinecek bir sey yok.\n'); return; }
  if (!await onayla(`${toplam - bulunan.length} karakter ve butun esyalari silinecek.`)) return;

  yedekAl('temizlik');
  const r = islem.toplulukTemizligi(db, bulunan.map((c) => c.id));
  db.exec('VACUUM');                          // silinen yer dosyadan da dussun
  console.log(`  ${r.silinen} karakter silindi, ${r.arazi} arazi bosaldi, ${r.yapi} yapi kaldirildi.`);
  gosterDunyaOzeti();
}

/* ==========================================================================
 * MENU
 * ========================================================================== */

const MENU = [
  ['1', 'Dunya ozeti', gosterDunyaOzeti],
  ['2', 'Oyuncu listesi', gosterOyuncuListesi],
  ['3', 'Bir oyuncunun bilgileri', gosterOyuncuDetayi],
  [],
  ['4', 'Akce ver / al', akceIslemi],
  ['5', 'Ugras seviyesi ayarla', ugrasIslemi],
  ['6', 'Esya ver', esyaIslemi],
  ['7', 'Can / takat / karin doldur', vitalIslemi],
  [],
  ['8', 'Arazileri listele', gosterArazileri],
  ['9', 'Bir oyuncunun arazilerini bosalt', araziIslemi],
  [],
  ['10', 'BAN at', banIslemi],
  ['11', 'BAN kaldir', banKaldirIslemi],
  ['12', 'Karakter sil', silmeIslemi],
  ['13', 'Test karakterlerini temizle', temizlikIslemi],
  [],
  ['14', 'Yedek al', () => yedekAl('elle')],
  ['15', 'Konumları sıfırla (yeni Meadowbrook)', konumSifirlaIslemi],
];

async function menu() {
  durum = await sunucuDurumu();

  console.log('\n==========================================');
  console.log('  CROCUS PLAINS - YONETIM');
  console.log('==========================================');
  console.log(durum.acik
    ? `  Sunucu: CALISIYOR (${durum.oyuncu} oyuncu)\n  -> sadece bakma, ban ve yedek yapilabilir`
    : '  Sunucu: KAPALI  -> her sey yapilabilir');
  console.log(`  Veritabani: ${path.basename(DB_FILE)}\n`);

  for (const [no, ad] of MENU) {
    if (!no) { console.log(); continue; }
    console.log(`   ${no.padStart(2)}) ${ad}`);
  }
  console.log('    0) Cikis');

  const s = (await sor('\n  Secim: ')).trim();
  if (s === '0' || s === '') return false;

  const secilen = MENU.find(([no]) => no === s);
  if (!secilen) { console.log('  Boyle bir secenek yok.\n'); return true; }

  try {
    await secilen[2]();
  } catch (e) {
    /* Yarim kalmis bir islem veritabanini kilitli birakmasin. */
    try { db.exec('ROLLBACK'); } catch { /* acik islem yoktu */ }
    console.log(`\n  HATA: ${e.message}\n`);
  }
  await sor('  Devam etmek icin Enter...');
  return true;
}

console.log('\nCROCUS PLAINS yonetim araci');
while (await menu()) { /* menu false donunce cikar */ }
rl.close();
db.close();
console.log('\nGorusuruz.\n');
