/**
 * server/index.js
 * ---------------------------------------------------------------------------
 * CROCUS PLAINS - SUNUCU GIRIS NOKTASI
 *
 * Yaptiklari:
 *   1. Ayarlari okur
 *   2. Veritabanini acar / semayi kurar
 *   3. data/*.json iceriklerini yukler ve DOGRULAR
 *   4. Tiled haritalarini yukler, sahneleri kurar
 *   5. HTTP (istemci dosyalari) + WebSocket (oyun) sunucusunu baslatir
 *   6. Otoriter tick dongusunu calistirir
 *
 * Calistirma:  npm start
 * Disaridan baglanti icin: docs/DEPLOYMENT.md
 * ---------------------------------------------------------------------------
 */
import { Session } from './net/session.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

import { openDatabase, closeDatabase } from './db/database.js';
import { syncItemDefs, syncRecipeDefs, stats } from './db/repositories.js';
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
 *    Istemci + varliklar + veri dosyalari tarayiciya buradan gider.
 * ========================================================================== */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.tmj': 'application/json; charset=utf-8',
  '.tsj': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf',
};

/** URL onekleri -> disk klasorleri */
const STATIC_ROUTES = [
  ['/js/', 'client/js/'],
  ['/css/', 'client/css/'],
  ['/assets/', 'assets/'],
  ['/data/', 'data/'],
  ['/shared/', 'shared/'],
];

function resolveStaticPath(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/' || clean === '/index.html') return path.join(ROOT, 'client/index.html');

  for (const [prefix, dir] of STATIC_ROUTES) {
    if (clean.startsWith(prefix)) {
      const rel = clean.slice(prefix.length);
      const abs = path.resolve(ROOT, dir, rel);
      // Dizin disina cikma korumasi
      if (!abs.startsWith(path.resolve(ROOT, dir))) return null;
      return abs;
    }
  }
  // client/ altindaki tekil dosyalar (style.css, favicon...)
  const abs = path.resolve(ROOT, 'client', clean.replace(/^\/+/, ''));
  if (abs.startsWith(path.resolve(ROOT, 'client'))) return abs;
  return null;
}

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

  const abs = resolveStaticPath(req.url || '/');
  if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 - bulunamadı');
  }

  const ext = path.extname(abs).toLowerCase();
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
  // Gelistirme sirasinda onbellek kapali olsun ki degisiklikler hemen gorunsun
  headers['Cache-Control'] = ext === '.png' ? 'public, max-age=300' : 'no-cache';

  res.writeHead(200, headers);
  fs.createReadStream(abs).pipe(res);
}

/* ==========================================================================
 * 3) ACILIS
 * ========================================================================== */
console.log('\n=========================================');
console.log('  CROCUS PLAINS - sunucu baslatiliyor');
console.log('=========================================\n');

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
if (content.denemeSahne) console.log(`[deneme] DENEME_SAHNE=${content.denemeSahne}: sahne acik, her giris onun baslangicina`);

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
httpServer.on('error', (e) => {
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
});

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
