/**
 * tools/dunya/icMekan.js
 * ---------------------------------------------------------------------------
 * IC MEKAN cizimleri: ic_zemin karolari (zemin, arka duvar yuzu, duvar kenarlari)
 * ve esyalar (meadow_nesne'ye `ic_` onekiyle girer). Tarz dis dunyanin ayni:
 * nesne.js / kaynak.js / bina.js paletleri, sol-ust isik, 1 px INK kontur,
 * yere dama kenarli yumusak golge (nesne.js golge).
 *
 * KAROLAR (16 x 16; duzen tools/dunya/icDuzen.js):
 *   zeminAhsap(c)  4 px'lik yatay cam tahtalar; eklemler 3..12 arasinda, kenara degen
 *                  tahta ana tonda (her cesit her cesidin yanina dikissiz oturur)
 *   zeminTas(c)    8 px'lik iki sira tas doseme (ZEMIN_TAS: sicak kirec tasi), ayni eklem kurali
 *   duvarAhsap(c), duvarTas(c)  arka duvar: ustte KAPAK bandi (y 0..4), yuz (y 5..12),
 *                  supurgelik (y 13..15). Tam dolu.
 *   kenar(yon)     duvarin ustu: dista karanlik kutle, odaya bakan 3 px kapak kirisi,
 *                  1 px INK; kalani saydam (alttaki katman gorunur). Sol duvar saga
 *                  golge dusurur (isik soldan). Ust koseler duvar yuzunun ustune biner.
 *
 * ESYALAR (her biri Tuval; ayak = resmin alt ortasi; IC_TABAN ayaga gore "dx,dy,w,h"):
 *   tezgah, raf (duvara asili), ocak (duvar ocagi, 3 kare ates), yatak, masa,
 *   sandalye (saga bakar; flipX ile sola), kitaplik (duvar onu), pencere (duvara
 *   asili), cuval, haliK, haliB, paspas (yer ortuleri: golgesiz, tabansiz).
 *   Duvar onu esyalar (kitaplik, ocak) 27 px boyunda: arka duvarin onundeki
 *   satira ayak basinca tepesi duvarin INK cizgisinin hemen altinda biter.
 *   Duvara asililar 16 px boyunda: ayaklari duvar satirinin altinda, kapak bandi bos.
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash } from './firca.js';
import { INK, AHSAP, TAS, KESIK, KULUBE_PALET, golge } from './nesne.js';
import { DEMIR, ALTIN, ALEV, OCAK_ISIK, TENTE, satir, dikdortgen, parca, elipsIc } from './kaynak.js';
import { CUVAL } from './bina.js';

const { KIRIS } = KULUBE_PALET;
const K = 16;

// ---------------------------------------------------------------------------
// PALETLER (yeni tonlar; gerisi dis dunyanin paletleri)
// ---------------------------------------------------------------------------
/** Tahta zemin (cam): derz, koyu, ana, acik, parlak. Esyalarin AHSAP'indan acik ve sari: esya zeminden ayrilir. */
export const ZEMIN_AHSAP = ['#7a5a3c', '#a07c54', '#b48d62', '#c29b6e', '#cfa97b'];
/** Tas doseme (sicak kirec tasi): derz, koyu, ana, acik, parlak. Duvar ve ocak TAS'tan (soguk gri): zeminden ayrilir. */
export const ZEMIN_TAS = ['#7c7264', '#a09684', '#b2a894', '#c2b8a4', '#d0c7b4'];
/** Duvarin ustu: dis kutle (karanlik) ve kapak kirisi [acik, orta, koyu]. */
export const KAPAK = { kutle: '#211a1d', kiris: [AHSAP[4], AHSAP[3], AHSAP[2]] };
/** Duvar golgesi (sol duvar zemine): yari saydam koyu. */
const DUVAR_GOLGE = [26, 16, 20];
/** Kitap sirtlari: [koyu, ana, acik]. */
const KITAP = [
  ['#5a1e1e', '#8e2f2a', '#b8453a'], ['#1e3a28', '#2f5a3c', '#4a7c52'], ['#1e2a48', '#2e4270', '#4a62a0'],
  ['#6a4a14', '#9a7020', '#c89a34'], ['#2e1a4e', '#4a2f80', '#6a4cae'], ['#4a3628', '#6e5440', '#927460'],
];
/** Kilim: kirmizi ve krem tenteden (kaynak.js), lacivert ve hardal yeni. */
const KIL = {
  kirmizi: [TENTE[0], TENTE[1], TENTE[2]], krem: [TENTE[3], TENTE[4], TENTE[5]],
  lacivert: ['#1c2038', '#2c3660', '#45568c'], hardal: ['#8a6418', '#bf8a2a', '#e4b44c'],
};
/** Pencere cami (gunduz goku): EMIT maskesi bu renklerden. Bu renkler pencerede baska yerde kullanilmaz. */
export const PENCERE_CAM = ['#e6f6fb', '#b4e0f2', '#86c4e4'];
/** Yorgan ve yastik bezi. */
const YORGAN = ['#2e1a4e', '#4a2f80', '#6a4cae', '#9a82d8'];
const BEZ = ['#b8aa88', '#e0d6bc', '#f6f0e0'];
const TOPRAK = ['#5e3a20', '#8a5a32', '#c0683f', '#dc8a5c'];

