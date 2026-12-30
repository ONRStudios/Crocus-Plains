# Mimari

## 1. Genel akis

```
 TARAYICI                                          SUNUCU (Node.js)
 ────────                                          ────────────────
 klavye/dokunmatik
        │
        ▼
   input.js  ──► localPlayer.js
                  │  ├─ shared/movement.js ile YEREL TAHMIN
                  │  └─ inputu kuyruga koy
                  ▼
               net.js ──── WebSocket ────►  session.js
                                              │ boyut / hiz / tip dogrulama
                                              ▼
                                          Player.inputQueue
                                              │
                                     ┌────────▼─────────┐
                                     │  world.js (tick) │ 20/sn
                                     │  scene.js        │
                                     │   ├ input isle   │ shared/movement.js
                                     │   ├ eylemler     │ actions.js
                                     │   ├ mob AI       │
                                     │   ├ node respawn │
                                     │   └ gun/gece     │
                                     └────────┬─────────┘
                                              │ 10/sn
                                       DELTA snapshot (AoI)
        ◄──────── WebSocket ───────────────────┘
   world.js  (entity deposu + interpolasyon)
   localPlayer.onServerSelf()  → uzlastirma
        │
        ▼
   renderer.js ──► tilemap.js (chunk onbellek) + sprites.js (PNG blit)
```

**Onemli olan:** `shared/movement.js` iki tarafta da **ayni kod**. Bu yuzden
istemcinin tahmini sunucununkiyle birebir tutuyor ve lastik-bant hissi olusmuyor.

---

## 2. Neden yetkili sunucu

Istemci mesajlari yalnizca **niyet** tasir:

| Istemci ne der | Sunucu ne yapar |
|---|---|
| `input {seq, dt, u/d/l/r, run}` | dt'yi kirpar, hizi kendi hesaplar, carpismayi kendi cozer |
| `interact {targetId}` | mesafeyi, aleti, ugras seviyesini, envanter yerini dogrular |
| `craft {recipeId}` | istasyon yakinligini, malzemeyi, seviyeyi dogrular |
| `moveItem {from,to}` | envanteri kendi degistirir, sonucu geri yollar |

Istemci **asla** konum, hasar, miktar, sure gonderemez. Protokolde boyle bir
alan yok (`shared/protocol.js`).

### Uygulanan anti-cheat onlemleri

| Saldiri | Onlem | Nerede |
|---|---|---|
| Hiz hilesi (cok input yollamak) | tick basina en fazla `MAX_INPUTS_PER_TICK` input islenir; kuyruk 30'u gecerse bosaltilir | `scene._processInputs` |
| Sahte `dt` | `MAX_INPUT_DT_MS` ile kirpilir | `scene._processInputs` |
| Duvardan gecme | carpisma **sunucuda** cozulur | `shared/movement.js` |
| Uzaktan toplama | `INTERACT_RANGE` mesafe kontrolu (baslarken **ve** biterken) | `actions.js` |
| Aninda toplama | sure sunucuda sayilir, `endsAt` tick dongusunde kontrol edilir | `scene._tickAction` |
| Uretimle esya cogaltma | malzemeler **baslarken** alinir, iptalde iade edilir | `actions.handleCraft` / `scene.cancelAction` |
| Paket bombardimani | saniyelik mesaj butcesi + maksimum paket boyutu | `session._onMessage` |
| Ayni node'u iki kisi ayni anda | `node.gatheredBy` kilidi | `actions.startGather` |
| Es zamanli cift giris | ayni karakter icin eski oturum dusurulur | `session._hello` |

---

## 3. Ilgi alani (AoI) ve delta snapshot

- Sahne `CHUNK_TILES` (32) x 32 tile'lik chunk'lara bolunur → 512x512 px
- Her entity bulundugu chunk'in kumesinde tutulur (`scene.chunks`)
- Oyuncu **3x3 chunk** gorur (`AOI_CHUNK_RADIUS = 1`)
- Snapshot'ta her oyuncu icin:
  - **`add`** — yeni gorunur olanlar (tam durum)
  - **`upd`** — zaten bilinenlerin **degisen alanlari**
  - **`del`** — gorus alanindan cikanlar

Fark hesabi tum entity'ler icin **tick basina bir kez** yapilir, sonra
oyunculara dagitilir — oyuncu sayisi arttikca maliyet dogrusal kalir.

Ag alan adlari kisa tutuldu: `id, t, x, y, f, m, s, hp, k, ly`.

