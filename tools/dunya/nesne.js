// Dunya nesneleri - onaylanan taslaktan (kaynak/nesne.mjs + nesne2.mjs) tasinan cizim fonksiyonlari.
// Cizim kodu BIREBIR; yalniz ice aktarmalar degisti (cam sonradan yenilendi: camTepesi). Canlilar,
// efektler ve karakterler 3. ve 4. alt parcalarda tasinir. Her fonksiyon bir Tuval doner (kare kare
// yan yana serit). Agac yardimcilari (seritKur, govdeBoya, camAgaci, tepe, sallaBas) disa acik:
// buyuk bolgenin nesneleri (bolgeNesne.js) ayni kuralla cizilir.
import { Tuval, hash, hex } from './firca.js';

export const INK = '#2a1f24';
/** n karelik yan yana serit: ciz(tuval, karenin sol kenari, kare no). */
export const seritKur = (n, w, h, ciz) => { const t = new Tuval(w * n, h); for (let i = 0; i < n; i++) ciz(t, i * w, i); return t; };

// ---------------------------------------------------------------------------
// AGAC: tepe = tumsek disklerin birlesimi; her tumsek kendi sol-ust isigini alir.
// kareler: 3 (tepe 0 / -1 / +1 piksel yana; govde sabit) -> hafif sallanma
// ---------------------------------------------------------------------------
const YAPRAK = {
  mese: ['#22472c', '#335f35', '#477d3d', '#5f9c48', '#80bd5c', '#a6da7c'],
  pembe: ['#6a3450', '#8e4a6c', '#b4668a', '#d48aa9', '#eeb2c8', '#fbd9e5'],
};
export const GOVDE = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47'];
export function agac(tur = 'mese', tohum = 1) {
  const W = 44, H = 56, renk = YAPRAK[tur];
  return seritKur(3, W, H, (t, ox, kare) => {
    const kay = [0, -1, 1][kare];
    // golge (yere)
    for (let y = 46; y < 55; y++) for (let x = 6; x < 38; x++) {
      const dx = (x + 0.5 - 22) / 15, dy = (y + 0.5 - 50.5) / 4; if (dx * dx + dy * dy <= 1) t.koy(ox + x, y, [20, 36, 22, 80]);
    }
    // govde + kok
    const g = new Tuval(W, H);
    for (let y = 30; y < 50; y++) {
      const gen = y > 46 ? 9 : 6, x0 = 22 - Math.floor(gen / 2);
      for (let x = x0; x < x0 + gen; x++) {
        const i = x - x0; g.koy(x, y, i === 0 ? GOVDE[3] : i < gen / 2 ? GOVDE[2] : i === gen - 1 ? GOVDE[1] : GOVDE[2]);
        if (hash(x, y, 7) < 0.12) g.koy(x, y, GOVDE[1]);
      }
    }
    g.kontur(GOVDE[0]);
    t.bas(g, ox, 0);
    // tepe
    const tumsek = [[22, 22, 16, 13], [12, 22, 9, 8], [32, 21, 9, 8], [16, 13, 9, 8], [28, 12, 9, 8], [22, 9, 8, 7], [11, 28, 7, 6], [33, 28, 7, 6], [22, 30, 11, 6]];
    const c = new Tuval(W, H), kim = new Int8Array(W * H).fill(-1);
    tumsek.forEach(([cx, cy, rx, ry], i) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) kim[y * W + x] = i;
      }
    });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = kim[y * W + x]; if (i < 0) continue;
      const [cx, cy, rx, ry] = tumsek[i];
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      let isik = 0.62 - dx * 0.32 - dy * 0.55 - (y - 8) / 40 * 0.35;  // sol-ust parlak, alt koyu
      if (hash(x, y, tohum) < 0.18) isik += 0.12; else if (hash(x, y, tohum + 3) < 0.12) isik -= 0.12;  // yaprak dokusu
      const dama = (x + y) % 2 ? 0.06 : -0.06;                                                         // bant gecisi titreme
      const v = isik + dama;
      c.koy(x, y, v > 0.92 ? renk[5] : v > 0.7 ? renk[4] : v > 0.45 ? renk[3] : v > 0.2 ? renk[2] : renk[1]);
    }
    // kume ayrimi: arkadaki tumsegin, ondeki tumsegin hemen altinda kalan pikseli koyu
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
      const a = kim[y * W + x], u = kim[(y - 1) * W + x];
      if (a >= 0 && u > a) { c.koy(x, y, renk[1]); if (y + 1 < H && kim[(y + 1) * W + x] === a) c.koy(x, y + 1, renk[2]); }
    }
    // tepe altinda koyu gölge bandi (govdeye dusen)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c.dolu(x, y) && !c.dolu(x, y + 2)) c.koy(x, y, renk[1]);
    if (tur === 'mese') [[15, 17], [29, 15], [24, 25], [12, 26], [33, 24]].forEach(([x, y], i) => {   // elma
      if (i % 2 && tohum % 2) return; c.koy(x, y, '#d8483a'); c.koy(x + 1, y, '#e86a4f'); c.koy(x, y + 1, '#a8332c'); c.koy(x + 1, y + 1, '#c03d33');
    });
    c.kontur(renk[0]);
    // sallanma: tepenin ust yarisi kayar
    for (let y = 0; y < H; y++) {
      const k = y < 18 ? kay : 0;
      for (let x = 0; x < W; x++) { const p = c.al(x, y); if (p) t.koy(ox + x + k, y, p); }
    }
  });
}

// ---------------------------------------------------------------------------
// CAM: ust uste sarkik dal katlari. Her katin alt kenari disli, ustu isikli; alttaki kata
// ustteki katin golgesi duser. Kasabanin cami, kesilen cam (tree_pine), buyuk cam
// (bolgeNesne.js) ve orman sinirinin camlari (sinir.js camTepe) ayni piksel kuralini kullanir.
// ---------------------------------------------------------------------------
/** Cam yapragi, koyudan aciga; 0 kontur. */
export const CAM_YAPRAK = ['#14332c', '#1d4a38', '#2a6144', '#3b7a50', '#549462', '#7bb37a'];
const CAM_DIS = [0, 1.2, 2.4];                                                   // dal ucu, yani, arasi: alt kenar kac px kisalir
/**
 * Cam tepesinin piksel kurali -> (x, y) => CAM_YAPRAK sirasi 1..5, bos pikselde 0.
 *   kat  [[ust, alt, yari genislik], ...] EN ALT kattan tepeye (sonraki onun ustune biner)
 *   cx   govde ortasi (x). Doku x'ten okunur: 0'dan buyuk tut, dislerin yeri kaymasin.
 */
