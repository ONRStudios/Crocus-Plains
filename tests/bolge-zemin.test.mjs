/**
 * BOLGE ZEMINLERI VE YUKSELTI KAROLARI - karo seti, Wang, dikis, renk.
 * Sunucu gerekmez; tools/dunya/bolgeZemin.js, yukselti.js ciktilari ve diskteki
 * assets/tilesets/bolge_zemin.*, yukselti_zemin.* okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePNG, encodePNG } from '../tools/png.js';
import { BOLGE, YUKSELTI, bolgeId, yukseltiId, yukseltiCoz } from '../tools/dunya/bolgeDuzen.js';
import { bolgeZeminResmi, bolgeZeminTsj } from '../tools/dunya/bolgeZemin.js';
import { yukseltiResmi, yukseltiTsj } from '../tools/dunya/yukselti.js';
import { tileColor, TILE_COLOR_UNKNOWN } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const liste = (l) => l.slice(0, 6).join(', ') || '-';

/* Dikiste ortak kenarda izin verilen saydam/opak uyusmazligi (piksel, set basina). Toprak ve
 * tas yolda kenar dugumlu (0..2); bozkir / kayalik / orman saçakli (delikli, dama) kenar cizer,
 * iki komsu sutun ayni deseni tutmaz. */
const DIKIS_EN = { orman_taban: 5, bozkir: 5, kayalik: 2, toprak_yol: 2, tas_yol: 2 };
/* Yukselti olculeri: yan serit 7 px tas + 1 px duzluk dudagi; arka dudak 4 sira, egri kenarda
 * gurultuyle 8 satira yayilir. */
const YAN_EN = 8;
const DUDAK_EN = 8;

const oku = (ad) => {
  const p = `assets/tilesets/${ad}.png`, t = `assets/tilesets/${ad}.tsj`;
  if (!fs.existsSync(abs(p)) || !fs.existsSync(abs(t))) return null;
  return { disk: fs.readFileSync(abs(p)), png: decodePNG(fs.readFileSync(abs(p))), tsj: JSON.parse(fs.readFileSync(abs(t), 'utf8')) };
};
const zemin = oku('bolge_zemin'), yuk = oku('yukselti_zemin');
if (!zemin || !yuk) {
  ok('diskte bolge_zemin ve yukselti_zemin var', false, 'npm run gen:bolge-zemin');
  console.log(`\n${pass}/${pass + fail} gecti`);
  process.exit(1);
}

/** Karonun yerel (x, y) pikseli [r, g, b, a]; h = karo yuksekligi. */
const piksel = (png, id, h, x, y) => {
  const i = ((Math.floor(id / 16) * h + y) * png.width + (id % 16) * 16 + x) * 4;
  return [png.rgba[i], png.rgba[i + 1], png.rgba[i + 2], png.rgba[i + 3]];
};
const zp = (id, x, y) => piksel(zemin.png, id, 16, x, y);
const yp = (id, x, y) => piksel(yuk.png, id, 48, x, y);
/** [y0, y1) satirlarinda kosulu saglayan alfa sayisi. */
const say = (p, id, y0, y1, kosul) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < 16; x++) if (kosul(p(id, x, y)[3])) n++;
  return n;
};
const OPAK = (a) => a === 255, DOLU = (a) => a > 0;
const CESITLER = [0, 1, 2];
const BITLER = Array.from({ length: 16 }, (_, i) => i);
const ARA = BITLER.slice(1, 15);

/* --- 1.0 duzen ---------------------------------------------------------------- */
{
  const sabit = BOLGE.sutun === 16 && BOLGE.cesit === 3 && BOLGE.setler.join() === 'orman_taban,bozkir,kayalik,toprak_yol,tas_yol'
    && YUKSELTI.sutun === 16 && YUKSELTI.cesit === 3 && YUKSELTI.karoW === 16 && YUKSELTI.karoH === 48 && YUKSELTI.paletler.join() === 'cim,kuru,kaya';
  const bozuk = [];
  BOLGE.setler.forEach((s, i) => { for (const c of CESITLER) for (const b of BITLER) if (bolgeId(s, b, c) !== (i * 3 + c) * 16 + b) bozuk.push(`${s}/${b}/${c}`); });
  YUKSELTI.paletler.forEach((s, i) => { for (const c of CESITLER) for (const b of BITLER) {
    const id = yukseltiId(s, b, c), z = yukseltiCoz(id);
    if (id !== (i * 3 + c) * 16 + b || !z || z.palet !== s || z.bit !== b || z.cesit !== c) bozuk.push(`${s}/${b}/${c}`);
  } });
  const disari = [yukseltiCoz(-1), yukseltiCoz(144), yukseltiCoz(1.5)].every((z) => z === null);
  ok('1.0 duzen: BOLGE / YUKSELTI sabitleri, id formulu, yukseltiCoz gidis-donus', sabit && !bozuk.length && disari, `bozuk: ${liste(bozuk)}; aralik disi null: ${disari}`);
}

