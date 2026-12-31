/**
 * MAGARADA KOVALAMA OLCUSU (tasarim 7.3, 13): canavarlar oyuncuya yetisiyor mu, donen evine variyor mu, tick
 * ne kadar suruyor. Sunucu gerekmez: gercek World, depodaki haritalar. Tohum sabit: her kosu ayni sonucu verir.
 *
 *   12.1 Her kat ayri surecte. Bir kovalama: oyuncu yuruyerek canavarin gordugu bir yere gelir, oradan 14-22
 *        karo yuruyup durur; canavar durana VURURSA yetismistir. Sonra oyuncuyu kimse gormez olur, canavar
 *        evine doner. Iki kosul: katta herkes uyanik (kovalayan kovalayana karisir) ve yalniz biri uyanik.
 *        Takilan: ne yetisen ne birakan, 4 sn'dir yaklasamadigi icin birakan, ya da son 3 sn'yi yerinde
 *        saydigi icin izini kaybeden. Yuruyup de gozden kaybeden (en yavasi balcik) ve tasmaya gelen takilmamistir.
 *   12.2 Tick suresi. Medyana bakilir: yaninda baska paket kosarken ya da yavas bilgisayarda sasmasin.
 *
 *   node tests/magara-takilma.test.mjs --ornek     yetisemeyen kovalamalari yerleriyle de yazar
 */
import path from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  MOB_DONUS_TOPLAM_MS, MOB_SIGHT_LOST_MS, PLAYER_HITBOX, PLAYER_SPEED, TICK_MS, TILE_SIZE as K,
} from '../shared/constants.js';
import { footRect } from '../shared/movement.js';
import { gorusAcik } from '../shared/shadow.js';
import { Content } from '../server/content/content.js';
import { World } from '../server/game/world.js';
import { Mob, Player } from '../server/game/entities.js';
import { Inventory } from '../server/game/inventory.js';
import { Skills } from '../server/game/skills.js';
import { izSil } from '../server/game/izSurme.js';

const DOSYA = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(DOSYA), '..');
const KATLAR = [1, 2, 3], ID = (n) => `ic_magara_${n}`;

const SINIR = 5;                 // % takilan - her katta her tur icin; asilirsa neden bulunur, sinir gevsetilmez
const YETISEN = 94;              // % - yururken izini kaybedenler cogalirsa da belli olsun
const EN_AZ = 30;                // her turden en az bu kadar kovalama olculmus olmali
const DENEME = 300;              // her turden bu kadar kovalama denenir
const KOVALAMA_TICK = 400;       // 20 sn'de ne yetisen ne birakan canavar takilmistir
const DONUS_TICK = 1200;         // 60 sn: engelsiz yuruyen en yavas canavar bile coktan evindedir

/** hepsi: kattaki butun canavarlar uyanik. izli: oyuncu oraya yuruyerek geldi, arkasinda izi var. */
const KOSULLAR = {
  'hepsi uyanik': { hepsi: true, izli: true },
  'tek basina': { hepsi: false, izli: true },
  'yeni gelen': { hepsi: true, izli: false },          // kapidan simdi cikmis: yalniz yazilir, sinanmaz
};
const SINANAN = ['hepsi uyanik', 'tek basina'];
/** yerinde: izini kaybetti ama son 3 sn'de bir karo bile gitmedi. */
const TAKILAN = ['takili', 'ulasamadi', 'yerinde'], SONUCLAR = ['yetisti', ...TAKILAN, 'kaybetti', 'tasma'];

/* ------------------------------------------------------------------ dunya ve oyuncu */
/** Butun acik sahneleriyle dunya; saat elle ilerler, zar tohumludur. Sunucunun gunlugu (hava, sahne) susturulur. */
function dunyaKur() {
  let simdi = 1e9, tohum = 7;
  Date.now = () => simdi;
  Math.random = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
  console.log = () => {};
  const content = new Content(ROOT), world = new World(content, ROOT, {}).load();
  world.lastSaveAt = Infinity;                         // veritabani acik degil, kaydetmeye kalkmasin
  return { content, world, ilerle: () => (simdi += TICK_MS) };
}

