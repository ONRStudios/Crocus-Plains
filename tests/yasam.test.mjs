/**
 * BUYUK BOLGENIN CANLILARI VE KAYNAKLARI - tools/bolge/yasam.js, assets/maps/meadowbrook_ovasi.tmj. Sunucu gerekmez.
 *
 *   7.1 bolge ve tur basina adetler tasarim tablolariyla (yer dosyalarindakiler dahil, kasabanin ici haric); baska
 *       bolgeye tur sizmaz. Iskelet sayilmaz: hic serpilmez, hep yer dosyasina elle konur
 *   7.2 demir yalniz guney kayaliginda, komur yalniz bati ve guney kayaliginda, ay mantari yalniz uc ormanda; maden
 *       kayalik zeminde, kovan orman kenarinda; meyve, lif ve ot bozkirda ve kayalikta seyrek
 *   7.3 her nokta yurunen karede (olta yeri suda, kiyidan uzanilir); yolda, parselde, kasabada, bir nesnenin ya da baska
 *       bir spawn'in ustunde, varis noktasinin 3 karosunda degil
 *   7.4 baslangictan her noktaya yurunur; kati kaynaklar hicbir yeri kapatmaz
 *   7.5 saldiran her canlinin (gece saldirganlasan dahil) evi guvenli yerlere 24, ana yolun kenarina 12 karodan yakin
 *       degil; iskelette yalniz yol kurali
 *   7.6 hicbir 3 x 3 chunk'ta 100'den cok spawn yok
 *   7.7 kurtlar: buyuk bozkirda ve guney kayaliginda uclu suru, uyeler 2-4 karo arayla, ayni duzlukte; suruler ayri
 *   7.8 kesilen agac bir sus agacinin yerinde; toplam ayni, kasaba ici ayni; yabanda ayni gorunuslu sus agaci yok; irisi
 *       yolu, spawn'i, parseli, yeri ortmez; bitkilerin numarasi (ruzgar fazi) degismez
 *   7.9 yeniden uretim diskteki baytlari verir; islemci suresi ve dosya boyu butcede
 *   7.10 tutturulamayan sayi, yanlis yazilan ad ya da sayi ve yanlis satira yazilan olta yeri uretimi durdurur, nerede ne
 *       oldugu soylenir; CONTENT.md 51
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { CHUNK_PX, INTERACT_RANGE, PLAYER_HITBOX } from '../shared/constants.js';
import { footRect } from '../shared/movement.js';
import { nesneleriCoz, cizimKutusu } from '../shared/nesne.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { spawnAyak } from '../server/game/spawns.js';
import { IC_KAPILAR, TARIF } from '../tools/bolge/tarif.js';
import { yolEgrileri, cikisAcikligi, gecitAcikligi } from '../tools/bolge/arazi.js';
import { UZAKLIK, TEHLIKE_SAYILARI, KAYNAK_SAYILARI, yasamKur } from '../tools/bolge/yasam.js';
import { bolgeKur, bitkiOrtusu, yerNesneleri, yerSpawnlari } from '../tools/gen-bolge.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const REL = 'assets/maps/meadowbrook_ovasi.tmj', { W, H } = TARIF, K = 16;

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const ilk = (liste, n = 6) => `${liste.length}${liste.length ? `: ${liste.slice(0, n).join(' | ')}` : ''}`;

console.log('=== BUYUK BOLGENIN CANLILARI ===\n');

/* ------------------------------------------------------------------ tasarimin iki tablosu (bolum 4 ve 5) */
const BOLGESIZ = 'Bölgesiz', KASABA = 'Kasaba';
const CANLI = {
  'Çayır': { mob_sheep: 30, mob_pig: 24, mob_crow: 22, mob_slime: 26 },
  'Kuzey kayalığı': { mob_crow: 6, mob_slime: 4 },
  [BOLGESIZ]: { mob_sheep: 30, mob_pig: 22, mob_crow: 24, mob_slime: 24 },
  'Kuzey ormanı': { mob_boar: 22, mob_wolf: 10, mob_crow: 6, mob_nightshade: 10 },
  'Doğu ormanı': { mob_boar: 8, mob_wolf: 4, mob_nightshade: 4 },
  'Batı kayalığı': { mob_wolf: 2, mob_crow: 3 },
  'Kuzey bozkırı': { mob_spitter: 24, mob_crow: 6 },
  'Vadi bozkırı': { mob_spitter: 10 },
  'Delta ormanı': { mob_boar: 22, mob_wolf: 8, mob_nightshade: 10 },
  'Büyük bozkır': { mob_wolf: 36, mob_spitter: 50, mob_nightshade: 12 },
  'Güney kayalığı': { mob_wolf: 18, mob_spitter: 32, mob_nightshade: 12 },
};
const ORMANLAR = ['Kuzey ormanı', 'Doğu ormanı', 'Delta ormanı'];
/** [turler, bolgeler, adet]; turler tek satirda toplanir. */
const AGAC_TURLERI = ['tree_oak', 'tree_pine', 'tree_birch'];
const KAYNAK = [
  [AGAC_TURLERI, ['Kuzey ormanı'], 196], [AGAC_TURLERI, ['Doğu ormanı'], 69], [AGAC_TURLERI, ['Delta ormanı'], 118], [AGAC_TURLERI, ['Çayır', BOLGESIZ], 60],
  [['ore_stone'], ['Kuzey kayalığı'], 14], [['ore_stone'], ['Batı kayalığı'], 8], [['ore_stone'], ['Güney kayalığı'], 18],
  [['ore_copper'], ['Kuzey kayalığı'], 8], [['ore_copper'], ['Batı kayalığı'], 6], [['ore_copper'], ['Güney kayalığı'], 12],
  [['ore_coal'], ['Batı kayalığı'], 8], [['ore_coal'], ['Güney kayalığı'], 26], [['ore_iron'], ['Güney kayalığı'], 18],
];
const TOPLAM = { ore_stone: 40, ore_copper: 26, ore_coal: 34, ore_iron: 18, fish_spot_river: 26, hive_wild: 12, glowcap: 40, bush_berry: 60, plant_fiber: 180, herb_patch: 45 };
const KESILEN_TOPLAM = 443, PAY = 0.15, tutar = (n, hedef) => Math.abs(n - hedef) <= hedef * PAY;

