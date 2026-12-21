# Sinir dekoru: orman, ucurum ve kaya yigini fircalari + sinir sizinti testi

Tarih: 2026-12-21 - Dal: `sinir-dekoru` (main a41cc01 ustunde) - Proje boyu, tam tasarim.

## 1. Amac ve neden

Kullanici dunyayi ESO gibi kuruyor: buyuk bolge haritalari, aralarinda belli
yerlerden gecis (gecitler, `portals.js`), icinde zindan ve ic mekanlar. Yol
haritasi (hafiza `crocus-plains-buyuk-bolgeler`): 1) uyuyan chunk (BITTI,
main a41cc01), **2) sinir dekoru + sinir sizinti testi (bu is)**, 3) istemciye
haritayi parca parca indirmek, 4) ilk buyuk bolgeyi cizmek.

Kullanicinin sozleri: "etkilesimli olmayan agac ve kaya gibi seylerden de map
sinirlari yapilir ve belli yerlerden mapler arasi gecilir". Sinir "bolgeye
gore karisik" olacak: ormanda agac, dagda kaya, bazi kenarlarda derin su.

Bolgeleri kullanici Tiled'da kendisi cizecek. 20x20 chunk'lik (640x640 karo)
bir bolgenin cevresi ~2 500 karo; sinir bandi birkac karo kalin. Bunu tek tek
nesne koyarak doldurmak hem el isi hem de binlerce nesne demek (her nesne her
karede ayri cizilir; FPS dersleri: `crocus-plains-fps-olcum`). Bu yuzden sinir,
su gibi **arazi fircasiyla boyanan karolardan** yapilir.

## 2. Bugun ne var (okundu)

- Kesilemeyen agac/kaya ZATEN var: Tiled `nesneler` katmanindaki suslar
  (`meadow_nesne`: mese, cam, hus, sogut, kaya_b/o/k). Kesilen yalniz `spawns`
  katmanindaki kaynak agaclari. Ama suste yalniz govde engel (1 kare); arka
  arkaya dizilen agaclarin arasindan gecilir. Kayalar kucuk (en buyugu 28x21).
- Harita disi duvar sayilir (`TiledMap.isSolidTile`), kamera kenarda durur
  (`renderer.js` ~281). Yani oyuncu dunyadan dusmez; risk, yurunur alanin
  ciplak harita kenarina dayanmasi.
- Su carpismasi aractan gelir: `npm run harita:carpisma:force` su/derin
  katmaninda en az 2 kosesi su olan kareyi `collision_oto`'ya `su` engeli
  olarak yazar (`tools/dunya/harita.js` `carpismaOto`). Engel turleri
  `ENGEL_TURLERI = duvar, govde, su, alcak` (`meadow_engel`), isigi da bu tur
  belirler.
- Zemin karolari 512 px chunk'lara bir kez pisirilir
  (`client/js/render/tilemap.js` `_renderLayerSet`); karonun cizim maliyeti
  neredeyse sifir. Bugun her karo hucrenin SOL-UST kosesine, karo setinin
  kendi olcusunde cizilir: hucreden uzun karo ASAGI tasar, Tiled ise uzun
  karoyu hucrenin ALTINA hizalar ve YUKARI tasirir. Chunk kenarindan tasma da
  bugun yok.
- `meadow_zemin` Wang setleri: `acik, yol, kum, su, derin` (corner tipi).
- M paneli (`shared/bolgeHaritasi.js`) karoyu adindan renklendirir
  (`tileColor(tileName)`).
- Sizinti yoklamasi (gecici betik, bugun): ic mekanlarin hepsi kapali.
  **Meadowbrook'ta 178 kenar karesi yurunur** (alt kenar 17,47 29,47 ...):
  cimen harita kenarina kadar gidiyor.

## 3. Hedefler / hedef disi / olmamasi gerekenler

Hedefler
- Uc yeni arazi fircasi, Tiled'da su gibi boyanir:
  - **orman** (kullanicinin secimi "govdeli kenar"): on sirada agac govdeleri,
    aralarindan ormanin karanlik ici gorunur; icerisi ic ice agac tepeleri.
  - **ucurum** ("ucurum yuzu"): yukselen tas yuz, ustunde duzluk; yaklasik iki
    karo yuksek (taslaktaki gibi ~30 px). Dipte golge ve tas kirintisi.
  - **kaya yigini**: ust uste iri kayalar, yuksekligi yok. Kullanici: "bazi
    alanlarda kaya yigini da olabilir daha az" - ikincil firca, daha az kullanilir.
