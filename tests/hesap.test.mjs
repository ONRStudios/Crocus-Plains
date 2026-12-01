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
import { ASCII_KALIPLAR, kalipBul } from './_turkce.mjs';
import {
  FIREBASE_SURUM, SIFIRLAMA_MESAJI, HATA_METINLERI, hataMesaji, adimSec, kilitliCalistir, Hesap,
  girisHatasiKarari,
} from '../client/js/ui/hesap.js';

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
/* 9b: firebase + bos web ayari -> acilir ama hangi alanlarin bos oldugunu soyler */
{
  const bos = kimlikAyari(fb({ apiKey: '', appId: '' }), {}, '127.0.0.1');
  const dolu = kimlikAyari(fb(), {}, '127.0.0.1');
  const devBos = kimlikAyari({ auth: { mode: 'dev', firebase: {} } }, {}, '127.0.0.1');
  const u = bos.uyarilar.find((x) => x.includes('apiKey')) || '';
  ok('9b. firebase + bos apiKey/appId uyarir, acilir',
    bos.mode === 'firebase' && u.includes('appId') && !u.includes('authDomain')
    && dolu.uyarilar.length === 0 && devBos.uyarilar.length === 0, JSON.stringify(bos.uyarilar));
}

/* ---- Firebase belge dogrulayici (20-37) ---- */
const PID = 'crocus-test';
const A = anahtarCiftiUret();
const B = anahtarCiftiUret();
const anahtarBul = sabitAnahtarKaynagi({ k1: A.acikPem });
const dogrula = async (token, ek = {}) => {
  try { return { sonuc: await belgeDogrula(token, { projectId: PID, anahtarBul, ...ek }) }; }
  catch (e) { return { hata: e.message, gecici: e.gecici }; }
};
/** console.warn'i yakalar (test ciktisi temiz kalsin), fn bitince geri koyar. */
const uyariYakala = async (fn) => {
  const eski = console.warn;
  const uyarilar = [];
  console.warn = (...a) => uyarilar.push(a.join(' '));
  try { return { sonuc: await fn(), uyarilar }; } finally { console.warn = eski; }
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
/* 21 + 23c */
{
  const { sonuc: r, uyarilar } = await uyariYakala(() => dogrula(imza1(G({ exp: simdiSn() - 200 }))));
  ok('21. Suresi gecmis', r.hata === 'Oturumun süresi dolmuş, tekrar giriş yap.' && r.gecici === true, JSON.stringify(r));
  ok('23c. suresi gecmis: sunucu saati ileride uyarisi yazildi',
    uyarilar.length === 1 && uyarilar[0].includes('saat') && uyarilar[0].includes('ileride'), JSON.stringify(uyarilar));
}
/* 21b: gecici (tekrar denenebilir) hatalar isaretli, kalicilar degil */
{
  const kopuk = async () => { throw new Error('ag yok'); };
  const ag = await dogrula(imza1(G()), { anahtarBul: kopuk });
  const kalici = [
    await dogrula('x.y.z'),
    await dogrula(imza1(G(), { kid: 'yok' })),
    await dogrula(imza1(G({ email_verified: false }))),
    await dogrula(imzala(G(), { ozelAnahtar: B.ozelAnahtar })),
    await dogrula(imza1(G({ aud: 'baska-oyun' }))),
  ];
  ok('21b. gecici: anahtar cekilemedi ve suresi dolmus; digerleri kalici',
    ag.hata === 'Giriş şu an doğrulanamıyor, biraz sonra dene.' && ag.gecici === true
    && kalici.every((k) => !!k.hata && k.gecici === undefined), JSON.stringify([ag, kalici]));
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
  const uyarilar = [];
  const uyar = (m) => uyarilar.push(m);
  const bul = googleAnahtarKaynagi({ fetchFn: g.fetchFn, simdi: () => t, uyar });
  await bul('k1');
  t += 101_000;
  const eski = await bul('k1');
  const g2 = sahteGoogle(['hata']);
  const bos = googleAnahtarKaynagi({ fetchFn: g2.fetchFn, simdi: () => t, uyar });
  let mesaj = null;
  try { await bos('k1'); } catch (e) { mesaj = e.message; }
  ok('36. Cekme hatasi', !!eski && g.cagri() === 2 && mesaj === 'Giriş şu an doğrulanamıyor, biraz sonra dene.', `${!!eski} ${g.cagri()} ${mesaj}`);
  ok('36a. her basarisiz cekme bir kez, sebebiyle uyarir',
    uyarilar.length === 2 && uyarilar.every((u) => u.includes('ag yok')), JSON.stringify(uyarilar));
}
/* 36b: uyari sebebi - HTTP durumu, anahtar yok, ag hatasinin alt sebebi */
{
  const uyarilar = [];
  const uyar = (m) => uyarilar.push(m);
  const kaynak = (fetchFn) => googleAnahtarKaynagi({ fetchFn, simdi: () => 40_000_000, uyar });
  const yut = async (p) => { try { await p; } catch { /* beklenen */ } };
  await yut(kaynak(async () => new Response('x', { status: 503 }))('k1'));
  await yut(kaynak(async () => new Response('{}', { status: 200 }))('k1'));
  await yut(kaynak(async () => { throw new TypeError('fetch failed', { cause: new Error('unable to verify the first certificate') }); })('k1'));
  ok('36b. Cekme uyarisi sebebi soyler',
    uyarilar.length === 3 && uyarilar[0].includes('503') && uyarilar[1].includes('anahtar yok')
    && uyarilar[2].includes('fetch failed') && uyarilar[2].includes('unable to verify the first certificate'),
    JSON.stringify(uyarilar));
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
  const uyarilar = [];
  const bul = googleAnahtarKaynagi({ fetchFn: g.fetchFn, simdi: () => t, uyar: (m) => uyarilar.push(m) });
  const dene = async () => { try { await bul('x'); return 'gecti'; } catch (e) { return e.message; } };
  const m1 = await dene();
  t += 20_000; const m2 = await dene(); const c2 = g.cagri();
  t += 11_000; await dene(); const c3 = g.cagri();
  const msg = 'Giriş şu an doğrulanamıyor, biraz sonra dene.';
  ok('38. Onbellek bosken basarisiz cekme sonrasi bekleme', m1 === msg && m2 === msg && c2 === 1 && c3 === 2, `${m1}|${m2}|${c2}|${c3}`);
  ok('38b. bekleme suresinde uyari tekrarlanmaz (cekme basina bir)', uyarilar.length === 2, JSON.stringify(uyarilar));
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

/* --- Istemci hesap modulu (sahte kit) --------------------------------------- */
const GENEL_HATA = 'Giriş yapılamadı. Biraz sonra tekrar dene.';
const hatali = (kod) => Object.assign(new Error('Firebase: Error (' + kod + ').'), { code: kod });
function sahteKit(ozel = {}) {
  const cagrilar = [];
  const kayit = (ad, ...a) => cagrilar.push([ad, ...a]);
  const kullanici = {
    uid: 'u1', email: 'a@b.c', emailVerified: false,
    getIdToken: async (...a) => { kayit('getIdToken', ...a); return 'JETON'; },
    // varsayilan: belgedeki iddia kullaniciyla ayni (bayat degil)
    getIdTokenResult: async () => {
      kayit('getIdTokenResult');
      return { token: 'JETON', claims: { email_verified: kullanici.emailVerified } };
    },
  };
  const auth = { languageCode: null, currentUser: null };
  const kit = {
    initializeApp: (ayar) => { kayit('initializeApp', ayar); return { ayar }; },
    getAuth: () => auth,
    browserLocalPersistence: 'LOKAL',
    setPersistence: async (a, p) => { kayit('setPersistence', p); },
    onAuthStateChanged: (a, fn) => { kayit('onAuthStateChanged'); kit._dinleyici = fn; },
    signInWithEmailAndPassword: async (a, e, s) => { kayit('signIn', e, s); auth.currentUser = kullanici; return { user: kullanici }; },
    createUserWithEmailAndPassword: async (a, e, s) => { kayit('create', e, s); auth.currentUser = kullanici; return { user: kullanici }; },
    sendEmailVerification: async (u) => { kayit('sendVerif', u); },
    sendPasswordResetEmail: async (a, e) => { kayit('reset', e); },
    GoogleAuthProvider: class { },
    signInWithPopup: async () => { kayit('popup'); auth.currentUser = kullanici; return { user: kullanici }; },
    signOut: async () => { kayit('signOut'); auth.currentUser = null; },
    reload: async (u) => { kayit('reload', u); u.emailVerified = true; },
    ...ozel,
  };
  return { kit, cagrilar, kullanici, auth };
}
const AYAR = { apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' };
async function hazirHesap(ozel) {
  const s = sahteKit(ozel);
  const h = new Hesap({ kitYukle: async () => s.kit });
  await h.kur(AYAR);
  return { h, ...s };
}
const hataYakala = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

/* 40 */
{
  const k = { kullanici: { uid: 'u', email: 'e', dogrulandi: true } };
  const dogru = adimSec({ mode: 'dev', hazir: false }) === 'karakter-yeni'
    && adimSec({ mode: 'firebase', hazir: false }) === 'yukleniyor'
    && adimSec({ mode: 'firebase', hazir: true, kullanici: null }) === 'hesap'
    && adimSec({ mode: 'firebase', hazir: true, kullanici: { dogrulandi: false } }) === 'dogrula'
    && adimSec({ mode: 'firebase', hazir: true, ...k, karakterVar: true }) === 'karakter-donen'
    && adimSec({ mode: 'firebase', hazir: true, ...k, karakterVar: false }) === 'karakter-yeni';
  ok('40. adimSec tablosu', dogru);
}
/* 41 */
{
  const anahtarlar = Object.keys(HATA_METINLERI);
  // auth/internal-error bilerek genel mesaj (listede: kodun bilindigi belli olsun)
  const GENEL_KODLAR = ['auth/internal-error'];
  const hepsi = anahtarlar.length >= 20 && anahtarlar.every((a) => hataMesaji({ code: a }) === HATA_METINLERI[a]
    && (GENEL_KODLAR.includes(a) ? HATA_METINLERI[a] === GENEL_HATA : HATA_METINLERI[a] !== GENEL_HATA));
  ok('41. hataMesaji', hepsi
    && hataMesaji({ code: 'auth/yok-boyle' }) === GENEL_HATA
    && hataMesaji('Firebase: Error (auth/xyz).') === GENEL_HATA
    && hataMesaji(null) === GENEL_HATA
    && hataMesaji({ code: 'auth/invalid-credential' }) === 'E-posta ya da şifre yanlış.'
    && hataMesaji('auth/weak-password') === 'Şifre en az 6 karakter olmalı.'
    && hataMesaji('auth/missing-email') === 'E-posta adresini yaz.'
    && hataMesaji('auth/password-does-not-meet-requirements') === 'Şifre gereken kurallara uymuyor.'
    && hataMesaji('auth/user-token-expired') === 'Oturumun süresi dolmuş, tekrar giriş yap.'
    && hataMesaji('auth/quota-exceeded') === 'Çok fazla istek var. Biraz sonra tekrar dene.'
    && Object.prototype.hasOwnProperty.call(HATA_METINLERI, 'auth/internal-error')
    && hataMesaji('auth/internal-error') === GENEL_HATA, `${anahtarlar.length} kod`);
}
/* 42 */
{
  const { h, cagrilar, kullanici } = await hazirHesap();
  await h.kayitOl('a@b.c', 'sifre1');
  const ad = cagrilar.map((c) => c[0]);
  const v = cagrilar.find((c) => c[0] === 'sendVerif');
  ok('42. kayitOl dogrulama postasi yollar', ad.indexOf('create') >= 0 && ad.indexOf('sendVerif') > ad.indexOf('create') && v[1] === kullanici);
}
/* 43 */
{
  const { h, cagrilar, kullanici } = await hazirHesap();
  await h.girisYap('a@b.c', 'sifre1');
  const sonuc = await h.dogrulandiMi();
  const jeton = cagrilar.find((c) => c[0] === 'getIdToken');
  ok('43. dogrulandiMi belgeyi yeniler', sonuc === true && cagrilar.some((c) => c[0] === 'reload' && c[1] === kullanici) && jeton && jeton[1] === true);
}
/* 44 */
{
  const a = await hazirHesap({ sendPasswordResetEmail: async () => { throw hatali('auth/user-not-found'); } });
  const m1 = await a.h.sifreSifirla('x@y.z');
  const b = await hazirHesap({ sendPasswordResetEmail: async () => { throw hatali('auth/invalid-email'); } });
  const e2 = await hataYakala(() => b.h.sifreSifirla('xx'));
  const c = await hazirHesap();
  const m3 = await c.h.sifreSifirla('x@y.z');
  ok('44. sifreSifirla sizdirmaz', m1 === SIFIRLAMA_MESAJI && m3 === SIFIRLAMA_MESAJI
    && e2 && e2.message === 'Geçerli bir e-posta adresi yaz.' && e2.code === 'auth/invalid-email');
}
/* 45 */
{
  const { h } = await hazirHesap({ signInWithPopup: async () => { throw hatali('auth/operation-not-allowed'); } });
  const e = await hataYakala(() => h.googleIleGiris());
  ok('45. Google kapali', e && e.message === 'Google ile giriş henüz açık değil.' && e.code === 'auth/operation-not-allowed');
}
/* 46 */
{
  const { cagrilar, auth } = await hazirHesap();
  const p = cagrilar.find((c) => c[0] === 'setPersistence');
  const ia = cagrilar.find((c) => c[0] === 'initializeApp');
  ok('46. kur Turkce ve kalici', auth.languageCode === 'tr' && p && p[1] === 'LOKAL' && ia && ia[1].apiKey === 'k');
}
/* 47 */
{
  const { h, cagrilar } = await hazirHesap();
  await h.girisYap('a@b.c', 'sifre1');
  const j = await h.belge();
  const c = cagrilar.filter((x) => x[0] === 'getIdToken');
  ok('47. belge() zorlamadan alir', j === 'JETON' && c.length === 1 && c[0].length === 1);
}
/* 47b: sayfa yenilendi, kullanici dogrulanmis ama onbellekteki belge eski iddiayi tasiyor */
{
  const bayat = await hazirHesap();
  await bayat.h.girisYap('a@b.c', 'sifre1');
  bayat.kullanici.emailVerified = true;
  bayat.kullanici.getIdTokenResult = async () => ({ token: 'ESKI', claims: { email_verified: false } });
  await bayat.h.belge();
  const cb = bayat.cagrilar.filter((x) => x[0] === 'getIdToken');
  const taze = await hazirHesap();
  await taze.h.girisYap('a@b.c', 'sifre1');
  taze.kullanici.emailVerified = true;   // belge de dogrulanmis diyor (varsayilan sahte)
  await taze.h.belge();
  const ct = taze.cagrilar.filter((x) => x[0] === 'getIdToken');
  ok('47b. belge(): bayat email_verified -> zorla yenile, taze -> zorlama yok',
    cb.length === 1 && cb[0][1] === true && ct.length === 1 && ct[0].length === 1, JSON.stringify({ cb, ct }));
}
/* 47c: belge({ zorla: true }) her zaman yeniler (auth_temporary sonrasi tekrar deneme) */
{
  const { h, cagrilar } = await hazirHesap();
  await h.girisYap('a@b.c', 'sifre1');
  await h.belge({ zorla: true });
  const c = cagrilar.filter((x) => x[0] === 'getIdToken');
  ok('47c. belge({ zorla: true }) belgeyi yeniler', c.length === 1 && c[0][1] === true, JSON.stringify(c));
}
/* 48 */
{
  const sabitler = [...Object.values(HATA_METINLERI), SIFIRLAMA_MESAJI, GENEL_HATA];
  const kalan = kalipBul(sabitler.join(' | '), ASCII_KALIPLAR);
  const bul = (dizin) => fs.readdirSync(dizin, { withFileTypes: true }).flatMap((d) => {
    const yol = path.join(dizin, d.name);
    if (d.isDirectory()) return bul(yol);
    return /\.(js|mjs|html|css|json)$/.test(d.name) && fs.readFileSync(yol, 'utf8').includes(FIREBASE_SURUM) ? [yol] : [];
  });
  const dosyalar = bul(path.join(ROOT, 'client')).map((y) => path.relative(ROOT, y).split(path.sep).join('/'));
  ok('48. Metinler Turkce, surum tek yerde', kalan.length === 0 && FIREBASE_SURUM === '13.4.0'
    && dosyalar.length === 1 && dosyalar[0] === 'client/js/ui/hesap.js', kalan.join(',') + '|' + dosyalar.join(','));
}
/* 48b: giris ekraninin oyuncuya giden metinleri (yorumlar ve konsol satirlari haric) */
{
  // Hesap metinlerinde kolay kacan ASCII yazimlar (ortak listeye ek)
  const HESAP_KALIPLARI = ['Giris', 'Cikis', 'Dogruladim', 'dogrulama', 'dogrulanmamis', 'Baglanti', 'Sifre',
    'Sifreni', 'gonder', 'gonderdik', 'gonderildi', 'olustur', 'alinmis', 'Hos', 'yukleniyor', 'Henuz',
    'gorunuyor', 'seyler', 'icin', 'kurulamadi', 'Gecersiz', 'donup', 'yapilamadi'];
  const metinler = (dosya) => {
    const kaynak = oku(dosya)
      .replace(/\/\*[\s\S]*?\*\//g, '')                 // blok yorumlar
      .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')          // satir yorumlari
      .replace(/^.*console\.\w+\(.*$/gm, '');            // gelistirici gunlugu (oyuncu gormez)
    return [...kaynak.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)]
      .map((m) => m[1] ?? m[2] ?? m[3])
      .filter((s) => /\s/.test(s));                     // cumleler; '#hesap-sifre', 'dogrula' gibi anahtarlar degil
  };
  const giris = metinler('client/js/ui/girisAkisi.js');
  const hesapM = metinler('client/js/ui/hesap.js');
  const kalan = kalipBul([...giris, ...hesapM].join(' | '), [...ASCII_KALIPLAR, ...HESAP_KALIPLARI]);
  ok('48b. girisAkisi.js ve hesap.js metinlerinde ASCII kalinti yok',
    giris.length >= 10 && giris.some((s) => s.includes('Henüz doğrulanmamış')) && kalan.length === 0,
    `${giris.length} metin | ${kalan.join(',')}`);
}
/* 49 */
{
  const h = new Hesap({ kitYukle: async () => { throw new Error('ag yok'); } });
  const e = await hataYakala(() => h.kur(AYAR));
  ok('49. Kit yuklenemezse', e && e.message === 'Giriş kiti yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.', e && e.message);
}
/* 49b: kur basarisizsa sonraki her cagri ASIL sebebi soyler (genel mesaj degil) */
{
  const KIT = 'Giriş kiti yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.';
  const AYARH = 'Giriş ayarları eksik ya da yanlış. Sunucu yöneticisine haber ver.';
  const a = new Hesap({ kitYukle: async () => { throw new Error('ag yok'); } });
  await hataYakala(() => a.kur(AYAR));
  const ka = [
    await hataYakala(() => a.girisYap('a@b.c', 'x')),
    await hataYakala(() => a.googleIleGiris()),
    await hataYakala(() => a.sifreSifirla('a@b.c')),
    await hataYakala(() => a.belge()),
  ];
  const s = sahteKit({ setPersistence: async () => { throw hatali('auth/invalid-api-key'); } });
  const b = new Hesap({ kitYukle: async () => s.kit });
  const kb = await hataYakala(() => b.kur(AYAR));
  const sonra = await hataYakala(() => b.kayitOl('a@b.c', 'x'));
  ok('49b. kur hatasi sonraki cagrilarda tekrar edilir',
    ka.every((e) => e && e.message === KIT) && kb && kb.message === AYARH && sonra && sonra.message === AYARH,
    JSON.stringify([...ka.map((e) => e && e.message), kb && kb.message, sonra && sonra.message]));
}
/* 50 */
{
  const d = { disabled: false };
  let icerde = null;
  await kilitliCalistir([d], async () => { icerde = d.disabled; });
  const d2 = { disabled: false };
  const e = await hataYakala(() => kilitliCalistir([d2], async () => { throw new Error('x'); }));
  let sayac = 0, birak;
  const bekle = new Promise((r) => { birak = r; });
  const d3 = { disabled: false };
  const ilk = kilitliCalistir([d3], async () => { sayac++; await bekle; return 'a'; });
  const ikinci = await kilitliCalistir([d3], async () => { sayac++; return 'b'; });
  birak();
  const r1 = await ilk;
  const onceki = { disabled: true };
  await kilitliCalistir([onceki, { disabled: false }], async () => { });
  ok('50. kilitliCalistir', icerde === true && d.disabled === false && e && e.message === 'x' && d2.disabled === false
    && sayac === 1 && ikinci === undefined && r1 === 'a' && d3.disabled === false && onceki.disabled === true);
}
/* 51: sunucu reddi -> giris ekraninin ne yapacagi */
{
  const tablo = [
    ['auth_temporary', 1, 'tekrar-dene'],   // belgeyi zorla yenile, bir kez daha dene
    ['auth_temporary', 2, 'goster'],        // yine olmadi: mesaj ayni adimda, cikis YOK
    ['auth_failed', 1, 'cikis'],            // kalici: oturumu kapat, hesap adimi
    ['auth_failed', 2, 'goster'],           // gecici hatanin tekrarinda cikis yok
    ['need_character', 1, 'karakter-yeni'],
    ['need_character', 2, 'karakter-yeni'],
    ['name_taken', 1, 'ad-alinmis'],
    ['name_taken', 2, 'ad-alinmis'],
    ['bad_protocol', 1, 'goster'],
    [undefined, 1, 'goster'],               // baglanti kurulamadi, Firebase hatasi vb.
    ['auth/network-request-failed', 1, 'goster'],
  ];
  const yanlis = tablo.filter(([k, n, b]) => girisHatasiKarari(k, n) !== b)
    .map(([k, n, b]) => `${k}/${n}: ${girisHatasiKarari(k, n)} != ${b}`);
  ok('51. girisHatasiKarari tablosu', yanlis.length === 0, yanlis.join('; '));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
