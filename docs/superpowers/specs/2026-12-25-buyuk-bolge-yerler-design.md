# Ilk buyuk bolge (Meadowbrook): 2. asama YERLER

Tarih: 2026-12-25 - Dal: `bolge-yerler` (main d4abb23 ustunde) - Proje boyu, tam tasarim.
Cerceve ve 1. asama: `2026-12-24-buyuk-bolge-arazi-design.md`. Calistirma: alt ajanlar.
Durum: ONAYLANDI (kullanici, 2026-12-25: "evet uygun plana gec alt ajanlarla basla").

## 1. Amac ve neden

Arazi bitti, ama 33 yerin hepsi bos bir aciklik. Kullanicinin kurali: "hangi yone
yurursen yuru, 30-40 saniyede bir ilginc bir sey ciksin". Bu asama o seyleri koyar.

Kullanicinin saydiklari: kamp, terk edilmis kule, yikik kopru, eski ev kalintisi, ari
kovani, bozkirda eski iskelet figuru ya da kafatasi. Gerisini "uygun seylerle doldur",
eksik cizimleri "guzelce ciz" dedi. Yer adi ve numara M haritasina yazilmaz.

**Basari:** deneme sunucusunda her yere yurunur, her yer uzaktan secilir ve oburlerine
benzemez; kullanici bir yeri Tiled'da degistirip oyunda gorebilir ve arazi yeniden
uretilince degisikligi durur.

## 2. Kapsam

Icinde: ~77 yeni cizim, 33 kucuk harita, onlari buyuk haritaya koyan arac, atesin ve
cicegin gece isigi, yarasalar, belge ve testler.

**Hedef disi:** magara, maden, kule, anit mezar ve kulubelerin ICI (kapilar acilmaz);
canavar, NPC, koyun; kazilan demir, tutulan balik, calisan at arabasi, sandik ya da
gorev (3. asama); oyunun yeni haritaya gecmesi (4. asama).
**Basarisizlik olur:** elle duzenlenen yerin silinmesi; yolu kapatan bir yer; yikik
kopruden karsiya gecilmesi; bugunku Meadowbrook'un degismesi; gece FPS'in dusmesi.

## 3. Yaklasimlar

**Yerler nasil saklanir** (kullanici 1. asamada secti: "karisik yolla git"):
1. **Her yer ayri kucuk Tiled haritasi (SECILDI).** Kullanici yalniz o yeri acar,
   duzenler; arazi yeniden uretilince yer aynen kalir. Bedeli: yerlestirme araci.
2. Butun yerler tek haritada yan yana: tek dosya, ama bir yerin bozulmasi hepsini
   durdurur ve cevresi (nehir, yol, duvar) gorunmez.
3. Yalniz kod tablosu: arac gerekmez, ama kullanici Tiled'da dokunamaz.

**Cizimler hangi sette:** yeni `yer_nesne` seti. `bolge_nesne`'ye eklemek de olurdu;
ayri set Tiled'da yer parcalarini tek paletten sectirir ve eski kimliklere dokunmaz.

## 4. Yerler

Koordinat: yerin MERKEZI, karo. (*) isaretliler 1. asamadaki yerinden kaydi; nedeni 9'da.
Taslak goruntuleri: `onizleme/bolge/yerler/yerler-1..6.png`; kurulus tablosu
`onizleme/bolge/yerler/yerler.mjs` (nesne, ayak kaymasi, toprak elipsleri). Taslak
tablo ilk surumun kaynagidir; birkac karoluk kaydirma yapanindir. `denet.mjs` taslagi yol
kuralina (7) ve pencereye karsi denetler, su an temizdir.