export function camTepesi(kat, cx, tohum = 1) {
  const altKenar = (x, i) => {
    const [, alt, yg] = kat[i], dis = Math.abs(((x + i * 2 + tohum) % 5) - 2);
    return alt + Math.abs((x - cx + 0.5) / yg) * 1.5 - CAM_DIS[dis] - (hash(x, i, tohum) < 0.3 ? 1 : 0);
  };
  const icinde = (x, y, i) => {
    const [ust, alt, yg] = kat[i];
    if (y < ust || y > alt + 2 || y > altKenar(x, i)) return false;
    return Math.abs(x + 0.5 - cx) <= Math.pow(Math.min(1, (y - ust) / (alt - ust)), 1.15) * yg + 0.8;
  };
  /** (x, y) i. katin hemen altinda, onun golgesinde mi? */
  const golgede = (x, y, i) => {
    const [, alt, yg] = kat[i], k = y - alt;
    return k >= 0 && k < 3 && Math.abs(x + 0.5 - cx) / yg < 0.95 && hash(x, y, 9) < 0.85 - k * 0.2;
  };
  return (x, y) => {
    let i = kat.length - 1; while (i >= 0 && !icinde(x, y, i)) i--;
    if (i < 0) return 0;
    for (let j = i + 1; j < kat.length; j++) if (golgede(x, y, j)) return 1;
    const [ust, alt, yg] = kat[i], dx = x + 0.5 - cx;
    let v = 3.1 - (dx / yg) * 1.3 - ((y - ust) / (alt - ust)) * 1.1;              // sol ust parlak
    if ((((x + (dx > 0 ? -y : y)) % 4) + 4) % 4 === 0) v += 0.7;                   // egik igne dallari
    if (hash(x, y, tohum + i) < 0.12) v += 0.6;
    if (y >= altKenar(x, i) - 1) v = Math.min(v, 1.4);                            // katin alt kenari koyu
    return Math.max(1, Math.min(5, Math.round(v)));
  };
}
/** Agac govdesi (kontursuz): dibe dogru iki satirda genisler, sol kenari isikli. */
export function govdeBoya(t, cx, ust, alt, yari, renk = GOVDE) {
  for (let y = ust; y <= alt; y++) {
    const h = yari + (y > alt - 2 ? 1 : 0) + (y > alt - 1 ? 1 : 0);
    for (let x = cx - h; x <= cx + h; x++) t.koy(x, y, hash(x, y >> 1, 7) < 0.14 || x === cx + h ? renk[1] : x === cx - h ? renk[3] : renk[2]);
  }
}
/** 3 kareli cam agaci. govde [ust, alt, yari]; yer: golge elipsi [cy, rx, ry]; esik: sallanan tepenin alt satiri. */
export function camAgaci({ W, H, kat, govde, yer, esik }, tohum = 1) {
  const cx = W / 2, renkSirasi = camTepesi(kat, cx, tohum), g = new Tuval(W, H), c = new Tuval(W, H);
  govdeBoya(g, cx, ...govde); g.kontur(GOVDE[0]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = renkSirasi(x, y); if (r) c.koy(x, y, CAM_YAPRAK[r]); }
  c.kontur(CAM_YAPRAK[0]);
  return seritKur(3, W, H, (t, ox, kare) => {
    golge(t, cx, ...yer, 80, ox);
    t.bas(g, ox, 0);
    sallaBas(t, c, ox, [0, -1, 1][kare], esik);
  });
}
export const cam = (tohum = 1) => camAgaci({
  W: 30, H: 52, kat: [[27, 41, 12.6], [20, 33, 11], [13, 26, 9], [7, 19, 7], [1, 12, 5]], govde: [37, 47, 1], yer: [47.5, 11, 3.2], esik: 17,
}, tohum);

