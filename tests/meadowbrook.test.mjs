/**
 * YENI MEADOWBROOK (Gorsel 3 / 2. alt parca, Gorev 8) - sunucu gerekmez.
 *
 * Uretilmis assets/maps/meadowbrook.tmj gercek dosyadan okunur (TiledMap +
 * readTilesetDefs). Kullanici Tiled'da haritayi degistirdikten sonra da bu
 * test kosar: kapi binasinda mi, kati nesnenin altinda carpisma var mi,
 * baslangic yurunur mu, her kapiya ve spawn'a yol var mi, kapali sahneye
 * gecit var mi - hatayi Turkce soyler (tools/dunya/emniyet.js).
 *
 * BEKLENEN_* sabitleri yeni harita uretilmeden ONCE bugunku (128x128)
 * meadowbrook.tmj'den yazildi: adlar ve ozellikler AYNEN korunmali.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { TiledMap } from '../shared/tiledMap.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content } from '../server/content/content.js';
import { EXTRA_SPAWNS, spawnAyak } from '../server/game/spawns.js';
import { kapiHatalari, tabanHatalari, kapaliGecitHatalari, kapiEsigi } from '../tools/dunya/emniyet.js';
import { yeniUretecHaritasi } from '../tools/dunya/koruma.js';
import { carpismaOto } from '../tools/dunya/harita.js';
import { nesneleriCoz, tabanHucreleri } from '../shared/nesne.js';
import { izgara, yolBul } from './_yol.mjs';
import { canliSekilleri, cizgiNoktasi } from '../shared/canliKatman.js';
import { zeminTablosu, ayakZemini, suIzgarasi } from '../shared/zeminTuru.js';
import { SPAWN_TURLERI, npcOnizlemesi } from '../tools/dunya/spawnSeti.js';
import { decodePNG } from '../tools/png.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const oku = (rel) => JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
const kaynak = (rel) => fs.readFileSync(abs(rel), 'utf8');

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== YENI MEADOWBROOK ===\n');

/* --- bugunku haritadan (uretimden ONCE) --------------------------------- */
const BEKLENEN_KAPILAR = [
  { name: 'door_butcher', building: 'butcher', to: 'indoor_butcher', toEntry: 'from_outside', mode: 'use', label: 'Kasap' },
  { name: 'door_general_shop', building: 'general_shop', to: 'indoor_general_shop', toEntry: 'from_outside', mode: 'use', label: 'Bakkal' },
  { name: 'door_kitchen', building: 'kitchen', to: 'indoor_kitchen', toEntry: 'from_outside', mode: 'use', label: 'Aşevi' },
  { name: 'door_lodge', building: 'lodge', to: 'indoor_lodge', toEntry: 'from_outside', mode: 'use', label: 'Han' },
  { name: 'door_rent_east', building: 'rent_east', to: 'indoor_rent_east', toEntry: 'from_outside', mode: 'use', label: 'Doğu Dükkânı' },
  { name: 'door_rent_south', building: 'rent_south', to: 'indoor_rent_south', toEntry: 'from_outside', mode: 'use', label: 'Güney Atölyesi' },
  { name: 'door_rent_west', building: 'rent_west', to: 'indoor_rent_west', toEntry: 'from_outside', mode: 'use', label: 'Batı Dükkânı' },
  { name: 'door_seed_shop', building: 'seed_shop', to: 'indoor_seed_shop', toEntry: 'from_outside', mode: 'use', label: 'Tohumcu' },
  { name: 'door_smithy', building: 'smithy', to: 'indoor_smithy', toEntry: 'from_outside', mode: 'use', label: 'Demirci' },
  { name: 'door_town_hall', building: 'town_hall', to: 'indoor_town_hall', toEntry: 'from_outside', mode: 'use', label: 'Kale' },
];
const BEKLENEN_TEZGAH = [
  { name: 'pazar_01', kind: 'stall', facing: 'down' },
  { name: 'pazar_02', kind: 'stall', facing: 'down' },
  { name: 'pazar_03', kind: 'stall', facing: 'up' },
  { name: 'pazar_04', kind: 'stall', facing: 'up' },
];
const BEKLENEN_KIRALIK = [
  { name: 'kiralik_bati', kind: 'building', indoor: 'indoor_rent_west', tier: 'merkez', plot: 'indoor_rent_west_floor', label: 'Batı Dükkânı' },
  { name: 'kiralik_dogu', kind: 'building', indoor: 'indoor_rent_east', tier: 'cevre', plot: 'indoor_rent_east_floor', label: 'Doğu Dükkânı' },
  { name: 'kiralik_guney', kind: 'building', indoor: 'indoor_rent_south', tier: 'cevre', plot: 'indoor_rent_south_floor', label: 'Güney Atölyesi' },
];
const ICLER = ['indoor_town_hall', 'indoor_smithy', 'indoor_general_shop', 'indoor_kitchen', 'indoor_lodge',
  'indoor_seed_shop', 'indoor_butcher', 'indoor_rent_west', 'indoor_rent_east', 'indoor_rent_south'];