| No | Yer | Merkez | Ne var |
|---|---|---|---|
| 1 | Magara | 149,17 * | kuzey ucurumunun dibinde sarkitli kaya agiz, kemikler, uyari levhasi; yol agza kadar |
| 2 | Kamp | 219,321 | iki bez cadir, YANAN ates, oturak kutukler, fener |
| 3 | Terk edilmis kule | 465,406 | tepesi yikik yuvarlak tas kule, sarmasik, moloz |
| 4 | Degirmen | 602,475 | kanatlari DONEN yel degirmeni, bugday, saman yiginlari |
| 5 | Yikik kopru | 531,483 * | iki yakada kalan iki uc, ortasi yok |
| 6 | Eski ev kalintisi | 22,219 | yikik duvarlar, ocak, ot burumus doseme |
| 7 | Ari kovanlari | 727,89 | hasir ve ahsap bes kovan, lavanta tarlasinin icinde |
| 8 | Eski iskelet | 97,477 | dev hayvan iskeleti, patikanin batisinda |
| 9 | Dev kafatasi | 166,601 | boynuzlu, yarisi gomulu |
| 10 | Dev mese | 203,145 * | yolun ustunde, salincakli, kovugunda baykus |
| 11 | Balikci iskelesi | 144,134 * | uzerinde yurunen iskele, sandal, balik askisi, cadir |
| 12 | Eski maden ocagi | 560,38 | kereste agizli maden, fener, ray, maden arabasi |
| 13 | Oduncu kulubesi | 401,63 | tomruk kulube (bacasi tuter), istifler, kesik kutukler |
| 14 | Tas cember | 29,103 | dikilitaslar, altindan gecilen kapi tasi, ortada sunak |
| 15 | Sinir tasi | 303,26 | cigdem armali tas, bank, fener |
| 16 | Devrilmis araba | 103,303 | patikanin hemen kuzeyinde yan yatmis araba; yuku yolun iki yanina sacilmis |
| 17 | Kurumus kuyu | 143,429 | cati diregi kirik kuyu, kirik cit, kuru agac |
| 18 | Kuru agac, kargalar | 45,569 | dalinda uc karga (yalniz yandan) |
| 19 | Coban agili | 343,219 | citle cevrili agil, saz catili siginak, yemlikler (koyun 3. asama) |
| 20 | Yaban cicegi tarlasi | 418,288 | cicek tarlasinda pembe agac, tas bank, kovan |
| 21 | At arabasi duragi | 580,262 * | tas yolun kenarinda sundurma, yol levhasi, yemlik, kuyu |
| 22 | Korkuluklu tarla | 676,274 * | citli bugday tarlasi, korkuluk, balkabagi |
| 23 | Eski mezarlik | 719,372 * | demir cit, kemerli kapi, mezar taslari, anit mezar |
| 24 | Sig gecit | 300,565 * | kum gecidi gosteren kirmizi bezli direkler, basamak taslari |
| 25 | Ormandaki yikik ev | 422,506 | catisi cokmus, icinden agac cikmis kulube |
| 26 | Demir damari | 614,594 | pas damarli kayalar, terk edilmis maden arabasi |
| 27 | Goldeki adacik | 276,278 | elinde isildayan cigdem tutan tas heykel; kiyidan gorunur, ulasilmaz |
| 28 | Yalniz mezar tasi | 391,631 | tasa saplanmis kilic, mor kumas, gelincikler |
| 29 | Yarasali kovuk | 735,612 | karanliginda gozler parlayan kovuk; gece yarasalar cikar |
| 30 | Eski cit ve bostan | 27,432 | yabanilesmis bostan, kirik cit, korkuluk |
| 31 | Avci kampi | 343,429 | deri cadir, YANAN ates, deri germe cerceveleri |
| 32 | Devrilmis dev agac | 409,437 | koku sokulmus yosunlu govde, mantarlar |
| 33 | Kiyiya vurmus sandal | 170,256 * | delik sandal, suruklenmis dallar |

## 5. Cizimler

