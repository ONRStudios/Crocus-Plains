/**
 * KARAKTER KATMANLARI - tools/dunya/karakterSeti.js tablosundaki her katman (diskteki PNG).
 * Sunucu gerekmez. Test tablodan yurur: sonraki gorevler tabloya satir ve buraya test ekler.
 *
 *   - her katman diskte, 128x128 ve ureticinin cizimiyle ayni (eskimis PNG yok)
 *   - duran kareler (0, 2) ve adim kareleri (1, 3) birebir ayni (mesale alevi haric)
 *   - ten ve sac figur kutusunda (uzun sac 1 px pay); ten ciplak (K3: yalniz deri + INK)
 *   - kisa sac kafada, uzun sac omuza iner; sac her yonde `s` bolgesini tamamen orter
 *   - karakter golgesi PNG; oyunda oyuncu/NPC golgesi ve etiket yuksekligi
 *   - giysiler: gomlek t/T/o (eller acik), pantolon w/p, cizme a bolgesini orter; kafaya
 *     piksel koymaz; uc gomlek ayni bicim (alfa maskesi), farkli renk
 *   - elde tutulanlar: kabza elde (tutma noktasi bos, ustu ve alti opak); aletler ana elde,
 *     mesale yan elde; kilic capraz ve kafaya girmez; uzak eldeki mesale siluetle kirpilir
 *     ama alevi her hucrede gorunur
 *   - zirh ve basliklar: uc kademe ayni maske + K6 paleti; migfer s'yi ve tepe anahatini
 *     orter (en fazla 2 px yukari, yuz acik); eldiven e, dizlik p (bel acik), cizme a (bacak
 *     acik); yelek t/T, gogusluk t/T + omuz; sapka/kep sacin ustune oturur (en fazla 3 px
 *     yukari, sacin tepesini orter, altinda sac gorunur); items.json'da 19 esyanin K7 adi
 *   - yeni tutulanlar, kalkan, kova, sirt, muska: items.json'da 33 esyanin dosyasi (yuzuk yok);
 *     sirt cantasi asagi bakista yalniz kayis, yukari bakista sirti orter ve sacin altinda;
 *     uzak eldeki kalkan/kova yan bakista siluetle kirpilir; asa/yay hucre icinde, kabza elde;
 *     muska yukari bakista bos; tam takim bileskesinde deri gorunmez
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePNG } from '../tools/png.js';
import { KARAKTER_KATMANLARI, TEN_PALETI } from '../tools/dunya/karakterSeti.js';
import { FIGUR_BOY, HUCRE, YONLER, KAFA_SATIRI, hucreFiguru, bolgePikselleri, siluet } from '../tools/dunya/karakter/iskelet.js';
import { SKIN_TONES, HAIR_STYLES, resolveLayers } from '../shared/paperdoll.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const KARE = 4, SAYFA = HUCRE * KARE;
const INK = '#2a1f24';
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Diskteki katman: { w, h, rgba } ya da null. */
const yuklu = new Map();
function katmanPng(dosya) {
  if (!yuklu.has(dosya)) {
    const yol = abs(`assets/sprites/characters/${dosya}.png`);
    yuklu.set(dosya, fs.existsSync(yol) ? (() => { const p = decodePNG(fs.readFileSync(yol)); return { w: p.width, h: p.height, rgba: p.rgba }; })() : null);
  }
  return yuklu.get(dosya);
}
/** Sayfadaki (satir: yon, sutun: kare) hucrenin hucre uzayi pikseli [r,g,b,a]. */
const hucrePiksel = (p, satir, kare, x, y) => {
  const i = ((satir * HUCRE + y) * p.w + kare * HUCRE + x) * 4;
  return [p.rgba[i], p.rgba[i + 1], p.rgba[i + 2], p.rgba[i + 3]];
};
/** Hucrenin opak pikselleri: [{x, y, c}] (hucre uzayi). */
function opaklar(p, satir, kare) {
  const out = [];
  for (let y = 0; y < HUCRE; y++) for (let x = 0; x < HUCRE; x++) {
    const c = hucrePiksel(p, satir, kare, x, y);
    if (c[3]) out.push({ x, y, c });
  }
  return out;
}
const hucreEsit = (p, satir, k1, k2) => {
  for (let y = 0; y < HUCRE; y++) for (let x = 0; x < HUCRE; x++) {
    const a = hucrePiksel(p, satir, k1, x, y), b = hucrePiksel(p, satir, k2, x, y);
    if (a.some((v, i) => v !== b[i])) return false;
  }
  return true;
};
const herHucre = (fn) => YONLER.forEach((yon, satir) => { for (let kare = 0; kare < KARE; kare++) fn(yon, satir, kare); });

const tur = (t) => KARAKTER_KATMANLARI.filter((k) => k.tur === t);
const tenler = tur('ten'), saclar = tur('sac');

/* --- 2.1 diskte ve 128x128 ---------------------------------------------------- */
{
  const hatalar = [];
  for (const k of KARAKTER_KATMANLARI) {
    const p = katmanPng(k.dosya);
    if (!p) { hatalar.push(`${k.dosya} diskte yok`); continue; }
    if (p.w !== SAYFA || p.h !== SAYFA) { hatalar.push(`${k.dosya} ${p.w}x${p.h}`); continue; }
    const t = k.ciz();
    if (t.w !== p.w || t.h !== p.h || !t.d.every((v, i) => v === p.rgba[i])) hatalar.push(`${k.dosya} diskteki PNG cizimden farkli (npm run gen:karakter:force)`);
  }
  ok('2.1 tablodaki her katman diskte ve 128x128', KARAKTER_KATMANLARI.length > 0 && hatalar.length === 0,
    hatalar.length ? hatalar.join('; ') : `${KARAKTER_KATMANLARI.length} katman, diskteki PNG cizimle ayni`);
}

/* --- 2.2 / 2.3 duran ve adim kareleri --------------------------------------------- */
{
  const duran = [], adim = [];
  for (const k of KARAKTER_KATMANLARI) {
    const p = katmanPng(k.dosya);
    if (!p || p.w !== SAYFA || p.h !== SAYFA) continue;
    YONLER.forEach((yon, satir) => {
      if (!hucreEsit(p, satir, 0, 2)) duran.push(`${k.dosya}/${yon}`);
      if (k.dosya !== 'held_torch' && !hucreEsit(p, satir, 1, 3)) adim.push(`${k.dosya}/${yon}`);
    });
  }
  ok('2.2 her katmanda her satirda kare 0 ve kare 2 birebir ayni', KARAKTER_KATMANLARI.length > 0 && duran.length === 0, duran.join(', '));
  ok('2.3 kare 1 ve 3 ayni (held_torch haric)', KARAKTER_KATMANLARI.length > 0 && adim.length === 0, adim.join(', '));
}

/* --- 2.4 figur kutusu ----------------------------------------------------------------- */
{
  const hatalar = [];
  for (const k of [...tenler, ...saclar]) {
    const p = katmanPng(k.dosya);
    if (!p) continue;
    herHucre((yon, satir, kare) => {
      const disarida = opaklar(p, satir, kare).filter(({ x }) => x < 7 || x > 24);
      if (disarida.length) hatalar.push(`${k.dosya}/${yon}/${kare} x ${disarida.map((q) => q.x).join(',')}`);
    });
  }
  ok('2.4 ten ve sac katmanlarinin her hucrede pikselleri sutun 7..24 icinde (figur 8..23, uzun sac 1 px pay)',
    tenler.length + saclar.length > 0 && hatalar.length === 0, hatalar.slice(0, 4).join('; '));
}

/* --- 2.5 ten: boy ve gozler --------------------------------------------------------------- */
{
  const hatalar = [];
  const gozler = bolgePikselleri('asagi', 'acik', 'g');
  for (const k of tenler) {
    const p = katmanPng(k.dosya);
    if (!p) { hatalar.push(`${k.dosya} yok`); continue; }
    const ust = Math.min(...opaklar(p, 0, 0).map((q) => q.y));
    if (ust !== HUCRE - 20) hatalar.push(`${k.dosya} en ust opak satir ${ust}`);
    const yanlis = gozler.filter(([x, y]) => { const c = hucrePiksel(p, 0, 0, x, y); return c[3] !== 255 || rgbHex(c) !== INK; });
    if (yanlis.length) hatalar.push(`${k.dosya} goz ${yanlis.map((q) => q.join(',')).join(' ')} INK degil`);
  }
  const gozSutun = new Set(gozler.map(([x]) => x)).size;
  ok('2.5 ten: asagi kare 0 en ust opak satir 32 - 20 = 12 ve iki goz pikseli INK',
    tenler.length === SKIN_TONES.length && gozSutun === 2 && hatalar.length === 0,
    hatalar.length ? hatalar.join('; ') : `${tenler.length} ten, ${gozSutun} goz`);
}

