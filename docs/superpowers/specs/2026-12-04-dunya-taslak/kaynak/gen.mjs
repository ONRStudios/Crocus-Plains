// Dunya taslagi - butun PNG'leri ve sahne.json'u uretir (ATILABILIR deneme)
import fs from 'node:fs';
import path from 'node:path';
import { Tuval, hash } from './firca.mjs';
import { kaydet } from './onizle.mjs';
import { GEN, YUK, K, kose, araziCiz, SU_DIZI, DERE } from './sahne.mjs';
import * as N from './nesne.mjs';
import * as M from './nesne2.mjs';
import { PAL } from './arazi.mjs';

const CIKTI = process.argv[2];
fs.mkdirSync(CIKTI, { recursive: true });
const yaz = (ad, t) => kaydet(t, path.join(CIKTI, ad), 1);
const W = GEN * K, H = YUK * K;

// --- zemin (kiyi dalgasi adimlari) ---
let zemin0 = null;
for (let k = 0; k < SU_DIZI.length; k++) { const t = new Tuval(W, H); araziCiz(t, k); yaz(`zemin_${k}.png`, t); if (!k) zemin0 = t; }
// arazi turu izgarasi (2 px): boyanan son rengin paletinden -> p yol, s kum, w su, g cim. Yuruyus efektleri ve su engeli icin
const RENK_TUR = {};
Object.entries(PAL).forEach(([ad, hexr]) => { const t = ad[0] === 'd' ? 'p' : ad[0] === 's' ? 's' : ad[0] === 'w' ? 'w' : null; if (t) RENK_TUR[hexr.toLowerCase()] = t; });
const hexOf = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
let tur = '';
for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) tur += RENK_TUR[hexOf(zemin0.al(x, y))] || 'g';

