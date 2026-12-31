# Ic mekanlar: magara, maden, kule, anit mezar, kovuk

Tarih: 2026-12-30 - Dal: `magara` (`ic-mekanlar` + main 62f6121) - Proje boyu, tam tasarim.

**YENILENDI, MAGARA BOLUMU ONAYLANDI (kullanici, 2026-12-30: "evet alt ajanlarla basla").** Kullanici ilk kaba denemeyi gezdi: "magara sonucta mmorpgde insanlarin
gitmek istedigi bir yer olucak o yuzden kucuk tutmamak lazim genel olarak", iniste buyuk isik yerine "kucuk bir mum ... minik bir
alevi olsun sadece", kristal icin "kucultelim ve isigi kucuk sabit (flickersiz) ve beyaz-mavi tonunda olsun", "ana mapteki gibi
ortam cizimlerini unutma". Uc katli bir kagit cizimi verdi (baglayici degil). Ikinci kaba deneme buna gore yapildi; "evet yenile"
dedi. Magara artik **uc buyuk kat**. Degisen bolumler: 1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14.
Yenilenen kisim da koda karsi bagimsiz denetlendi (2026-12-30); 14 bulgunun hepsi islendi.
Kat planlari: `onizleme/magara/magara.html` (magara), `onizleme/ic-mekan/taslak.html` (digerleri, KUCUK hali; 12. bolum).

Ilk tasarimin durumu:
Durum: ONAYLANDI (kullanici, 2026-12-30: "evet onayliyorum dedigin gibi devam et"). Taslak onaylandi (kullanici, 2026-12-30): "bence ortak olsun hersey. ama kisiye ozel seyler de ilerde
gorevler sonrasi falan gelebilir. bayilirsan en yakin istasyonda uyanirsin (ESO gibi). uygun ayrintili tasarima gec".
Bagimsiz denetim koda karsi yapildi (2026-12-30), bulgular asagida islendi.

## 1. Amac ve neden

Meadowbrook'ta kapisi cizili ama ici bos bes yer var. Bu is onlara 13 kat acar; her yerin kendi isi olur: **magara** ilk buyuk
macera, **maden** madencinin yeri, **kule** savascinin yeri, **anit mezar** ve **kovuk** kisa ugraklar.

Magara, insanlarin **bilerek gittigi** bir yerdir. Gitme sebepleri: Yasli Ayi ve buyuk sandik; kristal (elleri bos birakan
fenerin malzemesi); yilan baliginin acik tek yeri; gunduz de biten ay mantari; ve gorulesi yerler (uzun kopru, siginak, dev
iskelet, isildayan bahce).

**Basari:** bakir kilicli yeni oyuncu mesaleyle magaraya girer, birinci katta magara mantari toplar ve tas kazar, ikinci katta siginagi bulur,
ucuncu katta arkadasiyla ayiyi yener, sandigi acar, catlaktan avci konagina cikar. Hicbir yerde uzun sure bos yurumez. Bayilan,
dunyanin neresinde olursa olsun en yakin durakta kendine gelir.

## 2. Kapsam

Icinde: 13 kat, kapilar, surekli karanlik, bayilma yerinin ic mekana baglanmasi, canavarin iz surmesi, varis korumasi, ortak
sandik, 8 yeni canavar (3'u bas canavar, 1'i ara canavar), magara kristali, gocuk, magara olta yeri, madenci feneri, cizimler, testler, belge.

**Hedef disi:** kisiye ozel sandik, gorev ve gruba ozel kopya (ileride gorevlerle gelebilir, 8. bolum yolu acik birakir); grup
sistemi; Degirmen'in ici; magara-maden tuneli; yeni ses; canavarlara tam yol bulma (7.3'teki iz surme yeter); suyun ve citin ustunden gecen ok. **Basarisizlik
olur:** karanlikta yolunu bulamayip sikilmak; canavarin duvarin arkasindan vurmasi; gocugun ya da tek yonlu kapinin arkasinda
kapali kalmak; bir oyuncunun butun odulleri surekli toplayip digerlerine birakmamasi; dis dunyada kullanicinin begendigi isigin,
hizin ya da FPS'in degismesi.

## 3. Yaklasimlar

- A. **Her kat ayri kucuk harita, herkese ortak (secildi, kullanici).** Dukkan icleri boyle calisir; her kat Tiled'da acilir.
- B. Her gruba ayri kopya: grup sistemi yok, sunucuda her kopya yer tutar, iceride kimseye rastlanmaz.
- C. Buyuk haritanin kosesine gizlemek: M haritasi, hava ve gece kurallari karisir.

Kullanicinin kararlari: **sandiklar dahil her sey ortak**; **bayilan en yakin durakta uyanir**; Donus Tomari kasaba meydanina.

## 4. Bugunku durum (olculdu)

**Bu listeden main'e girenler:** lesten akce (e3269c2); gorus ve mermi kurali, en yakin durakta uyanma, tomarin meydana goturmesi
(62f6121). Asagida onlarla ilgili satirlar yapimdan ONCEKI durumu anlatir.

- (bitti) Bayilan, bulundugu sahnenin `startPoint`'ine konurdu; Donus Tomari da oyle. Bugun ic mekanda bayilan hep MEYDANA gider
  (`uyanma.js uyanmaYeri`), cunku `disari` henuz yok.
