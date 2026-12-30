// Toplanacaklar: dort maden (dolu ve kazilmis), balik yeri, ay mantari; magaranin kristali ve mantari.
// Tarz kaynak.js ile ayni: palet, dama gecis, sol-ust isik, 1 px INK kontur, yumusak yer golgesi.
import { Tuval, hash, hex } from './firca.js';
import { golge } from './nesne.js';
import { BOZ, kaya } from './yer/ortak.js';
import { parca } from './kaynak.js';

// Paletler koyudan aciga
const AK = ['#4a4854', '#6f6d7a', '#96949f', '#bab8c2', '#d9d7de', '#f3f2f5'];
const KIR = ['#33313a', '#4a4853', '#666470', '#827f8b', '#a19eaa', '#c0bdc8'];
const BAKIR = ['#5f2620', '#94402a', '#c4623a', '#e58b57', '#ffc9a0'];
const PATINA = ['#1f5f55', '#338a76', '#58b797', '#9be0be'];
const KOMUR = ['#0f0d15', '#1b1923', '#2a2834', '#434153', '#7d7f9a', '#d5dcf2'];
const DEMIR = ['#40161a', '#64201f', '#8c2f25', '#b04632', '#d4714e'];

/** Cevherin kendi renkleri (test: dort maden renkle ayrilir). */
export const CEVHER = { stone: AK.slice(2), copper: [...BAKIR, ...PATINA], coal: KOMUR, iron: DEMIR };

const icinde = (x, y, p) => {
  let ic = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) ic = !ic;
  }
  return ic;
};
/**
 * Kirik tas: duz yuzler. yuzler [cokgen, renk sirasi, dususu, palet?]; sonraki oncekinin ustune biner.
 * Yuz yukaridan asagi `dususu` kadar koyulasir (gecis damali), sol-ust kenari parlar, iki yuzun
 * arasinda catlak kalir.
 */
function kirikTas(b, yuzler, P) {
  const W = b.w, H = b.h, kim = new Int8Array(W * H).fill(-1), al = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : kim[y * W + x]);
  const sinir = yuzler.map(([p]) => [Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))]);
  yuzler.forEach(([p], i) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (icinde(x + 0.5, y + 0.5, p)) kim[y * W + x] = i; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = al(x, y); if (k < 0) continue;
    const [, sira, dusus = 0, ozel] = yuzler[k], R = ozel ?? P, [y0, y1] = sinir[k];
    let v = sira - dusus * (y + 0.5 - y0) / (y1 - y0);
    const f = v - Math.floor(v);
    if (f > 0.42 && f < 0.58) v = Math.floor(v) + ((x + y) % 2);
    v = Math.round(v);
    const sag = al(x + 1, y), alt = al(x, y + 1), ust = al(x, y - 1), sol = al(x - 1, y);
    if ((sag !== k && sag >= 0 && yuzler[sag][1] >= sira - 1) || (alt !== k && alt >= 0 && yuzler[alt][1] >= sira - 1)) v -= 2;
    else if (ust < 0 || sol < 0 || (ust !== k && yuzler[ust][1] <= sira)) v += 1;
    b.koy(x, y, R[Math.max(0, Math.min(R.length - 1, v))]);
  }
}

