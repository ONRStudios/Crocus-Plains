/**
 * tools/dunya/bolgeNesne.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin nesne cizimleri: agaclar, cicek ve ot, kiyi, katlar arasi
 * gecitler ve selale, genis kopru, tahta sur. Tarz nesne.js ile ayni (sol-ust
 * isik, dama gecis, 1 px koyu kontur, yumusak yer golgesi); agaclarin tepe ve
 * govde boyacisi oradan gelir. Her fonksiyon bir Tuval doner (kareler yan yana).
 * Rastgelelik yok: doku yalniz hash() ile.
 *
 * Adlar, kare sayilari ve Tiled ozellikleri bolgeNesneSeti.js'te; parcalarin
 * birbirine gore nereye konacagi da orada (YERLESIM).
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash } from './firca.js';
import { PAL } from './arazi.js';
import { AHSAP, GOVDE, camAgaci, golge, govdeBoya, sallaBas, seritKur, tepe } from './nesne.js';

/** Ruzgar: kare 0 dik, 1 sola, 2 saga (nesne.js agaclariyla ayni sira). */
const SALLA = [0, -1, 1];
const yuvarla = (v, en, boy) => Math.max(en, Math.min(boy, Math.round(v)));

// ===========================================================================
// AGACLAR
// ===========================================================================
/** 3 kareli agac: golge ve govde sabit, tepenin esik ustu satirlari sallanir. yer: golge elipsi [cy, rx, ry]. */
function agacKur(govde, tac, { yer, esik }) {
  return seritKur(3, tac.w, tac.h, (t, ox, kare) => {
    golge(t, tac.w / 2, ...yer, 80, ox);
    t.bas(govde, ox, 0);
    sallaBas(t, tac, ox, SALLA[kare], esik);
  });
}

/** Buyuk cam (36 x 60): kasabadaki camin boylusu. */
export const camBuyuk = () => camAgaci({
  W: 36, H: 60, kat: [[30, 47, 15], [23, 38, 13], [16, 30, 11], [9, 22, 8.5], [2, 14, 6]], govde: [42, 55, 2], yer: [55.5, 13, 4.4], esik: 20,
});

const YABAN_YAPRAK = ['#1f4229', '#2d5a32', '#3f7439', '#558f43', '#73ad53', '#9bcb70'];
const YABAN_TUMSEK = {
  genis: [[26, 13, 10, 7], [17, 18, 11, 9], [35, 17, 11, 9], [26, 25, 16, 11], [12, 28, 10, 9], [40, 27, 10, 9], [11, 34, 8, 5], [41, 34, 8, 5], [26, 36, 13, 6]],
  boylu: [[26, 9, 9, 7], [18, 15, 10, 9], [33, 14, 10, 9], [26, 23, 14, 11], [15, 27, 10, 9], [37, 26, 10, 9], [14, 33, 8, 6], [38, 33, 8, 6], [26, 35, 12, 6]],
};
/** Yabani mese (52 x 62): meyvesiz, kasabadakinden iri. @param {'genis'|'boylu'} bicim */
export function yabanMese(bicim) {
  const W = 52, H = 62, g = new Tuval(W, H);
  govdeBoya(g, 26, 36, 55, 3);
  g.kontur(GOVDE[0]);
  return agacKur(g, tepe(W, H, YABAN_TUMSEK[bicim], YABAN_YAPRAK, bicim === 'genis' ? 11 : 12), { yer: [57, 17, 4.9], esik: 20 });
}

const AKASYA_YAPRAK = ['#3f4522', '#5a612c', '#777d38', '#959a48', '#b3b45e', '#d1cd80'];
/** govde: [kok x, catal y]; dal: [x0, y0, x1, y1, kalinlik]; tumsek: yassi semsiye. */
const AKASYA = {
  semsiye: {
    dal: [[31, 38, 18, 21, 3], [32, 38, 45, 19, 3], [31, 38, 31, 18, 3], [24, 29, 12, 22, 2], [40, 27, 52, 21, 2]],
    tumsek: [[32, 7, 10, 4.5], [24, 11, 13, 5.5], [41, 10, 12, 5], [32, 16, 22, 6], [14, 18, 12, 5], [50, 17, 12, 5]],
  },
  // iki kat: ruzgarin yatirdigi ana tepe sagda, altinda solda ayri kucuk bir semsiye
  iki_kat: {
    dal: [[31, 38, 40, 14, 3], [32, 30, 50, 15, 2], [31, 37, 16, 27, 3], [22, 31, 10, 27, 2], [37, 22, 28, 13, 2]],
    tumsek: [[40, 6, 9, 4.5], [32, 9, 11, 5], [49, 9, 10, 4.5], [40, 13, 20, 5.5], [25, 13, 8, 4], [56, 13, 7, 4], [15, 21, 7, 3.5], [14, 25, 12, 4.5]],
  },
};
/** Bozkir akasyasi (64 x 54). @param {'semsiye'|'iki_kat'} bicim */
export function akasya(bicim) {
  const W = 64, H = 54, { dal, tumsek } = AKASYA[bicim], g = new Tuval(W, H);
  govdeBoya(g, 32, 37, 48, 2);
  for (const [x0, y0, x1, y1, kal] of dal) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) for (let q = 0; q < kal; q++) {
      g.koy(Math.round(x0 + ((x1 - x0) * i) / n) + q, Math.round(y0 + ((y1 - y0) * i) / n), GOVDE[q === 0 ? 3 : q === kal - 1 ? 1 : 2]);
    }
  }
  g.kontur(GOVDE[0]);
  return agacKur(g, tepe(W, H, tumsek, AKASYA_YAPRAK, 22, { kararma: 0.15 }), { yer: [49.5, 17, 4.4], esik: 14 });
}

