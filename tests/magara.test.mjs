/**
 * MAGARANIN UC KATI - assets/maps/ic_magara_{1,2,3}.tmj ve ureteci (tools/gen-ic-magara.js): canli ve kaynak
 * sayilari, kapilar, varilirlik, bos yer, varis noktalari, isiklar, ayinin ini, uretec korumasi, tasinan
 * nesnenin engeli. Sunucu gerekmez; dosyaya yazan her sinama gecici klasordedir. ~25 sn (katlar ayni anda uretilir).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { INTERACT_RANGE, PLAYER_HITBOX, PLAYER_SPEED, PORTAL_USE_RANGE } from '../shared/constants.js';
import { Collider, footRect } from '../shared/movement.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';
import { TiledMap } from '../shared/tiledMap.js';
import { spawnAyak } from '../server/game/spawns.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { ozetHesapla } from '../tools/dunya/koruma.js';
import { nesneCarpismasi } from '../tools/dunya/harita.js';
import { topluYaz } from '../tools/dunya/topluYaz.js';
import { hepsiniUret } from '../tools/gen-ic-magara.js';
import { ELLE } from '../tools/ic/magara/elle.js';
import { katKur } from '../tools/ic/magara/harita.js';
import { KATLAR } from '../tools/ic/magara/plan.js';
import { engeller, karolar, koseler } from '../tools/ic/magara/sekil.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (dosya) => JSON.parse(fs.readFileSync(dosya, 'utf8'));
const K = 16, KARO_SN = PLAYER_SPEED / K;                                   // yuruyen oyuncu: 3,9 karo/sn

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const liste = (l) => `${l.length}${l.length ? `: ${l.slice(0, 6).join(' | ')}` : ''}`;
/** Uymayanlarin listesi bos olmali. */
const temiz = (ad, l, ayrinti = '') => ok(ad, !l.length, l.length ? liste(l) : ayrinti);

console.log('=== MAGARANIN UC KATI ===\n');

const dugumler = new Map(oku(abs('data/resource_nodes.json')).nodes.map((n) => [n.id, n]));
const canavarlar = new Map(oku(abs('data/mobs.json')).mobs.map((m) => [m.id, m]));
const KATMANLAR = ['zemin', 'nesneler', 'spawns', 'zones', 'lights', 'collision_elle', 'collision_nesne', 'collision_oto'];
const NUMARALAR = [1, 2, 3], ID = (n) => `ic_magara_${n}`;
/** Bir katin uc dosyasi, assets/ altina gore. */
const DOSYALAR = (n) => [`maps/${ID(n)}.tmj`, `tilesets/${ID(n)}.tsj`, `tilesets/${ID(n)}.png`];

const katman = (tmj, ad) => tmj.layers.find((l) => l.name === ad);
const haritaAc = (tmj, yol) => new TiledMap(tmj, `assets/maps/${path.basename(yol)}`, { tilesetDefs: readTilesetDefs(tmj, yol) });
/** Nesnenin ayagi, px. ic_nesne cizimlerinde ayagin altinda golge kalir (derinlik); oteki setlerde ayak resmin altidir. */
const IC_NESNE = new Set(oku(abs('assets/tilesets/ic_nesne.tsj')).tiles.map((t) => t.type));
const ayagi = (q) => ({ x: q.x, y: q.y - (IC_NESNE.has(q.ad) ? q.derinlik : 0) });
const uzak = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const YAN = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Katin sinamalarda kullanilan butun hali. Yerler px, karolar b * W + a. */
function kur(n) {
  const id = ID(n), yol = abs(`assets/maps/${id}.tmj`), tmj = oku(yol), map = haritaAc(tmj, yol), W = map.width, H = map.height;
  const spawnlar = map.spawns.map((o) => ({ tur: o.kind, gid: o.gid, ...spawnAyak(o) }));
  const canli = spawnlar.filter((s) => canavarlar.has(s.tur)), kaynak = spawnlar.filter((s) => dugumler.has(s.tur));
  // Oyundaki gibi: kaynagin govdesi de yol keser
  const collider = new Collider(map);
  kaynak.forEach((s, i) => { const k = dugumler.get(s.tur).collision; if (k) collider.addBlocker(i + 1, { x: s.x, y: s.y, w: k.w, h: k.h }); });
  /** Oyuncu karonun ortasinda durabilir mi? */
  const durulur = Uint8Array.from({ length: W * H }, (_, i) => {
    const a = i % W, b = Math.floor(i / W);
    return !map.isSolidTile(a, b) && !collider.blocked(...footRect(a * K + 8, b * K + 12, PLAYER_HITBOX)) ? 1 : 0;
  });
  /** Bir ya da cok karodan yurunen yol, karo (dort yon); varilamayan -1. */
  const yuru = (baslar) => {
    const d = new Int32Array(W * H).fill(-1), sira = [];
    const bas = (i, v) => { if (durulur[i] && d[i] < 0) { d[i] = v; sira.push(i); } };
    for (const i of baslar) bas(i, 0);
    for (let s = 0; s < sira.length; s++) for (const v of [1, -1, W, -W]) bas(sira[s] + v, d[sira[s]] + 1);
    return d;
  };
  const no = ({ x, y }) => Math.floor(y / K) * W + Math.floor(x / K);
  const orta = (i) => ({ x: (i % W) * K + 8, y: Math.floor(i / W) * K + 12 });
  const nesneler = nesneleriCoz(map);
  return {
    n, id, tmj, map, W, H, kat: KATLAR[id], elle: ELLE[id], canli, kaynak, collider, durulur, yuru, no, orta, nesneler,
    yol: yuru([no(map.findEntry(ELLE[id].girisler[0].ad))]),
  };
}

const eksik = NUMARALAR.flatMap((n) => DOSYALAR(n)).filter((rel) => !fs.existsSync(abs(`assets/${rel}`)));
temiz('10.0a Uc katin haritasi, karo seti ve resmi depoda', eksik);
if (eksik.length) bitir();
const katlar = NUMARALAR.map(kur);
const [KAT1, KAT2, KAT3] = katlar;

