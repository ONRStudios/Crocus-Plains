/**
 * client/js/ui/giris.js
 * ---------------------------------------------------------------------------
 * GIRIS EKRANININ HAREKETLI MANZARASI (gorsel yenileme 1. parca).
 *
 * Katmanlar ve parcalar tools/gen-giris.js'in yazdigi PNG'lerdir
 * (assets/sprites/ui/giris/). Bu dosya SEKIL CIZMEZ (kati kural 3): sadece
 * katmani ve parca atlasindaki dikdortgeni drawImage ile yerlestirir; kim
 * nerede duruyor hesabi girisHareket.js'te.
 *
 * Dongu SADECE giris ekrani acikken doner. main.js oyuna girince durdur(),
 * baglanti kopup giris geri gelince baslat() der. Iki kez baslat() tek
 * dongu birakir (tests/ui-gorsel.test.mjs 13-14).
 * ---------------------------------------------------------------------------
 */
import { GIRIS_W, GIRIS_H, olcekHesapla, sarmala, cicekKaresi, parcaKonumu, tohum } from './girisHareket.js';

const DIZIN = '/assets/sprites/ui/giris';
const KATMANLAR = ['gok', 'daglar', 'gol', 'tarla'];

/* Bulut: [ad, y, hiz carpani] - sola kayar. Kus: [x, y]. */
const BULUTLAR = [['bulut_0', 22, 1], ['bulut_1', 12, 0.6], ['bulut_2', 34, 0.8]];
const KUSLAR = [[90, 40], [104, 46], [98, 36]];
const PARILTI = 18;
const UCAN = Array.from({ length: 26 }, (_, i) => ({
  x0: tohum(i, 21) * GIRIS_W, y0: 20 + tohum(i, 22) * 140, v: 18 + tohum(i, 23) * 22,
  faz: tohum(i, 24) * 6, genlik: 6, tur: ['tac', 'tac', 'safran', 'yaprak'][Math.floor(tohum(i, 25) * 4)],
}));

const resimYukle = (src) => new Promise((ok, hata) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => hata(new Error(`yüklenemedi: ${src}`));
  im.src = src;
});

export class GirisSahnesi {
  /**
   * @param canvas  <canvas id="login-bg"> (320x180) - testte null
   * @param raf/caf requestAnimationFrame / cancelAnimationFrame (test sahtesini verir)
   */
  constructor(canvas, { raf = (f) => requestAnimationFrame(f), caf = (id) => cancelAnimationFrame(id) } = {}) {
    this.canvas = canvas;
    this._raf = raf;
    this._caf = caf;
    this._id = null;
    this._t0 = null;
    this._hazir = false;
    this._boyutla = this._boyutla.bind(this);
  }

  get calisiyor() { return this._id !== null; }

  /** PNG'leri ve parca haritasini yukler, tuvali ekrana gore olcekler. */
  async yukle() {
    const [harita, ...resimler] = await Promise.all([
      fetch(`${DIZIN}/parcalar.json`).then((r) => r.json()),
      ...KATMANLAR.map((k) => resimYukle(`${DIZIN}/${k}.png`)),
      resimYukle(`${DIZIN}/parcalar.png`),
    ]);
    this.harita = harita;
    this.katman = Object.fromEntries(KATMANLAR.map((k, i) => [k, resimler[i]]));
    this.atlas = resimler[KATMANLAR.length];
    this.cicekFaz = harita._cicekler.map(([x], i) => tohum(i, 13) * 6 + x * 0.05);
    this.g = this.canvas.getContext('2d');
    this.g.imageSmoothingEnabled = false;
    window.addEventListener('resize', this._boyutla);
    this._boyutla();
    this._hazir = true;
  }

  baslat() {
    if (this._id !== null) return;
    const kare = (simdi) => {
      if (this._t0 === null) this._t0 = simdi;
      if (this._hazir) this._ciz((simdi - this._t0) / 1000);
      this._id = this._raf(kare);
    };
    this._id = this._raf(kare);
  }

  durdur() {
    if (this._id === null) return;
    this._caf(this._id);
    this._id = null;
  }

  /** Tuval CSS'te tam sayi olcekle ekrani kaplar; tasan kenar ortadan kirpilir (style.css). */
  _boyutla() {
    const k = olcekHesapla(window.innerWidth, window.innerHeight);
    this.canvas.style.width = `${GIRIS_W * k}px`;
    this.canvas.style.height = `${GIRIS_H * k}px`;
  }

  _parca(ad, x, y) {
    const r = this.harita[ad];
    this.g.drawImage(this.atlas, r.x, r.y, r.w, r.h, x, y, r.w, r.h);
  }

  _ciz(t) {
    const g = this.g, h = this.harita, W = GIRIS_W;
    g.drawImage(this.katman.gok, 0, 0);
    for (const [ad, y, v] of BULUTLAR) this._parca(ad, Math.round(sarmala(W - t * 3 * v + y * 7, W + 60)) - 40, y);
    KUSLAR.forEach(([bx, by], i) => {
      const x = Math.round(sarmala(bx + t * 8, W + 20)) - 10;
      this._parca(`kus_${Math.floor(t * 4 + i) % 2}`, x - 1, by + Math.round(Math.sin(t * 2 + i) * 2) - 1);
    });
    g.drawImage(this.katman.daglar, 0, 0);
    g.drawImage(this.katman.gol, 0, 0);
    for (let k = 0; k < PARILTI; k++) {
      if (Math.sin(t * 1.6 + k * 1.7) < 0.2) continue;                  // yanip soner
      const y = h._ufuk + 2 + Math.floor(tohum(k, 31) * 22);
      const x = Math.round(sarmala(tohum(k, 32) * W + t * 4, W));
      const gunesYani = y < h._ufuk + 10 && Math.abs(x - h._gunesX) < 30;
      this._parca(gunesYani ? 'parilti_1' : 'parilti_0', x, y);
    }
    g.drawImage(this.katman.tarla, 0, 0);
    const ruzgar = Math.sin(t * 1.3);
    h._cicekler.forEach(([x, y, tur], i) => {
      const ad = `cigdem_${tur}_${cicekKaresi(t, this.cicekFaz[i], ruzgar)}`, r = h[ad];
      this._parca(ad, x - Math.floor(r.w / 2), y - r.h + 1);
    });
    for (const p of UCAN) {
      const { x, y } = parcaKonumu(p, t, W);
      const ad = p.tur === 'yaprak' ? `yaprak_${Math.sin(t * 3 + p.faz) > 0 ? 0 : 1}` : p.tur;
      this._parca(ad, x, y);
    }
  }
}
