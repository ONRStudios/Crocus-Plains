// Kaynak dugumleri ve istasyonlar - 1. alt parcanin susleriyle (nesne.js) ayni tarz:
// ayni palet, dama gecis, sol-ust isik, 1 px koyu kontur. Agaclar, cali, kuyu ve tabela
// nesne.js cizimlerinin KENDISI; burada yalniz yeni tarifler (kutuklar, otlar, kovan,
// istasyonlar ve yikiklari, pazar tezgahi, kiralik tabelasi) var. Her fonksiyon bir Tuval doner.
//
// Olcu kurallari:
//   - Kutuk, agacinin ayak hizasinda: resmin alti ayak noktasinin agactaki kadar (ayakPay)
//     altinda; govde genisligi ve kok yayilmasi agactakiyle ayni. Kutuk 10 px'ten alcak
//     (yuzey maskesinde tamamen ust yuz: zemin gibi aydinlanir).
//   - Istasyon, tezgah ve tabela YERE GOLGE CIZMEZ: oyun bunlarin altina golge lekesini
//     kendisi koyar (dugumlerde shadowBlob: false var, istasyonda yok). Cizimin tabani
//     resmin alt kenarina oturur ve carpisma kutusuyla ortusur (testler 6.8).
import { Tuval, hash } from './firca.js';
import * as N from './nesne.js';

const { INK, golge } = N;

// nesne.js ile AYNI palet degerleri (orada disa acik degiller)
const AHSAP = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47', '#b88a5c', '#d2a878'];
const TAS = ['#3b3a45', '#5c5a68', '#7b7988', '#9a98a6', '#bab8c4', '#dcdae2'];
const GOVDE = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47'];
const KESIK = ['#a37c50', '#b8935f', '#d8b88a'];
const KAB = ['#3a2519', '#4f3726', '#6e4e35', '#8a6544', '#a07a55'];
// yeni tonlar
export const DEMIR = ['#24202c', '#36323f', '#4e4a5a', '#6c6878', '#8e8a9c', '#b8b4c4'];
export const KOR = ['#3a1a14', '#7a2418'];                              // sonmus kor, alev konturu
export const ALEV = ['#c0452a', '#e86a2c', '#f6a63a', '#ffd86a', '#fff4c8'];   // disi -> ozu
export const KUL = ['#3a3434', '#4a4246', '#6a6266'];
const BEZ_K = ['#8e2f2a', '#c0453a', '#e2785f'];                        // tente kirmizi seridi
const BEZ_A = ['#cdbd98', '#efe4c8', '#fffaf0'];                        // tente krem seridi
export const TENTE = [...BEZ_K, ...BEZ_A];
export const ALTIN = ['#a8812c', '#f2c14e', '#ffe08a'];

export const elipsIc = (x, y, cx, cy, rx, ry) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
const elipsD = (x, y, cx, cy, rx, ry) => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
/** Satir: x0..x1 arasini renkle (ya da (x, i) => renk) doldurur. */
export const satir = (b, y, x0, x1, renk) => { for (let x = x0; x <= x1; x++) b.koy(x, y, typeof renk === 'function' ? renk(x, x - x0) : renk); };
export const dikdortgen = (b, x0, y0, x1, y1, renk) => { for (let y = y0; y <= y1; y++) satir(b, y, x0, x1, typeof renk === 'function' ? (x, i) => renk(x, y, i, y - y0) : renk); };
/** Yerdeki golgeyi atar: yalniz opak (alfa >= 128) pikseller kalir. */
export function golgesiz(t) {
  const k = new Tuval(t.w, t.h);
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) { const p = t.al(x, y); if (p && p[3] >= 128) k.koy(x, y, p); }
  return k;
}
/** Alttaki bos satirlari keser: cizimin tabani resmin alt kenarina oturur. */
export function altiKirp(t) {
  let alt = 0;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (t.dolu(x, y)) alt = y;
  const k = new Tuval(t.w, alt + 1); k.bas(t, 0, 0);
  return k;
}
/** Konturlu parca: ciz(b) bos tuvale boyar, kontur eklenir, t'ye basilir. */
export function parca(t, ciz, kontur = INK) { const b = new Tuval(t.w, t.h); ciz(b); b.kontur(kontur); t.bas(b, 0, 0); }

// ---------------------------------------------------------------------------
// KUTUKLER: agacin govdesi ayni yerde, ayni genislikte kesilmis; kesik yuzde halkalar,
// yanda yonga. Agac ile kutuk ayni ayakPay'i kullanir (bkz. kaynakSeti.js).
//   W,H     resim; govde resmin ortasinda (agactaki gibi x0 = W/2 - gen/2)
//   son     govdenin son satiri (agacla ayni: mese/cam ayak satirinin bir ustu, hus ayak satiri)
// ---------------------------------------------------------------------------
const KUTUK = {
  mese: { W: 24, H: 18, son: 11, gen: 6, kok: 9, kokSatir: 2, kontur: GOVDE[0], golgeR: 7.5 },
  cam: { W: 20, H: 14, son: 9, gen: 4, kok: 6, kokSatir: 1, kontur: GOVDE[0], golgeR: 5.5 },
  hus: { W: 20, H: 14, son: 10, gen: 4, kok: 5, kokSatir: 1, kontur: '#4a4038', golgeR: 5.5 },
};
function kabukRengi(tur, x, y, i, gen, j) {
  if (tur === 'hus') {
    if (j === 1 && i > 0 && i < 3) return '#2f2a28';                                     // tek kara serit
    return i === 0 ? '#ffffff' : i === gen - 1 ? '#b9b0a2' : '#e9e3d6';
  }
  if (hash(x, y, 7) < 0.12) return GOVDE[1];
  if (tur === 'cam') return i === 0 ? GOVDE[3] : GOVDE[2];
  return i === 0 ? GOVDE[3] : i === gen - 1 ? GOVDE[1] : GOVDE[2];
}
export function kutukKesik(tur) {
  const { W, H, son, gen, kok, kokSatir, kontur, golgeR } = KUTUK[tur];
  const t = new Tuval(W, H), cx = W / 2, e0 = son - kokSatir - 5;         // e0: kesik yuzun ust satiri
  golge(t, cx, son + 1.3, golgeR, 1.8, 80);
  parca(t, (b) => {
    for (let y = e0 + 1; y <= son; y++) {
      const g = y > son - kokSatir ? kok : gen, x0 = cx - (g >> 1);
      for (let x = x0; x < x0 + g; x++) b.koy(x, y, kabukRengi(tur, x, y, x - x0, g, y - e0 - 2));
    }
    // kesik yuz: 3 satirlik elips; dis halka acik (ust-sol isik), ic halka, ozde koyu nokta
    const rx = gen / 2, cy = e0 + 1.5;
    for (let y = e0; y <= e0 + 2; y++) for (let x = cx - rx; x < cx + rx; x++) {
      if (!elipsIc(x, y, cx, cy, rx, 1.5)) continue;
      const d = elipsD(x, y, cx, cy, rx, 1.5), sag = x >= cx;
      b.koy(x, y, d > 0.72 ? (y === e0 + 2 || (sag && y > e0) ? KESIK[1] : KESIK[2]) : d > 0.3 ? KESIK[2] : KESIK[0]);
    }
  }, kontur);
  // yongalar (yerde, kontursuz)
  [[-gen / 2 - 3, 0, KESIK[2]], [-gen / 2 - 2, 1, KESIK[1]], [gen / 2 + 2, 1, KESIK[2]], [gen / 2 + 3, 0, KESIK[1]]]
    .forEach(([dx, dy, c]) => t.koy(cx + dx, son + dy, c));
  return t;
}

