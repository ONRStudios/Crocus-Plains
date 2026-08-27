/**
 * tools/db-reset.js
 * ---------------------------------------------------------------------------
 * VERITABANINI SIFIRLA (gelistirme araci)
 *
 *   npm run db:reset            -> onay ister gibi davranir, --yes olmadan yapmaz
 *   npm run db:reset -- --yes   -> gercekten siler
 *
 * SILER: oyuncular, karakterler, envanterler, ugras seviyeleri, ekonomi logu...
 * SILMEZ: data/*.json icerigi, haritalar, PNG'ler. Onlar zaten dosyada.
 *
 * Canli sunucuda ASLA calistirma.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/server.config.json'), 'utf8'));
const dbFile = path.resolve(ROOT, config.db.file);

const confirmed = process.argv.includes('--yes') || process.argv.includes('-y');

if (!fs.existsSync(dbFile)) {
  console.log(`Veritabani zaten yok: ${dbFile}`);
  process.exit(0);
}

const size = (fs.statSync(dbFile).size / 1024).toFixed(1);
console.log(`\nHedef : ${dbFile}  (${size} KB)`);

if (!confirmed) {
  console.log('\nBu islem TUM oyuncu verisini siler.');
  console.log('Emin isen:  npm run db:reset -- --yes\n');
  process.exit(1);
}

// Yedek al - geri donmek isteyebilirsin
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = `${dbFile}.${stamp}.bak`;
fs.copyFileSync(dbFile, backup);

for (const suffix of ['', '-wal', '-shm', '-journal']) {
  const f = dbFile + suffix;
  if (fs.existsSync(f)) fs.rmSync(f);
}

console.log(`Silindi. Yedek: ${backup}`);
console.log('Sunucuyu baslattiginda sema yeniden kurulur.\n');
