/**
 * tools/dunya/sinir.js
 * ---------------------------------------------------------------------------
 * Sinir fircalari (orman, ucurum, kaya yigini): 16 x 48 uzun karolar, kose
 * tabanli Wang seti. Duzen tools/dunya/sinirDuzen.js'te; uretici
 * tools/gen-sinir-zemin.js.
 *
 * KARO: alt 16 piksel (y 32..47) karonun KENDI hucresi; ustu (y 0..31) tasma.
 * Tiled uzun karoyu hucrenin altina hizalar, satir satir yukaridan asagi cizer:
 * alttaki satirin tasmasi ustteki hucrelerin UZERINE duser.
 *
 * YON KURALI: yuksek tarafi KUZEYDE olan gecis (ust koseler sinir) yukari tasar
 * - agac govde sirasi / ucurum yuzu; GUNEYDE olan tasmaz (yalniz kenar); dogu/bati
 * yan profil. Ic karo (bit 15) kendi hucresini doldurur, tasmaz.
 *
 * DIKISSIZLIK: hicbir sey karonun dunyadaki yerine bakmaz. Her karo ayni
 * "dunyayi" kendi koselerinden cizer:
 *   - alan F(x, y): koselerin bilineer karisimi + 16'da tekrar eden gurultu.
 *     Kenar uzerinde yalniz o kenarin iki kosesine bagli; cesit gurultusu
 *     u(1-u)v(1-v) zarfiyla kenarda tam sifir.
 *   - parcalar (agac, tepe, kaya) bir capaya baglidir: kose (dort komsu bilir),
 *     kenar (iki komsu bilir) ya da hucre ici (yalniz kendisi; tasmadan sigar).
 *     Doku hash'i capaya gore goreli koordinatla: paylasilan parca her karoda
 *     piksel piksel ayni. One/arkaya dizilis capanin y'sine gore (guney onde).
 *   - ayni bit'in uc cesidi yalniz kenara degmeyen ic ayrintida ayrisir.
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash, gurultu, hex } from './firca.js';
import { PAL, cim } from './arazi.js';
import { TAS, YOSUN, AHSAP } from './nesne.js';
import { SINIR, IC_OLASILIK, sinirId, sinirTuru } from './sinirDuzen.js';
import { CIM_OLASILIK } from './zeminDuzen.js';
import { TILE_COLORS } from '../../shared/tiles.js';

const K = SINIR.hucre;                 // 16
const TASMA = SINIR.karoH - K;         // 32: hucrenin ustundeki tasma alani

/* ------------------------------------------------------------------ paletler */
const MESE = ['#22472c', '#335f35', '#477d3d', '#5f9c48', '#80bd5c', '#a6da7c'];   // nesne.js agac('mese') yapragi
const CAM = ['#173a2e', '#22513a', '#2f6a45', '#418653', '#5aa365'];              // nesne.js cam()
const GOVDE = AHSAP.slice(0, 4);                                                   // nesne.js agac govdesi
const KARANLIK = '#16291c';                                                         // ormanin karanlik ici (taslak)
const GOLGE = [18, 34, 22];
const koyu = (renk, c) => renk.map((h) => { const [r, g, b] = hex(h); return [Math.round(r * c), Math.round(g * c), Math.round(b * c), 255]; });
const KANOPI = koyu(MESE, 0.74), ARKA = koyu(MESE, 0.84), ARKA_CAM = koyu(CAM, 0.9), SONUK_GOVDE = koyu(GOVDE, 0.5);

/* --------------------------------------------------------------------- alan */
/**
 * Hucrenin alani. F(x, y): hucre koordinatinda (0..16) surekli deger, > 0.5 sinir.
 * P(px, py): piksel merkezi sinir mi (hucre disinda bilineer kenarda sabitlenir).
 * B(x, y): gurultusuz bilineer deger (parca yerlestirmek icin).
 */
export function alanKur(bit, cesit, { kaba, genlik, tohum, vGenlik = 0, vKaba = 4 }) {
  const k = [bit & 1, (bit >> 1) & 1, (bit >> 2) & 1, (bit >> 3) & 1];
  const B = (x, y) => {
    const u = Math.min(1, Math.max(0, x / K)), v = Math.min(1, Math.max(0, y / K));
    return (k[0] * (1 - u) + k[1] * u) * (1 - v) + (k[2] * (1 - u) + k[3] * u) * v;
  };
  const F = (x, y) => {
    const u = Math.min(1, Math.max(0, x / K)), v = Math.min(1, Math.max(0, y / K));
    const bil = B(x, y);
    let n = (gurultu(x, y, K, kaba, tohum) - 0.5) * 2 * genlik;
    if (vGenlik) n += (gurultu(x, y, K, vKaba, tohum + 40 + cesit * 13) - 0.5) * 2 * vGenlik * 16 * u * (1 - u) * v * (1 - v);
    return bil + n;
  };
  const P = bit === 15 ? () => true : bit === 0 ? () => false : (px, py) => F(px + 0.5, py + 0.5) > 0.5;
  return { k, B, F, P, kac: k[0] + k[1] + k[2] + k[3] };
}

