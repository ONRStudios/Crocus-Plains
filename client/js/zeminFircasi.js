/**
 * client/js/zeminFircasi.js
 * ---------------------------------------------------------------------------
 * ZEMIN FIRCASI: farenin basili gectigi kareleri toplar ve sunucuya seyrek
 * yollar (saniyede en cok 10 mesaj; sunucunun eylem kotasi 30). Hizli
 * suruklenen fare kare atlamaz: iki yeri arasi cizgiyle doldurulur.
 *
 * Kareler harita karosudur ([tx, ty]). Kimin arazisi oldugunu sunucu dogrular.
 * ---------------------------------------------------------------------------
 */
import { ZEMIN_KARE, cizgiKareleri } from '/shared/parselZemin.js';

export const ARALIK_MS = 100;

export class ZeminFircasi {
  /** @param yolla  (objectId, kareler) => void */
  constructor(yolla) {
    this.yolla = yolla;
    this.id = null;                // dosenen zemin
    this.son = null;               // surukleme sirasinda gecilen son kare
    this.kuyruk = [];              // henuz yollanmayan kareler
    this.yollandi = -Infinity;
  }

  /** Tiklandi. Ilk kare arazi disinda da yollanir: neden dosenmedigini sunucu soyler. */
  basla(id, kare) { this.id = id; this.son = kare; this.kuyruk.push(kare); }

  /** Her karede. icinde(kare): oyuncunun kendi arazisinde mi. */
  adim(kare, basili, icinde, now) {
    if (this.son && (this.son[0] !== kare[0] || this.son[1] !== kare[1])) this.kuyruk.push(...cizgiKareleri(this.son, kare).slice(1).filter(icinde));
    if (this.son) this.son = basili ? kare : null;
    if (this.kuyruk.length && now - this.yollandi >= ARALIK_MS) { this._yolla(); this.yollandi = now; }
  }

  /** Mod birakildi: bekleyen kareler yine de dosenir. */
  bitir() { while (this.kuyruk.length) this._yolla(); this.son = null; }

  /** Sahne degisti: eski haritanin kareleri yollanmaz. */
  birak() { this.kuyruk.length = 0; this.son = null; }

  _yolla() { this.yolla(this.id, this.kuyruk.splice(0, ZEMIN_KARE)); }
}
