/**
 * SINIR FIRCALARI - karo seti, Wang, uzun karo, renk.
 * Sunucu gerekmez; tools/dunya/sinir.js ciktisi ve diskteki assets/tilesets/sinir_zemin.* okunur.
 *
 *   - duzen: SINIR sabitleri, sinirId / sinirCoz gidis-donus, engel turleri, karo adi
 *   - tsj alanlari ve uc corner Wang seti (orman, ucurum, kaya), wangid meadow_zemin bicimi
 *   - her gecis karosunun type'i sinir_<set>, ic karonun cesitlerinde olasilik
 *   - bos karo saydam; ic karo kendi hucresini doldurur, tasmaz
 *   - kuzeyi yuksek kenar yukari tasar (ucurum yuzu ~2 karo, orman agac tepesi 2-3 karo),
 *     guneyi yuksek kenar tasmaz, kaya yigininin yuksekligi yok
 *   - uretim belirlenimci ve diskteki dosyalarla ayni; M paneli rengi; rastgelelik yok
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePNG, encodePNG } from '../tools/png.js';
import { SINIR, sinirId, sinirCoz, SINIR_ENGEL, sinirTuru } from '../tools/dunya/sinirDuzen.js';
import { sinirResmi, sinirTsj } from '../tools/dunya/sinir.js';
import { TAS } from '../tools/dunya/nesne.js';
import { tileColor, TILE_COLOR_UNKNOWN } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const PNG_REL = 'assets/tilesets/sinir_zemin.png';
const TSJ_REL = 'assets/tilesets/sinir_zemin.tsj';
const SETLER = ['orman', 'ucurum', 'kaya'];
const CESITLER = [0, 1, 2];
const GECIS_BITLERI = Array.from({ length: 15 }, (_, i) => i + 1);

const pngVar = fs.existsSync(abs(PNG_REL));
const tsjVar = fs.existsSync(abs(TSJ_REL));
const png = pngVar ? decodePNG(fs.readFileSync(abs(PNG_REL))) : null;
const tsj = tsjVar ? JSON.parse(fs.readFileSync(abs(TSJ_REL), 'utf8')) : null;

/** Karo id'sinin (16 x 48) yerel (x, y) pikselinin alfasi; y 32..47 karonun kendi hucresi. */
const alfa = (id, x, y) => {
  const sx = (id % 16) * 16, sy = Math.floor(id / 16) * 48;
  return png.rgba[((sy + y) * png.width + sx + x) * 4 + 3];
};
/** Karonun [y0, y1) satirlarinda kosulu saglayan piksel sayisi. */
const say = (id, y0, y1, kosul) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < 16; x++) if (kosul(alfa(id, x, y))) n++;
  return n;
};
const OPAK = (a) => a === 255, BOS = (a) => a === 0, DOLU = (a) => a > 0;
/** Karonun en ustteki opak pikselinin y'si (yoksa 99). */
const enUstOpak = (id) => { for (let y = 0; y < 48; y++) for (let x = 0; x < 16; x++) if (alfa(id, x, y) === 255) return y; return 99; };
const herKaro = (setler, bitler, kosul) => {
  const kalan = [];
  for (const s of setler) for (const c of CESITLER) for (const b of bitler) if (!kosul(sinirId(s, b, c), s, b, c)) kalan.push(`${s}/${b}/${c}`);
  return kalan;
};

/* --- 1.0 duzen ---------------------------------------------------------------- */
{
  const sabit = SINIR.sutun === 16 && SINIR.cesit === 3 && SINIR.karoW === 16 && SINIR.karoH === 48 && SINIR.hucre === 16
    && SINIR.setler.join() === 'orman,ucurum,kaya' && SINIR.satir.orman === 0 && SINIR.satir.ucurum === 3
    && SINIR.satir.kaya === 6 && SINIR.satirSayisi === 9;
  const bozuk = [];
  for (const s of SETLER) for (const c of CESITLER) for (let b = 0; b < 16; b++) {
    const id = sinirId(s, b, c);
    const z = sinirCoz(id);
    if (id !== (SINIR.satir[s] + c) * 16 + b || !z || z.set !== s || z.bit !== b || z.cesit !== c) bozuk.push(`${s}/${b}/${c}`);
  }
  const disari = [sinirCoz(-1), sinirCoz(144), sinirCoz(1.5)].every((z) => z === null);
  ok('1.0 duzen: SINIR sabitleri, sinirId formulu, sinirCoz gidis-donus, aralik disi null', sabit && bozuk.length === 0 && disari,
    `bozuk: ${bozuk.slice(0, 5).join(', ') || '-'}; aralik disi null: ${disari}`);
  ok('1.0b engel turleri (ucu de duvar: isigi tam keser) ve karo adi', SINIR_ENGEL.orman === 'duvar' && SINIR_ENGEL.ucurum === 'duvar' && SINIR_ENGEL.kaya === 'duvar'
    && sinirTuru('orman') === 'sinir_orman' && sinirTuru('kaya') === 'sinir_kaya');
}