/* --- 1.1 tsj olculeri, yuzey, wang -------------------------------------------- */
{
  const yuzeysiz = (t) => Array.isArray(t.properties) && t.properties.some((p) => p.name === 'yuzey' && p.value === false);
  const olcu = (d, ad, th, tc, h) => d.tsj.name === ad && d.tsj.image === `${ad}.png` && d.tsj.tilewidth === 16 && d.tsj.tileheight === th
    && d.tsj.columns === 16 && d.tsj.tilecount === tc && d.tsj.imagewidth === 256 && d.tsj.imageheight === h && d.png.width === 256 && d.png.height === h && yuzeysiz(d.tsj);
  ok('1.1 tsj olculeri ve yuzey=false', olcu(zemin, 'bolge_zemin', 16, 240, 240) && olcu(yuk, 'yukselti_zemin', 48, 144, 432),
    `${zemin.png.width}x${zemin.png.height}, ${yuk.png.width}x${yuk.png.height}`);

  const beklenen = (bit) => [0, bit & 2 ? 1 : 0, 0, bit & 8 ? 1 : 0, 0, bit & 4 ? 1 : 0, 0, bit & 1 ? 1 : 0].join();
  const bozuk = [];
  const denetle = (d, adlar, id, tur) => {
    if (d.tsj.wangsets.map((w) => w.name).join() !== adlar.join()) bozuk.push('set adlari');
    const tip = new Map(d.tsj.tiles.map((t) => [t.id, t.type]));
    for (const w of d.tsj.wangsets) {
      if (w.type !== 'corner' || w.wangtiles.length !== 45) bozuk.push(`${w.name} bicim`);
      for (const c of CESITLER) for (const b of BITLER.slice(1)) {
        const i = id(w.name, b, c);
        if (w.wangtiles.find((t) => t.tileid === i)?.wangid.join() !== beklenen(b)) bozuk.push(`${w.name}/${b}/${c} wang`);
        if (tip.get(i) !== tur(w.name)) bozuk.push(`${w.name}/${b}/${c} type`);
      }
    }
  };
  denetle(zemin, BOLGE.setler, bolgeId, (s) => s);
  denetle(yuk, YUKSELTI.paletler, yukseltiId, (s) => 'yukselti_' + s);
  ok('1.1b corner wang setleri (meadow_zemin wangid bicimi) ve karo type alani', !bozuk.length, liste(bozuk));
}

/* --- 1.2 dolu / bos ------------------------------------------------------------ */
{
  const bos = [], sizan = [], delik = [];
  for (const s of BOLGE.setler) for (const c of CESITLER) {
    for (const b of ARA) if (!say(zp, bolgeId(s, b, c), 0, 16, OPAK)) bos.push(`${s}/${b}/${c}`);
    if (say(zp, bolgeId(s, 0, c), 0, 16, DOLU)) sizan.push(`${s}/0/${c}`);
    if (say(zp, bolgeId(s, 15, c), 0, 16, OPAK) !== 256) delik.push(`${s}/15/${c}`);
  }
  for (const s of YUKSELTI.paletler) for (const c of CESITLER) {
    for (const b of ARA) if (!say(yp, yukseltiId(s, b, c), 0, 48, OPAK)) bos.push(`${s}/${b}/${c}`);
    for (const b of [0, 15]) if (say(yp, yukseltiId(s, b, c), 0, 48, DOLU)) sizan.push(`${s}/${b}/${c}`);
  }
  ok('1.2 bit 1..14 her cesitte opak piksel var', !bos.length, liste(bos));
  ok('1.2b bit 0 (yukseltide 15 de) tamamen saydam', !sizan.length, liste(sizan));
  ok('1.2c bolge_zemin bit 15 tamamen opak', !delik.length, liste(delik));
}