/* --- 10.0 dosyanin duzeni --- */
for (const { n, id, tmj, map, W, H, kat } of katlar) {
  const oz = map.properties, yalnizCarpisma = tmj.layers.filter((l) => (l.properties || []).some((p) => p.name === 'collision' && p.value === true)).map((l) => l.name);
  ok(`10.0b kat ${n} katmanlar sirayla, son ucu carpisma ve gizli`, tmj.layers.map((l) => l.name).join() === KATMANLAR.join()
    && yalnizCarpisma.join() === KATMANLAR.slice(-3).join() && tmj.layers.slice(-3).every((l) => l.visible === false), tmj.layers.map((l) => l.name).join());
  ok(`10.0c kat ${n} harita ozellikleri`, oz.displayName === kat.ad && oz.sceneId === id && oz.ambient === 'indoor' && oz.uretec === 'ic-magara-v1'
    && oz.uretilenCarpisma === true && oz.devredildi === false && oz.ozet === ozetHesapla(tmj), JSON.stringify(oz));
  const kimlikler = tmj.layers.flatMap((l) => l.objects || []).map((o) => o.id);
  ok(`10.0d kat ${n} olcu plandan, nesne numaralari tekil`, W === kat.W && H === kat.H && new Set(kimlikler).size === kimlikler.length
    && tmj.nextobjectid > Math.max(...kimlikler), `${W} x ${H}, ${kimlikler.length} nesne`);
  temiz(`10.0e kat ${n} her nesnenin ve spawn'in resmi var`, [...map.objectLayers.nesneler, ...map.spawns]
    .filter((o) => !o.tile?.image || !fs.existsSync(abs(o.tile.image))).map((o) => `${o.id} ${o.kind}`));

  // Zemin: karo no = yer; boyanan setin karolari dogru adda, yalniz su oynar
  const set = map.tilesets.find((t) => t.def.name === id), tsj = set?.def, zemin = katman(tmj, 'zemin').data;
  const karo = karolar(kat, koseler(kat)), engel = engeller(kat, karo);
  ok(`10.0f kat ${n} zemin: her karo kendi yerindeki resim, set en sonda`, zemin.every((g, i) => g === set.firstgid + i) && map.tilesets.at(-1) === set
    && tsj.columns === W && tsj.imagewidth === W * K && tsj.properties.some((p) => p.name === 'yuzey' && p.value === false));
  const adYanlis = karo.flatMap((satir, b) => [...satir].map((v, a) => {
    const ad = map.tileName(zemin[b * W + a]);
    const beklenen = v === 2 ? ['su_magara'] : v === 3 ? ['magara_ucurum'] : v === 4 ? ['magara_duvar'] : v ? ['magara_zemin'] : ['magara_kaya', 'magara_duvar'];
    return beklenen.includes(ad) ? '' : `${a},${b} ${ad}`;
  })).filter(Boolean);
  temiz(`10.0g kat ${n} karo adlari kayaya, suya ve ucuruma uyar`, adYanlis);
  const oto = katman(tmj, 'collision_oto').data, tur = (g) => (g ? map.tileInfo(g).tileset.def.name === 'ic_engel' && map.tileName(g) : '');
  temiz(`10.0h kat ${n} collision_oto plandaki engeller`, oto.map((g, i) => (tur(g) === engel[i] ? '' : `${i % W},${Math.floor(i / W)} ${tur(g)}`)).filter(Boolean));
  ok(`10.0i kat ${n} collision_nesne nesnelerin tabani, collision_elle bos`, nesneCarpismasi(map).join() === katman(tmj, 'collision_nesne').data.join()
    && katman(tmj, 'collision_nesne').data.some(Boolean) && katman(tmj, 'collision_elle').data.every((g) => g === 0));
  temiz(`10.0j kat ${n} uc karoluk nesne x = n,5'te: engel cizimin altinda ortali`, nesneleriCoz(map)
    .filter((q) => /^(obek|sutun|halat)/.test(q.ad) && Math.abs(q.x / K % 1 - 0.5) > 0.04).map((q) => `${q.ad} ${q.x / K}`));
}

/* --- 10.1 sayilar --- */
{
  const BEKLENEN = [
    { mob_bat: 12, mob_slime: 7, mob_spider: 2, cave_mushroom: 6, glowcap: 5, ore_crystal: 3, ore_stone: 2, ore_copper: 1, ore_coal: 1, fish_spot_cave: 1 },
    { mob_bat: 9, mob_slime: 5, mob_spider: 5, mob_skeleton: 5, cave_mushroom: 3, ore_crystal: 5, ore_copper: 2, ore_coal: 2, ore_stone: 1, glowcap: 2, fish_spot_cave: 1 },
    { mob_bat: 10, mob_slime: 5, mob_spider: 6, mob_skeleton: 4, mob_bear: 1, ore_crystal: 4, ore_copper: 2, ore_stone: 1, ore_coal: 1, glowcap: 2, fish_spot_cave: 2 },
  ];
  const yaz = (s) => Object.keys(s).sort().map((k) => `${k} ${s[k]}`).join(', ');
  katlar.forEach(({ n, map }, i) => {
    const say = {};
    for (const o of map.spawns) say[o.kind] = (say[o.kind] || 0) + 1;
    ok(`10.1a kat ${n} canli ve kaynak sayilari`, yaz(say) === yaz(BEKLENEN[i]), yaz(say));
    ok(`10.1b kat ${n} spawn'lar resimli karo-nesne, nokta degil`, map.spawns.every((o) => o.gid && !o.point && o.tile.tileset.def.name === 'meadow_spawn'));
  });
  const ayi = KAT3.canli.find((s) => s.tur === 'mob_bear');
  ok('10.1c Ayinin evi (100, 90) karosu', Math.floor(ayi.x / K) === 100 && Math.floor(ayi.y / K) === 90, `${ayi.x / K}, ${ayi.y / K}`);
}