// ---------------------------------------------------------------------------
// OTLAR: lif otu (ince uzun yapraklar, uclarinda ak pamuk puskulleri) ve kesik saplari;
// sifali ot (cay yesili yaprak rozeti, minik papatyalar) ve yolunmus saplari.
// ---------------------------------------------------------------------------
const LIF = ['#3e5a2a', '#5f7f36', '#86a446', '#b5c46a', '#e0d890'];
const PAMUK = ['#ffffff', '#f6efd8', '#d8c99e'];
/** Pamuk puskulleri: [sapin dibi x, puskulun ortasi x, ust satiri]. Lif otunu sus otlarindan bunlar ayirir. */
const PUSKUL = [[7, 3, 5], [8, 7, 1], [10, 12, 0], [11, 16, 4], [9, 10, 6]];
const LIF_YAPRAK = [[7, 13, -1.6], [8, 15, -0.9], [9, 16, -0.2], [9, 14, 0.5], [10, 15, 1.1], [10, 12, 1.8], [8, 11, -2.4], [11, 11, 2.6], [6, 9, -3], [12, 9, 3]];
// Ince saplar suslerdeki otlar gibi KONTURSUZ: kontur saplari kalinlastirip koyu bir yigin yapar.
export function lifOtu() {
  const W = 20, H = 19, t = new Tuval(W, H), zemin = 17;
  golge(t, 10, zemin + 0.6, 6.5, 1.6, 80);
  LIF_YAPRAK.forEach(([x, boy, egim]) => {
    const kenar = Math.abs(x - 9) > 2 ? 1 : 0;                    // dip yuvarlak: kenardaki yapraklar bir satir yukaridan baslar
    for (let j = 0; j < boy; j++) {
      const u = j / boy, xx = x + Math.round(egim * u * u * 2.2), y = zemin - kenar - j;
      t.koy(xx, y, u > 0.84 ? LIF[4] : u > 0.6 ? LIF[3] : u > 0.3 ? LIF[2] : u > 0.12 ? LIF[1] : LIF[0]);
      if (u < 0.45 && j) t.koy(xx + (egim < 0 ? 1 : -1), y, u < 0.15 ? LIF[1] : LIF[2]);             // yapragin kalin dibi
    }
  });
  for (const [x0, x1, y0] of PUSKUL) {
    for (let y = y0 + 4; y <= zemin - 2; y++) { const u = (zemin - y) / (zemin - y0); t.koy(Math.round(x0 + (x1 - x0) * u * u), y, LIF[2]); }
    for (let y = 0; y < 4; y++) for (let x = -1; x <= 1; x++) if (x === 0 || (y > 0 && y < 3)) t.koy(x1 + x, y0 + y, PAMUK[y === 3 ? 2 : y === 2 || x === 1 ? 1 : 0]);
  }
  return t;
}
export function lifKesik() {
  const W = 18, H = 8, t = new Tuval(W, H), zemin = 6;
  golge(t, 9, zemin + 0.6, 6, 1.4, 80);
  [[4, 2], [5, 3], [7, 2], [8, 4], [9, 3], [10, 2], [11, 4], [13, 3]].forEach(([x, boy]) => {
    for (let j = 0; j < boy; j++) t.koy(x, zemin - j, j === boy - 1 ? LIF[4] : j ? LIF[2] : LIF[0]);
  });
  [[2, zemin, LIF[3]], [3, zemin, LIF[2]], [14, zemin, LIF[3]], [15, zemin - 1, LIF[3]]].forEach(([x, y, c]) => t.koy(x, y, c));   // dusen yaprak
  return t;
}
const SIFA = ['#1f4634', '#2f6a48', '#438a5a', '#62a874', '#8cc890'];
const PAPATYA = ['#e8e4d8', '#ffffff', '#f6c84a'];
// Yapraklar agac tepesiyle ayni yontemle: her yaprak kendi sol-ust isigini alir, ondeki
// yapragin altinda kalan arka yaprak pikseli koyu (kume ayrimi), orta damar acik.
const SIFA_YAPRAK = [[4.5, 10, 3.8, 2.4], [13.5, 10, 3.8, 2.4], [6.5, 7.6, 3, 2.6], [11.5, 7.6, 3, 2.6], [9, 10.6, 4.6, 2.6]];
export function sifaliOt() {
  const W = 18, H = 15, t = new Tuval(W, H);
  golge(t, 9, 13, 7, 1.6, 80);
  parca(t, (b) => {
    [[5, 2, 2], [9, 0, 0], [13, 2, -2]].forEach(([x, y0, yon]) => {           // cicek saplari
      for (let y = y0 + 1; y <= 8; y++) b.koy(x + (y < y0 + 3 ? 0 : Math.round(yon * (y - y0 - 3) / 6)), y, SIFA[2]);
    });
    const kim = new Int8Array(W * H).fill(-1);
    SIFA_YAPRAK.forEach(([cx, cy, rx, ry], i) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (elipsIc(x, y, cx, cy, rx, ry)) kim[y * W + x] = i; });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = kim[y * W + x]; if (i < 0) continue;
      const [cx, cy, rx, ry] = SIFA_YAPRAK[i], dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      const v = 0.6 - dx * 0.35 - dy * 0.55 + ((x + y) % 2 ? 0.05 : -0.05);
      const ust = y > 0 ? kim[(y - 1) * W + x] : -1;
      b.koy(x, y, ust > i ? SIFA[1] : Math.abs(dx) < 0.2 && dy < 0.3 ? SIFA[4] : v > 0.8 ? SIFA[4] : v > 0.5 ? SIFA[3] : v > 0.2 ? SIFA[2] : SIFA[1]);
    }
  }, SIFA[0]);
  [[5, 2], [9, 0], [13, 2]].forEach(([x, y]) => {                          // papatyalar (konturun ustunde)
    [[0, -1], [-1, 0], [1, 0], [0, 1]].forEach(([a, c], i) => t.koy(x + a, y + c + 1, PAPATYA[i % 2 ? 1 : 0]));
    t.koy(x, y + 1, PAPATYA[2]);
  });
  return t;
}
export function sifaliKesik() {
  const W = 16, H = 8, t = new Tuval(W, H), zemin = 6;
  golge(t, 8, zemin + 0.6, 5.5, 1.4, 80);
  [[4, 2, 0], [6, 4, -1], [8, 3, 0], [9, 5, 1], [11, 3, 1]].forEach(([x, boy, yon]) => {
    for (let j = 0; j < boy; j++) t.koy(x + (j === boy - 1 ? yon : 0), zemin - j, j === 0 ? SIFA[1] : j === boy - 1 ? SIFA[4] : SIFA[3]);
  });
  [[5, zemin - 2], [10, zemin - 3], [7, zemin]].forEach(([x, y]) => t.koy(x, y, SIFA[2]));   // kalan yaprak tomurcuklari
  return t;
}