// --- cizimler ---
const S = {};
const kayit = (ad, t, kare = 1) => { yaz(`${ad}.png`, t); S[ad] = { dosya: `${ad}.png`, w: t.w / kare, h: t.h, kare }; };
kayit('agac_mese', N.agac('mese', 1), 3); kayit('agac_mese2', N.agac('mese', 2), 3); kayit('agac_pembe', N.agac('pembe', 3), 3);
kayit('cam', N.cam(1), 3); kayit('hus', M.hus(1), 3); kayit('hus2', M.hus(4), 3); kayit('sogut', M.sogut(1), 3);
kayit('kulube', N.kulube()); kayit('koylu', N.karakter(N.KOYLU), 4); kayit('gezgin', N.karakter(N.GEZGIN), 4);
kayit('ot', N.ot(), 3); kayit('cigdem', N.cigdem(), 3); kayit('safran', N.safran(), 3); kayit('papatya', N.papatya(), 3); kayit('saz', N.saz(), 3);
kayit('uzun_ot', M.uzunOt(1), 3); kayit('uzun_ot2', M.uzunOt(7), 3); kayit('karahindiba', M.karahindiba(true), 3); kayit('karahindiba_s', M.karahindiba(false), 3);
kayit('nilufer', N.nilufer()); kayit('mantar', N.mantar()); kayit('cit', N.cit()); kayit('cali', N.cali(true)); kayit('cali_bos', N.cali(false));
kayit('kaya_b', M.kaya('b')); kayit('kaya_o', M.kaya('o')); kayit('kaya_k', M.kaya('k'));
kayit('cakil1', M.cakil(1)); kayit('cakil2', M.cakil(2)); kayit('cakil3', M.cakil(3)); kayit('basamak', M.basamak(), 2);
kayit('devrik', M.devrikKutuk()); kayit('kutuk', M.kutuk());
kayit('kuyu', M.kuyu()); kayit('posta', M.posta()); kayit('fici', M.fici()); kayit('odun', M.odun()); kayit('camasir', M.camasir(), 3);
kayit('saksi_k', M.saksi()); kayit('saksi_m', M.saksi(['#8f6fc9', '#b9a0ec'])); kayit('bank', M.bank()); kayit('tabela', M.tabela()); kayit('fener', M.fener());
kayit('kopru_arka', M.kopruArka()); kayit('kopru_on', M.kopruOn());
kayit('kelebek_t', N.kelebek(['#f2a541', '#ffd166']), 2); kayit('kelebek_m', N.kelebek(['#b9a0ec', '#ede6ff']), 2); kayit('kelebek_b', N.kelebek(['#f4f1e8', '#ffffff']), 2);
kayit('yaprak_t', N.yaprak(['#d98a3a', '#f2b45a']), 4); kayit('yaprak_y', N.yaprak(['#5f9c48', '#8cc95f']), 4); kayit('yaprak_h', N.yaprak(['#c9b24a', '#ecd977']), 4); kayit('tac', N.yaprak(['#e88fb0', '#fbd9e5']), 4);
kayit('dalga_sig', N.dalgacik(['#9ad5ef', '#dcf4fb']), 5); kayit('dalga_derin', N.dalgacik(['#66b2dc', '#9ad5ef']), 5);
kayit('isilti', N.isilti(), 4); kayit('duman', N.duman(), 3); kayit('ates', N.atesBocegi(), 2); kayit('pencere_isik', N.pencereIsigi());
kayit('fener_isik', M.fenerIsigi()); kayit('zemin_isik', M.zeminIsigi()); kayit('bulut', N.bulutGolgesi());
kayit('tohum', M.tohum(), 2); kayit('ordek', M.ordek(), 2); kayit('yavru', M.yavru(), 2); kayit('balik', M.balik(), 2); kayit('yusufcuk', M.yusufcuk(), 2);
kayit('toz', M.toz(), 3); kayit('ayak_izi', M.ayakIzi(), 2); kayit('ot_parca', M.otParca(), 2);
kayit('sen', N.karakter({ H: '#4a3434', h: '#2f2226', s: '#f2cba5', S: '#d39a78', c: '#ee9f9a', t: '#8f6fc9', T: '#6d4fa6', p: '#4a4a5a', b: '#2e2a30' }), 4);
kayit('kurbaga', M.kurbaga(), 3); kayit('serce', M.serce(), 4); kayit('kus_golge', M.kusGolge()); kayit('akinti', M.akinti(), 4);

// --- arazi sorgusu (kose haritasindan) ---
const karo = (px, py) => { const tx = Math.floor(px / K), ty = Math.floor(py / K); if (tx < 0 || ty < 0 || tx >= GEN || ty >= YUK) return null; return [kose[ty][tx], kose[ty][tx + 1], kose[ty + 1][tx], kose[ty + 1][tx + 1]]; };
const tamMi = (px, py, izin) => { const k = karo(px, py); return !!k && k.every((v) => izin.includes(v)); };
const cimMi = (px, py) => [[0, 0], [-6, 0], [6, 0], [0, -4]].every(([dx, dy]) => tamMi(px + dx, py + dy, 'ga'));
const suMu = (px, py) => tamMi(px, py, 'wd');

// --- nesneler (y = taban; cizim sol-ust = x - w/2, y - h) ---
const nesne = [];
const koy = (ad, x, y, ek = {}) => nesne.push({ ad, x, y, ...ek });
const KUL_TABAN = 100 - 85 + N.KULUBE.H, KUL_UST = KUL_TABAN - N.KULUBE.H, KUL_SOL = 120 - N.KULUBE.W / 2;
koy('kulube', 120, KUL_TABAN, { z: KUL_TABAN - 8 });
[['agac_mese', 24, 52], ['agac_mese2', 58, 28], ['agac_pembe', 266, 48], ['hus', 298, 92], ['hus2', 478, 284],
 ['cam', 396, 42], ['cam', 440, 30], ['cam', 482, 58], ['cam', 508, 26],
 ['sogut', 284, 216], ['agac_mese', 24, 266], ['agac_pembe', 206, 290]].forEach(([ad, x, y], i) => koy(ad, x, y, { sallan: 1, faz: i * 0.7, z: y - ({ cam: 4, hus: 4, hus2: 4, sogut: 6 }[ad] ?? 6) }));
