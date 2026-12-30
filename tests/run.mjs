/**
 * tests/run.mjs
 * ---------------------------------------------------------------------------
 * TEST KOSUCUSU
 *
 * Iki tur test var:
 *   CEVRIMDISI - sunucuya ihtiyac duymaz. Paylasilan kodu ve diskteki
 *                varliklari dogrudan sinar (carpisma kurali, sprite bicimi,
 *                hareket puruzsuzlugu).
 *   CEVRIMICI  - gercek bir WebSocket istemcisi gibi baglanir ve oyunu
 *                OYNAR: yurur, kapi acar, agac keser, mal satar, yolculuk
 *                yapar. Once sunucu ayakta olmali.
 *
 * Kullanim:
 *   npm test              butun testler - KENDI sunucusunu kurar ve kapatir
 *   npm run test:offline  sadece sunucu gerektirmeyenler
 *   npm test -- --running ZATEN ayakta olan sunucuya baglanir (varsayilan 8080)
 *   node tests/run.mjs --online --yalniz=fishing,economy   yalniz adi gecenler
 *
 * KENDI SUNUCUSU NEDEN?
 *   1. Testler HER ZAMAN diskteki guncel kodu olcer. Elle baslatilmis bir
 *      sunucu son degisiklikten once kalkmis olabilir - o zaman testler eski
 *      kodu olcer ve "gecti" der.
 *   2. Test karakterleri artik senin kayitli oyununa karismaz: ayri port,
 *      ayri veritabani (data/db/test.sqlite), her kosuda sifirdan.
 *   3. Sunucunun ayakta olup olmadigini hatirlamak gerekmez.
 *
 * --running senin oynadigin sunucuyu olcmek istedigin zaman icindir; o
 * durumda testler GERCEK veritabanina yazar.
 * ---------------------------------------------------------------------------
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

/* Yanlis yazilan secenek sessizce baska bir kosuya donusmesin (--ofline butun paketleri kosardi). */
const bilinmeyenSecenek = process.argv.slice(2).filter((a) => !/^--(online|offline|running|yalniz(=.*)?)$/.test(a));
if (bilinmeyenSecenek.length) {
  console.log(`\nBilinmeyen seçenek: ${bilinmeyenSecenek.join(' ')}`);
  console.log('Geçerli seçenekler: --online, --offline, --running, --yalniz=paket,paket\n');
  process.exit(1);
}

const SADECE_CEVRIMDISI = process.argv.includes('--offline');
const AYAKTAKINI_KULLAN = process.argv.includes('--running');

/* Kendi sunucumuz AYRI portta durur: sen oynarken de test kosulabilsin. */
const PORT = Number(process.env.PORT || (AYAKTAKINI_KULLAN ? 8080 : 8099));
const TEST_DB = 'data/db/test.sqlite';
/** Sunucuyu biz mi kaldiriyoruz? Oyleyse veritabani da bizim. */
const kendiSunucumuz = !SADECE_CEVRIMDISI && !AYAKTAKINI_KULLAN;
/** --yalniz=a,b : yalniz adi gecen paketler. null: hepsi. */
const YALNIZ = process.argv.find((a) => /^--yalniz(=|$)/.test(a))
  ?.slice('--yalniz='.length).split(',').filter(Boolean) ?? null;

