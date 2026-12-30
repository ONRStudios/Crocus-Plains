/**
 * tools/harita-carpisma.js
 * ---------------------------------------------------------------------------
 * Haritalarin 'collision_oto' katmanini su ve nesne tabanlarindan yeniden
 * hesaplar. 'collision_elle' ve diger katmanlara DOKUNMAZ.
 *
 *   node tools/harita-carpisma.js [harita.tmj ...]
 *
 * Arguman yoksa data/scenes.json'daki collision_oto katmanli haritalar.
 * Varsayilan yalniz RAPOR verir; yazmak icin --force
 * (npm run harita:carpisma / npm run harita:carpisma:force).
 * collision_oto ya da collision_elle katmani olmayan harita uyarilip atlanir.
 *
 * URETILEN harita (`ozet` ozelligi, tools/gen-bolge.js) denetlenir ama --force ile
 * YAZILMAZ: yazilsa ozeti tutmaz, uretec onu elle degismis sanip durur.
 *
 * MAGARA katlari (`uretilenCarpisma` ozelligi, tools/gen-ic-magara.js) yazilir: kaya, su ve
 * ucurum plandan gelir ('collision_oto', DOKUNULMAZ), nesnelerin engeli 'collision_nesne'dedir
 * ve yalniz o yeniden hesaplanir. Boylece Tiled'da tasinan dikitin engeli de tasinir. Ozet
 * artik tutmaz; nesne tasininca zaten tutmuyordu.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { carpismaYenile, engelSeti } from './dunya/harita.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const argumanlar = process.argv.slice(2).filter((a) => !a.startsWith('--'));

let haritalar = argumanlar;
if (!haritalar.length) {
  const sahneler = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenes.json'), 'utf8')).scenes;
  haritalar = sahneler.map((s) => s.map).filter((rel) => {
    const yol = path.join(ROOT, rel);
    return fs.existsSync(yol) && JSON.parse(fs.readFileSync(yol, 'utf8')).layers?.some((l) => l.name === 'collision_oto');
  });
}

let hataVar = false;
for (const rel of haritalar) {
  const yol = path.resolve(ROOT, rel);
  const ad = path.relative(ROOT, yol).split(path.sep).join('/');
  // Her harita kendi try/catch'inde: biri bozuksa digerleri yine islenir
  try {
    const tmj = JSON.parse(fs.readFileSync(yol, 'utf8'));
    const adlar = new Set((tmj.layers || []).map((l) => l.name));
    if (!adlar.has('collision_oto') || !adlar.has('collision_elle')) {
      console.log(`${ad}: UYARI - collision_oto ya da collision_elle katmanı yok, atlandı`);
      continue;
    }
    const harita = new TiledMap(tmj, ad, { tilesetDefs: readTilesetDefs(tmj, yol) });
    const { tmj: yeni, degisen, uyarilar } = carpismaYenile(tmj, harita);
    for (const u of uyarilar) {
      console.log(`${ad}: UYARI - nesne ${u.id} (${u.ad}): bilinmeyen engel türü "${u.engel}" - çarpışma yazılmadı (geçerli türler: ${engelSeti(harita).turler.join(', ')})`);
    }
    const uretilen = harita.properties.uretilenCarpisma !== true && tmj.properties?.some((p) => p.name === 'ozet');
    if (!FORCE) {
      console.log(`${ad}: ${degisen} kare değişecek (yazmak için npm run ${uretilen ? 'gen:bolge:force' : 'harita:carpisma:force'})`);
      continue;
    }
    if (uretilen) {
      console.log(`${ad}: atlandı, üretilen harita (${degisen} kare değişecekti; yazmak için npm run gen:bolge:force)`);
      continue;
    }
    if (degisen) fs.writeFileSync(yol, `${JSON.stringify(yeni)}\n`, 'utf8');
    console.log(`${ad}: ${degisen} kare ${degisen ? 'yazildi' : 'degismedi'}`);
  } catch (e) {
    hataVar = true;
    console.log(`${ad}: HATA - ${e.message}`);
  }
}
if (hataVar) process.exit(1);