/** Her sutunda sinirin guneye bakan son satiri (hucre icinde biten), yoksa -1. */
export function sinirSatirlari(P) {
  return Array.from({ length: K }, (_, x) => {
    for (let y = K - 2; y >= 0; y--) if (P(x, y) && !P(x, y + 1)) return y;
    return -1;
  });
}
/**
 * Yuz / on sira olacak sutunlar: 4 sutundan dar parca atilir (yan kenardaki gurultu
 * basamagi ince bir "cubuk" yuz cizmesin). Karo kenarina degen parca kalir, eger o
 * kenar kuzeyi sinir olan kenarsa (komsu karoda devam ediyor demektir).
 */
export function yuzSutunlari(s, k) {
  const sol = k[0] && !k[2], sag = k[1] && !k[3], out = s.slice();
  for (let x = 0; x < K;) {
    if (s[x] < 0) { x++; continue; }
    let e = x; while (e + 1 < K && s[e + 1] >= 0) e++;
    if (e - x + 1 < 4 && !((x === 0 && sol) || (e === K - 1 && sag))) for (let i = x; i <= e; i++) out[i] = -1;
    x = e + 1;
  }
  return out;
}
/** Dikey kenar (xe = 0 ya da 16) uzerindeki sinir satiri: yalniz o kenarin koselerine bagli. */
function kenarSatiri(F, xe) {
  for (let y = K - 2; y >= 0; y--) if (F(xe, y + 0.5) > 0.5 && F(xe, y + 1.5) <= 0.5) return y;
  return -1;
}

/* ------------------------------------------------------------------ parcalar */
const elipsIci = (px, py, cx, cy, rx, ry) => { const dx = (px + 0.5 - cx) / rx, dy = (py + 0.5 - cy) / ry; return dx * dx + dy * dy <= 1; };
const KOMSU4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function kutu(ax, ay, par) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [dx, dy, rx, ry] of par) { x0 = Math.min(x0, ax + dx - rx); x1 = Math.max(x1, ax + dx + rx); y0 = Math.min(y0, ay + dy - ry); y1 = Math.max(y1, ay + dy + ry); }
  return { x0, x1, y0, y1 };
}

/** Agac tepesi: tumsek elipsler (nesne.js agac() isik kurali, kume ayrimi, alt golge, kontur). */
function tepe(ax, ay, tumsek, renk, { tohum = 1, elma = [] } = {}) {
  const kim = (px, py) => { let k = -1; for (let i = 0; i < tumsek.length; i++) { const [dx, dy, rx, ry] = tumsek[i]; if (elipsIci(px, py, ax + dx, ay + dy, rx, ry)) k = i; } return k; };
  const { x0, x1, y0, y1 } = kutu(ax, ay, tumsek), boy = y1 - y0;
  const elmalar = new Map();
  for (const [ex, ey] of elma) [['#d8483a', 0, 0], ['#e86a4f', 1, 0], ['#a8332c', 0, 1], ['#c03d33', 1, 1]].forEach(([c, a, b]) => elmalar.set(`${ex + a},${ey + b}`, c));
  return (px, py) => {
    if (px < x0 - 2 || px > x1 + 1 || py < y0 - 2 || py > y1 + 1) return null;
    const i = kim(px, py);
    if (i < 0) return KOMSU4.some(([a, b]) => kim(px + a, py + b) >= 0) ? renk[0] : null;
    const gx = px - ax, gy = py - ay;
    const e = elmalar.get(`${gx},${gy}`); if (e) return e;
    const ust = kim(px, py - 1);
    if (ust > i) return renk[1];                                   // ondeki tumsegin hemen alti
    if (kim(px, py + 2) < 0) return renk[1];                       // tepe alti golge bandi
    if (ust === i && kim(px, py - 2) > i) return renk[2];
    const [dx, dy, rx, ry] = tumsek[i];
    const nx = (px + 0.5 - ax - dx) / rx, ny = (py + 0.5 - ay - dy) / ry;
    let v = 0.62 - nx * 0.32 - ny * 0.55 - ((py - y0) / boy) * 0.3;
    if (hash(gx, gy, tohum) < 0.18) v += 0.12; else if (hash(gx, gy, tohum + 3) < 0.12) v -= 0.12;
    v += (gx + gy) & 1 ? 0.06 : -0.06;
    return v > 0.92 ? renk[5] : v > 0.7 ? renk[4] : v > 0.45 ? renk[3] : v > 0.2 ? renk[2] : renk[1];
  };
}

