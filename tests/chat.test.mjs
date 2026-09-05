/**
 * BLOK U - SOHBET KANALLARI, CANLI SUNUCUDA. IKI OYUNCUYLA.
 *
 * Kanallarin tek isi KIMIN DUYDUGU. O yuzden test taklit bir yonlendirici
 * yazmaz: iki gercek istemci baglanir, biri konusur, otekinin duyup
 * duymadigina bakilir.
 *
 *   A = konusan
 *   B = dinleyen (once yaninda, sonra uzakta, sonra baska sahnede)
 *
 * Ayristirma (parseChat) sunucu gerektirmez, o yuzden basta cevrimdisi
 * olarak sinaniyor.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { parseChat, CHANNELS, YAZILABILIR, PROXIMITY_RADIUS, WORLD_COOLDOWN_SEC } from '../shared/chat.js';
import { CHUNK_PX, AOI_CHUNK_RADIUS } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const BASE = (process.env.NAME || 'Chat').slice(0, 12);
const NAME_A = `${BASE}A`;
const NAME_B = `${BASE}B`;
const TICK_MS = 50;

let pass = 0, fail = 0;
const ok = (l, c, d = '') => {
  if (c) { pass++; console.log(`GECTI  ${l}${d ? `  (${d})` : ''}`); }
  else { fail++; console.log(`KALDI  ${l}  ${d}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('=== BLOK U - SOHBET KANALLARI ===\n');

/* ==========================================================================
 * 1) AYRISTIRMA  (sunucu gerekmez)
 * ========================================================================== */
console.log('--- komut ayristirma ---');

const p1 = parseChat('merhaba');
ok('1. Komutsuz satir PROXIMITY sayiliyor', p1.channel === 'local' && p1.text === 'merhaba');

const p2 = parseChat('/z bolgeye selam');
ok('2. /z bolge kanali', p2.channel === 'zone' && p2.text === 'bolgeye selam');

const p3 = parseChat('/world duyuru');
ok('3. /world dunya kanali', p3.channel === 'world' && p3.text === 'duyuru');

const p4 = parseChat('/w Ahmet gizli mesaj');
ok('4. /w hedefi ve metni ayiriyor',
  p4.channel === 'whisper' && p4.hedef === 'Ahmet' && p4.text === 'gizli mesaj',
  `hedef=${p4.hedef}, metin="${p4.text}"`);

/* Eksik yazilan komut SESSIZCE proximity'ye dusmemeli - oyuncu fisilti
 * sandigi seyi herkese soylemis olurdu. */
ok('5. Eksik /w reddediliyor (yanlislikla herkese gitmesin)', !!parseChat('/w Ahmet').hata);
ok('6. Bilinmeyen komut reddediliyor', !!parseChat('/bilinmeyen x').hata);
ok('7. Bos /z reddediliyor', !!parseChat('/z').hata);

/* Metinde gecen egik cizgi komut sanilmamali. */
const p8 = parseChat('yol 1/2 bitti');
ok('8. Metnin ICINDEKI egik cizgi komut degil', p8.channel === 'local' && p8.text === 'yol 1/2 bitti');

console.log('\n--- kanal tablosu ---');
ok('9. Dort yazilabilir kanal var', YAZILABILIR.length === 4, YAZILABILIR.join(', '));
const renkler = YAZILABILIR.map((k) => CHANNELS[k].color);
ok('10. Her kanalin AYRI rengi var', new Set(renkler).size === renkler.length, renkler.join(' '));
ok('11. Proximity komutsuz (varsayilan konusma)', CHANNELS.local.cmd === null);

/**
 * YARICAP EKRANDAN BUYUK OLMALI (kullanicinin istegi) ama oyuncunun ilgi
 * alaninin (AoI) ICINDE kalmali - gormedigin birini duymak tuhaf olurdu.
 * Gorunen alan ~640x360 dunya pikseli (renderer: ekran/3).
 */
ok('12. Proximity yaricapi ekrandan buyuk', PROXIMITY_RADIUS > 640,
  `${PROXIMITY_RADIUS} px, gorunen genislik ~640`);
ok('13. Proximity yaricapi AoI icinde (gormedigini duymuyorsun)',
  PROXIMITY_RADIUS <= CHUNK_PX * (AOI_CHUNK_RADIUS + 1),
  `${PROXIMITY_RADIUS} <= ${CHUNK_PX * (AOI_CHUNK_RADIUS + 1)}`);

/* ==========================================================================
 * 2) YONLENDIRME - GERCEK KOD, OLCULU MESAFELER
 *
 * Yaricapi canli sunucuda yuruyerek sinamak mumkun degil: 1024 px'e ulasmak
 * yetmis saniyeden fazla suruyor (harita engelli, duz kosu ise yaramiyor).
 * Onun yerine GERCEK yonlendirme fonksiyonu (Session.prototype._chat) sahte
 * bir sahneye baglanip kosturuluyor - taklit bir yonlendirici yazilmiyor.
 * Boylece mesafeyi tam olarak biz veriyoruz.
 * ========================================================================== */
