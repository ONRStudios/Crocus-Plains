/**
 * client/js/canli/su.js
 * ---------------------------------------------------------------------------
 * SU CANLILARI - dalgacik (ve su izi), isilti, dere akintisi, balik, ordek
 * ailesi, kurbaga. Davranislar taslaktan (docs/.../dunya-taslak/index.html).
 *
 * Her sinif bir Sistem: `adim(tSn, b)` durumu ilerletir (dogum, olay),
 * `topla(L, tSn, b)` gorunenleri cizim listelerine koyar. DOM yok; node
 * testleri sahte saatle surer.
 *
 * YERLER koda yazilmaz: su hucreleri zemin karolarindan (suIzgarasi), dere,
 * balik ve ordek yolu haritanin `canli` katmanindan, nilufer `canli: nilufer`
 * ozellikli nesnelerden gelir.
 *
 * Sicak dongu: kare basina dizi/nesne uretilmez. Parcacik yalniz doguminda
 * yaratilir ve kendisi Parca'dir (x0/y0 dogum yeri, x/y o anki cizim yeri);
 * kalici canli (balik, ordek, kurbaga, isilti) kendi Parca'sini gunceller.
 * ---------------------------------------------------------------------------
 */
import { hash } from '/shared/nesne.js';
import { cizgiNoktasi } from '/shared/canliKatman.js';
import { zamanla, Havuz, TAVAN, TELAFI_SN, kutuda, aralik, tohumluRng } from './zaman.js';

const KARO = 16;
/** Kurbaganin bir niluferden otekine ziplamasi (sn). */
const ZIPLA_SN = 0.6;
/** Ayni grupta sayilan niluferlerin en uzak baglantisi (px). */
const NILUFER_BAG = 64;
/** Yavrular anneden bu kadar radyan geride yuzer. */
const GECIKME = [0, 0.34, 0.6];

/** Kalici Parca (kurulusta bir kez). */
const yeniParca = (ad) => ({ ad, kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 });

/* ==========================================================================
 * DALGACIKLAR - gorunen su hucrelerinde kisa omurlu yuzey kirisikligi.
 * Ayrica ordek dumeni ve kurbaga inisi icin ayri tavanli `su izi` havuzu.
 * ========================================================================== */
export class Dalgaciklar {
  constructor({ map, su, rng }) {
    this.en = map.width;
    this.boy = map.height;
    this.su = su;
    this.rng = rng;
    this.suVar = su.some((v) => v > 0);
    this.saat = {};
    this.havuz = new Havuz(TAVAN.dalgacik);
    this.izHavuz = new Havuz(TAVAN.suIzi);
    /** Gorus kutusuna tam giren su hucreleri (indeks); kutu degisince yeniden. */
    this._hucreler = [];
    this._kutu = { x0: NaN, y0: NaN, x1: NaN, y1: NaN };
    this._gorus = null;
    this._dogur = (td) => this._dogum(td);
  }

  adim(tSn, b) {
    this._gorus = b.gorus;
    if (this.suVar) zamanla(this.saat, 'dalga', 0.14, tSn, this._dogur);
    this.havuz.temizle(tSn);
    this.izHavuz.temizle(tSn);
  }

  _dogum(td) {
    const h = this._gorunenHucreler();
    if (!h.length) return;
    const r = this.rng;
    const i = h[Math.floor(r() * h.length)];
    const tx = i % this.en, ty = (i - tx) / this.en;
    const x = tx * KARO + r() * KARO;
    const y = ty * KARO + 2 + r() * 12;
    const yon = r() < 0.5 ? -1 : 1;
    const omur = aralik(r, 1.7, 2.5);
    this.havuz.ekle({
      ad: this.su[i] === 2 ? 'dalga_derin' : 'dalga_sig', kare: 0, x, y, ayna: false, alfa: 1, sira: y,
      x0: x, y0: y, yon, t0: td, omur,
    });
  }

