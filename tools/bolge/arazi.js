/**
 * tools/bolge/arazi.js
 * ---------------------------------------------------------------------------
 * Tariften (tarif.js) buyuk bolgenin ARAZISI: kose harfleri, doga, katlar ve
 * yukselti duvari, sinir. Dosya yazmaz; Tiled JSON'unu tools/gen-bolge.js kurar.
 *
 * KOSE IZGARASI (W+1) x (H+1); kare (x, y)'nin sol ust kosesi (x, y). Harfler:
 *   g cim, a acik cim, p toprak yol, t tas yol, s kum, w sig su, d derin su.
 * DOGA (kose basina sayi): 0 cayir, 1 orman tabani, 2 bozkir, 3 kayalik. Iki farkli
 * doga arasinda en az bir kose cayir kalir (doga tek katmandir).
 * KAT: tarifteki her kat bolgesi bir kose maskesi. Yukselti duvari, dort kosesi ayni
 * katta olmayan karedir; gecit ve selalede karo konmaz. Bu yuzden duvarda delik
 * olamaz: kat degistiren her kare ya duvardir ya da tarifteki bir gecit.
 *
 * Rastgelelik yok: her sey hash ve gurultu (tools/dunya/firca.js).
 * ---------------------------------------------------------------------------
 */
import { hash, gurultu } from '../dunya/firca.js';
import { yukseltiId } from '../dunya/bolgeDuzen.js';
import { sinirId } from '../dunya/sinirDuzen.js';
import { KOPRU_BASI_YERI } from '../dunya/bolgeNesneSeti.js';
import { gur, sinirKur } from './sinir.js';
import { TARIF } from './tarif.js';

export const DOGA = { cayir: 0, orman: 1, bozkir: 2, kayalik: 3 };
const K = 16;                                              // karo, px

/* ------------------------------------------------------------------ geometri */
/** Nokta cokgenin icinde mi. */
function icinde(cokgen, x, y) {
  let c = false;
  for (let i = 0, j = cokgen.length - 1; i < cokgen.length; j = i++) {
    const [a, b] = cokgen[i], [e, f] = cokgen[j];
    if ((b > y) !== (f > y) && x < (e - a) * (y - b) / (f - b) + a) c = !c;
  }
  return c;
}

/** Cokgenin sinav fonksiyonu (x, y) => icinde mi; kutusunun disi hemen elenir. */
export function cokgenIci(cokgen) {
  const xs = cokgen.map((p) => p[0]), ys = cokgen.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && icinde(cokgen, x, y);
}

/** Noktalardan gecen yumusak egri (Catmull-Rom), yaklasik yarim karo adimla. */
function egri(n) {
  const cikis = [];
  for (let i = 0; i < n.length - 1; i++) {
    const a = n[Math.max(0, i - 1)], b = n[i], c = n[i + 1], d = n[Math.min(n.length - 1, i + 2)];
    const adim = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 2));
    for (let s = 0; s < adim; s++) {
      const t = s / adim, t2 = t * t, t3 = t2 * t;
      cikis.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
    }
  }
  cikis.push(n.at(-1));
  return cikis;
}

const yumusak = (t) => t * t * (3 - 2 * t);
/** 1: |d| <= tut; 0: |d| >= birak; arada yumusak. */
const agirlik = (d, tut, birak) => (d <= tut ? 1 : d >= birak ? 0 : 1 - yumusak((d - tut) / (birak - tut)));

/**
 * Egriyi capalarda duzlestirir: kopru, gecit, selale ve cikisa DIK girsin, ortasindan gecsin.
 * capa: { eksen, deger, yer, tut, birak }: `eksen` (0 x, 1 y) koordinati, oteki eksende `yer`e
 * `tut` karodan yakin noktalarda `deger` olur, `birak` karoda eski yerine doner. Capadan 26
 * karodan uzak nokta (yolun baska bir parcasi) etkilenmez. Tam tutan capa otekileri susturur.
 */
function duzlestir(noktalar, capalar) {
  return noktalar.map((p) => {
    const q = [...p];
    for (const eksen of [0, 1]) {
      const w = capalar.map((c) => (c.eksen === eksen && Math.abs(p[eksen] - c.deger) < 26 ? agirlik(Math.abs(p[1 - eksen] - c.yer), c.tut, c.birak) : 0));
      capalar.forEach((c, i) => { q[eksen] += (c.deger - p[eksen]) * w[i] * w.reduce((s, v, j) => (j === i ? s : s * (1 - v)), 1); });
    }
    return q;
  });
}

/* ------------------------------------------------------------------ gecit ve cikis kareleri */
/** Gecidin ortasi, duvarin uzandigi eksende (kose birimi). */
const gecitOrtasi = (g) => (g.yuz === 'dogu' ? g.y : g.x) + (g.gen % 2) / 2;