/* --- 2.6 ten: dokuz ton, ciplak (K3) --------------------------------------------------- */
{
  const hatalar = [];
  const adlar = tenler.map((k) => k.dosya), beklenen = SKIN_TONES.map((t) => t.id);
  if (adlar.join() !== beklenen.join()) hatalar.push(`tablo ${adlar.join(',') || 'bos'} != SKIN_TONES ${beklenen.join(',')}`);
  const [dx, dy] = bolgePikselleri('asagi', 'acik', 'd')[0];
  const dRenkleri = [];
  for (const k of tenler) {
    const p = katmanPng(k.dosya), ton = TEN_PALETI[k.dosya];
    if (!p || !ton) { hatalar.push(`${k.dosya} PNG ya da palet yok`); continue; }
    const d = rgbHex(hucrePiksel(p, 0, 0, dx, dy));
    dRenkleri.push(d);
    if (d !== ton.d) hatalar.push(`${k.dosya} d ${d} != ${ton.d}`);
    // K3 ciplak: yalniz deri, deri golgesi, yanak ve anahat (ic giysi yok)
    const izinli = new Set([ton.d, ton.D, ton.y, INK]);
    const yabanci = new Set();
    herHucre((yon, satir, kare) => opaklar(p, satir, kare).forEach(({ c }) => { if (c[3] !== 255 || !izinli.has(rgbHex(c))) yabanci.add(rgbHex(c)); }));
    if (yabanci.size) hatalar.push(`${k.dosya} deri disi renk ${[...yabanci].join(',')}`);
  }
  const farkli = new Set(dRenkleri).size === dRenkleri.length;
  ok('2.6 ten: dokuz tonun d rengi birbirinden farkli; liste SKIN_TONES ile ayni',
    tenler.length === 9 && farkli && hatalar.length === 0,
    hatalar.length ? hatalar.join('; ') : `${dRenkleri.join(' ')}; yalniz deri tonlari + INK`);
}

/* --- 2.7 sac: kisa kafada, uzun omuza ------------------------------------------------------ */
{
  const hatalar = [];
  const adlar = saclar.map((k) => k.dosya), beklenen = HAIR_STYLES.map((h) => h.id);
  if (adlar.join() !== beklenen.join()) hatalar.push(`tablo ${adlar.join(',') || 'bos'} != HAIR_STYLES ${beklenen.join(',')}`);
  const omuz = hucreFiguru('asagi', 0).y0 + KAFA_SATIRI;   // ilk govde satiri (24)
  let uzunAlt = null;
  for (const k of saclar) {
    const p = katmanPng(k.dosya);
    if (!p) { hatalar.push(`${k.dosya} yok`); continue; }
    if (k.dosya.startsWith('hair_short_')) {
      // Kontrolor karari 3: adim karesinde (1, 3) kafa 1 px asagida -> y <= 24
      herHucre((yon, satir, kare) => {
        const alt = Math.max(-1, ...opaklar(p, satir, kare).map((q) => q.y));
        if (alt > 23 + (kare % 2)) hatalar.push(`${k.dosya}/${yon}/${kare} y ${alt}`);
      });
    } else if (k.dosya.startsWith('hair_long_')) {
      uzunAlt = Math.max(-1, ...opaklar(p, 0, 0).map((q) => q.y));
      if (uzunAlt < omuz) hatalar.push(`${k.dosya} asagi bakista en alt y ${uzunAlt} < omuz ${omuz}`);
    }
  }
  ok('2.7 sac: kisa saclarin pikselleri kafa satirlarinda (hucre y <= 23); uzun sac asagi bakista omuza iner',
    saclar.length === 3 && hatalar.length === 0, hatalar.length ? hatalar.join('; ') : `uzun sac y ${uzunAlt}'e iner (omuz ${omuz})`);
}

/* --- 2.8 sac `s` bolgesini orter (ten + sac bileskesi) --------------------------------- */
{
  const hatalar = [];
  let sinanan = 0;
  for (const s of saclar) {
    const sp = katmanPng(s.dosya);
    if (!sp) continue;
    for (const t of tenler) {
      const tp = katmanPng(t.dosya), ton = TEN_PALETI[t.dosya];
      if (!tp || !ton) continue;
      const deri = new Set([ton.d, ton.D, ton.y]);
      herHucre((yon, satir, kare) => {
        const kalan = bolgePikselleri(yon, kare % 2 ? 'kapali' : 'acik', 's').filter(([x, y]) => {
          // ustteki sac altindaki teni alfa ile orter
          const a = hucrePiksel(tp, satir, kare, x, y), b = hucrePiksel(sp, satir, kare, x, y), al = b[3] / 255;
          const c = a.slice(0, 3).map((v, i) => Math.round(v * (1 - al) + b[i] * al));
          return deri.has(rgbHex(c));
        });
        sinanan++;
        if (kalan.length) hatalar.push(`${s.dosya}+${t.dosya}/${yon}/${kare}: ${kalan.length} deri pikseli`);
      });
    }
  }
  ok('2.8 sac + ten bileskesinde yukari bakista `s` bolgesinde hic deri rengi kalmaz',
    saclar.length === 3 && tenler.length === 9 && hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `${sinanan} hucre (yukari ve diger butun yonler)`);
}

/* --- 2.9 golge PNG -------------------------------------------------------------------------- */
{
  const yol = abs('assets/sprites/dunya/karakter_golge.png');
  let kosul = false, ayrinti = 'dosya yok';
  if (fs.existsSync(yol)) {
    const g = decodePNG(fs.readFileSync(yol));
    const a = (x, y) => (x < 0 || y < 0 || x >= g.width || y >= g.height ? 0 : g.rgba[(y * g.width + x) * 4 + 3]);
    let dolu = 0, dama = 0, enFazla = 0;
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) {
      if (!a(x, y)) continue;
      enFazla = Math.max(enFazla, a(x, y));
      if (a(x - 1, y) && a(x + 1, y)) dolu++;          // dolu govde
      else if (!a(x - 1, y) && !a(x + 1, y)) dama++;   // dama kenar (yanlari bos)
    }
    kosul = g.width === 16 && g.height === 4 && dolu > 0 && dama > 0 && enFazla <= 90;
    ayrinti = `${g.width}x${g.height}, ${dolu} dolu, ${dama} dama, en fazla alfa ${enFazla}`;
  }
  ok('2.9 golge PNG 16x4, hem dolu hem dama piksel var, alfa <= 90', kosul, ayrinti);
}