const CEVRIMDISI = [
  ['statik', 'statik dosya sunumu - etag, 304, gzip, onbellek'],
  ['uyku', 'uyuyan chunk - sunucu yalniz oyunculara yakin yeri isler'],
  ['hesap-sunucu', 'hesap - firebase modunda gercek sunucu: belge, karakter, ad'],
  ['karo-seti', 'karo seti - adlar tsj type alanindan, eski set geri donusu, nesne gid, isik gecirmezlik'],
  ['meadow-zemin', 'zemin karo seti - Wang takimlari, tam dolu karolar, kiyi dalgasi'],
  ['uzun-karo', 'uzun karo - Tiled gibi alta hizali, ust chunk a tasar'],
  ['sinir-cizim', 'sinir fircalari - karo seti, wang, uzun karo, renk'],
  ['bolge-zemin', 'bolge zeminleri ve yukselti karolari - duzen, wang, dikis, renk'],
  ['sinir', 'sinir dekoru - carpisma, isik, harita rengi ve sizinti testi'],
  ['yukselti', 'yukselti carpismasi ve sinirin isikli on yuzu'],
  ['meadow-nesne', 'nesne seti - her karonun resmi, kare sayisi, ozellikler, kalici kimlikler'],
  ['bolge-nesne', 'buyuk bolgenin nesneleri - agac, cicek, gecit, kopru, sur; yeni cam'],
  ['yer-nesne', 'yerlerin nesneleri - tabanlar, isiklar, iki parcali kapilar, iskele ve yikik kopru'],
  ['bolge', 'buyuk bolge haritasi - yurunurluk, katlar, su, kumsal, sinir, parca, uretim korumasi'],
  ['yerler', 'yer haritalari - 36 kucuk Tiled haritasi, denetim iletileri, altlik tazeleme, el emegi korumasi'],
  ['bolge-yerler', 'yerler buyuk haritada - her nesne yerinde, yollar acik, varilir, isiklar, bitki binmez, arac'],
  ['kasaba-spawn', 'kasaba buyuk haritada - kapi, tezgah, bina, spawn yerinde; 44 parsel; sinir denemesi kendi kimligiyle acilir'],
  ['parsel-sus', 'parsel kaziklari ve satilik tabelasi - yama paketi, derinlik, ekran kenari, havuz, gece'],
  ['parsel-zemin', 'sahipli arazinin topragi - dosenen cim, kayit, yetki, cizim, icinde sus yok'],
  ['yasam', 'bolgenin canlilari - sayilar, uzakliklar, varilirlik, suruler, kesilen agaclar, uretim'],
  ['ic-zemin', 'ic mekan zemin seti - zemin, duvar yuzu ve kenarlari'],
  ['kaynak-seti', 'kaynak ve istasyon cizimleri - dosyalar, serit kareleri, maskeler, sahiplik'],
  ['canli-cizim', 'canli cizimleri - olcu, kare, iz ve toz rengi, bulut ditheri, isik yumusakligi'],
  ['canli-katman', 'canli katmani - elips ve cizgi ayristirma, adlar, Turkce uyarilar'],
  ['canli-cekirdek', 'canli cekirdek - kare hizindan bagimsiz dogum, 2 sn telafi, tavan, zemin kose biti, su izgarasi'],
  ['canli-su', 'su canlilari - dalgacik, isilti, akinti, balik, ordek, kurbaga; cizim sirasi'],
  ['canli-kara', 'kara canlilari - yuruyen takibi, serce kacisi ve inisi, kelebek, yusufcuk'],
  ['canli-hava', 'hava canlilari - dusen yaprak, tohum, bulut golgesi, baca dumani'],
  ['canli-gece', 'gece - ates bocegi vakti, EMIT kumeleri, parlama alfasi, isik tuvali sirasi'],
  ['canli-yarasa', 'yarasalar - magara ve kovuk, vakit, solma, kare hizi, uyuyan kaynak'],
  ['canli-yuruyus', 'yuruyus efektleri - yolda toz, kumda iz, egilme, ot kirintisi, isinlanma, kalabalik'],
  ['canli-bocek', 'bocekler ve buyuk harita - ari, ugur bocegi, cekirge; ekran tavani, uyuyan canlilar, kare isi'],
  ['dunya-harita', 'gosterim haritasi - karolar, nesneler, kiyi ve kopru carpismasi, carpisma araci'],
  ['meadowbrook', 'yeni Meadowbrook - kapilar, carpisma, spawnlar, kapali gecit yok, uretec korumalari'],
  ['ic-mekan', 'ic mekanlar - oda olculeri, korunan zon/spawn/parsel, carpisma, parselde esya yok, ulasilabilirlik, Han masalari'],
  ['karo-anim', 'hareketli karo - kare secimi, tam katman yigini'],
  ['nesne', 'harita susleri - ayak noktasi, ruzgar karesi, siralama, kirpma, nesneden isik'],
  ['collision', 'mob carpismasi - istemci ve sunucu ayni kurali kullaniyor mu'],
  ['smoothness', 'hareket puruzsuzlugu - 20 Hz simulasyon 60 Hz cizimde akiyor mu'],
  ['sprite-format', 'sprite bicimi - olculer PNG den mi okunuyor'],
  ['karakter-iskelet', 'karakter iskeleti - olcu, kafa, pozlar, ayna, tutma noktalari, yedek'],
  ['karakter-cizim', 'karakter katmanlari - olcu, idle sabit, adim, bolge ortme, kademe, kirpma'],
  ['canavar-cizim', 'canavar cizimleri - sayfa olcusu, ayna, kareler, siki hucre, les, golge, sahiplik, spawn karosu'],
  ['yapi-cizim', 'kurulabilir, ekin, yangin ve hava cizimleri - olcu, birlesme, yikik, siralama'],
  ['etkilesim', 'etkilesim cizimi - E rozeti: hucreler, harf, belirme; hedef bilgisi, ust bant, yerlesim, ekran olcegi'],
  ['appearance', 'karakter olusturma - ten renkleri kozmetik mi, isim kutusu calisiyor mu'],
  ['stats', 'karakter statlari - hasar/direnc/kapasite dogru mu turetiliyor'],
  ['effects', 'ihtiyac sistemi - aclik statlari dusuruyor mu, buff/alkol calisiyor mu'],
  ['inventory', 'envanter - sirt cantasi slot aciyor mu, kilitli slot tutuyor mu'],
  ['shops', 'idarenin dukkanlari - T1 kurali, zincir ve arbitraj kontrolu'],
  ['quality', 'kalite varyasyonu - ayni tarif farkli iscilik'],
  ['sinks', 'para cikislari - istasyon ucreti, onarim, bayilma cezasi'],
  ['plots', 'arazi sistemi - esit parseller, sartlar, harita uzerinden yerlesim'],
  ['build', 'arazi ici sandbox - yapi tanimlari ve kilit kurali'],
  ['market', 'pazar standlari - dunyada hazir mi, kurallari tutarli mi'],
  ['rentals', 'kiralik binalar - kira kademeleri ve ic mekan sandbox'],
  ['mobs', 'canli davranisi ve gece tehlikesi - mizac, tasma, kacis, karanlik'],
  ['suru', 'kurt surusu birlikte saldirir ve birakir, puskurten gunduz de saldirir'],
  ['mermi', 'ucan ok, buyu ve diken - sunucu ne zaman yollar, veri denetimi, cizim'],
  ['siper', 'citin arkasi - canavar isiramaz, oyuncu kilicla vuramaz, ok ve diken ustunden gecer'],
  ['gorus', 'duvarin arkasi - canavar fark etmez, izini kaybeden birakir, ok, buyu ve diken duvardan gecmez'],
  ['iz-surme', 'canavar oyuncunun izinden gider, takilmaz, ulasamayinca birakir, tikaninca engelsiz eve yurur'],
  ['magara-zemin', 'magaranin plani ve boyacisi - yollar, ayinin ini, engel turleri, golge siniri, su kareleri, dikis'],
  ['ic-nesne', 'magaranin nesne seti - kati kareler, mum ve mantar isigi, catlak, zemine islenen cizimler'],
  ['magara', 'magaranin uc kati ve ureteci - sayilar, kapilar, varilirlik, bos yer, varis noktalari, isiklar, uretec korumasi'],
  ['magara-dunya', 'magara dunyaya bagli - kapi, halatlar, catlak, bayilma, gunduz karanligi, harita simgesi, avci'],
  ['magara-takilma', 'magarada kovalayan canavar takilmaz (tur basina %5 alti), eve doner; bos ve dolu tick suresi'],
  ['magara-canavar', 'yarasa isiga gelir, orumcek isirigi yavaslatir (istemci ayni tick ogrenir), yasli ayi'],
  ['ic-karanlik', 'karanlik ic mekan - hep gece, sabit karartma rengi, disari noktasi, acilis dogrulamasi'],
  ['varis', 'varis korumasi - kapidan gecen, giren, uyanan ilk harekete kadar en cok 5 sn gorulmez ve vurulmaz'],
  ['uyanma', 'bayilan en yakin durakta ya da meydanda uyanir, donus tomari her yerden meydana goturur'],
  ['daylight', 'gun dongusu, isik ve hava - saat, mesale, yagmur, yildirim'],
  ['shadow', 'golgeli isik - isin duvarda duruyor mu, su saydam mi, canli golge dusurmuyor mu'],
  ['surface', 'yuzey maskesi - palet, sinif katmanlari, yon paylari, uretilen maskeler'],
  ['yuz-hizi', 'on yuz isiginin hizi - gece/yagmur/sis karesinde pahali okuma sayisi, goruntu ayni'],
  ['isik-dither', 'gece isigi dithering - formul, dunya izgarasi, golge, saklanan resim, titreme ve alevin buyumesi, puruzsuz yuz, kendi golgesi'],
  ['arkada', 'nesnenin arkasinda kalan oyuncu yari saydam gorunur, can cubugu karanlikta gizlenir'],
  ['kalabalik', 'kalabalikta cizim - karakter ve isim tek resim, gunduz yagmurda gece isi yok'],
  ['ui-gorsel', 'arayuz gorunusu - yazi tipi, palet, cerceve, ikon, giris'],
  ['harita-onbellek', 'harita onbellegi - son dis harita bellekte, baglanti kopunca bosalir, ust uste gecis'],
  ['map', 'harita paneli - bolge haritasi, kesif sisi, dunya isaretleri'],
  ['sis', 'sahneye ozel kesif sisi - varsayilan birebir, buyuk harita, dogrulama'],
  ['upkeep', 'arazi aidati ve yikinti - kilitler duser, tamir, yabanci yikinti'],
  ['farm', 'tarim - toprak isle, tohum ek, sula, topla'],
  ['passives', 'ugras pasifleri ve zirh siniflari - egri, olcu, kurallar'],
  ['content', 'icerik erisilebilirligi - her esya bir yoldan ele geciyor mu'],
  ['admin', 'yonetim araci - akce, ugras, esya, ban, silme, temizlik, baskasinin tuttugu dosya'],
  ['hesap', 'hesap - giris modu, belge dogrulayici, istemci hesap mantigi'],
  ['kapali', 'kapali sahneler - yuklenmez, gecit sessiz, saat donar, tapu masasi, altin ozet'],
  ['gecis', 'buyuk haritaya gecis - konum, sis, yedek, port, ikinci surec, ilk giris mesaji, ikinci sekme'],
  ['giris', 'giris emniyeti - kapali/disari/duvar konumu, spawn ayak noktasi, harita disi ek spawn'],
  ['kosucu', 'test kosucusu - yanlis secenek ve bos kosu hata verir'],
];

