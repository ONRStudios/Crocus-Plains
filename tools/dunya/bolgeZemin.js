/**
 * tools/dunya/bolgeZemin.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin zeminleri: orman tabani, bozkir, kayalik, toprak yol, tas
 * yol. 16 x 16 kose tabanli Wang karolari; duzen tools/dunya/bolgeDuzen.js'te,
 * uretici tools/gen-bolge-zemin.js. Gecis takimi arazi.js'teki takim().
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash, hex } from './firca.js';
import { PAL, takim } from './arazi.js';
import { orgu } from './tasOrgu.js';
import { wangId, renkHex, YUZEYSIZ } from './sinir.js';
import { BOLGE, bolgeId } from './bolgeDuzen.js';
import { TILE_COLORS } from '../../shared/tiles.js';

const K = 16;
const wrap = (v) => ((v % K) + K) % K;
/** Periyodik doku: f(t, p); p(x, y, renk) karo kenarindan tasani oteki kenara sarar. */
const doku = (f) => { const t = new Tuval(K, K); f(t, (x, y, c) => t.koy(wrap(x), wrap(y), c)); return t; };

const BOZ = ['#7f7238', '#9d8c46', '#b9a758', '#c4b263', '#d3c277', '#e8dc9e'];
const KYA = ['#6f675c', '#8a8174', '#a19888', '#ada492', '#bfb7a5', '#d6cfbf'];
const ORT = ['#2f5a34', '#3d713c', '#4c8743', '#54914a', '#66a355', '#7fb764'];
const YAPRAK = ['#8a5f34', '#b07a3c', '#6f5a34'];
const TASY = ['#6d655f', '#8b837b', '#a29a90', '#b3aba0', '#c6bfb2'], DERZ = ['#7d6446', '#8c7250'];

/* ------------------------------------------------------------- dolu dokular */
/** Bozkir: kuru ot. Taban sakin; tutamlar uzun ve yatik, arada ciplak toprak lekesi. */
const bozkir = (c) => doku((t, p) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const r = hash(x, y, 113 + c); t.koy(x, y, r < 0.05 ? BOZ[3] : r > 0.97 ? BOZ[1] : BOZ[2]); }
  const n = [2, 3, 2][c];
  for (let i = 0; i < n; i++) {
    const x = Math.floor(hash(i, 3, 150 + c) * K), y = Math.floor(hash(i, 7, 160 + c) * K), s = hash(i, 1, 170 + c) < 0.5 ? 1 : -1;
    p(x, y, BOZ[0]); p(x + 1, y, BOZ[1]); p(x + 2, y, BOZ[0]);
    p(x, y - 1, BOZ[1]); p(x + 1, y - 1, BOZ[4]); p(x + 2, y - 1, BOZ[1]);
    p(x + s, y - 2, BOZ[4]); p(x + 2 * s, y - 3, BOZ[5]); p(x + 1, y - 2, BOZ[4]);
  }
  if (c === 1) {
    for (const [a, b] of [[0, 0], [1, 0], [2, 0], [3, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2]]) p(10 + a, 4 + b, hash(a, b, 9) < 0.25 ? PAL.d1 : '#b9945c');
    p(11, 5, PAL.d3);
  }
});

/** Kayalik: cakilli tas duzluk, kisa catlaklar, cakillar. */
const kayalik = (c) => doku((t, p) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const r = hash(x, y, 213 + c); t.koy(x, y, r < 0.06 ? KYA[3] : r > 0.95 ? KYA[1] : KYA[2]); }
  const catlak = [[[2, 5], [3, 5], [4, 6], [5, 6], [6, 7]], [[10, 11], [11, 11], [12, 10], [13, 10]], [[5, 2], [5, 3], [6, 4], [7, 4], [8, 5], [9, 5]]][c];
  for (const [x, y] of catlak) { p(x, y, KYA[0]); p(x, y + 1, KYA[4]); }
  for (const [x, y] of [[[11, 3], [6, 12]], [[4, 4], [8, 7], [2, 13]], [[12, 11], [3, 9]]][c]) {
    p(x, y, KYA[4]); p(x + 1, y, KYA[3]); p(x, y + 1, KYA[1]); p(x + 1, y + 1, KYA[0]);
    if (c % 2) { p(x - 1, y, KYA[4]); p(x - 1, y + 1, KYA[1]); }
  }
});

