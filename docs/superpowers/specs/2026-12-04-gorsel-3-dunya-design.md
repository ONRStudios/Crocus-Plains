# Gorsel yenileme 3. parca: yeni dunya (Meadowbrook), karakterler, canavarlar, E rozeti

Tarih: 2026-12-04 - Dal: `gorsel-3-dunya` (main 40454ce ustunde)
Onceki parcalar: `2026-11-30-gorsel-1-arayuz-design.md` (11. bolum: karakter
boyu ve "E" rozeti kararlari), `2026-12-01-gorsel-2-hesap-design.md`.
Tarz kaynagi (ONAYLI): atilabilir taslak `2026-12-04-dunya-taslak/`
- `index.html` oynatici (http://localhost:8092, launch.json "dunya-taslak"),
- `kare-*.png`, `gecisler.png`, `katalog-yeni.png` durgun kareler,
- `kaynak/` taslagin ureteci kodu (firca, arazi, sahne, nesne, nesne2, gen...).
Bu kod atilabilir; asil araclar `tools/` altinda temiz yazilir ama cizim
fonksiyonlari (piksel tarifleri, paletler, gurultu, Wang takim uretimi)
oradan tasinir. Tarz onu disinda hicbir sey "taslakta var, aynen kalsin"
anlamina gelmez.

## 1. Amac ve neden

Kullanici (2026-12-04): "tum cizimler degisicek tileler duzenlenecek map
duzenlenecek, (map korunmayacak ... her sey bastan yenilenecek) tum cizimler
moblar vs toplu bir gorsel solen istiyorum. dunya daha canli cizimler simdiki
gibi kutu kutu gibi degil ... daha tatli cozy daha guzel cizilmis canli bir
dunya, etkilesim kurulmayan ucusan ogeler agacli yerde yapraklar cimli yerlerde
kelebek veya sallanan cicek veya otlar, daha guzel bir su ve kiyi tile
tasarimlari vs her sey." ve "Etkilesim sari kutucuk ile olmayacak.
yakinlasildiginda E butonu cikicak."

"Kutu kutu" gorunumun sebebi: bugunku harita 33 duz kareyle ciziliyor,
aralarinda gecis yok; cimden yola, sudan kiyiya keskin koseyle geciliyor;
binalar duvar/cati karelerinden oruluyor.

Taslakta kullanici ozellikle sevdi: dithering, bulut golgeleri, aksam ates
bocekleri, hareketli su (kiyi dalgasi + dalgaciklar), "hepsini ekle" dedigi
ikinci tur ogeler (yosunlu kaya, cakil, hus/sogut, kuyu, fener, uzun ot,
ordek ailesi, kurbaga, yusufcuk, serce, dere + kopru) ve yuruyus efektleri
(toz, ayak izi, egilen ot, uzun otta kaybolan bacak, kacan serce).

Kapsam (kullanici secti, "b"): SADECE kasaba ve ic mekanlar. Arazi
parselleri, madencilik, balikcilik ve orman/dag/bataklik (canavarlariyla)
yeni haritalar gelene kadar KAPALI. "sonra harita gecisleri vs ekleriz."

Teslim (kullanici secti, "A"): alt parcalar AYNI dalda birikir; her biri
bitince deneme sunucusunda gosterilir; main'e ve gercek sunucuya (8080) HEPSI
BIRLIKTE gecer. Arada "yeni dunyada eski karakter" gibi karisik hallere
dayanan gecici kod yazilmaz.

Harita yolu (kullanici secti, "Yol 1"): yeni Meadowbrook'u tek seferlik bir
arac uretir, sonra asil kaynak `.tmj` dosyasidir. Kullanici: "sonra bu beta
haritalardan cikip tiled ile ben devam ederim." Yani bu parcanin urettigi
harita bir BETA'dir; kalici harita isini kullanici Tiled'da surdurecek.
Bu, tasarimin merkezine Tiled'da rahat calisabilmeyi koyar (bkz. 10. bolum).

## 2. Hedefler / hedef disi / olmamasi gerekenler

Hedefler
- Yeni zemin takimi: kose tabanli (Wang) gecisler - cim > acik cim, cim > yol,
  cim > kum, kum > sig su, sig su > derin su; her biri 15 kombinasyon x 3
  cesit; kiyi dalgasi animasyonlu karo. Tiled'da ARAZI FIRCASI olarak
  tanimli: kullanici boyar, gecisler kendiliginden oturur.
- Yeni, kucuk ve sik Meadowbrook (~64x48 karo; bugun 128x128): tum
  binalar, pazar tezgahlari, kiralik binalar, gol + dere + kopru, cicekli
  bahceler, cevrede orman kenari.
- Binalar tek parca buyuk PNG (taslaktaki kulube gibi), Tiled'a NESNE
  olarak konur. Susler de (agac, kaya, cicek, ot, cit, fener, kuyu...) oyle;
  karakterlerle ayak hizasina gore (y) siralanir, ruzgarda sallanir.
- 10 ic mekan yeni tarzda (yeni ic mekan zemini/duvari + esya nesneleri),
  kapilari, girisleri ve sunucu mantigi aynen.
- Canli dunya (sadece istemci): kiyi dalgasi, dalgaciklar, dere akintisi,
  ordek ailesi, balik golgesi, kurbaga, yusufcuk, serce, kelebek,
  karahindiba tohumu, dusen yaprak, bulut golgesi, baca dumani, gece ates
  bocekleri ve pencere isigi.
- Yuruyus efektleri HER yuruyen icin (yerel/uzak oyuncu, NPC): yolda toz,
  kumda ayak izi, yanindan gecilen cicek/ot egilir, uzun otta bacak gizlenir
  + ot kirintisi, serce kacar.
- Karakterler: 1. parcanin 11. bolumundeki B boyu (16 en ~20 boy, 32x32
  karede, kafa 14 px), 4 yon, butun paperdoll katmanlari yeniden.
  Eski karakter PNG'leri `assets/eski/karakter-v1/`'e yedeklenir.
- Canavarlar: yeni kasabada yasayanlar yeniden cizilir (bkz. 9. bolum).
- Etkilesim: sari kutu YOK; yalniz menzildeyken hedefin ustunde "E" rozeti.

Hedef disi (bu parcada yok)
- Kapali haritalarin (homestead, darkwood, stonepass, mirefen) yeni hali;
  dosyalari silinmez, sadece ulasilmaz olur.
- Yeni oynanis (yeni esya, gorev, PvP...).
- Carpismanin kare altina inmesi (sunucu carpismasi 16 px karo kalir).
- Arayuz panelleri ve ikonlar (1. parcada yapildi).
- Kalici "gercek" Meadowbrook tasarimi: kullanicinin Tiled isi.

Olmamasi gerekenler (calissa bile basarisizlik sayilir)
- Suyun izgara gibi gorunmesi (karo icine dalga deseni koymak - taslak dersi).
- Istemcinin sekil cizmesi: canli dunya dahil her sey PNG + drawImage
  (saydamlik ve 'lighter' birlesimi serbest; fillRect ile cizim yok -
  gece perdesi gibi bugun var olan istisnalar disinda).
- Sus/ordek yolu/kus alani gibi YERLERIN istemci koduna yazilmasi; hepsi
  haritadan (Tiled nesneleri) ya da zemin/nesne verisinden turetilir.
- Kullanicinin Tiled'da yaptigi degisikligin bir arac tarafindan sessizce
  ezilmesi.
- Kapali bir haritada kayitli karakterin oyuna girememesi ya da bosluga
  dusmesi.
- Parcacik/canli ogelerin kare hizina bagli dogmasi (taslak dersi: arka
  sekme saniyede birkac kare cizer).
- Gece/isik/golge sistemlerinin (BLOK H, W) bozulmasi.
- Gelistirme sirasinda kullanicinin 8080 ve 8098 sunucularina ya da
  veritabanlarina dokunulmasi.

## 3. Kisitlar

- Kati kurallar (pazarlik konusu degil): haritalar Tiled `.tmj`; carpisma
  Tiled'daki ayri `collision` katmaninda; istemci sekil cizmez, her sey PNG +
  `drawImage`; spawn yerlesimi kodda tutulursa belirgin isaretci blogunda.
  `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz.
- Istemcide derleyici yok (duz ES modulleri); sunucunun tek bagimliligi `ws`;
  yeni paket eklenmez. Cizimler disaridan alinmaz: depo HERKESE ACIK, her
  piksel bizim ureteclerimizden cikar (lisans derdi yok).
- Oyuncunun gordugu her yazi duzgun Turkce.
- `npm test` kendi sunucusunu ve veritabanini kurar (port 8099).
- Deneme sunucusu ayri port ve ayri veritabani (8096,
  `data/db/dunya-deneme.sqlite`, launch.json "dunya-deneme"; 8095 dolu); 8080 ve
  8098'e ve onlarin veritabanina dokunulmaz.
- Gelistirme AYRI bir git calisma agacinda (worktree) yapilir; kullanicinin
  ana klasoru `main`'de kalir. Neden: 8080 ve 8098 o klasorden calisiyor ve
  sunucu `client/` ile `assets/`'i her istekte diskten okuyor - ayni klasorde
  dal degistirmek yarim isi canli oyunculara gonderirdi ("hepsi birlikte"
  kararina aykiri). Deneme sunucusu (8096) calisma agacindan calisir.
- Karo 16 px (constants.js:12); hareket 62 px/s, kosu x1.45, carpisma kutusu
  10x6, istemci tahmini carpisma izgarasina karsi (movement.js) - bunlar
  degismez.
- Mevcut sayfa duzeni korunur: butun karakter/canavar sayfalari 4 sutun
  (kare) x 4 satir (asagi, sol, sag, yukari); hucre olcusu PNG'den okunur
  (genislik/4). Yeni cizimler bu duzene uyar; kod hucre olcusu varsaymaz.

## 4. Yaklasimlar (secilenler ve neden)

Harita nasil yapilir (kullanici secti: Yol 1)
- Yol 1 - SECILDI: tek seferlik arac bir yerlesim tarifinden `.tmj`
  uretir; sonra asil kaynak dosyadir, kullanici Tiled'da surdurur. Onayli
  taslaga en hizli ve tutarli yol. Bedel: Tiled'da duzenleme basladiktan sonra
  araci `--force` ile yeniden calistirmak o duzenlemeleri siler; bu yuzden
  arac `--force` olmadan asla yazmaz ve "Tiled'a devir" (10. bolum) sonrasi
  degisiklikler yalniz Tiled'da yapilir.
- Yol 2 - elendi: her seyi Tiled'da elle boyamak; en cok kontrol ama cok
  yavas, emek kullanicinin.
- Haritayi calisma aninda kodla uretmek - YASAK (kati kural 1).

Teslim (kullanici secti: A) - tek dal, hepsi birlikte main'e; her alt
parca deneme sunucusunda gosterilir. Parca parca (B) elendi: yeni dunyada
eski karakter, sari kutu gibi ara hallere gecici kod gerektirirdi.

Cizimler nasil uretilir (benim kararim) - taslaktaki gibi `tools/` altinda
PNG yazan ureticiler (piksel tarifleri, palet, gurultu, dithering). Hazir
paket almak elendi: tarz tutmaz, lisans riski (depo acik).

Bina ve susler nasil yerlestirilir (benim kararim) - Tiled'in "resim
koleksiyonu" (image collection) karo setinde her cizim bir karo; haritada
NESNE katmanina karo-nesnesi olarak konur. Kullanici Tiled'da cizimi gorerek
surukler. Elenenler: susleri karo katmanina koymak (16 px izgaraya hapsolur,
y'ye gore siralanamaz, "kutu kutu" gorunum geri gelir); yerlerini koda
yazmak (kati kurallara aykiri, kullanici Tiled'da tasiyamaz).

Zemin nasil boyanir (benim kararim) - her arazi turu AYRI bir karo
katmani (alttan uste: cim, acik cim, yol, kum, sig su, derin su), her
katmanin kendi tek renkli kose-Wang fircasi: "bu katmanda bu tur var / yok".
Gecis karolari saydam; alttaki katman gorunur. Taslaktaki ust uste bindirme
birebir budur. Elenen: tek katmanda cok renkli tek Wang seti - her ikili
gecis icin ayri karo gerektirir (kombinasyon patlar) ve taslaktaki katmanli
gorunumu veremez.

Canli dunya nereden beslenir (benim kararim) - zeminden ve nesnelerden
TURETILIR (su karolari -> dalgacik yerleri, cicek nesneleri -> kelebek,
saz -> yusufcuk, agac -> yaprak, karahindiba -> tohum); turetilemeyenler
(ordek yolu, dere akis cizgisi, kus alani, baca) Tiled'da `canli` nesne
katmaninda isaretlenir. Boylece kullanici bir golu Tiled'da tasidiginda
canlilar da tasinir; istemci kodunda koordinat yok.

## 5. Alt parcalar ve sira

Hepsi `gorsel-3-dunya` dalinda; her biri bitince deneme sunucusunda
kullaniciya gosterilir (ekran goruntusu + kisa aciklama); main'e hepsi
birlikte gecer.

1. Zemin takimi ve cizim altyapisi - yeni zemin karo seti + Wang tanimlari,
   resim koleksiyonu nesne seti, istemcinin bunlari cizebilmesi (bkz. 6).
2. Yeni Meadowbrook, ic mekanlar ve kapatmalar - bina, sus, toplanabilir
   (agac/cali/ot) ve istasyon cizimleri, uretec, 10 ic mekan, kapanan
   ozellikler, testler (bkz. 7-8).
3. Canli dunya - su/kus/ordek/kelebek... ve yuruyus efektleri (bkz. 9).
4. Karakterler - (a) yedek + mevcut 23 katmanin yeni cizimi, (b) bugun
   karakter ustunde hic gorunmeyen 33 esyanin goruntusu (bkz. 11).
5. Canavarlar - kasabada yasayanlar (bkz. 12).
6. Kurulabilirler, ekinler, hava ve yangin efektleri (bkz. 12.2).
7. E rozeti ve etkilesim cilasi (bkz. 13).

Sira mantigi: 1 olmadan hicbir sey cizilemez; 2 ilk "vay" anini verir ve
3'un yer aldigi sahneyi kurar; 4-6 dunyanin olcegine gore cizilir (karakter
dunyaya bakilarak oranlanir); 7 en kucuk ve en son.

Kullanici kararlari (2026-12-04, tasarim sorulari): kiralik binalara konan
esyalar ve hava/yangin efektleri BU parcada yeniden cizilir ("tum cizimler
degisecek"); karakter ustunde gorunmeyen esyalar BU parcada cizilir;
Tiled'a devir 3. parca main'e gectikten SONRA (10. bolum).

## 6. Alt parca 1: zemin takimi ve cizim altyapisi

### 6.1 Zemin karo seti (`assets/tilesets/meadow_zemin.png` + `.tsj`)

Taslaktaki `arazi.mjs` takimlari, temiz bir ureticiyle (`tools/gen-meadow-zemin.js`
- ad onerisi) tek PNG'ye dizilir. Duzen onerisi: 16 sutun; bir satir = bir
takim + bir cesit; sutun = kose bitleri (TL=1, TR=2, BL=4, BR=8), sutun 0
bos. Boylece yerel id = satir*16 + bit; okumasi ve test etmesi kolay.

| Katman / takim | Icerik |
|---|---|
| cim | dolu cim, 4 cesit (agirlik ~45/25/15/15) |
| acik cim | 15 bit x 3 cesit + 4 dolu cesit (taslak `ACIK_RENK`, uz1/uz2 dither) |
| yol | 15 x 3 |
| kum | 15 x 3 |
| sig su | 15 x 3 x 3 kare (geri cekilmis / yukselen / tepe: kopuk kuma tirmanir) |
| derin su | 15 x 3 (uz1/uz2 dither) |

- Her karonun Tiled `type`'i (sinif) arazi adidir: `cim`, `acik`, `yol`, `kum`,
  `su`, `derin`. Oyun karo adini bundan okur (bkz. 6.4).
- Wang tanimlari: `.tsj` icinde arazi turu basina BIR kose tipi Wang seti
  (tek renk). Tiled ayni kose desenine sahip 3 cesitten rastgele secer -
  cesitlilik kendiliginden gelir. Cim katmani duz karo, Tiled'in rastgele
  kip/olasilik ozelligiyle 4 cesitten boyanir.
- Bit 15 (tam dolu) karolar HER takimda kesin dolu (taslak dersi).
- Kiyi dalgasi: sig su karolarinin `animation`'i 6 adim
  [k0,k0,k1,k2,k2,k1] x 340 ms; cesit c'nin dizisi 2c adim kaydirilmis
  baslar (yan yana karolar ayni anda kabarmaz). Tam dolu su karosu
  ANIMASYONSUZ (ustundeki derin su katmaniyla cakismasin diye).
- Karo icine dalga deseni YOK; yuzey hareketi 9. bolumdeki dalgaciklarla.

### 6.2 Carpisma ve isik karo seti (`assets/tilesets/meadow_engel.tsj`)

Carpisma katmani yine Tiled'da ayri `collision` katmani. Bu katman icin
kucuk, oyunda hic cizilmeyen bir set: Tiled'da yari saydam renkli kareler.
Karolar adlarini `type`'tan alir ve isik/golge davranisini tasir:
- `duvar` - yurunmez, isigi keser (bina govdesi).
- `govde` - yurunmez; golge izi `data/tile_shadows.json`'daki kucuk
  yuvarlak cizim (agac govdesi, kuyu).
- `su` - yurunmez, isik gecer.
- `alcak` - yurunmez, isik gecer (cit, kaya, fici, bank, tezgah, fener diregi: kendi isigini kesmesin).
Bugunku "kati ve adi su/buz degilse opak" kurali bu adlarla calisir.

### 6.3 Nesne seti (`assets/tilesets/meadow_nesne.tsj`, resim koleksiyonu)

- Her bina/sus cizimi bir karo: `image` = `assets/sprites/dunya/<ad>.png`
  (kareler yatay serit, taslaktaki gibi); Tiled'da ilk kare gorunsun diye
  karonun alt dikdortgeni (x, y, width, height = bir kare) yazilir.
- Karo ozellikleri (Tiled'da duzenlenebilir, kod varsaymaz):
  `kare` (kare sayisi), `sallan` (ruzgar: kare 0/1/2), `canli` (cicek, saz,
  agac, karahindiba, nilufer... 9. bolumun ipuclari), `derinlik` (siralama
  icin taban payi, px), `soluk` (oyuncuyu ortunce yari saydam), `egilir`
  (yuruyen yanindan gecince egilir), `uzunOt` (bacak gizler + kirinti),
  `isik` (fener turu; isik noktasi nesneden turetilir) ve `isikY`.
- Haritada `nesneler` adli nesne katmanina karo-nesnesi olarak konur.
  Tiled karo-nesnesinin kokeni sol-alt; oyunun koku alt-orta
  (ayak x = obj.x + w/2, ayak y = obj.y).
- Gece yuzeyi: uretec her bina ve agac icin `<ad>.yuzey.png` yazar (cati
  kirmizi/ust, pencereler ve fener camlari beyaz/kendinden isikli).
  Pencereler gece kendiliginden yanar.

### 6.4 Istemci ve paylasilan kod degisiklikleri

- `shared/tiledMap.js`: karo-nesnelerinin `gid`'ini (ve ayna bitlerini)
  korur; karo adlarini karo setindeki `type`'tan okur. Eski
  `crocus_terrain` icin `TILE_NAMES` sirasi geri donus olarak kalir (kapali
  haritalar hala o seti kullaniyor). Isik opakligi butun setlerde adla
  calisir (bugun yalniz `tilesets[0]`).
- `client/js/render/tilemap.js`: resim koleksiyonu setlerini (karo basina
  resim + alt dikdortgen) yukler; yuklenemeyen tek resim butun haritayi
  dusurmez (uyari + atla).
- Animasyonlu karo hatalari duzeltilir (bugun gizli, yeni su katmaninda
  gorunur olur): (a) saydam bir kare, alttaki pisirilmis 0. kareyi
  gostermemeli; (b) alt katmandaki animasyon ust katmanin ustune
  cizilmemeli. Cozum onerisi: animasyonlu hucreler parca onbellegine
  pisirilmez; her karede o hucrenin TAM katman yigini cizilir.
- `nesneler` katmanindaki nesneler, karakterlerle ayni ayak-y siralamasina
  girer (anahtar = ayak y - derinlik). Kare secimi: `sallan` icin taslaktaki
  ruzgar islevi; `kare` > 1 ve sallanmayanlar icin zamanla.
- Gorunurluk kirpmasi cizim kutusuyla yapilir (bugun yalniz ayak noktasi
  + 64 px: uzun bina ve agaclar kenarda kaybolur). Ayni duzeltme
  varliklara (agac kaynaklari) da uygulanir.
- Gece isigi entegrasyonu: yeni siralanan susler `_spriteBoxOf` /
  `_spriteFileOf`'a eklenir, yoksa zemin gibi aydinlatilir; `isik`
  ozellikli nesneler harita isik noktasi uretir (kullanici feneri Tiled'da
  tasiyinca isik da tasinir; ayri `lights` noktasi esitlemek gerekmez).
  Var olan `lights` katmani da calismaya devam eder.
- `soluk` nesneler (binalar, buyuk agaclar) yerel oyuncunun cizim kutusunu
  ortup oyuncu arkasindayken yari saydam cizilir (globalAlpha).
- Harita paneli/minimap renkleri (panels.js) karo `type`'indan.

## 7. Alt parca 2a: yeni Meadowbrook

### 7.1 Olcu ve yerlesim (uretecin tarifi; kullanici sonra Tiled'da degistirir)

64x48 karo (1024x768 px). Varsayilan yakinlastirma 3'te 1920x1080 ekranda
gorus ~640x360 px: kasaba yaklasik 1.6 x 2.1 ekran - her kosesi
suslenebilecek kadar kucuk. Yerlesim onerisi (kesin degil, uretec tarifi):

```
+----------------------------------------------------------------+
| orman kusagi (kesilebilir agaclar, cali, ot, kovan)     dere   |
|        Kale (kuzey, en buyuk)                         | |      |
|  Tohumcu     +---- meydan ----+      Han             | |      |
|              | tezgah  tezgah |                      |~|      |
|  Bakkal      |  kuyu  tabela  |      Demirci   ===kopru===    |
|              | tezgah  tezgah |                     (golet)    |
|  Bati Dk.    +----------------+      Asevi          ordekler   |
|        Kasap          Guney Atolyesi      Dogu Dk.             |
|  cicekli bahceler, citler        agil: domuz + koyun           |
|  guney cayiri (balcik, karga)   kovanlar   kapali yol tabelasi |
+----------------------------------------------------------------+
```

- Baslangic noktasi kuyunun yaninda (bugun de oyle).
- Eski kapilarin yerinde yollar harita kenarina gider ve "Yol kapalı"
  tabelasi + devrik kutukle biter (gecit yok; sadece sus).
- Butun binalar, tezgahlar ve kiralik binalar bugunku ADLARI ve
  kimlikleriyle: kapi zonlari `door_<bina>` (to/toEntry/mode/label aynen),
  donus girisleri `from_indoor_<bina>`; tezgahlar `pazar_01..04`, kiralik
  binalar `kiralik_bati/dogu/guney` (sahiplik ada bagli - ad DEGISMEZ).
- Kapi zonu binanin cizimdeki kapisinin onune oturur: bina karosunun `kapiX`
  / `kapiY` ozelligi (cizim icinde kapi esigi) uretece ve teste kaynaktir.

### 7.2 Spawnlar haritada, gorunur

- Yeni haritada butun spawnlar `spawns` katmaninda, KARO-NESNESI olarak:
  kullanici Tiled'da agaci, koyunu, kuyuyu, kovani resmiyle gorur. Nesnenin
  `kind`'i nesne ozelliginden ya da karonun `kind` ozelliginden okunur
  (paylasilan ayristirici karo setinin ozelliklerini cozer; sunucu da).
- `EXTRA_SPAWNS.meadowbrook` bosaltilir (isaretci blok kalir); kodda
  Meadowbrook koordinati kalmaz. `EXTRA_SPAWNS` harita disina dusen nokta
  icin uyari verir (bugun sinir denetimi yok; eski 128x128 koordinatlari
  yeni haritada duvar icine dusurdu).
- Kalanlar: kesilebilir mese/hus/cam (orman kusagi), cilek calisi, lif
  otu, sifali ot, yabani kovan, tezgah (workbench), kuyu, tabela, domuz,
  koyun (yunun tek kaynagi - agilda), balcik ve karga (guney cayiri).
- Kaldirilanlar (kapanan ozellikler, 8. bolum): maden ve komur, balik yerleri,
  araba duraklari, gece golgesi ve diken puskurten (orman/kir canavarlari).

### 7.3 Sus agaci ile kesilebilir agac

- Kasabanin icindeki agaclar (pembe cicekli, sogut, bahce meseleri) SUS
  nesnesi: kesilmez, sallanir. Orman kusagindaki agaclar KAYNAK varligi:
  kesilir, kutuk kalir, geri buyur.
- Kaynak agaclari ayni tarzda cizilir (kutuk hali dahil) ve sallanabilir:
  `resource_nodes.json`'da `kare` / `sallan` alanlari; istemci ayni ruzgar
  islevini kullanir. Taban kutusu (carpisma 10x8) ve golge cizimleri
  korunur ya da yeni cizime gore guncellenir.

### 7.4 Cizim listesi (bu alt parcada uretilir)

- 10 bina: Kale, Demirci, Bakkal, Asevi, Han, Tohumcu, Kasap, Bati Dukkani,
  Dogu Dukkani, Guney Atolyesi; her biri tek PNG (+ `.yuzey.png`), kendi
  karakteriyle (Demirci'de ors tabelasi ve baca dumani, Han'da asili tabela,
  Tohumcu'da cicek saksilari...).
- Taslak katalogundaki butun susler (agaclar, kaya, cakil, cit, fener,
  kuyu cizimi, posta kutusu, fici, odun, camasir ipi, saksi, bank, tabela,
  uzun ot, cicekler, saz, nilufer, basamak tasi, kopru, kutuk...).
- Kaynak ve istasyon cizimleri: kasabada ve ic mekanlarda kullanilan
  butun dugum (dolu/bos) ve istasyon cizimleri, 4 yonlu tezgah, kiralik
  tabelasi; maskeleriyle. Dosya adlari `data/`daki adlarla AYNI kalir
  (veri degismez; eski cizimler git gecmisinde).
  Kapali ozelliklere ait cizimler (maden, balik yeri, isiltili mantar,
  araba duragi) dokunulmadan kalir.
- `gen-placeholder-assets.js` artik yeni ureticilerin sahiplendigi dosyalari
  `--force` ile bile ezmez (liste ya da isaret dosyasiyla).

## 8. Alt parca 2b: ic mekanlar, kapatmalar, kayitli karakterler

### 8.1 Ic mekanlar

- 10 `indoor_*.tmj` yeni tarzda yeniden uretilir: yeni ic mekan zemin seti
  (ahsap ve tas zemin, hali, duvar yuzu + ust kenar; gerekiyorsa ayni Wang
  yaklasimi) ve esya nesneleri (tezgah, raf, fici, ocak, yatak, masa...).
- Olculer, `exit_door`, girisler, NPC ve istasyon spawnlari, ic plot
  dikdortgenleri (kiralik binalar) ADLARIYLA aynen korunur; uretec bunlari
  mevcut dosyadan okur, sadece gorsel katmanlari yeniden kurar.
- Var olan dosyalarin ustune yazmak `--force` ister; bu parcanin planinda
  acikca `--force` ile calistirilir.

### 8.2 Kapatma: `scenes.json`'da `kapali: true`

- homestead, darkwood, stonepass, mirefen girdileri silinmez; `kapali: true`
  alir. Sunucu kapali sahneyi yuklemez; dogrulayicilar (portal, hava,
  dunya haritasi, seyahat hatti) kapali sahneye bakan girdileri uyarisiz
  atlar. Yeniden acmak = bayragi silmek + gecidi Tiled'da geri koymak.
- Neden yuklemeyip birakmak degil: yuklu kalan homestead'de vergi/bakim
  isler ve parseller sahipsiz dusup salinir (upkeep.js:95-110). Yuklenmeyince
  her sey donar. Kapali kaldigi sure boyunca kira/bakim saatleri de
  durur: acilista `rentPaidUntil` kapali gecen sure kadar ileri alinir, yoksa
  acildigi an butun sahipli parseller birden sahipsiz duser (upkeep zamani
  simdiki saatle karsilastiriyor).
- Yeni Meadowbrook'ta kapali sahnelere gecit yok; araba duraklari yok
  (tek haritada seyahat anlamsiz). Kale'deki tapu memuru arazi islemlerinde
  "Arazi bölgesi şimdilik kapalı." der; kiralik binalar (kasabada) calisir.
- Dunya haritasi paneli yalniz Meadowbrook ve ic mekanlari gosterir.

### 8.3 Kayitli karakterler

- Eski 128x128 Meadowbrook konumlari ve kapali sahnelerdeki kayitlar yeni
  haritada duvar icine duser (`findFreeSpot` yalniz 96 px arar).
- Tek seferlik gecis: `npm run admin` aracina "konumlari sifirla" komutu -
  Meadowbrook ve kapali sahnelerdeki herkesi Meadowbrook baslangic
  noktasina tasir, Meadowbrook `map_explored` kayitlarini siler. Birlestirme
  gununde (sunucu kapaliyken - aracin kurali) calistirilir.
- Kalici emniyet agi: giriste konum harita disinda ya da yurunemez bir
  yerdeyse karakter baslangic noktasina konur.

## 9. Alt parca 3: canli dunya ve yuruyus efektleri (sadece istemci)

Sunucuya hicbir sey eklenmez; her istemci kendi canlilarini kendi gorur
(oyuncular arasinda esitlenmez - suslerdir). Hepsi PNG cizim, taslaktaki
davranislarla:

| Oge | Nereden beslenir | Davranis (taslak) |
|---|---|---|
| Kiyi dalgasi | sig su karo animasyonu | 6.1 |
| Dalgaciklar | gorunen sig/derin su karolari | rastgele yerde dogar, 5 kare, kayar |
| Isiltilar | su karolari | kisa yildiz kirpmasi |
| Dere akintisi | `canli` katmani: `dere` cizgisi (polyline) | cizgi boyunca akan seritler |
| Ordek ailesi | `canli`: `ordek_yolu` elips | anne + 2 yavru, dumen suyu |
| Balik golgesi | `canli`: `balik` elips | su altinda yavas tur |
| Kurbaga | `nilufer` nesneleri | otur / sis / atla, inince dalgacik |
| Yusufcuk | `saz` nesneleri | asili titrer, sazdan saza atilir |
| Serce | `canli`: `kus_alani` dikdortgen | gagalar, sekerek gezer, yaklasanin tersine havalanir, golgesi kayar, uzaga konar |
| Kelebek | cicek nesneleri | cicek ustunde dolanir |
| Karahindiba tohumu | `karahindiba` nesneleri | ruzgarla suzulur |
| Dusen yaprak | agac nesneleri + kaynak agaclari | tactan duser |
| Bulut golgesi | sahne geneli | yavasca kayar, dithered |
| Baca dumani | bina karosunun `bacaX/bacaY` ozelligi | yukselip dagilir |
| Ates bocegi | gece, cimli/sulak alan | yalniz gecenin karanliginda, isik gibi |
| Pencere isigi | bina `.yuzey.png` beyaz alanlari | gece kendiliginden isikli |

- Dogum KARE HIZINDAN BAGIMSIZ (taslaktaki `zamanla`: gecen sure kadar
  telafi, en fazla 2 sn).
- Yalniz gorunen alan + pay icin uretilir; her turun ust siniri var.
- Gece perdesiyle iliski: canlilar perdenin altinda (kararir); ates bocegi
  ve pencere/fener parlakligi isik sistemine katilir.

Yuruyus efektleri - her yuruyen icin (yerel oyuncu, uzak oyuncu, NPC):
- Zemin turu: ayagin bulundugu karonun, ayagin dustugu ceyrekteki kose
  biti (Wang verisinden) -> `yol` toz, `kum` ayak izi (yone gore iki
  cizim, ~8 sn silinir), su/derin hic.
- `egilir` nesneleri yuruyenin tersine egilir (~0.45 sn).
- `uzunOt` nesneleri siralamada karakterin onune gecer (bacak gizlenir),
  icinden gecerken ot kirintisi sacilir; oyuncu otta biraz yavaslamaz
  (hiz sunucuda; yalniz gorsel).
- Serceler yaklasan yuruyenden kacar.

## 10. Tiled'a devir (kullanici "sonra Tiled ile ben devam ederim")

- Zamani (kullanici onayladi): 3. parca main'e gectikten SONRA. O zamana
  kadar haritalarin kaynagi uretectir; plan boyunca gerektikce `--force`
  ile yeniden uretilir (3. alt parcanin `canli` katmani, gosterim sonrasi
  duzeltmeler dahil). Kullanici bu arada haritalari Tiled'da kaydetmez.
  Devirden sonra uretec haritalara bir daha yazmaz: birlestirme gununde
  haritalara `devredildi: true` ozelligi yazilir; yeni uretec de (eskiler
  gibi, asagida) bu ozelligi gorurse `--force` ile bile reddeder.

- Harita katmanlari (alttan uste): `cim`, `acik_cim`, `yol`, `kum`, `su`,
  `derin` (karo, her birine kendi arazi fircasi), `nesneler` (bina + sus),
  `spawns` (karo-nesnesi), `canli` (ordek yolu, dere, kus alani, balik),
  `zones`, `stalls`, `buildings`, `lights`, `collision_elle`,
  `collision_oto`.
- Carpisma iki katman: `collision_elle` kullanicinin boyadigi;
  `collision_oto` aracin nesne tabanlarindan ve su katmanlarindan
  hesapladigi. Ikisi de `collision=true` ozellikli; sunucu birlesimini
  alir. `npm run harita:carpisma` (ad onerisi) yalniz `collision_oto`'yu
  yeniden yazar - kullanici Tiled'da bina tasidiktan sonra calistirir;
  `collision_elle`'ye hic dokunmaz.
- Her nesne karosunda `taban` (carpisma ayak izi; ayak noktasina gore PIKSEL, `"dx,dy,w,h"`) ozelligi:
  arac ve test buradan okur.
- Test emniyeti: kapi zonu bina kapisinda mi, her kati nesnenin altinda
  carpisma var mi, baslangic noktasi yurunebilir mi, kapali sahneye gecit
  var mi - Tiled'daki bir hatayi `npm test` yakalar ve Turkce soyler.
- Eski ureticiler (`gen-map`, `gen-biomes`, `gen-indoor-scenes`,
  `gen-plots`, `gen-market`, `gen-rentals`, `gen-lights`) haritanin
  `uretec: meadow-v2` ozelligini gorurse `--force` ile bile yazmayi
  reddeder.
- `docs/CONTENT.md` yeni bir "Meadowbrook'u Tiled'da duzenlemek"
  bolumu alir: katmanlar, fircalar, nesne koyma, carpisma araci, kapilar.

## 11. Alt parca 4: karakterler

- Yedek: `assets/sprites/characters/` icindeki 23 PNG + `_LAYOUT.txt`,
  `assets/eski/karakter-v1/`'e kopyalanir (oyun oradan yuklemez).
- Kurallar (1. parca 11. bolum): figur ~16 en x ~20 boy, 32x32 hucre,
  hucrenin alt-ortasi; KAFA 14 px. Dururken bacaklar ACIK; yururken
  kapanip acilir, govde adimda 1 px seker; DURAN karakter kipirdamaz;
  disari tasan ayak pikseli yok. Sayfa duzeni aynen: satirlar asagi / sol /
  sag / yukari, sutunlar idle / adim A / idle / adim B (150 ms).
- Taslaktaki onden karakter tarzin kaynagi; yan ve arka gorunusler yeni.
- Yeniden cizilecek 23 katman: 9 ten, 3 sac, 3 gomlek, 2 pantolon, 1 cizme,
  5 elde tutulan (balta, kazma, capa, kilic, mesale). Silah kabzasi EL
  pikselinde, kilic kafaya carpmasin diye capraz; katman sirasi
  (paperdoll.js) korunur. NPC'ler ayni katmanlari kullanir.
- Golge: taslaktaki dithered yumusak elips (bugunku blob golgenin yerine).

### 11.1 Bugun gorunmeyen esyalar (kullanici: "evet", bu parcada)

`data/items.json`'da kusanilan ama `paperdoll` alani bos 34 esya var; 33'u
karakter ustunde gorunur hale gelir (yuzuk bu olcekte gorunmez - bilerek
disarida, benim kararim):

| Yuva | Esyalar |
|---|---|
| bas | keten sapka, deri kep, bakir/demir/celik migfer |
| govde | deri yelek, bakir/demir/celik zirh |
| eller | deri eldiven, bakir/demir/celik eldiven |
| bacak | bakir/demir/celik dizlik |
| ayak | bakir/demir/celik cizme |
| sirt | kucuk kese, deri sirt cantasi |
| sol el | tahta/demir kalkan, kova, tahta/demir ok (sirtta sadak) |
| sag el | olta, bakir bicak, tas cekic, yay, cirak asasi, hus asa |
| boyun | sifali ot muskasi (1-2 px kolye) |

- Ayni kalip ve agirlik sinifinin uc kademesi (bakir/demir/celik) ayni
  bicim, farkli metal paleti (oyuncu kademeyi uzaktan secebilsin).
- Bas esyasi saci ortuyorsa sac katmani yerine gecer (bugunku "head-or-hair"
  sirasi); sapkalar sacin ustune oturur.
- Her esya 4 yon x 4 kare, ayni 32x32 duzen; `items.json`'a `paperdoll`
  adlari yazilir. Kalkan tutamagi ve sap EL pikselinde (1. parca kurali).
- Sirt katmani (`back`) yukari bakarken onde, asagi bakarken govdenin
  arkasinda gorunur; katman sirasi kurali paperdoll.js'te gerekiyorsa
  yone gore genisletilir.

## 12. Alt parca 5: canavarlar

- Yeni kasabada yasayanlar: domuz, koyun, balcik, karga - her biri sayfa
  + `_dead`, 4x4 duzen, hucre olcusu yeni cizime gore (PNG'den okunur).
- Kapali haritalarin canavarlari (yaban domuzu, diken puskurten, gece
  golgesi) o haritalarla birlikte cizilir; dosyalari dokunulmadan kalir.

### 12.2 Alt parca 6: kurulabilirler, ekinler, hava ve yangin (kullanici: "evet")

- Kiralik binalarin icine oyuncunun koyabildikleri: sandik, cit, kapi
  (kapali/acik), mesale diregi, tarla (kuru/islak), havuc/patates/bugday
  ekin seritleri; hepsinin `_ruined` hali; maskeleriyle. Ayni dosya adlari.
- Istasyonlarin kurulabilir halleri (tezgah, kamp atesi, kazan, dokuma
  tezgahi, ors, ocak) zaten istasyon cizimiyle ayni dosyalar (7.4).
- Hava: `weather.png` (yagmur, sis, simsek) yeni tarzda.
- Yangin: `wildfire_a/b` yeniden cizilir; bugun ekranda HIC gorunmuyor
  (renderer.js:1086 yolu ve manifest eksik) - bu hata da duzeltilir.
- Yerdeki esyalar ikon kullanir (1. parca); canavar cesetleri 12'de.

## 13. Alt parca 7: E rozeti ve etkilesim cilasi

- Sari halka (`drawTargetRing`) kalkar. Hedef secildiginde (bugunku kurallar:
  36 px icindeki en yakin etkilesilebilir, ya da 26 px icindeki kapi)
  hedefin cizim tepesinin ustunde "E" rozeti (piksel tus PNG'si, 2-3 karelik
  belirme) ve altinda kisa ad. Kapilar da rozet alir (bugun hic vurgu yok).
- Menzil disinda rozet yok ("HEP degil, sadece belli yakinliktayken").
- NPC, yakindaki yerel oyuncuya doner (istemci tarafinda gorsel).
- Ust bant `#target-info`: rozetle ayni bilgiyi tekrar ediyorsa kalkar;
  ek bilgi (alet gerekir vb.) tasiyorsa kalir - kurucunun karari.

## 14. Dogrulama

- `npm test` yesil. Haritaya bagli testler yeni haritaya gore yeniden
  yazilir; kapali ozelliklerin testleri "sahne kapali, ulasilamaz" diye
  dogrular (silinmez; sahne acilinca eski hallerine donerler).
- Yeni testler: zemin setinde her takimin 15 kombinasyonu ve 3 cesidi var;
  bit 15 tam dolu; su animasyonu gecerli kare id'leri; nesne setindeki her
  karonun resmi var ve `kare` ile genisligi uyumlu; 10. bolumun harita
  emniyetleri; `EXTRA_SPAWNS` sinir denetimi; konum emniyet agi.
- Her alt parca sonunda deneme sunucusunda (8096) gozle bakis + ekran
  goruntuleri kullaniciya; gizli panelde kare hizi dusuk oldugundan taslaktaki
  test yolu (zamani elle ilerleten kanca, tuvalden kirpip kaydetme) gerekirse
  oyunun hata ayiklama kipine benzer bicimde eklenir.

## 15. Taslak dersleri (kurucu bunlari tekrar ogrenmesin)

- Su: karo icine dalga deseni koyma; hareket = kiyi animasyonu (cesit
  basina faz) + rastgele yerde dalgacik cizimi.
- Wang gurultusu: ortak terim (`guc`) + cesit terimi (`zguc`) ayri; cesit
  gurultusu fazla guclu olursa yarim karo tamamen kum olur; su takiminda
  kucuk adalar temizlenir (`ada`).
- Binanin onundeki esyaya (saksi) ayri siralama derinligi ver.
- Parcacik dogumu kare hizindan bagimsiz.
- Sogut sacaklari tac genisliginde kalmali ("agactan tasiyor" sikayeti).
- Ayak izi kumun beneklerine karismasin: koyu cukur + acik dudak, yone
  gore iki cizim; toz yol renginden belirgin acik.

## 16. Kurucuya kalanlar

- Kesin yerlesim (7.1 bir oneri), karo setlerinin PNG duzeni, kare
  sureleri, canli ust sinirlari, rozet cizimi, ic mekan zemin seti
  ayrintilari, arac/komut adlari.
- Animasyonlu karo duzeltmesinin tam yontemi (6.4'teki oneri disinda bir
  yol daha iyiyse).
- Kaynak agaclarinin sallanmasi icin veri alanlarinin adlari.