const GEREKEN = ['tree_oak', 'tree_birch', 'tree_pine', 'bush_berry', 'plant_fiber', 'herb_patch', 'hive_wild',
  'station_well', 'station_signpost', 'station_workbench', 'mob_pig', 'mob_sheep', 'mob_slime', 'mob_crow'];
const ESKI_URETICILER = ['tools/gen-map.js', 'tools/gen-biomes.js', 'tools/gen-indoor-scenes.js', 'tools/gen-plots.js',
  'tools/gen-market.js', 'tools/gen-rentals.js', 'tools/gen-lights.js'];

/* --- harita ve yardimcilar ---------------------------------------------- */
const REL = 'assets/maps/meadowbrook.tmj';
const haritaOf = (json) => new TiledMap(json, REL, { tilesetDefs: readTilesetDefs(json, abs(REL)) });
const tmj = oku(REL);
const m = haritaOf(tmj);
const content = new Content(ROOT);

const kopya = (j) => JSON.parse(JSON.stringify(j));
// Anahtar sirasindan bagimsiz: Tiled kaydederken ozellikleri alfabetik siralar
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v);
const esitJson = (a, b) => JSON.stringify(sirali(a)) === JSON.stringify(sirali(b));
const adSirali = (a, b) => a.name.localeCompare(b.name);
const p = (t) => Object.fromEntries((t.properties || []).map((q) => [q.name, q.value]));
const kare = (h) => [Math.floor(h.x / 16), Math.floor(h.y / 16)];
const uzaklik = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Ham JSON'daki 'nesneler' katmaninda karosu `ad` olan ilk nesne. */
function nesneAdli(j, ad) {
  const harita = haritaOf(j);
  return (j.layers.find((l) => l.name === 'nesneler')?.objects || []).find((o) => harita.tileName(o.gid) === ad);
}

const kapiOzetleri = (harita) => harita.zones.filter((z) => z.kind === 'door')
  .map((z) => ({ name: z.name, building: z.props.building, to: z.props.to, toEntry: z.props.toEntry, mode: z.props.mode, label: z.props.label }))
  .sort(adSirali);
// Nesnenin ad, tur ve ozellikleri (konum haric) - kimlik ve ozellikler AYNEN kalmali
const ozet = (o) => { const { kind: _k, ...ozellik } = o.props; return { name: o.name, kind: o.kind, ...ozellik }; };
const tezgahlar = (harita) => (harita.objectLayers.stalls || []).map(ozet).sort(adSirali);
const kiraliklar = (harita) => (harita.objectLayers.buildings || []).map(ozet).sort(adSirali);

