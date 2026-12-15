/**
 * client/js/canli/yagis.js
 * ---------------------------------------------------------------------------
 * YAGIS - yagmur/firtina damlalari, yerdeki sicramalar, sis tulleri ve simsek
 * kolunun parcalari. DOM yok; cizimler shared/canliCizim.js tablosunda, listeleri
 * renderer `canliListeCiz` ile basar (_drawSicramalar, _drawWeather, _drawBolts).
 *
 * DURUM YOK: konum yalniz zamandan ve sira numarasindan hesaplanir, rastgelelik
 * hash'ten gelir. Pencere boyutu degisince kurulacak bir parcacik havuzu olmaz,
 * ayni an iki kere cizilse ayni kare cikar.
 *
 * DUNYAYA BAGLI: her konum gorus + pay kutusunda sarar (`sar`). Kamera kayinca
 * damlanin dunya konumu degismez, yani yagmur yuruyen oyuncuyla birlikte kaymaz;
 * kutudan cikan, gorunmezken oteki kenardan girer.
 *
 * Damla, sicrama ve sis listeleri yeniden kullanilir (kare basina yeni nesne yok):
 * ayni yontemin sonraki cagrisi oncekinin sonucunu ezer, once cizilir sonra yenisi
 * istenir. `simsekParcalari` bu sozu vermez: yildirim gorunurken birkac Parca uretebilir.
 * ---------------------------------------------------------------------------
 */
import { hash } from '/shared/nesne.js';
import { CANLI_CIZIM } from '/shared/canliCizim.js';

/**
 * Yagan hava turleri (data/weather.json id'si): damla cizimi; damla ve sicrama
 * basina dusen gorus alani (px2); dusme hizi (px/sn); yana kayma = hiz * egim.
 */
export const YAGIS = {
  rain:  { damla: 'yagmur_damla',  alan: 900, hiz: 420, egim: 0.28, sicramaAlan: 5200 },
  storm: { damla: 'firtina_damla', alan: 420, hiz: 620, egim: 0.45, sicramaAlan: 2600 },
};

/** Damla ve sicramanin gorus disindaki sarma payi: en uzun damla (12 px) kadar. */
const PAY = 12;
/** Bu gucun altinda yagis yok sayilir. */
const EN_AZ_GUC = 0.01;
/** Bir sicramanin omru (sn): uc kare. */
const SICRAMA_SN = 0.27;
/** Sis tulu basina dusen gorus alani (px2): 640x360'ta 12 tul. */
const SIS_ALAN = 19200;
const TUL = CANLI_CIZIM.sis_tul;
const KOL_BOY = CANLI_CIZIM.simsek.h;

const mod = (a, n) => ((a % n) + n) % n;
/** `dunya` noktasinin [kam - pay, kam + boy + pay) araligina dusen kopyasi. */
const sar = (dunya, kam, boy, pay) => kam - pay + mod(dunya - kam, boy + 2 * pay);

/** dizi[i]'ye Parca yazar; nesne yoksa bir kez yaratir. */
function yaz(dizi, i, ad, kare, x, y, ayna, alfa) {
  const p = dizi[i] || (dizi[i] = { ad: '', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 });
  p.ad = ad; p.kare = kare; p.x = x; p.y = y; p.ayna = ayna; p.alfa = alfa; p.sira = y;
  return p;
}

/** Yeniden kullanilan liste: dizi her istekte yeniden dolar, havuzdaki nesneler hic atilmaz. */
class Liste {
  constructor() { this.havuz = []; this.dizi = []; }

  bosalt() { this.dizi.length = 0; return this; }

  ekle(ad, kare, x, y, ayna, alfa) {
    const i = this.dizi.length;
    this.dizi.push(yaz(this.havuz, i, ad, kare, x, y, ayna, alfa));
  }
}

export class Yagis {
  constructor() {
    this._damla = new Liste();
    this._sicrama = new Liste();
    this._sis = new Liste();
  }

