/**
 * client/js/canli/gece.js
 * ---------------------------------------------------------------------------
 * GECE - ates bocekleri, pencere ve fener parlamasi. Davranislar taslaktan
 * (docs/.../dunya-taslak/index.html, "AKSAM" bolumu).
 *
 *  - AtesBocekleri : Sistem. Yalniz disarida ve gun dongusunun karanliginda
 *                    (ortam.ambiyans; hava karartmasi SAYILMAZ) saz ve uzun
 *                    ottan dogar. Her bocek `gece` listesine kendini,
 *                    `delik` listesine ayni konum ve alfayla isigini koyar:
 *                    renderer isigi perdeye destination-out ile deler, bocegi
 *                    perdeden sonra cizer.
 *  - emitKumeleri  : bina/fener yuzey maskesinin EMIT (beyaz) pikselleri ->
 *                    pencere ve fener cami kumeleri, ayaga gore ofsetle.
 *                    Cizim basina bir kez hesaplanir (renderer onbellekler).
 *  - parlamaAlfa / titreme : hale ve zemin havuzunun gucu.
 *
 * YERLER koda yazilmaz: kaynaklar `canli: yusufcuk` (saz) ve `uzunOt`
 * ozellikli nesnelerdir; pencereler sanatcinin boyadigi maskeden gelir.
 * DOM yok; node testleri sahte saatle surer.
 * ---------------------------------------------------------------------------
 */
import { SURFACE } from '/shared/surface.js';
import { TAVAN, Havuz, zamanla, kutuda, aralik } from './zaman.js';
import { KaynakIzgara } from './izgara.js';

/** Ambiyans bu esigin altindaysa (disarida) ates bocegi vakti. */
export const ATES_ESIGI = 0.35;
const ATES_ARA = 0.22;

/** Zemin havuzu yalniz ayaktan bu kadar yukaridaki (kapi, zemin kat penceresi) isiklara. */
export const HAVUZ_DY = 48;

/** Ates bocegi vakti mi? Yalniz disarida ve gunun karanliginda. */
export const atesVakti = (ortam) => !!ortam && ortam.disari === true && ortam.ambiyans <= ATES_ESIGI;

/** Isigin anahtarindan (metin ya da sayi) titreme tohumu: ayni anahtar hep ayni, komsu anahtarlar farkli. */
export function isikTohumu(anahtar) {
  let n = 5381;
  if (typeof anahtar === 'number') n = anahtar;
  else { const m = String(anahtar); for (let i = 0; i < m.length; i++) n = ((n * 33) ^ m.charCodeAt(i)) >>> 0; n %= 1000; }
  return (n % 89) * 0.7;
}

