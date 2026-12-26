/**
 * tools/canavar-katalog.js
 * ---------------------------------------------------------------------------
 * CANAVAR KATALOGU - goz denetimi icin tek resim: onizleme/canavar/katalog.png
 * (onizleme/ gitignore'da; oyun bu resmi kullanmaz).
 *
 * Her canavar (tools/dunya/canavarSeti.js sirasiyla, soldan saga, bir satirda en cok 5)
 * yesil cim zemin uzerinde:
 *   ust  sayfanin 16 karesi 4x buyuk (satir: asagi, sol, sag, yukari; sutun: kare 0..3),
 *        her karenin altinda golgesi (alt-orta ayakta), hucre cercevesiyle
 *   alt  les (golgesiyle) ve golge tek basina 4x; en altta sayfa gercek boyutta (1x)
 * Resimler diskteki PNG'lerden (assets/sprites/mobs/); diskte yoksa tablodan cizilir.
 *
 * Kullanim: npm run canavar:katalog
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { decodePNG } from './png.js';
import { CANAVARLAR } from './dunya/canavarSeti.js';
import { canavarDosyalari } from './dunya/canavar/adlar.js';
import { sayfaCiz, oluCiz, golgeCiz } from './dunya/canavar/sayfa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CIKTI = 'onizleme/canavar/katalog.png';
const ZEMIN = '#26262e', CIM = '#5f8f4a', CERCEVE = '#4a6e3a';
const OLCEK = 4, BOSLUK = 16, SATIRDA = 5;

/** PNG dosyasindan Tuval; diskte yoksa yedek cizim (uyari yazilir). */
function oku(rel, yedek) {
  const dosya = path.join(ROOT, 'assets/sprites', rel);
  if (!fs.existsSync(dosya)) { console.log(`  ! ${rel} diskte yok - tablodan çizildi (npm run gen:canavar)`); return yedek(); }
  const p = decodePNG(fs.readFileSync(dosya));
  const t = new Tuval(p.width, p.height);
  t.d.set(p.rgba);
  // eskimis disk resmi uyarisi: tanimdan cizilenle ayni mi? (uyarir, durdurmaz)
  const y = yedek();
  if (y.w !== t.w || y.h !== t.h || !y.d.every((v, i) => v === t.d[i])) {
    console.log(`  ! ${rel} diskte tanimdan çizilenden farklı (eskimiş olabilir; npm run gen:canavar:force)`);
  }
  return t;
}
/** En yakin komsuyla buyutur. */
function buyut(src, k) {
  const t = new Tuval(src.w * k, src.h * k);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.al(x, y); if (c) t.kutu(x * k, y * k, k, k, c);
  }
  return t;
}
const cerceve = (t, x, y, w, h, renk) => {
  t.kutu(x, y, w, 1, renk); t.kutu(x, y + h - 1, w, 1, renk);
  t.kutu(x, y, 1, h, renk); t.kutu(x + w - 1, y, 1, h, renk);
};
/** Cim zeminli tuval. */
const cimli = (w, h) => { const t = new Tuval(w, h); t.kutu(0, 0, w, h, CIM); return t; };
/** Golgeyi (gw x gh) bir hucrenin alt-ortasina basar: ayak hucrenin alt kenarinin ortasi. */
const golgeBas = (t, golge, ox, oy, en, boy) => t.bas(golge, ox + Math.round(en / 2 - golge.w / 2), oy + boy - golge.h);