/* --- 10.2 girisler ve gecitler (tasarim 5) --- */
{
  // ad, yer (karo), hedef, varis adi, kip, etiket
  const GECITLER = {
    1: [['cikis', 33, 102.5, 'meadowbrook', 'giris_ic_magara_1', 'walk', 'Çık'], ['asagi', 16.5, 25.4, 'ic_magara_2', 'ustten', 'use', 'Halatla in']],
    2: [['yukari', 14.5, 19, 'ic_magara_1', 'alttan', 'use', 'Halata tırman'], ['asagi', 117.5, 93.4, 'ic_magara_3', 'ustten', 'use', 'Halatla in']],
    3: [['yukari', 12.5, 47, 'ic_magara_2', 'alttan', 'use', 'Halata tırman'], ['catlak', 121.3, 81.6, 'ic_magara_1', 'catlaktan', 'use', 'Çatlaktan çık']],
  };
  // ad, yer (karo), baktigi yon
  const GIRISLER = {
    1: [['from_outside', 33, 98.5, 'up'], ['alttan', 16.5, 27.6, 'down'], ['catlaktan', 51, 86, 'down']],
    2: [['ustten', 14.5, 20.4, 'down'], ['alttan', 117.5, 95.6, 'down']],
    3: [['ustten', 12.5, 48.4, 'down']],
  };
  const yakin = (p, x, y) => Math.abs(p.x - x * K) <= 0.5 && Math.abs(p.y - y * K) <= 0.5;
  for (const { n, map, durulur, yol, no, orta } of katlar) {
    const g = map.portals.map((p) => [p.name, p.to, p.toEntry, p.mode, p.label].join('/'));
    ok(`10.2a kat ${n} gecitler tablodaki gibi`, g.join() === GECITLER[n].map(([ad, , , hedef, varis, kip, etiket]) => [ad, hedef, varis, kip, etiket].join('/')).join()
      && GECITLER[n].every(([ad, x, y]) => { const p = map.portals.find((q) => q.name === ad); return yakin({ x: p.cx, y: p.cy }, x, y); }), g.join(' '));
    ok(`10.2b kat ${n} varis noktalari tablodaki gibi`, map.entries.length === GIRISLER[n].length
      && GIRISLER[n].every(([ad, x, y, yon]) => { const e = map.findEntry(ad); return e && yakin(e, x, y) && e.facing === yon; }), map.entries.map((e) => `${e.name} ${e.x / K},${e.y / K}`).join(' '));
    const bas = map.findZone('player_start'), ilk = map.findEntry(GIRISLER[n][0][0]);
    ok(`10.2c kat ${n} player_start ilk varis noktasinda`, bas?.x === ilk.x && bas?.y === ilk.y);
    temiz(`10.2d kat ${n} varis noktalari bos ve yurunur, kapinin icinde degil`, map.entries
      .filter((e) => !durulur[no(e)] || yol[no(e)] < 0 || map.walkPortals.some((p) => p.contains(e.x, e.y))).map((e) => e.name));
    // Kapinin yaninda durulacak karo: E menzili (use) ya da gecidin ici (walk)
    temiz(`10.2e kat ${n} her gecide yuruyerek varilir`, map.portals.filter((p) => ![...yol.keys()].some((i) => yol[i] >= 0
      && (p.mode === 'use' ? uzak(orta(i), { x: p.cx, y: p.cy }) <= PORTAL_USE_RANGE - 4 : p.contains(orta(i).x, orta(i).y)))).map((p) => p.name));
  }
  // Her gecidin hedefi ve varis adi gercek
  const varislar = new Set(katlar.flatMap(({ id, map }) => map.entries.map((e) => `${id}/${e.name}`)));
  temiz('10.2f Katlar arasi her gecidin varis noktasi var', katlar.flatMap(({ map }) => map.portals)
    .filter((p) => p.to.startsWith('ic_magara') && !varislar.has(`${p.to}/${p.toEntry}`)).map((p) => p.name));
  // Catlak: cizimi kaya yuzunde, gecidi onundeki zeminde
  const c = KAT3.nesneler.find((q) => q.ad === 'catlak'), ayak = ayagi(c);
  const { map } = KAT3, [a, b] = [Math.floor(ayak.x / K), Math.floor(ayak.y / K)];
  ok('10.2g Catlak kaya yuzunde durur, onu yurunur', Math.abs(ayak.x - 121.3 * K) <= 1 && ayak.y === 81 * K && map.isSolidTile(a, b - 1) && !map.isSolidTile(a, b)
    && map.tileName(katman(KAT3.tmj, 'collision_oto').data[(b - 1) * KAT3.W + a]) === 'kaya_yuzu', `${ayak.x / K}, ${ayak.y / K}`);
}

/* --- 10.3 varilirlik ve bos kalan yerler --- */
for (const { n, map, W, kat, elle, durulur, yol, kaynak, no, orta, nesneler } of katlar) {
  const acik = [...durulur.keys()].filter((i) => durulur[i]);
  temiz(`10.3a kat ${n} giristen her yurunur kareye varilir`, acik.filter((i) => yol[i] < 0).map((i) => `${i % W},${Math.floor(i / W)}`), `${acik.length} karo`);
  temiz(`10.3b kat ${n} her kaynaga varilir; olta yeri suda, kiyidan erisilir`, kaynak.filter((s) => {
    const suda = map.tileName(map.collisionLayers.at(-1).data[no(s)]) === 'su';
    return suda !== (s.tur === 'fish_spot_cave') || !acik.some((i) => yol[i] >= 0 && uzak(orta(i), s) <= INTERACT_RANGE - 4);
  }).map((s) => `${s.tur} ${s.x / K},${s.y / K}`));

  // Serpilen (elle konmamis) ayakta duran sus: kopru, basamak, basma tasi, inis ve girise 4 karodan yakin olmaz
  const elden = new Set(elle.nesneler.map(([ad, x, y]) => `${ad} ${Math.round(x * K)} ${Math.round(y * K)}`));
  const ayakta = nesneler.map((q) => ({ ad: q.ad, ...ayagi(q) }));
  const serpilen = ayakta.filter((q) => ![0, -1, 1].some((d) => elden.has(`${q.ad} ${Math.round(q.x) + d} ${Math.round(q.y)}`)));
  const bosKalan = [
    ...kat.kopru.map((p) => [p.x, p.y, p.x + p.en, p.y + p.boy]), ...kat.merdiven.map(([x, y, en]) => [x - en / 2, y - 1, x + en / 2, y]),
    ...[...kat.tas, ...map.portals.map((p) => [p.cx / K, p.cy / K]), ...map.entries.map((e) => [e.x / K, e.y / K])].map(([x, y]) => [x, y, x, y]),
  ];
  const kutuya = ([x0, y0, x1, y1], { x, y }) => Math.hypot(Math.max(x0 - x / K, 0, x / K - x1), Math.max(y0 - y / K, 0, y / K - y1));
  temiz(`10.3c kat ${n} serpilen sus kopru, inis ve girisin 4 karo cevresinde yok`, serpilen
    .filter((q) => bosKalan.some((k) => kutuya(k, q) < 4)).map((q) => `${q.ad} ${q.x / K},${q.y / K}`), `${serpilen.length} serpilen, ${elden.size} elle`);
  ok(`10.3d kat ${n} serpilen sus bol: ana harita kadar zengin`, serpilen.length >= 120, `${serpilen.length}`);
}
{
  const { nesneler, map, canli, kaynak } = KAT1;
  const yolda = ({ x, y }) => x >= 31 * K && x < 36 * K && y >= 83 * K && y < 104 * K;
  const katiKaro = [];
  for (let b = 83; b <= 103; b++) for (let a = 31; a <= 35; a++) if (map.isSolidTile(a, b)) katiKaro.push(`${a},${b}`);
  temiz('10.3e Kat 1 giris yolu (31-35, 83-103) bos', [...[...nesneler.map((q) => ({ ad: q.ad, ...ayagi(q) })), ...canli, ...kaynak].filter(yolda).map((q) => q.ad || q.tur), ...katiKaro]);
}

