// Onizleme: sahneyi PNG'ye ciz, N kat buyut (yakin bakis icin)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Tuval } from './firca.mjs';
import { GEN, YUK, K, araziCiz } from './sahne.mjs';

const PNG = await import(pathToFileURL('C:/Users/onura/Desktop/Crocus Plains/tools/png.js').href);
export function kaydet(t, dosya, olcek = 1) {
  const o = new Tuval(t.w * olcek, t.h * olcek);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = t.al(Math.floor(x / olcek), Math.floor(y / olcek)); if (c) o.d.set(c, (y * o.w + x) * 4); }
  fs.writeFileSync(dosya, PNG.encodePNG(o.w, o.h, o.d));
}
const ana = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (ana) {
  const t = new Tuval(GEN * K, YUK * K);
  araziCiz(t, 0);
  kaydet(t, process.argv[2] || 'arazi.png', Number(process.argv[3] || 3));
  console.log('ok', t.w, t.h);
}