---

## 4. Tahmin ve uzlastirma

```
istemci                              sunucu
  t0  input#41 ─────────────────────►
      yerel olarak uygula (aninda hareket)
  t1  input#42 ─────────────────────►
  t2  input#43 ─────────────────────►
      ◄──────── self { seq:41, x, y }
      konumu 41'deki otoriter degere al
      42 ve 43'u YENIDEN OYNAT
      kalan fark 1px'den kucukse yumusatarak kapat
```

- Buyuk fark (> 48 px) = isinlanma/bayilma → aninda uygula
- Kucuk fark → `errX/errY` her karede %18 azaltilarak yumusatilir

Uzak oyuncular ve moblar icin **interpolasyon**: `INTERP_DELAY_MS` (100 ms)
geriden oynatilir, iki snapshot arasi dogrusal gecis yapilir.

---

## 5. Sahne ve harita

`shared/tiledMap.js` `.tmj` dosyasini okur. Hem sunucu (fs ile) hem istemci
(fetch ile) **ayni siniftan** ayni sonucu alir — carpisma izgarasi ikisinde de
birebir ayni.

| Katman adi | Rolu |
|---|---|
| `ground`, `decor` | entity'lerin **altinda** cizilir |
| `overlay` (veya `aboveEntities: true` ozelligi) | entity'lerin **ustunde** cizilir |
| `collision` | **cizilmez**, yalnizca carpisma izgarasina donusur |
| `spawns` (obje) | node/mob/npc/istasyon yerlesimi |
| `zones` (obje) | `player_start`, `safe`, `portal`, `entry` |

Dinamik engeller (agac govdesi, tezgah) `Collider.addBlocker` ile tile
kovalarina yazilir — carpisma sorgusu entity sayisindan bagimsiz sabit maliyetli.

### Sahneler arasi gecis

Tek buyuk harita yoktur. Her bolge ayri bir sahnedir ve sahneleri **gecitler**
baglar (`server/game/portals.js`). Gecit bir entity degil, haritanin bir
parcasidir — bu yuzden yeni harita eklemek kod isi degil icerik isidir.

| | |
|---|---|
| `mode = use` | nokta gecit; oyuncu **E**'ye basar (bina kapisi) |
| `mode = walk` | dikdortgen gecit; uzerine basinca gecer (biyom kenari, sehir kapisi) |

### Ulasim (at arabasi / karavan)

Tramvay iptal edildi (tona fazla ileri teknoloji). Yerine tek tip istasyon:
`data/stations.json` icinde `travel: true` olan istasyon, uretim menusu yerine
sefer menusu acar (`server/game/travel.js`).

**Her istasyon ayni zamanda bir duraktir** - ayri bir durak listesi yoktur.
Hat secimi de veri degil KONUM isidir: ayni sahnedeki durak sehir ici,
baska sahnedeki durak sehir disi hattina duser. Yeni durak eklemek =
haritaya `station_coach` spawn'i koymak.

Yolculuk gecit motorunu yeniden kullanir: `executeTravel` normalde haritadaki
bir `entry` objesini cozer, ulasimda ise dogrudan hedef duragin konumu
(`portal.at`) verilir - her istasyon icin ayrica entry objesi koymak
gereksiz tekrar olurdu.

### Para

