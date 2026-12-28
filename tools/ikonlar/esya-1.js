/**
 * tools/ikonlar/esya-1.js - ITEM_ICONS 0..33: malzeme, gida, iksir.
 * Harf -> renk: tools/ikonlar/palet.js. Cizim yardimcilari: firca.js.
 * Isik sol ustten; dis cizgi K. Ayni malzeme her ikonda ayni harf.
 */
import { bos, bas, nokta, kutu, cizgi, top, konturla, boya, bitir } from './firca.js';

const BOS = '................';
const doldur = (ust, satirlar) => [...Array(ust).fill(BOS), ...satirlar, ...Array(16 - ust - satirlar.length).fill(BOS)];

/* --- SABLONLAR: yer tutucu harfler malzemeyle boyanir --------------------- */
// Kutuk: solda kesik yuz (1 acik, 2 orta, 3 halka), sagda kabuk (4 isik, 5 orta, 6 golge)
const KUTUK = doldur(4, [
  '..KKKKKKKKKKKK..',
  '.K112K44444455K.',
  '.K232K45444555K.',
  '.K323K55545555K.',
  '.K232K55555565K.',
  '.K122K56555666K.',
  '.K112K66666666K.',
  '..KKKKKKKKKKKK..',
]);
// Kulce: ust yuz (1), on yuz (2), yan (3), parlama (!)
export const KULCE = doldur(5, [
  '.....KKKKKKKKK..',
  '....K!1111111K..',
  '...K11111111K3K.',
  '..KKKKKKKKKK33K.',
  '..K22222222K3K..',
  '..K22222222KK...',
  '..KKKKKKKKKK....',
]);
// Tas: isik r, orta R, golge q
const TAS = doldur(4, [
  '.....KKKKKK.....',
  '...KKrrrRRRKK...',
  '..KrrrRRRRRRqK..',
  '.KrrRRRRRRRRqqK.',
  '.KrRRRRRqRRRqqK.',
  '.KRRRRRRRRRqqqK.',
  '.KRRRqRRRRqqqqK.',
  '..KqqRRRRqqqqK..',
  '...KKqqqqqqKK...',
  '.....KKKKKK.....',
]);
// Cevher: tasin uzerinde damar (# isik, @ koyu)
const CEVHER = doldur(4, [
  '.....KKKKKK.....',
  '...KKrrrRRRKK...',
  '..Krr#@RRRRRqK..',
  '.KrrR@@RRR#@qqK.',
  '.KrRRRRRqR@@qqK.',
  '.KRR#@RRRRRqqqK.',
  '.KRR@@RRRqqqqqK.',
  '..KqqRRRR#@qqK..',
  '...KKqqqqqqKK...',
  '.....KKKKKK.....',
]);

const kutuk = (harita, ekle = []) => {
  const g = boya(KUTUK, harita).map((r) => [...r]);
  for (const [x, y, c] of ekle) g[y][x] = c;
  return bitir(g);
};

/* Iksir sisesi: cam (3), mantar tipa, sivi alt 2/3'te (isik/orta/golge). */
function iksir([isik, orta, golge]) {
  const g = bos();
  top(g, 8, 10, 5, 4, [isik, orta, golge]);
  for (let y = 5; y <= 8; y++) for (let x = 0; x < 16; x++) if (g[y][x] !== '.') g[y][x] = '3';
  kutu(g, 7, 3, 3, 3, '3');
  kutu(g, 7, 1, 3, 2, 'A'); nokta(g, 9, 1, 'w'); nokta(g, 9, 2, 'w');
  nokta(g, 5, 9, '1'); nokta(g, 5, 10, '1'); nokta(g, 6, 7, '1');
  return bitir(konturla(g));
}

