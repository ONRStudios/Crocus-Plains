/**
 * IC MEKANLAR (Gorsel 3 / 2. alt parca, Gorev 10) - sunucu gerekmez.
 *
 * On ic mekan (assets/maps/indoor_*.tmj) tools/gen-ic-mekan.js ile yeni
 * tarzda kuruldu: ic_zemin karolari, meadow_nesne esyalari, iki carpisma
 * katmani. Kullanici Tiled'da duzenledikten sonra da bu test kosar.
 *
 * tests/fixtures/ic-mekan-oncesi.json yeni haritalar uretilmeden ONCE bugunku
 * dosyalardan yazildi (eski kayit, DEGISMEZ): olcu, sahne ozellikleri, zonlar,
 * spawnlar ve kiralik binalarin parselleri. Olcusu degismeyen sahnede (Kale,
 * kiraliklar) bunlar AYNEN korunmali (kapilar, varis noktalari, kiracilik
 * bunlara bagli). Tarifte kendi olcusu (`boyut`) olan sahnede zon ve spawn
 * ADLARI, turleri ve ozellikleri ayni kalir; zonlar formulle, spawnlar tariften
 * yeniden konumlanir (10.1b, 10.1c, 10.12).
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
import { IC_TARIF } from '../tools/dunya/icMekanTarif.js';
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
/** Tarifteki oda olcusu (`boyut`); yoksa fiksturdeki eski olcu. */
const boyutOf = (id) => IC_TARIF[id]?.boyut || [FIKSTUR[id].width, FIKSTUR[id].height];
const olcuDegisir = (id) => !!FIKSTUR[id] && (boyutOf(id)[0] !== FIKSTUR[id].width || boyutOf(id)[1] !== FIKSTUR[id].height);
const KUCULEN = ICLER.filter(olcuDegisir);
const AYNI_OLCU = ICLER.filter((id) => !olcuDegisir(id));

const farklar = [];
for (const id of AYNI_OLCU) {
  if (!FIKSTUR[id]) { farklar.push(`${id}: fiksturde yok`); continue; }
  const a = ozet(id), b = fiksturOzet(FIKSTUR[id]);
  const anahtarlar = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const degisen = anahtarlar.filter((k) => !esitJson(a[k], b[k]));
  if (degisen.length) farklar.push(`${id}: ${degisen.join(', ')}`);
}
const fazlaFikstur = Object.keys(FIKSTUR).filter((id) => !ICLER.includes(id));
if (fazlaFikstur.length) farklar.push(`fiksturde fazla: ${fazlaFikstur.join(', ')}`);

ok('10.1 olcusu degismeyen sahnede olcu, ozellikler, zonlar, spawnlar, parseller fiksturla AYNI', farklar.length === 0
  && AYNI_OLCU.every((id) => esitJson(ozet(id), fiksturOzet(FIKSTUR[id]))), `${AYNI_OLCU.length} sahne ${farklar.join(' | ')}`);

/* --- 10.1b oda olculeri: Kale ve kiraliklar buyuk kalir, digerleri kuculur ---
 * Kullanici karari (2026-12-09): ic mekanlar ayni olcude olmak zorunda degil;
 * Kale buyuk kalir, kiralik binalarin parseli esit kalmali (kiraci alani oyun
 * kurali), digerleri kuculur ve daha dolu gorunur. W cift: kapi formulu. */
const BUYUK_KALAN = ['indoor_town_hall', 'indoor_rent_west', 'indoor_rent_east', 'indoor_rent_south'];
const olcuHatalari = [];
for (const id of ICLER) {
  const [W, H] = boyutOf(id), j = ham(id);
  if (j.width !== W || j.height !== H) olcuHatalari.push(`${id}: harita ${j.width}x${j.height}, tarif ${W}x${H}`);
  if (BUYUK_KALAN.includes(id)) {
    if (olcuDegisir(id)) olcuHatalari.push(`${id}: olcusu degismemeli`);
    continue;
  }
  const f = FIKSTUR[id];
  if (!(W < f.width && H < f.height)) olcuHatalari.push(`${id}: kuculmedi (${f.width}x${f.height} -> ${W}x${H})`);
  if (W % 2) olcuHatalari.push(`${id}: genislik tek (${W}) - kapi formulu cift ister`);
}
ok('10.1b Kale ve kiraliklar ayni olcude, digerleri kuculdu (W cift); harita olcusu tarifle ayni', olcuHatalari.length === 0,
  olcuHatalari.join(' | ') || KUCULEN.map((id) => `${id.replace('indoor_', '')} ${FIKSTUR[id].width}x${FIKSTUR[id].height}->${boyutOf(id).join('x')}`).join(', '));

