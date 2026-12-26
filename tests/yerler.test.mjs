/**
 * YER HARITALARI (assets/maps/yer/*.tmj) - tools/gen-yerler.js, tools/bolge/yer.js. Sunucu gerekmez.
 *
 *   3.1 33 dosya: adlar, olcu, katman sirasi, kilit, Tiled'in istedigi alanlar; hepsi sorunsuz cozulur; dosyalar guncel
 *   3.2 pencereler bolgenin icinde; birbirine, kasabaya ve parsellere binmez
 *   3.3 tablodaki her nesne yerinde, kapilar parca parca; toprak yalniz cimi acar
 *   3.4 bozuk boya, nesne ve katman (kaydirilmis, altliga konmus): her biri dosyasi, katmani ve karesiyle soylenir
 *   3.5 bozuk dosya: yerleriOku butun sorunlari tek hatada sayar
 *   3.6 Tiled set sirasini degistirse de karolar set ADIYLA cozulur ve tazelenir
 *   3.7 el emegi: arac kullanicinin katmanlarina dokunmaz, tazeledigi katmanlari adiyla soyler; altliga nesne konmus
 *       ya da bozuk dosya oldugu gibi kalir; --force yok
 *   3.8 cevrili yerler: coban agilina ve mezarliga yalniz kapisindan girilir (ilk surum)
 *
 * Bozuk ve elle degismis kopyalar gecici klasorde kurulur; assets/ altina yazilmaz.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { TARIF } from '../tools/bolge/tarif.js';
import { setleriOku, zeminVerileri } from '../tools/bolge/katman.js';
import { YER_TARIFI } from '../tools/bolge/yerTarif.js';
import { YER_W, YER_H, yerKosesi, yerDosyasi, yerCoz, yerleriOku } from '../tools/bolge/yer.js';
import { araziHazirla, SETLER, yapiNesneleri } from '../tools/gen-bolge.js';
import { bolgeId } from '../tools/dunya/bolgeDuzen.js';
import { zeminId } from '../tools/dunya/zeminDuzen.js';
import { parseTaban, tabanHucreleri } from '../shared/nesne.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const KLASOR = abs('assets/maps/yer');
const ADLAR = `01-magara 02-kamp 03-kule 04-degirmen 05-yikik-kopru 06-eski-ev 07-ari-kovanlari 08-iskelet 09-kafatasi 10-dev-mese 11-iskele
  12-maden 13-oduncu 14-tas-cember 15-sinir-tasi 16-devrik-araba 17-kuru-kuyu 18-kargali-agac 19-coban-agili 20-cicek-tarlasi 21-araba-duragi
  22-korkuluklu-tarla 23-mezarlik 24-sig-gecit 25-yikik-kulube 26-demir-damari 27-adacik 28-mezar-tasi 29-yarasali-kovuk 30-eski-bostan
  31-avci-kampi 32-devrik-agac 33-sandal`.split(/\s+/).map((ad) => `${ad}.tmj`);
const KATMANLAR = ['altlik_cim', 'altlik_acik_cim', 'altlik_doga', 'altlik_yol', 'yol', 'altlik_tas_yol', 'altlik_kum', 'kum', 'altlik_su', 'altlik_derin', 'altlik_yukselti', 'altlik_sinir', 'altlik_nesneler', 'nesneler'];
/** Buyuk haritanin setleri, spawn seti haric: yere spawn konmaz. */
const YER_SETLERI = SETLER.filter((ad) => ad !== 'meadow_spawn');
const KULLANICININ = ['yol', 'kum', 'nesneler'];
const AYNA = 0x80000000, MASKE = 0x1fffffff;

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const ilk = (liste, n = 6) => `${liste.length}${liste.length ? `: ${liste.slice(0, n).join(' | ')}` : ''}`;

console.log('=== YER HARITALARI ===\n');