// ---------------------------------------------------------------------------
// ZEMIN KAROLARI
// ---------------------------------------------------------------------------
const karo = (ciz) => { const t = new Tuval(K, K); ciz(t); return t; };
const sinirla = (i, a, b) => Math.max(a, Math.min(b, i));

/**
 * Tahta sirasi eklemleri: cesit -> 4 sira -> eklem x'leri (bos sira: tahta karodan karoya
 * uzar); iki eklemli sirada orta tahta `orta` ton kayar.
 */
const TAHTA = [
  { eklem: [[6], [], [11], []], orta: 0 },
  { eklem: [[], [4, 11], [], [8]], orta: 1 },
  { eklem: [[10], [], [5], []], orta: 0 },
  { eklem: [[], [7], [], [3, 12]], orta: -1 },
];
export function zeminAhsap(cesit) {
  const Z = ZEMIN_AHSAP, { eklem, orta } = TAHTA[cesit];
  return karo((t) => {
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
      const r = y & 3, e = eklem[y >> 2];
      if (r === 3 || e.includes(x)) { t.koy(x, y, Z[0]); continue; }            // derz ve uc eklemi
      let i = 2 + (e.length === 2 && x > e[0] && x < e[1] ? orta : 0);
      if (r === 0 || e.includes(x - 1)) i += 1;                                  // ust kenar ve eklem sagi isik alir
      else if (x > 1 && x < 14 && hash(x >> 1, y, 40 + cesit * 3) < 0.09) i -= 1; // damar
      t.koy(x, y, Z[sinirla(i, 1, 4)]);
    }
    if (cesit === 2) { t.koy(10, 13, Z[0]); t.koy(9, 13, Z[1]); t.koy(11, 13, Z[1]); t.koy(10, 14, Z[1]); }  // budak
  });
}

/** Tas doseme: cesit -> 2 sira (8 px) -> { e: eklem x'leri, ton: parca basina ton kaymasi }. */
const DOSEME = [
  [{ e: [5, 11], ton: [0, 1, 0] }, { e: [8], ton: [0, 0] }],
  [{ e: [9], ton: [0, 0] }, { e: [3, 12], ton: [0, -1, 0] }],
  [{ e: [4, 10], ton: [0, -1, 0] }, { e: [7], ton: [0, 0] }],
  [{ e: [12], ton: [0, 0] }, { e: [5, 10], ton: [0, 1, 0] }],
];
export function zeminTas(cesit) {
  const Z = ZEMIN_TAS;
  return karo((t) => {
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
      const { e, ton } = DOSEME[cesit][y >> 3], r = y & 7;
      if (r === 7 || e.includes(x)) { t.koy(x, y, Z[0]); continue; }
      const parcaNo = e.filter((j) => x > j).length;
      let i = 2 + ton[parcaNo];
      let ust = 3;
      if (r === 0 || e.includes(x - 1)) i += 1;                                  // tasin sol-ust kenari isikta
      else if (r === 6 || e.includes(x + 1)) i -= 1;                             // sag-alt kenari golgede
      else { const h = hash(x, y, 60 + cesit); if (h < 0.05) i -= 1; else if (h > 0.96) { i += 1; ust = 4; } }  // benek
      t.koy(x, y, Z[sinirla(i, 1, ust)]);
    }
    if (cesit === 2) [[10, 9, 0], [11, 10, 0], [11, 11, 0], [12, 12, 0], [12, 11, 3], [13, 12, 3]]
      .forEach(([x, y, i]) => t.koy(x, y, Z[i]));                                // catlak
  });
}

// ---------------------------------------------------------------------------
// KAPAK (duvarin ustu): kenar karolari ve duvar yuzunun ust bandi ayni kural
// ---------------------------------------------------------------------------
/** Dis kenardan kutle kalinligi; ardindan 3 px kiris, 1 px INK, sonra ic (saydam). */
const KUTLE = { sol: 9, sag: 9, alt: 9, ust: 1 };
/** Kirisin isigi: dis kenardan t (0..2) -> renk sirasi (0 acik). Soldan ve yukaridan isik. */
const KIRIS_ISIK = { sol: (t) => t, ust: (t) => t, sag: (t) => 2 - t, alt: (t) => 2 - t };
/** Duvar yuzunun basladigi satir (ust bant: kutle + kiris + INK). */
export const YUZ_UST = KUTLE.ust + 4;

function katman(yon, x, y) {
  const d = { sol: x, sag: K - 1 - x, alt: K - 1 - y, ust: y }[yon], k = KUTLE[yon];
  if (d < k) return { yon, tur: 0 };
  if (d < k + 3) return { yon, tur: 1, t: d - k };
  if (d === k + 3) return { yon, tur: 2 };
  return { yon, tur: 3, ic: d - k - 4 };
}
/**
 * yonler (sol/sag/alt/ust) icin kapagi boyar: kutle > kiris > INK > ic. Iki kiris
 * kesisirse (kose) piksel dis kenarina daha yakin olanin (gonye). Ic kisim boyanmaz;
 * yalniz sol duvarin golgesi (ic 0 dolu, ic 1 dama).
 */
