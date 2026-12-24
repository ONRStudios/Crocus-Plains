/**
 * client/js/canli/izgara.js
 * ---------------------------------------------------------------------------
 * BUYUK HARITADA CANLILAR - kare isi harita boyuyla artmasin, canlilar da
 * haritanin her yerinde yasasin.
 *
 *  - buyukHarita : eni ya da boyu HUCRE px'i asan harita. Asmayan haritada
 *                  (bugunku kasaba) butun canlilar her karede ilerler, secim ve
 *                  tavan harita basinadir; asanda secim hucre basina, tavan
 *                  EKRAN basinadir ve yalniz goruse yakin olanlar ilerler.
 *  - hucrelereBol: secimin yapildigi HUCRE x HUCRE px'lik parcalar.
 *  - KaynakIzgara: duran kaynaklar (cicek, saz, agac, baca, isilti noktasi).
 *  - Kumeler     : durumu ya da genis yeri olan canlilar (kus alani, balik
 *                  elipsi, nilufer obegi, bir arinin cicekleri): bu karede
 *                  uyanik olanlar ve yeni uyananlar.
 *  - Kadro       : ekranda ayni anda en cok `tavan` canli.
 *
 * Kare basina dizi/nesne uretilmez: listeler kalicidir, yerinde yazilir.
 * ---------------------------------------------------------------------------
 */
import { kutuda } from './zaman.js';

/** Secim hucresi ve "buyuk harita" siniri (px). */
export const HUCRE = 1024;
/** Kume goruse bu kadar (px) yaklasinca uyanir: ekrana girdiginde coktan uyaniktir. */
const UYANMA_PAY = 48;
/** Ekranin ortasinda sira bekleyen canli bu surede (sn) belirir. */
const BELIRME_SN = 0.6;

export const buyukHarita = (map) => map?.pixelWidth > HUCRE || map?.pixelHeight > HUCRE;

/**
 * { x, y } kayitlarini HUCRE px'lik parcalara boler; her parcada ve parcalar
 * arasinda ilk sira korunur. Buyuk olmayan harita tek parcadir.
 */
export function hucrelereBol(kayitlar, map) {
  if (!kayitlar.length) return [];
  if (!buyukHarita(map)) return [kayitlar];
  const g = new Map();
  for (const k of kayitlar) {
    const a = `${Math.floor(k.x / HUCRE)},${Math.floor(k.y / HUCRE)}`;
    let l = g.get(a);
    if (!l) g.set(a, (l = []));
    l.push(k);
  }
  return [...g.values()];
}

/* ==========================================================================
 * KAYNAK IZGARASI - duran { x, y } kaynaklarindan kutuya dusenler. Sonuc hep
 * verilen dizinin sirasindadir (rastgele secim ve cizim sirasi izgaraya bagli
 * olmaz). Kutunun degdigi hucreler degismedikce ayni yakin liste taranir.
 * ========================================================================== */
export class KaynakIzgara {
  constructor(kaynaklar, hucrePx = 512) {
    this.kaynaklar = kaynaklar;
    this.hucrePx = hucrePx;
    /** Map<cy * en + cx, kaynak indeksleri>; dolu hucrelerin siniri. */
    this._hucreler = new Map();
    this._x0 = Infinity; this._y0 = Infinity; this._x1 = -Infinity; this._y1 = -Infinity;
    for (const k of kaynaklar) {
      const cx = Math.floor(k.x / hucrePx), cy = Math.floor(k.y / hucrePx);
      if (cx < this._x0) this._x0 = cx;
      if (cx > this._x1) this._x1 = cx;
      if (cy < this._y0) this._y0 = cy;
      if (cy > this._y1) this._y1 = cy;
    }
    this._en = this._x1 - this._x0 + 1;
    for (let i = 0; i < kaynaklar.length; i++) {
      const a = this._anahtar(Math.floor(kaynaklar[i].x / hucrePx), Math.floor(kaynaklar[i].y / hucrePx));
      let l = this._hucreler.get(a);
      if (!l) this._hucreler.set(a, (l = []));
      l.push(i);
    }
    /** Son sorulan hucre araligi ve oradaki kaynaklarin indeksleri (artan). */
    this._ax0 = NaN; this._ay0 = NaN; this._ax1 = NaN; this._ay1 = NaN;
    this._yakin = [];
  }

  _anahtar(cx, cy) { return (cy - this._y0) * this._en + cx - this._x0; }

  _yakinlar(kutu) {
    const h = this.hucrePx, Y = this._yakin;
    const x0 = Math.max(this._x0, Math.floor(kutu.x0 / h)), x1 = Math.min(this._x1, Math.floor(kutu.x1 / h));
    const y0 = Math.max(this._y0, Math.floor(kutu.y0 / h)), y1 = Math.min(this._y1, Math.floor(kutu.y1 / h));
    if (x0 === this._ax0 && y0 === this._ay0 && x1 === this._ax1 && y1 === this._ay1) return Y;
    this._ax0 = x0; this._ay0 = y0; this._ax1 = x1; this._ay1 = y1;
    Y.length = 0;
    let dolu = 0;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const l = this._hucreler.get(this._anahtar(cx, cy));
        if (!l) continue;
        dolu++;
        for (let i = 0; i < l.length; i++) Y.push(l[i]);
      }
    }
    if (dolu > 1) Y.sort((a, b) => a - b);
    return Y;
  }

  /** Kutudaki her kaynak icin fn(kaynak). */
  gez(kutu, fn) {
    const Y = this._yakinlar(kutu), K = this.kaynaklar;
    for (let i = 0; i < Y.length; i++) {
      const k = K[Y[i]];
      if (kutuda(kutu, k.x, k.y)) fn(k);
    }
  }

  /** Kutudaki kaynak sayisi. */
  say(kutu) {
    const Y = this._yakinlar(kutu), K = this.kaynaklar;
    let n = 0;
    for (let i = 0; i < Y.length; i++) if (kutuda(kutu, K[Y[i]].x, K[Y[i]].y)) n++;
    return n;
  }

  /** Kutudaki `sira`. kaynak (0'dan); yoksa null. */
  bul(kutu, sira) {
    const Y = this._yakinlar(kutu), K = this.kaynaklar;
    for (let i = 0; i < Y.length; i++) {
      const k = K[Y[i]];
      if (kutuda(kutu, k.x, k.y) && sira-- === 0) return k;
    }
    return null;
  }
}

