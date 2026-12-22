/**
 * server/net/statik.js
 * ---------------------------------------------------------------------------
 * STATIK DOSYA SUNUMU
 *
 * Istemci + varliklar + veri dosyalari tarayiciya buradan gider. Zayif ETag
 * (boyut + degisme zamani) verir; tarayici ayni dosyayi tekrar isterse
 * If-None-Match ile sorar ve degismediyse govdesiz 304 alir.
 *
 * Metin turleri gzip ile gider; sikistirilmis sonuc LRU onbellekte tutulur
 * (anahtar: yol + boyut + degisme zamani), ayni dosya icin es zamanli
 * istekler tek sikistirmayi paylasir.
 *
 * Tek giris noktasi: sun(req, res).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream';

const gzipAsync = promisify(zlib.gzip);

/** Sikistirilan dosya turleri (ikili turler zaten sikisik) */
const SIKISTIRILIR = new Set(['.tmj', '.tsj', '.json', '.js', '.mjs', '.css', '.html', '.svg', '.txt']);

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

const WIN = process.platform === 'win32';

/** Windows dosya sistemi buyuk/kucuk harf duyarsiz: karsilastirma ve anahtar icin kucult */
function norm(s) {
  return WIN ? s.toLowerCase() : s;
}

/** If-None-Match listesi etag ile (zayif karsilastirma) eslesiyor mu? */
function etagEsles(baslik, etag) {
  if (!baslik) return false;
  const duz = (t) => t.replace(/^W\//, '');
  const hedef = duz(etag);
  return baslik.split(',').some((t) => {
    t = t.trim();
    return t === '*' || (t !== '' && duz(t) === hedef);
  });
}

/**
 * Accept-Encoding gzip kabul ediyor mu? gzip acikca yazildiysa karari onun q'su
 * verir; '*' yalniz gzip hic yazilmamissa gecerlidir.
 */
function gzipKabul(baslik) {
  if (!baslik) return false;
  let gzipQ = null;
  let yildizQ = null;
  for (const parca of baslik.split(',')) {
    const [ad, ...ozel] = parca.trim().toLowerCase().split(';');
    const a = ad.trim();
    if (a !== 'gzip' && a !== '*') continue;
    let q = 1;
    for (const o of ozel) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(o);
      if (m) q = Number(m[1]);
    }
    if (a === 'gzip') gzipQ = q; else yildizQ = q;
  }
  const q = gzipQ !== null ? gzipQ : yildizQ;
  return q !== null && q > 0;
}

