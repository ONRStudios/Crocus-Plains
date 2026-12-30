/**
 * IC NESNELER - ic_nesne koleksiyonu (magaranin ayakta duran susleri): adlar, resimler,
 * kati kareler, isiklar, mumun olcusu, catlak; bir de zemine islenen cizimler (cizim.js).
 * Sunucu gerekmez; uretilmis assets/tilesets/ic_nesne.tsj ve assets/sprites/dunya/* okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { decodePNG, encodePNG } from '../tools/png.js';
import { hex } from '../tools/dunya/firca.js';
import { nesneDosyalari, nesneTsj } from '../tools/dunya/nesneYaz.js';
import { kimlikleriKoru } from '../tools/dunya/nesneSeti.js';
import { IC_ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import { IC_NESNELER } from '../tools/dunya/icNesneSeti.js';
import * as cizim from '../tools/ic/magara/cizim.js';
import { RENK } from '../tools/ic/magara/doku.js';
import { parseTaban, tabanHucreleri } from '../shared/nesne.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
/** Dizinin her ogesi kosula uymali; uymayanlarin adlari yazilir. */
const hepsi = (ad, dizi, f) => {
  const uymayan = dizi.filter((a) => { try { return !f(a); } catch { return true; } });
  ok(ad, dizi.length > 0 && !uymayan.length, uymayan.length ? `uymayan: ${uymayan.join(', ')}` : '');
};
const dizi = (on, n) => Array.from({ length: n }, (_, i) => `${on}${i + 1}`);

/* Kimlik = sira. Kimlikler kalicidir: yeni ad yalniz sona eklenir. */
const ADLAR = [
  ...dizi('dikit_k', 4), ...dizi('dikit_o', 4), ...dizi('dikit_b', 4), ...dizi('obek', 4), ...dizi('sutun', 4),
  ...dizi('isikmantar', 3), ...dizi('kese', 3), 'mum', 'halat_inis', 'halat_cikis', 'catlak',
];
/** Kati nesnenin kapladigi karolar [en, boy]; listede olmayan tabansizdir. */
const KATI = Object.fromEntries([
  ...[...dizi('dikit_k', 4), ...dizi('dikit_o', 4), ...dizi('dikit_b', 4), ...dizi('kese', 3), 'halat_cikis'].map((ad) => [ad, [1, 1]]),
  ...[...dizi('obek', 4), ...dizi('sutun', 4)].map((ad) => [ad, [3, 1]]),
  ['halat_inis', [3, 2]],
]);
const UZUN = [...dizi('dikit_b', 4), ...dizi('obek', 4), ...dizi('sutun', 4), 'halat_cikis'];
const ISIKLI = { ...Object.fromEntries(dizi('isikmantar', 3).map((ad) => [ad, 'mantar'])), mum: 'mum' };

const TSJ = 'assets/tilesets/ic_nesne.tsj';
const ts = fs.existsSync(abs(TSJ)) ? oku(TSJ) : { tiles: [] };
const karo = (ad) => ts.tiles.find((t) => t.type === ad);
const oz = (ad) => Object.fromEntries((karo(ad)?.properties || []).map((q) => [q.name, q.value]));
const png = (rel) => { const d = decodePNG(fs.readFileSync(abs(rel))); return { w: d.width, h: d.height, rgba: d.rgba }; };
const resim = (ad) => png(path.posix.join('assets/tilesets', karo(ad).image));
const MASKE = (ad) => `assets/sprites/dunya/${ad}.yuzey.png`;
/** Resmin opak pikselleri: [x, y, r, g, b] */
const opaklar = (r) => {
  const l = [];
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const i = (y * r.w + x) * 4;
    if (r.rgba[i + 3] === 255) l.push([x, y, r.rgba[i], r.rgba[i + 1], r.rgba[i + 2]]);
  }
  return l;
};
const en = (l) => (l.length ? Math.max(...l.map(([x]) => x)) - Math.min(...l.map(([x]) => x)) + 1 : 0);
const boy = (l) => en(l.map(([x, y]) => [y, x]));
/** Rengi verilen paletten mi? */
const paletten = (palet) => { const k = new Set(palet.map((c) => c.slice(0, 3).join())); return ([, , r, g, b]) => k.has(`${r},${g},${b}`); };

/* --- 9.1 adlar, kimlikler, resimler --- */
ok('9.1a Tabloda ve tsj\'de tam bu adlar', JSON.stringify(IC_NESNELER.map((n) => n.ad)) === JSON.stringify(ADLAR)
  && JSON.stringify(ts.tiles.map((t) => t.type)) === JSON.stringify(ADLAR), `${ts.tiles.length}/${ADLAR.length} karo`);
