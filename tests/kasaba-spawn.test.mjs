/**
 * KASABA BUYUK HARITADA CALISIR - tools/bolge/kasabaSpawn.js, data/scenes.json "yerine", 22 parsel. Sunucu gerekmez.
 *
 *   5.1 kucuk haritanin kapilari, giris noktalari, tezgahlari, kiralik binalari ve spawn'lari (dusman balcik
 *       haric) kaymis yerinde; baska hicbir ozellikleri degismemis; eski guvenli bolge gelmez
 *   5.2 buyuk haritanin bir engeline dusen ya da taninmayan nesne uretimi durdurur; tur ve kare yazilir;
 *       dikdortgen cizilen tezgah ve bina, oyunun koydugu yerden (alt kenar) sinanir
 *   5.3 22 parsel: olcu, ad, sira; icinde kati kare, su, spawn yok; eksik ya da iki kez yazilan ad uretimi durdurur
 *   5.4 DENEME_SAHNE=meadowbrook_ovasi: buyuk harita kucuk kasabanin yerine, onun kimligiyle yuklenir
 *   5.5 on ic mekana kapidan girilir, cikinca buyuk haritadaki kapinin onune gelinir; acilis dogrulamalari gecer;
 *       Kale'deki tapu masasindan parsel alinir
 *   5.6 kucuk kasabada kayitli konum ve eski boyda sis maskesi buyuk haritada sorun cikarmaz; arabayla bir duraktan
 *       otekine (ayni sahne) gidince gezilen yerler silinmez, kapidan girince her sahnenin sisi kendi adiyla saklanir
 *   5.7 DENEME_SAHNE yokken sahneler, kapali liste ve yuklenen haritalar bugunku gibi
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';
import { decodeFog, encodeFog, fogGridSize } from '../shared/fog.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content, sahneleriAyir } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { girisYeri } from '../server/game/girisYeri.js';
import { requestUsePortal, checkWalkPortals } from '../server/game/portals.js';
import { enterScene, leaveScene, tickExplore, fogInfo } from '../server/game/explore.js';
import { validatePlots, loadPlots, readMapPlots, requestClaim } from '../server/game/plots.js';
import { validateStalls, loadStalls } from '../server/game/market.js';
import { validateBuildings, loadRentals } from '../server/game/rentals.js';
import { allStops, requestTravel, validateStops } from '../server/game/travel.js';
import { spawnAyak } from '../server/game/spawns.js';
import { openDatabase, closeDatabase } from '../server/db/database.js';
import { findOrCreatePlayer, createCharacter, saveExplored, loadExplored, plotOwnedBy } from '../server/db/repositories.js';
import { S2C } from '../shared/protocol.js';
import { TARIF } from '../tools/bolge/tarif.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const BUYUK = 'assets/maps/meadowbrook_ovasi.tmj', KUCUK = 'assets/maps/meadowbrook.tmj';

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const ilk = (liste, n = 6) => `${liste.length}${liste.length ? `: ${liste.slice(0, n).join(' | ')}` : ''}`;
const dene = (is) => { try { is(); return ''; } catch (e) { return e.message; } };

console.log('=== KASABA BUYUK HARITADA ===\n');

const buyuk = oku(BUYUK), kucuk = oku(KUCUK), { x: px, y: py } = TARIF.parca, P = { x: px * 16, y: py * 16 };
const ac = (tmj, rel) => new TiledMap(tmj, rel, { tilesetDefs: readTilesetDefs(tmj, abs(rel)) });
const harita = ac(buyuk, BUYUK), kasaba = ac(kucuk, KUCUK);
const nesneleri = (tmj, ad) => tmj.layers.find((l) => l.name === ad)?.objects ?? [];
const deger = (o, ad) => o.properties?.find((p) => p.name === ad)?.value;
const spawnSeti = oku('assets/tilesets/meadow_spawn.tsj');

/** Karo gid'i -> 'set:yerel id:cevirme'; iki haritanin numaralari ayni olmak zorunda degil. */
function karoAdi(tmj, gid) {
  const g = gid & 0x1fffffff, t = [...tmj.tilesets].sort((a, b) => b.firstgid - a.firstgid).find((q) => q.firstgid <= g);
  return `${path.basename(t.source, '.tsj')}:${g - t.firstgid}:${gid - g}`;
}
/** Nesnenin kimligi disinda HER alani, verilen kadar kaymis yeriyle. */
const oz = (tmj, o, dx = 0, dy = 0) => JSON.stringify(Object.entries({ ...o, id: 0, x: o.x + dx, y: o.y + dy, ...(o.gid ? { gid: karoAdi(tmj, o.gid) } : {}) }).sort());

