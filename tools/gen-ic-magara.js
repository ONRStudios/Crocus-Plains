/**
 * tools/gen-ic-magara.js
 * ---------------------------------------------------------------------------
 * MAGARANIN UC KATI: assets/maps/ic_magara_{1,2,3}.tmj ve boyanmis karo setleri
 * assets/tilesets/ic_magara_{1,2,3}.{tsj,png}. Kaynak tools/ic/magara/: kayanin sekli
 * plan.js, elle konan nesne, canli ve kapilar elle.js, serpilen susler yerlesim.js.
 *
 *   npm run gen:ic-magara                  dosyasi olmayan kati yazar, var olana dokunmaz
 *   npm run gen:ic-magara:force            ustune yazar - Tiled'da elle degismis katta DURUR
 *   npm run gen:ic-magara -- --zemin       yalniz kaya, su ve zemin (plan.js degisince):
 *                                          resim, 'zemin' ve 'collision_oto'; nesnelere dokunmaz
 *   npm run gen:ic-magara -- --onizleme    diskteki haritanin tam resmi: onizleme/magara/cikti/kat-<n>.png
 *   --kat 1,3                              yalniz bu katlar
 *   --hedef <klasor>                       assets/ yerine baska klasor (maps/ ve tilesets/ iceren; testler icin)
 *
 * KORUMA (tools/dunya/koruma.js)
 *   ozet        haritanin iceriginin ozeti. Harita Tiled'da kaydedilince tutmaz: --force yazmaz.
 *   devredildi  true ise kat Tiled'a devredilmistir: --force hic yazmaz, --zemin yazar.
 *   --zemin     acik zemindeki nesne, canavar ya da kapi YENI kayada (suda) kalacaksa listeler,
 *               yazmaz. Altindaki degismediyse karismaz: oraya bilerek konmustur.
 * Istenen katlardan biri bile yazilamiyorsa hicbiri yazilmaz (cikis kodu 1): katlar
 * birbirine kapilarla bagli, yarisi yeni yarisi eski kalmasin. Uretim surerken Tiled'da
 * kaydedilen harita da ezilmez, durulur (tools/dunya/topluYaz.js).
 *
 * Katlar ayni anda, ayri is parcaciklarinda kurulur (uc kat ~10 sn).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { devredildiMi, ozetHesapla } from './dunya/koruma.js';
import { topluYaz } from './dunya/topluYaz.js';
import { haritaAc, katKur, katman, kayadaKalanlar } from './ic/magara/harita.js';
import { KATLAR } from './ic/magara/plan.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ONIZLEME = 'onizleme/magara/cikti';
const metin = (json) => `${JSON.stringify(json)}\n`;

/* ---------------------------------------------------------------------- uretim */
if (!isMainThread && workerData?.magaraKati) {
  const { tmj, tsj, png } = katKur(workerData.magaraKati);
  parentPort.postMessage({ tmj: metin(tmj), tsj: metin(tsj), png });
}

/** Kullanici on saniye bos ekrana bakmasin. */
function uret(katlar) {
  if (katlar.length) console.log(`  ... ${katlar.length} kat üretiliyor, yaklaşık 10 sn`);
  return hepsiniUret(katlar.map((k) => k.id));
}

/** Katlari ayni anda kurar: [{ id, tmj, tsj, png, sn }], dosyalara yazilacak haliyle (metin ve PNG baytlari). */
export function hepsiniUret(idler) {
  return Promise.all(idler.map((id) => new Promise((tamam, hata) => {
    const bas = performance.now(), w = new Worker(new URL(import.meta.url), { workerData: { magaraKati: id } });
    w.once('message', (r) => tamam({ id, ...r, sn: (performance.now() - bas) / 1000 }));
    w.once('error', hata);
  })));
}