/**
 * Gecidin acik kareleri ve iki yani.
 * @returns {{ kareler: number[][], yuksek: {x, y}, alcak: {x, y}, ayak: {x, y} }} ayak: nesnenin ayagi (karo)
 */
export function gecitAcikligi(g) {
  const bas = (g.yuz === 'dogu' ? g.y : g.x) - Math.floor(g.gen / 2), orta = gecitOrtasi(g), o = Math.floor(orta);
  const dizi = Array.from({ length: g.gen }, (_, i) => bas + i);
  if (g.yuz === 'guney') return { kareler: dizi.map((x) => [x, g.y]), yuksek: { x: o, y: g.y - 3 }, alcak: { x: o, y: g.y + 3 }, ayak: { x: orta, y: g.y + 1.9 } };
  if (g.yuz === 'kuzey') return { kareler: dizi.map((x) => [x, g.y - 1]), yuksek: { x: o, y: g.y + 2 }, alcak: { x: o, y: g.y - 4 }, ayak: { x: orta, y: g.y + 0.4 } };
  return { kareler: dizi.map((y) => [g.x, y]), yuksek: { x: g.x - 3, y: o }, alcak: { x: g.x + 3, y: o }, ayak: { x: g.x + 0.7, y: orta + g.gen / 2 + 0.5 } };
}

/**
 * Sinirdan gecen yolun acikligi. kareler: bariyerin kapattigi; arka: bariyer ile harita kenari
 * arasi; kenar: harita kenarindaki dikdortgen; on: bariyerin onundeki kare; koseler: sinir harfi
 * konmayan kose dikdortgeni; engeller { ad, x, y } ve tabela: ayak noktalari (karo). Kuzeyde
 * bariyerler yan yana; yan cikislarda yolun enince bir bariyer, bir devrik kutuk (kucuk
 * Meadowbrook'un kapali yollarindaki gibi): alt alta alti bariyer merdivene benziyordu.
 */
export function cikisAcikligi(tarif, c) {
  const { W, H } = tarif, bas = c.orta - c.gen / 2, dizi = Array.from({ length: c.gen }, (_, i) => bas + i);
  const alan = (xs, ys) => ys.flatMap((y) => xs.map((x) => [x, y]));
  const ayakPayi = 0.75;                                  // bariyerin tabani karenin ortasina otursun
  if (c.kenar === 'kuzey') {
    const y = tarif.sinir.kuzey - 2;
    return {
      kareler: alan(dizi, [y]), arka: alan(dizi, Array.from({ length: y }, (_, i) => i)), kenar: { x: bas, y: 0, w: c.gen, h: 1 }, on: { x: c.orta, y: y + 5 },
      koseler: { x0: bas, x1: bas + c.gen, y0: 0, y1: tarif.sinir.enCok },
      engeller: Array.from({ length: c.gen / 2 }, (_, i) => ({ ad: 'bariyer', x: bas + 1 + i * 2, y: y + ayakPayi })), tabela: { x: bas + c.gen + 1.5, y: y + 5 },
    };
  }
  const t = tarif.sinir.taban, bati = c.kenar === 'bati';
  const x = bati ? t - 3 : W - t + 1;                     // bariyerin iki karesinin solundaki
  const arka = Array.from({ length: t - 3 }, (_, i) => (bati ? i : W - 1 - i));
  return {
    kareler: alan([x, x + 1], dizi), arka: alan(arka, dizi), kenar: { x: bati ? 0 : W - 1, y: bas, w: 1, h: c.gen }, on: { x: bati ? t + 3 : W - t - 4, y: c.orta },
    koseler: { x0: bati ? 0 : W - tarif.sinir.enCok, x1: bati ? tarif.sinir.enCok : W, y0: bas, y1: bas + c.gen },
    engeller: dizi.map((y, i) => (i % 2 ? { ad: 'devrik', x: x + (i % 4 === 1 ? 1 : bati ? 0.5 : 1.5), y: y + 0.81 } : { ad: 'bariyer', x: x + 1, y: y + ayakPayi })), tabela: { x: bati ? t + 1.5 : W - t - 1.5, y: bas - 0.3 },
  };
}

/** Gecit, selale, kopru ve cikis nesneleri: { ad, x, y } ayak noktasi, KARO. */
export function yapiNesneleri(tarif = TARIF) {
  const liste = tarif.gecitler.map((g) => ({ ad: g.nesne, ...gecitAcikligi(g).ayak }));
  for (const s of [tarif.dogus, ...tarif.selaleler]) liste.push({ ad: 'selale', x: s.x, y: s.y + 2.7 });
  for (const k of tarif.kopruler) {
    const x = k.x + 0.5, y = k.y + 3;                      // ayak karo cizgisinde: yurunen satirlar y-1, y, y+1
    liste.push({ ad: 'kopru_genis_arka', x, y }, { ad: 'kopru_genis_on', x, y }, ...KOPRU_BASI_YERI.map(([dx, dy]) => ({ ad: 'kopru_basi', x: x + dx / K, y: y + dy / K })));
  }
  for (const c of tarif.cikislar) {
    const a = cikisAcikligi(tarif, c);
    liste.push(...a.engeller, { ad: 'tabela', ...a.tabela });
  }
  return liste;
}

