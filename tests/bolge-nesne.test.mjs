/**
 * BUYUK BOLGENIN NESNELERI - bolge_nesne koleksiyonu: adlar, ozellikler, resimler,
 * birlikte konan parcalar (genis kopru, sur kapisi) ve yeni cam. Sunucu gerekmez;
 * uretilmis assets/tilesets/bolge_nesne.tsj ve assets/sprites/dunya/* okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG, encodePNG } from '../tools/png.js';
import { cam } from '../tools/dunya/nesne.js';
import { ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import * as SET from '../tools/dunya/bolgeNesneSeti.js';
import { nesneDosyalari } from '../tools/dunya/nesneYaz.js';
import { parseTaban, tabanHucreleri } from '../shared/nesne.js';

const { BOLGE_NESNELER, KAPI_DIREKLERI, KAPI_YANI, KOPRU_BASI_YERI, KULE_ALT } = SET;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
/** Kosula uymayanlarin adlari; bos dizi = hepsi uyuyor. */
const uymayan = (dizi, f) => dizi.filter((a) => { try { return !f(a); } catch { return true; } });
const hepsi = (ad, dizi, f) => { const u = uymayan(dizi, f); ok(ad, u.length === 0, u.length ? `uymayan: ${u.join(', ')}` : ''); };

// --- beklenen liste (gorev taniminin adlari; baska ad yok) ---
const AGAC = ['yaban_mese', 'yaban_mese2', 'cam_buyuk', 'akasya', 'akasya2'], KURU = ['kuru_agac', 'kuru_agac2'];
const CICEK = ['gelincik', 'lavanta', 'kantaron', 'aycicegi'], KURU_OT = ['kuru_ot', 'kuru_ot2'];
const KIYI = ['kabuk', 'kabuk2', 'suruklenmis_dal'];
const GECIT = ['merdiven_tas', 'rampa4', 'rampa5', 'esik5', 'esik_dik4', 'esik_dik5'];
const KOPRU = ['kopru_genis_arka', 'kopru_genis_on', 'kopru_basi'];
const SUR_YATAY = ['sur_yatay', 'sur_yatay2'], SUR_DIKEY = ['sur_dikey', 'sur_dikey2', 'sur_dikey3'];
const SUR = [...SUR_YATAY, ...SUR_DIKEY, 'sur_kule', 'sur_direk'];
const ADLAR = [...AGAC, ...KURU, ...CICEK, ...KURU_OT, 'bozkir_calisi', ...KIYI, 'sebze_bahcesi', ...GECIT, 'selale', ...KOPRU, ...SUR, 'sur_kapi'];

const TSJ = 'assets/tilesets/bolge_nesne.tsj';
const ts = fs.existsSync(abs(TSJ)) ? oku(TSJ) : { tiles: [] };
const tile = (ad) => ts.tiles.find((t) => t.type === ad);
const p = (ad) => Object.fromEntries((tile(ad)?.properties || []).map((q) => [q.name, q.value]));
const tip = (ad, ozellik) => tile(ad).properties.find((q) => q.name === ozellik)?.type;
const png = (rel) => { const d = decodePNG(fs.readFileSync(abs(rel))); return { w: d.width, h: d.height, rgba: d.rgba }; };
const resimCache = new Map();
const resim = (ad) => {
  if (!resimCache.has(ad)) resimCache.set(ad, png(path.posix.join('assets/tilesets', tile(ad).image)));
  return resimCache.get(ad);
};
const alfa = (r, x, y) => r.rgba[(y * r.w + x) * 4 + 3];
const olcu = (ad, w, h) => tile(ad).width === w && tile(ad).height === h;

// --- 2.1 adlar ve resimler ---
ok('2.1 tablo ve tsj adlari tam liste', JSON.stringify([...BOLGE_NESNELER.map((n) => n.ad)].sort()) === JSON.stringify([...ADLAR].sort())
  && JSON.stringify(ts.tiles.map((t) => t.type).sort()) === JSON.stringify([...ADLAR].sort()), `${ts.tiles.length}/${ADLAR.length} karo`);
