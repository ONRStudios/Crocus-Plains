/**
 * ILK BUYUK BOLGE (meadowbrook_ovasi, 768 x 672) - tools/gen-bolge.js ciktisi. Sunucu gerekmez.
 *
 *   6.1  olcu, katman sirasi, sahne kaydi: asil meadowbrook sahnesi bu haritayla acilir;
 *        zonlar: baslangic, kasaba siniri, kasabanin ve ic mekanlarin (IC_KAPILAR) kapilari ve giris noktalari
 *   6.2  meydandan 12 gecidin iki yanina, 3 cikisin onune, 35 yere, kasabanin her kapisina, tezgahina,
 *        kiralik tabelasina, her spawn'a (olta yerleri yasam testinde) ve 22 parselin her karesine yurunur
 *   6.3  harita kenari ne yuruyerek ne isikla sizar; cikislar bariyerle kapali
 *   6.4  katlar yalniz gecitlerden bagli
 *   6.5  her yol ve patika bastan sona yurunur; kati yalniz kendi gecidinde degistirir
 *   6.6  kumsalin eni degisir
 *   6.7  bugunku Meadowbrook parcasi koselerine kadar ayni gelir, kendi dosyasi degismez
 *   6.8  22 parsel duz, bos acik cim
 *   6.9  uretim belirli; Tiled'da elle degismis dosya ezilmez
 *   6.10 kuzeyde tek ucurum; sinir dis 12 karoda
 *   6.11 kopru, selale ve sig gecit; dosya butcesi; haritada yer adi yok (durak adlari haric)
 *   6.12 parcadaki el isi sessizce kaybolmaz: nesne ozellikleri gelir, tasinamayan karo ve katman uretimi durdurur
 *   7.1  kasaba: 14 ev, 3 insaat yeri, sur parca parca; her yonden yolsuz girilir
 *   7.2  yolun, patikanin, gecidin ve kopru basinin 2 karo yakini acik; ev ve bahce kapilari yurunur;
 *        varilmayan her kare izin listesinde (adacik, insaat avlusu, cikis, sinir girintisi)
 *   7.3  cayir bos durmaz; cicek tarlalari
 *   7.4  bitki yerine uyar (bozkir, kayalik, su, kum)
 *   7.5  kiyi: kabuk, dal, saz
 *   7.6  parsel ve yerlerin cevresi bos
 *   7.7  acilis suresi: haritanin okunmasi, nesneler ve canli dunyanin kurulusu birlikte
 *   7.8  kasabada ust uste binen ev, bahce, cit yok; agac taci da ortmez
 *   7.9  canli katmani: balik ve ordek suda, kus alani karada; parcanin canlilari kaymis yerinde
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { nesneleriCoz, tabanHucreleri, cizimKutusu, siraAnahtari } from '../shared/nesne.js';
import { canliSekilleri } from '../shared/canliKatman.js';
import { tileShadowTable } from '../shared/tiles.js';
import { zeminTablosu } from '../shared/zeminTuru.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content } from '../server/content/content.js';
import { spawnAyak } from '../server/game/spawns.js';
import { zeminKatmanlari } from '../tools/dunya/harita.js';
import { ZEMIN, zeminId } from '../tools/dunya/zeminDuzen.js';
import { sizintiBul, isikSizintisiBul } from '../tools/dunya/sizinti.js';
import { sinirCoz } from '../tools/dunya/sinirDuzen.js';
import { hash } from '../tools/dunya/firca.js';
import { bolgeId } from '../tools/dunya/bolgeDuzen.js';
import { KAPI_YANI } from '../tools/dunya/bolgeNesneSeti.js';
import { IC_KAPILAR, TARIF } from '../tools/bolge/tarif.js';
import { yolEgrileri, gecitAcikligi, cikisAcikligi } from '../tools/bolge/arazi.js';
import { parcaCoz, TASINAN, TASINMAYAN } from '../tools/bolge/parca.js';
import { araziHazirla, bolgeKur, ozetHesapla, yerNesneleri } from '../tools/gen-bolge.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
registerHooks({ resolve: (s, c, sonraki) => (s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c)) });
const { CanliDunya } = await import('../client/js/canli/dunya.js');
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const sha = (veri) => crypto.createHash('sha256').update(veri).digest('hex');
const REL = 'assets/maps/meadowbrook_ovasi.tmj', PARCA_REL = 'assets/maps/meadowbrook.tmj';
const KATMANLAR = ['cim', 'acik_cim', 'doga', 'yol', 'tas_yol', 'kum', 'su', 'derin', 'yukselti', 'sinir', 'nesneler', 'spawns', 'canli', 'zones', 'stalls', 'buildings', 'plots', 'lights', 'collision_elle', 'collision_oto'];

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const ilk = (liste, n = 6) => `${liste.length}${liste.length ? `: ${liste.slice(0, n).join(' | ')}` : ''}`;

console.log('=== BUYUK BOLGE: MEADOWBROOK ===\n');

/* ------------------------------------------------------------------ yukleme */
const parcaOzeti = sha(fs.readFileSync(abs(PARCA_REL)));
const metin = fs.readFileSync(abs(REL), 'utf8');
const tmj = JSON.parse(metin);
const { W, H } = TARIF;
const golgeler = tileShadowTable(oku('data/tile_shadows.json'));
const map = new TiledMap(tmj, REL, { tileShadows: golgeler, tilesetDefs: readTilesetDefs(tmj, abs(REL)) });
const arazi = araziHazirla();
const katman = (ad) => tmj.layers.find((l) => l.name === ad);
const veri = Object.fromEntries(tmj.layers.filter((l) => l.data).map((l) => [l.name, l.data]));
const nesneler = nesneleriCoz(map);
/** 36 yerin nesneleri (elle duzenlenen yer haritalarindan): kurallari tests/bolge-yerler.test.mjs'te. Ad ve ayak noktasi, px. */
const yerdeki = new Set(yerNesneleri().map((n) => `${n.ad} ${n.x * 16} ${n.y * 16}`)), yerden = (n) => yerdeki.has(`${n.ad} ${n.x} ${n.y}`);
/** Uretecin kendi nesneleri. Kasabanin ve arazinin sayilari bunlardan cikar: yere konan bir ev ya da bahce onlari degistirmez. */
const yersiz = nesneler.filter((n) => !yerden(n));
const icinde = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const yurunur = (x, y) => icinde(x, y) && !map.collision[y * W + x];
const karo = (ad, x, y) => { const g = veri[ad][y * W + x]; return g ? map.tileInfo(g) : null; };
const bitOf = (ad, x, y) => { const k = karo(ad, x, y); return k ? k.local % 16 : 0; };
const M = W + 1;

/** (x, y) karesinden 4 komsuyla yurunen kareler; kapali: ek kati kareler (Set), kutu: { x0, y0, x1, y1 } disina cikmaz. */
function yayil(x, y, { kapali = null, kutu = null } = {}) {
  const gor = new Uint8Array(W * H), sira = [];
  const ekle = (a, b) => {
    const i = b * W + a;
    if (!yurunur(a, b) || gor[i] || kapali?.has(i)) return;
    if (kutu && (a < kutu.x0 || b < kutu.y0 || a > kutu.x1 || b > kutu.y1)) return;
    gor[i] = 1; sira.push(i);
  };
  ekle(x, y);
  for (let i = 0; i < sira.length; i++) { const a = sira[i] % W, b = Math.floor(sira[i] / W); ekle(a + 1, b); ekle(a - 1, b); ekle(a, b + 1); ekle(a, b - 1); }
  return gor;
}
const bas = map.findZone('player_start');
const [bx, by] = [Math.floor(bas.x / 16), Math.floor(bas.y / 16)];
const meydandan = yayil(bx, by);
const varilir = (x, y) => icinde(x, y) && meydandan[y * W + x] === 1;

/* ------------------------------------------------------------------ 6.1 */
{
  ok('6.1 768 x 672 karo', tmj.width === 768 && tmj.height === 672 && tmj.tilewidth === 16);
  ok('6.1 katman sirasi', tmj.layers.map((l) => l.name).join() === KATMANLAR.join(), tmj.layers.map((l) => l.name).join());
  const sahneler = oku('data/scenes.json').scenes, s = sahneler.find((q) => q.id === 'meadowbrook');
  ok('6.1 sahne kaydi: meadowbrook buyuk haritada, sis olcusu; ayri deneme kaydi yok', JSON.stringify(s) === '{"id":"meadowbrook","name":"Meadowbrook","map":"assets/maps/meadowbrook_ovasi.tmj","default":true,"pvp":false,"dayLengthMin":48,"ambient":"meadow","sis":{"hucre":8,"genis":20,"yuksek":11}}' && !sahneler.some((q) => q.id === 'meadowbrook_ovasi'), JSON.stringify(s));
  const oyun = new Content(ROOT);
  ok('6.1 oyun buyuk haritayla acilir, kucuk harita hicbir sahnede degil', oyun.defaultScene().id === 'meadowbrook' && oyun.defaultScene().map === REL && !oyun.sceneListTum.some((q) => q.map === PARCA_REL) && !oyun.sahneHatalari.length, oyun.sahneHatalari.join());
  for (const [f, port] of [['config/dunya-deneme.env', 8096], ['config/dunya-deneme-gece.env', 8093]]) {
    const env = fs.readFileSync(abs(f), 'utf8').split(/\r?\n/);
    ok(`6.1 ${f}: asil harita, ayri port ve veritabani`, !env.some((l) => l.startsWith('DENEME_SAHNE=')) && env.includes(`PORT=${port}`) && env.includes('DB_FILE=data/db/dunya-deneme.sqlite'));
  }
  const icKapilar = IC_KAPILAR.map((k) => `kapi_${k.sahne}`), icZonlari = [...icKapilar, ...IC_KAPILAR.map((k) => `giris_${k.sahne}`)];
  const zonAdlari = (kosul) => map.zones.filter(kosul).map((z) => z.name).sort().join(), kasabada = oku(PARCA_REL).layers.find((l) => l.name === 'zones').objects.filter((z) => z.properties.some((p) => p.name === 'kind' && ['door', 'portal', 'entry'].includes(p.value))).map((z) => z.name).sort();
  ok('6.1 zonlar: baslangic, tek guvenli bolge kasabanin siniri, kasabanin ve ic mekanlarin (IC_KAPILAR) kapilari ve giris noktalari; baska zon yok', zonAdlari((z) => z.kind === 'safe') === 'kasaba' && zonAdlari((z) => z.kind === 'player_start') === 'player_start'
    && kasabada.length > 0 && zonAdlari((z) => !['safe', 'player_start'].includes(z.kind)) === [...kasabada, ...icZonlari].sort().join() && map.portals.length + map.entries.length === kasabada.length + icZonlari.length && map.portals.every((p) => p.mode === 'use' && p.to.startsWith(icKapilar.includes(p.name) ? 'ic_' : 'indoor_')), map.zones.map((z) => z.name).join());
}