// ---------------------------------------------------------------------------
// KOVAN: kutuk-kovan (nesne.js kutugu). Dolu: kesik yuzde altin petek, akan bal, giris
// deliginde ve ustte arilar. Bos: kovuk karanlik, petek ve ari yok.
// ---------------------------------------------------------------------------
const BAL = ['#7a4a12', '#b8741e', '#e0a83a', '#f6d06a', '#fff0a8'];
export function kovan(dolu = true) {
  const W = 22, H = 22, OX = 1, OY = 4, t = new Tuval(W, H);
  t.bas(N.kutuk(), OX, OY);
  const cx = 10 + OX, cy = 6.2 + OY;                                        // kutugun kesik yuzu
  for (let y = OY + 3; y <= OY + 9; y++) for (let x = OX + 3; x <= OX + 16; x++) {
    const d = elipsD(x, y, cx, cy, 6.2, 3);
    if (d > 0.74) continue;
    if (dolu) t.koy(x, y, y <= cy - 1.6 ? BAL[3] : (x + (y % 2 ? 1 : 0)) % 3 === 0 ? BAL[1] : (x + y) % 2 ? BAL[2] : BAL[3]);
    else t.koy(x, y, d > 0.5 ? KAB[1] : '#24150e');
  }
  t.koy(OX + 9, OY + 11, '#24150e'); t.koy(OX + 10, OY + 11, '#24150e');   // giris deligi
  if (!dolu) return t;
  t.koy(cx - 2, cy - 1, BAL[4]); t.koy(cx + 2, cy, BAL[4]);                // parilti
  for (let y = OY + 8; y <= OY + 12; y++) t.koy(OX + 13, y, y < OY + 12 ? BAL[2] : BAL[1]);   // akan bal
  t.koy(OX + 13, OY + 13, BAL[3]); t.koy(OX + 14, OY + 12, BAL[2]);
  const ari = (x, y) => { t.koy(x, y, '#2a1f24'); t.koy(x + 1, y, ALTIN[1]); t.koy(x, y - 1, '#e8f4fb'); };
  ari(3, 4); ari(15, 2); ari(19, 7); ari(OX + 11, OY + 11);
  return t;
}

// ---------------------------------------------------------------------------
// ISTASYONLAR
// ---------------------------------------------------------------------------
/** Tezgah: arka rafta asili testere ve cekic, ustte rende ve talas, mengene, alt rafta tahta. */
export function tezgah() {
  const W = 30, H = 24, t = new Tuval(W, H);
  parca(t, (b) => {
    // arka tahta ve dikmeleri
    [5, 24].forEach((x) => dikdortgen(b, x, 2, x + 1, 9, (xx) => (xx === x ? AHSAP[3] : AHSAP[1])));
    dikdortgen(b, 5, 3, 24, 7, (x, y) => (y === 3 ? AHSAP[3] : (x === 5 || x === 24) ? AHSAP[2] : hash(x, y >> 1, 5) < 0.12 ? AHSAP[1] : AHSAP[2]));
    // asili testere (agiz + disler + sap) ve cekic
    dikdortgen(b, 8, 4, 14, 5, (x, y) => (y === 4 ? TAS[5] : TAS[4]));
    satir(b, 6, 8, 14, (x) => (x % 2 ? TAS[3] : null));
    dikdortgen(b, 15, 4, 16, 6, (x) => (x === 15 ? AHSAP[5] : AHSAP[4]));
    for (let y = 4; y <= 8; y++) b.koy(20, y, y === 4 ? TAS[2] : AHSAP[4]);
    satir(b, 4, 19, 21, (x) => (x === 19 ? TAS[3] : TAS[2]));
    // ust yuz (tahtalar) ve on kenar
    dikdortgen(b, 3, 9, 26, 12, (x, y) => (y === 9 ? AHSAP[5] : y === 11 && (x + 3) % 9 ? AHSAP[3] : hash(x, y, 6) < 0.1 ? AHSAP[3] : AHSAP[4]));
    dikdortgen(b, 3, 13, 26, 15, (x, y) => (y === 13 ? AHSAP[3] : y === 15 ? AHSAP[1] : x < 5 ? AHSAP[3] : AHSAP[2]));
    // ayaklar (on genis, arka koyu ve kisa) ve alt raf
    [3, 24].forEach((x) => dikdortgen(b, x, 16, x + 2, 22, (xx) => (xx === x ? AHSAP[4] : xx === x + 1 ? AHSAP[3] : AHSAP[2])));
    [6, 22].forEach((x) => dikdortgen(b, x, 16, x + 1, 18, AHSAP[1]));
    dikdortgen(b, 6, 19, 23, 20, (x, y) => (y === 19 ? AHSAP[3] : AHSAP[1]));
    [[9, 17], [12, 17], [15, 17]].forEach(([x, y]) => { dikdortgen(b, x, y, x + 1, y + 1, KESIK[1]); b.koy(x, y, KESIK[2]); b.koy(x + 1, y + 1, KESIK[0]); });
    satir(b, 18, 17, 21, AHSAP[4]);
    // mengene (sol on kose)
    dikdortgen(b, 4, 11, 7, 14, (x, y) => (y === 11 ? AHSAP[4] : x === 4 ? AHSAP[3] : AHSAP[1]));
    satir(b, 13, 3, 8, (x) => (x === 3 || x === 8 ? TAS[2] : null));
    // rende ve talas
    dikdortgen(b, 18, 10, 22, 11, (x, y) => (y === 10 ? AHSAP[2] : AHSAP[1]));
    b.koy(19, 9, AHSAP[2]); b.koy(21, 10, TAS[4]);
    [[10, 10], [11, 11], [13, 10], [14, 11], [16, 12], [24, 11]].forEach(([x, y], i) => b.koy(x, y, i % 2 ? KESIK[1] : KESIK[2]));
  });
  return t;
}

