/**
 * tools/ic/magara/doku.js
 * ---------------------------------------------------------------------------
 * Boyacinin (boya.js) araclari: paletler, dama gecisli ton, dunya gurultusu, tas
 * hucreleri, piksel maskesi ve uzaklik alani. Magarayi bilmez; yalniz sayi uretir.
 * ---------------------------------------------------------------------------
 */
import { hash, gurultu, hex } from '../../dunya/firca.js';

/* ------------------------------------------------------------------ paletler */
const palet = (...renkler) => renkler.map((h) => hex(h));
/** Koyudan aciga. Ton = paletteki sira; ara degerler dama deseniyle karisir. */
export const RENK = {
  zemin: palet('#2f2a2e', '#3d3739', '#4a4343', '#554d4a', '#615852', '#6f655c', '#807569', '#958a7a'),
  yuz: palet('#131015', '#1f1b21', '#2c272d', '#3b353a', '#4b4447', '#5e5655', '#746a65', '#8d8277'),
  ust: palet('#0a080c', '#0f0c11', '#151217', '#1d191f', '#2a252b', '#6d645f', '#93887b'),
  camur: palet('#221813', '#2f211a', '#3b2a20', '#473327', '#543d2f', '#64493a', '#86684f'),
  yosun: palet('#1d2b27', '#26392f', '#304a37', '#3e5d3f', '#527548', '#6f9155'),
  su: palet('#0b1f2b', '#10303d', '#174352', '#205869', '#2f7384', '#4d98a3', '#83c4c6', '#c9ecea'),
  ucurum: palet('#040407', '#07070c', '#0b0b12', '#12111a', '#1b1922', '#29252d'),
  tahta: palet('#17110d', '#2a1e16', '#3d2c1f', '#523b29', '#694d35', '#826243', '#9d7a55'),
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
/** Paletten renk: v tonu 4x4 dama deseniyle yuvarlanir. dama: komsu tonlarin ne kadar karistigi (0 = hic). */
export function ton(renkler, v, x, y, dama = 0.9) {
  const no = Math.round(v + BAYER[(y & 3) * 4 + (x & 3)] * dama);
  return renkler[Math.max(0, Math.min(renkler.length - 1, no))];
}

/* ------------------------------------------------------------------- gurultu */
/** Dunya pikselinde surekli gurultu 0..1 (komsu karolar ayni alani okur: dikis olmaz). kaba: dalga boyu, px. */
export const dalga = (x, y, kaba, tohum) => gurultu(x + 4096, y + 4096, 32768, kaba, tohum);

/**
 * Tas hucreleri (Voronoi), hucre en x boy px. Noktanin hucresi: ara kenara uzaklik (kucuk = derz),
 * zar hucreye ozel 0..1, dx/dy merkeze gore yer (isik sol ustten gelsin diye).
 */
export function tasHucresi(x, y, en, boy, tohum) {
  const cx = Math.floor(x / en), cy = Math.floor(y / boy);
  let yakin = 1e9, ikinci = 1e9, dx = 0, dy = 0, zar = 0;
  for (let b = cy - 1; b <= cy + 1; b++) for (let a = cx - 1; a <= cx + 1; a++) {
    const u = x + 0.5 - (a + 0.12 + hash(a, b, tohum) * 0.76) * en;
    const v = (y + 0.5 - (b + 0.12 + hash(a, b, tohum + 1) * 0.76) * boy) * en / boy;
    const d = Math.hypot(u, v);
    if (d < yakin) { ikinci = yakin; yakin = d; dx = u / en; dy = v / en; zar = hash(a, b, tohum + 2); }
    else if (d < ikinci) ikinci = d;
  }
  return { ara: ikinci - yakin, zar, dx, dy };
}

/* ------------------------------------------------------------------- maskeler */
/** Kose degerlerini iki tur yayar: karo basamaklari egriye doner. Duz yerin koseleri oldugu gibi kalir. */
function yay(kose, duz) {
  const sabit = (a, b) => duz[b][a] || duz[b][a + 1] || duz[b][a - 1] || duz[b + 1]?.[a] || duz[b - 1]?.[a];
  let alan = kose.map((r) => Float32Array.from(r));
  for (let tur = 0; tur < 2; tur++) {
    alan = alan.map((satir, b) => satir.map((v, a) => {
      if (sabit(a, b)) return v;
      let toplam = 0, agirlik = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const u = alan[b + j]?.[a + i];
        if (u === undefined) continue;
        const w = i && j ? 1 : i || j ? 2 : 3;
        toplam += u * w; agirlik += w;
      }
      return toplam / agirlik;
    }));
  }
  return alan;
}

