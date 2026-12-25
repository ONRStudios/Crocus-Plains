/**
 * tools/gen-yerler.js
 * ---------------------------------------------------------------------------
 * 33 YERIN KUCUK TILED HARITALARI: assets/maps/yer/NN-ad.tmj (40 x 28 karo).
 *
 *   dosya YOKSA   ilk surumu tools/bolge/yerTarif.js tablosundan yazilir
 *   dosya VARSA   yalniz altlik_* katmanlari (cevredeki gercek arazi; kilitli, yalniz gormek
 *                 icin) guncel araziyle tazelenir. yol, kum, nesneler ve kullanicinin ekledigi
 *                 her sey oldugu gibi kalir; altlik da guncelse dosyaya hic dokunulmaz
 *
 *   npm run gen:yerler
 *   --hedef <klasor>   baska klasorde calisir (testler icin)
 *
 * --force YOKTUR: yerler elle duzenlenir, hicbir kosul onlarin ustune yazdirmaz. Yazma tek
 * adimdir (yan dosyaya yaz, adini degistir): yarida kesilirse eski dosya saglam kalir.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash } from './dunya/firca.js';
import { koseBiti } from './dunya/harita.js';
import { bolgeId } from './dunya/bolgeDuzen.js';
import { TARIF } from './bolge/tarif.js';
import { setleriOku, zeminVerileri } from './bolge/katman.js';
import { YER_TARIFI } from './bolge/yerTarif.js';
import { YER_W, YER_H, AYNA, yerKosesi, yerDosyasi, yerOku, gidCozucu, setAdi } from './bolge/yer.js';
import { araziHazirla, yapiNesneleri, SETLER } from './gen-bolge.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REL = 'assets/maps/yer';
const K = 16;

/** Alttan uste katmanlar: buyuk haritanin sirasi; boyanan yol ve kum kendi altliginin hemen ustunde. */
const KATMANLAR = ['altlik_cim', 'altlik_acik_cim', 'altlik_doga', 'altlik_yol', 'yol', 'altlik_tas_yol', 'altlik_kum', 'kum', 'altlik_su', 'altlik_derin', 'altlik_yukselti', 'altlik_sinir', 'altlik_nesneler', 'nesneler'];
const altlikMi = (ad) => ad.startsWith('altlik_');

/* ------------------------------------------------------------------ ilk surum */
const { ilkGid, tilesets, karolar } = setleriOku([...new Set([...SETLER, 'yer_nesne'])], '../../tilesets');

/** Buyuk haritadaki H*W dizinin o yerin penceresine dusen parcasi. */
const pencere = (veri, { x, y }) => Array.from({ length: YER_W * YER_H }, (_, i) => veri[(y + Math.floor(i / YER_W)) * TARIF.W + x + (i % YER_W)]);

/** Tablodaki toprak elipslerinden `yol` katmani. Yalniz cimi acar; kenari hafif oynak. */
function toprakKatmani({ kose }, yer) {
  const { x: kx, y: ky } = yerKosesi(yer);
  const acilan = (a, b) => 'ga'.includes(kose[b][a]) && (YER_TARIFI[yer.no].yol ?? []).some(([dx, dy, rx, ry]) => ((a - yer.x - dx) / rx) ** 2 + ((b - yer.y - dy) / ry) ** 2 <= 0.8 + hash(a, b, 5) * 0.5);
  const yeni = Array.from({ length: YER_H + 1 }, (_, b) => Array.from({ length: YER_W + 1 }, (_, a) => acilan(kx + a, ky + b)));
  // Eski yolun koseleri de karoya girer: yeni toprak yola dikissiz baglanir, arada cim seridi kalmaz
  const dolu = yeni.map((satir, b) => satir.map((v, a) => v || 'pt'.includes(kose[ky + b][kx + a])));
  return Array.from({ length: YER_W * YER_H }, (_, i) => {
    const a = i % YER_W, b = Math.floor(i / YER_W);
    return koseBiti(yeni, a, b, Boolean) ? ilkGid.bolge_zemin + bolgeId('toprak_yol', koseBiti(dolu, a, b, Boolean), Math.floor(hash(kx + a, ky + b, 77) * 3)) : 0;
  });
}

