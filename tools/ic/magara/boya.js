/**
 * tools/ic/magara/boya.js
 * ---------------------------------------------------------------------------
 * MAGARA ZEMIN BOYACISI: plandan (plan.js) dunya pikseli. Kaya, on yuz, zemin,
 * camur, yosun, islak, ucurum, teras ve dort karelik su TEK RESIM olarak boyanir;
 * karolara bolmek haritayi yazanin isi. Her sey surekli alandan okunur (dalga,
 * uzaklik), bu yuzden karo sinirinda dikis olmaz.
 *
 * Isik sol ustten gelir. Ton buyudukce renk acilir (doku.js RENK).
 *
 * GOLGE KURALI: mesalenin golgesi 'duvar' karolarindan (sekil.js engeller) duser, yani
 * karo koselidir. Kenari gorunmesin diye duvar karosunda RENK.ust'un dorduncu tonundan
 * acik piksel olmaz: zemin ve on yuz oraya tasmaz, kayanin ustu oraya varmadan kararir.
 *
 * Dosya yazmaz; ayni plan ayni bayti verir.
 * ---------------------------------------------------------------------------
 */
import { hash } from '../../dunya/firca.js';
import { koseler, karolar, engeller } from './sekil.js';
import { RENK, ton, dalga, tasHucresi, maske, parcalar, ayikla, uzaklikAlani } from './doku.js';

/** Suyun bir karesinin suresi (ms); kare sayisi 4. */
export const KARE_MS = 260;
const KARE = 4;

const K = 16;
const YUZ = 37;                                            // kayanin on yuzu, px (siginakta tam bu, magarada oynar)
const TERAS = 19;                                          // teras duvarinin boyu
const DIP = 62;                                            // ucurumun gorunen duvari; altinda karanlik
const ADA_EN_COK = 160 * K * K;                            // bundan kucuk kaya parcasi adadir: ustu isikli
const GOLGE = { duvar: 9, su: 12, teras: 4 };              // kuzeydeki kayanin ve terasin dusurdugu golge, px

const EN_ACIK = 3;                                         // duvar karosunda RENK.ust'un en acik tonu
const KARARMA = 9;                                         // ada ustunun kararmaya basladigi yer: duvar karosuna uzaklik, px

const BIRIKINTI = 2;                                       // su maskesinde: 1 su, 2 birikinti

const sinirla = (v, enAz, enCok) => Math.max(enAz, Math.min(enCok, v));

/** Kuzeye dogru en cok `boy` piksel icinde kosulu saglayan ilk pikselin uzakligi; yoksa 0. */
function kuzeyde(i, W, boy, kosul) {
  for (let j = 1; j <= boy && i - j * W >= 0; j++) if (kosul(i - j * W)) return j;
  return 0;
}

/* ------------------------------------------------------------------ maskeler */
/** Butun piksel maskeleri ve uzaklik alanlari. engel: karo basina engel turu (sekil.js engeller). */
function maskeler(kat, kose, engel) {
  const W = kat.W * K, H = kat.H * K, A = W * H;
  const duvar = new Uint8Array(A).map((_, i) => (engel[Math.floor(i / W / K) * kat.W + ((i % W) >> 4)] === 'duvar' ? 1 : 0));
  const duvara = uzaklikAlani(duvar, W, 0, 16);
  const kes = (ad, genlik, kaba, tohum) => maske(kose[ad], kose.duz, { genlik, kaba, tohum });
  // Zemin duvar karosuna 4-7 px'ten cok yaklasmaz: kayanin isikli kenar seridi oraya tasmasin.
  // Pay puruzludur, kenar karo cizgisi gibi duz kesilmez. Yurunur karo duvardan en az 16 px uzaktadir, etkilenmez.
  const pay = (i) => 4 + dalga(i % W, Math.floor(i / W), 4, 317) * 3;
  const acik = ayikla(kes('acik', 0.34, 9, 5).map((v, i) => (v && duvara[i] < 7 && duvara[i] < pay(i) ? 0 : v)), W, 420);
  /** Acik alanin icinde kalan kismi (haric: baska maskenin aldigi yer). */
  const icerde = (m, haric) => Uint8Array.from(m, (v, i) => (v && acik[i] && !haric?.[i] ? 1 : 0));
  const su = icerde(ayikla(kes('su', 0.26, 10, 25), W, 260));
  const ucurum = icerde(ayikla(kes('bosluk', 0.34, 8, 15), W, 300), su);
  const yuksek = icerde(ayikla(kes('kot', 0.24, 9, 35), W, 400));
  const camur = ayikla(kes('camur', 0.62, 7, 45), W, 40);
  return {
    W, H, A, duvara, acik, su, ucurum, yuksek, camur,
    yosun: kes('yosun', 0.7, 5, 55), islak: kes('islak', 0.6, 9, 65), duz: kes('duz', 0, 9, 1),
    ada: adalar(acik, W),
    // uzakliklar: ...Ici = kendi icinden kenarina, ...ya = disaridan ona
    kayaIci: uzaklikAlani(acik, W, 0, 40), kayaya: uzaklikAlani(acik, W, 1, 40),
    suIci: uzaklikAlani(su, W, 1, 40), suya: uzaklikAlani(su, W, 0, 12),
    ucuruma: uzaklikAlani(ucurum, W, 0, 8), yuksekIci: uzaklikAlani(yuksek, W, 1, 10), camurIci: uzaklikAlani(camur, W, 1, 20),
  };
}