/** Kayanin yuzunde damar: kirik cizgi boyunca, kalinligi degisen serit; sol-ustu parlak, sag-alti koyu. */
function damar(b, noktalar, kal, P, tohum) {
  const W = b.w, H = b.h, ic = new Set(), k = (x, y) => y * W + x;
  for (let i = 0; i + 1 < noktalar.length; i++) {
    const [x0, y0] = noktalar[i], [x1, y1] = noktalar[i + 1], L = Math.hypot(x1 - x0, y1 - y0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!b.dolu(x, y)) continue;
      const u = Math.max(0, Math.min(L, ((x + 0.5 - x0) * (x1 - x0) + (y + 0.5 - y0) * (y1 - y0)) / L));
      const d = Math.hypot(x + 0.5 - x0 - (x1 - x0) * u / L, y + 0.5 - y0 - (y1 - y0) * u / L);
      if (d < kal * (0.62 + 0.76 * hash(Math.floor(u / 2.2), i, tohum))) ic.add(k(x, y));
    }
  }
  for (const q of ic) {
    const x = q % W, y = (q - x) / W, ust = !ic.has(q - W), sol = !ic.has(q - 1), alt = !ic.has(q + W), sag = !ic.has(q + 1);
    b.koy(x, y, P[(alt || sag) && !(ust && sol) ? 1 : ust || sol ? (hash(x, y, tohum + 1) < 0.35 ? 4 : 3) : hash(x, y, tohum + 2) < 0.2 ? 3 : 2]);
  }
}
/** Cokgenin disinda kalani siler: yuvarlak kayaya kirik, kosegen kenar verir. */
const yont = (b, p) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!icinde(x + 0.5, y + 0.5, p)) b.sil(x, y); };
/** Pas (patina): bakirin altindan asagi sizan yesil. [x, y, boy] sutunlari, yalniz kayanin ustune. */
const sizinti = (b, l) => l.forEach(([x, y, boy]) => { for (let j = 0; j < boy; j++) if (b.dolu(x, y + j)) b.koy(x, y + j, PATINA[j === boy - 1 ? 0 : j === 0 ? 3 : x % 2 ? 2 : 1]); });

/** Yerde kopmus kosegen parca: (x, y) sol alt, en x boy. */
const parcaTas = (t, x, y, en, boy, P) => parca(t, (b) => kirikTas(b, [
  [[[x, y + 1], [x, y - boy * 0.45], [x + en * 0.45, y - boy + 1], [x + en, y - boy * 0.4], [x + en, y + 1]], 2, 1],
  [[[x, y - boy * 0.45], [x + en * 0.45, y - boy + 1], [x + en, y - boy * 0.4], [x + en * 0.5, y - boy * 0.2]], 4],
], P));