/* ------------------------------------------------------------------ 5.1 */
{
  const spawnTuru = (o) => spawnSeti.tiles.find((t) => t.id === Number(karoAdi(kucuk, o.gid).split(':')[1]))?.type;
  const kapiMi = (z) => ['door', 'portal'].includes(deger(z, 'kind')), girisMi = (z) => deger(z, 'kind') === 'entry';
  const gruplar = {
    'spawn (dusman balcik haric)': ['spawns', nesneleri(kucuk, 'spawns').filter((o) => spawnTuru(o) !== 'mob_slime')],
    tezgah: ['stalls', nesneleri(kucuk, 'stalls')], 'kiralik bina': ['buildings', nesneleri(kucuk, 'buildings')],
    kapi: ['zones', nesneleri(kucuk, 'zones').filter(kapiMi)], 'giris noktasi': ['zones', nesneleri(kucuk, 'zones').filter(girisMi)],
  };
  for (const [ad, [katman, beklenen]] of Object.entries(gruplar)) {
    const orada = new Set(nesneleri(buyuk, katman).map((o) => oz(buyuk, o)));
    const eksik = beklenen.filter((o) => !orada.has(oz(kucuk, o, P.x, P.y))).map((o) => `#${o.id} ${o.name}`);
    ok(`5.1 her ${ad} kaymis yerinde, baska hicbir sey degismemis`, beklenen.length > 0 && !eksik.length, eksik.length ? `eksik ${ilk(eksik)}` : `${beklenen.length} tane`);
  }
  // Uretecin ekledigi baska kapi, tezgah, bina yok
  const say = (tmj) => [nesneleri(tmj, 'stalls').length, nesneleri(tmj, 'buildings').length, nesneleri(tmj, 'zones').filter(kapiMi).length, nesneleri(tmj, 'zones').filter(girisMi).length].join();
  ok('5.1 fazladan tezgah, bina, kapi ya da giris yok', say(buyuk) === say(kucuk), `${say(buyuk)}; kucukte ${say(kucuk)}`);
  const balcik = nesneleri(kucuk, 'spawns').filter((o) => spawnTuru(o) === 'mob_slime'), gelen = new Set(nesneleri(buyuk, 'spawns').map((o) => oz(buyuk, o)));
  ok('5.1 kasabanin dusman balcigi gelmez', balcik.length > 0 && !balcik.some((o) => gelen.has(oz(kucuk, o, P.x, P.y))), `kucukte ${balcik.length}`);
  const guvenli = harita.zones.filter((z) => z.kind === 'safe').map((z) => z.name);
  ok('5.1 eski guvenli bolge gelmez, yalniz `kasaba` var; tek baslangic', guvenli.join() === 'kasaba' && harita.zones.filter((z) => z.kind === 'player_start').length === 1, guvenli.join());
  const nolar = buyuk.layers.flatMap((l) => l.objects ?? []).map((o) => o.id);
  ok('5.1 nesne numaralari tekil', new Set(nolar).size === nolar.length && buyuk.nextobjectid > nolar.reduce((a, b) => Math.max(a, b), 0), `${nolar.length} nesne`);
  ok('5.1 spawn seti sonda: buyudugunde baska karonun numarasi kaymaz', path.basename(buyuk.tilesets.at(-1).source) === 'meadow_spawn.tsj', path.basename(buyuk.tilesets.at(-1).source));
}