/** PNG olcusu (IHDR) - assets/sprites/ altina gore yol. */
function png(rel) {
  const b = fs.readFileSync(abs(`assets/sprites/${rel}`));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/* 8.1 */
ok('8.1 olcu ve ozellikler', m.width === 64 && m.height === 48 && m.properties.uretec === 'meadow-v2'
  && m.properties.sceneId === 'meadowbrook', `${m.width}x${m.height}, uretec: ${m.properties.uretec}`);

/* 8.2 */
const katmanlar = tmj.layers.map((l) => l.name).join().replace('derin,sinir,nesneler', 'derin,nesneler');
ok('8.2 katman sirasi (sinir istege bagli)', katmanlar ===
  'cim,acik_cim,yol,kum,su,derin,nesneler,spawns,canli,zones,stalls,buildings,lights,collision_elle,collision_oto', katmanlar);

/* 8.3 */
ok('8.3 kapilar bina kapisinda', kapiHatalari(m).length === 0, kapiHatalari(m).join(' | '));

/* 8.4 - REVIEW FOCUS 2: Tiled'da bina tasinir, kapi zonu tasinmaz */
{
  const j = kopya(tmj);
  const demirci = nesneAdli(j, 'bina_demirci');
  if (demirci) demirci.x += 64;
  const h = demirci ? kapiHatalari(haritaOf(j)) : [];
  ok('8.4 tasinan bina Turkce yakalanir', h.length === 1 && /^door_smithy: binanın kapısından \d+ px uzakta/.test(h[0]), h.join(' | '));
}

/* 8.5 */
ok('8.5 on kapi ve on donus girisi, ozellikler aynen', esitJson(kapiOzetleri(m), BEKLENEN_KAPILAR)
  && ICLER.every((id) => !!m.findEntry(`from_${id}`)), JSON.stringify(kapiOzetleri(m).map((k) => k.name)));

/* 8.6 */
ok('8.6 tezgahlar ve kiralik binalar aynen', esitJson(tezgahlar(m), BEKLENEN_TEZGAH) && esitJson(kiraliklar(m), BEKLENEN_KIRALIK),
  `${tezgahlar(m).length} tezgah, ${kiraliklar(m).length} kiralik`);

/* 8.7 */
ok('8.7 kati nesnelerin tabaninda carpisma var', tabanHatalari(m).length === 0, tabanHatalari(m).join(' | '));

/* 8.8 */
const bas = m.findZone('player_start');
const kuyuNesne = m.spawns.find((o) => o.kind === 'station_well');
const kuyu = kuyuNesne ? spawnAyak(kuyuNesne) : { x: Infinity, y: Infinity };
ok('8.8 baslangic yurunur, kuyuya en cok 48 px', !!bas && !izgara('meadowbrook').solid(...kare(bas)) && uzaklik(bas, kuyu) <= 48,
  bas ? `baslangic (${bas.x},${bas.y}), kuyu ${Math.round(uzaklik(bas, kuyu))} px` : 'player_start yok');

/* 8.9 */
const hedefler = [
  ...m.portals.map((k) => ({ ad: k.name, x: k.cx, y: k.cy })),
  ...m.entries.map((e) => ({ ad: e.name, x: e.x, y: e.y })),
  ...(m.objectLayers.stalls || []).map((o) => ({ ad: o.name, x: o.x, y: o.y })),
  ...(m.objectLayers.buildings || []).map((o) => ({ ad: o.name, x: o.x, y: o.y })),
  ...m.spawns.map((o) => ({ ad: `${o.kind}#${o.id}`, ...spawnAyak(o) })),
];
const ulasilmayanlar = bas ? hedefler.filter((h) => yolBul('meadowbrook', ...kare(bas), ...kare(h)) === null).map((h) => h.ad) : ['player_start yok'];
ok('8.9 baslangictan her kapiya, girise, tezgaha, kiralik tabelasina ve spawn komsusuna yol var',
  hedefler.length > 0 && ulasilmayanlar.length === 0, ulasilmayanlar.join(', ') || `${hedefler.length} hedef`);

/* 8.10 */
const turler = new Set(m.spawns.map((o) => o.kind));
ok('8.10 spawn turleri tam, hepsi karo-nesnesi, kapali ozellik yok', GEREKEN.every((k) => turler.has(k))
  && m.spawns.every((o) => o.gid) && ![...turler].some((k) => content.kapaliOzellikler.has(k)),
  `eksik: ${GEREKEN.filter((k) => !turler.has(k)).join(', ') || '-'}; ${m.spawns.length} spawn`);

/* 8.11 */
ok('8.11 kapali sahneye ve yuruyerek gecit yok', kapaliGecitHatalari(m, content.kapaliSahneler).length === 0 && !m.walkPortals.length,
  kapaliGecitHatalari(m, content.kapaliSahneler).join(' | ') || `${m.walkPortals.length} yuruyus gecidi`);

/* 8.12 */
ok('8.12 EXTRA_SPAWNS.meadowbrook bos, dunya_deneme sahne degil', EXTRA_SPAWNS.meadowbrook.length === 0
  && !oku('data/scenes.json').scenes.some((s) => s.id === 'dunya_deneme'));

/* 8.13 - REVIEW FOCUS 3: spawn karosunun resmi ve ayak payi veriyle ayni */
const SPAWN_TSJ = 'assets/tilesets/meadow_spawn.tsj';
const spawnTiles = fs.existsSync(abs(SPAWN_TSJ)) ? oku(SPAWN_TSJ).tiles || [] : [];
const NODE = Object.fromEntries(oku('data/resource_nodes.json').nodes.map((n) => [n.id, n]));
ok('8.13 spawn karosunun ayakPay ve dikdortgeni veriyle ayni', spawnTiles.length > 0 && spawnTiles.every((t) => {
  const n = NODE[p(t).kind];
  return !n || ((p(t).ayakPay ?? 0) === (n.ayakPay ?? 0) && t.width === png(n.sprite).w / (n.kare || 1));
}), `${spawnTiles.length} karo`);

/* 8.13b - insan karolari: resmi yok, giysi katmanlarindan kucuk bir onizleme uretilir */
const INSANLAR = ['npc_woodcutter', 'npc_miner', 'npc_shepherd', 'npc_hunter', 'npc_miller', 'npc_peddler'];
{
  const NPC = Object.fromEntries(oku('data/npcs.json').npcs.map((n) => [n.id, n]));
  const katman = (ad) => decodePNG(fs.readFileSync(abs(`assets/sprites/characters/${ad}.png`)));
  const hata = [];
  INSANLAR.forEach((kind, i) => {
    const t = spawnTiles.find((q) => q.type === kind), rel = `assets/sprites/npc_onizleme/${kind}.png`;
    if (SPAWN_TURLERI[26 + i] !== kind || t?.id !== 26 + i) hata.push(`${kind}: kimlik ${t?.id}, ${26 + i} olmali`);
    if (!t || !fs.existsSync(abs(rel))) { hata.push(`${kind}: karo ya da onizleme yok (npm run gen:spawn:force)`); return; }
    if (t.image !== `../sprites/npc_onizleme/${kind}.png` || p(t).kind !== kind || [t.width, t.height, t.imagewidth, t.imageheight].some((v) => v !== 32)) {
      hata.push(`${kind}: karo ${t.image} ${t.width}x${t.height}`);
    }
    const disk = decodePNG(fs.readFileSync(abs(rel))), taze = npcOnizlemesi(NPC[kind].layers.map(katman));
    if (disk.width !== taze.w || disk.height !== taze.h || !Buffer.from(disk.rgba).equals(Buffer.from(taze.d))) {
      hata.push(`${kind}: onizleme eskimis (npm run gen:spawn:force)`);
    }
  });
  ok('8.13b alti insan 26-31, onizlemeleri giysi katmanlariyla guncel', hata.length === 0, hata.join(' | '));
}

/* 8.13c - istemci, haritadaki resim koleksiyonunun butun resimlerini indirir; onizlemeler haric */
{
  registerHooks({
    resolve: (ad, baglam, sonraki) => (ad.startsWith('/shared/') ? { url: pathToFileURL(abs(ad)).href, shortCircuit: true } : sonraki(ad, baglam)),
  });
  const istenen = [], eski = { Image: globalThis.Image, fetch: globalThis.fetch };
  globalThis.Image = class { set src(v) { istenen.push(v.split('?')[0]); setTimeout(() => this.onload(), 0); } };
  const harita = { type: 'map', width: 1, height: 1, tilewidth: 16, tileheight: 16, layers: [{ name: 'collision', type: 'tilelayer', width: 1, height: 1, data: [0] }], tilesets: [{ firstgid: 1, source: '../tilesets/meadow_spawn.tsj' }] };
  globalThis.fetch = async (url) => ({ ok: true, json: async () => (url === '/assets/maps/deneme.tmj' ? harita : oku(url)) });
  const { loadTiledMap } = await import('../client/js/render/tilemap.js');
  const { Data, loadContentData, buildImageManifest } = await import('../client/js/assets.js');
  await loadTiledMap('/assets/maps/deneme.tmj');
  await loadContentData();
  Object.assign(globalThis, eski);
  const liste = buildImageManifest({});
  const oyunResmi = spawnTiles.filter((t) => !INSANLAR.includes(t.type)).map((t) => t.image.replace('..', '/assets'));
  const sizan = [...istenen, ...liste].filter((u) => u.includes('npc_onizleme'));
  ok('8.13c oyun insan onizlemesini indirmez; oteki spawn resimleri eskisi gibi gelir',
    sizan.length === 0 && Data.npcs.npc_miller && oyunResmi.length === 26 && istenen.join() === oyunResmi.join(), sizan.join(', ') || `${istenen.length} resim`);
}

/* 8.14 */
const bariyerler = (m.objectLayers.nesneler || []).filter((o) => o.tile?.name === 'bariyer');
const kenaraYakin = (o) => {
  const [tx, ty] = kare({ x: o.x + (o.tile.rect?.w || 0) / 2, y: o.y - 1 });
  return Math.min(tx, ty, m.width - 1 - tx, m.height - 1 - ty) <= 2;
};
ok('8.14 dort yol sonunda bariyer, kenara en cok 2 karo', bariyerler.length === 4 && bariyerler.every(kenaraYakin),
  `${bariyerler.length} bariyer`);

/* 8.15 / 8.16 - uretec korumalari */
/** node <args> proje kokunde: { kod, cikti } (cikis kodu sifir olmasa da firlatmaz). */
const calistir = (args) => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  return { kod: r.status, cikti: `${r.stdout}${r.stderr}` };
};
const sha = (dosya) => crypto.createHash('sha256').update(fs.readFileSync(dosya)).digest('hex');
{
  const mtime = () => fs.statSync(abs(REL)).mtimeMs;
  const once = mtime();
  const r = calistir(['tools/gen-meadowbrook.js']);
  ok('8.15 --force olmadan yazmaz', r.kod === 0 && r.cikti.includes('atlandi') && mtime() === once, r.cikti.trim());
}
{
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'meadowbrook-'));
  const g = path.join(klasor, 'meadowbrook.tmj');
  const j = kopya(tmj);
  j.properties = [...(j.properties || []), { name: 'devredildi', type: 'bool', value: true }];
  fs.writeFileSync(g, JSON.stringify(j));
  const shaOnce = sha(g);
  const r = calistir(['tools/gen-meadowbrook.js', '--force', '--hedef', g]);
  ok('8.16 devredildi haritayi --force ile de yazmaz', r.kod === 1 && r.cikti.includes('devredildi') && sha(g) === shaOnce,
    `${r.kod} ${r.cikti.trim()}`);
  fs.rmSync(klasor, { recursive: true, force: true });
}

