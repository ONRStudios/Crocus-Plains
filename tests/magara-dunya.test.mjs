/**
 * MAGARA DUNYAYA BAGLI: ovadaki kapi, uc katin gecitleri, bayilma ve tomar, gunduz karanligi, M haritasi, avci.
 * Sunucu gerekmez: gercek World, gercek oturum, gercek haritalar, gecici veritabani; zaman elle ilerler.
 *
 *   11.1 kapi cizimin ayaginda, varis 1,5 karo guneyinde ve bos; kapi tasinan cizimle gider, cizim yoksa uretec durur
 *   11.2 kapilar buyuk haritada yalniz `zones`, `nextobjectid` ve `ozet`i degistirir; numaralari en sonda
 *   11.3 E ile iceri, yuruyerek disari, halatlar iki yonde, catlak tek yon; bayilan, tomar, cikip yeniden giren
 *   11.4 gunduz de karanlik: ceza ve mesale, ay mantari, iskeletler, saldirgan balcik
 *   11.5 M haritasi: `cave` simgesi ve etiketi kesfedilince; katin kendi sisi; dunya isareti
 *   11.6 kapaliOzellikler; 11.7 avcinin sozu
 */
import './_sahte-dom.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

import { C2S, S2C } from '../shared/protocol.js';
import { PLAYER_HITBOX, PROTOCOL_VERSION, TILE_SIZE as K, VARIS_KORUMA_MS } from '../shared/constants.js';
import { footRect } from '../shared/movement.js';
import { nesneleriCoz } from '../shared/nesne.js';
import { decodeFog, sisOlcusu } from '../shared/fog.js';
import { Content } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { allStops } from '../server/game/travel.js';
import { fogInfo } from '../server/game/explore.js';
import { Session } from '../server/net/session.js';
import { openDatabase, closeDatabase } from '../server/db/database.js';
import { decodePNG } from '../tools/png.js';
import { arayuzSayfalari } from '../tools/gen-ikonlar.js';
import { bolgeKur } from '../tools/gen-bolge.js';
import * as TARIF_MODULU from '../tools/bolge/tarif.js';

const { Panels } = await import('../client/js/ui/panels.js');
const { Data, loadImages, PATHS } = await import('../client/js/assets.js');

const ROOT = path.resolve(import.meta.dirname, '..'), abs = (rel) => path.join(ROOT, rel);
const oku = (dosya) => JSON.parse(fs.readFileSync(dosya, 'utf8'));
const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-magara-dunya-'));
let tohum = 1; Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
const { log } = console;
const sessiz = (is) => { console.log = () => {}; try { return is(); } finally { console.log = log; } };
const bitir = (ek = '') => {
  closeDatabase(); fs.rmSync(gecici, { recursive: true, force: true });
  console.log(`\n${pass} gecti, ${fail} kaldi${ek}`); process.exit(fail ? 1 : 0);
};
console.log('=== MAGARA DUNYAYA BAGLI ===\n');

const OVA = 'assets/maps/meadowbrook_ovasi.tmj', KATLAR = [1, 2, 3].map((n) => `ic_magara_${n}`);
const KAPI = 'kapi_ic_magara_1', GIRIS = 'giris_ic_magara_1', IC_KAPILAR = TARIF_MODULU.IC_KAPILAR ?? [];
const zonlar = (tmj) => tmj.layers.find((l) => l.name === 'zones').objects;

