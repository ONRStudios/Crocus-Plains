# Yol Haritasi 2 — Cilalama Dalgasi (BLOK O — U)

Bu dosya 2026-09-04'te kullanicinin verdigi 18 maddelik listenin bloklara
ayrilmis halidir. Master prompt'taki BLOK A—N **sistemleri kurdu**; bu dalga
onlari **duzeltir ve cilalar**. Yeni sistem eklemez (tek istisna: BLOK U sohbet).

Calisma kurali degismedi: **her blok kendi dalinda**, dal bir onceki blogun
dalindan turer, `main`'e dogrudan commit yok, merge'u kullanici ister.
Su anki taban: `isik-statik-harita-ve-hava` (17 commit, main'e merge edilmemis).

Isaretler:
- `[?]` = kullanicidan karar bekliyor, o madde baslamadan sorulacak
- `[✓bulgu]` = sebebi kodda dogrulandi, asagida yaziyor

---

## Oncelik sirasi ve dal zinciri

| Blok | Ad | Madde | Durum |
|---|---|---|---|
| **O** | Envanter & Ekipman dogrulugu | 2 | ✅ **BITTI** — `blok-o-envanter-duzeltme` (f35f352) |
| **P** | Arayuz hatalari | 2 | ✅ **BITTI** — `blok-p-arayuz-hatalari` (37e3811) |
| **Q** | Esya kutusu & karsilastirma | 6 | ✅ **BITTI** — `blok-q-esya-kutusu` (8d71251) |
| **S** | Gorsel eksikler | 3 | ✅ **BITTI** — `blok-s-gorsel-eksikler` (dc71f31) |
| **R** | Ekonomi & deger dengesi | 2 | ✅ **BITTI** — `3159fbc` (komur) + `73d4307` (NPC fiyati) |
| **T** | Girdi & ag | 2 | ✅ **BITTI** — `fb2e417` |
| **U** | Sohbet kanallari | 1 | ✅ **BITTI** — `6e537e5` |

## ✅ DALGA KAPANDI — 18 maddenin 18'i bitti

**Hepsi `main`'e merge edildi** (2026-09-05, fast-forward, 31 commit).
Zincir tamamen duzdu: dokuz "dal" aslinda tek bir cizgi uzerindeki
etiketlerdi, o yuzden birlestirme commit'i bile gerekmedi.

Test durumu: **30 paket**, cevrimici dahil hepsi geciyor.

Dal zinciri (gerceklesen sira):
`blok-o-envanter-duzeltme` → `blok-p-arayuz-hatalari` →
`test-kendi-sunucusunu-kursun` → `blok-q-esya-kutusu` →
`blok-s-gorsel-eksikler` → `yonetim-araci` → (siradaki buradan turer)

Yol ustunde plana girmeyen iki is yapildi: **test altyapisi** (npm test artik
kendi sunucusunu ve veritabanini kuruyor) ve **yonetim araci**
(`npm run admin`). Ikisi de kullanicinin istegiyle geldi.

---

# BLOK O — Envanter & Ekipman Dogrulugu

**Dal:** `blok-o-envanter-duzeltme` (tabandan)
**Neden ilk:** ikisi de oyuncunun malina zarar veriyor.

### O1 — Yigin halindeki esyayi kusaninca gerisi siliniyor

**Belirti:** 5 mesale varken birini takiyorsun, kalan 4'u yok oluyor.

`[✓bulgu]` `server/game/inventory.js:276` `equipFromSlot()`:

```js
this.equip[def.equip] = { item: s.item, durability: s.durability, meta: s.meta };
this.slots[slot] = null;          // <-- YIGININ TAMAMINI SILIYOR
```

Slottan **bir tane** alinmasi gerekirken slotun kendisi bosaltiliyor. `qty`
hic okunmuyor. Kusanma bir "tasi" degil "cikar" islemi olmali.

**Yapilacak:** `s.qty > 1` ise slotta `qty - 1` kalsin; `qty === 1` ise slot
bosalsin. Onceki esya geri konurken (`prev`) yigina karismamali — yigin
doluysa `firstEmpty()` aranmali, yer yoksa kusanma reddedilmeli (esya
ucurmaktansa "yer yok" demek dogru).

**Dosya:** `server/game/inventory.js`
**Kabul:** `tests/inventory.test.mjs` — 5 mesaleden birini tak: cantada 4
kalmali, toplam sayi (canta + ekipman) 5 olmali. Ayni test dolu cantada
takas denemesini de olcsun.

### O2 — Takili mesalenin suresi envanterde islemiyor

**Belirti:** mesale takiliyken sure azalmiyor gorunuyor; cikarinca birden
dusmus geliyor.

`[✓bulgu]` Yanma sayaci sunucuda isliyor (`server/game/scene.js:540`
civari, `torch_burn_time` pasifi dahil) ama `server/game/inventory.js:363`
notu **dayanikliligin ag paketine TAM SAYI gittigini** soyluyor. Once
hangisinin sucu oldugu olculecek: sayac gercekten mi islemiyor, yoksa
istemciye mi yansimiyor.

**Yapilacak:** once olc (takili mesalenin `durability` degeri sunucuda
saniye saniye dusuyor mu), sonra kusurlu tarafi duzelt. Cikarinca dogru
degerin gelmesi, sayacin **islediginin** kaniti — yani buyuk ihtimalle
yansitma sorunu.

**Dosya:** `server/game/scene.js`, `server/game/inventory.js`,
`server/net/session.js`, `client/js/ui/panels.js`
**Kabul:** `tests/daylight.test.mjs` — takili mesalenin kalan suresi
istemciye giden pakette de azalmali; cikarip takmak degeri **zipla­tmamali**.

---

# BLOK P — Arayuz Hatalari

**Dal:** `blok-p-arayuz-hatalari`

### P1 — Insaat sekmesinde "kapat" calismiyor

Insa panelinin kapatma dugmesi tikaniyor. Diger panellerin kapatmasi
calistigina gore ya dinleyici baglanmamis ya da ustune baska bir katman
biniyor.
**Dosya:** `client/js/ui/panels.js`, `client/js/ui/common.js`, `client/css/style.css`

### P2 — Satis sonrasi kalan miktar guncellenmiyor

Dukkanda satis yaptiktan sonra ekrandaki adet ayni kaliyor; panel yeniden
acilinca duzeliyor. Yani sunucu dogru, **istemci listeyi tazelemiyor**.
**Dosya:** `client/js/ui/panels.js`, `server/game/shop.js` (paket kalan
miktari tasiyor mu, bakilacak)

**Kabul (ikisi icin):** panel davranisini olcen kucuk bir cevrimdisi test —
kapatma dugmesi paneli gercekten kaldiriyor mu, satis cevabi listeyi
yeniliyor mu.

---

# BLOK Q — Esya Kutusu (tooltip) & Karsilastirma

**Dal:** `blok-q-esya-kutusu`
**Not:** Alti maddenin hepsi ayni yerde bulusuyor — `client/js/ui/common.js`
icindeki ipucu kutusu (`47c7f08` ile gelmisti). Tek blok olmasinin sebebi bu.

### Q1 — Her item grimsi olsun, kalite sifati sadece ekipmanda

Mantar "legendary" olamaz. **Ekipman olmayan her sey notr gri** cerceve/isim
alsin. `equip` alani olan itemler ise kalitesine gore sifat alsin
(kaba / siradan / iyi / usta isi gibi) ve renk oradan gelsin.
Kalite sistemi zaten kurulu: `shared/quality.js`, `data/quality.json`,
`tests/quality.test.mjs`.
`[?]` Sifat isimleri ve kac kademe olacagi kullanicidan alinacak.

### Q2 — Kutuda kademe yazmasin

`tier` alani veride kalacak (ekonomi ona bakiyor) ama **oyuncuya
gosterilmeyecek**; kademe zaten hammaddeden anlasiliyor.
`[✓bulgu]` 74 itemin 74'unde `tier` var, yani sadece gosterim kapatilacak.

### Q3 — "Alet hammer guc 1" toparlansin

Su an ham alan adlari ekrana dokuluyor. Tek satir insan dili olacak:
alet turu + gucu tek ifadede.
**Kaynak:** `data/items.json` → `tool: { type, power, durability }`

### Q4 — Iscilik / stat satirlari toparlansin

"iscilik statlar, deger" ayri ayri dokuluyor. Gruplanacak: **ne ise yarar**
ustte, **sayilar** altta, **deger/agirlik** en altta ayri bir satirda.

### Q5 — Fark gosterimi ve karsilastirma kutusu

- Ekipman bir stati **+/-** degistiriyorsa kutuda yazacak.
- Takili bir esyanin yerine gececek bir esyanin ustune gelince **ikinci bir
  kutu** acilacak: takili olan.
- Fark **yesil** (iyilesiyor) / **kirmizi** (kotulesiyor) renklenecek.
- Pasif tavanlari gibi, **gizli kalmasi gereken hicbir sey sizmayacak**
  (bkz. pasif tavani karari).

### Q6 — Agirlik gosterimi

Kutuda **tek parcanin agirligi** yazacak; yigin ise **yiginin toplami** da.
`[✓bulgu]` `weight` alani 74 itemin hepsinde var, veri hazir.

**Dosya (Q1—Q6):** `client/js/ui/common.js`, `client/js/ui/panels.js`,
`client/css/style.css`, `shared/quality.js`, `server/net/session.js`
(karsilastirma icin takili esyanin statlari istemciye zaten gidiyor mu
kontrol edilecek)
**Kabul:** `tests/inventory.test.mjs` veya yeni `tests/tooltip.test.mjs` —
kutu metni uretimi cevrimdisi olculebilir; kademe **gorunmemeli**, gizli
alanlar pakette **olmamali**.

---

# BLOK R — Ekonomi & Deger Dengesi

**Dal:** `blok-r-ekonomi-dengesi`
**Not:** Bu blok cogunlukla `data/*.json` isi — kod cok az degisir.

### R1 — Komurun kendi kaynagi yok

`[✓bulgu]` `data/resource_nodes.json`: komur **sadece** `ore_copper` (%?) ve
`ore_iron` (%35) damarlarindan **yan urun** olarak dusuyor. Komur ureten
**hicbir tarif yok**. Ama komur uc tarifin girdisi: bakir kulce, demir
kulce, tugla. Yani bakir isleyebilmek icin once bakir kazmak gerekiyor —
dongu kendi kuyrugunu isiriyor.

`[?]` Iki yol var, kullanici secmeli:
- **A)** Kendi `ore_coal` damari (madencilik) — en basit, veri isi.
- **B)** Odun komuru: kutuktan komur ureten bir tarif/istasyon (komur
  ocagi) — daha zengin ama yeni istasyon demek.