hepsi('9.1b Kimlikler kalici: ad -> sira', ADLAR, (ad) => karo(ad).id === ADLAR.indexOf(ad));
const digerleri = new Set(['meadow_nesne', 'bolge_nesne', 'yer_nesne'].flatMap((s) => oku(`assets/tilesets/${s}.tsj`).tiles.map((t) => t.type)));
hepsi('9.1c Adlar oteki nesne setleriyle cakismaz', ADLAR, (ad) => !digerleri.has(ad));
hepsi('9.1d Resim var, kare sayisina bolunur, olcu tsj ile ayni', ADLAR, (ad) => {
  const t = karo(ad), r = resim(ad), { kare } = oz(ad);
  return Number.isInteger(kare) && r.w === t.width * kare && r.h === t.height && t.imagewidth === r.w && t.imageheight === r.h;
});
const { IC_NESNELER: IKINCI } = await import('../tools/dunya/icNesneSeti.js?ikinci');
const farkli = IKINCI.flatMap((n) => nesneDosyalari(n))
  .filter(({ rel, tuval }) => !fs.existsSync(abs(rel)) || !Buffer.from(encodePNG(tuval.w, tuval.h, tuval.d)).equals(fs.readFileSync(abs(rel))))
  .map(({ rel }) => rel);
const tsjMetni = `${JSON.stringify(nesneTsj('ic_nesne', IKINCI, kimlikleriKoru(ts, IKINCI.map((n) => n.ad))), null, 2)}\n`;
if (!fs.existsSync(abs(TSJ)) || fs.readFileSync(abs(TSJ), 'utf8') !== tsjMetni) farkli.push(TSJ);
ok('9.1e Uretecin ciktisi diskteki dosyalarla bayt bayt ayni', !farkli.length, farkli.length ? `${farkli.length} dosya, ilk: ${farkli[0]}` : '');
// Eksik dosya varken uretec calistirilmaz: seceneksiz de olsa eksigi depoya yazardi
const eksikler = [TSJ, ...IC_NESNELER.flatMap((n) => nesneDosyalari(n)).map(({ rel }) => rel)].filter((rel) => !fs.existsSync(abs(rel)));
ok('9.1f --force olmadan yazmaz', !eksikler.length && (() => {
  const dosyalar = [TSJ, 'assets/sprites/dunya/mum.png'], damga = () => dosyalar.map((r) => fs.statSync(abs(r)).mtimeMs).join();
  const once = damga(), cikti = execSync('node tools/gen-ic-nesne.js', { cwd: ROOT, encoding: 'utf8' });
  return cikti.includes('atlandı') && !cikti.includes('yazıldı') && damga() === once;
})(), eksikler.length ? `eksik: ${eksikler.join(', ')}` : '');

/* --- 9.2 kati kareler ve uzunlar --- */
/** Ayagi (x, y) olan nesnenin tabaninin kapladigi kareler. Resmin alti ayaktan `derinlik` kadar asagidadir. */
const kareler = (ad, x, y) => tabanHucreleri({ x, y: y + (oz(ad).derinlik || 0), tabanPx: parseTaban(oz(ad).taban) });
hepsi('9.2a Kati olanlarin tabani ve alcak engeli var, otekilerin yok', ADLAR, (ad) => (KATI[ad]
  ? !!parseTaban(oz(ad).taban) && oz(ad).engel === 'alcak' && IC_ENGEL_TURLERI.includes(oz(ad).engel)
  : !!karo(ad) && !oz(ad).taban && !oz(ad).engel));
hepsi('9.2b Kapladigi kare sayisi nereye konursa konsun ayni', Object.keys(KATI), (ad) => {
  const [e, b] = KATI[ad];
  for (let y = 320; y < 336; y++) for (let x = 320; x < 336; x += 0.5) {
    const h = kareler(ad, x, y);
    if (h.length !== e * b || new Set(h.map(([a]) => a)).size !== e || new Set(h.map(([, c]) => c)).size !== b) return false;
  }
  return true;
});
hepsi('9.2c Kareler ayagin altinda: ayak karosu ortada, en alt sira onun sirasi', Object.keys(KATI), (ad) => {
  const yarisi = (KATI[ad][0] - 1) / 2;
  // ayak ya karo cizgisinde (0) ya karonun alt yarisinda (6..15 px)
  return [0, 6, 8, 12, 15].every((dy) => [0, 5, 8, 15].every((dx) => {
    const h = kareler(ad, 320 + dx, 320 + dy), sira = dy ? 20 : 19;
    return Math.max(...h.map(([, b]) => b)) === sira && Math.min(...h.map(([a]) => a)) === 20 - yarisi;
  }));
});
hepsi('9.2d Taban resmin altindan tasmaz', Object.keys(KATI), (ad) => {
  const t = parseTaban(oz(ad).taban);
  return t.dy + t.h <= 0 && t.dy >= -karo(ad).height;
});
hepsi('9.2e Yalniz uzunlar soluk: arkasindaki oyuncu gorunsun', ADLAR, (ad) => !!karo(ad) && (oz(ad).soluk === true) === UZUN.includes(ad));

