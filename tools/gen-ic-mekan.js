/**
 * tools/gen-ic-mekan.js
 * ---------------------------------------------------------------------------
 * ON IC MEKAN yeni tarzda: assets/maps/indoor_*.tmj (uretec: meadow-v2).
 * Malzeme ve esyalar tools/dunya/icMekanTarif.js'te; bu dosya yalniz Tiled
 * JSON'unu kurar.
 *
 * VAR OLAN HARITAYI OKUR ve sunlari AYNEN korur: sceneId / displayName /
 * ambient, backgroundcolor, 'zones', 'spawns' ve (varsa) 'plots' katmanlarinin
 * nesneleri (kapilar, varis noktalari, NPC/istasyon yerleri, kiracinin parseli
 * bunlara bagli). Istisnalar (tarif, tools/dunya/icMekanTarif.js):
 *   - OLCU tarifte `boyut` varsa ondan, yoksa haritanin olcusu. Olcu degisince
 *     zonlar formulle yeniden konumlanir (zonYeri: varis noktalari ve cikis
 *     kapisi; ad, tur, kimlik ve butun ozellikler aynen) ve her spawn'in tarifte
 *     (`spawnlar`) yeri olmali. Parselli sahnenin olcusu degismez (kiraci alani).
 *   - SPAWN tarifin `spawnlar` listesinde varsa ayagi oradan (tur ve ozellikler
 *     aynen); yoksa aynen.
 * Gerisi yeniden kurulur:
 *
 *   zemin         : ic_zemin. 0. SATIR ARKA DUVARIN YUZU (duvar_ahsap / duvar_tas),
 *                   1. satirdan asagisi zemin (ahsap / tas). Duvar yuzu bu katmanda,
 *                   cunku ust koseler (solUst, sagUst) ic taraflari saydam karolar:
 *                   alttaki katmanda duvar yuzu olmali, tek katmanda ikisi olmaz.
 *   duvar         : ic_zemin duvar_kenar - YALNIZ kenarlar ve koseler: sol/sag sutun,
 *                   alt satir, dort kose (ust koseler zemin katmanindaki duvar
 *                   yuzunun ustune biner). Tiled'da duvar yuzunu degistirmek icin
 *                   'zemin' katmaninin en ust satirina bak.
 *   nesneler      : tariften esyalar (meadow_nesne karo-nesneleri)
 *   spawns, zones, plots : aynen (olcu ve spawn istisnalari yukarida)
 *   lights        : bos (ic mekan isigi sabit, data/scenes.json indoorLight)
 *   collision_elle: cerceve kareleri ('duvar' engeli)
 *   collision_oto : esya tabanlarindan (tools/dunya/harita.js carpismaOto;
 *                   Tiled'da esya tasidiktan sonra: npm run harita:carpisma:force)
 *
 * Tarif kurali (esya tabani varis noktasina, spawn onune, cikisa ve parsele
 * degmez; paspas cikista) yazmadan once denetlenir; bozuksa o harita yazilmaz.
 *
 * GUVENLIK:
 *   - --force olmadan hicbir haritaya yazmaz ("atlandi"):
 *     npm run gen:ic-mekan:force
 *   - Harita 'devredildi: true' tasiyorsa (kullanici artik Tiled'da duzenliyor)
 *     --force ile de o haritayi yazmaz; digerleri yazilir, cikis 1.
 *   - --hedef <klasor>: haritalari o klasorden okur ve oraya yazar (yalniz testler icin).
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { carpismaOto } from './dunya/harita.js';
import { devredildiMi } from './dunya/koruma.js';
import { hash } from './dunya/firca.js';
import { ENGEL_TURLERI } from './dunya/zeminDuzen.js';
import { icZeminId, icDuvarId, icKenarId, IC_OLASILIK } from './dunya/icDuzen.js';
import { IC_TARIF, AYAK_DY, kuralHatalari, zonYeri } from './dunya/icMekanTarif.js';
import { EXTRA_SPAWNS } from '../server/game/spawns.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');
const abs = (rel) => path.join(ROOT, rel);
const hedefNo = process.argv.indexOf('--hedef');
const KLASOR = hedefNo >= 0 && process.argv[hedefNo + 1] ? path.resolve(process.argv[hedefNo + 1]) : abs('assets/maps');
const K = 16;

/* --- karo setleri: firstgid = onceki firstgid + (onceki en buyuk id + 1) --- */
const SETLER = [
  ['ic_zemin', '../tilesets/ic_zemin.tsj'],
  ['meadow_nesne', '../tilesets/meadow_nesne.tsj'],
  ['meadow_engel', '../tilesets/meadow_engel.tsj'],
];
const tilesets = [];
const ilkGid = {};
const nesneKarosu = new Map();               // ad (type) -> { gid, w, h }
{
  let siradaki = 1;
  for (const [ad, source] of SETLER) {
    const def = JSON.parse(fs.readFileSync(abs(`assets/tilesets/${path.basename(source)}`), 'utf8'));
    ilkGid[ad] = siradaki;
    tilesets.push({ firstgid: siradaki, source });
    if (ad === 'meadow_nesne') {
      for (const t of def.tiles) nesneKarosu.set(t.type, { gid: siradaki + t.id, w: t.width ?? t.imagewidth, h: t.height ?? t.imageheight });
    }
    siradaki += Math.max(def.tilecount - 1, ...(def.tiles || []).map((t) => t.id)) + 1;
  }
}
const karo = (ad) => {
  const k = nesneKarosu.get(ad);
  if (!k) throw new Error(`meadow_nesne'de '${ad}' karosu yok - npm run gen:nesne:force`);
  return k;
};
const DUVAR_ENGEL = ilkGid.meadow_engel + ENGEL_TURLERI.indexOf('duvar');
const FLIP_X = 0x80000000;