// ---------------------------------------------------------------------------
// KULUBE: kiremit cati, siva duvar, kiris, isikli pencere, kapi, baca, cicek kutusu
// ---------------------------------------------------------------------------
// Olcu karaktere gore: kapi 22 px (karakter 20 px), pencereler omuz hizasinda.
export const KULUBE = { W: 88, H: 92, kapiX: 44, baca: [61, 6], pencere: [[24, 58], [64, 58]] };
// Kulubenin paletleri disa acik: binalar (bina.js) ayni siva, kiris ve temel tasini kullanir.
export const KULUBE_PALET = {
  SIVA: ['#cdb894', '#e3d3b0', '#f1e6cb'], KIRIS: ['#4a2f20', '#6b4530', '#8a5d3d', '#a8784f'], TAS: ['#5f5c68', '#807d8b', '#a5a2b0', '#c6c3cf'],
};
export function kulube() {
  const { W, H } = KULUBE, t = new Tuval(W, H);
  for (let y = 82; y < 91; y++) for (let x = 4; x < W - 4; x++) { const dx = (x + 0.5 - W / 2) / (W / 2 - 4), dy = (y + 0.5 - 86.5) / 4; if (dx * dx + dy * dy <= 1) t.koy(x, y, [20, 36, 22, 80]); }
  const b = new Tuval(W, H);
  const { SIVA, KIRIS, TAS } = KULUBE_PALET;
  const X0 = 12, X1 = 76, Y0 = 44, Y1 = 84;                                   // duvar
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    let c = x > X1 - 6 ? SIVA[0] : hash(x, y, 4) < 0.07 ? SIVA[0] : hash(x, y, 5) < 0.04 ? SIVA[2] : SIVA[1];
    if (y >= Y1 - 6) { const tasX = (x + ((y - (Y1 - 6)) >> 1) % 2 * 3) % 6, tasY = (y - (Y1 - 6)) % 3; c = tasX === 0 || tasY === 2 ? TAS[0] : y === Y1 - 6 ? TAS[3] : tasX === 1 ? TAS[2] : TAS[1]; }
    b.koy(x, y, c);
  }
  for (let x = X0; x < X1; x++) { b.koy(x, Y0, KIRIS[1]); b.koy(x, Y0 + 1, KIRIS[2]); b.koy(x, Y1 - 7, KIRIS[1]); }
  [X0, 32, 56, X1 - 1].forEach((x) => { for (let y = Y0; y < Y1 - 6; y++) { b.koy(x, y, x === X1 - 1 ? KIRIS[0] : KIRIS[1]); if (x !== X1 - 1) b.koy(x + 1, y, KIRIS[2]); } });
  // kapi: 12 en, 22 boy, ust kemer
  const KX = KULUBE.kapiX - 6, KY = Y1 - 22;
  for (let y = KY; y < Y1; y++) for (let x = KX; x < KX + 12; x++) {
    const ky = y - KY; if (ky < 2 && (x === KX || x === KX + 11)) continue; if (ky === 0 && (x === KX + 1 || x === KX + 10)) continue;
    const kenar = x === KX || x === KX + 11 || ky === 0 || (ky === 1 && (x === KX + 1 || x === KX + 10));
    b.koy(x, y, kenar ? KIRIS[0] : (x - KX) % 4 === 0 ? KIRIS[1] : x - KX < 3 ? KIRIS[3] : KIRIS[2]);
  }
  for (let y = KY + 2; y < KY + 9; y++) for (let x = KX + 4; x < KX + 8; x++) b.koy(x, y, y === KY + 2 || x === KX + 4 ? '#5a3a27' : '#f6d06a'); // kapi penceresi
  b.koy(KX + 9, KY + 13, '#f2cf62'); b.koy(KX + 9, KY + 14, '#a8812c');      // tokmak
  for (let x = KX - 2; x < KX + 14; x++) { b.koy(x, Y1, TAS[1]); b.koy(x, Y1 + 1, TAS[0]); }   // esik tasi
  // pencereler (sicak isik, cicek kutulu)
  KULUBE.pencere.forEach(([cx, cy]) => {
    for (let y = cy - 7; y < cy + 6; y++) for (let x = cx - 7; x < cx + 7; x++) {
      const kenar = x === cx - 7 || x === cx + 6 || y === cy - 7 || y === cy + 5, hac = x === cx || x === cx - 1 || y === cy - 1;
      b.koy(x, y, kenar ? KIRIS[0] : hac ? KIRIS[1] : y < cy - 3 ? '#fff4c8' : '#f6d06a');
    }
    for (let x = cx - 8; x < cx + 8; x++) { b.koy(x, cy + 6, KIRIS[2]); b.koy(x, cy + 7, KIRIS[1]); b.koy(x, cy + 8, KIRIS[0]); }
    [[-6, '#8f6fc9'], [-3, '#e9a93f'], [0, '#b9a0ec'], [3, '#e9a93f'], [5, '#8f6fc9']].forEach(([dx, c]) => {
      b.koy(cx + dx, cy + 5, '#4f8c3f'); b.koy(cx + dx, cy + 4, c); b.koy(cx + dx - 1, cy + 4, c); b.koy(cx + dx, cy + 3, c);
    });
  });
  // cati (kiremit sirasi, sol-ust isik)
  const CATI = ['#5c2420', '#7e332b', '#a2483a', '#c3634a', '#dd8762'];
  for (let y = 10; y < 46; y++) {
    const yg = Math.round(12 + (y - 10) * 0.92), x0 = W / 2 - yg - 4, x1 = W / 2 + yg + 4;
    for (let x = Math.max(2, x0); x < Math.min(W - 2, x1); x++) {
      const sira = Math.floor((y - 10) / 4), ofs = sira % 2 ? 3 : 0, alt = (y - 10) % 4 === 3, dikis = (x + ofs) % 6 === 0;
      let c = alt ? CATI[1] : dikis ? CATI[2] : x < W / 2 ? CATI[3] : CATI[2];
      if (!alt && (y - 10) % 4 === 0 && !dikis && x < W / 2 + 6) c = CATI[4];
      b.koy(x, y, c);
    }
  }
  for (let x = 8; x < W - 8; x++) b.koy(x, 46, CATI[0]);                      // sacak golgesi
  for (let y = 10; y < 13; y++) for (let x = W / 2 - 13; x < W / 2 + 13; x++) b.koy(x, y, y === 10 ? CATI[4] : CATI[3]); // mahya
  const [bx, by] = KULUBE.baca;                                                // baca
  for (let y = by; y < by + 16; y++) for (let x = bx - 4; x < bx + 4; x++) b.koy(x, y, y < by + 2 ? TAS[0] : ((x + (y >> 1)) % 3 ? TAS[1] : TAS[2]));
  b.kontur(INK);
  // fener (kapinin solu)
  b.koy(KX - 4, KY + 4, KIRIS[0]); b.koy(KX - 4, KY + 5, '#2a1f24'); b.kutu(KX - 5, KY + 6, 3, 4, '#f6d06a'); b.koy(KX - 4, KY + 7, '#fff4c8');
  t.bas(b, 0, 0);
  return t;
}
export function cali(meyve = true) {
  const W = 20, H = 16, t = new Tuval(W, H), c = ['#22472c', '#335f35', '#477d3d', '#5f9c48', '#80bd5c'];
  t.elips(10, 14, 8, 1.6, [20, 36, 22, 80]);
  const b = new Tuval(W, H);
  [[10, 8, 8, 6], [5, 9, 5, 4], [15, 9, 5, 4], [10, 5, 5, 4]].forEach(([cx, cy, rx, ry]) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy > 1) continue;
      const v = 0.6 - dx * 0.3 - dy * 0.5 + (hash(x, y, 8) < 0.15 ? 0.15 : 0);
      b.koy(x, y, v > 0.85 ? c[4] : v > 0.55 ? c[3] : v > 0.25 ? c[2] : c[1]);
    }
  });
  if (meyve) [[6, 8], [12, 6], [14, 10], [9, 11]].forEach(([x, y]) => { b.koy(x, y, '#5b3f9a'); b.koy(x + 1, y, '#7d5fc2'); b.koy(x, y + 1, '#3f2a6e'); });
  b.kontur(c[0]);
  t.bas(b, 0, 0);
  return t;
}
// ---------------------------------------------------------------------------
// SUSLER (3 kare ruzgar): ot, cigdem, safran, papatya, saz, nilufer, tas, mantar, cit
// ---------------------------------------------------------------------------
export function ot() {
  return seritKur(3, 9, 8, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    const yap = [[1, 7, -1], [3, 7, 0], [4, 6, 0], [5, 7, 1], [7, 7, 1]];
    yap.forEach(([x, y0, yon], i) => {
      const boy = [4, 6, 7, 5, 4][i];
      for (let j = 0; j < boy; j++) {
        const x2 = x + Math.round((yon + egim) * j / boy * 1.5);
        t.koy(ox + x2, y0 - j, j > boy - 2 ? '#c4ec8e' : j > boy - 4 ? '#84c460' : j === 0 ? '#2c5a30' : '#3f7a3c');
      }
    });
  });
}
function cicek(yaprak, orta) {
  return seritKur(3, 7, 10, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    for (let j = 0; j < 6; j++) t.koy(ox + 3 + (j > 3 ? egim : 0), 9 - j, j < 2 ? '#3f7a3c' : '#5a9a48');
    t.koy(ox + 2, 7, '#5a9a48'); t.koy(ox + 1, 6, '#74b65a');                       // yaprak
    const cx = 3 + egim, cy = 2;
    [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]].forEach(([a, b]) => t.koy(ox + cx + a, cy + b, yaprak[(a + b + 3) % yaprak.length]));
    t.koy(ox + cx, cy, orta);
  });
}
export const cigdem = () => cicek(['#5d4a86', '#8f6fc9', '#b9a0ec'], '#e9a93f');
export const safran = () => cicek(['#c9741f', '#e9a93f', '#f6cf6a'], '#d0524a');
export const papatya = () => cicek(['#e8e4d8', '#ffffff', '#f4f0e4'], '#f6c84a');
export function saz() {
  return seritKur(3, 9, 16, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    [[2, 13, 0], [4, 15, 1], [6, 11, 0]].forEach(([x, boy, kamis]) => {
      for (let j = 0; j < boy; j++) t.koy(ox + x + (j > boy - 5 ? egim : 0), 15 - j, j > boy - 3 ? '#8fbf5a' : '#4f8c3f');
      if (kamis) for (let j = 0; j < 3; j++) { t.koy(ox + x + egim, 15 - boy + 2 + j, '#7a4a2c'); t.koy(ox + x + egim + 1, 15 - boy + 2 + j, '#5a3420'); }
    });
  });
}
export function nilufer() {
  const t = new Tuval(14, 8);
  t.elips(7, 4.5, 6.5, 3.2, '#3f8a46'); t.elips(6.5, 4, 5, 2.4, '#5aa858');
  for (let i = 0; i < 4; i++) t.sil(7 + i, 4);                                       // yarik
  t.koy(4, 3, '#f3b6cc'); t.koy(5, 3, '#fbd9e5'); t.koy(4, 2, '#f3b6cc'); t.koy(5, 2, '#e88fb0'); t.koy(6, 3, '#f3b6cc');
  t.kontur('#24502c');
  return t;
}
export function tas(buyuk = false) {
  const W = buyuk ? 14 : 8, H = buyuk ? 10 : 6, t = new Tuval(W, H);
  t.elips(W / 2, H / 2 + 0.5, W / 2 - 1, H / 2 - 1, '#8f8d9c'); t.elips(W / 2 - 1, H / 2 - 0.5, W / 2 - 3, H / 2 - 2, '#b5b3c1');
  t.koy(W / 2 - 2, 2, '#d8d6e0');
  t.kontur('#4d4b58');
  return t;
}
export function mantar() {
  const t = new Tuval(8, 8);
  t.kutu(3, 4, 2, 3, '#efe2c4'); t.elips(4, 3, 3.5, 2.2, '#d0524a'); t.koy(2, 2, '#fff6e8'); t.koy(5, 1, '#fff6e8'); t.koy(4, 3, '#fff6e8');
  t.kontur('#3a1f22');
  return t;
}
export function cit() {
  const t = new Tuval(16, 16), f = new Tuval(16, 16);
  const A = ['#5a3a27', '#8a5d3d', '#a8784f'];
  for (let x = 0; x < 16; x++) { t.koy(x, 14, [22, 32, 24, 80]); if ((x + 15) % 2 === 0) t.koy(x, 15, [22, 32, 24, 60]); }  // temas golgesi
  [[1], [13]].forEach(([x]) => { for (let y = 2; y < 13; y++) { f.koy(x, y, A[2]); f.koy(x + 1, y, A[1]); } });
  [4, 8].forEach((y) => { for (let x = 0; x < 16; x++) { f.koy(x, y, A[2]); f.koy(x, y + 1, A[1]); } });
  f.kontur('#2e1d14');
  t.bas(f, 0, 0);
  return t;
}