/* --- 10.1c kuculen sahnede zon/spawn kimligi ayni, zonlar formulde, hepsi oda icinde --- */
/** Zon formulu (W x H oda, duvarlar dahil): varis noktalari ve cikis kapisi. */
const zonFormulu = (ad, W, H) => ({
  from_outside: { x: (W / 2) * TS, y: (H - 4) * TS, width: 0, height: 0 },
  player_start: { x: (W / 2) * TS, y: (H - 4) * TS, width: 0, height: 0 },
  exit_door: { x: (W / 2 - 1) * TS, y: (H - 2.5) * TS, width: 32, height: 32 },
}[ad]);
/** Konumsuz ozet: kimlik, ad, tur, nokta mi, ozellikler. */
const KIMLIK = ['id', 'name', 'type', 'point', 'properties'];
const kimlikOzet = (liste) => nesneListesi(liste).map((o) => Object.fromEntries(KIMLIK.filter((k) => k in o).map((k) => [k, o[k]])));
const propsOf = (o) => Object.fromEntries((o.properties || []).map((p) => [p.name, p.value]));

/**
 * Olcusu degisen sahnenin ham haritasi (j) icin hatalar. spawnTariften: spawn
 * ayaklari tarifteki `spawnlar` ile birebir mi (uretec testi); yoksa yalniz oda
 * icinde mi (Tiled'da tasinmis olabilir).
 */
function kuculenHatalari(id, j, { spawnTariften = false } = {}) {
  const out = [], f = FIKSTUR[id], [W, H] = boyutOf(id);
  if (j.width !== W || j.height !== H) out.push(`${id}: olcu ${j.width}x${j.height}, tarif ${W}x${H}`);
  for (const k of ['sceneId', 'displayName', 'ambient']) if (ozellik(j, k) !== f.properties[k]) out.push(`${id}: ${k} degisti`);
  if (j.backgroundcolor !== f.backgroundcolor) out.push(`${id}: backgroundcolor degisti`);
  const zones = katman(j, 'zones')?.objects || [], spawns = katman(j, 'spawns')?.objects || [];
  if (!esitJson(kimlikOzet(zones), kimlikOzet(f.zones))) out.push(`${id}: zon kimlikleri/adlari/ozellikleri fiksturden farkli`);
  if (!esitJson(kimlikOzet(spawns), kimlikOzet(f.spawns))) out.push(`${id}: spawn kimlikleri/adlari/ozellikleri fiksturden farkli`);
  if ((katman(j, 'plots')?.objects || []).length) out.push(`${id}: parsel var (yalniz kiraliklarda olur)`);
  // Ayak (ya da dikdortgenin ortasi) zeminde: 1..W-2 sutun, 1..H-2 satir
  const zeminde = (x, y) => {
    const tx = Math.floor(x / TS), ty = Math.floor((y - 1) / TS);
    return tx >= 1 && tx <= W - 2 && ty >= 1 && ty <= H - 2;
  };
  for (const z of zones) {
    const b = zonFormulu(z.name, W, H);
    if (!b) { out.push(`${id}: ${z.name} zonunun formulu yok`); continue; }
    if (['x', 'y', 'width', 'height'].some((k) => (z[k] || 0) !== b[k])) {
      out.push(`${id}: ${z.name} (${z.x},${z.y} ${z.width}x${z.height}) formulde degil (${b.x},${b.y} ${b.width}x${b.height})`);
    }
    const w = z.width || 0, h = z.height || 0;
    if (z.x < 0 || z.y < 0 || z.x + w > W * TS || z.y + h > H * TS || !zeminde(z.x + w / 2, z.y + h / 2)) {
      out.push(`${id}: ${z.name} oda icinde degil`);
    }
  }
  const tarif = IC_TARIF[id]?.spawnlar || {};
  for (const s of spawns) {
    const a = spawnAyak({ ...s, props: propsOf(s) });
    if (!zeminde(a.x, a.y)) out.push(`${id}: ${s.name} (${a.x},${a.y}) oda icinde degil`);
    if (!spawnTariften) continue;
    const t = tarif[s.name];
    if (!t) out.push(`${id}: ${s.name} tarifin spawnlar listesinde yok`);
    else if (a.x !== t[0] * TS + TS / 2 || a.y !== (t[1] + 1) * TS) out.push(`${id}: ${s.name} (${a.x},${a.y}) tarifteki ayakta (${t}) degil`);
  }
  return out;
}
const kuculenSorun = KUCULEN.flatMap((id) => kuculenHatalari(id, ham(id)));
ok('10.1c kuculen sahnede zon/spawn adlari, turleri, ozellikleri ayni; zonlar formulde; hepsi oda icinde',
  KUCULEN.length > 0 && kuculenSorun.length === 0, kuculenSorun.join(' | ') || (KUCULEN.length ? `${KUCULEN.length} sahne` : 'kuculen sahne yok'));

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

