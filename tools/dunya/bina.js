/**
 * tools/dunya/bina.js
 * ---------------------------------------------------------------------------
 * KASABA BINALARI - her bina tek parca buyuk cizim (taslaktaki kulube gibi). Tarz
 * ve palet kaynagi nesne.js kulube(): kiremit sirali cati (sol-ust isik), siva +
 * kiris, temel tasi, sicak isikli pencere, kemerli kapi, baca; 1 px INK kontur.
 *
 * bina(tarif) -> { tuval, kapiX, kapiY, baca, taban, derinlik }
 *   tarif
 *     gen, yuk        resim olcusu (px)
 *     duvar           'ahsap' | 'tas' | 'siva'; duvarRenk = paletin adi (istege bagli)
 *     cati            CATI_PALET adi (renk + doku: kiremit, kayrak, sindira, saman)
 *     kat             1 | 2; 2 katta ust kat `ustDuvar` malzemesinden, kat kirisi `katY`'de
 *     kapi            { x: orta, gen, tur: 'tek'|'camli'|'cift'|'ahir', renk: KAPI_PALET adi }
 *     pencereler      [[x, y, tur?], ...] (x, y = pencere ortasi; tur PENCERE tablosu)
 *     ekler           ['ad', 'ad:arg:arg', ...] binanin karakteri (EKLER tablosu)
 *     istege bagli    duvarX [X0, X1], duvarUst, catiUst, sacak, mahya, zemin,
 *                     baca [x, y, tur, boy?], dikey (ahsap: dikey tahta), ustDuvar (2. kat)
 *   kapiX, kapiY      resmin sol-ustune gore kapi esiginin alt-ortasi (oyuncu buraya yurur)
 *   baca              [x, y] bacanin ust-ortasi (3. alt parcanin dumani) ya da null
 *   taban             ayak noktasina (resmin alt-ortasi) gore duvar ayak izi "dx,dy,w,h";
 *                     kapi esigi satirinda biter, esigin onundeki yer yurunur kalir
 *   derinlik          resmin alt kenarindan duvar tabanina (kulube 8)
 *
 * Olcu kurallari (kulubeden): duvar tabani Y1 = yuk - 8; kapi 12 px eninde 22 px boyunda
 * (karakter 20 px); pencere ortasi omuz hizasi Y1 - 26; cati duvarin ust iki satirini
 * ortur, alttaki satir sacak golgesi; cati kenarinin son 8 satiri dik (kulube sacagi).
 *
 * Yuzey maskesi renkle calisir (maske.js): CATI_UST (butun cati paletleri) TOP,
 * BINA_ISIK (pencere cami + ocak alevi) EMIT. Bu renkler binalarda baska yerde KULLANILMAZ.
 *
 * Ayrica yeni susler: bariyer ("Yol kapali" engeli) ve citDik (dikey cit parcasi).
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash } from './firca.js';
import * as N from './nesne.js';
import { golgesiz, TENTE, OCAK_ISIK, DEMIR, ALTIN, MALLAR } from './kaynak.js';

const { INK, AHSAP, TAS, KESIK, CATI, KULUBE_PALET } = N;
const { SIVA, KIRIS, TAS: TEMEL } = KULUBE_PALET;        // kulubenin siva, kiris ve temel tasi

// ---------------------------------------------------------------------------
// PALETLER
// ---------------------------------------------------------------------------
/** Pencere cami (kulubeyle ayni): acik ust, sicak alt. Gece kendiliginden yanar (EMIT). */
export const CAM = ['#fff4c8', '#f6d06a'];
const TOKMAK = ['#f2cf62', '#a8812c'];
const YER_GOLGE = [20, 36, 22, 80];
const CICEK = ['#8f6fc9', '#e9a93f', '#b9a0ec', '#d0524a', '#f08a7a', '#f4f0e4'];
const YAPRAK = ['#2f5a30', '#4f8c3f', '#74b65a'];

/** Cati paletleri: [sacak golgesi, sira alti, sag yari, sol yari, parlak] + doku. */
export const CATI_PALET = {
  kirmizi: { renk: CATI, doku: 'kiremit' },
  pas: { renk: ['#5a2a18', '#7a3a20', '#a0522c', '#c06c3a', '#dc9258'], doku: 'kiremit' },
  hardal: { renk: ['#5a3416', '#7c4a1c', '#a46626', '#c98634', '#e6ab52'], doku: 'kiremit' },
  mor: { renk: ['#3a2036', '#52304c', '#6c4264', '#88587e', '#a8789c'], doku: 'kiremit' },
  mavi: { renk: ['#262a44', '#363d5e', '#4a5680', '#62719e', '#8796c0'], doku: 'kayrak' },
  kursun: { renk: ['#1d2230', '#2a3142', '#3b4458', '#4f5a72', '#6b7890'], doku: 'kayrak' },
  turkuaz: { renk: ['#163a3c', '#1f5152', '#2b6a68', '#3c8680', '#5ea89c'], doku: 'kayrak' },
  yesil: { renk: ['#1f3a2a', '#2c4f37', '#3d6846', '#538456', '#74a86a'], doku: 'sindira' },
  kahve: { renk: ['#3a2418', '#553524', '#6f4630', '#8a5a3c', '#a8744e'], doku: 'sindira' },
  saman: { renk: ['#5e4320', '#7f5d2c', '#a37b3a', '#c49b4e', '#e0bd6c'], doku: 'saman' },
};
/** Yuzey maskesi: butun cati renkleri TOP, cam ve ocak alevi EMIT. */
export const CATI_UST = Object.values(CATI_PALET).flatMap((p) => p.renk);
export const BINA_ISIK = [...CAM, ...OCAK_ISIK];

const SIVA_PALET = {
  krem: SIVA,
  beyaz: ['#c8c2b8', '#e4e0d8', '#f5f2ec'],
  seftali: ['#d2a283', '#e6bd9e', '#f3d5bd'],
  sari: ['#d3b46e', '#e6cd8e', '#f3e2ae'],
  gok: ['#a3b3c0', '#c0cfda', '#dae5ec'],
};
const TAS_PALET = {
  acik: TAS,
  koyu: ['#2a2830', '#3c3944', '#524e5a', '#686470', '#827e8a', '#9c98a4'],
};
const AHSAP_PALET = {
  dogal: AHSAP,
  eski: ['#2e2a28', '#45403b', '#5f5850', '#7a7166', '#968b7c', '#b0a594'],
};
/** Kapi ve kepenk boyalari: [kontur, koyu, orta, acik]. */
const KAPI_PALET = {
  ahsap: KIRIS,
  koyu: ['#2a1c14', '#3e2a1e', '#56392a', '#6e4a36'],
  yesil: ['#1d3626', '#2d5238', '#3f6e4a', '#58905e'],
  mavi: ['#1c2a44', '#2a3f64', '#3a5786', '#5274a6'],
  kirmizi: ['#461a1a', '#6a2824', '#8e382e', '#b0503c'],
};
const TUGLA = ['#5e2e26', '#82402f', '#a2553e', '#bd7457'];
const BAYRAK = ['#2e1a4e', '#4a2f80', '#6a4cae', '#9a82d8'];          // kasabanin cigdem moru
const KASAP_ET = ['#7a2e2a', '#a8463c', '#c8665a', '#e8a090', '#f4ecdc'];
export const CUVAL = ['#6a5638', '#8c7650', '#ab966c', '#c8b48a'];
const BEZ_YESIL = ['#264c32', '#3a7048', '#5c9a66'];

// ---------------------------------------------------------------------------
// YARDIMCILAR
// ---------------------------------------------------------------------------
const satir = (b, y, x0, x1, renk) => { for (let x = x0; x <= x1; x++) b.koy(x, y, typeof renk === 'function' ? renk(x, x - x0) : renk); };
const dikdortgen = (b, x0, y0, x1, y1, renk) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.koy(x, y, typeof renk === 'function' ? renk(x, y, x - x0, y - y0) : renk);
};
const elipsIc = (x, y, cx, cy, rx, ry) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
/** Konturlu parca: ciz(b) bos tuvale boyar, INK kontur eklenir, t'ye basilir. */
function parca(t, ciz, kontur = INK) { const b = new Tuval(t.w, t.h); ciz(b); b.kontur(kontur); t.bas(b, 0, 0); return b; }
/** Cizgi (Bresenham benzeri): her noktaya renk(i, n). */
function cizgi(b, x0, y0, x1, y1, renk) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) b.koy(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), typeof renk === 'function' ? renk(i, n) : renk);
}
const camMi = (p) => p && CAM_KUME.has(`${p[0]},${p[1]},${p[2]}`);
const CAM_KUME = new Set(BINA_ISIK.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')));
/** Gölge: opak (cam disi) piksellerin ustune yari saydam koyu. */
function golgele(t, x0, y0, x1, y1, a = 70) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = t.al(x, y); if (p && p[3] >= 128 && !camMi(p)) t.koy(x, y, [40, 22, 26, a]); }
}

// ---------------------------------------------------------------------------
// GEOMETRI
// ---------------------------------------------------------------------------
function geometri(tr) {
  const W = tr.gen, H = tr.yuk, Y1 = H - (tr.zemin ?? 8);
  const [X0, X1] = tr.duvarX ?? [12, W - 12];
  const Y0 = tr.duvarUst ?? Y1 - (tr.kat === 2 ? 64 : 40);
  const catiAlt = Y0 + 1, catiUst = tr.catiUst ?? catiAlt - 35;
  const cx = (X0 + X1) / 2;
  const hwMax = tr.sacak != null ? (X1 - X0) / 2 + tr.sacak : W / 2 - 2;
  const hwUst = tr.mahya ?? hwMax - 26;
  const k = tr.kapi, kGen = k.gen ?? 12, kBoy = k.boy ?? (k.tur === 'ahir' ? kGen : kGen + 10);
  const g = {
    W, H, X0, X1, Y0, Y1, cx, catiUst, catiAlt, hwMax, hwUst,
    egim: (hwMax - hwUst) / Math.max(1, catiAlt - catiUst - 7),     // son 8 satir dik sacak (kulube)
    katY: tr.kat === 2 ? (tr.katY ?? Y0 + 30) : null,
    kapi: { ...k, gen: kGen, boy: kBoy, KX: k.x - kGen / 2, KY: Y1 - kBoy },
    kapiX: k.x, kapiY: Y1 + 2,
    tabanX: [X0 - 2, X1 + 2], tabanUst: Y0 + Math.round((Y1 - Y0) * 0.35),
    baca: tr.baca ? [tr.baca[0], tr.baca[1]] : null,
  };
  g.catiX = (y) => {
    const hw = Math.min(g.hwMax, g.hwUst + (y - catiUst) * g.egim);
    return [Math.max(1, Math.round(cx - hw)), Math.min(W - 2, Math.round(cx + hw) - 1)];
  };
  return g;
}
/** Bir pencere turunun yari genisligi (kiris direklerinin yerini secmek icin). */
const PENCERE_YARI = { kutu: 8, kepenk: 13, kucuk: 6, kemer: 8, mazgal: 3, yuvarlak: 6, balkonKapi: 8 };
const pencereYari = (tur) => (tur?.startsWith('vitrin') ? 17 : PENCERE_YARI[tur || 'kutu'] ?? 8);

