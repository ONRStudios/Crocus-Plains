/**
 * tools/dunya/karakter/iskelet.js
 * ---------------------------------------------------------------------------
 * KARAKTER ISKELETI - butun karakter katmanlarinin tek kaynagi.
 *
 * Her yon (asagi/sol/sag/yukari) ve poz (acik/kapali) icin bolge harfli bir piksel
 * izgarasi (16 en x 20 boy) ve tutma noktalari (capa). Katmanlar bu izgaradan
 * uretilir: ten ve giysi bolge boyar, aletler tutma noktasina oturur, arkada kalan
 * esya siluetle kirpilir. Boylece her katman ayni figure piksel piksel oturur.
 *
 * Asagi bakis onayli taslagin onden karakteri (docs/superpowers/specs/
 * 2026-12-04-dunya-taslak/kaynak/nesne.mjs KAFA/GOVDE_SOL/BACAK_*) ile birebir ayni
 * bicimdir. Yan ve arka gorunus ayni tarzda yeni cizimdir.
 *
 * Bolge harfleri:
 *   k anahat   d deri   D deri golge   y yanak   g goz   m agiz
 *   s sac yeri (ten katmani deri boyar, sac ustune biner)
 *   t govde    T govde golge   o kol   e el   w bel   p bacak   a ayak   . bos
 *
 * Pozlar: 'acik' duruyor (kare 0 ve 2), 'kapali' adim (kare 1 ve 3): kapali pozda
 * bacak satirlari ustundeki her sey 1 px asagi iner, bacaklar yerinde kalir (kisalir).
 * Asagi ve arka bakista acik = bacaklar ayrik, kapali = bitisik (taslak). Yan bakista
 * acik = bacaklar bitisik (dik durus), kapali = adim acikligi.
 *
 * Tutma noktalari (capa) HUCRE uzayinda (0..31):
 *   elAna  ana el (mainhand)   asagi bakista ekranin solu, yukari bakista sagi,
 *                              yan bakista YAKIN el (govdenin onunde)
 *   elYan  yan el (offhand)    yan bakista UZAK el (govdenin yaninda, arkadan gorunur)
 *   tepe   kafanin en ust orta pikseli (anahat)
 *   boyun  muska yeri (govdenin ust ortasi; yan bakista onde)
 *   sirt   sirt esyasinin merkezi (yan bakista govdenin arka kenari)
 *
 * Ayna kurali: sol = ayna(sag). Sol bakisin izgarasi ve capalari sag bakistan uretilir.
 * ---------------------------------------------------------------------------
 */

export const HUCRE = 32;
export const YONLER = ['asagi', 'sol', 'sag', 'yukari'];   // sayfa satir sirasi
export const POZLAR = ['acik', 'kapali'];
export const FIGUR_EN = 16, FIGUR_BOY = 20;
export const KAFA_SATIRI = 12, GOVDE_SATIRI = 6;
/** izgarada ilk bacak satiri (kafa 12 + govde 6) */
export const BACAK_SATIRI = KAFA_SATIRI + GOVDE_SATIRI;
export const BOLGELER = {
  k: 'anahat', d: 'deri', D: 'deri golge', y: 'yanak', g: 'goz', m: 'agiz', s: 'sac yeri',
  t: 'govde', T: 'govde golge', o: 'kol', e: 'el', w: 'bel', p: 'bacak', a: 'ayak',
};
export const CAPALAR = ['elAna', 'elYan', 'tepe', 'boyun', 'sirt'];

// figur hucrenin alt-ortasinda: sutun 8..23, satir 12..31
const X0 = (HUCRE - FIGUR_EN) / 2;
const Y0 = HUCRE - FIGUR_BOY;

const tamamla = (yari) => yari + [...yari].reverse().join('');   // sol yari + aynasi
const ters = (s) => [...s].reverse().join('');