  /** Gorus kutusunun TAMAMEN icindeki su hucreleri: dalgacik kutudan tasmasin. */
  _gorunenHucreler() {
    const g = this._gorus, k = this._kutu, h = this._hucreler;
    if (k.x0 === g.x0 && k.y0 === g.y0 && k.x1 === g.x1 && k.y1 === g.y1) return h;
    k.x0 = g.x0; k.y0 = g.y0; k.x1 = g.x1; k.y1 = g.y1;
    h.length = 0;
    const tx0 = Math.max(0, Math.ceil(g.x0 / KARO)), tx1 = Math.min(this.en, Math.floor(g.x1 / KARO));
    const ty0 = Math.max(0, Math.ceil(g.y0 / KARO)), ty1 = Math.min(this.boy, Math.floor(g.y1 / KARO));
    for (let ty = ty0; ty < ty1; ty++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const i = ty * this.en + tx;
        if (this.su[i]) h.push(i);
      }
    }
    return h;
  }

  /** Ordek dumeni ve kurbaga inisi: duz (yon 0) sig dalga; gorus disinda dogmaz. */
  suIziEkle(x, y, tDogum, omur = 1.4) {
    if (this._gorus && !kutuda(this._gorus, x, y)) return;
    this.izHavuz.ekle({
      ad: 'dalga_sig', kare: 0, x, y, ayna: false, alfa: 1, sira: y,
      x0: x, y0: y, yon: 0, t0: tDogum, omur,
    });
  }

  topla(L, tSn, b) {
    this._topla(L.suAlti, this.havuz.dizi, tSn, b.gorus);
    this._topla(L.suAlti, this.izHavuz.dizi, tSn, b.gorus);
  }

  _topla(liste, dizi, t, g) {
    for (let i = 0; i < dizi.length; i++) {
      const p = dizi[i];
      const k = (t - p.t0) / p.omur;
      if (k < 0 || k >= 1) continue;          // kare icinde sonradan dogup olmus su izi
      p.kare = Math.min(4, Math.floor(k * 5));
      p.x = p.x0 + p.yon * k * 4;
      p.y = p.y0;
      if (kutuda(g, p.x, p.y)) liste.push(p);
    }
  }
}

/* ==========================================================================
 * ISILTILAR - su hucrelerinin bir kismi (hash'e gore, belirli) ara ara parlar.
 * Rastgele akis yok: her istemcide ayni hucre ayni anda parlar.
 * ========================================================================== */
export class Isiltilar {
  constructor({ map, su }) {
    const en = map.width;
    this.noktalar = [];
    for (let i = 0; i < su.length; i++) {
      if (!su[i]) continue;
      const tx = i % en, ty = (i - tx) / en;
      if (hash(tx, ty) >= 0.08) continue;
      const x = tx * KARO + KARO / 2, y = ty * KARO + KARO / 2;
      this.noktalar.push({ ad: 'isilti', kare: 0, x, y, ayna: false, alfa: 1, sira: y, faz: hash(ty, tx) * 3 });
    }
  }

  adim() {}

  topla(L, tSn, b) {
    const N = this.noktalar;
    let n = 0;
    for (let i = 0; i < N.length && n < TAVAN.isilti; i++) {
      const p = N[i];
      if (!kutuda(b.gorus, p.x, p.y)) continue;
      const f = (tSn * 0.9 + p.faz) % 3;
      if (f >= 1) continue;
      p.kare = Math.floor(f * 4);
      L.suAlti.push(p);
      n++;
    }
  }
}

/* ==========================================================================
 * AKINTILAR - dere cizgisi boyunca akan su zerreleri.
 * Dogum yalniz cizginin kutusu gorusle kesisirken; cizginin sonunu gecen
 * zerre silinir (havuz omru = min(omur, sona varis suresi)).
 * ========================================================================== */
export class Akintilar {
  constructor({ dereler, rng }) {
    this.dereler = dereler;
    this.rng = rng;
    this.kutular = dereler.map((c) => {
      const xs = c.noktalar.map((q) => q.x), ys = c.noktalar.map((q) => q.y);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    });
    this.saat = {};
    this.havuz = new Havuz(TAVAN.akinti);
    this._n = { x: 0, y: 0, dx: 0, dy: 0 };
    this._i = 0;
    this._dogur = (td) => this._dogum(td);
  }

  adim(tSn, b) {
    const g = b.gorus;
    for (let i = 0; i < this.dereler.length; i++) {
      const k = this.kutular[i];
      if (k.x1 < g.x0 || k.x0 > g.x1 || k.y1 < g.y0 || k.y0 > g.y1) continue;
      this._i = i;
      zamanla(this.saat, i, 0.06, tSn, this._dogur);
    }
    this.havuz.temizle(tSn);
  }