/* ------------------------------------------------------------------ uretec, degistirilmis yer haritasiyla (ayri surecte) */
/** degistir(nesneler katmani, magara agzi nesnesi); donen: { kod, cikti, tmj } (yazilmadiysa tmj null) */
function uret(ad, degistir) {
  const yerler = path.join(gecici, ad), hedef = path.join(gecici, `${ad}.tmj`), dosya = path.join(yerler, '01-magara.tmj');
  fs.cpSync(abs('assets/maps/yer'), yerler, { recursive: true });
  const yer = oku(dosya), kat = yer.layers.find((l) => l.name === 'nesneler');
  const gid = yer.tilesets.find((t) => t.source.endsWith('yer_nesne.tsj')).firstgid + oku(abs('assets/tilesets/yer_nesne.tsj')).tiles.find((t) => t.type === 'magara_agzi').id;
  degistir(kat, kat.objects.find((o) => (o.gid & 0x1fffffff) === gid));
  fs.writeFileSync(dosya, JSON.stringify(yer));
  return new Promise((r) => {
    const surec = spawn(process.execPath, [abs('tools/gen-bolge.js'), '--yerler', yerler, '--hedef', hedef], { timeout: 180000 });
    let cikti = '';
    for (const kanal of [surec.stdout, surec.stderr]) kanal.on('data', (d) => { cikti += d; });
    surec.on('close', (kod) => r({ kod, cikti: cikti.trim(), tmj: fs.existsSync(hedef) ? oku(hedef) : null }));
  });
}
const uretimler = Promise.all([
  uret('cizimsiz', (kat, agiz) => { kat.objects = kat.objects.filter((o) => o !== agiz); }),
  uret('ikiz', (kat, agiz) => { kat.objects.push({ ...agiz, id: 9001, x: agiz.x - 5 * K }); }),
  uret('kaymis', (kat, agiz) => { agiz.x += 2 * K; agiz.y += K; }),
]);

/* ------------------------------------------------------------------ dunya ve oturum */
let simdi = Date.now(); Date.now = () => simdi;
sessiz(() => openDatabase(path.join(gecici, 't.sqlite'), ROOT));
const content = sessiz(() => new Content(ROOT)), w = sessiz(() => new World(content, ROOT, {}).load());
const ova = w.defaultScene(), kat = (n) => w.scenes.get(`ic_magara_${n}`), meydan = ova.startPoint;
const sahnesi = (p) => [...w.scenes.values()].find((s) => s.players.has(p.id));
const yakinMi = (p, x, y, pay = 1) => Math.hypot(p.x - x, p.y - y) <= pay;
const yeri = (p) => `${sahnesi(p)?.id} ${(p.x / K).toFixed(1)},${(p.y / K).toFixed(1)}`;
const adim = (kac = 1) => sessiz(() => { for (let i = 0; i < kac; i++) { simdi += 50; w._step(50, simdi); } });

/** Gercek oturum: giris HELLO ile, eylemler istemci iletisiyle. */
async function gir(ad) {
  const olay = {}, giden = [];
  const ws = { readyState: 1, on: (t, f) => { olay[t] = f; }, send: (v) => giden.push(JSON.parse(v)), close() { olay.close?.(); } };
  const session = new Session(ws, { world: w, content, config: {}, kimlik: { mode: 'dev' } });
  console.log = () => {};
  try { await session._hello({ t: C2S.HELLO, v: PROTOCOL_VERSION, name: ad, appearance: {} }); } finally { console.log = log; }
  return Object.assign(session.player, { giden, kapat: () => sessiz(() => ws.close()) });
}
const yolla = (p, t, m = {}) => sessiz(() => p.session._dispatch({ t, ...m }));
/** Oyuncuyu bulundugu sahnede bir noktaya koyar. */
const koy = (p, x, y) => { Object.assign(p, { x, y }); sahnesi(p)._indexChunk(p); };
/** Oyuncuyu baska sahnenin bir noktasina gecirir. */
const gotur = (p, sahne, x, y) => { w.queueTravel(p, sahnesi(p), { to: sahne.id, at: { x, y }, name: 'deneme' }, 'use'); adim(); };
/** Adli gecidin onunde E'ye basar, bir tick bekler. */
function eBas(p, ad) {
  const g = sahnesi(p).map.portals.find((q) => q.name === ad);
  if (!g) return;
  koy(p, g.cx, g.cy); simdi += 1000; yolla(p, C2S.USE_PORTAL, { id: g.id }); adim();
}

const p = await gir('Magaraci');
const bagli = KATLAR.every((id) => w.scenes.has(id)) && ova.map.portals.some((g) => g.name === KAPI);
ok('11.0 Uc kat acik sahne, ovada kapisi var', bagli, [...w.scenes.keys()].join());

