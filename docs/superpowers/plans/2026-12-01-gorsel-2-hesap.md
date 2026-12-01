# Gorsel Yenileme 2. Parca (Hesap Sistemi: E-posta + Firebase) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyuna girmek icin e-postasi dogrulanmis bir Firebase hesabi sart olsun (e-posta + sifre, Google dugmesi hazir); Firebase sadece kimlik, oyun verisi sunucunun SQL'inde; `dev` modu sadece test ve yerelde.

**Architecture:** Tarayicida Firebase'in resmi JS kiti (gstatic, sabit surum) giris/kayit/dogrulama/sifirlama/Google'i yapar ve HELLO'ya ID token koyar. Sunucu bu belgeyi Node'un `crypto`suyla KENDISI dogrular (`server/auth/firebaseBelge.js`); anahtar kaynagi disaridan verilir, testler kendi RSA anahtarini verir. Mod ve ayarlar tek yerde (`server/auth/ayar.js`), `AUTH_MODE` ortam degiskeni ezer. Istemcide hesap mantigi saf/enjekte edilebilir bir modulde (`client/js/ui/hesap.js`), adim secimi saf fonksiyon.

**Tech Stack:** Node 24 (`crypto`, `X509Certificate`), vanilla ES modules, Firebase JS SDK 13.4.0 (gstatic, sadece tarayici), `ws` (mevcut), sifir yeni npm bagimliligi.

**Spec:** `docs/superpowers/specs/2026-12-01-gorsel-2-hesap-design.md`

## Global Constraints