  _dogum(td) {
    const c = this.dereler[this._i], r = this.rng;
    const d = r() * c.boy;
    const ofs = aralik(r, -6, 6);
    const omur = aralik(r, 1.1, 2.2);
    const hiz = aralik(r, 14, 20);
    this.havuz.ekle({
      ad: 'akinti', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0,
      dere: c, d, ofs, hiz, t0: td, omurAsil: omur, omur: Math.min(omur, (c.boy - d) / hiz),
    });
  }

  topla(L, tSn, b) {
    const dizi = this.havuz.dizi, n = this._n;
    for (let i = 0; i < dizi.length; i++) {
      const p = dizi[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      cizgiNoktasi(p.dere, p.d + yas * p.hiz, n);
      p.x = n.x - n.dy * p.ofs;              // akisa dik kayma
      p.y = n.y + n.dx * p.ofs;
      p.sira = p.y;
      p.kare = Math.min(3, Math.floor((yas / p.omurAsil) * 4));
      if (kutuda(b.gorus, p.x, p.y)) L.suAlti.push(p);
    }
  }
}

/* ==========================================================================
 * BALIKLAR - su altinda elips uzerinde yuzen golgeler; konum t'nin kapali
 * fonksiyonu (durum yok).
 * ========================================================================== */
export class Baliklar {
  constructor({ baliklar }) {
    this.baliklar = baliklar.slice(0, TAVAN.balik);
    this.parcalar = this.baliklar.map(() => yeniParca('balik'));
  }

  adim() {}

  topla(L, tSn, b) {
    for (let i = 0; i < this.baliklar.length; i++) {
      const f = this.baliklar[i], p = this.parcalar[i];
      const a = f.faz + tSn * f.hiz + Math.sin(tSn * 0.7 + i) * 0.15;
      p.x = f.cx + f.rx * Math.cos(a);
      p.y = f.cy + f.ry * Math.sin(a);
      p.sira = p.y;
      if (!kutuda(b.gorus, p.x, p.y)) continue;
      p.kare = Math.floor(tSn * 5 + i) % 2;
      p.ayna = -Math.sin(a) * f.hiz > 0;      // cizim sola bakar; saga giderken aynalanir
      L.suAlti.push(p);
    }
  }
}

/* ==========================================================================
 * ORDEKLER - anne + 2 yavru ayni elipste, arkasinda dumen suyu.
 * Dumen `zamanla` ile: dogum anindaki anne konumundan.
 * ========================================================================== */
export class Ordekler {
  constructor({ ordekYollari, suIzi }) {
    this.yollar = ordekYollari.slice(0, Math.floor(TAVAN.ordek / GECIKME.length));
    this.suIzi = suIzi;
    this.aileler = this.yollar.map(() => GECIKME.map((_, i) => yeniParca(i ? 'yavru' : 'ordek')));
    this.saat = {};
    this._j = 0;
    this._dogur = (td) => this._dumen(td);
  }

  adim(tSn) {
    for (let j = 0; j < this.yollar.length; j++) {
      this._j = j;
      zamanla(this.saat, j, 0.45, tSn, this._dogur);
    }
  }

  _dumen(td) {
    const o = this.yollar[this._j];
    const a = td * o.hiz;
    const x = o.cx + o.rx * Math.cos(a), y = o.cy + o.ry * Math.sin(a);
    const ayna = -Math.sin(a) * o.hiz > 0;
    this.suIzi(x - 8 * (ayna ? 1 : -1), y - 1, td);
  }

