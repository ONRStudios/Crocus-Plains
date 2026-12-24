# Ilk buyuk bolge (Meadowbrook): genel cerceve + 1. asama ARAZI

Tarih: 2026-12-24 - Dal: `buyuk-bolge` (main e3309b0 ustunde) - Proje boyu, tam tasarim.
Onay 2026-12-24, dort duzeltmeyle (asagida 1.1). Calistirma: alt ajanlar.

## 1. Amac ve neden

Kullanici dunyayi ESO gibi buyuk bolge haritalarindan kuruyor. Ilk bolgeyi elle
cizdi (`onizleme/bolge/kullanici-cizimi.jpg`), temize cekilmis halini onayladi,
kaba denemede yurudu ve "evet tamam asil tasarima gec, eksik spritelari da
guzelce ciz; genel spritelardan begenmedigini degistirebilirsin" dedi.

Istedikleri: Meadowbrook haritanin ICINDE; orman, cayir,
bozkir, kayalik; kesik kesik ara yollar; yukseltiyi gosteren duvarlar ve
aralarindan gecisler ("pixel oyunlardaki gibi"); kuzey yuksek, koy yoluna dogru
artan, guney nehrinde ve vadide alcalan. Duzeltmeleri: M haritasinda numara
YOK; kuzeyde sira sira dag YOK, yalniz onceki kayalik sinir.

### 1.1 Onaydaki duzeltmeler (kullanicinin sozu)

- "cigdem ovasi olmasin meadowbrook iyi hala sonra degistiririz" -> bolgenin adi
  **Meadowbrook**.
- "meadowbrooku dikdortgen gibi sinirlama ... benim cizdigim haritada daha gercekci
  (her yeri citle surla kapatmana gerek yok ... settlement gibi bir yer)" -> kasaba
  girintili, acik bir yerlesim; sur yalniz birkac yerde.
- "araziyi doldururken guzellik itemlerini unutma (cicekler bocekler vs vs)" ->
  cicek tarlalari, yeni cicekler, bocekler; buyuk haritada da gorunurler.
- "golun belli yerlerinde su kenari sahil arazisinin kalinligini arttirabilirsin
  sadece 1 tile ile sinirlandirma" -> kumsal eni 1 ile ~9 karo arasinda degisir.

## 2. Dort asama (cerceve)

| Asama | Icerik | Durum |
|---|---|---|
| **1. Arazi** | zeminler, yollar, nehir, katlar, sinir, sur, agaclar; kasaba yerinde | BU BELGE |
| 2. Yerler | 33 yerin cizimi (kule, degirmen, magara agzi, iskelet...), her biri kucuk harita | kendi tasarimi |
| 3. Yasam | canavar, maden, balik, at arabasi, 22 parsel; eski gecici cizimlerin yenisi | kendi tasarimi |
| 4. Gecis | oyun yeni haritaya tasinir (kapilar, NPC, kayitli konumlar) | kendi tasarimi |

4. asamaya kadar herkes bugunku Meadowbrook'ta oynar. Yeni sahne `meadowbrook_ovasi`
(oyunda gorunen adi "Meadowbrook") `kapali` + `deneme`: yalniz
`DENEME_SAHNE=meadowbrook_ovasi` ile acilir.

## 3. Bu asamanin sonunda ne var

Deneme sunucusunda bastan sona yurunen, gercek cizimli 768 x 672 karoluk harita.
Kule/degirmen gibi yerler, canavarlar ve calisan kapilar YOK (2-4. asama).

**Hedef disi:** gercek yukseklik (z, dusme, yuksekten ok atma), mevsim, yer
cizimleri, kaynak ve canavar yerlesimi, harita parcali indirme.
**Basarisizlik olur:** duvardan sizan kat; yolu kesen agac; bugunku
Meadowbrook'un degismesi; haritayi yeniden uretince elle yapilan isin silinmesi.

## 4. Yaklasimlar

**Harita nasil kurulur** (kullanici secti: "karisik yolla git"):
1. Hepsini kod uretir: hizli, ama Tiled'daki el emegi yeniden uretimde silinir.
2. Hepsi Tiled'da elle: 516 bin kare, haftalar.
3. **Karisik (SECILDI):** buyuk araziyi kod kurar; yerler ayri kucuk haritalardir
   ve buyuk haritaya yerlestirilir. Bugunku Meadowbrook ilk parcadir.

