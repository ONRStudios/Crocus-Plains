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
 *   npm test              butun testler (sunucu ayakta olmali)
 *   npm run test:offline  sadece sunucu gerektirmeyenler
 *
 * Cevrimici testler benzersiz isimli karakter olusturur; her kosuda
 * veritabaninda birkac test karakteri birikir. Rahatsiz ederse:
 *   npm run db:reset -- --yes
 * ---------------------------------------------------------------------------
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;
const SADECE_CEVRIMDISI = process.argv.includes('--offline');

const CEVRIMDISI = [
  ['collision', 'mob carpismasi - istemci ve sunucu ayni kurali kullaniyor mu'],
  ['smoothness', 'hareket puruzsuzlugu - 20 Hz simulasyon 60 Hz cizimde akiyor mu'],
  ['sprite-format', 'sprite bicimi - olculer PNG den mi okunuyor'],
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
  ['daylight', 'gun dongusu, isik ve hava - saat, mesale, yagmur, yildirim'],
  ['map', 'harita paneli - bolge haritasi, kesif sisi, dunya isaretleri'],
  ['upkeep', 'arazi aidati ve yikinti - kilitler duser, tamir, yabanci yikinti'],
  ['farm', 'tarim - toprak isle, tohum ek, sula, topla'],
  ['passives', 'ugras pasifleri ve zirh siniflari - egri, olcu, kurallar'],
];

const CEVRIMICI = [
  ['indoor', 'bina icleri - butun binalara girip cikma'],
  ['biome', 'biyom gecitleri - harita kenarindan komsu biyoma'],
  ['economy', 'para dongusu ve ulasim - kes, sat, yolculuk yap'],
  ['character', 'karakter sistemi - stat penceresi, kusanma, yemek ve icki etkileri'],
  ['homestead', 'arazi bolgesi - karavan, sinirlar, tapu masasi ve anti-cheat'],
  ['sandbox', 'arazi ici sandbox - iki oyuncu: kur, kilitle, yagmala'],
  ['bazaar', 'pazar - iki oyuncu: kirala, sat, satici yokken cal'],
  ['landlord', 'kiralik bina - iki oyuncu: kirala, icini kur, devret'],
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
    const p = spawn(process.execPath, [path.join(HERE, `${ad}.test.mjs`)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT: String(PORT), NAME: testAdi(ad) },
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

const liste = [...CEVRIMDISI];
if (!SADECE_CEVRIMDISI) {
  if (await sunucuAyaktaMi()) {
    liste.push(...CEVRIMICI);
  } else {
    console.log(`\nSunucu ${PORT} portunda yok - cevrimici testler ATLANIYOR.`);
    console.log('Once baska bir terminalde:  npm start\n');
  }
}

console.log('\nCROCUS PLAINS - testler\n');
const sonuclar = [];
for (const [ad, aciklama] of liste) {
  process.stdout.write(`  ${ad.padEnd(15)} ${aciklama} ... `);
  const r = await kosuVer(ad);
  sonuclar.push(r);
  console.log(r.kod === 0 ? r.ozet : `KALDI  (${r.ozet})`);
}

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
console.log(`\n${sonuclar.length} paketin hepsi gecti.\n`);
