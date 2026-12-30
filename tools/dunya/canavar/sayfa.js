/**
 * tools/dunya/canavar/sayfa.js
 * ---------------------------------------------------------------------------
 * CANAVAR SAYFASI CIZIMI - bir canavar taniminin (tools/dunya/canavar/<ad>.js; yalniz palet
 * ve harf izgaralari) oyun PNG'lerini cizer. Kurallar burada, cizim tanimda.
 *
 * Tanim:
 *   { ad, hucre: { en, boy }, palet: { harf: renk }, belge: [satirlar],
 *     gorunus: { asagi: [k0, k1, k2, k3], yan: [...], yukari: [...] },
 *     olu: [satirlar], golge: { en, boy }, anahat?: false, ucar?: true }
 *   - ad: data/mobs.json dosya adi (tools/dunya/canavar/adlar.js CANAVAR_ADLARI)
 *   - her kare bir satir dizisi (Tuval.izgara bicimi, '.' bos), ANAHATSIZ: kontur(INK) her
 *     kareye ve lese 1 px anahat ekler. Bir gorunusun dort karesi ayni olcude.
 *   - kare hucreye ALT-ORTA hizali basilir: izgaranin alt satiri boy-2'de (anahat boy-1'de,
 *     ayak cizgisi), yatayda ortali. Kare icindeki bos satirlar yerinde kalir (sekme, ziplama).
 *   - anahat: false (gece golgesi) - anahat EKLENMEZ, kenari izgaranin kendi yari saydam
 *     harfleri cizer; kare o 1 px'i de kullanir, alt satiri boy-1'e basar.
 *   - ucar: true (yarasa) - yere basmaz: her karenin altinda UCUS_PAYI kadar bos satir kalir, golge
 *     yerdedir. mobs.json'da da "ucar": true ister (istemci dururken de kanat cirptirir).
 *   - yan gorunus saga bakar; sol satiri sag satirin piksel piksel aynasidir (K2).
 *   - yalniz yan bakan canavar (karga): gorunus yalniz { yan }; asagi ve yukari satirlari da sag
 *     satirin aynisi olur. mobs.json'da "sideOnly": true ister (sunucu o yonleri secmez).
 *   - les: siki olculu tek kare (izgara + anahat).
 *   - belge: mobs/_LAYOUT.txt icin canavarin ne oldugu ve kare anlamlari (ASCII).
 *
 *   YONLER               sayfa satirlari: 0 asagi, 1 sol, 2 sag, 3 yukari (sutunlar kare 0..3)
 *   sayfaCiz(tanim)      -> Tuval(4*en, 4*boy)
 *   oluCiz(tanim)        -> Tuval(les eni + 2, les boyu + 2); anahatsizda izgara olcusu
 *   golgeCiz(en, boy)    -> Tuval(en, boy), K5 golge formulu
 *   anahatPayi(tanim)    1 (anahatli) ya da 0 (anahat: false)
 *   tanimDenetle(tanim)  bicim hatasinda Error (mesajda canavar, gorunus ve kare)
 * ---------------------------------------------------------------------------
 */
import { Tuval } from '../firca.js';
import { INK } from '../nesne.js';

export const YONLER = ['asagi', 'sol', 'sag', 'yukari'];
export const KARE_SAYISI = 4;
const UCUS_PAYI = [6, 8];                   // ucan canavarin alti yerden en az, en cok kac px yukarida
const GORUNUSLER = ['asagi', 'yan', 'yukari'];
const YON_GORUNUSU = { asagi: 'asagi', sol: 'yan', sag: 'yan', yukari: 'yukari' };

/** Anahatin kalinligi: izgaranin cevresinde ayrilan pay (anahatsiz canavarda 0). */
export const anahatPayi = (tanim) => (tanim.anahat === false ? 0 : 1);

/** Tek kare: hucre olcusunde tuval, izgara alt-ortada, anahatli. */
function kareCiz(tanim, satirlar) {
  const { en, boy } = tanim.hucre, pay = anahatPayi(tanim);
  const t = new Tuval(en, boy);
  t.izgara(satirlar, tanim.palet, Math.floor((en - satirlar[0].length) / 2), boy - pay - satirlar.length);
  if (pay) t.kontur(INK);
  return t;
}

