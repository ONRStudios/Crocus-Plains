/**
 * GOSTERIM HARITASI (dunya_deneme) - karolar, nesneler, kiyi ve kopru carpismasi,
 * isik gecirmezlik, carpisma araci ve sahne kaydi. Sunucu gerekmez; uretilmis
 * assets/maps/dunya_deneme.tmj okunur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { execSync, spawnSync } from 'node:child_process';

import { TiledMap } from '../shared/tiledMap.js';
import { tileShadowTable } from '../shared/tiles.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { ZEMIN, ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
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

/* 5.15 / 5.16: su katmani olmayan (ic mekan) kucuk harita, bellekte */
const nesneGid = (ad) => katman(tmj, 'nesneler').objects.find((q) => m.tileName(q.gid) === ad).gid;
const bos = (n) => new Array(n).fill(0);
const kucuk = (nesneListesi) => {
  const j = {
    type: 'map', width: 8, height: 8, tilewidth: 16, tileheight: 16, tilesets: tmj.tilesets,
    layers: [
      { name: 'cim', type: 'tilelayer', width: 8, height: 8, data: bos(64) },
      { name: 'nesneler', type: 'objectgroup', objects: nesneListesi },
      { name: 'collision_elle', type: 'tilelayer', width: 8, height: 8, data: bos(64), properties: [{ name: 'collision', type: 'bool', value: true }] },
      { name: 'collision_oto', type: 'tilelayer', width: 8, height: 8, data: bos(64), properties: [{ name: 'collision', type: 'bool', value: true }] },
    ],
  };
  return [j, haritaOf(j)];
};
const engelGidi = (tur) => elleGid + ENGEL_TURLERI.indexOf(tur);
const [suSuz, suSuzMap] = kucuk([{ id: 1, name: '', x: 40, y: 60, width: 88, height: 92, gid: nesneGid('kulube') }]);
const beklenenSuSuz = bos(64);
for (const [x, y] of tabanHucreleri(nesneleriCoz(suSuzMap)[0])) beklenenSuSuz[y * 8 + x] = engelGidi('duvar');
ok('5.15 su katmani olmayan haritada carpismaOto calisir', esit(carpismaOto(suSuz, suSuzMap), beklenenSuSuz)
  && beklenenSuSuz.some(Boolean));

const [yanlis, yanlisMap] = kucuk([{ id: 7, name: '', x: 64, y: 64, width: 26, height: 20, gid: nesneGid('kuyu'),
  properties: [{ name: 'engel', type: 'string', value: 'duvarr' }] }]);
const uyarilar = [];
const veri = carpismaOto(yanlis, yanlisMap, uyarilar);
const [hx, hy] = tabanHucreleri(nesneleriCoz(yanlisMap)[0])[0];
ok('5.16 bilinmeyen engel uyarilir ve yazilmaz', uyarilar.length === 1 && uyarilar[0].engel === 'duvarr'
  && uyarilar[0].id === 7 && veri[hy * 8 + hx] === 0 && veri.every((v) => v === 0), JSON.stringify(uyarilar));

/* 5.17: bozuk harita (olmayan set) -> Turkce HATA, digeri islenir, cikis kodu 1; --force YOK, depoya yazilmaz */
{
  const gecici = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'harita-carpisma-')), 'bozuk.tmj');
  fs.writeFileSync(gecici, JSON.stringify({
    type: 'map', width: 1, height: 1, tilewidth: 16, tileheight: 16,
    tilesets: [{ firstgid: 1, source: '../tilesets/yok.tsj' }],
    layers: ['collision_elle', 'collision_oto'].map((name) => ({ name, type: 'tilelayer', width: 1, height: 1, data: [0] })),
  }));
  const r = spawnSync(process.execPath, ['tools/harita-carpisma.js', gecici, HARITA], { cwd: ROOT, encoding: 'utf8' });
  const cikti = `${r.stdout}${r.stderr}`;
  ok('5.17 arac bozuk haritada Turkce HATA verir, digerine devam eder',
    cikti.includes('HATA - Karo seti bulunamadı') && cikti.includes('dunya_deneme.tmj:') && r.status === 1, `${r.status} ${cikti.trim()}`);
  fs.rmSync(path.dirname(gecici), { recursive: true, force: true });
}

