# Magara 1A (Gezilen Magara) Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Meadowbrook'taki magara agzindan girilen, uc buyuk katli, karanlik, asil cizimli ve kaynakli magara oynanir hale gelir.

**Architecture:** Zemin ve kaya `tools/ic/magara/`daki plandan tek resim olarak boyanir, 16 px karolara bolunur; harita dosyalari Tiled'da acilir. Karanlik, isik turleri, `disari`, varis korumasi ve canavarin iz surmesi butun sahnelerin ortak koduna eklenir. Sandik, Ağ Anası, ayinin hucumu ve fener YOKTUR (1B).

**Tech Stack:** Node 24, duz JS ESM, canvas 2D, Tiled JSON. Yeni paket yok.

**Spec:** docs/superpowers/specs/2026-12-30-ic-mekanlar-design.md (asagida "tasarim"; her gorev ilgili bolumu okur)

## Global Constraints

- Yeni paket yok. Depo herkese acik: sir ve kisisel bilgi yok. Yalniz kendi urettigimiz cizim.
- BAYT BAYT AYNI kalir: `assets/maps/meadowbrook.tmj`, `assets/maps/yer/*.tmj`, `assets/tilesets/meadow_zemin.*`, `assets/tilesets/meadow_engel.*`. `meadowbrook_ovasi.tmj` yalniz Gorev 11'de, `npm run gen:bolge:force` ile degisir. `gen:meadowbrook:force`, `gen:yerler`, `harita:carpisma:force` (depodaki haritalara) CALISTIRILMAZ.
- `.claude/launch.json` degismez.
- Oyuncuya ve arac kullanana yazilan metin duzgun Turkce (ğüşıöç); kod yorumu ve test adi ASCII Turkce. Yorum kisa ve anlamli; sikistirilmis tek satirlik deneme kodu depoya GIRMEZ.
- `Math.random` cizimde ve araclarda yok: ayni girdi ayni bayti verir.
- Var olan isik turlerinin rengi, yaricapi, halesi ve titremesi degismez (kullanici: "renkler ayni kalsin").
- Hiz tavanlari kodda kalir (kovalama 0,92 x oyuncu). Veritabani semasi degismez.
- Taslak araclar `onizleme/magara/*.mjs` (git'te yok, SILINMEZ, degistirilmez) ve atilir dal `ic-kaba-deneme-2` (`git show ic-kaba-deneme-2:<yol>` ile okunur, merge EDILMEZ) kaynak olarak kullanilir. Denemenin begenilen gorunusu korunur: kullanici "harita tasarimin gayet basarili" dedi.
- Cevrimici test dosyasi tek basina calistirilmaz (8080'e gider). Tek dosya `node tests/<ad>.test.mjs` yalniz `tests/run.mjs` CEVRIMDISI listesindekiler icin. Butun cevrimdisi: `node onizleme/gece-ayar/cevrimdisi.mjs` (~2 dk). Sunuculu: `node tests/run.mjs --online` (arka planda, ~8 dk). Ayni anda iki sunuculu kosu YOK (port 8099).
- Yeni test dosyasi `tests/run.mjs` CEVRIMDISI listesine ASCII aciklamayla eklenir. Uzun isleri bagimsiz parcalara ayirip ayni anda kos; olcum betigi yaklasik bir dakikada biter.
- 8080, 8093, 8094, 8096, 8098 sunucularina ve `data/db/*.sqlite` dosyalarina dokunulmaz (kosucunun `test.sqlite`'i haric). `C:/Users/onura/Desktop/Crocus Plains/` klasorune girilmez. Surec adla oldurulmez, yalniz kendi baslattigin PID. Kendi gecici sunucun: 8087, gecici DB ile.
- Ciplak `git stash` yok. Push yok. Dal: `magara`.
- Commit iletisi kisa ASCII Turkce, sonunda `Co-Authored-By: <kendi model adin> <noreply@anthropic.com>`.
- Her gorevin sonunda butun cevrimdisi testler gecer. Eski bir beklenti yeni gercege gore degisiyorsa raporda paket ve test numarasiyla soylenir; oyun kodu testi gecirmek icin degistirilmez.

## Review Focus

1. Oyuncu orumcek isirigiyla yavaslarken istemci eski hizla yurur -> karakter geri ziplar (Gorev 6, test 6.4).
2. Oyuncu halattan inerken baglanti kopar, geri girer -> ayni katta uyanir, korunur, iz ve kovalayan yok (Gorev 3, test 3.4).
3. Canavar nehrin karsisindaki oyuncuyu gorur, oyuncu kiyi boyunca gidip gelerek ok atar -> canavar kiyida suruklenip sonsuza dek hedef olmaz, 4 sn'de doner (Gorev 4, test 4.6).
4. Kullanici Tiled'da dikiti tasir, kaydeder, sonra uretec yeniden calisir -> uretec ustune yazmaz ve ne yapacagini soyler; engel tasinan yere gecer (Gorev 10, test 10.6 ve 10.7).
5. Meadowbrook'ta kapisi olan ama kapali ya da silinmis bir sahneyi `disari` gosterir -> sunucu acilista Turkce ve net hatayla durur, oyuncu bosluga dusmez (Gorev 2, test 2.3).

## Dosya duzeni

| Dosya | Is |
|---|---|
| `shared/tiles.js`, `shared/tiledMap.js`, `shared/shadow.js` | karo renkleri, isik ve gorus bayragi |
| `assets/tilesets/ic_engel.{png,tsj}`, `tools/gen-ic-engel.js` | magaranin engel karolari |
| `server/game/icMekan.js` | `disari` noktasi, sahne alanlarinin dogrulanmasi |
| `server/game/varis.js` | oyuncunun sicramasi: iz silinir, koruma baslar |
| `server/game/izSurme.js` | kovalarken ve donerken nereye yurunecegi |
| `tools/dunya/canavar/{yarasa,orumcek,ayi}.js` | uc canavarin cizim verisi |
| `tools/ic/magara/{plan,sekil,boya,cizim,yerlesim}.js` | plan verisi, plandan izgara, boyaci, sus cizimleri, elle ve serpilen yerlesim |
| `tools/dunya/icNesneSeti.js`, `tools/gen-ic-nesne.js` | `ic_nesne` seti |
| `tools/gen-ic-magara.js` | kat resimleri, karo setleri, haritalar |

---

### Task 1: Gorus bayragi ve magara karolari

Tasarim 6.2, 7.2.

**Files:**
- Modify: `shared/tiles.js`, `shared/tiledMap.js`, `shared/shadow.js` (`gorusAcik`), `package.json`
- Create: `tools/gen-ic-engel.js`, `assets/tilesets/ic_engel.png`, `assets/tilesets/ic_engel.tsj`
- Test: `tests/gorus.test.mjs`, `tests/karo-seti.test.mjs`

**Interfaces:**
- Produces: `TiledMap.gorusKeser(tx, ty): boolean` (harita disi true). `shared/tiles.js` `sightBlockedByTile(name): boolean`. Karo seti `ic_engel`, turleri sirayla `['duvar', 'kaya_yuzu', 'su', 'alcak']` (`IC_ENGEL_TURLERI`, `tools/dunya/zeminDuzen.js`'ten). Karo adlari `magara_zemin, magara_kaya, magara_duvar, su_magara, magara_ucurum`.

- [ ] **Step 1: Testleri yaz.**
  - Bellekte 12x6'lik harita, `collision_oto`'da sirasiyla `duvar`, `kaya_yuzu`, `su`, `alcak` sutunlari: `isOpaqueTile` -> true, false, false, false; `gorusKeser` -> true, true, false, false; dordu de `isSolidTile`.
  - `gorusAcik` `kaya_yuzu` sutununun iki yani arasinda false, `su` ve `alcak`ta true; hedefin KENDI karosu yine sayilmaz.
  - `hasLineOfSight` (isik) `kaya_yuzu`ndan gecer.
  - Var olan her `assets/maps/*.tmj` ve `assets/maps/yer/*.tmj`'de butun karolar icin `gorusKeser === isOpaqueTile`.
  - `lightPassesTile`: `su_magara`, `magara_ucurum`, `kaya_yuzu` true; `magara_kaya`, `magara_duvar` false. `TILE_COLORS`: `magara_zemin [98,86,73]`, `magara_kaya [20,17,20]`, `su_magara [32,88,105]`, `magara_ucurum [8,8,12]`, `magara_duvar [76,69,70]`.
  - `meadow_engel.tsj` hala 4 karo; `ic_engel.tsj` 4 karo, `yuzey: false`.
- [ ] **Step 2: Kos, kaldigini gor.** `node tests/gorus.test.mjs; node tests/karo-seti.test.mjs`
- [ ] **Step 3: Uygula.** `TiledMap` ikinci bir `Uint8Array` tutar; `opaque`i kuran dongude doldurulur. `gorusAcik` `map.gorusKeser`'i okur; sahte haritalarda yoksa `isOpaqueTile`'a duser. `ic_engel` ayri settir: `meadow_engel`'e karo eklemek buyuk haritanin butun karo numaralarini kaydirirdi. Uretec `gen-meadow-zemin.js`'teki engel bolumunun bicimini izler, `--force` olmadan ustune yazmaz; npm: `gen:ic-engel`, `gen:ic-engel:force`.
- [ ] **Step 4: Butun cevrimdisi testler gecer.**
- [ ] **Step 5: Commit** `Gorus bayragi isiktan ayrildi: kaya yuzu isigi gecirir, gorusu keser`

---

### Task 2: Karanlik sahne ve disari

Tasarim 5 (tablo), 7.1, 7.4. `havaKaynagi` YAPILMAZ (kule adimi).

**Files:**
- Create: `server/game/icMekan.js`
- Modify: `server/game/scene.js` (`isNight`, `_refreshDarkness`, `netInfo`), `server/game/world.js` (`load`), `server/game/uyanma.js`, `client/js/main.js` (`loadScene`), `client/js/world.js` (`currentTint`), `client/js/ui/panels.js` (`_worldRegionId`)
- Test: `tests/ic-karanlik.test.mjs` (yeni), `tests/uyanma.test.mjs`

**Interfaces:**
- Produces: `icMekanDogrula(world): void` (hatada `throw`), `disariNoktasi(world, scene): { scene, x, y } | null`. Sahne tanimi alanlari `karanlik: true`, `tint: [r,g,b]`, `disari: { sahne, giris }`. `netInfo().tint` yalniz tanimda varsa. Istemci `world.tint: [r,g,b] | null`.
- Karar: tasarimdaki `geceMi()` ayri bir ad olarak acilmaz; var olan `isNight()` o isi gorur.

- [ ] **Step 1: Testleri yaz.**
  - 2.1 `karanlik: true` sahnede gun ortasinda `isNight()` true, `phaseId()` gercek faz; `karanlik`siz sahnede ikisi de bugunku gibi.
  - 2.2 karanlik sahnede gunduz: isiksiz oyuncu `inDark`, yanan mesaleyle degil; `nightOnly` dugum gunduz vardir; `nightBuff`li canli agresiftir.
  - 2.3 `icMekanDogrula` su dort durumda hata atar ve iletisi sahnenin id'sini, eksik alani ve ne yazilacagini Turkce soyler: `disari.sahne` yok/kapali/ic mekan; `disari.giris` o haritada yok; `karanlik` var `indoorLight` yok; `karanlik` var `tint` yok ya da 3 tam sayi (0-255) degil. Depodaki `data/scenes.json` hatasiz gecer.
  - 2.4 `disari`si olan ic mekanda bayilan, `disari` noktasina en yakin durakta uyanir (Meadowbrook (149,15.5) karo -> "Dağ Yolu Durağı"); `disari`siz ic mekanda "Kasaba Meydanı"; bildirim sahne degisiminden SONRA gider.
  - 2.5 `currentTint()` `tint` varken onu, yokken gunun saatini verir; sahne degisince temizlenir.
  - 2.6 `_worldRegionId`: bulunulan sahnenin `disari.sahne`'si dunya haritasinda isaretlenir (kat 2'de gecitlerin hicbiri dis sahneye gitmez).
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** `icMekanDogrula` `World.load`'da `validatePortals`'tan sonra. Sahte sahnelerde `def` olmayabilir: `this.def?.karanlik`.
- [ ] **Step 4: Butun cevrimdisi testler gecer.**
- [ ] **Step 5: Commit** `Karanlik ic mekan, sabit karartma rengi ve disari noktasi`

---

### Task 3: Varis korumasi

Tasarim 7.6.

**Files:**
- Create: `server/game/varis.js`
- Modify: `server/game/portals.js` (`executeTravel`), `server/game/uyanma.js` (`gotur`, ayni sahne), `server/net/session.js` (giris), `server/game/scene.js` (`_nearestPlayer`, `_mobThink`, `_mobAttack`, `_processInputs`), `server/game/actions.js`, `server/game/entities.js` (`Player` alanlari)
- Test: `tests/varis.test.mjs` (yeni)

**Interfaces:**
- Produces: `VARIS_KORUMA_MS = 5000` (`shared/constants.js`). `varis(player, now = Date.now()): void` (oyuncu bir yere sicradi: `player.korumaUntil = now + VARIS_KORUMA_MS`; Gorev 4 iz silmeyi buraya ekler). `korumali(player, now): boolean`. `korumaBitir(player): void`.

- [ ] **Step 1: Testleri yaz.**
  - 3.1 Kapidan gecen oyuncunun 20 px yanindaki agresif canavar 4,9 sn boyunca ne kovalar ne vurur; 5,1 sn'de kovalar.
  - 3.2 Ilk yuruyus girdisi (yon tusu islenince), vurma, toplama, esya kullanma, les acma ve kapi/halat kullanma korumayi hemen bitirir; sohbet, harita ve yonsuz girdi bitirmez.
  - 3.3 Kapidan gecince 2 sn boyunca atilan eski girdiler (`inputBlockedUntil`) korumayi BITIRMEZ.
  - 3.4 Uc yol da `varis`i cagirir: sahne gecisi, ayni sahnede uyanma, oyuna giris (yeniden baglanma dahil).
  - 3.5 Koruma suresince kovalayan canavar hedefini birakir; korumali oyuncu suru haberiyle de hedef olmaz. Ucan mermi yoktur (hasar aninda), ates ve yildirim korumadan etkilenmez.
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** `varis` YALNIZ bu uc yerden cagrilir, `addPlayer`'dan degil (testler ve NPC akislari `addPlayer`'i dogrudan kullanir).
- [ ] **Step 4: Butun cevrimdisi testler gecer.**
- [ ] **Step 5: Commit** `Varis korumasi: ilk harekete kadar en cok 5 sn`

---

### Task 4: Iz surme ve eve donus

Tasarim 7.3. Olculmus on calisma: `onizleme/magara/takilma.mjs` (`kip === 'iz'` bolumu).

**Files:**
- Create: `server/game/izSurme.js`
- Modify: `server/game/scene.js` (`_tickPlayer`, `_mobThink`, `_mobMove`, `_mobGiveUp`, `_mobEveDon`, `_tickDeadMob`, `_moveEntityToward`, `refreshBlocker`), `server/game/varis.js`, `server/game/actions.js` (`attackMob`), `server/game/entities.js` (`Mob`), `shared/movement.js` (`blocked`, `applyInput` icin canliyi gecme), `shared/protocol.js`
- Test: `tests/iz-surme.test.mjs` (yeni), `tests/{mobs,suru,gorus,siper,uyku,collision}.test.mjs` gerekirse

**Interfaces:**
- Consumes: `varis(player)` (Gorev 3).
- Produces: `izYaz(player)`, `izSil(player)` (`varis` cagirir), `sonrakiNokta(scene, e, hedef, now): { x, y, acik: boolean }` (`acik: false` = ne duz yol ne iz noktasi var; nokta hedefin kendisidir), `duzYol(scene, e, x, y): boolean`. `Mob.iz`, `Mob.engelsiz`, `Mob.dokunulmaz` (getter: `def.bas && ai === 'return' && ulasamadi`). `mobs.json` alani `bas: true` (bas canavar). `ERR.UNREACHABLE = 'unreachable'` -> `'Ulaşılamıyor.'`.
- Sabitler (`shared/constants.js`): oyuncu izi 16 px, 40 nokta; canavar izi 24 px, 40 nokta (ilki evi, hic atilmaz); bakis araligi 300 ms; ulasamama 4000 ms; donuste ilerleyememe 3000 ms, toplam 8000 ms.

- [ ] **Step 1: Testleri yaz** (bellekte kucuk haritalar, sabit tohumlu `Math.random`):
  - 4.1 L bicimli koridorda ve 3x3 dikit obeginin cevresinde kovalayan canavar 15 sn icinde vurus menziline girer; ayni duzende canavar izi olmasaydi takilirdi (iz bosaltilinca takildigi da gosterilir: test gercekten bunu olcuyor).
  - 4.2 Egimli dar aralik: canavar tam yonde yurur, hizi `_chaseSpeed`'i gecmez (1 sn'lik yol olculur, +-%2). Yuzu baskin eksene bakar; `sideOnly` yalniz yana.
  - 4.3 Donerken evine varir; 3 sn ilerleyemezse ya da 8 sn dolarsa `engelsiz`: kayanin ustunden duz yurur, konumu hicbir tick'te `hiz x dt`'den fazla degismez (isinlanma yok), varinca `engelsiz` kapanir, cani dolar.
  - 4.4 Kovalayan ve donen canavar baska canavara takilmaz; oyuncu canavara takilir (istemci ve sunucu ayni). Bosta gezen canavar bugunku gibi takilir.
  - 4.5 Vurus menzilinde duran iki canavar 12 px'ten yakinsa birbirinden 10 px/sn ayrilir, vurmayi surdurur, duvara girmez.
  - 4.6 Suyun karsisindaki oyuncu kiyi boyunca gidip gelir ve okla vurur: canavar 4 sn sonra `return`; `bas` olan o donuste hasar almaz ve vuran "Ulaşılamıyor." gorur, ok harcanmaz; `bas` olmayan vurulabilir. Yaklasamayan ama VURAN menzilli canavar birakmaz. Hizli kosan oyuncunun pesindeki canavar (kendisi yuruyebiliyorken) 4 sn'de BIRAKMAZ.
  - 4.7 Menzilli canavar duvarin cevresinden gorecek yere gelir ve atar.
  - 4.8 `varis` izi siler: kapidan gecen oyuncunun eski noktalarina gidilmez.
  - 4.9 Uyuyan bolgede `_mobEveDon`, olup geri gelme: iz, `engelsiz` ve ulasamama sifirlanir.
  - 4.10 Hiz: 26 canavar ayni anda kovalarken tick ortalamasi < 1 ms (100 tick, isinmadan sonra).
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** Ulasamama sayaci iki halde isler: `acik: false` surerken (canavar kiyida suruklense bile) ya da canavarin kendi yeri 8 px'ten az degisirken; vurunca ve `acik: true` ile ilerleyince sifirlanir. Canavar engeli `addBlocker` kaydinda isaretlenir; `blocked`/`applyInput` son parametresiyle atlanir, istemcinin cagrisi degismez. `duzYol` govde kutusunu 6 px adimla suruklerken canavarlari saymaz.
- [ ] **Step 4: Olc.** Meadowbrook'ta bir oyuncu varken ve bos sunucuda tick ortalamasi, degisiklikten once ve sonra (rapora dort sayi; artis %10'u gecmez).
- [ ] **Step 5: Butun cevrimdisi testler gecer.**
- [ ] **Step 6: Commit** `Canavar iz surer: takilmaz, ulasamayinca doner, engelsiz eve yurur`