/* --- 2.10 oyunda golge ve etiket (kaynak metni) ------------------------------------------- */
/** Bir metodun/fonksiyonun govdesi (adi satir basinda). */
function govde(metin, ad) {
  const m = new RegExp(`^[ \\t]*(?:export\\s+)?(?:function\\s+)?${ad}\\(`, 'm').exec(metin);
  if (!m) return '';
  let i = m.index + m[0].length, derin = 1;
  while (i < metin.length && derin > 0) { if (metin[i] === '(') derin++; else if (metin[i] === ')') derin--; i++; }
  let d = 0;
  for (let j = metin.indexOf('{', i); j >= 0 && j < metin.length; j++) {
    if (metin[j] === '{') d++;
    else if (metin[j] === '}' && --d === 0) return metin.slice(m.index, j + 1);
  }
  return '';
}
{
  const oku = (rel) => fs.readFileSync(abs(rel), 'utf8');
  const R = oku('client/js/render/renderer.js'), S = oku('client/js/render/sprites.js'), A = oku('client/js/assets.js');
  const hatalar = [];
  // golge: oyuncu/NPC dali, leke (piksel elips / fillRect) cizilmeden once PNG cizip doner
  const g = govde(R, '_drawShadow');
  const dal = g.search(/ENTITY\.PLAYER[^\n]*ENTITY\.NPC|ENTITY\.NPC[^\n]*ENTITY\.PLAYER/);
  const leke = g.search(/_pikselElips\(|fillRect/);
  const dalMetni = dal < 0 ? '' : g.slice(dal, g.indexOf('return', dal) + 6);
  if (!g) hatalar.push('_drawShadow yok');
  else if (dal < 0) hatalar.push('_drawShadow icinde oyuncu/NPC dali yok');
  else {
    if (!(leke < 0 || dal < leke)) hatalar.push('oyuncu/NPC dali lekeden sonra');
    if (!/KARAKTER_GOLGE|karakter_golge/.test(dalMetni)) hatalar.push('oyuncu/NPC dalinda karakter_golge cizimi yok');
    if (/fillRect|_pikselElips/.test(dalMetni)) hatalar.push('oyuncu/NPC dalinda fillRect/leke var');
  }
  if (!/export const KARAKTER_GOLGE = 'dunya\/karakter_golge\.png'/.test(A)) hatalar.push('assets.js KARAKTER_GOLGE tanimi yok');
  if (!govde(A, 'buildImageManifest').includes('KARAKTER_GOLGE')) hatalar.push('buildImageManifest golge PNG\'sini yuklemiyor');
  // etiket: yuksekligi _cizimTepesi verir, oyuncu/NPC icin KARAKTER_TEPE
  if (!/export const KARAKTER_TEPE = 23\b/.test(S)) hatalar.push('sprites.js KARAKTER_TEPE = 23 yok');
  if (!/import\s*\{[^}]*\bKARAKTER_TEPE\b[^}]*\}\s*from '\.\/sprites\.js'/.test(R)) hatalar.push('renderer KARAKTER_TEPE almiyor');
  if (!/ENTITY\.(PLAYER|NPC)[^\n;]*KARAKTER_TEPE/.test(govde(R, '_cizimTepesi'))) hatalar.push('_cizimTepesi oyuncu/NPC icin KARAKTER_TEPE vermiyor');
  if (!govde(R, '_drawLabels').includes('this._cizimTepesi(e)')) hatalar.push('_drawLabels yuksekligi _cizimTepesi ile bulmuyor');
  ok('2.10 renderer oyuncu/NPC golgesinde fillRect yok, karakter_golge cizimi var; etiket KARAKTER_TEPE ile',
    hatalar.length === 0, hatalar.join('; '));
}

/* --- 3.x giysiler: gomlek, pantolon, cizme -------------------------------------------- */
const giysiler = tur('giysi');
const GIYSI_ADLARI = ['shirt_linen', 'shirt_red', 'shirt_blue', 'pants_wool', 'pants_leather', 'boots_leather'];
const gomlekler = giysiler.filter((k) => k.dosya.startsWith('shirt_'));
const pantolonlar = giysiler.filter((k) => k.dosya.startsWith('pants_'));
const cizmeler = giysiler.filter((k) => k.dosya.startsWith('boots_'));
const pozu = (kare) => (kare % 2 ? 'kapali' : 'acik');
/** Katmanin her hucresinde verilen bolgelerin kosula uymayan pikselleri ("dosya/yon/kare: x,y ..."). */
function bolgeDenetle(k, harfler, kosul) {
  const p = katmanPng(k.dosya), hatalar = [];
  if (!p) return [`${k.dosya} yok`];
  herHucre((yon, satir, kare) => {
    const yanlis = bolgePikselleri(yon, pozu(kare), harfler).filter(([x, y]) => !kosul(hucrePiksel(p, satir, kare, x, y)));
    if (yanlis.length) hatalar.push(`${k.dosya}/${yon}/${kare}: ${yanlis.map((q) => q.join(',')).join(' ')}`);
  });
  return hatalar;
}
const tamOpak = (c) => c[3] === 255, bos = (c) => c[3] === 0;
/** Figurde verilen bolgelere 4-komsu anahat (k) pikselleri, hucre uzayinda [x, y]. */
function komsuAnahat(fig, harfler) {
  const h = (x, y) => (fig.satirlar[y] || '')[x] || '.';
  const cikti = [];
  fig.satirlar.forEach((s, gy) => [...s].forEach((c, gx) => {
    if (c === 'k' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => harfler.includes(h(gx + dx, gy + dy)))) cikti.push([fig.x0 + gx, fig.y0 + gy]);
  }));
  return cikti;
}

{
  const hatalar = gomlekler.length === 3 ? [] : [`tabloda ${gomlekler.length}/3 gomlek`];
  for (const k of gomlekler) {
    hatalar.push(...bolgeDenetle(k, 'tTo', tamOpak).map((h) => `ortulmeyen ${h}`));
    hatalar.push(...bolgeDenetle(k, 'e', bos).map((h) => `el ortulmus ${h}`));   // uzun kol bilege kadar, el tende kalir
    const p = katmanPng(k.dosya);
    if (p) herHucre((yon, satir, kare) => {
      const yanlis = komsuAnahat(hucreFiguru(yon, kare), 'tTo').filter(([x, y]) => { const c = hucrePiksel(p, satir, kare, x, y); return c[3] !== 255 || rgbHex(c) !== INK; });
      if (yanlis.length) hatalar.push(`anahat ${k.dosya}/${yon}/${kare}: ${yanlis.map((q) => q.join(',')).join(' ')}`);
    });
  }
  ok('3.1 gomlek her hucrede tenin t/T/o piksellerinin hepsini ortuyor', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `${gomlekler.length} gomlek x 16 hucre; eller acik, kenar anahati INK`);
}

{
  const hatalar = pantolonlar.length === 2 && cizmeler.length === 1 ? [] : [`tabloda ${pantolonlar.length}/2 pantolon, ${cizmeler.length}/1 cizme`];
  for (const k of pantolonlar) hatalar.push(...bolgeDenetle(k, 'wp', tamOpak));
  for (const k of cizmeler) hatalar.push(...bolgeDenetle(k, 'a', tamOpak));
  ok('3.2 pantolon w/p, cizme a bolgesini tamamen ortuyor', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `${pantolonlar.length} pantolon, ${cizmeler.length} cizme x 16 hucre`);
}

{
  const hatalar = [];
  const adlar = giysiler.map((k) => k.dosya);
  if (adlar.join() !== GIYSI_ADLARI.join()) hatalar.push(`tablo ${adlar.join(',') || 'bos'} != ${GIYSI_ADLARI.join(',')}`);
  for (const k of giysiler) hatalar.push(...bolgeDenetle(k, 'sdDygm', bos));
  ok('3.3 giysiler kafa bolgesine piksel koymuyor', hatalar.length === 0, hatalar.slice(0, 4).join('; '));
}

{
  const hatalar = [];
  const sayfalar = gomlekler.map((k) => katmanPng(k.dosya));
  if (sayfalar.length !== 3 || sayfalar.some((p) => !p)) hatalar.push(`${sayfalar.filter(Boolean).length}/3 gomlek diskte`);
  else {
    for (let i = 1; i < 3; i++) {
      const a = sayfalar[0].rgba, b = sayfalar[i].rgba;
      let fark = 0;
      for (let j = 3; j < a.length; j += 4) if (a[j] !== b[j]) fark++;
      if (fark) hatalar.push(`${gomlekler[i].dosya} alfa maskesi ${gomlekler[0].dosya}'den ${fark} pikselde farkli`);
    }
    const [tx, ty] = bolgePikselleri('asagi', 'acik', 't')[0];
    const ana = sayfalar.map((p) => rgbHex(hucrePiksel(p, 0, 0, tx, ty)));
    if (new Set(ana).size !== 3) hatalar.push(`ana renkler ayni: ${ana.join(' ')}`);
  }
  ok('3.4 uc gomlegin alfa maskesi ayni, renkleri farkli', hatalar.length === 0, hatalar.join('; '));
}

/* --- 4.x elde tutulanlar: balta, kazma, capa, kilic, mesale ---------------------------- */
const tutulanlar = tur('tutulan');
const TUTULAN_ADLARI = ['held_axe', 'held_pickaxe', 'held_hoe', 'held_sword', 'held_torch',
  'held_rod', 'held_knife', 'held_hammer', 'held_bow', 'held_staff_apprentice', 'held_staff_birch',
  'off_shield_wood', 'off_shield_iron', 'off_bucket'];
const YAN_YONLER = ['sol', 'sag'];
/* El items.json'daki yuvadan: mainhand -> elAna, offhand -> elYan (ayni PNG'yi kullanan
 * butun esyalar ayni yuvada olmali, yoksa null). */