/** Ocak: tugla govde, ustte kor yatagi ve koruk, onde kemerli agiz (kor isigi), arkada baca. */
const TUGLA = (x, y, x0, y0) => {
  const s = Math.floor((y - y0) / 3), tx = (x - x0 + (s % 2 ? 2 : 0)) % 5, ty = (y - y0) % 3;
  return tx === 0 || ty === 2 ? TAS[1] : ty === 0 ? TAS[3] : TAS[2];
};
export const OCAK_ISIK = [ALEV[1], ALEV[2], ALEV[3], ALEV[4]];
export const OCAK_UST = [TAS[4], TAS[5]];
export function ocak() {
  const W = 30, H = 36, t = new Tuval(W, H);
  parca(t, (b) => {
    // baca ve davlumbaz (yukari daralir)
    for (let y = 0; y <= 15; y++) {
      const yg = y < 6 ? 4 : 4 + Math.round((y - 6) * 0.45), x0 = 15 - yg, x1 = 14 + yg;
      for (let x = x0; x <= x1; x++) b.koy(x, y, y === 0 ? TAS[4] : x === x0 ? TAS[3] : x === x1 ? TAS[1] : TUGLA(x, y, 0, 1));
    }
    satir(b, 1, 12, 17, '#1d1418');                                          // baca agzi
    // govde
    dikdortgen(b, 3, 19, 26, 34, (x, y) => (x === 3 ? TAS[3] : x === 26 ? TAS[1] : TUGLA(x, y, 3, 19)));
    // ust tas: kenarlari yatay yuz, ortasinda kor yatagi
    dikdortgen(b, 2, 16, 27, 18, (x, y) => (y === 16 ? TAS[5] : y === 18 ? TAS[3] : TAS[4]));
    dikdortgen(b, 8, 16, 21, 17, (x, y) => (x === 8 || x === 21 ? KOR[0] : y === 16 ? (x % 3 ? ALEV[1] : ALEV[3]) : (x % 2 ? ALEV[0] : ALEV[2])));
    // koruk (sagda) ve demirci kiskaci (solda)
    dikdortgen(b, 22, 12, 26, 15, (x, y) => (y === 12 ? AHSAP[4] : x === 22 ? '#8a5d3d' : (x + y) % 3 ? '#6b4530' : '#4a2f20'));
    b.koy(21, 15, TAS[2]); b.koy(27, 12, AHSAP[3]); b.koy(27, 13, AHSAP[3]);
    for (let y = 9; y <= 15; y++) b.koy(4 + ((15 - y) >> 2), y, TAS[3]);
    // kemerli agiz ve kor
    for (let y = 22; y <= 33; y++) for (let x = 9; x <= 20; x++) {
      const kemer = y >= 25 || elipsIc(x, y, 15, 25.5, 6, 3.6);
      if (!kemer) continue;
      const kenar = !(y >= 25 ? x > 9 && x < 20 : elipsIc(x, y, 15, 25.6, 5, 2.8)) || y === 33;
      if (kenar) { b.koy(x, y, (x + y) % 2 ? TAS[3] : TAS[2]); continue; }
      b.koy(x, y, y >= 31 ? ((x + y) % 2 ? ALEV[3] : ALEV[2]) : y >= 29 ? ((x * 3 + y) % 4 ? ALEV[1] : ALEV[2]) : y >= 27 ? ((x + y) % 3 ? KOR[1] : ALEV[0]) : '#1d1418');
    }
    b.koy(15, 31, ALEV[4]); b.koy(13, 32, ALEV[4]);
  });
  return t;
}

/** Kamp atesi: tas halka, capraz kutukler, uc dilli alev. Alev ve kor isik verir (yuzey maskesi). */
function alevDili(b, cx, ust, alt, gen) {
  for (let y = ust; y <= alt; y++) {
    const u = (y - ust) / (alt - ust), yg = gen * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.5) * (u > 0.85 ? 1 - (u - 0.85) * 1.6 : 1);
    const kay = Math.round(Math.sin(u * 5 + cx) * 0.6 * (1 - u));
    for (let x = Math.round(cx - yg); x <= Math.round(cx + yg); x++) {
      const d = Math.abs(x + 0.5 - cx - kay) / Math.max(0.6, yg);
      b.koy(x + kay, y, d < 0.3 && u > 0.55 ? ALEV[4] : d < 0.55 && u > 0.3 ? ALEV[3] : d < 0.8 ? ALEV[2] : ALEV[1]);
    }
  }
}
const tasTopak = (b, cx, cy, rx, ry) => {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    if (!elipsIc(x, y, cx, cy, rx, ry)) continue;
    const v = 0.6 - (x + 0.5 - cx) / rx * 0.4 - (y + 0.5 - cy) / ry * 0.5;
    b.koy(x, y, v > 0.85 ? TAS[5] : v > 0.55 ? TAS[4] : v > 0.25 ? TAS[3] : TAS[2]);
  }
};
export const ATES_UST = [...TAS, ...KUL, ...KAB, ...KESIK, KOR[0], INK];
export const ATES_ISIK = [ALEV[1], ALEV[2], ALEV[3], ALEV[4]];
export function kampAtesi() {
  const W = 22, H = 24, t = new Tuval(W, H), cx = 11, cy = 19.5;
  const taslar = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + 0.3; return [cx + 7 * Math.cos(a), cy + 2.8 * Math.sin(a), Math.sin(a)]; });
  parca(t, (b) => {
    taslar.filter((s) => s[2] < 0).forEach(([x, y]) => tasTopak(b, x, y, 1.8, 1.3));
    for (let y = 16; y <= 23; y++) for (let x = 3; x <= 19; x++) if (elipsIc(x, y, cx, cy, 5.6, 2.2)) b.koy(x, y, (x + y) % 3 ? KUL[1] : KUL[0]);
    // capraz kutukler: uclari kesik yuz, ortasi kararmis
    [[6, 17, 16, 21], [16, 17, 6, 21]].forEach(([x0, y0, x1, y1]) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n), u = i / n;
        const c = u < 0.12 || u > 0.88 ? KESIK[2] : u > 0.3 && u < 0.7 ? KOR[0] : KAB[3];
        b.koy(x, y, c); b.koy(x, y + 1, u < 0.12 || u > 0.88 ? KESIK[0] : KAB[1]);
      }
    });
  });
  parca(t, (b) => { alevDili(b, 8.5, 9, 18, 2.2); alevDili(b, 13.8, 10, 18, 2); alevDili(b, 11, 4, 18, 3.2); }, KOR[1]);
  parca(t, (b) => taslar.filter((s) => s[2] >= 0).forEach(([x, y]) => tasTopak(b, x, y, 1.9, 1.4)));
  t.koy(7, 3, ALEV[3]); t.koy(15, 6, ALEV[2]);                              // kivilcim
  return t;
}

/** Dokuma tezgahi: iki dikme, ust kiris, cozgu iplikleri, yarisi dokunmus cizgili bez, mekik. */
export function dokuma() {
  const W = 28, H = 32, t = new Tuval(W, H);
  parca(t, (b) => {
    [5, 21].forEach((x) => dikdortgen(b, x, 2, x + 1, 28, (xx) => (xx === x ? AHSAP[4] : AHSAP[2])));
    dikdortgen(b, 3, 29, 24, 30, (x, y) => (x > 8 && x < 19 ? null : y === 29 ? AHSAP[3] : AHSAP[1]));   // ayaklar
    dikdortgen(b, 3, 3, 24, 4, (x, y) => (y === 3 ? AHSAP[5] : AHSAP[3]));                              // ust kiris
    for (let x = 8; x <= 19; x++) if (x % 2 === 0) for (let y = 5; y <= 18; y++) b.koy(x, y, y < 7 ? '#cdbd98' : '#efe4c8');   // cozgu
    dikdortgen(b, 7, 11, 20, 11, AHSAP[3]);                                                             // gucu
    dikdortgen(b, 8, 19, 19, 24, (x, y) => {                                                            // dokunmus bez
      const serit = y === 21 || y === 22 ? ['#a8402f', '#d8664c'] : ['#3d64a6', '#5b8fd6'];
      return x === 8 ? serit[1] : (x + y) % 2 ? serit[0] : serit[1];
    });
    dikdortgen(b, 6, 25, 21, 26, (x, y) => (y === 25 ? AHSAP[4] : AHSAP[1]));                           // gogus kirisi
    satir(b, 18, 11, 16, (x) => (x === 11 || x === 16 ? AHSAP[3] : AHSAP[5]));                          // mekik
    b.koy(13, 17, '#d8664c'); b.koy(14, 17, '#d8664c');
  });
  return t;
}