function kapakBoya(t, yonler) {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
    const k = yonler.map((yon) => katman(yon, x, y)), en = Math.min(...k.map((a) => a.tur));
    if (en === 0) t.koy(x, y, KAPAK.kutle);
    else if (en === 1) {
      const a = k.filter((b) => b.tur === 1).sort((b, c) => b.t - c.t)[0];
      t.koy(x, y, KAPAK.kiris[KIRIS_ISIK[a.yon](a.t)]);
    } else if (en === 2) t.koy(x, y, INK);
    else {
      const sol = k.find((a) => a.yon === 'sol');
      if (sol && sol.ic === 0) t.koy(x, y, [...DUVAR_GOLGE, 96]);
      else if (sol && sol.ic === 1 && (x + y) % 2 === 0) t.koy(x, y, [...DUVAR_GOLGE, 64]);
    }
  }
}
const KENAR_YON = {
  sol: ['sol'], sag: ['sag'], alt: ['alt'], solAlt: ['alt', 'sol'], sagAlt: ['alt', 'sag'], solUst: ['ust', 'sol'], sagUst: ['ust', 'sag'],
};
/** Duvar kenari / kosesi karosu (icDuzen KENAR_YONLERI). */
export function kenar(yon) {
  if (!KENAR_YON[yon]) throw new Error(`bilinmeyen duvar kenari: ${yon}`);
  return karo((t) => kapakBoya(t, KENAR_YON[yon]));
}

// ---------------------------------------------------------------------------
// ARKA DUVAR YUZU: ust bant (kapak), yuz, supurgelik
// ---------------------------------------------------------------------------
const SUPURGELIK = 13;
/** Supurgelik (ahsap): ust kenar isikta, alt satir zemine degen koyu. */
function supurgelik(t, P) { for (let x = 0; x < K; x++) { t.koy(x, SUPURGELIK, P[0]); t.koy(x, SUPURGELIK + 1, P[1]); t.koy(x, SUPURGELIK + 2, P[2]); } }

/** Ahsap duvar: 4 px dikey tahtalar (x%4: 0 derz, 1 isikli kenar); cesitte tahta tonu ve budak. */
const DUVAR_AHSAP = [
  { ton: [0, 0, 0, 0], budak: [[6, 9]] },
  { ton: [0, -1, 0, 0], budak: [[11, 7]] },
  { ton: [0, 0, 0, 1], budak: [[10, 8], [3, 11]] },
  { ton: [1, 0, -1, 0], budak: [[14, 10]] },
];
export function duvarAhsap(cesit) {
  const P = [KIRIS[0], KIRIS[1], KIRIS[2], KIRIS[3]], C = DUVAR_AHSAP[cesit];
  return karo((t) => {
    for (let y = YUZ_UST; y < SUPURGELIK; y++) for (let x = 0; x < K; x++) {
      const k = x & 3;
      if (k === 0) { t.koy(x, y, P[0]); continue; }
      let i = (k === 1 ? 3 : 2) + C.ton[x >> 2];
      if (y === YUZ_UST) i -= 1;                                                  // kapagin altinda golge
      else if (k === 3 && hash(x, y >> 1, 77 + cesit) < 0.25) i -= 1;
      t.koy(x, y, P[sinirla(i, 1, 3)]);
    }
    C.budak.forEach(([x, y]) => { t.koy(x, y, P[0]); t.koy(x, y + 1, P[1]); });
    supurgelik(t, [AHSAP[3], AHSAP[1], AHSAP[0]]);
    kapakBoya(t, ['ust']);
  });
}

/**
 * Tas duvar: 4 px'lik iki sira kesme tas (TAS, zeminin kirec tasindan koyu ve soguk);
 * eklemler 3..12; cesitte tas tonu ve catlak.
 */
const DUVAR_TAS = [
  [{ e: [6, 12], ton: [0, 1, 0] }, { e: [3, 9], ton: [0, -1, 0] }],
  [{ e: [4, 10], ton: [0, -1, 0] }, { e: [7, 12], ton: [0, 0, 0] }],
  [{ e: [8], ton: [0, 0] }, { e: [4, 11], ton: [0, 1, 0] }],
  [{ e: [3, 11], ton: [0, 0, 0] }, { e: [7], ton: [0, 0] }],
];
export function duvarTas(cesit) {
  const T = TAS;
  return karo((t) => {
    for (let y = YUZ_UST; y < SUPURGELIK; y++) for (let x = 0; x < K; x++) {
      const s = (y - YUZ_UST) >> 2, r = (y - YUZ_UST) & 3, { e, ton } = DUVAR_TAS[cesit][s];
      if (r === 3 || e.includes(x)) { t.koy(x, y, T[0]); continue; }
      let i = 2 + ton[e.filter((j) => x > j).length];
      if (y === YUZ_UST) i -= 1;                                                  // kapagin altinda golge
      else if (r === 0 || e.includes(x - 1)) i += 1;
      else if (r === 2 && hash(x, y, 88 + cesit) < 0.3) i -= 1;
      t.koy(x, y, T[sinirla(i, 1, 3)]);
    }
    if (cesit === 3) [[13, 6], [12, 7], [12, 8]].forEach(([x, y]) => t.koy(x, y, T[0]));   // catlak
    supurgelik(t, [T[2], T[1], T[0]]);
    kapakBoya(t, ['ust']);
  });
}

// ---------------------------------------------------------------------------
// ESYALAR
// ---------------------------------------------------------------------------