/** Ayagi verilen pikselde duran karo-nesne (kimligi haritaKur verir). */
function nesne(ad, x, y, flipX) {
  const k = karolar.get(ad);
  if (!k) throw new Error(`nesne setlerinde '${ad}' karosu yok`);
  return { gid: flipX ? k.gid + AYNA : k.gid, x: Math.round(x) - Math.floor(k.w / 2), y: Math.round(y), width: k.w, height: k.h, rotation: 0, visible: true, name: '', type: '' };
}

/** Yapilardan (gecit, kopru, selale...) resmi pencereye degenler: ayagi disarida kalan koprunun ucu da gorunsun. */
function yapilar(yer) {
  const { x: kx, y: ky } = yerKosesi(yer);
  return yapiNesneleri().map(({ ad, x, y, flipX }) => nesne(ad, (x - kx) * K, (y - ky) * K, flipX))
    .filter((o) => o.x < YER_W * K && o.x + o.width > 0 && o.y > 0 && o.y - o.height < YER_H * K);
}

/** Yerin ilk surumu: Tiled haritasi. */
function haritaKur(yer, arazi, zemin) {
  const veri = {
    ...Object.fromEntries(Object.entries(zemin).map(([ad, v]) => [`altlik_${ad}`, pencere(v, yerKosesi(yer))])),
    yol: toprakKatmani(arazi, yer), kum: new Array(YER_W * YER_H).fill(0),
  };
  let sonId = 0;
  const kimlikli = (liste) => liste.map((o) => ({ id: ++sonId, ...o }));
  const gruplar = { altlik_nesneler: kimlikli(yapilar(yer)), nesneler: kimlikli(YER_TARIFI[yer.no].nesne.map(([ad, dx, dy, flipX]) => nesne(ad, (YER_W / 2 + dx) * K, (yer.y - yerKosesi(yer).y + dy) * K, flipX))) };
  const layers = KATMANLAR.map((name, i) => ({
    id: i + 1, name, ...(altlikMi(name) && { locked: true }),
    ...(veri[name] ? { type: 'tilelayer', width: YER_W, height: YER_H, data: veri[name] } : { type: 'objectgroup', draworder: 'topdown', objects: gruplar[name] }),
    x: 0, y: 0, opacity: 1, visible: true,
  }));
  return {
    compressionlevel: -1, height: YER_H, width: YER_W, infinite: false, orientation: 'orthogonal',
    renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
    tilewidth: K, tileheight: K, nextlayerid: layers.length + 1, nextobjectid: sonId + 1, backgroundcolor: '#1a2b1e',
    tilesets, layers,
  };
}

/* ------------------------------------------------------------------ altligi tazeleme */
/** Bizim gid'imizi dosyanin kendi numarasina ceviren fonksiyon; dosyada olmayan set listenin sonuna eklenir. */
function gidCevirici(tmj) {
  const bizim = gidCozucu(tilesets), bellek = new Map([[0, 0]]);
  return (gid) => {
    if (bellek.has(gid)) return bellek.get(gid);
    const { set, id, ayna } = bizim(gid);
    let t = tmj.tilesets.find((q) => setAdi(q) === set);
    if (!t) {
      const son = tmj.tilesets.reduce((a, b) => (b.firstgid > a.firstgid ? b : a), { firstgid: 1 });
      const boy = tmj.tilesets.length ? setleriOku([setAdi(son), set]).ilkGid[set] - 1 : 0;      // son setin karo sayisi
      t = { firstgid: son.firstgid + boy, source: `../../tilesets/${set}.tsj` };
      tmj.tilesets.push(t);
    }
    const yeni = t.firstgid + id;
    // Set buyumus, dosya eski numaralarla kaldi: numara sonraki sete tasar
    if (gidCozucu(tmj.tilesets)(yeni).set !== set) throw new Error(`"${set}" karo seti büyümüş; dosyayı Tiled'da bir kez açıp kaydedin, sonra bu aracı yeniden çalıştırın`);
    bellek.set(gid, ayna ? yeni + AYNA : yeni);
    return bellek.get(gid);
  };
}

