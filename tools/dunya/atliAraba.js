// Atli araba (station_coach): durakta bekleyen kosulu at ve iki tekerli yolcu arabasi, saga bakar.
import { Tuval } from './firca.js';
import { INK, golge } from './nesne.js';
import { KERESTE, kutu } from './yer/ortak.js';
import { parca, ALTIN } from './kaynak.js';

const AT = {
  A: '#b9783f', b: '#94572f', B: '#703d26', D: '#4e2b22', m: '#2f2026', M: '#584038',
  w: '#f4e8d6', W: '#cdb9a6', s: '#c79a7c', S: '#a97a60', e: INK, h: '#3b2f33',
};
const GOVDE = [
  '..........................A.A.......',
  '.........................mAMAm......',
  '........................mMAbbAb.....',
  '.......................mMAbbbbwb....',
  '......................mMAAbebbwwb...',
  '......................mMAbbebbbwwb..',
  '.....................mMAAbbbbbbbwws.',
  '.....................mMAbbbBBbbbsss.',
  '....................mMAAbbbB.BbbsSs.',
  '....................mMAbbbbB..BSSS..',
  '...................mMAAbbbbB........',
  '......AAAA...AAAAAmMAAbbbbbB........',
  '....AAAAAAAAAAAAAAMAAbbbbbbB........',
  '..mAAAAAbbAAAAAAbbbAbbbbbbbB........',
  '.mMAbbbbbbbbbbbbbbbbAbbbbbbB........',
  '.mMbbbbbbbbbbbbbbbbbbAbbbbbB........',
  'mMmbbbbbbBbbbbbbbbbBbbbbbbBB........',
  'mMmbbbbbbBbbbbbbbbBbbbbbbBB.........',
  'mMmBbbbbbBBBbbbbBBBbbbbbBB..........',
  'mM.BBbbbBBBBBBBBBBBBbbbbB...........',
  'mm..BbbBDDD......DDDBbbB............',
  '.m..BbbBDD........DD.bbB............',
  '....BbB.DD........DD.bbB............',
  '.....bB..DD.......DD.bbB............',
  '.....bbB.DD.......DD.bbB............',
  '.....wwW.DD.......DD.wwW............',
  '.....wwW.hh.......hh.wwW............',
  '.....hhh.hh.......hh.hhh............',
];
const BAVUL = ['#3a2018', '#5a3324', '#8a5434', '#a86c44', '#c98f60'];
const KAYIS = ['#3b2622', '#5c3b2e', '#805642'];
const MOR = ['#3a2036', '#52304c', '#6c4264', '#88587e', '#a8789c'];

/** Parmakli teker: kontur yalniz cemberin disinda, parmak aralari bos kalir (arkasi gorunur). */
function teker(b, cx, cy, r, P) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), isik = dx + dy < 0;
    if (d > r + 1) continue;
    if (d > r) b.koy(x, y, INK);
    else if (d > r - 1.1) b.koy(x, y, P[isik ? 5 : 3]);
    else if (d > r - 2.1) b.koy(x, y, P[isik ? 3 : 2]);
    else if (d < 2.3) b.koy(x, y, d < 1.1 ? ALTIN[1] : P[isik ? 5 : 2]);
    else if (Math.min(Math.abs(dx), Math.abs(dy), Math.abs(dx - dy) * 0.707, Math.abs(dx + dy) * 0.707) < 0.72) b.koy(x, y, P[isik ? 4 : 3]);
  }
}