/* --- 10.4 bos yer --- */
for (const { n, W, durulur, yol, yuru, canli, kaynak, orta, elle } of katlar) {
  /** Yere en yakin yurunur karo (kaynak suda, adli yer ucurumda olabilir). */
  const acik = [...durulur.keys()].filter((i) => yol[i] >= 0);
  const enYakin = (p) => acik.reduce((e, i) => (uzak(orta(i), p) < uzak(orta(e), p) ? i : e), acik[0]);
  const ilginc = [...canli, ...kaynak, ...elle.yerler.map(([x, y]) => ({ x: x * K, y: y * K }))].map(enYakin);
  const d = yuru(ilginc), enBos = acik.reduce((e, i) => (d[i] > d[e] ? i : e), acik[0]);
  ok(`10.4 kat ${n} her yerden en yakin adli yere, kaynaga ya da canavara en cok 39 karo`, d[enBos] <= 39 && acik.every((i) => d[i] >= 0),
    `en bos (${enBos % W}, ${Math.floor(enBos / W)}): ${d[enBos]} karo, ${(d[enBos] / KARO_SN).toFixed(1)} sn`);
}

/* --- 10.5 canavarlar, isiklar --- */
/** Canavarin evinden bir oyuncuyu fark edebilecegi en uzak yer: en genis fark etme + dolasma. */
const menzil = (m) => Math.max(m.aggroRange, m.nightBuff?.aggroRange || 0, m.isigaGelir || 0) + m.wanderRadius;
for (const { n, map, W, kat, collider, canli, no, yol, nesneler } of katlar) {
  const susKaro = new Set(nesneler.flatMap((q) => [no({ x: q.x, y: ayagi(q).y - 1 }), ...tabanHucreleri(q).map(([a, b]) => b * W + a)]));
  const evler = canli.map(no);
  temiz(`10.5a kat ${n} canavarin evi bos`, canli.filter((s, i) => map.isSolidTile(evler[i] % W, Math.floor(evler[i] / W)) || susKaro.has(evler[i]) || evler.indexOf(evler[i]) !== i
    || yol[evler[i]] < 0 || collider.blocked(...footRect(s.x, s.y, canavarlar.get(s.tur).collision || { w: 8, h: 6 }))).map((s) => `${s.tur} ${s.x / K},${s.y / K}`));
  // Dikitin dibinden kovalamaya baslayan canavar ona takilip vazgecer: evin cevresindeki sekiz kare de acik
  temiz(`10.5a2 kat ${n} canavarin evinin cevresi acik`, canli.filter((s, i) => [-W, 0, W].some((d) => [-1, 0, 1].some((e) => map.isSolidTile((evler[i] + e) % W, Math.floor((evler[i] + d) / W)))))
    .map((s) => `${s.tur} ${s.x / K},${s.y / K}`));

  const varis = map.entries.map((e) => ({ ad: e.name, en: Math.min(...canli.map((s) => uzak(s, e))), pay: Math.min(...canli.map((s) => uzak(s, e) - menzil(canavarlar.get(s.tur)))) }));
  ok(`10.5b kat ${n} varis noktalari canavarlarin fark etme + dolasma menzilinin disinda`, varis.every((v) => v.pay > 0),
    varis.map((v) => `${v.ad}: en yakin ${(v.en / K).toFixed(1)} karo, pay ${(v.pay / K).toFixed(1)}`).join('; '));

  const isiklar = map.lights.map((l) => ({ tur: l.kind, x: l.x, y: l.y })), kristal = isiklar.filter((l) => l.tur === 'kristal');
  const kaynakKristal = map.spawns.filter((o) => o.kind === 'ore_crystal').map(spawnAyak), agiz = isiklar.filter((l) => l.tur === 'agiz');
  ok(`10.5c kat ${n} her kristalin ayaginda bir kristal isigi`, kristal.length === kaynakKristal.length
    && kaynakKristal.every((s) => kristal.filter((l) => uzak(l, s) < 1).length === 1), `${kristal.length} isik`);
  ok(`10.5d kat ${n} ${n === 1 ? 'tek agiz isigi giriste' : 'agiz isigi yok'}; lights'ta baska tur yok`, agiz.length === (n === 1 ? 1 : 0)
    && (n !== 1 || uzak(agiz[0], { x: 33 * K, y: 102 * K }) <= K) && kristal.length + agiz.length === isiklar.length, `${isiklar.length} isik`);

  const inisler = map.portals.filter((p) => p.mode === 'use').map((p) => ({ ad: p.name, x: p.cx, y: p.cy })), mumlar = nesneler.filter((q) => q.ad === 'mum');
  temiz(`10.5e kat ${n} her inis ve cikisin 2 karo icinde bir mum`, inisler.filter((p) => !mumlar.some((m) => uzak(ayagi(m), p) <= 2 * K)).map((p) => p.ad));
  const buyuk = [...agiz, ...nesneler.filter((q) => q.isik && !['mum', 'mantar'].includes(q.isik))];
  temiz(`10.5f kat ${n} inis ve cikisin yaninda buyuk isik yok`, inisler.filter((p) => buyuk.some((l) => uzak(l, p) < 12 * K)).map((p) => p.ad));
  // Mum yalniz yol gosterir: varis noktasi isiginin (13 px) disinda (tasarim 7.1)
  // Koprunun iki ucu: uzun ekseninin baslari
  const uclar = kat.kopru.flatMap(({ x, y, en, boy }) => (en > boy ? [[x, y, 0, boy], [x + en, y, 0, boy]] : [[x, y, en, 0], [x, y + boy, en, 0]]));
  temiz(`10.5l kat ${n} koprulerin iki ucunda da mum`, uclar.filter(([x, y, en, boy]) => !mumlar.some((m) => {
    const { x: mx, y: my } = ayagi(m);
    return Math.hypot(Math.max(x * K - mx, 0, mx - (x + en) * K), Math.max(y * K - my, 0, my - (y + boy) * K)) <= 2 * K;
  })).map(([x, y]) => `${x},${y}`), `${uclar.length} uc`);
  temiz(`10.5g kat ${n} varis noktasi mumun isiginin disinda`, map.entries.filter((e) => mumlar.some((m) => uzak(ayagi(m), e) < 20)).map((e) => e.name));
}
{
  const yakin = (x, y) => KAT1.canli.filter((s) => uzak(s, { x: x * K, y: y * K }) < 10 * K).map((s) => s.tur);
  temiz('10.5h Avci konaginin atesi ve kat 1 girisinin 10 karo cevresinde canavar yok', [...yakin(53, 83), ...yakin(33, 98.5)]);
  const ates = [KAT1, KAT2].map(({ nesneler }) => nesneler.filter((q) => q.ad === 'kamp_atesi' && q.isik).length);
  ok('10.5i Avci konaginin ve siginagin atesi yanar', ates.join() === '1,1' && uzak(KAT1.nesneler.find((q) => q.ad === 'kamp_atesi'), { x: 53 * K, y: 83 * K }) < 2);
}
{
  /* Ayinin ini (8.3), susler ve kaynaklar yerindeyken: tasmasindaki karolarda duran oyuncuya vurabilecegi yere kendi govdesiyle yuruyebilir mi? */
  const { map, W, collider, durulur, yol, orta } = KAT3, ayi = canavarlar.get('mob_bear'), ADIM = 4;
  const ev = { x: 100 * K + 8, y: 90 * K + 12 }, N = map.pixelWidth / ADIM;
  const gez = (govde) => {
    const gorulen = new Set(), sira = [];
    const bas = (x, y) => {
      const no = (y / ADIM) * N + x / ADIM;
      if (gorulen.has(no) || Math.hypot(x - ev.x, y - ev.y) > ayi.leashRange + 80 || collider.blocked(...footRect(x, y, govde))) return;
      gorulen.add(no); sira.push([x, y]);
    };
    bas(ev.x, ev.y);
    for (let i = 0; i < sira.length; i++) for (const [i2, j2] of YAN) bas(sira[i][0] + i2 * ADIM, sira[i][1] + j2 * ADIM);
    const r = Math.ceil(ayi.attackRange / ADIM) * ADIM;
    const vurur = ({ x, y }) => {
      for (let j = -r; j <= r; j += ADIM) for (let i = -r; i <= r; i += ADIM) {
        if (Math.hypot(i, j) <= ayi.attackRange && gorulen.has(((y + j) / ADIM) * N + (x + i) / ADIM)) return true;
      }
      return false;
    };
    const yakin = [...durulur.keys()].filter((i) => yol[i] >= 0 && uzak(orta(i), ev) <= ayi.leashRange), kacan = yakin.filter((i) => !vurur(orta(i)));
    return { yuzde: 100 * (1 - kacan.length / yakin.length), say: yakin.length, kacan: kacan.map((i) => `${i % W},${Math.floor(i / W)}`), orta: vurur({ x: 96 * K + 8, y: 84 * K + 12 }) };
  };
  const dar = gez(ayi.collision), genis = gez({ w: ayi.collision.w * 2, h: ayi.collision.h * 2 });
  ok('10.5j Ayi suslerle de inindeki karolarin en az %97\'sine vurabilir, (96,84) dahil', dar.yuzde >= 97 && dar.orta, `%${dar.yuzde.toFixed(2)}, ${dar.say} karo, kacan ${liste(dar.kacan)}`);
  ok('10.5k Iki kat genis govde de %97\'ye varir: susler ini daraltmadi', genis.yuzde >= 97 && genis.orta, `%${genis.yuzde.toFixed(2)}, kacan ${liste(genis.kacan)}`);
}

