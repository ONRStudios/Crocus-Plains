/**
 * tools/ic/magara/yerlesim.js
 * ---------------------------------------------------------------------------
 * MAGARANIN YERLESIMI: elle konanlar (elle.js) + aralarina serpilen susler + canlilar.
 *
 * Suslerin iki turu var. Duvara ve yere yapisik olanlar (sarmasik, sarkit, moloz,
 * egrelti...) zemin resmine ISLENIR (pisir.js): yurumeyi etkilemez, nesne sayisini
 * sisirmez. Ayakta duranlar (dikit, obek) haritanin NESNESI olur: oyuncu arkalarina gecer.
 *
 * Sira onemlidir: elle konan nesneler, kaynaklar, duvarlar, zemin, canlilar. Sonraki
 * oncekinin karesini almaz. Serpilen kati bir sus cevresini ikiye bolecekse konmaz:
 * giristen her kareye yol hep acik kalir.
 *
 * Tohumlar denemedekilerdir (kullanici o gorunusu begendi): degisirse butun susler yer
 * degistirir.
 * ---------------------------------------------------------------------------
 */
import { hash, gurultu } from '../../dunya/firca.js';
import { parseTaban, tabanHucreleri } from '../../../shared/nesne.js';
import * as C from './cizim.js';
import { KARO, yurunur } from './sekil.js';

const K = 16;
/** Serpilen kati sus kopru, basamak, basma tasi, kapi ve varis noktasina bundan yakin olmaz (karo). */
const GECIT_PAYI = 4.2;
/** ... elle konan seye de bundan yakin olmaz: ikisi ust uste binmesin. */
const NESNE_PAYI = 1.7;

/**
 * Nesnenin ayagi resmin altindan kac px yukarida. Yalniz ic_nesne cizimlerinde ayagin altinda golge ya da etek
 * vardir (derinlik); oteki setlerde derinlik yalniz siralama icindir, ayak resmin altidir.
 */
export const ayakPayi = (karo) => (karo.set === 'ic_nesne' ? karo.ozellik.derinlik : 0);

/** Kume gurultusu, 0..1: susler esit serpilmez, obek obek toplanir. */
const kume = (a, b, kaba, tohum) => gurultu(a + 512, b + 512, 4096, kaba, tohum);

/**
 * @param kat    plan (plan.js)
 * @param elle   elle konanlar (elle.js)
 * @param resim  boya(kat) ciktisi
 * @param karolar  nesne adi -> { derinlik, taban, engel... } (tools/bolge/katman.js setleriOku)
 * @returns {{ nesneler: [ad, x, y, ozellik?][], islenen: [cizim, px, py][], spawnlar: [tur, x, y][] }}
 *   nesne ve spawn yerleri karo, ayak noktasi
 */
export function yerlestir(kat, elle, resim, karolar) {
  const alan = new Alan(kat, resim.karolar, karolar);
  for (const n of elle.nesneler) alan.koy(...n);
  const kaynaklar = elle.kaynaklar.map(([tur, x, y]) => kaynakKoy(alan, tur, x, y));
  const islenen = [...duvarSusleri(kat, elle, resim), ...zeminSusleri(kat, elle, resim, alan, kaynaklar)];
  for (const [x, y, en, boy, tohum] of elle.aglar) islenen.push([C.ag(tohum, en, boy), x * K, y * K]);
  const ferah = (a, b) => alan.ferah(a, b);
  const canlilar = elle.canlilar.flatMap(([tur, x, y, sayi]) => (
    Array.from({ length: sayi }, (_, i) => [tur, ...alan.bosKare(tur, x, y, { i, uygun: ferah })])));
  return { nesneler: alan.nesneler, islenen, spawnlar: [...kaynaklar, ...canlilar] };
}

/* ----------------------------------------------------------------- dolu kareler */
/** Hangi kare dolu, hangisi kati; yeni bir sey yolu keser mi. */
class Alan {
  constructor(kat, izgara, karolar) {
    this.W = kat.W;
    this.izgara = izgara;
    this.karolar = karolar;
    this.dolu = new Uint8Array(kat.W * kat.H);
    this.kati = new Uint8Array(kat.W * kat.H);
    this.nesneler = [];
  }

  no(a, b) { return b * this.W + a; }

  yurunur(a, b) { return yurunur(this.izgara[b]?.[a]); }

  /** Nesnenin oyunda kapatacagi kareler: sunucuyla ayni hesap (shared/nesne.js). */
  kareler(ad, x, y) {
    const k = this.karolar.get(ad);
    if (!k) throw new Error(`nesne setlerinde '${ad}' karosu yok`);
    return tabanHucreleri({ x: Math.round(x * K), y: Math.round(y * K) + ayakPayi(k), tabanPx: parseTaban(k.ozellik.taban) });
  }