- Boyanan sinir yurunmez; kesilmez, kirilmaz, hicbir etkilesime cevap vermez.
- Tiled'da ne gorunuyorsa oyunda o gorunur (uzun karolar dahil).
- **Sinir sizinti testi** `npm test`'te: acik her sahnede, oyuncunun girdigi
  her noktadan yuruyerek varilan alan harita kenarina gecit disinda degerse
  hangi sahne ve hangi kareler oldugu Turkce soylenir.
- Kucuk bir deneme haritasi: kullanici fircalari Tiled'da dener, deneme
  sunucusunda gezer.
- `docs/CONTENT.md`'ye yeni bolum: fircalar nasil kullanilir.

Hedef disi
- Meadowbrook'un kenarini boyamak (harita kullanicinin; `meadowbrook.tmj`'ye
  dokunulmaz). Kapali sahneler (darkwood, stonepass, mirefen, homestead).
- Buyuk bolgenin kendisi (4. adim), istemciye harita akisi (3. adim).
- Sinir agaclarinin sallanmasi, gece canlilari, isik kaynagi.
- Bugunku `nesneler` suslerine ve kaynak agaclarina dokunmak.

Olmamasi gerekenler
- `meadow_zemin`'in karo numaralarinin kaymasi (Meadowbrook bozulur).
- Tiled'daki gorunusle oyundakinin ayrismasi (uzun karo yanlis hizada, chunk
  kenarinda kesik ucurum).
- Gorunurde duvar olup yurunen ya da yurunur gorunup duvar olan kare
  (carpisma cizimle uyusmali).
- Sinirin FPS'e kalici maliyeti (karo basina her karede cizim).
- Sizinti testinin yanlis alarmi: gecit dikdortgeni icindeki kenar kareleri
  sizinti DEGILDIR; canavar ve kaynak spawn'lari sinir sayilmaz (kaynak
  kesilir, canavar yurur).

## 4. Yaklasimlar (konusuldu, kullanici secti)

- A. Bant boya, arac nesneyle doldursun: canli gorunur ama binlerce nesne,
  her karede ayri cizim; bant degisince arac yeniden calisir. Secilmedi.
- **B. Arazi fircasi (SECILDI):** su gibi Wang fircalari; pisirilmis karo,
  FPS maliyeti yok, Tiled'da birebir gorunur. Eksisi: sallanmaz, yeni cizim ister.
- C. B + kenara arac ile gercek agac/kaya: en iyi gorunus, en cok is.
  Ertelendi; gerekirse kullanici bugunku susleri elle koyar.

Gorunus kullanici secimi (taslak resimler ve ureticisi `onizleme/sinir/`
icinde, git disi: orman-govde.png, kaya-ucurum.png, kaya-yigin.png, taslak.mjs): orman "B. Govdeli kenar", kaya
"C. Ucurum yuzu", ek olarak "D. Kaya yigini" daha az.

## 5. Kararlar (benim kararim olanlar isaretli)

1. **Ayri karo seti** `assets/tilesets/sinir_zemin.tsj` + `.png`, kodla uretilir
   (`tools/gen-sinir-zemin.js`, `npm run gen:sinir` / `:force`; rastgelelik yok,
   `hash`). `meadow_zemin`'e eklenmez. (benim kararim - numara kaymasin diye)
2. **Uc Wang seti** (corner tipi, `meadow_zemin` gibi): `orman`, `ucurum`,
   `kaya`. Her biri 15 gecis + dolu karo; dolu karonun birkac cesidi (Tiled
   olasiligiyla, tekrar gozu yormasin).
3. **Uzun karolar** (benim kararim): ucurum yuzu ve orman govde sirasi kendi
   hucresinden yukari tasar (yuz ~2 karo, agac tepesi on sirada 2-3 karo).
   Karo setinin butun karolari ayni olcude (or. 16x48, sanat hucrenin altina
   hizali). Yon kurali: yuksek taraf KUZEYDE olan gecis tasar (oyuncu onunde
   durur, sinirin yuzunu gorur); yuksek taraf guneyde olan gecis tasmaz,
   yalniz kenar dudagi/agac tepesi gorunur; dogu/bati gecisleri yan profil.
   Bunun icin istemci uzun karoyu **Tiled gibi** cizmeli: hucrenin altina
   hizali, yukari tasan; tasan kisim ust chunk'a da dusmeli (alt chunk'taki
   uzun karolar ust chunk pisirilirken de cizilir). M paneli ve
   `tools/map-preview.js` hucre basina renk kullanir; tasma onlari etkilemez.
