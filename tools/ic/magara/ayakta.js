/**
 * tools/ic/magara/ayakta.js
 * ---------------------------------------------------------------------------
 * MAGARADA AYAKTA DURANLAR: dikit, dikit obegi, sutun, yumurta kesesi, mum, halat.
 * Oyuncuyla birlikte siralanirlar; tablolari tools/dunya/icNesneSeti.js. Catlak ayri
 * dosyada (catlak.js), isildayan mantar zemindekiyle ayni cizim (cizim.js minikMantar).
 *
 * Gorunus kullanicinin begendigi denemeden gelir ve ozetle korunur (tests/ic-nesne 9.6):
 * sayilar bilerek degistirilmedikce ayni pikselleri verir. Isik sol ustten.
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash, KERESTE, golge, parca, cubuk, elips, kutu, sinirla } from '../../dunya/yer/ortak.js';
import { TAS, HALAT, tasRengi, ayaktan } from './cizimOrtak.js';

/* ---------------------------------------------------------------------- tas */
/** Tek dikit: genis dip, yuvarlak uc, halka halka buyume izi. cx: eksen, dip: en alt satir. */
function koni(b, cx, dip, en, boy, tohum) {
  for (let j = 0; j < boy; j++) {
    const yukari = j / boy, y = dip - j, etek = j < 3;     // etek: dibi yere yayilir
    const yari = Math.max(0.9, en / 2 * (1 - yukari) ** 0.8 * (1 + 0.12 * Math.sin(j * 0.9 + tohum * 5)) + (etek ? (3 - j) * 0.9 : 0));
    const egim = Math.sin(j * 0.11 + tohum * 3) * (boy > 18 ? 1.3 : 0.6);
    for (let x = Math.floor(cx + egim - yari); x <= cx + egim + yari; x++) {
      const q = (x + 0.5 - cx - egim) / yari;              // -1 sol kenar, 1 sag kenar
      if (Math.abs(q) > 1) continue;
      let v = 4.6 - q * 2.1 - (q < -0.75 ? 0.6 : 0) + yukari * 0.9 - (etek ? 1.1 : 0) + (hash(x, y >> 1, tohum) - 0.5) * 0.8;
      if ((j + Math.floor(q * 2)) % 5 === 0) v -= 0.9;     // halka
      b.koy(x, y, tasRengi(v, x, y));
    }
  }
}

/** Dikit. en: dibinin eni, boy: yuksekligi (px). */
export function dikit(tohum, en = 9, boy = 22) {
  const w = en + 12, t = new Tuval(w, boy + 6);
  golge(t, w / 2, boy + 3, en / 2 + 3.4, 2.1, 90);
  parca(t, (b) => koni(b, w / 2, boy + 2, en, boy, tohum), TAS[0]);
  return ayaktan(t, 3);
}

/** Yan yana dort bes dikit; biri belirgin uzun. */
export function dikitObek(tohum) {
  const t = new Tuval(44, 40), n = 4 + (tohum % 2), uzun = tohum % n;
  golge(t, 22, 36, 19, 3.2, 90);
  const dikitler = Array.from({ length: n }, (_, i) => ({
    x: 9 + i * (26 / (n - 1)) + hash(i, tohum, 1) * 3,
    dip: 32 + hash(i, tohum, 2) * 4,
    en: 7 + hash(i, tohum, 3) * 5,
    boy: 10 + hash(i, tohum, 4) * 8 + (i === uzun ? 12 : 0),
  }));
  dikitler.sort((a, b) => a.dip - b.dip);                  // arkadaki once
  dikitler.forEach((d, i) => parca(t, (b) => koni(b, d.x, Math.round(d.dip), d.en, Math.round(d.boy), tohum + i), TAS[0]));
  return ayaktan(t, 4);
}

/** Tavana uzanan sutun: ortasi ince, tepesi karanliga karisir (tavan gorunmez). */
export function sutun(tohum) {
  const W = 40, H = 92, t = new Tuval(W, H);
  golge(t, 20, H - 5, 17, 3.6, 95);
  parca(t, (b) => {
    for (let y = 0; y < H - 4; y++) {
      const asagi = y / (H - 5);
      const yari = 6.2 + 9 * Math.abs(asagi - 0.52) ** 1.7 * 2.6 + Math.sin(y * 0.5 + tohum) * 0.7 + (y > H - 9 ? 1.4 : 0);
      const egim = Math.sin(y * 0.07 + tohum) * 1.4;
      for (let x = 0; x < W; x++) {
        const q = (x + 0.5 - 20 - egim) / yari;
        if (Math.abs(q) > 1 || (y < 16 && hash(x, y, 5) > y / 16)) continue;      // ust 16 satir seyrelir
        const oluk = Math.floor((q + 1) * 3.4 + Math.sin(y * 0.16 + tohum) * 0.5);
        let v = 4.4 - q * 2 + (asagi - 0.5) * 0.6 + (hash(x, y >> 2, tohum) - 0.5) * 0.7 - (y < 26 ? (26 - y) * 0.14 : 0);
        if ((oluk + tohum) % 2) v -= 0.7;
        if ((y + oluk * 3) % 11 === 0) v -= 1;             // enine catlak
        b.koy(x, y, tasRengi(v, x, y));
      }
    }
  }, TAS[0]);
  return ayaktan(t, 5);
}

