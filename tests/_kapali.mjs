/**
 * tests/_kapali.mjs - kapali sahne/ozellige dayanan testler icin BEKCI.
 *
 * Bir test dosyasi kapali bir sahneye (ya da henuz hicbir
 * acik haritada olmayan bir ozellige) dayaniyorsa, dosyanin en basinda
 * (sunucuya BAGLANMADAN) sorar:
 *
 *   if (kapaliSahne('homestead')) kapaliDogrula('arazi bolgesi', { sahneler: ['homestead'] });
 *
 * Kapaliysa kapaliDogrula "kapali" durumunun kendisini sinar ve surecten cikar;
 * bayrak kalkinca eski test aynen kosar.
 *
 * "Kapali" yalniz bayrak degil: hicbir acik sahne haritasinda kapali sahneye
 * gecit olmamali (oyuncu kapiya gidip bos yere E'ye basmasin) ve acik
 * sahnelerin spawnlarinda (harita + EXTRA_SPAWNS) kapali ozellik olmamali.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sahneleriAyir } from '../server/content/content.js';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';
import { kapaliGecitHatalari } from '../tools/dunya/emniyet.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sahneVerisi = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8'));

export function kapaliSahne(id) {
  return sahneleriAyir(sahneVerisi()).kapali.has(id);
}

export function kapaliOzellik(kind) {
  return sahneleriAyir(sahneVerisi()).ozellik.has(kind);
}

/** Acik sahnenin haritasi (karo setleriyle). */
function haritaOku(sahne) {
  const abs = path.join(ROOT, sahne.map);
  const json = JSON.parse(fs.readFileSync(abs, 'utf8'));
  return new TiledMap(json, sahne.map, { tilesetDefs: readTilesetDefs(json, abs) });
}

/** Dunyaya konmus spawn turleri: acik sahnelerin haritalari ve EXTRA_SPAWNS kayitlari. */
export function acikSpawnTurleri() {
  const turler = new Set();
  for (const s of sahneleriAyir(sahneVerisi()).acik) {
    for (const o of haritaOku(s).spawns) turler.add(o.kind);
    for (const e of EXTRA_SPAWNS[s.id] || []) turler.add(e.kind);
  }
  return turler;
}

/** Kapali durumu dogrular, GECTI/KALDI satirlarini ve ozeti yazar, cikar. */
export function kapaliDogrula(ad, { sahneler = [], ozellikler = [] } = {}) {
  const ayir = sahneleriAyir(sahneVerisi());
  let pass = 0, fail = 0;
  const ok = (l, c, ayrinti = '') => {
    if (c) { pass++; console.log(`GECTI  ${l}`); } else { fail++; console.log(`KALDI  ${l}${ayrinti ? `  ${ayrinti}` : ''}`); }
  };
  console.log(`${ad}: kapali - sunucuya baglanmadan dogrulaniyor`);
  for (const id of sahneler) {
    ok(`kapali: "${id}" sahnesi kapali isaretli`, ayir.kapali.has(id));
    ok(`kapali: "${id}" acik sahne listesinde yok`, !ayir.acik.some((s) => s.id === id));
  }
  for (const k of ozellikler) {
    ok(`kapali: "${k}" kapaliOzellikler listesinde`, ayir.ozellik.has(k));
  }

  // (4) acik sahne haritalarinda kapali sahneye gecit yok; (5) acik sahnelerde kapali ozellik yok
  const gecitHatalari = [], ozellikHatalari = [];
  for (const s of ayir.acik) {
    const map = haritaOku(s);
    for (const h of kapaliGecitHatalari(map, ayir.kapali)) gecitHatalari.push(`${s.id}/${h}`);
    const turler = [...map.spawns.map((o) => o.kind), ...(EXTRA_SPAWNS[s.id] || []).map((e) => e.kind)];
    for (const k of new Set(turler)) if (ayir.ozellik.has(k)) ozellikHatalari.push(`${s.id}: ${k}`);
  }
  ok('kapali: hicbir acik sahne haritasinda kapali sahneye gecit yok', gecitHatalari.length === 0, gecitHatalari.join(' | '));
  ok('kapali: acik sahnelerin spawnlarinda (harita + EXTRA_SPAWNS) kapali ozellik yok', ozellikHatalari.length === 0,
    ozellikHatalari.join(', '));

  console.log(`\n${pass}/${pass + fail} gecti`);
  process.exit(fail ? 1 : 0);
}