/** Ors: kutuk tabana oturmus demir ors (boynuz solda), yuzunde cekic. */
export function ors() {
  const W = 26, H = 26, t = new Tuval(W, H);
  parca(t, (b) => {
    for (let y = 14; y <= 24; y++) {
      const kok = y >= 23, x0 = kok ? 3 : 4, x1 = kok ? 22 : 21;
      for (let x = x0; x <= x1; x++) b.koy(x, y, x - x0 < 2 ? KAB[3] : x1 - x < 3 ? KAB[1] : hash(x >> 1, y, 94) < 0.18 ? KAB[1] : KAB[2]);
    }
    for (let y = 11; y <= 17; y++) for (let x = 4; x <= 21; x++) {
      if (!elipsIc(x, y, 13, 14.2, 9, 2.8)) continue;
      const d = elipsD(x, y, 13, 14.2, 9, 2.8);
      b.koy(x, y, d > 0.82 ? KAB[2] : d > 0.6 ? KESIK[2] : d > 0.35 ? KESIK[1] : KESIK[2]);
    }
    // ors: ayaklar, bel, govde, yuz, boynuz, topuk
    dikdortgen(b, 7, 12, 18, 13, (x, y) => (x < 9 ? DEMIR[3] : y === 13 ? DEMIR[1] : DEMIR[2]));
    dikdortgen(b, 9, 10, 16, 11, (x) => (x === 9 ? DEMIR[3] : DEMIR[1]));
    dikdortgen(b, 6, 7, 19, 9, (x, y) => (x < 8 ? DEMIR[4] : y === 9 ? DEMIR[1] : x > 17 ? DEMIR[2] : DEMIR[3]));
    dikdortgen(b, 6, 5, 20, 6, (x, y) => (y === 5 ? DEMIR[5] : DEMIR[4]));
    satir(b, 5, 3, 5, DEMIR[4]); satir(b, 6, 2, 5, (x) => (x === 2 ? DEMIR[3] : DEMIR[4])); satir(b, 7, 4, 5, DEMIR[3]); b.koy(5, 8, DEMIR[2]);
    dikdortgen(b, 20, 7, 21, 8, DEMIR[2]); b.koy(21, 6, DEMIR[3]);
    // cekic yuzde
    satir(b, 4, 9, 14, AHSAP[4]); dikdortgen(b, 15, 3, 16, 4, (x, y) => (y === 3 ? DEMIR[4] : DEMIR[2]));
  });
  return t;
}

/** Kazan: uc tas uzerinde demir kazan, icinde kopuren yesil iksir, kepce. */
const KAZAN = ['#1c1a22', '#2a2732', '#3c3846', '#55505f', '#77718a', '#9a96ac'];
export function kazan() {
  const W = 26, H = 28, t = new Tuval(W, H);
  parca(t, (b) => {
    tasTopak(b, 13, 23.2, 3, 1.6);                                            // arka tas
    for (let y = 24; y <= 26; y++) for (let x = 7; x <= 19; x++) b.koy(x, y, (x + y) % 3 ? KUL[1] : KUL[0]);
    satir(b, 25, 9, 12, KOR[0]); satir(b, 25, 14, 17, KAB[1]);
    tasTopak(b, 5, 24.5, 3.4, 2.1); tasTopak(b, 21, 24.5, 3.4, 2.1);
    for (let y = 8; y <= 23; y++) for (let x = 2; x <= 23; x++) {               // gobek
      if (!elipsIc(x, y, 13, 14.5, 10.2, 8.2)) continue;
      const v = 0.6 - (x + 0.5 - 13) / 10 * 0.45 - (y + 0.5 - 14.5) / 8 * 0.4 + ((x + y) % 2 ? 0.04 : -0.04);
      b.koy(x, y, v > 0.95 ? KAZAN[5] : v > 0.75 ? KAZAN[4] : v > 0.5 ? KAZAN[3] : v > 0.25 ? KAZAN[2] : KAZAN[1]);
    }
    for (let y = 5; y <= 11; y++) for (let x = 2; x <= 24; x++) {              // agiz ve iksir
      if (!elipsIc(x, y, 13, 8, 10.8, 2.9)) continue;
      const ic = elipsIc(x, y, 13, 8.3, 8.6, 1.9);
      b.koy(x, y, ic ? ((x * 7 + y * 3) % 11 === 0 ? '#c4ec8e' : y < 8 ? '#5aa858' : '#3f8a46') : y < 8 ? KAZAN[5] : KAZAN[3]);
    }
    b.koy(9, 8, '#8fd07a'); b.koy(15, 7, '#c4ec8e'); b.koy(11, 9, '#8fd07a');
    [1, 24].forEach((x) => { b.koy(x, 11, KAZAN[3]); b.koy(x, 12, KAZAN[2]); });   // kulplar
    for (let i = 0; i <= 5; i++) { b.koy(17 + i, 7 - i, AHSAP[4]); b.koy(18 + i, 7 - i, AHSAP[2]); }   // kepce sapi
  });
  return t;
}

/** Kuyu: nesne.js kuyusu, golgesiz ve tabani resmin altinda. */
export const kuyuIstasyon = () => altiKirp(golgesiz(N.kuyu()));

/** Tabela: nesne.js yon tabelasi + direkte iliskili bir duyuru kagidi (okunabilir isareti). */
export function tabelaIstasyon() {
  const t = altiKirp(golgesiz(N.tabela()));
  parca(t, (b) => {
    dikdortgen(b, 8, 18, 12, 22, (x, y) => (y === 18 ? '#fffaf0' : x === 12 ? '#cdbd98' : '#efe4c8'));
    satir(b, 20, 9, 11, '#9a8a6a'); b.koy(9, 21, '#9a8a6a'); b.koy(10, 21, '#9a8a6a');
    b.koy(10, 18, '#c0453a');                                                 // raptiye
  });
  return t;
}

