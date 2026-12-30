/**
 * tools/ic/magara/sekil.js
 * ---------------------------------------------------------------------------
 * Plandan (plan.js) KOSE ve KARO izgaralari: magaranin sekli burada kesinlesir.
 *
 * KOSE izgarasi (W+1) x (H+1): karo (a, b)'nin sol ust kosesi (a, b). Boyaci
 * (boya.js) resmi koselerden cizer; carpisma ayni koselerden karoya iner. Ikisi
 * ayni yerden geldigi icin resim ile duvar ayri dusmez.
 *
 * Rastgelelik yok: kenar oynamasi tohumlu gurultu (tools/dunya/firca.js).
 * ---------------------------------------------------------------------------
 */
import { gurultu } from '../../dunya/firca.js';
import { parcalar } from './doku.js';

export const KARO = { KAYA: 0, ZEMIN: 1, SU: 2, UCURUM: 3, TERAS: 4, GECIT: 5 };
/** Yurunur karolar: zemin ve gecit (kopru, basamak, basma tasi). TERAS terasin kati kenaridir. */
export const yurunur = (v) => v === KARO.ZEMIN || v === KARO.GECIT;

/** Kenar gurultusunun tohumlari: degisirse butun magaranin sekli degisir. */
const TOHUM = { oda: 11, yol: 14, dolgu: 24, kot: 32, bosluk: 42, su: 52, camur: 62, yosun: 72, islak: 82, ada: 77 };
const PERIYOT = 4096;                                      // gurultunun tekrari; haritadan cok buyuk

/* ------------------------------------------------------------------ geometri */
const oynama = (x, y, tohum, kaba) => gurultu(x + 512, y + 512, PERIYOT, kaba, tohum) - 0.5;

/** Nokta seklin icinde mi? carpan: kenari disari (> 1) ya da iceri (< 1) iter; kutuyu oynatmaz. */
function sekilde(s, x, y, carpan) {
  if (s.tur === 'kutu') return x >= s.x && x <= s.x + s.en && y >= s.y && y <= s.y + s.boy;
  if (s.tur === 'yol') {
    for (let i = 1; i < s.noktalar.length; i++) {
      const [x0, y0] = s.noktalar[i - 1], [x1, y1] = s.noktalar[i];
      const kare = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
      const u = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / kare));
      if (Math.hypot(x - x0 - u * (x1 - x0), y - y0 - u * (y1 - y0)) <= s.en / 2 * carpan) return true;
    }
    return false;
  }
  return ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2 <= carpan * carpan;
}

/** Nokta listedeki sekillerden birinde mi? genlik: kenarin girinti cikintisi (iri + ince iki dalga). */
function icinde(sekiller, x, y, genlik, tohum) {
  if (!sekiller.length) return false;
  const carpan = 1 + oynama(x, y, tohum, 5) * genlik + oynama(x, y, tohum + 9, 2.5) * genlik * 0.6;
  return sekiller.some((s) => sekilde(s, x, y, carpan));
}

/* -------------------------------------------------------------- kose izgarasi */
const KOMSU = [-1, 0, 1];
const kopya = (izgara) => izgara.map((r) => r.slice());

/** Planin acik alani: oda + yol + duz yerler, eksi kaya sutunlari ve haritanin kenari. */
function acikAlan(kat, a, b) {
  const altta = kat.giris[1] > kat.H - 8 && Math.abs(a - kat.giris[0]) < 3.4;     // giris yolu alt kenardan cikar
  if (a < 3 || a > kat.W - 3 || b < 4 || (b > kat.H - 3 && !altta)) return false;
  if (icinde(kat.dolgu, a, b, 0.5, TOHUM.dolgu)) return false;
  return icinde(kat.duz, a, b, 0, 1) || icinde(kat.oda, a, b, 0.42, TOHUM.oda) || icinde(kat.yol, a, b, 0.34, TOHUM.yol);
}

/** Tek kalan koseleri torpuler: cogunluk ne ise o olur. Duz yerlere dokunmaz. */
function torpule(acik, duz) {
  for (let tur = 0; tur < 4; tur++) {
    const once = kopya(acik);
    for (let b = 1; b < acik.length - 1; b++) for (let a = 1; a < acik[b].length - 1; a++) {
      if (duz[b][a]) continue;
      let n = 0;
      for (const j of KOMSU) for (const i of KOMSU) n += once[b + j][a + i];
      if (once[b][a] && n <= 4) acik[b][a] = 0;
      else if (!once[b][a] && n >= 6) acik[b][a] = 1;
    }
  }
}

