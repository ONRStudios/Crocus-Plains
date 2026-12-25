/**
 * client/js/canli/bocek.js
 * ---------------------------------------------------------------------------
 * BOCEKLER - ari, ugur bocegi, cekirge.
 *
 * Her sinif bir Sistem: `adim(tSn, b)` durumu ilerletir, `topla(L, tSn, b)`
 * gorunenleri cizim listelerine koyar. DOM yok; node testleri sahte saatle
 * surer.
 *
 * YERLER koda yazilmaz: arinin cicekleri `ari`, cekirgenin otlari `cekirge`
 * ozellikli nesnelerdir; ugur bocegi `papatya` adli nesnenin dibinde yasar.
 * Hangi nesnenin bocekli oldugu kimliginden bellidir (hash).
 *
 * Ari ve ugur bocegi gunduz ve kuru havada gezer; gece ya da yagis baslayinca
 * o anki isini bitirip cicege, otun altina cekilir (solar), sonra doner.
 *
 * Kare hizindan bagimsizlik: durumlar KENDI olay zamanlarinda ilerler, her
 * bocegin kendi tohumlu rastgele akisi var; konum olay zamanindan itibaren
 * t'nin kapali fonksiyonu. Buyuk haritada goruse uzak bocek uyur, yaklasinca
 * bastan baslar (izgara.js, Kumeler).
 * ---------------------------------------------------------------------------
 */
import { hash, fazOf } from '/shared/nesne.js';
import { TAVAN, kutuda, aralik, tohumluRng } from './zaman.js';
import { KaynakIzgara, Kumeler, Kadro } from './izgara.js';
import { atesVakti } from './gece.js';

/** Kalici Parca (kurulusta bir kez). */
const yeniParca = (ad) => ({ ad, kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 });
const yumusak = (q) => q * q * (3 - 2 * q);
/** Cekilen bocek bu surede (sn) solar, donen bu surede belirir. */
const SOLMA_SN = 0.5;

/** Gunduz bocegi vakti mi? Disarida, ates bocegi vakti degilken ve yagissiz havada. */
const gunduzVakti = (ortam) => !!ortam && ortam.disari === true && !atesVakti(ortam) && !ortam.yagis;

/** Kaynaklarin `oran` kadari (kimlikten belirli, haritaya esit dagilir). */
const evSec = (kaynaklar, tuz, oran) => kaynaklar.filter((k) => hash(k.id, tuz) < oran)
  .sort((a, b) => hash(a.id, tuz) - hash(b.id, tuz));

/** Her ev icin `yaricap` px icindeki kaynaklar (kendisi dahil). */
function cevreler(evler, kaynaklar, yaricap) {
  const iz = new KaynakIzgara(kaynaklar, 128), kutu = { x0: 0, y0: 0, x1: 0, y1: 0 };
  return evler.map((ev) => {
    const l = [];
    kutu.x0 = ev.x - yaricap; kutu.y0 = ev.y - yaricap; kutu.x1 = ev.x + yaricap; kutu.y1 = ev.y + yaricap;
    iz.gez(kutu, (k) => { if (Math.hypot(k.x - ev.x, k.y - ev.y) <= yaricap) l.push(k); });
    return l;
  });
}

/**
 * Ortak govde: uyanik bocekler ilerler, gorunenlerden en cok `tavan` tanesi
 * cizilir. Alt sinif: _basla(k, tSn, b) durumu bastan kurar, _ilerle(k, tSn, b)
 * birikmis olaylari isler, _konum(k, tSn) Parca'yi yazip alfasini dondurur,
 * _ciz(L, k) listeye koyar. Yarasalar (yarasa.js) da bu govdeyi kullanir.
 */
export class Bocekler {
  constructor(bocekler, tavan, map) {
    this._kumeler = new Kumeler(bocekler, map);
    this._kadro = new Kadro(tavan, bocekler);
  }

  adim(tSn, b) {
    const Y = this._kumeler.guncelle(b.gorus);
    for (let i = 0; i < Y.length; i++) {
      if (Y[i].uyandi) this._basla(Y[i], tSn, b);
      this._ilerle(Y[i], tSn, b);
    }
  }