/* ------------------------------------------------------------------ 11.1 kapi ve varis */
ok('11.1a IC_KAPILAR', JSON.stringify(IC_KAPILAR) === JSON.stringify([{ yer: 1, cizim: 'magara_agzi', sahne: 'ic_magara_1', etiket: 'Mağara' }]), JSON.stringify(IC_KAPILAR));
if (bagli) {
  const agiz = nesneleriCoz(ova.map).filter((n) => n.ad === 'magara_agzi'), kapi = ova.map.portals.find((g) => g.name === KAPI), giris = ova.map.findEntry(GIRIS), tur = ova.map.zones.find((z) => z.name === KAPI)?.kind;
  ok('11.1b Kapi cizimin ayaginda: 149, 14 karo', agiz.length === 1 && kapi.cx === agiz[0].x && kapi.cy === agiz[0].y && kapi.cx === 149 * K && kapi.cy === 14 * K, `${kapi.cx / K},${kapi.cy / K}`);
  ok('11.1c E ile, kat 1 in from_outside varisina; etiketi', tur === 'door' && kapi.mode === 'use' && kapi.to === KATLAR[0] && kapi.toEntry === 'from_outside' && kapi.label === 'Mağara', [tur, kapi.mode, kapi.to, kapi.toEntry, kapi.label].join());
  ok('11.1d Varis 1,5 karo guneyde, asagi bakar, bos', giris?.x === kapi.cx && giris.y === kapi.cy + 1.5 * K && giris.facing === 'down' && !ova.map.rectBlocked(...footRect(giris.x, giris.y, PLAYER_HITBOX)), `${giris?.x / K},${giris?.y / K}`);
}
{
  const [cizimsiz, ikiz, kaymis] = await uretimler, zon = (tmj, ad) => tmj && zonlar(tmj).find((z) => z.name === ad);
  ok('11.1e Cizim yerinde yoksa uretec durur: dosyayi, cizimi ve listeyi soyler, yazmaz', cizimsiz.kod === 1 && !cizimsiz.tmj && [/yer\/01-magara\.tmj/, /"magara_agzi"/, /IC_KAPILAR/, /çizimi yok/].every((r) => r.test(cizimsiz.cikti)) && !/^\s+at /m.test(cizimsiz.cikti), cizimsiz.cikti);
  ok('11.1f Cizim iki taneyse kapinin yeri belirsizdir: durur, yazmaz', ikiz.kod === 1 && !ikiz.tmj && /"magara_agzi"/.test(ikiz.cikti) && /2 tane/.test(ikiz.cikti), ikiz.cikti);
  const kapi = zon(kaymis.tmj, KAPI), giris = zon(kaymis.tmj, GIRIS);
  ok('11.1g Cizim tasininca kapi ve varis onunla gider', kapi?.x === 151 * K && kapi.y === 15 * K && giris?.x === 151 * K && giris.y === 16.5 * K, kapi ? `${kapi.x / K},${kapi.y / K}` : kaymis.cikti);
}

/* ------------------------------------------------------------------ 11.2 buyuk haritada ne degisti */
{
  // Liste bosken uretilen, kapilar eklenmeden onceki haritadir
  const kapilar = IC_KAPILAR.splice(0), once = bolgeKur(), simdiki = oku(abs(OVA));
  IC_KAPILAR.push(...kapilar);
  const duz = JSON.stringify, zonsuz = (l) => duz(l.name === 'zones' ? { ...l, objects: 0 } : l), ustu = (t) => duz({ ...t, layers: 0, nextobjectid: 0, properties: t.properties.filter((q) => q.name !== 'ozet') });
  const degisen = simdiki.layers.filter((l, i) => duz(l) !== duz(once.layers[i])).map((l) => l.name);
  ok('11.2a Yalniz zones katmani, nextobjectid ve ozet degisir', degisen.join() === 'zones' && ustu(simdiki) === ustu(once) && simdiki.layers.map(zonsuz).join() === once.layers.map(zonsuz).join(), degisen.join() || 'degisen katman yok');
  const eski = zonlar(once), yeni = zonlar(simdiki).slice(eski.length), enBuyuk = Math.max(...once.layers.flatMap((l) => (l.objects ?? []).map((o) => o.id)));
  ok('11.2b Eski zonlar numaralariyla ayni; iki yeni zon ve numaralari en sonda', eski.length > 20 && duz(zonlar(simdiki).slice(0, eski.length)) === duz(eski) && yeni.map((z) => z.name).join() === `${KAPI},${GIRIS}`
    && yeni.every((z, i) => z.id === once.nextobjectid + i && z.id > enBuyuk) && simdiki.nextobjectid === once.nextobjectid + 2, `yeni ${yeni.map((z) => z.id)}; onceki en buyuk ${enBuyuk}`);
}
if (!bagli) bitir(' (magara dunyaya bagli degil, gerisi kosmadi)');