koy('camasir', 226, 50, { sallan: 1, faz: 3 });
for (let i = 0; i < 5; i++) koy('cit', 16 + i * 16, 100);
koy('saksi_k', 105, 104, { z: 108 }); koy('saksi_m', 135, 104, { z: 108 });   // kapinin iki yani: kulubenin onunde siralanir
[['odun', 180, 82], ['fici', 172, 100], ['fici', 184, 104], ['kuyu', 222, 98], ['posta', 162, 104],
 ['fener', 282, 108], ['fener', 40, 164], ['fener', 396, 146], ['tabela', 148, 154], ['bank', 252, 250],
 ['devrik', 96, 214], ['kutuk', 196, 180], ['kutuk', 420, 86],
 ['kaya_b', 140, 258], ['kaya_o', 164, 264], ['kaya_k', 122, 266], ['kaya_b', 296, 158], ['kaya_k', 318, 168], ['kaya_o', 500, 82], ['kaya_k', 70, 152],
 ['cali', 8, 104], ['cali_bos', 200, 112], ['cali', 330, 96], ['cali', 494, 140], ['cali_bos', 60, 286],
 ['mantar', 36, 60], ['mantar', 452, 70], ['mantar', 466, 82], ['mantar', 108, 222], ['mantar', 214, 186]].forEach(([ad, x, y]) => koy(ad, x, y));
const KOPRU = { x: 344 - 35, y: 120 - 16 };
koy('kopru_on', 344, KOPRU.y + 27);

// engeller: kati nesnelerin taban kutusu; agaclarda yalniz govde
const KATI = { kuyu: [0.42, 9], fici: [0.4, 5], odun: [0.45, 7], posta: [0.2, 3], fener: [0.2, 3], tabela: [0.15, 3], bank: [0.45, 5], devrik: [0.42, 7],
  kutuk: [0.35, 6], kaya_b: [0.42, 9], kaya_o: [0.42, 7], kaya_k: [0.4, 4], cit: [0.5, 4], cali: [0.4, 6], cali_bos: [0.4, 6], saksi_k: [0.3, 3], saksi_m: [0.3, 3] };
const engel = [];
nesne.forEach((n) => {
  if (n.ad === 'kulube') engel.push([KUL_SOL + 10, KUL_UST + 58, KUL_SOL + 78, KUL_TABAN - 7]);
  else if (n.sallan && n.ad !== 'camasir') engel.push([n.x - 4, n.z - 6, n.x + 4, n.z + 1]);
  else if (KATI[n.ad]) { const [f, h] = KATI[n.ad], w = S[n.ad].w * f; engel.push([n.x - w, n.y - h - 2, n.x + w, n.y - 1]); }
});
// nesne tabanlari etrafinda sus olmasin
const yasak = nesne.map((n) => { const w = S[n.ad].w / 2; return [n.x - w, n.y - 7, n.x + w, n.y + 2]; });
yasak.push([KUL_SOL, KUL_UST, KUL_SOL + N.KULUBE.W, KUL_TABAN + 2], [KOPRU.x, KOPRU.y, KOPRU.x + 70, KOPRU.y + 30]);
const bos = (x, y) => !yasak.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);

