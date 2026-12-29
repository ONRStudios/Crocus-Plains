/**
 * client/js/canli/yuruyus.js
 * ---------------------------------------------------------------------------
 * YURUYUS EFEKTLERI - yolda toz, kumda ayak izi, yanindan gecilen otun
 * egilmesi, uzun otta ot kirintisi. Davranislar taslaktan (docs/.../dunya-
 * taslak/index.html, `ayakEfekt`).
 *
 * Kaynak: yuruyen takibi (yuruyen.js). Her yuruyenin bu karedeki yol parcasi
 * (px, py) -> (x, y), zamani tOnce -> tSn dogrusal. Ilk gorulme ve isinlanma
 * (adim 0) efekt birakmaz.
 *
 * KARE HIZINDAN BAGIMSIZLIK: yuruyen basina biriktiriciler (tozD, izD, otD,
 * egD = son olaydan beri yurunen yol) ARTIGI TASIR. Efekt yol boyunca tam
 * TOZ_ADIM / IZ_ADIM / OT_ADIM px'te bir, o yay uzunluguna denk gelen nokta ve
 * zamanda dogar; egilme EGILME_ADIM px'te bir orneklenir. Olaylar parca
 * icinde yay sirasiyla islenir: rastgele akisin sirasi da kare hizina bagli
 * degildir. (Taslaktaki "esigi asinca sifirla" kare hizina bagliydi.)
 *
 * Zemin her dogum noktasinda o noktada okunur (shared/zeminTuru.js): toz
 * yalniz TOZLU turlerde, iz yalniz 'kum'da; su, derin, cim, acik, tas yol ve
 * harita disi (null) iz ve toz birakmaz. Dogum yalniz gorus kutusunda (kamera + PAY).
 *
 * YERLER koda yazilmaz: egilen ve kirinti veren nesneler Tiled nesne
 * setindeki `egilir` / `uzunOt` ozelliklerinden gelir; egilir izgarasi
 * kurulusta bir kez kurulur. Egilme nesnenin kendisine yazilir (egilBitis,
 * egilYon); renderer karesini `egikKare` ile sorar.
 *
 * Kare basina nesne uretilmez: parcacik yalniz doguminda yaratilir,
 * biriktiriciler yeniden kullanilir (ayrilan yuruyeninki silinir, nesnesi
 * sonra gelene verilir).
 * ---------------------------------------------------------------------------
 */
import { ayakZemini } from '/shared/zeminTuru.js';
import { TAVAN, Havuz, kutuda, aralik } from './zaman.js';

/** Toz, iz ve kirinti dogum araligi; egilme ornek araligi (px, yol boyunca). */
export const TOZ_ADIM = 7;
export const IZ_ADIM = 6;
export const OT_ADIM = 6;
export const EGILME_ADIM = 3;
/** Egilen nesne bu kadar (sn) egik kalir. */
export const EGILME_SN = 0.45;
/** Ayak izi ve tozun omru (sn). */
export const IZ_OMUR = 8;
export const TOZ_OMUR = 0.6;

const KARO = 16;
/** Toz cikaran zemin turleri: kasabanin yolu ve buyuk bolgenin toprak yolu. */
const TOZLU = new Set(['yol', 'toprak_yol']);
/** Kirintinin dusus ivmesi: y = y0 + vy*yas + YERCEKIMI*yas^2 (taslak). */
const YERCEKIMI = 80;

/** Ayak (x, y) bu uzun otun icinde mi? (bacak otun arkasinda kalir, kirinti sacar) */
export const ottaMi = (n, x, y) => !!n.props?.uzunOt && Math.abs(n.x - x) < 9 && y > n.y - 8 && y <= n.y + 1;

/**
 * `egilir` nesneler ayak karesine gore: Map<ty * genislik + tx, nesne[]>.
 * Harita basina bir kez; harita genisligi disindaki nesne atlanir (anahtar
 * komsu satira tasmasin).
 */
export function egilirIzgarasi(nesneler, genislik) {
  const g = new Map();
  for (const n of nesneler) {
    if (!n.props?.egilir) continue;
    const tx = Math.floor(n.x / KARO), ty = Math.floor(n.y / KARO);
    if (tx < 0 || tx >= genislik) continue;
    const a = ty * genislik + tx;
    let l = g.get(a);
    if (!l) g.set(a, (l = []));
    l.push(n);
  }
  return g;
}

