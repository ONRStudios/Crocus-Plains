/**
 * client/js/canli/kara.js
 * ---------------------------------------------------------------------------
 * KARA CANLILARI - serce, kelebek, yusufcuk. Davranislar taslaktan
 * (docs/.../dunya-taslak/index.html).
 *
 * Her sinif bir Sistem: `adim(tSn, b)` durumu ilerletir, `topla(L, tSn, b)`
 * gorunenleri cizim listelerine koyar. DOM yok; node testleri sahte saatle
 * surer.
 *
 * YERLER koda yazilmaz: kus alanlari haritanin `canli` katmanindan, cicek ve
 * sazlar `canli: kelebek` / `canli: yusufcuk` ozellikli nesnelerden gelir;
 * kati kare haritanin carpisma katmanindan okunur.
 *
 * Kare hizindan bagimsizlik: serce ve yusufcugun durum makinesi KENDI olay
 * zamanlarinda ilerler (gizli panel saniyede birkac kare cizse de ayni olay
 * dizisi); her birinin kendi tohumlu rastgele akisi var. Konumlar olay
 * zamanindan itibaren t'nin kapali fonksiyonu. Kelebek tamamen t'nin
 * fonksiyonu (durum yok).
 *
 * Sicak dongu: kare basina dizi/nesne uretilmez; her canli kendi kalici
 * Parca'sini gunceller.
 *
 * Buyuk haritada (izgara.js) secim hucre basina, sayi tavani ekran basinadir;
 * goruse uzak canli uyur.
 * ---------------------------------------------------------------------------
 */
import { hash, fazOf } from '/shared/nesne.js';
import { TAVAN, kutuda, aralik, tohumluRng } from './zaman.js';
import { Kumeler, Kadro, buyukHarita, hucrelereBol } from './izgara.js';

/** Kalici Parca (kurulusta bir kez). */
const yeniParca = (ad) => ({ ad, kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 });

/* --- serce sabitleri (taslak) --- */
const GAGA_SN = 0.35;
const SEKME_SN = 0.22;
const SEKME_YUKSEK = 3;
const UCUS_SN = 3.5;
/** Ucusun son / inisin ilk SOLMA sn'sinde serce ve golgesi solar (havada yok olma/belirme yok). */
const SOLMA_UCUS = 0.6;
const SOLMA_INIS = 0.5;
const YUKSELME = 26;           // px/sn
const INIS_SN = 2.6;
const INIS_YUKSEK = 70;
const INIS_YATAY = 220;
const INIS_DIKEY = 30;
/** Inis yeri en yakin yuruyenden en az bu kadar uzak (px). */
const INIS_UZAK = 60;
/** Hareketli yuruyen bu yaricapta, duran yuruyen KACIS_DURAN'da kacirir (px). */
const KACIS_HAREKETLI = 30;
const KACIS_DURAN = 14;
/** Son adimi bundan eski yuruyen "duruyor" sayilir (sn). */
const DURAN_SN = 0.4;
/** Kati olmayan nokta arama denemesi. */
const NOKTA_DENEME = 24;
/** Kalkan ve inen serce alanindan en cok bu kadar uzaklasir (px): kume payi. */
const UCUS_PAY = 260;
/** Ilk kalkis kademeli (taslak 10 + i * 7): alandaki k. serce t0 + 10 + 7k + 0-3 sn'de. */
const ILK_KALKIS = 10;
const ILK_ARA = 7;
const ILK_OYNA = 3;

/* ==========================================================================
 * SERCELER - kus alanlarinda gagalar, seker, doner. Yuruyen yaklasinca
 * (hareketliyse 30, duruyorsa 14 px) ters yone kacar; kendiliginden de
 * inisten 12-26 sn sonra kalkar (ilk kalkis alan icinde kademeli: bir alan
 * birden bosalmaz). Ucar (3.5 sn), gorunmez bekler (4-9 sn), sonra
 * rastgele bir alanda, kati olmayan ve yuruyene uzak bir kareye konar (2.6 sn).
 * Buyuk haritada bir hucrenin alanlari bir suru: serce yalniz surusunun
 * alanlarina konar, suru birlikte uyur.
 *
 * Durumlar: yer -> kalk -> bekle -> in -> yer. `tDurum` o durumun baslangici.
 * ========================================================================== */