// --- susler (ruzgarla sallanir) ---
const sus = [];
const susKoy = (ad, x, y) => sus.push({ ad, x, y, faz: hash(x, y, 9) * 6 });
const BAHCE = [12, 58, 74, 96];
const bahcede = (x, y) => x > BAHCE[0] && x < BAHCE[2] && y > BAHCE[1] && y < BAHCE[3];
for (let i = 0, n = 0; n < 130 && i < 9000; i++) {
  const x = Math.floor(hash(i, 1, 300) * W), y = Math.floor(hash(i, 2, 301) * H);
  if (!cimMi(x, y) || !bos(x, y) || bahcede(x, y)) continue;
  const r = hash(i, 3, 302);
  susKoy(r < 0.42 ? 'ot' : r < 0.56 ? 'papatya' : r < 0.68 ? 'cigdem' : r < 0.76 ? 'safran' : r < 0.86 ? 'karahindiba_s' : 'karahindiba', x, y); n++;
}
for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 9; gx++) {      // cigdem-safran tarhi (citin arkasi)
  const x = 16 + gx * 7 + Math.floor(hash(gx, gy, 312) * 5) - 2 + (gy % 2) * 3, y = 64 + gy * 7 + Math.floor(hash(gx, gy, 313) * 4);
  const r = hash(gx, gy, 314);
  susKoy(r < 0.58 ? 'cigdem' : r < 0.85 ? 'safran' : 'ot', x, y);
}
[[56, 192], [104, 252], [232, 190], [40, 232], [176, 228], [470, 254]].forEach(([cx, cy], k) => {   // uzun ot obekleri
  for (let i = 0; i < 5; i++) {
    const x = cx + Math.round((hash(i, k, 330) - 0.5) * 34), y = cy + Math.round((hash(i, k, 331) - 0.5) * 20);
    if (cimMi(x, y) && bos(x, y)) susKoy(i % 2 ? 'uzun_ot2' : 'uzun_ot', x, y);
  }
});
// kiyi sazlari (gol su kenari + dere kiyisi)
const sazlar = [];
for (const a of [150, 165, 200, 215, 300, 320, 345, 20, 35, 55, 130]) {
  const r = (a * Math.PI) / 180;
  sazlar.push([Math.round(392 + 77 * Math.cos(r)), Math.round(218 + 49 * Math.sin(r))]);
}
sazlar.push([332, 60], [378, 40], [334, 160]);
sazlar.forEach(([x, y]) => susKoy('saz', x, y));

// --- zemin ustu (siralanmaz): cakillar ---
const cakil = [];
for (let i = 0, n = 0; n < 22 && i < 6000; i++) {
  const x = Math.floor(hash(i, 4, 340) * W), y = Math.floor(hash(i, 5, 341) * H);
  const yolda = tamMi(x, y, 'p') && tamMi(x + 10, y, 'p'), kumda = tamMi(x, y, 's') && tamMi(x + 10, y, 's');
  if (!(yolda || kumda) || !bos(x, y)) continue;
  if (x > KOPRU.x - 4 && x < KOPRU.x + 74 && y > KOPRU.y && y < KOPRU.y + 30) continue;
  cakil.push({ ad: `cakil${1 + (i % 3)}`, x: x - 6, y: y - 4 }); n++;
}

// --- su ---
const nilufer = [[420, 200], [448, 228], [404, 250], [436, 182], [378, 236]].map(([x, y]) => ({ x, y }));
const basamak = [[330, 222], [345, 231], [360, 224]].map(([x, y]) => ({ x, y }));
const gol = (x, y) => y > 150 && suMu(x, y);
const suNokta = []; for (let i = 0; i < 800 && suNokta.length < 30; i++) { const x = Math.floor(hash(i, 7, 320) * W), y = Math.floor(hash(i, 8, 321) * H); if (gol(x, y)) suNokta.push([x, y]); }
const dalgaYer = [];
for (let i = 0; i < 4000 && dalgaYer.length < 90; i++) {
  const x = Math.floor(hash(i, 5, 330) * W), y = Math.floor(hash(i, 6, 331) * H);
  if (![[-6, 0], [9, 0], [-6, 2], [9, 2]].every(([dx, dy]) => gol(x + dx, y + dy))) continue;
  dalgaYer.push([x, y, tamMi(x, y, 'd') ? 1 : 0]);
}
const dereX = (r) => (DERE[Math.min(DERE.length - 1, Math.max(0, r))] + 0.5) * K;
const dere = [[dereX(0), -8], [dereX(1), 22], [dereX(2), 42], [dereX(8), 136], [dereX(9), 152], [dereX(12), 196]];