// ---------------------------------------------------------------------------
// YIKIKLAR (aidati odenmemis arazide): ayni resim olcusu (yapinin ayak izi degismez),
// cizim yere cokmus bir yigin. Alcak oldugu icin yuzey maskesinde zemin gibi aydinlanir.
// ---------------------------------------------------------------------------
function yikik(W, H, ciz) { const t = new Tuval(W, H); parca(t, ciz); return t; }
const tahta = (b, x0, y0, x1, y1, ac = AHSAP[4], koyu = AHSAP[2]) => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); b.koy(x, y, ac); b.koy(x, y + 1, koyu); }
};
export const tezgahYikik = () => yikik(30, 24, (b) => {
  tahta(b, 4, 17, 24, 20, AHSAP[4], AHSAP[2]); tahta(b, 6, 15, 26, 18, AHSAP[5], AHSAP[3]);    // kirik ust tahtalar
  dikdortgen(b, 24, 15, 26, 22, (x) => (x === 24 ? AHSAP[4] : AHSAP[2]));                    // ayakta kalan ayak
  tahta(b, 3, 22, 11, 21, AHSAP[3], AHSAP[1]); tahta(b, 14, 22, 21, 22, AHSAP[3], AHSAP[1]);
  dikdortgen(b, 9, 14, 14, 14, TAS[4]); satir(b, 15, 9, 14, (x) => (x % 2 ? TAS[2] : null));  // testere agzi
  [[17, 21], [20, 20], [7, 20]].forEach(([x, y]) => b.koy(x, y, KESIK[2]));
});
export const ocakYikik = () => yikik(30, 36, (b) => {
  // govdenin alt kismi ayakta (kirik ust kenar), agzi sonmus; baca taslari etrafa dagilmis
  for (let y = 26; y <= 34; y++) for (let x = 3; x <= 26; x++) {
    if (y < 26 + Math.round(2 + 2 * Math.sin(x * 0.9) + hash(x, 0, 35) * 2)) continue;
    b.koy(x, y, x === 3 ? TAS[3] : x === 26 ? TAS[1] : TUGLA(x, y, 3, 19));
  }
  for (let y = 29; y <= 34; y++) for (let x = 11; x <= 18; x++) if (y > 29 || (x > 11 && x < 18)) b.koy(x, y, y === 34 ? KUL[2] : (x + y) % 4 ? '#1d1418' : KUL[0]);
  [[7, 26.5, 2.4, 1.6], [12, 25.2, 2, 1.4], [20, 26, 2.6, 1.7], [24, 27.5, 2, 1.4], [16, 24.6, 1.8, 1.3]].forEach(([x, y, rx, ry]) => tasTopak(b, x, y, rx, ry));
  [[1.8, 33.6], [27.8, 33.4], [24, 33.8]].forEach(([x, y]) => tasTopak(b, x, y, 1.8, 1.2));
});
export const atesYikik = () => yikik(22, 24, (b) => {
  for (let y = 18; y <= 22; y++) for (let x = 4; x <= 18; x++) if (elipsIc(x, y, 11, 20, 6.5, 2.4)) b.koy(x, y, (x * 3 + y) % 4 ? KUL[1] : KUL[2]);
  tahta(b, 6, 19, 13, 21, KOR[0], '#2a1a14'); tahta(b, 11, 20, 17, 19, '#2a1a14', KOR[0]);
  [[3, 21], [8, 22.3], [15, 22.4], [19.5, 20.5], [17, 17.6], [5, 18]].forEach(([x, y]) => tasTopak(b, x, y, 1.7, 1.2));
});
export const dokumaYikik = () => yikik(28, 32, (b) => {
  dikdortgen(b, 5, 22, 6, 28, (x) => (x === 5 ? AHSAP[4] : AHSAP[2]));                      // kirik dikme
  b.koy(6, 21, AHSAP[3]);
  tahta(b, 7, 27, 24, 23, AHSAP[4], AHSAP[2]); tahta(b, 3, 29, 22, 29, AHSAP[3], AHSAP[1]);  // devrik kiris ve dikme
  for (let x = 10; x <= 18; x++) if (x % 2) for (let y = 25 + ((x >> 1) % 2); y <= 27; y++) b.koy(x, y, '#efe4c8');   // dagilmis iplik
  dikdortgen(b, 14, 28, 21, 29, (x, y) => ((x + y) % 2 ? '#3d64a6' : '#5b8fd6'));           // yerde bez
});
export const orsYikik = () => yikik(26, 26, (b) => {
  // yarilmis kutuk: iki yarim, aralari acik, kesik yuzleri yukarida
  [[3, 11, -1], [14, 22, 1]].forEach(([x0, x1, yon]) => {
    for (let y = 14; y <= 21; y++) for (let x = x0; x <= x1; x++) {
      if (y === 14 && (yon < 0 ? x > x1 - 2 : x < x0 + 2)) continue;
      b.koy(x, y, y <= 15 ? (x === x0 ? KESIK[1] : KESIK[2]) : x === x0 ? KAB[3] : x === x1 ? KAB[1] : hash(x, y >> 1, 94) < 0.2 ? KAB[1] : KAB[2]);
    }
  });
  // onune ters devrilmis ors: ayaklar yukarida, yuzu ve boynuzu yerde, pas lekeleri
  dikdortgen(b, 6, 21, 20, 23, (x, y) => ((x * 3 + y) % 7 === 0 ? '#8a4a2a' : y === 21 ? DEMIR[4] : x < 8 ? DEMIR[3] : DEMIR[2]));
  satir(b, 24, 6, 20, DEMIR[1]);
  satir(b, 20, 9, 16, DEMIR[2]);
  dikdortgen(b, 8, 18, 17, 19, (x, y) => (y === 18 ? DEMIR[4] : x === 8 ? DEMIR[3] : DEMIR[2]));
  satir(b, 22, 4, 5, DEMIR[3]); satir(b, 23, 2, 5, (x) => (x === 2 ? DEMIR[3] : DEMIR[2])); satir(b, 24, 3, 5, DEMIR[1]);   // boynuz
  dikdortgen(b, 21, 21, 21, 23, DEMIR[1]);
  b.koy(13, 22, '#8a4a2a'); b.koy(17, 23, '#8a4a2a');
});
export const kazanYikik = () => yikik(26, 28, (b) => {
  // yan yatmis kazan: gobegi solda, agzi (acik halka) saga-bize donuk; dokulmus iksir lekesi
  for (let y = 23; y <= 26; y++) for (let x = 15; x <= 25; x++) if (elipsIc(x, y, 20, 25.2, 5.6, 1.8)) b.koy(x, y, (x + y) % 3 ? '#3f7a3c' : '#5a9a48');
  for (let y = 17; y <= 26; y++) for (let x = 3; x <= 19; x++) {
    if (!elipsIc(x, y, 11, 21.8, 7.6, 4.8)) continue;
    const v = 0.6 - (x + 0.5 - 11) / 7.6 * 0.25 - (y + 0.5 - 21.8) / 4.8 * 0.5 + ((x + y) % 2 ? 0.04 : -0.04);
    b.koy(x, y, v > 0.8 ? KAZAN[4] : v > 0.5 ? KAZAN[3] : v > 0.25 ? KAZAN[2] : KAZAN[1]);
  }
  for (let y = 17; y <= 26; y++) for (let x = 14; x <= 21; x++) {
    if (!elipsIc(x, y, 17.5, 21.8, 3, 4.6)) continue;
    b.koy(x, y, elipsIc(x, y, 17.8, 22, 1.9, 3.4) ? (y > 24 ? '#2f5a32' : KAZAN[0]) : x < 17 ? KAZAN[5] : KAZAN[4]);
  }
  tasTopak(b, 3.5, 25.2, 2.4, 1.5); tasTopak(b, 24, 22, 1.8, 1.3);
});
export const tabelaYikik = () => yikik(23, 28, (b) => {
  dikdortgen(b, 10, 21, 11, 26, (x) => (x === 10 ? AHSAP[4] : AHSAP[2])); b.koy(10, 20, AHSAP[3]);   // kirik direk
  dikdortgen(b, 2, 24, 9, 26, (x, y) => (y === 24 ? AHSAP[5] : y === 26 ? AHSAP[2] : x === 5 ? AHSAP[1] : AHSAP[4]));   // yerde ok
  b.koy(1, 25, AHSAP[4]);
  dikdortgen(b, 13, 25, 20, 26, (x, y) => (y === 25 ? AHSAP[4] : AHSAP[2])); b.koy(21, 25, AHSAP[3]);
  dikdortgen(b, 15, 22, 17, 23, (x) => (x === 17 ? '#cdbd98' : '#efe4c8'));
});

