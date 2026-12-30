/**
 * CANAVAR CIZIMLERI - tools/dunya/canavarSeti.js tablosundaki her canavar (diskteki PNG'ler).
 * Sunucu gerekmez. Genel testler CANAVARLAR tablosunu dolasir: sonraki gorevler yalniz
 * tabloya satir ekler. 1.10 uretec denetimini gecici bir kopya klasorde yapar.
 *
 *   - on iki canavar mobs.json'da ayni sayfa ve les adiyla; tablo o sirada
 *   - sayfa 4 kare x 4 yon, hucre tanimdan (en: asagidaki EN tablosu)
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
 *   - buyuk bolgenin canavarlari (6.x): kurt/yaban domuzu ve golge/iskelet uzaktan karismaz;
 *     golge anahatsiz ve bulanik kenarli, gozleri parlak; yaban domuzu evcilden iri ve disli
 *   - magaranin canavarlari (7.x): yarasa havada (ucar), orumcegin bacaklari oynar ve sirti lekeli,
 *     yasli ayi kurttan belirgin buyuk, bir kulagi yirtik; ucu de magara zemininde okunur
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { CANAVAR_ADLARI, canavarDosyalari } from '../tools/dunya/canavar/adlar.js';
import { CANAVARLAR, canavarIsleri } from '../tools/dunya/canavarSeti.js';
import { tanimDenetle } from '../tools/dunya/canavar/sayfa.js';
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
const EN = {
  pig: 24, sheep: 24, slime: 16, crow: 16, boar: 28, spitter: 24, nightshade: 20, wolf: 28, skeleton: 20,
  bat: 24, spider: 24, bear: 44,
};
const GOLGE = {
  pig: [16, 4], sheep: [16, 4], slime: [12, 3], crow: [8, 3],
  boar: [20, 5], spitter: [16, 4], nightshade: [12, 3], wolf: [20, 4], skeleton: [12, 4],
  bat: [8, 3], spider: [16, 4], bear: [28, 6],
};
const DORT_KARELI = ['slime', 'bat'];                    // K3: ziplar ya da kanat cirpar, dort karesi de farkli
const UCAN = 'bat';                                      // yere basmaz: cizimin alti yerden 6-8 px yukarida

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
  ok('1.1 CANAVAR_ADLARI on iki ad, mobs.json sheet/spriteDead ayni ad; tablo ayni on iki ad, o sirada',
    CANAVAR_ADLARI.join() === 'pig,sheep,slime,crow,boar,spitter,nightshade,wolf,skeleton,bat,spider,bear'
    && hatalar.length === 0 && sira && tabloAdlari.length === CANAVAR_ADLARI.length,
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
  ok('1.2 sayfa PNG diskte 4*en x 4*boy; en testin EN tablosundaki gibi', hatalar.length === 0,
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
  ok('1.4a canavarIsleri ve butun canavarlarin dosyalari gen:canavar\'in; tabloda olmayan ad sahipsiz; yer tutucu uretec boar.png\'yi --force ile de ezmez',
    sahipsiz.length === 0 && dosyaAdi && isler.includes(`${MOBS}/_LAYOUT.txt`)
    && sahibi('assets/sprites/mobs/tabloda_yok.png') === null && sahibi('assets\\sprites\\mobs\\_LAYOUT.txt') === 'gen:canavar'
    && atlanirMi('assets/sprites/mobs/boar.png', true, true) === 'sahipli',
  sahipsiz.join(', ') || `${isler.length} is`);

  // sahiplik modulu canavar tarafinda yalniz veri modulunu (adlar.js) okur; adlar.js hicbir sey import etmez
  const kaynak = fs.readFileSync(abs('tools/dunya/sahiplik.js'), 'utf8');
  const canavarImportlari = [...kaynak.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]).filter((y) => /canavar/i.test(y));
  const adlarImportsuz = !/^\s*import\b/m.test(fs.readFileSync(abs('tools/dunya/canavar/adlar.js'), 'utf8'));
  ok('1.4b sahiplik.js canavar tarafinda yalniz ./canavar/adlar.js import eder; adlar.js import icermez',
    canavarImportlari.join() === './canavar/adlar.js' && adlarImportsuz, canavarImportlari.join(', '));

  // K11: yer tutucu uretec hicbir canavari ve mobs/_LAYOUT.txt'yi cizmez
  const yerTutucu = fs.readFileSync(abs('tools/gen-placeholder-assets.js'), 'utf8');
  const kalan = CANAVAR_ADLARI.filter((ad) => yerTutucu.includes(`genMob('${ad}'`));
  ok('1.4c yer tutucu uretecte hicbir canavarin cizimi ve mobs/ altina yazim yok',
    kalan.length === 0 && !/save(Text)?\(\s*['`]assets\/sprites\/mobs\//.test(yerTutucu),
    kalan.map((a) => `${a} hala var`).join(', '));
}

/* --- 1.5 kareler (K3) -------------------------------------------------------- */
{
  const hatalar = [];
  for (const c of CANAVARLAR) {
    const p = sayfaOf(c), { en, boy } = c.hucre;
    for (let satir = 0; satir < 4; satir++) {
      const k = [0, 1, 2, 3].map((kare) => hucre(p, en, boy, satir, kare).anahtar);
      if (DORT_KARELI.includes(c.ad)) {
        if (new Set(k).size !== 4) hatalar.push(`${c.ad} satir ${satir}: dort kare birbirinden farkli degil`);
      } else {
        if (k[0] !== k[2]) hatalar.push(`${c.ad} satir ${satir}: kare 0 ve 2 farkli`);
        if (k[1] === k[0] || k[3] === k[0]) hatalar.push(`${c.ad} satir ${satir}: adim karesi duranla ayni`);
        if (k[1] === k[3]) hatalar.push(`${c.ad} satir ${satir}: kare 1 ve 3 ayni`);
      }
    }
  }
  ok('1.5 kareler: 0 ve 2 birebir ayni, 1 ve 3 duranla ve birbiriyle farkli (balcik ve yarasada dort kare farkli)', hatalar.length === 0, hatalar.join('; '));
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
      const pay = boy - 1 - a.alt;                         // cizimin altinda kalan bos satir
      if (c.ad === UCAN) { if (pay < 6 || pay > 8) hatalar.push(`${yer}: yerden ${pay} px yukarida, 6-8 olmali`); }
      else if (kare === 0 && pay) hatalar.push(`${yer}: duran karenin alti ${a.alt}, ${boy - 1} olmali`);
    }
    ustler.push(`${c.ad} ${enUst}`);
    if (enUst !== 1 && enUst !== 2) hatalar.push(`${c.ad}: sayfanin en ust dolu satiri ${enUst}, 1 ya da 2 olmali`);
  }
  ok('1.6 her karede satir 0 ve kenar sutunlari bos; duran kare boy-1\'e basar (yarasa hep 6-8 px yukarida); sayfanin en ust dolu satiri 1 ya da 2',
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

  // Haritalar karoyu kimligiyle tutar: eski turler yerinde, yeniler sona eklenir
  const SIRA = ['tree_oak', 'tree_birch', 'tree_pine', 'bush_berry', 'plant_fiber', 'herb_patch', 'hive_wild',
    'station_well', 'station_signpost', 'station_workbench', 'mob_pig', 'mob_sheep', 'mob_slime', 'mob_crow',
    'mob_boar', 'mob_spitter', 'mob_nightshade', 'mob_wolf', 'mob_skeleton',
    'ore_stone', 'ore_copper', 'ore_coal', 'ore_iron', 'fish_spot_river', 'glowcap', 'station_coach',
    'npc_woodcutter', 'npc_miner', 'npc_shepherd', 'npc_hunter', 'npc_miller', 'npc_peddler',
    'mob_bat', 'mob_spider', 'mob_bear',
    'ore_crystal', 'cave_mushroom', 'fish_spot_cave'];
  const kayan = SIRA.filter((tur, id) => tiles.find((t) => t.id === id)?.type !== tur);
  ok('1.9b spawn kimlikleri: eski 35 karo yerinde (0-34), sona kristal, mantar, olta yeri (35-37)', kayan.length === 0 && SIRA.length === 38,
    `kayan: ${kayan.join(', ') || '-'}`);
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
  const isikKesen = CANAVAR_ADLARI.filter((ad) => 'shadow' in mobs[`mob_${ad}`]);
  const cizimsiz = Object.keys(mobs).filter((id) => !CANAVAR_ADLARI.includes(id.replace(/^mob_/, '')));
  ok('5.1 mobs.json: her canavar tabloda ve spriteShadow\'lu; hicbirinde isik kesen shadow yok',
    yeniler.length === 0 && isikKesen.length === 0 && cizimsiz.length === 0,
    `eksik: ${yeniler.join(',') || '-'}; isik kesen shadow: ${isikKesen.join(',') || '-'}; tabloda yok: ${cizimsiz.join(',') || '-'}`);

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

/* --- 6.x buyuk bolgenin canavarlari ------------------------------------------------------- */
// Tanimdan bagimsiz: diskteki PNG'ler. Tablo eksikse (yeni canavar uretilmemis) tek KALDI yazilir.
if (['boar', 'spitter', 'nightshade', 'wolf', 'skeleton'].every((ad) => tabloAdlari.includes(ad))) {
  const INK_RGB = [0x2a, 0x1f, 0x24];
  const inkMi = (c) => c[0] === INK_RGB[0] && c[1] === INK_RGB[1] && c[2] === INK_RGB[2];
  const tanim = (ad) => CANAVARLAR.find((c) => c.ad === ad);
  /** Duran karenin (yon satiri) dolu pikselleri: [{ x, y, c }]; anahat haric. */
  const pikseller = (ad, satir, kare = 0) => {
    const { en, boy } = tanim(ad).hucre, h = hucre(sayfaOf(tanim(ad)), en, boy, satir, kare), out = [];
    for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) if (h.dolu(x, y) && !inkMi(h.px(x, y))) out.push({ x, y, c: h.px(x, y) });
    return out;
  };
  /** olc(renk) degerinin duran karelerdeki (asagi, yan, yukari) ortalamasi. */
  const ortalama = (ad, olc) => { const p = [0, 2, 3].flatMap((satir) => pikseller(ad, satir)); return p.reduce((t, q) => t + olc(q.c), 0) / p.length; };
  const parlaklik = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const kutuEn = (ad, satir) => { const x = pikseller(ad, satir).map((p) => p.x); return Math.max(...x) - Math.min(...x) + 1; };

  const sicak = ortalama('boar', (c) => c[0] - c[2]), soguk = ortalama('wolf', (c) => c[2] - c[0]);
  const kutle = (ad) => pikseller(ad, 2).length;         // yan bakista dolu piksel: ayni boyda kurt daha ince
  ok('6.1 kurt/yaban domuzu karismaz: domuz sicak kahve, kurt soguk gri; ayni uzunlukta kurt belirgin ince',
    sicak >= 25 && soguk >= 5 && Math.abs(kutuEn('wolf', 2) - kutuEn('boar', 2)) <= 2 && kutle('wolf') <= 0.85 * kutle('boar'),
    `domuz R-B ${sicak.toFixed(0)}, kurt B-R ${soguk.toFixed(0)}; dolu piksel ${kutle('wolf')} / ${kutle('boar')}`);

  const acik = ortalama('skeleton', parlaklik), koyu = ortalama('nightshade', parlaklik);
  ok('6.2 golge/iskelet karismaz: iskelet acik kemik, golge karanlik', acik >= 140 && koyu <= 80,
    `parlaklik iskelet ${acik.toFixed(0)}, golge ${koyu.toFixed(0)}`);

  // Yaban domuzu: evcilden iri; yuzu gorunen yonlerde fildisi dis (evcilde hic yok)
  const disMi = ({ c }) => c[3] === 255 && c[0] >= 235 && c[1] >= 225 && c[2] >= 190;
  const dis = (ad) => [0, 2].map((satir) => [0, 1, 3].map((kare) => pikseller(ad, satir, kare).filter(disMi).length));
  ok('6.3 yaban domuzu evcilden iri (yan en) ve asagi/yan bakisin her karesinde disi gorunur; evcil domuzun disi yok',
    kutuEn('boar', 2) >= kutuEn('pig', 2) + 4 && dis('boar').flat().every((n) => n >= 2) && dis('pig').flat().every((n) => n === 0),
    `en ${kutuEn('boar', 2)} / ${kutuEn('pig', 2)}, dis pikseli ${dis('boar').join(' | ')}`);

  // Golge: anahat yok, dis kenar yari saydam; gozler tam opak ve parlak, sirtta (yukari) yok
  const hatalar = [];
  for (const satir of [0, 1, 2, 3]) for (const kare of [0, 1, 3]) {
    const { en, boy } = tanim('nightshade').hucre, h = hucre(sayfaOf(tanim('nightshade')), en, boy, satir, kare);
    let sert = 0, yumusak = 0, goz = 0;
    for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) {
      if (!h.dolu(x, y)) continue;
      const c = h.px(x, y);
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !h.dolu(x + a, y + b))) { if (c[3] < 200) yumusak++; else sert++; }
      if (c[3] === 255 && parlaklik(c) >= 170) goz++;
    }
    const yer = `satir ${satir} kare ${kare}`;
    if (sert) hatalar.push(`${yer}: ${sert} sert kenar pikseli`);
    if (yumusak < 20) hatalar.push(`${yer}: yumusak kenar ${yumusak} piksel`);
    if (satir === 3 ? goz !== 0 : goz < 2) hatalar.push(`${yer}: ${goz} parlak goz pikseli`);
  }
  ok('6.4 golge anahatsiz: dis kenarin tamami yari saydam; gozler tam opak ve parlak, sirtta yok', hatalar.length === 0, hatalar.slice(0, 4).join('; '));

  const anahatsiz = CANAVARLAR.filter((c) => c.anahat === false).map((c) => c.ad);
  ok('6.5 yalniz golge anahatsiz; baska degerdeki anahat alani reddedilir', anahatsiz.join() === 'nightshade'
    && [true, 0, '#ffffff'].every((anahat) => { try { tanimDenetle({ ...tanim('wolf'), anahat }); return false; } catch (e) { return /anahat/.test(e.message); } }),
  `anahatsiz: ${anahatsiz.join(', ') || '-'}`);
  /** Butun kareleri buyutulmus canavarin olcu iletisi; anahatsizda anahattan soz etmemeli. */
  const olcuIletisi = (ad, buyut) => { const c = tanim(ad); try { tanimDenetle({ ...c, gorunus: Object.fromEntries(Object.entries(c.gorunus).map(([g, l]) => [g, l.map(buyut)])) }); return ''; } catch (e) { return e.message; } };
  const genis = (k) => k.map((s) => s.padEnd(60, '.')), uzun = (k) => [...Array(60).fill('.'.repeat(k[0].length)), ...k];
  const iletiler = ['nightshade', 'wolf'].map((ad) => [olcuIletisi(ad, genis), olcuIletisi(ad, uzun)]);
  ok('6.5 sigmayan kare: iletide anahat yalniz anahatli canavarda gecer', iletiler.flat().every((m) => /hücrede en çok \d+/.test(m)) && iletiler[0].every((m) => !/anahat/.test(m) && /\(boş /.test(m)) && iletiler[1].every((m) => /\(anahat ve boş /.test(m)), iletiler.flat().join(' | '));
} else ok('6. buyuk bolgenin bes canavari tabloda', false, `tablo: ${tabloAdlari.join(', ')}`);

/* --- 7.x magaranin canavarlari ------------------------------------------------------------ */
if (['bat', 'spider', 'bear'].every((ad) => tabloAdlari.includes(ad))) {
  const tanim = (ad) => CANAVARLAR.find((c) => c.ad === ad);
  const parlaklik = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  /** Bir karenin dolu pikselleri: [{ x, y, c }]. */
  const pikseller = (ad, satir, kare = 0) => {
    const { en, boy } = tanim(ad).hucre, h = hucre(sayfaOf(tanim(ad)), en, boy, satir, kare), out = [];
    for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) if (h.dolu(x, y)) out.push({ x, y, c: h.px(x, y) });
    return out;
  };
  const enOf = (p) => Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)) + 1;

  // Yarasa havada: veri ile cizim ayni bayragi tasir; duran yarasa da kanat cirpar
  const veride = oku('data/mobs.json').mobs.filter((m) => m.ucar).map((m) => m.id);
  const cizimde = CANAVARLAR.filter((c) => c.ucar).map((c) => `mob_${c.ad}`);
  const cizer = fs.readFileSync(abs('client/js/render/renderer.js'), 'utf8');
  ok('7.1 yalniz yarasa ucar (mobs.json ve cizim tanimi ayni); ucan canavar dururken de kanat cirpar',
    veride.join() === 'mob_bat' && cizimde.join() === 'mob_bat' && /walkFrame\(e\.m === 1 \|\| def\.ucar === true,/.test(cizer), `veri ${veride}, cizim ${cizimde}`);
  const yerdeki = (ad, ucar) => { try { tanimDenetle({ ...tanim(ad), ucar }); return ''; } catch (e) { return e.message; } };
  ok('7.1b yere basan canavara ucar yazilirsa ya da ucandan silinirse tanim reddedilir',
    /yerden/.test(yerdeki('wolf', true)) && /yere basmalı/.test(yerdeki('bat', undefined)), `${yerdeki('wolf', true)} | ${yerdeki('bat', undefined)}`);

  // Kor goz: parlak turuncu; asagi bakista iki, yanda bir goz; sirtta yok
  const kor = ({ c }) => c[0] >= 230 && c[1] >= 90 && c[1] <= 190 && c[2] <= 110;
  const gozler = [0, 2, 3].map((satir) => [0, 1, 2, 3].map((kare) => pikseller('bat', satir, kare).filter(kor).length));
  ok('7.2 yarasanin kor gozleri on ve yan bakisin her karesinde, sirtta yok',
    gozler[0].every((n) => n >= 2) && gozler[1].every((n) => n >= 1) && gozler[2].every((n) => n === 0), gozler.map((g) => g.join('/')).join(' | '));

  // Orumcek: adimda bacaklar yer degistirir (yandan govde de 1 px iner), sirttaki acik leke dort yonde
  const leke = [0, 1, 2, 3].map((satir) => pikseller('spider', satir).filter(({ c }) => parlaklik(c) >= 165).length);
  const oynayan = [0, 2, 3].map((satir) => {
    const anahtar = (kare) => new Set(pikseller('spider', satir, kare).map(({ x, y }) => `${x},${y}`));
    const [k0, k1] = [anahtar(0), anahtar(1)];
    return [...k1].filter((k) => !k0.has(k)).length;
  });
  const boylar = pikseller('spider', 2), orumcekBoy = Math.max(...boylar.map((q) => q.y)) - Math.min(...boylar.map((q) => q.y)) + 1;
  ok('7.3 orumcek basik (yan bakista eni boyunun en az 1.4 kati), sirt lekesi dort yonde, bacaklar adimda yer degistirir',
    enOf(boylar) >= 1.4 * orumcekBoy && leke.every((n) => n >= 3) && oynayan.every((n) => n >= 8),
    `${enOf(boylar)}x${orumcekBoy}, leke ${leke.join('/')}, oynayan ${oynayan.join('/')}`);

  // Yandan adim durandan belirgin farkli olmali: ince bacaklarin arasinda kucuk oynama goze carpmaz
  const degisen = [1, 3].map((kare) => {
    const renkler = (k) => new Map(pikseller('spider', 2, k).map(({ x, y, c }) => [`${x},${y}`, c.join()]));
    const duran = renkler(0), adim = renkler(kare);
    return [...new Set([...duran.keys(), ...adim.keys()])].filter((k) => duran.get(k) !== adim.get(k)).length;
  });
  ok('7.3b orumcegin yan adimi durandan en az 120 piksel ayrilir', degisen.every((n) => n >= 120), degisen.join('/'));

  // Ayi: kurttan belirgin buyuk; asagi bakista bir kulak otekinden kisa (yirtik)
  const ayi = pikseller('bear', 2), kurdun = pikseller('wolf', 2);
  const on = pikseller('bear', 0), orta = (Math.min(...on.map((q) => q.x)) + Math.max(...on.map((q) => q.x))) / 2;
  const ustSatir = Math.min(...on.map((q) => q.y));
  const kulak = (yan) => on.filter((q) => (yan < 0 ? q.x < orta : q.x > orta) && q.y <= ustSatir + 5).map((q) => q.y * 100 + Math.abs(q.x - orta)).sort().join();
  ok('7.4 yasli ayi yandan kurdun en az 1.4 kati uzun ve iki kati kutleli; on bakista iki kulagi ayni degil',
    enOf(ayi) >= 1.4 * enOf(kurdun) && ayi.length >= 2 * kurdun.length && kulak(-1) !== kulak(1), `en ${enOf(ayi)} / ${enOf(kurdun)}, piksel ${ayi.length} / ${kurdun.length}`);

  // Magara zemini (98, 86, 73): her yonde zeminden acik isikli kenar ve koyu anahat var
  const zemin = parlaklik([98, 86, 73]);
  const sonuk = ['bat', 'spider', 'bear'].flatMap((ad) => [0, 2, 3].map((satir) => {
    const p = pikseller(ad, satir), acik = p.filter(({ c }) => parlaklik(c) >= zemin + 35).length;
    return acik >= 0.08 * p.length ? null : `${ad} satir ${satir}: ${acik}/${p.length}`;
  })).filter(Boolean);
  ok('7.5 magara zemininde okunur: her yonde pikselin en az %8 i zeminden belirgin acik', sonuk.length === 0, sonuk.join('; '));
} else ok('7. magaranin uc canavari tabloda', false, `tablo: ${tabloAdlari.join(', ')}`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
