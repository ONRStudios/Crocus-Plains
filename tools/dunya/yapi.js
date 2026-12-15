// Oyuncunun kurdugu yapilar (data/buildables.json): cit, kapi (kapali/acik), sandik, mesale
// diregi ve yikik halleri - nesne.js ve kaynak.js ile ayni tarz: ayni palet, sol-ust isik,
// 1 px koyu kontur. Her fonksiyon bir Tuval doner; tablo kaynakSeti.js, uretec gen:kaynak.
//
// Kurallar:
//   - Olcu sabit (cit 16x20, kapi 16x22, sandik 16x18, mesale 16x40); yikik ayni olcude.
//   - Cit yan yana dizilince tek parca gorunur: raylar x 0'dan x 15'e kesintisiz, iki ucta ayni
//     renk. Direk govdeleri x 1-3 ve 12-14 (buildables.json "shadow" deseniyle ayni yer).
//   - Cit ve kapi maskesi 'bina': yalniz YAPI_UST renkleri ust yuz (TOP). O tonlar bu iki
//     cizimde baska yere KONMAZ, yoksa tahtanin yuzu zemin gibi aydinlanir.
//   - Mesalede MESALE_ISIK renkleri isik verir (EMIT); sonmus (yikik) mesalede hic yoklar.
//   - Yer golgesini yalniz cit ve yikigi tasir (veride shadowBlob: false); kapi, sandik ve
//     mesalenin altina lekeyi oyun koyar.
import { Tuval } from './firca.js';
import { INK, AHSAP, TAS, KESIK } from './nesne.js';
import { DEMIR, KOR, ALEV, KUL, ALTIN, satir, dikdortgen, parca } from './kaynak.js';

/** Cit ve kapida ust yuz (TOP) sayilan tonlar: ray ve kanat ustu, direk tepesi. */
export const YAPI_UST = [AHSAP[5], KESIK[2]];
/** Mesalede isik veren (EMIT) tonlar: alev ve sepetteki kor. */
export const MESALE_ISIK = [ALEV[1], ALEV[2], ALEV[3], ALEV[4]];
const KARANLIK = '#1d1418';                               // kirik sandigin ve sonuk sepetin ici

/** Dik direk: x0'dan gen piksel, tepesi kesik yuz; solu aydinlik, sagi golge. */
const direk = (b, x0, gen, y0, y1) => {
  satir(b, y0, x0, x0 + gen - 1, KESIK[2]);
  dikdortgen(b, x0, y0 + 1, x0 + gen - 1, y1, (x, y, i) => (i === 0 ? AHSAP[4] : i === gen - 1 ? AHSAP[2] : AHSAP[3]));
};
/** Kirik direk (konturuyla): sag yani kopmus sivri tepe, kesik yuz acik renk. */
const kirikDirek = (t, x0, gen, y0, y1) => parca(t, (b) => {
  direk(b, x0, gen, y0 + 1, y1);
  b.sil(x0 + gen - 1, y0 + 1);
  b.koy(x0 + gen - 2, y0, KESIK[2]);
});

// ---------------------------------------------------------------------------
// CIT VE KAPI
// ---------------------------------------------------------------------------
/** Citin temas golgesi: bir dolu, bir dama satir (nesne.js citi gibi), kenardan kenara. */
const citGolge = (t) => {
  for (let x = 0; x < t.w; x++) { t.koy(x, t.h - 2, [22, 32, 24, 80]); if (x % 2) t.koy(x, t.h - 1, [22, 32, 24, 60]); }
};
/** Cit: iki direk, onlerinden boydan boya gecen iki ray; direklerde civi, raylarda birer budak. */
export function cit() {
  const t = new Tuval(16, 20);
  citGolge(t);
  parca(t, (b) => [1, 12].forEach((x) => direk(b, x, 3, 1, 17)));
  parca(t, (b) => [[5, 6, 8], [12, 8, 9]].forEach(([y, b0, b1]) => {
    satir(b, y, 0, 15, AHSAP[5]);
    satir(b, y + 1, 0, 15, (x) => (x === 2 || x === 13 ? DEMIR[1] : x >= b0 && x <= b1 ? AHSAP[3] : AHSAP[4]));
    satir(b, y + 2, 0, 15, AHSAP[2]);
  }));
  return t;
}