/** Bir canavarin katalog blogu. */
function blok(c) {
  const { en, boy } = c.hucre;
  const [sayfaRel, lesRel, golgeRel] = canavarDosyalari(c.ad);
  const sayfa = oku(sayfaRel, () => sayfaCiz(c));
  if (sayfa.w !== 4 * en || sayfa.h !== 4 * boy) {
    console.log(`  ! ${sayfaRel} ${sayfa.w}x${sayfa.h}, tanım ${4 * en}x${4 * boy} istiyor - katalog yanlış kesilebilir (npm run gen:canavar:force)`);
  }
  const les = oku(lesRel, () => oluCiz(c));
  const golge = oku(golgeRel, () => golgeCiz(c.golge.en, c.golge.boy));

  // sayfa: her hucrede once golge, sonra kare (oyundaki sira)
  const sahne = cimli(sayfa.w, sayfa.h);
  for (let y = 0; y < sayfa.h; y += boy) for (let x = 0; x < sayfa.w; x += en) golgeBas(sahne, golge, x, y, en, boy);
  sahne.bas(sayfa, 0, 0);
  const buyuk = buyut(sahne, OLCEK);
  for (let y = 0; y < buyuk.h; y += boy * OLCEK) for (let x = 0; x < buyuk.w; x += en * OLCEK) cerceve(buyuk, x, y, en * OLCEK, boy * OLCEK, CERCEVE);

  // les golgesiyle (les alt-orta ayakta) ve golge tek basina
  const lesSahne = cimli(Math.max(les.w, golge.w) + 4, les.h + 4);
  lesSahne.bas(golge, Math.round(lesSahne.w / 2 - golge.w / 2), lesSahne.h - 2 - golge.h);
  lesSahne.bas(les, Math.round(lesSahne.w / 2 - les.w / 2), lesSahne.h - 2 - les.h);
  const golgeSahne = cimli(golge.w + 4, golge.h + 4);
  golgeSahne.bas(golge, 2, 2);
  const lesB = buyut(lesSahne, OLCEK), golgeB = buyut(golgeSahne, OLCEK);

  // gercek boyut
  const gercek = cimli(sayfa.w + 4, sayfa.h + 4);
  for (let y = 0; y < sayfa.h; y += boy) for (let x = 0; x < sayfa.w; x += en) golgeBas(gercek, golge, x + 2, y + 2, en, boy);
  gercek.bas(sayfa, 2, 2);

  const altEn = lesB.w + BOSLUK + golgeB.w;
  const W = Math.max(buyuk.w, altEn, gercek.w);
  const H = buyuk.h + BOSLUK + Math.max(lesB.h, golgeB.h) + BOSLUK + gercek.h;
  const t = new Tuval(W, H);
  t.bas(buyuk, 0, 0);
  t.bas(lesB, 0, buyuk.h + BOSLUK);
  t.bas(golgeB, lesB.w + BOSLUK, buyuk.h + BOSLUK);
  t.bas(gercek, 0, H - gercek.h);
  console.log(`  ${c.ad}: hücre ${en}x${boy}, leş ${les.w}x${les.h}, gölge ${golge.w}x${golge.h}`);
  return t;
}

console.log('\nCanavar kataloğu');
const bloklar = CANAVARLAR.map(blok);
const satirlar = [];
for (let i = 0; i < bloklar.length; i += SATIRDA) satirlar.push(bloklar.slice(i, i + SATIRDA));
const satirBoyu = (s) => Math.max(...s.map((b) => b.h)) + BOSLUK;
const W = Math.max(...satirlar.map((s) => s.reduce((t, b) => t + b.w + BOSLUK, BOSLUK)));
const H = satirlar.reduce((t, s) => t + satirBoyu(s), BOSLUK);
const katalog = new Tuval(W, H);
katalog.kutu(0, 0, W, H, ZEMIN);
let y = BOSLUK;
for (const s of satirlar) {
  let x = BOSLUK;
  for (const b of s) { katalog.bas(b, x, y); x += b.w + BOSLUK; }
  y += satirBoyu(s);
}

const dosya = path.join(ROOT, CIKTI);
fs.mkdirSync(path.dirname(dosya), { recursive: true });
pngYaz(katalog, dosya);
console.log(`Canavarlar (soldan sağa): ${CANAVARLAR.map((c) => c.ad).join(', ')}`);
console.log(`+ yazildi: ${CIKTI} (${W}x${H})`);