/* ==========================================================================
 * KUMELER - birlikte uyuyup uyanan canlilar. Kume = { x0, y0, x1, y1, ... }:
 * canlilarinin gezebildigi yer (dunya px); `x`, `y`, `uyandi` alanlarini bu
 * sinif yazar.
 *
 * Buyuk haritada kume goruse UYANMA_PAY'dan uzaksa UYUR: hic is yapmaz.
 * `uyandi` gecen adimda uyuyan (ya da ilk kez gorulen) kumede bir adimligina
 * true olur; sistem durumunu o an bastan kurar. Uyurken biriken olaylar
 * oynatilmaz: ne dogum patlamasi ne uzun sicrama. Buyuk olmayan haritada
 * kumeler hic uyumaz.
 * ========================================================================== */
export class Kumeler {
  constructor(kumeler, map) {
    this.buyuk = buyukHarita(map);
    /** Bu adimda uyanik kumeler (kalici dizi, kurulus sirasinda). */
    this.yakin = this.buyuk ? [] : kumeler;
    this._tur = 0;
    this._yariEn = 0; this._yariBoy = 0;
    for (const k of kumeler) {
      k.x = (k.x0 + k.x1) / 2;
      k.y = (k.y0 + k.y1) / 2;
      k.uyandi = false;
      k._tur = -1;
      this._yariEn = Math.max(this._yariEn, (k.x1 - k.x0) / 2);
      this._yariBoy = Math.max(this._yariBoy, (k.y1 - k.y0) / 2);
    }
    this._izgara = this.buyuk ? new KaynakIzgara(kumeler) : null;
    this._kutu = { x0: 0, y0: 0, x1: 0, y1: 0 };        // merkez aranan kutu: gorus + en buyuk kumenin yarisi
    this._gorus = null;
    this._ekle = (k) => {
      const g = this._gorus, p = UYANMA_PAY;
      if (k.x1 >= g.x0 - p && k.x0 <= g.x1 + p && k.y1 >= g.y0 - p && k.y0 <= g.y1 + p) this.yakin.push(k);
    };
  }

  /** Adim basina BIR kez: uyanik kumeleri bulur ve dondurur. */
  guncelle(gorus) {
    const tur = ++this._tur, Y = this.yakin;
    if (this.buyuk) {
      const q = this._kutu, dx = this._yariEn + UYANMA_PAY, dy = this._yariBoy + UYANMA_PAY;
      q.x0 = gorus.x0 - dx; q.y0 = gorus.y0 - dy; q.x1 = gorus.x1 + dx; q.y1 = gorus.y1 + dy;
      Y.length = 0;
      this._gorus = gorus;
      this._izgara.gez(q, this._ekle);
    }
    for (let i = 0; i < Y.length; i++) {
      Y[i].uyandi = Y[i]._tur !== tur - 1;
      Y[i]._tur = tur;
    }
    return Y;
  }
}

/* ==========================================================================
 * KADRO - ekrandaki sayi tavani. Her karede `basla`, gorunen her canli icin
 * `aday`, sonra `sec`: en cok `tavan` tanesi (aday sirasiyla). Yer alan canli
 * gorusten cikana dek yerini korur: kamera bir hucre sinirini gecerken ya da
 * yeni bir canli goruse girerken cizilenler degismez. Ekranin ortasinda sira
 * beklemis canli yer acilinca birden degil, `guc` ile yavasca belirir.
 * ========================================================================== */
export class Kadro {
  constructor(tavan, uyeler) {
    this.tavan = tavan;
    this._dizi = [];
    this._tur = 0;
    for (const k of uyeler) { k.kadroda = false; k.kadroTur = -1; k.kadroT0 = -Infinity; }
  }

  basla() {
    this._dizi.length = 0;
    this._tur++;
  }

  aday(k) {
    if (k.kadroTur !== this._tur - 1) { k.kadroda = false; k.kadroT0 = -Infinity; }   // gorusten cikmisti
    else if (!k.kadroda) k.kadroT0 = Infinity;                                        // gecen karede sira bekledi
    k.kadroTur = this._tur;
    this._dizi.push(k);
  }

  /** Bu karede cizilecekler (kalici dizi, sonraki `basla`ya dek gecerli). */
  sec(tSn) {
    const D = this._dizi;
    let sayi = 0, yaz = 0;
    for (let i = 0; i < D.length; i++) if (D[i].kadroda) sayi++;
    for (let i = 0; i < D.length; i++) {
      const k = D[i];
      if (!k.kadroda) {
        if (sayi >= this.tavan) continue;
        k.kadroda = true;
        if (k.kadroT0 === Infinity) k.kadroT0 = tSn;
        sayi++;
      }
      D[yaz++] = k;
    }
    D.length = yaz;
    return D;
  }

  /** Belirme gucu 0..1: cizim alfasinin carpani (sira beklememis canlida hep 1). */
  guc(k, tSn) {
    const g = (tSn - k.kadroT0) / BELIRME_SN;
    return g >= 1 ? 1 : g > 0 ? g : 0;
  }
}