const KURU_GOVDE = ['#2f2823', '#54483e', '#776858', '#9a8a76'];
/** Kuru agac (48 x 58): yapraksiz, catallanan dallar. tohum dallarin acisini belirler. */
export function kuruAgac(tohum) {
  const W = 48, H = 58, t = new Tuval(W, H), g = new Tuval(W, H);
  /** Bir dal cizer, ucunda ikiye catallanir; no: dalin soy numarasi (hash girdisi). */
  const dal = (x, y, aci, boy, kal, no) => {
    for (let i = 0; i < boy; i++) {
      x += Math.cos(aci); y -= Math.sin(aci);
      aci += (hash(i, no, tohum) - 0.5) * 0.28;
      const k = Math.max(1, Math.round(kal * (1 - (i / boy) * 0.45)));
      for (let q = 0; q < k; q++) g.koy(Math.round(x - k / 2 + q), Math.round(y), KURU_GOVDE[q === 0 ? 3 : q === k - 1 ? 1 : 2]);
    }
    if (kal <= 1.1) return;
    dal(x, y, aci + 0.55 + hash(no, 1, tohum) * 0.4, boy * 0.72, kal * 0.62, no * 2 + 1);
    dal(x, y, aci - 0.5 - hash(no, 2, tohum) * 0.4, boy * 0.68, kal * 0.6, no * 2 + 2);
  };
  golge(t, 24, 53.5, 12, 4.4);
  govdeBoya(g, 24, 44, 52, 2, KURU_GOVDE);
  dal(24, 45, 1.6, 15, 4.4, 1);
  dal(24, 38, 2.6, 9, 1.6, 40);
  g.kontur(KURU_GOVDE[0]);
  t.bas(g, 0, 0);
  return t;
}

// ===========================================================================
// OT VE CICEK
// ===========================================================================
const KURU_OT = ['#4f431d', '#7a6529', '#a98c3a', '#dcc672', '#fbf0bd'];
/** Kuru ot obegi (20 x 18, 3 kare): kokten yelpaze gibi acilan sari saplar. */
export function kuruOt(tohum) {
  return seritKur(3, 20, 18, (t, ox, kare) => {
    golge(t, 10, 16, 8, 1.8, 60, ox);
    // once arkadaki koyu uzun saplar, sonra ondeki acik kisa saplar
    for (const [arka, adet, boy0] of [[true, 9, 11], [false, 6, 6]]) for (let i = 0; i < adet; i++) {
      const no = i + (arka ? 0 : 20), ac = (i / (adet - 1)) * 2 - 1;      // -1 sol uc .. 1 sag uc
      const x0 = 10 + ac * 4.6, boy = boy0 + hash(no, 1, tohum) * 5 - ac * ac * 2;
      const egim = ac * 4 + (hash(no, 2, tohum) - 0.5) * 4 + SALLA[kare] * 1.6;
      for (let j = 0; j < boy; j++) {
        const u = j / boy, ton = arka ? (u < 0.35 ? 0 : u < 0.62 ? 1 : 3) : (u < 0.25 ? 1 : u < 0.6 ? 2 : 4);
        t.koy(ox + Math.round(x0 + egim * u * u), 16 - j, KURU_OT[ton]);
      }
    }
  });
}

const BOZKIR_CALI = ['#3c4322', '#565f2d', '#747b3a', '#969850', '#b7b468', '#d6d08e'];
/** Bozkir calisi (30 x 22): kisa govdeli, dikenli ust kenar, kirmizi meyve. */
export function bozkirCalisi() {
  const W = 30, H = 22, t = new Tuval(W, H), g = new Tuval(W, H);
  golge(t, 15, 19, 12, 2.6, 80);
  for (const [x0, x1] of [[13, 9], [15, 15], [17, 21]]) for (let j = 0; j < 6; j++) {
    const x = Math.round(x0 + ((x1 - x0) * j) / 6);
    g.koy(x, 19 - j, GOVDE[2]); g.koy(x + 1, 19 - j, GOVDE[1]);
  }
  g.kontur(GOVDE[0]);
  const c = tepe(W, H, [[15, 6.5, 4, 3.5], [11, 9, 4.5, 4], [19, 9, 4.5, 4], [15, 12, 8, 4.5], [8, 13, 5, 4], [22, 13, 5, 4]], BOZKIR_CALI, 37, { kararma: 0.25 });
  for (const [x, y] of [[9, 11], [17, 7], [21, 12], [13, 12], [16, 14]]) { c.koy(x, y, '#e2694a'); c.koy(x + 1, y, '#b8402e'); c.koy(x, y + 1, '#8f3527'); }
  const diken = [];
  for (let y = 1; y < 12; y++) for (let x = 2; x < W - 2; x++) if (c.dolu(x, y) && !c.dolu(x, y - 1) && x % 3 === 0) diken.push([x, y - 1]);
  diken.forEach(([x, y]) => c.koy(x, y, BOZKIR_CALI[2]));
  t.bas(g, 0, 0);
  t.bas(c, 0, 0);
  return t;
}

const SAP = ['#2f6b35', '#3f7a3c', '#6fb457'];                            // golge, sap, yaprak ucu
/**
 * Cicek obegi, 3 kare: ruzgar saplarin ustunu ve taci yana iter.
 *   dal     [[kok x, tac x, tac y], ...] arkadan one
 *   yaprak  [[x, boy, yon], ...] dipteki yapraklar
 *   tac     harf izgarasi ya da siraya gore izgaralar; ortasi tacin yerine gelir
 */
function cicekObegi(W, H, { dal, yaprak, tac, renk }) {
  const dip = H - 1;
  return seritKur(3, W, H, (t, ox, kare) => {
    for (const [kx, tx, ty] of dal) for (let y = ty; y <= dip; y++) {
      const u = (dip - y) / (dip - ty);
      t.koy(ox + Math.round(kx + (tx + SALLA[kare] - kx) * u * u), y, SAP[y > dip - 3 ? 0 : 1]);
    }
    for (const [x, boy, yon] of yaprak) for (let j = 0; j < boy; j++) {
      t.koy(ox + x + Math.round((yon * j * j) / boy), dip - j, SAP[j === boy - 1 ? 2 : j ? 1 : 0]);
    }
    dal.forEach(([, tx, ty], i) => {
      const g = Array.isArray(tac[0]) ? tac[i % tac.length] : tac;
      t.izgara(g, renk, ox + tx + SALLA[kare] - (g[0].length >> 1), ty - (g.length >> 1));
    });
  });
}

