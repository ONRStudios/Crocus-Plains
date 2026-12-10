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
 *              yuruyenler, agaclar } - yuruyenler: Yuruyenler kayitlari
 *              (yuruyen.js; renderer'in verdigi oyuncu + NPC konumlarindan)
 *
 * Canlilar yalniz bu istemcidedir: sunucuya bir sey gitmez, oyuncular arasinda
 * esitlenmez. Sistem i'nin rastgele akisi tohumluRng(tohum + i * 7919).
 * ---------------------------------------------------------------------------
 */
import { canliSekilleri } from '/shared/canliKatman.js';
import { zeminTablosu, suIzgarasi } from '/shared/zeminTuru.js';
import { PAY, gorusKutusu, tohumluRng } from './zaman.js';
import { Dalgaciklar, Isiltilar, Akintilar, Baliklar, Ordekler, Kurbagalar } from './su.js';
import { Serceler, Kelebekler, Yusufcuklar } from './kara.js';
import { Yapraklar, Tohumlar, Bulutlar, Dumanlar } from './hava.js';
import { AtesBocekleri } from './gece.js';
import { Yuruyenler } from './yuruyen.js';
import { YuruyusEfektleri } from './yuruyus.js';

/** Renderer'in y-sirali cizim listesindeki tur. */
export const CANLI = 'canli';

export class CanliDunya {
  constructor({ map, nesneler = [], tohum = (Math.random() * 2 ** 32) >>> 0 }) {
    this.tohum = tohum;
    this.listeler = { suAlti: [], yer: [], sirali: [], hava: [], bulut: [], gece: [], delik: [] };

    const sekil = canliSekilleri(map);
    for (const u of sekil.uyarilar) console.warn(u);
    const tablo = zeminTablosu(map);
    const su = suIzgarasi(map, tablo);
    const akis = (i) => tohumluRng(tohum + i * 7919);

    /* Sira = cizim sirasi (taslak): balik suyun dibinde, ustunde akinti,
     * dalgacik ve su izi, en ustte isilti; sonra siralanan ordek ve kurbaga.
     * Kara canlilari SONDA: yeni sistem eklemek eskilerin rastgele akisini
     * (indeksini) degistirmez. */
    const dalgalar = new Dalgaciklar({ map, su, rng: akis(2) });
    const suIzi = (x, y, tDogum, omur) => dalgalar.suIziEkle(x, y, tDogum, omur);
    /** Yuruyus efektleri: nesnelerin egik karesini de o bilir (egikKare). */
    this._yuruyus = new YuruyusEfektleri({ map, tablo, nesneler, rng: akis(14) });
    this.sistemler = [
      new Baliklar({ baliklar: sekil.baliklar }),
      new Akintilar({ dereler: sekil.dereler, rng: akis(1) }),
      dalgalar,
      new Isiltilar({ map, su }),
      new Ordekler({ ordekYollari: sekil.ordekYollari, suIzi }),
      new Kurbagalar({ nesneler, suIzi, rng: akis(5) }),
      new Serceler({ kusAlanlari: sekil.kusAlanlari, map, rng: akis(6) }),
      new Kelebekler({ nesneler }),
      new Yusufcuklar({ nesneler, rng: akis(8) }),
      // Hava canlilari en SONDA (ayni nedenle): bulut golgesi dunya alaninca sayili
      new Yapraklar({ nesneler, rng: akis(9) }),
      new Tohumlar({ nesneler, rng: akis(10) }),
      new Bulutlar({ genislik: map.pixelWidth, yukseklik: map.pixelHeight }),
      new Dumanlar({ nesneler, rng: akis(12) }),
      // Gece en SONDA: ates bocekleri yalniz disarida ve gunun karanliginda dogar
      new AtesBocekleri({ nesneler, rng: akis(13) }),
      // Yuruyus efektleri en SONDA: toz, iz, kirinti ve egilme yuruyen takibinden
      this._yuruyus,
    ];

    /** Yuruyen takibi: serce kacisi ve yuruyus efektleri okur. */
    this.takip = new Yuruyenler();
    /** Kare baglami: kalici, her adimda yerinde guncellenir. */
    this._b = { gorus: { x0: 0, y0: 0, x1: 0, y1: 0 }, ortam: null, yuruyenler: this.takip.liste, agaclar: null };
  }

  /**
   * Bir kare: listeleri bosaltir, gorus kutusunu (kamera + PAY) kurar,
   * yuruyenleri gunceller (yuruyenKaynak = Array<{ id, x, y }>), once butun
   * sistemleri ilerletir, sonra toplatir.
   */
  adim(tSn, kam, ortam, yuruyenKaynak = [], agaclar = []) {
    const L = this.listeler;
    L.suAlti.length = 0; L.yer.length = 0; L.sirali.length = 0;
    L.hava.length = 0; L.bulut.length = 0; L.gece.length = 0; L.delik.length = 0;

    const b = this._b;
    gorusKutusu(kam, PAY, b.gorus);
    b.ortam = ortam;
    b.agaclar = agaclar;
    this.takip.guncelle(tSn, yuruyenKaynak);
    b.yuruyenler = this.takip.liste;

    const S = this.sistemler;
    for (let i = 0; i < S.length; i++) S[i].adim(tSn, b);
    for (let i = 0; i < S.length; i++) S[i].topla(L, tSn, b);
  }

  /** Bir nesnenin canli kaynakli egilme karesi; egilmiyorsa -1. */
  egikKare(n, tSn) {
    return this._yuruyus.egikKare(n, tSn);
  }
}
