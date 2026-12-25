/**
 * YER NESNELERI - yer_nesne koleksiyonu: adlar, resimler, tabanlar, isiklar, iki parcali
 * kapilar, iskele ve yikik kopru gecitleri. Sunucu gerekmez; uretilmis
 * assets/tilesets/yer_nesne.tsj ve assets/sprites/dunya/* okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { execSync } from 'node:child_process';

import { decodePNG, encodePNG } from '../tools/png.js';
import { ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import { YER_NESNELER, KAPI_TASI_PARCALARI, MEZAR_KAPI_PARCALARI } from '../tools/dunya/yerNesneSeti.js';
import { nesneDosyalari } from '../tools/dunya/nesneYaz.js';
import { parseTaban, tabanHucreleri, siraAnahtari } from '../shared/nesne.js';
import { SURFACE, SURFACE_COLORS } from '../shared/surface.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Tarayicidaki "/shared/..." mutlak yollarini diske bagla (canli-gece.test.mjs ile ayni)
registerHooks({
  resolve: (belirtec, baglam, sonraki) => (belirtec.startsWith('/shared/') ? { url: pathToFileURL(ROOT + belirtec).href, shortCircuit: true } : sonraki(belirtec, baglam)),
});
const { emitKumeleri } = await import(pathToFileURL(`${ROOT}/client/js/canli/gece.js`).href);
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
/** Kosula uymayanlarin adlari; bos dizi = hepsi uyuyor. */
const uymayan = (dizi, f) => dizi.filter((a) => { try { return !f(a); } catch { return true; } });
const hepsi = (ad, dizi, f) => { const u = uymayan(dizi, f); ok(ad, dizi.length > 0 && u.length === 0, u.length ? `uymayan: ${u.join(', ')}` : ''); };

// --- beklenen liste (gorev taniminin adlari; baska ad yok) ---
const ADLAR = `magara_agzi yarasa_kovugu maden_agzi ray ray_dik maden_arabasi dikilitas dikilitas2 dikilitas_kirik dikilitas_devrik
  kapi_tasi_ayak kapi_tasi_ust sinir_tasi demir_damari demir_damari_k yikik_kule yikik_kulube harabe_arka harabe_yan harabe_yan2
  harabe_on harabe_on2 harabe_doseme kuru_kuyu devrik_araba yel_degirmeni oduncu_kulubesi agil_siginagi araba_duragi cadir_kirmizi
  cadir_krem cadir_deri yikik_kopru_k yikik_kopru_g tomruk_istifi kutuk_balta yemlik saman_yigini yol_levhasi iskele iskele_ucu sandal
  sandal_delik balik_askisi oturak_kutuk kamp_atesi deri_germe kirik_cit kirik_cit2 kirik_cit3 dev_iskelet dev_kafatasi kemik anit_mezar
  adak_heykeli mezar_kapi_direk mezar_kapi_kemer demir_cit demir_cit2 demir_cit_dik mezar_tasi mezar_tasi2 mezar_tasi3 mezar_tasi4
  kilicli_tas dev_mese devrik_dev_agac kargali_agac korkuluk bugday bugday2 balkabagi bostan_yabani sepet_kovan kutu_kovan gecit_diregi
  tas_bank`.split(/\s+/);

const TSJ = 'assets/tilesets/yer_nesne.tsj';
const ts = fs.existsSync(abs(TSJ)) ? oku(TSJ) : { tiles: [] };
const tile = (ad) => ts.tiles.find((t) => t.type === ad);
const p = (ad) => Object.fromEntries((tile(ad)?.properties || []).map((q) => [q.name, q.value]));
const png = (rel) => { const d = decodePNG(fs.readFileSync(abs(rel))); return { w: d.width, h: d.height, rgba: d.rgba }; };
const resimCache = new Map();
const resim = (ad) => {
  if (!resimCache.has(ad)) resimCache.set(ad, png(path.posix.join('assets/tilesets', tile(ad).image)));
  return resimCache.get(ad);
};
const alfa = (r, x, y) => r.rgba[(y * r.w + x) * 4 + 3];

