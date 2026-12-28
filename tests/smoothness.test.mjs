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
import fs from 'node:fs';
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
const { TICK_MS, PLAYER_SPEED, BASE_CARRY_WEIGHT } = await import(pathToFileURL(`${ROOT}/shared/constants.js`).href);
const { moveSpeed } = await import(pathToFileURL(`${ROOT}/shared/formulas.js`).href);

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


/* ==========================================================================
 * TAHMIN SUNUCUYLA AYNI HIZI KULLANMALI
 *
 * Hata neydi: istemci hizi tahmin ederken SADECE ekipmanin % bonusunu
 * kullaniyordu. Sunucu ise ekipmani, aktif etkileri (aclik, karanlik,
 * yagmur) VE tasima agirligini hesaba katiyordu. Iki taraf farkli hizla
 * yuruyunce sunucu her tick istemciyi geri cekiyordu - oyuncu bunu
 * "kasma" / "yurumuyor" diye hissediyor, ama FPS de ping de normal
 * gorunuyordu. Yuk arttikca ve gece/yagmurda daha da belirginlesiyordu.
 *
 * Asagisi GERCEK istemci kodunu kosturup katedilen yolu olcer ve sunucunun
 * kullandigi formulle karsilastirir. Ikisi ayrisirsa test kalir.
 * ========================================================================== */
console.log("\n--- tahmin ile sunucu ayni hizda mi ---");
/** Bir saniye saga yuruyup katedilen yolu olcer (gercek LocalPlayer ile). */
const yurunenYol = (ayar) => {
  const p = new LocalPlayer(world, net);
  p.reset(1000, 1000);
  Object.assign(p, ayar);
  for (let i = 0; i < 60; i++) p.update(FRAME_MS, keys, false);
  return p.state.x - 1000;
};

/** Sunucunun ayni durumda kullanacagi hiz (server/game/scene.js ile ayni cagri). */
const sunucuHizi = (pct, w, mw) => moveSpeed(PLAYER_SPEED, pct, w, mw);

const durumlar = [
  { ad: 'bos cantayla', pct: 0, w: 0, mw: BASE_CARRY_WEIGHT },
  { ad: 'ASIRI YUKLE', pct: 0, w: BASE_CARRY_WEIGHT * 2, mw: BASE_CARRY_WEIGHT },
  { ad: 'karanlikta (etki -8%)', pct: -8, w: 0, mw: BASE_CARRY_WEIGHT },
  { ad: 'yuk + etki birlikte', pct: -8, w: BASE_CARRY_WEIGHT * 1.5, mw: BASE_CARRY_WEIGHT },
];

for (const d of durumlar) {
  const olculen = yurunenYol({ moveSpeedPct: d.pct, weight: d.w, maxWeight: d.mw });
  const adim = Math.floor(1000 / TICK_MS);
  const beklenen = sunucuHizi(d.pct, d.w, d.mw) * (TICK_MS / 1000) * adim;
  ok(`10. Tahmin sunucuyla ayni - ${d.ad}`, Math.abs(olculen - beklenen) <= 0.5,
    `istemci ${olculen.toFixed(1)} px / sunucu ${beklenen.toFixed(1)} px`);
}

/* Yukun GERCEKTEN yavaslattigini da dogrula - yoksa yukaridaki dortlu
 * "ikisi de yanlis ama ayni" halinde de gecerdi. */
const bosCanta = yurunenYol({ moveSpeedPct: 0, weight: 0, maxWeight: BASE_CARRY_WEIGHT });
const doluCanta = yurunenYol({ moveSpeedPct: 0, weight: BASE_CARRY_WEIGHT * 2, maxWeight: BASE_CARRY_WEIGHT });
ok('11. Asiri yuk istemcide de yavaslatiyor', doluCanta < bosCanta * 0.7,
  `bos ${bosCanta.toFixed(1)} px -> dolu ${doluCanta.toFixed(1)} px`);

/* Eski hata tam olarak buydu: agirligi yok sayan tahmin, asiri yukte
 * sunucudan bu kadar ileri gidiyordu. */
const eskiTahmin = PLAYER_SPEED;
const gercekHiz = sunucuHizi(0, BASE_CARRY_WEIGHT * 2, BASE_CARRY_WEIGHT);
ok('12. Agirligi yok saymak buyuk sapma yaratirdi (hatanin olcusu)',
  eskiTahmin / gercekHiz > 2,
  `eski tahmin ${eskiTahmin.toFixed(0)} px/sn, gercek ${gercekHiz.toFixed(0)} px/sn`);


