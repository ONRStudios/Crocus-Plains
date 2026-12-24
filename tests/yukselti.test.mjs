/**
 * YUKSELTI CARPISMASI ve SINIRIN ISIKLI ON YUZU. Sunucu gerekmez.
 *
 *   3.1 yukselti: ici yurunur, yuz ve ustu / dudak / yan 'alcak', karosuz gecit acik;
 *       sinirin 'duvar'i yukselti yuzunun tasmasiyla 'alcak' olmaz
 *   3.2 'alcak' yurumeyi keser, isigi gecirir
 *   3.3 sinir: kalin bantta on yuz + ustu 'alcak', arkasi 'duvar'; 2 kose kalin bant 'duvar';
 *       haritanin dis halkasi hep 'duvar'
 *   3.4 sinir_deneme: kenar ve isik sizintisi yok; her 'alcak' sinir karesinin arkasinda 'duvar'
 * (3.5 "diger haritalar degismez" tests/sinir.test.mjs'te.)
 * Sentetik haritalar BELLEKTE kurulur, diske yazilmaz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { tileShadowTable } from '../shared/tiles.js';
import { carpismaOto, koseBiti } from '../tools/dunya/harita.js';
import { sizintiBul, isikSizintisiBul } from '../tools/dunya/sizinti.js';
import { sinirId, sinirCoz, guneyeBakar } from '../tools/dunya/sinirDuzen.js';
import { yukseltiId } from '../tools/dunya/bolgeDuzen.js';
import { doluId, ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== YUKSELTI ve SINIR ON YUZU ===\n');

const GOLGELER = tileShadowTable(JSON.parse(fs.readFileSync(abs('data/tile_shadows.json'), 'utf8')));
const defOku = (k) => JSON.parse(fs.readFileSync(abs(`assets/tilesets/${path.basename(k)}`), 'utf8'));
const tilesets = [], defler = {};
{
  let fg = 1;
  for (const ad of ['meadow_zemin', 'sinir_zemin', 'yukselti_zemin', 'meadow_engel']) {
    const source = `../tilesets/${ad}.tsj`;
    defler[source] = defOku(source);
    tilesets.push({ firstgid: fg, source });
    fg += defler[source].tilecount;
  }
}
const FG = { zemin: tilesets[0].firstgid, sinir: tilesets[1].firstgid, yukselti: tilesets[2].firstgid, engel: tilesets[3].firstgid };

/** Kose izgarasi dolu(kx, ky) -> karo katmani; gid(bit) 0 olmayan bit icin. */
function katmanYap(W, H, dolu, gid) {
  const k = Array.from({ length: H + 1 }, (_, y) => Array.from({ length: W + 1 }, (_, x) => dolu(x, y)));
  const d = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bit = koseBiti(k, x, y, Boolean);
    d.push(bit ? gid(bit) : 0);
  }
  return d;
}
const orman = (W, H, dolu) => katmanYap(W, H, dolu, (b) => FG.sinir + sinirId('orman', b, 0));
const yukselti = (W, H, dolu) => katmanYap(W, H, dolu, (b) => FG.yukselti + yukseltiId('cim', b, 0));

/** Haritayi kurar, collision_oto'yu hesaplar; tur(x, y): 'duvar' | 'alcak' | ... | '' */
function kur(W, H, { sinir, yuk } = {}) {
  const sifir = () => new Array(W * H).fill(0);
  const tkatman = (id, name, data, ozel = {}) => ({ id, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...ozel });
  const carpisma = { visible: false, properties: [{ name: 'collision', type: 'bool', value: true }] };
  const tmj = {
    type: 'map', version: '1.10', tiledversion: '1.11.0', orientation: 'orthogonal', renderorder: 'right-down', infinite: false,
    width: W, height: H, tilewidth: 16, tileheight: 16, nextlayerid: 10, nextobjectid: 1, tilesets,
    layers: [
      tkatman(1, 'cim', new Array(W * H).fill(FG.zemin + doluId('cim', 0))),
      tkatman(2, 'yukselti', yuk || sifir()),
      tkatman(3, 'sinir', sinir || sifir()),
      tkatman(4, 'collision_elle', sifir(), carpisma),
      tkatman(5, 'collision_oto', sifir(), carpisma),
    ],
  };
  const yap = () => new TiledMap(tmj, 'assets/maps/_yukselti_sentetik.tmj', { tileShadows: GOLGELER, tilesetDefs: defler });
  const oto = carpismaOto(tmj, yap());
  tmj.layers.find((l) => l.name === 'collision_oto').data = oto;
  return { map: yap(), tur: (x, y) => (oto[y * W + x] ? ENGEL_TURLERI[oto[y * W + x] - FG.engel] : '') };
}
const satir = (h, y, xs) => xs.map((x) => h.tur(x, y) || '-').join(' ');
const hepsi = (h, y, xs, tur) => xs.every((x) => h.tur(x, y) === tur);
const arasi = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