- Duraklar (karo): Kasaba (580,265), Dag Yolu (328,68), Koy Yolu (34,333), Vadi Yolu (728,422), Degirmen (593,469). En yakin
  saldirgan 24-39 karo uzakta. Kasaba Duragi meydanin (576,135) 130 karo guneyindedir.
- Kus ucusu, girisin en yakin duragi: magara Dag Yolu 186 karo (48 sn), maden Kasaba 228 (58 sn), kule Degirmen 142 (36 sn),
  mezar Vadi Yolu 50 (13 sn), kovuk Vadi Yolu 190 (49 sn). Maden meydana 98 karo (25 sn).
- **Canavar kayaya takiliyor** (olculdu, `onizleme/magara/takilma.mjs`, ikinci denemenin uc kati, ~2900 kovalama): oyuncu 14-22
  karo dolanarak kacinca kovalamalarin %20-25'i takili kaliyor; eve donuslerin %27-33'u 35 saniyede bitmiyor. Cozum 7.3.
- Karanlik cezasi yalniz `night` fazinda; `nightOnly` canli ve bitki yalniz gece. Karartma rengi gunun saatinden gelir:
  `indoorLight` dusuk bir sahne gunduz kahverengi bir pus gibi gorunurdu.
- Bosalan kaynak kati kalir (`collisionBoxFor` bos/dolu bilmez) ve isik keser.
- Ic mekanda hava yok; her sahne kendi hava zarini atar, saatler ayni ilerler.
- Les penceresi (`corpse.js`, `S2C.STORAGE`, `readOnly`) tek yonlu alma icin hazir. (bitti) Lesten akce alinamiyordu.
- Kapidan gecince 2 sn'lik kart boyunca oyuncu kipirdayamaz ama canavarlar vurabilir. Bugun kapi onunde canavar olmadigi icin
  belli olmuyor.
- Yan el tek yuva: mesale, ok, kalkan ayni yeri ister; iki elli silahla mesale tasinmaz.
- Isikli her nesnenin ustune `_drawParilti` SICAK bir hale ekler; `lights.json`'daki `color` cizimde kullanilmaz. Kristalin
  ilk denemede buyuk ve sari gorunmesinin sebebi buydu.
- NPC'ye satis degerin dortte biri. Kapi menzili 26 px, E menzili 28 px.

## 5. Sahneler ve kapilar

`data/scenes.json`'a 13 sahne: `ic_magara_1` Uğultulu Geçit, `ic_magara_2` Kayıp Sığınak, `ic_magara_3` Dipsiz Göl,
`ic_maden_1..3`, `ic_kule_0..4` (0 bodrum, 4 cati), `ic_mezar`,
`ic_kovuk`. Harita `assets/maps/<id>.tmj` (duz klasor; testler oyle okur). Her adim yalniz kendi sahnelerini ve kapilarini
ekler. Yeni alanlar:

| Alan | Anlami |
|---|---|
| `karanlik: true` | hep gece sayilir (7.1). `indoorLight` da yazilir: **0.06** (kullanici iki denemede de gezdi, degistirmek istemedi) |
| `tint: [r,g,b]` | karartmanin sabit rengi; magara `[6,7,12]` |
| `disari: { sahne, giris }` | bu katin acik dunyadaki yeri: `giris` o sahnedeki varis noktasinin adi. 13 katin hepsinde |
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

**Icerideki gecisler.** Disari cikis yuruyerek (`walk`, dukkanlardaki gibi; `label` "Çık"). Merdiven, ip, catlak ve asansor E ile:
merdivenin dibinde dovusen yanlislikla kat degistirmesin. Tek yonlu kestirmeler: `ic_magara_3` catlagi -> `ic_magara_1` avci
konagi; `ic_maden_3` asansoru -> nobetci odasi. Kulede kestirme yok.

| Magara gecidi | Nerede (karo) | Nereye |
|---|---|---|
| Çık (yuruyerek) | kat 1: 33, 102 | Meadowbrook, `giris_ic_magara_1` |
| Halatla in / Halata tırman | kat 1: (16.5, 25.4) / kat 2: (14.5, 19) | birbirine |
| Halatla in / Halata tırman | kat 2: (117.5, 93.4) / kat 3: (12.5, 47) | birbirine |
| Çatlaktan çık (tek yon) | kat 3: (121.3, 81.6) | kat 1 avci konagi: (51, 86) |

Halatlar x = n.5'te: uc karo tutan delik ancak orada kapattigi karolarin ortasindadir. Catlak acik zeminde degil kayanin
yuzunde durur (ayagi (121.3, 81)), gecidi hemen onundeki zemindedir. Varis noktalari ve adlari `tools/ic/magara/elle.js`'te.

M haritasinda kapinin simgesi hedef sahnenin `mapIcon`'undan gelir: `cave`, `mine`, `tower`, `tomb`; ancak o yer kesfedilince
gorunur. Numara ve ad yazilmaz. Dunya haritasindaki "buradasin" isareti `disari.sahne`'den bulunur. Her katin kendi sisi ve
haritasi vardir (varsayilan sis: 4 karoluk hucre, 7 karo).

## 6. Haritalar ve cizimler