  /** Elle konani sorgusuz koyar. */
  koy(ad, x, y, ozellik) {
    const kareler = this.kareler(ad, x, y);
    this.kapat(kareler);
    if (!kareler.length) this.dolu[this.no(Math.floor(x), Math.floor(y - 0.1))] = 1;
    this.nesneler.push(ozellik ? [ad, x, y, ozellik] : [ad, x, y]);
  }

  /** Serpileni ancak kareleri bossa ve yolu kesmeyecekse koyar. */
  serp(ad, x, y) {
    const kareler = this.kareler(ad, x, y);
    if (this.sigar(kareler)) this.koy(ad, x, y);
  }

  sigar(kareler) {
    return kareler.every(([a, b]) => this.yurunur(a, b) && !this.dolu[this.no(a, b)]) && !this.boler(kareler);
  }

  kapat(kareler) {
    for (const [a, b] of kareler) if (this.yurunur(a, b)) this.dolu[this.no(a, b)] = this.kati[this.no(a, b)] = 1;
  }

  /** Bu kareler kapaninca cevresindeki acik kareler birbirinden kopar mi? (Hic acik kare kalmiyorsa da evet.) */
  boler(kareler) {
    const kapanan = new Set(kareler.map(([a, b]) => this.no(a, b))), cevre = new Set();
    for (const [a, b] of kareler) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const n = this.no(a + i, b + j);
      if (this.yurunur(a + i, b + j) && !this.kati[n] && !kapanan.has(n)) cevre.add(n);
    }
    const [ilk] = cevre, sira = [ilk];
    if (ilk === undefined) return true;
    cevre.delete(ilk);
    while (sira.length) {
      const n = sira.pop();
      for (const komsu of [n - 1, n + 1, n - this.W, n + this.W]) if (cevre.delete(komsu)) sira.push(komsu);
    }
    return cevre.size > 0;
  }

  /** Cevresindeki sekiz kare de acik mi? Canavar dikitin dibinden kovalamaya baslarsa ona takilip vazgeciyordu. */
  ferah(a, b) {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!this.yurunur(a + i, b + j) || this.kati[this.no(a + i, b + j)]) return false;
    return true;
  }

  /**
   * (x, y) cevresinde, disa dogru donerek bulunan ilk bos zemin karesinin ayak noktasi. i: ayni yere konan
   * kacinci canli; her biri baska yone ve biraz daha uzaga bakar. en: iki yaninda da bos kare ister (genis govde).
   * uygun(a, b): kareden ayrica istenen.
   */
  bosKare(tur, x, y, { i = 0, en = 0, uygun = () => true } = {}) {
    for (let d = 0; d < 40; d++) {
      const aci = (d + i * 7) * 2.4, uzak = Math.sqrt(d + (i ? 2 + i * 3 : 0)) * 0.95;
      const a = Math.floor(x + Math.cos(aci) * uzak), b = Math.floor(y + Math.sin(aci) * uzak);
      const kareler = Array.from({ length: 2 * en + 1 }, (_, n) => [a - en + n, b]);
      if (!kareler.every(([p, q]) => this.izgara[q]?.[p] === KARO.ZEMIN && !this.dolu[this.no(p, q)])) continue;
      if (!uygun(a, b) || (en && this.boler(kareler))) continue;
      for (const [p, q] of kareler) this.dolu[this.no(p, q)] = 1;
      if (en) this.kapat(kareler);
      return [a + 0.5, b + 0.75];
    }
    throw new Error(`${tur} (${x}, ${y}): çevresinde boş kare yok, yerini tools/ic/magara/elle.js'te değiştir`);
  }
}

/** Kaynak: olta yeri verilen noktada (suda), digerleri en yakin bos karede. Madenin govdesi iki yanindaki kareyi de keser. */
function kaynakKoy(alan, tur, x, y) {
  if (tur.startsWith('fish_spot')) return [tur, x, y];
  const genis = tur.startsWith('ore_') && tur !== 'ore_crystal';
  return [tur, ...alan.bosKare(tur, x, y, { en: genis ? 1 : 0 })];
}

/* ------------------------------------------------------------------- duvar yuzu */
/** Kayanin on yuzleri, sutun sutun: [{ a, b, x, ust, alttaki }]. b: yuzun karosu; x, ust: orta sutunu ve ust kenari (px). */
function onYuzler(kat, { karolar: kr, acik, yuzBoy }) {
  const yuzler = [], en = kat.W * K;
  for (let a = 1; a < kat.W - 1; a++) for (let b = 2; b < kat.H - 1; b++) {
    if (kr[b][a] || !kr[b + 1][a] || kr[b - 1][a]) continue;
    const x = a * K + K / 2;
    let alt = b * K;                                       // yuzun ayagi: ilk acik piksel
    while (alt < (b + 2) * K && !acik[alt * en + x]) alt++;
    const boy = yuzBoy[(alt - 2) * en + x];
    if (boy) yuzler.push({ a, b, x, ust: alt - boy, alttaki: kr[b + 1][a] });
  }
  return yuzler;
}

