/**
 * client/js/render/yuzSayfasi.js
 * ---------------------------------------------------------------------------
 * YUZ SAYFASI - gece/hava isiginda sprite yuzlerinin hazirlandigi ortak sayfalar
 * (renderer._drawLitFaces kullanir).
 *
 * NEDEN: her yuz kucuk bir hazirlik tuvalinden gecer. Tek tuval varken sira
 * "ciz, hemen oradan kopyala, sil, ciz, kopyala..." idi. Az once DEGISMIS bir
 * tuvali kaynak yapmak tarayiciya o ana kadarki butun cizimi bitirtir: cagri
 * basina 300-400 us, karede ~480 kere; gece ve kotu havada FPS 300'den 5'e
 * dusuyordu. Degismemis kaynaktan kopya ~4 us.
 *
 * Burada karenin BUTUN nesneleri once yan yana bu sayfalara cizilir, sonra
 * sayfadan TOPLUCA kopyalanir: pahali okuma nesne basina degil, karede birkac kere.
 *
 * KURAL: once butun cizimler, sonra butun kopyalar. Araya "ciz-kopyala"
 * karistirmak eski yavasligi geri getirir (tests/yuz-hizi.test.mjs sayar).
 *
 *   sil  her nesnenin silueti (kendi pikselleri)
 *   yuz  ayni hucrede nesnenin tasiyacagi karanlik: ayaginin onundeki zemin seridi & siluet
 * ---------------------------------------------------------------------------
 */

export class YuzSayfasi {
  /** Sayfanin eni ve boyunun buyume basamagi (px). Sayfa isleri BUTUN tuvali boyar: boy
   *  gerektigi kadar tutulur (1080p ormaninda ~350 satir; 1024 satir ekran kartini bosuna yoruyordu). */
  static EN = 1024;
  static BASAMAK = 64;

  constructor() {
    const tuval = () => { const cv = document.createElement('canvas'); return { cv, g: cv.getContext('2d') }; };
    this.sil = tuval();
    this.yuz = tuval();
    this.en = this.boy = 0;
  }

  /**
   * Parcalara ({ w, h }) yan yana yer verir (p.x, p.y yazilir) ve sayfalari temizler.
   * Sigmayan karede sayfa buyur - cizime baslamadan once, yoksa cizilenler silinirdi.
   */
  yerlestir(parcalar) {
    const onceki = this.dolu ?? 0;
    const en = parcalar.reduce((a, p) => Math.max(a, p.w), Math.max(this.en, YuzSayfasi.EN));
    let x = 0, y = 0, raf = 0;
    // Boyu yakin olanlar yan yana: cicegin hucresi agacin rafinda bos yer birakmasin (444 satir -> ~200)
    for (const p of parcalar.slice().sort((a, b) => b.h - a.h)) {
      if (x + p.w > en) { x = 0; y += raf; raf = 0; }
      p.x = x; p.y = y;
      x += p.w;
      raf = Math.max(raf, p.h);
    }
    this.dolu = y + raf;                          // kullanilan satir sayisi
    const buyu = en > this.en || this.dolu > this.boy;
    if (buyu) { this.en = en; this.boy = Math.max(this.boy, Math.ceil(this.dolu / YuzSayfasi.BASAMAK) * YuzSayfasi.BASAMAK); }
    for (const { cv, g } of [this.sil, this.yuz]) {
      if (buyu) { cv.width = this.en; cv.height = this.boy; }        // olcu degisince tuval zaten bosalir
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.imageSmoothingEnabled = false;
      if (!buyu) g.clearRect(0, 0, this.en, Math.max(onceki, this.dolu));
    }
  }
}

/**
 * Cizim sirali parcalari KATLARA boler: bir kattaki kutular birbirine degmez, bir parca
 * altinda kalan her parcadan daha ust kattadir. Kat icinde sira onemsizdir; ekran karti
 * ayni kipteki cizimleri topluca isler (parca basina kip degistirmek onu durduruyordu).
 */
export function katlar(parcalar) {
  const sonuc = [];
  parcalar.forEach((p, i) => {
    let k = 0;
    for (let j = 0; j < i; j++) {
      const q = parcalar[j];
      if (q.kat >= k && q.dx < p.dx + p.w && p.dx < q.dx + q.w && q.dy < p.dy + p.h && p.dy < q.dy + q.h) k = q.kat + 1;
    }
    p.kat = k;
    (sonuc[k] ||= []).push(p);
  });
  return sonuc;
}