**6.1 Magaranin zemini boyanir, karo secilmez (karar).** Ikinci denemenin begenilen gorunusu buradan gelir: `tools/ic/magara/`
bir plani (oda, yol, su, ucurum, teras, camur, yosun, islak) alir, zemini ve kayayi TEK RESIM olarak boyar, 16 px karolara boler.
Boylece camur, yosun, su ve kaya kenarlari yumusak birlesir, kaya duz cizgiyle bitmez.
- **Bedeli:** kullanici Tiled'da kayanin SEKLINI degistiremez; onun icin plan dosyasi degisir. Nesne, canavar, kaynak, isik ve kapi
  Tiled'da serbestce duzenlenir. Kati nesnelerin (dikit, sutun, sandik) kendi `taban`'i vardir: tasininca engeli de tasinir.
  `collision_oto` yalniz kaya, su ve ucurumdur.
- **Iki tur katman:** uretilen (`zemin`, `collision_oto`) ve elle duzenlenen (gerisi). Uretec `--force` olmadan var olan dosyaya
  yazmaz. `--zemin` yalniz uretilen katmanlari yeniler, elle olanlara dokunmaz; acik zemindeki bir nesne, canavar ya da kapi
  YENI kayanin icinde kalacaksa listeler ve yazmaz (bilerek suya ya da kayaya konana karismaz). Boylece kullanici duzenledikten sonra da kayanin sekli degisebilir, resim ile duvar ayri dusmez.
- **Devir 1B bitince olur:** 1B haritaya sandik ve Ağ Anası ekler. O zamana kadar kat dosyalarini uretec yazar; dosya Tiled'da
  elle degismisse (`ozet` farki, buyuk haritadaki gibi) ustune yazmaz, durur ve soyler. Sonra `devredildi: true`.
- Kati nesnelerin engeli ayri katmandadir: `collision_nesne`. `uretilenCarpisma: true` olan haritada `harita:carpisma:force` YALNIZ
  onu yeniden yazar, `collision_oto`'ya dokunmaz: yazsa kayanin engelini silerdi, katlari atlasa tasinan nesnenin engeli tasinmazdi.
- Denemenin araclari temel alinir: `onizleme/magara/plan.mjs`, `boya.mjs`, `nesneler.mjs`, `yerlesim.mjs`, `uret.mjs`. Sikistirilmis
  deneme kodudur; depoya okunur, bolunmus ve aciklamali girer. `Math.random` yok, ayni plan ayni bayti verir.
- Olcu: kat basina 0,65 / 0,76 / 0,93 MB resim, 0,16-0,20 MB harita, tarayicida 15-20 MB bellek. Ilk giriste inerler, sonra
  onbellekten gelirler. Renk sayisi 119-168: paletli PNG yaklasik %25 kucultur (yapana kalan).

**6.2 Zemin karolari** (`shared/tiles.js` renk ve isik tablosuna): `magara_zemin`, `magara_kaya`, `magara_duvar` (kayanin on yuzu),
`su_magara` (4 karelik hareketli su; isik ve gorus gecer), `magara_ucurum` (gecilmez, isik gecer). Duvarin on yuzu yaklasik 2 karo.
Kayanin gorunen kenari ve on yuzu yeni bir engel turudur, `kaya_yuzu`: **isik gecer, gorus ve ok GECMEZ.** Mesale onlari
aydinlatir, golge ardindaki kayadan (`duvar`) duser; isik koridorun yaninda duz cizgiyle kesilmez. Bugun isik ile gorus ayni
bayragi okur (`isOpaqueTile`): gorus icin ayri bayrak eklenir (`gorusKeser`), mevcut haritalarda ikisi ayni kalir. Denemede kenarlar
`alcak`ti ve en kotu yerdeki orumcek oyuncuyu kayanin icinden gorebiliyordu.
- **Kaya adalari golge dusurmez:** salon ortasinda tek basina duran her kaya adasi butunuyle `kaya_yuzu`dur: isik ustunden gecer,
  gorus ve ok gecmez; arkasindaki isiksiz oyuncu aydinlikta sayilir. Ustu denemedeki gibi isikli ve yosunlu kalir. Adanin arkasina
  golge denendi, birakildi: kenari karo karo kirildigi icin kayanin bir kismi simsiyah kaliyordu.
- Buyuk kayada `duvar` karosunun ustu koyu boyanir: golgenin karo koseli kenari orada gorunmez.

**6.3 Susler.** Ana haritadaki zenginlik burada da aranir; hepsi `ic_nesne` setinde ya da zemin resmine islenmis:
sarmasik perdesi, kok, sarkit, dikit (4 boy, 4 obek), sutun (4), duvar mantari, minik mantar, egrelti, yosun, camur, su birikintisi
(hareketli), golet, moloz, orumcek agi, yumurta kesesi, duvar kristali, tahta kopru, basma tasi, tas basamak. Siginagin esyalari
ve dev kemikler mevcut setlerden.
- Bos nokta kurali: yurunur her kareden en yakin adli yere, kaynaga ya da canavara en cok **10 sn** (denemede 4,3 / 5,4 / 6,0).
- Serpilen sus yolu kapatmaz: giristen her yurunur kareye varilir. Kopru, inis ve girisin 4 karo cevresi bos kalir.
- Canavarin evi bos bir karededir: susun ya da baska canavarin ustunde degil (denemede bazilari oyleydi, eve donemiyordu). Ayinin ini ve tasmasinin ici
  26 px'lik govdeyle de yurunur: denemede ayi (96,84)'teki dar aralikta takiliyordu, orasi acilir.