hepsi('2.1b her karonun resmi var; genislik kare sayisina bolunur, olcu tsj ile ayni', ADLAR, (a) => {
  const t = tile(a), r = resim(a), { kare } = p(a);
  return Number.isInteger(kare) && r.w % kare === 0 && r.w / kare === t.width && r.h === t.height && t.imagewidth === r.w && t.imageheight === r.h;
});
hepsi('2.1c yuzey maskesi yalniz yuzey=true olanda ve ayni olcude', ADLAR, (a) => {
  const rel = `assets/sprites/dunya/${a}.yuzey.png`;
  if (!tile(a)) return false;
  if (!p(a).yuzey) return !fs.existsSync(abs(rel));
  const m = png(rel); return m.w === resim(a).w && m.h === resim(a).h;
});

// --- 2.2 ozellikler ---
hepsi('2.2a agaclar: 3 kare, sallan agac, soluk, yaprak, govde', AGAC, (a) => {
  const o = p(a); return o.kare === 3 && o.sallan === 'agac' && o.soluk === true && o.canli === 'yaprak' && o.engel === 'govde' && parseTaban(o.taban);
});
hepsi('2.2b kuru agaclar: 1 kare, soluk, govde, sallanmaz', KURU, (a) => {
  const o = p(a); return o.kare === 1 && o.soluk === true && o.engel === 'govde' && parseTaban(o.taban) && !o.sallan && !o.canli;
});
hepsi('2.2c cicekler: 3 kare, sallan ot, egilir, kelebek, ari', CICEK, (a) => {
  const o = p(a); return o.kare === 3 && o.sallan === 'ot' && o.egilir === true && o.canli === 'kelebek' && o.ari === true && tip(a, 'ari') === 'bool' && !o.taban;
});
hepsi('2.2d kuru otlar: cekirge, egilir (egilme icin 3 kare)', KURU_OT, (a) => {
  const o = p(a); return o.cekirge === true && tip(a, 'cekirge') === 'bool' && o.egilir === true && o.kare >= 3 && !o.taban;
});
hepsi('2.2e yere yatanlar: kabuklar ve bahce yer; dal engelsiz', [...KIYI, 'sebze_bahcesi'], (a) => !p(a).engel && !p(a).taban && (a === 'suruklenmis_dal' || p(a).yer === true));
hepsi('2.2f gecitler: yer, yurunur, tabansiz', GECIT, (a) => { const o = p(a); return o.yer === true && o.yurunur === true && !o.taban && !o.engel; });
ok('2.2g selale: 3 kare, yer, 200 ms', p('selale').kare === 3 && p('selale').yer === true && p('selale').kareMs === 200 && !p('selale').sallan);
hepsi('2.2h surlar duvar engelli, tabanli', SUR, (a) => p(a).engel === 'duvar' && parseTaban(p(a).taban));
ok('2.2i sur_kapi tabansiz ve engelsiz (altindan gecilir), oyuncuyu orterse soluklasir', !!tile('sur_kapi') && !p('sur_kapi').taban && !p('sur_kapi').engel && p('sur_kapi').soluk === true);
hepsi('2.2j engel ENGEL_TURLERI icinden ve yalniz tabanla', ADLAR, (a) => { const o = p(a); return !!tile(a) && (!o.engel || (ENGEL_TURLERI.includes(o.engel) && !!parseTaban(o.taban))); });
ok('2.2k olculer: yatay 32x48, dikey 16x48, kule 52x96', !!tile('sur_kule') && SUR_YATAY.every((a) => olcu(a, 32, 48)) && SUR_DIKEY.every((a) => olcu(a, 16, 48)) && olcu('sur_kule', 52, 96));