/* ------------------------------------------------------------------ yol ve nehir egrileri */
/** Tarifteki her yolun gecit, kopru ve cikislarda duzlestirilmis egrisi: [{ ad, tur, yari, noktalar }]. */
export function yolEgrileri(tarif) {
  return tarif.yollar.map((yol) => {
    const capalar = tarif.gecitler.filter((g) => g.yol === yol.ad).map((g) => (g.yuz === 'dogu'
      ? { eksen: 1, deger: gecitOrtasi(g), yer: g.x + 0.5, tut: 3, birak: 13 }
      : { eksen: 0, deger: gecitOrtasi(g), yer: g.y + (g.yuz === 'kuzey' ? -0.5 : 0.5), tut: 3, birak: 13 }));
    for (const k of tarif.kopruler) capalar.push({ eksen: 1, deger: k.y + 0.5, yer: k.x + 0.5, tut: 6, birak: 18 });
    for (const c of tarif.cikislar) if (c.yol === yol.ad) {
      capalar.push(c.kenar === 'kuzey' ? { eksen: 0, deger: c.orta, yer: 0, tut: 11, birak: 26 } : { eksen: 1, deger: c.orta, yer: c.kenar === 'bati' ? 0 : tarif.W, tut: 11, birak: 26 });
    }
    return { ad: yol.ad, tur: yol.tur, yari: yol.yari, noktalar: duzlestir(egri(yol.noktalar), capalar) };
  });
}

/** Nehrin daraldigi ve dikey aktigi yerler: kopruler, selaleler, dogus (kose birimi). */
const nehirCapalari = (tarif) => [
  ...tarif.kopruler.map((k) => ({ x: k.x + 0.5, y: k.y + 0.5, tut: 4, birak: 15 })),
  ...tarif.selaleler.map((s) => ({ x: s.x, y: s.y + 0.5, tut: 7, birak: 21 })),
  { ...tarif.dogus, tut: 7, birak: 21 },
];

/* ------------------------------------------------------------------ alanlar */
/** Kose basina min(egriye uzaklik - yari); yari sayi ya da (x, y) => sayi. R karodan uzaktaki kose 99 kalir. */
function uzaklikAlani(tarif, egriler, R = 16) {
  const { W, H } = tarif, M = W + 1, alan = new Float32Array(M * (H + 1)).fill(99);
  for (const { noktalar, yari } of egriler) for (const [x, y] of noktalar) {
    const h = typeof yari === 'function' ? yari(x, y) : yari;
    for (let j = Math.max(0, Math.ceil(y - R)); j <= Math.min(H, y + R); j++) for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(W, x + R); i++) {
      const d = Math.hypot(i - x, j - y) - h;
      if (d < alan[j * M + i]) alan[j * M + i] = d;
    }
  }
  return alan;
}

/** Parcanin dikdortgenine uzaklik (icinde 0). */
const parcayaUzaklik = ({ parca: p }, x, y) => Math.hypot(Math.max(p.x - x, 0, x - p.x - p.w), Math.max(p.y - y, 0, y - p.y - p.h));

/** Patikanin cizilen parcalari: ~8 karo iz, 2 ya da 5 karo bosluk. Gecit ve koprude kesilmez. */
function kesikler(tarif, patika, no) {
  const duraklar = [...tarif.gecitler.map((g) => gecitAcikligi(g).ayak), ...tarif.kopruler];
  return patika.noktalar.filter(([x, y], j) => {
    const d = (j / 2 + no * 13) % 46;
    return d < 15 || (d > 19 && d < 35) || duraklar.some((k) => Math.hypot(x - k.x, y - k.y) < 9);
  });
}

