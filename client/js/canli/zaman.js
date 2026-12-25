/**
 * client/js/canli/zaman.js
 * ---------------------------------------------------------------------------
 * Canli dunyanin zaman ve dogum cekirdegi. DOM'suz; node testleri sahte saatle
 * surer.
 *
 *  - zamanla : kare hizindan bagimsiz dogum (gecen sure kadar telafi, en cok
 *              TELAFI_SN). Gizli panel / arka sekme saniyede birkac kare cizer;
 *              telafi sinirli oldugu icin patlama olmaz.
 *  - Havuz   : tavanli parcacik listesi; dizi yeniden kullanilir.
 *  - gorusKutusu : kamera + pay; yalniz bu kutuda dogum olur.
 *  - tohumluRng  : her sistemin kendi belirli rastgele akisi.
 * ---------------------------------------------------------------------------
 */

/** Bir kareden sonra en cok bu kadar saniyelik dogum telafi edilir. */
export const TELAFI_SN = 2;
/** Gorus alani etrafinda dogum payi (px). */
export const PAY = 48;

/** Her canli turunun ekranda ayni anda en cok kac tanesi olabilecegi. */
export const TAVAN = {
  dalgacik: 30, suIzi: 16, akinti: 40, isilti: 12, balik: 8, ordek: 3, kurbaga: 6,
  serce: 16, kelebek: 24, yusufcuk: 8, yaprak: 24, tohum: 12, duman: 18, bulut: 8,
  ates: 26, toz: 40, iz: 140, otParca: 30, ari: 14, ugur: 6, cekirge: 10,
  yarasa: 12,
};

/**
 * Her `aralik` saniyede bir `fn(tDogum)` cagirir; kacirilan dogumlari telafi
 * eder (en cok TELAFI_SN geriye). `saat[anahtar]` son dogum zamanidir.
 * Cagri sayisini dondurur.
 */
export function zamanla(saat, anahtar, aralik, tSn, fn) {
  if (saat[anahtar] === undefined) saat[anahtar] = tSn - TELAFI_SN;
  else if (saat[anahtar] < tSn - TELAFI_SN) saat[anahtar] = tSn - TELAFI_SN;
  let n = 0;
  while (tSn - saat[anahtar] >= aralik - 1e-9) {
    saat[anahtar] += aralik;
    fn(saat[anahtar]);
    n++;
  }
  return n;
}

/** Tavanli parcacik listesi. `p.t0` ve `p.omur` (sn) alanlari gerekir. */
export class Havuz {
  constructor(tavan) {
    this.tavan = tavan;
    this.dizi = [];
  }

  /** Dogum aninda omru bitmis olanlari atar; yer yoksa false. */
  ekle(p) {
    this._at(p.t0);
    if (this.dizi.length >= this.tavan) return false;
    this.dizi.push(p);
    return true;
  }

  /** tSn aninda omru bitmis olanlari yerinde atar (sira korunur). */
  temizle(tSn) { this._at(tSn); }

  _at(t) {
    const d = this.dizi;
    let yaz = 0;
    for (let i = 0; i < d.length; i++) {
      const q = d[i];
      if (t - q.t0 >= q.omur) continue;
      if (yaz !== i) d[yaz] = q;
      yaz++;
    }
    d.length = yaz;
  }
}

/** Kamera + pay -> dunya kutusu (hedefe yazar; kare basina nesne uretme). */
export function gorusKutusu(kam, pay, hedef = {}) {
  hedef.x0 = kam.x - pay;
  hedef.y0 = kam.y - pay;
  hedef.x1 = kam.x + kam.w + pay;
  hedef.y1 = kam.y + kam.h + pay;
  return hedef;
}

export const kutuda = (k, x, y) => x >= k.x0 && x <= k.x1 && y >= k.y0 && y <= k.y1;

/** mulberry32: tohumdan belirli, [0,1) akisi. */
export function tohumluRng(tohum) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const aralik = (rng, a, b) => a + rng() * (b - a);
export const sec = (rng, dizi) => dizi[Math.floor(rng() * dizi.length)];