/** Cam tepesi: ust uste ucgen katlar (nesne.js cam()); kat = [[ust, alt, yariGenislik], ...] capaya gore. */
function camTepe(ax, ay, kat, renk, tohum = 5) {
  const kim = (px, py) => {
    const x = px - ax, y = py - ay;
    for (let i = kat.length - 1; i >= 0; i--) {
      const [u, a, yg] = kat[i]; if (y < u || y > a) continue;
      const g = Math.round(((y - u) / (a - u)) * yg) + 1;
      if (x >= -g && x <= g - 1) return i;
    }
    return -1;
  };
  return (px, py) => {
    const i = kim(px, py);
    if (i < 0) return KOMSU4.some(([a, b]) => kim(px + a, py + b) >= 0) ? renk[0] : null;
    const [u, a, yg] = kat[i], x = px - ax, y = py - ay;
    const v = 0.6 - ((x + 0.5) / yg) * 0.4 - ((y - u) / (a - u)) * 0.5 + (hash(x, y, tohum) < 0.15 ? 0.15 : 0);
    return v > 0.75 ? renk[4] : v > 0.45 ? renk[3] : v > 0.15 ? renk[2] : renk[1];
  };
}

/** Agac govdesi: (ax, ay) kok ortasi ve zemin satiri, ust satirdan asagi; dipte kok genisler. */
function govde(ax, ay, ust, { yari = 2, renk = GOVDE, tohum = 7 } = {}) {
  const gen = (py) => (py >= ay - 1 ? yari + 1 : yari);
  const ic = (px, py) => py >= ust && py <= ay && Math.abs(px - ax) <= gen(py);
  return (px, py) => {
    if (!ic(px, py)) return py > ust && KOMSU4.some(([a, b]) => ic(px + a, py + b)) ? renk[0] : null;
    const h = gen(py), i = px - ax + h;
    if (hash(px - ax, py - ay, tohum) < 0.12) return renk[1];
    return i === 0 ? renk[3] : i === 2 * h ? renk[1] : renk[2];
  };
}

/** Tumsekli kaya (nesne.js kaya() isik kurali): sol-ust isik, dama, alt koyu, yosun sapka, kontur. */
export function kayaParca(ax, ay, par, { yosun = true, tohum = 61, altKes = Infinity, tas = TAS } = {}) {
  const ic = (px, py) => py + 0.5 - ay <= altKes && par.some(([dx, dy, rx, ry]) => elipsIci(px, py, ax + dx, ay + dy, rx, ry));
  const { x0, x1, y0, y1 } = kutu(ax, ay, par);
  const cx = (x0 + x1) / 2 - 1.5, cy = (y0 + y1) / 2 - 1, rx = (x1 - x0) / 2 + 1, ry = (y1 - y0) / 2 + 1;
  const ustSatir = (px) => { for (let y = Math.floor(y0) - 1; y <= Math.ceil(y1); y++) if (ic(px, y)) return y; return Infinity; };
  return (px, py) => {
    if (px < x0 - 2 || px > x1 + 1 || py < y0 - 2 || py > y1 + 1) return null;
    if (!ic(px, py)) return KOMSU4.some(([a, b]) => ic(px + a, py + b)) ? tas[0] : null;
    const gx = px - ax, gy = py - ay;
    if (yosun) {
      const j = py - ustSatir(px);
      const kal = px + 0.5 < cx + 3 ? 2 + (hash(gx, 1, tohum + 1) < 0.5 ? 1 : 0) : hash(gx, 2, tohum + 2) < 0.4 ? 1 : 0;
      if (j < kal) return YOSUN[j === 0 ? (hash(gx, gy, tohum + 3) < 0.5 ? 3 : 2) : j === kal - 1 ? 0 : 1];
    }
    const nx = (px + 0.5 - cx) / rx, ny = (py + 0.5 - cy) / ry;
    let v = 0.62 - nx * 0.38 - ny * 0.5 + ((gx + gy) & 1 ? 0.05 : -0.05) + (hash(gx, gy, tohum) < 0.1 ? 0.08 : 0);
    if (!ic(px, py + 1)) v -= 0.25;
    return v > 0.95 ? tas[5] : v > 0.72 ? tas[4] : v > 0.48 ? tas[3] : v > 0.24 ? tas[2] : tas[1];
  };
}