ok('guneyeBakar: ust kose sayisi alttan cok', arasi(0, 15).filter(guneyeBakar).join() === '1,2,3,7,11', arasi(0, 15).filter(guneyeBakar).join());

/* 3.1 / 3.2 - 12x12, yuksek koseler 3..9; guney yuzu 9. satirda, x=6 sutununda karosuz gecit */
{
  const d = yukselti(12, 12, (x, y) => x >= 3 && x <= 9 && y >= 3 && y <= 9);
  d[9 * 12 + 6] = 0;
  const h = kur(12, 12, { yuk: d });
  ok('3.1 duzlugun ici (bit 15) yurunur', arasi(3, 7).every((y) => hepsi(h, y, arasi(3, 8), '')), satir(h, 5, arasi(2, 9)));
  const yuz = [2, 3, 4, 5, 7, 8, 9];
  ok('3.1 guney yuzu ve bir ustu alcak', hepsi(h, 9, yuz, 'alcak') && hepsi(h, 8, yuz, 'alcak'), `${satir(h, 8, yuz)} / ${satir(h, 9, yuz)}`);
  ok('3.1 dudak (kuzey) ve yanlar alcak', hepsi(h, 2, arasi(2, 9), 'alcak') && arasi(3, 7).every((y) => hepsi(h, y, [2, 9], 'alcak')), satir(h, 2, arasi(2, 9)));
  ok('3.1 yanlarin ve dudagin disi acik', hepsi(h, 1, arasi(1, 10), '') && arasi(2, 9).every((y) => hepsi(h, y, [1, 10], '')));
  ok('3.1 karosuz gecit yurunur', h.tur(6, 9) === '' && h.tur(6, 8) === '', satir(h, 9, arasi(4, 8)));
  ok('3.2 alcak yurumeyi keser, isigi gecirir', h.map.isSolidTile(4, 9) && h.map.isSolidTile(4, 8) && !h.map.isOpaqueTile(4, 9) && !h.map.isOpaqueTile(4, 8));

  // Yukselti karosu ve yuzunun tasmasi sinirin ustune binerse duvar kalir
  const hs = kur(12, 12, { sinir: orman(12, 12, (x, y) => y <= 3), yuk: yukselti(12, 12, (x, y) => y >= 1 && y <= 2) });
  ok('3.1 yukselti tasmasi sinirin duvarini alcak yapmaz', hs.tur(5, 0) === 'duvar' && hs.tur(5, 1) === 'duvar' && hs.map.isOpaqueTile(5, 1), `${satir(hs, 0, [5])} / ${satir(hs, 1, [5])}`);
}

/* 3.3 - kuzey kenarina dayali orman bandi; 'kose' = dolu kose satiri sayisi */
{
  const bant = (kose) => kur(10, 12, { sinir: orman(10, 12, (x, y) => y < kose) });
  const xs = arasi(1, 8);                                // 0 ve 9 dis halka
  const h = bant(6);                                     // karo satirlari 0..4 ic, 5 on yuz
  ok('3.3 kalin bant: on yuz ve ustu alcak', hepsi(h, 5, xs, 'alcak') && hepsi(h, 4, xs, 'alcak'), `${satir(h, 4, xs)} / ${satir(h, 5, xs)}`);
  ok('3.3 kalin bant: arkasi duvar', arasi(0, 3).every((y) => hepsi(h, y, xs, 'duvar')));
  ok('3.3 dis halkadaki on yuz duvar kalir (isik kenara varmasin)', [4, 5].every((y) => hepsi(h, y, [0, 9], 'duvar')),
    `${satir(h, 4, [0, 9])} / ${satir(h, 5, [0, 9])}`);
  ok('3.3 kalin bant: isik on yuzu gecer, arkada kesilir', !h.map.isOpaqueTile(4, 5) && !h.map.isOpaqueTile(4, 4) && h.map.isOpaqueTile(4, 3));
  const i = bant(2);
  ok('3.3 2 kose kalin bant tamamen duvar', hepsi(i, 0, xs, 'duvar') && hepsi(i, 1, xs, 'duvar'), `${satir(i, 0, xs)} / ${satir(i, 1, xs)}`);

  // Haritanin ortasindaki kalin bant: yalniz GUNEY yuzu isik alir
  const o = kur(10, 14, { sinir: orman(10, 14, (x, y) => y >= 3 && y <= 8) });   // karo satirlari 2..8
  ok('3.3 kuzey kenari duvar, guney yuzu alcak', hepsi(o, 2, xs, 'duvar') && hepsi(o, 7, xs, 'alcak') && hepsi(o, 8, xs, 'alcak') && hepsi(o, 6, xs, 'duvar'));
}

