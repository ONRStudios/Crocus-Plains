# Icerik Ekleme Rehberi

Bu dosya tek bir soruya cevap verir: **kod degistirmeden ne ekleyebilirim?**

Kisa cevap: item, tarif, ugras, agac/maden, canli, istasyon, NPC, harita ve
tum cizimler. Hepsi `data/*.json` ve `assets/` icinde.

---

## 1. Yeni bir esya (item)

`data/items.json` → `items` dizisine bir satir:

```json
{ "id": "log_walnut", "name": "Ceviz Kutugu", "icon": 1, "tier": 3,
  "stack": 200, "category": "material", "value": 18, "weight": 2.2,
  "tags": ["wood"] }
```

| Alan | Anlami |
|---|---|
| `id` | benzersiz kimlik — tarifler ve node'lar bununla baglanir |
| `icon` | `assets/sprites/items/items.png` icindeki hucre indeksi (bkz `_LAYOUT.txt`) |
| `tier` | ekonomi kademesi 1–8 |
| `stack` | tek slotta kac tane durur |
| `value` | NPC referans fiyati (oyuncu pazarinda fiyat serbest) |
| `equip` | `head\|chest\|legs\|feet\|hands\|mainhand\|offhand\|ring\|neck` |
| `paperdoll` | giyildiginde karakterin uzerine cizilecek PNG adi |
| `tool` | `{ type, power, durability }` — alet ise |
| `stats` | `armor`, `damage`, `attackMs`, `range`, `moveSpeed`, `gatherSpeed`… |
| `projectile` | uzaktan vuran silahin ucan mermisi: `arrow`, `bolt`, `thorn` |
| `food` / `use` | `{ hp, stamina, hunger }` — yenebilir/kullanilabilirse |

Silahin `range`i px'tir (yazmazsan 24). Sunucu 8 px pay ekler; Bosluk da eldeki silahin
uzandigi yere kadar, en az 36 px, hedef arar (`shared/formulas.js` → `saldiriMenzili`).

`range`i 24'ten buyuk silahin **gorunen bir mermisi** olur (`projectile`): `arrow` yayin oku,
`bolt` asanin buyusu, `thorn` puskurtenin dikeni. Yalniz gorunustur: hasar atis aninda islenir,
mermi isik vermez. Alani yazmazsan diken ucar ve sunucu acilista uyarir; yanlis ad yazarsan sunucu
acilmaz. Yeni bir gorunus icin adini `shared/constants.js` → `PROJECTILE_KINDS`e, cizimini
`client/js/render/mermi.js`e ekle. Test: `tests/mermi.test.mjs`.

Sunucu acilista **dogrular**: olmayan bir ugras ya da item'a referans verdiysen
hemen soyler.

## 2. Yeni bir tarif

`data/recipes.json`:

```json
{ "id": "plank_walnut", "name": "Tahta (Ceviz)", "station": "workbench",
  "skill": "carpentry", "reqLevel": 12, "timeMs": 1800, "xp": 26,
  "inputs":  [{ "item": "log_walnut", "qty": 2 }],
  "outputs": [{ "item": "plank_fine", "qty": 3 }] }
```

- `station: null` → elde yapilir
- `station` verilirse oyuncunun o istasyonun yaninda olmasi **sunucuda** kontrol edilir
- Sure, seviye, malzeme kontrolu hep sunucuda

**Ekonomi kurali:** yuksek tier ekipmani yalnizca yuksek tier hammaddeden
yapilabilir kil. Boylece madenci olmadan demirci, oduncu olmadan marangoz
calisamaz — meslekler birbirine muhtac kalir.

## 3. Yeni bir ugras (skill line)

`data/skills.json` → `lines`:

```json
{ "id": "beekeeping", "name": "Aricilik", "category": "life",
  "icon": 61, "desc": "Kovan kur, bal topla." }
```

Kategoriler: `gathering`, `crafting`, `combat`, `life`.
Yeni ugras aninda ugraslar panelinde gorunur; XP'si `xpToNext()` egrisini kullanir.

> Unutma: savas gucu **sadece** savas ugraslarindan gelir
> (`shared/formulas.js` → `attackDamage`). 20. seviye ciftci, 10. seviye
> savasciyi yenemez — bu kasitli.

## 4. Yeni bir kaynak (agac / maden / cali)

`data/resource_nodes.json`:

```json
{ "id": "tree_walnut", "name": "Ceviz Agaci",
  "sprite": "resources/tree_walnut.png",
  "spriteEmpty": "resources/tree_walnut_stump.png",
  "skill": "woodcutting", "reqLevel": 20, "tool": "axe",
  "gatherMs": 3600, "xp": 60, "uses": 3, "respawnMs": 280000,
  "collision": { "w": 10, "h": 8 },
  "yields": [{ "item": "log_walnut", "min": 1, "max": 2, "chance": 1.0 }] }
```

Sonra haritada bu `id` ile bir spawn noktasi koy (bkz. bolum 7).

## 5. Yeni bir canli (mob)

(`spriteDead`, `spriteShadow` - golge RESMI; `shadow` isik keser, ayri - ve cizimleri icin bolum 44.)

`data/mobs.json`:

```json
{ "id": "mob_wolf", "name": "Kurt", "sheet": "mobs/wolf.png",
  "spriteDead": "mobs/wolf_dead.png", "spriteShadow": "mobs/wolf_golge.png",
  "hp": 30, "damage": 7, "armor": 1, "speed": 56,
  "temperament": "aggressive", "aggroRange": 72, "pack": 112,
  "attackType": "melee", "attackRange": 22, "attackMs": 1000,
  "leashRange": 260,
  "wanderRadius": 64, "wanderIdleMs": [1500, 4000],
  "xp": 22, "respawnMs": 90000,
  "collision": { "w": 16, "h": 7 },
  "nightBuff": { "hp": 1.2, "damage": 1.3, "aggroRange": 120 },
  "loot": [
    { "item": "leather", "min": 1, "max": 2, "chance": 0.8, "skill": "skinning" },
    { "item": "meat_raw", "min": 1, "max": 1, "chance": 0.6 }] }
```

`"sideOnly": true` (istege bagli, karga): on/arka cizimi olmayan canli yalniz sola/saga bakar (bolum 44).

### Mizac — `temperament` (BLOK F)

| Deger | Davranis |
|---|---|
| `neutral` | Kendi halinde. **Vurulursa** karsilik verir. |
| `skittish` | Korkak. Yaklasani gorunce ters yone kacar (`fleeRange`, `fleeSpeed`). |
| `aggressive` | Menziline gireni kendiliginden kovalar (`aggroRange`). |

Varsayilan `neutral`'dir — **zorunlu savas yok** felsefesi buradan gelir:
ormanda yurumek kendi basina bir dovus sebebi degildir.

`nightBuff` icinde mizac da degisebilir: gunduz kendi halinde olan bir canli
gece agresiflesir. Gecenin baskisi budur.

### Tasma — `leashRange`

Mob **evinden** (dogdugu noktadan) bu kadar uzaklasirsa kovalamayi birakip
yerine doner; varinca **cani dolar**. Iki sonucu var:

- Mob bagli oldugu alanin disina cikmaz — biyomlar birbirine karismaz.
- Tasmanin ucunda kitleyip yormak bir taktik degildir; ya dovusursun ya birakirsin.

Yazmazsan `shared/constants.js` icindeki `MOB_LEASH_RANGE` gecerlidir.
**Aggro menzilinden buyuk olmali**, yoksa mob kovalamaya baslar baslamaz
vazgecer ve yerinde titrer (`tests/mobs.test.mjs` bunu kontrol eder).

### Suru — `pack`

Px cinsinden mesafe (istege bagli; kurtta `112`). Bu canli birini kovalamaya
**basladigi anda** (gorerek ya da vurularak) o mesafedeki **bos turdesleri** de ayni
oyuncuya doner. Yazmazsan canli tek basina saldirir.

- Zincir yok: haber alan haber vermez. Hedefi olan, eve donen, olu ya da uyuyan
  chunk'taki es cevrilmez. Haber alan vurulmus sayilmaz, ganimet hakki degismez.
- Oteki canlilar hedefi `aggroRange x 2.2` uzaklasinca birakir; `pack`li canli en az
  `MOB_PACK_KEEP` (280 px, `shared/constants.js`) uzakliga kadar birakmaz. Yoksa okla
  vurulan surunun uzak uyeleri doner donmez vazgecerdi. Tasma (`leashRange`) aynen gecerli.
- **`pack`i 144 px'in ustune cikarma** (once `MOB_PACK_KEEP`i buyut). Ok en cok 136 px'ten
  atilir (yay 128 + pay 8). Oku yiyenden 144 px'ten uzaktaki uye onun ARKASINDAYSA oyuncuya
  280 px'ten uzak kalabilir ve doner donmez vazgecebilir.
- Cevre yalniz kovalama basinda taranir (`Scene#suruUyar`), her tick'te degil.
- Test: `tests/suru.test.mjs`.

### Hiz tavanlari — veriye yaziyorsun ama kod kirpiyor

Kovalayan canli **yuruyen oyuncudan yavas**, kacan canli **kosan oyuncudan
yavas** olmak zorundadir. Bu iki kural `shared/constants.js` icinde
(`MOB_CHASE_SPEED_MAX`, `MOB_FLEE_SPEED_MAX`) ve sunucu bunlari veriye
bakmadan uygular: yanlislikla `"speed": 200` yazsan bile oyun kirilmaz.

### Menzil tipi — `attackType`

`melee` (varsayilan) dibine girip vurur. `ranged` uzaktan atis yapar; menzili
`attackRange` px'dir ve atisin **gorunen bir mermisi** olur (`projectile`,
silahlardakiyle ayni adlar; yazmazsan diken).
Mermi sadece cizimdir — hasar sunucuda atis aninda islenir.

**Siper.** `melee` vurus citin, kapali kapinin ve haritanin dolu karosunun (duvar, kaya, su)
arkasina islemez: canavar isiramaz, oyuncu da kilicla vuramaz ("Arada engel var.").
Ok, buyu ve diken citin ustunden gecer. Kesilen agac, sandik ve tezgah siper degildir. Kural
`shared/collision.js` `siperMi` ve `Collider.siperVar`; test `tests/siper.test.mjs`.

**Gorus.** Duvarin, binanin ve sinir kayaliginin arkasi gorulmez. Agac, cit, su, sandik ve bolge
icindeki alcak yukselti duvari gorusu kesmez. Butun sahnelerde gecerlidir:

- `aggressive` canli gormedigi oyuncuyu fark etmez.
- Kovalayan canli hedefini `MOB_SIGHT_LOST_MS` (3 sn, `shared/constants.js`) goremezse birakir ve
  evine doner. Vurulan notr canli da oyle; kizginligi biter.
- Suru haberi duvardan gecer, goremeyen es ayni surede birakir.
- Ok, buyu ve diken duvardan gecmez. Oyuncuya "Arada engel var." yazar, ok harcanmaz. Menzilli
  canli gorene kadar yurur. Bosluk, yay ve asada once gorunen canavari secer.

Kural `shared/shadow.js` `gorusAcik` (karo `gorusKeser`: isigi tam kesen, bir de magaranin `kaya_yuzu` -
isigi gecirir, gorusu ve oku keser); test `tests/gorus.test.mjs`.

### Iz surme ve eve donus

Duz yolu kapali olan canavar hedefinin **izini** surer; veriye bir sey yazmazsin, butun canlilarda ve
butun sahnelerde gecerlidir:

- Oyuncu yururken gectigi yer 16 px'te bir yazilir (son 40 nokta). Kovalayan, onu goremese de duz
  gidebildigi en yeni noktaya yurur; kose, kaya ve dikit boyle asilir. Yol bulma yoktur: oyuncunun hic
  yurumedigi bir yoldan dolasmaz.
- 4 sn ne yaklasabilir ne vurabilirse birakir (`MOB_ULASAMAMA_MS`): nehrin karsisindan ok atana saplanip
  kalmaz.
- Donerken kendi izini geri yurur. 3 sn ilerleyemezse ya da donus 8 sn'yi asarsa engellere bakmadan evine
  yurur (`MOB_DONUS_TIKALI_MS`, `MOB_DONUS_TOPLAM_MS`).
- Kapidan gecen oyuncunun izi silinir.

Kural `server/game/izSurme.js`, sayilar `shared/constants.js`; test `tests/iz-surme.test.mjs`. Magaranin
uc katinda tur basina takilma `tests/magara-takilma.test.mjs` ile olculur, sinir %5.

### Istege bagli alanlar: `isigaGelir`, `isirik`, `bas`, `ucar`

| Alan | Ornek | Ne yapar |
|---|---|---|
| `isigaGelir` | `140` | px. Yanan isik tasiyan oyuncuyu bu uzakliktan fark eder; isiksiza `aggroRange` gecerlidir, bu yuzden ondan buyuk yaz. Gorusu kesen sey bunu da keser. Yarasa. |
| `isirik` | `{ "effect": "slowed", "ms": 2000 }` | hasar veren her vurus oyuncuya bu etkiyi verir; `effect` `data/effects.json` icindeki bir kimliktir. Orumcek. |
| `bas` | `true` | bas canavar: ulasamadigi oyuncudan ya da tasmasinin (`leashRange`) ucundan evine donerken hasar almaz, vurana "Ulaşılamıyor." yazar. Karsi kiyidan ya da tasmanin hemen disindan okla bedava oldurulmesin. Yasli ayi. |
| `ucar` | `true` | yalniz gorunus: dururken de dort kareyi oynatir (kanat cirpar). |

`isigaGelir` ya da `isirik` bozuksa sunucu acilmaz, hangi canlida ne beklendigini yazar.

### Sadece gece cikan tur — `nightOnly`

`true` ise canli gunduz **dunyada hic yoktur**; karanlik basinca kendi
noktasinda dogar, safakta dagilir. Gecenin tehlikesi boylece sadece
"moblar guclendi" degil, **yeni turler** demek olur.

### Nadir ganimet — `loot[].rare`

`true` ise dustugunde ayri renkte bir bildirim ve **ses** cikar. Nadir dropun
"an"i olmalidir; siradan `+1 kutuk` satirinin arasinda kaybolmamali.
Sansi `0.1`in altinda tutulmali (test bunu kontrol eder).

## 6. Yeni bir istasyon veya NPC

`data/stations.json` / `data/npcs.json`. NPC'ler karakterle ayni paperdoll
sistemini kullanir — ayri sprite cizmene gerek yok, katman adlarini yaz:

```json
{ "id": "npc_baker", "name": "Firinci Nazli",
  "layers": ["base_tan", "pants_wool", "boots_leather", "shirt_linen", "hair_long_blonde"],
  "facing": "down", "interactRange": 26,
  "dialog": { "root": { "text": "Ekmek ister misin?",
    "options": [{ "text": "Tesekkurler.", "goto": null }] } } }
```

**Istasyona ne kadar uzaktan E ile uzanilir?** Iki alandan biri (`data/stations.json`):

| Alan | Menzil | Nereden olculur |
|---|---|---|
| `interactRange` | rozet 36 px, sunucu 28 + bu sayi (yazmazsan 8) | istasyonun ayak noktasindan |
| `boxRange` | bu sayi (atli araba 24) | carpisma kutusunun **en yakin** noktasindan |

Kutusu dar istasyonda `interactRange` yeter. Kutusu 50 px'ten genisse `boxRange` yaz: ucuna degen
oyuncu ayaga 36 px'ten uzak kalir ve rozet hic cikmaz. Kural `shared/stations.js`'te
(`istasyonUzakligi`, `istasyonMenzili`); istemci hedefi, `openStation` ve `requestTravel` ayni ikisini sorar.

---

## 7. Harita düzenleme (Tiled)

> **Bu bölümün eski anlatımı geçersiz.** Eski `ground` / `decor` / `overlay` /
> `collision` katmanları ve nokta spawn'ları artık yok. Meadowbrook ve ic
> mekanlar yeni (meadow-v2) kalıpta: `cim`, `acik_cim`, `yol`, `kum`, `su`,
> `derin`, `nesneler`, `collision_elle`, `collision_oto`...
>
> Güncel anlatım **bölüm 42**'de: katmanlar, arazi fırçaları, nesne koymak,
> taban ve çarpışma, spawn, kapılar ve iç mekanlar. Oyundaki büyük
> Meadowbrook'un nasıl kurulduğu **bölüm 49**'dadır.

Kodda spawn eklemek/kapatmak (`server/game/spawns.js`) hâlâ geçerli:

```
=== EXTRA_SPAWNS ===        haritaya dokunmadan ekleme yap
=== DISABLED_SPAWNS ===     haritadaki bir spawn'u obje id'siyle kapat
=== SPAWN_TUNING ===        node/mob yogunlugunu tek sayidan ayarla
```

