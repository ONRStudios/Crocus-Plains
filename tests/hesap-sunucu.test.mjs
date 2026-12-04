/**
 * HESAP SISTEMI (Gorsel 2) - GERCEK SUNUCU, firebase modu.
 *
 * Kendi sunucusunu kurar (port 8096, ayri veritabani, test anahtari); sahte
 * Firebase belgeleri uretir ve giris akisini uctan uca dener: belge, karakter
 * ve ad kurallari. Ne olursa olsun sunucuyu kapatir, dosyalari siler.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';

import { anahtarCiftiUret, standartGovde, imzala } from './_belge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8096;
const PROJE = 'crocus-test';
const TEST_WEB = {
  FIREBASE_API_KEY: 'test-api-anahtari',
  FIREBASE_AUTH_DOMAIN: 'crocus-test.firebaseapp.com',
  FIREBASE_APP_ID: '1:0:web:test',
};
const DB = 'data/db/test-hesap.sqlite';
const DB_MUTLAK = path.join(ROOT, DB);

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  GECTI  ${name}`); }
  else { fail++; console.log(`  KALDI  ${name}${detail ? '  -> ' + detail : ''}`); }
}

function dosyalariSil(anahtarDosyasi) {
  for (const s of ['', '-wal', '-shm']) fs.rmSync(DB_MUTLAK + s, { force: true });
  if (anahtarDosyasi) fs.rmSync(anahtarDosyasi, { force: true });
}

async function ayakta() {
  try { return (await fetch(`http://127.0.0.1:${PORT}/status`)).ok; } catch { return false; }
}

function kapat(p) {
  return new Promise((resolve) => {
    if (!p || p.exitCode !== null) return resolve();
    const zorla = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gitti */ } resolve(); }, 5000);
    p.once('close', () => { clearTimeout(zorla); resolve(); });
    p.kill();
  });
}

/** Tek bir giris denemesi: hello yolla, ilk welcome ya da error cevabini dondur. */
function dene(token, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const zaman = setTimeout(() => { ws.terminate(); reject(new Error('cevap gelmedi')); }, 8000);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: 1, token, name, appearance: {} })));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.t === 'welcome' || m.t === 'error') {
        clearTimeout(zaman);
        ws.close();
        resolve(m);
      }
    });
    ws.on('error', (e) => { clearTimeout(zaman); reject(e); });
  });
}

const anahtarDosyasi = path.join(os.tmpdir(), `crocus-test-anahtar-${process.pid}.json`);
let sunucu = null;
let log = '';

