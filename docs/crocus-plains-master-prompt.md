# CROCUS PLAINS — Master Prompt Kit
### Dağınık notlardan derlenmiş modüler tasarım & prompt dokümanı

---

## 0. BU DOKÜMAN NASIL KULLANILIR

Bu doküman tek bir dev prompt değil, **bloklardan** oluşur. Her iş için:

> **BLOK A (Çekirdek)** + ilgili blok(lar) → kopyala-yapıştır

| Ne yaptıracaksan | Kullanacağın bloklar |
|---|---|
| Sistem/mekanik kodlatmak | A + J + ilgili sistem bloğu (C/D/E/F/G/H/I) |
| Harita/scene kurdurmak | A + B + K |
| Sprite / tile / item çizimi | A + K + ilgili bloktaki görsel notlar |
| Ekonomi dengesi tartışmak | A + D + E |
| Mevcut prototipi düzelttirmek | A + L |
| Pitch / tasarım dokümanı | A + B + C + D + E + M |

**Kural:** Bir promptta 1 sistem. "Hepsini birden yaz" deme — modeller de sen de kaybolursun.

---

# BLOK A — ÇEKİRDEK
*(Her promptun en başına yapıştır)*

```
PROJE: Crocus Plains — 2D pixel-art MMORPG

TÜR: Sandbox / yaşam simülasyonu ağırlıklı MMORPG
REFERANSLAR: Elder Scrolls Online (yapı & içerik mimarisi),
Albion Online (class-free ilerleme, oyuncu ekonomisi),
Stardew Valley + Graveyard Keeper (meslek/craft hissi, tatlı ton),
Don't Starve (gece/hayatta kalma baskısı)

TEKNOLOJİ:
- İstemci: HTML5 + Vanilla JS (Canvas), PC tarayıcı öncelikli
- Sunucu: Node.js, AUTHORITATIVE (yetkili) sunucu — istemci hiçbir şeye karar vermez
- Ağ: WebSocket, gerçek zamanlı
- Veritabanı: SQL (oyuncu, envanter, arazi, ekonomi kalıcılığı)
- Auth: Google hesabı (Firebase Auth)
- Hedef: Sonradan Google Play + App Store'a sarmalanabilir (WebView/Capacitor)
  → dokunmatik uyumlu UI, ölçeklenebilir çözünürlük baştan düşünülmeli

TEMEL FELSEFE:
1. Zorunlu savaş yok. Oduncu da, aşçı da, savaşçı da "yüksek mertebeye" çıkabilir.
2. Ekonomi oyuncu üretimine dayanır. Yüksek tier hammadde yoksa yüksek tier
   ekipman da yoktur → meslekler birbirine muhtaçtır.
3. Class yok, LEVEL YOK (tek bir global level). Her uğraşın kendi XP'si ve
   kendi seviyesi var. 20. seviye çiftçi, 10. seviye savaşçıya PvP'de yenilmez.
4. Dünya sert ama tatlı. Ceza var, düşmanlık zorunlu değil.
5. Sandbox: oyuncu kendi arazisini, dükkânını, hayatını kurar.

TON: Sıcak, renkli, "cozy" pixel art — ama geceleri gerçekten korkutucu.

PIXEL STANDARDI: Tile 16x16 px. Item ikonları 16x16 px.
Karakter hücresi 32x32 px (çizimin kendisi ~16x16, üstündeki boşluk
şapka/silah/sırt çantası içindir — paperdoll taşmasın diye).
Node/ağaç/istasyon: KARE ZORUNLULUĞU YOK, serbest boy (ağaç 32x48 gibi).
Anchor her şeyde ALT-ORTA: sprite büyüyünce yukarı doğru büyür.
SPRITE ÖLÇÜSÜ KODA YAZILMAZ — PNG dosyasından okunur.
Düşük yoğunluklu, okunaklı, net silüetli çizim.
```

---

# BLOK B — DÜNYA & HARİTA MİMARİSİ