/** Masa: iki tahtali tabla, on kenar, dort ayak; ustunde mum ve ekmekli kase. */
export function masa() {
  const W = 32, H = 24, t = new Tuval(W, H);
  golge(t, 16, 21.5, 14.5, 2, 80);
  parca(t, (b) => {
    [5, 25].forEach((x) => dikdortgen(b, x, 15, x + 1, 19, AHSAP[1]));                        // arka ayaklar
    [2, 28].forEach((x) => dikdortgen(b, x, 15, x + 1, 21, (xx) => (xx === x ? AHSAP[3] : AHSAP[2])));
    dikdortgen(b, 1, 6, 30, 12, (x, y) => (y === 6 ? AHSAP[5] : y === 9 ? AHSAP[3] : x === 1 ? AHSAP[5]
      : hash(x >> 1, y, 140) < 0.1 ? AHSAP[3] : AHSAP[4]));
    satir(b, 13, 1, 30, AHSAP[2]); satir(b, 14, 1, 30, AHSAP[1]);                             // tabla kalinligi
  });
  parca(t, (b) => {
    dikdortgen(b, 6, 10, 9, 10, ALTIN[0]); satir(b, 9, 6, 9, ALTIN[1]);                         // samdan
    dikdortgen(b, 7, 5, 8, 8, (x) => (x === 7 ? '#fffaf0' : '#e0d6bc'));                        // mum
    b.koy(7, 3, ALEV[3]); b.koy(7, 4, ALEV[2]); b.koy(8, 4, ALEV[1]);
    for (let y = 7; y <= 10; y++) for (let x = 17; x <= 26; x++) {                              // kase
      if (!elipsIc(x, y, 21.5, 7.5, 5, 3.4)) continue;
      b.koy(x, y, y === 7 ? TOPRAK[1] : x < 19 ? TOPRAK[3] : x > 24 ? TOPRAK[1] : TOPRAK[2]);
    }
    satir(b, 6, 18, 25, (x) => (x < 21 ? '#f0c27a' : '#d8a45a')); satir(b, 5, 19, 23, '#f0c27a');  // ekmek
    b.koy(20, 5, '#fff0c0');
  });
  return t;
}

/** Sandalye: yandan (saga bakar), arkalik solda; flipX ile sola baktirilir. */
export function sandalye() {
  const W = 12, H = 14, t = new Tuval(W, H);
  golge(t, 6.5, 12.4, 5, 1.2, 80);
  parca(t, (b) => {
    [5, 10].forEach((x) => dikdortgen(b, x, 9, x, 11, AHSAP[1]));                              // uzak ayaklar
    dikdortgen(b, 2, 7, 10, 7, (x) => (x === 2 ? AHSAP[5] : AHSAP[4]));                         // oturak ustu
    satir(b, 8, 2, 10, AHSAP[2]);                                                               // oturak kalinligi
    dikdortgen(b, 2, 1, 3, 12, (x) => (x === 2 ? AHSAP[4] : AHSAP[2]));                        // arka dikme
    dikdortgen(b, 9, 9, 10, 12, (x) => (x === 9 ? AHSAP[3] : AHSAP[2]));                       // on ayak
    satir(b, 1, 2, 5, AHSAP[5]); dikdortgen(b, 4, 2, 5, 6, (x) => (x === 4 ? AHSAP[3] : AHSAP[2]));  // arkalik
    b.koy(4, 3, AHSAP[4]);
    satir(b, 11, 4, 8, AHSAP[1]);                                                               // bacak gergisi
  });
  return t;
}

/** Yatak: basucu tahtasi (topuzlu direkler), yastik, dondurulmus carsaf, kareli yorgan, ayakucu. */
export function yatak() {
  const W = 20, H = 32, t = new Tuval(W, H);
  golge(t, 10, 30, 9.5, 1.8, 80);
  parca(t, (b) => {
    for (let y = 7; y <= 25; y++) for (let x = 2; x <= 17; x++) {                               // dosek ve ortu
      const yan = x === 2 || x === 17;
      if (y <= 11) b.koy(x, y, yan ? BEZ[0] : BEZ[1]);                                          // yastik alti carsaf
      else if (y <= 13) b.koy(x, y, y === 12 ? (yan ? BEZ[1] : BEZ[2]) : BEZ[0]);                // dondurulmus carsaf
      else {
        const kare = ((x - 2) >> 2) + ((y - 14) >> 2), dikis = (x - 2) % 4 === 0 || (y - 14) % 4 === 0;
        let i = kare % 2 ? 1 : 2;
        if (dikis) i = 1; if (x < 4 && !dikis) i += 1; if (yan) i = 0;
        b.koy(x, y, YORGAN[Math.min(3, i)]);
      }
    }
    for (let y = 8; y <= 11; y++) for (let x = 4; x <= 15; x++) {                               // yastik
      if ((y === 8 || y === 11) && (x === 4 || x === 15)) continue;
      b.koy(x, y, y === 8 ? BEZ[2] : y === 11 || x === 15 ? BEZ[0] : x < 7 ? BEZ[2] : BEZ[1]);
    }
    for (let y = 2; y <= 7; y++) for (let x = 3; x <= 16; x++) {                                 // basucu paneli (kemerli)
      if (y === 2 && Math.abs(x + 0.5 - 10) > 4) continue;
      const kenar = y === 7 ? AHSAP[1] : y === 2 || (y === 3 && Math.abs(x + 0.5 - 10) > 4) ? AHSAP[5] : null;
      b.koy(x, y, kenar || ((x - 3) % 5 === 4 ? AHSAP[2] : x < 5 ? AHSAP[4] : AHSAP[3]));
    }
    for (let y = 25; y <= 29; y++) for (let x = 3; x <= 16; x++) {                              // ayakucu tahtasi
      b.koy(x, y, y === 25 ? AHSAP[5] : y === 29 ? AHSAP[1] : x === 3 ? AHSAP[4] : (x - 3) % 5 === 4 ? AHSAP[2] : AHSAP[3]);
    }
    [1, 17].forEach((x) => {                                                                    // topuzlu direkler
      dikdortgen(b, x, 2, x + 1, 9, (xx) => (xx === x ? AHSAP[4] : AHSAP[2]));
      dikdortgen(b, x, 25, x + 1, 30, (xx) => (xx === x ? AHSAP[4] : AHSAP[2]));
      satir(b, 1, x, x + 1, AHSAP[5]); satir(b, 24, x, x + 1, AHSAP[5]);
    });
  });
  return t;
}