---

### Task 5: Dort isik turu

Tasarim 6.4. On calisma: `git diff magara ic-kaba-deneme-2 -- client shared data/lights.json`.

**Files:**
- Modify: `data/lights.json`, `shared/light.js` (`lightsFromMap`), `server/game/scene.js` (`_refreshDarkness`), `server/content/content.js` (dogrulama), `client/js/render/renderer.js` (`_punchLight`, `_isiklariIsle`, `_drawParilti`), `client/js/render/isikResmi.js` gerekirse
- Test: `tests/isik-dither.test.mjs`, `tests/daylight.test.mjs`, `tests/canli-gece.test.mjs` gerekirse

**Interfaces:**
- Produces: isik kaydinda `sabit: boolean`, `guc: number (0,1]`, `parilti: [r,g,b] | null`, `hale: boolean`. `lights.json` turleri:
  `{ "id": "kristal", "name": "Kristal", "radius": 15, "color": "#d6ecff", "weatherProof": true, "sabit": true, "guc": 0.35, "parilti": [44, 70, 104], "hale": false }`,
  `{ "id": "mantar", "name": "Işıldayan Mantar", "radius": 14, "color": "#9ff0d0", "weatherProof": true, "sabit": true, "guc": 0.35, "parilti": [8, 48, 38], "hale": false }`,
  `{ "id": "mum", "name": "Mum", "radius": 13, "color": "#ffc070", "weatherProof": false, "hale": false }`,
  `{ "id": "agiz", "name": "Gün Işığı", "radius": 64, "color": "#cfd8e6", "weatherProof": true, "sabit": true, "hale": false }`. Sona eklenir; `defaultType` degismez.