function mesafeler(tarif) {
  const egriler = yolEgrileri(tarif), capa = nehirCapalari(tarif);
  const capayaUzak = (x, y) => Math.min(...capa.map((c) => Math.hypot(x - c.x, y - c.y)));
  // Yol cikista bir karo genisler: aciklik bastan basa yol olsun
  const cikista = (x, y) => tarif.cikislar.some((c) => (c.kenar === 'kuzey' ? y < 14 && Math.abs(x - c.orta) < 6 : (c.kenar === 'bati' ? x < 14 : x > tarif.W - 14) && Math.abs(y - c.orta) < 6));
  const genis = (e) => ({
    noktalar: e.noktalar,
    // Sokak parcanin iki kose genis yoluna daralarak baglanir
    yari: (x, y) => (e.tur === 'sokak' ? Math.min(e.yari, 0.7 + parcayaUzaklik(tarif, x, y) * 0.12) : cikista(x, y) ? 2.6 : e.yari),
  });
  const tur = (...t) => egriler.filter((e) => t.includes(e.tur));
  const daralan = (yari) => (x, y) => { const d = capayaUzak(x, y); return tarif.darYari + (yari - tarif.darYari) * (1 - agirlik(d, 6, 18)); };
  const nehir = duzlestir(egri(tarif.nehir.noktalar), capa.map((c) => ({ eksen: 0, deger: c.x, yer: c.y, tut: c.tut, birak: c.birak }))).filter(([, y]) => y >= tarif.dogus.y + 1);
  const patikalar = tur('patika');
  return {
    capayaUzak,
    yol: uzaklikAlani(tarif, tur('toprak', 'sokak').map(genis)),
    tas: uzaklikAlani(tarif, tur('tas').map(genis)),
    patika: uzaklikAlani(tarif, patikalar.map((e, i) => ({ noktalar: kesikler(tarif, e, i), yari: e.yari })), 6),
    patikaTam: uzaklikAlani(tarif, patikalar.map((e) => ({ noktalar: e.noktalar, yari: 0 }))),
    nehir: uzaklikAlani(tarif, [{ noktalar: nehir, yari: daralan(tarif.nehir.yari) }, ...tarif.kollar.map((k) => ({ noktalar: egri(k.noktalar), yari: k.yari }))]),
  };
}

/** Gollerin (ve pinar goletinin) kiyisina uzaklik; icerisi eksi. Kiyi gurultuyle girintili. */
function golUzakligi(tarif, x, y) {
  let e = 99;
  for (const [a, b, p, q] of tarif.goller) {
    const v = Math.hypot((x - a) / p, (y - b) / q);
    if (v > 2) continue;
    e = Math.min(e, (v + (gur(x, y, 26, 33) - 0.5) * 0.42 + (gur(x, y, 11, 34) - 0.5) * 0.18 - 1) * Math.min(p, q));
  }
  const [a, b, p, q] = tarif.pinar, v = Math.hypot((x - a) / p, (y - b) / q);
  return v > 6 ? e : Math.min(e, (v + (gur(x, y, 6, 35) - 0.5) * 0.3 - 1) * 3);
}

/** Kumsalin eni: taban ~1 karo; gurultu ve adli kumsallar 9 karoya kadar genisletir. */
function kumEni(tarif, x, y) {
  let e = 0.9 + Math.max(0, gur(x, y, 34, 41) - 0.5) * 9;
  for (const [a, b, r, ek] of tarif.kumsallar) { const d = Math.hypot(x - a, y - b); if (d < r) e += ek * (1 - d / r); }
  return e + (gur(x, y, 6, 42) - 0.5) * 1.6;
}

/* ------------------------------------------------------------------ parsel ve acik cim */
const parselde = (tarif, x, y, pay = 0) => tarif.parseller.some(([a, b]) => x >= a - pay && x <= a + tarif.parselBoy + pay && y >= b - pay && y <= b + tarif.parselBoy + pay);

/**
 * Acik cim lekesi. Parcanin cevresinde onun kendi gurultusu surer (tools/dunya/meadowbrookTarif.js:
 * gurultu(x, y, 64, 8, 17) > 0.58) ve 24 karoda bolgeninkine doner: parcanin kenari belli olmaz.
 * Bolgeninki DONDURULMUS kafestedir: deger gurultusunun kenari kafes cizgisi boyunca uzar, donuk
 * kafeste bu egik bir kiyi olur, duz bir kenar degil. Iki ince kat kenari ayrica tirtiklar.
 * Parsele yaklasirken leke seyrelir, iki kose kala biter: duz kare okunsun.
 */
function acikCim(tarif, x, y) {
  const parsel = Math.min(...tarif.parseller.map(([a, b]) => Math.max(a - x, x - a - tarif.parselBoy, b - y, y - b - tarif.parselBoy)));
  if (parsel <= 2) return false;
  const { parca: p } = tarif, d = parcayaUzaklik(tarif, x, y), t = Math.min(1, d / 24);
  const kasaba = t < 1 ? gurultu(x - p.x, y - p.y, 64, 8, 17) : 0;
  const u = x * 0.8 + y * 0.6, v = y * 0.8 - x * 0.6;
  const bolge = gur(u, v, 13, 17) * 0.72 + gur(v, u, 5, 18) * 0.28;
  const tirtik = (gur(u, v, 2.4, 19) - 0.5) * 0.16 * Math.min(1, d / 4);
  return kasaba * (1 - t) + bolge * t + tirtik > 0.58 + Math.max(0, 9 - parsel) * 0.03;
}