/** Orman tabani: koyu cim, dokulmus yaprak, igne. */
const ormanTaban = (c) => doku((t, p) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) t.koy(x, y, hash(x, y, 313 + c) < 0.05 ? ORT[3] : ORT[2]);
  for (let i = 0; i < [2, 2, 3][c]; i++) {
    const x = Math.floor(hash(i, 3, 350 + c) * K), y = Math.floor(hash(i, 7, 360 + c) * K);
    p(x, y, ORT[1]); p(x + 1, y, ORT[1]); p(x, y - 1, ORT[4]); p(x + 1, y - 1, ORT[1]); p(x + 1, y - 2, ORT[4]);
  }
  for (let i = 0; i < [2, 1, 1][c]; i++) {
    const x = Math.floor(hash(i, 5, 370 + c) * K), y = Math.floor(hash(i, 2, 380 + c) * K);
    p(x, y, YAPRAK[i % 3]); p(x + 1, y, YAPRAK[(i + 1) % 3]);
  }
});

const toprak = doku((t) => {
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const r = hash(x, y, 22); t.koy(x, y, r < 0.035 ? PAL.d1 : r > 0.97 ? PAL.d3 : PAL.d2); }
});

/* ------------------------------------------------------------ gecis takimlari */
/** Ot sacakli kenar: en dis pikselin yarisi bos, ikinci sira yer yer koyu. */
const otKenari = (renk, tohum) => (x, y, ic, uz, c) => !ic ? null : uz === 1 ? (hash(x, y, tohum) < 0.5 ? null : renk) : uz === 2 && hash(x, y, tohum + 1) < 0.25 ? renk : c;

const TAKIM = {
  orman_taban: () => takim({ dokuB: ormanTaban(0), tohum: 141, kaba: 8, guc: 0.8, zguc: 1, ada: 30,       // kenar dama ile erir
    boya: (x, y, ic, uz, c) => !ic ? null : uz === 1 ? (x % 2 === 0 && y % 2 === 0 ? c : null) : uz === 2 ? ((x + y) % 2 ? c : null) : c }),
  bozkir: () => takim({ dokuB: bozkir(0), tohum: 121, kaba: 4, guc: 1.1, zguc: 1.2, ada: 6, boya: otKenari(BOZ[1], 122) }),
  kayalik: () => takim({ dokuB: kayalik(0), tohum: 131, kaba: 4, guc: 1.1, zguc: 1.2, ada: 6, boya: otKenari(KYA[1], 132) }),
  // Yol kenari notr: cim sacagi yok, alttaki zemin gorunur (bozkirda yesil sacak durmasin)
  toprak_yol: () => takim({ dokuB: toprak, tohum: 71,
    boya: (x, y, ic, uz, c) => !ic ? null : uz === 1 ? (hash(x, y, 72) < 0.42 ? null : PAL.d0) : uz === 2 ? (hash(x, y, 73) < 0.5 ? PAL.d1 : c) : c }),
};
const DOLU_DOKU = { orman_taban: ormanTaban, bozkir, kayalik };

/* ------------------------------------------------------------------ tas yol */
/* Duzensiz yassi taslar (periyodik orgu), aralari toprak. Kenarda taslar TEK TEK eksilir:
 * karo kenarini asan tasin var/yok karari yalniz o kenarin koselerine bakar, komsu karo
 * ayni karari verir. */
const YASSI = [[1, 2.5, 0.8], [7.5, 2, 0.4], [12.5, 4, 0.2], [4, 7.5, 0.6], [9.8, 8, 0.7], [15, 10, 0.5], [1.5, 13.2, 0.3], [7, 13.5, 0.8], [12.4, 14.5, 0.3]].map(([x, y, r], i) => ({ x, y, r, i }));
const YASSI_ORGU = orgu(YASSI, { dikey: K, esnek: 1.12 });
/** Tas basina: karonun dikey (sx) / yatay (sy) kenarini asiyor mu. */
const ASAN = YASSI.map((n) => {
  let sx = 0, sy = 0;
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const o = YASSI_ORGU(x, y); if (o.n !== n) continue; if (o.ox) sx = 1; if (o.oy) sy = 1; }
  return { sx, sy };
});

