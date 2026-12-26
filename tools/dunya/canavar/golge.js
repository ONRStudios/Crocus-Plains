/**
 * tools/dunya/canavar/golge.js
 * ---------------------------------------------------------------------------
 * GECE GOLGESI (mob_nightshade) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te. ANAHATI YOK (anahat: false): kenari bulaniktir.
 *
 * Kukuletali karalti: koyu mor govde, sol ust kenarda soluk isik, icinde kapkara yuz boslugu
 * ve capraz PARLAK gozler; kollari sarkar, etegi asagi dogru saydamlasip dagilir, ayagi yok.
 * Iskeletten (iskelet.js, acik kemik, bacakli) uzaktan ayrilsin. Yan bakista yuz ve bir kol
 * saga kayar, kukuleta ucu arkaya bukulur; yukari bakista (sirt) goz yok.
 * Izgaralar yalniz govdedir (12 en); kenar halkasini ve dumani bulanik() ekler.
 * Cizim olcusu (duman dahil): 16x21.
 * Kareler: 0 = 2 duruyor; 1 ve 3'te 1 px yukari suzulur, etek sola / saga savrulur, duman
 * damasi yer degistirir. Golge ayri PNG, yerde kalir.
 * Hucre boyu 23: suzulen karenin ust satiri 1 - hucre siki.
 * ---------------------------------------------------------------------------
 */

/* L kenar isigi, V isikli govde, v ana govde, k yuz boslugu, u dagilan etek (yari saydam),
 * s kenar halkasi, d duman damasi (yari saydam), Y goz, O goz koru, x sonmus goz (les). */
const palet = {
  L: '#7468b8', V: '#4a3f80', v: '#31295c', k: '#140f24',
  u: [49, 41, 92, 180], s: [38, 30, 70, 150], d: [38, 30, 70, 75],
  Y: '#fff3b8', O: '#ff9d3f', x: '#8a5a62',
};

/**
 * Bulanik kenar: govdenin cevresine 1 px yari saydam halka (s), onun disina bir piksel
 * atlayarak duman (d). faz (0/1) damanin hangi yarisi dolu; sonuc her yandan 2 px genis.
 */
function bulanik(govde, faz) {
  const en = govde[0].length + 4, bos = '.'.repeat(en);
  const t = [bos, bos, ...govde.map((s) => `..${s}..`), bos, bos].map((s) => [...s]);
  const sur = (harf, kaynak, kosul) => {
    const yer = [];
    t.forEach((satir, y) => satir.forEach((h, x) => {
      if (h === '.' && kosul(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => kaynak(t[y + b]?.[x + a] ?? '.'))) yer.push([x, y]);
    }));
    for (const [x, y] of yer) t[y][x] = harf;
  };
  sur('s', (h) => h !== '.', () => true);
  sur('d', (h) => h === 's', (x, y) => (x + y) % 2 === faz);
  return t.map((s) => s.join(''));
}

/* ASAGI (yuz bize): sivri kukuleta, yuz boslugunun iki yaninda capraz gozler, sarkan kollar. */
const ON = [
  '.....LV.....',
  '....LVVv....',
  '...LVVVvv...',
  '...LVkkvv...',
  '..LVkkkkvv..',
  '..LYkkkkYv..',
  '..LOYkkYOv..',
  '..LVkkkkvv..',
  '.LVVVkkvvvv.',
  'LVVVVvvvvvvv',
  'LVkVVvvvvkvv',
];
/* Etek ve kol uclari: duran, sola savrulan, saga savrulan. */
const ON_ETEK = [
  ['LV.LVvvvv.vv', 'LV.VVvvvv.vv', 'V.VVVuvvuv.v', '..VuuVuuuu..', '..u.uu.u.u..', '....u....u..'],
  ['LV.LVvvvv.vv', 'LV.VVvvvv.vv', '.VVVuvvuvv.v', '.VVuuVuuu...', '.u.uu.u.u...', '.u...u......'],
  ['LV.LVvvvv.vv', 'LV.VVvvvv.vv', 'V..VVuvvuvv.', '...VuuVuuuu.', '...u.uu.u.u.', '......u...u.'],
];
/* YAN (saga bakar; sol bunun aynasi): kukuleta ucu geride, yuz ve uzanan kol onde. */
const YAN = [
  '.LV.........',
  '.LVVv.......',
  '..LVVVvv....',
  '..LVVVkkvv..',
  '..LVVkkkkv..',
  '..LVYkkkkY..',
  '..LVOYkkYO..',
  '..LVVkkkkv..',
  '.LVVVVkkvv..',
  '.LVVVVvvvv..',
  'LVVVVvvvvvv.',
];
const YAN_ETEK = [
  ['LVVVkVvvvvvv', 'LVVVvLVv..vv', 'VVVVuvvu..v.', 'VVuVuuuu....', 'uu.uu.uu....', 'u...u..u....'],
  ['LVVVkVvvvvvv', 'LVVVvLVv..vv', 'VVVuvvuu...v', 'VuVuuuu.....', 'u.uu.uu.....', '...u..u.....'],
  ['LVVVkVvvvvv.', '.LVVvLVvv.vv', '.VVVuvvuu.v.', '.VuVuuuuu...', '.uu.uu.uu...', '..u...u..u..'],
];
/** Sirt: ayni bicim, gozler ve yuz boslugu govde rengine doner. */
const yuzsuz = (govde) => govde.map((s) => s.replace(/[YOk]/g, 'v'));
/** Dort kare: duran, 1 px yukarida etek sola, duran, 1 px yukarida etek saga. */
const kareler = (govde, etek) => {
  const [duran, sola, saga] = etek.map((e, i) => bulanik([...govde, ...e], i % 2));
  const bos = '.'.repeat(duran[0].length);
  return [[bos, ...duran], [...sola, bos], [bos, ...duran], [...saga, bos]];
};

export const geceGolgesi = {
  ad: 'nightshade',
  hucre: { en: 20, boy: 23 },
  palet,
  anahat: false,
  belge: [
    'gece golgesi (yalniz gece): kukuletali koyu mor karalti, kara yuz boslugunda parlak goz;',
    '  ANAHATSIZ, kenari yari saydam halka ve duman damasi; etek asagida saydamlasir;',
    '  yukari bakista (sirt) goz yok',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3\'te 1 px yukari suzulur, etek sola / saga',
    '  savrulur - golge yerde kalir',
    'les: yere yayilmis dagilan duman, gozler sonmus',
  ],
  gorunus: {
    asagi: kareler(ON, ON_ETEK),
    yan: kareler(YAN, YAN_ETEK),
    yukari: kareler(yuzsuz(ON), ON_ETEK),
  },
  // LES: yere yayilmis duman, sonmus goz cizgileri (xx)
  olu: bulanik([
    '...L...v.......',
    '..LVVvvvv..v...',
    '.LVVVvvvvvvvvv.',
    'VVkxxkkkkxxkvvv',
  ], 1),
  golge: { en: 12, boy: 3 },
};