**6.4 Isiklar (kullanicinin istegi).** `data/lights.json`'a dort tur ve dort yeni alan: `sabit` (titremez, buyumez), `guc`
(perdedeki delik ne kadar acar, 0-1), `parilti: [r,g,b]` (perdeden sonra eklenen renkli, noktali isik), `hale: false` (sicak hale
ve sicak zemin havuzu yok; dordunun de hepsi `false`).

| Tur | Yaricap | sabit | guc | parilti | Nerede |
|---|---|---|---|---|---|
| `kristal` | 15 px | evet | 0,35 | 44, 70, 104 (beyaz-mavi) | her kristal |
| `mantar` | 14 px | evet | 0,35 | 8, 48, 38 | isildayan mantar |
| `mum` | 13 px | hayir | 1 | - | inis, kopru basi, basamak, siginak |
| `agiz` | 64 px | evet | 1 | - | yalniz magaranin girisi (gun isigi) |

- **Iniste buyuk isik YOK**, yaninda bir mum durur. Bu, maden, kule ve mezarin merdivenleri icin de gecerlidir.
- Mum cizimi 3 karelik minik alevdir. Kristalin cizimi 14 x 13 px'i gecmez.
- **Her isigin tek sahibi vardir.** Sus (isikli mantar, mum) isigini kendi `isik` alanindan verir. Kazilan kristal bir kaynaktir,
  isigi `lights` katmanindadir: kazilinca da dibi isildar. Bir nesnede ikisi birden olmaz. Isikli maskesi (`.yuzey`) olup `isik`i
  olmayan nesne "pencere" sayilir ve sicak hale alir: bu setlerde boyle nesne olmaz, test bakar.
- `guc` 1'den kucuk isik (kristal, mantar) karanlik cezasini KALDIRMAZ: 15 px'lik soluk isikta durmak mesale yerine gecmesin.
- Mevcut isik turleri, renkleri ve haleleri DEGISMEZ (kullanici: "renkler ayni kalsin"). Isik resimleri yaricap ve renk basina bir
  kez uretilir.

**6.5 Diger yerler** (maden, kule, mezar, kovuk): zemin yolu kendi adimlarinda secilir; insan yapisi olduklari icin duz duvarli ve
karoludur. Ortak kurallar: varis kurali (asagida), `kaya_yuzu`/`duvar` ayrimi, minik mum, `devredildi`.

**6.6 Yeni nesne ve canavar cizimleri.** Nesne: halat (inis, cikis), catlak, kristal, buyuk ve kucuk sandik (kapali/acik); sonraki
adimlarda merdiven, asansor, gocuk, lahit, parmaklik, defter, sancak. Canavar sayfalari `tools/dunya/canavar/` duzeninde, golge ve
lesiyle; denemedeki yarasa, orumcek ve ayi cizimleri GECICIDIR, yenileri cizilir.

**6.7 Varis kurali:** her varis noktasi, oradaki her canavarin fark etme + dolasma menzilinin disindadir. Magarada en yakini 18,5
karo (kat 2, alttaki halat). Avci konaginin atesi ve girisin 10 karo cevresinde canavar dogmaz. Uretec denetler.

## 7. Ortak kurallar

**7.1 Karanlik.** Sahnede tek yardimci, `geceMi()`: `karanlik` sahnede hep dogru. `isNight()` ve ceza kontrolu
(`_refreshDarkness`) bunu okur: ceza isler, `nightOnly` canli ve ay mantari hep vardir, `nightBuff` hep aciktir (balcik
saldirgan). `phaseId()` DEGISMEZ; ekrandaki saat ve rengi gercek saati gosterir. Istemci bu sahnede `tint`'i kullanir. Her
girisin yaninda bir isik vardir (magarada gun isigi, inislerde 2 karo icinde bir mum). Mum yalniz yol gosterir; varis noktasi onun 13 px'lik
isiginin disindadir, mesalesiz inen cezayi yer. Istenen budur.

**7.2 Gorus (BITTI, main 62f6121).** Fark: korkak av hayvani tehlikeyi duvarin ardindan da sezer.
`scene.goruyor(a, b)`: arada isigi tam kesen HARITA karosu (`isOpaqueTile`: duvar, bina, sinir kayaligi; magarayla birlikte
`gorusKeser`, 6.2) yoksa dogru. Agac govdesi, cit, su, sandik, tek kaya ve ova icindeki alcak yukselti duvari kesmez (onlar isigi de gecirir; kesmeleri
dis isigi degistirirdi). `occluders()` dikdortgenleri KULLANILMAZ. Butun sahnelerde gecerli; acik havada olculdu: 6087 isindan
yalniz mezarlik iskeletlerinin %6'si etkileniyor, isin basina 2 us.

- Saldirgan canli gormedigi oyuncuyu fark etmez. Kovalarken 3 sn goremezse vazgecer.
- Menzilli canli gormeden atmaz, gorecek yere yurur. Oyuncunun yayi ve asasi da vuramaz: "Arada engel var.", ok harcanmaz.
- Istemci en yakin canavari secerken menzilli silahla gorunmeyeni atlar.
- Suru haberi duvardan gecer; goremeyen uye 3 sn'de birakir.

**7.3 Iz surme ve eve donus.** Tam yol bulma YOK; ucuz ve olculmus bir kural var. Butun sahnelerde.
- **Oyuncunun izi:** her oyuncu gectigi yeri 16 px'te bir yazar (son 40 nokta). Her sicramada (kapi, araba, tomar, bayilma, giris)
  iz SILINIR; canavar baska sahnenin ya da sicramadan onceki noktalarin pesinden gitmez. **Canavarin izi:** kovalarken gectigi yeri 24 px'te
  bir yazar (en cok 40 nokta, ilki evi).