/* 8.17 */
ok('8.17 eski ureticiler korunuyor', yeniUretecHaritasi(tmj) && !yeniUretecHaritasi(oku('assets/maps/homestead.tmj'))
  && ESKI_URETICILER.every((f) => kaynak(f).includes('eskiUreticiDur(')),
  ESKI_URETICILER.filter((f) => !kaynak(f).includes('eskiUreticiDur(')).join(', '));

/* 8.18 - Tiled'da yatay aynalanan bina: carpisma da aynalanmali. Han'in tabani ayagin
 * 7 px sagina kayik; aynali Han'da kati kareler cizilen duvarin altinda kalmali. */
{
  const j = kopya(tmj);
  const ham = nesneAdli(j, 'bina_han');
  if (ham) ham.gid = (ham.gid | 0x80000000) >>> 0;       // Tiled'in yatay aynalama biti
  j.layers.find((l) => l.name === 'collision_oto').data = carpismaOto(j, haritaOf(j));
  const h = haritaOf(j);
  const W = h.width;
  const kati = (x, y) => !!h.collision[y * W + x];
  const o = (h.objectLayers.nesneler || []).find((q) => q.id === ham?.id);
  const n = nesneleriCoz(h).find((q) => q.id === ham?.id);
  // Beklenen taban: aynalanan resimdeki duvar = taban dikdortgeni ayak etrafinda aynalanir
  const t = n?.tabanPx;
  const beklenen = [], eski = [];
  if (t) {
    const icindeki = (x0, x1, y0, y1) => {
      const out = [];
      for (let ty = 0; ty < h.height; ty++) for (let tx = 0; tx < W; tx++) {
        const cx = tx * 16 + 8, cy = ty * 16 + 8;
        if (cx >= x0 && cx < x1 && cy >= y0 && cy < y1) out.push([tx, ty]);
      }
      return out;
    };
    const y0 = n.y + t.dy, y1 = y0 + t.h;
    beklenen.push(...icindeki(n.x - (t.dx + t.w), n.x - t.dx, y0, y1));
    eski.push(...icindeki(n.x + t.dx, n.x + t.dx + t.w, y0, y1));
  }
  const anahtar = ([x, y]) => `${x},${y}`;
  const bekSet = new Set(beklenen.map(anahtar));
  const disarida = eski.filter((c) => !bekSet.has(anahtar(c)));   // aynalanmamis tabanda kalip duvarin disina dusen
  const hucre = n ? tabanHucreleri(n) : [];
  const esik = o ? kapiEsigi(o) : { x: -1, y: -1 };
  const [ex, ey] = kare(esik);
  ok('8.18 aynalanan binanin tabani ve kapisi aynalanir, esik yurunur',
    !!o?.flipX && beklenen.length > 0 && disarida.length > 0
      && esitJson(hucre, beklenen) && beklenen.every(([x, y]) => kati(x, y)) && disarida.every(([x, y]) => !kati(x, y))
      && tabanHatalari(h).length === 0 && h.inBounds(ex, ey) && !kati(ex, ey) && kati(ex, ey - 1),
    `taban ${JSON.stringify(hucre.map(anahtar))}, beklenen ${JSON.stringify(beklenen.map(anahtar))}, `
      + `duvar disi kati: ${disarida.filter(([x, y]) => kati(x, y)).map(anahtar).join(' ') || '-'}, `
      + `esik (${ex},${ey}) ${kati(ex, ey) ? 'KATI' : 'yurunur'}; ${tabanHatalari(h).join(' | ')}`);
}