/**
 * Kose izgarasindan piksel maskesi (0 | 1): koseler arasi yumusak gecis + kenar gurultusu, esik 0,5.
 * genlik: kenarin puruzu; kaba: iri dalganin boyu (px). Duz yerin kenari puruzsuz.
 */
export function maske(kose, duz, { genlik, kaba, tohum }) {
  const alan = yay(kose, duz), W = (alan[0].length - 1) * 16, H = (alan.length - 1) * 16, m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const b = y >> 4, v = ((y & 15) + 0.5) / 16, ust = alan[b], alt = alan[b + 1];
    for (let x = 0; x < W; x++) {
      const a = x >> 4, toplam = ust[a] + ust[a + 1] + alt[a] + alt[a + 1];
      if (toplam < 0.02) continue;
      if (toplam > 3.98) { m[y * W + x] = 1; continue; }
      const u = ((x & 15) + 0.5) / 16;
      const deger = (ust[a] * (1 - u) + ust[a + 1] * u) * (1 - v) + (alt[a] * (1 - u) + alt[a + 1] * u) * v;
      const duzde = duz[b][a] || duz[b][a + 1] || duz[b + 1][a] || duz[b + 1][a + 1];
      const oynama = duzde ? 0 : ((dalga(x, y, kaba, tohum) - 0.5) * 1.1 + (dalga(x, y, 3, tohum + 1) - 0.5) * 0.35) * genlik;
      if (deger + oynama > 0.5) m[y * W + x] = 1;
    }
  }
  return m;
}

/** Bagli parcalari gezer (4 komsu, ayni deger): is(pikseller, kac) - pikseller ortak dizidir, saklanmaz. */
export function parcalar(m, W, is) {
  const goruldu = new Uint8Array(m.length), sira = new Int32Array(m.length);
  for (let s = 0; s < m.length; s++) {
    if (goruldu[s]) continue;
    let n = 0;
    const ekle = (j) => { if (j >= 0 && j < m.length && !goruldu[j] && m[j] === m[s]) { goruldu[j] = 1; sira[n++] = j; } };
    ekle(s);
    for (let i = 0; i < n; i++) {
      const p = sira[i], x = p % W;
      if (x) ekle(p - 1);
      if (x < W - 1) ekle(p + 1);
      ekle(p - W); ekle(p + W);
    }
    is(sira, n);
  }
}

/** En az `az` piksellik olmayan adacik ve delikleri yutar: kenarda kirinti kalmasin. */
export function ayikla(m, W, az) {
  parcalar(m, W, (p, n) => { if (n < az) for (let i = 0; i < n; i++) m[p[i]] = 1 - m[p[i]]; });
  return m;
}

/** Degeri `deger` olan piksellerin, olmayan en yakin piksele uzakligi (px, tavanli); otekiler 0. */
export function uzaklikAlani(m, W, deger, tavan) {
  const H = m.length / W, D = Float32Array.from(m, (v) => (v === deger ? tavan : 0));
  // iki gecis: sol ustten (yon -1) ve sag alttan (yon 1); capraz adim 1,4
  const gec = (yon) => {
    const y0 = yon < 0 ? 0 : H - 1, x0 = yon < 0 ? 0 : W - 1;
    for (let y = y0; y >= 0 && y < H; y -= yon) for (let x = x0; x >= 0 && x < W; x -= yon) {
      const i = y * W + x;
      if (!D[i]) continue;
      let d = D[i];
      const yanda = x + yon >= 0 && x + yon < W, satir = y + yon >= 0 && y + yon < H;
      if (yanda) d = Math.min(d, D[i + yon] + 1);
      if (satir) {
        const j = i + yon * W;
        d = Math.min(d, D[j] + 1);
        if (x) d = Math.min(d, D[j - 1] + 1.4);
        if (x < W - 1) d = Math.min(d, D[j + 1] + 1.4);
      }
      D[i] = d;
    }
  };
  gec(-1); gec(1);
  return D;
}