```
KRİTİK KARAR: Tek büyük harita YOK. ESO gibi "map map" yapısı var.
Her harita ayrı bir SCENE, ayrı bir sunucu bölgesi, ayrı ışıklandırma.

SCENE HİYERARŞİSİ:

1. WILD (Dış Dünya)
   - Biyom bazlı ayrı haritalar (Ormanlık, Ovalık, Dağlık, Bataklık, Sahil...)
   - Biyomlar arası geçiş: harita kenarındaki geçit noktaları
   - İçerik: toplanabilir node'lar, sığ su (geçilir) / derin su (geçilmez),
     moblar, kamp kurma alanı, delve/dungeon girişleri

2. DELVE & DUNGEON
   - SOLO DELVE: küçük, tek oyuncu/parti, instance
   - PUBLIC DELVE: paylaşımlı, herkesin girebildiği, mini-boss'lu
   - GROUP DUNGEON: 4 kişilik, instance, tier ekipman/malzeme kaynağı
   - Not: Dungeon'lar sadece savaşçıya değil — madenci/toplayıcı için de
     yüksek tier node'lar barındırmalı (tehlikeli ama değerli)

3. CITY (Şehir)   [SUR MODELİ İPTAL — bkz. BLOK E]
   - Her şehir AYRI BİR HARİTA. Katmanlı sur yapısı (Outer/Inner Wall) YOK;
     ESO'daki gibi şehir kendi bölgesidir, çevresi Wild'dır.
   - İçinde: Kale (idari), Katedral, Postane, Banka, idare (NPC) dükkânları,
     kiralık binalar, pazar meydanı, AT ARABASI İSTASYONU, görev panoları
   - Şehir kapısından çıkınca komşu Wild haritasına geçilir

4. ARAZİ BÖLGESİ  (ayrı bir bölge DEĞİL — Wild'ın içinde)
   - "Sur arası arazi bölgesi" diye ayrı bir harita katmanı YOK.
     Araziler, şehre KOMŞU ilk Wild haritasının içinde durur.
   - Araziler arası: dar yürüyüş yolları + aralıklı ortak kuyular
   - Yol kenarlarında meşale direkleri (loş, aralıklı ışık)
   - Bölgede bir at arabası istasyonu olur: şehre ucuz gidiş-geliş

5. INDOOR (Bina içleri)
   - Şehirde binaların SADECE ön cephesi ve çatısı görünür
   - Kapıdan girilince ayrı indoor haritası yüklenir
   - Oyuncu evleri, dükkânlar, taverna, guild salonu, arena hepsi indoor scene

FAYDASI: Işıklandırma tutarlı olur, sunucu yükü dağılır, indoor içerik
kaliteli yapılabilir, güncelleme ile yeni harita eklemek kolay olur.

CHUNK: Her scene kendi içinde chunk'lara bölünür. Oyuncu sadece kendi
chunk'ı + komşu chunk'lardaki entity güncellemelerini alır.

ULAŞIM (fast travel)   [TRAMVAY İPTAL]

Tramvay bu oyunun tonuna fazla ileri teknoloji kaçıyor. Hedeflenen his
ESO'nun pixel-art hâli / Graveyard Keeper — oraya ray ve vagon oturmuyor.
Yerine AT ARABASI (şehir içi) ve KARAVAN (şehirler arası).

TEK TİP İSTASYON:
- İstasyonların GÖRÜNÜŞÜ AYNI. Şehir içi/dışı diye ayrı sprite yok, ayrı
  yapı yok. Dünyada tek bir "at arabası istasyonu" durur.
- Fark sadece AÇILAN MENÜDE: seçilen hatta göre farklı resim çıkar
  (şehir içi → at arabası, şehir dışı → karavan).

İKİ HAT:
| Hat | Nereye | Ücret |
|---|---|---|
| Şehir içi (at arabası) | şehir ↔ arazi bölgesi, şehrin kendi durakları | UCUZ — dolaşım engellenmemeli |
| Şehir dışı (karavan) | başka şehirlere (zaten ayrı haritalar) | ORTA — son denge sonra ayarlanır |

Not: karavan ekonomiye bağlanabilir (mal + insan taşır, oyuncunun
soyabileceği bir hedef olur). Bu ileri faz; önce hat ve ücret çalışsın.
```

---

# BLOK C — KARAKTER SİSTEMİ

```
KARAKTER OLUŞTURMA (minimal):
- İsim (input bug'ı var, BLOK L'ye bak)
- Ten rengi: 6–9 seçenek, açıktan koyuya
- Başlangıç: çıplak, itemsiz, şehir merkezinde spawn
- Karakter tasarımı 32*32 pixel olmalı. Ancak biz bunun başta 16*32px gibi kullanacağız. Silah veya alet tutma gibi şeyler ile sınır 32*32px olacak

TEN RENGİ → PASİF → PACT SİSTEMİ  [!! BLOK N'deki uyarıyı oku !!]
- Her ten rengi küçük bir pasif bonus verir (agresif değil, niş bonuslar:
  ör. sıcak/soğuk direnci, gece görüşü, stamina yenilenmesi, taşıma kapasitesi)
- Ten renkleri 3 gruba ayrılır → 3 PACT (fraksiyon)
- Pact'ler ileride Alliance War (bölge savaşı) içeriğinin temeli olacak
- Pact aidiyeti: chat kanalı, ortak hedefler, bölge kontrolü

İLERLEME:
- Global level YOK. Her uğraşın (skill line) kendi XP ve seviyesi var.
- Seviye başına: pasif stat + yeni tarif/yetenek açılımı
- XP kaynağı = o işi yapmak (odun kesmek → Odunculuk XP;
  odunu işlemek → Marangozluk XP)

STATLAR (karakter penceresinde gösterilecek — şu an pencere yok):
- Health / Stamina / Energy(Hunger)
- Taşıma kapasitesi
- Fiziksel & büyü hasarı, direnç
- Toplama hızı, craft kalite şansı
- Aktif buff/debuff listesi

İHTİYAÇ SİSTEMİ:
- Hunger/Energy belli eşiğin altına inince statlar düşer
- Yemek (Aşçılık ürünleri) bunları doldurur, bazıları geçici buff verir
- Alkol: farklı buff/debuff dengesi

EKİPMAN & ENVANTER:
- Klasik equip slotları (kafa, gövde, bacak, ayak, el, silah, aksesuar, sırt)
- Takılan item KARAKTER GÖRÜNÜŞÜNÜ DEĞİŞTİRİR (paperdoll katman sistemi)
- Sırt çantası → envanter kapasitesi artar
- Sürükle-bırak (tut-çek) zorunlu, sprite imleçle birlikte hareket etmeli
- Envanter işlemleri ANINDA yansımalı (şu an ancak yeniden girince güncelleniyor)
```