export class YuruyusEfektleri {
  constructor({ map, tablo, nesneler = [], rng, toprakMi = () => false }) {
    this.map = map;
    this.tablo = tablo;
    this.toprakMi = toprakMi;
    this.rng = rng;
    this.genislik = map.width;
    this.izgara = egilirIzgarasi(nesneler, map.width);
    this.tozlar = new Havuz(TAVAN.toz);
    this.izler = new Havuz(TAVAN.iz);
    this.kirintilar = new Havuz(TAVAN.otParca);
    /** Map<yuruyen id, Biriktirici>; ayrilan yuruyenin girdisi silinir. */
    this.biriktiriciler = new Map();
    /** Ayni biriktiriciler dizide (ayrilanlari Map gezmeden bulmak icin). */
    this._liste = [];
    this._bos = [];
    this._tur = 0;
  }

  adim(tSn, b) {
    this.tozlar.temizle(tSn);
    this.izler.temizle(tSn);
    this.kirintilar.temizle(tSn);
    const tur = ++this._tur, Y = b.yuruyenler, g = b.gorus;
    for (let i = 0; i < Y.length; i++) {
      const k = Y[i];                       // kayit nesnesi yeniden kullanilir: adim boyunca tutulmaz
      let a = this.biriktiriciler.get(k.id);
      if (a === undefined) {
        a = this._bos.pop() || { id: null, tozD: 0, izD: 0, otD: 0, egD: 0, izSol: false, tur: 0 };
        a.id = k.id;
        a.tozD = 0; a.izD = 0; a.otD = 0; a.egD = 0; a.izSol = false;
        this.biriktiriciler.set(k.id, a);
        this._liste.push(a);
      }
      a.tur = tur;
      if (k.adim > 0) this._parca(k, a, g, tSn);
    }
    // Ayrilan yuruyenler: girdisi silinir (sira korunur), nesnesi havuza doner
    const D = this._liste;
    let yaz = 0;
    for (let i = 0; i < D.length; i++) {
      const a = D[i];
      if (a.tur !== tur) { this.biriktiriciler.delete(a.id); this._bos.push(a); continue; }
      if (yaz !== i) D[yaz] = a;
      yaz++;
    }
    D.length = yaz;
  }

  /** Bir yol parcasindaki olaylar, yay sirasiyla; artik biriktiricide kalir. */
  _parca(k, a, g, tSn) {
    const m = k.adim, px = k.px, py = k.py, dx = k.x - px, dy = k.y - py;
    const t0 = k.tOnce, dt = tSn - t0, ux = k.ux, uy = k.uy;
    // s: parcanin basindan bir sonraki olaya kadar yay uzunlugu
    let sT = TOZ_ADIM - a.tozD, sI = IZ_ADIM - a.izD, sO = OT_ADIM - a.otD, sE = EGILME_ADIM - a.egD;
    for (let s = Math.min(sT, sI, sO, sE); s <= m; s = Math.min(sT, sI, sO, sE)) {
      const f = s / m, x = px + dx * f, y = py + dy * f, t = t0 + dt * f;
      const gorunur = kutuda(g, x, y);
      if (sT === s) {
        sT += TOZ_ADIM;
        if (gorunur && (this.toprakMi(x, y) || TOZLU.has(ayakZemini(this.map, this.tablo, x, y)))) this._toz(x, y, t, ux);
      }
      if (sI === s) {
        sI += IZ_ADIM;
        if (gorunur && ayakZemini(this.map, this.tablo, x, y) === 'kum') this._iz(a, x, y, t, ux, uy);
      }
      if (sO === s) {
        sO += OT_ADIM;
        if (gorunur && this._otta(x, y)) this._kirinti(x, y, t);
      }
      if (sE === s) {
        sE += EGILME_ADIM;
        if (gorunur) this._egil(x, y, t);
      }
    }
    // son olaydan beri yurunen yol (bu parcada olay yoksa eskisi + m)
    a.tozD = m - (sT - TOZ_ADIM);
    a.izD = m - (sI - IZ_ADIM);
    a.otD = m - (sO - OT_ADIM);
    a.egD = m - (sE - EGILME_ADIM);
  }

  _toz(x, y, t, ux) {
    const r = this.rng;
    const x0 = x - ux * 5 + aralik(r, -1.5, 1.5), y0 = y + aralik(r, -1, 1);
    this.tozlar.ekle({
      ad: 'toz', kare: 0, x: x0, y: y0, ayna: r() < 0.5, alfa: 1, sira: y0 - 1, x0, y0, t0: t, omur: TOZ_OMUR,
    });
  }