- [ ] **Step 1: Testleri yaz.**
  - 5.1 `lightsFromMap` dort alani verir; eski turlerde `sabit false, guc 1, parilti null, hale true`.
  - 5.2 `sabit` isik: 5 sn'nin 60 karesinde delik resmi ve parilti bayt bayt ayni. `mum` titrer, yaricapi 13 px + buyume payini gecmez.
  - 5.3 `guc` 0,35 olan isigin dibindeki mesalesiz oyuncu `inDark`; `mum`un 13 px icinde degil.
  - 5.4 `hale: false` nesneye sicak hale de sicak zemin havuzu da cizilmez; `parilti` perdeden SONRA, toplayarak ve 4x4 noktali basamakla cizilir; yaricap + renk basina BIR resim uretilir (30 kristalde 1).
  - 5.5 Eski turlerin karesi degisiklikten onceki kodla bayt bayt ayni (karsilastirma tanimlari testte sabit ozet olarak durur).
  - 5.6 `parilti` tuvali okunmaz (`getImageData` yalniz resim kurulurken).
  - 5.7 `content.js`: `guc` 0-1 disi, `parilti` 3 tam sayi degil -> Turkce hata.
- [ ] **Step 2: Kos, kaldigini gor.** - [ ] **Step 3: Uygula.** - [ ] **Step 4: Butun cevrimdisi testler gecer.**
- [ ] **Step 5: Commit** `Kristal, mantar, mum ve gun isigi: sabit, kisik ve renkli isik`