/* ------------------------------------------------------------------ kose harfleri */
function koseHarfleri(tarif, m) {
  const { W, H, parca: P } = tarif, M = W + 1, ada = tarif.yerler.find((y) => y.no === tarif.adacikNo), [gx, gy] = tarif.sigGecit, [pinarX, pinarY] = tarif.pinar;
  const suUzak = new Float32Array(M * (H + 1));
  const harf = (x, y) => {
    const i = y * M + x, sakin = agirlik(m.capayaUzak(x, y), 7, 13);            // kopru, selale, dogus: gurultusuz kiyi, tam olcu
    const g = Math.min(m.nehir[i], golUzakligi(tarif, x, y)) + (gur(x, y, 5, 21) - 0.5) * 1.1 * (1 - sakin);
    const dere = y > pinarY && y <= P.y ? Math.abs(x - pinarX) - 0.8 : 99;       // pinardan parcanin deresine (iki kose genis)
    const e = suUzak[i] = Math.min(g, dere);
    const px = x - P.x, py = y - P.y;
    if (px >= 0 && py >= 0 && px <= P.w && py <= P.h) {
      const c = P.kose[py][px];
      if (c !== 'g' || (px > 0 && py > 0 && px < P.w && py < P.h)) return c;     // ic zemin aynen; kenarda bos kose araziyi ezmez
    }
    if (parselde(tarif, x, y)) return 'a';
    const a = Math.hypot((x - ada.x) / 8, (y - ada.y) / 5.5);
    if (a < 1) return 'g';
    if (a < 1.35) return 's';
    // Sig gecit: patika boyunca kum bank, cevresinde yalniz sig su
    const gecit = Math.hypot(x - gx, y - gy) < 16 && g < 2 ? m.patikaTam[i] + (gur(x, y, 3, 24) - 0.5) * 1.4 : 99;
    if (gecit < 2.4) return 's';
    if (e < -2 && gecit > 7 && a > 1.7) return 'd';
    if (e < 0) return 'w';
    const duz = 1 - agirlik(Math.min(m.capayaUzak(x, y), ...tarif.gecitler.map((q) => Math.hypot(x - q.x, y - q.y))), 8, 14);   // kopru ve gecitte yol tam enli
    if (m.tas[i] < 0) return 't';
    if (m.yol[i] < (gur(x, y, 4, 22) - 0.5) * 0.9 * duz) return 'p';
    if (e < (dere < 3 || Math.hypot(x - pinarX, y - pinarY) < 14 ? Math.min(1.2 + gur(x, y, 5, 43) * 1.2, kumEni(tarif, x, y)) : kumEni(tarif, x, y))) return 's';
    if (m.patika[i] < (gur(x, y, 3, 23) - 0.5) * 0.35) return 'p';
    return acikCim(tarif, x, y) ? 'a' : 'g';
  };
  const kose = Array.from({ length: H + 1 }, (_, y) => Array.from({ length: W + 1 }, (_, x) => harf(x, y)));
  kirintiSil(tarif, kose);
  duzKenarKir(tarif, kose);
  return { kose, suUzak };
}

/** Kumsalin ya da suyun kestigi patikadan kalan kucuk yol kirintilarini siler (14 koseden kucuk leke); parcaya dokunmaz. */
function kirintiSil(tarif, kose) {
  const { W, H } = tarif, M = W + 1, gorulen = new Uint8Array(M * (H + 1)), yolMu = (x, y) => kose[y]?.[x] === 'p' || kose[y]?.[x] === 't';
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    if (gorulen[y * M + x] || !yolMu(x, y)) continue;
    const leke = [[x, y]];
    gorulen[y * M + x] = 1;
    for (let i = 0; i < leke.length; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = leke[i][0] + a, d = leke[i][1] + b;
      if (yolMu(c, d) && !gorulen[d * M + c]) { gorulen[d * M + c] = 1; leke.push([c, d]); }
    }
    if (leke.length < 14 && leke.every(([c, d]) => parcayaUzaklik(tarif, c, d) > 0)) for (const [c, d] of leke) kose[d][c] = acikCim(tarif, c, d) ? 'a' : 'g';
  }
}

/** Acik cim ile cim arasinda 7 koseden uzun duz kenar kalmaz: ortasindan 2-3 koselik centik alinir. Parca ve parsel haric. */
function duzKenarKir(tarif, kose) {
  const { W, H } = tarif, EN_UZUN = 7;
  const serbest = (x, y) => parcayaUzaklik(tarif, x, y) > 0 && !parselde(tarif, x, y);
  // dik: x ile x + 1 arasindaki kenar, y boyunca; degilse y ile y + 1 arasindaki, x boyunca
  const tara = (dik) => {
    let kirilan = 0;
    const harf = (i, j) => (dik ? kose[j]?.[i] : kose[i]?.[j]), yaz = (i, j) => { if (dik) kose[j][i] = 'g'; else kose[i][j] = 'g'; };
    const acikYan = (i, j) => {                             // kenarin acik cim tarafi: i, i + 1 ya da -1 (kenar yok)
      const c = harf(i, j), d = harf(i + 1, j);
      if (!(c === 'a' && d === 'g') && !(c === 'g' && d === 'a')) return -1;
      return (dik ? serbest(i, j) && serbest(i + 1, j) : serbest(j, i) && serbest(j, i + 1)) ? (c === 'a' ? i : i + 1) : -1;
    };
    for (let i = 0; i < (dik ? W : H); i++) for (let j = 0, bas = 0, yan = -1; j <= (dik ? H : W) + 1; j++) {
      const y = acikYan(i, j);
      if (y === yan) continue;
      if (yan >= 0 && j - bas > EN_UZUN) {
        const orta = Math.round((bas + j) / 2 + (hash(i, bas, 92) - 0.5) * 2);
        for (let k = 0; k < (hash(i, bas, 93) < 0.5 ? 2 : 3); k++) yaz(yan, orta - 1 + k);
        kirilan++;
      }
      bas = j; yan = y;
    }
    return kirilan;
  };
  for (let tur = 0; tur < 8 && tara(true) + tara(false); tur++);
}