/** Gelincik: ince sapta genis kirmizi canak, koyu goz; bir tane acmamis tomurcuk. */
export const gelincik = () => cicekObegi(24, 18, {
  dal: [[13, 18, 9], [7, 5, 5], [11, 13, 4], [16, 20, 4]],
  yaprak: [[5, 4, -1], [9, 5, -1], [12, 4, 1], [16, 5, 1]],
  tac: [
    ['.g.', 'gGg', 'grg', '.r.'],
    ['..aa...', '.abba..', 'abbkbcc', 'cbkkbcd', '.ccccd.', '..dd...'],
    ['...aa..', '..abba.', 'aabkbbc', 'cbbkkcd', '.ccccd.', '...dd..'],
    ['..aa..', '.abba.', 'abkkbc', 'cbkbcd', '.dccd.'],
  ],
  renk: { a: '#ff8a63', b: '#ee4f36', c: '#cf3527', d: '#8f1f1a', k: '#2a1f24', g: '#3f7a3c', G: '#6fb457', r: '#cf3527' },
});

/** Lavanta: uca dogru incelen mor basaklar, dipte ince yaprak. 18 px: daha uzunu gece ayrica isiklandirilir (renderer YER_SUSU_BOY). */
export const lavanta = () => cicekObegi(22, 18, {
  dal: [[9, 7, 5], [13, 14, 4], [8, 3, 9], [11, 11, 7], [14, 18, 8]],
  yaprak: [[5, 5, -2], [8, 6, -1], [11, 7, 0], [14, 6, 1], [16, 5, 2]],
  tac: ['.a.', '.b.', 'ab.', '.bc', 'abc', 'bbd', '.cd', 'bc.', '.d.'],
  renk: { a: '#d6c4fa', b: '#b093ea', c: '#8a66cc', d: '#6546a3' },
});

/** Kantaron (peygamber cicegi): parlak mavi, tirtikli isinlar, morumsu goz. */
export const kantaron = () => cicekObegi(22, 17, {
  dal: [[12, 16, 9], [9, 4, 6], [11, 11, 3], [14, 18, 4]],
  yaprak: [[6, 5, -1], [9, 4, 0], [13, 5, 1], [15, 4, 1]],
  tac: [
    ['a.b', '.k.', 'b.c'],
    ['a.a.b', '.bab.', 'abkbc', '.bbc.', 'b.c.c'],
    ['a.a.b', '.aab.', 'abkbc', '.bbc.', 'b.b.c'],
    ['a.a.b', '.bab.', 'abkbc', '.bbc.', 'b.c.c'],
  ],
  renk: { a: '#b4d2ff', b: '#5f95f2', c: '#3563c4', k: '#4a2f86' },
});

/** Aycicegi (18 x 32, 3 kare): tek kalin sap, iki genis yaprak, tac yapraklari sivri. */
export function aycicegi() {
  const TAC = ['#8a5a1e', '#d1932b', '#f2c14e', '#ffe07a'], GOZ = ['#3a2519', '#5a3a27', '#8a5d3d'];
  const YAPRAK = ['..aaa..', '.abbbbd', 'abbccbd', '.dbccd.', '..ddd..'];
  const renk = { a: '#8fca6a', b: '#5a9a48', c: '#3f7a3c', d: '#2f6b35' };
  const aynala = (g) => g.map((s) => [...s].reverse().join(''));
  return seritKur(3, 18, 32, (t, ox, kare) => {
    const kay = SALLA[kare], cx = 9 + kay, cy = 8;
    golge(t, 9, 30, 6, 1.8, 70, ox);
    for (let y = 13; y < 31; y++) { const x = ox + 8 + (y < 20 ? kay : 0); t.koy(x, y, '#5a9a48'); t.koy(x + 1, y, SAP[0]); }
    t.izgara(aynala(YAPRAK), { ...renk, a: renk.b, b: renk.c }, ox + 10, 17);
    t.izgara(YAPRAK, renk, ox + 1, 21);
    const bas = new Tuval(18, 32);
    for (let y = 0; y < 17; y++) for (let x = 0; x < 18; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const uc = 5.1 + 1.6 * Math.abs(Math.cos(a * 5));                                      // on sivri tac yapragi
      if (d > uc) continue;
      if (d < 3.1) { bas.koy(x, y, GOZ[d > 2.3 ? 0 : dx + dy < -0.6 ? 2 : 1]); continue; }
      const isik = -(dx + dy) / 9 + (d > 4.6 ? 0.25 : -0.15);
      bas.koy(x, y, TAC[isik > 0.55 ? 3 : isik > -0.45 ? 2 : 1]);
    }
    bas.kontur(TAC[0]);
    t.bas(bas, ox, 0);
  });
}

// ===========================================================================
// KIYI VE BAHCE
// ===========================================================================
const KUM_GOLGE = [90, 70, 50, 90];
const KABUK = {
  // tarak: dipten yelpaze gibi acilan kabartmalar
  tarak: {
    renk: { o: '#8a5238', a: '#fbe6d2', b: '#eebd96', c: '#d3906a' },
    izgara: ['...ooo...', '.ooabaoo.', 'oabcabcbo', 'oabcabcbo', 'obabcabco', '.obabcbo.', '..obabo..', '..ooboo..', '...ooo...'],
  },
  // minare: sivri uclu sarmal kabuk
  minare: {
    renk: { o: '#6b6474', a: '#ffffff', b: '#e6e2ea', c: '#bdb6c6', p: '#e7a88f' },
    izgara: ['.......oo.', '.....ooabo', '...ooaabco', '.ooabocbo.', 'oaabboco..', 'oabppbo...', 'obppcco...', '.obbco....', '..ooo.....'],
  },
};
/** Deniz kabugu (kumda yere yatar). @param {'tarak'|'minare'} bicim */
export function kabuk(bicim) {
  const { renk, izgara } = KABUK[bicim], w = izgara[0].length, h = izgara.length, t = new Tuval(w + 1, h + 1);
  izgara.forEach((s, y) => [...s].forEach((c, x) => { if (c !== '.') t.koy(x + 1, y + 1, KUM_GOLGE); }));   // sag alta dusen golge
  t.izgara(izgara, renk);
  return t;
}