const CEVRIMICI = [
  ['indoor', 'bina icleri - butun binalara girip cikma'],
  ['biome', 'biyom gecitleri - harita kenarindan komsu biyoma'],
  ['economy', 'para dongusu ve ulasim - kes, sat, yolculuk yap'],
  ['character', 'karakter sistemi - stat penceresi, kusanma, yemek ve icki etkileri'],
  ['homestead', 'arazi alma - 44 parsel, tapu masasi, sartlar ve anti-cheat'],
  ['sandbox', 'arazi ici sandbox - iki oyuncu: kur, kilitle, yagmala'],
  ['bazaar', 'pazar - iki oyuncu: kirala, sat, satici yokken cal'],
  ['landlord', 'kiralik bina - iki oyuncu: kirala, icini kur, devret'],
  ['chat', 'sohbet kanallari - iki oyuncu: yakin, bolge, dunya, fisilti'],
  ['fishing', 'balikcilik - kiyida durup olta at, balik cantaya girsin'],
];

/**
 * Her kosuda BENZERSIZ test karakteri adi.
 *
 * Eskiden `Date.now() % 100000` kullaniliyordu: 100 saniyede bir tekrar eden
 * bir sayac. Ayni paket iki farkli kosuda ayni ada denk gelince sunucu ESKI
 * karakteri yukluyordu - baska bir sahnede, baska bir envanterle. Testler
 * "kutuk yok", "sahne=meadowbrook", "menu acilmadi" gibi anlamsiz sebeplerle
 * kaliyordu ve tek baslarina kosunca geciyorlardi.
 *
 * Rastgele son ek bunu bitirir. Sadece harf/rakam - isim dogrulamasi (auth.js)
 * baska karakter kabul etmiyor, tavan 16.
 */