/* ------------------------------------------------------------------ 11.3 gecitler */
{
  eBas(p, KAPI);
  ok('11.3a E ile Magara: kat 1, 33, 98.5, yuzu iceri', sahnesi(p) === kat(1) && yakinMi(p, 33 * K, 98.5 * K) && p.facing === 'up' && p.session.sceneId === KATLAR[0], yeri(p));
  ok('11.3b Iceri giren varis korumasinda', p.korumaUntil > simdi && p.korumaUntil <= simdi + VARIS_KORUMA_MS);
  let n = 0;
  for (simdi += 1000; n < 60 && sahnesi(p) === kat(1); n++) { yolla(p, C2S.INPUT, { seq: n + 1, dt: 50, d: true }); adim(); }
  ok('11.3c Yuruyerek cikis: magara kapisinin onune', sahnesi(p) === ova && yakinMi(p, 149 * K, 15.5 * K, 2) && p.facing === 'down', `${n} adimda ${yeri(p)}`);
  adim(20);
  ok('11.3d Cikan orada kalir', sahnesi(p) === ova, yeri(p));

  eBas(p, KAPI);
  const HALAT = [['asagi', 2, 14.5, 20.4], ['yukari', 1, 16.5, 27.6], ['asagi', 2, 14.5, 20.4], ['asagi', 3, 12.5, 48.4], ['yukari', 2, 117.5, 95.6], ['asagi', 3, 12.5, 48.4]];
  for (const [ad, hedef, x, y] of HALAT) {
    const once = sahnesi(p).id;
    eBas(p, ad);
    ok(`11.3e Halat: ${once} ${ad} -> kat ${hedef}`, sahnesi(p) === kat(hedef) && yakinMi(p, x * K, y * K), yeri(p));
  }
  eBas(p, 'catlak');
  ok('11.3f Catlak: kat 1 de avci konagi, 51, 86', sahnesi(p) === kat(1) && yakinMi(p, 51 * K, 86 * K), yeri(p));
  const geri = kat(1).map.portals.filter((g) => g.to === KATLAR[2] || Math.hypot(g.cx - p.x, g.cy - p.y) < 10 * K);
  ok('11.3g Oradan geri donus yok: kat 3 e gecit de, yakinda baska gecit de yok', !geri.length, geri.map((g) => g.name).join());
  const once = yeri(p);
  for (const g of [...kat(1).map.portals, ...kat(3).map.portals]) { simdi += 1000; yolla(p, C2S.USE_PORTAL, { id: g.id }); }
  adim();
  ok('11.3h Istemci uzaktaki gecidi istese de yerinde kalir', yeri(p) === once, yeri(p));
}

/* --- bayilma ve tomar --- */
for (const n of [1, 2, 3]) {
  const s = kat(n), v = s.map.entries[0], durak = allStops(w).find((d) => d.station.label === 'Dağ Yolu Durağı').station;
  gotur(p, s, v.x, v.y);
  p.giden.length = 0; p.hp = 0; sessiz(() => s._playerDown(p)); adim();
  const yazi = p.giden.filter((m) => m.t === S2C.TOAST && m.kind === 'down').map((m) => m.text).join();
  ok(`11.3i Kat ${n} de bayilan Dağ Yolu Durağı nda uyanir`, sahnesi(p) === ova && yakinMi(p, durak.x, durak.y + K, 2) && yazi === 'Bayıldın. Kendine geldiğin yer: Dağ Yolu Durağı.', `${yeri(p)}; ${yazi}`);
  gotur(p, s, v.x, v.y);
  p.inventory.add('scroll_recall', 1);
  const tomar = () => p.inventory.slots.findIndex((q) => q?.item === 'scroll_recall');
  yolla(p, C2S.USE_ITEM, { slot: tomar() }); adim();
  ok(`11.3j Kat ${n} de tomar meydana goturur ve harcanir`, sahnesi(p) === ova && yakinMi(p, meydan.x, meydan.y, 2) && tomar() < 0, yeri(p));
}