export class Serceler {
  constructor({ kusAlanlari = [], map = null, rng }) {
    this.alanlar = kusAlanlari;
    this.map = map;
    this.serceler = [];
    const buyuk = buyukHarita(map), suruler = [], suruOf = [];
    const merkezler = kusAlanlari.map((A, a) => ({ a, x: A.x + A.w / 2, y: A.y + A.h / 2 }));
    for (const grup of hucrelereBol(merkezler, map)) {
      const A = grup.map((q) => kusAlanlari[q.a]);
      const s = {
        alanlar: grup.map((q) => q.a), serceler: [],
        x0: Math.min(...A.map((q) => q.x)) - UCUS_PAY, y0: Math.min(...A.map((q) => q.y)) - UCUS_PAY,
        x1: Math.max(...A.map((q) => q.x + q.w)) + UCUS_PAY, y1: Math.max(...A.map((q) => q.y + q.h)) + UCUS_PAY,
      };
      suruler.push(s);
      for (const q of grup) suruOf[q.a] = s;
    }
    for (let a = 0; a < kusAlanlari.length; a++) {
      for (let j = 0; j < kusAlanlari[a].sayi && (buyuk ? j : this.serceler.length) < TAVAN.serce; j++) {
        const r = tohumluRng((rng() * 2 ** 32) >>> 0);
        const k = {
          rng: r, alan: a, suru: suruOf[a], alanSira: j, durum: 'yer', tDurum: NaN,
          // yer: taban konum + surmekte olan sekme
          bx: 0, by: 0, hdx: 0, hdy: 0, ht0: NaN, gagaBitis: -Infinity, sonra: NaN, kalkis: NaN, ayna: false,
          // kalk: kalkis noktasi ve hiz
          x0: 0, y0: 0, h0: 0, vx: 0, vy: 0,
          // bekle / in
          donus: NaN, hx: 0, hy: 0, sx: 0, sy: 0,
          // son hesaplanan yer izdusumu ve yukseklik
          x: 0, y: 0, h: 0,
          p: yeniParca('serce'), g: yeniParca('kus_golge'),
        };
        this._alanNoktasi(kusAlanlari[a], r, k);
        k.bx = k.hx; k.by = k.hy; k.x = k.bx; k.y = k.by;
        k.ayna = r() < 0.5;
        this.serceler.push(k);
        k.suru.serceler.push(k);
      }
    }
    this._kumeler = new Kumeler(suruler, map);
    this._kadro = new Kadro(TAVAN.serce, this.serceler);
  }

  _kati(x, y) { return this.map?.isSolidPixel ? this.map.isSolidPixel(x, y) : false; }

  /** Alanda kati olmayan rastgele nokta -> k.hx, k.hy (yoksa alanin ortasi). */
  _alanNoktasi(A, r, k) {
    for (let d = 0; d < NOKTA_DENEME; d++) {
      const x = A.x + r() * A.w, y = A.y + r() * A.h;
      if (this._kati(x, y)) continue;
      k.hx = x; k.hy = y;
      return;
    }
    k.hx = A.x + A.w / 2; k.hy = A.y + A.h / 2;
  }

  adim(tSn, b) {
    const U = this._kumeler.guncelle(b.gorus), Y = b.yuruyenler;
    for (let s = 0; s < U.length; s++) {
      const S = U[s].serceler;
      for (let i = 0; i < S.length; i++) {
        const k = S[i];
        if (U[s].uyandi) this._basla(k, tSn);
        this._olaylar(k, tSn, Y);
        if (k.durum === 'yer' && Y.length) this._kacis(k, tSn, Y);
      }
    }
  }

  /** Ilk adimda ve uyaninca: son kondugu yerde, yerde; ilk kalkis kademeli. */
  _basla(k, tSn) {
    k.durum = 'yer'; k.tDurum = tSn;
    k.bx = k.hx; k.by = k.hy; k.hdx = 0; k.hdy = 0; k.ht0 = NaN; k.gagaBitis = -Infinity;
    k.sonra = tSn + aralik(k.rng, 0.5, 1.6);
    k.kalkis = tSn + ILK_KALKIS + k.alanSira * ILK_ARA + aralik(k.rng, 0, ILK_OYNA);
  }

