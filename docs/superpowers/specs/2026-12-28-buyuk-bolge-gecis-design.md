# Ilk buyuk bolge (Meadowbrook): 4. asama GECIS

Tarih: 2026-12-28 - Dal: `bolge-gecis` (main 9aeeeaf ustunde) - Proje boyu, tam tasarim.
Cerceve: `2026-12-24-buyuk-bolge-arazi-design.md` (4 asama), 3. asama `2026-12-26-buyuk-bolge-yasam-design.md`.
Durum: ONAYLANDI. Taslak: "tek seferde gecelim ayrintili tasarimi yaz"; yapim: "denetim bitince alt ajanlarla basla" (kullanici,
2026-12-28). Bagimsiz denetim yapildi, bulgular asagida islendi.

## 1. Amac ve neden

Buyuk Meadowbrook uc asamadir hazir ama yalniz deneme sunucusunda aciliyor. Bu asama onu
asil oyun yapar: guncelleyip sunucuyu acan herkes yeni haritada olur, kimse esyasini,
yerini, suren kirasini kaybetmez.

**Basari:** kasabada cikis yapmis oyuncu guncellemeden sonra ayni yerde uyanir, kirasi suren tezgahi ve
kiralik binasi yerindedir, sandigi doludur, sinirdan yuruyup ovaya cikar. Kullanici `git pull`
ve yeniden baslatmadan baska bir sey yapmaz. (Tezgah kirasi 30 gercek dakikadir ve sunucu kapaliyken de isler;
suresi dolan tezgahin bosalmasi bugunku kuraldir, degismez.)

## 2. Kapsam

Icinde: sahne degisimi, kayitlarin tasinmasi ve yedegi, kapali ozelliklerin acilmasi, haritanin
istemcide bellekte tutulmasi, kesfin duzenli kaydi, iki yazi, yonetim araci, testler, belge.

**Hedef disi:** magara/maden/kule ici; Karanlik Orman, Dag Gecidi, Bataklik ve Cayir Arazileri
(kapali kalir); yilan baligi; 2 saniyelik sahne karti; harita icerigi (dosya bu asamada degismez);
Oracle kurulumu.
**Basarisizlik olur:** birinin haritanin kosesinde, kirin ortasinda uyanmasi; yedeksiz tasima;
yarim kalan tasima; ikinci acilisin yerleri yeniden kaydirmasi; esya, akce, kira ya da sandik kaybi.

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
- `yerine` alani ve kodu (`sahneleriAyir`) silinir: kullanan kalmaz. `deneme` ve `DENEME_SAHNE` durur (`sinir_deneme` ve
  sonraki bolgeler icin). `denemeDbUyarisi` da durur ama metni degisir: asil veritabaniyla acilan deneme sahnesinde her
  giren deneme sahnesine konur ve oraya kaydedilir.
- `config/dunya-deneme.env`, `dunya-deneme-gece.env`: `DENEME_SAHNE` satiri kalkar, aciklama yenilenir. Port ve
  veritabani ayni; bu sunucular asil haritayi ayri kayitla acar. `.claude/launch.json` degismez.
- `assets/maps/meadowbrook.tmj` KALIR ve degismez: ureticinin okudugu kasaba kaynagidir, artik sahne degildir.
- `assets/maps/meadowbrook_ovasi.tmj` bayt bayt ayni kalir.

## 6. Kayitlarin tasinmasi (`server/db/gecis.js`)

`buyukHaritayaGec({ db, dosya, world, content, simdi })`. `server/index.js`'te `kapaliSaatleriniIsle`'den sonra,
`validatePlots`'tan once cagrilir.

**Once port.** Bugun "port dolu" hatasi en sonda, `listen`'de cikiyor. Eski sunucu acik unutulursa yeni surec tasir, sonra
kapanir; eski sunucu 30 saniyede bir eski koordinatlari geri yazar. Bu yuzden veritabani acilmadan once ayni HOST ve PORT
denenir; doluysa bugunku "PORT DOLU" mesajiyla cikilir, hicbir sey yazilmaz.

