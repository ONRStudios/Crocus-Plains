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
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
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
  fs.writeFileSync(path.join(tmp, 'gizli.txt'), 'gizli');

  const statik = statikSunucu({ kok });
  server = http.createServer((req, res) => statik.sun(req, res));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const iste = (yol, headers = {}) => new Promise((resolve, reject) => {
    const rq = http.request({ host: '127.0.0.1', port, path: yol, method: 'GET', headers }, (res) => {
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
} catch (e) {
  fail++;
  console.log('  FAIL beklenmeyen hata: ' + (e && e.stack || e));
} finally {
  if (server) await new Promise((r) => server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
