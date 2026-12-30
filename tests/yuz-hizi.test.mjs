/**
 * ON YUZ ISIGININ HIZI (renderer._drawLitFaces, client/js/render/yuzSayfasi.js). Sunucu gerekmez.
 *
 * KUSUR: gece, yagmurda ve siste FPS 200'den 5-30'a dusuyordu. Her sprite'in her yuzu ayni kucuk
 * tuvale cizilip HEMEN oradan kopyalaniyordu. Az once degismis bir tuvali kaynak yapmak ("kirli
 * okuma") tarayiciya o ana kadarki cizimi bitirtir: cagri basina 300-400 us, karede ~480 kere.
 * Degismemis kaynaktan kopya 5-15 us. Sure makineye gore degisir, SAYI degismez: burada sayi olculur.
 *
 *   1.x  kirli okuma sayisi sprite sayisiyla ARTMAZ; sprite basina cizim cagrisi sinirli; maskeye kopya
 *        sprite basina degil KAT basina (ekran karti cizim basina da oder)
 *   2.x  goruntu: piksel hesaplayan sahte tuvalde sonuc dogru (siluet deler, serit tasmaz, onde duran
 *        ezer, sayfa buyuse de ayni goruntu, yari saydam piksel ve gecis saati cevresinden aydinlik degil)
 *   3.x  yuzey maskeli sprite: kendi isigi perdeyi deler, kalan butun yuzler zemin seridini alir
 *   4.x  cati (maskede kirmizi): seridin ORTALAMASINI duz alir - dikey isik cizgisi yok, ek pahali okuma yok
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c); },
});

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== ON YUZ ISIGININ HIZI ===\n');

const { Tuval, RESIM, SAYAC } = await import('./_sahte-tuval.mjs');
const { Renderer } = await import('../client/js/render/renderer.js');
const { Data, PATHS, loadImages, loadSurfaceMasks, surfaceOf } = await import('../client/js/assets.js');
const { ENTITY } = await import('../shared/constants.js');
Data.lights = { shadows: true, surfaces: { enabled: true } };

/* --- Sahne: W x H isik maskesi; solda karanlik (alfa 0.8), `acik` sutunundan saga aydinlik ------- */
const RENK = [10, 16, 40], KARANLIK = 0.8;
/** Sprite'lar: w x h dolu dikdortgen, icinde `delik` sutunu saydam; e.alfa verilirse yari saydam. sx, sy = ayak (alt orta). */
const sprite = (id, sx, sy, w = 8, h = 12, delik = -1) => ({ sx, sy, wx: sx, wy: sy, e: { id, t: ENTITY.PLAYER, w, h, delik } });
function ciz(list, { W = 120, H = 80, acik = 60, bant = null, yuzler = [], dosya = null, guc, isiklar, kam = { x: 0, y: 0 } } = {}) {
  const isik = new Tuval(); isik.width = W; isik.height = H; const lc = isik.getContext('2d');
  lc.fillStyle = `rgba(${RENK}, ${KARANLIK})`; lc.fillRect(0, 0, W, H); lc.clearRect(acik, 0, W - acik, H);
  if (bant) lc.fillRect(bant[0], bant[2] ?? 0, bant[1], H);       // aydinligin icinde dar golge: govdenin attigi
  const R = Object.assign(Object.create(Renderer.prototype), {
    lightCanvas: isik, lightCtx: lc, cam: { ...kam, w: W, h: H },
    world: { currentTint: () => RENK, _collisionBoxOf: () => null }, _spriteFileOf: () => dosya, _spriteBoxOf: (e) => ({ w: e.w, h: e.h }),
    tilemap: yuzler.length ? { faceRuns: () => yuzler, drawTileTo(g, tx, ty, dx, dy, cls) { if (cls) { if (tx === 2) { g.fillRect(dx + 6, dy + 6, 4, 4); } return tx === 2; } g.fillStyle = 'rgb(90, 90, 90)'; g.fillRect(dx, dy, 16, 16); return true; } } : null,
    _drawEntity(g, it) {
      const { w, h, delik, alfa = 1 } = it.e, x0 = it.sx - w / 2, y0 = it.sy - h; g.fillStyle = `rgba(200, 120, 60, ${alfa})`;
      for (let x = 0; x < w; x++) if (x !== delik) g.fillRect(x0 + x, y0, 1, h);
      g.fillRect(x0 - 3, y0 + 2, 3, 2);              // kutusundan TASAN cizim (elindeki alet gibi): komsu hucreye sizmamali
    },
  });
  SAYAC.kirli = SAYAC.cagri = 0;
  let maskeye = 0; const asil = lc.drawImage; lc.drawImage = function (...a) { maskeye++; return asil.apply(this, a); };
  R._drawLitFaces(lc, list, 0, guc, isiklar);
  lc.drawImage = asil;
  const alfa = (x, y) => +isik.px[(y * W + x) * 4 + 3].toFixed(3);
  return { R, isik, alfa, kirli: SAYAC.kirli, cagri: SAYAC.cagri, maskeye };
}
const dizi = (n) => Array.from({ length: n }, (_, i) => sprite(i + 1, 6 + (i * 7) % 108, 20 + (i * 11) % 58));