/* 3.4 - sinir_deneme */
{
  const REL = 'assets/maps/sinir_deneme.tmj';
  const tmj = JSON.parse(fs.readFileSync(abs(REL), 'utf8'));
  const yukle = () => new TiledMap(tmj, REL, { tileShadows: GOLGELER, tilesetDefs: readTilesetDefs(tmj, abs(REL)) });
  const map = yukle();
  const W = map.width, H = map.height;
  const veri = (ad) => tmj.layers.find((l) => l.name === ad).data;
  const karo = (gid) => (gid ? map.tileInfo(gid) : null);
  const tur = (x, y) => (map.inBounds(x, y) ? karo(veri('collision_oto')[y * W + x])?.name || '' : '');
  const sinirKati = (x, y) => {
    const b = map.inBounds(x, y) ? karo(veri('sinir')[y * W + x]) : null;
    const c = b?.tileset?.def?.name === 'sinir_zemin' ? sinirCoz(b.local) : null;
    return !!c && [1, 2, 4, 8].filter((v) => c.bit & v).length >= 2;
  };

  const y = sizintiBul(map);
  ok('3.4 sinir_deneme: yuruyerek kenar sizintisi yok', y.toplam === 0 && y.baslangic > 0, `${y.toplam}`);

  // Batidaki acik su haritanin kenaridir, sinir degil: su isigi gecirir. Yalniz o kenar kareleri haric.
  const acikSu = [];
  for (let ty = 0; ty < H; ty++) if (tur(0, ty) === 'su' && !sinirKati(0, ty)) acikSu.push({ x: 0, y: ty, w: 1, h: 1 });
  const r = isikSizintisiBul(map, acikSu);
  ok('3.4 sinir_deneme: isik sizintisi yok', r.toplam === 0 && r.baslangic > 0,
    `${r.toplam} kare: ${r.kareler.slice(0, 8).map((k) => k.join()).join(' ')} (acik su ${acikSu.length})`);
  const haricsiz = isikSizintisiBul(map);
  ok('3.4 haric verilmezse yalniz acik su kenari sayilir', haricsiz.toplam === acikSu.length && haricsiz.kareler.every(([x]) => x === 0),
    `${haricsiz.toplam} / ${acikSu.length}`);

  let alcak = 0;
  const arkasiz = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (tur(tx, ty) !== 'alcak' || !sinirKati(tx, ty)) continue;
    alcak++;
    let k = ty - 1;
    if (tur(tx, k) === 'alcak' && sinirKati(tx, k)) k--;        // on yuz iki karedir: yuz ve ustu
    if (!(tur(tx, k) === 'duvar' && sinirKati(tx, k))) arkasiz.push(`${tx},${ty}`);
  }
  ok('3.4 her alcak sinir karesinin arkasinda duvar', alcak > 0 && !arkasiz.length, `${alcak} alcak; arkasiz: ${arkasiz.slice(0, 6).join(' ')}`);

  // Bos gecme degil: butun duvarlar alcak olsa isik kenara varir
  veri('collision_oto').forEach((g, i) => { if (g === FG0('duvar')) veri('collision_oto')[i] = FG0('alcak'); });
  function FG0(t) { return tmj.tilesets.find((s) => s.source.endsWith('meadow_engel.tsj')).firstgid + ENGEL_TURLERI.indexOf(t); }
  const d = isikSizintisiBul(yukle(), acikSu);
  ok('3.4 duvarsiz kopyada isik sizintisi yakalanir', d.toplam > 0, `${d.toplam}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