const ESYALAR = JSON.parse(fs.readFileSync(abs('data/items.json'), 'utf8')).items;
function tutulanEli(dosya) {
  const yuvalar = [...new Set(ESYALAR.filter((e) => e.paperdoll === dosya).map((e) => e.equip))];
  return yuvalar.length === 1 ? ({ mainhand: 'elAna', offhand: 'elYan' })[yuvalar[0]] || null : null;
}
/** Kabza elde: tutma noktasi bos (alttaki el gorunur), hemen ustu ve alti tam opak (sap). */
const kabzaElde = (p, satir, kare, [x, y]) => bos(hucrePiksel(p, satir, kare, x, y))
  && tamOpak(hucrePiksel(p, satir, kare, x, y - 1)) && tamOpak(hucrePiksel(p, satir, kare, x, y + 1));
const tutulan = (dosya) => tutulanlar.find((k) => k.dosya === dosya);

{
  const hatalar = [];
  const adlar = tutulanlar.map((k) => k.dosya);
  if (adlar.join() !== TUTULAN_ADLARI.join()) hatalar.push(`tablo ${adlar.join(',') || 'bos'} != ${TUTULAN_ADLARI.join(',')}`);
  let sinanan = 0;
  for (const k of tutulanlar) {
    const p = katmanPng(k.dosya), el = tutulanEli(k.dosya);
    if (!p || !el) { hatalar.push(`${k.dosya} ${p ? 'eli belirsiz (items.json)' : 'yok'}`); continue; }
    herHucre((yon, satir, kare) => {
      // Kontrolor karari 2: yan bakista uzak eldeki esya siluetle kirpilir (4.4, 4.5)
      if (el === 'elYan' && YAN_YONLER.includes(yon)) return;
      sinanan++;
      if (!kabzaElde(p, satir, kare, hucreFiguru(yon, kare).capa[el])) hatalar.push(`${k.dosya}/${yon}/${kare} ${el}`);
    });
  }
  ok('4.1 her alet hucresinde tutma noktasi bos, ustu ve alti opak (kabza elde)', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `${sinanan} hucre (mesale yan bakista haric)`);
}

{
  const k = tutulan('held_sword'), p = k && katmanPng(k.dosya), hatalar = [];
  if (!p) hatalar.push(`held_sword ${k ? 'diskte yok' : 'tabloda yok'}`);
  else {
    hatalar.push(...bolgeDenetle(k, 'sdDygm', bos).map((h) => `kafada ${h}`));
    herHucre((yon, satir, kare) => {
      const o = opaklar(p, satir, kare), [hx] = hucreFiguru(yon, kare).capa.elAna;
      const sutun = new Set(o.map((q) => q.x)).size;
      const uc = o.reduce((a, q) => (q.y < a.y ? q : a), { y: HUCRE });   // en ust piksel: kilicin ucu
      if (sutun < 3) hatalar.push(`${yon}/${kare} ${sutun} sutun`);
      if (!(Math.abs(uc.x - hx) >= 2)) hatalar.push(`${yon}/${kare} uc x ${uc.x}, el x ${hx} (dik)`);
    });
  }
  ok('4.2 kilic hicbir hucrede kafa bolgesine (s,d,D,y,g,m) girmiyor ve capraz (en az 3 farkli sutun, ucu elden en az 2 sutun yanda)',
    hatalar.length === 0, hatalar.length ? hatalar.slice(0, 6).join('; ') : '16 hucre');
}

{
  const hatalar = [];
  const beklenen = Object.fromEntries(TUTULAN_ADLARI.map((d) => [d, d === 'held_torch' || d.startsWith('off_') ? 'elYan' : 'elAna']));
  for (const [dosya, el] of Object.entries(beklenen)) {
    if (tutulanEli(dosya) !== el) hatalar.push(`${dosya}: items.json yuvasi ${tutulanEli(dosya)} (beklenen ${el})`);
    const k = tutulan(dosya), p = k && katmanPng(dosya);
    if (!p) { hatalar.push(`${dosya} ${k ? 'diskte yok' : 'tabloda yok'}`); continue; }
    const obur = el === 'elAna' ? 'elYan' : 'elAna';
    // asagi ve yukari bakista iki el 11 px ayri: kabza beklenen elde, esya o elin tarafinda
    for (const yon of ['asagi', 'yukari']) {
      const satir = YONLER.indexOf(yon);
      for (let kare = 0; kare < KARE; kare++) {
        const fig = hucreFiguru(yon, kare), [bx] = fig.capa[el], [ox] = fig.capa[obur];
        const o = opaklar(p, satir, kare), ortaX = o.reduce((s, q) => s + q.x, 0) / (o.length || 1);
        if (!kabzaElde(p, satir, kare, fig.capa[el])) hatalar.push(`${dosya}/${yon}/${kare} kabza ${el}'da degil`);
        if (kabzaElde(p, satir, kare, fig.capa[obur])) hatalar.push(`${dosya}/${yon}/${kare} kabza ${obur}'da da`);
        if (!o.length || Math.abs(ortaX - bx) >= Math.abs(ortaX - ox)) hatalar.push(`${dosya}/${yon}/${kare} esya ${obur} tarafinda (orta x ${ortaX.toFixed(1)})`);
      }
    }
  }
  ok('4.3 aletler elAna, mesale elYan noktasinda (yeniler: held_ elAna, off_ elYan)', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `${Object.keys(beklenen).length} katman: items.json yuvalari ve asagi/yukari bakista kabza + taraf`);
}

{
  const k = tutulan('held_torch'), p = k && katmanPng(k.dosya), hatalar = [];
  let kalan = 0;
  if (!p) hatalar.push(`held_torch ${k ? 'diskte yok' : 'tabloda yok'}`);
  else {
    for (const yon of YAN_YONLER) {
      const satir = YONLER.indexOf(yon);
      for (let kare = 0; kare < KARE; kare++) {
        const m = siluet(yon, pozu(kare)), o = opaklar(p, satir, kare);
        const icerde = o.filter(({ x, y }) => m[y * HUCRE + x]);
        kalan += o.length;
        if (!o.length) hatalar.push(`${yon}/${kare} mesale hic gorunmuyor`);
        if (icerde.length) hatalar.push(`${yon}/${kare} siluet icinde ${icerde.map((q) => `${q.x},${q.y}`).join(' ')}`);
      }
    }
  }
  ok('4.4 yan bakista mesalenin siluet icindeki pikselleri kirpilmis', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `8 yan hucrede siluet disinda ${kalan} piksel kaldi`);
}

{
  /* Sicak renk: kirmizi baskin, mavi dusuk (alev sarisi/turuncusu; ahsap ve bakir disarida kalir). */
  const sicak = (c) => c[3] === 255 && c[0] >= 0xe0 && c[0] - c[2] >= 0x90;
  const k = tutulan('held_torch'), p = k && katmanPng(k.dosya), hatalar = [], sayilar = [];
  if (!p) hatalar.push(`held_torch ${k ? 'diskte yok' : 'tabloda yok'}`);
  else {
    herHucre((yon, satir, kare) => {
      const n = opaklar(p, satir, kare).filter(({ c }) => sicak(c)).length;
      sayilar.push(n);
      if (!n) hatalar.push(`${yon}/${kare} alev yok`);
    });
    YONLER.forEach((yon, satir) => { if (hucreEsit(p, satir, 1, 3)) hatalar.push(`${yon} kare 1 ve 3 ayni (alev oynamiyor)`); });
  }
  ok('4.5 mesale alevi (sicak renk) her 16 hucrede gorunur; kare 1 ve 3 farkli (alev oynar)', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `hucre basina ${Math.min(...sayilar)}..${Math.max(...sayilar)} sicak piksel`);
}

/* --- 4.6 yuz korumasi: yeni esya yuze piksel koyamaz ---------------------------------------- */
{
  // Yuz pikselleri iskeletten gelir (bolge harfleri d D y g m). Elde tutulan, yan el, sirt,
  // muska ve bas esyalarinin hicbiri bir hucrede yuze opak piksel koymamali. Bas esyalarindan
  // yalniz sapka ve kep (sacUstu) kapsanir: migfer saci ve kafayi bilerek orter (5.2), o yuzden
  // migfer ve sonraki tum "head_helm_*" katmanlari disarida kalir; yuzu cizen bir kask gelirse
  // buraya degil 5.2'ye yazilir.
  const YUZ = 'dDygm';
  const kapsam = KARAKTER_KATMANLARI.filter((k) => ['tutulan', 'sirt', 'boyun'].includes(k.tur)
    || (k.tur === 'zirh' && k.dosya.startsWith('head_') && !k.dosya.startsWith('head_helm_')));
  const hatalar = [];
  for (const k of kapsam) hatalar.push(...bolgeDenetle(k, YUZ, bos).map((h) => `yuzde ${h}`));
  ok('4.6 elde tutulan, sirt, muska, sapka ve kep hicbir hucrede yuz (d D y g m) pikseline dokunmuyor',
    kapsam.length >= 20 && hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `${kapsam.length} katman x 16 hucre`);
}

