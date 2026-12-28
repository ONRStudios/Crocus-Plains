# Buyuk Bolge 3. Asama (Yasam) Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buyuk bolgeyi oynanir kilmak: canavarlar, toplanacaklar, 6 insan, 5 durak, 22 satilik parsel ve calisan kasaba.

**Architecture:** Cizimler var olan canavar ve kaynak tablolarina girer; `meadow_spawn` seti buyur. `gen-bolge` buyuk haritanin `spawns` katmanini uc kaynaktan doldurur: kucuk kasaba (kaydirilarak), yer dosyalarinin yeni `spawns` katmani ve kodun serptigi noktalar (`tools/bolge/yasam.js`). Deneme sunucusunda buyuk harita `meadowbrook` kimligiyle kucuk kasabanin yerine yuklenir.

**Tech Stack:** Node 24, duz JS ESM, Tiled JSON, kendi cizim araclari. Yeni paket yok.

**Spec:** docs/superpowers/specs/2026-12-26-buyuk-bolge-yasam-design.md (asagida "tasarim"; tablolar ve sayilar orada, her gorev ilgili bolumu okur)

## Global Constraints

- Yeni paket yok; cizimler yalniz bizim kodumuzdan. Depo herkese acik: sir ve kisisel bilgi yok.
- `assets/maps/meadowbrook.tmj` ve `assets/tilesets/meadow_zemin.*` DEGISMEZ. `harita:carpisma:force`, `gen:meadowbrook:force` calistirilmaz. `meadow_spawn.tsj`de eski turlerin kimligi (0-13) degismez, yeniler sona eklenir.
- `assets/maps/yer/*.tmj` kullanicinindir: yalniz tasarim bolum 10'daki degisiklikler. Uc dosyanin (04, 12, 26) `nesneler` katmanina bir kez dokunulur; once `git log` ve `git status` ile elle degismedigi dogrulanir, degismisse DURULUR ve sorulur.
- Cizimde ve araclarda `Math.random` yok; yalniz `hash()`/`zar()`. Ayni girdi ayni baytlari verir.
- Oyuncuya ve arac kullanana yazilan metin duzgun Turkce (ğüşıöç); kod yorumu ve test adi ASCII Turkce.
- Stil: dis hat `#2a1f24` (`INK`), isik sol ustten, dama gecis, yumusak yer golgesi. Karakter ~20 px genis.
- Butceler: 3 x 3 chunk'ta en cok 100 spawn; bir ekranda en cok 330 nesne; harita 24 MB ham, 2 MB gzip; acilis 1500 ms; uretim 20 sn.
- DENEME_SAHNE yokken haritada ve metinlerde gorunen tek degisiklik tapu memurunun cumlesidir. Ortak cizimler ve kurallar orada da gorunur: yeni canavar, maden ve araba cizimleri, yay ve asanin menzili, ucan ok ve buyu. `kapaliOzellikler` listesi degismez.
- Yer adi ve numarasi M haritasina ve buyuk harita dosyasina yazilmaz (durak `label`lari haric).
- Cevrimici test dosyasi tek basina calistirilmaz (8080'e gider). Tek dosya: `node tests/<ad>.test.mjs` yalniz `tests/run.mjs` CEVRIMDISI listesindekiler icin. Toplu: `npm run test:offline`.
- Uzun isleri birbirinden bagimsiz parcalara ayirip ayni anda kos; ayni anda iki `npm test` YOK (port 8099). Olcum betigi yaklasik bir dakikada biter.
- Sunucu baslatilmaz (Gorev 9 haric), 8080/8098'e ve `data/db/crocus.sqlite`'a dokunulmaz. `onizleme/` git'te yoktur ve SILINMEZ.
- Commit iletisi kisa ASCII Turkce, sonunda `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` (baska model yazdiysa kendi adi). Push yok. Ciplak `git stash` yok.

## Review Focus

1. Kullanici Tiled'da yer dosyasindaki insani ya da duragi tasir, koyunu siler -> `gen:yerler` geri getirmez, `gen:bolge:force` yeni yerini isler (Gorev 6, test 6.3).
2. Kullanici `spawns` katmanina agac/ev karosu koyar ya da durakta `label`i siler -> uretim durur; dosyayi, katmani, kareyi soyler (Gorev 6, test 6.4).
3. Oyuncu suruye uzaktan ok atip kacar -> suru kovalar, tasma sonunda evine doner, sonra yeniden saldirabilir; kilitlenmez (Gorev 3, test 3.3).
4. Deneme karakteri kucuk kasabanin eski kaydiyla (konum, sis, tezgah) baglanir -> buyuk haritanin baslangicina duser, sis bozuk acilmaz, cokme yok (Gorev 5, test 5.6).
5. Baska oyuncu, tabelasi gorunen parseli o an satin alir -> tabela yeniden baglanmadan kalkar; birakilinca doner (Gorev 8, test 8.2).

## Dosya duzeni

| Dosya | Is |
|---|---|
| `tools/dunya/canavar/{yabandomuzu,puskurten,golge,kurt,iskelet}.js` | bes canavarin cizimi (yalniz veri) |
| `tools/dunya/maden.js` | maden, balik yeri, ay mantari, atli araba, tabela, kazik cizimleri |
| `tools/bolge/kasabaSpawn.js` | kucuk kasabanin spawn, tezgah, bina ve kapilarinin kaydirilmasi |
| `tools/bolge/yasam.js` | tehlike cokgenleri, tablolar, serpme, uzaklik kurallari |
| `client/js/render/parselSus.js` | kazik ve tabela ogeleri |
| `tests/{suru,yasam,kasaba-spawn,parsel-sus}.test.mjs` | yeni testler |

---

### Task 1: Bes canavarin cizimi

Tasarim bolum 4 (tablo) ve 11. Ornek: `tools/dunya/canavar/domuz.js`, kurallar `sayfa.js`, belge `docs/CONTENT.md` 44.

**Files:**
- Create: `tools/dunya/canavar/{yabandomuzu,puskurten,golge,kurt,iskelet}.js`, `assets/sprites/mobs/{wolf,skeleton}*.png`
- Modify: `tools/dunya/canavar/adlar.js`, `tools/dunya/canavarSeti.js`, `tools/dunya/sahiplik.js` (yorum), `data/mobs.json`, `tools/dunya/spawnSeti.js`, `assets/sprites/mobs/{boar,spitter,nightshade}*.png`, `assets/tilesets/meadow_spawn.tsj`, `docs/CONTENT.md` 44, `client/js/assets.js` (`GORSEL_SURUMU` -> `g3-8`)
- Test: `tests/canavar-cizim.test.mjs`, `tests/mobs.test.mjs`

**Interfaces:**
- Produces: `CANAVAR_ADLARI = ['pig','sheep','slime','crow','boar','spitter','nightshade','wolf','skeleton']`; `mob_wolf` ve `mob_skeleton` kayitlari; `SPAWN_TURLERI` sonuna sirayla `mob_boar, mob_spitter, mob_nightshade, mob_wolf, mob_skeleton`.

- [ ] **Step 1: Testleri guncelle.** `canavar-cizim`: 1.4c ve 5.1 uc canavarin artik yeni tarz ve `spriteShadow`lu oldugunu ister; dokuz canavarin hepsi ayni kurallardan (olcu, ayna, kare 0 = 2, siki hucre, les, golge) gecer. `mobs` 12: `nightOnly` canavar `EXTRA_SPAWNS`ta YA DA `SPAWN_TURLERI`nde olmali. Yeni: `mob_wolf`/`mob_skeleton` alanlari tasarim tablosuyla birebir (can 30/52, hasar 7/10, zirh 1/3, hiz 56/30, `aggroRange` 72/96, `leashRange` 260/180, `wanderRadius` 64/40, `attackRange` 22/24, `attackMs` 1000/1500, `xp` 22/30, `respawnMs` 90000/120000); ganimet esyalari `leather, meat_raw` ve `coin, arrow_iron, ring_copper`.
- [ ] **Step 2: Kos, dustugunu gor.** `node tests/canavar-cizim.test.mjs`, `node tests/mobs.test.mjs`.
- [ ] **Step 3: Cizimleri ve kayitlari yaz.** Hucre boylari: yaban domuzu evcilden iri (yan ~26 px), kurt ince uzun (yan ~26 px, kuyruk asagida), iskelet insan boyunda ve ince, puskurten yerinden az kipirdayan dikenli govde, golge bulanik kenarli ve parlak gozlu. Uzaktan karismayacak ciftler: kurt/yaban domuzu, golge/iskelet. Uc eski canavarda yalniz `spriteShadow` eklenir, davranis alanlarina dokunulmaz (o is Gorev 3); `mob_wolf.nightBuff = { hp: 1.2, damage: 1.3, aggroRange: 120 }`. Carpisma: kurt 16 x 7, iskelet 10 x 6.
- [ ] **Step 4: Uret.** `npm run gen:canavar:force`, `npm run gen:spawn:force`; `git diff --stat` ile domuz, koyun, balcik, karga PNG'lerinin ve eski spawn kimliklerinin degismedigini gor. `npm run canavar:katalog` resmini AC ve bak; begenmedigini duzelt.
- [ ] **Step 5: Testler gecer**; `npm run test:offline`.
- [ ] **Step 6: Commit** `Canavar cizimleri: yaban domuzu, puskurten, golge yenilendi; kurt ve iskelet`.

---

### Task 2: Maden, balik yeri, ay mantari, atli araba, parsel tabelasi

Tasarim bolum 7, 8, 11. Ornek: `tools/dunya/kaynak.js`, `kaynakSeti.js` TABLO; akraba kaya `tools/dunya/yer/*.js` `demir_damari`.

**Files:**
- Create: `tools/dunya/maden.js`
- Modify: `tools/dunya/kaynakSeti.js` (TABLO, bas yorumu), `data/stations.json` (`station_coach` carpismasi), `data/plots.json`, `tools/dunya/spawnSeti.js`, `assets/sprites/resources/*`, `assets/tilesets/meadow_spawn.tsj`, `docs/CONTENT.md` (kaynak cizimleri bolumu)
- Test: `tests/kaynak-seti.test.mjs`

**Interfaces:**
- Produces: `resources/` altinda `ore_{stone,copper,iron,coal}.png` ve `_empty`, `fish_spot.png`, `fish_spot_empty.png`, `glowcap.png`, `glowcap_empty.png`, `coach_station.png`, `plot_sign.png`, `plot_stake.png`; `data/plots.json` `"gorsel": { "tabela": "resources/plot_sign.png", "kazik": "resources/plot_stake.png" }`; `SPAWN_TURLERI` sonuna `ore_stone, ore_copper, ore_coal, ore_iron, fish_spot_river, glowcap, station_coach`.

- [ ] **Step 1: Test.** `kaynak-seti`: yeni dosyalar tabloda, olculer veriyle tutarli, bos hal dolu halle ayni ayak hizasinda, sahiplik `gen:kaynak`. Dort maden ciftler halinde ayrilir: ore renginin (konturlu gri disi) ortalamasi her ciftte RGB uzakligi >= 60. `station_coach` carpismasi resmin tabaninda ve bir karo guneyi (y + 16) bos.
- [ ] **Step 2: Dustugunu gor**, sonra ciz. Maden: tas acik gri yarik kaya, bakir turuncu-yesil damar, komur koyu parlak, demir pasli kizil. Bos hal ayni kayanin kirik dibi. Balik yeri: suda halka ve kabarcik (govdesiz, yari saydam). Atli araba: yandan gorunen at + iki tekerli araba, en cok 80 x 48 px. Tabela "satilik" yazisini harfle degil akce simgesiyle anlatir (~18 x 22). Kazik ~6 x 12, ucu boyali.
- [ ] **Step 3: Uret.** `npm run gen:kaynak:force`, `npm run gen:spawn:force`; eski kaynak PNG'leri bayt bayt ayni.
- [ ] **Step 4: Buyutulmus sayfa.** `onizleme/bolge/yasam/cizimler.mjs` -> `cizimler.png`: Gorev 1 ve 2'nin butun yeni cizimleri 4x, yaninda karakter, Turkce adlariyla, cim ustunde. Sayfayi AC, bak, duzelt.
- [ ] **Step 5: Testler gecer**; `npm run test:offline`.
- [ ] **Step 6: Commit** `Maden, balik yeri, ay mantari, atli araba ve parsel tabelasi cizimleri`.

---

### Task 3: Kurt surusu ve gunduz saldiran puskurten

Tasarim bolum 4 "Davranis".

**Files:**
- Modify: `server/game/scene.js` (`_mobThink`), `server/game/entities.js` (`provoke`), `shared/constants.js` (ya da mob sabitlerinin durdugu yer), `server/content/content.js` (dogrulama: `pack` pozitif sayi), `data/mobs.json`, `docs/CONTENT.md` (canavar alanlari)
- Create: `tests/suru.test.mjs`; Modify: `tests/run.mjs` (CEVRIMDISI, `mobs`a yakin)

**Interfaces:**
- Produces: `mobs.json` alani `pack` (px); `MOB_PACK_KEEP = 280`; `mob_wolf.pack = 112`; `mob_spitter.temperament = 'aggressive'`.

Kural: `pack`li canli kovalamaya BASLADIGINDA (gorerek ya da vurularak) ayni turden, canli, hedefsiz, `return` halinde olmayan ve `pack` px icindeki komsular ayni hedefi alir. Haber alan haber vermez (zincir yok). `pack`li canlinin hedef birakma uzakligi `max(aggroRange * 2.2, MOB_PACK_KEEP)`; tasma aynen.

- [ ] **Step 1: `tests/suru.test.mjs`** (sunucusuz sahne; `mobs`/`uyku` testlerindeki kurulum):
  - 3.1 oyuncu gorus icine girer -> 112 px icindeki iki kurt da `chase` ve ayni `targetId`; 130 px'teki kurt degil.
  - 3.2 128 px'ten vurulan kurdun 100 px ilerisindeki esi doner ve 3 sn'lik tick sonra HALA kovalar.
  - 3.3 oyuncu tasmanin disina kacar -> hepsi `return`, eve varir, sonra yeniden yaklasinca yeniden kovalar.
  - 3.4 vurulan yaban domuzunun yanindaki domuz donmez; kurdun yanindaki yaban domuzu donmez.
  - 3.5 puskurten gunduz 104 px icindeki oyuncuya kendiliginden atar.
  - 3.6 oyuncu cikar ya da olur -> hicbir kurt kilitli kalmaz.
- [ ] **Step 2: Dustugunu gor**, yaz, gecir. `node tests/suru.test.mjs`, `node tests/mobs.test.mjs`, `npm run test:offline`.
- [ ] **Step 3: Commit** `Kurt surusu birlikte saldirir, puskurten gunduz de saldirir`.

---

### Task 4: Alti insan

Tasarim bolum 6 (tablo aynen).

**Files:**
- Modify: `data/npcs.json`, `tools/dunya/spawnSeti.js`, `tools/gen-meadow-spawn.js`, `assets/tilesets/meadow_spawn.tsj`, `docs/CONTENT.md` (insan ve dukkan bolumu)
- Create: `assets/sprites/npc_onizleme/<kimlik>.png` (6; katmanlarin asagi bakan ilk karesi ust uste, yalniz Tiled icin)
- Test: `tests/shops.test.mjs`, `tests/meadowbrook.test.mjs` ya da spawn setini sinayan test

**Interfaces:**
- Produces: `npc_woodcutter, npc_miner, npc_shepherd, npc_hunter, npc_miller, npc_peddler`; `shop.gezici: true`; `spawnKarosu` NPC turunu de cozer (`kind` ozelligi, resim `../sprites/npc_onizleme/<kimlik>.png`); `SPAWN_TURLERI` sonuna alti kimlik.

- [ ] **Step 1: Test.** `shops`: 2 aynen kalir (alti insan da T1; `buysAnyTier` listesi serbest); 5 ve 9 `gezici` olanlari saymaz; yeni 15: gezici dukkanda kasabada da satilan malin fiyati ayni; yeni 16: alti insan `gezici`, her birinin selami ve ipucu cumlesi var, giysi katmanlari ikiserli farkli ve dosyalari var; 7 (para basma) alti insani da kapsar.
- [ ] **Step 2: Dustugunu gor, yaz.** Mallar (kimlik fiyat): woodcutter alir `log_oak, log_pine, plank, stick`, satar `axe_copper 90, torch 22, rope 18`; miner alir `stone, clay, coal, copper_ore`, satar `pick_copper 95, hammer_stone 50, torch 22`; shepherd alir `wool, milk, leather`, satar `milk 14, wool 12`; hunter alir `meat_raw, leather, fish_river`, satar `knife_copper 60, meat_cooked 28`; miller alir `wheat, carrot, potato, berry`, satar `bread 26, seed_wheat 6`; peddler `buysAnyTier`, satar `flask_water 20, bread 26, rod_simple 60, scroll_recall 110, torch 22`. Tapu memurunun "Kasabanın doğusundaki" sozu "Kasabanın çevresindeki" olur.
- [ ] **Step 3: Uret** `npm run gen:spawn:force`; onizleme PNG'lerine bak.
- [ ] **Step 4: Testler gecer**, `npm run test:offline`, **Commit** `Alti gezici insan ve dukkanlari`.

---

### Task 5: Kasaba, parseller ve deneme sahnesi

Tasarim bolum 3 "Deneme sunucusu", 8 (adlar), 9.

**Files:**
- Create: `tools/bolge/kasabaSpawn.js`, `tests/kasaba-spawn.test.mjs`
- Modify: `tools/bolge/parca.js` (`TASINAN`/`TASINMAYAN`), `tools/gen-bolge.js` (`SETLER` sonuna `meadow_spawn`; `spawns`, `zones`, yeni `stalls`, `buildings`, `plots` katmanlari), `tools/bolge/tarif.js` (`parselAdlari`), `data/scenes.json`, `server/content/content.js` (`sahneleriAyir`), `server/game/girisYeri.js`, `server/game/portals.js`, `assets/maps/meadowbrook_ovasi.tmj`, `tests/bolge.test.mjs` (6.1, 6.2, 6.12), `tests/run.mjs`, `docs/CONTENT.md` 49

**Interfaces:**
- Produces: `kasabaTasi(parcaTmj, P) -> { spawnlar, tezgahlar, binalar, zonlar, sorunlar }` (nesneler buyuk haritada px); `data/scenes.json` alani `"yerine": "meadowbrook"`; `Content.denemeSahne === 'meadowbrook'` ve `sceneList`te `meadowbrook` kimlikli, haritasi `meadowbrook_ovasi.tmj` olan, `default: true` sahne; `plots` katmani 22 dikdortgen (homestead bicimi: `type: 'plot'`, `kind: 'plot'`, 320 x 320 px).
- Parsel adlari tarif sirasiyla: `Kuzey 1`..`Kuzey 6`, `Doğu 1`..`3`, `Batı 1`..`3`, `Güney 1`..`10`.

- [ ] **Step 1: `tests/kasaba-spawn.test.mjs`:**
  - 5.1 kucuk haritanin `mob_slime` disindaki 67 spawn'i, tezgahlari, binalari, 10 kapi ve 10 giris noktasi `P.x * 16, P.y * 16` kadar kaymis olarak buyuk haritada; baska hicbir ozellik degismemis; eski guvenli bolge yok.
  - 5.2 kopyada bir spawn yeni bir evin/suyun ustune tasinir -> uretim hata atar, metinde tur ve kare gecer, dosya yazilmaz.
  - 5.3 22 parsel, hepsi 20 x 20 karo, adlar yukaridaki sirayla ve tekil; hicbirinde kati kare, su, spawn yok.
  - 5.4 `new Content(ROOT, { denemeSahne: 'meadowbrook_ovasi' })`: `denemeSahne === 'meadowbrook'`, tek `meadowbrook` sahnesi, `kapaliSahneler` icinde `meadowbrook` yok, sahne hatasi yok; bilinmeyen `yerine` hatadir.
  - 5.5 Kale'ye giren cikinca buyuk haritadaki kapinin onundedir (bes ic mekan icin gidis-donus); `validatePortals`, `validatePlots` ve bina dogrulamasi gecer.
  - 5.6 kucuk kasabada kayitli konumu ve eski boyda sis maskesi olan karakter -> buyuk haritanin baslangici, bos sis, hata yok.
  - 5.7 `denemeSahne`siz: `sceneList`, `kapaliSahneler` ve yuklenen haritalar bugunkuyle ayni.
- [ ] **Step 2: Dustugunu gor, yaz.** Kucuk kasaba dosyasi okunur, degismez. Kasaba siniri `kasaba` guvenli bolgesidir.
- [ ] **Step 3: Uret** `npm run gen:bolge:force`; `git status` ile `meadowbrook.tmj` temiz.
- [ ] **Step 4: Eski testler.** `bolge` 6.1 katman listesi ve zon sayisi, 6.12 tasinan/tasinmayan listesi yeni duruma gore; kural gevsemez. `npm run test:offline`.
- [ ] **Step 5: Commit** `Kasaba buyuk haritada calisir: kapilar, tezgahlar, 22 parsel, deneme sahnesi yerine gecer`.

---

### Task 6: Yer dosyalarinda `spawns` ve uc yeni durak

Tasarim bolum 7 ve 10.

**Files:**
- Modify: `tools/bolge/yer.js` (`KATMANLAR`, `yerCoz`), `tools/gen-yerler.js`, `tools/bolge/yerTarif.js` (`spawn` alani, yer 34-36), `tools/bolge/tarif.js` (`YERLER` sonuna uc durak), `tools/gen-bolge.js`, `assets/maps/yer/*.tmj`, `assets/maps/meadowbrook_ovasi.tmj`, `tests/yerler.test.mjs` (3.1-3.3), `tests/bolge-yerler.test.mjs`, `tests/bolge.test.mjs`, `docs/CONTENT.md` 50

**Interfaces:**
- Consumes: `SPAWN_TURLERI`, `spawnKarosu` kimlikleri (Gorev 1, 2, 4); `spawns` katmani (Gorev 5).
- Produces: `yerCoz(...)` sonucunda `spawnlar: { no, kind, x, y, flipX, properties? }[]` (ayak, buyuk haritada KARO); `yerSpawnlari(klasor)` (gen-bolge'den, testler icin); `YER_TARIFI[no].spawn: [kind, dx, dy, { label }?][]`; dosyalar `34-dag-duragi.tmj` (322, 66), `35-koy-duragi.tmj` (40, 330), `36-vadi-duragi.tmj` (722, 420), yol acik kalacak sekilde +-6 karo.

- [ ] **Step 1: Testler** (`yerler`, gecici klasorde):
  - 6.1 36 dosya; hepsinde `spawns` katmani; ilk icerik tasarim bolum 10'daki listeyle ayni (6 insan, 19'da 6 koyun, 12'de 2 tas + 2 bakir, 11'de 2 olta yeri, 22'de 3 karga, 14/3/23'te 4/4/5 iskelet, 26'da 4 `ore_iron`, 5 durak).
  - 6.2 `spawns`siz eski dosya -> katman ve set eklenir, oteki katmanlar bayt bayt ayni.
  - 6.3 `spawns` varsa (tasinmis, silinmis, BOS bile olsa) `gen:yerler` dokunmaz; tasinan spawn `gen:bolge` ciktisinda yeni yerinde.
  - 6.4 `spawns`ta `meadow_spawn` disi karo, dondurulmus karo, pencere disi ayak ya da `label`siz `station_coach` -> dosya, katman ve kareyle sorun satiri.
  - 6.5 duraklarin `label`lari `Kasaba Durağı, Değirmen Durağı, Dağ Yolu Durağı, Köy Yolu Durağı, Vadi Yolu Durağı`; her birinin bir karo guneyi yurunur ve baslangictan ulasilir; 6 karo icinde isik var (ates ya da fener).
  - 6.6 04, 12, 26'da yalniz tasarimdaki nesneler degisti (durak binasi eklendi; 2 + 3 sus damar silindi).
- [ ] **Step 2: Dustugunu gor, yaz.** Gorsel olarak bes duragi ve uc yeni yeri `gen-bolge --onizleme` ile AC ve bak.
- [ ] **Step 3: Uret** `npm run gen:yerler`, `npm run gen:bolge:force`; ikinci `gen:yerler` hicbir dosyaya dokunmaz.
- [ ] **Step 4: Eski testler** 3.1-3.3, 4.8, 6.2 yeni sayiyla. `npm run test:offline`.
- [ ] **Step 5: Commit** `Yer dosyalarina spawn katmani: insanlar, koyunlar, iskeletler ve bes durak`.

---

### Task 7: Serpme: canavarlar, madenler, kesilen agaclar

Tasarim bolum 4 ve 5 (iki tablo aynen), 10 (serpme kurallari), 12 (butce).

**Files:**
- Create: `tools/bolge/yasam.js`, `tests/yasam.test.mjs`
- Modify: `tools/gen-bolge.js`, `tools/bolge/bitki.js` (yalniz gerekirse: agaclarin adi disari verilir), `tools/bolge/tarif.js` (`tehlike` cokgenleri: `onizleme/bolge/yasam/taslak.mjs` `BOLGE` aynen), `assets/maps/meadowbrook_ovasi.tmj`, `tests/run.mjs`, `tests/bolge.test.mjs`, `docs/CONTENT.md` (yeni bolum 51: sayilari ve uzakliklari degistirmek)

**Interfaces:**
- Consumes: `arazi` (`yolYakin`, `suUzak`, `kose`), konmus nesneler, yer ve kasaba spawnlari.
- Produces: `yasamKur({ arazi, tarif, nesneler, bitkiler, sabitSpawnlar }) -> { spawnlar, bitkiler }` (`bitkiler`: kesilen agaclar cikmis, es turune donenler degismis); `TEHLIKE_SAYILARI`, `KAYNAK_SAYILARI`, `UZAKLIK = { guvenli: 24, yolKenari: 12, kapi: 3 }`.

- [ ] **Step 1: `tests/yasam.test.mjs`** (diskteki harita ve `bolgeKur` uzerinden):
  - 7.1 bolge ve tur basina adetler tasarim tablosunun +-%15'i; agac 443, maden 40/26/34/18, olta 26, kovan 12, ay mantari 40 (toplamlar yer dosyalariyla birlikte).
  - 7.2 demir yalniz guney kayaliginda; komur yalniz bati ve guney kayaliginda; ay mantari yalniz uc ormanda.
  - 7.3 her nokta yurunen karede (olta: suda, 2 karo icinde yurunen kiyi); yolda, parselde, kapi/varis noktasinin 3 karosunda ya da baska bir nesnenin ustunde degil.
  - 7.4 baslangictan her nokta (olta icin kiyisi) yuruyerek ulasilir.
  - 7.5 saldiran her canlinin (mizaci ya da `nightBuff.temperament`i `aggressive`) evi kasaba, parsel, durak, kamp ve insandan >= 24 karo, ana yol kenarindan >= 12 karo; iskelette yalniz yol kurali.
  - 7.6 her 3 x 3 chunk penceresinde spawn <= 100.
  - 7.7 kurt surusu: buyuk bozkir ve guney kayaliginda 3'lu, uyeler 2-4 karo arayla.
  - 7.8 kesilen agac bir sus agacinin yerinde: agac + `tree_*` toplami onceki agac sayisina esit; yabanda (kasaba siniri disinda) sus `cam`, `hus`, `agac_mese` kalmadi; kasaba ici ayni.
  - 7.9 iki kosu ayni baytlar; uretim < 20 sn; harita boyu butcede.
- [ ] **Step 2: Dustugunu gor, yaz.** Sayi tutmazsa ONCE yer secimi iyilestirilir; tasarim sayisi ancak alan gercekten yetmiyorsa degisir ve rapora yazilir.
- [ ] **Step 3: Bak.** `onizleme/bolge/yasam/serpme.mjs`: haritanin ustune butun spawnlari turune gore renkli nokta basan resim; obeklenme, bos kosegen ve izgara izi ara, duzelt.
- [ ] **Step 4: Uret, testler,** `npm run test:offline`. **Commit** `Bolgenin canlilari: canavarlar, madenler, olta yerleri, kesilen agaclar`.

---

### Task 8: Parsel kazigi ve satilik tabelasi

Tasarim bolum 8, ikinci madde.

**Files:**
- Create: `client/js/render/parselSus.js`, `tests/parsel-sus.test.mjs`
- Modify: `client/js/render/renderer.js` (`_collectVisible`, cizim dali), `client/js/assets.js` (gerekirse), `tests/run.mjs`

**Interfaces:**
- Consumes: `world.plots` (`{ x, y, w, h, o, oid }`), `data/plots.json` `gorsel`.
- Produces: `parselOgeleri(plots, cam, havuz) -> oge[]`; oge `{ dosya, x, y, sira }`: x orta, y ayak (dunya px), `sira` ayaga gore.

- [ ] **Step 1: Test.** 8.1 bos parsel 4 kazik + alt kenarin ortasinda 1 tabela, sahipli parsel 4 kazik. 8.2 `oid` gelince tabela kalkar, silinince doner (yeniden baglanmadan; plot guncelleme paketiyle). 8.3 kamera disi parsel oge uretmez; sinirda kalan uretir. 8.4 `sira` ayaga gore: tabelanin guneyindeki oyuncu onde, kuzeyindeki arkada. 8.5 kare basina yeni nesne uretilmez (havuz). 8.6 `gorsel` yoksa hic oge yok, hata yok.
- [ ] **Step 2: Dustugunu gor, yaz.** Carpisma ve insaat kurali eklenmez. Bugunku cizgi ve sahip adi kalir.
- [ ] **Step 3: Testler,** `npm run test:offline`. **Commit** `Parsel kaziklari ve satilik tabelasi`.

---

### Task 9: Olcum, gezinti ve belge

Tasarim bolum 12 ve 13 (9, 10).

**Files:**
- Create: `onizleme/bolge/yasam/{olcum,gezinti}.mjs` (git'te yok; ornek `onizleme/karga-ve-fps/olcum/tarayici.mjs`)
- Modify: `docs/CONTENT.md` 51, `docs/ARCHITECTURE.md` (deneme sahnesi `yerine`), gerekirse `tools/bolge/yasam.js` sayilari

- [ ] **Step 1: Gezinti** (deneme veritabani, 8096; basliksiz Chrome): gunduz ve gece, en az 12 yer (meydan, bes durak, parsel, kuzey ormani, buyuk bozkir, guney kayaligi, maden, agil, mezarlik). Oynanir: agac kes, tas kaz, balik tut, oduncuya mal sat, duraktan duraga git (3 akce), Kale'ye gir ve cik, kurda ok at. 0 sayfa hatasi. Goruntuleri AC ve bak.
- [ ] **Step 2: FPS.** Ekran siniri kapali, ayni sayfada spawnlar acik/kapali donusumlu, 8 nokta x gunduz/gece, kare SAYISI. Kayip > %10 olan yerde sayi azaltilir (tasarim +-%15 icinde; yetmezse rapora).
- [ ] **Step 3: Sunucu.** Yuk araci (8087, gecici veritabani), 20 oyuncu: tick suresi 913eaba'ya gore en cok +%20.
- [ ] **Step 4: Belge ve tam `npm test`** (arka planda, tek kosu). **Commit** `Bolge yasam: olcum, belge`.