/** Duvar susleri: sarmasik, kok, sarkit, mantar, kristal; duz (tahta) duvarda yalniz orumcek agi. */
function duvarSusleri(kat, elle, resim) {
  const { koseler: g } = resim, out = [];
  const yuzler = onYuzler(kat, resim).filter((y) => !catlakYani(elle, y));
  const kristaller = elle.duvarKristali.map(([x, y]) => {
    const uzak = (q) => Math.hypot(q.a + 0.5 - x, q.b - y);
    return yuzler.reduce((e, q) => (uzak(q) < uzak(e) ? q : e));
  });
  for (const q of kristaller) out.push([C.duvarKristali(), q.x, q.ust + 16]);
  const kristalYani = ({ a, b }) => kristaller.some((q) => Math.abs(q.a - a) < 2 && Math.abs(q.b - b) < 2);

  const son = {};                                          // satirin son suslenen sutunu: susler ust uste binmesin
  for (const yuz of yuzler) {
    const { a, b, x, ust } = yuz;
    if (kristalYani(yuz) || son[b] > a - 1.6 || son[b - 1] > a - 1.2 || son[b + 1] > a - 1.2) continue;
    const sus = g.duz[b + 1][a] ? tahtaDuvarSusu(yuz) : duvarSusu(kat, elle, yuz, g);
    if (!sus) continue;
    const [cizim, dy] = sus;
    out.push([cizim, x + Math.round((hash(a, b, 503) - 0.5) * 8), ust + dy]);
    son[b] = a;
  }
  return out;
}

/** Catlagin cevresi bos kalir: yarigin ustune sarmasik inmesin. */
const catlakYani = (elle, { a, b }) => elle.nesneler.some(([ad, x, y]) => ad === 'catlak' && Math.abs(a + 0.5 - x) < 2.4 && Math.abs(b + 1 - y) < 3);

const tahtaDuvarSusu = ({ a, b }) => (hash(a, b, 501) < 0.12 ? [C.ag(a, 26, 20), 12] : null);

/** Kaya yuzune ne gelir: [cizim, ust kenardan px] ya da null. Yosunun ustunde sarmasik daha sik. */
function duvarSusu(kat, elle, { a, b, alttaki }, g) {
  const r = hash(a, b, 501), sarmasik = kume(a, b, 9, 502);
  const yosun = [0, 1, 2, 3].some((j) => g.yosun[Math.min(kat.H, b + j)][a]) ? 0.22 : 0;
  const suda = alttaki === KARO.SU, bosta = alttaki === KARO.UCURUM;
  if (sarmasik + yosun > 0.62 && r < 0.74) {
    const boy = 16 + Math.round(hash(a, b, 504) * (suda || bosta ? 30 : 20));   // suyun ve ucurumun ustune daha uzun sarkar
    return [C.sarmasik(a * 7 + b, boy, 18 + Math.round(hash(a, b, 505) * 14)), 2];
  }
  if (r < 0.1) return [C.kok(a + b, 14 + Math.round(hash(a, b, 506) * 12)), 0];
  if (r < 0.26) return [C.sarkit(a * 3 + b), 0];
  if (r < 0.37 && !bosta) {
    const isikli = (elle.isikliDuvar && a > elle.isikliDuvar) || kume(a, b, 14, 507) > 0.7;
    return [C.duvarMantari(a + b, isikli ? 'isik' : 'boz'), 14 + Math.round(hash(a, b, 508) * 12)];
  }
  return r < 0.4 ? [C.duvarKristali(), 16] : null;
}

/* ------------------------------------------------------------------------ zemin */
/** Kopru ve basamagin ustunde mi? Oraya moloz da islenmez: tahtanin ustunde durmus gibi olurdu. */
function gecitte(kat, x, y) {
  return kat.kopru.some((p) => icinde([p.x - 0.5, p.y - 0.5, p.x + p.en + 0.5, p.y + p.boy + 0.5], x, y))
    || kat.merdiven.some(([a, b, en]) => icinde([a - en / 2, b - 4, a + en / 2, b + 0.3], x, y));
}

