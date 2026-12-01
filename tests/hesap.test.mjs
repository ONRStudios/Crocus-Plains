/**
 * HESAP SISTEMI (Gorsel 2) - sunucu gerekmez.
 *
 * Su an: giris modu ayari (dev | firebase), AUTH_MODE ezmesi, test anahtari
 * kurali ve yardimci sunucularin dev modunda kalmasi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { kimlikAyari, istemciAyari } from '../server/auth/ayar.js';
import {
  belgeDogrula, anahtarCevir, sabitAnahtarKaynagi, googleAnahtarKaynagi, SAAT_PAYI_SN,
} from '../server/auth/firebaseBelge.js';
import { anahtarCiftiUret, standartGovde, imzala } from './_belge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  GECTI  ${name}`); }
  else { fail++; console.log(`  KALDI  ${name}${detail ? '  -> ' + detail : ''}`); }
}
function firlatir(fn) {
  try { fn(); return null; } catch (e) { return e; }
}

const fb = (extra = {}) => ({ auth: { mode: 'firebase', firebase: { projectId: 'p', apiKey: 'k', authDomain: 'd', appId: 'a', ...extra } } });

/* 1 */
{
  const k = kimlikAyari({ auth: { mode: 'dev' } }, {}, '127.0.0.1');
  ok('1. Varsayilan dev', k.mode === 'dev' && k.uyarilar.length === 0, JSON.stringify(k));
}
/* 2 */
{
  const k = kimlikAyari(fb(), { AUTH_MODE: 'dev' }, '127.0.0.1');
  ok('2. AUTH_MODE ayari ezer', k.mode === 'dev', k.mode);
}
/* 3 */
{
  const e = firlatir(() => kimlikAyari(fb({ projectId: '' }), {}, '127.0.0.1'));
  ok('3. firebase + bos projectId acilmaz',
    !!e && e.message.includes('projectId') && e.message.includes('docs/DEPLOYMENT.md'), e && e.message);
}
/* 4 */
{
  const k = kimlikAyari(fb({ projectId: '' }), { FIREBASE_PROJECT_ID: 'x' }, '127.0.0.1');
  ok('4. FIREBASE_PROJECT_ID ezer', k.firebase.projectId === 'x', k.firebase.projectId);
}
/* 5 */
{
  const a = kimlikAyari({ auth: { mode: 'dev' } }, {}, '0.0.0.0');
  const b = kimlikAyari({ auth: { mode: 'dev' } }, {}, '127.0.0.1');
  ok('5. dev + disariya acik host uyarir',
    a.uyarilar.length === 1 && a.uyarilar[0].includes('dev') && b.uyarilar.length === 0, JSON.stringify(a.uyarilar));
}
/* 6 */
{
  const env = { FIREBASE_TEST_KEYS: 'data/test-keys.json' };
  const e = firlatir(() => kimlikAyari(fb(), env, '0.0.0.0'));
  const k = kimlikAyari(fb(), env, '127.0.0.1');
  ok('6. Test anahtari sadece yerelde',
    !!e && !!k.testAnahtarDosyasi && k.uyarilar.some((u) => u.includes('TEST ANAHTARI')),
    `${e && e.message} | ${k.testAnahtarDosyasi} | ${JSON.stringify(k.uyarilar)}`);
}
/* 7 */
{
  const d = istemciAyari(kimlikAyari({ auth: { mode: 'dev' } }, {}, '127.0.0.1'));
  const f = istemciAyari(kimlikAyari(fb(), { FIREBASE_TEST_KEYS: 'x.json' }, '127.0.0.1'));
  ok('7. istemciAyari sizdirmaz',
    d.firebase === null
    && JSON.stringify(Object.keys(f.firebase).sort()) === JSON.stringify(['apiKey', 'appId', 'authDomain', 'projectId'])
    && !JSON.stringify(f).includes('testAnahtar'), JSON.stringify(f));
}
/* 8 */
{
  const e = firlatir(() => kimlikAyari({ auth: { mode: 'google' } }, {}, '127.0.0.1'));
  ok('8. Bilinmeyen mod', !!e, 'firlatmadi');
}
/* 9 */
{
  const t = oku('config/tasarim.env'), n = oku('config/night.env');
  const run = oku('tests/run.mjs');
  const kur = run.slice(run.indexOf('async function sunucuKur'));
  ok('9. Yardimci sunucular dev modunda',
    /^AUTH_MODE=dev\s*$/m.test(t) && /^AUTH_MODE=dev\s*$/m.test(n) && /AUTH_MODE: 'dev'/.test(kur.slice(0, kur.indexOf('/* Cikti'))));
}