// ---------------------------------------------------------------------------
// PAZAR TEZGAHI (4 yon): tente + tezgah. "yon" tezgahin ONUNUN baktigi taraf; musteri
// oradan gelir. down: tezgah onde, tente sacagi bize dogru; up: tezgah arkada (bize
// arkasi doner), onunde saticinin sandiklari; left/right: tezgah o kenarda, tente o yana
// egik ve sacagi o yanda. Isik her yonde sol-ustten (sag/sol ayna degil, ayri cizilir).
// ---------------------------------------------------------------------------
export const MALLAR = [
  (b, x, y) => { b.koy(x, y, '#e86a4f'); b.koy(x + 1, y, '#d8483a'); b.koy(x, y + 1, '#d8483a'); b.koy(x + 1, y + 1, '#a8332c'); },          // elma
  (b, x, y) => { satir(b, y, x, x + 2, '#f0c27a'); satir(b, y + 1, x, x + 2, (xx) => (xx === x ? '#d8a45a' : '#b07a3a')); },              // ekmek
  (b, x, y) => { b.koy(x, y, '#a6da7c'); b.koy(x + 1, y, '#80bd5c'); b.koy(x, y + 1, '#5f9c48'); b.koy(x + 1, y + 1, '#477d3d'); },          // lahana
  (b, x, y) => { b.koy(x, y - 1, AHSAP[3]); b.koy(x, y, '#cfeaf6'); b.koy(x + 1, y, '#9ad5ef'); b.koy(x, y + 1, '#9ad5ef'); b.koy(x + 1, y + 1, '#5a9ac0'); },   // kavanoz
  (b, x, y) => { satir(b, y, x, x + 2, '#f2c14e'); satir(b, y + 1, x, x + 2, '#c99a2e'); },                                             // peynir
];
/**
 * Tente. dus: alcak kenar ('alt' bize dogru, 'sol', 'sag' ya da null = bizden uzaga).
 * Onden/arkadan bakista seritler egim yonunde (dikey); yana egik tentede seritler yine
 * egim yonunde, yani yatay bantlar. Sacak (dalgali etek) alcak kenardan sarkar.
 */
function tente(b, x0, x1, y0, y1, dus) {
  const W = x1 - x0, yan = dus === 'sol' || dus === 'sag';
  const k = (x) => (dus === 'sol' ? Math.round(4 * (x1 - x) / W) : dus === 'sag' ? Math.round(4 * (x - x0) / W) : 0);
  for (let x = x0; x <= x1; x++) {
    for (let y = y0 + k(x); y <= y1 + k(x); y++) {
      const j = y - y0 - k(x), u = j / (y1 - y0), R = (yan ? Math.floor(j / 3) : Math.floor((x - x0) / 4)) % 2 ? BEZ_A : BEZ_K;
      b.koy(x, y, j === 0 ? R[2] : u < 0.45 ? R[2 - ((x + y) % 2 && u > 0.3 ? 1 : 0)] : u < 0.85 ? R[1] : R[0]);
    }
    if (dus === 'alt') {
      const R = Math.floor((x - x0) / 4) % 2 ? BEZ_A : BEZ_K;
      b.koy(x, y1 + 1, R[1]); if ((x - x0) % 4 === 1 || (x - x0) % 4 === 2) b.koy(x, y1 + 2, R[0]);
    }
  }
  if (yan) {
    const xs = dus === 'sol' ? x0 : x1, d = dus === 'sol' ? 1 : -1;            // sacak ic tarafa sarkar
    for (let j = 0; j <= y1 - y0 + 3; j++) {
      const R = Math.floor(j / 3) % 2 ? BEZ_A : BEZ_K, y = y0 + k(xs) + j;
      b.koy(xs, y, R[1]); b.koy(xs + d, y, j > y1 - y0 && j % 3 !== 2 ? null : R[0]);
    }
    const xu = dus === 'sol' ? x1 : x0;                                        // yuksek kenar: mertek
    for (let y = y0 - 1; y <= y1; y++) b.koy(xu, y, y === y0 - 1 ? AHSAP[4] : AHSAP[3]);
  } else satir(b, y0 - 1, x0 + 1, x1 - 1, AHSAP[3]);
}
const direk = (b, x, y0, y1, ac = AHSAP[4], koyu = AHSAP[2]) => { for (let y = y0; y <= y1; y++) { b.koy(x, y, ac); b.koy(x + 1, y, koyu); } };
const sandik = (b, x, y, w, h) => dikdortgen(b, x, y, x + w - 1, y + h - 1, (xx, yy) => (yy === y ? AHSAP[5] : xx === x ? AHSAP[4] : yy === y + h - 1 ? AHSAP[1] : (xx - x) % 3 === 2 ? AHSAP[2] : AHSAP[3]));
export function pazarTezgahi(yon) {
  const W = 32, H = 40, t = new Tuval(W, H);
  parca(t, (b) => {
    if (yon === 'down') {
      direk(b, 4, 12, 28, AHSAP[2], AHSAP[1]); direk(b, 26, 12, 28, AHSAP[2], AHSAP[1]);   // arka direkler
      dikdortgen(b, 2, 25, 29, 28, (x, y) => (y === 25 ? AHSAP[5] : y === 28 ? AHSAP[3] : AHSAP[4]));   // tezgah ustu
      dikdortgen(b, 2, 29, 29, 38, (x, y) => (y <= 31 ? (Math.floor((x - 2) / 4) % 2 ? BEZ_A : BEZ_K)[y === 29 ? 2 : 1]
        : y === 32 ? ((x - 2) % 4 === 1 || (x - 2) % 4 === 2 ? (Math.floor((x - 2) / 4) % 2 ? BEZ_A : BEZ_K)[0] : AHSAP[2])
          : (x - 2) % 5 === 4 ? AHSAP[1] : x < 4 ? AHSAP[3] : AHSAP[2]));
      [[5, 22, 0], [9, 23, 1], [13, 22, 2], [17, 22, 3], [21, 23, 4], [25, 22, 0]].forEach(([x, y, i]) => MALLAR[i](b, x, y));
      direk(b, 2, 12, 38); direk(b, 28, 12, 38);
      tente(b, 1, 30, 3, 10, 'alt');
    } else if (yon === 'up') {
      direk(b, 4, 10, 27, AHSAP[2], AHSAP[1]); direk(b, 26, 10, 27, AHSAP[2], AHSAP[1]);
      [[6, 15, 1], [10, 16, 0], [14, 15, 3], [18, 15, 2], [22, 16, 4]].forEach(([x, y, i]) => MALLAR[i](b, x, y));
      dikdortgen(b, 3, 17, 28, 19, (x, y) => (y === 17 ? AHSAP[5] : AHSAP[4]));                      // tezgah ustu (arkada)
      dikdortgen(b, 3, 20, 28, 27, (x, y) => (y === 23 ? AHSAP[1] : y === 24 ? AHSAP[3] : y === 27 ? AHSAP[1] : x < 5 ? AHSAP[3] : (x - 3) % 6 === 5 ? AHSAP[1] : AHSAP[2]));
      [[6, 21], [12, 21], [19, 21], [24, 21]].forEach(([x, y], i) => (i % 2 ? MALLAR[3] : MALLAR[1])(b, x, y));   // arka raftaki stok
      sandik(b, 6, 31, 7, 6); sandik(b, 19, 33, 6, 5);                                                // saticinin sandiklari
      [[7, 30], [9, 30]].forEach(([x, y], i) => MALLAR[i ? 2 : 0](b, x, y - 1));
      direk(b, 2, 12, 38); direk(b, 28, 12, 38);
      tente(b, 1, 30, 3, 10, null);
      satir(b, 11, 1, 30, AHSAP[3]); satir(b, 12, 1, 30, AHSAP[1]);                                   // tentenin arka cubugu
    } else {
      // tezgah musteri yaninda (sol/sag kenar), derinlik boyunca uzun; saticinin taburesi
      // ve sandigi karsi yanda. Ayna degil: isik her iki yonde de sol-ustten.
      const sol = yon === 'left', X = (x) => (sol ? x : W - 1 - x);
      const xs = (a, c) => [Math.min(X(a), X(c)), Math.max(X(a), X(c))];
      direk(b, 4, 10, 28, AHSAP[2], AHSAP[1]); direk(b, 26, 10, 28, AHSAP[2], AHSAP[1]);            // arka direkler
      { const [a] = xs(19, 24); sandik(b, a, 32, 6, 5); }
      { const [a, c] = xs(14, 17); satir(b, 29, a, c, AHSAP[5]); satir(b, 30, a, c, AHSAP[3]); [31, 32, 33].forEach((y) => { b.koy(a, y, AHSAP[2]); b.koy(c, y, AHSAP[1]); }); }
      direk(b, 2, 12, 38); direk(b, 28, 12, 38);
      const [ta, tc] = xs(2, 12), xb = sol ? ta : tc;                                                 // xb: musteri kenari
      dikdortgen(b, ta, 21, tc, 30, (x, y) => (y === 21 || x === ta ? AHSAP[5] : (x - ta) % 4 === 3 ? AHSAP[3] : AHSAP[4]));
      dikdortgen(b, ta, 31, tc, 38, (x, y) => (y === 31 ? AHSAP[3] : x === ta ? AHSAP[3] : (x - ta) % 4 === 3 ? AHSAP[1] : AHSAP[2]));
      for (let y = 21; y <= 34; y++) {                                                               // musteri yanina sarkan ortu
        const R = Math.floor((y - 21) / 3) % 2 ? BEZ_A : BEZ_K;
        b.koy(xb, y, R[1]); b.koy(xb + (sol ? 1 : -1), y, y > 30 ? null : R[2]);
      }
      [[0, 22], [2, 25], [1, 28]].forEach(([i, y]) => {                                               // mallar, golgeleriyle
        const x = sol ? ta + 4 : tc - 5; MALLAR[i](b, x, y); b.koy(x, y + 2, AHSAP[3]); b.koy(x + 1, y + 2, AHSAP[3]);
      });
      tente(b, 1, 30, 3, 10, sol ? 'sol' : 'sag');
    }
  });
  return t;
}