export function atliAraba() {
  const W = 80, H = 38, r = new Tuval(W, H), t = new Tuval(W, H), z = H - 3;   // z: tekerin ve toynagin son satiri
  golge(t, 20, H - 2.2, 17, 1.9, 85); golge(t, 55, H - 2.2, 17, 1.9, 85);
  const ax = 40, ay = z - GOVDE.length + 1;
  // uzak teker: koyu, yalniz yakin tekerin sagindan gorunen dilimi (parmak aralarini kirletmesin)
  const uzak = new Tuval(W, H);
  teker(uzak, 27, z - 10, 8, [INK, INK, KERESTE[0], KERESTE[1], KERESTE[1], KERESTE[1]]);
  t.bas(uzak, 29, 0, { kaynak: [29, 0, W - 29, H] });
  // kasanin ici: uzak kenar, bavul, dengi, oturak
  parca(t, (b) => { kutu(b, 5, z - 24, 36, z - 14, (x, y) => KERESTE[y === z - 24 ? 3 : 1]); });
  parca(t, (b) => {                                                                        // bavul
    kutu(b, 6, z - 28, 15, z - 19, (x, y) => (x === 8 || x === 13 ? BAVUL[1] : y === z - 28 ? BAVUL[4] : x === 6 ? BAVUL[3] : BAVUL[2]));
    b.koy(10, z - 24, ALTIN[2]); b.koy(11, z - 24, ALTIN[0]);
  });
  parca(t, (b) => { kutu(b, 7, z - 31, 14, z - 30, (x, y) => (x === 9 || x === 12 ? ALTIN[1] : MOR[y === z - 31 ? 4 : 3])); });   // battaniye rulosu
  parca(t, (b) => {                                                                        // oturak: arkalik, minder
    kutu(b, 21, z - 29, 23, z - 19, (x, y) => (x === 23 && y > z - 29 ? MOR[2] : KERESTE[x === 21 ? 5 : 3]));
    kutu(b, 24, z - 24, 33, z - 21, (x, y) => MOR[y === z - 24 ? 4 : y === z - 21 ? 1 : 3]);
  });
  // at, ustunde kosum: hamut, sirt kayisi, dizgin; en onde araba oku
  parca(t, (b) => b.izgara(GOVDE, AT, ax, ay));
  const kayis = (yol, r) => yol.forEach(([x, y], i) => t.koy(ax + x, ay + y, r[i % r.length]));
  kayis([[27, 5], [26, 6], [26, 7], [28, 7], [29, 8]], [KAYIS[1]]);                         // baslik
  t.koy(ax + 28, ay + 8, ALTIN[1]);
  kayis([[25, 8], [24, 9], [23, 9], [22, 10], [21, 10]], [KAYIS[0]]);                       // boyunda dizgin
  t.izgara([                                                                              // hamut (boynun dibinde halka)
    'pP....', 'pPq...', 'kpPq..', '.kpPq.', '.kpPq.', '..kPqk', '..kPqk', '..kPqk', '...kPq', '...kPq',
  ], { p: MOR[4], P: MOR[3], q: MOR[1], k: KAYIS[0] }, ax + 18, ay + 9);
  for (let j = 11; j < 20; j++) { t.koy(ax + 11, ay + j, KAYIS[j < 14 ? 2 : 1]); t.koy(ax + 12, ay + j, KAYIS[0]); }
  kutu(t, ax + 9, ay + 11, ax + 14, ay + 12, (x, y) => MOR[y === ay + 11 ? 4 : 2]);        // sirt yastigi
  [[35, 14], [36, 15], [37, 16], [38, 16], [39, 17], [40, 17], [41, 18], [42, 18], [43, 18], [44, 18]].forEach(([x, y]) => t.koy(x, y, KAYIS[0]));   // dizginin ucu oturakta
  for (let x = 37; x <= ax + 24; x++) {                                                    // araba oku
    const y = z - 11 - (x > ax + 8 ? 1 : 0) - (x > ax + 20 ? 1 : 0);
    if (x === ax + 24) { t.koy(x, y, INK); t.koy(x, y + 1, INK); continue; }
    t.koy(x, y, KERESTE[5]); t.koy(x, y + 1, KERESTE[2]); t.koy(x, y + 2, x < ax + 3 ? INK : AT.D);
    if (x < ax) t.koy(x, y - 1, INK);
  }
  t.koy(ax + 11, z - 12, ALTIN[1]); t.koy(ax + 12, z - 12, ALTIN[0]); t.koy(ax + 22, z - 13, ALTIN[1]);
  // yakin yan: mor boyali levha, ahsap cerceve
  parca(t, (b) => {
    kutu(b, 3, z - 20, 37, z - 10, (x, y) => (y < z - 18 ? KERESTE[y === z - 20 ? 5 : 3] : y > z - 12 ? KERESTE[y === z - 10 ? 1 : 3] : MOR[y === z - 18 ? 1 : x < 12 ? 3 : 2]));
    for (const x of [3, 36]) kutu(b, x, z - 20, x + 1, z - 10, (a) => KERESTE[a === x ? 5 : 3]);
  });
  teker(t, 19.5, z - 7.5, 8.9, KERESTE);
  r.bas(t, 4, 0);                                                          // tekerler ve bacaklar ayagin ortasina; bas sagda tasar
  return r;
}