// ---------------------------------------------------------------------------
// DUVARLAR
// ---------------------------------------------------------------------------
/** Siva (kulube): duz siva, benekler, sag 5 px golgede. y1, x1 dahil degil. */
function siva(b, x0, y0, x1, y1, S) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const golge = x > x1 - 6 || (x === x1 - 6 && y % 2);
    b.koy(x, y, golge ? S[0] : hash(x, y, 4) < 0.07 ? S[0] : hash(x, y, 5) < 0.04 ? S[2] : S[1]);
  }
}
/** Temel tasi (kulube): 6 satir kucuk taslar, ust sira acik. */
function temel(b, x0, x1, y0, y1) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const tasX = (x + ((y - y0) >> 1) % 2 * 3) % 6, tasY = (y - y0) % 3;
    b.koy(x, y, tasX === 0 || tasY === 2 ? TEMEL[0] : y === y0 ? TEMEL[3] : tasX === 1 ? TEMEL[2] : TEMEL[1]);
  }
}
/** Yatay tahta (bindirme): 4 satirlik tahtalar, uc eklemleri kaydirmali, sag kenar golgede. */
function ahsapYatay(b, x0, y0, x1, y1, A) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const r = y - y0, j = r % 4, sira = r >> 2, ek = (x + sira * 13) % 23 === 0;
    let i = j === 3 ? 2 : j === 0 ? 5 : 4;
    if (ek && j !== 3) i = 2;
    else if ((j === 1 || j === 2) && hash(x >> 1, y, 9) < 0.08) i = 3;
    if (x > x1 - 6 || (x === x1 - 6 && y % 2)) i = Math.max(1, i - 1);
    b.koy(x, y, A[i]);
  }
  for (let y = y0; y < y1; y++) { b.koy(x0, y, A[3]); b.koy(x0 + 1, y, A[4]); b.koy(x1 - 2, y, A[2]); b.koy(x1 - 1, y, A[1]); }
}
/** Dikey tahta ve citalar (atolye): 6 px tahta, 2 px cita, damar benekleri. */
function ahsapDikey(b, x0, y0, x1, y1, A) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = (x - x0) % 7;
    let i = k === 0 ? 4 : k === 1 ? 3 : k === 2 ? 1 : hash(x, y >> 2, 19) < 0.1 ? 2 : k === 3 ? 3 : 2;
    if (k > 2 && hash(x, y, 21) < 0.04) i = 1;
    if (x > x1 - 6) i = Math.max(1, i - 1);
    b.koy(x, y, A[i]);
  }
}
/** Kesme tas: 6 satirlik siralar, kaydirmali derzler, sol-ust kenar parlak, sag kenar golgede. */
function tasDuvar(b, x0, y0, x1, y1, T, ince = false) {
  const sb = ince ? 5 : 6, bw = ince ? 8 : 11;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const r = Math.floor((y - y0) / sb), j = (y - y0) % sb, u = x - x0 + ((r * 5) % bw), blok = Math.floor(u / bw), bj = u % bw;
    let i;
    if (j === sb - 1 || bj === 0) i = 1;
    else if (j === 0 || bj === 1) i = 4;
    else if (j === sb - 2) i = 2;
    else i = hash(blok, r, 33) < 0.25 ? 2 : 3;
    if (i > 1 && (x > x1 - 6 || (x === x1 - 6 && y % 2))) i -= 1;
    b.koy(x, y, T[i]);
  }
}

function duvarlar(b, g, tr) {
  const { X0, X1, Y0, Y1 } = g;
  const kat2 = tr.kat === 2, altY = kat2 ? g.katY + 2 : Y0;
  const malzeme = (tur, x0, y0, x1, y1, renk) => {
    if (tur === 'siva') siva(b, x0, y0, x1, y1, SIVA_PALET[renk || 'krem']);
    else if (tur === 'ahsap') (tr.dikey ? ahsapDikey : ahsapYatay)(b, x0, y0, x1, y1, AHSAP_PALET[renk || 'dogal']);
    else tasDuvar(b, x0, y0, x1, y1, TAS_PALET[renk || 'acik'], renk === 'koyu');
  };
  // alt kat (ya da tek kat): tasin temeli kendisi, siva/ahsapta 6 satir temel tasi
  const tasMi = tr.duvar === 'tas';
  malzeme(tr.duvar, X0, altY, X1, tasMi ? Y1 : Y1 - 6, tr.duvarRenk);
  if (!tasMi) temel(b, X0, X1, Y1 - 6, Y1);
  else for (let x = X0; x < X1; x++) { b.koy(x, Y1 - 3, TAS_PALET[tr.duvarRenk || 'acik'][3]); b.koy(x, Y1 - 2, TAS_PALET[tr.duvarRenk || 'acik'][2]); b.koy(x, Y1 - 1, TAS_PALET[tr.duvarRenk || 'acik'][1]); }
  // ust kat: 2 px tasan (cikma), kat kirisi ve altinda golge
  if (kat2) {
    malzeme(tr.ustDuvar || 'siva', X0 - 2, Y0, X1 + 2, g.katY, tr.ustRenk);
    for (let x = X0 - 2; x < X1 + 2; x++) { b.koy(x, g.katY, KIRIS[2]); b.koy(x, g.katY + 1, KIRIS[1]); }
    for (let x = X0; x < X1; x++) b.koy(x, g.katY + 2, (x % 2) ? KIRIS[0] : TAS[1]);
  }
  // kirisler (siva): ust kiris, temel kirisi, direkler kapi/pencere aralarinda
  const kirisli = (tur, x0, x1, y0, y1, ustKiris) => {
    if (tur !== 'siva') return;
    if (ustKiris) for (let x = x0; x < x1; x++) { b.koy(x, y0, KIRIS[1]); b.koy(x, y0 + 1, KIRIS[2]); }
    if (y1 === Y1 - 6) for (let x = x0; x < x1; x++) b.koy(x, y1 - 1, KIRIS[1]);
    const acik = [[g.kapi.KX - 1, g.kapi.KX + g.kapi.gen], ...(tr.pencereler || []).filter(([, py]) => py > y0 && py < y1)
      .map(([px, , tur2]) => [px - pencereYari(tur2), px + pencereYari(tur2) - 1])].sort((a, c) => a[0] - c[0]);
    const direkler = [x0];
    for (let i = 0; i + 1 < acik.length; i++) { const a = acik[i][1], c = acik[i + 1][0]; if (c - a >= 5) direkler.push(Math.round((a + c) / 2) - 1); }
    direkler.push(x1 - 1);
    const son = y1 === Y1 - 6 ? y1 - 1 : y1;
    direkler.forEach((px) => { for (let y = y0; y < son; y++) { b.koy(px, y, px === x1 - 1 ? KIRIS[0] : KIRIS[1]); if (px !== x1 - 1) b.koy(px + 1, y, KIRIS[2]); } });
    // pencere/kapi icermeyen genis panolarda capraz destek (ust kat)
    if (!ustKiris) return;
    for (let i = 0; i + 1 < direkler.length; i++) {
      const a = direkler[i] + 2, c = direkler[i + 1] - 1;
      if (c - a < 8 || acik.some(([p, q]) => q >= a && p <= c)) continue;
      cizgi(b, a, y1 - 1, c, y0 + 2, KIRIS[1]); cizgi(b, a, y1 - 2, c - 1, y0 + 2, KIRIS[2]);
    }
  };
  if (kat2) { kirisli(tr.ustDuvar || 'siva', X0 - 2, X1 + 2, Y0, g.katY, true); kirisli(tr.duvar, X0, X1, altY, Y1 - 6, false); }
  else kirisli(tr.duvar, X0, X1, Y0, Y1 - 6, true);
  if (!kat2 && tr.duvar !== 'siva') for (let x = X0; x < X1; x++) { b.koy(x, Y0, KIRIS[1]); b.koy(x, Y0 + 1, KIRIS[2]); }
}