---

# BLOK D — MESLEKLER, CRAFT & EKONOMİ

```
MESLEK HATLARI (skill lines):

TOPLAMA / HAMMADDE
- Odunculuk (tahta)
- Madencilik (cevher, taş) — tier'ı yüksek madenci yoksa üst tier metal yok
- Toplayıcılık (yabani otlar, mantar, kum → cam)
- Çiftçilik (ham gıda, lif bitkileri)
- Hayvancılık (süt, yumurta, yün, deri, et)
- Balıkçılık

İŞLEME / ÜRETİM
- Marangozluk (kereste, yay, alet sapı, yapı malzemesi)
- Demircilik / Smithing (ağır zırh, silah, alet)
- Dokumacılık & Dericilik / Light Armoring (hafif zırh, çanta, kıyafet)
- Aşçılık (yemek → hunger/stamina/buff)
- İçki üretimi (bira, şarap, damıtık — taverna ekonomisi)
- Mobilyacılık (ev ve dükkân eşyası)
- Mücevheratçılık (yüzük, kolye, stat taşları)
- Enchanting (ekipmana efsun)
- Kitapçılık / Scribing (scroll, büyü, tarif kitabı, harita)
- Simya (iksir, zehir, gübre)
- Cam & Çömlekçilik (şişe, kavanoz, pencere)
- İnşaat (arazi yapıları)

CRAFT SİSTEMİ:
- Çok katmanlı ve derin: hammadde → yarı mamul → mamul
- Tier 1..N; her tier bir üst tier hammadde + daha yüksek meslek seviyesi ister
- Kalite varyasyonu: aynı tarif, crafter seviyesine göre farklı kalitede çıkar
- İstasyon gerektiren tarifler (fırın, örs, tezgâh, kazan) — arazide veya şehirde
- Not: Yeni item eklemek KOD DEĞİŞTİRMEDEN mümkün olmalı
  → tarifler ve item tanımları JSON/DB'de tutulur, kodda hard-code edilmez

EKONOMİ DÖNGÜSÜ (kritik):
- Para girişi: görev ödülleri + idarenin (NPC) satın alımları
- Para çıkışı: arazi bedeli, bina kirası, pazar standı kirası, yolculuk ücreti,
  onarım, craft istasyonu ücretleri, ölüm cezası
- İdare (oyunun kendisi) sadece TIER 1 item satar ve alır.
  Üst tier tamamen oyuncu ekonomisine bırakılır.
- Bu yüzden şehirde MUTLAKA olmalı: General Store, Demirci (T1 alet),
  Tohumcu, Kasap, Banka, Postane — ve bunların İÇİNE GİRİLEBİLİR olması
  (şu an oyuncu balta alamıyor → ağaç kesemiyor → craft yapamıyor. Zincir kopuk.)

TİCARET KANALLARI:
1. NPC dükkânları (sadece T1)
2. Pazar meydanı standı (şehir merkezine yakın, düşük kira)
3. Kendi arazindeki stand (bedava)
4. Kiralık bina içindeki dükkân (büyük envanter)
5. Oyuncular arası doğrudan takas
```

---

# BLOK E — ŞEHİR, ARAZİ & KİRALAMA