/** Mentese: sol direkten kanada gecen iki piksel demir. */
const mentese = (t, y) => { t.koy(3, y, DEMIR[3]); t.koy(4, y, DEMIR[4]); };
/** Kilit: 3x3 demir levha, ortasinda anahtar deligi. */
const kilit = (t, x0, y0) => {
  dikdortgen(t, x0, y0, x0 + 2, y0 + 2, (x, y, i, j) => (j === 0 ? DEMIR[5] : i === 2 ? DEMIR[2] : DEMIR[4]));
  t.koy(x0 + 1, y0 + 1, INK);
};
/**
 * Kapi: direkler (x 1-2 ve 13-14, citten yuksek) iki halde ayni. Kapali: dikey tahtali kanat,
 * iki kusak, capraz payanda, kilit. Acik: kanat sol direge yaslanmis yandan gorunur, orta bos.
 */
export function kapi(acik = false) {
  const t = new Tuval(16, 22);
  parca(t, (b) => [1, 13].forEach((x) => direk(b, x, 2, 1, 20)));
  if (acik) {
    // kanat arkaya acik: uzak kenari (x 5) yukarida, kusaklari da onunla yukselir
    parca(t, (b) => [4, 5].forEach((x, i) => {
      const y0 = 5 - i * 2;
      dikdortgen(b, x, y0, x, y0 + 14, (xx, y) => (y === y0 ? AHSAP[5] : AHSAP[3 - i]));
      [3, 11].forEach((j) => { b.koy(x, y0 + j, AHSAP[4]); b.koy(x, y0 + j + 1, AHSAP[1]); });
    }));
    [8, 16].forEach((y) => mentese(t, y));
    t.koy(13, 12, DEMIR[4]); t.koy(13, 13, DEMIR[2]);                         // bos kilit yuvasi
    return t;
  }
  parca(t, (b) => {
    dikdortgen(b, 4, 5, 11, 18, (x, y, i, j) => (j === 0 ? AHSAP[5] : AHSAP[3 - i % 3]));   // uc tahta, aralari koyu
    for (let i = 0; i < 8; i++) {                                             // payanda
      const y = 15 - Math.round(i * 6 / 7);
      [AHSAP[4], AHSAP[3], AHSAP[1]].forEach((c, j) => b.koy(4 + i, y - 1 + j, c));
    }
    [7, 16].forEach((y) => { satir(b, y, 4, 11, AHSAP[4]); satir(b, y + 1, 4, 11, AHSAP[1]); });
  });
  [7, 16].forEach((y) => mentese(t, y));
  kilit(t, 11, 11);
  return t;
}

// ---------------------------------------------------------------------------
// SANDIK
// ---------------------------------------------------------------------------
const KUBBE = [4, 6, 7, 7, 7, 7, 7];                      // kapagin yari eni, ustten alta
/** Sandik: kubbeli kapak, iki demir serit, altin kilit. */
export function sandik() {
  const t = new Tuval(16, 18);
  parca(t, (b) => {
    KUBBE.forEach((g, i) => satir(b, 2 + i, 8 - g, 7 + g, (x) => {            // sol-ust isik, dama gecis
      const v = i + (x - 7.5) / 12 + (x % 2 === i % 2 ? 0.3 : -0.3);
      return v < 2 ? AHSAP[5] : v < 5 ? AHSAP[4] : AHSAP[3];
    }));
    satir(b, 9, 1, 14, INK);                                                  // kapak araligi
    dikdortgen(b, 1, 10, 14, 16, (x, y) => (x === 14 || y === 13 || y === 16 ? AHSAP[1] : x === 1 ? AHSAP[4] : y === 10 ? AHSAP[2] : AHSAP[3]));
    [3, 11].forEach((x) => { for (let y = 2; y <= 16; y++) if (y !== 9) { b.koy(x, y, DEMIR[y < 5 ? 5 : 4]); b.koy(x + 1, y, DEMIR[2]); } });
    dikdortgen(b, 7, 8, 8, 11, (x, y) => (y === 8 ? ALTIN[2] : x === 7 ? ALTIN[1] : ALTIN[0]));
    b.koy(7, 10, INK);                                                        // anahtar deligi
  });
  return t;
}