/* 5.18: uretilmis harita (`ozet` ozelligi, tools/gen-bolge.js) --force ile yazilmaz, denetimde bayatligi yine soylenir. Hepsi gecici klasorde */
{
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'harita-ozet-'));
  fs.mkdirSync(path.join(kok, 'maps')); fs.mkdirSync(path.join(kok, 'tilesets'));
  for (const f of fs.readdirSync(abs('assets/tilesets')).filter((d) => d.endsWith('.tsj'))) fs.copyFileSync(abs(`assets/tilesets/${f}`), path.join(kok, 'tilesets', f));
  const bayat = kopya(tmj); katman(bayat, 'collision_oto').data.fill(0);
  const yaz = (ad, j) => { const yol = path.join(kok, 'maps', ad); fs.writeFileSync(yol, JSON.stringify(j)); return yol; };
  const uretilen = yaz('uretilen.tmj', { ...bayat, properties: [...(bayat.properties || []), { name: 'ozet', type: 'string', value: 'abc' }] }), elle = yaz('elle.tmj', bayat);
  const once = [uretilen, elle].map((f) => fs.readFileSync(f, 'utf8'));
  const kos = (...ek) => { const r = spawnSync(process.execPath, ['tools/harita-carpisma.js', uretilen, elle, ...ek], { cwd: ROOT, encoding: 'utf8' }); return { kod: r.status, satir: (ad) => `${r.stdout}${r.stderr}`.split('\n').filter((l) => l.includes(ad)) }; };
  const denetim = kos();
  ok('5.18 denetimde uretilmis haritanin bayat carpismasi da soylenir', denetim.kod === 0 && denetim.satir('uretilen.tmj').length === 1 && /: [1-9]\d* kare değişecek .*gen:bolge:force/.test(denetim.satir('uretilen.tmj')[0])
    && once.every((v, i) => fs.readFileSync([uretilen, elle][i], 'utf8') === v), denetim.satir('uretilen.tmj').join(' / '));
  const force = kos('--force');
  ok('5.18 --force uretilmis haritayi atlar (tek satir), otekini yazar', force.kod === 0 && fs.readFileSync(uretilen, 'utf8') === once[0] && fs.readFileSync(elle, 'utf8') !== once[1]
    && force.satir('uretilen.tmj').length === 1 && force.satir('uretilen.tmj')[0].includes('atlandı'), force.satir('uretilen.tmj').join(' / '));
  fs.rmSync(kok, { recursive: true, force: true });
}