console.log('\n--- yonlendirme (olculu mesafeler) ---');
{
  const { Session } = await import('../server/net/session.js');

  /** Verilen mesafedeki bir dinleyiciyle sahte sahne kurar. */
  function kur(mesafe) {
    const alinan = { A: [], B: [] };
    const oyuncu = (ad, x) => ({
      name: ad, x, y: 0,
      session: { send: (t, p) => { if (t === 'chat') alinan[ad].push(p); } },
    });
    const A = oyuncu('A', 0);
    const B = oyuncu('B', mesafe);
    const scene = {
      players: new Map([[1, A], [2, B]]),
      broadcast: (t, p) => { if (t === 'chat') { alinan.A.push(p); alinan.B.push(p); } },
    };
    /* Gonderenin kendi oturumu: _chat 'this' uzerinden send cagiriyor. */
    const oturum = {
      send: A.session.send,
      ctx: { world: { scenes: new Map([['s', scene]]), playerByName: (n) => (n.toLowerCase() === 'b' ? B : null) } },
      _chat: Session.prototype._chat,
    };
    return { oturum, scene, A, B, alinan };
  }

  /* Tam sinirin ICINDE duyulur. */
  const yakin = kur(PROXIMITY_RADIUS - 1);
  yakin.oturum._chat(yakin.A, yakin.scene, 'duy beni');
  ok('14. Yaricapin bir piksel ICINDE duyuluyor', yakin.alinan.B.length === 1,
    `${PROXIMITY_RADIUS - 1} px`);

  /* Tam sinirin DISINDA duyulmaz - asil kontrol bu. */
  const uzak = kur(PROXIMITY_RADIUS + 1);
  uzak.oturum._chat(uzak.A, uzak.scene, 'duyma beni');
  ok('15. Yaricapin bir piksel DISINDA duyulmuyor', uzak.alinan.B.length === 0,
    `${PROXIMITY_RADIUS + 1} px`);

  /* Bolge kanali mesafe tanimaz - ayni sahnedeki herkes duyar. */
  const bolge = kur(PROXIMITY_RADIUS * 5);
  bolge.oturum._chat(bolge.A, bolge.scene, '/z cok uzaktakine');
  ok('16. /z mesafe tanimiyor', bolge.alinan.B.length === 1,
    `${PROXIMITY_RADIUS * 5} px uzakta bile duyuyor`);

  /* Fisilti da mesafe tanimaz. */
  const fisilti = kur(PROXIMITY_RADIUS * 5);
  fisilti.oturum._chat(fisilti.A, fisilti.scene, '/w B ozel');
  ok('17. Fisilti mesafe tanimiyor',
    fisilti.alinan.B.some((c) => c.text === 'ozel' && c.channel === 'whisper'));
}

/* ==========================================================================
 * 3) CANLI SUNUCU
 * ========================================================================== */
class Client {
  constructor(name) {
    this.name = name;
    this.self = null; this.sceneId = null; this.seq = 0;
    this.chats = [];
  }

  send(t, p = {}) { this.ws.send(JSON.stringify({ ...p, t })); }

  connect() {
    return new Promise((resolve, reject) => {
      this.chats.length = 0;
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      this.ws.onopen = () => this.send('hello', { v: 1, name: this.name, appearance: {} });
      this.ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data.toString());
        if (m.t === 'welcome') {
          this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y };
          resolve(m);
        } else if (m.t === 'self') { this.self = { x: m.x, y: m.y }; }
        else if (m.t === 'sceneChange') { this.sceneId = m.scene.id; this.self = { x: m.you.x, y: m.you.y }; }
        else if (m.t === 'chat') this.chats.push(m);
      };
      this.ws.onerror = () => reject(new Error(`${this.name}: baglanilamadi`));
    });
  }

  disconnect() { return new Promise((r) => { this.ws.onclose = () => r(); this.ws.close(); }); }

  /** Belirli bir yone TICK sayisi kadar yuru (engel varsa takilir, sorun degil). */
  async yuru(dx, dy, tick) {
    for (let i = 0; i < tick; i++) {
      this.seq++;
      this.send('input', {
        seq: this.seq, dt: TICK_MS,
        l: dx < 0 ? 1 : 0, r: dx > 0 ? 1 : 0, u: dy < 0 ? 1 : 0, d: dy > 0 ? 1 : 0, run: 1,
      });
      await sleep(TICK_MS);
    }
  }

  /** Bu oyuncunun duydugu, verilen metni tasiyan mesaj. */
  duydu(metin) { return this.chats.find((c) => c.text === metin) || null; }
  temizle() { this.chats.length = 0; }
}