/* 8.19-8.22 - canli katmani (3. alt parca): yerler haritadan gelir, suda ve cimde dururlar */
{
  const s = canliSekilleri(m);
  const tablo = zeminTablosu(m);
  const su = suIzgarasi(m, tablo);
  const hucreSuda = (px, py) => {
    const tx = Math.floor(px / 16), ty = Math.floor(py / 16);
    return tx >= 0 && ty >= 0 && tx < m.width && ty < m.height && su[ty * m.width + tx] > 0;
  };
  const suPikseli = (px, py) => ['su', 'derin'].includes(ayakZemini(m, tablo, px, py));

  ok('8.19 canli katmani: 1 ordek yolu, 4 balik, 1 dere, 3 kus alani, uyari yok', s.ordekYollari.length === 1 && s.baliklar.length === 4
    && s.dereler.length === 1 && s.kusAlanlari.length === 3 && s.uyarilar.length === 0, s.uyarilar.join(' | '));

  const disaridakiler = [];
  const elipsSuda = (el) => {
    let hepsi = true;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 2 * Math.PI;
      const x = el.cx + Math.cos(a) * el.rx, y = el.cy + Math.sin(a) * el.ry;
      if (!hucreSuda(x, y)) { hepsi = false; disaridakiler.push(`#${el.id}(${Math.round(x)},${Math.round(y)})`); }
    }
    return hepsi;
  };
  ok('8.20 ordek ve balik elipsleri suda (24 cevre noktasi su hucresinde)', [...s.ordekYollari, ...s.baliklar].every(elipsSuda),
    disaridakiler.join(', '));

  const dere = s.dereler[0];
  const sonNokta = dere?.noktalar[dere.noktalar.length - 1] || { x: -1, y: -1 };
  const ornekler = [];
  const disaridaOrnek = [];
  if (dere) {
    const n = {};
    for (let d = 0; d <= dere.boy; d += 4) {
      cizgiNoktasi(dere, d, n);
      ornekler.push({ x: n.x, y: n.y });
      if (!suPikseli(n.x, n.y)) disaridaOrnek.push(`(${Math.round(n.x)},${Math.round(n.y)})`);
    }
  }
  ok('8.21 dere kuzey kenarindan gole iner, 4 px\'te bir ornek suda', !!dere && dere.noktalar[0].y <= 16
    && suPikseli(sonNokta.x, sonNokta.y) && ornekler.length > 50 && disaridaOrnek.length === 0,
    disaridaOrnek.slice(0, 8).join(' '));

  const cimTuru = new Set(['cim', 'acik']);
  const oranlar = [];
  const cimOrani = (a) => {
    let toplam = 0, cim = 0;
    for (let ty = Math.floor(a.y / 16); ty < Math.ceil((a.y + a.h) / 16); ty++) {
      for (let tx = Math.floor(a.x / 16); tx < Math.ceil((a.x + a.w) / 16); tx++) {
        toplam++;
        if (!m.collision[ty * m.width + tx] && cimTuru.has(ayakZemini(m, tablo, tx * 16 + 8, ty * 16 + 8))) cim++;
      }
    }
    oranlar.push(`#${a.id} ${(cim / toplam).toFixed(2)}`);
    return cim / toplam;
  };
  const canavarIcinde = (a) => m.spawns.some((o) => {
    if (!String(o.kind).startsWith('mob_')) return false;
    const q = spawnAyak(o);
    return q.x >= a.x && q.x < a.x + a.w && q.y >= a.y && q.y < a.y + a.h;
  });
  ok('8.22 kus alanlari en az %85 yurunur cim, icinde canavar spawni yok',
    s.kusAlanlari.length === 3 && s.kusAlanlari.every((a) => cimOrani(a) >= 0.85 && !canavarIcinde(a)), oranlar.join(', '));
}