```
ŞEHİR YAPISI (ESO modeli)   [BA SING SE MODELİ İPTAL]

Katmanlı sur yapısından vazgeçildi: harita ESO'ya benzeyeceği için şehir
kendi bölgesidir, çevresi Wild'dır. Araziler ayrı bir "sur arası bölgede"
değil, şehre KOMŞU Wild haritasının içindedir.

[ Wild ]  ←→  [ Wild + ARAZİ BÖLGESİ ]  ←→  [ ŞEHİR ]   ...   [ Başka Şehir ]
                      ↑ at arabası (ucuz)                  ↑ karavan (orta)

- Şehirler arası mesafeyi Wild haritaları kurar; karavan bu mesafeyi kapatır.
- Yürüyerek gitmek her zaman mümkün; ulaşım bir kolaylık, zorunluluk değil.

ARAZİ SİSTEMİ (oyunun kalbi):
- Her oyuncuya en fazla 1 arazi
- Şart: en az bir skill line'da belirli seviye + belirli oynama süresi
- Bedel: şehir merkezinden tek seferlik, düşük ücret
- Şehir başına 200–300+ arazi (bölge bu kadar büyük olmalı)
- TÜM ARAZİLER EŞİT BÜYÜKLÜKTE olmalı — bu doğrulanmalı
- Araziler arası: dar yürüyüş yolları + aralıklı ortak kuyular
- Yol kenarlarında meşale direkleri (loş, aralıklı ışık)
- İçi tamamen SANDBOX: ev, tarla, ağıl, craft istasyonu, stand, dekor

ARAZİ GÜVENLİĞİ:
- Oyuncu kendi çitini/kapısını/kilidini kurar
- Başkasının arazisine girilebilir ama YIKILAMAZ
- Kilit açıksa → içeri girilir ve YAĞMALANABİLİR
- Bu, oyuna doğal bir güvenlik/hırsızlık katmanı katar

KİRALIK BİNALAR (Inner City):
- Dış cepheleri hazır, iç mekân sandbox
- Merkeze yakın = yüksek haftalık kira, çevre = ucuz
- Kullanım: büyük dükkân, lokanta, taverna, bahis salonu, arena, guild salonu,
  banka benzeri emanet servisi, atölye/craft merkezi, müzayede evi
- Kira ödenmezse: eşyalar postaya/emanete gider, bina yeniden kiraya çıkar

PAZAR MEYDANI:
- Boş stand sayısı = şehir maksimum nüfusunun %5–10'u
- Standlar HAZIR ve BOŞ olarak dünyada durmalı (şu an yok)
- Stand başına ~10 farklı item çeşidi
- Çok düşük kira, bıraktığın an biter
- KURAL: Satış için standın BAŞINDA DURMAK zorunludur
- Eşyanı toplamadan çıkarsan → stantta kalır → ÇALINABİLİR
- "Şehir dükkânı" butonu kaldırılacak; alım-satım ancak stant/bina/NPC
  ile fiziksel etkileşimle yapılır
```

---

# BLOK F — SAVAŞ, MOB & TEHLİKE

```
MOB DAVRANIŞI:
- Her mob bir "walkable area"ya bağlı, dışına çıkmaz
- Üç mizaç: NÖTR (saldırılırsa karşılık verir) / KORKAK (kaçar) / AGRESİF (saldırır)
- Menzil tipi: yakın dövüş veya uzak menzil
- KOVALAMA: kısa bir leash mesafesi var, sonra vazgeçip yerine döner
  (şu an sonsuza kadar kovalıyor ve çok hızlı — hız oyuncu hızının altında olmalı)
- Kaçan hayvanlar oyuncudan biraz hızlı olmalı ama "ışınlanır gibi" değil

LOOT:
- Sabit drop YOK. Ağırlıklı tablo: item + %şans + min-max adet
- Nadir dropların "an" hissi olmalı (bildirim + ses)

GECE ETKİSİ:
- Gece moblar güçlenir, bazı türler sadece geceleri çıkar
- Oyuncu gece dışarıda görüş ve stat cezası alır (ışık kaynağı zorunlu)

ÖLÜM:
- Ölünce: dayanıklılık kaybı + bir miktar eşya/para kaybı (denge ayarlanacak)
- Şehirde/arazide güvenli, dış dünyada riskli

PvP:
- Şehir ve arazi bölgesi: PvP kapalı (arazi yağması hariç)
- Dış dünya: bölgeye göre açık/kapalı zon
- Alliance War (Pact savaşı): ileri faz içeriği
```

---

# BLOK G — GÖREV SİSTEMİ

```
1. PANO GÖREVLERİ (Board Quests) — ekonominin motoru
   - Şehirde FARKLI PANOLAR, farklı meslekler için:
     * Macera panosu (mob avı, delve temizliği)
     * Pazar/çiftçi panosu (5 havuç getir, 20 tahta getir)
     * Zanaat panosu (belirli craft ürünü teslimi)
     * Şehir işleri panosu (taşıma, teslimat, postane)
   - Görevler oyuncunun O SKILL LINE'daki SEVİYESİNE göre ölçeklenir
   - GÜNLÜK: her oyuncuya ÖZEL görev seti, GERÇEK DÜNYA GÜNÜYLE yenilenir
     (tek oturuşta para basmayı engeller)
   - Panonun kendi sprite'ı ve etkileşimi olmalı (şu an ikisi de yok)

2. QUESTLINE'LAR (sonraki faz)
   - Herkes savaşçı değil → paralel hikâye hatları:
     * Zanaatkâr hattı, tüccar hattı, çiftçi hattı, macera hattı, Pact hattı
   - NPC diyalogları, çok adımlı, ödülü hem para hem tarif/plan/ünvan

3. ETKİLEŞİMSİZ NPC'LER (atmosfer — ESO tarzı)
   - Kale, katedral ve şehir kapılarında SABİT muhafızlar
   - Şehir içinde rastgele dolaşan citizen'lar (rahatsız etmeyecek sayıda)
   - Konuşulmaz, sadece yaşayan şehir hissi verir
```

