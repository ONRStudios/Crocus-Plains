# Buyuk Bolge 2. Asama (Yerler) Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buyuk bolgenin 33 bos acikligina, her biri Tiled'da duzenlenebilen ayri kucuk harita olan 33 yer koymak.

**Architecture:** ~77 yeni cizim `yer_nesne` setine girer. Her yer `assets/maps/yer/NN-ad.tmj` (40 x 28) dosyasidir; `gen-yerler` ilk surumu yazar ve kilitli `altlik_*` katmanlarini tazeler, `gen-bolge` dosyalari okuyup buyuk haritaya isler. Istemcide iki yeni gece halesi ve yarasalar vardir.

**Tech Stack:** Node 24, duz JS ESM, Tiled JSON, kendi `Tuval`/`pngYaz` cizim araclari. Yeni paket yok.

**Spec:** docs/superpowers/specs/2026-12-25-buyuk-bolge-yerler-design.md

## Global Constraints

- Yeni paket yok; cizimler yalniz bizim kodumuzdan. Depo herkese acik: sir ve kisisel bilgi yok.
- `assets/maps/meadowbrook.tmj`, `assets/tilesets/meadow_zemin.*`, `meadow_nesne.tsj`, `bolge_nesne.tsj` DEGISMEZ. `harita:carpisma:force`, `gen:meadowbrook:force` calistirilmaz.
- Cizimde ve araclarda `Math.random` yok; yalniz `hash()`. Ayni girdi ayni baytlari verir.
- Oyuncuya ve arac kullanana yazilan metin duzgun Turkce (ğüşıöç); kod yorumu ASCII Turkce. Test adlari ASCII Turkce.
- Stil: isik sol ustten, 1 px koyu kontur, dama gecis, yumusak yer golgesi. Karakter ~20 px genis.
- Yer penceresi 40 x 28 karo; yerin merkezi pencerenin (20, 16) kosesi. Setler: `meadow_nesne`, `bolge_nesne`, `yer_nesne`.
- Butceler: bir ekranda en cok 330 nesne; harita 24 MB ham, 2 MB gzip; acilis 1500 ms; uretim 20 sn (mevcut test sinirlari).
- Yer adi ve numara M haritasina ve buyuk harita dosyasina yazilmaz.
- Cevrimici test dosyasi tek basina calistirilmaz (8080'e gider). Tek dosya: `node tests/<ad>.test.mjs` yalniz cevrimdisi listedekiler icin. Toplu: `npm run test:offline`.
- Sunucu baslatilmaz, 8080/8098'e ve `data/db/crocus.sqlite`'a dokunulmaz. `onizleme/` git'te yoktur ve SILINMEZ.
- Commit iletisi kisa ASCII Turkce, sonunda `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Push yok. Ciplak `git stash` yok.

## Review Focus

Kullanici bu haritalari elle duzenleyecek; en olasi bes durum:

1. Topragi suya, kat duvarina ya da sinira boyar; nesneyi pencerenin disina tasir, buyutur ya da dondurur -> uretim durur, dosyayi, katmani ve kareyi soyler (Gorev 3, test 3.4).
2. Tiled'da katman bicimini CSV disina cevirir, haritayi buyutur ya da katman ekler -> anlasilir ileti, cokme yok (Gorev 3, test 3.5).
3. Tiled dosyayi kaydederken set siralarini ve `firstgid`'leri degistirir -> gid'ler set ADIYLA cozulur, altlik dogru kalir (Gorev 3, test 3.6).
4. Yagmur gece yarasalar disaridayken baslar -> yarasalar bir karede yok olmaz, solarak cekilir (Gorev 2, test 2.4).
5. Patikanin ustune fici koyar -> `npm test` yeri, nesneyi ve kareyi soyler (Gorev 4, test 4.2).

## Dosya duzeni

| Dosya | Is |
|---|---|
| `tools/dunya/yer/{ortak,tas,yikinti,ahsap,kemik,doga}.js` | cizimler (taslaktan tasinir) |
| `tools/dunya/yerNesneSeti.js`, `tools/gen-yer-nesne.js` | tablo, yazici |
| `assets/tilesets/yer_nesne.tsj`, `assets/sprites/dunya/*` | uretilen set |
| `client/js/canli/yarasa.js` | yarasalar |
| `tools/bolge/katman.js` | karo setlerini okuma ve zemin katmanlari (gen-bolge'den ayrilir) |
| `tools/bolge/yerTarif.js` | 33 yerin ilk kurulus tablosu |
| `tools/bolge/yer.js` | pencere hesabi, yer dosyasini cozme ve denetleme |
| `tools/gen-yerler.js`, `assets/maps/yer/*.tmj` | arac ve 33 dosya |

---

### Task 1: Yer cizimleri ve `yer_nesne` seti

**Files:**
- Create: `tools/dunya/yer/ortak.js`, `tas.js`, `yikinti.js`, `ahsap.js`, `kemik.js`, `doga.js` (kaynak: `onizleme/bolge/yerler/*.mjs`)
- Create: `tools/dunya/yerNesneSeti.js`, `tools/gen-yer-nesne.js`, `assets/tilesets/yer_nesne.tsj`, `assets/sprites/dunya/<ad>.png`
- Modify: `package.json` (`gen:yer-nesne`, `gen:yer-nesne:force`), `data/lights.json`, `tests/run.mjs` (CEVRIMDISI, `bolge-nesne`den sonra)
- Test: `tests/yer-nesne.test.mjs`

**Interfaces:**
- Consumes: `nesneSetiYaz(set, nesneler, { force, komut })`, `nesneDosyalari(n)` (nesneYaz.js); `renkKumesi` (maske.js); TABLO satiri bicimi `[ad, cizim, kare, ozellikler, maskeTuru?, maskeAyar?]` (bolgeNesneSeti.js:84'teki gibi `YER_NESNELER`'e cevrilir).
- Produces: `YER_NESNELER: [{ ad, ciz, kare, ozellik, maske?, maskeAyar? }]`; `KAPI_TASI_PARCALARI` ve `MEZAR_KAPI_PARCALARI`: `[{ ad, dx, dy, flipX? }]` (px, kapinin ayak ortasina gore); set adi `yer_nesne`; isik turu `cigdem`.

Taslaklar calisir durumda ve kullanici goruntulerini ONAYLADI: tasirken gorunus degismez. Yapilacak tek cizim isi: kesik kenarlar ve iki kapinin parcalanmasi. Ithalat yollari duzelir, `LISTE` kalkar, cizim fonksiyonlari disa verilir. `kopruB`/`kopruD` (yikikKopru 0 ve 1) ve kullanilmayan yardimcilar tasinmaz.

**Set tablosu.** `taban` degerleri taslagin ayak olcusunden cikarilmis baslangictir; cizime bakip birkac piksel duzeltilebilir (test 1.3 sinirlar). S = `soluk: true`.

| ad | taslak | ozellik |
|---|---|---|
| magara_agzi | tas:magara | `-56,-44,112,38` duvar S, canli yarasa |
| yarasa_kovugu | tas:kovuk | `-36,-28,72,24` duvar S, canli yarasa |
| maden_agzi | tas:maden | `-50,-38,100,32` duvar S, isik lantern, isikY -6, yuzey (fener maskesi) |
| ray, ray_dik | tas:ray, rayDik | yer |
| maden_arabasi | tas:araba | `-14,-14,28,11` alcak |
| dikilitas, dikilitas2 | tas:d0, d1 | `-12,-12,24,10`, `-14,-12,27,10` duvar |
| dikilitas_kirik | tas:d2 | `-13,-12,25,10` duvar |
| dikilitas_devrik | tas:d3 | `-25,-12,48,10` alcak |
| kapi_tasi_ayak | tas:kapiTasi'nin sol ayagi | duvar, taban ayagin eni x 10 px |
| kapi_tasi_ust | tas:kapiTasi'nin kapak tasi | tabansiz, engelsiz, S, derinlik 3 |
| sinir_tasi | tas:sinirTasi | `-13,-12,26,10` duvar |
| demir_damari, demir_damari_k | tas:damar, damarK | `-33,-24,66,20`, `-15,-14,30,11` duvar |
| yikik_kule | yikinti:kule | `-41,-40,82,34` duvar S |
| yikik_kulube | yikinti:kulubeYikik | `-46,-42,92,36` duvar S |
| harabe_arka | yikinti:evArka | `-54,-18,108,14` duvar S |
| harabe_yan, harabe_yan2 | yikinti:evYan, evYanS | `-7,-62,14,56` duvar |
| harabe_on, harabe_on2 | yikinti:evOn, evOnS | `-19,-12,38,10` alcak |
| harabe_doseme | yikinti:evZemin | yer |
| kuru_kuyu | yikinti:kuruKuyu | `-20,-18,40,14` govde |
| devrik_araba | yikinti:devrikAraba | `-38,-20,76,16` alcak |
| yel_degirmeni | ahsap:degirmen | 4 kare, kareMs 180, `-36,-34,72,28` duvar S, yuzey (bina: pencere) |
| oduncu_kulubesi | ahsap:oduncu | `-47,-42,92,34` duvar S, yuzey (bina: pencere), bacaX/bacaY bacanin agzi |
| agil_siginagi | ahsap:siginak | `-39,-26,78,20` duvar S |
| araba_duragi | ahsap:durak | `-38,-24,76,18` duvar S, isik lantern, isikY -6, yuzey (fener) |
| cadir_kirmizi, cadir_krem, cadir_deri | ahsap:cadirK, cadirKr, cadirD | `-31,-22,62,18` duvar S |
| yikik_kopru_k, yikik_kopru_g | ahsap:kopruK, kopruG | yer, yurunur, taban yalniz SAGLAM tahtalarin karolari |
| tomruk_istifi, kutuk_balta | ahsap:tomruk, balta | `-27,-18,52,14`, `-11,-10,22,8` alcak |
| yemlik | ahsap:yemlik | `-17,-11,34,9` alcak |
| saman_yigini | ahsap:saman | `-19,-16,39,13` duvar |
| yol_levhasi | ahsap:yolLevhasi | `-6,-8,12,6` govde |
| iskele, iskele_ucu | ahsap:iskele, iskeleUc | yer, yurunur, `-24,-48,48,32` |
| sandal | ahsap:sandal | tabansiz (suda) |
| sandal_delik | ahsap:sandalK | `-27,-16,53,12` alcak |
| balik_askisi | ahsap:balikAskisi | `-23,-9,46,7` alcak |
| oturak_kutuk | ahsap:oturak | `-15,-12,30,8` alcak |
| kamp_atesi | ahsap:ates | 4 kare, kareMs 130, `-12,-14,24,11` alcak, isik firepit, isikY 6, yuzey (fener: alev) |
| deri_germe | ahsap:deri | `-17,-9,34,7` alcak |
| kirik_cit | ahsap:c0 | `-8,-9,16,8` alcak |
| kirik_cit2, kirik_cit3 | ahsap:c1, c2 | tabansiz (ustunden gecilir) |
| dev_iskelet | kemik:iskelet | `-72,-20,120,16` alcak S |
| dev_kafatasi | kemik:kafa | `-44,-32,88,27` duvar S |
| kemik | kemik:kemik | yer |
| anit_mezar | kemik:anit | `-40,-40,80,35` duvar S |
| adak_heykeli | kemik:heykel | `-20,-20,40,16` duvar S, isik cigdem, isikY -6, yuzey (fener: cicek) |
| mezar_kapi_direk | kemik:kapi'nin sol diregi | duvar |
| mezar_kapi_kemer | kemik:kapi'nin kemeri | tabansiz, engelsiz, S, derinlik 3 |
| demir_cit, demir_cit2 | kemik:dc0, dc1 | `-16,-10,32,8` alcak |
| demir_cit_dik | kemik:dcd | `-3,-33,6,32` alcak |
| mezar_tasi, mezar_tasi2, mezar_tasi3, mezar_tasi4 | kemik:m0, m1, m2, m3 | `-11,-9,21,7` alcak |
| kilicli_tas | kemik:kilic | `-14,-12,30,9` alcak |
| dev_mese | doga:devMese | 3 kare, sallan agac, `-26,-16,52,13` govde S, canli yaprak, yuzey (agac) |
| devrik_dev_agac | doga:devrikAgac | `-82,-28,162,22` govde S |
| kargali_agac | doga:karga | 2 kare, kareMs 700, `-9,-9,19,7` govde S |
| korkuluk | doga:korkuluk | `-7,-8,14,6` alcak |
| bugday, bugday2 | doga:bugday, bugday2 | 3 kare, sallan ot, egilir, tabansiz |
| balkabagi | doga:balkabagi | `-8,-9,16,7` alcak |
| bostan_yabani | doga:bostan | yer |
| sepet_kovan, kutu_kovan | doga:sepet, kutuK | `-12,-11,24,9` alcak, ari |
| gecit_diregi | doga:gecit | `-5,-7,6,5` alcak |
| tas_bank | doga:tasBank | `-19,-12,38,9` alcak |

`data/lights.json` types sonuna: `{ "id": "cigdem", "name": "Çiğdem Işığı", "radius": 64, "color": "#c9b2ff", "weatherProof": true }`.

- [ ] **Step 1: Testi yaz** (`tests/yer-nesne.test.mjs`; kalip `tests/bolge-nesne.test.mjs`, ayni `ok`/`hepsi` yardimcilari):
  - 1.1 tablo ve tsj adlari yukaridaki 77 adla birebir; adlar `meadow_nesne` ve `bolge_nesne` ile cakismaz.
  - 1.2 her karonun resmi var, genislik `kare`ye bolunur, olcu tsj ile ayni; `*.yuzey.png` yalniz `yuzey` olanda.
  - 1.3 `taban` olanda `engel` (ENGEL_TURLERI) ya da `yurunur` var; taban resmin icinde; `yurunur` olmayanda tabanin sol ve sag ucu, resmin alt 20 satirindaki opak pikselin (alfa 255) ucundan en cok 4 px disarida.
  - 1.4 isik: `isik` turu lights.json'da var; isigin karesi (`x, y - isikY`; nesne tam karo kosesinde ve yarim karo kaymis iki konumda) nesnenin kendi `duvar` tabaninda degil; `emitKumeleri` (gece.js) ilk karede `maden_agzi`, `araba_duragi`, `kamp_atesi`, `adak_heykeli` icin tam 1, `yel_degirmeni`, `oduncu_kulubesi` icin en az 1 kume verir; `yikik_kule`, `yikik_kulube`, `harabe_arka`, `anit_mezar`'da `yuzey` yok.
  - 1.5 kenarda kesik piksel yok: resmin (her karenin) sol, sag ve ust kenar sutununda alfa 255 piksel yok; istisna `ray, ray_dik, harabe_doseme, iskele, iskele_ucu, yikik_kopru_k, yikik_kopru_g, demir_cit, demir_cit2, bugday, bugday2`.
  - 1.6 kapilar: `KAPI_TASI_PARCALARI` ve `MEZAR_KAPI_PARCALARI` ile kurulan kapi, ortasi karo cizgisindeyken, ayak satirinda en az 2 yan yana bos karo birakir; ust parcanin tabani ve engeli yok.
  - 1.7 iskele: `iskele` tabani ayak karo cizgisindeyken 3 x 2 karo; `yikik_kopru_*` tabanindaki her karonun merkezi opak tahta pikseli.
  - 1.8 bugday yuksekligi en cok 18 px. 1.9 ikinci uretim diskteki ile ayni bayt; kaynakta `Math.random` yok; `--force` yoksa yazmaz.
- [ ] **Step 2: Kos, kaldigini gor.** `node tests/yer-nesne.test.mjs` -> modul bulunamadi hatasi.
- [ ] **Step 3: Cizimleri tasi**, sikistirilmis uzun satirlari (200 karakterden uzun) okunur bol, her fonksiyona bir satir ASCII aciklama birak. Tasima sirasinda gorunus degismedigini taslakla piksel karsilastirmasi ile dogrula (kenar pay eklenenler ve iki kapi haric); sonucu rapora yaz.
- [ ] **Step 4: Kesik kenarlari ac:** tuvali genislet, ayak ortasi (alt orta) yerinde kalsin. Kapilari ayak + ust olarak ayir; parcalar kurulunca bugunku kapiyla ayni gorunsun.
- [ ] **Step 5: Tablo, yazici, npm komutlari, isik turu.** `gen-yer-nesne.js --onizleme` -> `onizleme/bolge/yer-nesne-onizleme.png` (butun set cim uzerinde, kapilar kurulu, 2 kat). Uret: `npm run gen:yer-nesne`.
- [ ] **Step 6: Onizlemeye BAK** (Read ile), kesik, havada duran ya da yanlis olcekli cizim varsa duzelt.
- [ ] **Step 7: Kos, gectigini gor.** `node tests/yer-nesne.test.mjs` hepsi GECTI; `npm run test:offline` yesil.
- [ ] **Step 8: Commit.** `Yer nesneleri: 77 cizim, yer_nesne seti, cigdem isigi`

---

### Task 2: Ates ve cicek halesi, yarasalar

**Files:**
- Modify: `shared/canliCizim.js`, `tools/dunya/canli.js` (uc cizim), `client/js/render/renderer.js:1083`, `client/js/canli/zaman.js` (TAVAN), `client/js/canli/dunya.js` (sistem listesinin SONU, `akis(18)`)
- Create: `client/js/canli/yarasa.js`, `assets/sprites/canli/{kor_isik,cigdem_isik,yarasa}.png` (`npm run gen:canli`)
- Test: `tests/canli-yarasa.test.mjs` (CEVRIMDISI listesine, `canli-gece`den sonra), `tests/canli-gece.test.mjs` (hale)

**Interfaces:**
- Consumes: `isik` turleri `firepit`, `cigdem`; `canli: 'yarasa'` ozellikli nesne (Gorev 1). `atesVakti`, `KaynakIzgara`/`Kumeler`/`Kadro`, `tohumluRng`, `kutuda`.
- Produces: `export class Yarasalar { constructor({ nesneler, map, rng }); adim(tSn, b); topla(L, tSn, b) }`; `export const yarasaVakti = (ortam) => boolean`; `export const YARASA_KAYNAK = 6`; `TAVAN.yarasa = 12`.

Kurallar:
- `_drawParilti`: `n.isik` turune gore ad: `firepit` -> `kor_isik` (turuncu, `#ff9a3c` ailesi), `cigdem` -> `cigdem_isik` (mor, `#c9b2ff` ailesi), digerleri `fener_isik`. Yeni iki hale `fener_isik` ile ayni olcu ve ayni dusus egrisi; `titreme` aynen.
- Yarasa cizimi 2 kare (kanat yukari/asagi), en cok 14 x 9 px, soluk mavi-gri; `L.gece`ye konur (perdenin ustunde), `delik` ACMAZ, alfa en cok 0,8.
- Kaynak: `(n.x, n.y - n.h * 0.35)`. Kaynak basina 6 yarasa, ekranda en cok 12. Her yarasa agizdan cikar, 40-110 px cevrede zikzakli doner, geri girer, 3-9 sn iceride kalir; cikista ve giriste 0,4 sn belirir/solar. Konum olay zamanindan t'nin kapali fonksiyonu (kare hizindan bagimsiz); her yarasanin kendi rng'si.
- `yarasaVakti`: `atesVakti(ortam) && !ortam.yagis`. Vakit bitince disaridaki yarasa en cok 0,6 sn'de solar; vakit gelince kademeli cikar (hepsi ayni anda degil).
- Kaynak gorus + 128 px'ten uzaksa uyur (kare basina is yok).

- [ ] **Step 1: Testi yaz:**
  - 2.1 `_drawParilti`: ayni kurulumla (canli-gece.test.mjs'teki sahte ctx) `isik: 'lantern'` -> `fener_isik`, `'firepit'` -> `kor_isik`, `'cigdem'` -> `cigdem_isik`; isiksiz bina `pencere_isik`.
  - 2.2 gece, kuru, disari: 60 sn'de kaynak basina en cok 6 farkli yarasa, ekranda hicbir an 12'den cok degil, 3 kaynakla da; her parca kaynaktan en cok 130 px uzakta; ardisik 1/60 sn karelerinde konum 6 px'ten cok atlamaz.
  - 2.3 gunduz, yagmurda ve ic mekanda (`disari: false`) hic yarasa yok; `L.delik` hep bos.
  - 2.4 disaridayken yagis baslar: sonraki karede en az biri hala gorunur, 0,6 sn sonra hicbiri; yagis bitince geri gelirler.
  - 2.5 30 ve 144 fps'te ayni tohumla ayni t'de ayni konumlar (1e-6). 2.6 kaynak uzaktayken `L.gece` bos; yaklasinca hata yok.
- [ ] **Step 2: Kos, kaldigini gor.** `node tests/canli-yarasa.test.mjs`
- [ ] **Step 3: Uygula**, `npm run gen:canli` (yalniz yeni uc dosya yazilir; eskiler "atlandi").
- [ ] **Step 4: Kos.** `node tests/canli-yarasa.test.mjs`, `node tests/canli-gece.test.mjs`, `npm run test:offline` yesil. `git status` yalniz beklenen dosyalari gosterir.
- [ ] **Step 5: Commit.** `Gece: ates ve cigdem halesi, yarasalar`

---

### Task 3: Yer haritalari ve `gen:yerler`

**Files:**
- Create: `tools/bolge/katman.js`, `tools/bolge/yerTarif.js`, `tools/bolge/yer.js`, `tools/gen-yerler.js`, `assets/maps/yer/*.tmj` (33)
- Modify: `tools/gen-bolge.js` (katman.js'e ayirma, `araziHazirla`, `yapiNesneleri` disa verilir), `tools/bolge/arazi.js` (`araziKur` ikinci parametre), `tools/bolge/tarif.js` (merkezler, `bati_yolu`), `package.json` (`gen:yerler`), `tests/bolge.test.mjs` (yalniz 6.2), `tests/run.mjs`
- Regenerate: `assets/maps/meadowbrook_ovasi.tmj` (`npm run gen:bolge:force`; yalniz tarif degisikligi)
- Test: `tests/yerler.test.mjs`

**Interfaces:**
- Consumes: `yer_nesne` seti, `KAPI_TASI_PARCALARI`, `MEZAR_KAPI_PARCALARI` (Gorev 1); taslak kurulus `onizleme/bolge/yerler/yerler.mjs` (adlar Gorev 1 tablosundaki yeni adlara cevrilir).
- Produces:
  - `katman.js`: `setleriOku(adlar) -> { ilkGid: {ad: n}, tilesets, karolar: Map<ad, { set, id, gid, w, h }> }`; `zeminVerileri(arazi, ilkGid, parca) -> { cim, acik_cim, doga, yol, tas_yol, kum, su, derin, yukselti, sinir }` (gid dizileri, bugunkuyle ayni).
  - `araziKur(tarif, toprakIsle)`: `toprakIsle?.({ W, H, kose, sinir, yukselti })`, `kose` uzerinde degisiklik yapabilir; `kilit`, `yolYakin` ondan SONRA hesaplanir.
  - `araziHazirla({ yersiz = false } = {})` (Gorev 3'te iki halde de ayni sonuc; Gorev 4 yerleri ekler).
  - `yer.js`: `YER_W = 40`, `YER_H = 28`, `yerKosesi(yer) -> { x, y }` (= merkez - 20, - 16), `yerDosyasi(no) -> '03-kule.tmj'`, `yerCoz(tmj, yer, arazi) -> { toprak: [{ x, y, harf: 'p' | 's' }], nesneler: [{ no, ad, x, y, flipX, properties? }], sorunlar: string[] }` (x, y buyuk haritada KARO), `yerleriOku(klasor, arazi, yerler = TARIF.yerler) -> { toprak, nesneler }` (sorun ya da eksik dosya varsa hepsini tek hatada sayar, atar).
  - `yerTarif.js`: `YER_TARIFI: { [no]: { dosya: 'kule', yol: [[dx, dy, rx, ry]], nesne: [[ad, dx, dy, flipX?]] } }`.

**Merkezler** (`tarif.js` YERLER; fotograftan gelen deger yerine karo): 1 (149,17), 5 (531,483), 10 (203,145), 11 (144,134), 21 (580,262), 22 (676,274), 23 (719,372), 24 (300,565), 33 (170,256). `bati_yolu` sonuna `[407, 393]` eklenir. `sigGecit`, `yikikKopru` ve baska yol degismez.

**Dosya adlari:** 01-magara 02-kamp 03-kule 04-degirmen 05-yikik-kopru 06-eski-ev 07-ari-kovanlari 08-iskelet 09-kafatasi 10-dev-mese 11-iskele 12-maden 13-oduncu 14-tas-cember 15-sinir-tasi 16-devrik-araba 17-kuru-kuyu 18-kargali-agac 19-coban-agili 20-cicek-tarlasi 21-araba-duragi 22-korkuluklu-tarla 23-mezarlik 24-sig-gecit 25-yikik-kulube 26-demir-damari 27-adacik 28-mezar-tasi 29-yarasali-kovuk 30-eski-bostan 31-avci-kampi 32-devrik-agac 33-sandal.

**Harita dosyasi:** 40 x 28, CSV (duz dizi), setler buyuk haritayla ayni sirada + `yer_nesne`, `source` = `../../tilesets/<ad>.tsj`. Katman sirasi: `altlik_cim, altlik_acik_cim, altlik_doga, altlik_yol, yol, altlik_tas_yol, altlik_kum, kum, altlik_su, altlik_derin, altlik_yukselti, altlik_sinir, altlik_nesneler, nesneler`. `altlik_*` katmanlari `"locked": true`; icerik yersiz arazinin (`araziHazirla({ yersiz: true })`) o penceresi, `altlik_nesneler` = penceredeki `yapiNesneleri`. Taslaktaki `yol` elipsleri yalniz `g` ve `a` koseleri boyar (kural `sahne.mjs`: `<= 0.8 + hash(a, b, 5) * 0.5`). Nesne pikseli tam sayi: `Math.round((20 + dx) * 16) - Math.floor(w / 2)`.

**yerCoz kurallari** (her sorun `yer/03-kule.tmj "yol" katmanı 12,7: ...` bicimindedir):
- `yol`: yalniz `bolge_zemin` "toprak_yol" karolari; `kum`: yalniz `meadow_zemin` "kum" karolari; baska karo sorundur. Kose biti karodan okunur.
- Kose harfi `w`/`d` ise sorun ("suyun üstü boyanamaz"). Boyanan karede `yukselti >= 0` ya da `sinir >= 0` ise sorun. `yol` + `s` kosesi: 8 komsusunda `w`/`d` varsa sorun ("kıyıda kum kalmalı"), yoksa `p`. `yol` + `t`/`p`, `kum` + `t`/`s`: degisiklik yok. Geri kalan `yol` -> `p`, `kum` -> `s`. Ayni koseye ikisi de boyanirsa `kum` kazanir.
- `nesneler`: gid'siz nesne, uc nesne seti disindaki karo, ayagi pencere disinda (0 <= x <= 40, 0 < y <= 28 degil), olcusu karosundan farkli ya da `rotation` 0 degil: sorun. Nesnenin kendi `properties`'i aynen tasinir.
- Yanlis olcu, `infinite`, dizi olmayan `data` (ileti: "Tiled'da Map > Map Properties > Tile Layer Format: CSV yapın"), `altlik_*`, `yol`, `kum`, `nesneler` disinda katman (grup dahil): sorun. Eksik `yol`/`kum`/`nesneler` katmani bos sayilir.
- gid -> (set, yerel id) dosyanin KENDI `tilesets` listesinden, set adi `source` dosya adindan bulunur.

**gen-yerler:** dosya yoksa `YER_TARIFI`nden yazar (`+ yazıldı:`). Varsa yalniz `altlik_*` katmanlarini tazeler (`~ altlık tazelendi:`), gid'leri dosyanin kendi `firstgid`'lerine cevirir (eksik set sona eklenir), `yol`, `kum`, `nesneler` ve taninmayan katman nesneleri oldugu gibi kalir; hicbir sey degismediyse dosyaya dokunmaz (`- değişmedi:`). Okunamayan dosya `!` ile soylenir, cikis 1, obur dosyalar islenir. `--hedef <klasör>` testler icin. `--force` YOK (verilirse hata: "bu aracın --force seçeneği yok; ilk sürümü istiyorsanız dosyayı başka yere taşıyın").

- [ ] **Step 1: Ayirma, davranis degismeden.** `katman.js`, `araziKur(tarif, toprakIsle)`, disa verilenler. Dogrulama: `node tests/bolge.test.mjs` "6.9 commitli dosya guncel" GECTI (harita baytlari ayni). Commit: `Bolge ureteci: karo setleri ve zemin katmanlari ayri modulde`
- [ ] **Step 2: Tarif degisikligi.** Merkezler ve `bati_yolu`; test 6.2'yi degistir: her yer icin merkeze en cok 6 karo uzakta `varilir` bir kare var (adacik haric). `npm run gen:bolge:force`, `node tests/bolge.test.mjs` yesil. Commit: `Bolge tarifi: dokuz yer tasindi, bati yolu magaraya uzadi`
- [ ] **Step 3: Testi yaz** (`tests/yerler.test.mjs`; gecici dosyalar yalniz `fs.mkdtempSync(os.tmpdir()/yerler-)` altinda, sonunda silinir):
  - 3.1 33 dosya, adlar tablo ile ayni; olcu, katman sirasi, `locked`; `yerCoz` hepsinde sorunsuz ve `nesneler` bos degil; commitli dosyalar guncel (araci `--hedef` ile bos klasore kos, bayt esit).
  - 3.2 pencereler bolgenin icinde, birbirine, kasaba parcasina ve parsellere binmez.
  - 3.3 `YER_TARIFI`ndeki her nesne dosyada yerinde; kapilar parca parca (`kapi_tasi_ayak` x2 + `kapi_tasi_ust`, `mezar_kapi_direk` x2 + `mezar_kapi_kemer`).
  - 3.4 bozuk girdi, her biri ayri `sorunlar` satiri ve dogru katman + kare: suya `yol`; kat duvarina `yol`; kiyi kumuna `yol`; `yol` katmanina `meadow_zemin` karosu; pencere disina nesne; buyutulmus nesne; dondurulmus nesne; gid'siz dikdortgen. Tas yola denk gelen `yol` sorun degil.
  - 3.5 `data` metin (base64), `width: 50`, `infinite: true`, yabanci katman, grup katmani, eksik dosya: `yerleriOku` atar, ileti dosya adini tasir; birden cok sorun tek iletide.
  - 3.6 `tilesets` sirasi ters cevrilip gid'ler ona gore yeniden numaralanmis bir kopya `yerCoz`den ayni sonucu verir; `gen-yerler` o kopyada altligi dogru karolarla tazeler.
  - 3.7 el emegi: kopyada `nesneler`e nesne, `yol`a karo ekle, `altlik_su`yu boz, arac kos: uc kullanici katmani JSON olarak ayni, altlik duzelmis; ikinci kosu dosyaya dokunmaz (mtime). `--force` cikis 1.
- [ ] **Step 4: Kos, kaldigini gor**, sonra uygula: `yer.js`, `yerTarif.js`, `gen-yerler.js`; `npm run gen:yerler`.
- [ ] **Step 5: Kos.** `node tests/yerler.test.mjs`, `npm run test:offline` yesil.
- [ ] **Step 6: Commit.** `Yer haritalari: 33 kucuk Tiled haritasi ve gen:yerler`

---

### Task 4: Yerler buyuk haritada, belge

**Files:**
- Modify: `tools/gen-bolge.js` (`SETLER` sonuna `yer_nesne`; yer topragi ve nesneleri; `--yerler <klasor>`; dosya basindaki aciklama), `tests/bolge.test.mjs` (istisnalar), `docs/CONTENT.md` (50. bolum, 49'da guncelleme), `tests/run.mjs`
- Regenerate: `assets/maps/meadowbrook_ovasi.tmj`
- Test: `tests/bolge-yerler.test.mjs`

**Interfaces:**
- Consumes: `yerleriOku(klasor, arazi)`, `araziKur(tarif, toprakIsle)`, `yerKosesi`, `YER_TARIFI` (Gorev 3).
- Produces: `araziHazirla({ yersiz })`: `yersiz` degilse yerlerin topragi islenmis arazi; `yerNesneleri(klasor?) -> [{ no, ad, x, y, flipX, properties? }]` (gen-bolge.js'ten disa); `bolgeKur(parcaDosyasi, yerKlasoru)`.

Kurallar: toprak `toprakIsle` icinde `kose`ye yazilir. Nesne sirasi `parca, yapi, kasaba, yer, bitki`; yer nesneleri `kurulu`ya girer (resim alanlari bitkilere kapanir). Bitkilerin payi ve `YER_BOSLUK` degismez. Eksik ya da sorunlu yer dosyasi: cikis 1, hicbir sey yazilmaz.

- [ ] **Step 1: Testi yaz** (`tests/bolge-yerler.test.mjs`):
  - 4.1 her yer dosyasinin her nesnesi buyuk haritada kaymis yerinde, ayni yon ve ozelliklerle; sayi esit; topragin her kosesi haritada yol.
  - 4.2 yol acikligi: kati yer nesnesinin (`tabanPx`, `yurunur` degil) hicbir taban karesi, `yolEgrileri(TARIF)` noktalarina 1 karodan yakin degil; istisna yalniz `kapi_tasi_ayak`, `mezar_kapi_direk`. Ileti: `16 devrik_araba 104,300 -> patika_ova`.
  - 4.3 varilir (meydandan): her binanin onu (yikik_kule, yel_degirmeni, oduncu_kulubesi, agil_siginagi, araba_duragi, magara_agzi, maden_agzi, yarasa_kovugu, yikik_kulube, anit_mezar ayaginin bir alt satiri), harabenin ici (doseme karesi), agilin, tarlanin (22) ve mezarligin ici, tas cemberin sunagi, iki kapinin altindaki iki kare; kapinin kareleri kapatilinca mezarlik icine varilmaz.
  - 4.4 iskele: tahtalari varilir ve altinda su var, iki yanindaki su yurunmez. Yikik kopru: iki ucun saglam tahtalari kendi kiyisindan varilir; iki ucun arasindaki en az 4 satir yurunmez.
  - 4.5 isik (`lightsFromMap`): 2 `firepit`, 1 `cigdem`, `lantern`lar maden ve durakta; isigin karesi haritada `duvar` degil.
  - 4.6 hicbir bitkinin ayagi yer nesnesinin resim kutusunda degil; yer nesnesinin taban karesine binen bitki yok; adacik disinda yer nesnelerinin olusturdugu kapali cep yok.
  - 4.7 arac: `--yerler` ile eksik dosyada ve yabanci katmanda cikis 1, Turkce ileti, hedef yazilmaz; kopyada tasinan bir nesne ciktida yeni yerinde.
  - 4.8 CONTENT.md 50: 33 dosya adi ve `yol`, `kum`, `nesneler`, `altlik_` geciyor.
- [ ] **Step 2: Kos, kaldigini gor.** `node tests/bolge-yerler.test.mjs`
- [ ] **Step 3: Uygula**, `npm run gen:bolge:force`.
- [ ] **Step 4: `tests/bolge.test.mjs` istisnalari.** `yeniler` yer nesnelerini DISLAR (`yerNesneleri()` ile, ad + konum); 7.1 fener, 7.2, 7.4, 7.6 boylece bitki ve kasabada aynen kalir. Hicbir esik gevsetilmez. Kalan her KALDI once yerlesimde aranir: `yerTarif.js`teki sayiyi duzelt, o yerin dosyasini sil, `npm run gen:yerler`, `npm run gen:bolge:force` (kullanici henuz elle duzenlemedi; bu serbestlik yalniz bu gorevde). Testte degisiklik gerekiyorsa nedenini rapora yaz.
- [ ] **Step 5: Goruntulere BAK.** Her yer icin `npm run gen:bolge -- --pencere <kose x>,<kose y>,40,28` (birden cok `--pencere` tek kosuda) ve `onizleme/bolge/yerler/yerler-*.png` ile karsilastir: eksik nesne, ustune binen agac, havada duran parca, kesik yol. Duzelt.
- [ ] **Step 6: Belge.** CONTENT.md 50 "Yerler: 33 küçük harita": tablo (no, dosya, merkez, ne var), bir yeri degistirme adimlari (`assets/maps/yer/03-kule.tmj` ac, duzenle, kaydet, `npm run gen:bolge:force`, `npm test`), katman tablosu, altlik neden kilitli, hata iletileri ve cozumleri, ilk surume donme (dosyayi tasi, `npm run gen:yerler`), yeni yer ekleme (tarif.js `YERLER`, `yerTarif.js`, iki komut), arazi degisince `npm run gen:yerler`, gece isigi ve yarasa ozellikleri. 49'da yerlerin bos oldugunu soyleyen kisimlar guncellenir.
- [ ] **Step 7: Kos.** `node tests/bolge-yerler.test.mjs`, `node tests/bolge.test.mjs`, `npm run test:offline` yesil.
- [ ] **Step 8: Commit.** `Buyuk bolge: 33 yer haritada, belge`

---

### Task 5: Gece isigi dithering, kendi golgesinde kalan nesneler

Tasarim: `docs/superpowers/specs/2026-12-26-isik-dithering-design.md` (formuller ve olcut orada, baglayici).

**Files:**
- Create: `client/js/render/isikResmi.js`
- Modify: `client/js/render/renderer.js` (`_punchLight`, `_isiklariIsle`, `_drawLight`, `_golgeBilgisi`, `_drawLitFaces`, `YUZ_ONU`), `shared/constants.js` (aciklamalar), `shared/nesne.js` (`yuzOnu`), `docs/CONTENT.md` ("Isik" tablosu, 39. bolumdeki yuz isigi, 50. bolumde gerekirse), `tests/run.mjs`; davranisi degisen eski testler
- Test: `tests/isik-dither.test.mjs` (cevrimdisi listeye)

**Interfaces:**
- Produces: `isikResmi.js`: `BAYER4` (16 esik, 0..1 arasi, her biri bir kez), `isikAlfasi(d, r, esik)` (`esik` null: puruzsuz) `-> 0..1`, `isikResmi(r, { puruzsuz }) -> canvas` (kenar `2r`, onbellekli, tavanli). `shared/nesne.js`: `yuzOnu(n, opakMi, karo = 16) -> px` (ayaktan ornek satirina; en az 1). `_drawLitFaces(lc, list, timeMs, guc, isiklar, kaynak = this.lightCanvas)`.

- [ ] **Step 1: Testi yaz** (`tests/isik-dither.test.mjs`; sahte tuval `tests/_sahte-tuval.mjs`):
  - 5.1 `isikAlfasi`: d >= r'de 0; merkezde `1 - 0.66^5`; her d icin 16 esigin ortalamasi, puruzsuz degere en cok 0.03 uzak; esik buyudukce alfa azalmaz ya da artmaz (tek yonlu); yalniz basamak degerleri cikar.
  - 5.2 `isikResmi(r)`: ayni r ayni tuval; kosegen ve eksende d >= r pikseller bos; komsu iki basamak arasinda satirda en az iki kez deger degisir (halka cizgisi degil nokta); onbellek tavani asilmaz.
  - 5.3 iki duran isigin noktalari ayni dunya izgarasinda: merkezleri 1, 2, 3 px kaymis iki isikta ayni dunya pikselinin esigi ayni. Kamera kayinca duran isigin deseni dunyada yerinde kalir.
  - 5.4 golge: cokgenin disina isik tasmaz; duran isik ikinci kareden sonra kirpilmadan tek kopyayla cizilir; carpisma surumu, yaricap ya da yer degisince saklanan resim yenilenir; yuruyen isikta karede yeni tuval kurulmaz.
  - 5.5 titreme parlaklikta: farkli zamanlarda cizilen isigin kapladigi pikseller ayni, silinen karanlik en cok `2 x LIGHT_FLICKER` oraninda farkli ve hic tam gucu asmaz; metin kimlikli isik (`fire123`) da cizilir (eski NaN hatasi).
  - 5.6 yuzler puruzsuz maskeden: isigin onunde duran duz renkli genis nesnenin yuzunde bir satirdaki komsu sutunlar arasi fark 0.02'yi gecmez; isik yokken ikinci maske kurulmaz; karede kirli okuma sayisi (`SAYAC.kirli`) eskisinden cok degil.
  - 5.7 `yuzOnu`: ayak karo sinirinda -> 1; ayak karonun 13. pikselinde ve taban karosu opak -> bir alt karonun ilk satiri; taban karosu isigi kesmiyorsa -> 1; aynali nesne; tabansiz nesne -> 1. Haritada: `meadowbrook_ovasi`'nda onune 40 px guneye isik konan `cadir_deri`, `cadir_krem`, `mezar_kapi_direk` (dosyada varsa) aydinlanir.
- [ ] **Step 2: Kos, kaldigini gor.** `node tests/isik-dither.test.mjs`
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Goruntu ve hiz.** 8096'daki deneme sunucusu bu klasoru sunar (acik; kapatma, yeniden baslatma). `node onizleme/isik-dither/cek.mjs` benzeri gorunmez Chrome betigiyle kamp, meydan, oduncu, mezarlik, avci kampi (343,430) goruntulerine BAK: halka cizgisi, dikey cizgi, soluk renk, karanlik kalan nesne yok. Hiz: tasarimdaki olcut, eski cizim `git show 36ea61b:client/js/render/renderer.js`'ten sayfaya geri konarak. Olcut tutmuyorsa once nedenini olc (hangi cagri), sonra duzelt; yine tutmuyorsa DONE_WITH_CONCERNS ve sayilar.
- [ ] **Step 5: Belge ve eski testler.** Davranisi bilerek degisen eski test satirlari guncellenir (esik gevsetilmez), her biri raporda gerekcesiyle.
- [ ] **Step 6: Kos.** `node tests/isik-dither.test.mjs`, `npm run test:offline` yesil.
- [ ] **Step 7: Commit.** `Gece isigi: halka yerine dithering, kendi golgesinde kalan nesneler aydinlanir`

---

## Gorevlerden sonra (yoneten oturum)

Tam `npm test`; deneme sunucusunda gunduz ve gece gezinti (`onizleme/bolge/olcum/yuru.mjs`); kare maliyeti: kamp, degirmen, tarla, mezarlikta ayni sayfada yer nesneleri acik/kapali A/B, gunduz ve gece en cok 1,3 kat; butun dal denetimi; kullaniciya goruntuler. Main'e yalniz kullanici isteyince.