/* ==========================================================================
 * ASAGI BAKIS - taslaktan harf eslemesiyle (H,h->s  s->d  c->y  e->g  S->D,
 * T kol sutununda o, govdedeki ten el (e), govde son satiri bel (w), b->a)
 * ========================================================================== */
const ASAGI_KAFA = [
  '....kkkk', '..kkssss', '.kssssss', '.kssssss', '.kssssss', '.kssssss',
  '.kssddss', '.ksddddd', '.kddgddd', '.kddgddd', '.kyddddd', '..kddddd',
];
const ASAGI_GOVDE = ['...ktttt', '..kTtttt', '.koTtttt', '.kottttt', '.kektttt', '..kwwwww'];
const asagiGovde = [...ASAGI_KAFA, ...ASAGI_GOVDE].map(tamamla);
asagiGovde[10] = asagiGovde[10].slice(0, 7) + 'DD' + asagiGovde[10].slice(9);   // kucuk agiz

/* ==========================================================================
 * YUKARI BAKIS (arka) - yuz yok, kafanin tamami sac yeri; govde ve bacak ayni
 * ========================================================================== */
const YUKARI_KAFA = [
  '....kkkk', '..kkssss', '.kssssss', '.kssssss', '.kssssss', '.kssssss',
  '.kssssss', '.kssssss', '.kssssss', '.kssssss', '.kssssss', '..ksssss',
];

const ON_BACAK = { acik: ['...kppk.', '...kaak.'].map(tamamla), kapali: ['....kppk', '....kaak'].map(tamamla) };

/* ==========================================================================
 * SAG BAKIS (profil, yuz saga) - tek goz; yakin kol govdenin onunde, uzak kolun
 * yalniz bilegi ve eli govdenin onunden gorunur. Kafa 13 px: onde 2 px bosluk
 * kalir (uzak eldeki mesale alevi, kalkan kenari oradan gorunur).
 * ========================================================================== */
const SAG_GOVDE = [
  '....kkkkkkk.....',
  '..kkssssssskk...',
  '.kssssssssssk...',
  '.kssssssssssk...',
  '.kssssssssssk...',
  '.kssssssssssk...',
  '.ksssssssssddk..',
  '.ksssssssddddk..',
  '.ksssssddddgdk..',
  '.ksssssddddgdk..',
  '.kssssddddydDk..',
  '..ksssddddddk...',
  '....kttttttk....',
  '....kttTottkk...',
  '....kttTottkok..',
  '....kttTotTkek..',
  '....kttkekTkk...',
  '....kwwwwwwk....',
];
// Kontrolor karari (Task 1 incelemesi, test 1.12): profilde duruyor = bacaklar bitisik, adim = acik; on/arka bakista duruyor = bacaklar acik.
const SAG_BACAK = {
  acik: ['.....kppppk.....', '.....kaaaak.....'],
  kapali: ['...kpppppppk....', '...kaak.kaak....'],
};

/* Izgara koordinatlari (acik poz); hucreye x0,y0 eklenir, kapali pozda y + 1. */
const TANIMLAR = {
  asagi: {
    govde: asagiGovde, bacak: ON_BACAK,
    capa: { elAna: [2, 16], elYan: [13, 16], tepe: [7, 0], boyun: [7, 12], sirt: [7, 14] },
  },
  yukari: {
    govde: [...YUKARI_KAFA.map(tamamla), ...asagiGovde.slice(KAFA_SATIRI)], bacak: ON_BACAK,
    capa: { elAna: [13, 16], elYan: [2, 16], tepe: [7, 0], boyun: [7, 12], sirt: [7, 14] },
  },
  sag: {
    govde: SAG_GOVDE, bacak: SAG_BACAK,
    capa: { elAna: [8, 16], elYan: [12, 15], tepe: [7, 0], boyun: [10, 12], sirt: [4, 14] },
  },
};