/* ------------------------------------------------------------------ yukleme */
const metin = fs.readFileSync(abs(REL), 'utf8'), tmj = JSON.parse(metin);
const map = new TiledMap(tmj, REL, { tilesetDefs: readTilesetDefs(tmj, abs(REL)) });
const katman = (ad) => tmj.layers.find((l) => l.name === ad), nesneler = nesneleriCoz(map);
const TANIM = Object.fromEntries([['mobs', 'mobs'], ['resource_nodes', 'nodes'], ['stations', 'stations'], ['npcs', 'npcs']].flatMap(([d, a]) => oku(`data/${d}.json`)[a].map((t) => [t.id, t])));

const icinde = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [e, f] = p[j]; if ((b > y) !== (f > y) && x < (e - a) * (y - b) / (f - b) + a) c = !c; } return c; };
const bolgesi = (x, y) => (icinde(TARIF.kasaba.sinir, x, y) ? KASABA : TARIF.tehlike.find((t) => icinde(t.sinir, x, y))?.ad ?? BOLGESIZ);
const karoAdi = (ad, x, y) => { const g = katman(ad).data[y * W + x]; return g ? map.tileInfo(g) : null; };
const bit = (ad, x, y) => (karoAdi(ad, x, y)?.local ?? 0) % 16;

/** Butun spawn'lar oyunun okudugu gibi: tur, ayak (px), karesi, bolgesi. */
const spawnlar = map.spawns.map((o) => { const { x, y } = spawnAyak(o); return { id: o.id, tur: o.kind, def: TANIM[o.kind], x, y, tx: Math.floor(x / K), ty: Math.floor((y - 1) / K), kutu: { x: x - o.width / 2, y: y - o.height, w: o.width, h: o.height }, bolge: bolgesi(x / K, y / K) }; });
const yeri = (s) => `${s.tur} ${s.tx},${s.ty}`;
/** Kasabanin ve yerlerin spawn'lari basta durur; gerisi serpilendir. */
const sonSabit = Math.max(...katman('plots').objects.map((o) => o.id)) + yerSpawnlari().length, sabitSayisi = spawnlar.findIndex((s) => s.id > sonSabit);
const serpilen = sabitSayisi < 0 ? [] : spawnlar.slice(sabitSayisi), sabit = spawnlar.slice(0, spawnlar.length - serpilen.length);
const yabanda = spawnlar.filter((s) => s.bolge !== KASABA), say = (turler, bolgeler) => yabanda.filter((s) => turler.includes(s.tur) && (!bolgeler || bolgeler.includes(s.bolge))).length;

/* ------------------------------------------------------------------ 7.1 */
{
  ok('7.1 on tehlike bolgesi tarifte, duzeyi 1-4', TARIF.tehlike.length === 10 && Object.keys(CANLI).every((ad) => ad === BOLGESIZ || TARIF.tehlike.some((t) => t.ad === ad)) && TARIF.tehlike.every((t) => t.duzey >= 1 && t.duzey <= 4 && t.sinir.length > 3));
  /** Toplam eksik olamaz; yer dosyasina elle eklenen bir kaynak fazlasi olur (en cok %15). */
  const dolu = (turler, n) => say(turler) >= n && tutar(say(turler), n);
  const sapan = Object.entries(CANLI).flatMap(([bolge, l]) => Object.entries(l).filter(([tur, n]) => !tutar(say([tur], [bolge]), n)).map(([tur, n]) => `${bolge} ${tur} ${say([tur], [bolge])}/${n}`));
  ok('7.1 bolge ve tur basina canli sayisi tablodaki gibi (+-%15)', !sapan.length, ilk(sapan, 12));
  const sizan = yabanda.filter((s) => s.tur.startsWith('mob_') && s.tur !== 'mob_skeleton' && !CANLI[s.bolge][s.tur]).map((s) => `${s.bolge} ${yeri(s)}`);
  ok('7.1 hicbir canli tablonun disindaki bir bolgede degil', !sizan.length, ilk(sizan));
  const kaynak = KAYNAK.filter(([t, b, n]) => !tutar(say(t, b), n)).map(([t, b, n]) => `${b.join('+')} ${t[0]} ${say(t, b)}/${n}`);
  ok('7.1 bolge basina agac ve maden sayisi tablodaki gibi (+-%15)', !kaynak.length, ilk(kaynak, 12));
  ok(`7.1 kesilen agac ${KESILEN_TOPLAM}`, dolu(AGAC_TURLERI, KESILEN_TOPLAM), `${say(AGAC_TURLERI)}`);
  const orman = ORMANLAR.map((b) => AGAC_TURLERI.map((t) => say([t], [b]) / say(AGAC_TURLERI, [b])));
  ok('7.1 ormanlarda mese %50, cam %30, hus %20', orman.every((p) => p.every((v, i) => Math.abs(v - [0.5, 0.3, 0.2][i]) < 0.03)), JSON.stringify(orman.map((p) => p.map((v) => Math.round(v * 100)))));
  const toplam = Object.entries(TOPLAM).filter(([t, n]) => !dolu([t], n)).map(([t, n]) => `${t} ${say([t])}/${n}`);
  ok('7.1 maden, olta, kovan, ay mantari, meyve, lif ve ot toplamlari tutar', !toplam.length, ilk(toplam, 12));
  // Golun kiyisi gurultuyle girintili: elipsin biraz disi da golundur
  const golde = (s, [a, b, p, q]) => Math.hypot((s.x / K - a) / p, (s.y / K - b) / q) < 1.3, olta = yabanda.filter((s) => s.tur === 'fish_spot_river'), golsuz = olta.filter((s) => !TARIF.goller.some((g) => golde(s, g)));
  const gol = TARIF.goller.map((g) => olta.filter((s) => golde(s, g)).length);
  ok('7.1 olta yeri: kuzey golu 5, guney golu 6, nehirler 15', [...gol, golsuz.length].every((n, i) => n >= [5, 6, 15][i]), `${gol}, ${golsuz.length}`);
}

