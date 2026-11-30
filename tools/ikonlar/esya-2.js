/**
 * tools/ikonlar/esya-2.js - ITEM_ICONS 34..68 (alet, silah, giysi, taki, ev
 * esyasi) + alet/kilic kademe ikonlari (axe:iron, pickaxe:iron, sword:iron,
 * sword:steel). Metal sablonlarinda 1/2/3 = isik/orta/golge; METAL ile boyanir.
 */
import { bos, bas, nokta, kutu, cizgi, top, konturla, boya, bitir } from './firca.js';
import { KULCE } from './esya-1.js';

export const METAL = {
  bakir: { 1: 'c', 2: 'C', 3: 'o' },
  demir: { 1: 'i', 2: 'I', 3: 'j' },
  celik: { 1: 's', 2: 'S', 3: 't' },
};
const BOS = '................';

/* --- METAL SABLONLARI ------------------------------------------------------ */
const BALTA = [
  BOS,
  '...KKKKK.KKK....',
  '..K11112KKAwK...',
  '.K1111122KAwK...',
  '.K1112222KAwK...',
  '.K1122223KAwK...',
  '..K12223KKAwK...',
  '...KK33K.KAwK...',
  '.....KK..KAwK...',
  '.........KAwK...',
  '.........KAwK...',
  '.........KAwK...',
  '.........KAwK...',
  '.........KwwK...',
  '..........KK....',
  BOS,
];
const KAZMA = [
  BOS, BOS,
  '.....KKKKKK.....',
  '...KK111122KK...',
  '..K11KKAwKK22K..',
  '.K1K..KAwK..K2K.',
  '.KK...KAwK...KK.',
  '......KAwK......',
  '......KAwK......',
  '......KAwK......',
  '......KAwK......',
  '......KAwK......',
  '......KAwK......',
  '......KwwK......',
  '.......KK.......',
  BOS,
];
const KILIC = [
  BOS,
  '............KK..',
  '...........K11K.',
  '..........K112K.',
  '.........K112K..',
  '........K112K...',
  '.......K112K....',
  '......K112K.....',
  '..KK.K112K......',
  '..KGKK12K.......',
  '...KGGKK........',
  '...KWGGK........',
  '..KWKKGGK.......',
  '.KGK..KK........',
  '..K.............',
  BOS,
];

/* Migfer: kubbe + burun koruyucu + yanak plakalari (3. grup da kullanir) */
export function migfer(m) {
  const g = bos();
  top(g, 8, 8, 6, 5, [m[1], m[2], m[3]]);
  for (let y = 9; y < 16; y++) for (let x = 0; x < 16; x++) g[y][x] = '.';
  kutu(g, 2, 8, 12, 1, m[3]);
  kutu(g, 2, 9, 3, 3, m[2]); kutu(g, 11, 9, 3, 3, m[3]);
  kutu(g, 7, 9, 2, 3, m[2]);
  nokta(g, 5, 5, '1');
  return bitir(konturla(g));
}