Taslaklar git'te DEGIL (`onizleme/` yok sayilir), yalniz bu calisma klasorundedir: ilk is
onlari `tools/` altina tasimaktir. Hazir olanlar: `onizleme/bolge/yerler/*.mjs` ve `tas.png, yikinti.png,
ahsap.png, kemik.png, doga.png`. Uygulamada `tools/dunya/yer/` altina ayni bes konuya
bolunerek tasinir (+ `ortak.js`), tablo `tools/dunya/yerNesneSeti.js`, yazici
`tools/gen-yer-nesne.js` (`npm run gen:yer-nesne[:force]`), set
`assets/tilesets/yer_nesne.tsj`. Taslaktaki `kopruB`/`kopruD` (dogu-bati) tasinmaz.

Set kurallari 1. asamadakiyle ayni: isik sol ustten, 1 px koyu kontur, dama gecis,
`Math.random` yok, kalici kimlik, resim kenarinda kesik piksel yok (yan yana dizilen ray,
iskele, demir cit, bugday, doseme ve kopru haric). Bazi taslaklar bugun kenarda kesiliyor
(magara, maden, kargali agac, kule...): tuvalleri genisletilir.

**Ozellikler**
- Uzun yapilar (kule, degirmen, kulubeler, siginak, durak, anit mezar, harabe arkasi,
  dev mese, devrik agac, cadirlar) `soluk`: arkasina gecen oyuncu gorunur.
- Degirmen 4 kare; kargali agac 2 kare (yavas); kamp atesi 4 kare; dev mese ve bugday 3
  kare, ruzgarla. Donus dikissizdir (son kareden ilke atlama gorunmez).
- **Altindan gecilen iki kapi** (tas cemberin kapi tasi, mezarlik kapisi) surun kapisi
  gibi iki parcadir: iki ayak (kati) + ust kiris/kemer (engelsiz). `taban` tek
  dikdortgendir; ikinci dikdortgen icin ortak kod degistirilmez.
- Harabe parca parcadir (arka, iki yan, iki on, doseme): ICINE GIRILIR.
- Iskele ve yikik kopru uclari `yer` + `yurunur`: iskelenin iki karo satiri su ustunde
  yurunur; koprunun saglam tahtalari yurunur, kirik ucu ve arasi su.
- Bugday 18 px boyunda (gece ayri isik gecisi istemeyen sinir), icinden yurunur, `egilir`.
- Geri kalan kati nesnelerin engeli: kaya, duvar, bina `duvar`; agac govdesi `govde`; cit,
  yemlik, kutuk, mezar tasi gibi belden alcaklar `alcak` (isik gecer).