// ---------------------------------------------------------------------------
// CATI: kiremit (kulube), kayrak, sindira (ahsap pul), saman
// ---------------------------------------------------------------------------
/** Ahsap pul sirasinin x'teki pulu: [baslangic x, en, pul no]. Enler sira basina 3-6 px, belirli. */
const PUL = new Map();
function pulBul(sira, x) {
  if (!PUL.has(sira)) {
    const sinir = []; let px = -8 - (sira % 3) * 2, k = 0;
    while (px < 400) { const w = 3 + Math.floor(hash(k, sira, 45) * 4); sinir.push([px, w, k]); px += w; k++; }
    PUL.set(sira, sinir);
  }
  return PUL.get(sira).find(([a, w]) => x >= a && x < a + w);
}
function catiRengi(doku, P, x, y, g) {
  const r = y - g.catiUst, sol = x < g.cx;
  if (doku === 'kiremit') {
    const sira = r >> 2, ofs = sira % 2 ? 3 : 0, alt = r % 4 === 3, dikis = (x + ofs) % 6 === 0;
    let c = alt ? P[1] : dikis ? P[2] : sol ? P[3] : P[2];
    if (!alt && r % 4 === 0 && !dikis && x < g.cx + 6) c = P[4];
    return c;
  }
  if (doku === 'kayrak') {
    const sira = Math.floor(r / 3), j = r % 3, u = x + (sira % 2) * 3, dikis = u % 6 === 0, pul = Math.floor(u / 6);
    if (j === 2 || dikis) return P[1];
    if (hash(pul, sira, 32) < 0.16) return sol ? P[2] : P[1];
    if (j === 0 && sol && hash(pul, sira, 31) < 0.55) return P[4];
    return sol ? P[3] : P[2];
  }
  if (doku === 'sindira') {
    // ahsap pul: her sirada 3-6 px degisken enli pullar; pulun sol kenari parlak, araliklar koyu,
    // her pulun kendi tonu, bazi pullar bir satir asagi sarkar (puruzlu sira alti)
    const sira = r >> 2, j = r & 3, [a, w, pul] = pulBul(sira, x);
    const sarkik = hash(pul, sira, 42) < 0.3;
    if (x === a) return P[1];
    if (j === 3 && !sarkik) return P[1];
    let ton = (sol ? 3 : 2) + (hash(pul, sira, 43) < 0.22 ? -1 : 0);
    if (x === a + 1 && w > 3) ton += 1;
    if (j === 0 && sol) ton += 1;
    if (j === 3) ton -= 1;
    return P[Math.max(1, Math.min(4, ton))];
  }
  // saman: dikey lif seritleri, 7 satirlik katlar, katin alti puruzlu golge
  const kat = Math.floor(r / 7), j = r % 7, lif = hash(x, y >> 1, 51);
  let v = 0.56 + (sol ? 0.16 : -0.08) + (lif - 0.5) * 0.45 - j * 0.025;
  if (j >= 5 + (hash(x, kat, 52) < 0.45 ? 1 : 0)) v -= 0.4;
  return v > 0.8 ? P[4] : v > 0.56 ? P[3] : v > 0.3 ? P[2] : P[1];
}
function cati(b, g, tr) {
  const { renk: P, doku } = CATI_PALET[tr.cati];
  const saman = doku === 'saman';
  for (let y = g.catiUst; y <= g.catiAlt; y++) {
    let [x0, x1] = g.catiX(y);
    if (saman) { const r = y - g.catiUst, yuv = r === 0 ? 3 : r === 1 ? 1 : 0; x0 += yuv; x1 -= yuv; }   // yuvarlak omuz
    for (let x = x0; x <= x1; x++) b.koy(x, y, catiRengi(doku, P, x, y, g));
  }
  const [m0, m1] = [Math.round(g.cx - g.hwUst + 3), Math.round(g.cx + g.hwUst - 4)];
  if (saman) {
    // kalin, puruzlu saman sacagi ve orgu mahya
    const [s0, s1] = g.catiX(g.catiAlt);
    for (let x = s0; x <= s1; x++) {
      b.koy(x, g.catiAlt, (x + g.catiAlt) % 3 ? P[2] : P[1]);
      if (hash(x, 1, 53) < 0.55 || (x % 3 === 1)) b.koy(x, g.catiAlt + 1, P[1]);
      if (hash(x, 2, 54) < 0.25) b.koy(x, g.catiAlt + 2, P[0]);
    }
    for (let y = g.catiUst; y < g.catiUst + 4; y++) for (let x = m0 - 1; x <= m1 + 1; x++) {
      const j = y - g.catiUst; b.koy(x, y, j === 0 ? P[3] : (x + y) % 4 < 2 ? P[1] : P[2]);
    }
    for (let x = m0 + 2; x <= m1 - 2; x += 6) { b.koy(x, g.catiUst + 1, P[4]); b.koy(x + 1, g.catiUst + 2, P[4]); }
    return;
  }
  for (let y = g.catiUst; y < g.catiUst + 3; y++) for (let x = m0; x <= m1; x++) b.koy(x, y, y === g.catiUst ? P[4] : doku === 'kayrak' && y === g.catiUst + 2 ? P[1] : P[3]);
  for (let x = g.X0 - 4; x < g.X1 + 4; x++) b.koy(x, g.catiAlt + 1, P[0]);   // sacak golgesi
}

// ---------------------------------------------------------------------------
// KAPILAR
// ---------------------------------------------------------------------------
function kapiCiz(b, g, tr) {
  const { KX, KY, gen, boy, tur = 'tek', renk } = g.kapi, D = KAPI_PALET[renk || 'ahsap'], Y1 = g.Y1, son = gen - 1;
  if (tur === 'tek' || tur === 'camli') {
    for (let y = KY; y < Y1; y++) for (let x = KX; x < KX + gen; x++) {
      const ky = y - KY, i = x - KX;
      if (ky < 2 && (i === 0 || i === son)) continue;
      if (ky === 0 && (i === 1 || i === son - 1)) continue;
      const kenar = i === 0 || i === son || ky === 0 || (ky === 1 && (i === 1 || i === son - 1));
      b.koy(x, y, kenar ? D[0] : i % 4 === 0 ? D[1] : i < 3 ? D[3] : D[2]);
    }
    if (tur === 'tek') {
      for (let y = KY + 2; y < KY + 9; y++) for (let x = KX + 4; x < KX + gen - 4; x++) b.koy(x, y, y === KY + 2 || x === KX + 4 ? AHSAP[1] : CAM[1]);
    } else {
      // camli dukkan kapisi: ust yari cam (orta kayit), alt yari cerceveli pano
      for (let y = KY + 3; y < KY + 12; y++) for (let x = KX + 2; x < KX + gen - 2; x++) {
        const kenar = y === KY + 3 || x === KX + 2 || x === KX + gen - 3 || y === KY + 11, kayit = x === KX + gen / 2 - 1;
        b.koy(x, y, kenar ? D[0] : kayit ? D[1] : y < KY + 6 ? CAM[0] : CAM[1]);
      }
      dikdortgen(b, KX + 3, KY + 14, KX + gen - 4, Y1 - 4, (x, y) => (y === KY + 14 || x === KX + 3 ? D[3] : y === Y1 - 4 || x === KX + gen - 4 ? D[1] : D[2]));
    }
    b.koy(KX + gen - 3, KY + 13, TOKMAK[0]); b.koy(KX + gen - 3, KY + 14, TOKMAK[1]);
    for (let x = KX - 2; x < KX + gen + 2; x++) { b.koy(x, Y1, TEMEL[1]); b.koy(x, Y1 + 1, TEMEL[0]); }   // esik tasi
    return;
  }
  if (tur === 'cift') {
    // kemerli cift kanat: tas kemer, demir kusak, halka tokmaklar
    const cx = KX + gen / 2, ry = Math.round(gen / 2.6), yay = KY + ry;
    const ic = (x, y) => x >= KX && x < KX + gen && y < Y1 && (y >= yay || elipsIc(x, y, cx, yay, gen / 2, ry));
    // kemer taslari (dista 3 px)
    for (let y = KY - 4; y < Y1; y++) for (let x = KX - 4; x < KX + gen + 4; x++) {
      if (ic(x, y)) continue;
      const dis = x >= KX - 3 && x < KX + gen + 3 && (y >= yay || elipsIc(x, y, cx, yay, gen / 2 + 3, ry + 3));
      if (!dis) continue;
      const a = Math.atan2(y + 0.5 - yay, x + 0.5 - cx), blok = y >= yay ? Math.floor((y - yay) / 4) + 20 : Math.floor((a + Math.PI) / 0.32);
      const derz = y >= yay ? (y - yay) % 4 === 3 : Math.floor((Math.atan2(y + 0.5 - yay, x - 0.5 - cx) + Math.PI) / 0.32) !== blok;
      b.koy(x, y, derz ? TAS[1] : blok % 2 ? TAS[4] : TAS[3]);
    }
    for (let y = KY - 4; y <= KY - 2; y++) for (let x = Math.round(cx) - 2; x <= Math.round(cx) + 1; x++) b.koy(x, y, y === KY - 4 ? TAS[5] : x === Math.round(cx) - 2 ? TAS[5] : TAS[4]);  // kilit tasi
    for (let y = KY; y < Y1; y++) for (let x = KX; x < KX + gen; x++) {
      if (!ic(x, y)) continue;
      const kenar = !ic(x - 1, y) || !ic(x + 1, y) || !ic(x, y - 1), orta = x === Math.round(cx) - 1, sol = x < cx;
      let c = kenar ? D[0] : orta ? D[0] : (x - KX) % 3 === 0 ? D[1] : sol ? D[3] : D[2];
      if (!kenar && !orta && (y === KY + ry + 3 || y === Y1 - 6)) c = (x - KX) % 3 === 1 ? DEMIR[4] : DEMIR[2];
      b.koy(x, y, c);
    }
    [[Math.round(cx) - 4], [Math.round(cx) + 2]].forEach(([x]) => { b.koy(x, KY + ry + 8, ALTIN[1]); b.koy(x + 1, KY + ry + 9, ALTIN[1]); b.koy(x, KY + ry + 10, ALTIN[0]); b.koy(x - 1, KY + ry + 9, ALTIN[1]); });
    return;
  }
  // ahir (atolye): genis, dikdortgen; lento ve yan kasa, iki kanat, her kanatta Z destek, mentese, tahta esik
  const yarim = gen / 2, ustRay = KY + 5, altRay = Y1 - 5;
  for (let y = KY; y < Y1; y++) for (let x = KX; x < KX + gen; x++) {
    const i = x - KX, ky = y - KY;
    if (ky < 3) { b.koy(x, y, ky === 0 ? D[0] : ky === 1 ? D[3] : D[1]); continue; }
    if (i < 2 || i > son - 2) { b.koy(x, y, i === 0 || i === son ? D[0] : i === 1 ? D[3] : D[2]); continue; }
    const sag = i >= yarim, a = sag ? KX + yarim : KX + 2, w = sag ? son - 1 - yarim : yarim - 2, ki = x - a;
    let c = ki % 4 === 3 ? D[1] : ki % 4 === 0 ? D[3] : D[2];
    if (y === ustRay || y === altRay) c = D[3];
    else if (y === ustRay + 1 || y === altRay + 1) c = D[1];
    else if (y > ustRay + 1 && y < altRay) {
      const u = (altRay - 1 - y) / (altRay - 1 - (ustRay + 2)), xd = Math.round(1 + u * (w - 4));
      if (ki === xd || ki === xd + 1) c = D[3]; else if (ki === xd + 2) c = D[1];
    }
    if (!sag && ki === w - 1) c = D[0];                                                     // iki kanadin arasi
    b.koy(x, y, c);
  }
  [ustRay, altRay].forEach((y) => { satir(b, y, KX + 2, KX + 6, DEMIR[3]); satir(b, y, KX + son - 6, KX + son - 2, DEMIR[3]); b.koy(KX + 5, y, DEMIR[5]); b.koy(KX + son - 5, y, DEMIR[5]); });
  [KX + yarim - 3, KX + yarim + 1].forEach((x) => { for (let y = KY + Math.round(boy / 2) - 2; y <= KY + Math.round(boy / 2) + 1; y++) b.koy(x, y, y === KY + Math.round(boy / 2) - 2 ? DEMIR[4] : DEMIR[2]); });
  for (let x = KX - 1; x < KX + gen + 1; x++) { b.koy(x, Y1, AHSAP[3]); b.koy(x, Y1 + 1, AHSAP[1]); }      // tahta esik
}