/* --- 5.x zirh ve basliklar ------------------------------------------------------------- */
const zirhlar = tur('zirh');
const zirh = (dosya) => zirhlar.find((k) => k.dosya === dosya);
/* K6 metal paletleri (koyudan aciga); son ton 1 px parlaklik. */
const K6 = {
  copper: ['#4a2a1c', '#8a4b2c', '#c0703f', '#e8a46a'],
  iron: ['#2b2d33', '#5a5e66', '#8a8f98', '#c2c6cc'],
  steel: ['#26303a', '#4f6272', '#8aa2b4', '#dde8f0'],
};
const KADEMELI = ['head_helm', 'chest_cuirass', 'hands_gauntlets', 'legs_greaves', 'feet_boots'];
/* K7: items.json esyasi -> paperdoll adi (19 esya). */
const ZIRH_ESYALARI = {
  hat_linen: 'head_hat_linen', cap_leather: 'head_cap_leather',
  helm_copper: 'head_helm_copper', helm_iron: 'head_helm_iron', helm_steel: 'head_helm_steel',
  vest_leather: 'chest_vest_leather',
  cuirass_copper: 'chest_cuirass_copper', cuirass_iron: 'chest_cuirass_iron', cuirass_steel: 'chest_cuirass_steel',
  gloves_leather: 'hands_gloves_leather',
  gauntlets_copper: 'hands_gauntlets_copper', gauntlets_iron: 'hands_gauntlets_iron', gauntlets_steel: 'hands_gauntlets_steel',
  greaves_copper: 'legs_greaves_copper', greaves_iron: 'legs_greaves_iron', greaves_steel: 'legs_greaves_steel',
  boots_copper: 'feet_boots_copper', boots_iron: 'feet_boots_iron', boots_steel: 'feet_boots_steel',
};
const SAPKALAR = ['head_hat_linen', 'head_cap_leather'];
const YUZ = 'dDyg';   // kafa bolgesinden yuz (sac yeri s haric)
const KAFA_HARFLERI = 'sdDygm';
/** Figurun en ust satiri (kafanin tepe anahati) hucre y'si. */
const tepeY = (fig) => fig.capa.tepe[1];

{
  const hatalar = [];
  for (const kalip of KADEMELI) {
    const katmanlar = Object.keys(K6).map((kademe) => ({ kademe, dosya: `${kalip}_${kademe}`, p: zirh(`${kalip}_${kademe}`) && katmanPng(`${kalip}_${kademe}`) }));
    const eksik = katmanlar.filter((k) => !k.p);
    if (eksik.length) { hatalar.push(`${eksik.map((k) => k.dosya).join(',')} tabloda/diskte yok`); continue; }
    for (const { dosya, p } of katmanlar.slice(1)) {
      let fark = 0;
      for (let j = 3; j < p.rgba.length; j += 4) if (p.rgba[j] !== katmanlar[0].p.rgba[j]) fark++;
      if (fark) hatalar.push(`${dosya} alfa maskesi ${katmanlar[0].dosya}'den ${fark} pikselde farkli`);
    }
    for (const { kademe, dosya, p } of katmanlar) {
      const izinli = new Set([INK, ...K6[kademe]]), kullanilan = new Set(), yabanci = new Set();
      herHucre((yon, satir, kare) => opaklar(p, satir, kare).forEach(({ c }) => {
        const r = rgbHex(c);
        if (c[3] !== 255 || !izinli.has(r)) yabanci.add(`${r}/${c[3]}`); else kullanilan.add(r);
      }));
      if (yabanci.size) hatalar.push(`${dosya} K6 ${kademe} disi renk ${[...yabanci].join(',')}`);
      // ana ton ve 1 px parlaklik (en acik ton) kullaniliyor
      for (const ton of K6[kademe].slice(2)) if (!kullanilan.has(ton)) hatalar.push(`${dosya} ${ton} tonunu kullanmiyor`);
    }
  }
  ok('5.1 her zirh kalibinin uc kademesinin alfa maskesi ayni, paletleri K6', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `${KADEMELI.length} kalip x 3 kademe; yalniz INK + K6 tonlari`);
}

{
  const hatalar = [];
  const migferler = Object.keys(K6).map((kademe) => `head_helm_${kademe}`);
  for (const dosya of migferler) {
    const k = zirh(dosya), p = k && katmanPng(dosya);
    if (!p) { hatalar.push(`${dosya} ${k ? 'diskte yok' : 'tabloda yok'}`); continue; }
    hatalar.push(...bolgeDenetle(k, 's', tamOpak).map((h) => `s ortulmuyor ${h}`));
    hatalar.push(...bolgeDenetle(k, YUZ, bos).map((h) => `yuz ortulmus ${h}`));
    herHucre((yon, satir, kare) => {
      const fig = hucreFiguru(yon, kare), ust = tepeY(fig);
      // kafanin ust anahati: tepe satirindaki anahat pikselleri
      const anahat = [...fig.satirlar[ust - fig.y0]].map((c, gx) => [fig.x0 + gx, ust, c]).filter(([, , c]) => c === 'k');
      const acik = anahat.filter(([x, y]) => !tamOpak(hucrePiksel(p, satir, kare, x, y)));
      if (acik.length) hatalar.push(`${dosya}/${yon}/${kare} tepe anahati ortulmuyor ${acik.map((q) => q.slice(0, 2).join(',')).join(' ')}`);
      const enUst = Math.min(HUCRE, ...opaklar(p, satir, kare).map((q) => q.y));
      if (enUst < ust - 2) hatalar.push(`${dosya}/${yon}/${kare} tepeden ${ust - enUst} px yukari (en fazla 2)`);
    });
  }
  ok('5.2 migfer her hucrede s bolgesini tamamen ortuyor', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `${migferler.length} migfer x 16 hucre; tepe anahati ortulu, en fazla 2 px yukari, yuz acik`);
}

{
  const hatalar = [];
  const kademeli = (kalip) => Object.keys(K6).map((kademe) => `${kalip}_${kademe}`);
  const denetim = [
    ...['hands_gloves_leather', ...kademeli('hands_gauntlets')].map((dosya) => ({ dosya, ortu: 'e' })),
    ...kademeli('legs_greaves').map((dosya) => ({ dosya, ortu: 'p' })),                   // bel: 5.7
    ...kademeli('feet_boots').map((dosya) => ({ dosya, ortu: 'a', acik: 'p' })),          // Ruling 7: bilek yok
  ];
  for (const { dosya, ortu, acik } of denetim) {
    const k = zirh(dosya);
    if (!k || !katmanPng(dosya)) { hatalar.push(`${dosya} ${k ? 'diskte yok' : 'tabloda yok'}`); continue; }
    hatalar.push(...bolgeDenetle(k, ortu, tamOpak).map((h) => `${ortu} ortulmuyor ${h}`));
    if (acik) hatalar.push(...bolgeDenetle(k, acik, bos).map((h) => `${acik} ortulmus ${h}`));
  }
  ok('5.3 eldiven e, dizlik p, cizme a bolgesini ortuyor', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `${denetim.length} katman x 16 hucre; cizme bacagi acik birakir`);
}