const canavarlari = (s) => [...s.entities.values()].filter((e) => e instanceof Mob);

/** Olmeyen, acikmayan oyuncu. Yurumesi testten (`adim`), izi, karanligi ve sisi sunucunun kendi _tickPlayer'indan. */
function oyuncuKoy(s, content) {
  const p = s.addPlayer(new Player({
    session: { send() {}, sendRaw() {} }, inventory: new Inventory(content), skills: new Skills(content), appearance: {},
    character: { id: 1, player_id: 1, name: 'Olcu', x: s.startPoint.x, y: s.startPoint.y },
  }));
  const asil = s._tickPlayer.bind(s);
  s._tickPlayer = (o, dtMs, now) => { o.adim?.(dtMs / 1000); o.hp = 1e9; o.hunger = o.maxHunger; asil(o, dtMs, now); };
  return p;
}

/** Oyuncunun durabildigi kareler (b * W + a) ve aralarindaki en kisa yollar. Cikis gecidinin ici sayilmaz. */
function yollar(s) {
  const { map } = s, W = map.width, H = map.height;
  const orta = (i) => ({ x: (i % W) * K + 8, y: Math.floor(i / W) * K + 12 });
  const kare = ({ x, y }) => Math.floor(y / K) * W + Math.floor(x / K);
  const acik = Uint8Array.from({ length: W * H }, (_, i) => {
    const { x, y } = orta(i);
    return !map.isSolidTile(i % W, Math.floor(i / W)) && !s.collider.blocked(...footRect(x, y, PLAYER_HITBOX), null, true)
      && !map.walkPortals.some((g) => g.contains(x, y)) ? 1 : 0;
  });
  /** `bas` karesinden yurunen kareler, yakindan uzaga; arasi(a, b): a-b karo uzaktakiler; yol(i): i'den bas'a noktalar. */
  const yay = (bas) => {
    const uzak = new Int32Array(W * H).fill(-1), once = new Int32Array(W * H).fill(-1), sira = [bas];
    uzak[bas] = 0;
    for (let i = 0; i < sira.length; i++) {
      for (const d of [-1, 1, -W, W]) {
        const v = sira[i] + d;
        if (acik[v] && uzak[v] < 0) { uzak[v] = uzak[sira[i]] + 1; once[v] = sira[i]; sira.push(v); }
      }
    }
    return {
      arasi: (a, b) => sira.filter((i) => uzak[i] >= a && uzak[i] <= b),
      yol: (i) => { const n = []; for (let v = i; v >= 0; v = once[v]) n.push(orta(v)); return n; },
    };
  };
  return { acik: [...acik.keys()].filter((i) => acik[i]), orta, kare, yay };
}

/** Oyuncuyu noktalarin ilkine koyar, otekilerden yurutur. @returns {() => boolean} vardi mi */
function yurut(s, p, noktalar) {
  Object.assign(p, noktalar[0]);
  s._indexChunk(p);
  let i = 1;
  p.adim = (sn) => {
    for (let yol = PLAYER_SPEED * sn; yol > 0 && i < noktalar.length;) {
      const h = noktalar[i], d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d <= yol) { p.x = h.x; p.y = h.y; yol -= d; i++; } else { p.x += (h.x - p.x) / d * yol; p.y += (h.y - p.y) / d * yol; yol = 0; }
    }
  };
  return () => i >= noktalar.length;
}

