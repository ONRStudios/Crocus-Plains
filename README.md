# Crocus Plains

2D pixel-art sandbox MMORPG — HTML5 istemci + **yetkili (authoritative)** Node.js sunucu.

> Zorunlu savas yok. Oduncu da, asci da, savasci da yuksek mertebeye cikabilir.
> Ekonomi oyuncu uretimine dayanir. Class yok, **tek bir global level yok** —
> her ugrasin kendi seviyesi var. Dunya sert ama tatli; geceleri gercekten korkutucu.

---

## 1. Hizli baslangic

Gereken tek sey **Node.js 22.5 veya ustu** (yerlesik `node:sqlite` icin).

```bash
npm install
npm run gen:assets    # placeholder PNG'leri uretir (tek sefer)
npm run gen:map       # baslangic Tiled haritasini uretir (tek sefer)
npm start
```

Sonra tarayicidan:

```
http://localhost:8080
```

Disaridan (internetten) baglanmak icin: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**

Sunucu durumu / ping testi: `http://localhost:8080/status`

---

## 2. Kontroller

| Tus | Ne yapar |
|---|---|
| `W A S D` / yon tuslari | hareket |
| `Shift` | kos (takat harcar) |
| `E` veya fare tiklama | en yakin seyle etkilesim: kes, kaz, topla, konus, istasyon ac |
| `Bosluk` | saldiri |
| `1..8` | hotbar |
| `P` | karakter &nbsp;·&nbsp; `I` canta &nbsp;·&nbsp; `K` ugraslar &nbsp;·&nbsp; `C` uretim &nbsp;·&nbsp; `B` insa &nbsp;·&nbsp; `M` harita |
| `Enter` | sohbet &nbsp;·&nbsp; `Esc` iptal / kapat |
| `+` `-` | yakinlastir / uzaklastir |
| `F3` | carpisma katmanini goster (hata ayiklama) |

Dokunmatik cihazlarda sol altta sanal cubuk, sag altta eylem dugmeleri kendiliginden belirir.

---

## 3. Klasor yapisi

