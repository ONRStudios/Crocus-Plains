# Ic mekanlar: magara, maden, kule, anit mezar, kovuk

Tarih: 2026-12-30 - Dal: `ic-mekanlar` (main 4df7fea ustunde) - Proje boyu, tam tasarim.
Taslak ve kat planlari: `onizleme/ic-mekan/taslak.html`, plan verisi `onizleme/ic-mekan/planlar.mjs` (git disi; 1. adimda
`tools/ic/planlar.js` olarak depoya girer).
Durum: ONAYLANDI (kullanici, 2026-12-30: "evet onayliyorum dedigin gibi devam et"). Taslak onaylandi (kullanici, 2026-12-30): "bence ortak olsun hersey. ama kisiye ozel seyler de ilerde
gorevler sonrasi falan gelebilir. bayilirsan en yakin istasyonda uyanirsin (ESO gibi). uygun ayrintili tasarima gec".
Bagimsiz denetim koda karsi yapildi (2026-12-30), bulgular asagida islendi.

## 1. Amac ve neden

Meadowbrook'ta kapisi cizili ama ici bos bes yer var. Bu is onlara 12 kat acar; her yerin kendi isi olur: **magara** ilk macera,
**maden** madencinin yeri, **kule** savascinin yeri, **anit mezar** ve **kovuk** kisa ugraklar.

**Basari:** bakir kilicli yeni oyuncu mesaleyle magaraya girer, mantar toplar, arkadasiyla ayiyi yener, sandigi acar,
kestirmeden cikar. Bayilan, dunyanin neresinde olursa olsun en yakin durakta kendine gelir.

## 2. Kapsam

Icinde: 12 kat, kapilar, surekli karanlik, gorus ve mermi kurali, bayilma ve Donus Tomari, ortak sandik, 7 yeni canavar (3'u bas
canavar), magara kristali, gocuk, magara olta yeri, madenci feneri, cizimler, testler, belge.

**Hedef disi:** kisiye ozel sandik, gorev ve gruba ozel kopya (ileride gorevlerle gelebilir, 8. bolum yolu acik birakir); grup
sistemi; Degirmen'in ici; magara-maden tuneli; yeni ses; canavarlara yol bulma; suyun ve citin ustunden gecen ok. **Basarisizlik
olur:** karanlikta yolunu bulamayip sikilmak; canavarin duvarin arkasindan vurmasi; gocugun ya da tek yonlu kapinin arkasinda
kapali kalmak; bir oyuncunun butun odulleri surekli toplayip digerlerine birakmamasi; dis dunyada kullanicinin begendigi isigin,
hizin ya da FPS'in degismesi.

## 3. Yaklasimlar

- A. **Her kat ayri kucuk harita, herkese ortak (secildi, kullanici).** Dukkan icleri boyle calisir; her kat Tiled'da acilir.
- B. Her gruba ayri kopya: grup sistemi yok, sunucuda her kopya yer tutar, iceride kimseye rastlanmaz.
- C. Buyuk haritanin kosesine gizlemek: M haritasi, hava ve gece kurallari karisir.

Kullanicinin kararlari: **sandiklar dahil her sey ortak**; **bayilan en yakin durakta uyanir**; Donus Tomari kasaba meydanina.

## 4. Bugunku durum (olculdu)

- Bayilan, bulundugu sahnenin `startPoint`'ine konur (`scene._playerDown`); Donus Tomari da oyle (`actions.handleUseItem`).
- Duraklar (karo): Kasaba (580,265), Dag Yolu (328,68), Koy Yolu (34,333), Vadi Yolu (728,422), Degirmen (593,469). En yakin
  saldirgan 24-39 karo uzakta. Kasaba Duragi meydanin (576,135) 130 karo guneyindedir.
- Kus ucusu, girisin en yakin duragi: magara Dag Yolu 186 karo (48 sn), maden Kasaba 228 (58 sn), kule Degirmen 142 (36 sn),
  mezar Vadi Yolu 50 (13 sn), kovuk Vadi Yolu 190 (49 sn). Maden meydana 98 karo (25 sn).
- `_nearestPlayer` ve menzilli vurus yalniz mesafeye bakar. Yakin dovus duvardan gecmez (`Collider.siperVar`).
- Karanlik cezasi yalniz `night` fazinda; `nightOnly` canli ve bitki yalniz gece. Karartma rengi gunun saatinden gelir:
  `indoorLight` dusuk bir sahne gunduz kahverengi bir pus gibi gorunurdu.
