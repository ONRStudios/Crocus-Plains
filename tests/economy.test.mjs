/**
 * BLOK B4 - para dongusu ve ulasim testi.
 *
 * BLOK D: "Para girisi: NPC satin alimlari. Para cikisi: ... yolculuk ucreti."
 * Bu test zincirin tamamini yuruyor:
 *   agac kes -> kutugu tuccara sat -> akce kazan -> at arabasiyla yolculuk yap
 *
 * KISAYOL: en yakin durak gorus disinda; karakter cikisken veritabaninda
 * duragin yanina konuyor (fishing gibi). Sinanan sey yuruyus degil YOLCULUK.
 *
 * Ayrica ANTI-CHEAT: uzaktan yolculuk, fiyat uydurma, parasiz yolculuk.
 */
import fs from 'node:fs';
import { npcBuyPrice } from '../shared/formulas.js';
// Fiyat GERCEK sunucu kodundan okunur - testte ikinci bir formul olmasin
import { sellPriceOf } from '../server/game/shop.js';
import { Content } from '../server/content/content.js';

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { sahneleriAyir } from '../server/content/content.js';
import { EXTRA_SPAWNS, spawnAyak } from '../server/game/spawns.js';
import { acikHarita, baslangic, zon } from './_harita.mjs';
import { izgara, yolBul } from './_yol.mjs';
/** Proje koku - testin nereden calistirildigindan bagimsiz. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const NAME = process.env.NAME || 'ParaTest';
const TICK_MS = 50, TS = 16;

const readMap = (rel) => JSON.parse(fs.readFileSync(`${ROOT}/${rel}`, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(`${ROOT}/data/${f}`, 'utf8'));

const TRAVEL = readData('travel.json');
const ITEMS = Object.fromEntries(readData('items.json').items.map((i) => [i.id, i]));
const NODES = Object.fromEntries(readData('resource_nodes.json').nodes.map((n) => [n.id, n]));
const CONFIG = JSON.parse(fs.readFileSync(`${ROOT}/config/server.config.json`, 'utf8'));
const DB_PATH = path.join(ROOT, process.env.DB_FILE || CONFIG.db.file);

let ws = null, characterId = null;
const send = (t, p = {}) => ws.send(JSON.stringify({ ...p, t }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let self = null, sceneId = null, seq = 0, coins = null;
let inv = [], equip = {}, shopMenu = null, travelMenu = null, dialogNode = null;
const entities = new Map();
const errors = [];
let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};

function mesaj(ev) {
  const m = JSON.parse(ev.data.toString());
  switch (m.t) {
    case 'welcome': sceneId = m.scene.id; self = { x: m.you.x, y: m.you.y }; characterId = m.you.characterId; break;
    case 'sceneChange': sceneId = m.scene.id; self = { x: m.you.x, y: m.you.y }; entities.clear(); break;
    case 'self': self = { x: m.x, y: m.y }; if (m.coins !== undefined) coins = m.coins; break;
    case 'inventory': inv = m.slots || []; equip = m.equip || {}; break;
    case 'dialog': dialogNode = m.node; break;
    case 'shop': shopMenu = m; break;
    case 'travel': travelMenu = m; break;
    case 'error': errors.push(m.code); break;
    case 'snapshot':
      for (const a of m.add || []) entities.set(a.id, a);
      for (const u of m.upd || []) Object.assign(entities.get(u.id) || {}, u);
      for (const d of m.del || []) entities.delete(d);
      break;
  }
}

async function baglan() {
  entities.clear(); travelMenu = null; errors.length = 0;
  ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  ws.onmessage = mesaj;
  await new Promise((r) => { ws.onopen = r; });
  send('hello', { v: 1, name: NAME, appearance: {} });
  await sleep(1000);
}

/** Cikis yap, karakter satirini degistir, yeniden gir (sunucu cikista kaydeder, sonra yazilir). */
async function yenidenGir(alanlar) {
  await new Promise((r) => { ws.onclose = r; ws.close(); });
  await sleep(500);
  const db = new DatabaseSync(DB_PATH);
  try {
    const adlar = Object.keys(alanlar);
    db.prepare(`UPDATE characters SET ${adlar.map((a) => `${a} = ?`).join(', ')} WHERE id = ?`)
      .run(...adlar.map((a) => alanlar[a]), characterId);
  } finally { db.close(); }
  await baglan();
}

