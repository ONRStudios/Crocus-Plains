# Ilk buyuk bolge (Meadowbrook): 4. asama GECIS

Tarih: 2026-12-28 - Dal: `bolge-gecis` (main 9aeeeaf ustunde) - Proje boyu, tam tasarim.
Cerceve: `2026-12-24-buyuk-bolge-arazi-design.md` (4 asama), 3. asama `2026-12-26-buyuk-bolge-yasam-design.md`.
Durum: ONAY BEKLIYOR. Taslak onaylandi (kullanici, 2026-12-28: "tek seferde gecelim ayrintili tasarimi yaz").

## 1. Amac ve neden

Buyuk Meadowbrook uc asamadir hazir ama yalniz deneme sunucusunda aciliyor. Bu asama onu
asil oyun yapar: guncelleyip sunucuyu acan herkes yeni haritada olur, kimse esyasini,
yerini, kirasini kaybetmez.

**Basari:** kasabada cikis yapmis oyuncu guncellemeden sonra ayni yerde uyanir, tezgahi ve
kiralik binasi yerindedir, sandigi doludur, sinirdan yuruyup ovaya cikar. Kullanici `git pull`
ve yeniden baslatmadan baska bir sey yapmaz.

## 2. Kapsam

Icinde: sahne degisimi, kayitlarin tasinmasi ve yedegi, kapali ozelliklerin acilmasi, haritanin
istemcide bellekte tutulmasi, kesfin duzenli kaydi, iki yazi, yonetim araci, testler, belge.

**Hedef disi:** magara/maden/kule ici; Karanlik Orman, Dag Gecidi, Bataklik ve Cayir Arazileri
(kapali kalir); yilan baligi; 2 saniyelik sahne karti; harita icerigi (dosya bu asamada degismez);
Oracle kurulumu.
**Basarisizlik olur:** birinin haritanin kosesinde, kirin ortasinda uyanmasi; yedeksiz tasima;
yarim kalan tasima; tasimanin ikinci acilista yinelenmesi; esya, akce, kira ya da sandik kaybi.

## 3. Yaklasimlar

1. **Tek seferde (secildi, kullanici).** `meadowbrook` kaydi yeni haritayi gosterir; ilk acilista
   sunucu yedek alir ve kayitlari tasir.
2. Iki sunucu yan yana: guvenli gorunur ama esya ve arazi iki yerde ayri birikir, birlestirilemez.
3. Iki harita bir arada, kapiyla bagli: kasaba yeni haritanin icinde zaten var, iki kere olurdu.

Tasima icin elle calisan bir komut da olabilirdi. Unutulursa oyuncular yanlis yerde uyanir;
o yuzden acilista kendiliginden.

## 4. Olculen durum

- Eski kasaba (64x48 karo) yeni haritada birebir durur, (546, 112) karo kaymis. Eskide yurunen 2599
  karonun hepsi kayinca da yurunur. Baslangic (488,376) px -> (9224,2168) px, ayni kayma.
- Yeni haritanin kuzeybati kosesindeki 64x48 karonun 2219'u yurunur. Kayitlar tasinmazsa oyuncu
  orada, kasabadan cok uzakta uyanir; `girisYeri` bunu fark edemez.