/* ------------------------------------------------------------------ 5.2 */
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-kasaba-'));
  try {
    const W = harita.width, kati = (x, y) => harita.isSolidTile(x, y), parcada = (x, y) => x >= px && y >= py && x < px + TARIF.parca.w && y < py + TARIF.parca.h;
    const dolu = (ad, x, y) => buyuk.layers.find((l) => l.name === ad).data[y * W + x] > 0;
    const bul = (kosul) => { for (let y = 20; y < harita.height - 20; y++) for (let x = 20; x < W - 20; x++) if (!parcada(x, y) && kosul(x, y)) return [x, y]; return null; };
    const [ex, ey] = TARIF.kasaba.evler[0];
    const sur = nesneleriCoz(harita).filter((n) => n.ad.startsWith('sur_yatay')).flatMap((n) => tabanHucreleri(n).map(([x, y]) => [x, y, n.ad])).find(([x, y]) => kati(x, y));
    const su = bul((x, y) => dolu('derin', x, y)), duvar = bul((x, y) => kati(x, y) && dolu('yukselti', x, y) && !dolu('su', x, y));
    const cimde = bul((x, y) => Math.hypot(x - ex, y - ey) > 40 && [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => !kati(x + a, y + b))));
    // Kasabanin KENDI golu: buyuk haritanin ekledigi bir sey degil
    const golu = (() => { for (let y = 1; y < kasaba.height - 1; y++) for (let x = 1; x < kasaba.width - 1; x++) if (kasaba.isSolidTile(x, y) && kasaba.tileName(kucuk.layers.find((l) => l.name === 'derin').data[y * kasaba.width + x])) return [px + x, py + y]; return null; })();

    const t = structuredClone(kucuk), kat = (ad) => nesneleri(t, ad), spawnlar = kat('spawns');
    const turu = (o) => spawnSeti.tiles.find((q) => q.id === Number(karoAdi(t, o.gid).split(':')[1]));
    /** Nesnenin ayagini buyuk haritanin (x, y) karosunun ortasina koyar. */
    const koy = (o, [x, y]) => {
      const pay = o.gid ? turu(o).properties?.find((p) => p.name === 'ayakPay')?.value ?? 0 : 0;
      o.x = (x - px) * 16 + 8 - (o.gid ? o.width / 2 : 0); o.y = (y - py) * 16 + 12 + pay;
      return o;
    };
    const kare = ([x, y]) => `${x - px},${y - py}`;
    const secili = spawnlar.filter((o) => turu(o).type !== 'mob_slime').slice(0, 5), [evde, catida, suda, serbest, golde] = secili;
    const tur = Object.fromEntries(Object.entries({ evde, catida, suda, serbest, golde }).map(([ad, o]) => [ad, turu(o).type]));
    koy(evde, [ex, ey - 1]); koy(catida, [ex, ey - 4]); koy(suda, su); koy(serbest, cimde); koy(golde, golu);
    const tezgah = koy(kat('stalls')[0], sur), kapi = koy(kat('zones').find((z) => deger(z, 'kind') === 'door'), duvar);
    kat('zones').push({ id: 9001, name: 'gizli_yer', type: 'zone', point: true, x: 320, y: 320, width: 0, height: 0, rotation: 0, visible: true, properties: [{ name: 'kind', type: 'string', value: 'sir' }] });
    spawnlar.push({ id: 9002, gid: t.tilesets.find((s) => s.source.includes('meadow_nesne')).firstgid, x: 320, y: 336, width: 16, height: 16, name: '', type: '', rotation: 0, visible: true });

    // Tek karelik engel: iki yaninda (ustte, altta) dorder, sag altinda iki kare acik. 64 px boyunda dikdortgenin ya alt kenari ya ortasi ona duser
    const engel = bul((x, y) => kati(x, y) && [1, 2, 3, 4].every((k) => !kati(x, y - k) && !kati(x, y + k)) && !kati(x + 2, y + 2)), [mx, my] = [(engel[0] - px) * 16, (engel[1] - py) * 16 + 12];
    const altta = (o) => Object.assign(o, { point: false, x: mx, y: my - 64, width: 16, height: 64 }), ortada = (o) => Object.assign(o, { point: false, x: mx, y: my - 32, width: 16, height: 64 });
    const [, tezgahAltta, tezgahOrtada] = kat('stalls'), [binaAltta, binaOrtada] = kat('buildings');
    altta(tezgahAltta); ortada(tezgahOrtada); altta(binaAltta); ortada(binaOrtada);
    // Karosuz spawn'i oyun kendi x, y'sine koyar (spawnAyak): eni ve boyu sayilmaz
    spawnlar.push({ id: 9003, name: '', type: 'station_well', point: false, x: mx + 8, y: my, width: 64, height: 64, rotation: 0, visible: true });

    const parca = path.join(klasor, 'parca.tmj'), hedef = path.join(klasor, 'bolge.tmj');
    fs.writeFileSync(parca, JSON.stringify(t));
    const r = spawnSync(process.execPath, [abs('tools/gen-bolge.js'), '--parca', parca, '--hedef', hedef, '--force'], { encoding: 'utf8' });
    const cikti = r.stdout + r.stderr, satirlar = cikti.split('\n').map((s) => s.trim());
    ok('5.2 cakisma: cikis 1, dosya yazilmaz, neden Turkce soylenir', r.status === 1 && !fs.existsSync(hedef) && !r.stderr && cikti.includes('meadowbrook.tmj büyük bölgeye taşınamıyor'), `${r.status} ${cikti.slice(0, 160)}`);
    /** Turu, kucuk ve buyuk haritadaki kareyi ve nedeni ayni satirda gecen ileti. */
    const satir = (katman, ad, yer, neden) => satirlar.some((s) => s.startsWith(`"${katman}" katmanı ${kare(yer)}: ${ad} `) && s.includes(`${yer[0]},${yer[1]}`) && s.includes(neden));
    for (const [ad, katman, tr, yer, neden] of [
      ['yeni evin duvarina dusen spawn', 'spawns', tur.evde, [ex, ey - 1], 'kulube'], ['yeni evin catisinin arkasina dusen spawn', 'spawns', tur.catida, [ex, ey - 4], 'kulube'],
      ['suya dusen spawn', 'spawns', tur.suda, su, 'su'], ['sura dusen tezgah', 'stalls', `stall "${tezgah.name}"`, sur, sur[2]],
      ['kat duvarina dusen kapi', 'zones', `door "${kapi.name}"`, duvar, 'kat duvarı'],
      ['alt kenari engelde, ortasi bos tezgah', 'stalls', `stall "${tezgahAltta.name}"`, engel, ' var'], ['alt kenari engelde, ortasi bos kiralik bina', 'buildings', `building "${binaAltta.name}"`, engel, ' var'],
      ['karosuz spawn', 'spawns', 'station_well', engel, ' var'],
    ]) ok(`5.2 ${ad}: turu, karesi ve nedeni yazilir`, satir(katman, tr, yer, neden), satirlar.filter((s) => s.startsWith(`"${katman}"`)).join(' | '));
    ok('5.2 taninmayan zon ve baska setin karosu sessizce kaybolmaz', satirlar.some((s) => s.startsWith('"zones" katmanı 20,20: sir "gizli_yer" tanınmıyor')) && satirlar.some((s) => s.startsWith('"spawns" katmanı') && s.includes('meadow_nesne') && s.includes('meadow_spawn')), satirlar.join(' | '));
    ok('5.2 ortasi engelde, alt kenari bos tezgah ve bina sorun degil', !satirlar.some((s) => s.includes(`"${tezgahOrtada.name}"`) || s.includes(`"${binaOrtada.name}"`)), satirlar.filter((s) => s.startsWith('"stalls"') || s.startsWith('"buildings"')).join(' | '));
    ok('5.2 bos cimdeki ve kasabanin kendi golundeki spawn sorun degil', !!golu && satirlar.filter((s) => s.startsWith('"')).length === 10, `${satirlar.filter((s) => s.startsWith('"')).length} satir`);
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }
}