{
  const hatalar = [];
  const esyalar = Object.fromEntries(ESYALAR.map((e) => [e.id, e]));
  for (const [id, ad] of Object.entries(ZIRH_ESYALARI)) {
    const e = esyalar[id];
    if (!e) { hatalar.push(`${id} items.json'da yok`); continue; }
    if (e.paperdoll !== ad) { hatalar.push(`${id} paperdoll ${e.paperdoll} (beklenen ${ad})`); continue; }
    if (!fs.existsSync(abs(`assets/sprites/characters/${ad}.png`))) hatalar.push(`${ad}.png diskte yok`);
    if (zirh(ad)?.tur !== 'zirh') hatalar.push(`${ad} tabloda zirh turunde degil`);
  }
  // sacUstu yalniz sapka ve kepte; sunucu ve istemci ayni tanimi kullanir
  const sacUstu = ESYALAR.filter((e) => e.sacUstu !== undefined).map((e) => `${e.id}=${e.sacUstu}`).sort();
  if (sacUstu.join() !== 'cap_leather=true,hat_linen=true') hatalar.push(`sacUstu alanlari: ${sacUstu.join(',') || 'yok'}`);
  ok('5.4 items.json: 19 esyanin paperdoll dosyasi diskte', Object.keys(ZIRH_ESYALARI).length === 19 && hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : '19 esya, K7 adlari; sacUstu: hat_linen, cap_leather');
}

/* Ruling 10: gogus (gomlek, yelek, gogusluk) ve bacak (pantolon, dizlik) yuvasinda tek esya
 * olur, altina bir sey giyilemez: yuvanin her parcasi bolgesinin tamamini orter. */
const yuvaKatmanlari = (onekler) => KARAKTER_KATMANLARI.filter((k) => onekler.some((o) => k.dosya.startsWith(o)));
const gogusYuvasi = yuvaKatmanlari(['shirt_', 'chest_']), bacakYuvasi = yuvaKatmanlari(['pants_', 'legs_']);
{
  const hatalar = gogusYuvasi.length === 7 && bacakYuvasi.length === 5 ? [] : [`tabloda ${gogusYuvasi.length}/7 gogus, ${bacakYuvasi.length}/5 bacak katmani`];
  for (const k of gogusYuvasi) {
    hatalar.push(...bolgeDenetle(k, 'tTo', tamOpak).map((h) => `t/T/o ortulmuyor ${h}`));
    hatalar.push(...bolgeDenetle(k, 'e' + KAFA_HARFLERI, bos).map((h) => `el/kafa ortulmus ${h}`));
  }
  for (const k of bacakYuvasi) hatalar.push(...bolgeDenetle(k, 'wp', tamOpak).map((h) => `w/p ortulmuyor ${h}`));
  ok('5.7 gogus yuvasi (shirt_, chest_) t/T/o, bacak yuvasi (pants_, legs_) w/p bolgesinin tamamini ortuyor; eller ve kafa acik',
    hatalar.length === 0, hatalar.length ? hatalar.slice(0, 6).join('; ') : `${gogusYuvasi.length} gogus + ${bacakYuvasi.length} bacak katmani x 16 hucre`);
}

{
  /* Tam metal takim CIPLAK tende (altinda gomlek/pantolon yok): govde, kol, el, bel, bacak,
   * ayakta hic deri rengi kalmaz. Bileske oyunun sirasiyla: ten, bacak, ayak, gogus, el, bas. */
  const hatalar = [];
  let sinanan = 0;
  for (const kademe of Object.keys(K6)) {
    const takim = ['legs_greaves', 'feet_boots', 'chest_cuirass', 'hands_gauntlets', 'head_helm'].map((kalip) => katmanPng(`${kalip}_${kademe}`));
    if (takim.some((p) => !p)) { hatalar.push(`${kademe} takiminda eksik katman`); continue; }
    for (const t of tenler) {
      const tp = katmanPng(t.dosya), ton = TEN_PALETI[t.dosya];
      if (!tp || !ton) continue;
      const deri = new Set([ton.d, ton.D, ton.y]);
      herHucre((yon, satir, kare) => {
        const kalan = bolgePikselleri(yon, pozu(kare), 'tToewpa').filter(([x, y]) => {
          let c = hucrePiksel(tp, satir, kare, x, y).slice(0, 3);
          for (const p of takim) {
            const b = hucrePiksel(p, satir, kare, x, y), al = b[3] / 255;
            c = c.map((v, i) => Math.round(v * (1 - al) + b[i] * al));
          }
          return deri.has(rgbHex(c));
        });
        sinanan++;
        if (kalan.length) hatalar.push(`${kademe}+${t.dosya}/${yon}/${kare}: ${kalan.map((q) => q.join(',')).join(' ')}`);
      });
    }
  }
  ok('5.9 tam metal takim (migfer, gogusluk, zirhli eldiven, dizlik, cizme) ciplak tende: govde, kol, el, bel, bacak, ayakta deri yok',
    tenler.length === 9 && hatalar.length === 0, hatalar.length ? hatalar.slice(0, 4).join('; ') : `3 kademe x 9 ten x 16 hucre = ${sinanan}`);
}

{
  /* Sapka ve kep sacin USTUNE oturur: her sac bicimiyle tepeyi orter, altta sac gorunur. */
  const hatalar = [];
  let gorunenEnAz = Infinity;
  for (const dosya of SAPKALAR) {
    const k = zirh(dosya), p = k && katmanPng(dosya);
    if (!p) { hatalar.push(`${dosya} ${k ? 'diskte yok' : 'tabloda yok'}`); continue; }
    hatalar.push(...bolgeDenetle(k, YUZ, bos).map((h) => `yuz ortulmus ${h}`));
    herHucre((yon, satir, kare) => {
      const ust = tepeY(hucreFiguru(yon, kare));
      const enUst = Math.min(HUCRE, ...opaklar(p, satir, kare).map((q) => q.y));
      if (enUst < ust - 3) hatalar.push(`${dosya}/${yon}/${kare} tepeden ${ust - enUst} px yukari (en fazla 3)`);
      for (const s of saclar) {
        const sp = katmanPng(s.dosya);
        if (!sp) continue;
        const sacPik = opaklar(sp, satir, kare);
        // kafanin ust 4 satirindaki her sac pikseli sapkanin altinda
        const acik = sacPik.filter(({ x, y }) => y <= ust + 3 && !tamOpak(hucrePiksel(p, satir, kare, x, y)));
        if (acik.length) hatalar.push(`${dosya}+${s.dosya}/${yon}/${kare} tepede sac gorunuyor ${acik.map((q) => `${q.x},${q.y}`).join(' ')}`);
        const gorunen = sacPik.filter(({ x, y }) => !tamOpak(hucrePiksel(p, satir, kare, x, y))).length;
        gorunenEnAz = Math.min(gorunenEnAz, gorunen);
        if (!gorunen) hatalar.push(`${dosya}+${s.dosya}/${yon}/${kare} sac hic gorunmuyor`);
      }
    });
  }
  ok('5.8 sapka ve kep: tepeden en fazla 3 px yukari, her sacin ustunu orter, altinda sac gorunur, yuz acik',
    saclar.length === 3 && hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : `${SAPKALAR.length} baslik x 3 sac x 16 hucre; en az ${gorunenEnAz} sac pikseli gorunur`);
}

/* --- 6.x yeni tutulanlar, kalkan, kova, sadak, sirt, muska ------------------------------- */
/* K7: Task 6'nin 14 esyasi (yuzugun paperdoll'u yok: bu olcekte gorunmez). */
const YENI_ESYALAR = {
  rod_simple: 'held_rod', knife_copper: 'held_knife', hammer_stone: 'held_hammer', bow_simple: 'held_bow',
  staff_apprentice: 'held_staff_apprentice', staff_birch: 'held_staff_birch',
  arrow_wood: 'back_quiver_wood', arrow_iron: 'back_quiver_iron',
  shield_wood: 'off_shield_wood', shield_iron: 'off_shield_iron', bucket: 'off_bucket',
  pouch_small: 'back_pouch_small', backpack_leather: 'back_backpack_leather', amulet_herb: 'neck_amulet_herb',
};
const ESYA = Object.fromEntries(ESYALAR.map((e) => [e.id, e]));
/** Katman adinin tablo turu (K7 onekleri). */
const beklenenTur = (ad) => (ad.startsWith('back_') ? 'sirt' : ad.startsWith('neck_') ? 'boyun'
  : ad.startsWith('held_') || ad.startsWith('off_') ? 'tutulan' : 'zirh');
const katman = (dosya) => KARAKTER_KATMANLARI.find((k) => k.dosya === dosya);
/** Katmanlari alttan uste bindirir; hucrenin (x, y) pikseli [r, g, b] (alfa ile karisim). */
function bileske(katmanlar, satir, kare, x, y) {
  let c = [0, 0, 0];
  for (const p of katmanlar) {
    const b = hucrePiksel(p, satir, kare, x, y), al = b[3] / 255;
    c = c.map((v, i) => Math.round(v * (1 - al) + b[i] * al));
  }
  return c;
}

