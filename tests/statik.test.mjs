/**
 * STATIK DOSYA SUNUMU - etag, 304, yol korumasi. Gercek sunucu gerekmez:
 * gecici bir kok klasoru kurulur, http sunucusu 0 portunda acilir.
 *
 *   1.1 200: govde dosyayla ayni, content-type, cache-control, zayif etag
 *   1.2 if-none-match -> 304, govde yok, etag ve cache-control var
 *   1.3 dosya degisince (mtime ileri) eski etag 200 + yeni icerik
 *   1.4 png: public, max-age=300; etag; 304
 *   1.5 / -> index.html; 404 metni; dizin disina cikma 404
 *   1.6 bozuk yuzde kodu -> 400, sunucu ayakta
 *   1.7 klasor -> 404
 *   1.8 if-none-match listesi, '*', W/ onekli/oneksiz karsilastirma
 *   2.x gzip, vary, sikistirilmayan turler, tek sikistirma, olay dongusu, degisim, LRU sinir, 304
 *   3.1 data/db ve tanimsiz uzanti 404 (canli veritabani indirilemez)
 *   3.2 win32: buyuk/kucuk harf ayni onbellek kaydi
 *   3.3 Accept-Encoding: acik gzip q'su, * yalniz gzip yazilmamissa
 *   3.4 sinirdan buyuk gzip: yanit dogru, onbellege girmez
 *   3.5 duz yolda dosya acilamazsa 404 (baslik gitmeden)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { statikSunucu } = await import(pathToFileURL(path.join(HERE, '../server/net/statik.js')).href);

let pass = 0, fail = 0;
function ok(ad, kosul, ayrinti = '') {
  if (kosul) { pass++; console.log(`  ok   ${ad}`); }
  else { fail++; console.log(`  FAIL ${ad}${ayrinti ? ' - ' + ayrinti : ''}`); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-statik-'));
let server;
try {
  const kok = path.join(tmp, 'kok');
  const yaz = (rel, icerik) => {
    const p = path.join(kok, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, icerik);
    return p;
  };
  yaz('client/index.html', '<html>merhaba</html>');
  const tmjYol = yaz('assets/maps/a.tmj', JSON.stringify({ veri: 'x'.repeat(4000) }));
  yaz('assets/b.png', Buffer.from([137, 80, 78, 71, 1, 2, 3]));
  yaz('assets2/x.txt', 'baska klasor');
  yaz('data/d.json', '{"a":1}');
  yaz('data/db/x.sqlite', 'SQLite format 3 gizli');
  yaz('data/db/x.sqlite-wal', 'wal gizli');
  yaz('data/db/leak.json', '{"gizli":true}');
  yaz('data/gizli.bin', 'ikili gizli');
  fs.writeFileSync(path.join(tmp, 'gizli.txt'), 'gizli');

  const statik = statikSunucu({ kok });
  server = http.createServer((req, res) => statik.sun(req, res));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const iste = (yol, headers = {}, kapi = port) => new Promise((resolve, reject) => {
    const rq = http.request({ host: '127.0.0.1', port: kapi, path: yol, method: 'GET', headers }, (res) => {
      const parcalar = [];
      res.on('data', (c) => parcalar.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parcalar) }));
    });
    rq.on('error', reject);
    rq.end();
  });

  // 1.1
  const dosya = fs.readFileSync(tmjYol);
  let st = fs.statSync(tmjYol);
  let r = await iste('/assets/maps/a.tmj');
  const etag1 = `W/"${st.size}-${Math.floor(st.mtimeMs)}"`;
  ok('1.1 200', r.status === 200, String(r.status));
  ok('1.1 govde ayni bayt', Buffer.compare(r.body, dosya) === 0);
  ok('1.1 content-type', r.headers['content-type'] === 'application/json; charset=utf-8', r.headers['content-type']);
  ok('1.1 cache-control no-cache', r.headers['cache-control'] === 'no-cache', r.headers['cache-control']);
  ok('1.1 etag', r.headers.etag === etag1, `${r.headers.etag} != ${etag1}`);

  // 1.2
  r = await iste('/assets/maps/a.tmj', { 'If-None-Match': etag1 });
  ok('1.2 304', r.status === 304, String(r.status));
  ok('1.2 govde bos', r.body.length === 0);
  ok('1.2 etag var', r.headers.etag === etag1);
  ok('1.2 cache-control var', r.headers['cache-control'] === 'no-cache');

  // 1.3
  fs.writeFileSync(tmjYol, JSON.stringify({ yeni: 'y'.repeat(5000) }));
  const ileri = new Date(Date.now() + 5000);
  fs.utimesSync(tmjYol, ileri, ileri);
  st = fs.statSync(tmjYol);
  const etag2 = `W/"${st.size}-${Math.floor(st.mtimeMs)}"`;
  r = await iste('/assets/maps/a.tmj', { 'If-None-Match': etag1 });
  ok('1.3 eski etag 200', r.status === 200, String(r.status));
  ok('1.3 yeni icerik', Buffer.compare(r.body, fs.readFileSync(tmjYol)) === 0);
  ok('1.3 yeni etag', r.headers.etag === etag2 && etag2 !== etag1, r.headers.etag);

  // 1.4
  r = await iste('/assets/b.png');
  ok('1.4 png cache-control', r.headers['cache-control'] === 'public, max-age=300', r.headers['cache-control']);
  ok('1.4 png etag', !!r.headers.etag);
  const r304 = await iste('/assets/b.png', { 'If-None-Match': r.headers.etag });
  ok('1.4 png 304', r304.status === 304, String(r304.status));

  // 1.5
  r = await iste('/');
  ok('1.5 / index.html', r.status === 200 && r.body.toString() === '<html>merhaba</html>');
  r = await iste('/yok.txt');
  ok('1.5 404 durum', r.status === 404);
  ok('1.5 404 tur', r.headers['content-type'] === 'text/plain; charset=utf-8');
  ok('1.5 404 metin', r.body.toString('utf8') === '404 - bulunamadı', r.body.toString('utf8'));
  r = await iste('/assets/../../gizli.txt');
  ok('1.5 dizin disi (..)', r.status === 404, String(r.status));
  r = await iste('/assets/%2e%2e/%2e%2e/gizli.txt');
  ok('1.5 dizin disi (%2e%2e)', r.status === 404, String(r.status));
  r = await iste('/assets/../assets2/x.txt');
  ok('1.5 kardes klasor (assets2)', r.status === 404, String(r.status));

  // 1.6
  r = await iste('/assets/%E0%A4%A');
  ok('1.6 bozuk kod 400', r.status === 400, String(r.status));
  ok('1.6 400 tur', r.headers['content-type'] === 'text/plain; charset=utf-8');
  r = await iste('/assets/maps/a.tmj');
  ok('1.6 sunucu ayakta', r.status === 200, String(r.status));

  // 1.7
  r = await iste('/assets/maps');
  ok('1.7 klasor 404', r.status === 404, String(r.status));

  // 1.8 (if-none-match liste ve zayif karsilastirma)
  const etagA = (await iste('/assets/maps/a.tmj')).headers.etag;
  r = await iste('/assets/maps/a.tmj', { 'If-None-Match': `"x", ${etagA}` });
  ok('1.8 liste icinde etag 304', r.status === 304, String(r.status));
  r = await iste('/assets/maps/a.tmj', { 'If-None-Match': '*' });
  ok('1.8 * 304', r.status === 304, String(r.status));
  r = await iste('/assets/maps/a.tmj', { 'If-None-Match': etagA.slice(2) });
  ok('1.8 W/ onekisiz 304', r.status === 304, String(r.status));
  r = await iste('/assets/maps/a.tmj', { 'If-None-Match': '"x", "y"' });
  ok('1.8 baska etag 200', r.status === 200, String(r.status));

  // 2.x gzip
  const GZ = { 'Accept-Encoding': 'gzip, deflate' };
  const sayi = () => statik.durum().sikistirma;
  const dosyaA = fs.readFileSync(tmjYol);
  st = fs.statSync(tmjYol);
  r = await iste('/assets/maps/a.tmj', GZ);
  ok('2.1 content-encoding gzip', r.headers['content-encoding'] === 'gzip', r.headers['content-encoding']);
  ok('2.1 vary', r.headers.vary === 'Accept-Encoding', r.headers.vary);
  ok('2.1 content-length govde', Number(r.headers['content-length']) === r.body.length);
  ok('2.1 gunzip ayni bayt', Buffer.compare(zlib.gunzipSync(r.body), dosyaA) === 0);
  ok('2.1 etag bicimi', r.headers.etag === `W/"${st.size}-${Math.floor(st.mtimeMs)}"`, r.headers.etag);
  ok('2.1 cache-control', r.headers['cache-control'] === 'no-cache');

  r = await iste('/assets/maps/a.tmj');
  ok('2.2 kodlama yok', !r.headers['content-encoding']);
  ok('2.2 duz govde', Buffer.compare(r.body, dosyaA) === 0);
  ok('2.2 vary duz yanitta', r.headers.vary === 'Accept-Encoding', r.headers.vary);
  r = await iste('/assets/maps/a.tmj', { 'Accept-Encoding': 'gzip;q=0, deflate' });
  ok('2.2 gzip;q=0 duz', !r.headers['content-encoding'] && Buffer.compare(r.body, dosyaA) === 0);
  r = await iste('/assets/maps/a.tmj', { 'Accept-Encoding': '*' });
  ok('2.2 * gzip', r.headers['content-encoding'] === 'gzip');

  r = await iste('/assets/b.png', GZ);
  ok('2.3 png sikistirilmaz', !r.headers['content-encoding'] && !r.headers.vary);

  // 2.4
  yaz('assets/maps/c.tmj', JSON.stringify({ c: 'abc'.repeat(3000) }));
  const once = sayi();
  const besli = await Promise.all([1, 2, 3, 4, 5].map(() => iste('/assets/maps/c.tmj', GZ)));
  ok('2.4 hepsi gzip', besli.every((x) => x.headers['content-encoding'] === 'gzip'));
  ok('2.4 ayni govde', besli.every((x) => Buffer.compare(x.body, besli[0].body) === 0));
  ok('2.4 tek sikistirma', sayi() === once + 1, `${sayi() - once}`);
  await iste('/assets/maps/c.tmj', GZ);
  ok('2.4 6. istek onbellekten', sayi() === once + 1, `${sayi() - once}`);

  // 2.5 buyuk dosya: olay dongusu tikanmamali
  const buyukYol = yaz('assets/maps/buyuk.tmj', JSON.stringify({ d: Array.from({ length: 900000 }, (_, i) => `hucre-${i}-${i * 7}`) }));
  const buyukIcerik = fs.readFileSync(buyukYol);
  ok('2.5 dosya ~20 MB', buyukIcerik.length > 18 * 1024 * 1024, String(buyukIcerik.length));
  const izleyici = monitorEventLoopDelay({ resolution: 10 });
  izleyici.enable();
  r = await iste('/assets/maps/buyuk.tmj', GZ);
  izleyici.disable();
  const enUzun = izleyici.max / 1e6;
  ok('2.5 gzip', r.headers['content-encoding'] === 'gzip');
  ok('2.5 govde dogru', Buffer.compare(zlib.gunzipSync(r.body), buyukIcerik) === 0);
  ok('2.5 olay dongusu < 100 ms', enUzun < 100, `${enUzun.toFixed(1)} ms`);
  fs.rmSync(buyukYol);

  // 2.6 degisince yeni icerik
  fs.writeFileSync(tmjYol, JSON.stringify({ ucuncu: 'z'.repeat(6000) }));
  const ileri2 = new Date(Date.now() + 20000);
  fs.utimesSync(tmjYol, ileri2, ileri2);
  r = await iste('/assets/maps/a.tmj', GZ);
  ok('2.6 yeni icerik', Buffer.compare(zlib.gunzipSync(r.body), fs.readFileSync(tmjYol)) === 0);

  // 2.7 onbellek siniri (ayri sunucu)
  const kucuk = statikSunucu({ kok, onbellekSiniri: 2048 });
  const server2 = http.createServer((q, s) => kucuk.sun(q, s));
  await new Promise((rs) => server2.listen(0, '127.0.0.1', rs));
  try {
    const port2 = server2.address().port;
    for (const ad of ['k1', 'k2', 'k3']) {
      yaz(`assets/maps/${ad}.tmj`, JSON.stringify({ r: crypto.randomBytes(1024).toString('base64') }));
    }
    for (const ad of ['k1', 'k2', 'k3']) {
      const x = await iste(`/assets/maps/${ad}.tmj`, GZ, port2);
      ok(`2.7 ${ad} gzip`, x.headers['content-encoding'] === 'gzip' && x.body.length > 900, String(x.body.length));
    }
    const d = kucuk.durum();
    ok('2.7 onbellekBayt <= sinir', d.onbellekBayt <= 2048, String(d.onbellekBayt));
    ok('2.7 kayit < 3', d.kayit < 3, String(d.kayit));
    const s0 = kucuk.durum().sikistirma;
    await iste('/assets/maps/k3.tmj', GZ, port2);
    ok('2.7 son istenen onbellekte', kucuk.durum().sikistirma === s0);
    // k1 sinirin altinda; sinirdan buyuk dosya testi 3.4'te
    const bb = await iste('/assets/maps/k1.tmj', GZ, port2);
    ok('2.7 yine gzip', bb.headers['content-encoding'] === 'gzip');
  } finally {
    await new Promise((rs) => server2.close(rs));
  }

  // 2.8 304 + gzip
  r = await iste('/assets/maps/c.tmj', GZ);
  const r2 = await iste('/assets/maps/c.tmj', { ...GZ, 'If-None-Match': r.headers.etag });
  ok('2.8 304', r2.status === 304 && r2.body.length === 0, String(r2.status));
  ok('2.8 304 vary ve etag', r2.headers.vary === 'Accept-Encoding' && r2.headers.etag === r.headers.etag);

  // 2.9 durum
  const dd = statik.durum();
  ok('2.9 durum alanlari', ['sikistirma', 'onbellekBayt', 'kayit'].every((k) => typeof dd[k] === 'number'));

  // 3.1 veritabani klasoru ve tanimsiz uzanti
  const gizliler = [
    '/data/db/x.sqlite', '/data/db/x.sqlite-wal', '/data/db/leak.json', '/data/gizli.bin',
    '/data/DB/x.sqlite', '/data/DB/leak.json', '/data/./db/x.sqlite', '/data/./db/leak.json',
    '/data/db/../db/leak.json', '/data/%64b/leak.json', '/data/db./leak.json', '/data/db%20/leak.json',
    '/data/db', '/data/db/',
  ];
  for (const g of gizliler) {
    const x = await iste(g, GZ);
    ok(`3.1 ${g} 404`, x.status === 404 && x.body.toString('utf8') === '404 - bulunamadı' && !x.body.toString().includes('gizli'), `${x.status}`);
    const h = await new Promise((rs, rj) => {
      const q = http.request({ host: '127.0.0.1', port, path: g, method: 'HEAD' }, (s) => { s.resume(); s.on('end', () => rs(s.statusCode)); });
      q.on('error', rj); q.end();
    });
    ok(`3.1 HEAD ${g} 404`, h === 404, String(h));
  }
  r = await iste('/data/d.json');
  ok('3.1 data/d.json hala 200', r.status === 200 && r.body.toString() === '{"a":1}', String(r.status));

  // 3.2 win32: NTFS buyuk/kucuk harf duyarsiz, tek onbellek kaydi
  if (process.platform === 'win32') {
    r = await iste('/assets/maps/c.tmj', GZ);
    const d0 = statik.durum();
    const rb = await iste('/assets/maps/C.TMJ', GZ);
    const d1 = statik.durum();
    ok('3.2 buyuk harf varyanti gzip', rb.status === 200 && rb.headers['content-encoding'] === 'gzip', String(rb.status));
    ok('3.2 sikistirma artmadi', d1.sikistirma === d0.sikistirma, `${d0.sikistirma} -> ${d1.sikistirma}`);
    ok('3.2 kayit ayni', d1.kayit === d0.kayit && d1.onbellekBayt === d0.onbellekBayt, `${d0.kayit} -> ${d1.kayit}`);
  } else {
    console.log('  not 3.2 yalniz win32 icin (bu platformda atlandi)');
  }

  // 3.3 Accept-Encoding: acik gzip q'su belirler, * yalniz gzip yazilmamissa
  r = await iste('/assets/maps/c.tmj', { 'Accept-Encoding': 'gzip;q=0, *' });
  ok('3.3 gzip;q=0, * duz', !r.headers['content-encoding'] && r.status === 200, String(r.headers['content-encoding']));
  ok('3.3 gzip;q=0, * govde dosya', Buffer.compare(r.body, fs.readFileSync(path.join(kok, 'assets/maps/c.tmj'))) === 0);
  ok('3.3 gzip;q=0, * vary', r.headers.vary === 'Accept-Encoding');
  r = await iste('/assets/maps/c.tmj', { 'Accept-Encoding': '*' });
  ok('3.3 * gzip', r.headers['content-encoding'] === 'gzip');
  r = await iste('/assets/maps/c.tmj', { 'Accept-Encoding': 'identity, *;q=0.5' });
  ok('3.3 identity, *;q=0.5 gzip', r.headers['content-encoding'] === 'gzip');
  r = await iste('/assets/maps/c.tmj', { 'Accept-Encoding': 'gzip;q=0.5, *;q=0' });
  ok('3.3 gzip;q=0.5, *;q=0 gzip', r.headers['content-encoding'] === 'gzip');
  r = await iste('/assets/maps/c.tmj', { 'Accept-Encoding': '*;q=0' });
  ok('3.3 *;q=0 duz', !r.headers['content-encoding']);

  // 3.4 sinirdan buyuk gzip: dogru gider ama onbellege girmez
  const dar = statikSunucu({ kok, onbellekSiniri: 512 });
  const server3 = http.createServer((q, s) => dar.sun(q, s));
  await new Promise((rs) => server3.listen(0, '127.0.0.1', rs));
  try {
    const port3 = server3.address().port;
    const buyukRast = yaz('assets/maps/sinir.tmj', JSON.stringify({ r: crypto.randomBytes(1500).toString('base64') }));
    const x = await iste('/assets/maps/sinir.tmj', GZ, port3);
    ok('3.4 gzip', x.headers['content-encoding'] === 'gzip' && x.body.length > 512, String(x.body.length));
    ok('3.4 govde dogru', Buffer.compare(zlib.gunzipSync(x.body), fs.readFileSync(buyukRast)) === 0);
    const dz = dar.durum();
    ok('3.4 onbellege girmedi', dz.kayit === 0 && dz.onbellekBayt === 0 && dz.sikistirma === 1, JSON.stringify(dz));
  } finally {
    await new Promise((rs) => server3.close(rs));
  }

  // 3.5 duz yolda acilis hatasi: baslik gitmeden 404 (baglanti kopmaz)
  const gercekAkis = fs.createReadStream;
  fs.createReadStream = () => gercekAkis(path.join(tmp, 'yok', 'dosya.png'));
  try {
    r = await iste('/assets/b.png');
    ok('3.5 acilis hatasi 404', r.status === 404 && r.body.toString('utf8') === '404 - bulunamadı', `${r.status}`);
  } catch (e) {
    ok('3.5 acilis hatasi 404', false, String(e && e.message || e));
  } finally {
    fs.createReadStream = gercekAkis;
  }
  r = await iste('/assets/b.png');
  ok('3.5 sonra normal 200', r.status === 200 && r.body.length === 7, String(r.status));
} catch (e) {
  fail++;
  console.log('  FAIL beklenmeyen hata: ' + (e && e.stack || e));
} finally {
  if (server) await new Promise((r) => server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