/* ------------------------------------------------------------------ 5.3 */
{
  const ADLAR = ['Kuzey 1', 'Kuzey 2', 'Kuzey 3', 'Kuzey 4', 'Kuzey 5', 'Kuzey 6', 'Doğu 1', 'Doğu 2', 'Doğu 3', 'Batı 1', 'Batı 2', 'Batı 3',
    'Güney 1', 'Güney 2', 'Güney 3', 'Güney 4', 'Güney 5', 'Güney 6', 'Güney 7', 'Güney 8', 'Güney 9', 'Güney 10',
    // alttaki yarilar: eski adlar oldugu gibi kalir, yeniler sona eklenir
    'Kuzey 7', 'Kuzey 8', 'Kuzey 9', 'Kuzey 10', 'Kuzey 11', 'Kuzey 12', 'Doğu 4', 'Doğu 5', 'Doğu 6', 'Batı 4', 'Batı 5', 'Batı 6',
    'Güney 11', 'Güney 12', 'Güney 13', 'Güney 14', 'Güney 15', 'Güney 16', 'Güney 17', 'Güney 18', 'Güney 19', 'Güney 20'];
  const parseller = readMapPlots(harita), ham = nesneleri(buyuk, 'plots');
  ok('5.3 44 parsel, kalici adlari sirasiyla ve tekil', parseller.map((p) => p.key).join() === ADLAR.join(), parseller.map((p) => p.key).join());
  ok('5.3 her ad tarifteki yerinde (sahiplik ada bagli)', parseller.length === 2 * TARIF.parseller.length && parseller.every((p, i) => { const [x, y] = TARIF.parseller[i % 22]; return p.tileX === x && p.tileY === (i < 22 ? y : y + 11); }));
  ok('5.3 hepsi 20 x 9 yatay parsel, satilik arazi', ham.length === 44 && parseller.every((p) => p.w === 20 && p.h === 9 && p.type === 'land') && ham.every((o) => o.type === 'plot' && deger(o, 'kind') === 'plot' && o.width === 320 && o.height === 144));
  const cit = JSON.parse(fs.readFileSync(new URL('../data/buildables.json', import.meta.url), 'utf8')).maxPerPlot;
  ok('5.3 cevresi citle kapanabilir (parsel basina yapi siniri yeter)', parseller.every((p) => 2 * (p.w + p.h) - 4 <= cit), `${2 * (20 + 9) - 4} cit, sinir ${cit}`);
  const su = ['su', 'derin'].map((ad) => buyuk.layers.find((l) => l.name === ad).data), dolu = [];
  for (const p of parseller) for (let y = p.tileY; y < p.tileY + p.h; y++) for (let x = p.tileX; x < p.tileX + p.w; x++) {
    if (harita.isSolidTile(x, y)) dolu.push(`${p.key} ${x},${y} kati`);
    if (su.some((d) => d[y * harita.width + x])) dolu.push(`${p.key} ${x},${y} su`);
  }
  for (const o of harita.spawns) {
    const { x, y } = spawnAyak(o), p = parseller.find((q) => x >= q.px && x <= q.px + q.pw && y >= q.py && y <= q.py + q.ph);
    if (p) dolu.push(`${p.key} ${o.kind}`);
  }
  ok('5.3 hicbirinde kati kare, su, spawn yok', parseller.length === 44 && !dolu.length, ilk(dolu));

  // Adsiz parseli sunucu sessizce atlar: uretec durmali. Tarif, arac acilmadan once yuklenen kucuk bir dosyayla bozulur
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-parsel-'));
  try {
    const boz = path.join(klasor, 'boz.mjs'), hedef = path.join(klasor, 'bolge.tmj');
    for (const [ad, is, ...beklenen] of [
      ['bir ad eksik', 'a.pop()', '44 parsel', '43 ad'], ['bir ad fazla', 'a.push("Güney 21")', '44 parsel', '45 ad'], ['bos ad', 'a[7] = " "', '44 parsel', '43 ad'],
      ['ayni ad iki kez', 'a[21] = "Doğu 1"', '44 parsel', '44 ad', '"Doğu 1"'],
      ['ayni ad iki kez, biri bosluklu (sunucu boslugu atar)', 'a[21] = " Doğu 1 "', '44 parsel', '44 ad', '"Doğu 1"'],
    ]) {
      fs.writeFileSync(boz, `import { TARIF } from ${JSON.stringify(pathToFileURL(abs('tools/bolge/tarif.js')).href)};\nconst a = TARIF.parselAdlari;\n${is};\n`);
      fs.rmSync(hedef, { force: true });
      const r = spawnSync(process.execPath, ['--import', pathToFileURL(boz).href, abs('tools/gen-bolge.js'), '--hedef', hedef, '--force'], { encoding: 'utf8' });
      ok(`5.3 ${ad}: uretec durur, parsel ve ad sayisini soyler, yazmaz`, r.status === 1 && !fs.existsSync(hedef) && !r.stderr && r.stdout.startsWith('  ! ') && beklenen.every((s) => r.stdout.includes(s)), `${r.status} ${(r.stdout + r.stderr).trim().slice(0, 200)}`);
    }
  } finally { fs.rmSync(klasor, { recursive: true, force: true }); }
}

