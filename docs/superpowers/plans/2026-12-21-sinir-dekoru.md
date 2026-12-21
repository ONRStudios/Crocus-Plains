# Sinir dekoru Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bolge sinirlari icin Tiled'da su gibi boyanan uc yeni firca (orman, ucurum, kaya yigini), oyunda Tiled'daki gibi cizilen uzun karolar, suyla ayni yoldan gelen carpisma ve `npm test`'te sinir sizinti testi.

**Architecture:** Yeni karo seti `sinir_zemin` (16x48 karo, sanat hucrenin altina hizali, uc corner Wang seti) kodla uretilir. Istemci karo pisirmesi uzun karoyu alta hizalar ve alt chunk'taki uzun karonun tasmasini ust chunk'a da cizer. `harita:carpisma` yeni `sinir` katmanindan engel yazar; `sizintiBul` haritanin carpismasi uzerinde 4 komsulu yayilma yapar. Kucuk bir deneme haritasi yalniz `DENEME_SAHNE` cevre degiskeniyle acilir.

**Tech Stack:** Node 24, saf JS (ESM), paket yok. Cizim `tools/dunya/firca.js` (`Tuval`, `hash`, `pngYaz`). Testler `tests/*.test.mjs`, `tests/run.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-21-sinir-dekoru-design.md`

## Global Constraints