`assets/maps/*.tmj` icindeki spawn'lar ile buradakiler **birlestirilir**.
(Meadowbrook'ta `EXTRA_SPAWNS` bos; spawn'lar Tiled'da `spawns` katmanında durur.)

---

## 8. Cizimleri degistirmek

`assets/tilesets/` ile `characters/`, `items/`, `mobs/` ve `resources/` klasorlerinde duzeni
anlatan bir `_LAYOUT.txt` var. `ui/` klasorunde yok: simgeleri `_MAP_ICONS.txt` ve `_WEATHER.txt`,
E rozetini bolum 46 anlatir.

**Sprite olculeri hicbir yerde YAZILI DEGILDIR - PNG'nin kendisinden okunur.**
Agaci 32x48'den 32x64'e buyutmek icin sadece PNG'yi degistir: ne kod, ne
`data/*.json`, ne de bu tablo ellenir. Anchor ALT-ORTA oldugu icin sprite
YUKARI dogru uzar, ayak noktasi yerinde kalir.

Animasyonlu sheet'lerde tek kural: **4 sutun x 4 satir**. Kare olcusu
PNG genisligi / 4 ve yuksekligi / 4 olarak bulunur - yani 128x128 bir sheet
32x32 kare demektir, 64x128 ise 16x32.

| Dosya | Hucre | Duzen |
|---|---|---|
| `assets/tilesets/crocus_terrain.png` | 16x16 | 8 sutun; sira = `shared/tiles.js` |
| `assets/sprites/characters/*.png` | 32x32 | 4 sutun (frame) x 4 satir (yon: asagi/sol/sag/yukari) |
| `assets/sprites/mobs/*.png` | PNG'den | karakterle ayni 4x4 duzen |
| `assets/sprites/resources/*.png` | serbest | her node/istasyon AYRI dosya, ayak noktasi alt-orta |
| `assets/sprites/items/items.png` | 16x16 | 8 sutun; indeks = `items.json` → `icon` |
| `assets/sprites/ui/e_rozeti.png` | 16x16 | 3 sutun (belirme karesi) x 2 satir (acik / soluk); bolum 46 |

**Yeni tile eklemek:** `shared/tiles.js` icindeki `TILE_NAMES` dizisinin
**sonuna** ekle (araya sokma — kayitli haritalardaki id'ler kayar), sonra
tileset PNG'sini o sirayla genislet ve `assets/tilesets/crocus_terrain.tsj`
icindeki `tilecount` / `imageheight` degerlerini guncelle.

**Yeni paperdoll parcasi:** katman PNG'leri elle cizilmez, tek iskeletten uretilir
(`tools/dunya/karakter/`); hucre 32x32, icinde 16x20'lik figur. Adimlar ve katman sirasi
(`shared/paperdoll.js` `LAYER_ORDER`; `back` eldivenden sonra, basliktan once) **bolum 43**'te.

> `npm run gen:assets` var olan dosyalarin **uzerine yazmaz**. Yani cizimlerin
> guvende. Yalnizca `npm run gen:assets:force` hepsini yeniden uretir.

---

## 9. Yeni sahne eklemek

1. Tiled'da yeni harita olustur (ayni tileset'i kullan), `assets/maps/` icine kaydet
2. `zones` katmanina `kind = player_start` bir nokta koy
3. `data/scenes.json` icine ekle:

```json
{ "id": "darkwood", "name": "Karaorman", "map": "assets/maps/darkwood.tmj",
  "default": false, "pvp": false, "dayLengthMin": 40, "ambient": "forest" }
```

4. **Sahneyi dunyaya bagla** — asagidaki bolum.

Her sahne **ayri simule edilir**; kendi entity listesi ve kendi AoI izgarasi olur.

---

## 10. Gecit (portal) acmak

Crocus Plains'te tek buyuk harita yoktur; her bolge ayri sahnedir. Sahneleri
birbirine **gecitler** baglar. Gecit bir entity degil, **haritanin bir
parcasidir** — Tiled'da `zones` katmanina obje koyarsin, kod degismez.

Bir gecis icin **iki tarafa da** obje koymak gerekir: gidilecek yerde bir
**varis noktasi** (`entry`), gelinen yerde bir **gecit** (`portal`).

### Gecit objesi — `kind = portal`

| Ozellik | Zorunlu | Ne ise yarar |
|---|---|---|
| `kind` | evet | `portal` |
| `to` | evet | hedef sahnenin id'si (`data/scenes.json`) |
| `toEntry` | hayir | hedefteki `entry` objesinin **adi**; bos ise `player_start` |
| `mode` | hayir | `walk` veya `use`. Bos ise: dikdortgen→`walk`, nokta→`use` |
| `label` | hayir | ekranda gorunecek yazi (`Demirhane`) |

- **`mode = use`** — nokta obje. Oyuncu yaklasip **E**'ye basar. Bina kapisi.
- **`mode = walk`** — **dikdortgen** obje. Uzerine basinca gecersin. Biyom
  kenari, sehir kapisi. Nokta obje ile `walk` kullanilamaz (sunucu acilirken
  hata verir).

### Varis noktasi — `kind = entry`

| Ozellik | Zorunlu | Ne ise yarar |
|---|---|---|
| `kind` | evet | `entry` |
| obje **adi** | evet | gecidin `toEntry` degeriyle eslesmeli |
| `facing` | hayir | varista bakilacak yon: `down` / `left` / `right` / `up` |

### Ornek: Meadowbrook ile bir bina arasinda gidis-donus

`meadowbrook.tmj` → `zones`:

```
nokta obje "smithy_door"     kind=portal  to=smithy  toEntry=from_town  mode=use  label=Demirhane
nokta obje "from_smithy"     kind=entry   facing=down
```

> Bu kucuk harita oyundaki Meadowbrook'un parcasidir. Degisiklik oyuna ancak
> `npm run gen:bolge:force` sonrasi gecer (bolum 49).

`smithy.tmj` → `zones`:

```
nokta obje "from_town"       kind=entry   facing=down
dikdortgen "exit"            kind=portal  to=meadowbrook  toEntry=from_smithy  mode=walk
```

Kaydet, sunucuyu yeniden baslat. Bu kadar.

### Sunucu acilista dogrular

Kirik gecit varsa sunucu **acilmaz** ve nesini bozdugunu soyler:

```
GECIT DOGRULAMA HATASI (1):
  - meadowbrook/smithy_door: "smithy" adli sahne data/scenes.json icinde yok
```

`to` ozelligi hic verilmemis kapilar hata degildir; "olu gecit" olarak
uyarilir ve oyunda etkilesime girilmez. Yeni bir bina cizip kapisini henuz
baglamadiysan bu normaldir.

---

## 11. Bina ici (indoor) sahne eklemek

> **ESKİ ÜRETEÇ — meadow-v2 haritalarında çalışmaz.** `npm run gen:indoor` ve
> `INDOOR_TABLE` anlatımı yalnızca eski kalıptaki haritalar içindir. Meadowbrook ve
> on iç mekan artık `uretec: "meadow-v2"` taşır; `gen-indoor-scenes` onlara
> `--force` ile bile yazmaz (çıkış 1). Yeni yol: iç mekanlar
> `npm run gen:ic-mekan` ile üretilir (tarif `tools/dunya/icMekanTarif.js`), sonra
> **Tiled'da elle düzenlenir**; Meadowbrook için `npm run gen:meadowbrook` + Tiled.
> Ayrıntı: **bölüm 42**. Aşağısı eski sistemin belgesi olarak duruyor.

Sehirdeki 5 bina (Kale, Demirci, Bakkal, Asevi, Han) girilebilir. Hepsi
`tools/gen-indoor-scenes.js` icindeki **tek bir tablodan** uretilir:

```js
// === INDOOR_TABLE ===
{
  door: 'smithy',            // disaridaki kapinin "building" ozelligi
  id: 'indoor_smithy',       // sahne id'si + harita dosya adi
  name: 'Demirci',
  w: 20, h: 14,              // tile
  floor: 'stone_floor', wall: 'wall_stone', rug: 'gravel',
  spawns: [
    { kind: 'station_forge', tx: 5, ty: 5 },
    { kind: 'npc_trainer',   tx: 9, ty: 7 },
  ],
}
```

Yeni bina: bu tabloya bir satir + disarida `building` ozellikli bir kapi
objesi. Sonra `npm run gen:indoor`. Arac kapiyi baglar, kapinin onune varis
noktasi koyar ve `data/scenes.json`'a satiri ekler.

Uretilen `.tmj` **Tiled ile acilip elle duzenlenebilir**; arac var olan
dosyanin ustune yazmaz (`--force` demedikce).

### Ic mekan isigi

`data/scenes.json` icindeki `indoorLight` gun dongusunu **yok sayar**:

```json
{ "id": "indoor_smithy", "name": "Demirci", "map": "assets/maps/indoor_smithy.tmj",
  "ambient": "indoor", "indoorLight": 0.82 }
```

Bu alan olmasa gece dukkanin ici zifiri karanlik olurdu — disarisi karariyor
diye tezgahtari goremezdin. Gun SAATI yine akar, sadece parlaklik sabittir.

### Karanlik ic mekan (magara)

Ayni kayda uc alan daha yazilir. Magaranin birinci kati:

```json
{ "id": "ic_magara_1", "mapIcon": "cave", "name": "Uğultulu Geçit",
  "map": "assets/maps/ic_magara_1.tmj",
  "ambient": "indoor", "indoorLight": 0.06,
  "karanlik": true, "tint": [6, 7, 12],
  "disari": { "sahne": "meadowbrook", "giris": "giris_ic_magara_1" } }
```

| Alan | Ne yapar |
|---|---|
| `karanlik` | `true`: icerisi **hep gece** sayilir. Isiksiz oyuncu gunduz de karanlik cezasi alir, mesale kaldirir; gece turleri (`nightOnly`) hep vardir, canlilar gece gucundedir. `indoorLight` ve `tint` ister. |
| `tint` | karartmanin rengi, `[kirmizi, yesil, mavi]`, 0-255 arasi tam sayilar. Gun dongusunun rengi yerine gecer: ogle de gece de ayni karanlik. |
| `disari` | bu yerin acik dunyadaki yeri: `sahne` acik bir dis sahnenin kimligi, `giris` o haritadaki varis noktasinin adi. Iceride bayilan oraya **en yakin durakta** uyanir. Kapinin otesindeki alt katlara da ayni `disari` yazilir. |

Haritadaki simge `mapIcon`dan gelir: kapinin gittigi sahnenin simgesi cizilir.
Uc alan sunucu acilirken denetlenir (`server/game/icMekan.js`); yanlissa sunucu acilmaz ve neyi nasil
yazacagini soyler. Test: `tests/ic-karanlik.test.mjs`. Magaranin haritalari: bolum 52.

### Dikkat: spawn'in IKI kaynagi var

Bir NPC'yi/istasyonu ic mekana tasirken **iki yere** de bakmak gerekir:

1. `assets/maps/meadowbrook.tmj` → `spawns` katmani (arac bunu temizler)
2. `server/game/spawns.js` → `EXTRA_SPAWNS` (**kodda, arac silemez**)

Ikincisini unutursan ayni istasyondan iki tane olur: biri iceride, biri
disarida. `npm run gen:indoor` bu durumu fark ederse uyarir.

> Bu kucuk harita oyundaki Meadowbrook'un parcasidir. Degisiklik oyuna ancak
> `npm run gen:bolge:force` sonrasi gecer (bolum 49).

---

## 12. Yeni biyom eklemek

Dis dunya tek harita degil: Meadowbrook'un kenarlarindan komsu biyomlara
cikilir. Hepsi `tools/gen-biomes.js` icindeki tek tablodan uretilir:

```js
// === BIOME_TABLE ===
{
  id: 'stonepass', name: 'Dag Gecidi',
  side: 'north',              // Meadowbrook'a GORE yonu
  w: 96, h: 96, seed: 771103,
  ground: {
    base: 'gravel',
    patch: [{ tile: 'dirt', scale: 10, above: 0.58, salt: 3 }],
  },
  rock: true,                 // kaya kumeleri + kar ortusu
  scatter: [
    { kind: () => 'ore_stone', step: 5, chance: 0.7,
      clump: { scale: 10, below: 0.28, salt: 11 } },
  ],
}
```

`npm run gen:biomes` (eski üreteç; meadow-v2 Meadowbrook'a yazmaz, bkz. bölüm 42) haritayi uretir, Meadowbrook'un o kenarindaki duvari
gecit yerinde acar ve karsilikli `walk` gecitlerini kurar.

### Gurultu neden var

`ground.patch` ve `scatter[].clump` **deger gurultusu** kullanir. Tile'i
tek tek rastgele secmek tuz-biber gurultusu uretir; goz hicbir sekil goremez.
Gurultu ile tile'lar KUME halinde degisir - cim lekesi, kar ortusu, koru ve
aciklik olusur.

`clump` ayrica ormanin GECILEBILIR olmasini saglar: duz bir `chance`
degeriyle ilk denemede 96x96'lik haritaya 595 agac dusmustu, harita gecilmez
bir duvardi. Gurultuyle carpinca koru ve aciklik ayrisir.

**Ipucu:** zemin lekesi ile agac kumesi AYNI `scale`+`salt` degerini
paylasirsa acik renkli aciklik gercekten agacsiz olur. Farkli gurultu
kullanirsan "aciklik" gibi gorunen yerde agac biter, goz tutarsizligi yakalar.

### Biyomun ekonomik kimligi (BLOK D)

Her biyom bir hammaddede yogunlasmali:

| Biyom | Baskin kaynak | Kimin isi |
|---|---|---|
| Karanlik Orman | kereste | oduncu |
| Dag Gecidi | cevher | madenci |
| Sisli Bataklik | ot, mantar | simyaci / asci |

"Tier'i yuksek madenci yoksa ust tier metal yok" kurali ancak hammadde bir
yerde toplanirsa isler. Her biyomda her sey bulunursa kimse kimseye muhtac
olmaz ve oyuncu ekonomisi olusmaz.

### Harita onizlemesi

Bir biyomu uretince Tiled ile acmadan once tile basina 1 px'lik bir
onizleme almak isabet oraninin hizli yolu: zemin lekeleri kumelenmis mi,
agaclar aciklikitan tasmis mi, gecit dogru kenarda mi hemen gorunur.

---

## 13. Ulasim duragi eklemek

Tramvay iptal; yerine tek tip istasyon var (BLOK B). **Her istasyon ayni
zamanda bir duraktir** - ayri bir durak listesi yoktur.

Haritaya (veya `server/game/spawns.js` -> `EXTRA_SPAWNS`) bir spawn koy:

```js
{ kind: 'station_coach', tx: 68, ty: 62, label: 'Kasaba Meydani' }
```

`label` menude gorunen duragin adidir. Tiled'da spawn objesine `label`
ozelligi eklemek de ayni isi yapar.

### Hat secimi veri degil, KONUM isidir

| Hedef durak nerede | Hangi hat | Ucret |
|---|---|---|
| ayni sahnede | `city` — at arabasi | ucuz |
| baska sahnede | `road` — karavan | orta |

Yani "bu durak hangi hatta?" diye isaretlemek gerekmez. Yeni bir sehir
haritasi ekleyip icine bir durak koydugun an, var olan butun duraklardan
oraya karavan seferi acilir. Bugun bes durak da Meadowbrook'ta: at arabasi
calisir, karavan hatti bostur.

### Ucretler

`data/travel.json`:

```json
{ "prices": { "city": 3, "road": 15 } }
```

Hat resimleri de burada (`lines.city.image`). **Istasyonlar dunyada AYNI
gorunur**; oyuncu menude hangi hatti sectiyse o hattin resmi cikar - tasarim
karari boyle.

### Yerlestirirken dikkat

**Durak ayni zamanda uyanma yeridir:** yakininda bayilan oyuncu duragin 1 karo guneyinde kendine
gelir. O karo bos olmali, saldirgan canavar yakinda dogmamali.

Duragi gecit koridorunun **YANINA** koy, icine degil. Carpisma kutusu 26x12;
gecit acikliginin ortasina gelirse oyuncu gecide giderken yandan siyrilmak
zorunda kalir. (Ilk denemede tam bunu yaptim, biyom testi yakaladi.)

### Bos hat

Bir sahnede tek durak varsa o sahnenin sehir ici hatti bostur. Sunucu
acilista uyarir:

```
[ulasim] sehir ici hatti bos olan sahneler: darkwood, stonepass, mirefen (tek durak var)
[ulasim] 7 durak, 4 sahne
```

---

## 14. Para (akce)

Akce bir **sayactir**, cantada duran bir esya DEGIL: stack'i yok, yer
kaplamaz, agirligi yok. ESO'daki altin gibi dusun.

- Baslangic: `config/server.config.json` -> `world.startingCoins`
- Girisi: NPC'ye satmak (`npc.shop.buys`), mob loot'u
- Cikisi: NPC'den almak, yolculuk ucreti

Bir mob'a akce dusurmek icin loot tablosuna ekle:

```json
{ "item": "coin", "min": 2, "max": 6, "chance": 0.55 }
```

Yerde ya da leste bir esya gibi gorunur ama alinca **cuzdana** gider, cantaya
degil: canta doluyken de alinir.
Isaret `data/items.json` -> `category: "currency"`.

**NPC alis fiyati** `value` * 0.6'dir (`server/game/shop.js` -> `NPC_BUY_RATE`).
Amac oyuncu pazarinin TABANINI kurmak, tavanini degil: idare sadece temel
mallari alir, ustu oyuncular arasinda.

---


## 15. Etkiler: buff, debuff ve aclik (BLOK C)

Yemek buff'i, icki, aclik cezasi — hepsi ayni sistemden gecer ve hepsi
`data/effects.json` icindedir. Yeni bir etki eklemek **kod isi degildir**.

```json
{
  "id": "well_rested", "name": "Dinlenmis", "kind": "buff",
  "durationMs": 600000,
  "stats": { "staminaMax": 15, "gatherSpeed": 5 },
  "note": "Iyi bir uyku cektin"
}
```

| Alan | Ne ise yarar |
|---|---|
| `kind` | `buff` \| `debuff` — karakter penceresinde rengi degisir |
| `durationMs` | varsayilan sure; item kendi suresini verirse o kazanir |
| `stats` | `shared/stats.js` → `EQUIP_STAT_KEYS` icindeki alanlar |
| `upgradesTo` | etki zaten aktifken tekrar gelirse **buna** yukselir |
| `note` | pencerede gorunen kisa aciklama |

Bir yiyecege baglamak icin `data/items.json`:

```json
"buff": { "id": "well_rested", "durationMs": 300000 }
```

### Alkolun iki yuzu

`upgradesTo` tam olarak bunun icin var: bira `tipsy` (cakirkeyif — zirh +3,
uretim kalitesi −8) verir; ustune bir tane daha icersen `drunk`'a yukselir
(zirh +5 ama hiz, toplama ve kalite duser). Ayni desen "ikinci kahve", "ust
uste iksir" gibi her sey icin kullanilabilir.

### Aclik esikleri

```json
"hungerTiers": [
  { "below": 60, "effect": "hungry" },
  { "below": 30, "effect": "very_hungry" },
  { "below": 10, "effect": "starving" }
]
```

Aclik degeri esigin **altina** inince o etki kendiliginden yapisir, karni
doyunca kendiliginden kalkar. Denge ayari icin kod degil bu dosya duzenlenir.
Sunucu acilista dogrular: tanimsiz bir etki ya da yanlis yazilmis bir stat
adi varsa **acilista** soyler, oyunda sessizce kaybolmaz.

### Yeni bir stat eklemek

`shared/stats.js` → `EQUIP_STAT_KEYS` listesine anahtari, `STAT_LABELS`
icine Turkce adini ekle. Bundan sonra hem `items.json` → `stats`, hem
`effects.json` → `stats` o anahtari kullanabilir; toplama ve pencerede
gosterim kendiliginden calisir.

---

## 16. Sirt cantasi: envanteri buyutmek (BLOK C)

Envanterin tabani `INVENTORY_SLOTS` (30). Sirt slotuna (`equip: "back"`) bir
esya kusanildiginda `stats.carrySlots` kadar EK SLOT acilir:

```json
{ "id": "backpack_leather", "name": "Deri Sirt Cantasi", "icon": 52,
  "equip": "back", "stats": { "carrySlots": 12 } }
```

- Slot dizisi her zaman `MAX_INVENTORY_SLOTS` uzunlugundadir; canta yoksa
  fazlasi **kilitlidir** (istemcide soluk cizilir, sunucu oraya esya koymaz).
- Canta cikarilirken acilan slotlarda esya varsa **cikarilamaz** — "once
  bosalt" denir. Boylece esya erisilemez bir yerde kalmaz.
- Kucuk cantaya gecerken de ayni kural: sigmayacaksa takas engellenir.
- Tavan `MAX_EXTRA_SLOTS` (24). Daha buyugunu isteyen once bu sabiti buyutur.

Cizim: `paperdoll` alanindaki ad karakterin sirtindaki katmandir (`back_pouch_small`,
`back_backpack_leather`); katman sirasinda `back` eldivenden sonra, basliktan once gelir.
Yeni sirt esyasi icin bolum 43. Alan `null` ise cizim yoktur, kod bunu sorunsuz gecer.

---

## 17. Yeni bir dukkan / bina eklemek (BLOK D1)

> **ESKİ ÜRETEÇ — meadow-v2 haritalarında çalışmaz.** Aşağıdaki `INDOOR_TABLE` /
> `npm run gen:indoor` akışı eski kalıp içindir; Meadowbrook'ta ve mevcut iç
> mekanlarda reddedilir. Yeni bina için: `npm run gen:ic-mekan` (iç mekan) ve
> Tiled'da `nesneler` katmanına bina karosu + `door_*` / `from_indoor_*` noktaları
> (bölüm 42, "Kapılar"). Aşağısı eski sistemin belgesi olarak duruyor.

Artik bina eklemek icin haritayi elle cizmek gerekmiyor. `tools/gen-indoor-scenes.js`
icindeki `INDOOR_TABLE`'a bir satir yeter:

```js
{
  door: 'butcher', id: 'indoor_butcher', name: 'Kasap',
  w: 18, h: 14, floor: 'stone_floor', wall: 'wall_stone', rug: 'gravel',
  outside: { x: 78, y: 78, w: 7, h: 6 },     // <-- YENI: disaridaki cephe
  spawns: [{ kind: 'npc_butcher', tx: 9, ty: 5 }],
},
```

`npm run gen:indoor` calistirinca arac:

1. Kapi haritada YOKSA ve `outside` verilmisse **cepheyi cizer** (cati overlay
   katmanina, duvar decor + collision katmanina), kapiyi acar.
2. Binanin oturdugu yerdeki agac/cali/mob spawn'larini kaldirir ve soyler.
3. **Kapinin onunde 3x3'luk bir alan acar** — cit ya da kaya kapiyi kapatirsa
   disari cikan oyuncu yana savrulur, o yuzden burasi hep bos tutulur.
4. Ic mekan haritasini uretir, `data/scenes.json`'a satiri ekler.
5. Ic mekan zaten varsa **ustune yazmaz**, sadece tabloya sonradan eklenmis
   NPC/istasyon varsa onu iceri koyar. (Sanatci/tasarimci isi guvende.)

`outside` vermezsen arac kapiyi haritada arar; bulamazsa o binayi atlar.

### Dukkanci NPC eklemek

`data/npcs.json` icine `shop` alani olan bir NPC koy, sonra yukaridaki tabloya
onun `kind`'ini spawn olarak yaz:

```json
"shop": {
  "buys": ["meat_raw", "leather", "wool"],
  "sells": [{ "item": "meat_raw", "price": 14 }]
}
```

**KURAL (BLOK D):** idare **sadece tier 1** alir ve satar. Ust tier tamamen
oyuncu ekonomisine birakilir. `tests/shops.test.mjs` bunu ve sunlari denetler:
her toplama isi icin gereken aletin satin alinabildigini, ayni mali kasabada iki
dukkanin birden satmadigini ve **idareden alip idareye satarak para
basilamadigini**.

`shop` alanlari:

| Alan | Anlami |
|---|---|
| `sells` | sattigi mal ve fiyati |
| `buys` | aldigi mallar; "Alınıyor" sekmesi bu listeyi gosterir |
| `buysAnyTier` | `true`: listesinde olmayani da, ust kademeyi de alir (akce haric). `buys` hic yazilmazsa "Alınıyor" sekmesi o an cantada ne varsa onu gosterir (gezgin tuccar) |
| `gezici` | `true`: kasabanin disinda yasar. **Oyunda etkisi yok**, sunucu da istemci de okumaz; yalniz testin iki kuralindan muaf tutar: "ayni mali iki dukkan satmaz" ve "her dukkanci bir binanin icindedir" |

**Kasabanin disindaki alti insan** (`gezici`): Oduncu Halil, Madenci Rasim, Çoban Elif,
Avcı Kadir, Değirmenci Hatice, Gezgin Tüccar Mirza. Uzaktaki oyuncu topladigini kasabaya
donmeden satsin diye kendi islerinin malini alip satarlar. Kurallari:

- Kasabada da satilan malin fiyati kasabadakiyle **ayni** (test 24). Kasabada fiyat degisirse burada da degistir.
- T1 kurali ve para basma testi onlari da baglar.
- Selamdan sonraki ipucu (`tip` dugumu) haritadaki **gercektir**: madenin, kurdun ya da duragin yeri degisirse
  cumle de degisir.
- Yeni gezici insan: `data/npcs.json` + `tools/dunya/spawnSeti.js` listesinin sonu + `npm run gen:spawn:force` (bolum 42).

---

## 18. Kalite: ayni tarif, farkli isçilik (BLOK D)

Kalite item **tanimininin** degil, item **orneginin** ozelligidir: cantadaki
her yigin kendi kalitesini tasir (`meta.q`). Bu yuzden "Usta isi Bakir Balta"
ile "Kaba Bakir Balta" ayni yiginda BIRLESMEZ.

Kademeler `data/quality.json` icinde:

```json
{ "id": "fine", "name": "Iyi", "stat": 1.15, "value": 1.45,
  "color": "#6fd36f", "weight": 12, "gain": 3.0, "max": 45 }
```

| Alan | Etkisi |
|---|---|
| `stat` | kusanilan esyanin statlarini ve aletin dayanikliligini carpar |
| `value` | fiyati carpar (NPC alisi, onarim ucreti) |
| `weight` / `gain` / `min` / `max` | dusme sansi: `weight + gain * ustalik`, sinirlarla kirpilir |

**Ustalik** = (ugras seviyesi − tarifin gerektirdigi seviye) + kalite bonusu/10.
Yani ayni tarifi seviyen yukseldikce daha iyi cikarirsin; `craftQuality`
statini veren esya/buff da bunu iter.

**Kimin kalitesi olur:** kusanilabilir (`equip`) ve tuketilebilir
(`food` / `use` / `buff`) itemler. Hammadde, tohum ve akce kalitesizdir -
yoksa envanter yuzlerce ayri yigina bolunurdu. Kural
`shared/quality.js` → `hasQuality()`.

Tuketilebilirde kalite ETKIYI buyutur: usta isi guvec daha cok doyurur,
buff'i daha uzun surer. Malzeme olarak harcanirken **once en kotusu** gider.

---

## 19. Para cikislari (BLOK D)

Girisi olup cikisi olmayan ekonomi siser. Cikislar ve ayar yerleri:

| Cikis | Nerede ayarlanir |
|---|---|
| Yolculuk ucreti | `data/travel.json` |
| NPC'den alisveris | `data/npcs.json` → `shop.sells[].price` |
| **Craft istasyonu ucreti** | `data/stations.json` → `fee` |
| **Onarim** | `data/economy.json` → `repair.rate` |
| **Bayilma cezasi** | `data/economy.json` → `faint` |
| Arazi bedeli / kira | BLOK E ile gelecek |

- **Istasyon ucreti** tarif *baslarken* alinir, iptal edersen geri verilir
  (malzemeyle ayni kural). Elde yapilan tarifler her zaman bedavadir - parasi
  olmayan oyuncu kilitlenmesin diye.
- **Onarim** demircide yapilir: `data/npcs.json` icinde bir diyalog secenegine
  `"action": "repair_quote"` yaz, gerisi otomatik. Once fiyat teklifi cikar,
  oyuncu onaylarsa ucret alinir. Kaliteli aletin onarimi daha pahalidir.
- **Bayilma** cuzdandan yuzde alir (tavanla sinirli) ve elindeki aleti yipratir.
  Esya DUSMEZ - sandbox oyununda envanter kaybi cok sert.
  Oyuncu en yakin **durakta**, kasabanin yakininda **meydanda** uyanir (kus ucusu); ic mekanda
  bayilan meydanda uyanir (`server/game/uyanma.js`, test `tests/uyanma.test.mjs`).
- **Donus Tomari** (`"use": { "recall": true }`) her yerden kasaba meydanina goturur. Meydan,
  varsayilan sahnenin baslangic noktasidir.

Her hareket `transactions` tablosuna yazilir (`station_fee`, `repair`,
`faint`, `npc_buy`, `npc_sell`, `travel`): enflasyon takibi buradan yapilir.

---

## 20. Arazi: parsel ekleme ve tasima (BLOK E1)

Satilik 44 parsel Meadowbrook'un icindedir (20x9 karo; bolum 49, "Satılık
parseller"). Eski arazi bolgesi **Cayir Arazileri** (`homestead`) kapalidir;
asagidaki ornek ondandir. Kurallar her haritada aynidir, yalniz Meadowbrook'un
parselleri Tiled'da degil `tools/bolge/tarif.js` icinde duzenlenir.

### Parselin yeri kodda degil haritada

Her arazi, Tiled haritasindaki **`plots` obje katmaninda bir dikdortgendir**.
Sunucu onlari acilista okur; kodda tek bir arazi koordinati yoktur.

```
assets/maps/homestead.tmj
└─ plots (obje katmani)
   ├─ homestead_A01   dikdortgen, 320x320 px (20x20 tile)
   ├─ homestead_A02
   └─ ...
```

**Yeni parsel:** Tiled'da `plots` katmanina bir dikdortgen ciz, adini ver.
**Parseli tasimak:** dikdortgeni surukle. Sunucu bir sonraki acilista yeni
yeri okur.
**Parseli silmek:** objeyi sil. Sahibi varsa kaydi durur, sunucu uyarir; objeyi
geri koyunca yerine oturur.

### Sahiplik ADA baglidir, koordinata degil

Veritabani `(scene_id, plot_key) → owner_id` tutar; `plot_key` objenin adidir.
`tile_x/tile_y/width/height` sadece haritadan okunan onbellektir.

> Gercek haritayi cizerken parselleri istedigin gibi tasi, buyut, bastan diz —
> **obje adini degistirme.** Adi degisen parsel sahibini kaybeder.

### Acilista dogrulanan kurallar

Sunucu acilirken parselleri denetler; bozuksa **acilmaz**:

| Kural | Neden |
|---|---|
| Hepsi esit olcude | BLOK E: "tum araziler esit buyuklukte olmali" |
| Adlar benzersiz | sahiplik ada bagli, cakisma felaket |
| Ust uste binmiyor | iki kisi ayni topragi alamaz |
| Harita disina tasmiyor | erisilemeyen arazi satilmasin |

Beklenen olcu `data/plots.json` → `layout.expectedTiles` icinde (bolgeye ozel olcu: `layout.sahneler`); tutmuyorsa
hata degil **uyari** verir (bilerek buyutmus olabilirsin).

### Bedel ve sartlar

Hepsi `data/plots.json` icindedir, kodda sayi yoktur:

| Alan | Ne yapar |
|---|---|
| `price` | satin alirken bir kez odenen bedel; haftalik aidat ayridir (bolum 30) |
| `maxPerCharacter` | oyuncu basina arazi siniri |
| `requires.anySkillLevel` | **herhangi bir** ugrasin ulasmasi gereken seviye |
| `requires.playtimeMin` | gercek oynama suresi (dakika) |
| `office.npc` | tapu masasini acan NPC |
| `office.listLimit` | menude bir seferde gosterilen bos parsel sayisi |

`anySkillLevel` bilerek "karakter seviyesi" degil: global level yok, o yuzden
**en yuksek ugras** seviyesine bakilir. Oduncu de asci da savasci da ayni
kapidan gecer.

### Tapu masasi

Arazi **sehir merkezinden** alinir. Masayi acan NPC'nin diyaloguna bir secenek
ekle, gerisi otomatik:

```json
{ "text": "Bos arazilere bakayim.", "action": "land_office" }
```

Sunucu bos parselleri, bedeli ve sartlari kendisi listeler. Istemci hicbir
sey hesaplamaz; "su parseli istiyorum" der, kalanini sunucu dogrular
(memura yakinlik, sart, bedel, parselin hala bos olmasi).

### Yeni bir arazi bolgesi acmak

1. Bolge haritasini ciz (ya da `tools/gen-plots.js` icindeki `PLOT_LAYOUT`
   blogunu duzenleyip yenisini uret).
2. `data/scenes.json`'a sahne satirini ekle.
3. Sehir haritasiyla karsilikli birer gecit objesi koy (bkz. bolum 10).
4. Haritaya `plots` obje katmani ve dikdortgenleri koy.
5. Bolgeye bir `station_coach` spawn'i koy — sehre ucuz gidis-gelis olsun.

Tapu masasi butun sahnelerdeki parselleri kendiliginden listeler; kod
degistirmen gerekmez.

---

## 21. Arazi ici sandbox: yapi eklemek (BLOK E2)

Oyuncu kendi arazisine **cit, kapi, sandik, uretim istasyonu ve dekor** kurar.
Yeni bir yapi eklemek kod isi degil: `data/buildables.json` icine bir satir.

```json
{
  "id": "fence_stone",
  "name": "Tas Duvar",
  "kind": "barrier",
  "category": "sinir",
  "sprite": "resources/fence_stone.png",
  "tiles": { "w": 1, "h": 1 },
  "collision": { "w": 16, "h": 10 },
  "cost": [{ "item": "stone", "qty": 4 }],
  "skill": "construction",
  "reqLevel": 3,
  "xp": 6
}
```

| `kind` | Ne yapar |
|---|---|
| `barrier` | Her zaman kati. Cit, duvar. |
| `gate` | Kilitlenebilir. `spriteOpen` ve `collision` ZORUNLU. |
| `storage` | Sandik. `slots` kadar esya yigini alir. |
| `station` | `station` alaniyla `data/stations.json`'a baglanir. `"fee": 0` ZORUNLU. |
| `decor` | Sus. `light` verirsen geceyi aydinlatir. |
| `floor` | Zemin. Yapi degildir; asagida "Arazinin zemini". |

Sprite olcusu **PNG'den okunur**, tanimda yazmaz. `tiles` ise yapinin
**tile izgarasinda** kapladigi alandir; yerlestirme buna gore hizalanir.

### Arazinin zemini

Arazi alininca **ici duz topraktir**; satilikken haritanin cimi gorunur. Cimi
isteyen `B` > **Zemin** basligindan secip fareyi basili tutarak doser, vazgecince
ayni yerden topraga cevirir. Zemin **bedavadir**, `maxPerPlot`'a sayilmaz, ustune
yapi ve tarla kurulur. Oyuncu arazisinin icindeyse her karesine uzanir. Arazi el
degistirince yeni sahip yine duz topraktan baslar. Kiralik odalarda zemin yoktur.

- **Yeni zemin turu:** `data/buildables.json`'a `"kind": "floor"` satiri; `"zemin"`
  kayitta o karenin **tek harfidir**, baska zeminle ayni olamaz ve yayindan sonra
  degistirilmez. Istemci bugun yalniz toprak (`.`) cizer, oteki her harfte haritanin
  cimini acikta birakir: yeni bir gorunus icin `client/js/render/parselZemin.js`
  `parselDose` de o harfi cizmelidir.
- **Kayit:** `plots.zemin`, satir satir en x boy harf; bos = hepsi toprak. Parselin
  olcusu degisirse eski metin kullanilmaz, arazi topraga doner.
- **Cizim:** `tools/dunya/parselZemin.js` (4 toprak karosu, cim kenarlari), tabloda
  `plot_dirt`, `plot_dirt_edge` (adlari `data/plots.json` `gorsel`de) ve menudeki
  `floor_grass`, `floor_dirt` (`data/buildables.json`). Arazi basina bir tuval saklanir, yalniz o arazi
  degisince yeniden dosenir.
- **Arazinin icinde sus olmaz:** cicek, ot, agac, spawn. `tests/parsel-zemin.test.mjs`
  44 parselde denetler.

### Yeni yapinin cizimi

Iki yol var:

- **Oyunun tarzinda cizim:** `tools/dunya/yapi.js`'e bir fonksiyon, `tools/dunya/kaynakSeti.js`
  `TABLO`'suna bir satir, sonra `npm run gen:kaynak`. PNG'yi ve gece maskesini o yazar; yer
  tutucu uretec dosyayi bir daha ezmez. Kurallar ve olculer **bolum 45**'te.
- **Elle PNG:** `assets/sprites/resources/` altina kendi cizimini koymak da olur; kod degismez.
  Tabloda olmayan dosyaya `gen:kaynak` dokunmaz.

`spriteRuined` (yikik hal) saglam halle AYNI olcude olmali (bolum 30); kapida `spriteOpen` da.

### Kilit kurali (guvenligin tamami buna dayanir)

> **Kapali kapi HERKESI durdurur — sahibini de.** Sahibi `E` ile acar.

Bu bilerek boyle. Carpisma hem istemcide (tahmin) hem sunucuda hesaplaniyor;
"sahibi gecebilir" deseydik kural kisiye gore degisirdi ve iki taraf bir yerde
ayrisirsa oyuncu gorunmez bir duvara carpip lastik bantlanirdi. Tek gercek
var: **kapi acik mi?** Kural `shared/collision.js` icinde, tek yerde.

### Kim ne yapabilir

| | Sahibi | Yabanci |
|---|---|---|
| Yapi kurmak | ✓ kendi parseline | ✗ `not_owner` |
| Yapi sokmek | ✓ kendi yapisini | ✗ **"girilebilir ama YIKILAMAZ"** |
| Kapiyi ac/kilitle | ✓ | ✗ `locked` |
| Sandigi acmak | ✓ menzilden | sadece **parselin ICINDE dururken** |
| Sandiga esya koymak | ✓ | ✓ (hediye de birakir, cop de) |
| Sandiktan esya almak | ✓ | ✓ **yagma** |

Yabancinin sandiga uzanmak icin parselin icinde durmasi sart: yoksa citin
disindan uzanip komsunun sandigini bosaltmak mumkun olurdu ve kapi hicbir
sey ifade etmezdi.

Yabanci sandiga esya **koyabilir** de. Acik biraktigin sandiga birinin cop
doldurmasi da, hediye birakmasi da mumkun - ikisi de oyuncunun secimi. Sinir
sandigin slot sayisi: doldurabilir ama sonsuza kadar degil.

### Arazine kurdugun istasyon bedava

Sehirdeki ORTAK tezgahi kullanmak ucretlidir (`data/stations.json` → `fee`).
Arazine kurdugun ayni tezgah bedavadir — yapinin tanimindaki `"fee": 0`
bunu saglar; sunucu acilista bunu **zorunlu tutar**, unutamazsin.

### Ayarlar

| Alan | Ne yapar |
|---|---|
| `maxPerPlot` | bir parsele kac yapi sigar (150; 20x9 parselin cevresi 54 cit) |
| `maxLightsPerPlot` | bunlarin en cok kaci isik verebilir (60). Her isik ayri cizilir: bastan sona mesale dikilmis arazi yanindaki herkesi yavaslatir |
| `refundRatio` | sokunce malzemenin ne kadari geri gelir (1.0 = hepsi) |

### Kalicilik

Yapilar `plot_objects` tablosunda durur, sunucu acilinca geri dogar. Kapinin
kilidi ve sandigin icerigi de o satirin `state` alanindadir. Bir yapiyi
`data/buildables.json`'dan silersen kayitli ornekleri sessizce atlanir
(sunucu kac tane atladigini soyler) — tanimi geri koyarsan yerine oturur.

---

## 22. Pazar standi eklemek (BLOK E3)

Standlar dunyada **hazir ve bos** durur; oyuncu kiralar, tezgahina mal dizer.
Standin **yeri haritada**, kiracisi veritabaninda.

### Stant eklemek = Tiled'da bir obje

```
assets/maps/meadowbrook.tmj
└─ stalls (obje katmani)
   ├─ pazar_01   nokta, facing = "down"
   ├─ pazar_02   nokta, facing = "down"
   └─ ...
```

> Bu kucuk harita oyundaki Meadowbrook'un parcasidir. Degisiklik oyuna ancak
> `npm run gen:bolge:force` sonrasi gecer (bolum 49).

Tiled'i ac, `stalls` katmanini sec, **nokta obje** koy:

| Alan | Deger |
|---|---|
| `name` | benzersiz stant adi (`pazar_07`) — **kiracilik buna bagli** |
| `facing` | `down` / `up` / `left` / `right` — tezgahin onu nereye baksin |

Kac tane istersen, nereye istersen, hangi yone istersen. Kod degismez.
Standi tasimak kiraciyi degistirmez; **adini degistirmek** kiraciligi koparir.

Ilk standlar tohumlandi. **Meadowbrook'ta tezgahlar (`pazar_01..04`) Tiled'da `stalls` katmanindadir; elle tasi/ekle (bölüm 42).**
`npm run gen:market` eski üreteçtir, meadow-v2 haritaya yazmaz (`tools/gen-market.js` → `=== MARKET_STALLS ===` blogu yalnız eski haritalar için).

### Dort hal, tek mekanik

Sunucu her tick "kiraci tezgahin basinda mi?" diye bakar. Cevap her seyi belirler:

| Hal | Ne zaman | Ne olur |
|---|---|---|
| `free` | kiraci yok | herkes kiralayabilir |
| `own` | kiraci sensin | mal koy, geri al, standi birak |
| `buy` | baskasinin, **satici basinda** | satin alinabilir |
| `loot` | baskasinin, **satici yok** | tezgahtaki mal **calinabilir** |

Yani BLOK E'nin "satis icin basinda durmak zorunludur" kurali ile
"esyani toplamadan cikarsan calinabilir" kurali **ayni gercegin iki yuzu**.
Ayri bir hirsizlik sistemi yok.

Kira suresi dolunca stant bosalir — **mallar tezgahta kalir** ve korumasiz
hale gelir. Toplamayan kaybeder.

### Ayarlar

| Alan | Ne yapar |
|---|---|
| `rent` | kiralamanin tek seferlik bedeli (para cikisi) |
| `leaseMin` | kira suresi (dakika) |
| `maxListings` | stant basina kac farkli mal (BLOK E: ~10) |
| `maxUnitPrice` | birim fiyat tavani |

### Para nereye akiyor

Satis **oyuncudan oyuncuya**: alicinin cuzdanindan cikar, saticinin
cuzdanina girer. Idare (NPC) araya girmez — NPC dukkanlari hala sadece
T1 alip satar, ustu oyuncu pazarindadir (BLOK D). Kira ise bir **para
cikisidir**: `transactions` tablosunda `stall_rent`, satis `market`,
hirsizlik `stall_theft` olarak gorunur.

---

## 23. Kiralik bina eklemek (BLOK E4)

Kiralik binanin **dis cephesi ve ic mekani hazir** durur; oyuncu kapisinin
yanindaki tabeladan kiralar, icini kendi kurar.

### Uc parca

```
assets/maps/meadowbrook.tmj
├─ zones     (obje katmani)  door_rent_west   -> ic mekana acilan KAPI
└─ buildings (obje katmani)  kiralik_bati     -> KIRALIK TABELASI

assets/maps/indoor_rent_west.tmj
└─ plots     (obje katmani)  indoor_rent_west_floor  kind="building"
                                                     -> IC MEKAN SANDBOXI
```

> `meadowbrook.tmj` oyundaki Meadowbrook'un parcasidir. Degisiklik oyuna ancak
> `npm run gen:bolge:force` sonrasi gecer (bolum 49).

**Tabela objesi** (`buildings` katmani, nokta):

| Alan | Deger |
|---|---|
| `name` | benzersiz bina adi (`kiralik_bati`) — **kiracilik buna bagli** |
| `indoor` | kapinin actigi ic mekan sahnesinin id'si |
| `tier` | `merkez` / `cevre` — fiyat kademesi (`data/buildings.json`) |
| `plot` | ic mekandaki parselin adi |
| `label` | tabelada gorunen ad |

Kiralik binalar (`kiralik_bati/dogu/guney`) Meadowbrook'ta hazir; tabelalari Tiled'da `buildings` katmanindadir (bölüm 42).
Eski üreteçler (`npm run gen:indoor && npm run gen:rentals`) meadow-v2 haritalara yazmaz; iç mekan için `npm run gen:ic-mekan` (var olan dosyaya `--force` ister):
```bash
npm run gen:ic-mekan
```

### Ic mekan neden "parsel"?

BLOK E2'de arazi ici sandbox'i yazdik: cit/sandik/tezgah kurma, sinir
kontrolu, sahiplik, doluluk siniri — hepsi **parsel** uzerinden calisiyor.
Kiralik binanin ici de bir sandbox. Ayni isi ikinci kez yazmak yerine her ic
mekana bir parsel dikdortgeni koyduk. Tek fark: bu parsel **satilmaz**
(`kind="building"`), sahibi **binanin kiracisidir**. Kira degisince parselin
sahibi de degisir — E2'nin insa sistemi tek satir degismeden calisir.

> Parselin `kind`'ini `building` yapmayi unutursan **tapu masasinda satilik
> gorunur.** Sunucu bunu acilista yakalar ve acilmaz.

Parsel **cikis paspasini kapatmamali** — yoksa kiraci kapinin onune cit dizip
kendini disari kilitleyebilir.

### Kim ne yapabilir

| | Kiraci | Yabanci |
|---|---|---|
| Kapidan girmek | ✓ | ✓ **kiralik bina bir dukkandir, musteri girer** |
| Icine yapi kurmak | ✓ | ✗ `not_owner` |
| Icerideki yapiyi sokmek | ✓ | ✗ `not_owner` |
| Kirayi odemek / binayi birakmak | ✓ | ✗ |

### Kira

| Alan | Ne yapar |
|---|---|
| `tiers.<ad>.rent` | bir donemin bedeli — **merkez pahali, cevre ucuz** (BLOK E) |
| `periodMin` | bir donem kac dakika (336 dk ≈ oyun icinde bir hafta) |
| `graceMin` | kira bitince taninan ek sure |
| `maxPerCharacter` | oyuncu basina kac bina |

Sunucu acilista kademelerin **hepsi ayni fiyattaysa uyarir**: "merkez pahali,
cevre ucuz" kurali yazilmis ama uygulanmamis demektir.

### Kira bitince

Bina **yeniden kiraya cikar**; ic mekandaki yapilar **yerinde kalir ve yeni
kiraciya gecer**.

> BLOK E "esyalar postaya/emanete gider" diyor. Posta sistemi (BLOK I) henuz
> yok; o gelince burasi "esyalari postala" olarak degisecek. Simdilik kirasini
> odemeyen icerideki seyi kaybeder — `data/buildings.json` icindeki
> `_devredenEsya` notu bunu hatirlatiyor.

---

## 24. Gece karanliginin cezasi (BLOK F)

> "Oyuncu gece disarida gorus ve stat cezasi alir (isik kaynagi zorunlu)."

Stat cezasi `data/effects.json` icindedir — kodda degil:

```json
"nightPenalty": { "belowLight": 0.4, "effect": "in_the_dark" }
```

| Alan | Ne yapar |
|---|---|
| `belowLight` | Sahnenin isigi bu degerin altina inince ceza baslar |
| `effect` | Uygulanacak etki (ayni dosyanin `effects` listesinden) |

Ceza **aclik cezasiyla ayni yoldan** gecer: karakter penceresindeki "aktif
etkiler" listesinde gorunur, oyuncu neden yavasladigini tek bakista anlar.

### Ceza ne zaman kalkar

1. **Ic mekanda** — `scenes.json/indoorLight` sabit isik verir, esigin
   uzerindedir. Dukkanda otururken karanlikta sayilmazsin.
2. **Bir isigin altindayken** — uc kaynak da sayilir: haritanin **statik
   isiklari** (`data/lights.json`), oyuncunun arazisine kurdugu yapilar
   (`buildables.json`) ve **elde tutulan** mesale (`items.json`). Her
   kaynagin **kendi** yaricapi gecerlidir.
3. **Gunduz** — sahne isigi zaten esigin uzerinde.

Isik **kimin** olursa olsun sayilir: baskasinin yaktigi mesalenin altinda da
guvendesin. Sehir ve arazi bolgesi mesale doludur, ceza asil **vahsi dogada**
isler — gece disarida kalmak bir karardir, kaza degil.

Isigin menzilini **hava kisar**: yagmurda daralir, firtinada daha cok. Yani
gece firtinada sehrin ici bile guvenli degildir — sokak isiklarinin arasi
acilir. Muafiyet kaynagin kendi tanimindadir (asagi bak).

---

## 25. Gun dongusu ve saat (BLOK H)

Fazlar **kodda degil** `data/daycycle.json` icinde:

```json
{
  "clockOffset": 0.25,
  "phases": [
    { "id": "dawn",  "from": 0.0000, "to": 0.0833, "light": 0.55 },
    { "id": "day",   "from": 0.0833, "to": 0.5000, "light": 1.00 },
    { "id": "dusk",  "from": 0.5000, "to": 0.5833, "light": 0.55 },
    { "id": "night", "from": 0.5833, "to": 1.0000, "light": 0.03 }
  ]
}
```

| Alan | Ne yapar |
|---|---|
| `from` / `to` | gunun 0–1 arasindaki ilerlemesi. Fazlar **kesintisiz** olmali |
| `light` | o fazin parlakligi (1 = tam aydinlik). Fazlar arasi gecis yumusak |
| `clockOffset` | `0.25` → gunun basi **06:00** |

**Geceyi daha karanlik yapmak** icin `night.light` degerini dusur, sunucuyu
yeniden baslat. Baska hicbir yere dokunmana gerek yok — istemci parlakligi
sunucudan aliyor, faz tablosunu bilmiyor bile.

Bir gunun **uzunlugu** sahne basinadir: `data/scenes.json` → `dayLengthMin`
(varsayilan 48 dakika).

### Saat neden dakika dakika ilerliyor

Sunucu saati **5 saniyede bir** yollar; HUD arasini kendi doldurur ve her
pakette sunucuya geri hizalanir. Saati saniyede bir gondermek, hicbir sey
degistirmeyen bir paketi 20 kat sik yollamak olurdu.

HUD'da **faz adi yazmaz** — sadece saat. Gunun nerede oldugunu saatin rengi
soyler (gunduz sicak sari, gece soguk mavi).

### Isik

Isik maskesi ekran cozunurlugunde degil **dunya pikseli** cozunurlugunde
cizilir, sonra yumusatma kapali buyutulur: isigin kenari tile izgarasina
oturur, airbrush gorunmez. Ayarlar `shared/constants.js` icinde:

| Sabit | Ne yapar |
|---|---|
| `LIGHT_BANDS` | isigin merkezden kenara kac basamakta sondugu; basamaklar birbirine nokta nokta gecer (az = kaba, cok = airbrush) |
| `LIGHT_BAND_ALPHA` | her basamagin karanligi ne kadar sildigi |
| `LIGHT_FLICKER` | alevin titremesi, isigin parlakligi en cok bunun iki kati kisilir — goz yormamali |
| `CAM_TITREME` | camin ardindaki isik (`weatherProof`: fener, pencere) alevin bu kati kadar titrer |
| `ALEV_BUYUME` | acik alevin (mesale, ates) yaricapi parlarken buyur, kisilirken kuculur; 0.12 = yaricap ±%6. Fener ve pencere buyumez. Yalniz gorunustur, karanlik cezasi duragan yaricapa bakar |

Titremenin dalgasi `client/js/canli/gece.js` icindeki `alevKisilmasi`: yarisi duzensiz, yarisi yavas soluk.
Lambanin basindaki hale (`titreme`) ayni tohumu kullanir, yerdeki isikla birlikte oynar. 0.03 ve 0.07
denendi, oyunda secilmedi; `tests/isik-dither.test.mjs` 5.5g en az oynamayi, 5.5h en cok sertligi sinar.

**DITHERING (2026-12-26).** Basamaklar eskiden ic ice bes keskin halkaydi;
meydanda fenerlerin halkalari kesisip yerde ag gibi bir desen birakiyordu.
Simdi iki basamak arasi 4x4 Bayer noktalariyla gecer (`client/js/render/isikResmi.js`).
Renk, ortalama parlaklik ve menzil ayni. Uc kural:

- **Izgara:** duran isigin noktalari dunya pikseline oturur, komsu fenerlerin
  noktalari ayni izgarada bulusur. Elde tasinan mesalede desen isikla gider.
- **Alev buyurken kenardaki noktalar yanip sonmez:** yaricap adim adim degismez. En kucuk hali
  hep cizilir, onu en buyuk haline tamamlayan **halka** ustune acilip kapanan bir gucle gelir
  (`isikResmi.js` NEFES). Boylece her karede yeni resim de hazirlanmaz.
- **Sprite yuzleri noktasiz ikiz maskeden okur** (bolum 39, ON YUZ KURALI).

YARICAPLAR BURADA DEGIL: hepsi `data/lights.json` icinde (asagi bak).

### Statik harita isiklari (`data/lights.json`)

Duvardaki mesale, ates cukuru, isikli pencere. **Entity degildirler:**
carpismalari yok, sprite'lari yok, `E` ile kullanilmazlar. Haritanin
`lights` obje katmaninda birer **nokta** olarak dururlar ve tek bir sey
soylerler: *su noktadan su yaricapta isik cikar*. Alevin **cizimi** haritanin
kendi sanatindadir.

> Eskiden bunlar `station_torch` entity'siydi. 92 tane direk sehri doldurdu,
> kati olduklari icin gecitleri daraltti ve yol bulmayi bozdu — oysa gereken
> tek sey isigin kendisiydi.

Tiled'da yeni isik acmak icin `lights` katmanina bir nokta koy:

| Ozellik | Ne yapar |
|---|---|
| `kind` | tur kimligi — `torch`, `brazier`, `firepit`, `lantern`, `window`, `arcane`, `cigdem`, `kristal`, `mantar`, `mum`, `agiz` |
| `radius` | istege bagli; yazarsan **turun** yaricapini ezer (piksel) |

Olcu turden gelir, yani sehrin butun sokak isiklarini **tek satirdan**
ayarlarsin — 67 nesneyi tek tek duzeltmek gerekmez.

```json
{ "id": "torch",   "radius": 104, "color": "#ffb45a", "weatherProof": false }
{ "id": "lantern", "radius": 92,  "color": "#ffd9a0", "weatherProof": true  }
```

Kucuk ve sonuk isiklar icin turun dort istege bagli alani daha var (magaranin isiklari):

| Alan | Yazilmazsa | Ne yapar |
|---|---|---|
| `sabit` | `false` | `true`: isik titremez, buyumez. Alev olmayan her sey (kristal, mantar, gun isigi). |
| `guc` | `1` | perdeyi ne kadar acar; 0'dan buyuk, en cok 1. **1'den kucukse karanlik cezasini kaldirmaz**: yer belli olur ama mesale yerine gecmez. |
| `parilti` | yok | `[kirmizi, yesil, mavi]`: karanligin ustune eklenen renkli, noktali isik. Kucuk sayilar yeter (kristal 44, 70, 104). |
| `hale` | `true` | `false`: isikli nesnenin cevresindeki sicak hale ve yerdeki sicak leke cizilmez. |

```json
{ "id": "kristal", "name": "Kristal", "radius": 15, "color": "#d6ecff", "weatherProof": true,
  "sabit": true, "guc": 0.35, "parilti": [44, 70, 104], "hale": false }
```

`guc` ya da `parilti` bozuksa sunucu acilmaz. Mum ve isildayan mantar bir **nesnedir**, isigini karosundaki
`isik` ozelliginden alir: `lights` katmanina ayrica nokta koyma. Kristal ise kazilan bir **kaynaktir**
(`ore_crystal`); isigi icin ayagina `kristal` turunde bir nokta konur.

`player.aura`: elinde isik **yokken** oyuncunun etrafindaki kucuk hale.
Sadece gorseldir — karanlik cezasindan **kurtarmaz**, o is gercek bir isik
kaynagi ister.

### Hava PAT DIYE degismez

`data/weather.json` → `transitionSec` (varsayilan 8). Hava degistiginde
eskisi ile yenisi bu sure boyunca **karisir**: parlaklik, isik menzili ve pus
ayni egriyi izler, yagmur da eskisi sonerken yenisi acilarak gelir.

**Yagmur ve sis karanligin ALTINDA cizilir** (2026-12-30): gece yalniz isigin aydinlattigi yerde
gorunur. Yildirim ustunde kalir, isigi kendindendir.

Ilerleme **paketle yollanmaz, hesaplanir**: sunucu sadece "ne zaman degisti"
bilgisini yollar, iki taraf ayni `t`'yi bulur (`shared/light.js` →
`weatherProgress`). Boylece gecis boyunca saniyede 10 paket gerekmez ve iki
taraf ayrisamaz.

### Hava isigin menzilini kisar

`data/weather.json` → `radiusMult`. Yagmurda alev boger, firtinada daha cok:

| Hava | Sahne isigi | Isik menzili |
|---|---|---|
| yagmur | ×0.92 | ×0.85 |
| sis | ×0.86 | ×0.78 |
| firtina | ×0.70 | ×0.62 |

**`weatherProof: true` olan tur etkilenmez.** Fenerin cami vardir, buyulu
isik zaten alev degildir, pencere catinin altindadir. Muafiyet **kaynagin
kendi tanimindan** okunur — tur listesinden degil — ki ileride eklenecek
`arcane` benzeri esyalar kendiliginden dogru davransin.

Hesap tek yerde: `shared/light.js`. Sunucu ve istemci **ayni** fonksiyonu
cagirir; ayrisirlarsa oyuncu isigin icinde durup karanlikta sayilir.

### Gun dogumu ve batimi RENKLIDIR

Karartma katmaninin rengi de faza gore kayar (`data/daycycle.json` →
`tint`): gece soguk lacivert, safak amber, aksam kizil. Duz siyahtan
aydinliga gitmek gunun saatini anlatmaz - gun dogumu ile gun batimi ayni
gorunurdu.

Renk parlaklikla **ayni egride** kayar (`shared/formulas.js` →
`ambientTint`), yoksa gozle iki ayri olay gibi durur.

Istemci parlakligi ve rengi **kendi hesaplar** (`data/daycycle.json`
istemciye de gider), sunucu 5 saniyede bir hizalar. Sadece sunucudan gelseydi
isik 5 saniyelik basamaklarla atlardi - safakta ve aksamda bu gorulur.

### Isik veren esya (elde tutulan mesale)

`data/items.json` icinde `light` alani olan her esya, **kusanildiginda** isik
yayar:

```json
{ "id": "torch", "equip": "offhand", "paperdoll": "held_torch",
  "light": { "radius": 100, "color": "#ffb45a" } }
```

**ISIKLAR PAYLASILIR:** yaricap oyuncunun ag durumuna (`lt`) girer, yani
herkes gorur. Baskasinin mesalesi hem ekranda karanligi deler hem de
**karanlik cezasini kaldirir** — kimin yaktigi onemli degildir.

Mesale bilerek **bos ele** takilir: bir elinde balta, obur elinde mesale ile
gece odun kesebilirsin. Bedeli kalkanindan vazgecmektir.

**MESALE YANAR VE BITER.** `light.burnSec` (600 sn) kadar isik verir, sonra
soner ve yok olur; `warnSec` kala uyari gelir. Yenisi **otomatik takilmaz** -
karanlikta kalmak bir an olmali. Yanma sayaci esyanin kendi `durability`
alanidir (zaten kaydediliyor, zaten istemciye gidiyor); arayuz onu alet
asinmasi gibi degil "Yanma suresi: 9:58" diye yazar.

## 26. Dinamik hava (BLOK H)

`data/weather.json`. Hava **sunucuda, sahne basina** belirlenir; istemci
sadece cizer. Ic mekanlar (`indoorLight` olan sahneler) hava almaz.

```json
{
  "rollEveryMin": 4,
  "default": {
    "rain":  { "chance": 0.20, "durationMin": [3, 8] },
    "fog":   { "chance": 0.12, "durationMin": [4, 9] },
    "storm": { "chance": 0.04, "durationMin": [2, 5] }
  },
  "byScene": {
    "mirefen": { "fog": { "chance": 0.38, "durationMin": [5, 12] } }
  }
}
```

**Nasil isler:** sunucu `rollEveryMin` dakikada bir zar atar. Hava zaten
varsa zar atilmaz — once mevcut hava bitmeli. Yani yagmurdan sise gecis
olmaz, arada hep bir aciklik olur. Bu kasitli: surekli bir seyler yagan
dunya yorucu olur, havanin degismesi bir **olay** olmali.

### Haritaya gore ayar

`byScene` altina sahne kimligini yaz ve **sadece degistirmek istedigin turu**
koy; yazmadigin turler `default`'tan gelir. Bataklikta sis, dagda firtina
daha sik olsun istiyorsan yeri burasi.

### Tur ayarlari

| Alan | Ne yapar |
|---|---|
| `lightMult` | o hava sirasinda sahne isigi bu carpanla azalir (gorus) |
| `fog` | istemcinin cizdigi pus yogunlugu 0–1 (**sadece gorsel**) |
| `effect` | `data/effects.json` icindeki bir etki — statlara yansir |
| `icon` | `assets/sprites/ui/weather.png` icindeki hucre (HUD'da saatin yaninda) |

**Sisin stat etkisi YOKTUR** — sisin bedeli gormemektir, yavaslamak degil.
Yagmur ve firtina hem gorusu hem statlari dusurur.

### Yildirim

Sadece firtinada, `lightning` alani ile:

```json
"lightning": { "everySec": [9, 22], "radius": 24, "damage": 42, "treeRespawnMult": 3 }
```

Rastgele bir **agaca** duser: agac yok olur ve normalden `treeRespawnMult`
kat gec geri gelir, `radius` (max 3x3 tile) icindeki oyuncu agir hasar alir.

Hedef, **bir oyuncunun gordugu** agaclar arasindan secilir. Kimsenin olmadigi
yerde agaclarin sessizce kaybolmasi, dunyayi oyuncunun arkasindan degistirmek
olurdu.

**Geride kalan ates** (`lightning.fire`): agacin kutugunde `durationSec` saniye yanar, `radius`
icinde duran oyuncu saniyede `dps` hasar alir, `lightRadius` kadar isik verir. Sureyi ve hasari
sunucu bilir; istemci (`renderer.js` `_drawAtes`) `wildfire_a` ve `wildfire_b` karelerini 110
ms'de bir degistirir, son 900 ms'de soldurur. Ates karakterler ve yapilarla AYNI derinlik
sirasindadir (`_atesleriTopla`): kendi kutugunun ustunde, ayagi daha guneyde olanin altinda. Bu
sira isiktan ONCE cizilir: atesin kendi isigi karanligi onun ustunde de deler. Ates dustugu
sahneye aittir: bir binaya giren oyuncu onu da isigini da icerde gormez, sonmeden cikarsa yine
gorur. Cizimin kurallari bolum 45'te.

### Havanin cizimi

Damla, sicrama, sis tulu ve simsek PNG'dir (`assets/sprites/canli/`, kurallari bolum 45'te).
Konumlari `client/js/canli/yagis.js` **zamandan hesaplar**; saklanan parcacik yoktur.

| Ne | Nerede cizilir | Ayari (`yagis.js`) |
|---|---|---|
| sicrama | zeminde: topragin ustunde, golgelerin altinda, isiktan ONCE | `YAGIS.*.sicramaAlan` |
| damla | isigin ustunde (gece de gorunur) | `YAGIS.*`: `alan` (damla basina px2), `hiz`, `egim` |
| sis tulu | sis perdesinin ustunde, yalniz `fog` turunde | `SIS_ALAN` |
| simsek ve vurus parlamasi | en ustte, ilk 124 ms | `simsekParcalari` |

- **Yagmur dunyaya baglidir**: oyuncu yuruyunce damlalar ekranla birlikte kaymaz. Damlalar gorus +
  12 px'lik kutuda sarar, yani kenarda birden belirip kaybolmaz; sayilari pencere alaniyla artar.
- Gecis sirasinda iki hava birlikte cizilir, her biri kendi gucuyle (`Parca.alfa`).
- Sis perdesi (gradyan) ve yildirimin beyaz parlamasi resim degildir, kodda durur.
- Yeni bir yagan hava turu: `data/weather.json`'a tur, `YAGIS`'a ayni kimlikle bir satir.

---

## 27. Harita paneli: dunya haritasi cizimi ve kesif sisi

`M` tusu iki sekmeli bir panel acar: **Bolge** (bulundugun sahnenin haritasi)
ve **Dunya** (elle cizilmis resim). Altta bulundugun yer yazar:
`Meadowbrook · 576, 135`.

> Koordinat bolge adiyla birlikte yazilir. Tile koordinati her sahnede
> sifirdan basliyor; "576,135'te bulusalim" hangi bolge oldugu soylenmeden
> anlamsizdir.

### Dunya haritasi cizimini koymak

1. Cizimini **`assets/sprites/ui/world_map.png`** olarak kaydet.
   Dosya yoksa panel bos bir cerceve ve kisa bir aciklama gosterir —
   oyun kirilmaz, sadece "cizim bekleniyor" der.
2. `data/worldmap.json` icinde bolgelerin resmin neresinde durdugunu yaz:

```json
{
  "image": "ui/world_map.png",
  "size": { "w": 256, "h": 256 },
  "regions": {
    "meadowbrook": { "x": 128, "y": 128 },
    "darkwood":    { "x": 56,  "y": 128 }
  }
}
```

| Alan | Ne yapar |
|---|---|
| `size` | cizimi **hangi olcude** yaptigin. Isaret koordinatlari buna goredir |
| `regions` | sahne kimligi → cizimdeki piksel noktasi |

Resmi 512x512 olarak yeniden cizersen **sadece `size`'i degistir** —
isaretler kendiliginden olceklenir, tek tek duzeltmen gerekmez.

Bulundugun bolgenin noktasina **kirmizi carpi** konur. Bina icindeyken carpi,
o binanin acildigi **bolgede** durur: ic mekanlarin dunya haritasinda kendi
noktasi yoktur ve olmamalidir — istemci cikis gecidinden kendisi buluyor,
yani yeni bir dukkan actiginda burada yazacak hicbir sey yok.

> Sunucu acilista **isaretlerin gercek gecit yonleriyle tuttugunu** kontrol
> etmez ama `tests/map.test.mjs` eder: Meadowbrook'un bati kapisi Karanlik
> Orman'a cikiyorsa, cizimde de batida durmali. Yoksa harita yalan soyler.

### Bolge haritasinin renkleri

Tile basina tek piksel cizilir. Renk tablosu `shared/tiles.js` icindeki
`TILE_COLORS` — **hem** oyundaki harita **hem** diskteki onizleme PNG'leri
(`npm run map:preview`) ayni tabloyu okur. Yeni bir tile eklerken oraya bir
renk de yaz; yoksa haritada **eflatun** gorunur (gozden kacmasin diye kasitli).

### Kesif sisi

Gezmedigin yer karanlik durur, gezdikce acilir. **Karari sunucu verir** —
istemci sadece gelen maskeyi cizer, kendi kendine harita acamaz.

Ayarlar `shared/constants.js` icinde:

| Sabit | Ne yapar |
|---|---|
| `FOG_CELL_TILES` | sis kac tile'lik hucrelerde tutulur (4); sahnenin `sis` ayari ezer (Meadowbrook: 8, `data/scenes.json`) |
| `FOG_REVEAL_TILES` | oyuncunun etrafinda acilan yaricap |
| `FOG_CHECK_MS` | ne siklikta bakilir |

Sis tile basina degil **hucre** basina tutulur: 128x128'lik bir harita tile
basina 16 384 bit, 4x4 hucrede 1024 bit eder. Gorsel fark yok — sis zaten
kaba bir sey — veritabani ve ag yuku 16 kat az.

Maske base64 bit dizisi olarak tasinir ve saklanir (`shared/fog.js`):
1024 hucrelik bir harita **172 karakter**, dizi olarak gonderilse ~4 KB.

Kalicilik `map_explored` tablosunda, karakter basina sahne basina tek satir.
Yeni yer acildiysa 30 saniyede bir, sahne degisince ve cikista yazilir.
Tabloyu silmek veri kaybi degildir — sadece herkesin haritasi yeniden kapanir.

---

## 28. Harita simgeleri (M paneli)

**Yakinlik.** Harita tekerlekle ya da + / - dugmeleriyle yakinlasir, surukleyince
kayar, "Ben" oyuncunun yerine doner. Ilk kademe bolgenin tamami, sonrakiler karo
basina 1, 2, 3, 4 piksel: hep tam sayi, yoksa pixel art bozulur. Buyuk bolge
oyuncunun cevresinden (2 piksel) acilir, sigan kucuk harita eskisi gibi durur.
Hesap `shared/bolgeHaritasi.js` (`haritaKademeleri`, `haritaYeri`,
`haritaYakinlas`), test `tests/sis.test.mjs` 4.8.

Simgeler haritaya **islenmez** - bolge haritasi tile'lardan cizilir, simgeler
onun uzerine ayri konur (tipki seni gosteren beyaz nokta gibi). Yani cizimi
degistirmek haritayi yeniden uretmeyi gerektirmez.

Bina, cit ve duvarlar haritada koyu taban rengiyle, suyun ustunden gecirenler (`yurunur` kopru, iskele)
ahsap, atlama taslari tas rengiyle gorunur.

Iki parca var:

**1. `data/mapicons.json`** — simge ADI → PNG'deki hucre indeksi.

```json
{ "sheet": "ui/map_icons.png", "cell": 16,
  "icons": { "castle": 0, "smith": 1, "shop": 2, "gate": 8, "coach": 9 } }
```

**2. Bir seye simge vermek** = o seyin kendi tanimina simge ADINI yazmak:

| Dosya | Alan | Ne icin |
|---|---|---|
| `scenes.json` | `mapIcon` | kapinin acildigi yer (Kale, Demirci, biyom gecidi…) |
| `stations.json` | `mapIcon` | at arabasi duragi, kuyu, uretim istasyonu |
| `market.json` | `stall.mapIcon` | pazar standi |
| `buildings.json` | `sign.mapIcon` | kiralik bina tabelasi |

Boylece PNG'deki sirayi degistirdiginde tek yeri duzeltirsin: `mapicons.json`.
Simgesi olmayan sey haritada kucuk bir **nokta** olur — kaybolmaz, sadece
siradan gorunur.

### Ipucu metni kendiliginden gelir

Bir simgenin uzerine fareyi getirince yerin adi cikar. Ad, haritadaki objenin
**`label`** ozelliginden okunur — Tiled'da zaten yazili, ayrica bir yere
girmen gerekmez. Duraklarin kendi adi kullanilir ("Bati Kapisi"), yani uc tane
"At Arabasi Istasyonu" yazmaz.

> Sisin altindaki simgenin **adi da cikmaz**. Yoksa haritaya fare gezdirerek
> gitmedigin yerleri ogrenmek kesif sisini delerdi.

## 29. Can yenilenmesi

`data/effects.json` → `regen`:

```json
{ "perSec": 1.0, "outOfCombatMs": 8000, "minHunger": 60, "afterFaintMs": 60000 }
```

| Alan | Ne yapar |
|---|---|
| `perSec` | saniyede kac can |
| `outOfCombatMs` | son hasardan (alinan **ya da verilen**) sonra bu kadar beklenir |
| `minHunger` | bu degerin altinda hic iyilesme yok |
| `afterFaintMs` | bayildiktan sonra iyilesme bu kadar sure kapali |

Uc sart da kasitli:

- **Dovus disinda.** Vuran da vurulan da sayaci sifirlar. Kacarken iyilesmek
  dovusu anlamsiz kilardi; kactiktan **sonra** iyilesmek dogru olan.
- **Yavas.** Takat 25 saniyede doluyor, can ~100 saniyede. Iyilesmek bir sure
  almali, yoksa hasarin bir agirligi kalmaz.
- **Karnin tokken.** `minHunger`, `hungerTiers`'in ilk esigiyle ayni tutuluyor:
  "ac adam iyilesmez". Boylece yemegin isi stat cezasini kaldirmakla sinirli
  kalmiyor. (Test bu iki sayinin ayni kaldigini kontrol eder — biri degisip
  digeri kalirsa kural sessizce yalan soylerdi.)

Hareket etmek engel **degildir**: yurumek dinlenmeye engel olsaydi oyuncu
ilerlemek yerine bir kosede beklemek zorunda kalirdi.

`regen` blogunu silersen hic iyilesme olmaz - eskisi gibi sadece yemekle
can doldurulur.

---

## 30. Arazi aidati, yikinti ve tamir

### Neden aidat var

Arazi tek seferlik bedelle alinsaydi, oynamayi birakan her oyuncunun arazisi
sonsuza kadar onun kalirdi; bir sure sonra bolge kimsenin oturmadigi olu
parsellerden olusur ve yeni oyuncuya yer kalmazdi.

Aidat bir **vergi degil, aktiflik sinyalidir**: oynamayan zaten odemez. Tek
mekanizma hem para cikisi hem terk edilmis arazi temizligi yapar — ve "son
giris tarihi" diye ayri bir sey tutmaya gerek birakmaz. Bu yuzden **bilerek
cok dusuk**: aktif oyuncu farkini hissetmemeli.

> Master prompt "bedel tek seferlik" diyordu; bu onu degistirir. Sebebi
> `data/plots.json` icinde yazili.

### Butun sureler GERCEK ZAMANDIR

Oyun gunune baglanirsa (bir oyun gunu 48 gercek dakika) bir "hafta" 5.6 gercek
saat eder: cuma aksami cikip cumartesi donen oyuncu dukkanini kaybeder.
Kira ve aidat gercek hayatin takvimiyle isler.

### Tek pencere

```
aidat gunu          yikinti penceresi (10 gun)          pencere doldu
     |------------------------------------------------------|
     v                                                       v
  YIKINTIYA DUSER                                    ARAZI ELDEN GIDER
  - kilitler tutmaz                                  - havuza duser
  - yapilar yikik gorunur                            - yikiklar YERINDE kalir
  - yagmalanabilir                                     ama artik YABANCIDIR
  - AMA HALA SENIN: baskasi alamaz,
    istedigin an odeyip kurtarirsin
```

Once iki kademe tasarlanmisti (once "ek sure", sonra "eski sahibine rezerve")
ama ikisi oyuncu acisindan **ayni seydi**: arazi yikik, kilit yok, baskasi
alamiyor, para verip geri aliyorsun. Ustelik ikinci kademede arazi "kimsenin"
olunca **oyuncu basina 1 arazi kurali delinebiliyordu** — oyuncu gidip baska
arazi alir, sonra eskisini de geri alirdi.

### Ayarlar

`data/plots.json` → `upkeep`, `data/buildings.json` (bina icin ayni model):

| Alan | Ne yapar |
|---|---|
| `perPeriod` / `tiers.*.rent` | bir donemin aidati / kirasi |
| `periodMin` | donem uzunlugu (10080 dk = 7 gercek gun) |
| `derelictMin` | yikinti penceresi (14400 dk = 10 gercek gun) |
| `latePenalty` | geciken odemeye eklenen ceza |

**Birikmis borc istenmez.** Uc ay kaybolan oyuncuya 12 haftalik fatura
cikarmak geri donusu imkansiz kilardi: bir donem + sabit ceza odenir.

### Yikik yapilar

Aidat gecince arazideki **butun yapilar** yikik olur (`plot_objects.damaged`).
Yikik yapinin ayri bir cizimi vardir — `data/buildables.json` → `spriteRuined`.
Placeholder'lari `npm run gen:assets` uretir; orijinalle **ayni olcude**
olmalari sart, yoksa yapinin ayak izi kayar (test kontrol eder).

**Gecilebilirlik degismez** — yikik cit hala engeldir, arazi cevrili kalir.
Degisen iki sey var:

- **Yikik kapi kilit tutmaz.** Bu yeni bir mekanik degil, E2'nin "kilit acikssa
  yagmalanabilir" kuralinin dogal sonucu; guvenlik duser, giris kapidan olur.
- **Yikik mesale isik vermez.** Dibi gece karanlik sayilir, tamir edilince yeniden
  yanar. Sunucu da istemci de ayni kurali okur (`shared/light.js` → `yapiIsigi`).

### Tamir

Yikik yapiyi onarmak insa malzemesinin `repair.costRatio` katini ister
(varsayilan yarisi) ve **aninda** olur — insa etmek de oyle. Isin kendisi
malzemeyi toplamaktir.

**Tamir sadece kendi yikintindir.** Araziyi baskasi aldiysa uzerindeki
yikiklar ona yabancidir (`plots.ruins_foreign`): **sokebilir ama onaramaz**,
sokup kendi duzenini kurar. "Miras" hissini engelleyen kural bu — yeni gelen
hazir kurulmus bir araziye konmaz, ama kurulu arazi de bir anda buharlasmaz.

> Obje basina "kim kurdu" tutmaya gerek yok: bayrak parselde duruyor. Arazi
> yeni birine gecince 1 olur, son yikinti da sokulunce duser.

### Aidat nasil odenir

Tapu memurunda (Kale'nin icinde). Arazi sehir merkezinden alinir, aidati da
orada odenir. Panelin en ustunde arazinin durumu ve odeme dugmesi durur;
yikintiya dusmusse "geri alma" ayri bir ekran degil, **ayni satirdir**.

> Aidati odemek araziyi kurtarir ama **yikiklari onarmaz** — yoksa yikintinin
> bir bedeli kalmazdi.

### Gecmise donuk koruma

Aidat sistemi sonradan geldi. Daha once alinmis arazilerin `rent_paid_until`
degeri bostur; dokunulmasa hepsi ilk dakikada gecikmis sayilir ve yikintiya
duserdi — oyuncu, aldigi sirada var olmayan bir kurala gore cezalandirilmis
olurdu. Sunucu acilirken onlara bir donem tanir ve soyler:

```
[arazi] homestead: aidat sistemi oncesinden 54 arazi var, hepsine bir donem tanindi
```

---

---

## 31. Les yagmasi (ganimet yere dusmez)

Oldurulen canli **yok olmaz**: yerinde bir les kalir ve ganimeti uzerinde
durur. `E` ile acilir, icinden istedigini alirsin.

> Once ganimet yere savruluyordu. Cantasi dolu oyuncu ganimetini kaybediyordu,
> dusen esyanin bir omru vardi ve ne dustugunu gormeden ustune basmak
> gerekiyordu. Les bekler: cantani bosaltip donebilirsin.

**Arayuzu sandikla paylasir** (`S2C.STORAGE`) - oyuncu icin ayni jest, ayni
pencere. Tek fark **tek yonlu** olmasi: lese esya konulmaz (`readOnly`).

| Alan | Nerede | Ne yapar |
|---|---|---|
| `spriteDead` | `data/mobs.json` | lesin cizimi (ayri PNG, tek kare) |
| `corpseLoot` | sunucu, kalici degil | lesin icindekiler |
| `lootOwnerId` | sunucu | oldureni - baskasinin avini almak kayda gecer |

Les, canlinin **respawn suresi** dolunca cozulur ve icindekiler gider -
yoksa dunya yagmalanmamis leslerle dolardi.

Olu cizimi neden **ayri PNG**: mob sayfasinin hucre olcusu PNG'nin
yuksekliginden okunuyor (yukseklik / 4). Bes+inci satir eklemek butun
mob'larin olcusunu bozardi. Yikik yapilarda da ayni yol secilmisti
(`spriteRuined`).

---

## 32. Sadece gece cikanlar

Gece "gunduzun kisik hali" olmamali: kendi tehlikesi ve kendi **odulu**
olmali ki disari cikmak bir KARAR olsun.

- **Tehlike:** `nightOnly` mob'lar (`mob_nightshade`)
- **Odul:** `nightOnly` toplanabilirler (`glowcap` - Ay Mantari)

Ikisi de haritada tohum noktasi olarak durur, karanlikta dogar, safakta
kaybolur. Ayni kod yolunu paylasirlar (`_syncNightCreatures`) - iki ayri
kod olsa biri duzeltilip obiru unutulurdu.

Yarim toplanmis bir gece bitkisi sabaha kalmaz: ertesi gece yenisi biter.

---

## 33. Akan su

`shared/tiles.js` → `TILE_ANIMATIONS`. Tiled'in kendi animasyon bicimi
kullanilir: `.tsj` icindeki tile'a `animation` eklenir.

**Harita dosyalarina dokunulmaz** - haritada hep duz `water` durur, hangi
karelerle canlanacagini tileset soyler. Su akmaya baslarken tek bir harita
dosyasi degismedi.

Cizimde animasyonlu tile'lar chunk onbellegine **pisirilir** (ilk kare) ama
yerleri not edilir; her karede sadece o birkac tile yeniden cizilir. Butun
chunk'i her karede cizmek 32x32 tile demekti.

---

## 34. Tarim: toprak isle, tohum ek, sula, topla

**TARLA BIR ARAZI YAPISIDIR** (`PlotObject`, kind `farm`). Ayri bir sistem
kurulmadi: sahiplik, kayit, sokme ve yikinti kurallarini oldugu gibi miras
aliyor. Tek farki insa panelinden degil **capayla** acilmasi.

### Dongu

| Adim | Nasil |
|---|---|
| Toprak isle | Capa elde, kendi arazinde, onundeki kare YESILSE `E` |
| Tarlayi kaldir | Bos tarlaya `E` (capa gerekir) |
| Tohum ek | Cantanda tohum varken tarlaya `E` |
| Sula | Kovada su varken ekili tarlaya `E` |
| Topla | Olgun tarlaya `E` |

Tek tus, duruma gore anlam. Ayri tuslar ogrenilmesi gereken bir liste
olurdu; oyuncu zaten "buraya bir sey yapacagim" diye basiyor.

### Sure GERCEK zaman

`data/crops.json` → `growMin` **gercek dakika**. Oyuncu ciktiginda da ekin
buyur - tarlanin basinda beklemek gerekmez. Bu bilincli: "oyunu acik birak"
oyunu olmasin. Bir oyun gunu 48 gercek dakikadir, yani bugday yaklasik bir
gunde olgunlasir.

### Sulama ZORUNLU DEGIL, hizlandirir

Sulanmayan ekin de olgunlasir, sadece daha gec. Maceraya giden oyuncu
cezalandirilmaz ama tarlasiyla ilgilenen odullendirilir.

- `waterBonus` : bir sulama TOPLAM sureyi bu oranda kisaltir
- `waterPerDay`: bir OYUN gununde en fazla kac sulama sayilir
- En fazla %75 indirim - sulama sureyi sifirlayamaz

Gun sinirlari `scene.dayNumber()` ile sayilir ve bu **duvar saatinden**
turetilir, sahnenin gorunen saatinden degil. Sebep: hangi gun sulandigi
veritabaninda duruyor ve sunucu yeniden baslayinca ayni kalmali. Sahne
saati acilista sifirlaniyor; ona baglansaydi restart sonrasi ayni tarla
ikinci kez sulanabilirdi.

### Buyume SAKLANMAZ, hesaplanir

Tarlada sadece "ne zaman ekildi" ve "kac kere sulandi" durur; asama her
soruldugunda zamandan cikarilir (`farmState`). Tick basina butun tarlalari
gezmek gerekmiyor ve sunucu kapaliyken de zaman islemis oluyor.

Asama yine de **sunucudan** yollanir (netState `c`/`g`/`w`), istemci
zamandan turetmez: ekilme ani istemcide olsaydi oyuncu kendi saatini
oynatarak ekini olgun gosterebilirdi.

### Cizimler

- Toprak ve ekin **AYRI** cizilir: toprak sulanmisligina gore, ekin
  asamasina gore. Tek sprite olsaydi her ekin icin (asama x sulu/kuru)
  kadar PNG gerekirdi.
- **Toprak ZEMINDIR.** `_drawTarlaZemini` onu golgelerden ve butun
  entity'lerden once cizer; ayak sirasina yalniz ekin girer. Boylece tarlada
  duran oyuncunun ayaklari topragin ustunde, bacaklari ekinin arkasindadir.
  Gece de toprak zemin gibi aydinlanir, ekin dik duran bir yuz gibi.
- Uc toprak resmi var (`data/buildables.json` `farm_plot`): `sprite` kuru,
  `spriteWet` sulanmis, `spriteRuined` yikik. Yikik islagi yener; ustundeki
  ekin yine cizilir.
- Ekin cizimi tek **SERITTIR** (`crop_<id>.png`), asamalar yan yana.
  Hucre genisligi = PNG genisligi / `stages`, yani asama sayisi veriden
  gelir ve kodda tekrar yazilmaz. Hucre karodan uzun olabilir: ekin
  yukari tasar.
- Cizim kurallari ve yeni ekin cizimi eklemek: bolum 45.

### Kova

`data/items.json` → `bucket`, sol elde tasinir. Suyu `durability`
alaninda tutar (mesalenin yanma sayaci gibi): bir dolum **8 sulama**.
Bosalinca kova YOK OLMAZ - kuyuya `E` ile tekrar doldurulur.

Sol el mesaleyle ortak: gece tarla sulamak isteyen isiktan vazgecer.
Bilincli bir secim.

Kova **marangoz** isidir (tahta + halat), demirci degil - tarim demire
bagimli olmasin, oduncu de kendi kovasini yapabilsin.

---

## 35. Can, ugras pasifleri ve zirh siniflari

### CAN: en yuksek ugrastan

```
maxHp = 100 + (enYuksekUgrasSeviyesi - 1) x 3
```

| Seviye | Can | Yaban domuzu (11 hasar) |
|---|---|---|
| 1 | 100 | 10 vurus |
| 2 | 103 | |
| 25 | 172 | 16 vurus |
| 50 | **247** | 23 vurus |

Seviye basina **tam sayi** (+3). Once 2.4 idi: ekranda yuvarlaniyordu ama
artislar 2/3/2/3 diye dalgalaniyordu - oyuncu "bu seviye neden 2, obur
seviye neden 3 verdi" diye sorardi.

Once `defense` seviyesine bagliydi ama o ugrasa **XP veren hicbir sey
yoktu** - can karakter omru boyunca 100'de cakiliydi. Formul kodda
duruyordu ve hic calismamisti.

**Neden en yuksek ugras:** canin bir kismi savas becerisi degil
TECRUBEDIR. Kirk yillik oduncu bir kurda yem olmamali. Savasin kendi
ustunlugu hasarda, zirhta ve zirh sinifi pasiflerinde - orada ciftci
savasciyi yenmez, master prompt'un kurali bozulmaz.

**Neden dogrusal:** XP egrisi zaten agir sekilde sona yigilmis (25.
seviye, 50'nin XP'sinin ~%16'si). Ustune karekok gibi one yigilmis bir
can egrisi koymak ayni seyi iki kere yapmak olurdu.

**Neden ~2.5 kat:** eski uyuyan formul 3 kattaydi (296 can). Can artik HER
ugrastan geldigi icin daha yumusak; uzerine zirh indirimi ve sinif pasifi
binince savunma odakli karakter tazesinden ~4 kat dayanikli olur.

### PASIFLER

```
deger = tavan x (seviye - 1) / 49
```

1. seviyede **sifir**, 50. seviyede tam tavan, arasi duz.

- **Sifirdan baslar** cunku pasif bir ODULDUR, baslangic hakki degil.
- **Tavanli** cunku "asiri major fark olmasin" - sinir `data/passives.json`
  icinde, kodda degil.
- **Dogrusal** cunku XP egrisi zaten sona yigilmis; ustune azalan getiri
  koymak ayni freni iki kere cekmek olurdu.

Tavan secerken **%10-25** bandi "hissedilir ama belirleyici degil"dir.
%40+ bir pasif, bir seviye farkinin yerini tutmaya baslar.

Ayni etkiyi birden fazla ugras besleyebilir - degerler **toplanir**,
carpilmaz. Carpim olsaydi iki kucuk bonus beklenmedik sekilde buyurdu.

**PASIFLER ETKI DEGILDIR.** Karakter penceresindeki buff/debuff listesine
girmezler - orasi "su an basima gelen sey" listesi. Pasif kalicidir ve
ugrasin bir ozelligidir; **ugras menusunde ugrasin uzerine gelince**
gorunur - **sadece su anki degeriyle** ("%7").

**Tavan oyuncuya gosterilmez ve yollanmaz.** Pasifin nereye varacagini
bilmeden yukselmeli; gosterilmeyen bir sayiyi yollamak da "aslinda
ogrenilebilir" bir sizinti olurdu.

Istisna: hareketi etkileyen pasif **stat hattina** girer (`moveSpeed`
sayisina eklenir). Etki olarak degil SAYI olarak - cunku istemci de ayni
hizi tahmin etmek zorunda, yoksa lastik bantlanma olur.

### ZIRH SINIFLARI

`defense` ugrasi **uce bolundu**. Tek bir savunma seviyesi ne giydiginden
bagimsiz ayni seyi veriyordu; oysa zirhin agirligi bir SECIM olmali.

ESO modeli: **hafif = kumas, orta = deri, agir = celik.**

| Sinif | Malzeme | Kimlik | Ugras |
|---|---|---|---|
| **hafif** | keten, yun, kumas | hizini ve takatini korursun | `light_armor` |
| **orta** | deri | darbe savusturma sansi (dodge) | `medium_armor` |
| **agir** | demir, celik, plaka | gelen hasar kirilir, agirsin | `heavy_armor` |

**Kalkan zirh degil silahtir** (ESO'da da "Tek El ve Kalkan" hattidir):
sinifi yoktur, giydigin takimin sinifini belirlemeye karismaz.

Ucu de AYNI yoldan kazanilir: **DAYAK YIYEREK**. XP miktari yenen hasarla
orantili, yani hafif zirh daha cok yer ve daha hizli ogretir; agir korur
ama yavas ogretir. Denge kendiliginden kuruluyor.

Ciplakken hicbir sey ogrenilmez.

**Sinif, giydigin takimin COGUNLUGUDUR** (`shared/armor.js`). Karisik
giyeni cezalandirmak yerine "neye yakinsan osun"; esitlikte HAFIF sayilir
cunku oyuncunun lehinedir (hafifin bonusu en kucugu).

Zirh sinifi pasifi **sadece o sinifi giyiyorken** sayilir - agir zirh
ugrasini yukseltip kumas giyerek hasar kirmak olmaz.

### Savas XP'sini SILAH belirler

Once `mob.def.xpSkill || skillId` idi: kargayi kilicla oldurunce
**okculuk** kazaniyordun, cunku karganin tanimi oyle diyordu. Salladigin
seyde ustalasirsin; mob'un ne oldugu bunu degistirmez. `xpSkill` alani
veriden tamamen kaldirildi.

---

## 36. Esya ipucu kutusu ve ag trafigi

### ESYA IPUCU

Slotun uzerine gelince kutu cikar: kalite renginde ad, kademe, kusanma
yeri, zirh sinifi, statlar, deger - ve en altta **SURE CUBUGU**.

Tarayicinin kendi `title` ipucu tek satirlik duz yazidir: kalite rengi
gosteremez, statlari ayiramaz ve en onemlisi cubuk cizemez. "Mesalem daha
ne kadar yanar" sorusuna en hizli cevap bir cubuktur, bir satir metin
degil.

**Cubuk rengi dolulukten SUREKLI turetilir** (`hsl(oran x 120, ...)`):
dolu yesil, yarida sari, bosalirken kirmizi. Basamakli olsaydi
(yesil/sari/kirmizi) oyuncu esigin hangi tarafinda oldugunu kestiremezdi.

**Cubugun paydasi SUNUCUDAN gelir** (`durMax`). Uc ayri kaynak ayni
`durability` alanini kullaniyor:

| Esya | Tavan | Gosterim |
|---|---|---|
| alet | `tool.durability` x **iscilik carpani** | `Dayaniklilik 180 / 220` |
| mesale | `light.burnSec` | `Yanma suresi 4:05` |
| kova | `water.uses` | `Su 5 / 8 sulama` |

Iscilik carpani sunucuda hesaplandigi icin istemci "usta isi baltanin
tavani ne" sorusunu kendi cevaplayamaz. Tavan gelmiyorsa cubuk **hic
cizilmez** - yanlis payda ile cizmektense cizmemek dogru.

Dinleyici slot basina **bir kere** baglanir (`_tipBagli`): slotlar her
tazelemede yeniden dolduruluyor, her seferinde eklenirse dinleyiciler
yigilirdi.

### AG TRAFIGI

Oyuncu basina saniyede kac bayt, tick suresi kadar onemli bir sayidir:
tick 0.25 ms olsa da her oyuncuya 50 KB/sn yolluyorsan yuz oyuncuyu
tasiyamazsin. `/status` ucu artik bunu **tur bazinda** bildiriyor -
olcemedigin seyi iyilestiremezsin.

Uc israf bulundu ve kapatildi:

| Israf | Cozum | Kazanc |
|---|---|---|
| Bos sahneler de snapshot kuruyordu | izleyeni olmayan sahne paket kurmaz | tick **0.54 -> 0.25 ms** |
| `self` her snapshot'ta gidiyordu | sadece DEGISINCE | mesaj **20 -> 6 /sn** |
| Uzak entity konumu ondalikti | tam sayi | bant **-%30** |

Oyuncunun KENDI konumu ondalik kaldi (`rSelf`): tahmin uzlastirmasi ona
bakiyor, tam sayiya yuvarlansaydi istemci her pakette yarim pikselllik bir
"hata" gorup surekli duzeltirdi.

**Kalan yuk mesaja degil MOB HAREKETINE ait** (~3.4 KB/sn, tek oyuncu).
Ilgi alani 3x3 chunk = 1536x1536 px, ekranda gorunen ~400x225 px - alan
olarak 26 kat fazla. Ama chunk yaricapi 1, buyuk ekranda entity'lerin
kenardan "pat" diye belirmemesi icin gereken MINIMUM: 512 px'lik guvence,
960 px genisligindeki bir gorusun yarisini ancak karsiliyor. Yani bu
fazlalik israf degil, marj.

---

## 37. Zirh kademeleri, iki elli silah ve cephane (BLOK V)

### AGIR ZIRH: UC KADEME, TEK KALIP

Zirh sinifi (hafif / orta / agir) ne giydiginin TURUNU soyler; kademe
(bakir / demir / celik) NE KADAR iyi oldugunu. Ikisi bagimsiz:

| | bas | govde | bacak | ayak | el | toplam |
|---|---|---|---|---|---|---|
| bakir | 3 | 6 | 4 | 3 | 2 | **18** |
| demir | 5 | 9 | 7 | 4 | 3 | **28** |
| celik | 7 | 13 | 10 | 6 | 4 | **40** |

Emilim `100/(100+zirh*6)`: tam takim sirasiyla gelen hasarin %52, %63 ve
%71'ini kirar. Ustune agir zirh pasifi (Siper, 50. seviyede %18) biner.

**Bedeli AGIRLIK.** Celik takim ~20 kg, tasima kapasitesinin (120 kg)
altida biri. Ayri bir "agir zirh yavaslatir" kurali YAZILMADI - tasima
sistemi zaten var, ikinci bir ceza ayni seyi iki kere yapmak olurdu.

**Yeni bir kademe eklemek** (ornegin gumus): `data/items.json` icine bes
satir (`*_silver`, `armorClass: "heavy"`), `data/recipes.json` icine bes
tarif, `tools/gen-placeholder-assets.js` icindeki `ARMOR_PALETTE`'e bir
renk. Ikon adlari `"sekil:malzeme"` biciminde yazilir (`helmet:silver`) -
kalip bir kere cizilir, palet degisir. Kod degismez.

### IKI ELLI SILAH

`data/items.json` icinde `"twoHanded": true`. Iki yonu de sunucuda:

- Iki elli silah kusanirken **sol el bosaltilir** (cantada yer yoksa
  kusanma hic olmaz - esyayi ucurmaktansa "yer yok" demek dogru).
- Iki elli silah takiliyken **sol ele bir sey takilamaz**. Reddediliyor,
  sessizce silah elden alinmiyor: oyuncunun istemedigi bir sey yapmak
  en kotu cozumdur.

Denge kurali: iki elli silah, ayni kademedeki tek elliden **daha sert**
vurmali (vurus araligi zaten daha uzun, ustelik kalkan hakkini
birakiyorsun). Test bunu her kademede kontrol ediyor.

### CEPHANE (OK)

Ok bastan beri vardi ama hicbir sey yapmiyordu: uretiliyor, kusaniliyor,
atilmiyordu. Kural artik su:

- **Sol el okun TURUNU soyler, oklar CANTADAN gider.** Kusanma yigindan
  tek parca alir (mesaleyle ayni kural), o yuzden sol elde her zaman bir
  ok durur. Cantadaki ayni turden yigin bitince sol eldeki son ok atilir
  ve yay susar.
- **Okun hasari SADECE yayla sayilir** (`shared/stats.js`). Elinde ok
  tutan kilicli oyuncunun kilici sertlesmez - ok yaydan atilan seydir.
- Kontrol menzilden SONRA yapilir: uzaktaki hedefe bosuna basan oyuncunun
  oku eksilmez.

Yeni ok eklemek: `category: "ammo"`, `equip: "offhand"`, `stats.damage`.
Kod degismez.

### YENI CANLI VE NODE: NEYE DIKKAT

`data/mobs.json` ve `data/resource_nodes.json` yeterli, ama iki tuzak var:

1. **Yerlestirme.** Kati bir spawn (carpisma kutusu olan node ya da mob)
   bir gecit/kapi agzina konursa oyuncu iceri giremez. `npm test` bunu
   yakaliyor (mobs testi 13) - koydugun her noktayi tek tek soyler.
2. **Silueti FARKLI olsun.** Domuz yaban domuzunun yarisi kadar ve pembe;
   koyunun kafasi ve bacaklari yun kutlesinden TASAR. Ilk denemede koyun
   duz bir daireydi - uzaktan beyaz bir yumaktan ibaretti.

### EKININ OLGUN RENGI

`data/crops.json` -> `ripeColor: [r,g,b]`. Once uretici kodunda "havuc ise
turuncu" yaziyordu; her yeni ekin o dosyaya bir satir daha ekletirdi.
Yazmazsan bugdayin sarisi kullanilir.

### "BU ESYA NEREDEN ALINIR?" - TEST

`tests/content.test.mjs` bir grafik yuruyor: kaynak node'lari, canli
ganimeti, NPC dukkanlari ve ekinlerden basliyor, tarifleri uyguluyor,
yeni bir sey uretilemez olana kadar donuyor. Sonunda **ulasilamayan**
esyalari sayiyor.

Bir esyayi bilerek ulasilamaz birakiyorsan testteki `BILINEN_EKSIK`
listesine SEBEBIYLE yazacaksin. Liste bos kalmasi gereken bir yer degil;
sessizce buyumemesi gereken bir yer. Bir madde duzelirse test onu da
soyluyor ("artik ele geciyor, listeden cikar").

---

## 38. Balikcilik: olta yeri (node), "her suya olta" degil

Balikcilik uzun sure yarim durdu: ugras menude vardi, olta uretilebiliyordu,
`fish_river` tanimliydi - ama suya oltayi atacak hicbir sey yoktu.

### NEDEN NODE

Iki yol vardi ve haritanin kendisi karari verdi:

| | Meadowbrook | Sisli Bataklik |
|---|---|---|
| Kiyiya degen **sig** su | 274 kare | 532 kare |
| Karaya 2 kare mesafedeki **derin** su | **6 kare** | 202 kare |

"Sadece derin suya olta atilir" kurali baslangic haritasinda **alti**
noktaya dusuyordu: nehrin derini ortada kaliyor, kiyidan erisilmiyor. Yani
tile yolu secilseydi kural "kiyidan **suya**" olmak zorundaydi.

Node secildi cunku toplama sisteminin verdigi her sey BEDAVAYA geliyor:

- olta zorunlulugu (`tool: "rod"`), seviye kapisi, seviyeye gore kisalan sure
- XP, bonus urun, kullanim sayisi, respawn
- alet asinmasi ve "baskasi bu node'u kullaniyor" kilidi

Tile yolu bunlarin hepsini yeniden yazmayi ve ustune **yeni bir fren icat
etmeyi** gerektirirdi: kiyi sonsuz oldugu icin balik da sonsuz olurdu
(yem tuketimi, bekleme suresi ya da azalan verim). Bir mekanik yerine iki
mekanik.

### YERLESIM KURALI

Su **KATI** - oyuncu suya giremez. O yuzden nokta:

1. bir **su** karesine konur (sig olabilir, derin olabilir),
2. o karenin en az bir komsusu **yurunebilir** olmali,
3. kiyidaki oyuncu `INTERACT_RANGE + 6` = **34 px** icinde kalmali.

Cizim (yayilan halka, kabarcik, balik golgesi) suyun ustunde yari saydam durur
ve oynar; kurallari bolum 45'te.

Node'un ayak noktasi tile'in alt-ortasi oldugu icin komsu karede duran
oyuncu 16 px uzakta olur - rahatca menzilde. `tests/content.test.mjs`
(19d) her noktayi tek tek yuruyup bunu dogruluyor; karaya konmus ya da
kiyidan erisilmeyen bir nokta testi kaldiriyor.

Noktalar `server/game/spawns.js` -> `EXTRA_SPAWNS` icinde; komur
damarlari, koyun surusu ve kovanlarla ayni yerde. Haritayi yeniden
uretmek gerekmiyor.

### BALIK YERE GORE DEGISIR

| Nokta | Ugras sv. | Cikanlar |
|---|---|---|
| Nehir Olta Yeri (Meadowbrook) | 1 | Nehir Baligi, %18 Sazan |
| Bataklik Olta Yeri (Sisli Bataklik) | 8 | Yilan Baligi, %35 Nehir Baligi |

Komurun Tasli Gecit'te bol olmasiyla ayni fikir: balikci once nehirde
ogrenir, sonra puskurtenlerin arasina girer.

**Her baligin bir pisirme yolu var** (test 19f): nehir baligi izgaraya,
sazan ve yilan baligi corbaya gider. Corbanin iki tarifi ayni ciktiyi
verir - tahtanin mese ve cam yolu gibi. Pisirilemeyen bir balik sadece
satilik mal olurdu.

### YENI OLTA YERI EKLEMEK

`data/resource_nodes.json`'a bir satir (`skill: "fishing"`, `tool: "rod"`),
`EXTRA_SPAWNS`'a koordinatlar, bir de sprite. Sprite SUYUN uzerinde
duracagi icin mavi zemine karsi okunakli olmali: yesil bir bitki silueti
degil, **su halkasi + kabarcik + balik golgesi**, yari saydam (bolum 45).
Kod degismez.

---

## 39. Golgeli isik: isik duvardan, kayadan, agac govdesinden gecmez (BLOK W)

Eskiden her isik kaynagi karanlik maskesinde **duz bir daire** deliyordu:
duvarin arkasi da aydinlaniyor, ormanda agaclarin golgesi yoktu. Simdi
isik noktasindan cevreye 128 isin atilir; isin **opak** bir kareye
carpinca durur. Kalan noktalar birlestirilince **gorus cokgeni** cikar -
isigin gercekten ulastigi alan. Isigin noktali resmi (bolum 25, DITHERING)
o cokgenle kirpilarak (`clip`) basilir.

### NE OPAK, NE DEGIL - iki kural, iki dosya

| | Yol keser mi | Isigi keser mi | Kural |
|---|---|---|---|
| Duvar, kaya, cit, harita kenari | evet | **evet** | `tiledMap.opaque` |
| Su | evet | **hayir** | `shared/tiles.js` -> `lightPassesTile` |
| Agac govdesi, yapi, istasyon, stand | evet | **evet** | `shared/collision.js` -> `occludesLight` |
| Canli (domuz, koyun, oyuncu) | evet* | **hayir** | ayni |

\* oyuncu haric.

Carpisma ile isik gecirmezlik ayni sey degil: nehir kiyisindaki mesale suyu
aydinlatmali; yuruyen domuzun arkasinda kayan bir karanlik hem tuhaf
gorunur hem her karede yeniden hesap ister.

### IKI TARAF AYNI GOLGEYI GORUR

`shared/shadow.js` hem istemcide hem sunucuda kosar:

- **Istemci** cokgeni cizer (`renderer._punchLight`).
- **Sunucu** "isikta miyim" sorusuna (gece cezasi, `_refreshDarkness`)
  isiktan oyuncuya **tek isin** atarak cevap verir. Menzilde olmak yetmez,
  isik sana **ulasmali**. Yoksa oyuncu duvarin arkasinda zifiri karanlikta
  durur ama sunucu "mesalenin dibindesin" der - gordugun ile cezan ayrisir.

Sunucu maliyeti: aday isik basina en fazla 8-9 kare okumasi, yarim
saniyede bir. Isin ancak mesafe tutunca atilir; uzak isiklar bedava elenir.
Kendi mesalen icin isin atilmaz - kendine hep ulasirsin.

### OPTIMIZASYON: ONBELLEK

Isinlar her karede yeniden atilmaz. Cokgen sadece su ucunden biri
degisince hesaplanir:

1. isik **yer degistirdi** (elde tutulan mesale - piksel basina bir kere,
   ayni pikselde dururken hic),
2. **yaricapi degisti** (hava),
3. **engeller degisti** - `collider.version`. Her opak engel eklenip
   cikarilinca artar; canli engeller artirmaz.

Sokak mesalesi boylece oyun boyunca **bir kere** hesaplanir - oyuncu yanina
bir cit kurana kadar. Olcum (tarayicida, 60 agac govdesi arasinda, en genis
yaricap): isik basina **0.36 ms** (kare cozunurluklu ilk surumde 0.07 idi;
piksel hassasiyeti ve kose isinlari bedeli bu). Yuruyen bir mesale icin
kare basina bir hesap - telefonda bile kare butcesinin icinde.

**DURAN ISIGIN RESMI DE SAKLANIR (`isikResmi.js` `IsikDeposu`).** Her isigi her
karede cokgenle kirpmak pahalidir: dithering denemesi bu yuzden geceyi dortte
bir yavaslatti. Duran isigin kirpilmis iki resmi (noktali, puruzsuz) bir kez
hazirlanir, karede isik basina iki kopya kalir. Golge kaydi degisince (yer,
yaricap, golge) resim de yenilenir; uzakta bir agac kesilince degil. Elde
tasinan mesale yururken kirpilarak cizilir, 0.3 saniye durunca o da saklanir.
Tavan 64 isik (`DEPO_TAVANI`; isik basina ~0.4 MB): bir ekrana en cok 47 harita
isigi sigiyor. Tavan dolunca en uzun suredir gorunmeyenin yeri kullanilir.

### IKI TUR ENGEL, IKI COZUNURLUK

| Engel | Yontem | Hassasiyet |
|---|---|---|
| Harita (duvar, kaya, cit, kenar) | kare kare izgara yuruyusu (Amanatides-Woo) | kare kenari - duvarlar zaten kare |
| Entity kutusu (agac govdesi, tezgah, yapi) | isin-dikdortgen analitik kesisim (slab) | **piksel** - govde 10 px ise golgesi 10 px |

Ilk surumde kutular da kareye yuvarlaniyordu ve ormandaki her govde 16 px
genisliginde kaba bir golge dusuruyordu. Kullanicinin "sprite'in saydam
pikselinden isik gecse?" sorusunun cevabi bu: golge sprite'tan degil AYAK
IZINDEN gelir (tepe havada, isik altindan gecer), ama ayak izi artik tam
olcusunde.

**Kose isinlari:** 128 esit aralikli isina ek olarak her yakin kutunun dort
kosesine ikiser isin (bir tutam once, bir tutam sonra). Ince bir govdenin
golgesi iki isin arasinda kaybolmaz, kenari tam koseden gecer.

**Acisal kovalar:** her kutu isiktan bakinca bir aci araligi kaplar; isin
sadece kendi acisindaki kutulari sinar. Sik ormanda (60 govde, en genis
isik) isik basina 0.36 ms - kovasiz 0.72 idi. Statik isiklar zaten
onbellekte; bu sayi sadece yuruyen mesale icin, piksel basina bir kere.

### ON YUZ KURALI: her sprite, ayaginin dibindeki zeminin isigini alir

Hafif egik bakista sprite **dikey bir tabela**, golge ise **zemine** duser.
Isin ayak izinin yakin kenarinda durunca nesne kendi golgesinin icinde
kaliyordu: onunde mesale yanan agac karanlik bir leke, ev karanlik bir
duvardi.

**Ilk deneme yanlisti:** "alttan giren isin duvar karesinin icinden gecip
uzak kenarda dursun." Duvarlarda **kare kare kirik golgeler** birakti (her
isin baska bir kareden cikiyor), catilari da aydinlatti. Kullanici uc
sikayetle geldi: kutu kutu gorunum, kirik golgeler, aydinlik cati. Ucu de
ayni kokten: yuz aydinlatmasi isinin isi degil.

**Dogrusu:** yuzun isigi = tabaninin hemen onundeki **zemin satirinin**
isigi. O satir zaten SUREKLI (cokgenden geliyor, kare kare degil), butun
isiklarin toplami ve gorunurlugu icinde tasiyor. Isik arkadaysa on satir
golgede, yuz de. Yapilan tek sey o bir pikselli seridi sprite'in ustune
dikey olarak surmek ve sprite'in alfa kanaliyla maskelemek
(`renderer._drawLitFaces`):

1. **Siluet** <- her sprite oldugu gibi cizilir.
2. **Yuz** <- taban seridi sprite boyuna gerdirilir, siluete hapsedilir. Cati
   (maskede kirmizi) seridin ORTALAMASINI duz alir (asagida, YUZEY MASKESI).
   Serit isik maskesinin NOKTASIZ ikizinden okunur (`renderer._duzPerde`):
   noktali satir gerilince yuzde dikey cizgi olurdu. Ikiz, maskeden
   kopyalanmaz (pahali okuma), kendi perdesini boyar; ekranda isik yoksa
   kurulmaz.
3. Arkadan one, kat kat: maske -= siluet, maske += yuz. Saydam
   piksellerden gorunen arkadaki zemin kendi golgesinde kalir - saydam piksel
   isigi **pencere** olarak geciriyor, golge kaynagi olarak degil.

**KENDI GOLGESINDE KALAN NESNE (`shared/nesne.js` `yuzOnu`).** Serit ayagin bir
piksel altindan okunur. Harita nesnesinin tabani ise KARO olarak isik keser
(cadir ve kapi direginde karonun tamami; kuyuda kismi karo, yalniz seridi):
ayak karonun ortasina duserse o satir nesnenin kendi golgesinde kalir, atesin
dibindeki cadir simsiyah olurdu. O zaman serit karonun
altindaki ilk satirdan okunur. Nesneyi Tiled'da karoya hizalamak gerekmez.

**HIZ KURALI (`client/js/render/yuzSayfasi.js`):** karenin butun sprite'lari
once ORTAK SAYFALARA cizilir, sonra sayfadan topluca maskeye kopyalanir.
Once butun cizimler, sonra butun kopyalar - araya karistirma.
Az once degismis bir tuvali `drawImage` kaynagi yapmak tarayiciya o ana
kadarki cizimi bitirtir (300-400 us; degismemis kaynakta ~4 us). Eskiden tek
kucuk tuval her parcada cizilip hemen okunuyordu: karede ~480 kere, gece ve
kotu havada (perde o zaman acilir) FPS 144'ten 3-8'e dusuyordu. Ayni ders her
yeni tuval isi icin gecerli. Iki kucuk kural daha: sayfa gerektigi kadar uzun
tutulur (sayfa isleri butun tuvali boyar) ve birbirine degmeyen parcalar ayni
KATTA toplanir (`katlar`; parca basina cizim kipi degistirmek ekran kartini
yavaslatir). Test sure degil SAYI olcer: `tests/yuz-hizi.test.mjs`.

**KAT BASINA BIR KOPYA (2026-12-17).** Sayfada her sprite EKRANDAKI yerinde
durur; bir katin sprite'lari (birbirine degmezler) sayfada bir yatay BANT olur
ve bant maskeye TEK kopyayla doner. Eskiden her sprite kendi hucresindeydi ve
tek tek kopyalaniyordu: kasabada karede ~170 kopya. Ekran karti cizim basina
da oder - o kopyalar gece karesinin dortte birini yiyordu. Bantla gece kasaba
ve ormanda kare %8-16, 100 oyuncuda %16 hizli (ayni sayfada eski ve yeni sirayla
olculdu). Bant, parcalarinin TAM kutusu kadardir: ekrandan tasan sprite komsu
banda girmez. Yeni bir yuz isi eklerken sprite basina maskeye cizim EKLEME:
ayni bantta yap.

**HAFIF KARANLIKTA GECE ISI YOK (`client/js/canli/gece.js` `geceGucu`).** Perde isik
0.98'in altina inince acilir, ama isik delikleri, on yuz isigi, pencere ve fener
parlamasi disarida ancak **0.85'in altinda** baslar, 0.75'te tam guce varir. Gunduz
yagmuru (0.92) ve sisi (0.86) yalniz perdeyi alir: fener isigi o kadar aydinlikta
secilmiyor, ama butun gecenin bedeli odeniyordu (karede 386 yerine 1550 cizim).
Gunduz firtinasi (0.70) tam calisir. Ic mekanda bu kural yoktur: oranin sabit
isigi 0.82, kural uygulansa ocak ve lambalar sonerdi. Yeni bir hava turune
`lightMult` verirken 0.85'i unutma: altina inen hava gece kadar pahalidir.

**Kimler:** harita yuzleri ve dik duran butun entity'ler - agac, tezgah, yapi,
canli, oyuncu. Canli da bir tabeladir: duvarin dibinde duran oyuncunun kafasi,
ekranda arkadaki duvarin golgesine denk geldi diye kararmasin. **Yerdeki cicek,
ot ve saz girmez:** `taban` ozelligi olmayan (ustunden yurunen) ve 18 px'i
gecmeyen sus zemin sayilir, altindaki yerin isigini alir (`YER_SUSU_BOY`). Parsel kazigi (14 px) da boyledir.
Yeni bir sus dik duruyorsa Tiled'da ona `taban` ver.

**Harita yuzleri** `shared/tiles.js` -> `tileIsFace`: `wall_stone`,
`wall_wood`, `cliff_face`, `fence_h`, `fence_v`. Ayni sutunda alt alta
duran yuz tile'lari bir DIZI; dizinin tabani en alttaki yuzun alt kenari
(`tilemap.faceRuns`). **Catilar ve duvar ustleri** (`wall_stone_top`,
`roof_*`, `cliff_top`) yuz DEGIL: yatay yuzeye yerdeki isik dusmez,
karanlik kalirlar. Yeni bir duvar tile'i eklersen listeye yaz, yoksa
karanlik kalir.

**Ornekleme genisligi** entity'de AYAK IZI (carpisma kutusu) genisligi,
sprite'a yatay gerdirilir. **Tacli agac haric** (resmi tabaninin en az iki
kati genis): tepesi 32 px, govdesi 10 px. Govdenin onundeki o 10 px, mesale
arkadayken govdenin kendi golgesidir; agac aydinlik cimende simsiyah
duruyordu. Tacli agac govdesinin iki yanindaki dort noktanin (ikisi ayagin
onunde, ikisi 14 px arkasinda) ortalamasini duz alir: `renderer.js` ->
`TAC_ORANI`, `TAC_ARKA`.


### YUZEY MASKESI (W3): sanatci hangi pikselin hangi yuz oldugunu soyler

Yuzu serit aydinlatir; serit pencereyi ve alevi de karartirdi. Hangi
pikselin kendi isigi oldugunu kod tahmin etmesin diye maske: `X.png` yaninda
ayni boyutta `X.yuzey.png`, dort-bes duz renk (`shared/surface.js`, tolerans
YOK - tam deger, alfa 255):

| renk | sinif | gece ne olur |
|---|---|---|
| bos / baska | on yuz | ayaginin dibindeki zeminin isigi |
| 255,0,0 | ust / yatay | sprite'ta seridin ORTALAMASI, duz (cati, agac tepesi - asagida); tileset'te tamami kirmizi tile ZEMINDIR |
| 0,255,0 / 0,0,255 | sol / sag yuz | on yuzle ayni |
| 255,255,255 | kendi isigi | hep aydinlik (pencere, alev) |

Yeni sprite icin boyaman gereken renkler BEYAZ ve KIRMIZI (catisi, tepesi varsa).
Kapatma: `data/lights.json` -> `surfaces.enabled: false` (pencere ve alev de kararir).

**CATI DUZ ISIK ALIR (2026-12-17, kullanici bildirdi).** Serit sprite boyuna
DIKINE gerilir: isigin ucu ya da bir golge kenari seridin ortasina
duserse cati ve agac tepesi boyunca keskin dikey isik cizgisi kalirdi. Kirmizi
pikseller artik seridin birkac noktasinin (her 24 px'te bir, 2-4 nokta)
ortalamasini duz alir; duvarlar seridi eskisi gibi tasir. Iki yol
(`assets.js surfaceSplit` -> `catiSatir`):
- **Bant:** cati sprite'in ustunde duz bir bantsa (son kirmizi satirin ustunde
  kirmizi olmayan duvar en cok 3 satir asagi iniyorsa - sacak, oluk) ust satirlar
  ortalamayi, alttakiler seridi alir. Ek hucre yok: agaclar, tezgahlar, cogu bina.
- **Kendi hucresi:** yaninda cati hizasini asip inen duvar varsa (kale kuleleri,
  demircinin yan duvari, ocak, kapi, maden) cati sayfada ayri hucrede; bant duvari
  ikiye bolerdi.
Yalniz serit bir isigin dairesine degiyorsa yapilir: degmiyorsa
serit duz perdedir, gerilmesi cizgi birakmaz. Bir sayfa (sprite + kareleri) tek
karar alir: bir karenin duvari cati hizasini asarsa butun sayfa kendi hucresine gecer.

**Yone ve yukseklige gore karartma KALKTI (2026-12-15, kullanici karari).**
Eskiden isik hangi yandaysa o kenar yanar, agac tepesi ve cati yukari ciktikca
kararirdi (`wrap`, `topFade`, `directionShares`). ddee3bf'ten (2026-09-23)
beri ekranda etkisizdi: karanlik `source-atop` ile suruluyordu, o kip alfaya
dokunmaz, rengi de perdeyle ayniydi - ama her karede hesaplaniyordu. Calisir
hale getirilince catilar ve agac tepeleri simsiyah oluyordu; kullanici bugunku
goruntuyu secti. Geri istenirse once bunu dusun, sonra git gecmisine bak.

**Maske sadece** node, istasyon, yapi (tarla haric), pazar standi, tabela
ve tileset icin aranir (`assets.js buildMaskManifest`). Canli ve oyuncu
tabeladir - on yuz. Maske yoksa 404 normal, sprite on yuz sayilir;
**boyanmamis sanat hicbir seyi bozmaz.** Olcusu uymayan maske uyariyla
yok sayilir.

**Tileset:** `crocus_terrain.yuzey.png`. Zemin, su, cati, duvar ustu
kirmizi (yatay); duvar onu, ucurum yuzu, cit bos. Sadece-yatay tile hicbir
silueta girmez: cit araligindan gorunen cimen zemin isigini korur. Maske
yoksa `tileIsFace` isim listesi (W2) calisir; test 43 ikisinin uyumlu
oldugunu denetler.

**Placeholder maskeleri** `tools/gen-placeholder-assets.js` siluetten
tahmin eder (ust %30 kirmizi, yan %25 yesil/mavi, 10 px'ten alcak sey
tamamen kirmizi, alev renkleri beyaz) ve var olan maskeyi EZMEZ. Gercek
sanatci maskeyi kendisi boyar; format ayni, kod degismez.

Test: `tests/surface.test.mjs`, goruntu ve hiz `tests/yuz-hizi.test.mjs`.

### GOLGE IZI (W4): isigi TAM OLARAK nerede keser?

W'de golge izi = **carpisma kutusuydu**. Yani tek bir kutu ve yurumeyle ayni
sey: meseyi golgede inceltmek istersen yurume kutusu da inceliyordu, citin
iki diregi arasindan isik gecirmenin yolu yoktu, carpismasi olmayan bir cali
hic golge dusuremiyordu. Haritada ise her kati kare TUM 16x16'siyla
kesiyordu - icinden baktigin bir cit, dolu bir duvar kadar karanlik
biraktiyordu.

**Entity'de** tanima `shadow` alani eklenir (`collision`'in yaninda). Yazimi
satir satir CIZIM - ayrintisi asagida (W5):

```json
"collision": { "w": 10, "h": 8 },                          yurume
"shadow":    ["###.......###"]                             citin iki diregi,
                                                           arasindan isik gecer
"shadow":    []                                            hic golge dusurmez
```

**Alan yoksa carpisma kutusu kullanilir - hicbir sey yazmazsan eski davranis
surer.** Kural `shared/collision.js -> shadowRectsFor`; iki taraf da orayi
okur.

> DIKKAT, IKI AYRI ALAN: `shadowBlob: false` sprite'in altindaki dekoratif
> LEKEYI kapatir (eskiden adi `shadow` idi, cakismasin diye degisti);
> `shadow` ise isigin kesildigi yer.

**Haritada** `data/tile_shadows.json`, tile adi -> 16x16 cizim (karenin
kendisi; ornek dosyada `fence_h`, `fence_v`).

**Sadece istisnalar yazilir**: listede olmayan kati kare bugunku gibi tum
karesiyle keser, dosya bos da olabilir. Yan yana duran ayni tile'lar TEK
dikdortgende birlestirilir (parca kare kenarina degiyorsa) - uzun cit sirasi
tek golge olur, yoksa her kare gorus cokgenine sekiz kose isini eklerdi.
Bunun icin tile adi artik EN USTTEKI katmandan okunuyor: duvar ve cit decor
katmanindadir, zemin katmanina bakmak "cit" diyemezdi.

**Agac govdeleri istisna:** Tiled nesnesi olan agacin izi `data/tile_shadows.json`'dan degil, nesnenin
kendi `taban` kutusundan gelir (`shared/tiledMap.js` `govdeSeritleri`). Boylece golge, agac karonun
neresinde durursa dursun govdenin dibinden baslar.

**Can cubugu karanligi ele vermez:** yarali canavarin cubugu, canavarin durdugu yerin isigi kadar
gorunur (`renderer.js` `_secilme`); zifiri karanlikta hic cizilmez.

**Ayarlarken gozle bak:** `F3` artik iki sey ciziyor - MAVI carpisma kutusu
("nereden yurunmez"), SARI golge izi ("isigi nerede keser"). Sayilari
korlemesine denemek yerine oyunda acip bakarsin.

### GOLGE IZI CIZIMI (W5): koordinat yerine resim

Kullanici: "golge kodlarini alttan satir satir yapsak". Koordinat listesi
yerine izi DOGRUDAN CIZERSIN - `#` isigi keser, `.` gecirir:

```json
"shadow": [
  ".####.",
  "######",
  "######",
  "######",
  ".####."
]
```

- **Entity:** EN ALT satir ayak satiri, satirin ORTASI ayak noktasi. Izi
  yukari kaydirmak icin alta bos (`....`) satir, yana kaydirmak icin bir
  yana `.` eklenir. Boyut serbest.
- **Tile** (`data/tile_shadows.json`): TAM 16 satir x 16 sutun, karenin
  kendisi. Olcusu tutmazsa yok sayilir ve kare TAM kapatir - yanlis
  cizilmis bir cit isik sizdirmasin.
- Satirlar ayni uzunlukta olmali; `tests/shadow.test.mjs` (68) butun veri
  dosyalarini tarar.
- **TEK YAZIM.** W4'un `{ x, y, w, h }` listesi KALDIRILDI - kullanici:
  "isimiz kalmadiysa niye kaldirmiyoruz". Ayni seyi soylemenin iki yolu
  olmasin. Yine de yazilirsa uyari basilir ve HIC YAZILMAMIS gibi davranilir
  (entity carpisma kutusu, tile tam kare) - sessizce golgesiz kalmaz. Test
  68 veride kalmis eski yazimi yakalar.
- Buyuk seyler (bina) icin cizim uzun olurdu; ama onlar zaten bir sey
  yazmaz, carpisma kutusu yeter.

**Neden yuvarlak kutuk?** Kare, isigin yonune gore farkli kalinlikta golge
atar: 5x5 kare onden 5 px, capraz isikta KOSEGENI 7 px (%40 kalin). Koseleri
kesik iz her yonden ~5 px.

**Maliyet:** ayni sutunlardaki ardisik satirlar TEK dikdortgen olur
(`shared/collision.js -> shadowDrawingRuns`) - yuvarlak kutuk 5 degil 3
parca. Olculdu (2026-09-24, meadowbrook'un en sik yeri, 132 px'te 22 agac):
istemcide isik basina 0.07 -> 0.14 ms; sunucuda oyuncu basina "isikta
miyim" kontrolu 34 -> 37 mikrosaniye (yarim saniyede bir). Ikisi de ihmal
edilebilir.

### KAPATMA DUGMESI

`data/lights.json` -> `"shadows": false` = **eski sistem** geri gelir: her
isik duz bir daire, sunucu sadece menzile bakar. Istemci ve sunucu ayni
bayragi okur; kod degismez. Kullanici: "begenmezsem eskiye doneriz."
`"surfaces": { "enabled": false }` ise sadece W3'u kapatir: golge kalir,
pencere ve alevlerin kendi isigi soner (W2).

### GECEYI BEKLEMEDEN SINAMAK

`npm run dev:night` - sunucu ~21:50'de baslar (`config/night.env` ->
`START_TOD`), ayri portta (8098) ve ayri veritabaninda; senin 8080'deki
oyununa dokunmaz. Gun 48 dakika, gecenin gelmesini beklemek 20 dakikaydi.