/* ------------------------------------------------------------------ 7.2 */
const doga = (x, y) => karoAdi('doga', x, y)?.name ?? 'cayir';
{
  const disinda = (tur, ...bolgeler) => yabanda.filter((s) => s.tur === tur && !bolgeler.includes(s.bolge)).map((s) => `${s.bolge} ${yeri(s)}`);
  const kacak = [...disinda('ore_iron', 'Güney kayalığı'), ...disinda('ore_coal', 'Batı kayalığı', 'Güney kayalığı'), ...disinda('glowcap', ...ORMANLAR), ...['ore_stone', 'ore_copper'].flatMap((t) => disinda(t, 'Kuzey kayalığı', 'Batı kayalığı', 'Güney kayalığı'))];
  ok('7.2 demir guneyde, komur batida ve guneyde, ay mantari uc ormanda, tas ve bakir kayalikta', !kacak.length, ilk(kacak));
  ok('7.2 ay mantari uc ormanin ucunde de var', ORMANLAR.every((b) => say(['glowcap'], [b]) >= 3), ORMANLAR.map((b) => say(['glowcap'], [b])).join());
  const yersiz = serpilen.filter((s) => (s.tur.startsWith('ore_') && doga(s.tx, s.ty) !== 'kayalik') || (s.tur === 'glowcap' && doga(s.tx, s.ty) !== 'orman_taban')).map(yeri);
  ok('7.2 serpilen maden kayalik zeminde, ay mantari orman tabaninda', serpilen.length > 0 && !yersiz.length, ilk(yersiz));
  const kenarda = ({ tx, ty }) => { let ic = 0, dis = 0; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (doga(tx + a, ty + b) === 'orman_taban') ic++; else dis++; return ic > 0 && dis > 0; };
  const derinde = serpilen.filter((s) => s.tur === 'hive_wild' && !kenarda(s)).map(yeri);
  ok('7.2 yaban kovani orman kenarinda', say(['hive_wild']) > 0 && !derinde.length, ilk(derinde));
  // Yogunluk: karo basina toplanan, corak (bozkir, kayalik) ile yesil (cayir, orman)
  const alan = { corak: 0, yesil: 0 }, adet = { corak: 0, yesil: 0 }, tarafi = (x, y) => (['bozkir', 'kayalik'].includes(doga(x, y)) ? 'corak' : 'yesil');
  for (let i = 0; i < W * H; i++) if (!map.collision[i]) alan[tarafi(i % W, Math.floor(i / W))]++;
  for (const s of yabanda) if (['bush_berry', 'plant_fiber', 'herb_patch'].includes(s.tur)) adet[tarafi(s.tx, s.ty)]++;
  const oran = adet.corak / alan.corak / (adet.yesil / alan.yesil);
  ok('7.2 meyve, lif ve ot her yerde, bozkirda ve kayalikta en cok yarisi kadar sik', adet.corak >= 5 && oran <= 0.5, `corak ${adet.corak}, yesil ${adet.yesil}, oran ${oran.toFixed(2)}`);
}

