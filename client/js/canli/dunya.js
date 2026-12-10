/**
 * client/js/canli/dunya.js
 * ---------------------------------------------------------------------------
 * CANLI DUNYA - sahne basina bir orkestra. Sistemleri sabit sirayla surer ve
 * her karede cizim listelerini doldurur; renderer listeleri dogru yerde cizer.
 *
 *   Parca    = { ad, kare, x, y, ayna, alfa, sira }   (x, y capa noktasi, dunya
 *              px; ad shared/canliCizim.js tablosunda; sira y-siralama anahtari)
 *   Listeler = { suAlti, yer, sirali, hava, bulut, gece, delik } - kalici
 *              diziler, her adim basinda length = 0
 *   Sistem   = { adim(tSn, b), topla(L, tSn, b) } - once butun sistemler
 *              ilerler (biri digerine dogum yazabilir: ordek -> su izi), sonra
 *              hepsi toplar.
 *   KareBaglami b = { gorus: {x0,y0,x1,y1}, ortam: { disari, ambiyans },
 *              yuruyenler, agaclar }
 *
 * Canlilar yalniz bu istemcidedir: sunucuya bir sey gitmez, oyuncular arasinda
 * esitlenmez. Sistem i'nin rastgele akisi tohumluRng(tohum + i * 7919).
 * ---------------------------------------------------------------------------
 */
import { canliSekilleri } from '/shared/canliKatman.js';
import { zeminTablosu, suIzgarasi } from '/shared/zeminTuru.js';
import { PAY, gorusKutusu, tohumluRng } from './zaman.js';
import { Dalgaciklar, Isiltilar, Akintilar, Baliklar, Ordekler, Kurbagalar } from './su.js';

/** Renderer'in y-sirali cizim listesindeki tur. */
export const CANLI = 'canli';

export class CanliDunya {
  constructor({ map, nesneler = [], tohum = (Math.random() * 2 ** 32) >>> 0 }) {
    this.tohum = tohum;
    this.listeler = { suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] };

    const sekil = canliSekilleri(map);
    for (const u of sekil.uyarilar) console.warn(u);
    const su = suIzgarasi(map, zeminTablosu(map));
    const akis = (i) => tohumluRng(tohum + i * 7919);

    /* Sira = cizim sirasi (taslak): balik suyun dibinde, ustunde akinti,
     * dalgacik ve su izi, en ustte isilti; sonra siralanan ordek ve kurbaga. */
    const dalgalar = new Dalgaciklar({ map, su, rng: akis(2) });
    const suIzi = (x, y, tDogum, omur) => dalgalar.suIziEkle(x, y, tDogum, omur);
    this.sistemler = [
      new Baliklar({ baliklar: sekil.baliklar }),
      new Akintilar({ dereler: sekil.dereler, rng: akis(1) }),
      dalgalar,
      new Isiltilar({ map, su }),
      new Ordekler({ ordekYollari: sekil.ordekYollari, suIzi }),
      new Kurbagalar({ nesneler, suIzi, rng: akis(5) }),
    ];

    /** Kare baglami: kalici, her adimda yerinde guncellenir. */
    this._b = { gorus: { x0: 0, y0: 0, x1: 0, y1: 0 }, ortam: null, yuruyenler: [], agaclar: null };
  }

  /**
   * Bir kare: listeleri bosaltir, gorus kutusunu (kamera + PAY) kurar, once
   * butun sistemleri ilerletir, sonra toplatir.
   */
  adim(tSn, kam, ortam, yuruyenKaynak = [], agaclar = []) {
    const L = this.listeler;
    L.suAlti.length = 0; L.yer.length = 0; L.sirali.length = 0;
    L.hava.length = 0; L.bulut.length = 0; L.gece.length = 0; L.delik.length = 0;

    const b = this._b;
    gorusKutusu(kam, PAY, b.gorus);
    b.ortam = ortam;
    b.agaclar = agaclar;
    b.yuruyenler.length = 0;              // yuruyenKaynak henuz okunmuyor: yuruyen yok

    const S = this.sistemler;
    for (let i = 0; i < S.length; i++) S[i].adim(tSn, b);
    for (let i = 0; i < S.length; i++) S[i].topla(L, tSn, b);
  }

  /** Bir nesnenin canli kaynakli egilme karesi; egilmiyorsa -1. */
  egikKare(n, tSn) {
    return -1;
  }
}