// --- canlilar ---
const ordek = { cx: 404, cy: 222, rx: 42, ry: 20, hiz: 0.13 };
const balik = [{ cx: 392, cy: 222, rx: 36, ry: 14, hiz: 0.35, faz: 0 }, { cx: 406, cy: 212, rx: 28, ry: 10, hiz: -0.5, faz: 2 }, { cx: 380, cy: 232, rx: 22, ry: 8, hiz: 0.6, faz: 4 }];
const yusufHedef = [...sazlar.filter(([, y]) => y > 150).map(([x, y]) => [x, y - 18]), [392, 200], [420, 236], [370, 214], [350, 120], [352, 70]];
const kusAlan = []; for (let i = 0; i < 3000 && kusAlan.length < 40; i++) { const x = Math.floor(hash(i, 9, 350) * 280), y = 150 + Math.floor(hash(i, 10, 351) * 130); if (cimMi(x, y) && bos(x, y)) kusAlan.push([x, y]); }
const kus = [kusAlan[0], kusAlan[5], kusAlan[11]];
const kelebek = [['kelebek_t', 40, 76], ['kelebek_m', 62, 70], ['kelebek_b', 150, 204], ['kelebek_t', 228, 172], ['kelebek_m', 92, 244], ['kelebek_b', 300, 270]].map(([ad, x, y], i) => ({ ad, x, y, faz: i * 1.3 }));
const yaprakKaynak = nesne.filter((n) => /^(agac|hus|sogut)/.test(n.ad)).map((n) => ({
  x: n.x, y: n.y - S[n.ad].h * 0.6, w: S[n.ad].w * 0.6,
  tur: n.ad === 'agac_pembe' ? 'tac' : n.ad.startsWith('hus') ? 'yaprak_h' : 'yaprak',
}));
const karahindiba = sus.filter((s) => s.ad === 'karahindiba').map((s) => [s.x, s.y - 9]);
const fener = nesne.filter((n) => n.ad === 'fener').map((n) => ({ x: n.x, y: n.y, bx: n.x, by: n.y - 32 }));
const kapiFener = { x: KUL_SOL + N.KULUBE.kapiX - 6 - 4, y: KUL_UST + 84 - 22 + 7 };
const yol = [[-24, 136], [68, 136], [84, 120], [196, 120], [212, 136], [276, 136], [292, 120], [452, 120], [468, 104], [540, 104]];

const sahne = {
  W, H, zemin: SU_DIZI.map((_, k) => `zemin_${k}.png`), zeminHiz: 0.34,
  cizim: S, nesne, sus, cakil, nilufer, basamak, suNokta, dalgaYer, dere,
  kopru: KOPRU, tur, engel, sen: { ad: 'sen', x: 120, y: 126 }, ordek, balik, yusufHedef, kusAlan, kus, kelebek, yaprakKaynak, karahindiba, fener, kapiFener,
  baca: { x: KUL_SOL + N.KULUBE.baca[0], y: KUL_UST + N.KULUBE.baca[1] },
  pencere: N.KULUBE.pencere.map(([x, y]) => ({ x: KUL_SOL + x, y: KUL_UST + y })),
  bulut: [{ y: 14, hiz: 5, ofs: 0 }, { y: 130, hiz: 4, ofs: 300 }, { y: 214, hiz: 4.5, ofs: 520 }],
  duran: { ad: 'koylu', x: 150, y: 110 }, yuruyen: { ad: 'gezgin', yol, hiz: 22 },
};
fs.writeFileSync(path.join(CIKTI, 'sahne.json'), JSON.stringify(sahne));
console.log('yazildi:', Object.keys(S).length, 'cizim,', nesne.length, 'nesne,', sus.length, 'sus,', cakil.length, 'cakil,', dalgaYer.length, 'dalga yeri,', kusAlan.length, 'kus yeri');