### R2 — Deger tablosu bastan gozden gecirilecek

**Kullanicinin sorunu:** ham madde ile islenmis urun arasindaki iliski
tutmuyor.
`[✓bulgu]` Ornek: `stick` 1 akce, `fiber` 2 akce. `torch_simple` tarifi
**1 dal + 2 lif → 2 mesale**, mesale degeri **12**. Yani 5 akcelik girdi 24
akcelik cikti veriyor: yaklasik **5 kat**. Kullanicinin dedigi "cok karli
olmayacak" ile ortusmuyor.

**Kural once yazilacak, sonra sayilar:** islenmis urunun degeri girdilerin
toplamindan **bir miktar** fazla olmali (isciligin karsiligi), ama NPC zaten
degerin altinda aliyor (`shop.js:39` — T1 %60, T2 %45, T3 %34, T4 %25).
Yani gercek kar bu iki carpanin arasinda kaliyor.

`[?]` Kullanicidan alinacak tek sayi: **isleme primi ne kadar olsun?**
(ornegin girdi toplaminin %120—%140'i). Bu bir kere kararlastirilinca
74 itemin degeri bu kuraldan **turetilebilir** ve bir test kurali
kacaklari yakalar.

### R3 — Her urun bir NPC'ye satilabilsin

`[✓bulgu]` Aslinda **kapali degil**: `npc_merchant` dukkani `buysAnyTier`
tasiyor, yani her seyi aliyor. Acik `buys` listeleri 19 itemi kapsiyor
(uzman dukkanlar). Yani bu madde bir hata degil, **denge** maddesi — R2 ile
birlikte cozulecek: satis fiyati anlamli mi, uzman dukkan daha iyi mi
odiyor.

**Dosya:** `data/items.json`, `data/recipes.json`, `data/resource_nodes.json`,
`data/npcs.json`, `data/economy.json`
**Kabul:** `tests/economy.test.mjs` + `tests/shops.test.mjs` — hicbir tarif
zarar ettirmemeli, hicbir tarif **para basmamali** (girdileri satip cikti
almak kar getirmemeli — arbitraj kontrolu zaten var), her item en az bir
NPC'ye satilabilmeli.

---

# BLOK S — Gorsel Eksikler

**Dal:** `blok-s-gorsel-eksikler`

### S1 — Eksik esya ikonlari

`[✓bulgu]` Tarandi. `assets/sprites/items/items.png` **128x144**, 16x16
hucre, 8 sutun → kapasite **72** (indeks 0—71). Cizili olan **0—64**.
Bos hucreye bakan **tek item var:**

| icon | item | durum |
|---|---|---|
| 65 | `bucket` (Kova) | **hucre tamamen bos** — gorunmez ikon |

Hucre 66—71 de bos ve rezerve. `_LAYOUT.txt` 64'te bitiyor, guncellenecek.

**Yapilacak:** kova ikonu cizilecek, `_LAYOUT.txt` guncellenecek ve
**tarama testi** yazilacak: her itemin `icon` degeri hem sayfa icinde olmali
hem de o hucre **bos olmamali**. Boylece bir daha gorunmez ikon eklenemez.

**Dosya:** `assets/sprites/items/items.png`, `_LAYOUT.txt`,
`tools/gen-placeholder-assets.js`, yeni `tests/sprite-coverage.test.mjs`

### S2 — Sis ve karanlikta kenar opakligi (vinyet)

**Sis:** merkez yogunlugu iyi, **kenarlar %100 opak** olmali.
**Karanlik:** gece tam bastirdiginda ekran kenarlari **%100 karanlik**
olmali — isik kaynagi yoksa. Basit bir vinyet yeterli.
`[✓bulgu]` Ikisi de ayni yerde: `client/js/render/renderer.js` — sis
`:521-529`, isik/karanlik katmani `:189`. Cizim sirasi da orada yaziyor
(hava, isigin USTUNDE).
**Dikkat:** `shared/light.js` ile istemci cizimi ayrisirsa "isiktayim ama
karanliktayim" olur — renderer.js:368 bunu zaten uyariyor. Vinyet **sadece
cizim** olacak, oyun kuralina karismayacak.

### S3 — Yildirim dustugu yerde ates birakmali

Yildirimin kendisi ve parlamalar **iyi, dokunulmayacak**. Eksik olan:
dustugu yerde **10—15 sn ates spritesi + isik**. Agaclara dusme egilimi
artacak.
`[✓bulgu]` Sunucu tarafi `server/game/scene.js:367` (`weatherType().lightning`),
cizim tarafi `client/js/render/renderer.js:69` ("dusen yildirimlar, kisa
omurlu, **sadece cizim**"). Isik verecekse artik sadece cizim olamaz —
gecici bir isik kaynagi olarak `shared/light.js` uzerinden gecmeli.
`[?]` Ates oyuncuya hasar versin mi? (Simdilik **hayir** varsayiyorum —
sadece gorsel + isik.)

**Kabul:** `tests/daylight.test.mjs` — yildirim sonrasi o noktada gecici
isik kaynagi olusmali ve suresi dolunca **kaybolmali** (sizinti olmamali).

---

# BLOK T — Girdi & Ag

**Dal:** `blok-t-girdi-ve-ag`

### T1 — "E" ile saldiri kapatilacak

Saldiri **sadece Space**. `E` yalnizca etkilesim kalacak.
`[✓bulgu]` `client/js/input.js:150-151` zaten ayirmis
(`interact → KeyE`, `attack → Space`), ama bir yerde `E` hala saldiriyi
tetikliyor — buyuk ihtimalle etkilesim hedefi yokken saldiriya dusen bir
yedek yol var. Onu bulup kesecegiz.
**Dosya:** `client/js/input.js`, `client/js/main.js`, `server/game/actions.js`

### T2 — Sebepsiz "Cok fazla istek" hatasi

**BLOK P1 BUNU COZMUS OLABILIR — once dogrula, gerekmiyorsa maddeyi kapat.**

Insa panelindeki istek/cevap dongusu saniyede 60 mesaj butcesini
(`config/server.config.json` → `limits.msgPerSec`) aninda asiyordu. Dongu
kirildi; tarayicida olculdu: panel acikken 3 saniyede **1** `buildOpen`.
"Bazen" olmasi da buna uyuyor — sadece insa panelini acinca oluyordu.

Yine de sinir tek ve duz: hareket paketi ile dukkan istegi ayni kotada.
Baska bir kaynak cikarsa yapilacak is:

`[✓bulgu]` Tek cikis noktasi `server/net/session.js:107` → `ERR.RATE_LIMIT`.
Once **hangi mesajin** sinira takildigi loglanacak, sonra sinir o mesaj
turune gore ayarlanacak.
**Kabul:** `tests/smoothness.test.mjs` benzeri bir olcum — normal oynayan
bir istemci **hicbir zaman** sinira takilmamali.

---

# BLOK U — Sohbet Kanallari

**Dal:** `blok-u-sohbet-kanallari`
**Not:** Bu dalganin tek **yeni sistem** maddesi, o yuzden en sonda.

`[✓bulgu]` Su an altyapi cok ince: `shared/protocol.js:60` istemciden
`{ text }`, `:74` sunucudan `{ from, text, channel }`. Yani **`channel`
alani zaten var** ama kullanilmiyor — temel atilmis.

**Kanallar:**
| Komut | Kanal | Kime gider |
|---|---|---|
| (komutsuz) | proximity | yakindakilere (varsayilan) |
| `/z` | zone | ayni sahnedeki herkese |
| `/world` | world | sunucudaki herkese |
| `/w <isim>` | whisper | tek kisiye |

Ayrica: sohbet penceresine **sag tiklayinca** kanal secenekleri menusu
acilacak (komut ezberlemek zorunda kalinmasin).

`[?]` Karar bekleyenler: proximity yaricapi kac piksel? `/world` icin
bekleme suresi (spam) olacak mi? Kanal renkleri?

**Dosya:** `shared/protocol.js`, `server/net/session.js`,
`server/game/scene.js`, `client/js/ui/hud.js`, `client/js/ui/common.js`,
`client/css/style.css`
**Kabul:** yeni `tests/chat.test.mjs` — cevrimici, iki oyuncu: uzaktaki
oyuncu proximity mesajini **almamali**, `/z` mesajini almali; baska
sahnedeki oyuncu `/z`'yi **almamali**, `/world`'u almali; `/w` sadece
hedefe gitmeli.

---

## Toplam: kullanicidan beklenen kararlar

Bloklara baslamadan once sirasi gelince sorulacak:

1. ~~**Q1** — kalite sifatlari~~ ✅ **CEVAPLANDI:** Uyduruk < Siradan <
   Kaliteli < Ender < Kusursuz < Efsanevi. Taban Siradan, ama altinda
   Uyduruk kaliyor ("1den kotu stat mantikli"). Yiyecege de uygulaniyor.
2. ~~**S3** — yildirim atesi hasar versin mi?~~ ✅ **CEVAPLANDI:** evet,
   "cok buyuk hasar". 26 dps, 13 saniye; icinde durursan dusersin.
3. ~~**R1** — komur kaynagi~~ ✅ **CEVAPLANDI:** kendi damari (`ore_coal`),
   Tasli Gecit'te bol, sehrin tas ocaginda seyrek.
4. ~~**R2** — isleme primi~~ ✅ **CEVAPLANDI ve YAKLASIM DEGISTI.** Ilk
   onerim deger tablosunu bastan turetmekti; kullanici reddetti: "deger
   tablosu dursun, herseyin fiyati NPC'ye satarken dusuk olsun". Cozum tek
   sayi: NPC alis orani %60 -> %25. 1 akce tabani yeni oyuncuyu koruyor
   (ucuz hammadde her oranda 1 akce eder), vuran taraf sadece islenmis mal.
5. ~~**U** — sohbet ayarlari~~ ✅ **CEVAPLANDI:** proximity 1024 px
   (ekranin ~1.6 kati, AoI icinde), `/world` 15 sn bekleme, renkler
   beyaz / acik mavi / sari / mor.

## Bu dalgada YAPILMAYACAKLAR (onceki kararlar duruyor)

- **BLOK G (gorev panolari)** hala ertelenmis.
- **Agir zirh / iki elli silah / magic icerigi** ayri bir icerik isi —
  bu dalga hata ve cila dalgasi, o listeye karismiyor.
- **PvP**, **posta (BLOK I)**, **D2 craft merdiveni** ertelenmis durumda.
- **Agir zirh / iki elli silah / magic icerigi** hala eksik (bkz. BLOK P
  sonrasi not) - bu dalga hata ve cila dalgasiydi, icerik isine girmedi.

## Kapatilan madde: minimap

**MINIMAP YAPILMAYACAK** (kullanici karari, 2026-09-05): "ek mini map
yapmayacagiz, suanki map olayimiz gayet iyi."

Bu, BLOK H'nin son acik maddesini de kapatiyor: "karanlik/isik minimap'e
yansimali". Madde master prompt'tan geliyordu (ISIK & ZAMAN #26) ve ESKI
PROTOTIPTEKI bir minimap'i tarif ediyordu - bu yeniden yazimda minimap hic
yapilmadi, yani madde olmayan bir yuzeye yansitma istiyordu.

Oyunda harita M tusuyla acilan bir PENCERE: Bolge ve Dunya sekmeleri,
kesif sisi, dunya isaretleri. Karanligi oraya islemenin faydasi az -
"nereye gidersem karanlikta kalirim" sorusu ancak surekli gorunen bir
minimap'te ise yarar; pencereyi acmak yerine oyun ekranina bakmak zaten
karanligi gercek zamanli gosteriyor.

## Sonraya birakilanlar (bu dalga sirasinda dogdu)

- **Canli yonetim**: `npm run admin` su an ban disinda sunucu KAPALIYKEN
  calisiyor. Cok oyuncu olunca sunucuyu her seferinde durdurmak sikinti
  olur; cozumu sunucuya bir yonetici kanali eklemek (oyun ici komut, canli
  kick, canli akce). Kendi basina bir blok.
- **Karanlik testlerinin ortak stub'i**: uc test dosyasi
  `_refreshDarkness` icin ayri ayri sahte sahne kuruyor. Scene'e karanlikla
  ilgili her yeni alan eklendiginde biri bozuluyor - iki kere yasandi
  (statik isiklar, sonra yildirim atesleri). Tek bir ortak yardimciya
  cikarmak tekrari bitirir.