/* ------------------------------------------------------------------ 6.2 */
const gecitler = TARIF.gecitler.map((g) => ({ ...g, ...gecitAcikligi(g) }));
{
  ok('6.2 baslangic yurunur', yurunur(bx, by), `${bx},${by}`);
  const eksik = [];
  for (const g of gecitler) {
    for (const [ad, x, y] of [['yuksek', g.yuksek.x, g.yuksek.y], ['alcak', g.alcak.x, g.alcak.y]]) if (!varilir(x, y)) eksik.push(`${g.yol} ${ad} ${x},${y}`);
  }
  ok('6.2 on iki gecidin iki yani', gecitler.length === 12 && !eksik.length, ilk(eksik));
  const cikis = TARIF.cikislar.map((c) => cikisAcikligi(TARIF, c)).filter((c) => !varilir(c.on.x, c.on.y));
  ok('6.2 uc cikisin onu', TARIF.cikislar.length === 3 && !cikis.length, ilk(cikis.map((c) => `${c.on.x},${c.on.y}`)));
  // Merkezin kendisi dolu olabilir (kule, nehir): en cok 6 karo uzakta varilan bir kare yeter
  const cevresi = (y) => { for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (Math.hypot(a, b) <= 6 && varilir(y.x + a, y.y + b)) return true; return false; };
  const yok = TARIF.yerler.filter((y) => !cevresi(y)).map((y) => `${y.no} ${y.ad} ${y.x},${y.y}`);
  ok('6.2 36 yerin 35ine en cok 6 karo yaklasilir (adacik haric)', TARIF.yerler.length === 36 && yok.length === 1 && yok[0].startsWith('27 '), ilk(yok));
  // Kasabanin calisan parcalari: kendi karesine ya da dort komsusundan birine varilir (kucuk haritada meadowbrook 8.9)
  const parcalar = [
    ...map.portals.map((p) => ({ ad: p.name, x: p.cx, y: p.cy })), ...map.entries.map((e) => ({ ad: e.name, x: e.x, y: e.y })),
    ...[...map.objectLayers.stalls, ...map.objectLayers.buildings].map((o) => ({ ad: o.name, x: o.x, y: o.y })), ...map.spawns.filter((o) => o.kind !== 'fish_spot_river').map((o) => ({ ad: `${o.kind} #${o.id}`, ...spawnAyak(o) })),
  ];
  const uzak = parcalar.filter(({ x, y }) => { const a = Math.floor(x / 16), b = Math.floor((y - 1) / 16); return ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => varilir(a + i, b + j)); });
  ok('6.2 kasabanin her kapisina, girisine, tezgahina, kiralik tabelasina ve spawn komsusuna varilir', map.portals.length > 0 && map.entries.length > 0 && map.objectLayers.stalls.length > 0 && map.objectLayers.buildings.length > 0 && map.spawns.length > 0 && !uzak.length, `${parcalar.length} nesne; ${ilk(uzak.map((p) => p.ad))}`);
  const kopuk = map.objectLayers.plots.filter((p) => { for (let y = p.y / 16; y < (p.y + p.height) / 16; y++) for (let x = p.x / 16; x < (p.x + p.width) / 16; x++) if (!varilir(x, y)) return true; return false; });
  ok('6.2 44 parselin her karesine varilir', map.objectLayers.plots.length === 44 && !kopuk.length, ilk(kopuk.map((p) => p.name)));
}

/* ------------------------------------------------------------------ 6.3 */
{
  const y = sizintiBul(map);
  ok('6.3 yuruyerek kenar sizintisi yok', y.baslangic > 0 && y.toplam === 0, ilk(y.kareler));
  const cikislar = TARIF.cikislar.map((c) => cikisAcikligi(TARIF, c));
  // Acik su haritanin kenarina iki kolda varir; su isigi gecirir (yukselti testi 3.4'teki kural). Yalniz o kareler haric.
  const acikSu = [];
  for (let i = 0; i < W * H; i++) {
    const x = i % W, yy = Math.floor(i / W);
    if (x && yy && x < W - 1 && yy < H - 1) continue;
    if (bitOf('su', x, yy) && karo('collision_oto', x, yy)?.name === 'su') acikSu.push({ x, y: yy, w: 1, h: 1 });
  }
  const r = isikSizintisiBul(map, [...cikislar.map((c) => c.kenar), ...acikSu]);
  ok('6.3 isik sizintisi yok (cikislar ve kolun kenardaki suyu haric)', r.baslangic > 0 && r.toplam === 0 && acikSu.length > 0 && acikSu.length <= 32, `${ilk(r.kareler)}; acik su ${acikSu.length}`);
  for (const [i, c] of cikislar.entries()) {
    const ad = TARIF.cikislar[i].ad;
    const acik = c.kareler.filter(([x, yy]) => yurunur(x, yy));
    ok(`6.3 ${ad}: bariyer yol genisligince kapatir`, c.kareler.length >= TARIF.cikislar[i].gen && !acik.length, ilk(acik));
    const yakin = (tur) => nesneler.filter((n) => n.ad === tur && Math.abs(n.x / 16 - c.on.x) < 9 && Math.abs(n.y / 16 - c.on.y) < 9).length;
    ok(`6.3 ${ad}: bariyer ve tabela`, yakin('bariyer') >= 3 && yakin('tabela') === 1, `${yakin('bariyer')} bariyer, ${yakin('tabela')} tabela`);
    const yolsuz = [...c.kareler, ...c.arka].filter(([x, yy]) => !bitOf('yol', x, yy) && !bitOf('tas_yol', x, yy));
    ok(`6.3 ${ad}: yol bariyerin altindan kenara surer`, c.arka.length > 0 && !yolsuz.length, ilk(yolsuz));
  }
}

/* ------------------------------------------------------------------ 6.4 */
const seviyeKose = new Uint8Array(M * (H + 1));
for (const [no, k] of TARIF.katlar.entries()) for (let i = 0; i < seviyeKose.length; i++) if (arazi.kat[no][i]) seviyeKose[i] = Math.max(seviyeKose[i], k.seviye);
/** Karenin kati: dort kosesi ayni ise o, degilse -1 (duvar ya da gecit). */
const kati = (x, y) => { const a = seviyeKose[y * M + x]; return [seviyeKose[y * M + x + 1], seviyeKose[(y + 1) * M + x], seviyeKose[(y + 1) * M + x + 1]].every((v) => v === a) ? a : -1; };
{
  const gecitKare = new Set(gecitler.flatMap((g) => g.kareler.map(([x, y]) => y * W + x)));
  const delik = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (kati(x, y) < 0 && yurunur(x, y) && !gecitKare.has(y * W + x)) delik.push(`${x},${y}`);
  ok('6.4 kat sinirindaki yurunur her kare bir gecitte', !delik.length, ilk(delik));
  const kapaliGecit = [...gecitKare].filter((i) => !yurunur(i % W, Math.floor(i / W))).map((i) => `${i % W},${Math.floor(i / W)}`);
  ok('6.4 gecit kareleri yurunur', !kapaliGecit.length, ilk(kapaliGecit));

  // Butun gecitler kapali: her yayilma tek katta kalir
  const katlar = new Set(), karisik = [];
  for (const g of gecitler) for (const u of [g.yuksek, g.alcak]) {
    const gor = yayil(u.x, u.y, { kapali: gecitKare }), bulunan = new Set();
    for (let i = 0; i < gor.length; i++) if (gor[i]) bulunan.add(kati(i % W, Math.floor(i / W)));
    if (bulunan.size !== 1) karisik.push(`${g.yol} ${u.x},${u.y}: ${[...bulunan].join()}`);
    for (const k of bulunan) katlar.add(k);
  }
  ok('6.4 gecitler kapaninca dort kat kopar', !karisik.length && [...katlar].sort().join() === '0,1,2,3', `${ilk(karisik)}; katlar ${[...katlar].sort().join()}`);

  // Tek tek: yalniz o gecit kapaliyken yaninda (24 karo icinde) baska gecis yok
  const sizan = [];
  for (const g of gecitler) {
    const [cx, cy] = [Math.round((g.yuksek.x + g.alcak.x) / 2), Math.round((g.yuksek.y + g.alcak.y) / 2)];
    const gor = yayil(g.yuksek.x, g.yuksek.y, { kapali: new Set(g.kareler.map(([x, y]) => y * W + x)), kutu: { x0: cx - 24, y0: cy - 24, x1: cx + 24, y1: cy + 24 } });
    if (gor[g.alcak.y * W + g.alcak.x]) sizan.push(`${g.yol} ${g.x},${g.y}`);
  }
  ok('6.4 her gecit tek basina kapaninca yani sizmaz', !sizan.length, ilk(sizan));

  // Yan kenar: iki komsu kose sutunu arasinda alt alta giden sinir. Tek satirlik basamak on yuzun kivrimidir
  const kisa = [], boylar = [];
  for (let x = 0; x < W; x++) for (let y = 0, n = 0; y <= H + 1; y++) {
    if (y <= H && seviyeKose[y * M + x] !== seviyeKose[y * M + x + 1]) { n++; continue; }
    if (n > 1) { boylar.push(n); if (n < 3) kisa.push(`${x},${y - n}`); }
    n = 0;
  }
  ok('6.4 duvarin yan kenari en az 3 satir', boylar.length > 60 && !kisa.length, `${boylar.length} yan kenar, en kisa ${Math.min(...boylar)}; ${ilk(kisa)}`);

  let duvar = 0;
  const suda = [];
  for (let i = 0; i < W * H; i++) if (veri.yukselti[i]) { duvar++; if (bitOf('derin', i % W, Math.floor(i / W))) suda.push(`${i % W},${Math.floor(i / W)}`); }
  ok('6.4 duvar suyun icinden gecmez (selalede karo yok)', duvar > 1500 && !suda.length, `${duvar} duvar karesi; ${ilk(suda)}`);
}

