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
 *
 * Buyuk haritada (izgara.js) haritaya konan her balik, ordek yolu, dere ve
 * nilufer obegi yasar; sayi tavani ekran basinadir, goruse uzak canli uyur.
 * ---------------------------------------------------------------------------
 */
import { hash } from '/shared/nesne.js';
import { cizgiNoktasi } from '/shared/canliKatman.js';
import { zamanla, Havuz, TAVAN, TELAFI_SN, kutuda, aralik, tohumluRng } from './zaman.js';
import { KaynakIzgara, Kumeler, Kadro, buyukHarita } from './izgara.js';

const KARO = 16;
/** Kurbaganin bir niluferden otekine ziplamasi (sn). */
const ZIPLA_SN = 0.6;
/** Ayni grupta sayilan niluferlerin en uzak baglantisi (px). */
const NILUFER_BAG = 64;
/** Buyuk haritada kurbaga en cok bu kadar uzaktaki nilufere ziplar (px): uzun obegi bir hamlede asmaz. */
const ZIPLA_PX = 96;
/** Akinti zerresi dogum araligi (sn) ve bu araligin olcusu olan dere boyu (px; kasabanin deresi). */
const AKINTI_ARA = 0.06;
const AKINTI_BOY = 410;
/** Yavrular anneden bu kadar radyan geride yuzer. */
const GECIKME = [0, 0.34, 0.6];

/** Kalici Parca (kurulusta bir kez). */
const yeniParca = (ad) => ({ ad, kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 });

/** Noktalarin sinir kutusu, `pay` px genis. */
function sinirKutusu(noktalar, pay = 0) {
  const k = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const n of noktalar) {
    k.x0 = Math.min(k.x0, n.x - pay); k.y0 = Math.min(k.y0, n.y - pay);
    k.x1 = Math.max(k.x1, n.x + pay); k.y1 = Math.max(k.y1, n.y + pay);
  }
  return k;
}
/** Elips uzerinde yuzenin sinir kutusu. */
const elipsKutusu = (e) => ({ x0: e.cx - e.rx, y0: e.cy - e.ry, x1: e.cx + e.rx, y1: e.cy + e.ry });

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
 * Rastgele akis yok: her istemcide ayni hucre ayni anda parlar. Buyuk haritada
 * su ekrani doldurur: parlama basinda yer bulamayan nokta o turu atlar
 * (tavan ekranin ust satirlarina yigilmaz).
 * ========================================================================== */
const ISILTI_BAS = 0.15;       // parlamanin bu payina kadar yer alinabilir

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
    this._buyuk = buyukHarita(map);
    this._izgara = new KaynakIzgara(this.noktalar);
    this._kadro = new Kadro(TAVAN.isilti, this.noktalar);
    this._t = 0;
    this._bak = (p) => {
      const f = (this._t * 0.9 + p.faz) % 3;
      if (f >= 1 || (this._buyuk && !p.kadroda && f > ISILTI_BAS)) return;
      p.kare = Math.floor(f * 4);
      this._kadro.aday(p);
      if (!this._buyuk) p.kadroda = false;              // kasabada her kare bastan: ilk `tavan` nokta
    };
  }

  adim() {}

  topla(L, tSn, b) {
    this._t = tSn;
    this._kadro.basla();
    this._izgara.gez(b.gorus, this._bak);
    const S = this._kadro.sec(tSn);
    for (let i = 0; i < S.length; i++) L.suAlti.push(S[i]);
  }
}

/* ==========================================================================
 * AKINTILAR - dere cizgisi boyunca akan su zerreleri.
 * Dogum yalniz cizginin kutusu gorusle kesisirken; cizginin sonunu gecen
 * zerre silinir (havuz omru = min(omur, sona varis suresi)). Buyuk haritada
 * dere ekranlarca uzayabilir: zerre yalniz gorunen parcasinda dogar, siklik
 * kasabanin deresindeki gibidir.
 * ========================================================================== */