**Yukselti nasil yapilir** (benim secimim):
1. Var olan `ucurum` sinir fircasi: gri, kalin bant ister, isigi keser; ovayi boler.
2. **Yeni ince duvar karosu (SECILDI):** 24 px yuz, tek kare bant, yaninda dar
   tas serit, arkada ince dudak. Yurumeyi keser, isigi gecirir.
3. Motorda gercek yukseklik: savas, ok, isik ve yol bulma bastan yazilir.

## 5. Harita verisi

Kaynak: `onizleme/bolge/taslak/geometri.mjs` (kaba denemenin sayilari; fotograf
pikseli) ve `kat-haritasi.mjs` (kat bolgeleri). Uretici bunlari `tools/bolge/`
altina tarif olarak tasir; asagidaki sayilar KARO, kuzeyden 96 satir kesilmis halde.

- **Boy:** 768 x 672 (24 x 21 chunk). Baslangic: Meadowbrook meydani.
- **Kasaba:** ACIK yerlesim. Siniri kullanicinin cizimindeki girintili sekil
  (`kasaba.mjs` `SINIR_KASABA`); bu cizgi yalniz agac/doga ayiklar ve guvenli bolgeyi
  belirler, uzerinde cit ya da sur DOLANMAZ. Bugunku 64 x 48'lik harita sol ustu
  (546,112). Kivrimli sokaklar cevresinde 14 bahceli `kulube` (kapisi acilmaz);
  katedral, banka, postane icin citli uc insaat yeri (odun, fici).
  **Sur parca parca** (`SUR`): bati yolunun iki yani, guney kapisinin iki yani, dogu
  yani, kuzey gozcu tepesi. Aralar acik, her yonden yurunur. Eski haritanin kenarindaki
  sik agac siralarinin cogu parcayla gelmez.
- **Kasabanin deresi** bugun haritanin kuzey kenarindan giriyor (x 56-58). Buyuk
  haritada kasabanin kuzeyindeki kucuk pinar goletinden (603,104) dogar.
- **Yollar:** 3 toprak yol (4 karo), tas yol (5 karo, guney kapisi -> vadi),
  11 patika (2 karo, kesik kesik; kesik yerde agac/tas konmaz, yurunur).
- **Su:** nehir (9 karo), iki kolu (11 karo), iki gol, guneydeki golde adacik.
  Nehir kopru ve selalede 6 karoya daralir (gecis 10 karo boyunca yumusak). Kuzeyde
  haritaya girmez, kaya sinirinin yuzunden selale olarak dogar: sinir delinmez.
  3 genis ahsap kopru (yeni cizim, 3 karo derin yurume yuzu; bugunku tek karoluk kopru
  kasabada kalir). Guney kolda sig gecit (kum, yurunur). Degirmen yanindaki yikik
  kopru gecilmez: guneydoguya dolasarak gidilir (kullaniciya gosterildi).
- **Kumsal:** eni degisir: taban ~1 karo, gurultu ve adli kumsallar (`bolge.mjs`
  `KUMSAL`) goller ve nehir boyunca 9 karoya kadar genisletir. Genis kumda deniz
  kabugu, suruklenmis dal, cakil; dar kiyida saz obekleri, sigda nilufer.
- **Parseller:** 22 adet 20 x 20 duz acik cim; agac ve sus konmaz. Cit yok (3. asama).
- **Dogudaki patika** vadi patikasindan baslar, parsellerin dogusundan
  ari kovanlarina cikar (`geometri.mjs` guncel). Hicbir yol parselden gecmez.
- **33 yer:** noktasi ve 7 karo cevresi bos birakilir; burada bir sey cizilmez.
- **Cikislar:** Koy (bati), Vadi (dogu), Daglarin otesi (kuzey). Yol sinirdan
  gecer, onunde `bariyer` + `tabela` durur: gorunur ama kapali.
- **Sinir:** kuzey tek parca `ucurum` + dipte `kaya`; bozkir ve kayalik kenarinda
  `kaya`, kalan kenarlarda `orman` (var olan sinir fircasi, en az 4 kose kalin).