/* --------------------------------------------------------------------- dosyalar */
/** Katin uc dosyasi: klasor assets/ duzenindedir. */
const dosyalari = (klasor, id) => ({
  tmj: path.join(klasor, 'maps', `${id}.tmj`), tsj: path.join(klasor, 'tilesets', `${id}.tsj`), png: path.join(klasor, 'tilesets', `${id}.png`),
});
const gosterilen = (dosya) => { const rel = path.relative(ROOT, dosya); return (rel.startsWith('..') ? dosya : rel).split(path.sep).join('/'); };

/** { bayt, tmj }: dosya yoksa ikisi de null, icerigi bozuksa tmj null. bayt yazarken karsilastirilir: arada degismis mi. */
function haritaOku(dosya) {
  let bayt = null;
  try { bayt = fs.readFileSync(dosya); return { bayt, tmj: JSON.parse(bayt) }; } catch { return { bayt, tmj: null }; }
}
const kayitliOzet = (tmj) => tmj?.properties?.find?.((p) => p.name === 'ozet')?.value;
/** Uretectan ciktigi gibi mi? Okunamayan dosya elle degismis sayilir. */
const elDegmemis = (tmj) => !!kayitliOzet(tmj) && kayitliOzet(tmj) === ozetHesapla(tmj);

/** Katlarin butun dosyalari ya hep ya hic. katlar: [{ dosya, bayt, uretilen }]; bayt: haritanin uretimden once okunan hali. */
function yaz(katlar) {
  // Haritalar en son: surec yarida kesilirse eski harita yeni resimle kalir, yeni harita olmayan resimle degil
  topluYaz(['png', 'tsj', 'tmj'].flatMap((tur) => katlar.map(({ dosya, bayt, uretilen }) => (
    { hedef: dosya[tur], veri: uretilen[tur], beklenen: tur === 'tmj' ? bayt : undefined }))), { goster: gosterilen });
  const mb = (v) => `${(Buffer.byteLength(v) / 1e6).toFixed(2)} MB`;
  for (const { dosya, uretilen: { tmj, png, sn } } of katlar) {
    console.log(`  + yazıldı: ${gosterilen(dosya.tmj)} (harita ${mb(tmj)}, resim ${mb(png)}, ${sn.toFixed(1)} sn)`);
  }
}

/* ------------------------------------------------------------------------ kipler */
/** Kat uzerine yazilabilir mi? Yazilamiyorsa Turkce nedeni. */
function engelNedeni(tmj) {
  if (devredildiMi(tmj)) {
    return 'harita Tiled\'a devredildi (devredildi: true), üreteç üstüne yazmaz. Yalnız kaya ve zemini yenilemek için: npm run gen:ic-magara -- --zemin';
  }
  if (!elDegmemis(tmj)) {
    return 'harita Tiled\'da elle değiştirilmiş, üstüne yazılmadı. Değişikliğin kalsın istiyorsan üreteci çalıştırma; '
      + 'yalnız kaya ve zemini yenilemek için --zemin kullan; baştan üretmek için önce dosyayı başka yere taşı.';
  }
  return '';
}

/** Seceneksiz ve --force: kati bastan yazar. */
async function bastanYaz(katlar, force) {
  const yazilacak = [], duran = [];
  for (const kat of katlar) {
    const { tmj, tsj, png } = kat.dosya;
    if (!fs.existsSync(tmj)) { yazilacak.push({ ...kat, bayt: null }); continue; }
    if (!force) {
      console.log(`  - atlandı (zaten var): ${gosterilen(tmj)}`);
      for (const d of [tsj, png]) if (!fs.existsSync(d)) console.log(`  ! ${gosterilen(d)} yok: yeniden yazmak için npm run gen:ic-magara -- --zemin`);
      continue;
    }
    const eski = haritaOku(tmj), neden = engelNedeni(eski.tmj);
    if (neden) duran.push(`${gosterilen(tmj)}: ${neden}`); else yazilacak.push({ ...kat, bayt: eski.bayt });
  }
  if (duran.length) return dur(duran, katlar);
  const uretilenler = await uret(yazilacak);
  yaz(yazilacak.map((kat, i) => ({ ...kat, uretilen: uretilenler[i] })));
  return 0;
}