console.log('--- 1) kirli okuma ---');
{
  const az = ciz(dizi(5)).kirli, cok = ciz(dizi(80)).kirli;
  ok('1.1 80 sprite, 5 sprite ile ayni sayida kirli okuma yapar', cok === az, `5 sprite ${az}, 80 sprite ${cok}`);
  ok('1.2 Kirli okuma karede en cok 3 (isik maskesi, siluet sayfasi, yuz sayfasi)', cok <= 3, `${cok}`);
  const d = (n) => Array.from({ length: n }, (_, i) => ({ tx: i % 7, ty: i % 5, w: 1, n: 1 }));
  const a = ciz([], { yuzler: d(3) }).kirli, b = ciz([], { yuzler: d(30) }).kirli;
  ok('1.3 Harita yuzlerinde de oyle (duvar, ucurum, cit dizileri)', a === b && b <= 3, `3 dizi ${a}, 30 dizi ${b}`);
  // Isik maskesine kopya nesne basina degil KAT basina (siluet + yuz): ekran karti cizim basina da oder
  const yanyana = (n) => Array.from({ length: n }, (_, i) => sprite(i + 1, 6 + (i % 12) * 9, 14 + Math.floor(i / 12) * 14));
  const ustuste = Array.from({ length: 5 }, (_, i) => sprite(i + 1, 40 + i, 40 + i));
  ok('1.4 Birbirine degmeyen nesneler maskeye tek katta doner: 2 ya da 48 nesne, 2 kopya', ciz(yanyana(2)).maskeye === 2 && ciz(yanyana(48)).maskeye === 2, `${ciz(yanyana(2)).maskeye} / ${ciz(yanyana(48)).maskeye}`);
  ok('1.5 Ust uste binen 5 nesne 5 kat: 10 kopya', ciz(ustuste).maskeye === 10, `${ciz(ustuste).maskeye}`);
}