- Dal `sinir-dekoru`, worktree `C:/Users/onura/Desktop/Crocus Plains-gorsel3`. Push/merge YOK (kullanici ister).
- Yeni paket yok. `assets/maps/meadowbrook.tmj` ve `assets/tilesets/meadow_zemin.*` DEGISMEZ.
- Cizimde ve araclarda `Math.random` yok; cesitlilik `hash(x, y, tohum)` ile. Ayni girdi ayni baytlari verir.
- Kod yorumlari ASCII Turkce; oyuncuya ve araca giden metin duzgun Turkce (s, c, g, i, o, u harfleriyle).
- Commit mesaji kisa ASCII Turkce, son satir `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Cevrimici test dosyalarini TEK BASINA calistirma (8080'e baglanir). Hizli kontrol `npm run test:offline`; tam `npm test`'i kontrolcu calistirir. Node sureclerini ada gore oldurme; yalniz kendi baslattigini PID ile durdur.
- Sunucu denemesi yalniz `PORT=8096 HOST=127.0.0.1 DB_FILE=data/db/dunya-deneme.sqlite`. Kullanicinin 8080/8098 sunucularina ve `crocus.sqlite`'a dokunma.
- Karo adlari (tsj `type`): `sinir_orman`, `sinir_ucurum`, `sinir_kaya`. Engel turu: orman, ucurum ve kaya `duvar` (isigi tam keser; ilk surumde orman `govde` idi, golgesi kismi oldugu icin son incelemede `duvar` yapildi). Kural: `sinir` katmaninda en az 2 kosesi sinir olan kare kati.
- Gorunus kullanici secimi: orman "govdeli kenar" (`onizleme/sinir/orman-govde.png`), ucurum "ucurum yuzu" (`onizleme/sinir/kaya-ucurum.png`), kaya yigini (`onizleme/sinir/kaya-yigin.png`). Taslak ureticisi `onizleme/sinir/taslak.mjs` (git disi).

## Review Focus

1. Chunk'in ilk satirindaki uzun karonun tasmasi ust chunk'ta gorunmeli (ucurum chunk kenarinda kesik kalmasin) -> Task 2 test 2.3.
2. Var olan haritalar yeni carpisma adimindan etkilenmemeli: `carpismaOto` Meadowbrook ve ic mekanlarda bugunku `collision_oto`'yu birebir vermeli -> Task 3 test 3.5.
3. Bandin kesildigi yer (boyanmamis birkac karo, iki fircanin bulustugu yerde tek koseli kalan kare) yurunur bosluk birakir; sizinti testi onu karesiyle soylemeli. (Tek kose kalin bant ise "en az 2 kose" kuralinda zaten kati: iki ust kose.) -> Task 3 test 3.3b ve 3.3d.
4. Gecit dikdortgeni icindeki kenar kareleri sizinti degildir (portal alanlari `w`/`h`, `width`/`height` DEGIL) -> Task 3 test 3.3c.
5. Deneme sahnesi normal oyuna sizmamali: `DENEME_SAHNE` yokken yuklenmez; deneme olmayan kapali bir sahneyi (darkwood) acmaya calisan deger reddedilir -> Task 4 test 4.3 ve 4.4.

---

### Task 1: `sinir_zemin` karo seti (cizim, Wang, renk)

**Files:**
- Create: `tools/dunya/sinirDuzen.js` - karo setinin duzeni (tek kaynak)
- Create: `tools/dunya/sinir.js` - cizim ve tsj
- Create: `tools/gen-sinir-zemin.js` - uretici (`--force`, `--onizleme`)
- Create: `assets/tilesets/sinir_zemin.png`, `assets/tilesets/sinir_zemin.tsj` (ureticinin ciktisi, commit edilir)
- Modify: `package.json` - `"gen:sinir": "node tools/gen-sinir-zemin.js"`, `"gen:sinir:force": "node tools/gen-sinir-zemin.js --force"`
- Modify: `shared/tiles.js` - `TILE_COLORS`'a `sinir_orman: [38, 74, 44]`, `sinir_ucurum: [110, 108, 122]`, `sinir_kaya: [84, 82, 96]`
- Create: `tests/sinir-cizim.test.mjs`
- Modify: `tests/run.mjs` - `CEVRIMDISI`'ye `['sinir-cizim', 'sinir fircalari - karo seti, wang, uzun karo, renk']`

**Interfaces:**
- Produces (`tools/dunya/sinirDuzen.js`):
  - `SINIR = { sutun: 16, cesit: 3, karoW: 16, karoH: 48, hucre: 16, setler: ['orman', 'ucurum', 'kaya'], satir: { orman: 0, ucurum: 3, kaya: 6 }, satirSayisi: 9 }`
  - `sinirId(set: string, bit: number, cesit: number): number` = `(SINIR.satir[set] + cesit) * 16 + bit` (bit = kose biti SolUst=1 SagUst=2 SolAlt=4 SagAlt=8; sutun 0 bos, 15 dolu - `meadow_zemin` ile ayni)
  - `sinirCoz(local: number): { set, bit, cesit } | null`
  - `SINIR_ENGEL = { orman: 'duvar', ucurum: 'duvar', kaya: 'duvar' }` (son incelemede orman 'govde'den 'duvar'a)
  - `sinirTuru = (set) => 'sinir_' + set`
- Produces (`tools/dunya/sinir.js`):
  - `sinirResmi(): Tuval` - 256 x 432; her karonun KENDI hucresi resmin alt 16 pikseli (y 32..47), ustu (y 0..31) tasma alani
  - `sinirTsj(resim: Tuval): object` - Tiled tileset JSON'u
  - `sinirOnizleme(kose: string[]): Tuval` - kose haritasi (satir basina karakter: `.` bos, `o` orman, `u` ucurum, `k` kaya) uzerine cim ve fircalari Tiled gibi (alta hizali) dizer; hucredeki set = koselerinde bulunan en yuksek oncelikli set (ucurum > kaya > orman), bitler = sinir olan butun koseler

- [ ] **Step 1: Write the failing test** `tests/sinir-cizim.test.mjs` (ozelliklerini `tests/canavar-cizim.test.mjs` gibi `ok(ad, kosul, ayrinti)` ile say):

```js
// 1.1 tsj alanlari
tsj.name === 'sinir_zemin' && tsj.tilewidth === 16 && tsj.tileheight === 48
  && tsj.columns === 16 && tsj.tilecount === 144 && tsj.imagewidth === 256 && tsj.imageheight === 432
  && tsj.properties.some((p) => p.name === 'yuzey' && p.value === false)