### Katlar

Dort kat, sayi yalniz tarifte durur (oyun bilmez): 3 kuzey seridi, 2 gol ormani
ve koy yolu yukseltisi, 1 kasaba duzlugu ve bati bozkiri, 0 guneydogu (vadi, nehrin
iki kolu). Resim: `onizleme/bolge/taslak/kat-haritasi.png`. Kasabanin kuzeyinde
3 ile 1 dogrudan komsudur; duvar yine tek boy cizilir (teras istenmiyor).

Kat siniri gurultuyle hafif kivrilir, ama iki yerde duzdur: yan kenarlar (en az 3
satir ayni sutun; tek satirlik basamak yan kenar degil, on yuzun kivrimidir) ve her gecidin iki yani (2'ser karo).

**12 gecit**, elle yazilmis liste (yol, karo, yuz):

| Yol | Yer | Yuz | Gecit |
|---|---|---|---|
| bati kapisi yolu | (451,108) | dogu | esik |
| magara yolu | (163,58) | guney | rampa |
| Daglarin otesi | (322,48) | guney | rampa |
| Koy yolu | (205,193) / (79,279) | guney / kuzey | rampa / esik |
| Vadi (tas yol) | (608,380) | guney | tas merdiven |
| patikalar | (129,310), (227,577) | dogu | esik |
| patikalar | (534,382), (720,352), (334,421), maden patikasi | guney | rampa |

Kural: **guneye bakan duvarda merdiven (tas yol) ya da rampa; yanda ve arkada
esik** (duvarda aciklik, iki yaninda tas). Gecit genisligi yolunki + 1.
Maden patikasi gol ormanindan dogrudan kuzey seridine cikar (tek gecit).

**3 selale** (ve kuzeydeki dogus): nehrin guneye bakan duvari astigi (199,55), (115,189), (394,375).
Nehir selalenin 6 satir ustunde ve altinda dikey akar; selale cizimi nehrin
oradaki eni kadardir (6 karo).

## 6. Cizimler

Onayli gorunum: `onizleme/bolge/taslak/` altinda `arazi-2.png`, `sayfa2.png`,
`genel.png`, `kasaba.png`, `gol.png`, `bahceler.png`; butun haritanin taslak uretecisi
`bolge.mjs` (sayilar ve kurallar oradan tasinir). Cizim
kodu ayni klasorde (`zemin.mjs`, `yukselti-uret.mjs`, `gecit.mjs`, `agaclar.mjs`,
`sur.mjs`, `kopru.mjs`, `sus.mjs`, `tas-orgu.mjs`). Asil kod bu cizimleri tasir; `yukselti-uret.mjs` metin
donusumudur, asil kodda `sinir.js` cizimiyle ortak parcalar elle ayrilir.

**Yeni karo setleri**
- `bolge_zemin`: `orman_taban`, `bozkir`, `kayalik`, `toprak_yol`, `tas_yol`; her
  biri tam karo cesitleri + 16 kose biti x 3 cesit. `toprak_yol` kenari cim
  sacaksiz (bozkirda yesil iz kalmasin). Var olan `meadow_zemin` DEGISMEZ.
- `yukselti_zemin`: 16 x 48 uzun karo, 3 renk (cim, kuru, kaya) x 3 cesit x bit 1-14.
- `bolge_nesne` (resim koleksiyonu): merdiven, rampa, esik, esik_dik, selale (3
  kare), genis kopru (arka, on, bas tasi), yabani mese (2 bicim), buyuk cam, akasya, kuru agac (2), kuru ot (2),
  bozkir calisi, sur_yatay (2), sur_dikey (3), sur_kule, sur_kapi;
  cicekler: gelincik, lavanta, kantaron, aycicegi; deniz kabugu (2), suruklenmis dal,
  sebze bahcesi. Bati girisi: iki kule arasinda aciklik (yeni cizim yok).
- **Bocekler** (`assets/sprites/canli`): ari, ugur bocegi, cekirge.

**Degisen var olan cizim (yalniz biri):** cam agaci. Bugunku duz ucgen katli,
yenisi disli dalli ve golgeli. AYNI boyda (30 x 52, `agaclar.mjs` `camKucuk`)
yeniden cizilir: `nesne.js` `cam()` bugunku kasabayi ve kesilen cami (`tree_pine`)
birlikte degistirir. Orman sinirinin cami ayri koddur (`sinir.js` `camTepe`, kendi
paleti): o da ayni gorunume getirilir, `sinir_zemin.png` yeniden uretilir. Var olan
haritalar yeniden uretilmez. Buyuk cam (36 x 60) ayri nesnedir.

Eski gecici duran cizimler (4 cevher, 2 balik yeri, isik mantari, at arabasi
duragi, yaban domuzu, diken puskurten, gece golgesi) 3. asamada yenilenir.

## 7. Motor ve arac degisiklikleri

1. **Katman sirasi** (alttan uste): var olan `zeminKatmanlari` sirasi korunur; `doga`
   acik cimin hemen ustune, `tas_yol` yolun hemen ustune, `yukselti` ve `sinir` en uste. `doga` tek katmandir: orman, bozkir, kayalik bir hucrede
   karisamaz; uretici aralarinda en az bir kose cim birakir.
2. **Yukselti carpismasi** (`carpismaOto`): `yukselti` katmaninda karosu olan her
   hucre kati; guneye bakan hucrenin bir USTU de kati (yuz oraya tasar). Tur
   `alcak`: yurumeyi keser, isigi gecirir. Gecitte karo yoktur, yol kendiliginden acik.
3. **Sinirin gece on yuzu:** sinirin guneye bakan hucresi ve bir ustu `duvar`
   yerine `alcak` olur; bant ici `duvar` kalir. Fener sinirin dibindeyken ilk sira
   agac ve ucurum yuzu aydinlanir. Bant en az 4 kose kalin oldugu icin arkada
   `duvar` cekirdegi kalir ve isik obur tarafa gecmez (testle kanitlanir). Bu, 9a361c3'te
   bilerek konmus "sinirin her hucresi duvar" kuralini daraltir. (Eskiden sordugum acik
   karar; onerim buydu, burada uyguluyorum.)
4. **Yerlestirme araci** (`tools/bolge/parca.js`): bir `.tmj` parcayi kose
   harflerine ve nesne listesine cevirir. Bos kare araziyi ezmez; dolu kare ezer ve
   gecis karolari buyuk haritayla birlikte yeniden secilir (dikis kalmaz). Karo
   setleri ada gore eslenir, nesnelere yeni kimlik verilir. Parcanin alanina agac,
   sus ve yukselti dusmez. Bu asamada tek parca Meadowbrook: zemin, `nesneler`
   ve `canli` gelir. `spawns`, `stalls`, `buildings` 3. asamada, `zones` 4. asamada
   gelir. Kapali dort yolun `bariyer` ve `devrik` kutukleri atlanir. Kasaba sinirini
   kaplayan tek bir guvenli bolge (dikdortgen) yazilir.
   `assets/maps/meadowbrook.tmj` yalniz OKUNUR.
5. **Kesif sisi:** `scenes.json`'a istege bagli `sis: { hucre, yaricap }`. Yeni
   sahne hucre 8 ve yaricap 20 x 11 karo (dikdortgen) kullanir: 1920 x 1080 ekranda
   gorunen alan kadar, fazlasi degil; maske ~1 KB. Yazmayan sahne bugunku 4 ve 7 ile
   ayni calisir, kayitli maskeler bozulmaz. Hucre olcusu
   istemciye sis bilgisiyle gider.
6. **M haritasi:** yeni karolarin rengi `shared/tiles.js`'e girer; 768 x 672 panele
   sigacak kadar kucultulur. Yer adi ya da numarasi YOK.
7. **Uretim ve el emegi:** elle duzenlenen yer PARCALARDIR; buyuk harita dosyasi
   duzenlenmez. `npm run gen:bolge` var olani ezmez. `gen:bolge:force` dosyaya
   yazdigi ozetle (harita ozelligi) karsilastirir: dosya Tiled'da degismisse durur ve
   soyler, silmez. Ayni girdi ayni dosyayi verir (`Math.random` yok).

8. **Bocekler buyuk haritada:** bugun kelebek (24) ve yusufcuk (8) BUTUN harita icin
   secilir; 768 x 672'de ekranda neredeyse hic gorunmezdi. Secim 512 px'lik hucre basina
   olur, yalniz gorusteki hucreler ilerler; ekrandaki tavan bugunkuyle ayni kalir.
   Cicek, saz ve yaprak kaynaklari da izgaradan sorulur (kare isi harita boyuyla artmaz).
   Bugunku Meadowbrook'ta gorunum degismez. Yeni: ari (lavanta, gelincik, aycicegi,
   kantaron; gunduz), ugur bocegi (papatya; yavas yurur, bazen ucar), cekirge (kuru ot;
   yuruyen yaklasinca ziplar). Gece ates bocekleri saz ve uzun otta zaten var.

