/**
 * CANAVAR CIZIMLERI - tools/dunya/canavarSeti.js tablosundaki her canavar (diskteki PNG'ler).
 * Sunucu gerekmez. Genel testler CANAVARLAR tablosunu dolasir: sonraki gorevler yalniz
 * tabloya satir ekler. 1.10 uretec denetimini gecici bir kopya klasorde yapar.
 *
 *   - dort Meadowbrook canavari mobs.json'da ayni sayfa ve les adiyla; tablo o sirada
 *   - sayfa 4 kare x 4 yon, hucre tanimdan (en domuz/koyun 24, balcik/karga 16)
 *   - sol satiri sag satirin aynasi (K2); kare kurali (K3); siki hucre (K1)
 *   - les siki ve ayakta durandan alcak (K4); golge yari saydam, K5 olcusu
 *   - diskteki dosyalar uretecin ciktisiyla bayt bayt ayni; spawn karosu PNG olcusunden
 *   - sahiplik: yer tutucu uretec canavar dosyalarini ezmez (K11); gen-canavar --force
 *     olmadan yazmaz
 *   - koyun (2.x): tabloda, sayfa eni 96, golge 16x4; kafasi acik renk (K6)
 *   - balcik (3.x): tabloda, sayfa eni 64, golge 12x3; govde yari saydam, anahat ve parlama
 *     opak (K7); ziplama kareleri (K3)
 *   - karga (4.x): tabloda, sayfa eni 64, golge 8x3; sekme kareleri 2 px yukarida (K3); sari
 *     gaga her satirda var; on ve arka gorunusu yok, o satirlar da yandan (kullanici karari)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { CANAVAR_ADLARI, canavarDosyalari } from '../tools/dunya/canavar/adlar.js';
import { CANAVARLAR, canavarIsleri } from '../tools/dunya/canavarSeti.js';
import { sahibi, atlanirMi } from '../tools/dunya/sahiplik.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/* Testin kendi beklentileri (tanimdan bagimsiz): hucre eni (K1) ve golge olcusu (K5). */
const EN = { pig: 24, sheep: 24, slime: 16, crow: 16 };
const GOLGE = { pig: [16, 4], sheep: [16, 4], slime: [12, 3], crow: [8, 3] };
const ZIPLAYAN = 'slime';                                // K3: dort karesi birbirinden farkli

const MOBS = 'assets/sprites/mobs';
const png = (rel) => decodePNG(fs.readFileSync(abs(rel)));
const alfa = (p, x, y) => p.rgba[(y * p.width + x) * 4 + 3];
const piksel = (p, x, y) => p.rgba.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4);
/** Sayfanin bir hucresi: { en, boy, dolu(x, y), px(x, y), anahtar } (satir = yon, kare = sutun). */
function hucre(p, en, boy, satir, kare) {
  const ox = kare * en, oy = satir * boy;
  const parca = [];
  for (let y = 0; y < boy; y++) parca.push(Buffer.from(p.rgba.subarray(((oy + y) * p.width + ox) * 4, ((oy + y) * p.width + ox + en) * 4)));
  return {
    dolu: (x, y) => alfa(p, ox + x, oy + y) > 0,
    px: (x, y) => piksel(p, ox + x, oy + y),
    anahtar: Buffer.concat(parca).toString('base64'),
  };
}
/** Dolu piksellerin satir araligi: { ust, alt } (bossa null). */
function satirAraligi(dolu, en, boy) {
  let ust = -1, alt = -1;
  for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) if (dolu(x, y)) { if (ust < 0) ust = y; alt = y; }
  return ust < 0 ? null : { ust, alt };
}
const sayfaOf = (c) => png(`${MOBS}/${c.ad}.png`);
const tabloAdlari = CANAVARLAR.map((c) => c.ad);

/* --- 1.1 adlar ve veri ------------------------------------------------------- */
{
  const mobs = Object.fromEntries(oku('data/mobs.json').mobs.map((m) => [m.id, m]));
  const hatalar = CANAVAR_ADLARI.filter((ad) => {
    const m = mobs[`mob_${ad}`];
    return !m || m.sheet !== `mobs/${ad}.png` || m.spriteDead !== `mobs/${ad}_dead.png`;
  });
  const sira = tabloAdlari.every((ad, i) => ad === CANAVAR_ADLARI[i]);
  ok('1.1 CANAVAR_ADLARI dort ad, mobs.json sheet/spriteDead ayni ad; tablo o sirada', CANAVAR_ADLARI.join() === 'pig,sheep,slime,crow'
    && hatalar.length === 0 && sira && tabloAdlari.length > 0,
  `tablo: ${tabloAdlari.join(', ')}${hatalar.length ? `; uyusmayan: ${hatalar.join(', ')}` : ''}`);
}