export function tasYatagi() {
  const W = 36, H = 30, t = new Tuval(W, H), z = H - 4;                       // z: tasin son satiri
  golge(t, 18.5, H - 2.6, 16, 2.6, 88);
  parca(t, (b) => kirikTas(b, [
    // sol kutle
    [[[4, 27], [4, 18], [7, 12], [11, 8], [16, 9], [17, 14], [15, 18], [16, 27]], 3, 1],
    [[[7, 12], [11, 8], [16, 9], [14, 13], [9, 14]], 4],
    [[[4, 27], [4, 18], [7, 12], [9, 14], [9, 20], [7, 27]], 4, 1],
    [[[9, 20], [9, 14], [14, 13], [13, 19]], 3],
    // sag kutle: uzun, yarigin otesinde
    [[[18, 27], [18, 19], [21, 14], [20, 8], [24, 3], [28, 5], [31, 12], [32, 20], [31, 27]], 2, 1],
    [[[20, 8], [24, 3], [28, 5], [28, 9], [23, 11]], 4],
    [[[21, 14], [20, 8], [23, 11], [24, 18], [22, 27], [18, 27], [18, 19]], 4, 1],
    [[[28, 9], [28, 5], [31, 12], [32, 20], [31, 27], [27, 27], [27, 17]], 2, 1],
    // yarigin dibinde kopmus blok
    [[[11, 27], [11, 22], [14, 19], [19, 20], [21, 23], [20, 27]], 3, 1],
    [[[11, 22], [14, 19], [19, 20], [16, 23]], 4],
  ], AK));
  parcaTas(t, 3, z, 5, 4, AK); parcaTas(t, 25, z, 6, 5, AK);
  return t;
}
export function bakirDamari() {
  const W = 36, H = 28, t = new Tuval(W, H), z = H - 4;
  golge(t, 18.5, H - 2.6, 16, 2.6, 88);
  parca(t, (b) => {
    kaya(b, [[17, 15, 13, 10], [10, 19, 7, 6], [26, 18, 7, 7]], { P: BOZ, yuz: 8, tohum: 23, duz: z, yosun: 0 });
    damar(b, [[18, 14], [14, 19], [4, 21]], 1.4, BAKIR, 5);
    damar(b, [[20, 14], [23, 19], [31, 21]], 1.4, BAKIR, 6);
    damar(b, [[14, 19], [17, 25]], 1.1, BAKIR, 7);
  });
  parca(t, (b) => {
    kirikTas(b, [
      [[[8, 13], [10, 8], [15, 7], [18, 12], [15, 16], [10, 16]], 2, 1],
      [[[8, 13], [10, 8], [15, 7], [13, 11]], 4],
      [[[14, 11], [16, 4], [21, 2], [26, 6], [28, 11], [25, 16], [18, 17]], 2, 1],
      [[[14, 11], [16, 4], [21, 2], [20, 9], [17, 12]], 4],
      [[[21, 2], [26, 6], [25, 10], [20, 9]], 3],
      [[[25, 10], [26, 6], [28, 11], [25, 16], [22, 17]], 1],
    ], BAKIR);
  });
  // patina: bakirin alt kenarinda kabuk, altindan asagi sizan izler
  sizinti(t, [[9, 14, 3], [10, 14, 4], [11, 15, 2], [19, 16, 3], [20, 15, 5], [21, 15, 6], [22, 16, 3], [26, 13, 3], [27, 12, 5], [6, 21, 3], [7, 21, 2], [28, 21, 3], [29, 21, 2]]);
  [[22, 4], [23, 5], [24, 5], [12, 9], [23, 6]].forEach(([x, y], i) => t.koy(x, y, PATINA[i % 3 ? 2 : 3]));
  parcaTas(t, 26, z, 6, 5, BAKIR);
  return t;
}
export function komurDamari() {
  const W = 38, H = 25, t = new Tuval(W, H), z = H - 4;
  golge(t, 19.5, H - 2.6, 17, 2.6, 88);
  parca(t, (b) => kirikTas(b, [
    [[[4, 22], [3, 16], [7, 10], [13, 9], [14, 22]], 3, 1],
    [[[7, 10], [13, 9], [12, 13], [6, 14]], 4],
    [[[25, 22], [26, 9], [31, 11], [35, 17], [34, 22]], 2, 1],
    [[[26, 9], [31, 11], [35, 17], [29, 14]], 3],
    [[[9, 22], [8, 15], [11, 7], [15, 5], [16, 22]], 2, 1, KOMUR],
    [[[11, 7], [15, 5], [15, 11], [12, 14]], 3, 0, KOMUR],
    [[[8, 15], [11, 7], [12, 14], [11, 18]], 4, 1, KOMUR],
    [[[14, 22], [14, 9], [18, 2], [23, 6], [24, 22]], 2, 1, KOMUR],
    [[[14, 9], [18, 2], [18, 10], [16, 15]], 4, 0, KOMUR],
    [[[18, 2], [23, 6], [22, 12], [18, 10]], 2, 0, KOMUR],
    [[[21, 22], [22, 11], [27, 7], [30, 14], [29, 22]], 2, 1, KOMUR],
    [[[22, 11], [27, 7], [26, 12], [23, 16]], 4, 1, KOMUR],
    [[[27, 7], [30, 14], [29, 22], [26, 22], [26, 12]], 1, 1, KOMUR],
    [[[13, 22], [14, 16], [18, 13], [22, 17], [22, 22]], 2, 0, KOMUR],
    [[[14, 16], [18, 13], [18, 18], [14, 19]], 4, 1, KOMUR],
    [[[18, 13], [22, 17], [21, 19], [18, 18]], 3, 0, KOMUR],
  ], KIR));
  [[17, 5], [16, 7], [25, 10], [10, 11], [16, 15], [12, 9]].forEach(([x, y]) => t.koy(x, y, KOMUR[5]));     // cam gibi parilti
  parcaTas(t, 5, z, 5, 4, KOMUR); parcaTas(t, 27, z, 6, 4, KOMUR);
  return t;
}
export function demirDamari() {
  const W = 36, H = 36, t = new Tuval(W, H), z = H - 4;
  golge(t, 18.5, H - 2.6, 16, 2.6, 88);
  parca(t, (b) => {
    kaya(b, [[19, 14, 10, 13], [20, 21, 11, 11], [10, 25, 7, 9], [26, 27, 7, 7]], { P: BOZ, yuz: 8, tohum: 41, duz: z, yosun: 0 });
    yont(b, [[3, 34], [3, 24], [7, 17], [10, 16], [12, 8], [17, 2], [21, 3], [26, 9], [27, 16], [31, 20], [33, 26], [33, 34]]);
    damar(b, [[16, 2], [20, 9], [16, 17], [21, 24], [18, 33]], 2, DEMIR, 8);
    damar(b, [[20, 9], [28, 13]], 1.6, DEMIR, 9);
    damar(b, [[16, 17], [9, 20], [4, 27]], 1.9, DEMIR, 10);
    damar(b, [[21, 24], [32, 26]], 1.8, DEMIR, 11);
  });
  parcaTas(t, 4, z, 7, 5, DEMIR); parcaTas(t, 26, z, 5, 4, DEMIR);
  return t;
}

