/**
 * NESNE KARO SETI - resim koleksiyonu: her karonun resmi, kare sayisi, ozellikler,
 * yuzey maskeleri, kalici kimlikler. Sunucu gerekmez; uretilmis
 * assets/tilesets/meadow_nesne.tsj ve assets/sprites/dunya/* okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { kimlikleriKoru, NESNELER } from '../tools/dunya/nesneSeti.js';
import { SURFACE_COLORS, SURFACE } from '../shared/surface.js';
import { parseTaban } from '../shared/nesne.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

const TSJ = 'assets/tilesets/meadow_nesne.tsj';
const ts = oku(TSJ);
const resim = (t) => path.posix.join('assets/tilesets', t.image);     // tsj'den goreli -> kok'e goreli
const varMi = (rel) => fs.existsSync(abs(rel));
const pngCache = new Map();
const oku2 = (rel) => {
  if (!pngCache.has(rel)) { const d = decodePNG(fs.readFileSync(abs(rel))); pngCache.set(rel, { w: d.width, h: d.height, rgba: d.rgba }); }
  return pngCache.get(rel);
};
const png = (t) => oku2(resim(t));
const maske = (t) => oku2(resim(t).replace(/\.png$/, '.yuzey.png'));
const olcuAyni = (t, m) => m.w === png(t).w && m.h === png(t).h;
const ozl = (t) => Object.fromEntries((t.properties || []).map((p) => [p.name, p.value]));
const adlar = new Set(ts.tiles.map((t) => t.type));
const byAd = (ad) => ts.tiles.find((t) => t.type === ad);
const isikTurleri = new Set(oku('data/lights.json').types.map((l) => l.id));

const taslakAdlari = () => {
  const s = oku('docs/superpowers/specs/2026-12-04-dunya-taslak/sahne.json');
  return [...new Set([...s.nesne, ...s.sus, ...s.cakil].map((n) => n.ad).concat(['nilufer', 'basamak', 'kopru_arka']))];
};

ok('3.1 her karonun resmi var, x=y=0', ts.tiles.every((t) => varMi(resim(t)) && t.x === 0 && t.y === 0));
ok('3.2 genislik = kare x kareW, yukseklik = kareH', ts.tiles.every((t) =>
  png(t).w === ozl(t).kare * t.width && png(t).h === t.height));
ok('3.3 yuzey maskesi ayni olcude', ts.tiles.filter((t) => ozl(t).yuzey).every((t) => olcuAyni(t, maske(t))));
ok('3.4 adlar tekil', new Set(ts.tiles.map((t) => t.type)).size === ts.tiles.length);
ok('3.5 taban 4 tamsayi, engel ancak tabanla',
  ts.tiles.every((t) => ((ozl(t).taban === undefined) === (ozl(t).engel === undefined) || (ozl(t).yurunur === true && ozl(t).engel === undefined))
    && (!ozl(t).taban || /^-?\d+,-?\d+,\d+,\d+$/.test(ozl(t).taban))
    && (!ozl(t).engel || ['duvar', 'govde', 'alcak'].includes(ozl(t).engel))));
ok('3.6 sallan agac|ot', ts.tiles.every((t) => !ozl(t).sallan || ['agac', 'ot'].includes(ozl(t).sallan)));
ok('3.7 isik turu data/lights.json icinde', ts.tiles.every((t) => !ozl(t).isik || isikTurleri.has(ozl(t).isik)));
ok('3.8 kimlikler korunur', (() => {
  const k = kimlikleriKoru({ tiles: [{ id: 5, type: 'kulube' }] }, ['agac_mese', 'kulube']);
  return k.get('kulube') === 5 && k.get('agac_mese') === 6;
})());
ok('3.9 taslaktaki butun nesne adlari sette', taslakAdlari().every((a) => adlar.has(a)));

// --- ek kontroller: tsj bicimi, ozellik tablosu, maske renkleri ---
ok('3.11 tsj bicimi: columns 0, tilecount, tilewidth/height en buyuk kare', ts.columns === 0 && ts.tilecount === ts.tiles.length
  && ts.tilewidth === Math.max(...ts.tiles.map((t) => t.width)) && ts.tileheight === Math.max(...ts.tiles.map((t) => t.height)));
ok('3.12 karolar kimliga gore sirali, tablo ile ayni adlar', ts.tiles.every((t, i) => i === 0 || ts.tiles[i - 1].id < t.id)
  && NESNELER.length === ts.tiles.length && NESNELER.every((n) => adlar.has(n.ad)));
ok('3.13 kare her karoda; kareMs yalniz kare>1 sallanmayanda', ts.tiles.every((t) => Number.isInteger(ozl(t).kare)
  && ((ozl(t).kareMs !== undefined) === (ozl(t).kare > 1 && !ozl(t).sallan))));
ok('3.14 sabit degerler', ozl(byAd('kulube')).derinlik === 8 && ozl(byAd('kulube')).taban === '-34,-34,68,27' && ozl(byAd('kulube')).engel === 'duvar'
  && ozl(byAd('agac_mese')).taban === '-4,-12,8,7' && ozl(byAd('cam')).taban === '-4,-10,8,7' && ozl(byAd('sogut')).taban === '-4,-12,8,7'
  && ozl(byAd('saksi_k')).derinlik === -4 && ozl(byAd('fener')).isik === 'lantern' && ozl(byAd('fener')).isikY === undefined
  && ozl(byAd('kopru_arka')).taban === '-33,-19,66,14' && ozl(byAd('kopru_arka')).yurunur === true && ozl(byAd('kopru_arka')).yer === true
  && ozl(byAd('kuyu')).taban === '-13,-11,26,10' && ozl(byAd('kuyu')).engel === 'govde' && ozl(byAd('cit')).engel === 'alcak' && ozl(byAd('fener')).engel === 'alcak');
const BINA_ADLARI = ['bina_kale', 'bina_han', 'bina_demirci', 'bina_bakkal', 'bina_asevi', 'bina_tohumcu', 'bina_kasap',
  'bina_bati_dukkan', 'bina_dogu_dukkan', 'bina_guney_atolye'];
ok('3.15 maskeli olanlar: kulube, agaclar, fener, binalar, ic pencere ve ocak', ts.tiles.filter((t) => ozl(t).yuzey).map((t) => t.type).sort().join()
  === ['agac_mese', 'agac_mese2', 'agac_pembe', 'cam', 'fener', 'hus', 'hus2', 'kulube', 'sogut', ...BINA_ADLARI, 'ic_ocak', 'ic_pencere'].sort().join());
ok('3.19 isikli karolarin engeli golge dusurmez', ts.tiles.filter((t) => ozl(t).isik)
  .every((t) => !ozl(t).taban || ['alcak', 'su'].includes(ozl(t).engel)));
const renkSay = (m) => {
  const s = {};
  for (let i = 0; i < m.rgba.length; i += 4) if (m.rgba[i + 3]) { const k = `${m.rgba[i]},${m.rgba[i + 1]},${m.rgba[i + 2]}`; s[k] = (s[k] || 0) + 1; }
  return s;
};
const kr = (c) => SURFACE_COLORS[c].join(',');
ok('3.16 kulube maskesi: cati TOP (kirmizi) ve pencere EMIT (beyaz)', (() => {
  const s = renkSay(maske(byAd('kulube'))); return s[kr(SURFACE.TOP)] > 300 && s[kr(SURFACE.EMIT)] > 40;
})());
ok('3.17 agac maskesi: TOP, LEFT, RIGHT var', (() => {
  const s = renkSay(maske(byAd('agac_mese'))); return s[kr(SURFACE.TOP)] > 0 && s[kr(SURFACE.LEFT)] > 0 && s[kr(SURFACE.RIGHT)] > 0;
})());
ok('3.18 fener maskesi: yalniz cam EMIT', (() => {
  const s = renkSay(maske(byAd('fener'))); return Object.keys(s).join() === kr(SURFACE.EMIT) && s[kr(SURFACE.EMIT)] > 10;
})());

// --- binalar ve yeni susler (plan 3.16-3.21 -> burada 3.20-3.25) ---
// ESKI_KIMLIK: binalardan ONCEKI meadow_nesne.tsj'nin [type, id] ciftleri (43 karo). Set buyudukce
// bunlar ayni kalmali: kullanicinin Tiled'da koydugu nesneler kaymaz.
const ESKI_KIMLIK = [
  ['kulube', 0], ['agac_mese', 1], ['agac_mese2', 2], ['agac_pembe', 3], ['cam', 4], ['hus', 5], ['hus2', 6], ['sogut', 7],
  ['camasir', 8], ['cit', 9], ['saksi_k', 10], ['saksi_m', 11], ['odun', 12], ['fici', 13], ['kuyu', 14], ['posta', 15],
  ['fener', 16], ['tabela', 17], ['bank', 18], ['devrik', 19], ['kutuk', 20], ['kaya_b', 21], ['kaya_o', 22], ['kaya_k', 23],
  ['cali', 24], ['cali_bos', 25], ['mantar', 26], ['kopru_arka', 27], ['kopru_on', 28], ['ot', 29], ['papatya', 30],
  ['cigdem', 31], ['safran', 32], ['karahindiba', 33], ['karahindiba_s', 34], ['cakil1', 35], ['cakil2', 36], ['cakil3', 37],
  ['nilufer', 38], ['basamak', 39], ['saz', 40], ['uzun_ot', 41], ['uzun_ot2', 42],
];
const tiles = ts.tiles, p = ozl, tile = byAd;
/** Taban dikdortgeni (ayak = resmin alt ortasi) resmin icinde mi? */
const tabanResimde = (t) => {
  const b = parseTaban(p(t).taban);
  return !!b && t.width / 2 + b.dx >= 0 && t.width / 2 + b.dx + b.w <= t.width && t.height + b.dy >= 0 && b.dy + b.h <= 0;
};
const maskeSay = (t, sinif) => renkSay(maske(t))[kr(SURFACE[sinif])] || 0;
const binalar = tiles.filter((t) => t.type.startsWith('bina_'));
ok('3.20 on bina karosu, bina ozellikleri benzersiz', binalar.length === 10
  && new Set(binalar.map((t) => p(t).bina)).size === 10
  && ['town_hall', 'smithy', 'general_shop', 'kitchen', 'lodge', 'seed_shop', 'butcher', 'rent_west', 'rent_east', 'rent_south']
    .every((b) => binalar.some((t) => p(t).bina === b)), `${binalar.length} bina`);