**Kayit eski haritaya mi ait?** Isaret degil, veritabaninin kendisi soyler: `market_stalls` her acilista haritadan tazelenen
tezgah yerini tutar. `meadowbrook` tezgahlarindan biri 64x48 karonun icindeyse kayit eski haritanindir ve is yapilir; degilse
(deneme veritabanlari, bir kez gecmis olanlar) hic dokunulmaz. Hic tezgah satiri yoksa: `meadowbrook`'ta karakter varsa eski, yoksa
bos kayittir. Boylece eski surume donup yeniden guncelleyen de dogru tasinir, yarida kapanan acilis da zarar vermez.

1. **Yedek.** Tasinacak satir varsa (`meadowbrook`'ta 128x128 karonun icinde karakter, eski boyda sis ya da kapali sahnede sahipli
   arazi) once `<dosya>.gecis-<damga>.bak`. `tools/admin.js` `yedekAl` ile ortak kod: `server/db/yedek.js`. Yedek alinamazsa sunucu
   acilmaz, veritabanina dokunulmaz.
2. **Konum.** `scene_id = 'meadowbrook'` satirlari, px: x < 1024 ve y < 768 ise (+8736, +1792); degilse x < 2048 ve y < 2048 ise
   (Aralik'tan onceki 128x128 haritanin kaydi) yeni haritanin baslangici; daha uzaktaki zaten yeni koordinattir, dokunulmaz.
   Ic mekandakiler ve kapali sahnedekiler oldugu gibi kalir (`girisYeri` halleder). `characters.updated_at` DEGISMEZ (bkz. 7).
3. **Sis.** Uzunlugu eski izgaraya (192 hucre) uyan `meadowbrook` maskeleri: acik her eski hucrenin merkez karosu
   kaydirilir, dustugu yeni hucre acilir. Baska boydaki maskeye dokunulmaz.
4. **Eski araziler.** Kapali bir sahnede sahibi olan `land` parselleri: sahibine `plots.json` `price` (300) akce,
   `releasePlotToPool`, `logTransaction` `grant`. Yapilar ve sandiklar kayitta kalir; bolge bir gun acilirsa kimin
   oldugu 5'teki listeden okunur. Kullanici boyle bir arazi olup olmadigini soylemedi; yoksa adim hicbir sey yapmaz.
5. **Not.** `world_state` `gecis:buyuk-meadowbrook` = `{ at, iade: [{ karakter, sahne, parsel }] }`. Daha once yazilmissa `iade`
   listesine eklenir. Yalniz ilk giris mesaji icindir, isi baslatan ya da durduran o degildir.

2-5 tek islemdir (`tx`): hata olursa hepsi geri alinir, sunucu Turkce mesajla ve yedegin adiyla durur.
Gunluge tek satir: `[gecis] 3 karakter tasindi, 1 baslangica kondu, 2 sis, 0 arazi iadesi; yedek: ...`.

Kayma sayilari kodda sabittir ve yalniz bu gecise aittir; bir test onlari iki haritanin kapilarindan yeniden hesaplar.
`closeDatabase` hazir ifade onbellegini de bosaltir (testler bir surecte birden cok veritabani acar).

**Sinir:** ayni veritabanini BASKA portta kullanan eski bir sunucu fark edilmez; belge "once butun sunuculari kapat" der.

## 7. Oyuncunun gordugu

- **Ilk giris.** `character.updated_at < gecis.at` ise sistem mesaji (sohbet) ve bildirim balonu: "Meadowbrook büyüdü!
  Haritaya bakmak için M tuşuna bas." Karakteri `iade` listesindeyse sohbete ek satir: "Çayır Arazileri kapalı olduğu
  için oradaki arazin bırakıldı, 300 akçen geri verildi. Yapıların kayıtta duruyor. Kale'deki tapu memurundan yeni arazi alabilirsin." Karakter ilk kez kaydedilince `updated_at` ilerler, mesaj bir daha
  cikmaz. Yeni karakter gormez. (Yonetim araciyla arada akcesi ya da yeri degistirilen karakter de gormez; kabul.)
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
  `loadRentals`/`loadBuilds` sonrasi ayni sahipte; ikinci calisma hicbir sey degistirmez; tezgahi yeni yerde olan
  (deneme) veritabanina dokunulmaz; eski surume donus sonrasi karisik koordinatlar; ortada hata -> hicbir sey degismez;
  yedek acilir ve eski degerleri tasir; yedek alinamazsa hicbir sey yazilmaz; bos veritabaninda yedek yok;
  port doluyken veritabani degismez.
- Ilk giris mesaji bir kere cikar; yeni karakterde cikmaz; iade satiri yalniz iade alana.
- Kesif 30 saniyelik kayitla yazilir, degismediyse yazilmaz. Harita onbellegi: ayni adres ikinci kez indirilmez, `close` bosaltir.
- Cevrimici testler kasaba koordinatini `scenes.json`'daki haritadan okur (`tests/_harita.mjs`): `economy`, `indoor`, `character`,
  `bazaar`, `landlord` ve digerleri.
- Kapali diye atlanan iki test yeni haritaya gore YENIDEN yazilir. `fishing`: olta yerleri `EXTRA_SPAWNS`'tan degil haritanin spawn'larindan.
  `economy` 13+: en yakin durak gorus disinda, oyuncu duraga konur; bes sehir ici durak, 3 akce, varis; baska acik bolgede durak
  olmadigi icin karavan (sehir disi) hatti bos dogrulanir.
- Kapali listeye ve deneme kaydina bakan denetimler yenilenir: `homestead`, `sandbox` (`station_coach` kapali sayiyor), `kapali` 2.3, `content` 19e
  (olta yeri haritada da olabilir), `bolge` 6.x (kayit, `yerine`, env satirlari), `kasaba-spawn` 5.4 ve 5.7, `sinir` 4.7, `yasam`, `parsel-sus`.
- `meadowbrook` testi kucuk haritayi kasabanin kaynagi olarak sinar. `biome`, `homestead`, `sandbox` kapali dogrulamada kalir.
- **Prova:** 9aeeeaf surumunu gecici klasorden acip gercek oturumla kasabada dur, tezgah ve bina kirala, sandiga esya koy, sis ac;
  ayni veritabanini yeni surumle ac; ayni yerde uyanildigini ekran goruntusuyle goster. Ayrica bu calisma klasorundeki eski `crocus.sqlite`'in
  KOPYASIYLA ac. Kullanicinin ana klasorundeki veritabanlarina dokunulmaz.

## 10. Belge

- `docs/CONTENT.md` 48-49: deneme bolgesi degil asil harita; haritayi degistirme yolu (kasaba `meadowbrook.tmj`, yerler
  `assets/maps/yer/`, sonra `npm run gen:bolge:force`; buyuk dosya elle duzenlenmez). `docs/ARCHITECTURE.md`'deki deneme anlatimi da.
- `docs/DEPLOYMENT.md`: gecis adimlari (butun sunuculari kapat, `git pull`, ac, gunlukteki `[gecis]` satirina bak), geri donus
  (sunucuyu kapat, `crocus.sqlite`, `-wal` ve `-shm` dosyalarini kenara al, yedegi `crocus.sqlite` adiyla koy, eski surume don), bellek ~350 MB.

## 11. Yapim sirasi

1. Kayit tasima, ortak yedek kodu, yonetim araci. 2. Sahne degisimi, kapali liste, yazilar, ilk giris mesaji, cevrimdisi testler.
3. Cevrimici testler. 4. Harita onbellegi ve kesif kaydi. 5. Prova, olcum, belge.

Main'e yalniz kullanici isteyince gider; oyuncularin gorecegi buyuk degisiklik budur.

## 12. Yapana birakilanlar

Dosya ici duzen, yardimci adlari, onbellegin hangi dosyada duracagi, testlerin bolunmesi.