/* ------------------------------------------------------------------ 6.5 */
{
  const kapanan = [], yanlis = [], uzak = [];
  const bariyer = new Set(TARIF.cikislar.flatMap((c) => { const a = cikisAcikligi(TARIF, c); return [...a.kareler, ...a.arka].map(([x, y]) => y * W + x); }));
  let nokta = 0;
  for (const e of yolEgrileri(TARIF)) {
    let onceki = null;
    for (const [x, y] of e.noktalar) {
      const tx = Math.floor(x), ty = Math.floor(y);
      if (!icinde(tx, ty) || bariyer.has(ty * W + tx)) continue;
      nokta++;
      if (!yurunur(tx, ty)) kapanan.push(`${e.ad} ${tx},${ty}`);
      const k = kati(tx, ty);
      if (k < 0) continue;
      if (onceki && onceki.k !== k && !gecitler.some((g) => g.yol === e.ad && Math.hypot((g.yuksek.x + g.alcak.x) / 2 - tx, (g.yuksek.y + g.alcak.y) / 2 - ty) < 6)) yanlis.push(`${e.ad} ${tx},${ty} ${onceki.k}->${k}`);
      onceki = { k };
    }
    // Duzlestirme yolu cizimden koparmaz: tarifteki her nokta egriye yakin
    for (const [a, b] of TARIF.yollar.find((q) => q.ad === e.ad).noktalar) {
      if (!icinde(Math.floor(a), Math.floor(b))) continue;
      const d = Math.min(...e.noktalar.map(([x, y]) => Math.hypot(x - a, y - b)));
      if (d > 6) uzak.push(`${e.ad} ${a.toFixed()},${b.toFixed()} ${d.toFixed(1)}`);
    }
  }
  ok('6.5 her yol ve patika bastan sona yurunur', nokta > 4000 && !kapanan.length, `${nokta} nokta; ${ilk([...new Set(kapanan)], 12)}`);
  ok('6.5 kat yalniz yolun kendi gecidinde degisir', !yanlis.length, ilk(yanlis));
  ok('6.5 yollar kullanicinin cizimindeki noktalardan gecer (6 karo pay)', !uzak.length, ilk(uzak));
}

/* ------------------------------------------------------------------ 6.6 */
{
  const h = (x, y) => (x < 0 || y < 0 || x > W || y > H ? '' : arazi.kose[y][x]);
  const suMu = (c) => c === 'w' || c === 'd';
  // En yakin suya uzaklik (yalniz kum koseleri; iki yonlu tarama, sekizli adim)
  const uz = new Float32Array(M * (H + 1)).fill(99);
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) if (suMu(h(x, y))) uz[y * M + x] = 0;
  const R = Math.SQRT2;
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) for (const [a, b, d] of [[-1, 0, 1], [0, -1, 1], [-1, -1, R], [1, -1, R]]) if (x + a >= 0 && x + a <= W && y + b >= 0) uz[y * M + x] = Math.min(uz[y * M + x], uz[(y + b) * M + x + a] + d);
  for (let y = H; y >= 0; y--) for (let x = W; x >= 0; x--) for (const [a, b, d] of [[1, 0, 1], [0, 1, 1], [1, 1, R], [-1, 1, R]]) if (x + a >= 0 && x + a <= W && y + b <= H) uz[y * M + x] = Math.min(uz[y * M + x], uz[(y + b) * M + x + a] + d);
  const genis = [];
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) if (h(x, y) === 's' && uz[y * M + x] >= 6 && !genis.some(([a, b]) => Math.hypot(a - x, b - y) < 40)) genis.push([x, y]);
  ok('6.6 en az uc ayri yerde kumsal 6 karodan genis', genis.length >= 3, ilk(genis, 12));
  // Kiyi: suya komsu kara kosesinden sudan uzaga dogru kac kum var
  let dar = 0, kiyi = 0;
  const enler = {};
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) {
    if (!suMu(h(x, y))) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (suMu(h(x + a, y + b))) continue;
      let n = 0;
      while (h(x + a * (n + 1), y + b * (n + 1)) === 's') n++;
      kiyi++; if (n < 2) dar++;
      enler[Math.min(n, 10)] = (enler[Math.min(n, 10)] || 0) + 1;
    }
  }
  ok('6.6 kiyinin en az %25i 2 karodan dar', dar / kiyi >= 0.25, `${dar}/${kiyi} = %${Math.round(100 * dar / kiyi)}; en dagilimi ${JSON.stringify(enler)}`);
  ok('6.6 kiyi tek enli degil: hicbir en kiyinin yarisini gecmez', Math.max(...Object.values(enler)) / kiyi <= 0.5);
}

/* ------------------------------------------------------------------ 6.7 */
{
  const ptmj = oku(PARCA_REL);
  const pmap = new TiledMap(ptmj, PARCA_REL, { tilesetDefs: readTilesetDefs(ptmj, abs(PARCA_REL)) });
  const p = parcaCoz(ptmj, pmap);
  const { parca: P } = TARIF, ilkGid = ptmj.tilesets.find((t) => t.source.endsWith('meadow_zemin.tsj')).firstgid;
  /** Geri kurulunca tutmayan katmanlar. Tur ve kose biti karsilastirilir, cesit degil: onu Tiled'in fircasi kendi secer. */
  const tutmayan = (t) => {
    const m = new TiledMap(t, PARCA_REL, { tilesetDefs: readTilesetDefs(t, abs(PARCA_REL)) }), tablo = zeminTablosu(m), oz = (g) => JSON.stringify(tablo.get(g));
    return Object.entries(zeminKatmanlari(parcaCoz(t, m).kose, ilkGid)).filter(([ad, d]) => { const asil = t.layers.find((l) => l.name === ad).data; return d.some((g, i) => oz(g) !== oz(asil[i])); }).map(([ad]) => ad).join();
  };
  const farkli = tutmayan(ptmj);
  ok('6.7 parcaCoz + zeminKatmanlari parcanin zeminini koselerine kadar geri verir', p.kose.length === 49 && p.kose[0].length === 65 && !farkli, farkli);
  /** Ilk yol gecis karosunun kose biti ve cesidi degismis kopya. */
  const elleYol = (degis) => {
    const t = structuredClone(ptmj), d = t.layers.find((l) => l.name === 'yol').data, i = d.findIndex((g) => g && (g - ilkGid) % ZEMIN.sutun !== 15), id = d[i] - ilkGid;
    d[i] = ilkGid + zeminId('yol', ...degis(id % ZEMIN.sutun, Math.floor(id / ZEMIN.sutun) - ZEMIN.satir.yol));
    return t;
  };
  const cesitli = tutmayan(elleYol((bit, cesit) => [bit, (cesit + 1) % ZEMIN.cesit])), koseli = tutmayan(elleYol((bit, cesit) => [bit % 14 + 1, cesit]));
  ok('6.7 fircanin sectigi baska cesit sayilmaz, komsusuna uymayan kose sayilir', cesitli === farkli && koseli !== farkli, `cesit: ${cesitli || 'tutar'}, kose: ${koseli || 'tutar'}`);
  const fark = [];
  for (let y = 1; y < P.h - 1; y++) for (let x = 1; x < P.w - 1; x++) {
    for (const ad of ['acik_cim', 'yol', 'kum', 'su', 'derin']) {
      const bit = (g, m) => { const k = g ? m.tileInfo(g) : null; return k ? (k.local < 16 ? 15 : k.local % 16) : 0; };
      if (bit(ptmj.layers.find((l) => l.name === ad).data[y * P.w + x], pmap) !== bit(veri[ad][(P.y + y) * W + P.x + x], map)) fark.push(`${ad} ${x},${y}`);
    }
    if (veri.doga[(P.y + y) * W + P.x + x] || veri.tas_yol[(P.y + y) * W + P.x + x] || veri.yukselti[(P.y + y) * W + P.x + x]) fark.push(`ust ${x},${y}`);
    const yol = karo('yol', P.x + x, P.y + y);
    if (yol && yol.tileset.def.name !== 'meadow_zemin') fark.push(`yol seti ${x},${y}`);
  }
  ok('6.7 buyuk haritada kasabanin ic zemini ayni (kenar bir karo haric)', !fark.length, ilk(fark));
  // Parcanin her nesnesi kaymis yerinde, ayni yonde: yalniz bariyer, devrik ve kenardaki seyreltilen agaclar eksik olabilir
  const AGAC = ['agac_mese', 'agac_mese2', 'agac_pembe', 'cam', 'hus', 'hus2', 'sogut'];
  const kenarda = (n) => n.x < 8 || n.x > P.w - 11 || n.y < 6 || n.y > P.h - 7;
  const buyukte = new Set(nesneler.map((n) => `${n.ad} ${n.x} ${n.y} ${n.flipX}`));
  const kayip = p.nesneler.filter((n) => !buyukte.has(`${n.ad} ${(P.x + n.x) * 16} ${(P.y + n.y) * 16} ${n.flipX}`));
  const beklenmeyen = kayip.filter((n) => n.ad !== 'bariyer' && n.ad !== 'devrik' && !(AGAC.includes(n.ad) && kenarda(n)));
  const kenarAgaci = p.nesneler.filter((n) => AGAC.includes(n.ad) && kenarda(n)).length, seyrelen = kayip.filter((n) => AGAC.includes(n.ad)).length;
  ok('6.7 parcanin butun nesneleri kaymis yerinde (bariyer, devrik ve seyreltilen kenar agaclari haric)', p.nesneler.length > 700 && !beklenmeyen.length, `${p.nesneler.length} nesne, ${kayip.length} gelmedi; ${ilk(beklenmeyen.map((n) => `${n.ad} ${n.x},${n.y}`))}`);
  ok('6.7 eski harita kenarindaki agac siralarinin cogu gelmez', seyrelen > kenarAgaci / 2 && seyrelen < kenarAgaci, `${seyrelen}/${kenarAgaci}`);
  const pbas = pmap.findZone('player_start');
  ok('6.7 baslangic meydanda (parcadaki yeri + kayma)', bas.x === pbas.x + P.x * 16 && bas.y === pbas.y + P.y * 16, `${bas.x},${bas.y}`);
  const engel = nesneler.filter((n) => ['bariyer', 'devrik'].includes(n.ad) && n.x > (P.x - 2) * 16 && n.x < (P.x + P.w + 2) * 16 && n.y > P.y * 16 && n.y < (P.y + P.h + 2) * 16);
  ok('6.7 eski kapali yollarin bariyer ve kutukleri gelmez', !engel.length, ilk(engel.map((n) => `${n.ad} ${n.x / 16},${n.y / 16}`)));
}