/** Yol noktalari: cevresine kati sus serpilmeyen kutular [x0, y0, x1, y1] (karo). */
function gecitKutulari(kat, elle) {
  const nokta = ({ x, y, alan: [en, boy] = [0, 0] }) => [x, y, x + en, y + boy];
  return [
    ...kat.kopru.map((p) => [p.x, p.y, p.x + p.en, p.y + p.boy]),
    ...kat.merdiven.map(([x, y, en]) => [x - en / 2, y - 4, x + en / 2, y]),
    ...kat.tas.map(([x, y]) => [x - 1, y - 1, x + 1, y + 1]),
    ...[...elle.girisler, ...elle.gecitler].map(nokta),
  ];
}
const kutuyaUzaklik = ([x0, y0, x1, y1], x, y) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));

/** En yakin kayanin uzakligi (karo, kare halka); 4'ten uzaksa 5. */
function kayaUzakligi(kr, a, b) {
  for (let d = 1; d <= 4; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) === d && !kr[b + j]?.[a + i]) return d;
  }
  return 5;
}

/**
 * Zemin susleri: duvar diplerinde sik, acikta obek obek dikit; yosunda egrelti; camurda mantar; her yerde moloz.
 * Dikitler alana nesne olarak girer, kalani islenecekler listesi olarak doner.
 */
function zeminSusleri(kat, elle, { karolar: kr, koseler: g }, alan, kaynaklar) {
  const out = [], gecitler = gecitKutulari(kat, elle);
  const konanlar = [...elle.nesneler, ...elle.kaynaklar, ...kaynaklar].map(([, x, y]) => [x, y]);
  const yolda = (x, y) => gecitler.some((k) => kutuyaUzaklik(k, x, y) < GECIT_PAYI);
  const suBirikintisi = (x, y) => kat.birikinti.some(([p, q, rx, ry]) => ((x - p) / (rx + 0.9)) ** 2 + ((y - 0.3 - q) / (ry + 0.9)) ** 2 < 1);

  for (let b = 4; b < kat.H - 3; b++) for (let a = 3; a < kat.W - 3; a++) {
    if (kr[b][a] !== KARO.ZEMIN || alan.dolu[alan.no(a, b)]) continue;
    const x = a + 0.5 + (hash(a, b, 511) - 0.5) * 0.5, y = b + 0.75 + hash(a, b, 512) * 0.2;
    if (suBirikintisi(x, y) || gecitte(kat, x, y)) continue;
    const r = hash(a, b, 513), secim = hash(a, b, 514), isle = (cizim) => out.push([cizim, x * K, y * K]);

    if (g.duz[b][a]) { if (r < 0.02) isle(C.moloz(a)); continue; }          // tahta zemin
    if (g.yosun[b][a] && r < 0.1) { isle(secim < 0.86 ? C.egrelti(a + b * 3) : C.minikMantar(a + b)); continue; }
    if (g.camur[b][a] && r < 0.02) { isle(C.minikMantar(a + b)); continue; }
    if (elle.bosYol && icinde(elle.bosYol, x, y)) continue;
    if (g.camur[b][a] || yolda(x, y) || konanlar.some(([p, q]) => Math.hypot(p - x, q - y) < NESNE_PAYI)) {
      if (r < 0.012) isle(C.moloz(a + b));
      continue;
    }

    const duvara = kayaUzakligi(kr, a, b), dikit = dikitSec(r, secim, duvara, kume(a, b, 11, 516), 1 + Math.floor(hash(a, b, 515) * 4));
    if (dikit) { if (!seyrekte(elle, a, b)) alan.serp(dikit, dikit.startsWith('obek') ? a + 0.5 : x, y); continue; }
    if (r > 0.991 - (duvara <= 2 ? 0.022 : 0)) isle(C.moloz(a + b));
    else if (duvara <= 3 && r > 0.93 && r < 0.94) isle(C.minikMantar(a + b));
  }
  return out;
}

const icinde = ([x0, y0, x1, y1], x, y) => x > x0 && x < x1 && y > y0 && y < y1;

/** Kareye dusen dikitin adi ya da ''. Duvar dibinde cogu kucuk, acikta kumelerde cogu buyuk. */
function dikitSec(r, secim, duvara, obekGurultusu, cesit) {
  const adlar = (...sinirlar) => sinirlar.find(([ust]) => secim < ust)[1] + cesit;
  if (duvara <= 2 && r < 0.03 + (obekGurultusu > 0.5 ? 0.17 : 0)) return adlar([0.5, 'dikit_k'], [0.82, 'dikit_o'], [0.92, 'obek'], [1, 'dikit_b']);
  if (duvara > 2 && obekGurultusu > 0.67 && r < 0.12) return adlar([0.4, 'dikit_o'], [0.7, 'dikit_b'], [1, 'obek']);
  return '';
}

/** Seyreltilen yerde bu kare atlaniyor mu? */
const seyrekte = (elle, a, b) => elle.seyrek.some(([x, y, rx, ry, oran]) => ((a - x) / rx) ** 2 + ((b - y) / ry) ** 2 < 1 && hash(a, b, 517) < oran);