const nesneOzu = (liste) => JSON.stringify(liste.map(({ gid, x, y, width, height }) => [gid, x, y, width, height]));

/** tmj'nin altlik_* katmanlarini `taze`ninkilerle esitler (tmj yerinde degisir). Bir sey degistiyse true. */
function altligiTazele(tmj, taze) {
  const cevir = gidCevirici(tmj), kimlik = (l) => l.map((o) => ({ ...o, id: tmj.nextobjectid++ }));
  const setSayisi = tmj.tilesets.length;
  let degisti = false, onceki = -1;                            // onceki: siradaki bir ustteki katmanin yeri
  for (const t of taze.layers) {
    let yer = tmj.layers.findIndex((l) => l.name === t.name && l.type === t.type);
    if (altlikMi(t.name)) {
      const data = t.data?.map(cevir), objects = t.objects?.map((o) => ({ ...o, gid: cevir(o.gid) }));
      if (yer < 0) {
        yer = onceki + 1;
        tmj.layers.splice(yer, 0, { ...t, id: tmj.nextlayerid++, ...(data ? { data } : { objects: kimlik(objects) }) });
        degisti = true;
      }
      const l = tmj.layers[yer];
      if (data ? data.some((g, i) => g !== l.data[i]) : nesneOzu(objects) !== nesneOzu(l.objects)) {
        if (data) l.data = data; else l.objects = kimlik(objects);
        degisti = true;
      }
    }
    if (yer >= 0) onceki = yer;
  }
  return degisti || tmj.tilesets.length !== setSayisi;
}

/* ------------------------------------------------------------------ komut satiri */
/** Tek adimda yazar: once yanina, sonra adini degistirerek. */
function yaz(dosya, tmj) {
  const yan = `${dosya}.yazilan`;
  try {
    fs.writeFileSync(yan, `${JSON.stringify(tmj)}\n`, { encoding: 'utf8', flush: true });
    fs.renameSync(yan, dosya);
  } catch (e) {
    fs.rmSync(yan, { force: true });
    throw new Error(`dosya yazılamadı (${e.code}); başka bir programda açıksa kapatıp yeniden deneyin`);
  }
}

function calistir(arg) {
  if (arg.includes('--force')) {
    console.log('  ! bu aracın --force seçeneği yok; ilk sürümü istiyorsanız dosyayı başka yere taşıyın');
    return 1;
  }
  const i = arg.indexOf('--hedef');
  if (i >= 0 && !arg[i + 1]) { console.log('  ! --hedef bir klasör ister'); return 1; }
  const klasor = i >= 0 ? path.resolve(arg[i + 1]) : path.join(ROOT, REL), goster = (no) => (i >= 0 ? path.join(klasor, yerDosyasi(no)) : `${REL}/${yerDosyasi(no)}`);
  fs.mkdirSync(klasor, { recursive: true });
  const arazi = araziHazirla({ yersiz: true }), zemin = zeminVerileri(arazi, ilkGid, TARIF.parca);
  let cikis = 0;
  for (const yer of TARIF.yerler) {
    const dosya = path.join(klasor, yerDosyasi(yer.no)), soyle = (ne) => console.log(`  ${ne}: ${goster(yer.no)}`);
    const { tmj, yok, sorunlar } = yerOku(klasor, yer.no);
    try {
      if (!tmj && !yok) throw new Error(sorunlar.join('; '));
      const taze = haritaKur(yer, arazi, zemin);
      if (yok) { yaz(dosya, taze); soyle('+ yazıldı'); } else if (altligiTazele(tmj, taze)) { yaz(dosya, tmj); soyle('~ altlık tazelendi'); } else soyle('- değişmedi');
    } catch (e) { console.log(`  ! ${goster(yer.no)}: ${e.message} (dosyaya dokunulmadı)`); cikis = 1; }
  }
  return cikis;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = calistir(process.argv.slice(2));
