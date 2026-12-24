/**
 * client/js/canli/hava.js
 * ---------------------------------------------------------------------------
 * HAVA CANLILARI - dusen yaprak, karahindiba tohumu, bulut golgesi, baca
 * dumani. Davranislar taslaktan (docs/.../dunya-taslak/index.html).
 *
 * Her sinif bir Sistem: `adim(tSn, b)` dogurur / eskiyeni atar, `topla(L, tSn,
 * b)` gorunenleri cizim listelerine koyar. DOM yok; node testleri sahte saatle
 * surer.
 *
 * YERLER koda yazilmaz: yaprak kaynaklari `canli: yaprak|tac` ozellikli agac
 * nesneleri ile renderer'in verdigi kaynak agaclari (b.agaclar), tohum
 * kaynaklari `canli: tohum` ciceklerdir; baca noktasi bina nesnesinin
 * `bacaX`/`bacaY` ozelliginden gelir.
 *
 * Kare hizindan bagimsizlik: dogum `zamanla` ile (gecen sure kadar telafi, en
 * cok TELAFI_SN); parcacik konumu yasin kapali fonksiyonu; bulut t'nin
 * fonksiyonu. Her parcacik tek bir kalici nesnedir (Parca + yasam alanlari):
 * dogumda bir kez yaratilir, topla'da yalniz guncellenir.
 * ---------------------------------------------------------------------------
 */
import { hash } from '/shared/nesne.js';
import { TAVAN, Havuz, zamanla, kutuda, aralik, sec } from './zaman.js';
import { KaynakIzgara, buyukHarita } from './izgara.js';

const YAPRAK_RENK = ['yaprak_t', 'yaprak_y', 'yaprak_h'];
const YAPRAK_ARA = 0.3;
const TOHUM_ARA = 0.9;
const DUMAN_ARA = 0.55;
const BULUT_W = 140;
const BULUT_H = 64;
/** Bulut basina dusen dunya alani (px2). */
const BULUT_ALAN = 160000;
/**
 * Buyuk haritada tekrar eden bulut dokusu (px): icinde TAVAN.bulut golge.
 * Siklik kasabadaki gibi: 5 golge / ((1024 + 180) x 768 px'lik yol).
 */
const DOKU_EN = 1480;
const DOKU_BOY = 1000;

/** Bu kaynak (nesne tanimi + durum) yaprak dokebilir mi? Tukenmis kutuk dokmez. */
export const agacKaynagiMi = (def, durum) => def?.sallan === 'agac' && durum !== 'empty';

/** Kalici parcacik: Parca alanlari + yasam alanlari. */
const parcacik = (ad, x0, y0, t0, omur, faz) => ({
  ad, kare: 0, x: x0, y: y0, ayna: false, alfa: 1, sira: y0, x0, y0, t0, omur, faz, dusus: 0,
});

/**
 * Gorus kutusundaki kaynaklardan rastgele birini `cikti`ya yazar (nesne
 * kaynaklarinin izgarasi A: { x, y (tac ortasi), w, tac }; entity agaclari B:
 * { x, y (ayak), w, h }; kutu = (x, y - h*0.6, w*0.6)). Iki turda sayar ve
 * secer: dizi/nesne uretmez. Kaynak yoksa false.
 */
function gorunenSec(rng, g, A, B, cikti) {
  const na = A.say(g);
  let n = na;
  for (let i = 0; i < B.length; i++) if (kutuda(g, B[i].x, B[i].y - B[i].h * 0.6)) n++;
  if (n === 0) return false;
  let k = Math.floor(rng() * n);
  if (k < na) {
    const s = A.bul(g, k);
    cikti.x = s.x; cikti.y = s.y; cikti.w = s.w; cikti.tac = s.tac;
    return true;
  }
  k -= na;
  for (let i = 0; i < B.length; i++) {
    if (!kutuda(g, B[i].x, B[i].y - B[i].h * 0.6) || k-- !== 0) continue;
    cikti.x = B[i].x; cikti.y = B[i].y - B[i].h * 0.6; cikti.w = B[i].w * 0.6; cikti.tac = false;
    return true;
  }
  return false;
}

const BOS = [];
/** `a`nin [bas, bas + boy) araligina dusen kopyasi. */
const sar = (a, bas, boy) => bas + ((((a - bas) % boy) + boy) % boy);

/* ==========================================================================
 * YAPRAKLAR - agac tacindan 0.3 sn'de bir (tek saat) gorustekilerden rastgele
 * biri yaprak dokar. Yaprak yalpalayarak ve saga suruklenerek duser; sonda
 * solar. `tac` (pembe agac) ayri bir resimdir.
 * ========================================================================== */