/* ------------------------------------------------------------------ 12.1 bir kat (kendi surecinde) */
/** @returns {{ turler: string[], olcu: { [kosul: string]: { [tur: string]: object } } }} */
function katiOlc(n) {
  const { content, world, ilerle } = dunyaKur(), s = world.scenes.get(ID(n)), Y = yollar(s), p = oyuncuKoy(s, content);
  const canavarlar = canavarlari(s), sec = (l) => l[Math.floor(Math.random() * l.length)];
  const adim = () => s.tick(TICK_MS, ilerle());
  const evine = (m) => { s._mobEveDon(m); m.nextThinkAt = Infinity; };      // Infinity: uyusuk, kimseyi fark etmez

  /** Canavarin evinden 2,5-4 karo otede gordugu kareler: kovalama oralarda baslar. */
  const gordugu = new Map(canavarlar.map((m) => [m, Y.acik.filter((i) => {
    const o = Y.orta(i), d = Math.hypot(o.x - m.homeX, o.y - m.homeY);
    return d > 40 && d < 68 && gorusAcik(s.map, o.x, o.y, m.homeX, m.homeY);
  })]));

  /** Bir kovalama ve donusu; canavar kovalamaya hic baslamadiysa null. */
  function kovalat(m, { hepsi, izli }) {
    canavarlar.forEach(evine);
    p.down = false;
    const { arasi, yol } = Y.yay(sec(gordugu.get(m)));
    const evineYakin = (i) => { const o = Y.orta(i); return Math.hypot(o.x - m.homeX, o.y - m.homeY) < m.leashRange * 0.8; };
    const gidis = yol(sec(arasi(14, 22).filter(evineYakin))).reverse();

    izSil(p);
    if (izli) for (const geldi = yurut(s, p, yol(sec(arasi(20, 40)))); !geldi();) adim();
    const durdu = yurut(s, p, gidis);
    for (const e of canavarlar) if (hepsi || e === m) e.nextThinkAt = 0;

    let sonuc = 'takili', kovaladi = false;
    const yerler = [], UC_SN = MOB_SIGHT_LOST_MS / TICK_MS;
    const yerinde = () => { const o = yerler.at(-UC_SN) ?? yerler[0]; return Math.hypot(m.x - o.x, m.y - o.y) < K; };
    for (let t = 0; t < KOVALAMA_TICK; t++) {
      const duruyor = durdu(), vurus = m.attackReadyAt;
      yerler.push({ x: m.x, y: m.y });
      adim();
      if (m.ai === 'chase') kovaladi = true;
      else if (kovaladi) {
        sonuc = m.homeDist() > m.leashRange - 20 ? 'tasma' : m.ulasamadi ? 'ulasamadi' : yerinde() ? 'yerinde' : 'kaybetti';
        break;
      }
      if (duruyor && m.attackReadyAt > vurus) { sonuc = 'yetisti'; break; }
    }
    if (!kovaladi) return null;
    const yer = (e) => `(${(e.x / K).toFixed(1)}, ${(e.y / K).toFixed(1)})`;
    return { sonuc, yer: `canavar ${yer(m)}, oyuncu ${yer(p)}`, ...dondur(m) };
  }

  /** Oyuncuyu kimse gormez, canavar evine yurur. Oyuncu yaninda durur: uyuyan yerdeki canavar evine atlardi. */
  function dondur(m) {
    for (const e of canavarlar) if (e !== m) evine(e);
    p.down = true;
    p.adim = () => { p.x = m.x; p.y = m.y; };
    if (m.ai !== 'return') s._mobGiveUp(m);
    let t = 0, engelsiz = null;
    for (; t < DONUS_TICK && m.ai === 'return'; t++) {
      adim();
      if (m.engelsiz) engelsiz ??= (t + 1) * TICK_MS;
    }
    return { evde: m.ai !== 'return' && m.homeDist() <= 4, donus: t * TICK_MS, engelsiz };
  }

  const olcu = {};
  for (const [ad, kosul] of Object.entries(KOSULLAR)) {
    olcu[ad] = {};
    for (const tur of new Set(canavarlar.map((m) => m.def.id))) {
      const suru = canavarlar.filter((m) => m.def.id === tur);
      const l = Array.from({ length: DENEME }, (_, i) => kovalat(suru[i % suru.length], kosul)).filter(Boolean);
      const say = (f) => l.filter(f).length;
      olcu[ad][tur] = {
        birey: suru.length, deneme: l.length, ...Object.fromEntries(SONUCLAR.map((k) => [k, say((r) => r.sonuc === k)])),
        evsiz: say((r) => !r.evde), donus: Math.max(...l.map((r) => r.donus)), engelsiz: say((r) => r.engelsiz !== null),
        // Eve varana ya da engelsiz yurumeye baslayana kadar gecen en uzun sure
        kendi: Math.max(...l.map((r) => r.engelsiz ?? r.donus)),
        ornek: l.filter((r) => r.sonuc !== 'yetisti' || !r.evde).map((r) => `${r.sonuc}: ${r.yer}`),
      };
    }
  }
  // Turler haritadan: sahnede dogmayan tur (karanlik olmayan yerde iskelet) sessizce eksik kalmasin
  return { turler: [...new Set(s.map.spawns.map((o) => o.kind).filter((k) => content.mobs[k]))], olcu };
}