- Yeni npm bagimliligi YOK: `package.json` `dependencies` sadece `ws`. `firebase-admin` kurulmaz.
- Depoya gizli anahtar girmez (servis hesabi JSON'u yok, ozel anahtar yok). `config/server.config.json`'daki Firebase web ayarlari (`apiKey`, `authDomain`, `projectId`, `appId`) gizli DEGIL.
- Firebase JS kiti: surum `13.4.0`, adresler `https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js` ve `.../firebase-auth.js`; surum TEK sabitte (`FIREBASE_SURUM`).
- Testler internetsiz calisir, gercek Firebase'e/Google'a baglanmaz.
- Sayilar: saat kaymasi payi `120` sn; anahtar onbellegi `Cache-Control: max-age` (yoksa `3600` sn); bilinmeyen `kid` icin yeniden cekme en sik `60` sn'de bir; "Tekrar gönder" bekleme `30` sn.
- Ortam degiskenleri: `AUTH_MODE` (`dev`|`firebase`, ayari ezer), `FIREBASE_PROJECT_ID` (ezer), `FIREBASE_TEST_KEYS` (test anahtari JSON yolu; SADECE `127.0.0.1`/`localhost`/`::1` uzerinde kabul).
- Oyuncuya gorunen her metin duzgun Turkce (1. parca kurali, `ASCII_KALIPLAR`); kod kimlikleri ve yorumlar ASCII Turkce.
- Tum SQL `server/db/repositories.js` icinde.
- Kati kurallar: istemci sekil cizmez (PNG/SVG dosyasi), haritalar Tiled, araclar `--force`suz ustune yazmaz.
- Google dugmesi: Google'in resmi G logosu DEGISTIRILMEZ; yazi "Google ile giriş yap"; dugmenin ici Google acik temasi (zemin #FFFFFF, kenar #747775, yazi #1F1F1F, `'Roboto', Arial, sans-serif` 500, logo 20 px), disindaki yerlesim bizim piksel dilimiz.
- Kullanicinin oyun sunucusu (8080) ve gece sunucusu (8098) ELLENMEZ. Gorsel kontrol: `dev-tasarim` (8097, `dev`) ve yeni `dev-tasarim-hesap` (8095, `firebase` taklidi).
- Dal `gorsel-2-hesap`. Her task sonunda commit + `git push`; mesaj Turkce, sonunda `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Sunucu saati kaymis (ev PC'sinin saati dakikalarca ileri/geri) -> 120 sn icinde giris surer; disinda Turkce ret VE sunucu gunlugunde saat uyarisi. -> Task 2 test 23-23b.
- Google anahtar adresine ulasilamiyor (internet kesik/yavas) -> onbellekte anahtar varsa giris surer; yoksa "biraz sonra dene", sunucu cokmez. -> Task 2 test 36.
- Turkce harf farkiyla ayni karakter adi ("Ayşe"/"AYŞE", "ışık"/"IŞIK") -> alinmis sayilir. -> Task 3 test 7-8, 12.
- Bekleyen istek sirasinda dugmeye tekrar basma (Giriş, Kayıt ol, Google, Gir) -> ikinci istek gitmez, istek bitince dugme geri acilir (hata olsa bile). -> Task 4 test 50.
- Saatlerce acik sekme / 1 saatten uzun oturumdan sonra baglanti kopmasi ya da Firebase kitinin yuklenememesi -> yeniden girerken sifre sorulmaz (taze belge kitten), kit yoksa Turkce aciklama. -> Task 4 test 47, 49.

---

### Task 1: Kimlik ayari ve modlar

**Files:**
- Create: `server/auth/ayar.js`, `tests/hesap.test.mjs` (kendi `ok()` sayaci, `shadow.test.mjs` bicimi)
- Modify: `server/index.js` (acilista ayar + uyarilar/ret, `GET /auth-config`, `ctx.kimlik`), `config/server.config.json` (`auth.firebase`: `projectId`, `apiKey`, `authDomain`, `appId` - hepsi `""`, `auth.mode` `"dev"` KALIR; yorumlar "Google + firebase-admin" yerine bu parcayi anlatir), `config/tasarim.env` ve `config/night.env` (`AUTH_MODE=dev`), `tests/run.mjs` (`sunucuKur` env'ine `AUTH_MODE: 'dev'`; CEVRIMDISI'ye `['hesap', 'hesap - giris modu, belge dogrulayici, istemci hesap mantigi']`)

**Interfaces:**
- Produces:
  - `kimlikAyari(config: object, env: object, host: string): { mode: 'dev'|'firebase', firebase: { projectId, apiKey, authDomain, appId }, testAnahtarDosyasi: string|null, uyarilar: string[] }` - hatali ayarda Turkce mesajli `Error` firlatir.
  - `istemciAyari(kimlik): { mode, firebase: { apiKey, authDomain, projectId, appId } | null }` (`dev` -> `firebase: null`).
  - `GET /auth-config` -> `istemciAyari(...)` JSON, `Cache-Control: no-store`.
  - `ctx.kimlik = { ...kimlikAyari(...), anahtarBul: null }` (Task 3 `anahtarBul`u doldurur).

- [ ] **Step 1: Test yaz** (`tests/hesap.test.mjs`)
  - `1. Varsayilan dev` - `kimlikAyari({auth:{mode:'dev'}}, {}, '127.0.0.1')` -> `mode === 'dev'`, `uyarilar.length === 0`.
  - `2. AUTH_MODE ayari ezer` - config `firebase` + `projectId:'p'`, env `{AUTH_MODE:'dev'}` -> `'dev'`.
  - `3. firebase + bos projectId acilmaz` - firlatir, mesaj `projectId` ve `docs/DEPLOYMENT.md` icerir.
  - `4. FIREBASE_PROJECT_ID ezer` - `firebase.projectId === 'x'`.
  - `5. dev + disariya acik host uyarir` - host `'0.0.0.0'` -> 1 uyari, `"dev"` icerir; host `'127.0.0.1'` -> 0.
  - `6. Test anahtari sadece yerelde` - `FIREBASE_TEST_KEYS` + host `'0.0.0.0'` -> firlatir; `'127.0.0.1'` -> `testAnahtarDosyasi` dolu ve uyarilardan biri `TEST ANAHTARI` icerir.
  - `7. istemciAyari sizdirmaz` - dev -> `firebase === null`; firebase -> `Object.keys(firebase).sort()` = `['apiKey','appId','authDomain','projectId']`, JSON'da `testAnahtar` gecmez.
  - `8. Bilinmeyen mod` - `'google'` -> firlatir.
  - `9. Yardimci sunucular dev modunda` - `config/tasarim.env` ve `config/night.env` `AUTH_MODE=dev` icerir; `tests/run.mjs` `sunucuKur` ortaminda `AUTH_MODE: 'dev'`.
- [ ] **Step 2: Calistir, kalmali** - `node tests/hesap.test.mjs` (modul yok).
- [ ] **Step 3: Uygula** - `ayar.js` iki fonksiyon; `index.js` acilista `kimlikAyari(config, process.env, HOST)`: hata -> Turkce mesaj + `process.exit(1)`, uyarilar `console.warn` ile buyuk harfli kutu; `/status`'un yanina `/auth-config`.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/hesap.test.mjs` 1-9; `npm run -s test:offline` -> 26 paketin hepsi gecti.
- [ ] **Step 5: Commit + push** - "Hesap 1: giris modu ayari, AUTH_MODE ve /auth-config".

### Task 2: Firebase kimlik belgesi dogrulayicisi

**Files:**
- Create: `server/auth/firebaseBelge.js`, `tests/fixtures/google-test-cert.pem` (Git Bash `openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=crocus-test" -days 3650 -keyout /dev/null -out tests/fixtures/google-test-cert.pem`; SADECE sertifika commit'lenir, ozel anahtar tutulmaz)
- Modify: `tests/hesap.test.mjs`

**Interfaces:**
- Produces (`firebaseBelge.js`):
  - `GOOGLE_ANAHTAR_ADRESI = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'`, `SAAT_PAYI_SN = 120`
  - `belgeDogrula(token: string, { projectId: string, anahtarBul: (kid: string) => Promise<KeyObject|null>, simdiMs?: number }): Promise<{ uid: string, email: string|null, saglayici: string|null }>` - imza `crypto.verify('RSA-SHA256', ...)`, base64url; ret Turkce mesajli `Error`:

    | Durum | Mesaj |
    |---|---|
    | 3 parca degil / JSON bozuk / `alg` != `RS256` | `Giriş belgesi bozuk.` |
    | `kid` icin anahtar yok | `Giriş belgesi tanınmadı.` |
    | imza tutmuyor, `sub` bos ya da >128, `iat`/`auth_time` gelecekte (>120 sn) | `Giriş belgesi geçersiz.` |
    | `aud` != projectId ya da `iss` != `https://securetoken.google.com/<projectId>` | `Giriş belgesi bu oyuna ait değil.` |
    | `exp` gecmiste (>120 sn) | `Oturumun süresi dolmuş, tekrar giriş yap.` |
    | `email_verified !== true` | `E-posta adresin henüz doğrulanmadı.` |

    `iat` gelecekteyse ayrica `console.warn` ile "sunucu saati ... sn geride olabilir".
  - `anahtarCevir(pem: string): KeyObject` - `BEGIN CERTIFICATE` -> `new X509Certificate(pem).publicKey`, degilse `createPublicKey(pem)`.
  - `googleAnahtarKaynagi({ fetchFn = fetch, simdi = Date.now, adres = GOOGLE_ANAHTAR_ADRESI } = {}): (kid) => Promise<KeyObject|null>` - kurallar Global Constraints'te; cekme hatasi + onbellek var -> eski anahtarlar; onbellek yok -> `Error('Giriş şu an doğrulanamıyor, biraz sonra dene.')`.
  - `sabitAnahtarKaynagi(harita: { [kid: string]: string }): (kid) => Promise<KeyObject|null>`

- [ ] **Step 1: Test yaz** - yardimci `imzala(govde, { kid = 'k1', alg = 'RS256', anahtar })` (`crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })`); standart govde: `aud:'crocus-test'`, `iss:'https://securetoken.google.com/crocus-test'`, `sub:'uid-1'`, `email:'a@b.c'`, `email_verified:true`, `iat`=`auth_time`=simdi-10, `exp`=simdi+3600, `firebase:{sign_in_provider:'password'}`.
  - `20. Gecerli belge` -> `{ uid:'uid-1', email:'a@b.c', saglayici:'password' }`.
  - `21. Suresi gecmis` (exp simdi-200) -> `Oturumun süresi dolmuş, tekrar giriş yap.`
  - `22. Saat payi icinde` (exp simdi-60) -> kabul.
  - `23. iat gelecekte` (simdi+600) -> `Giriş belgesi geçersiz.`; `23b.` ayni cagrida `console.warn` "saat" iceren mesajla cagrildi.
  - `24. Yanlis aud`, `25. Yanlis iss` -> `Giriş belgesi bu oyuna ait değil.`
  - `26. Bos sub` -> `Giriş belgesi geçersiz.`
  - `27. Dogrulanmamis e-posta` -> `E-posta adresin henüz doğrulanmadı.`
  - `28. Google saglayici` (`sign_in_provider:'google.com'`) -> kabul, `saglayici === 'google.com'`.
  - `29. Baska anahtarla imzali (ayni kid)` -> `Giriş belgesi geçersiz.`
  - `30. Bilinmeyen kid` -> `Giriş belgesi tanınmadı.`
  - `31. alg none ve HS256` -> `Giriş belgesi bozuk.`
  - `32. Cop` (`'a.b'`, `''`, `'x.y.z'`) -> `Giriş belgesi bozuk.`
  - `33. Imzadan sonra degistirilmis govde` (`sub` degistir, imza ayni) -> `Giriş belgesi geçersiz.`
  - `34. Anahtar onbellegi` - sahte `fetchFn` (`Cache-Control: max-age=100`, iki kid): iki sorgu -> 1 cekme; `simdi` +101 sn -> 2. cekme.
  - `35. Bilinmeyen kid yeniden cekme siniri` - ilk bilinmeyen kid -> cekme; 30 sn sonra ikinci bilinmeyen kid -> cekme YOK; 61 sn sonra -> var.
  - `36. Cekme hatasi` - onbellek varken hata -> eski anahtar doner; onbellek yokken -> `Giriş şu an doğrulanamıyor, biraz sonra dene.`
  - `37. Sertifika ceviri` - `anahtarCevir(fixture)` -> `type === 'public'`, `asymmetricKeyType === 'rsa'`.
- [ ] **Step 2: Calistir, kalmali** (20-37).
- [ ] **Step 3: Uygula** `firebaseBelge.js`.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/hesap.test.mjs` 1-37; `npm run -s test:offline`.
- [ ] **Step 5: Commit + push** - "Hesap 2: Firebase belgesini sunucu kendisi dogruluyor".

### Task 3: Sunucu giris akisi (firebase modu) ve uctan uca sunucu testi

**Files:**
- Modify: `server/auth/auth.js` (`firebase-admin` iskeleti ve "Google + servis anahtari" yorumu kalkar), `server/net/session.js` (`_hello`), `shared/protocol.js` (`ERR.NEED_CHARACTER = 'need_character'`, `ERR.NAME_TAKEN = 'name_taken'` + `ERR_TEXT`), `server/db/repositories.js`, `server/index.js` (`ctx.kimlik.anahtarBul`), `tests/run.mjs` (CEVRIMDISI'ye `['hesap-sunucu', 'hesap - firebase modunda gercek sunucu: belge, karakter, ad']`)
- Create: `tests/hesap-sunucu.test.mjs`

**Interfaces:**
- Consumes: Task 1 `ctx.kimlik`; Task 2 `belgeDogrula`, `googleAnahtarKaynagi`, `sabitAnahtarKaynagi`.
- Produces:
  - `authenticate(hello, kimlik): Promise<{ provider: 'dev'|'firebase', uid, email, displayName, name: string|null }>` - `dev`: bugunku gibi (ad sart, `uid` = kucuk harf ad). `firebase`: `hello.token` yoksa `Giriş belgesi eksik.`; `belgeDogrula(token, { projectId, anahtarBul })`; `name = sanitizeName(hello.name)` (null olabilir).
  - `index.js`: `kimlik.testAnahtarDosyasi` varsa `sabitAnahtarKaynagi(JSON.parse(dosya))`, yoksa `googleAnahtarKaynagi()`.
  - `_hello` (firebase): karakter yoksa -> ad yoksa `ERR.NEED_CHARACTER` (`Karakterini oluştur.`), `adAlinmisMi(ad)` ise `ERR.NAME_TAKEN` (`Bu ad alınmış.`), ikisinde de baglanti kapanir; yoksa olusturur. Karakter VARSA HELLO'daki ad/gorunus yok sayilir. `players.auth_provider = 'firebase'`.
  - `adAlinmisMi(ad: string): boolean` (`repositories.js`) - butun karakter adlarini `toLocaleLowerCase('tr')` ile karsilastirir (karakter acilirken calisir, seyrek).
  - `tests/hesap-sunucu.test.mjs`: kendi sunucusunu kurar - `PORT=8096`, `HOST=127.0.0.1`, `DB_FILE=data/db/test-hesap.sqlite` (oncesinde silinir), `AUTH_MODE=firebase`, `FIREBASE_PROJECT_ID=crocus-test`, `FIREBASE_TEST_KEYS=<testin yazdigi gecici JSON>`; `ws` ile baglanir; sonunda sunucuyu kapatir, veritabanini siler.

- [ ] **Step 1: Test yaz** (`tests/hesap-sunucu.test.mjs`; belge imzalama Task 2 testindeki gibi)
  - `1. /auth-config` -> `mode === 'firebase'`, `firebase.projectId === 'crocus-test'`, govdenin anahtarlari tam `['firebase','mode']`, `firebase`in anahtarlari tam dort web ayari (test anahtari yolu sizmaz).
  - `2. Belge yok` -> `auth_failed`, `Giriş belgesi eksik.`
  - `3. Dogrulanmamis e-posta` -> `auth_failed`, `E-posta adresin henüz doğrulanmadı.`
  - `4. Gecerli belge, ad yok` -> `need_character`.
  - `5. Gecerli belge + 'Ayşe'` -> `welcome`, `you.isNew === true`, `you.name === 'Ayşe'`.
  - `6. Ayni uid, ad 'Başkası'` -> `welcome`, `isNew === false`, `you.name === 'Ayşe'`.
  - `7. Baska uid, 'AYŞE'` ve `8. 'ayşe'` -> `name_taken`, `Bu ad alınmış.`
  - `9. Suresi gecmis` -> `auth_failed`, `Oturumun süresi dolmuş, tekrar giriş yap.`
  - `10. Sunucu ciktisinda TEST ANAHTARI uyarisi var`.
  - `11. players satiri` - salt-okunur sqlite: `auth_provider === 'firebase'`, `email` belgedeki.
  - `12. 'ışık' acildiktan sonra 'IŞIK'` -> `name_taken`.
- [ ] **Step 2: Calistir, kalmali** - `node tests/hesap-sunucu.test.mjs`.
- [ ] **Step 3: Uygula** (auth.js, session.js, protocol.js, repositories.js, index.js).
- [ ] **Step 4: Calistir, gecmeli** - `node tests/hesap-sunucu.test.mjs` hepsi; sonra tam `npm test` ARKA PLANDA -> 37 paketin hepsi gecti (27 cevrimdisi + 10 cevrimici, bugunku 35 `dev`'de aynen).
- [ ] **Step 5: Commit + push** - "Hesap 3: sunucu firebase modunda belge, karakter ve ad kurallari".

### Task 4: Istemci hesap modulu (saf, kit enjekte edilir)

**Files:**
- Create: `client/js/ui/hesap.js` (ust seviyede `window`/`document`'e DOKUNMAZ; Node'da import edilir)
- Modify: `tests/hesap.test.mjs`

**Interfaces:**
- Produces (`hesap.js`):
  - `FIREBASE_SURUM = '13.4.0'`, `TEKRAR_GONDER_SN = 30`, `SIFIRLAMA_MESAJI = 'Bu adres kayıtlıysa sıfırlama bağlantısı gönderildi.'`
  - `HATA_METINLERI: Record<string, string>` - en az: `auth/invalid-credential`, `auth/wrong-password`, `auth/user-not-found` -> `E-posta ya da şifre yanlış.`; `auth/invalid-email` -> `Geçerli bir e-posta adresi yaz.`; `auth/email-already-in-use` -> `Bu e-posta zaten kayıtlı. Giriş yapmayı dene.`; `auth/weak-password` -> `Şifre en az 6 karakter olmalı.`; `auth/missing-password` -> `Şifreni yaz.`; `auth/too-many-requests` -> `Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.`; `auth/network-request-failed` -> `İnternet bağlantısı yok ya da Firebase'e ulaşılamıyor.`; `auth/popup-blocked` -> `Tarayıcı açılır pencereyi engelledi. İzin verip tekrar dene.`; `auth/popup-closed-by-user`, `auth/cancelled-popup-request` -> `Google girişi yarıda kaldı.`; `auth/unauthorized-domain` -> `Google ile giriş bu adreste açık değil.`; `auth/user-disabled` -> `Bu hesap kapatılmış.`; `auth/invalid-api-key`, `auth/api-key-not-valid.-please-pass-a-valid-api-key.` -> `Giriş ayarları eksik ya da yanlış. Sunucu yöneticisine haber ver.`; `auth/operation-not-allowed` -> `Bu giriş yöntemi henüz açık değil.`. Bilinmeyen -> `Giriş yapılamadı. Biraz sonra tekrar dene.`
  - `hataMesaji(h: {code?: string} | string): string`
  - `adimSec({ mode, hazir, kullanici, karakterVar }): 'yukleniyor'|'hesap'|'dogrula'|'karakter-yeni'|'karakter-donen'` - `dev` -> `karakter-yeni`; `!hazir` -> `yukleniyor`; kullanici yok -> `hesap`; `!kullanici.dogrulandi` -> `dogrula`; `karakterVar` -> `karakter-donen`, degilse `karakter-yeni`.
  - `kilitliCalistir(dugmeler: {disabled: boolean}[], fn: () => Promise<T>): Promise<T>` - fn bitene kadar hepsi `disabled`, `finally`'de eski haline.
  - `class Hesap { constructor({ kitYukle }?); kur(firebaseAyar): Promise<void>; onDegisti(fn: (k: null | { uid, email, dogrulandi }) => void): void; girisYap(eposta, sifre); kayitOl(eposta, sifre); googleIleGiris(); dogrulamaGonder(); dogrulandiMi(): Promise<boolean>; sifreSifirla(eposta): Promise<string>; belge(): Promise<string>; cikis() }` - varsayilan `kitYukle` iki gstatic modulunu `import()` eder ve birlestirir; `kur` `auth.languageCode = 'tr'` ve `browserLocalPersistence`; butun metotlar hatayi `hataMesaji` ile Turkce `Error`a cevirir (`.code` korunur); `kayitOl` sonrasinda `sendEmailVerification`; `dogrulandiMi` `reload` + `getIdToken(true)`; `sifreSifirla` `auth/user-not-found`'u yutar ve her zaman `SIFIRLAMA_MESAJI` doner; `googleIleGiris` `auth/operation-not-allowed` icin `Google ile giriş henüz açık değil.`; `kitYukle` reddederse `Giriş kiti yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.`

- [ ] **Step 1: Test yaz** (sahte kit: cagrilari kaydeden nesne)
  - `40. adimSec tablosu` - alti durumun her biri.
  - `41. hataMesaji` - her anahtar Turkce mesaj verir, bilinmeyen kod ve duz metin -> genel mesaj.
  - `42. kayitOl dogrulama postasi yollar` - `createUserWithEmailAndPassword` sonra `sendEmailVerification(o kullanici)`.
  - `43. dogrulandiMi belgeyi yeniler` - `reload` ve `getIdToken(true)` cagrildi; `emailVerified` doner.
  - `44. sifreSifirla sizdirmaz` - `user-not-found` -> `SIFIRLAMA_MESAJI`; `invalid-email` -> Turkce hata.
  - `45. Google kapali` - `operation-not-allowed` -> `Google ile giriş henüz açık değil.`
  - `46. kur Turkce ve kalici` - `languageCode === 'tr'`, `setPersistence(browserLocalPersistence)`.
  - `47. belge() zorlamadan alir` - `getIdToken()` argumansiz (kit kendisi yeniler).
  - `48. Metinler Turkce` - `HATA_METINLERI` degerleri ve sabit mesajlarda `ASCII_KALIPLAR` (tests/ui-gorsel.test.mjs'ten import) yok; `FIREBASE_SURUM` `client/` altinda tek dosyada.
  - `49. Kit yuklenemezse` - reddeden `kitYukle` -> `Giriş kiti yüklenemedi...`
  - `50. kilitliCalistir` - fn sirasinda `disabled === true`; fn hata atsa da sonra `false`; iki eszamanli cagri -> fn bir kez (ikinci, kilitliyken hemen doner).
- [ ] **Step 2: Calistir, kalmali** (40-50).
- [ ] **Step 3: Uygula** `hesap.js`.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/hesap.test.mjs`; `npm run -s test:offline`.
- [ ] **Step 5: Commit + push** - "Hesap 4: istemci hesap modulu ve Turkce hata metinleri".

### Task 5: Giris ekrani adimlari ve Google dugmesi

**Files:**
- Modify: `client/index.html`, `client/css/style.css` (Giris ekrani bolumu), `client/js/main.js` (giris akisi), `client/js/net.js` (`connect` reddinde `err.code = m.code`), `tests/ui-gorsel.test.mjs` (test 15'in id listesi + yeni test), `.claude/launch.json` (`dev-tasarim-hesap`: `node --env-file=config/tasarim-hesap.env server/index.js`, port 8095)
- Create: `config/tasarim-hesap.env` (`PORT=8095`, `DB_FILE=data/db/tasarim-hesap.sqlite`, `AUTH_MODE=firebase`, `FIREBASE_PROJECT_ID=crocus-tasarim`), `assets/ui/google/g-logo.svg` + `assets/ui/google/KAYNAK.txt`

**Interfaces:**
- Consumes: Task 1 `/auth-config`; Task 3 `need_character`, `name_taken`; Task 4 `Hesap`, `adimSec`, `kilitliCalistir`, `hataMesaji`, `TEKRAR_GONDER_SN`.
- Produces (isaretleme): `#login-hesap` icine `.login-ayirici` ("ya da") ve `button#hesap-google.btn-google` (`<img src="/assets/ui/google/g-logo.svg" alt="">` + `Google ile giriş yap`); yeni `#login-dogrula` (`#dogrula-metin`, `#dogrula-tamam` "Doğruladım", `#dogrula-tekrar` "Tekrar gönder", `#dogrula-cikis` "Çıkış", `#dogrula-durum`); `#login-karakter` icinde `#karakter-yeni` (bugunku ad + gorunus + gir) ve `#karakter-donen` (`#donen-ad` "Hoş geldin, …", `#donen-gir` "Gir", `#donen-cikis` "Çıkış"); firebase modunda `#karakter-yeni` altinda da `#yeni-cikis` "Çıkış".
- Akis (`main.js`): acilista `/auth-config`; `dev` -> bugunku giris AYNEN; `firebase` -> `Hesap.kur` + `onDegisti` -> `adimSec({ mode, hazir, kullanici, karakterVar: !!localStorage['crocus.karakter.' + uid] })` hangi adimi gosterecegini soyler. Hesap adimi: "Giriş yap" -> `girisYap`; "Kayıt ol" -> `kayitOl` (sonra Doğrula adimi); "Şifremi unuttum" -> `sifreSifirla(e-posta kutusu)`, donen mesaj durum satirinda; Google -> `googleIleGiris`. Doğrula adimi: metinde e-posta; "Doğruladım" -> `dogrulandiMi()` false ise `Henüz doğrulanmamış görünüyor.`; "Tekrar gönder" -> `dogrulamaGonder`. Hatalar `#hesap-durum`/`#dogrula-durum` satirina (zaten Turkce). Yeni cihazda `karakterVar` bilinmez -> `karakter-yeni` gosterilir; hesabin karakteri varsa sunucu ad/gorunusu yok sayip onunla sokar (Task 3). Gir: `net.connect({ token: await hesap.belge(), name?, appearance? })`; `need_character` -> `karakter-yeni`; `name_taken` -> durum satiri `Bu ad alınmış.`; WELCOME -> `localStorage['crocus.karakter.' + uid] = you.name`, sohbetteki "hoş geldin" `welcome.you.name`. Butun dugme eylemleri `kilitliCalistir` icinde. Baglanti kopunca giris geri gelir ve `adimSec`'in sectigi adim gosterilir. "Tekrar gönder" `TEKRAR_GONDER_SN` boyunca kapali, uzerinde geri sayim.

- [ ] **Step 1: Logo (kullanici izni)** - kullaniciya indirilecek dosyayi, kaynagi (Google'in resmi "Sign in with Google" marka sayfasi, developers.google.com/identity/branding-guidelines indirme paketi) ve boyutu soyle, ONAY BEKLE. Paketten SADECE standart renkli G logosu SVG'si `assets/ui/google/g-logo.svg`'ye; `KAYNAK.txt`: adres, tarih, "Google marka kurallari geregi degistirilmez". (Bu adim alt ajana verilmez - kullaniciyla konusan oturum yapar.)
- [ ] **Step 2: Test yaz** (`tests/ui-gorsel.test.mjs`)
  - `15.` id listesine yeni id'ler eklenir; `#login-dogrula` ve `#karakter-donen` isaretlemede `hidden`.
  - `34. Google dugmesi` - `#hesap-google` var, metni `Google ile giriş yap`, `img src` dosyasi diskte, CSS'te `.btn-google` zemini `#FFFFFF`/`#fff`.
  - `30.` index.html Turkce testi yeni metinleri de kapsar (degismeden gecmeli).
- [ ] **Step 3: Calistir, kalmali** - `node tests/ui-gorsel.test.mjs`.
- [ ] **Step 4: Uygula** isaretleme, CSS (`.login-ayirici`, `.btn-google` - Global Constraints'teki Google acik temasi; disinda piksel cerceve), `main.js` akisi, `net.js` hata kodu.
- [ ] **Step 5: Calistir, gecmeli** - `node tests/ui-gorsel.test.mjs`, `npm run -s test:offline`.
- [ ] **Step 6: Gorsel kontrol** - `preview_start dev-tasarim-hesap` (8095): Hesap adimi 1366x768 ve 375x812 ekran goruntusu (Google dugmesi, "ya da", alt baglar); bos `apiKey` ile "Giriş yap" -> durum satirinda `Giriş ayarları eksik ya da yanlış...` (Turkce, Ingilizce kod yok); konsolda yakalanmamis hata yok. `#login-dogrula` ve `#karakter-donen`i gecici gorunur yapip (javascript_tool, kaydetmeden) goruntusunu al. `preview_start dev-tasarim` (8097, `dev`): giris BUGUNKU GIBI (ad yaz gir) calisiyor. Kullanicinin 8080/8098'ine dokunma.
- [ ] **Step 7: Commit + push**, kullaniciya ekran goruntulerini (`SendUserFile`) goster.

### Task 6: Son tur, rehber ve belgeler

**Files:**
- Modify: `docs/DEPLOYMENT.md` (2.8 bastan: spec 10. bolumdeki Firebase adimlari, 9. bolumdeki gecis gunu - veritabani KENARA kaldirilir, silinmez -, ciplak IP + Google riski, `dev`/test anahtari uyarilari), `docs/CONTENT.md` (yeni bolum "41. Hesap sistemi": modlar, `AUTH_MODE`/`FIREBASE_PROJECT_ID`/`FIREBASE_TEST_KEYS`, `/auth-config`, hata metinlerinin yeri `client/js/ui/hesap.js`, kit surumunu yukseltme = tek sabit)

- [ ] **Step 1:** Tam `npm test` (arka planda) -> 37 paketin hepsi gecti.
- [ ] **Step 2:** Belgeleri yaz; `ASCII` yazim belge geleneginde.
- [ ] **Step 3:** Son gorsel tur: `dev-tasarim-hesap` dort adim (masaustu + 375 px), `dev-tasarim` dev girisi; konsol hatasi yok.
- [ ] **Step 4:** Commit + push; kullaniciya ozet + ekran goruntuleri + "simdi Firebase projesini birlikte kuralim" (rehberin adimlari; hesap/sifre kullanicinin).

**Planin disinda (kullaniciyla birlikte, sonra):** gercek Firebase projesini kurma, `config/server.config.json`'a web ayarlarini yazma, 8080'de gecis gunu (kullanici onayiyla) ve gercek e-postayla uctan uca deneme.