---

### Task 6: Yarasa, orumcek, ayi

Tasarim 9 (tablo ve huylar; ayinin HUCUMU ve Ağ Anası haric), 6.6.

**Files:**
- Create: `tools/dunya/canavar/yarasa.js`, `tools/dunya/canavar/orumcek.js`, `tools/dunya/canavar/ayi.js`; `assets/sprites/mobs/{bat,spider,bear}{,_dead,_golge}.png`
- Modify: `tools/dunya/canavarSeti.js`, `tools/dunya/canavar/adlar.js`, `data/mobs.json`, `data/effects.json`, `data/scenes.json` (`kapaliOzellikler`), `server/content/content.js`, `server/game/effects.js` (`applyEffect`), `server/game/scene.js` (`_mobThink`, `_mobAttack`), `assets/tilesets/meadow_spawn.tsj` (`npm run gen:spawn:force`)
- Test: `tests/canavar-cizim.test.mjs`, `tests/magara-canavar.test.mjs` (yeni), `tests/{content,mobs}.test.mjs`

**Interfaces:**
- Produces: `mob_bat`, `mob_spider`, `mob_bear` (`mobs.json`'un SONUNA, bu sirayla). Yeni alanlar: `isigaGelir: number` (px; yanan isik tasiyan oyuncuyu bu menzilden fark eder), `isirik: { "effect": "slowed", "ms": 2000 }`. Etki `slowed`: `{"id":"slowed","name":"Yavaşladın","kind":"debuff","durationMs":2000,"sessizTazele":true,"stats":{"moveSpeed":-15},"note":"Bacağına ağ dolandı"}`.

- [ ] **Step 1: Veri.** Degerler (can/hasar/zirh, ms, hiz, fark/menzil/tasma, XP, geri gelme, kutu):
  - `mob_bat` Yarasa: 12/3/0, 1000, 58, 80/18/200, 8, 120000, `collision: null`, `pack: 96`, `isigaGelir: 140`; %40 1 lif.
  - `mob_spider` Mağara Örümceği: 36/7/1, 1200, 46, 72/22/180, 20, 150000, 10x6, `isirik`; %60 1-2 lif, %20 1 ot.
  - `mob_bear` Yaşlı Ayı: 180/14/3, 1500, 46, 110/26/300, 120, 1200000, 26x10, `bas: true`; 3-5 deri, 2-3 cig et (ikisi de kesin).
  - Ucu de `aggressive`, `melee`, `wanderRadius` 48 (ayi 32), `wanderIdleMs [1200, 3500]`, `spriteShadow` dolu.
- [ ] **Step 2: Cizim.** Duzen ve kurallar `tools/dunya/canavar/sayfa.js` (K1-K11), ornek `kurt.js` ve `golge.js`. Denemenin gecici cizimlerinden daha iyi olmali; oyundaki obur canavarlarla ayni uslup, isik soldan-ustten.
  - Yarasa: hucre eni en cok 24; kanat 4 karede acilip kapanir, govde yerden 6-8 px yukarida, golge 8x3 yerde. Koyu mor-kahve, sivri kulak, iki kor goz.
  - Orumcek: hucre eni en cok 24; basik, sekiz bacak adimda degisir, sirtinda acik bir leke, cok goz. Golge 16x4.
  - Yaşlı Ayı: hucre eni en cok 44; kurttan belirgin buyuk, kambur omuz, kirli koyu kahve, burun ve gogus acik, bir kulagi yirtik, yara izi. Golge 28x6.
  - `npm run canavar:katalog` ile resmi bak, begenene kadar duzelt; katalog resmini rapora yaz (`onizleme/canavar/katalog.png`).
- [ ] **Step 3: Testleri yaz, kaldigini gor, uygula.**
  - 6.1 `canavar-cizim`: tablo 12 canavar, `EN` ve `GOLGE` yeni satirlarla; uretecin ciktisi diskle ayni; `meadow_spawn.tsj`'de eski 32 karonun kimligi ayni, uc yeni karo sonda.
  - 6.2 Orumcek isirigi `slowed` verir: hiz %15 duser, 2 sn sonra gecer; ikinci isirik sureyi tazeler, birikmez, ikinci bildirim gitmez. Iskalama yoktur: hasar islenen her isirik etkiyi verir.
  - 6.3 Mesale tasiyan 120 px'ten fark edilir, isiksiz oyuncu 80 px'e kadar edilmez; duvar arkasindan ikisi de edilmez.
  - 6.4 Istemcinin hizi: `slowed` baslar ve biterken oyuncuya giden stat paketi ayni tick'te cikar; istemci ayni `moveSpeed`'i kullanir (yurudugu yolu sunucununkiyle karsilastiran test, fark < 2 px).
  - 6.5 Yarasa kimseye engel degil; surusu birlikte kalkar.
  - 6.6 `content.js`: `isirik.effect` yoksa, `isigaGelir` <= 0 ise Turkce hata. Uc canavar daha hicbir haritada olmadigi icin `kapaliOzellikler`'e girer (Gorev 11 cikarir).
- [ ] **Step 4: Butun cevrimdisi testler gecer.** - [ ] **Step 5: Commit** `Yarasa, magara orumcegi ve yasli ayi`

---

### Task 7: Kristal, magara mantari, magara olta yeri

Tasarim 10 (kristal, mantar, olta yeri).

**Files:**
- Modify: `data/resource_nodes.json`, `data/items.json`, `data/scenes.json` (`kapaliOzellikler`), `tools/dunya/maden.js`, `tools/dunya/kaynakSeti.js`, `tools/ikonlar/esya-3.js`, `tools/item-icons.js`, `tools/gen-ikonlar.js` (`ATLAS_H` 224), uretilen PNG'ler, `assets/tilesets/meadow_spawn.tsj`
- Test: `tests/{kaynak-seti,content,ui-gorsel,canavar-cizim}.test.mjs`

**Interfaces:**
- Produces: dugumler `ore_crystal`, `cave_mushroom`, `fish_spot_cave`; esya `cave_crystal` (`"icon": 104`).

- [ ] **Step 1: Veri.**
  - `ore_crystal` "Mağara Kristali": `mining` 8, `pickaxe`, 3000 ms, 26 XP, 2 kez, 300000; `collision {w:12,h:6}`, `shadow: []` (kendi isigini kesmesin); 1 `cave_crystal` kesin.
  - `cave_mushroom` "Mağara Mantarı": `foraging` 1, alet yok, 1400 ms, 6 XP, 2 kez, 120000; `collision: null`; 1-2 `mushroom` kesin. `nightOnly` YOK.
  - `fish_spot_cave` "Mağara Olta Yeri": `fishing` 8, `rod`, 3400 ms, 26 XP, 2 kez, 160000; `resources/fish_spot.png` (kare 4, 260 ms), bos `resources/fish_spot_empty.png`; `fish_eel` 1-2 kesin, `fish_river` 1 %35.
  - `cave_crystal` "Mağara Kristali": kademe 2, yigin 100, `material`, deger 30, agirlik 0,5, `tags ["gem"]`.
- [ ] **Step 2: Cizim.** Kristal 14x13 px'i GECMEZ, beyaz-mavi (denemedeki palet `#16283f #2f5f8e #6aa6d2 #aed8f0 #e6f6ff #ffffff`), kristal renkleri EMIT; bos hali kirik dipler, isiksiz. Mantar boz-kahve kume, isiksiz; bos hali saplar. Ikon 16x16, obur ikonlarin uslubunda. `gen:kaynak:force`, `gen:ikonlar -- --force`, `gen:spawn:force`.
- [ ] **Step 3: Testleri yaz, kaldigini gor, uygula.** Yeni uc dugum tabloda; kristalin iki resmi 14x13'e sigar; ikon atlasi 128x224, eski 104 hucre bayt bayt ayni; `cave_crystal` kazilarak ele gecer; NPC'ye satisi 5 akce (`shops` arbitraj testi gecer). Daha haritada yoklar: `kapaliOzellikler`.
- [ ] **Step 4: Butun cevrimdisi testler gecer.** - [ ] **Step 5: Commit** `Magara kristali, magara mantari ve magara olta yeri`

---

### Task 8: Plan ve boyaci

Tasarim 6.1, 6.2, 6.3 (in). Kaynak: `onizleme/magara/plan.mjs`, `boya.mjs`.

**Files:**
- Create: `tools/ic/magara/plan.js`, `tools/ic/magara/sekil.js`, `tools/ic/magara/boya.js`
- Test: `tests/magara-zemin.test.mjs` (yeni)

**Interfaces:**
- Produces:
  - `plan.js`: `KATLAR: { ic_magara_1, ic_magara_2, ic_magara_3 }`, her biri `{ ad, W, H, giris: [x, y], oda, dolgu, yol, bosluk, su, kopru, tas, ada, kot, merdiven, camur, yosun, islak, birikinti, duz }` (karo). Adlar: "Uğultulu Geçit" 124x104, "Kayıp Sığınak" 132x116, "Dipsiz Göl" 132x110.
  - `sekil.js`: `koseler(kat)`, `karolar(kat, koseler): Uint8Array[]` (`KARO = { KAYA: 0, ZEMIN: 1, SU: 2, UCURUM: 3, TERAS: 4, GECIT: 5 }`), `yurunur(v)`, `uzaklik(kat, karolar, katiMi?): Float64Array[]` (giristen yol, karo), `engeller(kat, karolar): string[]` (karo basina `'' | 'duvar' | 'kaya_yuzu' | 'su' | 'alcak'`; su ve ucurum `su`, teras kenari `alcak`).
  - `boya.js`: `boya(kat): { W, H, kareler: Uint8ClampedArray[4], karolar, koseler, acik, yuzBoy, teras }` (dunya pikseli). `KARE_MS = 260`.

- [ ] **Step 1: Testleri yaz.**
  - 8.1 Uc katin olcusu; her yurunur karo giristen ulasilir (kat 3'teki kopuk (85,12) kapatilir); yurunur alan 4000 / 5100 / 5700'den az degil.
  - 8.2 Giristen inise (kat 3'te catlaga) yol 115-165 karo (30-42 sn, 3,9 karo/sn).
  - 8.3 Kat 3'te ayinin ini: evi (100,90) karo; evin 300 px cevresindeki, giristen ulasilan yurunur karolarin en az %97'sinin 26 px yakinina (vurus menzili) 26x10 px'lik govdeyle evden yurunur; (96,84) bunlarin icindedir.
  - 8.4 `engeller`: salon ortasindaki kaya adasi butunuyle `kaya_yuzu` (golge dusurmez); buyuk kayanin zemine bakan kenar karosu ve on yuzunun iki karosu `kaya_yuzu`; 5 karodan kalin buyuk kayanin ici `duvar`.
  - 8.5 `duvar` olan hicbir karonun hicbir pikseli kaya ustu paletinin dorduncu tonundan (`#1d191f`) acik degil: golge kenari orada gorunmez (tasarim 6.2). Adalarda `duvar` yoktur, ustleri denemedeki gibi kalir.
  - 8.6 Boya: her piksel dolu (alfa 255); renk sayisi kat basina en cok 200; su karesi 4 karede degisir, su olmayan karo degismez; ayni plan iki kez ayni bayti verir; yan yana iki karonun sinirinda dikis yok (deneme resmiyle ayni uslup: camur, yosun, su ve kaya kenari puruzlu birlesir).
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** Deneme kodunun gorunusunu koru, okunur yaz: her adim adli bir islev (maske, on yuz, kaya ustu, zemin, su, birikinti). Fark yalniz: in genisler, 85,12 kapanir, buyuk kayanin `duvar` karosu koyu kalir (8.5); ada ustleri denemedekiyle ayni. Uretim kat basina 15 sn'yi gecmez.
- [ ] **Step 4: Goz.** Uc katin tam resmini `onizleme/magara/cikti/asil-<kat>.png`'ye yaz, denemedeki `k1..k3.png` ile yan yana bak; rapora yollar ve gordugun fark.
- [ ] **Step 5: Butun cevrimdisi testler gecer.** - [ ] **Step 6: Commit** `Magaranin plani ve zemin boyacisi`

---

### Task 9: Ic nesne seti

Tasarim 6.3, 6.4 (tek sahip), 6.6. Kaynak: `onizleme/magara/nesneler.mjs`, `yerlesim.mjs` (`CIZIM`).

**Files:**
- Create: `tools/ic/magara/cizim.js`, `tools/dunya/icNesneSeti.js`, `tools/gen-ic-nesne.js`, `assets/sprites/dunya/*.png` (yeni adlar), `assets/tilesets/ic_nesne.tsj`
- Modify: `package.json` (`gen:ic-nesne`, `gen:ic-nesne:force`)
- Test: `tests/ic-nesne.test.mjs` (yeni)

**Interfaces:**
- Consumes: `nesneSetiYaz` (`tools/dunya/nesneYaz.js`), tablo bicimi `yerNesneSeti.js`.
- Produces: `IC_NESNELER`. Adlar: `dikit_k1..4`, `dikit_o1..4`, `dikit_b1..4`, `obek1..4`, `sutun1..4`, `isikmantar1..3`, `kese1..3`, `mum`, `halat_inis`, `halat_cikis`, `catlak`. `cizim.js` ayrica zemine islenenleri verir: `kopru(w,h)`, `kopruDik`, `basamak`, `basmaTasi`, `sarmasik`, `kok`, `sarkit`, `duvarMantari`, `minikMantar`, `duvarKristali`, `ag`, `egrelti`, `moloz` -> `{ t: Tuval, ox, oy }`.

- [ ] **Step 1: Testleri yaz.**
  - 9.1 Her ad tsj'de, resmi diskte ve uretecin ciktisiyla bayt bayt ayni; kimlikler kalici.
  - 9.2 Kati olanlarin `taban`'i ve `engel: "alcak"`'i var (dikitler 1 karo, obek ve sutun 3 karo, halat_inis 3x2, kese 1, halat_cikis 1); mum ve isikmantar tabansiz. Uzunlar (`dikit_b*`, `obek*`, `sutun*`, `halat_cikis`) `soluk`.
  - 9.3 Isik: `mum` -> `isik: mum`, 4 kare, 170 ms, `isikY` 9; `isikmantar*` -> `isik: mantar`. `.yuzey` maskesi olan HER nesnenin `isik`i var (yoksa pencere sayilip sicak hale alirdi).
  - 9.4 Mumun alevi en cok 5 px genis; butun mum 11x15 px'i gecmez.
  - 9.5 `catlak`: kayada dikey yarik, icinden soluk gun isigi gorunur ama isik kaynagi degil; iki karo genis, kat 3'un kaya yuzune uyar.
- [ ] **Step 2: Kos, kaldigini gor.** - [ ] **Step 3: Uygula** (deneme cizimleri korunur, okunur yazilir; `catlak` yenidir). Onizleme: `--onizleme` -> `onizleme/magara/ic-nesne.png`, bak.
- [ ] **Step 4: Butun cevrimdisi testler gecer.** - [ ] **Step 5: Commit** `Magaranin nesne seti: dikit, sutun, mum, halat, catlak`

---

### Task 10: Kat haritalari ve uretec

Tasarim 5 (gecit tablosu), 6.1, 6.3, 6.4, 6.7, 11 (magara tablosu). Kaynak: `onizleme/magara/uret.mjs`, `yerlesim.mjs`.

**Files:**
- Create: `tools/ic/magara/yerlesim.js`, `tools/gen-ic-magara.js`, `assets/maps/ic_magara_{1,2,3}.tmj`, `assets/tilesets/ic_magara_{1,2,3}.{png,tsj}`
- Modify: `tools/harita-carpisma.js`, `tools/dunya/harita.js` gerekirse, `package.json` (`gen:ic-magara`, `gen:ic-magara:force`)
- Test: `tests/magara.test.mjs` (yeni), `tests/dunya-harita.test.mjs`

**Interfaces:**
- Consumes: Gorev 1 `ic_engel`; 6 ve 7 spawn turleri (`meadow_spawn` karolari); 8 `boya`, `engeller`; 9 `ic_nesne`.
- Produces: `katKur(id): { tmj, tsj, png }`, CLI: seceneksiz (yoksa yazar), `--force`, `--zemin`, `--hedef <klasor>` (testler), `--onizleme`. Katmanlar sirayla: `zemin`, `nesneler`, `spawns`, `zones`, `lights`, `collision_elle`, `collision_nesne`, `collision_oto` (son ucu `collision: true`). Harita ozellikleri: `displayName`, `sceneId`, `ambient: "indoor"`, `uretec: "ic-magara-v1"`, `uretilenCarpisma: true`, `ozet`, `devredildi: false`.
- Karar: kati nesnelerin engeli `collision_nesne`'dedir. Kullanici Tiled'da nesne tasiyinca obur haritalardaki gibi `npm run harita:carpisma:force` calistirir; arac `uretilenCarpisma` haritasinda YALNIZ `collision_nesne`'yi `taban`lardan yeniden yazar, `collision_oto`'ya (kaya, su, ucurum) dokunmaz. Tasarimdaki "arac bu katlari atlar" bunun icin degisti: atlasaydi engel tasinmazdi. Tur -> karo eslemesi haritanin KENDI engel setinin `type` alanindan bulunur (`ic_engel`'in sirasi `meadow_engel`'den farkli).

- [ ] **Step 1: Testleri yaz.**
  - 10.1 Sayilar (canli / kaynak): kat 1: 12 `mob_bat`, 7 `mob_slime`, 2 `mob_spider`; 6 `cave_mushroom`, 5 `glowcap`, 3 `ore_crystal`, 2 `ore_stone`, 1 `ore_copper`, 1 `ore_coal`, 1 `fish_spot_cave`. Kat 2: 9 / 5 / 5 orumcek, 5 `mob_skeleton`; 3 mantar, 5 kristal, 2 bakir, 2 komur, 1 tas, 2 ay mantari, 1 olta. Kat 3: 10 yarasa, 5 balcik, 6 orumcek, 4 iskelet, 1 `mob_bear` (evi 100,90); 4 kristal, 2 bakir, 1 tas, 1 komur, 2 ay mantari, 2 olta.
  - 10.2 Girisler ve gecitler tasarimin tablosuyla ayni: ad, yer, hedef, varis adi, kip, etiket. Kat 1 `from_outside` (33, 98.5) yukari bakar. Halat ve catlak `use`, cikis `walk`. (Yapimda kesinlesti: catlak kaya yuzunde, ayagi (121.3, 81), gecidi onundeki zeminde (121.3, 81.6), mumu 2 karo icinde; halatlar x = n.5'te. Tablo buna gore duzeltildi.)
  - 10.3 Giristen her yurunur kareye, kaynaga (olta yerine kiyidan) ve gecide varilir; serpilen sus kopru, inis ve girisin 4 karo cevresinde yok; kat 1'in giris yolu (31-35, 83-103) bos.
  - 10.4 Bos nokta: her yurunur kareden en yakin adli yere, kaynaga ya da canavara en cok 10 sn (39 karo).
  - 10.5 Canavarin evi bos (kati degil, susun ve baska canavarin ustunde degil); her varis noktasina en yakin canavar, fark etme + dolasma menzilinin disinda; avci konaginin atesi (53,83) ve kat 1 girisinin 10 karo cevresinde canavar yok. Ayinin ini olcusu (8.3) susler konduktan sonra da tutar. Isiklar: her `ore_crystal`in ayaginda `kristal` isigi, kat 1 girisinde tek `agiz`; her inis ve cikista en cok 2 karo icinde bir `mum`, baska buyuk isik yok.
  - 10.6 Uretec korumasi: dosya varken seceneksiz yazmaz; elle degismis dosyada (`ozet` tutmaz) `--force` yazmaz, Turkce soyler, cikis kodu 1; `devredildi: true` ise hicbir kip `nesneler`/`spawns`/`zones`/`lights`/`collision_elle`'ye yazmaz. `--zemin` yalniz karo seti resmini, `zemin` ve `collision_oto`'yu degistirir; kaya icinde kalacak nesne, canavar ya da kapi varsa yerleriyle listeler ve HICBIR dosyaya yazmaz.
  - 10.7 `harita-carpisma.js` gecici kopyada: `dikit_b1` 3 karo sagda -> `--force` sonrasi eski karo acik, yeni karo kati, `collision_oto` ve `collision_elle` bayt bayt ayni.
  - 10.8 Uretecin ciktisi depodaki dosyalarla ayni; ikinci uretim ayni. Resim kat basina 1 MB'i, harita 300 KB'i gecmez.
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** Spawn'lar `meadow_spawn` karo-nesneleridir (nokta degil): kullanici Tiled'da ne oldugunu gorur. Elle konanlar (`EL`) denemedeki yerlerinde; denemede sus olan isikli kristaller artik `ore_crystal`, sayilari 10.1'e uyar (artani duvar kristali olur). Kopru, basamak, basma tasi ve duvar susleri resme islenir.
- [ ] **Step 4: Goz.** `--onizleme` ile uc katin tam resmi (`onizleme/magara/cikti/kat-<n>.png`); denemenin resmiyle karsilastir, rapora yaz.
- [ ] **Step 5: Butun cevrimdisi testler gecer.** - [ ] **Step 6: Commit** `Magaranin uc kati ve ureteci`

---

### Task 11: Dunyaya baglama

Tasarim 5, 11 (avci), 13 (degisen eski kurallar).

**Files:**
- Modify: `data/scenes.json`, `data/mapicons.json`, `tools/ikonlar/hud.js` (`cave` simgesi, 17. hucre), `assets/sprites/ui/map_icons.png`, `tools/bolge/tarif.js` (`IC_KAPILAR`), `tools/gen-bolge.js`, `assets/maps/meadowbrook_ovasi.tmj` (`npm run gen:bolge:force`), `data/npcs.json` (avci)
- Test: `tests/magara-dunya.test.mjs` (yeni); `tests/{sinir,bolge,bolge-yerler,yasam,kasaba-spawn,mobs,daylight,ui-gorsel,map,content,kapali}.test.mjs`

**Interfaces:**
- Produces: `IC_KAPILAR = [{ yer: 1, cizim: 'magara_agzi', sahne: 'ic_magara_1', etiket: 'Mağara' }]`. Zonlar `kapi_ic_magara_1` (`door`, `use`, `toEntry: from_outside`) ve `giris_ic_magara_1` (`entry`, `facing: down`). Sahne kaydi, her kat icin: `{ "id": "ic_magara_N", "mapIcon": "cave", "name": <kat adi>, "map": "assets/maps/ic_magara_N.tmj", "pvp": false, "dayLengthMin": 48, "ambient": "indoor", "indoorLight": 0.06, "karanlik": true, "tint": [6, 7, 12], "disari": { "sahne": "meadowbrook", "giris": "giris_ic_magara_1" } }`.

- [ ] **Step 1: Testleri yaz.**
  - 11.1 Kapi cizimin ayagindadir (149, 14 karo), varis 1,5 karo guneyde ve yurunur; `IC_KAPILAR`'daki cizim o yerde yoksa uretec Turkce hatayla durur.
  - 11.2 `meadowbrook_ovasi.tmj`: onceki surumle farki yalniz `zones` katmani, `nextobjectid` ve `ozet`; eski zonlarin numarasi ayni, yeni iki numara en sonda.
  - 11.3 `World` ile: E ile Magara -> kat 1 (33, 98.5); yuruyerek cikis -> kapinin onu; halatlar iki yonde; kat 3 catlagi -> kat 1 (51, 86) ve oradan geri donus yok. Uc katta bayilan "Dağ Yolu Durağı"nda uyanir; tomar meydana goturur. Kat 2'de cikip giren ayni katta uyanir.
  - 11.4 Uc katta gunduz: isiksiz oyuncu cezali, mesaleyle degil; `glowcap` var; balcik saldirgan.
  - 11.5 Bolge haritasinda kapinin simgesi `cave`, ancak o yer kesfedilince; etiketi "Mağara"; katlarda kendi sisi (4 karoluk hucre) var; dunya haritasi Meadowbrook'u isaretler.
  - 11.6 `kapaliOzellikler` yeniden yalniz `["fish_spot_swamp"]`.
  - Eski beklentiler tasarim 13'teki listeye gore yenilenir; listede olmayan bir paket kalirsa raporda nedeniyle.
- [ ] **Step 2: Kos, kaldigini gor.**
- [ ] **Step 3: Uygula.** Avcinin kok secenekleri arasina: `{ "text": "Kuzeydeki mağarayı bilir misin?", "goto": "magara" }`; dugum: `"Bilirim. Dağ Yolu Durağı'ndan batıya yürü, kayalığın ağzını görürsün. İçerisi hep karanlıktır, meşalesiz girme. En dipte yaşlı bir ayı yatar; yanına yalnız gitme."`, secenek `"Aklımda tutarım."`.
- [ ] **Step 4: Butun cevrimdisi testler, sonra `node tests/run.mjs --online` gecer.**
- [ ] **Step 5: Commit** `Magara Meadowbrook'a baglandi`

---

### Task 12: Olcu, belge, son gezi

Tasarim 13 (iz surme olcusu, hiz), 6.1 (kullanici rehberi).

**Files:**
- Create: `tests/magara-takilma.test.mjs`
- Modify: `docs/CONTENT.md`, `docs/ARCHITECTURE.md` gerekirse

- [ ] **Step 1: Takilma olcusu testlesir** (`takilma.mjs` yontemi, sabit tohum, uc kat ayri surec ya da ayri dilim; toplam en cok 60 sn): butun canavarlar kovalarken TUR BASINA (ayi dahil, her turden en az 30 deneme) takilma < %5; yetisen + izini kaybeden + tasma geri kalani; donen her canavar evine varir, en gec 8 sn'de engelsize gecer. Tutmazsa kok neden bulunur: once `izSurme.js` ya da haritadaki dar yer duzelir, esik gevsetilmez.
- [ ] **Step 2: Hiz.** Bos sunucu tick'i < 0,05 ms (uc yeni sahneyle); bir kattaki butun canavarlar kovalarken < 1 ms.
- [ ] **Step 3: Belge.** `docs/CONTENT.md`: 11. bolume karanlik ic mekan alanlari (`karanlik`, `tint`, `disari`) ve ornek; `lights.json` bolumune dort alan; canavar bolumune `bas`, `isirik`, `isigaGelir`, iz surme; "Magarayi duzenlemek" bolumu: Tiled'da ne serbest (nesne, canavar, kaynak, isik, kapi), kayanin sekli nereden (`tools/ic/magara/plan.js` + `--zemin`), nesne tasiyinca `npm run harita:carpisma:force`, `ozet` ve `devredildi`.
- [ ] **Step 4: Butun cevrimdisi ve cevrimici testler gecer.** - [ ] **Step 5: Commit** `Magara: takilma olcusu, hiz siniri ve belge`

Gercek oyunda bastan sona gezi, FPS olcumu ve ekran goruntuleri son denetimden sonra denetleyicinin isidir.
