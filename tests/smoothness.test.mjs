/**
 * Hareket puruzsuzlugu testi - GERCEK istemci kodunu calistirir.
 *
 * Hata neydi: simulasyon 20 Hz'de sabit adimlarla ilerliyor, cizim 60 Hz'de
 * oluyordu. Ara kare uretilmedigi icin karakter 3 karede bir zipliyor,
 * arada 2 kare hic kimildamiyordu -> "parca parca" hareket.
 *
 * Bu test 60 Hz'lik bir cizim dongusu simule eder ve her karedeki yer
 * degistirmeyi olcer. DONMUS KARE (yer degistirme = 0) olmamalidir.
 */
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

import { fileURLToPath } from 'node:url';
import path from 'node:path';
/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Tarayicidaki "/shared/..." mutlak yollarini diske bagla
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('/shared/')) {
      return { url: pathToFileURL(ROOT + specifier).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { LocalPlayer } = await import(pathToFileURL(`${ROOT}/client/js/localPlayer.js`).href);
const { TICK_MS, PLAYER_SPEED } = await import(pathToFileURL(`${ROOT}/shared/constants.js`).href);

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`GECTI  ${name}${detail ? '  (' + detail + ')' : ''}`); }
  else { fail++; console.log(`KALDI  ${name}  ${detail}`); }
};

/* --- Sahte cevre ------------------------------------------------------- */
const world = { collider: { blocked: () => false }, selfId: 1 };
const net = { sent: 0, send() { this.sent++; } };

const FRAME_MS = 1000 / 60;      // 60 Hz cizim
const FRAMES = 60;               // 1 saniye

console.log('=== HAREKET PURUZSUZLUGU TESTI ===');
console.log(`simulasyon ${1000 / TICK_MS} Hz  |  cizim 60 Hz  |  hiz ${PLAYER_SPEED} px/sn\n`);

const lp = new LocalPlayer(world, net);
lp.reset(1000, 1000);

const keys = { right: true, up: false, down: false, left: false, run: false };
const yeni = [];      // duzeltilmis: renderX()
const eski = [];      // eski davranis: ham state.x

for (let i = 0; i < FRAMES; i++) {
  lp.update(FRAME_MS, keys, false);
  yeni.push(lp.renderX());
  eski.push(lp.state.x);
}

const deltalar = (a) => a.slice(1).map((v, i) => +(v - a[i]).toFixed(4));
const dYeni = deltalar(yeni), dEski = deltalar(eski);
const donmus = (d) => d.filter((v) => Math.abs(v) < 0.001).length;

console.log(`ESKI (ham state.x)  donmus kare: ${donmus(dEski)}/${dEski.length}`);
console.log(`YENI (renderX)      donmus kare: ${donmus(dYeni)}/${dYeni.length}\n`);

/* 1) Donmus kare kalmamali ---------------------------------------------- */
ok('1. Eski davranis gercekten takiliyordu',
  donmus(dEski) > dEski.length * 0.5,
  `${donmus(dEski)} kare hic kimildamamis`);

// Ilk 3 kare, ilk simulasyon adimi gelene kadarki acilis gecikmesidir
// (interpolasyonun bilinen bedeli). Asil olculecek olan SUREKLI HAL.
const SETTLE = 3;
const dSurekli = dYeni.slice(SETTLE);
ok('2. Surekli halde donmus kare YOK',
  donmus(dSurekli) === 0,
  `${donmus(dSurekli)}/${dSurekli.length} donmus kare`);

ok('2b. Acilis gecikmesi bir tick\'i asmiyor',
  donmus(dYeni) <= 3,
  `${donmus(dYeni)} kare, ust sinir 3 (= ${TICK_MS} ms)`);

/* 2) Kare basi yer degistirme tutarli olmali ----------------------------- */
const enBuyuk = Math.max(...dSurekli), enKucuk = Math.min(...dSurekli);
const beklenen = PLAYER_SPEED * (FRAME_MS / 1000);   // ~1.03 px/kare
ok('3. Her kare yaklasik ayni kadar ilerliyor',
  enBuyuk - enKucuk < 0.25,
  `en kucuk ${enKucuk.toFixed(3)} - en buyuk ${enBuyuk.toFixed(3)} px, beklenen ~${beklenen.toFixed(3)}`);

const eskiFark = Math.max(...dEski) - Math.min(...dEski);
ok('4. Eski davranista sicrama cok buyuktu',
  eskiFark > 2,
  `eski fark ${eskiFark.toFixed(3)} px, yeni fark ${(enBuyuk - enKucuk).toFixed(3)} px`);

/* 3) Toplam mesafe degismemeli (hiz hilesi yok) -------------------------- */
const mesafeYeni = yeni[yeni.length - 1] - yeni[0];
const mesafeEski = eski[eski.length - 1] - eski[0];
ok('5. Toplam kat edilen yol degismedi (hiz ayni)',
  Math.abs(mesafeYeni - mesafeEski) < 4,
  `yeni ${mesafeYeni.toFixed(1)} px, eski ${mesafeEski.toFixed(1)} px`);

/* 4) Simulasyon hala 20 Hz - sunucuya fazladan mesaj gitmiyor ------------ */
ok('6. Sunucuya hala 20 input/sn gidiyor (bant genisligi artmadi)',
  net.sent >= 19 && net.sent <= 21,
  `${net.sent} input`);

/* 5) Dururken titreme olmamali ------------------------------------------ */
const durKeys = { right: false, up: false, down: false, left: false, run: false };
// Once son adimin interpolasyonu tamamlansin (yarim kalan hareket bitsin)
for (let i = 0; i < 6; i++) lp.update(FRAME_MS, durKeys, false);
const durgun = [];
for (let i = 0; i < 30; i++) { lp.update(FRAME_MS, durKeys, false); durgun.push(lp.renderX()); }
ok('7. Dururken konum TAM SABIT (titreme yok)',
  Math.max(...durgun) - Math.min(...durgun) < 0.001,
  `oynama ${(Math.max(...durgun) - Math.min(...durgun)).toExponential(1)} px`);

/* 6) Sunucu duzeltmesi ekranda sicramaya yol acmamali -------------------- */
const oncekiEkran = lp.renderX();
lp.onServerSelf({ seq: lp.seq, x: lp.state.x + 6, y: lp.state.y, st: 100 });
const sonrakiEkran = lp.renderX();
ok('8. Sunucu duzeltmesi aninda sicratmiyor (yumusatiliyor)',
  Math.abs(sonrakiEkran - oncekiEkran) < 0.5,
  `ekran farki ${Math.abs(sonrakiEkran - oncekiEkran).toFixed(3)} px, ham duzeltme 6 px`);

/* 7) Ama isinlanma ANINDA uygulanmali ------------------------------------ */
lp.reset(1000, 1000);
lp.update(FRAME_MS, keys, false);
lp.onServerSelf({ seq: lp.seq, x: 2000, y: 1000, st: 100 });
ok('9. Buyuk fark (isinlanma) aninda uygulaniyor',
  Math.abs(lp.renderX() - 2000) < 1,
  `renderX=${lp.renderX().toFixed(1)}`);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
