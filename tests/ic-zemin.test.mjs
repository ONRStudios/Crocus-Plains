/**
 * IC MEKAN ZEMIN SETI - ahsap ve tas zemin, duvar yuzu, duvar kenarlari.
 * Sunucu gerekmez; uretilmis assets/tilesets/ic_zemin.* okunur. Duzen (hangi karo
 * hangi satir/sutunda) tools/dunya/icDuzen.js'ten; sayilar burada tekrarlanmaz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { IC, IC_OLASILIK, KENAR_YONLERI, icZeminId, icDuvarId, icKenarId } from '../tools/dunya/icDuzen.js';
import { TILE_COLORS } from '../shared/tiles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const PNG = 'assets/tilesets/ic_zemin.png';
const TSJ = 'assets/tilesets/ic_zemin.tsj';
const ts = oku(TSJ);
const png = (() => { const d = decodePNG(fs.readFileSync(abs(PNG))); return { w: d.width, h: d.height, rgba: d.rgba }; })();

const karo = (id) => ts.tiles.find((t) => t.id === id);
const tipi = (id) => karo(id)?.type;
const tsjOzellik = (ad) => (ts.properties || []).find((p) => p.name === ad)?.value;
/** Karonun 256 pikselinin alfa degerleri. */
const alfalar = (id) => {
  const sx = (id % ts.columns) * 16, sy = Math.floor(id / ts.columns) * 16, out = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) out.push(png.rgba[((sy + y) * png.w + sx + x) * 4 + 3]);
  return out;
};
const tamDolu = (id) => alfalar(id).every((a) => a === 255);
const saydamVar = (id) => alfalar(id).some((a) => a === 0);
const opakVar = (id) => alfalar(id).some((a) => a === 255);

const cesitler = [...Array(IC.cesit).keys()];
const ZEMINLER = ['ahsap', 'tas'].flatMap((tur) => cesitler.map((c) => icZeminId(tur, c)));
const DUVARLAR = ['ahsap', 'tas'].flatMap((tur) => cesitler.map((c) => icDuvarId(tur, c)));
const KENARLAR = KENAR_YONLERI.map((yon) => icKenarId(yon));

ok('9.1 karo tipleri duzene uygun', tipi(icZeminId('ahsap', 0)) === 'ahsap' && tipi(icZeminId('tas', 3)) === 'tas'
  && tipi(icDuvarId('tas', 1)) === 'duvar_tas' && tipi(icKenarId('sagUst')) === 'duvar_kenar'
  && ZEMINLER.every((id, i) => tipi(id) === (i < IC.cesit ? 'ahsap' : 'tas'))
  && DUVARLAR.every((id, i) => tipi(id) === (i < IC.cesit ? 'duvar_ahsap' : 'duvar_tas'))
  && KENARLAR.every((id) => tipi(id) === 'duvar_kenar'));
ok('9.2 zemin ve duvar yuzu karolari tam dolu', [...ZEMINLER, ...DUVARLAR].every(tamDolu),
  [...ZEMINLER, ...DUVARLAR].filter((id) => !tamDolu(id)).join(', '));
ok('9.3 kenar karolarinda saydam kisim var (alttaki zemin gorunur)', KENARLAR.length === 7
  && KENARLAR.every((id) => saydamVar(id) && opakVar(id)));
ok('9.4 her yeni ad panel rengine sahip', ['ahsap', 'tas', 'duvar_ahsap', 'duvar_tas', 'duvar_kenar'].every((a) => TILE_COLORS[a]));
ok('9.5 tileset yuzey=false', tsjOzellik('yuzey') === false
  && ts.properties.some((p) => p.name === 'yuzey' && p.type === 'bool'));

// --- ek kontroller: tsj bicimi, cesit olasiliklari, --force korumasi ---
ok('9.6 tsj bicimi: 16 sutun, 16 px, resim olcusu; zemin cesitleri cim gibi olasilikli', ts.columns === 16 && IC.sutun === 16
  && ts.tilewidth === 16 && ts.tileheight === 16 && png.w === 16 * 16 && png.h === IC.satirSayisi * 16
  && ts.tilecount === 16 * IC.satirSayisi && ts.image === 'ic_zemin.png'
  && ['ahsap', 'tas'].every((tur) => cesitler.map((c) => karo(icZeminId(tur, c)).probability).join() === IC_OLASILIK.join()));
const dosyalar = [PNG, TSJ];
const mtimeOnce = dosyalar.map((r) => fs.statSync(abs(r)).mtimeMs);
const cikti = execSync('node tools/gen-ic-zemin.js', { cwd: ROOT, encoding: 'utf8' });
ok('9.7 --force olmadan yazmaz', cikti.includes('atlandi') && dosyalar.every((r, i) => fs.statSync(abs(r)).mtimeMs === mtimeOnce[i]));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