/* ------------------------------------------------------------------ yardimcilar */
const { W, H, yerler } = TARIF;
const arazi = araziHazirla({ yersiz: true });
const setler = setleriOku(SETLER), zemin = zeminVerileri(arazi, setler.ilkGid, TARIF.parca), yapilar = yapiNesneleri();
const karolar = setleriOku(YER_SETLERI).karolar;
const katman = (tmj, ad) => tmj.layers.find((l) => l.name === ad);
const setAdi = (t) => path.basename(t.source, '.tsj');
/** gid -> 'set:id' (dosyanin kendi listesiyle, yer.js'ten bagimsiz); 0 -> ''. */
const karoAdi = (tilesets, gid) => {
  const g = gid & MASKE, t = g && [...tilesets].sort((a, b) => b.firstgid - a.firstgid).find((q) => q.firstgid <= g);
  return t ? `${setAdi(t)}:${g - t.firstgid}` : '';
};
/** 'set', yerel id -> dosyanin kendi gid'i. */
const gidOf = (tmj, set, id) => tmj.tilesets.find((t) => setAdi(t) === set).firstgid + id;
/** Altligin karolari ve nesneleri guncel arazinin o penceresi mi. '' ya da ilk fark. */
function altlikFarki(tmj, yer) {
  const { x: kx, y: ky } = yerKosesi(yer);
  for (const [ad, veri] of Object.entries(zemin)) {
    const data = katman(tmj, `altlik_${ad}`)?.data;
    if (data?.length !== YER_W * YER_H) return `altlik_${ad} yok`;
    for (let i = 0; i < data.length; i++) {
      const x = i % YER_W, y = Math.floor(i / YER_W), beklenen = karoAdi(setler.tilesets, veri[(ky + y) * W + kx + x]);
      if (karoAdi(tmj.tilesets, data[i]) !== beklenen) return `altlik_${ad} ${x},${y}: ${karoAdi(tmj.tilesets, data[i])} yerine ${beklenen}`;
    }
  }
  // Ayagi pencerede olan her gecit, kopru, selale yerinde
  for (const n of yapilar) {
    if (n.x < kx || n.x > kx + YER_W || n.y <= ky || n.y > ky + YER_H) continue;
    const k = karolar.get(n.ad);
    if (!(katman(tmj, 'altlik_nesneler')?.objects ?? []).some((o) => karoAdi(tmj.tilesets, o.gid) === `${k.set}:${k.id}` && Math.abs(o.x + k.w / 2 - (n.x - kx) * 16) < 1 && Math.abs(o.y - (n.y - ky) * 16) < 1)) return `altlik_nesneler: ${n.ad} yok`;
  }
  return '';
}
/** Katmanin anlami: yeri, karolari ve nesneleri set adi + yerel id ile. Dosyanin gid'leri, kimlikleri ve bicimi sayilmaz. */
function anlam(tmj, ad) {
  const l = katman(tmj, ad), bellek = new Map();
  const karo = (gid) => { if (!bellek.has(gid)) bellek.set(gid, `${karoAdi(tmj.tilesets, gid)} ${Math.floor(gid / (MASKE + 1))}`); return bellek.get(gid); };
  return JSON.stringify([l?.offsetx || 0, l?.offsety || 0, l?.data?.map(karo) ?? l?.objects?.map((o) => [karo(o.gid ?? 0), o.x, o.y, o.width, o.height]) ?? 'yok']);
}
const kullanici = (tmj) => JSON.stringify(KULLANICININ.map((ad) => katman(tmj, ad)));

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'yerler-'));
try {
  const kos = (hedef, ...ek) => spawnSync(process.execPath, [abs('tools/gen-yerler.js'), '--hedef', hedef, ...ek], { encoding: 'utf8' });
  const oku = (klasor, yer) => JSON.parse(fs.readFileSync(path.join(klasor, yerDosyasi(yer.no)), 'utf8'));
  const yaz = (klasor, yer, tmj) => fs.writeFileSync(path.join(klasor, yerDosyasi(yer.no)), typeof tmj === 'string' ? tmj : JSON.stringify(tmj));
  const kopya = (ad) => { const hedef = path.join(gecici, ad); fs.cpSync(ilkKlasor, hedef, { recursive: true }); return hedef; };
  const yerNo = (no) => yerler.find((y) => y.no === no);

  /* ---------------------------------------------------------------- 3.1 */
  const ilkKlasor = path.join(gecici, 'ilk'), r = kos(ilkKlasor), commitli = fs.existsSync(KLASOR) ? fs.readdirSync(KLASOR) : [];
  const ilkler = new Map(yerler.filter((y) => fs.existsSync(path.join(ilkKlasor, yerDosyasi(y.no)))).map((y) => [y.no, oku(ilkKlasor, y)]));
  {
    ok('3.1 arac bos klasore 33 dosya yazar, cikis 0', r.status === 0 && fs.readdirSync(ilkKlasor).join() === ADLAR.join() && (r.stdout.match(/ {2}\+ yazıldı: /g) || []).length === 33 && !r.stderr, `${r.status} ${r.stderr}`);
    ok('3.1 dosya adlari', yerler.map((y) => yerDosyasi(y.no)).join() === ADLAR.join() && commitli.join() === ADLAR.join(), `eksik ${ilk(ADLAR.filter((f) => !commitli.includes(f)))}; fazla ${ilk(commitli.filter((f) => !ADLAR.includes(f)))}`);
    const bozuk = [];
    for (const y of yerler) {
      const t = ilkler.get(y.no), say = (kosul, ne) => { if (!kosul) bozuk.push(`${y.no} ${ne}`); };
      say(t.width === 40 && t.height === 28 && t.tilewidth === 16 && t.tileheight === 16 && t.infinite === false && t.type === 'map' && t.orientation === 'orthogonal' && t.renderorder === 'right-down' && t.version && t.tiledversion, 'olcu ve alanlar');
      say(t.layers.map((l) => l.name).join() === KATMANLAR.join(), 'katman sirasi');
      say(t.layers.every((l) => (l.locked === true) === l.name.startsWith('altlik_')), 'kilit');
      say(t.layers.every((l) => l.x === 0 && l.y === 0 && l.opacity === 1 && l.visible === true && (l.type === 'tilelayer' ? l.width === 40 && l.height === 28 && l.data.length === 1120 : l.type === 'objectgroup' && Array.isArray(l.objects))), 'katman alanlari');
      say(t.tilesets.map((s) => s.source).join() === YER_SETLERI.map((s) => `../../tilesets/${s}.tsj`).join(), 'karo setleri');
      const kno = t.layers.map((l) => l.id), nno = t.layers.flatMap((l) => l.objects ?? []).map((o) => o.id);
      say(new Set(kno).size === kno.length && t.nextlayerid > Math.max(...kno) && new Set(nno).size === nno.length && t.nextobjectid > Math.max(0, ...nno), 'kimlikler');
      say(t.layers.flatMap((l) => l.objects ?? []).every((o) => Number.isInteger(o.x) && Number.isInteger(o.y)), 'nesne pikseli tam sayi');
      const f = altlikFarki(t, y);
      say(!f, f);
    }
    ok('3.1 olcu, katman sirasi, kilit, setler, kimlikler; altlik arazinin o penceresi', ilkler.size === 33 && !bozuk.length, ilk(bozuk));
    const sorunlu = [];
    let adet = 0;
    for (const y of yerler) {
      if (!commitli.includes(yerDosyasi(y.no))) { sorunlu.push(`${y.no} dosya yok`); continue; }
      const c = yerCoz(oku(KLASOR, y), y, arazi);
      adet += c.nesneler.length;
      if (c.sorunlar.length || !c.nesneler.length || c.nesneler.some((n) => n.no !== y.no)) sorunlu.push(`${y.no}: ${c.sorunlar.join('; ') || 'nesne yok'}`);
    }
    ok('3.1 commitli 33 dosya sorunsuz cozulur, hicbiri bos degil', !sorunlu.length, `${adet} nesne; ${ilk(sorunlu, 12)}`);
    const ikinci = path.join(gecici, 'ikinci'), r2 = kos(ikinci), bayt = (klasor, f) => (fs.existsSync(path.join(klasor, f)) ? fs.readFileSync(path.join(klasor, f), 'latin1') : null);
    const oynak = ADLAR.filter((f) => bayt(ikinci, f) === null || bayt(ikinci, f) !== bayt(ilkKlasor, f));
    ok('3.1 iki temiz kosu bayt bayt ayni', r2.status === 0 && !oynak.length, ilk(oynak));
    // Commitli dosyalar baytla degil ANLAMLA karsilastirilir: bir set buyuyunce gid'ler, altlik tazelenince kimlikler
    // degisir ama harita degismez. Tiled kaydederken alanlari siralar: sirasi degismis dosya artik kullanicinin
    // elindedir, onda yalniz altliga bakilir
    const altligiEski = [], tablodanAyri = [];
    let elle = 0;
    for (const y of yerler.filter((q) => commitli.includes(yerDosyasi(q.no)))) {
      const t = oku(KLASOR, y), taze = ilkler.get(y.no), ayri = (adlar) => adlar.filter((ad) => anlam(t, ad) !== anlam(taze, ad));
      const eski = ayri(KATMANLAR.filter((ad) => !KULLANICININ.includes(ad)));
      if (eski.length) altligiEski.push(`${yerDosyasi(y.no)} (${eski.join(', ')})`);
      if (Object.keys(t).join() !== Object.keys(taze).join()) elle++;
      else if (ayri(KULLANICININ).length) tablodanAyri.push(yerDosyasi(y.no));
    }
    ok('3.1 commitli dosyalarin altligi guncel', !altligiEski.length, altligiEski.length ? `arazi degismis ya da altlik katmani elle boyanmis; ikisinde de npm run gen:yerler altligi yeniler (elle boyanan silinir): ${altligiEski.join(', ')}` : '');
    ok('3.1 el degmemis dosyalar yerTarif.js tablosuyla ayni', !tablodanAyri.length, tablodanAyri.length
      ? `yerTarif.js tablosu ya da arazi degismis, bu dosyalar eski ilk surumde; baska klasore tasiyip npm run gen:yerler, sonra npm run gen:bolge:force kosun: ${tablodanAyri.join(', ')}` : `${commitli.length - elle} dosya; ${elle} dosya Tiled'dan gecmis`);
  }

  /* ---------------------------------------------------------------- 3.2 */
  {
    const kutu = (y) => ({ ...yerKosesi(y), w: YER_W, h: YER_H, ad: `yer ${y.no}` });
    const biner = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const kutular = yerler.map(kutu), engeller = [{ ...TARIF.parca, ad: 'kasaba' }, ...TARIF.parseller.map(([x, y], i) => ({ x, y, w: TARIF.parselBoy, h: TARIF.parselBoy, ad: `parsel ${i}` }))];
    const disari = kutular.filter((k) => k.x < 0 || k.y < 0 || k.x + k.w > W || k.y + k.h > H).map((k) => k.ad), binen = [];
    kutular.forEach((a, i) => { for (const b of [...kutular.slice(i + 1), ...engeller]) if (biner(a, b)) binen.push(`${a.ad} - ${b.ad}`); });
    ok('3.2 merkez pencerenin (20, 16) kosesi', yerKosesi({ x: 100, y: 50 }).x === 80 && yerKosesi({ x: 100, y: 50 }).y === 34 && YER_W === 40 && YER_H === 28);
    ok('3.2 pencereler bolgenin icinde', kutular.length === 33 && !disari.length, ilk(disari));
    ok('3.2 pencereler birbirine, kasabaya ve parsellere binmez', !binen.length, ilk(binen));
  }

  /* ---------------------------------------------------------------- 3.3 */
  {
    const eksik = [], fazla = [], yanlis = [];
    for (const y of yerler) {
      const t = ilkler.get(y.no), { yol = [], nesne } = YER_TARIFI[y.no];
      const varOlan = katman(t, 'nesneler').objects.map((o) => `${karoAdi(t.tilesets, o.gid)} ${o.x},${o.y} ${o.gid >= AYNA}`);
      if (varOlan.length !== nesne.length) fazla.push(`${y.no}: ${varOlan.length} / ${nesne.length}`);
      for (const [ad, dx, dy, flipX] of nesne) {
        const k = karolar.get(ad);
        if (!k || !varOlan.includes(`${k.set}:${k.id} ${Math.round((20 + dx) * 16) - Math.floor(k.w / 2)},${Math.round((16 + dy) * 16)} ${!!flipX}`)) eksik.push(`${y.no} ${ad} ${dx},${dy}`);
      }
      // Toprak: yalniz cim ve acik cim koseleri, yalniz elipslerin icinde; elipsi olan her yerde var
      const { toprak } = yerCoz(t, y, arazi);
      if (!!toprak.length !== !!yol.length) yanlis.push(`${y.no} toprak ${toprak.length}, elips ${yol.length}`);
      for (const q of toprak) if (q.harf !== 'p' || !'ga'.includes(arazi.kose[q.y][q.x]) || !yol.some(([dx, dy, rx, ry]) => ((q.x - y.x - dx) / rx) ** 2 + ((q.y - y.y - dy) / ry) ** 2 <= 1.3)) yanlis.push(`${y.no} ${q.x},${q.y}`);
    }
    ok('3.3 tablodaki her nesne dosyada yerinde ve yonunde, fazlasi yok', Object.keys(YER_TARIFI).length === 33 && !eksik.length && !fazla.length, `${ilk(eksik)}; ${ilk(fazla)}`);
    ok('3.3 toprak yalniz elipslerin icindeki cimi acar', !yanlis.length, ilk(yanlis));
    const say = (no, ad) => yerCoz(ilkler.get(no), yerNo(no), arazi).nesneler.filter((n) => n.ad === ad).length;
    ok('3.3 kapi tasi: iki ayak, bir ust', say(14, 'kapi_tasi_ayak') === 2 && say(14, 'kapi_tasi_ust') === 1);
    ok('3.3 mezarlik kapisi: iki direk, bir kemer', say(23, 'mezar_kapi_direk') === 2 && say(23, 'mezar_kapi_kemer') === 1);
  }

  /* ---------------------------------------------------------------- 3.4 */
  /** Kosulu tutan ilk kare: { yer, x, y } (x, y penceredeki kare); kosul(harfler, yukselti, sinir, X, Y). */
  const bul = (kosul) => {
    for (const yer of yerler) for (let y = 0; y < YER_H; y++) for (let x = 0; x < YER_W; x++) {
      const X = yerKosesi(yer).x + x, Y = yerKosesi(yer).y + y, i = Y * W + X, t = ilkler.get(yer.no);
      if (katman(t, 'yol').data[y * YER_W + x]) continue;
      if (kosul(arazi.kose[Y][X] + arazi.kose[Y][X + 1] + arazi.kose[Y + 1][X] + arazi.kose[Y + 1][X + 1], arazi.yukselti[i] >= 0, arazi.sinir[i] >= 0, X, Y)) return { yer, x, y, X, Y };
    }
    throw new Error('kosulu tutan kare yok');
  };
  const suyaKomsu = (X, Y) => [-1, 0, 1].some((b) => [-1, 0, 1].some((a) => 'wd'.includes(arazi.kose[Y + b]?.[X + a] || '-')));
  const koseler = ({ X, Y }) => [[X, Y], [X + 1, Y], [X, Y + 1], [X + 1, Y + 1]];
  const YOL = ['bolge_zemin', bolgeId('toprak_yol', 15, 0)], KUM = ['meadow_zemin', zeminId('kum', 15, 0)];
  /** Yerin temiz kopyasi, istenen karolar boyanmis. */
  const boyali = ({ yer, x, y }, ...boyalar) => {
    const t = structuredClone(ilkler.get(yer.no));
    for (const [ad, [set, id]] of boyalar) katman(t, ad).data[y * YER_W + x] = gidOf(t, set, id);
    return t;
  };
  {
    const cim = bul((h, duvar, sinir) => /^[ga]{4}$/.test(h) && !duvar && !sinir), su = bul((h) => h === 'wwww');
    const duvar = bul((h, d, s) => /^[ga]{4}$/.test(h) && d && !s), sinir = bul((h, d, s) => /^[ga]{4}$/.test(h) && s && !d);
    const kiyi = bul((h, d, s, X, Y) => h === 'ssss' && !d && !s && koseler({ X, Y }).some(([a, b]) => suyaKomsu(a, b)));
    const kumsal = bul((h, d, s, X, Y) => h === 'ssss' && !d && !s && !koseler({ X, Y }).some(([a, b]) => suyaKomsu(a, b)));
    const tas = bul((h, d, s) => h === 'tttt' && !d && !s);
    /** Tek sorun, beklenen dosya, katman ve kareyle. */
    const tekSorun = (ad, nerede, tmj, katmanAdi, desen) => {
      const { sorunlar } = yerCoz(tmj, nerede.yer, arazi), bas = `yer/${yerDosyasi(nerede.yer.no)} "${katmanAdi}" katmanı ${nerede.x},${nerede.y}: `;
      ok(`3.4 ${ad}`, sorunlar.length === 1 && sorunlar[0].startsWith(bas) && desen.test(sorunlar[0]), sorunlar.join(' | ') || 'sorun yok');
    };
    tekSorun('suya yol', su, boyali(su, ['yol', YOL]), 'yol', /suyun üstü boyanamaz/);
    tekSorun('suya kum', su, boyali(su, ['kum', KUM]), 'kum', /suyun üstü boyanamaz/);
    tekSorun('kat duvarina yol', duvar, boyali(duvar, ['yol', YOL]), 'yol', /kat duvarı/);
    tekSorun('bolge sinirina kum', sinir, boyali(sinir, ['kum', KUM]), 'kum', /bölge sınırı/);
    tekSorun('kiyi kumuna yol', kiyi, boyali(kiyi, ['yol', YOL]), 'yol', /kıyıda kum kalmalı/);
    tekSorun('yol katmanina kum karosu', cim, boyali(cim, ['yol', KUM]), 'yol', /meadow_zemin.*yalnız bolge_zemin setinin "toprak_yol"/);
    tekSorun('yol katmanina tas yol karosu', cim, boyali(cim, ['yol', ['bolge_zemin', bolgeId('tas_yol', 15, 0)]]), 'yol', /bolge_zemin.*yalnız bolge_zemin setinin "toprak_yol"/);
    tekSorun('kum katmanina toprak karosu', cim, boyali(cim, ['kum', YOL]), 'kum', /bolge_zemin.*yalnız meadow_zemin setinin "kum"/);
    const aynali = boyali(cim, ['yol', ['bolge_zemin', bolgeId('toprak_yol', 1, 0)]]);
    katman(aynali, 'yol').data[cim.y * YER_W + cim.x] += AYNA;
    tekSorun('aynalanmis toprak karosu (kosesi yanlis okunurdu)', cim, aynali, 'yol', /çevrilmiş/);

    /** Kule: ilk nesne kulenin kendisi. degis: nesneyi yerinde degistirir. */
    const kule = yerNo(3), nesneli = (degis) => { const t = structuredClone(ilkler.get(3)); degis(katman(t, 'nesneler').objects[0], t); return t; };
    const asil = katman(ilkler.get(3), 'nesneler').objects[0], ayak = { yer: kule, x: Math.floor((asil.x + asil.width / 2) / 16), y: Math.ceil(asil.y / 16) - 1 };
    tekSorun('pencere disina nesne', { ...ayak, x: ayak.x + 30 }, nesneli((o) => { o.x += 480; }), 'nesneler', /"yikik_kule".*pencerenin dışında/);
    tekSorun('ayagi ust kenarda nesne', { ...ayak, y: -1 }, nesneli((o) => { o.y = 0; }), 'nesneler', /pencerenin dışında/);
    tekSorun('buyutulmus nesne', { ...ayak, x: Math.floor((asil.x + asil.width) / 16) }, nesneli((o) => { o.width *= 2; o.height *= 2; }), 'nesneler', /"yikik_kule".*boyu değişmiş/);
    tekSorun('dondurulmus nesne', ayak, nesneli((o) => { o.rotation = 90; }), 'nesneler', /"yikik_kule".*döndürülmüş/);
    tekSorun('bas asagi nesne', ayak, nesneli((o) => { o.gid += 0x40000000; }), 'nesneler', /"yikik_kule".*döndürülmüş/);
    tekSorun('gid siz dikdortgen', { yer: kule, x: 10, y: 5 }, nesneli((o, t) => { katman(t, 'nesneler').objects.push({ id: 9999, name: '', type: '', x: 160, y: 96, width: 0, height: 0, rotation: 0, visible: true }); }), 'nesneler', /karo olmayan/);
    tekSorun('zemin karosu nesne olarak', { yer: kule, x: 10, y: 5 }, nesneli((o, t) => { katman(t, 'nesneler').objects.push({ id: 9999, gid: gidOf(t, 'meadow_zemin', 0), name: '', type: '', x: 160, y: 96, width: 16, height: 16, rotation: 0, visible: true }); }), 'nesneler', /yalnız meadow_nesne, bolge_nesne, yer_nesne/);
    const EK = { id: 9999, name: '', type: '', x: 160, y: 96, width: 16, height: 16, rotation: 0, visible: true };
    tekSorun('sablon nesnesi: silin denmez', { yer: kule, x: 10, y: 5 }, nesneli((o, t) => { katman(t, 'nesneler').objects.push({ id: 9999, template: 'fener.tx', x: 160, y: 96 }); }), 'nesneler', /: (?!.*silin).*Detach.*şablondan ayırın/);
    const ALTLIKTA = /altlık katmanına konmuş nesne, büyük haritaya gelmez; "nesneler" katmanına taşıyın/;
    tekSorun('altliga konmus nesne', { yer: kule, x: 10, y: 5 }, nesneli((o, t) => { katman(t, 'altlik_nesneler').objects.push({ ...EK, gid: gidOf(t, 'yer_nesne', 0) }); }), 'altlik_nesneler', ALTLIKTA);
    tekSorun('altliga konmus dikdortgen', { yer: kule, x: 10, y: 5 }, nesneli((o, t) => { katman(t, 'altlik_nesneler').objects.push(EK); }), 'altlik_nesneler', ALTLIKTA);

    /** Katmanin butunu icin tek sorun (karesiz). */
    const katmanSorunu = (ad, degis, bas) => {
      const { sorunlar } = yerCoz(nesneli((o, t) => degis(t)), kule, arazi);
      ok(`3.4 ${ad}`, sorunlar.length === 1 && sorunlar[0].startsWith(`yer/${yerDosyasi(3)} ${bas}`), sorunlar.join(' | ') || 'sorun yok');
    };
    const KAYDI = "katmanı kaydırılmış; Tiled'da katmanın Horizontal/Vertical Offset değerlerini 0 yapın";
    katmanSorunu('kaydirilmis nesneler', (t) => { katman(t, 'nesneler').offsetx = 64; }, `"nesneler" ${KAYDI}`);
    katmanSorunu('kaydirilmis yol', (t) => { katman(t, 'yol').offsety = 32; }, `"yol" ${KAYDI}`);
    katmanSorunu('kaydirilmis kum', (t) => { Object.assign(katman(t, 'kum'), { offsetx: 0, offsety: -0.5 }); }, `"kum" ${KAYDI}`);
    katmanSorunu('bilinmeyen altlik katmani', (t) => { t.layers.push({ ...katman(t, 'altlik_su'), id: 90, name: 'altlik_agac' }); }, '"altlik_agac" katmanı tanınmıyor');
    katmanSorunu('iki kez konmus altlik katmani', (t) => { t.layers.push({ ...katman(t, 'altlik_su'), id: 90 }); }, '"altlik_su" katmanı iki kez var');
    const sifirli = yerCoz(nesneli((o, t) => { for (const l of t.layers) Object.assign(l, { offsetx: 0, offsety: 0 }); }), kule, arazi).sorunlar;
    ok('3.4 sifir kaydirma sorun degil', !sifirli.length, sifirli.join(' | '));

    const ikili = boyali(su, ['yol', YOL]);
    ikili.layers.push({ id: 90, name: 'notlar', type: 'objectgroup', objects: [] });
    ok('3.4 birden cok sorun ayri satirlarda', yerCoz(ikili, su.yer, arazi).sorunlar.length === 2, yerCoz(ikili, su.yer, arazi).sorunlar.join(' | '));
    const genis = bul((h, d, s, X, Y) => h === 'wwww' && 'wd'.includes(arazi.kose[Y][X + 2] ?? '-') && 'wd'.includes(arazi.kose[Y + 1][X + 2] ?? '-')), serit = boyali(genis, ['yol', YOL]);
    katman(serit, 'yol').data[genis.y * YER_W + genis.x + 1] = gidOf(serit, ...YOL);
    const seritte = yerCoz(serit, genis.yer, arazi).sorunlar;
    ok('3.4 ayni sorunun kareleri tek satirda, sayisiyla', seritte.length === 1 && seritte[0].includes(`${genis.x},${genis.y} ve 1 kare daha: suyun`), seritte.join(' | '));

    // Yanlis fircayla 6 x 5 leke, her kare baska bir numara: karo numarasi satirlari ayirmaz
    const leke = structuredClone(ilkler.get(3));
    for (let b = 0; b < 5; b++) for (let a = 0; a < 6; a++) katman(leke, 'yol').data[(7 + b) * YER_W + 12 + a] = gidOf(leke, 'meadow_zemin', b * 6 + a);
    const lekede = yerCoz(leke, yerNo(3), arazi).sorunlar;
    ok('3.4 yanlis fircayla 6 x 5 leke tek satir: katman ve ilk kare', lekede.length === 1 && lekede[0].startsWith(`yer/${yerDosyasi(3)} "yol" katmanı 12,7 ve 29 kare daha: buraya konmayan karo (meadow_zemin`), `${lekede.length} satir: ${lekede.slice(0, 2).join(' | ')}`);

    const temiz = (nerede, tmj) => { const c = yerCoz(tmj, nerede.yer, arazi), k = koseler(nerede); return { sorun: c.sorunlar.join(), harf: k.map(([x, y]) => c.toprak.find((q) => q.x === x && q.y === y)?.harf ?? '-').join('') }; };
    const say = (ad, nerede, tmj, harf) => { const c = temiz(nerede, tmj); ok(`3.4 ${ad}`, !c.sorun && c.harf === harf, `${c.sorun} ${c.harf}`); };
    say('tas yola denk gelen yol sorun degil, tas kalir', tas, boyali(tas, ['yol', YOL]), '----');
    say('cime yol: p', cim, boyali(cim, ['yol', YOL]), 'pppp');
    say('yalniz boyanan kose degisir', cim, boyali(cim, ['yol', ['bolge_zemin', bolgeId('toprak_yol', 6, 2)]]), '-pp-');
    say('kumsalin icine yol: p', kumsal, boyali(kumsal, ['yol', YOL]), 'pppp');
    say('kumsala kum: degisiklik yok', kumsal, boyali(kumsal, ['kum', KUM]), '----');
    say('ayni koseye ikisi: kum kazanir', cim, boyali(cim, ['yol', YOL], ['kum', KUM]), 'ssss');
    say('kiyida ustune kum da boyanmis yol sorun degil', kiyi, boyali(kiyi, ['yol', YOL], ['kum', KUM]), '----');
    const ozellikli = nesneli((o) => { o.properties = [{ name: 'isik', type: 'string', value: 'lantern' }]; o.gid += AYNA; }), n = yerCoz(ozellikli, kule, arazi).nesneler[0];
    ok('3.4 nesne buyuk haritanin karosunda, yonu ve kendi ozellikleriyle', n.no === 3 && n.ad === 'yikik_kule' && n.x === kule.x + (asil.x + asil.width / 2) / 16 - 20 && n.y === kule.y && n.flipX === true && JSON.stringify(n.properties) === '[{"name":"isik","type":"string","value":"lantern"}]', JSON.stringify(n));
    const eksikKatman = structuredClone(ilkler.get(3));
    eksikKatman.layers = eksikKatman.layers.filter((l) => !KULLANICININ.includes(l.name));
    const bos = yerCoz(eksikKatman, kule, arazi);
    ok('3.4 silinmis yol, kum, nesneler katmani bos sayilir', !bos.sorunlar.length && !bos.toprak.length && !bos.nesneler.length, bos.sorunlar.join());
  }

  /* ---------------------------------------------------------------- 3.5 */
  {
    const hata = (klasor, liste) => { try { yerleriOku(klasor, arazi, liste); return ''; } catch (e) { return e.message; } };
    const saglam = yerleriOku(ilkKlasor, arazi);
    ok('3.5 saglam klasor: 33 yerin topragi ve nesneleri', saglam.toprak.length > 300 && saglam.nesneler.length === Object.values(YER_TARIFI).reduce((s, y) => s + y.nesne.length, 0) && new Set(saglam.nesneler.map((n) => n.no)).size === 33, `${saglam.toprak.length} kose, ${saglam.nesneler.length} nesne`);
    const klasor = kopya('bozuk'), CSV = "Tiled'da Map > Map Properties > Tile Layer Format: CSV yapın";
    const bozmalar = [
      [2, 'base64', CSV, (t) => { for (const l of t.layers) if (l.data) Object.assign(l, { data: Buffer.alloc(4480).toString('base64'), encoding: 'base64' }); }],
      [3, 'genislik 50', '50 x 28', (t) => { t.width = 50; for (const l of t.layers) if (l.data) Object.assign(l, { width: 50, data: new Array(1400).fill(0) }); }],
      [4, 'sonsuz harita', 'sonsuz', (t) => { t.infinite = true; for (const l of t.layers) if (l.data) { delete l.data; l.chunks = []; } }],
      [5, 'yabanci katman', '"notlar"', (t) => { t.layers.push({ id: 90, name: 'notlar', type: 'tilelayer', width: 40, height: 28, data: new Array(1120).fill(0) }); }],
      [6, 'grup katmani', '"grup 1"', (t) => { t.layers = [{ id: 90, name: 'grup 1', type: 'group', layers: t.layers }]; }],
      [7, 'iki yol katmani', 'iki kez', (t) => { t.layers.push({ ...katman(t, 'yol'), id: 90 }); }],
      [8, 'harita olmayan JSON', 'Tiled haritası değil', (t) => { for (const a of Object.keys(t)) delete t[a]; }],
    ];
    for (const [no, , , boz] of bozmalar) { const t = structuredClone(ilkler.get(no)); boz(t); yaz(klasor, yerNo(no), t); }
    fs.rmSync(path.join(klasor, yerDosyasi(9)));
    yaz(klasor, yerNo(10), '{"width": 40, ');
    const hepsi = [...bozmalar, [9, 'eksik dosya', 'npm run gen:yerler'], [10, 'yarim kalmis dosya', 'okunamadı']];
    for (const [no, ad, desen] of hepsi) { const m = hata(klasor, [yerNo(no)]); ok(`3.5 ${ad}`, m.includes(yerDosyasi(no)) && m.includes(desen), m.replaceAll('\n', ' ')); }
    const toplu = hata(klasor);
    ok('3.5 butun sorunlar tek iletide', hepsi.every(([no, , desen]) => toplu.split('\n').some((s) => s.includes(yerDosyasi(no)) && s.includes(desen))), toplu.split('\n').length + ' satir');
  }

  /* ---------------------------------------------------------------- 3.6 ve 3.7 */
  {
    const boylar = new Map(YER_SETLERI.map((ad) => [ad, setleriOku([ad, 'meadow_engel']).ilkGid.meadow_engel - 1]));
    boylar.set('meadow_engel', setleriOku(['meadow_engel', 'yer_nesne']).ilkGid.yer_nesne - 1);
    /** Setleri ters sirada, gid'leri ona gore yeniden numaralanmis kopya (Tiled'in kaydederken yapabildigi gibi). */
    const tersten = (asil) => {
      const t = structuredClone(asil);
      let gid = 1;
      t.tilesets = [...asil.tilesets].reverse().map((s) => { const y = { ...s, firstgid: gid }; gid += boylar.get(setAdi(s)); return y; });
      const cevir = (g) => { if (!g) return 0; const [set, id] = karoAdi(asil.tilesets, g).split(':'); return gidOf(t, set, Number(id)) + (g >= AYNA ? AYNA : 0); };
      for (const l of t.layers) { if (l.data) l.data = l.data.map(cevir); for (const o of l.objects ?? []) o.gid = cevir(o.gid); }
      return t;
    };
    const farkli = yerler.filter((y) => JSON.stringify(yerCoz(tersten(ilkler.get(y.no)), y, arazi)) !== JSON.stringify(yerCoz(ilkler.get(y.no), y, arazi))).map((y) => y.no);
    ok('3.6 ters sirali setlerle 33 yer ayni cozulur', tersten(ilkler.get(1)).tilesets[0].source.includes('yer_nesne') && !farkli.length, ilk(farkli));

    const listesiTers = { ...ilkler.get(3), tilesets: [...ilkler.get(3).tilesets].reverse() };
    ok('3.6 set listesi firstgid sirasinda olmasa da ayni cozulur', JSON.stringify(yerCoz(listesiTers, yerNo(3), arazi)) === JSON.stringify(yerCoz(ilkler.get(3), yerNo(3), arazi)));

    const klasor = kopya('elle'), yol = (no) => path.join(klasor, yerDosyasi(no)), bozSu = (t) => katman(t, 'altlik_su').data.fill(gidOf(t, 'meadow_zemin', 0), 100, 160);
    // 1: ters setler; altlik bozuk
    const ters = tersten(ilkler.get(1));
    bozSu(ters); katman(ters, 'altlik_nesneler').objects = [];
    yaz(klasor, yerNo(1), ters);
    // 6: kullanici sinir setini cikarmis, altligin bir katmanini silmis
    const eksikSet = structuredClone(ilkler.get(6));
    eksikSet.tilesets = eksikSet.tilesets.filter((s) => setAdi(s) !== 'sinir_zemin' && setAdi(s) !== 'yukselti_zemin');
    eksikSet.layers = eksikSet.layers.filter((l) => l.name !== 'altlik_sinir');
    yaz(klasor, yerNo(6), eksikSet);
    // 3: el emegi. Nesne, toprak, kendi katmani ve ozelligi; altlik bozuk
    const elle = structuredClone(ilkler.get(3));
    katman(elle, 'nesneler').objects.push({ id: elle.nextobjectid++, gid: gidOf(elle, 'yer_nesne', 0) + AYNA, x: 33.25, y: 64.5, width: 132, height: 92, rotation: 0, visible: true, name: 'benim', type: '', properties: [{ name: 'isik', type: 'string', value: 'lantern' }] });
    katman(elle, 'yol').data[45] = gidOf(elle, ...YOL);
    elle.layers.push({ id: elle.nextlayerid++, name: 'notlarım', type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects: [{ id: elle.nextobjectid++, name: 'çeşme gelecek', type: '', x: 10, y: 10, width: 5, height: 5, rotation: 0, visible: true }] });
    bozSu(elle);
    yaz(klasor, yerNo(3), elle);
    // 2: Tiled'dan gecmis (alanlar sirali, girintili), altligi guncel; 4: yarim kalmis; 7: silinmis; 8: baska boy
    const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((a) => [a, sirali(v[a])])) : v);
    yaz(klasor, yerNo(2), JSON.stringify(sirali(ilkler.get(2)), null, 1));
    yaz(klasor, yerNo(4), '{"layers": [');
    fs.rmSync(yol(7));
    yaz(klasor, yerNo(8), { ...ilkler.get(8), width: 50 });
    // 9: kullanici altlik katmanlarini gruplamis; 10: set buyumus ama dosyada eski numaralar (sonraki set ustune biniyor)
    const gruplu = structuredClone(ilkler.get(9));
    gruplu.layers = [{ id: gruplu.nextlayerid++, name: 'altlik_hepsi', type: 'group', layers: gruplu.layers.filter((l) => l.name.startsWith('altlik_')) }, ...gruplu.layers.filter((l) => !l.name.startsWith('altlik_'))];
    yaz(klasor, yerNo(9), gruplu);
    const buyumus = structuredClone(ilkler.get(10));
    buyumus.tilesets.find((s) => setAdi(s) === 'yukselti_zemin').firstgid = gidOf(buyumus, 'bolge_zemin', 10);
    yaz(klasor, yerNo(10), buyumus);
    // 11: altliga nesne konmus (altligi da bozuk); 12: altlik katmanlari kaydirilmis; 31: arazi degismis, gecit eski yerinde kalmis
    const altlikta = structuredClone(ilkler.get(11));
    katman(altlikta, 'altlik_nesneler').objects.push({ id: altlikta.nextobjectid++, gid: gidOf(altlikta, 'yer_nesne', 0), x: 160, y: 96, width: 132, height: 92, rotation: 0, visible: true, name: '', type: '' });
    bozSu(altlikta);
    yaz(klasor, yerNo(11), altlikta);
    const kaymis = structuredClone(ilkler.get(12));
    katman(kaymis, 'altlik_su').offsetx = 32; katman(kaymis, 'altlik_nesneler').offsety = -16;
    yaz(klasor, yerNo(12), kaymis);
    const eskiGecit = structuredClone(ilkler.get(31));
    for (const o of katman(eskiGecit, 'altlik_nesneler').objects) o.x += 48;
    yaz(klasor, yerNo(31), eskiGecit);
    // 23: kullanici yukselti setini cikarmis; kendi nesneleri son setin (yer_nesne) yuksek numaralarinda
    const yuksek = structuredClone(ilkler.get(23));
    yuksek.tilesets = yuksek.tilesets.filter((s) => setAdi(s) !== 'yukselti_zemin');
    yaz(klasor, yerNo(23), yuksek);
    const oncekiler = new Map(fs.readdirSync(klasor).map((f) => [f, fs.readFileSync(path.join(klasor, f), 'utf8')]));
    const ayni = (no) => fs.readFileSync(yol(no), 'utf8') === oncekiler.get(yerDosyasi(no));

    const k1 = kos(klasor), satir = (no) => k1.stdout.split('\n').find((s) => s.includes(yerDosyasi(no))) ?? '';
    const t1 = oku(klasor, yerNo(1)), t3 = oku(klasor, yerNo(3)), t6 = oku(klasor, yerNo(6));
    ok('3.6 ters sirali dosyada altlik dogru karolarla tazelenir', /~ altlık tazelendi \(altlik_su\): /.test(satir(1)) && !altlikFarki(t1, yerNo(1)) && kullanici(t1) === kullanici(ters) && JSON.stringify(t1.tilesets) === JSON.stringify(ters.tilesets), `${satir(1).trim()}; ${altlikFarki(t1, yerNo(1))}`);
    ok('3.6 eksik set sona eklenir, silinen altlik katmani yerine gelir', /~ altlık tazelendi \(altlik_sinir\): /.test(satir(6)) && !altlikFarki(t6, yerNo(6)) && kullanici(t6) === kullanici(eksikSet) && t6.tilesets.slice(0, eksikSet.tilesets.length).map(setAdi).join() === eksikSet.tilesets.map(setAdi).join()
      && t6.tilesets.some((s) => setAdi(s) === 'sinir_zemin') && t6.layers.map((l) => l.name).join() === KATMANLAR.join() && new Set(t6.layers.map((l) => l.id)).size === t6.layers.length && t6.nextlayerid > Math.max(...t6.layers.map((l) => l.id)), `${altlikFarki(t6, yerNo(6))}; ${t6.tilesets.map((s) => `${setAdi(s)} ${s.firstgid}`).join()}`);
    // gid'ler ayni kalsa da eklenen set onlarin ustune binerse nesneler BASKA nesneye doner: anlam da ayni kalmali
    const t23 = oku(klasor, yerNo(23)), cozum = (t, no) => JSON.stringify(yerCoz(t, yerNo(no), arazi)), donusen = [1, 3, 6, 12, 23, 31].filter((no) => cozum(oku(klasor, yerNo(no)), no) !== cozum(JSON.parse(oncekiler.get(yerDosyasi(no))), no));
    ok('3.6 eksik set eklenince altlik duzelir', /~ altlık tazelendi \(altlik_yukselti\): /.test(satir(23)) && !altlikFarki(t23, yerNo(23)) && setAdi(t23.tilesets.at(-1)) === 'yukselti_zemin', `${satir(23).trim()}; ${altlikFarki(t23, yerNo(23))}`);
    ok('3.6 tazelenen dosyalarin topragi ve nesneleri ayni cozulur', !donusen.length, ilk(donusen));
    ok('3.6 buyumus set: yanlis karo yazilmaz, ne yapilacagi soylenir', /! .*"bolge_zemin" karo seti büyümüş.*Tiled'da/.test(satir(10)) && ayni(10), satir(10).trim());
    ok('3.7 gruplanmis altlik: ikinci kopya eklenmez, ne yapilacagi soylenir', /! .*"altlik_hepsi" katmanı bir grup/.test(satir(9)) && ayni(9), satir(9).trim());
    ok('3.7 altlik duzelir, uc kullanici katmani ve taninmayan katman aynen kalir', /~ altlık tazelendi \(altlik_su\): /.test(satir(3)) && !altlikFarki(t3, yerNo(3)) && kullanici(t3) === kullanici(elle) && JSON.stringify(katman(t3, 'notlarım')) === JSON.stringify(katman(elle, 'notlarım')), satir(3).trim());
    ok('3.7 altliga konmus nesne: dosyaya dokunulmaz, nesne ve ne yapilacagi soylenir', /! .*"altlik_nesneler" katmanı 14,5: altlık katmanına konmuş nesne.*taşıyın.*dokunulmadı/.test(satir(11)) && ayni(11), satir(11).trim());
    const t12 = oku(klasor, yerNo(12)), t31 = oku(klasor, yerNo(31));
    ok('3.7 kaydirilmis altlik yerine oturur', /~ altlık tazelendi \(altlik_su, altlik_nesneler\): /.test(satir(12)) && t12.layers.every((l) => !l.offsetx && !l.offsety) && kullanici(t12) === kullanici(kaymis), satir(12).trim());
    ok('3.7 eski yerinde kalmis gecit el emegi sayilmaz, tazelenir', /~ altlık tazelendi \(altlik_nesneler\): /.test(satir(31)) && katman(t31, 'altlik_nesneler').objects.length > 0 && anlam(t31, 'altlik_nesneler') === anlam(ilkler.get(31), 'altlik_nesneler'), satir(31).trim());
    ok('3.7 altligi guncel dosyaya dokunulmaz (Tiled bicimi de kalir)', /- değişmedi: /.test(satir(2)) && ayni(2) && /- değişmedi: /.test(satir(5)) && ayni(5), satir(2).trim());
    ok('3.7 okunamayan ve boyu yanlis dosya: ! ile soylenir, oldugu gibi kalir, cikis 1', k1.status === 1 && /! /.test(satir(4)) && ayni(4) && /! .*50 x 28/.test(satir(8)) && ayni(8), `${satir(4).trim()} | ${satir(8).trim()}`);
    ok('3.7 silinmis dosyanin ilk surumu yazilir', /\+ yazıldı: /.test(satir(7)) && fs.readFileSync(yol(7), 'utf8') === fs.readFileSync(path.join(ilkKlasor, yerDosyasi(7)), 'utf8'));
    ok('3.7 klasorde yarim dosya kalmaz', fs.readdirSync(klasor).join() === ADLAR.join(), fs.readdirSync(klasor).filter((f) => !ADLAR.includes(f)).join());

    const izler = () => fs.readdirSync(klasor).map((f) => `${f} ${fs.statSync(path.join(klasor, f)).mtimeMs}`).join();
    const once = izler(), k2 = kos(klasor);
    ok('3.7 ikinci kosu hicbir dosyaya dokunmaz', izler() === once && !/[~+] /.test(k2.stdout) && (k2.stdout.match(/- değişmedi: /g) || []).length === 28, `${(k2.stdout.match(/ {2}! /g) || []).length} dosya okunamadi`);
    const k3 = kos(klasor, '--force');
    ok('3.7 --force yok: cikis 1, ne yapilacagini soyler, dosyaya dokunmaz', k3.status === 1 && /bu aracın --force seçeneği yok; ilk sürümü istiyorsanız dosyayı başka yere taşıyın/.test(k3.stdout + k3.stderr) && izler() === once, (k3.stdout + k3.stderr).trim());
  }

  /* ---------------------------------------------------------------- 3.8 */
  {
    const ozellikler = new Map(['meadow_nesne', 'bolge_nesne', 'yer_nesne'].flatMap((set) => JSON.parse(fs.readFileSync(abs(`assets/tilesets/${set}.tsj`), 'utf8')).tiles
      .map((k) => [`${set}:${k.id}`, Object.fromEntries((k.properties ?? []).map((q) => [q.name, q.value]))])));
    /** Nesnelerin kati kareleri, oyunun kurali: 'x,y' (penceredeki kare). */
    const katiKareler = (tmj) => new Set(katman(tmj, 'nesneler').objects.flatMap((o) => {
      const { taban, yurunur } = ozellikler.get(karoAdi(tmj.tilesets, o.gid));
      return yurunur ? [] : tabanHucreleri({ x: o.x + o.width / 2, y: o.y, flipX: o.gid >= AYNA, tabanPx: parseTaban(taban) });
    }).map(String));
    /** Pencerenin kosesinden (0,0) yuruyerek varilan kareler. */
    const varilan = (kati) => {
      const gorulen = new Set(['0,0']), sira = [[0, 0]];
      for (const [x, y] of sira) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (a < 0 || b < 0 || a >= YER_W || b >= YER_H || kati.has(`${a},${b}`) || gorulen.has(`${a},${b}`)) continue;
        gorulen.add(`${a},${b}`); sira.push([a, b]);
      }
      return gorulen;
    };
    // ic: cevrenin tam ortasinda bos bir kare; kapi: girisin acik kareleri
    for (const [no, ad, ic, kapi] of [[19, 'coban agili', '20,19', ['19,22', '20,22']], [23, 'mezarlik', '20,17', ['19,11', '20,11']]]) {
      const kati = katiKareler(ilkler.get(no)), acik = varilan(kati), kapali = varilan(new Set([...kati, ...kapi]));
      ok(`3.8 ${ad}: kapisi acik, iceri girilir`, !kapi.some((k) => kati.has(k)) && !kati.has(ic) && acik.has(ic));
      ok(`3.8 ${ad}: kapisindan baska yerden girilmez`, !kapali.has(ic), kapali.has(ic) ? 'citte bosluk var' : '');
    }
  }
} finally { fs.rmSync(gecici, { recursive: true, force: true }); }

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
