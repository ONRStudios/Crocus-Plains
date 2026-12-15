# Gorsel 3. parca, 6. alt parca: kurulabilirler, ekin, yangin, hava - Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyuncunun kurdugu yapilari (cit, kapi, sandik, mesale diregi), tarlayi ve ekinleri,
yildirim atesini ve dunyadaki havayi (yagmur, sis, simsek) yeni tarzda PNG olarak cizmek; yol
ustunde bulunan dort gorunmezlik/siralama hatasini duzeltmek.

**Architecture:** Yeni duragan cizimler var olan kaynak tablosuna (`tools/dunya/kaynakSeti.js`)
satir olarak girer; uretec (`gen:kaynak`), maske ve sahiplik oradan kendiliginden gelir. Hava
cizimleri canli dunya tablosuna (`shared/canliCizim.js`, `gen:canli`) eklenir; yagmur/sis
konumlari DOM'suz saf bir modulde (`client/js/canli/yagis.js`) zamandan hesaplanir, renderer
onlari `canliListeCiz` ile basar.

**Tech Stack:** Node ES modulleri, `tools/dunya/firca.js` (Tuval, izgara, kontur, pngYaz),
`tools/png.js` (decodePNG), istemci duz ES modulleri + canvas `drawImage`.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` bolum 12.2 (bu alt parca),
3 (kisitlar), 14 (dogrulama). Tarz kaynagi: `tools/dunya/nesne.js` (`cit`, `tabela`, `fener`) ve
`tools/dunya/kaynak.js` (istasyonlar ve yikiklari).

## Global Constraints

- Ayni dosya adlari (spec 12.2): `assets/sprites/resources/` altinda `chest_wood`, `fence_wood`,
  `gate_wood`, `gate_wood_open`, `torch_post` ve `_ruined` halleri; `farmland`, `farmland_wet`,
  `farmland_ruined`; `crop_wheat`, `crop_potato`, `crop_carrot`; `wildfire_a`, `wildfire_b`.
- Yapi resim olculeri aynen: sandik 16x18, cit 16x20, kapi 16x22, mesale diregi 16x40, tarla
  16x16, yangin 32x32. Yikik hal saglam halle AYNI olcude (`tests/upkeep.test.mjs` 26).
- Istemci sekil cizmez: yalniz PNG + `drawImage` (spec 3). Istisna, oldugu gibi kalan ekran
  perdeleri: karanlik, sis gradyani (`tests/daylight.test.mjs` 73-75) ve yildirimin beyaz parlamasi.
- Sprite olcusu PNG'den okunur; kod ve veri olcu yazmaz. Cizim capasi alt-orta (ayak noktasi).
- `data/*.json`'da `shadow` ISIK KESEN sekildir; degismez. `shadowBlob` yer lekesidir.
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz; yer tutucu uretec yeni
  cizimleri `--force` ile de ezmez (sahiplik `KAYNAKLAR`'dan turer).
- Cizimler belirlidir (deterministik): ayni kod ayni PNG'yi verir; `Math.random` yok.
- Palet `nesne.js` / `kaynak.js` ihraclarindan (`INK`, `AHSAP`, `TAS`, `YOSUN`, `KESIK`, `DEMIR`,
  `ALEV`, `ALTIN`); yeni ton gerekiyorsa modulun basinda adiyla tanimlanir.
- Yeni paket yok; depo herkese acik, her piksel bizim uretecimizden.
- `assets/maps/meadowbrook.tmj` DEGISMEZ.
- Oyuncunun ve aracin gosterdigi yazilar duzgun Turkce; kod yorumlari ve belgeler ASCII Turkce.
- Commit mesaji kisa ASCII Turkce, sonu: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `npm test` kendi sunucusunu kurar (8099); cevrimici test dosyalari TEK BASINA calistirilmaz
  (8080'e gider); 8080/8098 sunucularina ve veritabanlarina dokunulmaz.

## Kararlar (plan yazarinin, spec'in biraktigi yerler)

- K1 `ui/weather.png` (saatin yanindaki simge) 1. parcada yeni tarzda cizildi
  (`tools/ikonlar/hud.js` `HAVA`, `gen:ikonlar`): DOKUNULMAZ. Spec'in "yagmur, sis, simsek yeni
  tarzda" istegi dunyadaki havaya uygulanir; bugun yagmur ve simsek vektor `stroke`, yani spec
  3'teki "istemci sekil cizmez" kuralina aykiri.
- K2 Cit `nesne.js` `cit()` ile ayni aile (kasabanin kendi citi): iki direk (govde x 1-3 ve 12-14;
  `shadow` desenindeki isik kesen direklerin yeri), boydan boya iki ray. Yan yana dizilince tek
  parca gorunsun: ray satirlarinda x 0 ve x 15 dolu, ayni renk ve INK DEGIL. Temas golgesini
  kendisi tasir (veride `shadowBlob: false`); kapi, sandik ve mesale tasimaz (lekeyi oyun koyar).
- K3 Cit ve kapi maskesi `bina` turu (ray ve direk tepelerinin acik rengi TOP, kalan FRONT):
  `agac` turu her karonun iki kenarini LEFT/RIGHT boyar ve dizili citte isik dikisi yapar.
  Mesale `fener` turu (`isik` = alev renkleri EMIT). Sandik ve butun yikiklar `agac`.
- K4 Kapi: kapali halde dikey tahtali kanat + capraz kusak + kilit; acik halde kanat sol direge
  yaslanmis (yandan), ortasi bos. Direkler iki halde ayni yerde.
- K5 Tarla karosu tam opaktir ve kenari yoktur: yan yana tarlalar tek buyuk tarla gorunur.
  Islak toprak kurudan belirgin koyu. Yikik tarla: catlak, otlarin bastigi toprak.
- K6 Ekin seridi 4 asama, hucre 16x20 (bugday karodan 4 px tasar). Ilk uc asama yesil; son
  asamanin olgun rengi yalniz o asamada: bugday altin basak, patates toprakta gorunen yumrular
  (`data/crops.json` `ripeColor` [206,170,108] tonunda), havuc turuncu omuzlar.
- K7 Toprak ZEMIN sayilir: yapilar siralanmadan once, yerde cizilir; yalniz ekin ayak sirasina
  girer. Bugun toprak ayak sirasinda oldugu icin tarlada duranin bacaklarini ortuyor.
- K8 Sulanan tarla bugun topraksiz gorunuyor: `spriteWet` on yukleme listesinde yok. Duzeltilir.
- K9 Yangin bugun hic gorunmuyor: `_drawFires` `drawWorldSprite`'a `'wildfire_a'` veriyor
  (`resources/...png` olmali) ve dosyalar on yukleme listesinde yok. Ikisi de duzeltilir. Iki
  kare; alttaki yanmis kutuk iki karede birebir ayni, yalniz alev degisir.
- K10 Yagmur damlasi DUSTUGU YONE egik (bugunku cizgi ters egik): sag ustten sol alta. Damla, sis
  tulu ve sicrama DUNYAYA bagli: oyuncu yuruyunce yagmur ekranla birlikte kaymaz.
- K11 Sicrama yerde (zemin gecisinde, entity'lerin altinda, isiktan once); damla, sis ve simsek
  isigin ustunde (bugunku yerinde).
- K12 `client/js/assets.js` `GORSEL_SURUMU = 'g3-6'` (Task 1'de).
- K13 Yer tutucu uretecin bu dosyalara ait cizim kodu durur (agaclar ve istasyonlarda oldugu gibi;
  `genCrops` ve `genRuins` yeni eklenecek ekin/yapi icin hala ise yarar); yalniz "DIKKAT" notlari
  yeni sahiplige gore guncellenir.

## Review Focus

- Hava gecisi sirasinda (yagmur sonerken sis acilirken) iki tur birlikte cizilir; liste yeniden
  kullanildigi icin biri otekini ezmemeli. Test 4.6.
- Cok genis ya da cok kucuk pencerede damlalar kenarda aniden belirip kaybolmamali, sayi alana
  gore artmali. Test 4.2.
- Tarlanin yikik + sulanmis + ekili hali: yikik toprak kazanir, ekin yine cizilir. Test 2.5.
- Resmi henuz yuklenmemis ya da bilinmeyen ekin/hava: cizim hata vermemeli, gerisi cizilmeli.
  Test 2.6 ve 4.7.
- Gece tarla: toprak isikta zemin gibi aydinlanmali, dik duran bir yuz gibi serit olusmamali.
  Test 2.4.

---

### Task 1: Cit, kapi, sandik, mesale diregi ve yikiklari

**Files:**
- Create: `tools/dunya/yapi.js`, `tools/yapi-katalog.js`, `tests/yapi-cizim.test.mjs`
- Modify: `tools/dunya/kaynakSeti.js` (TABLO + bas yorumu), `tools/dunya/kaynak.js` (yikik
  yardimcilari `yikik`, `tahta`, `tasTopak` ihrac), `tools/gen-placeholder-assets.js` (DIKKAT
  notlari), `client/js/assets.js` (K12), `tests/run.mjs` (CEVRIMDISI: `['yapi-cizim', 'kurulabilir, ekin, yangin ve hava cizimleri - olcu, birlesme, yikik, siralama']`),
  `package.json` (`yapi:katalog`), `docs/CONTENT.md` (bolum 21 + yeni bolum 45)
- Uretecle: `assets/sprites/resources/{fence_wood,gate_wood,gate_wood_open,chest_wood,torch_post,fence_wood_ruined,gate_wood_ruined,chest_wood_ruined,torch_post_ruined}.png` ve `.yuzey.png`

**Interfaces:**
- Consumes: `KAYNAKLAR` satir bicimi `[ad, cizimFn, kare, maskeTuru, maskeAyari]`; `renkKumesi(hexler)`.
- Produces:
  - `yapi.js`: `cit()`, `citYikik()`, `kapi(acik = false)`, `kapiYikik()`, `sandik()`,
    `sandikYikik()`, `mesale()`, `mesaleYikik()` -> `Tuval`; `YAPI_UST: string[]` (cit/kapi TOP
    renkleri), `MESALE_ISIK: string[]` (alev renkleri).
  - `tools/yapi-katalog.js` -> `onizleme/yapi/katalog.png`; icinde `SAHNELER = [{ ad, w, h, ciz(t, oku) }]`
    dizisi (`oku(rel)` diskteki PNG'yi Tuval olarak verir); sonraki gorevler buraya sahne ekler.
  - `tests/yapi-cizim.test.mjs`: yardimcilar `png(rel)`, `kutu(p)` (opak sinir kutusu, alfa >= 128),
    `parlaklik(p, filtre)`; sonraki gorevler kendi bolumlerini ekler (2.x, 3.x, 4.x).

- [ ] **Step 1: Failing tests** `tests/yapi-cizim.test.mjs`:
  - 1.1 dokuz ad `KAYNAKLAR`'da; diskteki PNG `ciz()` ile piksel piksel ayni; olculer Global
    Constraints'teki gibi; `sahibi('assets/sprites/resources/fence_wood.png') === 'gen:kaynak'`
    (maskesi ve `gate_wood_open` icin de).
  - 1.2 cit birlesmesi (K2): x 0'da opak olup INK olmayan satirlar ile x 15'tekiler ayni, en az 4
    satir, satir satir ayni renk; direk govdeleri x 1-3 ve 12-14'te (her sutunda en az 10 opak satir).
  - 1.3 cit ve kapi maskesinde LEFT ve RIGHT pikseli 0, TOP > 0, FRONT (opak, maskesi bos) > 0 (K3).
  - 1.4 kapi (K4): kapalida x 5..10, y 8..19 alaninin en az %60'i opak; acikta x 7..11 sutunlarinda
    opak piksel 0; sag direk (x 13..15) iki halde ayni satirlarda opak.
  - 1.5 mesale: maskede EMIT pikselleri = alev renkli pikseller (hepsi), en az 8 adet ve hepsi ust
    yarida; yikik mesalede `MESALE_ISIK` renginde piksel yok (sonmus).
  - 1.6 taban carpismayla ortusur (`tests/kaynak-seti.test.mjs` 6.8 kurali, +-2 px): cit 16x10,
    kapi (kapali) 16x10, sandik 14x8, mesale 6x4 (`data/buildables.json`'dan okunur).
  - 1.7 yikiklar: sinir kutusu yuksekligi saglamin en cok 0.6 kati, alt satiri dolu, saglamdan
    farkli; dort yikik birbirinden farkli.
  - 1.8 `GORSEL_SURUMU` `g3-6` ya da sonrasi (ayristirma `canavar-cizim` 5.6 gibi).
- [ ] **Step 2: Run** `node tests/yapi-cizim.test.mjs` - Expected: FAIL (modul yok).
- [ ] **Step 3: Implement** `yapi.js` + TABLO satirlari; `npm run gen:kaynak:force` (baska dosya
  degismemeli: `git status` yalniz bu gorevin PNG'leri). Sandik: kubbeli kapak, iki demir serit,
  altin kilit. Mesale: tas ayak, ahsap direk, demir sepet, alev. Yikiklar neyin yikildigini
  belli etsin: devrik direk + kirik ray; yere dusmus kanat; kapagi kopuk bos sandik; ortadan
  kirilmis direk + sonuk sepet.
- [ ] **Step 4: Katalog** `yapi-katalog.js`: 4x buyuk, cim zeminde; sahneler: tek tek dokuz cizim;
  cit-cit-kapi-cit-cit sirasi (kapali ve acik); dikey cit sutunu (16 px arayla, ayak sirasi);
  karakter boyu olcegi icin 20 px'lik duz cubuk.
- [ ] **Step 5: Verify** `node tests/yapi-cizim.test.mjs`, `kaynak-seti`, `surface`, `build`,
  `upkeep`, `canavar-cizim`, `karakter-cizim` PASS; katalogu gozle ac: birlesmede dikis yok,
  acik/kapali kapi bir bakista ayrisiyor.
- [ ] **Step 6: Belge** CONTENT.md 21: yeni yapi cizimi = `yapi.js` fonksiyonu + `kaynakSeti.js`
  satiri + `gen:kaynak`; elle PNG koymak da olur. Yeni bolum 45 "Kurulabilir, ekin, yangin ve hava
  cizimleri (gorsel yenileme 3, 6. parca)": K2-K4 kurallari, komutlar.
- [ ] **Step 7: Commit** `Kurulabilirler: yeni cit, kapi, sandik, mesale diregi ve yikiklari`

### Task 2: Tarla ve ekinler

**Files:**
- Create: `tools/dunya/ekin.js`
- Modify: `tools/dunya/kaynakSeti.js`, `client/js/assets.js` (`buildImageManifest`),
  `client/js/render/sprites.js` (`drawFarm` ikiye ayrilir), `client/js/render/renderer.js`,
  `tools/yapi-katalog.js`, `tests/yapi-cizim.test.mjs`, `docs/CONTENT.md` (bolum 34 Cizimler, 45)
- Uretecle: `farmland*.png`, `crop_*.png`

**Interfaces:**
- Consumes: Task 1 test yardimcilari ve `SAHNELER`; TABLO'da `maske` `null` olabilir.
- Produces:
  - `ekin.js`: `tarla(hal)` (`'kuru' | 'islak' | 'yikik'`), `ekin(id)` (`'wheat' | 'potato' | 'carrot'`)
    -> `Tuval` (64x20 serit); `OLGUN: Record<id, string[]>` (yalniz son asamada kullanilan renkler).
  - `sprites.js`: `drawFarmSoil(ctx, def, x, y, { wet, damaged })`, `drawCrop(ctx, crop, stage, x, y)`,
    `cropFrameSize(crop) -> {w, h} | null`; `drawFarm` kalkar.
  - `Renderer.prototype._drawTarlaZemini(ctx, list)`.

- [ ] **Step 1: Failing tests** (2.x; renderer testleri `tests/canli-gece.test.mjs` 7.10'daki sahte
  Image/tuval yontemiyle gercek PNG'leri yukler):
  - 2.1 uc toprak 16x16 ve tam opak (256 piksel alfa 255); islagin ortalama parlakligi kurudan en
    az 0.08 dusuk; kuru ve islakta her satirda |L(x0) - L(x15)| <= 0.12 ve her sutunda
    |L(y0) - L(y15)| <= 0.2 (K5); yikikta yesil (g > r ve g > b) en az 12 piksel.
  - 2.2 ekinler 64x20, dort hucre dolu ve birbirinden farkli; opak yukseklik asama 0 <= 1 <= 2 <= 3,
    asama 0 en cok 6 px, asama 2 en az 8 px.
  - 2.3 `OLGUN[id]` renkleri son hucrede en az 12 piksel, ilk uc hucrede 0; ortalama parlakligi kuru
    ve islak topragin ortalamasindan en az 0.15 farkli. Uc ekinin son hucresi birbirinden farkli.
  - 2.4 siralama (K7): `render` govdesinde `_drawTarlaZemini(` cagrisi `_drawShadow(` ve
    `_drawEntity(` dongusunden once; sahte ciziciyle `_drawEntity` tarla icin toprak CIZMEZ, ekin
    cizer; `_spriteBoxOf` ekili tarlada ekin hucresi (16x20), ekinsiz tarlada `null` doner (yuz
    isigi topragi dik yuz saymaz).
  - 2.5 `_drawTarlaZemini`: kuru -> `farmland.png`, `w: 1` -> `farmland_wet.png`, `d: 1, w: 1` ->
    `farmland_ruined.png`; yikik + ekili tarlada `_drawEntity` ekini yine cizer.
  - 2.6 resmi yuklenmemis ekin ve bilinmeyen `e.c`: hata yok, hicbir sey cizilmez.
  - 2.7 on yukleme listesi `buildImageManifest` gercek veriyle cagrilinca `farmland_wet.png`
    adresini icerir (K8; `loadContentData` diskten okuyan sahte `fetch` ile).
- [ ] **Step 2: Run** - Expected: 2.x FAIL.
- [ ] **Step 3: Implement** `ekin.js` + TABLO satirlari (maske `null`), `gen:kaynak:force`.
  Ekin her hucrede karonun karik duzenine oturan 2-3 bitki; bitki basina INK kontur.
- [ ] **Step 4: Implement** istemci: manifest `spriteWet`; `_drawTarlaZemini` `_drawPlots`'tan
  sonra, golgelerden once; `_drawEntity` tarlada yalniz ekin. `_spriteBoxOf`'un butun
  kullananlarini (`_collectVisible`, `_drawLitFaces`, tiklama/hedef halkasi) `null` doniste denetle.
- [ ] **Step 5: Verify** `node tests/yapi-cizim.test.mjs`, `farm`, `build`, `kaynak-seti`,
  `surface`, `shadow`, `sprite-format` PASS; katalog: 3x3 kuru ve islak tarla, her ekinin dort
  asamasi iki toprakta. Goz: tarla tek parca, olgun ekin 1x olcekte secilir.
- [ ] **Step 6: Belge + Commit** `Tarla ve ekinler: yeni cizimler, sulanan toprak gorunur, toprak zeminde`

### Task 3: Yildirim atesi

**Files:**
- Create: `tools/dunya/yangin.js`
- Modify: `tools/dunya/kaynakSeti.js`, `client/js/assets.js`, `client/js/render/renderer.js`
  (`_drawFires`), `tools/yapi-katalog.js`, `tests/yapi-cizim.test.mjs`, `docs/CONTENT.md` (26, 45)
- Uretecle: `wildfire_a.png`, `wildfire_b.png`

**Interfaces:**
- Produces: `yangin.js`: `yangin(kare)` (0 | 1) -> `Tuval` 32x32; `assets.js`:
  `export const YANGIN = ['resources/wildfire_a.png', 'resources/wildfire_b.png']` (manifest ve
  `_drawFires` bunu kullanir; `KARAKTER_GOLGE` gibi).

- [ ] **Step 1: Failing tests**:
  - 3.1 iki kare 32x32, birbirinden farkli; alttaki 5 satir birebir ayni; ikisinde de `ALEV`
    tonlarinin en az dordu; alt satir dolu (yere basar); yatay agirlik merkezi 16 +- 2.
  - 3.2 gercek kod, sahte cizici: `_drawFires` yanan ateste `wildfire_a.png` ya da `wildfire_b.png`
    cizer (hedef `x - 16`, `y - 32`), 110 ms sonra otekini; `t0`'dan once cizmez; son 900 ms'de
    alfa < 1; suresi dolan listeden duser.
  - 3.3 on yukleme listesi iki adresi de icerir.
- [ ] **Step 2: Run** - Expected: FAIL (3.2 ve 3.3 bugunku hatayi gosterir).
- [ ] **Step 3: Implement** cizim (yanmis kutuk ve kul + iki alev kumesi, yandan sicrayan diller,
  birkac kivilcim; tas cemberi YOK - kamp atesinden ayrilsin), TABLO satirlari (maske `null`),
  K9 duzeltmeleri.
- [ ] **Step 4: Verify** `node tests/yapi-cizim.test.mjs`, `daylight`, `canli-cekirdek`,
  `kaynak-seti` PASS; katalogda iki kare yan yana, yaninda kamp atesi.
- [ ] **Step 5: Belge + Commit** `Yildirim atesi: yeni cizim ve gorunmeme hatasi`

### Task 4: Yagmur, sis ve simsek

**Files:**
- Create: `client/js/canli/yagis.js`
- Modify: `shared/canliCizim.js`, `tools/dunya/canli.js`, `client/js/render/renderer.js`
  (`_drawWeather`, `_drawYagis` kalkar, `_drawBolts`, zemin gecisi), `tools/yapi-katalog.js`,
  `tests/yapi-cizim.test.mjs`, `docs/CONTENT.md` (26, 45)
- Uretecle: `assets/sprites/canli/{yagmur_damla,firtina_damla,sicrama,sis_tul,simsek,simsek_vurus}.png`

**Interfaces:**
- Consumes: Parca bicimi `{ ad, kare, x, y, ayna, alfa, sira }`, `canliListeCiz(ctx, liste, cam)`.
- Produces:
  - `shared/canliCizim.js`: `yagmur_damla {w:3,h:9,kare:1,ox:0,oy:9}`, `firtina_damla {w:6,h:12,kare:1,ox:0,oy:12}`,
    `sicrama {w:7,h:4,kare:3,ox:3,oy:3}`, `sis_tul {w:96,h:24,kare:2,ox:48,oy:12}`,
    `simsek {w:24,h:48,kare:3,ox:12,oy:48}`, `simsek_vurus {w:28,h:14,kare:1,ox:14,oy:10}`.
  - `yagis.js` (DOM'suz): `YAGIS = { rain: { damla: 'yagmur_damla', alan: 900, hiz: 420, egim: 0.28, sicramaAlan: 5200 }, storm: { damla: 'firtina_damla', alan: 420, hiz: 620, egim: 0.45, sicramaAlan: 2600 } }`;
    `class Yagis { damlalar(turId, guc, tSn, cam), sicramalar(turId, guc, tSn, cam), sisler(guc, tSn, cam) }`
    - her biri yeniden kullanilan kendi Parca dizisini doner (kare basina yeni nesne yok).
  - `simsekParcalari(bolt, cam, hedef) -> Parca[]` (vurus noktasindan ekranin tepesine dizilir).

- [ ] **Step 1: Failing tests**:
  - 4.1 damla cizimi DUSTUGU YONE egik (K10): en ust opak satirin ortalama x'i en alttakinden buyuk
    (iki damlada da); `sicrama` uc karede acilir (opak genislik artar); `sis_tul` en cok alfa <= 90
    ve dama gecisli kenar (kenar sutunlari saydam); `simsek`in her karesinde satir 0 ve 47'de
    yalniz x 11 ve 12 opak (parcalar kirilmadan ve aynali dizilir).
  - 4.2 damla sayisi `round(w * h / alan * guc)`; 320x180 ile 640x360 arasinda 4 kat; butun
    damlalar gorus + 12 px icinde; ekranin dort ceyreginde de damla var.
  - 4.3 hareket: ayni damla 10 ms sonra `dx = -hiz * egim * 0.01`, `dy = hiz * 0.01` (sarma olmayan
    damlalarda, 1e-6); kamera (10, 6) kayinca iki goruste de kalan damlanin DUNYA konumu degismez.
  - 4.4 sicrama bir dongu boyunca ayni dunya noktasinda, kare 0 -> 1 -> 2; sonraki dongude baska yerde.
  - 4.5 sis tulleri yavas kayar (dunya hizi 4-14 px/sn), alfa `guc` ile orantili, 640x360'ta en cok 12 tul.
  - 4.6 ayni `Yagis` ile arka arkaya `rain` (0.3) ve `storm` (0.7): ikinci cagri ikincinin ad, sayi
    ve alfasini verir; `guc <= 0.01`, `'clear'`, `'fog'` -> damla ve sicrama dizisi bos.
  - 4.7 bilinmeyen tur ve yuklenmemis resimde `_drawWeather` hata vermez; `renderer.js`'te
    `ctx.stroke(` yagmur ve simsek govdelerinde gecmez.
  - 4.8 `_drawBolts` sahte ciziciyle: parcalar vurus noktasindan ekranin ustune kesintisiz (her
    parcanin alti oncekinin ustu), `simsek_vurus` vurus noktasinda; suresi dolan yildirim duser.
  - 4.9 cizim sirasi: `render`'da sicrama `_drawShadow(` dongusunden once; damla ve sis
    `_drawWeather`'da (`_drawLight`'tan sonra).
- [ ] **Step 2: Run** - Expected: FAIL.
- [ ] **Step 3: Implement** cizimler (`canli.js`) + `npm run gen:canli` (yalniz yeni dosyalar yazilir).
  Saydamlik PNG'de; `Parca.alfa = guc` (hava oturunca 1: `canliCiz` `save/restore` yapmaz).
- [ ] **Step 4: Implement** `yagis.js` ve renderer baglantisi. Sarma kutusu gorus + 12 px; konum
  formulu `dunyaX = cam.x - 12 + mod(h_i * (W + 24) - t * hiz * egim - cam.x, W + 24)` (y icin ayni,
  isaret arti). Sis tulu yalniz `fog` turunun gecis payiyla; sis gradyani ve beyaz parlama aynen.
- [ ] **Step 5: Verify** `node tests/yapi-cizim.test.mjs`, `canli-cizim`, `canli-gece`,
  `canli-cekirdek`, `daylight`, `ui-gorsel` PASS; katalog: yagmur, firtina, sis ve simsek sahnesi.
- [ ] **Step 6: Belge + Commit** `Hava: yagmur, sicrama, sis ve simsek PNG olarak, yagmur dunyaya bagli`

---

## Bitis (denetleyici)

Son dal incelemesi, tek duzeltme dalgasi, `npm test` tam kosu, 8096'da goz denetimi (cit-kapi
sirasi, sulanan tarla, uc ekin, yangin, yagmur, firtina, sis; gunduz ve gece) ve kullaniciya
resimler. Merge yok: kullanici ister.