ok('3.21 kapi esigi resmin alt yarisinda ve taban genisliginin icinde', binalar.length === 10 && binalar.every((t) => {
  const b = parseTaban(p(t).taban), kx = p(t).kapiX - t.width / 2;
  return !!b && p(t).kapiY > t.height / 2 && p(t).kapiY <= t.height && kx >= b.dx && kx <= b.dx + b.w;
}));
ok('3.22 taban resmin icinde, engel duvar, soluk', binalar.length === 10
  && binalar.every((t) => tabanResimde(t) && p(t).engel === 'duvar' && p(t).soluk));
ok('3.23 her binanin maskesinde cati (TOP) ve pencere (EMIT) var', binalar.length === 10
  && binalar.every((t) => maskeSay(t, 'TOP') > 0 && maskeSay(t, 'EMIT') > 0),
binalar.map((t) => `${t.type} TOP ${maskeSay(t, 'TOP')} EMIT ${maskeSay(t, 'EMIT')}`).join(', '));
ok('3.24 eski 43 karonun kimligi degismedi', ESKI_KIMLIK.length === 43
  && ESKI_KIMLIK.every(([ad, id]) => tiles.find((t) => t.type === ad)?.id === id));
ok('3.25 bariyer ve cit_dik alcak engelli', ['bariyer', 'cit_dik'].every((a) => tile(a)
  && p(tile(a)).engel === 'alcak' && parseTaban(p(tile(a)).taban)));