/* ------------------------------------------------------------------ 6.8 */
{
  const bozuk = [];
  for (const [no, [px, py]] of TARIF.parseller.entries()) {
    for (let y = py; y < py + 20; y++) for (let x = px; x < px + 20; x++) {
      if (!yurunur(x, y) || !varilir(x, y)) bozuk.push(`${no} kapali ${x},${y}`);
      const a = karo('acik_cim', x, y);
      if (!a || a.name !== 'acik' || a.local >= 16) bozuk.push(`${no} acik cim degil ${x},${y}`);
      for (const ad of ['doga', 'yol', 'tas_yol', 'kum', 'su', 'yukselti', 'sinir']) if (veri[ad][y * W + x]) bozuk.push(`${no} ${ad} ${x},${y}`);
    }
  }
  ok('6.8 22 arazi alani 20 x 20 duz acik cim, yurunur, yolsuz', TARIF.parseller.length === 22 && !bozuk.length, ilk(bozuk));
}

/* ------------------------------------------------------------------ 6.8b */
{
  // Acik cim lekelerinin kenari cetvelle cizilmis gibi durmaz (parsel ve kasaba parcasi haric)
  const { parca: P } = TARIF, disi = (x, y) => !(x >= P.x && x <= P.x + P.w && y >= P.y && y <= P.y + P.h) && !TARIF.parseller.some(([a, b]) => x >= a && x <= a + 20 && y >= b && y <= b + 20);
  const uzun = [];
  let kenar = 0;
  for (const dik of [true, false]) for (let i = 0; i < (dik ? W : H); i++) for (let j = 0, n = 0, yon = ''; j <= (dik ? H : W) + 1; j++) {
    const [x, y, a, b] = dik ? [i, j, i + 1, j] : [j, i, j, i + 1], c = (arazi.kose[y]?.[x] ?? '') + (arazi.kose[b]?.[a] ?? '');
    const k = (c === 'ag' || c === 'ga') && disi(x, y) && disi(a, b) ? c : '';
    if (k !== yon) { if (yon && n > 7) uzun.push(`${dik ? 'dik' : 'yatay'} ${x},${y} ${n}`); n = 0; yon = k; }
    if (k) { n++; kenar++; }
  }
  ok('6.8 acik cim lekesinin duz kenari en cok 7 kose', kenar > 10000 && !uzun.length, ilk(uzun));
}

/* ------------------------------------------------------------------ 6.9 */
{
  const t0 = performance.now();
  const a = JSON.stringify(bolgeKur());
  const sure = (performance.now() - t0) / 1000;
  ok('6.9 iki uretim ayni bayt', a === JSON.stringify(bolgeKur()));
  ok('6.9 commitli dosya guncel (npm run gen:bolge:force)', `${a}\n` === metin);
  ok('6.9 uretim en cok 20 sn', sure <= 20, `${sure.toFixed(1)} sn`);
  ok('6.9 dosyadaki ozet icerigin ozeti', map.properties.ozet === ozetHesapla(tmj) && /^[0-9a-f]{64}$/.test(map.properties.ozet));
  ok('6.9 meadowbrook.tmj yalniz okunur', sha(fs.readFileSync(abs(PARCA_REL))) === parcaOzeti);

  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-bolge-'));
  try {
    const hedef = path.join(klasor, 'bolge.tmj');
    const kos = (...ek) => spawnSync(process.execPath, [abs('tools/gen-bolge.js'), '--hedef', hedef, ...ek], { encoding: 'utf8' });
    const elle = JSON.parse(metin);
    elle.layers.find((l) => l.name === 'yol').data[300 * W + 300] = 5;
    const elleMetin = JSON.stringify(elle);
    fs.writeFileSync(hedef, elleMetin);
    const r = kos('--force');
    ok('6.9 elle degismis dosyayi --force ezmez: cikis 1, Turkce uyari', r.status === 1 && /elle değiştirilmiş/.test(r.stdout) && fs.readFileSync(hedef, 'utf8') === elleMetin, `${r.status} ${r.stdout.trim()} ${r.stderr.trim()}`);
    fs.writeFileSync(hedef, metin);
    const r2 = kos('--force');
    ok('6.9 degismemis dosyayi --force yeniden yazar', r2.status === 0 && fs.readFileSync(hedef, 'utf8') === metin, `${r2.status} ${r2.stdout.trim()}`);
    const eski = '{"bozuk": 1}';
    fs.writeFileSync(hedef, eski);
    const r3 = kos();
    ok('6.9 --force yoksa var olan dosyaya dokunmaz', r3.status === 0 && /zaten var/.test(r3.stdout) && fs.readFileSync(hedef, 'utf8') === eski, r3.stdout.trim());
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }
}

/* ------------------------------------------------------------------ 6.10 */
{
  const set = (x, y) => { const k = karo('sinir', x, y); return k ? sinirCoz(k.local).set : ''; };
  const cikis = cikisAcikligi(TARIF, TARIF.cikislar.find((c) => c.kenar === 'kuzey'));
  const acik = new Set(cikis.arka.map(([x]) => x));
  const eksik = [], ikinci = [], iceride = [];
  for (let x = 0; x < W; x++) {
    if (!acik.has(x) && set(x, 0) !== 'ucurum') eksik.push(x);
    let bitti = false;
    for (let y = 0; y < H; y++) {
      const s = set(x, y);
      if (s && x >= TARIF.sinir.enCok && x < W - TARIF.sinir.enCok && y >= TARIF.sinir.enCok && y < H - TARIF.sinir.enCok) iceride.push(`${x},${y}`);
      if (s !== 'ucurum') bitti = true; else if (bitti) ikinci.push(`${x},${y}`);
    }
  }
  ok('6.10 kuzey boydan boya ucurum (yalniz dag yolunun acikligi haric)', !eksik.length && acik.size <= 8, ilk(eksik));
  ok('6.10 ikinci dag sirasi yok', !ikinci.length, ilk(ikinci));
  ok('6.10 sinir haritanin dis 12 karosunda', !iceride.length, ilk(iceride));
  let kaya = 0;
  for (let x = 13; x < W - 13; x++) for (let y = 7; y < 12; y++) if (set(x, y) === 'kaya') { kaya++; break; }
  ok('6.10 ucurumun dibinde kaya yiginlari', kaya > 150 && kaya < W * 0.8, `${kaya} sutun`);
  const { x, y } = TARIF.dogus;
  const s = nesneler.find((n) => n.ad === 'selale' && Math.abs(n.x / 16 - x) < 1 && n.y / 16 < 12);
  ok('6.10 nehir ucurum yuzunden selaleyle dogar, sinir delinmez', !!s && set(x, 2) === 'ucurum' && set(x, y) === 'ucurum' && bitOf('su', x, y + 2) === 15, s ? `${s.x / 16},${s.y / 16}` : 'yok');
}

