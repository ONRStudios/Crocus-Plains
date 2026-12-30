/**
 * tools/ikonlar/esya-3.js - ITEM_ICONS 69..97: zirh kademeleri (bakir/demir/
 * celik AYNI sekil, kendi metali), deri zirh, demir kalkan ve ok, iki elliler,
 * giysiler, hus asa, sapka, baliklar + greatsword:steel kademe ikonu.
 * Sona eklenen magara kristali (104) de burada.
 */
import { bos, bas, nokta, kutu, cizgi, top, konturla, boya, bitir } from './firca.js';
import { METAL, migfer, IKONLAR as G2 } from './esya-2.js';

const BOS = '................';

/* --- ZIRH PARCALARI: m = { 1: isik, 2: orta, 3: golge } ------------------- */
function gogusluk(m, ekle = null) {
  const g = bos();
  kutu(g, 4, 3, 8, 9, m[2]);
  kutu(g, 1, 3, 3, 3, m[1]); kutu(g, 12, 3, 3, 3, m[3]);       // omuzluklar
  kutu(g, 5, 12, 6, 2, m[2]);                                   // bel
  kutu(g, 4, 3, 1, 9, m[1]); kutu(g, 11, 3, 1, 9, m[3]); kutu(g, 10, 12, 1, 2, m[3]);
  for (let x = 6; x <= 9; x++) g[3][x] = '.';
  g[4][7] = '.'; g[4][8] = '.';                                 // boyun oyugu
  kutu(g, 5, 8, 6, 1, m[3]);                                    // plaka ayraci
  nokta(g, 6, 5, '1');
  if (ekle) ekle(g);
  return bitir(konturla(g));
}
function dizlik(m) {
  const g = bos();
  kutu(g, 3, 2, 4, 12, m[2]); kutu(g, 9, 2, 4, 12, m[2]);
  kutu(g, 3, 2, 1, 12, m[1]); kutu(g, 9, 2, 1, 12, m[1]);
  kutu(g, 6, 2, 1, 12, m[3]); kutu(g, 12, 2, 1, 12, m[3]);
  top(g, 5, 7, 1, 1, [m[1], m[1], m[3]]); top(g, 11, 7, 1, 1, [m[1], m[1], m[3]]);
  kutu(g, 3, 2, 10, 1, m[3]);                                   // kemer
  return bitir(konturla(g));
}
function demirCizme(m) {
  const g = bos();
  kutu(g, 5, 2, 5, 9, m[2]); kutu(g, 5, 2, 1, 9, m[1]); kutu(g, 9, 2, 1, 9, m[3]);
  kutu(g, 5, 10, 8, 3, m[2]); kutu(g, 12, 11, 1, 2, m[3]);
  kutu(g, 5, 6, 5, 1, m[3]); kutu(g, 4, 13, 10, 1, 'K');
  nokta(g, 6, 3, '1');
  return bitir(konturla(g));
}
function zirhEldiven(m) {
  const g = bos();
  kutu(g, 4, 6, 7, 6, m[2]);
  kutu(g, 4, 2, 1, 4, m[2]); kutu(g, 6, 1, 1, 5, m[2]); kutu(g, 8, 1, 1, 5, m[2]); kutu(g, 10, 2, 1, 4, m[2]);
  kutu(g, 11, 7, 2, 3, m[2]);
  kutu(g, 4, 6, 1, 6, m[1]); kutu(g, 10, 6, 1, 6, m[3]); kutu(g, 4, 8, 7, 1, m[3]);   // bogum plakasi
  kutu(g, 3, 12, 9, 3, m[2]); kutu(g, 3, 12, 1, 3, m[1]); kutu(g, 11, 12, 1, 3, m[3]);  // bilek
  return bitir(konturla(g));
}

/* Balik: govde + kuyruk; renkler [isik, orta, golge] */
function balik([l, o, d], gozX = 4) {
  const g = bos();
  top(g, 7, 9, 5, 3, [l, o, d]);
  bas(g, 12, 6, [`.${o}${o}`, `${d}${o}.`, `${d}${d}.`, `${d}${o}.`, `.${o}${o}`]);
  nokta(g, 7, 5, o); nokta(g, 8, 5, d); nokta(g, gozX, 8, 'K');
  return g;
}