// --- 2.3 havada durmaz: resmin alt satiri bos degil, saydam olmayan cizim de dibe yakin ---
// (yer golgesi yari saydamdir ve govdenin altina tasar; kapi kirisi tanimi geregi havadadir, asagida kapinin butunu olculur)
const satirda = (r, y, esik) => { for (let x = 0; x < r.w; x++) if (alfa(r, x, y) >= esik) return true; return false; };
hepsi('2.3 agac, kule, direk, kopru yere basar', [...AGAC, ...KURU, 'sur_kule', 'sur_direk', ...SUR_YATAY, ...SUR_DIKEY, ...KOPRU], (a) => {
  const r = resim(a); let kati = r.h - 1;
  while (kati >= 0 && !satirda(r, kati, 255)) kati--;
  return satirda(r, r.h - 1, 1) && (a === 'kopru_genis_arka' ? kati >= 64 : r.h - 1 - kati <= 7);
});

// --- 2.3 ek: birlikte konan parcalar ---
const koy = (ad, x, y, ek = {}) => { const t = tile(ad), o = p(ad); return { x, y, w: t.width, h: t.height, tabanPx: parseTaban(o.taban), derinlik: o.derinlik || 0, ...ek }; };
const hucreler = (n) => tabanHucreleri(n, 16).map(([sx, sy]) => `${sx},${sy}`);
ok('2.3b genis kopru tabani tam 9 x 3 karo', (() => {
  if (!tile('kopru_genis_arka')) return false;
  const h = hucreler(koy('kopru_genis_arka', 10 * 16 + 8, 12 * 16)), xs = new Set(h.map((s) => s.split(',')[0])), ys = new Set(h.map((s) => s.split(',')[1]));
  return h.length === 27 && xs.size === 9 && ys.size === 3 && olcu('kopru_genis_arka', 144, 80);
})());
ok('2.3c kopru basi taslarinin resmi yurunen 9 karonun yanlarinda kalir', !!tile('kopru_basi') && KOPRU_BASI_YERI.length === 4
  && KOPRU_BASI_YERI.every(([dx]) => Math.abs(dx) - tile('kopru_basi').width / 2 >= 72), KOPRU_BASI_YERI.map(([dx]) => dx).join(', '));
/** Kapi (ortasi cx) ve iki yanina KAPI_YANI uzakliginda konan parca: ayak satirindaki kati sutunlar, kapi ortasina gore. */
const kapiSirasi = (yan, cx) => {
  const y = 20 * 16 + 3, satir = 19, parca = [...KAPI_DIREKLERI.map(({ dx, flipX }) => koy('sur_direk', cx + dx, y, { flipX })), ...(yan ? [-1, 1].map((s) => koy(yan, cx + s * KAPI_YANI[yan], y + (yan === 'sur_kule' ? KULE_ALT : 0))) : [])];
  return [...new Set(parca.flatMap((n) => tabanHucreleri(n, 16)).filter(([, sy]) => sy === satir).map(([sx]) => sx - cx / 16))].sort((a, b) => a - b);
};
ok('2.3d kapi 128 x 84, ortasi karo cizgisinde: direk hucreleri -64 / +64 px\'e dayanir, arasi 6 karo', !!tile('sur_kapi') && olcu('sur_kapi', 128, 84)
  && KAPI_DIREKLERI.every(({ dx }) => Math.abs(dx) + tile('sur_direk').width / 2 <= 76) && kapiSirasi(null, 20 * 16).join() === '-4,3');
for (const yan of ['sur_kule', 'sur_yatay']) ok(`2.3d kapinin iki yaninda ${yan}: aralarinda yurunen yalniz kapi acikligi (en az 5 karo)`, (() => {
  if (!tile(yan) || !KAPI_YANI?.[yan]) return false;
  const kati = kapiSirasi(yan, 20 * 16), bos = [];
  for (let sx = kati[0]; sx <= kati.at(-1); sx++) if (!kati.includes(sx)) bos.push(sx);
  return kati[0] < -4 && kati.at(-1) > 3 && bos.length >= 5 && bos.every((sx) => sx > -4 && sx < 3);
})(), `${KAPI_YANI?.[yan]} px`);
ok('2.3e yan yana sur parcalari kesintisiz kati satir verir', (() => {
  if (!tile('sur_yatay')) return false;
  const yatay = new Set([0, 1, 2].flatMap((i) => hucreler(koy('sur_yatay', 160 + i * 32, 163))));
  const dikey = new Set([0, 1, 2, 3].flatMap((i) => hucreler(koy('sur_dikey', 168, 163 + i * 16))));
  return yatay.size === 6 && new Set([...yatay].map((s) => s.split(',')[1])).size === 1 && dikey.size === 4;
})());