/* ------------------------------------------------------------------ 12.2 tick suresi */
/** @returns {{ bos: Sure, katlar: (Sure & { canavar: number, kovalayan: number })[] }} Sure: { medyan, p99 } ms */
function hiziOlc() {
  const { content, world, ilerle } = dunyaKur();
  /** Sunucunun butun tick'i. Snapshot iki tick'te birdir: ikisi birlikte olculur, yarisi alinir. */
  const olc = (kac, once = () => {}) => {
    const l = Array.from({ length: kac }, () => {
      let ms = 0;
      for (let i = 0; i < 2; i++) { once(); const now = ilerle(), t = performance.now(); world._step(TICK_MS, now); ms += performance.now() - t; }
      return ms / 2;
    }).sort((a, b) => a - b);
    return { medyan: l[l.length >> 1], p99: l[Math.floor(l.length * 0.99)] };
  };
  olc(1000);
  const bos = olc(3000);

  const katlar = KATLAR.map((n) => {
    const s = world.scenes.get(ID(n)), Y = yollar(s), p = oyuncuKoy(s, content), canavarlar = canavarlari(s);
    // Hepsi oyuncunun cevresinde, tasmasiz: gercekte bu kadari bir araya gelmez, en agir hal budur
    const meydan = Y.yay(Y.kare(canavarlar[0])), yakin = meydan.arasi(2, 12), gezilen = meydan.arasi(0, 8);
    canavarlar.forEach((m, i) => {
      const { x, y } = Y.orta(yakin[Math.floor(i * yakin.length / canavarlar.length)]);
      Object.assign(m, { homeX: x, homeY: y, leashRange: Infinity });
      s._mobEveDon(m);
    });
    let varis = () => true, kovalayan = 0, sayilan = 0;
    const once = () => {
      if (varis()) varis = yurut(s, p, Y.yay(Y.kare(p)).yol(gezilen[Math.floor(Math.random() * gezilen.length)]).reverse());
      for (const m of canavarlar) { kovalayan += m.ai === 'chase' ? 1 : 0; sayilan++; m.ai = 'chase'; m.targetId = p.id; m.gorduAt = Date.now(); }
    };
    Object.assign(p, Y.orta(gezilen[0]));
    olc(300, once);
    kovalayan = sayilan = 0;
    const sure = olc(1500, once);
    s.removeEntity(p);
    return { ...sure, canavar: canavarlar.length, kovalayan: kovalayan / sayilan };
  });
  return { bos, katlar };
}