console.log('\n--- 2) goruntu ---');
{
  const { alfa } = ciz([sprite(1, 90, 40), sprite(2, 20, 40, 8, 12, 3)]);
  ok('2.1 Aydinlik zeminde duran sprite aydinlik kalir (siluet maskeyi deler)', alfa(90, 35) < 0.1, `alfa ${alfa(90, 35)}`);
  ok('2.2 Karanlikta duran sprite karanlik; saydam sutunundan arkadaki perde aynen gorunur', alfa(20, 38) >= KARANLIK && alfa(19, 38) === KARANLIK, `govde ${alfa(20, 38)}, delik ${alfa(19, 38)}`);
  ok('2.3 Sprite\'in kutusu disinda perde degismez (tasan cizim de iz birakmaz)', [[14, 31], [26, 35], [20, 45], [84, 31]].every(([x, y]) => alfa(x, y) === (x < 60 ? KARANLIK : 0)));
}
{
  // Ayagi aydinlikta duran sprite, karanliktaki kutusuyla arkadaki perdenin ustune biner: perde delinir, kutu kadar
  const { alfa } = ciz([sprite(1, 62, 40, 12, 12)]);
  ok('2.4 Sinirda duran: golgede kalan piksel sutunu karanlik, aydinlikta kalan aydinlik', alfa(57, 35) > 0.7 && alfa(64, 35) < 0.1, `${alfa(57, 35)} / ${alfa(64, 35)}`);
}
{
  // Once karanlik (arkada), sonra ayni yerde onde duran aydinlik: onde duran arkadakinin karanligini ezer
  const arka = { ...sprite(1, 70, 40, 12, 12), sx: 58 }, on = sprite(2, 66, 42, 12, 12);
  const { alfa } = ciz([arka, on]);
  ok('2.5 Onde duran aydinlik sprite, arkasindakinin karanligini ezer', alfa(62, 36) < 0.1, `alfa ${alfa(62, 36)}`);
}
{
  // Sayfa karede bir kurulur, buyur, bir sonraki karede yeniden kullanilir: goruntu ilk kareyle birebir ayni olmali
  const fark = (a, b) => a.px.reduce((n, v, i) => n + (Math.abs(v - b.px[i]) > 1e-6), 0);
  /** Ayni renderer'la iki kare: once `once`, sonra `sonra` (perde her karede bastan). */
  const ikiKare = (once, sonra) => {
    const { R } = ciz(once), lc = R.lightCtx;
    lc.clearRect(0, 0, 120, 80); lc.fillStyle = `rgba(${RENK}, ${KARANLIK})`; lc.fillRect(0, 0, 120, 80); lc.clearRect(60, 0, 60, 80);
    R._drawLitFaces(lc, sonra, 0); return R.lightCanvas;
  };
  const cok = dizi(60), yigin = Array.from({ length: 12 }, (_, i) => sprite(i + 1, 30 + i * 3, 30 + i * 4, 10, 30)), tek = [sprite(1, 50, 40)];
  ok('2.6 Sayfa buyuyunce ve kucuk kareden sonra goruntu birebir ayni (eski bant kalintisi yok)',
    fark(ikiKare(tek, cok), ciz(cok).isik) === 0 && fark(ikiKare(yigin, tek), ciz(tek).isik) === 0 && fark(ikiKare(cok, yigin), ciz(yigin).isik) === 0);
  // Ekranin ust ve alt kenarindan tasan, ust uste binen sprite'lar: bant komsusuna sizmaz, her biri kendi seridini tasir
  const ust = sprite(1, 30, 6, 10, 20), ust2 = sprite(2, 33, 8, 10, 20), alt = sprite(3, 90, 95, 10, 30), buyuk = sprite(4, 60, 78, 100, 70);
  const t = ciz([ust, ust2, alt]);
  ok('2.7 Ekrandan tasan sprite: gorunen parcasi dogru, komsu banda ve kutusu disina iz yok',
    t.alfa(26, 2) >= KARANLIK - 1e-6 && t.alfa(36, 3) >= KARANLIK - 1e-6 && t.alfa(90, 70) < 0.01 && [[20, 4], [45, 4], [30, 30], [90, 50], [70, 76]].every(([x, y]) => t.alfa(x, y) === (x < 60 ? KARANLIK : 0))
    && fark(ciz([buyuk, sprite(2, 30, 70)]).isik, ciz([sprite(2, 30, 70), { ...buyuk, e: { ...buyuk.e, id: 5 } }].reverse()).isik) === 0,
    `${t.alfa(26, 2)} ${t.alfa(36, 3)} ${t.alfa(90, 70)}`);
  // Isik sinirinda duran sprite (govdesi karanlik zeminin ustunde aydinlik): bandi ekranin ustunden ya da solundan
  // tasan baska bir sprite'la paylassa da kaymaz
  const sinir = sprite(1, 62, 40, 12, 12), tepe = sprite(2, 64, 6, 20, 20), sol = sprite(3, 3, 60, 12, 12);
  const ayni = (a, b, x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (a.alfa(x, y) !== b.alfa(x, y)) return false; return true; };
  const tp = ciz([tepe]);
  ok('2.7b Ekranin ustunden tasan bant kaymaz; ayni banttaki sinir sprite\'i da (soldan tasan komsuyla)',
    tp.alfa(55, 2) < 0.01 && tp.alfa(55, 10) === KARANLIK && ayni(ciz([sinir, sol]), ciz([sinir]), 56, 28, 12, 12) && ciz([sinir]).alfa(57, 35) > 0.7,
    `${tp.alfa(55, 2)} / ${tp.alfa(55, 10)}`);
}

{
  // Cicek/ot: tabani yok (ustunden yurunur) ve kisa -> zemin sayilir, perde ustunde aynen kalir, cagri harcamaz
  const { NESNE } = await import('../shared/nesne.js');
  const sus = (h, tabanPx) => ({ sx: 20, sy: 60, wx: 20, wy: 60, e: { id: 1, t: NESNE, w: 8, h, n: { w: 8, h, tabanPx } } });
  const say = (x) => ciz([x]).cagri;
  ok('2.8 Yerdeki cicek ve ot yuz gecisine girmez (ormanda nesnelerin ucte ikisi)', say(sus(10, null)) === 0 && say(sus(18, null)) === 0, `${say(sus(10, null))} cagri`);
  ok('2.9 Tabani olan kisa sus (fici, saksi) ve tabansiz uzun sus (camasir ipi) girer', say(sus(12, { w: 6, h: 4 })) > 0 && say(sus(32, null)) > 0);
}
{
  // Duvar karosu: tamami zemin seridini alir; maskesinde kendi isigi varsa (karo 2) o pikseller deler
  const { alfa } = ciz([], { acik: 120, yuzler: [{ tx: 1, ty: 2, w: 2, n: 1 }] });
  ok('2.10 Duvar karosu zeminin karanligini tasir, karodaki kendi isigi (pencere) aydinlik kalir', Math.abs(alfa(20, 40) - KARANLIK) < 1e-6 && Math.abs(alfa(33, 34) - KARANLIK) < 1e-6 && alfa(40, 40) < 0.01, `${alfa(20, 40)} / ${alfa(40, 40)}`);
}