/* ------------------------------------------------------------------- orman */
const ORMAN = { ofs: 3, enAlt: 12, bant: 20 };
// Kose tepesi (ormanin ici, dort hucre paylasir) ve hucre ici tepeler (sekli hucrede tamamlanir; sag/alt 2 px bos).
const KOSE_TEPE = [[0, 0, 9.5, 7], [-5, 2, 5, 4.5], [5, 1.5, 5, 4.5], [-1, -4.5, 6, 5], [1, -6.5, 4, 3]];   // kubbe: tepesi ortada
const IC_TEPE = [
  { x: 7, y: 7, tumsek: [[0, 0, 5.5, 5], [-3, 1, 3, 3], [3, 0.5, 3, 3], [-1, -3, 4, 3]] },
  { x: 6, y: 8, tumsek: [[0, 0, 5, 4.5], [-2, -2.5, 3.5, 3], [2.5, 1, 3, 2.5]] },
  { x: 7, y: 9, cam: [[-10, -5, 3], [-7, -1, 4], [-4, 3, 5]] },
];
// On sira agaci (dikey kenarda; iki komsu cizer): tepe zeminden ~38 px yukarida biter.
const ON_TEPE = [[0, -24, 11, 10], [-6, -21, 6, 6], [6, -22, 6, 6], [-4, -31, 6, 5.5], [4, -32, 6, 5.5], [0, -35, 5, 4], [0, -16, 7, 4]];
const ON_ELMA = [[-6, -28], [4, -25], [-2, -19], [6, -32]];
// Arka tepe (hucre ortasinda, on siranin arkasinda; cesite gore)
const ARKA_TEPE = [
  (ay) => tepe(8, ay, [[0, -27, 7, 6.5], [-3, -32, 4.5, 4], [3, -33, 4, 4], [0, -36, 3.5, 3]], ARKA, { tohum: 331 }),
  (ay) => camTepe(8, ay - 14, [[-26, -18, 3], [-21, -12, 5], [-16, -5, 6]], ARKA_CAM, 337),
  (ay) => { const t = tepe(8, ay, [[0, -23, 6.5, 6], [-3, -27, 4, 4], [3, -28, 4, 3.5]], ARKA, { tohum: 341 }); const g = govde(8, ay, ay - 18, { yari: 1, renk: SONUK_GOVDE }); return (px, py) => t(px, py) || g(px, py); },
];

function ormanKatman(bit, cesit) {
  const { k, F, P, kac } = alanKur(bit, cesit, { kaba: 8, genlik: 0.14, tohum: 301, vGenlik: 0.15 });
  const fo = yuzSutunlari(sinirSatirlari(P), k).map((s) => (s < 0 ? -1 : Math.min(s + ORMAN.ofs, ORMAN.enAlt)));
  const ayakli = fo.some((f) => f >= 0);
  const katman = [];
  // ic: kose tepeleri (yalniz kendi hucresinde; ustteki karo kendi payini cizer)
  [[0, 0, 0], [1, 16, 0], [2, 0, 16], [3, 16, 16]].forEach(([i, ax, ay]) => {
    if (k[i]) katman.push({ z: ay + ax / 1000, ciz: tepe(ax, ay, KOSE_TEPE, KANOPI, { tohum: 311 }) });
  });
  if (kac >= 2 && !ayakli) {
    const t = IC_TEPE[cesit];
    katman.push({ z: t.y, ciz: t.cam ? camTepe(t.x, t.y, t.cam, koyu(CAM, 0.85), 313) : tepe(t.x, t.y, t.tumsek, KANOPI, { tohum: 317 + cesit }) });
  }
  if (ayakli) {
    // on sira: kuzeyi orman olan dikey kenarda agac (komsu karo ayni agaci cizer)
    const agaclar = [];
    if (k[0] && !k[2]) agaclar.push(0);
    if (k[1] && !k[3]) agaclar.push(16);
    for (const ax of agaclar) {
      const s = kenarSatiri(F, ax), fv = Math.min((s < 0 ? 8 : s) + ORMAN.ofs, ORMAN.enAlt);
      const t = tepe(ax, fv, ON_TEPE, MESE, { tohum: 321, elma: ON_ELMA }), g = govde(ax, fv, fv - 13);
      katman.push({ z: fv + ax / 1000, tasar: true, ciz: (px, py) => t(px, py) || g(px, py) });
    }
    // govdelerin arasi karanlik: iki yani agac ya da asagi inen orman olan sutunlarda
    const dibe = Array.from({ length: K }, (_, x) => P(x, K - 1));
    const karanlik = fo.map((f, x) => f >= 0
      && (agaclar.includes(0) || dibe.slice(0, x).some(Boolean))
      && (agaclar.includes(16) || dibe.slice(x + 1).some(Boolean)));
    katman.push({ z: 1.5, tasar: true, ciz: (px, py) => (karanlik[px] && py >= fo[px] - ORMAN.bant && py <= fo[px] ? KARANLIK : null) });
    if (fo.slice(2, 14).every((f) => f >= 0)) katman.push({ z: 1.8, tasar: true, ciz: ARKA_TEPE[cesit](fo[8]) });
  }
  const zemin = (px, py) => {
    if (bit === 15 || F(px + 0.5, py + 0.5) > 0.78) return KARANLIK;
    if (fo[px] >= 0 && py > fo[px] && py <= fo[px] + 2) return [...GOLGE, py === fo[px] + 1 ? 80 : 45];
    return null;
  };
  return { katman, zemin };
}

/* ------------------------------------------------------------------ ucurum */
const UCURUM = { ofs: 3, enAlt: 12, yuz: 28, yan: 5, yanOran: 0.8 };
const SERIT = Array.from({ length: K }, (_, x) => Math.round(2 * Math.sin((x / K) * 2 * Math.PI)));
/* YAN PROFIL (dogu/bati kenari): duzlugun yaninda, cim tarafinda UCURUM.yan piksel tas
 * serit. d = duzluge (ya da yuzun ucuna) yatay uzaklik; d 1 dudagin dibi, disa dogru
 * koyulasir, en dista kontur, ardindan iki piksel dip golgesi. Batiya bakan yan isikta
 * (acik), doguya bakan golgede (koyu) - yuzun paletiyle ayni taslar. */