- Bosalan kaynak kati kalir (`collisionBoxFor` bos/dolu bilmez) ve isik keser.
- Ic mekanda hava yok; her sahne kendi hava zarini atar, saatler ayni ilerler.
- Les penceresi (`corpse.js`, `S2C.STORAGE`, `readOnly`) tek yonlu alma icin hazir, ama **lesten akce ALINAMIYOR** (denendi):
  canta akceyi reddeder, oyuncu "yer yok" gorur. Domuz, iskelet ve gece golgesinin akcesi bugun leste kaliyor.
- Kapidan gecince 2 sn'lik kart boyunca oyuncu kipirdayamaz ama canavarlar vurabilir. Bugun kapi onunde canavar olmadigi icin
  belli olmuyor.
- Yan el tek yuva: mesale, ok, kalkan ayni yeri ister; iki elli silahla mesale tasinmaz.
- NPC'ye satis degerin dortte biri. Kapi menzili 26 px, E menzili 28 px.

## 5. Sahneler ve kapilar

`data/scenes.json`'a 12 sahne: `ic_magara_1`, `ic_magara_2`, `ic_maden_1..3`, `ic_kule_0..4` (0 bodrum, 4 cati), `ic_mezar`,
`ic_kovuk`. Harita `assets/maps/<id>.tmj` (duz klasor; testler oyle okur). Her adim yalniz kendi sahnelerini ve kapilarini
ekler. Yeni alanlar:

| Alan | Anlami |
|---|---|
| `karanlik: true` | hep gece sayilir (7.1). `indoorLight` da yazilir; baslangic 0.06, kesin deger kaba denemede |
| `tint: [r,g,b]` | karartmanin sabit rengi; magara `[6,7,12]` |
| `disari: { sahne, giris }` | bu katin acik dunyadaki yeri: `giris` o sahnedeki varis noktasinin adi. 12 katin hepsinde |
| `havaKaynagi: "meadowbrook"` | saat ve hava o sahneden (yalniz cati; orada `indoorLight` ve `karanlik` yok) |

Acilista dogrulanir: `disari` acik bir sahneyi ve var olan bir varis noktasini gosterir; `karanlik` sahnede `indoorLight` ve
`tint` vardir; `havaKaynagi` acik bir dis sahnedir. Yeri `World.load`, `validatePortals`'in yani (content.js haritayi bilmez).
Bozuksa sunucu acilmaz.

**Disaridaki kapilar.** Kapi, cizimin ayak noktasindadir; varis 1,5 karo guneyi. Kipi `use` (E).

| Sahne | Cizim (yer) | Kapi, karo | Etiket |
|---|---|---|---|
| `ic_magara_1` | `magara_agzi` (1) | 149, 14 | Mağara |
| `ic_maden_1` | `maden_agzi` (12) | 560, 38 | Maden Ocağı |
| `ic_kule_1` | `yikik_kule` (3) | 465, 406 | Terk Edilmiş Kule |
| `ic_mezar` | `anit_mezar` (23) | 714, 373,4 | Anıt Mezar |
| `ic_kovuk` | `yarasa_kovugu` (29) | 735, 612 | Yarasalı Kovuk |

Koordinat elle yazilmaz: `tools/bolge/tarif.js`'te `IC_KAPILAR` (yer no, cizim adi, sahne, etiket); `gen-bolge.js` cizimin
ayagini bulup `zones`'a kapi (`kapi_<sahne>`) ve varis (`giris_<sahne>`) ekler; `door_` oneki kasabanindir. Kullanici cizimi
`yer/` dosyasinda tasirsa kapi onunla gelir. Yeni nesne numaralari EN SONDA verilir (bitkilerin ruzgari numaradan gelir).
`assets/maps/yer/*.tmj` ve `meadowbrook.tmj` DEGISMEZ; `meadowbrook_ovasi.tmj`'de yalniz `zones`, `nextobjectid` ve `ozet`
degisir, bir test bunu denetler.

**Icerideki gecisler.** Disari cikis yuruyerek (`walk`, dukkanlardaki gibi). Merdiven, ip, catlak ve asansor E ile: merdivenin
dibinde dovusen yanlislikla kat degistirmesin. Tek yonlu kestirmeler: `ic_magara_2` catlagi -> avci konagi; `ic_maden_3`
asansoru -> nobetci odasi. Kulede kestirme yok.