- **Kovalarken:** canavar 300 ms'de bir, kendi govde kutusuyla hedefe duz yolun acik olup olmadigina bakar. Aciksa duz gider.
  Kapaliysa oyuncunun izinde, duz gidebildigi EN YENI noktaya gider. Menzilli canavar da gormuyorsa boyle yaklasir.
- **Donerken:** aynisi kendi izinde, duz gidebildigi EN ESKI (eve en yakin) noktaya. 3 sn hic ilerleyemezse ya da donus 8 sn'yi
  asarsa evine **engelsiz** yurur (kayaya, suya ve suse takilmaz). Isinlanma YOK: canavar oyuncunun gozu onunde kaybolmaz.
  Uyuyan bolgedeki `_mobEveDon` bugunku gibi kalir.
- **Canavarlar birbirine takilmaz:** kovalayan ve donen canavar icin diger canavarlar engel degildir (oyuncu icin yine engeldir;
  yarasa ona da degil). Canavar oyuncunun ustune gelirse oyuncu donmaz, icinden yuruyup cikar. Vurus menzilinde duranlar
  ust uste binmesin diye en yakin esinden yavasca ayrilir.
- **Gorup de ulasamazsa** (nehrin, ucurumun karsisi): 4 sn boyunca hem yaklasamaz hem vuramazsa birakir, evine doner, cani dolar.
  Yoksa karsi kiyidan okla ayi avlanir, sandik bedavaya acilirdi. Bas ve ara canavar bu donuste **dokunulmazdir** (vuran
  "Ulaşılamıyor" gorur); kucuk canavarlar bugunku gibi vurulabilir. Tasmasi bitip donen bas canavar da dokunulmazdir: ininin
  hemen disinda duran okcu ayiyi 36 okla, hic vurulmadan olduruyordu.
- **Tam yon:** kovalayan ve donen canavar 8 yon yerine hedefe tam yonde yurur; yoksa dar araliktan sapip koseye takilir. Hiz ayni.
- 3 sn goremezse birakma kurali (7.2) ve tasma aynen kalir: iz surme canavari sonsuz takipci yapmaz.

Olculdu (~2900 kovalama): takilma %20-25'ten **%2-3**'e indi, oyuncuya yetisen %71-78'den **%95-98**'e cikti. Butun canavarlar ayni
anda kovalarken de %2-3 kalir; birbirlerine takilsalardi %5-13 olurdu. Ayi tek basina %13-20 takiliyordu: 6.3'teki genis in bunun
icindir, ayri olculur. Donuste 35 sn'de varamayan %27-33'ten %7-11'e indi; kalani engelsiz donuse ve "evi bos karede" kuralina kalir. Kovalamalar bugunkunden
biraz daha israrli olur; acik havada da boyle hissedilecek.

**7.4 Bayilma** (`server/game/uyanma.js`). **BITTI (62f6121), biri haric:** `disari`. O gelene kadar ic mekanda bayilan hep meydana
gider; magarayla birlikte `uyanmaYeri` sahnenin `disari` noktasini kullanir. Magarada bayilan Dağ Yolu Durağı'nda uyanir. Butun
dunyada gecerli. Uyanma yerleri: acik dis sahnedeki duraklar ve **kasaba
meydani**. Olcu kus ucusu; ic mekanda bayilanin yeri `disari` noktasidir, `disari`si olmayan sahnede (dukkan) meydandir. Durakta
varis duragin 1 karo guneyi. Acik dis sahnede hic durak yoksa bugunku gibi `startPoint`. Baska sahneye gecis tick sonunda
(`queueTravel`, `at`). `queueTravel` artik kabul edip etmedigini dondurur; bayilma, o tick'te siradaki kapi, araba ya da tomar
yolculugunun YERINE gecer. `p.down` bayilinca kurulur, varinca kalkar; kuruluyken yildirim, ates, canavar, `_nearestPlayer`,
esya kullanma ve kapilar oyuncuyu atlar, ikinci bayilma olmaz. Bedel ayni (%5, en cok 40 akce; alet %10 yipranir; esya dusmez).
Yazi: "Bayıldın. Kendine geldiğin yer: Dağ Yolu Durağı."; sahne degisiyorsa kart kapandiktan SONRA gosterilir (bildirim 2,6 sn,
kart en az 2 sn ve ustte). Meydani ben ekledim: kasabanin dibinde bayilan 33 sn guneyde, kirda uyanirdi.

**7.5 Donus Tomari (BITTI, 62f6121)** her yerden kasaba meydanina goturur. Once yolculuk siraya girer, sonra tomar harcanir.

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
| Kucuk (Magara her katta 1, Maden 2, Kule 1) | ilk esya alindiktan 15 dk sonra | 3-8 akce; %50 1-2 mesale, %50 1-2 ekmek, %40 5-10 demir uclu ok |

- Yerin malzemesi: Magara 1-2 bakir kulce + 1 kristal; Maden 1-2 demir kulce + 1-2 kristal; Kule 1-2 can iksiri + 10-20 demir
  ok.