/* --- cikip yeniden giren --- */
{
  // Varis noktalarindan uzak, yurunur bir kare: kayitli yerin "duzeltilmedigi" gorulsun
  const s = kat(2), bos = (x, y) => !s.map.rectBlocked(...footRect(x, y, PLAYER_HITBOX)) && s.map.entries.every((e) => Math.hypot(e.x - x, e.y - y) > 15 * K);
  const kare = Array.from({ length: s.map.width * s.map.height }, (_, i) => [(i % s.map.width + 0.5) * K, (Math.floor(i / s.map.width) + 0.8) * K]).find(([x, y]) => y > 50 * K && bos(x, y));
  let q = await gir('Yatili');
  gotur(q, s, ...kare);
  const [x, y] = [q.x, q.y]; q.kapat();
  const silindi = !sahnesi(q);
  q = await gir('Yatili');
  const selam = q.giden.find((m) => m.t === S2C.WELCOME)?.scene;
  ok('11.3k Kat 2 de cikip giren ayni katta, biraktigi yerde', silindi && sahnesi(q) === s && yakinMi(q, x, y), yeri(q));
  ok('11.3l Istemciye katin adi, rengi ve isigi gider', selam?.id === KATLAR[1] && selam.name === 'Kayıp Sığınak' && selam.tint?.join() === '6,7,12' && selam.light === 0.06 && selam.indoor === true, JSON.stringify([selam?.id, selam?.name, selam?.tint, selam?.light]));
  ok('11.3m Yeniden giren varis korumasinda', q.korumaUntil > simdi); q.kapat();
  // Ovada kaydedilen, yeni kapinin dibinde bile yerinden oynamaz
  for (const [ad, a, b] of [['Kapida', 149 * K, 15.5 * K], ['Magaraonu', 149 * K, 19 * K], ['Kasabali', meydan.x + 20, meydan.y]]) {
    let o = await gir(ad); koy(o, a, b); o.kapat(); o = await gir(ad);
    ok(`11.3n Ovada kaydedilen yerinde: ${ad}`, sahnesi(o) === ova && yakinMi(o, a, b), yeri(o)); o.kapat();
  }
}

/* ------------------------------------------------------------------ 11.4 gunduz de karanlik */
{
  ok('11.4a Sinama gunduz kosar', [ova, ...[1, 2, 3].map(kat)].every((s) => s.phaseId() === 'day'), [ova, kat(1)].map((s) => s.phaseId()).join());
  const cezali = () => p.inDark && p.effects.some((e) => e.id === content.nightPenalty.effect);
  // Isigin ulasmadigi varislar: mum ve kristal yalniz yol gosterir, mesalesiz inen cezalidir (tasarim 7.1)
  for (const [n, varis] of [[1, 'alttan'], [2, 'ustten'], [3, 'ustten']]) {
    const v = kat(n).map.findEntry(varis);
    gotur(p, kat(n), v.x, v.y); simdi += 1000; adim(2);
    const isiksiz = cezali();
    p.inventory.add('torch', 1);
    yolla(p, C2S.EQUIP, { slot: p.inventory.slots.findIndex((q) => q?.item === 'torch') });
    simdi += 1000; adim(2);
    ok(`11.4b Kat ${n}: gunduz mesalesiz inen cezali, mesaleyle degil`, isiksiz && kat(n).lightRadiusOf(p) > 0 && !p.inDark && !cezali(), `isiksiz ${isiksiz}, mesale ${kat(n).lightRadiusOf(p)} px, cezali ${cezali()}`);
    delete p.inventory.equip.offhand;
  }
  for (const n of [1, 2, 3]) {
    const s = kat(n), haritada = (tur) => s.map.spawns.filter((o) => o.kind === tur).length, canli = (tur) => [...s.entities.values()].filter((e) => e.def?.id === tur).length;
    ok(`11.4c Kat ${n}: ay mantari gunduz de var`, haritada('glowcap') > 0 && canli('glowcap') === haritada('glowcap'), `${canli('glowcap')}`);
    ok(`11.4d Kat ${n}: iskeletler gunduz de var`, canli('mob_skeleton') === [0, 5, 4][n - 1] && s.nightSpawns.every((r) => s.entities.has(r.id)), `${canli('mob_skeleton')}`);
    // Gunduz 40 px'ten once fark etmeyen sakin balcik burada 96 px'ten saldirir
    const balcik = [...s.entities.values()].find((e) => e.def?.id === 'mob_slime'), aci = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8);
    const yer = aci.map((a) => ({ x: balcik.x + 64 * Math.cos(a), y: balcik.y + 64 * Math.sin(a) })).find((q) => !s.map.rectBlocked(...footRect(q.x, q.y, PLAYER_HITBOX)) && s.goruyor(balcik, q));
    gotur(p, s, yer.x, yer.y); p.korumaUntil = 0; p.hp = p.maxHp;
    let saldirdi = false;
    for (let i = 0; i < 40 && !saldirdi; i++) { adim(); saldirdi = balcik.ai === 'chase' && balcik.targetId === p.id; }
    ok(`11.4e Kat ${n}: balcik gunduz de saldirgan`, saldirdi, `${balcik.ai}`);
  }
}