// 1.2 Wang setleri: ad sirasi, corner, her birinde 45 wangtile; wangid meadow_zemin bicimi
tsj.wangsets.map((w) => w.name).join() === 'orman,ucurum,kaya' && tsj.wangsets.every((w) => w.type === 'corner' && w.wangtiles.length === 45)
// her (set, bit 1..15, cesit 0..2): wangtile.tileid === sinirId(set, bit, c) ve
//   wangid === [0, bit&2?1:0, 0, bit&8?1:0, 0, bit&4?1:0, 0, bit&1?1:0]
// 1.3 her gecis karosunun (bit 1..15) tiles[] type'i sinirTuru(set)
// 1.4 bit 0 karolari tamamen saydam (her set, her cesit)
// 1.5 bit 15 (ic): kendi hucresi (y 32..47) tamamen opak, tasma alani (y 0..31) tamamen saydam
// 1.6 kuzeyi yuksek kenar (bit 3): ucurum'da y <= 20 olan opak piksel var (yuz ~2 karo),
//     orman'da y <= 8 olan opak piksel var (agac tepesi 2-3 karo)
// 1.7 guneyi yuksek kenar (bit 12): her sette tasma alani tamamen saydam
// 1.8 kaya: hicbir karoda y < 24 opak piksel yok (yuksekligi yok)
// 1.9 belirlenimci ve commit'li dosyayla ayni: encodePNG(sinirResmi()) iki kez ayni bayt,
//     ve assets/tilesets/sinir_zemin.png ile ayni; sinirTsj(resim) assets/.../sinir_zemin.tsj ile ayni JSON
// 1.10 tileColor('sinir_orman'), ('sinir_ucurum'), ('sinir_kaya') TILE_COLOR_UNKNOWN degil
// 1.11 tools/dunya/sinir.js, tools/dunya/sinirDuzen.js, tools/gen-sinir-zemin.js icinde "Math.random" yok
```

- [ ] **Step 2: Run** `node tests/sinir-cizim.test.mjs` - Expected: FAIL (modul yok).

- [ ] **Step 3: Implement `sinirDuzen.js`, `sinir.js`, `gen-sinir-zemin.js`.** Cizim taslaklarin havasini tasir (renkler `tools/dunya/arazi.js` `PAL`, `tools/dunya/nesne.js` `TAS`, `YOSUN`, `INK`, agac paletleri; teknikler `onizleme/sinir/taslak.mjs`'te). Komsu karolar dikis gostermemeli: doku karo yerel koordinatiyla degil, karo icindeki konum + kose maskesiyle hesaplanir; ayni bit'in uc cesidi yalniz ic dokuda ayrisir. Yon kurali (spec 5.3): yuksek taraf kuzeyde olan gecis (ust koseler) tasar, guneyde olan tasmaz, dogu/bati yan profil. Tsj, `tools/gen-meadow-zemin.js`'in `meadow_zemin` tsj'si gibi kurulur (`version`, `tiledversion`, `margin`, `spacing`, `YUZEYSIZ`); ic karonun (bit 15) uc cesidine `probability` verilir ki genis bantta tekrar goze batmasin (`CIM_OLASILIK` gibi). Uretici var olan dosyanin ustune yalniz `--force` ile yazar (`gen-meadow-zemin.js`'teki `yazilabilir` kalibi). `--onizleme` bayragi `sinirOnizleme(...)` ile `onizleme/sinir/firca-onizleme.png` yazar: taslaklarla ayni sahne (ust kenarda orman bandi, altinda ucurum bandi, kosede kaya yigini, ortada bir bosluk).

- [ ] **Step 4: Run** `npm run gen:sinir:force && node tests/sinir-cizim.test.mjs` - Expected: hepsi gecti.

- [ ] **Step 5: Gorsel kontrol.** `node tools/gen-sinir-zemin.js --onizleme`, `onizleme/sinir/firca-onizleme.png`'yi ac (Read aracı resim gosterir) ve uc taslakla karsilastir: orman on sirada govdeler ve karanlik ic, ucurum ~2 karo yuz + yosunlu dudak + dipte golge, kaya ust uste kayalar; karo dikisi gorunmuyor. Raporuna onizlemenin yolunu ve ne gordugunu yaz.

- [ ] **Step 6: Run** `npm run test:offline` - Expected: butun paketler gecti.

- [ ] **Step 7: Commit** `git add tools/dunya/sinirDuzen.js tools/dunya/sinir.js tools/gen-sinir-zemin.js assets/tilesets/sinir_zemin.png assets/tilesets/sinir_zemin.tsj package.json shared/tiles.js tests/sinir-cizim.test.mjs tests/run.mjs` ; mesaj `Sinir fircalari: orman, ucurum ve kaya karo seti`.

---

### Task 2: Uzun karolari Tiled gibi cizmek

**Files:**
- Modify: `client/js/render/tilemap.js` - `_renderLayerSet` (~232-283), gerekirse `drawAnimated`
- Create: `tests/uzun-karo.test.mjs`
- Modify: `tests/run.mjs` - `CEVRIMDISI`'ye `['uzun-karo', 'uzun karo - Tiled gibi alta hizali, ust chunk a tasar']`

**Interfaces:**
- Produces (`client/js/render/tilemap.js`, saf, export):
  - `karoHedefi(tsW, tsH, mapTileW, mapTileH, tx, ty, tx0, ty0): { dx, dy, w, h }` - `dx = (tx - tx0) * mapTileW`, `dy = (ty - ty0 + 1) * mapTileH - tsH`, `w = tsW`, `h = tsH`
  - `tasmaSatiri(tilesets, mapTileH): number` - koleksiyon olmayan setlerde `max(ceil(tileHeight / mapTileH) - 1, 0)`'in en buyugu
- Consumes: Task 1'in `sinir_zemin.tsj` olculeri (16x48) yalniz testte ornek olarak; kod karo setinin adina bakmaz.

- [ ] **Step 1: Write the failing test** `tests/uzun-karo.test.mjs`. Istemci modulu icin `tests/etkilesim.test.mjs` 30-38'deki `registerHooks` ( `/shared/` -> diske) ve sahte `document` kalibini kullan; sahte baglam `drawImage` cagrilarini kaydetsin.

```js
// 2.1 16x16 karo eskisi gibi: karoHedefi(16, 16, 16, 16, 5, 7, 0, 0) -> { dx: 80, dy: 112, w: 16, h: 16 }
// 2.2 16x48 karo alta hizali: karoHedefi(16, 48, 16, 16, 5, 7, 0, 0).dy === 80
// 2.3 64x64 karolu harita, tek karo katmani; (3, 32)'de bir 16x48 karo (ikinci chunk satirinin ilk satiri).
//     _chunk(0, 0) pisirilirken bu karo dy === 480 ile cizilir; _chunk(0, 1) pisirilirken dy === -32 ile.
// 2.4 yalniz 16x16 karolu haritada _chunk(0, 0) cizim cagrisi sayisi degismedi (ek satir taranmaz):
//     tasmaSatiri([{ tileHeight: 16 }], 16) === 0 ve cagri sayisi === dolu kare sayisi
// 2.5 tasmaSatiri([{ tileHeight: 16 }, { tileHeight: 48 }], 16) === 2; koleksiyon set (koleksiyon: true) sayilmaz
```

- [ ] **Step 2: Run** `node tests/uzun-karo.test.mjs` - Expected: FAIL (export yok, 2.3 asagi tasar).

- [ ] **Step 3: Implement.** `_renderLayerSet` her satiri `karoHedefi` ile cizer ve chunk'in altindaki `tasmaSatiri` kadar satiri da tarar (harita icinde kalanlar); o satirlarda yalniz hucreden uzun karolar cizilir, tuval disina dusen kismi kendiliginden kirpilir. Tasma satiri constructor'da bir kez hesaplanir. Satir sirasi ustten alta kalir (alt satir ust satirin ustune boyanir). Animasyonlu hucreler (`canliKare`) eskisi gibi pisirilmez.

- [ ] **Step 4: Run** `node tests/uzun-karo.test.mjs` - Expected: hepsi gecti.

- [ ] **Step 5: Run** `npm run test:offline` - Expected: butun paketler gecti (yuzey, golge ve canli testleri dahil).

- [ ] **Step 6: Commit** `git add client/js/render/tilemap.js tests/uzun-karo.test.mjs tests/run.mjs` ; mesaj `Uzun karolar Tiled gibi alta hizali ve ust chunk a tasar`.

---

### Task 3: Sinir carpismasi ve sizinti testi

**Files:**
- Modify: `tools/dunya/harita.js` - `carpismaOto` (~98-125): su adimindan sonra `sinir` adimi
- Create: `tools/dunya/sizinti.js`
- Create: `tests/sinir.test.mjs`
- Modify: `tests/run.mjs` - `CEVRIMDISI`'ye `['sinir', 'sinir dekoru - carpisma, isik, harita rengi ve sizinti testi']`
- Modify: `tests/meadowbrook.test.mjs` - 8.2 (~118-119)

**Interfaces:**
- Consumes: Task 1 `sinirCoz`, `SINIR_ENGEL` (`tools/dunya/sinirDuzen.js`), `assets/tilesets/sinir_zemin.tsj`.
- Produces:
  - `carpismaOto(tmj, map, uyarilar)` sirasi: 1) su/derin, **2) `sinir` katmaninda karo `sinir_zemin`'den ve bit'inde en az 2 kose varsa -> `SINIR_ENGEL[set]` engeli**, 3) yurunur nesne -> 0, 4) diger nesne tabani. `sinir` katmani yoksa adim atlanir.
  - `sizintiBul(map: TiledMap): { toplam: number, kareler: Array<[x, y]> }` (`tools/dunya/sizinti.js`) - kati = harita disi ya da `map.collision[i] !== 0` (spawn sayilmaz); baslangic = `map.findZone('player_start')` ve `map.entries`; 4 komsulu yayilma; dis halkadaki (x=0, y=0, W-1, H-1) varilan kare, merkezi hicbir `map.walkPortals` dikdortgeninin (`x, y, w, h`) icinde degilse sizinti. `kareler` y sonra x sirali.

- [ ] **Step 1: Write the failing test** `tests/sinir.test.mjs`. Sentetik haritalar bellekte kurulur: yol `assets/maps/_sinir_sentetik.tmj` (diske yazilmaz; `readTilesetDefs` karo setlerini `../tilesets/meadow_zemin.tsj`, `../tilesets/sinir_zemin.tsj`, `../tilesets/meadow_engel.tsj`'den okur), katmanlar `cim`, `sinir`, `zones`, `collision_elle`, `collision_oto`; once `carpismaOto` ile `collision_oto` doldurulur, sonra `TiledMap` yeniden kurulur.

```js
// 3.1 acik her sahne (data/scenes.json, kapali degil) ISTISNA disinda: sizintiBul(map).toplam === 0
//     mesaj: `${id}: ${toplam} kenar karesi geçit dışında yürünür (${ilk 6 kare "x,y" bosluklu})`
// 3.2 ISTISNA = { meadowbrook: 'kenarı henüz boyanmadı; harita kullanıcının (bölüm 48)' };
//     istisna sahne sizmiyorsa: `${id}: artık sızmıyor, ISTISNA listesinden sil`
// 3.3a 20x12 sentetik, kenar boyunca 2 kose kalin orman bandi, ortada player_start -> toplam === 0
// 3.3b ayni harita, ust bantta 3 karo genisliginde BOYANMAMIS bosluk (o sutunlarda sinir kosesi yok) -> toplam > 0 ve kareler o boslugun (x, 0) kareleri
// 3.3d ayni harita, ust bant yalniz dis kose satirinda (tek kose kalin) -> toplam === 0 (satir 0 karelerinin iki ust kosesi sinir: kati)
// 3.3c 3.3b + o boslugu kapsayan walk portal dikdortgeni (zones: kind portal, mode walk) -> toplam === 0
// 3.4 carpismaOto: 2 kosesi orman, ucurum ya da kaya olan kare -> meadow_engel 'duvar' gid; 1 kosesi -> 0
// 3.5 collision_oto katmani olan her harita (data/scenes.json, kapali dahil): carpismaOto(tmj, map)
//     dizisi dosyadaki collision_oto.data ile birebir ayni (Meadowbrook ve ic mekanlar etkilenmedi)
// 3.6 isik: sentetik harita data/tile_shadows.json ile kurulur; uc fircanin 2 ve 4 koseli kati kareleri map.isOpaqueTile(tx, ty) === true
// 3.7 harita rengi: bolgeHaritasiPikselleri(map)'te sinir karesi tileColor('sinir_orman') renginde, eflatun degil
```

- [ ] **Step 2: Run** `node tests/sinir.test.mjs` - Expected: FAIL (`sizinti.js` yok; 3.4, 3.6 sinir adimi yok).

- [ ] **Step 3: Implement** `carpismaOto` sinir adimi (karonun seti ve bit'i `sinirCoz(local)`; karo setinin adi `sinir_zemin` degilse atla) ve `sizintiBul`. `tools/harita-carpisma.js` degismez (sinir adimini `carpismaOto` uzerinden alir).

- [ ] **Step 4: Modify** `tests/meadowbrook.test.mjs` 8.2: beklenen sira `derin`'den sonra istege bagli `sinir` ile de kabul edilsin (`cim,acik_cim,yol,kum,su,derin[,sinir],nesneler,...`).

- [ ] **Step 5: Run** `node tests/sinir.test.mjs && npm run harita:carpisma` - Expected: test gecti; arac butun haritalar icin `0 kare değişecek`.

- [ ] **Step 6: Run** `npm run test:offline` - Expected: butun paketler gecti.

- [ ] **Step 7: Commit** `git add tools/dunya/harita.js tools/dunya/sizinti.js tests/sinir.test.mjs tests/run.mjs tests/meadowbrook.test.mjs` ; mesaj `Sinir carpismasi ve sinir sizinti testi`.

---

### Task 4: Deneme haritasi, `DENEME_SAHNE` ve belge

**Files:**
- Create: `tools/gen-sinir-deneme.js`, `assets/maps/sinir_deneme.tmj` (ureticinin ciktisi)
- Modify: `package.json` - `"gen:sinir-deneme"`, `"gen:sinir-deneme:force"`
- Modify: `data/scenes.json` - yeni sahne `{ "id": "sinir_deneme", "name": "Sınır Denemesi", "map": "assets/maps/sinir_deneme.tmj", "kapali": true, "deneme": true, "pvp": false, "dayLengthMin": 48, "ambient": "meadow" }`
- Modify: `server/content/content.js` - `sahneleriAyir` (~34-43), `Content` constructor
- Modify: `server/index.js` (~196), `server/game/girisYeri.js` (~22)
- Modify: `tests/sinir.test.mjs` - 4.x testleri
- Modify: `docs/CONTENT.md` - sona `## 48. Sınır fırçaları: orman, uçurum, kaya yığını`