/* ------------------------------------------------------------------ doga */
function dogaKur(tarif) {
  const { W, H } = tarif, M = W + 1, doga = new Uint8Array(M * (H + 1));
  const turler = [[tarif.orman, DOGA.orman], [tarif.kayalik, DOGA.kayalik], [tarif.bozkir, DOGA.bozkir]].map(([alanlar, tur]) => [alanlar.map(cokgenIci), tur]);
  const kasaba = cokgenIci(tarif.kasaba.sinir);
  const kasabada = (x, y) => [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => kasaba(x + a, y + b)) || parcayaUzaklik(tarif, x, y) < 5;
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const a = x + (gur(x, y, 24, 3) - 0.5) * 14 + (gur(x, y, 6, 4) - 0.5) * 6, b = y + (gur(x, y, 24, 5) - 0.5) * 14 + (gur(x, y, 6, 6) - 0.5) * 6;
    const d = turler.find(([alanlar]) => alanlar.some((n) => n(a, b)))?.[1] ?? DOGA.cayir;
    if (d && !kasabada(x, y) && !parselde(tarif, x, y, 2)) doga[y * M + x] = d;
  }
  // Iki farkli doganin arasinda en az bir kose cayir
  const once = doga.slice();
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) {
    const i = y * M + x;
    if (once[i] && [1, -1, M, -M, M + 1, M - 1, 1 - M, -1 - M].some((o) => once[i + o] && once[i + o] < once[i])) doga[i] = DOGA.cayir;
  }
  return doga;
}

/* ------------------------------------------------------------------ katlar */
/**
 * Iki satirlik basamagi bir ya da uc satira cevirir: duvarin yan kenari en az 3 satirdir, tek satirlik
 * basamak ise yan kenar degil, on yuzun kivrimi. Bir kosenin sutunundaki sinir (alttan: son dolu satir,
 * ustten: ilk dolu satir) ayni kaldigi surece bir "basamak"tir; basamak butunuyle bir satir kayar.
 * sabit: gecit ve selalenin sutunlari (kaymaz).
 */
function ikiSatirDuzelt(m, W, H, sabit) {
  const M = W + 1;
  for (const alt of [true, false]) {
    const sinir = Int16Array.from({ length: M }, (_, x) => {
      if (alt) { for (let y = H; y >= 0; y--) if (m[y * M + x]) return y; } else for (let y = 0; y <= H; y++) if (m[y * M + x]) return y;
      return -1;
    });
    const iki = (x) => x >= 0 && x < W && sinir[x] > 0 && sinir[x + 1] > 0 && Math.abs(sinir[x + 1] - sinir[x]) === 2;
    /** x'in basamagini `fark` kadar kaydirir; sabit sutuna degerse ya da ucunda yeni bir ikilik dogarsa vazgecer. */
    const kaydir = (x, fark) => {
      const v = sinir[x];
      let a = x, b = x;
      while (a > 0 && sinir[a - 1] === v) a--;
      while (b < W && sinir[b + 1] === v) b++;
      for (let i = a; i <= b; i++) if (sabit[i]) return false;
      sinir.fill(v + fark, a, b + 1);
      if (iki(a - 1) || iki(b)) { sinir.fill(v, a, b + 1); return false; }
      const satir = fark > 0 === alt ? v + (alt ? 1 : -1) : v;                 // dolan ya da bosalan satir
      m.fill(fark > 0 === alt ? 1 : 0, satir * M + a, satir * M + b + 1);
      return true;
    };
    for (let x = 0; x < W; x++) if (iki(x)) {
      const yon = Math.sign(sinir[x + 1] - sinir[x]);
      kaydir(x + 1, -yon) || kaydir(x + 1, yon) || kaydir(x, yon) || kaydir(x, -yon);
    }
  }
}

/**
 * Kat maskeleri. Sinir dort karoluk basamaklarla kivrilir (gurultu yalniz dikey kaydirir: yan kenar duz iner);
 * gecidin ve selalenin iki yaninda 2'ser karo duzdur.
 */