```
Crocus Plains/
├─ client/                 TARAYICI TARAFI (render, girdi, arayuz)
│  ├─ index.html
│  ├─ css/style.css
│  └─ js/
│     ├─ main.js           giris noktasi + ana dongu
│     ├─ net.js            WebSocket
│     ├─ input.js          klavye / fare / dokunmatik
│     ├─ world.js          entity deposu + interpolasyon
│     ├─ localPlayer.js    tahmin (prediction) + uzlastirma
│     ├─ assets.js         PNG ve data yukleyici
│     ├─ render/
│     │  ├─ renderer.js    cizim hatti + kamera + isik
│     │  ├─ tilemap.js     Tiled harita cizimi (chunk onbellekli)
│     │  └─ sprites.js     SADECE PNG blit - matematiksel cizim YOK
│     └─ ui/               hud.js, panels.js, common.js
│
├─ server/                 SUNUCU TARAFI (oyun mantigi, ag, veritabani)
│  ├─ index.js             giris noktasi: HTTP + WebSocket + acilis
│  ├─ net/                 wsServer.js, session.js
│  ├─ game/                world.js, scene.js, entities.js, actions.js,
│  │                       inventory.js, skills.js, spawns.js, portals.js
│  ├─ db/                  database.js, repositories.js, schema.sql
│  ├─ auth/auth.js         dev giris (Aşama 1) / Firebase (Aşama 2)
│  └─ content/content.js   data/*.json yukleyici + DOGRULAYICI
│
├─ shared/                 IKI TARAFIN DA KULLANDIGI KOD
│  ├─ constants.js         tile boyutu, tick hizi, hitbox, menzil...
│  ├─ formulas.js          xp egrisi, toplama suresi, hasar, gun-gece
│  ├─ stats.js             karakter statlari (tek hesap yeri)
│  ├─ quality.js           kalite: zar, yigin kurali, carpanlar
│  ├─ movement.js          hareket + carpisma (tahmin icin ayni kod)
│  ├─ tiledMap.js          .tmj okuyucu
│  ├─ protocol.js          mesaj tipleri
│  ├─ paperdoll.js         katman sirasi
│  ├─ tiles.js             tileset sozlugu + harita renkleri
│  └─ fog.js               kesif sisi hucre hesabi (iki taraf ayni kod)
│
├─ data/                   ICERIK - KOD DEGISTIRMEDEN duzenlenir
│  ├─ items.json           esya tanimlari
│  ├─ recipes.json         tarifler
│  ├─ skills.json          ugras (skill line) tanimlari
│  ├─ effects.json         buff / debuff ve aclik esikleri
│  ├─ quality.json         kalite kademeleri (kaba .. saheser)
│  ├─ economy.json         onarim, istasyon ucreti, bayilma cezasi
│  ├─ resource_nodes.json  agac / maden / cali tanimlari
│  ├─ mobs.json            canlilar
│  ├─ stations.json        uretim istasyonlari
│  ├─ npcs.json            NPC'ler ve diyaloglari
│  ├─ scenes.json          sahne listesi
│  ├─ travel.json          ulasim hatlari ve ucretleri
│  ├─ plots.json           arazi bedeli, AIDAT, yikinti penceresi, tamir
│  ├─ buildables.json      araziye kurulan cit/kapi/sandik/tezgah
│  ├─ market.json          pazar standi: kira, sure, tezgah siniri
│  ├─ buildings.json       kiralik bina: kira kademeleri, donem
│  ├─ daycycle.json        gun fazlari ve gecenin karanligi (BLOK H)
│  ├─ weather.json         hava sanslari, sureleri, yildirim (BLOK H)
│  ├─ worldmap.json        dunya haritasi cizimindeki bolge isaretleri
│  └─ mapicons.json        harita simgeleri: ad -> PNG hucresi
│
├─ assets/                 GORSELLER - hepsi gercek PNG dosyasi
│  ├─ tilesets/            crocus_terrain.png + .tsj (Tiled tileset)
│  ├─ maps/                meadowbrook_ovasi (oyunun haritasi), meadowbrook ve yer/
│  │                       (onun parcalari), indoor_*, kapali bolgeler  ← Tiled ile acilir
│  └─ sprites/
│     ├─ characters/       paperdoll katmanlari (32x32 hucre, 4 frame x 4 yon)
│     ├─ resources/        agac/maden/istasyon - HER BIRI AYRI PNG, serbest boy
│     ├─ mobs/             canlilar
│     ├─ items/            item ikonlari (16x16)
│     └─ ui/               arayuz atlasi
│
├─ tests/                  TESTLER  (npm test)
│  ├─ run.mjs             kosucu - cevrimdisi + cevrimici ayrimi
│  ├─ collision / smoothness / sprite-format   sunucusuz
│  ├─ appearance / stats / effects             sunucusuz
│  ├─ inventory / shops / quality / sinks      sunucusuz
│  ├─ plots / build / market / rentals          sunucusuz
│  ├─ mobs      canli davranisi + gece karanligi  sunucusuz
│  ├─ parsel-zemin  arazinin topragi, cim doseme   sunucusuz
│  ├─ upkeep    arazi aidati, yikinti, tamir      sunucusuz
│  ├─ daylight  gun dongusu, isik, hava, yildirim sunucusuz
│  ├─ map       bolge haritasi, kesif sisi, dunya isaretleri sunucusuz
│  └─ indoor / biome / economy / character /   sunucu ayakta olmali
│     homestead / sandbox / bazaar / landlord
│
├─ tools/                  TEK SEFERLIK URETIM ARACLARI
│  ├─ png.js                     bagimsiz PNG kodlayici
│  ├─ gen-placeholder-assets.js  ilk PNG'leri uretir
│  ├─ gen-map.js                 ilk Tiled haritasini uretir
│  ├─ gen-lights.js              sehir aydinlatmasini tohumlar (BLOK H)
│  ├─ gen-test-scene.js          gecit motoru icin test odasi (gecici)
│  └─ db-reset.js                veritabanini sifirlar
│
├─ config/server.config.json  port, veritabani, auth, limitler
└─ docs/                      DEPLOYMENT.md, ARCHITECTURE.md, CONTENT.md
```

---

## 4. Temel kurallar (bunlara sadik kal)