/* ------------------------------------------------------------------ 11.5 M haritasi */
{
  const { icons, sheet } = Data.mapIcons = oku(abs('data/mapicons.json'));
  Object.assign(Data, { scenes: Object.fromEntries(oku(abs('data/scenes.json')).scenes.map((s) => [s.id, s])), worldMap: oku(abs('data/worldmap.json')) });
  globalThis.devicePixelRatio = 1;
  globalThis.Image = class { set src(v) { this.ad = v; queueMicrotask(() => this.onload()); } };
  await loadImages([PATHS.mapIcons(sheet)]);

  const cizim = arayuzSayfalari()['assets/sprites/ui/map_icons.png'], png = decodePNG(fs.readFileSync(abs('assets/sprites/ui/map_icons.png')));
  ok('11.5a `cave` 17. hucre; sayfa uretecin ciktisiyla ayni', icons.cave === 16 && Object.keys(icons).length === 17 && png.width === 17 * 16 && Buffer.compare(Buffer.from(png.rgba), Buffer.from(cizim.rgba)) === 0, `${png.width}x${png.height}`);

  /** Bolge haritasini gercek panel koduyla cizer: { simgeler: [{ no, x, y }], etiketler, ortulu(x, y) } */
  const ciz = (s, oyuncu) => {
    const f = fogInfo(s, oyuncu).fog, OLCEK = 4, simgeler = [], sis = [];
    const g = {
      drawImage: (im, sx, sy, sw, sh, dx, dy, dw) => { if (sw === 16) { simgeler.push({ no: sx / 16, x: dx + dw / 2, y: dy + dw / 2 }); sis.length = 0; } },
      fillRect: (x, y, gen, yuk) => sis.push([x, y, gen, yuk]), beginPath() {}, arc() {}, fill() {}, stroke() {}, strokeRect() {},
    };
    const panel = Object.assign(Object.create(Panels.prototype), {
      world: { map: s.map, sceneId: s.id, entities: new Map(), plots: [], fog: { w: f.w, h: f.h, cells: new Set(decodeFog(f.cells, f.w * f.h)), hucre: sisOlcusu(s.def).hucre } },
      local: { renderX: () => oyuncu.x, renderY: () => oyuncu.y }, _regionBitmap: () => ({}), _haritaGorunumu: () => ({ k: OLCEK, ox: 0, oy: 0 }),
    });
    panel._drawRegionMap(g, { width: s.map.width * OLCEK, height: s.map.height * OLCEK }, { classList: { add() {} } });
    const nokta = (x, y) => [x / K * OLCEK, y / K * OLCEK];
    return {
      simge: (gecit) => { const [a, b] = nokta(gecit.x, gecit.y); return simgeler.find((q) => Math.hypot(q.x - a, q.y - b) < 1)?.no; },
      ortulu: (gecit) => { const [a, b] = nokta(gecit.x, gecit.y); return sis.some(([x, y, gen, yuk]) => gen && yuk && a >= x && a < x + gen && b >= y && b < y + yuk); },
      etiketler: panel._mapMarks.map((m) => m.ad), bolge: panel._worldRegionId(), hucre: panel.world.fog,
    };
  };
  const q = await gir('Haritaci'), kapi = ova.map.portals.find((g) => g.name === KAPI);
  adim(20);
  const once = ciz(ova, q);
  ok('11.5b Kesfedilmeden magaranin simgesi sisin altinda, adi cikmaz', q.explored.size > 0 && once.simge(kapi) === icons.cave && once.ortulu(kapi) && !once.etiketler.includes('Mağara') && once.etiketler.includes('Demirci'), once.etiketler.join());
  koy(q, 149 * K, 19 * K); adim(20);
  const sonra = ciz(ova, q);
  ok('11.5c Kesfedilince `cave` simgesi ve "Mağara" adi gorunur', sonra.simge(kapi) === icons.cave && !sonra.ortulu(kapi) && sonra.etiketler.includes('Mağara'), sonra.etiketler.join());

  for (const n of [1, 2, 3]) {
    const s = kat(n), v = s.map.entries[0];
    gotur(q, s, v.x, v.y);
    const bosta = q.explored.size; adim(20);
    const k = ciz(s, q), { w: en, h: boy, hucre, cells } = k.hucre;
    ok(`11.5d Kat ${n}: kendi sisi, 4 karoluk hucre, gezilen yer acilir`, bosta === 0 && hucre === 4 && en === Math.ceil(s.map.width / 4) && boy === Math.ceil(s.map.height / 4) && cells.size > 0 && cells.size < 40, `${en} x ${boy}, ${cells.size} hucre`);
    ok(`11.5e Kat ${n}: dunya haritasi Meadowbrook u isaretler; her gecidin simgesi var`, k.bolge === 'meadowbrook' && s.map.portals.every((g) => k.simge(g) === (g.to === ova.id ? icons.gate : icons.cave)), `${k.bolge}`);
  }
  gotur(q, ova, 149 * K, 19 * K);
  ok('11.5f Disari cikinca ovanin sisi geri gelir', !ciz(ova, q).ortulu(kapi)); q.kapat();
}