/**
 * Kazilmis damar: ayni tabanin kirik dibi, ortasi oyulmus. Tabandan yukari px, x0'dan x1'e esit aralikli:
 * ust arka agzin kirik kenari, on on agzin kenari. Aralarinda karanlik cukur kalir.
 */
function kirikDip(b, z, x0, x1, ust, on, P) {
  const kenar = (l, pay = 0) => l.map((h, i) => [x0 + pay + (x1 - x0 - 2 * pay) * i / (l.length - 1), z + 1 - h + pay]);
  kirikTas(b, [
    [[[x0, z + 1], ...kenar(ust), [x1, z + 1]], 3, 1],
    [[[x0 + 3, z + 1], ...kenar(ust, 3), [x1 - 3, z + 1]], 0, 0, [P[0], P[0], P[1]]],
    [[[x0, z + 1], ...kenar(on), [x1, z + 1]], 4, 2],
  ], P);
}
export function tasBos() {
  const W = 36, H = 17, t = new Tuval(W, H), z = H - 4;
  golge(t, 18.5, H - 2.6, 16, 2.6, 88);
  parca(t, (b) => { kirikDip(b, z, 4, 17, [6, 10, 9, 11, 7], [6, 4, 5, 3, 5], AK); kirikDip(b, z, 18, 32, [8, 12, 10, 11, 6], [5, 3, 5, 4, 6], AK); });
  parcaTas(t, 14, z, 6, 5, AK); parcaTas(t, 3, z, 4, 3, AK); parcaTas(t, 27, z, 5, 4, AK);
  return t;
}
export function bakirBos() {
  const W = 36, H = 17, t = new Tuval(W, H), z = H - 4;
  golge(t, 18.5, H - 2.6, 16, 2.6, 88);
  parca(t, (b) => {
    kirikDip(b, z, 4, 33, [6, 10, 12, 10, 11, 12, 9, 6], [6, 5, 4, 5, 3, 4, 5, 6], BOZ);
    damar(b, [[7, 5], [12, 4]], 1, BAKIR, 5); damar(b, [[24, 4], [29, 7]], 1, BAKIR, 7);
  });
  sizinti(t, [[8, 7, 2], [11, 11, 2], [12, 11, 3], [27, 8, 2], [28, 8, 4], [29, 9, 2]]);
  parcaTas(t, 4, z, 5, 4, BOZ); parcaTas(t, 28, z, 4, 3, BAKIR);
  return t;
}
export function komurBos() {
  const W = 38, H = 15, t = new Tuval(W, H), z = H - 4;
  golge(t, 19.5, H - 2.6, 17, 2.6, 88);
  parca(t, (b) => {
    kirikDip(b, z, 4, 35, [5, 8, 10, 9, 10, 9, 10, 8, 5], [5, 4, 5, 3, 4, 3, 5, 4, 5], KIR);
    kirikTas(b, [[[[12, 6], [15, 3], [18, 5], [21, 2], [24, 5], [27, 7], [22, 9], [15, 9]], 2, 1], [[[12, 6], [15, 3], [16, 6]], 4], [[[18, 5], [21, 2], [21, 6]], 4]], KOMUR);
  });
  parcaTas(t, 6, z, 5, 4, KOMUR); parcaTas(t, 26, z, 5, 4, KOMUR); parcaTas(t, 17, z, 4, 3, KOMUR);
  return t;
}
export function demirBos() {
  const W = 36, H = 19, t = new Tuval(W, H), z = H - 4;
  golge(t, 18.5, H - 2.6, 16, 2.6, 88);
  parca(t, (b) => {
    kirikDip(b, z, 3, 33, [6, 9, 11, 14, 12, 13, 10, 6], [6, 5, 6, 4, 5, 3, 5, 6], BOZ);
    damar(b, [[14, 2], [12, 6]], 1.2, DEMIR, 5); damar(b, [[22, 3], [29, 10]], 1.1, DEMIR, 6); damar(b, [[10, 11], [12, 16]], 1, DEMIR, 7);
  });
  parcaTas(t, 4, z, 5, 4, DEMIR); parcaTas(t, 25, z, 6, 4, BOZ);
  return t;
}