### 4.1 Sunucu yetkilidir
Istemci **hicbir seye karar vermez**. Sadece niyet gonderir:
`"saga basiyorum"`, `"su agaci kesmek istiyorum"`.
Konum, hasar, sure, dusen esya, seviye — hepsini **sunucu** hesaplar.

Istemciden gelen her mesaj dusman kabul edilir:
- boyut siniri + saniyelik mesaj butcesi
- tick basina islenecek input sayisi siniri (hiz hilesine karsi)
- `dt` degeri sunucuda kirpilir
- etkilesimde mesafe kontrolu, uretimde istasyon/malzeme/seviye kontrolu

### 4.2 Gorseller koddan URETILMEZ
`client/js/render/sprites.js` icinde tek bir matematiksel cizim yoktur.
Her sey diskteki PNG'den `drawImage` ile kopyalanir.
Sanatci PNG'yi degistirir → kod ayni kalir.

`tools/gen-placeholder-assets.js` **tek seferlik** bir uretim aracidir; oyun
calisirken calismaz. Ustune yazmaz (`--force` demeden), yani cizimlerin guvende.

### 4.3 Harita koddan URETILMEZ
Harita `assets/maps/*.tmj` dosyasidir ve **Tiled** ile acilip duzenlenir.
Carpisma da kodda degil, haritadaki **ayri `collision` katmanindadir**.
`tools/gen-map.js` sadece ilk haritayi tohumlar.

Oyunun haritasi `meadowbrook_ovasi.tmj` elle duzenlenmez: `npm run gen:bolge:force`
onu kasabadan (`meadowbrook.tmj`), 36 kucuk haritadan (`yer/`) ve
`tools/bolge/tarif.js`'ten kurar. Kasabayi ve yerleri Tiled'da duzenlersin
(bkz. [docs/CONTENT.md](docs/CONTENT.md) bolum 49).

### 4.4 Yeni icerik = JSON satiri
Yeni item / tarif / agac / mob / istasyon / NPC eklemek icin
`data/*.json` dosyasina bir satir eklemen yeterli. Sunucu acilirken
tanimlari **dogrular**; yazim hatasi varsa net bir mesajla soyler.

Detay: **[docs/CONTENT.md](docs/CONTENT.md)**

---

## 5. Su an calisan sistemler

- Yetkili tick dongusu (20 tick/sn), delta snapshot (10/sn)
- Chunk bazli ilgi alani (AoI) — oyuncu 3x3 chunk gorur
- Istemci tahmini + uzlastirma, uzak oyuncular icin interpolasyon
- Tiled harita: zemin / dekor / **ustte kalan katman** (cati arkasindan gecis) / **ayri collision katmani** / spawn ve zone obje katmanlari
- **Sahneler arasi gecis**: her bolge ayri sahne, aralarinda gecit (portal).
  Kapidan **E** ile girilir, yurume gecidinden **uzerine basinca** gecilir.
  Yeni harita eklemek kod isi degil: bir `.tmj` + `scenes.json` satiri +
  karsilikli iki gecit objesi (bkz. [docs/CONTENT.md](docs/CONTENT.md) bolum 10)
- **Buyuk Meadowbrook**: dis dunya tek buyuk harita (768x672 karo): kasaba,
  orman, bozkir, kayalik, iki gol, nehir ve 36 kucuk yer (kamp, kule, degirmen...).
  Komsu bolgeler (Karanlik Orman, Dag Gecidi, Sisli Bataklik, Cayir Arazileri)
  su an **kapali**: haritalari durur ama yuklenmez (`data/scenes.json`,
  `kapali`), Meadowbrook'un kuzey, bati ve dogu cikislarini bariyer tutar.
- **Para dongusu**: NPC'ye satarak akce kazanirsin (giris), yolculuk ucreti
  odersin (cikis). Akce ESO'daki gibi bir SAYACTIR - cantada yer kaplamaz;
  yerde dusmus halde gorunebilir ama alinca cuzdana gider.
- **Ulasim**: tek tip istasyon, iki hat. Ayni haritadaki duraklar **at arabasi**
  (ucuz), baska haritadakiler **karavan** (orta). Istasyonlar ayni gorunur;
  fark acilan menudeki resimde. Her istasyon ayni zamanda bir duraktir.
  Komsu bolgeler kapaliyken yalniz at arabasi isler.