/* ------------------------------------------------------------------- orumcek */
const KESE = ['#5c564e', '#7f776a', '#a39a88', '#c4baa5', '#ddd4c0', '#f1ead9'];
/** Orumcegin yumurta kesesi: capraz ipliklerle sarili. */
export function kese(tohum) {
  const t = new Tuval(18, 20);
  golge(t, 9, 17, 6.5, 1.8, 85);
  parca(t, (b) => elips(b, 9, 10, 5.6 + (tohum % 2), 7, (x, y) => {
    const iplik = (x * 2 + y) % 5 === 0 ? -1.4 : 0;
    return KESE[sinirla(Math.round(4 - (x - 9) * 0.28 - (y - 10) * 0.16 + iplik), 0, 5)];
  }), '#2a2623');
  return ayaktan(t, 3);
}

/* ----------------------------------------------------------------------- mum */
/** Alevin renkleri: uc, govde, oz. Gece maskesi de bunlari okur. */
export const MUM_ALEVI = ['#ff9a35', '#ffb545', '#ffe28a'];
/** Erimis dipli tek mum. kare 0..2: alev durur, uzar, saga yalar. */
export function mum(kare = 0) {
  const t = new Tuval(11, 15), [uc, govde, oz] = MUM_ALEVI, X = 5;
  golge(t, 5.5, 13, 4, 1.2, 80);
  parca(t, (b) => {
    kutu(b, 3, 12, 7, 12, '#cbb893');                      // yere akan mum
    kutu(b, 4, 8, 6, 11, (x) => ['#f3e6c6', '#e2cfa4', '#bfa577'][x - 4]);
    b.koy(3, 11, '#e2cfa4');
  }, '#3b2d20');
  t.koy(X, 7, '#4a2f1d');                                  // fitil
  t.koy(X, 6, govde);
  t.koy(X, 5, oz);
  t.koy(X, 4, kare === 1 ? oz : uc);
  if (kare === 1) t.koy(X, 3, uc);
  if (kare === 2) t.koy(X + 1, 5, govde);
  return ayaktan(t, 2);
}

/* --------------------------------------------------------------------- halat */
/** Iki piksellik burgulu halat, y0'dan y1'e; kay(y): yana salinim. */
function halat(b, x, y0, y1, kay = () => 0) {
  for (let y = y0; y <= y1; y++) {
    const a = Math.round(x + kay(y)), burgu = (y & 3) < 2;
    b.koy(a, y, HALAT[burgu ? 3 : 2]);
    b.koy(a + 1, y, HALAT[burgu ? 1 : 2]);
  }
}

const KUYU_DIBI = '#08070a', HALAT_KONTUR = '#1d150d';
/** Inis: kayada delik, ustundeki kaziktan asagi inen halat. */
export function halatInis() {
  const t = new Tuval(56, 46);
  // deligin tas agzi ve karanligi
  const agiz = (x, y) => TAS[sinirla(Math.round(4.6 - (y - 32) * 0.09 + (hash(x >> 2, y >> 1, 3) - 0.5) * 2.2), 2, 6)];
  parca(t, (b) => elips(b, 28, 32, 21, 11.5, agiz), TAS[0]);
  elips(t, 28, 32.4, 16.5, 8, (x, y) => (y < 28 ? '#241f24' : y < 30 ? '#171318' : KUYU_DIBI));
  // iki ayak, ustte kiris
  parca(t, (b) => {
    cubuk(b, 9, 34, 21, 5, 3, KERESTE);
    cubuk(b, 47, 34, 35, 5, 3, KERESTE);
    cubuk(b, 15, 8, 41, 8, 3.4, KERESTE);
  });
  parca(t, (b) => {
    halat(b, 27, 9, 35);
    kutu(b, 25, 6, 31, 10, (x, y) => HALAT[(x + y) % 3 + 1]);                     // kirise dolanan dugum
  }, null);
  // halat asagi indikce karanlikta kaybolur
  for (let y = 30; y < 38; y++) if (hash(28, y, 2) < (y - 30) / 8) { t.koy(27, y, KUYU_DIBI); t.koy(28, y, KUYU_DIBI); }
  return ayaktan(t, 3);
}

/** Yerdeki kangalin bir halkasi: 40 adimda elips; ton(i): adimin halat tonu. */
function halka(b, rx, ry, ton) {
  for (let i = 0; i < 40; i++) {
    const aci = i / 40 * 6.283;
    b.koy(Math.round(12 + Math.cos(aci) * rx), Math.round(73 + Math.sin(aci) * ry), HALAT[ton(i)]);
  }
}

/** Cikis: yukaridan sarkan dugumlu halat, dibinde kangal. */
export function halatCikis() {
  const t = new Tuval(24, 78);
  golge(t, 12, 74, 9, 2.4, 85);
  parca(t, (b) => halat(b, 11, 12, 72, (y) => Math.sin(y * 0.07) * 0.9), HALAT_KONTUR);
  // tepesi seyrelir: nereye bagli oldugu karanlikta kalir
  for (let y = 0; y < 34; y++) for (let x = 0; x < 24; x++) if (t.dolu(x, y) && hash(x, y, 4) > (y - 8) / 26) t.sil(x, y);
  for (const y of [40, 54, 66]) parca(t, (b) => kutu(b, 10, y, 13, y + 2, (_, q) => HALAT[q === y ? 3 : 2]), HALAT_KONTUR);
  parca(t, (b) => {
    halka(b, 7, 2.4, (i) => i % 3 + 1);
    halka(b, 4, 1.3, (i) => i % 2 + 1);
  }, HALAT_KONTUR);
  return ayaktan(t, 3);
}