/* ------------------------------------------------------------------ yurunurluk */
const yurunur = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !map.collision[y * W + x];
const kareleri = ([l, t, r, b]) => { const k = []; for (let y = Math.floor(t / K); y * K < b; y++) for (let x = Math.floor(l / K); x * K < r; x++) k.push([x, y]); return k; };
/** Oyuncuyu durduran duragan spawn'larin (agac, maden, kovan, istasyon) kareleri. */
const durduran = spawnlar.filter((s) => s.def.collision && !s.tur.startsWith('mob_')), kapali = new Set(durduran.flatMap((s) => kareleri(footRect(s.x, s.y, s.def.collision)).map(([x, y]) => y * W + x)));
function yayil(x, y, engel = new Set(), enCok = Infinity) {
  const gor = new Map([[y * W + x, 0]]), sira = [y * W + x];
  for (let i = 0; i < sira.length; i++) {
    const a = sira[i] % W, b = Math.floor(sira[i] / W), adim = gor.get(sira[i]) + 1;
    if (adim > enCok) break;
    for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) { const k = d * W + c; if (yurunur(c, d) && !gor.has(k) && !engel.has(k)) { gor.set(k, adim); sira.push(k); } }
  }
  return gor;
}
const bas = map.findZone('player_start'), basKare = [Math.floor(bas.x / K), Math.floor(bas.y / K)];
const acikken = yayil(...basKare), varilan = yayil(...basKare, kapali);
/** Oyuncunun varilan bir karede durup noktaya en cok ne kadar yaklastigi (px; ayak kutusu karede kalir). */
const enYakin = (s) => {
  let en = Infinity;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
    const x = s.tx + a, y = s.ty + b;
    if (!varilan.has(y * W + x)) continue;
    const px = Math.max(x * K + PLAYER_HITBOX.w / 2, Math.min((x + 1) * K - PLAYER_HITBOX.w / 2, s.x)), py = Math.max(y * K + PLAYER_HITBOX.h, Math.min((y + 1) * K - 0.01, s.y));
    en = Math.min(en, Math.hypot(px - s.x, py - s.y));
  }
  return en;
};

/* ------------------------------------------------------------------ 7.3 */
const yolKare = (x, y) => katman('yol').data[y * W + x] || katman('tas_yol').data[y * W + x];
const yerdeki = new Set(yerNesneleri().map((n) => `${n.ad} ${n.x * K} ${n.y * K}`)), yerden = nesneler.filter((n) => yerdeki.has(`${n.ad} ${n.x} ${n.y}`));
{
  const oltaMi = (s) => s.tur === 'fish_spot_river', kuru = serpilen.filter((s) => !oltaMi(s));
  const kati = kuru.filter((s) => !kareleri(footRect(s.x, s.y, s.def.collision ?? { w: 4, h: 4 })).every(([x, y]) => yurunur(x, y))).map(yeri);
  ok('7.3 serpilen her nokta yurunen karede, kutusu hicbir engele degmez', kuru.length > 1000 && !kati.length, `${kuru.length} nokta; ${ilk(kati)}`);
  const islak = kuru.filter((s) => ['su', 'derin', 'kum'].some((ad) => katman(ad).data[s.ty * W + s.tx])).map(yeri);
  ok('7.3 karadaki hicbir nokta suda ya da kumda degil', !islak.length, ilk(islak));
  const karada = spawnlar.filter(oltaMi).filter((s) => bit('su', s.tx, s.ty) !== 15).map(yeri), uzak = spawnlar.filter(oltaMi).filter((s) => enYakin(s) > INTERACT_RANGE - 2).map((s) => `${yeri(s)} ${enYakin(s).toFixed()} px`);
  ok('7.3 her olta yeri suda, varilan kiyidan uzanilir', !karada.length && !uzak.length, `karada ${ilk(karada)}; uzak ${ilk(uzak)}`);
  const yolda = serpilen.filter((s) => yolKare(s.tx, s.ty)).map(yeri), parselde = serpilen.filter((s) => TARIF.parseller.some(([a, b]) => s.tx >= a && s.tx < a + 20 && s.ty >= b && s.ty < b + 20)).map(yeri), kasabada = serpilen.filter((s) => s.bolge === KASABA).map(yeri);
  ok('7.3 yolda, parselde, kasabanin icinde nokta yok', !yolda.length && !parselde.length && !kasabada.length, `yolda ${ilk(yolda)}; parselde ${ilk(parselde)}; kasabada ${ilk(kasabada)}`);
  // Varis noktalari: arabanin bir karo guneyi, kasabanin kapi ve girisleri, uc cikisin onu
  const varis = [...spawnlar.filter((s) => s.tur === 'station_coach').map((s) => [s.x / K, s.y / K + 1]), ...map.portals.map((p) => [p.cx / K, p.cy / K]), ...map.entries.map((e) => [e.x / K, e.y / K]), ...TARIF.cikislar.map((c) => { const { on } = cikisAcikligi(TARIF, c); return [on.x + 0.5, on.y + 0.5]; })];
  const dibinde = serpilen.filter((s) => varis.some(([x, y]) => Math.hypot(s.x / K - x, s.y / K - y) < UZAKLIK.kapi)).map(yeri);
  ok('7.3 varis noktasinin ve kapinin 3 karosunda nokta yok', UZAKLIK.kapi === 3 && varis.length > 10 && !dibinde.length, ilk(dibinde));
  // Yerin nesnesi: noktanin ayagi hicbir resmin icinde degil
  const ustunde = serpilen.filter((s) => yerden.some((n) => { const k = cizimKutusu(n); return s.x > k.x && s.x < k.x + k.w && s.y > k.y && s.y <= k.y + k.h; })).map(yeri);
  ok('7.3 hicbir nokta bir yer nesnesinin ustunde ya da altinda degil', yerden.length > 500 && !ustunde.length, ilk(ustunde));
  const yakin = serpilen.filter((s) => spawnlar.some((q) => q !== s && Math.hypot(q.x - s.x, q.y - s.y) < 1.5 * K && !(AGAC_TURLERI.includes(s.tur) && AGAC_TURLERI.includes(q.tur)))).map(yeri);
  ok('7.3 iki spawn ust uste degil (1.5 karo; yan yana agaclar haric)', !yakin.length, ilk(yakin));
  // Toplanan sey agac tacinin ardinda kalmasin, onunde cicek, ot bitmesin
  const topla = serpilen.filter((s) => s.def.skill && !AGAC_TURLERI.includes(s.tur)), agac = nesneler.filter((n) => n.soluk);
  const orten = topla.filter((s) => agac.some((n) => { const k = cizimKutusu(n); return n.y > s.y && s.x > k.x && s.x < k.x + k.w && s.y - 5 > k.y; })).map(yeri);
  ok('7.3 toplanan hicbir sey agac tacinin ardinda degil', topla.length > 300 && !orten.length, ilk(orten));
  const binen = topla.filter((s) => nesneler.some((n) => n.x > s.kutu.x && n.x < s.kutu.x + s.kutu.w && n.y > s.kutu.y && n.y <= s.kutu.y + s.kutu.h)).map(yeri);
  ok('7.3 toplanan hicbir seyin resminde bitki bitmez', !binen.length, ilk(binen));
}