/** --zemin: planin kayasini, suyunu ve resmini var olan haritaya tasir; nesnelere, canlilara, kapilara dokunmaz. */
async function zeminiYenile(katlar) {
  const duran = [], yenilenecek = [];
  for (const { id, dosya } of katlar) {
    const { bayt, tmj } = haritaOku(dosya.tmj), kat = KATLAR[id];
    if (!tmj) duran.push(`${gosterilen(dosya.tmj)}: harita yok ya da okunamıyor, önce npm run gen:ic-magara`);
    else if (tmj.width !== kat.W || tmj.height !== kat.H) {
      duran.push(`${gosterilen(dosya.tmj)}: harita ${tmj.width} x ${tmj.height} karo, plan ${kat.W} x ${kat.H}: --zemin ölçüyü değiştiremez`);
    } else yenilenecek.push({ id, dosya, bayt, tmj });
  }
  if (duran.length) return dur(duran, katlar);
  const uretilenler = await uret(yenilenecek);
  const yeniler = yenilenecek.map(({ dosya, bayt, tmj: eski }, i) => {
    const { tmj, sorunlar } = zeminiTasi(eski, uretilenler[i], dosya);
    if (sorunlar.length) duran.push(`${gosterilen(dosya.tmj)}:\n      ${sorunlar.join('\n      ')}`);
    return { dosya, bayt, uretilen: { ...uretilenler[i], tmj: metin(tmj) } };
  });
  if (duran.length) return dur(duran, katlar);
  yaz(yeniler);
  return 0;
}

/** Eski haritanin kopyasi, yeni zemin ve kaya engelleriyle: { tmj, sorunlar }. Gid'ler haritanin KENDI setlerinden. */
function zeminiTasi(eski, uretilen, dosya) {
  const tmj = structuredClone(eski), yeni = JSON.parse(uretilen.tmj), tsj = JSON.parse(uretilen.tsj);
  const setNo = (dosyaAdi) => tmj.tilesets.findIndex(({ source }) => path.basename(source) === dosyaAdi);
  const boyanan = setNo(`${uretilen.id}.tsj`), engel = setNo('ic_engel.tsj');
  const eksik = ['zemin', 'collision_oto'].filter((ad) => !katman(tmj, ad)).map((ad) => `'${ad}' katmanı yok`);
  if (boyanan < 0 || engel < 0) eksik.push('ic_engel ya da boyanan zemin seti haritadan çıkarılmış');
  if (eksik.length) return { tmj, sorunlar: eksik };

  const tasi = (ad, kaynakSet, hedefSet) => {
    const fark = tmj.tilesets[hedefSet].firstgid - yeni.tilesets.find((t) => path.basename(t.source) === kaynakSet).firstgid;
    katman(tmj, ad).data = katman(yeni, ad).data.map((g) => (g ? g + fark : 0));
  };
  tasi('zemin', `${uretilen.id}.tsj`, boyanan);
  tasi('collision_oto', 'ic_engel.tsj', engel);
  const { firstgid } = tmj.tilesets[boyanan];
  if (tmj.tilesets.some((t) => t.firstgid > firstgid && t.firstgid < firstgid + tsj.tilecount)) {
    return { tmj, sorunlar: ['zemin seti büyüdü, haritaya sonradan eklenen karo setinin numaralarına taşıyor'] };
  }

  // Yalniz planin degistirdigi: eskiden de kayada ya da suda durani kullanici bilerek koymustur
  const kalanlar = (j) => kayadaKalanlar(haritaAc(j, tsj, pathToFileURL(`${path.dirname(dosya.tsj)}${path.sep}`)));
  const eskiden = new Set(kalanlar(eski).map((k) => k.no)), sorunlar = kalanlar(tmj).filter((k) => !eskiden.has(k.no)).map((k) => k.metin);
  // El degmemis harita oyle kalir; elle degismisin ozeti tutmamaya devam eder
  if (elDegmemis(eski)) tmj.properties.find((p) => p.name === 'ozet').value = ozetHesapla(tmj);
  return { tmj, sorunlar };
}