const YAN_RENK = { bati: [TAS[4], TAS[3], TAS[3], TAS[2], TAS[0]], dogu: [TAS[3], TAS[2], TAS[2], TAS[1], TAS[0]] };
const YAN_GOLGE = [90, 45];
const CATLAK = [[4, 11, 7], [4, 11, 1], [4, 11, 13]];          // yuzdeki dikey catlak sutunlari (cesite gore biri degisir)
const CATLAK_BAS = Array.from({ length: K }, (_, x) => 0.1 + hash(x, 5, 9) * 0.35);
const KIRINTI = [                                               // [x, rx, ry] yuz dibindeki tas kirintisi
  [[4, 2, 1.5], [11, 3, 2]],
  [[7, 2.5, 1.8]],
  [[3, 1.5, 1.2], [9, 2, 1.5], [13, 1.5, 1.2]],
];
const CALI = MESE;
// Duzluk susu: cesit 1 ot tutamlari (her yerde), cesit 2 yalniz ic karoda kucuk cali (seyrek kalsin)
const TUTAM = [[], [[4, 5], [11, 10], [6, 12]], [[12, 4]]];
const DUZLUK_CALI = { x: 7, y: 9, tumsek: [[0, 0, 4.5, 2.8], [-2.5, -0.8, 2.6, 2.2], [2, -1.2, 2.8, 2.3]] };