/** Zemin ve duvar yuzu cesidi: Tiled probability gibi (IC_OLASILIK), kareden belirli. */
function cesit(tx, ty, tohum) {
  const r = hash(tx, ty, tohum);
  let birikim = 0;
  for (let i = 0; i < IC_OLASILIK.length; i++) { birikim += IC_OLASILIK[i]; if (r < birikim) return i; }
  return IC_OLASILIK.length - 1;
}

const ozellik = (name, value) => ({
  name, type: typeof value === 'boolean' ? 'bool' : Number.isInteger(value) ? 'int' : typeof value === 'number' ? 'float' : 'string', value,
});

/**
 * Olcu degisince zonlar ve spawnlar: ad, tur, kimlik ve BUTUN ozellikler aynen;
 * zonlarin x/y/olcusu formulden (zonYeri), spawnlarin ayagi tariften (spawnlar).
 * Olcu ayniysa zonlar aynen; tarifte yeri olan spawn tariften, olmayan aynen.
 */
function yerlestir(sahne, korunan, tarif, W, H, olcuDegisti) {
  const zonlar = korunan.zones.objects.map((z) => {
    if (!olcuDegisti) return z;
    const yer = zonYeri(z.name, W, H);
    if (!yer) throw new Error(`ölçü değişiyor ama '${z.name}' bölgesinin formülü yok (zonYeri: from_outside, player_start, exit_door)`);
    return { ...z, ...yer };
  });
  if (olcuDegisti && (korunan.plots?.objects || []).length) {
    throw new Error('parselli sahnenin ölçüsü değiştirilemez (kiracı alanı eşit kalmalı)');
  }

  const eskiSpawnlar = korunan.spawns?.objects || [];
  const tSpawn = tarif.spawnlar || {};
  const adlar = eskiSpawnlar.map((o) => o.name);
  const cift = adlar.filter((a, i) => adlar.indexOf(a) !== i);
  if (Object.keys(tSpawn).length && cift.length) throw new Error(`aynı adlı spawn var (${[...new Set(cift)].join(', ')}): tarifteki yer hangisinin belli değil`);
  const yok = Object.keys(tSpawn).filter((a) => !adlar.includes(a));
  if (yok.length) throw new Error(`tarifteki spawn haritada yok: ${yok.join(', ')}`);
  const zemindeMi = (tx, ty) => tx >= 1 && tx <= W - 2 && ty >= 1 && ty <= H - 2;
  const spawnlar = eskiSpawnlar.map((o) => {
    const t = tSpawn[o.name];
    if (!t) {
      if (olcuDegisti) throw new Error(`ölçü değişiyor ama '${o.name}' spawn'ının tarifte yeri yok (spawnlar)`);
      return o;
    }
    const [tx, ty] = t;
    if (!zemindeMi(tx, ty)) throw new Error(`'${o.name}' spawn'ı (${tx},${ty}) oda içinde değil (1..${W - 2}, 1..${H - 2})`);
    const ayakX = tx * K + K / 2, ayakY = (ty + 1) * K;
    if (!o.gid) return { ...o, x: ayakX, y: ayakY };
    // Karo-nesnesi spawn: x sol kenar, y alt kenar (+ ayakPay; server/game/spawns.js spawnAyak)
    const pay = Number((o.properties || []).find((p) => p.name === 'ayakPay')?.value) || 0;
    return { ...o, x: ayakX - o.width / 2, y: ayakY + pay };
  });
  const disaridaEk = (EXTRA_SPAWNS[sahne] || []).filter((s) => !zemindeMi(s.tx, s.ty));
  if (disaridaEk.length) {
    throw new Error(`EXTRA_SPAWNS oda dışında: ${disaridaEk.map((s) => `${s.kind} (${s.tx},${s.ty})`).join(', ')} - server/game/spawns.js`);
  }
  return { zonlar, spawnlar };
}

