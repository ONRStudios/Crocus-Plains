/**
 * server/index.js
 * ---------------------------------------------------------------------------
 * CROCUS PLAINS - SUNUCU GIRIS NOKTASI
 *
 * Yaptiklari:
 *   1. Ayarlari okur, portun bos oldugunu dener
 *   2. Veritabanini acar / semayi kurar
 *   3. data/*.json iceriklerini yukler ve DOGRULAR
 *   4. Tiled haritalarini yukler, sahneleri kurar
 *   5. Eski (kucuk) haritanin kayitlarini bir kez tasir (server/db/gecis.js)
 *   6. HTTP (istemci dosyalari) + WebSocket (oyun) sunucusunu baslatir
 *   7. Otoriter tick dongusunu calistirir
 *
 * Calistirma:  npm start
 * Disaridan baglanti icin: docs/DEPLOYMENT.md
 * ---------------------------------------------------------------------------
 */
import { Session } from './net/session.js';
import { portuDene } from './net/port.js';
import { statikSunucu } from './net/statik.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

import { openDatabase, closeDatabase, denemeDbUyarisi } from './db/database.js';
import { syncItemDefs, syncRecipeDefs, stats } from './db/repositories.js';
import { buyukHaritayaGec } from './db/gecis.js';
import { Content } from './content/content.js';
import { World } from './game/world.js';
import { validateStops } from './game/travel.js';
import { validatePlots, loadPlots } from './game/plots.js';
import { loadBuilds } from './game/build.js';
import { validateStalls, loadStalls } from './game/market.js';
import { validateBuildings, loadRentals } from './game/rentals.js';
import { kapaliSaatleriniIsle } from './game/kapali.js';
import { attachWebSocket } from './net/wsServer.js';
import { kimlikAyari, istemciAyari } from './auth/ayar.js';
import { googleAnahtarKaynagi, sabitAnahtarKaynagi } from './auth/firebaseBelge.js';
import { TICK_RATE, PROTOCOL_VERSION } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ==========================================================================
 * 1) AYARLAR
 * ========================================================================== */
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/server.config.json'), 'utf8'));
const HOST = process.env.HOST || config.host || '0.0.0.0';
const PORT = Number(process.env.PORT || config.port || 8080);
/**
 * VERITABANI DOSYASI cevre degiskeniyle degistirilebilir.
 *
 * Buna testler icin ihtiyac var: test kosucusu kendi sunucusunu kendi
 * veritabaniyla kaldirir, boylece testler senin kayitli oyununa dokunmaz -
 * her kosuda birikip duran test karakterleri de artik ayri bir dosyada.
 * Gunluk kullanimda bos birakilir, config'teki dosya kullanilir.
 */
const DB_FILE = process.env.DB_FILE || config.db.file;

/* GIRIS MODU: hatali ayarda veritabani/port acilmadan cik. */
let kimlik;
try {
  kimlik = { ...kimlikAyari(config, process.env, HOST), anahtarBul: null };
  if (kimlik.mode === 'firebase') {
    kimlik.anahtarBul = kimlik.testAnahtarDosyasi
      ? sabitAnahtarKaynagi(JSON.parse(fs.readFileSync(kimlik.testAnahtarDosyasi, 'utf8')))
      : googleAnahtarKaynagi();
  }
} catch (e) {
  console.error('\nKİMLİK AYARI HATASI:\n' + e.message + '\n');
  process.exit(1);
}
if (kimlik.uyarilar.length) {
  const cizgi = '='.repeat(60);
  console.warn('\n' + cizgi + '\n  ' + 'uyarı'.toLocaleUpperCase('tr-TR'));
  for (const u of kimlik.uyarilar) console.warn('\n  ' + u);
  console.warn('\n' + cizgi + '\n');
}

/* ==========================================================================
 * 2) STATIK DOSYA SUNUCUSU
 *    Istemci + varliklar + veri dosyalari: server/net/statik.js
 * ========================================================================== */
const statik = statikSunucu({ kok: ROOT });