export function statikSunucu({ kok, onbellekSiniri = 64 * 1024 * 1024 }) {
  /** Canli veritabani klasoru: altindaki hicbir sey sunulmaz */
  const dbDizin = path.resolve(kok, 'data/db');
  /** Gercek yollar (sembolik baglanti, kisa ad, harf farki) icin ikinci kontrol; tembel */
  let dbGercek = null;
  async function dbMi(abs) {
    if (icinde(norm(abs), norm(dbDizin))) return true;
    try {
      if (!dbGercek) dbGercek = path.join(await fs.promises.realpath(kok), 'data', 'db');
      const gercek = await fs.promises.realpath(abs);
      return icinde(norm(gercek), norm(dbGercek));
    } catch {
      return false;
    }
  }

  /** anahtar -> gzip Buffer (Map ekleme sirasi = en az yakin kullanilan basta) */
  const onbellek = new Map();
  /** anahtar -> bekleyen sikistirma sozu */
  const bekleyen = new Map();
  let onbellekBayt = 0;
  let sikistirma = 0;

  function onbellegeYaz(yol, anahtar, buf) {
    // Ayni yolun eski surum kaydini sil
    for (const k of onbellek.keys()) {
      if (k.startsWith(yol + '|') && k !== anahtar) {
        onbellekBayt -= onbellek.get(k).length;
        onbellek.delete(k);
      }
    }
    if (buf.length > onbellekSiniri) return;
    onbellek.set(anahtar, buf);
    onbellekBayt += buf.length;
    for (const k of onbellek.keys()) {
      if (onbellekBayt <= onbellekSiniri) break;
      onbellekBayt -= onbellek.get(k).length;
      onbellek.delete(k);
    }
  }

  /** Sikistirilmis govdeyi verir (onbellekten ya da yeni); dosya yoksa hata firlatir. */
  function gzipAl(abs, st) {
    const yol = norm(abs);
    const anahtar = `${yol}|${st.size}|${Math.floor(st.mtimeMs)}`;
    const var_ = onbellek.get(anahtar);
    if (var_) {
      onbellek.delete(anahtar);
      onbellek.set(anahtar, var_); // sona tasi (en yeni)
      return Promise.resolve(var_);
    }
    let soz = bekleyen.get(anahtar);
    if (!soz) {
      soz = (async () => {
        const ham = await fs.promises.readFile(abs);
        const sonuc = await gzipAsync(ham, { level: 6 });
        // Tam boyutlu kopya: kucuk sonuc 64 KB'lik havuz parcasini tutmasin
        const buf = Buffer.allocUnsafeSlow(sonuc.length);
        sonuc.copy(buf);
        sikistirma++;
        onbellegeYaz(yol, anahtar, buf);
        return buf;
      })();
      bekleyen.set(anahtar, soz);
      // Basarisiz soz onbellekte kalmaz
      const temizle = () => { bekleyen.delete(anahtar); };
      soz.then(temizle, temizle);
    }
    return soz;
  }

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

    // Canli veritabani: stat'tan once kapat
    if (abs && icinde(norm(abs), norm(dbDizin))) return metin(res, 404, '404 - bulunamadı');

    let st = null;
    if (abs) {
      try { st = await fs.promises.stat(abs); } catch { st = null; }
    }
    if (!st || !st.isFile()) return metin(res, 404, '404 - bulunamadı');

    const ext = path.extname(abs).toLowerCase();
    // Tanimli turler disindaki dosyalar sunulmaz (octet-stream yedegi yok)
    if (!Object.hasOwn(MIME, ext)) return metin(res, 404, '404 - bulunamadı');
    if (await dbMi(abs)) return metin(res, 404, '404 - bulunamadı');
    const sikistirilabilir = SIKISTIRILIR.has(ext);
    const etag = `W/"${st.size}-${Math.floor(st.mtimeMs)}"`;
    const headers = {
      'Content-Type': MIME[ext],
      // Gelistirme sirasinda onbellek kapali olsun ki degisiklikler hemen gorunsun
      'Cache-Control': ext === '.png' ? 'public, max-age=300' : 'no-cache',
      ETag: etag,
    };
    if (sikistirilabilir) headers.Vary = 'Accept-Encoding';

    if (etagEsles(req.headers['if-none-match'], etag)) {
      res.writeHead(304, headers);
      return res.end();
    }

    if (sikistirilabilir && gzipKabul(req.headers['accept-encoding'])) {
      let buf;
      try {
        buf = await gzipAl(abs, st);
      } catch {
        // Dosya stat ile okuma arasinda silindi
        return metin(res, 404, '404 - bulunamadı');
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = buf.length;
      res.writeHead(200, headers);
      return res.end(buf);
    }

    // Akis acilmadan baslik gonderme: acilis hatasi (silinmis/kilitli dosya) 404 olsun
    const akis = fs.createReadStream(abs);
    const acildi = await new Promise((coz) => {
      const acik = () => { akis.off('error', hata); coz(true); };
      const hata = () => { akis.off('open', acik); coz(false); };
      akis.once('open', acik);
      akis.once('error', hata);
    });
    if (!acildi) {
      akis.destroy();
      return metin(res, 404, '404 - bulunamadı');
    }
    if (res.destroyed) {
      akis.destroy();
      return;
    }
    res.writeHead(200, headers);
    pipeline(akis, res, (err) => {
      if (err && !res.destroyed) res.destroy();
    });
  }

  /** Istegi karsilar. Hicbir ic hata disari sizmaz. */
  async function sun(req, res) {
    try {
      await sunDosya(req, res);
    } catch (e) {
      console.error('[statik] istek hatasi:', e && e.message || e);
      if (!res.headersSent) {
        try { metin(res, 500, '500 - sunucu hatası'); } catch { res.destroy(); }
      } else {
        res.destroy();
      }
    }
  }

  function durum() {
    return { sikistirma, onbellekBayt, kayit: onbellek.size };
  }

  return { sun, durum };
}
