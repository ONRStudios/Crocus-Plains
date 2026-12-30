/**
 * tools/ic/magara/cizim.js
 * ---------------------------------------------------------------------------
 * MAGARANIN CIZIMLERI, tek kapi: zemin resmine islenen susler burada (kopru, basamak,
 * basma tasi, sarmasik, kok, sarkit, mantar, duvar kristali, ag, egrelti, moloz);
 * ayakta duranlar (ayakta.js) ve catlak (catlak.js) buradan disa verilir.
 *
 * Her cizim { t: Tuval, ox, oy } verir: resim, (ox, oy) pikseli haritadaki noktaya
 * gelecek sekilde basilir. O nokta: yerde duranda ayak, duvardan sarkanda yuzun ust
 * kenari, duvara yapisanda ve agda orta, koprude govdenin sol ust kosesi.
 *
 * tohum: ayni tohum ayni cizim. Gorunus kullanicinin begendigi denemeden gelir ve
 * ozetle korunur (tests/ic-nesne 9.6).
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash, KERESTE, INK, golge, parca, elips, kutu, sinirla } from '../../dunya/yer/ortak.js';
import { TAS, YAPRAK, HALAT, dama, tasRengi, ayaktan } from './cizimOrtak.js';

export * from './ayakta.js';
export * from './catlak.js';

/* ----------------------------------------------------------------- gecitler */
const TAHTA = 7;                                           // kopru tahtasinin eni, px
/** Yatay kopru: dikey tahtalar, iki yanda halat korkuluk. w x h: govde (px). */
export function kopru(w, h = 40) {
  const t = new Tuval(w + 12, h + 26), SOL = 6, UST = 14;
  parca(t, (b) => { for (let x = 0; x < w; x++) kopruSutunu(b, x, h, SOL, UST); }, INK);
  for (const y of [UST + 1, UST + h - 5]) korkuluk(t, w, SOL, y);
  return { t, ox: SOL, oy: UST };
}

/** Koprunun tek piksel sutunu. Kimi tahta eksiktir, uclari esit kesilmemistir. */
function kopruSutunu(b, x, h, sol, ust) {
  const no = Math.floor(x / TAHTA), u = x % TAHTA;
  const eksik = hash(no, 3, 17) < 0.06, aralik = u === TAHTA - 1 && hash(no, 8, 2) < 0.8;
  if (eksik || aralik) return;
  const bas = Math.floor(hash(no, 1, 5) * 3), son = h - Math.floor(hash(no, 2, 5) * 3);
  for (let y = bas; y < son; y++) {
    const kenar = u === 0 ? 1 : u === 5 ? -1 : 0, damar = hash(x, y >> 3, 9) < 0.12 ? -1 : 0;
    let v = 3 + (hash(no, 4, 6) - 0.5) * 1.8 + kenar + damar;
    if (y === bas) v += 1;
    b.koy(x + sol, y + ust, KERESTE[sinirla(Math.round(v), 1, 5)]);
  }
  for (let y = son; y < son + 3; y++) b.koy(x + sol, y + ust, KERESTE[0]);         // tahtanin kalinligi
}

/** Korkuluk: 28 px'te bir kazik, aralarinda sarkan halat. y: kazigin tahtaya girdigi satir. */
function korkuluk(t, w, sol, y) {
  const ARA = 28;
  for (let x = 0; x < w; x += ARA) {
    const x0 = x + sol, tepe = y - 11;
    parca(t, (b) => kutu(b, x0, tepe, x0 + 2, y + 3, (a, c) => KERESTE[c === tepe ? 5 : a === x0 ? 4 : 2]));
  }
  parca(t, (b) => kutu(b, w + 3, y - 11, w + 5, y + 3, (a) => KERESTE[a === w + 3 ? 4 : 2]));
  for (let x = 0; x < w; x++) {
    const s = (x % ARA) / ARA, sarkma = Math.round(y - 9 + 4 * s * (1 - s) * 4);
    t.koy(x + sol + 1, sarkma, HALAT[x % 3 ? 3 : 1]);
    t.koy(x + sol + 1, sarkma + 1, HALAT[0]);
  }
}

/** Dikey kopru: yatay tahtalar, iki yanda kiris ve civileri. w x h: govde (px). */
export function kopruDik(w, h) {
  const t = new Tuval(w + 6, h + 6), SOL = 3, UST = 1;
  parca(t, (b) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const no = Math.floor(y / 6), u = y % 6;
      let v = 3 + (hash(no, 4, 26) - 0.5) * 1.8 + (u === 0 ? 1 : u === 5 ? -1.8 : 0) + (hash(x >> 3, y, 9) < 0.12 ? -1 : 0);
      if (x < 3 || x > w - 4) v = x === 0 || x === w - 3 ? 4.6 : 2;                // kiris: sol kenari isikli
      b.koy(x + SOL, y + UST, KERESTE[sinirla(Math.round(v), 0, 5)]);
    }
    for (let y = 4; y < h; y += 18) for (const x of [1, w - 2]) b.koy(x + SOL, y, '#c9b48a');
  }, INK);
  return { t, ox: SOL, oy: UST };
}