/* --- 10.6 - 10.8 uretec ve arac, gecici klasorde --- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'magara-'));
/** assets/ gibi bir klasor: ortak karo setleri ve istenen katin (katlarin) dosyalari; 0: hicbiri. */
function kopya(ad, n = 1) {
  const kok = path.join(TMP, ad);
  for (const d of ['maps', 'tilesets']) fs.mkdirSync(path.join(kok, d), { recursive: true });
  for (const f of fs.readdirSync(abs('assets/tilesets'))) if (f.endsWith('.tsj') && !f.startsWith('ic_magara')) fs.copyFileSync(abs(`assets/tilesets/${f}`), path.join(kok, 'tilesets', f));
  for (const rel of [n].flat().filter(Boolean).flatMap(DOSYALAR)) fs.copyFileSync(abs(`assets/${rel}`), path.join(kok, rel));
  return kok;
}
const bayt = (kok, n = 1) => DOSYALAR(n).map((rel) => (fs.existsSync(path.join(kok, rel)) ? fs.readFileSync(path.join(kok, rel)).toString('base64') : null));
const asil = (n = 1) => bayt(abs('assets'), n);
const ayniMi = (a, b) => a.every((v, i) => v === b[i]);
const duzenle = (kok, is, n = 1) => { const yol = path.join(kok, DOSYALAR(n)[0]), j = oku(yol); is(j); fs.writeFileSync(yol, `${JSON.stringify(j)}\n`); return j; };
/** Araci calistirir. sirada: arac haritayi okuyup uretime baslayinca bir kez cagrilir (ciktisindaki satirdan anlasilir). */
const kosarken = (sirada, arac, ...arg) => new Promise((tamam) => {
  const p = spawn(process.execPath, [arac, ...arg], { cwd: ROOT });
  let cikti = '';
  p.stdout.on('data', (d) => { cikti += d; if (sirada && cikti.includes('retiliyor')) { sirada(); sirada = null; } });
  p.stderr.on('data', (d) => { cikti += d; });
  p.on('close', (kod) => tamam({ kod, cikti: cikti.trim() }));
});
const kos = (arac, ...arg) => kosarken(null, arac, ...arg);
const URETEC = 'tools/gen-ic-magara.js';
const uretec = (kok, ...arg) => kos(URETEC, '--hedef', kok, '--kat', '1', ...arg);
/** Klasorun butunu: dosyalar icerigiyle. Yarim yazma ya da unutulan gecici dosya burada gorunur. */
const agac = (kok) => fs.readdirSync(kok, { recursive: true }).sort().map((rel) => {
  const yol = path.join(kok, rel);
  return `${rel} ${fs.statSync(yol).isDirectory() ? 'klasor' : crypto.createHash('sha256').update(fs.readFileSync(yol)).digest('hex')}`;
}).join('\n');
/** Resmi bozar: uretec o kata bir sey yazarsa belli olur. */
const resmiBoz = (kok, n) => fs.writeFileSync(path.join(kok, DOSYALAR(n)[2]), 'bozuk resim');
const arac = (...arg) => kos('tools/harita-carpisma.js', ...arg);
const ozetliSay = (j) => j.properties.find((p) => p.name === 'ozet').value === ozetHesapla(j);
/** Nesneyi karo kadar kaydirir; ilk bulunan. */
const tasi = (j, kosul, dx, dy = 0) => { const o = j.layers.flatMap((l) => l.objects || []).find(kosul); o.x += dx * K; o.y += dy * K; return o; };
const ELDEKI = ['nesneler', 'spawns', 'zones', 'lights', 'collision_elle', 'collision_nesne'];
const eldekiler = (j) => JSON.stringify(ELDEKI.map((ad) => { const l = katman(j, ad); return l.data ?? l.objects; }));