/* ------------------------------------------------------------------ 7.4 */
{
  const kopuk = serpilen.filter((s) => (s.def.collision && !s.tur.startsWith('mob_')) || s.tur === 'fish_spot_river' ? enYakin(s) > INTERACT_RANGE - 2 : !varilan.has(s.ty * W + s.tx)).map(yeri);
  ok('7.4 baslangictan her noktaya yurunur (agaca, madene, kovana, olta yerine uzanilir)', serpilen.length > 1000 && !kopuk.length, ilk(kopuk));
  const kapanan = [...acikken.keys()].filter((i) => !varilan.has(i) && !kapali.has(i)).map((i) => `${i % W},${Math.floor(i / W)}`);
  ok('7.4 agac, maden ve kovanlar varilan hicbir kareyi kapatmaz', !kapanan.length, ilk(kapanan));
}

/* ------------------------------------------------------------------ 7.5 */
{
  const saldiran = spawnlar.filter((s) => s.tur.startsWith('mob_') && [s.def.temperament, s.def.nightBuff?.temperament].includes('aggressive')), turler = [...new Set(saldiran.map((s) => s.tur))].sort();
  ok('7.5 saldiranlar: yaban domuzu, golge, iskelet, balcik, puskurten, kurt', turler.join() === 'mob_boar,mob_nightshade,mob_skeleton,mob_slime,mob_spitter,mob_wolf', turler.join());
  const dogruya = (x, y, [a, b], [c, d]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
  const cokgene = (x, y, p) => (icinde(p, x, y) ? 0 : Math.min(...p.map((q, i) => dogruya(x, y, q, p[(i + 1) % p.length]))));
  const guvenli = [...spawnlar.filter((s) => s.tur.startsWith('npc_') || s.tur === 'station_coach').map((s) => [s.tur, s.x / K, s.y / K]), ...nesneler.filter((n) => n.isik === 'firepit').map((n) => ['kamp', n.x / K, n.y / K])];
  const yakin = saldiran.filter((s) => s.tur !== 'mob_skeleton').flatMap((s) => {
    const x = s.x / K, y = s.y / K, l = [['kasaba', cokgene(x, y, TARIF.kasaba.sinir)], ...TARIF.parseller.map(([a, b]) => ['parsel', Math.hypot(Math.max(a - x, 0, x - a - 20), Math.max(b - y, 0, y - b - 20))]), ...guvenli.map(([ad, a, b]) => [ad, Math.hypot(a - x, b - y)])];
    const [ad, d] = l.reduce((p, q) => (q[1] < p[1] ? q : p));
    return d < 24 ? [`${yeri(s)} ${ad} ${d.toFixed(1)}`] : [];
  });
  ok('7.5 kasaba, parsel, durak, kamp ve insandan en az 24 karo', UZAKLIK.guvenli === 24 && saldiran.length > 250 && guvenli.length > 12 && !yakin.length, `${saldiran.length} canli; ${ilk(yakin)}`);
  // Ana yolun cizilmis kareleri: toprak ve tas yolun egrisine yakin yol karolari (patika ve kasaba sokagi haric)
  const anaYol = new Set(yolEgrileri(TARIF).filter((e) => ['toprak', 'tas'].includes(e.tur)).flatMap((e) => e.noktalar.flatMap(([a, b]) => { const l = [], r = Math.ceil(e.yari) + 1; for (let y = Math.floor(b) - r; y <= b + r; y++) for (let x = Math.floor(a) - r; x <= a + r; x++) if (x >= 0 && y >= 0 && x < W && y < H && yolKare(x, y) && Math.hypot(x + 0.5 - a, y + 0.5 - b) <= e.yari + 1) l.push(y * W + x); return l; })));
  const yolda = saldiran.flatMap((s) => {
    const x = s.x / K, y = s.y / K;
    for (let b = -13; b <= 13; b++) for (let a = -13; a <= 13; a++) { const p = s.tx + a, q = s.ty + b; if (p < 0 || q < 0 || p >= W || !anaYol.has(q * W + p)) continue; const d = Math.hypot(Math.max(p - x, 0, x - p - 1), Math.max(q - y, 0, y - q - 1)); if (d < 12) return [`${yeri(s)} ${d.toFixed(1)}`]; }
    return [];
  });
  ok('7.5 ana yolun kenarindan en az 12 karo (iskelet dahil)', UZAKLIK.yolKenari === 12 && anaYol.size > 4000 && !yolda.length, `${anaYol.size} yol karesi; ${ilk(yolda)}`);
}

/* ------------------------------------------------------------------ 7.6 */
{
  const chunk = new Map();
  for (const { x, y } of spawnlar) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = `${Math.floor(x / CHUNK_PX) + a},${Math.floor(y / CHUNK_PX) + b}`; chunk.set(k, (chunk.get(k) ?? 0) + 1); }
  const sirali = [...chunk].sort((a, b) => b[1] - a[1]);
  ok('7.6 hicbir 3 x 3 chunk\'ta 100\'den cok spawn yok', sirali[0][1] <= 100, `en kalabaliklar ${sirali.slice(0, 10).map(([k, n]) => `${k}: ${n}`).join(' | ')}`);
}