/* ==========================================================================
 * AG TRAFIGI - israf etmeyen paketleme
 *
 * Bir MMO'da "oyuncu basina saniyede kac bayt" tick suresi kadar onemli:
 * tick 0.25 ms olsa da her oyuncuya 50 KB/sn yolluyorsan yuz oyuncuyu
 * tasiyamazsin.
 * ========================================================================== */
console.log("\n--- ag trafigi ---");

const sceneSrc = fs.readFileSync(`${ROOT}/server/game/scene.js`, 'utf8');
const entSrc = fs.readFileSync(`${ROOT}/server/game/entities.js`, 'utf8');
const sessionSrc = fs.readFileSync(`${ROOT}/server/net/session.js`, 'utf8');

/* IZLEYENI OLMAYAN SAHNE paket kurmamali: on bes sahne var, cogu bos ve
 * her biri saniyede 10 kere butun entity'lerini geziyordu. */
ok('40. Bos sahne snapshot kurmuyor',
  sceneSrc.includes('if (!this.players.size) return;'));

/* KENDI DURUMU sadece degisince: dururken hicbir alani degismeyen bir
 * paket saniyede 10 kere yollaniyordu. */
ok('41. Kendi durumu sadece DEGISINCE yollaniyor',
  sceneSrc.includes("kendi !== p._lastSelf"));

/* Uzak entity konumu TAM SAYI - istemci zaten interpolasyonla ciziyor,
 * 0.1 px'in gorsel karsiligi yok ve ondalik her sayiyi uzatiyordu. */
ok('42. Uzak entity konumu tam sayi', entSrc.includes('const r1 = (v) => Math.round(v);'));

/* Oyuncunun KENDI konumu ondalik kalmali: tahmin uzlastirmasi ona bakiyor,
 * tam sayiya yuvarlansaydi istemci her pakette yarim pikselllik bir "hata"
 * gorup surekli duzeltirdi. */
ok('43. Oyuncunun kendi konumu ONDALIK kaliyor (uzlastirma icin)',
  entSrc.includes('const rSelf = (v) => Math.round(v * 10) / 10;')
  && entSrc.includes('x: rSelf(this.x)'));

/* Trafik OLCULEBILIR olmali - olcemedigin seyi iyilestiremezsin. */
ok('44. Giden trafik sayaci var', sessionSrc.includes('static out = { bytes: 0'));
ok('45. Trafik tur bazinda ayriliyor (nerede israf var)',
  sessionSrc.includes('Session.out.byType[type]'));
ok('46. /status trafigi bildiriyor',
  fs.readFileSync(`${ROOT}/server/index.js`, 'utf8').includes('perPlayerBytesPerSec'));


/* ==========================================================================
 * SUNUCU HER YAZDIGINDA ADIM YARIDA KESILMESIN
 *
 * Hata neydi: her SELF paketi (saniyede 10) ara kare capasini siliyordu. Tahmin
 * tam dogruyken bile karakter adimin sonuna firlayip sonraki adimi bekliyordu:
 * sabit hizda yururken ekrandaki hiz 0 ile 367 px/sn arasinda oynuyordu.
 * ========================================================================== */
console.log("\n--- sunucuyla konusurken yuruyus ---");
/** 144 Hz cizim, 40 ms gidis, 40 ms donus, saniyede 10 paket; konum sunucudaki gibi 0.1 px'e yuvarlanir. Kare basi hizlar. */
function sunucuyla(tuslar, { sapma = 0 } = {}) {
  const giden = [], donen = [], p = new LocalPlayer(world, { send: (t, m) => giden.push({ t: simdi + 40, m }) }), hz = 1000 / 144, hizlar = [];
  const s = { x: 1000.37, y: 1000.81, seq: 0 }; let simdi = 0, onceki = null, paket = 0;
  p.reset(s.x, s.y);
  for (let i = 0; i < 144 * 4; i++) {
    simdi += hz;
    while (giden[0]?.t <= simdi) { const { m } = giden.shift(), v = PLAYER_SPEED * (TICK_MS / 1000) * (m.r && m.d ? Math.SQRT1_2 : 1); s.seq = m.seq; s.x += m.r * v; s.y += m.d * v; }
    if (simdi - paket >= 100) { paket += 100; if (i > 300 && sapma) { s.x += sapma; sapma = 0; } donen.push({ t: simdi + 40, m: { seq: s.seq, x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10, st: 100 } }); }
    while (donen[0]?.t <= simdi) p.onServerSelf(donen.shift().m);
    p.update(hz, tuslar, false);
    const k = [p.renderX(), p.renderY()];
    if (onceki && i > 60) hizlar.push(Math.hypot(k[0] - onceki[0], k[1] - onceki[1]) / hz * 1000 * Math.sign(k[0] - onceki[0] || 1));
    onceki = k;
  }
  return { hizlar, fark: Math.hypot(p.state.x - s.x, p.state.y - s.y) };
}
const sag = { right: true, up: false, down: false, left: false, run: false };
for (const [ad, t] of [['saga', sag], ['capraz', { ...sag, down: true }]]) {
  const { hizlar } = sunucuyla(t), az = Math.min(...hizlar), cok = Math.max(...hizlar);
  ok(`50. Sunucu paketleri yuruyusu bolmuyor (${ad}): her karede ayni hiz`, az > PLAYER_SPEED * 0.97 && cok < PLAYER_SPEED * 1.03, `${az.toFixed(1)} - ${cok.toFixed(1)} px/sn, beklenen ${PLAYER_SPEED}`);
}
{
  const { hizlar, fark } = sunucuyla(sag, { sapma: -5 });
  ok('51. Gercek bir duzeltme de geri sicratmaz, birkac karede erir', Math.min(...hizlar) > -30 && hizlar.slice(-60).every((v) => Math.abs(v - PLAYER_SPEED) < 3) && fark < 8, `en az ${Math.min(...hizlar).toFixed(0)} px/sn, son fark ${fark.toFixed(1)} px`);
}