- Tezgah (4), kiralik bina (3) ve kapi adlari iki haritada ayni; kiracilik ada bagli, kendiliginden gelir.
- Sis: eski maske 192 hucre (32 harf), yeni izgara 96x84 = 8064 hucre. `decodeFog` boyu tutmayan maskeyi bos sayar.
- `plotOwnedBy` sahne ayirmaz: kapali Cayir Arazileri'nde arazisi olan bugun yenisini alamaz.
- Sunucu: acilis 0,55 -> 1,2 sn; bellek 68 -> 345 MB. Harita 1,1 MB iner (gzip), sonra 304.
- Kapidan cikis (2 sn'lik karttan ayri): yukleme 180-500 ms + cizime hazirlama 65-80 ms;
  4 kat yavas islemcide 700-2700 ms + 280 ms.

## 5. Sahne degisimi (`data/scenes.json`)

- `meadowbrook`: `"map": "assets/maps/meadowbrook_ovasi.tmj"`, `"sis": { "hucre": 8, "genis": 20, "yuksek": 11 }`.
  Kimlik, ad, `default` ve sirasi ayni. `meadowbrook_ovasi` kaydi silinir.
- `kapaliOzellikler`: yalniz `["fish_spot_swamp"]` kalir (yeni haritada yok). Otekiler acilir.
- `yerine` alani ve kodu (`sahneleriAyir`), `denemeDbUyarisi` silinir: kullanan kalmaz. `deneme` ve
  `DENEME_SAHNE` durur (`sinir_deneme` ve sonraki bolgeler icin).
- `config/dunya-deneme.env`, `dunya-deneme-gece.env`: `DENEME_SAHNE` satiri kalkar, aciklama yenilenir. Port ve
  veritabani ayni; bu sunucular asil haritayi ayri kayitla acar. `.claude/launch.json` degismez.
- `assets/maps/meadowbrook.tmj` KALIR ve degismez: ureticinin okudugu kasaba kaynagidir, artik sahne degildir.
- `assets/maps/meadowbrook_ovasi.tmj` bayt bayt ayni kalir.

## 6. Kayitlarin tasinmasi (`server/db/gecis.js`)

`buyukHaritayaGec({ db, dosya, world, content, simdi })`. `server/index.js`'te `kapaliSaatleriniIsle`'den
sonra, `validatePlots`'tan once cagrilir. Is, `world_state` `gecis:buyuk-meadowbrook` kaydi varsa yapilmaz.

1. **Yedek.** Tasinacak satir varsa (meadowbrook'ta karakter, eski boyda sis ya da kapali sahnede sahipli arazi)
   once `<dosya>.gecis-<damga>.bak`. `tools/admin.js` `yedekAl` ile ortak kod: `server/db/yedek.js`. Yedek
   alinamazsa sunucu acilmaz, veritabanina dokunulmaz. Tasinacak satir yoksa yedek de yok, yalniz isaret konur.
2. **Konum.** `scene_id = 'meadowbrook'` satirlari: 0 <= x < 1024 ve 0 <= y < 768 px ise (+8736, +1792) px; degilse yeni
   haritanin baslangici. Ic mekandakiler ve kapali sahnedekiler oldugu gibi kalir (`girisYeri` halleder).
   `characters.updated_at` DEGISMEZ (bkz. 7).
3. **Sis.** Uzunlugu eski izgaraya (192 hucre) uyan `meadowbrook` maskeleri: acik her eski hucrenin merkez karosu
   kaydirilir, dustugu yeni hucre acilir. Baska boydaki maskeye dokunulmaz.
4. **Eski araziler.** Kapali bir sahnede sahibi olan `land` parselleri: sahibine `plots.json` `price` (300) akce,
   `releasePlotToPool`, `logTransaction` `grant`. Yapilar ve sandiklar silinmez. Kullanici boyle bir arazi olup
   olmadigini soylemedi; adim kucuk, yoksa hicbir sey yapmaz.
5. **Isaret.** `gecis:buyuk-meadowbrook` = `{ at, iade: [karakter kimlikleri] }`.

2-5 tek islemdir (`tx`): hata olursa hepsi geri alinir, sunucu Turkce mesajla ve yedegin adiyla durur.
Gunluge tek satir: `[gecis] 3 karakter tasindi, 1 baslangica kondu, 2 sis, 0 arazi iadesi; yedek: ...`.

**Sinir:** kayma sayilari kodda sabittir ve yalniz bu gecise aittir; bir test onlari iki haritanin kapilarindan yeniden
hesaplar. Ayni veritabanini kullanan eski surum bir sunucu acikken gecis yapilirsa eski surum eski koordinat yazar:
belge "once butun sunuculari kapat" der.

## 7. Oyuncunun gordugu

- **Ilk giris.** `character.updated_at < gecis.at` ise sistem mesaji (sohbet) ve bildirim balonu: "Meadowbrook büyüdü!
  Haritaya bakmak için M tuşuna bas." Kimligi `iade` listesindeyse sohbete ek satir: "Çayır Arazileri'ndeki arazin için 300 akçe geri
  verildi. Kale'deki tapu memurundan yenisini alabilirsin." Karakter ilk kez kaydedilince `updated_at` ilerler, mesaj bir daha
  cikmaz. Yeni karakter gormez.
- **Tapu memuru** ("Bedeli tek seferlik - kira değil, tapu."): "Bedelini bir kere ödersin, sonra haftalık küçük bir aidatı
  var. Aksatırsan arazi yıkıntıya döner."
- **Kapidan cikis.** Istemci son dis haritayi (cozulmus harita, karo setleri, cizime hazir nesne listeleri) bellekte tutar;
  ayni adres yine gelirse indirmez, cozmez. En cok BIR harita. Ice girince pisirilmis chunk resimleri birakilir (telefon
  bellegi), donunce yeniden pisirilir. Ayni sahnedeki at arabasi yolculugunda chunk'lar da kalir. Baglanti kopunca (`net`
  `close`) onbellek bosalir: oyuncu sayfayi yenilemeden yeniden girebilir, sunucu yeni haritayla kalkmis olabilir.
  Hedef: karttan ayri bekleme normalde 100 ms, 4 kat yavasta 300 ms altinda.
- **Kesif.** Acilan yerler oyuncuyla birlikte 30 saniyede bir kaydedilir (`savePlayer`); bugun yalniz sahne degisince ya da
  cikinca. Yalniz degisiklik varsa yazilir.

## 8. Yonetim araci

`npm run admin` konum sifirlama hedefi haritayi `scenes.json`'daki `meadowbrook` kaydindan okur. Bugunku hali kucuk
haritanin baslangicini yazar; gecisten sonra oyunculari kuzeybati kosesine yollardi.

## 9. Testler

- `tests/gecis.test.mjs` (cevrimdisi, gecici veritabani): kayma iki haritanin 10 kapisindan hesaplananla ayni; eski kasabada
  yurunen her karo kayinca yurunur; kasabadaki, eski haritanin disindaki, dukkandaki ve kapali sahnedeki karakter; eski,
  yeni ve bozuk boyda sis; kapali arazinin iadesi ve yapilarin kalmasi; kiralik tezgah, bina ve sandik `loadStalls`/
  `loadRentals`/`loadBuilds` sonrasi ayni sahipte; ikinci calisma hicbir sey degistirmez; ortada hata -> hicbir sey degismez;
  yedek acilir ve eski degerleri tasir; yedek alinamazsa hicbir sey yazilmaz; bos veritabaninda yedek yok.
- Ilk giris mesaji bir kere cikar; yeni karakterde cikmaz; iade satiri yalniz iade alana.
- Kesif 30 saniyelik kayitla yazilir, degismediyse yazilmaz. Harita onbellegi: ayni adres ikinci kez indirilmez, `close` bosaltir.
- Cevrimici testler kasaba koordinatini `scenes.json`'daki haritadan okur (`tests/_harita.mjs`): `economy`, `indoor`, `character`,
  `bazaar`, `landlord` ve digerleri. Kapali diye atlanan `fishing` ve `economy` 13+ (at arabasi) yeni haritada gercekten kosar.
  `biome`, `homestead`, `sandbox` kapali dogrulamada kalir.
- Kucuk haritayi kaynak olarak sinayan testler (`meadowbrook`, `bolge`) kalir.
- **Prova:** 9aeeeaf surumunu gecici klasorden acip gercek oturumla kasabada dur, tezgah ve bina kirala, sandiga esya koy, sis ac;
  ayni veritabanini yeni surumle ac; ayni yerde uyanildigini ekran goruntusuyle goster. Ayrica bu calisma klasorundeki eski `crocus.sqlite`'in
  KOPYASIYLA ac. Kullanicinin ana klasorundeki veritabanlarina dokunulmaz.

## 10. Belge

- `docs/CONTENT.md` 48-49: deneme bolgesi degil asil harita; haritayi degistirme yolu (kasaba `meadowbrook.tmj`, yerler
  `assets/maps/yer/`, sonra `npm run gen:bolge:force`; buyuk dosya elle duzenlenmez).
- `docs/DEPLOYMENT.md`: gecis adimlari (butun sunuculari kapat, `git pull`, ac, gunlukteki `[gecis]` satirina bak), geri donus
  (sunucuyu kapat, yedegi `crocus.sqlite` adiyla geri koy, eski surume don), bellek ~350 MB.

## 11. Yapim sirasi

1. Kayit tasima, ortak yedek kodu, yonetim araci. 2. Sahne degisimi, kapali liste, yazilar, ilk giris mesaji, cevrimdisi testler.
3. Cevrimici testler. 4. Harita onbellegi ve kesif kaydi. 5. Prova, olcum, belge.

Main'e yalniz kullanici isteyince gider; oyuncularin gorecegi buyuk degisiklik budur.

## 12. Yapana birakilanlar

Dosya ici duzen, yardimci adlari, onbellegin hangi dosyada duracagi, testlerin bolunmesi.