// ---------------------------------------------------------------------------
// BALIK YERI: suyun ustunde yari saydam halka ve kabarcik, altinda balik golgesi. Govde yok, kontur
// yok, yer golgesi yok; en opak piksel bile suyu gosterir. Dort kare: halkalar yayilir, kabarcik
// yukselip patlar, balik kuyruk sallar.
// ---------------------------------------------------------------------------
const SU_K = [16, 50, 86], SU_A = [190, 228, 246], SU_B = [240, 252, 255];
/** Yassi halka: on (alt) yay parlak, arka yay soluk; ara ara kopuk. */
function halka(t, ox, cx, cy, rx, alfa, tohum) {
  const n = Math.ceil(rx * 7), gor = new Set();
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, x = Math.round(cx + Math.cos(a) * rx - 0.5), y = Math.round(cy + Math.sin(a) * rx * 0.42 - 0.5), k = `${x},${y}`;
    if (gor.has(k)) continue;
    gor.add(k);
    if (hash(Math.floor(a * 2.6), tohum, 5) < 0.2) continue;
    const on = Math.sin(a) > 0.15;
    t.koy(ox + x, y, [...(on ? SU_B : SU_A), Math.round(alfa * (on ? 1 : 0.7))]);
    if (on && Math.abs(Math.cos(a)) < 0.8 && !t.dolu(ox + x, y + 1)) t.koy(ox + x, y + 1, [...SU_K, Math.round(alfa * 0.45)]);
  }
}
// Sola bakan balik golgesi: iri bas, incelen govde, catal kuyruk (kareler arasi kuyruk sallanir)
const BALIK = [
  ['...sssss.....s.', '.sssssssss..ss.', 'sssssssssssss..', '.sssssssss..ss.', '...ssss......s.'],
  ['...sssss....ss.', '.sssssssss..ss.', 'sssssssssssss..', '.sssssssss..s..', '...ssss........'],
  ['...sssss.....s.', '.sssssssss..ss.', 'sssssssssssss..', '.sssssssss..ss.', '...ssss......s.'],
  ['...sssss.......', '.sssssssss..s..', 'sssssssssssss..', '.sssssssss..ss.', '...ssss.....ss.'],
];
const KABARCIK = { b: [...SU_A, 200], B: [...SU_B, 240], i: [...SU_A, 90] };
export const BALIK_KARE = 4;
export function balikYeri() {
  const W = 30, H = 16, t = new Tuval(W * BALIK_KARE, H), R = [9.4, 10.8, 12.2, 13.6], A = [215, 170, 120, 70];
  for (let k = 0; k < BALIK_KARE; k++) {
    const ox = k * W, dis = (k + 2) % 4;
    t.izgara(BALIK[k], { s: [...SU_K, 150] }, ox + 8, 7);
    for (let x = 12; x < 16; x++) t.koy(ox + x, 7, [...SU_A, 60]);                          // sirtta isik
    halka(t, ox, 15, 9, R[k], A[k], 3);
    halka(t, ox, 15, 9, R[dis], A[dis], 8);
    // agzindan yukselen kabarciklar: 3 kare yukselir, dorduncude patlar
    const y = 5 - k * 2;
    if (k < 3) t.izgara(['.b.', 'Bib', '.b.'], KABARCIK, ox + 6, y); else t.izgara(['b.b', '...', 'b.b'], KABARCIK, ox + 6, 0);
    t.izgara(['B'], KABARCIK, ox + 10, [3, 1, 6, 5][k]);
  }
  return t;
}
export function balikBos() {
  const W = 30, H = 16, t = new Tuval(W, H);
  halka(t, 0, 15, 9, 6.5, 100, 4); halka(t, 0, 15, 9, 11.8, 65, 8);
  return t;
}