/* --- yol bulma (biyom testindekiyle ayni) ------------------------------ */
const bfs = yolBul;
async function stepToward(px, py, maxTicks = 70) {
  const bas = sceneId;
  for (let i = 0; i < maxTicks; i++) {
    if (sceneId !== bas) return true;
    const dx = px - self.x, dy = py - self.y;
    if (Math.hypot(dx, dy) < 5) return true;
    seq++;
    send('input', { seq, dt: TICK_MS, l: dx < -2 ? 1 : 0, r: dx > 2 ? 1 : 0, u: dy < -2 ? 1 : 0, d: dy > 2 ? 1 : 0, run: 0 });
    await sleep(TICK_MS);
  }
  return false;
}
async function walkTo(px, py) {
  const bas = sceneId;
  const yol = bfs(sceneId, Math.floor(self.x / TS), Math.floor(self.y / TS), Math.floor(px / TS), Math.floor(py / TS));
  if (!yol) return false;
  /* ADIM 2 TILE: stepToward iki ara nokta arasinda DUZ gider, engelden kacinmaz.
   * Daha genis atlamalarda bu duz cizgi, BFS'in dolandigi bir engelin kosesini
   * kesip oyuncuyu ona yaslayabiliyor - sehre mesale direkleri eklendikten
   * sonra tam bu yasandi (indoor ve landlord testleri yuruyemedi). */
  for (let i = 2; i < yol.length; i += 2) {
    if (sceneId !== bas) return true;
    await stepToward(yol[i][0] * TS + TS / 2, yol[i][1] * TS + TS / 2);
  }
  return stepToward(px, py);
}
const nearest = (t) => [...entities.values()].filter((e) => e.t === t)
  .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y))[0];