/** Suruklenmis dal (34 x 14): agarmis, iki kirik budakli. */
export function suruklenmisDal() {
  const W = 34, H = 14, R = ['#5f554a', '#94866f', '#b8a98f', '#dccfb6'], t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 17, 11.5, 15, 2.4, 60);
  for (let x = 2; x < 32; x++) {
    const y = 8 - Math.round(Math.sin(x / 9) * 1.6), kal = x < 5 || x > 28 ? 2 : 3;
    for (let j = 0; j < kal; j++) b.koy(x, y + j, hash(x >> 1, j, 96) < 0.16 ? R[1] : R[3 - j]);
  }
  for (let i = 0; i < 6; i++) { b.koy(12 + i, 6 - Math.round(i * 0.8), R[3]); b.koy(12 + i, 7 - Math.round(i * 0.8), R[1]); }
  for (let i = 0; i < 4; i++) { b.koy(23 + i, 7 - i, R[3]); b.koy(24 + i, 7 - i, R[1]); }
  b.kontur(R[0]);
  t.bas(b, 0, 0);
  return t;
}

const BAHCE_TOPRAK = ['#4a3020', '#5f3f2a', '#775034', '#8f6442', '#a87b52'];
const BAHCE_RENK = {
  a: '#1f4a2a', b: '#357a34', c: '#5a9a48', d: '#8fca6a', e: '#c4ec8e',     // yesiller, koyudan aciga
  r: '#d8432f', R: '#ff8463', h: '#ee8130', H: '#ffae5c', t: '#b8602a',     // domates, havuc / bal kabagi
};
const SEBZE = {
  lahana: ['..aaaa..', '.adcdca.', 'adedcdca', 'acdeedcb', 'adcdedcb', 'acdcdcba', '.abccba.', '..aaaa..'],
  domates: ['...aa...', '..acda..', '.acdcba.', 'acRrdcba', 'adrrcRra', 'abcdbrra', '.abRrba.', '..arra..', '...aa...'],
  havuc: ['.d..d.d.', 'd.c.c..d', '.c.bcc.c', '.bcbc.b.', '..bbbb..', '...tHt..', '...hHh..', '....t...'],
  kabak: ['....bb..', '..aabaa.', '.ahHhha.', 'ahHhthta', 'ahHhthta', 'athhthta', '.athtta.', '..aaaa..'],
};
/** Sebze sirasi: [sebze, [x, ...]]; alt satirlari karigin sirtina oturur. */
const BAHCE_SIRA = [['lahana', [3, 12, 21, 30, 38]], ['domates', [3, 12, 21, 30, 38]], ['havuc', [2, 10, 18, 26, 35]]];
/** Sebze bahcesi (48 x 32): citin icine siginan uc karik - lahana, domates, havuc ve bir bal kabagi. */
export function sebzeBahcesi() {
  const W = 48, H = 32, t = new Tuval(W, H);
  const KESIT = [4, 3, 3, 2, 2, 1, 1, 0, 0, 1];                          // karik: isikli sirttan golgeli cukura
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const kenar = Math.min(x, W - 1 - x, y, H - 1 - y);
    if (kenar < 2 && hash(x >> 1, y >> 1, 97) < (kenar ? 0.25 : 0.55)) continue;            // dagilan toprak kenari
    const v = KESIT[(y + 8) % 10] + (hash(x, y, 98) < 0.1 ? -1 : hash(x, y, 99) < 0.07 ? 1 : 0);
    t.koy(x, y, BAHCE_TOPRAK[yuvarla(v, 0, 4)]);
  }
  BAHCE_SIRA.forEach(([ad, yerler], s) => yerler.forEach((x, i) => {
    const resim = SEBZE[ad === 'havuc' && i === yerler.length - 1 ? 'kabak' : ad], dip = 10 + s * 10;
    for (let q = 1; q < 8; q++) t.koy(x + q, dip, BAHCE_TOPRAK[0]);
    t.izgara(resim, BAHCE_RENK, x, dip - resim.length);
  }));
  return t;
}

// ===========================================================================
// KATLAR ARASI GECITLER VE SELALE
// ===========================================================================
const KAYA = ['#38302e', '#5f554d', '#857a6d', '#a79c8b', '#c2b8a4', '#dcd3bf'];
const KAYA_YOSUN = ['#3f6b34', '#5a8a3f', '#7eae52'];
const YER_GOLGE = (a) => [20, 34, 24, a];

/** Yuvarlak kaya; ustunde alt kenari girintili yosun kepi. */
function kayacik(t, cx, cy, rx, ry, tohum) {
  const b = new Tuval(t.w, t.h);
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
    if (u * u + v * v > 1) continue;
    const yosunAlti = -0.42 + (hash(x, 1, tohum + 5) - 0.5) * 0.5 - (u > 0.3 ? 0.25 : 0);
    if (v < yosunAlti) { b.koy(x, y, KAYA_YOSUN[v < -0.62 && u < 0.4 ? 2 : v > yosunAlti - 0.22 ? 0 : 1]); continue; }
    b.koy(x, y, KAYA[yuvarla(3.1 - u * 1.1 - v * 1.4 - (hash(x, y, tohum) < 0.12 ? 0.7 : 0), 1, 5)]);
  }
  b.kontur(KAYA[0]);
  t.bas(b, 0, 0);
}
/** Gecidin iki yanindaki ucer kaya: [y, rx, ry] ustten alta; ortadaki biraz disarida. */
function yanKayalar(t, ic, kayalar, tohumlar) {
  tohumlar.forEach((tohum, yan) => kayalar.forEach(([y, rx, ry], i) => {
    const x = ic - (i === 1 ? 0.5 : 0);
    kayacik(t, yan ? t.w - x : x, y, rx, ry, tohum + i);
  }));
}