/** Terasa cikan dort tas basamak, iki yaninda kaba tas. w: basamagin eni, h: terasin yuksekligi (px). */
export function basamak(w, h) {
  const SAYI = 4, boy = h + 14, t = new Tuval(w + 16, boy + 4);
  golge(t, t.w / 2, boy + 1, w / 2 + 5, 2.4, 95);
  const ust = (i) => Math.round(i * boy / SAYI);
  parca(t, (b) => { for (let i = 0; i < SAYI; i++) tekBasamak(b, i, w, ust(i), ust(i + 1), (SAYI - 1 - i) * 1.2); }, TAS[0]);
  for (const [cx, tohum] of [[6, 1], [t.w - 7, 2]]) parca(t, (b) => yanTaslari(b, cx, boy, tohum), TAS[0]);
  return { t, ox: t.w / 2, oy: boy + 1 };
}

/** Bir basamak: ust yarisi basilan yuz (acik), alt yarisi alin (koyu). dar: iki yandan iceri kayma. */
function tekBasamak(b, i, w, y0, y1, dar) {
  for (let y = y0; y < y1; y++) for (let x = Math.ceil(dar); x < w - dar; x++) {
    const u = (y - y0) / (y1 - y0), tas = Math.floor((x + i * 13) / 21), zar = hash(tas, i, 3) - 0.5;
    let v = u > 0.5 ? 2 + zar * 0.8 - (u > 0.85 ? 1 : 0) : 5.2 + zar * 0.9;
    if (y === y0 + Math.round((y1 - y0) * 0.5) - 1) v = 6.6;                       // basamagin isikli burnu
    if ((x + i * 13) % 21 === 0) v -= 1.2;                                        // derz
    if (hash(x >> 1, y, 8) < 0.06) v -= 0.9;
    b.koy(x + 8, y + 1, tasRengi(v, x, y, 0.6));
  }
}

function yanTaslari(b, cx, boy, tohum) {
  for (let k = 0; k < 3; k++) {
    const y = 6 + k * (boy - 8) / 2, yari = 5 + hash(k, tohum, 1) * 1.4;
    elips(b, cx + (hash(k, tohum, 2) - 0.5) * 2, y, yari, yari * 0.95, (x, q) => {
      const v = 4.6 - (x - cx) * 0.3 - (q - y) * 0.34 + (hash(x >> 1, q >> 1, tohum) - 0.5);
      return TAS[sinirla(Math.round(v), 2, 7)];
    });
  }
}

/** Sudan cikan yassi tas; konturu suyun koyusu. */
export function basmaTasi(tohum) {
  const t = new Tuval(24, 16);
  parca(t, (b) => {
    elips(b, 12, 9, 9.5, 5, TAS[2]);
    elips(b, 12, 7, 9.5, 4.8, (x, y) => {
      const v = 5.6 - (x - 12) * 0.1 - (y - 7) * 0.2 + (hash(x >> 1, y >> 1, tohum) - 0.5) * 1.4;
      return TAS[sinirla(Math.round(v), 3, 7)];
    });
  }, '#0b1f2b');
  return ayaktan(t, 6);
}

/* --------------------------------------------------------- duvardan sarkanlar */
/** Sarmasik perdesi: ustte sik, uclarda seyrek. boy, en: px. */
export function sarmasik(tohum, boy = 28, en = 24) {
  const UST = 3, t = new Tuval(en, boy + 9), dalSayisi = Math.round(en / 4.4);
  for (let k = 0; k < dalSayisi; k++) {
    const x0 = 3 + k * (en - 6) / (dalSayisi - 1), uzunluk = Math.round(boy * (0.35 + hash(k, tohum, 2) * 0.65));
    for (let j = 0; j < uzunluk; j++) {
      const x = Math.round(x0 + Math.sin(j * 0.3 + tohum + k * 1.7) * 1.2), asagi = j / boy;
      t.koy(x, j + UST, YAPRAK[asagi > 0.5 ? 2 : 1]);
      if (hash(j, k, tohum) >= 0.78 - asagi * 0.45) continue;
      const yan = hash(j, k, tohum + 1) < 0.5 ? -1 : 1, yon = hash(j, k, tohum + 4) < 0.5 ? -1 : 1;
      yaprak(t, x + yan, j + UST, 3.6 - asagi * 1.9 + (hash(x + yan, j + UST, tohum) - 0.5) * 1.8, yon);
    }
  }
  // yuzun ust kenarindan tasan sik kume
  for (let x = 1; x < en - 2; x++) for (let y = 0; y < 5 + hash(x, 1, tohum) * 4; y++) {
    if (hash(x, y, tohum + 9) >= 0.7) continue;
    t.koy(x, y, YAPRAK[sinirla(4 - Math.floor(y / 2) + (hash(x, y, tohum + 8) < 0.3 ? 1 : 0), 1, 5)]);
  }
  return { t, ox: en / 2, oy: UST };
}