---

# BLOK H — GÜN DÖNGÜSÜ, IŞIK & HAVA

```
GÜN DÖNGÜSÜ (oyun saati):
- 06:00–08:00  Gün doğumu: koyu sarıdan açığa doğru aydınlanma
- 08:00–18:00  Gündüz: tam aydınlık
- 18:00–20:00  Gün batımı: kırmızıya çalarak kararma
- 20:00–06:00  Gece: KARANLIK + stat değişimleri
- UI'da sadece SAAT yazılacak. "Şafak", "alacakaranlık" gibi terim yok.

KARANLIK:
- Şehir ve arazi bölgesi DIŞINDA gece parlaklık = 1 (neredeyse tam karanlık).
  Işık kaynağı olmadan hiçbir şey seçilemez. (şu an gece çok aydınlık)
- Arazi bölgesi: aralıklı meşale direkleri → loş
- Şehir içi: bol meşale direği + duvar meşalesi → karanlık nokta az

IŞIK KURALLARI:
- TÜM ışık kaynakları MEŞALE RENGİNDE (sıcak turuncu)
- Mesafeyle yumuşak fade
- Hafif hareket + flicker (gerçekçilik)
- OYUNCU IŞIKLARI PAYLAŞILIR: başkası torch tutuyorsa ben de onun ışığından
  faydalanırım ve onu görürüm
- Karanlık/ışık durumu MİNİMAP'e de yansır

DİNAMİK HAVA (Zelda BotW hissi — sadece görsel değil, mekanik):
| Hava | Etki |
|---|---|
| Yağmur | Yürüme hızı ↓ az, görüş ↓ az |
| Sis | Görüş ↓↓ çok (gündüz bile) |
| Fırtına (yıldırımlı) | Görüş ↓ orta, hız ↓ orta, ağaçlara rastgele yıldırım düşer → ağaç ve çevresi max 3x3 alan yanar, ağaç yok olur, oradaki oyuncu ağır hasar alır |
| Kar / kar fırtınası | Dağlık biyomda; hız ↓, soğuk hasarı |

- Hava biyoma bağlıdır (dağda kar, bataklıkta sis vb.)
- Outer section ve şehir içi daha HAFİF hava yaşar
- İLK ETAPTA: mevcut Wild haritasına yağmur + sis + yıldırımlı fırtına
```

---

# BLOK I — SOSYAL SİSTEMLER

```
CHAT:
- PROXIMITY (yakınlık) sohbeti = varsayılan ve en önemli kanal
- World chat: süre/sayı limitli (spam engeli)
- Private (whisper)
- Guild kanalı
- Pact kanalı

GUILD:
- Kiralık binada guild salonu, ortak depo, guild kasası

AFK GÖSTERGESİ:
- 1 dakika hiçbir şey yapmayan oyuncunun kafasının yanında hareketli sarımsı "zZZ"
- İstisna: pazar standında duran oyuncular (onlar zaten iş yapıyor sayılır)

CAN BARI:
- Diğer oyuncuların canı %100'ün altındaysa can barı isimle ÇAKIŞMAMALI
  → ismin altına veya üstüne alınacak
```

---

# BLOK J — TEKNİK / KOD PROMPTU
*(Kodlatırken A + bu bloğu ver)*

