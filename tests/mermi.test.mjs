/**
 * UCAN MERMI: yayin oku, asanin buyusu, puskurtenin dikeni. Sunucu gerekmez.
 *
 *   1 sunucu: kabul edilen uzak vurusta S2C.SHOT yayinlanir (yay, asa, puskurten); kilicta, bos elde, oksuz yayda,
 *     uzaktaki hedefte ve bekleme suresinde yayinlanmaz. Hasar beklemez, o an islenir
 *   2 veri: uzaktan vuran her silahin `projectile`i bilinen turlerden; yanlis tur sunucuyu Turkce iletiyle durdurur
 *   3 istemci: diken eskisi gibi, ok ve buyu kendi cizimiyle; bilinmeyen tur diken cizilir
 *
 * Birinci bolum gercek Scene, Player ve handleAttack; ucuncusu gercek Renderer._drawShots, cagrilari yazan tuvalle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import * as SABIT from '../shared/constants.js';
import { S2C, ERR } from '../shared/protocol.js';
import { TiledMap } from '../shared/tiledMap.js';
import { Content } from '../server/content/content.js';
import { Scene } from '../server/game/scene.js';
import { World } from '../server/game/world.js';
import { Mob, Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { handleAttack } from '../server/game/actions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TURLER = SABIT.PROJECTILE_KINDS ?? [];
registerHooks({ resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c); } });

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== UCAN MERMI ===\n');

/* ------------------------------------------------------------------ 1) sunucu */
{
  const content = new Content(ROOT), world = new World(content, ROOT, {}), EN = 160;
  /** Bos sahne (5 x 5 chunk: oyuncu yalniz cevresindeki 3 x 3'u gorur), hep gunduz. */
  const sahne = () => {
    const katman = (name) => ({ name, type: 'tilelayer', width: EN, height: EN, data: new Array(EN * EN).fill(0) });
    const s = new Scene({ id: 'mermi' }, new TiledMap({ type: 'map', width: EN, height: EN, tilewidth: 16, tileheight: 16, tilesets: [], layers: ['zemin', 'collision'].map(katman) }, 'assets/maps/mermi.tmj', {}), content, world);
    s.isNight = () => false;
    return s;
  };
  let no = 0;
  /** Elinde `silah`, sol elinde ve cantasinda `ok` olan gercek oyuncu. Yayinlar `ham`da, kendisine gidenler `giden`de. */
  const oyuncu = (s, x, y, silah = null, okTuru = null) => {
    const inventory = new Inventory(content), p = { ham: [], giden: [] };
    if (silah) inventory.equip.mainhand = { item: silah, durability: null };
    if (okTuru) { inventory.equip.offhand = { item: okTuru, durability: null }; inventory.add(okTuru, 5); }
    const oy = new Player({ session: { send: (t, m) => p.giden.push([t, m]), sendRaw: (m) => p.ham.push(JSON.parse(m)) }, inventory, skills: new Skills(content), appearance: {}, character: { id: ++no, player_id: no, name: `Deneme${no}`, x, y } });
    return Object.assign(s.addPlayer(oy), p);
  };
  const canli = (s, tur, x, y) => Object.assign(s.addEntity(new Mob(content.mobs[tur], x, y)), { nextThinkAt: Infinity });
  const vur = (s, p, m) => handleAttack(s, p, { targetId: m.id });
  const atislar = (p) => p.ham.filter((h) => h.t === S2C.SHOT).map(({ t, ...m }) => m);
  /** Paket elle hesaplanan degerlerle ayni mi. */
  const beklenen = (a, h, k) => ({ x: Math.round(a.x), y: Math.round(a.y - 8), tx: Math.round(h.x), ty: Math.round(h.y - 10), ms: Math.max(60, Math.round(Math.hypot(a.x - h.x, a.y - h.y) / 240 * 1000)), k });
  const ayni = (l, m) => l.length === 1 && Object.keys(m).every((a) => l[0][a] === m[a]) && Object.keys(l[0]).length === Object.keys(m).length;

  for (const [silah, okTuru, uzak, k] of [['bow_simple', 'arrow_wood', 120, 'arrow'], ['staff_apprentice', null, 100, 'bolt'], ['staff_birch', null, 130, 'bolt']]) {
    const s = sahne(), p = oyuncu(s, 640, 768, silah, okTuru), tanik = oyuncu(s, 700, 900), irak = oyuncu(s, 2400, 768), m = canli(s, 'mob_boar', 640 + uzak, 730), can = m.hp;
    const kabul = vur(s, p, m), istenen = beklenen(p, m, k);
    ok(`1.1 ${silah}: vurus aninda ${k} ucar, vuran da yakindaki de gorur`, kabul === true && ayni(atislar(p), istenen) && ayni(atislar(tanik), istenen), `${JSON.stringify(atislar(p))} <> ${JSON.stringify(istenen)}`);
    ok(`1.1 ${silah}: uzaktaki oyuncuya gitmez, hasar beklemeden islenir`, atislar(irak).length === 0 && m.hp < can, `${atislar(irak).length}, can ${can} -> ${m.hp}`);
    vur(s, p, m);
    ok(`1.2 ${silah}: bekleme suresinde reddedilen vurus ucmaz`, atislar(p).length === 1, `${atislar(p).length}`);
  }
  {
    const s = sahne(), p = oyuncu(s, 640, 768, 'bow_simple', 'arrow_iron'), m = canli(s, 'mob_boar', 700, 768); m.hp = 1;
    vur(s, p, m);
    ok('1.2 olduren atis da ucar', !m.isAlive() && atislar(p)[0]?.k === 'arrow', JSON.stringify(atislar(p)));
  }
  for (const [ad, silah] of [['kilic', 'sword_copper'], ['iki elli balta', 'greataxe_copper'], ['bos el', null], ['kazma', 'pick_copper']]) {
    const s = sahne(), p = oyuncu(s, 640, 768, silah), m = canli(s, 'mob_boar', 660, 768), can = m.hp, kabul = vur(s, p, m);
    ok(`1.3 ${ad}: vurur, hicbir sey ucmaz`, kabul === true && m.hp < can && !atislar(p).length, `${kabul}, ${JSON.stringify(atislar(p))}`);
  }
  for (const [ad, silah, okTuru, uzak, hata] of [['oksuz yay', 'bow_simple', null, 100, ERR.NO_AMMO], ['yay, 200 px', 'bow_simple', 'arrow_wood', 200, ERR.TOO_FAR], ['asa, 200 px', 'staff_apprentice', null, 200, ERR.TOO_FAR]]) {
    const s = sahne(), p = oyuncu(s, 640, 768, silah, okTuru), m = canli(s, 'mob_boar', 640 + uzak, 768), can = m.hp, kabul = vur(s, p, m);
    ok(`1.4 ${ad}: reddedilir, hicbir sey ucmaz`, kabul === false && m.hp === can && !atislar(p).length && p.giden.some(([t, q]) => t === S2C.ERROR && q.code === hata), `${kabul}, ${JSON.stringify(atislar(p))}, ${p.giden.map(([t, q]) => `${t} ${q.code ?? ''}`)}`);
  }
  {
    const s = sahne(), p = oyuncu(s, 700, 760), m = canli(s, 'mob_spitter', 768, 768);
    m.targetId = p.id; s._mobAttack(m, Date.now(), null);
    ok('1.5 puskurtenin atisi eskisi gibi', ayni(atislar(p), beklenen(m, p, 'thorn')), JSON.stringify(atislar(p)));
  }
}