{
  // Alacakaranlik: yuz isigi birden degil yavas yavas gelir (guc 0..1), yoksa esikte butun sprite'lar ziplar
  // x = 59 karanlik zeminin ustunde, ama ayak seridinin aydinlik payina duser: yuz isigi oradaki perdeyi acar
  const on = [sprite(1, 62, 40, 12, 12)], d = (guc) => ciz(on, { guc }).alfa(59, 35), v = [0, 0.25, 0.5, 0.75, 1].map(d);
  ok('2.11 guc 0 iken maske aynen kalir, 1 iken tam, arada orantili', v[0] === KARANLIK && v[4] < 0.01 && d(undefined) === v[4] && v.every((x, i) => Math.abs(x - KARANLIK * (1 - i / 4)) < 0.02), v.join(' '));
}

{
  // Yari saydam piksel (yer golgesi, soluk agac) ve guc < 1: silinen karanlik kadar yuz karanligi geri gelir, cevreden aydinlik kalmaz
  const yari = (alfa, sx, id = 1) => { const s = sprite(id, sx, 40, 12, 12); s.e.alfa = alfa; return s; };
  const durumlar = [
    ['alfa 0.5', (x) => ciz([yari(0.5, x)])], ['alfa 0.25', (x) => ciz([yari(0.25, x)])],
    ['ust uste iki yari saydam', (x) => ciz([yari(0.5, x), yari(0.5, x + 2, 2)])], ['opak, guc 0.5', (x) => ciz([yari(1, x)], { guc: 0.5 })],
  ];
  for (const [ad, sahne] of durumlar) {
    const { alfa, isik } = sahne(30), i = (35 * 120 + 31) * 4;
    ok(`2.12 ${ad}: karanlik zeminde cevresi kadar karanlik, perdenin renginde`, Math.abs(alfa(31, 35) - KARANLIK) < 0.002 && RENK.every((v, n) => Math.abs(isik.px[i + n] - v / 255 * KARANLIK) < 0.002), `${alfa(31, 35)}, cevre ${KARANLIK}`);
  }
  ok('2.13 Isikli zeminde ayni dort durum aydinlik kalir', durumlar.every(([, sahne]) => sahne(90).alfa(91, 35) < 1e-6), durumlar.map(([, sahne]) => sahne(90).alfa(91, 35)).join(' '));
  ok('2.14 Sonda maskenin kipi source-over', ciz([yari(0.5, 30)]).R.lightCtx.globalCompositeOperation === 'source-over');
}