4. **Katman**: yeni karo katmani `sinir`, `derin` ile `nesneler` arasinda
   (oyuncunun altinda). Katman yoksa harita eskisi gibi calisir. Meadowbrook'un
   katman sirasi testi (8.2) ileride kullanici `sinir` ekleyince kirilmasin:
   `sinir` o yerde VARSA kabul edilir.
5. **Carpisma**: su ile ayni yol. `harita:carpisma` `sinir` katmaninda en az 2
   kosesi sinir olan kareyi `collision_oto`'ya yazar (benim kararim - suyla ayni
   kural, kullanici tek komut ogrenir). Tur: ucu de `duvar` (isigi tam keser;
   gece fener isigi sinirin arkasina sizmaz - benim kararim). Ilk surumde orman
   `govde` idi; son incelemede `data/tile_shadows.json`'daki govde golgesinin
   kismi oldugu (karenin ortasinda 8x6 leke, isin durmaz) ve orman bandindan
   isigin sizdigi olculdu, orman da `duvar` yapildi. Cizimde engel gibi gorunen
   kisim bu karelerle ortusmeli.
6. **Isik**: sinir karolari zemin gibi aydinlanir; `yuzey`/kirmizi maske yok.
7. **M paneli**: uc firca kendi rengiyle gorunur (orman koyu yesil, ucurum gri,
   kaya koyu gri) - `tileColor` karo adindan.
8. **Deneme haritasi** `assets/maps/sinir_deneme.tmj` (benim kararim): kodla
   uretilir; uc firca, bir derin su kenari, bir `walk` gecidi boslugu,
   `player_start`. Normal oyunda oyuncunun ulasabildigi bir sahne DEGILDIR;
   deneme sunucusunda (8096, `data/db/dunya-deneme.sqlite`) acilip gezilebilir.
   Nasil acilacagi kurucunun karari (sahne listesinde kapali + deneme
   sunucusuna ozel acma, gibi); acik oyuna sizmamali.
9. **Sizinti testi** `tests/sinir.test.mjs`, cevrimdisi, `tests/run.mjs`
   `CEVRIMDISI` listesine:
   - Sahneler: `data/scenes.json`'da `kapali` olmayan HER sahne.
   - Kati = haritanin carpisma katmanlari (`map.collision`) ve harita disi.
     Spawn'lar sayilmaz.
   - Baslangiclar: `player_start` ve her `entry` noktasi.
   - 4 komsulu yayilma; varilan kare dis halkadaysa (x=0, y=0, W-1, H-1) ve
     hicbir `walk` gecidinin dikdortgeni icinde degilse sizinti.
   - Mesaj: `meadowbrook: 178 kenar karesi gecit disinda yurunur (17,47 29,47 ...)`
     ilk birkac kare ile.
   - **Bilinen istisna** listesi testin icinde: `meadowbrook` (neden: kenari
     henuz boyanmadi, harita kullanicinin). Istisna sahne sizmiyorsa test
     "istisna artik gereksiz, listeden sil" der (listede eskimis satir kalmasin).
   - Ayrica: deneme haritasi sizmaz; bilerek delik acilmis bir kopya yakalanir;
     gecit dikdortgeni icindeki kenar sizinti sayilmaz.
10. **Belge**: `docs/CONTENT.md` yeni bolum 48: karo setini haritaya eklemek,
    `sinir` katmanini acmak, boyamak, `npm run harita:carpisma:force`,
    `npm test` (sizinti). Meadowbrook istisnasinin nasil kalkacagi.

## 6. Kisitlar

- Dal `sinir-dekoru`; main'e yalniz kullanici isteyince. Yeni paket yok.
- `assets/maps/meadowbrook.tmj` degismez. Kullanicinin 8080/8098 sunucularina
  ve `crocus.sqlite`'a dokunulmaz.
- Cizim ve araclarda `Math.random` yok (hash ile). Kendi uretilen cizim.
- Kod yorumlari ASCII Turkce; oyuncuya ve araca giden metin duzgun Turkce.
- Cevrimici testler tek basina calistirilmaz; tam `npm test` arka planda, ikisi
  ayni anda degil.

## 7. Kurucuya kalanlar

- Karolarin tam cizimi (renkler mevcut `PAL`, `TAS`, `YOSUN`, agac paleti;
  taslaktaki havayi tasimali), cesit sayisi, karo setinin yuksekligi.
- Uzun karonun chunk kenari tasmasinin uygulanisi (performans: pisirme bir
  kez, karelik maliyet yok).
- Deneme haritasinin yerlesimi ve deneme sunucusunda acilis yolu.
- Dogu/bati ve ic/dis kose gecislerinin sanati.
- Bitmis fircalarin oyun ici ekran goruntusunu `onizleme/sinir/` taslaklariyla
  karsilastirmak.