export class Akintilar {
  constructor({ dereler, map = null, rng }) {
    this.dereler = dereler;
    this.rng = rng;
    this._buyuk = buyukHarita(map);
    this.kutular = dereler.map((c) => sinirKutusu(c.noktalar));
    /** Derenin zerre dogan parcasi [bas, son] (px, cizgi boyunca). */
    this._bas = 0; this._son = 0;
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
      const c = this.dereler[i];
      let ara = AKINTI_ARA;
      this._i = i; this._bas = 0; this._son = c.boy;
      if (this._buyuk) {
        this._gorunenParca(c, g);
        if (!(this._son > this._bas)) continue;
        ara = AKINTI_ARA * Math.min(c.boy, AKINTI_BOY) / (this._son - this._bas);
      }
      zamanla(this.saat, i, ara, tSn, this._dogur);
    }
    this.havuz.temizle(tSn);
  }

  /** Cizginin gorus kutusuna giren ilk ve son noktasi -> _bas, _son. */
  _gorunenParca(c, g) {
    let bas = Infinity, son = -Infinity;
    for (let i = 1; i < c.noktalar.length; i++) {
      const a = c.noktalar[i - 1], q = c.noktalar[i], dx = q.x - a.x, dy = q.y - a.y;
      let u0 = 0, u1 = 1;                               // parcanin kutu icindeki [u0, u1] payi
      if (dx) { const p = (g.x0 - a.x) / dx, r = (g.x1 - a.x) / dx; u0 = Math.max(u0, Math.min(p, r)); u1 = Math.min(u1, Math.max(p, r)); }
      else if (a.x < g.x0 || a.x > g.x1) continue;
      if (dy) { const p = (g.y0 - a.y) / dy, r = (g.y1 - a.y) / dy; u0 = Math.max(u0, Math.min(p, r)); u1 = Math.min(u1, Math.max(p, r)); }
      else if (a.y < g.y0 || a.y > g.y1) continue;
      if (u0 >= u1) continue;
      const boy = c.birikim[i] - c.birikim[i - 1];
      bas = Math.min(bas, c.birikim[i - 1] + boy * u0);
      son = Math.max(son, c.birikim[i - 1] + boy * u1);
    }
    this._bas = bas; this._son = son;
  }

  _dogum(td) {
    const c = this.dereler[this._i], r = this.rng;
    const d = this._bas + r() * (this._son - this._bas);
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
  constructor({ baliklar, map = null }) {
    this.baliklar = buyukHarita(map) ? baliklar : baliklar.slice(0, TAVAN.balik);
    const yuzen = this.baliklar.map((f, i) => ({ f, i, p: yeniParca('balik'), ...elipsKutusu(f) }));
    this._kumeler = new Kumeler(yuzen, map);
    this._kadro = new Kadro(TAVAN.balik, yuzen);
  }

  adim() {}

  topla(L, tSn, b) {
    const Y = this._kumeler.guncelle(b.gorus), K = this._kadro;
    K.basla();
    for (let n = 0; n < Y.length; n++) {
      const { f, i, p } = Y[n];
      const a = f.faz + tSn * f.hiz + Math.sin(tSn * 0.7 + i) * 0.15;
      p.x = f.cx + f.rx * Math.cos(a);
      p.y = f.cy + f.ry * Math.sin(a);
      p.sira = p.y;
      if (!kutuda(b.gorus, p.x, p.y)) continue;
      p.kare = Math.floor(tSn * 5 + i) % 2;
      p.ayna = -Math.sin(a) * f.hiz > 0;      // cizim sola bakar; saga giderken aynalanir
      K.aday(Y[n]);
    }
    const S = K.sec(tSn);
    for (let n = 0; n < S.length; n++) {
      S[n].p.alfa = K.guc(S[n], tSn);
      L.suAlti.push(S[n].p);
    }
  }
}

/* ==========================================================================
 * ORDEKLER - anne + 2 yavru ayni elipste, arkasinda dumen suyu.
 * Dumen `zamanla` ile: dogum anindaki anne konumundan. Sayi tavani aile
 * basinadir (yarim aile cizilmez); cizilmeyen ailenin dumeni de olmaz.
 * ========================================================================== */
export class Ordekler {
  constructor({ ordekYollari, map = null, suIzi }) {
    const tavan = Math.floor(TAVAN.ordek / GECIKME.length);
    this.yollar = buyukHarita(map) ? ordekYollari : ordekYollari.slice(0, tavan);
    this.suIzi = suIzi;
    this.aileler = this.yollar.map((yol) => ({
      yol, saat: {}, parcalar: GECIKME.map((_, i) => yeniParca(i ? 'yavru' : 'ordek')), ...elipsKutusu(yol),
    }));
    this._kumeler = new Kumeler(this.aileler, map);
    this._kadro = new Kadro(tavan, this.aileler);
    this._yol = null;
    this._dogur = (td) => this._dumen(td);
  }

  adim(tSn, b) {
    const Y = this._kumeler.guncelle(b.gorus);
    for (let j = 0; j < Y.length; j++) {
      if (this._kumeler.buyuk && !Y[j].kadroda) continue;
      this._yol = Y[j].yol;
      zamanla(Y[j].saat, 'dumen', 0.45, tSn, this._dogur);
    }
  }

  _dumen(td) {
    const o = this._yol;
    const a = td * o.hiz;
    const x = o.cx + o.rx * Math.cos(a), y = o.cy + o.ry * Math.sin(a);
    const ayna = -Math.sin(a) * o.hiz > 0;
    this.suIzi(x - 8 * (ayna ? 1 : -1), y - 1, td);
  }