function dur(nedenler, katlar) {
  for (const n of nedenler) console.log(`  ! ${n}`);
  console.log(`  Hiçbir dosyaya yazılmadı${katlar.length > nedenler.length ? ' (yalnız bazı katlar için: --kat 1,3)' : ''}.`);
  return 1;
}

/** --onizleme: diskteki haritalar, oyundaki karo, nesne ve spawn resimleriyle (isik ve karanlik yok). */
async function onizle(katlar) {
  const { pencereOnizleme } = await import('./gen-bolge.js');
  fs.mkdirSync(path.join(ROOT, ONIZLEME), { recursive: true });
  for (const { id, dosya } of katlar) {
    const { tmj } = haritaOku(dosya.tmj), { tmj: tsj } = haritaOku(dosya.tsj);
    if (!tmj || !tsj) return dur([`${gosterilen(dosya.tmj)}: harita ya da karo seti yok, önce npm run gen:ic-magara`], katlar);
    const rel = `${ONIZLEME}/kat-${id.at(-1)}.png`;
    fs.writeFileSync(path.join(ROOT, rel), pencereOnizleme(tmj, haritaAc(tmj, tsj), [0, 0, tmj.width, tmj.height]));
    console.log(`  + ${rel}`);
  }
  return 0;
}

/* ------------------------------------------------------------------ komut satiri */
const SECENEKLER = ['--force', '--zemin', '--onizleme'], DEGERLI = ['--kat', '--hedef'];

function secenekleriOku(arg) {
  const s = { kipler: [], katlar: Object.keys(KATLAR), hedef: path.join(ROOT, 'assets') };
  for (let i = 0; i < arg.length; i++) {
    if (SECENEKLER.includes(arg[i])) { s.kipler.push(arg[i]); continue; }
    if (!DEGERLI.includes(arg[i])) throw new Error(`bilinmeyen seçenek: ${arg[i]} (geçerli: ${[...SECENEKLER, ...DEGERLI].join(', ')})`);
    const deger = arg[++i];
    if (arg[i - 1] === '--hedef') {
      if (!deger) throw new Error('--hedef bir klasör ister');
      s.hedef = path.resolve(deger);
    } else {
      s.katlar = String(deger).split(',').map((n) => `ic_magara_${n.trim()}`);
      if (s.katlar.some((id) => !KATLAR[id])) throw new Error(`--kat 1, 2 ya da 3 ister (ör. --kat 1,3), "${deger}" değil`);
    }
  }
  if (s.kipler.length > 1) throw new Error(`${s.kipler.join(' ve ')} birlikte kullanılamaz`);
  if (s.kipler.includes('--onizleme') && arg.includes('--hedef')) {
    throw new Error('--onizleme yalnız assets/ altındaki haritaları çizer, --hedef ile kullanılamaz');
  }
  return s;
}

function calistir(arg) {
  const { kipler: [kip], katlar: idler, hedef } = secenekleriOku(arg), katlar = idler.map((id) => ({ id, dosya: dosyalari(hedef, id) }));
  if (kip === '--onizleme') return onizle(katlar);
  if (kip === '--zemin') return zeminiYenile(katlar);
  return bastanYaz(katlar, kip === '--force');
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await calistir(process.argv.slice(2)); } catch (e) {
    // Planin ve elle.js'in sorunlarini duz Error soyler: kullanana yalniz iletisi gerek. Kod hatasi oldugu gibi duser
    if (e.constructor !== Error) throw e;
    console.log(`  ! ${e.message}`);
    process.exitCode = 1;
  }
}