  /** tSn'ye kadar birikmis olaylari kendi zamanlarinda, sirayla isler. */
  _olaylar(k, tSn, Y) {
    for (;;) {
      if (k.durum === 'yer') {
        if (k.kalkis <= k.sonra) {
          if (k.kalkis > tSn) return;
          this._kalk(k, k.kalkis, k.rng() < 0.5 ? -1 : 1, false);
        } else {
          if (k.sonra > tSn) return;
          this._eylem(k, k.sonra);
        }
      } else if (k.durum === 'kalk') {
        const te = k.tDurum + UCUS_SN;
        if (te > tSn) return;
        k.durum = 'bekle'; k.tDurum = te;
        k.donus = te + aralik(k.rng, 4, 9);
      } else if (k.durum === 'bekle') {
        if (k.donus > tSn) return;
        this._inisBasla(k, k.donus, Y);
      } else {
        const te = k.tDurum + INIS_SN;
        if (te > tSn) return;
        k.durum = 'yer'; k.tDurum = te;
        k.bx = k.hx; k.by = k.hy; k.hdx = 0; k.hdy = 0; k.ht0 = NaN; k.gagaBitis = -Infinity;
        k.kalkis = te + aralik(k.rng, 12, 26);
        k.sonra = te + aralik(k.rng, 0.5, 1.6);
      }
    }
  }

  /** Yerde bir eylem (te aninda): %40 gaga, %45 sekme, kalani donus. */
  _eylem(k, te) {
    // onceki sekme coktan bitti (eylem araligi >= 0.5 > SEKME_SN): tabana yaz
    k.bx += k.hdx; k.by += k.hdy; k.hdx = 0; k.hdy = 0; k.ht0 = NaN;
    const r = k.rng, z = r();
    if (z < 0.4) k.gagaBitis = te + GAGA_SN;
    else if (z < 0.85) {
      let dx = aralik(r, -8, 8), dy = aralik(r, -4, 4);
      // alanin icinde kal: disari sekecekse ters yone seker
      const A = this.alanlar[k.alan];
      if (k.bx + dx < A.x || k.bx + dx > A.x + A.w) dx = -dx;
      if (k.by + dy < A.y || k.by + dy > A.y + A.h) dy = -dy;
      k.ayna = dx > 0;                                  // cizim sola bakar
      if (!this._kati(k.bx + dx, k.by + dy)) { k.hdx = dx; k.hdy = dy; k.ht0 = te; }
    } else k.ayna = !k.ayna;
    k.sonra = te + aralik(r, 0.5, 1.6);
  }

  /** te aninda havalanir; yon -1/1, kacis ise daha hizli. */
  _kalk(k, te, yon, kacis) {
    this._yerKonum(k, te);                              // sekmenin ortasinda da kalkabilir
    k.x0 = k.x; k.y0 = k.y; k.h0 = k.h;
    const r = k.rng;
    k.vx = yon * (kacis ? aralik(r, 58, 72) : aralik(r, 45, 60));
    k.vy = aralik(r, -16, -6);
    k.ayna = k.vx > 0;
    k.durum = 'kalk'; k.tDurum = te;
    k.hdx = 0; k.hdy = 0; k.ht0 = NaN; k.gagaBitis = -Infinity;
  }

  /** Yerdeyken: herhangi bir yuruyen yaricapina girdiyse ondan uzaga kacar. */
  _kacis(k, tSn, Y) {
    this._yerKonum(k, tSn);
    for (let i = 0; i < Y.length; i++) {
      const y = Y[i];
      const r = tSn - y.sonHareket < DURAN_SN ? KACIS_HAREKETLI : KACIS_DURAN;
      const dx = k.x - y.x, dy = k.y - y.y;
      if (dx * dx + dy * dy < r * r) { this._kalk(k, tSn, Math.sign(dx) || 1, true); return; }
    }
  }