// ---------------------------------------------------------------------------
// PENCERELER: kutu (kulube, cicekli), kepenk, kucuk, kemer, mazgal, yuvarlak, vitrin, balkonKapi
// ---------------------------------------------------------------------------
function camPencere(b, cx, cy, F = KIRIS) {
  for (let y = cy - 7; y < cy + 6; y++) for (let x = cx - 7; x < cx + 7; x++) {
    const kenar = x === cx - 7 || x === cx + 6 || y === cy - 7 || y === cy + 5, hac = x === cx || x === cx - 1 || y === cy - 1;
    b.koy(x, y, kenar ? F[0] : hac ? F[1] : y < cy - 3 ? CAM[0] : CAM[1]);
  }
}
const VITRIN_MAL = {
  bakkal: (b, x0, y0, x1) => {
    // iki raf: ustte kavanoz ve ekmek, altta elma, peynir, lahana
    for (let x = x0; x <= x1; x++) { b.koy(x, y0 + 6, KIRIS[2]); b.koy(x, y0 + 7, KIRIS[1]); b.koy(x, y0 + 13, KIRIS[2]); b.koy(x, y0 + 14, KIRIS[1]); }
    [[x0 + 1, 3], [x0 + 5, 1], [x0 + 10, 3], [x0 + 14, 1], [x0 + 19, 3], [x0 + 23, 1]].forEach(([x, i]) => MALLAR[i](b, x, y0 + 4));
    [[x0 + 2, 0], [x0 + 6, 4], [x0 + 11, 2], [x0 + 15, 0], [x0 + 19, 4], [x0 + 24, 2]].forEach(([x, i]) => MALLAR[i](b, x, y0 + 11));
  },
  kasap: (b, x0, y0, x1) => {
    // ustte demir cubuk: asili butler ve sucuk dizileri; altta tezgah
    satir(b, y0 + 1, x0, x1, DEMIR[2]);
    const but = (x) => {
      b.koy(x + 1, y0 + 2, DEMIR[3]);
      dikdortgen(b, x, y0 + 3, x + 3, y0 + 9, (xx, yy, i, j) => (j === 0 && (i === 0 || i === 3) ? null : j > 5 && (i === 0 || i === 3) ? null
        : i === 0 ? KASAP_ET[3] : i === 3 ? KASAP_ET[1] : j > 4 ? KASAP_ET[1] : KASAP_ET[2]));
      b.koy(x + 1, y0 + 10, KASAP_ET[4]); b.koy(x + 2, y0 + 10, KASAP_ET[4]); b.koy(x + 1, y0 + 11, KASAP_ET[4]);
    };
    const sucuk = (x) => { for (let j = 0; j < 9; j++) b.koy(x + (j % 3 === 2 ? 1 : 0), y0 + 2 + j, j % 3 === 2 ? KASAP_ET[0] : j % 3 ? KASAP_ET[1] : KASAP_ET[2]); };
    but(x0 + 2); sucuk(x0 + 8); but(x0 + 11); sucuk(x0 + 17); sucuk(x0 + 20); but(x0 + 23);
    for (let x = x0; x <= x1; x++) { b.koy(x, y0 + 14, '#e8e4dc'); b.koy(x, y0 + 15, '#b8b2a8'); }      // mermer tezgah
  },
};
function pencereCiz(b, g, [cx, cy, tur = 'kutu'], tr) {
  const F = KIRIS;
  if (tur === 'kutu' || tur === 'kepenk') {
    camPencere(b, cx, cy, F);
    if (tur === 'kutu') {
      for (let x = cx - 8; x < cx + 8; x++) { b.koy(x, cy + 6, F[2]); b.koy(x, cy + 7, F[1]); b.koy(x, cy + 8, F[0]); }
      [[-6, CICEK[0]], [-3, CICEK[1]], [0, CICEK[2]], [3, CICEK[1]], [5, CICEK[0]]].forEach(([dx, c]) => {
        b.koy(cx + dx, cy + 5, YAPRAK[1]); b.koy(cx + dx, cy + 4, c); b.koy(cx + dx - 1, cy + 4, c); b.koy(cx + dx, cy + 3, c);
      });
      return;
    }
    const D = KAPI_PALET[tr.kepenkRenk || tr.kapi.renk || 'ahsap'];
    [[cx - 13, cx - 8], [cx + 7, cx + 12]].forEach(([a, c], k) => {
      for (let y = cy - 7; y < cy + 6; y++) for (let x = a; x <= c; x++) {
        const kenar = x === a || x === c || y === cy - 7 || y === cy + 5;
        b.koy(x, y, kenar ? D[0] : (y - cy) % 2 ? D[1] : x === a + 1 && k === 0 ? D[3] : D[2]);
      }
    });
    for (let x = cx - 8; x < cx + 8; x++) { b.koy(x, cy + 6, F[2]); b.koy(x, cy + 7, F[0]); }
    return;
  }
  if (tur === 'kucuk') {
    for (let y = cy - 5; y < cy + 5; y++) for (let x = cx - 5; x < cx + 5; x++) {
      const kenar = x === cx - 5 || x === cx + 4 || y === cy - 5 || y === cy + 4, hac = x === cx - 1 || y === cy - 1;
      b.koy(x, y, kenar ? F[0] : hac ? F[1] : y < cy - 2 ? CAM[0] : CAM[1]);
    }
    for (let x = cx - 6; x < cx + 6; x++) { b.koy(x, cy + 5, F[2]); b.koy(x, cy + 6, F[0]); }
    return;
  }
  if (tur === 'kemer') {
    // kemerli tas pencere: cam 10x13 + yarim daire ust, tas cerceve, ortada kayit
    const icMi = (x, y) => x >= cx - 5 && x < cx + 5 && y <= cy + 8 && (y >= cy - 4 || elipsIc(x, y, cx, cy - 3.5, 5, 5));
    const disMi = (x, y) => x >= cx - 7 && x < cx + 7 && y <= cy + 9 && (y >= cy - 4 || elipsIc(x, y, cx, cy - 3.5, 7, 7));
    for (let y = cy - 11; y <= cy + 9; y++) for (let x = cx - 7; x < cx + 7; x++) {
      if (!disMi(x, y)) continue;
      if (icMi(x, y)) {
        const kenar = !icMi(x - 1, y) || !icMi(x + 1, y) || !icMi(x, y - 1) || !icMi(x, y + 1);
        b.koy(x, y, kenar ? KIRIS[0] : x === cx - 1 || y === cy + 1 ? KIRIS[1] : y < cy - 3 ? CAM[0] : CAM[1]);
      } else {
        const a = Math.floor((Math.atan2(y + 0.5 - (cy - 3.5), x + 0.5 - cx) + Math.PI) / 0.5);
        b.koy(x, y, y >= cy - 3 ? ((y - cy) % 4 === 3 ? TAS[1] : x < cx ? TAS[4] : TAS[3]) : a % 2 ? TAS[4] : TAS[3]);
      }
    }
    for (let x = cx - 8; x < cx + 8; x++) { b.koy(x, cy + 10, TAS[5]); b.koy(x, cy + 11, TAS[2]); }
    return;
  }
  if (tur === 'mazgal') {
    for (let y = cy - 6; y <= cy + 5; y++) for (let x = cx - 3; x <= cx + 2; x++) {
      const icte = x >= cx - 1 && x <= cx && y >= cy - 4 && y <= cy + 3, cer = x >= cx - 2 && x <= cx + 1 && y >= cy - 5 && y <= cy + 4;
      b.koy(x, y, icte ? (y < cy - 2 ? CAM[0] : CAM[1]) : cer ? TAS[1] : x < cx ? TAS[4] : TAS[2]);
    }
    return;
  }
  if (tur === 'yuvarlak') {
    for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > 6) continue;
      b.koy(x, y, d > 4.8 ? (x + y < cx + cy ? TAS[4] : TAS[2]) : d > 3.9 ? KIRIS[0] : x === cx - 1 || y === cy - 1 ? KIRIS[1] : y < cy - 1 ? CAM[0] : CAM[1]);
    }
    return;
  }
  if (tur === 'balkonKapi') {
    // balkona acilan camli kapi (ust kat): 14 en, 20 boy, cift cam
    const D = KAPI_PALET[tr.kapi.renk || 'ahsap'];
    for (let y = cy - 10; y < cy + 10; y++) for (let x = cx - 7; x < cx + 7; x++) {
      const kenar = x === cx - 7 || x === cx + 6 || y === cy - 10, kayit = x === cx || x === cx - 1 || y === cy - 2;
      b.koy(x, y, kenar ? D[0] : kayit ? D[1] : y > cy + 3 ? (x === cx - 6 || x === cx + 1 ? D[3] : D[2]) : y < cy - 6 ? CAM[0] : CAM[1]);
    }
    return;
  }
  if (tur.startsWith('vitrin')) {
    const tip = tur.split(':')[1] || 'bakkal', x0 = cx - 15, x1 = cx + 14, y0 = cy - 9, y1 = cy + 8;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const kenar = x === x0 || x === x1 || y === y0 || y === y1, ic = x === x0 + 1 || x === x1 - 1 || y === y0 + 1 || y === y1 - 1;
      b.koy(x, y, kenar ? F[0] : ic ? F[2] : y < y0 + 5 ? CAM[0] : CAM[1]);
    }
    VITRIN_MAL[tip](b, x0 + 2, y0 + 2, x1 - 2);
    for (let y = y0 + 2; y < y1 - 1; y++) { b.koy(cx - 1, y, F[1]); }                          // orta kayit
    for (let x = x0 - 1; x <= x1 + 1; x++) { b.koy(x, y1 + 1, F[3]); b.koy(x, y1 + 2, F[1]); }  // denizlik
  }
}

// ---------------------------------------------------------------------------
// BACA
// ---------------------------------------------------------------------------
function bacaCiz(b, [bx, by, tur = 'tas', boy = 16]) {
  if (tur === 'tugla') {
    for (let y = by; y < by + boy; y++) for (let x = bx - 4; x < bx + 4; x++) {
      const r = y - by - 3, tx = (x - bx + 4 + ((r >> 1) % 2) * 2) % 4;
      b.koy(x, y, r < 0 ? null : (r % 2 === 1 || tx === 0) ? TUGLA[0] : x === bx - 4 ? TUGLA[3] : x > bx + 1 ? TUGLA[1] : TUGLA[2]);
    }
    for (let x = bx - 5; x < bx + 5; x++) { b.koy(x, by + 1, TEMEL[3]); b.koy(x, by + 2, TEMEL[1]); }
    for (let x = bx - 3; x < bx + 3; x++) b.koy(x, by, TEMEL[0]);
    return;
  }
  if (tur === 'boru') {
    // soba borusu: ince demir boru, konik sapka
    for (let y = by + 3; y < by + boy; y++) for (let x = bx - 2; x < bx + 2; x++) b.koy(x, y, (y - by) % 6 === 5 ? DEMIR[1] : x === bx - 2 ? DEMIR[4] : x === bx + 1 ? DEMIR[1] : DEMIR[3]);
    satir(b, by + 2, bx - 4, bx + 3, DEMIR[2]); satir(b, by + 1, bx - 3, bx + 2, DEMIR[3]); satir(b, by, bx - 1, bx, DEMIR[4]);
    return;
  }
  // tas (kulube)
  for (let y = by; y < by + boy; y++) for (let x = bx - 4; x < bx + 4; x++) b.koy(x, y, y < by + 2 ? TEMEL[0] : ((x + (y >> 1)) % 3 ? TEMEL[1] : TEMEL[2]));
}

