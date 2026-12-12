/**
 * tools/gen-karakter.js
 * ---------------------------------------------------------------------------
 * Karakter katmanlarini (ten, sac, giysi, elde tutulan, zirh, sirt, boyun)
 * assets/sprites/characters/<dosya>.png olarak uretir; ayrica katman duzeni belgesi
 * (_LAYOUT.txt) ve karakter golgesi (assets/sprites/dunya/karakter_golge.png).
 * Tablo tools/dunya/karakterSeti.js, iskelet tools/dunya/karakter/iskelet.js.
 * Bir cizim 128x128 degilse hicbir dosya yazmadan durur.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:karakter:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngYaz } from './dunya/firca.js';
import { KARAKTER_KATMANLARI, KATMAN_TURLERI } from './dunya/karakterSeti.js';
import { SAYFA_EN, SAYFA_BOY, karakterGolgesi, GOLGE_EN, GOLGE_BOY } from './dunya/karakter/katman.js';
import { HUCRE, FIGUR_EN, FIGUR_BOY, BOLGELER } from './dunya/karakter/iskelet.js';
import { LAYER_ORDER } from '../shared/paperdoll.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const KLASOR = 'assets/sprites/characters';
const GOLGE = 'assets/sprites/dunya/karakter_golge.png';

const dur = (mesaj) => { console.error(`HATA: ${mesaj}`); process.exit(1); };

/* --- tablo denetimi -------------------------------------------------------- */
const gorulen = new Set();
for (const k of KARAKTER_KATMANLARI) {
  if (!k.dosya || !/^[a-z0-9_]+$/.test(k.dosya)) dur(`geçersiz katman adı: ${k.dosya}`);
  if (gorulen.has(k.dosya)) dur(`${k.dosya} tabloda iki kez var`);
  gorulen.add(k.dosya);
  if (!KATMAN_TURLERI.includes(k.tur)) dur(`${k.dosya} için bilinmeyen tür: ${k.tur}`);
  if (typeof k.ciz !== 'function') dur(`${k.dosya} için çizim yok`);
}

const LAYOUT = `CROCUS PLAINS - KARAKTER / PAPERDOLL DUZENI
===========================================
Bu dosyayi tools/gen-karakter.js yazar (npm run gen:karakter:force).

Her katman dosyasi AYNI izgarayi kullanir:
  hucre : ${HUCRE}x${HUCRE} px
  sayfa : ${SAYFA_EN}x${SAYFA_BOY} px  (4 sutun x 4 satir)
  figur : ${FIGUR_EN} en x ${FIGUR_BOY} boy, hucrenin ALT-ORTASINDA (sutun 8..23, satir 12..31).
          Kafa 14 px (anahat dahil). Ustteki bos alan sapka, asa ve sorguc icindir.

OLCU KODA YAZILI DEGIL: oyun kare olcusunu PNG'den okur (genislik / 4).

SATIRLAR (yon):   0=asagi  1=sol  2=sag  3=yukari   (sol, sag bakisin aynasi)
SUTUNLAR (kare):  0=duruyor  1=adim A  2=duruyor  3=adim B
  Kare 0 ve 2 birebir ayni (duran karakter kipirdamaz); adimda govde 1 px iner.

ISKELET: tools/dunya/karakter/iskelet.js - her yon ve poz icin bolge harfli izgara:
${Object.entries(BOLGELER).map(([h, ad]) => `  ${h} ${ad}`).join('\n')}
Tutma noktalari: elAna (ana el), elYan (yan el), tepe, boyun, sirt.

KATMAN SIRASI (alttan uste, kod: shared/paperdoll.js):
  ${LAYER_ORDER.join(' -> ')}
  Adi back_ ile baslayan katman (sadak yan el yuvasinda olsa da) sirt sirasina konur.
  Bas esyasi: migfer saci ortur (sac cizilmez); sapka/kep sacin USTUNE oturur
  (items.json "sacUstu": true).

  Sirt esyasi (canta, sadak) govde siluetinin icine kirpilir (askilar disinda) asagi ve
  yan bakista; yukari bakista kirpilmaz, sacin altinda kalir.
  Elde tutulanlar: ana el yakin ele, yan el uzak ele; yan bakista uzak eldeki esya
  siluetle kirpilir. Yukari bakista govdenin arkasinda kalan kisim kirpilir (tutus pikseli kalir).

YUVA KURALLARI:
  Yuva basina tek esya. Her govde parcasi t/T/o bolgesinin tamamini, her bacak parcasi
  w/p bolgesinin tamamini kaplar; cizme yalniz a (ayak). Karakter ciplak baslar (K3).
  Yuzukler cizilmez. Uc kademe (bakir, demir, celik) ayni alfa maskesini kullanir,
  yalniz paleti degisir (tools/dunya/karakterSeti.js K6).
  Yurume: yan bakista duran poz bacaklar bitisik, adim pozu aciklik; asagi ve arka
  bakista duran poz bacaklar ayrik.

Yeni bir sac/kiyafet eklemek: tools/dunya/karakterSeti.js tablosuna bir satir,
cizimi tools/dunya/karakter/ altinda; sonra data/items.json icinde ilgili esyanin
"paperdoll" alanina dosya adini yaz. Sonra npm run gen:karakter, npm run karakter:katalog.
Gorseller yerinde degistiyse client/js/assets.js GORSEL_SURUMU'nu bir artir.
`;

/* --- isler: once hepsi cizilir ve denetlenir, sonra yazilir ----------------- */
const isler = [];
let atlanan = 0;
const ekle = (rel, uret) => {
  if (fs.existsSync(path.join(ROOT, rel)) && !FORCE) { atlanan++; console.log(`  - atlandi (zaten var): ${rel}`); return; }
  isler.push({ rel, icerik: uret() });
};

for (const k of KARAKTER_KATMANLARI) {
  ekle(`${KLASOR}/${k.dosya}.png`, () => {
    const t = k.ciz();
    if (!t || t.w !== SAYFA_EN || t.h !== SAYFA_BOY) dur(`${k.dosya} çizimi ${t?.w}x${t?.h}, ${SAYFA_EN}x${SAYFA_BOY} olmalı - hiçbir dosya yazılmadı`);
    return t;
  });
}
ekle(`${KLASOR}/_LAYOUT.txt`, () => LAYOUT);
ekle(GOLGE, () => {
  const t = karakterGolgesi();
  if (t.w !== GOLGE_EN || t.h !== GOLGE_BOY) dur(`karakter gölgesi ${t.w}x${t.h}, ${GOLGE_EN}x${GOLGE_BOY} olmalı`);
  return t;
});

for (const { rel, icerik } of isler) {
  const dosya = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  if (typeof icerik === 'string') fs.writeFileSync(dosya, icerik, 'utf8');
  else pngYaz(icerik, dosya);
  console.log(`  + yazildi: ${rel}`);
}

console.log(`\nBitti. ${isler.length} dosya yazildi, ${atlanan} dosya atlandi.`);
if (!FORCE && atlanan) console.log('Ustune yazmak icin: npm run gen:karakter:force');
