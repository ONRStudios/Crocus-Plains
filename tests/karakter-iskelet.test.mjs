/**
 * KARAKTER ISKELETI - tools/dunya/karakter/iskelet.js ve eski katmanlarin yedegi.
 * Sunucu gerekmez; PNG uretmez (1.11 uretec denetimini gecici bir kopya klasorde yapar).
 *
 *   - eski 23 katman + _LAYOUT.txt assets/eski/karakter-v1/ altinda
 *   - her yon/poz figuru 16x20 izgara, hucrenin alt-ortasinda; kafa 14 px
 *   - adim pozu (kapali) govdeyi 1 px indirir; sol bakis sag bakisin aynasi
 *   - ayaklar disari tasmaz; tutma noktalari figurun ustunde, eller `e`
 *   - asagi bakis onayli taslagin onden karakteriyle ayni bicim
 *   - yer tutucu uretec karakter dosyalarini ezmez; gen-karakter --force olmadan yazmaz
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { YONLER, figur, hucreFiguru, siluet, bolgePikselleri } from '../tools/dunya/karakter/iskelet.js';
import { atlanirMi } from '../tools/dunya/sahiplik.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const POZLAR = ['acik', 'kapali'];
const CAPALAR = ['elAna', 'elYan', 'tepe', 'boyun', 'sirt'];
const KAFA_SATIRI = 12, GOVDE_SATIRI = 6;            // taslak: 12 kafa + 6 govde + 2 bacak
const BACAK_SATIRI = KAFA_SATIRI + GOVDE_SATIRI;     // ilk bacak satiri (izgarada 18)
const herIkili = YONLER.flatMap((yon) => POZLAR.map((poz) => [yon, poz]));
const harf = (f, gx, gy) => (f.satirlar[gy] && f.satirlar[gy][gx]) || '.';
/** izgaradaki dolu pikseller: [{gx, gy, h}] */
const dolular = (f) => f.satirlar.flatMap((s, gy) => [...s].map((h, gx) => ({ gx, gy, h }))).filter((p) => p.h !== '.');
const ayna = (s) => [...s].reverse().join('');

/* --- 1.1 yedek -------------------------------------------------------------- */
const YEDEK = abs('assets/eski/karakter-v1');
const yedekPng = fs.existsSync(YEDEK)
  ? fs.readdirSync(YEDEK).filter((f) => f.endsWith('.png')).map((f) => {
    const d = decodePNG(fs.readFileSync(path.join(YEDEK, f)));
    return { ad: f, w: d.width, h: d.height };
  })
  : [];
const layoutVar = fs.existsSync(path.join(YEDEK, '_LAYOUT.txt'));
ok('1.1 yedek: 23 PNG + _LAYOUT.txt, eski PNGler 128x128',
  yedekPng.length === 23 && layoutVar && yedekPng.every((o) => o.w === 128 && o.h === 128),
  `${yedekPng.length} PNG, _LAYOUT ${layoutVar ? 'var' : 'yok'}`);

/* --- 1.2 olcu ve yer -------------------------------------------------------- */
// Figur kutusu (izgara) her yonde tam 16 en x 20 boy ve hucrede tam 8..23 x 12..31.
// Siluet bu kutunun icinde: asagi/yukari kutuya ortali ve simetrik (taslak: 14 px, kenar
// sutunlari bos), yan bakis en fazla 16 en; boy duruyorken tam 20 (12..31), adimda govde
// 1 px indigi icin 13..31; ayak her pozda 31. satirda.
{
  const hatalar = [], enler = {};
  for (const [yon, poz] of herIkili) {
    const f = figur(yon, poz);
    if (f.satirlar.length !== 20 || f.satirlar.some((s) => s.length !== 16)) { hatalar.push(`${yon}/${poz} izgara 16x20 degil`); continue; }
    if (f.x0 !== 8 || f.y0 !== 12) hatalar.push(`${yon}/${poz} kutu ${f.x0},${f.y0} (8,12 olmali)`);
    const p = dolular(f).map(({ gx, gy }) => [f.x0 + gx, f.y0 + gy]);
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), en = x1 - x0 + 1;
    enler[yon] = en;
    if (x0 < 8 || x1 > 23 || en > 16) hatalar.push(`${yon}/${poz} x ${x0}..${x1}`);
    if (yon === 'asagi' || yon === 'yukari') {
      const sil = siluet(yon, poz);
      if (x0 + x1 !== 31 || sil.some((v, i) => v !== sil[(i - (i % 32)) + 31 - (i % 32)])) hatalar.push(`${yon}/${poz} kutuya ortali ve simetrik degil`);
    }
    const ust = poz === 'acik' ? 12 : 13;              // adim pozunda govde 1 px asagi
    if (Math.min(...ys) !== ust || Math.max(...ys) !== 31) hatalar.push(`${yon}/${poz} y ${Math.min(...ys)}..${Math.max(...ys)}`);
  }
  ok('1.2 her yon/poz figuru 16 en, 20 boy, hucrede 8..23 x 12..31', hatalar.length === 0,
    hatalar.length ? hatalar.join('; ') : `siluet eni ${Object.entries(enler).map(([y, e]) => `${y} ${e}`).join(', ')}`);
}