function serveStatic(req, res) {
  if (req.url === '/status' || req.url === '/health') {
    const body = JSON.stringify({
      ok: true,
      game: 'Crocus Plains',
      protocol: PROTOCOL_VERSION,
      tickRate: TICK_RATE,
      players: world.playerCount(),
      uptimeSec: Math.round(process.uptime()),
      perf: world.perf,
      /* GIDEN TRAFIK. Oyuncu basina saniyede kac bayt - tick suresi kadar
       * onemli: tick 0.5 ms olsa da her oyuncuya 50 KB/sn yolluyorsan yuz
       * oyuncuyu tasiyamazsin. Tur bazinda ayrim nerede israf oldugunu
       * gosterir. */
      net: (() => {
        const sn = Math.max(1, process.uptime());
        const o = Session.out;
        const tur = Object.entries(o.byType)
          .sort((a, b) => b[1] - a[1]).slice(0, 6)
          .map(([k, v]) => [k, Math.round(v / sn)]);
        return {
          bytesPerSec: Math.round(o.bytes / sn),
          msgsPerSec: Math.round(o.msgs / sn),
          perPlayerBytesPerSec: world.playerCount()
            ? Math.round(o.bytes / sn / world.playerCount()) : 0,
          topTypesBytesPerSec: Object.fromEntries(tur),
        };
      })(),
      content: content.summary(),
      db: stats(),
    }, null, 2);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    return res.end(body);
  }

  if ((req.url || '').split('?')[0] === '/auth-config') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(istemciAyari(kimlik)));
  }

  return statik.sun(req, res);
}

/* ==========================================================================
 * 3) ACILIS
 * ========================================================================== */
console.log('\n=========================================');
console.log('  CROCUS PLAINS - sunucu baslatiliyor');
console.log('=========================================\n');

/**
 * Port dinlenemiyor: sebebi yaz ve CIK. Iki yerden gelir: veritabani
 * acilmadan onceki deneme ve asil dinleme (asagida httpServer).
 */
function dinlemeHatasi(e) {
  if (e.code === 'EADDRINUSE') {
    console.error(`
PORT DOLU: ${PORT} portunu başka bir süreç kullanıyor.
Neredeyse her zaman sebebi: önceki sunucu hâlâ çalışıyor.

  Kimin tuttuğunu bul :  netstat -ano | findstr :${PORT}
  Kapat               :  taskkill /PID <pid> /F
  Ya da başka port    :  set PORT=8081 && npm start
`);
  } else {
    console.error(`\nSUNUCU BASLATILAMADI: ${e.message}\n`);
  }
  process.exit(1);
}

// Veritabanina dokunmadan ONCE: eski sunucu hala aciksa kayitlar degismesin (bkz. net/port.js)
try { await portuDene(PORT, HOST); } catch (e) { dinlemeHatasi(e); }

const dbUyarisi = denemeDbUyarisi({ denemeSahne: process.env.DENEME_SAHNE, dosya: DB_FILE, asil: config.db.file, kok: ROOT });
if (dbUyarisi) console.warn(dbUyarisi);
openDatabase(DB_FILE, ROOT);

let content;
try {
  // DENEME_SAHNE: kapali bir deneme sahnesini (data/scenes.json "deneme": true) acar, her giris oraya
  content = new Content(ROOT, { denemeSahne: process.env.DENEME_SAHNE || '' });
} catch (e) {
  console.error('\nICERIK HATASI:\n' + e.message + '\n');
  process.exit(1);
}
for (const w of content.warnings) console.warn(`[icerik] ${w}`);
if (content.denemeSahne) console.log(`[deneme] DENEME_SAHNE=${process.env.DENEME_SAHNE}: "${content.denemeSahne}" sahnesi ${content.scenes[content.denemeSahne].map} haritasiyla acik, her giris onun baslangicina`);

syncItemDefs(content.itemList);
syncRecipeDefs(content.recipeList);
console.log('[icerik]', JSON.stringify(content.summary()));

const world = new World(content, ROOT, config);
try {
  world.load();
} catch (e) {
  console.error('\nHARITA HATASI:\n' + e.message + '\n');
  process.exit(1);
}

validateStops(world);

/* Kapali sahnelerin parsel saatleri donar; yeniden acilanlar telafi edilir. */
{
  const kapaliSonuc = kapaliSaatleriniIsle(content);
  if (kapaliSonuc.damgalanan.length || kapaliSonuc.telafi.length) {
    console.log(`[kapali] damgalanan: ${kapaliSonuc.damgalanan.join(',') || '-'}; `
      + `telafi: ${kapaliSonuc.telafi.map((t) => `${t.sceneId} +${Math.round(t.ms / 60000)} dk`).join(',') || '-'}`);
  }
}