/* ------------------------------------------------------------------ 11.6, 11.7 */
{
  const turler = new Set([...w.scenes.values()].flatMap((s) => s.map.spawns.map((o) => o.kind))), acilan = ['mob_bat', 'mob_spider', 'mob_bear', 'ore_crystal', 'cave_mushroom', 'fish_spot_cave'];
  ok('11.6 kapaliOzellikler yalniz bataklik balikcisi; acilan alti tur haritalarda', JSON.stringify(oku(abs('data/scenes.json')).kapaliOzellikler) === '["fish_spot_swamp"]' && acilan.every((t) => turler.has(t)), acilan.filter((t) => !turler.has(t)).join());
}
{
  const avci = [...ova.entities.values()].find((e) => e.def?.id === 'npc_hunter'), sonDugum = () => p.giden.filter((m) => m.t === S2C.DIALOG).at(-1)?.node;
  gotur(p, ova, avci.x, avci.y + 18); simdi += 1000;
  yolla(p, C2S.INTERACT, { targetId: avci.id });
  const kok = sonDugum(), sira = kok?.options.findIndex((o) => o.text === 'Kuzeydeki mağarayı bilir misin?');
  yolla(p, C2S.DIALOG, { npcId: avci.id, option: sira });
  const dugum = sonDugum();
  ok('11.7a Avci magaranin yolunu tarif eder', sira >= 0 && dugum?.text === "Bilirim. Dağ Yolu Durağı'ndan batıya yürü, kayalığın ağzını görürsün. İçerisi hep karanlıktır, meşalesiz girme. En dipte yaşlı bir ayı yatar; yanına yalnız gitme.", dugum?.text);
  yolla(p, C2S.DIALOG, { npcId: avci.id, option: 0 });
  ok('11.7b "Aklımda tutarım." konusmayi bitirir; veda secenegi kokun sonunda kalir', dugum?.options.map((o) => o.text).join() === 'Aklımda tutarım.' && sonDugum() === null && kok.options.at(-1).text === 'Avın bol olsun.', kok?.options.map((o) => o.text).join(' | '));
}
bitir();
