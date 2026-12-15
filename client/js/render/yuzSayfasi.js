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
 *   ek   ayni hucrede isiktan BAGIMSIZ karanlik: yon payi, tepe kararmasi, cati solmasi (yalniz alfa)
 *   yuz  ayni hucrede nesnenin tasiyacagi karanlik: zemin seridi & siluet, ustune ek
 * ---------------------------------------------------------------------------
 */
import { SURFACE } from '/shared/surface.js';

export class YuzSayfasi {
  /** Sayfanin eni ve boyunun buyume basamagi (px). Sayfa isleri BUTUN tuvali boyar: boy
   *  gerektigi kadar tutulur (1080p ormaninda ~350 satir; 1024 satir ekran kartini bosuna yoruyordu). */
  static EN = 1024;
  static BASAMAK = 64;

  constructor() {
    const tuval = () => { const cv = document.createElement('canvas'); return { cv, g: cv.getContext('2d') }; };
    this.sil = tuval();
    this.ek = tuval();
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
    for (const { cv, g } of [this.sil, this.ek, this.yuz]) {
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

/** Hazir resmin satirlari (her biri sprite boyunda). DIK = on + sol + sag yuz bir arada. */
export const HAZIR = { TAM: 0, EK: 1, DIK: 2, ISIK: 3, ON: 4, SOL: 5, SAG: 6 };
const HAZIR_SATIR = 7;
const hazirlar = new WeakMap();

/**
 * Yuzey maskeli sprite'in geceye hazir hali: alt alta HAZIR satirlari olan TEK tuval.
 * Bir kere kurulur; her karede sinif sinif 4-5 parca cizmek yerine buradan kopyalanir.
 * TAM spritin kendisi, EK isiktan bagimsiz karanlik (tepe kararmasi; cati icin solma),
 * otekiler o sinifin dolu lekesi.
 *
 * @param katman   assets.surfaceLayers sonucu (maskeli)
 * @param h        sprite'in boyu (px)
 * @param tepe     dik yuzlerin en ust satirindaki karanlik (0..1)
 * @param ustSolma cati bu kadar px yukarida tamamen karanlik
 */
export function hazirResim(katman, h, tepe, ustSolma) {
  let cv = hazirlar.get(katman);
  if (cv) return cv;
  const w = katman.w, n = Math.min(h, ustSolma);
  /** Alttan yukari artan karanlik: 64 basamakli seridin ayni degerleri (renderer._tepeKararmaSeridi). */
  const rampa = (y, boy) => 1 - (Math.floor((y + 0.5) * 64 / boy) + 0.5) / 64;
  const px = new Uint8ClampedArray(w * h * HAZIR_SATIR * 4);
  const yaz = (satir, i, a) => { px[(satir * w * h + i) * 4 + 3] = a * 255; };
  const SINIF = { [SURFACE.FRONT]: HAZIR.ON, [SURFACE.LEFT]: HAZIR.SOL, [SURFACE.RIGHT]: HAZIR.SAG };
  for (let i = 0; i < w * h; i++) {
    const c = katman.classes[i], y = Math.floor(i / w);
    if (c === SURFACE.EMIT) { yaz(HAZIR.ISIK, i, 1); continue; }
    if (c === SURFACE.TOP) { yaz(HAZIR.EK, i, y < h - n ? 1 : rampa(y - (h - n), n)); continue; }
    yaz(HAZIR.EK, i, tepe * rampa(y, h));
    yaz(HAZIR.DIK, i, 1);
    yaz(SINIF[c], i, 1);
  }
  cv = document.createElement('canvas');
  cv.width = w; cv.height = h * HAZIR_SATIR;
  const g = cv.getContext('2d');
  g.putImageData(new ImageData(px, w, h * HAZIR_SATIR), 0, 0);
  for (const im of katman.layers) if (im) g.drawImage(im, 0, 0, w, h, 0, 0, w, h);
  hazirlar.set(katman, cv);
  return cv;
}