// ---------------------------------------------------------------------------
// AY MANTARI: geceleyin kendi isigini veren uc mantar. MANTAR_ISIK renkleri ve HALE pikselleri yuzey
// maskesinde EMIT: gece perdesi onlari karartmaz. Toplanmisinda o renklerden yoktur.
// ---------------------------------------------------------------------------
export const MANTAR_ISIK = ['#2f8f9c', '#4cc4c0', '#86ecd9', '#d2fff2'];
export const HALE = '#6fe6dc';
const SAP = ['#5f7f8c', '#a5c4c8', '#dcecea'];
const SONUK = { K: '#f2f7f0', k: '#c3d6d3', a: SAP[2], b: SAP[1], c: SAP[0], T: '#6f9aa0', t: '#4d7680', u: '#38596a' };
/** Tek mantar: (x, y) sapin dibi, boy sap, r sapka yaricapi, egim sapkanin yana kaymasi. */
function mantarCiz(b, x, y, boy, r, egim) {
  for (let j = 0; j < boy; j++) { const xx = x + Math.round(egim * (j / boy) ** 2); b.koy(xx, y - j, SAP[2]); b.koy(xx + 1, y - j, SAP[j < 2 ? 0 : 1]); }
  const cx = x + 1 + egim, alt = y - boy + 1, yk = Math.round(r * 0.95);
  for (let yy = alt - yk; yy <= alt; yy++) for (let xx = Math.floor(cx - r); xx < cx + r; xx++) {
    const dx = (xx + 0.5 - cx) / r, dy = (alt + 0.5 - yy) / (yk + 0.5);
    if (dx * dx + dy * dy > 1.02) continue;
    const v = 0.42 - dx * 0.4 + dy * 0.42 + ((xx + yy) % 2 ? 0.05 : -0.05);
    b.koy(xx, yy, yy === alt ? MANTAR_ISIK[Math.abs(dx) < 0.72 ? 3 : 1] : MANTAR_ISIK[v > 0.78 ? 3 : v > 0.5 ? 2 : v > 0.2 ? 1 : 0]);
  }
}
export function ayMantari() {
  const W = 26, H = 21, t = new Tuval(W, H), z = H - 4;
  golge(t, 13, H - 2.6, 9, 1.8, 80);
  const M = [[5, z - 1, 5, 3.5, -1], [18, z, 4, 3, 1], [11, z, 9, 5, 0]];
  // hale: sapkalarin cevresinde damali yumusak isik (mantarlardan once, alta)
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const d = Math.min(...M.map(([mx, my, boy, r, e]) => Math.hypot(x + 0.5 - mx - 1 - e, (y + 0.5 - (my - boy)) * 1.1) - r));
    if (d < 1.8 || (d < 3.6 && (x + y) % 2 === 0)) t.koy(x, y, [...hex(HALE).slice(0, 3), d < 1.8 ? 74 : 46]);
  }
  M.forEach((m) => parca(t, (b) => mantarCiz(b, ...m)));
  [[3, 4], [20, 3], [23, 9]].forEach(([x, y]) => t.koy(x, y, MANTAR_ISIK[3]));             // ucusan spor
  return t;
}
export function ayMantariBos() {
  const W = 22, H = 11, t = new Tuval(W, H), z = H - 4;
  golge(t, 11, H - 2.6, 7.5, 1.6, 80);
  // koparilmis saplar: ustleri acik kesik; yaninda henuz isimayan iki tomurcuk
  parca(t, (b) => b.izgara(['Kk', 'ab', 'ab', 'ac'], SONUK, 8, z - 3));
  parca(t, (b) => b.izgara(['Kk', 'ac'], SONUK, 4, z - 1));
  parca(t, (b) => b.izgara(['.Tt.', 'Tttu', '.ab.', '.ac.'], SONUK, 12, z - 3));
  parca(t, (b) => b.izgara(['Tt', 'ac'], SONUK, 17, z - 1));
  return t;
}