// --- 2.4 yeni cam ---
const diskle = (rel, tuval) => fs.existsSync(abs(rel)) && Buffer.from(encodePNG(tuval.w, tuval.h, tuval.d)).equals(fs.readFileSync(abs(rel)));
const yeni = cam(1);
ok('2.4 cam() 90 x 52 (3 kare)', yeni.w === 90 && yeni.h === 52, `${yeni.w}x${yeni.h}`);
ok('2.4b dunya/cam.png ve resources/tree_pine.png yeni cizimden', diskle('assets/sprites/dunya/cam.png', yeni) && diskle('assets/sprites/resources/tree_pine.png', yeni));

// --- 2.5 meadow_nesne kimlikleri: ad sirasi = kimlik (buyuk bolgeden onceki 67 karo) ---
const MEADOW = `kulube agac_mese agac_mese2 agac_pembe cam hus hus2 sogut camasir cit saksi_k saksi_m odun fici kuyu posta fener tabela bank
  devrik kutuk kaya_b kaya_o kaya_k cali cali_bos mantar kopru_arka kopru_on ot papatya cigdem safran karahindiba karahindiba_s cakil1 cakil2 cakil3
  nilufer basamak saz uzun_ot uzun_ot2 bina_kale bina_han bina_demirci bina_bakkal bina_asevi bina_tohumcu bina_kasap bina_bati_dukkan
  bina_dogu_dukkan bina_guney_atolye bariyer cit_dik ic_tezgah ic_raf ic_ocak ic_yatak ic_masa ic_sandalye ic_kitaplik ic_pencere ic_cuval
  ic_hali_k ic_hali_b ic_paspas`.split(/\s+/);
const meadow = oku('assets/tilesets/meadow_nesne.tsj').tiles;
ok('2.5 meadow_nesne kimlikleri degismedi', MEADOW.length === 67 && MEADOW.every((ad, id) => meadow.find((t) => t.type === ad)?.id === id));

// --- 2.6 belirlenimci uretim ---
const { BOLGE_NESNELER: IKINCI } = await import('../tools/dunya/bolgeNesneSeti.js?ikinci');
const farkli = IKINCI.flatMap((n) => nesneDosyalari(n)).filter(({ rel, tuval }) => !diskle(rel, tuval)).map(({ rel }) => rel);
ok('2.6 ikinci uretim diskteki ile ayni bayt', farkli.length === 0, farkli.length ? `farkli/eksik: ${farkli.length}, ilk: ${farkli[0]}` : '');
hepsi('2.6b kaynakta Math.random yok', ['tools/dunya/bolgeNesne.js', 'tools/dunya/bolgeNesneSeti.js', 'tools/dunya/nesneYaz.js', 'tools/dunya/nesne.js', 'tools/gen-bolge-nesne.js'],
  (f) => !fs.readFileSync(abs(f), 'utf8').includes('Math.random'));
ok('2.6c --force olmadan yazmaz', (() => {
  if (!tile('sur_kule')) return false;
  const dosyalar = [TSJ, 'assets/sprites/dunya/sur_kule.png'], once = dosyalar.map((r) => fs.statSync(abs(r)).mtimeMs);
  const cikti = execSync('node tools/gen-bolge-nesne.js', { cwd: ROOT, encoding: 'utf8' });
  return cikti.includes('atlandı') && dosyalar.every((r, i) => fs.statSync(abs(r)).mtimeMs === once[i]);
})());

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