try {
  dosyalariSil(anahtarDosyasi);
  const { ozelAnahtar, acikPem } = anahtarCiftiUret();
  fs.writeFileSync(anahtarDosyasi, JSON.stringify({ k1: acikPem }));
  const belge = (ek = {}) => imzala(standartGovde(PROJE, ek), { ozelAnahtar });

  sunucu = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DB_FILE: DB, AUTH_MODE: 'firebase',
      FIREBASE_PROJECT_ID: PROJE, FIREBASE_TEST_KEYS: anahtarDosyasi,
      /* Web ayarlari da ortamdan: test, depodaki config/server.config.json'da
       * gercek projenin degerleri olsa da olmasa da ayni sonucu vermeli. */
      ...TEST_WEB,
    },
  });
  sunucu.stdout.on('data', (d) => { log += d; });
  sunucu.stderr.on('data', (d) => { log += d; });
  let cikti = false;
  sunucu.on('exit', () => { cikti = true; });

  let kalkti = false;
  for (let i = 0; i < 80 && !cikti; i++) {
    if (await ayakta()) { kalkti = true; break; }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!kalkti) {
    console.log(`Sunucu ${PORT} portunda kalkmadi. Cikti:\n${log.trim() || '(cikti yok)'}`);
    throw new Error('sunucu kalkmadi');
  }

  /* 1 */
  {
    const c = await (await fetch(`http://127.0.0.1:${PORT}/auth-config`)).json();
    ok('1. /auth-config firebase ayarini verir, test anahtari yolu sizmaz',
      c.mode === 'firebase' && c.firebase?.projectId === PROJE
      && JSON.stringify(Object.keys(c).sort()) === JSON.stringify(['firebase', 'mode'])
      && JSON.stringify(Object.keys(c.firebase).sort()) === JSON.stringify(['apiKey', 'appId', 'authDomain', 'projectId']),
      JSON.stringify(c));
  }
  /* 2 */
  {
    const r = await dene(undefined, 'Ayşe');
    ok('2. Belge yok', r.t === 'error' && r.code === 'auth_failed' && r.message === 'Giriş belgesi eksik.', JSON.stringify(r));
  }
  /* 3 */
  {
    const r = await dene(belge({ email_verified: false }), 'Ayşe');
    ok('3. Doğrulanmamış e-posta', r.code === 'auth_failed' && r.message === 'E-posta adresin henüz doğrulanmadı.', JSON.stringify(r));
  }
  /* 4 */
  {
    const r = await dene(belge(), undefined);
    ok('4. Geçerli belge, ad yok -> need_character', r.code === 'need_character' && r.message === 'Karakterini oluştur.', JSON.stringify(r));
  }
  /* 4b: gecersiz ad */
  {
    const r = await dene(belge(), '!');
    ok('4b. Geçersiz ad -> need_character', r.code === 'need_character'
      && r.message === 'Geçersiz ad. 2-16 karakter, harf/rakam/boşluk kullan.', JSON.stringify(r));
  }
  /* 5 */
  {
    const r = await dene(belge(), 'Ayşe');
    ok('5. Geçerli belge + ad -> yeni karakter', r.t === 'welcome' && r.you?.isNew === true && r.you?.name === 'Ayşe', JSON.stringify(r).slice(0, 300));
  }
  /* 6 */
  {
    const r = await dene(belge(), 'Başkası');
    ok('6. Aynı uid, başka ad -> eski karakter', r.t === 'welcome' && r.you?.isNew === false && r.you?.name === 'Ayşe', JSON.stringify(r).slice(0, 300));
  }
  /* 7 */
  {
    const r = await dene(belge({ sub: 'uid-2', email: 'b@b.c' }), 'AYŞE');
    ok('7. Başka uid, AYŞE -> name_taken', r.code === 'name_taken' && r.message === 'Bu ad alınmış.', JSON.stringify(r));
  }
  /* 8 */
  {
    const r = await dene(belge({ sub: 'uid-2', email: 'b@b.c' }), 'ayşe');
    ok('8. Başka uid, ayşe -> name_taken', r.code === 'name_taken' && r.message === 'Bu ad alınmış.', JSON.stringify(r));
  }
  /* 9 */
  {
    const s = Math.floor(Date.now() / 1000);
    const r = await dene(belge({ iat: s - 7300, auth_time: s - 7300, exp: s - 3600 }), 'Ayşe');
    ok('9. Süresi geçmiş belge -> auth_temporary (istemci belgeyi yenileyip tekrar dener)',
      r.code === 'auth_temporary' && r.message === 'Oturumun süresi dolmuş, tekrar giriş yap.', JSON.stringify(r));
  }
  /* 10 */
  ok('10. Sunucu çıktısında TEST ANAHTARI uyarısı var', log.includes('TEST ANAHTARI'));
  /* 10b: web ayarlari ortamdan geldi -> /auth-config tam onlari verir, bos alan uyarisi yok.
   * (Bos alan uyarisinin kurali tests/hesap.test.mjs 9b'de; burada depodaki config'e
   * bagli kalmamak icin degerleri ortamdan veriyoruz.) */
  {
    const c = await (await fetch(`http://127.0.0.1:${PORT}/auth-config`)).json();
    ok('10b. Web ayarları ortamdan geliyor, boş alan uyarısı yok',
      c.firebase?.apiKey === TEST_WEB.FIREBASE_API_KEY && c.firebase?.authDomain === TEST_WEB.FIREBASE_AUTH_DOMAIN
      && c.firebase?.appId === TEST_WEB.FIREBASE_APP_ID && !/boş: tarayıcıda giriş çalışmaz/.test(log),
      JSON.stringify(c.firebase));
  }
  /* 11 */
  {
    const db = new DatabaseSync(DB_MUTLAK, { readOnly: true });
    const satir = db.prepare('SELECT auth_provider, email FROM players WHERE auth_uid = ?').get('uid-1');
    db.close();
    ok('11. players satırı', satir?.auth_provider === 'firebase' && satir?.email === 'a@b.c', JSON.stringify(satir));
  }
  /* 12 */
  {
    const a = await dene(belge({ sub: 'uid-3', email: 'c@b.c' }), 'ışık');
    const b = await dene(belge({ sub: 'uid-4', email: 'd@b.c' }), 'IŞIK');
    ok('12. ışık açıldıktan sonra IŞIK -> name_taken',
      a.t === 'welcome' && b.code === 'name_taken', JSON.stringify({ a: a.t, b: b.code }));
  }
  /* 13: i/ı esitligi */
  {
    const uid = (n) => belge({ sub: `uid-${n}`, email: `u${n}@b.c` });
    const a = await dene(uid(6), 'Ali');
    const b = await dene(uid(7), 'ALI');
    const c = await dene(uid(8), 'Alı');
    const d = await dene(uid(9), 'İpek');
    const e = await dene(uid(10), 'ipek');
    ok('13. Ali varken ALI ve Alı -> name_taken', a.t === 'welcome' && b.code === 'name_taken' && c.code === 'name_taken',
      JSON.stringify({ a: a.t, b: b.code, c: c.code }));
    ok('14. İpek varken ipek -> name_taken', d.t === 'welcome' && e.code === 'name_taken', JSON.stringify({ d: d.t, e: e.code }));
  }
  /* 15: ayni baglantida iki HELLO -> tek welcome, tek oyuncu */
  {
    await new Promise((r) => setTimeout(r, 500));            // onceki baglantilar dussun
    const once = (await (await fetch(`http://127.0.0.1:${PORT}/status`)).json()).players;
    const token = belge({ sub: 'uid-11', email: 'e@b.c' });
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    let welcome = 0;
    ws.on('message', (raw) => { if (JSON.parse(raw.toString()).t === 'welcome') welcome++; });
    await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
    const hello = JSON.stringify({ t: 'hello', v: 1, token, name: 'Cift', appearance: {} });
    /* Iki cerceve TEK TCP yazisinda: sunucu ikisini de ayni turda isler. */
    const cerceve = () => {
      const veri = Buffer.from(hello);
      const uzun = veri.length > 125;
      const baslik = Buffer.alloc(uzun ? 4 : 2);
      baslik[0] = 0x81;                                  // FIN + metin
      if (uzun) { baslik[1] = 0x80 | 126; baslik.writeUInt16BE(veri.length, 2); } else baslik[1] = 0x80 | veri.length;
      const maske = Buffer.from([1, 2, 3, 4]);
      const kodlu = Buffer.from(veri.map((b, i) => b ^ maske[i % 4]));
      return Buffer.concat([baslik, maske, kodlu]);
    };
    ws._socket.write(Buffer.concat([cerceve(), cerceve()]));
    await new Promise((r) => setTimeout(r, 1000));
    const sonra = (await (await fetch(`http://127.0.0.1:${PORT}/status`)).json()).players;
    ws.close();
    await new Promise((r) => setTimeout(r, 700));
    const kapaninca = (await (await fetch(`http://127.0.0.1:${PORT}/status`)).json()).players;
    ok('15. Ayni baglantida iki HELLO: tek welcome, tek oyuncu, kapaninca hayalet kalmaz',
      welcome === 1 && sonra - once === 1 && kapaninca === once,
      JSON.stringify({ welcome, once, sonra, kapaninca }));
  }
  /* 16: anahtar haritasinda olmayan kid -> kalici ret (auth_failed) */
  {
    const r = await dene(imzala(standartGovde(PROJE), { ozelAnahtar, kid: 'bilinmeyen' }), 'Ayşe');
    ok('16. Bilinmeyen kid -> auth_failed', r.code === 'auth_failed' && r.message === 'Giriş belgesi tanınmadı.', JSON.stringify(r));
  }
  /* 17: operator reddi gunlukte gorur (ip, kod, sebep), belgenin kendisi ASLA yazilmaz */
  {
    const gizli = belge({ email_verified: false, sub: 'uid-gunluk' });
    await dene(gizli, 'Ayşe');
    await new Promise((r) => setTimeout(r, 200));
    ok('17. Giriş reddi günlükte, belge günlükte yok',
      log.includes('[giris reddedildi] 127.0.0.1 auth_failed: E-posta adresin henüz doğrulanmadı.')
      && log.includes('[giris reddedildi] 127.0.0.1 auth_temporary: Oturumun süresi dolmuş, tekrar giriş yap.')
      && log.includes('ileride olabilir')
      && !log.includes(gizli) && !log.includes(gizli.split('.')[2]),
      log.split(/\r?\n/).filter((l) => l.includes('reddedildi') || l.includes('saat')).join(' / '));
  }
} catch (e) {
  fail++;
  console.log(`  KALDI  test calismadi  -> ${e.stack || e}`);
} finally {
  await kapat(sunucu);
  dosyalariSil(anahtarDosyasi);
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exitCode = fail ? 1 : 0;