export class Yapraklar {
  constructor({ nesneler = [], rng }) {
    this.rng = rng;
    this.saat = {};
    this._k = { x: 0, y: 0, w: 0, tac: false };
    this._b = null;
    this._dogur = (t) => this._dogum(t);
    this.havuz = new Havuz(TAVAN.yaprak);
    // statik kaynaklar kurulusta bir kez: { x, y (tac ortasi), w, tac }
    this.kaynaklar = [];
    for (const n of nesneler) {
      const c = n.props?.canli;
      if (c === 'yaprak' || c === 'tac') this.kaynaklar.push({ x: n.x, y: n.y - n.h * 0.6, w: n.w * 0.6, tac: c === 'tac' });
    }
    this._izgara = new KaynakIzgara(this.kaynaklar);
  }

  adim(tSn, b) {
    this.havuz.temizle(tSn);
    this._b = b;
    zamanla(this.saat, 'yaprak', YAPRAK_ARA, tSn, this._dogur);
  }

  _dogum(t) {
    const r = this.rng, b = this._b, k = this._k;
    if (!gorunenSec(r, b.gorus, this._izgara, b.agaclar || BOS, k)) return;
    const p = parcacik(k.tac ? 'tac' : sec(r, YAPRAK_RENK),
      k.x + (r() - 0.5) * k.w, k.y + (r() - 0.5) * 8, t, aralik(r, 3.2, 4.4), r() * 6);
    p.dusus = aralik(r, 9, 15);
    this.havuz.ekle(p);
  }

  topla(L, tSn, b) {
    const D = this.havuz.dizi, g = b.gorus;
    for (let i = 0; i < D.length; i++) {
      const p = D[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      p.x = p.x0 + Math.sin(yas * 2.2 + p.faz) * 6 + yas * 5;
      p.y = p.y0 + yas * p.dusus;
      p.sira = p.y;
      if (!kutuda(g, p.x, p.y)) continue;
      p.kare = Math.floor(yas * 6 + p.faz) % 4;
      p.alfa = Math.min(1, (p.omur - yas) * 1.5);
      L.hava.push(p);
    }
  }
}

/* ==========================================================================
 * TOHUMLAR - `canli: tohum` karahindibalardan 0.9 sn'de bir, gorustekilerden
 * rastgele biri tohum salar; tohum saga ve yukari suzulur, solar.
 * ========================================================================== */
export class Tohumlar {
  constructor({ nesneler = [], rng }) {
    this.rng = rng;
    this.saat = {};
    this.havuz = new Havuz(TAVAN.tohum);
    this._g = null;
    this._dogur = (t) => this._dogum(t);
    // dogum noktasi (n.x, n.y - n.h + 2) kurulusta bir kez
    this.kaynaklar = [];
    for (const n of nesneler) if (n.props?.canli === 'tohum') this.kaynaklar.push({ x: n.x, y: n.y - n.h + 2 });
    this._izgara = new KaynakIzgara(this.kaynaklar);
  }

  adim(tSn, b) {
    this.havuz.temizle(tSn);
    this._g = b.gorus;
    zamanla(this.saat, 'tohum', TOHUM_ARA, tSn, this._dogur);
  }

  _dogum(t) {
    const r = this.rng, g = this._g, n = this._izgara.say(g);
    if (n === 0) return;
    const s = this._izgara.bul(g, Math.floor(r() * n));
    this.havuz.ekle(parcacik('tohum', s.x, s.y, t, aralik(r, 7, 10), r() * 6));
  }

  topla(L, tSn, b) {
    const D = this.havuz.dizi, g = b.gorus;
    for (let i = 0; i < D.length; i++) {
      const p = D[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      p.x = p.x0 + yas * 7 + Math.sin(yas * 1.3 + p.faz) * 4;
      p.y = p.y0 - yas * 2.4 + Math.sin(yas * 2.1 + p.faz) * 2;
      p.sira = p.y;
      if (!kutuda(g, p.x, p.y)) continue;
      p.kare = Math.floor(yas * 2) % 2;
      p.alfa = Math.min(1, yas * 2, (p.omur - yas) / 1.5);
      L.hava.push(p);
    }
  }
}

/* ==========================================================================
 * BULUTLAR - dunya alanina gore sayili (1 / 160000 px2, en az 2, en cok
 * TAVAN.bulut) bulut golgesi; her biri sabit bir y bandinda saga kayar,
 * kenarda sarar. Durum yok: konum t'nin fonksiyonu. Yalniz disarida.
 * `genislik`/`yukseklik` = bulutlarin dolastigi alan (dunya px).
 *
 * Buyuk haritada ayni golgeler DOKU_EN x DOKU_BOY'luk bir doku olur; her golge
 * gorusun oldugu tekrarda cizilir. Dunyadaki yeri kameraya bagli degildir:
 * yalniz gorus disindayken oteki tekrara gecer.
 * ========================================================================== */
export class Bulutlar {
  constructor({ genislik, yukseklik }) {
    this.genislik = genislik;
    this._buyuk = buyukHarita({ pixelWidth: genislik, pixelHeight: yukseklik });
    const sayi = Math.min(TAVAN.bulut, Math.max(2, Math.round(genislik * yukseklik / BULUT_ALAN)));
    this.bulutlar = [];
    for (let i = 0; i < sayi; i++) {
      this.bulutlar.push({
        y: (i + hash(i, 21)) / sayi * (this._buyuk ? DOKU_BOY : yukseklik) - 32,
        hiz: 4 + hash(i, 22),
        ofs: hash(i, 23) * (this._buyuk ? DOKU_EN : genislik + 180),
        p: { ad: 'bulut', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 },
      });
    }
  }