/* ------------------------------------------------------------------ 6.11 */
{
  const say = (ad) => yersiz.filter((n) => n.ad === ad).length;
  ok('6.11 uc genis kopru, dort selale (dogus dahil), 12 gecit nesnesi', say('kopru_genis_arka') === 3 && say('kopru_genis_on') === 3 && say('kopru_basi') === 12 && say('selale') === 4
    && gecitler.every((g) => yersiz.some((n) => n.ad === g.nesne && Math.abs(n.x / 16 - (g.yuksek.x + g.alcak.x) / 2) < 5 && Math.abs(n.y / 16 - (g.yuksek.y + g.alcak.y) / 2) < 5)));
  const kuru = [];
  for (const { x, y } of TARIF.kopruler) {
    for (let j = -1; j <= 1; j++) { if (!yurunur(x - 4, y + j) || !yurunur(x + 4, y + j)) kuru.push(`tahta ${x},${y + j}`); for (const i of [-5, 5]) if (!varilir(x + i, y + j)) kuru.push(`uc ${x + i},${y + j}`); }
    for (const j of [-3, 3]) if (yurunur(x, y + j)) kuru.push(`altta su yok ${x},${y + j}`);
  }
  ok('6.11 kopruler iki kiyiyi baglar, altindan su gecer', !kuru.length, ilk(kuru));
  const [gx, gy] = TARIF.sigGecit.map(Math.round);
  ok('6.11 sig gecit yurunur, iki yaninda su', varilir(gx, gy) && !yurunur(gx, gy - 7) && !yurunur(gx, gy + 7));
  // Yikik kopru: iki kiyi yurunur ama yakinindan karsiya gecilmez
  const [yx, yy] = TARIF.yikikKopru.map(Math.round), kiyi = (yon) => { let y = yy; while (!yurunur(yx, y)) y += yon; return y; };
  const [ku, gu] = [kiyi(-1), kiyi(1)], karsi = yayil(yx, ku, { kutu: { x0: yx - 40, y0: yy - 40, x1: yx + 40, y1: yy + 40 } });
  ok('6.11 yikik kopruden gecilmez: iki kiyi var, 40 karo cevrede gecit yok', !yurunur(yx, yy) && yy - ku < 12 && gu - yy < 12 && !karsi[gu * W + yx], `${yx},${ku} ve ${yx},${gu}`);
  const acikKalan = [];
  for (let i = 0; i < W * H; i++) if (!arazi.kilit[i] && (veri.yukselti[i] || veri.sinir[i] || veri.yol[i] || veri.tas_yol[i])) acikKalan.push(`${i % W},${Math.floor(i / W)}`);
  for (const [x, y] of [...TARIF.parseller.map(([a, b]) => [a + 10, b + 10]), ...gecitler.flatMap((g) => g.kareler), ...TARIF.kopruler.map((k) => [k.x + 5, k.y])]) if (!arazi.kilit[y * W + x]) acikKalan.push(`${x},${y}`);
  const serbest = arazi.kilit.reduce((n, v) => n + !v, 0) / arazi.kilit.length;
  ok('6.11 kilit: yol, duvar, sinir, parsel, gecit ve kopru basina sus konmaz; gerisi acik', !acikKalan.length && serbest > 0.8, `${ilk(acikKalan)}; serbest %${Math.round(serbest * 100)}`);
  const boy = Buffer.byteLength(metin), gz = zlib.gzipSync(metin, { level: 6 }).length;
  ok('6.11 dosya butcesi: 24 MB ham, 2 MB gzip', boy <= 24e6 && gz <= 2e6, `${(boy / 1e6).toFixed(1)} MB, gzip ${(gz / 1e6).toFixed(2)} MB`);
  // Duragin adi (`label`) yolculuk menusunde gorunur, yerin adini tasiyabilir ("Değirmen Durağı")
  const duraksiz = map.spawns.filter((o) => o.kind === 'station_coach').reduce((m, o) => m.replaceAll(`"value":${JSON.stringify(o.props.label)}`, ''), metin);
  // Ic mekan kapisinin etiketi haritada gorunur, yerin adiyla ayni olabilir: her kapida bir kez
  const kapisiz = IC_KAPILAR.reduce((m, k) => m.replace(`"value":${JSON.stringify(k.etiket)}`, ''), duraksiz);
  const adlar = TARIF.yerler.filter((y) => kapisiz.includes(y.ad)).map((y) => y.ad);
  ok('6.11 haritada yer adi yok (durak adlari ve ic mekan kapilarinin etiketi haric)', !adlar.length, adlar.join());
  const kaynak = ['tools/gen-bolge.js', ...fs.readdirSync(abs('tools/bolge')).map((f) => `tools/bolge/${f}`)];
  ok('6.11 uretecte Math.random yok', kaynak.every((f) => !fs.readFileSync(abs(f), 'utf8').includes('Math.random')), kaynak.join());
}

/* ------------------------------------------------------------------ 6.12 */
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-parca-'));
  try {
    const parcaDosyasi = path.join(klasor, 'parca.tmj'), hedef = path.join(klasor, 'bolge.tmj');
    /** Parcanin elle degismis kopyasindan bos hedefe uretir. */
    const uret = (degis) => {
      const t = oku(PARCA_REL);
      degis(t, (ad) => t.layers.find((l) => l.name === ad));
      fs.writeFileSync(parcaDosyasi, JSON.stringify(t));
      fs.rmSync(hedef, { force: true });
      const r = spawnSync(process.execPath, [abs('tools/gen-bolge.js'), '--parca', parcaDosyasi, '--hedef', hedef, '--force'], { encoding: 'utf8' });
      return { durdu: r.status === 1 && !fs.existsSync(hedef), cikti: (/Error: (.*?)\n\s+at /s.exec(r.stderr)?.[1] ?? r.stdout + r.stderr).trim().replace(/\n\s*/g, ' | '), yazilan: r.status === 0 ? JSON.parse(fs.readFileSync(hedef, 'utf8')) : null };
    };
    const nesneleri = (t) => t.layers.find((l) => l.name === 'nesneler').objects;

    // Kasabanin ortasindaki ilk nesneye Tiled'dan ozellik verilir
    const ozellikler = [{ name: 'derinlik', type: 'int', value: 5 }, { name: 'soluk', type: 'bool', value: true }, { name: 'ari', type: 'bool', value: true }];
    let secilen;
    const a = uret((t, kat) => { secilen = kat('nesneler').objects.find((o) => o.x > 20 * 16 && o.x < 40 * 16 && o.y > 14 * 16 && o.y < 34 * 16 && !o.properties); secilen.properties = ozellikler; });
    const gelen = a.yazilan ? nesneleri(a.yazilan) : [], ozellikli = gelen.filter((o) => o.properties);
    ok('6.12 nesneye verilen ozellikler kaymis yerinde gelir, otekilere eklenmez', ozellikli.length === nesneleri(tmj).filter((o) => o.properties).length + 1
      && ozellikli.some((o) => Math.abs(o.x - secilen.x - TARIF.parca.x * 16) < 0.01 && Math.abs(o.y - secilen.y - TARIF.parca.y * 16) < 0.01 && JSON.stringify(o.properties) === JSON.stringify(ozellikler)), `${ozellikli.length} ozellikli nesne${a.yazilan ? '' : `; ${a.cikti}`}`);

    const bolgeSeti = (t) => { const firstgid = 5000; t.tilesets.push({ firstgid, source: '../tilesets/bolge_zemin.tsj' }); return firstgid; };
    const b = uret((t, kat) => { const g = bolgeSeti(t); kat('yol').data[20 * 64 + 30] = g + bolgeId('tas_yol', 15, 0); kat('cim').data[21 * 64 + 31] = g + bolgeId('orman_taban', 15, 0); kat('cim').data[21 * 64 + 32] = g + bolgeId('orman_taban', 15, 1); });
    ok('6.12 baska setin zemin karosu: durur, katmani, kareyi ve karoyu soyler, yazmaz', b.durdu && /büyük bölgeye taşınamıyor/.test(b.cikti)
      && /"yol" katmanı 30,20: "tas_yol" karosu \(bolge_zemin\)/.test(b.cikti) && /"cim" katmanı 31,21 ve 1 kare daha: "orman_taban" karosu/.test(b.cikti), b.cikti);

    const c = uret((t) => { t.layers.push({ ...t.layers.find((l) => l.name === 'derin'), id: 900, name: 'yukselti', data: new Array(64 * 48).fill(0) }, { id: 901, name: 'notlar', type: 'objectgroup', objects: [], visible: true, opacity: 1, x: 0, y: 0 }); });
    ok('6.12 taninmayan katman: durur, adini soyler, yazmaz', c.durdu && /"yukselti" katmanı/.test(c.cikti) && /"notlar" katmanı/.test(c.cikti), c.cikti);
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }

  // Gelen ve bilerek gelmeyen katmanlar: kod ile belge ayni seyi soyler
  const belge = fs.readFileSync(abs('docs/CONTENT.md'), 'utf8').split('## 49. ')[1], [, gecen, gecmeyen] = /\*\*geçenler\*\*:(.*?)\*\*Geçmeyenler\*\*:(.*?)\r?\n/s.exec(belge);
  const yalniz = (metinde, oteki) => (ad) => metinde.includes(`\`${ad}\``) && !oteki.includes(`\`${ad}\``);
  const eksik = [...TASINAN.filter((ad) => !yalniz(gecen, gecmeyen)(ad)), ...TASINMAYAN.filter((ad) => !yalniz(gecmeyen, gecen)(ad))];
  ok('6.12 tasinan ve tasinmayan katmanlar CONTENT.md 49 ile ayni', TASINAN.length > 0 && TASINMAYAN.length > 0 && !eksik.length, eksik.join());
}

/* ==================================================================== GOREV 7 */
const { parca: PARCA } = TARIF;
const parcada = (n, pay = 0) => n.x / 16 >= PARCA.x - pay && n.x / 16 <= PARCA.x + PARCA.w + pay && n.y / 16 >= PARCA.y - pay && n.y / 16 <= PARCA.y + PARCA.h + pay;
/** Task 6'nin yapilari (kopru, gecit, cikis): yolun ustunde ya da yaninda durmak isleri. */
const cikisOnleri = TARIF.cikislar.map((c) => cikisAcikligi(TARIF, c).on);
const yapi = (n) => /^(kopru|selale|merdiven|rampa|esik)/.test(n.ad) || (['bariyer', 'devrik', 'tabela'].includes(n.ad) && cikisOnleri.some((o) => Math.abs(n.x / 16 - o.x) < 9 && Math.abs(n.y / 16 - o.y) < 9));
/** Bitkiler ve kasabanin parca disindaki nesneleri. */
const yeniler = yersiz.filter((n) => !parcada(n, 0.5) && !yapi(n));       // parcanin dibindeki agaclarin ayagi kenardan bir kac piksel tasar
const kareOf = (n) => [Math.floor(n.x / 16), Math.floor((n.y - 4) / 16)];      // ayagin durdugu kare
const SINIR_KASABA = TARIF.kasaba.sinir;
const kasabada = (x, y) => { let c = false; for (let i = 0, j = SINIR_KASABA.length - 1; i < SINIR_KASABA.length; j = i++) { const [a, b] = SINIR_KASABA[i], [e, f] = SINIR_KASABA[j]; if ((b > y) !== (f > y) && x < (e - a) * (y - b) / (f - b) + a) c = !c; } return c; };
const yolKare = (x, y) => veri.yol[y * W + x] || veri.tas_yol[y * W + x];
const yollar = yolEgrileri(TARIF);

