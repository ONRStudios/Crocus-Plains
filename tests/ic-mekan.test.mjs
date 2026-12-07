/**
 * IC MEKANLAR (Gorsel 3 / 2. alt parca, Gorev 10) - sunucu gerekmez.
 *
 * On ic mekan (assets/maps/indoor_*.tmj) tools/gen-ic-mekan.js ile yeni
 * tarzda kuruldu: ic_zemin karolari, meadow_nesne esyalari, iki carpisma
 * katmani. Kullanici Tiled'da duzenledikten sonra da bu test kosar.
 *
 * tests/fixtures/ic-mekan-oncesi.json yeni haritalar uretilmeden ONCE bugunku
 * dosyalardan yazildi: olcu, sahne ozellikleri, zonlar, spawnlar ve kiralik
 * binalarin parselleri AYNEN korunmali (kapilar, varis noktalari, kiracilik
 * bunlara bagli).
 *
 * REVIEW FOCUS 4: ic mekan uretimi bir esyayi kiralik binanin parsel
 * dikdortgenine koyarsa oyuncu orada kuramaz - 10.3 yakalar.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { EXTRA_SPAWNS, spawnAyak } from '../server/game/spawns.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';
import { tabanHatalari } from '../tools/dunya/emniyet.js';
import { icKenarId } from '../tools/dunya/icDuzen.js';
import { izgara, yolBul } from './_yol.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const TS = 16;

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== IC MEKANLAR ===\n');

const ICLER = ['indoor_town_hall', 'indoor_smithy', 'indoor_general_shop', 'indoor_kitchen', 'indoor_lodge',
  'indoor_seed_shop', 'indoor_butcher', 'indoor_rent_west', 'indoor_rent_east', 'indoor_rent_south'];
const FIKSTUR = oku('tests/fixtures/ic-mekan-oncesi.json');

/* --- harita ve yardimcilar ---------------------------------------------- */
const hamlar = new Map(), haritalar = new Map();
const ham = (id) => {
  if (!hamlar.has(id)) hamlar.set(id, oku(`assets/maps/${id}.tmj`));
  return hamlar.get(id);
};
const harita = (id) => {
  if (!haritalar.has(id)) {
    const rel = `assets/maps/${id}.tmj`;
    haritalar.set(id, new TiledMap(ham(id), rel, { tilesetDefs: readTilesetDefs(ham(id), abs(rel)) }));
  }
  return haritalar.get(id);
};
const katman = (j, ad) => (j.layers || []).find((l) => l.name === ad);
const kare = (x, y) => [Math.floor(x / TS), Math.floor(y / TS)];
const setAdi = (m, gid) => m.tileInfo(gid)?.tileset?.def?.name || '';

// Anahtar sirasindan bagimsiz: Tiled kaydederken ozellikleri alfabetik siralar
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v);
const esitJson = (a, b) => JSON.stringify(sirali(a)) === JSON.stringify(sirali(b));

/* --- 10.1 ozet: fiksturle ayni bicim ------------------------------------- */
const ALANLAR = ['id', 'name', 'type', 'x', 'y', 'width', 'height', 'point', 'properties'];
const nesneOzet = (o) => {
  const s = Object.fromEntries(ALANLAR.filter((k) => k in o).map((k) => [k, o[k]]));
  if (s.properties) s.properties = [...s.properties].sort((a, b) => a.name.localeCompare(b.name));
  return s;
};
const nesneListesi = (liste) => [...liste].sort((a, b) => a.id - b.id).map(nesneOzet);
const ozellik = (j, ad) => (j.properties || []).find((q) => q.name === ad)?.value;

/** Haritanin korunmasi gereken alanlari; plots yalniz katman varsa. */
function ozet(id) {
  const j = ham(id);
  const o = {
    width: j.width, height: j.height,
    properties: { sceneId: ozellik(j, 'sceneId'), displayName: ozellik(j, 'displayName'), ambient: ozellik(j, 'ambient') },
    backgroundcolor: j.backgroundcolor,
    zones: nesneListesi(katman(j, 'zones')?.objects || []),
    spawns: nesneListesi(katman(j, 'spawns')?.objects || []),
  };
  const plots = katman(j, 'plots');
  if (plots) o.plots = nesneListesi(plots.objects || []);
  return o;
}
const fiksturOzet = (f) => {
  const o = { ...f, zones: nesneListesi(f.zones), spawns: nesneListesi(f.spawns) };
  if (f.plots) o.plots = nesneListesi(f.plots);
  return o;
};
const farklar = [];
for (const id of ICLER) {
  if (!FIKSTUR[id]) { farklar.push(`${id}: fiksturde yok`); continue; }
  const a = ozet(id), b = fiksturOzet(FIKSTUR[id]);
  const anahtarlar = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const degisen = anahtarlar.filter((k) => !esitJson(a[k], b[k]));
  if (degisen.length) farklar.push(`${id}: ${degisen.join(', ')}`);
}
const fazlaFikstur = Object.keys(FIKSTUR).filter((id) => !ICLER.includes(id));
if (fazlaFikstur.length) farklar.push(`fiksturde fazla: ${fazlaFikstur.join(', ')}`);