/** Dukkan tezgahi: tabla, cerceveli on panolar, supurgelik; ustunde terazi, acik defter, kavanoz. */
export function tezgah() {
  const W = 32, H = 20, t = new Tuval(W, H);
  golge(t, 16, 18.6, 15.5, 1.5, 80);
  parca(t, (b) => {
    dikdortgen(b, 1, 5, 30, 9, (x, y) => (y === 5 ? AHSAP[5] : x === 1 ? AHSAP[5] : y === 9 ? AHSAP[3]
      : hash(x >> 2, y, 141) < 0.12 ? AHSAP[3] : AHSAP[4]));
    dikdortgen(b, 2, 10, 29, 17, (x, y) => {                                                     // on yuz: cerceveli panolar
      const p = (x - 2) % 9, j = y - 10;
      if (p === 0 || p === 1 || j === 0 || j === 7) return j === 0 ? AHSAP[1] : p === 1 ? AHSAP[1] : AHSAP[2];
      return p === 2 || j === 1 ? AHSAP[4] : p === 8 || j === 6 ? AHSAP[2] : AHSAP[3];
    });
    satir(b, 18, 2, 29, AHSAP[1]);                                                               // supurgelik
  });
  parca(t, (b) => {
    for (let y = 1; y <= 6; y++) b.koy(7, y, y === 1 ? ALTIN[2] : DEMIR[4]);                    // terazi
    satir(b, 2, 3, 11, (x) => (x < 7 ? ALTIN[2] : ALTIN[1])); satir(b, 7, 5, 9, ALTIN[0]);
    [[2, 6], [8, 12]].forEach(([a, c]) => { b.koy(a + 1, 3, DEMIR[3]); b.koy(c - 1, 3, DEMIR[3]); satir(b, 4, a, c, ALTIN[1]); satir(b, 5, a + 1, c - 1, ALTIN[0]); });
    for (let y = 5; y <= 8; y++) for (let x = 16; x <= 25; x++) {                                // acik defter
      const sirt = x === 20 || x === 21;
      b.koy(x, y, sirt ? '#8a7a60' : y === 5 ? '#fffaf0' : (y === 7 && x % 2 === 0) ? '#a89878' : x < 20 ? '#f4ecdc' : '#e4dac4');
    }
    b.koy(27, 3, AHSAP[3]); satir(b, 4, 26, 28, '#cfeaf6'); satir(b, 5, 26, 28, (x) => (x === 26 ? '#cfeaf6' : '#9ad5ef'));  // kavanoz
    satir(b, 6, 26, 28, (x) => (x === 28 ? '#5a9ac0' : '#9ad5ef'));
  });
  return t;
}

/** Kitaplik: kornis, uc raf, renkli kitap sirtlari (egik kitap, kucuk saksi, rulo). */
export function kitaplik() {
  const W = 28, H = 27, t = new Tuval(W, H);
  golge(t, 14, 25.5, 13.5, 1.5, 80);
  parca(t, (b) => {
    satir(b, 0, 0, 27, AHSAP[5]); satir(b, 1, 0, 27, AHSAP[3]);                                // kornis
    dikdortgen(b, 1, 2, 26, 24, (x, y) => (x <= 2 ? (x === 1 ? AHSAP[4] : AHSAP[3]) : x >= 25 ? (x === 25 ? AHSAP[2] : AHSAP[1])
      : AHSAP[0]));
    [9, 16, 23].forEach((y) => { satir(b, y, 3, 24, AHSAP[4]); satir(b, y + 1, 3, 24, AHSAP[2]); });
    satir(b, 25, 1, 26, AHSAP[1]);                                                               // ayak
    // kitaplar: her raf [x, genislik, boy, renk] - boy rafin ustunden
    const raflar = [
      { alt: 8, k: [[3, 2, 5, 0], [5, 1, 4, 3], [6, 2, 6, 2], [8, 2, 5, 4], [10, 1, 5, 1], [14, 2, 4, 5], [16, 2, 6, 0], [18, 1, 5, 3], [19, 2, 5, 2]] },
      { alt: 15, k: [[3, 2, 6, 1], [5, 2, 5, 4], [7, 1, 6, 0], [8, 2, 4, 5], [13, 2, 6, 3], [15, 1, 5, 2], [16, 2, 6, 1], [18, 2, 4, 0], [20, 1, 5, 4], [21, 2, 6, 5]] },
      { alt: 22, k: [[3, 2, 5, 2], [5, 2, 6, 0], [7, 1, 4, 3], [12, 2, 5, 4], [14, 2, 6, 1], [16, 1, 4, 5], [17, 2, 5, 2], [19, 2, 6, 3]] },
    ];
    raflar.forEach(({ alt, k }) => k.forEach(([x, w, h, r]) => {
      const R = KITAP[r];
      for (let y = alt - h + 1; y <= alt; y++) for (let xx = x; xx < x + w; xx++) {
        b.koy(xx, y, y === alt - h + 1 ? R[2] : xx === x ? R[2] : R[1]);
      }
      if (h >= 5) satir(b, alt - 2, x, x + w - 1, R[0]);                                          // sirt bandi
    }));
    [[12, 4], [11, 5], [10, 6], [9, 7], [9, 8]].forEach(([x, y], i) => { b.koy(x, y, KITAP[3][1]); b.koy(x + 1, y, i ? KITAP[3][0] : KITAP[3][2]); });  // egik kitap
    satir(b, 8, 21, 24, TOPRAK[2]); satir(b, 7, 21, 24, TOPRAK[3]);                              // saksi
    [[22, 5], [23, 4], [21, 6], [24, 6], [22, 6], [23, 6]].forEach(([x, y]) => b.koy(x, y, (x + y) % 2 ? '#4f8c3f' : '#74b65a'));
    dikdortgen(b, 9, 13, 12, 15, (x, y) => (y === 13 ? '#fffaf0' : x === 12 ? '#cdbd98' : '#efe4c8'));  // rulo
    satir(b, 14, 9, 12, '#c0453a');
    dikdortgen(b, 9, 20, 11, 22, (x, y) => (y === 20 ? TOPRAK[3] : x === 11 ? TOPRAK[1] : TOPRAK[2]));  // kup
  });
  return t;
}