// --- ic mekan esyalari (plan 3.22 -> burada 3.26; 3.27 ek) ---
const IC = ['ic_tezgah', 'ic_raf', 'ic_ocak', 'ic_yatak', 'ic_masa', 'ic_sandalye', 'ic_kitaplik', 'ic_pencere',
  'ic_cuval', 'ic_hali_k', 'ic_hali_b', 'ic_paspas'];
const IC_TABANSIZ = ['ic_raf', 'ic_pencere', 'ic_hali_k', 'ic_hali_b', 'ic_paspas'];
ok('3.26 ic esyalar var; asili ve yer ortuleri tabansiz, digerleri alcak', IC.every((a) => tile(a))
  && IC_TABANSIZ.every((a) => !p(tile(a)).taban)
  && IC.filter((a) => p(tile(a)).taban).every((a) => p(tile(a)).engel === 'alcak'));
ok('3.27 yer ortuleri yer=true; kalanlar tabanli ve taban resmin icinde; pencere ve ocak maskesinde EMIT',
  IC.every((a) => tile(a))
  && ['ic_hali_k', 'ic_hali_b', 'ic_paspas'].every((a) => p(tile(a)).yer === true)
  && ['ic_raf', 'ic_pencere'].every((a) => !p(tile(a)).yer)
  && IC.filter((a) => !IC_TABANSIZ.includes(a)).every((a) => tabanResimde(tile(a)))
  && ['ic_pencere', 'ic_ocak'].every((a) => maskeSay(tile(a), 'EMIT') > 0),
IC.filter((a) => tile(a)).map((a) => `${a} ${tile(a).width}x${tile(a).height} ${p(tile(a)).taban ?? '-'}`).join(', '));

// --- basamak taslari yurunur (Gorev 9) ---
ok('3.28 basamak yurunur, tabani resmin icinde ve tek karede', p(tile('basamak')).yurunur === true && p(tile('basamak')).taban === '-6,-8,12,7'
  && !p(tile('basamak')).engel && tabanResimde(tile('basamak')));

const dosyalar = [TSJ,...ts.tiles.map((t) => resim(t))];
const mtimeOnce = dosyalar.map((r) => fs.statSync(abs(r)).mtimeMs);
const cikti = execSync('node tools/gen-meadow-nesne.js', { cwd: ROOT, encoding: 'utf8' });
const mtimeAyni = dosyalar.every((r, i) => fs.statSync(abs(r)).mtimeMs === mtimeOnce[i]);
ok('3.10 --force olmadan yazmaz', cikti.includes('atlandi') && mtimeAyni);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