function testAdi(ad) {
  const ek = Math.random().toString(36).slice(2, 9);
  return `T${ad.slice(0, 3)}${ek}`;
}

function kosuVer(ad) {
  return new Promise((resolve) => {
    /**
     * DB_FILE testlere de gecmeli. Dort paket (homestead, sandbox, bazaar,
     * landlord) veritabanina DOGRUDAN yaziyor - kendilerine akce, oynama
     * suresi ve ugras seviyesi veriyorlar, cunku arazi/bina almak bunlari
     * sart kosuyor. Sunucu bir dosyada, testler baska dosyada olursa hibe
     * yanlis yere gider ve testler "yeterli degil" diye kalir.
     */
    const p = spawn(process.execPath, [path.join(HERE, `${ad}.test.mjs`)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PORT: String(PORT),
        NAME: testAdi(ad),
        ...(kendiSunucumuz ? { DB_FILE: TEST_DB } : {}),
      },
    });
    let cikti = '';
    p.stdout.on('data', (d) => { cikti += d; });
    p.stderr.on('data', (d) => { cikti += d; });
    p.on('close', (kod) => {
      const ozet = cikti.trim().split('\n').filter((l) => /\d+\/\d+ gecti/.test(l)).pop()
        || cikti.trim().split('\n').pop() || '(cikti yok)';
      resolve({ ad, kod, ozet, cikti });
    });
  });
}