/* ------------------------------------------------------------------ 7.1 */
{
  const evler = yersiz.filter((n) => n.ad === 'kulube');
  ok('7.1 on dort ev', evler.length === 14 && evler.every((n) => kasabada(n.x / 16, n.y / 16)), `${evler.length}`);
  const bahcesiz = evler.filter((e) => !yersiz.some((n) => n.ad === 'sebze_bahcesi' && Math.hypot(n.x - e.x, n.y - e.y) < 9 * 16)
    || nesneler.filter((n) => /^saksi_/.test(n.ad) && Math.hypot(n.x - e.x, n.y - e.y) < 4 * 16).length < 2
    || nesneler.filter((n) => /^(papatya|cigdem|safran|gelincik|lavanta|kantaron)$/.test(n.ad) && Math.hypot(n.x - e.x, n.y - e.y) < 5 * 16).length < 5);
  ok('7.1 her evin bahcesi, saksilari ve cicekleri var', !bahcesiz.length && yersiz.filter((n) => n.ad === 'sebze_bahcesi').length === 14, ilk(bahcesiz.map((n) => `${n.x / 16},${n.y / 16}`)));
  const eksik = TARIF.kasaba.insaat.filter(([, x, y, g, h]) => {
    const ic = nesneler.filter((n) => Math.abs(n.x / 16 - x) <= g / 2 + 0.6 && n.y / 16 >= y - h - 0.6 && n.y / 16 <= y + 0.6), say = (re) => ic.filter((n) => re.test(n.ad)).length;
    return say(/^cit/) < g + h || say(/^odun$/) < 1 || say(/^fici$/) < 1;
  });
  ok('7.1 uc insaat yeri: cit, odun, fici', TARIF.kasaba.insaat.length === 3 && !eksik.length, ilk(eksik.map((e) => e[0])));
  // Avlunun kapisi alt citin ortasinda; bariyer onu kapatir, tabela kapinin disinda durur
  const kapisiz = [];
  for (const [ad, cx, y, g] of TARIF.kasaba.insaat) {
    const x0 = Math.floor(cx - g / 2), orta = x0 + g / 2, bul = (re, dx, dy) => nesneler.filter((n) => re.test(n.ad) && Math.abs(n.x / 16 - orta) < dx && Math.abs(n.y / 16 - y) < dy);
    const kapi = Array.from({ length: g }, (_, i) => x0 + i).filter((x) => !nesneler.some((n) => n.ad === 'cit' && Math.floor(n.x / 16) === x && Math.abs(n.y / 16 - y + 0.25) < 0.3));
    const kayma = kapi.reduce((a, x) => a + x + 0.5, 0) / kapi.length - orta;
    if (!kapi.length || Math.abs(kayma) > 0.01) kapisiz.push(`${ad} kapisi ortadan ${kayma} karo kaymis`);
    if (bul(/^bariyer$/, 0.1, 2).length !== 1 || kapi.some((x) => varilir(x, y - 3))) kapisiz.push(`${ad} bariyeri kapiyi kapatmiyor`);
    const tabela = bul(/^tabela$/, g / 2, 1.5);
    if (tabela.length !== 1 || tabela.some((n) => { const k = cizimKutusu(n); return k.x < (kapi.at(-1) + 1) * 16 && k.x + k.w > kapi[0] * 16; })) kapisiz.push(`${ad} tabelasi kapida`);
  }
  ok('7.1 insaat kapisi ortada, bariyer kapatir, tabela kapida durmaz', !kapisiz.length, ilk(kapisiz));

  // Kasaba sinirinin cizgisi: 2 karo yakininda sur ya da cit olmayan payi
  const engel = nesneler.filter((n) => /^(sur_|cit)/.test(n.ad)).map((n) => [n.x / 16, n.y / 16]);
  let acik = 0, toplam = 0;
  SINIR_KASABA.forEach(([a, b], i) => {
    const [c, d] = SINIR_KASABA[(i + 1) % SINIR_KASABA.length], adim = Math.ceil(Math.hypot(c - a, d - b) * 2);
    for (let s = 0; s < adim; s++) { const x = a + (c - a) * s / adim, y = b + (d - b) * s / adim; toplam++; if (!engel.some(([p, q]) => Math.hypot(p - x, q - y) <= 2)) acik++; }
  });
  ok('7.1 kasaba sinirinin en az %60i acik (sur, cit yok)', acik / toplam >= 0.6, `%${Math.round(100 * acik / toplam)}`);

  // Dort yon: disaridan yola hic basmadan kasabanin icine varilir
  const yolKapali = new Set();
  for (let i = 0; i < W * H; i++) if (veri.yol[i] || veri.tas_yol[i]) yolKapali.add(i);
  const xs = SINIR_KASABA.map((p) => p[0]), ys = SINIR_KASABA.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs) - 12, Math.max(...xs) + 12, Math.min(...ys) - 12, Math.max(...ys) + 12];
  const yonler = {
    kuzey: { bas: [560, y0], kutu: { x0, y0, x1, y1: 118 } }, guney: { bas: [560, y1], kutu: { x0, y0: 160, x1, y1 } },
    dogu: { bas: [x1, 131], kutu: { x0: 650, y0: 112, x1, y1: 147 } }, bati: { bas: [x0, 146], kutu: { x0, y0: 113, x1: 505, y1: 152 } },
  };
  const kapali = Object.entries(yonler).filter(([, { bas: [bx2, by2], kutu }]) => {
    const [a, b] = [0, 1, 2, 3, 4, 5].flatMap((r) => [[bx2 + r, by2], [bx2 - r, by2], [bx2, by2 + r], [bx2, by2 - r]]).find(([p, q]) => yurunur(p, q) && !yolKapali.has(q * W + p) && p >= kutu.x0 && p <= kutu.x1 && q >= kutu.y0 && q <= kutu.y1);
    const gor = yayil(a, b, { kapali: yolKapali, kutu });
    let ic = 0;
    for (let y = kutu.y0; y <= kutu.y1; y++) for (let x = kutu.x0; x <= kutu.x1; x++) if (gor[y * W + x] && kasabada(x + 0.5, y + 0.5)) ic++;
    return ic < 60;
  }).map(([ad]) => ad);
  ok('7.1 kasabaya dort yonden yolsuz girilir', !kapali.length, kapali.join());

  // Guney kapisi: kiris, iki direk, iki yanda kule; aciklik kapaninca surdan gecilmez
  const [gx, gy] = TARIF.kasaba.sur.kapi, yakin = (ad) => nesneler.filter((n) => n.ad === ad && Math.abs(n.x / 16 - gx) < 7 && Math.abs(n.y / 16 - gy) < 1);
  const kapiAcik = Array.from({ length: 6 }, (_, i) => (gy - 1) * W + gx - 3 + i);
  const onunde = yayil(gx, gy + 3, { kapali: new Set(kapiAcik), kutu: { x0: gx - 14, y0: gy - 6, x1: gx + 16, y1: gy + 6 } });
  ok('7.1 guney kapisi: kiris, iki direk, iki kule; 6 karo acik, yaninda bosluk yok', yakin('sur_kapi').length === 1 && yakin('sur_direk').length === 2
    && yakin('sur_kule').length === 2 && yakin('sur_kule').every((n) => Math.abs(Math.abs(n.x - gx * 16) - KAPI_YANI.sur_kule) < 1) && kapiAcik.every((i) => meydandan[i]) && !onunde[(gy - 4) * W + gx], `${gx},${gy}`);
  const sokaklar = yollar.filter((e) => e.tur === 'sokak'), fenerler = yeniler.filter((n) => n.ad === 'fener');
  ok('7.1 sokak fenerleri: sokak boyunca, yolun ustunde degil', fenerler.length >= 18 && fenerler.every((n) => { const [x, y] = kareOf(n); return !yolKare(x, y) && sokaklar.some((e) => e.noktalar.some(([a, b]) => Math.hypot(a - n.x / 16, b - n.y / 16) < 5)); }), `${fenerler.length} fener`);
}