// ---------------------------------------------------------------------------
// EKLER (binanin karakteri). sira: 'arka' govdeden once, 'govde' govdeyle ayni konturda
// (cati altinda duvara cizilir), 'on' govdeden sonra ayri konturlu parca, 'isik' en son.
// ---------------------------------------------------------------------------
const sayi = (a, varsayilan) => (a === undefined || a === '' ? varsayilan : Number(a));

/** Duvar feneri (kulube): kol, sicak cam. x, y = kolun ucu. */
function duvarFeneri(t, x, y) {
  t.koy(x, y, KIRIS[0]); t.koy(x, y + 1, INK);
  t.kutu(x - 1, y + 2, 3, 4, CAM[1]); t.koy(x, y + 3, CAM[0]);
}
/** Asili tabela: duvardan cikan demir kol, iki zincir, simgeli tahta. yon: -1 sola, 1 saga. */
const TABELA_SIMGE = {
  han: (b, x, y) => {          // kopuklu bira kupasi
    dikdortgen(b, x + 1, y + 3, x + 6, y + 9, (xx, yy, i) => (i === 0 ? '#f2c14e' : i === 5 ? '#b8741e' : '#e0a83a'));
    satir(b, y + 2, x + 1, x + 6, '#fffaf0'); satir(b, y + 1, x + 2, x + 5, '#efe4c8'); b.koy(x + 6, y + 1, '#fffaf0');
    b.koy(x + 7, y + 4, '#b8741e'); b.koy(x + 8, y + 5, '#b8741e'); b.koy(x + 8, y + 6, '#b8741e'); b.koy(x + 7, y + 7, '#b8741e');
    b.koy(x + 3, y + 5, '#f6e0a0'); b.koy(x + 3, y + 6, '#f6e0a0');
  },
  ors: (b, x, y) => {          // ors silueti ve cekic
    satir(b, y + 3, x, x + 8, DEMIR[4]); satir(b, y + 4, x + 1, x + 8, DEMIR[3]); satir(b, y + 3, x - 1, x - 1, DEMIR[3]);
    satir(b, y + 5, x + 3, x + 6, DEMIR[2]); satir(b, y + 6, x + 3, x + 6, DEMIR[2]);
    satir(b, y + 7, x + 2, x + 7, DEMIR[2]); satir(b, y + 8, x + 1, x + 8, DEMIR[1]);
    satir(b, y + 1, x + 5, x + 8, AHSAP[1]); dikdortgen(b, x + 4, y, x + 5, y + 2, DEMIR[3]);
  },
  but: (b, x, y) => {          // but (jambon) ve kemik
    for (let yy = y + 1; yy <= y + 8; yy++) for (let xx = x; xx <= x + 7; xx++) {
      if (!elipsIc(xx, yy, x + 3.5, y + 5, 3.6, 3.8)) continue;
      b.koy(xx, yy, xx < x + 2 ? KASAP_ET[3] : xx > x + 5 ? KASAP_ET[1] : KASAP_ET[2]);
    }
    b.koy(x + 2, y + 3, KASAP_ET[4]);
    satir(b, y + 1, x + 6, x + 8, KASAP_ET[4]); b.koy(x + 8, y, KASAP_ET[4]); b.koy(x + 9, y + 1, KASAP_ET[4]); b.koy(x + 9, y, KASAP_ET[4]);
  },
};
function asiliTabela(t, x, y, yon, simge, L = 13) {
  // kol ve zincirler (konturlu)
  parca(t, (b) => {
    const uc = x + yon * L;
    satir(b, y, Math.min(x, uc), Math.max(x, uc), DEMIR[3]);
    b.koy(uc + yon, y - 1, DEMIR[3]); b.koy(uc, y - 1, DEMIR[2]);                    // kivrik uc
    cizgi(b, x, y + 5, x + yon * 5, y + 1, DEMIR[2]);                                 // payanda
  }, DEMIR[0]);
  const tx0 = yon > 0 ? x + L - 13 : x - L, tx1 = tx0 + 13;
  parca(t, (b) => {
    [tx0 + 2, tx1 - 2].forEach((cx) => { b.koy(cx, y + 1, DEMIR[2]); b.koy(cx, y + 2, DEMIR[3]); });
    dikdortgen(b, tx0, y + 3, tx1, y + 14, (xx, yy, i, j) => (j === 0 ? AHSAP[5] : i === 0 ? AHSAP[5] : j === 11 || i === 13 ? AHSAP[2]
      : hash(xx, yy, 71) < 0.08 ? AHSAP[3] : AHSAP[4]));
    TABELA_SIMGE[simge](b, tx0 + 2, y + 4);
  });
}
/** Cizgili tente: dikey seritler, sol-ust isik, dalgali etek; altindaki duvara golge. */
function tente(t, x0, x1, y0, R, A) {
  parca(t, (b) => {
    satir(b, y0 - 1, x0 + 1, x1 - 1, DEMIR[2]);                                          // tasiyici cubuk
    for (let x = x0; x <= x1; x++) {
      const s = Math.floor((x - x0) / 4) % 2 ? A : R, i = (x - x0) % 4;
      for (let y = y0; y <= y0 + 5; y++) {                                               // egik ust: yukari acik
        const j = y - y0;
        b.koy(x, y, j === 0 ? s[2] : j < 3 ? s[2 - ((x + y) % 2 && j === 2 ? 1 : 0)] : s[1]);
      }
      b.koy(x, y0 + 6, s[0]);                                                            // kivrim golgesi
      b.koy(x, y0 + 7, i === 0 ? s[2] : s[1]); b.koy(x, y0 + 8, s[1]);                   // on etek
      if (i === 1 || i === 2) b.koy(x, y0 + 9, s[0]);                                    // dalgali uc
    }
    [x0, x1].forEach((x) => cizgi(b, x, y0 + 8, x + (x === x0 ? 2 : -2), y0 + 13, DEMIR[2]));  // demir payanda
  });
}
/** Saksi (nesne.js), golgesiz. Alt kontur satiri y'ye oturur. */
function saksiKoy(t, x, y, renk) { t.bas(golgesiz(N.saksi(renk)), x, y - 10); }
function ficiKoy(t, x, y) { t.bas(golgesiz(N.fici()), x, y - 14); }
/** Tohum cuvali: sisik govde, kivrik agiz (acik bant), agizda tepeleme tohum; sol-ust isik. x, y = sol-alt. */
function cuval(t, x, y, tohum) {
  parca(t, (b) => {
    for (let yy = y - 9; yy <= y; yy++) for (let xx = x - 1; xx <= x + 11; xx++) {
      const j = yy - (y - 9), nx = (xx + 0.5 - (x + 5)) / (j < 2 ? 5.2 : j > 7 ? 5.6 : 6.2);
      if (Math.abs(nx) > 1) continue;
      let i = nx < -0.45 ? 3 : nx > 0.5 ? 1 : 2;
      if (j === 0) i = 3;                                                     // kivrik agiz bandi
      else if (j === 1) i = nx > 0.4 ? 1 : 2;
      else if ((xx === x + 3 && j > 3 && j < 8) || (xx === x + 7 && j > 4)) i = 1;   // kat izleri
      b.koy(xx, yy, CUVAL[i]);
    }
    for (let yy = y - 12; yy <= y - 10; yy++) for (let xx = x; xx <= x + 10; xx++) {   // tepeleme tohum
      if (!elipsIc(xx, yy, x + 5.5, y - 9.6, 5, 2.4)) continue;
      b.koy(xx, yy, (xx + yy) % 3 === 0 ? tohum[1] : xx < x + 5 && yy < y - 10 ? tohum[2] : tohum[0]);
    }
  }, '#3a2e1c');
}