/** Duvar ocagi: tas baca gogsu, ahsap sergen, kemerli ocak agzi, kutuklerde ates (3 kare), asili kazan. */
export function ocak() {
  const W = 32, H = 27, n = 3, t = new Tuval(W * n, H);
  const kare = (k) => {
    const f = new Tuval(W, H);
    golge(f, 16, 25.5, 15, 1.4, 80);
    parca(f, (b) => {
      for (let y = 0; y <= 9; y++) for (let x = 7; x <= 24; x++) {                               // baca gogsu
        const s = Math.floor(y / 3), tx = (x - 7 + (s % 2) * 3) % 6, ty = y % 3;
        b.koy(x, y, tx === 0 || ty === 2 ? TAS[1] : x < 9 ? TAS[4] : x > 22 ? TAS[2] : ty === 0 ? TAS[4] : TAS[3]);
      }
      for (let y = 12; y <= 23; y++) for (let x = 3; x <= 28; x++) {                              // ocak govdesi
        const s = Math.floor((y - 12) / 3), tx = (x - 3 + (s % 2) * 3) % 6, ty = (y - 12) % 3;
        b.koy(x, y, tx === 0 || ty === 2 ? TAS[1] : x < 5 ? TAS[4] : x > 26 ? TAS[2] : ty === 0 ? TAS[4] : TAS[3]);
      }
      satir(b, 9, 1, 30, AHSAP[5]); satir(b, 10, 1, 30, AHSAP[4]); satir(b, 11, 1, 30, AHSAP[2]);  // sergen
      for (let y = 14; y <= 23; y++) for (let x = 9; x <= 22; x++) {                              // kemerli agiz
        const ic = y >= 17 || elipsIc(x, y, 16, 17.5, 7, 4.2);
        if (!ic) continue;
        const kenar = !(y >= 17 ? x > 9 && x < 22 : elipsIc(x, y, 16, 17.6, 6, 3.4));
        b.koy(x, y, kenar ? ((x + y) % 2 ? TAS[4] : TAS[3]) : '#1d1418');
      }
      for (let x = 1; x <= 30; x++) { b.koy(x, 24, TAS[5]); b.koy(x, 25, x < 3 ? TAS[4] : TAS[3]); }  // ocak tasi
    });
    parca(f, (b) => {
      // kutukler (uclari kesik), alevler: kareye gore boy ve yalpa
      [[11, 22], [17, 22]].forEach(([x, y]) => { satir(b, y, x, x + 4, (xx) => (xx === x ? KESIK[2] : AHSAP[2])); satir(b, y + 1, x, x + 4, (xx) => (xx === x ? KESIK[0] : AHSAP[1])); });
      const dil = [[13, 4, 1.6], [16, 6, 2], [19, 4, 1.5]];
      dil.forEach(([cx, boy, gen], i) => {
        const b2 = boy + [0, 1, -1][(k + i) % 3], kay = [0, 1, -1][(k + 2 * i) % 3];
        for (let j = 0; j <= b2; j++) {
          const u = j / b2, yg = gen * (1 - u * 0.75), y = 21 - j;
          for (let x = Math.round(cx - yg); x <= Math.round(cx + yg); x++) {
            const xx = x + (u > 0.5 ? kay : 0), d = Math.abs(x + 0.5 - cx) / Math.max(0.6, yg);
            b.koy(xx, y, u > 0.85 ? OCAK_ISIK[1] : d < 0.35 && u < 0.6 ? OCAK_ISIK[3] : d < 0.7 ? OCAK_ISIK[2] : OCAK_ISIK[1]);
          }
        }
      });
    }, '#3a1a14');
    parca(f, (b) => {                                                                             // asili kazan
      for (let y = 14; y <= 15; y++) b.koy(16, y, DEMIR[3]);
      for (let y = 16; y <= 18; y++) for (let x = 13; x <= 19; x++) {
        if (y === 18 && (x === 13 || x === 19)) continue;
        b.koy(x, y, y === 16 ? DEMIR[4] : x < 15 ? DEMIR[3] : DEMIR[2]);
      }
    });
    parca(f, (b) => {                                                                             // sergendeki mum ve testi
      dikdortgen(b, 5, 6, 6, 8, (x) => (x === 5 ? '#fffaf0' : '#e0d6bc')); b.koy(5, 5, ALEV[3]); b.koy(5, 4, ALEV[4]);
      for (let y = 4; y <= 8; y++) for (let x = 23; x <= 27; x++) {
        if (!elipsIc(x, y, 25.5, 6.8, 2.5, 2.4) && !(y === 4 && x === 25)) continue;
        b.koy(x, y, x < 25 ? TOPRAK[3] : x > 26 ? TOPRAK[1] : TOPRAK[2]);
      }
    });
    for (let x = 11; x <= 20; x++) { f.koy(x, 24, [246, 166, 58, 90]); if (x % 2) f.koy(x, 25, [246, 166, 58, 60]); }  // korun yansimasi
    return f;
  };
  for (let k = 0; k < n; k++) t.bas(kare(k), k * W, 0);
  return t;
}