- Nadir parca: Magara ve Mezar bakir, Maden ve Kule demir silah ya da zirh; kademesi %75 Kaliteli, %25 Ender. "NADIR BULUS"
  bildirimi.
- Kilitliyken E: "Kilitli. <Bas canavar> ayaktayken açılmaz." Pencere acikken kilitlenirse pencere kapanir.
- Magaranin sandiklari: kat 1 Örümcek oyuğu, kat 2 Dev iskelet, kat 3 Mantar adası (kucuk); kat 3 Yaşlı Ayı'nın ini (buyuk).
  Hepsi yolun ucunda: gezene odul.
- **Akce dengesi:** buyuk sandik bas canavarla 20 dakikada bir geldigi icin saatte en cok 3: ortalama 68, en sansli 90 akce.
  Magaranin uc kucuk sandigi ortalama 66, en sansli 96 ekler. Uc kati bir saat durmadan dolanan tek kisi ortalama 134, en cok 186
  akce alir; kalabalikta bolunur. Taslaktaki
  "gunde bir, 40-80 akce" kisiye ozel sandik icindi; ortak sandikta gunde bir dolum tek kisinin olurdu.
- **Kisiye ozel yol acik:** sandik icerigi `icerikAl(sandik, oyuncu)` ile okunur. Gorevler gelince yalniz bu fonksiyon degisir.

## 9. Canavarlar

Hepsi saldirgan. Can/hasar/zirh, vurus araligi (ms), hiz (px/sn), fark etme / menzil / tasma (px), XP, geri gelme.

| Kimlik, ad | C/H/Z | ms | hiz | fark/menzil/tasma | XP | geri |
|---|---|---|---|---|---|---|
| `mob_bat` Yarasa | 12/3/0 | 1000 | 58 | 80/18/200 | 8 | 2 dk |
| `mob_spider` Mağara Örümceği | 36/7/1 | 1200 | 46 | 72/22/180 | 20 | 2,5 dk |
| `mob_archer` İskelet Okçu | 38/7/2 | 1700 | 30 | 128/112/200 | 28 | 2,5 dk |
| `mob_broodmother` Ağ Anası | 110/10/2 | 1300 | 40 | 100/24/220 | 70 | 12 dk |
| `mob_stonewalker` Taş Yürüyen | 70/9/8 | 1800 | 24 | 36/24/160 | 40 | 4 dk |
| `mob_bear` Yaşlı Ayı | 180/14/3 | 1500 | 46 | 110/26/300 | 120 | 20 dk |
| `mob_warden` Damar Bekçisi | 260/16/10 | 1900 | 28 | 120/30/300 | 180 | 20 dk |
| `mob_captain` Kule Komutanı | 230/15/6 | 1400 | 38 | 120/26/300 | 160 | 20 dk |

Hesap (hic kacmadan, tek basina): bakir kilic + deri zirh, 10. seviye, 127 can: ayi 23 sn ve 112 hasar, bekci 200, komutan 175
hasar. Demir kilic + bakir zirh, 20. seviye, 157 can: 42, 80, 70. Ozel vuruslar buna eklenir, kacan yemez.

Huylar veriyle, `mobs.json` alanlariyla:
- **Yarasa:** suru (96 px). Yanan isik tasiyani 140 px'ten fark eder. Carpismasi yok.
- **Orumcek:** isirinca 2 sn `slowed` etkisi (hareket **-%15**; tazelenir, birikmez, tazelenirken bildirim cikmaz). -%30
  yuruyeni 43 px/sn'ye, orumcegin (46) altina indirirdi: "yuruyen kacabilir" kurali bozulurdu. -%15 ile 53.
- **Ağ Anası - ara canavar** (onerim; kat 2, Örümcek yuvası): iri orumcek, isirigi yavaslatir. **Cagri:** cani ilk kez yariya
  inince keselerden iki orumcek cikar; o olunce ya da evine donunce dagilirlar, odul vermezler (Komutanin cagrisiyla ayni kod).
  Hesap: bakir kilicla 13 sn, yavrulariyla yaklasik 96 hasar (127 candan): ayidan biraz kolay.
  Yuvada ayrica uc orumcek yasar; suru degiller, once tek tek temizlenirler. Leste 3-5 lif, 1-2 kristal; sandigi
  yok. Boylece ikinci katin da bir doruk noktasi olur.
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

- **Magara kristali:** kaynak `ore_crystal` (madencilik 8, kazma, 3000 ms, 26 XP, 2 kez, 5 dk), esya `cave_crystal` (deger 30, kademe 2).
  **Yerde isildayan her kristal kazilir**; duvardaki kucuk parcalar isiksiz sustur. Yoksa oyuncu hangisinin kazilacagini bilemez.
  Kazim basina 5 akce (3 sn); ay mantarinda 6 (1,4 sn): fener icin toplanir,
  satmak icin degil.
- **Magara mantari** `cave_mushroom`: toplayicilik **1**, alet yok, 1400 ms, 6 XP, 2 kez, 2 dk; 1-2 `mushroom` (var olan esya). Ay
  mantari 6, bakir 5, komur 3, kristal 8. seviye ister: bu olmasa yeni oyuncu magarada tastan baska bir sey toplayamazdi.
