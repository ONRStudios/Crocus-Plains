# Gorsel 3. parca, 7. alt parca: E rozeti ve etkilesim cilasi - Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hedefin cevresindeki sari kutuyu kaldirip yerine, yalniz menzildeyken hedefin ustunde
beliren piksel "E" rozetini koymak; kapilara da rozet vermek; NPC'yi yakindaki oyuncuya dondurmek;
ust banttan rozetin zaten soyledigini cikarmak.

**Architecture:** "Hedef ne, adi ne, E is yapar mi, ust bantta ne yazar" sorularini DOM'suz saf bir
modul cevaplar (`client/js/etkilesim.js`); `main.js` hedefi bugunku kuralla secip bu bilgiyi
renderer'a verir, renderer rozeti etiketlerle ayni geciste (isik ve havadan sonra) basar. Rozet
PNG'si var olan arayuz simgesi uretecinden (`tools/ikonlar/hud.js`, `gen:ikonlar`) cikar.

**Tech Stack:** Node ES modulleri, 16x16 harf izgarasi + `tools/ikonlar/palet.js`, istemci duz ES
modulleri + canvas `drawImage`.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` bolum 13 (bu alt parca),
2 (hedefler), 3 (kisitlar), 14 (dogrulama).

## Global Constraints

- Sari kutu (`drawTargetRing`) kalkar. Rozet SUREKLI DEGIL, yalniz hedef menzildeyken gorunur
  (spec: "HEP degil, sadece belli yakinliktayken").
- Hedef secimi DEGISMEZ: en yakin etkilesilebilir entity `INTERACT_RANGE + 8` (36 px) icinde, en
  yakin kapi `PORTAL_USE_RANGE` (26 px) icinde; ikisi de varsa yakin olan.
- Istemci sekil cizmez: rozet PNG + `drawImage`. Yazi (`strokeText`/`fillText`) bugunku etiketlerle
  ayni bicimde serbest.
- Rozet dunyayla ayni piksel olceginde, TAM SAYI cihaz pikselinde cizilir (bulaniklik yok).
- Sunucu degismez: bu alt parca yalniz istemci, arac, test ve belge.
- Sprite olcusu PNG'den okunur; kod ve veri olcu yazmaz. Cizim capasi alt-orta (ayak noktasi).
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz. Cizimler belirlidir;
  `Math.random` yok.
- Yeni paket yok; her piksel bizim uretecimizden.
- `assets/maps/meadowbrook.tmj` ve `data/*.json` DEGISMEZ; yer bilgisi istemci koduna yazilmaz.
- Oyuncunun gordugu yazilar duzgun Turkce; kod yorumlari ve belgeler ASCII Turkce.
- Commit mesaji kisa ASCII Turkce, sonu: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `npm test` kendi sunucusunu kurar (8099); cevrimici test dosyalari TEK BASINA calistirilmaz
  (8080'e gider); 8080/8098 sunucularina ve veritabanlarina dokunulmaz.

## Kararlar (plan yazarinin, spec'in biraktigi yerler)

- K1 Rozet sayfasi `assets/sprites/ui/e_rozeti.png`, 48x32: 16x16 hucre, 3 sutun (belirme karesi)
  x 2 satir (0 = acik, 1 = soluk). Tus cizimi hucrenin ALT satirina oturur, yatayda ortali.
- K2 Belirme: kare basina 60 ms, son kare durur. Hedefin KIMLIGI degisince bastan baslar; ayni
  hedefin hali degisince (kapi acildi, seviye yetti) baslamaz.
- K3 SOLUK ROZET: E'ye basinca sunucu reddedecekse rozet soluktur, boylece olmayan bir sey vaat
  etmez. Haller: ugras seviyesi yetmiyor, gereken alet ne elde ne cantada, baskasinin kapisi,
  baskasinin tarlasi, baskasinin sandigi (oyuncu o parselin icinde degilken).
- K4 Rozetin altinda kisa ad yazar. Ustunde zaten yazisi olan hedefte (NPC adi, stant, kiralik
  tabela) ad IKINCI KEZ yazilmaz; rozet o yazinin ustune cikar.
- K5 Stant ve kiralik tabela yazisi bugun ayaktan sabit 16 px yukarida, yani 40 px'lik standin
  ortasinda duruyor. O da cizimin tepesine cikar; rozet ile yazi tek yukseklik hesabi kullanir.
- K6 "Tepe" resmin GORUNEN tepesidir: balik noktasinda 6, cevherde 7, yikik tabelada 19 bos satir
  var; rozet bos satirlarin ustunde havada kalmaz.
- K7 Kapinin rozeti kapi ayagindan 40 px yukarida (`KAPI_TEPE`). Olcum: Kale kapisi 38, oteki
  kapilar 24-28 px, kapi ustu dukkan levhalari 26-38 px; 40'ta hicbiri ortulmez, esikte duran
  oyuncunun adi da (25-29 px) ortulmez. Haritada kapi boyu yazmiyor, harita degismiyor.
- K8 Ust bant `#target-info` KALIR ama yalniz rozetin soylemedigini yazar (Task 2'deki tablo).
  "E ile topla / konus / ac / gir" kalkar.
- K9 NPC donusu yalniz cizimdir: `e.f` degismez, oyuncu uzaklasinca NPC eski yonune doner.
- K10 `ui.png`'den son kullanan sari kutuydu. Halka kalkinca yetim kalanlar silinir: `UI`, `drawUI`,
  `drawTargetRing`, `PATHS.ui`, `genUI`, `assets/sprites/ui/ui.png`, `assets/sprites/ui/_LAYOUT.txt`.
- K11 `GORSEL_SURUMU` `'g3-6'` kalir: yerinde degisen PNG yok, yalniz yeni dosya var.

## Review Focus

1. Ekran olcegi 1.25/1.5 (dpr): rozet tam sayi cihaz pikseline oturmali, yoksa bulanir (Task 2).
2. Agac haritanin ust kenarindayken rozet ekranin disina tasmali DEGIL; grup asagi kayar (Task 2).
3. Resmi henuz yuklenmemis ya da tanimi bilinmeyen hedef: cokme yok, yedek yukseklik kullanilir ve
   yanlis deger onbellege alinmaz (Task 2).
4. Oyuncu NPC'nin tam caprazinda ya da tam ustunde: yon her karede gidip gelmez (Task 3).
5. Gece, sis ve yagmurda rozet okunur: isik ve hava cizildikten SONRA basilir (Task 2).

---

### Task 1: Rozet cizimi ve cizim islevi

**Files:**
- Modify: `tools/ikonlar/hud.js` (ihrac `ROZET`), `tools/gen-ikonlar.js` (`arayuzSayfalari`)
- Create: `assets/sprites/ui/e_rozeti.png` (`npm run gen:ikonlar`, `--force` KULLANMA)
- Modify: `client/js/assets.js` (`PATHS.rozet`, `buildImageManifest`), `client/js/render/sprites.js`
- Create: `tests/etkilesim.test.mjs`; Modify: `tests/run.mjs` (cevrimdisi paket satiri)

**Interfaces:**
- Produces: `ROZET = { acik: [g0, g1, g2], soluk: [g0, g1, g2] }` (16x16 izgaralar);
  `PATHS.rozet = '/assets/sprites/ui/e_rozeti.png'`;
  `drawRozet(ctx, kare, soluk, x, y, olcek)`: 16x16 hucreyi alt-orta noktasi (x, y) olacak sekilde
  `16*olcek` boyunda basar; resim yuklu degilse hicbir sey cizmez.

**Cizim:** Tepeden hafif bakilan klavye tusu. Son kare (2): 13 en x 13 boy kadar, koyu dis cizgi
(`K`), krem ust yuz (`2`, isik kenari `1`), altta 2-3 px koyu yan yuz (tus kalinligi), ortada net
5x5 civari "E" (`K` ya da `4`). Kare 0: kucuk, yassi tus, harf yok ya da 2-3 px iz. Kare 1: tusun
yukari sicradigi an (son halden 1-2 px yuksek). Soluk satir: ayni cizim, gri-mor tonlar, ayni harf;
acik satirdan ilk bakista ayrilir ama harf okunur.

- [ ] **Step 1: Testleri yaz** (`tests/etkilesim.test.mjs`, depodaki `ok(ad, kosul, ayrinti)` duzeni)
  - `1.1` PNG 48x32 ve uretecin ciktisiyla piksel piksel ayni (`arayuzSayfalari()`).
  - `1.2` her hucre dolu ve hucreler arasinda tasma yok: her hucrenin dolu pikselleri yatayda
    ortali (sol ve sag bosluk farki en cok 1) ve alt satira (y=15) degiyor.
  - `1.3` belirme: kare 0'in boyu < kare 2'nin boyu < kare 1'in boyu + 1 ve ust kenar kare 1'de en
    yukarida; uc kare birbirinden farkli.
  - `1.4` harf okunur: iki satirin son karesinde "E" renginin tus yuzune WCAG kontrasti >= 4.5
    (acik) ve >= 3 (soluk); iki satirin ortalama parlakligi en az %20 ayrisir.
  - `1.5` `buildImageManifest({})` `PATHS.rozet`'i iceriyor.
  - `1.6` `drawRozet(ctx, 2, true, 100, 60, 3)` tek `drawImage` cagirir: kaynak `32,16,16,16`,
    hedef `76,12,48,48`; resim yokken cagri yok.
- [ ] **Step 2:** `node tests/etkilesim.test.mjs` -> FAIL (`ROZET` yok).
- [ ] **Step 3:** Izgaralari, sayfa uretimini ve `drawRozet`'i yaz; `npm run gen:ikonlar`.
- [ ] **Step 4:** Sayfayi 12 kat buyutup AC ve bak; hem acik cim (`#4f8f3f`) hem gece zemininde
  (`#14202c`) dene. Tus ve harf ilk bakista "E tusu" okunmuyorsa yeniden ciz.
- [ ] **Step 5:** Test PASS; `npm run test:offline` yesil; commit `E rozeti: piksel tus cizimi`.

### Task 2: Rozet oyunda, kapilar, ust bant; sari kutu kalkar

**Files:**
- Create: `client/js/etkilesim.js`
- Modify: `client/js/main.js` (`updateTarget`, `enterScene`, `loop`), `client/js/world.js`
  (`displayName`), `client/js/render/renderer.js` (`render`, `_drawLabels`),
  `client/js/render/sprites.js`, `client/js/assets.js`, `tools/gen-placeholder-assets.js`
- Delete: `assets/sprites/ui/ui.png`, `assets/sprites/ui/_LAYOUT.txt`
- Modify: `docs/CONTENT.md` (satir ~215 `ui.png`, ~2362 hedef ipucu, yeni bolum 46), sari halkayi
  anlatan yorumlar (`world.js`, `ui-gorsel.test.mjs` ~217)
- Test: `tests/etkilesim.test.mjs`

**Interfaces:**
- Consumes: Task 1 `drawRozet`, `PATHS.rozet`.
- Produces (`client/js/etkilesim.js`, DOM yok, modul duzeyinde durum yok):
  - `HEDEF_MENZILI = INTERACT_RANGE + 8`, `KAPI_TEPE = 40`, `ROZET_KARE_MS = 60`,
    `ALET_ADI = { axe: 'balta', pickaxe: 'kazma', rod: 'olta' }`
  - `rozetKaresi(gecenMs) -> 0 | 1 | 2`
  - `hedefBilgisi({ e, kapi }, d) -> null | { kimlik, e, kapi, ad, soluk, ust, uyari }`;
    `d = { Data, ad(e), benimId, seviye(ugras), aletVar(tur), ayniParsel }`.
    `kimlik`: `'e:' + e.id` ya da `'k:' + kapi.id`. `ust`: ust banta yazilacak HTML ya da `null`.
  - `render(local, hedef, timeMs)`: ikinci deger artik bu nesne (ya da `null`).
  - renderer `_cizimTepesi(e) -> number`: gorunen tepe, ayaktan yukari dunya px.

**Ust bant tablosu** (`ust`; bos hucre = `null`):

| Hedef | `soluk` | `ust` | `uyari` |
|---|---|---|---|
| Kapi | hayir | | |
| Kaynak, hersey tamam | hayir | | |
| Kaynak, seviye yetmiyor | evet | `<b>Meşe</b> — Odunculuk sv.5 gerekli` | evet |
| Kaynak, alet yok (seviye tamam) | evet | `<b>Meşe</b> — balta gerekli` | evet |
| Les, NPC, istasyon, yerdeki esya | hayir | | |
| Kendi kapisi | hayir | `<b>Ahşap Kapı</b> — açık` / `— kilitli` | |
| Baskasinin kapisi | evet | yukaridaki + ` · Sahibi` | |
| Baskasinin tarlasi | evet | `<b>Tarla</b> · Sahibi` | |
| Baskasinin sandigi | `!ayniParsel` | `<b>Sandık</b> · Sahibi` | |
| Baskasinin oteki yapisi | hayir | `<b>Ad</b> · Sahibi` | |
| Kendi oteki yapisi | hayir | | |
| Kiralik tabela, bos | hayir | `<b>Batı Dükkânı</b> — kiralık` | |
| Kiralik tabela, dolu; stant | hayir | | |

Adlar ornektir; gercek ad `d.ad(e)` ve `Data.skills[...]`'ten gelir. Sahip adi (`e.n`) bossa ` · `
parcasi yazilmaz. Hedef yokken `updateTarget` bugunku arazi yazisini (`senin arazin`, `adına
kayıtlı`, `boş arazi...`) AYNEN yazmaya devam eder.

`aletVar(tur)`: `panels.inventory` icinde, eldeki ya da cantadaki esyalardan birinin
`Data.items[...].tool.type`'i `tur` ise dogru (sunucudaki `ensureTool` ile ayni soru).
`ayniParsel`: `world.plotAt(px, py)?.k === world.plotAt(e.rx, e.ry)?.k`.
`displayName`: istasyonun kendi adi varsa (`e.n`, "Batı Kapısı") o, yoksa tanimdaki ad.

**Yerlesim** (`_drawLabels`, css px, `z = cssScale`, `sx/sy` hedefin ayagi):
- `tepe = e ? _cizimTepesi(e) : KAPI_TEPE`; yazi satiri `sy - tepe*z - 6` (bugunku taban cizgisi);
  rozetin alti bu satirin 15 px ustunde. Kapinin ayagi `kapi.cx, kapi.cy`.
- Yazi: etiketi olmayan hedefte `hedef.ad`, bugunku yazi bicimi, renk `#f0e6d2` (soluksa `#b8aca0`).
- Rozetin ustu ekranin ustunden 2 css px'ten yukari cikacaksa yazi ve rozet birlikte asagi kayar.
- Rozet `setTransform(1,0,0,1,0,0)` altinda, yuvarlanmis cihaz pikselinde, `olcek = pixelScale`.
- Rozet ve adi butun etiketlerden SONRA cizilir (ustte kalir).
- `_cizimTepesi`: oyuncu/NPC `KARAKTER_TEPE`; `_spriteFileOf(e)` veren varliklarda
  `_spriteHeightOf(e)` eksi resmin ustteki bos satirlari; ekili tarlada ekinin boyu; gerisi
  `_spriteHeightOf(e)`. Bos satir sayisi resimden BIR KEZ okunur (`assets.js` `okuPiksel` ile ayni
  yontem; islevi paylas, kopyalama), yalniz resim yuklendikten sonra onbellege girer. Cok kareli
  seritte butun karelerin en ust dolu satiri gecerlidir.
- Stant ve kiralik tabela yazisi da `_cizimTepesi` kullanir (K5).

- [ ] **Step 1: Testleri yaz**
  - `2.1` `rozetKaresi`: 0, 59 -> 0; 60 -> 1; 120, 99999 -> 2.
  - `2.2` `hedefBilgisi` yukaridaki tablonun HER satiri icin (gercek `data/*.json` ile) `soluk`,
    `ust`, `uyari`; hedef yokken `null`; `ust` hicbir satirda "E ile" icermez.
  - `2.3` `resource_nodes.json`'daki her `tool` turunun `ALET_ADI`'nda adi var.
  - `2.4` tanimi bilinmeyen `e.k`: hata yok, `soluk` false.
  - `2.5` gercek `render()` ile: kaynak hedefte `e_rozeti` bir kez cizilir, isik ve havadan sonra;
    hedef `null` iken hic cizilmez.
  - `2.6` kapi hedefte rozetin alti ayaktan `40*pixelScale + (6 + 15)*dpr` cihaz px yukarida (±1).
  - `2.7` rozetin alti GORUNEN tepeye gore: `ore_stone` (7 bos satir) ile ayni boyda ama bos satiri
    olmayan resim ayni gorunen tepede ayni yukseklikte rozet alir; yikik tabela havada kalmaz.
  - `2.8` NPC'de ad bir kez yazilir (`fillText` cagrilari), rozet o yazinin ustunde; stant yazisi
    cizimin tepesinin ustunde.
  - `2.9` belirme: ayni kimlikle art arda kareler 0,1,2 ve sonra hep 2; kimlik degisince 0; ayni
    kimlikte `soluk` degisince kare geri gitmez.
  - `2.10` `dpr` 1, 1.25, 1.5, 2: rozetin hedef x/y/w/h degerleri tam sayi.
  - `2.11` hedefin ayagi ekranin ust kenarina yakinken rozetin y'si >= 0.
  - `2.12` resim yuklenmeden cagrilan `_cizimTepesi` sonra yuklenen resimde dogru degeri verir.
  - `2.13` `drawTargetRing`, `PATHS.ui`, `ui.png` istemcide ve araclarda kalmadi.
- [ ] **Step 2:** Kosup kirmizi oldugunu gor.
- [ ] **Step 3:** Modulu, renderer'i ve `main.js` baglantisini yaz; yetimleri sil (K10). `enterScene`
  hedef bilgisini de sifirlar.
- [ ] **Step 4:** `docs/CONTENT.md`: satir 215 `e_rozeti.png`'ye doner; 40. bolumdeki hedef ipucu
  paragrafi yeni kurala uyar; yeni `## 46. E rozeti ve etkilesim (gorsel yenileme 3, 7. parca)`:
  ne zaman gorunur, soluk ne demek, ust bantta ne kalir, kapi yuksekligi, yeni yapi/kaynak
  ekleyince ne yapmak gerekir (hicbir sey: olcu PNG'den), dosya ve komut tablosu.
- [ ] **Step 5:** Test PASS; `npm run test:offline` yesil; commit
  `E rozeti: hedefin ve kapinin ustunde, sari kutu kalkti`.

### Task 3: NPC yakindaki oyuncuya doner

**Files:**
- Modify: `client/js/etkilesim.js`, `client/js/render/renderer.js` (`_drawEntity` NPC dali),
  `docs/CONTENT.md` bolum 46
- Test: `tests/etkilesim.test.mjs`

**Interfaces:**
- Consumes: `HEDEF_MENZILI`.
- Produces: `npcYonu(onceki, dx, dy) -> 0..3` (`DIRECTIONS` sirasi; dx, dy = oyuncu - NPC);
  `NPC_BIRAKMA = HEDEF_MENZILI + 8`.

**Kural:** Buyuk eksen yonu secer (`|dx| > |dy|` ise sol/sag, degilse yukari/asagi). Ikisi de 2
px'ten kucukse onceki yon kalir. Aday oncekinden farkliysa ama oyuncu hala oncekinin baktigi
taraftaysa ve buyuk eksen kucugun 1.3 katindan azsa onceki yon kalir (capraz titremesi yok).
Donme `HEDEF_MENZILI` icinde baslar, `NPC_BIRAKMA` disinda biter ve `e.f`'ye doner. Yon her NPC
icin renderer'da tutulur; `e` nesnesine YAZILMAZ. Yalniz YEREL oyuncuya bakilir.

- [ ] **Step 1: Testleri yaz**
  - `3.1` dort ana yon ve baskin eksen; (0,0) ve (1,-1) -> onceki.
  - `3.2` capraz: onceki 2 (sag), (20, 21) -> 2; (20, 27) -> 0; tam caprazda 60 kare boyunca
    ±1 px oynayan oyuncuda yon en cok bir kez degisir.
  - `3.3` gercek `_drawEntity` ile: oyuncu 30 px solda -> karakter sayfasinin sol satiri cizilir;
    40 px'e cikinca hala sol (birakma siniri), 50 px'te `e.f` satiri; `e.f` hic degismez.
  - `3.4` oyuncu 40 px'ten yaklasirken (hic donmemisken) `e.f`; 35'te doner.
  - `3.5` iki NPC'nin yonu birbirine karismaz.
- [ ] **Step 2:** Kirmizi oldugunu gor. **Step 3:** Yaz.
- [ ] **Step 4:** Bolum 46'ya kisa NPC paragrafi. **Step 5:** Test PASS; `npm run test:offline`
  yesil; commit `NPC yakindaki oyuncuya doner`.
