/**
 * Sprite bicimi testi.
 *
 * Yeni sozlesme:
 *   - Olcu JSON'da YAZMAZ, PNG'nin kendisinden okunur
 *   - Animasyonlu sheet: 4 sutun x 4 satir
 *   - Duran dunya objesi: tek parca PNG, serbest olcu
 *   - Anchor: ALT-ORTA
 */
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPR = path.join(ROOT, 'assets', 'sprites');

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`GECTI  ${name}${detail ? '  (' + detail + ')' : ''}`); }
  else { fail++; console.log(`KALDI  ${name}  ${detail}`); }
};

/** PNG basligindan olcu oku (IHDR: 16. bayttan itibaren). */
function pngSize(abs) {
  const b = fs.readFileSync(abs);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG degil: ' + abs);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const readData = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const nodes = readData('resource_nodes.json').nodes;
const stations = readData('stations.json').stations;
const mobs = readData('mobs.json').mobs;
const items = readData('items.json').items;

console.log('=== SPRITE BICIMI TESTI ===\n');

/* 1) Eski atlas semasindan hicbir kalinti yok ---------------------------- */
const kalinti = [];
for (const n of nodes) for (const k of ['sheet', 'cell', 'spriteFull']) if (k in n) kalinti.push(`node ${n.id}.${k}`);
for (const s of stations) for (const k of ['sheet', 'cell']) if (k in s) kalinti.push(`station ${s.id}.${k}`);
for (const m of mobs) if ('cell' in m) kalinti.push(`mob ${m.id}.cell`);
ok('1. Eski alanlar (sheet/cell/spriteFull) temizlendi', kalinti.length === 0, kalinti.join(', '));

ok('2. Eski atlas dosyalari silindi',
  !fs.existsSync(path.join(SPR, 'resources/nodes.png')) &&
  !fs.existsSync(path.join(SPR, 'resources/stations.png')));

/* 2) Her referans edilen sprite diskte var ------------------------------- */
const eksik = [];
const varMi = (rel, nerede) => {
  if (!rel) { eksik.push(`${nerede}: alan bos`); return false; }
  if (typeof rel !== 'string') { eksik.push(`${nerede}: sayi (${rel}) - eski atlas indeksi`); return false; }
  if (!fs.existsSync(path.join(SPR, rel))) { eksik.push(`${nerede}: ${rel} yok`); return false; }
  return true;
};
for (const n of nodes) { varMi(n.sprite, `node ${n.id}.sprite`); varMi(n.spriteEmpty, `node ${n.id}.spriteEmpty`); }
for (const s of stations) varMi(s.sprite, `station ${s.id}.sprite`);
for (const m of mobs) varMi(m.sheet, `mob ${m.id}.sheet`);
ok('3. Referans edilen her sprite diskte var', eksik.length === 0, eksik.join(' | '));

/* 3b) Mob'un les ve (varsa) golge resmi de diskte (canavar-cizim 5.5) */
{
  const yok = [];
  for (const m of mobs) {
    for (const alan of ['spriteDead', 'spriteShadow']) {
      if (m[alan] && !fs.existsSync(path.join(SPR, m[alan]))) yok.push(`mob ${m.id}.${alan}: ${m[alan]} yok`);
    }
  }
  ok('5.5 Her mob\'un spriteDead ve (varsa) spriteShadow dosyasi diskte var', yok.length === 0, yok.join(' | '));
}

/* 3) Node'lar tek parca ve SERBEST olculu -------------------------------- */
const nodeOlculer = nodes.map((n) => ({ id: n.id, ...pngSize(path.join(SPR, n.sprite)) }));
const kareOlmayan = nodeOlculer.filter((o) => o.w !== o.h);
ok('4. Node olculeri kare olmak ZORUNDA DEGIL',
  kareOlmayan.length > 0,
  kareOlmayan.map((o) => `${o.id} ${o.w}x${o.h}`).join(', '));

const mese = nodeOlculer.find((o) => o.id === 'tree_oak');
ok('5. Agac bir tile\'dan uzun olabiliyor (16x16 sinirlamasi kalkti)',
  mese.h > 32, `mese ${mese.w}x${mese.h}`);

const kutuk = pngSize(path.join(SPR, nodes.find((n) => n.id === 'tree_oak').spriteEmpty));
ok('6. Bos hali dolu halinden FARKLI olculu olabiliyor',
  kutuk.h !== mese.h, `agac ${mese.h}px, kutuk ${kutuk.h}px`);

/* 4) Animasyonlu sheet'ler 4x4 izgaraya bolunuyor ------------------------ */
const sheetHatalari = [];
const sheetKontrol = (rel, ad) => {
  const s = pngSize(path.join(SPR, rel));
  if (s.w % 4 !== 0 || s.h % 4 !== 0) sheetHatalari.push(`${ad} ${s.w}x${s.h} 4'e bolunmuyor`);
  return { w: s.w / 4, h: s.h / 4 };
};
for (const m of mobs) sheetKontrol(m.sheet, `mob ${m.id}`);
const karakterDosyalari = fs.readdirSync(path.join(SPR, 'characters')).filter((f) => f.endsWith('.png'));
const karakterKareler = karakterDosyalari.map((f) => ({ f, ...sheetKontrol(`characters/${f}`, f) }));
ok('7. Butun sheet\'ler 4 sutun x 4 satira tam bolunuyor', sheetHatalari.length === 0, sheetHatalari.join(', '));

/* 5) Karakter hucresi 32x32 --------------------------------------------- */
const yanlisKare = karakterKareler.filter((k) => k.w !== 32 || k.h !== 32);
ok('8. Her paperdoll katmani 32x32 kare',
  yanlisKare.length === 0,
  yanlisKare.length ? yanlisKare.map((k) => `${k.f} ${k.w}x${k.h}`).join(', ') : `${karakterKareler.length} katman`);

/* 6) Paperdoll katmanlari BIRBIRIYLE ayni olculu ------------------------- */
const benzersiz = [...new Set(karakterKareler.map((k) => `${k.w}x${k.h}`))];
ok('9. Butun paperdoll katmanlari AYNI kare olcusunde (ust uste binmeleri sart)',
  benzersiz.length === 1, benzersiz.join(', '));

/* 7) Item ikonlari atlas olarak KALDI ------------------------------------ */
const atlas = pngSize(path.join(SPR, 'items/items.png'));
ok('10. Item ikonlari hala tek atlas (bilincli tercih)',
  fs.existsSync(path.join(SPR, 'items/items.png')) && atlas.w === 128,
  `items.png ${atlas.w}x${atlas.h}, ${items.length} item`);

/* 8) Carpisma kutusu sprite olcusunden BAGIMSIZ -------------------------- */
const meseDef = nodes.find((n) => n.id === 'tree_oak');
ok('11. Carpisma kutusu sprite buyudugunde buyumedi',
  meseDef.collision.w === 10 && meseDef.collision.h === 8,
  `sprite ${mese.w}x${mese.h}, collision ${meseDef.collision.w}x${meseDef.collision.h}`);

/* ==========================================================================
 * BLOK S1 - GORUNMEZ IKON OLMASIN
 *
 * `bucket` (Kova) sayfada VAR OLAN ama hic cizilmemis bir hucreyi
 * gosteriyordu: envanterde bos bir kare gorunuyordu. Sayfa disina taseydi
 * belki fark edilirdi, ama "var ama bos" sessizce geciyor.
 *
 * Bu test hucreyi GERCEKTEN aciyor: sayfayi cozup o karede bir tek dolu
 * piksel olup olmadigina bakiyor.
 * ========================================================================== */
console.log('\n--- esya ikonlari ---');
{
  const zlib = await import('node:zlib');
  const ITEM_CELL = 16, ITEM_COLS = 8;

  /** PNG'yi cozup ham piksel dizisi dondurur (8-bit RGBA / palet). */
  function pngPixels(abs) {
    const b = fs.readFileSync(abs);
    let p = 8, idat = [], w = 0, h = 0, ct = 0, trns = null;
    while (p < b.length) {
      const len = b.readUInt32BE(p);
      const typ = b.toString('ascii', p + 4, p + 8);
      const dat = b.subarray(p + 8, p + 8 + len);
      if (typ === 'IHDR') { w = dat.readUInt32BE(0); h = dat.readUInt32BE(4); ct = dat[9]; }
      if (typ === 'tRNS') trns = dat;
      if (typ === 'IDAT') idat.push(dat);
      p += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 1;
    const stride = w * bpp;
    const out = Buffer.alloc(h * stride);
    let o = 0;
    for (let y = 0; y < h; y++) {
      const f = raw[o++];
      const line = raw.subarray(o, o + stride); o += stride;
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? out[y * stride + x - bpp] : 0;
        const bb = y > 0 ? out[(y - 1) * stride + x] : 0;
        const c = (x >= bpp && y > 0) ? out[(y - 1) * stride + x - bpp] : 0;
        let v = line[x];
        if (f === 1) v += a;
        else if (f === 2) v += bb;
        else if (f === 3) v += (a + bb) >> 1;
        else if (f === 4) {
          const pp = a + bb - c;
          const pa = Math.abs(pp - a), pb = Math.abs(pp - bb), pc = Math.abs(pp - c);
          v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? bb : c);
        }
        out[y * stride + x] = v & 255;
      }
    }
    return { w, h, bpp, stride, px: out, ct, trns };
  }

  const sayfa = path.join(SPR, 'items', 'items.png');
  const im = pngPixels(sayfa);
  const kapasite = (im.w / ITEM_CELL) * (im.h / ITEM_CELL);

  /** Bir hucredeki GORUNUR (saydam olmayan) piksel sayisi. */
  function doluPiksel(idx) {
    const cx = (idx % ITEM_COLS) * ITEM_CELL, cy = ((idx / ITEM_COLS) | 0) * ITEM_CELL;
    let n = 0;
    for (let y = cy; y < cy + ITEM_CELL; y++) {
      for (let x = cx; x < cx + ITEM_CELL; x++) {
        if (im.ct === 6) { if (im.px[y * im.stride + x * im.bpp + 3] > 0) n++; }
        else if (im.ct === 3) { const pi = im.px[y * im.stride + x]; if (!im.trns || pi >= im.trns.length || im.trns[pi] > 0) n++; }
        else n++;
      }
    }
    return n;
  }

  const disarda = items.filter((i) => (i.icon ?? 0) >= kapasite);
  ok('12. Hicbir esya sayfanin DISINI gostermiyor', disarda.length === 0,
    disarda.map((i) => `${i.id}=${i.icon}`).join(', ') || `kapasite ${kapasite} hucre`);

  const bosBakan = items.filter((i) => (i.icon ?? 0) < kapasite && doluPiksel(i.icon ?? 0) === 0);
  ok('13. Hicbir esya BOS hucreyi gostermiyor (gorunmez ikon yok)',
    bosBakan.length === 0,
    bosBakan.map((i) => `${i.id} -> hucre ${i.icon}`).join(', ') || `${items.length} esya`);

  /* Duzen dosyasi sayfayla ayni sayida hucre anlatmali; yoksa ikon eklemek
   * isteyen kisi yanlis indeksi kullanir. */
  const duzen = fs.readFileSync(path.join(SPR, 'items', '_LAYOUT.txt'), 'utf8');
  const enBuyukIndeks = Math.max(...items.map((i) => i.icon ?? 0));
  ok('14. _LAYOUT.txt kullanilan en yuksek indeksi biliyor',
    new RegExp(`^\\s*${enBuyukIndeks}\\s*:`, 'm').test(duzen),
    `en yuksek indeks ${enBuyukIndeks}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