/* 8.23 / 8.24 - basamak taslari (Gorev 9) */
{
  const kati = (x, y) => !!m.collision[y * m.width + x];
  const sira = (kaynakMetin, parca) => kaynakMetin.indexOf(parca);
  const aralikTam = (x0, x1) => Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i);
  const taslar = (m.objectLayers.nesneler || []).filter((o) => o.tile?.name === 'basamak');
  const tasKare = (o) => kare({ x: o.x + (o.tile.rect?.w || 16) / 2, y: o.y - 1 });
  const kapalilar = [];
  for (const t of taslar) {
    const [x, y] = tasKare(t);
    if (kati(x, y)) kapalilar.push(`(${x},${y}) kati`);
    else if (!bas || yolBul('meadowbrook', ...kare(bas), x, y) === null) kapalilar.push(`(${x},${y}) ulasilamaz`);
  }
  const gecitler = [[4, 54, 58], [15, 53, 57], [22, 53, 57]];
  for (const [ty, x0, x1] of gecitler) for (const x of aralikTam(x0, x1)) if (kati(x, ty)) kapalilar.push(`gecit satir ${ty} x ${x} kati`);
  ok('8.23 basamak taslari yurunur ve baslangictan ulasilir; 4, 15, 22. satirda dere karsiya gecilir',
    taslar.length === 11 && kapalilar.length === 0, `${taslar.length} tas; ${kapalilar.join(', ')}`);

  const GI = kaynak('tools/gen-indoor-scenes.js');
  const onDenetim = sira(GI, 'eskiUreticiDur(BASE_MAP_REL, readJson(BASE_MAP_REL))');
  const yazim = sira(GI, 'writeJson(rel, buildInterior(b))');
  const blok = onDenetim >= 0 ? GI.slice(onDenetim, yazim) : '';
  const onDenetimTumBinalar = /for \(const b of BUILDINGS\)[\s\S]*?existsSync[\s\S]*?eskiUreticiDur\(rel, readJson\(rel\)\)/.test(blok);
  ok('8.24 eski ic mekan ureteci yazmadan once butun haritalari denetler',
    onDenetim >= 0 && yazim > onDenetim && sira(GI, '\npatchScenes();') > onDenetim && sira(GI, '\npatchBaseMap();') > onDenetim
      && onDenetimTumBinalar, `on denetim ${onDenetim}, ilk yazim ${yazim}`);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