console.log('\n--- 3) yuzey maskeli sprite ---');
{
  /* 10 x 48 sprite, iki kare yan yana; sutunlar: 0-1 sol yuz, 2-5 on yuz, 6-7 sag yuz, 8 kendi isigi, 9 saydam.
   * Ilk 20 satir yatay yuzey (catisi). Ikinci karede sutun 9 dolu (on yuz), gerisi bos. */
  const BOY = 48, resim = new Tuval(), maske = new Tuval();
  for (const cv of [resim, maske]) { cv.width = 20; cv.height = BOY; }
  const g = resim.getContext('2d'), m = maske.getContext('2d'), kutu = (b, r, x, y, w, h) => { b.fillStyle = r; b.fillRect(x, y, w, h); };
  kutu(g, 'rgb(90, 120, 60)', 0, 0, 9, BOY); kutu(g, 'rgb(90, 120, 60)', 19, 0, 1, BOY);
  kutu(m, 'rgb(0, 255, 0)', 0, 20, 2, 28); kutu(m, 'rgb(0, 0, 255)', 6, 20, 2, 28); kutu(m, 'rgb(255, 255, 255)', 8, 20, 1, 28); kutu(m, 'rgb(255, 0, 0)', 0, 0, 9, 20);
  RESIM.set('deneme_maskeli.png', resim); RESIM.set('deneme_maskeli.yuzey.png', maske);
  const dosya = 'deneme_maskeli.png', adres = PATHS.sprite(dosya);
  await loadImages([adres]); await loadSurfaceMasks([adres]);
  const { NESNE } = await import('../shared/nesne.js');
  const nesne = (id, sx, sy, ek = {}) => ({ sx, sy, wx: sx, wy: sy, kare: ek.kare ?? 0, soluk: ek.soluk, e: { id, t: ek.t ?? NESNE, w: 10, h: BOY, n: { dosya, rx: 0, w: 10, h: BOY, flipX: !!ek.flipX, tabanPx: { w: 8, h: 4 } } } });
  const AYAK = 79;
  /** Zemini bastan basa karanlik sahne. */
  const sahne = (list) => ciz(list, { acik: 120, dosya });
  const { alfa, isik } = sahne([nesne(1, 45, AYAK)]), Y0 = AYAK - BOY, yakin = (a, b) => Math.abs(a - b) < 0.012;
  ok('3.1 Dolu pikseller seridin alfasini tasir, saydam sutun zemini aynen birakir', [40, 43, 46].every((x) => yakin(alfa(x, Y0 + 40), KARANLIK)) && alfa(49, Y0 + 40) === KARANLIK);
  ok('3.2 Kendi isigi olan sutun maskeyi tamamen deler', alfa(48, Y0 + 40) < 0.01, `alfa ${alfa(48, Y0 + 40)}`);
  const ayna = sahne([nesne(1, 45, AYAK, { flipX: true })]).alfa;
  ok('3.3 Aynali sprite: kendi isigi oteki yanda', ayna(41, Y0 + 40) < 0.01 && yakin(ayna(48, Y0 + 40), KARANLIK));
  // Sayfada nesne ekrandaki yerinde (x 40-49), tek bantta ust satiri 0
  ok('3.4 Ikinci kare kendi dilimini cizer', (() => { const a = ciz([nesne(1, 45, AYAK, { kare: 1 })], { acik: 0, dosya }).R; const s = a._yuzSayfasi.sil.cv; return s.px[(10 * s.width + 40) * 4 + 3] === 0 && s.px[(10 * s.width + 49) * 4 + 3] === 1; })());
  // Sol 0-1, on 2-5, sag 6-7; cati ilk 20 satir. Hepsi AYNI seridi alir: yon payi, cati solmasi, tepe kararmasi yok
  const yuzler = [0, 1, 3, 5, 6, 7].flatMap((x) => [0, 10, 19, 24, 46].map((y) => [40 + x, Y0 + y]));
  ok('3.5 Cati, on ve yan yuzler ayni karanligi tasir (zeminin karanligi)', yuzler.every(([x, y]) => yakin(alfa(x, y), KARANLIK)));
  ok('3.6 Rengi de perdenin rengi: yuzde ton farki olmaz', yuzler.every(([x, y]) => RENK.every((v, n) => yakin(isik.px[(y * 120 + x) * 4 + n], v / 255 * KARANLIK))));
  const acik = ciz([nesne(1, 45, AYAK)], { acik: 0, dosya }).alfa;
  ok('3.7 Isigin onundeki bina TAMAMEN aydinlik: catisi ve agac tepesi kararmaz', yuzler.every(([x, y]) => acik(x, y) < 0.01));
  ok('3.8 Yari saydam (soluk) sprite maskeyi yarim deler', yakin(ciz([nesne(1, 45, AYAK, { soluk: true })], { acik: 120, dosya }).alfa(48, Y0 + 40), KARANLIK / 2));
  /* TACLI AGAC: tepesi 32 px, govdesi 10 px. Mesale arkadayken yalniz govdenin onu golgede kalir; tepe o 10 pikselin
   * degil, eninin iki yanindaki yerin ortalamasini alir. Eskiden aydinlik cimende simsiyah bir siluet duruyordu. */
  const tacR = new Tuval(), tacM = new Tuval(); for (const cv of [tacR, tacM]) { cv.width = 32; cv.height = BOY; }
  kutu(tacR.getContext('2d'), 'rgb(60, 110, 50)', 0, 0, 32, 34); kutu(tacR.getContext('2d'), 'rgb(90, 60, 40)', 11, 34, 10, 14);
  kutu(tacM.getContext('2d'), 'rgb(255, 0, 0)', 0, 0, 32, 20); kutu(tacM.getContext('2d'), 'rgb(0, 255, 0)', 0, 20, 4, 14);
  RESIM.set('deneme_tac.png', tacR); RESIM.set('deneme_tac.yuzey.png', tacM); await loadImages([PATHS.sprite('deneme_tac.png')]); await loadSurfaceMasks([PATHS.sprite('deneme_tac.png')]);
  const agac = (id, sx) => ({ sx, sy: AYAK, wx: sx, wy: AYAK, kare: 0, e: { id, t: NESNE, w: 32, h: BOY, n: { dosya: 'deneme_tac.png', rx: 0, w: 32, h: BOY, flipX: false, tabanPx: { w: 10, h: 6 } } } });
  const TEPE = [45, 50, 60, 70, 75].flatMap((x) => [2, 15, 25, 33].map((y) => [x, Y0 + y])), tepe = (r) => TEPE.map(([x, y]) => r.alfa(x, y)), ayniMi = (v) => Math.max(...v) - Math.min(...v) < 0.012;
  const arka = tepe(ciz([agac(1, 60)], { acik: 0, bant: [54, 12], dosya: 'deneme_tac.png' }));
  ok('3.11 Mesale agacin arkasinda: tepe govdenin golgesiyle kararmaz, her yani ayni', Math.max(...arka) < 0.05 && ayniMi(arka), `en koyu ${Math.max(...arka)}`);
  const karanlikta = tepe(ciz([agac(1, 60)], { acik: 120, dosya: 'deneme_tac.png' })), sinirda = tepe(ciz([agac(1, 60)], { acik: 60, dosya: 'deneme_tac.png' }));
  ok('3.12 Karanliktaki agac karanlik; isigin sinirindaki yari aydinlik ve duz (dikey cizgi yok)', karanlikta.every((v) => yakin(v, KARANLIK)) && ayniMi(sinirda) && yakin(sinirda[0], KARANLIK / 2), `${karanlikta[0]} / ${sinirda[0]}`);
  // Onu butunuyle golgede (yandaki agacin golgesi), arkasi aydinlik: tepe yere en yakin iki siranin ortasinda kalir
  const onuGolge = tepe(ciz([agac(1, 60)], { acik: 0, bant: [0, 120, AYAK - 4], dosya: 'deneme_tac.png' }));
  ok('3.13 Onu golgede, arkasi aydinlik agac yari aydinlik kalir', ayniMi(onuGolge) && yakin(onuGolge[0], KARANLIK / 2), `${onuGolge[0]}`);
  // Onde duran maskesiz sayilan degil, AYNI turden nesne: arkadakinin catisi ondekinin on yuzunun ustune binmez
  const on = nesne(2, 45, AYAK), geri = nesne(1, 45, AYAK - 20), iki = sahne([geri, on]).isik, tek = sahne([on]).isik; let f = 0;
  for (let y = Y0; y < AYAK; y++) for (let x = 40; x < 49; x++) for (let n = 0; n < 4; n++) if (Math.abs(iki.px[(y * 120 + x) * 4 + n] - tek.px[(y * 120 + x) * 4 + n]) > 1e-6) f++;
  ok('3.9 Onde duran nesne arkadakinin BUTUN yuzlerini ezer (arka cati ondekinin ustune binmez)', f === 0, `${f} farkli deger`);
  const n10 = sahne(Array.from({ length: 10 }, (_, i) => nesne(i + 1, 10 + i * 10, AYAK))).cagri, n40 = sahne(Array.from({ length: 40 }, (_, i) => nesne(i + 1, 10 + (i % 10) * 10, AYAK - i % 4))).cagri, basi = (n40 - n10) / 30;
  ok('3.10 Catili nesne basina en cok 8 cizim cagrisi (siluet, cati, serit, ornekler, kendi isigi; maskeye kopya kat basina)', basi <= 8, `${basi}`);

  console.log('\n--- 4) cati ---');
  /* Ayni resim, baska maskeler:
   *   catisiz  kirmizisi yok
   *   bant     ilk 20 satir butun karelerde kirmizi: cati ustte duz bant
   *   kule     bant + sutun 0-1 satir 8-19 yesil: cati hizasini asip inen duvar (kale kulesi gibi) -> cati kendi hucresinde
   *   sacak3/4 bant + sutun 0-1'in son 3 / 4 satiri yesil: 3 satir sacak sayilir (bant), 4 satir duvar (hucre)
   * deneme_maskeli'de ikinci karenin sutun 9'u bastan basa on yuz: o da cati hizasini asan duvardir (sayfa bazinda karar). */
  const maskeYap = (ad, duzelt) => {
    const cv = new Tuval(); cv.width = 20; cv.height = BOY; const mm = cv.getContext('2d');
    kutu(mm, 'rgb(0, 255, 0)', 0, 20, 2, 28); kutu(mm, 'rgb(0, 0, 255)', 6, 20, 2, 28); kutu(mm, 'rgb(255, 255, 255)', 8, 20, 1, 28);
    duzelt(mm); RESIM.set(ad, resim); RESIM.set(ad.replace('.png', '.yuzey.png'), cv); return PATHS.sprite(ad);
  };
  const kirmizi = (mm) => { kutu(mm, 'rgb(255, 0, 0)', 0, 0, 9, 20); kutu(mm, 'rgb(255, 0, 0)', 19, 0, 1, 20); }, yesil = (y, h) => (mm) => { kirmizi(mm); kutu(mm, 'rgb(0, 255, 0)', 0, y, 2, h); };
  const ekler = [maskeYap('deneme_catisiz.png', () => {}), maskeYap('deneme_bant.png', kirmizi), maskeYap('deneme_kule.png', yesil(8, 12)), maskeYap('deneme_sacak3.png', yesil(17, 3)), maskeYap('deneme_sacak4.png', yesil(16, 4))];
  await loadImages(ekler); await loadSurfaceMasks(ekler);
  const yz = (d) => surfaceOf(PATHS.sprite(d));
  ok('4.0 Cati bandi: ustte duz bantsa satir sayisi, yandan duvar iniyorsa ayri hucre (govde)',
    yz('deneme_bant.png').catiSatir === 20 && !yz('deneme_bant.png').govde && yz('deneme_kule.png').catiSatir === 0 && !!yz('deneme_kule.png').govde
    && yz('deneme_sacak3.png').catiSatir === 20 && yz('deneme_sacak4.png').catiSatir === 0 && yz(dosya).catiSatir === 0
    && !yz('deneme_catisiz.png').cati && yz('deneme_catisiz.png').catiSatir === 0,
    ['deneme_bant.png', 'deneme_kule.png', 'deneme_sacak3.png', 'deneme_sacak4.png', dosya].map((d) => yz(d).catiSatir).join(' '));
  const ile = (d) => (id, sx, sy, ek = {}) => { const n = nesne(id, sx, sy, ek); n.e.n.dosya = d; return n; };
  const catisiz = ile('deneme_catisiz.png');
  /** Ayak seridi: taban 8 px (x 41-48); acik sutunundan saga aydinlik. Maske ilk nesnenin dosyasindan. */
  const yari = (list, acik) => ciz(list, { acik, dosya: list[0].e.n.dosya });
  const govde = (r) => { const o = []; for (let y = Y0 + 20; y < AYAK; y++) for (let x = 36; x < 54; x++) o.push(r.alfa(x, y)); return o; };
  const k45 = yari([catisiz(1, 45, AYAK)], 45);
  const duvar = (x, y) => x <= 41 && y >= Y0 + 8;          // kulenin duvari (yalniz kulede)
  for (const [tur, d] of [['bant', 'deneme_bant.png'], ['kule', 'deneme_kule.png']]) {
    const nes = ile(d), ad = (s) => `${s} [${tur}]`;
    const catiPx = []; for (let y = 0; y < 20; y++) for (let x = 0; x < 9; x++) if (tur === 'bant' || !duvar(40 + x, Y0 + y)) catiPx.push([40 + x, Y0 + y]);
    const c45 = yari([nes(1, 45, AYAK)], 45), degerler = catiPx.map(([x, y]) => c45.alfa(x, y));
    ok(ad('4.1 Yari aydinlik zeminde cati duz: butun cati pikselleri ayni karanlik (dikey cizgi yok)'), Math.max(...degerler) - Math.min(...degerler) < 0.005, `${Math.min(...degerler)} .. ${Math.max(...degerler)}`);
    ok(ad('4.2 Catinin karanligi seridin ortalamasi (yarisi karanlik -> yarim)'), yakin(degerler[0], KARANLIK / 2), `${degerler[0]}`);
    ok(ad('4.3 Catinin rengi perdenin rengi'), catiPx.every(([x, y]) => RENK.every((v, n) => yakin(c45.isik.px[(y * 120 + x) * 4 + n], v / 255 * KARANLIK / 2))));
    ok(ad('4.4 Catinin altindaki govde eskisi gibi seridi tasir (kendi isigi dahil)'), govde(c45).every((v, i) => Math.abs(v - govde(k45)[i]) < 1e-6) && govde(c45).some((v) => v > 0.7) && govde(c45).some((v) => v < 0.01));
    const sirali = [41, 43, 45, 47, 49].map((a) => yari([nes(1, 45, AYAK)], a).alfa(44, Y0 + 5));
    ok(ad('4.5 Isik kaydikca cati basamak basamak kararir: tek seferde aydinliktan karanliga atlamaz'), sirali.every((v, i) => !i || (v >= sirali[i - 1] - 1e-6 && v - sirali[i - 1] <= KARANLIK / 2 + 0.01)) && sirali[0] < 0.01 && sirali.at(-1) > 0.79, sirali.join(' '));
    const ay = yari([nes(1, 45, AYAK, { flipX: true })], 45), ad2 = catiPx.map(([x, y]) => ay.alfa(89 - x, y));   // aynada sutun x -> 89 - x
    ok(ad('4.6 Aynali binada da cati duz ve ayni ortalama'), Math.max(...ad2) - Math.min(...ad2) < 0.005 && yakin(ad2[0], KARANLIK / 2));
    const sol = [120, 0].map((a) => yari([nes(1, 45, AYAK, { soluk: true })], a)), onYuz = sol[0].alfa(43, Y0 + 30);
    ok(ad('4.7 Soluk (yari saydam) binanin catisi on yuzuyle ayni; aydinlikta aydinlik'), yakin(sol[0].alfa(44, Y0 + 5), onYuz) && onYuz > 0.5 && sol[1].alfa(44, Y0 + 5) < 0.01, `${sol[0].alfa(44, Y0 + 5)} / on ${onYuz}`);
    const kirli = (list) => yari(list, 50).kirli, otuz = (f) => Array.from({ length: 30 }, (_, i) => f(i + 1, 10 + (i % 10) * 10, AYAK - i % 3));
    kirli(otuz(nes)); kirli(otuz(catisiz));             // maske ilk kullanimda bir kez okunur: sayima girmesin
    ok(ad('4.8 Cati ek pahali okuma getirmez'), kirli(otuz(nes)) === kirli(otuz(catisiz)) && kirli(otuz(nes)) <= 3, `catili ${kirli(otuz(nes))}, catisiz ${kirli(otuz(catisiz))}`);
    const guc = (g) => ciz([nes(1, 45, AYAK)], { acik: 45, dosya: d, guc: g }).alfa(44, Y0 + 5);
    ok(ad('4.9 Alacakaranlikta cati da yavas gelir (guc 0: perde aynen, 1: ortalama)'), yakin(guc(0), KARANLIK) && yakin(guc(1), KARANLIK / 2) && guc(0.5) < guc(0) - 0.05 && guc(0.5) > guc(1) + 0.05, `${guc(0)} ${guc(0.5)} ${guc(1)}`);
    // Isik listesi verilince: serit bir isiga degmiyorsa cati ayri islenmez (serit zaten duz perde, ek cizim yok)
    const isikli = (isiklar, f = nes, kam) => ciz([f(1, 45, AYAK)], { acik: 45, dosya: f(1, 0, 0).e.n.dosya, isiklar, kam });
    const duzMu = (r) => { const v = catiPx.map(([x, y]) => r.alfa(x, y)); return Math.max(...v) - Math.min(...v) < 0.005; };
    const uzak = [{ wx: 300, wy: 300, r: 40 }], yakinI = [{ wx: 20, wy: AYAK + 1, r: 30 }];
    // Serit x 41-48, satir AYAK+1, isiga uzakligi 21. Sorulan en genis hal, r x 1.06 + 2 (alev buyur): r=18.1 onunla ulasir, r=17.8 hic ulasmaz
    const kenar = [{ wx: 20, wy: AYAK + 1, r: 18.1 }], kisa = [{ wx: 20, wy: AYAK + 1, r: 17.8 }];
    // Isiklar DUNYA koordinatinda, serit ekranda: kamera kayinca isik da ayni yere duser
    const kam = { x: 100, y: 50 }, dunyada = [{ wx: 120, wy: AYAK + 51, r: 30 }];
    ok(ad('4.10 Isiga degen seridin catisi duz (isik listesi verilince de)'), duzMu(isikli(yakinI)) && duzMu(isikli(kenar)) && !duzMu(isikli(kisa)) && !duzMu(isikli(uzak))
      && duzMu(isikli(dunyada, nes, kam)) && !duzMu(isikli(yakinI, nes, kam)));
    const cagri = (isiklar, f) => isikli(isiklar, f).cagri;
    ok(ad('4.11 Isik degmeyen catili nesne catisiz kadar cizim yapar (karanlik ormanda ek is yok)'), cagri(uzak, nes) === cagri(uzak, catisiz) && cagri(yakinI, nes) > cagri(yakinI, catisiz), `uzak ${cagri(uzak, nes)}/${cagri(uzak, catisiz)}, yakin ${cagri(yakinI, nes)}/${cagri(yakinI, catisiz)}`);
  }
  // Kule: cati hizasindaki duvar alttaki duvarla ayni seridi tasir - duvarda yatay dikis yok
  const kule = yari([ile('deneme_kule.png')(1, 45, AYAK)], 45), kDuvar = [Y0 + 8, Y0 + 14, Y0 + 19].map((y) => kule.alfa(41, y));
  ok('4.12 Kule duvari cati hizasinda da alttaki duvarla ayni (dikis yok)', kDuvar.every((v) => yakin(v, kule.alfa(41, Y0 + 30))) && !yakin(kDuvar[0], kule.alfa(44, Y0 + 5)), `${kDuvar.join(' ')} / alt ${kule.alfa(41, Y0 + 30)} / cati ${kule.alfa(44, Y0 + 5)}`);
  const say = (f) => ciz([f(1, 45, AYAK)], { acik: 45, dosya: f(1, 0, 0).e.n.dosya }).cagri, [cB, cK, c0] = [ile('deneme_bant.png'), ile('deneme_kule.png'), catisiz].map(say);
  ok('4.13 Bant catisi yalniz iki ornek cizer (ayri hucre yok); kule catisi ayri hucre ister', cB - c0 === 2 && cK > cB, `bant +${cB - c0}, kule +${cK - c0}`);
  // Ekranin ustunden tasan bina (ayagi y 30, tepesi -18): ekrandaki satir 0 catinin 18. satiri, satir 5 govdenin 23. satiri
  const tasan = [ile('deneme_bant.png'), ile('deneme_kule.png')].map((f) => yari([f(1, 45, 30)], 45));
  ok('4.14 Ekranin ustunden tasan catili bina: cati ve govde ekranda yerinde', tasan.every((r) => yakin(r.alfa(44, 0), KARANLIK / 2) && yakin(r.alfa(44, 5), KARANLIK) && r.alfa(47, 5) < 0.01),
    tasan.map((r) => `${r.alfa(44, 0)} ${r.alfa(44, 5)} ${r.alfa(47, 5)}`).join(' / '));
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
