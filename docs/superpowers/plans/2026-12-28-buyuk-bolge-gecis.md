# Buyuk Bolge 4. Asama (Gecis) Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buyuk Meadowbrook asil oyun haritasi olur; ilk acilista kayitlar yedeklenip kendiliginden tasinir.

**Architecture:** `data/scenes.json`'daki `meadowbrook` kaydi buyuk haritayi gosterir, deneme kaydi ve `yerine` duzenegi kalkar. `server/db/gecis.js` acilista, dunya yuklendikten sonra eski kayitlari tek islemde tasir; eski kaydi `market_stalls` onbelleginden tanir. Istemci son dis haritayi bellekte tutar.

**Tech Stack:** Node 24, duz JS ESM, node:sqlite, Tiled JSON. Yeni paket yok.

**Spec:** docs/superpowers/specs/2026-12-28-buyuk-bolge-gecis-design.md (asagida "tasarim"; her gorev ilgili bolumu okur)

## Global Constraints

- Yeni paket yok. Depo herkese acik: sir ve kisisel bilgi yok.
- `assets/maps/meadowbrook.tmj`, `assets/maps/meadowbrook_ovasi.tmj`, `assets/maps/yer/*.tmj`, `assets/tilesets/*` BAYT BAYT AYNI kalir. Hicbir `gen:*:force` ve `harita:carpisma:force` calistirilmaz.
- `.claude/launch.json` degismez.
- Oyuncuya ve arac kullanana yazilan metin duzgun Turkce (ğüşıöç); kod yorumu ve test adi ASCII Turkce.
- Kayma: (546, 112) karo = (+8736, +1792) px. Eski kasaba 64x48 karo = 1024x768 px. Daha eski harita 128x128 karo = 2048x2048 px. Eski sis izgarasi 16x12 = 192 hucre (4 karo), yeni 96x84 = 8064 hucre (8 karo). Yeni baslangic (9224, 2168) px.
- Veri kaybettiren is sessizce yapilmaz: yedek alinamazsa ya da tasima hata verirse sunucu acilmaz, veritabani degismez.
- SQL yalniz `server/db/` altinda.
- `Math.random` cizimde ve araclarda yok.
- Cevrimici test dosyasi tek basina calistirilmaz (8080'e gider). Tek dosya `node tests/<ad>.test.mjs` yalniz `tests/run.mjs` CEVRIMDISI listesindekiler icin. Butun cevrimdisi: `node onizleme/gece-ayar/cevrimdisi.mjs` (4'er 4'er, ~2 dk). Sunuculu: `node tests/run.mjs --online` (arka planda, ~8 dk). Ayni anda iki sunuculu kosu YOK (port 8099).
- Uzun isleri birbirinden bagimsiz parcalara ayirip ayni anda kos. Olcum betigi yaklasik bir dakikada biter.
- 8080, 8093, 8096, 8098 sunucularina ve `data/db/*.sqlite` dosyalarina dokunulmaz (test kosucusunun `test.sqlite`'i haric). `C:/Users/onura/Desktop/Crocus Plains/` klasorune hic girilmez. Surec adla oldurulmez, yalniz kendi baslattigin PID.
- `onizleme/` git'te yoktur ve SILINMEZ. Ciplak `git stash` yok. Push yok.
- Commit iletisi kisa ASCII Turkce, sonunda `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` (baska model yazdiysa kendi adi).

## Review Focus

1. Eski sunucu acik unutulur, yenisi baslatilir -> "PORT DOLU" ile kapanir, veritabaninda tek bayt degismez (Gorev 2, test 2.9).
2. Oyuncu guncellemeden once dukkanin icinde cikis yapmistir -> iceride uyanir, kapidan cikinca yeni haritada o dukkanin onundedir (Gorev 2, test 2.4).
3. Kullanici eski surume donup oynar, sonra yeniden gunceller -> eski koordinatlilar tasinir, yeni koordinatlilar yerinde kalir (Gorev 2, test 2.6).
4. Sunucu yeniden baslarken sekmesi acik kalan oyuncu sayfayi yenilemeden "Oyna"ya basar -> bellekteki harita degil sunucunun haritasi gelir (Gorev 4, test 4.3).
5. Harita inerken baglanti kopar ya da oyuncu hemen baska kapidan gecer -> bosaltilmis onbellege eski harita geri yazilmaz (Gorev 4, test 4.4).

## Dosya duzeni

| Dosya | Is |
|---|---|
| `data/scenes.json`, `server/content/content.js` | sahne kaydi, kapali liste; `yerine` kalkar |
| `server/db/gecis.js` | kayitlarin tasinmasi, ilk giris mesajinin metni |
| `server/db/yedek.js` | veritabani yedegi (sunucu ve yonetim araci ortak) |
| `server/net/port.js` | port bos mu |
| `client/js/render/haritaOnbellek.js` | son dis haritayi bellekte tutmak |
| `tests/_harita.mjs` | testler icin acik sahnenin haritasi, kapisi, baslangici |

---

### Task 1: Sahne degisimi

Tasarim bolum 5 ve 7 (tapu memuru).

**Files:**
- Modify: `data/scenes.json`, `data/npcs.json:187`, `server/content/content.js` (`sahneleriAyir`), `server/db/database.js` (`denemeDbUyarisi` metni), `server/game/girisYeri.js` ve `server/game/spawns.js` (yalniz yorum), `server/index.js` (deneme gunluk satiri gerekiyorsa), `config/dunya-deneme.env`, `config/dunya-deneme-gece.env`
- Test: `tests/{bolge,kasaba-spawn,sinir,kapali,content,homestead,sandbox}.test.mjs`, `tests/_kapali.mjs`

**Interfaces:**
- Produces: `new Content(ROOT)` (parametresiz) `meadowbrook` kimligiyle `assets/maps/meadowbrook_ovasi.tmj`'yi verir. `sahneleriAyir(json, { denemeSahne })` ayni donus bicimi; `denemeSahne` artik her zaman istenen sahnenin kendi id'si.

- [ ] **Step 1: Testleri yeni duruma gore yaz.** Beklenenler:
  - `bolge` 6.1: `scenes.json`'da `meadowbrook_ovasi` id'li kayit YOK; `meadowbrook` kaydi tam olarak `{"id":"meadowbrook","name":"Meadowbrook","map":"assets/maps/meadowbrook_ovasi.tmj","default":true,"pvp":false,"dayLengthMin":48,"ambient":"meadow","sis":{"hucre":8,"genis":20,"yuksek":11}}`; `new Content(ROOT).defaultScene().map` buyuk harita, `sceneListTum`'da kucuk harita yok; iki env dosyasinda `DENEME_SAHNE` satiri yok, `PORT` (8096 / 8093) ve `DB_FILE=data/db/dunya-deneme.sqlite` ayni.
  - `kasaba-spawn` 5.4: `yerine` denetimleri silinir; yerine `sahneleriAyir` ile `DENEME_SAHNE=sinir_deneme` acilinca `denemeSahne === 'sinir_deneme'`, oteki sahneler ve kapali liste (sinir_deneme haric) degismez. 5.5-5.6 `new Content(ROOT)` ile kosar. 5.7: acik liste ayni 11 sahne, kapali liste `['darkwood','stonepass','mirefen','homestead','sinir_deneme']`, 44 satilik parsel var, kayitli konumda giris duzeltilmez.
  - `kapali` 2.3: `kapaliOzellikler` tam olarak `['fish_spot_swamp']`.
  - `content` 19e: konmus sayilan turler = `EXTRA_SPAWNS` + acik sahnelerin haritalarindaki spawn turleri (`tests/_kapali.mjs`'den yeni `acikSpawnTurleri(): Set<string>`).
  - `homestead`, `sandbox`: `kapaliDogrula` cagrilarindan `ozellikler: ['station_coach']` kalkar.
  - `sinir` 4.7: uyari yeni metinle; sessiz kalan ornekler arasinda iki env dosyasi (artik DENEME_SAHNE'siz).
- [ ] **Step 2: Kos, kaldigini gor.** `for t in bolge kasaba-spawn sinir kapali content; do node tests/$t.test.mjs | grep KALDI; done` -> her birinde yeni beklentiler KALDI.
- [ ] **Step 3: Uygula.**
  - `scenes.json`: `meadowbrook` kaydi yukaridaki gibi, `meadowbrook_ovasi` kaydi silinir, `kapaliOzellikler: ["fish_spot_swamp"]`, `_comment`'ten `yerine` satirlari kalkar, `kapaliOzellikler` aciklamasi "henuz hicbir acik haritada olmayan spawn turleri".
  - `sahneleriAyir`: `yerine` kodu ve hata denetimi silinir, JSDoc yenilenir.
  - `denemeDbUyarisi` metni (tek satir): `[deneme] UYARI: DENEME_SAHNE açık ama veritabanı asıl oyununki (${asil}). Giren her karakter deneme sahnesine konur ve orada kaydedilir. DB_FILE ile ayrı bir dosya verin (örnek: config/dunya-deneme.env).`
  - `npcs.json` tapu memuru: "Bedeli tek seferlik - kira değil, tapu." cumlesi -> "Bedelini bir kere ödersin, sonra haftalık küçük bir aidatı var. Aksatırsan arazi yıkıntıya döner."
  - env dosyalari: `DENEME_SAHNE` satiri ve ustundeki aciklama kalkar; bas aciklama "asil oyunla ayni harita, ayri kayit" der.
- [ ] **Step 4: Butun cevrimdisi testler.** `node onizleme/gece-ayar/cevrimdisi.mjs` -> 76 paketin hepsi gecer. Baska kalan paket olursa (or. `map`, `yasam`, `parsel-sus`, `giris`) beklentiyi yeni gercege gore duzelt; oyun kodunu testi gecirmek icin degistirme, supheliyse raporla.
- [ ] **Step 5: Sunucu acilisini dene** (kendi portun 8087, gecici `DB_FILE`): `[icerik]`/`[portal]` satirlarinda yeni uyari yok, `/status` cevap verir. Surecini PID'le kapat. Commit.

### Task 2: Kayitlarin tasinmasi

Tasarim bolum 6, 7 (ilk giris), 8.

**Files:**
- Create: `server/db/gecis.js`, `server/db/yedek.js`, `server/net/port.js`, `tests/gecis.test.mjs`
- Modify: `server/index.js`, `server/db/database.js` (`closeDatabase` ifade onbellegini bosaltir), `server/net/session.js` (WELCOME'dan sonra mesaj), `tools/admin.js`, `tools/admin-islemler.js`, `tests/run.mjs` (CEVRIMDISI: `['gecis', 'buyuk haritaya gecis - konum, sis, arazi, yedek, port, ilk giris mesaji']`), `tests/admin.test.mjs`

**Interfaces:**
- Consumes: Task 1'in `new Content(ROOT)`'u; `prep`, `tx`, `getDb` (`database.js`); `releasePlotToPool`, `logTransaction`, `getWorldState`, `setWorldState` (`repositories.js`); `encodeFog`, `decodeFog` (`shared/fog.js`).
- Produces:
  - `yedekAl(db, dosya, etiket): string` (yedegin tam yolu; ad `<dosya>.<etiket>-<YYYY-MM-DD-HH-MM-SS>.bak`; `VACUUM INTO ?` ile, boylece WAL'daki degisiklik de girer; hata firlatir)
  - `portuDene(port, host): Promise<void>` (doluysa `EADDRINUSE` kodlu hatayla reddeder, bos ise dinlemeyi kapatip cozer)
  - `KAYMA = { x: 546, y: 112 }`, `ESKI = { en: 64, boy: 48, sisHucre: 4 }`
  - `buyukHaritayaGec({ dosya, world, content, simdi = Date.now() }): null | { konum, baslangic, sis, iade, yedek }` (null: kayit eski haritanin degil)
  - `gecisMesajlari(karakter, gecis, yeniMi): string[]` (saf; 0, 1 ya da 2 satir)

- [ ] **Step 1: `tests/gecis.test.mjs`'i yaz.** Gecici klasor, gercek `World`/`Content`, veritabani eski surumun yazacagi satirlarla kurulur (tezgah satirlari kucuk haritadan: `pazar_01` 27,21 ...). Testler:
  - 2.1 `KAYMA`, iki haritanin ayni adli `door_*` zonlarinin farkindan hesaplanan degerle ayni (10 kapi, hepsi).
  - 2.2 Kucuk haritada baslangictan yurunen her karo (2599) kayinca buyuk haritada yurunur (`footRect` + `rectBlocked`; bkz. `onizleme/gecis/konum.mjs`).
  - 2.3 Konum: (488,376) -> (9224,2168); (100,100) -> (8836,1892); (1500,1900) -> (9224,2168); `updated_at` uc satirda da degismez.
  - 2.4 Dukkandaki (`indoor_smithy`) ve kapali sahnedeki (`darkwood`) karakterin satiri degismez; dukkandaki `girisYeri` ile iceride uyanir ve cikis kapisi onu buyuk haritadaki `from_indoor_smithy` noktasina koyar.
  - 2.5 Sis: eski maskede acik hucre (0,0) ve (7,5) -> yeni maskede yalniz merkez karolarinin (2+546, 2+112) ve (30+546, 22+112) dustugu hucreler acik; 1344 harflik yeni maske ve bozuk maske degismez.
  - 2.6 Ikinci cagri null doner, veritabani dokumu ayni. Tezgahi (573,133)'te olan veritabani -> null, yedek yok. Tezgahi eskiye donmus karisik kayitta (500,400) tasinir, (9300,2200) yerinde kalir.
  - 2.7 Kapali `homestead`'de sahipli `land`: akce +300, `owner_id` NULL, `plot_objects` satirlari (sandik `state`'i dahil) ayni, `transactions`'ta `grant`, `world_state` `iade` = `[{karakter, sahne:'homestead', parsel}]`; `plotOwnedBy` artik null. Sahipli `building` parseline dokunulmaz.
  - 2.8 Kiralik tezgah (suresi ileride), kiralik bina ve icindeki sandik: gecis + `loadPlots`/`loadBuilds`/`loadStalls`/`loadRentals` sonrasi ayni sahip, ayni icerik.
  - 2.9 Port dolu: `net` sunucusuyla bos bir port tutulur, `server/index.js` o porta ve eski kayitli gecici `DB_FILE`'a baslatilir -> cikis kodu 1, ciktida "PORT DOLU", veritabani dosyasinin ozeti ayni, `.bak` yok.
  - 2.10 Yedek: acilir, eski koordinatlari tasir. Yedek hedefi yazilamiyorsa (klasor yerine dosya) `buyukHaritayaGec` hata firlatir, satirlar ayni. Tasima ortasinda hata (or. `world_state`'e engel tetikleyici) -> butun satirlar eski.
  - 2.11 Bos veritabani: null, yedek yok. Tezgah satiri olmayan ama `meadowbrook`'ta karakteri olan kayit eski sayilir.
  - 2.12 `gecisMesajlari`: `updated_at < at` -> ["Meadowbrook büyüdü! Haritaya bakmak için M tuşuna bas."]; `iade`'deyse ikinci satir "Çayır Arazileri kapalı olduğu için oradaki arazin bırakıldı, 300 akçen geri verildi. Yapıların kayıtta duruyor. Kale'deki tapu memurundan yeni arazi alabilirsin."; `updated_at >= at`, `gecis` null ya da yeni karakter -> [].
  - 2.13 Uctan uca: `server/index.js` bos bir portta eski kayitla acilir, gunlukte tek `[gecis]` satiri, `/status` cevap verir; ikinci acilista `[gecis]` satiri yok.
- [ ] **Step 2: Kos, kaldigini gor.** `node tests/gecis.test.mjs` -> modul bulunamadi / KALDI.
- [ ] **Step 3: Uygula.**
  - `index.js` sirasi: `await portuDene(PORT, HOST)` -> `openDatabase` -> ... -> `kapaliSaatleriniIsle` -> `buyukHaritayaGec` -> `validatePlots`. "PORT DOLU" metni tek yerde durur, iki yol da onu yazar. Tasima hatasinda `\nGEÇİŞ HATASI:\n<mesaj>\nKayıtlar değişmedi.` ve varsa yedegin adi, `process.exit(1)`.
  - Eski kayit karari ve adimlar tasarim bolum 6'daki gibi; 2-5 tek `tx`.
  - `session.js`: `S2C.WELCOME`, envanter ve statlardan sonra her satir `S2C.CHAT { from: '', text, channel: 'system' }`; ilk satir ayrica `S2C.TOAST`.
  - Yonetim araci: `yedekAl` ortak koddan; konum sifirlama hedefi `admin-islemler.js`'te yeni `varsayilanBaslangic(kok): { sahne, x, y }` ile `scenes.json`'un `default` kaydindan.
- [ ] **Step 4: Kos.** `gecis`, `admin`, `giris`, `kapali`, `market`, `rentals`, `plots`, `build` ayni anda -> hepsi gecer. `admin`: `varsayilanBaslangic(ROOT)` buyuk haritanin `player_start` noktasini verir.
- [ ] **Step 5: Butun cevrimdisi testler, commit.**

### Task 3: Sunuculu testler

Tasarim bolum 9.

**Files:**
- Create: `tests/_harita.mjs`
- Modify: `tests/{economy,indoor,character,bazaar,landlord,fishing}.test.mjs`, `tests/run.mjs`

**Interfaces:**
- Produces: `acikHarita(id = 'meadowbrook'): { json, map: TiledMap, rel }`; `zon(ad, id = 'meadowbrook'): { x, y, width, height }`; `baslangic(): { x, y }` (px). `node tests/run.mjs --online --yalniz=fishing,economy` yalniz adi gecenleri kosar; bilinmeyen adda Turkce hata ve cikis kodu 1.

- [ ] **Step 1: `--yalniz` secenegi ve `_harita.mjs`.** `node tests/run.mjs --online --yalniz=yok` -> hata, kod 1.
- [ ] **Step 2: Koordinatlar.** Alti testte `meadowbrook.tmj` okumalari `_harita.mjs`'e gecer; `bazaar` ve `landlord`'daki sabit `x = 1024, y = 1056` `baslangic()` olur.
- [ ] **Step 3: `fishing`.** Olta yerleri `acikHarita().map.spawns` icinden `fish_spot_river`; kiyi karosu 4 komsudan yurunen. Kapali kestirmesi (`kapaliOzellik('fish_spot_river')`) kalkar. Testin oteki beklentileri ayni kalir.
- [ ] **Step 4: `economy` 13+.** Karakter kasabaya en yakin duraga konur (veritabanindan, oteki testlerin yaptigi gibi yeniden baglanarak) ve yeterli akcesi olur. Beklenenler: 13 durak gorunur; 14 uzaktan yolculuk `too_far`; 15 menu acilir; 16-17 hatlar bugunku bicimde, `city` hattinda 4 durak (binilen haric), hepsi `meadowbrook`, fiyat 3; `road` hatti bos ya da yok; 21 ucret 3 akce dusulur; 22 >100 px tasinir, sahne ayni; parasi yetmeyen yolcu `no_coins` alir (akce 0'a konarak gercekten sinanir). Karavan adimlari (23-24) silinir, yerine tek satir: baska acik sahnede durak yok.
- [ ] **Step 5: Once `--yalniz` ile degisenler, sonra tamami.** `node tests/run.mjs --online` arka planda -> 10/10 paket. Bir test oyunda gercek hata bulursa testi yumusatma, raporla. Commit.

### Task 4: Harita onbellegi ve kesif kaydi

Tasarim bolum 7.

**Files:**
- Create: `client/js/render/haritaOnbellek.js`, `tests/harita-onbellek.test.mjs`
- Modify: `client/js/main.js` (`loadScene`, `net.on('close')`), `client/js/render/renderer.js` (`setTilemap`), `server/game/explore.js`, `server/game/world.js` (`savePlayer`), `server/net/session.js` (`_onClose`), `tests/run.mjs`, `tests/sis.test.mjs`

**Interfaces:**
- Produces: `class HaritaOnbellek { constructor(yukle); async getir(adres, { indoor }): { map, tilemap }; bosalt() }` (`yukle(adres): Promise<{ map, tilemap }>`); `kesfiKaydet(player)` (`explore.js`), degisiklik yoksa yazmaz.

- [ ] **Step 1: Testler** (`yukle` sahte, sayac tutar):
  - 4.1 Ayni dis adres iki kez: `yukle` bir kez, ayni nesne doner. Baska dis adres: eskisinin yerine gecer, en cok bir harita tutulur.
  - 4.2 Ic harita: tutulmaz, her giriste yuklenir; dis haritanin `tilemap.invalidate()`'i bir kez cagrilir; donunce `yukle` cagrilmaz. Ayni dis adres art arda (at arabasi): `invalidate` cagrilmaz.
  - 4.3 `bosalt()` sonrasi ayni adres yeniden yuklenir. `main.js` `net.on('close')` `bosalt()`'i `running` denetiminden once cagirir.
  - 4.4 Yukleme surerken `bosalt()`: biten harita doner ama saklanmaz. Yukleme hatasi saklanmaz, sonraki cagri yeniden dener.
  - 4.5 `setTilemap` ayni `tilemap` ile ikinci kez: `nesneleriCoz` ve `izgaraKur` yeniden calismaz, listeler ayni; `CanliDunya` yeni kurulur.
  - 4.6 (`sis`) `world.savePlayer` acilan yeri yazar; degisiklik yoksa `saveExplored` cagrilmaz; kayittan sonra acilan hucre sonraki kayitta yazilir; `saveAll` (sunucu kapanirken) da yazar.
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** `loadScene` sirasi korunur: `world.applyFog` haritadan ONCE. Cizime hazir listeler `tilemapRenderer` nesnesinde durur.
- [ ] **Step 4: Olc.** `onizleme/gecis/kapi2.mjs` ornegiyle gercek istemcide (kendi sunucun, 8086/8087): dukkandan cikista karttan ayri bekleme normalde < 100 ms, 4 kat yavasta < 300 ms; ilk giris eskisinden yavas degil; 10 gir-cik sonrasi bellek birikmiyor. Sayilari rapora yaz.
- [ ] **Step 5: Butun cevrimdisi testler, commit.**

### Task 5: Prova ve belge

Tasarim bolum 9 (Prova) ve 10.

**Files:**
- Modify: `docs/CONTENT.md` (48, 49 ve deneme sunucusunu anlatan yerler), `docs/ARCHITECTURE.md:233-241`, `docs/DEPLOYMENT.md`
- Prova betikleri: `onizleme/gecis/` (git'te yok)

- [ ] **Step 1: Eski surumle gercek kayit.** `git archive 9aeeeaf` gecici klasore acilir (`node_modules` icin kok klasorunkine baglanti ya da `NODE_PATH`; ana calisma agacina dokunma). Eski surum 8087'de gecici veritabaniyla acilir; gercek tarayici oturumuyla kasabada yurunur, sis acilir, tezgah ve bina kiralanir, binada sandiga esya konur, bir oyuncu dukkanin icinde birakilir. Sunucu duzgun kapatilir; ayni yerin ekran goruntusu alinir.
- [ ] **Step 2: Yeni surum ayni veritabaniyla.** `[gecis]` satiri, `.bak` dosyasi; oyuncu ayni yerde (ekran goruntusu), tezgah ve bina onun, sandik dolu, sisin kasabasi acik, dukkandaki iceride ve kapidan dogru yere cikar, ilk giris mesaji bir kez; kasabadan ovaya yurunur; sayfa hatasi 0. Ikinci acilis sessiz.
- [ ] **Step 3: Eski `crocus.sqlite` KOPYASI** (bu calisma klasorundeki `data/db/crocus.sqlite`, yalniz okunup gecici klasore kopyalanir) yeni surumle acilir: hata yok, karakter kasabada.
- [ ] **Step 4: Geri donus provasi.** `DEPLOYMENT.md`'ye yazilacak adimlarla yedekten eski surume donulur ve oyuncu eski yerindedir; yeniden guncellenince yine dogru tasinir.
- [ ] **Step 5: Belge.** Tasarim bolum 10. Komutlar PowerShell; her komut provada calistirilmis olur. `npm run test:offline` ile belge/ozet testleri gecer. Commit.