/** Butun sayfa: satir = yon, sutun = kare; sol satiri sag hucrenin aynasi. */
export function sayfaCiz(tanim) {
  const { en, boy } = tanim.hucre;
  const t = new Tuval(en * KARE_SAYISI, boy * YONLER.length);
  YONLER.forEach((yon, satir) => {
    for (let kare = 0; kare < KARE_SAYISI; kare++) {
      t.bas(kareCiz(tanim, (tanim.gorunus[YON_GORUNUSU[yon]] || tanim.gorunus.yan)[kare]), kare * en, satir * boy, { aynala: yon === 'sol' });
    }
  });
  return t;
}

/** Les: siki olculu tek kare. */
export function oluCiz(tanim) {
  const s = tanim.olu, pay = anahatPayi(tanim), t = new Tuval(s[0].length + 2 * pay, s.length + 2 * pay);
  t.izgara(s, tanim.palet, pay, pay);
  if (pay) t.kontur(INK);
  return t;
}

/* GOLGE (K5) - karakter golgesinin formulu (tools/dunya/karakter/katman.js karakterGolgesi)
 * olcuye gore: renk ayni, yaricaplar en/2 - 1.5 ve boy/2 - 0.1, r <= 0.5 dolu, r <= 1 dama.
 * Merkez kutunun tam ortasi (K5), boylece 3 px boylu golgede de ust satir bos kalmaz. */
const GOLGE_RENK = [22, 32, 24, 90];
export function golgeCiz(en, boy) {
  const t = new Tuval(en, boy), rx = en / 2 - 1.5, ry = boy / 2 - 0.1;
  for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) {
    const dx = (x + 0.5 - en / 2) / rx, dy = (y + 0.5 - boy / 2) / ry, r = dx * dx + dy * dy;
    if (r <= 0.5 || (r <= 1 && (x + y) % 2 === 0)) t.koy(x, y, GOLGE_RENK);
  }
  return t;
}

/* --- denetim ---------------------------------------------------------------- */
const doluMu = (h) => h !== '.' && h !== ' ';

/** Izgara bicimi: bos olmayan, esit uzunlukta satirlar, palette olan harfler. */
function izgaraHatasi(satirlar, palet) {
  if (!Array.isArray(satirlar) || !satirlar.length || satirlar.some((s) => typeof s !== 'string')) return 'satır dizisi değil';
  const w = satirlar[0].length;
  if (!w) return 'satırlar boş';
  const r = satirlar.findIndex((s) => s.length !== w);
  if (r >= 0) return `satır ${r} uzunluğu ${satirlar[r].length}, ${w} olmalı`;
  for (const [y, s] of satirlar.entries()) {
    const h = [...s].find((c) => doluMu(c) && !palet[c]);
    if (h) return `satır ${y}: palette olmayan harf "${h}"`;
  }
  if (!satirlar.some((s) => [...s].some(doluMu))) return 'hiç dolu piksel yok';
  return null;
}

/**
 * Tanimi denetler (tablo yuklenirken cagrilir); hata varsa canavar, gorunus ve kareyi
 * soyleyen bir Error firlatir. Hucreye sigma: izgara + anahat satir 0'a ve kenar sutunlarina
 * degmez. K1: sayfanin en ust dolu satiri 1 ya da 2.
 */
