/**
 * GOSTERIM HARITASI (dunya_deneme) - karolar, nesneler, kiyi ve kopru carpismasi,
 * isik gecirmezlik, carpisma araci ve sahne kaydi. Sunucu gerekmez; uretilmis
 * assets/maps/dunya_deneme.tmj okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { TiledMap } from '../shared/tiledMap.js';
import { tileShadowTable } from '../shared/tiles.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { ZEMIN } from '../tools/dunya/zeminDuzen.js';
import { carpismaOto, carpismaYenile } from '../tools/dunya/harita.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== GOSTERIM HARITASI ===\n');

const HARITA = 'assets/maps/dunya_deneme.tmj';
const golgeler = tileShadowTable(oku('data/tile_shadows.json'));
const haritaOf = (json) => new TiledMap(json, HARITA, { tileShadows: golgeler, tilesetDefs: readTilesetDefs(json, abs(HARITA)) });
const tmj = oku(HARITA);
const m = haritaOf(tmj);
const W = m.width, H = m.height;

const katman = (j, ad) => j.layers.find((l) => l.name === ad);
const esit = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const kopya = (j) => JSON.parse(JSON.stringify(j));
const kati = (harita, x, y) => harita.isSolidPixel(x, y);
const bitSay = (b) => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) + ((b >> 3) & 1);

/* zemin karosunun kose biti (yerel id % 16); baska set ya da bos -> 0 */
const zeminBiti = (harita, gid) => {
  const b = gid ? harita.tileInfo(gid) : null;
  return b && b.tileset.def?.name === 'meadow_zemin' ? b.local % ZEMIN.sutun : 0;
};
const suBit = (harita, j, i) => [katman(j, 'su').data[i], katman(j, 'derin').data[i]].map((g) => bitSay(zeminBiti(harita, g)));

const nesneler = nesneleriCoz(m);
const tabanli = nesneler.filter((n) => n.tabanPx);
const nesneHucre = new Set(tabanli.flatMap((n) => tabanHucreleri(n).map(([x, y]) => y * W + x)));
const nesneAltindaDegil = (i) => !nesneHucre.has(i);
const hepsi = [...Array(W * H).keys()];
const ikiKoseSu = hepsi.filter((i) => Math.max(...suBit(m, tmj, i)) >= 2);
const tekKoseSu = hepsi.filter((i) => { const s = suBit(m, tmj, i); return Math.max(...s) === 1; });
const kopruHucreleri = tabanHucreleri(nesneler.find((n) => n.ad === 'kopru_arka'));
const ilkHucre = (ad) => { const n = nesneler.find((o) => o.ad === ad); const [x, y] = tabanHucreleri(n)[0]; return y * W + x; };
const iKulube = ilkHucre('kulube'), iCit = ilkHucre('cit'), iGovde = ilkHucre('agac_mese');

/* 5.1 */
const katmanAdlari = tmj.layers.map((l) => l.name).join(',');
ok('5.1 karo katmanlari sirasi', katmanAdlari === 'cim,acik_cim,yol,kum,su,derin,nesneler,zones,lights,collision_elle,collision_oto', katmanAdlari);

/* 5.2 */
const karoKatmanlari = m.tileLayers;
const butunGidler = karoKatmanlari.flatMap((l) => l.data).filter(Boolean);
const cim = m.layer('cim').data;
ok('5.2 her gid adlandirilmis, cim katmani tam dolu', butunGidler.every((g) => m.tileName(g) !== '') && cim.length === W * H && cim.every(Boolean),
  `${butunGidler.length} dolu karo`);

/* 5.3 */
const varMi = (rel) => fs.existsSync(abs(rel));
ok('5.3 her nesnenin karosu ve resmi var', m.objectLayers.nesneler.length > 0 && m.objectLayers.nesneler.every((o) => o.tile?.image && varMi(o.tile.image)),
  `${m.objectLayers.nesneler.length} nesne`);

/* 5.4 */
const giris = m.findEntry('giris');
ok('5.4 giris noktasi yurunebilir', !!giris && !kati(m, giris.x, giris.y), giris ? `${giris.x},${giris.y}` : 'giris yok');

/* 5.5 */
ok('5.5 her tabanli nesnenin altinda carpisma var', tabanli.filter((n) => !n.props.yurunur)
  .every((n) => tabanHucreleri(n).every(([x, y]) => m.collision[y * W + x])), `${tabanli.length} tabanli nesne`);

/* 5.6 */
const ikiSu = ikiKoseSu.filter(nesneAltindaDegil);
ok('5.6 2+ kose su kati ve isik gecirir', ikiSu.length > 0 && ikiSu.every((i) => m.collision[i] && m.opaque[i] === 0), `${ikiSu.length} kare`);

/* 5.7 */
const tekSu = tekKoseSu.filter(nesneAltindaDegil);
ok('5.7 tek kose su yurunur', tekSu.length > 0 && tekSu.every((i) => !m.collision[i]), `${tekSu.length} kare`);

/* 5.8 */
ok('5.8 kopru tahtasi yurunur', kopruHucreleri.length > 0 && kopruHucreleri.every(([x, y]) => !m.collision[y * W + x]), `${kopruHucreleri.length} hucre`);

/* 5.9 */
ok('5.9 isik: kulube duvari keser, cit gecirir, agac govdesi kismi', m.opaque[iKulube] === 1
  && m.opaque[iCit] === 0 && m.opaque[iGovde] === 2, `${m.opaque[iKulube]},${m.opaque[iCit]},${m.opaque[iGovde]}`);

/* 5.10 */
ok('5.10 carpismaOto kararli', esit(carpismaOto(tmj, m), katman(tmj, 'collision_oto').data));

/* 5.11 */
const digerKatmanlar = (j) => JSON.stringify(j.layers.filter((l) => l.name !== 'collision_oto').map((l) => [l.name, l.data ?? l.objects]));
const nesneyiTasi = (j, ad, dx, dy) => {
  const harita = haritaOf(j);
  const o = katman(j, 'nesneler').objects.find((q) => harita.tileName(q.gid) === ad);
  o.x += dx; o.y += dy;
};
const elleGid = m.tilesets.find((t) => t.def?.name === 'meadow_engel').firstgid;
ok('5.11 arac yalniz collision_oto yazar', (() => {
  const k = kopya(tmj);
  katman(k, 'collision_elle').data[0] = elleGid;
  nesneyiTasi(k, 'kuyu', 32, 0);
  const { tmj: y, degisen } = carpismaYenile(k, haritaOf(k));
  return degisen > 0 && katman(y, 'collision_elle').data[0] === elleGid && digerKatmanlar(y) === digerKatmanlar(k);
})());

/* 5.12 */
const sahneler = oku('data/scenes.json').scenes;
ok('5.12 sahne kayitli', sahneler.some((s) => s.id === 'dunya_deneme' && s.map === 'assets/maps/dunya_deneme.tmj'));

/* 5.13 / 5.14 */
const calistir = (komut) => execSync(komut, { cwd: ROOT, encoding: 'utf8' });
const mtime = () => fs.statSync(abs(HARITA)).mtimeMs;
{
  const once = mtime();
  const cikti = calistir('node tools/gen-dunya-deneme.js');
  ok('5.13 --force olmadan yazmaz', cikti.includes('atlandi') && mtime() === once);
  const cikti2 = calistir(`node tools/harita-carpisma.js ${HARITA}`);
  ok('5.14 arac --force olmadan yazmaz', cikti2.includes('kare degisecek') && mtime() === once, cikti2.trim());
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
