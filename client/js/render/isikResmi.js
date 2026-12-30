/**
 * client/js/render/isikResmi.js
 * ---------------------------------------------------------------------------
 * ISIK RESMI - gece perdesinden silinecek karanlik, yaricap basina bir kez
 * hazirlanan kare resim (renderer._punchLight kullanir). Yalniz alfasi vardir;
 * perdeye 'destination-out' ile basilir.
 *
 * NOKTALI (dithering): isik LIGHT_BANDS basamakta soner ama basamaklar halka
 * cizgisiyle degil 4x4 Bayer noktalariyla birbirine gecer. Eskiden her isik ic
 * ice bes keskin halkaydi; meydanda fenerlerin halkalari kesisip yerde ag gibi
 * bir desen birakiyordu. Ortalama parlaklik ve menzil o halkalarinkiyle ayni.
 *
 * PURUZSUZ: ayni karanligin noktasiz hali. Yalniz on yuzler okur
 * (renderer._drawLitFaces): yuz tek satirdan dikine gerilir, noktali satir
 * yuzde dikey cizgi olurdu.
 *
 * IZGARA: duran isigin noktalari DUNYA pikseline oturur (fx, fy: resmin sol ust
 * kosesinin dunyada 4'e gore kalani): iki fenerin noktalari ortak alanda ayni
 * izgarada bulusur. Tasinan isikta (mesale) desen isikla gider, fx = fy = 0.
 *
 * NEFES (acik alev): isik parlayinca buyur, kisilinca kuculur. Resmi her karede yeni yaricapla
 * hazirlamak hem pahali olurdu hem kenar noktalari yanip sonerdi. Onun yerine iki resim ust uste
 * basilir: en KUCUK hali ve onu en BUYUK haline tamamlayan HALKA; halkanin gucu 0 -> 1 surulur.
 *
 * PARILTI: renkli isik (kristal, mantar) perdeyi delmekle renk vermez; rengi perdeden SONRA
 * toplayarak basilan ayri bir resim verir (pariltiResmi). Yaricap ve renk basina bir kez hazirlanir.
 *
 * HIZ: her isigi her karede golge cokgeniyle kirpmak geceyi dortte bir
 * yavaslatiyordu (denemede olculdu). Duran isigin kirpilmis iki resmi saklanir
 * (IsikDeposu); karede maske basina bir kopya kalir (alevde halkasiyla iki).
 * ---------------------------------------------------------------------------
 */
import { LIGHT_BANDS, LIGHT_BAND_ALPHA } from '/shared/constants.js';
import { Onbellek } from './onbellek.js';

const SIRA = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 4x4 Bayer esikleri, [(y & 3) * 4 + (x & 3)]: 0..1 arasi, her biri bir kez. */
export const BAYER4 = SIRA.map((v) => (v + 0.5) / 16);

/** Kirpilmamis resim onbellegi: yaricap ve izgara kaymasi basina (en genis isikta tanesi ~280 KB). */
export const RESIM_TAVANI = 32;
/** Saklanan (kirpilmis) isik sayisi; isik basina iki resim (~0.4 MB). Bir ekrana sigan en cok harita
 *  isigindan (47, en uzak yakinlastirmada) buyuk. */
export const DEPO_TAVANI = 64;
/** Tasinan isik bu kadar (ms) yerinden oynamazsa duran sayilir; duran isigin degisen resmi de bu kadar bekler. */
export const DURMA_MS = 300;
/** Bir karede en cok kac isigin resmi hazirlanir: sahneye giriste ve havada menzil degisirken kare takilmasin. */
const KARE_HAKKI = 2;

/** k basamak derindeki pikselde silinen karanlik. */
const BASAMAK = Array.from({ length: LIGHT_BANDS + 1 }, (_, k) => 1 - (1 - LIGHT_BAND_ALPHA) ** k);

/** Merkezden d uzaktaki pikselin basamagi, 0..LIGHT_BANDS (noktali resim). */
const basamak = (d, r, esik) => (d >= r ? 0 : Math.min(LIGHT_BANDS, Math.floor(derinlik(d, r) + esik)));