/** Tekrar etmeyen gibi duran ama hep ayni sayi, 0..1. */
const rast = (n, tohum) => { const s = Math.sin(n * 127.1 + tohum * 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * ALEV: isik o anda ne kadar kisik, 0 (tam parlak) .. 1 (en sonuk).
 * Yarisi duzensiz bir oynama (saniyede ~6 rastgele nokta, arasi yumusak), yarisi iki yavas soluk.
 * Yalniz duzenli dalga olsaydi goz onu alev degil nabiz sanir ya da hic secmezdi. Us, alevi cogu
 * zaman parlak tutar: isik ara ara cokup toparlar.
 */
export function alevKisilmasi(ms, tohum) {
  const g = ms / 170 + tohum * 7, n = Math.floor(g), k = g - n, y = k * k * (3 - 2 * k);
  const duzensiz = 2 * (rast(n, tohum) * (1 - y) + rast(n + 1, tohum) * y) - 1;
  const dalga = 0.5 * duzensiz + 0.3 * Math.sin(ms / 330 + tohum) + 0.2 * Math.sin(ms / 150 + tohum * 3);
  return Math.pow(0.5 + 0.5 * dalga, 1.6);
}

/** Lamba basindaki halenin gucu, 0.65-1: yerdeki isikla AYNI tohumla birlikte oynar. */
export const titreme = (tSn, tohum) => 1 - 0.35 * alevKisilmasi(tSn * 1000, tohum);

/**
 * Gece isinin (isik delikleri, on yuz isigi, parlama) gucu: 0 iken renderer o isi HIC yapmaz.
 * Gunduz yagmuru (0.92) ve sisi (0.86) havayi azicik karartir; o karanlikta fener isigi secilmez
 * ama butun gece isinin bedeli odenirdi (karede 386 yerine 1550 cizim). 0.85 -> 0.75 arasinda
 * yavasca gelir ki aksam isiklar birden yanmasin. Ic mekanda sorulmaz: orada hep 1.
 */
export const geceGucu = (isik) => Math.min(1, Math.max(0, (0.85 - isik) / 0.10));

/** Hale ve zemin havuzunun gucu: gunduz (>= 0.98) 0, gece (<= 0.10) 1. */
export const parlamaAlfa = (isik) => Math.min(1, Math.max(0, (0.98 - isik) / 0.88));

/** Bu kadar (px) ya da daha dar bosluklu kumeler tek aciklik: pencere kaydi, kapi kasasi. */
const KAYIT_PX = 2;

/**
 * Maskenin bir karesindeki EMIT kumeleri - aciklik basina BIR kume.
 *
 * `classes` butun resmin sinif dizisi (genislik imgW); kare `[rx, rx+w) x
 * [0, h)`. Once 4-komsulu kumeler, en az 3 piksel (tek tuk boya pencere
 * sayilmaz). Sonra kutulari arasindaki bosluk iki eksende de KAYIT_PX'ten
 * dar olanlar birlesir (degisiklik kalmayana dek): kayitli pencerenin dort
 * cami tek pencere sayilir - yoksa dort hale ve dort havuz ust uste biner,
 * pencere bembeyaz patlar (8093 gece gozlemi). n toplanir, merkez butun
 * piksel merkezlerinin ortalamasi (n agirlikli). Soldan saga sirali; donus
 * ayak noktasina (karenin alt ortasi) gore: dx = round(ortX - w/2), dy =
 * round(ortY - h) (negatif = yukarida). Kume kare sinirini asmaz: serit
 * resimde komsu karenin pikselleri sayilmaz.
 */
export function emitKumeleri(classes, imgW, rx, w, h) {
  const W = Math.max(0, Math.min(w, imgW - rx));
  const H = Math.max(0, Math.min(h, Math.floor(classes.length / imgW)));
  const goruldu = new Uint8Array(W * H);
  const yigin = new Int32Array(W * H);
  const kumeler = [];
  const emit = (x, y) => classes[y * imgW + rx + x] === SURFACE.EMIT;
  for (let y0 = 0; y0 < H; y0++) {
    for (let x0 = 0; x0 < W; x0++) {
      const i0 = y0 * W + x0;
      if (goruldu[i0] || !emit(x0, y0)) continue;
      goruldu[i0] = 1;
      let ust = 0, n = 0, sx = 0, sy = 0, x0k = x0, x1k = x0, y0k = y0, y1k = y0;
      yigin[ust++] = i0;
      while (ust > 0) {
        const i = yigin[--ust], x = i % W, y = (i - x) / W;
        n++; sx += x + 0.5; sy += y + 0.5;
        if (x < x0k) x0k = x; else if (x > x1k) x1k = x;
        if (y < y0k) y0k = y; else if (y > y1k) y1k = y;
        if (x > 0 && !goruldu[i - 1] && emit(x - 1, y)) { goruldu[i - 1] = 1; yigin[ust++] = i - 1; }
        if (x < W - 1 && !goruldu[i + 1] && emit(x + 1, y)) { goruldu[i + 1] = 1; yigin[ust++] = i + 1; }
        if (y > 0 && !goruldu[i - W] && emit(x, y - 1)) { goruldu[i - W] = 1; yigin[ust++] = i - W; }
        if (y < H - 1 && !goruldu[i + W] && emit(x, y + 1)) { goruldu[i + W] = 1; yigin[ust++] = i + W; }
      }
      if (n >= 3) kumeler.push({ n, sx, sy, x0: x0k, x1: x1k, y0: y0k, y1: y1k });
    }
  }
  // Ayni acikligin parcalari: kutular arasi bosluk (Chebyshev) <= KAYIT_PX ise birlesir
  const bosluk = (a0, a1, b0, b1) => Math.max(0, b0 - a1 - 1, a0 - b1 - 1);
  for (let degisti = true; degisti;) {
    degisti = false;
    for (let i = 0; i < kumeler.length; i++) {
      const a = kumeler[i];
      for (let j = kumeler.length - 1; j > i; j--) {
        const b = kumeler[j];
        if (bosluk(a.x0, a.x1, b.x0, b.x1) > KAYIT_PX || bosluk(a.y0, a.y1, b.y0, b.y1) > KAYIT_PX) continue;
        a.n += b.n; a.sx += b.sx; a.sy += b.sy;
        a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1);
        a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1);
        kumeler.splice(j, 1);
        degisti = true;
      }
    }
  }
  return kumeler
    .map((k) => ({ ortX: k.sx / k.n, ortY: k.sy / k.n, n: k.n }))
    .sort((a, b) => a.ortX - b.ortX || a.ortY - b.ortY)
    .map((k) => ({ dx: Math.round(k.ortX - w / 2), dy: Math.round(k.ortY - h), n: k.n }));
}