export const IKONLAR = {
  axe: boya(BALTA, METAL.bakir),
  pickaxe: boya(KAZMA, METAL.bakir),

  hoe: boya([
    BOS, BOS,
    '..KKKKKKK.......',
    '.K111122KKK.....',
    '.K122222KAK.....',
    '..KKKKKKAwK.....',
    '.......KAwK.....',
    '.......KAwK.....',
    '.......KAwK.....',
    '.......KAwK.....',
    '.......KAwK.....',
    '.......KAwK.....',
    '.......KAwK.....',
    '.......KwwK.....',
    '........KK......',
    BOS,
  ], METAL.bakir),

  fishing_rod: (() => {
    const g = bos();
    cizgi(g, 2, 14, 12, 2, 'A'); cizgi(g, 3, 14, 12, 3, 'w');
    kutu(g, 2, 12, 3, 2, 'H');                       // sap sargisi
    cizgi(g, 13, 2, 13, 10, '2');                    // misina
    nokta(g, 13, 11, '6'); nokta(g, 13, 12, '1');    // samandira
    return bitir(konturla(g));
  })(),

  hammer: [
    BOS,
    '...KKKKKKKKK....',
    '..KrrrrRRRRqK...',
    '..KrRRRRRRRqK...',
    '..KRRRRRRRqqK...',
    '...KKKKAwKKK....',
    '......KAwK......',
    '......KAwK......',
    '......KAwK......',
    '......KAwK......',
    '......KAwK......',
    '......KAwK......',
    '......KwwK......',
    '.......KK.......',
    BOS, BOS,
  ],

  knife: boya([
    BOS, BOS,
    '............KK..',
    '..........KK11K.',
    '.........K1112K.',
    '........K11122K.',
    '.......K11223K..',
    '......K1223K....',
    '.....KKKKKK.....',
    '....KAwK........',
    '...KAwK.........',
    '..KAwK..........',
    '..KwK...........',
    '...K............',
    BOS, BOS,
  ], METAL.bakir),

  sword: boya(KILIC, METAL.bakir),

  bow: (() => {
    const g = bos();
    for (let a = 0; a <= 90; a += 2) {
      const r = (a * Math.PI) / 180;
      nokta(g, Math.round(13 - 11 * Math.cos(r)), Math.round(13 - 11 * Math.sin(r)), 'A');
      nokta(g, Math.round(13 - 10 * Math.cos(r)), Math.round(13 - 10 * Math.sin(r)), 'w');
    }
    cizgi(g, 2, 12, 12, 2, '2');
    kutu(g, 5, 4, 2, 2, 'H');
    return bitir(konturla(g));
  })(),

  arrow: (() => {
    const g = bos();
    cizgi(g, 3, 12, 11, 4, 'A');
    bas(g, 10, 1, ['..rR', '.rRR', 'rRq.', '.q..']);
    bas(g, 1, 11, ['5...', '65..', '.65.', '..6.']);
    nokta(g, 4, 13, '6');
    return bitir(konturla(g));
  })(),

  staff: (() => {
    const g = bos();
    cizgi(g, 3, 14, 10, 7, 'A'); cizgi(g, 4, 14, 11, 7, 'w');
    top(g, 11, 4, 2, 2, ['x', 'Z', 'z'], '1');
    nokta(g, 9, 6, 'G'); nokta(g, 12, 7, 'G');
    return bitir(konturla(g));
  })(),

  shield: (() => {
    const g = bos();
    top(g, 8, 8, 6, 6, ['A', 'A', 'w']);
    for (let y = 0; y < 16; y++) for (const x of [5, 8, 11]) if (g[y][x] !== '.') g[y][x] = 'w';
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (x - 8) ** 2 + (y - 8) ** 2;
      if (g[y][x] !== '.' && d > 30) g[y][x] = d > 38 ? 'j' : 'I';
    }
    top(g, 8, 8, 1, 1, ['i', 'I', 'j']);
    return bitir(konturla(g));
  })(),

  helmet: migfer(METAL.demir),

  chest: (() => {
    const g = bos();
    kutu(g, 4, 4, 8, 10, '2'); kutu(g, 1, 4, 3, 4, '2'); kutu(g, 12, 4, 3, 4, '2');
    kutu(g, 4, 3, 3, 1, '2'); kutu(g, 9, 3, 3, 1, '2');
    kutu(g, 11, 5, 1, 9, 'V'); kutu(g, 14, 5, 1, 3, 'V'); kutu(g, 4, 13, 8, 1, 'V');
    nokta(g, 7, 4, 'V'); nokta(g, 8, 4, 'V'); nokta(g, 7, 5, 'V'); nokta(g, 8, 5, 'V'); nokta(g, 8, 6, 'V');
    kutu(g, 4, 10, 8, 1, 'Y');                       // kusak
    return bitir(konturla(g));
  })(),

  boots: (() => {
    const g = bos();
    kutu(g, 5, 2, 5, 9, 'T'); kutu(g, 5, 2, 1, 9, 'k'); kutu(g, 9, 2, 1, 9, 'H');
    kutu(g, 5, 2, 5, 1, 'k');
    kutu(g, 5, 10, 8, 3, 'T'); kutu(g, 12, 11, 1, 2, 'H');
    kutu(g, 4, 13, 10, 1, 'H');
    return bitir(konturla(g));
  })(),

  gloves: (() => {
    const g = bos();
    kutu(g, 4, 6, 7, 7, 'T');
    kutu(g, 4, 2, 1, 4, 'T'); kutu(g, 6, 1, 1, 5, 'T'); kutu(g, 8, 1, 1, 5, 'T'); kutu(g, 10, 2, 1, 4, 'T');
    kutu(g, 11, 7, 2, 3, 'T');
    kutu(g, 4, 6, 1, 7, 'k'); kutu(g, 10, 6, 1, 7, 'H');
    kutu(g, 4, 13, 7, 2, 'k');
    return bitir(konturla(g));
  })(),

  ring: (() => {
    const g = bos();
    top(g, 8, 9, 4, 4, ['c', 'C', 'o']);
    for (let y = 7; y <= 11; y++) for (let x = 6; x <= 10; x++) if ((x - 8) ** 2 + (y - 9) ** 2 <= 4) g[y][x] = '.';
    top(g, 8, 4, 1, 1, ['l', 'L', 'd'], '1');
    return bitir(konturla(g));
  })(),

  amulet: (() => {
    const g = bos();
    cizgi(g, 3, 1, 7, 7, 'u'); cizgi(g, 13, 1, 9, 7, 'u');
    top(g, 8, 10, 2, 3, ['l', 'L', 'd'], '1');
    nokta(g, 8, 7, 'G'); nokta(g, 8, 14, 'G');
    return bitir(konturla(g));
  })(),

  coin: (() => {
    const g = bos();
    top(g, 8, 8, 5, 5, ['g', 'G', 'h']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (x - 8) ** 2 + (y - 8) ** 2;
      if (g[y][x] !== '.' && d >= 8 && d <= 11) g[y][x] = 'h';
    }
    kutu(g, 8, 7, 1, 3, 'h'); nokta(g, 5, 5, '1');
    return bitir(konturla(g));
  })(),

  pouch: (() => {
    const g = bos();
    top(g, 8, 10, 5, 4, ['k', 'T', 'H']);
    kutu(g, 6, 5, 5, 2, 'T'); kutu(g, 5, 4, 7, 1, 'k');
    kutu(g, 6, 6, 5, 1, 'G');
    return bitir(konturla(g));
  })(),

  key: (() => {
    const g = bos();
    top(g, 4, 5, 3, 3, ['g', 'G', 'h']);
    g[5][4] = '.'; g[4][4] = '.'; g[5][3] = '.';
    kutu(g, 7, 5, 7, 2, 'G'); kutu(g, 7, 6, 7, 1, 'h');
    kutu(g, 11, 7, 1, 3, 'G'); kutu(g, 13, 7, 1, 2, 'G');
    return bitir(konturla(g));
  })(),

  scroll: (() => {
    const g = bos();
    kutu(g, 4, 5, 8, 7, '2'); kutu(g, 11, 5, 1, 7, 'V');
    kutu(g, 3, 3, 10, 2, '2'); kutu(g, 3, 4, 10, 1, 'V');
    kutu(g, 3, 12, 10, 2, 'V');
    kutu(g, 5, 7, 5, 1, 'V'); kutu(g, 5, 9, 4, 1, 'V');
    top(g, 10, 11, 1, 1, ['5', '6', '7']);
    return bitir(konturla(g));
  })(),

  book: (() => {
    const g = bos();
    kutu(g, 3, 2, 9, 12, '7'); kutu(g, 3, 2, 2, 12, 'F');
    kutu(g, 11, 3, 2, 11, '2'); kutu(g, 12, 3, 1, 11, 'V');
    kutu(g, 7, 6, 2, 2, 'G'); nokta(g, 7, 5, 'g');
    return bitir(konturla(g));
  })(),

  leather: (() => {
    const g = bos();
    top(g, 8, 8, 4, 5, ['k', 'T', 'H']);
    bas(g, 2, 2, ['TT', '.TT', '..T']); bas(g, 12, 2, ['TT', 'TT.', 'T..']);
    bas(g, 2, 12, ['..T', '.TT', 'TT.']); bas(g, 12, 12, ['T..', 'TT.', '.TH']);
    top(g, 8, 8, 2, 3, ['k', 'k', 'T']);
    return bitir(konturla(g));
  })(),

  cloth: (() => {
    const g = bos();
    kutu(g, 2, 4, 12, 3, '2'); kutu(g, 2, 7, 12, 3, 'V'); kutu(g, 2, 10, 12, 3, '2');
    kutu(g, 2, 6, 12, 1, 'V'); kutu(g, 2, 9, 12, 1, '3'); kutu(g, 2, 12, 12, 1, 'V');
    kutu(g, 12, 4, 2, 9, 'V');
    return bitir(konturla(g));
  })(),

  thread: (() => {
    const g = bos();
    kutu(g, 4, 2, 8, 2, 'A'); kutu(g, 4, 12, 8, 2, 'A');
    kutu(g, 5, 4, 6, 8, 'Z'); kutu(g, 5, 4, 1, 8, 'x'); kutu(g, 10, 4, 1, 8, 'z');
    for (let y = 5; y < 12; y += 2) kutu(g, 6, y, 4, 1, 'z');
    cizgi(g, 11, 9, 14, 13, 'Z');
    return bitir(konturla(g));
  })(),

  wool: (() => {
    const g = bos();
    top(g, 6, 7, 3, 3, ['1', '2', 'V']); top(g, 10, 7, 3, 3, ['1', '2', 'V']);
    top(g, 5, 10, 3, 2, ['1', '2', 'V']); top(g, 11, 10, 3, 2, ['1', '2', 'V']);
    top(g, 8, 10, 3, 3, ['1', '2', 'V']);
    return bitir(konturla(g));
  })(),

  // Cigdem: oyunun adi - mor tac yapraklari, safran tepecik
  flower: (() => {
    const g = bos();
    cizgi(g, 8, 14, 8, 9, 'd');
    bas(g, 4, 9, ['L...', '.L..', '.LL.']); bas(g, 9, 10, ['..LL', '.LL.', 'L...']);
    top(g, 8, 6, 3, 4, ['x', 'Z', 'z']);
    nokta(g, 8, 3, 'Z'); nokta(g, 8, 4, 'z'); nokta(g, 6, 5, 'z'); nokta(g, 10, 5, 'z');
    nokta(g, 8, 6, 'C'); nokta(g, 7, 7, 'G'); nokta(g, 9, 7, 'G');
    return bitir(konturla(g));
  })(),

  honey: (() => {
    const g = bos();
    top(g, 8, 10, 5, 4, ['g', 'G', 'h']);
    nokta(g, 5, 9, '1'); nokta(g, 5, 10, '3');
    kutu(g, 5, 5, 7, 1, '3');
    kutu(g, 4, 3, 9, 2, 'B'); kutu(g, 4, 4, 9, 1, 'F');
    kutu(g, 4, 5, 9, 1, 'u');
    return bitir(konturla(g));
  })(),

  milk: (() => {
    const g = bos();
    kutu(g, 5, 5, 6, 9, '1'); kutu(g, 9, 5, 2, 9, '2'); kutu(g, 10, 6, 1, 8, 'V');
    kutu(g, 6, 2, 4, 3, '2'); kutu(g, 6, 1, 4, 1, '9');
    kutu(g, 5, 8, 6, 2, '9'); kutu(g, 9, 8, 2, 2, '0');
    return bitir(konturla(g));
  })(),

  cheese: [
    BOS, BOS, BOS, BOS,
    '..........KK....',
    '........KKyyK...',
    '......KKyyyyyK..',
    '....KKyyyyyyyK..',
    '..KKyyyyyyyyyK..',
    '.KYYYYYYYYYYYK..',
    '.KYuYYYYuYYYYK..',
    '.KYYYYuYYYYuYK..',
    '.KYYYYYYYYYYYK..',
    '.KKKKKKKKKKKKK..',
    BOS, BOS,
  ],

  torch: (() => {
    const g = bos();
    cizgi(g, 7, 14, 7, 7, 'A'); cizgi(g, 8, 14, 8, 7, 'w');
    kutu(g, 6, 6, 4, 2, 'T'); nokta(g, 6, 6, 'k');
    top(g, 7, 3, 2, 3, ['g', 'G', '6']);
    nokta(g, 7, 3, '1'); nokta(g, 7, 4, 'g');
    return bitir(konturla(g));
  })(),

  bucket: [
    BOS, BOS,
    '.....KKKKKK.....',
    '....K......K....',
    '...K........K...',
    '..KKKKKKKKKKKK..',
    '..K8999999990K..',
    '..KIIIIIIIIIIK..',
    '...KAwAwAwAwK...',
    '...KAwAwAwAwK...',
    '...KAwAwAwAwK...',
    '...KIIIIIIIIK...',
    '....KAwAwAwK....',
    '....KKKKKKKK....',
    BOS, BOS,
  ],

  steel_ingot: boya(KULCE, { '!': '1', ...METAL.celik }),

  wax: (() => {
    const g = bos();
    kutu(g, 3, 8, 11, 4, 'Y'); kutu(g, 3, 8, 1, 4, 'y'); kutu(g, 12, 8, 2, 4, 'u');
    top(g, 8, 8, 5, 2, ['2', 'y', 'Y']);
    nokta(g, 6, 7, '1');
    return bitir(konturla(g));
  })(),

  candle: (() => {
    const g = bos();
    kutu(g, 3, 12, 10, 2, 'G'); kutu(g, 3, 13, 10, 1, 'h');
    kutu(g, 6, 5, 4, 7, '2'); kutu(g, 9, 5, 1, 7, 'V'); kutu(g, 6, 5, 1, 7, '1');
    nokta(g, 7, 4, 'K');
    top(g, 7, 2, 1, 1, ['g', 'G', '6']);
    return bitir(konturla(g));
  })(),

  // Kademe ikonlari: ayni sekil, kendi metali
  'axe:iron': boya(BALTA, METAL.demir),
  'pickaxe:iron': boya(KAZMA, METAL.demir),
  'sword:iron': boya(KILIC, METAL.demir),
  'sword:steel': boya(KILIC, METAL.celik),
  // GECICI: iki elli sekil Task 8'de (esya-3) cizilip bunun yerini alacak
  'greatsword:steel': boya(KILIC, METAL.celik),
};
