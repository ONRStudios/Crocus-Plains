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
 * Burada karenin BUTUN nesneleri once bu sayfalara cizilir, sonra sayfadan
 * TOPLUCA kopyalanir: pahali okuma nesne basina degil, karede birkac kere.
 *
 * KURAL: once butun cizimler, sonra butun kopyalar. Araya "ciz-kopyala"
 * karistirmak eski yavasligi geri getirir (tests/yuz-hizi.test.mjs sayar).
 *
 * BANTLAR: nesneler sayfada EKRANDAKI yerlerinde durur, birbirine degmeyenler
 * (bir kat, bkz. katlar) ayni yatay bantta. Bant isik maskesine TEK kopyayla
 * doner. Eskiden her nesne kendi hucresindeydi ve tek tek kopyalaniyordu:
 * karede ~170 kopya. Ekran karti cizim BASINA da odeme yapar - o kopyalar gece
 * kasabada karenin dortte birini yiyordu.
 *
 *   sil  her nesnenin silueti (kendi pikselleri)
 *   yuz  ayni yerde nesnenin tasiyacagi karanlik: ayaginin onundeki zemin seridi & siluet
 * ---------------------------------------------------------------------------
 */

export class YuzSayfasi {
  /** Sayfa boyunun buyume basamagi (px): boy her karede degisip tuval yeniden kurulmasin. Sayfa isleri
   *  BUTUN tuvali boyar: boy gerektigi kadar tutulur, fazlasi ekran kartini bosuna yorar. */
  static BASAMAK = 64;

  constructor() {
    const tuval = () => { const cv = document.createElement('canvas'); return { cv, g: cv.getContext('2d') }; };
    this.sil = tuval();
    this.yuz = tuval();
    this.en = this.boy = 0;
  }

  /**
   * Bantlari (her biri birbirine degmeyen { dx, dy, w, h } parcalari) sayfaya ust uste yerlestirir ve
   * sayfalari temizler. Parca EKRANDAKI yerinde durur: p.x = p.dx, p.y = bandin sayfadaki ustu +
   * (p.dy - bandin ekrandaki ustu). Bant parcalarinin TAM kutusu kadardir: ekrandan tasan parca da
   * komsu banda girmez. Sigmayan karede sayfa buyur - cizime baslamadan once, yoksa cizilenler silinirdi.
   * @param W, H  isik maskesinin olcusu
   * @returns bant basina { sy, x, y, w, h }: sayfada (x, sy)'den maskede (x, y)'ye w x h kopya
   *          (bandin maskeye dusen parcasi; ekran disinda kalan bantta w ya da h 0)
   */
  yerlestir(bantlar, W, H) {
    const onceki = this.dolu ?? 0, kopyalar = [];
    let sy = 0;
    for (const bant of bantlar) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of bant) {
        x0 = Math.min(x0, p.dx); y0 = Math.min(y0, p.dy);
        x1 = Math.max(x1, p.dx + p.w); y1 = Math.max(y1, p.dy + p.h);
      }
      if (!bant.length) { kopyalar.push({ sy, x: 0, y: 0, w: 0, h: 0 }); continue; }
      for (const p of bant) { p.x = p.dx; p.y = sy + p.dy - y0; }
      const kx0 = Math.max(0, x0), ky0 = Math.max(0, y0);
      kopyalar.push({ sy: sy + ky0 - y0, x: kx0, y: ky0, w: Math.max(0, Math.min(W, x1) - kx0), h: Math.max(0, Math.min(H, y1) - ky0) });
      sy += y1 - y0;
    }
    this.dolu = sy;                               // kullanilan satir sayisi
    const buyu = W > this.en || this.dolu > this.boy;
    if (buyu) { this.en = Math.max(this.en, W); this.boy = Math.max(this.boy, Math.ceil(this.dolu / YuzSayfasi.BASAMAK) * YuzSayfasi.BASAMAK); }
    for (const { cv, g } of [this.sil, this.yuz]) {
      if (buyu) { cv.width = this.en; cv.height = this.boy; }        // olcu degisince tuval zaten bosalir
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.imageSmoothingEnabled = false;
      if (!buyu) g.clearRect(0, 0, this.en, Math.max(onceki, this.dolu));
    }
    return kopyalar;
  }
}

/**
 * Cizim sirali parcalari KATLARA boler: bir kattaki kutular birbirine degmez, bir parca
 * altinda kalan her parcadan daha ust kattadir. Kat icinde sira onemsizdir: kat sayfada
 * tek bant olur ve maskeye tek kopyayla doner (YuzSayfasi.yerlestir).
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