  topla(L, tSn, b) {
    const Y = this._kumeler.yakin, K = this._kadro;
    K.basla();
    for (let i = 0; i < Y.length; i++) {
      const k = Y[i], alfa = this._konum(k, tSn);
      if (!(alfa > 0) || !kutuda(b.gorus, k.p.x, k.p.y)) continue;
      k.p.alfa = alfa < 1 ? alfa : 1;
      K.aday(k);
    }
    const S = K.sec(tSn);
    for (let i = 0; i < S.length; i++) {
      S[i].p.alfa *= K.guc(S[i], tSn);
      this._ciz(L, S[i]);
    }
  }
}

/** Cekilme ve donus alfasi: `gizli` durumunda soner, `dogus`tan sonra belirir. */
const belirme = (k, tSn) => (k.durum === 'gizli' ? 1 - (tSn - k.tDurum) / SOLMA_SN : (tSn - k.dogus) / SOLMA_SN);

/* ==========================================================================
 * ARILAR - `ari` ciceklerin ARI_ORAN kadarinda birer ari. Cicegin ustunde
 * titreyerek asili kalir (1.2-3.4 sn), sonra evinin ARI_PX cevresindeki baska
 * bir cicege kavis cizerek ucar.
 * ========================================================================== */
const ARI_ORAN = 0.16;
const ARI_PX = 88;
const ARI_HIZ = 70;            // px/sn (ortalama; ucus basta ve sonda yavas)
const ARI_KAVIS = 14;

export class Arilar extends Bocekler {
  constructor({ nesneler = [], map = null, rng }) {
    // cicegin tepesi: ari yapraga degil cicege konar
    const cicekler = nesneler.filter((n) => n.props?.ari === true).map((n) => ({ id: n.id, x: n.x, y: n.y - n.h * 0.75 }));
    const evler = evSec(cicekler, 14, ARI_ORAN), cevre = cevreler(evler, cicekler, ARI_PX);
    const erim = ARI_PX + 8;
    const arilar = evler.map((ev, i) => ({
      x0: ev.x - erim, y0: ev.y - erim - ARI_KAVIS, x1: ev.x + erim, y1: ev.y + erim,
      rng: tohumluRng((rng() * 2 ** 32) >>> 0), faz: fazOf(ev.id), cicekler: cevre[i], cicek: ev, onceki: ev,
      durum: 'asili', tDurum: NaN, bitis: NaN, dogus: -Infinity, p: yeniParca('ari'),
    }));
    super(arilar, TAVAN.ari, map);
    this.arilar = arilar;
  }

  _basla(k, tSn, b) {
    const gezer = gunduzVakti(b.ortam);
    k.durum = gezer ? 'asili' : 'gizli';
    k.tDurum = gezer ? tSn : -Infinity;
    k.dogus = -Infinity;
    k.bitis = tSn + aralik(k.rng, 0.2, 3);
  }

  _ilerle(k, tSn, b) {
    const r = k.rng;
    while (k.bitis <= tSn) {
      const te = k.bitis;
      if (k.durum !== 'uc' && !gunduzVakti(b.ortam)) {
        if (k.durum === 'asili') { k.durum = 'gizli'; k.tDurum = te; }
        k.bitis = te + aralik(r, 2, 7);
        continue;
      }
      const hedef = k.durum === 'asili' ? k.cicekler[Math.floor(r() * k.cicekler.length)] : k.cicek;
      if (k.durum === 'gizli') k.dogus = te;
      if (hedef === k.cicek) {                          // kondu, geri dondu ya da ayni cicegi begendi
        k.durum = 'asili';
        k.bitis = te + aralik(r, 1.2, 3.4);
      } else {
        k.onceki = k.cicek; k.cicek = hedef;
        k.durum = 'uc';
        k.p.ayna = hedef.x > k.onceki.x;                // cizim sola bakar
        k.bitis = te + Math.max(0.5, Math.hypot(hedef.x - k.onceki.x, hedef.y - k.onceki.y) / ARI_HIZ);
      }
      k.tDurum = te;
    }
  }