```
MİMARİ:
- Authoritative server (Node.js). İstemci sadece INPUT gönderir, state almaz-üretmez.
- Sunucu tick döngüsü (ör. 20 tick/sn), istemci interpolation + input prediction
- Anti-cheat: hareket hızı, mesafe, craft süresi, envanter işlemleri
  sunucuda doğrulanır. İstemciden gelen hiçbir sonuç güven duyulmaz.
- Scene başına ayrı simülasyon + scene içinde chunk bazlı ilgi alanı (AoI)
- Oyuncu sadece kendi chunk'ı + komşularının entity güncellemesini alır

DEPLOYMENT:
- Aşama 1: Kendi PC'm INTERNET SUNUCUSU olacak (localhost DEĞİL).
  → port forwarding / tünel kurulumu, dış IP'den bağlanma, ping testi yapılabilir olmalı
- Aşama 2: Oracle Cloud'a taşıma
- Kurulum adımları ayrı bir README'de anlatılmalı

VERİTABANI (SQL):
- players, characters, skill_lines(xp/level), inventory, equipment,
  items(tanım), recipes(tanım), plots(arazi), plot_objects, buildings(kira),
  market_stalls, quests, quest_progress, transactions(ekonomi logu), mail
- Item ve tarif TANIMLARI veritabanında/JSON'da → yeni içerik kod değişmeden eklenir

DOSYA & VERİ FORMATLARI (KRİTİK — mevcut prototipte yanlış yapılmış):
- Haritalar: TILED ile açılıp düzenlenebilir olacak.
  → PNG tileset + Tiled map dosyası. Kod içinde matematiksel harita ÜRETME.
- Karakter, paperdoll, mob, item, obje: PNG SPRITESHEET.
  → sprites.js içinde matematiksel çizim YOK.
- Collision: Tiled'da AYRI BİR COLLISION KATMANI olarak tutulacak
  (kodda hard-code değil — çünkü çizimler ve engeller güncellemelerle değişecek)
- Ağaç/çalı/node/mob/NPC/istasyon YERLEŞİMİ kodda tutulabilir ama
  BELİRGİN İŞARETÇİLERLE (// === TREE_SPAWNS === gibi) kolay bulunup düzenlenebilir olmalı

PERFORMANS:
- Chunk yükleme/boşaltma, görünmeyen entity'yi güncelleme
- Sprite batching, tek atlas
- Sunucu boğulmasın: mesaj sıklığı kısıtı, delta güncelleme (tam state değil)

KOD ORGANİZASYONU:
- /client (render, input, ui) — /server (game logic, net, db) — /shared (sabitler, formüller)
- /assets/tilesets, /assets/sprites, /assets/maps, /data/items.json, /data/recipes.json
```

---

# BLOK K — GÖRSEL / SANAT PROMPTU
*(Çizim yaptırırken A + bu bloğu ver)*

```
STANDART:
- Tile: 16x16 px
- Item ikonları: 16x16 px, TEK ATLAS (envanterde yan yana çizilir, hepsi aynı boy)
- Karakter: 32x32 px hücre, paperdoll katmanlı. Çizim hücrenin ALT-ORTASINA
  oturur; üstte 16 px, yanlarda 8 px boşluk kalır — şapka sorgucu, omuzdan
  geçen mizrak, sırt çantası buraya sığar.
- Moblar: 4 sütun (yürüyüş karesi) x 4 satır (yön) spritesheet. Kare ölçüsü
  serbest — PNG genişliği/4 kadardır.
- Node / ağaç / istasyon / dekor: HER BİRİ AYRI PNG, tek parça, serbest boy.
  Atlas yok. Ağaç 32x48, kütük 32x16, tükenmiş maden 32x8 olabilir.
- Sınırlı palet, sıcak ve doygun renkler, "cozy" his

ÖLÇÜ KURALI (hepsinde geçerli):
Sprite ölçüsü ne kodda ne data dosyasında yazar — PNG'nin kendi ölçüsü
kullanılır. Ağacı uzatmak için sadece PNG'yi değiştir. Anchor ALT-ORTA
olduğu için sprite yukarı doğru uzar, ayak noktası yerinde kalır.
Çarpışma kutusu (collision) sprite ölçüsünden BAĞIMSIZDIR; o data/*.json'da.

ÜRETİLECEK VARLIK LİSTESİ:
- Karakter tabanı × 6–9 ten rengi (idle + yürüyüş 4 yön)
- Paperdoll katmanları: kafa, gövde, bacak, ayak, silah, sırt çantası
- Item ikonları: tüm hammadde, yarı mamul, mamul, alet, yiyecek, iksir
- Node'lar: ağaç (kesilmiş hâli dahil), çalı, kaya, cevher damarı, ot
- Moblar: idle / yürüyüş / saldırı / ölüm
- Çevre objeleri: kuyu, çit, kapı, meşale direği, craft istasyonları
- Yapılar: AT ARABASI İSTASYONU (tek tip — şehir içi ve dışı aynı görünür),
  menü içi resimler: at arabası ve karavan; GÖREV PANOSU (yok),
  pazar standı (boş ve dolu hâli), dükkân cepheleri, kale, katedral, postane, banka
- Tileset: çim, toprak, taş yol, su (sığ/derin, animasyonlu), kum, kar, ahşap zemin
- UI: envanter, karakter penceresi, minimap ikonları

MİNİMAP İKONLARI (şu an yok):
kendi arazim, general store, postane, banka, kale, katedral,
at arabası istasyonu, görev panosu, pazar

ÇİZİM DÜZELTMELERİ:
- Çalı vb. node'lar gölgelerinden kopuk → "havada uçuyor" gibi duruyor.
  Gölge tabana oturmalı.
- Kaya çizimleri çok kaba → yeniden çizilecek
- Tile'lar genel olarak kaba → rafine edilecek

ANİMASYON KURALLARI:
- Bakır/cevher toplarken sallanma YOK. Bunun yerine kayadan küçük taş
  parçacıkları fırlayıp kaybolsun.
- Ağaç kesilince: devrilir → item düşer → belirli süre sonra yeniden büyür
- Meşale ışığı: hafif hareket + flicker
```

---