const koy = (o, x, y) => { o.x = x * K; o.y = y * K; };
/** Bir nesne, bir canavar ve bir kapi buyuk kayanin icine. */
function kayayaKoy(j) {
  koy(katman(j, 'nesneler').objects.find((o) => o.gid), 60, 90);
  koy(katman(j, 'spawns').objects[0], 61, 91);
  koy(katman(j, 'zones').objects.find((o) => o.name === 'asagi'), 62, 92);
}
/** Bir nesne nehrin ortasina. */
const suyaKoy = (j) => koy(katman(j, 'nesneler').objects.at(-1), 55, 35);

{
  /* Setinde olmayan engel turu: engeli yazilamaz, icinden yurunurdu. katKur bu surecte kosar (5 sn), otekiler sonra */
  const { nesneler } = ELLE.ic_magara_1;
  let ileti = '';
  nesneler.push(['fici', 45, 81, { engel: 'govde' }]);
  try { katKur('ic_magara_1'); } catch (e) { ileti = e.message; } finally { nesneler.pop(); }
  ok('10.6p Engel turu ic_engel\'de olmayan nesneyle kat kurulmaz, Turkce soyler', /fici/.test(ileti) && /govde/.test(ileti) && /engel türü/.test(ileti) && /kaya_yuzu/.test(ileti), ileti);
}