  _konum(k, tSn) {
    const p = k.p, c = k.cicek, f = k.faz;
    let x = c.x, y = c.y;
    if (k.durum === 'uc') {
      const a = k.onceki, q = Math.min(1, (tSn - k.tDurum) / (k.bitis - k.tDurum)), e = yumusak(q);
      x = a.x + (c.x - a.x) * e;
      y = a.y + (c.y - a.y) * e - Math.sin(Math.PI * q) * ARI_KAVIS * Math.min(1, (k.bitis - k.tDurum));
    }
    p.x = x + Math.sin(tSn * 5 + f) * 1.5 + Math.sin(tSn * 2.1 + f) * 1.8;
    p.y = y + Math.cos(tSn * 6.3 + f) * 1.1 + Math.cos(tSn * 1.7 + f) * 1.2;
    p.sira = p.y;
    p.kare = Math.floor(tSn * 22 + f) % 2;
    return belirme(k, tSn);
  }

  _ciz(L, k) { L.hava.push(k.p); }
}

/* ==========================================================================
 * UGUR BOCEKLERI - papatyalarin UGUR_ORAN kadarinin dibinde. Yavas yurur
 * (5 px/sn), durur; arada bir kanat acip UGUR_PX icindeki baska bir papatyaya
 * ucar.
 * ========================================================================== */
const UGUR_ORAN = 0.12;
const UGUR_PX = 72;
const UGUR_HIZ = 5;
const UGUR_UCUS_HIZ = 42;
const UGUR_UCAR = 0.14;        // bir duraktan sonra ucma olasiligi
const UGUR_KAVIS = 11;

export class UgurBocekleri extends Bocekler {
  constructor({ nesneler = [], map = null, rng }) {
    const cicekler = nesneler.filter((n) => n.ad === 'papatya');
    const evler = evSec(cicekler, 15, UGUR_ORAN), cevre = cevreler(evler, cicekler, UGUR_PX);
    const erim = UGUR_PX + 12;
    const ugurlar = evler.map((ev, i) => ({
      x0: ev.x - erim, y0: ev.y - erim - UGUR_KAVIS, x1: ev.x + erim, y1: ev.y + erim,
      rng: tohumluRng((rng() * 2 ** 32) >>> 0), cicekler: cevre[i], cicek: ev,
      durum: 'dur', tDurum: NaN, bitis: NaN, dogus: -Infinity,
      ax: ev.x, ay: ev.y, bx: ev.x, by: ev.y, p: yeniParca('ugur'),   // a -> b: yurunen ya da ucusulan yol
    }));
    super(ugurlar, TAVAN.ugur, map);
    this.map = map;
    this.ugurlar = ugurlar;
  }

  /** k.cicek'in dibinde, kati olmayan yeni hedef -> k.bx, k.by (yoksa cicegin ayagi); eski yer a olur. Yolu dondurur. */
  _hedef(k) {
    const c = k.cicek;
    k.ax = k.bx; k.ay = k.by;
    k.bx = c.x; k.by = c.y;
    for (let d = 0; d < 6; d++) {
      const x = c.x + aralik(k.rng, -9, 9), y = c.y + aralik(k.rng, -2, 5);
      if (this.map?.isSolidPixel?.(x, y)) continue;
      k.bx = x; k.by = y;
      break;
    }
    k.p.ayna = k.bx > k.ax;                             // cizim sola bakar
    return Math.hypot(k.bx - k.ax, k.by - k.ay);
  }

  _basla(k, tSn, b) {
    this._hedef(k);
    k.ax = k.bx; k.ay = k.by;
    const gezer = gunduzVakti(b.ortam);
    k.durum = gezer ? 'dur' : 'gizli';
    k.tDurum = gezer ? tSn : -Infinity;
    k.dogus = -Infinity;
    k.bitis = tSn + aralik(k.rng, 0.2, 2.5);
  }