/* ------------------------------------------------------------------ 7.7 */
{
  const kurtlar = yabanda.filter((s) => s.tur === 'mob_wolf'), ara = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / K, gruplar = [], gorulen = new Set();
  for (const k of kurtlar) {
    if (gorulen.has(k)) continue;
    const g = [k]; gorulen.add(k);
    for (const a of g) for (const b of kurtlar) if (!gorulen.has(b) && ara(a, b) <= 7) { gorulen.add(b); g.push(b); }     // 7 karo: pack 112 px
    gruplar.push(g);
  }
  const boylari = (bolge) => gruplar.filter((g) => g[0].bolge === bolge).map((g) => g.length).sort(), hepsi = (bolge, n) => boylari(bolge).length > 0 && boylari(bolge).every((v) => v === n);
  ok('7.7 buyuk bozkirda ve guney kayaliginda kurtlar uclu surude', hepsi('Büyük bozkır', 3) && hepsi('Güney kayalığı', 3), `${boylari('Büyük bozkır')}; ${boylari('Güney kayalığı')}`);
  ok('7.7 dogu ve delta ormaninda ikili, kuzey ormaninda tek ve ikili', hepsi('Doğu ormanı', 2) && hepsi('Delta ormanı', 2) && [...new Set(boylari('Kuzey ormanı'))].join() === '1,2', `${boylari('Doğu ormanı')}; ${boylari('Delta ormanı')}; ${boylari('Kuzey ormanı')}`);
  // Katlar yalniz gecitlerden bagli: gecitlere basmadan varilan uye ayni duzluktedir
  const gecitsiz = new Set([...kapali, ...TARIF.gecitler.flatMap((g) => gecitAcikligi(g).kareler).map(([x, y]) => y * W + x)]);
  const bozuk = gruplar.flatMap((g) => g.flatMap((a, i) => g.slice(i + 1).filter((b) => ara(a, b) < 2 || ara(a, b) > 4 || !yayil(a.tx, a.ty, gecitsiz, 12).has(b.ty * W + b.tx)).map((b) => `${yeri(a)} - ${yeri(b)} ${ara(a, b).toFixed(1)}`)));
  ok('7.7 suru uyeleri 2-4 karo arayla, ayni duzlukte, birbirine en cok 12 adim', !bozuk.length, ilk(bozuk));
  const dip = gruplar.flatMap((g, i) => gruplar.slice(i + 1).filter((h) => g.some((a) => h.some((b) => ara(a, b) < 20))).map((h) => `${yeri(g[0])} - ${yeri(h[0])}`));
  ok('7.7 ayri suruler en az 20 karo arayla', gruplar.length > 20 && !dip.length, `${gruplar.length} grup; ${ilk(dip)}`);
}

