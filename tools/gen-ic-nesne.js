/**
 * tools/gen-ic-nesne.js
 * ---------------------------------------------------------------------------
 * Ic mekanlarin NESNE karo setini uretir (Tiled "resim koleksiyonu"); simdilik
 * magaranin dikitleri, sutunlari, mumu, halatlari ve catlagi:
 *
 *   assets/sprites/dunya/<ad>.png          nesnenin kare kare yan yana seridi
 *   assets/sprites/dunya/<ad>.yuzey.png    gece yuzey maskesi (alev, isildayan mantar)
 *   assets/tilesets/ic_nesne.tsj           her resim bir karo; type = ad
 *
 * Cizimler tools/ic/magara/cizim.js, tablo tools/dunya/icNesneSeti.js, yazma ve kalici
 * kimlik kurali tools/dunya/nesneYaz.js icinde.
 *
 *   --onizleme   onizleme/magara/ic-nesne.png, 3 kat buyuk: setin butun nesneleri tablo
 *                sirasiyla, altta zemine islenen cizimler, en altta catlak ucuncu katin
 *                gercek kaya yuzunde (katin boyanmasi ~5 sn surer).
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak:
 * npm run gen:ic-nesne:force
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { IC_NESNELER } from './dunya/icNesneSeti.js';
import { nesneSetiYaz } from './dunya/nesneYaz.js';
import * as C from './ic/magara/cizim.js';
import { RENK } from './ic/magara/doku.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------------------------------------------------------------- onizleme */
const GEN = 420, ARA = 6, KAT = 3;

/** Resimleri soldan saga dizer, sigmayan alt rafa iner; ayaklar rafin altinda. */
function raflar(resimler) {
  const l = [[]];
  let x = ARA;
  for (const r of resimler) {
    if (x + r.w + ARA > GEN) { l.push([]); x = ARA; }
    l.at(-1).push({ r, x });
    x += r.w + ARA;
  }
  const boylar = l.map((raf) => Math.max(...raf.map(({ r }) => r.h)) + ARA);
  const t = new Tuval(GEN, boylar.reduce((a, b) => a + b, ARA));
  t.kutu(0, 0, t.w, t.h, RENK.zemin[3]);
  let alt = 0;
  l.forEach((raf, i) => { alt += boylar[i]; for (const { r, x: a } of raf) t.bas(r, a, alt - r.h); });
  return t;
}

/** Catlagin durabilecegi iki yer: kat 3'un son koyundaki kaya yuzu, ayagi [x, y] dunya pikseli. */
const YERLER = [[1941, 1296], [1972, 1293]];
/** Solda bos yuz, yaninda ayni yuz catlakla, sonra ikinci yer. */
async function catlakYerinde() {
  const [{ KATLAR }, { boya }] = await Promise.all([import('./ic/magara/plan.js'), import('./ic/magara/boya.js')]);
  const { W, kareler: [resim] } = boya(KATLAR.ic_magara_3), G = (GEN - 4 * ARA) / 3, BOY = 84, AYAK = 62;
  const t = new Tuval(GEN, BOY + 2 * ARA), c = C.catlak();
  t.kutu(0, 0, t.w, t.h, RENK.zemin[3]);
  [[YERLER[0], false], [YERLER[0], true], [YERLER[1], true]].forEach(([[x, y], cizilsin], no) => {
    const p = new Tuval(G, BOY), sol = x - (G >> 1), ust = y - AYAK;
    for (let b = 0; b < BOY; b++) p.d.set(resim.subarray(((ust + b) * W + sol) * 4, ((ust + b) * W + sol + G) * 4), b * G * 4);
    if (cizilsin) p.bas(c.t, x - sol - c.ox, AYAK - c.oy);
    t.bas(p, ARA + no * (G + ARA), ARA);
  });
  return t;
}

async function onizleme() {
  const islenen = [
    C.kopru(112, 48), C.kopruDik(48, 80), C.basamak(74, 23), C.basmaTasi(1), C.basmaTasi(2), C.ag(1), C.ag(3, 54, 40),
    C.sarmasik(1), C.sarmasik(2, 34), C.sarmasik(5, 22), C.kok(1), C.kok(3), C.sarkit(1), C.sarkit(2),
    C.duvarMantari(1), C.duvarMantari(2), C.duvarMantari(3, 'isik'), C.minikMantar(1), C.minikMantar(2), C.duvarKristali(),
    C.egrelti(1), C.egrelti(2), C.moloz(1), C.moloz(2), C.moloz(9),
  ].map(({ t }) => t);
  const parcalar = [raflar(IC_NESNELER.map((n) => n.ciz())), raflar(islenen), await catlakYerinde()];
  const t = new Tuval(GEN * KAT, parcalar.reduce((a, p) => a + p.h, 0) * KAT);
  let ust = 0;
  for (const p of parcalar) {
    for (let y = 0; y < p.h * KAT; y++) for (let x = 0; x < t.w; x++) t.koy(x, ust + y, p.al(Math.floor(x / KAT), Math.floor(y / KAT)));
    ust += p.h * KAT;
  }
  return t;
}

nesneSetiYaz('ic_nesne', IC_NESNELER, { force: process.argv.includes('--force'), komut: 'npm run gen:ic-nesne:force' });
if (process.argv.includes('--onizleme')) {
  const rel = 'onizleme/magara/ic-nesne.png';
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  pngYaz(await onizleme(), path.join(ROOT, rel));
  console.log(`  + önizleme: ${rel}`);
}
