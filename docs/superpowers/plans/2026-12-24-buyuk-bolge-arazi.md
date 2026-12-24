# Buyuk bolge 1. asama: Arazi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kullanicinin cizdigi 768 x 672 karoluk Meadowbrook bolgesi, gercek cizimlerle, deneme sunucusunda bastan sona yurunur: acik yerlesimli kasaba, katlar ve gecitler, degisken kumsal, cicek tarlalari, bocekler.

**Architecture:** Onayli taslak kod (`onizleme/bolge/taslak/`, git disi ama bu worktree'de okunur) asil yerlerine tasinir: karo setleri ve nesneler `tools/dunya/`, harita ureticisi `tools/bolge/`. Uretici kose harflerinden `zeminKatmanlari` + yeni katmanlari, `carpismaOto` ile carpismayi yazar. Motorda uc kucuk degisiklik: carpisma kurali, sis olcusu, boceklerin hucre hucre secilmesi.

**Tech Stack:** Node 24, saf JS (ESM), paket yok. Cizim `tools/dunya/firca.js` (`Tuval`, `hash`, `gurultu`, `pngYaz`). Testler `tests/*.test.mjs`, liste `tests/run.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-24-buyuk-bolge-arazi-design.md`

## Global Constraints

- Dal `buyuk-bolge`, worktree `C:/Users/onura/Desktop/Crocus Plains-gorsel3`. Push/merge YOK. Alt ajan acma.
- Yeni paket yok. `assets/maps/meadowbrook.tmj` ve `assets/tilesets/meadow_zemin.*` DEGISMEZ. `harita:carpisma:force` ve `gen:meadowbrook:force` CALISTIRILMAZ.
- Cizimde, aracta ve uretecte `Math.random` yok; `hash`/`gurultu`. Ayni girdi ayni baytlari verir.
- Kod yorumu ASCII Turkce; oyuncuya ve araca giden metin duzgun Turkce. Cizimler yalniz kendi kodumuzdan.
- Commit kisa ASCII Turkce, son satir `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. `git stash` kullanma. `onizleme/` commit edilmez.
- Cevrimici test dosyasini TEK BASINA calistirma (8080'e baglanir). Kendi testini `node tests/<ad>.test.mjs` (cevrimdisi olanlar) ile, sonunda `npm run test:offline`. Tam `npm test`'i kontrolcu calistirir. Node sureclerini ada gore oldurme. Sunucu acma.
- Komutlar kisa surer: bagimsiz test dosyalarini ayni anda kos, yazdigin olcum betigi ~1 dakikada bitsin; hicbir testi atlama.
- Var olan dosyayi ezen ureticiler yalniz `--force` ile yazar (`yazilabilir` kalibi).
- Sahne kimligi `meadowbrook_ovasi`, gorunen ad `Meadowbrook`, `kapali: true`, `deneme: true`. Boy 768 x 672 karo.
- Taslak `bolge.mjs`, `geometri.mjs`, `kat-haritasi.mjs`, `kasaba.mjs` sayilarin kaynagidir; taslakla spec celisirse spec kazanir.
- M haritasinda yer adi ya da numarasi YOK. Kuzeyde sira sira dag YOK. Kasabanin cevresi sur ya da citle KAPATILMAZ.

## Review Focus

1. Nehir/yol bir kati kati keserken gecit cizilmis ama kare hala kati (oyuncu merdivende takilir), ya da gecidin yaninda sizan kare -> Task 6 test 6.4, 6.5.
2. 512 px'lik hucre sinirinda yururken bocekler topluca belirip kaybolur -> Task 5 test 5.3.
3. Haritayi Tiled'da duzenleyip `gen:bolge:force` calistiran kullanici emegini kaybeder -> Task 6 test 6.9.
4. Eski sahnelerin kayitli kesif maskesi yeni sis kodunda sifirlanir -> Task 4 test 4.2.
5. Uzun nesne (sur kapisi, buyuk cam, kule) kapida ya da yol uzerinde oyuncuyu keser -> Task 7 test 7.2.

---

### Task 1: `bolge_zemin` ve `yukselti_zemin` karo setleri

**Files:**
- Create: `tools/dunya/tasOrgu.js` (taslak `tas-orgu.mjs`), `tools/dunya/bolgeZemin.js` (taslak `zemin.mjs`), `tools/dunya/yukselti.js` (taslak `yukselti-uret.mjs` + uretilen `yukselti.mjs`; metin donusumu DEGIL, gercek kod; `sinir.js` ile ortak parca varsa oradan export et)
- Create: `tools/dunya/bolgeDuzen.js` (iki setin duzeni, tek kaynak), `tools/gen-bolge-zemin.js`
- Create (cikti): `assets/tilesets/bolge_zemin.png|tsj`, `assets/tilesets/yukselti_zemin.png|tsj`
- Modify: `package.json` (`gen:bolge-zemin`, `gen:bolge-zemin:force`), `shared/tiles.js` (renkler), `tests/run.mjs`
- Test: `tests/bolge-zemin.test.mjs` (`CEVRIMDISI`)

**Interfaces (Produces, `tools/dunya/bolgeDuzen.js`):**
- `BOLGE = { sutun: 16, cesit: 3, setler: ['orman_taban','bozkir','kayalik','toprak_yol','tas_yol'] }`; her set 3 satir, sutun = kose biti (0 bos, 15 dolu); `orman_taban|bozkir|kayalik|toprak_yol|tas_yol` icin `bolgeId(set, bit, cesit): number`; dolu karonun 4. cesidi yok, uc cesit yeter.
- `YUKSELTI = { sutun: 16, cesit: 3, karoW: 16, karoH: 48, paletler: ['cim','kuru','kaya'] }`; `yukseltiId(palet, bit, cesit): number`; `yukseltiCoz(local): { palet, bit, cesit } | null`.
- tsj adlari `bolge_zemin`, `yukselti_zemin`; karo `type`: set adi; yukseltide `yukselti_cim|yukselti_kuru|yukselti_kaya`.
- Kose biti her yerde SolUst=1 SagUst=2 SolAlt=4 SagAlt=8. Yukseltide dolu kose = YUKSEK taraf.

- [ ] **Step 1: Failing test.** `tests/sinir-cizim.test.mjs` kalibiyla:
  - 1.1 tsj olculeri (`bolge_zemin` 16x16 karo, 256 px genis; `yukselti_zemin` 16x48), `yuzey: false` ozelligi, corner wang setleri `meadow_zemin` wangid bicimiyle.
  - 1.2 her set, bit 1..14, cesit 0..2: opak piksel var; bit 0 tamamen saydam; `bolge_zemin` bit 15 tamamen opak; yukselti bit 0 ve 15 saydam.
  - 1.3 dikis: her set ve her komsu bit cifti icin (sag kenari `(b>>1&1, b>>3&1)` = sol kenari `(b&1, b>>2&1)` olan ciftler) ortak kenarda saydam/opak uyusmazligi en cok 2 piksel; `toprak_yol` ve `tas_yol` dahil.
  - 1.4 yukselti bit 3 (yalniz ust koseler yuksek = guneye bakan yuz): tasma alaninda (y 0..31) en az 8 satir opak; bit 12 (arka dudak): opak satir sayisi <= 6; bit 5 ve 10 (yan): en fazla 7 px genis opak serit.
  - 1.5 `toprak_yol` kenarinda yesil piksel yok (G kanali R ve B'nin ikisinden de buyuk opak piksel sayisi 0).
  - 1.6 ureteci iki kez cagirmak ayni bayt; commit'li dosyalarla ayni; `Math.random` gecmez.
  - 1.7 `tileColor` sekiz yeni ad icin `TILE_COLOR_UNKNOWN` degil.
- [ ] **Step 2:** `node tests/bolge-zemin.test.mjs` -> FAIL (modul yok).
- [ ] **Step 3:** Cizimi tasi. Gorunum taslakla AYNI kalir (`arazi-2.png`, `genel.png`).
- [ ] **Step 4:** `npm run gen:bolge-zemin:force && node tests/bolge-zemin.test.mjs` -> hepsi gecti.
- [ ] **Step 5: Gorsel kontrol.** `--onizleme` bayragi `onizleme/bolge/karo-onizleme.png` yazar: bes zemin ve uc yukselti rengi, kose/yan/yuz bir arada. Ac, `arazi-2.png` ile karsilastir, gordugunu raporla.
- [ ] **Step 6:** `npm run test:offline` -> gecti. **Step 7:** Commit `Bolge zeminleri ve yukselti karolari`.

---

### Task 2: `bolge_nesne` koleksiyonu ve yeni cam

**Files:**
- Create: `tools/dunya/bolgeNesne.js` (taslak `agaclar.mjs`, `sur.mjs`, `kopru.mjs`, `gecit.mjs`, `sus.mjs`), `tools/dunya/bolgeNesneSeti.js` (tablo + ozellikler), `tools/gen-bolge-nesne.js`
- Create (cikti): `assets/sprites/dunya/<ad>.png` (+ `.yuzey.png`), `assets/tilesets/bolge_nesne.tsj`
- Modify: `tools/dunya/nesne.js` (`cam()` = taslak `camKucuk`, 30 x 52 aynen), `tools/dunya/sinir.js` (`camTepe` ayni gorunume), `tools/gen-meadow-nesne.js` ile ortak yazma kodu `tools/dunya/nesneYaz.js`'e cikar
- Yeniden uret: `gen:nesne:force`, `gen:kaynak:force`, `gen:sinir:force` (yalniz cam iceren PNG'ler ve maskeleri degismeli; `git status` ile kanitla)
- Modify: `package.json` (`gen:bolge-nesne`, `:force`), `tests/run.mjs`
- Test: `tests/bolge-nesne.test.mjs`; `tests/meadow-nesne.test.mjs` ve `tests/sinir-cizim.test.mjs` gecmeli

**Interfaces (Produces):** `bolge_nesne.tsj` karo adlari (tam liste, baska ad yok):
- agac: `yaban_mese`, `yaban_mese2`, `cam_buyuk`, `akasya`, `akasya2` (3 kare, `sallan: agac`, `soluk`, `canli: yaprak`, engel `govde`); `kuru_agac`, `kuru_agac2` (1 kare, `soluk`, `govde`)
- ot/cicek: `gelincik`, `lavanta`, `kantaron`, `aycicegi` (3 kare, `sallan: ot`, `egilir`, `canli: kelebek`, ek ozellik `ari: true`); `kuru_ot`, `kuru_ot2` (ozellik `cekirge: true`, `egilir`); `bozkir_calisi`
- kiyi: `kabuk`, `kabuk2` (`yer`), `suruklenmis_dal` (engel yok); `sebze_bahcesi` (`yer`)
- gecit (hepsi `yer`, `yurunur`, taban yok): `merdiven_tas`, `rampa4`, `rampa5`, `esik5`, `esik_dik4`, `esik_dik5`; `selale` (3 kare, `yer`, 200 ms)
- kopru: `kopru_genis_arka` (`yer`, `yurunur`, taban tam 9 x 3 karo yurume yuzu), `kopru_genis_on`, `kopru_basi`
- sur: `sur_yatay`, `sur_yatay2` (32 x 48), `sur_dikey`, `sur_dikey2`, `sur_dikey3` (16 x 48), `sur_kule` (52 x 96) engel `duvar`; `sur_direk` (kapinin bir diregi, engel `duvar`) ve `sur_kapi` (yalniz ustteki kiris ve arma; tabansiz, oyuncu altindan gecer); ikisi yan yana konunca taslaktaki 128 x 84 kapi cikar, aradaki en az 5 karo yurunur

- [ ] **Step 1: Failing test:** 2.1 tablo adlari yukaridaki liste; her karonun resmi var, genislik `kare`'ye bolunur; 2.2 ozellikler listedeki gibi, `engel` `ENGEL_TURLERI`'nden; 2.3 agac/kule/kapi/kopru resimlerinin alt satirinda opak piksel (havada durmaz); 2.4 `cam()` 90 x 52 (3 kare), `tree_pine` ve `cam` resimleri yeni cizimle ayni kaynaktan; 2.5 `meadow_nesne.tsj` kimlikleri degismedi (HEAD ile ad -> id esit); 2.6 iki uretim ayni bayt; kaynakta `Math.random` yok.
- [ ] **Step 2:** FAIL gor. **Step 3:** Tasi. **Step 4:** uret + uc test paketi gecer.
- [ ] **Step 5: Gorsel kontrol.** `--onizleme` -> `onizleme/bolge/nesne-onizleme.png` (hepsi cim/bozkir uzerinde, 2 kat); `sayfa2.png`, `bahceler.png` ile karsilastir. Zayif gorunen cizimi duzelt (kullanici: "guzelce ciz"), neyi degistirdigini raporla.
- [ ] **Step 6:** `npm run test:offline`. **Step 7:** Commit `Bolge nesneleri ve yeni cam`.

---

### Task 3: Carpisma: yukselti ve sinirin isikli on yuzu

**Files:**
- Modify: `tools/dunya/harita.js` (`carpismaOto`, ~100-150), yorum blogu dahil; `tools/dunya/sinirDuzen.js` yorumu
- Modify (yeniden uret): `assets/maps/sinir_deneme.tmj` (`gen:sinir-deneme:force`)
- Modify: `tests/sinir.test.mjs` (3.4, 3.6, 4.1 isik beklentileri); `docs/CONTENT.md` 48. bolum (isik cumlesi)
- Test: `tests/yukselti.test.mjs` (`CEVRIMDISI`)

**Interfaces:**
- Consumes: `yukseltiCoz` (Task 1).
- Produces: `carpismaOto` sirasi: su -> sinir -> **yukselti** -> yurunur nesne (0) -> engelli nesne.
  - Sinir: en az 2 koseli kare `duvar`; ama kare guneye bakiyorsa (`guneyeBakar(bit)`: dolu ust kose sayisi > dolu alt kose sayisi; yan kenar 5 ve 10 bakmaz) o kare VE kuzeyindeki bir sinir karesi `alcak`, yeter ki alcak yapilan karenin kuzeyinde `duvar` kalan sinir karesi olsun; kalmiyorsa `duvar` kalir.
  - Yukselti: karosu olan her kare (bit 1..14) `alcak`; bit 15 duzlugun ici, YURUNUR (karo saydam, Tiled'da alan boyaninca gelir); guneye bakan karenin bir ustu de `alcak`. `guneyeBakar(bit): boolean` `tools/dunya/sinirDuzen.js`'ten export edilir.
- Produces (`tools/dunya/sizinti.js`): `isikSizintisiBul(map, haric = []): { toplam, kareler }` (`haric`: karo dikdortgenleri `{x,y,w,h}`, bolge cikislari) - baslangictan `isOpaqueTile` olmayan karelerden (4 komsu) yayilir, `gecitte` olmayan kenar karesine varirsa sayar.

- [ ] **Step 1: Failing test:** 3.1 elle kurulan 12 x 12 haritada yukselti alani (ici bit 15 dolu): ici yurunur, yuz karesi ve ustu `alcak`, dudak ve yan `alcak`, karosuz gecit 0; 3.2 `alcak` kare yurumeyi keser, `isOpaqueTile` degil; 3.3 6 kose kalin orman bandi: on yuz + ustu `alcak`, arkasi `duvar`; 2 kose kalin bant tamamen `duvar`; 3.4 `sinir_deneme`: `sizintiBul` 0, `isikSizintisiBul` 0, her `alcak` sinir karesinin kuzeyinde `duvar`; 3.5 `sinir_deneme` disindaki butun haritalarda `carpismaOto` dosyadaki `collision_oto` ile birebir (var olan 3.5 testi).
- [ ] **Step 2:** FAIL. **Step 3:** Uygula, `sinir_deneme`'yi yeniden uret (yalniz `collision_oto` degismeli; kanitla). **Step 4:** `node tests/yukselti.test.mjs`, `node tests/sinir.test.mjs`, `node tests/shadow.test.mjs`.
- [ ] **Step 5:** `npm run test:offline`. **Step 6:** Commit `Yukselti carpismasi ve sinirin isikli on yuzu`.

---

### Task 4: Sahneye ozel kesif sisi ve buyuk M haritasi

**Files:**
- Modify: `shared/fog.js`, `server/game/explore.js`, sahne bilgisini yollayan `scene.netInfo` (server/game/scene.js), `client/js/ui/panels.js` (`_drawFog` ve harita cizimi), `server/content/content.js` (dogrulama)
- Test: var olan `tests/map.test.mjs`'e DOKUNMA (cevrimici); yeni `tests/sis.test.mjs` (`CEVRIMDISI`)

**Interfaces:**
- `scenes.json` istege bagli `"sis": { "hucre": 8, "genis": 20, "yuksek": 11 }` (karo; yari en, yari boy).
- Produces (`shared/fog.js`): `sisOlcusu(sahne): { hucre, genis, yuksek, daire }` - yazilmamissa `{ FOG_CELL_TILES, FOG_REVEAL_TILES, FOG_REVEAL_TILES, daire: true }`; `fogGridSize(w, h, hucre = FOG_CELL_TILES)`, `fogIndexAt(px, py, tileSize, grid, hucre = FOG_CELL_TILES)`, `fogCellsAround(px, py, tileSize, grid, olcu)`: `olcu` sayi ise bugunku daire; nesne ve `daire` degilse merkezi yari en/boy icinde kalan hucreler.
- Istemci olcuyu sahne bilgisindeki `sis` alanindan alir.

- [ ] **Step 1: Failing test:** 4.1 `sis` yazmayan sahne: izgara, acilan hucreler ve maske bugunkuyle birebir (sabit ornek degerlerle); 4.2 eski kayitli maske ayni sahnede aynen cozulur; 4.3 768 x 672, hucre 8: izgara 96 x 84, maske <= 1400 karakter; 4.4 (384,336) karosunda acilan hucreler yalniz 40 x 22 karoluk dikdortgende, ekranin disina en cok bir hucre tasar; 4.5 bozuk `sis` (0, eksi, metin) icerik denetiminde Turkce hata; 4.6 M paneli olcegi: `haritaOlcegi(mapW, mapH, panelW, panelH): number` 768 x 672'yi panele sigdirir, bugunku haritalarda bugunku olcegi verir (panels.js'te boyle bir hesap varsa onu disari al).
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. **Step 4:** `node tests/sis.test.mjs`. **Step 5:** `npm run test:offline`. **Step 6:** Commit `Kesif sisi sahneye gore ayarlanir`.

---

### Task 5: Bocekler ve buyuk haritada canlilar

**Files:**
- Create: `client/js/canli/izgara.js`, `client/js/canli/bocek.js`
- Modify: `client/js/canli/kara.js` (Kelebekler, Yusufcuklar), `hava.js` (Yapraklar, Tohumlar), `gece.js` (AtesBocekleri), `su.js` (Kurbagalar ve su izgarasi harita boyuyla artiyorsa), `dunya.js`, `zaman.js` (`TAVAN.ari: 14, ugur: 6, cekirge: 10`)
- Modify: `tools/dunya/canli.js`, `shared/canliCizim.js` (`ari` 5x5 2 kare, `ugur` 5x4 2 kare, `cekirge` 7x5 2 kare); `gen:canli:force`
- Test: `tests/canli-bocek.test.mjs` (`CEVRIMDISI`); var olan `canli-*` testleri gecmeli

**Interfaces:**
- Produces (`izgara.js`): `class KaynakIzgara { constructor(kaynaklar, hucrePx = 512); gez(kutu, fn) }` - `kutu` = `{x0,y0,x1,y1}`; her kaynak `{x, y}`; dizi uretmez.
- Kelebek/yusufcuk secimi: butun harita icin degil HUCRE basina (hucre `HUCRE = 1024` px; 64 x 48 karoluk bugunku kasaba tek hucre gibi davranir: harita en ve boyu 1024 px'i asmiyorsa secim BUGUNKUYLE AYNI). Ekranda ayni anda en cok `TAVAN` kadar cizilir; yusufcuk komsulugu yalniz ayni hucrede aranir.
- `Arilar`, `UgurBocekleri`, `Cekirgeler` (`bocek.js`): `{ nesneler, rng }`, `adim(tSn, b)`, `topla(L, tSn, b)`; ari kaynagi `props.ari`, ugur kaynagi ad `papatya`, cekirge kaynagi `props.cekirge`. Ari ve ugur yalniz gunduz ve disarida (`atesVakti` degilken) ve yagis yokken; cekirge yuruyen 28 px'e gelince 0.35 sn'lik 24-40 px ziplama yapar, sonra oturur. `dunya.js`'te listenin SONUNA eklenir (eski rastgele akislar degismez).

- [ ] **Step 1: Failing test:** 5.1 bugunku `meadowbrook.tmj` icin secilen kelebek ve yusufcuk kimlikleri eski kuralla (hash sirasi + tavan) ayni; 5.2 768 x 672, 40 bin nesneli yapay haritada rastgele 50 ekranin (640 x 360 px) cicekli olanlarinin en az %80'inde en az 1 kelebek ya da ari; 5.3 kamera hucre sinirini 1 px gecerken cizilen canlilar en cok 2 degisir; 5.4 ekrandaki sayi hic `TAVAN`'i asmaz; 5.5 ari gece ve yagmurda dogmaz; 5.6 cekirge: yuruyen 28 px'e girince ziplar ve uzaklasir, kati kareye konmaz; 5.7 40 bin nesnede `adim` + `topla` ortalamasi 1,2 bin nesnelik bugunku haritadakinin 2 katini asmaz (ayni kosuda, en az 200 adimin medyani; ikisi de 0,3 ms altindaysa gecer); 5.8 uc yeni cizim tabloda ve dosyada, iki uretim ayni.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula; bocekleri guzel ciz (ari: sari-siyah, saydam kanat; ugur: kirmizi, siyah benek; cekirge: yesil-sari, uzun arka bacak). **Step 4:** butun `canli-*` testleri. **Step 5:** `npm run test:offline`. **Step 6:** Commit `Ari, ugur bocegi, cekirge; canlilar buyuk haritaya uygun`.

---

### Task 6: Bolge ureticisi I: arazi, katlar, su, kumsal, sinir, parca, sahne

**Files:**
- Create: `tools/bolge/tarif.js` (geometri + kasaba + gecit + kumsal sayilari; `geometri.mjs`, `kat-haritasi.mjs`, `kasaba.mjs`, `bolge.mjs`), `tools/bolge/arazi.js` (kose harfleri, doga, katlar), `tools/bolge/sinir.js` (dis sinir), `tools/bolge/parca.js`, `tools/gen-bolge.js`
- Create (cikti): `assets/maps/meadowbrook_ovasi.tmj` (girintisiz JSON)
- Modify: `data/scenes.json`, `package.json` (`gen:bolge`, `gen:bolge:force`), `config/dunya-deneme.env` ve `config/dunya-deneme-gece.env` (`DENEME_SAHNE=meadowbrook_ovasi`), `tests/run.mjs`
- Test: `tests/bolge.test.mjs` (`CEVRIMDISI`)

**Interfaces:**
- Consumes: `bolgeId`, `yukseltiId` (1), `carpismaOto`, `isikSizintisiBul` (3), `sis` (4), `bolge_nesne` adlari (2).
- Produces:
  - `parcaCoz(tmj, map): { kose: string[][], nesneler: [{ ad, x, y, flipX }], canli: object[] }` (`parca.js`; `zeminKatmanlari`'nin tersi, `meadowbrook.tmj` yalniz okunur)
  - `araziKur(tarif): { W, H, kose, doga, kat: Uint8Array[], yukselti, sinir, kilit: Uint8Array }` (`arazi.js`; `kilit` = sus konmayacak kareler)
  - `bolgeKur(): object` (gen-bolge.js, export; tmj nesnesi) ve `ozetHesapla(tmj): string` (sha256, `ozet` ozelligi haric)
  - Katman sirasi: `cim, acik_cim, doga, yol, tas_yol, kum, su, derin, yukselti, sinir, nesneler, spawns, canli, zones, lights, collision_elle, collision_oto`. `doga` ve yollar `bolge_zemin` karosu; bozkir/kayalik/orman ustundeki `toprak_yol` ayni `yol` katmaninda; kasaba parcasinin icindeki yol `meadow_zemin` yol karosu kalir.
  - Sahne kaydi: `{ id: 'meadowbrook_ovasi', name: 'Meadowbrook', map, kapali: true, deneme: true, pvp: false, dayLengthMin: 48, ambient: 'meadow', sis: { hucre: 8, genis: 20, yuksek: 11 } }`; harita ozelligi `ozet`.
  - `zones`: `player_start` (meydan, parcadaki yeri + kayma), tek `safe` dikdortgeni (kasaba siniri kutusu); portal YOK.
- Gecit nesneleri (`merdiven_tas`, `rampa*`, `esik*`), `selale` ve `kopru_genis_*` BU gorevde konur (yurunurluk onlara bagli).

- [ ] **Step 1: Failing test:**
  - 6.1 768 x 672; katman sirasi; harita `Content` ile `DENEME_SAHNE` verilince yuklenir, verilmeyince yuklenmez.
  - 6.2 yurunurluk: `player_start`'tan 12 gecidin iki yanina, 3 cikisin (Koy, Vadi, Daglarin otesi) onune ve 33 yerin 32'sine (27. adacik haric) ulasilir.
  - 6.3 `sizintiBul` 0 (baslangic > 0), `isikSizintisiBul` 0 (tarifteki 3 cikis dikdortgeni haric). Her cikista yol genisligince `bariyer` ve yaninda `tabela`: yurunmez.
  - 6.4 gecit kareleri kapatilinca (test kopyasinda) dort kat birbirinden kopar: her gecit teker teker kapatildiginda da yanindan sizinti yok.
  - 6.5 her yol ve patika egrisinin (kesik yerleri dahil, nehirdeki yikik kopru haric) her noktasi yurunur; her kat kesisimi tarifteki gecitte.
  - 6.6 kumsal: su kosesine bitisik kum eninin (en yakin suya uzaklik) en buyugu >= 6 olan en az 3 ayri yer; kiyinin en az %25'i 2 karodan dar.
  - 6.7 parca: `parcaCoz` + yeniden kurma kasabanin ic zeminini birebir verir (64 x 48, kenar bir karo haric); `meadowbrook.tmj` baytlari degismedi.
  - 6.8 22 parsel 20 x 20 tamamen yurunur ve `acik_cim`; hicbir yol degmez.
  - 6.9 `bolgeKur()` iki kez ayni bayt ve commit'li dosyayla ayni; dosyada bir karo degistirilip kaydedilince `gen:bolge:force` cikis kodu 1 ve Turkce uyari, dosya degismez (gecici kopyada).
  - 6.10 kuzey sinir tek parca ucurum (+ dipte kaya), ustunde nehir selaleyle dogar; hicbir yerde ikinci dag sirasi yok (sinir katmani haritanin dis 12 karosunda).
- [ ] **Step 2:** FAIL. **Step 3:** Uygula; uretim <= 20 sn. **Step 4:** `npm run gen:bolge:force && node tests/bolge.test.mjs`.
- [ ] **Step 5: Gorsel kontrol.** `npm run gen:bolge -- --onizleme` -> `onizleme/bolge/uretilen.png` (1 karo = 2 px, karo renkleri) ve `--pencere x,y,w,h` -> gercek karolarla pencere. `genel.png` ve kullanicinin cizimi (`onizleme/bolge/kullanici-cizimi.jpg`) ile karsilastir; kasaba, iki gol, uc kopru, uc selale pencerelerini ac ve raporla.
- [ ] **Step 6:** `npm run test:offline`. **Step 7:** Commit `Meadowbrook bolgesi: arazi, katlar, nehir, sinir`.

---

### Task 7: Bolge ureticisi II: kasaba, bitkiler, cicek tarlalari, kiyi, canlilar, belge

**Files:**
- Create: `tools/bolge/kasaba.js`, `tools/bolge/bitki.js`, `tools/bolge/canli.js`
- Modify: `tools/gen-bolge.js`, `assets/maps/meadowbrook_ovasi.tmj` (yeniden uret), `tests/bolge.test.mjs`
- Modify: `docs/CONTENT.md` (yeni bolum: bolge haritasi, `gen:bolge`, parca duzenleme, `DENEME_SAHNE`, yukselti firca kurali), `docs/ARCHITECTURE.md` (bir paragraf: bolge ureticisi, canli hucreleri)

**Interfaces:**
- Consumes: `araziKur` ciktisi (`kilit`, `kose`, `doga`), `tarif.js`, `bolge_nesne` ve `meadow_nesne` adlari.
- Produces: `kasabaNesneleri(arazi, tarif): Nesne[]`, `bitkiNesneleri(arazi, tarif, kilit): Nesne[]`, `canliKatmani(arazi, tarif): object[]`; `Nesne = { ad, x, y, flipX? }` (karo birimi, ayak noktasi alt-orta).
- Kasaba: 14 `kulube`; her birinin yaninda citli `sebze_bahcesi`, `saksi_*`, 7 cicek, evden eve degisen `camasir`/`odun`/`fici`/agac; 3 insaat yeri; `SUR` parcalari; sokak fenerleri (`fener`, ~15 karoda bir, bugunku gibi isikli). Citler ve bahceler yola binmez, birbirine binmez.
- Canli: iki gole ve genis nehre `balik` (gol basina 4), `ordek_yolu` (gol basina 1), kasaba ve cayirda 12 `kus_alani`; bugunku parcanin `canli`si kaymis haliyle.

- [ ] **Step 1: Failing test** (`bolge.test.mjs`'e eklenir):
  - 7.1 kasaba: 14 kulube, 3 insaat yeri; kasaba siniri cizgisinin en az %60'inin 2 karo yakininda sur/cit yok; dort yonden (K, G, D, B) kasabaya yolsuz da girilir.
  - 7.2 6.2-6.5 nesnelerle birlikte hala gecer; yol, gecit ve kopru basinin 2 karo yakininda kati nesne yok (sur kapisi ve sokak feneri haric; onlar da yolun ustunde degil); her `kulube` kapisinin onu yurunur.
  - 7.3 cayirda (doga = 0, parsel ve su disi) rastgele 200 pencerenin (40 x 22, hash tohumlu) en az %95'inde >= 12 sus; haritada `gelincik, lavanta, kantaron, papatya, safran, cigdem` her birinden >= 500, ve en az 20 ayri obekte 12 x 12 karoda ayni turden >= 15.
  - 7.4 doga uyumu: `akasya*`, `kuru_ot*` yalniz bozkirda; `cam*` bozkir ve kayalikta yok; suda yalniz `nilufer` (ve kopru/selale/basamak); kumda agac yok.
  - 7.5 kiyi: >= 40 kabuk, >= 15 suruklenmis dal, >= 300 saz.
  - 7.6 parseller ve 33 yerin 7 karo cevresi bos (yerler icin zemin otu serbest, kati nesne yok).
  - 7.7 butce: dosya <= 24 MB, gzip (seviye 6) <= 2 MB; `new TiledMap` + `nesneleriCoz` <= 1500 ms.
  - 7.8 kasabada ust uste binen iki `cit`/`sebze_bahcesi`/`kulube` resmi yok (ayni bahcenin kendi citleri haric).
- [ ] **Step 2:** FAIL. **Step 3:** Uygula (sayilar `bolge.mjs`; kabuk gibi az cikanlari artir). **Step 4:** `npm run gen:bolge:force && node tests/bolge.test.mjs`.
- [ ] **Step 5: Gorsel kontrol.** `--pencere` ile: kasaba, bati girisi, guney kapisi, kuzey golu sahili, bir gelincik tarlasi, bozkir, kayalik, orman, uc gecit. `kasaba.png`, `gol.png`, `bahceler.png` ile karsilastir; bos ya da yapay duran yeri duzelt.
- [ ] **Step 6:** Belgeler. **Step 7:** `npm run test:offline`. **Step 8:** Commit `Meadowbrook bolgesi: kasaba, cicekler, kiyi, canlilar`.