- **Gocuk** `rubble`: madencilik 1, kazma, 2600 ms, 3 kez, 1-2 tas, 2 dk'da yeniden coker. **Kazmasi olmayan elle uc kat yavas
  kazar** (`elle: 3`): arkadasinin pesinden giren iceride kilitli kalmaz. Doluyken gecidi tam kapatir, iki yandan da kazilir.
  Tanimda `bosGecilir: true`: bosken kati degil ve isik gecirir. `collisionBoxFor` ve `shadowRectsFor` yeni `empty` secenegini
  alir; sunucuda bosalma, dolma ve uyanma tek yontemden gecip engeli tazeler, istemci zaten durum degisince tazeliyor. Yerinde
  oyuncu ya da canavar varken cokmez.
- **Olta yeri** `fish_spot_cave` (kat 1 nehir, kat 2 golet, kat 3 golde iki): bataklik olta yerinin degerleri (balikcilik 8, yilan baligi). `fish_spot_swamp` kapali kalir.
- **Madenci feneri** `miner_lantern`: 120 px, `weatherProof`, **1 saat**; 2 kristal + 1 demir kulce + 1 balmumu, demirci
  tezgahinda. **Yeni `belt` (Kemer) yuvasina** takilir: elleri bos birakir. Mesale yan eli tuttugu icin okcu, kalkanli ve iki
  elli silahli oyuncu bugun karanlikta isiksiz dovusur; fener bunu cozer, magarada kristal toplamanin asil sebebi olur.
  `_tickTorch` ve yazilari ("Fenerin söndü.") butun isikli yuvalara gecer. Taslakta 30 dakikaydi: malzemesi uc mesaleden cok
  pahali, kimse yapmazdi.

## 11. Katlarin icerigi