/* BUYUK MEADOWBROOK: eski haritanin konumlari ve sisi bir kez tasinir, once yedek alinir.
 * loadStalls'tan ONCE: kaydin eski haritaya ait oldugunu tezgahlarin yeri soyler. */
try {
  const gecis = buyukHaritayaGec({ dosya: path.resolve(ROOT, DB_FILE), world, content });
  if (gecis) {
    console.log(`[gecis] ${gecis.konum} karakter tasindi, ${gecis.baslangic} baslangica kondu, ${gecis.sis} sis; `
      + `yedek: ${gecis.yedek ? path.basename(gecis.yedek) : 'gerekmedi'}`);
  }
} catch (e) {
  console.error(`\nGEÇİŞ HATASI:\n${e.message}\nKayıtlar değişmedi.${e.yedek ? ` Yedek: ${e.yedek}` : ''}\n`);
  process.exit(3);          // ayri kod: servis yeniden baslatmasin, her deneme yeni bir yedek yazar (docs/DEPLOYMENT.md 2.5)
}

/* ARAZI (BLOK E1): once haritadaki parselleri DOGRULA (hepsi esit olcude mi?),
 * sonra veritabaniyla esitle. Bozuk bir parsel dizilimi oyunun icinde degil
 * burada gorulsun. */
try {
  validatePlots(world);
  loadPlots(world);
  loadBuilds(world);          // BLOK E2: kayitli cit/kapi/sandik/tezgah geri dogar
  validateStalls(world);      // BLOK E3: pazar standlari haritadan okunur
  loadStalls(world);
  validateBuildings(world);   // BLOK E4: kiralik binalar (ic mekan parseli sart)
  loadRentals(world);
} catch (e) {
  console.error('\nARAZI HATASI:\n' + e.message + '\n');
  process.exit(1);
}

const httpServer = http.createServer(serveStatic);

/**
 * ACILIS HATASI = OLUMCUL.
 *
 * Bu dinleyici olmazsa "port dolu" hatasi asagidaki uncaughtException
 * yakalayicisina dusup YUTULUR: sunucu hicbir seyi dinlemez ama surec ayakta
 * kalir. Her basarisiz "npm start" bir zombi surec birakir, portu tutan ESKI
 * surec calismaya devam eder ve degisikliklerin hic yuklenmez.
 *
 * SIRA ONEMLI: attachWebSocket'ten ONCE. "ws" kutuphanesi de httpServer'a bir
 * 'error' dinleyicisi ekler ve hatayi WebSocketServer'a yonlendirir; once o
 * calisirsa asagidaki net mesaj hic gorunmez.
 */
httpServer.on('error', dinlemeHatasi);

attachWebSocket(httpServer, { world, content, config, kimlik });

httpServer.listen(PORT, HOST, () => {
  serverStarted = true;
  world.start();
  const nets = os.networkInterfaces();
  const lan = Object.values(nets).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);

  console.log('\n-----------------------------------------');
  console.log(`  Dinleniyor: ${HOST}:${PORT}`);
  console.log(`  Bu bilgisayardan : http://localhost:${PORT}`);
  for (const ip of lan) console.log(`  Yerel agdan      : http://${ip}:${PORT}`);
  if (config.publicUrl) console.log(`  Internetten      : ${config.publicUrl}`);
  else console.log('  Internetten      : port yonlendirme gerekiyor -> docs/DEPLOYMENT.md');
  console.log(`  Durum/ping testi : http://localhost:${PORT}/status`);
  console.log('-----------------------------------------\n');
});

/* ==========================================================================
 * 4) DUZGUN KAPANIS - cikarken herkesi kaydet
 * ========================================================================== */
let shuttingDown = false;
/** Sunucu portu dinlemeye basladi mi? Acilis oncesi hatalar OLUMCULDUR. */
let serverStarted = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[${signal}] kapaniyor, oyuncular kaydediliyor...`);
  world.stop();
  world.saveAll();
  closeDatabase();
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (e) => {
  console.error('[YAKALANMAMIS HATA]', e);
  // Oyun ayaktayken tek bir hata sunucuyu dusurmesin. Ama HENUZ ACILMADIYSA
  // ayakta kalmanin anlami yok: hicbir sey dinlemeyen bir zombi surec olur.
  if (!serverStarted) {
    console.error('\nSunucu acilamadan hata aldi - kapaniyor.\n');
    process.exit(1);
  }
});
process.on('unhandledRejection', (e) => {
  console.error('[YAKALANMAMIS PROMISE]', e);
});