// ===========================================================================
// 2. TUR: taslar, cakil, agac cesitleri, bahce esyalari, kopru
// ===========================================================================
const GOLGE = [22, 32, 24];
// yumusak golge: ic dolu, kenar dama
export function golge(t, cx, cy, rx, ry, a = 80, ox = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
    if (d <= 0.55 || (d <= 1 && (x + y) % 2 === 0)) t.koy(ox + x, y, [...GOLGE, a]);
  }
}
const elipsIc = (x, y, [cx, cy, rx, ry]) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
// Paletler disa acik (kaynak.js ve bina.js ayni tonlari kullanir).
export const AHSAP = ['#3a2519', '#5a3a27', '#7a5236', '#9a6c47', '#b88a5c', '#d2a878'];
export const TAS = ['#3b3a45', '#5c5a68', '#7b7988', '#9a98a6', '#bab8c4', '#dcdae2'];
export const YOSUN = ['#3f6b34', '#5a8a3f', '#7eae52', '#a3cc6a'];
export const KESIK = ['#a37c50', '#b8935f', '#d8b88a'];      // kesik agac yuzu halkalari
export const CATI = ['#5c2420', '#7e332b', '#a2483a', '#c3634a', '#dd8762'];

// ---------------------------------------------------------------------------
// TASLAR: tumsekli kaya (sol-ust isik, dama gecis, yosun sapka, catlak), cakil, basamak
// ---------------------------------------------------------------------------
export function kaya(tur = 'b') {
  const O = {
    b: { W: 28, H: 21, par: [[14, 11, 10, 7.5], [7.5, 13, 6, 5], [20, 13, 6.5, 5.5], [12.5, 8, 7, 5.5]], yosun: true, catlak: [[15, 5], [15, 6], [16, 7], [16, 8], [15, 9], [16, 10]] },
    o: { W: 20, H: 15, par: [[10, 8, 7, 5], [6, 9.5, 4, 3.5], [13, 7.5, 4.5, 4]], yosun: true, catlak: [[11, 6], [12, 7], [12, 8]] },
    k: { W: 12, H: 9, par: [[6, 4.8, 4.5, 3.2], [4.5, 4.3, 3, 2.5]], yosun: false, catlak: [] },
  }[tur];
  const { W, H, par } = O, t = new Tuval(W, H), b = new Tuval(W, H);
  const ic = (x, y) => y < H - 3 && par.some((p) => elipsIc(x, y, p));
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ic(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2 - 1.5, cy = (y0 + y1) / 2 - 1, rx = (x1 - x0) / 2 + 1, ry = (y1 - y0) / 2 + 1;
  golge(t, (x0 + x1) / 2 + 1.5, y1 + 0.8, rx + 1.5, 2.4, 85);
  const ust = Array(W).fill(-1);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (ic(x, y)) { ust[x] = y; break; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!ic(x, y)) continue;
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    let v = 0.62 - nx * 0.38 - ny * 0.5 + ((x + y) % 2 ? 0.05 : -0.05) + (hash(x, y, 61) < 0.1 ? 0.08 : 0);
    if (!ic(x, y + 1)) v -= 0.25;
    b.koy(x, y, v > 0.95 ? TAS[5] : v > 0.72 ? TAS[4] : v > 0.48 ? TAS[3] : v > 0.24 ? TAS[2] : TAS[1]);
  }
  O.catlak.forEach(([x, y]) => { if (!ic(x, y)) return; b.koy(x, y, TAS[1]); if (ic(x + 1, y)) b.koy(x + 1, y, TAS[4]); });
  if (O.yosun) for (let x = 0; x < W; x++) {
    if (ust[x] < 0) continue;
    const kal = x < cx + 3 ? 2 + (hash(x, 1, 62) < 0.5 ? 1 : 0) : hash(x, 2, 63) < 0.4 ? 1 : 0;
    for (let j = 0; j < kal; j++) {
      const y = ust[x] + j; if (!ic(x, y)) break;
      b.koy(x, y, j === 0 ? (hash(x, y, 64) < 0.5 ? YOSUN[3] : YOSUN[2]) : j === kal - 1 ? YOSUN[0] : YOSUN[1]);
    }
  }
  b.kontur(TAS[0]);
  t.bas(b, 0, 0);
  if (tur !== 'k') [[x0 - 3, y1], [x1 + 2, y1 - 1]].forEach(([x, y]) => { t.koy(x, y, TAS[4]); t.koy(x + 1, y, TAS[3]); t.koy(x, y + 1, TAS[2]); t.koy(x + 1, y + 1, TAS[1]); });
  return t;
}
export function cakil(tohum = 1) {
  const t = new Tuval(12, 7);
  const renk = [['#9a98a6', '#c6c3cf', '#6c6a79'], ['#b39a7c', '#d6c2a4', '#7f6a52'], ['#8f8d9c', '#b5b3c1', '#5c5a68']];
  [[1, 2, 3, 2], [6, 3, 2, 2], [8, 1, 2, 1], [4, 0, 2, 1]].forEach(([x, y, w, h], i) => {
    if (i > 1 && hash(i, tohum, 70) < 0.3) return;
    const [a, b, c] = renk[Math.floor(hash(i, tohum, 71) * 3)];
    for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) t.koy(x + k, y + j, j === 0 && k === 0 ? b : j === h - 1 && h > 1 ? c : a);
    for (let k = 0; k < w; k++) t.koy(x + k, y + h, [30, 26, 22, 70]);
  });
  return t;
}
// sudaki basamak tasi: islak alt kenar + 2 karelik kopuk halkasi
export function basamak() {
  return seritKur(2, 16, 10, (t, ox, k) => {
    for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) {
      const dx = (x + 0.5 - 8) / 7.6, dy = (y + 0.5 - 5.6) / 4.2, d = dx * dx + dy * dy;
      if (d <= 1 && d > 0.6 && hash(x, y, 80 + k) < 0.6) t.koy(ox + x, y, d > 0.8 ? [220, 244, 251, 210] : [154, 213, 239, 220]);
    }
    const b = new Tuval(16, 10), p = [8, 5, 6, 3.3];
    for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) {
      if (!elipsIc(x, y, p)) continue;
      const nx = (x + 0.5 - 7) / 6, ny = (y + 0.5 - 4) / 3.3;
      const v = 0.62 - nx * 0.3 - ny * 0.55 + ((x + y) % 2 ? 0.05 : -0.05);
      b.koy(x, y, !elipsIc(x, y + 1, p) ? '#56637a' : v > 0.75 ? TAS[4] : v > 0.45 ? TAS[3] : TAS[2]);
    }
    b.kontur('#2e3442');
    t.bas(b, ox, 0);
  });
}