M haritasinda kapinin simgesi hedef sahnenin `mapIcon`'undan gelir: `cave`, `mine`, `tower`, `tomb`; ancak o yer kesfedilince
gorunur. Numara ve ad yazilmaz. Dunya haritasindaki "buradasin" isareti `disari.sahne`'den bulunur. Her katin kendi sisi ve
haritasi vardir (varsayilan sis: 4 karoluk hucre, 7 karo).

## 6. Haritalar ve cizimler

- `tools/ic/planlar.js`: onaylanan planlar (oda, yol, su, isik, nesne, numarali yerler). `tools/gen-ic-yerler.js` bundan
  `assets/maps/<id>.tmj` uretir. `--force` olmadan var olan dosyaya yazmaz; `devredildi: true` olana hic yazmaz: kullanici bir
  kati Tiled'da duzenlemeye baslayinca harita onundur.
- Yeni karo seti `ic_kaya.png/.tsj` (`tools/gen-ic-kaya.js`): magara kayasi, maden (ahsap dikme, ray), kristal yarik, kule tasi,
  mezar mermeri; su, tahta iskele; catiyi ceviren orman tepesi. Duvarin on yuzu 2 karo yuksek, ustu siyaha yakin. Malzeme basina
  en az 4 zemin cesidi; kenar ve koseler otomatik secilir. Mevcut karolara dokunulmaz.
- Yeni nesneler (`ic_nesne`): merdiven, ip, asansor, catlak, kristal, buyuk ve kucuk sandik (kapali/acik), gocuk, lahit, sutun,
  parmaklik, defter, sancak. Yeni canavar sayfalari `tools/dunya/canavar/` duzeninde, golge ve lesiyle.
- Duvarin iki satiri da `duvar` engelidir (`alcak` isigi gecirir). Bas canavar odalarinda sabit isik vardir (kristal, mum,
  mesale).
- **Varis kurali:** her varis noktasi, oradaki her canavarin fark etme menzilinin disindadir. Kulenin dort katinda ve mezarda
  planlardaki canavarlar bunun icin karsi duvara kaydirilir; oda ve yollar ayni kalir. Uretec bunu denetler.
- Magara ve kristal yarik organik kalir (duz dikdortgen oda yok); maden, kule ve mezar insan yapisi oldugu icin duzdur.
- `data/lights.json`'a iki tur: `kristal` (44 px, `#5ac8ff`) ve `mantar` (38 px, `#6effbe`), ikisi de `weatherProof`. Haritanin
  `lights` katmaninda durur: kristal kazilinca da dibi isildar, yol gosterir. Mevcut isik renkleri degismez.

## 7. Ortak kurallar

**7.1 Karanlik.** Sahnede tek yardimci, `geceMi()`: `karanlik` sahnede hep dogru. `isNight()` ve ceza kontrolu
(`_refreshDarkness`) bunu okur: ceza isler, `nightOnly` canli ve ay mantari hep vardir, `nightBuff` hep aciktir (balcik
saldirgan). `phaseId()` DEGISMEZ; ekrandaki saat ve rengi gercek saati gosterir. Istemci bu sahnede `tint`'i kullanir. Her
girisin yaninda sabit bir isik vardir; magaranin ve madenin girisindeki atesin 10 karo cevresinde canavar dogmaz.

**7.2 Gorus.** `scene.goruyor(a, b)`: arada isigi tam kesen HARITA karosu (`isOpaqueTile`: duvar, bina, sinir kayaligi) yoksa
dogru. Agac govdesi, cit, su, sandik, tek kaya ve ova icindeki alcak yukselti duvari kesmez (onlar isigi de gecirir; kesmeleri
dis isigi degistirirdi). `occluders()` dikdortgenleri KULLANILMAZ. Butun sahnelerde gecerli; acik havada olculdu: 6087 isindan
yalniz mezarlik iskeletlerinin %6'si etkileniyor, isin basina 2 us.