/** Kiralik tabelasi: T direk, zincirle asili levha, levhada altin anahtar; tas kaide. */
export function kiralikTabela() {
  const W = 18, H = 30, t = new Tuval(W, H);
  parca(t, (b) => {
    dikdortgen(b, 6, 27, 11, 28, (x, y) => (y === 27 ? TAS[4] : x === 6 ? TAS[3] : TAS[2]));      // kaide
    direk(b, 8, 3, 26);
    dikdortgen(b, 2, 4, 15, 5, (x, y) => (y === 4 ? AHSAP[5] : AHSAP[3]));                        // kol
    [4, 13].forEach((x) => { b.koy(x, 6, TAS[3]); b.koy(x, 7, TAS[2]); });                         // zincir
    dikdortgen(b, 3, 8, 14, 17, (x, y) => (y === 8 ? AHSAP[5] : x === 3 ? AHSAP[5] : y === 17 || x === 14 ? AHSAP[2] : hash(x, y, 13) < 0.1 ? AHSAP[3] : AHSAP[4]));
    // anahtar: halka + sap + dis
    [[5, 11], [6, 10], [7, 11], [6, 12]].forEach(([x, y]) => b.koy(x, y, ALTIN[1]));
    b.koy(6, 11, AHSAP[3]); b.koy(5, 10, ALTIN[2]);
    satir(b, 11, 8, 12, ALTIN[1]); b.koy(11, 12, ALTIN[0]); b.koy(12, 12, ALTIN[0]); b.koy(10, 13, ALTIN[0]);
    satir(b, 15, 5, 12, (x) => (x % 3 === 2 ? null : AHSAP[2]));                                   // yazi izi
  });
  return t;
}

/**
 * Satilik parsel tabelasi: direge civili tahtada tek iri akce, yazi yok. (Kiralik tabelasi zincirle
 * asilidir ve anahtar tasir: ikisi uzaktan karismaz.)
 */
export function parselTabela() {
  const W = 20, H = 23, t = new Tuval(W, H);
  parca(t, (b) => direk(b, 9, 1, 21));
  parca(t, (b) => {
    dikdortgen(b, 2, 4, 17, 15, (x, y) => (y === 4 || x === 2 ? AHSAP[5] : y === 15 || x === 17 ? AHSAP[2] : y === 11 ? AHSAP[3] : hash(x >> 1, y, 13) < 0.12 ? AHSAP[3] : AHSAP[4]));
    [[3, 5], [16, 5], [3, 14], [16, 14]].forEach(([x, y]) => b.koy(x, y, TAS[1]));                 // civi
  });
  parca(t, (b) => {                                                                              // akce
    b.izgara(['..yyyy..', '.yYYYyd.', 'yYyyyydo', 'yYyWodyo', 'yyyWodyo', 'yydooodo', '.dyyydo.', '..oooo..'], { y: ALTIN[1], Y: ALTIN[2], W: '#fff4c8', d: '#d49a34', o: ALTIN[0] }, 6, 6);
  }, '#5a3a18');
  return t;
}

/**
 * Parsel sinir kazigi: ustu baltayla verev kesik (acik oz), koseli govde, boyuna koyu damar, dibi ince. Boya yalniz
 * bir kusak, damar altindan gorunur: tepesi butun boyali ve yuvarlak olsaydi hap gibi dururdu. Dibinde ot.
 */
export function parselKazik() {
  const W = 8, H = 14, t = new Tuval(W, H);
  parca(t, (b) => b.izgara(['...KK', '.KKKo', 'KKoKk', 'aDbkc', 'aDbbc', 'RdrrE', 'RdrrE', 'aDbDc', 'abbDc', 'aDbDc', 'aDbbc', '.DbD.'],
    { K: '#ecd3a4', o: '#c79c63', k: KESIK[1], R: '#e8705a', r: '#c0453a', d: '#8e2f2a', E: '#6a2420', a: AHSAP[5], b: AHSAP[4], c: AHSAP[2], D: AHSAP[2] }, 1, 1));
  t.izgara(['g......g', 'Gg....gG'], { g: '#6fb052', G: '#3f7a35' }, 0, H - 2);
  return t;
}
