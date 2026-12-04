// Dunya taslagi icin kucuk statik sunucu: node sunucu.mjs <kok> <port>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const [kok, port] = [path.resolve(process.argv[2]), Number(process.argv[3] || 8092)];
const CEKIM = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cekim');
const TUR = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.js': 'text/javascript' };
http.createServer((req, res) => {
  // test cekimi: tarayicidaki tuvalden kirpilan PNG'yi scratchpad/cekim'e yazar (yalniz 127.0.0.1, yalniz duz .png adi)
  if (req.method === 'POST' && (req.url || '').startsWith('/kaydet/')) {
    const ad = (req.url || '').slice('/kaydet/'.length);
    if (!/^[a-z0-9-]+\.png$/.test(ad)) { res.writeHead(400); return res.end('ad'); }
    const parca = [];
    req.on('data', (c) => parca.push(c));
    req.on('end', () => {
      fs.mkdirSync(CEKIM, { recursive: true });
      fs.writeFileSync(path.join(CEKIM, ad), Buffer.concat(parca));
      res.writeHead(200); res.end('ok');
    });
    return;
  }
  const yol = path.resolve(kok, '.' + decodeURIComponent((req.url || '/').split('?')[0]).replace(/\/$/, '/index.html'));
  if (!yol.startsWith(kok) || !fs.existsSync(yol)) { res.writeHead(404); return res.end('yok'); }
  res.writeHead(200, { 'Content-Type': TUR[path.extname(yol)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(yol).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`dunya taslagi: http://localhost:${port}`));
