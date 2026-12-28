# Ilk buyuk bolge (Meadowbrook): 3. asama YASAM

Tarih: 2026-12-26 - Dal: `bolge-yasam` (main 913eaba ustunde) - Proje boyu, tam tasarim.
Cerceve: `2026-12-24-buyuk-bolge-arazi-design.md` (4 asama), 2. asama `2026-12-25-buyuk-bolge-yerler-design.md`.
Durum: ONAYLANDI (kullanici, 2026-12-26: "evet uygun alt ajanlarla basla").

## 1. Amac ve neden

Bolge cizildi ama bos: canavar, toplanacak sey, insan ve satilik arazi yok. Bu asama onu
oynanir kilar. Ana fikir: kasabadan uzaklastikca tehlike de kazanc da artar.

**Basari:** deneme sunucusunda kasabadan cikan biri agac keser, tas ve bakir kazar, balik
tutar, canavarla dovusur, at arabasina biner, disaridaki insanlara mal satar ve Kale'den
arazi alir. Nereye giderse gitsin ne kadar tehlikede oldugunu cevresinden anlar.

## 2. Kapsam

Icinde: 5 canavar cizimi (3 yenileme, 2 yeni), maden, balik, ay mantari ve atli araba
cizimleri; bolgeye yaklasik 1300 kalici nokta; 6 insan; 5 durak; 22 parsel; kasabanin
kapilari, tezgahlari, kiralik binalari ve spawnlari; belge ve testler.

**Hedef disi:** magara, maden ve kule ici; gorev panolari; PvP; yeni esya; yilan baligi
(bataklik haritasina kaldi); cit cekme (oyuncunun insaat isi, zaten var); normal oyunun
yeni haritaya gecmesi ve kesif sisinin tasinmasi (4. asama).
**Basarisizlik olur:** gunduz ana yolda ya da parselinde duran oyuncuya canavar saldirmasi;
ulasilamayan maden ya da balik; bugunku Meadowbrook'un ya da kullanicinin yer dosyalarindaki
emeginin degismesi; FPS'in gozle gorulur dusmesi.

## 3. Yaklasimlar

**Noktalar nereden gelir** (kullanicinin 1. asamadaki secimi: "karisik yolla git"):
1. **Karisik (SECILDI).** Genis alana dagilanlari kod serper; bir yere ait olanlar (kamptaki
   insan, agildaki koyun, duraklar) o yerin kucuk Tiled dosyasinda durur ve elle tasinir.
2. Hepsi kodda: kisa is, ama kullanici hicbir seye dokunamaz.
3. Hepsi elle: 1300 noktayi Tiled'da dizmek gerekir; arazi degisince duvara duserler.

**Kesilen agac:** serpilen yeni agac degil, var olan sus agacinin yerine gecer: ekrana fazladan
cizim binmez, ormanin sikligi degismez.

**Deneme sunucusu:** `meadowbrook_ovasi`na `"yerine": "meadowbrook"` alani gelir. DENEME_SAHNE
ile acilinca kucuk kasaba yuklenmez, buyuk harita `meadowbrook` kimligiyle yuklenir. Boylece
kapilar, tezgahlar, kiralik binalar ve tapu, 4. asamadaki gibi calisir. `denemeSahne` o zaman
yuklenen kimligi (`meadowbrook`) tasir, yoksa "her giris baslangica duser" calismaz; kucuk kasaba
"kapali" degil "yerine gecilmis" sayilir, yoksa ic mekanlarin cikis kapilari atlanir. Eledigim yol: ikisini
birden acmak; ayni ic mekan iki kasabaya baglanir ve Kale'den cikan eski kasabaya duser.

## 4. Tehlike bolgeleri ve canavarlar

Sinirlar taslaktaki cokgenlerdir: `onizleme/bolge/yasam/taslak.mjs` `BOLGE`; tarife tasinir.
Sayilar toplamdir, yapan +-%15 oynatabilir. "Gece" sutunu yalniz karanlikta cikar.