/* --- 1.3 dikis ----------------------------------------------------------------- */
{
  for (const s of BOLGE.setler) {
    let en = 0, kim = '-';
    for (const a of BITLER) for (const b of BITLER) {
      if ((a >> 1 & 1) !== (b & 1) || (a >> 3 & 1) !== (b >> 2 & 1)) continue;
      for (const ca of CESITLER) for (const cb of CESITLER) {
        let n = 0;
        for (let y = 0; y < 16; y++) if (OPAK(zp(bolgeId(s, a, ca), 15, y)[3]) !== OPAK(zp(bolgeId(s, b, cb), 0, y)[3])) n++;
        if (n > en) { en = n; kim = `${a}/${ca} | ${b}/${cb}`; }
      }
    }
    ok(`1.3 dikis ${s}: ortak kenarda uyusmazlik en cok ${DIKIS_EN[s]} px`, en <= DIKIS_EN[s], `en kotu ${en} px: ${kim}`);
  }
}

/* --- 1.4 yukselti bicimi -------------------------------------------------------- */
{
  const alcak = [], dudak = [], yan = [];
  const satirlar = (id, y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) if (say(yp, id, y, y + 1, OPAK)) n++; return n; };
  for (const s of YUKSELTI.paletler) for (const c of CESITLER) {
    const yuz = satirlar(yukseltiId(s, 3, c), 0, 32);
    if (yuz < 8) alcak.push(`${s}/${c}: ${yuz}`);
    const arka = satirlar(yukseltiId(s, 12, c), 0, 48);
    if (arka > DUDAK_EN) dudak.push(`${s}/${c}: ${arka}`);
    for (const b of [5, 10]) for (let y = 0; y < 48; y++) {
      const n = say(yp, yukseltiId(s, b, c), y, y + 1, OPAK);
      if (n > YAN_EN || (y >= 32 && n < 4)) yan.push(`${s}/${b}/${c} y${y}: ${n}`);
    }
  }
  ok('1.4 bit 3 (guneye bakan yuz): tasma alaninda en az 8 opak satir', !alcak.length, liste(alcak));
  ok('1.4b bit 12 (arka dudak): en cok 8 opak satir', !dudak.length, liste(dudak));
  ok(`1.4c bit 5 / 10 (yan): opak serit 4..${YAN_EN} px`, !yan.length, liste(yan));
}

/* --- 1.5 toprak yolda yesil yok -------------------------------------------------- */
{
  const yesil = [];
  for (const c of CESITLER) for (const b of BITLER) {
    let n = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const [r, g, bl, a] = zp(bolgeId('toprak_yol', b, c), x, y); if (a === 255 && g > r && g > bl) n++; }
    if (n) yesil.push(`${b}/${c}: ${n}`);
  }
  ok('1.5 toprak_yol: yesil piksel yok', !yesil.length, liste(yesil));
}

/* --- 1.6 belirlenimci, diskle ayni, rastgelelik yok ------------------------------ */
{
  for (const [ad, resmi, tsjUret, d] of [['bolge_zemin', bolgeZeminResmi, bolgeZeminTsj, zemin], ['yukselti_zemin', yukseltiResmi, yukseltiTsj, yuk]]) {
    const r1 = resmi(), r2 = resmi();
    const b1 = Buffer.from(encodePNG(r1.w, r1.h, r1.d)), b2 = Buffer.from(encodePNG(r2.w, r2.h, r2.d));
    const tsjAyni = JSON.stringify(tsjUret(r1)) === JSON.stringify(d.tsj);
    ok(`1.6 ${ad}: uretim belirlenimci; PNG ve TSJ diskle ayni`, b1.equals(b2) && b1.equals(d.disk) && tsjAyni,
      `iki uretim: ${b1.equals(b2)}, PNG disk: ${b1.equals(d.disk)}, TSJ disk: ${tsjAyni} - degistiyse npm run gen:bolge-zemin:force`);
  }
  const kirli = ['tools/dunya/tasOrgu.js', 'tools/dunya/bolgeZemin.js', 'tools/dunya/yukselti.js', 'tools/dunya/bolgeDuzen.js', 'tools/gen-bolge-zemin.js']
    .filter((f) => !fs.existsSync(abs(f)) || fs.readFileSync(abs(f), 'utf8').includes('Math.random'));
  ok('1.6b cizim ve uretec dosyalarinda Math.random yok', !kirli.length, `kirli ya da eksik: ${liste(kirli)}`);
}

/* --- 1.7 M paneli rengi ---------------------------------------------------------- */
{
  const renksiz = [...BOLGE.setler, ...YUKSELTI.paletler.map((p) => 'yukselti_' + p)].filter((ad) => tileColor(ad) === TILE_COLOR_UNKNOWN);
  ok('1.7 tileColor sekiz yeni adi taniyor', !renksiz.length, `renksiz: ${liste(renksiz)}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