/* ------------------------------------------------------------------ 2) veri */
{
  const content = new Content(ROOT), uzaktan = content.itemList.filter((it) => it.stats?.range > 24);
  ok('2.1 uzaktan vuran her silahin mermisi yazili ve bilinen bir tur', uzaktan.length === 3 && uzaktan.every((it) => TURLER.includes(it.projectile)), uzaktan.map((it) => `${it.id}: ${it.projectile}`).join(', '));
  ok('2.1 uzaktan vuran her canlinin mermisi bilinen bir tur', content.mobList.some((m) => m.projectile) && content.mobList.every((m) => !m.projectile || TURLER.includes(m.projectile)));
  /** Icerik bozulup yeniden denetlenir: [hata iletisi, uyarilar]. */
  const denetle = (boz) => { const c = new Content(ROOT); boz(c); c.warnings.length = 0; try { c.validate(); return ['', c.warnings.join('\n')]; } catch (e) { return [e.message, c.warnings.join('\n')]; } };
  const esya = denetle((c) => { c.items.bow_simple.projectile = 'okcuk'; }), hayvan = denetle((c) => { c.mobs.mob_spitter.projectile = 'okcuk'; });
  ok('2.2 bilinmeyen mermi turu hatadir: esya ve canli, olanlar sayilir', [[esya, 'items/bow_simple'], [hayvan, 'mobs/mob_spitter']].every(([[h], yer]) => h.includes(`${yer}: bilinmeyen mermi "okcuk"`) && TURLER.length && h.includes(TURLER.join(' | '))), `${esya[0].split('\n').slice(-1)} | ${hayvan[0].split('\n').slice(-1)}`);
  const [hata, uyari] = denetle((c) => { delete c.items.bow_simple.projectile; });
  ok('2.3 uzaktan vuran silahta mermi yazmazsa acilir ama uyarir', !hata && /items\/bow_simple.*"projectile"/.test(uyari), `${hata} ${uyari}`);
  ok('2.4 degismemis icerikte mermi uyarisi yok', !/projectile/.test(denetle(() => {}).join('')));
}

