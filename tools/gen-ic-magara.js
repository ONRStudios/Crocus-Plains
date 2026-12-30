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
 *   --zemin     nesne, canavar ya da kapi kayada kalacaksa listeler, yazmaz.
 * Istenen katlardan biri bile yazilamiyorsa hicbiri yazilmaz (cikis kodu 1): katlar
 * birbirine kapilarla bagli, yarisi yeni yarisi eski kalmasin.
 *
 * Katlar ayni anda, ayri is parcaciklarinda kurulur (uc kat ~10 sn).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { devredildiMi, ozetHesapla } from './dunya/koruma.js';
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

function haritaOku(dosya) {
  try { return JSON.parse(fs.readFileSync(dosya, 'utf8')); } catch { return null; }
}
const kayitliOzet = (tmj) => tmj?.properties?.find?.((p) => p.name === 'ozet')?.value;
/** Uretectan ciktigi gibi mi? Okunamayan dosya elle degismis sayilir. */
const elDegmemis = (tmj) => !!kayitliOzet(tmj) && kayitliOzet(tmj) === ozetHesapla(tmj);

function yaz(dosya, kat) {
  for (const d of Object.values(dosya)) fs.mkdirSync(path.dirname(d), { recursive: true });
  // Harita en son: yarida kesilirse eski harita yeni resimle kalir, yeni harita olmayan resimle degil
  for (const tur of ['png', 'tsj', 'tmj']) fs.writeFileSync(dosya[tur], kat[tur]);
  const mb = (v) => `${(Buffer.byteLength(v) / 1e6).toFixed(2)} MB`;
  console.log(`  + yazıldı: ${gosterilen(dosya.tmj)} (harita ${mb(kat.tmj)}, resim ${mb(kat.png)}, ${kat.sn.toFixed(1)} sn)`);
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
    if (!fs.existsSync(tmj)) { yazilacak.push(kat); continue; }
    if (!force) {
      console.log(`  - atlandı (zaten var): ${gosterilen(tmj)}`);
      for (const d of [tsj, png]) if (!fs.existsSync(d)) console.log(`  ! ${gosterilen(d)} yok: yeniden yazmak için npm run gen:ic-magara -- --zemin`);
      continue;
    }
    const neden = engelNedeni(haritaOku(tmj));
    if (neden) duran.push(`${gosterilen(tmj)}: ${neden}`); else yazilacak.push(kat);
  }
  if (duran.length) return dur(duran, katlar);
  for (const uretilen of await hepsiniUret(yazilacak.map((k) => k.id))) yaz(katlar.find((k) => k.id === uretilen.id).dosya, uretilen);
  return 0;
}

/** --zemin: planin kayasini, suyunu ve resmini var olan haritaya tasir; nesnelere, canlilara, kapilara dokunmaz. */
async function zeminiYenile(katlar) {
  const duran = [], yeniler = [], eskiler = new Map();
  for (const { id, dosya } of katlar) {
    const tmj = haritaOku(dosya.tmj), kat = KATLAR[id];
    if (!tmj) duran.push(`${gosterilen(dosya.tmj)}: harita yok ya da okunamıyor, önce npm run gen:ic-magara`);
    else if (tmj.width !== kat.W || tmj.height !== kat.H) {
      duran.push(`${gosterilen(dosya.tmj)}: harita ${tmj.width} x ${tmj.height} karo, plan ${kat.W} x ${kat.H}: --zemin ölçüyü değiştiremez`);
    } else eskiler.set(id, tmj);
  }
  if (duran.length) return dur(duran, katlar);
  for (const uretilen of await hepsiniUret(katlar.map((k) => k.id))) {
    const { dosya } = katlar.find((k) => k.id === uretilen.id), { tmj, sorunlar } = zeminiTasi(eskiler.get(uretilen.id), uretilen, dosya);
    if (sorunlar.length) duran.push(`${gosterilen(dosya.tmj)}:\n      ${sorunlar.join('\n      ')}`);
    yeniler.push([dosya, { ...uretilen, tmj: metin(tmj) }]);
  }
  if (duran.length) return dur(duran, katlar);
  for (const [dosya, kat] of yeniler) yaz(dosya, kat);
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

  const map = haritaAc(tmj, tsj, pathToFileURL(`${path.dirname(dosya.tsj)}${path.sep}`));
  // El degmemis harita oyle kalir; elle degismisin ozeti tutmamaya devam eder
  if (elDegmemis(eski)) tmj.properties.find((p) => p.name === 'ozet').value = ozetHesapla(tmj);
  return { tmj, sorunlar: kayadaKalanlar(map) };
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
    const tmj = haritaOku(dosya.tmj), tsj = haritaOku(dosya.tsj);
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