/** Salonun ortasinda duran kaya parcalari. */
function adalar(acik, W) {
  const ada = new Uint8Array(acik.length);
  parcalar(acik, W, (p, n) => { if (!acik[p[0]] && n < ADA_EN_COK) for (let i = 0; i < n; i++) ada[p[i]] = 1; });
  return ada;
}

/* ------------------------------------------------------------------- on yuzler */
/**
 * Kameraya bakan dik yuzler, sutun sutun:
 *   yuz / yuzBoy   kayanin on yuzu: ayaktan yukseklik ve o sutundaki boyu
 *   teras          teras duvari: ust kenardan asagi 1..TERAS
 *   dip            ucurumun duvari: kenardan asagi 1..DIP
 */
function onYuzler(m) {
  const { W, H, A, acik, duz, duvara } = m;
  const yuz = new Uint8Array(A), yuzBoy = new Uint8Array(A), teras = new Uint8Array(A), dip = new Uint8Array(A);
  /** Sutunun boyu: magarada oynar, siginagin duvarinda sabit. Duvar karosuna tasmaz. */
  const boyu = (x, ayak) => {
    const siginak = ayak + 2 < H && duz[(ayak + 2) * W + x];
    const boy = siginak ? YUZ : Math.round(YUZ - 5 + dalga(x, 7, 11, 91) * 8 + dalga(x, 7, 4, 92) * 3);
    let yer = 1;
    while (yer < boy && ayak > yer && duvara[(ayak - yer - 1) * W + x]) yer++;
    return yer;
  };
  for (let x = 0; x < W; x++) {
    for (let y = H - 1, ayak = -1, boy = 0; y >= 0; y--) {
      const i = y * W + x;
      if (acik[i]) { ayak = y; boy = 0; continue; }
      if (ayak < 0) continue;
      boy ||= boyu(x, ayak);
      if (ayak - y <= boy) { yuz[i] = ayak - y; yuzBoy[i] = boy; } else ayak = -1;
    }
    for (let y = 0, kenar = -1; y < H; y++) {
      const i = y * W + x;
      if (m.yuksek[i]) kenar = y;
      else if (kenar >= 0 && acik[i] && y - kenar <= TERAS) teras[i] = y - kenar;
      else kenar = -1;
    }
    for (let y = 0, kenar = -1; y < H; y++) {
      const i = y * W + x;
      if (!m.ucurum[i]) kenar = y;
      else if (kenar >= 0 && y - kenar <= DIP) dip[i] = y - kenar;
    }
  }
  inceYuzleriSil(yuz, m);
  return { yuz, yuzBoy, teras, dip };
}

/** Uc pikselden ince yuz cikintilarini siler: kayanin ustunde tek tuk diken kalmasin. */
function inceYuzleriSil(yuz, { W, A, acik }) {
  const dolu = (i) => yuz[i] || acik[i];
  const yanda = (i, yon) => { let n = 0; while (n < 3 && dolu(i + yon * (n + 1))) n++; return n; };
  for (let tur = 0; tur < 3; tur++) for (let i = W; i < A - W; i++) {
    if (!yuz[i] || dolu(i - W) || yanda(i, -1) + yanda(i, 1) >= 3) continue;
    for (let j = i; yuz[j] && !(yuz[j - 1] && yuz[j + 1]); j += W) yuz[j] = 0;
  }
}

