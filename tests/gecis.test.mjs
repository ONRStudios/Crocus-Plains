/**
 * BUYUK HARITAYA GECIS - server/db/gecis.js, server/db/yedek.js, server/net/port.js. Sunucu gerekmez;
 * 2.9, 2.13 ve 2.15 kendi sunucusunu bos bir portta, gecici veritabaniyla acar.
 *
 *   2.1  kayma, iki haritanin ayni adli kapilarindan hesaplananla ayni
 *   2.2  eski kasabada yurunen her karo kayinca da yurunur; baslangic baslangica duser
 *   2.3  konum: kasaba kayar, daha eski haritanin kaydi baslangica, yeni koordinat yerinde; updated_at degismez
 *   2.4  dukkandaki ve kapali sahnedeki karakter yerinde; dukkandan cikan buyuk haritada o dukkanin onunde
 *   2.5  sis: eski boydaki maske kayar; yeni boydaki, bozuk ve baska sahnedeki maske degismez
 *   2.6  ikinci acilis hicbir sey degistirmez; yeni yerdeki tezgah; eski surume donup gelen karisik kayit; yarida kalan acilis
 *   2.7  not yazilir; parsel, yapi, bina ve ekonomi kayitlari ayni kalir
 *   2.8  kirasi suren tezgah ve bina, icindeki sandik ayni sahipte
 *   2.9  port doluysa sunucu cikar, veritabani dosyasi ayni kalir
 *   2.10 yedek acilir ve eski yerleri tasir; yedek alinamazsa ya da tasima yarida hata verirse satirlar ayni
 *   2.11 bos kayit; tezgahi hic olmayan eski kayit; tezgahi 128x128 haritada kalmis kayit
 *   2.12 ilk giris mesaji
 *   2.13 uctan uca: gercek sunucu, gercek giris; mesaj bir kez, ikinci acilista is yok
 *   2.14 ayni karakter ikinci baglantiyla girerse ilkinin son hali yuklenir: akce, yer, sis, mesaj
 *   2.15 veritabanini baska bir baglanti ya da surec kullaniyorsa tasima baslamaz; o kapaninca tasinir
 */
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';

import { TiledMap } from '../shared/tiledMap.js';
import { footRect } from '../shared/movement.js';
import { PLAYER_HITBOX, PROTOCOL_VERSION } from '../shared/constants.js';
import { decodeFog, encodeFog } from '../shared/fog.js';
import { C2S, S2C } from '../shared/protocol.js';
import { readTilesetDefs } from '../server/game/tilesetDefs.js';
import { Content } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { Player, PlotObject } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { Session } from '../server/net/session.js';
import { girisYeri } from '../server/game/girisYeri.js';
import { checkWalkPortals } from '../server/game/portals.js';
import { enterScene, tickExplore } from '../server/game/explore.js';
import { validatePlots, loadPlots, readMapPlots } from '../server/game/plots.js';
import { loadBuilds } from '../server/game/build.js';
import { validateStalls, loadStalls, readMapStalls, requestRent } from '../server/game/market.js';
import { validateBuildings, loadRentals, readMapBuildings } from '../server/game/rentals.js';
import { openDatabase, closeDatabase, getDb, tx } from '../server/db/database.js';
import {
  findOrCreatePlayer, createCharacter, saveExplored, loadExplored, getWorldState, logTransaction, insertPlotObject, insertListing,
  listingsOfStall, syncPlotDefs, syncStallDefs, syncBuildingDefs, plotByKey, setPlotOwner, stallsOfScene, buildingsOfScene, rentStall, rentBuilding,
} from '../server/db/repositories.js';
import { KAYMA, ESKI, buyukHaritayaGec, gecisMesajlari } from '../server/db/gecis.js';
import { yedekAl } from '../server/db/yedek.js';
import { portuDene } from '../server/net/port.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MB = 'meadowbrook', NOT = 'gecis:buyuk-meadowbrook', GUN = 86400000;
const MESAJ = 'Meadowbrook büyüdü! Haritaya bakmak için M tuşuna bas.';

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};
const dene = (is) => { try { is(); return null; } catch (e) { return e; } };
/** Acilis gunlugu test ciktisini bogmasin. */
const sessiz = (is) => { const { log, warn } = console; console.log = console.warn = () => {}; try { return is(); } finally { Object.assign(console, { log, warn }); } };

console.log('=== BUYUK HARITAYA GECIS ===\n');

/* Haritalar bir kez yuklenir, butun denemeler ayni dunyayi paylasir. */
const content = new Content(ROOT);
const dunya = sessiz(() => new World(content, ROOT, {}).load());
const buyuk = dunya.scenes.get(MB);
const kucuk = (() => {
  const rel = 'assets/maps/meadowbrook.tmj', abs = path.join(ROOT, rel), json = JSON.parse(fs.readFileSync(abs, 'utf8'));
  return new TiledMap(json, rel, { tilesetDefs: readTilesetDefs(json, abs) });
})();

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-gecis-'));
const yedekler = (dosya) => fs.readdirSync(path.dirname(dosya)).filter((f) => f.startsWith(path.basename(dosya)) && f.endsWith('.bak'));