  topla(L, tSn, b) {
    const Y = this._kumeler.yakin, K = this._kadro;
    K.basla();
    for (let j = 0; j < Y.length; j++) {
      const o = Y[j].yol, P = Y[j].parcalar, yon = Math.sign(o.hiz);
      let gorunur = false;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        const a = tSn * o.hiz - GECIKME[i] * yon;
        p.x = o.cx + o.rx * Math.cos(a);
        p.y = o.cy + o.ry * Math.sin(a);
        p.sira = p.y;
        p.kare = Math.floor(tSn * 2 + i) % 2;
        p.ayna = -Math.sin(a) * o.hiz > 0;
        if (kutuda(b.gorus, p.x, p.y)) gorunur = true;
      }
      if (gorunur) K.aday(Y[j]);
    }
    const S = K.sec(tSn);
    for (let j = 0; j < S.length; j++) {
      const P = S[j].parcalar, guc = K.guc(S[j], tSn);
      for (let i = 0; i < P.length; i++) {
        P[i].alfa = guc;
        if (kutuda(b.gorus, P[i].x, P[i].y)) L.sirali.push(P[i]);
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
 * baska nilufer varsa 5-10 sn'de bir ona ziplar, inince su izi birakir. Buyuk
 * haritada her grubun kurbagasi var ve yalniz ZIPLA_PX icindeki nilufere ziplar.
 * Durum olay zamaninda ilerler (kare hizindan bagimsiz); her kurbaganin
 * kendi rastgele akisi var.
 * ========================================================================== */
export class Kurbagalar {
  constructor({ nesneler = [], map = null, suIzi, rng }) {
    this.suIzi = suIzi;
    const buyuk = buyukHarita(map);
    const otur = nesneler.filter((n) => n.props?.canli === 'nilufer')
      .map((n) => ({ x: n.x, y: n.y - n.h / 2 + 1, komsu: [] }));
    const gruplar = bagliGruplar(otur, NILUFER_BAG);
    this.kurbagalar = (buyuk ? gruplar : gruplar.slice(0, TAVAN.kurbaga)).map((grup) => {
      for (const a of grup) a.komsu = grup.filter((c) => c !== a && (!buyuk || Math.hypot(a.x - c.x, a.y - c.y) <= ZIPLA_PX));
      const r = tohumluRng((rng() * 2 ** 32) >>> 0), nil = grup[Math.floor(r() * grup.length)];
      return {
        ...sinirKutusu(grup, 10), rng: r, nil, from: nil,
        durum: 'otur', t0: 0, sonra: NaN, p: yeniParca('kurbaga'),
      };
    });
    this._kumeler = new Kumeler(this.kurbagalar, map);
    this._kadro = new Kadro(TAVAN.kurbaga, this.kurbagalar);
  }

  adim(tSn, b) {
    const Y = this._kumeler.guncelle(b.gorus);
    for (let j = 0; j < Y.length; j++) {
      const k = Y[j];
      // ilk adimda ve uyaninca: bulundugu niluferde oturur
      if (k.uyandi) { k.durum = 'otur'; k.sonra = tSn + aralik(k.rng, 5, 10); }
      for (;;) {
        if (k.durum === 'otur') {
          if (!k.nil.komsu.length || tSn < k.sonra) break;
          // ziplama `sonra` aninda baslar: gruptaki BASKA bir nilufer (tek cekilis)
          k.from = k.nil;
          k.nil = k.from.komsu[Math.floor(k.rng() * k.from.komsu.length)];
          k.durum = 'zipla';
          k.t0 = k.sonra;
        } else {
          const tInis = k.t0 + ZIPLA_SN;
          if (tSn < tInis) break;
          k.durum = 'otur';
          k.sonra = tInis + aralik(k.rng, 5, 10);
          const h = k.nil;
          if (tInis >= tSn - TELAFI_SN) this.suIzi(h.x, h.y + 2, tInis);
        }
      }
    }
  }

  topla(L, tSn, b) {
    const Y = this._kumeler.yakin, K = this._kadro;
    K.basla();
    for (let j = 0; j < Y.length; j++) {
      const k = Y[j], p = k.p;
      if (k.durum === 'otur') {
        const h = k.nil;
        p.x = h.x;
        p.y = h.y;
        p.sira = h.y;
        p.kare = (tSn % 2.6) < 0.35 ? 1 : 0;
      } else {
        const q = Math.min(1, (tSn - k.t0) / ZIPLA_SN), a = k.from, h = k.nil;
        const zemin = a.y + (h.y - a.y) * q;
        p.x = a.x + (h.x - a.x) * q;
        p.y = zemin - Math.sin(Math.PI * q) * 9;
        p.sira = zemin;
        p.kare = 2;
      }
      if (kutuda(b.gorus, p.x, p.y)) K.aday(k);
    }
    const S = K.sec(tSn);
    for (let j = 0; j < S.length; j++) {
      S[j].p.alfa = K.guc(S[j], tSn);
      L.sirali.push(S[j].p);
    }
  }
}