const EKLER = {
  // --- Kale -----------------------------------------------------------------
  /** Iki yuvarlak kule: konik kayrak cati, mazgal pencereler, tepede mor bayrak. */
  kuleler: {
    sira: 'on',
    ciz(t, g) {
      const P = CATI_PALET.mavi.renk, R = 17, govdeUst = 52, koniUst = 16;
      [[R + 4, -1], [g.W - R - 4, 1]].forEach(([cx]) => {
        parca(t, (b) => {
          // govde: silindir, kesme tas, sol-ust isik; alt ve ust kenar egrisi
          for (let y = govdeUst; y <= g.Y1 + 2; y++) for (let x = cx - R; x < cx + R; x++) {
            const nx = (x + 0.5 - cx) / R, kav = Math.sqrt(Math.max(0, 1 - nx * nx));
            if (y > g.Y1 - 1 + Math.round(2 * kav)) continue;
            const yy = y - Math.round(2 * kav), r = Math.floor((yy - govdeUst) / 5), j = (yy - govdeUst) % 5;
            const sutun = (n) => Math.floor((Math.asin(Math.max(-1, Math.min(1, n))) / (Math.PI / 2) + 1) * 4.5 + (r % 2) * 0.5);
            const derz = sutun(nx) !== sutun(nx - 1 / R);
            // silindir golgesi: dort bant, bant sinirinda tek piksel dama
            const sinir = [-0.5, 0.05, 0.55], kay = (x + y) % 2 ? 0.035 : -0.035;
            let ton = 4 - sinir.filter((s2) => nx + kay > s2).length;               // 4 sol .. 1 sag
            if (hash(sutun(nx), r, 81) < 0.22) ton -= 1;                             // koyu tas
            if (j === 0) ton += 1;                                                    // tasin ust kenari
            const i = j === 4 || derz ? Math.max(0, ton - 2) : Math.max(1, Math.min(5, ton));
            b.koy(x, y, TAS[i]);
          }
          // kule tepesinde korkuluk bandi (diş)
          for (let y = govdeUst - 2; y < govdeUst + 2; y++) for (let x = cx - R - 1; x < cx + R + 1; x++) b.koy(x, y, y === govdeUst - 2 ? TAS[5] : (x - cx + R) % 2 ? TAS[3] : TAS[4]);
          pencereCiz(b, g, [cx, 80, 'mazgal']); pencereCiz(b, g, [cx, 108, 'mazgal']);
        });
        parca(t, (b) => {
          // konik cati: kayrak siralari egri, sol yari acik, sacak kenari egri
          const H2 = govdeUst + 3 - koniUst;
          for (let y = koniUst; y <= govdeUst + 4; y++) for (let x = cx - R - 4; x < cx + R + 4; x++) {
            const u = (y - koniUst) / H2, hw = Math.min(1, u) * (R + 3.5), nx = (x + 0.5 - cx) / Math.max(0.5, hw);
            if (Math.abs(nx) > 1) continue;
            const kav = Math.sqrt(1 - Math.min(1, nx * nx)), alt = govdeUst + 1 + Math.round(3 * kav);
            if (y > alt) continue;
            const yy = y - Math.round(3 * kav * u), sira = Math.floor((yy - koniUst) / 3), jj = (yy - koniUst) % 3;
            const sol = nx < -0.1 || (nx < 0.1 && (x + y) % 2);
            let c = jj === 2 ? P[1] : nx < -0.55 ? P[4] : sol ? P[3] : nx > 0.6 ? P[1] : P[2];
            if (jj !== 2 && hash(Math.floor((nx + 1) * 6), sira, 82) < 0.15) c = sol ? P[2] : P[1];
            if (y === alt) c = P[0];
            b.koy(x, y, c);
          }
          // tepe topuzu
          b.koy(cx - 1, koniUst - 1, ALTIN[2]); b.koy(cx, koniUst - 1, ALTIN[1]); b.koy(cx - 1, koniUst - 2, ALTIN[1]); b.koy(cx, koniUst - 2, ALTIN[0]);
        });
        // bayrak diregi ve dalgali bayrak
        parca(t, (b) => {
          for (let y = 2; y < koniUst - 2; y++) b.koy(cx - 1, y, y === 2 ? ALTIN[1] : DEMIR[3]);
          for (let y = 3; y <= 8; y++) for (let x = cx; x <= cx + 10; x++) {
            const i = x - cx, dalga = Math.round(Math.sin(i * 0.7) * 0.9), yy = y + dalga;
            if (i > 7 && (y === 5 || y === 6) && i > 8) continue;                              // kirlangic kuyruk
            b.koy(x, yy, y === 3 ? BAYRAK[3] : y === 8 ? BAYRAK[1] : (i + y) % 5 === 0 ? BAYRAK[2] : BAYRAK[2 + (i < 4 ? 1 : 0)] ?? BAYRAK[2]);
          }
          b.koy(cx + 3, 5 + Math.round(Math.sin(3 * 0.7) * 0.9), ALTIN[1]); b.koy(cx + 4, 6 + Math.round(Math.sin(4 * 0.7) * 0.9), ALTIN[1]);
        }, BAYRAK[0]);
      });
      g.tabanX = [2, g.W - 2];
    },
  },
  /** Kapi onunde uc tas basamak; kapi esigi en alt basamagin alti. */
  basamak: {
    sira: 'on',
    ciz(t, g) {
      const { KX, gen } = g.kapi;
      parca(t, (b) => {
        for (let s = 0; s < 3; s++) {
          const y = g.Y1 + s * 2, x0 = KX - 3 - s * 2, x1 = KX + gen + 2 + s * 2;
          satir(b, y, x0, x1, (x) => (x === x0 ? TAS[4] : (x - x0) % 7 === 6 ? TAS[3] : TAS[5]));
          satir(b, y + 1, x0, x1, (x) => ((x - x0 + s * 3) % 7 === 6 ? TAS[1] : TAS[2]));
        }
      });
      g.kapiY = g.Y1 + 6;
    },
  },
  /** Kapinin ustunde asili mor sancak, altin cigdem armasi. */
  sancak: {
    sira: 'on',
    ciz(t, g, [ust]) {
      const cx = Math.round(g.cx), y0 = sayi(ust, g.Y0 + 6), y1 = g.kapi.KY - 8;
      parca(t, (b) => {
        satir(b, y0 - 1, cx - 9, cx + 8, AHSAP[2]); b.koy(cx - 10, y0 - 1, ALTIN[1]); b.koy(cx + 9, y0 - 1, ALTIN[1]);
        for (let y = y0; y <= y1; y++) for (let x = cx - 7; x <= cx + 6; x++) {
          const i = x - (cx - 7), kuyruk = y > y1 - 4 && Math.abs(x + 0.5 - cx) < (y - (y1 - 4)) * 1.6;
          if (kuyruk) continue;
          b.koy(x, y, i === 0 ? BAYRAK[3] : i === 13 ? BAYRAK[1] : i === 1 || i === 12 ? ALTIN[1] : (y - y0) % 9 === 8 ? BAYRAK[1] : i < 5 ? BAYRAK[2] : BAYRAK[2]);
        }
        // arma: cigdem (mor taclar, altin ercik)
        const ay = y0 + Math.round((y1 - y0) / 2) - 3;
        [[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-1, 3], [1, 3], [0, 4]].forEach(([dx, dy]) => b.koy(cx + dx - 1, ay + dy, dy < 2 ? BAYRAK[3] : '#d8c8f4'));
        b.koy(cx - 1, ay + 2, ALTIN[2]); b.koy(cx - 1, ay + 3, ALTIN[1]);
        for (let j = 5; j < 9; j++) b.koy(cx - 1, ay + j, '#5a9a48');
        b.koy(cx - 2, ay + 7, '#74b65a'); b.koy(cx, ay + 6, '#74b65a');
      }, BAYRAK[0]);
    },
  },
  // --- Han ------------------------------------------------------------------
  /** Ust kat balkonu: tahta doseme, korkuluk, ucunda saksi, altinda payanda. */
  balkon: {
    sira: 'on',
    ciz(t, g, [yari]) {
      const cx = Math.round(g.cx), hw = sayi(yari, 20), y = g.katY, x0 = cx - hw, x1 = cx + hw - 1;
      parca(t, (b) => {
        for (let x = x0; x <= x1; x++) { b.koy(x, y - 1, AHSAP[5]); b.koy(x, y, AHSAP[4]); b.koy(x, y + 1, AHSAP[2]); }
        [x0 + 2, x1 - 2].forEach((px) => cizgi(b, px, y + 2, px + (px < cx ? 4 : -4), y + 7, (i) => (i % 2 ? AHSAP[2] : AHSAP[3])));
        for (let x = x0; x <= x1; x++) { b.koy(x, y - 12, AHSAP[5]); b.koy(x, y - 11, AHSAP[3]); }
        for (let x = x0 + 2; x <= x1 - 2; x += 3) for (let yy = y - 10; yy <= y - 2; yy++) b.koy(x, yy, yy === y - 10 || yy === y - 2 ? AHSAP[3] : AHSAP[4]);
        [x0, x1 - 1].forEach((px) => { for (let yy = y - 13; yy <= y + 1; yy++) { b.koy(px, yy, AHSAP[4]); b.koy(px + 1, yy, AHSAP[2]); } });
      });
      saksiKoy(t, x0 + 1, y - 12, [CICEK[3], CICEK[4]]); saksiKoy(t, x1 - 9, y - 12, [CICEK[0], CICEK[2]]);
    },
  },
  /** Cati penceresi: kucuk ucgen catili cikma; cati paletiyle, kendi konturuyla. ic: pencere | saat (kale). */
  catikapak: {
    sira: 'on',
    ciz(t, g, [xs, ys, ic = 'pencere'], tr) {
      const P = CATI_PALET[tr.cati].renk, cx = sayi(xs, Math.round(g.cx)), y0 = sayi(ys, g.catiUst + 10), saat = ic === 'saat';
      const yari = saat ? 9 : 7, boy = saat ? 22 : 19, tepe = saat ? 11 : 9;
      parca(t, (b) => {
        for (let y = y0 + tepe - 2; y < y0 + boy; y++) for (let x = cx - yari; x < cx + yari; x++) {
          if (saat) b.koy(x, y, x > cx + yari - 4 ? TAS[2] : y === y0 + boy - 1 ? TAS[1] : TAS[(x + (y >> 2)) % 5 ? 4 : 3]);
          else b.koy(x, y, x > cx + 3 ? SIVA[0] : y === y0 + boy - 1 ? KIRIS[1] : SIVA[1]);
        }
        if (saat) {
          // saat: altin cerceve, krem kadran, akrep ve yelkovan, saat isaretleri
          const sy = y0 + tepe + 4.5;
          for (let y = Math.floor(sy - 6); y <= Math.ceil(sy + 6); y++) for (let x = cx - 7; x <= cx + 6; x++) {
            const d = Math.hypot(x + 0.5 - cx, y + 0.5 - sy);
            if (d > 6) continue;
            b.koy(x, y, d > 5 ? (x + y < cx + sy ? ALTIN[2] : ALTIN[0]) : d > 4.3 ? ALTIN[1] : x + y < cx + sy - 3 ? '#fffaf0' : '#efe4c8');
          }
          const ox = cx - 1, oy = Math.floor(sy);                                      // kadranin orta pikseli
          [[0, -3], [3, 0], [0, 3], [-3, 0]].forEach(([dx, dy]) => b.koy(ox + dx, oy + dy, KIRIS[1]));   // 12, 3, 6, 9
          b.koy(ox, oy - 1, INK); b.koy(ox, oy - 2, INK);                                // yelkovan (12)
          b.koy(ox + 1, oy, INK); b.koy(ox + 2, oy, INK);                                // akrep (3)
          b.koy(ox, oy, ALTIN[0]);
        } else pencereCiz(b, g, [cx, y0 + 13, 'kucuk'], tr);
        for (let y = y0; y < y0 + tepe; y++) {
          const hw = 1 + (y - y0) * (yari + 1) / tepe, r = y - y0;
          for (let x = Math.round(cx - hw) - 1; x <= Math.round(cx + hw); x++) {
            const kenar = r === tepe - 1 || x === Math.round(cx - hw) - 1 || x === Math.round(cx + hw);
            b.koy(x, y, kenar ? P[1] : r % 3 === 2 ? P[1] : x < cx ? P[4 - (r === 0 ? 0 : 1)] : P[2]);
          }
        }
      });
      for (let x = cx - yari + 1; x < cx + yari - 1; x++) t.koy(x, y0 + boy + 1, [20, 16, 24, 70]);  // catiya dusen golge
    },
  },
  /** Asili tabela: kol duvarin x'inden cikar (yon -1 sola, 1 saga). */
  tabela: {
    sira: 'on',
    ciz(t, g, [simge, xs, ys, yons, L]) { asiliTabela(t, sayi(xs, g.X0), sayi(ys, g.Y0 + 14), sayi(yons, -1), simge, sayi(L, 13)); },
  },
  // --- Demirci --------------------------------------------------------------
  /** Acik ocak sundurmasi: uc direk, kayrak catili; icinde tas ocak, kor yatagi, kivilcim, su ficisi;
   *  ocagin ustunden yukselen buyuk is lekeli baca. Kor ve kivilcim gece isik verir (EMIT). */
  ocak: {
    sira: 'on',
    ciz(t, g, [x0s, x1s], tr) {
      const x0 = sayi(x0s, g.X1), x1 = sayi(x1s, g.W - 4), Y1 = g.Y1, catiY = g.Y0 + 4, icY = catiY + 15;
      const P = CATI_PALET[tr.cati].renk, K = TAS_PALET.koyu, o0 = x0 + 4, o1 = x0 + 22, bx = Math.round((o0 + o1) / 2) + 1;
      // buyuk baca (sundurma catisinin arkasinda yukselir)
      parca(t, (b) => {
        for (let y = 6; y < icY; y++) for (let x = bx - 6; x < bx + 6; x++) {
          const r = Math.floor((y - 6) / 4), j = (y - 6) % 4, u = (x - bx + 6 + (r % 2) * 3) % 6;
          b.koy(x, y, y < 9 ? '#1b1a1f' : j === 3 || u === 0 ? K[1] : x < bx - 3 ? K[4] : x > bx + 2 ? K[2] : K[3]);
        }
        for (let x = bx - 7; x < bx + 7; x++) { b.koy(x, 9, K[5]); b.koy(x, 10, K[3]); }
        for (let y = 11; y < 24; y++) for (let x = bx - 6; x < bx + 6; x++) if (hash(x, y, 91) < (24 - y) / 15) b.koy(x, y, K[1]);   // is
      });
      g.baca = [bx, 6];
      parca(t, (b) => {
        // ic: karanlik arka duvar, asili aletler
        for (let y = icY; y < Y1; y++) for (let x = x0; x <= x1; x++) b.koy(x, y, (x + y) % 2 ? '#211c22' : '#2a2328');
        [[x1 - 12, 'masa'], [x1 - 7, 'cekic'], [x1 - 3, 'masa']].forEach(([x, tur]) => {
          for (let y = icY + 2; y < icY + 8; y++) b.koy(x, y, tur === 'cekic' ? AHSAP[3] : K[4]);
          if (tur === 'cekic') satir(b, icY + 2, x - 1, x + 2, K[5]); else { b.koy(x - 1, icY + 8, K[4]); b.koy(x + 1, icY + 8, K[4]); }
        });
        // tas ocak: govde, ust tas, kor yatagi, kemerli atesligi
        const oy = icY + 7;
        for (let y = oy; y < Y1; y++) for (let x = o0; x <= o1; x++) {
          const s2 = Math.floor((y - oy) / 3), tx = (x - o0 + (s2 % 2) * 2) % 5, ty = (y - oy) % 3;
          b.koy(x, y, tx === 0 || ty === 2 ? K[1] : x === o0 ? K[5] : ty === 0 ? K[4] : x > o1 - 3 ? K[2] : K[3]);
        }
        satir(b, oy - 2, o0 - 1, o1 + 1, K[5]); satir(b, oy - 1, o0 - 1, o1 + 1, K[3]);
        satir(b, oy - 3, o0 + 2, o1 - 2, (x) => (x % 3 ? OCAK_ISIK[1] : OCAK_ISIK[2]));                 // kor yatagi
        satir(b, oy - 4, o0 + 4, o1 - 4, (x) => (x % 2 ? OCAK_ISIK[0] : x % 4 ? null : OCAK_ISIK[2]));
        [[o0 + 6, oy - 7], [o0 + 11, oy - 9], [o0 + 14, oy - 6], [o0 + 9, oy - 11]].forEach(([x, y], k) => b.koy(x, y, OCAK_ISIK[k % 2 ? 3 : 2]));   // kivilcim
        const ax = Math.round((o0 + o1) / 2);
        for (let y = oy + 3; y < Y1; y++) for (let x = ax - 5; x <= ax + 4; x++) {
          if (y < oy + 6 && !elipsIc(x, y, ax, oy + 6, 5, 3.4)) continue;
          b.koy(x, y, y >= Y1 - 3 ? ((x + y) % 2 ? OCAK_ISIK[3] : OCAK_ISIK[2]) : y >= Y1 - 6 ? ((x * 3 + y) % 4 ? OCAK_ISIK[1] : OCAK_ISIK[2]) : '#1d1418');
        }
        b.koy(ax, Y1 - 2, CAM[0]);
        // direkler (3 px, sol-ust isik)
        [x0, Math.round((o1 + x1) / 2) - 1, x1 - 2].forEach((px) => { for (let y = catiY + 12; y < Y1; y++) { b.koy(px, y, AHSAP[4]); b.koy(px + 1, y, AHSAP[3]); b.koy(px + 2, y, AHSAP[2]); } });
        // sundurma catisi: one egik kayrak, altinda tahta alin
        for (let y = catiY; y < icY - 2; y++) for (let x = x0 - 3; x <= x1 + 2; x++) b.koy(x, y, catiRengi('kayrak', P, x, y, { catiUst: catiY, cx: (x0 + x1) / 2 }));
        satir(b, catiY, x0 - 2, x1 + 1, P[4]);
        satir(b, icY - 2, x0 - 3, x1 + 2, AHSAP[4]); satir(b, icY - 1, x0 - 3, x1 + 2, AHSAP[2]);
      });
      ficiKoy(t, x1 - 15, Y1 + 1);                                                                    // su ficisi
      // atesin onundeki zemine kor yansimasi (yari saydam)
      for (let x = o0 + 2; x <= o1 - 2; x++) { t.koy(x, Y1, [246, 166, 58, 70]); if (x % 2) t.koy(x, Y1 + 1, [246, 166, 58, 45]); }
      g.tabanX = [g.tabanX[0], x1 + 2];
    },
  },
  /** Kapinin ustunde nal (ugur). */
  nal: {
    sira: 'govde',
    ciz(b, g) {
      const x = g.kapi.x, y = g.kapi.KY - 6;
      const U = [[-3, 0], [-3, 1], [-3, 2], [-2, 3], [-1, 4], [0, 4], [1, 3], [2, 2], [2, 1], [2, 0]];
      U.forEach(([dx, dy]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, c]) => b.koy(x + dx + a, y + dy + c, DEMIR[0])));   // koyu kenar
      U.forEach(([dx, dy]) => b.koy(x + dx, y + dy, dx < 0 ? DEMIR[5] : DEMIR[4]));
    },
  },
  // --- Bakkal / Kasap --------------------------------------------------------
  tente: {
    sira: 'on',
    ciz(t, g, [renk, x0, x1, y]) {
      const R = renk === 'yesil' ? BEZ_YESIL : TENTE.slice(0, 3), A = TENTE.slice(3, 6), yy = sayi(y, g.Y0 + 6);
      golgele(t, sayi(x0) + 1, yy + 10, sayi(x1) - 1, yy + 12, 60);
      tente(t, sayi(x0), sayi(x1), yy, R, A);
    },
  },
  /** Bakkal onunde mal sandiklari (elma, lahana, ekmek). */
  sandiklar: {
    sira: 'on',
    ciz(t, g, [xs]) {
      const x = sayi(xs, g.X0 + 6), y = g.Y1 + 1;
      [[x, [0, 0, 0]], [x + 15, [2, 2, 2]]].forEach(([sx, mal]) => {
        parca(t, (b) => {
          dikdortgen(b, sx, y - 7, sx + 12, y, (xx, yy, i, j) => (j === 0 ? AHSAP[5] : i === 0 ? AHSAP[4] : j === 7 ? AHSAP[1] : j === 3 ? AHSAP[2] : i === 12 ? AHSAP[2] : AHSAP[3]));
          mal.forEach((m, k) => MALLAR[m](b, sx + 1 + k * 4, y - 9));
          MALLAR[mal[0]](b, sx + 3, y - 11); MALLAR[mal[0]](b, sx + 7, y - 11);
        });
      });
    },
  },
  // --- Asevi ----------------------------------------------------------------
  ficilar: {
    sira: 'on',
    ciz(t, g, args) {
      args.forEach((a) => {
        const [x, kat] = a.split('/').map(Number);
        ficiKoy(t, x, g.Y1 + 1 - (kat ? 10 : 0));
        g.tabanX = [Math.min(g.tabanX[0], x), Math.max(g.tabanX[1], x + 13)];               // duvar disindaki fici da engel
      });
    },
  },
  /** Sacak altinda asili sogan/sarimsak/biber dizileri. */
  sogan: {
    sira: 'on',
    ciz(t, g, xs) {
      xs.map(Number).forEach((x, k) => parca(t, (b) => {
        const y0 = g.Y0 + 3;
        for (let y = y0; y < y0 + 3; y++) b.koy(x, y, '#c8b48a');
        for (let i = 0; i < 6; i++) {
          const y = y0 + 3 + i * 2, xx = x + (i % 2 ? 1 : -1);
          const c = k % 2 ? (i % 3 === 2 ? ['#a8302a', '#d04a3a'] : ['#e8e0cc', '#fffaf0']) : ['#a86a2a', '#d0943a'];
          b.koy(xx, y, c[1]); b.koy(xx + (i % 2 ? -1 : 1), y, c[0]); b.koy(xx, y + 1, c[0]);
        }
      }, '#3a2618'));
    },
  },
  /** Kapi ustunde kucuk levha: kase (buharli corba) ya da filiz (tohumcu). */
  levha: {
    sira: 'on',
    ciz(t, g, [simge = 'kase']) {
      const cx = g.kapi.x, y = g.kapi.KY - 12;
      parca(t, (b) => {
        dikdortgen(b, cx - 8, y, cx + 7, y + 8, (x, yy, i, j) => (j === 0 || i === 0 ? AHSAP[5] : j === 8 || i === 15 ? AHSAP[2] : AHSAP[4]));
        if (simge === 'kase') {
          satir(b, y + 5, cx - 4, cx + 3, '#efe4c8'); satir(b, y + 6, cx - 3, cx + 2, '#cdbd98'); satir(b, y + 4, cx - 4, cx + 3, '#c0453a');
          [[-2, 3], [-1, 2], [-2, 1], [1, 3], [2, 2], [1, 1]].forEach(([dx, dy]) => b.koy(cx + dx, y + dy, '#fffaf0'));
        } else {
          satir(b, y + 6, cx - 3, cx + 2, '#6e4426'); satir(b, y + 5, cx - 2, cx + 1, '#8a5a32');            // toprak
          for (let j = 2; j <= 5; j++) b.koy(cx - 1, y + j, YAPRAK[1]);
          b.koy(cx - 2, y + 2, YAPRAK[2]); b.koy(cx - 3, y + 1, YAPRAK[2]); b.koy(cx - 2, y + 1, YAPRAK[1]);
          b.koy(cx, y + 3, YAPRAK[2]); b.koy(cx + 1, y + 2, YAPRAK[2]); b.koy(cx, y + 2, YAPRAK[1]);
        }
      });
    },
  },
  // --- Tohumcu ----------------------------------------------------------------
  saksilar: {
    sira: 'on',
    ciz(t, g, xs) {
      const renkler = [[CICEK[3], CICEK[4]], [CICEK[0], CICEK[2]], [CICEK[1], '#f6cf6a'], [CICEK[5], '#f6c84a']];
      xs.map(Number).forEach((x, i) => saksiKoy(t, x, g.Y1 + 1, renkler[i % renkler.length]));
    },
  },
  cuvallar: {
    sira: 'on',
    ciz(t, g, xs) {
      const tohum = [['#e0b040', '#b88424', '#f4d070'], ['#8a5a32', '#5e3a20', '#b07a48'], ['#7ab04a', '#4e7e32', '#a6d474']];
      xs.map(Number).forEach((x, i) => cuval(t, x, g.Y1 + 1, tohum[i % tohum.length]));
    },
  },
  /** Duvar kosesinden tirmanan sarmasik. */
  sarmasik: {
    sira: 'govde',
    ciz(b, g, [xs]) {
      const x0 = sayi(xs, g.X0);
      for (let y = g.Y0 + 4; y < g.Y1 - 4; y++) {
        const x = x0 + Math.round(Math.sin(y * 0.5) * 1.5) + 2;
        b.koy(x, y, YAPRAK[0]);
        if (hash(x, y, 95) < 0.7) { const yon = y % 2 ? 1 : -1; b.koy(x + yon, y, YAPRAK[1]); if (hash(x, y, 96) < 0.5) b.koy(x + 2 * yon, y, YAPRAK[2]); }
        if (hash(x, y, 97) < 0.12) b.koy(x + 1, y, CICEK[4]);
      }
    },
  },
  // --- Kiralik dukkanlar / atolye --------------------------------------------
  /** Bos tabela tahtasi: duvara cakili, kirac adini bekliyor. */
  bosTabela: {
    sira: 'on',
    ciz(t, g, [x0s, x1s, ys]) {
      const x0 = sayi(x0s), x1 = sayi(x1s), y = sayi(ys, g.Y0 + 4);
      parca(t, (b) => {
        dikdortgen(b, x0, y, x1, y + 7, (x, yy, i, j) => (j === 0 ? AHSAP[5] : j === 7 ? AHSAP[2] : j === 3 ? AHSAP[3] : i === 0 ? AHSAP[5]
          : hash(x, yy, 99) < 0.06 ? AHSAP[3] : AHSAP[4]));
        [x0 + 2, x1 - 2].forEach((x) => { b.koy(x, y + 2, DEMIR[3]); b.koy(x, y + 5, DEMIR[3]); });
      });
    },
  },
  /** Sundurmali odun yigini (binanin yaninda). */
  odunluk: {
    sira: 'on',
    ciz(t, g, [x0s, x1s], tr) {
      const x0 = sayi(x0s), x1 = sayi(x1s), Y1 = g.Y1, P = CATI_PALET[tr.cati].renk, ust = Y1 - 26;
      parca(t, (b) => {
        [x0 + 1, x1 - 2].forEach((px) => { for (let y = ust + 3; y < Y1; y++) { b.koy(px, y, AHSAP[4]); b.koy(px + 1, y, AHSAP[2]); } });
        dikdortgen(b, x0 + 3, ust + 6, x1 - 3, Y1 - 1, AHSAP[0]);                       // golgeli ic
        for (let sira = 0; ; sira++) {                                                    // kaydirmali kutuk uclari
          const cy = Y1 - 3 - sira * 4.4; if (cy < ust + 9) break;
          for (let cx = x0 + 6 + (sira % 2) * 2.5; cx <= x1 - 5; cx += 5) {
            const r = 2.3 + hash(Math.round(cx), sira, 61) * 0.5;
            for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
              const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > r) continue;
              b.koy(x, y, d > r - 0.8 ? (x + 0.5 < cx && y + 0.5 < cy ? AHSAP[3] : AHSAP[2]) : d > r * 0.55 ? KESIK[2] : d > r * 0.25 ? KESIK[1] : KESIK[0]);
            }
          }
        }
        for (let y = ust; y < ust + 6; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
          const r = y - ust; b.koy(x, y, r === 5 ? P[0] : r % 3 === 2 || (x + (r > 2 ? 3 : 0)) % 6 === 0 ? P[1] : x < x0 + 6 ? P[3] : P[2]);
        }
        satir(b, ust, x0, x1, P[4]);
      });
      g.tabanX = [g.tabanX[0], Math.max(g.tabanX[1], x1 + 2)];
    },
  },
  /** Kutuge saplanmis balta. */
  balta: {
    sira: 'on',
    ciz(t, g, [xs]) {
      const x = sayi(xs), y = g.Y1 + 1;
      t.bas(golgesiz(N.kutuk()), x - 10, y - 15);
      parca(t, (b) => {
        cizgi(b, x - 1, y - 11, x + 5, y - 19, (i) => (i % 2 ? AHSAP[3] : AHSAP[4]));
        dikdortgen(b, x - 4, y - 12, x, y - 10, (xx, yy, i, j) => (j === 0 ? TAS[5] : i === 0 ? TAS[4] : TAS[3]));
      });
    },
  },
  /** Kulube feneri (kontursuz, isik): x, y = kolun ucu. */
  fener: {
    sira: 'isik',
    ciz(t, g, [xs, ys]) { duvarFeneri(t, sayi(xs), sayi(ys, g.kapi.KY + 4)); },
  },
};