  /** Sag-sol sirayla: yurume yonune dik, 2 px yana. */
  _iz(a, x, y, t, ux, uy) {
    a.izSol = !a.izSol;
    const yan = a.izSol ? 2 : -2, ix = x - uy * yan, iy = y + ux * yan;
    this.izler.ekle({
      ad: 'ayak_izi', kare: Math.abs(ux) > Math.abs(uy) ? 1 : 0, x: ix, y: iy, ayna: false, alfa: 1, sira: iy,
      t0: t, omur: IZ_OMUR,
    });
  }

  /** Iki kirinti yukari sicrar, zemine (y +- 2) duser ve orada durur. */
  _kirinti(x, y, t) {
    const r = this.rng;
    for (let i = 0; i < 2; i++) {
      const x0 = x + aralik(r, -5, 5), y0 = y - aralik(r, 3, 8);
      const vx = aralik(r, -20, 20), vy = aralik(r, -38, -20), zemin = y + aralik(r, -2, 2), omur = aralik(r, 0.5, 0.85);
      this.kirintilar.ekle({
        ad: 'ot_parca', kare: i, x: x0, y: y0, ayna: false, alfa: 1, sira: y0, x0, y0, vx, vy, zemin, t0: t, omur,
      });
    }
  }

  /** Ayak karesi ve 8 komsusunda, (x, y) icinde kaldigi bir uzun ot var mi? */
  _otta(x, y) {
    const G = this.izgara, W = this.genislik, tx = Math.floor(x / KARO), ty = Math.floor(y / KARO);
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = tx + i;
        if (cx < 0 || cx >= W) continue;
        const l = G.get((ty + j) * W + cx);
        if (l === undefined) continue;
        for (let q = 0; q < l.length; q++) if (ottaMi(l[q], x, y)) return true;
      }
    }
    return false;
  }

  /** Yakindaki egilir nesneler yuruyenin tersine yatar (kare 2 saga, 1 sola - `salla` ile ayni anlam). */
  _egil(x, y, t) {
    const G = this.izgara, W = this.genislik, tx = Math.floor(x / KARO), ty = Math.floor(y / KARO);
    const bitis = t + EGILME_SN;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = tx + i;
        if (cx < 0 || cx >= W) continue;
        const l = G.get((ty + j) * W + cx);
        if (l === undefined) continue;
        for (let q = 0; q < l.length; q++) {
          const n = l[q], ddx = n.x - x;
          if (!(Math.abs(ddx) < (n.props.uzunOt ? 11 : 6) && y > n.y - 7 && y < n.y + 4)) continue;
          // iki yuruyen ayni otu egerse en son dokunan kazanir
          if (bitis < n.egilBitis) continue;
          n.egilBitis = bitis;
          n.egilYon = ddx < 0 ? 1 : 2;
        }
      }
    }
  }

  topla(L, tSn, b) {
    const g = b.gorus;
    const T = this.tozlar.dizi;
    for (let i = 0; i < T.length; i++) {
      const p = T[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      const k = yas / TOZ_OMUR;
      p.kare = Math.min(2, Math.floor(k * 3));
      p.y = p.y0 - k * 3;
      if (!kutuda(g, p.x, p.y)) continue;
      L.sirali.push(p);
    }
    const I = this.izler.dizi;
    for (let i = 0; i < I.length; i++) {
      const p = I[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      if (!kutuda(g, p.x, p.y)) continue;
      p.alfa = Math.min(1, (IZ_OMUR - yas) / 3);
      L.yer.push(p);
    }
    const K = this.kirintilar.dizi;
    for (let i = 0; i < K.length; i++) {
      const p = K[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      p.x = p.x0 + p.vx * yas;
      p.y = Math.min(p.zemin, p.y0 + p.vy * yas + YERCEKIMI * yas * yas);
      p.sira = p.y;
      if (!kutuda(g, p.x, p.y)) continue;
      p.alfa = Math.min(1, (p.omur - yas) * 4);
      L.hava.push(p);
    }
  }

  /** Nesnenin yuruyus kaynakli egik karesi; egik degilse -1. Aynali 3+ kareli resimde kare aynalanir. */
  egikKare(n, tSn) {
    if (!(n.egilBitis > tSn) || !(n.kare >= 3)) return -1;   // 1/2 karesi yalniz 3+ kareli resimde var
    const k = n.egilYon;
    return n.flipX ? 3 - k : k;
  }
}