/** Dikeyde dort koseden ince kaya acilir: on yuz iki karodur, daha ince kayanin ustune sigmaz. */
function inceKayayiAc(acik) {
  const M = acik.length;
  for (let a = 0; a < acik[0].length; a++) for (let b = 1; b < M; b++) {
    if (acik[b][a] || !acik[b - 1][a]) continue;
    let son = b;
    while (son < M && !acik[son][a]) son++;
    if (son < M && son - b < 4) for (let j = b; j < son; j++) acik[j][a] = 1;
    b = son;
  }
}

/** Kaya ile ucurum arasinda kalan bir koselik zemin seridini ucuruma katar: yurunmez bir cikinti kalmasin. */
function ucurumuKayayaDayandir(g) {
  for (let tur = 0; tur < 2; tur++) {
    const once = kopya(g.bosluk);
    for (let b = 1; b < once.length - 1; b++) for (let a = 1; a < once[b].length - 1; a++) {
      if (!g.acik[b][a] || once[b][a]) continue;
      let kaya = false, ucurum = 0;
      for (const j of KOMSU) for (const i of KOMSU) {
        if (!g.acik[b + j][a + i]) kaya = true;
        ucurum += once[b + j][a + i];
      }
      if (!kaya || ucurum < 2) continue;
      g.bosluk[b][a] = 1;
      for (const ortu of ['camur', 'yosun', 'islak', 'su']) g[ortu][b][a] = 0;
    }
  }
}

/** Kose izgaralari { acik, bosluk, su, camur, yosun, islak, kot, duz }: her biri (H+1) satir, 0 | 1. */
export function koseler(kat) {
  const N = kat.W + 1, M = kat.H + 1, g = {};
  for (const ad of ['acik', 'bosluk', 'su', 'camur', 'yosun', 'islak', 'kot', 'duz']) {
    g[ad] = Array.from({ length: M }, () => new Uint8Array(N));
  }
  const gez = (is) => { for (let b = 0; b < M; b++) for (let a = 0; a < N; a++) is(a, b); };

  gez((a, b) => {
    g.duz[b][a] = icinde(kat.duz, a, b, 0, 1) ? 1 : 0;
    g.acik[b][a] = acikAlan(kat, a, b) ? 1 : 0;
  });
  torpule(g.acik, g.duz);
  inceKayayiAc(g.acik);

  gez((a, b) => {
    if (!g.acik[b][a]) return;
    g.kot[b][a] = icinde(kat.kot, a, b, 0.16, TOHUM.kot) ? 1 : 0;
    g.bosluk[b][a] = icinde(kat.bosluk, a, b, 0.3, TOHUM.bosluk) ? 1 : 0;
    g.su[b][a] = !icinde(kat.ada, a, b, 0.2, TOHUM.ada) && icinde(kat.su, a, b, 0.3, TOHUM.su) ? 1 : 0;
    if (g.bosluk[b][a] || g.su[b][a] || g.duz[b][a]) return;
    for (const ortu of ['camur', 'yosun', 'islak']) g[ortu][b][a] = icinde(kat[ortu], a, b, 1.1, TOHUM[ortu]) ? 1 : 0;
  });
  ucurumuKayayaDayandir(g);
  return g;
}

/* -------------------------------------------------------------- karo izgarasi */
/** Karo turleri (KARO): kat.H satir, her satir kat.W deger. */
export function karolar(kat, g) {
  const izgara = Array.from({ length: kat.H }, () => new Uint8Array(kat.W));
  /** Karonun dort kosesinden kaci dolu */
  const say = (m, a, b) => m[b][a] + m[b][a + 1] + m[b + 1][a] + m[b + 1][a + 1];
  for (let b = 0; b < kat.H; b++) for (let a = 0; a < kat.W; a++) {
    if (say(g.acik, a, b) < 3) continue;
    const kot = say(g.kot, a, b);
    if (say(g.bosluk, a, b) >= 2) izgara[b][a] = KARO.UCURUM;
    else if (say(g.su, a, b) >= 2) izgara[b][a] = KARO.SU;
    else izgara[b][a] = kot > 0 && kot < 4 ? KARO.TERAS : KARO.ZEMIN;
  }

  /** Gecit yapar; kayanin icine gecit acilmaz. */
  const gecit = (a, b, uygun = () => true) => {
    const v = izgara[b]?.[a];
    if (v && uygun(v)) izgara[b][a] = KARO.GECIT;
  };
  for (const p of kat.kopru) {
    for (let b = Math.floor(p.y); b < p.y + p.boy; b++) {
      for (let a = Math.floor(p.x); a < p.x + p.en; a++) gecit(a, b, (v) => v !== KARO.ZEMIN);
    }
  }
  for (const [x, y] of kat.tas) for (const j of [-1, 0]) for (const i of [-1, 0]) gecit(Math.floor(x) + i, Math.floor(y) + j);
  for (const [x, y, en] of kat.merdiven) {
    for (let b = Math.floor(y) - 4; b <= y; b++) {
      for (let a = Math.round(x - en / 2); a < Math.round(x + en / 2); a++) gecit(a, b, (v) => v === KARO.TERAS);
    }
  }
  return izgara;
}