// ---------------------------------------------------------------------------
// AGACLAR: ortak tepe boyacisi (meseyle ayni yontem) + huş, söğüt, devrik kütük, kütük
// ---------------------------------------------------------------------------
/** Tumsekli tepe (konturlu Tuval). tumsek [[cx, cy, rx, ry], ...] arkadan one; kararma: tepeden dibe ton kaybi. */
export function tepe(W, H, tumsek, renk, tohum, { kararma = 0.35 } = {}) {
  const c = new Tuval(W, H), kim = new Int8Array(W * H).fill(-1);
  const ust = Math.min(...tumsek.map((p) => p[1] - p[3])), alt = Math.max(...tumsek.map((p) => p[1] + p[3]));
  tumsek.forEach((p, i) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (elipsIc(x, y, p)) kim[y * W + x] = i; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = kim[y * W + x]; if (i < 0) continue;
    const [cx, cy, rx, ry] = tumsek[i], dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    let v = 0.62 - dx * 0.32 - dy * 0.55 - (y - ust) / (alt - ust) * kararma;
    if (hash(x, y, tohum) < 0.18) v += 0.12; else if (hash(x, y, tohum + 3) < 0.12) v -= 0.12;
    v += (x + y) % 2 ? 0.06 : -0.06;
    c.koy(x, y, v > 0.92 ? renk[5] : v > 0.7 ? renk[4] : v > 0.45 ? renk[3] : v > 0.2 ? renk[2] : renk[1]);
  }
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const a = kim[y * W + x], u = kim[(y - 1) * W + x];
    if (a >= 0 && u > a) { c.koy(x, y, renk[1]); if (y + 1 < H && kim[(y + 1) * W + x] === a) c.koy(x, y + 1, renk[2]); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c.dolu(x, y) && !c.dolu(x, y + 2)) c.koy(x, y, renk[1]);
  c.kontur(renk[0]);
  return c;
}
/** Tepeyi basar; esigin ustundeki satirlar kay piksel yana kayar (ruzgar). */
export const sallaBas = (t, c, ox, kay, esik) => { for (let y = 0; y < c.h; y++) { const k = y < esik ? kay : 0; for (let x = 0; x < c.w; x++) { const p = c.al(x, y); if (p) t.koy(ox + x + k, y, p); } } };

const HUS = ['#2c4a26', '#3f6a2e', '#5a8c3a', '#7aae4a', '#9fcc62', '#c4e488'];
export function hus(tohum = 1) {
  const W = 32, H = 58;
  const c = tepe(W, H, [[16, 17, 10, 9], [9, 21, 6, 5.5], [23, 20, 7, 6], [12, 11, 6, 5], [20, 10, 6, 5], [16, 25, 7, 4], [16, 6, 5, 4]], HUS, tohum);
  return seritKur(3, W, H, (t, ox, kare) => {
    golge(t, 16, 53.5, 11, 3, 80, ox);
    const g = new Tuval(W, H);
    for (let y = 22; y < 55; y++) {
      const gen = y > 51 ? 5 : 4, x0 = 16 - (gen >> 1), r = hash(y, 0, tohum + 40);
      for (let x = x0; x < x0 + gen; x++) {
        const i = x - x0;
        let col = i === 0 ? '#ffffff' : i === gen - 1 ? '#b9b0a2' : '#e9e3d6';
        if ((r < 0.16 && i < 2) || (r > 0.16 && r < 0.28 && i > 0 && i < 3)) col = '#2f2a28';   // kara serit
        g.koy(x, y, col);
      }
    }
    [[15, 25, -1], [17, 23, 1]].forEach(([x, y, yon]) => { for (let j = 0; j < 4; j++) g.koy(x + yon * j, y - j, '#d6cfc0'); });
    g.kontur('#4a4038');
    t.bas(g, ox, 0);
    sallaBas(t, c, ox, [0, -1, 1][kare], 20);
  });
}

const SOGUT = ['#25421f', '#3d6a2c', '#56893a', '#74a84a', '#98c862', '#bfe08a'];
/**
 * Salkim sogut: kubbe tac, ondan yere yakin inen dolgun perdeler, ortadaki aralikta govde.
 * Perdeler tutam tutamdir ve hep tacin icinden baslar: tek tek ince dallar, arasindan gorunen
 * govde seridiyle birlikte havada ucusuyor gibi duruyordu (kullanici, 2026-12-30).
 */
export function sogut(tohum = 1) {
  const W = 64, H = 70, ORTA = 32, YAN = 24;
  const c = tepe(W, H, [[32, 17, 17, 11], [19, 22, 11, 9], [45, 22, 11, 9], [26, 12, 11, 8], [39, 12, 11, 8], [32, 8, 10, 6]], SOGUT, tohum, { kararma: 0.25 });
  /** Perdenin x sutunundaki alt ucu: yanlarda ayaga yakin, ortada govdenin onunde kisa. */
  const etek = (x, arka) => {
    const u = Math.abs(x + 0.5 - ORTA) / YAN, orta = Math.max(0, 1 - u / 0.42);
    return (arka ? 58 : 57) - u * u * 8 - (arka ? 9 : 17) * orta ** 0.8;
  };
  /** Tutamlar: { x0, gen, alt, ton }; yan yana, araliksiz. */
  const tutamlar = (arka) => {
    const out = [];
    for (let x = ORTA - YAN, k = 0; x < ORTA + YAN; k++) {
      const gen = Math.min(ORTA + YAN - x, 3 + Math.floor(hash(k, 1, tohum + (arka ? 71 : 50)) * 3));
      out.push({ x0: x, gen, alt: etek(x + gen / 2, arka) + (hash(k, 2, tohum + (arka ? 72 : 51)) - 0.5) * 7, ton: hash(k, 3, tohum + 52) });
      x += gen;
    }
    return out;
  };
  const perde = (d, liste, arka, egim) => liste.forEach(({ x0, gen, alt, ton }, k) => {
    // On tutamlar tacin icinden, farkli boylardan baslar: tac ile perde arasinda cizgi kalmaz
    const yan = Math.abs(x0 + gen / 2 - ORTA) / YAN, ust = arka ? 22 : 17 + Math.round(5 * yan + ton * 7);
    for (let i = 0; i < gen; i++) {
      // tutamin ortasi en uzun: uc sivrilir
      const m = gen > 1 ? Math.abs(i - (gen - 1) / 2) / ((gen - 1) / 2) : 0, son = Math.round(alt - m * 4 - hash(x0 + i, 5, tohum + 53) * 2);
      for (let y = ust; y <= son; y++) {
        const u = (y - ust) / Math.max(1, alt - ust), kay = Math.round(egim * u ** 1.4 * (k % 2 ? 2.4 : 1.7)), x = x0 + i + kay;
        // Isik soldan ustten: tutamin solu acik, sagi koyu; asagi indikce koyulur; tutam arasi cizgi
        let v = 0.86 - u * 0.42 - (i / Math.max(1, gen - 1)) * 0.26 - (x0 - ORTA) / YAN * 0.1 + (ton - 0.5) * 0.16;
        if ((y + x0 * 3) % 5 < 2 && i % 2 === 0) v += 0.12;              // yaprak dizileri
        if (i === gen - 1 && y > ust + 5) v -= 0.14;
        if (y === son) v -= 0.2;
        if (arka) v -= 0.36;
        else if (y < ust + 3 && (x + y) % 2) continue;                   // tacin icinden suzulerek cikar
        d.koy(x, y, v > 0.84 ? SOGUT[5] : v > 0.66 ? SOGUT[4] : v > 0.46 ? SOGUT[3] : v > 0.26 ? SOGUT[2] : SOGUT[1]);
      }
    }
  });
  const arkaT = tutamlar(true), onT = tutamlar(false);
  return seritKur(3, W, H, (t, ox, kare) => {
    golge(t, 32, 64.5, 25, 4.5, 80, ox);
    const egim = [0, -1, 1][kare], arka = new Tuval(W, H), g = new Tuval(W, H), on = new Tuval(W, H);
    perde(arka, arkaT, true, egim);
    arka.kontur(SOGUT[0]);
    t.bas(arka, ox, 0);
    // Govde: dibi yayvan, yukari dogru iki kola ayrilip tacin icine girer
    for (let y = 26; y < 65; y++) {
      const gen = y > 62 ? 14 : y > 60 ? 12 : y > 57 ? 10 : 9, x0 = 32 - (gen >> 1);
      for (let x = x0; x < x0 + gen; x++) {
        const i = x - x0;
        if (y < 40 && Math.abs(x - 31.5) < (40 - y) * 0.16) continue;    // kollarin arasi
        const kol = y < 40 ? Math.round((40 - y) * 0.3) * (x < 32 ? -1 : 1) : 0;
        const cizik = hash(x, y >> 2, 9) < 0.2;
        g.koy(x + kol, y, i === gen - 1 || cizik ? GOVDE[1] : i <= 1 ? GOVDE[3] : GOVDE[2]);
      }
    }
    g.kontur(GOVDE[0]);
    for (let y = 26; y < 53; y++) for (let x = 0; x < W; x++) {              // tacin golgesi govdede: yukari dogru koyulasir
      if (g.al(x, y) && (y < 43 || (y < 48 ? (x + y) % 2 || y % 2 : (x + y) % 2))) g.koy(x, y, y < 43 ? GOVDE[0] : GOVDE[1]);
    }
    t.bas(g, ox, 0);
    perde(on, onT, false, egim);
    const ici = new Tuval(W, H);
    ici.bas(on, 0, 0);
    on.kontur(SOGUT[0]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c.dolu(x, y) && !ici.dolu(x, y)) on.sil(x, y);   // kontur tacin icine cizilmez
    sallaBas(t, c, ox, egim, 14);
    t.bas(on, ox, 0);
  });
}