async function kos() {
  await baglan();

  console.log('=== BLOK B4 - PARA DONGUSU VE ULASIM ===\n');

  /* --- 1) Akce cuzdanda, cantada degil ------------------------------- */
  ok('1. Yeni karakter baslangic akcesiyle basliyor',
    coins === CONFIG.world.startingCoins, `coins=${coins}, beklenen=${CONFIG.world.startingCoins}`);
  ok('2. Akce CANTADA yer kaplamiyor (ESO modeli)',
    !inv.some((s) => s && s.item === 'coin'),
    `canta: ${inv.filter(Boolean).map((s) => s.item).join(', ')}`);

  /* --- 2) Hammadde topla -------------------------------------------- */
  // Yeni karakterin kesebilecegi agac (seviye 1): yeni Meadowbrook'ta en yakin agac cam ya da hus olabilir
  const agac = [...entities.values()].filter((e) => e.t === 'node' && e.k?.startsWith('tree_') && e.s === 'full'
    && (NODES[e.k]?.reqLevel ?? 1) <= 1)
    .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y))[0];
  if (agac) {
    await walkTo(agac.x, agac.y + 20);
    send('interact', { targetId: agac.id });
    await sleep(4000);                                   // toplama + otomatik tekrar
  }
  const kutuk = inv.filter(Boolean).find((s) => s.item.startsWith('log_'));
  ok('3. Agac kesildi, kutuk cantaya girdi', !!kutuk, kutuk ? `${kutuk.qty} x ${kutuk.item}` : 'kutuk yok');

  /* --- 3) Tuccara sat: PARA GIRISI ----------------------------------- */
  const kapi = zon('door_general_shop');
  await walkTo(kapi.x, kapi.y + 32);
  await walkTo(kapi.x, kapi.y + 10);
  send('usePortal', { id: kapi.id });
  await sleep(900);
  ok('4. Bakkala girildi', sceneId === 'indoor_general_shop', `sahne=${sceneId}`);

  await sleep(500);
  const tuccar = nearest('npc');
  if (tuccar) {
    await walkTo(tuccar.x, tuccar.y + 20);
    send('interact', { targetId: tuccar.id });
    await sleep(500);
    send('dialog', { npcId: tuccar.id, option: 0 });
    await sleep(600);
  }
  ok('5. Dukkan menusu acildi', !!shopMenu, shopMenu ? `${shopMenu.sells.length} satilik, ${shopMenu.buys.length} alinan` : '');
  ok('6. Alis fiyatlari SUNUCUDAN geliyor (istemci hesaplamiyor)',
    !!shopMenu && shopMenu.buys.every((b) => typeof b.price === 'number' && b.price > 0),
    shopMenu ? shopMenu.buys.slice(0, 3).map((b) => `${b.item}=${b.price}`).join(', ') : '');

  const oncekiAkce = coins;
  const satSlot = inv.findIndex((s) => s && s.item.startsWith('log_'));
  const satAdet = satSlot >= 0 ? inv[satSlot].qty : 0;
  /* Oran SABIT YAZILMAZ - paylasilan fonksiyondan gelir. Eskiden burada
   * 0.6 yaziliydi; oran degisince test "sunucu yanlis hesapladi" der ve
   * sucu yanlis yere atardi. */
  const beklenenKazanc = satSlot >= 0
    ? npcBuyPrice(ITEMS[inv[satSlot].item].value ?? 0) * satAdet : 0;

  if (satSlot >= 0) { send('sell', { npcId: tuccar.id, slot: satSlot, qty: satAdet }); await sleep(700); }
  ok('7. PARA GIRISI: kutuk satildi, akce arttı',
    satSlot >= 0 && coins === oncekiAkce + beklenenKazanc,
    `${oncekiAkce} -> ${coins} (beklenen +${beklenenKazanc})`);

  /* GENEL DUKKAN HER SEYI ALIR, HER KADEMEDE.
   *
   * Kural degisti: master prompt "idare sadece T1 alip satar" diyordu ama
   * ust kademe bir esyayi hicbir yere satamamak oyuncuyu pazar acilana
   * kadar kilitliyordu. Simdi idare bir cikis kapisi - ama KOTU bir kapi:
   * kademe yukseldikce odedigi oran duser (shared/formulas.js -> NPC_TIER_DECAY), o
   * yuzden oyuncu pazarinda satmak hep daha karli.
   *
   * SATMA tarafi degismedi: idare hala sadece T1 satar. */
  errors.length = 0;
  const ekmekSlot = inv.findIndex((s) => s && s.item === 'bread');
  const ekmekOnce = coins;
  send('sell', { npcId: tuccar.id, slot: ekmekSlot, qty: 1 });
  await sleep(500);
  ok('8. Genel dukkan listesinde olmayani da ALIR (her kademe)',
    ekmekSlot >= 0 && !errors.includes('not_sold') && coins > ekmekOnce,
    `slot ${ekmekSlot}: ${ekmekOnce} -> ${coins} akce${errors.length ? ' / ' + errors.join(', ') : ''}`);

  /* Ust kademe DAHA UCUZA alinir - oyuncu pazarinin degeri korunsun. */
  const icerik = new Content(ROOT);
  const oran = (id) => {
    const d = ITEMS[id];
    return d ? sellPriceOf(icerik, id) / (d.value || 1) : 0;
  };
  const t1 = Object.values(ITEMS).find((d) => (d.tier ?? 1) === 1 && d.value > 5);
  const t2 = Object.values(ITEMS).find((d) => (d.tier ?? 1) >= 2 && d.value > 5);
  ok('8b. Ust kademede idarenin odedigi ORAN daha dusuk',
    !t1 || !t2 || oran(t2.id) < oran(t1.id),
    t1 && t2 ? `T${t1.tier} %${Math.round(oran(t1.id) * 100)} / T${t2.tier} %${Math.round(oran(t2.id) * 100)}` : 'esya bulunamadi');

  /* --- 4) Disari cik, istasyona git ---------------------------------- */
  const cikis = readMap('assets/maps/indoor_general_shop.tmj').layers.find((l) => l.name === 'zones')
    .objects.find((o) => o.name === 'exit_door');
  await walkTo(cikis.x + cikis.width / 2, cikis.y + cikis.height / 2);
  await sleep(800);
  ok('9. Disari cikildi', sceneId === 'meadowbrook', `sahne=${sceneId}`);

  /* --- 4b) PARA CIKISI: ONARIM (BLOK D4) ------------------------------
   * Agac keserken balta yiprandi. Demirci onu para karsiligi yeniler. */
  const demirciKapi = zon('door_smithy');
  await walkTo(demirciKapi.x, demirciKapi.y + 32);
  await walkTo(demirciKapi.x, demirciKapi.y + 10);
  send('usePortal', { id: demirciKapi.id });
  await sleep(900);
  ok('9b. Demirciye girildi', sceneId === 'indoor_smithy', `sahne=${sceneId}`);

  await sleep(400);
  const yipranmis = equip.mainhand?.dur;
  const demirci = [...entities.values()].filter((e) => e.t === 'npc' && e.n?.includes('Demirci'))[0];
  let onarimUcreti = 0;
  if (demirci) {
    await walkTo(demirci.x, demirci.y + 20);
    send('interact', { targetId: demirci.id });
    await sleep(400);
    // Diyalogdaki "Aletimi onar" secenegi
    const onarIdx = (dialogNode?.options || []).findIndex((o) => /onar/i.test(o.text));
    send('dialog', { npcId: demirci.id, option: onarIdx });
    await sleep(500);
  }
  const teklifMetni = dialogNode?.text || '';
  const teklifSecenek = (dialogNode?.options || [])[0]?.text || '';
  onarimUcreti = Number((teklifSecenek.match(/(\d+)/) || [])[1] || 0);
  ok('10. Onarim teklifi geldi (fiyati SUNUCU hesapladi)',
    onarimUcreti > 0, `${teklifSecenek} | ${teklifMetni.slice(0, 40)}`);

  const akceOnarimOnce = coins;
  send('dialog', { npcId: demirci.id, option: 0 });
  await sleep(600);
  ok('11. PARA CIKISI: onarim ucreti dusuldu',
    coins === akceOnarimOnce - onarimUcreti, `${akceOnarimOnce} -> ${coins}`);
  ok('12. Alet yenilendi',
    equip.mainhand?.dur > yipranmis, `${yipranmis} -> ${equip.mainhand?.dur}`);

  const cikisDemirci = readMap('assets/maps/indoor_smithy.tmj').layers.find((l) => l.name === 'zones')
    .objects.find((o) => o.name === 'exit_door');
  await walkTo(cikisDemirci.x + cikisDemirci.width / 2, cikisDemirci.y + cikisDemirci.height / 2);
  await sleep(800);

  await sleep(500);

  /* --- 4c) Duraga gec -------------------------------------------------- */
  const kasaba = baslangic();
  const uzaklik = (p) => Math.hypot(p.x - kasaba.x, p.y - kasaba.y);
  const duraklar = acikHarita().map.spawns.filter((s) => s.kind === 'station_coach')
    .map((s) => ({ ...spawnAyak(s), ad: s.props.label }))
    .sort((a, b) => uzaklik(a) - uzaklik(b));
  const durak = duraklar[0];
  /* Menzilin disinda ama gorus alaninda: uzaktan yolculuk da denensin. */
  await yenidenGir({ scene_id: 'meadowbrook', x: durak.x, y: durak.y + 96, coins: 40 });

  const durakBul = () => [...entities.values()].filter((e) => e.k === 'station_coach')
    .sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y))[0];
  const durakEnt = durakBul();
  ok('13. Ulasim duragi dunyada var',
    !!durakEnt && Math.hypot(durakEnt.x - durak.x, durakEnt.y - durak.y) < 2, durak.ad);

  /* --- 5) ANTI-CHEAT: uzaktan yolculuk ------------------------------- */
  errors.length = 0;
  send('travel', { stationId: durakEnt.id, stopId: durakEnt.id + 1 });
  await sleep(400);
  ok('14. ANTI-CHEAT: uzaktan yolculuk reddedildi', errors.includes('too_far'), errors.join(', '));

  /* --- 6) Menu ------------------------------------------------------- */
  await walkTo(durakEnt.x, durakEnt.y + 18);
  send('interact', { targetId: durakEnt.id });
  await sleep(600);
  ok('15. Ulasim menusu acildi', !!travelMenu, travelMenu?.name);
  ok('16. Iki hat var (sehir ici / sehir disi)',
    travelMenu?.lines?.length === 2, travelMenu?.lines?.map((l) => l.name).join(' + '));
  ok('17. Hatlarin AYRI resmi var (istasyon ayni, menu farkli)',
    travelMenu?.lines?.[0]?.image !== travelMenu?.lines?.[1]?.image,
    travelMenu?.lines?.map((l) => l.image).join(' / '));
  const cityLine = travelMenu?.lines?.find((l) => l.id === 'city');
  const roadLine = travelMenu?.lines?.find((l) => l.id === 'road');
  const sehirIci = cityLine?.stops || [];
  ok('18. Sehir ici: binilen disindaki 4 durak, hepsi 3 akce',
    TRAVEL.prices.city === 3 && duraklar.length === 5 && sehirIci.length === 4
    && sehirIci.every((s) => s.price === 3 && s.stopId !== durakEnt.id),
    sehirIci.map((s) => `${s.name}=${s.price}`).join(', '));
  ok('19. Ayni sahnedeki duraklar sehir ici hattinda',
    sehirIci.length === 4 && sehirIci.every((s) => s.sceneId === 'meadowbrook'), `${sehirIci.length} durak`);
  ok('20. Karavan hatti bos (baska acik sahnede durak yok)',
    !!roadLine && roadLine.stops.length === 0, roadLine?.stops.map((s) => s.name).join(', '));

  /* --- 7) PARA CIKISI: sehir ici yolculuk ---------------------------- */
  const akceOnce = coins, yerOnce = { ...self };
  const hedef = sehirIci[0];
  send('travel', { stationId: durakEnt.id, stopId: hedef?.stopId });
  await sleep(900);
  ok('21. PARA CIKISI: sehir ici yolculuk yapildi, ucret dusuldu',
    coins === akceOnce - TRAVEL.prices.city,
    `${akceOnce} -> ${coins} (${hedef?.name})`);
  ok('22. Ayni sahne icinde tasindi (at arabasi)',
    sceneId === 'meadowbrook' && Math.hypot(self.x - yerOnce.x, self.y - yerOnce.y) > 100,
    `${Math.hypot(self.x - yerOnce.x, self.y - yerOnce.y).toFixed(0)} px`);

  const ayir = sahneleriAyir(readData('scenes.json'));
  const digerleri = ayir.acik.filter((s) => s.id !== 'meadowbrook');
  const durakli = digerleri.filter((s) => [...acikHarita(s.id).map.spawns, ...(EXTRA_SPAWNS[s.id] || [])]
    .some((o) => o.kind === 'station_coach')).map((s) => s.id);
  ok('23. Baska acik sahnede durak yok', digerleri.length > 0 && durakli.length === 0,
    durakli.join(', ') || `${digerleri.length} sahne bakildi`);

  /* --- 8) Parasiz yolculuk -------------------------------------------- */
  await yenidenGir({ coins: 0 });
  const durak2 = durakBul();
  await walkTo(durak2.x, durak2.y + 18);
  send('interact', { targetId: durak2.id });
  await sleep(600);
  const parasizHedef = travelMenu?.lines?.find((l) => l.id === 'city')?.stops[0];
  const parasizOnce = { ...self };
  errors.length = 0;
  send('travel', { stationId: durak2.id, stopId: parasizHedef?.stopId });
  await sleep(600);
  ok('24. Parasiz yolculuk reddedildi',
    coins === 0 && !!parasizHedef && errors.includes('no_coins')
    && Math.hypot(self.x - parasizOnce.x, self.y - parasizOnce.y) < 2,
    errors.join(', ') || `${coins} akce, hata yok`);

  console.log(`\n${pass}/${pass + fail} gecti`);
  ws.close();
  process.exit(fail ? 1 : 0);
}

setTimeout(() => { console.log('\nZAMAN ASIMI'); process.exit(1); }, 180000);
await kos();