/* ------------------------------------------------------------------ 7.8 */
{
  const AGAC = /^(agac_|cam$|cam_buyuk$|hus|sogut$|yaban_mese|akasya|kuru_agac)/, IRISI = { cam: 'cam_buyuk', hus: 'hus2', agac_mese: 'yaban_mese' }, KESILEN = { tree_oak: ['agac_mese', 'yaban_mese'], tree_pine: ['cam'], tree_birch: ['hus'] };
  const once = bitkiOrtusu(), oz = (x, y) => `${Math.round(x * K)} ${Math.round(y * K)}`, ilkBitki = nesneler.findIndex((n) => n.ad === once[0].ad && oz(n.x / K, n.y / K) === oz(once[0].x, once[0].y));
  const bitkiler = nesneler.slice(ilkBitki), simdi = new Map(bitkiler.map((n) => [oz(n.x / K, n.y / K) + (AGAC.test(n.ad) ? ' agac' : ''), n])), agacta = new Map(serpilen.filter((s) => AGAC_TURLERI.includes(s.tur)).map((s) => [oz(s.x / K, s.y / K), s]));
  const onceki = once.filter((b) => AGAC.test(b.ad)), kalan = bitkiler.filter((n) => AGAC.test(n.ad)), kayip = [], yanlis = [], irilesen = [];
  for (const b of onceki) {
    const s = agacta.get(oz(b.x, b.y)), n = simdi.get(`${oz(b.x, b.y)} agac`), kasabada = icinde(TARIF.kasaba.sinir, b.x, b.y);
    if (!s === !n) { kayip.push(`${b.ad} ${b.x},${b.y}`); continue; }
    if (s ? kasabada || !KESILEN[s.tur].includes(b.ad) : n.ad !== (kasabada ? b.ad : IRISI[b.ad] ?? b.ad)) yanlis.push(`${b.ad} ${b.x.toFixed(1)},${b.y.toFixed(1)} -> ${s?.tur ?? n.ad}`);
    if (n && n.ad !== b.ad) irilesen.push(n);
  }
  ok('7.8 her sus agacinin yerinde ya kendisi, ya irisi, ya kesilen agac; toplam ayni', onceki.length > 4000 && !kayip.length && kalan.length + agacta.size === onceki.length, `${onceki.length} = ${kalan.length} sus + ${agacta.size} kesilen; ${ilk(kayip)}`);
  ok('7.8 kesilen agac kendi turunun yerinde, kasaba ici degismez', agacta.size > 0 && !yanlis.length, ilk(yanlis));
  const benzer = kalan.filter((n) => IRISI[n.ad] && !icinde(TARIF.kasaba.sinir, n.x / K, n.y / K)).map((n) => `${n.ad} ${(n.x / K).toFixed()},${(n.y / K).toFixed()}`);
  ok('7.8 yabanda sus cam, hus, agac_mese kalmadi', !benzer.length, ilk(benzer));

  // Iri resmin altinda: duragan spawn ya da yer nesnesinin ayagi, parsel, yolun ortasi
  const altta = [...spawnlar.filter((s) => !s.tur.startsWith('mob_') && !AGAC_TURLERI.includes(s.tur)).map((s) => [s.tur, s.x, s.y - 4]), ...yerden.map((n) => [n.ad, n.x, n.y - 1]), ...yolEgrileri(TARIF).flatMap((e) => e.noktalar.map(([x, y]) => [e.ad, x * K, y * K]))];
  const kova = new Map();
  for (const q of altta) { const k = `${Math.floor(q[1] / 64)},${Math.floor(q[2] / 64)}`; if (!kova.has(k)) kova.set(k, []); kova.get(k).push(q); }
  const orten = irilesen.flatMap((n) => {
    const k = cizimKutusu(n), l = [];
    for (let b = Math.floor(k.y / 64); b * 64 < k.y + k.h; b++) for (let a = Math.floor(k.x / 64); a * 64 < k.x + k.w; a++) l.push(...(kova.get(`${a},${b}`) ?? []).filter(([, x, y]) => x > k.x && x < k.x + k.w && y > k.y && y < k.y + k.h).map((q) => q[0]));
    if (TARIF.parseller.some(([a, b]) => k.x < (a + 20) * K && k.x + k.w > a * K && k.y < (b + 20) * K && k.y + k.h > b * K)) l.push('parsel');
    return l.length ? [`${n.ad} ${(n.x / K).toFixed(1)},${(n.y / K).toFixed(1)} -> ${l[0]}`] : [];
  });
  ok('7.8 irilesen agac yolun ortasini, spawn\'i, parseli, yerin nesnesini ortmez', irilesen.length > 500 && !orten.length, `${irilesen.length} agac; ${ilk(orten)}`);

  // Ruzgar fazi nesnenin numarasindan gelir: kesilen agacin numarasi bos kalir, otekilerinki kaymaz
  const kayan = [], no = new Map(bitkiler.map((n) => [n.id, n])), ilkNo = bitkiler[0]?.id;
  once.forEach((b, i) => { const n = no.get(ilkNo + i); if (n ? oz(n.x / K, n.y / K) !== oz(b.x, b.y) : !agacta.has(oz(b.x, b.y))) kayan.push(`${b.ad} ${b.x},${b.y}`); });
  const icZonlari = IC_KAPILAR.flatMap((k) => [`kapi_${k.sahne}`, `giris_${k.sahne}`]), icMi = (o) => icZonlari.includes(o.name);
  const enBuyuk = Math.max(...['nesneler', 'canli', 'zones', 'stalls', 'buildings', 'plots'].flatMap((ad) => katman(ad).objects.filter((o) => !icMi(o)).map((o) => o.id)), ...sabit.map((s) => s.id));
  const icNo = katman('zones').objects.filter(icMi).map((o) => o.id), sonSerpilen = Math.max(...serpilen.map((s) => s.id));
  ok('7.8 bitkilerin numarasi degismez, serpilenlerinki hepsinden sonra, ic mekan kapilarininki en sonda', icNo.length === icZonlari.length && icNo.every((no) => no > sonSerpilen) && serpilen.length > 0 && !kayan.length && serpilen.every((s) => s.id > enBuyuk) && new Set(tmj.layers.flatMap((l) => l.objects ?? []).map((o) => o.id)).size === tmj.layers.reduce((n, l) => n + (l.objects?.length ?? 0), 0), ilk(kayan));
}

/* ------------------------------------------------------------------ 7.9 */
{
  // Butce islemci suresidir: makine mesgulken duvar saati dort kat uzar, islemci suresi oynamaz. Duvar siniri yalniz takilmayi yakalar
  const t0 = performance.now(), c0 = process.cpuUsage(), yeni = `${JSON.stringify(bolgeKur())}\n`, c = process.cpuUsage(c0), sure = (performance.now() - t0) / 1000, islemci = (c.user + c.system) / 1e6;
  ok('7.9 ikinci uretim diskteki baytlari verir', yeni === metin);
  ok('7.9 uretim 20 sn\'den az islemci suresi tutar, 3 dakikada biter', islemci < 20 && sure < 180, `islemci ${islemci.toFixed(1)} sn, duvar ${sure.toFixed(1)} sn`);
  const boy = Buffer.byteLength(metin), gz = zlib.gzipSync(metin, { level: 6 }).length;
  ok('7.9 harita boyu butcede: 24 MB ham, 2 MB gzip', boy <= 24e6 && gz <= 2e6, `${boy} bayt, gzip ${gz}`);
}