{
  const hatalar = [];
  const hepsi = { ...ZIRH_ESYALARI, ...YENI_ESYALAR };
  for (const [id, ad] of Object.entries(hepsi)) {
    const e = ESYA[id];
    if (!e) { hatalar.push(`${id} items.json'da yok`); continue; }
    if (e.paperdoll !== ad) { hatalar.push(`${id} paperdoll ${e.paperdoll} (beklenen ${ad})`); continue; }
    if (!fs.existsSync(abs(`assets/sprites/characters/${ad}.png`))) hatalar.push(`${ad}.png diskte yok`);
    if (katman(ad)?.tur !== beklenenTur(ad)) hatalar.push(`${ad} tabloda ${katman(ad)?.tur || 'yok'} (beklenen ${beklenenTur(ad)})`);
  }
  if (!ESYA.ring_copper || ESYA.ring_copper.paperdoll != null) hatalar.push(`ring_copper paperdoll ${ESYA.ring_copper?.paperdoll}`);
  ok('6.1 items.json: 33 esyanin hepsinin paperdoll dosyasi diskte, yuzukte paperdoll yok',
    Object.keys(hepsi).length === 33 && hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : '33 esya (19 zirh + 14 yeni), tablo turleri K7 onekleriyle; ring_copper cizilmez');
}

{
  /* Sirt cantasi asagi bakista govdenin arkasinda: yalniz kayislar gorunur; yukari bakista sirti orter. */
  const p = katmanPng('back_backpack_leather'), hatalar = [], asagi = [], yukari = [];
  if (!p) hatalar.push('back_backpack_leather yok');
  else for (let kare = 0; kare < KARE; kare++) {
    const say = (yon) => bolgePikselleri(yon, pozu(kare), 'tT').filter(([x, y]) => hucrePiksel(p, YONLER.indexOf(yon), kare, x, y)[3]).length;
    asagi.push(say('asagi')); yukari.push(say('yukari'));
    if (asagi[kare] > 6) hatalar.push(`asagi/${kare} govdede ${asagi[kare]} piksel`);
    if (yukari[kare] < 30) hatalar.push(`yukari/${kare} govdede ${yukari[kare]} piksel`);
  }
  ok('6.4 sirt cantasi asagi bakista govde (t/T) icine en fazla 6 piksel (kayis), yukari bakista en az 30 piksel',
    hatalar.length === 0, hatalar.length ? hatalar.join('; ') : `asagi ${asagi.join('/')}, yukari ${yukari.join('/')} piksel`);
}

{
  /* Kalkan ve kova yan elde: yan bakista uzak el (K2), esya siluetin arkasinda kalir. */
  const hatalar = [], gorunen = [];
  for (const dosya of ['off_shield_wood', 'off_shield_iron', 'off_bucket']) {
    const p = katmanPng(dosya);
    if (!p) { hatalar.push(`${dosya} yok`); continue; }
    for (const yon of YAN_YONLER) for (let kare = 0; kare < KARE; kare++) {
      const m = siluet(yon, pozu(kare)), o = opaklar(p, YONLER.indexOf(yon), kare);
      const icerde = o.filter(({ x, y }) => m[y * HUCRE + x]);
      gorunen.push(o.length);
      if (!o.length) hatalar.push(`${dosya}/${yon}/${kare} hic gorunmuyor`);
      if (icerde.length) hatalar.push(`${dosya}/${yon}/${kare} siluet icinde ${icerde.map((q) => `${q.x},${q.y}`).join(' ')}`);
    }
  }
  ok('6.5 kalkan yan bakista siluet icinde piksel birakmiyor', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `kalkanlar ve kova, 8 yan hucre; siluet disinda ${Math.min(...gorunen)}..${Math.max(...gorunen)} piksel`);
}

{
  /* Oyunun sirasiyla (resolveLayers): sac cantadan sonra cizilir, canta sacin altinda gorunur. */
  const a = { base: 'base_light', hair: 'hair_long_blonde' };
  const sira = resolveLayers(a, { back: ESYA.backpack_leather });
  const pngler = sira.map(katmanPng), cp = katmanPng('back_backpack_leather'), sp = katmanPng(a.hair);
  const hatalar = [], gorunen = [], ortusen = [];
  if (!cp || !sp || pngler.some((p) => !p)) hatalar.push(`diskte olmayan katman: ${[...sira, 'back_backpack_leather'].filter((d) => !katmanPng(d)).join(',')}`);
  else if (!sira.includes('back_backpack_leather') || !(sira.indexOf(a.hair) > sira.indexOf('back_backpack_leather'))) hatalar.push(`sira ${sira.join(' -> ')}`);
  else {
    const satir = YONLER.indexOf('yukari');
    for (let kare = 0; kare < KARE; kare++) {
      let g = 0, o = 0;
      for (let y = 0; y < HUCRE; y++) for (let x = 0; x < HUCRE; x++) {
        const c = hucrePiksel(cp, satir, kare, x, y), s = hucrePiksel(sp, satir, kare, x, y);
        if (!c[3]) continue;
        const b = rgbHex(bileske(pngler, satir, kare, x, y));
        if (!s[3] && b === rgbHex(c)) g++;   // canta gorunur
        if (s[3] === 255) { o++; if (b !== rgbHex(s)) hatalar.push(`yukari/${kare} ${x},${y} sacin altinda canta gorunuyor`); }
      }
      gorunen.push(g); ortusen.push(o);
      if (g < 12) hatalar.push(`yukari/${kare} cantanin ${g} pikseli gorunuyor`);
      if (!o) hatalar.push(`yukari/${kare} sac cantanin hicbir yerini ortmuyor`);
    }
  }
  ok('6.6 yukari bakis + uzun sac + canta bileskesinde canta gorunur ve sac cantanin ustunde', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `${sira.join(' -> ')}; gorunen ${gorunen.join('/')}, sacin altinda ${ortusen.join('/')} piksel`);
}

{
  /* Asalar ve yay: kabza elde; butun pikseller kabzaya bagli tek parca (komsu hucreden tasan
   * parca ayri kalirdi) ve hucre kenarina degmez. Yukari bakista esya govdenin onundedir ve
   * siluetle kirpilir (Kontrolor karari 8): baglanti govdenin ortdugu piksellerden de gecebilir.
   * Asa kafanin ustune cikar, iki asanin basi farkli; yay asagi/yukari bakista dikey. */
  const hatalar = [];
  const ust = {};
  for (const dosya of ['held_staff_apprentice', 'held_staff_birch', 'held_bow']) {
    const p = katmanPng(dosya);
    if (!p) { hatalar.push(`${dosya} yok`); continue; }
    herHucre((yon, satir, kare) => {
      const fig = hucreFiguru(yon, kare), [hx, hy] = fig.capa.elAna, o = opaklar(p, satir, kare);
      if (!kabzaElde(p, satir, kare, [hx, hy])) hatalar.push(`${dosya}/${yon}/${kare} kabza elde degil`);
      const kenar = o.filter(({ x, y }) => x < 1 || x > HUCRE - 2 || y < 1);
      if (kenar.length) hatalar.push(`${dosya}/${yon}/${kare} hucre kenarinda ${kenar.map((q) => `${q.x},${q.y}`).join(' ')}`);
      // kabzanin ustu ve altindan 8-komsu yayilma (tutma pikseli bos, iki yarisi ondan baslar)
      const dolu = new Set(o.map(({ x, y }) => y * HUCRE + x));
      const govde = yon === 'yukari' ? siluet(yon, pozu(kare)) : null;   // yukari: govdenin arkasi
      const gecilir = (i) => dolu.has(i) || (govde && govde[i]);
      const yigin = [[hx, hy - 1], [hx, hy + 1]].filter(([x, y]) => dolu.has(y * HUCRE + x));
      const bagli = new Set(yigin.map(([x, y]) => y * HUCRE + x));
      while (yigin.length) {
        const [x, y] = yigin.pop();
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, i = ny * HUCRE + nx;
          if (nx >= 0 && nx < HUCRE && ny >= 0 && ny < HUCRE && gecilir(i) && !bagli.has(i)) { bagli.add(i); yigin.push([nx, ny]); }
        }
      }
      const kopuk = [...dolu].filter((i) => !bagli.has(i)).length;
      if (kopuk) hatalar.push(`${dosya}/${yon}/${kare} ${kopuk} piksel kabzaya bagli degil`);
      const xs = o.map((q) => q.x), ys = o.map((q) => q.y);
      const en = Math.max(...xs) - Math.min(...xs) + 1, boy = Math.max(...ys) - Math.min(...ys) + 1;
      if (dosya === 'held_bow' && yon !== 'sol' && yon !== 'sag' && boy < 2 * en) hatalar.push(`yay ${yon}/${kare} dikey degil (${en}x${boy})`);
      if (dosya.startsWith('held_staff_') && yon === 'asagi' && !(Math.min(...ys) < fig.capa.tepe[1])) hatalar.push(`${dosya}/${kare} kafanin ustune cikmiyor`);
      if (dosya.startsWith('held_staff_') && yon === 'asagi' && kare === 0) {
        const tepe = Math.min(...ys);
        ust[dosya] = o.filter((q) => q.y < tepe + 5).map((q) => `${q.x},${q.y},${rgbHex(q.c)}`).sort().join(' ');
      }
    });
  }
  if (ust.held_staff_apprentice === ust.held_staff_birch) hatalar.push('iki asanin basi ayni');
  ok('6.7 asalar ve yay hucre disina tasmiyor, tutma noktasi bos', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 6).join('; ') : '3 katman x 16 hucre: kabza elde, tek parca, kenara degmez; asalar kafanin ustunde, baslari farkli; yay dikey');
}

