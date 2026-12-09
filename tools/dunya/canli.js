/**
 * CANLI DUNYA CIZIMLERI - ordek, serce, kelebek, yaprak, dalgacik, isiklar...
 * Onaylanan taslaktan (docs/superpowers/specs/2026-12-04-dunya-taslak/kaynak/
 * nesne.mjs ve nesne2.mjs) tasindi. Her cizim, butun karelerin yatay seridi olan
 * bir Tuval doner; olculer shared/canliCizim.js tablosuyla eslesmek zorunda
 * (tools/gen-meadow-canli.js yazmadan once denetler).
 */
import { Tuval, hex } from './firca.js';

const INK = '#2a1f24';
const yan = (n, w, h, ciz) => { const t = new Tuval(w * n, h); for (let i = 0; i < n; i++) ciz(t, i * w, i); return t; };
const GOLGE = [22, 32, 24];
// yumusak golge: ic dolu, kenar dama
function golge(t, cx, cy, rx, ry, a = 80, ox = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
    if (d <= 0.55 || (d <= 1 && (x + y) % 2 === 0)) t.koy(ox + x, y, [...GOLGE, a]);
  }
}

const kelebek = (renk) => {
  const R = { a: renk[0], A: renk[1], k: INK };
  return yan(2, 7, 5, (t, ox, k) => t.izgara(k === 0
    ? ['aa...aa', 'aAakaAa', '.aakaa.', '..a.a..', '.......']
    : ['...k...', '..aka..', '..aka..', '...k...', '.......'], R, ox, 0));
};
const yaprak = (renk) => yan(4, 5, 5, (t, ox, k) => t.izgara([
  ['.ll..', 'lLll.', '.lLl.', '..l..', '.....'],
  ['.....', '.lll.', 'lLLl.', '.ll..', '.....'],
  ['..l..', '.lLl.', '.lLll', '..ll.', '.....'],
  ['.....', '..ll.', '.lLLl', '.lll.', '.....'],
][k], { l: renk[0], L: renk[1] }, ox, 0));
const isilti = () => yan(4, 5, 5, (t, ox, k) => t.izgara([
  ['.....', '.....', '..w..', '.....', '.....'],
  ['.....', '..w..', '.wWw.', '..w..', '.....'],
  ['..w..', '..W..', 'wWWWw', '..W..', '..w..'],
  ['.....', '..w..', '.w.w.', '..w..', '.....'],
][k], { w: '#bfe8f6', W: '#ffffff' }, ox, 0));
// su yuzeyi dalgacigi: kisa cizgi dogar, ortada tepe olur, ikiye ayrilip soner (5 kare)
const dalgacik = ([a, b]) => {
  const c = [...hex(a).slice(0, 3), 130];
  return yan(5, 10, 2, (t, ox, k) => t.izgara([
    ['..........', '....aa....'],
    ['..........', '...abba...'],
    ['....bb....', '..aa..aa..'],
    ['..........', '.aa....aa.'],
    ['..........', 'c........c'],
  ][k], { a, b, c }, ox, 0));
};
const ates = () => yan(2, 5, 5, (t, ox, k) => t.izgara(k === 0
  ? ['.....', '..a..', '.aWa.', '..a..', '.....']
  : ['..a..', '.aAa.', 'aAWAa', '.aAa.', '..a..'], { a: [232, 255, 138, 70], A: [232, 255, 138, 150], W: '#fbffd2' }, ox, 0));