## 8. Yerlesim kurallari

- Orman: 4 karoluk izgarada agac (cam, buyuk cam, yabani mese, hus karisik).
  Agaclarin hepsi sustur; kesilen agaclar 3. asamada eklenir.
- **Cicek tarlalari:** gurultu tepelerinde tek turun agir bastigi obekler (gelincik,
  lavanta, papatya, safran, kantaron, cigdem), aralarda seyrek karisik cicek ve uzun
  ot. Hicbir cayir ekrani susten bos kalmaz.
- Cayir: seyrek agac, cicek, ot. Bozkir: akasya, kuru agac, kuru ot, cali. Kayalik:
  kaya, cakil, tek tuk kuru agac.
- Hicbir engel yolun, patikanin (kesik yerleri dahil), gecidin, kopru basinin 2
  karo yakinina konmaz.

## 9. Olcut ve testler

- Cevrimdisi yeni test paketi `bolge`: harita acilir; meydandan 3 cikisa ve 32
  yere yurunur (adacik haric); gecitler kapatilinca katlar birbirinden kopar
  (sizinti yok); her yol-kat kesisiminde gecit var; sinir sizinti testi gecer;
  parsel ve yer alanlari bos; iki uretim ayni bayti verir.
- Sinir isigi: her `alcak` sinir hucresinin arkasinda `duvar` vardir ve `duvar`
  olmayan hucrelerden harita kenarina (cikislar haric) ulasilamaz; yeni haritada ve
  `sinir_deneme`'de. `tests/sinir.test.mjs`'teki "hepsi duvar" beklentisi buna gore yazilir.