if (!pngVar || !tsjVar) {
  ok('diskte sinir_zemin.png ve .tsj var', false, `png: ${pngVar}, tsj: ${tsjVar} - npm run gen:sinir`);
  console.log(`\n${pass}/${pass + fail} gecti`);
  process.exit(1);
}

/* --- 1.1 tsj alanlari ---------------------------------------------------------- */
ok('1.1 tsj alanlari: ad, 16x48 karo, 16 sutun, 144 karo, 256x432 resim, yuzey yok', tsj.name === 'sinir_zemin'
  && tsj.tilewidth === 16 && tsj.tileheight === 48 && tsj.columns === 16 && tsj.tilecount === 144
  && tsj.imagewidth === 256 && tsj.imageheight === 432 && tsj.image === 'sinir_zemin.png'
  && png.width === 256 && png.height === 432
  && Array.isArray(tsj.properties) && tsj.properties.some((p) => p.name === 'yuzey' && p.value === false),
`${tsj.name} ${tsj.tilewidth}x${tsj.tileheight} ${tsj.columns} sutun, ${tsj.tilecount} karo, resim ${png.width}x${png.height}`);

/* --- 1.2 Wang setleri ---------------------------------------------------------- */
{
  const ws = tsj.wangsets || [];
  const ad = ws.map((w) => w.name).join();
  const bicim = ws.length === 3 && ws.every((w) => w.type === 'corner' && w.wangtiles.length === 45);
  const beklenen = (bit) => [0, bit & 2 ? 1 : 0, 0, bit & 8 ? 1 : 0, 0, bit & 4 ? 1 : 0, 0, bit & 1 ? 1 : 0];
  const bozuk = [];
  for (const w of ws) for (const c of CESITLER) for (const b of GECIS_BITLERI) {
    const id = sinirId(w.name, b, c);
    const wt = w.wangtiles.find((t) => t.tileid === id);
    if (!wt || wt.wangid.join() !== beklenen(b).join()) bozuk.push(`${w.name}/${b}/${c}`);
  }
  ok('1.2 Wang: orman,ucurum,kaya sirasinda, corner, 45 wangtile; wangid kose biti bicimi', ad === 'orman,ucurum,kaya' && bicim && bozuk.length === 0,
    `setler: ${ad}; bozuk: ${bozuk.slice(0, 5).join(', ') || '-'}`);
}

/* --- 1.3 karo adlari ve ic karo olasiligi -------------------------------------- */
{
  const tip = new Map((tsj.tiles || []).map((t) => [t.id, t]));
  const yanlis = herKaro(SETLER, GECIS_BITLERI, (id, s) => tip.get(id)?.type === sinirTuru(s));
  const olasiliksiz = herKaro(SETLER, [15], (id) => typeof tip.get(id)?.probability === 'number' && tip.get(id).probability > 0);
  ok('1.3 her gecis karosunun type alani sinir_<set>', yanlis.length === 0, `yanlis: ${yanlis.slice(0, 5).join(', ') || '-'}`);
  ok('1.3b ic karonun (bit 15) uc cesidinde Tiled olasiligi', olasiliksiz.length === 0, `eksik: ${olasiliksiz.join(', ') || '-'}`);
}

/* --- 1.4 bos karo --------------------------------------------------------------- */
{
  const dolu = herKaro(SETLER, [0], (id) => say(id, 0, 48, DOLU) === 0);
  ok('1.4 bit 0 karolari tamamen saydam', dolu.length === 0, `dolu: ${dolu.join(', ') || '-'}`);
}

/* --- 1.5 ic karo ---------------------------------------------------------------- */
{
  const delik = herKaro(SETLER, [15], (id) => say(id, 32, 48, (a) => !OPAK(a)) === 0);
  const tasan = herKaro(SETLER, [15], (id) => say(id, 0, 32, DOLU) === 0);
  ok('1.5 bit 15: kendi hucresi (y 32..47) tamamen opak, tasma alani saydam', delik.length === 0 && tasan.length === 0,
    `delikli: ${delik.join(', ') || '-'}; tasan: ${tasan.join(', ') || '-'}`);
}