  /**
   * Inis hedefi: surusunun rastgele bir alaninda, kati olmayan, en yakin yuruyene
   * INIS_UZAK'tan uzak bir nokta (yoksa ilk kati olmayan nokta). Kus hedefin
   * 220 px yaninda, 30 px yukarisinda belirir, 70 px yukseklikten suzulur.
   */
  _inisBasla(k, te, Y) {
    const r = k.rng, A = this.alanlar, S = k.suru.alanlar;
    let yedek = false;
    for (let d = 0; d < NOKTA_DENEME; d++) {
      const a = S[Math.floor(r() * S.length)], al = A[a];
      const x = al.x + r() * al.w, y = al.y + r() * al.h;
      if (this._kati(x, y)) continue;
      const uzak = yuruyeneUzak(Y, x, y, INIS_UZAK);
      if (uzak || !yedek) { k.alan = a; k.hx = x; k.hy = y; yedek = true; }
      if (uzak) break;
    }
    if (!yedek) { const al = A[k.alan]; k.hx = al.x + al.w / 2; k.hy = al.y + al.h / 2; }
    const yon = r() < 0.5 ? -1 : 1;
    k.sx = k.hx + yon * INIS_YATAY;
    k.sy = k.hy - INIS_DIKEY;
    k.ayna = yon < 0;                                   // soldan gelen saga bakar
    k.durum = 'in'; k.tDurum = te;
  }

  /** Yerdeki konum (sekme ara konumu dahil) -> k.x, k.y, k.h. */
  _yerKonum(k, t) {
    let q = (t - k.ht0) / SEKME_SN;
    if (!(q > 0)) q = 0;                                // sekme yok (NaN) ya da baslamadi
    else if (q > 1) q = 1;
    k.x = k.bx + k.hdx * q;
    k.y = k.by + k.hdy * q;
    k.h = q > 0 && q < 1 ? Math.sin(Math.PI * q) * SEKME_YUKSEK : 0;
  }

  /** Havadaki konum (kapali fonksiyon) -> k.x, k.y, k.h. */
  _havaKonum(k, t) {
    if (k.durum === 'kalk') {
      const s = t - k.tDurum;
      k.x = k.x0 + k.vx * s;
      k.y = k.y0 + k.vy * s;
      k.h = k.h0 + YUKSELME * s;
    } else {
      const q = Math.min(1, (t - k.tDurum) / INIS_SN), e = 1 - (1 - q) * (1 - q);
      k.x = k.sx + (k.hx - k.sx) * e;
      k.y = k.sy + (k.hy - k.sy) * e;
      k.h = INIS_YUKSEK * (1 - e);
    }
  }

  topla(L, tSn, b) {
    const g = b.gorus, U = this._kumeler.yakin, K = this._kadro;
    K.basla();
    for (let s = 0; s < U.length; s++) {
      const S = U[s].serceler;
      for (let i = 0; i < S.length; i++) if (this._gorunur(S[i], tSn, g)) K.aday(S[i]);
    }
    const C = K.sec(tSn);
    for (let i = 0; i < C.length; i++) {
      const k = C[i], p = k.p, gl = k.g, guc = K.guc(k, tSn);
      p.alfa *= guc; gl.alfa *= guc;
      if (k.durum === 'yer') {
        L.sirali.push(p);
        if (k.h > 0) L.yer.push(gl);                    // sekerken golgesi (taslak)
      } else {
        if (kutuda(g, p.x, p.y)) L.hava.push(p);
        if (kutuda(g, gl.x, gl.y)) L.yer.push(gl);
      }
    }
  }

  /** Sercenin ve golgesinin Parca'sini yazar; ikisinden biri goruste mi? */
  _gorunur(k, tSn, g) {
    if (k.durum === 'bekle') return false;              // gorus disinda bir yerde
    const p = k.p, gl = k.g;
    let alfa = 1;
    if (k.durum === 'yer') {
      this._yerKonum(k, tSn);
      p.kare = tSn < k.gagaBitis ? 1 : 0;
    } else {
      this._havaKonum(k, tSn);
      p.kare = 2 + (Math.floor(tSn * 12) % 2);
      // kapali fonksiyonlu solma: kalkista sonda sonuyor, inista basta beliriyor
      alfa = k.durum === 'kalk' ? (UCUS_SN - (tSn - k.tDurum)) / SOLMA_UCUS : (tSn - k.tDurum) / SOLMA_INIS;
      alfa = alfa < 0 ? 0 : alfa > 1 ? 1 : alfa;
    }
    p.alfa = alfa; gl.alfa = alfa;
    p.x = k.x; p.y = k.y - k.h; p.sira = k.y; p.ayna = k.ayna;
    gl.x = k.x; gl.y = k.y; gl.sira = k.y;
    return kutuda(g, gl.x, gl.y) || (k.durum !== 'yer' && kutuda(g, p.x, p.y));
  }
}

