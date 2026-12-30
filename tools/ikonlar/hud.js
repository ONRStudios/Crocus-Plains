/**
 * tools/ikonlar/hud.js - arayuz simgeleri (gorsel yenileme 1. parca):
 *   HAVA   4 x 16x16  -> assets/sprites/ui/weather.png   (data/weather.json "icon" sirasi)
 *   HARITA 17 x 16x16 -> assets/sprites/ui/map_icons.png (data/mapicons.json "icons" sirasi)
 *   CIZGI  2 x 64x40  -> assets/sprites/ui/line_cart.png, line_caravan.png (yolculuk penceresi)
 *   ROZET  2 x 3 x 16x16 -> assets/sprites/ui/e_rozeti.png (yakindaki hedefin ustunde "E" tusu)
 * Harita simgeleri koyu haritanin ustunde cizilir: kalin dis cizgi sart.
 */
import { bos, bas, nokta, kutu, cizgi, top, konturla, bitir } from './firca.js';

const sonra = (g, f) => { f(g); return g; };

/* --- HAVA ------------------------------------------------------------------ */
export const HAVA = [
  // 0 acik: gunes + isinlar (isinlar konturdan sonra - ince kalsin)
  bitir(sonra(konturla(top(bos(), 8, 8, 4, 4, ['g', 'G', 'h'], '1')), (g) => {
    for (const [x, y] of [[8, 1], [8, 14], [1, 8], [14, 8], [3, 3], [13, 3], [3, 13], [13, 13]]) nokta(g, x, y, 'G');
  })),
  // 1 yagmur: bulut + damlalar
  bitir(sonra(konturla(sonra(bos(), (g) => {
    top(g, 6, 6, 3, 2, ['1', '2', 'V']); top(g, 10, 5, 3, 3, ['1', '2', 'V']);
    kutu(g, 3, 7, 10, 2, '2'); kutu(g, 3, 8, 10, 1, 'V');
  })), (g) => { cizgi(g, 4, 11, 3, 13, '9'); cizgi(g, 8, 11, 7, 13, '9'); cizgi(g, 12, 11, 11, 13, '9'); })),
  // 2 sis: kayan bantlar
  bitir(konturla(sonra(bos(), (g) => {
    kutu(g, 2, 3, 9, 2, '3'); kutu(g, 5, 6, 9, 2, 'V'); kutu(g, 1, 9, 10, 2, '3'); kutu(g, 4, 12, 9, 2, 'V');
  }))),
  // 3 firtina: koyu bulut + simsek
  bitir(konturla(sonra(bos(), (g) => {
    top(g, 6, 5, 3, 2, ['R', 'q', 'N']); top(g, 10, 4, 3, 3, ['R', 'q', 'N']);
    kutu(g, 3, 6, 10, 2, 'q'); kutu(g, 3, 7, 10, 1, 'N');
    bas(g, 7, 8, ['.gG', 'gG.', 'gGG', '.gG', '.g.', 'g..']);
  }))),
];