/* --- 1.6 kuzeyi yuksek kenar tasar ---------------------------------------------- */
{
  const ucurum = CESITLER.map((c) => enUstOpak(sinirId('ucurum', 3, c)));
  const orman = CESITLER.map((c) => enUstOpak(sinirId('orman', 3, c)));
  ok('1.6 bit 3: ucurum yuzu y <= 20 (~2 karo), orman agac tepesi y <= 8 (2-3 karo)', ucurum.every((y) => y <= 20) && orman.every((y) => y <= 8),
    `ucurum en ust: ${ucurum.join('/')}, orman en ust: ${orman.join('/')}`);
}

/* --- 1.7 guneyi yuksek kenar tasmaz --------------------------------------------- */
{
  const tasan = herKaro(SETLER, [12], (id) => say(id, 0, 32, DOLU) === 0);
  ok('1.7 bit 12: her sette tasma alani tamamen saydam', tasan.length === 0, `tasan: ${tasan.join(', ') || '-'}`);
}

/* --- 1.8 kaya yigininin yuksekligi yok ------------------------------------------ */
{
  const yuksek = herKaro(['kaya'], Array.from({ length: 16 }, (_, i) => i), (id) => say(id, 0, 24, DOLU) === 0);
  ok('1.8 kaya: hicbir karoda y < 24 piksel yok', yuksek.length === 0, `yuksek: ${yuksek.slice(0, 6).join(', ') || '-'}`);
}

/* --- 1.8b ucurum yan profili ---------------------------------------------------- */
{
  // Dogu/bati kenari (bit 10 duzluk doguda, bit 5 duzluk batida): kendi hucresinin HER satirinda
  // cim tarafinda en az 4 piksellik tas serit (ince cizgi degil, duvar okunsun)
  const TASLAR = new Set(TAS.map((h) => h.toLowerCase()));
  const renk = (id, x, y) => {
    const sx = (id % 16) * 16, sy = Math.floor(id / 16) * 48, i = ((sy + y) * png.width + sx + x) * 4;
    return png.rgba[i + 3] === 255 ? '#' + [0, 1, 2].map((k) => png.rgba[i + k].toString(16).padStart(2, '0')).join('') : '';
  };
  const ince = [];
  for (const b of [10, 5]) for (const c of CESITLER) {
    const id = sinirId('ucurum', b, c);
    let en = 99;
    for (let y = 32; y < 48; y++) { let n = 0; for (let x = 0; x < 16; x++) if (TASLAR.has(renk(id, x, y))) n++; en = Math.min(en, n); }
    if (en < 4) ince.push(`bit ${b}/${c}: en ince satır ${en} px`);
  }
  ok('1.8b ucurum dogu/bati yan profili her satirda en az 4 px tas', ince.length === 0, ince.join(', ') || 'tamam');
}

/* --- 1.9 belirlenimci ve diskteki dosyayla ayni --------------------------------- */
{
  const r1 = sinirResmi(), r2 = sinirResmi();
  const b1 = Buffer.from(encodePNG(r1.w, r1.h, r1.d)), b2 = Buffer.from(encodePNG(r2.w, r2.h, r2.d));
  const disk = fs.readFileSync(abs(PNG_REL));
  const tsjAyni = JSON.stringify(sinirTsj(r1)) === JSON.stringify(tsj);
  ok('1.9 uretim belirlenimci; PNG ve TSJ diskteki dosyalarla ayni', b1.equals(b2) && b1.equals(disk) && tsjAyni,
    `iki uretim ayni: ${b1.equals(b2)}, PNG disk: ${b1.equals(disk)}, TSJ disk: ${tsjAyni} - degistiyse npm run gen:sinir:force`);
}

/* --- 1.10 M paneli rengi -------------------------------------------------------- */
{
  const renksiz = SETLER.map(sinirTuru).filter((ad) => tileColor(ad) === TILE_COLOR_UNKNOWN);
  ok('1.10 tileColor sinir_orman / sinir_ucurum / sinir_kaya tanimli', renksiz.length === 0, `renksiz: ${renksiz.join(', ') || '-'}`);
}

/* --- 1.11 rastgelelik yok ------------------------------------------------------- */
{
  const dosyalar = ['tools/dunya/sinir.js', 'tools/dunya/sinirDuzen.js', 'tools/gen-sinir-zemin.js'];
  const kirli = dosyalar.filter((f) => !fs.existsSync(abs(f)) || fs.readFileSync(abs(f), 'utf8').includes('Math.random'));
  ok('1.11 cizim ve uretec dosyalarinda Math.random yok', kirli.length === 0, `kirli ya da eksik: ${kirli.join(', ') || '-'}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