function tasYolKaro(bit, cesit) {
  const t = new Tuval(K, K), k = [bit & 1, (bit >> 1) & 1, (bit >> 2) & 1, (bit >> 3) & 1];
  const F = (x, y) => { const u = Math.min(1, Math.max(0, x / K)), v = Math.min(1, Math.max(0, y / K)); return (k[0] * (1 - u) + k[1] * u) * (1 - v) + (k[2] * (1 - u) + k[3] * u) * v; };
  /** Pikselin tasi ve o tas bu karoda dosenmis mi. */
  const bak = (x, y) => {
    const o = YASSI_ORGU(x, y), n = o.n, e = ASAN[n.i], kenar = e.sx || e.sy, cx = n.x + o.ox, cy = n.y + o.oy;
    const ex = e.sx ? (cx < K / 2 ? 0 : K) : cx, ey = e.sy ? (cy < K / 2 ? 0 : K) : cy;
    return { o, kenar, dosen: bit === 15 || F(ex, ey) + (hash(n.i, kenar ? 3 : 4 + cesit, 411) - 0.5) * (kenar ? 0.45 : 0.8) > 0.5 };
  };
  for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) {
    const { o, dosen, kenar } = bak(x, y);
    if (!dosen) { if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => bak(x + a, y + b).dosen) && hash(x, y, 416) < 0.55) t.koy(x, y, DERZ[0]); continue; }
    if (o.ara < 1.15) { t.koy(x, y, hash(x, y, 415) < 0.12 ? '#6f8148' : DERZ[hash(x, y, 417) < 0.4 ? 1 : 0]); continue; }
    let c = 2.6 + (hash(o.n.i, kenar ? 0 : cesit + 1, 421) - 0.5) * 1.5 - o.dy * 0.28 - o.dx * 0.12;
    if (hash(x, y, 423) < 0.06) c -= 0.8;
    t.koy(x, y, TASY[Math.max(0, Math.min(4, Math.round(c)))]);
  }
  return t;
}

/* -------------------------------------------------------------- resim, tsj */
/** Butun karo seti: 256 x 240. Sutun 0 (bos) cizilmez. */
export function bolgeZeminResmi() {
  const t = new Tuval(BOLGE.sutun * K, BOLGE.setler.length * BOLGE.cesit * K);
  const yeri = (set, bit, c) => { const id = bolgeId(set, bit, c); return [(id % BOLGE.sutun) * K, Math.floor(id / BOLGE.sutun) * K]; };
  for (const [set, uret] of Object.entries(TAKIM)) t.bas(uret(), ...yeri(set, 0, 0));
  for (const [set, dolu] of Object.entries(DOLU_DOKU)) for (let c = 0; c < BOLGE.cesit; c++) t.bas(dolu(c), ...yeri(set, 15, c));
  for (let c = 0; c < BOLGE.cesit; c++) for (let bit = 1; bit < 16; bit++) t.bas(tasYolKaro(bit, c), ...yeri('tas_yol', bit, c));
  return t;
}


/** Tiled tileset JSON'u (meadow_zemin bicimi). */
export function bolgeZeminTsj(resim) {
  const tiles = [];
  const wangsets = BOLGE.setler.map((set) => {
    const wangtiles = [];
    for (let c = 0; c < BOLGE.cesit; c++) for (let bit = 1; bit < 16; bit++) {
      const id = bolgeId(set, bit, c);
      tiles.push({ id, type: set });
      wangtiles.push({ tileid: id, wangid: wangId(bit) });
    }
    const temsil = bolgeId(set, 15, 0);
    return { name: set, type: 'corner', tile: temsil, colors: [{ name: set, color: renkHex(TILE_COLORS[set]), probability: 1, tile: temsil }], wangtiles };
  });
  return {
    type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'bolge_zemin',
    image: 'bolge_zemin.png', imagewidth: resim.w, imageheight: resim.h,
    tilewidth: K, tileheight: K, columns: BOLGE.sutun, tilecount: (resim.w / K) * (resim.h / K),
    margin: 0, spacing: 0, properties: YUZEYSIZ, tiles, wangsets,
  };
}