// --- 1.1 adlar ---
ok('1.1 tablo ve tsj adlari tam liste', ADLAR.length === 77 && JSON.stringify(YER_NESNELER.map((n) => n.ad).sort()) === JSON.stringify([...ADLAR].sort())
  && JSON.stringify(ts.tiles.map((t) => t.type).sort()) === JSON.stringify([...ADLAR].sort()), `${ts.tiles.length}/${ADLAR.length} karo`);
const digerleri = new Set(['meadow_nesne', 'bolge_nesne'].flatMap((s) => oku(`assets/tilesets/${s}.tsj`).tiles.map((t) => t.type)));
hepsi('1.1b adlar meadow_nesne ve bolge_nesne ile cakismaz', ADLAR, (a) => !digerleri.has(a));

// --- 1.2 resimler ---
hepsi('1.2 her karonun resmi var; genislik kare sayisina bolunur, olcu tsj ile ayni', ADLAR, (a) => {
  const t = tile(a), r = resim(a), { kare } = p(a);
  return Number.isInteger(kare) && r.w % kare === 0 && r.w / kare === t.width && r.h === t.height && t.imagewidth === r.w && t.imageheight === r.h;
});
hepsi('1.2b yuzey maskesi yalniz yuzey=true olanda ve ayni olcude', ADLAR, (a) => {
  const rel = `assets/sprites/dunya/${a}.yuzey.png`;
  if (!tile(a)) return false;
  if (!p(a).yuzey) return !fs.existsSync(abs(rel));
  const m = png(rel); return m.w === resim(a).w && m.h === resim(a).h;
});

// --- 1.3 tabanlar ---
const TABANLI = ADLAR.filter((a) => p(a).taban);
hepsi('1.3 tabanli nesnede engel (bilinen tur) ya da yurunur var; engel tabansiz olmaz', ADLAR, (a) => {
  const o = p(a);
  if (!tile(a) || (o.engel && !o.taban)) return false;
  return !o.taban || ENGEL_TURLERI.includes(o.engel) || o.yurunur === true;
});
hepsi('1.3b taban resmin icinde', TABANLI, (a) => {
  const b = parseTaban(p(a).taban), t = tile(a);
  return b.w > 0 && b.h > 0 && b.dx >= -t.width / 2 && b.dx + b.w <= t.width / 2 && b.dy >= -t.height && b.dy + b.h <= 0;
});
/** Butun karelerde resmin alt 20 satirindaki opak piksellerin [sol, sag) araligi, ayak ortasina gore. */
const ayakEni = (a) => {
  const r = resim(a), w = tile(a).width;
  let sol = Infinity, sag = -Infinity;
  for (let y = Math.max(0, r.h - 20); y < r.h; y++) for (let x = 0; x < r.w; x++) if (alfa(r, x, y) === 255) { sol = Math.min(sol, x % w - w / 2); sag = Math.max(sag, x % w - w / 2 + 1); }
  return [sol, sag];
};
hepsi('1.3c engelli taban cizimin ayagindan en cok 4 px tasar', TABANLI.filter((a) => !p(a).yurunur), (a) => {
  const b = parseTaban(p(a).taban), [sol, sag] = ayakEni(a);
  return b.dx >= sol - 4 && b.dx + b.w <= sag + 4;
});

// --- 1.4 isik ---
const turler = new Map(oku('data/lights.json').types.map((t) => [t.id, t]));
const ISIKLI = { maden_agzi: 'lantern', araba_duragi: 'lantern', kamp_atesi: 'firepit', adak_heykeli: 'cigdem' };
ok('1.4 isikli nesneler ve turleri', ADLAR.filter((a) => p(a).isik).sort().join() === Object.keys(ISIKLI).sort().join()
  && Object.entries(ISIKLI).every(([a, t]) => p(a).isik === t && turler.has(t)));