function katMaskeleri(tarif) {
  const { W, H } = tarif, M = W + 1;
  const duraklar = [
    ...tarif.gecitler.map((g) => ({ ...g, yari: Math.ceil(g.gen / 2) + 2 })),
    ...tarif.selaleler.map((s) => ({ ...s, yuz: 'guney', yari: 6 })),
  ];
  const maskeler = [];
  for (const [no, k] of tarif.katlar.entries()) {
    const m = new Uint8Array(M * (H + 1)), bolge = cokgenIci(k.sinir);
    // 'gol' siniri katBirlesme'den doguda 'kuzey' siniridir: ayni kivrim, tek duvar (son duzeltmelerden sonra da)
    const kuzeyeUydur = () => { const x = Math.ceil(tarif.katBirlesme / 4) * 4; if (k.ad === 'gol') for (let y = 0; y <= H; y++) m.set(maskeler[0].subarray(y * M + x, (y + 1) * M), y * M + x); };
    for (let x = 0; x <= W; x += 4) {
      const q = x + 2;
      const kay = Math.round((gur(q, 40 + no * 90, 14, 31) - 0.5) * 5);
      for (let y = 0; y <= H; y++) if (bolge(q, y + 0.01 - kay)) m.fill(1, y * M + x, y * M + Math.min(x + 3, W) + 1);
    }
    kuzeyeUydur();
    // Egik sinirda 3-5 satirlik basamaklar ikiser birlesir: yan kenar kisa testere disi degil, duvar okunsun
    for (let x = 4; x + 3 <= W; x += 8) for (let y = 0, bas = 0; y <= H; y++) {
      if (m[y * M + x] !== m[y * M + x - 1]) continue;
      if (y - bas >= 3 && y - bas <= 5) for (let b = bas; b < y; b++) m.fill(m[b * M + x - 1], b * M + x, b * M + x + 4);
      bas = y + 1;
    }
    for (const d of duraklar) if (d.kat === k.ad) for (let a = -d.yari; a <= d.yari; a++) for (let b = -9; b <= 9; b++) {
      const [x, y] = d.yuz === 'dogu' ? [d.x + b, d.y + a] : [d.x + a, d.y + b];
      m[y * M + x] = (d.yuz === 'kuzey' ? b >= 0 : b <= 0) ? 1 : 0;
    }
    // Duzlugun ucunda dort kosenin artigi kalmasin: tek koselik cikinti komsusuna uyar
    for (let y = 0; y <= H; y++) for (let x = 1; x < W; x++) { const i = y * M + x; if (m[i - 1] === m[i + 1]) m[i] = m[i - 1]; }
    const sabit = new Uint8Array(W + 1);
    for (const d of duraklar) if (d.kat === k.ad) { const pay = d.yuz === 'dogu' ? 9 : d.yari; sabit.fill(1, d.x - pay, d.x + pay + 1); }
    ikiSatirDuzelt(m, W, H, sabit);
    kuzeyeUydur();
    maskeler.push(m);
  }
  return maskeler;
}

/** Yukselti duvari: kare basina yukselti_zemin yerel id'si, yoksa -1. sinirBit: karenin sinir biti. */
function yukseltiKur(tarif, kat, doga, sinirBit) {
  const { W, H } = tarif, M = W + 1, yukselti = new Int16Array(W * H).fill(-1), seviye = new Uint8Array(M * (H + 1));
  tarif.katlar.forEach((k, no) => { for (let i = 0; i < seviye.length; i++) if (kat[no][i] && k.seviye > seviye[i]) seviye[i] = k.seviye; });
  const acik = new Set([
    ...tarif.gecitler.flatMap((g) => gecitAcikligi(g).kareler),
    ...tarif.selaleler.flatMap((s) => Array.from({ length: 6 }, (_, i) => [s.x - 3 + i, s.y])),
  ].map(([x, y]) => y * W + x));
  // Duvarin tasi: ustundeki zeminin 17 x 5 koselik cevresinde cogunluk (duvar boyunca renk alacali olmasin)
  const palet = (x, y) => {
    const say = [0, 0, 0, 0];
    for (let b = Math.max(0, y - 5); b < y; b++) for (let a = Math.max(0, x - 8); a <= Math.min(W, x + 8); a++) say[doga[b * M + a]]++;
    const [cayir, orman, bozkir, kayalik] = say;
    return Math.max(bozkir, kayalik) <= cayir + orman ? 'cim' : bozkir > kayalik ? 'kuru' : 'kaya';
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * M + x, k = [seviye[i], seviye[i + 1], seviye[i + M], seviye[i + M + 1]], alt = Math.min(...k);
    const bit = k.reduce((b, v, j) => b | (v > alt ? 1 << j : 0), 0);
    if (!bit || acik.has(y * W + x) || sinirBit[y * W + x] === 15) continue;
    yukselti[y * W + x] = yukseltiId(palet(x, y), bit, Math.floor(hash(x, y, 77) * 3));
  }
  return yukselti;
}