# BLOK L — MEVCUT PROTOTİP: DÜZELTME LİSTESİ
*(Sadece bug/fix yaptıracaksan A + bu bloğu ver)*

**MİMARİ (önce bunlar — diğerleri buna bağlı)**
1. Haritalar tek parça değil, ayrı scene'ler olacak (Wild / Outer section / Şehir / Indoor)
2. Haritalar Tiled ile düzenlenebilir PNG tileset formatına geçecek — kod içi harita üretimi kaldırılacak
3. Tüm sprite'lar PNG spritesheet olacak — `sprites.js` içindeki matematiksel çizim kaldırılacak
4. Collision ayrı katman olarak dışarıdan tanımlanacak
5. Sunucu localhost'tan çıkarılıp internetten erişilebilir hâle getirilecek

**İÇERİK BOŞLUĞU (oyun şu an oynanamıyor)**
6. Şehirde hiç NPC yok → guard + citizen + dükkân NPC'leri eklenecek
7. İdarenin T1 dükkânları yok → bu yüzden balta alınamıyor → ağaç kesilemiyor → craft yapılamıyor. Zincir açılacak.
8. Kale, banka gibi binalar boş ve girilemiyor → indoor scene'leri eklenecek
9. Görev panoları çizimi ve etkileşimi yok → görev alınamıyor
10. Pazar standları hiç yok → boş standlar dünyaya yerleştirilecek
11. ~~Tramvay istasyonu/peronları~~ → GEÇERSİZ: tramvay iptal edildi.
    Yerine at arabası istasyonu (tek tip) yapılacak.
12. Karakter stat penceresi yok
13. Çalılardan toplanan otların hiçbir kullanımı yok

**ENVANTER**
14. Craft/satış/equip sonrası item sayısı anında güncellenmiyor (yeniden girince düzeliyor)
15. Sürükle-bırak (tut-çek) yok; sürüklerken item sprite'ı hareket etmiyor
16. "Şehir dükkânı" butonu kaldırılacak; satış sadece stant/bina/NPC etkileşimiyle

**İLERLEME & LOOT**
17. Odun kesip işliyorum ama Odunculuk puanı gelmiyor
18. Drop'lar sabit → %şans + min/max adet tablosuna çevrilecek
19. Günlük görevler oyuncuya özel + gerçek gün bazlı yenilenmeli, seviyeye göre ölçeklenmeli

**MOB & HAREKET**
20. Karakter yürüme animasyonu bozuk
21. Agresif moblar çok hızlı ve leash mesafesi yok
22. Kaçan hayvanlar aşırı hızlı
23. Collision: oyuncu-mob-ağaç arasında olmalı (çalı geçilebilir)

**IŞIK & ZAMAN**
24. Gece çok aydınlık → şehir/arazi bölgesi dışında gece parlaklık = 1
25. Tüm ışıklar meşale rengi + flicker + oyuncu ışıklarının paylaşılması
26. ~~Karanlık/ışık minimap'e yansımalı~~ — **İPTAL (2026-09-05).** Minimap
    yapılmayacak; harita M tuşuyla açılan pencere olarak kalıyor. Karanlık
    zaten oyun ekranında gerçek zamanlı görünüyor.
27. UI'da "şafak/alacakaranlık" yerine sadece saat

**ARAZİ & ŞEHİR PLANI**
28. Tüm arazilerin eşit olduğu doğrulanacak
29. ~~Tramvay rayı arazileri kesiyor~~ → GEÇERSİZ: ray yok, tramvay iptal.
30. ~~Tramvay hat düzeni~~ → GEÇERSİZ. Arazi bölgesi artık Wild'ın içinde;
    ulaşım noktası olarak tek bir at arabası istasyonu konur.