ok('10.1 olcu, ozellikler, zonlar, spawnlar, parseller fiksturla AYNI', farklar.length === 0
  && ICLER.every((id) => esitJson(ozet(id), fiksturOzet(FIKSTUR[id]))), farklar.join(' | '));

/* 10.2 */
ok('10.2 hepsi yeni uretecle', ICLER.every((id) => harita(id).properties.uretec === 'meadow-v2'),
  ICLER.filter((id) => harita(id).properties.uretec !== 'meadow-v2').join(', '));

/* --- 10.3 REVIEW FOCUS 4: parselde esya tabani ve carpisma yok ---------- */
/** Dikdortgenin (dunya px) kapladigi kareler. */
function dikdortgenKareleri(r) {
  const out = [];
  for (let ty = Math.floor(r.y / TS); ty < Math.ceil((r.y + r.height) / TS); ty++) {
    for (let tx = Math.floor(r.x / TS); tx < Math.ceil((r.x + r.width) / TS); tx++) out.push([tx, ty]);
  }
  return out;
}
function parselIhlalleri() {
  const out = [];
  for (const id of ICLER) {
    const m = harita(id);
    for (const p of katman(ham(id), 'plots')?.objects || []) {
      const kareler = new Set(dikdortgenKareleri(p).map(([x, y]) => `${x},${y}`));
      for (const n of nesneleriCoz(m)) {
        if (!n.tabanPx || n.props.yurunur) continue;
        const icinde = tabanHucreleri(n).filter(([x, y]) => kareler.has(`${x},${y}`));
        if (icinde.length) out.push(`${id}: ${n.ad} (nesne ${n.id}) tabanı ${icinde.map((c) => `(${c})`).join(' ')} parselde (${p.name})`);
      }
      const kati = [...kareler].filter((k) => { const [x, y] = k.split(',').map(Number); return m.inBounds(x, y) && m.collision[y * m.width + x]; });
      if (kati.length) out.push(`${id}: parselde (${p.name}) ${kati.length} karede çarpışma var, ilki (${kati[0]})`);
    }
  }
  return out;
}
const parselde = parselIhlalleri();
const parselliSahne = ICLER.filter((id) => (katman(ham(id), 'plots')?.objects || []).length).length;
ok('10.3 hicbir esya tabani parsel dikdortgenine girmiyor', parselliSahne === 3 && parselde.length === 0,
  parselde.join(' | ') || `${parselliSahne} kiralik binada parsel`);

/* --- 10.4 giristen spawnlarin onune ve cikisa yol ----------------------- */
/**
 * Hedefler: her spawn'in (haritadaki + EXTRA_SPAWNS) onu - testler ve oyuncu
 * NPC'ye alttan, ayak + 20 px'ten yaklasir - ve cikis kapisinin ortasi.
 * Hedef kare kati olmamali (kayma yok) ve giristen yol olmali. Varis noktasinda
 * oyuncunun carpisma kutusu (10x6) da yurunur karelerde olmali (savrulma yok).
 */