async function sunucuAyaktaMi() {
  try {
    const r = await fetch(`http://localhost:${PORT}/status`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch { return false; }
}

/* ==========================================================================
 * TESTLERIN KENDI SUNUCUSU
 * ========================================================================== */

/** Onceki kosudan kalan test veritabanini siler - her kosu TEMIZ baslasin. */
function testVeritabaniniSil() {
  for (const ek of ['', '-wal', '-shm']) {
    try { fs.rmSync(path.join(ROOT, TEST_DB + ek)); } catch { /* yoktu */ }
  }
}

/**
 * Sunucuyu baslatir ve hazir olmasini bekler.
 * HOST 127.0.0.1: test sunucusunun aga acilmasina gerek yok.
 */
async function sunucuKur() {
  testVeritabaniniSil();
  const p = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DB_FILE: TEST_DB, AUTH_MODE: 'dev' },
  });
  /* Cikti biriktirilir ama basilmaz: sunucu KALKMAZSA sebebini gosterecegiz. */
  let log = '';
  p.stdout.on('data', (d) => { log += d; });
  p.stderr.on('data', (d) => { log += d; });

  let cikti = false;
  p.on('exit', () => { cikti = true; });

  for (let i = 0; i < 80; i++) {                 // 80 x 250ms = 20 sn
    if (cikti) break;
    if (await sunucuAyaktaMi()) return { p, log: () => log };
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log(`\nSunucu ${PORT} portunda kalkmadi. Sunucu ciktisi:\n`);
  console.log(log.trim() || '(cikti yok)');
  await sunucuKapat(p);
  process.exit(1);
}

