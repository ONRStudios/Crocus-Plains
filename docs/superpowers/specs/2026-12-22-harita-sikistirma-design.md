# Harita indirmesi: sikistirma ve onbellek (buyuk bolge yolu 3. adim) - kisa tasarim

## Amac ve neden

Buyuk bolgeler (ESO gibi, 15x15-20x20 chunk) gelince harita beklemeden acilmali, sunucu ve
oyuncunun baglantisi bosuna yorulmamali. Yol haritasinda 3. adim "haritayi istemciye parca parca
indirmek" idi. Olcum bunu degistirdi:

- Sunucu (`server/index.js` `serveStatic`) dosyalari SIKISTIRMADAN gonderiyor ve ETag/Last-Modified
  vermiyor. `Cache-Control: no-cache` dogrulayicisiz oldugu icin her sahne gecisinde .tmj, .tsj ve
  data/*.json BASTAN iniyor.
- Sikistirinca: homestead 1021 KB -> 11 KB, meadowbrook 158 KB -> 14 KB.
- 20x20 chunk deneme bolgesi (meadowbrook dosenerek, 640x624, 116 bin nesne): ham 20,7 MB, gzip
  1,2 MB; JSON.parse 154 ms + TiledMap 211 ms (bu PC), ~50 MB bellek. Acilis 2 sn'lik sahne
  kartinin (SCENE_CARD_MS) arkasinda kaliyor.

Kullanici karari (2026-12-22): once sikistirma ve onbellek; gercek parca parca indirme, ilk gercek
bolge cizildikten sonra zayif bir cihazda olculup gerekirse yapilir.

## Yaklasimlar

- **A. Sikistirma + onbellek (SECILDI).** Sunucu metin dosyalarini gzip'le yollar, her dosyaya
  ETag verir, degismemis dosyaya 304 doner. Istemci degismez: `fetch(..., { cache: 'no-cache' })`
  tarayicida zaten If-None-Match ile dogrular. Kucuk is, bugunku butun haritalara hemen yarar.
- **B. Gercek parca parca indirme (ERTELENDI).** Istemci yalniz cevresindeki chunk'lari ister.
  Yurume tahmini (`world.setMap`), isik/golge, M paneli (`bolgeHaritasiPikselleri`), nesneler hep
  "butun harita elde" diye yazilmis; hepsine dokunur. Kazanci bellek ve zayif cihazda acilis;
  bugunku olcekte kucuk.
- (Brotli dusunuldu, alinmadi: tarayicilar `br`'yi yalniz HTTPS'te ister, sunucu bugun duz http.)

## Hedefler

1. Metin turleri (`.tmj .tsj .json .js .css .html .svg .txt`) istek `Accept-Encoding`'inde gzip
   varsa `Content-Encoding: gzip` ile gider; yanitta `Vary: Accept-Encoding`. Zaten sikistirilmis
   turler (`.png .ogg .mp3 .wav .ttf`) oldugu gibi gider.
2. Her statik dosyaya zayif ETag (boyut + degisme zamani). `If-None-Match` tutarsa 304, govde yok.
   PNG dahil. Bugunku `Cache-Control` kurali aynen kalir (PNG `max-age=300`, digerleri `no-cache`),
   yani haritayi Tiled'da kaydedip sayfayi yenileyince yeni harita gorunmeye devam eder.
3. Sikistirma oyun tick'ini DURDURMAZ: zlib'in asenkron yolu (is parcacigi havuzu); sikistirilmis
   bayt bellekte tutulur (anahtar: yol + boyut + degisme zamani), ayni dosyaya ayni anda gelen
   istekler tek sikistirmayi bekler. Onbellegin toplam boyutu sinirli (en eskisi atilir).
4. Olcum belgelenir: meadowbrook ve homestead icin once/sonra inen bayt; tarayicida ayni sahneye
   ikinci giriste haritanin 304 ile geldigi.

## Hedef disi

- Gercek parca parca indirme (B) - kosul: ilk gercek bolge zayif cihazda yavas acilirsa.
- Brotli, WebSocket mesaj sikistirmasi, istemcide sahneler arasi harita onbellegi, .tmj bicimini
  degistirmek (ornegin base64+zlib katman verisi).

## Olmamasi gerekenler

- Buyuk bir dosya istenirken oyun tick'inin takilmasi.
- Dosya degistikten sonra eski icerigin (ya da eski ETag'in) gitmesi.
- Dizin disina cikma korumasinin, `/status`, `/health`, `/auth-config` yanitlarinin degismesi.
- Gzip istemeyen istemciye sikistirilmis yanit.

## Kisitlar

Yeni paket yok (`node:zlib`). Dal `harita-parca`. Testler `npm test` icinde; deneme sunuculari
8096/8093 ve `data/db/dunya-deneme.sqlite`. Kod yorumlari ASCII Turkce.

## Kurucuya kalanlar

- Statik sunumun yeri: `serveStatic`'i `server/net/statik.js` gibi kendi modulune almak ve cevrimdisi
  testte gercek bir `http.Server`'i 0 portunda kurup sinamak onerilir (yanit basliklari, gzip acilinca
  dosyayla ayni bayt, 304, dosya degisince yeni ETag, PNG sikistirilmaz, dizin disina cikma 404).
- gzip seviyesi (6 onerilir), onbellek siniri (or. 64 MB sikistirilmis toplam).