/** Duvar rafi: iki payandali tahta; kavanoz, siseler, tabak yigini, kase, saksi. Rafin altinda duvara golge. */
export function raf() {
  const W = 32, H = 16, t = new Tuval(W, H);
  for (let x = 3; x <= 29; x++) t.koy(x, 13, [26, 16, 20, 70]);                                  // duvara golge
  parca(t, (b) => {
    satir(b, 10, 1, 30, AHSAP[5]); satir(b, 11, 1, 30, AHSAP[4]); satir(b, 12, 1, 30, AHSAP[2]);
    [4, 26].forEach((x) => { satir(b, 13, x, x + 2, AHSAP[2]); b.koy(x + 1, 14, AHSAP[1]); b.koy(x + 2, 14, AHSAP[1]); });
  });
  parca(t, (b) => {
    dikdortgen(b, 3, 6, 6, 9, (x, y) => (y === 6 ? '#e6f2f6' : x === 3 ? '#cfeaf6' : x === 6 ? '#5a9ac0' : '#9ad5ef'));  // kavanoz
    satir(b, 5, 4, 5, AHSAP[3]); satir(b, 8, 4, 5, '#e86a4f');
    [[9, '#2f5a3c', '#4a7c52'], [12, '#5a1e1e', '#8e2f2a']].forEach(([x, k1, k2]) => {           // siseler
      dikdortgen(b, x, 6, x + 1, 9, (xx) => (xx === x ? k2 : k1)); b.koy(x, 5, k1); b.koy(x, 4, AHSAP[4]);
    });
    for (let y = 7; y <= 9; y++) satir(b, y, 15, 20, (x) => (y === 7 ? '#f6f0e0' : x === 20 ? '#a89878' : '#e0d6bc'));  // tabak yigini
    satir(b, 8, 15, 20, '#6e8aa8');
    satir(b, 7, 23, 28, TOPRAK[3]); satir(b, 8, 24, 27, (x) => (x === 24 ? TOPRAK[3] : TOPRAK[2]));  // saksi
    satir(b, 9, 24, 27, TOPRAK[1]);
    [[25, 6], [26, 6], [24, 5], [27, 5], [25, 4], [26, 5], [23, 4], [28, 4], [26, 3], [24, 3]]
      .forEach(([x, y]) => b.koy(x, y, (x + y) % 2 ? '#4f8c3f' : '#74b65a'));
  });
  return t;
}

/** Duvar penceresi: dort camli ahsap cerceve, denizlik, bagli perdeler. Cam (PENCERE_CAM) gece de parlar (EMIT). */
export function pencere() {
  const W = 20, H = 16, t = new Tuval(W, H);
  parca(t, (b) => {
    for (let y = 5; y <= 12; y++) for (let x = 4; x <= 15; x++) {
      const cer = x === 4 || x === 15 || y === 5 || y === 12, kayit = x === 9 || x === 10 || y === 8;
      if (cer || kayit) { b.koy(x, y, cer ? KIRIS[1] : KIRIS[2]); continue; }
      const parilti = (x - 5) - (y - 6) === 1 && x < 9 && y < 8;
      b.koy(x, y, parilti || y === 6 ? PENCERE_CAM[0] : y < 9 ? PENCERE_CAM[1] : PENCERE_CAM[2]);
    }
    satir(b, 13, 3, 16, AHSAP[5]); satir(b, 14, 3, 16, AHSAP[2]);                               // denizlik
  });
  parca(t, (b) => {
    satir(b, 4, 0, 19, DEMIR[3]);                                                               // perde cubugu
    [[1, 1], [15, -1]].forEach(([x0, yon]) => {
      for (let y = 5; y <= 13; y++) {
        const gen = y === 9 ? 2 : y < 9 ? 3 : 3 - (y > 11 ? 0 : 1);
        for (let i = 0; i < gen; i++) {
          const x = yon > 0 ? x0 + i : x0 + 3 - i;
          b.koy(x, y, y === 9 ? TENTE[0] : (x + (y > 9 ? 1 : 0)) % 2 ? TENTE[2] : TENTE[1]);
        }
      }
    });
  }, '#46161a');
  return t;
}