Akce bir SAYACTIR (`characters.coins`), cantada duran bir esya degil:
stack'i yok, yer kaplamaz, agirligi yok. Yerde dusmus halde gorunebilir
(mob loot'u) ama alindiginda `Content.isCurrency()` kontrolu ile cantaya
degil cuzdana gider. `Inventory.add()` de akceyi kabul etmez.

**Su anki acik sahneler (14):**

| | |
|---|---|
| `meadowbrook` | dis dunya + kasaba (768x672, `meadowbrook_ovasi.tmj`) |
| `indoor_*` | 10 bina ici (yedi dukkan ve kurum, uc kiralik bina) |
| `ic_magara_1..3` | magaranin uc kati: Uğultulu Geçit, Kayıp Sığınak, Dipsiz Göl |

Kapali duranlar: `darkwood`, `stonepass`, `mirefen`, `homestead` ve deneme haritasi
`sinir_deneme`.

Ic mekanlar gun dongusunu **izlemez**: `data/scenes.json` icindeki
`indoorLight` verilmisse `Scene.currentLight()` o sabit degeri dondurur.
Aksi halde gece dukkanin ici zifiri karanlik olurdu. Gun saati yine akar,
sadece parlaklik sabittir — BLOK B'nin "her sahne kendi isiklandirmasi"
gerekcesi bu.

Magara **karanlik** bir ic mekandir (`karanlik`, `tint`, `disari`; CONTENT bolum 11). `Scene.isNight()`
orada hep dogrudur: karanlik cezasi, gece turleri ve gece gucu gunduz de isler. `disari` sahnenin acik
dunyadaki noktasidir; bayilan ona en yakin durakta uyanir, dunya haritasi oyuncuyu o bolgede sayar.
Alanlari acilista `server/game/icMekan.js` denetler.

**Kovalama ve iz.** Canavarda yol bulma (A*) yoktur. Duz yol kapaliysa hedefinin son 40 iz noktasindan
duz gidebildigi en yenisine yurur, donerken kendi izini geri izler; tikanirsa engelsiz yuruyup evine varir
(`server/game/izSurme.js`, CONTENT bolum 5). Bir kattaki butun canavarlar kovalarken sunucunun bir adimi
0,06 ms surer; sinir 1 ms (`tests/magara-takilma.test.mjs`).

**Karar sunucunundur.** Istemci yalnizca *hangi kapi* oldugunu soyler
(`usePortal { id }`); hedef sahneyi, varis koordinatini ve mesafe kontrolunu
sunucu yapar. Yuruyerek gecis zaten tamamen sunucu tarafindadir.

Gecisin sirasi onemli — ucu de gercek hatalara karsi:

1. **Gecis tick'in ortasinda yapilmaz.** `World.queueTravel` kuyruga alir,
   `_drainTravel` tick bitiminde (snapshot'tan hemen once) bosaltir. Yoksa
   oyuncu listesi uzerinde donerken liste degistirilmis olur.
2. **Tasinan oyuncunun durumu sifirlanir:** `known` (istemci de siler),
   `inputQueue`, `chunkKey`, `_last`. Ozellikle `chunkKey`: null yapilmazsa
   `_indexChunk` "zaten dogru chunk'tasin" deyip erken doner ve oyuncu yeni
   sahnenin ilgi alani izgarasina hic girmez.
3. **Iki tarafli savrulma kilidi.** Varis noktasi donus gecidinin icine
   dusebilir. Bu zaman asimiyla degil **durumla** cozulur: geldigin gecitten
   bir kez cikmadan (`standingPortalId`) o gecit tekrar tetiklenmez.

Ayrica gecisten sonra `TRAVEL_INPUT_GRACE_MS` boyunca girdi kabul edilmez:
istemci `sceneChange`'i gorene kadar (bir gidis-donus) eski sahnede basilmis
tuslari yollamaya devam eder, bunlar yeni sahnede uygulanirsa oyuncu varis
noktasindan kayar. Istemci tarafinda da ayni sure `transitioning` bayragiyla
oyun dongusu duraklatilir.

Kirik gecitler **acilista** yakalanir (`validatePortals`): olmayan sahne veya
olmayan varis noktasi = sunucu acilmaz ve nesini bozdugunu soyler. `to`
verilmemis kapilar hata degil, "olu gecit" uyarisidir.

---

## 6. Performans

**Sunucu**
- Sabit adimli dongu, gecikme birikirse en fazla 5 adim telafi
- Delta snapshot + AoI → oyuncu basina paket boyutu sabit kalir
- Mob AI 400–700 ms'de bir "dusunur", hareket her tick
- `/status` ucundan `perf.tickMs` ve `perf.worstMs` izlenebilir

**Istemci**
- Tilemap chunk'lari offscreen canvas'a **bir kez** cizilir, sonra blit edilir
  (tile basina `drawImage` yok) — 96 chunk'lik LRU onbellek
- Kamera **tam piksele** oturur → pixel-art titremez. Kendi karakterin de kamerayla
  AYNI yuvarlanmis konumda cizilir (`_kamerayiOturt`), yoksa ekranda bir piksel oynar
- Sunucu paketi ara kare capasini **silmez**, adimin iki ucunu birlikte kaydirir
  (`onServerSelf`): silseydi saniyede 10 kez adim yarida kesilirdi
- Gorus alani disindaki entity cizilmez
- Isik katmani ayri bir canvas'ta, yalnizca `light < 0.98` iken

**Buyuk bolge.** Meadowbrook'un haritasi (`meadowbrook_ovasi.tmj`, 768x672 karo) elle cizilmez: `tools/gen-bolge.js`
onu sayilardan (`tools/bolge/tarif.js`), arazi, kasaba, bitki ve canli kurallarindan
(`tools/bolge/`; canlilar `yasam.js`) ve Tiled'da duzenlenen kucuk haritalardan (Meadowbrook
ve `assets/maps/yer/`) kurar; ayni girdi ayni dosyayi verir. Istemcide canlilarin (balik, kus, bocek) kare isi harita boyuyla
artmaz: 1024 pikselden buyuk haritada canlilar 1024 piksellik hucrelerde secilir
(`client/js/canli/izgara.js`), yalniz goruse yakin olanlar ilerler, sayi tavani ekran
basinadir. Duzenleme kurallari: `docs/CONTENT.md` bolum 49-51.
Istemci son dis haritayi cozulmus halde bellekte tutar (`client/js/render/haritaOnbellek.js`,
en cok bir harita): dukkandan cikinca yeniden inmez. Baglanti kopunca bosalir.

**Deneme sahnesi (`DENEME_SAHNE`).** `data/scenes.json`da `"kapali": true` olan
sahne yuklenmez; `"deneme": true` ise yalniz `DENEME_SAHNE=<id>` ile acilir ve her giris
onun baslangicina duser. Bu yuzden ayri bir veritabaniyla acilir (`DB_FILE`); asil
veritabaniyla acilirsa sunucu `[deneme] UYARI` yazar. Bugun tek deneme sahnesi
`sinir_deneme`dir (`docs/CONTENT.md` bolum 48).

---

## 7. Veritabani

SQLite (Node'un yerlesik `node:sqlite` modulu — derleme, kurulum, servis yok).

**Oyunun butun SQL'i tek dosyada:** `server/db/repositories.js` (eski kayitlarin
bir kerelik tasinmasi `server/db/gecis.js`, asagida).
Oyun mantiginin hicbir yerinde ham sorgu yok. PostgreSQL'e gecerken
degisecek dosya sayisi: **iki**.

Tablolar: `players`, `characters`, `skill_lines`, `inventory`, `equipment`,
`items`, `recipes`, `plots`, `plot_objects`, `buildings`, `market_stalls`,
`market_listings`, `transactions`, `quests`, `quest_progress`, `mail`,
`world_state`.

`items` ve `recipes` tablolari her acilista `data/*.json` dosyalarindan
senkronlanir — yeni icerik icin migration gerekmez.

Kayit: 30 saniyede bir + oyuncu cikisinda + sunucu kapanisinda.

**Eski haritanin kayitlari** (`server/db/gecis.js`): kucuk kasaba buyuk haritanin
icinde (546, 112) karo otede durur. Acilista, `loadStalls`'tan once, `market_stalls`
hala eski yerleri gosteriyorsa kayit eskidir: once yedek (`server/db/yedek.js`,
`VACUUM INTO`), sonra konum ve kesif sisi tek islemde kayar. Isaret degil veri
sorulur; eski surume donup gelen kayit da dogru tasinir. Port, veritabani
acilmadan once denenir (`server/net/port.js`): eski sunucu aciksa hicbir sey
yazilmaz. Ayni dosyayi baska portta kullanan sunucu ya da arac varsa tasima
baslamaz (`tekBaglantiOlmali`). Tasima hatasinda cikis kodu 3'tur. Kullanim: `docs/DEPLOYMENT.md` 1.10.

---

## 8. Ilerleme ve denge

`shared/formulas.js` tek dogruluk kaynagidir.

```js
xpToNext(level)      = 55 * level^1.62 + 45
gatherDuration(...)  = base * seviye(%44'e kadar) * alet(%35'e kadar) * bonus
xpGain(...)          = seviye farki 4'u gecince XP azalir (kolay node farmi engellenir)
attackDamage(...)    = silah * (1 + savasSeviyesi*0.028) * zirh azaltmasi
```

**Denge kurali:** savas gucu yalnizca savas ugraslarindan ve ekipmandan gelir.
Bir ciftcinin seviyesi ne olursa olsun PvP'de avantaj saglamaz — bu kasitli.

**Ekonomi:** `npcBuyPrice = value * 0.6`, `npcSellPrice = value * 1.8`.
NPC fiyatlari oyuncu pazarinin **tabani ve tavani**dir, rakibi degil.
Her uretim/tuketim `transactions` tablosuna yazilir; enflasyon buradan izlenir.