  /**
   * Havadaki damlalar. Sayi siddetle (guc, 0-1) artar: yagmur once seyrek baslar,
   * sonra siklasir. Capa (x, y) damlanin yere yakin ucudur.
   */
  damlalar(turId, guc, tSn, cam) {
    const L = this._damla.bosalt(), tur = YAGIS[turId];
    if (!tur || !(guc > EN_AZ_GUC)) return L.dizi;
    const W = cam.w + 2 * PAY, H = cam.h + 2 * PAY;
    const n = Math.round(cam.w * cam.h / tur.alan * guc);
    const dy = tSn * tur.hiz, dx = dy * tur.egim;
    for (let i = 0; i < n; i++) {
      L.ekle(tur.damla, 0, sar(hash(i, 41) * W - dx, cam.x, cam.w, PAY), sar(hash(i, 42) * H + dy, cam.y, cam.h, PAY), false, guc);
    }
    return L.dizi;
  }

  /** Yerdeki sicramalar: her biri bir dongu (uc kare) ayni noktada, sonra baska yerde. */
  sicramalar(turId, guc, tSn, cam) {
    const L = this._sicrama.bosalt(), tur = YAGIS[turId];
    if (!tur || !(guc > EN_AZ_GUC)) return L.dizi;
    const W = cam.w + 2 * PAY, H = cam.h + 2 * PAY;
    const n = Math.round(cam.w * cam.h / tur.sicramaAlan * guc), kare = CANLI_CIZIM.sicrama.kare;
    for (let i = 0; i < n; i++) {
      const u = tSn / SICRAMA_SN + hash(i, 43), dongu = Math.floor(u);
      L.ekle('sicrama', Math.floor((u - dongu) * kare),
        sar(hash(2 * i, dongu) * W, cam.x, cam.w, PAY), sar(hash(2 * i + 1, dongu) * H, cam.y, cam.h, PAY), false, guc);
    }
    return L.dizi;
  }

  /** Sis tulleri: her biri kendi satirinda ve kendi hizinda (4-14 px/sn) saga suzulur. */
  sisler(guc, tSn, cam) {
    const L = this._sis.bosalt();
    if (!(guc > EN_AZ_GUC)) return L.dizi;
    const px = TUL.w / 2, py = TUL.h / 2, W = cam.w + 2 * px, H = cam.h + 2 * py;
    const n = Math.round(cam.w * cam.h / SIS_ALAN);
    for (let i = 0; i < n; i++) {
      L.ekle('sis_tul', i % TUL.kare,
        sar(hash(i, 45) * W + tSn * (4 + 10 * hash(i, 46)), cam.x, cam.w, px),
        sar((i + hash(i, 47)) / n * H, cam.y, cam.h, py), hash(i, 48) < 0.5, guc);
    }
    return L.dizi;
  }
}

/**
 * Simsek: yerdeki parlama, ustune vurus noktasindan ekranin tepesine kadar ust uste
 * dizilen kol parcalari. Parcalarin ucu orta iki sutundadir, aynali da olsa birlesir.
 * Kare ve ayna bolt.seed'den gelir (bicim gorunurken degismez); ayni kare art arda gelmez.
 * `hedef` dizisini doldurur ve dondurur.
 */
export function simsekParcalari(bolt, cam, hedef) {
  const { x, y, seed } = bolt, n = CANLI_CIZIM.simsek.kare;
  let i = 0, kare = Math.floor(hash(seed, 0) * n);
  yaz(hedef, i++, 'simsek_vurus', 0, x, y, false, 1);
  for (let alt = y; alt > cam.y; alt -= KOL_BOY) {
    kare = (kare + 1 + Math.floor(hash(seed, i) * (n - 1))) % n;
    yaz(hedef, i, 'simsek', kare, x, alt, hash(seed, i + 100) < 0.5, 1);
    i++;
  }
  hedef.length = i;
  return hedef;
}