/* ==========================================================================
 * ATES BOCEKLERI - vakitse 0.22 sn'de bir (tek saat) gorustaki saz ve uzun
 * otlardan rastgele birinin ustunde bocek dogar; 4-7 sn yasar, yavasca
 * suzulur, yanip soner, omrunun ortasinda en parlak. Vakit bitince yeni
 * dogum olmaz, var olanlar omrunu bitirir.
 * ========================================================================== */
export class AtesBocekleri {
  constructor({ nesneler = [], rng }) {
    this.rng = rng;
    this.saat = {};
    this.havuz = new Havuz(TAVAN.ates);
    this._g = null;                       // dogum gorusu (zamanla oncesi kurulur)
    this._dogur = (t) => this._dogum(t);
    // statik kaynaklar kurulusta bir kez: { x, y } (ayak)
    this.kaynaklar = [];
    for (const n of nesneler) {
      const p = n.props;
      if (p?.canli === 'yusufcuk' || p?.uzunOt === true) this.kaynaklar.push({ x: n.x, y: n.y });
    }
    this._izgara = new KaynakIzgara(this.kaynaklar);
  }

  adim(tSn, b) {
    this.havuz.temizle(tSn);
    if (!atesVakti(b.ortam)) {
      // saat yerinde tutulur: karanlik basladiginda geriye donuk telafi patlamasi olmasin
      if (this.saat.ates !== undefined) this.saat.ates = tSn;
      return;
    }
    this._g = b.gorus;
    zamanla(this.saat, 'ates', ATES_ARA, tSn, this._dogur);
  }

  _dogum(t) {
    const r = this.rng, g = this._g, n = this._izgara.say(g);
    if (n === 0) return;
    const s = this._izgara.bul(g, Math.floor(r() * n));
    const x0 = s.x + (r() - 0.5) * 24, y0 = s.y - 4 - r() * 14;
    this.havuz.ekle({
      ad: 'ates', kare: 0, x: x0, y: y0, ayna: false, alfa: 0, sira: y0,
      x0, y0, t0: t, omur: aralik(r, 4, 7), faz: r() * 6,
      // perdedeki deligi: ayni konum ve alfa, kendi kalici Parca'si
      isik: { ad: 'ates_isik', kare: 0, x: x0, y: y0, ayna: false, alfa: 0, sira: y0 },
    });
  }

  topla(L, tSn, b) {
    const D = this.havuz.dizi, g = b.gorus;
    for (let i = 0; i < D.length; i++) {
      const p = D[i], yas = tSn - p.t0;
      if (yas < 0 || yas >= p.omur) continue;
      p.x = p.x0 + Math.sin(yas * 0.9 + p.faz) * 8;
      p.y = p.y0 + Math.cos(yas * 0.7 + p.faz) * 5;
      p.sira = p.y;
      if (!kutuda(g, p.x, p.y)) continue;
      p.kare = Math.sin(yas * 6 + p.faz) > 0 ? 1 : 0;
      p.alfa = Math.sin((yas / p.omur) * Math.PI);
      const q = p.isik;
      q.x = p.x; q.y = p.y; q.sira = p.y; q.alfa = p.alfa;
      L.gece.push(p);
      L.delik.push(q);
    }
  }
}