/* ------------------------------------------------------------------------ kaya */
/** Yigma tas yuzun tonu; t: ayaktan yukseklik 0..1. Alti golgeli, ust kenari isikli. */
function tasYuz(x, y, t) {
  const h = tasHucresi(x + (dalga(x, y, 9, 303) - 0.5) * 5, y * 0.8, 15, 17, 301);
  let v = 3.5 + (h.zar - 0.5) * 1.9 - (h.dx + h.dy) * 2.1 + (dalga(x, y, 22, 302) - 0.5) * 1.6;
  if (h.ara < 1) v -= 1.9;                                 // derz
  else if (h.ara < 2.1 && h.dx + h.dy < 0) v += 0.9;       // tasin isikli kenari
  v += t > 0.82 ? 1.2 : t < 0.14 ? -1.5 : t < 0.3 ? -0.6 : 0;
  return ton(RENK.yuz, v, x, y, 0.7);
}

/** Siginagin duvari: dikey tahtalar, ustte ve dize yakin yerde kiris. */
function tahtaDuvar(m, i, x, y) {
  const yer = m.yuz[i], boy = m.yuzBoy[i], tahta = Math.floor((x + (y >> 9)) / 7), u = x % 7;
  const kiris = yer >= boy - 4 || (yer > 12 && yer < 16);
  let v = kiris ? 4.6 : 3 + (hash(tahta, 3, 7) - 0.5) * 1.4 + (u === 0 ? -2 : u === 1 ? 0.8 : 0) - (yer / boy < 0.12 ? 1.4 : 0);
  if (kiris && (yer === boy - 4 || yer === 13)) v -= 2.4;  // kirisin alti
  if (hash(x >> 1, y >> 3, 12) < 0.1) v -= 0.8;            // damar
  return ton(RENK.tahta, v, x, y, 0.5);
}

function onYuzRengi(m, i, x, y) {
  const yer = m.yuz[i], boy = m.yuzBoy[i];
  if (m.duz[Math.min(m.A - 1, i + (yer + 1) * m.W)]) return tahtaDuvar(m, i, x, y);
  if (yer > boy - 2) return RENK.yuz[yer === boy ? 6 : 7];  // ust dudak
  return tasYuz(x, y, yer / boy);
}

/** Buyuk kayanin ustu: iceri dogru karanlik. uzak: kayanin kenarina uzaklik. */
function buyukKayaUstu(x, y, uzak, duvara) {
  const h = tasHucresi(x, y, 15, 12, 311);
  const v = Math.max(0, 3.9 - (uzak - 4) * 0.13) + (h.zar - 0.5) * 0.9 - (h.ara < 1 ? 1 : 0);
  return ton(RENK.ust, Math.min(v, EN_ACIK + duvara * 0.1), x, y, 0.9);
}

/**
 * Salon ortasindaki kaya adasinin ustu: kenari isikli taslar ve yosun, ortasi ayni taslarin
 * karanlikta kalani. Kararma duvar karosuna varmadan biter; baslangici gurultuyle oynar ki
 * karo kosesi okunmasin.
 */
function adaUstu(x, y, uzak, duvara) {
  const koyu = duvara ? sinirla(1.25 - (duvara + (dalga(x, y, 6, 316) - 0.5) * 5) / KARARMA, 0, 1) : 1;
  const yosun = dalga(x, y, 5, 314) + dalga(x, y, 14, 315) * 0.7 - koyu * 0.4;
  if (yosun > 1.02 && duvara) return ton(RENK.yosun, 1.4 + (yosun - 1.02) * 9 - koyu * 2, x, y, 0.6);
  if (uzak <= 2.4) return ton(RENK.yuz, 7, x, y, 0.5);     // isikli kenar
  const h = tasHucresi(x, y, 14, 11, 312);
  const v = 4.5 + (h.zar - 0.5) * 1.5 - (h.dx + h.dy) * 1.6 - (h.ara < 1 ? 1.9 : 0) + (dalga(x, y, 18, 313) - 0.5) * 1.4;
  if (koyu === 1) return ton(RENK.ust, Math.min(EN_ACIK, v * 0.6), x, y, 0.5);
  return ton(RENK.yuz, v * (1 - koyu) + v * 0.2 * koyu, x, y, 0.5);
}