  topla(L, tSn, b) {
    for (let j = 0; j < this.yollar.length; j++) {
      const o = this.yollar[j], aile = this.aileler[j], yon = Math.sign(o.hiz);
      for (let i = 0; i < aile.length; i++) {
        const p = aile[i];
        const a = tSn * o.hiz - GECIKME[i] * yon;
        p.x = o.cx + o.rx * Math.cos(a);
        p.y = o.cy + o.ry * Math.sin(a);
        p.sira = p.y;
        if (!kutuda(b.gorus, p.x, p.y)) continue;
        p.kare = Math.floor(tSn * 2 + i) % 2;
        p.ayna = -Math.sin(a) * o.hiz > 0;
        L.sirali.push(p);
      }
    }
  }
}

/** Noktalari `esik` px baglantiyla gruplar (zincir: A-B ve B-C ise A, B, C bir grup). */
function bagliGruplar(noktalar, esik) {
  const no = noktalar.map(() => -1), gruplar = [];
  for (let i = 0; i < noktalar.length; i++) {
    if (no[i] >= 0) continue;
    const uyeler = [i], kuyruk = [i];
    no[i] = gruplar.length;
    while (kuyruk.length) {
      const a = noktalar[kuyruk.pop()];
      for (let j = 0; j < noktalar.length; j++) {
        if (no[j] >= 0 || Math.hypot(a.x - noktalar[j].x, a.y - noktalar[j].y) > esik) continue;
        no[j] = gruplar.length;
        uyeler.push(j);
        kuyruk.push(j);
      }
    }
    gruplar.push(uyeler.sort((x, y) => x - y).map((k) => noktalar[k]));
  }
  return gruplar;
}

/* ==========================================================================
 * KURBAGALAR - nilufer grubu basina bir kurbaga. Oturur, goz kirpar; grubunda
 * baska nilufer varsa 5-10 sn'de bir ona ziplar, inince su izi birakir.
 * Durum olay zamaninda ilerler (kare hizindan bagimsiz); her kurbaganin
 * kendi rastgele akisi var.
 * ========================================================================== */
export class Kurbagalar {
  constructor({ nesneler = [], suIzi, rng }) {
    this.suIzi = suIzi;
    const otur = nesneler.filter((n) => n.props?.canli === 'nilufer')
      .map((n) => ({ x: n.x, y: n.y - n.h / 2 + 1 }));
    this.kurbagalar = bagliGruplar(otur, NILUFER_BAG).slice(0, TAVAN.kurbaga).map((grup) => {
      const r = tohumluRng((rng() * 2 ** 32) >>> 0);
      return {
        grup, rng: r, nil: Math.floor(r() * grup.length), from: 0,
        durum: 'otur', t0: 0, sonra: NaN, p: yeniParca('kurbaga'),
      };
    });
  }

  adim(tSn) {
    const K = this.kurbagalar;
    for (let j = 0; j < K.length; j++) {
      const k = K[j];
      if (Number.isNaN(k.sonra)) k.sonra = tSn + aralik(k.rng, 5, 10);
      for (;;) {
        if (k.durum === 'otur') {
          if (k.grup.length < 2 || tSn < k.sonra) break;
          // ziplama `sonra` aninda baslar: gruptaki BASKA bir nilufer (tek cekilis)
          k.from = k.nil;
          let n = Math.floor(k.rng() * (k.grup.length - 1));
          if (n >= k.from) n++;
          k.nil = n;
          k.durum = 'zipla';
          k.t0 = k.sonra;
        } else {
          const tInis = k.t0 + ZIPLA_SN;
          if (tSn < tInis) break;
          k.durum = 'otur';
          k.sonra = tInis + aralik(k.rng, 5, 10);
          const h = k.grup[k.nil];
          if (tInis >= tSn - TELAFI_SN) this.suIzi(h.x, h.y + 2, tInis);
        }
      }
    }
  }

  topla(L, tSn, b) {
    const K = this.kurbagalar;
    for (let j = 0; j < K.length; j++) {
      const k = K[j], p = k.p;
      if (k.durum === 'otur') {
        const h = k.grup[k.nil];
        p.x = h.x;
        p.y = h.y;
        p.sira = h.y;
        p.kare = (tSn % 2.6) < 0.35 ? 1 : 0;
      } else {
        const q = Math.min(1, (tSn - k.t0) / ZIPLA_SN), a = k.grup[k.from], h = k.grup[k.nil];
        const zemin = a.y + (h.y - a.y) * q;
        p.x = a.x + (h.x - a.x) * q;
        p.y = zemin - Math.sin(Math.PI * q) * 9;
        p.sira = zemin;
        p.kare = 2;
      }
      if (kutuda(b.gorus, p.x, p.y)) L.sirali.push(p);
    }
  }
}
