/**
 * client/js/render/haritaOnbellek.js
 * ---------------------------------------------------------------------------
 * SON DIS HARITA BELLEKTE KALIR.
 *
 * Buyuk bolgenin haritasini indirmek, cozmek ve cizime hazirlamak yavas bir
 * telefonda saniyeler alir. Oyuncu dukkandan hep ayni haritaya cikar: cozulmus
 * harita, karo setleri ve hazir nesne listeleri burada durur, ayni adres
 * yeniden istenince hemen verilir.
 *
 * - En cok BIR dis harita. Ic mekanlar kucuktur, tutulmaz.
 * - Ice girince pisirilmis chunk resimleri birakilir (telefon bellegi);
 *   donunce ekranda gorunenler yeniden pisirilir.
 * - Baglanti kopunca bosalir (main.js): sunucu yeni haritayla kalkmis olabilir.
 * ---------------------------------------------------------------------------
 */
export class HaritaOnbellek {
  /** @param yukle  (adres) => Promise<{ map, tilemap }> */
  constructor(yukle) {
    this._yukle = yukle;
    /** Son istenen dis harita: { adres, soz, harita } - harita, soz bitene kadar null. */
    this._dis = null;
  }

  /** @returns {Promise<{ map, tilemap }>} */
  async getir(adres, { indoor } = {}) {
    if (indoor) {
      this._dis?.harita?.tilemap.invalidate();
      return this._yukle(adres);
    }
    /* Soz saklanir: ayni harita inerken ikinci istek onu bekler. Bosaltilan ya da
     * yerine baskasi gecen kayit _dis'te degildir, gec bitmesi bir sey degistirmez. */
    const kayit = this._dis?.adres === adres ? this._dis : { adres, soz: this._yukle(adres), harita: null };
    this._dis = kayit;
    try {
      return kayit.harita = await kayit.soz;
    } catch (e) {
      if (this._dis === kayit) this._dis = null;
      throw e;
    }
  }

  bosalt() { this._dis = null; }
}
