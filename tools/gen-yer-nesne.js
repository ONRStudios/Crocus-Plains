/**
 * tools/gen-yer-nesne.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgedeki "yerlerin" NESNE karo setini uretir (Tiled "resim koleksiyonu"):
 *
 *   assets/sprites/dunya/<ad>.png          nesnenin kare kare yan yana seridi
 *   assets/sprites/dunya/<ad>.yuzey.png    gece yuzey maskesi (pencere, fener, alev, agac)
 *   assets/tilesets/yer_nesne.tsj          her resim bir karo; type = ad
 *
 * Cizimler tools/dunya/yer/*.js, tablo ve kapi parcalarinin yerlesimi
 * yerNesneSeti.js, yazma ve kalici kimlik kurali nesneYaz.js icinde.
 *
 *   --onizleme   onizleme/bolge/yer-nesne-onizleme.png: butun nesneler cim
 *                uzerinde, kapilar kurulu halde, 2 kat buyuk.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak:
 * npm run gen:yer-nesne:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, hash, pngYaz } from './dunya/firca.js';
import { cim } from './dunya/arazi.js';
import { YER_NESNELER, KAPI_TASI_PARCALARI, MEZAR_KAPI_PARCALARI } from './dunya/yerNesneSeti.js';
import { nesneSetiYaz } from './dunya/nesneYaz.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const K = 16;

/* Onizleme: tablo sirasiyla raflara dizer; kapi parcalari yerine kurulu kapi konur. */
function onizleme() {
  const GEN = 960, ARA = 8, tablo = new Map(YER_NESNELER.map((n) => [n.ad, n]));
  const tekKare = (ad) => { const n = tablo.get(ad), r = n.ciz(), w = r.w / n.kare, t = new Tuval(w, r.h); t.bas(r, 0, 0, { kaynak: [0, 0, w, r.h] }); return t; };
  /** Kapiyi parcalarindan kurar; ayaklar once (ust parca ustlerine biner). */
  const kapi = (parcalar) => {
    const t = new Tuval(96, 64);
    for (const { ad, dx, dy } of parcalar) { const r = tekKare(ad); t.bas(r, t.w / 2 + dx - r.w / 2, t.h + dy - r.h); }
    return t;
  };
  const kapilar = new Map([['kapi_tasi_ayak', kapi(KAPI_TASI_PARCALARI)], ['mezar_kapi_direk', kapi(MEZAR_KAPI_PARCALARI)]]);
  const atla = new Set(['kapi_tasi_ust', 'mezar_kapi_kemer']);

  const raflar = [[]];
  let x = ARA;
  for (const { ad } of YER_NESNELER) {
    if (atla.has(ad)) continue;
    const r = kapilar.get(ad) || tekKare(ad);
    if (x + r.w + ARA > GEN) { raflar.push([]); x = ARA; }
    raflar.at(-1).push({ r, x });
    x += r.w + ARA;
  }
  const boy = raflar.map((raf) => Math.max(...raf.map(({ r }) => r.h)) + ARA * 2);
  const t = new Tuval(GEN, boy.reduce((a, b) => a + b, 0)), cimler = [0, 1, 2, 3].map(cim);
  for (let y = 0; y < t.h; y += K) for (let a = 0; a < GEN; a += K) t.bas(cimler[Math.floor(hash(a / K, y / K, 5) * 4)], a, y);
  let y = 0;
  raflar.forEach((raf, i) => { y += boy[i]; for (const { r, x: a } of raf) t.bas(r, a, y - ARA - r.h); });
  const buyuk = new Tuval(t.w * 2, t.h * 2);
  for (let b = 0; b < buyuk.h; b++) for (let a = 0; a < buyuk.w; a++) buyuk.koy(a, b, t.al(a >> 1, b >> 1));
  return buyuk;
}

nesneSetiYaz('yer_nesne', YER_NESNELER, { force: process.argv.includes('--force'), komut: 'npm run gen:yer-nesne:force' });
if (process.argv.includes('--onizleme')) {
  const rel = 'onizleme/bolge/yer-nesne-onizleme.png';
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  pngYaz(onizleme(), path.join(ROOT, rel));
  console.log(`  + önizleme: ${rel}`);
}
