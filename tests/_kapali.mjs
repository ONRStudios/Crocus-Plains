/**
 * tests/_kapali.mjs - kapali sahne/ozellige dayanan testler icin BEKCI.
 *
 * Bir test dosyasi kapali bir sahneye (ya da yeni haritalar gelene kadar
 * hicbir acik sahneye konmayan bir ozellige) dayaniyorsa, dosyanin en basinda
 * (sunucuya BAGLANMADAN) sorar:
 *
 *   if (kapaliSahne('homestead')) kapaliDogrula('arazi bolgesi', { sahneler: ['homestead'] });
 *
 * Kapaliysa kapaliDogrula "kapali" durumunun kendisini sinar ve surecten cikar;
 * bayrak kalkinca eski test aynen kosar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sahneleriAyir } from '../server/content/content.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sahneVerisi = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8'));

export function kapaliSahne(id) {
  return sahneleriAyir(sahneVerisi()).kapali.has(id);
}

export function kapaliOzellik(kind) {
  return sahneleriAyir(sahneVerisi()).ozellik.has(kind);
}

/** Kapali durumu dogrular, GECTI/KALDI satirlarini ve ozeti yazar, cikar. */
export function kapaliDogrula(ad, { sahneler = [], ozellikler = [] } = {}) {
  const ayir = sahneleriAyir(sahneVerisi());
  let pass = 0, fail = 0;
  const ok = (l, c) => {
    if (c) { pass++; console.log(`GECTI  ${l}`); } else { fail++; console.log(`KALDI  ${l}`); }
  };
  console.log(`${ad}: kapali - sunucuya baglanmadan dogrulaniyor`);
  for (const id of sahneler) {
    ok(`kapali: "${id}" sahnesi kapali isaretli`, ayir.kapali.has(id));
    ok(`kapali: "${id}" acik sahne listesinde yok`, !ayir.acik.some((s) => s.id === id));
  }
  for (const k of ozellikler) {
    ok(`kapali: "${k}" kapaliOzellikler listesinde`, ayir.ozellik.has(k));
  }
  console.log(`\n${pass}/${pass + fail} gecti`);
  process.exit(fail ? 1 : 0);
}