- Saldirgan canli gormedigi oyuncuyu fark etmez. Kovalarken 3 sn goremezse vazgecer.
- Menzilli canli gormeden atmaz, gorecek yere yurur. Oyuncunun yayi ve asasi da vuramaz: "Arada engel var.", ok harcanmaz.
- Istemci en yakin canavari secerken menzilli silahla gorunmeyeni atlar.
- Suru haberi duvardan gecer; goremeyen uye 3 sn'de birakir.

**7.3 Eve donus.** Kovalayan canli gectigi yeri 24 px'te bir yazar (en cok 40 nokta), donerken bu izi geri yurur. 3 sn
ilerleyemezse `_mobEveDon` ile evine isinlanir. Yoksa koridorun kosesinde takilir.

**7.4 Bayilma** (`server/game/uyanma.js`). Butun dunyada gecerli. Uyanma yerleri: acik dis sahnedeki duraklar ve **kasaba
meydani**. Olcu kus ucusu; ic mekanda bayilanin yeri `disari` noktasidir, `disari`si olmayan sahnede (dukkan) meydandir. Durakta
varis duragin 1 karo guneyi. Acik dis sahnede hic durak yoksa bugunku gibi `startPoint`. Baska sahneye gecis tick sonunda
(`queueTravel`, `at`). `queueTravel` artik kabul edip etmedigini dondurur; bayilma, o tick'te siradaki kapi, araba ya da tomar
yolculugunun YERINE gecer. `p.down` bayilinca kurulur, varinca kalkar; kuruluyken yildirim, ates, canavar, `_nearestPlayer`,
esya kullanma ve kapilar oyuncuyu atlar, ikinci bayilma olmaz. Bedel ayni (%5, en cok 40 akce; alet %10 yipranir; esya dusmez).
Yazi: "Bayıldın. Kendine geldiğin yer: Dağ Yolu Durağı."; sahne degisiyorsa kart kapandiktan SONRA gosterilir (bildirim 2,6 sn,
kart en az 2 sn ve ustte). Meydani ben ekledim: kasabanin dibinde bayilan 33 sn guneyde, kirda uyanirdi.

**7.5 Donus Tomari** her yerden kasaba meydanina goturur. Once yolculuk siraya girer, sonra tomar harcanir.

**7.6 Varis korumasi.** Sahne degistiren, giris yapan ve bayilip uyanan oyuncuyu canavarlar ilk hareketine ya da eylemine kadar,
en cok 5 sn, fark etmez ve vurmaz. Butun sahnelerde.

**7.7 Cati.** Kendi hava zarini atmaz; saat, hava ve gecis ani `havaKaynagi`'ndan kopyalanir, degisince `S2C.WEATHER`
yayinlanir. Yagmur mesaleyi kisar, catiya yildirim dusmez. Istemci bellekte tek acik harita tutar: cati `bellekte: false` ile
isaretlenir ki Meadowbrook'u dusurmesin.

## 8. Ortak sandik

Yeni varlik `ENTITY.CHEST`, `server/game/sandik.js`, tanimlar `data/sandiklar.json`. Pencere lesinkiyle ayni, esya konulamaz.
Lesle ortak "al" islevi yazilir: akceyi cuzdana ekler, kaliteyi (`meta.q`) korur. Yuvalar sabittir, alinan yuva bos kalir
(kaymaz); her alista pencereyi acik tutan HERKESE yeni hali gider. Ipucu metni ve baslik sunucudan gelir. Icerik **dolma
aninda** cekilir, herkes ayni seyi gorur, alinan eksilir. Veritabanina yazilmaz: sunucu yeniden acilinca bas canavarsiz
sandiklar dolu, bas canavarlilar kilitlidir. Bas canavar uyuyan bolgede geri gelmis olabilir; sandik onun canlanma aninda
kilitlenir. Durum `kilitli | dolu | bos`; bos sandik acik cizilir.

| Sandik | Ne zaman dolar | Icinde |
|---|---|---|
| Bas canavarli buyuk (Magara, Maden, Kule) | bas canavar **olunce** acilir; o geri gelince kalan silinir, kilitlenir | 15-30 akce, yerin malzemesi, %10 nadir parca |
| Anit mezarin buyugu | ilk esya alindiktan 20 dk sonra | 15-30 akce, 1-2 can iksiri, %10 nadir parca |
| Kucuk (Maden 2 tane, Kule 1) | ilk esya alindiktan 15 dk sonra | 3-8 akce; %50 1-2 mesale, %50 1-2 ekmek, %40 5-10 demir uclu ok |