// ---------------------------------------------------------------------------
// BINA
// ---------------------------------------------------------------------------
export function bina(tr) {
  const g = geometri(tr), t = new Tuval(g.W, g.H);
  const ekler = (tr.ekler || []).map((e) => { const [ad, ...arg] = e.split(':'); if (!EKLER[ad]) throw new Error(`bilinmeyen bina eki: ${ad}`); return { ad, arg }; });
  const sira = (s) => ekler.filter((e) => EKLER[e.ad].sira === s);
  // yer golgesi (kulube): duvar boyunca yassi elips
  const rx = (g.tabanX[1] - g.tabanX[0]) / 2 + 2;
  for (let y = g.Y1 - 2; y < g.H - 1; y++) for (let x = 0; x < g.W; x++) {
    const dx = (x + 0.5 - g.W / 2) / Math.min(rx, g.W / 2 - 4), dy = (y + 0.5 - (g.Y1 + 2.5)) / 4;
    if (dx * dx + dy * dy <= 1) t.koy(x, y, YER_GOLGE);
  }
  sira('arka').forEach((e) => EKLER[e.ad].ciz(t, g, e.arg, tr));
  parca(t, (b) => {
    duvarlar(b, g, tr);
    sira('govde').forEach((e) => EKLER[e.ad].ciz(b, g, e.arg, tr));
    kapiCiz(b, g, tr);
    (tr.pencereler || []).forEach((p) => pencereCiz(b, g, p, tr));
    cati(b, g, tr);
    sira('govdeSonu').forEach((e) => EKLER[e.ad].ciz(b, g, e.arg, tr));
    if (tr.baca) bacaCiz(b, tr.baca);
  });
  sira('on').forEach((e) => EKLER[e.ad].ciz(t, g, e.arg, tr));
  sira('isik').forEach((e) => EKLER[e.ad].ciz(t, g, e.arg, tr));
  const [tx0, tx1] = g.tabanX;
  return {
    tuval: t, kapiX: g.kapiX, kapiY: g.kapiY, baca: g.baca,
    taban: `${tx0 - g.W / 2},${g.tabanUst - g.H},${tx1 - tx0},${g.Y1 + 1 - g.tabanUst}`,
    derinlik: g.H - g.Y1,
  };
}