- **Bina icleri**: sehirdeki 7 bina girilebilir (Kale, Demirci, Bakkal, Asevi,
  Han, Tohumcu, Kasap). Her biri AYRI sahne, AYRI isiklandirma - ic mekan gun dongusunu
  izlemez (`indoorLight`), yoksa gece dukkanin ici zifiri karanlik olurdu.
  Dukkanci NPC'leri ve uretim istasyonlari ait olduklari binanin icinde.
- Paperdoll karakter (ten, sac, giysi, elde tutulan alet — hepsi ayri PNG katmani)
- **Karakter**: 9 ten rengi (aciktan koyuya, TAMAMEN kozmetik - pasifler
  ileride burclardan gelecek, Pact secimi Faz 4'te). Karakter penceresi (P):
  can/takat/enerji, tasima, fiziksel & buyu hasari, direnc, toplama-uretim
  bonuslari ve aktif etkiler. Statlarin hepsi SUNUCUDA hesaplanir.
- **Ihtiyac sistemi**: aclik esigin altina inince statlar duser (yavaslarsin,
  yavas toplarsin, takatin azalir); yemek doldurur, bazi yemekler buff verir.
  Alkolun iki yuzu var: bir bira cakirkeyif, ikincisi sarhos eder.
  Esikler ve etkiler `data/effects.json` icinde - denge kod degil VERI isi.
- Toplama: alet kontrolu (cantadaysa otomatik ele alinir), ugras seviyesi,
  sure, urun sansi, XP, node tukenme + yeniden dogma, otomatik tekrar
- Uretim: istasyon yakinligi, malzeme, seviye; iptal edilirse malzeme iadesi
- **Envanter**: 10 ekipman slotu (sirt dahil), surukle-birak - esyanin
  ikonu imlecle birlikte gider, dokunmatikte de calisir. Sirt cantasi
  envanteri BUYUTUR; cantayi cikarmadan once acilan slotlari bosaltman gerekir.
  Agirlik, dayaniklilik, hotbar ve anlik senkron.
- **Kalite**: ayni tarif, crafter'in ustaligina gore kabadan sahesere degisen
  isçilikte cikar. Kalite item ORNEGINDE durur: usta isi balta ile kaba balta
  ayni yiginda birlesmez; statlari, dayanikliligi ve fiyati farklidir. Yemekte
  ve ickide de isler - usta isi guvec daha cok doyurur.
- **Para cikislari**: sehirdeki ortak istasyonu kullanmak ucretli (iptal
  edersen geri alirsin), yipranan aleti demirci para karsiligi onarir,
  bayilinca cuzdandan ve aletin dayanikliligindan ceza yersin. Esya dusmez,
  en yakin durakta uyanirsin.
- **Idarenin T1 dukkanlari**: Demirci alet, Tohumcu tohum, Kasap et/deri,
  Bakkal genel mal satar; hammaddeyi dordu de alir. Ust tier tamamen oyuncu
  ekonomisine birakildi - idare tavan degil TABAN kurar.
- **Arazi** (BLOK E1): Meadowbrook'un icinde **44 esit parsel** (20x9 karo),
  onlerinde satilik tabelasi. Arazi Kale'deki **tapu memurundan** alinir:
  bedel bir kere odenir (300 akce), sonra **haftada 25 akce aidat**; oyuncu
  basina bir arazi, sart olarak **herhangi bir ugrasta** belirli seviye +
  oynama suresi (global level yok, o yuzden oduncu de savasci da ayni kapidan
  gecer). Parsellerin yeri haritanin `plots` obje katmanindadir;
  Meadowbrook'unkiler `tools/bolge/tarif.js`'ten uretilir. Yerini degistirmek
  sahipligi bozmaz, cunku sahiplik koordinata degil parselin ADINA baglidir.
  Sunucu acilirken butun parsellerin ESIT OLCUDE oldugunu dogrular.
- **Arazi ici sandbox** (BLOK E2): kendi arazine **cit, kapi, sandik, uretim
  istasyonu ve mesale** kurarsin (`B` tusu). Alinan arazinin ici duz topraktir;
  cimi isteyen kare kare doser (bedava). Yapilar tile izgarasina oturur,
  malzeme cantandan duser, sokunce geri gelir. **Kapali kapi herkesi durdurur
  — sahibini de**; sahibi E ile acar (kural kisiye gore degisseydi istemciyle
  sunucu ayrisir, oyuncu gorunmez duvara carpardi). Baskasinin arazisine
  **girilebilir ama YIKILAMAZ**; kapiyi acik birakirsan iceri giren sandigini
  bosaltabilir - ya da icine bir seyler birakabilir. Arazine kurdugun uretim istasyonu **bedavadir** - sehirdeki
  ortak tezgah paralidir.
- **Pazar standlari** (BLOK E3): Meadowbrook meydaninda standlar **hazir ve
  bos** durur; kucuk bir kirayla tutarsin, tezgahina mal dizip fiyatini
  kendin koyarsin. Akce **oyuncudan oyuncuya** akar - idare araya girmez.
  Tek kural her seyi belirler: **satici tezgahin basinda mi?** Basindaysa
  stant satisa aciktir; degilse tezgahta kalan mal **sahipsizdir ve
  calinabilir**. Standin yeri haritada: Tiled'da `stalls` katmanina bir obje
  koyarsin, `facing` ile yonunu secersin - kac tane, nereye, hangi yone
  istersen.
- **Kiralik binalar** (BLOK E4): sehirde dis cephesi ve ic mekani hazir binalar
  duruyor; kapisinin yanindaki tabeladan kiralanir. **Merkeze yakin pahali,
  cevre ucuz** - kademe haritadaki objenin ozelligi, fiyat `data/buildings.json`.
  Ici tamamen senin: E2'nin insa sistemi bina icinde de calisir, cunku her ic
  mekanda bir "parsel" var ve sahibi binanin kiracisidir. Kapi HERKESE acik
  kalir - kiralik bina bir dukkandir, musteri girecek. Kira odenmezse bina
  yeniden kiraya cikar ve **icerideki yapilar yeni kiraciya gecer**.
- 22 ayri ugras seviyesi (global level yok)
- **Canlilar ve tehlike** (BLOK F): her canlinin bir MIZACI var — **notr**
  kendi halindedir ve sadece vurulursa karsilik verir, **korkak** yaklasani
  gorunce kacar, **agresif** menziline gireni kovalar. Gunduz notr olan bir
  canli gece agresiflesebilir. Kovalayan canli hicbir zaman yuruyen oyuncudan
  hizli degildir, kacan canli da kosan oyuncudan hizli olamaz — bu iki tavan
  KODDADIR, veriye yanlis bir sayi yazilsa bile oyun kirilmaz.
  Her canlinin bir **tasmasi** vardir: evinden fazla uzaklasirsa vazgecip
  yerine doner ve cani dolar; tasmanin ucunda yormak bir taktik degildir.
  **Menzilli** canlilar uzaktan atis yapar (mermi sadece cizimdir, hasar
  sunucuda atis aninda islenir). **Sadece gece cikan turler** karanlikta
  dogar, safakta dagilir. Ganimet sabit degil, her satir kendi sansiyla
  atilir; **nadir** dropun ayri bir bildirimi ve **sesi** vardir.
- **Gece karanligi** (BLOK F): sahne isigi esigin altina inince ve yakinda
  yanan bir isik yoksa statlarin duser (`in_the_dark`). Ceza **sadece gece
  fazinda** isler - safak, gunduz ve aksam stat degistirmez. Ic mekanda ve
  mesale altinda ceza yok; isik kimin olursa olsun sayilir. Esik ve ceza
  `data/effects.json` icinde - denge kod degil VERI isi.
- **Gun dongusu** (BLOK H): fazlar ve gecenin karanligi KODDA DEGIL
  `data/daycycle.json` icinde - geceyi karartmak icin tek bir sayi degisir.
  Saatler tasarimdaki gibi: 06-08 safak, 08-18 gunduz, 18-20 aksam,
  20-06 gece (parlaklik 0.10 - kirda isiksiz hicbir sey secilmez).
  HUD'da **faz adi yazmaz, sadece saat** - ve dakika dakika ilerler:
  sunucu 5 saniyede bir hizalar, arasini istemci doldurur.
- **Isik** (BLOK H): isik maskesi ekran degil **dunya pikseli**
  cozunurlugunde cizilir ve yumusatma kapali buyutulur - isigin kenari
  tile izgarasina oturur, airbrush gorunmez. Mesaleler cok hafif titrer.
  **Oyuncu isiklari paylasilir**: elde tutulan mesale (bos ele takilir,
  balta ile birlikte tasinir) hem herkesin ekraninda karanligi deler hem de
  altinda duran HERKESIN karanlik cezasini kaldirir.
- **Dinamik hava** (BLOK H): yagmur, sis ve yildirimli firtina. Sunucu sahne
  basina karar verir; sanslar `data/weather.json` icinde ve harita basina
  ezilebilir (bataklikta sis sik, dagda firtina). Firtina bilerek cok dusuk
  sansli. Yagmur ve firtina hem gorusu hem statlari dusurur; **sisin bedeli
  gormemektir**, stat etkisi yoktur. Firtinada agaca **yildirim** duser:
  agac yok olur, 3x3 alandaki oyuncu agir hasar alir. HUD'da saatin yaninda
  havanin ikonu ve adi durur.
- **Harita paneli** (`M`): iki sekme. **Bolge** sekmesi bulundugun sahnenin
  haritasini tile basina tek piksel cizer - gecitler, kapilar ve kendi arazin
  isaretli. **Kesif sisi**: gezmedigin yer karanlik durur, gezdikce acilir ve
  karakterinde KALICI olur; neyin acildigina sunucu karar verir, istemci
  kendi kendine harita acamaz. **Dunya** sekmesi elle cizilmis bir resim
  bekler (`assets/sprites/ui/world_map.png`) ve bulundugun bolgeye kirmizi
  carpi koyar - cizim yoksa panel bos cerceve gosterir, oyun kirilmaz.
  Altta **bolge adiyla birlikte koordinat** yazar (`Meadowbrook · 576, 135`):
  koordinat tek basina yaniltici olurdu, her sahne kendi sifirindan basliyor.
  Kapilarin, duraklarin ve standlarin **simgesi** var; uzerine gelince yerin
  adi cikar (`Kasaba Meydani`, `Kale`) - ad haritadaki objenin kendi
  etiketinden gelir, ayrica bir yere yazilmaz.
- **Can yenilenmesi**: dovus disinda, yavas (takattan dort kat) ve KARNIN
  TOKKEN iyilesirsin. "Ac adam iyilesmez" - yemegin isi boylece stat cezasini
  kaldirmakla sinirli kalmiyor. Vuran da vurulan da sayaci sifirlar; bayilinca
  bir sure tamamen kapali kalir. Sayilar `data/effects.json` icinde.
- **Arazi aidati ve yikinti**: arazi ve kiralik bina GERCEK gun olcusunde
  odenir (donem 7 gun). Odenmezse 10 gunluk bir YIKINTI penceresi baslar:
  kilitler tutmaz, yapilar yikik gorunur, yagmalanabilir - ama yer hala
  senindir, tapu memuruna gidip odeyince kurtarirsin. Pencere dolarsa yer
  havuza duser; yapilar YERINDE KALIR ama yeni sahip onlari **tamir edemez**,
  sokup kendi duzenini kurar. Aidat bir vergi degil AKTIFLIK SINYALIDIR -
  oynamayan zaten odemez, boylece bolge olu parsellerle dolmaz.
- NPC diyalog agaci
- Gun-gece dongusu + pixel-art isik katmani, tasinabilir mesale, hava
- Aclik / takat / bayilma
- SQLite kaliciligi (karakter, envanter, ekipman, ugraslar, ekonomi logu)
- Dokunmatik kontroller (mobil sarmalama icin hazir)

### Testler

`npm test` butun paketleri kosar. Cevrimici olanlar gercek bir
WebSocket istemcisi gibi baglanip oyunu **oynar**: yurur (carpisma
haritasi uzerinde gercek yol bulur), kapi acar, agac keser, mal satar,
yolculuk yapar.

**Kosucu kendi sunucusunu kurar** (port 8099) ve kendi veritabaniyla
(`data/db/test.sqlite`) calisir, bitince ikisini de temizler. Bunun uc
sebebi var:

1. Testler her zaman **diskteki guncel kodu** olcer. Elle baslatilmis bir
   sunucu son degisiklikten once kalkmis olabilir - o zaman testler eski
   kodu olcup "gecti" der.
2. **Kayitli oyunun etkilenmez.** Dort paket (homestead, sandbox, bazaar,
   landlord) veritabanina dogrudan yaziyor: arazi/bina alabilmek icin
   kendilerine akce, oynama suresi ve ugras seviyesi veriyorlar. Bunlar
   artik ayri bir dosyaya gidiyor.
3. Sunucunun ayakta olup olmadigini hatirlamak gerekmez; sen oynarken de
   test kosulabilir (ayri port).

Kendi oynadigin sunucuyu olcmek istersen `npm run test:running` - o zaman
testler GERCEK veritabanina yazar.

### Yonetim araci

```bash
npm run admin
```

Menuden numara secersin: oyuncu ara, akce ver, ugras seviyesi ayarla, esya
ver, arazi bosalt, ban at, karakter sil, test karakterlerini temizle.
SQL yazmak ya da tablo adi bilmek gerekmez.

Arac uc tehlikeyi kendisi halleder:

1. **Sunucu acikken tehlikeli islemleri YAPTIRMAZ.** Sunucu oyuncularin
   durumunu 30 saniyede bir bellekten diske yazar; sen SQL'den akce
   verirsen o oyuncu oyundaysa degisiklik buharlasir. Araziler ise acilista
   bellege yuklendigi icin sunucu acikken hic gorunmez. (Bakma, ban ve
   yedek her zaman yapilabilir.) Ayni dosyayi baska portta kullanan sunucuyu
   da islemden once fark eder.
2. **Yabanci anahtarlari acar.** SQLite'ta bu ayar varsayilan olarak
   KAPALI; acmadan karakter silersen envanteri ve ugraslari veritabaninda
   oksuz satirlar olarak kalir.
3. **Silme oncesi otomatik yedek alir** (`data/db/crocus.sqlite.*.bak`).

Veriye dokunan kod `tools/admin-islemler.js` icinde ayri duruyor ve
`tests/admin.test.mjs` ile test ediliyor - oyuncu verisi silen bir kodun
elle denenerek dogrulanmasi yeterli degil.

## 6. Yol haritasi (sonraki adimlar)

- Gorevler (`quests`, `quest_progress` hazir) ve posta (`mail` hazir)
- **PvP** (BLOK F): zon kurallari ayri bir haritayla birlikte gelecek —
  `data/scenes.json` icindeki `pvp` bayragi simdiden duruyor ama
  hicbir sey ona bakmiyor
- Ciftcilik dongusu (tohum/sulama/hasat — item tanimlari hazir)
- Firebase (Google) girisi — `server/auth/auth.js` icinde yeri hazir
- Ikili (binary) protokol — mesaj tipleri degismeden gecilebilir

---

## 7. Faydali komutlar

```bash
npm start                  # sunucuyu baslat
npm run dev                # dosya degisince otomatik yeniden baslat
npm run gen:assets         # eksik PNG'leri uret (var olanlara dokunmaz)
npm run gen:assets:force   # TUM PNG'leri yeniden uret (cizimlerin gider!)
npm run gen:map            # eksik haritayi uret
npm run gen:indoor         # bina ici sahnelerini uret / kapilari ac
npm run gen:bolge:force    # buyuk Meadowbrook'u parcalarindan yeniden kur
npm run gen:biomes         # kapali komsu bolgelerin eksik haritalarini uret
npm run gen:plots          # kapali Cayir Arazileri'nin eksik haritasini uret
npm run gen:market         # pazar meydanina stant tohumla
npm run gen:rentals        # kiralik binalari tabelalariyla kur
npm run gen:lights         # sehre statik isik noktalarini tohumla
npm test                   # butun testler (kendi sunucusunu kurar, port 8099)
npm run test:offline       # sadece sunucu gerektirmeyenler
npm run test:running       # ayakta olan sunucuya bagla (gercek veritabani)
npm run admin              # yonetim araci (menuden secersin)
npm run map:preview        # haritalarin 1px/tile onizlemesini uret
npm run db:reset -- --yes  # veritabanini sifirla (once yedek alir)
```
