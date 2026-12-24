/**
 * tools/dunya/nesneYaz.js
 * ---------------------------------------------------------------------------
 * Nesne karo seti (Tiled "resim koleksiyonu") yazicisi: gen-meadow-nesne.js ve
 * gen-bolge-nesne.js ortak kullanir. Tablodaki her nesne icin
 *
 *   assets/sprites/dunya/<ad>.png          kare kare yan yana serit
 *   assets/sprites/dunya/<ad>.yuzey.png    gece yuzey maskesi (maskesi olanlar)
 *   assets/tilesets/<set>.tsj              her resim bir karo; type = ad
 *
 * KALICI KIMLIK: var olan tsj HER ZAMAN okunur (--force ile de); ad -> id aynen
 * kalir, yeni adlar sona eklenir. Boylece Tiled'da konmus nesneler set
 * buyuyunce ya da yeniden uretilince kaymaz.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngYaz } from './firca.js';
import { otoMaske } from './maske.js';
import { OZELLIK_TIPI, kimlikleriKoru } from './nesneSeti.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPRITE_DIR = 'assets/sprites/dunya';

/** Nesnenin dosyalari: [{ rel, tuval }] - resim ve varsa yuzey maskesi. */
export function nesneDosyalari(n) {
  const tuval = n.ciz(), rel = `${SPRITE_DIR}/${n.ad}`;
  const out = [{ rel: `${rel}.png`, tuval }];
  if (n.maske) out.push({ rel: `${rel}.yuzey.png`, tuval: otoMaske(tuval, n.kare, { tur: n.maske, ...n.maskeAyar }) });
  return out;
}

/** Karo setinin tsj nesnesi. kimlik: ad -> id haritasi (kimlikleriKoru). */
export function nesneTsj(set, nesneler, kimlik) {
  const tiles = nesneler.map((n) => {
    const tuval = n.ciz();
    return {
      id: kimlik.get(n.ad), type: n.ad, image: `../sprites/dunya/${n.ad}.png`,
      imagewidth: tuval.w, imageheight: tuval.h, x: 0, y: 0, width: tuval.w / n.kare, height: tuval.h,
      properties: Object.entries(n.ozellik).map(([name, value]) => ({ name, type: OZELLIK_TIPI[name] || 'string', value })),
    };
  }).sort((a, b) => a.id - b.id);
  return {
    type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: set,
    columns: 0, tilecount: tiles.length,
    tilewidth: Math.max(...tiles.map((t) => t.width)), tileheight: Math.max(...tiles.map((t) => t.height)),
    margin: 0, spacing: 0, grid: { orientation: 'orthogonal', width: 1, height: 1 }, tiles,
  };
}

/** Setin butun dosyalarini yazar. force yoksa var olani atlar; komut: ustune yazdiran npm komutu. */
export function nesneSetiYaz(set, nesneler, { force, komut }) {
  const tsjRel = `assets/tilesets/${set}.tsj`, tsjAbs = path.join(ROOT, tsjRel);
  /** Yazilabilir mi? Dosya varsa ve --force yoksa atlar (ve soyler). */
  const yazilabilir = (rel) => {
    const abs = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    if (fs.existsSync(abs) && !force) { console.log(`  - atlandı (zaten var): ${rel}`); return false; }
    console.log(`  + yazıldı: ${rel}`);
    return true;
  };

  const eskiTsj = fs.existsSync(tsjAbs) ? JSON.parse(fs.readFileSync(tsjAbs, 'utf8')) : null;
  if (eskiTsj && !force) {
    const eskiAdlar = new Set((eskiTsj.tiles || []).map((t) => t.type));
    const yeniler = nesneler.map((n) => n.ad).filter((ad) => !eskiAdlar.has(ad));
    if (yeniler.length) console.log(`  ! tsj'de olmayan ${yeniler.length} yeni nesne var (${yeniler.join(', ')}): eklemek için ${komut}`);
  }
  for (const n of nesneler) for (const { rel, tuval } of nesneDosyalari(n)) if (yazilabilir(rel)) pngYaz(tuval, path.join(ROOT, rel));
  const tsj = nesneTsj(set, nesneler, kimlikleriKoru(eskiTsj, nesneler.map((n) => n.ad)));
  if (yazilabilir(tsjRel)) fs.writeFileSync(tsjAbs, `${JSON.stringify(tsj, null, 2)}\n`, 'utf8');
}