export function tanimDenetle(tanim) {
  const ad = tanim?.ad;
  const dur = (yer, mesaj) => { throw new Error(`${ad} canavarı${yer ? `, ${yer}` : ''}: ${mesaj}`); };
  if (typeof ad !== 'string' || !/^[a-z]+$/.test(ad)) dur('', 'ad küçük harflerden oluşmalı');
  const { en, boy } = tanim.hucre || {};
  if (!Number.isInteger(en) || !Number.isInteger(boy) || en < 5 || boy < 4) dur('hücre', `geçersiz ölçü ${en}x${boy}`);
  const palet = tanim.palet;
  if (!palet || typeof palet !== 'object') dur('', 'palet yok');
  for (const [h, renk] of Object.entries(palet)) {
    if (h.length !== 1 || !doluMu(h)) dur('palet', `geçersiz harf "${h}"`);
    const gecerli = (typeof renk === 'string' && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(renk))
      || (Array.isArray(renk) && renk.length === 4 && renk.every((v) => Number.isInteger(v) && v >= 0 && v <= 255));
    if (!gecerli) dur('palet', `"${h}" rengi geçersiz`);
  }
  if (!Array.isArray(tanim.belge) || !tanim.belge.length || tanim.belge.some((s) => typeof s !== 'string' || !s.trim())) {
    dur('', 'belge satırları yok (mobs/_LAYOUT.txt için)');
  }
  if (tanim.anahat !== undefined && tanim.anahat !== false) dur('', 'anahat yalnız false olabilir (yoksa anahat çizilir)');
  if (tanim.ucar !== undefined && tanim.ucar !== true) dur('', 'ucar yalnız true olabilir (yoksa canavar yere basar)');
  const pay = anahatPayi(tanim), payAdi = pay ? 'anahat ve ' : '';     // iletide: hucrede neye yer birakildi

  let enUst = boy;
  const yalnizYan = !tanim.gorunus?.asagi && !tanim.gorunus?.yukari;
  for (const gorunus of yalnizYan ? ['yan'] : GORUNUSLER) {
    const kareler = tanim.gorunus?.[gorunus];
    if (!Array.isArray(kareler) || kareler.length !== KARE_SAYISI) dur(`${gorunus} görünüş`, `${KARE_SAYISI} kare olmalı`);
    const ilk = kareler[0];
    kareler.forEach((k, kare) => {
      const yer = `${gorunus} görünüş, kare ${kare}`;
      const hata = izgaraHatasi(k, palet);
      if (hata) dur(yer, hata);
      if (k.length !== ilk.length || k[0].length !== ilk[0].length) {
        dur(yer, `ölçü ${k[0].length}x${k.length}, kare 0 ile aynı (${ilk[0].length}x${ilk.length}) olmalı`);
      }
      const enCok = en - 2 - 2 * pay, boyCok = boy - 1 - 2 * pay;
      if (k[0].length > enCok) dur(yer, `en ${k[0].length}, hücrede en çok ${enCok} (${payAdi}boş kenar sütunu)`);
      if (k.length > boyCok) dur(yer, `boy ${k.length}, hücrede en çok ${boyCok} (${payAdi}boş satır 0)`);
      const ilkDolu = k.findIndex((s) => [...s].some(doluMu));
      enUst = Math.min(enUst, boy - 2 * pay - k.length + ilkDolu);
      const alt = k.length - 1 - k.findLastIndex((s) => [...s].some(doluMu));       // alttaki bos satirlar
      if (tanim.ucar && (alt < UCUS_PAYI[0] || alt > UCUS_PAYI[1])) {
        dur(yer, `uçan canavar yerden ${alt} px yukarıda, ${UCUS_PAYI.join('-')} olmalı`);
      }
    });
    if (!tanim.ucar && ![...ilk[ilk.length - 1]].some(doluMu)) dur(`${gorunus} görünüş, kare 0`, 'alt satır boş - duran canavar yere basmalı');
  }
  if (enUst !== 1 && enUst !== 2) {
    dur('hücre', `sayfanın en üst dolu satırı ${enUst}, 1 ya da 2 olmalı (K1 sıkı hücre) - hücre boyu ${boy - enUst + 1} ya da ${boy - enUst + 2} olmalı`);
  }

  const olu = tanim.olu, oluHata = izgaraHatasi(olu, palet);
  if (oluHata) dur('leş', oluHata);
  const sutunDolu = (x) => olu.some((s) => doluMu(s[x]));
  if (![...olu[0]].some(doluMu) || ![...olu[olu.length - 1]].some(doluMu) || !sutunDolu(0) || !sutunDolu(olu[0].length - 1)) {
    dur('leş', 'izgara sıkı değil (dört kenarında da dolu piksel olmalı)');
  }
  const { en: gEn, boy: gBoy } = tanim.golge || {};
  if (!Number.isInteger(gEn) || !Number.isInteger(gBoy) || gEn < 3 || gBoy < 2 || gEn > en) dur('gölge', `geçersiz ölçü ${gEn}x${gBoy}`);
}