const sinamalar = [
  async function secenekVarken() {
    const kok = kopya('var'), once = bayt(kok), r = await uretec(kok);
    ok('10.6a Dosya varken seceneksiz yazmaz', r.kod === 0 && r.cikti.includes('atlandı') && ayniMi(bayt(kok), once), r.cikti);
  },
  async function yokken() {
    const kok = kopya('yok', 0), r = await uretec(kok);
    ok('10.6b Dosya yokken yazar, depodakiyle bayt bayt ayni', r.kod === 0 && r.cikti.includes('yazıldı') && ayniMi(bayt(kok), asil()), r.cikti);
  },
  async function bozulmamis() {
    const kok = kopya('force');
    resmiBoz(kok, 1);
    const r = await uretec(kok, '--force');
    ok('10.6c --force elle degismemis dosyanin ustune yazar', r.kod === 0 && ayniMi(bayt(kok), asil()), r.cikti);
  },
  async function elleDegismis() {
    const kok = kopya('elle');
    duzenle(kok, (j) => tasi(j, (o) => o.gid, 1));
    const once = bayt(kok), r = await uretec(kok, '--force');
    ok('10.6d Elle degismis haritaya --force yazmaz, Turkce soyler, cikis 1', r.kod === 1 && /elle değiştirilmiş/.test(r.cikti) && ayniMi(bayt(kok), once), r.cikti);
  },
  async function devredilmis() {
    const kok = kopya('devir'), once = duzenle(kok, (j) => {
      j.properties.find((p) => p.name === 'devredildi').value = true;
      tasi(j, (o) => o.gid, 0, 1);
      katman(j, 'collision_elle').data[5] = katman(j, 'collision_oto').data[5];
      katman(j, 'zemin').data.fill(0); katman(j, 'collision_oto').data.fill(0);
    });
    const dosya = bayt(kok), force = await uretec(kok, '--force');
    ok('10.6e Devredilen haritaya --force yazmaz', force.kod === 1 && /devredildi/.test(force.cikti) && ayniMi(bayt(kok), dosya), force.cikti);
    const zemin = await uretec(kok, '--zemin'), j = oku(path.join(kok, DOSYALAR(1)[0])), depo = KAT1.tmj;
    ok('10.6f --zemin devredilen haritada zemini ve collision_oto\'yu yeniler, elle duzenlenene dokunmaz', zemin.kod === 0 && eldekiler(j) === eldekiler(once)
      && ['zemin', 'collision_oto'].every((ad) => katman(j, ad).data.join() === katman(depo, ad).data.join())
      && JSON.stringify(j.properties) === JSON.stringify(once.properties), zemin.cikti);
  },
  async function zeminBozulmamis() {
    const kok = kopya('zemin');
    for (const rel of DOSYALAR(1).slice(1)) fs.rmSync(path.join(kok, rel));
    const r = await uretec(kok, '--zemin');
    ok('10.6g --zemin bozulmamis haritada ozeti gecerli birakir, resmi yeniden yazar', r.kod === 0 && ayniMi(bayt(kok), asil()), r.cikti);
  },
  async function kayada() {
    const kok = kopya('kaya');
    duzenle(kok, (j) => {
      kayayaKoy(j);
      suyaKoy(j);
      // Haritanin eski hali orada kaya bilmiyordu: plan sonradan degismis gibi
      const { data } = katman(j, 'collision_oto');
      for (let b = 86; b < 95; b++) data.fill(0, b * j.width + 57, b * j.width + 66);
    });
    const once = agac(kok), r = await uretec(kok, '--zemin');
    ok('10.6h --zemin yeni kayada kalan nesneyi, canavari ve kapiyi yerleriyle listeler, hicbir dosyaya yazmaz', r.kod === 1 && agac(kok) === once
      && /nesneler.*\(6\d, 89\)/.test(r.cikti) && /spawns.*\(6\d, 90\)/.test(r.cikti) && /asagi.*\(62, 92\)/.test(r.cikti), r.cikti);
    ok('10.6h2 ... suya bilerek konani listelemez', !/\(5\d, 3\d\)/.test(r.cikti), r.cikti);
  },
  async function bilerekKonan() {
    const kok = kopya('bilerek'), once = duzenle(kok, (j) => { kayayaKoy(j); suyaKoy(j); });
    resmiBoz(kok, 1);
    const r = await uretec(kok, '--zemin');
    ok('10.6o --zemin altindaki kaya ve su degismediyse bilerek oraya konana karismaz, yazar', r.kod === 0 && bayt(kok)[2] === asil()[2]
      && eldekiler(oku(path.join(kok, DOSYALAR(1)[0]))) === eldekiler(once), r.cikti);
  },
  /* Uretim ~7 sn surer: o sirada Tiled'da kaydedilen harita ezilmemeli */
  ...['--zemin', '--force'].map((kip, i) => async function uretirkenKaydedilen() {
    const kok = kopya(`sirada${i}`);
    resmiBoz(kok, 1);
    let sonHali = '';
    const r = await kosarken(() => { duzenle(kok, (j) => tasi(j, (o) => o.gid, 2)); sonHali = agac(kok); }, URETEC, '--hedef', kok, '--kat', '1', kip);
    ok(`10.6${'jk'[i]} ${kip} calisirken Tiled'da kaydedilen degisiklik kaybolmaz: durur, Turkce soyler, cikis 1`,
      sonHali !== '' && agac(kok) === sonHali && r.kod === 1 && /çalışırken değişti/.test(r.cikti), r.cikti);
  }),
  async function biriElleDegismis() {
    const kok = kopya('ikikat', [1, 2]);
    resmiBoz(kok, 1);
    duzenle(kok, (j) => tasi(j, (o) => o.gid, 1), 2);
    const once = agac(kok), r = await uretec(kok, '--force', '--kat', '1,2');
    ok('10.6l Kat 1 temiz, kat 2 elle degismis: --force ikisine de yazmaz', r.kod === 1 && agac(kok) === once && /ic_magara_2.*elle değiştirilmiş/.test(r.cikti), r.cikti);
  },
  /* Yazilamayan dosya: yerinde klasor var. Salt okunur dosyanin aksine Windows'ta, Linux'ta ve yonetici icin de ayni */
  ...[
    ['m', 'resminin', 'tilesets/ic_magara_2.png'], ['n', 'haritasinin gecicisinin', 'maps/ic_magara_2.tmj.yazilan'],
  ].map(([harf, neyin, rel]) => async function yazilamayan() {
    const kok = kopya(`engel-${harf}`, [1, 2]), yol = path.join(kok, rel);
    resmiBoz(kok, 1);
    fs.rmSync(yol, { force: true });
    fs.mkdirSync(yol);
    const once = agac(kok), r = await uretec(kok, '--force', '--kat', '1,2');
    ok(`10.6${harf} Kat 2'nin ${neyin} yerinde klasor var: hicbir dosya degismez, gecici dosya kalmaz, Turkce soyler, cikis 1`, r.kod === 1 && agac(kok) === once
      && r.cikti.includes(rel) && /klasör/.test(r.cikti) && /Hiçbir dosya değişmedi/.test(r.cikti) && !/at \w+ \(|EISDIR:|EPERM:/.test(r.cikti), r.cikti);
  }),
  async function yanlisSecenek() {
    const [bilinmeyen, kat] = await Promise.all([kos('tools/gen-ic-magara.js', '--zorla'), kos('tools/gen-ic-magara.js', '--kat', '4')]);
    ok('10.6i Bilinmeyen secenek ve kat yazmaz, soyler', bilinmeyen.kod === 1 && bilinmeyen.cikti.includes('--zorla') && kat.kod === 1 && kat.cikti.includes('1, 2 ya da 3'), `${bilinmeyen.cikti} / ${kat.cikti}`);
  },
  async function tasinanEngel() {
    const kok = kopya('tasi'), yol = path.join(kok, DOSYALAR(1)[0]);
    let eski;
    const once = duzenle(kok, (j) => {
      const map = haritaAc(j, yol), W = map.width, dolu = (a, b) => map.isSolidTile(a, b);
      const karolari = (o) => tabanHucreleri(nesneleriCoz(map).find((q) => q.id === o.id));
      const o = katman(j, 'nesneler').objects.find((q) => map.tileName(q.gid) === 'dikit_b1' && karolari(q).every(([a, b]) => !dolu(a + 3, b)));
      eski = karolari(o).map(([a, b]) => b * W + a);
      o.x += 3 * K;
      katman(j, 'collision_elle').data[7] = map.tilesets.find((t) => t.def.name === 'ic_engel').firstgid;
    });
    const denetim = await arac(yol), dokunulmadi = JSON.stringify(oku(yol)) === JSON.stringify(once), force = await arac(yol, '--force'), sonra = oku(yol);
    const veri = (j) => katman(j, 'collision_nesne').data, turu = haritaAc(sonra, yol);
    ok('10.7a Aracin denetimi degisecek kareleri soyler, yazmaz', denetim.kod === 0 && dokunulmadi && /: [1-9]\d* kare değişecek/.test(denetim.cikti), denetim.cikti);
    ok('10.7b Tasinan dikitin engeli de tasinir', force.kod === 0 && eski.length === 1 && eski.every((i) => veri(once)[i] && !veri(sonra)[i] && veri(sonra)[i + 3]
      && turu.tileName(veri(sonra)[i + 3]) === 'alcak'), force.cikti);
    const digerleri = (j) => JSON.stringify({ ...j, layers: j.layers.filter((l) => l.name !== 'collision_nesne') });
    ok('10.7c Baska hicbir sey degismez (collision_oto ve collision_elle dahil)', digerleri(sonra) === digerleri(once) && !ozetliSay(sonra)
      && veri(sonra).filter((v, i) => v !== veri(once)[i]).length === 2);
    const temizHarita = path.join(kopya('dokunma'), DOSYALAR(1)[0]), metin = fs.readFileSync(temizHarita, 'utf8'), bos = await arac(temizHarita, '--force');
    ok('10.7d Degisen yoksa dosyaya dokunmaz: ozet gecerli kalir', bos.kod === 0 && /0 kare/.test(bos.cikti) && fs.readFileSync(temizHarita, 'utf8') === metin, bos.cikti);
  },
  async function ayniCikti() {
    const [bir, iki] = await Promise.all([hepsiniUret(NUMARALAR.map(ID)), hepsiniUret(NUMARALAR.map(ID))]);
    for (const n of NUMARALAR) {
      const u = [bir, iki].map((r) => { const k = r.find((q) => q.id === ID(n)); return [k.tmj, k.tsj, k.png].map((v) => Buffer.from(v).toString('base64')); });
      ok(`10.8a kat ${n} uretecin ciktisi depodaki dosyalarla ayni`, ayniMi(u[0], asil(n)));
      ok(`10.8b kat ${n} ikinci uretim ayni`, ayniMi(u[0], u[1]));
      const [harita, , resim] = DOSYALAR(n).map((rel) => fs.statSync(abs(`assets/${rel}`)).size);
      ok(`10.8c kat ${n} resim en cok 1 MB, harita en cok 300 KB`, resim <= 1e6 && harita <= 3e5, `${(resim / 1e6).toFixed(2)} MB, ${(harita / 1e3).toFixed(0)} KB`);
    }
  },
];

/* --- 10.9 topluYaz: ya hepsi ya hicbiri --- */
{
  const dosya = (kok, ad) => path.join(kok, ad), oku2 = (yol) => fs.readFileSync(yol, 'utf8');
  /** a ve c eskiden var, b yeni; c harita gibi en sonda. */
  const kur2 = (ad) => {
    const kok = path.join(TMP, `toplu-${ad}`);
    fs.mkdirSync(kok);
    for (const d of ['a', 'c']) fs.writeFileSync(dosya(kok, d), `eski ${d}`);
    return { kok, once: agac(kok), isler: ['a', 'b', 'c'].map((d) => ({ hedef: dosya(kok, d), veri: `yeni ${d}` })) };
  };
  const dene = (isler, secenek) => { try { topluYaz(isler, { goster: path.basename, ...secenek }); return null; } catch (e) { return e; } };
  /** k. ad degistirme (1'den) hata verir; sonrakiler `hep` ise yine verir. */
  const bozuk = (k, hep = false) => {
    let sayi = 0;
    return (eski, yeni) => { if (++sayi === k || (hep && sayi > k)) throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' }); fs.renameSync(eski, yeni); };
  };

  const tam = kur2('tam');
  ok('10.9a Hepsi yazilir, gecici ve yedek dosya kalmaz', dene(tam.isler) === null && fs.readdirSync(tam.kok).join() === 'a,b,c' && tam.isler.every((i) => oku2(i.hedef) === i.veri));
  for (const k of [1, 2, 3]) {
    const y = kur2(`yarim${k}`), e = dene(y.isler, { degistir: bozuk(k) });
    ok(`10.9b ${k}. dosya yerine gecemezse oncekiler geri alinir: hicbir sey degismez`, agac(y.kok) === y.once && e?.constructor === Error
      && e.message.startsWith(`${'abc'[k - 1]} `) && /Hiçbir dosya değişmedi/.test(e.message) && !e.message.includes('EPERM:'), e?.message);
  }
  const kalan = kur2('kalan'), hata = dene(kalan.isler, { degistir: bozuk(3, true) });
  ok('10.9c Geri alinamazsa yeni kalan dosyayi adiyla soyler, eskisini yaninda birakir', /Yeni hali kalan: a \(eskisi: a\.eski\)/.test(hata?.message) && !/Hiçbir dosya değişmedi/.test(hata.message)
    && fs.readdirSync(kalan.kok).join() === 'a,a.eski,c' && oku2(dosya(kalan.kok, 'a')) === 'yeni a' && oku2(dosya(kalan.kok, 'a.eski')) === 'eski a' && oku2(dosya(kalan.kok, 'c')) === 'eski c', hata?.message);
  {
    /* Onceki yazma ikinci ad degistirmede kesildi: a yeni, c eski. z baska bir isin yarim kalani, ayni klasorde */
    const y = kur2('kesilen');
    fs.writeFileSync(dosya(y.kok, 'z.eski'), 'eski z');
    const kod = `import fs from 'node:fs'; import { topluYaz } from ${JSON.stringify(pathToFileURL(abs('tools/dunya/topluYaz.js')).href)}; let n = 0;
      topluYaz(${JSON.stringify(y.isler)}, { degistir: (a, b) => { if (++n === 2) process.exit(7); fs.renameSync(a, b); } });`;
    const kesik = await kos('--input-type=module', '-e', kod), once2 = agac(y.kok), dur2 = dene(y.isler)?.message ?? '';
    ok('10.9d Yarida kesilen yazmadan sonraki calisma durur, hicbir seye dokunmaz', kesik.kod === 7 && oku2(dosya(y.kok, 'a')) === 'yeni a' && oku2(dosya(y.kok, 'c')) === 'eski c'
      && agac(y.kok) === once2 && dur2 !== '', `${kesik.kod} ${kesik.cikti} ${dur2}`);
    ok('10.9d2 ... butun kalanlari adiyla sayar, dosyalarin yarisi yeni olabilir der', ['a.eski', 'c.eski', 'z.eski', 'b.yazilan', 'c.yazilan'].every((ad) => dur2.includes(` ${ad}`))
      && /yarıda kesilmiş/.test(dur2) && /bir kısmı yeni, bir kısmı eski/.test(dur2) && !/Hiçbir dosya değişmedi/.test(dur2), dur2);
    ok('10.9d3 ... ne yapilacagini soyler; asli duran dosyanin (yarim olabilir) yedegini geri koydurmaz', /adından sondaki "\.eski"yi sil/.test(dur2) && /yedekleri sil/.test(dur2)
      && /c\.eski .*değişmemiş/.test(dur2) && !/a\.eski .*değişmemiş/.test(dur2), dur2);
    // Soyleneni yapinca eski haline doner ve arac yeniden calisir
    fs.renameSync(dosya(y.kok, 'a.eski'), dosya(y.kok, 'a'));
    for (const ad of ['c.eski', 'z.eski', 'b.yazilan', 'c.yazilan']) fs.rmSync(dosya(y.kok, ad));
    ok('10.9d4 ... soyleneni yapinca klasor eski halinde, arac yazar', agac(y.kok) === y.once && dene(y.isler) === null && fs.readdirSync(y.kok).join() === 'a,b,c');
  }
  const yalniz = kur2('yalniz');
  fs.writeFileSync(dosya(yalniz.kok, 'b.yazilan'), 'yarim');
  ok('10.9g Yalniz yarim gecici kalmissa (dosyalara gelinmemis) durmaz, ustune yazar', dene(yalniz.isler) === null && fs.readdirSync(yalniz.kok).join() === 'a,b,c' && oku2(dosya(yalniz.kok, 'b')) === 'yeni b');
  for (const [ad, beklenen] of [['baska icerik', Buffer.from('okunan c')], ['yoktu, simdi var', null]]) {
    const d = kur2(`degisen${beklenen ? 1 : 0}`), e = dene([d.isler[0], d.isler[1], { ...d.isler[2], beklenen }]);
    ok(`10.9e Okunduktan sonra degisen dosyada (${ad}) hicbir sey yazmaz`, agac(d.kok) === d.once && /^c .*çalışırken değişti/.test(e?.message), e?.message);
  }
  const ayni = kur2('ayni');
  ok('10.9f Okundugu gibi duran dosya yazilir', dene(ayni.isler.map((i, n) => ({ ...i, beklenen: [Buffer.from('eski a'), null, Buffer.from('eski c')][n] }))) === null && oku2(dosya(ayni.kok, 'c')) === 'yeni c');
}

await Promise.all(sinamalar.map((s) => s().catch((e) => ok(`${s.name} kosmadi`, false, e.stack))));
fs.rmSync(TMP, { recursive: true, force: true });
const kaynaklar = ['tools/gen-ic-magara.js', ...fs.readdirSync(abs('tools/ic/magara')).map((f) => `tools/ic/magara/${f}`)];
temiz('10.8d Kaynakta Math.random yok', kaynaklar.filter((f) => fs.readFileSync(abs(f), 'utf8').includes('Math.random')));
bitir();

function bitir() {
  console.log(`\n${pass} gecti, ${fail} kaldi`);
  process.exit(fail ? 1 : 0);
}