/** Merkezden d uzakta (d < r) kac basamak derinde, 0.5..LIGHT_BANDS. +0.5: eski halkalarin ortalamasi. */
const derinlik = (d, r) => Math.min(LIGHT_BANDS, LIGHT_BANDS * (1 - d / r) + 0.5);

/**
 * Merkezden d uzaktaki pikselde silinen karanlik, 0..1. d >= r: hic.
 * @param {number|null} esik  Bayer esigi (0..1); null: puruzsuz (16 esigin ortalamasi)
 */
export function isikAlfasi(d, r, esik = null) {
  if (d >= r) return 0;
  const s = derinlik(d, r);
  if (esik !== null) return BASAMAK[basamak(d, r, esik)];
  const k = Math.floor(s), a = BASAMAK[k];
  return k < LIGHT_BANDS ? a + (s - k) * (BASAMAK[k + 1] - a) : a;
}

const tuval = () => document.createElement('canvas');
const resimler = new Onbellek(RESIM_TAVANI), onaltiliklar = new Onbellek(16);

/** r yaricapli resmin pikselleri: f(merkeze uzaklik), menzil disi 0. dizi'nin satiri W genis, resim x0'dan baslar. */
function daire(r, dizi, f, x0 = 0, W = 2 * r) {
  for (let y = 0; y < 2 * r; y++) {
    const yy = (y + 0.5 - r) ** 2;
    for (let x = 0, i = y * W + x0; x < 2 * r; x++, i++) {
      const d = Math.sqrt((x + 0.5 - r) ** 2 + yy);
      if (d < r) dizi[i] = f(d);
    }
  }
  return dizi;
}

/**
 * r yaricapli isigin resmi: kenari 2r, merkezi (r, r) kosesinde. Ayni istek ayni tuvali verir; ustune cizme.
 * halka > 0 (alev): ayni tuvalde, onun saginda (x = 2r), r'yi R = r + halka'ya tamamlayan 2R kenarli ikinci resim
 * durur; ustune tam gucle basilinca sonuc R'ninkidir. halka 4'un kati olmali ki noktalar ayni izgarada bulussun.
 */
export function isikResmi(r, { puruzsuz = false, fx = 0, fy = 0, halka = 0 } = {}) {
  return resimler.al(halka * 65536 + r * 17 + (puruzsuz ? 16 : fy * 4 + fx), () => {
    const R = r + halka, en = 2 * r, W = halka ? en + 2 * R : en, H = 2 * R;
    const cv = tuval(), piksel = new Uint32Array(W * H), siyah = (alfa) => Math.round(255 * alfa) * 2 ** 24;
    if (puruzsuz) {
      daire(r, piksel, (d) => siyah(isikAlfasi(d, r)), 0, W);
      if (halka) daire(R, piksel, (d) => siyah(1 - (1 - isikAlfasi(d, R)) / (1 - isikAlfasi(d, r))), en, W);
    } else {
      /* isikAlfasi(d, r, esik) ile ayni sonuc: floor(s + (v + 0.5) / 16) = (floor(16 s + 0.5) + v) >> 4.
       * Uzaklik yaricap basina bir kez hesaplanir, 16 izgara kaymasi onu paylasir: kasabaya ilk giriste
       * her fener ayri kayma ister, hepsi bastan hesaplanirsa kare 70 ms takiliyordu.
       * Her basamak karanligin ayni oranini siler: halka, iki yaricapin basamak farkidir. */
      const tablo = (k) => onaltiliklar.al(k, () => daire(k, new Uint8Array(4 * k * k), (d) => Math.floor(16 * derinlik(d, k) + 0.5)));
      const q = tablo(r), Q = halka ? tablo(R) : null, renk = BASAMAK.map(siyah);
      for (let y = 0; y < en; y++) {
        const satir = ((y + fy) & 3) * 4;
        for (let x = 0, i = y * W, k = y * en; x < en; x++, i++, k++) piksel[i] = renk[(q[k] + SIRA[satir + ((x + fx) & 3)]) >> 4];
      }
      if (halka) for (let y = 0; y < H; y++) {
        const satir = ((y + fy) & 3) * 4, b = y - halka, icte = b >= 0 && b < en;
        for (let x = 0, i = y * W + en, k = y * H; x < H; x++, i++, k++) {
          const v = SIRA[satir + ((x + fx) & 3)], a = x - halka;
          piksel[i] = renk[((Q[k] + v) >> 4) - (icte && a >= 0 && a < en ? (q[b * en + a] + v) >> 4 : 0)];
        }
      }
    }
    cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(piksel.buffer), W, H), 0, 0);
    return cv;
  });
}