/** Eski haritadan yeni Tiled JSON'u (tarif + korunan alanlar). */
function kur(sahne, eski, tarif, tohum) {
  const [W, H] = tarif.boyut || [eski.width, eski.height];
  if (!Number.isInteger(W) || !Number.isInteger(H) || W < 6 || H < 6 || W % 2) {
    throw new Error(`boyut ${W}x${H} geçersiz: tam sayı, en az 6x6, genişlik çift (kapı ortada iki kare)`);
  }
  const olcuDegisti = W !== eski.width || H !== eski.height;
  const katmanOf = (ad) => (eski.layers || []).find((l) => l.name === ad && l.type === 'objectgroup');
  const korunan = { zones: katmanOf('zones'), spawns: katmanOf('spawns'), plots: katmanOf('plots') };
  if (!korunan.zones) throw new Error('zones katmanı yok');
  const { zonlar, spawnlar } = yerlestir(sahne, korunan, tarif, W, H, olcuDegisti);

  /* zemin: 0. satir arka duvarin yuzu, gerisi zemin */
  const zemin = [];
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const c = cesit(tx, ty, tohum);
      zemin.push(ilkGid.ic_zemin + (ty === 0 ? icDuvarId(tarif.zemin, c) : icZeminId(tarif.zemin, c)));
    }
  }
  /* duvar: kenar ve koseler; collision_elle: ayni cerceve */
  const duvar = new Array(W * H).fill(0), elle = new Array(W * H).fill(0);
  const kenar = (tx, ty, yon) => { duvar[ty * W + tx] = ilkGid.ic_zemin + icKenarId(yon); elle[ty * W + tx] = DUVAR_ENGEL; };
  for (let ty = 1; ty < H - 1; ty++) { kenar(0, ty, 'sol'); kenar(W - 1, ty, 'sag'); }
  for (let tx = 1; tx < W - 1; tx++) { kenar(tx, H - 1, 'alt'); elle[tx] = DUVAR_ENGEL; }
  kenar(0, 0, 'solUst'); kenar(W - 1, 0, 'sagUst'); kenar(0, H - 1, 'solAlt'); kenar(W - 1, H - 1, 'sagAlt');

  /* esyalar: korunan nesnelerin en buyuk kimliginden sonra */
  let sonId = Math.max(0, ...Object.values(korunan).flatMap((l) => (l?.objects || []).map((o) => o.id)));
  const esyalar = tarif.esyalar.map((s) => {
    const k = karo(s.ad);
    const ayakX = s.tx * K + K / 2, ayakY = (s.ty + 1) * K + (AYAK_DY[s.ad] || 0);
    return {
      id: ++sonId, gid: s.ayna ? (k.gid | FLIP_X) >>> 0 : k.gid, x: ayakX - k.w / 2, y: ayakY, width: k.w, height: k.h,
      rotation: 0, visible: true, name: '', type: '',
    };
  });

  let katmanNo = 0;
  const karoKatman = (name, data, ek = {}) => ({
    id: ++katmanNo, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...ek,
  });
  const nesneKatman = (name, objects) => ({
    id: ++katmanNo, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects,
  });
  const CARPISMA = [ozellik('collision', true)];
  const ad = (n) => (eski.properties || []).find((q) => q.name === n);

  const tmj = {
    compressionlevel: -1, height: H, width: W, infinite: false, orientation: 'orthogonal',
    renderorder: 'right-down', tiledversion: '1.11.0', version: '1.10', type: 'map',
    tilewidth: K, tileheight: K, nextlayerid: 0, nextobjectid: sonId + 1, backgroundcolor: eski.backgroundcolor,
    properties: [...['sceneId', 'displayName', 'ambient'].map(ad).filter(Boolean), ozellik('uretec', 'meadow-v2')],
    tilesets,
    layers: [
      karoKatman('zemin', zemin),
      karoKatman('duvar', duvar),
      nesneKatman('nesneler', esyalar),
      nesneKatman('spawns', spawnlar),
      nesneKatman('zones', zonlar),
      ...(korunan.plots ? [nesneKatman('plots', korunan.plots.objects)] : []),
      nesneKatman('lights', []),
      karoKatman('collision_elle', elle, { visible: false, properties: CARPISMA }),
      karoKatman('collision_oto', new Array(W * H).fill(0), { visible: false, properties: CARPISMA }),
    ],
  };
  tmj.nextlayerid = katmanNo + 1;

  /* collision_oto ve kural: karo setleri her zaman gercek harita yolundan cozulur
   * (--hedef baska klasorde olabilir) */
  const rel = `assets/maps/${sahne}.tmj`;
  const harita = new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, abs(rel)) });
  const uyarilar = [];
  tmj.layers.find((l) => l.name === 'collision_oto').data = carpismaOto(tmj, harita, uyarilar);
  const hatalar = kuralHatalari(harita, sahne);
  const olcu = `${W}x${H}${olcuDegisti ? ` (eski ${eski.width}x${eski.height})` : ''}`;
  return { tmj, esyaSayisi: esyalar.length, olcu, uyarilar, hatalar };
}