/* ------------------------------------------------------------------ 7.2 */
{
  // Cizilmis yola (kare merkezleri) ve kesik kesik patikanin egrisine uzaklik
  const yakinYol = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.hypot(i, j) <= 2 && icinde(x + i, y + j) && yolKare(x + i, y + j)) return true; return false; };
  const patika = new Set(yollar.filter((e) => e.tur === 'patika').flatMap((e) => e.noktalar.flatMap(([a, b]) => { const l = []; for (let y = Math.floor(b) - 3; y <= b + 3; y++) for (let x = Math.floor(a) - 3; x <= a + 3; x++) if (Math.hypot(x + 0.5 - a, y + 0.5 - b) < 2.7) l.push(y * W + x); return l; })));
  const onde = [...gecitler.flatMap((g) => g.kareler), ...TARIF.kopruler.flatMap((k) => [-5, 5].flatMap((i) => [-1, 0, 1].map((j) => [k.x + i, k.y + j])))];
  // Kapinin iki kulesi kapidan sayilir: yolun iki yaninda durmak isleri
  const [kapiX, kapiY] = TARIF.kasaba.sur.kapi, kapidan = (n) => /^sur_(kapi|direk)$/.test(n.ad) || (n.ad === 'sur_kule' && Math.hypot(n.x / 16 - kapiX, n.y / 16 - kapiY) < 7);
  const yakin = [];
  for (const n of yeniler) for (const [x, y] of tabanHucreleri(n)) {
    if (n.ad === 'fener' || kapidan(n)) { if (yolKare(x, y)) yakin.push(`${n.ad} yolda ${x},${y}`); continue; }
    if (yakinYol(x, y) || patika.has(y * W + x) || onde.some(([a, b]) => Math.hypot(a - x, b - y) <= 2)) yakin.push(`${n.ad} ${x},${y}`);
  }
  ok('7.2 yolun, patikanin, gecidin ve kopru basinin 2 karo yakininda kati nesne yok', !yakin.length, ilk(yakin));
  const kapali = yersiz.filter((n) => n.ad === 'kulube').filter((n) => { const x = Math.round(n.x / 16), y = Math.round(n.y / 16); return ![[x - 1, y], [x, y], [x - 1, y + 1], [x, y + 1]].every(([a, b]) => varilir(a, b)); });
  ok('7.2 her ev kapisinin onune varilir', !kapali.length, ilk(kapali.map((n) => `${n.x / 16},${n.y / 16}`)));
  // Agac tepesi yolu ortmez: yolun ortasi hicbir agacin resminde kalmaz
  const AGAC = /^(agac_|cam$|cam_buyuk|hus|sogut|yaban_mese|akasya|kuru_agac)/;
  const izgara = new Map();
  for (const e of yollar) for (const [a, b] of e.noktalar) { const k = `${Math.floor(a)},${Math.floor(b)}`; if (!izgara.has(k)) izgara.set(k, []); izgara.get(k).push([a * 16, b * 16]); }
  const orten = yeniler.filter((n) => AGAC.test(n.ad)).filter((n) => { const k = cizimKutusu(n); for (let y = Math.floor(k.y / 16); y <= (k.y + k.h) / 16; y++) for (let x = Math.floor(k.x / 16); x <= (k.x + k.w) / 16; x++) if ((izgara.get(`${x},${y}`) || []).some(([a, b]) => a > k.x && a < k.x + k.w && b > k.y && b < k.y + k.h)) return true; return false; });
  ok('7.2 agac tepesi yolun ve patikanin ortasini ortmez', !orten.length, ilk(orten.map((n) => `${n.ad} ${(n.x / 16).toFixed(1)},${(n.y / 16).toFixed(1)}`)));
  // Bahcelerin kapisi, kapinin onu ve ici. Bahce yataktan bulunur; en sag citine kadar surer
  const bahceler = yersiz.filter((n) => n.ad === 'sebze_bahcesi').map((n) => {
    const x0 = Math.floor(n.x / 16) - 1, y0 = Math.floor(n.y / 16) - 1;
    const sag = Math.min(...yersiz.filter((c) => c.ad === 'cit_dik' && c.x > n.x && Math.abs(c.y - n.y) < 24).map((c) => Math.floor(c.x / 16)));
    return { ad: `${n.x / 16},${n.y / 16}`, kapi: [x0 + 1, y0 + 2], on: [x0 + 1, y0 + 3], ic: Array.from({ length: (sag - x0) * 2 }, (_, i) => [x0 + i % (sag - x0), y0 + Math.floor(i / (sag - x0))]) };
  });
  const kapaliBahce = bahceler.flatMap((b) => [['onu', [b.on]], ['kapisi', [b.kapi]], ['ici', b.ic]].filter(([, k]) => !k.every(([x, y]) => varilir(x, y))).map(([ne]) => `${b.ad} ${ne}`));
  ok('7.2 her bahcenin kapisina, onune ve icine varilir', bahceler.length === 14 && bahceler.every((b) => b.ic.length === 6 || b.ic.length === 10) && !kapaliBahce.length, ilk(kapaliBahce));
  // Karada yurunen her yere varilir. Bunun disinda kalan her cep asagidakilerden biri olmak zorunda
  const adacik = TARIF.yerler.find((q) => q.no === TARIF.adacikNo), cikisArkasi = new Set(TARIF.cikislar.flatMap((c) => { const a = cikisAcikligi(TARIF, c); return [...a.arka, ...a.kareler]; }).map(([x, y]) => y * W + x));
  const IZINLI = [
    ['adacik', 1, ([x, y]) => Math.hypot((x + 0.5 - adacik.x) / 12, (y + 0.5 - adacik.y) / 8.5) < 1, Infinity],
    ['insaat avlusu', 6, ([x, y]) => TARIF.kasaba.insaat.some(([, cx, q, g, h]) => x >= cx - g / 2 && x < cx + g / 2 && y >= q - h && y < q), Infinity],
    ['cikisin arkasi', 3, ([x, y]) => cikisArkasi.has(y * W + x), Infinity],
    ['sinir girintisi', 15, ([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => icinde(x + a, y + b) && veri.sinir[(y + b) * W + x + a]), 2],
  ].map(([ad, enCok, icindeMi, kare]) => ({ ad, enCok, icindeMi, kare, adet: 0 }));
  const gorulen = Uint8Array.from(meydandan), cepler = [];
  for (let i = 0; i < W * H; i++) {
    if (gorulen[i] || !yurunur(i % W, Math.floor(i / W))) continue;
    const g = yayil(i % W, Math.floor(i / W)), kareler = [];
    g.forEach((v, k) => { if (v) { gorulen[k] = 1; kareler.push([k % W, Math.floor(k / W)]); } });
    const izin = IZINLI.find((q) => kareler.length <= q.kare && kareler.every(q.icindeMi));
    if (izin) izin.adet++; else cepler.push(`${kareler[0]} (${kareler.length} kare)`);
  }
  const fazla = IZINLI.filter((q) => q.adet > q.enCok).map((q) => `${q.ad} ${q.adet} > ${q.enCok}`);
  ok('7.2 izin listesi disinda kapali cep yok', !cepler.length && !fazla.length, `${ilk([...cepler, ...fazla])}; izinli: ${IZINLI.map((q) => `${q.ad} ${q.adet}`).join(', ')}`);
}

/* ------------------------------------------------------------------ 7.3 */
const dogaKare = (x, y) => karo('doga', x, y)?.name || 'cayir';
{
  const parselde = (x, y) => TARIF.parseller.some(([a, b]) => x >= a && x < a + 20 && y >= b && y < b + 20);
  const cayirKare = (x, y) => arazi.doga[y * M + x] === 0 && !veri.su[y * W + x] && !parselde(x, y) && !veri.sinir[y * W + x];
  const susSay = new Uint16Array(W * H);
  for (const n of nesneler) { const [x, y] = kareOf(n); if (icinde(x, y)) susSay[y * W + x]++; }
  const pencereler = [];
  for (let i = 0; pencereler.length < 200 && i < 5000; i++) {
    const x0 = Math.floor(hash(i, 1, 701) * (W - 64)) + 12, y0 = Math.floor(hash(i, 2, 701) * (H - 46)) + 12;
    let cayir = 0, sus = 0;
    for (let y = y0; y < y0 + 22; y++) for (let x = x0; x < x0 + 40; x++) if (cayirKare(x, y)) { cayir++; sus += susSay[y * W + x]; }
    if (cayir >= 440) pencereler.push({ x0, y0, sus, oran: sus / cayir });
  }
  const bos = pencereler.filter((p) => p.sus < 12);
  ok('7.3 cayir pencerelerinin en az %95inde 12 sus', pencereler.length === 200 && bos.length <= 10, `${pencereler.length} pencere, ${bos.length} seyrek; en az ${Math.min(...pencereler.map((p) => p.sus))}`);
  const TURLER = ['gelincik', 'lavanta', 'kantaron', 'papatya', 'safran', 'cigdem'];
  const say = Object.fromEntries(TURLER.map((t) => [t, nesneler.filter((n) => n.ad === t).length]));
  ok('7.3 alti cicek turunun her birinden en az 500', Object.values(say).every((n) => n >= 500), JSON.stringify(say));
  const obek = {};
  for (const t of TURLER) {
    const kova = new Map();
    for (const n of nesneler) if (n.ad === t) { const k = `${Math.floor(n.x / 192)},${Math.floor(n.y / 192)}`; kova.set(k, (kova.get(k) || 0) + 1); }   // 12 x 12 karoluk kareler
    const secilen = [];
    for (const [k, n] of kova) { const [a, b] = k.split(',').map(Number); if (n >= 15 && !secilen.some(([c, d]) => Math.max(Math.abs(a - c), Math.abs(b - d)) < 2)) secilen.push([a, b]); }
    obek[t] = secilen.length;
  }
  ok('7.3 cicek tarlalari: en az 20 ayri obek (12 x 12 karoda ayni turden 15), her turden var', Object.values(obek).reduce((a, b) => a + b) >= 20 && Object.values(obek).every((n) => n >= 1), JSON.stringify(obek));
  const ari = nesneler.filter((n) => n.props.ari).length, cekirge = nesneler.filter((n) => n.props.cekirge).length;
  const tarlada = (liste, [x, y, r, ad]) => liste.filter((n) => (ad === 'karisik' ? TURLER.includes(n.ad) : n.ad === ad) && Math.hypot(n.x / 16 - x, n.y / 16 - y) < r).length;
  // Yerin koydugu cicek sayilmaz; butunuyle bir yerin 7 karoluk cemberinde kalan tarlaya (adacik) bakilmaz, oranin cicegi kullanicinindir
  const yerin = ([x, y, r]) => TARIF.yerler.some((q) => Math.hypot(q.x - x, q.y - y) + r <= 7);
  const ciliz = TARIF.cicekTarlalari.filter((t) => !yerin(t) && tarlada(yersiz, t) < t[2] * 2);
  ok('7.3 tarifteki her adli tarlada kendi cicegi bol', !ciliz.length, ilk(ciliz.map(String)));
  ok('7.3 bocek kaynaklari: ari ciceklerde, cekirge kuru otta', ari > 1500 && cekirge > 500, `${ari} ari cicegi, ${cekirge} kuru ot`);
  ok('7.3 aycicegi seyrek (nesne basina gece gecisi)', (() => { const l = nesneler.filter((n) => n.ad === 'aycicegi'); return l.length >= 10 && l.length <= 200 && l.every((a) => l.filter((b) => Math.abs(a.x - b.x) < 320 && Math.abs(a.y - b.y) < 176).length <= 12); })(), `${nesneler.filter((n) => n.ad === 'aycicegi').length}`);
}