/** Uc dort piksellik yaprak: v ton, yon: ucunun yani. */
function yaprak(t, x, y, v, yon) {
  const no = sinirla(Math.round(v), 1, 5);
  t.koy(x, y, YAPRAK[no]);
  t.koy(x + yon, y, YAPRAK[Math.max(1, no - 1)]);
  t.koy(x, y + 1, YAPRAK[Math.max(0, no - 2)]);
  if (no > 2) t.koy(x + yon, y - 1, YAPRAK[no]);
}

const KOK = ['#6b5140', '#53402f', '#3f2f24'], KOK_GOLGE = '#33261e';
/** Kayanin ustunden sarkan uc kok; asagi dogru incelir ve koyulasir. */
export function kok(tohum, boy = 22) {
  const t = new Tuval(16, boy + 2);
  for (let k = 0; k < 3; k++) {
    const uzunluk = Math.round(boy * (0.5 + hash(k, tohum, 5) * 0.5));
    for (let j = 0; j < uzunluk; j++) {
      const x = Math.round(4 + k * 3.6 + Math.sin(j * 0.22 + tohum + k) * 1.8);
      t.koy(x, j, KOK[Math.min(2, Math.floor(j / uzunluk * 3))]);
      if (j < uzunluk * 0.4) t.koy(x + 1, j, KOK_GOLGE);
    }
  }
  return { t, ox: 8, oy: 0 };
}

/** Yuzun ust dudagindan asagi uc sarkit. */
export function sarkit(tohum) {
  const t = new Tuval(22, 20);
  parca(t, (b) => {
    for (let k = 0; k < 3; k++) {
      const boy = 6 + hash(k, tohum, 1) * 10, cx = 4 + k * 6.4 + hash(k, tohum, 2) * 2;
      for (let j = 0; j < boy; j++) {
        const yari = 2.6 * (1 - j / boy) + 0.3;
        for (let x = Math.floor(cx - yari); x <= cx + yari; x++) b.koy(x, j, TAS[sinirla(Math.round(5 - (x - cx) / yari * 1.4 - j / boy), 2, 6)]);
      }
    }
  }, TAS[0]);
  return { t, ox: 11, oy: 0 };
}

/* --------------------------------------------------------- mantar ve kristal */
/** Mantar renkleri: kontur, alt, sapka, isikli sapka. */
const MANTAR = { boz: ['#4a3226', '#8b5f3f', '#c08d58', '#e6c48c'], isik: ['#123f3f', '#1f7a70', '#56c7a6', '#c4f5dc'] };
const SAP = { boz: '#d9cbb0', isik: '#bfe9d6' };
/** Isildayan mantarin gece de parlayan renkleri. */
export const MANTAR_ISIGI = MANTAR.isik.slice(2);

/** Duvarda raf gibi ust uste sapkalar. tur: 'boz' | 'isik'. */
export function duvarMantari(tohum, tur = 'boz') {
  const t = new Tuval(16, 16), renk = MANTAR[tur];
  const sapkalar = [[5, 4, 3.6], [10, 7.5, 4.2], [5.5, 11.5, 3.2]].slice(0, 2 + (tohum % 2));
  parca(t, (b) => {
    for (const [x, y, yari] of sapkalar) for (let j = -2; j <= 1; j++) for (let i = -5; i <= 5; i++) {
      const disarida = j > 0 ? Math.abs(i) > yari * 0.7 : (i / yari) ** 2 + (j / 2.4) ** 2 > 1;
      if (!disarida) b.koy(x + i, y + j, renk[j > 0 ? 1 : j === -2 || i < 0 ? 3 : 2]);
    }
  }, renk[0]);
  return { t, ox: 8, oy: 8 };
}

/** Yerde iki uc minik mantar. tur: 'boz' | 'isik' (nesne setinde isikmantar). */
export function minikMantar(tohum, tur = 'boz') {
  const t = new Tuval(16, 13), renk = MANTAR[tur];
  golge(t, 8, 11, 6, 1.4, 70);
  [[4, 10, 5], [8.5, 11, 7], [12, 10, 4]].slice(0, 2 + (tohum % 2)).forEach(([x, y, boy], no) => parca(t, (b) => {
    const tepe = y - boy;
    kutu(b, x, tepe + 2, x, y, SAP[tur]);
    for (let q = -2; q <= 2; q++) {
      if (Math.abs(q) < 2) b.koy(x + q, tepe, renk[3]);
      b.koy(x + q, tepe + 1, renk[q < 0 ? 3 : 2]);
    }
    if (no === 1) b.koy(x + 1, tepe + 1, renk[1]);         // ortadakinin beni
  }, renk[0]));
  return ayaktan(t, 2);
}