/** Un cuvali: sisik govde, bagli agiz (sicim), ustte buzulmus bez; govdede bugday damgasi. */
export function cuval() {
  const W = 14, H = 16, t = new Tuval(W, H);
  golge(t, 7, 14.4, 6, 1.4, 85);
  parca(t, (b) => {
    for (let y = 5; y <= 14; y++) for (let x = 1; x <= 12; x++) {
      const nx = (x + 0.5 - 6.5) / (y < 7 ? 4.6 : y > 12 ? 5.4 : 5.9);
      if (Math.abs(nx) > 1) continue;
      let i = nx < -0.45 ? 3 : nx > 0.5 ? 1 : 2;
      if (y === 14) i = 1;
      else if ((x === 4 && y > 7 && y < 13) || (x === 9 && y > 8)) i = Math.max(1, i - 1);       // kat izleri
      b.koy(x, y, CUVAL[i]);
    }
    for (let y = 1; y <= 4; y++) for (let x = 3; x <= 10; x++) {                                  // buzulmus agiz
      if (!elipsIc(x, y, 6.5, 3, 3.4 - (y === 4 ? 1.4 : 0), 2.2)) continue;
      b.koy(x, y, x < 6 ? CUVAL[3] : CUVAL[2]);
    }
    satir(b, 4, 4, 9, '#c0a070'); b.koy(9, 5, '#c0a070'); b.koy(10, 6, '#c0a070');                 // sicim
    [[6, 8], [6, 9], [6, 10], [6, 11], [5, 9], [7, 8], [5, 10], [7, 10]].forEach(([x, y]) => b.koy(x, y, CUVAL[0]));  // bugday
  }, '#3a2e1c');
  return t;
}

/** Kucuk hali: oval orgu (pacavra) hali; ic ice renkli halkalar, orgu dikisleri, alt kenarda kalinlik. */
export function haliK() {
  const W = 32, H = 18, t = new Tuval(W, H);
  const HALKA = [KIL.lacivert, KIL.krem, KIL.kirmizi, KIL.hardal, KIL.kirmizi, KIL.krem];
  const r = (x, y) => Math.hypot((x + 0.5 - 16) / 14.6, (y + 0.5 - 8) / 7.2);
  parca(t, (b) => {
    for (let y = 1; y <= 16; y++) for (let x = 1; x <= 30; x++) {
      const d = r(x, y);
      if (d > 1) { if (r(x, y - 1) <= 1) b.koy(x, y, KIL.lacivert[0]); continue; }              // kalinlik
      const h = Math.min(HALKA.length - 1, Math.floor((1 - d) * 5.5)), R = HALKA[h];
      const dikis = (x * 2 + y + h) % 5 === 0;
      b.koy(x, y, dikis ? R[0] : y < 8 && x < 16 && h < 2 ? R[2] : R[1]);
    }
  }, '#2a1418');
  return t;
}

/** Buyuk hali: kirmizi zeminli kilim - ince lacivert kenar, zikzak serit, uc ic ice goz (baklava); iki ucta sacak. */
export function haliB() {
  const W = 48, H = 32, t = new Tuval(W, H), x0 = 2, y0 = 1, x1 = 45, y1 = 29;
  const gozler = [[12, 15.5, 6], [24, 15.5, 8], [36, 15.5, 6]];
  parca(t, (b) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      let c = k === 0 ? KIL.lacivert[0] : k === 1 ? ((x + y) % 4 < 2 ? KIL.hardal[1] : KIL.lacivert[1]) : KIL.kirmizi[1];
      if (k >= 2) {
        for (const [cx, cy, rr] of gozler) {
          const d = Math.abs(x + 0.5 - cx) + Math.abs(y + 0.5 - cy) * 1.6;
          if (d <= rr) { c = d > rr - 1 ? KIL.krem[1] : d > rr - 2 ? KIL.lacivert[1] : d > rr - 3 ? KIL.hardal[1] : KIL.krem[2]; break; }
        }
      }
      b.koy(x, y, c);
    }
    satir(b, 30, x0, x1, KIL.kirmizi[0]);                                                        // kalinlik
  }, '#2a1418');
  for (let y = 2; y <= 29; y += 2) { t.koy(0, y, KIL.krem[1]); t.koy(47, y, KIL.krem[0]); }       // sacak
  return t;
}

/** Kapi paspasi: hindistan cevizi lifi (sari-kahve dokuma), koyu kenar. */
export function paspas() {
  const W = 28, H = 12, P = ['#5a4226', '#7e6038', '#a08048', '#c0a062'], t = new Tuval(W, H);
  parca(t, (b) => {
    for (let y = 1; y <= 10; y++) for (let x = 1; x <= 26; x++) {
      const k = Math.min(x - 1, 26 - x, y - 1, 10 - y);
      b.koy(x, y, y === 10 ? P[0] : k === 0 ? P[1] : (x + (y >> 1)) % 3 === 0 ? P[2] : (x + y) % 2 ? P[3] : P[2]);
    }
  }, '#2e2014');
  return t;
}

/**
 * Esyalarin tabani (ayak = resmin alt ortasi): "dx,dy,w,h". Cizimdeki ayaklarin / govdenin
 * yere degdigi yer; hepsi alcak engel. Duvara asililar ve yer ortuleri tabansiz.
 */
export const IC_TABAN = {
  ic_tezgah: '-15,-8,30,7',
  ic_ocak: '-15,-7,30,6',
  ic_yatak: '-8,-26,16,25',
  ic_masa: '-14,-10,28,9',
  ic_sandalye: '-4,-6,8,5',
  ic_kitaplik: '-13,-8,26,7',
  ic_cuval: '-5,-6,10,5',
};
