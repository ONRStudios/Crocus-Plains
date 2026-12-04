// Durgun kare: sahne.json + PNG'lerden tek kareyi Node'da birlestirir (yakin bakis icin)
// kullanim: node kompoz.mjs <kok> <cikti.png> [olcek] [x0 y0 w h]   (ADIM=n zemin adimi)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Tuval } from './firca.mjs';
import { kaydet } from './onizle.mjs';
const PNG = await import(pathToFileURL('C:/Users/onura/Desktop/Crocus Plains/tools/png.js').href);
const [kok, cikti, olcek = 3, x0 = 0, y0 = 0, w = 0, h = 0] = process.argv.slice(2);
const S = JSON.parse(fs.readFileSync(path.join(kok, 'sahne.json'), 'utf8'));
const oku = (f) => { const p = PNG.decodePNG(fs.readFileSync(path.join(kok, f))); const t = new Tuval(p.width, p.height); t.d.set(p.rgba); return t; };
const R = Object.fromEntries(Object.entries(S.cizim).map(([ad, m]) => [ad, { ...m, t: oku(m.dosya) }]));
const o = oku(S.zemin[Number(process.env.ADIM || 0)]);
const ayna = (t) => { const a = new Tuval(t.w, t.h); for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) { const p = t.al(x, y); if (p) a.koy(t.w - 1 - x, y, p); } return a; };
const ciz = (ad, k, x, y, ters = false) => {
  const r = R[ad], parca = new Tuval(r.w, r.h); parca.bas(r.t, -(k % r.kare) * r.w, 0);
  o.bas(ters ? ayna(parca) : parca, Math.round(x), Math.round(y));
};
const taban = (ad, k, x, y, ters) => ciz(ad, k, x - R[ad].w / 2, y - R[ad].h, ters);
// su
S.basamak.forEach((b) => ciz('basamak', 0, b.x - 8, b.y - 5));
S.nilufer.forEach((n) => ciz('nilufer', 0, n.x - 7, n.y - 4));
ciz('kurbaga', 0, S.nilufer[0].x - 4, S.nilufer[0].y - 6);
const od = S.ordek;
[0, 0.34, 0.6].forEach((g, i) => { const a = 0.9 - g; taban(i ? 'yavru' : 'ordek', 0, od.cx + od.rx * Math.cos(a), od.cy + od.ry * Math.sin(a), true); });
// zemin ustu
S.cakil.forEach((c) => ciz(c.ad, 0, c.x, c.y));
S.sus.forEach((s) => taban(s.ad, 0, s.x, s.y));
ciz('kopru_arka', 0, S.kopru.x, S.kopru.y);
// siralanan
const sira = S.nesne.map((n) => [n.z ?? n.y, () => taban(n.ad, 0, n.x, n.y)]);
sira.push([S.duran.y, () => taban(S.duran.ad, 0, S.duran.x, S.duran.y)]);
sira.push([120, () => taban(S.yuruyen.ad, 1, 336, 120)]);
S.kus.forEach(([x, y], i) => sira.push([y, () => taban('serce', i % 2, x, y, i % 2 === 0)]));
sira.sort((a, b) => a[0] - b[0]).forEach(([, c]) => c());
S.kelebek.forEach((k) => ciz(k.ad, 0, k.x, k.y));
// AKSAM=1: renk perdesi + toplamali (lighter) isiklar + birkac ates bocegi
if (process.env.AKSAM) {
  for (let i = 0; i < o.d.length; i += 4) { const a = 0.45; o.d[i] = o.d[i] * (1 - a) + 38 * a; o.d[i + 1] = o.d[i + 1] * (1 - a) + 30 * a; o.d[i + 2] = o.d[i + 2] * (1 - a) + 84 * a; }
  const topla = (ad, x, y, k = 0) => {
    const r = R[ad], X = Math.round(x), Y = Math.round(y);
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
      const p = r.t.al((k % r.kare) * r.w + i, j); if (!p || !o.ic(X + i, Y + j)) continue;
      const q = ((Y + j) * o.w + X + i) * 4, a = p[3] / 255;
      for (let c = 0; c < 3; c++) o.d[q + c] = Math.min(255, o.d[q + c] + p[c] * a);
    }
  };
  S.pencere.forEach((p) => topla('pencere_isik', p.x - 14, p.y - 10));
  S.fener.forEach((f) => { topla('zemin_isik', f.x - 22, f.y - 8); topla('fener_isik', f.bx - 24, f.by - 20); });
  topla('pencere_isik', S.kapiFener.x - 14, S.kapiFener.y - 10);
  [[60, 200], [120, 236], [200, 172], [250, 260], [320, 190], [410, 168], [452, 250], [360, 262], [30, 120], [470, 120], [180, 60], [240, 140]].forEach(([x, y], i) => ciz('ates', i % 2, x - 2, y - 2));
}
let son = o;
if (Number(w)) { son = new Tuval(Number(w), Number(h)); son.bas(o, -Number(x0), -Number(y0)); }
kaydet(son, cikti, Number(olcek));
console.log('ok');