const cigdem = turler.get('cigdem');
ok('1.4b cigdem isik turu', !!cigdem && cigdem.name === 'Çiğdem Işığı' && cigdem.radius === 64 && cigdem.color === '#c9b2ff' && cigdem.weatherProof === true);
/** Nesneyi ayagi (x, y) olacak sekilde koyar. */
const koy = (ad, x, y) => { const t = tile(ad), o = p(ad); return { ad, x, y, w: t.width, h: t.height, tabanPx: parseTaban(o.taban), derinlik: o.derinlik || 0 }; };
hepsi('1.4c isigin karesi nesnenin kendi duvar tabaninda degil', Object.keys(ISIKLI), (a) => [[160, 320], [168, 328]].every(([x, y]) => {
  const o = p(a), isik = `${Math.floor(x / 16)},${Math.floor((y - (o.isikY || 0)) / 16)}`;
  return o.engel !== 'duvar' || !tabanHucreleri(koy(a, x, y), 16).some(([sx, sy]) => `${sx},${sy}` === isik);
}));
/** Yuzey maskesinin ilk karesindeki EMIT kumeleri (oyunun kendi kumeleyicisi). */
const kumeler = (a) => {
  const m = png(`assets/sprites/dunya/${a}.yuzey.png`), emit = SURFACE_COLORS[SURFACE.EMIT];
  const sinif = new Uint8Array(m.w * m.h);
  for (let i = 0; i < sinif.length; i++) if (m.rgba[i * 4 + 3] && emit.every((v, k) => m.rgba[i * 4 + k] === v)) sinif[i] = SURFACE.EMIT;
  return emitKumeleri(sinif, m.w, 0, tile(a).width, m.h).length;
};
for (const a of ['maden_agzi', 'araba_duragi', 'kamp_atesi', 'adak_heykeli']) ok(`1.4d ${a}: tam 1 isik kumesi`, !!tile(a) && kumeler(a) === 1, tile(a) ? `${kumeler(a)}` : '');
for (const a of ['yel_degirmeni', 'oduncu_kulubesi']) ok(`1.4e ${a}: en az 1 pencere isigi`, !!tile(a) && kumeler(a) >= 1, tile(a) ? `${kumeler(a)}` : '');
hepsi('1.4f isiksiz yikintida yuzey yok', ['yikik_kule', 'yikik_kulube', 'harabe_arka', 'anit_mezar'], (a) => !!tile(a) && !p(a).yuzey);

// --- 1.5 kenarda kesik piksel yok ---
const DOSENEN = ['ray', 'ray_dik', 'harabe_doseme', 'iskele', 'iskele_ucu', 'yikik_kopru_k', 'yikik_kopru_g', 'demir_cit', 'demir_cit2', 'bugday', 'bugday2'];
hepsi('1.5 her karenin sol, sag ve ust kenari opak pikselsiz (dosenen parcalar haric)', ADLAR.filter((a) => !DOSENEN.includes(a)), (a) => {
  const r = resim(a), w = tile(a).width;
  for (let ox = 0; ox < r.w; ox += w) {
    for (let y = 0; y < r.h; y++) if (alfa(r, ox, y) === 255 || alfa(r, ox + w - 1, y) === 255) return false;
    for (let x = 0; x < w; x++) if (alfa(r, ox + x, 0) === 255) return false;
  }
  return true;
});