/* --- Kamera ve karakter AYNI yuvarlansin ----------------------------------
 * Gorus genisligi 426.67 px iken kamera round(x - 213.33), karakter round(x) idi:
 * yururken karakter ekranda bir piksel ileri geri oynuyordu (karelerin yarisinda). */
await import('./_sahte-tuval.mjs');
const { Renderer } = await import(pathToFileURL(`${ROOT}/client/js/render/renderer.js`).href);
const { ENTITY } = await import(pathToFileURL(`${ROOT}/shared/constants.js`).href);
{
  const ben = { id: 1, t: ENTITY.PLAYER, rx: 0, ry: 0 }, yer = { x: 0, y: 0 }, yerel = { renderX: () => yer.x, renderY: () => yer.y };
  const R = Object.assign(Object.create(Renderer.prototype), { cam: { x: 0, y: 0, w: 1280 / 3, h: 721 / 3 }, _local: yerel, _agacDizi: [], _agacNesne: [], world: { selfId: 1, entities: new Map([[1, ben]]), map: { pixelWidth: 9000, pixelHeight: 9000 } }, fires: [], _spriteBoxOf: () => null });
  const gorulen = new Set();
  for (let i = 0; i < 400; i++) { yer.x = 3000 + i * 0.43; yer.y = 3000 + i * 0.31; R._kamerayiOturt(yerel); const o = R._collectVisible(yerel, 0).find((it) => it.isSelf); gorulen.add(`${o.sx},${o.sy}`); }
  // Capraz: iki eksen ayni hizda ilerler ama kesirleri ayri; ayri karelerde kayarlarsa zemin merdiven gibi titrer
  for (const [ad, dx, dy] of [['sag asagi', 0.305, 0.305], ['sol yukari', -0.305, -0.305], ['sag yukari', 0.305, -0.305]]) {
    let tek = 0, ikisi = 0, sapma = 0, son = null; yer.x = 3000.2; yer.y = 3000.7;
    for (let i = 0; i < 300; i++) { yer.x += dx; yer.y += dy; R._kamerayiOturt(yerel); const o = R._collectVisible(yerel, 0).find((it) => it.isSelf), a = [R.cam.x, R.cam.y]; if (son && i > 5) { const n = (a[0] !== son[0]) + (a[1] !== son[1]); if (n === 1) tek++; if (n === 2) ikisi++; } son = a; sapma = Math.max(sapma, Math.abs(o.wx - yer.x), Math.abs(o.wy - yer.y)); gorulen.add(`${o.sx},${o.sy}`); }
    for (let i = 0; i < 3; i++) R._kamerayiOturt(yerel);
    const dur = R._collectVisible(yerel, 0).find((it) => it.isSelf);
    ok(`53. Caprazda (${ad}) kamera iki eksende birlikte kayar, durunca gercek yerine oturur`, tek === 0 && ikisi > 80 && sapma <= 1.5 && dur.wx === Math.round(yer.x) && dur.wy === Math.round(yer.y), `tek eksen ${tek}, ikisi ${ikisi}, en cok sapma ${sapma.toFixed(2)} px`);
  }
  ok('52. Yururken karakter (golgesi, adi, isigi) ekranda hep ayni pikselde', gorulen.size === 1 && [...gorulen][0].split(',').every((v) => Number.isInteger(+v)), [...gorulen].slice(0, 4).join(' | '));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