**Magara** (yerler `onizleme/magara/magara.html`'deki numaralarla; plan verisi `KATLAR`, elle konanlar `EL`). Yurunur alan 15.486
kare, ilk planin yaklasik 4 kati. Durmadan en dipteki catlaga 105 sn.

| Kat, olcu (karo) | Adli yerler | Canli | Kaynak ve sandik |
|---|---|---|---|
| 1 Uğultulu Geçit 124x104 | Giriş, Uçurum kenarı, Avcı konağı, Asma köprü, Dikitli salon, Çamur çukuru, Örümcek oyuğu, Yeraltı nehri, Yarasa galerisi, Işıldayan bahçe, Halat | 12 yarasa, 7 balcik, 2 orumcek | 6 magara mantari, 5 ay mantari, 3 kristal, 2 tas, bakir, komur, olta yeri, kucuk sandik |
| 2 Kayıp Sığınak 132x116 | Halatın dibi, Uçurum köprüsü, Yosunlu galeri, Kristal teras, Örümcek yuvası, Çamurlu geçit, Eski sığınak, Göletli salon, Dev iskelet, Dikit ormanı, Halat | 9 yarasa, 5 balcik, 5 orumcek, 5 iskelet, Ağ Anası | 3 magara mantari, 5 kristal, 2 bakir, 2 komur, tas, 2 ay mantari, olta yeri, kucuk sandik |
| 3 Dipsiz Göl 132x110 | Halatın dibi, Yosunlu kıyı, Batık sandal, Uzun köprü, Mantar adası, Kuzey kıyı, Büyük salon, Kılıçlı teras, Çamur kıyısı, Yaşlı Ayı'nın ini, Çatlak | 10 yarasa, 5 balcik, 6 orumcek, 4 iskelet, Yaşlı Ayı | 4 kristal, 2 bakir, tas, komur, 2 ay mantari, 2 olta yeri, kucuk ve buyuk sandik |

- Zorluk iner: kat 1 yeni oyuncu tek basina; kat 2 dikkatli tek kisi; kat 3'un ini iki kisi ya da bakir zirh. Yazili kapi yok.
- Avci konaginin atesi ve siginagin atesi yanar: mola yeri. Ates ustunde pisirmek yok (var olan ates nesnesi nasilsa oyle).
- Yer adlari yalniz bu belgede: haritada, tabelada ve M'de yazmaz. Kat adi giriste kartta cikar.
- Goller, nehir ve ucurum yurunmez; koprulerin iki ucunda mum vardir. Gole giden yol kopruden de kiyidan da var.

**Digerleri** (icerik gecerli; OLCULER ILK TASLAKTAN, kendi adiminda buyutulur, 12. bolum):

| Kat | Ilk olcu | Canli | Kaynak ve sandik |
|---|---|---|---|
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

**Bitenler:** lesten akce (main e3269c2); gorus, mermi, uyanma ve tomar kurallari (main 62f6121); iki kaba deneme (dallar
`ic-kaba-deneme`, `ic-kaba-deneme-2`: ATILIR, main'e gitmez).

1. **Magara, iki teslim.** Her biri tek basina oynanir ve ayri main onayi alir; kullanici ilkini erken gorur.
   - **1A Gezilen magara:** uc kat, zemin ve sus araclari, isiklar, kapilar ve `disari`, karanlik, iz surme (7.3), varis korumasi
     (7.6), yarasa, orumcek ve ayinin asil cizimleri, butun kaynaklar (kristal, magara mantari ve olta yerleri dahil: yalniz
     veridir), avcinin cumlesi. Ayi bu teslimde duz vurur; Ağ Anası ve sandiklar yoktur, yerleri bos durur.
   - **1B Magaranin odulleri:** ayinin hucumu, Ağ Anası, ortak sandiklar (8), kemer yuvasi ve madenci feneri. Bitince katlar
     kullaniciya devredilir (6.1).
2. **Maden:** tas yuruyen, gocuk, asansor, Bekci.
3. **Kule:** okcu, defter, cati ve hava, Komutan.
4. **Mezar ve kovuk.**

Kullanicinin "kucuk tutmamak lazim genel olarak" sozu 2-4 icin de gecerlidir: her adim **buyutulmus kat planiyla** baslar, plan
sayfasi (`magara.html` gibi) kullaniciya gosterilir, onaylaninca yapilir. Her adimin kendi plani, dali, denetimi ve main onayi olur.

## 13. Sinama

- Harita: her katta her yurunur kare, kaynak, sandik ve cikis giristen yurunur (olta yeri kiyidan; denemede kat 3'te tek kare,
  85,12, kopuk: kapatilir); bos nokta 10 sn'yi gecmez; canavarin evi bos; ayinin ini 26 px govdeyle yurunur; varis kurali; gocuk doluyken cep kapali, bosken
  acik; uretec ciktisi dosyayla ayni (`devredildi` olanlar haric); buyuk haritada `zones`, `nextobjectid`, `ozet` disinda fark
  yok; her kapi cizimin ayaginda, varisi yurunur.
- Bilerek degisen eski kurallar (denendi: uc kat eklenince 83 paketten 10'u kalir, hepsi beklenen): `sinir` 3.1, 3.5 (kenar
  gecidi, kendi carpisma ureten kat), `bolge` 6.1, 6.9, 6.11 ve `bolge-yerler` 4.1 (yeni kapi ve varis; 6.11 kapi etiketine izin),
  `yasam` 7.8, 7.9 (numaralar sonda), `kasaba-spawn` 5.1, 5.5, 5.7 (sahne listesi), `canavar-cizim` 5.1 (tablo), `mobs` 36
  (`karanlik` haric), `mobs` ve `daylight` (sahte sahnede `def` yok: `geceMi()` onu kaldirir), `ui-gorsel` 33 (haritada ad
  tutulmaz), `map` 23 (cikisin etiketi).
- Isik: `kristal` ve `mantar` 5 sn boyunca hic oynamaz; mum en cok 13 px + buyume payi; `hale: false` olana sicak hale cizilmez;
  var olan turlerin karesi bayt bayt ayni kalir.
- Iz surme: L bicimli koridorda ve dikit obeginde kovalayan takilmaz; donen en gec 8 sn'de engelsiz yuruyuse gecer ve evine varir;
  menzilli canavar duvarin cevresinden gorecek yere gelir; kapidan gecenin izi silinir; nehrin karsisindan vurulan ayi 4 sn'de
  doner ve can kaybetmez. `takilma.mjs` olcusu testlesir: butun canavarlar kovalarken TUR BASINA (ayi dahil) takilma %5'in altinda.
- Gorus: `kaya_yuzu` isigi gecirir, gorusu ve oku keser; eski haritalarda gorus sonucu degismez.
- Tiled: dikit tasininca engeli de tasinir; `--zemin` elle duzenlenen katmanlara dokunmaz; `harita:carpisma` yalniz `collision_nesne`'yi yazar.
- Sunucu: duvar arkasindaki oyuncu fark edilmez, okla vurulamaz, ok eksilmez; cit ve su gorusu kesmez; 3 sn gormeyince birakir
  ve izden doner; her giriste bayilan dogru yerde uyanir (maden -> meydan, mezar -> Vadi Yolu); ayni tick'te iki vurus tek
  bayilma; kapidan gecerken bayilan kapiya degil duraga gider; varista ilk harekete kadar hasar yok; akce lesten cuzdana gecer;
  tomar her sahneden meydana; karanlik sahnede gunduz ceza isler, mesaleyle kalkar.
- Sandik: iki oyuncu ayni esyayi iki kez alamaz; canta doluyken esya kaybolmaz; bas canavar olmeden acilmaz, donunce kilitlenir.
- Bas canavar: hazirlikta kacan yemez; itme duvara sokmaz; XP iki vurana da gider; cagrilan iskelet dagilir.
- Hiz: yeni sahnelerle bos sunucunun tick'i 0,05 ms'in altinda kalir (bugun 0,007); bir katta 26 canavar ayni anda kovalarken tick
  1 ms'i gecmez; magarada mesaleyle FPS, gece kirdaki FPS'in altina inmez (denemede 122-145).
- Sonunda gercek oyunda magara bastan sona gezilir, ekran goruntuleri kullaniciya gider.

## 14. Kararlarim ve yapana kalan

Benim kararim, kolay degisir: meydanin da uyanma yeri olmasi; varis korumasi; fenerin kemere takilmasi; gocugun elle de
kazilmasi; gorus kuralinin acik havada da gecerli olmasi; buyuk sandigin bas canavara bagli olmasi ve sureler; akce miktarlari;
bas canavarda XP ve lesin ortakligi; fenerin 1 saat yanmasi; merdivenlerin E ile kullanilmasi; **yeni:** zeminin boyanmasi (6.1);
Ağ Anası; her kata bir kucuk sandik; canavarin iz surmesinin, birbirine takilmamasinin ve ulasamayinca
donmesinin acik havada da gecerli olmasi; yavaslatmanin -%15 olmasi; magara mantari; magaranin iki teslimle gelmesi. **Yapana kalan:** karo ve canavar
cizimlerinin ayrintisi, dosya ic duzeni, defter ve lahit metinleri.