{
  /* Muska boyun noktasinda 1-2 px, yalniz asagi ve yan bakista. */
  const p = katmanPng('neck_amulet_herb'), hatalar = [], sayilar = [];
  if (!p) hatalar.push('neck_amulet_herb yok');
  else herHucre((yon, satir, kare) => {
    const o = opaklar(p, satir, kare), [bx, by] = hucreFiguru(yon, kare).capa.boyun;
    if (yon === 'yukari') { if (o.length) hatalar.push(`yukari/${kare} ${o.length} piksel`); return; }
    sayilar.push(o.length);
    if (o.length < 1 || o.length > 2) hatalar.push(`${yon}/${kare} ${o.length} piksel (1-2 olmali)`);
    const uzak = o.filter(({ x, y }) => Math.max(Math.abs(x - bx), Math.abs(y - by)) > 1);
    if (uzak.length) hatalar.push(`${yon}/${kare} boyundan uzak ${uzak.map((q) => `${q.x},${q.y}`).join(' ')}`);
  });
  ok('6.8 muska yukari bakista bos', hatalar.length === 0,
    hatalar.length ? hatalar.slice(0, 4).join('; ') : `asagi ve yan bakista ${Math.min(...sayilar)}..${Math.max(...sayilar)} px boyun noktasinda`);
}

{
  /* Ruling 10: yuvada tek esya. Tam takim CIPLAK tende (oyunun sirasiyla, resolveLayers):
   * migfer, gogusluk, zirhli eldiven, dizlik, metal cizme, sirt cantasi, muska ve
   *   1) kalkan + kilic   2) sadak + yay.
   * Kalkan ve kilicin tutma pikseli bos: altindaki zirhli eldiven gorunur. */
  const hatalar = [];
  let sinanan = 0;
  for (const kademe of Object.keys(K6)) {
    const zirhTakimi = {
      head: ESYA[`helm_${kademe}`], chest: ESYA[`cuirass_${kademe}`], hands: ESYA[`gauntlets_${kademe}`],
      legs: ESYA[`greaves_${kademe}`], feet: ESYA[`boots_${kademe}`], back: ESYA.backpack_leather, neck: ESYA.amulet_herb,
    };
    const takimlar = [
      { ...zirhTakimi, offhand: kademe === 'copper' ? ESYA.shield_wood : ESYA.shield_iron, mainhand: ESYA[`sword_${kademe}`] },
      { ...zirhTakimi, offhand: kademe === 'copper' ? ESYA.arrow_wood : ESYA.arrow_iron, mainhand: ESYA.bow_simple },
    ];
    for (const takim of takimlar) for (const t of tenler) {
      const sira = resolveLayers({ base: t.dosya, hair: 'hair_long_blonde' }, takim), pngler = sira.map(katmanPng);
      // ten + 9 esya (migfer saci orter): her esyanin katmani cizilir
      if (sira.length !== 10) { hatalar.push(`${sira.join(' -> ')}: ${sira.length - 1}/9 esya katmani`); continue; }
      if (pngler.some((p) => !p)) { hatalar.push(`diskte olmayan katman: ${sira.filter((d, i) => !pngler[i]).join(',')}`); continue; }
      const ton = TEN_PALETI[t.dosya], deri = new Set([ton.d, ton.D, ton.y]);
      herHucre((yon, satir, kare) => {
        const kalan = bolgePikselleri(yon, pozu(kare), 'tToewpa').filter(([x, y]) => deri.has(rgbHex(bileske(pngler, satir, kare, x, y))));
        sinanan++;
        if (kalan.length) hatalar.push(`${sira.slice(1).join('+')}/${yon}/${kare}: ${kalan.map((q) => q.join(',')).join(' ')}`);
      });
    }
  }
  ok('6.9 tam takim bileskesi (migfer+gogusluk+eldiven+dizlik+cizme+canta+muska; kalkan+kilic, sadak+yay): her yonde t/T/o/w/p/a/e bolgelerinde deri rengi yok',
    tenler.length === 9 && hatalar.length === 0, hatalar.length ? hatalar.slice(0, 3).join('; ') : `3 kademe x 2 takim x 9 ten x 16 hucre = ${sinanan}`);
}

/* --- 7.x belge, gorsel surumu, tiklama kutusu ----------------------------------------------- */
{
  const oku = (rel) => fs.readFileSync(abs(rel), 'utf8');
  const L = fs.existsSync(abs('assets/sprites/characters/_LAYOUT.txt')) ? oku('assets/sprites/characters/_LAYOUT.txt') : '';
  const eksik = [];
  if (!/16x20|16 en x 20 boy/.test(L)) eksik.push('16x20 figur');
  if (!L.includes('base -> legs -> feet -> chest -> neck -> hands -> back -> head -> offhand -> mainhand')) eksik.push('LAYER_ORDER');
  if (!/back_/.test(L)) eksik.push('back_');
  if (!/sacUstu/.test(L)) eksik.push('sacUstu');
  if (!/yuva basina tek esya/i.test(L)) eksik.push('yuva basina tek esya');
  ok('7.1 _LAYOUT.txt 16x20 figuru, LAYER_ORDER sirasini, back_ ve sacUstu kurallarini anlatiyor', eksik.length === 0, eksik.join('; '));

  const C = oku('docs/CONTENT.md');
  const i = C.search(/^## 43\. Karakter katmanlari/m);
  const b = i < 0 ? '' : C.slice(i);
  ok('7.2 CONTENT.md 43. bolum var ve gen:karakter / karakter:katalog geciyor',
    i >= 0 && b.includes('gen:karakter') && b.includes('gen:karakter:force') && b.includes('karakter:katalog') && b.includes('sacUstu') && b.includes('back_'));

  const A = oku('client/js/assets.js');
  const surum = /const GORSEL_SURUMU = '([^']+)'/.exec(A)?.[1];
  const yukle = govde(A, 'loadImage');
  const sv = /^g(\d+)-(\d+)$/.exec(surum || '');
  ok('7.3 GORSEL_SURUMU g3-4 ya da sonrasi ve karakter adresleri surum eki aliyor',
    !!sv && (Number(sv[1]) > 3 || (Number(sv[1]) === 3 && Number(sv[2]) >= 4)) && /v=\$\{GORSEL_SURUMU\}/.test(yukle) && /img\.src\s*=/.test(yukle),
    `surum=${surum}`);

  const M = oku('client/js/main.js'), S = oku('client/js/render/sprites.js');
  const pick = govde(M, 'pickEntityAt');
  const boy = /export const KARAKTER_BOY = (\d+)\b/.exec(S)?.[1];
  ok('7.4 pickEntityAt oyuncu/NPC icin KARAKTER_BOY (= FIGUR_BOY) kullanir',
    /ENTITY\.(PLAYER|NPC)[^\n;]*KARAKTER_BOY/.test(pick) && Number(boy) === 20 && Number(boy) === FIGUR_BOY
      && /import\s*\{[^}]*\bKARAKTER_BOY\b[^}]*\}\s*from '\.\/render\/sprites\.js'/.test(M),
    `KARAKTER_BOY=${boy}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