/** Tezgah yerlerini eski surumun acilisi gibi yazar (yeni veritabaninda da, eski surume donuste de). */
const eskiTezgahlar = () => syncStallDefs(MB, readMapStalls(kucuk));
/** Eski surumun yazdigi veritabani: tezgah, bina ve ic mekan parselleri kucuk haritadan. */
function eskiKur(ad, { tezgah = true } = {}) {
  const dosya = path.join(gecici, ad, 'oyun.sqlite');
  sessiz(() => openDatabase(dosya, ROOT));
  if (tezgah) eskiTezgahlar();
  syncBuildingDefs(MB, readMapBuildings(kucuk));
  for (const s of dunya.scenes.values()) if (s.id !== MB) syncPlotDefs(s.id, readMapPlots(s.map));
  return dosya;
}
const kapat = () => sessiz(closeDatabase);
/** Karakter satiri; `at` son kayit zamani. Kimligi doner. */
function karakter(ad, sceneId, x, y, at = 1000) {
  const { id } = createCharacter({ playerId: findOrCreatePlayer({ provider: 'dev', uid: ad.toLowerCase() }).id, name: ad, sceneId, x, y, appearance: {} });
  getDb().prepare('UPDATE characters SET updated_at = ? WHERE id = ?').run(at, id);
  return id;
}
const satir = (id) => getDb().prepare('SELECT * FROM characters WHERE id = ?').get(id);
const yer = (id) => { const r = satir(id); return `${r.scene_id} ${r.x},${r.y}`; };
const dokum = (...tablolar) => {
  const db = getDb(), hepsi = tablolar.length ? tablolar : db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
  return JSON.stringify(hepsi.map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()]));
};
const gec = (dosya, ek = {}) => buyukHaritayaGec({ dosya, world: dunya, content, simdi: 5000, ...ek });
/** server/index.js'in gecisten sonraki adimlari. */
const acilis = () => sessiz(() => { validatePlots(dunya); loadPlots(dunya); loadBuilds(dunya); validateStalls(dunya); loadStalls(dunya); validateBuildings(dunya); loadRentals(dunya); });

/* ------------------------------------------------------------------ 2.1, 2.2: iki harita */
{
  const kapilar = (m) => new Map(m.zones.filter((z) => z.name.startsWith('door_')).map((z) => [z.name, z])), e = kapilar(kucuk), y = kapilar(buyuk.map);
  const farklar = new Set([...e].map(([ad, z]) => (y.has(ad) ? `${(y.get(ad).x - z.x) / 16},${(y.get(ad).y - z.y) / 16}` : `${ad} yok`)));
  ok('2.1 kayma, iki haritanin on kapisindan hesaplananla ayni', e.size === 10 && y.size === 10 && [...farklar].join('|') === `${KAYMA.x},${KAYMA.y}`, [...farklar].join(' | '));
  ok('2.1 eski kasabanin olculeri', ESKI.en === kucuk.width && ESKI.boy === kucuk.height && ESKI.sisHucre === 4, JSON.stringify(ESKI));
}
{
  const bos = (m, tx, ty) => m.inBounds(tx, ty) && !m.rectBlocked(...footRect(tx * 16 + 8, ty * 16 + 12, PLAYER_HITBOX));
  const { x, y } = kucuk.findZone('player_start'), kuyruk = [[Math.floor(x / 16), Math.floor(y / 16)]], gorulen = new Set([kuyruk[0].join()]), kapali = [];
  for (let i = 0; i < kuyruk.length; i++) {
    const [tx, ty] = kuyruk[i];
    if (!bos(buyuk.map, tx + KAYMA.x, ty + KAYMA.y)) kapali.push(`${tx},${ty}`);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = [tx + a, ty + b];
      if (!gorulen.has(k.join()) && bos(kucuk, ...k)) { gorulen.add(k.join()); kuyruk.push(k); }
    }
  }
  ok('2.2 eski kasabada yurunen her karo kayinca da yurunur', kuyruk.length === 2599 && !kapali.length, `${kuyruk.length} karo, kapali: ${kapali.slice(0, 5).join(' ') || 'yok'}`);
  ok('2.2 baslangic baslangica duser', x + KAYMA.x * 16 === buyuk.startPoint.x && y + KAYMA.y * 16 === buyuk.startPoint.y, `${buyuk.startPoint.x},${buyuk.startPoint.y}`);
}