/* --- IKONLAR ---------------------------------------------------------------- */
export const IKONLAR = {
  unknown: doldur(1, [
    '.....KKKKKK.....',
    '...KKZZZZZZKK...',
    '..KZxZ2222ZZzK..',
    '..KxZ22ZZ22ZzK..',
    '.KZZZZZZZ22ZZzK.',
    '.KZZZZZZ22ZZZzK.',
    '.KZZZZZ22ZZZZzK.',
    '.KZZZZZ22ZZZzzK.',
    '.KZZZZZZZZZZzzK.',
    '..KZZZZ22ZZzzK..',
    '..KzZZZ22ZzzzK..',
    '...KKzzzzzzKK...',
    '.....KKKKKK.....',
  ]),

  log_oak: kutuk({ 1: 'a', 2: 'A', 3: 'w', 4: 'w', 5: 'W', 6: 'X' }),
  // Cam: recineli sari kesik yuz + kizil kabuk - meseyle karismasin
  log_pine: kutuk({ 1: 'y', 2: 'Y', 3: 'u', 4: 'p', 5: 'P', 6: 'X' }),
  log_birch: kutuk({ 1: 'a', 2: 'A', 3: 'w', 4: 'v', 5: 'v', 6: 'V' },
    [[8, 6, 'K'], [11, 7, 'K'], [12, 7, 'K'], [9, 9, 'K'], [13, 8, 'K']]),

  plank: doldur(3, [
    '..KKKKKKKKKKKK..',
    '..KaaaAaaaaaaK..',
    '..KAAwAAAAwAAK..',
    '..KwwwwwwwwwwK..',
    '.KKKKKKKKKKKKK..',
    '.KaaaaaAaaaaK...',
    '.KAAAwAAAAwAK...',
    '.KwwwwwwwwwwK...',
    '.KKKKKKKKKKKK...',
  ]),

  stick: doldur(2, [
    '............KK..',
    '...........KAwK.',
    '..........KAwK..',
    '.........KAwK...',
    '....KK..KAwK....',
    '....KAKKAwK.....',
    '.....KAAwK......',
    '....KAwwK.......',
    '...KAwK.........',
    '..KAwK..........',
    '.KAwK...........',
    '.KwK............',
    '..K.............',
  ]),

  fiber: doldur(2, [
    '.....K.K.K......',
    '....KlKlKlK.....',
    '....KLKLKLK.....',
    '....KLdLdLK.....',
    '....KLdLdLK.....',
    '...KYYYYYYYK....',
    '...KuuuuuuuK....',
    '....KLdLdLK.....',
    '....KLdLdLK.....',
    '...KLdK.KdLK....',
    '..KLdK...KdLK...',
    '..KK.......KK...',
  ]),

  rope: doldur(2, [
    '.....KKKKKK.....',
    '...KKyYYYYyKK...',
    '..KyYuuuuuuYyK..',
    '.KyYuKKKKKKuYyK.',
    '.KYuKyYYYYyKuYK.',
    '.KYuKYuKKuYKuYK.',
    '.KYuKYuKKuYKuYK.',
    '.KYuKuYYYYuKuYK.',
    '.KuYuKKKKKKuYuK.',
    '..KuYYuuuuYYuK..',
    '...KKuuuuuuKK...',
    '.....KKKKKK.....',
  ]),

  stone: TAS,
  copper_ore: boya(CEVHER, { '#': 'c', '@': 'C' }),
  iron_ore: boya(CEVHER, { '#': 'b', '@': 'B' }),

  coal: doldur(4, [
    '......KKKK......',
    '....KKmnnNKK....',
    '...KmmnnnnNNK...',
    '..KmnnnnNnNNNK..',
    '..KnnnnNNNNNNK..',
    '.KnnnNNNNNNNNNK.',
    '.KnnNNNNmNNNNNK.',
    '..KNNNNmnNNNNK..',
    '...KNNNNNNNNK...',
    '....KKKKKKKK....',
  ]),

  copper_ingot: boya(KULCE, { '!': '1', 1: 'c', 2: 'C', 3: 'o' }),
  iron_ingot: boya(KULCE, { '!': '1', 1: 'i', 2: 'I', 3: 'j' }),
  // Kil: kizil topak (tuglanin ham hali) - patatesle karismasin
  clay: (() => {
    const g = boya(TAS, { r: 'b', R: 'B', q: 'F' }).map((x) => [...x]);
    g[7][6] = 'F'; g[7][7] = 'F'; g[8][7] = 'F';                  // parmak izi
    return bitir(g);
  })(),
  brick: (() => {
    const g = boya(KULCE, { '!': 'b', 1: 'b', 2: 'B', 3: 'F' }).map((r) => [...r]);
    // On yuzde pis delikleri - tugla oldugu belli olsun
    for (const x of [5, 8]) { g[9][x] = 'F'; g[10][x] = 'F'; }
    return bitir(g);
  })(),

  berry: (() => {
    const g = bos();
    top(g, 10, 8, 3, 3, ['5', '6', '7'], '1');
    top(g, 6, 9, 3, 3, ['5', '6', '7'], '1');
    top(g, 9, 12, 3, 2, ['5', '6', '7'], '1');
    bas(g, 7, 1, ['...lL', '..dL.', '.dd..', '..d..', '..d..']);
    return bitir(konturla(g));
  })(),

  herb: (() => {
    const g = bos();
    cizgi(g, 8, 14, 8, 3, 'd');
    top(g, 5, 5, 2, 1, ['l', 'L', 'd']);
    top(g, 11, 7, 2, 1, ['l', 'L', 'd']);
    top(g, 5, 10, 2, 1, ['l', 'L', 'd']);
    top(g, 11, 11, 2, 1, ['l', 'L', 'd']);
    top(g, 8, 2, 1, 2, ['l', 'L', 'd']);
    return bitir(konturla(g));
  })(),

  wheat: (() => {
    const g = bos();
    cizgi(g, 4, 14, 5, 8, 'u'); cizgi(g, 8, 14, 8, 7, 'u'); cizgi(g, 12, 14, 11, 8, 'u');
    // Dolgun basaklar: oval + ortada tane cizgisi
    for (const [x, y] of [[5, 5], [8, 4], [11, 5]]) {
      top(g, x, y, 1, 3, ['y', 'Y', 'u']);
      nokta(g, x, y - 2, 'y'); nokta(g, x, y, 'u'); nokta(g, x, y + 2, 'u');
    }
    kutu(g, 5, 11, 7, 1, 'G');                       // bag
    return bitir(konturla(g));
  })(),

  seed: (() => {
    const g = bos();
    top(g, 5, 6, 1, 2, ['y', 'Y', 'u']);
    top(g, 10, 5, 1, 2, ['y', 'Y', 'u']);
    top(g, 8, 11, 1, 2, ['y', 'Y', 'u']);
    top(g, 12, 10, 1, 2, ['y', 'Y', 'u']);
    return bitir(konturla(g));
  })(),

  carrot: (() => {
    const g = bos();
    cizgi(g, 11, 4, 13, 1, 'L'); cizgi(g, 11, 4, 9, 1, 'd'); cizgi(g, 11, 4, 11, 0, 'L');
    for (let k = 0; k <= 8; k++) {
      const r = Math.max(0, 2 - Math.floor(k / 3));
      top(g, 10 - k, 5 + k, r, r, ['c', 'C', 'o']);
    }
    nokta(g, 8, 7, 'o'); nokta(g, 6, 10, 'o');
    return bitir(konturla(g));
  })(),

  potato: (() => {
    const g = bos();
    top(g, 8, 9, 6, 4, ['e', 'E', 'f']);
    nokta(g, 6, 8, 'f'); nokta(g, 10, 10, 'f'); nokta(g, 9, 7, 'f'); nokta(g, 5, 10, 'f');
    return bitir(konturla(g));
  })(),

  mushroom: (() => {
    const g = bos();
    top(g, 8, 7, 6, 4, ['5', '6', '7']);
    for (let y = 8; y < 16; y++) for (let x = 0; x < 16; x++) g[y][x] = '.';
    kutu(g, 3, 8, 11, 1, 'e');                       // sapkanin alti
    kutu(g, 6, 9, 4, 5, '2'); kutu(g, 9, 9, 1, 5, 'V');
    nokta(g, 6, 5, '1'); nokta(g, 10, 6, '1'); nokta(g, 8, 4, '1'); nokta(g, 5, 7, '1'); nokta(g, 11, 4, '1');
    return bitir(konturla(g));
  })(),

  // Ay mantari: dunyadaki gibi turkuaz, buyugun dibinde bir kucugu
  glowcap: (() => {
    const g = bos();
    top(g, 6, 7, 5, 4, ['M', 'O', 'Q']);
    for (let y = 8; y < 16; y++) for (let x = 0; x < 16; x++) g[y][x] = '.';
    kutu(g, 2, 8, 9, 1, 'Q');
    kutu(g, 5, 9, 3, 5, '2'); kutu(g, 7, 9, 1, 5, 'V');
    nokta(g, 4, 5, '1'); nokta(g, 7, 6, 'M'); nokta(g, 6, 4, '1'); nokta(g, 9, 7, 'M');
    kutu(g, 11, 9, 3, 1, 'O'); kutu(g, 10, 10, 5, 1, 'O'); nokta(g, 11, 9, 'M'); kutu(g, 10, 11, 5, 1, 'Q');
    kutu(g, 12, 12, 1, 2, '2');
    return bitir(konturla(g));
  })(),

  egg: (() => bitir(konturla(top(bos(), 8, 9, 4, 5, ['1', '2', 'V']))))(),

  fish: (() => {
    const g = bos();
    top(g, 7, 9, 5, 3, ['s', 'S', 't']);
    bas(g, 12, 6, ['.SS', 'tS.', 'tt.', 'tS.', '.SS']);
    nokta(g, 7, 5, 'S'); nokta(g, 8, 5, 't'); nokta(g, 6, 13, 't');
    nokta(g, 4, 8, 'K'); kutu(g, 4, 11, 6, 1, 's');
    return bitir(konturla(g));
  })(),

  meat_raw: (() => {
    const g = bos();
    top(g, 8, 9, 6, 4, ['5', '6', '7']);
    cizgi(g, 4, 9, 7, 7, '2'); cizgi(g, 9, 11, 12, 9, '2');
    top(g, 6, 10, 1, 1, ['2', '2', 'V']);
    return bitir(konturla(g));
  })(),

  meat_cooked: (() => {
    const g = bos();
    cizgi(g, 8, 10, 12, 13, '2'); cizgi(g, 9, 10, 13, 13, 'V');
    top(g, 13, 13, 1, 1, ['1', '2', 'V']); top(g, 12, 14, 1, 1, ['1', '2', 'V']);
    top(g, 6, 7, 5, 4, ['A', 'w', 'X'], 'a');
    nokta(g, 4, 6, 'a'); nokta(g, 7, 9, 'W');
    return bitir(konturla(g));
  })(),

  bread: doldur(4, [
    '.....KKKKKK.....',
    '...KKyyYyyYKK...',
    '..KyYYyYYyYYuK..',
    '.KyYYYYYYYYYYuK.',
    '.KYYyYYyYYyYYuK.',
    '.KYYYYYYYYYYuuK.',
    '.KuYYYYYYYYYuuK.',
    '..KuuuuuuuuuuK..',
    '...KKKKKKKKKK...',
  ]),

  stew: doldur(2, [
    '......3...3.....',
    '.....3...3......',
    '......3...3.....',
    '.....3...3......',
    '...KKKKKKKKKK...',
    '..KEEeLEECEEEK..',
    '.KKKKKKKKKKKKKK.',
    '.KAAAAAAAAAAAwK.',
    '..KwAAAAAAAAwK..',
    '...KwwwwwwwwK...',
    '....KKKKKKKK....',
  ]),

  pie: doldur(5, [
    '...KKKKKKKKKK...',
    '..KaAaAaAaAaAK..',
    '.KA6A6A6A6A6AwK.',
    '.KaAaAaAaAaAawK.',
    '.KKKKKKKKKKKKKK.',
    '.KwAAwAAwAAwAwK.',
    '..KIIIIIIIIIIK..',
    '...KjjjjjjjjK...',
    '....KKKKKKKK....',
  ]),

  water_flask: (() => {
    const g = bos();
    top(g, 8, 10, 5, 4, ['k', 'T', 'H']);
    kutu(g, 7, 4, 3, 2, 'T');
    kutu(g, 7, 2, 3, 2, 'A'); nokta(g, 9, 2, 'w');
    cizgi(g, 3, 5, 6, 7, 'H');
    kutu(g, 5, 10, 7, 1, '9'); nokta(g, 6, 9, 'k');
    return bitir(konturla(g));
  })(),

  potion_red: iksir(['5', '6', '7']),
  potion_green: iksir(['l', 'L', 'd']),
  potion_blue: iksir(['8', '9', '0']),
};