**UI / UX**
31. İsim girerken e, t gibi birçok harf yazılmıyor (input event bug'ı)
32. Sol üstteki uyarılar sürekli yanıp sönüyor → kuyruk + sabit süre
33. Diğer oyuncuların can barı isimle çakışıyor → ismin altına/üstüne

**ATMOSFER**
34. Dinamik hava eklenecek (Wild'a: yağmur, sis, yıldırımlı fırtına — mekanik etkileriyle)
35. AFK oyuncularda "zZZ" göstergesi (pazar standındakiler hariç)

---

# BLOK M — YOL HARİTASI (Faz Planı)

```
FAZ 0 — TEMEL YENİDEN YAPILANDIRMA
Tiled harita pipeline, PNG spritesheet pipeline, scene sistemi,
authoritative server + internet erişimi, SQL şeması

FAZ 1 — OYNANABİLİR ÇEKİRDEK DÖNGÜ
NPC T1 dükkânları → alet alma → toplama → craft → satma → para
Envanter drag&drop + anlık senkron, skill XP'leri, görev panosu

FAZ 2 — ŞEHİR VE ARAZİ
Arazi satın alma ve sandbox inşa, çit/kilit/yağma, pazar standları,
kiralık binalar, at arabası + karavan hatları, indoor scene'ler

FAZ 3 — ATMOSFER VE DERİNLİK
Gün döngüsü + ışık sistemi, dinamik hava, gece mobları,
citizen/guard NPC'leri, minimap ikonları

FAZ 4 — MMO KATMANI
Guild, Pact seçimi ve pasifler, proximity + kanal chat,
delve & dungeon, questline'lar

FAZ 5 — GENİŞLEME
Yeni biyomlar, yeni şehir, Alliance War, mobil sarmalama (Play Store / App Store)
```

---

# BLOK N — AÇIK SORULAR & KARAR BEKLEYENLER

### 1. ~~Şehir dışı fast travel~~ — KARARLAŞTIRILDI

Tramvay iptal (tona fazla ileri teknoloji). Yerine tek tip istasyon,
iki hat: **at arabası** (şehir içi, ucuz) ve **karavan** (şehirler arası,
orta pahalılıkta). İstasyonlar aynı görünür; fark açılan menüdeki resimde.
Detay: BLOK B "ULAŞIM" ve BLOK E "ŞEHİR YAPISI".

Aynı kararla **Ba Sing Se modeli de iptal**: şehir kendi haritası, çevresi
Wild, araziler şehre komşu Wild haritasının içinde.

Açık kalan tek şey ücret dengesi — "ucuz" ve "orta" rakama sonra çevrilecek.

### 2. Ten rengi → Pact bağlantısı ⚠️
Ten rengini fraksiyona bağlamak, gerçek dünyadaki ırk gruplarını oyun içi
"taraflara" çeviriyor ve Alliance War geldiğinde bu tarafların birbiriyle
savaşması anlamına geliyor. Bu, oyunun "tatlı, herkes özgür" tonuyla ters
düşebilir ve dışarıdan kolayca yanlış okunur. Aynı sistemi bozmadan üç alternatif:

- **A)** Pact'i ten renginden BAĞIMSIZ seçtir. Ten rengi tamamen kozmetik kalsın, pasifleri Pact versin.
- **B)** Pasifleri **köken/bölgeye** bağla (Ova halkı, Dağ halkı, Sahil halkı). Ten rengi serbest seçilir, köken pasifi verir. İstediğin mekanik birebir korunur.
- **C)** Pasifleri **doğum ayı / yıldız burcu / doğduğu şehir** gibi nötr bir eksene bağla.

**B en yakın çözüm gibi:** 3 köken = 3 Pact, 6–9 ten rengi tamamen serbest kozmetik.
Ne dersin?

### 3. Cevap bekleyen diğer başlıklar
- Arazi boyutu kaç tile? (öneri: 24x24 tile = 384x384 px, aralarında 3 tile yol)
- Şehir maksimum nüfusu kaç? (arazi ve stand sayısı buna bağlı)
- Tier sayısı kaç olacak? (öneri: 6 tier)
- Skill line seviye tavanı? (öneri: 50)
- Ölüm cezası ne kadar sert? (eşya düşer mi, sadece dayanıklılık mı?)
- PvP dış dünyada tamamen açık mı, zon bazlı mı?
- Arazi yağmalanınca ne kadarı alınabilir? (hepsi mi, %'si mi, cooldown var mı?)
- Oyun içi 1 gün = gerçek kaç dakika? (öneri: 60–90 dk)
- Oyuncu offline'ken tarlası büyümeye devam eder mi?
- İlk sunucu kaç eşzamanlı oyuncu hedefliyor? (chunk boyutu buna göre ayarlanır)
- Sesler/müzik bu fazda kapsam dışı mı?

---

## EK — HAZIR PROMPT KALIPLARI

**Kod için:**
> [BLOK A] + [BLOK J] + [ilgili sistem bloğu]
> "Yukarıdaki tasarıma göre SADECE `<sistem adı>` sistemini yaz. Sunucu tarafı,
> istemci tarafı ve paylaşılan sabitleri ayrı dosyalar hâlinde ver. Diğer
> sistemlere sadece arayüz (interface) seviyesinde dokun, onları implemente etme."

**Çizim için:**
> [BLOK A] + [BLOK K]
> "Yukarıdaki sanat standardına uygun olarak `<varlık listesi>` için 16x16 px
> pixel-art spritesheet üret. Şeffaf arkaplan, tek PNG atlas, yanına JSON
> frame haritası."

**Harita için:**
> [BLOK A] + [BLOK B] + [BLOK K]
> "`<scene adı>` için Tiled ile düzenlenebilir bir harita hazırla: tileset PNG,
> zemin katmanı, dekor katmanı, collision katmanı ve spawn işaretçileri ayrı olsun."

**Denge/tasarım tartışması için:**
> [BLOK A] + [BLOK D] + [BLOK E]
> "Bu ekonomide enflasyon veya deflasyon nereden gelir? Para giriş-çıkış
> dengesini denetle ve zayıf noktaları söyle."