const A = new Client(NAME_A);
const B = new Client(NAME_B);

try {
  await A.connect();
  await B.connect();
  await sleep(400);

  console.log('\n--- yan yana ---');
  A.temizle(); B.temizle();
  A.send('chat', { text: 'yanindayim' });
  await sleep(400);
  ok('18. Yakindaki oyuncu proximity mesajini DUYUYOR', !!B.duydu('yanindayim'));
  ok('19. Konusan kendi mesajini goruyor', !!A.duydu('yanindayim'),
    'yoksa ne yazdigini goremezdi');
  ok('20. Mesaj proximity kanaliyla geliyor', B.duydu('yanindayim')?.channel === 'local');

  /* --- Uzaklasan oyuncu ---
   * Yaricabin KENDISI yukarida olculu mesafeyle sinandi (14-15): canli
   * sunucuda 1024 px'e yurumek yetmis saniyeden fazla suruyor, cunku duz
   * kosu haritadaki engellere takiliyor. Burada onemli olan BOLGE
   * kanalinin mesafeden etkilenmemesi. */
  console.log('\n--- uzaklasan oyuncu ---');
  await B.yuru(1, 0, 100);
  const mesafe = Math.hypot(B.self.x - A.self.x, B.self.y - A.self.y);

  A.temizle(); B.temizle();
  A.send('chat', { text: '/z bolgeye duyuru' });
  await sleep(400);
  ok('21. Uzaklasan oyuncu /z mesajini DUYUYOR', !!B.duydu('bolgeye duyuru'),
    `${Math.round(mesafe)} px uzakta`);
  ok('22. /z mesaji bolge kanaliyla geliyor', B.duydu('bolgeye duyuru')?.channel === 'zone');

  /* --- Fisilti: mesafe tanimaz --- */
  console.log('\n--- fisilti ---');
  A.temizle(); B.temizle();
  A.send('chat', { text: `/w ${NAME_B} sana ozel` });
  await sleep(400);
  ok('23. Fisilti hedefine ulasiyor', !!B.duydu('sana ozel'));
  ok('24. Fisilti fisilti kanaliyla geliyor', B.duydu('sana ozel')?.channel === 'whisper');
  ok('25. Gonderen de kendi fisiltisini goruyor (kime yazdigi belli)',
    A.duydu('sana ozel')?.giden === true && A.duydu('sana ozel')?.to === NAME_B,
    `to=${A.duydu('sana ozel')?.to}`);

  /* Buyuk/kucuk harf ayirmamali - "/w ahmet" da ulasmali. */
  A.temizle(); B.temizle();
  A.send('chat', { text: `/w ${NAME_B.toLowerCase()} kucuk harfle` });
  await sleep(400);
  ok('26. Fisilti buyuk/kucuk harf ayirmiyor', !!B.duydu('kucuk harfle'));

  A.temizle();
  A.send('chat', { text: '/w YokBoyleBiri merhaba' });
  await sleep(400);
  ok('27. Cevrimici olmayana fisilti uyari veriyor',
    A.chats.some((c) => c.channel === 'system' && c.text.includes('cevrimici degil')),
    A.chats.map((c) => c.text).join(' | '));

  /* --- Dunya kanali ve bekleme suresi --- */
  console.log('\n--- dunya kanali ---');
  A.temizle(); B.temizle();
  A.send('chat', { text: '/world herkese duyuru' });
  await sleep(400);
  ok('28. /world mesaji herkese gidiyor', !!B.duydu('herkese duyuru'));
  ok('29. /world dunya kanaliyla geliyor', B.duydu('herkese duyuru')?.channel === 'world');

  A.temizle();
  A.send('chat', { text: '/world ikinci duyuru' });
  await sleep(400);
  ok('30. Ard arda /world engelleniyor (spam kalkani)',
    !B.duydu('ikinci duyuru')
    && A.chats.some((c) => c.channel === 'system' && c.text.includes('saniye')),
    A.chats.map((c) => c.text).join(' | '));
  ok('31. Bekleme suresi oyuncuya SAYIYLA soyleniyor',
    A.chats.some((c) => /\d+ saniye/.test(c.text)));

  /* Bekleme suresi bittikten sonra tekrar gitmeli. Testi 15 saniye
   * bekletmemek icin sadece SURENIN makul oldugunu dogruluyoruz -
   * gercek sayac yukarida zaten calisti. */
  ok('32. Bekleme suresi sohbeti oldurmeyecek kadar kisa',
    WORLD_COOLDOWN_SEC >= 5 && WORLD_COOLDOWN_SEC <= 60, `${WORLD_COOLDOWN_SEC} sn`);
} finally {
  await A.disconnect?.().catch(() => {});
  await B.disconnect?.().catch(() => {});
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