/** SIGTERM ile duzgun kapatir; takilirsa zorla oldurur (orphan birakma). */
function sunucuKapat(p) {
  return new Promise((resolve) => {
    if (!p || p.exitCode !== null) return resolve();
    const zorla = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gitti */ } resolve(); }, 5000);
    p.once('close', () => { clearTimeout(zorla); resolve(); });
    p.kill();
  });
}

const SADECE_CEVRIMICI = process.argv.includes('--online');   // yalniz sunuculu paketler (--offline ile ayni anda kosabilir)
const secili = ([ad]) => !YALNIZ || YALNIZ.includes(ad);

/* Yanlis ad sessizce "0 paket gecti" demesin - sunucu kurulmadan once dur. */
if (YALNIZ) {
  const kosulabilir = [...(SADECE_CEVRIMICI ? [] : CEVRIMDISI), ...(SADECE_CEVRIMDISI ? [] : CEVRIMICI)]
    .map(([ad]) => ad);
  const bilinmeyen = YALNIZ.filter((ad) => !kosulabilir.includes(ad));
  if (!YALNIZ.length || bilinmeyen.length) {
    console.log(YALNIZ.length
      ? `\nBu koşuda böyle bir test paketi yok: ${bilinmeyen.join(', ')}`
      : '\n--yalniz en az bir paket adı ister: --yalniz=fishing,economy');
    console.log(`Koşulabilen adlar: ${kosulabilir.join(', ')}\n`);
    process.exit(1);
  }
}

let sunucu = null;
const liste = SADECE_CEVRIMICI ? [] : CEVRIMDISI.filter(secili);
/* Secilenler arasinda sunuculu paket yoksa sunucu hic kurulmaz. */
const cevrimici = SADECE_CEVRIMDISI ? [] : CEVRIMICI.filter(secili);
if (cevrimici.length) {
  if (AYAKTAKINI_KULLAN) {
    if (await sunucuAyaktaMi()) {
      liste.push(...cevrimici);
      console.log(`\nAyaktaki sunucu kullanilacak (port ${PORT}) - GERCEK veritabanina yazilir.`);
    } else {
      console.log(`\nSunucu ${PORT} portunda yok - cevrimici testler ATLANIYOR.`);
      console.log('Once baska bir terminalde:  npm start');
      console.log('Ya da --running olmadan kos: kosucu kendi sunucusunu kurar.\n');
    }
  } else {
    sunucu = await sunucuKur();
    liste.push(...cevrimici);
    console.log(`\nTest sunucusu kuruldu (port ${PORT}, ${TEST_DB}) - kayitli oyunun ETKILENMEZ.`);
  }
}

/* Ctrl+C ya da beklenmedik hata sunucuyu ARDA BIRAKMASIN: arkada kalan bir
 * node sureci portu ve veritabanini tutar, sonraki kosuyu bozar. */
for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, async () => { await sunucuKapat(sunucu?.p); process.exit(130); });
}

console.log('\nCROCUS PLAINS - testler\n');
const sonuclar = [];
for (const [ad, aciklama] of liste) {
  process.stdout.write(`  ${ad.padEnd(15)} ${aciklama} ... `);
  const r = await kosuVer(ad);
  sonuclar.push(r);
  console.log(r.kod === 0 ? r.ozet : `KALDI  (${r.ozet})`);
}

await sunucuKapat(sunucu?.p);

const kalan = sonuclar.filter((r) => r.kod !== 0);
if (kalan.length) {
  console.log(`\n${kalan.length} test paketi KALDI. Ayrinti:\n`);
  for (const r of kalan) {
    console.log(`--- ${r.ad} ---`);
    console.log(r.cikti.split('\n').filter((l) => l.startsWith('KALDI') || /\d+\/\d+ gecti/.test(l)).join('\n'));
    console.log();
  }
  process.exit(1);
}
/* Secilenlerin hepsi atlandi (--running, ama sunucu yok): "gecti" sayilmaz. */
if (!sonuclar.length) {
  console.log('\nHiçbir paket koşmadı.\n');
  process.exit(1);
}
console.log(`\n${sonuclar.length} paketin hepsi gecti.\n`);