/* ---- Firebase belge dogrulayici (20-37) ---- */
const PID = 'crocus-test';
const A = anahtarCiftiUret();
const B = anahtarCiftiUret();
const anahtarBul = sabitAnahtarKaynagi({ k1: A.acikPem });
const dogrula = async (token, ek = {}) => {
  try { return { sonuc: await belgeDogrula(token, { projectId: PID, anahtarBul, ...ek }) }; }
  catch (e) { return { hata: e.message }; }
};
const imza1 = (govde, o = {}) => imzala(govde, { ozelAnahtar: A.ozelAnahtar, ...o });
const simdiSn = () => Math.floor(Date.now() / 1000);
const G = (ek) => standartGovde(PID, ek);

/* 20 */
{
  const r = await dogrula(imza1(G()));
  ok('20. Gecerli belge',
    !!r.sonuc && r.sonuc.uid === 'uid-1' && r.sonuc.email === 'a@b.c' && r.sonuc.saglayici === 'password', JSON.stringify(r));
}
/* 21 */
{
  const r = await dogrula(imza1(G({ exp: simdiSn() - 200 })));
  ok('21. Suresi gecmis', r.hata === 'Oturumun süresi dolmuş, tekrar giriş yap.', JSON.stringify(r));
}
/* 22 */
{
  const r = await dogrula(imza1(G({ exp: simdiSn() - 60 })));
  ok('22. Saat payi icinde kabul', !!r.sonuc && SAAT_PAYI_SN === 120, JSON.stringify(r));
}
/* 23 + 23b */
{
  const eski = console.warn;
  const uyarilar = [];
  console.warn = (...a) => uyarilar.push(a.join(' '));
  let r;
  try { r = await dogrula(imza1(G({ iat: simdiSn() + 600 }))); } finally { console.warn = eski; }
  ok('23. iat gelecekte', r.hata === 'Giriş belgesi geçersiz.', JSON.stringify(r));
  ok('23b. saat uyarisi yazildi', uyarilar.length === 1 && uyarilar[0].includes('saat'), JSON.stringify(uyarilar));
}
/* 24 */
{
  const r = await dogrula(imza1(G({ aud: 'baska-oyun' })));
  ok('24. Yanlis aud', r.hata === 'Giriş belgesi bu oyuna ait değil.', JSON.stringify(r));
}
/* 25 */
{
  const r = await dogrula(imza1(G({ iss: 'https://securetoken.google.com/baska-oyun' })));
  ok('25. Yanlis iss', r.hata === 'Giriş belgesi bu oyuna ait değil.', JSON.stringify(r));
}
/* 26 */
{
  const r = await dogrula(imza1(G({ sub: '' })));
  ok('26. Bos sub', r.hata === 'Giriş belgesi geçersiz.', JSON.stringify(r));
}
/* 27 */
{
  const r = await dogrula(imza1(G({ email_verified: false })));
  ok('27. Dogrulanmamis e-posta', r.hata === 'E-posta adresin henüz doğrulanmadı.', JSON.stringify(r));
}
/* 28 */
{
  const r = await dogrula(imza1(G({ firebase: { sign_in_provider: 'google.com' } })));
  ok('28. Google saglayici', !!r.sonuc && r.sonuc.saglayici === 'google.com', JSON.stringify(r));
}
/* 29 */
{
  const r = await dogrula(imzala(G(), { ozelAnahtar: B.ozelAnahtar }));
  ok('29. Baska anahtarla imzali (ayni kid)', r.hata === 'Giriş belgesi geçersiz.', JSON.stringify(r));
}
/* 30 */
{
  const r = await dogrula(imza1(G(), { kid: 'yok' }));
  ok('30. Bilinmeyen kid', r.hata === 'Giriş belgesi tanınmadı.', JSON.stringify(r));
}
/* 31 */
{
  const n = await dogrula(imza1(G(), { alg: 'none' }));
  const h = await dogrula(imza1(G(), { alg: 'HS256' }));
  ok('31. alg none ve HS256', n.hata === 'Giriş belgesi bozuk.' && h.hata === 'Giriş belgesi bozuk.', JSON.stringify([n, h]));
}
/* 32 */
{
  const hepsi = [];
  for (const t of ['a.b', '', 'x.y.z']) hepsi.push((await dogrula(t)).hata);
  ok('32. Cop', hepsi.every((m) => m === 'Giriş belgesi bozuk.'), JSON.stringify(hepsi));
}
/* 33 */
{
  const [h, p, s] = imza1(G()).split('.');
  const yeni = Buffer.from(JSON.stringify({ ...G(), sub: 'baskasi' })).toString('base64url');
  const r = await dogrula(`${h}.${yeni}.${s}`);
  ok('33. Imzadan sonra degistirilmis govde', r.hata === 'Giriş belgesi geçersiz.' && p !== yeni, JSON.stringify(r));
}
/* sahte Google yaniti */
const sahteGoogle = (liste, { maxAge = 100 } = {}) => {
  let cagri = 0;
  const fetchFn = async () => {
    cagri++;
    const f = liste[Math.min(cagri - 1, liste.length - 1)];
    if (f === 'hata') throw new Error('ag yok');
    return new Response(JSON.stringify(f), { status: 200, headers: { 'Cache-Control': `public, max-age=${maxAge}, must-revalidate` } });
  };
  return { fetchFn, cagri: () => cagri };
};
const SERT = fs.readFileSync(path.join(ROOT, 'tests/fixtures/google-test-cert.pem'), 'utf8');
/* 34 */
{
  let t = 1_000_000;
  const g = sahteGoogle([{ k1: SERT, k2: A.acikPem }]);
  const bul = googleAnahtarKaynagi({ fetchFn: g.fetchFn, simdi: () => t });
  const a = await bul('k1'); const b = await bul('k2');
  const birinci = g.cagri();
  t += 101_000;
  await bul('k1');
  ok('34. Anahtar onbellegi', !!a && !!b && birinci === 1 && g.cagri() === 2, `${birinci}/${g.cagri()}`);
}
/* 35 */
{
  let t = 5_000_000;
  const g = sahteGoogle([{ k1: SERT }], { maxAge: 3600 });
  const bul = googleAnahtarKaynagi({ fetchFn: g.fetchFn, simdi: () => t });
  const r1 = await bul('x1'); const c1 = g.cagri();
  t += 30_000; const r2 = await bul('x2'); const c2 = g.cagri();
  t += 31_000; const r3 = await bul('x3'); const c3 = g.cagri();
  ok('35. Bilinmeyen kid yeniden cekme siniri',
    r1 === null && r2 === null && r3 === null && c1 === 1 && c2 === 1 && c3 === 2, `${c1}/${c2}/${c3}`);
}
/* 36 */
{
  let t = 9_000_000;
  const g = sahteGoogle([{ k1: SERT }, 'hata'], { maxAge: 100 });
  const bul = googleAnahtarKaynagi({ fetchFn: g.fetchFn, simdi: () => t });
  await bul('k1');
  t += 101_000;
  const eski = await bul('k1');
  const g2 = sahteGoogle(['hata']);
  const bos = googleAnahtarKaynagi({ fetchFn: g2.fetchFn, simdi: () => t });
  let mesaj = null;
  try { await bos('k1'); } catch (e) { mesaj = e.message; }
  ok('36. Cekme hatasi', !!eski && g.cagri() === 2 && mesaj === 'Giriş şu an doğrulanamıyor, biraz sonra dene.', `${!!eski} ${g.cagri()} ${mesaj}`);
}
/* 37 */
{
  const k = anahtarCevir(SERT);
  ok('37. Sertifika ceviri', k.type === 'public' && k.asymmetricKeyType === 'rsa', `${k.type} ${k.asymmetricKeyType}`);
}
/* 38 */
{
  let t = 20_000_000;
  const g = sahteGoogle(['hata']);
  const bul = googleAnahtarKaynagi({ fetchFn: g.fetchFn, simdi: () => t });
  const dene = async () => { try { await bul('x'); return 'gecti'; } catch (e) { return e.message; } };
  const m1 = await dene();
  t += 20_000; const m2 = await dene(); const c2 = g.cagri();
  t += 11_000; await dene(); const c3 = g.cagri();
  const msg = 'Giriş şu an doğrulanamıyor, biraz sonra dene.';
  ok('38. Onbellek bosken basarisiz cekme sonrasi bekleme', m1 === msg && m2 === msg && c2 === 1 && c3 === 2, `${m1}|${m2}|${c2}|${c3}`);
}
/* 39 */
{
  let t = 30_000_000;
  let cagri = 0, birak;
  const bekleyen = new Promise((r) => { birak = r; });
  const fetchFn = async (adres, secenek) => {
    cagri++;
    if (cagri === 2) await bekleyen; // ikinci cekme takili
    return new Response(JSON.stringify({ k1: SERT }), { status: 200, headers: { 'Cache-Control': 'max-age=3600' } });
  };
  const bul = googleAnahtarKaynagi({ fetchFn, simdi: () => t });
  await bul('k1');
  t += 61_000;
  const takili = bul('bilinmeyen');
  const yarisan = await Promise.race([bul('k1'), new Promise((r) => setTimeout(() => r('bekledi'), 300))]);
  birak(); await takili;
  ok('39. Taze bilinen kid takili cekmeyi beklemez', yarisan && yarisan !== 'bekledi' && cagri === 2, String(yarisan));
}
/* 39b */
{
  let imza = null;
  const bul = googleAnahtarKaynagi({ fetchFn: async (a, s) => { imza = s; return new Response(JSON.stringify({ k1: SERT }), { status: 200 }); } });
  await bul('k1');
  ok('39b. Cekmeye zaman asimi sinyali verilir', !!imza && !!imza.signal && typeof imza.signal.aborted === 'boolean');
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
