/**
 * client/js/render/onbellek.js
 * ---------------------------------------------------------------------------
 * ONBELLEK - bir kez uretilip her karede kullanilan resimler (birlesik karakter
 * sayfasi, isim etiketi). Tavani asinca en uzun suredir kullanilmayani atar:
 * oturum boyunca yuzlerce oyuncu gelip gecse de bellek buyumez.
 *
 * Tavan AYNI ANDA ekranda olabilecek cesitten buyuk olmali; kucuk kalirsa her
 * karede yeniden uretilir ve onbelleksiz halden yavas olur.
 * ---------------------------------------------------------------------------
 */
export class Onbellek {
  constructor(tavan) {
    this.tavan = tavan;
    this._m = new Map();      // eklenme sirasi = kullanilma sirasi (en yeni sonda)
  }

  /** Anahtarin degeri; yoksa `uret()` ile uretip saklar. null da saklanir (uretilemedi: yeniden deneme). */
  al(anahtar, uret) {
    const m = this._m;
    let v = m.get(anahtar);
    if (v !== undefined) { m.delete(anahtar); m.set(anahtar, v); return v; }
    v = uret();
    m.set(anahtar, v);
    if (m.size > this.tavan) m.delete(m.keys().next().value);
    return v;
  }

  bosalt() { this._m.clear(); }
}