function ucurumKatman(bit, cesit) {
  const { k, P } = alanKur(bit, cesit, { kaba: 8, genlik: 0.14, tohum: 401, vGenlik: 0.15 });
  const fo = yuzSutunlari(sinirSatirlari(P), k).map((s) => (s < 0 ? -1 : Math.min(s + UCURUM.ofs, UCURUM.enAlt)));
  const H = UCURUM.yuz, catlak = new Set(CATLAK[cesit]);

  /* Yan profil seridi (YAN_RENK). Iki kaynak:
   *   - duzluk: ayni satirda d piksel dogu/batida duzluk var ve kenar dikeye yakin
   *     (gurultusuz bilineer egim |du| >= yanOran * |dv|; kuzey kenari serit almaz);
   *   - yuzun ucu: karo icinde biten yuzun bati/dogu ucunun yaninda, ayak satirina
   *     kadar - koseli karoda yan duvar yuzle birlesir, basamak tek duvar okunur.
   * Yalniz kendi hucresinde ve yuz sutunu olmayan cim pikselinde. Dikis: P surekli alan,
   * renk yalniz (d, py) ile; ust ve alt karo ayni seridi cizer. */
  const egim = (x, y) => {
    const u = Math.min(1, Math.max(0, x / K)), v = Math.min(1, Math.max(0, y / K));
    return [(k[1] - k[0]) * (1 - v) + (k[3] - k[2]) * v, (k[2] - k[0]) * (1 - u) + (k[3] - k[1]) * u];
  };
  const uclar = [];
  for (let x = 0; x < K; x++) {
    if (fo[x] < 0) continue;
    if (x > 0 && fo[x - 1] < 0) uclar.push({ x, yon: 'bati', f: fo[x] });
    if (x < K - 1 && fo[x + 1] < 0) uclar.push({ x, yon: 'dogu', f: fo[x] });
  }
  const SON = UCURUM.yan + YAN_GOLGE.length;
  /** -> { d, yon: 'bati'|'dogu', dip: 0|1|2 } ya da null. Sira: tas, yan golgesi, dip golgesi. */
  const serit = (px, py) => {
    if (px < 0 || px >= K || py < 0 || py >= K || P(px, py)) return null;
    let en = null, enSira = Infinity;
    const al = (d, yon, dip = 0) => { const s = dip ? SON + d : d; if (s < enSira) { enSira = s; en = { d, yon, dip }; } };
    const [du, dv] = egim(px + 0.5, py + 0.5);
    if (du !== 0 && Math.abs(du) >= UCURUM.yanOran * Math.abs(dv)) {
      for (let d = 1; d <= SON; d++) if (P(px + Math.sign(du) * d, py)) { al(d, du > 0 ? 'bati' : 'dogu'); break; }
    }
    if (fo[px] < 0) {
      for (const u of uclar) {
        const d = u.yon === 'bati' ? u.x - px : px - u.x;
        if (d < 1 || d > SON) continue;
        if (py <= u.f) al(d, u.yon);
        else if (py <= u.f + YAN_GOLGE.length && d <= UCURUM.yan) al(d, u.yon, py - u.f);
      }
    }
    return en;
  };
  const yanRenk = (s, py) => {
    let c = YAN_RENK[s.yon][s.d - 1];
    if (s.d >= 2 && s.d < UCURUM.yan) {
      if ((py + 3) % 8 === 0) c = TAS[s.yon === 'bati' ? 2 : 1];                       // katman cizgisi (16'da tekrar)
      else if (hash(s.d, py, 23 + (s.yon === 'bati' ? 0 : 1)) < 0.1) c = TAS[s.yon === 'bati' ? 2 : 1];
    }
    return c;
  };
  /** Yuzun ucundaki sutunun yaninda yan serit var mi (o zaman uc konturu cizilmez). */
  const yanaDayali = (px, py) => {
    const s = (x) => { const a = serit(x, Math.max(0, py)); return a && !a.dip && a.d === 1; };
    return (px > 0 && fo[px - 1] < 0 && s(px - 1)) || (px < K - 1 && fo[px + 1] < 0 && s(px + 1));
  };

  const katman = [];
  // yuz: ayak satirindan H piksel yukari (tasar); ustte yosunlu dudak
  katman.push({
    z: 5, tasar: true,
    ciz: (px, py) => {
      const f = fo[px]; if (f < 0) return null;
      const ust = f - H, j = py - ust;
      if (j < -1 || py > f) return null;
      if (j === -1) return YOSUN[hash(px, 1, 6) < 0.5 ? 1 : 0];
      if (j === 0) return YOSUN[hash(px, 0, 6) < 0.5 ? 2 : 1];
      if (py === f) return TAS[0];
      // yuzun dogu/bati ucu: yan duvara dayaliysa kontur yok (tek kaya), degilse koyu kontur
      if (((px > 0 && fo[px - 1] < 0) || (px < K - 1 && fo[px + 1] < 0)) && !yanaDayali(px, py)) return TAS[0];
      const d = j / H;
      let c = d < 0.15 ? TAS[4] : d < 0.5 ? TAS[3] : d < 0.82 ? TAS[2] : TAS[1];
      if ((j + SERIT[px]) % 9 === 0 && j > 2) c = TAS[1];
      if (catlak.has(px) && d > CATLAK_BAS[px]) c = TAS[0];
      else if (catlak.has(px - 1) && d > 0.1) c = TAS[4];
      if (hash(px, j, 21 + cesit) < 0.06) c = TAS[d < 0.5 ? 2 : 1];
      return c;
    },
  });
  // yuzun ucundaki yan serit tasma alaninda da yuz boyunca yukari cikar (ustte dudak): basamaktaki
  // kisa yuz tek basina duran tas gibi degil, yan duvari olan bir kose gibi okunur
  // (yalniz ucun yani hucrenin ust satirinda cimse: yan duvar kuzeye devam ediyor; duzluge dayanan uc
  // duzlugun ustune tas cizmesin)
  const tasanUclar = uclar.filter((u) => !P(u.yon === 'bati' ? u.x - 1 : u.x + 1, 0));
  if (tasanUclar.length) katman.push({
    z: 5.5, tasar: true,
    ciz: (px, py) => {
      if (py >= 0 || fo[px] >= 0) return null;
      for (const u of tasanUclar) {
        const d = u.yon === 'bati' ? u.x - px : px - u.x, j = py - (u.f - H);
        if (d < 1 || d > UCURUM.yan || j < -1) continue;
        if (j === -1) return YOSUN[hash(px, 1, 6) < 0.5 ? 1 : 0];
        if (j === 0) return YOSUN[hash(px, 0, 6) < 0.5 ? 2 : 1];
        return yanRenk({ d, yon: u.yon }, ((py % K) + K) % K);
      }
      return null;
    },
  });
  // dipte tas kirintisi (kendi hucresinde tamamlanir)
  for (const [x, rx, ry] of KIRINTI[cesit]) {
    const sut = fo.slice(Math.max(0, Math.floor(x - rx)), Math.ceil(x + rx) + 1);
    if (sut.some((f) => f < 0)) continue;
    const alt = Math.min(Math.max(...sut) + 3, K - 2);
    katman.push({ z: 6 + x / 100, ciz: kayaParca(x, Math.round(alt - ry), [[0, 0, rx, ry]], { yosun: false, tohum: 71 + x }) });
  }
  // duzlukte kucuk cali: yalniz ic karonun bir cesidinde
  if (bit === 15 && cesit === 2) katman.push({ z: 4, ciz: tepe(DUZLUK_CALI.x, DUZLUK_CALI.y, DUZLUK_CALI.tumsek, CALI, { tohum: 351 }) });
  // ot tutamlari (cim() tutami gibi: koyu taban, acik uc); dudaga 2 px'ten yakinsa cizilmez
  const tutam = new Map();
  for (const [x, y] of TUTAM[cesit]) {
    if (![[-2, -4], [3, -4], [-2, 2], [3, 2]].every(([a, b]) => P(x + a, y + b))) continue;
    [[0, 0, PAL.g0], [1, 0, PAL.g0], [0, -1, PAL.g2], [1, -1, PAL.g0], [1, -2, PAL.g2]].forEach(([a, b, c]) => tutam.set(`${x + a},${y + b}`, c));
  }
  const zemin = (px, py) => {
    if (P(px, py)) {
      if (!P(px, py - 1) || !P(px - 1, py) || !P(px + 1, py)) return YOSUN[hash(px, py, 7) < 0.5 ? 3 : 2];   // duzluk dudagi
      return tutam.get(`${px},${py}`) || (hash(px, py, 5 + cesit) < 0.05 ? PAL.g2 : PAL.g1);
    }
    const s = serit(px, py);
    if (s && !s.dip && s.d <= UCURUM.yan) return yanRenk(s, py);           // yan profil (dogu/bati)
    if (fo[px] >= 0 && py > fo[px] && py <= fo[px] + 3) return [...GOLGE, [110, 70, 35][py - fo[px] - 1]];
    if (s) return [...GOLGE, YAN_GOLGE[(s.dip || s.d - UCURUM.yan) - 1]];   // yan seridin dibi ve yani
    if (P(px, py + 1)) return TAS[1];                                       // kuzey kenari
    return null;
  };
  return { katman, zemin };
}