const YONLER = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/**
 * Giristen her karoya en kisa yol (karo; caprazi 1,414), varilamayan Infinity. Capraz adim koseden kesmez.
 * katiMi(a, b): karoyu ayrica kapatan (susler) - verilmezse yalniz magaranin kendisi.
 */
export function uzaklik(kat, izgara, katiMi = () => false) {
  const D = izgara.map((r) => new Float64Array(r.length).fill(Infinity));
  const acik = (a, b) => yurunur(izgara[b]?.[a]) && !katiMi(a, b);
  const [gx, gy] = kat.giris.map(Math.floor), sira = [[gx, gy]];
  D[gy][gx] = 0;
  for (let n = 0; n < sira.length; n++) {
    const [a, b] = sira[n];
    for (const [i, j] of YONLER) {
      if (!acik(a + i, b + j) || (i && j && !(acik(a + i, b) && acik(a, b + j)))) continue;
      const d = D[b][a] + (i && j ? 1.414 : 1);
      if (d < D[b + j][a + i] - 1e-9) { D[b + j][a + i] = d; sira.push([a + i, b + j]); }
    }
  }
  return D;
}

/* ------------------------------------------------------------------------ adalar */
const ADA_EN_COK = 160;                                    // karo; adalar 24-74, sonraki kaya parcasi 1500'den buyuk

/**
 * KAYA ADALARI: salonun ortasinda duran, haritanin kenarina degmeyen kucuk kaya parcalari; karo basina 0 | 1.
 * Boyaci bunlarin ustunu isikli taslarla boyar, engeller() butunuyle 'kaya_yuzu' yapar: karar tek yerde, ikisi ayrismaz.
 */
export function adalar(kat, izgara) {
  const { W, H } = kat, dolu = Uint8Array.from({ length: W * H }, (_, i) => (izgara[Math.floor(i / W)][i % W] ? 1 : 0));
  const ada = new Uint8Array(W * H);
  const kenarda = (i) => i < W || i >= W * (H - 1) || i % W === 0 || i % W === W - 1;
  parcalar(dolu, W, (p, n) => {
    if (dolu[p[0]] || n >= ADA_EN_COK) return;
    const parca = p.slice(0, n);
    if (!parca.some(kenarda)) for (const i of parca) ada[i] = 1;
  });
  return ada;
}

/* -------------------------------------------------------------------- engeller */
/** On yuzun uzandigi karo sayisi: yuz ~2,5 karodur, ayagi kenar karosunun ortasinda baslar. */
const YUZ_KARO = 4;

/**
 * Karo basina engel turu (b * W + a): '' | 'duvar' | 'kaya_yuzu' | 'su' | 'alcak'
 * (tools/dunya/zeminDuzen.js IC_ENGEL_TURLERI).
 *
 * Kaya adasi (adalar) butunuyle 'kaya_yuzu'dur: isik ustunden gecer, golge dusurmez. Arkasina golge
 * denendi, birakildi: karo karo kirilan kenari yuzunden kayanin bir kismi simsiyah kaliyordu.
 * Buyuk kayanin gorunen kismi 'kaya_yuzu'dur, isigi gecirir: mesale onu aydinlatir, golge ardindaki
 * 'duvar'dan duser. Gorunen kisim: acik karoya komsu kaya ve altinda zemin olan on yuz.
 * Zeminin kuzeyinde dort karo (son karo haric caprazlariyla) gorunur sayilir (YUZ_KARO).
 */
export function engeller(kat, izgara) {
  const ada = adalar(kat, izgara);
  const kaya = (a, b) => !izgara[b]?.[a];                  // harita disi da kaya
  const gorunur = (a, b) => {
    for (let j = -1; j <= YUZ_KARO; j++) for (const i of KOMSU) {
      if ((j < YUZ_KARO || !i) && !kaya(a + i, b + j)) return true;
    }
    return false;
  };
  const tur = {
    [KARO.KAYA]: (a, b) => (ada[b * kat.W + a] || gorunur(a, b) ? 'kaya_yuzu' : 'duvar'),
    [KARO.ZEMIN]: () => '', [KARO.GECIT]: () => '',
    [KARO.SU]: () => 'su', [KARO.UCURUM]: () => 'su',
    [KARO.TERAS]: () => 'alcak',
  };
  const l = [];
  for (let b = 0; b < kat.H; b++) for (let a = 0; a < kat.W; a++) l.push(tur[izgara[b][a]](a, b));
  return l;
}