const KRISTAL = ['#16283f', '#2f5f8e', '#6aa6d2', '#aed8f0', '#e6f6ff'];
/** Duvardaki kristal catali: isik vermez, yalniz sus. Kazilan kristal ayri bir kaynaktir. */
export function duvarKristali() {
  const t = new Tuval(12, 12);
  parca(t, (b) => {
    for (const [x, y, dx, dy, boy] of [[5, 8, -0.5, -1, 6], [6, 8, 0.5, -0.9, 5], [5, 8, 0.1, 0.8, 2]]) for (let j = 0; j < boy; j++) {
      const a = Math.round(x + dx * j), c = Math.round(y + dy * j);
      b.koy(a, c, KRISTAL[j > boy - 3 ? 4 : 3]);
      b.koy(a + 1, c, KRISTAL[2]);
    }
  }, KRISTAL[0]);
  return { t, ox: 6, oy: 6 };
}

/* ------------------------------------------------------------- ag, ot, moloz */
/** Orumcek agi, W x H px: dokuz iplik, uc halka; halkalarda kopuk yerler. Yari saydamdir. */
export function ag(tohum, W = 40, H = 30) {
  const t = new Tuval(W, H), IPLIK = 9, cx = W * (0.35 + hash(tohum, 1, 1) * 0.3), cy = H * 0.45;
  const uclar = Array.from({ length: IPLIK }, (_, i) => {
    const aci = i / IPLIK * 6.283 + tohum;
    return [cx + Math.cos(aci) * W * (0.38 + hash(i, tohum, 2) * 0.16), cy + Math.sin(aci) * H * (0.38 + hash(i, tohum, 3) * 0.16)];
  });
  /** Bos piksellere cizgi: kesisen ipler ust uste binip koyulasmaz. */
  const cizgi = (x0, y0, x1, y1, renk) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      if (!t.dolu(x, y)) t.koy(x, y, renk);
    }
  };
  for (const [x, y] of uclar) cizgi(cx, cy, x, y, '#c9ccd690');
  for (const oran of [0.32, 0.58, 0.84]) uclar.forEach(([x, y], i) => {
    const [a, b] = uclar[(i + 1) % IPLIK];
    if (hash(i, oran * 100, tohum) >= 0.82) return;        // kopuk
    cizgi(cx + (x - cx) * oran, cy + (y - cy) * oran, cx + (a - cx) * oran, cy + (b - cy) * oran, '#c9ccd66a');
  });
  return { t, ox: W / 2, oy: H / 2 };
}

/** Egrelti: dipten yelpaze gibi acilan alti yaprak. */
export function egrelti(tohum) {
  const t = new Tuval(20, 15);
  for (let k = 0; k < 6; k++) {
    const aci = -2.7 + k * 0.46 + hash(k, tohum, 1) * 0.2, boy = 6 + hash(k, tohum, 2) * 3;
    for (let j = 0; j < boy; j++) {
      const x = Math.round(10 + Math.cos(aci) * j), y = Math.round(12 + Math.sin(aci) * j + j * j * 0.045);
      t.koy(x, y, YAPRAK[j > boy * 0.6 ? 4 : 3]);
      if (j % 2 === 0) continue;
      t.koy(x, y + 1, YAPRAK[2]);
      if (j > 2) t.koy(x, y - 1, YAPRAK[k % 2 ? 3 : 4]);
    }
  }
  return ayaktan(t, 2);
}

/** Dokulmus bir dort tas. */
export function moloz(tohum) {
  const t = new Tuval(20, 14), n = 1 + Math.floor(hash(tohum, 1, 31) * 3.4);
  const taslar = Array.from({ length: n }, (_, k) => [5 + hash(k, tohum, 1) * 10, 5 + hash(k, tohum, 2) * 5, 1.2 + hash(k, tohum, 3) ** 2 * 2.6]);
  taslar.sort((a, b) => a[1] - b[1]);                      // arkadaki once
  for (const [x, y, yari] of taslar) golge(t, x + 0.5, y + yari * 0.7, yari + 0.8, 1, 70);
  taslar.forEach(([x, y, yari], k) => parca(t, (b) => elips(b, x, y, yari, yari * 0.78,
    (a, q) => TAS[a + q < x + y - 0.6 ? 5 : a > x + yari * 0.4 ? 2 : 3 + (k % 2)]), TAS[0]));
  return ayaktan(t, 3);
}