- Yerin malzemesi: Magara 1-2 bakir kulce + 1 kristal; Maden 1-2 demir kulce + 1-2 kristal; Kule 1-2 can iksiri + 10-20 demir
  ok.
- Nadir parca: Magara ve Mezar bakir, Maden ve Kule demir silah ya da zirh; kademesi %75 Kaliteli, %25 Ender. "NADIR BULUS"
  bildirimi.
- Kilitliyken E: "Kilitli. <Bas canavar> ayaktayken açılmaz." Pencere acikken kilitlenirse pencere kapanir.
- **Akce dengesi:** bas canavar 20 dakikada bir geldigi icin bir yerde saatte en cok 3 sandik, ortalama 68 akce. Taslaktaki
  "gunde bir, 40-80 akce" kisiye ozel sandik icindi; ortak sandikta gunde bir dolum tek kisinin olurdu.
- **Kisiye ozel yol acik:** sandik icerigi `icerikAl(sandik, oyuncu)` ile okunur. Gorevler gelince yalniz bu fonksiyon degisir.

## 9. Canavarlar

Hepsi saldirgan. Can/hasar/zirh, vurus araligi (ms), hiz (px/sn), fark etme / menzil / tasma (px), XP, geri gelme.

| Kimlik, ad | C/H/Z | ms | hiz | fark/menzil/tasma | XP | geri |
|---|---|---|---|---|---|---|
| `mob_bat` Yarasa | 12/3/0 | 1000 | 58 | 80/18/200 | 8 | 2 dk |
| `mob_spider` Mağara Örümceği | 36/7/1 | 1200 | 46 | 72/22/180 | 20 | 2,5 dk |
| `mob_archer` İskelet Okçu | 38/7/2 | 1700 | 30 | 128/112/200 | 28 | 2,5 dk |
| `mob_stonewalker` Taş Yürüyen | 70/9/8 | 1800 | 24 | 36/24/160 | 40 | 4 dk |
| `mob_bear` Yaşlı Ayı | 180/14/3 | 1500 | 46 | 110/26/300 | 120 | 20 dk |
| `mob_warden` Damar Bekçisi | 260/16/10 | 1900 | 28 | 120/30/300 | 180 | 20 dk |
| `mob_captain` Kule Komutanı | 230/15/6 | 1400 | 38 | 120/26/300 | 160 | 20 dk |

Hesap (hic kacmadan, tek basina): bakir kilic + deri zirh, 10. seviye, 127 can: ayi 23 sn ve 112 hasar, bekci 200, komutan 175
hasar. Demir kilic + bakir zirh, 20. seviye, 157 can: 42, 80, 70. Ozel vuruslar buna eklenir, kacan yemez.

Huylar veriyle, `mobs.json` alanlariyla:
- **Yarasa:** suru (96 px). Yanan isik tasiyani 140 px'ten fark eder. Carpismasi yok.
- **Orumcek:** isirinca 2 sn `slowed` etkisi (hareket -%30; tazelenir, birikmez, tazelenirken bildirim cikmaz).
- **Okcu:** `arrow` mermisi, gormeden atmaz. **Tas yuruyen:** `pusu`: tas yatagi gibi durur, gozleri kor; ad, can cubugu ve E
  rozeti cikmaz; 36 px'e girince ya da vurulunca uyanir, evine donunce yine gizlenir. Pusudayken yakin vurulabilir.
- **Ayi - hucum:** hedef 48-140 px'te ve gorunurse, 9 sn'de bir: 700 ms durup kukrer, sonra o yone duz kosar (150 px/sn, en cok
  150 px). Carptigina 1,3 kat hasar. Duvara carparsa 1,5 sn sersemler.