/** Parilti merkezden disari bu kadar basamakta soner. */
const PARILTI_BASAMAK = 4;
const pariltilar = new Onbellek(16);

/**
 * r yaricapli renkli isik resmi: kenari 2r, merkezi (r, r). Basamaklar 4x4 Bayer noktalariyla gecer.
 * Yalniz bellekteki piksellerden kurulur, tuval okunmaz. Ayni istek ayni tuvali verir.
 */
export function pariltiResmi(r, [kirmizi, yesil, mavi]) {
  return pariltilar.al(r * 2 ** 24 + kirmizi * 65536 + yesil * 256 + mavi, () => {
    const en = 2 * r, piksel = new Uint8ClampedArray(en * en * 4);
    for (let y = 0; y < en; y++) {
      for (let x = 0; x < en; x++) {
        const u = 1 - Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
        if (u <= 0) continue;
        const basamagi = Math.floor(u * PARILTI_BASAMAK + BAYER4[(y & 3) * 4 + (x & 3)]);
        piksel.set([kirmizi, yesil, mavi, Math.round(255 * Math.min(1, basamagi / PARILTI_BASAMAK))], (y * en + x) * 4);
      }
    }
    const cv = tuval();
    cv.width = cv.height = en;
    cv.getContext('2d').putImageData(new ImageData(piksel, en, en), 0, 0);
    return cv;
  });
}

/** g'yi golge cokgenine (dunya px; yoksa kirpmadan) kirpip ciz()'i cagirir. (ox, oy): tuvalin sol ust kosesi, dunyada. */
function kirpik(g, poly, ox, oy, ciz) {
  if (!poly) { ciz(); return; }
  g.save();
  g.beginPath();
  g.moveTo(poly[0] - ox, poly[1] - oy);
  for (let i = 2; i < poly.length; i += 2) g.lineTo(poly[i] - ox, poly[i + 1] - oy);
  g.closePath();
  g.clip();
  ciz();
  g.restore();
}

/** Isik resmini basar; alevde halkasini da, nefes gucunde. (x, y): en kucuk halinin sol ust kosesi, tuvalde. */
function resimBas(g, resim, x, y, r, halka, alfa, nefes) {
  g.globalAlpha = alfa;
  if (!halka) { g.drawImage(resim, x, y); return; }
  const en = 2 * r, EN = en + 2 * halka;
  g.drawImage(resim, 0, 0, en, en, x, y, en, en);
  g.globalAlpha = alfa * nefes;
  g.drawImage(resim, en, 0, EN, EN, x - halka, y - halka, EN, EN);
}

/**
 * Isiklari maskelere basar; duran isigin golgesiyle kirpilmis resimlerini saklar.
 *
 * Saklanan resim golge KAYDINA baglidir (renderer._golgeBilgisi): isik yer ya da
 * yaricap degistirince, golgesi degisince yeni kayit gelir ve resim yenilenir.
 * Ilk kez saklanan isik beklemez; saklanmis resmi eskiyen, yeni kayit DURMA_MS
 * ayni kalinca yenilenir, o ana kadar kirpilarak cizilir: havada menzil her
 * pikselde degisirken resim bastan bastan hazirlanmaz.
 *
 * Kayda burada t0 (ms) yazilir: kaydin beklemeye basladigi an. Yalniz bekleyen
 * kayitta vardir: tasinan isigin kaydi ve eskiyen resmin yeni kaydi.
 *
 * Tavan dolunca en uzun suredir ekranda olmayanin tuvalleri yeniden kullanilir:
 * buyuk haritada yurumek bellek buyutmez. Hepsi ekrandaysa fazlasi kirpilarak cizilir.
 */
