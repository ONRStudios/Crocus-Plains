/**
 * tools/gen-canavar.js
 * ---------------------------------------------------------------------------
 * Oyunun canavarlarini uretir: assets/sprites/mobs/<ad>.png (sayfa),
 * <ad>_dead.png (les), <ad>_golge.png (golge) ve mobs/_LAYOUT.txt.
 * Tablo tools/dunya/canavarSeti.js, tanimlar tools/dunya/canavar/<ad>.js.
 * Once her sey cizilir ve denetlenir; bir hata varsa hicbir dosya yazilmaz.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:canavar:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANAVAR_ADLARI, canavarDosyalari } from './dunya/canavar/adlar.js';
import { anahatPayi } from './dunya/canavar/sayfa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');

const dur = (mesaj) => { console.error(`HATA: ${mesaj} - hiçbir dosya yazılmadı`); process.exit(1); };

/* Tablo yuklenirken her tanim denetlenir; hata mesaji canavari, gorunusu ve kareyi soyler. */
let tablo;
try {
  tablo = await import('./dunya/canavarSeti.js');
} catch (e) {
  dur(e.message);
}
const { CANAVARLAR, canavarIsleri } = tablo;

/* --- tablo denetimi -------------------------------------------------------- */
const gorulen = new Set();
let onceki = -1;
for (const c of CANAVARLAR) {
  const sira = CANAVAR_ADLARI.indexOf(c.ad);
  if (sira < 0) dur(`${c.ad} tools/dunya/canavar/adlar.js içindeki CANAVAR_ADLARI listesinde yok`);
  if (gorulen.has(c.ad)) dur(`${c.ad} tabloda iki kez var`);
  if (sira < onceki) dur(`tablo sırası CANAVAR_ADLARI ile aynı olmalı (${CANAVAR_ADLARI.join(', ')})`);
  gorulen.add(c.ad);
  onceki = sira;
}

/* --- once hepsi cizilir ve denetlenir --------------------------------------- */
const pngOlcusu = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
const isler = canavarIsleri().map(({ rel, uret }) => ({ rel, icerik: uret() }));
for (const c of CANAVARLAR) {
  const [sayfa, les, golge] = canavarDosyalari(c.ad).map((f) => `assets/sprites/${f}`);
  const beklenen = {
    [sayfa]: [4 * c.hucre.en, 4 * c.hucre.boy],
    [les]: [c.olu[0].length + 2 * anahatPayi(c), c.olu.length + 2 * anahatPayi(c)],
    [golge]: [c.golge.en, c.golge.boy],
  };
  for (const [rel, [w, h]] of Object.entries(beklenen)) {
    const is = isler.find((i) => i.rel === rel);
    if (!is) dur(`${rel} için iş yok`);
    const [gw, gh] = pngOlcusu(is.icerik);
    if (gw !== w || gh !== h) dur(`${rel} çizimi ${gw}x${gh}, ${w}x${h} olmalı`);
  }
}

/* --- yaz -------------------------------------------------------------------- */
let yazilan = 0, atlanan = 0;
for (const { rel, icerik } of isler) {
  const dosya = path.join(ROOT, rel);
  if (fs.existsSync(dosya) && !FORCE) { atlanan++; console.log(`  - atlandi (zaten var): ${rel}`); continue; }
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  fs.writeFileSync(dosya, icerik);
  yazilan++;
  console.log(`  + yazildi: ${rel}`);
}

console.log(`\nBitti. ${yazilan} dosya yazildi, ${atlanan} dosya atlandi.`);
if (!FORCE && atlanan) console.log('Ustune yazmak icin: npm run gen:canavar:force');