/* --- 1.2 sayfa olcusu -------------------------------------------------------- */
{
  const hatalar = [];
  for (const c of CANAVARLAR) {
    const p = sayfaOf(c), { en, boy } = c.hucre;
    if (en !== EN[c.ad]) hatalar.push(`${c.ad} hucre eni ${en}, ${EN[c.ad]} olmali`);
    if (p.width !== 4 * en || p.height !== 4 * boy) hatalar.push(`${c.ad} sayfa ${p.width}x${p.height}, ${4 * en}x${4 * boy} olmali`);
  }
  ok('1.2 sayfa PNG diskte 4*en x 4*boy; en domuz/koyun 24, balcik/karga 16', hatalar.length === 0,
    hatalar.join('; ') || CANAVARLAR.map((c) => `${c.ad} ${c.hucre.en}x${c.hucre.boy}`).join(', '));
}

/* --- 1.3 ayna ---------------------------------------------------------------- */
{
  const hatalar = [];
  for (const c of CANAVARLAR) {
    const p = sayfaOf(c), { en, boy } = c.hucre;
    for (let kare = 0; kare < 4; kare++) {
      const sol = hucre(p, en, boy, 1, kare), sag = hucre(p, en, boy, 2, kare);
      let ayni = true;
      for (let y = 0; y < boy && ayni; y++) for (let x = 0; x < en; x++) {
        if (Buffer.compare(Buffer.from(sol.px(x, y)), Buffer.from(sag.px(en - 1 - x, y))) !== 0) { ayni = false; break; }
      }
      if (!ayni) hatalar.push(`${c.ad} kare ${kare}`);
    }
  }
  ok('1.3 satir 1 (sol) her karede satir 2 (sag) hucresinin yatay aynasi', hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.4 sahiplik ------------------------------------------------------------ */
{
  const isler = canavarIsleri().map((i) => i.rel);
  const tumDosyalar = [...CANAVAR_ADLARI.flatMap((ad) => canavarDosyalari(ad).map((f) => `assets/sprites/${f}`)), `${MOBS}/_LAYOUT.txt`];
  const sahipsiz = [...isler, ...tumDosyalar].filter((rel) => sahibi(rel) !== 'gen:canavar');
  const dosyaAdi = canavarDosyalari('pig').join() === 'mobs/pig.png,mobs/pig_dead.png,mobs/pig_golge.png';
  ok('1.4a canavarIsleri ve dort canavarin dosyalari gen:canavar\'in; boar sahipsiz; yer tutucu uretec pig.png\'yi --force ile de ezmez',
    sahipsiz.length === 0 && dosyaAdi && isler.includes(`${MOBS}/_LAYOUT.txt`)
    && sahibi('assets/sprites/mobs/boar.png') === null && sahibi('assets\\sprites\\mobs\\_LAYOUT.txt') === 'gen:canavar'
    && atlanirMi('assets/sprites/mobs/pig.png', true, true) === 'sahipli',
  sahipsiz.join(', ') || `${isler.length} is`);

  // sahiplik modulu canavar tarafinda yalniz veri modulunu (adlar.js) okur; adlar.js hicbir sey import etmez
  const kaynak = fs.readFileSync(abs('tools/dunya/sahiplik.js'), 'utf8');
  const canavarImportlari = [...kaynak.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]).filter((y) => /canavar/i.test(y));
  const adlarImportsuz = !/^\s*import\b/m.test(fs.readFileSync(abs('tools/dunya/canavar/adlar.js'), 'utf8'));
  ok('1.4b sahiplik.js canavar tarafinda yalniz ./canavar/adlar.js import eder; adlar.js import icermez',
    canavarImportlari.join() === './canavar/adlar.js' && adlarImportsuz, canavarImportlari.join(', '));

  // K11: yer tutucu uretec dort canavari ve mobs/_LAYOUT.txt'yi artik cizmez; kapali harita canavarlari kalir
  const yerTutucu = fs.readFileSync(abs('tools/gen-placeholder-assets.js'), 'utf8');
  const kalan = ['pig', 'sheep', 'slime', 'crow'].filter((ad) => yerTutucu.includes(`genMob('${ad}'`));
  const kapali = ['boar', 'spitter', 'nightshade'].filter((ad) => !yerTutucu.includes(`genMob('${ad}'`));
  ok('1.4c yer tutucu uretecte domuz/koyun/balcik/karga cizimi ve mobs/_LAYOUT.txt yazimi yok; boar, spitter, nightshade var',
    kalan.length === 0 && kapali.length === 0 && !/save(Text)?\(\s*'assets\/sprites\/mobs\/_LAYOUT\.txt'/.test(yerTutucu),
    [...kalan.map((a) => `${a} hala var`), ...kapali.map((a) => `${a} silinmis`)].join(', '));
}

/* --- 1.5 kareler (K3) -------------------------------------------------------- */
{
  const hatalar = [];
  for (const c of CANAVARLAR) {
    const p = sayfaOf(c), { en, boy } = c.hucre;
    for (let satir = 0; satir < 4; satir++) {
      const k = [0, 1, 2, 3].map((kare) => hucre(p, en, boy, satir, kare).anahtar);
      if (c.ad === ZIPLAYAN) {
        if (new Set(k).size !== 4) hatalar.push(`${c.ad} satir ${satir}: dort kare birbirinden farkli degil`);
      } else {
        if (k[0] !== k[2]) hatalar.push(`${c.ad} satir ${satir}: kare 0 ve 2 farkli`);
        if (k[1] === k[0] || k[3] === k[0]) hatalar.push(`${c.ad} satir ${satir}: adim karesi duranla ayni`);
        if (k[1] === k[3]) hatalar.push(`${c.ad} satir ${satir}: kare 1 ve 3 ayni`);
      }
    }
  }
  ok('1.5 kareler: 0 ve 2 birebir ayni, 1 ve 3 duranla ve birbiriyle farkli (balcikta dort kare farkli)', hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.6 siki hucre (K1) ----------------------------------------------------- */
{
  const hatalar = [], ustler = [];
  for (const c of CANAVARLAR) {
    const p = sayfaOf(c), { en, boy } = c.hucre;
    let enUst = boy;
    for (let satir = 0; satir < 4; satir++) for (let kare = 0; kare < 4; kare++) {
      const h = hucre(p, en, boy, satir, kare), yer = `${c.ad} satir ${satir} kare ${kare}`;
      for (let x = 0; x < en; x++) if (h.dolu(x, 0)) { hatalar.push(`${yer}: satir 0 dolu`); break; }
      for (let y = 0; y < boy; y++) if (h.dolu(0, y) || h.dolu(en - 1, y)) { hatalar.push(`${yer}: kenar sutunu dolu`); break; }
      const a = satirAraligi(h.dolu, en, boy);
      if (!a) { hatalar.push(`${yer}: bos`); continue; }
      enUst = Math.min(enUst, a.ust);
      if (kare === 0 && a.alt !== boy - 1) hatalar.push(`${yer}: duran karenin alti ${a.alt}, ${boy - 1} olmali`);
    }
    ustler.push(`${c.ad} ${enUst}`);
    if (enUst !== 1 && enUst !== 2) hatalar.push(`${c.ad}: sayfanin en ust dolu satiri ${enUst}, 1 ya da 2 olmali`);
  }
  ok('1.6 her karede satir 0 ve kenar sutunlari bos; duran kare boy-1\'e basar; sayfanin en ust dolu satiri 1 ya da 2',
    hatalar.length === 0, hatalar.slice(0, 4).join('; ') || `en ust satir: ${ustler.join(', ')}`);
}

/* --- 1.7 les ve golge (K4, K5) ----------------------------------------------- */
{
  const hatalar = [], ozet = [];
  for (const c of CANAVARLAR) {
    const p = sayfaOf(c), { en, boy } = c.hucre;
    const duranBoy = Math.min(...[0, 1, 2, 3].map((satir) => {
      const a = satirAraligi(hucre(p, en, boy, satir, 0).dolu, en, boy);
      return a ? a.alt - a.ust + 1 : 0;
    }));
    const les = png(`${MOBS}/${c.ad}_dead.png`), w = les.width, h = les.height;
    const doluL = (x, y) => alfa(les, x, y) > 0;
    const satirDolu = (y) => [...Array(w).keys()].some((x) => doluL(x, y));
    const sutunDolu = (x) => [...Array(h).keys()].some((y) => doluL(x, y));
    if (!satirDolu(h - 1)) hatalar.push(`${c.ad} les alt satiri bos`);
    if (!satirDolu(0) || !sutunDolu(0) || !sutunDolu(w - 1)) hatalar.push(`${c.ad} les siki degil`);
    if (!(h < duranBoy)) hatalar.push(`${c.ad} les boyu ${h}, duran kare ${duranBoy} - alcak olmali`);

    const g = png(`${MOBS}/${c.ad}_golge.png`), [gw, gh] = GOLGE[c.ad];
    let dolu = 0, bos = 0, opak = 0;
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) {
      const a = alfa(g, x, y);
      if (a === 255) opak++;
      if (a > 0) dolu++; else bos++;
    }
    if (g.width !== gw || g.height !== gh) hatalar.push(`${c.ad} golge ${g.width}x${g.height}, ${gw}x${gh} olmali`);
    if (opak || !dolu || !bos) hatalar.push(`${c.ad} golge: ${opak} opak, ${dolu} dolu, ${bos} bos piksel`);
    ozet.push(`${c.ad} les ${w}x${h} (duran ${duranBoy}), golge ${g.width}x${g.height}`);
  }
  ok('1.7 les dolu, siki, alt satiri dolu ve duran kareden alcak; golge K5 olcusu, yari saydam, dolu ve bos pikselli',
    hatalar.length === 0, hatalar.join('; ') || ozet.join(', '));
}

/* --- 1.8 disk = uretec ------------------------------------------------------- */
{
  // PNG'ler cozulmus piksel ve olcuyle karsilastirilir (sikistirilmis bayt zlib surumune baglidir);
  // _LAYOUT.txt metin olarak.
  const ayni = (rel, disk, uretilen) => {
    if (!rel.endsWith('.png')) return disk.toString('utf8') === uretilen.toString('utf8');
    const a = decodePNG(disk), b = decodePNG(uretilen);
    return a.width === b.width && a.height === b.height && Buffer.from(a.rgba).equals(Buffer.from(b.rgba));
  };
  const farkli = canavarIsleri().filter(({ rel, uret }) => !fs.existsSync(abs(rel)) || !ayni(rel, fs.readFileSync(abs(rel)), uret()))
    .map((i) => i.rel);
  ok('1.8 diskteki her canavar dosyasi uretecin ciktisiyla ayni (PNG: cozulmus piksel ve olcu; _LAYOUT.txt: metin)', farkli.length === 0,
    farkli.length ? `eskimis ya da yok: ${farkli.join(', ')} (npm run gen:canavar:force)` : `${canavarIsleri().length} dosya`);
}

/* --- 1.9 spawn karosu -------------------------------------------------------- */
{
  const tiles = oku('assets/tilesets/meadow_spawn.tsj').tiles || [];
  const hatalar = [];
  for (const ad of CANAVAR_ADLARI) {
    const t = tiles.find((q) => q.type === `mob_${ad}`);
    if (!t) { hatalar.push(`mob_${ad} karosu yok`); continue; }
    const b = fs.readFileSync(abs(`${MOBS}/${ad}.png`)), W = b.readUInt32BE(16), H = b.readUInt32BE(20);
    if (t.image !== `../sprites/mobs/${ad}.png` || t.imagewidth !== W || t.imageheight !== H || t.width !== W / 4 || t.height !== H / 4) {
      hatalar.push(`mob_${ad}: karo ${t.imagewidth}x${t.imageheight} / ${t.width}x${t.height}, PNG ${W}x${H}`);
    }
  }
  ok('1.9 meadow_spawn.tsj canavar karolari PNG olcusunde, dikdortgen PNG/4 (npm run gen:spawn:force)', hatalar.length === 0, hatalar.join('; '));
}

/* --- 1.10 uretec --force olmadan yazmaz (gecici kopya klasorde) --------------- */
{
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'canavar-cizim-'));
  let gecti = false, ayrinti = '';
  try {
    const kopyala = (rel) => fs.cpSync(abs(rel), path.join(gecici, rel), { recursive: true });
    ['package.json', 'tools/gen-canavar.js', 'tools/png.js', 'tools/dunya', 'shared', MOBS].forEach(kopyala);
    // var olmayan hedef (or. henuz uretilmemis golge) yer tutucu bir dosyayla var sayilir
    const hedefler = canavarIsleri().map((i) => i.rel);
    for (const rel of hedefler) if (!fs.existsSync(path.join(gecici, rel))) fs.writeFileSync(path.join(gecici, rel), 'eski');
    const icerik = () => hedefler.map((rel) => fs.readFileSync(path.join(gecici, rel)).toString('base64')).join('|');
    const once = icerik();
    const cikti = execFileSync(process.execPath, ['tools/gen-canavar.js'], { cwd: gecici, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    gecti = cikti.includes('atlandi') && !cikti.includes('+ yazildi') && icerik() === once;
    ayrinti = cikti.trim().split('\n').filter((s) => s.trim()).slice(-2).join(' / ');
  } catch (e) {
    ayrinti = String(e.stderr || e.message).trim().split('\n')[0];
  } finally {
    fs.rmSync(gecici, { recursive: true, force: true });
  }
  ok('1.10 gen-canavar --force olmadan var olan dosyaya yazmaz ve "atlandi" der', gecti, ayrinti);
}

/* --- 2.1 koyun tabloda ------------------------------------------------------- */
{
  const c = CANAVARLAR.find((q) => q.ad === 'sheep'), golgeRel = `${MOBS}/sheep_golge.png`;
  let gecti = false, ayrinti = 'koyun CANAVARLAR tablosunda yok';
  if (c) {
    const p = sayfaOf(c), g = fs.existsSync(abs(golgeRel)) ? png(golgeRel) : null;
    gecti = p.width === 96 && !!g && g.width === 16 && g.height === 4;
    ayrinti = `sayfa ${p.width}x${p.height} (hucre ${c.hucre.en}x${c.hucre.boy}), golge ${g ? `${g.width}x${g.height}` : 'yok'}`;
  }
  ok('2.1 koyun tabloda; sayfa eni 96, golge 16x4', gecti, ayrinti);
}

/* --- 2.2 koyun kafasi acik renk (K6) ------------------------------------------ */
// Eski uretec dersi: koyu gri kafa gece zeminle birlesiyordu. Kafa bolgesi tanimdan bagimsiz,
// diskteki PNG'nin gozlerinden bulunur (goz: hucrenin ust %60'inda, dort komsusu dolu INK
// pikseli). Bolge: asagi bakista iki goz arasi, yan (sag) bakista gozden burun ucuna; ikisinde
// de goz satirindan 3 satir. Hucre PNG/4 (kod hucre olcusu varsaymaz).
{
  const INK_RGB = [0x2a, 0x1f, 0x24];
  const p = png(`${MOBS}/sheep.png`), en = p.width / 4, boy = p.height / 4;
  const inkMi = (c) => c[3] > 0 && c[0] === INK_RGB[0] && c[1] === INK_RGB[1] && c[2] === INK_RGB[2];
  const hatalar = [], ozet = [];
  for (const [satir, ad, enAzGoz] of [[0, 'asagi', 2], [2, 'yan', 1]]) {
    const h = hucre(p, en, boy, satir, 0), gozler = [];
    for (let y = 1; y < Math.floor(boy * 0.6); y++) for (let x = 1; x < en - 1; x++) {
      if (inkMi(h.px(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => h.dolu(x + a, y + b))) gozler.push([x, y]);
    }
    if (gozler.length < enAzGoz) { hatalar.push(`${ad}: goz bulunamadi`); continue; }
    const gy = Math.min(...gozler.map((g) => g[1])), x0 = Math.min(...gozler.map((g) => g[0]));
    const x1 = ad === 'yan' ? en - 1 : Math.max(...gozler.map((g) => g[0]));
    let enAcik = -1;
    for (let y = gy; y <= gy + 2; y++) for (let x = x0; x <= x1; x++) {
      const c = h.px(x, y);
      if (c[3] > 0 && !inkMi(c)) enAcik = Math.max(enAcik, (c[0] + c[1] + c[2]) / 3);
    }
    ozet.push(`${ad} ${Math.round(enAcik)}`);
    if (enAcik < 150) hatalar.push(`${ad}: kafanin en acik pikseli ${Math.round(enAcik)}, en az 150 olmali`);
  }
  ok('2.2 koyun kafasi (asagi ve yan bakis, kare 0) acik renk: en acik pikselin (R+G+B)/3 >= 150', hatalar.length === 0,
    hatalar.join('; ') || ozet.join(', '));
}

/* --- 3.1 balcik tabloda ------------------------------------------------------ */
{
  const c = CANAVARLAR.find((q) => q.ad === 'slime'), golgeRel = `${MOBS}/slime_golge.png`;
  let gecti = false, ayrinti = 'balcik CANAVARLAR tablosunda yok';
  if (c) {
    const p = sayfaOf(c), g = fs.existsSync(abs(golgeRel)) ? png(golgeRel) : null;
    gecti = p.width === 64 && !!g && g.width === 12 && g.height === 3;
    ayrinti = `sayfa ${p.width}x${p.height} (hucre ${c.hucre.en}x${c.hucre.boy}), golge ${g ? `${g.width}x${g.height}` : 'yok'}`;
  }
  ok('3.1 balcik tabloda; sayfa eni 64, golge 12x3', gecti, ayrinti);
}

/* Balcik testleri (3.2, 3.3) tanimdan bagimsiz: diskteki slime.png, hucre PNG/4. */
const BALCIK = png(`${MOBS}/slime.png`);
const B_EN = BALCIK.width / 4, B_BOY = BALCIK.height / 4;
/** Hucrenin dolu kutusu: { sol, sag, ust, alt, en, boy } (bossa null). */
function doluKutu(satir, kare) {
  const h = hucre(BALCIK, B_EN, B_BOY, satir, kare);
  let sol = B_EN, sag = -1, ust = B_BOY, alt = -1;
  for (let y = 0; y < B_BOY; y++) for (let x = 0; x < B_EN; x++) {
    if (h.dolu(x, y)) { sol = Math.min(sol, x); sag = Math.max(sag, x); ust = Math.min(ust, y); alt = Math.max(alt, y); }
  }
  return sag < 0 ? null : { sol, sag, ust, alt, en: sag - sol + 1, boy: alt - ust + 1 };
}

/* --- 3.2 yari saydam govde, opak anahat ve parlama (K7) ---------------------- */
// Asagi bakis, kare 0: govdede alfasi 200-220 olan en az 20 piksel; bos bir 4-komsusu olan
// her dolu piksel (dis kenar) tam opak INK; INK olmayan en az bir tam opak piksel (parlama).
{
  const INK_RGB = [0x2a, 0x1f, 0x24];
  const h = hucre(BALCIK, B_EN, B_BOY, 0, 0);
  const inkMi = (c) => c[0] === INK_RGB[0] && c[1] === INK_RGB[1] && c[2] === INK_RGB[2];
  let yariSaydam = 0, opakAnahat = 0, kotuKenar = 0, parlama = 0;
  for (let y = 0; y < B_BOY; y++) for (let x = 0; x < B_EN; x++) {
    if (!h.dolu(x, y)) continue;
    const c = h.px(x, y);
    if (c[3] >= 200 && c[3] <= 220) yariSaydam++;
    const kenar = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !h.dolu(x + a, y + b));
    if (kenar) { if (c[3] === 255 && inkMi(c)) opakAnahat++; else kotuKenar++; }
    if (c[3] === 255 && !inkMi(c)) parlama++;
  }
  ok('3.2 balcik (asagi, kare 0): alfasi 200-220 en az 20 piksel; dis kenar tam opak INK; tam opak parlama var (K7)',
    yariSaydam >= 20 && opakAnahat > 0 && kotuKenar === 0 && parlama > 0,
    `${yariSaydam} yari saydam, ${opakAnahat} opak anahat, ${kotuKenar} opak olmayan kenar, ${parlama} parlama pikseli`);
}

/* --- 3.3 ziplama kareleri (K3) ----------------------------------------------- */
// Her yonde: kare 2 (havada) en alt dolu satiri kare 0'inkinden en az 3 yukarida; kare 3
// (basik) daha genis ve alcak; kare 1 (gerilmis) daha dar ve 1-2 px uzun.
{
  const hatalar = [], ozet = [];
  for (let satir = 0; satir < 4; satir++) {
    const [k0, k1, k2, k3] = [0, 1, 2, 3].map((kare) => doluKutu(satir, kare));
    if (!k0 || !k1 || !k2 || !k3) { hatalar.push(`satir ${satir}: bos kare`); continue; }
    if (k0.alt - k2.alt < 3) hatalar.push(`satir ${satir}: havada ${k0.alt - k2.alt} px yukarida, en az 3 olmali`);
    if (!(k3.en > k0.en)) hatalar.push(`satir ${satir}: basik en ${k3.en}, duran ${k0.en} - genis olmali`);
    if (!(k3.boy < k0.boy)) hatalar.push(`satir ${satir}: basik boy ${k3.boy}, duran ${k0.boy} - alcak olmali`);
    if (!(k1.en < k0.en)) hatalar.push(`satir ${satir}: gerilmis en ${k1.en}, duran ${k0.en} - dar olmali`);
    if (k1.boy - k0.boy < 1 || k1.boy - k0.boy > 2) hatalar.push(`satir ${satir}: gerilmis boy ${k1.boy}, duran ${k0.boy} - 1-2 px uzun olmali`);
    ozet.push(`${['asagi', 'sol', 'sag', 'yukari'][satir]} ${[k0, k1, k2, k3].map((k) => `${k.en}x${k.boy}`).join('/')} havada ${k0.alt - k2.alt}`);
  }
  ok('3.3 balcik kareleri: 2 havada (en az 3 px), 3 basik (genis, alcak), 1 gerilmis (dar, 1-2 px uzun)', hatalar.length === 0,
    hatalar.slice(0, 4).join('; ') || ozet.join(', '));
}

/* --- 4.1 karga tabloda ------------------------------------------------------- */
{
  const c = CANAVARLAR.find((q) => q.ad === 'crow'), golgeRel = `${MOBS}/crow_golge.png`;
  let gecti = false, ayrinti = 'karga CANAVARLAR tablosunda yok';
  if (c) {
    const p = sayfaOf(c), g = fs.existsSync(abs(golgeRel)) ? png(golgeRel) : null;
    gecti = p.width === 64 && !!g && g.width === 8 && g.height === 3;
    ayrinti = `sayfa ${p.width}x${p.height} (hucre ${c.hucre.en}x${c.hucre.boy}), golge ${g ? `${g.width}x${g.height}` : 'yok'}`;
  }
  ok('4.1 karga tabloda; sayfa eni 64, golge 8x3', gecti, ayrinti);
}

/* Karga testleri (4.2, 4.3) tanimdan bagimsiz: diskteki crow.png, hucre PNG/4. */
const KARGA = png(`${MOBS}/crow.png`);
const K_EN = KARGA.width / 4, K_BOY = KARGA.height / 4;

/* --- 4.2 sekme kareleri (K3) ------------------------------------------------- */
// Her yonde: kare 1 ve 3 (sekme) en alt dolu satiri kare 0'inkinden tam 2 yukarida.
{
  const hatalar = [], ozet = [];
  for (let satir = 0; satir < 4; satir++) {
    const alt = [0, 1, 3].map((kare) => satirAraligi(hucre(KARGA, K_EN, K_BOY, satir, kare).dolu, K_EN, K_BOY)?.alt ?? -1);
    const yon = ['asagi', 'sol', 'sag', 'yukari'][satir];
    if (alt.includes(-1)) { hatalar.push(`${yon}: bos kare`); continue; }
    const [a0, a1, a3] = alt;
    if (a0 - a1 !== 2 || a0 - a3 !== 2) hatalar.push(`${yon}: kare 1 ${a0 - a1} px, kare 3 ${a0 - a3} px yukarida, 2 olmali`);
    ozet.push(`${yon} ${a0}/${a1}/${a3}`);
  }
  ok('4.2 karga sekme kareleri: kare 1 ve 3\'un en alt dolu satiri kare 0\'inkinden tam 2 yukarida', hatalar.length === 0,
    hatalar.join('; ') || `en alt satir 0/1/3: ${ozet.join(', ')}`);
}

/* --- 4.3 sari gaga (K6) ------------------------------------------------------ */
// Sari piksel: tam opak, R >= 180, G >= 130, B <= 110, R >= G. Karganin on ve arka gorunusu
// YOK (mobs.json sideOnly): sayfanin dort satirinin dort karesinde de gaga gorunur.
{
  const sariMi = (c) => c[3] === 255 && c[0] >= 180 && c[1] >= 130 && c[2] <= 110 && c[0] >= c[1];
  const hatalar = [], sayilar = [];
  for (let satir = 0; satir < 4; satir++) {
    const yon = ['asagi', 'sol', 'sag', 'yukari'][satir];
    const say = [0, 1, 2, 3].map((kare) => {
      const h = hucre(KARGA, K_EN, K_BOY, satir, kare);
      let n = 0;
      for (let y = 0; y < K_BOY; y++) for (let x = 0; x < K_EN; x++) if (sariMi(h.px(x, y))) n++;
      return n;
    });
    if (say.some((n) => n === 0)) hatalar.push(`${yon}: gaga olmayan kare var (${say.join('/')})`);
    sayilar.push(`${yon} ${say.join('/')}`);
  }
  ok('4.3 karga sari gagasi her satirin her karesinde var', hatalar.length === 0,
    hatalar.join('; ') || `sari piksel: ${sayilar.join(', ')}`);

  const farkli = [0, 3].filter((satir) => [0, 1, 2, 3].some((kare) => {
    const a = hucre(KARGA, K_EN, K_BOY, satir, kare), y = hucre(KARGA, K_EN, K_BOY, 2, kare);
    for (let j = 0; j < K_BOY; j++) for (let i = 0; i < K_EN; i++) if (String(a.px(i, j)) !== String(y.px(i, j))) return true;
    return false;
  }));
  ok('4.4 karganin on ve arka satiri yandan gorunusun aynisi', farkli.length === 0, `farkli satir: ${farkli.join(', ') || '-'}`);
  const yalnizYan = oku('data/mobs.json').mobs.filter((m) => m.sideOnly).map((m) => m.id);
  const cizimi = CANAVARLAR.filter((c) => !c.gorunus.asagi && !c.gorunus.yukari).map((c) => `mob_${c.ad}`);
  ok('4.5 yalniz yan bakan canli: mobs.json sideOnly ile cizim tanimi ayni listeyi verir', yalnizYan.join() === 'mob_crow' && cizimi.join() === 'mob_crow', `veri ${yalnizYan}, cizim ${cizimi}`);
}

/* --- 5.x oyuna baglama (kaynak metni denetimleri; karakter-cizim 7.4 bicimi) ------------- */
{
  const mobs = Object.fromEntries(oku('data/mobs.json').mobs.map((m) => [m.id, m]));
  const yeniler = CANAVAR_ADLARI.filter((ad) => mobs[`mob_${ad}`]?.spriteShadow !== `mobs/${ad}_golge.png`);
  const kapali = ['boar', 'spitter', 'nightshade'].filter((ad) => !mobs[`mob_${ad}`]
    || 'spriteShadow' in mobs[`mob_${ad}`] || 'shadow' in mobs[`mob_${ad}`]);
  const isikKesen = CANAVAR_ADLARI.filter((ad) => 'shadow' in mobs[`mob_${ad}`]);
  ok('5.1 mobs.json: dort canavarda spriteShadow; kapali haritanin uc canavarinda spriteShadow ve shadow yok',
    yeniler.length === 0 && kapali.length === 0 && isikKesen.length === 0,
    `eksik: ${yeniler.join(',') || '-'}; kapali bozuk: ${kapali.join(',') || '-'}; isik kesen shadow: ${isikKesen.join(',') || '-'}`);

  /** Bir metodun/fonksiyonun govdesi (adi satir basinda). */
  const govde = (metin, ad) => {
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
  };
  const oku2 = (rel) => fs.readFileSync(abs(rel), 'utf8');

  const R = govde(oku2('client/js/render/renderer.js'), '_drawShadow');
  ok('5.2 _drawShadow: MOB icin spriteShadow varsa drawWorldSprite ile cizip doner; eski leke yolu duruyor',
    /ENTITY\.MOB[\s\S]{0,200}spriteShadow[\s\S]{0,200}drawWorldSprite\(ctx,\s*[^)]*spriteShadow[^)]*\)\s*;?\s*return/.test(R)
      && /_pikselElips\(/.test(R) && R.indexOf('spriteShadow') < R.indexOf('_pikselElips('));

  const M = oku2('client/js/main.js');
  const P = govde(M, 'pickEntityAt');
  ok('5.3 pickEntityAt: olu MOB kutusu mobDeadSize en/boyundan; canli MOB atlanir; kenarlar icerde',
    /mobDeadSize\(/.test(P) && /import\s*\{[^}]*\bmobDeadSize\b[^}]*\}\s*from '\.\/render\/sprites\.js'/.test(M)
      && /e\.t === ENTITY\.MOB && e\.s !== 'dead'\) continue/.test(P)
      && /wx < left \|\| wx > right \|\| wy < top \|\| wy > bottom/.test(P));

  const A = oku2('client/js/assets.js');
  ok('5.4 assets.js manifesti spriteShadow da yukler', /m\.spriteShadow\)\s*urls\.push\(PATHS\.sprite\(m\.spriteShadow\)\)/.test(A));

  const surum = /const GORSEL_SURUMU = '([^']+)'/.exec(A)?.[1];
  const sv = /^g(\d+)-(\d+)$/.exec(surum || '');
  ok('5.6 GORSEL_SURUMU g3-5 ya da sonrasi', !!sv && (Number(sv[1]) > 3 || (Number(sv[1]) === 3 && Number(sv[2]) >= 5)), `surum=${surum}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