/* --- 10.10 Han: sandalyeli yemek masalari, ocak, yataklar, dokuma tezgahi --- */
/**
 * Kullanici: "Handa masa sayisi daha cok olmali". Sandalyeli masa: tabaninin
 * satirinda, hemen solunda ya da saginda bir sandalye tabani olan ic_masa
 * (sandalyeler yandan cizili, masaya yandan bakar).
 */
function hanOzeti() {
  const m = harita('indoor_lodge'), ns = nesneleriCoz(m), out = [];
  const tur = (ad) => ns.filter((n) => n.ad === ad);
  const sandalyeHucreleri = tur('ic_sandalye').flatMap((n) => tabanHucreleri(n));
  const sandalyeli = tur('ic_masa').filter((ms) => {
    const h = tabanHucreleri(ms), satirlar = new Set(h.map(([, y]) => y));
    const sol = Math.min(...h.map(([x]) => x)) - 1, sag = Math.max(...h.map(([x]) => x)) + 1;
    return sandalyeHucreleri.some(([x, y]) => satirlar.has(y) && (x === sol || x === sag));
  }).length;
  if (sandalyeli < 5) out.push(`${sandalyeli} sandalyeli masa (${tur('ic_masa').length} masa) - en az 5`);
  if (tur('ic_ocak').length < 1) out.push('ocak yok');
  if (tur('ic_yatak').length < 2) out.push(`${tur('ic_yatak').length} yatak - en az 2`);
  if (!m.spawns.some((s) => s.kind === 'station_loom')) out.push('dokuma tezgahi (station_loom) yok');
  if (!tur('fici').length) out.push('fıçı yok');
  if (!tur('ic_hali_k').length && !tur('ic_hali_b').length) out.push('halı yok');
  return { out, ayrinti: `${sandalyeli} sandalyeli masa, ${tur('ic_sandalye').length} sandalye, ${tur('ic_yatak').length} yatak, ${tur('fici').length} fıçı` };
}
const han = hanOzeti();
ok('10.10 Han: en az 5 sandalyeli masa, ocak, 2 yatak, dokuma tezgahi, fici ve hali', han.out.length === 0, han.out.join(' | ') || han.ayrinti);

/* --- 10.11 kuculen oda esyasiz kalmaz ----------------------------------- */
/**
 * Esik: kuculmeden onceki tarifin (HEAD a0280bb, tools/dunya/icMekanTarif.js)
 * esya sayilari - fikstur esya kaydi tutmaz. Kuculen oda en az bu kadar esya
 * tasir; oda kuculdugu icin esya yogunlugu (esya / ic kare) artar.
 */
const ESKI_ESYA = {
  indoor_lodge: 26, indoor_smithy: 16, indoor_general_shop: 21,
  indoor_kitchen: 18, indoor_seed_shop: 27, indoor_butcher: 16,
};
const esyaSayisi = (id) => (katman(ham(id), 'nesneler')?.objects || []).length;
const icKare = (W, H) => (W - 2) * (H - 2);
const azalan = Object.keys(ESKI_ESYA).filter((id) => esyaSayisi(id) < ESKI_ESYA[id]);
ok('10.11 kuculen her odada esya sayisi eskisinden az degil', azalan.length === 0, Object.keys(ESKI_ESYA).map((id) => {
  const f = FIKSTUR[id], j = ham(id);
  const once = ESKI_ESYA[id] / icKare(f.width, f.height), sonra = esyaSayisi(id) / icKare(j.width, j.height);
  return `${id.replace('indoor_', '')} ${ESKI_ESYA[id]}->${esyaSayisi(id)} (yogunluk ${once.toFixed(2)}->${sonra.toFixed(2)})`;
}).join(', '));