/* 5.19: kayasi ve suyu uretecten gelen harita (`uretilenCarpisma`, magara): arac yalniz collision_nesne'yi yazar; tur -> karo haritanin KENDI engel setinden */
{
  const IC = ['ic_engel', 'ic_nesne'], nesneSeti = oku('assets/tilesets/ic_nesne.tsj'), engelSeti = oku('assets/tilesets/ic_engel.tsj');
  const karo = (ad) => nesneSeti.tiles.find((t) => t.type === ad), NESNE_GID = engelSeti.tilecount + 1;
  const engel = (tur) => 1 + engelSeti.tiles.find((t) => t.type === tur).id;
  const nesne = (id, ad, a, b, ek) => ({ id, name: '', x: a * 16 + 8 - karo(ad).width / 2, y: b * 16 + 12, width: karo(ad).width, height: karo(ad).height, gid: NESNE_GID + karo(ad).id, ...ek });
  const kat = (name, data) => ({ name, type: 'tilelayer', width: 8, height: 8, data, properties: [{ name: 'collision', type: 'bool', value: true }] });
  const kaya = bos(64).map((v, i) => (i < 8 ? engel('kaya_yuzu') : v)), elle = bos(64); elle[63] = engel('duvar');
  const magara = {
    type: 'map', width: 8, height: 8, tilewidth: 16, tileheight: 16, properties: [{ name: 'uretilenCarpisma', type: 'bool', value: true }],
    tilesets: IC.map((ad, i) => ({ firstgid: i ? NESNE_GID : 1, source: `../tilesets/${ad}.tsj` })),
    layers: [
      { name: 'nesneler', type: 'objectgroup', objects: [nesne(1, 'dikit_b1', 2, 3), nesne(2, 'dikit_o1', 5, 5, { properties: [{ name: 'engel', type: 'string', value: 'duvar' }] }),
        nesne(3, 'dikit_o2', 6, 6, { properties: [{ name: 'engel', type: 'string', value: 'govde' }] })] },
      kat('collision_elle', elle), kat('collision_nesne', bos(64).map((v, i) => (i === 40 ? engel('alcak') : v))), kat('collision_oto', kaya),
    ],
  };
  const { tmj: y, degisen, uyarilar: u } = carpismaYenile(magara, haritaOf(magara));
  const beklenen = bos(64); beklenen[3 * 8 + 2] = engel('alcak'); beklenen[5 * 8 + 5] = engel('duvar');
  ok('5.19a uretilenCarpisma haritasinda nesne engelleri collision_nesne\'ye, ic_engel karolariyla', esit(katman(y, 'collision_nesne').data, beklenen) && degisen === 3, `${degisen} kare`);
  const oteki = (j) => JSON.stringify({ ...j, layers: j.layers.filter((l) => l.name !== 'collision_nesne') });
  ok('5.19b collision_oto, collision_elle ve geri kalani ayni kalir', oteki(y) === oteki(magara));
  ok('5.19c setinde olmayan tur (ic_engel\'de govde yok) uyarilir, yazilmaz', u.length === 1 && u[0].id === 3 && u[0].engel === 'govde', JSON.stringify(u));

  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'harita-magara-')), yol = path.join(kok, 'maps', 'magara.tmj');
  for (const d of ['maps', 'tilesets']) fs.mkdirSync(path.join(kok, d));
  for (const ad of IC) fs.copyFileSync(abs(`assets/tilesets/${ad}.tsj`), path.join(kok, 'tilesets', `${ad}.tsj`));
  fs.writeFileSync(yol, JSON.stringify({ ...magara, properties: [...magara.properties, { name: 'ozet', type: 'string', value: 'abc' }] }));
  const kos = (...ek) => { const r = spawnSync(process.execPath, ['tools/harita-carpisma.js', yol, ...ek], { cwd: ROOT, encoding: 'utf8' }); return { kod: r.status, cikti: `${r.stdout}${r.stderr}`.trim() }; };
  const denetim = kos(), force = kos('--force'), sonra = JSON.parse(fs.readFileSync(yol, 'utf8'));
  ok('5.19d denetim harita:carpisma:force\'u soyler, gen:bolge\'yi degil; uyari gecerli turleri setten yazar', denetim.kod === 0 && /: 3 kare değişecek .*harita:carpisma:force/.test(denetim.cikti)
    && denetim.cikti.includes('duvar, kaya_yuzu, su, alcak'), denetim.cikti);
  ok('5.19e --force ozeti olan bu haritayi atlamaz, yazar', force.kod === 0 && /3 kare yazildi/.test(force.cikti) && esit(katman(sonra, 'collision_nesne').data, beklenen), force.cikti);
  fs.rmSync(kok, { recursive: true, force: true });
}

/* 5.12 - yeni Meadowbrook gelince (Gorev 8) gosterim haritasi sahne olmaktan cikti, test fiksturu kaldi */
const sahneler = oku('data/scenes.json').scenes;
ok('5.12 fikstur dosyasi var, sahne degil', fs.existsSync(abs(HARITA))
  && !sahneler.some((s) => s.id === 'dunya_deneme' || s.map === 'assets/maps/dunya_deneme.tmj'));

/* 5.13 / 5.14 */
const calistir = (komut) => execSync(komut, { cwd: ROOT, encoding: 'utf8' });
const mtime = () => fs.statSync(abs(HARITA)).mtimeMs;
{
  const once = mtime();
  const cikti = calistir('node tools/gen-dunya-deneme.js');
  ok('5.13 --force olmadan yazmaz', cikti.includes('atlandi') && mtime() === once);
  const cikti2 = calistir(`node tools/harita-carpisma.js ${HARITA}`);
  ok('5.14 arac --force olmadan yazmaz', cikti2.includes('kare değişecek') && mtime() === once, cikti2.trim());
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