/* ------------------------------------------------------------------ 3) istemci */
{
  await import('./_sahte-tuval.mjs');
  globalThis.addEventListener = () => {};
  const { Renderer } = await import('../client/js/render/renderer.js');
  let simdi = 1000; const asilSaat = performance.now; performance.now = () => simdi;
  /** Cagrilari ve atamalari sirayla yazan baglam; bilinmeyen her islem de yazilir. */
  const baglam = () => { const kayit = []; return { kayit, ctx: new Proxy({}, { get: (_, ad) => (...a) => { kayit.push([ad, ...a]); }, set: (_, ad, v) => { kayit.push([ad, v]); return true; } }) }; };
  const yuvarla = (l) => JSON.stringify(l.map((k) => k.map((v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))));
  /** Bir atisin `oran` anindaki cizimi: gercek addShot ve _drawShots. */
  const ciz = (atis, oran) => { const r = { shots: [], cam: { x: 10, y: 20 } }, { kayit, ctx } = baglam(); simdi = 1000; Renderer.prototype.addShot.call(r, atis); simdi = 1000 + atis.ms * oran; Renderer.prototype._drawShots.call(r, ctx); return { kayit, kalan: r.shots.length }; };
  const atis = (k, tx = 200, ty = 50) => ({ x: 100, y: 100, tx, ty, ms: 500, ...(k !== undefined && { k }) });
  /** Boyanan pikseller: 'x,y' -> son renk. */
  const pikseller = ({ kayit }) => { const m = new Map(); let renk = ''; for (const [ad, ...a] of kayit) { if (ad === 'fillStyle') renk = a[0]; if (ad === 'fillRect') for (let y = 0; y < a[3]; y++) for (let x = 0; x < a[2]; x++) m.set(`${a[0] + x},${a[1] + y}`, renk); } return m; };
  const rgb = (renk) => (/^#/.test(renk) ? [1, 3, 5].map((i) => parseInt(renk.slice(i, i + 2), 16)) : /\(([^)]+)\)/.exec(renk)[1].split(',').slice(0, 3).map(Number)), parlak = (renk) => rgb(renk).reduce((a, b) => a + b, 0);

  // Degisiklikten onceki kodun cagrilari, elle hesaplanmis: k 0.5, kuyruk 0.14 geride, kamera 10,20
  const DIKEN = [['strokeStyle', 'rgba(154, 190, 96, .5)'], ['lineWidth', 1], ['beginPath'], ['moveTo', 126, 62], ['lineTo', 140, 55], ['stroke'], ['fillStyle', '#cfe487'], ['fillRect', 139, 54, 2, 2]];
  ok('3.1 diken bugunku gibi, cagrisi cagrisina', yuvarla(ciz(atis('thorn'), 0.5).kayit) === yuvarla(DIKEN), yuvarla(ciz(atis('thorn'), 0.5).kayit));
  ok('3.1 bilinmeyen, bos ve yazilmamis tur diken cizilir', ['gulle', '', undefined, 'constructor'].every((k) => yuvarla(ciz(atis(k), 0.5).kayit) === yuvarla(DIKEN)));
  ok('3.1 her turun kendi cizimi var', TURLER.length === 3 && new Set(TURLER.map((k) => yuvarla(ciz(atis(k), 0.5).kayit))).size === TURLER.length);

  const YONLER = [[200, 100], [0, 100], [100, 200], [100, 0], [180, 180], [20, 40], [200, 60]];
  const okHatasi = YONLER.flatMap(([tx, ty]) => {
    const u = Math.hypot(tx - 100, ty - 100), yx = (tx - 100) / u, yy = (ty - 100) / u, p = [...pikseller(ciz(atis('arrow', tx, ty), 0.5))].map(([k, renk]) => { const [x, y] = k.split(',').map(Number); const a = x - (100 + (tx - 100) / 2 - 10), b = y - (100 + (ty - 100) / 2 - 20); return { ileri: a * yx + b * yy, yana: Math.abs(-a * yy + b * yx), renk }; });
    const ileri = p.map((q) => q.ileri), boy = Math.max(...ileri) - Math.min(...ileri) + 1, uc = p.reduce((a, b) => (b.ileri > a.ileri ? b : a)), orta = p.filter((q) => q.ileri < Math.max(...ileri) - 2 && q.ileri > Math.min(...ileri) + 2);
    return boy >= 6 && boy <= 9 && p.every((q) => q.yana <= 1.2) && orta.length && orta.every((q) => parlak(q.renk) < parlak(uc.renk)) ? [] : [`${tx},${ty}: boy ${boy.toFixed(1)}, ${p.length} piksel`];
  });
  ok('3.2 ok her yonde kendi yonunde, 6-8 px, ucu govdesinden acik', !okHatasi.length, okHatasi.join(' | '));
  const govde = [...pikseller(ciz(atis('arrow'), 0.5)).values()].map(rgb);
  ok('3.2 okun govdesi kahverengi', govde.some(([r, g, b]) => r > g + 20 && g > b + 10), JSON.stringify(govde));
  const buyu = [...pikseller(ciz(atis('bolt', 200, 100), 0.5))].map(([k, renk]) => [...k.split(',').map(Number), ...rgb(renk)]), solda = Math.min(...buyu.map((q) => q[0])), sagda = Math.max(...buyu.map((q) => q[0]));
  ok('3.3 buyu mor-mavi, kucuk, kisa kuyruklu', buyu.length > 5 && buyu.length < 20 && buyu.every(([, , r, g, b]) => b >= r && r >= g) && 90 + 50 - solda >= 5 && 90 + 50 - solda <= 9 && sagda - 140 <= 2, `${buyu.length} piksel, ${solda}..${sagda}`);
  const IZINLI = new Set(['fillStyle', 'fillRect']);
  ok('3.4 ok ve buyu tam piksele oturur; isik, gecis, resim, saydamlik kipi yok', ['arrow', 'bolt'].every((k) => [0.1, 0.33, 0.7].every((o) => ciz(atis(k), o).kayit.every(([ad, ...a]) => IZINLI.has(ad) && (ad !== 'fillRect' || a.every(Number.isInteger))))), [...new Set(['arrow', 'bolt'].flatMap((k) => ciz(atis(k), 0.33).kayit.map((q) => q[0])))].join());
  /** Uctan olculen bicim: ucarken degismemeli (titreme). */
  const bicim = (k, o) => { const p = [...pikseller(ciz(atis(k, 200, 63), o))].map(([a, renk]) => [...a.split(',').map(Number), renk]), x = Math.round(100 + 100 * o - 10), y = Math.round(100 - 37 * o - 20); return p.map(([a, b, renk]) => `${a - x},${b - y},${renk}`).sort().join(' '); };
  ok('3.4 bicimi ucarken degismez', ['arrow', 'bolt'].every((k) => new Set([0.1, 0.17, 0.33, 0.52, 0.8].map((o) => bicim(k, o))).size === 1 && bicim(k, 0.1).length > 0));
  ok('3.5 suresi dolan silinir, cizilmez; oldugu yerde atis hata vermez', TURLER.length > 0 && TURLER.every((k) => { const b = ciz(atis(k), 1), y = ciz(atis(k, 100, 100), 0.5); return b.kalan === 0 && !b.kayit.length && y.kalan === 1 && y.kayit.flat().every((v) => v === v); }));
  performance.now = asilSaat;
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