/** Tas merdiven: n karo genis, 5 basamak; basamak = acik ust yuz + koyu alin, taslar duzensiz. */
export function merdivenTas(n = 6) {
  const W = n * 16 + 8, H = 44, t = new Tuval(W, H), X0 = 8, X1 = W - 8;
  for (let i = 0; i < 5; i++) {
    const y0 = 5 + i * 7;
    let x = X0 - Math.floor(hash(i, 1, 41) * 8);
    for (let no = 0; x < X1; no++) {
      const w = 9 + Math.floor(hash(no, i, 42) * 8), acik = hash(no, i, 43) < 0.35 ? 3 : 4;
      for (let q = Math.max(x, X0); q < Math.min(x + w, X1); q++) for (let j = 0; j < 7; j++) {
        const derz = q === x + w - 1, ust = j < 4, yanda = q < X0 + 7 || q > X1 - 8;
        let c = KAYA[j === 0 ? 5 : ust ? acik : j === 4 ? 2 : 1];
        if (ust && j > 0 && hash(q, j + i * 9, 44) < 0.07) c = KAYA[3];
        if (derz) c = KAYA[ust ? 2 : 0];
        if (j === 6 && (q - x) % 5 === 0) c = KAYA[0];
        if (ust && hash((q >> 1) + i * 31, j >> 1, 45) < (yanda ? 0.34 : 0.02)) c = KAYA_YOSUN[j === 0 ? 2 : 1];
        t.koy(q, y0 + j, c);
      }
      x += w;
    }
  }
  for (let x = X0; x < X1; x++) t.koy(x, 39, KAYA[0]);
  for (let x = X0 - 2; x < X1 + 2; x++) for (let j = 0; j < 4; j++) if (j < 3 || x % 2) t.koy(x, 40 + j, YER_GOLGE([95, 70, 45, 30][j]));
  yanKayalar(t, 5, [[10, 5, 6], [21, 4.5, 6], [34, 5, 6.5]], [3, 9]);
  return t;
}

/** Toprak rampa: n karo genis; yolun inis yuzu, dort kutuk basamak, iki yaninda kayalar. */
export function rampa(n) {
  const W = n * 16 + 8, H = 42, t = new Tuval(W, H), X0 = 6, X1 = W - 6;
  for (let y = 2; y < H; y++) for (let x = X0; x < X1; x++) {
    if (y > H - 5 && hash(x, y, 58) < (y - H + 5) / 6) continue;                             // alti yola karisir
    const r = hash(x, y, 52), kenar = Math.min(x - X0, X1 - 1 - x);
    let c = r < 0.05 ? PAL.d1 : r > 0.95 ? PAL.d4 : y < 10 || (r > 0.55 && y < 18) ? PAL.d3 : PAL.d2;
    if (kenar < 3 && hash(x, y, 57) < 0.6) c = PAL.d1;
    t.koy(x, y, c);
  }
  for (let i = 0; i < 4; i++) kutukBasamak(t, 7 + i * 8, X0 + 3 + Math.floor(hash(i, 1, 53) * 4), X1 - 4 - Math.floor(hash(i, 2, 53) * 4), i);
  yanKayalar(t, 4.5, [[9, 4.5, 5.5], [21, 4, 5.5], [33, 4.5, 6]], [13, 19]);
  return t;
}
/** Yere yatik kutuk: ustu isikli, uclari kesik yuz, altinda topraga dusen golge. */
function kutukBasamak(t, y, x0, x1, no) {
  for (let x = x0; x <= x1; x++) {
    const l = hash(x >> 2, no, 54), uc = x === x0 || x === x1;
    [uc ? AHSAP[0] : AHSAP[l < 0.3 ? 5 : 4], AHSAP[uc ? 0 : l > 0.8 ? 2 : 3], AHSAP[uc ? 0 : 1], PAL.d0].forEach((c, j) => t.koy(x, y + j, c));
    if (hash(x, no, 55) < 0.6) t.koy(x, y + 4, PAL.d1);
  }
  for (const x of [x0 + 1, x1 - 1]) { t.koy(x, y, AHSAP[5]); t.koy(x, y + 1, AHSAP[5]); t.koy(x, y + 2, AHSAP[3]); }
}

/** Esik: arka ya da yan kenardaki aciklik; ezilmis toprak ve iki tas. dik: yan (dogu/bati) kenar icin. */
export function esik(n, { dik = false } = {}) {
  const L = n * 16 + 14, EN = dik ? 22 : 18, t = dik ? new Tuval(EN, L) : new Tuval(L, EN), pay = dik ? 2 : 0;
  for (let a = 5; a < L - 5; a++) for (let b = 3; b < 15; b++) {
    const kenar = Math.min(b - 2, 15 - b);
    if (hash(a, b, 91) < (4 - kenar) * 0.22) continue;
    const iz = (b === 6 || b === 11) && hash(a >> 2, b, 93) < 0.6;                          // iki teker izi
    const c = iz || hash(a, b, 92) < 0.08 ? PAL.d1 : PAL.d2;
    if (dik) t.koy(b + pay, a, c); else t.koy(a, b, c);
  }
  if (dik) { kayacik(t, 11, 5, 5, 4.5, 41); kayacik(t, 11, L - 5, 5, 4.5, 43); } else { kayacik(t, 5, 11, 4.5, 6, 41); kayacik(t, L - 5, 11, 4.5, 6, 43); }
  return t;
}

/**
 * Selale (n karo genis, 3 kare): yan yana dokulen su telleri. Her telin rengi sabit, uzerinde
 * asagi kayan sivri parilti var (kare basina periyodun ucte biri: dongu dikissiz). Dipte kopuk ve halkalar.
 */