// --- 1.6 kapilar ---
for (const [ad, parcalar] of [['kapi tasi', KAPI_TASI_PARCALARI], ['mezar kapisi', MEZAR_KAPI_PARCALARI]]) {
  const ust = parcalar.filter((q) => !p(q.ad).taban), ayak = parcalar.filter((q) => p(q.ad).taban);
  ok(`1.6 ${ad}: iki ayak, bir ust; ustun tabani ve engeli yok, soluk`, parcalar.every((q) => tile(q.ad)) && ayak.length === 2 && ust.length === 1
    && !p(ust[0].ad).engel && p(ust[0].ad).soluk === true);
  ok(`1.6b ${ad}: ust parca ayaklarin ustune cizilir`, ust.length === 1 && ayak.every((q) => siraAnahtari(koy(q.ad, 0, q.dy)) < siraAnahtari(koy(ust[0].ad, 0, ust[0].dy))));
  ok(`1.6c ${ad}: ayak satirinda en az 2 yan yana bos karo`, [0, 3, 6].every((alt) => {
    const cx = 20 * 16, y = 20 * 16 + alt, satir = 19;
    const dolu = [...new Set(ayak.flatMap((q) => tabanHucreleri(koy(q.ad, cx + q.dx, y + q.dy), 16)).filter(([, sy]) => sy === satir).map(([sx]) => sx))].sort((a, b) => a - b);
    return dolu.length >= 2 && dolu.some((sx, i) => i > 0 && sx - dolu[i - 1] - 1 >= 2);
  }));
}

// --- 1.7 iskele ve yikik kopru ---
hepsi('1.7 iskele tabani 3 x 2 karo, yer ve yurunur', ['iskele', 'iskele_ucu'], (a) => p(a).yer === true && p(a).yurunur === true && [160, 165, 168].every((x) => {
  const h = tabanHucreleri(koy(a, x, 320), 16);
  return h.length === 6 && new Set(h.map(([sx]) => sx)).size === 3 && new Set(h.map(([, sy]) => sy)).size === 2;
}));
hepsi('1.7b yikik kopru: tabandaki her karonun merkezi opak tahta', ['yikik_kopru_k', 'yikik_kopru_g'], (a) => p(a).yer === true && p(a).yurunur === true && [160, 168].every((x) => {
  const r = resim(a), h = tabanHucreleri(koy(a, x, 320), 16);
  return h.length >= 6 && h.every(([sx, sy]) => alfa(r, sx * 16 + 8 - (x - r.w / 2), sy * 16 + 8 - (320 - r.h)) === 255);
}));

// --- 1.8 bugday boyu ---
hepsi('1.8 bugday en cok 18 px (gece zemin susu), 3 kare, sallan ot, egilir, tabansiz', ['bugday', 'bugday2'], (a) => {
  const o = p(a); return tile(a).height <= 18 && o.kare === 3 && o.sallan === 'ot' && o.egilir === true && !o.taban;
});

// --- 1.9 belirlenimci uretim ---
const diskle = (rel, tuval) => fs.existsSync(abs(rel)) && Buffer.from(encodePNG(tuval.w, tuval.h, tuval.d)).equals(fs.readFileSync(abs(rel)));
const { YER_NESNELER: IKINCI } = await import('../tools/dunya/yerNesneSeti.js?ikinci');
const farkli = IKINCI.flatMap((n) => nesneDosyalari(n)).filter(({ rel, tuval }) => !diskle(rel, tuval)).map(({ rel }) => rel);
ok('1.9 ikinci uretim diskteki ile ayni bayt', farkli.length === 0, farkli.length ? `farkli/eksik: ${farkli.length}, ilk: ${farkli[0]}` : '');
const KAYNAK = ['tools/dunya/yerNesneSeti.js', 'tools/gen-yer-nesne.js', ...['ortak', 'tas', 'yikinti', 'ahsap', 'kemik', 'doga'].map((m) => `tools/dunya/yer/${m}.js`)];
hepsi('1.9b kaynakta Math.random yok', KAYNAK, (f) => !fs.readFileSync(abs(f), 'utf8').includes('Math.random'));
ok('1.9c --force olmadan yazmaz', (() => {
  if (!tile('yikik_kule')) return false;
  const dosyalar = [TSJ, 'assets/sprites/dunya/yikik_kule.png'], once = dosyalar.map((r) => fs.statSync(abs(r)).mtimeMs);
  const cikti = execSync('node tools/gen-yer-nesne.js', { cwd: ROOT, encoding: 'utf8' });
  return cikti.includes('atlandı') && dosyalar.every((r, i) => fs.statSync(abs(r)).mtimeMs === once[i]);
})());

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