/** Butun yuruyenler (x, y)'den r'den uzak mi? */
function yuruyeneUzak(Y, x, y, r) {
  for (let i = 0; i < Y.length; i++) {
    const dx = Y[i].x - x, dy = Y[i].y - y;
    if (dx * dx + dy * dy <= r * r) return false;
  }
  return true;
}

/* ==========================================================================
 * KELEBEKLER - `canli: kelebek` ciceklerin bir kismi (hash'e gore, belirli;
 * her hucrede hash sirasiyla en cok TAVAN.kelebek) cicegin ustunde suzulur.
 * Durum yok: konum t'nin fonksiyonu, her istemcide ayni kelebek ayni yerde.
 * ========================================================================== */
const KELEBEK_ORAN = 0.12;
const KELEBEK_RENK = ['t', 'm', 'b'];
/** Cicegin cevresinde en genis salinim (px). */
const KELEBEK_PAY = 26;

export class Kelebekler {
  constructor({ nesneler = [], map = null }) {
    const sirala = (l) => l.sort((a, b) => hash(a.id, 11) - hash(b.id, 11));
    const adaylar = nesneler.filter((n) => n.props?.canli === 'kelebek' && hash(n.id, 11) < KELEBEK_ORAN);
    // sonda bir daha siralanir: ekran tavani dolarsa hucreler esit pay alir
    const secilen = sirala(hucrelereBol(adaylar, map).flatMap((l) => sirala(l).slice(0, TAVAN.kelebek)));
    this.kelebekler = secilen.map((n) => ({
      cicek: n,
      x0: n.x - KELEBEK_PAY, y0: n.y - 12 - KELEBEK_PAY, x1: n.x + KELEBEK_PAY, y1: n.y - 12 + KELEBEK_PAY,
      faz: Number.isFinite(n.faz) ? n.faz : fazOf(n.id),
      p: yeniParca(`kelebek_${KELEBEK_RENK[Math.floor(hash(n.id, 12) * 3)]}`),
    }));
    this._kumeler = new Kumeler(this.kelebekler, map);
    this._kadro = new Kadro(TAVAN.kelebek, this.kelebekler);
  }

  adim() {}

  topla(L, tSn, b) {
    const Y = this._kumeler.guncelle(b.gorus), K = this._kadro;
    K.basla();
    for (let i = 0; i < Y.length; i++) {
      const k = Y[i], n = k.cicek, f = k.faz, p = k.p;
      p.x = n.x + Math.sin(tSn * 0.7 + f) * 20 + Math.sin(tSn * 1.9 + f) * 5;
      p.y = n.y - 12 + Math.cos(tSn * 1.1 + f) * 9 + Math.sin(tSn * 3.3 + f) * 2;
      p.sira = p.y;
      if (!kutuda(b.gorus, p.x, p.y)) continue;
      p.kare = Math.floor(tSn * 9 + f) % 2;
      K.aday(k);
    }
    const S = K.sec(tSn);
    for (let i = 0; i < S.length; i++) {
      S[i].p.alfa = K.guc(S[i], tSn);
      L.hava.push(S[i].p);
    }
  }
}

/* ==========================================================================
 * YUSUFCUKLAR - `canli: yusufcuk` sazlarin 8'de biri kadar (en cok
 * TAVAN.yusufcuk) yusufcuk; ev sazlari hash sirasiyla. Sazin ustunde asili
 * titrer, 1-3.5 sn'de bir 96 px icindeki baska bir saza 0.45 sn'de atilir
 * (komsu yoksa yerinde kalir). Buyuk haritada secim ve komsuluk hucre icindedir.
 * ========================================================================== */
const ATILIS_PX = 96;
const ATILIS_SN = 0.45;
const SAZ_USTU = 18;

export class Yusufcuklar {
  constructor({ nesneler = [], map = null, rng }) {
    // Saz ve komsulari kurulusta bir kez (atilis yalniz 96 px icine)
    this.sazlar = nesneler.filter((n) => n.props?.canli === 'yusufcuk')
      .map((n) => ({ id: n.id, x: n.x, y: n.y, faz: Number.isFinite(n.faz) ? n.faz : fazOf(n.id), komsu: [] }));
    this.yusufcuklar = [];
    const sazliklar = hucrelereBol(this.sazlar, map).map((l) => this._sazlik(l, rng));
    this._kumeler = new Kumeler(sazliklar, map);
    this._kadro = new Kadro(TAVAN.yusufcuk, this.yusufcuklar);
  }