/* --- 9.3 isik --- */
const turler = new Map(oku('data/lights.json').types.map((t) => [t.id, t]));
hepsi('9.3a Yalniz mum ve isildayan mantar isikli, turleri halesiz', ADLAR, (ad) => !!karo(ad) && oz(ad).isik === ISIKLI[ad]
  && (!ISIKLI[ad] || turler.get(ISIKLI[ad])?.hale === false));
ok('9.3b Mum: 4 kare, 170 ms, isikY 9', oz('mum').kare === 4 && oz('mum').kareMs === 170 && oz('mum').isikY === 9);
hepsi('9.3c Yuzey maskesi olan her nesnenin isigi var (yoksa pencere sayilir)', ADLAR, (ad) => {
  const maskeli = fs.existsSync(abs(MASKE(ad)));
  return !!karo(ad) && maskeli === (oz(ad).yuzey === true) && (!maskeli || !!oz(ad).isik);
});
hepsi('9.3d Maskede her karenin parlayan pikseli var', Object.keys(ISIKLI), (ad) => {
  const parlak = opaklar(png(MASKE(ad))), w = karo(ad).width;
  return Array.from({ length: oz(ad).kare }, (_, k) => k).every((k) => parlak.some(([x, , r, g, b]) => Math.floor(x / w) === k && r + g + b === 765));
});

/* --- 9.4 mum --- */
{
  const ALEV = ['#ff9a35', '#ffb545', '#ffe28a'].map(hex), r = karo('mum') ? resim('mum') : { w: 0, h: 0, rgba: [] }, w = r.w / 4;
  const kareleri = [0, 1, 2, 3].map((k) => opaklar(r).filter(([x]) => Math.floor(x / w) === k));
  const alevler = kareleri.map((l) => l.filter(paletten(ALEV)));
  ok('9.4a Mum 11 x 15 pikseli gecmez', w > 0 && w <= 11 && r.h <= 15, `${w} x ${r.h}`);
  ok('9.4b Alevi en cok 5 px genis', alevler.every((l) => l.length > 0 && en(l) <= 5), `en ${alevler.map(en).join(' ')}`);
  ok('9.4c Alev oynar', new Set(alevler.map((l) => JSON.stringify(l.map(([x, ...g]) => [x % w, ...g])))).size >= 3);
}

/* --- 9.5 catlak --- */
{
  const r = karo('catlak') ? resim('catlak') : { w: 0, h: 0, rgba: [] }, o = oz('catlak'), ayak = r.h - (o.derinlik || 0);
  const piksel = opaklar(r).filter(([, y]) => y < ayak), satir = (y) => piksel.filter((p) => p[1] === y);
  // soluk gun isigi: acik ve soguk; kayanin en acik tonu (#8d8277) bile bundan koyu ve sicak
  const gun = piksel.filter(([, , a, b, c]) => a + b + c >= 450 && c >= a);
  const ust = Math.min(...piksel.map(([, y]) => y)), yukseklik = ayak - ust;
  ok('9.5a Iki karo genis, kaya yuzu kadar yuksek', r.w === 32 && yukseklik >= 34 && yukseklik <= 44, `${r.w} px, ${yukseklik} px`);
  ok('9.5b Isik kaynagi degil, tek kare', !!karo('catlak') && o.isik === undefined && !o.yuzey && o.kare === 1);
  ok('9.5c Icinden soluk gun isigi gorunur, boyu eninden uzun', gun.length >= 60 && boy(gun) >= 20 && boy(gun) >= 2 * en(gun),
    `${gun.length} px, ${en(gun)} x ${boy(gun)}`);
  const alt = Array.from({ length: 22 }, (_, i) => en(satir(ayak - 1 - i)));
  ok('9.5d Insan gececek kadar genis: alttaki 22 satir en az 14 px', Math.min(...alt) >= 14, `en dar ${Math.min(...alt)}`);
  const tepe = Array.from({ length: 8 }, (_, i) => en(satir(ust + i)));
  ok('9.5e Yukari dogru kapanir (kapi degil, yarik)', piksel.length > 0
    && Math.max(...tepe) <= Math.min(...alt) / 2, `tepe en cok ${Math.max(...tepe)}`);
  const kayadan = paletten(RENK.yuz);
  const satirlar = Array.from({ length: piksel.length ? yukseklik : 0 }, (_, i) => satir(ust + i).sort((a, b) => a[0] - b[0]));
  ok('9.5f Dis kenari kaya yuzunun paletinden', satirlar.length > 0 && satirlar.every((s) => s.length && kayadan(s[0]) && kayadan(s.at(-1))));
  ok('9.5g Kayanin parcasi gibi zeminle cizilir, kendi engeli yok', o.yer === true && !o.taban && !o.engel && !o.yurunur);
}