/* Iki elli kilic: genis agiz, uzun kabza */
const BUYUK_KILIC = [
  '............KKK.',
  '...........K11K.',
  '..........K112K.',
  '.........K1122K.',
  '........K1122K..',
  '.......K1122K...',
  '......K1122K....',
  '.....K1122K.....',
  '..KKK1122K......',
  '..KGGK22K.......',
  '...KGGGK........',
  '..KWKKGGK.......',
  '.KWK..KGK.......',
  'KWK....K........',
  'KGK.............',
  '.K..............',
];

export const IKONLAR = {
  'helmet:copper': migfer(METAL.bakir),
  'helmet:steel': migfer(METAL.celik),
  'cuirass:copper': gogusluk(METAL.bakir),
  'cuirass:iron': gogusluk(METAL.demir),
  'cuirass:steel': gogusluk(METAL.celik),
  'greaves:copper': dizlik(METAL.bakir),
  'greaves:iron': dizlik(METAL.demir),
  'greaves:steel': dizlik(METAL.celik),
  'metalboots:copper': demirCizme(METAL.bakir),
  'metalboots:iron': demirCizme(METAL.demir),
  'metalboots:steel': demirCizme(METAL.celik),
  'gauntlets:copper': zirhEldiven(METAL.bakir),
  'gauntlets:iron': zirhEldiven(METAL.demir),
  'gauntlets:steel': zirhEldiven(METAL.celik),

  // Deri yelek: gogusluk sekli, deri renk + on bagcik
  'cuirass:leather': gogusluk({ 1: 'k', 2: 'T', 3: 'H' }, (g) => {
    for (let y = 5; y <= 11; y += 2) { g[y][7] = 'Y'; g[y][8] = 'Y'; }
    for (let x = 5; x <= 10; x++) g[8][x] = 'T';
  }),
  // Deri baslik: yumusak kubbe, kenarinda dikis
  'helmet:leather': (() => {
    const g = bos();
    top(g, 8, 9, 6, 5, ['k', 'T', 'H']);
    for (let y = 10; y < 16; y++) for (let x = 0; x < 16; x++) g[y][x] = '.';
    kutu(g, 2, 9, 12, 1, 'H');
    for (let x = 3; x <= 12; x += 2) g[9][x] = 'Y';
    cizgi(g, 8, 4, 8, 8, 'H');
    return bitir(konturla(g));
  })(),

  // Demir kalkan: ucu sivri kalkan, safran hac
  shield_iron: (() => {
    const g = bos();
    for (let y = 2; y <= 13; y++) {
      const yari = y < 9 ? 6 : 6 - Math.ceil((y - 8) * 1.2);
      if (yari < 0) continue;
      for (let x = 8 - yari; x <= 7 + yari; x++) g[y][x] = x < 8 ? 'I' : 'j';
    }
    for (let y = 2; y <= 13; y++) for (let x = 0; x < 16; x++) if (g[y][x] !== '.' && (y === 2 || x === 2)) g[y][x] = 'i';
    kutu(g, 7, 4, 2, 7, 'G'); kutu(g, 5, 6, 6, 2, 'G'); nokta(g, 8, 4, 'h'); nokta(g, 10, 7, 'h');
    return bitir(konturla(g));
  })(),

  // Demir uclu ok: ahsap ok ama demir uc, mavi tuy
  arrow_iron: (() => {
    const g = bos();
    cizgi(g, 3, 12, 11, 4, 'A');
    bas(g, 10, 1, ['..iI', '.iII', 'iIj.', '.j..']);
    bas(g, 1, 11, ['8...', '98..', '.98.', '..9.']);
    nokta(g, 4, 13, '9');
    return bitir(konturla(g));
  })(),

  greatsword: boya(BUYUK_KILIC, METAL.demir),
  'greatsword:steel': boya(BUYUK_KILIC, METAL.celik),

  // Iki agizli savas baltasi (bakir)
  greataxe: boya([
    BOS,
    '...KK.KKKK.KK...',
    '..K11KKAwKK22K..',
    '.K1112KAwK1223K.',
    '.K1122KAwK1223K.',
    '.K1122KAwK1223K.',
    '.K112KKAwKK223K.',
    '..K11KKAwKK23K..',
    '...KK.KAwK.KK...',
    '......KAwK......',
    '......KAwK......',
    '......KAwK......',
    '......KAwK......',
    '......KwwK......',
    '.......KK.......',
    BOS,
  ], METAL.bakir),

  pants: (() => {
    const g = bos();
    kutu(g, 4, 2, 8, 3, 'T'); kutu(g, 4, 2, 8, 1, 'k');
    kutu(g, 4, 5, 3, 9, 'T'); kutu(g, 9, 5, 3, 9, 'T');
    kutu(g, 4, 5, 1, 9, 'k'); kutu(g, 11, 5, 1, 9, 'H'); kutu(g, 6, 5, 1, 9, 'H');
    kutu(g, 4, 13, 3, 1, 'H'); kutu(g, 9, 13, 3, 1, 'H');
    nokta(g, 8, 3, 'G');
    return bitir(konturla(g));
  })(),

  shirt_red: boya(G2.chest, { 2: '6', V: '7' }),
  shirt_blue: boya(G2.chest, { 2: '9', V: '0' }),

  // Hus asa: beyaz benekli govde, yesil kristal
  staff_birch: (() => {
    const g = bos();
    cizgi(g, 3, 14, 10, 7, 'v'); cizgi(g, 4, 14, 11, 7, 'V');
    nokta(g, 5, 12, 'K'); nokta(g, 8, 9, 'K'); nokta(g, 7, 11, 'K');
    top(g, 11, 4, 2, 2, ['l', 'L', 'd'], '1');
    bas(g, 8, 5, ['L.', '.L']);
    return bitir(konturla(g));
  })(),

  // Keten sapka: genis kenar, kubbe, kirmizi serit
  'hat:linen': (() => {
    const g = bos();
    top(g, 8, 8, 4, 4, ['2', '2', 'V']);
    for (let y = 9; y < 16; y++) for (let x = 0; x < 16; x++) g[y][x] = '.';
    kutu(g, 1, 9, 14, 2, '2'); kutu(g, 1, 10, 14, 1, 'V');
    kutu(g, 4, 7, 8, 1, 'B');
    return bitir(konturla(g));
  })(),

  // Magara kristali: dunyadaki gibi beyaz mavi uc parca
  cave_crystal: (() => {
    const g = bos();
    bas(g, 0, 0, [
      '................',
      '.......1........',
      '......189.......',
      '......1189......',
      '......1899......',
      '..1...8899......',
      '.189..8899...1..',
      '.1899.8899..189.',
      '..1899889..1890.',
      '..1899889.18990.',
      '...89988918990..',
      '...89988988990..',
      '....998998990...',
      '....000000000...',
      '................',
      '................',
    ]);
    return bitir(konturla(g));
  })(),

  fish_carp: bitir(konturla(balik(['g', 'G', 'h']))),
  fish_eel: (() => {
    const g = bos();
    for (let x = 1; x <= 14; x++) {
      const y = Math.round(8 + Math.sin(x * 0.55) * 3);
      nokta(g, x, y - 1, 'L'); nokta(g, x, y, 'd'); nokta(g, x, y + 1, 'D');
    }
    nokta(g, 2, 9, 'K');
    return bitir(konturla(g));
  })(),
  fish_grilled: (() => {
    const g = balik(['A', 'w', 'X']);
    for (const x of [5, 8, 11]) cizgi(g, x, 7, x - 2, 11, 'X');
    return bitir(konturla(g));
  })(),
  fish_soup: (() => {
    const g = bos();
    bas(g, 0, 0, [
      BOS, BOS, BOS,
      '......3...3.....',
      '.....3...3......',
      BOS,
      '...KKKKKKKKKK...',
      '..K88s89Ss988K..',
      '.KKKKKKKKKKKKKK.',
      '.KAAAAAAAAAAAwK.',
      '..KwAAAAAAAAwK..',
      '...KwwwwwwwwK...',
      '....KKKKKKKK....',
    ]);
    return bitir(g);
  })(),
};
