# Gorsel yenileme 2. parca: hesap sistemi (e-posta + Firebase)

Tarih: 2026-12-01 - Dal: `gorsel-2-hesap` (main c075757 ustunde)
Onceki parca: `2026-11-30-gorsel-1-arayuz-design.md` (11. bolum bu kararin
kaynagi: "Giris e-posta + Firebase hesabi; kimse sadece isim yazip girmeyecek").

## 1. Amac ve neden

Bugun sunucu `dev` modunda: oyuncu bir ad yazar, hesap = o ad. Internete
acik sunucuda bu bir DELIK - "Onur" yazan herkes Onur'un karakteriyle girer.
Kullanici: "kimse direkt isim yazip girmeyecek. Oyuncularin maillerini kayit
edip Firebase uzerinde hesaplarini tutacagiz."

Firebase SADECE kimlik icin: "bu kisi bu e-postanin sahibi" diye kefil olur.
Karakter, esya, arazi, akce... her sey bugunku gibi sunucunun kendi SQL
veritabaninda kalir (kullanici: "sadece giris icin firebase istiyorum,
karakter detaylarini sunucuda bir SQL'de tutariz").

## 2. Hedefler / hedef disi / olmamasi gerekenler

Hedefler
- E-posta + sifre ile kayit ve giris; e-posta DOGRULANMADAN oyuna girilmez.
- "Google ile giris yap" dugmesi simdiden yerinde ve calisir (kullanici:
  "google ile giris butonu yerini ve goruntusunu de ayarla, sonra
  ugrasilmasin"). Firebase'de Google saglayicisi kapaliyken dugme gorunur
  ama "Google ile giriş henüz açık değil" der.
- Sifremi unuttum: sifirlama postasi.
- Giris hatirlanir: sayfa yenilenince sifre sorulmaz; "Çıkış" hesap degistirir.
- Hesap basina BIR karakter; ad ilk giriste karakter adiminda secilir.
- Sunucu, istemcinin yolladigi Firebase kimlik belgesini (ID token) KENDISI
  dogrular; dogrulamayan hicbir baglanti oyuna giremez.

Hedef disi (bu parcada yok)
- Hesap silme, e-posta degistirme, sifre degistirme ekrani (Firebase
  postasindaki baglanti yeter).
- Birden fazla karakter, karakter silme.
- Eski karakterleri tasima (bkz. 9. bolum - sifirdan baslanir).
- Mobil uygulama (WebView) icin Google girisi - bkz. 12. bolum notu.

Olmamasi gerekenler (calissa bile basarisizlik sayilir)
- Gizli bir anahtarin (servis hesabi JSON'u vb.) depoya girmesi. Depo
  HERKESE ACIK.
- `dev` modunun gercek sunucuda fark edilmeden acik kalmasi.
- Testlerin internete ya da gercek bir Firebase projesine baglanmasi.
- Oyuncuya Ingilizce Firebase hata metni gostermek ("auth/wrong-password").
- Bir oyuncunun baska bir hesabin karakterine girebilmesi.

## 3. Kisitlar

- Kati kurallar gecerli: istemci sekil cizmez (PNG), haritalar Tiled'dan,
  araclar `--force` olmadan ustune yazmaz.
- Istemcide derleyici yok: duz ES modulleri.
- Sunucunun tek bagimliligi `ws`; yeni paket eklenmez.
- Testler kendi sunucusunu ve veritabanini kurar (`npm test`, port 8099),
  internetsiz calisir.
- Tum SQL `server/db/repositories.js` icinde kalir (Asama 2'de PostgreSQL).
- Baglanti adresi sabit yazilmaz (`location.host`).
- Oyuncunun gordugu her yazi duzgun Turkce (1. parcanin kurali, test 30/32).
- Google, giris dugmesinde KENDI resmi renkli "G" logosunun ve "Google ile
  giriş yap" yazisinin degistirilmeden kullanilmasini sart kosar: logo
  piksele cevrilmez; cerceve ve yerlesim bizim piksel dilimizde.

## 4. Yaklasimlar

Tarayici tarafi ilk ikisinde ayni; fark sunucunun "kapi gorevlisinde".

A) Firebase'in tarayici kiti + sunucuda resmi `firebase-admin` paketi.
   + Dogrulama kodunu Google yazmis.
   - Tek is icin agir paket (7 dogrudan + 2 istege bagli bagimlilik; alt
     paketleriyle genelde yuzu asar), sunucunun bugun tek bagimliligi var.
   - Paket belgeyi Google'in CANLI anahtarlariyla dogrular: internetsiz
     testte "dogrulanmamis e-posta giremez", "suresi gecmis belge giremez"
     sinanamaz (Firebase'in yerel taklit sunucusu Java + ayri arac ister).

B) Kit yok: tarayici Firebase'e dogrudan web adresleriyle (REST) konusur,
   sunucu kendisi dogrular.
   + Hic yeni kod yuklenmez.
   - Google girisi (acilir pencere/yonlendirme) ve oturum yenileme bastan
     yazilir: en cok kod, en kirilgan yol.

C) SECILEN - Karma: tarayicida Firebase kiti, sunucuda kendi kucuk
   dogrulayicimiz (Node'un yerlesik `crypto`su).
   + Google girisi, dogrulama/sifirlama postalari, oturum hatirlama kitten.
   + Sunucuya paket girmez.
   + Testte kendi anahtar ciftimizi uretip butun ret kurallarini internetsiz
     sinariz.
   - Dogrulama kodu bizim sorumlulugumuz: testlerle kapatilir.
   Kullanici: "hangisi iyi diyorsan onu yapalim".

## 5. Kullanicinin kararlari (koddan okunmaz)

- Firebase sadece giris; oyun verisi sunucunun SQL'inde.
- Eski karakterler TASINMAZ, herkes sifirdan baslar ("zaten dunyayi
  gelistirme basamaginda haritalarda da degisime gideriz").
- E-posta + sifre; Google dugmesi simdiden yerinde ve calisir halde.
- Akisi onayladi (6. bolum): dogrulama zorunlu, giris hatirlanir, hesap
  basina bir karakter, `dev` sadece test/yerel.

## 6. Giris ekrani akisi

Uc adim, hepsi giris manzarasinin (1. parca) ustunde, ayni panel stilinde:

```
[Hesap]   E-posta  [______________]
          Şifre    [______________]
          [      Giriş yap       ]        <- ana dugme (safran)
          ─────────── ya da ───────────
          [ (G) Google ile giriş yap ]    <- resmi G logosu, beyaz zemin
          Kayıt ol   ·   Şifremi unuttum
          (durum satiri: hatalar Turkce)

[Doğrula] "ayse@posta.com adresine doğrulama bağlantısı gönderdik."
          [ Doğruladım ]   Tekrar gönder   ·   Çıkış

[Karakter] ilk giris : ad + ten + sac + onizleme -> [Meadowbrook'a gir]
           sonrakiler: "Hoş geldin, Ayşe"         -> [Gir]   ·   Çıkış
```

- Acilista: Firebase oturumu hatirliyorsa Hesap adimi atlanir; dogrulanmis
  ise dogrudan Karakter adimi. Firebase yuklenirken panel "Yükleniyor..." der.
- "Kayıt ol": ayni e-posta/sifre kutulari; hesap acilir, dogrulama postasi
  gider, Doğrula adimina gecilir.
- "Doğruladım": kullanici bilgisi yenilenir VE kimlik belgesi zorla
  yenilenir (eski belge hala `email_verified:false` tasir); dogrulanmissa
  Karakter adimi, degilse "Henüz doğrulanmamış görünüyor."
- "Tekrar gönder": kisa bekleme suresiyle (art arda basilamaz).
- "Şifremi unuttum": e-posta kutusundaki adrese sifirlama postasi; sonuc
  her durumda ayni Turkce mesaj ("Bu adres kayıtlıysa sıfırlama bağlantısı
  gönderildi.") - hangi e-postanin kayitli oldugu sizdirilmaz.
- Google: acilir pencere; Google hesaplari zaten dogrulanmis sayilir,
  Doğrula adimi atlanir.
- Karakteri olmayan hesap Karakter adiminda ad+gorunus secer; ad alinmissa
  "Bu ad alınmış." ve adim bos kalmaz.
- Baglanti kopunca (1. parcadaki gibi) giris geri gelir; oturum hatirlandigi
  icin Karakter adimina doner.
- Butun Firebase hata kodlari Turkce mesaja cevrilir (yanlis sifre, kayitli
  e-posta, zayif sifre (<6), cok fazla deneme, ag hatasi, Google kapali,
  acilir pencere engellendi/kapatildi, bilinmeyen -> genel mesaj).
- Gorsel: 1. parcanin cerceve/dugme/girdi siniflari; ayirici "ya da" cizgisi
  ve Google dugmesi yeni. G logosu Google'in resmi dosyasindan (PNG/SVG);
  indirme uygulamada kullanicidan izin alinarak yapilir, lisans notuyla
  `assets/` altina konur.

## 7. Sunucu: kimlik belgesi dogrulayicisi (kapi gorevlisi)

Istemci HELLO mesajinda Firebase ID token'i (`token`) gonderir. Sunucu:

1. Basligi okur: `alg` = `RS256`, `kid` bilinen bir Google anahtarinin adi.
2. Imzayi o anahtarla dogrular (Node `crypto`, harici paket yok).
   Anahtarlar: `https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`
   (x509 PEM). Yanitin `Cache-Control: max-age` suresi kadar bellekte
   tutulur; bilinmeyen `kid` gelirse bir kez yeniden cekilir.
3. Icerik kurallari: `aud` = projectId, `iss` =
   `https://securetoken.google.com/<projectId>`, `exp` gelecekte, `iat` ve
   `auth_time` gecmiste (kucuk saat kaymasi payiyla), `sub` bos degil.
4. `email_verified` true DEGILSE ret: "E-posta adresin henüz doğrulanmadı."
5. Kimlik: `{ provider: 'firebase', uid: sub, email }`. Sifre ve Google ile
   acilan hesaplar Firebase'de ayni uid'i tasidigi icin `auth_provider`
   tek deger: `'firebase'`.

Ret durumunda bugunku gibi `ERR.AUTH_FAILED` + Turkce sebep, baglanti kapanir.

Belge (1 saat gecerli) SADECE baglanirken istenir; oyun sirasinda suresinin
dolmasi oyuncuyu dusurmez. Yeniden baglanirken istemci kitten taze belge alir.

Dogrulayici anahtar KAYNAGINI disaridan alir (varsayilan: yukaridaki Google
adresi). Testler kendi urettikleri anahtari verir. Test anahtari gercek
sunucuda kazara acilamamali: sadece acik bir ortam degiskeniyle ve sunucu
acilisinda yuksek sesle uyararak.

## 8. Hesap ve karakter

- `players` tablosu aynen: `auth_provider='firebase'`, `auth_uid` = Firebase
  uid, `email`. Ban (`banned_until`) ve yonetim araci bugunku gibi calisir.
- Hesap basina bir karakter (`getCharacterByPlayer`).
- Karakter yoksa: HELLO'daki ad + gorunusle olusturulur; ad yoksa ya da
  alinmissa sunucu bunu istemciye ozel bir cevapla soyler, istemci Karakter
  adimina doner. (Protokolun tam bicimi kurucuya birakildi - 11. bolum.)
- Karakter varsa HELLO'daki ad/gorunus YOK SAYILIR (kimse karakter adini
  HELLO ile degistiremez).
- Ayni karakter baska yerde aciksa eskisi dusurulur (bugunku kural).

## 9. Ayarlar, modlar ve gecis gunu

- `config/server.config.json`: `auth.mode` (`dev` | `firebase`) ve
  `auth.firebase`: `projectId` + tarayicinin istedigi web ayarlari
  (`apiKey`, `authDomain`, `appId`). Bunlar GIZLI DEGIL: tarayicida zaten
  herkes gorur, Firebase'in belgeleri de boyle der. Gizli hicbir sey yok.
- Istemci bu web ayarlarini sunucudan kucuk bir uc noktayla alir (mod +
  web ayarlari); boylece adres/proje istemci koduna sabit yazilmaz.
- `AUTH_MODE` ortam degiskeni ayari ezer. Testler, `dev-tasarim` (8097) ve
  `dev:night` (8098) acikca `AUTH_MODE=dev` ile calisir - gercek sunucu
  `firebase`e gecince testler bozulmaz.
- `dev` modu ve sunucu disaridan erisilebilir (`host` 0.0.0.0) ise acilista
  buyuk uyari. `firebase` modu ama `projectId` bos ise sunucu ACILMAZ ve ne
  yapilacagini Turkce soyler.
- `dev` modunda giris ekrani bugunku gibi (ad yaz gir) kalir - yerel ve test
  icin. `firebase` modunda ad kutusu sadece Karakter adiminda.

Gecis gunu (kullanici Firebase'i kurduktan sonra, 8080):
1. Sunucuyu kapat. 2. `data/db/crocus.sqlite` -> `crocus-eski.sqlite` olarak
KENARA KALDIR (silme yok; geri donus mumkun). 3. Ayarlari `firebase`e cevir.
4. Ac: bos veritabaniyla baslar. Bu adimlar rehberde; veritabanini kaldirma
islemini kullanici onaylamadan yapilmaz.

## 10. Kullanicinin Firebase'de yapacaklari (rehber yazilacak)

`docs/DEPLOYMENT.md` 2.8 bolumu yeniden yazilir (eski metin "Google +
firebase-admin + servis anahtari" diyor, artik gecersiz):
1. console.firebase.google.com -> proje ac (ucretsiz Spark plani yeter).
2. Authentication -> Sign-in method: "E-posta/Şifre" ac; Google'i istersen ac.
3. Authentication -> Templates: dil Turkce.
4. Proje ayarlari -> Web uygulamasi ekle -> `apiKey`, `authDomain`,
   `projectId`, `appId` degerlerini `config/server.config.json`'a yaz.
5. Authentication -> Settings -> Authorized domains: oyunun acildigi alan adi.
Hesap acma, giris ve sifre adimlari KULLANICININ; Claude sadece yol gosterir.

Bilinen risk: Google acilir penceresi, sayfanin acildigi alan adinin yetkili
listede olmasini ister. Ev sunucusuna ciplak IP ile girilince Google girisi
calismayabilir (e-posta/sifre etkilenmez). O durumda dugme Turkce aciklama
gosterir; cozum alan adi (Oracle asamasi ya da ucretsiz DDNS). Kurucu bunu
`localhost` ile sinar.

## 11. Testler

Cevrimdisi (yeni paket, `run.mjs` CEVRIMDISI listesine):
- Dogrulayici: kendi RSA anahtar ciftiyle imzalanmis belgeler -> gecerli
  kabul; suresi gecmis, gelecekte `iat`, yanlis `aud`, yanlis `iss`, bos
  `sub`, `email_verified:false`, bozuk imza, bilinmeyen `kid`, `alg:none`/HS256
  -> ret. Anahtar onbellegi `max-age`'e uyuyor.
- Mod kurallari: `firebase` + bos `projectId` acilmiyor; `AUTH_MODE` eziyor.
- Turkce: yeni giris adimlarinin metninde ASCII kalinti yok (test 30'un
  genisletilmesi); her Firebase hata kodunun Turkce karsiligi var.
Cevrimici (gercek sunucu, test anahtariyla `firebase` modunda ayri sunucu):
- Gecerli belge + yeni hesap -> karakter adimi istenir -> ad ile girer.
- Ayni uid ikinci giris -> ayni karakter, HELLO'daki ad yok sayilir.
- Dogrulanmamis e-posta / gecersiz belge -> baglanti reddedilir.
- Alinmis ad -> "Bu ad alınmış."
- Bugunku 35 paket `AUTH_MODE=dev` ile aynen gecer.

## 12. Sonraki parcalara notlar

- Google Play / App Store (WebView/Capacitor): acilir pencereyle Google
  girisi WebView'da calismaz; o asamada yonlendirme ya da yerel eklenti.
- Hesap silme ve KVKK/gizlilik metni: herkese acilmadan once.

## 13. Kurucuya birakilanlar

- HELLO / "karakter gerekli" protokolunun tam bicimi (yeni S2C mesaji mi,
  ozel hata kodu mu) - kural: karakteri olan hesap HELLO ile ad degistiremez.
- Firebase JS kitinin surumu: Firebase'in kendi adresinden (gstatic), sabit
  ve en az iki haftalik bir surum; modul adresi tek yerde.
- Kucuk saat kaymasi payinin degeri, "Tekrar gönder" bekleme suresi.
- Uc noktanin adi (`/auth-config` gibi) ve istemcide hesap kodunun dosya
  duzeni (`client/js/ui/hesap.js` gibi).
- G logosunun PNG mi SVG mi oldugu (Google'in resmi dosyasi neyse).