**Interfaces:**
- Consumes: Task 1 `sinirId`, `SINIR`; Task 3 `carpismaOto`, `sizintiBul`; `tools/dunya/harita.js` `zeminKatmanlari` (kose harfleri `g a p s w d`; sinir harfleri `o u k` zemin icin `g` sayilir).
- Produces:
  - `sahneleriAyir(scenesJson, { denemeSahne = '' } = {})` - `denemeSahne` `"deneme": true` olan bir sahneyse kapalidan cikar ve aciga ekler; degilse `hatalar`'a `DENEME_SAHNE=<id>: data/scenes.json'da "deneme": true olan bir sahne değil`
  - `new Content(rootDir, { denemeSahne } = {})`; `content.denemeSahne: string` (acildiysa id, yoksa `''`)
  - `girisYeri(world, character)`: `world.content.denemeSahne` yukluyse her giris onun baslangicina, `neden: 'deneme'`
  - `server/index.js`: `new Content(ROOT, { denemeSahne: process.env.DENEME_SAHNE || '' })`

- [ ] **Step 1: Write the failing tests** (`tests/sinir.test.mjs`'e ekle):

```js
// 4.1 sinir_deneme.tmj: sizintiBul(map).toplam === 0; sinir katmaninda uc setin de karosu var;
//     kenarda bir walk portal (to: 'meadowbrook'), player_start var
// 4.2 sinir_deneme'de dogu ucurumunun guneye bakan yuzu 32. satirda (chunk siniri):
//     (x, 32) karelerinin en az biri sinir_zemin ucurum bit 3 karosu
// 4.3 sahneleriAyir(scenesJson) -> kapali.has('sinir_deneme'); new Content(ROOT).sceneList'te sinir_deneme yok
// 4.4 sahneleriAyir(scenesJson, { denemeSahne: 'darkwood' }).hatalar[0] ===
//     'DENEME_SAHNE=darkwood: data/scenes.json\'da "deneme": true olan bir sahne değil'
// 4.5 sahneleriAyir(scenesJson, { denemeSahne: 'sinir_deneme' }): kapali'da yok, acik'ta var, hatalar bos
// 4.6 girisYeri({ content: { denemeSahne: 'sinir_deneme' }, scenes: Map(sinir_deneme -> sahte sahne), defaultScene }, karakter)
//     -> scene sinir_deneme, x/y onun startPoint'i, neden 'deneme'
```

- [ ] **Step 2: Run** `node tests/sinir.test.mjs` - Expected: 4.x FAIL.

- [ ] **Step 3: Implement** `gen-sinir-deneme.js` (`tools/gen-dunya-deneme.js` kalibi: `--force` olmadan ustune yazmaz; karo seti `firstgid` hesabi ayni). Harita 64x40: bati kenarda derin su bandi (kumlu kiyi), kuzeyde orman bandi ve ortasinda (karo 28-31) yol + harita kenarinda `gate_meadowbrook` walk gecidi (`kind: portal`, `to: meadowbrook`, `mode: walk`, `label: Meadowbrook`), doguda ucurum bandi (satir 0-32, guney yuzu 32. satirda), guneydoguda kaya yigini, guneyde orman bandi; `player_start` ortada (32, 20). Bantlar koselerde ust uste biner (birlesimde set onceligi `sinirOnizleme` ile ayni: ucurum > kaya > orman, bitler = sinir olan butun koseler). Katmanlar: `cim, acik_cim, yol, kum, su, derin, sinir, nesneler, spawns, zones, lights, collision_elle, collision_oto`; `collision_oto` `carpismaOto` ile. Ardindan `sahneleriAyir` / `Content` / `girisYeri` / `index.js`. `session.js` girisi `neden` ile loglar; 'deneme' icin ek bir sey gerekmez.

- [ ] **Step 4: Run** `npm run gen:sinir-deneme:force && node tests/sinir.test.mjs` - Expected: hepsi gecti.

- [ ] **Step 5: Duman denemesi.** PowerShell: `$env:DENEME_SAHNE='sinir_deneme'; $env:PORT='8096'; $env:HOST='127.0.0.1'; $env:DB_FILE='data/db/dunya-deneme.sqlite'; node server/index.js` (arka planda). Beklenen: sunucu acilir, gunlukte `sinir_deneme` sahnesi yuklenir, hata yok. Kendi PID'ini durdur. (Tarayicida gezmeyi kontrolcu yapar.)

- [ ] **Step 6: Write** `docs/CONTENT.md` `## 48. Sınır fırçaları: orman, uçurum, kaya yığını`: haritaya `sinir_zemin` karo setini eklemek; `sinir` katmanini `derin` ile `nesneler` arasina acmak; Terrain Sets'ten `orman` / `ucurum` / `kaya` ile boyamak; iki firca bulusurken bantlari ust uste bindirmek (yoksa birlesimde tek koseli bosluk kalir, sizinti testi soyler); `npm run harita:carpisma:force`; `npm test` sizinti mesajinin anlami; Meadowbrook istisnasinin kalkmasi (`tests/sinir.test.mjs` `ISTISNA`); deneme haritasi ve `DENEME_SAHNE` ile acmak (PowerShell satiri); fircayi yeniden cizmek `npm run gen:sinir:force` ve `--onizleme`.

- [ ] **Step 7: Run** `npm run test:offline` - Expected: butun paketler gecti.

- [ ] **Step 8: Commit** `git add tools/gen-sinir-deneme.js assets/maps/sinir_deneme.tmj package.json data/scenes.json server/content/content.js server/index.js server/game/girisYeri.js tests/sinir.test.mjs docs/CONTENT.md` ; mesaj `Sinir deneme haritasi, DENEME_SAHNE ve belge`.

---

### Son kontrol (kontrolcu)

- Tam `npm test` arka planda (65 + 3 paket bekleniyor).
- Deneme sunucusu `DENEME_SAHNE=sinir_deneme` ile 8096'da; tarayici bolmesinde orman kenari, ucurum (32. satirdaki chunk sinirinda kesik yok), kaya yigini, su ve gecit; gece aydinlatmasi; ekran goruntusu `onizleme/sinir/`'deki taslaklarla karsilastirilir ve kullaniciya gonderilir. Sunucu kendi PID'iyle durdurulur.