/** Kayanin ustu: yuzun ve kenarin dibinde koyu cizgi, buyuk kayada isikli serit ve iceri dogru karanlik. */
function kayaUstuRengi(m, i, x, y) {
  const uzak = m.kayaIci[i], duvara = m.duvara[i];
  if (uzak <= 1.1 || m.yuz[i + m.W]) return RENK.ust[0];
  if (m.ada[i]) return adaUstu(x, y, uzak, duvara);
  if (uzak <= 3.9) return RENK.ust[hash(x >> 1, y >> 1, 9) < 0.18 ? 4 : uzak <= 2.4 ? 6 : 5];
  return buyukKayaUstu(x, y, uzak, duvara);
}

/* ---------------------------------------------------------------------- ucurum */
function ucurumRengi(m, i, x, y) {
  const yer = m.dip[i];
  if (!yer) return ton(RENK.ucurum, 0.6 + dalga(x, y, 40, 331) * 1.6 - (dalga(x, y, 13, 332) < 0.3 ? 0.5 : 0), x, y, 1);
  if (yer === 1) return RENK.yuz[1];
  const h = tasHucresi(x, y * 0.8, 12, 16, 321);
  const v = (3.6 + (h.zar - 0.5) * 1.8 - (h.ara < 1.1 ? 1.6 : 0)) * (1 - yer / DIP * 1.05);   // dibe dogru kararir
  return ton(RENK.yuz, Math.max(-0.4, v), x, y, 0.9);
}

/* ----------------------------------------------------------------------- zemin */
/* Zemin adimlari ayni nesneyi isler: { v: ton, renkler: palet, iri, orta: ortak dalgalar }. */

/** Cakil: 9 px'lik gozlerin yedide birinde bir iki piksellik tas ve golgesi. */
function cakil(p, x, y) {
  const a = Math.floor(x / 9), b = Math.floor(y / 9), zar = hash(a, b, 351);
  if (zar >= 0.14) return;
  const boy = zar < 0.04 ? 2 : 1;
  const u = x - (a * 9 + 2 + Math.floor(hash(a, b, 352) * 5)), w = y - (b * 9 + 2 + Math.floor(hash(a, b, 353) * 5));
  if (u < 0 || u > boy || w < 0 || w > boy) return;
  if (w === boy) p.v = 1.2;
  else p.v = w === 0 && u < boy ? 6.6 : 4.6;
}

/** Catlakli tas zemin; butun ortulerin altinda bu var. */
function tasZemin(x, y) {
  const iri = dalga(x, y, 46, 341) - 0.5, orta = dalga(x, y, 15, 342) - 0.5;
  const h = tasHucresi(x + orta * 9, y + iri * 6, 27, 20, 343), catlak = dalga(x, y, 24, 344);
  const p = { v: 3.55 + iri * 2.5 + orta * 1.1 + (h.zar - 0.5) * 0.9, renkler: RENK.zemin, iri, orta };
  if (h.ara < 1.1 && catlak > 0.44) p.v -= 1.7;
  else if (h.ara < 2.3 && h.dy < 0 && catlak > 0.5) p.v += 0.55;
  cakil(p, x, y);
  return p;
}

/** Siginagin tahta zemini; yer yer kirilmis, altindan tas gorunur. */
function tahtaZemin(p, x, y) {
  const sira = Math.floor(y / 8), derz = y % 8, kay = x + hash(sira, 2, 5) * 40, tahta = Math.floor(kay / 34);
  p.renkler = RENK.tahta;
  p.v = 3.6 + (hash(tahta, sira, 6) - 0.5) * 1.5 + (dalga(x, y, 5, 361) - 0.5) * 0.8;
  if (derz === 7 || Math.floor(kay) % 34 === 0) p.v -= 1.9;
  else if (derz === 0) p.v += 0.7;
  const delik = dalga(x, y, 22, 362) + (hash(tahta, sira, 363) - 0.5) * 0.16;
  if (delik > 0.8) { p.renkler = RENK.zemin; p.v = 1.7 + p.orta * 2.4 + (hash(x >> 1, y >> 1, 364) - 0.5) * 0.8; }
  else if (delik > 0.77) p.v = 1;
}