### ISIGIN KENDI KARESI SAYDAM

Duvara asili mesale duvarin icinde dogar; kendi karesinde olmemeli. Isin
ilk adimdan sonra bakmaya baslar. Su an haritadaki 102 statik isigin
**hicbiri** kati bir karede degil - bu bir emniyet kemeri. Duvar ustu
isik istenirse bakilacak (kullanici: "duvarda asili isik olayina sonra
tekrar bakariz").

### KARAKTERIN KENDI HALESI: SIFIR

`data/lights.json` -> `player.aura: 0`. Kullanici karari: mesale yoksa
isik yok. Isiksiz oyuncu gece sadece perdenin altindan kalan kadarini gorur
(`renderer.js` -> `DUZ_PERDE_TAVANI` = 0.97; gece `light` 0.03, yani %3). Geri istersen sayiyi
yaz - kod degismez.

### YAN BULGU: yildirim atesinin isigi hic cizilmiyormus

Titreme tohumu `'fire123' % 89` diye hesaplaniyordu - metin, `NaN` veriyor,
yaricap `NaN` oluyor ve `arc()` sessizce hic cizmiyordu. Sunucu atesin
isigini sayiyordu, ekranda gorunmuyordu. Tohum artik metinden turetiliyor.

## 40. Arayuz ve ikonlar (gorsel yenileme 1)

Tasarim: `docs/superpowers/specs/2026-11-30-gorsel-1-arayuz-design.md`.
Canli onizleme: `docs/superpowers/specs/2026-11-30-gorsel-taslak.html`.

### Palet ve cerceve - tek yer: `client/css/style.css` `:root`

| Degisken | Renk | Ne icin |
|---|---|---|
| `--bg` / `--panel` / `--panel-2` | #1b1622 / #2b2233 / #3a2f45 | zemin, pencere, ic kutu |
| `--ink` | #140f18 | cerceve dis cizgisi, koyu yazi |
| `--text` / `--muted` | #f3e8d2 / #b3a5bf | yazi, soluk yazi |
| `--saffron` / `--saffron-dark` | #e9a93f / #9c6a2c | ana vurgu, ana dugme |
| `--crocus` / `--crocus-dark` | #a283d8 / #5d4a86 | ikinci vurgu, secili sekme |
| `--hp` / `--st` / `--hu` | #d0524a / #6fb35a / #e0a24a | can, takat, aclik cubuklari |

Cerceveler `box-shadow` halkalariyla cizilir (`--cerceve-pencere`, `-kutu`,
`-dugme`, `-dugme-ana`, `-yuva`, `-girdi`, `-girdi-odak`). Iki kural testte
(`tests/ui-gorsel.test.mjs` 16-17): **bulanik golge yok**, **yuvarlak kose yok**
(sadece 0 ya da tam daire). Kalite renkleri hala `data/quality.json`'da;
test 19 koyu pencerede okunur olduklarini (kontrast >= 4.5) olcer.

### Pencere iskeleti

`.window` yatay bosluk vermez; baslik (`header`) kenardan kenara uzanir.
Liste pencereleri (dukkan, ulasim, arazi, insa, sandik, stant, kira) icin
tek kural var: `padding: 0 14px 14px`, baslik `margin: 0 -14px 12px`.
Yeni bir liste penceresi eklersen sinifini o kurala ekle, yoksa icerik
pencerenin kenarina yapisir.

Ust bant (`#target-info`, "Meşe Ağacı — balta gerekli") yalniz hedefin ustundeki E
rozetinin soylemedigini yazar (bolum 46). Masaustunde sol ve sag ust kutularin
ARASINDA kalir (`max-width: calc(100vw - 500px)`), telefonda esya cubugunun altina
iner. Uzun ad iki satira kirilir, kutularin ustune binmez.

### Yazi tipleri - yerel, internetten cekilmez

| Dosya | Nerede | Lisans |
|---|---|---|
| `assets/fonts/pixelifysans/PixelifySans[wght].ttf` | basliklar, logo, dugme | OFL (yaninda `OFL.txt`) |
| `assets/fonts/vt323/VT323-Regular.ttf` | govde yazisi, sohbet, ipucu | OFL (yaninda `OFL.txt`) |

Ikisi de Turkce harflerin hepsini tasir (test 2: cmap'te `çğıöşüÇĞİÖŞÜ` var).
Yeni yazi tipi eklersen lisansini ayni klasore koy - depo herkese acik.

### Esya ikonu duzenlemek

Ikonlar **harf izgarasi**: 16x16, her harf bir renk.

| Dosya | Icinde |
|---|---|
| `tools/ikonlar/palet.js` | harf -> renk (K = dis cizgi, 1-9 ahsap/toprak, ...) |
| `tools/ikonlar/firca.js` | yardimcilar: `bos`, `kutu`, `cizgi`, `top`, `konturla` (dis cizgiyi kendisi cizer) |
| `tools/ikonlar/esya-1.js` | 0-33: malzeme, gida, iksir |
| `tools/ikonlar/esya-2.js` | 34-68 + alet/kilic kademeleri |
| `tools/ikonlar/esya-3.js` | 69-97 + `greatsword:steel` |
| `tools/ikonlar/hud.js` | hava (4), harita simgeleri (17), yolculuk cizgileri (64x40) |

Bir ikonu degistir, sonra:

```
npm run gen:ikonlar -- --force
```

`assets/sprites/items/items.png` (128x224), `ui/weather.png`, `ui/map_icons.png`,
`ui/line_cart.png`, `ui/line_caravan.png` yeniden yazilir. `--force` olmadan
var olan dosyaya dokunmaz (kati kural).

**Yeni esya ikonu:** `tools/item-icons.js`'teki `ITEM_ICONS` dizisinin
**SONUNA** ad ekle (sira = hucre indeksi; ortaya eklersen butun ikonlar kayar),
o adla bir izgara yaz, `data/items.json`'da esyanin `"icon"`'una yeni indeksi
koy. Test 22 izgarasi olmayan adi, test 24 bos kalan hucreyi yakalar.

### Giris ekrani manzarasi

`npm run gen:giris -- --force` -> `assets/sprites/ui/giris/`:

| Dosya | Ne |
|---|---|
| `gok.png`, `daglar.png`, `gol.png`, `tarla.png` | 320x180 katmanlar, arkadan one |
| `parcalar.png` + `parcalar.json` | hareketli parcalar: bulut, cigdem (3 kare), kus, yaprak, parilti |

`parcalar.json`'daki `_ufuk` (gol cizgisi), `_gunesX` (parlamanin yogunlastigi
yer) ve `_cicekler` (her cigdemin yeri ve turu) veridir - cizimi degistirirsen
buradan duzelt. Kim nerede duruyor hesabi `client/js/ui/girisHareket.js`'te,
cizim `client/js/ui/giris.js`'te ve **sadece drawImage** ile (kati kural 3).
Dongu sadece giris ekrani acikken doner; oyuna girince durur.

### Turkce metin kurali

Oyuncunun gordugu her yazi **Turkce harfle**: "Çanta", "Meşe Kütüğü", "akçe".
Kimlikler **ASCII** kalir: `id`, `item`, `skill`, sprite yolu, CSS secicisi,
SQL, Tiled obje/katman adi.

| Nerede | Gorunen | Kimlik |
|---|---|---|
| `data/*.json` | `name`, `text`, `desc`, `label`, `sign`, `note` | geri kalan her alan |
| `assets/maps/*.tmj` | `label`, `displayName` ozellikleri | obje/katman adlari, diger ozellikler |
| `client/`, `server/`, `shared/` | ekrana giden dizgi | anahtar, secici, dosya adi |

Testler: 30 (index.html), 32 (veri ve harita etiketleri - bilinen ASCII
kaliplari), 33 (gorunen alan DISINDA Turkce harf yok). Haritayi yeniden ureten
araclar (`gen-biomes`, `gen-indoor-scenes`, `gen-plots`, `gen-rentals`)
etiketleri Turkce yazar; yeniden uretimde ASCII geri gelmez.

`_` ile baslayan alanlar (`_comment`, `_note`...) gelistirici yorumudur, oyuncu
gormez; bu belge gibi ASCII yazilabilir.

## 41. Hesap sistemi (gorsel yenileme 2)

Tasarim: `docs/superpowers/specs/2026-12-01-gorsel-2-hesap-design.md`.
Kurulum ve gecis gunu: `docs/DEPLOYMENT.md` 2.8. Firebase SADECE kimlik icin;
karakter ve esyalar sunucunun SQLite veritabaninda.

### Iki mod ve nasil secilir

| Ayar | Ortam degiskeni | Etkisi |
|---|---|---|
| `auth.mode` (`dev` / `firebase`) | `AUTH_MODE` (dosyayi ezer) | `dev`: ad yaz gir, sadece test/yerel. `firebase`: e-posta + Firebase |
| `auth.firebase.projectId` | `FIREBASE_PROJECT_ID` | `firebase` modunda zorunlu; bos ise sunucu acilmaz |
| `auth.firebase.apiKey` / `authDomain` / `appId` | `FIREBASE_API_KEY` / `FIREBASE_AUTH_DOMAIN` / `FIREBASE_APP_ID` | tarayicinin web ayarlari (gizli degil) |
| - | `FIREBASE_TEST_KEYS` | sadece testler, sadece 127.0.0.1/localhost/::1; gercek sunucuda ASLA |

- Mantik `server/auth/ayar.js` (`kimlikAyari`, `istemciAyari`); tarayici modu ve
  web ayarlarini `GET /auth-config` ile alir.
- Belge dogrulama: `server/auth/firebaseBelge.js` (Google anahtarlari
  `max-age` kadar onbellekte, bilinmeyen `kid` icin 60 sn'de bir yeniden cekme,
  basarisiz cekmede 30 sn bekleme, 5 sn zaman asimi, 120 sn saat kaymasi payi).
- Testler, `dev-tasarim` (8097), `dev:night` (8098) `AUTH_MODE=dev` ile calisir.
  `dev-tasarim-hesap` (8095, `config/tasarim-hesap.env`) giris ekranini
  `firebase` gorunumunde gozle gormek icindir; proje sahtedir.

### Giris adimlari ve metinlerin yeri

| Adim | Ne zaman | Metin nerede |
|---|---|---|
| `hesap` | oturum yok: e-posta, sifre, Giriş yap, Google, Kayıt ol, Şifremi unuttum | `client/index.html` (`#hesap-*`) |
| `dogrula` | e-posta henuz dogrulanmamis (Google hesaplari bunu atlar) | `client/index.html` (`#dogrula-*`) |
| `karakter-yeni` | hesabin karakteri yok: ad + ten + sac | `client/index.html` (`#karakter-yeni`) |
| `karakter-donen` | karakter var: "Hoş geldin, ...", Gir, Çıkış | `client/index.html` (`#karakter-donen`) |

- Adimi `adimSec` (`client/js/ui/hesap.js`) secer; `dev` modu dogrudan
  `karakter-yeni` gosterir (ad yaz gir). DOM baglantisi `client/js/ui/girisAkisi.js`,
  oyuna giris `client/js/main.js` (`startGame()` dev, `oyunaGir(ayar)` firebase).
- Hata ve durum metinleri `client/js/ui/hesap.js` icindeki `HATA_METINLERI`
  (Firebase hata kodu -> Turkce mesaj). Bilinmeyen kod genel mesaja duser.
  Sifre sifirlamada sonuc her zaman ayni ("Bu adres kayıtlıysa sıfırlama
  bağlantısı gönderildi.").

### Yeni Firebase hata cevirisi eklemek

1. `client/js/ui/hesap.js` -> `HATA_METINLERI` icine `'auth/yeni-kod': 'Düzgün Türkçe metin.'`
   satiri ekle (kodu konsolda `err.code` olarak gorursun).
2. `tests/hesap.test.mjs` test 41 her kodun kendi metnine gittigini (bilerek
   genel mesaja giden `auth/internal-error` haric) dener; test 48/48b metinleri
   ve `client/js/ui/girisAkisi.js` + `hesap.js` icindeki oyuncu cumlelerini
   bilinen ASCII yazimlar listesine (`tests/_turkce.mjs` `ASCII_KALIPLAR` ve
   48b'deki hesap kaliplari) karsi tarar. Liste disindaki bir ASCII kalintiyi
   test YAKALAMAZ: Turkce harfleri yine de eksiksiz yaz.
3. Ingilizce Firebase metni oyuncuya ASLA gosterilmez.

### Sunucu reddederse istemci ne yapar

Sunucu girisi reddettiginde hata kodu yollar; karari `girisHatasiKarari`
(`client/js/ui/hesap.js`, test 51) verir, `girisAkisi.js` uygular. Turkce metne
bakilmaz, sadece koda.

| Kod | Ne zaman | Istemci |
|---|---|---|
| `auth_temporary` | sunucu dolu, Google anahtarlari cekilemedi, belgenin suresi dolmus | belgeyi ZORLA yeniler ve BIR kez kendiliginden tekrar dener; yine olmazsa mesaji o anki adimda gosterir. Oturum KAPANMAZ, sifre tekrar sorulmaz |
| `auth_failed` | belge bozuk / taninmadi / gecersiz / baska oyunun, e-posta dogrulanmamis, belge yok, hesap kapali (ban) | oturumu kapatir (tum sekmelerde), hesap adimina doner, sebep `#hesap-durum`da |
| `need_character` | hesabin karakteri yok ya da ad gecersiz | karakter-yeni adimi |
| `name_taken` | ad baskasinda | ayni adimda "Bu ad alınmış." |

- Gecici/kalici ayrimi sunucuda `err.gecici` isaretiyle yapilir
  (`server/auth/firebaseBelge.js` -> `server/net/session.js`).
- Otomatik tekrar denemesi de reddedilirse (kod ne olursa olsun) cikis yapilmaz.
- Her ret sunucu gunlugunde `[giris reddedildi] <ip> <kod>: <sebep>` satiri olarak
  gorunur (belge ASLA yazilmaz).
- Baglanti oyun sirasinda koparsa (`firebase` modu) durum satiri "Bağlantı koptu.
  Tekrar girmek için Gir'e bas." der; Gir sayfayi yeniler (oyun ekrani temiz
  kurulur), hatirlanan oturum dogrudan "Hoş geldin" adimina duser.

### Karakter adi ve hesap kurallari

- Ad bastaki/sondaki bosluklar atildiktan sonra 2-16 karakter; harf, rakam,
  bosluk ve `_ . -` olabilir (`sanitizeName`, `server/auth/auth.js`). Gecersizse
  "Geçersiz ad. 2-16 karakter, harf/rakam/boşluk kullan."
- Benzersizlik: buyuk/kucuk harf farki sayilmaz ve `i`, `ı`, `I`, `İ` AYNI harf
  sayilir (`adKatla` ve `adAlinmisMi`, `server/db/repositories.js`). "Ali" varken
  "ALI" ya da "Alı" alinamaz; "ışık" varken "IŞIK" alinamaz. Baska harfler
  katlanmaz (`ş` ile `s` farkli harftir).
  `adAlinmisMi` ile `createCharacter` arasina `await` KONMAZ.
- Hesap basina TEK karakter. Karakteri olan hesabin HELLO mesajindaki ad ve
  gorunumu YOK SAYILIR (kimse adi HELLO ile degistiremez).
- Karakteri yoksa ad yok/gecersiz -> `need_character`, alinmis -> `name_taken`
  ("Bu ad alınmış."); istemci Karakter adimina doner (`server/net/session.js`
  `_hello`).
- Ayni karakter baska yerde aciksa eskisi dusurulur (eski kural).

### Google logosu

**Kullanici karari (2026-12-04): dugme TAMAMEN piksel, "G" dahil.** Dugme
`assets/ui/google/g-piksel.png`'yi (12x12, 2x keskin buyutulur) gosterir; onu
`npm run gen:google` uretir (izgara ve Google'in dort rengi
`tools/gen-google-piksel.js`'te). Yazi oyunun yazi tipi, zemin beyaz, cerceve
diger dugmeler gibi.

Bu, Google'in marka kuralini ("logo degistirilmez") BILEREK asar - kullanici
riski bilerek secti. Ileride Google Play / App Store ya da Google giris ekrani
dogrulamasi "duzelt" derse: `client/index.html`'de `#hesap-google` img src'sini
`/assets/ui/google/g-logo.png` yap (resmi dosya, 20 px, `image-rendering: auto`),
`.btn-google` yazi tipini Roboto'ya dondur. Resmi dosyanin kaynagi
`assets/ui/google/KAYNAK.txt`.

### Firebase kitini yukseltmek

Tek sabit: `FIREBASE_SURUM` (`client/js/ui/hesap.js`). Ayrinti `docs/DEPLOYMENT.md` 2.8.

### Hangi test neyi kapsar

| Dosya | Kapsam |
|---|---|
| `tests/hesap.test.mjs` | mod kurallari (`AUTH_MODE` ezme, bos `projectId`, test anahtari yerel mi), belge dogrulayici (suresi gecmis, yanlis `aud`/`iss`, bos `sub`, dogrulanmamis e-posta, bozuk imza, bilinmeyen `kid`, `alg:none`/HS256, anahtar onbellegi, gecici/kalici hata isareti, cekme hatasi uyarisi, saat uyarilari), bos web ayari uyarisi, istemci `Hesap` mantigi (bayat belge yenileme, kur hatasinin tekrari), `girisHatasiKarari` tablosu, Turkce hata metinleri |
| `tests/hesap-sunucu.test.mjs` | `firebase` modunda gercek sunucu: yeni hesap -> karakter adimi, ayni uid ikinci giris, ad yok sayma, alinmis ad, gecersiz belge reddi, suresi dolmus belge -> `auth_temporary`, bilinmeyen `kid` -> `auth_failed`, `[giris reddedildi]` gunlugu (belge sizmaz) |
| `tests/_belge.mjs`, `tests/_turkce.mjs` | yardimcilar (test RSA anahtari ile belge imzalama, ASCII kalinti denetimi); kendi basina test degil |

Testler internete ya da gercek Firebase'e baglanmaz.

## 42. Meadowbrook'u Tiled'da duzenlemek

Tasarim: `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` (bolum 7 ve 10).
Harita `assets/maps/meadowbrook.tmj` (64x48 karo, 16 px): oyundaki Meadowbrook'un
**kasabasının kaynağı**. Oyun bu dosyayı açmaz; üretici onu büyük haritanın
ortasına koyar (bölüm 49). Kaydettikten sonra `npm run gen:bolge:force`
çalıştırmazsanız değişiklik oyunda görünmez ve `npm test` 6.9 satırında kalır
(adımlar bölüm 49'da, "Kasabayı Tiled'da düzenlemek"). Ilk halini
`npm run gen:meadowbrook` uretti (tarif `tools/dunya/meadowbrookTarif.js`);
bundan sonra kaynak haritanin kendisidir. Uretec var olan dosyanin ustune
yazmaz (`--force` ister) ve harita `devredildi` isaretliyse hic yazmaz (asagida).

### Katmanlar (alttan uste)

| Katman | Tur | Ne konur |
|---|---|---|
| `cim` | karo | taban cim, her kare dolu |
| `acik_cim`, `yol`, `kum`, `su`, `derin` | karo | arazi firca katmanlari (asagida) |
| `nesneler` | nesne | binalar, agaclar, cicek, fener, cit, kopru, bariyer... (`meadow_nesne` karolari; magarada bir de `ic_nesne`, bolum 52) |
| `spawns` | nesne | kaynak, istasyon, canavar, insan (`meadow_spawn` karolari) |
| `canli` | nesne | ördek yolu, balık (elips), dere (çizgi), kuş alanı (dikdörtgen); 3. alt parça |
| `zones` | nesne | `player_start`, `town_safe_zone`, `door_*`, `from_indoor_*` |
| `stalls` | nesne | pazar tezgahlari `pazar_01..04` (nokta, `facing`) |
| `buildings` | nesne | kiralik tabelalari `kiralik_*` (nokta) |
| `lights` | nesne | bos; fenerler isigi kendisi verir |
| `collision_elle` | karo (gizli) | elle boyanan engel; arac DOKUNMAZ |
| `collision_oto` | karo (gizli) | `npm run harita:carpisma:force` hesaplar; elle boyama |

Sirayi ve katman adlarini degistirme: oyun katmanlari adiyla bulur
(`tests/meadowbrook.test.mjs` 8.2 sirayi sinar).

### Arazi fircalari

`meadow_zemin` setinde bes Wang takimi var: `acik`, `yol`, `kum`, `su`, `derin`.
Her katman **tek renk** firca kullanir: `acik_cim` katmaninda `acik`, `yol`
katmaninda `yol` ve boyle. Tiled'da katmani sec -> Terrain Sets panelinden ayni
adli takimi sec -> Terrain Brush (T) ile boya; gecis karolarini Tiled secer.

- Su boyarken once `kum` katmaninda kiyiyi suyun bir karo disina kadar boya,
  sonra `su`, ortaya `derin`. Uretec de boyle kurar (kumsuz su kenari cirkin durur).
- Suyun carpismasi su karosundan gelir: en az iki kosesi su olan kare yurunmez.
  Boyadiktan sonra `npm run harita:carpisma:force`.
- Yol yalniz gorunus; carpismasi yoktur.

### Nesne koymak (`nesneler`)

- Insert Tile (T) ile `meadow_nesne` setinden karo-nesnesi koy. **Ayak noktasi
  resmin alt-ortasidir**: Tiled'daki nesnenin alt kenarinin ortasi. Oyun
  siralamayi (kim onde) ve isigi bu noktaya gore yapar. Nesneyi olcekleme: olcu
  karodan okunur.
- Yatay aynalama (flip) serbest; kapi koordinati da, taban (carpisma kareleri) da aynalanir.
  Aynaladiktan sonra `npm run harita:carpisma:force` calistir ki kati kareler yeni duvarin altina gecsin.
- `derinlik` (int, piksel): siralama noktasini ayagin bu kadar USTUNE tasir
  (cati, uzun agac: oyuncu dibine kadar arkada kalir). Negatif deger (saksi -4)
  ayagin altina tasir, oyuncu kolayca onune gecer. Karoda varsayilan var; nesneye
  ayni adli ozellik yazarsan yalniz o nesne icin ezer.
- `soluk` (bool): oyuncu nesnenin arkasina girince nesnenin ustunden yari saydam gorunur (binalar,
  agaclar). Nesnenin gerisi opak kalir, yalniz oyuncunun kapladigi yer saydamlasir. Kesilen agaclarda
  hep boyledir. Karonun ozelligi; gerekirse nesnede ezilir.
- Fener isigini karodaki `isik` ozelligiyle kendisi verir; isik noktasi diregin
  DIBI (ayak). `isikY` (int, px) yazarsan nokta ayagin o kadar ustune cikar - ama
  yanindaki nesneler "isik arkada" sayilip gece siluet kalir. `lights`
  katmanina ayrica nokta koyma. Fener KATI bir karede durmamali.
- Kopru (`kopru_arka` + `kopru_on`) `yurunur`: tabani suyun carpismasini SILER.
  Ikisini ayni ayakla ust uste koy (on parca 2 px yukarida).

### Taban ve carpisma

Kati nesnenin karosunda `taban` ozelligi var: **ayak noktasina gore PIKSEL**
`"dx,dy,w,h"` dikdortgeni (or. agac govdesi `-4,-12,8,7`, Han'in duvari
`-48,-50,110,43`). Merkezi bu dikdortgenin icinde kalan her karo yurunmez olur;
turu `engel` ozelliginden (`duvar`, `govde`, `su`, `alcak`) - isigin nasil
kesilecegini de o soyler.

Engel turleri haritanin kendi engel setindedir; her harita birini kullanir:

| Set | Hangi harita | Turler |
|---|---|---|
| `meadow_engel` | dis dunya, yerler, bina icleri | `duvar`, `govde`, `su`, `alcak` |
| `ic_engel` | magara | `duvar`, `kaya_yuzu`, `su`, `alcak` |

Dordu de yurunmez. `duvar` isigi ve gorusu keser. `kaya_yuzu` isigi gecirir, gorusu ve oku keser (kayanin on
yuzu). `su` ve `alcak` ikisini de gecirir. Magaraya `engel`i `govde` olan bir nesne (agac) koyarsan
`harita:carpisma` uyarir ve engelini yazmaz: nesneye `engel` = `alcak` ozelligi ver.

Nesne koyduktan, tasidiktan ya da sildikten sonra:

```
npm run harita:carpisma          # rapor: "N kare degisecek"
npm run harita:carpisma:force    # collision_oto'yu yazar
```

`collision_elle`'ye `meadow_engel` karolariyla boyadigin kareler her zaman
gecerli (or. gorunmez duvar); arac o katmana dokunmaz. Spawnlarin ve
tezgahlarin carpismasi karoya yazilmaz, oyun kendisi hesaplar.

### Spawn koymak (`spawns`)

- `meadow_spawn` setinden karo-nesnesi koy: her karo bir spawn turu, resmi
  oyunun kendi cizimi. Tur (`kind`) karonun ozelligidir; nesnenin Class
  alanini BOS birak (dolu Class turu ezer).
- Agacin, madenin ve ay mantarinin karosunda `ayakPay` var: dibi resmin altindan
  bu kadar yukarida. Dibi yere gelecek sekilde koy; ayagi oyun
  hesaplar (resmin alt-ortasi eksi `ayakPay`).
- Kapali ozellik (`data/scenes.json` -> `kapaliOzellikler`; bugun yalniz bataklik
  olta yeri, `fish_spot_swamp`) acik sahneye KONMAZ; `npm test` yakalar.
  Sette olmayan bir tur gerekirse `tools/dunya/spawnSeti.js`'teki
  listenin SONUNA ekle ve `npm run gen:spawn:force` (var olan karolarin numarasi
  degismez, Tiled'daki spawnlar kaymaz). Setin 14. karosundan sonrasi (yaban
  domuzu, puskurten, golge, kurt, iskelet; dort maden, nehir olta yeri, ay mantari, atli araba;
  alti insan) buyuk bolge icindir, kasabaya konmaz.
- Insan giysi katmanlariyla cizilir, tek bir resmi yoktur. Tiled'da gorunsun diye `gen:spawn:force`
  `assets/sprites/npc_onizleme/<kimlik>.png` uretir ve karoyu `onizleme` diye isaretler; oyun bu resmi
  indirmez. `data/npcs.json`'da giysi (`layers`) degisirse `npm run gen:spawn:force` yeniden.
- Kati spawnlari (agac, kuyu, kovan, domuz) kapi agzina ve yol darligina koyma;
  gezinen canavari kapidan gezinme yaricapi kadar (60-90 px) uzak tut.
- Koddaki ek spawn listesi (`server/game/spawns.js` `EXTRA_SPAWNS.meadowbrook`)
  bos; oraya yazilan nokta Tiled'da gorunmez.

### Canlı katmanı (`canli`)

Gölün ve derenin canlı süsü (ördek, balık, su zerresi, kuş) bu katmandan okunur;
yerleri istemci koduna yazılmaz. Dört ad vardır, `Name` alanına aynen yaz:

| Ad | Şekil | Ne olur |
|---|---|---|
| `ordek_yolu` | elips (dikdörtgen de olur, sınır kutusu alınır) | ördekler bu elips üzerinde tur atar |
| `balik` | elips | balık elipste döner |
| `dere` | çizgi (Insert Polyline) | akış noktaların sırasıyla gider: ilk nokta kaynak, son nokta göl |
| `kus_alani` | dikdörtgen | kuşlar bu alanda gezip konar |

- `hiz` (float, radyan/sn): `ordek_yolu` ve `balik` için dönüş hızı, işareti
  yönü belirler. Yoksa ördek 0.13, balık 0.35 (yönü nesne kimliğinden).
- `sayi` (int): `kus_alani` için kuş sayısı, yoksa 3.
- Yalnızca ilk `ordek_yolu` kullanılır; sonrakiler sessizce yok sayılır
  (ördekler tek bir yolda döner). Büyük haritada hepsi kullanılır.
- Üst sınırlar: oyunda en çok 8 balık ve 16 serçe olur. Fazla `balik` elipsi
  ya da `kus_alani` `sayi` toplamı bu sınırı aşarsa fazlası çizilmez, uyarı da
  verilmez. Eni ya da boyu 1024 pikseli aşan büyük haritada (bölüm 49) bu
  sınırlar harita başına değil, **ekran başınadır**.
- Elipsin döndürmesi (rotation) yok sayılır: şekil her zaman eksenlere paralel
  alınır; yolu çevirmek için elipsi döndürme, genişlik ve yüksekliğini değiştir.
- Elips ve çizgiyi suyun içine çiz; kuş alanını yürünür çimene koy,
  canavar spawn'larını alanın dışında tut (`npm test` 8.20-8.22 bakar).
- Yanlış ad ya da yanlış şekil (örneğin dikdörtgen `dere`, boyutsuz nesne)
  oyunu bozmaz: oyun tarayıcı konsoluna Türkçe bir uyarı yazar ve o nesneyi
  atlar. Katman boşsa ya da yoksa uyarı da yoktur.
- Üretici (`tools/dunya/meadowbrookTarif.js`, `CANLI YERLERI` bloğu) bu
  nesneleri göl ve dereden türetip yazar; devirden sonra Tiled'da sürükle.

### Kapilar

Bina karosunun (`bina_kale`, `bina_han`...) ozellikleri: `bina` (kapinin
`building` adi), `kapiX`, `kapiY` (resmin sol-ust kosesine gore kapi esigi,
piksel). Kapi noktasi `door_<bina>` (`zones`, nokta; `kind: door`, `building`,
`to: indoor_<bina>`, `toEntry: from_outside`, `mode: use`, `label`) bu esikten
en cok 8 px uzakta olmali. Iceriden donus noktasi `from_indoor_<bina>` kapinin
24 px altinda (`kind: entry`, `facing: down`). Kiralik binalarda tabela noktasi
`kiralik_*` (`buildings`) kapinin 16 px sol-altinda.

Bir binayi tasirsan kapi noktasini, donus noktasini ve (kiralikta) tabelayi da
tasi; `npm test` unutulani soyler:
`door_smithy: binanın kapısından 64 px uzakta (Tiled'da kapı noktasını binanın kapısına taşı)`.

### Kapali sahneler ve yeniden acmak

`data/scenes.json`'da `kapali: true` olan sahne (darkwood, stonepass, mirefen,
homestead) yuklenmez; haritasi durur, silinmez. Meadowbrook'un uc bolge cikisi
(kuzey, bati, dogu; bolum 49'daki tablo) `bariyer` + `devrik` ile kapalidir. Acik
bir haritada kapali sahneye giden gecit `npm test`'te hatadir.

Bir sahneyi geri acmak:

1. `data/scenes.json`'da o sahnenin `kapali` satirini sil (ozellikse
   `kapaliOzellikler`'den cikar).
2. Bolge cikisina gecidi **uretici** koymalidir: bugun `tools/bolge/tarif.js`
   `cikislar` satirlari yalniz bariyeri koyar, gecit yazmak kod isidir. Kasaba
   haritasina (`meadowbrook.tmj`) konan gecit cikisa degil kasabanin kenarina duser.
3. Gereken iki nesne: dikdortgen `gate_<sahne>` (`kind: portal`, `to: <sahne>`,
   `toEntry: from_meadowbrook`, `mode: walk`, `label`) ve varis noktasi
   `from_<sahne>` (`kind: entry`, `facing` iceri dogru); kapali haritalardaki
   gecitler bu adi (`from_darkwood`...) bekliyor.
4. `npm run gen:bolge:force`, `npm test`.

### İç mekanları Tiled'da düzenlemek

On iç mekan (`indoor_*.tmj`) `npm run gen:ic-mekan` ile üretildi (tarif
`tools/dunya/icMekanTarif.js`); üretici var olan haritayı okur, bölgelerin (`zones`),
spawn'ların ve parsellerin adını, türünü ve özelliklerini olduğu gibi taşır. Katmanlar:
`zemin`, `duvar`, `nesneler`, `spawns`, `zones`, `lights`, `collision_elle`,
`collision_oto`.

- **Her iç mekanın kendi ölçüsü var**: tarifte `boyut: [W, H]` (kare, duvarlar dahil;
  W çift, çünkü kapı ortada iki kare). Kale büyük kalır (24x18); kiralık binalar da
  aynı ölçüde kalır, çünkü kiracının parseli eşit olmalı. Diğerleri küçük ve dolu:
  Han 20x14, Demirci 16x12, Bakkal 16x11, Aşevi 16x11, Tohumcu 14x10, Kasap 14x10.
- **Ölçü değişince bölgeler formülle yerleşir** (`zonYeri`): varış noktaları
  (`from_outside`, `player_start`) kapının üstünde ortada, `exit_door` alt duvarın
  ortasında; adları ve özellikleri aynen kalır. Kapı paspası (`ic_paspas`) tarifte,
  `exit_door`'un üstünde.
- **NPC ve istasyon yerleri tarifte**: `spawnlar: { <spawn adı>: [tx, ty] }`, ayak karesi
  (x = tx*16+8, y = (ty+1)*16). Ölçüsü değişen odada her spawn'ın burada yeri olmalı;
  yoksa üretici o haritayı yazmaz.
- **Tiled'da elle düzenlemeye başladığın an** haritanın özelliklerine `devredildi`
  (bool, `true`) ekle (Meadowbrook'taki gibi, aşağıda). Yoksa `npm run gen:ic-mekan:force`
  eşyaları ve spawn yerlerini tariften geri yazar, senin taşıdıkların kaybolur.
- Kayıtlı karakter eski, büyük odanın bir köşesindeyse konumu yeni odanın dışına ya da
  duvarına düşer; girişte aynı iç mekanın başlangıcına (`player_start`) konur.

- **Duvarın yüzü `zemin` katmanındadır**: odanın en üst satırı (satır 0) `duvar_ahsap` /
  `duvar_tas` karolarıyla `zemin` katmanına çizilir. `duvar` katmanı yalnız
  **kenar ve köşe** karolarını taşır; duvar yüzünü `duvar` katmanına boyama.
- Eşyalar `nesneler` katmanında karo-nesnesidir (ayak noktası alt-orta). Kiralık
  binanın **parsel dikdörtgenine eşya koyma**: oyuncu orada kuramaz, `npm test` yakalar.
- Eşya ekledikten ya da taşıdıktan sonra `npm run harita:carpisma:force`.

### Basamak taşları

**Basamak taşları (`basamak`) yürünür.** Karonun `yurunur` özelliği açıktır ve
`taban` kutusu (`-6,-8,12,7`, ayağa göre) tek bir karenin içinde kalır; `engel`
özelliği yoktur. Otomatik çarpışma, taşın taban karesini sıfırlar: su karesi bile
olsa taşın durduğu kare yürünür olur.

- Dere üç yerden taşlarla geçilir (4., 15. ve 22. satır). Her geçitte derenin tüm
  genişliği boyunca üç taş sıralanır.
- Gölün batı kıyısında iki taşlı bir iskele vardır.
- Yeni taş koyarken: taşın taban karesi yürünür kalır, yani çevresindeki su
  karelerinden biri taşsız bırakılırsa yine yürünmezdir. Taşı Tiled'da ya da tarifte
  (`BASAMAKLAR`) koyduktan sonra **`npm run harita:carpisma:force`** çalıştır; yoksa
  çarpışma katmanı eski kalır.
- Tarifte bir taş, en az iki su köşesi olan boş bir kareye konabilir; değilse üreteç
  Türkçe hata verir.

### Yayındaki haritayı değiştirmek

- Kayıtlı konumlar haritayla birlikte kaymaz. Ayağının altı duvara ya da suya dönen
  oyuncu girişte haritanın başlangıcına konur; ötekiler oldukları karede kalır.
- **Tarayıcı önbelleği:** resimleri aynı dosya adıyla değiştirirseniz
  `client/js/assets.js` içindeki `GORSEL_SURUMU`'nü bir artırın; yoksa eski kopyayı
  tutan tarayıcı yeni resmi göstermez.
- Küçük haritalı eski sürümden gelen kayıtları sunucu ilk açılışta kendisi taşır:
  `docs/DEPLOYMENT.md` bölüm 1.10. Konumları elle sıfırlamak gerekmez.

### devredildi

**Meadowbrook'u Tiled'da elle düzenlemeye başladığın an** `meadowbrook.tmj`'nin
harita özelliklerine (Map > Map Properties) `devredildi` (bool, `true`) ekle. O zaman `npm run gen:meadowbrook:force` bile
yazmaz ("devredildi" der, cikis 1): emegin yanlislikla silinmez. `uretec:
meadow-v2` ozelligini silme: eski ureticiler (`gen:map`, `gen:biomes`,
`gen:indoor`, `gen:plots`, `gen:market`, `gen:rentals`, `gen:lights`) bu
ozelligi gorunce haritaya hic yazmadan durur.

### npm test'in harita uyarilari

`tests/meadowbrook.test.mjs` sunucusuz kosar ve sorunu Turkce soyler:

| Uyari | Ne yap |
|---|---|
| `door_x: binanın kapısından N px uzakta ...` | kapi noktasini binanin kapisina tasi |
| `door_x: "x" binası haritada yok` | bina silinmis ya da karosunun `bina` ozelligi degismis |
| `nesne 41 (bina_han): (12,9) karesinde çarpışma yok - npm run harita:carpisma:force` | araci kostur |
| `gate_x: kapalı sahneye ("homestead") geçit var` | gecidi sil ya da sahneyi ac (yukarida) |
| 8.9'da ad listesi (`door_lodge`, `tree_oak#123`...) | bu hedeflere baslangictan yol yok: arayi kapatan nesneyi ya da spawni kaydir |
| 8.10 `eksik: ...` | bu spawn turu haritada hic kalmadi (or. tek kuyu silindi) |

Kapali sahne bekcisi (`tests/_kapali.mjs`) ayrica butun acik sahnelerde kapali
sahneye gecit ve kapali ozellik arar.


## 43. Karakter katmanlari (gorsel yenileme 3, 4. parca)

Karakterin butun katmanlari (ten, sac, giysi, zirh, elde tutulan, sirt, muska) TEK
iskeletten uretilir; elle PNG cizilmez. Eski cizimler `assets/eski/karakter-v1/`
altinda saklidir, oyun onlari yuklemez.

### Iskelet ve bolge harfleri - tek yer: `tools/dunya/karakter/iskelet.js`

- Her katman 128x128'dir: 4 sutun (kare 0-3) x 4 satir (asagi, sol, sag, yukari),
  hucre 32x32. Figur 16 en x 20 boy ve hucrenin alt-ortasindadir (sutun 8..23, satir
  12..31); kafa satir 0-11, govde 12-17, bacak 18-19. Ustteki bos alan sapka ve asa icindir.
- Bolge harfleri: `k` anahat, `d`/`D` deri ve golgesi, `y` yanak, `g` goz, `m` agiz,
  `s` sac yeri, `t`/`T` govde, `o` kol, `e` el, `w` bel, `p` bacak, `a` ayak.
- Tutma noktalari: `elAna` (ana el), `elYan` (yan el), `tepe`, `boyun`, `sirt`.
- Sol bakis sag bakisin aynasidir (`sol = ayna(sag)`). Yan bakista duran poz bacaklar
  bitisik, adim pozu aciklik; asagi/arka bakista duran poz bacaklar ayrik.
- Yukari bakista elde tutulan govdenin arkasinda kirpilir (tutus pikseli kalir).
- **Karakter ciplak baslar**: ten katmani + sac; giysi ve zirh sonradan giyilir.

### Kalabalikta hiz: karakter ve isim tek resim

Katmanlar her karede tek tek cizilmez. `sprites.js karakterSayfasi` ayni giyimin
katmanlarini bir kez TEK sayfada birlestirir, sonra kare basina bir resim cizilir;
kiyafet degisince anahtar (katman adlari) degisir, yeni sayfa kurulur. Isimler de
oyle: `renderer._etiketYaz` yaziyi bir kez kendi tuvaline yazar, sonra kopyalar.
Ikisi de `client/js/render/onbellek.js`'te durur; 512'yi asinca en uzun suredir
kullanilmayan duser. 100 oyunculu meydanda FPS yaklasik iki (gunduz, gece) ile bes
(yagmur, sis) kat artti. Iki kural:

- Butun katmanlar ayni olcude olmali (128x128). Olcusu farkli katman bozulmaz ama o
  karakter eski, yavas yolla cizilir.
- Her karede degisen yaziyi (sayac, can) `_etiketYaz`'a verme: her deger yeni tuvaldir.

Test: `tests/kalabalik.test.mjs` (cizim sayisi ve goruntunun ayni kaldigi).

### Katman sirasi ve yuva kurallari

- Sira (`shared/paperdoll.js` `LAYER_ORDER`): base, legs, feet, chest, neck, hands,
  back, head, offhand, mainhand.
- **`back_` kurali:** adi `back_` ile baslayan yan el esyasi (sadak) `back` sirasina
  konur. Sirt esyalari asagi ve yan bakista siluetin icine kirpilir (askilar disinda);
  yukari bakista kirpilmaz ve sacin altinda kalir.
- **`sacUstu`:** `data/items.json`'da `"sacUstu": true` olan bas esyasi (sapka, kep)
  sacin USTUNE biner (sira: sac sonra sapka). Migfer `sacUstu` degildir, saci ortup yok eder.
- **Yuva basina tek esya.** Her govde parcasi `t`/`T`/`o`'nun, her bacak parcasi
  `w`/`p`'nin tamamini kaplar (gomlek + gogusluk ust uste binmez, birinin yerine gecer).
  Cizme yalniz `a`'yi kaplar. Yuzukler hic cizilmez.
- **Kademe paletleri:** bakir, demir, celik ayni kalibin ayni alfa maskesidir; yalniz
  `karakterSeti.js` icindeki palet (K6) degisir. Yeni kademe = yeni palet satiri.

### Yeni giysi / zirh / elde tutulan esya ekleme

1. `tools/dunya/karakterSeti.js` `KARAKTER_KATMANLARI`'na bir satir ekle:
   `{ dosya, tur, ciz }` (dosya adi `[a-z0-9_]`, tur listede olmali).
2. Cizimi `tools/dunya/karakter/` altinda yaz: giysi `giysi.js`, zirh `zirh.js`,
   bas `baslik.js`, elde tutulan `tutulan.js` + `tutulanlar.js`, sirt `sirt.js`,
   muska `boyun.js`. Bolge boya (`bolgePikselleri`) ya da capaya oturt; elle koordinat yazma.
3. `data/items.json`'da esyanin `paperdoll` alanina dosya adini yaz (sapkaysa
   `"sacUstu": true`).
4. `npm run gen:karakter` PNG'yi uretir; var olan dosyanin uzerine yazmaz. Cizimi
   degistirdiysen `npm run gen:karakter:force`.
5. `npm run karakter:katalog` butun katmanlari 4 yon, 2 poz ve hazir takimlarla
   `onizleme/karakter/katalog.png`'ye dizer; komut satirina katman adi yazarak kendi
   takimini da bakabilirsin. Takimlar da tek esya kuralina uymali.
6. `npm test` (`karakter-cizim`, `karakter-iskelet` testleri) bolge ve siluet
   kurallarini denetler. Bu testler envanteri **sayarak**
   sabitler: yeni esya eklemek onlari bilerek kirar, listeyi guncelle (adim 8).
7. Resimler yerinde degistiyse `client/js/assets.js` `GORSEL_SURUMU`'nu bir artir
   (tarayici eski kopyayi tutmasin); `_LAYOUT.txt`'yi `gen:karakter:force` yeniler.
8. `tests/karakter-cizim.test.mjs` icindeki sabit listeleri guncelle:
   - yeni gomlek, pantolon veya cizme: `GIYSI_ADLARI` (3.3), gomlekse ayrica `gomlekler.length === 3` (3.1);
   - yeni elde tutulan, yan el esyasi veya kova: `TUTULAN_ADLARI` (4.1, 4.3);
   - yeni zirh parcasi: `ZIRH_ESYALARI` ve `19` sayisi (5.4); gogus ya da bacak parcasiysa
     5.7'deki `7` gogus / `5` bacak sayisi; `sacUstu` olan bas esyasi 5.4'teki `sacUstu` listesine de girer;
   - yeni sirt esyasi veya muska: `YENI_ESYALAR` ve `33` sayisi (6.1);
   - yeni ten tonu veya sac: `tenler.length === 9` (2.6, 2.8), `saclar.length === 3` (2.7).
   Yeni elde tutulan, sirt, muska, sapka ve kep 4.6 yuz korumasi testine kendiliginden girer
   (listeye yazmak gerekmez); yuze opak piksel koyarsa kirmizi olur.

### Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run gen:karakter` | tablodaki eksik katman PNG'lerini, `_LAYOUT.txt`'yi ve golgeyi yazar |
| `npm run gen:karakter:force` | hepsini yeniden yazar (cizim 128x128 degilse hicbirini yazmaz) |
| `npm run karakter:katalog` | `onizleme/karakter/katalog.png` onizleme sayfasi |

Golge: `assets/sprites/dunya/karakter_golge.png` (16x4), oyuncu ve NPC'lerin altina
cizilir. Isim etiketi `KARAKTER_TEPE` (23), tiklama kutusu `KARAKTER_BOY` (20)
degerlerini kullanir (`client/js/render/sprites.js`).


## 44. Canavar cizimleri (gorsel yenileme 3, 5. parca)

Oyunun dokuz canavari elle PNG cizilmez; her biri bir harfli izgara tanimindan uretilir.
Kasabanin dordu (domuz, koyun, balcik, karga) gorsel yenilemede, buyuk bolgenin besi (yaban
domuzu, diken puskurten, gece golgesi, kurt, iskelet) 3. asamasinda (Yasam) cizildi. Eski
cizimler git gecmisinde durur; yer tutucu uretecte canavar cizimi kalmadi.

### Tanim bicimi - tek yer: `tools/dunya/canavar/sayfa.js` basligi

- Her canavar `tools/dunya/canavar/<ad>.js` dosyasinda bir tanimdir: `ad`, `hucre {en, boy}`,
  `palet {harf: renk}`, `belge`, `gorunus {asagi, yan, yukari}` (her biri 4 kare, kare = harf
  satirlari, `.` bos), `olu` (les izgarasi), `golge {en, boy}`.
- Izgaralar ANAHATSIZDIR: uretec her kareye ve lese `INK` (`#2a1f24`) anahatini kendisi ekler.
- **Anahatsiz canavar (gece golgesi):** tanimda `anahat: false`. Uretec anahat eklemez, kenari
  izgaranin kendi yari saydam harfleri cizer (`golge.js bulanik()`: 1 px halka, disinda duman
  damasi). Baska deger kabul edilmez; testler (6.4, 6.5) yalniz golgede olmasini ister.
- Sayfa 4 sutun (kare 0-3) x 4 satir (asagi, sol, sag, yukari); hucre = PNG eni/4 x boyu/4.
  Yan gorunus saga bakar cizilir, sol satiri onun piksel piksel aynasidir.
- **Yalniz yan bakan canavar (karga):** `gorunus` yalniz `{ yan }`; asagi ve yukari satirlari
  sag satirin aynisi olur. `data/mobs.json`'da `"sideOnly": true` ister: sunucu o canliya yalniz
  sol/sag secer, dikine giderken son baktigi yan kalir (`server/game/scene.js _moveEntityToward`).
  Ikisi birlikte konur; test 4.5 listelerin ayni oldugunu denetler.
- `belge` satirlari `assets/sprites/mobs/_LAYOUT.txt` dosyasina yazilir (zorunlu alan).

### Siki hucre kurali

Can cubugu hucre boyuna gore konur; hucrede bos ust alan kalirsa havada asili durur. Bu yuzden hucre cizime sikidir: her karede satir 0 ile sol/sag kenar
sutunlari bostur, duran karenin (sutun 0) alt satiri hucrenin son satirina basar, sayfanin
butun karelerindeki en ust dolu satir 1 ya da 2'dir (sekme ve ziplama payi dahil).
Hucre boyunu cizime gore tanimdan degistirebilirsin; kod hucre olcusu varsaymaz.

| Canavar | Hucre | Les | Golge |
|---|---|---|---|
| domuz (`pig`) | 24x14 | 22x9 | 16x4 |
| koyun (`sheep`) | 24x16 | 24x10 | 16x4 |
| balcik (`slime`) | 16x14 | 16x7 | 12x3 |
| karga (`crow`) | 16x12 | 14x8 | 8x3 |
| yaban domuzu (`boar`) | 28x18 | 26x13 | 20x5 |
| diken puskurten (`spitter`) | 24x20 | 22x10 | 16x4 |
| gece golgesi (`nightshade`) | 20x23 | 19x8 | 12x3 |
| kurt (`wolf`) | 28x18 | 26x11 | 20x4 |
| iskelet (`skeleton`) | 20x22 | 21x10 | 12x4 |

### Kare anlamlari

- Domuz ve koyun: kare 0 = kare 2 = duruyor (birebir ayni); 1 ve 3 adim (govde 1 px iner,
  capraz bacak ciftleri one/arkaya; 1 ve 3 birbirinin tersi). Duran canavar yalniz kare 0'i gosterir.
- Karga: 0 = 2 = duruyor; 1 ve 3 sekme (govde 2 px yukari, bacaklar toplanmis; 3'te kanatlar acik).
  On ve arka gorunusu yok, hep yandan durur.
- Balcik: 0 dinlenir, 1 gerilir, 2 havada (dinlenme bicimi, 3 px yukarida), 3 basik. Govdesi
  yari saydam; anahat, goz ve parlama tam opak.
- Domuz pembedir ve disi yoktur (yaban domuzundan uzaktan ayrilsin); koyunun kafasi acik renk.
- Yaban domuzu ve kurt: 0 = 2 duruyor; 1 ve 3 adim (govde 1 px iner; yan bakista bir bacak cifti
  disa acilir, oteki karnin altinda kalkik; 1 ve 3 birbirinin tersi).
- Puskurten: 0 = 2 duruyor; 1 ve 3'te govdenin ustu 1 px sola / saga egilir, kokler surunur.
- Gece golgesi: 0 = 2 duruyor; 1 ve 3'te 1 px yukari suzulur, etegi sola / saga savrulur.
- Iskelet: 0 = 2 duruyor; 1 ve 3 adim, kalkik bacagin karsisindaki el asagida.
- Uzaktan karismamasi gereken iki cift (test 6.1, 6.2): kurt soguk gri ve ince, yaban domuzu sicak
  kahve ve kambur; iskelet acik kemik ve gozleri kapkara, golge karanlik ve gozleri parlak.

### Les ve golge

- Les ayri tek kareli PNG'dir (`spriteDead`): yatik poz, siki olculu, ayakta durandan alcak,
  alt satiri dolu. Sayfaya satir eklenmez.
- Golge de ayri PNG'dir (`spriteShadow`, `mobs/<ad>_golge.png`): karakter golgesiyle ayni formul
  (renk `[22, 32, 24, 90]`). Istemci hicbir sekil cizmez; golge canli ve les icin ayni
  (`drawWorldSprite`, alt-orta ayakta). `spriteShadow` yoksa (bugun boyle canavar yok) leke cizilir.
- DIKKAT: `mobs.json`'daki `shadow` alani ISIK KESEN golgedir (`shared/collision.js shadowRectsFor`).
  Golge RESMI icin `spriteShadow` kullanilir; ikisini karistirma. Test 5.1 canavarlarda `shadow`
  olmadigini sabitler.
- Olu canavarin tiklama kutusu lesin kendi eni x boyudur (`mobDeadSize`), alt kenar ayakta.
  Canli canavara tiklamak secim yapmaz (saldiri tusu Bosluk).

### Yeni canavar eklemek

1. `tools/dunya/canavar/<ad>.js` dosyasina tanimi yaz (palet, gorunus, olu, golge, belge).
2. `tools/dunya/canavarSeti.js` icindeki `CANAVARLAR` tablosuna satir ekle (sira `CANAVAR_ADLARI` ile ayni).
3. `tools/dunya/canavar/adlar.js` `CANAVAR_ADLARI` listesine adi ekle (sahiplik buradan okunur).
4. `data/mobs.json`: `sheet`, `spriteDead`, `spriteShadow` alanlarini `mobs/<ad>.png`,
   `mobs/<ad>_dead.png`, `mobs/<ad>_golge.png` olarak yaz (`cell` alani KOYMA).
5. Yeni canavar ya da degisen cizim icin `npm run gen:canavar:force`. Duz `gen:canavar` var olani
   ezmez: `_LAYOUT.txt` hep vardir, onu yazmaz (test 1.8 kalir), degisen cizimi de yazmaz.
   Ayni cizim ayni ciktiyi verir, force zararsizdir (`_LAYOUT.txt`'yi `gen:canavar:force` yeniler,
   bkz. bolum 43).
6. Yeni canavarsa once `tools/dunya/spawnSeti.js` `SPAWN_TURLERI`'nin SONUNA `mob_<ad>` ekle (bolum 42;
   yoksa test 1.9 "mob_<ad> karosu yok" der), sonra `npm run gen:spawn:force`. Hucre degistiyse de
   `gen:spawn:force` (`meadow_spawn.tsj` PNG olcusunden yenilenir).
7. `npm run canavar:katalog` ile `onizleme/canavar/katalog.png` sayfasina bak.
8. Resimler yerinde degistiyse `client/js/assets.js` `GORSEL_SURUMU`'nu bir artir.
9. `tests/canavar-cizim.test.mjs` icindeki sabitleri guncelle: `EN` (hucre eni) ve `GOLGE`
   (golge olcusu) tablolari, `ZIPLAYAN` (dort karesi birbirinden farkli olan tek canavarin adi;
   liste degil, tek yazi), 1.1'deki ad listesi ve 1.9b'deki karo sirasi. 5.6 `GORSEL_SURUMU`'nu ayristirip `g3-5` ya da
   sonrasi mi diye bakar (sayi olarak, (ana, alt) karsilastirmasi); surumu artirmak testi kirmaz.

### Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run gen:canavar` | tablodaki eksik canavar PNG'lerini yazar (var olani ve `_LAYOUT.txt`'yi ezmez) |
| `npm run gen:canavar:force` | hepsini (PNG'ler ve `_LAYOUT.txt`) yeniden yazar |
| `npm run canavar:katalog` | `onizleme/canavar/katalog.png` onizleme sayfasi |

### Tiled notu

`assets/maps/meadowbrook.tmj` degismedi: sunucu spawn ayagini nesnenin `x + width/2` noktasindan
okur, hucre degisince yer kaymaz (Reset Tile Size'a kadar: nesne 24 genislige donerse `x` sabit
kalir, domuz ve koyunda spawn ayagi (24-16)/2 = 4 px saga kayar; balcik ve karganin eni 16 kaldigi
icin 0; zararsiz, tam yer onemliyse nesneyi geri tasi). Ama Tiled'da eski 16x16 spawn nesnesi yeni (orn. 24x14) karoyu
sikistirip gosterebilir; o zaman nesneye sag tik > "Reset Tile Size".


## 45. Kurulabilir, ekin, yangin ve hava cizimleri (gorsel yenileme 3, 6. parca)

Oyuncunun kurdugu yapilar (cit, kapi, sandik, mesale diregi), yikik halleri, tarla topragi,
ekinler ve yildirim atesi elle PNG cizilmez; `tools/dunya/yapi.js`, `tools/dunya/ekin.js` ve
`tools/dunya/yangin.js` fonksiyonlarindan uretilir. Tablo `tools/dunya/kaynakSeti.js` (istasyon ve
agaclarla ayni tablo): dosya adi, cizim, kare sayisi, yuzey maskesi. Eski yer tutucu cizimler git gecmisinde durur.
Hava cizimleri (yagmur, sis, simsek) canli dunya tablosundan gelir: asagida 'Hava kurallari'.

| Dosya (`resources/`) | Olcu | Maske | Yer golgesi |
|---|---|---|---|
| `fence_wood` | 16x20 | `bina` | cizimin icinde (`shadowBlob: false`) |
| `gate_wood`, `gate_wood_open` | 16x22 | `bina` | oyun koyar |
| `chest_wood` | 16x18 | `agac` | oyun koyar |
| `torch_post` | 16x40 | `fener` | oyun koyar |
| `*_ruined` | saglamla ayni | `agac` | saglamla ayni kural |
| `farmland`, `farmland_wet`, `farmland_ruined` | 16x16 | yok | yok: kendisi zemin |
| `crop_wheat`, `crop_potato`, `crop_carrot` | 64x20 (4 x 16x20) | yok (tamami on yuz) | yok |
| `wildfire_a`, `wildfire_b` | 32x32 (iki kare, iki dosya) | yok | kavrulmus toprak cizimin icinde |

### Kurallar

- **Cit yan yana dizilince tek parca gorunur.** Iki ray x 0'dan x 15'e kesintisizdir ve iki ucta
  ayni renktir (koyu anahat orada YOK); direk govdeleri x 1-3 ve 12-14'tedir. Direkleri kaydirirsan
  `data/buildables.json`'daki `shadow` desenini de (isigi kesen direkler, bolum 39) kaydir.
- **Cit ve kapi maskesi `bina` turudur**, `agac` degil. `agac` kurali her karonun iki kenarini yan
  yuz (LEFT/RIGHT) boyar; dizili citte isik her karoda bir dikis yapardi. `yapi.js` `YAPI_UST`
  renkleri ust yuzdur (TOP): ray ve kanat ustu, direk tepesi. O renkleri bu iki cizimin baska
  yerinde kullanma, yoksa tahtanin yuzu gece zemin gibi aydinlanir.
- **Kapi:** direkler kapali ve acik halde ayni yerdedir. Kapalida kanat gecidi doldurur ve kilidi
  gorunur; acikta kanat sol direge yaslanir, x 7-11 sutunlari bos kalir (gecilebildigi bir bakista
  belli olsun).
- **Mesale:** `MESALE_ISIK` renkleri (alev ve sepetteki kor) kendi isigidir (EMIT). Sonmus, yani
  yikik mesalede o renklerden hic piksel yoktur ve isik da vermez (bolum 30).
- **Yikik hal:** saglamla ayni olcude resim, cizim en cok 0.6 boy, alt satira oturur ve neyin
  yikildigini gosterir (devrik direk, dusmus kanat, kopuk kapak, sonuk sepet).
- **Taban carpisma kutusuyla ortusur:** `collision` satirlarindaki cizim kutudan en cok 2 px
  tasar ya da iceride kalir.

### Maden, olta yeri, ay mantari, atli araba, parsel tabelasi

`tools/dunya/maden.js` (madenler, olta yeri, mantar), `tools/dunya/atliAraba.js` ve
`tools/dunya/kaynak.js` (`parselTabela`, `parselKazik`); ayni tablo, ayni komut.

| Dosya (`resources/`) | Olcu | Maske | Yer golgesi |
|---|---|---|---|
| `ore_stone` / `ore_copper` / `ore_coal` / `ore_iron` | 36x30 / 36x28 / 38x25 / 36x36 | `agac` | cizimin icinde (`shadowBlob: false`, `ayakPay` 2) |
| `ore_*_empty` | ayni en, 15-19 boy | `agac` | ayni |
| `fish_spot` | 120x16 (4 x 30x16) | `agac` | yok |
| `fish_spot_empty` | 30x16 | `agac` | yok |
| `glowcap`, `glowcap_empty` | 26x21, 22x11 | `fener`, `agac` | cizimin icinde (`ayakPay` 2) |
| `coach_station` | 80x38 | `agac` | cizimin icinde (`stations.json` `shadowBlob: false`) |
| `plot_sign`, `plot_stake` | 20x23, 8x14 | `agac` | yok |

- **Dort maden hem bicimle hem renkle ayrilir:** tas yarik ve acik gri, bakir tepesinde turuncu
  kulce ve yesil pas, komur basik ve kara sivri parcalar, demir uzun ve pas kirmizisi damarli.
  Cevher renkleri `maden.js` `CEVHER`'de; test 7.4 her ciftin renk farkina (en az 60), 7.5
  siluetlerin ortusmesine (en cok %82) bakar.
- **Kazilmis hal** ayni tabanin oyulmus dibidir: ayni en, ayni ayak hizasi, en cok 0.6 boy.
- **Carpisma kutusu tasin tabani kadardir** (28x10, komur 30x10): kayayi genisletirsen
  `resource_nodes.json` `collision`'i da degistir (test 7.3, en cok 3 px).
- **Olta yerinin govdesi yok:** butun pikseller yari saydam, su alttan gorunur. Dort kare `kareMs`
  (260 ms) ile doner; bos hal tek karedir. `fish_spot_empty` bataklik olta yerinin de bos halidir;
  `fish_spot_swamp` hala yer tutucudur (`tools/gen-placeholder-assets.js`).
- **Ay mantari:** `MANTAR_ISIK` renkleri ve cevresindeki `HALE` pikselleri kendi isigidir (EMIT),
  gece kararmaz. Toplanmis halinde o renklerden yoktur. Yere isik dusurmez (`lights.json`'da kaydi yok).
- **Atli araba `station_coach`'un kendisidir,** `araba_duragi` cizimi arkasinda dekordur. Gelen oyuncu
  ayagin tam 16 px guneyinde belirir: carpisma kutusu (66x12) o noktayi kapatmaz. `"shadow": []`
  duragin fenerini kesmesin diye (bolum 39); at saga bakar. `boxRange` 24: iki ucundan da binilir (bolum 6).
- **Parsel tabelasi ve kazigi** dosya adini `data/plots.json` `gorsel` blogundan alir. Tabelada yazi
  yok, tek iri akce var; kiralik tabelasi (anahtar, zincir) ile karismaz. Haritaya KONMAZ: istemci
  parsel listesinden cizer (`client/js/render/parselSus.js`), dort kosede kazik, sahibi yoksa alt
  kenarin ortasinda tabela. Carpismasi yoktur; kiralik bina odasinda cizilmez. Kazik 18 px'ten
  kisa oldugu icin ot gibi zemin sayilir ve gece yuz isigi almaz (bolum 39); tabela alir.

### Tarla ve ekin kurallari (`tools/dunya/ekin.js`)

- **Toprak tam opak ve kenarsizdir**: yan yana tarlalar tek buyuk tarla gorunur. Yatay karikler
  8 px'te bir tekrar eder, sol kenar sag kenara, alt kenar ust kenara baglanir.
- Islak toprak kurunun AYNI cizimidir, yalniz palet koyulasir ve karikte su parlar: sulayinca
  toprak yerinden oynamaz. Yikik tarlada karikler silinmis, toprak catlamis, ot basmistir.
- **Ekin seridi 4 asama, hucre 16x20**: alt 16 satir karonun kendisi, ustteki 4 px tasma payi.
  Bitkiler (2-3 tane) on karigin sirtinda durur, her birinin kendi INK anahati vardir.
- **Olgun renk yalniz son hucrededir** (`OLGUN`): altin basak, acik kahve yumru, turuncu havuc.
  Iki toprakta da parlakligi en az 0.15 farkli olmali; ilk uc asama yesil kalir.
- Buyurken de **siluet** ayirt ettirir: bugday dik ve ince, patates alcak ve yuvarlak, havuc dar
  dipten acilan yelpaze. Test 2.2b iki ekinin ortusmesini %70 ile sinirlar.

### Yildirim atesi kurallari (`tools/dunya/yangin.js`)

- **Yerdeki kisim iki karede birebir ayni**: yanmis kutuk, kul, dagilmis kor; en alttaki 5 satir
  hic degismez (test 3.1b). Yalniz alevin ucu ve kivilcimlar degisir, dillerin dibi yerinde durur.
  `KARE` tablosunda bir dilin `dipteki x`'ini tek karede oynatirsan ates titremez, ziplar.
- Ayagi agacin ayagidir; yanmis kutuk sunucunun biraktigi kesik kutugun (`tree_*_stump`) ustunu
  orter, ates solarken altindan o cikar.
- **Tas cemberi yoktur** ve kamp atesinden buyuktur: oyuncu ocak sanip yanina sokulmasin.
- Dosya adlari koddadir (`client/js/assets.js` `YANGIN`): on yukleme listesi ve `_drawAtes` AYNI
  diziyi okur. Ates eskiden hic gorunmuyordu: kareler listede yoktu, cizime de `resources/...png`
  yerine yalin ad veriliyordu; hasar ve isik calistigi icin fark edilmemisti (test 3.2, 3.3).

### Hava kurallari (`tools/dunya/canli.js`, tablo `shared/canliCizim.js`)

Hava cizimleri canli dunya tablosundadir; `npm run gen:canli` uretir, `canli/` klasorune yazar.

| Dosya (`canli/`) | Kare | Capa |
|---|---|---|
| `yagmur_damla`, `firtina_damla` | 3x9, 6x12 | damlanin alt ucu |
| `sicrama` | 7x4, 3 kare | carpma noktasi |
| `sis_tul` | 96x24, 2 bicim | orta |
| `simsek` | 24x48, 3 bicim | kolun dibi, orta iki sutunun arasi |
| `simsek_vurus` | 28x14 | vurus noktasi |

- **Damla dustugu yone egiktir**: parlak ucu sol altta, kuyrugu sag ustte. Cizimin egimi
  `yagis.js` `egim`ine uymali; birini degistirirsen otekini de degistir.
- Saydamlik PNG'dedir. Hava oturunca kod saydamlik eklemez (yuzlerce damlada `save/restore` olmasin).
- **Simsek parcasinin ilk ve son satiri degismez**: yalniz x 11 ve 12 opak, iki yani simetrik.
  Parcalar vurus noktasindan ekranin tepesine ust uste, kimi aynali dizilir; baska bir satir
  kolu kirar (test 4.1f, 4.1g). Yeni bicim: `SIMSEK_KOL`'a bir satir, tabloda `kare`'yi artir.
- Sis tulu en cok alfa 90'dir ve yan sutunlari bostur: oyuncuyu ortmez, seridin kenari gorunmez.
- Bu satirlara `isik: true` KONMAZ: isik katmanina degil, dogrudan ekrana basilirlar.

### Yeni ekin cizimi eklemek

1. `tools/dunya/ekin.js`: `TARIF`'e bitki yerleri ve dort asamanin izgarasi, `YESIL`'e buyuyen
   ekinin, `OLGUN`'a olgun ekinin renkleri.
2. `tools/dunya/kaynakSeti.js` `TABLO`: `['crop_onion', () => E.ekin('onion'), 4, null]`.
3. `npm run gen:kaynak` (dosyada yer tutucu varsa `:force`), sonra `tools/yapi-katalog.js` 'ekinler' sahnesine ekleyip bak.
4. `tests/yapi-cizim.test.mjs`: `EKINLER` listesine adini yaz (2.2, 2.3).

Tabloya yazilmamis ekine `npm run gen:assets` gecici bir yer tutucu serit cizer (bolum 34).

### Yeni yapi cizimi eklemek

1. `tools/dunya/yapi.js`: `Tuval` donen bir fonksiyon (ve yikigi). Palet `nesne.js` ve
   `kaynak.js`'ten; `parca()` 1 px anahati kendisi ekler.
2. `tools/dunya/kaynakSeti.js` `TABLO`: `['fence_stone', Y.tasDuvar, 1, 'bina', CIT]` gibi bir satir.
3. `npm run gen:kaynak` yeni dosyalari yazar; var olan cizimi degistirdiysen
   `npm run gen:kaynak:force` (degismeyen cizimler bayt bayt ayni cikar).
4. `tools/yapi-katalog.js` `YAPILAR` ya da `SAHNELER`'e ekle, `npm run yapi:katalog` ile bak.
5. Resim yerinde degistiyse `client/js/assets.js` `GORSEL_SURUMU`'nu bir artir. Veriye yeni bir
   resim ALANI ekledinse (`spriteWet` gibi) ayni dosyadaki `buildImageManifest`'e de ekle: listede
   olmayan resim yuklenmez ve oyunda sessizce cizilmez.
6. `tests/yapi-cizim.test.mjs`: `OLCU` tablosuna olcusunu yaz (1.1, 1.7); `gate` ya da `barrier`
   ise 1.3 ve 1.6 listelerine adini ekle.

### Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run gen:kaynak` | tablodaki eksik PNG'leri ve maskelerini yazar, var olani ezmez |
| `npm run gen:kaynak:force` | hepsini yeniden yazar |
| `npm run gen:canli`, `gen:canli:force` | ayni isi hava (ve canli dunya) cizimleri icin yapar |
| `npm run yapi:katalog` | `onizleme/yapi/katalog.png`: 4x ve gercek boyut, cit sirasi, dikey cit, tarlalar, ekin asamalari, yildirim atesi, yagmur, firtina, sis, simsek, karakter boyu |


## 46. E rozeti ve etkilesim (gorsel yenileme 3, 7. parca)

E ile yapilacak bir sey varsa hedefin USTUNDE piksel bir "E" tusu belirir, altinda adi yazar.
Hedefin cevresindeki eski sari kutu ve ust banttaki "E ile topla / konus / ac / gir" yazilari kalkti.

### Ne zaman gorunur

- Rozet surekli degil, yalniz hedef menzildeyken vardir: en yakin etkilesilebilir entity 36 px
  (`HEDEF_MENZILI`), en yakin kapi 26 px (`PORTAL_USE_RANGE`) icinde. Ikisi de varsa yakin olan.
- Belirme 3 karedir (kucuk, sicrar, oturur), kare basina 60 ms (`ROZET_KARE_MS`); son kare durur.
  Hedef degisince ya da gidip gelince bastan baslar; ayni hedefin hali degisince baslamaz.
- Rozet ve adi isiktan, havadan ve oteki etiketlerden SONRA cizilir: gece ve siste de okunur.

### Soluk rozet

**E'ye basinca sunucu reddedecekse rozet soluktur** (sayfanin ikinci satiri), adi da soluk yazilir.
Haller: ugras seviyesi yetmiyor; gereken alet ne elde ne cantada (cantadaki yeter, sunucu kendisi
kusandirir); baskasinin kapisi; baskasinin tarlasi; baskasinin sandigi, oyuncu o parselin icinde
degilken. Rozet bir TAHMINDIR, izin degil: karar yine sunucunun. Sunucuda bu kurallardan biri
degisirse (`startGather`, `toggleGate`, `interactFarm`, `canReachChest`) `client/js/etkilesim.js`
de degismeli.

### Ust bantta ne kalir

Bant yalniz rozetin soylemedigini yazar; gerisinde gizlidir.

| Hedef | Ust bant |
|---|---|
| Seviye yetmiyor (kirmizi) | `Huş Ağacı — Odunculuk sv.8 gerekli` |
| Alet yok (kirmizi) | `Meşe Ağacı — balta gerekli` |
| Arazi kapisi | `Ahşap Kapı — açık` ya da `— kilitli`; baskasininsa sonuna ` · Sahibi` |
| Baskasinin oteki yapisi | `Sandık · Sahibi` |
| Bos kiralik bina tabelasi | `Batı Dükkânı — kiralık` |
| Bina kapisi, NPC, istasyon, les, stant, kendi yapisi, hersey tamam kaynak | yazmaz |
| Hedef yok | ustunde durulan arazi (`senin arazin`, `... adına kayıtlı`, `boş arazi ...`) |

### Yer

- Yazi cizimin GORUNEN tepesinin 6 css px ustunde, rozet yazinin 15 css px ustundedir. Gorunen
  tepe, resmin ustundeki bos satirlar dusulunce kalan boydur: cevherin 7, yikik tabelanin 19 bos
  satiri rozeti havada birakmaz. Cok kareli seritte (agac, ekin) en uzun kare gecerlidir.
- Ustunde zaten yazisi olan hedefte (NPC, stant, kiralik tabela) ad ikinci kez yazilmaz, rozet o
  yazinin ustune cikar. Stant ve tabela yazisi da ayni tepeye oturur. Hedefin yazisi hangisi olursa
  olsun butun oteki etiketlerden sonra yazilir.
- Alcak bir hedefin (tarla, yikik tabela, yerdeki esya) onunde durunca yerel oyuncunun KENDI adi
  hedefin adina ya da rozete biner: bindigi surece yazilmaz. Baska oyuncularin adi hep yazilir.
- **Kapi:** haritada kapinin boyu yazmaz; rozet kapi noktasindan 40 dunya px yukaridadir
  (`KAPI_TEPE`). En uzun kapi (Kale) 38 px'tir; daha uzun bir kapi cizersen bu sayiyi buyut.
- Ekranin ust kenarinda yazi ve rozet birlikte asagi kayar. Ust ortada HUD varsa onun altindan
  baslar: telefonda esya cubugu (`#hotbar`), her ekranda acik ust bant (`#target-info`). Yeri koda
  yazili degil, sayfadan olculur (`hud.js _ustOlc`): oyuna girince, pencere boyu ya da ust bandin
  yazisi degisince. Ust ortaya yeni bir HUD kutusu koyarsan o islevdeki listeye ekle; cubugun yerini
  yalniz CSS'te degistirmek icin bir sey yapma.
- Rozet dunyayla ayni piksel olceginde, tam sayi cihaz pikselinde basilir (%125 ve %150 ekranda
  da bulanmaz).

### NPC oyuncuya doner

NPC, 36 px (`HEDEF_MENZILI`) icine giren oyuncuya doner; oyuncu 44 px'ten (`NPC_BIRAKMA`) uzaklasinca
`data/npcs.json`'daki `facing` yonune geri doner. Caprazda titremez: yon ancak oteki eksen 1.3 kat
baskin olunca degisir. Yalniz cizimdir ve herkes kendi ekraninda NPC'yi KENDISINE bakar gorur;
sunucudaki yon degismez. Yeni NPC icin bir sey yapma.

### Yeni yapi, kaynak ya da kapi ekleyince

Hicbir sey yapma: yukseklik PNG'den okunur, ad veriden gelir. Iki istisna:

- `data/resource_nodes.json`'da yeni bir `tool` turu kullandiysan `client/js/etkilesim.js`
  `ALET_ADI`'na Turkce adini yaz (test 2.3).
- Etkilesilecek yapida `data/buildables.json` `interact: true` olmali; `false` ise rozet cikmaz.

### Dosyalar

| Dosya | Icinde |
|---|---|
| `tools/ikonlar/hud.js` `ROZET` | tusun harf izgaralari (3 kare x acik/soluk) |
| `assets/sprites/ui/e_rozeti.png` | 48x32: 3 sutun (belirme) x 2 satir (0 = acik, 1 = soluk) |
| `client/js/etkilesim.js` | hedefin adi, soluk mu, ust bant yazisi, HUD payi, NPC'nin yonu, sureler ve menzil (DOM yok) |
| `client/js/main.js` `updateTarget` | hedefi secer, ust bandi yazar |
| `client/js/ui/hud.js` `setTarget`, `_ustOlc` | ust bant; HUD'un ust ortada orttugu yer (hesabi `etkilesim.js ustPay`) |
| `client/js/render/renderer.js` `_cizimTepesi`, `_drawLabels` | yukseklik, yazi ve rozetin yeri |
| `client/js/render/renderer.js` `_npcYonu` | oyuncuya donen NPC'ler |
| `client/js/render/sprites.js` `drawRozet` | PNG'den dogru hucreyi basar |

### Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run gen:ikonlar` | eksikse `e_rozeti.png`'yi (ve oteki ikon sayfalarini) yazar, var olani ezmez |
| `npm run gen:ikonlar -- --force` | hepsini yeniden yazar |
| `node tests/etkilesim.test.mjs` | cizim, tablo, yerlesim ve NPC donusu testleri (sunucu gerekmez) |

## 47. Uyuyan chunk'lar (sunucu)

Sunucu yalniz bir oyuncunun gordugu chunk'lari isler. **Uyanik** = butun oyuncularin 3x3 chunk'lari (`Scene#_uyanikChunklar()`); geri kalani uyur. Sahne ne kadar buyurse buyusun tick maliyeti oyuncu sayisiyla orantili kalir.

- `tick` her turda uyanik entity'leri TEK diziye kopyalar (`_uyanikEntityler()`) ve `_tickNodes`, `_tickMobs`, `_tickDrops`, `_tickFarms` bu diziyi gezer. `scene.islenen` son tick'te dizideki entity sayisidir; uyanik chunk'lardaki HER entity sayilir (oyuncu, NPC, istasyon, arazi yapisi dahil), yalniz canavar/kaynak degil.
- **Yeni bir tick isi yazarken `this.entities` yerine `tick`'in uyanik dizisini kullan.** Butun sahneyi gezmesi gerekiyorsa seyrek yap (esya taramasi gibi: saniyede bir). Dizi tick basinda kurulur: tick sirasinda silinen entity dizide kalir, her dongu `!this.entities.has(e.id)` ile onu atlamali (yoksa silinen entity chunk indeksine geri girer).
- Kacirilan zaman icin sayac degil **saat damgasi** tut (`deadUntil`, `respawnAt`, `plantedAt`): chunk uyaninca ilk tick "vakit gelmis" gorur, ayrica bir sey yapmak gerekmez. Ekinin ag durumu 5 sn'de bir tazelendigi icin uyanista hemen tazelenir; ayni yol (`_uyanisYakala`) dolmus kaynagi ve suresi dolmus olu canavari da hemen yakalar, cunku oyuncu tick'ten SONRA gelebilir (gecit, ayni sahnede arac, tick'te bayilip baslangica tasinma).
- Kavga ortasinda uyuyan (`chase`/`flee`/`return`) canavar evine doner, tam canla ve bosta (`_mobEveDon`). Ayrildigi nokta kimse tarafindan gorulmez; ev genelde gorulmez (tek oyuncuda bagli alan <= 260 px ve birakma mesafesi ~290 px ayni 3x3 icinde kalir) ama iki oyuncu ya da genis zoomda ev baska birinin alanina dusebilir ve canavar orada beliriverir.
- Uyuyan chunk'ta suresi dolan yer esyasi de silinir (saniyede bir tam tarama).
- **Snapshot** ag durumunu (`netState` + fark) yalniz gorulen chunk'lar icin hesaplar; `scene.snapshotIslenen` son snapshot'taki entity sayisidir. Kume tick'ten kopyalanmaz, o anki oyuncu konumlarindan kurulur: gecitle gelen oyuncu tick'ten SONRA sahneye iner, ilk paketi eksiksiz olmali (uyuyan chunk'taki ekin, kaynak ve olu canavar o anda yakalanir, fark hesabindan ONCE).
- Test: `tests/uyku.test.mjs` (olcum: 3x3 ve 20x20 chunk'lik sahnede ayni `islenen`, bkz. spec 1).
- **Olcum** (bu PC, 3 kosu): oyuncusuz butun gercek sahneler 0.324 -> 0.033-0.039 ms/tick; 20x20 chunk'lik sentetik bolge, 12 200 entity (orman yogunlugu): oyuncusuz 4.1-4.3 -> 0.031-0.033 ms, tek oyuncuyla 6.7-7.4 -> 0.34-0.38 ms (tick + her 2. tickte snapshot).

## 48. Sınır fırçaları: orman, uçurum, kaya yığını

Büyük bölge haritalarının kenarı bir **sınır** ile kapanır: oyuncu haritanın ucundan dışarı bakmaz, kenara yürüyemez. Üç fırça var: **orman** (gövdeli ağaç sırası, içi koyu orman), **uçurum** (yükselen taş yüz, üstünde düzlük) ve **kaya** (kaya yığını; ikincil fırça, daha az kullanılır). Boyanan sınır yürünmez; kesilmez, kırılmaz, hiçbir etkileşime cevap vermez. Tasarım: `docs/superpowers/specs/2026-12-21-sinir-dekoru-design.md`.

### Haritaya eklemek

1. Tiled'da haritayı aç: **Map -> Add External Tileset...** -> `assets/tilesets/sinir_zemin.tsj`. Set listenin sonuna eklenir; var olan karoların numarası kaymaz.
2. `derin` katmanının hemen üstüne (`nesneler`'in altına) yeni bir karo katmanı aç; adı tam olarak `sinir` olsun. Katman yoksa harita eskisi gibi çalışır. Meadowbrook'un katman sırası testi (8.2) `sinir`'i bu yerde kabul eder.
3. `sinir` katmanını seç -> Terrain Sets panelinden `orman`, `ucurum` ya da `kaya` takımını seç -> Terrain Brush ile boya. Geçiş karolarını Tiled seçer; iç karonun üç çeşidi Tiled olasılığıyla karışır.

Karolar 16x48'dir: resim hücrenin altına hizalıdır, üstü iki karo yukarı taşar. Tiled'da nasıl görünüyorsa oyunda da öyle görünür; chunk'ın en üst satırındaki uçurum yüzü üst chunk'a taşar, chunk sınırında kesik olmaz. Karolar chunk pişirilirken bir kez çizilir, FPS'e kalıcı maliyeti yoktur. M panelinde orman koyu yeşil, uçurum gri, kaya koyu gri görünür.

### Boyarken

- **Bantları en az 3 karo kalınlığında boyayın** (4 ve üstü daha iyi). Ağaç sırası ve uçurum yüzü kendi hücresinden iki karo yukarı taşar; 3 karodan ince bantta taşan ağacın ya da yüzün arkasında orman ya da düzlük kalmaz, çimin üstünde havada durur.
- Kenarı cetvel gibi düz çekmeyin, girintili çıkıntılı boyayın: uzun düz kenarda aynı karo her 16 pikselde bir tekrar eder ve göze batar.
- **Yön:** yüksek tarafı kuzeyde olan kenar (bandın güney kenarı) yukarı taşar; oyuncu önünde durup ağaç gövdelerini ya da uçurum yüzünü görür. Bandın kuzey kenarı taşmaz, yalnız kenar dudağı ya da ağaç tepesi görünür. Doğu ve batı kenarları yan profildir: uçurumda düzlüğün yanında beş piksellik bir taş duvar şeridi (batıya bakan yan aydınlık, doğuya bakan gölgede); kenar bir sütun yana kayınca basamakta kısa bir yüz parçası çıkar ve yan şeritle birleşir.
- **İki fırça buluşurken araya tam bir köşe sütunu (ya da satırı) boş bırakın.** Tiled'da üç fırça aynı katmanda birbirinden bağımsızdır ve bir hücrede tek karo durur: en son boyadığınız fırça dokunduğu hücreleri alır, öbür fırçanın köşelerini boş sayar. Bu yüzden bantları üst üste bindirmek işe yaramaz; ikinci fırça birincinin kenarını keser ve birleşimde ince çim şeritleri kalabilir. Araya tek bir boş köşe sütunu bırakırsanız iki yandaki hücrelerin ikisinin de iki köşesi sınırdır: ikisi de katı kalır, iki fırçanın kenarı da görünür (deneme haritasının kuzeydoğusunda orman uçurumun yan duvarına böyle dayanır). İki köşe sütunu boş kalırsa aradaki hücrenin hiç sınır köşesi olmaz; orası yürünür bir yol olur ve sızıntı testi yakalar. Bantlar yalnız çapraz köşeden değerse de birleşimde tek köşesi sınır olan, yürünür bir hücre kalır.
- Deneme haritası ve önizleme iki fırçanın köşesi aynı hücreye düşünce hücreyi öncelikli fırçaya verir (uçurum > kaya > orman) ve iki fırçanın köşelerini birlikte sayar. Bu yalnız üreticinin (`npm run gen:sinir-deneme`, `--onizleme`) kuralıdır, Tiled böyle yapmaz: deneme haritasının güneydoğusunda kaya yığınının orman bandıyla buluştuğu hücreleri Tiled'da yeniden boyarsanız değişirler, hücreyi son boyanan fırça alır. Kendi haritanızda yukarıdaki tek boş köşe kuralını kullanın.
- Su kenarında sınır suyun üstüne biner: bandı kumun ve sığ suyun üstünden derin suya kadar uzatın, yoksa kıyıda tek köşeli bir hücreden sızılır.
- Geçit bırakacağınız yerde bandı boş bırakın ve yürüme geçidinin (`kind: portal`, `mode: walk`) dikdörtgenini harita kenarına kadar çizin: dikdörtgenin içindeki kenar kareleri sızıntı sayılmaz.

### Çarpışma ve ışık

`sinir` katmanında en az iki köşesi sınır olan hücre yürünmez (suyla aynı kural); tek köşeli hücre (bandın ucu) yürünür. Tür: üç fırça da `duvar`; ışığı tam keser, gece fener ışığı sınırın arkasına sızmaz. Tek istisna **ön yüz**: güneye bakan hücre ve hemen üstündeki hücre `alcak` olur (yine yürünmez ama ışığı geçirir; fener dibindeyken ön sıra ağaçlar ve uçurum yüzü aydınlanır). Bu ancak ikisinin kuzeyinde `duvar` kalan bir sınır hücresi daha varsa olur; ince bantta ve haritanın en dış halkasında hücreler `duvar` kalır. (Orman bilerek `govde` değildir: `data/tile_shadows.json`'da gövdenin gölgesi karenin ortasında küçük bir lekedir ve kısmi gölgeli kare ışını durdurmaz; orman bandının aralarından ışık sızardı.) Boyadıktan sonra:

```
npm run harita:carpisma          # rapor: "N kare değişecek"
npm run harita:carpisma:force    # collision_oto'yu yazar
```

### Sızıntı testi (`npm test`)

`tests/sinir.test.mjs`, `data/scenes.json`'da kapalı olmayan her sahnede oyuncunun başladığı noktadan (`player_start`) ve her varış noktasından (`entry`) yürüyerek nereye varılabildiğine bakar. Varılan kare haritanın en dış halkasındaysa ve bir yürüme geçidinin içinde değilse sızıntıdır:

```
KALDI  3.1 yeni_bolge: kenar sızıntısı yok  yeni_bolge: 3 kenar karesi geçit dışında yürünür (40,0 41,0 42,0)
```

Anlamı: sınır boyasında bir boşluk var. Parantezdeki karelere (x,y, karo cinsinden) bakın; o kenara giden yolu bantla kapatın ya da oraya bir geçit koyun, sonra `npm run harita:carpisma:force` ve yine `npm test`. Katı sayılan yalnız haritanın çarpışma katmanlarıdır (`collision_oto`, `collision_elle`); spawn'lar (ağaç, kaya, canavar) sayılmaz, çünkü kaynak kesilir, canavar yürür.

Haritada `player_start` ya da varış noktası yoksa, ya da hepsi katı bir hücrenin içindeyse yürüyüş hiç başlamaz ve test hiçbir şey denetleyemez; o zaman geçmez, `yeni_bolge: başlangıç noktası yok ya da duvar içinde; sızıntı testi bir şey denetlemedi` diyerek kalır. Başlangıç noktasını yürünür bir hücreye taşıyın.

### Deneme haritası

`assets/maps/sinir_deneme.tmj` (64x40) üç fırçayı da gösterir: batıda derin su ve kumlu kıyı; kuzeyde orman bandı ve ortasındaki yolun ucunda Meadowbrook'a yürüme geçidi; doğuda uçurum (güney yüzü 32. satırda, tam chunk sınırında) ve dibinde kaya yığını; güneyde orman bandı; ortada başlangıç noktası ve gece ışığının sınırda kesildiğini görmek için iki fener.

Normal oyunda bu sahne **kapalıdır** (`data/scenes.json`: `"kapali": true, "deneme": true`); hiçbir geçit ona gitmez. Ayrı bir deneme sunucusunda açmak için (kendi oyununuza ve `crocus.sqlite`'a dokunmaz):

```powershell
$env:DENEME_SAHNE='sinir_deneme'; $env:PORT='8096'; $env:HOST='127.0.0.1'; $env:DB_FILE='data/db/dunya-deneme.sqlite'; npm start
```

Tarayıcıda `http://127.0.0.1:8096` açın. Bu sunucuda her giriş deneme haritasının başlangıcına düşer; kuzeydeki geçitten yürüyünce Meadowbrook'a geçilir. Ortam değişkenleri o PowerShell penceresinde kalır: iş bitince pencereyi kapatın, yoksa aynı pencerede sonraki `npm start` da deneme sunucusu olur. `DENEME_SAHNE`'ye `"deneme": true` olmayan bir sahne yazılırsa sunucu açılmaz ve nedenini söyler. Aynı veritabanıyla `DENEME_SAHNE` olmadan açılan sunucuda, deneme haritasında kalmış karakter varsayılan sahnenin başlangıcına düşer.

Deneme haritasını Tiled'da istediğiniz gibi boyayın. Bozulursa `npm run gen:sinir-deneme:force` ilk haline döndürür (`--force` olmadan var olan dosyaya dokunmaz). `node tests/sinir.test.mjs` deneme haritasını da denetler: sızmıyor mu, üç fırça var mı, geçit ve başlangıç yerinde mi, uçurum yüzü 32. satırda mı.

### Fırçayı yeniden çizmek

Karoların çizimi `tools/dunya/sinir.js`, düzeni (hangi karo nerede) `tools/dunya/sinirDuzen.js` içindedir. Çizimi değiştirdikten sonra:

```
npm run gen:sinir:force                     # sinir_zemin.png ve .tsj
node tools/gen-sinir-zemin.js --onizleme    # onizleme/sinir/firca-onizleme.png: örnek sahne, Tiled gibi dizilmiş
```

Düzen (sütun = köşe biti, satır = fırça ve çeşit) değişmedikçe boyanmış haritalar bozulmaz. Düzeni değiştirirseniz bütün `sinir` katmanları yeniden boyanmalıdır.

## 49. Büyük bölge: Meadowbrook ovası

`assets/maps/meadowbrook_ovasi.tmj` (768x672 karo) oyunun **Meadowbrook** haritasıdır: `data/scenes.json` içindeki `meadowbrook` kaydı onu gösterir, yeni karakter orada başlar. Harita elle çizilmez, **üretilir**. Üç kaynağı var: sayılar `tools/bolge/tarif.js` dosyasında, kasabanın ortası Tiled'da düzenlediğiniz `assets/maps/meadowbrook.tmj` haritasında, dışarıdaki 36 yer de (kamp, kule, değirmen...) yine Tiled'da düzenlediğiniz `assets/maps/yer/` klasöründedir (bölüm 50). Tasarım: `docs/superpowers/specs/2026-12-24-buyuk-bolge-arazi-design.md`, `2026-12-25-buyuk-bolge-yerler-design.md` ve `2026-12-26-buyuk-bolge-yasam-design.md`.

### Bölgede ne nerede

Koordinatlar karodur (Tiled'ın sol altta gösterdiği sayı). 36 yerin listesi bölüm 50'dedir. Yer adları yalnız bu belgede, `tarif.js` içinde ve küçük haritaların dosya adlarında durur; oyuna ve M haritasına ad ya da numara yazılmaz (beş durağın adları hariç: araba menüsünde görünürler).

| Yer | Yaklaşık karo | Not |
|---|---|---|
| Kasaba (parça) | 546,112 - 609,159 | `meadowbrook.tmj` buraya birebir oturur |
| Kasabanın dış mahalleleri | 486-673, 95-176 | 14 ev, üç inşaat yeri, güney kapısı 584,174 |
| Kuzey gölü, güney gölü | 99,130 ve 264,282 | güneydekinde adacık var |
| Nehrin ayrıldığı yer | 436,432 | kollar güneye ve doğuya gider |
| Orman | kuzey gölünün çevresi ve doğusu, doğu kenarı, nehrin ayrıldığı yer | gövdelerin arasından yürünür |
| Bozkır | batı kenarı, güneybatı, doğu çıkışının çevresi | kuru ot, akasya |
| Kayalık | kuzeybatı, kasabanın kuzeyi, güneydoğu | kaya öbekleri |
| Çıkışlar | kuzey 354, batı 345, doğu 433 | bariyerle kapalı |

Zemin katları (kuzey düzlüğü, göl ormanı, ova, güney) alçak taş duvarlarla ayrılır; 12 geçitten (rampa, merdiven, eşik) çıkılıp inilir.

### Üretmek ve bakmak

```
npm run gen:bolge                              # dosya yoksa yazar, varsa dokunmaz
npm run gen:bolge:force                        # yeniden üretir
npm run gen:bolge -- --onizleme                # bütün bölge küçük resim: onizleme/bolge/uretilen.png
npm run gen:bolge -- --pencere 484,122,40,22   # x,y,en,boy: o yer oyundaki karolarla
```

40x22 karo, oyuncunun bir ekranda gördüğü kadardır. `--pencere` birden çok kez yazılabilir ve haritayı değiştirmez. Aynı tarif her zaman aynı dosyayı verir; tarifi, parçayı, bir yer haritasını ya da üreticiyi değiştirip `gen:bolge:force` çalıştırmazsanız `npm test` "commitli dosya guncel" satırında kalır.

### Kasabayı Tiled'da düzenlemek

1. `assets/maps/meadowbrook.tmj` haritasını açın, düzenleyin, kaydedin (bölüm 42).
2. `node tools/harita-carpisma.js assets/maps/meadowbrook.tmj --force`: küçük haritanın kendi çarpışması.
3. `npm run gen:bolge:force`: değişikliği büyük bölgeye taşır.
4. `npm test`.

Büyük bölgeye **geçenler**: zemin (`acik_cim`, `yol`, `kum`, `su`, `derin`), `nesneler` (Tiled'da nesneye verdiğiniz özelliklerle birlikte), `canli`, `spawns` (insanlar, istasyonlar, kaynaklar, hayvanlar), `stalls` (tezgahlar), `buildings` (kiralık binalar), `zones` içindeki kapılar, varış noktaları ve başlangıç noktası (`player_start`). Hepsi olduğu gibi gelir, yalnız yerleri kayar. **Geçmeyenler**: `cim` ve `collision_oto` (büyük haritada yeniden üretilir), `lights`, `collision_elle`; düşman balçıklar (`mob_slime`); kasabanın eski güvenli bölgesi (yerine bütün mahalleleri saran `kasaba` bölgesi geçerlidir); yolları kapatan `bariyer` ve `devrik`; eski harita kenarını tutan ağaç sıralarının çoğu. Çevredeki otlar ve ağaçlar kasabaya göre yeniden yerleşir. Küçük haritanın boyunu (64x48) değiştirmeyin: üretici parçayı bu ölçüde oturtur.

**Büyük haritayı (`meadowbrook_ovasi.tmj`) Tiled'da düzenlemeyin**; açıp bakmak serbesttir. Kasabanın ortası için `meadowbrook.tmj` haritasını, 36 yer için `assets/maps/yer/` içindeki haritaları (bölüm 50), serpilen canlı ve kaynaklar için `yasam.js` dosyasını (bölüm 51), geri kalanı için `tarif.js` dosyasını değiştirip yeniden üretin. Büyük haritada elle yapılan değişiklik `npm test`'i "commitli dosya guncel" satırında bırakır ve üreticiyi durdurur (aşağıda). Çarpışmasını da üretici yazar: `npm run harita:carpisma` büyük haritayı denetler, `npm run harita:carpisma:force` ise "atlandı" deyip geçer. Bir karonun `taban` ya da `engel` özelliğini değiştirdiyseniz büyük harita için `npm run gen:bolge:force` çalıştırın.

Üretici şu durumlarda durur ve hiçbir şey yazmaz:

- **Büyük harita Tiled'da değişmişse.** `gen:bolge:force` bunu haritanın `ozet` özelliğinden anlar ve "harita Tiled'da elle değiştirilmiş, üstüne yazılmadı" der. Dosyayı başka yere taşıyın, `npm run gen:bolge` ile yeniden üretin, istediğiniz değişikliği kasabanın haritasına, o yerin haritasına ya da `tarif.js` dosyasına işleyin. `ozet` özelliğini elle değiştirmeyin.
- **Kasaba haritasında taşınamayacak bir şey varsa.** Zemin katmanlarına yalnız `meadow_zemin` karoları konur ve haritaya yeni katman eklenmez. Başka bir setin karosunu ya da tanımadığı bir katmanı (örneğin `yukselti`) görünce adını ve karesini yazar (`"yol" katmanı 30,20: "tas_yol" karosu (bolge_zemin)`); o kareyi `meadow_zemin` fırçasıyla boyayın ya da katmanı silin. `spawns` katmanına yalnız `meadow_spawn` karosu, `zones` katmanına yalnız bilinen türde nesne konur.
- **Kasabanın bir spawn'ı, tezgahı, tabelası, kapısı ya da varış noktası büyük haritanın bir engeline düşüyorsa** (yeni ev, sur, su, kat duvarı). Katmanı, küçük haritadaki kareyi, türü ve büyük haritada orada ne olduğunu yazar: `"spawns" katmanı 60,46: station_well buraya konamaz, büyük haritada 606,158 karesinde su var`. Nesneyi `meadowbrook.tmj` içinde boş bir kareye taşıyın.
- **36 yerin haritalarından biri eksik ya da sorunluysa.** Dosyayı, katmanı ve kareyi yazar; iletiler ve çözümleri bölüm 50'dedir.
- **Bir canlıya ya da kaynağa yer kalmamışsa.** Bölgeyi, türü, istenen ve sığan sayıyı yazar; çözümü bölüm 51'dedir.
- **Kasaba tarifi çakışıyorsa.** Bir ev, bahçe ya da inşaat yeri yola, suya veya başka birine binerse hangisi olduğunu ve karosunu yazar (`ev 621,125 bahçesi: 629,124 yola çok yakın`); `tarif.js` içindeki `kasaba` sayılarını düzeltin. İnşaat yerinin genişliği çift olmalıdır: kapı ortadaki iki karodur, bariyer onu kapatır.
- **Balık ya da ördek elipsi karaya taşıyorsa.** `tarif.js` içindeki `canli` sayılarını düzeltin.

### Satılık parseller

Bölgede 44 parsel vardır, hepsi yatay 20x9 karo: `Kuzey 1`-`Kuzey 12`, `Doğu 1`-`Doğu 6`, `Batı 1`-`Batı 6`, `Güney 1`-`Güney 20`. `tarif.js` içindeki `parseller` listesi 22 alanın (20x20) köşesini tutar; her alan üst üste iki parseldir, aralarında iki karo patika payı kalır (`parselYarisi`). `parselAdlari` önce üst, sonra aynı sırada alt yarıların adlarıdır; üretici onları `plots` katmanına yazar. Boy bilerek küçük: 20x20'nin çevresi 76 çit ister, parsel başına yapı sınırı 150 (`maxPerPlot`); 20x9 54 çitle kapanır.

**Parsel adı kalıcı anahtardır.** Sahiplik veritabanında ada yazılır (bölüm 20): adı değişen parsel sahibini kaybeder, iki ad yer değiştirirse araziler de sahip değiştirir. Bölge yayındadır: adları değiştirmeyin, sırayı bozmayın; yeni parseli iki listenin de **sonuna** ekleyin. Bir ad eksikse ya da iki kez yazılmışsa üretici kaç parsel ve kaç ad olduğunu söyleyip durur. Yalnız yeri değişen parselin sahibi aynı kalır.

Parselin içinde katı kare, su ve spawn olmaz; `tests/kasaba-spawn.test.mjs` bunu denetler.

### Sık değişen sayılar

Sık değişen sayılar `tarif.js` içindedir: `kasaba` (evler, sur parçaları, inşaat yerleri), `cicekTarlalari`, `aycicegiObekleri`, `canli`. Geri kalan bitkileri `tools/bolge/bitki.js` dağıtır. Ayçiçeğini az tutun: uzun bitkilerin her biri gece ayrıca çizilir.

### Değişikliği oyunda denemek

Kendi kaydınıza dokunmadan bakmak için aynı haritayı ayrı bir kayıtla açın (proje klasöründe, PowerShell ya da bash):

```
node --env-file=config/dunya-deneme.env server/index.js
```

Tarayıcıda `http://127.0.0.1:8096`; isim yazıp girilir, kayıt `data/db/dunya-deneme.sqlite` dosyasındadır. Gece için `config/dunya-deneme-gece.env` (port 8093). İkisi aynı kaydı kullanır, aynı anda açmayın.

Bölgenin hava şansı `data/weather.json` içindeki `byScene` altında `meadowbrook` adıyla, sis hücresi `data/scenes.json` içindeki `sis` ile ayarlanır.

### Yükselti fırçası

`yukselti` katmanı `yukselti_zemin` setiyle boyanır; üç takımı var: çim, kuru ve kaya. Zeminin türüne uyanı seçin.

- **Dolu köşe yüksek taraftır.** Yüksekte kalacak alanın tamamını boyayın; duvar, boyanan alanın kenarında çıkar. Yüksek taraf kuzeydeyse oyuncu taş yüzü görür, güneydeyse yalnız üst kenarı.
- **Düzlüğün içi yürünür.** Dört köşesi dolu karo saydamdır ve engel değildir. Yalnız kenar karoları yürünmez; güneye bakan yüzde bir üstteki kare de yürünmez, çünkü taş yüz oraya taşar. Duvar alçaktır: ışığı kesmez.
- Geçit için duvarda boşluk bırakıp yerine geçit nesnesini koyun; adındaki sayı açıklığın karo genişliğidir:
  - güneye bakan taş yüzde `rampa4`, `rampa5` ya da `merdiven_tas` (6 karo);
  - yüksek taraf güneydeyken, yani duvarın yalnız üst kenarı görünürken `esik5`;
  - **yan duvarda** (doğuya ya da batıya bakan) `esik_dik4` ya da `esik_dik5`; bunlarda sayı kuzey-güney yönündeki açıklıktır.
- Boyadıktan sonra o haritanın çarpışmasını yazın: `node tools/harita-carpisma.js <harita.tmj> --force`. Büyük bölgede katları ve geçitleri elle boyamayın; `tarif.js` içindeki `katlar` ve `gecitler` sayılarını değiştirin.

### Girintili sınırda ışık sızması

Sınır bandını (bölüm 48) girintili boyarken **yan yana iki sütunun dolu köşeleri en az 2 köşe satırı boyunca üst üste gelsin**. Bant bir sütundan ötekine bundan fazla kayarsa araya ışığı geçiren kareler düşer ve gece fener ışığı sınırın arkasına sızar. Yan bantlarda aynı kural satırlar için geçerlidir. Üretici bu kurala kendisi uyar; elle boyarken siz gözetin.

### Böcekler: `ari` ve `cekirge`

Böceklerin yeri haritaya yazılmaz, bitkilerden çıkar. İkisi de karonun (istenirse tek bir nesnenin) `bool` özelliğidir:

| Özellik | Ne olur | Hangi bitkilerde |
|---|---|---|
| `ari` | gündüz, kuru havada arılar bu çiçekleri dolaşır | gelincik, lavanta, kantaron, ayçiçeği |
| `cekirge` | oyuncu yaklaşınca ottan çekirge zıplar | kuru ot |

Uğur böceği özellik istemez: `papatya` dibinde yaşar. Yeni bir çiçeğe arı gelsin istiyorsanız karosuna `ari` ekleyin (`tools/dunya/bolgeNesneSeti.js`). Her bitkide böcek olmaz; hangisinde olacağı nesnenin kimliğinden seçilir ve ekrandaki sayı sınırlıdır.

## 50. Yerler: 36 küçük harita

Büyük bölgenin (bölüm 49) dışarıdaki 36 yeri `assets/maps/yer/` klasöründe birer küçük Tiled haritasıdır. Bir yeri değiştirmek için **o küçük haritayı** düzenlersiniz; bir komut hepsini büyük haritaya taşır. Tasarım: `docs/superpowers/specs/2026-12-25-buyuk-bolge-yerler-design.md`.

### Hangi dosya nerede

Merkez, büyük haritadaki karodur.

| No | Dosya | Merkez | Ne var |
|---|---|---|---|
| 1 | `01-magara.tmj` | 149,17 | mağara ağzı, uyarı levhası, kemikler; gece yarasa çıkar |
| 2 | `02-kamp.tmj` | 219,321 | iki çadır, yanan ateş, fener, oturak kütükler; gezgin tüccar |
| 3 | `03-kule.tmj` | 465,406 | tepesi yıkık kule, moloz; gece dört iskelet |
| 4 | `04-degirmen.tmj` | 602,475 | yel değirmeni, çitli buğday tarlası; değirmenci; at arabası durağı (ışıklı) |
| 5 | `05-yikik-kopru.tmj` | 531,483 | nehrin iki kıyısında kalan köprü uçları; geçilmez |
| 6 | `06-eski-ev.tmj` | 22,219 | içine girilen ev harabesi, içinde büyümüş meşe |
| 7 | `07-ari-kovanlari.tmj` | 727,89 | beş kovan, çit, lavanta |
| 8 | `08-iskelet.tmj` | 97,477 | dev iskelet |
| 9 | `09-kafatasi.tmj` | 166,601 | dev kafatası |
| 10 | `10-dev-mese.tmj` | 203,145 | dev meşe, altında taş bank |
| 11 | `11-iskele.tmj` | 144,134 | üstünde yürünen iskele, sandal, balık askısı, fener; iki balık noktası |
| 12 | `12-maden.tmj` | 560,38 | maden ağzı (ışıklı), ray, maden arabası; madenci; iki taş, iki bakır damarı |
| 13 | `13-oduncu.tmj` | 401,63 | oduncu kulübesi, tomruk istifleri, fener; oduncu |
| 14 | `14-tas-cember.tmj` | 29,103 | dikili taşlar, taş kapı, ortada sunak; gece dört iskelet |
| 15 | `15-sinir-tasi.tmj` | 303,26 | sınır taşı, fener, bank |
| 16 | `16-devrik-araba.tmj` | 103,303 | devrilmiş at arabası, saçılmış fıçılar |
| 17 | `17-kuru-kuyu.tmj` | 143,429 | kurumuş kuyu, kırık çit |
| 18 | `18-kargali-agac.tmj` | 45,569 | kargaların konduğu kuru ağaç |
| 19 | `19-coban-agili.tmj` | 343,219 | çitli ağıl, sığınak, yemlikler, kuyu; çoban, altı koyun |
| 20 | `20-cicek-tarlasi.tmj` | 418,288 | pembe ağaç, bank, kovan; çevresi çiçek |
| 21 | `21-araba-duragi.tmj` | 580,262 | at arabası durağı (ışıklı), yol levhası, kuyu |
| 22 | `22-korkuluklu-tarla.tmj` | 676,274 | çitli buğday tarlası, korkuluk, balkabakları; üç karga |
| 23 | `23-mezarlik.tmj` | 719,372 | demir çitli mezarlık, anıt mezar, fener; tek kapıdan girilir; gece beş iskelet |
| 24 | `24-sig-gecit.tmj` | 300,565 | nehri geçiren basamak taşları, işaret direkleri |
| 25 | `25-yikik-kulube.tmj` | 422,506 | ormanda çökmüş kulübe, kuru kuyu |
| 26 | `26-demir-damari.tmj` | 614,594 | dört demir damarı, kayalar, maden arabası |
| 27 | `27-adacik.tmj` | 276,278 | çiğdem tutan heykel (ışıklı), bank, söğüt; yürüyerek varılmaz |
| 28 | `28-mezar-tasi.tmj` | 391,631 | taşa saplı kılıç, gelincikler |
| 29 | `29-yarasali-kovuk.tmj` | 735,612 | kaya kovuğu; gece yarasa çıkar |
| 30 | `30-eski-bostan.tmj` | 27,432 | yabani bostan, kırık çitler, korkuluk |
| 31 | `31-avci-kampi.tmj` | 343,429 | deri çadır, yanan ateş, deri germeler; avcı |
| 32 | `32-devrik-agac.tmj` | 409,437 | devrilmiş dev ağaç |
| 33 | `33-sandal.tmj` | 170,256 | kıyıya vurmuş delik sandal |
| 34 | `34-dag-duragi.tmj` | 322,66 | dağ yolunda at arabası durağı (ışıklı), fener, yol levhası |
| 35 | `35-koy-duragi.tmj` | 40,330 | köy yolunda at arabası durağı (ışıklı), fener, yol levhası |
| 36 | `36-vadi-duragi.tmj` | 722,420 | vadi yolunda at arabası durağı (ışıklı), fener, yol levhası, kuyu |

Her küçük harita 40x28 karodur; yerin merkezi soldan 20., üstten 16. karodur. Büyük haritadaki karoyu bulmak için merkezden 20 ve 16 çıkarıp Tiled'da gördüğünüz kareyi ekleyin: kulenin haritasında 10,5 karesi büyük haritada 465-20+10, 406-16+5, yani 455,395 karesidir.

### Bir yeri değiştirmek

1. Tiled'da dosyayı açın, örneğin `assets/maps/yer/03-kule.tmj`.
2. Düzenleyin: `nesneler` katmanında nesneleri, `spawns` katmanında insanları, hayvanları, canavarları ve madenleri taşıyın, silin, ekleyin; `yol` ve `kum` katmanlarında zemini boyayın.
3. Kaydedin.
4. `npm run gen:bolge:force`: bütün yerleri büyük haritaya taşır.
5. `npm test`.

Sonucu oyunu açmadan görmek için o yerin resmini çizdirin. İlk iki sayı merkezin 20 eksiği ve 16 eksiğidir; kule için:

```
npm run gen:bolge -- --pencere 445,390,40,28
```

Resim `onizleme/bolge/` klasörüne yazılır. Bu komut küçük haritanın son halini okur ama büyük haritayı değiştirmez; önce bakıp sonra 4. adımı yapabilirsiniz.

Küçük haritada otlar ve ağaçlar görünmez: onları üretici dağıtır. Nesnenizin resminin altına ve açtığınız toprağa bitki koymaz, yer değişince çevredeki bitkiler kendiliğinden yeniden yerleşir. Bir ağacı tam bir noktada istiyorsanız `nesneler` katmanına kendiniz koyun.

### Katmanlar

| Katman | Ne konur | Büyük haritaya geçer mi |
|---|---|---|
| `yol` | açılan toprak: `bolge_zemin` setinin `toprak_yol` fırçası | evet |
| `kum` | `meadow_zemin` setinin `kum` fırçası | evet |
| `nesneler` | `meadow_nesne`, `bolge_nesne` ve `yer_nesne` setlerinin nesneleri | evet |
| `spawns` | insan, hayvan, canavar, maden, balık noktası, at arabası: `meadow_spawn` setinin karoları | evet, kasabanınkilerin yanına |
| `altlik_...` (11 katman) | çevredeki gerçek arazi: çim, yol, su, duvar, köprü... | hayır, yalnız görmek için |

**Altlık neden kilitli?** `altlik_` ile başlayan katmanlar büyük haritanın o köşesinin kopyasıdır; yeri nereye koyduğunuzu görün diye oradadır. İçini `npm run gen:yerler` yazar. Kilidini açıp boyarsanız boyadığınız karo büyük haritaya gelmez ve sonraki tazelemede **silinir**. Nehri, yolu ya da duvarı değiştirmek için `tarif.js` dosyasını değiştirin (bölüm 49).

Bilinmesi gerekenler:

- **Nesnenin ayağı** resminin alt ortasıdır (bölüm 42, "Nesne koymak"). Ayak 40x28 karonun içinde kalmalıdır; resim dışarı taşabilir.
- Nesneyi yatay aynalayabilirsiniz (X). Döndürmek, baş aşağı çevirmek ve büyütüp küçültmek olmaz.
- **Gizlemek silmek değildir.** Gözünü kapattığınız bir katman ya da nesne büyük haritaya yine gelir. İstemediğiniz nesneyi silin.
- Nesneye ve spawn'a Tiled'da verdiğiniz ad ve saydamlık taşınmaz. Özellikler (Custom Properties) taşınır.
- Aynı kareye hem `yol` hem `kum` boyarsanız kum üstte kalır. Taş yolun üstüne boyanan toprak ve kum görünmez, taş kalır.
- Toprağı var olan bir yola bağlamak için boyayı o yolun üstüne kadar sürün; arada çim şeridi kalmaz.
- **Altlığa nesne koymayın.** `altlik_nesneler` katmanına konan nesne büyük haritaya gelmez, iki araç da bunu söyler. Bir istisna sessizdir: üreticinin kendi nesneleriyle aynı adı taşıyanlar (`tabela`, `devrik`, `bariyer`, köprü, rampa, merdiven...) üreticinin sayılır, uyarı verilmeden sonraki tazelemede silinir. Tabelayı da `nesneler` katmanına koyun.

### İnsanlar, hayvanlar, madenler ve duraklar (`spawns`)

`meadow_spawn` setinden karoyu haritaya sürükleyin; kuralları bölüm 42'deki "Spawn koymak" başlığındadır. Bu katmanda ayrıca:

- **Durak** `station_coach` karosudur (atlı araba); arkasındaki `araba_duragi` binası yalnız süstür. Arabaya `label` (string) özelliği verin: oyuncunun yolculuk menüsünde gördüğü ad odur (`Dağ Yolu Durağı`). Adsız arabada üretici durur. İki durağa aynı adı vermeyin.
- Gelen yolcu arabanın **bir karo altına** iner. Orayı boş bırakın, yakınında bir ateş ya da fener olsun.
- İnsanı arabadan en az iki karo uzağa koyun; yakın durursa E tuşu insan yerine arabayı açabilir.
- İskelet (`mob_skeleton`) yalnız gece çıkar.
- Buraya koyduğunuz canlı ve maden bölgenin sayısına dahildir: üretici çevreye o kadar az serper (bölüm 51).
- Koyunlar doğdukları yerin çevresinde beş buçuk karo gezinir. Ağılda onları kapıdan uzağa koyun, yoksa aralığı tutarlar.
- Bir yerde hiç spawn istemiyorsanız katmanın **içini boşaltın, katmanı silmeyin.** `npm run gen:yerler` yalnız katmanı hiç olmayan dosyaya ilk kuruluştaki spawn'ları yeniden ekler; var olan katmana, boş bile olsa, dokunmaz.

### Üretici durursa

`npm run gen:bolge:force` bir yerde sorun bulursa hiçbir şey yazmaz; bütün dosyalardaki sorunları birden sayar. Satırdaki iki sayı, Tiled'ın alt çubuğunda gördüğünüz karedir:

```
! yer haritaları büyük bölgeye taşınamıyor:
  yer/11-iskele.tmj "yol" katmanı 4,9 ve 3 kare daha: suyun üstü boyanamaz; bu kareyi silin
```

| İletide geçen | Ne yapmalı |
|---|---|
| `dosya yok` | `npm run gen:yerler` ilk sürümünü yazar |
| `dosya bozuk, okunamadı` / `Tiled haritası değil` | sağlam bir kopyasını geri koyun ya da dosyayı başka yere taşıyıp `npm run gen:yerler` çalıştırın |
| `harita sonsuz (infinite)` | Map > Map Properties > Infinite kutusunu kapatın |
| `harita 40 x 28 karo olmalı` | Map > Resize Map ile ölçüyü geri verin |
| `Tile Layer Format: CSV yapın` | Map > Map Properties > Tile Layer Format: CSV |
| `katmanı bir grup, içi okunmaz` | katmanları gruptan çıkarın |
| `katmanı tanınmıyor` | kendi eklediğiniz katmanı silin, içindekileri `yol`, `kum`, `nesneler` ya da `spawns` katmanına taşıyın |
| `katmanı iki kez var` | ikisini tek katmanda birleştirin |
| `katmanı kaydırılmış` | katmanın Horizontal Offset ve Vertical Offset değerlerini 0 yapın |
| `buraya konmayan karo` | boyanan katmanda o kareyi silin, katmanın kendi fırçasıyla boyayın (yukarıdaki tablo); nesneyi iletinin söylediği katmana taşıyın |
| `durağın adı yok` | arabayı seçip Custom Properties bölümüne `label` (string) özelliğini ekleyin, durağın adını yazın |
| `"kind" özelliği türü değiştirir` | spawn'ın Custom Properties bölümündeki `kind` satırını silin; başka bir tür istiyorsanız setten onun karosunu koyun |
| `çevrilmiş ya da aynalanmış karo` | kareyi silip fırçayla yeniden boyayın |
| `suyun`, `kat duvarının`, `bölge sınırının üstü boyanamaz` | o kareyi silin |
| `kıyıda kum kalmalı` | toprağı sudan bir kare uzakta bitirin |
| `pencerenin dışında` | nesneyi 40x28 karonun içine çekin |
| `boyu değişmiş` | nesneyi silip setten yeniden koyun |
| `döndürülmüş ya da baş aşağı çevrilmiş` | Rotation değerini 0 yapın ya da nesneyi yeniden koyun |
| `karo olmayan nesne` | dikdörtgeni, noktayı ya da yazıyı silin |
| `şablon nesnesi okunamaz` | sağ tıklayıp Detach seçin |
| `altlık katmanına konmuş nesne` | nesneyi iletinin söylediği katmana taşıyın |

### `npm test` kalırsa

Nesne silmek, taşımak ya da eklemek tek başına testi bırakmaz; kasabadakinin aynısı bir ev, bahçe ya da çit koymak da bırakmaz. Şunlar bırakır:

| Satır | Anlamı | Ne yapmalı |
|---|---|---|
| `4.1 ... uretec duruyor, once bunu duzeltin` | üretici bir yer haritasını büyük haritaya taşıyamıyor; satırın devamında dosya, katman, kare ve sorun yazar (yukarıdaki tablo) | listelenen yerleri düzeltin, sonra `npm run gen:bolge:force` ile üreticiyi yeniden çalıştırın |
| `4.1 ... harita eski` ve `6.9 commitli dosya guncel` | küçük harita değişti, büyük harita eski; 4.1 satırında hangi yerin değiştiği yazar | `npm run gen:bolge:force` |
| `4.2`, çoğu zaman `6.5 her yol ve patika bastan sona yurunur` ile birlikte | bir nesne yolun ya da patikanın ortasını kapatıyor; 4.2 satırında yerin numarası, nesne ve büyük haritadaki kare yazar | nesneyi yoldan en az bir karo uzağa alın |
| `4.3` | bir binanın önüne ya da ağıl, tarla, mezarlık gibi bir yerin içine meydandan yürünemiyor | önünü ya da girişi açın |
| `4.4` | iskelenin bir tahtasına ya da yıkık köprünün ucuna kıyıdan yürünemiyor | tahtaları kıyıya kadar uzatın, önünü açın |
| `4.5 ... kendi turunde isik verir` | bir nesnenin `isik` özelliğinde yanlış değer var; satırda nesne, yazdığınız değer ve geçerli türler yazar (`isik "fener", boyle bir tur yok`) | geçerli türlerden birini yazın, örneğin `lantern` |
| `4.5 isik duvar karesinde degil` | fener duvarın içinde, ışığı görünmez | feneri duvardan uzaklaştırın |
| `4.6 ... kapali cep`, `7.2 ... kapali cep` ile birlikte | nesnelerin arasında girilemeyen bir boşluk kaldı; 4.6 satırı yanındaki nesneyi yazar | aralarını açın ya da boşluğu kapatın |
| `6.2 ... spawn komsusuna varilir` | bir insana, hayvana, madene ya da balık noktasına yürünemiyor; satırda türü yazar | önünü açın ya da yürünen bir karenin yanına taşıyın |
| `6.5` ile başlayan durak satırları | durağın adı yok ya da iki kez var; arabanın bir karo altına inilemiyor; 6 karo yakınında ateş ya da fener yok; araba bir nesnenin üstünde | satırdaki durağı düzeltin (yukarıdaki "İnsanlar, hayvanlar..." başlığı) |
| `6.7 insan...` | bir insan katı bir karede duruyor ya da arabaya iki karodan yakın | insanı taşıyın |
| `6.8 ... en cok 100 spawn` | bir oyuncunun gördüğü alanda çok fazla canlı ve maden var, sunucuyu yavaşlatır | birkaçını silin |
| `7.3 aycicegi seyrek` | bir ekranda 12'den çok ayçiçeği var; her biri gece ayrıca çizilir | birkaçını silin ya da başka çiçek koyun |
| `7.7 bir ekranda en cok 330 nesne` | o ekran çok kalabalık, oyunu yavaşlatır | birkaç nesne silin |
| `7.9 ... kus alani, acik cimende` | kuşların konduğu alan nesneyle ya da kumla doldu | alanı açın ya da `tarif.js` içindeki `kusAlani` sayılarını değiştirin |
| `3.1 dosya adlari` | `assets/maps/yer/` klasöründe eksik ya da fazladan dosya var | fazlayı başka klasöre taşıyın (aşağıda) |
| `3.1 ... hicbiri bos degil` | bir yerde hiç nesne kalmadı | en az bir nesne bırakın |
| `3.1 ... altligi guncel` | arazi değişti ya da altlık elle boyandı | `npm run gen:yerler` (altlığa elle boyadığınız silinir) |
| `6.1 ... katmani var` | satırdaki numaralı haritada `spawns` katmanı silinmiş | `npm run gen:yerler` katmanı geri ekler, istemediğiniz spawn'ları içinden silin |
| `3.1 el degmemis dosyalar ...` | `yerTarif.js` ya da arazi değişti, hiç dokunmadığınız bir yer eski ilk sürümde kaldı | satırdaki dosyaları başka klasöre taşıyın, `npm run gen:yerler`, sonra `npm run gen:bolge:force` |

**Yedekleri bu klasörde tutmayın.** `assets/maps/yer/` içinde yalnız 36 harita durur; `03-kule-yedek.tmj` gibi fazladan bir dosya `npm test`'i 3.1 satırında bırakır. Yedeği başka bir klasöre koyun.

### İlk sürüme dönmek

Dosyayı `assets/maps/yer/` klasöründen başka bir yere taşıyın, sonra:

```
npm run gen:yerler
npm run gen:bolge:force
```

İlk komut eksik dosyayı ilk kurulduğu haliyle yeniden yazar. **Var olan bir dosyayı hiçbir zaman ilk haline döndürmez**; bunun için bir `--force` seçeneği de yoktur, emeğiniz yanlışlıkla silinmez.

### Arazi değişince

`tarif.js` içindeki yolları, nehri, katları ya da kasabanın haritasını değiştirdiyseniz küçük haritaların altlığı eski kalır. `npm run gen:yerler` yalnız altlığı tazeler, sizin `yol`, `kum`, `nesneler` ve `spawns` katmanlarınıza dokunmaz. Tiled o sırada açıksa sorunca haritayı yeniden yükleyin. Ardından `npm run gen:bolge:force`: yeni nehir bir nesnenizin ya da boyanızın üstünden geçiyorsa yukarıdaki iletilerden biri ya da `npm test` söyler.

### Yeni bir yer eklemek

1. `tools/bolge/tarif.js` içindeki `YERLER` listesinin **sonuna** bir satır ekleyin: `['Yeni yer', 0, 0],`. Numarası sıradaki sayıdır (37). Araya eklemeyin: sonrakilerin numarası kayar, dosyalar başka yerlere oturur.
2. Hemen üstteki `KAYAN_YERLER` listesine merkezini karo olarak yazın: `37: [250, 400]`. (`YERLER` içindeki iki sayı ilk elle çizilen haritanın pikselidir; `KAYAN_YERLER` onu ezer.) Merkez, bölgenin kenarına soldan ve sağdan 20, üstten 16, alttan 12 karodan yakın olmasın. Yerin 40x28 karoluk penceresi başka bir yerin penceresine, kasabaya (485,94 - 673,176) ya da oyuncu parsellerine (`tarif.js` içindeki `parseller`, her biri 20x20 karo) **binmesin**: iki pencere üst üste gelirse aynı yeri iki dosya değiştirir.
3. `tools/bolge/yerTarif.js` listesinin sonuna ilk kuruluşunu yazın. `dosya` dosya adının sonudur; nesnelerin ve `spawn` satırlarının sayıları merkezden karo olarak sağa ve aşağıdır (`spawn` yazmasanız da olur):

   ```js
   37: { dosya: 'yeni-yer', yol: [[0, 2, 3, 1.5]], nesne: [['kuyu', 0, 0], ['bank', 3, 1]], spawn: [['mob_sheep', 2, 3]] },
   ```

4. `npm run gen:yerler`, `37-yeni-yer.tmj` dosyasını yazar. Bundan sonra Tiled'da düzenlersiniz.
5. `npm run gen:bolge:force`.

`tests/yerler.test.mjs` ve `tests/bolge.test.mjs` yerleri 36 diye sayar, `tests/bolge-yerler.test.mjs` de yeni dosyanın adını bu bölümün tablosunda arar. Yeni yer eklenince `npm test` bu sayılar ve tablo güncellenene kadar kalır.

### Gece ışığı ve yarasa

Işık haritaya ayrıca yazılmaz, nesnenin kendisinden çıkar. Işıklı nesneyi koymanız yeter; `lights` katmanı gerekmez.

| Nesne | Işık | Yağmurda |
|---|---|---|
| `kamp_atesi` | ateş | menzili kısalır |
| `fener`, `maden_agzi`, `araba_duragi` | fener | değişmez |
| `adak_heykeli` | küçük, mor çiğdem ışığı | değişmez |

- Başka bir nesne de ışık versin istiyorsanız ona Tiled'da `isik` (string) özelliği verin; değeri `data/lights.json` içindeki türlerden biridir (`lantern`, `firepit`, `torch`...). `isikY` (int) ışığı ayağın o kadar piksel üstüne taşır. Işık katı duvarın içinde kalırsa görünmez.
- Ateşin ya da fenerin yanına koyduğunuz çadır, direk, kuyu gibi nesneyi karoya hizalamanız gerekmez: ayağı karonun neresine gelirse gelsin önündeki ışığı alır.
- `yel_degirmeni` ve `oduncu_kulubesi` pencereleri gece parlar ama çevreyi aydınlatmaz.
- **Yarasa:** `canli` (string) özelliği `yarasa` olan nesneden gece, yağış yokken yarasa çıkar. `magara_agzi` ve `yarasa_kovugu` böyledir; başka bir nesneye de verebilirsiniz.
- **Arı:** kovanlar ve çiçekler `ari` özelliğini setten alır (bölüm 49, "Böcekler").

## 51. Bölgenin canlıları ve kaynakları: sayılar ve uzaklıklar

Büyük bölgedeki (bölüm 49) canavarların, hayvanların, madenlerin, kesilen ağaçların, olta yerlerinin, ay mantarının, meyve, lif, ot ve kovanların çoğu elle konmaz. Kaç tane olacaklarını siz yazarsınız, yerlerini üretici seçer. Bütün sayılar `tools/bolge/yasam.js` dosyasının başındadır. Tasarım: `docs/superpowers/specs/2026-12-26-buyuk-bolge-yasam-design.md`.

Belli bir noktada durması gerekenler (ağıldaki koyunlar, kuledeki iskeletler, iskeledeki olta yerleri) o yerin küçük haritasındadır (bölüm 50). **Onlar da sayıya dahildir:** Çayır'da 30 koyun yazıyorsa ve ağılda 5 koyun varsa üretici 25 koyun serper. Kasabanın içindekiler sayılmaz, üretici kasabaya da bir şey koymaz.

### Bölgeler

| Bölge | Düzey | Canlılar |
|---|---|---|
| Çayır | 1 | koyun, domuz, karga, balçık |
| Kuzey kayalığı | 1 | karga, balçık |
| Kuzey ormanı | 2 | yaban domuzu, bir iki kurt, karga; gece gölge |
| Doğu ormanı | 2 | yaban domuzu, ikili kurtlar; gece gölge |
| Batı kayalığı | 2 | iki kurt, karga; gece taş çemberde iskelet |
| Kuzey bozkırı | 3 | püskürten, karga |
| Vadi bozkırı | 3 | püskürten |
| Delta ormanı | 3 | yaban domuzu, ikili kurtlar; gece gölge, kulede iskelet |
| Büyük bozkır | 4 | üçlü kurt sürüleri, püskürten; gece gölge |
| Güney kayalığı | 4 | üçlü kurt sürüleri, püskürten; gece gölge |
| Bölgesiz | - | koyun, domuz, karga, balçık (yukarıdakilerin dışında kalan yeşil yerler) |

Bölgelerin sınırları `tools/bolge/tarif.js` içindeki `tehlike` listesindedir; köşeler karodur. Canlı yalnız bölgesinin kendi zeminine konur (`doga`): Güney kayalığı içindeki çimene kurt gelmez.

### Sayı değiştirmek

1. `tools/bolge/yasam.js` dosyasını açın. Canlılar `TEHLIKE_SAYILARI`, kaynaklar `KAYNAK_SAYILARI` listesindedir. Satır bölgenin adıyla başlar:

   ```js
   'Büyük bozkır': { mob_wolf: 36, mob_spitter: 50, mob_nightshade: 12 },
   ```

2. Sayıyı değiştirin. Türü o bölgeden kaldırmak için yazısını silin. Yeni bir tür eklemek için adını yazın: `mob_pig: 10`. Tür Tiled'daki `meadow_spawn` setinde olmalıdır.
3. `npm run gen:bolge:force`
4. Aynı sayıyı `tests/yasam.test.mjs` dosyasının başındaki tablolarda da değiştirin (canlı için `CANLI`, kaynak için `KAYNAK` ve `TOPLAM`, ağaç için bir de `KESILEN_TOPLAM`).
5. `npm test`.

Bilmeniz gerekenler:

- **Kurt sayısını sürünün boyuna bölünecek şekilde yazın:** Büyük bozkır ve Güney kayalığında 3'ün, Doğu ve Delta ormanında 2'nin katı. Sürü boyları `SURU` satırındadır.
- **Kesilen ağaç yeni ağaç değildir.** Üretici haritadaki bir süs ağacını kesilen ağaca çevirir: `tree_oak` bir meşenin, `tree_pine` bir `cam`ın, `tree_birch` bir `hus`un yerine geçer. Yabanda kesilene benzeyen süs ağacı kalmaz, kalanlar iri türe döner; oyuncu kesilecek ağacı boyundan tanır. Bir bölgede ne kadar uygun süs ağacı varsa en çok o kadar kesilen ağaç olabilir.
- **`Her yer` satırı** (meyve, lif, ot) bütün bölgeye birden dağılır. Bozkır ve kayalık seyrek kalır; ne kadar seyrek olduğu `CORAK` sayısıdır (küçüldükçe seyrekleşir). Lif önce yol kenarına konur, ilk meşalenin malzemesini yoldan geçen görsün: `YOL_KENARI` (yola uzaklık, karo) ve `YOL_PAYI`.
- **Madenler, meyveler, otlar ve mantarlar küçük öbek halinde konur;** öbek boyları `OBEK` listesindedir ve sırayla döner.
- **İskelet bu listelere yazılmaz.** Kulenin, taş çemberin ve mezarlığın küçük haritasındadır.
- Bir sayıyı değiştirince başka noktalar da biraz yer değiştirir; bu olağandır. Aynı sayılar her zaman aynı haritayı verir.

### Uzaklık değiştirmek

Hepsi aynı dosyadadır ve karo cinsindendir.

| Ad | Bugün | Ne demek |
|---|---|---|
| `UZAKLIK` içinde `guvenli` | 24 | saldıran canlının evi kasabaya, parsellere, duraklara, kamp ateşlerine ve insanlara en az bu kadar uzaktır |
| `UZAKLIK` içinde `yolKenari` | 12 | saldıran canlının evi ana yolun kenarına en az bu kadar uzaktır (patikalar sayılmaz) |
| `UZAKLIK` içinde `kapi` | 3 | hiçbir nokta arabadan inilen yere ve bölge çıkışına bundan yakın olmaz |
| `SURULER_ARASI` | 20 | iki kurt sürüsünün arası; küçülürse bir sürüye vurunca öteki de gelebilir |
| `SURU_ARASI` | 2.1 - 3.9 | aynı sürüdeki kurtların arası |
| `MADEN_ARASI`, `BITKI_ARASI` | 3 - 5, 1.6 - 3.6 | aynı öbekteki madenlerin ve bitkilerin arası |

Gündüz sakin olup **gece saldıran** canlılar da saldıran sayılır: yaban domuzu ve balçık. Tür listesini üretici `data/mobs.json` dosyasındaki huydan (`temperament` ve `nightBuff` içindeki `temperament`) çıkarır; huyunu değiştirdiğiniz canlı bir sonraki üretimde kurala girer ya da çıkar. İskelette bu kurallar aranmaz, yerini siz seçersiniz; yalnız ana yola 12 karodan yakın koymayın.

`UZAKLIK` sayılarını ve `SURULER_ARASI`nı test de bilir (`tests/yasam.test.mjs`, 7.3, 7.5 ve 7.7): küçültürseniz oradakini de değiştirin.

### Üretici durursa

Bir sayı tutturulamazsa üretici hiçbir şey yazmaz; nerede, neyin, kaç tane istendiğini ve kaç tane sığdığını söyler:

```
! büyük bölgede istenen sayıda yer bulunamadı; sayıyı azaltın ya da kuralı gevşetin (tools/bolge/yasam.js):
  Batı kayalığı: mob_wolf 400 istendi, 14 sığdı
```

Sırayla şunları deneyin:

1. Sayıyı, "sığdı" denen sayıya ya da altına indirin.
2. Türü daha geniş bir bölgeye taşıyın.
3. Yakındaki bir yerin haritasına yeni bir insan, durak ya da kamp ateşi koyduysanız çevresindeki 24 karo saldıran canlılara kapanmıştır; onu taşıyın.
4. Uzaklığı küçültün. `guvenli` ve `yolKenari` oyuncuyu koruyan sayılardır, en son bunlara dokunun.

Bir adı yanlış yazarsanız da durur ve olabilecek adları sayar: `"Cayir" diye bir bölge yok; olanlar: Kuzey kayalığı, Çayır...` Sayılar 0 ya da daha büyük tam sayıdır (`'yirmi'`, `-3` ya da `2.5` yazılırsa durur). Göl ve nehir satırlarına yalnız olta yeri (`fish_spot_river`) yazılır, olta yeri de başka satıra yazılmaz.

Bir oyuncunun çevresindeki 3x3 chunk'lık alanda (96x96 karo) en çok 100 spawn olur; sunucunun hızı buna bağlıdır. Üretici dolan alana yeni nokta koymaz, bu yüzden küçük bir bölgeye çok büyük sayı yazarsanız da "sığdı" iletisini görürsünüz.

### Oyunda denemek

Deneme sunucusunu bölüm 49'daki komutla açın; yeni karakter kasaba meydanında başlar. Uzak bir yere bakmak için at arabasına binin (3 akçe): beş durak birbirini listeler, en yakınından yürürsünüz. Denerken bilinmesi gerekenler:

- **Gece çıkanlar** (gece gölgesi, iskelet, ay mantarı) gündüz haritada hiç yoktur. Gece başlayan deneme sunucusu için komutta `config/dunya-deneme-gece.env` yazın (port 8093).
- **Seviye isteyenler:** çam Odunculuk 3, huş 8, demir Madencilik 12, ay mantarı Toplayıcılık 6. Üstteki şerit eksik seviyeyi yazar.
- **Ana yollar gündüz güvenlidir**, patikalar ve bozkır değildir. Gece fenerin ya da meşalenin ışığından çıkmayın: karanlıkta gece gölgesi zor seçilir.
- **Kurt sürüsünden kaçmak:** kurtlar yürüyenden yavaştır; evlerinden 16 karo kadar uzaklaşınca bırakıp dönerler.

Hız (2026-12-28, bu bilgisayar): bir ekranda ortalama 5-10 canlı ve kaynak çizilir; hepsi birden karede gündüz 0,1-0,3 ms, gece 0,6 ms'ye kadar tutar (ölçülürken ekran kartını başka bir oyun da yoruyordu). 20 oyuncuyla sunucunun bir adımı ortalama 1-2 ms sürer (sınır 50 ms). Sayıları büyütürken asıl sınır yukarıdaki 100 spawn'dır.

### `npm test` kalırsa

`yasam` testinin satırları:

| Satır | Anlamı | Ne yapmalı |
|---|---|---|
| `7.1` | haritadaki sayı testteki tablodan farklı; satırda bölge, tür, haritadaki ve tablodaki sayı yazar | sayıyı bilerek değiştirdiyseniz testin tablosunu da değiştirin; bir yerin haritasına elle çok canlı koyduysanız birkaçını silin. `tablonun disindaki bir bolgede` yazıyorsa elle koyduğunuz tür o bölgenin satırında hiç yoktur (Güney kayalığına konan koyun gibi): canlıyı başka bölgeye taşıyın ya da testin `CANLI` tablosunda o bölgenin satırına türü ve sayısını ekleyin. İskelet sayılmaz, istediğiniz kadar ekleyip silebilirsiniz |
| `7.2` | bir maden, kovan ya da mantar yanlış bölgede; genellikle bir yerin haritasına elle konmuştur | başka bölgeye taşıyın |
| `7.5` | saldıran bir canlı güvenli bir yere ya da ana yola çok yakın; satırda canlı, karesi ve uzaklığı yazar | o canlı bir yerin haritasındaysa uzağa alın |
| `7.6` | bir alanda 100'den çok spawn var | o alandaki yerin haritasından birkaçını silin |
| `7.7` | kurtlar sürü olmaktan çıkmış | bir yere elle kurt koyduysanız silin; sayıyı sürü boyunun katı yapın |
| `7.8 yabanda sus cam, hus, agac_mese kalmadi` | satırdaki ağaç iri türüne dönseydi bir yeri ya da yolu örtecekti, olduğu gibi kaldı | yanındaki nesneyi bir iki karo uzaklaştırın |
| `7.9 ikinci uretim diskteki baytlari verir` | bir sayı, kural ya da küçük harita değişti, büyük harita eski | `npm run gen:bolge:force` |

## 52. Mağarayı düzenlemek

Mağara üç kattır; her kat ayrı bir Tiled haritasıdır:

| Kat | Dosya | Oyundaki adı | Ölçü (karo) |
|---|---|---|---|
| 1 | `assets/maps/ic_magara_1.tmj` | Uğultulu Geçit | 124x104 |
| 2 | `assets/maps/ic_magara_2.tmj` | Kayıp Sığınak | 132x116 |
| 3 | `assets/maps/ic_magara_3.tmj` | Dipsiz Göl | 132x110 |

Kapısı büyük haritada, 1 numaralı yerdedir (bölüm 50): karo 149,14. Karanlık, renk ve bayılınca uyanılan yer haritada değil `data/scenes.json` dosyasındadır (bölüm 11). Tasarım: `docs/superpowers/specs/2026-12-30-ic-mekanlar-design.md`.

### Zemin bir resimdir

Mağaranın zemini karo karo boyanmaz. Kaya, su, uçurum, çamur, yosun ve yerdeki ağlar **tek bir resim** olarak çizilir ve karolara bölünür; kenarları bu yüzden yumuşaktır. Bunun bir bedeli var: **kayanın şeklini Tiled'da değiştiremezsiniz.** Şekil bir plan dosyasından gelir. Resmin üstünde duran her şey Tiled'dadır.

| Ne | Nerede değişir |
|---|---|
| Kayanın, suyun, uçurumun, köprünün, terasın şekli; çamur ve yosun | `tools/ic/magara/plan.js` ("Kayanın şeklini değiştirmek" başlığı) |
| Yerdeki örümcek ağı, kaya yüzüne gömülü ışıksız kristal | `tools/ic/magara/elle.js` içindeki `aglar` ve `duvarKristali`; komutları kayanınkiyle aynı |
| Nesneler, canavarlar, madenler, mantarlar, olta yerleri, ışıklar, kapılar | Tiled (kat devredildikten sonra) |

### Katlar henüz size devredilmedi

Mağaranın ikinci yarısı (sandıklar ve Ağ Anası) yapılırken haritaları üretici bir kez daha baştan yazacak. O iş bitince her kat size **devredilir**: haritanın `devredildi` özelliği işaretlenir ve üretici ona bir daha baştan yazmaz.

- **O zamana kadar haritaları açıp bakmak serbesttir, ama kaydetmeyin.** Kaydederseniz bir şey kaybolmaz: üretici bunu haritanın `ozet` özelliğinden anlar, "harita Tiled'da elle değiştirilmiş, üstüne yazılmadı" der ve durur. Ama yeni eklenecekler o kata elle taşınmak zorunda kalır, `npm test` de kalır (aşağıda).
- Yanlışlıkla kaydettiyseniz: dosyayı başka bir klasöre taşıyın, `npm run gen:ic-magara` çalıştırın. Eksik katı ilk haliyle yeniden yazar, ötekilere dokunmaz.
- `devredildi` kutusunu kendiniz işaretlemeyin: aynı anda testlerin de güncellenmesi gerekir.

**Şimdi küçük bir değişiklik istiyorsanız** onu Tiled'da değil listede yapın; ikinci yarıda da kalır:

1. `tools/ic/magara/elle.js` dosyasını açın. Her satır bir nesnedir: `['fici', 47.5, 79.6]` adı, soldan ve üstten karosudur (nesnenin ayağı).
2. Sayıyı değiştirin, dosyayı kaydedin. Üç karo tutan nesnelerde (`obek1`-`4`, `sutun1`-`4`, `halat_inis`, `halat_cikis`) ilk sayı `,5` ile biter: `61.5`.
3. `npm run gen:ic-magara:force`: üç katı yeniden yazar (yaklaşık 10 saniye).
4. `npm test`.

Canavar ya da kaynak **sayısını** değiştirdiyseniz aynı sayıyı `tests/magara.test.mjs` içindeki `BEKLENEN` tablosuna da yazın. Bir nesne kayaya denk gelirse üretici hiçbir şey yazmaz; nesnenin adını ve karesini söyler.

### Devredildikten sonra: Tiled'da düzenlemek

1. Katın dosyasını Tiled'da açın.
2. Düzenleyin, kaydedin.
3. `npm run harita:carpisma:force`: taşınan nesnelerin engelini yeni yerlerine yazar. Çalıştırmazsanız oyuncu boş yere çarpar, nesnenin içinden geçer.
4. `npm test`.
5. Sunucuyu kapatıp açın, tarayıcıda sayfayı yenileyin: sunucu haritaları açılırken okur.

| Katman | Ne konur |
|---|---|
| `nesneler` | dikit, sütun, mum, fıçı, yatak, kemik...: `ic_nesne`, `yer_nesne` ve `meadow_nesne` setleri |
| `spawns` | canavar, maden, mantar, olta yeri: `meadow_spawn` seti |
| `zones` | kapılar ve varış noktaları |
| `lights` | yalnız kristallerin ışığı ve girişteki gün ışığı |
| `collision_elle` | kendi görünmez engeliniz: `ic_engel` setinin karoları (katman gizlidir, önce gözünü açın) |

**Nesneler**

- `ic_nesne` setinde: `dikit_k1`-`k4` (küçük), `dikit_o1`-`o4` (orta), `dikit_b1`-`b4` (büyük), `obek1`-`4` (dikit öbeği), `sutun1`-`4`, `isikmantar1`-`3`, `kese1`-`3` (yumurta kesesi), `mum`, `halat_inis`, `halat_cikis`, `catlak`. Engeli ve ışığı kendindendir. Nesne koymanın kuralları bölüm 42'dedir.
- **Üç karo tutanlar** (`obek1`-`4`, `sutun1`-`4`, `halat_inis`, `halat_cikis`) karonun tam ortasında durur, yoksa oyuncu bir yanında boşluğa çarpar. Yenisini setten sürüklemek yerine haritadakini kopyalayın ve `X` değerini yalnız **16'nın katı** kadar değiştirin: 16 fazlası bir karo sağdır.
- `mum` ve `isikmantar` ışığını kendi verir, `lights` katmanına nokta koymayın.
- `catlak` ve `ic_raf` (asılı raf) kaya duvarının yüzüne konur, yere değil.
- Ağaç koymayın. Başka bir nesnede `bilinmeyen engel türü "govde"` uyarısı çıkarsa nesneye `engel` (string) özelliği verin, değeri `alcak` olsun.

**Canavarlar ve kaynaklar**

- Türler: `mob_bat` yarasa, `mob_spider` örümcek, `mob_slime` balçık, `mob_skeleton` iskelet, `mob_bear` yaşlı ayı; `ore_stone`, `ore_copper`, `ore_coal`, `ore_iron`, `ore_crystal`; `glowcap` ay mantarı, `cave_mushroom` mağara mantarı; `fish_spot_cave` olta yeri.
- Canavarı açık yere koyun: çevresindeki sekiz karo da boş olsun. Kayanın ya da sütunun içinde doğan canavar evine dönemez. Ayının gövdesi geniştir, inini daraltmayın.
- **Kristali taşırsanız ışığını da taşıyın:** `lights` katmanında ayağının altında `kind` = `kristal` olan bir nokta vardır. Yeni kristale yeni nokta koyun.
- Olta yeri suyun üstüne konur; yanında durulacak bir kıyı bırakın.

**Kapılar**

- Bir inişi taşırken dördünü birlikte taşıyın: `halat_inis` nesnesi, `zones` katmanındaki kapı noktası (`asagi`), yanındaki varış noktası (`alttan`) ve mum. Varış noktası boş bir karede olsun, kapının tam üstünde olmasın.
- **Kapıların ve varış noktalarının adını değiştirmeyin:** öteki kat ve büyük harita onları adıyla bulur. Yanlış adda sunucu açılmaz ve hangi kapı olduğunu yazar.

### Kayanın şeklini değiştirmek

1. `tools/ic/magara/plan.js` dosyasında o katın sayılarını değiştirin. Hepsi karodur; `elips(33, 76, 8, 11)` ortası 33,76 olan, sağa sola 8, yukarı aşağı 11 karo açılan bir odadır. Listelerin ne olduğu dosyanın başında yazar. Haritanın ölçüsünü (`W`, `H`) değiştirmeyin.
2. **Kat henüz devredilmediyse** `npm run gen:ic-magara:force`: her şeyi baştan yazar, serpilen dikitler yeni şekle göre yerleşir.

   **Devredildiyse** yalnız kayayı, suyu ve zemini yenileyin:

   ```
   npm run gen:ic-magara -- --zemin            # üç kat
   npm run gen:ic-magara -- --zemin --kat 2    # yalnız kat 2
   ```

3. Tiled o haritayı açık tutuyorsa sorunca yeniden yükleyin.
4. `npm test`.

`--zemin` nesnelerinize, canavarlarınıza, ışıklarınıza ve kapılarınıza dokunmaz. Bunlardan biri yeni kayanın ya da suyun içinde kalacaksa üretici **hiçbir şey yazmaz**, hangisi olduğunu ve karesini söyler. İleti `elle.js` diyorsa o dosyadaki satırı, harita adı diyorsa Tiled'daki nesneyi taşıyın. Tarayıcı eski resmi 5 dakika kadar tutabilir.

### Dokunmayın

- `zemin`, `collision_oto` ve `collision_nesne` katmanlarını elle boyamayın: üçünü de araçlar yeniden yazar, boyadığınız silinir. Oyuncunun geçmesini istemediğiniz yer için `collision_elle` katmanı vardır.
- Katmanların adını ve sırasını değiştirmeyin, katman silmeyin.
- Haritanın `uretec`, `uretilenCarpisma`, `ozet`, `ambient` ve `sceneId` özelliklerini değiştirmeyin. `uretilenCarpisma` silinirse `harita:carpisma:force` o katı "atlandı" deyip geçer, taşıdığınız nesnenin engeli eski yerinde kalır.
- `assets/tilesets/ic_magara_1.png` gibi zemin resimlerini elle boyamayın: `--zemin` baştan yazar.

### Bakmak ve denemek

```
npm run gen:ic-magara -- --onizleme            # üç katın tam resmi: onizleme/magara/cikti/kat-1.png ...
npm run gen:ic-magara -- --onizleme --kat 3    # yalnız kat 3
```

Resim haritanın diskteki halidir, karanlık ve ışık çizilmez. Oyunda görmek için deneme sunucusunu bölüm 49'daki komutla açın; mağaraya en yakın durak Dağ Yolu Durağı'dır. Yanınıza meşale alın.

### Üretici durursa

| İletide geçen | Anlamı | Ne yapmalı |
|---|---|---|
| `elle değiştirilmiş, üstüne yazılmadı` | kat Tiled'da kaydedilmiş | yalnız kayayı yenileyecekseniz `--zemin`; baştan yazılsın istiyorsanız önce dosyayı başka klasöre taşıyın |
| `harita Tiled'a devredildi` | kat sizindir, `:force` ona yazmaz | kayayı yenilemek için `--zemin` |
| `yürünen zeminde değil` | bir nesne, canavar ya da kapı kayada veya suda kalıyor | satırdakini boş yere taşıyın |
| `--zemin ölçüyü değiştiremez` | planın `W` ya da `H` sayısı haritaya uymuyor | plandaki sayıyı geri alın |
| `önceki bir yazma yarıda kesilmiş` | bilgisayar ya da araç yazarken kapanmış; dosyaların bir kısmı yeni, bir kısmı eski olabilir | aşağıda |
| `dosya salt okunur ya da başka bir programda açık` | dosya kilitli | o programı kapatıp yeniden çalıştırın |

**Yarıda kesilen yazma.** Üretici yazmadan önce her dosyanın yanına yedeğini koyar (`ic_magara_1.tmj.eski`), işi bitince siler. Araya elektrik kesintisi girerse yedekler kalır ve dosya yazacak ilk çalıştırma (`:force` ya da `--zemin`) hepsini sayıp durur. İki yol var:

- **Eski hale dönmek:** listedeki her yedeğin adından sondaki `.eski`yi silin, aynı adlı dosyanın yerine geçsin. Yanında `değişmemiş` yazanı geri koymayın, silin.
- **Şimdiki dosyalarla sürdürmek:** haritayı Tiled'da açıp doğru olduğundan emin olun, yedekleri silin.

Sonu `.yazilan` olan dosyalar yarım kalmış geçicilerdir, her durumda silinebilir. Sonra aracı yeniden çalıştırın.

### `npm test` kalırsa

Bu numaralar `magara` testinin satırlarıdır.

| Satır | Anlamı | Ne yapmalı |
|---|---|---|
| `10.0c`, `10.6b`, `10.6c`, `10.6k`, `10.6m`, `10.6n`, `10.8a` birlikte | devredilmemiş bir kat Tiled'da kaydedilmiş | yukarıdaki "Yanlışlıkla kaydettiyseniz" |
| `10.6b`, `10.6c`, `10.8a` birlikte | devredilmemiş bir katta plan değişmiş ama kat baştan yazılmamış | `npm run gen:ic-magara:force` |
| `10.0i` | bir nesne taşındı ama engeli eski yerinde; ya da `collision_elle` boyandı | `npm run harita:carpisma:force` |
| `10.0j` | üç karoluk bir nesne karonun ortasında değil | `X` değerini düzeltin (yukarıda) |
| `10.1a` | canavar ya da kaynak sayısı testin tablosundan farklı | bilerek yaptıysanız `BEKLENEN` tablosunu değiştirin |
| `10.2...` | bir kapı ya da varış noktası taşınmış, adı değişmiş ya da kapalı bir karede | satırda adı yazan kapıyı düzeltin |
| `10.3a`, `10.3b` | bir nesne yolu kapatıyor; bir yere ya da kaynağa yürünemiyor | nesneyi yoldan çekin |
| `10.5a`, `10.5a2` | canavarın evi dolu ya da çevresi dar; satırda türü ve karosu yazar | açık yere taşıyın |
| `10.5c`, `10.5d` | bir kristalin ışığı ayağında değil ya da `lights` katmanında tanınmayan bir tür var | noktayı kristalin ayağına taşıyın, `kind` değerini düzeltin |
| `magara-takilma` `12.1b` | bir tür, kovalarken 100 denemenin 5'inde ya da daha çoğunda takılıyor, ya da 94'ünden azında oyuncuya yetişiyor; satırda kat, tür ve iki yüzde yazar | son koyduğunuz nesnelerin arasını açın |
| `magara-takilma` `12.1c` | kovalamayı bırakan bir canavar evine dönemiyor; satırda kat, tür ve en uzun dönüş süresi yazar | canavarın evini açık bir yere taşıyın, çevresini boşaltın |