/* ------------------------------------------------------------------ sinama */
/** Kati kendi surecinde olcer; surec duserse hatasiyla. */
const surecte = (n) => new Promise((tamam) => {
  const c = fork(DOSYA, ['--kat', String(n)], { silent: true });
  let sonuc = null, hata = '';
  c.on('message', (m) => { sonuc = m; });
  c.stderr.on('data', (d) => { hata += d; });
  c.on('close', (kod) => tamam(sonuc ?? { turler: [], olcu: {}, hata: `surec ${kod} ile bitti ${hata.slice(0, 600)}` }));
});

async function sina() {
  let pass = 0, fail = 0;
  const ok = (ad, kosul, ayrinti = '') => {
    if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
    else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
  };
  console.log('=== MAGARADA KOVALAMA OLCUSU ===\n');
  const ornekli = process.argv.includes('--ornek'), t0 = performance.now(), katlar = await Promise.all(KATLAR.map(surecte));

  KATLAR.forEach((n, k) => {
    const { turler, olcu, hata } = katlar[k];
    ok(`12.1a kat ${n} olculdu, haritadaki her tur`, !hata && turler.length > 0 && SINANAN.every((ad) => turler.every((t) => olcu[ad][t])), hata || turler.join());
    for (const [ad, sonuc] of Object.entries(olcu)) {
      for (const [tur, o] of Object.entries(sonuc)) {
        const baslik = `kat ${n} ${ad}, ${tur}`, oran = (sayi) => 100 * sayi / o.deneme, sn = (v) => `${(v / 1000).toFixed(1)} sn`;
        const takilan = oran(TAKILAN.reduce((a, s) => a + o[s], 0)), yetisen = oran(o.yetisti);
        const ayrinti = `takilan %${takilan.toFixed(1)}, yetisen %${yetisen.toFixed(1)}; ${o.birey} canavar, ${o.deneme} kovalama: ${SONUCLAR.filter((s) => o[s]).map((s) => `${s} ${o[s]}`).join(', ')}`;
        if (ornekli) for (const s of o.ornek) console.log(`       ${baslik}: ${s}`);
        if (!SINANAN.includes(ad)) { console.log(`BILGI  ${baslik}: ${ayrinti}`); continue; }
        ok(`12.1b ${baslik}: takilan %${SINIR}'in altinda`, o.deneme >= EN_AZ && takilan < SINIR && yetisen >= YETISEN, ayrinti);
        ok(`12.1c ${baslik}: donen evine varir, en gec 8 sn'de engelsiz yurur`, o.deneme >= EN_AZ && o.evsiz === 0 && o.kendi <= MOB_DONUS_TOPLAM_MS + TICK_MS,
          `en uzun donus ${sn(o.donus)}; ${o.engelsiz} donus engelsiz bitti, en gec ${sn(o.kendi)}'de`);
      }
    }
  });
  const olcumSn = (performance.now() - t0) / 1000;

  const { log } = console, { bos, katlar: hizlar } = hiziOlc();
  console.log = log;
  const ms = (h) => `medyan ${h.medyan.toFixed(4)} ms, %99'u ${h.p99.toFixed(3)} ms altinda`;
  ok('12.2a Oyuncusuz sunucunun tick\'i 0,05 ms\'in altinda (magaranin uc kati acik)', bos.medyan < 0.05, ms(bos));
  hizlar.forEach((h, k) => ok(`12.2b kat ${KATLAR[k]} butun canavarlari birden kovalarken tick 1 ms'in altinda`, h.medyan < 1 && h.kovalayan > 0.9,
    `${ms(h)}; ${h.canavar} canavar, tick'lerin %${(100 * h.kovalayan).toFixed(0)}'inde kovaliyor`));

  console.log(`\n${pass} gecti, ${fail} kaldi  (olcum ${olcumSn.toFixed(1)} sn)`);
  process.exit(fail ? 1 : 0);
}

if (process.argv[2] === '--kat') process.send(katiOlc(Number(process.argv[3])), () => process.exit(0));
else await sina();
