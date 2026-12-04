/**
 * ZEMIN KARO SETI - Wang takimlari, tam dolu karolar, kiyi dalgasi.
 * Sunucu gerekmez; uretilmis assets/tilesets/meadow_zemin.* ve meadow_engel.* okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { ZEMIN, SU_DIZI, SU_KARE_MS, zeminId, doluId, ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import { TILE_COLORS, tileShadowTable } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const resim = (rel) => { const d = decodePNG(fs.readFileSync(abs(rel))); return { w: d.width, h: d.height, rgba: d.rgba }; };
const png = resim('assets/tilesets/meadow_zemin.png');
const engelPng = resim('assets/tilesets/meadow_engel.png');
const ts = oku('assets/tilesets/meadow_zemin.tsj');
const engel = oku('assets/tilesets/meadow_engel.tsj');

const karo = (id) => ts.tiles.find((t) => t.id === id);
const anim = (id) => karo(id)?.animation;
const adlar = (ws) => ws.map((w) => w.name).join();
/** Wang kimligi [0,TR,0,BR,0,BL,0,TL] -> kose biti (TL=1, TR=2, BL=4, BR=8). */
const wangBiti = (w) => (w[7] ? 1 : 0) | (w[1] ? 2 : 0) | (w[5] ? 4 : 0) | (w[3] ? 8 : 0);
const bitSayilari = (w) => {
  const n = new Array(16).fill(0);
  w.wangtiles.forEach((t) => { n[wangBiti(t.wangid)]++; });
  return n;
};
const butunWangKarolari = ts.wangsets.flatMap((w) => w.wangtiles);
const opakPiksel = (p, id) => {
  const sx = (id % 16) * 16, sy = Math.floor(id / 16) * 16;
  let n = 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (p.rgba[((sy + y) * p.w + sx + x) * 4 + 3] === 255) n++;
  return n;
};
const tamKarolar = () => {
  const l = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let r = 1; r < ZEMIN.satirSayisi; r++) l.push(r * 16 + 15);
  return l;
};
const tipKontrol = () => {
  const beklenen = (id) => {
    const r = Math.floor(id / 16), c = id % 16;
    if (r === 0) return c < 4 ? 'cim' : c < 8 ? 'acik' : null;
    if (c === 0) return null;
    if (r <= 3) return 'acik';
    if (r <= 6) return 'yol';
    if (r <= 9) return 'kum';
    if (r <= 18) return 'su';
    return 'derin';
  };
  for (let id = 0; id < ts.tilecount; id++) if ((karo(id)?.type ?? null) !== beklenen(id)) return false;
  return true;
};
const suKare0 = () => {
  const l = [];
  for (let c = 0; c < 3; c++) for (let bit = 1; bit < 16; bit++) l.push({ id: zeminId('su', bit, c), bit, c });
  return l;
};
const dosyalar = ['assets/tilesets/meadow_zemin.png', 'assets/tilesets/meadow_zemin.tsj',
  'assets/tilesets/meadow_engel.png', 'assets/tilesets/meadow_engel.tsj'];

ok('2.1 tsj bicimi', ts.columns === 16 && ts.tilewidth === 16 && png.w === 256 && png.h === 22 * 16);
ok('2.2 bes Wang seti, corner, tek renk', adlar(ts.wangsets) === 'acik,yol,kum,su,derin'
  && ts.wangsets.every((w) => w.type === 'corner' && w.colors.length === 1));
ok('2.3 her sette her bit icin 3 karo (acik bit 15: 3+4)', ts.wangsets.every((w) => bitSayilari(w).every(
  (n, bit) => bit === 0 || n === (w.name === 'acik' && bit === 15 ? 7 : 3))));
ok('2.4 wangid kose bitleriyle uyusur', butunWangKarolari.every(({ tileid, wangid }) =>
  (tileid < 16 && wangid.every((v, k) => k % 2 === 0 || v === 1)) /* satir 0 tam acik */
  || wangBiti(wangid) === tileid % 16));
ok('2.5 karo tipleri satira gore', tipKontrol());
ok('2.6 her tam dolu karo 256 pikselin hepsi opak', tamKarolar().every((id) => opakPiksel(png, id) === 256));
ok('2.7 kiyi animasyonu', SU_KARE_MS === 340 && suKare0().every(({ id, bit, c }) => bit === 15
  ? !anim(id) : anim(id).length === 6 && anim(id).every((f, k) =>
    f.duration === 340 && f.tileid === zeminId('su', bit, c, SU_DIZI[(k + 2 * c) % 6]))));
ok('2.8 cim olasiliklari', [0, 1, 2, 3].map((c) => karo(doluId('cim', c)).probability).join() === '0.45,0.25,0.15,0.15');
ok('2.9 engel seti', engel.tiles.map((t) => t.type).join() === 'duvar,govde,su,alcak'
  && ENGEL_TURLERI.join() === 'duvar,govde,su,alcak' && engelPng.w === 64);
ok('2.10 yeni adlarin harita rengi var', ['cim', 'acik', 'yol', 'kum', 'su', 'derin'].every((a) => TILE_COLORS[a]));
ok('2.11 govde golge cizimi kucuk', (() => {
  const p = tileShadowTable(oku('data/tile_shadows.json')).govde;
  return p?.length > 0 && p.reduce((s, r) => s + r.w * r.h, 0) <= 64;
})());
const mtimeOnce = dosyalar.map((r) => fs.statSync(abs(r)).mtimeMs);
const cikti = execSync('node tools/gen-meadow-zemin.js', { cwd: ROOT, encoding: 'utf8' });
const mtimeAyni = dosyalar.every((r, i) => fs.statSync(abs(r)).mtimeMs === mtimeOnce[i]);
ok('2.12 --force olmadan yazmaz', cikti.includes('atlandi') && mtimeAyni);

ok('2.13 iki tsj de tileset duzeyinde yuzey=false tasir', [ts, engel].every((d) => d.properties?.some((p) => p.name === 'yuzey' && p.type === 'bool' && p.value === false)));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
