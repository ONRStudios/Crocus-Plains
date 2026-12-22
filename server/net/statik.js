/**
 * server/net/statik.js
 * ---------------------------------------------------------------------------
 * STATIK DOSYA SUNUMU
 *
 * Istemci + varliklar + veri dosyalari tarayiciya buradan gider. Zayif ETag
 * (boyut + degisme zamani) verir; tarayici ayni dosyayi tekrar isterse
 * If-None-Match ile sorar ve degismediyse govdesiz 304 alir.
 *
 * Tek giris noktasi: sun(req, res).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';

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

const METIN = 'text/plain; charset=utf-8';

/** abs, dir'in kendisi ya da altinda mi? (kardes klasor "assets2" gecmez) */
function icinde(abs, dirAbs) {
  return abs === dirAbs || abs.startsWith(dirAbs + path.sep);
}

export function statikSunucu({ kok }) {
  /** Gecersiz yuzde kodu -> hata firlatir (cagiran 400 verir). */
  function yolCoz(urlPath) {
    const clean = decodeURIComponent(urlPath.split('?')[0]);
    if (clean === '/' || clean === '/index.html') return path.join(kok, 'client/index.html');

    for (const [prefix, dir] of STATIC_ROUTES) {
      if (clean.startsWith(prefix)) {
        const abs = path.resolve(kok, dir, clean.slice(prefix.length));
        // Dizin disina cikma korumasi
        return icinde(abs, path.resolve(kok, dir)) ? abs : null;
      }
    }
    // client/ altindaki tekil dosyalar (style.css, favicon...)
    const abs = path.resolve(kok, 'client', clean.replace(/^\/+/, ''));
    return icinde(abs, path.resolve(kok, 'client')) ? abs : null;
  }

  function metin(res, kod, govde) {
    res.writeHead(kod, { 'Content-Type': METIN });
    res.end(govde);
  }

  async function sunDosya(req, res) {
    let abs;
    try {
      abs = yolCoz(req.url || '/');
    } catch {
      return metin(res, 400, '400 - geçersiz adres');
    }

    let st = null;
    if (abs) {
      try { st = await fs.promises.stat(abs); } catch { st = null; }
    }
    if (!st || !st.isFile()) return metin(res, 404, '404 - bulunamadı');

    const ext = path.extname(abs).toLowerCase();
    const etag = `W/"${st.size}-${Math.floor(st.mtimeMs)}"`;
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      // Gelistirme sirasinda onbellek kapali olsun ki degisiklikler hemen gorunsun
      'Cache-Control': ext === '.png' ? 'public, max-age=300' : 'no-cache',
      ETag: etag,
    };

    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      return res.end();
    }

    res.writeHead(200, headers);
    const akis = fs.createReadStream(abs);
    akis.on('error', () => res.destroy());
    akis.pipe(res);
  }

  /** Istegi karsilar. Hicbir ic hata disari sizmaz. */
  async function sun(req, res) {
    try {
      await sunDosya(req, res);
    } catch {
      if (!res.headersSent) {
        try { metin(res, 500, '500 - sunucu hatası'); } catch { res.destroy(); }
      } else {
        res.destroy();
      }
    }
  }

  return { sun };
}