  /** Bir hucrenin sazlari: komsuluk, evler ve yusufcuklari; birlikte uyuyan kume. */
  _sazlik(sazlar, rng) {
    const s = { yusufcuklar: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const a of sazlar) {
      for (const c of sazlar) if (c !== a && Math.hypot(a.x - c.x, a.y - c.y) <= ATILIS_PX) a.komsu.push(c);
      s.x0 = Math.min(s.x0, a.x); s.x1 = Math.max(s.x1, a.x);
      s.y0 = Math.min(s.y0, a.y - SAZ_USTU); s.y1 = Math.max(s.y1, a.y);
    }
    const sayi = Math.min(TAVAN.yusufcuk, Math.ceil(sazlar.length / 8));
    const evler = sazlar.slice().sort((a, b) => hash(a.id, 13) - hash(b.id, 13)).slice(0, sayi);
    s.yusufcuklar = evler.map((ev) => ({
      rng: tohumluRng((rng() * 2 ** 32) >>> 0),
      // titreme fazi ev sazindan: yusufcuklar ayni anda ayni yone kipirdamaz
      faz: ev.faz, saz: ev, onceki: ev, durum: 'asili', tDurum: NaN, bitis: NaN, ayna: false,
      p: yeniParca('yusufcuk'),
    }));
    this.yusufcuklar.push(...s.yusufcuklar);
    return s;
  }

  adim(tSn, b) {
    const U = this._kumeler.guncelle(b.gorus);
    for (let s = 0; s < U.length; s++) {
      const Y = U[s].yusufcuklar;
      for (let i = 0; i < Y.length; i++) {
        // ilk adimda ve uyaninca: bulundugu sazda asili
        if (U[s].uyandi) { Y[i].durum = 'asili'; Y[i].tDurum = tSn; Y[i].bitis = tSn + aralik(Y[i].rng, 1, 3.5); }
        this._olaylar(Y[i], tSn);
      }
    }
  }

  /** tSn'ye kadar birikmis olaylari kendi zamanlarinda isler. */
  _olaylar(y, tSn) {
    for (;;) {
      if (y.durum === 'asili') {
        if (y.bitis > tSn) return;
        const K = y.saz.komsu;
        if (!K.length) { y.bitis += aralik(y.rng, 1, 3.5); continue; }   // komsu yok: yerinde
        y.onceki = y.saz;
        y.saz = K[Math.floor(y.rng() * K.length)];
        // cizim sola bakar (tools/dunya/canli.js): saga atilirken aynalanir
        y.ayna = y.saz.x > y.onceki.x;
        y.durum = 'atil'; y.tDurum = y.bitis;
      } else {
        const te = y.tDurum + ATILIS_SN;
        if (te > tSn) return;
        y.durum = 'asili'; y.tDurum = te;
        y.bitis = te + aralik(y.rng, 1, 3.5);
      }
    }
  }

  topla(L, tSn, b) {
    const U = this._kumeler.yakin, K = this._kadro;
    K.basla();
    for (let s = 0; s < U.length; s++) {
      const Y = U[s].yusufcuklar;
      for (let i = 0; i < Y.length; i++) {
        this._konum(Y[i], tSn);
        if (kutuda(b.gorus, Y[i].p.x, Y[i].p.y)) K.aday(Y[i]);
      }
    }
    const S = K.sec(tSn);
    for (let i = 0; i < S.length; i++) {
      S[i].p.kare = Math.floor(tSn * 24) % 2;
      S[i].p.alfa = K.guc(S[i], tSn);
      L.hava.push(S[i].p);
    }
  }

  _konum(y, tSn) {
    const s = y.saz, p = y.p;
    let bx = s.x, by = s.y;
    if (y.durum === 'atil') {
      // iki sazin titreme noktasi arasinda smoothstep: iki ucta da kesintisiz
      const q = Math.min(1, (tSn - y.tDurum) / ATILIS_SN), e = q * q * (3 - 2 * q), a = y.onceki;
      bx = a.x + (s.x - a.x) * e;
      by = a.y + (s.y - a.y) * e;
    }
    p.x = bx + Math.sin(tSn * 6 + y.faz) * 1.2;
    p.y = by - SAZ_USTU + Math.cos(tSn * 4.3 + y.faz) * 1;
    p.sira = p.y;
    p.ayna = y.ayna;
  }
}