/* --- 1.3 kafa genisligi ----------------------------------------------------- */
{
  const genislik = (s) => { const i = s.search(/[^.]/), j = s.length - 1 - ayna(s).search(/[^.]/); return i < 0 ? 0 : j - i + 1; };
  const olc = (yon, poz) => {
    const f = figur(yon, poz), bas = poz === 'acik' ? 0 : 1;
    return Math.max(...f.satirlar.slice(bas, bas + KAFA_SATIRI).map(genislik));
  };
  const olcu = ['asagi', 'yukari'].flatMap((yon) => POZLAR.map((poz) => olc(yon, poz)));
  ok('1.3 kafa anahat dahil 14 px (asagi ve yukari, kafanin en genis satiri)', olcu.every((g) => g === 14), olcu.join(','));
}

/* --- 1.4 adim pozu ---------------------------------------------------------- */
{
  const hatalar = [];
  for (const yon of YONLER) {
    const a = figur(yon, 'acik'), k = figur(yon, 'kapali');
    if (/[^.]/.test(k.satirlar[0])) hatalar.push(`${yon} kapali ust satir dolu`);
    for (let r = 0; r < BACAK_SATIRI - 1; r++) if (k.satirlar[r + 1] !== a.satirlar[r]) hatalar.push(`${yon} satir ${r}`);
    for (const c of CAPALAR) if (k.capa[c][0] !== a.capa[c][0] || k.capa[c][1] !== a.capa[c][1] + 1) hatalar.push(`${yon} ${c}`);
  }
  ok('1.4 kapali pozda bacak satirlari ustundeki her satir acik pozun 1 px asagisi', hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.5 ayna --------------------------------------------------------------- */
{
  const hatalar = [];
  for (const poz of POZLAR) {
    const sag = figur('sag', poz), sol = figur('sol', poz);
    if (sol.x0 !== 31 - (sag.x0 + 15) || sol.y0 !== sag.y0) hatalar.push(`${poz} x0,y0`);
    sag.satirlar.forEach((s, r) => { if (sol.satirlar[r] !== ayna(s)) hatalar.push(`${poz} satir ${r}`); });
    for (const c of CAPALAR) if (sol.capa[c][0] !== 31 - sag.capa[c][0] || sol.capa[c][1] !== sag.capa[c][1]) hatalar.push(`${poz} ${c}`);
  }
  ok('1.5 sol izgarasi sag izgarasinin aynasi, capalar da aynali', hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.6 ayaklar ------------------------------------------------------------ */
{
  const hatalar = [];
  for (const [yon, poz] of herIkili) {
    const f = figur(yon, poz), p = dolular(f);
    const bacakSutun = new Set(p.filter((q) => q.h === 'p').map((q) => q.gx));
    const ayak = p.filter((q) => q.h === 'a');
    if (!ayak.length) hatalar.push(`${yon}/${poz} ayak yok`);
    for (const { gx, gy } of ayak) {
      if (!'pwka'.includes(harf(f, gx, gy - 1))) hatalar.push(`${yon}/${poz} ${gx},${gy} ustu ${harf(f, gx, gy - 1)}`);
      if (!bacakSutun.has(gx)) hatalar.push(`${yon}/${poz} ${gx},${gy} bacak disinda`);
    }
  }
  ok('1.6 ayak pikseli disari tasmaz: her `a` pikselinin ustunde `p`/`w`/`k`/`a` var ve ayaklar bacak sutunlarinin disina cikmaz',
    hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.12 bacak fazi (kontrolor karari) -------------------------------------- */
// Yan bakista duruyor = bacaklar bitisik, adim = acik (profil); asagi/yukari bakista
// duruyor = bacaklar acik, adim = bitisik (taslak). Kume: satirdaki ardisik piksel dizisi.
{
  const kume = (s, desen) => (s.match(desen) || []).length;
  const PA = /[pa]+/g, A = /a+/g, DOLU = /[^.]+/g;
  const hatalar = [];
  for (const [yon, poz] of herIkili) {
    const bacak = figur(yon, poz).satirlar.slice(BACAK_SATIRI), ayak = bacak[bacak.length - 1];
    const yan = yon === 'sol' || yon === 'sag';
    let dogru;
    if (yan && poz === 'acik') dogru = bacak.every((s) => kume(s, PA) === 1) && kume(ayak, DOLU) === 1;
    else if (yan) dogru = kume(ayak, A) === 2 && kume(ayak, DOLU) === 2;
    else if (poz === 'acik') dogru = bacak.every((s) => kume(s, PA) === 2 && kume(s, DOLU) === 2);
    else dogru = kume(ayak, DOLU) === 1;
    if (!dogru) hatalar.push(`${yon}/${poz}: ${bacak.join(' / ')}`);
  }
  ok('1.12 bacak fazi: yan bakista duruyorken bacaklar bitisik, adimda iki ayri ayak; asagi/yukari bakista duruyorken iki ayri bacak, adimda bitisik',
    hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.7 capalar figurun ustunde -------------------------------------------- */
{
  const hatalar = [];
  for (const [yon, poz] of herIkili) {
    const f = figur(yon, poz), sil = siluet(yon, poz);
    if (Object.keys(f.capa).sort().join() !== [...CAPALAR].sort().join()) hatalar.push(`${yon}/${poz} capa adlari`);
    for (const c of CAPALAR) {
      const [x, y] = f.capa[c] || [-1, -1];
      if (!(x >= 0 && y >= 0 && x < 32 && y < 32) || sil[y * 32 + x] !== 1) hatalar.push(`${yon}/${poz} ${c} figur disinda`);
    }
    for (const c of ['elAna', 'elYan']) {
      const [x, y] = f.capa[c];
      if (harf(f, x - f.x0, y - f.y0) !== 'e') hatalar.push(`${yon}/${poz} ${c} el degil`);
    }
    // yardimcilar figurle tutarli (sonraki gorevler bunlara dayanir)
    if (!(sil instanceof Uint8Array) || sil.length !== 1024 || sil.reduce((s, v) => s + v, 0) !== dolular(f).length) hatalar.push(`${yon}/${poz} siluet`);
    if (!bolgePikselleri(yon, poz, 'e').some(([x, y]) => x === f.capa.elAna[0] && y === f.capa.elAna[1])) hatalar.push(`${yon}/${poz} bolgePikselleri`);
  }
  for (const yon of YONLER) for (let kare = 0; kare < 4; kare++) {
    if (JSON.stringify(hucreFiguru(yon, kare)) !== JSON.stringify(figur(yon, kare % 2 ? 'kapali' : 'acik'))) hatalar.push(`${yon}/${kare} hucreFiguru`);
  }
  ok('1.7 her yon/pozda bes capa da figurun icinde ya da kenarinda; elAna ve elYan `e` pikseli', hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.8 hangi el nerede ---------------------------------------------------- */
{
  const hatalar = [];
  for (const poz of POZLAR) {
    const a = figur('asagi', poz).capa, u = figur('yukari', poz).capa;
    if (!(a.elAna[0] < a.elYan[0])) hatalar.push(`asagi/${poz}`);
    if (!(u.elAna[0] > u.elYan[0])) hatalar.push(`yukari/${poz}`);
    for (const yon of ['sol', 'sag']) {
      const f = figur(yon, poz);
      // elin satirinda govde (t/T) iki yaninda da varsa el govdenin ONUNDE cizilmistir
      const onde = ([x, y]) => {
        const s = f.satirlar[y - f.y0], gx = x - f.x0;
        return /[tT]/.test(s.slice(0, gx)) && /[tT]/.test(s.slice(gx + 1));
      };
      if (!onde(f.capa.elAna)) hatalar.push(`${yon}/${poz} elAna govdenin onunde degil`);
      if (onde(f.capa.elYan)) hatalar.push(`${yon}/${poz} elYan da govdenin onunde (uzak el olmali)`);
    }
  }
  ok('1.8 asagi bakista elAna ekranin solunda, yukari bakista saginda; yan bakista elAna yakin (siluetin onunde)',
    hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.9 taslakla ayni bicim ------------------------------------------------ */
// Fikstur: docs/superpowers/specs/2026-12-04-dunya-taslak/kaynak/nesne.mjs (onayli taslak) birebir
const KAFA = [
  '....kkkk', '..kkHHhh', '.kHHhhhh', '.kHhhhhh', '.khhhhhh', '.khhhhhh',
  '.khhsshh', '.khsssss', '.kssesss', '.kssesss', '.kcsssss', '..ksssss',
];
const GOVDE_SOL = ['...ktttt', '..kTtttt', '.kTTtttt', '.kTttttt', '.ksktttt', '..kppppp'];
const BACAK_ACIK = ['...kppk.', '...kbbk.'];
const BACAK_KAPALI = ['....kppk', '....kbbk'];
const taslakAyna = (s) => s + [...s].reverse().join('');
function taslakFigur(bacak) {
  const satir = [...KAFA, ...GOVDE_SOL, ...bacak].map(taslakAyna);
  satir[10] = satir[10].slice(0, 7) + 'SS' + satir[10].slice(9);   // kucuk agiz
  return satir;
}
/** Taslak harfini iskelet bolgesine cevirir (r: taslak figurunun satiri). */
function taslakEsle(satirlar) {
  // kol sutunu: govdedeki elin (taslakta `s`) sutunu
  const kolSutun = new Set();
  for (let r = KAFA_SATIRI; r < BACAK_SATIRI; r++) [...satirlar[r]].forEach((h, x) => { if (h === 's') kolSutun.add(x); });
  return satirlar.map((s, r) => [...s].map((h, x) => {
    if (h === 'H' || h === 'h') return 's';
    if (h === 's') return r < KAFA_SATIRI ? 'd' : 'e';           // govdedeki ten = el
    if (h === 'S') return 'D';
    if (h === 'c') return 'y';
    if (h === 'e') return 'g';
    if (h === 'T') return kolSutun.has(x) ? 'o' : 'T';
    if (h === 'p') return r === BACAK_SATIRI - 1 ? 'w' : 'p';
    if (h === 'b') return 'a';
    return h;                                                     // t, k, .
  }).join(''));
}
/** Taslagin adim karesi: govde (18 satir) 1 px asagi, bacak (2 satir) yerinde ve ustune biner. */
function taslakAdim(satirlar) {
  const izgara = Array.from({ length: 20 }, () => [...'.'.repeat(16)]);
  satirlar.slice(0, BACAK_SATIRI).forEach((s, r) => [...s].forEach((h, x) => { if (h !== '.') izgara[r + 1][x] = h; }));
  satirlar.slice(BACAK_SATIRI).forEach((s, r) => [...s].forEach((h, x) => { if (h !== '.') izgara[BACAK_SATIRI + r][x] = h; }));
  return izgara.map((s) => s.join(''));
}
{
  const beklenenAcik = taslakEsle(taslakFigur(BACAK_ACIK));
  const beklenenKapali = taslakAdim(taslakEsle(taslakFigur(BACAK_KAPALI)));
  const fark = (bizim, taslak) => bizim.map((s, r) => (s === taslak[r] ? null : `${r}: ${s} != ${taslak[r]}`)).filter(Boolean);
  const farklar = [...fark(figur('asagi', 'acik').satirlar, beklenenAcik), ...fark(figur('asagi', 'kapali').satirlar, beklenenKapali)];
  ok('1.9 asagi bakis taslak onden karakterle ayni bicim (nesne.mjs KAFA/GOVDE_SOL/BACAK harf eslemesiyle)',
    farklar.length === 0, farklar.slice(0, 3).join(' | '));
}

/* --- 1.10 sahiplik ---------------------------------------------------------- */
ok('1.10 yer tutucu uretec karakter dosyalarini ezmez',
  atlanirMi('assets/sprites/characters/base_light.png', true, true) === 'sahipli'
  && atlanirMi('assets\\sprites\\characters\\_LAYOUT.txt', true, true) === 'sahipli'
  && atlanirMi('assets/sprites/characters/held_bow.png', false, true) === 'sahipli');

/* --- 1.11 uretec --force olmadan yazmaz (gecici kopya klasorde) -------------- */
{
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'karakter-iskelet-'));
  let gecti = false, ayrinti = '';
  try {
    const kopyala = (rel) => fs.cpSync(abs(rel), path.join(gecici, rel), { recursive: true });
    ['package.json', 'tools/gen-karakter.js', 'tools/png.js', 'tools/dunya', 'shared', 'assets/sprites/characters'].forEach(kopyala);
    // var olan golge dosyasi: depodaki ya da (henuz yoksa) yer tutucu bir dosya
    const golge = 'assets/sprites/dunya/karakter_golge.png';
    fs.mkdirSync(path.dirname(path.join(gecici, golge)), { recursive: true });
    if (fs.existsSync(abs(golge))) kopyala(golge); else fs.writeFileSync(path.join(gecici, golge), 'eski');
    const hedefler = [golge, ...fs.readdirSync(path.join(gecici, 'assets/sprites/characters')).map((f) => `assets/sprites/characters/${f}`)];
    const icerik = () => hedefler.map((rel) => fs.readFileSync(path.join(gecici, rel)).toString('base64')).join('|');
    const once = icerik();
    const cikti = execFileSync(process.execPath, ['tools/gen-karakter.js'], { cwd: gecici, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    gecti = cikti.includes('atlandi') && !cikti.includes('+ yazildi') && icerik() === once;
    ayrinti = cikti.trim().split('\n').pop();
  } catch (e) {
    ayrinti = String(e.stderr || e.message).trim().split('\n')[0];
  } finally {
    fs.rmSync(gecici, { recursive: true, force: true });
  }
  ok('1.11 gen-karakter --force olmadan var olan dosyaya yazmaz', gecti, ayrinti);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