// ===========================================================================
// YENI SUSLER
// ===========================================================================
/** "Yol kapali" engeli: iki direk arasinda capraz tahta (X), ustte kirmizi-beyaz serit tahtasi; yazisiz. */
export function bariyer() {
  const W = 36, H = 24, t = new Tuval(W, H), R = TENTE.slice(0, 3), A = TENTE.slice(3, 6);
  N.golge(t, 18, 21.5, 16, 1.8, 80);
  parca(t, (b) => {                                                                     // capraz tahtalar
    cizgi(b, 6, 19, 29, 11, AHSAP[4]); cizgi(b, 6, 20, 29, 12, AHSAP[2]);
    cizgi(b, 6, 11, 29, 19, AHSAP[3]); cizgi(b, 6, 12, 29, 20, AHSAP[1]);
  });
  parca(t, (b) => {                                                                     // direkler ve ayaklari
    [4, 30].forEach((x) => {
      for (let y = 8; y <= 20; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); }
      satir(b, 20, x - 2, x + 3, (xx) => (xx < x ? AHSAP[4] : AHSAP[3])); satir(b, 21, x - 2, x + 3, AHSAP[1]);
    });
  });
  parca(t, (b) => {                                                                     // serit tahtasi
    for (let y = 4; y <= 9; y++) for (let x = 1; x <= 34; x++) {
      const s2 = Math.floor((x + y) / 4) % 2 ? A : R, j = y - 4;
      b.koy(x, y, j === 0 ? s2[2] : j === 5 ? s2[0] : x === 1 ? s2[2] : s2[1]);
    }
    [3, 32].forEach((x) => { b.koy(x, 6, DEMIR[3]); b.koy(x, 7, DEMIR[1]); });            // civiler
  });
  return t;
}

/** Dikey cit parcasi (agil ve bahce kenarlari): ust uste konunca kesintisiz kusak, altta direk. */
export function citDik() {
  const W = 16, H = 16, t = new Tuval(W, H), f = new Tuval(W, H), A = ['#5a3a27', '#8a5d3d', '#a8784f'];
  for (let y = 0; y < 16; y++) { t.koy(10, y, [22, 32, 24, 70]); if (y % 2) t.koy(11, y, [22, 32, 24, 50]); }   // saga dusen golge
  for (let x = 5; x <= 11; x++) t.koy(x, 15, [22, 32, 24, x % 2 ? 80 : 60]);
  for (let y = 0; y < 16; y++) { f.koy(7, y, A[2]); f.koy(8, y, A[1]); }                                     // kusak (yandan iki kusak ust uste)
  for (let y = 4; y <= 14; y++) { f.koy(6, y, A[2]); f.koy(7, y, y === 4 ? A[2] : A[2]); f.koy(8, y, A[1]); f.koy(9, y, A[0]); }
  f.koy(7, 4, '#c8986a'); f.koy(6, 4, '#c8986a');
  f.kontur('#2e1d14');
  t.bas(f, 0, 0);
  return t;
}