// ---------------------------------------------------------------------------
// MESALE DIREGI
// ---------------------------------------------------------------------------
const ALEV_RESIM = [
  '........',
  '....o...',
  '...oo...',
  '...oto..',
  '.o.otto.',
  '.oottto.',
  '.ottsto.',
  '.otsstto',
  'otsbbsto',
  'otsbbsto',
];
/** Tas ayak: saglam ve yikik mesalede ayni yerde. */
const tasAyak = (b) => {
  satir(b, 35, 6, 9, (x) => (x < 8 ? TAS[5] : TAS[4]));
  satir(b, 36, 5, 10, (x) => (x < 7 ? TAS[5] : x < 10 ? TAS[4] : TAS[2]));
  satir(b, 37, 4, 11, (x) => (x < 6 ? TAS[4] : x < 10 ? TAS[3] : TAS[2]));
  satir(b, 38, 4, 11, (x) => (x < 6 ? TAS[3] : TAS[2]));
};
/** Mesale: tas ayak, tepesine lif sarili ahsap direk, icinde kor yanan demir sepet, alev. */
export function mesale() {
  const t = new Tuval(16, 40);
  parca(t, (b) => {
    tasAyak(b);
    dikdortgen(b, 7, 15, 8, 34, (x) => (x === 7 ? AHSAP[4] : AHSAP[2]));
    [16, 18].forEach((y) => { b.koy(7, y, KESIK[2]); b.koy(8, y, KESIK[0]); });   // lif sargi
  });
  parca(t, (b) => b.izgara(ALEV_RESIM, { o: ALEV[1], t: ALEV[2], s: ALEV[3], b: ALEV[4] }, 4, 0), KOR[1]);
  parca(t, (b) => {                                                           // sepet: cubuklarin arasinda kor
    satir(b, 10, 4, 11, (x) => (x < 8 ? DEMIR[5] : DEMIR[4]));
    satir(b, 11, 4, 11, (x) => ([4, 6].includes(x) ? DEMIR[4] : [9, 11].includes(x) ? DEMIR[2] : ALEV[x === 10 ? 1 : 2]));
    satir(b, 12, 5, 10, (x) => (x < 7 ? DEMIR[4] : x > 8 ? DEMIR[2] : ALEV[1]));
    satir(b, 13, 5, 10, (x) => (x < 7 ? DEMIR[4] : x < 9 ? DEMIR[3] : DEMIR[2]));
    satir(b, 14, 6, 9, (x) => (x < 8 ? DEMIR[3] : DEMIR[1]));
  });
  return t;
}

// ---------------------------------------------------------------------------
// YIKIKLAR (aidati odenmemis arazide): ayni resim olcusu, en cok 0.6 boy; neyin yikildigi belli.
// Parcalar ayri ayri konturlu: ust uste dusen tahtalar tek bir yigina karismaz.
// ---------------------------------------------------------------------------
/** Izgara harfleri: a-e ahsap (aciktan koyuya), S s u demir, g G altin, x karanlik ic. */
const HARF = {
  a: AHSAP[5], b: AHSAP[4], c: AHSAP[3], d: AHSAP[2], e: AHSAP[1],
  S: DEMIR[5], s: DEMIR[4], u: DEMIR[2], g: ALTIN[1], G: ALTIN[0], x: KARANLIK,
};