const ulasilmayanlar = [];
function ulasilir(id) {
  const m = harita(id), g = izgara(id);
  const once = ulasilmayanlar.length;
  const giris = m.findEntry('from_outside');
  if (!giris) { ulasilmayanlar.push(`${id}: from_outside yok`); return false; }
  for (let ty = Math.floor((giris.y - 6) / TS); ty <= Math.floor((giris.y - 0.001) / TS); ty++) {
    for (let tx = Math.floor((giris.x - 5) / TS); tx <= Math.floor((giris.x + 5 - 0.001) / TS); tx++) {
      if (g.solid(tx, ty)) ulasilmayanlar.push(`${id}: varış noktasında (${tx},${ty}) katı`);
    }
  }
  const bas = kare(giris.x, giris.y - 1);
  const hedefler = [
    ...m.spawns.map((o) => { const a = spawnAyak(o); return { ad: `${o.kind} önü`, x: a.x, y: a.y + 20 }; }),
    ...(EXTRA_SPAWNS[id] || []).map((e) => ({ ad: `${e.kind} önü`, x: e.tx * TS + TS / 2, y: (e.ty + 1) * TS + 20 })),
    ...m.portals.filter((p) => p.to).map((p) => ({ ad: p.name, x: p.cx, y: p.cy })),
  ];
  for (const h of hedefler) {
    const [tx, ty] = kare(h.x, h.y);
    if (g.solid(tx, ty)) ulasilmayanlar.push(`${id}: ${h.ad} (${tx},${ty}) katı`);
    else if (!yolBul(id, ...bas, tx, ty)) ulasilmayanlar.push(`${id}: ${h.ad} (${tx},${ty}) yol yok`);
  }
  return ulasilmayanlar.length === once;
}
const ulasimSonuc = ICLER.map((id) => ulasilir(id));
ok('10.4 giristen her spawn komsusuna ve cikis kapisina yol var', ulasimSonuc.every(Boolean), ulasilmayanlar.join(', '));

/* --- 10.5 cerceve kati, ic alanin en az %70i yurunur -------------------- */
function cerceveKati(id) {
  const m = harita(id), W = m.width, H = m.height;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cerceve = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      if (cerceve && !m.collision[y * W + x]) return false;
    }
  }
  return true;
}
function yurunurOran(id) {
  const m = harita(id), g = izgara(id);
  let ic = 0, bos = 0;
  for (let y = 1; y < m.height - 1; y++) for (let x = 1; x < m.width - 1; x++) { ic++; if (!g.solid(x, y)) bos++; }
  return ic ? bos / ic : 0;
}
ok('10.5 cerceve kati, ic alanin en az %70i yurunur', ICLER.every((id) => cerceveKati(id) && yurunurOran(id) >= 0.7),
  ICLER.map((id) => `${id.replace('indoor_', '')} ${cerceveKati(id) ? '' : 'CERCEVE ACIK '}%${Math.round(yurunurOran(id) * 100)}`).join(', '));

/* 10.6 */
ok('10.6 kati esyalarin tabaninda carpisma var', ICLER.every((id) => tabanHatalari(harita(id)).length === 0),
  ICLER.flatMap((id) => tabanHatalari(harita(id)).map((h) => `${id}: ${h}`)).join(' | '));

/* --- 10.7 karo setleri -------------------------------------------------- */
const ZEMIN_TURLERI = new Set(['ahsap', 'tas', 'duvar_ahsap', 'duvar_tas']);
const gecersizKarolar = [];
function karolarGecerli(id) {
  const m = harita(id), j = ham(id);
  const once = gecersizKarolar.length;
  const zemin = katman(j, 'zemin'), duvar = katman(j, 'duvar');
  if (!zemin || !duvar) { gecersizKarolar.push(`${id}: zemin/duvar katmanı yok`); return false; }
  const zeminHatali = zemin.data.findIndex((g) => !g || setAdi(m, g) !== 'ic_zemin' || !ZEMIN_TURLERI.has(m.tileName(g)));
  if (zeminHatali >= 0) gecersizKarolar.push(`${id}: zemin (${zeminHatali % m.width},${Math.floor(zeminHatali / m.width)})`);
  const duvarHatali = duvar.data.findIndex((g) => g && (setAdi(m, g) !== 'ic_zemin' || m.tileName(g) !== 'duvar_kenar'));
  if (duvarHatali >= 0) gecersizKarolar.push(`${id}: duvar (${duvarHatali % m.width},${Math.floor(duvarHatali / m.width)})`);
  for (const o of m.objectLayers.nesneler || []) {
    if (setAdi(m, o.gid) !== 'meadow_nesne' || !o.tile?.image) gecersizKarolar.push(`${id}: nesne ${o.id} meadow_nesne'de değil`);
  }
  if (!(m.objectLayers.nesneler || []).length) gecersizKarolar.push(`${id}: hiç eşya yok`);
  return gecersizKarolar.length === once;
}
const karoSonuc = ICLER.map((id) => karolarGecerli(id));
ok('10.7 esya karolari meadow_nesne\'de, zemin karolari ic_zemin\'de', karoSonuc.every(Boolean), gecersizKarolar.join(' | '));