/* --- HARITA ---------------------------------------------------------------- */
const simge = (f) => bitir(konturla(sonra(bos(), f)));
export const HARITA = {
  castle: simge((g) => {
    kutu(g, 2, 5, 4, 9, 'r'); kutu(g, 10, 5, 4, 9, 'r'); kutu(g, 5, 8, 6, 6, 'R');
    kutu(g, 5, 5, 1, 9, 'q'); kutu(g, 13, 5, 1, 9, 'q');
    for (const x of [2, 4, 10, 12]) nokta(g, x, 4, 'r');
    kutu(g, 7, 10, 2, 4, '4');
    cizgi(g, 8, 3, 8, 7, 'W'); kutu(g, 9, 3, 3, 2, '6');
  }),
  smith: simge((g) => {
    bas(g, 1, 6, ['IIIIIIIIIIII.', '.IiiiiiiiIjj.', '...IiiiIjj...', '....IIjj.....', '...IIIjjj....', '..IIIIjjjj...']);
    nokta(g, 11, 3, 'G'); nokta(g, 13, 2, 'g'); nokta(g, 9, 2, 'G');
  }),
  shop: simge((g) => {
    top(g, 7, 10, 5, 4, ['k', 'T', 'H']); kutu(g, 5, 5, 5, 2, 'T'); kutu(g, 4, 4, 7, 1, 'k');
    top(g, 12, 11, 2, 2, ['g', 'G', 'h']);
  }),
  kitchen: simge((g) => {
    top(g, 8, 10, 6, 4, ['i', 'I', 'j']);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) g[y][x] = '.';
    kutu(g, 1, 8, 14, 1, 'j'); kutu(g, 0, 9, 2, 1, 'j'); kutu(g, 14, 9, 2, 1, 'j');
    bas(g, 5, 2, ['.3...3', '3...3.', '.3...3', '3...3.']);
  }),
  inn: simge((g) => {
    kutu(g, 4, 5, 7, 9, 'A'); kutu(g, 9, 5, 2, 9, 'w'); kutu(g, 4, 7, 7, 1, 'w'); kutu(g, 4, 11, 7, 1, 'w');
    kutu(g, 3, 3, 9, 2, '2'); nokta(g, 5, 2, '2'); nokta(g, 8, 2, '1');
    kutu(g, 11, 7, 3, 1, 'w'); kutu(g, 13, 8, 1, 3, 'w'); kutu(g, 11, 10, 3, 1, 'w');
  }),
  seed: simge((g) => {
    top(g, 8, 10, 5, 4, ['e', 'E', 'f']); kutu(g, 6, 5, 5, 2, 'E');
    cizgi(g, 8, 5, 8, 2, 'd'); bas(g, 9, 1, ['LL', 'L.']); bas(g, 5, 2, ['LL', '.L']);
  }),
  butcher: simge((g) => {
    top(g, 7, 9, 5, 4, ['5', '6', '7']); top(g, 6, 9, 2, 2, ['2', '2', 'V']);
    cizgi(g, 11, 5, 14, 2, '2'); nokta(g, 14, 1, '1');
  }),
  door: simge((g) => {
    kutu(g, 4, 4, 8, 11, 'w'); kutu(g, 5, 3, 6, 1, 'w');
    for (const x of [6, 9]) kutu(g, x, 4, 1, 11, 'W');
    kutu(g, 4, 4, 1, 11, 'A'); nokta(g, 10, 9, 'G');
  }),
  gate: simge((g) => {
    kutu(g, 2, 3, 2, 12, 'W'); kutu(g, 12, 3, 2, 12, 'W'); kutu(g, 2, 3, 12, 2, 'w');
    for (const y of [7, 11]) kutu(g, 4, y, 8, 1, 'A');
    cizgi(g, 4, 11, 11, 7, 'A');
  }),
  coach: simge((g) => {
    top(g, 8, 8, 6, 6, ['A', 'w', 'W']);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (x - 8) ** 2 + (y - 8) ** 2;
      if (g[y][x] !== '.' && d < 20 && !(x === 8 || y === 8 || x - 8 === y - 8 || x - 8 === 8 - y)) g[y][x] = '.';
    }
    top(g, 8, 8, 1, 1, ['g', 'G', 'h']);
  }),
  market: simge((g) => {
    for (let x = 1; x <= 14; x++) kutu(g, x, 3, 1, 3, x % 4 < 2 ? 'Z' : '2');
    kutu(g, 1, 6, 14, 1, 'z');
    kutu(g, 2, 7, 1, 7, 'W'); kutu(g, 13, 7, 1, 7, 'W');
    kutu(g, 2, 10, 12, 4, 'A'); kutu(g, 2, 10, 12, 1, 'a');
    top(g, 6, 9, 1, 1, ['5', '6', '7']); top(g, 10, 9, 1, 1, ['l', 'L', 'd']);
  }),
  rental: simge((g) => {
    top(g, 5, 6, 3, 3, ['g', 'G', 'h']); g[6][5] = '.'; g[5][5] = '.';
    kutu(g, 8, 6, 6, 2, 'G'); kutu(g, 8, 7, 6, 1, 'h');
    kutu(g, 11, 8, 1, 3, 'G'); kutu(g, 13, 8, 1, 2, 'G');
  }),
  plot: simge((g) => {
    kutu(g, 2, 8, 12, 6, 'E');
    for (const y of [9, 11, 13]) kutu(g, 2, y, 12, 1, 'f');
    for (const x of [1, 5, 10, 14]) kutu(g, x, 4, 1, 6, 'A');
    kutu(g, 1, 5, 14, 1, 'w');
    nokta(g, 4, 8, 'L'); nokta(g, 8, 10, 'L'); nokta(g, 11, 8, 'L');
  }),
  well: simge((g) => {
    bas(g, 2, 1, ['....BB....', '..BBBBBB..', 'BBBBBBBBBB']);
    kutu(g, 3, 4, 1, 5, 'w'); kutu(g, 10, 4, 1, 5, 'w');
    cizgi(g, 7, 4, 7, 7, '2');
    kutu(g, 2, 9, 10, 5, 'R'); kutu(g, 2, 9, 10, 1, 'r'); kutu(g, 3, 11, 8, 1, 'q');
  }),
  craft: simge((g) => {
    cizgi(g, 3, 13, 11, 5, 'A'); cizgi(g, 4, 13, 12, 5, 'w');
    kutu(g, 9, 1, 6, 3, 'I'); kutu(g, 9, 3, 6, 1, 'j');
    cizgi(g, 2, 3, 12, 13, 'i'); cizgi(g, 3, 3, 13, 13, 'I');
  }),
  board: simge((g) => {
    kutu(g, 2, 2, 12, 9, 'w'); kutu(g, 2, 2, 12, 1, 'A');
    kutu(g, 3, 11, 2, 4, 'W'); kutu(g, 11, 11, 2, 4, 'W');
    kutu(g, 4, 4, 3, 4, '2'); kutu(g, 9, 3, 3, 3, '2'); kutu(g, 8, 7, 4, 3, '2');
    nokta(g, 5, 4, '6'); nokta(g, 10, 3, '6');
  }),
  // Magara: engebeli gri kayada koyu agiz
  cave: simge((g) => {
    bas(g, 1, 1, [
      '....rrr.......',
      '...rrRRr..rr..',
      '..rrRRRRrrRRq.',
      '..rRRRRRRRRRq.',
      '.rrRRR444RRqqq',
      '.rRRq44444RRqq',
      'rrRq4444444Rqq',
      'rRRq4444444Rqq',
      'rRR44444444qRq',
      'RRR444444444Rq',
      'RRq444444444qq',
      'rRR44444444rRq',
      'RqqNNNNNNNNRqq',
    ]);
  }),
};