try {
  /* ---------------------------------------------------------------- 2.3 - 2.8, 2.10: dolu bir eski kayit */
  {
    const dosya = eskiKur('dolu'), db = getDb(), simdi = Date.now();
    const k = {
      kasaba: karakter('Kasaba', MB, 488, 376), kose: karakter('Kose', MB, 100, 100), dahaEski: karakter('Dahaeski', MB, 1500, 1900),
      kenarIc: karakter('Kenaric', MB, 1023.5, 767.5), kenarDis: karakter('Kenardis', MB, 1024, 100), alt: karakter('Alt', MB, 100, 768), son: karakter('Son', MB, 2047.5, 2047.5),
      yeni: karakter('Yeni', MB, 9300, 2200), yeniKenar: karakter('Yenikenar', MB, 2048, 100), eksi: karakter('Eksi', MB, -4000, 100),
      dukkan: karakter('Dukkan', 'indoor_smithy', ...Object.values(dunya.scenes.get('indoor_smithy').startPoint)), orman: karakter('Orman', 'darkwood', 300, 300),
    };
    const bozukYer = karakter('Bozukyer', MB, 1, 1);
    db.prepare("UPDATE characters SET x = 'abc' WHERE id = ?").run(bozukYer);      // sayi olmayan deger

    /* sis */
    const eskiMaske = encodeFog([0, 5 * 16 + 7], 192), yeniMaske = encodeFog([3, 8000], 8064), bozukMaske = '!'.repeat(32);
    saveExplored(k.kasaba, MB, eskiMaske); saveExplored(k.yeni, MB, yeniMaske); saveExplored(k.kose, MB, bozukMaske); saveExplored(k.dukkan, 'indoor_smithy', eskiMaske);

    /* suren kiralar: tezgah ve mali, bina ve icindeki sandik; ekonomi kaydi */
    const tezgah = stallsOfScene(MB)[0], bina = buildingsOfScene(MB)[0], zemin = readMapBuildings(kucuk).find((b) => b.key === bina.building_key).plotKey;
    rentStall(tezgah.id, k.kasaba, simdi + GUN); insertListing({ stallId: tezgah.id, itemId: 'stone', qty: 7, unitPrice: 3 });
    rentBuilding(bina.id, k.kose, simdi + 3 * GUN); setPlotOwner(bina.indoor_scene, zemin, k.kose);
    const sandik = insertPlotObject({ plotId: plotByKey(bina.indoor_scene, zemin).id, objectId: 'chest_wood', x: 100, y: 100, state: { items: [{ item: 'bread', qty: 4 }] } });
    logTransaction({ kind: 'grant', characterId: k.kasaba, coins: 5 });

    const once = Object.fromEntries(Object.entries({ ...k, bozukYer }).map(([ad, id]) => [ad, { yer: yer(id), at: satir(id).updated_at }]));
    const dokunulmaz = ['players', 'plots', 'plot_objects', 'buildings', 'market_stalls', 'market_listings', 'transactions'], onceki = dokum(...dokunulmaz), hepsi = dokum();
    const sonuc = gec(dosya, { simdi });

    /* 2.3 */
    ok('2.3 kasabadaki karakterler kayar', yer(k.kasaba) === `${MB} 9224,2168` && yer(k.kose) === `${MB} 8836,1892` && yer(k.kenarIc) === `${MB} 9759.5,2559.5`, `${yer(k.kasaba)} | ${yer(k.kose)} | ${yer(k.kenarIc)}`);
    ok('2.3 daha eski haritanin kayitlari ve harita disi baslangica', ['dahaEski', 'kenarDis', 'alt', 'son', 'eksi'].every((ad) => yer(k[ad]) === `${MB} 9224,2168`), ['dahaEski', 'kenarDis', 'alt', 'son', 'eksi'].map((ad) => yer(k[ad])).join(' | '));
    ok('2.3 yeni koordinatlar ve sayi olmayan deger yerinde', ['yeni', 'yeniKenar', 'bozukYer'].every((ad) => yer({ ...k, bozukYer }[ad]) === once[ad].yer), `${yer(k.yeni)} | ${yer(k.yeniKenar)} | ${yer(bozukYer)}`);
    ok('2.3 updated_at hic degismez', Object.entries({ ...k, bozukYer }).every(([ad, id]) => satir(id).updated_at === once[ad].at));
    ok('2.3 sonuc sayilari dogru', sonuc?.konum === 3 && sonuc.baslangic === 5 && sonuc.sis === 1 && sonuc.yedek === path.join(path.dirname(dosya), yedekler(dosya)[0] ?? '-'), JSON.stringify(sonuc));

    /* 2.4 */
    ok('2.4 dukkandaki ve kapali sahnedeki satir degismez', yer(k.dukkan) === once.dukkan.yer && yer(k.orman) === once.orman.yer, `${yer(k.dukkan)} | ${yer(k.orman)}`);
    {
      const s = satir(k.dukkan), g = girisYeri(dunya, s);
      const p = new Player({ session: { send() {}, sendRaw() {} }, character: { ...s, x: g.x, y: g.y }, inventory: new Inventory(content), skills: new Skills(content), appearance: {} });
      g.scene.addPlayer(p); enterScene(p, g.scene);
      const iceride = g.scene.id === 'indoor_smithy' && !g.duzeltildi, cikis = g.scene.map.walkPortals.find((q) => q.to === MB), varis = buyuk.map.findEntry('from_indoor_smithy');
      p.x = cikis.cx; p.y = cikis.cy;
      sessiz(() => { checkWalkPortals(g.scene, p, Date.now()); dunya._drainTravel(); });
      ok('2.4 dukkanda uyanir, kapidan cikinca buyuk haritada o dukkanin onunde', iceride && buyuk.players.has(p.id) && Math.hypot(p.x - varis.x, p.y - varis.y) < 16, `${g.scene.id} -> ${Math.round(p.x)},${Math.round(p.y)}; kapi onu ${varis.x},${varis.y}`);
      buyuk.removePlayer(p);
    }

    /* 2.5 */
    {
      const yeni = loadExplored(k.kasaba, MB), hucre = (tx, ty) => Math.floor(ty / 8) * 96 + Math.floor(tx / 8);
      ok('2.5 eski maskenin acik hucreleri kayar, baskasi acilmaz', yeni.length === 1344 && [...decodeFog(yeni, 8064)].join() === [hucre(2 + 546, 2 + 112), hucre(30 + 546, 22 + 112)].join(), [...decodeFog(yeni, 8064)].join());
      ok('2.5 yeni boydaki, bozuk ve baska sahnedeki maske degismez', yeniMaske.length === 1344 && loadExplored(k.yeni, MB) === yeniMaske && loadExplored(k.kose, MB) === bozukMaske && loadExplored(k.dukkan, 'indoor_smithy') === eskiMaske);
    }

    /* 2.7 */
    ok('2.7 not yazilir, ani gecis ani', JSON.stringify(getWorldState(NOT)) === JSON.stringify({ at: simdi }), JSON.stringify(getWorldState(NOT)));
    // Kapidan cikis (2.4) bu tablolara yazmaz: fark yalniz gecisten gelebilir
    ok('2.7 parsel, yapi, bina, tezgah ve ekonomi kayitlari ayni', dokum(...dokunulmaz) === onceki);

    /* 2.10: yedek */
    {
      const ad = yedekler(dosya)[0], y = new DatabaseSync(path.join(path.dirname(dosya), ad), { readOnly: true });
      const satirlar = Object.entries({ ...k, bozukYer }).map(([a, id]) => { const r = y.prepare('SELECT * FROM characters WHERE id = ?').get(id); return `${r.scene_id} ${r.x},${r.y}` === once[a].yer; });
      ok('2.10 yedek acilir: eski yerler, eski sis, not yok (WAL icindekiler dahil)', yedekler(dosya).length === 1 && satirlar.every(Boolean) && y.prepare('PRAGMA integrity_check').get().integrity_check === 'ok'
        && y.prepare('SELECT cells FROM map_explored WHERE character_id = ? AND scene_id = ?').get(k.kasaba, MB).cells === eskiMaske && !y.prepare('SELECT 1 FROM world_state WHERE key = ?').get(NOT), ad);
      ok('2.10 yedegin adi', /^oyun\.sqlite\.gecis-\d{4}(-\d\d){5}\.bak$/.test(ad), ad);
      y.close();
    }

    /* 2.6: tezgahlar tazelenmeden kapanan acilis, sonra tam acilis, sonra bir daha */
    {
      const a = dokum('characters', 'map_explored'), yarim = gec(dosya, { simdi });
      ok('2.6 tasimadan hemen sonra kapanan acilis: tekrar kosunca hicbir sey ikinci kez kaymaz, yeni yedek yok', JSON.stringify(yarim) === JSON.stringify({ konum: 0, baslangic: 0, sis: 0, yedek: null }) && dokum('characters', 'map_explored') === a && yedekler(dosya).length === 1, JSON.stringify(yarim));
    }
    const hata = dene(acilis);
    /* 2.8 */
    {
      const t = buyuk.stalls?.find((s) => s.key === tezgah.stall_key), b = buyuk.rentals?.find((s) => s.key === bina.building_key), ic = dunya.scenes.get(bina.indoor_scene), e = [...ic.entities.values()].find((n) => n instanceof PlotObject && n.rowId === sandik);
      ok('2.8 kiralik tezgah yeni yerinde, kiracisi ve mali ayni', !hata && t?.ownerId === k.kasaba && t.expiresAt === simdi + GUN && t.x > 8736 && listingsOfStall(tezgah.id).map((m) => `${m.item_id} ${m.qty}`).join() === 'stone 7', hata?.message ?? `${t?.key} ${t?.ownerName}`);
      ok('2.8 kiralik bina ve icindeki sandik ayni sahipte, icindekiler duruyor', b?.ownerId === k.kose && b.paidUntil === simdi + 3 * GUN && e?.ownerId === k.kose && JSON.stringify(e.state) === '{"items":[{"item":"bread","qty":4}]}', `${b?.key} ${b?.ownerName}, sandik ${JSON.stringify(e?.state)}`);
    }
    /* 2.6 */
    {
      const a = dokum(), ikinci = gec(dosya, { simdi: simdi + 1 });
      ok('2.6 ikinci acilis: is yok, veritabani ayni, yeni yedek yok', ikinci === null && dokum() === a && a !== hepsi && yedekler(dosya).length === 1, JSON.stringify(ikinci));
      // Haritadan kalkmis bir tezgahin satiri silinmez (syncStallDefs), eski yerinde kalir: her acilista is baslatmasin
      db.prepare("INSERT INTO market_stalls (scene_id, stall_key, tile_x, tile_y, created_at) VALUES (?, 'pazar_99', 10, 10, 0)").run(MB);
      const kosede = karakter('Kosede', MB, 500, 400);
      ok('2.6 haritadan kalkmis tezgah isi yeniden baslatmaz', gec(dosya) === null && yer(kosede) === `${MB} 500,400`, yer(kosede));
      // Eski surume donulmus: tezgahlar eski yerine yazilir, bir kisi oynar
      eskiTezgahlar();
      const karisik = karakter('Karisik', MB, 500, 400);
      const uc = gec(dosya, { simdi: simdi + 2, dosya: path.join(path.dirname(dosya), 'ikinci.sqlite') });
      ok('2.6 eski surume donup gelen kayit: eski yerler tasinir, yeni yerler kalir', uc?.konum === 2 && yer(karisik) === `${MB} 9236,2192` && yer(k.yeni) === once.yeni.yer && yer(k.kasaba) === `${MB} 9224,2168` && !!uc.yedek && getWorldState(NOT).at === simdi + 2, JSON.stringify(uc));
    }
    kapat();
  }

  /* ---------------------------------------------------------------- 2.6: hep yeni haritada oynanmis kayit; harita buyuk degilse */
  {
    const dosya = eskiKur('yeni', { tezgah: false });
    syncStallDefs(MB, readMapStalls(buyuk.map)); karakter('Yeni', MB, 500, 400); saveExplored(1, MB, encodeFog([1], 192));
    const a = dokum();
    ok('2.6 tezgahi yeni yerde olan kayda dokunulmaz', gec(dosya) === null && dokum() === a && !yedekler(dosya).length);
    eskiTezgahlar();
    const b = dokum();
    ok('2.6 yuklu harita buyuk degilse hicbir sey yapilmaz', gec(dosya, { world: { scenes: new Map([[MB, { id: MB, map: kucuk, startPoint: { x: 488, y: 376 } }]]) } }) === null && dokum() === b && !yedekler(dosya).length);
    kapat();
  }

  /* ---------------------------------------------------------------- 2.10: hata durumlari */
  {
    const dosya = eskiKur('hata'), db = getDb();
    for (let i = 0; i < 12; i++) saveExplored(karakter(`Hata${i}`, MB, 400 + i, 300), MB, encodeFog([i], 192));
    const a = dokum(), engel = path.join(gecici, 'engel');
    fs.writeFileSync(engel, 'klasor degil');
    const e1 = dene(() => gec(path.join(engel, 'oyun.sqlite')));
    ok('2.10 yedek alinamazsa hata firlar, hicbir satir degismez', /^Yedek alınamadı: /.test(e1?.message) && dokum() === a, e1?.message);

    /* Yedekten sonra, tasimanin ortasinda. ROLLBACK: SQLite islemi kendisi geri alir (disk dolunca da boyle). */
    for (const tur of ['ABORT', 'ROLLBACK']) {
      db.exec(`CREATE TRIGGER engel BEFORE INSERT ON world_state BEGIN SELECT RAISE(${tur}, 'engel var'); END`);
      const hedef = path.join(gecici, `hata-${tur}`, 'oyun.sqlite'); fs.mkdirSync(path.dirname(hedef));
      const e = dene(() => gec(hedef));
      ok(`2.10 tasima ortasinda hata (${tur}): satirlar eski, asil hata ve yedegin adi gelir`, e?.message === 'engel var' && dokum() === a && path.basename(e.yedek ?? '') === yedekler(hedef)[0], e?.message);
      db.exec('DROP TRIGGER engel');
      ok(`2.10 hatadan sonra veritabani acik islemde kalmaz (${tur})`, !dene(() => { db.exec('BEGIN'); db.exec('ROLLBACK'); }));
    }
    const sinir = db.prepare('PRAGMA max_page_count').get().max_page_count;
    db.exec(`PRAGMA max_page_count = ${db.prepare('PRAGMA page_count').get().page_count}`);
    const e2 = dene(() => gec(dosya));
    ok('2.10 disk dolu: satirlar eski, ileti asil sebebi soyler', /full/.test(e2?.message) && dokum() === a, e2?.message);
    db.exec(`PRAGMA max_page_count = ${sinir}`);
    for (const f of yedekler(dosya)) fs.rmSync(path.join(path.dirname(dosya), f));
    const r = gec(dosya);
    ok('2.10 engel kalkinca ayni kayit tasinir', r?.konum === 12 && r.sis === 12, JSON.stringify(r));

    /* Ayni adda dosya varsa uzerine yazilmaz */
    const damga = (ms) => new Date(ms).toISOString().slice(0, 19).replace(/[:T]/g, '-'), t0 = Date.now(), adlar = Array.from({ length: 10 }, (_, i) => `${dosya}.dolu-${damga(t0 + i * 1000)}.bak`);
    for (const f of adlar) fs.writeFileSync(f, 'onceki yedek');
    const e3 = dene(() => yedekAl(db, dosya, 'dolu'));
    ok('2.10 var olan yedegin uzerine yazilmaz', /zaten var/.test(e3?.message) && adlar.every((f) => fs.readFileSync(f, 'utf8') === 'onceki yedek'), e3?.message);
    // Araya giren baska bir yedek: ikinci VACUUM INTO'yu SQLite kendisi reddeder
    const araya = { prepare: (sql) => ({ run: (hedef) => { db.prepare(sql).run(hedef); db.prepare(sql).run(hedef); } }) }, e5 = dene(() => yedekAl(araya, dosya, 'araya'));
    const kalan = yedekler(dosya).filter((f) => f.includes('.araya-'));
    ok('2.10 SQLite "zaten var" diye reddederse o dosya silinmez', /^Yedek alınamadı: .* zaten var/.test(e5?.message) && /already exists/.test(e5.cause?.message) && kalan.length === 1 && fs.statSync(path.join(path.dirname(dosya), kalan[0])).size > 4096, e5?.message);

    /* ROLLBACK da hata verirse: islem hala aciksa gunluge yazilir, SQLite kendisi geri aldiysa sessiz; firlayan hep asil hata */
    for (const acikKalir of [true, false]) {
      const yazilan = [], { error } = console, cik = () => DatabaseSync.prototype.exec.call(db, 'ROLLBACK');
      db.exec = (sql) => { if (sql !== 'ROLLBACK') return DatabaseSync.prototype.exec.call(db, sql); if (!acikKalir) cik(); throw new Error('geri alinamadi'); };
      console.error = (...m) => yazilan.push(m.map((x) => x?.message ?? x).join(' '));
      const e = dene(() => tx(() => { throw new Error('asil sebep'); }));
      console.error = error; delete db.exec; if (db.isTransaction) cik();
      ok(`2.10 tx: ROLLBACK hatasi ${acikKalir ? 'islem acik kalinca gunluge yazilir' : 'islem kapaliysa yazilmaz'}, asil hata firlar`, e?.message === 'asil sebep' && (acikKalir ? yazilan.length === 1 && yazilan[0].includes('geri alinamadi') : !yazilan.length), yazilan.join(' | '));
    }
    kapat();

    /* Yedek yarida kesilirse (burada bozuk bir sayfa; disk dolunca da boyle) yarim dosya kalmaz */
    const bozuk = path.join(gecici, 'bozuk', 'oyun.sqlite'); fs.mkdirSync(path.dirname(bozuk));
    const y = new DatabaseSync(bozuk); y.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, m TEXT)');
    const ekle = y.prepare('INSERT INTO t (m) VALUES (?)'); y.exec('BEGIN'); for (let i = 0; i < 4000; i++) ekle.run('x'.repeat(900)); y.exec('COMMIT'); y.close();
    const icerik = fs.readFileSync(bozuk); icerik.fill(0xff, icerik.length - 40 * 4096, icerik.length - 39 * 4096); fs.writeFileSync(bozuk, icerik);
    const y2 = new DatabaseSync(bozuk), e4 = dene(() => yedekAl(y2, bozuk, 'gecis')); y2.close();
    ok('2.10 yarida kesilen yedek: hata firlar, yarim dosya kalmaz', /^Yedek alınamadı: [^]*malformed/.test(e4?.message) && !yedekler(bozuk).length, e4?.message);
  }

  /* ---------------------------------------------------------------- 2.11 */
  {
    const bosDosya = path.join(gecici, 'bos', 'oyun.sqlite');
    sessiz(() => openDatabase(bosDosya, ROOT));
    const a = dokum();
    ok('2.11 bos kayit: is yok, yedek yok', gec(bosDosya) === null && dokum() === a && !yedekler(bosDosya).length);
    const icte = karakter('Icte', 'indoor_smithy', 100, 100);
    ok('2.11 tezgah yok, kasabada kimse yok: is yok', gec(bosDosya) === null && yer(icte) === 'indoor_smithy 100,100');
    const disarida = karakter('Disarida', MB, 488, 376), r = gec(bosDosya);
    ok('2.11 tezgah satiri olmayan ama kasabada karakteri olan kayit eski sayilir', r?.konum === 1 && yer(disarida) === `${MB} 9224,2168` && yedekler(bosDosya).length === 1, JSON.stringify(r));
    kapat();

    /* Aralik'tan onceki 128x128 haritadan dogrudan gelen kayit: tezgahlari (59,70)'teydi, 64x48'in disinda */
    const dahaEski = eskiKur('dahaeski', { tezgah: false });
    syncStallDefs(MB, [{ key: 'pazar_01', tileX: 59, tileY: 70, facing: 'down' }, { key: 'pazar_02', tileX: 62, tileY: 70, facing: 'down' }]);
    const eski = karakter('Eski', MB, 1024, 1056), r2 = gec(dahaEski);
    ok('2.11 128x128 haritadan dogrudan gelen kayit da eskidir', r2?.baslangic === 1 && yer(eski) === `${MB} 9224,2168`, `${JSON.stringify(r2)} ${yer(eski)}`);
    kapat();

    /* Tasinacak satir yok ama kayit eski: yedek alinmaz, not yine yazilir (dukkanda uyanan da haberi gorsun) */
    const yalnizIc = eskiKur('yalnizic'); karakter('Icte', 'indoor_smithy', 100, 100);
    const r3 = gec(yalnizIc);
    ok('2.11 eski kayitta tasinacak satir yoksa yedek alinmaz, not yazilir', JSON.stringify(r3) === JSON.stringify({ konum: 0, baslangic: 0, sis: 0, yedek: null }) && !yedekler(yalnizIc).length && getWorldState(NOT).at === 5000, JSON.stringify(r3));
    kapat();
  }

  /* ---------------------------------------------------------------- 2.12 */
  {
    const g = { at: 5000 }, m = (at, gecis, yeni) => gecisMesajlari({ updated_at: at }, gecis, yeni);
    ok('2.12 gecisten once kaydedilmis karakter mesaji gorur', JSON.stringify(m(4999, g, false)) === JSON.stringify([MESAJ]));
    ok('2.12 sonra kaydedilmis, gecis olmamis ya da yeni karakter gormez', [m(5000, g, false), m(5001, g, false), m(4999, null, false), m(4999, {}, false), m(4999, g, true)].every((l) => Array.isArray(l) && !l.length));
  }

  /* ---------------------------------------------------------------- 2.14: ikinci sekme, gercek oturumlar */
  {
    const dosya = eskiKur('ikinci'), id = karakter('Ikili', MB, 488, 376);
    getDb().prepare('UPDATE characters SET coins = 500 WHERE id = ?').run(id);
    gec(dosya); acilis();
    const ctx = { world: dunya, content, config: {}, kimlik: { mode: 'dev' } };
    const gir = async (name) => {
      const gelen = [], s = new Session({ on() {}, readyState: 1, send: (m) => gelen.push(JSON.parse(m)), close() {} }, ctx), { log } = console;
      console.log = () => {};
      try { await s._hello({ v: PROTOCOL_VERSION, name, appearance: {} }); } finally { console.log = log; }
      const w = gelen.find((m) => m.t === S2C.WELCOME);
      return { s, p: s.player, you: w?.you, sis: w?.scene.fog.cells ?? '', mesaj: gelen.filter((m) => m.text === MESAJ).length };
    };
    const bir = await gir('Ikili'), tezgah = buyuk.stalls.find((t) => !t.ownerId), kira = content.market.rent;
    Object.assign(bir.p, { x: tezgah.x, y: tezgah.y + 8, fogCheckAt: 0 });
    requestRent(dunya, buyuk, bir.p, { stallId: tezgah.id }); tickExplore(buyuk, bir.p, Date.now());
    const son = { akce: bir.p.coins, x: bir.p.x, y: bir.p.y, sis: [...bir.p.explored].sort((a, b) => a - b).join() };
    const iki = await gir('Ikili');
    ok('2.14 ikinci baglanti ilkini dusurur, karakter dunyada bir tane', bir.s.closed && !iki.s.closed && [...buyuk.players.values()].filter((p) => p.characterId === id).length === 1);
    ok('2.14 kiraya giden akce geri gelmez, tezgah kiracisinda', kira > 0 && son.akce === 500 - kira && iki.p?.coins === son.akce && tezgah.ownerId === id, `500 - ${kira} -> ${iki.p?.coins}`);
    ok('2.14 yer ve kesif sisi ilk oturumun son hali', iki.you?.x === son.x && iki.you.y === son.y && son.sis.length > 0 && [...decodeFog(iki.sis, 8064)].join() === son.sis, `${iki.you?.x},${iki.you?.y}, beklenen ${son.x},${son.y}`);
    ok('2.14 gecis mesaji yalniz ilk giriste', bir.mesaj === 2 && iki.mesaj === 0, `${bir.mesaj} ve ${iki.mesaj}`);
    sessiz(() => iki.s.close());
    ok('2.14 ikinci oturum kapaninca harcanmis hali kayitli', satir(id).coins === son.akce && yer(id) === `${MB} ${son.x},${son.y}`, `${satir(id).coins} akce, ${yer(id)}`);
    const yeni = await gir('Yenigelen');
    ok('2.14 yeni karakter baslangicta dogar, mesajsiz', yeni.you?.isNew === true && yeni.you.x === buyuk.startPoint.x && yeni.you.y === buyuk.startPoint.y && yeni.mesaj === 0, `${yeni.you?.x},${yeni.you?.y}`);
    sessiz(() => yeni.s.close());
    kapat();
  }

  /* ---------------------------------------------------------------- 2.15: dosyayi baskasi kullaniyor */
  {
    const dosya = eskiKur('dolu-dosya'), id = karakter('Kilitli', MB, 488, 376), db = getDb();
    const ikinci = () => { const d = new DatabaseSync(dosya); d.prepare('SELECT COUNT(*) FROM characters').get(); return d; };
    const kip = () => db.prepare('PRAGMA journal_mode').get().journal_mode, a = dokum(), baska = ikinci(), e = dene(() => gec(dosya));
    ok('2.15 dosyayi okumus ikinci baglanti varken tasima baslamaz: yedek yok, veritabani ayni', /başka bir program kullanıyor/.test(e?.message) && !e.yedek && dokum() === a && !yedekler(dosya).length && kip() === 'wal', e?.message ?? 'hata yok');
    ok('2.15 ileti kimin tutabilecegini ve ne yapilacagini soyler', ['başka portta', 'npm run admin', 'SQLite tarayıcısı', 'kapat', 'yeniden aç'].every((m) => e?.message.includes(m)));
    baska.close();

    db.exec('BEGIN');
    const e2 = dene(() => gec(dosya));
    db.exec('ROLLBACK');
    ok('2.15 baska bir hata oldugu gibi firlar', /journal|wal mode/i.test(e2?.message) && !/başka bir program/.test(e2.message) && !yedekler(dosya).length, e2?.message);
    db.prepare = (sql) => (/journal_mode\s*=\s*WAL/i.test(sql) ? { get: () => ({ journal_mode: 'delete' }) } : DatabaseSync.prototype.prepare.call(db, sql));
    const e3 = dene(() => gec(dosya));
    delete db.prepare; db.exec('PRAGMA journal_mode = WAL');
    ok('2.15 WAL kipine donulemezse tasima baslamaz', /WAL/.test(e3?.message) && dokum() === a && !yedekler(dosya).length, e3?.message);

    const r = gec(dosya);
    ok('2.15 oteki baglanti kapaninca tasinir, kip yine WAL', r?.konum === 1 && yer(id) === `${MB} 9224,2168` && kip() === 'wal' && yedekler(dosya).length === 1, JSON.stringify(r));
    acilis();
    const acik = ikinci();
    ok('2.15 tasinmis kayitta ikinci baglanti acilisi engellemez', gec(dosya) === null);
    acik.close(); kapat();

    const ic = eskiKur('dolu-ic'); karakter('Icte', 'indoor_smithy', 100, 100);
    const b = new DatabaseSync(ic); b.prepare('SELECT COUNT(*) FROM characters').get();
    ok('2.15 tasinacak satir olmasa da eski kayitta denetlenir', /başka bir program/.test(dene(() => gec(ic))?.message) && getWorldState(NOT) === null);
    b.close(); kapat();
  }

  /* ---------------------------------------------------------------- 2.9, 2.13, 2.15: gercek sunucu */
  const bosPort = () => new Promise((coz) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => coz(port)); }); });
  const sunucuAc = (port, dosya) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DB_FILE: dosya, AUTH_MODE: 'dev', DENEME_SAHNE: '' } });
    const s = { p, cikti: '', bitti: new Promise((coz) => p.once('close', coz)) };
    for (const a of [p.stdout, p.stderr]) a.on('data', (d) => { s.cikti += d; });
    return s;
  };
  const durum = async (port) => { try { return await (await fetch(`http://127.0.0.1:${port}/status`)).json(); } catch { return null; } };
  /** Kosul saglanana kadar bekler (en cok 20 sn, sunucu kapandiysa hemen birakir). */
  const bekle = async (s, kosul) => { for (let i = 0; i < 200 && s.p.exitCode === null; i++) { if (await kosul()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  const eskiDosya = (ad) => {
    const dosya = eskiKur(ad), id = karakter('Eski', MB, 488, 376); saveExplored(id, MB, encodeFog([0], 192)); kapat();
    return dosya;
  };

  async function portDolu() {
    const dosya = eskiDosya('port'), klasor = path.dirname(dosya), ozet = () => fs.readdirSync(klasor).map((f) => `${f} ${crypto.createHash('sha256').update(fs.readFileSync(path.join(klasor, f))).digest('hex')}`).join('|');
    const tutan = net.createServer(), port = await new Promise((coz) => tutan.listen(0, '127.0.0.1', () => coz(tutan.address().port)));
    const once = ozet(), e = await portuDene(port, '127.0.0.1').then(() => null, (h) => h), s = sunucuAc(port, dosya);
    try {
      const kod = await Promise.race([s.bitti, new Promise((coz) => setTimeout(() => coz('kapanmadi'), 15000))]);
      ok('2.9 port doluysa sunucu "PORT DOLU" ile cikar, baska port onermez', kod === 1 && s.cikti.includes(`PORT DOLU: ${port}`) && !/set PORT/i.test(s.cikti), `kod ${kod}`);
      ok('2.9 veritabani dosyasi bayt bayt ayni; yedek, -wal, -shm yok', ozet() === once && !yedekler(dosya).length, fs.readdirSync(klasor).join(' '));
    } finally { s.p.kill(); await s.bitti; await new Promise((r) => tutan.close(r)); }
    const bosken = await portuDene(port, '127.0.0.1').then(() => 'bos', (h) => h.code), tekrar = await portuDene(port, '127.0.0.1').then(() => 'bos', (h) => h.code);
    ok('2.9 portuDene: dolu porta EADDRINUSE; bos porta sessiz, portu geri birakir', e?.code === 'EADDRINUSE' && bosken === 'bos' && tekrar === 'bos', `${e?.code} ${bosken} ${tekrar}`);
  }

  /** Dev modunda giris; karsilama ile ping cevabi arasindaki butun paketler (giriste gidenlerin hepsi). */
  const gir = (port, name) => new Promise((coz, reddet) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), gelen = [], zaman = setTimeout(() => { ws.terminate(); reddet(new Error('cevap gelmedi')); }, 10000);
    ws.on('open', () => ws.send(JSON.stringify({ t: C2S.HELLO, v: PROTOCOL_VERSION, name, appearance: {} })));
    ws.on('message', (ham) => {
      const m = JSON.parse(ham.toString()); gelen.push(m);
      if (m.t === S2C.WELCOME) ws.send(JSON.stringify({ t: C2S.PING, ts: 1 }));
      if (m.t === S2C.PONG || m.t === S2C.ERROR) { clearTimeout(zaman); ws.once('close', () => coz(gelen)); ws.close(); }
    });
    ws.on('error', (e) => { clearTimeout(zaman); reddet(e); });
  });
  const mesajlar = (gelen, tur) => gelen.filter((m) => m.t === tur && m.text === MESAJ);

  async function uctanUca() {
    const dosya = eskiDosya('uctanuca'), gunluk = (s) => s.cikti.split('\n').filter((l) => l.startsWith('[gecis]'));
    const port = await bosPort(), ilk = sunucuAc(port, dosya);
    try {
      const acik = await bekle(ilk, () => durum(port)), satirlar = gunluk(ilk);
      ok('2.13 eski kayitla acilir, /status cevap verir', acik, acik ? '' : ilk.cikti.slice(-600));
      ok('2.13 gunlukte tek [gecis] satiri, yedegin adiyla', satirlar.length === 1 && yedekler(dosya).length === 1 && satirlar[0].trim() === `[gecis] 1 karakter tasindi, 0 baslangica kondu, 1 sis; yedek: ${yedekler(dosya)[0]}`, satirlar.join(' | '));
      if (!acik) return;
      const bosal = () => bekle(ilk, async () => (await durum(port))?.players === 0);
      const bir = await gir(port, 'Eski'); await bosal();
      const you = bir.find((m) => m.t === S2C.WELCOME)?.you, sira = bir.map((m) => m.t);
      ok('2.13 kasabada cikan karakter ayni yerde uyanir', you?.x === 9224 && you.y === 2168 && !you.isNew, `${you?.x},${you?.y}`);
      const [sohbet] = mesajlar(bir, S2C.CHAT), balon = mesajlar(bir, S2C.TOAST);
      ok('2.13 ilk giriste bir sistem mesaji ve bir bildirim, statlardan sonra', mesajlar(bir, S2C.CHAT).length === 1 && sohbet.channel === 'system' && sohbet.from === '' && balon.length === 1 && bir.indexOf(sohbet) > sira.indexOf(S2C.STATS) && sira.indexOf(S2C.STATS) > 0, sira.join(' '));
      const iki = await gir(port, 'Eski'); await bosal();
      const yeni = await gir(port, 'Yenikisi'); await bosal();
      ok('2.13 ikinci giriste ve yeni karakterde mesaj yok', [iki, yeni].every((g) => g.some((m) => m.t === S2C.WELCOME) && !mesajlar(g, S2C.CHAT).length && !mesajlar(g, S2C.TOAST).length) && yeni.find((m) => m.t === S2C.WELCOME).you.isNew);
    } finally { ilk.p.kill(); await ilk.bitti; }
    const son = sunucuAc(port, dosya);
    try {
      const acik = await bekle(son, () => durum(port));
      ok('2.13 ikinci acilis: [gecis] satiri yok, yeni yedek yok', acik && !gunluk(son).length && yedekler(dosya).length === 1, acik ? '' : son.cikti.slice(-600));
    } finally { son.p.kill(); await son.bitti; }
  }

  async function gecisHatasi() {
    const dosya = eskiDosya('gecishatasi');
    const db = new DatabaseSync(dosya); db.exec("CREATE TRIGGER engel BEFORE INSERT ON world_state WHEN NEW.key LIKE 'gecis:%' BEGIN SELECT RAISE(ABORT, 'engel var'); END"); db.close();
    const s = sunucuAc(await bosPort(), dosya);
    try {
      const kod = await Promise.race([s.bitti, new Promise((coz) => setTimeout(() => coz('kapanmadi'), 15000))]);
      const y = new DatabaseSync(dosya), r = y.prepare('SELECT x, y FROM characters').get(); y.close();
      // docs/DEPLOYMENT.md 2.5: systemd bu kodda yeniden baslatmaz, yoksa her denemede yeni bir yedek yazilir
      ok('2.13 tasima hatasinda cikis kodu 3', kod === 3, `kod ${kod}`);
      ok('2.13 tasima hatasinda sunucu acilmaz: ileti, yedegin adi, kayit eski', /GEÇİŞ HATASI:\r?\nengel var\r?\nKayıtlar değişmedi\./.test(s.cikti) && s.cikti.includes(yedekler(dosya)[0]) && r.x === 488 && r.y === 376, `${r.x},${r.y}`);
    } finally { s.p.kill(); await s.bitti; }
  }

  async function ikinciSurec() {
    const dosya = eskiDosya('ikincisurec'), oku = () => { const y = new DatabaseSync(dosya), r = y.prepare('SELECT x, y FROM characters').get(); y.close(); return `${r.x},${r.y}`; };
    // Baska portta acik kalmis eski sunucu gibi: ayni dosyayi okumus, baska port dinleyen bir surec
    const tutan = spawn(process.execPath, ['-e', `const d = new (require('node:sqlite').DatabaseSync)(process.argv[1]); d.prepare('SELECT COUNT(*) FROM characters').get();
      require('node:net').createServer().listen(0, '127.0.0.1', () => console.log('hazir'));`, dosya], { stdio: ['ignore', 'pipe', 'inherit'] });
    let s;
    try {
      await new Promise((coz) => { tutan.stdout.once('data', coz); tutan.once('close', coz); });
      s = sunucuAc(await bosPort(), dosya);
      const kod = await Promise.race([s.bitti, new Promise((coz) => setTimeout(() => coz('kapanmadi'), 15000))]);
      ok('2.15 dosyayi baska portta bir surec tutuyorsa yeni sunucu 3 ile cikar, yedek yok, kayit eski', kod === 3 && /GEÇİŞ HATASI:\r?\nVeritabanını başka bir program kullanıyor/.test(s.cikti) && !yedekler(dosya).length && oku() === '488,376', `kod ${kod}, ${yedekler(dosya).length} yedek, ${oku()}`);
    } finally { s?.p.kill(); await s?.bitti; const oldu = new Promise((coz) => tutan.once('close', coz)); tutan.kill(); await oldu; }
    // Zorla oldurulen surecin biraktigi -wal ve -shm engel degil
    const port = await bosPort(), son = sunucuAc(port, dosya);
    try {
      const acik = await bekle(son, () => durum(port));
      ok('2.15 o surec oldurulunce sunucu acilir ve tasir', acik && /\[gecis\] 1 karakter tasindi/.test(son.cikti) && yedekler(dosya).length === 1, acik ? '' : son.cikti.slice(-600));
    } finally { son.p.kill(); await son.bitti; }
  }

  await Promise.all([portDolu(), uctanUca(), gecisHatasi(), ikinciSurec()]);
} finally {
  kapat();
  try { fs.rmSync(gecici, { recursive: true, force: true, maxRetries: 5 }); } catch { /* gecici klasor */ }
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
