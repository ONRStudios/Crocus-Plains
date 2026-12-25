/**
 * client/js/canli/yarasa.js
 * ---------------------------------------------------------------------------
 * YARASALAR - gece magara agzindan ve kovuktan cikar, cevrede zikzakli
 * doner, geri girer.
 *
 * YERLER koda yazilmaz: kaynaklar `canli: yarasa` ozellikli nesnelerdir.
 * Yarasa yalniz `gece` listesine girer (perdenin ustunde); `delik` acmaz.
 *
 * Yagis ya da gun isigi gelince disaridaki yarasa SOLMA_SN'de solar; vakit
 * gelince her biri ayri bir bekleyisten sonra cikar.
 *
 * Kare hizindan bagimsizlik: durumlar KENDI olay zamanlarinda ilerler, her
 * yarasanin kendi tohumlu rastgele akisi var; konum cikis zamanindan itibaren
 * t'nin kapali fonksiyonu. Buyuk haritada goruse uzak yarasa uyur
 * (izgara.js, Kumeler).
 * ---------------------------------------------------------------------------
 */
import { TAVAN, kutuda, aralik, tohumluRng } from './zaman.js';
import { Kumeler, Kadro } from './izgara.js';
import { atesVakti } from './gece.js';

export const YARASA_KAYNAK = 6;
/** Yarasa vakti: ates bocegi vakti ve yagissiz hava. */
export const yarasaVakti = (ortam) => atesVakti(ortam) && !ortam.yagis;

/** Kume kutusunun yari eni: Kumeler'in 48 px payiyla kaynak gorus + 128 px'te uyanir. */
const ERIM = 80;
const ALFA = 0.8;
const BELIR_SN = 0.4;          // agizdan cikarken belirme, girerken solma
const SOLMA_SN = 0.5;          // vakit bitince disaridakinin solmasi
const ACILMA_SN = 1.5;         // agizdan cevreye acilma ve geri toplanma
const ZIKZAK_PX = 8;

const yumusak = (q) => (q >= 1 ? 1 : q * q * (3 - 2 * q));

export class Yarasalar {
  constructor({ nesneler = [], map = null, rng }) {
    const yarasalar = [];
    for (const n of nesneler) {
      if (n.props?.canli !== 'yarasa') continue;
      const kx = n.x, ky = n.y - n.h * 0.35;            // agiz
      for (let i = 0; i < YARASA_KAYNAK; i++) {
        yarasalar.push({
          x0: kx - ERIM, y0: ky - ERIM, x1: kx + ERIM, y1: ky + ERIM, kx, ky,
          rng: tohumluRng((rng() * 2 ** 32) >>> 0),
          disarida: false, bekle: true, tCikis: 0, bitis: 0, kesildi: Infinity,
          yari: 0, aci: 0, donus: 0, faz: 0,
          p: { ad: 'yarasa', kare: 0, x: kx, y: ky, ayna: false, alfa: 0, sira: ky },
        });
      }
    }
    this._kumeler = new Kumeler(yarasalar, map);
    this._kadro = new Kadro(TAVAN.yarasa, yarasalar);
  }

  /** Son adimda uyanik yarasa sayisi. */
  get uyanik() { return this._kumeler.yakin.length; }

  adim(tSn, b) {
    const Y = this._kumeler.guncelle(b.gorus), vakit = yarasaVakti(b.ortam);
    for (let i = 0; i < Y.length; i++) {
      const k = Y[i];
      if (k.uyandi) { k.disarida = false; k.bekle = true; }
      this._ilerle(k, tSn, vakit);
    }
  }

  _ilerle(k, tSn, vakit) {
    const r = k.rng;
    if (!vakit) {
      if (k.disarida) {
        if (k.kesildi === Infinity) k.kesildi = tSn;
        if (tSn - k.kesildi >= SOLMA_SN || tSn >= k.bitis) k.disarida = false;
      }
      if (!k.disarida) k.bekle = true;
      return;
    }
    if (k.bekle && !k.disarida) {                       // vakit yeni geldi: hepsi ayni anda cikmasin
      k.bekle = false;
      k.bitis = tSn + aralik(r, 0.1, 5);
    }
    while (k.bitis <= tSn) {
      const te = k.bitis;
      k.disarida = !k.disarida;
      if (!k.disarida) { k.bitis = te + aralik(r, 3, 9); continue; }
      k.tCikis = te; k.kesildi = Infinity;
      k.yari = aralik(r, 40, 110);
      k.aci = r() * 2 * Math.PI;
      k.donus = (r() < 0.5 ? -1 : 1) * aralik(r, 55, 85) / k.yari;     // rad/sn: cizgisel hiz 55-85 px/sn
      k.faz = r() * 2 * Math.PI;
      k.bitis = te + aralik(r, 5, 11);
    }
  }

  /** Disaridaki yarasanin Parca'sini yazar ve alfasini dondurur; icerideyse 0. */
  _konum(k, tSn) {
    if (!k.disarida) return 0;
    const p = k.p, yas = tSn - k.tCikis, kalan = k.bitis - tSn;
    const e = yumusak(Math.min(yas, kalan) / ACILMA_SN), a = k.aci + k.donus * yas, z = e * ZIKZAK_PX;
    p.x = k.kx + Math.cos(a) * k.yari * e + Math.sin(yas * 9 + k.faz) * z;
    p.y = k.ky + Math.sin(a) * k.yari * e * 0.6 + Math.sin(yas * 6.5 + k.faz * 2) * z;
    p.sira = p.y;
    p.kare = Math.floor(yas * 10 + k.faz) % 2;
    let alfa = Math.min(1, yas / BELIR_SN, kalan / BELIR_SN);
    if (k.kesildi !== Infinity) alfa *= 1 - (tSn - k.kesildi) / SOLMA_SN;
    return alfa * ALFA;
  }

  topla(L, tSn, b) {
    const Y = this._kumeler.yakin, K = this._kadro;
    K.basla();
    for (let i = 0; i < Y.length; i++) {
      const k = Y[i], alfa = this._konum(k, tSn);
      if (!(alfa > 0) || !kutuda(b.gorus, k.p.x, k.p.y)) continue;
      k.p.alfa = alfa;
      K.aday(k);
    }
    const S = K.sec(tSn);
    for (let i = 0; i < S.length; i++) {
      S[i].p.alfa *= K.guc(S[i], tSn);
      L.gece.push(S[i].p);
    }
  }
}