/* ------------------------------------------------------------------ 7.4 */
{
  const yanlis = [];
  for (const n of yeniler) {
    const [x, y] = kareOf(n), d = dogaKare(x, y), yer = `${n.ad} ${x},${y} (${d})`;
    if (/^(akasya|kuru_ot)/.test(n.ad) && d !== 'bozkir') yanlis.push(yer);
    if (/^cam(_buyuk)?$/.test(n.ad) && (d === 'bozkir' || d === 'kayalik')) yanlis.push(yer);
    if (bitOf('su', x, y) === 15 && n.ad !== 'nilufer') yanlis.push(`suda ${yer}`);
    if (n.ad === 'nilufer' && bitOf('su', x, y) !== 15) yanlis.push(`karada ${yer}`);
    if (/^(agac_|cam$|cam_buyuk|hus|sogut|yaban_mese|akasya|kuru_agac)/.test(n.ad) && bitOf('kum', x, y)) yanlis.push(`kumda ${yer}`);
  }
  ok('7.4 bitki yerine uyar', !yanlis.length, ilk(yanlis));
  const turler = new Set(yeniler.map((n) => n.ad));
  const eksik = ['cam_buyuk', 'yaban_mese', 'yaban_mese2', 'hus2', 'akasya', 'akasya2', 'kuru_agac', 'kuru_agac2', 'kuru_ot', 'kuru_ot2', 'bozkir_calisi', 'kaya_b', 'sogut', 'agac_pembe'].filter((t) => !turler.has(t));
  ok('7.4 her dogal alanin kendi bitkileri var', !eksik.length, eksik.join());
}

/* ------------------------------------------------------------------ 7.5 */
{
  const kumda = (n) => { const [x, y] = kareOf(n); return bitOf('kum', x, y) > 0; }, say = (re) => yeniler.filter((n) => re.test(n.ad) && kumda(n)).length;
  const [kabuk, dal, saz] = [say(/^kabuk/), say(/^suruklenmis_dal$/), say(/^saz$/)];
  ok('7.5 kumda en az 40 kabuk, 15 suruklenmis dal; kiyida 300 saz', kabuk >= 40 && dal >= 15 && saz >= 300, `${kabuk} kabuk, ${dal} dal, ${saz} saz`);
}

/* ------------------------------------------------------------------ 7.6 */
{
  const dolu = [];
  for (const n of nesneler) { const [x, y] = kareOf(n); if (TARIF.parseller.some(([a, b]) => x >= a && x < a + 20 && y >= b && y < b + 20)) dolu.push(`${n.ad} ${x},${y}`); }
  ok('7.6 parsellerde hic nesne yok', !dolu.length, ilk(dolu));
  const yakin = [];
  for (const n of yeniler) for (const [x, y] of tabanHucreleri(n)) { const q = TARIF.yerler.find((p) => Math.hypot(p.x - x, p.y - y) <= 7); if (q) yakin.push(`${q.no}: ${n.ad} ${x},${y}`); }
  ok('7.6 yerlerin 7 karo cevresinde kati nesne yok', !yakin.length, ilk(yakin));
}

/* ------------------------------------------------------------------ 7.7 */
{
  // Istemcinin acilista yaptigi isin toplami. Uc olcumun en iyisi: makine baska isle doluyken test oynamasin
  const ac = () => {
    const t0 = performance.now(), j = JSON.parse(metin), m = new TiledMap(j, REL, { tileShadows: golgeler, tilesetDefs: readTilesetDefs(j, abs(REL)) });
    new CanliDunya({ map: m, nesneler: nesneleriCoz(m), tohum: 1 });
    return performance.now() - t0;
  };
  const sureler = [ac(), ac(), ac()];
  ok('7.7 harita, nesneler ve canli dunya en cok 1500 ms icinde acilir', Math.min(...sureler) <= 1500, `${sureler.map((s) => s.toFixed()).join(' / ')} ms, ${nesneler.length} nesne`);
  // Bir ekranda (40 x 22) en cok kac nesne: kare isi kasabadakini asmasin
  const kova = new Map();
  for (const n of nesneler) { const k = `${Math.floor(n.x / 160)},${Math.floor(n.y / 176)}`; kova.set(k, (kova.get(k) || 0) + 1); }
  let cok = 0, nerede = '';
  for (const k of kova.keys()) { const [a, b] = k.split(',').map(Number); let s = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) s += kova.get(`${a + i},${b + j}`) || 0; if (s > cok) { cok = s; nerede = `${a * 10},${b * 11}`; } }
  ok('7.7 bir ekranda en cok 330 nesne', cok <= 330, `${cok} (${nerede})`);
}

/* ------------------------------------------------------------------ 7.8 */
{
  // Citin sahibi: en yakin bahce ya da insaat yeri. Yalniz ayni sahibin parcalari degisebilir
  const sahipler = [...yersiz.filter((n) => n.ad === 'sebze_bahcesi').map((n) => ({ x: n.x, y: n.y - 16, rx: 40, ry: 32 })), ...TARIF.kasaba.insaat.map(([, x, y, g, h]) => ({ x: x * 16, y: (y - h / 2) * 16, rx: g * 8, ry: h * 8 }))];
  const sahip = (n) => { let en = Infinity, no = -1; sahipler.forEach((s, i) => { const d = Math.max(Math.abs(n.x - s.x) / s.rx, Math.abs(n.y - 8 - s.y) / s.ry); if (d < en) { en = d; no = i; } }); return no; };
  const liste = yersiz.filter((n) => /^(cit|cit_dik|sebze_bahcesi|kulube)$/.test(n.ad) && !(parcada(n) && n.ad !== 'sebze_bahcesi')).map((n) => ({ n, k: cizimKutusu(n), s: n.ad === 'kulube' ? `ev ${n.id}` : sahip(n) }));
  const parcaKutulari = yersiz.filter((n) => parcada(n) && /^(cit|cit_dik|bina_|kopru)/.test(n.ad)).map((n) => ({ n, k: cizimKutusu(n), s: 'parca' }));
  const binen = [];
  for (const [i, a] of liste.entries()) for (const b of [...liste.slice(i + 1), ...parcaKutulari]) if (a.s !== b.s && a.k.x < b.k.x + b.k.w && b.k.x < a.k.x + a.k.w && a.k.y < b.k.y + b.k.h && b.k.y < a.k.y + a.k.h) binen.push(`${a.n.ad} ${a.n.x / 16},${a.n.y / 16} - ${b.n.ad} ${b.n.x / 16},${b.n.y / 16}`);
  // Agac taci: resmin kutusu, kendisinden ONCE cizilen (arkada kalan) ev, bahce ve citin ustune gelmez
  const tac = yeniler.filter((n) => /^(agac_|cam$|cam_buyuk|hus|sogut|yaban_mese|akasya|kuru_agac)/.test(n.ad)).flatMap((n) => {
    const k = cizimKutusu(n), o = liste.find((b) => siraAnahtari(b.n) < siraAnahtari(n) && k.x < b.k.x + b.k.w && b.k.x < k.x + k.w && k.y < b.k.y + b.k.h && b.k.y < k.y + k.h);
    return o ? [`${n.ad} ${(n.x / 16).toFixed(1)},${(n.y / 16).toFixed(1)} -> ${o.n.ad} ${o.n.x / 16},${o.n.y / 16}`] : [];
  });
  ok('7.8 agac taci evin, bahcenin, citin onunu ortmez', !tac.length, ilk(tac));
  ok('7.8 kasabada ust uste binen ev, bahce ya da cit yok', liste.length > 200 && !binen.length, `${liste.length} parca; ${ilk(binen)}`);
}

/* ------------------------------------------------------------------ 7.9 */
{
  const s = canliSekilleri(map), suda = (x, y) => bitOf('su', Math.floor(x / 16), Math.floor(y / 16)) === 15, golde = (e, [a, b, p, q]) => Math.hypot((e.cx / 16 - a) / p, (e.cy / 16 - b) / q) < 1.15;
  ok('7.9 canli katmani uyarisiz okunur', !s.uyarilar.length, ilk(s.uyarilar));
  const ptmj = oku(PARCA_REL), eski = ptmj.layers.find((l) => l.name === 'canli').objects, yeni = katman('canli').objects;
  const ozu = ({ id, x, y, ...o }, dx = 0, dy = 0) => JSON.stringify({ ...o, x: x + dx, y: y + dy }), hepsi = new Set(yeni.map((o) => ozu(o)));
  const gelmeyen = eski.filter((o) => !hepsi.has(ozu(o, PARCA.x * 16, PARCA.y * 16)));
  ok('7.9 parcanin canlilari kaymis yerinde', eski.length > 0 && !gelmeyen.length, ilk(gelmeyen.map((o) => o.name)));
  const say = TARIF.goller.map((g) => [s.baliklar.filter((e) => golde(e, g)).length, s.ordekYollari.filter((e) => golde(e, g)).length]);
  const nehirde = s.baliklar.filter((e) => !TARIF.goller.some((g) => golde(e, g)) && !parcada({ x: e.cx, y: e.cy })).length;
  ok('7.9 gol basina 4 balik, 1 ordek yolu; nehirde balik', say.every(([b, o]) => b === 4 && o === 1) && nehirde >= 6, `${JSON.stringify(say)}; nehirde ${nehirde}`);
  const kuru = [...s.baliklar, ...s.ordekYollari].filter((e) => !parcada({ x: e.cx, y: e.cy })).filter((e) => Array.from({ length: 24 }, (_, i) => i / 24 * 2 * Math.PI).some((a) => !suda(e.cx + e.rx * Math.cos(a), e.cy + e.ry * Math.sin(a))));
  ok('7.9 balik ve ordek yolu butunuyle suda', !kuru.length, ilk(kuru.map((e) => `${(e.cx / 16).toFixed()},${(e.cy / 16).toFixed()}`)));
  const kus = s.kusAlanlari.filter((a) => !parcada({ x: a.x + a.w / 2, y: a.y + a.h / 2 }));
  const kotu = kus.filter((a) => { let n = 0, acik = 0; for (let y = a.y / 16; y < (a.y + a.h) / 16; y++) for (let x = a.x / 16; x < (a.x + a.w) / 16; x++) { n++; if (varilir(Math.floor(x), Math.floor(y)) && !veri.kum[Math.floor(y) * W + Math.floor(x)]) acik++; } return acik / n < 0.85; });
  ok('7.9 kasabada ve cayirda 12 kus alani, acik cimende', kus.length === 12 && !kotu.length && kus.filter((a) => kasabada((a.x + a.w / 2) / 16, (a.y + a.h / 2) / 16)).length >= 3, `${kus.length}; ${ilk(kotu.map((a) => `${a.x / 16},${a.y / 16}`))}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