export function selale(n = 6) {
  const W = n * 16 + 12, H = 50, X0 = 6, X1 = W - 6, DIP = 32, PERIYOT = 24, sutun = [];
  for (let i = 0; sutun.length < X1 - X0; i++) {
    const w = 3 + Math.floor(hash(i, 1, 61) * 3), faz = hash(i, 2, 62) * PERIYOT, boy = 9 + hash(i, 3, 63) * 7;
    for (let q = 0; q < w; q++) sutun.push({
      zemin: q === w - 1 ? PAL.w2 : q === 0 && hash(i, 4, 63) < 0.5 ? PAL.w4 : PAL.w3,
      boy: boy - Math.abs(q - (w - 2) / 2) * 4, faz: faz + Math.abs(q - (w - 2) / 2) * 2, orta: q > 0 && q < w - 2,
    });
  }
  return seritKur(3, W, H, (serit, ox, kare) => {
    const t = new Tuval(W, H);
    for (let x = X0; x < X1; x++) for (let y = 0; y < DIP; y++) {
      const { zemin, boy, faz, orta } = sutun[x - X0], d = y / DIP;
      const f = (y - (kare * PERIYOT) / 3 + faz + PERIYOT * 2) % PERIYOT;
      let c = f < boy ? (orta && f > 1 && f < boy - 2 ? PAL.w5 : PAL.w4) : zemin;
      if (y < 4) c = y === 0 ? PAL.w3 : y < 3 && hash(x >> 1, y, 64) < 0.7 ? PAL.w5 : PAL.w4;
      if (d > 0.75 && hash(x, y, 65 + kare) < (d - 0.75) * 2.4) c = PAL.w5;
      if (x === X0 || x === X1 - 1) c = PAL.w1;
      t.koy(x, y, c);
    }
    for (let i = 0; i * 5 < X1 - X0 + 6; i++) {                                             // kopuk bulutu
      const cx = X0 - 2 + i * 5 + hash(i, kare, 66) * 3, cy = DIP + 1 + hash(i, kare + 3, 67) * 3, r = 3.4 + hash(i, kare, 68) * 2;
      for (let y = -r; y <= r; y++) for (let x = -r - 1; x <= r + 1; x++) {
        const X = Math.round(cx + x);
        if ((x / (r + 1)) ** 2 + (y / r) ** 2 <= 1 && X >= X0 - 3 && X < X1 + 3) t.koy(X, Math.round(cy + y), y > r * 0.35 ? PAL.w4 : PAL.w5);
      }
    }
    for (let h = 0; h < 3; h++) for (let x = X0 - 2; x < X1 + 2; x++) {                      // uzaklasan halkalar
      if (hash((x + kare * 2) >> 2, h, 69) >= 0.62 - h * 0.17) continue;
      t.koy(x, DIP + 8 + h * 3 + Math.round(Math.sin((x + kare * 3) / (4 + h)) * 1.1), h ? PAL.w4 : PAL.w5);
    }
    yanKayalar(t, 5, [[7, 5, 5.5], [18, 4, 6], [31, 5, 6]], [23, 29]);
    serit.bas(t, ox, 0);
  });
}

// ===========================================================================
// GENIS KOPRU (dogu-bati): 9 x 5 karoluk resim, ortadaki 3 karo satiri yurunur
// ===========================================================================
const KERESTE = ['#33211a', '#553729', '#76503a', '#97694a', '#b78a60', '#d3ab7e'];
const DEMIR = ['#3a3642', '#6c6878', '#8e8a9c'];
/** Kopru olculeri (px): tahta y 16..63 (3 karo); on parca resmin ON_UST satirindan baslar, ayagi arkayla ayni. */
export const KOPRU = { W: 144, H: 80, tahta: [16, 64], ON_UST: 46 };
/** Hafif kemer: x sutununda tahtanin ve korkulugun yukari kaymasi (0..3 px). */
const kemer = (x) => Math.round(Math.sin((x / KOPRU.W) * Math.PI) * 3);
const DIREK_X = Array.from({ length: 6 }, (_, i) => 2 + i * 27);

function korkuluk(t, y0) {
  for (const [dy, kal] of [[4, 3], [10, 2]]) for (let x = 3; x < KOPRU.W - 3; x++) {        // iki kiris
    const y = y0 + dy - kemer(x);
    t.koy(x, y - 1, KERESTE[0]);
    for (let j = 0; j < kal; j++) t.koy(x, y + j, KERESTE[j === 0 ? 5 : hash(x >> 2, dy, 91) < 0.2 ? 2 : 3]);
    t.koy(x, y + kal, KERESTE[0]);
  }
  for (const x of DIREK_X) {
    const ust = y0 - kemer(x + 2), alt = y0 + 17 - Math.round(kemer(x + 2) / 2);
    for (let y = ust; y <= alt; y++) for (let q = 0; q < 5; q++) t.koy(x + q, y, KERESTE[q === 0 || q === 4 || y === ust || y === alt ? 0 : y === ust + 1 ? 5 : 5 - q]);
  }
}
/** Tahta + arka korkuluk + suya dusen golge (zemin katmani; ustunde yurunur). */
export function kopruGenisArka() {
  const { W, H, tahta: [T0, T1] } = KOPRU, t = new Tuval(W, H);
  for (let x = 20; x < W - 20; x++) for (let y = T1; y < H; y++) if ((y < H - 4 && x > 23 && x < W - 24) || (x + y) % 2) t.koy(x, y, [16, 40, 70, y < H - 7 ? 120 : 75]);
  let x = 0;
  for (let no = 0; x < W; no++) {                                                           // kuzey-guney uzanan kalaslar
    let w = 5 + Math.floor(hash(no, 1, 92) * 3); if (W - x - w < 4) w = W - x;
    const koyu = hash(no, 2, 92) < 0.3;
    for (let q = x; q < x + w; q++) {
      const y0 = T0 - kemer(q), y1 = T1 - kemer(q);
      for (let y = y0; y < y1; y++) {
        let c = KERESTE[q === x + w - 1 ? 1 : q === x ? (koyu ? 4 : 5) : koyu ? 3 : 4];
        if (q > x && q < x + w - 1 && hash(q, y >> 2, 93 + no) < 0.08) c = KERESTE[koyu ? 2 : 3];
        if (y < y0 + 4 && y > y0) c = KERESTE[2];                                          // korkulugun golgesi
        if (y === y0 + 6 && q === x + 2) c = DEMIR[0];                    // civi
        if (y === y0 || q === 0 || q === W - 1) c = KERESTE[0];
        t.koy(q, y, c);
      }
      [0, 3, 2, 2, 0].forEach((c, j) => t.koy(q, y1 + j, KERESTE[q === 0 || q === W - 1 ? 0 : c]));   // on alin kirisi
    }
    x += w;
  }
  korkuluk(t, 3);
  return t;
}
/** On korkuluk ve suya inen iki ayak (siralanir; ustundeki oyuncu arkasinda kalir). */
export function kopruGenisOn() {
  const { W, H, ON_UST } = KOPRU, t = new Tuval(W, H - ON_UST);
  for (const x of [DIREK_X[1] - 1, DIREK_X[4] - 1]) for (let y = 18; y < t.h; y++) {
    for (let q = 0; q < 7; q++) t.koy(x + q, y, KERESTE[q === 0 || q === 6 ? 0 : q < 3 ? 3 : q < 5 ? 2 : 1]);
    if (y >= t.h - 2) for (let q = -2; q < 9; q++) if (hash(q, y, 94) < 0.7 && (q < 0 || q > 6 || y === t.h - 1)) t.koy(x + q, y, y === t.h - 1 ? PAL.w5 : PAL.w4);
  }
  korkuluk(t, 6);
  return t;
}
/** Kopru basi tasi (14 x 18): dort koseye; yontulmus dikme, ustunde yosun. */
export function kopruBasi() {
  const t = new Tuval(14, 18), b = new Tuval(14, 18);
  golge(t, 7, 15.5, 6.8, 2.4, 85);
  for (let y = 2; y < 16; y++) for (let x = 2; x < 12; x++) {
    const baslik = y < 6; if (!baslik && (x < 3 || x > 10)) continue;
    if ((y === 2 && (x === 2 || x === 11))) continue;
    let v = x < 5 ? 4 : x < 9 ? 3 : 2;
    if (y === 2) v = 5; else if (y === 5) v -= 1; else if (y === 6) v = 1; else if (y > 13) v -= 1;
    if (y > 6 && hash(x, y, 95) < 0.12) v -= 1;
    b.koy(x, y, KAYA[Math.max(1, v)]);
  }
  for (const [x, y, c] of [[3, 2, 2], [4, 2, 2], [5, 2, 1], [6, 2, 2], [3, 3, 1], [4, 3, 0], [8, 2, 1], [3, 12, 1], [3, 13, 0], [4, 13, 1]]) b.koy(x, y, KAYA_YOSUN[c]);
  b.kontur(KAYA[0]);
  t.bas(b, 0, 0);
  return t;
}