/* --- 10.12 uretec eski olcudeki haritayi tarif olcusune kurar ----------- */
/**
 * Gecici klasore fiksturden ESKI olcude asgari haritalar (olcu, ozellikler,
 * zones/spawns/plots) yazilir, uretec --force --hedef ile kosar:
 *   a) olcusu degisen sahne tarif olcusunde; zonlar formulde, spawnlar
 *      tarifteki ayakta, kimlikler ve ozellikler ayni; olcusu degismeyende
 *      zon/spawn/parsel aynen
 *   b) olcusu degisen sahnede tarifte yeri olmayan bir spawn: harita yazilmaz
 */
const eskiHarita = (id, ekSpawn = []) => {
  const f = FIKSTUR[id];
  const nesneKatmani = (name, objects) => ({ type: 'objectgroup', name, objects: structuredClone(objects) });
  return {
    type: 'map', width: f.width, height: f.height, tilewidth: TS, tileheight: TS, backgroundcolor: f.backgroundcolor,
    properties: Object.entries(f.properties).map(([name, value]) => ({ name, type: 'string', value })),
    layers: [nesneKatmani('zones', f.zones), nesneKatmani('spawns', [...f.spawns, ...ekSpawn]),
      ...(f.plots ? [nesneKatmani('plots', f.plots)] : [])],
  };
};
const boyutHatalari = [];
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-mekan-boyut-'));
  const dosya = (id) => path.join(klasor, `${id}.tmj`);
  const okuGecici = (id) => JSON.parse(fs.readFileSync(dosya(id), 'utf8'));
  for (const id of ICLER) fs.writeFileSync(dosya(id), JSON.stringify(eskiHarita(id)));

  // a)
  const r1 = calistir(['tools/gen-ic-mekan.js', '--force', '--hedef', klasor]);
  if (r1.kod !== 0) boyutHatalari.push(`a) cikis ${r1.kod}: ${r1.cikti.trim().split('\n').filter((s) => s.includes('!')).join(' ')}`);
  if (!KUCULEN.length) boyutHatalari.push('a) olcusu degisen sahne yok (tarifte boyut yok)');
  for (const id of KUCULEN) boyutHatalari.push(...kuculenHatalari(id, okuGecici(id), { spawnTariften: true }).map((h) => `a) ${h}`));
  for (const id of AYNI_OLCU) {
    const j = okuGecici(id), f = FIKSTUR[id];
    for (const k of ['zones', 'spawns', 'plots']) {
      if (!esitJson(nesneListesi(katman(j, k)?.objects || []), nesneListesi(f[k] || []))) boyutHatalari.push(`a) ${id}: ${k} aynen korunmadi`);
    }
    if (j.width !== f.width || j.height !== f.height) boyutHatalari.push(`a) ${id}: olcu degisti`);
  }

  // b)
  const hedef = KUCULEN.at(-1);
  if (hedef) {
    const fazla = { id: 1999, name: 'npc_fazla', type: 'spawn', x: 40, y: 40, width: 0, height: 0, point: true,
      properties: [{ name: 'kind', type: 'string', value: 'npc_merchant' }] };
    fs.writeFileSync(dosya(hedef), JSON.stringify(eskiHarita(hedef, [fazla])));
    const once = sha(dosya(hedef));
    const r2 = calistir(['tools/gen-ic-mekan.js', '--force', '--hedef', klasor]);
    if (!(r2.kod === 1 && r2.cikti.includes('npc_fazla') && sha(dosya(hedef)) === once)) {
      boyutHatalari.push(`b) ${hedef}: tarifte yeri olmayan spawn reddedilmedi (cikis ${r2.kod})`);
    }
  }
  fs.rmSync(klasor, { recursive: true, force: true });
}
ok('10.12 uretec eski olcudeki haritayi tarif olcusune kurar; yeri olmayan spawn reddedilir', boyutHatalari.length === 0,
  boyutHatalari.join(' | ') || `${KUCULEN.length} sahne yeniden olculendi`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