/* --- 10.8 uretec korumalari: gecici klasor + --hedef -------------------- */
/** node <args> proje kokunde: { kod, cikti } (cikis kodu sifir olmasa da firlatmaz). */
const calistir = (args) => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  return { kod: r.status, cikti: `${r.stdout}${r.stderr}` };
};
const sha = (dosya) => crypto.createHash('sha256').update(fs.readFileSync(dosya)).digest('hex');
let atlarMi = false, reddederMi = false, korumaAyrinti = '';
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-mekan-'));
  const dosya = (id) => path.join(klasor, `${id}.tmj`);
  for (const id of ICLER) fs.copyFileSync(abs(`assets/maps/${id}.tmj`), dosya(id));
  const hepsi = () => ICLER.map((id) => sha(dosya(id))).join();

  // a) --force yok: hepsi "atlandi", hicbiri degismez
  const once = hepsi();
  const r1 = calistir(['tools/gen-ic-mekan.js', '--hedef', klasor]);
  atlarMi = r1.kod === 0 && (r1.cikti.match(/atlandi/g) || []).length === ICLER.length && hepsi() === once;

  // b) --force: devredildi olan (Han) yazilmaz, cikis 1; digerleri yazilir (Demirci'nin esyalari geri gelir)
  const han = JSON.parse(fs.readFileSync(dosya('indoor_lodge'), 'utf8'));
  han.properties = [...(han.properties || []), { name: 'devredildi', type: 'bool', value: true }];
  fs.writeFileSync(dosya('indoor_lodge'), JSON.stringify(han));
  const demirci = JSON.parse(fs.readFileSync(dosya('indoor_smithy'), 'utf8'));
  const esyalar = katman(demirci, 'nesneler');
  if (esyalar) esyalar.objects = [];
  fs.writeFileSync(dosya('indoor_smithy'), JSON.stringify(demirci));
  const hanOnce = sha(dosya('indoor_lodge'));
  const r2 = calistir(['tools/gen-ic-mekan.js', '--force', '--hedef', klasor]);
  const demirciSonra = JSON.parse(fs.readFileSync(dosya('indoor_smithy'), 'utf8'));
  reddederMi = r2.kod === 1 && r2.cikti.includes('devredildi') && sha(dosya('indoor_lodge')) === hanOnce
    && (katman(demirciSonra, 'nesneler')?.objects || []).length > 0;
  korumaAyrinti = `--force yok: ${r1.kod} ${r1.cikti.trim().split('\n').slice(-1)} / --force: ${r2.kod} ${r2.cikti.trim().split('\n').filter((s) => s.includes('devredildi')).join(' ')}`;
  fs.rmSync(klasor, { recursive: true, force: true });
}
ok('10.8 --force olmadan yazmaz; devredildi --force ile de reddedilir', atlarMi && reddederMi, korumaAyrinti);

/* --- 10.9 ust koseler duvar yuzunun ustunde (Ruling 10) ----------------- */
/**
 * solUst/sagUst karolarinin ic taraflari saydam: altlarinda (zemin katmaninda)
 * duvar yuzu karosu (duvar_ahsap / duvar_tas) olmali. Arka duvarin yuzleri bu
 * yuzden 'zemin' katmaninin 0. satirindadir; 'duvar' katmani yalniz kenar ve kose.
 */
const koseHatalari = [];
for (const id of ICLER) {
  const m = harita(id), j = ham(id);
  const zemin = katman(j, 'zemin')?.data, duvar = katman(j, 'duvar')?.data;
  if (!zemin || !duvar) { koseHatalari.push(`${id}: zemin/duvar katmanı yok`); continue; }
  const ustKose = new Set([icKenarId('solUst'), icKenarId('sagUst')]);
  let sayi = 0;
  for (let i = 0; i < duvar.length; i++) {
    const bilgi = m.tileInfo(duvar[i]);
    if (!bilgi || bilgi.tileset?.def?.name !== 'ic_zemin' || !ustKose.has(bilgi.local)) continue;
    sayi++;
    const alt = m.tileName(zemin[i]);
    if (!alt.startsWith('duvar_')) koseHatalari.push(`${id}: üst köşe (${i % m.width},${Math.floor(i / m.width)}) altında duvar yüzü yok (${alt || 'boş'})`);
  }
  if (sayi < 2) koseHatalari.push(`${id}: ${sayi} üst köşe`);
}
ok('10.9 ust koselerin altinda zemin katmaninda duvar yuzu var', koseHatalari.length === 0, koseHatalari.join(' | '));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