/* ------------------------------------------------------------------ 5.4 */
const normal = new Content(ROOT);
let deneme = null;
{
  const veri = oku('data/scenes.json'), hata = dene(() => { deneme = new Content(ROOT, { denemeSahne: 'meadowbrook_ovasi' }); });
  ok('5.4 DENEME_SAHNE=meadowbrook_ovasi ile acilir', !hata && !deneme.sahneHatalari.length, hata);
  const kayit = veri.scenes.find((s) => s.id === 'meadowbrook_ovasi'), mb = deneme.sceneList.filter((s) => s.id === 'meadowbrook');
  ok('5.4 denemeSahne meadowbrook; tek meadowbrook var, varsayilan sahne o', deneme.denemeSahne === 'meadowbrook' && mb.length === 1 && deneme.defaultScene() === mb[0] && deneme.scenes.meadowbrook === mb[0], `"${deneme.denemeSahne}", ${mb.length}`);
  const { id, default: varsayilan, kapali, yerine, ...ayar } = mb[0] ?? {}, { id: _i, kapali: _k, yerine: hedef, ...beklenen } = kayit;
  ok('5.4 haritasi, sisi ve butun ayarlari buyuk haritanin kaydindan', hedef === 'meadowbrook' && mb[0]?.map === BUYUK && !kapali && JSON.stringify(ayar) === JSON.stringify(beklenen), JSON.stringify(ayar));
  ok('5.4 kucuk kasaba kapali degil, yerine gecilmis: ne listede ne kapalida', !deneme.sceneListTum.some((s) => s.map === KUCUK) && !deneme.sceneListTum.some((s) => s.id === 'meadowbrook_ovasi') && !deneme.kapaliSahneler.has('meadowbrook') && !deneme.kapaliSahneler.has('meadowbrook_ovasi'), [...deneme.kapaliSahneler].join());
  const oteki = (c) => JSON.stringify([c.sceneList.filter((s) => s.id !== 'meadowbrook'), [...c.kapaliSahneler].filter((s) => s !== 'meadowbrook_ovasi')]);
  ok('5.4 oteki sahneler ve kapali liste degismez', oteki(deneme) === oteki(normal));

  /** meadowbrook_ovasi kaydinin `yerine` alani degisince cikan hatalar; DENEME_SAHNE'li ve onsuz. */
  const hatalar = (deg) => { const s = structuredClone(veri); s.scenes.find((q) => q.id === 'meadowbrook_ovasi').yerine = deg; return ['', 'meadowbrook_ovasi'].map((d) => sahneleriAyir(s, { denemeSahne: d }).hatalar); };
  for (const [ad, deg] of [['bilinmeyen', 'yok_boyle'], ['kapali', 'darkwood'], ['kendisi', 'meadowbrook_ovasi']]) {
    ok(`5.4 yerine: ${ad} sahne hatadir, iki kipte de`, hatalar(deg).every((h) => h.length === 1 && h[0].includes('"meadowbrook_ovasi"') && h[0].includes(`"yerine": "${deg}"`)), hatalar(deg).flat().join(' | '));
  }
  ok('5.4 dogru yerine hata degil', hatalar('meadowbrook').every((h) => !h.length));
}