/* --- 9.6 onayli gorunus --- */
/* Kullanicinin begendigi denemenin (git'te yok) cizimleri: [ad, denenen girdiler, ozet]. Bilerek degisen cizimin ozeti yenilenir. */
const ONAYLI = [
  ['dikit', [[1, 8, 13], [2, 7, 15], [5, 11, 23], [8, 11, 32], [9, 15, 38], [12, 15, 50], [3]], 'c6c6a6e28e33'],
  ['dikitObek', [[1], [2], [3], [4]], 'a0a8f813adb1'],
  ['sutun', [[1], [2], [3], [4]], '8037d568be36'],
  ['kese', [[1], [2], [3]], 'f6c3482c2503'],
  ['mum', [[0], [1], [2]], 'bc293c026723'],
  ['halatInis', [[]], '51ab83dc1ba3'],
  ['halatCikis', [[]], '15a347566911'],
  ['minikMantar', [[1, 'isik'], [2, 'isik'], [3, 'isik'], [4], [7]], 'a0cff0b9efe9'],
  ['duvarMantari', [[1], [2], [3, 'isik']], '4e5b48b2ce3b'],
  ['duvarKristali', [[1]], 'b8fc2d344c70'],
  ['sarmasik', [[1], [2, 34], [730, 46, 32], [95, 16, 18]], 'e9973da5f917'],
  ['kok', [[1], [3, 26]], '7d7bbb16b249'],
  ['sarkit', [[1], [2]], '6e861216ec39'],
  ['kopru', [[640, 64], [140, 44]], 'c796b7fcd549'],
  ['kopruDik', [[64, 160], [60, 70]], '0654038e0e97'],
  ['basamak', [[74, 23], [90, 23]], '55f067402a83'],
  ['basmaTasi', [[172], [273]], '52dfd89c8b28'],
  ['ag', [[1], [3, 54, 40], [20, 26, 20]], 'ce1015a12eac'],
  ['egrelti', [[1], [2]], 'e44fc01f6866'],
  ['moloz', [[1], [2], [9]], '0cdbd98476df'],
];
for (const [ad, girdiler, beklenen] of ONAYLI) {
  const h = createHash('sha1');
  let hata = '';
  try {
    for (const { t, ox, oy } of girdiler.map((g) => cizim[ad](...g))) h.update(`${t.w},${t.h},${ox},${oy};`).update(t.d);
  } catch (e) { hata = e.message; }
  const ozet = h.digest('hex').slice(0, 12);
  ok(`9.6 ${ad} onayli gorunusuyle ayni`, !hata && ozet === beklenen, hata || (ozet === beklenen ? '' : `ozet ${ozet}`));
}

/* --- 9.7 zemine islenenler --- */
const ISLENEN = { kopru: [96, 48], kopruDik: [48, 96], basamak: [74, 23], ...Object.fromEntries(['basmaTasi', 'sarmasik', 'kok', 'sarkit',
  'duvarMantari', 'minikMantar', 'duvarKristali', 'ag', 'egrelti', 'moloz'].map((ad) => [ad, [5]])) };
hepsi('9.7a Zemine islenen her cizim { t, ox, oy } verir, dayanak noktasi resmin icinde', Object.keys(ISLENEN), (ad) => {
  const { t, ox, oy } = cizim[ad](...ISLENEN[ad]);
  return opaklar({ w: t.w, h: t.h, rgba: t.d }).length + t.d.filter((v, i) => i % 4 === 3 && v > 0 && v < 255).length > 0
    && ox >= 0 && ox <= t.w && oy >= 0 && oy <= t.h;
});
hepsi('9.7b Kaynakta Math.random yok', ['tools/dunya/icNesneSeti.js', 'tools/gen-ic-nesne.js',
  ...fs.readdirSync(abs('tools/ic/magara')).map((f) => `tools/ic/magara/${f}`)], (f) => !fs.readFileSync(abs(f), 'utf8').includes('Math.random'));

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