// ===========================================================================
// TAHTA SUR
// ===========================================================================
const IP = ['#8a744a', '#c9ad74', '#e6d09a'];
/** SAZ: kulenin sazdan catisi. Bu renkler kulede baska yerde kullanilmaz (yuzey maskesi renkten okur). */
export const SAZ = ['#4a3517', '#8a6a2c', '#ad8a3c', '#cdaa55', '#e6cc7c'];

/** Sivri uclu kazik: sol yani isikli yuvarlak kutuk, dibi koyu, tek tuk budak. no: kazigin kimligi. */
function kazik(t, x, ust, alt, w, no) {
  const b = new Tuval(t.w, t.h), ton = hash(no, 1, 71) * 0.8 - 0.4, sivri = w / 2 + 1;
  for (let y = ust; y <= alt; y++) {
    const d = y - ust, g = d < sivri ? Math.min(w, 2 + d * 1.6) : w, x0 = x + (w - g) / 2;
    for (let q = Math.ceil(x0); q < x0 + g; q++) {
      let v = 4.1 - ((q + 0.5 - x) / w) * 2.7 + ton + (d < sivri ? 0.9 : 0) - (y > alt - 4 ? 0.8 : 0);
      if (hash(q, y >> 2, 72 + no) < 0.13) v -= 0.9;
      b.koy(q, y, KERESTE[yuvarla(v, 1, 5)]);
    }
  }
  if (hash(no, 3, 73) < 0.4) {
    const y = ust + 12 + Math.floor(hash(no, 4, 73) * 12);
    [[3, 0, 1], [4, 0, 1], [3, 1, 0], [4, 1, 2]].forEach(([a, c, r]) => b.koy(x + a, y + c, KERESTE[r]));
  }
  b.kontur(KERESTE[0]);
  t.bas(b, 0, 0);
}
/** Yatay baglama kirisi (5 satir, konturuyla). */
const kiris = (t, x0, x1, y) => { for (let x = x0; x < x1; x++) [0, 4, 3, 2, 0].forEach((c, j) => t.koy(x, y - 1 + j, KERESTE[c])); };

/** Yatay sur (32 x 48): dort kazik, iki kiris, ip baglari. Yan yana dikissiz; no: cesit. */
export function surYatay(no) {
  const W = 32, H = 48, t = new Tuval(W, H), s = new Tuval(W + 16, H);
  for (let x = 0; x < W; x++) { t.koy(x, 45, YER_GOLGE(90)); t.koy(x, 46, YER_GOLGE(60)); if (x % 2) t.koy(x, 47, YER_GOLGE(45)); }
  // iki yandan birer kazik fazla cizilir (s, 8 px pay): kenardaki kontur komsu parcayla ayni cikar
  for (let i = -1; i < 5; i++) { const k = (i + 4) % 4; kazik(s, 8 + i * 8, 3 + Math.floor(hash(k, no, 74) * 4), 44, 8, k + no * 4); }
  for (const y of [16, 33]) {
    kiris(s, 0, s.w, y);
    for (const x of [11, 27]) for (let j = -1; j < 4; j++) { s.koy(x, y + j, IP[j === 0 ? 2 : 1]); s.koy(x + 1, y + j, IP[0]); s.koy(x + 2, y + j, IP[j === 0 ? 2 : 1]); }
  }
  t.bas(s, 0, 0, { kaynak: [8, 0, W, H] });
  return t;
}
/** Dikey sur (16 x 48): kazik baslari ustten. 16 px arayla ust uste konur, guneydeki kuzeydekinin govdesini orter. */
export function surDikey(no) {
  const t = new Tuval(16, 48);
  for (let y = 34; y < 48; y++) for (let x = 13; x < 16; x++) if ((x + y) % 2) t.koy(x, y, YER_GOLGE(70));
  kazik(t, 2, 15 + (no === 1 ? 1 : 0), 46, 11, 40 + no);
  kazik(t, 2, 23 + (no === 2 ? 1 : 0), 47, 11, 50 + no);
  return t;
}