/* -------------------------------------------------------------------- kaya */
const KOSE_KAYA = [[0, -0.5, 9.5, 8], [-4.5, 1.5, 5.5, 5], [4.5, 1, 5.5, 5.5], [-1, -4, 7, 5]];
// Hucre ici kayalar (sekli hucrede tamamlanir; alt kenar <= 13: golgesi hucrede kalir)
const IC_KAYA = [
  [{ x: 8, y: 7, par: [[0, 0, 6, 5.5], [-3, 1, 3.5, 3.5], [3, 1, 3.5, 3.5], [-1, -2.5, 4.5, 3.5]] }],
  [{ x: 5, y: 7, par: [[0, 0, 4, 3.5], [-1, -1.5, 3, 2.5]] }, { x: 11, y: 8, par: [[0, 0, 4, 3.5], [1, -1, 3, 2.5]] }],
  [{ x: 8, y: 6, par: [[0, 0, 5.5, 5], [-2, -2, 4, 3]] }, { x: 4, y: 10, par: [[0, 0, 3, 2.2]] }],
];

function kayaKatman(bit, cesit) {
  const { k, B, F, kac } = alanKur(bit, cesit, { kaba: 4, genlik: 0.15, tohum: 501 });
  const katman = [];
  [[0, 0, 0], [1, 16, 0], [2, 0, 16], [3, 16, 16]].forEach(([i, ax, ay]) => {
    if (k[i]) katman.push({ z: ay + ax / 1000, ciz: kayaParca(ax, ay, KOSE_KAYA, { tohum: 61, altKes: 6.5 }) });
  });
  // hucre ici kayalar: engelli hucrede (en az 2 kose), merkezi yigin tarafinda olanlar (yan karoda cime dusmesin)
  if (kac >= 2) IC_KAYA[cesit].forEach((p, i) => {
    if (B(p.x + 0.5, p.y + 0.5) > 0.4) katman.push({ z: p.y + p.x / 1000, ciz: kayaParca(p.x, p.y, p.par, { tohum: 81 + cesit * 5 + i }) });
  });
  const ortulu = (px, py) => katman.some((s) => s.ciz(px, py));
  const zemin = (px, py) => {
    if (bit === 15 || F(px + 0.5, py + 0.5) > 0.78) return TAS[0];
    if (ortulu(px, py - 1)) return [...GOLGE, 95];
    if (ortulu(px, py - 2)) return [...GOLGE, 50];
    return null;
  };
  return { katman, zemin };
}

/* ------------------------------------------------------------------ resim */
const KATMAN = { orman: ormanKatman, ucurum: ucurumKatman, kaya: kayaKatman };

/** Tek karo (16 x 48): katmanlar one gore siralanir; zemin en arkada ve yalniz kendi hucresinde. */
function karoCiz(t, ox, oy, set, bit, cesit) {
  const { katman, zemin } = KATMAN[set](bit, cesit);
  const sirali = [...katman].sort((a, b) => b.z - a.z);
  for (let ty = 0; ty < SINIR.karoH; ty++) for (let px = 0; px < K; px++) {
    const py = ty - TASMA;
    let c = null;
    for (const s of sirali) { if (py < 0 && !s.tasar) continue; c = s.ciz(px, py); if (c) break; }
    if (!c && py >= 0) c = zemin(px, py);
    if (c) t.koy(ox + px, oy + ty, c);
  }
}

/** Butun karo seti: 256 x 432 (16 sutun x 9 satir, karo 16 x 48). Sutun 0 (bos) cizilmez. */
export function sinirResmi() {
  const t = new Tuval(SINIR.sutun * SINIR.karoW, SINIR.satirSayisi * SINIR.karoH);
  for (const set of SINIR.setler) for (let c = 0; c < SINIR.cesit; c++) for (let bit = 1; bit < 16; bit++) {
    const id = sinirId(set, bit, c);
    karoCiz(t, (id % SINIR.sutun) * SINIR.karoW, Math.floor(id / SINIR.sutun) * SINIR.karoH, set, bit, c);
  }
  return t;
}