  _ilerle(k, tSn, b) {
    const r = k.rng;
    while (k.bitis <= tSn) {
      const te = k.bitis;
      if (k.durum === 'yuru' || k.durum === 'uc') {
        k.durum = 'dur';
        k.bitis = te + aralik(r, 0.8, 3);
      } else if (!gunduzVakti(b.ortam)) {
        k.bitis = te + aralik(r, 2, 7);
        if (k.durum === 'gizli') continue;
        k.durum = 'gizli';
      } else if (k.durum === 'gizli') {
        k.durum = 'dur'; k.dogus = te;
        k.bitis = te + aralik(r, 0.8, 3);
      } else {
        const hedef = r() < UGUR_UCAR ? k.cicekler[Math.floor(r() * k.cicekler.length)] : k.cicek;
        k.durum = hedef === k.cicek ? 'yuru' : 'uc';
        k.cicek = hedef;
        const yol = this._hedef(k);
        k.bitis = te + (k.durum === 'uc' ? Math.max(0.7, yol / UGUR_UCUS_HIZ) : Math.max(0.2, yol / UGUR_HIZ));
      }
      k.tDurum = te;
    }
  }

  _konum(k, tSn) {
    const p = k.p, uc = k.durum === 'uc';
    let q = 1, h = 0;
    if (uc || k.durum === 'yuru') q = Math.min(1, (tSn - k.tDurum) / (k.bitis - k.tDurum));
    if (uc) { h = Math.sin(Math.PI * q) * UGUR_KAVIS; q = yumusak(q); }
    p.x = k.ax + (k.bx - k.ax) * q;
    p.sira = k.ay + (k.by - k.ay) * q;
    p.y = p.sira - h;
    p.kare = uc ? 1 : 0;
    return belirme(k, tSn);
  }

  _ciz(L, k) { (k.durum === 'uc' ? L.hava : L.sirali).push(k.p); }
}

/* ==========================================================================
 * CEKIRGELER - `cekirge` otlarin CEK_ORAN kadarinda. Oturur; yuruyen
 * CEK_KACIS px'e gelince ondan uzaga 24-40 px ziplar (0.35 sn), kimse yokken
 * arada bir kisa ziplar ve evine yakin kalir. Evinden CEK_GEZI px'ten uzaga
 * kovalanirsa otlara karisir, ortalik sakinlesince evinde yine gorunur.
 * ========================================================================== */
const CEK_ORAN = 0.12;
const CEK_KACIS = 28;
const CEK_ZIPLA_SN = 0.35;
const CEK_GEZI = 96;
const CEK_SAKIN = 64;          // evine donmek icin en yakin yuruyen (px)
/** Kacis yonunun denenecek sapmalari (rad): once dosdogru uzaga. */
const CEK_YON = [0, 0.5, -0.5, 1, -1, 1.5, -1.5];

export class Cekirgeler extends Bocekler {
  constructor({ nesneler = [], map = null, rng }) {
    const kati = (x, y) => map?.isSolidPixel?.(x, y) === true;
    const otlar = evSec(nesneler.filter((n) => n.props?.cekirge === true), 16, CEK_ORAN);
    const erim = CEK_GEZI + 44;
    const cekirgeler = [];
    for (const n of otlar) {
      // otun onunde, biraz yaninda
      let x = n.x + (hash(n.id, 17) - 0.5) * 16, y = n.y + 1 + hash(n.id, 18) * 3;
      if (kati(x, y)) { x = n.x; y = n.y; }
      if (kati(x, y)) continue;
      cekirgeler.push({
        x0: x - erim, y0: y - erim, x1: x + erim, y1: y + erim,
        rng: tohumluRng((rng() * 2 ** 32) >>> 0), evX: x, evY: y,
        // yer: oturdugu (ziplarken havalandigi) nokta; b: inis noktasi
        yerX: x, yerY: y, bx: x, by: y, boy: 0, saklan: false,
        durum: 'otur', tDurum: NaN, sonra: NaN, dogus: -Infinity, p: yeniParca('cekirge'), g: yeniParca('kus_golge'),
      });
    }
    super(cekirgeler, TAVAN.cekirge, map);
    this._kati = kati;
    this.cekirgeler = cekirgeler;
  }

