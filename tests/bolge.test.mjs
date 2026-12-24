/**
 * ILK BUYUK BOLGE (meadowbrook_ovasi, 768 x 672) - tools/gen-bolge.js ciktisi. Sunucu gerekmez.
 *
 *   6.1  olcu, katman sirasi, sahne kaydi; DENEME_SAHNE olmadan yuklenmez
 *   6.2  meydandan 12 gecidin iki yanina, 3 cikisin onune ve 32 yere yurunur
 *   6.3  harita kenari ne yuruyerek ne isikla sizar; cikislar bariyerle kapali
 *   6.4  katlar yalniz gecitlerden bagli
 *   6.5  her yol ve patika bastan sona yurunur; kati yalniz kendi gecidinde degistirir
 *   6.6  kumsalin eni degisir
 *   6.7  bugunku Meadowbrook parcasi birebir gelir, kendi dosyasi degismez
 *   6.8  22 parsel duz, bos acik cim
 *   6.9  uretim belirli; Tiled'da elle degismis dosya ezilmez
 *   6.10 kuzeyde tek ucurum; sinir dis 12 karoda
 *   6.11 kopru, selale ve sig gecit; dosya butcesi; haritada yer adi yok
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { nesneleriCoz } from '../shared/nesne.js';
import { tileShadowTable } from '../shared/tiles.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content } from '../server/content/content.js';
import { zeminKatmanlari } from '../tools/dunya/harita.js';
import { sizintiBul, isikSizintisiBul } from '../tools/dunya/sizinti.js';
import { sinirCoz } from '../tools/dunya/sinirDuzen.js';
import { TARIF } from '../tools/bolge/tarif.js';
import { yolEgrileri, gecitAcikligi, cikisAcikligi } from '../tools/bolge/arazi.js';
import { parcaCoz } from '../tools/bolge/parca.js';
import { araziHazirla, bolgeKur, ozetHesapla } from '../tools/gen-bolge.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const sha = (veri) => crypto.createHash('sha256').update(veri).digest('hex');
const REL = 'assets/maps/meadowbrook_ovasi.tmj', PARCA_REL = 'assets/maps/meadowbrook.tmj';
const KATMANLAR = ['cim', 'acik_cim', 'doga', 'yol', 'tas_yol', 'kum', 'su', 'derin', 'yukselti', 'sinir', 'nesneler', 'spawns', 'canli', 'zones', 'lights', 'collision_elle', 'collision_oto'];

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
  const s = oku('data/scenes.json').scenes.find((q) => q.id === 'meadowbrook_ovasi');
  ok('6.1 sahne kaydi: kapali deneme sahnesi, ad Meadowbrook, sis olcusu', !!s && s.name === 'Meadowbrook' && s.map === REL && s.kapali === true && s.deneme === true
    && s.pvp === false && s.dayLengthMin === 48 && s.ambient === 'meadow' && JSON.stringify(s.sis) === '{"hucre":8,"genis":20,"yuksek":11}', JSON.stringify(s));
  const acik = new Content(ROOT, { denemeSahne: 'meadowbrook_ovasi' }), normal = new Content(ROOT);
  ok('6.1 DENEME_SAHNE verilince yuklenir', acik.denemeSahne === 'meadowbrook_ovasi' && acik.sceneList.some((q) => q.id === 'meadowbrook_ovasi') && !acik.sahneHatalari.length, acik.sahneHatalari.join());
  ok('6.1 verilmeyince yuklenmez', !normal.sceneList.some((q) => q.id === 'meadowbrook_ovasi') && normal.kapaliSahneler.has('meadowbrook_ovasi'));
  for (const f of ['config/dunya-deneme.env', 'config/dunya-deneme-gece.env']) {
    ok(`6.1 ${f}: DENEME_SAHNE`, /^DENEME_SAHNE=meadowbrook_ovasi\r?$/m.test(fs.readFileSync(abs(f), 'utf8')));
  }
  ok('6.1 gecit yok, tek guvenli bolge kasabanin siniri', !map.portals.length && !map.entries.length
    && map.zones.filter((z) => z.kind === 'safe').length === 1 && map.zones.length === 2, map.zones.map((z) => z.name).join());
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
  const yok = TARIF.yerler.filter((y) => !varilir(y.x, y.y)).map((y) => `${y.no} ${y.ad} ${y.x},${y.y}`);
  ok('6.2 33 yerin 32sine varilir (adacik haric)', TARIF.yerler.length === 33 && yok.length === 1 && yok[0].startsWith('27 '), ilk(yok));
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
  const yeni = zeminKatmanlari(p.kose, ilkGid);
  const farkli = Object.keys(yeni).filter((ad) => yeni[ad].join() !== ptmj.layers.find((l) => l.name === ad).data.join());
  ok('6.7 parcaCoz + zeminKatmanlari parcanin zeminini birebir geri verir', p.kose.length === 49 && p.kose[0].length === 65 && !farkli.length, farkli.join());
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
  ok('6.8 22 parsel 20 x 20 duz acik cim, yurunur, yolsuz', TARIF.parseller.length === 22 && !bozuk.length, ilk(bozuk));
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
  const say = (ad) => nesneler.filter((n) => n.ad === ad).length;
  ok('6.11 uc genis kopru, dort selale (dogus dahil), 12 gecit nesnesi', say('kopru_genis_arka') === 3 && say('kopru_genis_on') === 3 && say('kopru_basi') === 12 && say('selale') === 4
    && gecitler.every((g) => nesneler.some((n) => n.ad === g.nesne && Math.abs(n.x / 16 - (g.yuksek.x + g.alcak.x) / 2) < 5 && Math.abs(n.y / 16 - (g.yuksek.y + g.alcak.y) / 2) < 5)));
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
  const adlar = TARIF.yerler.filter((y) => metin.includes(y.ad)).map((y) => y.ad);
  ok('6.11 haritada yer adi yok', !adlar.length, adlar.join());
  const kaynak = ['tools/gen-bolge.js', ...fs.readdirSync(abs('tools/bolge')).map((f) => `tools/bolge/${f}`)];
  ok('6.11 uretecte Math.random yok', kaynak.every((f) => !fs.readFileSync(abs(f), 'utf8').includes('Math.random')), kaynak.join());
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