/** Islak tas: koyu, yatay parildamalar. */
function islat(p, x, y) {
  p.v -= 1.15;
  if (dalga(x * 0.6, y * 2.2, 7, 371) > 0.77) p.v += 1.7;
}

/** Camur: koyu kenar, icinde isikli dudak, ustunde yatay islak izler. */
function camurla(p, x, y, uzak) {
  p.renkler = RENK.camur;
  p.v = 2.9 + p.iri * 1.4 + p.orta * 2.1;
  if (uzak <= 1.2) p.v = 1; else if (uzak <= 2.6) p.v += 0.9;
  const iz = dalga(x * 0.7, y * 1.7, 6, 381);
  if (iz > 0.79) p.v = 5.6; else if (iz > 0.73) p.v += 1; else if (iz < 0.2) p.v -= 1.2;
}

/** Yosun: kume kume; kumenin kiyisinda alttaki zemin koyulasir. */
function yosunla(p, x, y) {
  const s = dalga(x, y, 4, 391) + (dalga(x, y, 11, 392) - 0.5) * 0.7;
  if (s > 0.43) {
    p.renkler = RENK.yosun;
    p.v = 0.8 + (s - 0.43) * 5.6 + p.orta * 1.4;
    if (hash(x, y, 393) < 0.04) p.v += 1.3;
  } else if (s > 0.36) p.v -= 0.7;
}

/** Golge ve kenarlar: duvar dibi, teras, su kiyisi, ucurum agzi. */
function golgele(p, m, i) {
  const { W, acik, yuksek, teras } = m, kaya = m.kayaya[i], suya = m.suya[i], ucuruma = m.ucuruma[i], ic = m.yuksekIci[i];
  if (kaya < 9) {
    const j = kuzeyde(i, W, GOLGE.duvar, (n) => !acik[n]);
    if (j) p.v -= (10 - j) * 0.24; else if (kaya < 3.5) p.v -= (3.6 - kaya) * 0.42;
  }
  if (yuksek[i]) { if (ic <= 2.2 && kaya > 3) p.v = ic <= 1.2 ? 7 : 6; }           // terasin isikli kenari
  else if (yuksek[i - 1] || yuksek[i + 1]) p.v -= 2.5;
  else { const j = kuzeyde(i, W, GOLGE.teras, (n) => teras[n]); if (j) p.v -= (5 - j) * 0.5; }
  if (suya < 7) p.v -= (7 - suya) * 0.2 + (suya < 2 ? 0.7 : 0);
  if (ucuruma < 4) p.v = ucuruma <= 1.2 ? 1 : ucuruma <= 2.6 ? 6.6 : p.v + 0.7;
}

/** Terasin duvari: kisa on yuz. */
function terasRengi(yer, x, y) {
  if (yer === 1) return RENK.yuz[7];
  if (yer >= TERAS) return RENK.yuz[0];
  return tasYuz(x, y + 700, (1 - yer / TERAS) * 0.9);
}

function zeminRengi(m, i, x, y) {
  if (m.teras[i]) return terasRengi(m.teras[i], x, y);
  const p = tasZemin(x, y);
  if (m.yuksek[i]) p.v += 0.5;
  if (m.duz[i]) tahtaZemin(p, x, y);
  else {
    if (m.islak[i]) islat(p, x, y);
    if (m.camur[i]) camurla(p, x, y, m.camurIci[i]);
    if (m.yosun[i]) yosunla(p, x, y);
  }
  golgele(p, m, i);
  return ton(p.renkler, p.v, x, y, 0.5);
}