const KAB = ['#3a2519', '#4f3726', '#6e4e35', '#8a6544', '#a07a55'];
function halka(b, cx, cy, rx, ry, x0, x1, y0, y1, dis) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1) continue;
    b.koy(x, y, d > 0.82 ? dis : d > 0.62 ? KESIK[2] : d > 0.45 ? KESIK[1] : d > 0.22 ? KESIK[2] : KESIK[0]);
  }
}
function mantarCiz(b, x, y) { b.koy(x, y + 1, '#efe2c4'); b.koy(x - 1, y, '#b0703a'); b.koy(x, y, '#d9985a'); b.koy(x + 1, y, '#b0703a'); b.koy(x, y - 1, '#c27c42'); }
export function devrikKutuk() {
  const W = 40, H = 19, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 19, 15.5, 17, 2.6, 80);
  for (let y = 6; y <= 13; y++) for (let x = 3; x <= 32; x++) {
    if (x < 6 && (y * 2 + x) % 5 < 2) continue;                     // kirik sol uc
    const s = y - 6; let col = s === 0 ? KAB[4] : s < 3 ? KAB[3] : s < 6 ? KAB[2] : KAB[1];
    if (hash(x >> 1, y, 90) < 0.16) col = KAB[1];
    b.koy(x, y, col);
  }
  halka(b, 34, 9.8, 3.4, 4.6, 30, 38, 4, 15, KAB[2]);
  for (let x = 7; x <= 27; x++) {                                    // yosun
    if (hash(x, 1, 91) < 0.55) b.koy(x, 6, YOSUN[2]);
    if (hash(x, 2, 92) < 0.3) b.koy(x, 5, YOSUN[3]);
    if (hash(x, 3, 93) < 0.35) b.koy(x, 7, YOSUN[1]);
  }
  mantarCiz(b, 13, 4); mantarCiz(b, 17, 4); mantarCiz(b, 24, 13);
  b.kontur('#2e1d14');
  t.bas(b, 0, 0);
  return t;
}
export function kutuk() {
  const W = 20, H = 18, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 10, 15, 8.5, 2.2, 80);
  for (let y = 6; y <= 14; y++) for (let x = 4; x <= 15; x++) {
    const i = x - 4; let col = i < 2 ? KAB[3] : i > 9 ? KAB[1] : KAB[2];
    if (hash(x, y >> 1, 94) < 0.2) col = KAB[1];
    b.koy(x, y, col);
  }
  [[3, 13], [2, 14], [3, 14], [16, 13], [16, 14], [17, 14]].forEach(([x, y]) => b.koy(x, y, KAB[2]));
  halka(b, 10, 6.2, 6.2, 3, 3, 16, 3, 9, KAB[2]);
  [[4, 8], [4, 9], [5, 9], [4, 11], [5, 12], [4, 12]].forEach(([x, y], i) => b.koy(x, y, i % 2 ? YOSUN[1] : YOSUN[2]));
  mantarCiz(b, 16, 11);
  b.kontur('#2e1d14');
  t.bas(b, 0, 0);
  return t;
}

