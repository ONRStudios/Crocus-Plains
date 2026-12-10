/**
 * client/js/canli/yuruyen.js
 * ---------------------------------------------------------------------------
 * YURUYEN TAKIBI - canli dunyanin "kim nereye yurudu" kaydi. Renderer her
 * karede yerel oyuncu, diger oyuncular ve NPC'lerin konumunu verir
 * (canavarlar yuruyen sayilmaz); burasi her yuruyenin bu karedeki yolunu,
 * yonunu ve son hareket zamanini tutar. Serce kacisi (hareketli yuruyen
 * daha uzaktan korkutur) ve yuruyus efektleri (toz, iz, ot) bunu okur.
 *
 *   Kayit = { id, x, y, px, py, adim, ux, uy, tOnce, sonHareket }
 *     (px, py) -> (x, y)  bu guncellemedeki yol parcasi; zaman tOnce -> tSn
 *     adim                parcanin boyu; ilk gorulmede ve isinlanmada 0
 *     (ux, uy)            son hareketin birim yonu (durunca korunur)
 *     tOnce               onceki guncelleme zamani
 *     sonHareket          son `adim > 0` zamani (hic yurumediyse -Infinity)
 *
 * ISINLANMA: kapi gecisi ya da uzun kare boslugundan sonraki buyuk fark
 * yurume sayilmaz (efektler bir cizgi halinde dokulmesin):
 *   mesafe > SICRAMA_PX VE (aradan TELAFI_SN'den cok gecti YA DA hiz > SICRAMA_HIZ)
 * Boylece saniyede 1 kare cizen gizli panelde 62 px'lik adim yine yurumedir.
 *
 * Kare basina nesne uretilmez: kayitlar yeniden kullanilir (kaynaktan cikan
 * kaydin nesnesi sonra gelen yeni yuruyene verilir).
 * ---------------------------------------------------------------------------
 */
import { TELAFI_SN } from './zaman.js';

/** Bundan uzun fark, hizliysa ya da uzun aradan sonraysa isinlanmadir (px). */
export const SICRAMA_PX = 32;
/** Bu hizi asan fark yurume degildir (px/sn; yuruyus 62, kosu ~90). */
export const SICRAMA_HIZ = 200;

export class Yuruyenler {
  constructor() {
    /** Kayit[] - kalici dizi; sirasi ilk gorulme sirasi. */
    this.liste = [];
    this._kimlik = new Map();
    /** Kaynaktan cikmis kayitlar: yeni yuruyen bunlari kullanir. */
    this._bos = [];
    this._tur = 0;
    /** Onceki guncellemenin zamani (listede kalan her kayit o an guncellendi). */
    this._tSon = NaN;
  }

  /** Bu karenin yuruyenleri: kaynak = Array<{ id, x, y }> (ayak noktasi, dunya px). */
  guncelle(tSn, kaynak) {
    const tur = ++this._tur, tOnce = this._tSon;
    for (let i = 0; i < kaynak.length; i++) {
      const s = kaynak[i];
      let k = this._kimlik.get(s.id);
      if (k === undefined) {
        k = this._bos.pop() || { id: null, x: 0, y: 0, px: 0, py: 0, adim: 0, ux: 0, uy: 0, tOnce: 0, sonHareket: -Infinity, _tur: 0 };
        k.id = s.id;
        k.x = k.px = s.x;
        k.y = k.py = s.y;
        k.adim = 0; k.ux = 0; k.uy = 0;
        k.tOnce = tSn;
        k.sonHareket = -Infinity;
        this._kimlik.set(s.id, k);
        this.liste.push(k);
      } else if (k._tur !== tur) {
        const dx = s.x - k.x, dy = s.y - k.y, m = Math.hypot(dx, dy), dt = tSn - tOnce;
        k.tOnce = tOnce;
        // saat geri gittiyse (dt <= 0) hiz anlamsiz: buyuk fark isinlanmadir
        if (m > SICRAMA_PX && (dt > TELAFI_SN || !(dt > 0) || m / dt > SICRAMA_HIZ)) {
          k.px = s.x; k.py = s.y; k.adim = 0;          // isinlanma: yol parcasi yok, yon korunur
        } else {
          k.px = k.x; k.py = k.y; k.adim = m;
          if (m > 0) { k.ux = dx / m; k.uy = dy / m; k.sonHareket = tSn; }
        }
        k.x = s.x; k.y = s.y;
      }
      k._tur = tur;
    }
    // Kaynakta olmayanlar: listeden ve kimlikten cikar (sira korunur), havuza don
    const L = this.liste;
    let yaz = 0;
    for (let i = 0; i < L.length; i++) {
      const k = L[i];
      if (k._tur !== tur) { this._kimlik.delete(k.id); this._bos.push(k); continue; }
      if (yaz !== i) L[yaz] = k;
      yaz++;
    }
    L.length = yaz;
    this._tSon = tSn;
  }
}