- Sus: cayirda 40 x 22 karoluk her pencerenin en az %95'inde 12 sus nesnesi vardir;
  kumsal eni en az uc yerde 6 karoyu gecer; kasaba sinirinin en az %60'i acik (sur/cit yok).
- Elle degismis haritayi `gen:bolge:force` ezmez.
- Karo setleri: yan yana gelen karolarin kenari dikissiz; yukselti bit 1-14 dolu.
- `carpismaOto` degisikligi bugunku haritalarin hicbirinde kare degistirmez
  (`sinir_deneme` haric; onda yalniz on yuz `alcak` olur ve harita yeniden uretilir).
- Gece ve safak yuz karanligi duzeltmesi bugunku haritalarda da gorunur: yari saydam
  golgenin cevresindeki acik halka gider, gecis saatlerinde sprite'lar parlamaz.
- Butce: dosya <= 24 MB ham, <= 2 MB gzip (45 bin sus nesnesi); acilis bu bilgisayarda en cok
  1,0 sn (2 saniyelik sahne kartinin arkasinda kalir); gece ve gunduz kare isi kasabadakinin
  1,3 katini asmaz.
- Tam `npm test`; sonra deneme sunucusunda gunduz ve gece gezi, ekran goruntuleri.

## 10. Benim verdigim kararlar

Pinar goleti; nehrin kayadan dogmasi; genis kopru; sur parcalarinin yeri; 14 ev ve
insaat yerleri; bocek turleri; canavar ve kaynaklarin 3. asamaya kalmasi; sinirin gece on yuzu;
sis olcusu. Hepsi tarifte ya da tek kuralda, sonradan degistirmesi ucuz.

## 11. Kurucuya birakilan

Dosya bolunmesi, karo setlerinin satir duzeni, gurultu sayilari, agac sikliginin
ince ayari, tarifin bicimi.