// YENI: ates isigi - merkezden kenara azalan sicak nokta, kenar halkasi dithered
const atesIsik = () => {
  const W = 13, H = 13, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2));
    const a = r < 0.3 ? 215 : r < 0.55 ? 150 : r < 0.75 ? 80 : r < 0.9 ? ((x + y) % 2 ? 45 : 0) : r < 1 ? ((x + y) % 4 === 0 ? 24 : 0) : 0;
    if (a) t.koy(x, y, [255, 233, 168, a]);
  }
  return t;
};
// pencere parlamasi: noktali (dither) yumusak hale
const pencereIsik = () => {
  const W = 28, H = 20, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x + 0.5 - W / 2) / (W / 2), dy = (y + 0.5 - H / 2) / (H / 2), r = Math.sqrt(dx * dx + dy * dy);
    const a = r < 0.45 ? 110 : r < 0.75 ? ((x + y) % 2 ? 70 : 30) : r < 1 ? ((x + y) % 4 === 0 ? 40 : 0) : 0;
    if (a) t.koy(x, y, [255, 196, 104, a]);
  }
  return t;
};
const fenerIsik = () => {
  const W = 48, H = 40, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2));
    const a = r < 0.28 ? 120 : r < 0.55 ? ((x + y) % 2 ? 80 : 42) : r < 0.8 ? ((x + y) % 2 ? 42 : 0) : r < 1 ? ((x + y) % 4 === 0 ? 30 : 0) : 0;
    if (a) t.koy(x, y, [255, 190, 100, a]);
  }
  return t;
};
const zeminIsik = () => {
  const W = 44, H = 16, t = new Tuval(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2));
    const a = r < 0.5 ? 58 : r < 0.8 ? ((x + y) % 2 ? 40 : 0) : r < 1 ? ((x + y) % 4 === 0 ? 26 : 0) : 0;
    if (a) t.koy(x, y, [255, 196, 110, a]);
  }
  return t;
};
const duman = () => yan(3, 9, 9, (t, ox, k) => {
  const r = [2.2, 3.2, 4.2][k];
  t.elips(ox + 4.5, 4.5, r, r, [226, 222, 230, 200]); t.elips(ox + 3.8, 3.8, r * 0.55, r * 0.55, [246, 244, 250, 210]);
});
// bulut golgesi: soluk, dither'li
const bulut = () => {
  const W = 140, H = 64, t = new Tuval(W, H);
  const lekeler = [[50, 34, 38, 20], [86, 30, 34, 18], [70, 22, 30, 14], [104, 38, 26, 14]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let ic = 0; lekeler.forEach(([cx, cy, rx, ry]) => { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; ic = Math.max(ic, 1 - (dx * dx + dy * dy)); });
    if (ic <= 0) continue;
    const a = ic > 0.35 ? 1 : ic > 0.15 ? ((x + y) % 2 ? 1 : 0) : ((x + 2 * y) % 4 === 0 ? 1 : 0);
    if (a) t.koy(x, y, [18, 40, 34, 46]);
  }
  return t;
};
const tohum = () => yan(2, 5, 5, (t, ox, k) => t.izgara(k ? ['.....', '.w.w.', '..W..', '..s..', '.....'] : ['.....', '..w..', '.wWw.', '..s..', '.....'],
  { w: [255, 255, 255, 170], W: '#ffffff', s: [200, 192, 168, 210] }, ox, 0));