/* --- calistir --- */
/** Sahne adindan cesit tohumu: tarifin sirasi degisse de zemin ayni kalir. */
const tohumOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);

let hataVar = false;
for (const [sahne, tarif] of Object.entries(IC_TARIF)) {
  const dosya = path.join(KLASOR, `${sahne}.tmj`);
  const gosterilen = hedefNo >= 0 ? dosya : `assets/maps/${sahne}.tmj`;
  if (!fs.existsSync(dosya)) {
    console.log(`  ! ${gosterilen}: dosya yok - üreteç var olan haritayı okur (zonlar, spawnlar ve parseller ondan gelir)`);
    hataVar = true;
    continue;
  }
  if (!FORCE) { console.log(`  - atlandi (zaten var): ${gosterilen}`); continue; }
  let eski;
  try { eski = JSON.parse(fs.readFileSync(dosya, 'utf8')); } catch (e) {
    console.log(`  ! ${gosterilen}: okunamadı (${e.message})`);
    hataVar = true;
    continue;
  }
  if (devredildiMi(eski)) {
    console.log(`  ! ${gosterilen}: harita devredildi (devredildi: true) - üreteç --force ile de yazmıyor. `
      + 'Değişiklik için Tiled\'ı kullan; yeniden üretmek istiyorsan önce Tiled\'da bu özelliği sil.');
    hataVar = true;
    continue;
  }
  let sonuc;
  try { sonuc = kur(sahne, eski, tarif, tohumOf(sahne)); } catch (e) {
    console.log(`  ! ${gosterilen}: kurulamadı - ${e.message}`);
    hataVar = true;
    continue;
  }
  for (const u of sonuc.uyarilar) console.log(`  ! ${gosterilen}: nesne ${u.id} (${u.ad}): bilinmeyen engel türü "${u.engel}" - çarpışma yazılmadı`);
  if (sonuc.hatalar.length) {
    for (const h of sonuc.hatalar) console.log(`  ! ${h}`);
    console.log(`  ! ${gosterilen}: tarif kuralı bozuk - yazılmadı (tools/dunya/icMekanTarif.js)`);
    hataVar = true;
    continue;
  }
  fs.writeFileSync(dosya, `${JSON.stringify(sonuc.tmj)}\n`, 'utf8');
  console.log(`  + yazildi: ${gosterilen} (${tarif.zemin}, ${sonuc.olcu}, ${sonuc.esyaSayisi} eşya)`);
}
process.exit(hataVar ? 1 : 0);