**Gece isigi**
- Kamp atesi `firepit`, maden ve durak feneri `lantern`, heykelin cicegi yeni tur
  `cigdem` (data/lights.json: yaricap 64, #c9b2ff, yagmurda sonmez). Bunlar GERCEK
  isiktir: yaninda duran gece cezasi almaz. Iki kampin atesi boylece gece siginagidir.
- Bugun isikli her nesne fener halesiyle parlar (`renderer._drawParilti`). Ates turuncu,
  heykel mor hale alir; fenerler degismez.
- Degirmen ve oduncu kulubesinin penceresi evler gibi maskeden parlar. Terk edilmis
  yapilar (kule, harabe, yikik ev, anit mezar) KARANLIK kalir.

**Yarasa.** Yeni kucuk canli: kaynagi `canli: 'yarasa'` ozellikli nesne (kovuk ve magara
agzi). Yalniz disarida, gun dongusunun karanliginda, yagissiz havada; kaynak basina en cok
6, ekranda en cok 12; agizdan cikar, cevrede zikzakli doner, geri girer. Karanlik perdenin
ustune soluk siluet cizilir ki secilsin. Salt gorseldir, sunucu bilmez.

## 6. Yer haritalari ve arac

**Dosya:** `assets/maps/yer/<no>-<ad>.tmj` (or. `03-kule.tmj`), 40 x 28 karo. Yerin merkezi
haritada (20, 16) kosesidir; sol ustu buyuk haritada (merkez x - 20, merkez y - 16).
Merkezler `tarif.js` YERLER'dedir. 33 pencere birbirine ve kasaba parcasina binmez, bolgenin
disina tasmaz (test).

**Katmanlar**

| Katman | Ne | Buyuk haritaya |
|---|---|---|
| `altlik_*` | o yerin gercek arazisi (cim, doga, yol, su, yukselti, sinir) + gecit/kopru nesneleri; kilitli | GELMEZ, yalniz gormek icin |
| `yol` | acilan toprak; `bolge_zemin` "toprak_yol" fircasi | gelir |
| `kum` | `meadow_zemin` kum fircasi | gelir |
| `nesneler` | meadow_nesne, bolge_nesne, yer_nesne parcalari | gelir |

- `yol` ve `kum` yalniz KARAYI degistirir; denetim KOSE basinadir. Boyanan kose su, kat duvari
  ya da sinirdaysa uretim durur; tas yola denk gelen kose hata degildir, tas ustte kalir
  (bugun de toprak tasin altina girer). Pencere disinda ayagi olan nesne ve taninmayan
  katman da durdurur. Ileti dosyayi, katmani ve kareyi soyler (kasaba parcasindaki gibi).
- Boyanmamis kare araziyi oldugu gibi birakir.

**Ilk surum:** `npm run gen:yerler`, `tools/bolge/yerTarif.js` tablosundan (taslaktaki
kuruluslar) **olmayan** dosyalari yazar. Var olan dosyanin `yol`, `kum` ve `nesneler`
katmanlarina HICBIR kosulda dokunmaz; yalniz `altlik_*` katmanlarini guncel araziyle
tazeler. `--force` yoktur. Ilk surume donmek isteyen dosyayi tasir ve komutu calistirir.

**Buyuk haritaya:** `gen-bolge.js` 33 dosyayi okur (`SETLER`'in sonuna `yer_nesne` eklenir).
Yerlerin topragi `araziKur`'un ICINDE, `kilit` ve `yolYakin` hesaplanmadan once koselere
islenir (sonra islenirse agac yeni topragin dibine duser). Altlik ve su/duvar denetimi icin
arazi yersiz de kurulabilir. Nesne sirasi: kasaba, yapilar, yer nesneleri, bitkiler.
- Yer nesnelerinin resim alani bitkilere kapanir (kasabadaki `nesneKilidi`), acilan
  topraga bitki gelmez. Merkez cevresindeki 7,9 karoluk bosluk (`YER_BOSLUK`) kalir.
- Oduncu kulubesinin bacasi evler gibi `bacaX/bacaY` ile tuter.
- Koruma degismez: buyuk harita elle degismisse uretec durur; `--pencere` yerleri de gosterir.
- Eksik ya da bozuk yer dosyasi uretimi durdurur (sessizce bos yer olmaz).

**Arazide degisen:** `bati_yolu` magaranin agzina uzar; yildizli merkezler tasinir.
Baska yol, nehir, kat degismez.

**Kullanicinin akisi:** `assets/maps/yer/03-kule.tmj` ac, duzenle, kaydet ->
`npm run gen:bolge:force` -> `npm test`. CONTENT.md'ye 50. bolum: yer listesi, bu akis,
katmanlar, yeni yer ekleme, "altlik neden kilitli".

## 7. Sinirlar

- Yeni paket yok; cizimler yalniz bizim kodumuzdan. Depo herkese acik.
- `assets/maps/meadowbrook.tmj` ve `meadow_zemin.*` degismez. Bugunku oyunda (8080)
  gorunen hicbir sey degismez; degisen ortak kod yalniz hale rengi ve yarasa sistemidir.
- Oyuncuya ve arac kullanana yazilan metin duzgun Turkce; kod yorumu ASCII Turkce.
- `npm test` yesil; adacik disinda 32 yere kasabadan yurunur; yikik kopru gecilmez, sig
  gecit gecilir.
- **Yol acikligi:** yer nesnesinin kati karesi, tarifteki hicbir yol egrisine 1 karodan yakin
  olmaz (patika boydan boya acik kalir). Yerin KENDI actigi toprak yol sayilmaz. Bitkilerin
  bugunku daha genis payi (2 karo) degismez.
- Ekrandaki nesne sayisi mevcut test sinirinda (330) kalir; taslakta en kalabalik ekran ~321.
- Kare maliyeti: 1. asamadaki olcum yoluyla (`onizleme/bolge/olcum/`), kamp, degirmen,
  tarla ve mezarlikta gunduz ve gece, ayni sayfada yer nesneleri acik/kapali A/B: en cok
  1,3 kat. Bolgenin acilisi mevcut test sinirinda kalir.
- Buyuk haritanin gzip boyu mevcut test butcesinde kalir.

## 8. Testler

- Cizim seti: ad ve kimlik tekil ve kalici; kare sayisi resme bolunur; `taban` resmin icinde;
  isik turu lights.json'da var; kenarda kesik piksel yok; iki uretim ayni bayt.
- Yer dosyalari: 33 dosya, olcu, pencereler cakismaz; bozuk karo, yabanci katman, suya
  boyama, disarida nesne: anlasilir hata.
- `gen:yerler`: elle degismis dosyanin uc katmani bayt bayt ayni kalir, altlik tazelenir.
- Buyuk harita: her yer nesnesi kaymis yerinde; yerin kapisina/onune varilir; iskelede
  yurunur; kapi tasinin ve mezarlik kapisinin altindan gecilir; harabenin icine girilir.
- Bugunku bolge testlerinin bazisi "yerler bos" varsayar. Bitki, kasaba ve arazi icin AYNEN
  kalirlar; yalniz yer nesneleri ve yer topragi istisna olur, onlara kendi kurallari yazilir:
  7.6 (merkez cevresi bos), 7.2 (yola uzaklik -> yol acikligi kurali), 7.1 (fener yalniz sokak
  boyunda), 7.4 (suda yalniz nilufer -> iskele, kopru ucu, sandal), 6.11 (her yol karesi
  arazide kayitli -> yerin topragi da).
- "Yere varilir" testi (6.2) merkez karesine degil, merkeze en cok 6 karo uzaktaki acik bir
  kareye bakar (merkezde kule ya da nehir olabilir).
- Yarasa: gunduz, yagmur ve ic mekanda yok; tavan sayilari; kaynak ekrandan cikinca temizlenir.

## 9. Benim kararlarim (kullanici isterse degisir)

1. **Tasinan yerler.** Magara kuzey ucurumunun dibine (eskisi acik cayirdaydi), yikik kopru
   ve sig gecit nehrin ustune, iskele ve sandal kiyiya, durak tas yolun kenarina, mese ve
   tarla yolun ustunden yanina, mezarlik kapisi patikanin ucuna. Yanlissa: `tarif.js`'te bir sayi.
2. **Icine girilemeyen agizlar.** Magara ve maden karanlik birer agiz; ic haritalari bu
   asamalardan sonra ayri is.
3. **Kamplarda ates yaniyor ama kimse yok.** Gece siginagi olsun diye; insani 3. asamada.
4. **Goldeki heykel** ulasilmaz bir merak olarak kaliyor.
5. **Yarasa** eklemek benim onerim; kovugun adindan cikiyor.
6. **Demir damari ve maden** simdilik sus; kazilmasi 3. asama.

## 10. Yapana kalan

Toplu cizimlerin dosya ici duzeni, nesnelerin birkac piksellik `taban` ve `derinlik`
sayilari, yarasanin ucus egrisi, hale resimlerinin cizimi, testlerin dosyalara dagilimi.