  _basla(k, tSn) {
    k.yerX = k.evX; k.yerY = k.evY;
    k.durum = 'otur'; k.tDurum = tSn; k.dogus = -Infinity;
    k.sonra = tSn + aralik(k.rng, 2, 12);
    k.p.ayna = k.rng() < 0.5;
  }

  _ilerle(k, tSn, b) {
    const r = k.rng, Y = b.yuruyenler;
    for (;;) {
      if (k.durum === 'zipla') {
        const te = k.tDurum + CEK_ZIPLA_SN;
        if (te > tSn) return;
        k.yerX = k.bx; k.yerY = k.by;
        k.durum = k.saklan ? 'gizli' : 'otur';
        k.tDurum = te;
        k.sonra = te + aralik(r, 5, 13);
        continue;
      }
      if (k.durum === 'otur') {
        const y = enYakin(Y, k.yerX, k.yerY, CEK_KACIS);
        if (y && this._zipla(k, tSn, Math.atan2(k.yerY - y.y, k.yerX - y.x), 24, 40, false)) return;
      }
      if (k.sonra > tSn) return;
      const te = k.sonra;
      k.sonra = te + aralik(r, 5, 13);
      if (k.durum === 'gizli') {
        if (enYakin(Y, k.evX, k.evY, CEK_SAKIN)) { k.sonra = te + 2; continue; }
        k.yerX = k.evX; k.yerY = k.evY;
        k.durum = 'otur'; k.tDurum = te; k.dogus = te;
      } else {
        const dx = k.evX - k.yerX, dy = k.evY - k.yerY;
        const yon = dx * dx + dy * dy > 28 * 28 ? Math.atan2(dy, dx) : r() * 2 * Math.PI;
        this._zipla(k, te, yon, 10, 22, true);
      }
    }
  }

  /** te aninda `yon` tarafina ziplar; inecek (ve ustunden gececek) bos yer yoksa false. */
  _zipla(k, te, yon, az, cok, evde) {
    const r = k.rng, yan = r() < 0.5 ? -1 : 1, sapma = aralik(r, -0.2, 0.2);
    for (let i = 0; i < CEK_YON.length; i++) {
      const a = yon + sapma + CEK_YON[i] * yan, boy = aralik(r, az, cok), cx = Math.cos(a), cy = Math.sin(a);
      const x = k.yerX + cx * boy, y = k.yerY + cy * boy, uzak = Math.hypot(x - k.evX, y - k.evY) > CEK_GEZI;
      if (evde && uzak) continue;
      let acik = !this._kati(x, y);
      for (let s = 8; acik && s < boy; s += 8) acik = !this._kati(k.yerX + cx * s, k.yerY + cy * s);
      if (!acik) continue;
      k.bx = x; k.by = y; k.boy = boy; k.saklan = uzak;
      k.durum = 'zipla'; k.tDurum = te;
      k.p.ayna = cx > 0;                                // cizim sola bakar
      return true;
    }
    return false;
  }

  _konum(k, tSn) {
    const p = k.p, g = k.g;
    let q = 0, h = 0;
    if (k.durum === 'zipla') { q = Math.min(1, (tSn - k.tDurum) / CEK_ZIPLA_SN); h = Math.sin(Math.PI * q) * (3 + k.boy * 0.25); }
    p.x = k.yerX + (k.bx - k.yerX) * q;
    p.sira = k.yerY + (k.by - k.yerY) * q;
    p.y = p.sira - h;
    p.kare = k.durum === 'zipla' ? 1 : 0;
    g.x = p.x; g.y = p.sira; g.sira = p.sira;
    return belirme(k, tSn);
  }

  _ciz(L, k) {
    L.sirali.push(k.p);
    if (k.durum === 'zipla') { k.g.alfa = k.p.alfa * 0.8; L.yer.push(k.g); }
  }
}

/** (x, y)'ye r px'ten yakin yuruyenlerin en yakini; yoksa null. */
function enYakin(Y, x, y, r) {
  let en = r * r, bulunan = null;
  for (let i = 0; i < Y.length; i++) {
    const dx = Y[i].x - x, dy = Y[i].y - y, d = dx * dx + dy * dy;
    if (d < en) { en = d; bulunan = Y[i]; }
  }
  return bulunan;
}