/** Nobet kulesi (52 x 96): kazik govde, korkuluklu nobet yeri, sazdan sivri cati. */
export function surKule() {
  const W = 52, H = 96, t = new Tuval(W, H), g = new Tuval(W, H);
  golge(t, 26, 91.5, 22, 4.6);
  for (let i = 0; i < 5; i++) kazik(g, 6 + i * 8, 48, 90, 8, 30 + i);
  kiris(g, 5, 47, 60); kiris(g, 5, 47, 78);
  const oda = new Tuval(W, H);                                                              // nobet yeri: karanlik ic, uc direk, korkuluk
  for (let y = 26; y < 44; y++) for (let x = 6; x < 46; x++) oda.koy(x, y, y < 32 ? '#1f1714' : '#2c201b');
  for (const x of [5, 24, 43]) for (let y = 26; y < 44; y++) for (let q = 0; q < 4; q++) oda.koy(x + q, y, KERESTE[[4, 3, 3, 1][q]]);
  for (let x = 9; x < 44; x += 5) for (let y = 39; y < 44; y++) { oda.koy(x, y, KERESTE[3]); oda.koy(x + 1, y, KERESTE[1]); }
  for (let x = 5; x < 47; x++) [5, 3, 1].forEach((c, j) => oda.koy(x, 36 + j, KERESTE[c]));
  oda.kontur(KERESTE[0]);
  const doseme = new Tuval(W, H);                                                           // disa tasan doseme
  for (let y = 44; y < 54; y++) for (let x = 3; x < 49; x++) doseme.koy(x, y, KERESTE[y === 44 ? 5 : y < 47 ? 4 : (x - 3) % 9 === 0 ? 1 : y > 51 ? 2 : 3]);
  doseme.kontur(KERESTE[0]);
  const cati = new Tuval(W, H);
  for (let y = 5; y < 28; y++) {
    const yari = 1.5 + (y - 5) * 1.02, sira = Math.floor((y - 5) / 5), r = (y - 5) % 5;
    for (let x = Math.ceil(26 - yari); x < 26 + yari; x++) {
      let v = 3 - ((x + 0.5 - 26) / yari) * 1.6 - (r === 4 ? 1.4 : 0) + (r === 0 ? 0.5 : 0);
      if ((x + sira * 3) % 6 === 0) v -= 0.9;
      cati.koy(x, y, SAZ[yuvarla(v, 1, 4)]);
    }
  }
  cati.kontur(SAZ[0]);
  for (const k of [doseme, oda, cati, g]) if (k !== g) g.bas(k, 0, 0);
  t.bas(g, 0, 0);
  return t;
}

/** Kapi olculeri (px): butun kapi 128 x 84; direkler kapi ortasindan +-DIREK uzakta (sagdaki aynali). */
export const KAPI = { W: 128, H: 84, DIREK: 49 };
/* Direk aynalanarak da kullanilir: isik ortaya yakin, iki yan koyu - aynali direkte isik ters durmaz. */
const DIREK_TON = [2, 3, 4, 4, 5, 5, 4, 4, 4, 4, 3, 3, 2, 2];
/** Kapinin bir diregi ve ona dayali acik kanat (46 x 84). Ayagi diregin ortasi; sagdaki direk aynali konur. */
export function surDirek() {
  const W = 46, H = KAPI.H, t = new Tuval(W, H), x0 = 16;
  golge(t, 24, 80, 14, 3.9);
  const kanat = new Tuval(W, H);
  for (let q = 0; q < 16; q++) {
    const ust = 36 + Math.round(q * 0.35), alt = 77 - (q >> 3);
    for (let y = ust; y <= alt; y++) {
      let c = KERESTE[y === ust ? 4 : q % 5 === 4 ? 1 : hash(q, y >> 2, 81) < 0.15 ? 2 : 3];
      if (y === 44 || y === 45 || y === 66 || y === 67) c = DEMIR[y % 2 ? 0 : 1];
      kanat.koy(29 + q, y, c);
    }
  }
  kanat.kontur(KERESTE[0]);
  const direk = new Tuval(W, H);
  for (let y = 12; y < 80; y++) DIREK_TON.forEach((ton, q) => {
    let v = ton + (y < 15 ? 0.8 : 0) - (y > 75 ? 1 : 0) - (hash(q, y >> 2, 89) < 0.13 ? 1 : 0);
    if (y === 28 || y === 58) direk.koy(x0 + q, y, DEMIR[q > 2 && q < 8 ? 2 : 1]);
    else if (y === 29 || y === 59) direk.koy(x0 + q, y, DEMIR[0]);
    else direk.koy(x0 + q, y, KERESTE[yuvarla(v, 1, 5)]);
  });
  direk.kontur(KERESTE[0]);
  t.bas(kanat, 0, 0);
  t.bas(direk, 0, 0);
  return t;
}
/** Cigdem armasi (levhanin ortasi). */
const ARMA = ['..a...a..', '.aba.aba.', '.abbabbc.', '.bbbabcc.', '.bbbobcc.', '..bbobc..', '...bcc...', '....y....', '.y..y..y.', '.Yy.y.yY.', '..YyyyY..'];
const ARMA_RENK = { a: '#d6c4fa', b: '#9d7fdb', c: '#5d4a86', o: '#f2b23f', y: '#3f7a3c', Y: '#5a8a3f' };
/** Kapinin ust kirisi ve armali levha (128 x 84): altindan gecilir, direkler ayri nesne. */
export function surKapi() {
  const { W, H } = KAPI, t = new Tuval(W, H);
  const k = new Tuval(W, H);
  for (let y = 16; y < 27; y++) for (let x = 1; x < W - 1; x++) {
    let c = y === 16 ? 5 : y < 19 ? 4 : y > 24 ? 1 : hash(x >> 2, y, 83) < 0.14 ? 2 : 3;
    if (x < 3 || x > W - 4) c = y > 24 ? 2 : 4;                                             // kesik uclar
    k.koy(x, y, KERESTE[c]);
  }
  k.kontur(KERESTE[0]);
  const l = new Tuval(W, H);
  for (let y = 21; y < 39; y++) for (let x = 42; x < 86; x++) l.koy(x, y, KERESTE[y === 21 ? 5 : (y - 21) % 6 === 5 ? 2 : 4]);
  l.kontur(KERESTE[0]);
  for (const x of [48, 79]) for (let y = 15; y < 22; y++) { l.koy(x, y, IP[y % 2 ? 2 : 0]); l.koy(x + 1, y, IP[1]); }
  for (const x of [45, 82]) for (const y of [24, 35]) l.koy(x, y, DEMIR[0]);
  l.izgara(ARMA, ARMA_RENK, 60, 24);
  t.bas(k, 0, 0);
  t.bas(l, 0, 0);
  return t;
}