/* -------------------------------------------------------------------------- su */
/** Birikintiler: su maskesine kucuk su olarak eklenir, cevresine islak halka boyanir. */
function birikintiler(kat, m, yaz) {
  for (const [bx, by, brx, bry] of kat.birikinti) {
    const X = bx * K, Y = by * K, rx = brx * K, ry = bry * K;
    for (let y = Math.floor(Y - ry - 3); y < Y + ry + 3; y++) for (let x = Math.floor(X - rx - 3); x < X + rx + 3; x++) {
      const i = y * m.W + x;
      if (!m.acik[i] || m.su[i] || m.ucurum[i] || m.teras[i]) continue;
      const q = ((x + 0.5 - X) / rx) ** 2 + ((y + 0.5 - Y) / ry) ** 2 + (dalga(x, y, 8, 401) - 0.5) * 0.7;
      const halka = (q - 1) * 2;
      if (q < 1) { m.su[i] = BIRIKINTI; m.suIci[i] = (1 - q) * ry * 0.7; }
      else if (q < 1.5 && hash(x, y, 403) > halka * 0.8) yaz(i, ton(RENK.zemin, 1.9 + halka + (dalga(x, y, 5, 402) - 0.5), x, y));
    }
  }
}

/** Suyun bir pikseli; evre: karenin acisi (dort kare tam bir tur atar, basa donus gorunmez). */
function suRengi(m, i, x, y, evre) {
  const sin = Math.sin(evre), cos = Math.cos(evre), kucuk = m.su[i] === BIRIKINTI;
  const kiyi = m.suIci[i] + sin * 0.75;                    // kiyi cizgisi hafifce gidip gelir
  let v;
  if (kucuk) v = m.suIci[i] < 1.4 ? 1.2 : 1.9 + Math.min(1.1, m.suIci[i] * 0.12);
  else if (kiyi < 1.5) v = dalga(x, y, 5, 412) + sin * 0.12 > 0.6 ? 6 : 4.7;       // kopuk
  else if (kiyi < 3.4) v = 3.9;
  else if (kiyi < 6) v = 3.3;
  else v = 4.3 - Math.min(2.7, kiyi * 0.13) + (dalga(x, y, 30, 411) - 0.5) * 1.1;  // derine dogru koyu
  // parilti: enine uzun dalga, kareden kareye kucuk bir cember cizer
  const parilti = dalga(x * 0.42 + cos * 1.7 + 50, y * 1.9 + sin * 0.8, 6, 413), esik = kucuk ? 0.8 : 0.835;
  if (kiyi > 4.4 && parilti > esik) v += parilti > esik + 0.06 ? 3.2 : 1.7;
  else if (parilti < 0.13) v -= 0.6;
  const golge = kuzeyde(i, m.W, GOLGE.su, (n) => !m.acik[n]);
  if (golge) v = Math.min(v, 3.4) - (13 - golge) * 0.17;
  return ton(RENK.su, v, x, y, 0.8);
}

/* ----------------------------------------------------------------------- butun */
/**
 * Kati boyar.
 * @returns {{ W, H, kareler: Uint8ClampedArray[], karolar, koseler, acik, yuzBoy, teras }}
 *   W, H: dunya pikseli. kareler: dort RGBA resim; yalniz su pikselleri degisir.
 *   acik, yuzBoy, teras: piksel basina (susleri duvara ve basamagi terasa oturtmak icin).
 */
export function boya(kat) {
  const kose = koseler(kat), izgara = karolar(kat, kose), m = maskeler(kat, kose, engeller(kat, izgara));
  Object.assign(m, onYuzler(m));
  const { W, H, A } = m, kareler = Array.from({ length: KARE }, () => new Uint8ClampedArray(A * 4));
  const yazici = (resim) => (i, renk) => { resim.set(renk, i * 4); };
  const gez = (is) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) is(y * W + x, x, y); };

  const yaz = yazici(kareler[0]);
  gez((i, x, y) => {
    if (m.su[i]) return;                                   // asagida, kare kare
    if (m.ucurum[i]) yaz(i, ucurumRengi(m, i, x, y));
    else if (m.acik[i]) yaz(i, zeminRengi(m, i, x, y));
    else yaz(i, m.yuz[i] ? onYuzRengi(m, i, x, y) : kayaUstuRengi(m, i, x, y));
  });
  birikintiler(kat, m, yaz);
  for (const resim of kareler.slice(1)) resim.set(kareler[0]);
  kareler.forEach((resim, n) => {
    const suya = yazici(resim), evre = n * Math.PI * 2 / KARE;
    gez((i, x, y) => { if (m.su[i]) suya(i, suRengi(m, i, x, y, evre)); });
  });
  return { W, H, kareler, karolar: izgara, koseler: kose, acik: m.acik, yuzBoy: m.yuzBoy, teras: m.teras };
}