/** Yikik cit: sol direk kirik, ray ondan yere sarkmis, sag direk devrilmis yatiyor. */
export function citYikik() {
  const t = new Tuval(16, 20);
  citGolge(t);
  kirikDirek(t, 1, 3, 10, 18);
  parca(t, (b) => {                                                           // sarkan ray, ucu kirik
    for (let x = 1; x <= 13; x++) {
      const y = 11 + Math.round((x - 1) * 0.33);
      if (x < 13) b.koy(x, y, AHSAP[5]);
      b.koy(x, y + 1, x > 11 ? KESIK[2] : AHSAP[4]);
      if (x < 12) b.koy(x, y + 2, AHSAP[2]);
    }
    b.koy(2, 12, DEMIR[1]);
  });
  parca(t, (b) => dikdortgen(b, 8, 16, 14, 18, (x, y, i, j) => (x >= 13 ? KESIK[j === 2 ? 0 : 2] : [AHSAP[4], AHSAP[3], AHSAP[1]][j])));   // devrik direk
  return t;
}

/** Yikik kapi: iki direk kirik, kilit sagdakinde; kanat onlerine dusmus, tahtalari ayrilmis. */
export function kapiYikik() {
  const t = new Tuval(16, 22);
  kirikDirek(t, 1, 2, 10, 20);
  kirikDirek(t, 13, 2, 13, 20);
  [[13, 4, 10], [16, 3, 12], [19, 2, 11]].forEach(([y, x0, x1]) => parca(t, (b) => {   // yatik tahtalar, ucu kirik
    satir(b, y, x0, x1, (x) => (x === x1 ? KESIK[2] : AHSAP[4]));
    satir(b, y + 1, x0, x1, AHSAP[2]);
  }));
  [5, 9].forEach((x) => {                                                     // iki kusak, ucunda mentesesi
    dikdortgen(t, x, 13, x + 1, 19, (xx, y, i) => (i ? AHSAP[1] : AHSAP[5]));
    t.koy(x, 20, DEMIR[4]); t.koy(x + 1, 20, DEMIR[2]);
  });
  kilit(t, 12, 15);
  return t;
}

/** Yikik sandik: ici bos, agzi acik kutu; kopan kubbeli kapak yanina dikilmis. */
export function sandikYikik() {
  const t = new Tuval(16, 18);
  parca(t, (b) => b.izgara([
    '.bb..........',
    '.bxxccccccccc',
    '.bxxxxxxxxxxc',
    '.bxxxxxxxxxxc',
    '.aaaaaaaaaab.',
    '.csuccgcccd..',
    '.csueeGeeee..',
    '.csudddddde..',
  ], HARF, 0, 9));
  parca(t, (b) => b.izgara([
    '.ab...',
    'Sssu..',
    'abbcc.',
    'abbccd',
    'abbccd',
    'Sssuu.',
    'bccd..',
  ], HARF, 9, 10));
  return t;
}

/** Yikik mesale: direk ortadan kirik, ust yarisi yana sarkmis, sepeti bas asagi ve sonuk. */
export function mesaleYikik() {
  const t = new Tuval(16, 40);
  parca(t, tasAyak);
  kirikDirek(t, 7, 2, 19, 34);
  parca(t, (b) => {                                                           // sarkan ust yari
    b.koy(9, 20, KESIK[2]);
    for (let i = 1; i <= 8; i++) { const x = 9 + Math.round(i / 4); b.koy(x, 20 + i, AHSAP[4]); b.koy(x + 1, 20 + i, AHSAP[2]); }
  });
  parca(t, (b) => b.izgara([
    '..su..',
    '.ssuu.',
    'sxuxxu',
    'sxuxxu',
    'SSSsss',
  ], HARF, 9, 29));
  parca(t, (b) => b.izgara(['.qr.', 'pqrq'], { p: KUL[0], q: KUL[1], r: KUL[2] }, 11, 37));   // dokulen kul
  return t;
}