/* -------------------------------------------------------------------- tsj */
/* Yuzey maskesi yok: yukleyici 404 yoklamasin diye acikca bildirilir (meadow_zemin gibi). */
export const YUZEYSIZ = [{ name: 'yuzey', type: 'bool', value: false }];
export const renkHex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
export const wangId = (bit) => [0, bit & 2 ? 1 : 0, 0, bit & 8 ? 1 : 0, 0, bit & 4 ? 1 : 0, 0, bit & 1 ? 1 : 0];

/** Tiled tileset JSON'u (meadow_zemin bicimi). Karo 16 x 48: Tiled hucrenin altina hizalar. */
export function sinirTsj(resim) {
  const tiles = [];
  for (const set of SINIR.setler) for (let c = 0; c < SINIR.cesit; c++) for (let bit = 1; bit < 16; bit++) {
    tiles.push({ id: sinirId(set, bit, c), type: sinirTuru(set), ...(bit === 15 ? { probability: IC_OLASILIK[c] } : {}) });
  }
  tiles.sort((a, b) => a.id - b.id);
  const wangsets = SINIR.setler.map((set) => {
    const wangtiles = [];
    for (let c = 0; c < SINIR.cesit; c++) for (let bit = 1; bit < 16; bit++) wangtiles.push({ tileid: sinirId(set, bit, c), wangid: wangId(bit) });
    const temsil = sinirId(set, 15, 0);
    return {
      name: set, type: 'corner', tile: temsil,
      colors: [{ name: set, color: renkHex(TILE_COLORS[sinirTuru(set)]), probability: 1, tile: temsil }],
      wangtiles,
    };
  });
  return {
    type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'sinir_zemin',
    image: 'sinir_zemin.png', imagewidth: resim.w, imageheight: resim.h,
    tilewidth: SINIR.karoW, tileheight: SINIR.karoH, columns: SINIR.sutun, tilecount: SINIR.sutun * SINIR.satirSayisi,
    margin: 0, spacing: 0, properties: YUZEYSIZ, tiles, wangsets,
  };
}

/* --------------------------------------------------------------- onizleme */
const ONCELIK = { u: 'ucurum', k: 'kaya', o: 'orman' };          // ayni hucrede: ucurum > kaya > orman
const agirlikla = (olasilik, r) => { let a = 0; const top = olasilik.reduce((s, p) => s + p, 0); for (let i = 0; i < olasilik.length; i++) { a += olasilik[i] / top; if (r < a) return i; } return olasilik.length - 1; };

/**
 * Kose haritasindaki (tx, ty) hucresinin sinir karosu. koseler: [SolUst, SagUst, SolAlt, SagAlt]
 * harfleri; 'o' orman, 'u' ucurum, 'k' kaya, baska her harf sinir degil.
 * Set = koselerdeki en yuksek oncelikli set (ucurum > kaya > orman); bit = sinir olan
 * BUTUN koseler (iki firca bulusunca bosluk kalmasin). Cesit hucrenin hash'inden (ic
 * karoda Tiled olasiligiyla). Sinir yoksa null. Onizleme ve deneme haritasi ayni kurali kullanir.
 */
export function sinirHucresi(koseler, tx, ty) {
  const harf = ['u', 'k', 'o'].find((h) => koseler.includes(h));
  if (!harf) return null;
  const bit = koseler.reduce((b, h, i) => b | (ONCELIK[h] ? 1 << i : 0), 0);
  const cesit = bit === 15 ? agirlikla(IC_OLASILIK, hash(tx, ty, 902)) : Math.floor(hash(tx, ty, 903) * SINIR.cesit);
  return { set: ONCELIK[harf], bit, cesit };
}

/**
 * Kose haritasindan (satir basina karakter: '.' bos, 'o' orman, 'u' ucurum, 'k' kaya)
 * Tiled gibi bir goruntu: cim zemin, ustune fircalar satir satir, hucrenin altina hizali.
 * Hucre kurali sinirHucresi.
 */
export function sinirOnizleme(kose) {
  const resim = sinirResmi(), cimler = [0, 1, 2, 3].map(cim);
  const W = kose[0].length - 1, H = kose.length - 1;
  const t = new Tuval(W * K, H * K);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t.bas(cimler[agirlikla(CIM_OLASILIK, hash(x, y, 901))], x * K, y * K);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = sinirHucresi([kose[y][x], kose[y][x + 1], kose[y + 1][x], kose[y + 1][x + 1]], x, y);
    if (!h) continue;
    const id = sinirId(h.set, h.bit, h.cesit);
    t.bas(resim, x * K, y * K - TASMA, { kaynak: [(id % SINIR.sutun) * SINIR.karoW, Math.floor(id / SINIR.sutun) * SINIR.karoH, SINIR.karoW, SINIR.karoH] });
  }
  return t;
}