// ---------------------------------------------------------------------------
// MAGARA KRISTALI: uc ince parca, en cok 14x13 (buyugu goze batiyor). KRISTAL_ISIK renkleri yuzey
// maskesinde EMIT; cevreye vurdugu isik haritanin 'lights' katmanindan gelir. Kirik dibi sonuk.
// ---------------------------------------------------------------------------
const KR_KONTUR = '#16283f';
export const KRISTAL_ISIK = ['#2f5f8e', '#6aa6d2', '#aed8f0', '#e6f6ff', '#ffffff'];
// d golge, o orta, a acik, p parlak yuz, x parilti
const KR_RENK = Object.fromEntries([...'doapx'].map((h, i) => [h, KRISTAL_ISIK[i]]));
const SONUK_KR = { d: '#2c3a4e', o: '#47596e', a: '#6f8296' };
export function kristal() {
  const t = new Tuval(14, 13);
  golge(t, 7, 10.4, 6, 1.5, 80);
  parca(t, (b) => b.izgara([
    '......p.....',
    '.....ppo....',
    '.....pxo....',
    '..p..ppo....',
    '..pa.paod.p.',
    '..pod.aod.po',
    '...podaodpod',
    '...poapoopod',
    '..ppoappodod',
  ], KR_RENK, 1, 1), KR_KONTUR);
  return t;
}
export function kristalBos() {
  const t = new Tuval(14, 9);
  golge(t, 7, 6.4, 6, 1.5, 80);
  parca(t, (b) => b.izgara([
    '.....a......',
    '..a..aod....',
    '..aodaoo.a..',
    '.oooooooodo.',
  ], SONUK_KR, 1, 2), KR_KONTUR);
  return t;
}

// ---------------------------------------------------------------------------
// MAGARA MANTARI: boz kahve uc mantar, isiksiz. Toplanmisinda kesik saplar.
// ---------------------------------------------------------------------------
const KAHVE = ['#3d2c24', '#6b4c38', '#8f6b4b', '#b08c64', '#d3b68c'];
const SOLUK_SAP = ['#8d7c68', '#b9a78c', '#dccdb0'];
/** Tek mantar: (x, y) sapin sol dibi, boy sap yuksekligi, sapka satirlari ustten alta (harf = KAHVE). */
function kahveMantar(b, x, y, boy, sapka) {
  for (let j = 0; j < boy; j++) { b.koy(x, y - j, SOLUK_SAP[2]); b.koy(x + 1, y - j, SOLUK_SAP[j === boy - 1 ? 0 : 1]); }
  b.izgara(sapka, Object.fromEntries([...'abcde'].map((h, i) => [h, KAHVE[i]])), x + 1 - sapka[0].length / 2, y - boy - sapka.length + 1);
}
export function magaraMantari() {
  const W = 18, H = 14, t = new Tuval(W, H), z = H - 4;
  golge(t, 9, H - 2.6, 8, 1.6, 80);
  parca(t, (b) => kahveMantar(b, 8, z, 4, ['..eedc..', '.edddcc.', 'eddcccbb', 'aaaaaaaa']), KAHVE[0]);
  parca(t, (b) => kahveMantar(b, 3, z, 2, ['.ed.', 'edcb', 'aaaa']), KAHVE[0]);
  parca(t, (b) => kahveMantar(b, 13, z, 2, ['.dc.', 'ddcb', 'aaaa']), KAHVE[0]);
  return t;
}
export function magaraMantariBos() {
  const W = 18, H = 10, t = new Tuval(W, H), z = H - 4;
  golge(t, 9, H - 2.6, 8, 1.6, 80);
  // kesik sap: ustte acik renk kesik yuz, altinda sap
  const kesik = (x, boy) => parca(t, (b) => {
    for (let j = 0; j < boy; j++) { const ust = j === boy - 1; b.koy(x, z - j, ust ? KAHVE[4] : SOLUK_SAP[2]); b.koy(x + 1, z - j, ust ? KAHVE[3] : SOLUK_SAP[0]); }
  }, KAHVE[0]);
  kesik(8, 5); kesik(3, 3); kesik(13, 3);
  return t;
}
