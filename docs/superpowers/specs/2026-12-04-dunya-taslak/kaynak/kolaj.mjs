// yakin cekimleri tek kagida dizer (2 sutun), arada koyu bosluk
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Tuval } from './firca.mjs';
const PNG = await import(pathToFileURL('C:/Users/onura/Desktop/Crocus Plains/tools/png.js').href);
const [cikti, ...dosyalar] = process.argv.slice(2);
const res = dosyalar.map((f) => { const p = PNG.decodePNG(fs.readFileSync(f)); const t = new Tuval(p.width, p.height); t.d.set(p.rgba); return t; });
const B = 12, SUT = 2, satirlar = [];
for (let i = 0; i < res.length; i += SUT) satirlar.push(res.slice(i, i + SUT));
const W = Math.max(...satirlar.map((s) => s.reduce((a, t) => a + t.w + B, B)));
const H = satirlar.reduce((a, s) => a + Math.max(...s.map((t) => t.h)) + B, B);
const o = new Tuval(W, H);
for (let i = 0; i < o.d.length; i += 4) { o.d[i] = 27; o.d[i + 1] = 22; o.d[i + 2] = 34; o.d[i + 3] = 255; }
let y = B;
for (const s of satirlar) { let x = B; for (const t of s) { o.bas(t, x, y); x += t.w + B; } y += Math.max(...s.map((t) => t.h)) + B; }
fs.writeFileSync(cikti, PNG.encodePNG ? PNG.encodePNG(o.w, o.h, o.d) : Buffer.alloc(0));
console.log(W, H, typeof PNG.encodePNG);