| Bolge | Tehlike | Gunduz | Gece eklenir |
|---|---|---|---|
| Cayir | sakin | koyun 30, domuz 24, karga 22, balcik 26 | - |
| Kuzey kayaligi | sakin | karga 6, balcik 4 | - |
| Bolgesiz yesil yerler | sakin | koyun 30, domuz 22, karga 24, balcik 24 | - |
| Kuzey ormani | dikkatli | yaban domuzu 22, kurt 10 (1-2'li), karga 6 | golge 10 |
| Dogu ormani | dikkatli | yaban domuzu 8, kurt 4 (2'li) | golge 4 |
| Bati kayaligi | dikkatli | kurt 2, karga 3 | iskelet 4 (tas cember) |
| Kuzey bozkiri | tehlikeli | puskurten 24, karga 6 | - |
| Vadi bozkiri | tehlikeli | puskurten 10 | - |
| Delta ormani | tehlikeli | yaban domuzu 22, kurt 8 (2'li) | golge 10, iskelet 4 (kule) |
| Buyuk bozkir | en zor | kurt 36 (3'lu suru), puskurten 50 | golge 12 |
| Guney kayaligi | en zor | kurt 18 (3'lu suru), puskurten 32 | golge 12 |
| Mezarlik (yer 23) | - | - | iskelet 5 |

**Davranis.** Koyun ve karga kacar. Domuz ve yaban domuzu vurulmadikca saldirmaz; yaban
domuzu ve balcik bugunku gibi gece saldirganlasir. Uc degisiklik:
- **Puskurten gunduz de saldirir** (`neutral` -> `aggressive`). Bugunku haliyle bozkir gunduz
  tehlikesiz kalirdi. Menzili ve gucu ayni.
- **Kurt surusu:** tanimda `pack` (px, 112). Bir kurt birini kovalamaya baslayinca ya da
  vurulunca o mesafedeki bos kurtlar da ayni oyuncuya doner. Bugunku kural hedefi `gorme x 2.2`
  (kurtta 158 px) otesinde birakir: okla vurulan surunun uzak uyeleri hemen vazgecerdi. `pack`li
  canli hedefini 280 px'e kadar birakmaz; tasma (260 px) ayrica gecerlidir. Alani olmayan etkilenmez.
- **Iskelet** yavas ama dayaniklidir; yalniz gece cikar.

| Alan | mob_wolf (Kurt) | mob_skeleton (Iskelet) |
|---|---|---|
| can, hasar, zirh | 30, 7, 1 | 52, 10, 3 |
| hiz (px/sn) | 56 | 30 |
| mizac | aggressive | aggressive, nightOnly |
| gorme, tasma, gezinme (px) | 72, 260, 64 | 96, 180, 40 |
| vurus menzili, suresi | 22, 1000 ms | 24, 1500 ms |
| gece | can x1.2, hasar x1.3, gorme 120 | - |
| XP, yeniden dogma | 22, 90 sn | 30, 120 sn |
| ganimet | deri 1-2 (%80, skinning), cig et 1 (%60) | akce 5-12 (%80), demir uclu ok 1-3 (%25), bakir yuzuk (%2) |

**Guvenli yerler.** Saldiran canlinin (gece saldirganlasanlar dahil) evi:
- kasaba sinirindan, parsellerden, duraklardan, kamplardan ve insanlardan en az 24 karo;
- ana yolun (toprak ve tas yol) KENARINDAN en az 12 karo: gorme + capraz gezinme kurtta 162 px,
  puskurtende 149 px. Patikada bu guvence yok; gece gorme uzar, yolda da saldirilabilir.
Iskeletler (14, 3, 23) kendi yerlerinde durur, yalniz yol kurali gecerlidir.
Gece kampta ates, durakta fener vardir, orada karanlik cezasi islemez.

## 5. Toplanacaklar

| Tur | Nerede | Adet |
|---|---|---|
| Mese, cam, hus (kesilir) | kuzey ormani 196, dogu ormani 69, delta 118, cayir ve yesil yerler 60 | 443 |
| Tas yatagi | kuzey kayaligi 14, bati kayaligi 8, guney kayaligi 18 | 40 |
| Bakir damari | kuzey kayaligi 8, bati kayaligi 6, guney kayaligi 12 | 26 |
| Komur damari | bati kayaligi 8, guney kayaligi 26 | 34 |
| Demir damari | yalniz guney kayaligi (4'u yer 26'da) | 18 |
| Nehir olta yeri | kuzey golu 5 (2'si iskelede), guney golu 6, nehirler 15 | 26 |
| Yaban meyvesi / lif otu / ot obegi | her yer, bozkirda ve kayalikta seyrek | 60 / 70 / 45 |
| Yaban kovani | orman kenarlari | 12 |
| Ay mantari (yalniz gece) | uc orman | 40 |

Tur tanimlari, sureler ve seviye sartlari bugunku gibidir. Olta yeri suda, kiyidan uzanilacak
uzakliktadir.

**Hangi agac kesilir?** Kural goze gorunur: yabanda kasaba boyundaki mese, cam ve hus kesilir; iri
yabani mese, iri cam ve digerleri sustur. Kesilen mese (`tree_oak`) bir `yaban_mese`nin, cam
(`tree_pine`) bir `cam`in, hus (`tree_birch`) bir `hus`un yerine gecer; ormanlarda pay %50, %30, %20
(mese 1. seviyede kesilir, cam 3, hus 8). Yabanda sus kalan ayni gorunuslu agaclar es turune doner
(`cam` -> `cam_buyuk`, `hus` -> `hus2`, `agac_mese` -> `yaban_mese`). Kasabanin ici degismez.

**Taslaktan bir fark:** komur bati kayaligina da konur. Bakir kulce bile komur istiyor; yalniz
guney kayaliginda olsaydi yeni oyuncu en zor yere gitmeden hicbir maden eritemezdi. Demir yalniz
guneyde kalir.

## 6. Insanlar

Hepsi `data/npcs.json`a gelir, yerin kucuk dosyasinda durur, var olan giysi katmanlarini giyer
ve birbirine benzemez. Kasabada da satilan malin fiyati kasabadakiyle aynidir. BLOK D kurali
surer: yalniz 1. kademe mal alinip satilir. Tek istisna, kasabadaki Tuccar Sabri gibi her seyi alan
gezgin tuccar (`buysAnyTier`). `"gezici": true` alani iki eski kuraldan muaf tutar: "ayni mali iki
dukkan satmaz" ve "her dukkanci bir binanin icindedir".

| Kimlik, ad | Yer | Alir | Satar |
|---|---|---|---|
| `npc_woodcutter` Oduncu Halil | 13 | mese ve cam kutugu, kalas, dal | bakir balta, mesale, ip |
| `npc_miner` Madenci Rasim | 12 | tas, kil, komur, bakir cevheri | bakir kazma, tas cekic, mesale |
| `npc_shepherd` Coban Elif | 19 | yun, sut, deri | sut, yun 12 |
| `npc_hunter` Avci Kadir | 31 | cig et, deri, nehir baligi | bakir bicak, pismis et 28 |
| `npc_miller` Degirmenci Hatice | 4 | bugday, havuc, patates, meyve | ekmek, bugday tohumu |
| `npc_peddler` Gezgin Tuccar Mirza | 2 | her seyi | su matarasi, ekmek, olta, donus tomari, mesale |

Her birinin bir selami ve bolgeye dair bir ipucu cumlesi olur (madenci demirin guneyde oldugunu,
avci kurtlarin suru gezdigini soyler). Yay ve ok satilmaz: onlar oyuncunun isi. Tapu memurunun
"kasabanin dogusundaki" sozu "cevresindeki" olur.

## 7. At arabasi

Bes durak, ayni haritada oldugu icin bugunku "sehir ici" ucretiyle 3 akce: **Kasaba** (yer 21),
**Degirmen** (yer 4'un dosyasi), **Dag Yolu** (322,66), **Koy Yolu** (40,330), **Vadi Yolu**
(722,420). Son ucu yeni yer dosyasidir: `34-dag-duragi`, `35-koy-duragi`, `36-vadi-duragi`; durak
binasi, fener ve levha, yolun kenarinda (yol acik kalir, +-6 karo kayabilir). Buyuk bozkirda ve
guney kayaliginda durak yok: oraya yurunur.

2. asamanin durak binasi sus olarak kalir. Etkilesilen `station_coach`, onunde bekleyen **atli
araba** cizimidir ve eski tabela resminin yerine gecer. Durak adi spawn nesnesinin `label`
ozelligidir: `Kasaba Duragi`, `Degirmen Duragi`, `Dag Yolu Duragi`, `Koy Yolu Duragi`, `Vadi Yolu
Duragi`. Varis noktasi (arabanin bir karo guneyi) bos olmali. Degirmende bugun isik yok; oraya da
fenerli durak binasi konur.

## 8. Araziler

Tarifteki 22 parsel, `plots` katmaninda 20 x 20 karoluk dikdortgen olur. Kurallar `data/plots.json`
aynen: 300 akce, kisi basi bir, haftalik 25 akce, bir ugrasta 5. seviye ve 30 dakika oyun.

- **Adlar kalicidir** (sahiplik ada baglidir) ve oyuncuya gorunur: `Kuzey 1-6`, `Dogu 1-3`,
  `Bati 1-3`, `Guney 1-10` (oyunda Turkce harfle), bati-dogu ve kuzey-guney sirasiyla.
- **Kazik ve tabela istemcide cizilir,** haritada durmaz: her parselin dort kosesinde kazik, sahibi
  yoksa alt kenarin ortasinda "satilik" tabelasi. Satilinca tabela kalkar, birakilinca doner.
  Ikisi de yol kesmez, insaati engellemez ve oyuncuyla dogru onde-arkada siralanir.
- Bugunku sinir cizgisi, sahip adi ve "bos arazi" yazisi degismez.
- Parselin icine agac, kaya, spawn konmaz.

## 9. Kasabanin tasinmasi

Kucuk `meadowbrook.tmj`den simdi sunlar da gelir (kaydirilarak): `spawns` (saldiran balciklar
haric), `stalls`, `buildings` ve `zones`tan kapi ile giris noktalari. Eski kasabanin guvenli
bolgesi gelmez, buyuk haritaninki gecerlidir. Bir spawn, tezgah ya da kapi onu yeni bir evin,
surun ya da suyun ustune duserse uretec soyler ve hicbir sey yazmaz. 1. asama `zones`u 4. asamaya
birakmisti; kapilar one alindi, cunku onlarsiz tapu masasina ulasilamaz.

## 10. Yer dosyalari ve uretec

- Yer dosyalarina tasinan dorduncu katman gelir: **`spawns`**. Yalniz `meadow_spawn` karosu
  konur; baskasi "sorun" satiridir. Nesnenin ozellikleri (durak adi) tasinir.
- `npm run gen:yerler`: dosyada `spawns` katmani YOKSA tarifteki ilk icerigiyle ekler, VARSA
  dokunmaz. Boylece var olan 33 dosyadaki el emegi durur, sonraki calistirmada spawn geri gelmez.
- Ilk icerik: 6 insan; agilda 6 koyun; madenin onunde 2 tas, 2 bakir; iskelede 2 olta yeri; tarlada
  3 karga; iskeletler; duraklar; yer 26'da 4 `ore_iron`.
- **Uc dosyanin `nesneler`i bir kez degisir:** 4'e durak binasi eklenir; 12'deki 2, 26'daki 3 sus demir
  damari silinir (kazilmayan demir oyuncuyu yaniltir). Uc dosyanin da elle degismedigi git'ten
  dogrulanir; degismisse dokunulmaz, kullaniciya sorulur.
- `meadow_spawn` seti buyur, eski kimlikler degismez. Insanlar Tiled'da gorunsun diye giysi
  katmanlarindan kucuk bir onizleme PNG'si uretilir; oyun onu kullanmaz.
- Serpme `tools/bolge/yasam.js`: tarif tablosu, tohumlu `hash`; ayni girdi ayni baytlar. Nokta kati
  karede, suda (olta haric), yolda, parselde, yer penceresindeki nesnenin ustunde, kapi ya da varis
  noktasinin 3 karo cevresinde olmaz. Suru uyeleri 2-4 karo arayla durur.
- `kapaliOzellikler` listesi 4. asamaya kadar kalir: bugunku acik haritalara maden konmaz.

## 11. Cizimler

Tarz bugunku domuz, koyun, kovan ve yer cizimleridir; dis hat `#2a1f24`. Hepsi koddan uretilir.

- **Canavar** (`tools/dunya/canavar/`, 4 yon x 4 kare, les, golge): yaban domuzu (killi sirt, dis),
  puskurten (yurumeyen dikenli bitki gibi; atarken degil dururken de tehlikeli gorunur), gece golgesi
  (bulanik kenarli karalti, parlak goz), kurt, iskelet.
- **Maden:** tas, bakir, komur, demir; dolu ve bos hali. 2. asamanin `demir_damari` kayasiyla akraba;
  dordu renk ve bicimle uzaktan ayrilir. **Balik yeri** (halka ve kabarcik; dolu, bos), **ay mantari**.
- **Atli araba,** **satilik tabelasi,** **parsel kazigi.**
- Yeni ve yenilenen cizimlerin buyutulmus sayfasi yapim basinda kullaniciya gonderilir; is beklemez.

## 12. Sinirlar

- Bir oyuncunun gordugu 3 x 3 chunk'ta en cok 100 harita spawn'i (oyuncu ve lesler haric).
- FPS: ayni sayfada spawn'li ve spawn'siz, gunduz ve gece, 8 noktada kare sayisi; kayip %10'u
  gecerse sayi azaltilir. Sunucu tick'i 20 oyunculu yukte bugunkunden en cok %20 uzun.
- Gercek kimlik, gizli bilgi, yeni paket yok. `meadowbrook.tmj` ve `meadow_zemin` degismez.
- Kesif sisi: boyu tutmayan eski maske zaten bos sayiliyor (`decodeFog`), sahne yer degistirince bozulmaz.
- Normal sunucuda (DENEME_SAHNE yok) haritada ve metinlerde gorunen degisiklik yalniz tapu memurunun
  cumlesidir. Ortak cizimler ve kurallar orada da gorunur: yenilenen canavar, maden ve at arabasi
  cizimleri, yay ve asanin uzaktan vurmasi, ucan ok ve buyu.

## 13. Testler

1. Uretilen harita: tablolardaki turler ve adetler (+-%15), her nokta kurallara uygun, 3 x 3 butcesi,
   ayni girdi ayni bayt.
2. Ulasim: baslangictan her maden, agac, bitki, insan, durak ve canavar evine yurunur; her olta yerine
   kiyidan uzanilir.
3. Guvenlik: her saldiran canlinin evi bolum 4'teki uzakliklari tutar.
4. Suru: biri 128 px'ten okla vurulunca yakindakiler doner ve 3 sn sonra hala kovalar; uzaktaki ve
   `pack`siz canli donmez; tasma sonunda dagilir.
5. Yer dosyasi: `spawns` yoksa eklenir, varsa dokunulmaz; yabanci karo sorun satiri verir.
6. Kasaba: kapi, tezgah, bina ve spawnlar dogru kayar; cakisan nokta uretimi durdurur.
7. Deneme sunucusu: `meadowbrook` buyuk haritadir, kucuk kasaba yuklenmez, Kale'ye girip cikan buyuk
   haritaya doner; DENEME_SAHNE'siz her sey bugunku gibi.
8. Arazi: 22 parsel esit olcude; satin alinca tabela kalkar; ikinci arazi alinamaz.
9. Durak: bes durak birbirini listeler, 3 akce duser, varis noktasi bos.
10. Oyunda gezinti (basliksiz Chrome): gunduz ve gece ekran goruntuleri, 0 sayfa hatasi.

**Bilerek degisen eski testler** (kural gevsemez, yeni duruma uyar): `mobs` 12 (gece canavari haritadan
da gelebilir), `canavar-cizim` 5.1 ve 1.4c (uc canavar yeni tarza gecti), `bolge` 6.1, 6.2, 6.12 ve
katman listesi, `yerler` 3.1-3.3, `bolge-yerler` 4.8, `shops` 2, 5 ve 9 (`gezici`).

## 14. Benim kararlarim (kullanici isterse degisir)

1. Komur bati kayaliginda da var (bolum 5).
2. Delta ormanina ve bati kayaligina birkac kurt eklendi: yoksa gunduz hic tehlikeleri olmazdi.
3. Puskurten gunduz de saldirir; kurtlar suru halinde saldirir.
4. Ana yollar gunduz guvenli; patikalar degil.
5. Yabanda kasaba boyundaki agac kesilir, iri yabani agac sustur (bolum 5).
6. Disaridaki insanlar da yalniz 1. kademe mal alir satar; gezgin tuccar her seyi alir.
7. Kasaba kapilari bu asamada geldi; deneme sunucusunda buyuk harita kasabanin yerine gecer.
8. Uc yeni durak yeri: yerler 33'ten 36'ya cikti.
9. Yeni esya yok; kurt ve iskelet var olan esyalari dusurur.
10. Kasabanin icindeki 5 balcik buyuk haritaya gelmez.

## 15. Yapana kalan

Noktalarin tam yeri, serpme yontemi, konusma cumleleri, insanlarin giysileri, kod bolunmesi, atli
arabanin olcusu ve carpisma kutusu.
