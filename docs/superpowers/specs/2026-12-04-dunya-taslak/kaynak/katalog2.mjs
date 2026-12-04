// 2. tur katalogu: yeni cizimler cim uzerinde (butun kareler yan yana)
import { Tuval } from './firca.mjs';
import { kaydet } from './onizle.mjs';
import { cim, suDoku } from './arazi.mjs';
import * as M from './nesne2.mjs';
const parca = [
  ['kaya b', M.kaya('b')], ['kaya o', M.kaya('o')], ['kaya k', M.kaya('k')], ['cakil', M.cakil(1)], ['cakil2', M.cakil(2)], ['cakil3', M.cakil(3)],
  ['hus', M.hus(1)], ['sogut', M.sogut(1)], ['devrik', M.devrikKutuk()], ['kutuk', M.kutuk()],
  ['kuyu', M.kuyu()], ['posta', M.posta()], ['fici', M.fici()], ['odun', M.odun()], ['camasir', M.camasir()],
  ['saksi', M.saksi()], ['saksi2', M.saksi(['#8f6fc9', '#b9a0ec'])], ['bank', M.bank()], ['tabela', M.tabela()], ['fener', M.fener()],
  ['uzun ot', M.uzunOt(1)], ['karahindiba', M.karahindiba(true)], ['karahindiba s', M.karahindiba(false)], ['tohum', M.tohum()],
  ['serce', M.serce()], ['kurbaga', M.kurbaga()], ['kus golge', M.kusGolge()],
];
const suda = [['basamak', M.basamak()], ['ordek', M.ordek()], ['yavru', M.yavru()], ['balik', M.balik()], ['yusufcuk', M.yusufcuk()], ['akinti', M.akinti()], ['kopru arka', M.kopruArka()], ['kopru on', M.kopruOn()]];
const W = 420; let x = 4, y = 4, sH = 0; const yer = [];
const dizi = (liste, su) => { for (const [, t] of liste) { if (x + t.w + 4 > W) { x = 4; y += sH + 6; sH = 0; } yer.push([t, x, y, su]); x += t.w + 6; sH = Math.max(sH, t.h); } };
dizi(parca, false); x = 4; y += sH + 10; sH = 0; const suY = y; dizi(suda, true);
const H = y + sH + 4, k = new Tuval(W, H), c = cim(0);
for (let yy = 0; yy < H; yy += 16) for (let xx = 0; xx < W; xx += 16) k.bas(yy + 16 > suY - 4 ? suDoku[0] : c, xx, yy);
yer.forEach(([t, a, b]) => k.bas(t, a, b));
kaydet(k, process.argv[2], 3);
console.log('ok', W, H);