  adim() {}

  topla(L, tSn, b) {
    if (!b.ortam?.disari) return;
    const g = b.gorus, B = this.bulutlar, W = this.genislik;
    // gorus dokudan genisse tekrar gorus kadar buyur: ekranda bir golge bir kez
    const en = Math.max(DOKU_EN, g.x1 - g.x0 + BULUT_W), boy = Math.max(DOKU_BOY, g.y1 - g.y0 + BULUT_H);
    for (let i = 0; i < B.length; i++) {
      const c = B[i], p = c.p;
      if (this._buyuk) {
        p.x = sar(tSn * c.hiz + c.ofs, g.x0 - BULUT_W, en);
        p.y = sar(c.y, g.y0 - BULUT_H, boy);
      } else {
        p.x = ((tSn * c.hiz + c.ofs) % (W + BULUT_W + 40)) - BULUT_W - 20;
        p.y = c.y;
      }
      if (p.x + BULUT_W < g.x0 || p.x > g.x1 || p.y + BULUT_H < g.y0 || p.y > g.y1) continue;
      p.sira = p.y;
      L.bulut.push(p);
    }
  }
}

/* ==========================================================================
 * DUMANLAR - `bacaX`/`bacaY` ozellikli binalarin bacasindan, baca basina
 * 0.55 sn'de bir (yalniz baca gorustuyse) duman; yukselir, saga savrulur, solar.
 * Aynali (flipX) binada baca noktasi da aynalanir.
 * ========================================================================== */
export class Dumanlar {
  constructor({ nesneler = [], rng }) {
    this.rng = rng;
    this.saat = {};
    this.havuz = new Havuz(TAVAN.duman);
    this._c = null;                       // dogurulan baca (zamanla oncesi kurulur)
    this._dogur = (t) => this.havuz.ekle(parcacik('duman', this._c.x, this._c.y, t, 3, this.rng() * 6));
    this.bacalar = [];
    for (const n of nesneler) {
      const p = n.props;
      if (p?.bacaX === undefined || p?.bacaY === undefined) continue;
      this.bacalar.push({
        anahtar: `duman${n.id}`,
        x: n.x - n.w / 2 + (n.flipX ? n.w - p.bacaX : p.bacaX),
        y: n.y - n.h + p.bacaY,
        // faz ofseti: ayni karede gorunen bacalar eszamanli tutmaz (komsu id'ler icin iki tur karistirilir)
        ofs: hash(Math.floor(hash(n.id, 31) * 65536), 17) * DUMAN_ARA,
      });
    }
    this._izgara = new KaynakIzgara(this.bacalar);
    this._t = 0;
    this._tut = (c) => {
      this._c = c;
      if (this.saat[c.anahtar] === undefined) this.saat[c.anahtar] = this._t - c.ofs;
      zamanla(this.saat, c.anahtar, DUMAN_ARA, this._t, this._dogur);
    };
  }

  adim(tSn, b) {
    this.havuz.temizle(tSn);
    this._t = tSn;
    this._izgara.gez(b.gorus, this._tut);
  }

  topla(L, tSn, b) {
    const D = this.havuz.dizi, g = b.gorus;
    for (let i = 0; i < D.length; i++) {
      const p = D[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      p.x = p.x0 + Math.sin(yas * 1.5 + p.faz) * 3 + yas * 4;
      p.y = p.y0 - yas * 9;
      p.sira = p.y;
      if (!kutuda(g, p.x, p.y)) continue;
      p.kare = Math.min(2, Math.floor(yas * 1.2));
      p.alfa = Math.max(0, 0.85 - yas / 3.2);
      L.hava.push(p);
    }
  }
}