/* Tanim denetimi: modul yuklenirken - bozuk bir izgara hic katman uretmesin. */
for (const [yon, t] of Object.entries(TANIMLAR)) {
  const satirlar = [...t.govde, ...t.bacak.acik, ...t.bacak.kapali];
  if (t.govde.length !== BACAK_SATIRI || t.bacak.acik.length !== 2 || t.bacak.kapali.length !== 2) {
    throw new Error(`Karakter iskeleti: ${yon} yönünde satır sayısı yanlış`);
  }
  for (const s of satirlar) {
    if (s.length !== FIGUR_EN) throw new Error(`Karakter iskeleti: ${yon} yönünde ${FIGUR_EN} karakter olmayan satır: "${s}"`);
    for (const h of s) if (h !== '.' && !BOLGELER[h]) throw new Error(`Karakter iskeleti: ${yon} yönünde bilinmeyen bölge harfi "${h}"`);
  }
  for (const el of ['elAna', 'elYan']) {
    const [x, y] = t.capa[el];
    if (t.govde[y][x] !== 'e') throw new Error(`Karakter iskeleti: ${yon} yönünde ${el} el pikselinde değil`);
  }
}

/** Kapali poz: govde 1 satir asagi; bacak satirlari yerinde, govdenin ustune biner. */
function kapaliIzgara(govde, bacak) {
  const bos = '.'.repeat(FIGUR_EN);
  const izgara = [bos, ...govde, bos].map((s) => [...s]);   // 1 + 18 + 1 = 20 satir
  bacak.forEach((s, r) => [...s].forEach((h, x) => { if (h !== '.') izgara[BACAK_SATIRI + r][x] = h; }));
  return izgara.map((s) => s.join(''));
}

/**
 * Bir yon ve pozun figuru.
 * @returns {{ satirlar: string[], x0: number, y0: number, capa: Record<string, [number, number]> }}
 */
export function figur(yon, poz) {
  if (!POZLAR.includes(poz)) throw new Error(`Bilinmeyen poz: ${poz} (acik ya da kapali olmalı)`);
  if (yon === 'sol') {
    const f = figur('sag', poz);
    const capa = {};
    for (const [ad, [x, y]] of Object.entries(f.capa)) capa[ad] = [HUCRE - 1 - x, y];
    return { satirlar: f.satirlar.map(ters), x0: HUCRE - f.x0 - FIGUR_EN, y0: f.y0, capa };
  }
  const t = TANIMLAR[yon];
  if (!t) throw new Error(`Bilinmeyen yön: ${yon} (${YONLER.join(', ')})`);
  const adim = poz === 'kapali' ? 1 : 0;
  const satirlar = adim ? kapaliIzgara(t.govde, t.bacak.kapali) : [...t.govde, ...t.bacak.acik];
  const capa = {};
  for (const [ad, [x, y]] of Object.entries(t.capa)) capa[ad] = [X0 + x, Y0 + y + adim];
  return { satirlar, x0: X0, y0: Y0, capa };
}

/** Sayfadaki hucrenin figuru: kare 0/2 duruyor (acik), 1/3 adim (kapali). */
export const hucreFiguru = (yon, kare) => figur(yon, kare % 2 ? 'kapali' : 'acik');

/** Hucre pikseli figurun bos olmayan pikseliyse 1 (HUCRE x HUCRE, satir satir). */
export function siluet(yon, poz) {
  const f = figur(yon, poz), m = new Uint8Array(HUCRE * HUCRE);
  f.satirlar.forEach((s, gy) => [...s].forEach((h, gx) => { if (h !== '.') m[(f.y0 + gy) * HUCRE + f.x0 + gx] = 1; }));
  return m;
}

/** Verilen bolge harflerinin pikselleri, hucre uzayinda [x, y]. */
export function bolgePikselleri(yon, poz, harfler) {
  const f = figur(yon, poz), cikti = [];
  f.satirlar.forEach((s, gy) => [...s].forEach((h, gx) => { if (h !== '.' && harfler.includes(h)) cikti.push([f.x0 + gx, f.y0 + gy]); }));
  return cikti;
}
