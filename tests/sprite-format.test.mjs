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

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