/* ------------------------------------------------------------------ 7.10 */
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-yasam-'));
  try {
    const boz = path.join(klasor, 'boz.mjs'), hedef = path.join(klasor, 'bolge.tmj');
    fs.writeFileSync(boz, `import { TEHLIKE_SAYILARI, KAYNAK_SAYILARI } from ${JSON.stringify(pathToFileURL(abs('tools/bolge/yasam.js')).href)};\nTEHLIKE_SAYILARI['Batı kayalığı'].mob_wolf = 400;\nKAYNAK_SAYILARI['Doğu ormanı'].tree_birch = 300;\n`);
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(boz).href, abs('tools/gen-bolge.js'), '--hedef', hedef, '--force'], { encoding: 'utf8' });
    ok('7.10 tutturulamayan sayi: uretec durur, bolgeyi, turu, istenen ve sigan sayiyi soyler, yazmaz', r.status === 1 && !fs.existsSync(hedef) && !r.stderr && /Batı kayalığı: mob_wolf 400 istendi, \d+ sığdı/.test(r.stdout) && /Doğu ormanı: tree_birch 300 istendi, \d+ sığdı/.test(r.stdout), `${r.status} ${(r.stdout + r.stderr).trim().slice(0, 500)}`);
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }
  // Tabloda yanlis yazilan ad sessizce atlanmaz; denetim her seyden once gelir, yalniz tarife bakar
  const iletisi = (tablo, bolge, turler) => { const eski = tablo[bolge]; tablo[bolge] = turler; try { yasamKur({ tarif: TARIF }); return ''; } catch (e) { return `${e.constructor.name} ${e.message}`; } finally { if (eski) tablo[bolge] = eski; else delete tablo[bolge]; } };
  const [adsiz, turu, kaynagi] = [iletisi(TEHLIKE_SAYILARI, 'Cayir', { mob_pig: 3 }), iletisi(TEHLIKE_SAYILARI, 'Çayır', { mob_domuz: 3 }), iletisi(KAYNAK_SAYILARI, 'Çayır', { tree_mese: 3 })];
  ok('7.10 tabloda bilinmeyen bolge ya da tur: adi soylenir', /^Error .*"Cayir"/.test(adsiz) && /^Error .*Çayır: "mob_domuz"/.test(turu) && /^Error .*Çayır: "tree_mese"/.test(kaynagi), [adsiz, turu, kaynagi].join(' | '));
  // Sayi: sifir ya da buyuk tam sayi. Metin sessizce hic koymaz, eksi ve kusurat da yanlis dagitirdi
  const sayisi = (n) => [[TEHLIKE_SAYILARI, 'Çayır', 'mob_pig'], [KAYNAK_SAYILARI, 'Kuzey gölü', 'fish_spot_river']].map(([tablo, bolge, tur]) => [`${bolge}: "${tur}" sayısı`, iletisi(tablo, bolge, { [tur]: n })]);
  for (const n of ['yirmi', '20', -3, 2.5, null, NaN]) ok(`7.10 sayi yerine ${n} (${typeof n}): bolge, tur ve yazilan soylenir`, sayisi(n).every(([bas, m]) => m.startsWith('Error ') && m.includes(bas) && m.includes('tam sayı') && m.endsWith(typeof n === 'string' ? `"${n}"` : `${n}`)), sayisi(n).map((q) => q[1]).join(' | '));
  ok('7.10 sifir gecerli bir sayidir', sayisi(0).every(([, m]) => !m.startsWith('Error ')), sayisi(0).map((q) => q[1]).join(' | '));
  // Gol ve nehir satirinda yalniz olta yeri; olta yeri baska satirda olmaz
  const karada = ['Kuzey gölü', 'Güney gölü', 'Nehirler'].map((su) => iletisi(KAYNAK_SAYILARI, su, { fish_spot_river: 5, tree_oak: 2 })), suda = ['Çayır', 'Kuzey ormanı', 'Her yer'].map((yer) => [yer, iletisi(KAYNAK_SAYILARI, yer, { fish_spot_river: 2 })]);
  ok('7.10 gol ve nehir satirinda karada biten tur: soylenir', karada.every((m) => /^Error .*(gölü|Nehirler): "tree_oak".*yalnız "fish_spot_river"/.test(m)), karada.join(' | '));
  ok('7.10 baska satirda olta yeri: yazilabilecek satirlar soylenir', suda.every(([yer, m]) => m.startsWith('Error ') && m.includes(`${yer}: "fish_spot_river"`) && m.includes('Kuzey gölü, Güney gölü, Nehirler')), suda.map((q) => q[1]).join(' | '));
  const belge = fs.readFileSync(abs('docs/CONTENT.md'), 'utf8').split(/^## 51\. /m)[1]?.split(/^## /m)[0] ?? '';
  const eksik = [...Object.keys(CANLI).filter((ad) => ad !== BOLGESIZ), '`TEHLIKE_SAYILARI`', '`KAYNAK_SAYILARI`', '`UZAKLIK`', 'tools/bolge/yasam.js', 'istendi', 'gen:bolge:force'].filter((s) => !belge.includes(s));
  ok('7.10 CONTENT.md 51: bolgeler, sayi tablolari, uzakliklar, uretecin iletisi', !eksik.length, ilk(eksik));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
