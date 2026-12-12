# Gorsel 3. parca, 5. alt parca: canavarlar - Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yeni kasabada yasayan dort canavari (domuz, koyun, balcik, karga) yeni tarzda yeniden
cizmek: her biri 4x4 sayfa + les (`_dead`) + PNG yer golgesi; golgeyi ve les tiklamasini oyuna baglamak.

**Architecture:** Her canavar bir VERI modulu: palet + yon/kare basina harfli piksel izgarasi
(canli dunyanin ordek/serce cizimleri gibi, `Tuval.izgara` + `kontur`). Ortak bir sayfa modulu
izgaralari 4x4 sayfaya dizer (sol = sagin aynasi), lesi ve golgeyi cizer, yuklenirken denetler.
`tools/gen-canavar.js` hepsini once cizip denetler, sonra `--force` olmadan ezmeden yazar.
Hucre olcusu her canavarin kendi cizimine gore SIKI secilir; oyun olcuyu PNG'den okur.

**Tech Stack:** Node ES modulleri, `tools/dunya/firca.js` (Tuval, izgara, kontur, pngYaz),
`tools/png.js` (decodePNG - arac/test), istemci duz ES modulleri + canvas drawImage.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` bolum 12 (canavarlar),
3 (kisitlar: sayfa duzeni, hucre PNG'den), 2 (olmamasi gerekenler). Tarz kaynagi: canli dunya
cizimleri `tools/dunya/canli.js` (`ordek` 16x12, `serce` 9x8, `kurbaga`; `INK = '#2a1f24'`,
`kontur`), karakter golgesi `tools/dunya/karakter/katman.js` `karakterGolgesi`.

## Global Constraints

- Sayfa duzeni aynen (spec 3): 4 sutun (kare) x 4 satir (yon); satirlar 0 asagi, 1 sol, 2 sag,
  3 yukari; kare 150 ms (`WALK_FRAME_MS`). Hucre = PNG genisligi/4 x yuksekligi/4; kod hucre
  olcusu varsaymaz. Duran canavar yalniz kare 0'i gosterir (`walkFrame`).
- Les ayri, tek kareli PNG (`spriteDead`); sayfaya satir eklenmez (`sprites.js drawMobDead`).
- Ayni dosya adlari: `assets/sprites/mobs/{pig,sheep,slime,crow}.png` ve `{ad}_dead.png`.
- Kapali haritalarin canavarlari (boar, spitter, nightshade) ve dosyalari DOKUNULMADAN kalir.
- Istemci sekil cizmez: yeni canavarlarin golgesi de PNG; `fillRect` leke yalniz golge PNG'si
  olmayan (kapali harita) canavarlar icin kalir.
- `mobs.json`'da `shadow` alani ISIK KESEN golge demektir (`shared/collision.js shadowRectsFor`)
  - golge RESMI icin bu ad KULLANILMAZ.
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz; yer tutucu uretec
  (`gen-placeholder-assets.js`) yeni canavar dosyalarini `--force` ile de ezmez.
- Sahiplik modulu (`tools/dunya/sahiplik.js`) cizim modullerini IMPORT ETMEZ (yarim kalmis bir
  cizimin dogrulama hatasi `gen:assets`i dusurmesin - 4. alt parca son inceleme M4 dersi).
- Yeni paket yok; depo herkese acik, her piksel bizim uretecimizden.
- Oyuncunun gordugu yazilar duzgun Turkce; kod yorumlari ve belgeler ASCII Turkce.
- Commit mesaji kisa ASCII Turkce, sonu: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `npm test` kendi sunucusunu kurar (8099); cevrimici test dosyalari TEK BASINA calistirilmaz
  (8080'e gider); 8080/8098 sunucularina ve veritabanlarina dokunulmaz.

## Kararlar (plan yazarinin, spec'in biraktigi yerler)

- K1 Siki hucre (can cubugu ve hedef halkasi hucre boyuna gore konur, bos ust alan onlari
  havaya kaldirir). Hedef hucreler: domuz 24x16 (sayfa 96x64), koyun 24x17 (96x68), balcik
  16x14 (64x56), karga 16x12 (64x48). Hedef cizim olculeri (duran kare, anahat dahil, yaklasik):
  domuz yan 19x13 / on-arka 12x13; koyun yan 19x15 / on-arka 13x15; balcik 12x9; karga yan
  11x9 / on-arka 9x9. Kural (testli): her karede satir 0 ile sol ve sag kenar sutunlari BOS;
  her satirin duran karesi (sutun 0) alt satira (boy-1) basar; SAYFANIN butun kareleri
  icindeki en ust dolu satir 1 ya da 2 (sekme/ziplama payi dahil siki). Uygulayici cizime gore
  hucre boyunu degistirebilir (en 24/16 sabit); tek kaynak tanimdaki `hucre`.
- K2 Yan gorunus saga bakar cizilir; `sol = ayna(sag)` (piksel piksel).
- K3 Kareler. Domuz, koyun: 0 = 2 = duruyor (birebir ayni); 1 ve 3 adim: govde 1 px iner,
  capraz bacak ciftleri one/arkaya (1 ve 3 birbirinin tersi; on/arka bakista bir bacak 1 px kisa).
  Karga: 0 = 2 = duruyor; 1 ve 3 sekme: govde 2 px yukarida, bacaklar altina toplanmis; 3'te
  kanatlar 1-2 px acik. Balcik: 0 dinlenir, 1 gerilir (daralir, 1-2 px uzar), 2 havada
  (dinlenme bicimi, 3 px yukarida), 3 basik (genisler, alcalir). Golge sayfada DEGIL (ayri PNG),
  yerde kalir.
- K4 Les: siki olculu tek PNG, yatik poz (domuz/koyun yan yatmis bacaklar disarida, karga sirt
  ustu ayaklar yukarida, balcik yayilmis yassi birikinti), gozler kapali cizgi ya da x.
  Ayakta duran karenin boyundan ALCAK; alt satiri dolu (yere basar). Renk soldurma yok.
- K5 Golge: `assets/sprites/mobs/{ad}_golge.png`; olcu domuz 16x4, koyun 16x4, balcik 12x3,
  karga 8x3. Formul karakter golgesiyle ayni (renk `[22, 32, 24, 90]`, merkez ortada,
  r <= 0.5 dolu, r <= 1 dama). `mobs.json` alani `spriteShadow` (`spriteDead`'in yaninda).
  Cizim: `drawWorldSprite(ctx, def.spriteShadow, sx, sy)` (alt-orta ayakta) - canli VE les icin
  ayni. `spriteShadow` yoksa eski leke (kapali harita canavarlari).
- K6 Anahat `INK = '#2a1f24'` (`tools/dunya/nesne.js` ihraci). Domuz pembe, DISI YOK, burun
  one cikik, kivrik kuyruk (yaban domuzundan uzaktan ayrilsin - eski uretec dersi). Koyun:
  kabarik krem yun (dithered), kafa ve bacaklar yundan TASAR, kafa ACIK renk (koyu gri kafa gece
  zeminle birlesiyordu - eski uretec dersi). Karga: siyah-mavi, sari gaga, beyaz goz parlakligi.
  Balcik: cayir yesili.
- K7 Balcigin govdesi yari saydam (alfa 200-220), anahat, gozler ve parlama tam opak.
- K8 Eski canavar PNG'leri yedeklenmez (spec yedegi yalniz karakterler icin istiyor; git
  gecmisi tutuyor).
- K9 `assets/maps/meadowbrook.tmj` DEGISMEZ (kullanicinin Tiled haritasi; sunucu spawn ayagini
  `x + width/2` ile nesneden okur, hucre degisince yer kaymaz). `meadow_spawn.tsj` hucre
  degistiginde `npm run gen:spawn:force` ile yenilenir. Tiled'da eski 16x16 nesne yeni karoyu
  sikistirip gosterirse belgedeki care: nesneye sag tik > "Reset Tile Size".
- K10 `client/js/assets.js` `GORSEL_SURUMU = 'g3-5'`.
- K11 Yer tutucu uretecteki domuz/koyun/balcik/karga cizimleri ve `mobs/_LAYOUT.txt` yazimi
  silinir (yalniz boar, spitter, nightshade kalir); `mobs/_LAYOUT.txt` artik `gen-canavar`in.

## Review Focus

- Les tiklamasi: 16 px'ten genis les (domuz/koyun) kenarindan tiklaninca da secilmeli - kutu
  lesin PNG olcusunden (`mobDeadSize`), duz 16 degil. Test 5.3.
- Tiled'daki spawn karosu yeni sayfa olcusuyle tutarli olmali (yoksa Tiled yanlis dilimi
  gosterir): `meadow_spawn.tsj` canavar karolari = PNG olcusu ve PNG/4. Test 1.9.
- Kapali harita canavarlari (boar/spitter/nightshade) eski leke golgesini ve eski cizimlerini
  korumali; uretec onlarin dosyasina hic dokunmamali. Test 1.4 ve 5.1.
- Tarayici onbellegi: resimler yerinde degisti, eski PNG gosterilmemeli. Test 5.6.
- Can cubugu kisa canavarin tepesinde dursun (havada degil): siki hucre. Test 1.6 (ust bosluk <= 2).

---

### Task 1: Altyapi, sahiplik ve domuz

**Files:**
- Create: `tools/dunya/canavar/adlar.js`, `tools/dunya/canavar/sayfa.js`, `tools/dunya/canavar/domuz.js`,
  `tools/dunya/canavarSeti.js`, `tools/gen-canavar.js`, `tools/canavar-katalog.js`, `tests/canavar-cizim.test.mjs`
- Modify: `tools/dunya/sahiplik.js`, `tools/gen-placeholder-assets.js` (genMobs), `tests/run.mjs`
  (CEVRIMDISI listesine `canavar-cizim`), `package.json` (3 komut), `assets/tilesets/meadow_spawn.tsj`
  (uretecle), `assets/sprites/mobs/pig.png`, `pig_dead.png`, `pig_golge.png`, `_LAYOUT.txt` (uretecle)

**Interfaces:**
- Produces:
  - `adlar.js`: `export const CANAVAR_ADLARI = ['pig', 'sheep', 'slime', 'crow']` (yalniz veri,
    import YOK) ve `export const canavarDosyalari = (ad) => [`mobs/${ad}.png`, `mobs/${ad}_dead.png`, `mobs/${ad}_golge.png`]`.
  - `sayfa.js`: `sayfaCiz(tanim) -> Tuval` (4*en x 4*boy), `oluCiz(tanim) -> Tuval`,
    `golgeCiz(en, boy) -> Tuval` (K5 formulu), `tanimDenetle(tanim)` (yukleniste cagrilir, hata
    mesajinda canavar + yon + kare). Tanim bicimi:
    `{ ad, hucre: { en, boy }, palet: { harf: renk }, gorunus: { asagi: [k0,k1,k2,k3], yan: [...], yukari: [...] }, olu: [satirlar], golge: { en, boy } }`
    - her kare bir satir dizisi (`izgara` bicimi, '.' bos), hucre icine ALT-ORTA hizali basilir;
    `kontur(INK)` her kareye ve lese uygulanir.
  - `canavarSeti.js`: `export const CANAVARLAR = [domuz, ...]` (siralama `CANAVAR_ADLARI` ile ayni);
    `export function canavarIsleri() -> [{ rel, uret: () => Buffer }]` (sayfa, les, golge PNG'leri
    + `assets/sprites/mobs/_LAYOUT.txt`; `rel` proje kokune gore).
  - `sahiplik.js`: `sahibi(rel)` bu dosyalar ve `assets/sprites/mobs/_LAYOUT.txt` icin `'gen:canavar'`.
  - `package.json`: `gen:canavar`, `gen:canavar:force`, `canavar:katalog`
    (`onizleme/canavar/katalog.png`, gitignore'da `onizleme/` zaten var - denetle).

- [ ] **Step 1: Failing tests** `tests/canavar-cizim.test.mjs` (cevrimdisi; ornek bicim
  `tests/karakter-iskelet.test.mjs`). Genel testler `CANAVARLAR` tablosunu dolasir (sonraki
  gorevler yalniz tabloya satir ekler):
  - 1.1 `CANAVAR_ADLARI` dort ad; her biri `mobs.json`'da `sheet === 'mobs/{ad}.png'`, `spriteDead === 'mobs/{ad}_dead.png'`.
  - 1.2 sayfa PNG'si diskte tanimdaki `4*en x 4*boy`; `en` domuz/koyun 24, balcik/karga 16.
  - 1.3 satir 1 her sutunda satir 2'nin yatay aynasi (piksel piksel).
  - 1.4 `canavarIsleri()`'ndeki her `rel` icin `sahibi(rel) === 'gen:canavar'`; `sahibi('assets/sprites/mobs/boar.png') === null`;
    `atlanirMi('assets/sprites/mobs/pig.png', true, true) === 'sahipli'`.
  - 1.5 kareler (K3): yuruyen turlerde sutun 0 ve 2 birebir ayni; her satirda 1 ve 3, 0'dan ve
    birbirinden farkli (balcikta yalniz "4 sutun birbirinden farkli").
  - 1.6 her karede satir 0 ve sol/sag kenar sutunlari bos; her satirin sutun 0'inda en alt dolu
    satir `boy-1`; sayfanin butun karelerindeki en ust dolu satir 1 ya da 2 (K1).
  - 1.7 les: dolu, boyu sutun 0 cizim boyundan kisa, alt satiri dolu; golge: olcu K5, her
    pikselin alfasi < 255, kutunun icinde hem dolu hem bos piksel var.
  - 1.8 diskteki her dosya (PNG'ler ve `_LAYOUT.txt`) `canavarIsleri()` ciktisiyla bayt bayt ayni.
  - 1.9 `meadow_spawn.tsj`'de dort canavar karosunun her biri: `imagewidth/imageheight` = diskteki
    PNG olcusu, `width/height` = PNG/4 (her gorev hucre degisince `gen:spawn:force` calistirir).
  - 1.10 `gen-canavar` `--force` olmadan var olan dosyaya yazmaz ve "atlandi" der (gecici kopya
    klasorde; yontem `karakter-iskelet` 1.11).

- [ ] **Step 2: Run** `node tests/canavar-cizim.test.mjs` - Expected: FAIL (moduller yok).

- [ ] **Step 3: Implement** `adlar.js`, `sayfa.js`, `canavarSeti.js`, `gen-canavar.js` (tablo
  denetimi; once hepsini ciz + denetle, sonra yaz; yazilan/atlanan sayisi), `canavar-katalog.js`
  (yesil cim zemin uzerinde her canavarin 16 karesi 4x buyutulmus + les + golge altinda), sahiplik
  (K11; yalniz `adlar.js` import edilir), yer tutucu uretec temizligi (K11).

- [ ] **Step 4: Domuz** `domuz.js` (K1, K3, K6; hucre 24x16, golge 16x4). Sonra
  `npm run gen:canavar:force`, `npm run gen:spawn:force`, `npm run canavar:katalog`.
  `_LAYOUT.txt` metni: genel izgara (satir/sutun anlamlari, hucre PNG'den), her yeni canavarin
  hucresi ve kare anlamlari (K3), golge/les kurali, kapali harita canavarlarinin eski yer tutucu
  oldugu, `npm run gen:canavar` ve katalog komutu.

- [ ] **Step 5: Verify** `node tests/canavar-cizim.test.mjs` PASS; `node tests/sprite-format.test.mjs`
  PASS; `npm run gen:assets` hicbir canavar dosyasina yazmaz (`git status` yalniz bu gorevin
  dosyalari). Katalogu gozle ac (domuz 4 yon, adim kareleri, les, golge).

- [ ] **Step 6: Commit** `Canavarlar: altyapi, sahiplik ve yeni domuz`

### Task 2: Koyun

**Files:**
- Create: `tools/dunya/canavar/koyun.js`
- Modify: `tools/dunya/canavarSeti.js`, `tests/canavar-cizim.test.mjs`, uretecle `sheep*.png`,
  `_LAYOUT.txt`, `meadow_spawn.tsj`

**Interfaces:** Consumes Task 1 tanim bicimi ve `CANAVARLAR`.

- [ ] **Step 1: Failing test** 2.1 koyun tabloda, sayfa eni 96, golge 16x4 (genel testler
  1.2-1.9 tabloya eklenince koyunu da kapsar); 2.2 koyun kafasinin (asagi ve yan bakis, sutun 0)
  en acik pikselinin parlakligi (R+G+B)/3 >= 150 (K6 dersi).
- [ ] **Step 2: Run** - Expected: FAIL.
- [ ] **Step 3: Implement** `koyun.js` (K1, K3, K6), tabloya ekle; `gen:canavar:force`,
  `gen:spawn:force`, `canavar:katalog`.
- [ ] **Step 4: Verify** `node tests/canavar-cizim.test.mjs` PASS; katalogda koyun.
- [ ] **Step 5: Commit** `Canavarlar: yeni koyun`

### Task 3: Balcik

**Files:**
- Create: `tools/dunya/canavar/balcik.js`
- Modify: `tools/dunya/canavarSeti.js`, `tests/canavar-cizim.test.mjs`, uretecle `slime*.png`,
  `_LAYOUT.txt`, `meadow_spawn.tsj`

- [ ] **Step 1: Failing test** 3.1 balcik tabloda, sayfa eni 64, golge 12x3; 3.2 sutun 0'da (asagi)
  alfasi 200-220 arasinda en az 20 piksel VE tam opak anahat pikseli var (K7); 3.3 sutun 2'nin
  en alt dolu satiri sutun 0'inkinden en az 3 yukarida, sutun 3'un dolu genisligi sutun 0'dan
  buyuk, sutun 1'inki kucuk (K3).
- [ ] **Step 2: Run** - Expected: FAIL.
- [ ] **Step 3: Implement** `balcik.js`; tabloya ekle; `gen:canavar:force`, `gen:spawn:force`,
  `canavar:katalog`.
- [ ] **Step 4: Verify** PASS; katalogda balcik (yari saydam govde cim uzerinde okunakli).
- [ ] **Step 5: Commit** `Canavarlar: yeni balcik`

### Task 4: Karga

**Files:**
- Create: `tools/dunya/canavar/karga.js`
- Modify: `tools/dunya/canavarSeti.js`, `tests/canavar-cizim.test.mjs`, uretecle `crow*.png`,
  `_LAYOUT.txt`, `meadow_spawn.tsj`

- [ ] **Step 1: Failing test** 4.1 karga tabloda, sayfa eni 64, golge 8x3; 4.2 sutun 1 ve 3'un en alt
  dolu satiri sutun 0'inkinden 2 yukarida (sekme); 4.3 asagi ve yan bakista sari gaga pikseli
  var, yukari bakista yok.
- [ ] **Step 2: Run** - Expected: FAIL.
- [ ] **Step 3: Implement** `karga.js`; tabloya ekle; `gen:canavar:force`, `gen:spawn:force`,
  `canavar:katalog`.
- [ ] **Step 4: Verify** PASS; katalogda karga.
- [ ] **Step 5: Commit** `Canavarlar: yeni karga`

### Task 5: Oyuna baglama, belge, surum

**Files:**
- Modify: `data/mobs.json` (dort canavara `spriteShadow`), `client/js/render/renderer.js`
  (`_drawShadow`), `client/js/assets.js` (manifest + `GORSEL_SURUMU`), `client/js/main.js`
  (`pickEntityAt` les kutusu), `tests/sprite-format.test.mjs`, `tests/canavar-cizim.test.mjs`,
  `docs/CONTENT.md` (yeni bolum 44)

- [ ] **Step 1: Failing tests** (`canavar-cizim` 5.x; kaynak metin denetimleri mevcut 7.4 bicimiyle):
  - 5.1 `mobs.json`: dort canavarda `spriteShadow === 'mobs/{ad}_golge.png'`; boar/spitter/nightshade'de
    `spriteShadow` ve `shadow` alani YOK.
  - 5.2 `renderer.js _drawShadow`: MOB icin `spriteShadow` varsa `drawWorldSprite` ile cizip doner;
    yoksa eski leke yolu kalir.
  - 5.3 `main.js pickEntityAt`: olu MOB kutusu `mobDeadSize` en/boyundan (en kenarda tiklama
    da icerde); canli MOB yine atlanir.
  - 5.4 `assets.js` manifesti `spriteShadow`'u da yukler.
  - 5.5 `sprite-format`: her mob'un `spriteDead` ve (varsa) `spriteShadow` dosyasi diskte var.
  - 5.6 `GORSEL_SURUMU === 'g3-5'`.
- [ ] **Step 2: Run** - Expected: FAIL.
- [ ] **Step 3: Implement** yukaridakileri. `docs/CONTENT.md` bolum 44 "Canavar cizimleri"
  (bolum 43'un sesiyle, ~40-70 satir): tanim bicimi ve harfli izgara, siki hucre kurali (K1),
  kare anlamlari (K3), les ve golge (K4, K5; `spriteShadow` <-> `shadow` farki), yeni canavar
  ekleme adimlari (veri modulu, tabloya satir, `adlar.js`, `mobs.json` alanlari, `gen:canavar`,
  `gen:spawn:force`, katalog, `GORSEL_SURUMU`), testlerin sabitledigi listeler, Tiled "Reset Tile
  Size" notu (K9), kapali harita canavarlarinin yer tutucu kaldigi.
- [ ] **Step 4: Verify** `node tests/canavar-cizim.test.mjs`, `node tests/sprite-format.test.mjs`,
  `node tests/canli-cizim.test.mjs` PASS; sonra `npm test` (arka planda, ~10 dk) 60 paketin hepsi gecti.
- [ ] **Step 5: Commit** `Canavarlar: golge resmi, les tiklamasi, icerik rehberi, gorsel surumu`
