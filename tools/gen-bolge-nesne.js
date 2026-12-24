/**
 * tools/gen-bolge-nesne.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin NESNE karo setini uretir (Tiled "resim koleksiyonu"):
 *
 *   assets/sprites/dunya/<ad>.png          nesnenin kare kare yan yana seridi
 *   assets/sprites/dunya/<ad>.yuzey.png    gece yuzey maskesi (agaclar, kule)
 *   assets/tilesets/bolge_nesne.tsj        her resim bir karo; type = ad
 *
 * Cizimler tools/dunya/bolgeNesne.js, tablo ve parcalarin yerlesim kurali
 * bolgeNesneSeti.js, yazma ve kalici kimlik kurali nesneYaz.js icinde.
 *
 *   --onizleme   onizleme/bolge/nesne-onizleme.png: butun nesneler cim ve bozkir
 *                uzerinde, kopru ve kapi kurulu halde, 2 kat buyuk.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak:
 * npm run gen:bolge-nesne:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, hash, pngYaz } from './dunya/firca.js';
import { PAL, cim } from './dunya/arazi.js';
import { bolgeId } from './dunya/bolgeDuzen.js';
import { bolgeZeminResmi } from './dunya/bolgeZemin.js';
import { BOLGE_NESNELER, KAPI_DIREKLERI, KAPI_YANI, KOPRU_BASI_YERI, KULE_ALT } from './dunya/bolgeNesneSeti.js';
import { NESNELER } from './dunya/nesneSeti.js';
import { nesneSetiYaz } from './dunya/nesneYaz.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const K = 16;

/* Onizleme sahnesi. Koordinatlar karo; her nesnenin ayagi (x, y) noktasinda. */
function onizleme() {
  const W = 58, H = 48, t = new Tuval(W * K, H * K), cimler = [0, 1, 2, 3].map(cim), zemin = bolgeZeminResmi();
  const boya = (x0, y0, x1, y1, renk) => { for (let y = y0 * K; y < y1 * K; y++) for (let x = x0 * K; x < x1 * K; x++) t.koy(x, y, renk); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    t.bas(cimler[Math.floor(hash(x, y, 5) * 4)], x * K, y * K);
    if (y < 13 && x > 28) {                                                                 // sag ust: bozkir
      const id = bolgeId('bozkir', 15, Math.floor(hash(x, y, 77) * 3));
      t.bas(zemin, x * K, y * K, { kaynak: [(id % 16) * K, Math.floor(id / 16) * K, K, K] });
    }
  }
  boya(1, 14, 14, 18, PAL.s2); boya(17, 34, 24, 46, PAL.w2); boya(27, 34, 34, 46, PAL.w2);
  boya(15, 38, 17, 41, PAL.d2); boya(24, 38, 27, 41, PAL.d2);

  const tablo = new Map([...NESNELER, ...BOLGE_NESNELER].map((n) => [n.ad, n])), sira = [];
  const koy = (ad, x, y, { kare = 0, flipX = false } = {}) => {
    const n = tablo.get(ad), resim = n.ciz(), w = resim.w / n.kare, tek = new Tuval(w, resim.h);
    tek.bas(resim, 0, 0, { kaynak: [kare * w, 0, w, resim.h], aynala: flipX });
    const px = Math.round(x * K), py = Math.round(y * K);
    sira.push({ tek, x: Math.round(px - w / 2), y: py - resim.h, anahtar: n.ozellik.yer ? -1 : py - (n.ozellik.derinlik || 0) });
  };

  // agaclar (kasabadaki mese ve cam olcek icin)
  [['agac_mese', 3], ['cam', 7], ['cam_buyuk', 10.5], ['yaban_mese', 15], ['yaban_mese2', 20], ['hus', 24.5]].forEach(([ad, x]) => koy(ad, x, 6));
  [['akasya', 32], ['akasya2', 37.5], ['kuru_agac', 42.5], ['kuru_agac2', 47], ['bozkir_calisi', 51], ['cali', 54]].forEach(([ad, x]) => koy(ad, x, 6));
  // cicek ve ot, uc kare yan yana
  ['gelincik', 'lavanta', 'kantaron', 'aycicegi'].forEach((ad, i) => [0, 1, 2].forEach((kare) => koy(ad, 2.5 + i * 6 + kare * 1.8, 10, { kare })));
  ['kuru_ot', 'kuru_ot2'].forEach((ad, i) => [0, 1, 2].forEach((kare) => koy(ad, 32 + i * 6 + kare * 1.6, 10, { kare })));
  koy('uzun_ot', 26.5, 10);
  // kiyi, bahce
  koy('kabuk', 3, 16); koy('kabuk2', 5, 16); koy('suruklenmis_dal', 9, 16.4); koy('cakil1', 12, 16);
  koy('sebze_bahcesi', 18, 17); koy('fici', 21, 17); koy('kulube', 25, 18);
  // gecitler
  koy('merdiven_tas', 34, 18); koy('rampa4', 42, 18); koy('rampa5', 49, 18);
  koy('esik5', 34, 21); koy('esik_dik4', 55, 19); koy('esik_dik5', 53, 20);
  // sur: kule, duvar, kapi, dikey dizi
  const surY = 28 + 3 / K, kapiX = 18, kuleX = kapiX - KAPI_YANI.sur_kule / K;                 // kapi ortasi karo cizgisinde
  koy('sur_kapi', kapiX, surY); for (const { dx, flipX } of KAPI_DIREKLERI) koy('sur_direk', kapiX + dx / K, surY, { flipX });
  for (const x of [kuleX, 2 * kapiX - kuleX, kuleX - 8.5]) koy('sur_kule', x, surY + KULE_ALT / K);
  for (let i = 0; i < 3; i++) koy(i % 2 ? 'sur_yatay2' : 'sur_yatay', kuleX - 6.25 + i * 2, surY);
  for (let i = 0; i < 6; i++) koy(['sur_dikey', 'sur_dikey2', 'sur_dikey3'][i % 3], kuleX - 9.25, 29.2 + i);
  for (let i = 0; i < 3; i++) koy(i % 2 ? 'sur_yatay' : 'sur_yatay2', kuleX - 7.75 + i * 2, 34 + 3 / K);
  koy('bina_kale', 34, 31); koy('cit', 41, 30); koy('cit', 42, 30);
  // kopru ve selale
  koy('kopru_genis_arka', 20.5, 42); koy('kopru_genis_on', 20.5, 42);
  for (const [dx, dy] of KOPRU_BASI_YERI) koy('kopru_basi', 20.5 + dx / K, 42 + dy / K);
  [0, 1, 2].forEach((kare) => koy('selale', 30.5 + kare * 8, 40, { kare }));

  sira.sort((a, b) => a.anahtar - b.anahtar);
  for (const { tek, x, y } of sira) t.bas(tek, x, y);
  const buyuk = new Tuval(t.w * 2, t.h * 2);
  for (let y = 0; y < buyuk.h; y++) for (let x = 0; x < buyuk.w; x++) buyuk.koy(x, y, t.al(x >> 1, y >> 1));
  return buyuk;
}

nesneSetiYaz('bolge_nesne', BOLGE_NESNELER, { force: process.argv.includes('--force'), komut: 'npm run gen:bolge-nesne:force' });
if (process.argv.includes('--onizleme')) {
  const rel = 'onizleme/bolge/nesne-onizleme.png';
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  pngYaz(onizleme(), path.join(ROOT, rel));
  console.log(`  + önizleme: ${rel}`);
}