export class IsikDeposu {
  constructor() {
    this._m = new Map();      // isik anahtari -> { kayit, nokta, duz, kare }; en son kullanilan sonda
    this._kare = 0;
    this._hak = 0;
  }

  /** Her karenin basinda, isiklardan once. */
  yeniKare() { this._kare++; this._hak = KARE_HAKKI; }

  bosalt() { this._m.clear(); }

  /**
   * @param lc, duz   noktali ve puruzsuz maskenin baglami; duz null olabilir (yuz cizilmeyecekse)
   * @param kayit     golge kaydi { poly }; null: golgesiz duz daire
   * @param isik      { anahtar, x, y (merkez, dunyada tam piksel), r, duran, t (ms), halka, nefes }
   *                  halka: alevin en kucuk (r) ve en buyuk (r + halka) yaricapinin farki, 4'un kati; 0 = buyumez.
   *                  nefes: 0 en kucuk .. 1 en buyuk
   * @param alfa      isigin o anki gucu
   */
  bas(lc, duz, kayit, { anahtar, x, y, r, duran, t, halka = 0, nefes = 0 }, alfa, cam) {
    // Golge kapaliyken (kayit yok) resim saklanmaz: hepsi ayni tek resmi kullanir
    const X = x - r, Y = y - r, izgara = duran && kayit, fx = izgara ? X & 3 : 0, fy = izgara ? Y & 3 : 0;
    const hazir = kayit && (duran || t - (kayit.t0 ??= t) >= DURMA_MS) ? this._al(anahtar, kayit, X, Y, r, fx, fy, t, halka) : null;
    for (const g of duz ? [lc, duz] : [lc]) {
      const puruzsuz = g === duz, resim = hazir ? (puruzsuz ? hazir.duz : hazir.nokta) : isikResmi(r, { puruzsuz, fx, fy, halka });
      kirpik(g, hazir ? null : kayit?.poly, cam.x, cam.y, () => resimBas(g, resim, X - cam.x, Y - cam.y, r, halka, alfa, nefes));
    }
  }

  /** Isigin saklanan resimleri; yoksa (hak ve yer varsa) hazirlar. null: bu karede kirpilarak cizilecek. */
  _al(anahtar, kayit, X, Y, r, fx, fy, t, halka) {
    let v = this._m.get(anahtar);
    if (v?.kayit !== kayit) {
      // Saklanmis resim eskidi: yeni kayit DURMA_MS durmadan yeniden hazirlanmaz (tasinan isik gibi)
      if (v && t - (kayit.t0 ??= t) < DURMA_MS) { this._sona(anahtar, v); return null; }
      if (this._hak <= 0) return null;
      if (!v && this._m.size >= DEPO_TAVANI) {
        const [eski, e] = this._m.entries().next().value;
        if (e.kare >= this._kare - 1) return null;      // hepsi ekranda: birbirini atip durmasinlar
        this._m.delete(eski);
        v = e;
      }
      v ||= { nokta: tuval(), duz: tuval() };
      this._hak--;
      for (const [cv, puruzsuz] of [[v.nokta, false], [v.duz, true]]) {
        const resim = isikResmi(r, { puruzsuz, fx, fy, halka }), g = cv.getContext('2d'), en = 2 * r, EN = en + 2 * halka;
        cv.width = resim.width; cv.height = resim.height;         // olcu yazmak tuvali bosaltir
        kirpik(g, kayit.poly, X, Y, () => g.drawImage(resim, 0, 0, en, en, 0, 0, en, en));
        // Halka ayni tuvalde, sagda: ikinci tuval, hazirlanirken karedeki pahali okumayi ikiye katlardi
        if (halka) kirpik(g, kayit.poly, X - halka - en, Y - halka, () => g.drawImage(resim, en, 0, EN, EN, en, 0, EN, EN));
      }
      v.kayit = kayit;
    }
    this._sona(anahtar, v);
    return v;
  }

  /** Bu karede ekranda: sona alinir, tavan dolunca onunki alinmaz. */
  _sona(anahtar, v) {
    v.kare = this._kare;
    this._m.delete(anahtar);
    this._m.set(anahtar, v);
  }
}