/* ------------------------------------------------------------------ 5.5, 5.6, 5.7: gercek dunya, gecici veritabani */
const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-kasaba-db-'));
let hazir = false;
try {
  openDatabase(path.join(gecici, 't.sqlite'), ROOT); hazir = true;
  /** server/index.js'in acilis sirasi. Hata metni, yoksa ''. */
  const ac = (content) => {
    const w = new World(content, ROOT, {});
    const uyarilar = [], warn = console.warn; console.warn = (m) => uyarilar.push(String(m));
    const hata = dene(() => { w.load(); validateStops(w); validatePlots(w); loadPlots(w); validateStalls(w); loadStalls(w); validateBuildings(w); loadRentals(w); });
    console.warn = warn;
    ok('5.5 arazi olcusu beklenen: acilista uyari yok', !uyarilar.some((m) => m.includes('[arazi]')), uyarilar.join(' | '));
    return { w, hata };
  };
  const { w: dunya, hata } = ac(deneme), sahne = dunya.scenes.get('meadowbrook');
  ok('5.5 acilis dogrulamalari gecer: gecit, durak, parsel, tezgah, kiralik bina', !hata && sahne?.map.sourcePath === BUYUK, hata);
  ok('5.5 dort tezgah, uc kiralik bina, 44 satilik parsel yuklenir', sahne.stalls?.length === nesneleri(kucuk, 'stalls').length && sahne.rentals?.length === nesneleri(kucuk, 'buildings').length && sahne.plots?.filter((p) => p.type === 'land').length === 44, `${sahne.stalls?.length}, ${sahne.rentals?.length}, ${sahne.plots?.length}`);

  let no = 0;
  /** Gercek karakter satiri ve oyuncu; server/net/session.js'in girisi gibi. */
  const giris = (w, kayit) => {
    const ad = `deneme${++no}`, hesap = findOrCreatePlayer({ provider: 'dev', uid: ad }), satir = createCharacter({ playerId: hesap.id, name: ad, appearance: {}, ...kayit });
    kayit.once?.(satir.id);
    const yer = girisYeri(w, satir), paketler = [];
    const player = new Player({ session: { send: (tip, p) => paketler.push({ tip, p }), sendRaw() {} }, character: { ...satir, x: yer.x, y: yer.y }, inventory: new Inventory(w.content), skills: new Skills(w.content), appearance: {} });
    yer.scene.addPlayer(player);
    enterScene(player, yer.scene);
    return { player, yer, paketler };
  };

  /* --- 5.5 kapidan girip cikmak --- */
  {
    const { player } = giris(dunya, { sceneId: 'meadowbrook', x: 500, y: 400 }), eksik = [], donen = [];
    let burada = sahne;
    /** Kuyruktaki gecisi yapar; oyuncunun simdiki sahnesi. */
    const gec = () => { dunya._drainTravel(); burada = [...dunya.scenes.values()].find((s) => s.players.has(player.id)); player.portalCooldownUntil = 0; player.standingPortalId = null; };
    const kapilar = sahne.map.portals.filter((p) => p.mode === 'use');
    for (const kapi of kapilar) {
      player.x = kapi.cx; player.y = kapi.cy;
      requestUsePortal(sahne, player, kapi.id); gec();
      const ic = burada.id;
      if (ic !== kapi.to) { eksik.push(`${kapi.name}: ${ic}`); continue; }
      const cikis = burada.map.walkPortals.find((p) => p.to === 'meadowbrook');
      player.x = cikis.cx; player.y = cikis.cy;
      checkWalkPortals(burada, player, Date.now()); gec();
      const uzak = Math.hypot(player.x - kapi.cx, player.y - kapi.cy), [kx, ky] = [player.x, player.y].map((v) => Math.floor(v / 16));
      if (burada !== sahne || uzak > 40 || player.y <= kapi.cy || sahne.map.isSolidTile(kx, ky)) eksik.push(`${ic} cikisi: ${burada.id} ${kx},${ky} (kapiya ${Math.round(uzak)} px)`);
      else donen.push(ic);
    }
    const icler = deneme.sceneList.filter((s) => s.id.startsWith('indoor_')).map((s) => s.id);
    ok('5.5 her ic mekana kapisindan girilir, cikinca buyuk haritadaki kapinin onunde', !eksik.length && donen.includes('indoor_town_hall') && donen.sort().join() === icler.sort().join(), eksik.length ? ilk(eksik) : donen.join());
  }

  /* --- 5.5 tapu masasi --- */
  {
    const { player, paketler } = giris(dunya, { sceneId: 'meadowbrook', x: 500, y: 400 }), kale = dunya.scenes.get('indoor_town_hall'), memur = [...kale.entities.values()].find((e) => e.def?.id === deneme.plots.office.npc);
    sahne.removePlayer(player);
    Object.assign(player, { x: memur.x, y: memur.y + 12, chunkKey: null, removed: false, coins: 1000, playtimeMs: 3600e3 });
    player.skills.grant('woodcutting', 1e5);
    kale.addPlayer(player);
    const alindi = requestClaim(dunya, kale, player, { sceneId: 'meadowbrook', plotKey: 'Doğu 1' }), satir = plotOwnedBy(player.characterId), { w: yeniden } = ac(deneme);
    const p = yeniden.scenes.get('meadowbrook').plots.find((q) => q.key === 'Doğu 1');
    ok('5.5 Kale\'den parsel alinir; ada ve meadowbrook kimligine yazilir, yeniden acilista sahibinin', alindi !== false && satir?.scene_id === 'meadowbrook' && satir.plot_key === 'Doğu 1' && p?.ownerId === player.characterId && player.coins === 1000 - deneme.plots.price, `${satir?.scene_id}/${satir?.plot_key} ${paketler.filter((q) => q.tip === 'error').map((q) => JSON.stringify(q.p)).join()}`);
  }

  /* --- 5.6 kucuk kasabanin kaydi --- */
  {
    const eskiIzgara = fogGridSize(64, 48), adet = eskiIzgara.w * eskiIzgara.h, eskiMaske = encodeFog(new Set([0, 1, 50, adet - 1]), adet);
    let kimlik;
    const { player, yer, paketler } = giris(dunya, { sceneId: 'meadowbrook', x: 300, y: 300, once: (id) => { kimlik = id; saveExplored(id, 'meadowbrook', eskiMaske); } });
    const bas = sahne.startPoint, sis = fogInfo(sahne, player).fog;
    ok('5.6 kucuk kasabada kayitli karakter buyuk haritanin baslangicinda', yer.scene === sahne && yer.neden === 'deneme' && Math.hypot(player.x - bas.x, player.y - bas.y) < 48 && bas.x > px * 16, `${player.x},${player.y}`);
    ok('5.6 eski boyda maske: bos sis, buyuk haritanin izgarasi', player.explored.size === 0 && sis.w === 96 && sis.h === 84, `${player.explored.size} hucre, ${sis.w} x ${sis.h}`);
    tickExplore(sahne, player, Date.now()); leaveScene(player);
    const acilan = player.explored.size;
    enterScene(player, sahne);
    ok('5.6 gezdigi yer acilir, yeni boyda saklanir ve geri gelir', acilan > 0 && player.explored.size === acilan && loadExplored(kimlik, 'meadowbrook').length > eskiMaske.length && !paketler.some((q) => q.tip === 'error'), `${acilan} hucre`);
  }

  /* --- 5.6 araba yolculugu: bes durak da ayni sahnede --- */
  {
    let kimlik;
    const { player, paketler } = giris(dunya, { sceneId: 'meadowbrook', x: 500, y: 400, once: (id) => { kimlik = id; } }), duraklar = allStops(dunya).map((d) => d.station);
    const kale = dunya.scenes.get('indoor_town_hall'), boyu = (s) => { const g = fogInfo(s, player).fog; return g.w * g.h; };
    const kayitli = (s) => [...decodeFog(loadExplored(kimlik, s.id), boyu(s))].sort((a, b) => a - b).join(), acik = () => [...player.explored].sort((a, b) => a - b).join();
    /** Oyuncu yurur gibi: noktanin cevresindeki hucreler acilir, henuz kaydedilmez. */
    const gez = (s, x, y) => { Object.assign(player, { x, y, fogCheckAt: 0 }); tickExplore(s, player, Date.now()); };
    /** Gercek yolculuk: istek, kuyruk, gecis. Istemcinin aldigi maskeyi dondurur. */
    const bin = (nereden, nereye) => {
      Object.assign(player, { x: nereden.x, y: nereden.y + 16, coins: 10 }); paketler.length = 0;
      const kabul = requestTravel(dunya, sahne, player, { stationId: nereden.id, stopId: nereye.id }); dunya._drainTravel();
      const sis = paketler.find((q) => q.tip === S2C.SCENE_CHANGE)?.p.scene.fog;
      return kabul === true && player.coins === 7 && Math.hypot(player.x - nereye.x, player.y - nereye.y) < 40 && sis ? [...decodeFog(sis.cells, sis.w * sis.h)].sort((a, b) => a - b).join() : null;
    };
    for (let i = 0; i < 12; i++) gez(sahne, duraklar[0].x + i * 160, duraklar[0].y + 16);
    const once = acik(), adet = player.explored.size, giden = bin(duraklar[0], duraklar[1]);
    ok('5.6 ayni sahnede araba yolculugu gezilen yeri silmez', duraklar.length === 5 && adet > 50 && giden === once && acik() === once, `${adet} hucre -> ${player.explored.size}`);
    ok('5.6 yolculuktan once acilan yerler veritabaninda', kayitli(sahne) === once, `${kayitli(sahne).split(',').filter(Boolean).length} hucre`);
    gez(sahne, player.x, player.y);
    const ikinci = acik(), varista = player.explored.size, donen = bin(duraklar[1], duraklar[0]);
    ok('5.6 varista acilan yer donus yolculugunda da kalir', varista > adet && donen === ikinci && acik() === ikinci && kayitli(sahne) === ikinci, `${adet} + ${varista - adet} hucre -> ${player.explored.size}`);

    // Kapidan girip cikmak: her maske kendi sahnesinin adiyla ve boyuyla
    const kapi = sahne.map.portals.find((p) => p.to === kale.id), hazir = () => { player.portalCooldownUntil = 0; player.standingPortalId = null; };
    gez(sahne, kapi.cx, kapi.cy);
    const disari = acik(); hazir(); requestUsePortal(sahne, player, kapi.id); dunya._drainTravel();
    const iceride = kale.players.has(player.id) && player.explored.size === 0; gez(kale, player.x, player.y);
    const ic = acik(), cikis = kale.map.walkPortals.find((p) => p.to === sahne.id);
    Object.assign(player, { x: cikis.cx, y: cikis.cy }); hazir(); checkWalkPortals(kale, player, Date.now()); dunya._drainTravel();
    ok('5.6 kapidan girip cikinca iki sahnenin sisi de kendi adiyla saklanir', iceride && ic.length > 0 && sahne.players.has(player.id) && acik() === disari && kayitli(sahne) === disari && kayitli(kale) === ic, `disari ${disari.split(',').length}, iceri ${ic.split(',').length} hucre`);
  }

  /* --- 5.7 DENEME_SAHNE yokken --- */
  {
    const ACIK = ['meadowbrook', 'indoor_town_hall', 'indoor_smithy', 'indoor_general_shop', 'indoor_kitchen', 'indoor_lodge', 'indoor_seed_shop', 'indoor_butcher', 'indoor_rent_west', 'indoor_rent_east', 'indoor_rent_south'];
    const KAPALI = ['darkwood', 'stonepass', 'mirefen', 'homestead', 'sinir_deneme', 'meadowbrook_ovasi'];
    ok('5.7 acik sahneler, kapali liste bugunku gibi', normal.sceneList.map((s) => s.id).join() === ACIK.join() && [...normal.kapaliSahneler].join() === KAPALI.join() && normal.sceneListTum.length === ACIK.length + KAPALI.length && normal.denemeSahne === '', `${normal.sceneList.map((s) => s.id).join()} / ${[...normal.kapaliSahneler].join()}`);
    const mb = oku('data/scenes.json').scenes.find((s) => s.id === 'meadowbrook');
    ok('5.7 varsayilan sahne kucuk kasaba, kaydi oldugu gibi', JSON.stringify(normal.defaultScene()) === JSON.stringify(mb) && JSON.stringify(mb) === '{"id":"meadowbrook","name":"Meadowbrook","map":"assets/maps/meadowbrook.tmj","default":true,"pvp":false,"dayLengthMin":48,"ambient":"meadow"}', JSON.stringify(normal.defaultScene()));
    const { w, hata: h } = ac(normal);
    ok('5.7 yuklenen haritalar bugunku gibi, satilik parsel yok', !h && [...w.scenes].map(([id, s]) => `${id}=${s.map.sourcePath}`).join() === ACIK.map((id) => `${id}=assets/maps/${id}.tmj`).join() && ![...w.scenes.values()].some((s) => s.plots?.some((p) => p.type === 'land')), h || [...w.scenes.keys()].join());
    const kucukSahne = w.scenes.get('meadowbrook'), { x, y } = kucukSahne.startPoint, { yer, player } = giris(w, { sceneId: 'meadowbrook', x: x + 20, y, once: (id) => saveExplored(id, 'meadowbrook', encodeFog(new Set([5]), 96 * 84)) });
    ok('5.7 giris kayitli konumda; buyuk haritanin maskesi kucukte bos sis', yer.scene === kucukSahne && !yer.duzeltildi && yer.x === x + 20 && player.explored.size === 0, `${yer.neden} ${yer.x}`);
  }
} finally {
  if (hazir) closeDatabase();
  fs.rmSync(gecici, { recursive: true, force: true });
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