- **Bekci - yere vurma:** 56 px icinde oyuncu varsa, 8 sn'de bir: 1000 ms kollarini kaldirir, yerde 56 px'lik halka gorunur;
  sonra halkadaki herkese 1,4 kat hasar ve 24 px itme (carpismaya uyar; 48 px'in altinda oldugu icin istemci yumusak duzeltir).
- **Komutan - cagri:** cani ilk kez yariya inince iki iskelet cagirir; o olunce ya da evine donunce dagilirlar, odul vermezler.

Ozel vuruslar `server/game/basCanavar.js`'te ayri bir durum makinesidir (`hazir | hucum | sersem`): surerken `_mobThink`, tasma
ve `provoke` araya girmez, hucum kendi duz hareketini kullanir (yuruyusun 8 yonu ve hiz tavani ona islemez). Hazir, sersem ve
pusu durusu ayri PNG'dir (`spriteDead` gibi); 4x4 sayfa degismez. Cagrilan iskelet geri dogmaz ve `_mobEveDon`'da da dagilir.
Hazirlik, pusu ve bas canavar bilgisi `netState` ile gider; hasar hazirlik BITINCE, sunucudaki konuma gore islenir. Bas
canavarin adi ve genis can cubugu hep gorunur. Bas canavarda **ortaklik:** son 60 sn'de ona vuran ve sahnede olan herkes XP'yi
tam alir (kendi silah ugrasina); lesi aninda herkese acilir. Kucuk canavarlarda bugunku kural kalir: ilk vuran 20 sn once alir.

Ganimet: yarasa lif; orumcek lif ve ot; okcu ahsap/demir ok; tas yuruyen 2-4 tas, %15 kristal; ayi 3-5 deri, 2-3 cig et; bekci
2-4 demir cevheri, 1-2 kristal; komutan 10-20 demir ok, 10-20 akce.

## 10. Kaynaklar ve esya

- **Magara kristali:** kaynak `ore_crystal` (madencilik 8, kazma, 3000 ms, 26 XP, 2 kez, 5 dk), esya `cave_crystal` (deger 30).
- **Gocuk** `rubble`: madencilik 1, kazma, 2600 ms, 3 kez, 1-2 tas, 2 dk'da yeniden coker. **Kazmasi olmayan elle uc kat yavas
  kazar** (`elle: 3`): arkadasinin pesinden giren iceride kilitli kalmaz. Doluyken gecidi tam kapatir, iki yandan da kazilir.
  Tanimda `bosGecilir: true`: bosken kati degil ve isik gecirir. `collisionBoxFor` ve `shadowRectsFor` yeni `empty` secenegini
  alir; sunucuda bosalma, dolma ve uyanma tek yontemden gecip engeli tazeler, istemci zaten durum degisince tazeliyor. Yerinde
  oyuncu ya da canavar varken cokmez.
- **Olta yeri** `fish_spot_cave`: bataklik olta yerinin degerleri (balikcilik 8, yilan baligi). `fish_spot_swamp` kapali kalir.
- **Madenci feneri** `miner_lantern`: 120 px, `weatherProof`, **1 saat**; 2 kristal + 1 demir kulce + 1 balmumu, demirci
  tezgahinda. **Yeni `belt` (Kemer) yuvasina** takilir: elleri bos birakir. Mesale yan eli tuttugu icin okcu, kalkanli ve iki
  elli silahli oyuncu bugun karanlikta isiksiz dovusur; fener bunu cozer, magarada kristal toplamanin asil sebebi olur.
  `_tickTorch` ve yazilari ("Fenerin söndü.") butun isikli yuvalara gecer. Taslakta 30 dakikaydi: malzemesi uc mesaleden cok
  pahali, kimse yapmazdi.

## 11. Katlarin icerigi

Sayilar planlardaki gibi; yerleri `planlar.js`'te.

| Kat | Olcu | Canli | Kaynak ve sandik |
|---|---|---|---|
| Magara 1 Kemikli Geçit | 56x41 | 3 balcik, 5 yarasa, 2 orumcek | 4 ay mantari, 2 tas, 2 komur, 2 kristal, olta yeri |
| Magara 2 Ayı İni | 46x35 | 3 orumcek, 2 yarasa, Ayi | 3 kristal, 2 bakir, buyuk sandik |
| Maden 1 Üst Galeri | 60x38 | 3 yarasa, 2 tas yuruyen | 5 komur, 5 tas, kristal, gocuk, kucuk sandik |
| Maden 2 Alt Galeri | 60x39 | tas yuruyen, 3 orumcek, 3 iskelet, 2 yarasa | 6 bakir, 3 komur, kristal, kucuk sandik |
| Maden 3 Kristal Yarık | 54x39 | 2 tas yuruyen, 2 gece golgesi, Bekci | 6 demir, 8 kristal, buyuk sandik |
| Kule 0 Mahzen | 34x23 | 2 iskelet, 2 orumcek | kucuk sandik |
| Kule 1 Kapı Holü / 2 Koğuş | 22x21 | 2 iskelet / iskelet, 2 okcu | - |
| Kule 3 Kitaplık / 4 Çatı | 22x21 | 2 gece golgesi / Komutan | defter / buyuk sandik |
| Mezar | 28x31 | 3 iskelet, okcu, gece golgesi | 4 lahit yazisi, buyuk sandik |
| Kovuk | 28x23 | 6 yarasa | demir, 2 komur, kristal |

Defter ve lahitler dunya tabelasi yolunu kullanir (`stations.json` `sign`, S2C.SIGN); yazi tanimda oldugu icin dort lahit dort
tanimdir. Metinleri ben yazarim. Madenci Rasim ve avcinin diyaloguna kendi yerlerinin acildigi adimda birer cumle eklenir.

## 12. Yapim sirasi

- **Once, ayri kucuk dal:** lesten akce alma hatasi (4. bolum) duzelir ve tek basina main'e gidebilir.
- **Kaba deneme (atilir):** ayri dal, magaranin iki kati, basit karo, mesale ve karanlik, var olan canavarlarla. Kullanici
  8094'te gezer; boyut, koridor genisligi ve karanlik degeri kesinlesir. Test yazilmaz.

1. **Magara:** 5-8. bolumlerin tamami (cati haric), kemer yuvasi, yarasa, orumcek, ayi, kristal, olta yeri, fener.
2. **Maden:** tas yuruyen, gocuk, asansor, Bekci.
3. **Kule:** okcu, defter, cati ve hava, Komutan.
4. **Mezar ve kovuk.**

Her adimin kendi plani, dali, denetimi ve main onayi olur.

## 13. Sinama

- Harita: her katta her oda, kaynak, sandik ve cikis giristen yurunur (olta yeri kiyidan); gocuk doluyken cep kapali, bosken
  acik; uretec ciktisi dosyayla ayni (`devredildi` olanlar haric); buyuk haritada `zones`, `nextobjectid`, `ozet` disinda fark
  yok; her kapi cizimin ayaginda, varisi yurunur.
- Bilerek degisen eski kurallar: kapi sayisi ve sahne listesi (map, indoor, kasaba-spawn, bolge), `indoorLight` en az 0,4 (mobs
  36; `karanlik` haric), dokuz canavar (canavar-cizim), sahte sahneye `goruyor` (mobs), ic kapi etiketleri ve karo renkleri (map
  15, 22, 23).
- Sunucu: duvar arkasindaki oyuncu fark edilmez, okla vurulamaz, ok eksilmez; cit ve su gorusu kesmez; 3 sn gormeyince birakir
  ve izden doner; her giriste bayilan dogru yerde uyanir (maden -> meydan, mezar -> Vadi Yolu); ayni tick'te iki vurus tek
  bayilma; kapidan gecerken bayilan kapiya degil duraga gider; varista ilk harekete kadar hasar yok; akce lesten cuzdana gecer;
  tomar her sahneden meydana; karanlik sahnede gunduz ceza isler, mesaleyle kalkar.
- Sandik: iki oyuncu ayni esyayi iki kez alamaz; canta doluyken esya kaybolmaz; bas canavar olmeden acilmaz, donunce kilitlenir.
- Bas canavar: hazirlikta kacan yemez; itme duvara sokmaz; XP iki vurana da gider; cagrilan iskelet dagilir.
- Hiz: 12 sahneyle bos sunucunun tick'i 0,05 ms'in altinda kalir (bugun 0,007); magarada mesaleyle FPS, gece kirdaki FPS'in
  altina inmez.
- Sonunda gercek oyunda magara bastan sona gezilir, ekran goruntuleri kullaniciya gider.

## 14. Kararlarim ve yapana kalan

Benim kararim, kolay degisir: meydanin da uyanma yeri olmasi; varis korumasi; fenerin kemere takilmasi; gocugun elle de
kazilmasi; gorus kuralinin acik havada da gecerli olmasi; buyuk sandigin bas canavara bagli olmasi ve sureler; akce miktarlari;
bas canavarda XP ve lesin ortakligi; fenerin 1 saat yanmasi; merdivenlerin E ile kullanilmasi. **Yapana kalan:** karo ve canavar
cizimlerinin ayrintisi, dosya ic duzeni, defter ve lahit metinleri.