/* ------------------------------------------------------------------ kilit */
/** Sus konmayacak kareler: parca, parsel, yol, gecit, kopru basi, selale, cikis, duvar ve sinir. */
function kilitKur(tarif, { kose, yukselti, sinir }) {
  const { W, H, parca: P } = tarif, kilit = new Uint8Array(W * H);
  const kapat = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) kilit[y * W + x] = 1; };
  kapat(P.x, P.y, P.x + P.w - 1, P.y + P.h - 1);
  for (const [x, y] of tarif.parseller) kapat(x, y, x + tarif.parselBoy - 1, y + tarif.parselBoy - 1);
  for (const g of tarif.gecitler) { const k = gecitAcikligi(g).kareler; kapat(k[0][0] - 2, k[0][1] - 3, k.at(-1)[0] + 2, k.at(-1)[1] + 3); }
  for (const k of tarif.kopruler) kapat(k.x - 6, k.y - 3, k.x + 6, k.y + 3);
  for (const s of [...tarif.selaleler, tarif.dogus]) kapat(s.x - 5, s.y - 2, s.x + 4, s.y + 4);
  for (const c of tarif.cikislar) { const { on, kenar } = cikisAcikligi(tarif, c); kapat(Math.min(on.x, kenar.x) - 2, Math.min(on.y, kenar.y) - 2, Math.max(on.x, kenar.x + kenar.w) + 2, Math.max(on.y, kenar.y + kenar.h) + 2); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if ([kose[y][x], kose[y][x + 1], kose[y + 1][x], kose[y + 1][x + 1]].some((c) => c === 'p' || c === 't')) kilit[y * W + x] = 1;
    if (yukselti[y * W + x] >= 0) kapat(x, y - 1, x, y + 1);
    if (sinir[y * W + x] >= 0) kapat(x, y - 1, x, y);
  }
  return kilit;
}

/** Kati nesne konmayacak kareler: cizilmis yola 2 kareden, patikanin (kesik yeri dahil) ortasina 2.7 karodan yakin. */
function yolYakinKur({ W, H }, kose, patikaTam) {
  const M = W + 1, yakin = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * M + x;
    if (Math.min(patikaTam[i], patikaTam[i + 1], patikaTam[i + M], patikaTam[i + M + 1]) < 2.7) yakin[y * W + x] = 1;
    if (![kose[y][x], kose[y][x + 1], kose[y + 1][x], kose[y + 1][x + 1]].some((c) => c === 'p' || c === 't')) continue;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (a * a + b * b <= 4 && x + a >= 0 && x + a < W && y + b >= 0 && y + b < H) yakin[(y + b) * W + x + a] = 1;
  }
  return yakin;
}

/* ------------------------------------------------------------------ hepsi */
/**
 * Araziyi kurar. tarif: TARIF, `parca.kose` (parcaCoz'un kose harfleri) eklenmis halde.
 * toprakIsle({ W, H, kose, sinir, yukselti }): istege bagli; kose harflerini yerinde degistirir.
 * kilit ve yolYakin ondan SONRA hesaplanir: yeni acilan topraga bitki konmaz.
 * @returns {{ W: number, H: number, kose: string[][], doga: Uint8Array, kat: Uint8Array[],
 *   yukselti: Int16Array, sinir: Int16Array, kilit: Uint8Array, yolYakin: Uint8Array, yolUzak: Float32Array, suUzak: Float32Array }}
 *   kat: tarif.katlar sirasinda kose maskeleri; yukselti ve sinir: kare basina yerel karo id'si (yok: -1);
 *   yolYakin: kati nesne konmayacak kareler (yolYakinKur);
 *   yolUzak: yola ya da patikaya (kesik yeri dahil), suUzak: suya uzaklik (kose basina; en cok ~16, sonrasi 99)
 */
export function araziKur(tarif, toprakIsle) {
  const { W, H } = tarif, m = mesafeler(tarif);
  const { kose, suUzak } = koseHarfleri(tarif, m);
  const doga = dogaKur(tarif), kat = katMaskeleri(tarif);
  const kareler = sinirKur(tarif, kose, doga, tarif.cikislar.map((c) => cikisAcikligi(tarif, c).koseler));
  const sinir = Int16Array.from(kareler, (k) => (k ? sinirId(k.set, k.bit, k.cesit) : -1));
  const yukselti = yukseltiKur(tarif, kat, doga, Uint8Array.from(kareler, (k) => k?.bit ?? 0));
  toprakIsle?.({ W, H, kose, sinir, yukselti });
  const yolUzak = m.yol.map((v, i) => Math.min(v, m.tas[i], m.patikaTam[i] - 1));
  return { W, H, kose, doga, kat, yukselti, sinir, kilit: kilitKur(tarif, { kose, yukselti, sinir }), yolYakin: yolYakinKur(tarif, kose, m.patikaTam), yolUzak, suUzak };
}