// ---------------------------------------------------------------------------
// BAHCE: kuyu, posta kutusu, fici, odun yigini, camasir ipi, saksi, bank, tabela, fener
// ---------------------------------------------------------------------------
export function kuyu() {
  const W = 30, H = 38, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 15, 34.5, 14, 3, 85);
  for (let y = 22; y <= 33; y++) for (let x = 3; x <= 26; x++) {
    const s = Math.floor((y - 22) / 3), tx = (x - 3 + (s % 2 ? 2 : 0)) % 5, ty = (y - 22) % 3;
    b.koy(x, y, tx === 0 || ty === 2 ? TAS[1] : ty === 0 ? TAS[4] : x < 8 ? TAS[4] : x > 22 ? TAS[2] : TAS[3]);
  }
  for (let y = 17; y <= 26; y++) for (let x = 1; x <= 28; x++) {
    if (!elipsIc(x, y, [15, 22, 12.5, 4])) continue;
    const icte = elipsIc(x, y, [15, 21.6, 9, 2.6]);
    b.koy(x, y, icte ? (y < 21 ? '#14263a' : '#1d3550') : (x + y) % 4 === 0 ? TAS[2] : y < 21 ? TAS[5] : TAS[4]);
  }
  b.koy(17, 22, '#4f7fa8'); b.koy(18, 22, '#4f7fa8');
  [4, 24].forEach((x) => { for (let y = 7; y <= 22; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); } });
  for (let x = 6; x <= 23; x++) b.koy(x, 10, AHSAP[1]);                        // makara mili
  for (let y = 11; y <= 14; y++) b.koy(15, y, '#d8cfb0');                       // ip
  for (let y = 15; y <= 18; y++) for (let x = 13; x <= 17; x++) b.koy(x, y, y === 16 ? TAS[2] : x === 13 ? AHSAP[4] : AHSAP[3]);
  for (let y = 1; y <= 8; y++) {                                                // cati
    const yg = Math.round(2 + (y - 1) * 1.9);
    for (let x = 15 - yg; x <= 14 + yg; x++) {
      const alt = y === 8, dikis = (x + (y % 2 ? 2 : 0)) % 4 === 0;
      b.koy(x, y, alt ? CATI[1] : dikis ? CATI[2] : x < 15 ? CATI[3] : CATI[2]);
    }
  }
  b.koy(14, 0, CATI[4]); b.koy(15, 0, CATI[4]);
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function posta() {
  const W = 12, H = 22, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 6, 20, 3.5, 1.2, 85);
  for (let y = 9; y <= 20; y++) { b.koy(5, y, AHSAP[4]); b.koy(6, y, AHSAP[2]); }
  for (let y = 2; y <= 8; y++) for (let x = 1; x <= 9; x++) {
    if (y === 2 && (x === 1 || x === 9)) continue;
    b.koy(x, y, y === 2 || x === 1 ? '#e2785f' : x === 9 || y === 8 ? '#8e2f2a' : '#c0453a');
  }
  for (let x = 2; x <= 5; x++) b.koy(x, 5, '#5c1f1c');                         // agiz
  b.koy(10, 3, '#f2c14e'); b.koy(11, 3, '#f2c14e'); b.koy(10, 4, '#c99a2e'); b.koy(10, 5, '#5a3a27'); b.koy(10, 6, '#5a3a27'); // bayrak
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function fici() {
  const W = 13, H = 16, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 6.5, 14, 6, 1.6, 85);
  for (let y = 3; y <= 13; y++) for (let x = 1; x <= 11; x++) {
    if ((y === 3 || y === 13) && (x === 1 || x === 11)) continue;
    let col = x <= 2 ? AHSAP[4] : x >= 10 ? AHSAP[1] : x % 3 === 0 ? AHSAP[2] : AHSAP[3];
    if (y === 5 || y === 11) col = x <= 3 ? TAS[4] : TAS[1];
    b.koy(x, y, col);
  }
  for (let y = 1; y <= 4; y++) for (let x = 1; x <= 11; x++) if (elipsIc(x, y, [6.5, 2.6, 5.2, 1.7])) b.koy(x, y, elipsIc(x, y, [6.5, 2.6, 3.6, 1]) ? AHSAP[5] : AHSAP[3]);
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function odun() {
  const W = 26, H = 18, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 13, 15.6, 12, 2.2, 85);
  [[5, 12], [10.5, 12], [16, 12], [21.5, 12], [7.75, 7.6], [13.25, 7.6], [18.75, 7.6], [10.5, 3.2], [16, 3.2]].forEach(([cx, cy]) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > 2.7) continue;
      b.koy(x, y, d > 2.1 ? AHSAP[1] : d > 1.4 ? KESIK[2] : d > 0.7 ? KESIK[1] : KESIK[2]);
    }
  });
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
// camasir ipi: giysilerin alt ucu ruzgarla salinir (3 kare)
export function camasir() {
  const W = 62, H = 32;
  const ip = (x) => 4 + Math.round(3 * Math.sin((Math.PI * (x - 4)) / 54));
  const giysi = [
    { x0: 9, w: 10, h: 11, R: ['#3d64a6', '#5b8fd6', '#86b5ec'], tur: 'gomlek' },
    { x0: 22, w: 14, h: 15, R: ['#cdbd98', '#efe4c8', '#fffaf0'], tur: 'carsaf' },
    { x0: 39, w: 3, h: 7, R: ['#a8402f', '#d8664c', '#ee8a6c'], tur: 'corap' },
    { x0: 44, w: 3, h: 7, R: ['#a8402f', '#d8664c', '#ee8a6c'], tur: 'corap' },
    { x0: 49, w: 7, h: 10, R: ['#c48a2a', '#e9b949', '#f6d77a'], tur: 'havlu' },
  ];
  return seritKur(3, W, H, (t, ox, kare) => {
    const egim = [0, -1, 1][kare];
    golge(t, 3.5, 30.5, 3, 1.2, 80, ox); golge(t, 58.5, 30.5, 3, 1.2, 80, ox);
    const d = new Tuval(W, H);
    [2, 57].forEach((x) => { for (let y = 2; y <= 30; y++) { d.koy(x, y, AHSAP[4]); d.koy(x + 1, y, AHSAP[2]); } for (let i = -2; i <= 3; i++) d.koy(x + i, 2, AHSAP[3]); });
    d.kontur(INK);
    t.bas(d, ox, 0);
    for (let x = 4; x <= 56; x++) t.koy(ox + x, ip(x), '#e8dcc0');
    const c = new Tuval(W, H);
    giysi.forEach(({ x0, w, h, R, tur }) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        if (tur === 'gomlek' && j >= 4 && (i < 2 || i > w - 3)) continue;           // kollar sadece ustte
        if (tur === 'corap' && (j < 4 ? i > 1 : false)) continue;
        if (tur === 'carsaf' && j === h - 1 && hash(i, 0, 101) < 0.3) continue;      // dalgali etek
        const kx = x0 + i + Math.round(egim * (j / h) * 1.8), ky = ip(x0 + i) + 1 + j;
        let col = i === 0 ? R[2] : i === w - 1 ? R[0] : R[1];
        if (j === h - 1) col = R[0];
        if (tur === 'carsaf' && (i === 5 || i === 10) && j > 2) col = R[0];          // kivrim
        if (tur === 'havlu' && j % 4 === 2) col = '#d8664c';
        if (tur === 'gomlek' && i === Math.floor(w / 2) && j > 0 && j < h - 1) col = R[0];
        c.koy(kx, ky, col);
      }
    });
    c.kontur(INK);
    t.bas(c, ox, 0);
    giysi.forEach(({ x0, w }) => { t.koy(ox + x0, ip(x0), AHSAP[3]); t.koy(ox + x0 + w - 1, ip(x0 + w - 1), AHSAP[3]); });  // mandal
  });
}
export function saksi(renk = ['#d0524a', '#f08a7a']) {
  const t = new Tuval(10, 12), b = new Tuval(10, 12);
  golge(t, 5, 10.6, 4, 1.4, 85);
  [[3, 4], [4, 3], [5, 3], [6, 4], [2, 5], [7, 5], [4, 5], [5, 4], [3, 5], [6, 5]].forEach(([x, y]) => b.koy(x, y, (x + y) % 2 ? '#4f8c3f' : '#74b65a'));
  [[3, 2], [6, 2], [4, 1], [7, 3], [2, 3], [5, 2]].forEach(([x, y], i) => b.koy(x, y, renk[i % 2]));
  for (let x = 1; x <= 8; x++) b.koy(x, 6, x < 4 ? '#e89a6a' : '#c0683f');
  for (let y = 7; y <= 9; y++) for (let x = 2; x <= 7; x++) b.koy(x, y, x === 2 ? '#dc8a5c' : x === 7 ? '#8e4a2e' : '#c0683f');
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function bank() {
  const W = 26, H = 16, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 13, 13.6, 11.5, 2, 80);
  for (let x = 2; x <= 23; x++) { b.koy(x, 1, AHSAP[5]); b.koy(x, 2, AHSAP[4]); b.koy(x, 4, AHSAP[4]); b.koy(x, 5, AHSAP[3]); }
  [3, 22].forEach((x) => { for (let y = 1; y <= 7; y++) b.koy(x, y, AHSAP[2]); });
  for (let x = 1; x <= 24; x++) { b.koy(x, 7, AHSAP[5]); b.koy(x, 8, AHSAP[4]); b.koy(x, 9, AHSAP[2]); }
  [3, 21].forEach((x) => { for (let y = 10; y <= 12; y++) { b.koy(x, y, AHSAP[2]); b.koy(x + 1, y, AHSAP[1]); } });
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function tabela() {
  const W = 23, H = 28, t = new Tuval(W, H), b = new Tuval(W, H);
  golge(t, 11, 26, 5, 1.5, 85);
  for (let y = 3; y <= 26; y++) { b.koy(10, y, AHSAP[4]); b.koy(11, y, AHSAP[2]); }
  const ok = (x0, x1, y0, yon) => {
    for (let y = y0; y <= y0 + 4; y++) for (let x = x0; x <= x1; x++) b.koy(x, y, y === y0 ? AHSAP[5] : y === y0 + 4 ? AHSAP[2] : AHSAP[4]);
    const uc = yon > 0 ? x1 + 1 : x0 - 1;
    for (let y = y0 + 1; y <= y0 + 3; y++) b.koy(uc, y, AHSAP[4]); b.koy(uc + yon, y0 + 2, AHSAP[4]);
    for (let x = x0 + 2; x <= x1 - 2; x++) if (hash(x, y0, 110) < 0.75) b.koy(x, y0 + 2, AHSAP[1]);   // yazi
  };
  ok(11, 19, 4, 1); ok(3, 10, 11, -1);
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function fener() {
  const W = 12, H = 38, t = new Tuval(W, H), b = new Tuval(W, H), D = ['#1f1b26', '#2f2b36', '#4a4556', '#6a6478'];
  golge(t, 6, 36, 4, 1.3, 85);
  for (let x = 3; x <= 8; x++) { b.koy(x, 35, D[1]); b.koy(x, 34, x < 5 ? D[3] : D[2]); }
  for (let x = 4; x <= 7; x++) b.koy(x, 33, D[2]);
  for (let y = 10; y <= 32; y++) { b.koy(5, y, D[3]); b.koy(6, y, D[2]); }
  b.koy(4, 10, D[2]); b.koy(7, 10, D[2]);
  for (let x = 4; x <= 7; x++) b.koy(x, 1, D[3]); b.koy(5, 0, D[2]); b.koy(6, 0, D[2]);
  for (let x = 3; x <= 8; x++) { b.koy(x, 2, D[2]); b.koy(x, 9, D[2]); }
  for (let y = 3; y <= 8; y++) for (let x = 3; x <= 8; x++) b.koy(x, y, x === 3 || x === 8 ? D[1] : y < 5 ? '#fff4c8' : '#f6d06a');
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
// ---------------------------------------------------------------------------
// COK: uzun ot obegi, karahindiba (beyaz top / sari), ucusan tohum
// ---------------------------------------------------------------------------
export function uzunOt(tohum = 1) {
  const R = ['#24502c', '#3f7a3c', '#5a9a48', '#84c460', '#c4ec8e'];
  return seritKur(3, 20, 18, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    for (let i = 0; i < 22; i++) {
      // Dip yuvarlak: kenardaki saplar yukaridan baslar, en koyu renk yalniz ortada. Duz ve koyu dip gece otun altinda dikdortgen golge gibi duruyordu.
      const x = 2 + Math.floor(hash(i, 1, tohum + 20) * 16), orta = Math.abs(x - 9.5) / 8, dip = 17 - Math.round(orta * orta * 2.6 + hash(i, 4, tohum + 23) * 0.9), boy = 9 + Math.floor(hash(i, 2, tohum + 21) * 8), yon = (hash(i, 3, tohum + 22) - 0.5) * 2;
      for (let j = 0; j < boy; j++) {
        const u = j / boy, x2 = x + Math.round((yon + egim * 1.5) * u * u * 2.2);
        t.koy(ox + x2, dip - j, u > 0.86 ? R[4] : u > 0.62 ? R[3] : u > 0.32 ? R[2] : u > 0.12 || orta > 0.45 ? R[1] : R[0]);
        if (j < 3 && orta < 0.8) t.koy(ox + x2 + 1, dip - j, R[j === 0 && orta < 0.3 ? 0 : j === 2 ? 2 : 1]);
      }
    }
  });
}
export function karahindiba(beyaz = true) {
  return seritKur(3, 7, 12, (t, ox, k) => {
    const egim = [0, -1, 1][k];
    for (let j = 0; j < 7; j++) t.koy(ox + 3 + (j > 4 ? egim : 0), 11 - j, j < 2 ? '#3f7a3c' : '#5a9a48');
    t.koy(ox + 2, 10, '#5a9a48'); t.koy(ox + 1, 9, '#74b65a'); t.koy(ox + 4, 10, '#74b65a');
    const cx = 3 + egim, cy = 3;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const d = dx * dx + dy * dy; if (d > 5 || (d === 5 && (dx + dy + k) % 2)) continue;
      const col = beyaz ? (dx + dy < 0 ? '#ffffff' : dx + dy > 1 ? '#cfd6df' : '#eef1f5') : d <= 1 ? '#e8a83a' : dx + dy < 0 ? '#fbe27a' : '#f2c94a';
      t.koy(ox + cx + dx, cy + dy, col);
    }
  });
}

// ---------------------------------------------------------------------------
// KOPRU: arka (korkuluk + tabla, zemin katmani) ve on korkuluk (siralanir)
// ---------------------------------------------------------------------------
const DIREK = [3, 34, 65];
export function kopruArka() {
  const W = 70, H = 29, t = new Tuval(W, H), b = new Tuval(W, H);
  for (let x = 2; x <= 67; x++) { t.koy(x, 26, [10, 30, 50, 95]); if (x % 2) t.koy(x, 27, [10, 30, 50, 70]); }
  for (let y = 7; y <= 25; y++) for (let x = 2; x <= 67; x++) {
    const p = Math.floor((x - 2) / 4), i = (x - 2) % 4;
    let col = i === 3 ? AHSAP[1] : i === 0 ? (p % 2 ? AHSAP[4] : AHSAP[5]) : p % 2 ? AHSAP[3] : AHSAP[4];
    if (y === 7) col = AHSAP[5];
    if (y >= 24) col = y === 24 ? AHSAP[2] : AHSAP[1];
    if (i !== 3 && y < 24 && hash(x, y, 120) < 0.05) col = AHSAP[2];
    if ((y === 9 || y === 22) && i === 1) col = AHSAP[0];
    b.koy(x, y, col);
  }
  DIREK.forEach((x) => { for (let y = 0; y <= 8; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); } });
  for (let x = 3; x <= 66; x++) { b.koy(x, 2, AHSAP[5]); b.koy(x, 3, AHSAP[3]); }
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
export function kopruOn() {
  const W = 70, H = 12, t = new Tuval(W, H), b = new Tuval(W, H);
  DIREK.forEach((x) => { for (let y = 0; y <= 10; y++) { b.koy(x, y, AHSAP[4]); b.koy(x + 1, y, AHSAP[2]); } });
  for (let x = 3; x <= 66; x++) { b.koy(x, 2, AHSAP[5]); b.koy(x, 3, AHSAP[3]); }
  b.kontur(INK);
  t.bas(b, 0, 0);
  return t;
}
void hex;