const SU_HALKA = [[154, 213, 239, 200], [220, 244, 251, 170]];
const ordek = () => {
  const R = { g: '#2f6b45', G: '#4c9a5f', e: INK, y: '#f0b43c', Y: '#c98a2a', w: '#f4f1e8', c: '#8a5236', C: '#a8683f', b: '#bdb4a2', B: '#d8d0bf', d: '#8c8475', D: '#6e675b', t: '#3b3a45', T: '#f4f1e8' };
  const govde = [
    '................',
    '...gg...........',
    '..gGGg..........',
    'yygegg..........',
    '.Yggg...........',
    '...ww...bbb.....',
    '..CccbBBBBBbbTt.',
    '..ccbBBBBbbbbtt.',
    '..ccbbdddDDbbt..',
    '...cbbbbbbbbb...',
  ];
  return yan(2, 16, 12, (t, ox, k) => {
    const b = new Tuval(16, 12);
    b.izgara(govde, R, 0, k);
    b.kontur('#2a2630');
    t.bas(b, ox, 0);
    const halka = k ? '.a.aa.a.aa.a.a..' : '..a.aa.a.aa.a...';
    [...halka].forEach((h, x) => { if (h === 'a') t.koy(ox + x, 11, SU_HALKA[(x + k) % 2]); });
  });
};
const yavru = () => {
  const R = { y: '#e8c45a', Y: '#f6dc86', k: '#b78d3a', e: INK, o: '#e8913a' };
  const g = ['..yy.....', '.yYey....', 'oyyy.....', '..yYYYy..', '.yYYYyyk.', '..kkkkk..'];
  return yan(2, 9, 8, (t, ox, k) => {
    const b = new Tuval(9, 8);
    b.izgara(g, R, 0, k);
    b.kontur('#4a3424');
    t.bas(b, ox, 0);
    const halka = k ? '.a.a.a.a.' : 'a.a.a.a..';
    [...halka].forEach((h, x) => { if (h === 'a') t.koy(ox + x, 7, SU_HALKA[0]); });
  });
};
const balik = () => {
  const s = [18, 50, 82, 105];
  return yan(2, 11, 5, (t, ox, k) => t.izgara(k
    ? ['..ssss.....', '.sssssss..s', 'sssssssss..', '.sssssss..s', '..ssss.....']
    : ['..ssss.....', '.sssssss.s.', 'ssssssssss.', '.sssssss.s.', '..ssss.....'], { s }, ox, 0));
};
const yusufcuk = () => {
  const R = { h: '#2a6e9a', b: '#3aa0c8', B: '#5fc4e0', w: [225, 240, 255, 150], W: [240, 250, 255, 190] };
  return yan(2, 11, 5, (t, ox, k) => t.izgara(k
    ? ['...........', '..WWw.WWw..', '.hbBbBbBbbb', '..WWw.WWw..', '...........']
    : ['...ww.ww...', '...Ww.Ww...', '.hbBbBbBbbb', '...Ww.Ww...', '...ww.ww...'], R, ox, 0));
};
const kurbaga = () => {
  const R = { g: '#5aa848', G: '#7cc45e', W: '#f4f1e8', p: INK, L: '#bfe08a', d: '#3f7a3c' };
  const K = [
    ['..WW.WW..', '.gWpgWpg.', '.ggggggg.', 'gGgggggGg', '.gLLLLLg.', 'dd.ggg.dd', '.........'],
    ['..WW.WW..', '.gWpgWpg.', '.ggggggg.', 'gGgggggGg', '.gLLLLLg.', 'dd.LLL.dd', '...LLL...'],
    ['..WW.WW..', '.gWpgWpg.', '.ggggggg.', '.GgggggG.', '..gLLLg..', '.g.ggg.g.', 'd.......d'],
  ];
  return yan(3, 9, 7, (t, ox, k) => { const b = new Tuval(9, 7); b.izgara(K[k], R, 0, 0); b.kontur('#24502c'); t.bas(b, ox, 0); });
};
const serce = () => {
  const R = { H: '#6b4530', e: INK, k: '#3a2a20', c: '#efe4cc', b: '#9a6c47', d: '#5a3a27', t: '#4a3424', B: '#e6d3b0', l: '#4a3424', w: '#8a5d3d' };
  const K = [
    ['.........', '..HH.....', '.kHeH....', '..cHbbbb.', '..BBbbddt', '...BBbdt.', '....l.l..', '.........'],
    ['.........', '.........', '....bbbb.', '..HHbbddt', '.kHeHbdt.', '..cBBb...', '....l.l..', '.........'],
    ['...ww....', '...www...', '..HHwwb..', '.kHebbbbt', '..cBBbdt.', '.........', '.........', '.........'],
    ['.........', '.........', '..HH.....', '.kHebbbbt', '..cBBbdt.', '...www...', '...ww....', '.........'],
  ];
  return yan(4, 9, 8, (t, ox, k) => t.izgara(K[k], R, ox, 0));
};
const kusGolge = () => { const t = new Tuval(7, 3); golge(t, 3.5, 1.5, 3, 1.2, 70); return t; };
// akinti cizgisi (dere boyunca akar; 4 kare dogar-uzar-kopar)
const akinti = () => {
  const R = { a: [154, 213, 239, 200], b: '#dcf4fb' };
  return yan(4, 3, 7, (t, ox, k) => t.izgara([
    ['...', '...', '.a.', '.a.', '...', '...', '...'],
    ['...', '.a.', '.b.', '.a.', '.a.', '...', '...'],
    ['.a.', '.b.', '.b.', '.a.', '...', '.a.', '...'],
    ['...', '.a.', '...', '...', '.a.', '...', '.a.'],
  ][k], R, ox, 0));
};
// yol tozundan acik, ust kenari aydinlik kucuk bulut: kabarir, sonra dagilir
const toz = () => {
  const R = { a: [226, 204, 164, 235], b: [248, 238, 214, 230], c: [226, 204, 164, 160], o: [196, 168, 124, 200] };
  return yan(3, 11, 8, (t, ox, k) => t.izgara([
    ['...........', '...........', '...........', '....bb.....', '...abba....', '...aaaa....', '....oo.....', '...........'],
    ['...........', '...bb.bb...', '..abbaabba.', '..aabbbbaa.', '..aaaaaaao.', '...oaaaoo..', '....o.o....', '...........'],
    ['..c.....c..', '...........', '.c..cc...c.', '....c..c...', '..c.....c..', '.....c.....', '...........', '...........'],
  ][k], R, ox, 0));
};
// kuma basilmis cukur: koyu ic, altta itilen acik kum dudagi. kare 0 dikey yuruyus, kare 1 yatay
const ayakIzi = () => {
  const R = { a: [176, 142, 94, 200], b: [138, 104, 64, 225], l: [250, 240, 208, 215] };
  return yan(2, 4, 4, (t, ox, k) => t.izgara(k ? ['....', '.aa.', 'abba', '.ll.'] : ['.a..', 'aba.', 'aba.', '.l..'], R, ox, 0));
};
const otParca = () => yan(2, 3, 3, (t, ox, k) => t.izgara(k ? ['...', '.g.', 'G..'] : ['.g.', 'G.g', '...'], { g: '#84c460', G: '#5a9a48' }, ox, 0));

export const CANLI_CIZIMLERI = {
  dalga_sig: () => dalgacik(['#9ad5ef', '#dcf4fb']),
  dalga_derin: () => dalgacik(['#66b2dc', '#9ad5ef']),
  isilti, akinti, balik, ordek, yavru, kurbaga, serce,
  kus_golge: kusGolge,
  kelebek_t: () => kelebek(['#f2a541', '#ffd166']),
  kelebek_m: () => kelebek(['#b9a0ec', '#ede6ff']),
  kelebek_b: () => kelebek(['#f4f1e8', '#ffffff']),
  yusufcuk,
  yaprak_t: () => yaprak(['#d98a3a', '#f2b45a']),
  yaprak_y: () => yaprak(['#5f9c48', '#8cc95f']),
  yaprak_h: () => yaprak(['#c9b24a', '#ecd977']),
  tac: () => yaprak(['#e88fb0', '#fbd9e5']),
  tohum, duman, bulut, toz,
  ayak_izi: ayakIzi,
  ot_parca: otParca,
  ates,
  ates_isik: atesIsik,
  pencere_isik: pencereIsik,
  fener_isik: fenerIsik,
  zemin_isik: zeminIsik,
};