/* --- E ROZETI --------------------------------------------------------------- */
const E_HARFI = ['44444', '4....', '4444.', '4....', '44444'];
/** Tepeden hafif bakilan tus, 13 en, alt satira oturur. ust: dis cizginin ilk satiri (kalkik tusta yan yuz uzar). */
const tus = (ust, [isik, yuz, yan, dip]) => bitir(konturla(sonra(bos(), (g) => {
  kutu(g, 2, ust + 1, 11, 13 - ust, yan); kutu(g, 2, 14, 11, 1, dip);
  kutu(g, 2, ust + 1, 11, 8, yuz); kutu(g, 3, ust + 9, 9, 1, yuz);   // ust yuz, alt koseleri yuvarlak
  kutu(g, 2, ust + 1, 11, 1, isik); kutu(g, 2, ust + 1, 1, 8, isik);
  bas(g, 5, ust + 3, E_HARFI);
})));
/** Belirme: 0 yassi ve harfsiz, 1 yukari sicrar, 2 yerine oturur (duran kare). */
const rozet = (renk) => [
  bitir(konturla(sonra(bos(), (g) => renk.slice(0, 3).forEach((c, i) => kutu(g, 4, 12 + i, 7, 1, c))))),
  tus(1, renk),
  tus(3, renk),
];
export const ROZET = {
  acik: rozet(['1', '2', 'E', 'f']),
  soluk: rozet(['3', 'm', 'n', 'N']),   // E'ye basmak ise yaramayacaksa
};

/* --- YOLCULUK CIZGILERI (64x40) -------------------------------------------- */
function at(g, x0) {
  top(g, x0 + 10, 22, 9, 5, ['k', 'T', 'H']);
  for (const x of [x0 + 4, x0 + 7, x0 + 13, x0 + 16]) kutu(g, x, 25, 2, 9, 'H');
  kutu(g, x0 + 16, 14, 4, 9, 'T'); kutu(g, x0 + 16, 14, 1, 9, 'k');
  top(g, x0 + 21, 13, 3, 2, ['k', 'T', 'H']);
  nokta(g, x0 + 23, 13, 'K'); nokta(g, x0 + 18, 10, 'T');
  cizgi(g, x0 + 15, 14, x0 + 15, 22, 'X');
  cizgi(g, x0 + 1, 20, x0 - 2, 28, 'X');
}
function tekerlek(g, cx, cy, r) {
  top(g, cx, cy, r, r, ['W', 'W', 'X']);
  for (let y = -r + 2; y <= r - 2; y++) for (let x = -r + 2; x <= r - 2; x++) if (x * x + y * y <= (r - 2) ** 2) nokta(g, cx + x, cy + y, '.');
  cizgi(g, cx - r + 1, cy, cx + r - 1, cy, 'w'); cizgi(g, cx, cy - r + 1, cx, cy + r - 1, 'w');
  nokta(g, cx, cy, 'G');
}
function zemin(g) {
  kutu(g, 0, 34, 64, 6, 'L'); kutu(g, 0, 34, 64, 1, 'd');
  for (let x = 2; x < 64; x += 7) nokta(g, x, 36, 'l');
}
export const CIZGI = {
  // Sehir ici: tek atli hafif araba
  line_cart: bitir(sonra(konturla(sonra(bos(64, 40), (g) => {
    kutu(g, 4, 18, 22, 8, 'A'); for (let x = 7; x < 26; x += 5) kutu(g, x, 18, 1, 8, 'w');
    kutu(g, 4, 18, 22, 1, 'a');
    tekerlek(g, 14, 28, 6);
    cizgi(g, 26, 22, 34, 22, 'w');
    at(g, 32);
  })), zemin)),
  // Sehirler arasi: ortulu karavan
  line_caravan: bitir(sonra(konturla(sonra(bos(64, 40), (g) => {
    top(g, 16, 20, 13, 11, ['2', '2', 'V']);
    for (let y = 20; y < 40; y++) for (let x = 0; x < 40; x++) if (y > 19) g[y][x] = '.';
    for (const x of [8, 16, 24]) cizgi(g, x, 10, x, 19, 'V');
    kutu(g, 3, 20, 26, 7, 'w'); kutu(g, 3, 20, 26, 1, 'A');
    tekerlek(g, 9, 29, 5); tekerlek(g, 23, 29, 5);
    nokta(g, 2, 18, 'g'); nokta(g, 2, 19, 'G');
    cizgi(g, 29, 22, 35, 22, 'w');
    at(g, 33);
  })), zemin)),
};
