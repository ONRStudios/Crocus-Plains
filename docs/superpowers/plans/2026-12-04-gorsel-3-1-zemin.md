# Gorsel 3. parca / 1. alt parca: zemin takimi ve cizim altyapisi - Uygulama plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyun, Tiled'da kose-Wang zemin katmanlari + resim koleksiyonu nesneleriyle
yapilmis bir haritayi (taslaktaki sahnenin birebir oyun ici kopyasi) dogru cizer,
carpisir, aydinlatir; eski haritalar hic degismeden calismaya devam eder.

**Architecture:** Karo adlari artik karo setinin `type` alanindan okunur
(`TiledMap.tileInfo`), eski `crocus_terrain` icin `TILE_NAMES` geri donusu kalir.
Cizimler `tools/dunya/` altindaki ureticilerden PNG + `.tsj` olarak cikar; bir
gosterim haritasi (`dunya_deneme`, gizli sahne) taslaktaki yerlesimden uretilir.
Istemci resim koleksiyonlarini yukler, hareketli karolari tam katman yiginiyla
cizer, susleri karakterlerle ayni ayak-y siralamasina sokar.

**Tech Stack:** Node (ES modulleri, `"type": "module"`), `node:sqlite`, tarayicida
duz ES modulleri + Canvas 2D, Tiled JSON (.tmj/.tsj), `tools/png.js`.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` (onayli) -
bu plan 6. bolumu (alt parca 1) uygular; 10. bolumun carpisma araci ve 14-15.
bolumlerin ilgili maddeleri de burada.

## Global Constraints

- Haritalar Tiled `.tmj`; carpisma ayri `collision` katman(lar)inda; istemci sekil cizmez, her sey PNG + `drawImage`; spawn yerlesimi kodda tutulursa isaretli blokta.
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz (`const FORCE = process.argv.includes('--force')`; npm'de `x` + `x:force` cifti).
- Derleyici yok, yeni paket yok (sunucunun tek bagimliligi `ws`); butun pikseller bizim ureteclerimizden (depo HERKESE ACIK).
- Oyuncunun gordugu her yazi duzgun Turkce (u, s, g, i, o, c harfleriyle); kod yorumlari ve dosyalar ASCII Turkce (repo stili).
- Karo 16 px; hareket, carpisma kutusu ve istemci tahmini degismez.
- Eski haritalar (meadowbrook, ic mekanlar, darkwood/stonepass/mirefen, homestead) BIREBIR ayni carpisma, isik gecirmezlik ve karo adlariyla calisir.
- Calisma ayri worktree'de, dal `gorsel-3-dunya`; `main`'e commit yok, merge'u kullanici ister.
- Kullanicinin 8080 ve 8098 sunucularina ve veritabanlarina dokunulmaz. Deneme sunucusu 8096 (`data/db/dunya-deneme.sqlite`, launch "dunya-deneme"); gece gosterimi 8093 (ayni veritabani, ayni anda calismazlar).
- `npm test` kendi sunucusunu kurar (8099); yeni cevrimdisi testler `tests/run.mjs` `CEVRIMDISI` listesine `[ad, aciklama]` olarak eklenir.
- Testler repo stilinde: `ok(ad, kosul, ayrinti)` + sonda `N/M gecti` ve `process.exit(fail ? 1 : 0)` (bkz. `tests/map.test.mjs` bas ve son satirlari). Her test dosyasi tek basina `node tests/<ad>.test.mjs` ile kosar.
- Commit mesajlari kisa ASCII Turkce, son satir: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Kullanici Tiled'da bir agaci yatay aynalar (flip) -> ayni ayak noktasinda aynali cizilmeli, kaybolmamali ya da kaymamali (Gorev 4 testi 4.3, Gorev 7 gozle bakis).
2. Nesne setinden bir karo silinmis ya da resmi yok -> o nesne uyariyla atlanir, haritanin geri kalani cizilir, sunucu cokmez (Gorev 4 testi 4.4; istemcide `drawNesne` resim yoksa `false`).
3. Eski haritalar karo seti tanimlari (defs) verilerek kurulunca isik gecirmezlik ve golge seritleri degismemeli (Gorev 1 testi 1.9 - meadowbrook ve bir ic mekan).
4. Ayagi ekranin altinda kalan uzun agac/bina tepesi gorunurken kaybolmamali (Gorev 4 testi 4.7 `kutuGorunur`).
5. Kiyi: yarim-su karesine (2+ kose su) yurunmez, tek kose su karesine yurunur, kopru tahtasi suyun ustunde yurunur (Gorev 5 testleri 5.6-5.8).

---

## Hazirlik (gorev degil; yurutme basinda bir kere)

Yurutucu `superpowers:using-git-worktrees` ile su duzeni kurar:

- Ana klasorde (`C:/Users/onura/Desktop/Crocus Plains`) `git checkout main` - degismis `.claude/launch.json` ve izlenmeyen `output/` oldugu gibi kalir (dal yalniz docs ekledi, cakisma yok). 8080 ve 8098 boylece `main`'i sunar.
- `git worktree add "../Crocus Plains-gorsel3" gorsel-3-dunya` (kardes klasor: ana klasorun `.gitignore`'una dokunmamak icin).
- `node_modules`'u ana klasorden kopyala (`cp -r node_modules "../Crocus Plains-gorsel3/"`) - ag indirmesi yok, ayni kilit dosyasi.
- Taban cizgi: worktree'de `npm test` -> hepsi gecmeli. Gecmeyen varsa ONCE kullaniciya sor.

Bundan sonraki butun yollar worktree kokune gore.

---

### Task 1: Karo setini okuyan TiledMap

**Files:**
- Modify: `shared/tiledMap.js` (parseObject 23-37, constructor 153-247, yeni metotlar, `resolveRel` disari aktarilir)
- Modify: `shared/tiles.js:59-61` (`lightPassesTile`)
- Create: `server/game/tilesetDefs.js`
- Modify: `server/game/world.js:51`
- Modify: `client/js/render/tilemap.js:38-53` (defs once yuklenir), `:123-153` ve `:218` (adlar `map.tileName`'den)
- Modify: `client/js/ui/panels.js` `_regionBitmap` (~1661-1685)
- Modify: `tools/map-preview.js` (ground/decor yerine TiledMap + adlar)
- Modify: `tests/map.test.mjs:107-121` (test 15)
- Create: `tests/karo-seti.test.mjs`; Modify: `tests/run.mjs` (CEVRIMDISI'ya `['karo-seti', 'karo seti - adlar tsj type alanindan, eski set geri donusu, nesne gid, isik gecirmezlik']`)

**Interfaces:**
- Produces:
  - `new TiledMap(json, sourcePath, { tileShadows, tilesetDefs })` - `tilesetDefs: { [source: string]: object }`, anahtar haritada yazildigi haliyle `source`. Verilmezse bugunku davranis.
  - `map.tilesets[i] = { firstgid, source, embedded, def }` (`def` = defs'ten ya da gomulu set, yoksa `null`).
  - `map.tileInfo(gid) -> TileInfo | null` (gid 0 ya da set yok -> null). `TileInfo = { name: string, typed: boolean, local: number, props: object, tileset, image: string|null, rect: {x,y,w,h}|null }`. `name` = karonun `type ?? class`; yoksa ve set `crocus_terrain` ise (def yok ya da `def.name === 'crocus_terrain'`) `TILE_NAMES[local]`; yoksa `''`. `typed` = ad `type/class`'tan mi geldi. `image` haritanin yoluna gore cozulmus resim yolu (`'assets/sprites/dunya/kulube.png'` ya da istemcide `'/assets/...'`). `rect` = `{x: t.x??0, y: t.y??0, w: t.width??t.imagewidth, h: t.height??t.imageheight}`. Sonuc gid basina onbellekte.
  - `map.tileName(gid) -> string` (`tileInfo(gid)?.name ?? ''`).
  - `map.collisionLayers: Array<{ name, data }>` (maskelenmis gid'ler; carpisma katmanlari artik atilmiyor, cizilmiyor).
  - Nesne katmanlarindaki her nesnede `gid` (maskeli, yoksa 0), `flipX` (`0x80000000`), `flipY` (`0x40000000`), `tile` (TileInfo|null). Karo-nesnesinde `props = {...tile.props, ...nesneProps}`, `kind = nesneProps.kind || o.class || o.type || tile.props.kind || tile.name || o.name || ''`.
  - `export function resolveRel(base: string, rel: string) -> string` (shared/tiledMap.js): `base` bir DOSYA yolu; `dirname(base)/rel`, `.` ve `..` cozulur, bastaki `/` korunur.
  - `lightPassesTile(name)`: bugunkune ek olarak `'su'`, `'derin'`, `'alcak'` icin `true`.
  - `readTilesetDefs(mapJson, mapAbsPath) -> { [source]: object }` (server/game/tilesetDefs.js): her dis set `path.resolve(path.dirname(mapAbsPath), source)`'tan okunur; dosya yoksa `Error('Karo seti bulunamadi: <yol>\n  (harita: <mapAbsPath>)')`.
- Isik gecirmezlikte ad secimi (constructor, bugunku `adAt`): once carpisma katmanlari (ustten alta) - o karede `typed` bir karo varsa ONUN adi; yoksa bugunku gibi gorunen, `aboveEntities` olmayan katmanlarin en ustundeki karonun adi (`tileName`, `tilesets[0]` varsayimi kalkar).

- [ ] **Step 1: Yeni test dosyasini yaz** - `tests/karo-seti.test.mjs`. Bellekte kurulan kucuk harita + defs ile (dosya okumadan), ek olarak gercek haritalarla:

```js
// Fikstur: 4x1 harita; setler: 1 crocus_terrain (tanimsiz tipler), 100 zemin (type'li),
// 200 engel (duvar,govde,su,alcak), 300 nesne (resim koleksiyonu)
ok('1.1 type alanindan ad', m.tileName(100 + 5) === 'kum' && m.tileInfo(105).typed === true);
ok('1.2 class alani da ad verir', m.tileName(100 + 6) === 'yol');
ok('1.3 defs yoksa eski sira', yeniHarita({ defs: null }).tileName(13) === 'water');
ok('1.4 crocus_terrain tanimi varken de eski sira, typed=false',
  m.tileName(13) === 'water' && m.tileInfo(13).typed === false);
ok('1.5 resim koleksiyonu karosu', bilgi.image === 'assets/sprites/dunya/kulube.png'
  && bilgi.rect.w === 88 && bilgi.rect.h === 92 && bilgi.props.kare === 1);
ok('1.6 karo-nesnesi gid/flip/kind/props', n.gid === 300 && n.flipX === true
  && n.kind === 'kulube' && n.props.derinlik === 3 /* nesnede yazili, karoda 8 */);
ok('1.7 isik: typed su/alcak gecirir, duvar keser, govde kismi',
  m.opaque[i_su] === 0 && m.opaque[i_alcak] === 0 && m.opaque[i_duvar] === 1 && m.opaque[i_govde] === 2
  && m.shadowRects.length > 0 /* tileShadows: { govde: [...] } verildi */);
ok('1.8 typed olmayan carpisma (marker_red) bugunku gibi: alttaki su gecirir, cim keser',
  m2.opaque[i_suUstu] === 0 && m2.opaque[i_cimUstu] === 1);
ok('1.9 eski haritalar defs ile AYNI', ['meadowbrook', 'indoor_smithy'].every((id) =>
  esit(defsli(id).opaque, defssiz(id).opaque) && esitJson(defsli(id).shadowRects, defssiz(id).shadowRects)));
ok('1.10 ikinci setteki gorunen karonun adi isikta kullanilir', m3.opaque[i_zeminSu] === 0);
ok('1.11 readTilesetDefs gercek dosyayi okur',
  readTilesetDefs(mb, abs('assets/maps/meadowbrook.tmj'))['../tilesets/crocus_terrain.tsj'].name === 'crocus_terrain');
ok('1.12 eksik set acik hata verir', atar(() => readTilesetDefs(yok, abs('assets/maps/x.tmj')), 'Karo seti bulunamadi'));
ok('1.13 resolveRel', resolveRel('assets/maps/x.tmj', '../tilesets/n.tsj') === 'assets/tilesets/n.tsj'
  && resolveRel('/assets/maps/x.tmj', '../tilesets/n.tsj') === '/assets/tilesets/n.tsj'
  && resolveRel('assets/tilesets/n.tsj', '../sprites/dunya/a.png') === 'assets/sprites/dunya/a.png');
ok('1.14 lightPassesTile yeni adlar', ['su', 'derin', 'alcak'].every(lightPassesTile)
  && !['duvar', 'govde', 'cim'].some(lightPassesTile));
ok('1.15 tileName(0) bos', m.tileName(0) === '');
```

- [ ] **Step 2: Kos, kirmizi oldugunu gor** - `node tests/karo-seti.test.mjs` -> FAIL (`tileName is not a function` / `readTilesetDefs` yok).

- [ ] **Step 3: `shared/tiledMap.js` + `shared/tiles.js`'i Interfaces'e gore degistir.** Karo listesi set basina `Map<id, tile>` olarak tembel kurulur. `parseObject` gid/flip'i tutar; karo cozumu constructor'da (setler hazir olunca) yapilir. Carpisma katmani bugunku gibi `collision`'a birlesir ve ek olarak `collisionLayers`'a girer.

- [ ] **Step 4: Tuketicileri cevir.** `world.js:51` `tilesetDefs: readTilesetDefs(json, abs)`. `loadTiledMap`: haritayi al -> her dis setin tsj'sini cek -> `new TiledMap(json, mapUrl, { tileShadows: Data.tileShadows, tilesetDefs })` -> sonra bugunku resim yukleme (o dongu tsj'yi tekrar cekmez, defs'ten okur). `_tileNameAt`, `_tileNeedsFace`, `drawTileTo` `TILE_NAMES[local]` yerine `this.map.tileName(gid)`. `panels.js _regionBitmap`: `m.tileLayers.filter((l) => !l.aboveEntities)` ustten alta ilk dolu gid -> `tileColor(m.tileName(gid))` (eski haritada sonuc ayni: decor || ground). `map-preview.js`: `new TiledMap(json, rel, { tilesetDefs: readTilesetDefs(json, abs) })`, ayni secim.

- [ ] **Step 5: map.test 15'i cevir** - her sahne icin `TiledMap` + `readTilesetDefs`, butun `tileLayers`'in butun gid'leri -> `tileName`; renksiz ad listesi bos olmali. (Artik `overlay` da sayiliyor; renksiz cikan ad olursa `TILE_COLORS`'a ekle.)

- [ ] **Step 6: Kos** - `node tests/karo-seti.test.mjs` -> hepsi PASS; `node tests/map.test.mjs`, `node tests/shadow.test.mjs`, `node tests/surface.test.mjs` -> PASS.

- [ ] **Step 7: Tam takim** - `npm test` -> hepsi gecti (sunucu butun sahneleri defs ile yukluyor).

- [ ] **Step 8: Commit**

```bash
git add shared/tiledMap.js shared/tiles.js server/game/tilesetDefs.js server/game/world.js client/js/render/tilemap.js client/js/ui/panels.js tools/map-preview.js tests/karo-seti.test.mjs tests/map.test.mjs tests/run.mjs
git commit -m "Karo adlari karo setinin type alanindan; nesne gid'i korunuyor"
```

---

### Task 2: Zemin ve engel karo setleri

**Files:**
- Create: `tools/dunya/firca.js` (taslak `kaynak/firca.mjs` birebir + `pngYaz(tuval, dosya)` -> `tools/png.js` `encodePNG`)
- Create: `tools/dunya/arazi.js` (taslak `kaynak/arazi.mjs` birebir; import `./firca.js`)
- Create: `tools/dunya/zeminDuzen.js`
- Create: `tools/gen-meadow-zemin.js` -> `assets/tilesets/meadow_zemin.png` + `.tsj`, `assets/tilesets/meadow_engel.png` + `.tsj`
- Modify: `package.json` (`"gen:zemin"`, `"gen:zemin:force"`)
- Modify: `shared/tiles.js` `TILE_COLORS` (cim, acik, yol, kum, su, derin)
- Modify: `data/tile_shadows.json` (`govde`)
- Modify: `tests/shadow.test.mjs:434-437` (test 55: gecerli adlar = `TILE_NAMES` + `meadow_engel.tsj` tipleri)
- Create: `tests/meadow-zemin.test.mjs`; Modify: `tests/run.mjs` (`['meadow-zemin', 'zemin karo seti - Wang takimlari, tam dolu karolar, kiyi dalgasi']`)

**Interfaces:**
- Consumes: Task 1 `TiledMap`, `tileShadowTable`.
- Produces (`tools/dunya/zeminDuzen.js`):
  - `ZEMIN = { sutun: 16, cesit: 3, satirSayisi: 22, satir: { dolu: 0, acik: 1, yol: 4, kum: 7, su: 10, derin: 19 }, suKareSatir: [10, 13, 16], doluSutun: { cim: 0, acik: 4 } }`
  - `SU_DIZI = [0, 0, 1, 2, 2, 1]`, `SU_KARE_MS = 340`, `CIM_OLASILIK = [0.45, 0.25, 0.15, 0.15]`
  - `zeminId(set, bit, cesit, kare = 0) -> number` (set: acik|yol|kum|su|derin; bit 1..15; su icin `(suKareSatir[kare] + cesit) * 16 + bit`, digerleri `(satir[set] + cesit) * 16 + bit`)
  - `doluId(set: 'cim'|'acik', cesit: 0..3) -> number` (`doluSutun[set] + cesit`, satir 0)
  - `ENGEL_TURLERI = ['duvar', 'govde', 'su', 'alcak']` (yerel id = indeks)
- PNG duzeni (spec 6.1, kurucu karari): satir 0 = dolu karolar (sutun 0-3 cim cesitleri, 4-7 acik cim tam cesitleri = taslak `acikCim(0..3)`); satir 1-3 acik, 4-6 yol, 7-9 kum, 10-12 su kare0, 13-15 su kare1, 16-18 su kare2, 19-21 derin; bu satirlarda sutun = kose biti (TL=1, TR=2, BL=4, BR=8), sutun 0 bos, sutun 15 tam dolu. Bir takimin satirlari = taslak `takim()` ciktisinin `cesit` satirlari.
- tsj: her karoya `type` = takim adi (`cim`, `acik`, `yol`, `kum`, `su`, `derin`). Cim karolarina `probability` = `CIM_OLASILIK`. Bes Wang seti (`acik`, `yol`, `kum`, `su`, `derin`), `type: "corner"`, tek renk; satir basina 15 karo; `wangid = [0, TR, 0, BR, 0, BL, 0, TL]` (bit -> 0/1); `acik` setine satir 0'daki 4 tam acik karo da `wangid` hepsi 1 ile eklenir. Su kare1/kare2 satirlari Wang'a girmez (yalniz animasyon kareleri). Su kare0 satirlarinda bit < 15 olan her karoya `animation`: k = 0..5 icin `{ tileid: zeminId('su', bit, c, SU_DIZI[(k + 2c) % 6]), duration: 340 }`; bit 15 animasyonsuz.
- `meadow_engel.png` 64x16: dort duz yari saydam kare (duvar `[200,60,60,150]`, govde `[140,90,40,150]`, su `[60,120,220,150]`, alcak `[230,200,60,150]`); tsj'de karo `type` = `ENGEL_TURLERI[id]`.
- `tile_shadows.json` `govde` (tam bu cizim):

```
"................", "................", "................", "................",
"................", "................", "......####......", "....########....",
"....########....", "....########....", "....########....", "......####......",
"................", "................", "................", "................"
```

- [ ] **Step 1: Testi yaz** - `tests/meadow-zemin.test.mjs` (`decodePNG` ile pikselleri okur):

```js
ok('2.1 tsj bicimi', ts.columns === 16 && ts.tilewidth === 16 && png.w === 256 && png.h === 22 * 16);
ok('2.2 bes Wang seti, corner, tek renk', adlar(ts.wangsets) === 'acik,yol,kum,su,derin'
  && ts.wangsets.every((w) => w.type === 'corner' && w.colors.length === 1));
ok('2.3 her sette her bit icin 3 karo (acik bit 15: 3+4)', ts.wangsets.every((w) => bitSayilari(w).every(
  (n, bit) => bit === 0 || n === (w.name === 'acik' && bit === 15 ? 7 : 3))));
ok('2.4 wangid kose bitleriyle uyusur', butunWangKarolari.every(({ tileid, wangid }) =>
  (tileid < 16 && wangid.every((v, k) => k % 2 === 0 || v === 1)) /* satir 0 tam acik */
  || wangBiti(wangid) === tileid % 16));
ok('2.5 karo tipleri satira gore', tipKontrol()); // satir1-3 acik, 4-6 yol, 7-9 kum, 10-18 su, 19-21 derin; satir0 0-3 cim, 4-7 acik
ok('2.6 her tam dolu karo 256 pikselin hepsi opak', tamKarolar().every((id) => opakPiksel(png, id) === 256));
ok('2.7 kiyi animasyonu', suKare0().every(({ id, bit, c }) => bit === 15
  ? !anim(id) : anim(id).length === 6 && anim(id).every((f, k) =>
    f.duration === 340 && f.tileid === zeminId('su', bit, c, SU_DIZI[(k + 2 * c) % 6]))));
ok('2.8 cim olasiliklari', [0, 1, 2, 3].map((c) => karo(doluId('cim', c)).probability).join() === '0.45,0.25,0.15,0.15');
ok('2.9 engel seti', engel.tiles.map((t) => t.type).join() === 'duvar,govde,su,alcak' && engelPng.w === 64);
ok('2.10 yeni adlarin harita rengi var', ['cim', 'acik', 'yol', 'kum', 'su', 'derin'].every((a) => TILE_COLORS[a]));
ok('2.11 govde golge cizimi kucuk', (() => { const p = tileShadowTable(oku('data/tile_shadows.json')).govde;
  return p?.length > 0 && p.reduce((s, r) => s + r.w * r.h, 0) <= 64; })());
ok('2.12 --force olmadan yazmaz', calistir('node tools/gen-meadow-zemin.js').includes('atlandi') && mtimeAyni);
```

- [ ] **Step 2: Kos -> FAIL** (`meadow_zemin.tsj` yok).
- [ ] **Step 3: `firca.js`, `arazi.js`'i tasi** (taslak dosyalari BIREBIR; yalniz import yollari ve `pngYaz`). Taslak dersleri (spec 15) bu kodda zaten var: `guc`/`zguc` ayri, `ada` temizligi, bit 15 kesin dolu, karo icinde dalga deseni yok - degistirme.
- [ ] **Step 4: `zeminDuzen.js` ve `gen-meadow-zemin.js`'i yaz**; npm betikleri; `TILE_COLORS` (cim `[92,159,75]`, acik `[105,171,83]`, yol `[195,154,102]`, kum `[230,207,155]`, su `[69,150,196]`, derin `[53,128,178]` - taslak paletinin orta tonlari); `govde` cizimi; shadow test 55'i engel tipleriyle genislet.
- [ ] **Step 5: Uret ve kos** - `npm run gen:zemin` sonra `node tests/meadow-zemin.test.mjs` -> PASS; `node tests/shadow.test.mjs` -> PASS.
- [ ] **Step 6: Goz** - `meadow_zemin.png`'yi 4x buyutup (scratchpad) Read ile bak: kiyi kopugu, derin dama kenari, acik cim damasi taslaktaki `gecisler.png`'ye benziyor mu.
- [ ] **Step 7: Commit**

```bash
git add tools/dunya tools/gen-meadow-zemin.js assets/tilesets/meadow_zemin.* assets/tilesets/meadow_engel.* package.json shared/tiles.js data/tile_shadows.json tests/meadow-zemin.test.mjs tests/shadow.test.mjs tests/run.mjs
git commit -m "Meadow zemin ve engel karo setleri (kose Wang, kiyi dalgasi)"
```

---

### Task 3: Nesne karo seti (resim koleksiyonu)

**Files:**
- Create: `tools/dunya/nesne.js` (taslak `kaynak/nesne.mjs` + `kaynak/nesne2.mjs`'den YALNIZ dunya nesneleri: agac, cam, kulube, cali, ot, cicekler, saz, nilufer, tas, mantar, cit, kaya, cakil, basamak, hus, sogut, devrikKutuk, kutuk, kuyu, posta, fici, odun, camasir, saksi, bank, tabela, fener, uzunOt, karahindiba, kopruArka, kopruOn + `golge`. Canlilar, efektler ve karakterler 3. ve 4. alt parcalarda.)
- Create: `tools/dunya/maske.js`
- Create: `tools/dunya/nesneSeti.js` (nesne tablosu + `kimlikleriKoru`)
- Create: `tools/gen-meadow-nesne.js` -> `assets/sprites/dunya/<ad>.png` (+ `<ad>.yuzey.png`), `assets/tilesets/meadow_nesne.tsj`
- Modify: `package.json` (`"gen:nesne"`, `"gen:nesne:force"`)
- Create: `tests/meadow-nesne.test.mjs`; Modify: `tests/run.mjs` (`['meadow-nesne', 'nesne seti - her karonun resmi, kare sayisi, ozellikler, kalici kimlikler']`)

**Interfaces:**
- Consumes: Task 2 `tools/dunya/firca.js` (`Tuval`, `hash`, `pngYaz`); `shared/surface.js` `SURFACE_COLORS`.
- Produces:
  - `NESNELER: Array<{ ad, ciz: () => Tuval, kare, ozellik: object, maske?: 'bina'|'agac'|'fener' }>` (nesneSeti.js). Resim adi = `ad` (taslak `sahne.json` `cizim` adlariyla AYNI: `kulube`, `agac_mese`, `agac_mese2`, `agac_pembe`, `cam`, `hus`, `hus2`, `sogut`, `camasir`, `cit`, `saksi_k`, `saksi_m`, `odun`, `fici`, `kuyu`, `posta`, `fener`, `tabela`, `bank`, `devrik`, `kutuk`, `kaya_b`, `kaya_o`, `kaya_k`, `cali`, `cali_bos`, `mantar`, `kopru_arka`, `kopru_on`, `ot`, `papatya`, `cigdem`, `safran`, `karahindiba`, `karahindiba_s`, `cakil1`, `cakil2`, `cakil3`, `nilufer`, `basamak`, `saz`, `uzun_ot`, `uzun_ot2`). Kare sayisi taslak `gen.mjs` `kayit(..., kare)` ile ayni.
  - `kimlikleriKoru(eskiTsj: object|null, adlar: string[]) -> Map<ad, id>`: eski tsj'deki ad->id aynen kalir, yeniler en buyuk id'den sonra eklenir (kullanicinin Tiled'da koydugu nesneler setin buyumesiyle kaymaz).
  - `otoMaske(tuval, kareSayisi, { tur, ust: Set<hex>, isik: Set<hex> }) -> Tuval` (maske.js): kare kare; `bina`: `ust` renkleri TOP, `isik` renkleri EMIT, kalan opak pikseller FRONT; `agac`: `tools/gen-placeholder-assets.js:66-84` `autoMask` kurali (ust %30 TOP, yan %25 LEFT/RIGHT); `fener`: cam renkleri EMIT, kalan FRONT.
- tsj: `columns: 0`, `tilewidth/tileheight` = en buyuk kare olcusu, her karo `{ id, type: ad, image: '../sprites/dunya/<ad>.png', imagewidth, imageheight, x: 0, y: 0, width: kareW, height: kareH, properties }`.
- Karo ozellikleri (yalniz gereken yazilir; degerler taslak `gen.mjs`'den):

| ozellik | tip | kimde / deger |
|---|---|---|
| `kare` | int | her karo (1 ya da kare sayisi) |
| `kareMs` | int | `kare > 1` ve sallanmayanlar (200) |
| `sallan` | string | `agac`: agaclar, cam, hus*, sogut, camasir; `ot`: ot, cicekler, karahindiba*, saz, uzun_ot* |
| `derinlik` | int | kulube 8; cam/hus/hus2 4; sogut 6; diger agaclar 6; saksi_k/m -4 |
| `soluk` | bool | kulube ve butun agaclar |
| `canli` | string | cicekler `kelebek`, saz `yusufcuk`, agaclar `yaprak` (agac_pembe `tac`), karahindiba `tohum`, nilufer `nilufer` (3. alt parcada okunur) |
| `egilir` | bool | ot, cicekler, karahindiba*, saz, uzun_ot* |
| `uzunOt` | bool | uzun_ot, uzun_ot2 |
| `isik`, `isikY` | string, int | fener: `lantern`, 32 |
| `yuzey` | bool | maskesi yazilanlar (kulube, agaclar, fener) |
| `yer` | bool | cakil1-3, nilufer, basamak, kopru_arka (yerde yatar, siralamaya girmez) |
| `taban` | string `"dx,dy,w,h"` px, ayak noktasina gore | kulube `-34,-34,68,27`; agaclar `-4,-(derinlik+6),8,7`; `KATI[ad] = [f, h]` olanlar `-round(W*f),-(h+2),2*round(W*f),h+1` (W = kare genisligi); kopru_arka = taslak `KOPRU_YOL`'un ayak noktasina gore hali |
| `engel` | string | `taban` olanlarda: kulube `duvar`; agaclar, kuyu, fener, posta, tabela `govde`; geri kalan `alcak` |
| `yurunur` | bool | kopru_arka (tabanindaki su carpismasi kalkar) |

- [ ] **Step 1: Testi yaz** - `tests/meadow-nesne.test.mjs`:

```js
ok('3.1 her karonun resmi var, x=y=0', ts.tiles.every((t) => varMi(resim(t)) && t.x === 0 && t.y === 0));
ok('3.2 genislik = kare x kareW, yukseklik = kareH', ts.tiles.every((t) =>
  png(t).w === ozl(t).kare * t.width && png(t).h === t.height));
ok('3.3 yuzey maskesi ayni olcude', ts.tiles.filter((t) => ozl(t).yuzey).every((t) => olcuAyni(t, maske(t))));
ok('3.4 adlar tekil', new Set(ts.tiles.map((t) => t.type)).size === ts.tiles.length);
ok('3.5 taban 4 tamsayi, engel ancak tabanla',
  ts.tiles.every((t) => (ozl(t).taban === undefined) === (ozl(t).engel === undefined)
    && (!ozl(t).taban || /^-?\d+,-?\d+,\d+,\d+$/.test(ozl(t).taban))
    && (!ozl(t).engel || ['duvar', 'govde', 'alcak'].includes(ozl(t).engel))));
ok('3.6 sallan agac|ot', ts.tiles.every((t) => !ozl(t).sallan || ['agac', 'ot'].includes(ozl(t).sallan)));
ok('3.7 isik turu data/lights.json icinde', ts.tiles.every((t) => !ozl(t).isik || isikTurleri.has(ozl(t).isik)));
ok('3.8 kimlikler korunur', (() => { const k = kimlikleriKoru({ tiles: [{ id: 5, type: 'kulube' }] }, ['agac_mese', 'kulube']);
  return k.get('kulube') === 5 && k.get('agac_mese') === 6; })());
ok('3.9 taslaktaki butun nesne adlari sette', taslakAdlari().every((a) => adlar.has(a)));
ok('3.10 --force olmadan yazmaz', calistir('node tools/gen-meadow-nesne.js').includes('atlandi') && mtimeAyni);
```

(`taslakAdlari()` = `docs/superpowers/specs/2026-12-04-dunya-taslak/sahne.json` `nesne`, `sus`, `cakil` adlari + `nilufer`, `basamak`, `kopru_arka`.)

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `nesne.js`'i tasi** (cizim fonksiyonlari BIREBIR; sogut sacaklari tac genisliginde - taslakta duzeltilmis hali, spec 15), `maske.js`, `nesneSeti.js`, `gen-meadow-nesne.js` (`kimlikleriKoru` var olan tsj'yi okur; PNG ve tsj `--force` olmadan ezilmez), npm betikleri.
- [ ] **Step 4: Uret ve kos** - `npm run gen:nesne` sonra `node tests/meadow-nesne.test.mjs` -> PASS.
- [ ] **Step 5: Goz** - kulube, agac_mese, fener ve maskelerini scratchpad'de 4x yan yana bir kolaja dok, Read ile bak (cati kirmizi, pencere/fener cami beyaz).
- [ ] **Step 6: Commit**

```bash
git add tools/dunya tools/gen-meadow-nesne.js assets/sprites/dunya assets/tilesets/meadow_nesne.tsj package.json tests/meadow-nesne.test.mjs tests/run.mjs
git commit -m "Meadow nesne seti: resim koleksiyonu, gece yuzeyleri, kalici kimlikler"
```

---

### Task 4: Paylasilan nesne cozumu ve nesneden isik

**Files:**
- Create: `shared/nesne.js`
- Modify: `shared/light.js:95-113` (`lightsFromMap`)
- Create: `tests/nesne.test.mjs`; Modify: `tests/run.mjs` (`['nesne', 'harita susleri - ayak noktasi, ruzgar karesi, siralama, kirpma, nesneden isik']`)

**Interfaces:**
- Consumes: Task 1 `TiledMap` (`objectLayers.nesneler[*].tile/gid/flipX/props`).
- Produces (`shared/nesne.js`):
  - `export const NESNE = 'nesne'` (renderer'daki sahte entity turu)
  - `nesneleriCoz(map) -> Nesne[]` - `map.objectLayers.nesneler`'deki karo-nesneleri. `Nesne = { id, ad, dosya, x, y, w, h, rx, kare, kareMs, sallan, faz, derinlik, soluk, yer, isik, isikY, tabanPx, flipX, props }`; `x = o.x + w/2`, `y = o.y` (ayak, alt-orta); `w/h/rx` karonun `rect`'inden (Tiled'da olcekleme yok sayilir); `dosya` = `tile.image`'dan `^/?assets/sprites/` atilmis yol; `faz = hash(id) * 2*PI` (deterministik); `kareMs` varsayilan 200; `derinlik` varsayilan 0; `tabanPx = parseTaban(props.taban)`. Karosu ya da resmi olmayan nesne: `console.warn` (Turkce, nesne id'siyle) ve atla.
  - `parseTaban(s) -> {dx, dy, w, h} | null`
  - `ruzgar(t, x, faz) = Math.sin(t*1.8 - x*0.035 + faz*0.25) * (0.75 + 0.25*Math.sin(t*0.31))`, `salla(w, esik) = w > esik ? 2 : w < -esik ? 1 : 0` (taslak `index.html:63-64` birebir)
  - `nesneKaresi(n, tSec) -> int` - `sallan === 'agac'`: `salla(ruzgar(tSec*0.7, n.x, n.faz), 0.6)`; `'ot'`: `salla(ruzgar(tSec, n.x, n.faz), 0.45)`; `kare > 1`: `floor(tSec*1000 / kareMs) % kare`; yoksa 0. Sonuc `kare`'den buyukse 0.
  - `siraAnahtari(n) = n.y - n.derinlik`
  - `cizimKutusu(n) -> {x: n.x - n.w/2, y: n.y - n.h, w: n.w, h: n.h}`
  - `kutuGorunur(kutu, cam: {x,y,w,h}, pad = 0) -> boolean` (dikdortgen kesisimi)
  - `solukMu(n, oyuncuKutu, oyuncuAyakY) -> boolean` = `n.soluk && kesisir(cizimKutusu(n), oyuncuKutu) && oyuncuAyakY < siraAnahtari(n)`
  - `tabanHucreleri(n, karo = 16) -> Array<[tx, ty]>` - `tabanPx` dikdortgeninin merkezi icinde kalan hucreler; hic yoksa dikdortgen merkezinin hucresi; `tabanPx` yoksa `[]`.
- `lightsFromMap(map, lightData)`: `lights` katmani bugunku gibi; ek olarak `nesneleriCoz(map)`'te `isik` olan her nesne icin `{ id: n.id, kind, x: n.x, y: n.y - (n.isikY || 0), radius, color, weatherProof }` (tur `lightData`'dan, `props.radius` istisnasi ayni kural).

- [ ] **Step 1: Testi yaz** - `tests/nesne.test.mjs` (Task 1 fikstur yaklasimi: bellekte harita + defs):

```js
ok('4.1 ayak noktasi alt-orta', n.x === o.x + 44 && n.y === o.y && n.w === 88 && n.h === 92);
ok('4.2 dosya assets/sprites altindan', n.dosya === 'dunya/kulube.png');
ok('4.3 aynalama korunur, ayak ayni', ayna.flipX === true && ayna.x === duz.x && ayna.y === duz.y);
ok('4.4 karosu/resmi olmayan nesne atlanir, digerleri kalir', liste.length === 2 && uyariSayisi === 1);
ok('4.5 nesne ozelligi karoyu ezer', n.derinlik === 3);
ok('4.6 ruzgar karesi', nesneKaresi({ x: 0, faz: 0, sallan: 'agac', kare: 3 }, 0) === 0
  && nesneKaresi({ x: 0, faz: 0, sallan: 'agac', kare: 3 }, 1.2467) === 2
  && nesneKaresi({ x: 0, faz: 0, sallan: 'agac', kare: 3 }, 3.740) === 1
  && nesneKaresi({ kare: 3, kareMs: 200 }, 0.45) === 2 && nesneKaresi({ kare: 1 }, 9) === 0);
ok('4.7 uzun agac ayagi ekran altindayken gorunur', kutuGorunur(cizimKutusu({ x: 50, y: 140, w: 44, h: 56 }), CAM)
  && !kutuGorunur(cizimKutusu({ x: 50, y: 160, w: 44, h: 56 }), CAM)); // CAM = {x:0,y:0,w:100,h:100}
ok('4.8 siralama anahtari', siraAnahtari({ y: 107, derinlik: 8 }) === 99);
ok('4.9 soluk: arkadaysa evet, ondeyse hayir, soluk degilse hayir',
  solukMu(kul, oyuncuKutusu(120, 90), 90) && !solukMu(kul, oyuncuKutusu(120, 110), 110) && !solukMu(kaya, oyuncuKutusu(120, 90), 90));
ok('4.10 taban hucreleri', esit(tabanHucreleri({ x: 120, y: 107, tabanPx: parseTaban('-34,-34,68,27') }), beklenen)
  && tabanHucreleri({ x: 40, y: 164, tabanPx: parseTaban('-1,-5,2,4') }).length === 1);
ok('4.11 isikli nesne isik noktasi uretir', isiklar.some((l) => l.kind === 'lantern' && l.x === fener.x
  && l.y === fener.y - 32 && l.radius === 92));
ok('4.12 lights katmani da calisir', isiklar.some((l) => l.kind === 'torch'));
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `shared/nesne.js`'i ve `lightsFromMap` ekini yaz.**
- [ ] **Step 4: Kos** - `node tests/nesne.test.mjs` ve `node tests/daylight.test.mjs` -> PASS.
- [ ] **Step 5: Commit**

```bash
git add shared/nesne.js shared/light.js tests/nesne.test.mjs tests/run.mjs
git commit -m "Harita susleri icin paylasilan cozum; fener nesnesi isik uretir"
```

---

### Task 5: Harita kitapligi, gosterim haritasi, carpisma araci

**Files:**
- Create: `tools/dunya/harita.js`
- Create: `tools/gen-dunya-deneme.js` -> `assets/maps/dunya_deneme.tmj`
- Create: `tools/harita-carpisma.js`
- Modify: `package.json` (`"gen:dunya-deneme"`, `"gen:dunya-deneme:force"`, `"harita:carpisma"`, `"harita:carpisma:force"`)
- Modify: `data/scenes.json` (gizli sahne)
- Create: `tests/dunya-harita.test.mjs`; Modify: `tests/run.mjs` (`['dunya-harita', 'gosterim haritasi - karolar, nesneler, kiyi ve kopru carpismasi, carpisma araci']`)

**Interfaces:**
- Consumes: Task 1 `TiledMap`, `readTilesetDefs`; Task 2 `zeminDuzen.js`; Task 3 `meadow_nesne.tsj`; Task 4 `nesneleriCoz`, `tabanHucreleri`.
- Produces (`tools/dunya/harita.js`):
  - `koseBiti(kose, tx, ty, icinde: (c) => boolean) -> 0..15`
  - `zeminKatmanlari(kose, firstgid) -> { cim, acik_cim, yol, kum, su, derin }` (her biri `number[]` gid). Kose harfleri taslak `kaynak/sahne.mjs` ile ayni (`g a p s w d`). Kural taslak `araziCiz` BIREBIR: cim her karede `doluId('cim', cimCesit)`; acik bit 15 -> `doluId('acik', cimCesit)`, diger bitler `zeminId('acik', b, cs)`; yol `p`; kum `s|w|d`; su `w|d`; derin `d`; bit 15 icin `cesit 0`. `cimCesit`/`cs` taslaktaki `hash` formulleri.
  - `carpismaOto(tmj, map) -> number[]` (`collision_oto` icin gid'ler, `meadow_engel.tsj` firstgid'iyle): (1) `su` ya da `derin` katmaninda en az 2 kosesi su olan kare (karonun bitinde 1 olan bit sayisi >= 2) -> `su`; (2) `yurunur` nesnelerin `tabanHucreleri` -> 0; (3) `taban`'i olan diger nesnelerin `tabanHucreleri` -> `engel` turu. Sira bu; sonuncu kazanir.
  - `carpismaYenile(tmj, map) -> { tmj, degisen: number }` - yalniz `collision_oto` katmaninin `data`'si degisir; `collision_elle` ve gerisi aynen.
- `dunya_deneme.tmj`: 32x18, karo 16; setler `meadow_zemin` (1), `meadow_nesne`, `meadow_engel`; katmanlar sirayla `cim, acik_cim, yol, kum, su, derin, nesneler, zones, lights, collision_elle, collision_oto` (son ikisi `collision: true` ozellikli; `collision_elle` bos); harita ozelligi `uretec: 'dunya-deneme'`. Nesneler taslak `docs/superpowers/specs/2026-12-04-dunya-taslak/sahne.json`'dan okunur: `nesne`, `sus`, `cakil` (ad, x, y = ayak), `nilufer` ve `basamak` (ad sabit), `kopru` (sol-ust -> `kopru_arka` ayak noktasi). Tiled karo-nesnesi: `x = ayakX - w/2`, `y = ayakY`, `width/height` = kare olcusu. Taslaktaki `z` karonun varsayilan derinligiyle tutmuyorsa nesneye `derinlik = y - z` ozelligi yazilir. `zones`'a taslak `sen` noktasinda `entry` (ad `giris`). `lights` bos (fenerler nesneden isik verir).
- `data/scenes.json`'a: `{ "id": "dunya_deneme", "name": "Dünya Denemesi", "map": "assets/maps/dunya_deneme.tmj", "pvp": false, "dayLengthMin": 48, "ambient": "meadow" }` - gecidi yok, yalniz veritabaniyla girilir; 2. alt parcada yeni Meadowbrook gelince silinir.
- `harita-carpisma.js [harita.tmj ...]`: arguman yoksa `scenes.json`'daki `collision_oto` katmani olan haritalar. `--force` yoksa yalniz rapor (`<harita>: N kare degisecek (yazmak icin npm run harita:carpisma:force)`), varsa yazar. `collision_oto` ya da `collision_elle` yoksa o haritayi Turkce uyariyla atlar.

- [ ] **Step 1: Testi yaz** - `tests/dunya-harita.test.mjs` (`TiledMap` + `readTilesetDefs` ile gercek dosyadan):

```js
ok('5.1 karo katmanlari sirasi', katmanAdlari === 'cim,acik_cim,yol,kum,su,derin,nesneler,zones,lights,collision_elle,collision_oto');
ok('5.2 her gid adlandirilmis, cim katmani tam dolu', butunGidler.every((g) => m.tileName(g) !== '') && cim.every(Boolean));
ok('5.3 her nesnenin karosu ve resmi var', m.objectLayers.nesneler.every((o) => o.tile?.image && varMi(o.tile.image)));
ok('5.4 giris noktasi yurunebilir', !kati(m, giris.x, giris.y));
ok('5.5 her tabanli nesnenin altinda carpisma var', nesneleriCoz(m).filter((n) => n.tabanPx && !n.props.yurunur)
  .every((n) => tabanHucreleri(n).every(([x, y]) => m.collision[y * m.width + x])));
ok('5.6 2+ kose su kati ve isik gecirir', ikiKoseSu.filter(nesneAltindaDegil).every((i) => m.collision[i] && m.opaque[i] === 0));
ok('5.7 tek kose su yurunur', tekKoseSu.filter(nesneAltindaDegil).every((i) => !m.collision[i]));
ok('5.8 kopru tahtasi yurunur', kopruHucreleri.every(([x, y]) => !m.collision[y * m.width + x]));
ok('5.9 isik: kulube duvari keser, cit gecirir, agac govdesi kismi', m.opaque[iKulube] === 1
  && m.opaque[iCit] === 0 && m.opaque[iGovde] === 2);
ok('5.10 carpismaOto kararli', esit(carpismaOto(tmj, m), katman(tmj, 'collision_oto').data));
ok('5.11 arac yalniz collision_oto yazar', (() => { const k = kopya(tmj); katman(k, 'collision_elle').data[0] = elleGid;
  nesneyiTasi(k, 'kuyu', 32, 0); const { tmj: y, degisen } = carpismaYenile(k, haritaOf(k));
  return degisen > 0 && katman(y, 'collision_elle').data[0] === elleGid && esit(digerKatmanlar(y), digerKatmanlar(k)); })());
ok('5.12 sahne kayitli', sahneler.some((s) => s.id === 'dunya_deneme' && s.map === 'assets/maps/dunya_deneme.tmj'));
ok('5.13 --force olmadan yazmaz', calistir('node tools/gen-dunya-deneme.js').includes('atlandi') && mtimeAyni);
ok('5.14 arac --force olmadan yazmaz', calistir('node tools/harita-carpisma.js assets/maps/dunya_deneme.tmj').includes('kare degisecek') && mtimeAyni);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `harita.js`, `gen-dunya-deneme.js`, `harita-carpisma.js`'i yaz**; npm betikleri; `scenes.json` girdisi.
- [ ] **Step 4: Uret ve kos** - `npm run gen:dunya-deneme` sonra `node tests/dunya-harita.test.mjs` -> PASS; `node tests/map.test.mjs` -> PASS (yeni sahnenin karolarinin rengi var).
- [ ] **Step 5: Tam takim** - `npm test` -> hepsi gecti (sunucu yeni sahneyi yukluyor; gecit dogrulamasi sessiz).
- [ ] **Step 6: Onizleme** - `npm run map:preview` -> `dunya_deneme.png` olusur, eflatun yok; Read ile bak.
- [ ] **Step 7: Commit**

```bash
git add tools/dunya/harita.js tools/gen-dunya-deneme.js tools/harita-carpisma.js assets/maps/dunya_deneme.tmj package.json data/scenes.json tests/dunya-harita.test.mjs tests/run.mjs
git commit -m "Gosterim haritasi dunya_deneme ve carpisma araci (yalniz collision_oto)"
```

---

### Task 6: Istemci karo cizimi - resim koleksiyonu ve hareketli karo duzeltmesi

**Files:**
- Create: `shared/karoAnim.js`
- Modify: `client/js/render/tilemap.js` (`loadTiledMap` 38-101, `_renderLayerSet` 228-268, `drawAnimated` 320-346, `_kareIndex` 349-356 silinir)
- Create: `config/dunya-deneme.env`, `config/dunya-deneme-gece.env`
- Modify: `.claude/launch.json` (iki giris)
- Create: `tests/karo-anim.test.mjs`; Modify: `tests/run.mjs` (`['karo-anim', 'hareketli karo - kare secimi, tam katman yigini']`)

**Interfaces:**
- Consumes: Task 1 `map.tileName`; Task 3 tsj ozelligi `yuzey`; `client/js/assets.js` `loadImages(urls)` (basarisiz resmi atlar), `loadSurfaceMasks(urls)`.
- Produces (`shared/karoAnim.js`):
  - `kareIndex(anim: {sureler: number[], toplamMs}, timeMs) -> int` (bugunku `_kareIndex` birebir)
  - `canliHucre(layers, i, tilesetFor) -> boolean` - katmanlardan herhangi birinin `i` karesindeki gid'i animasyonlu mu (`ts.animations?.[local]`)
  - `hucreYigini(layers, i, tilesetFor, timeMs) -> Array<{ ts, local, opacity }>` - alttan uste, gid 0 atlanir, animasyonlu karo o anki karesiyle (`anim.frames[kareIndex(...)]`)
  - `tilesetFor(gid) -> ts|null`, `ts = { firstgid, animations }` (renderer'daki nesne)
- Istemci set nesnesi: resim koleksiyonu (`!def.image`) icin `{ firstgid, koleksiyon: true }`; karo resimleri `loadImages`'a, `yuzey: true` olanlar `loadSurfaceMasks`'a verilir (URL = tsj URL'sine gore cozulmus `tile.image`). `_renderLayerSet`, `drawTileTo` ve `drawAnimated` koleksiyon setlerini atlar (karo katmaninda koleksiyon karosu -> bir kere `console.warn`).
- Cizim kurali: `_renderLayerSet` `canliHucre` olan karenin HICBIR katmanini parcaya pisirmez, `{tx, ty, i}`'yi `canli`'ya yazar; `drawAnimated` her canli kare icin `hucreYigini`'ni sirayla cizer. Boylece (a) saydam kare alttaki pisirilmis 0. kareyi gostermez, (b) alttaki animasyon ust katmani ortmez (spec 6.4).
- `config/dunya-deneme.env`: `PORT=8096`, `DB_FILE=data/db/dunya-deneme.sqlite`, `AUTH_MODE=dev`. `config/dunya-deneme-gece.env`: ayni + `PORT=8093`, `START_TOD=0.85`. Basa `config/tasarim.env` gibi 3 satir aciklama.
- `.claude/launch.json`: `dunya-deneme` (node `--env-file=config/dunya-deneme.env server/index.js`, port 8096) ve `dunya-deneme-gece` (8093). Worktree'deki izlenen dosyaya eklenir ve dalla commit edilir; `preview_start` ana klasorun dosyasini okuyorsa ayni iki girisi orada mutlak worktree yollariyla da ekle (orasi commit edilmez).

- [ ] **Step 1: Testi yaz** - `tests/karo-anim.test.mjs`:

```js
const anim = { frames: [10, 11, 12, 12, 11, 10], sureler: Array(6).fill(340), toplamMs: 2040 };
ok('6.1 kare secimi', [0, 339, 340, 2039, 2040].map((t) => kareIndex(anim, t)).join() === '0,0,1,5,0');
ok('6.2 alt katman animasyonluysa hucre canli', canliHucre([suK, derinK], 0, tf) && !canliHucre([cimK], 0, tf));
ok('6.3 yigin alttan uste, animasyon o anki karede, ust katman ustte', (() => {
  const y = hucreYigini([kumK, suK, derinK], 0, tf, 400);
  return y.map((d) => d.local).join() === `${KUM},11,${DERIN}`; })());
ok('6.4 bos katman atlanir, opaklik tasinir', hucreYigini([bosK, yariSaydamK], 0, tf, 0).length === 1
  && hucreYigini([bosK, yariSaydamK], 0, tf, 0)[0].opacity === 0.5);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `shared/karoAnim.js`'i ve `tilemap.js` degisikliklerini yaz.**
- [ ] **Step 4: Kos** - `node tests/karo-anim.test.mjs` -> PASS; `npm test` -> hepsi gecti.
- [ ] **Step 5: Deneme sunucusu** - env dosyalari ve launch girisleri; `preview_start {name: 'dunya-deneme'}`; dev adiyla (`Deneme`) karakter olustur; `preview_stop`; scratchpad'deki tek seferlik betikle (`node:sqlite`, worktree'deki `data/db/dunya-deneme.sqlite`): `UPDATE characters SET scene_id='dunya_deneme', x=120, y=126 WHERE name='Deneme'`; tekrar `preview_start`.
- [ ] **Step 6: Tarayicida dogrula** - `read_console_messages` hatasiz (404 yok); gole yakin bir ekran goruntusu; iki ayri anda (`computer wait` 1 sn) kiyi pikselleri farkli, derin su katmani ustte kaliyor, kiyida koyu/bos kare yok. Bir de eski sahne kontrolu: karakteri DB'den `meadowbrook`'a al, su akiyor ve hic degismemis gorunuyor.
- [ ] **Step 7: Commit**

```bash
git add shared/karoAnim.js client/js/render/tilemap.js config/dunya-deneme.env config/dunya-deneme-gece.env .claude/launch.json tests/karo-anim.test.mjs tests/run.mjs
git commit -m "Istemci resim koleksiyonu yukler; hareketli karo tam katman yiginiyla cizilir"
```

---

### Task 7: Susler sahnede - siralama, kirpma, soluk, gece; gosterim

**Files:**
- Modify: `client/js/render/sprites.js` (`drawNesne`)
- Modify: `client/js/render/renderer.js` (`setTilemap` 144; `render` 226-243; `_collectVisible` 276-289; `_drawShadow`; `_drawEntity` 370; `_drawLitFaces` 805-838; `_spriteFileOf` 914; `_spriteBoxOf` 949; `list`'i okuyan diger yerler: `_drawLabels`, `_drawLight`)

**Interfaces:**
- Consumes: Task 4 `NESNE`, `nesneleriCoz`, `nesneKaresi`, `siraAnahtari`, `cizimKutusu`, `kutuGorunur`, `solukMu`; Task 6 yuklu resimler (`img(PATHS.sprite(n.dosya))`).
- Produces:
  - `drawNesne(ctx, n, kare, x, y, alpha = 1) -> boolean` (sprites.js): resim yoksa `false`; kaynak `(n.rx + kare*n.w, 0, n.w, n.h)`, hedef `(round(x - n.w/2), round(y - n.h))`; `flipX` ise ayna (ctx.save/translate/scale(-1,1)/restore); `alpha < 1` ise `globalAlpha`.
  - Liste ogesi: `{ e: { t: NESNE, id: 'n' + n.id, n }, isSelf: false, wx: n.x, wy: n.y, sx, sy, sira, kare, soluk }`; entity ogelerine de `sira = sy` eklenir; siralama `a.sira - b.sira || a.sx - b.sx`. Nesne ogesinin `sira = siraAnahtari(n) - cam.y`.
- Davranis:
  - `setTilemap`: `this._nesneler = nesneleriCoz(tm.map)` -> `yer` olanlar ve olmayanlar iki liste; isik onbellegi sifirlanir (fener isiklari harita degisince yeniden).
  - Zemin gecisi: `drawAnimated(...'below')`'dan hemen sonra gorunur `yer` nesneleri (`kutuGorunur(cizimKutusu(n), cam, 0)`), kare `nesneKaresi`.
  - `_collectVisible`: entity'ler `_spriteBoxOf` varsa cizim kutusuyla (`kutuGorunur(..., cam, 16)`), yoksa bugunku ayak + 64 kurali; nesneler `kutuGorunur(cizimKutusu(n), cam, 8)`; `soluk = solukMu(n, yerelOyuncuKutusu, local.renderY())`.
  - `_drawShadow`: `NESNE` icin hic (golge cizimin icinde). `_drawLabels`, `_drawLight` ve `e.t`'ye gore dallanan her yer `NESNE`'yi atlar.
  - `_drawEntity`: `case NESNE: drawNesne(ctx, e.n, it.kare, it.sx, it.sy, it.soluk ? 0.5 : 1)`.
  - `_spriteFileOf(NESNE) = e.n.dosya`; `_spriteBoxOf(NESNE) = {w: e.n.w, h: e.n.h}` (dosyadan ONCE bakilir - serit genisligi degil kare).
  - `_drawLitFaces` maskeli dal: `p.g.drawImage(im, (it.e.n?.rx ?? 0) + (it.kare ?? 0) * kutu.w, 0, kutu.w, kutu.h, 0, 0, kutu.w, kutu.h)`, `flipX` ise aynali; serit genisligi `fw` = `NESNE` icin `n.tabanPx?.w ?? Math.min(kutu.w, 8)`, digerleri bugunku gibi.

- [ ] **Step 1: Kirpma ve siralamayi kodla** (saf kisimlar Task 4'te test edildi; burada baglama). Uygula, sonra `npm test` -> hepsi gecti.
- [ ] **Step 2: Gunduz dogrulamasi (8096)** - `read_console_messages` hatasiz; ekran goruntuleri: (a) kulube + cit + saksilar (saksi kulubenin onunde), (b) oyuncu kulubenin ve agacin ARKASINA yurudugunde yari saydam, onunden gecince opak (`computer key` ile yuru), (c) ekran kenarinda ayagi gorunmeyen agacin tepesi cizili, (d) suslar ruzgarda kare degistiriyor (iki anda iki goruntu), (e) kopru uzerinde yurunuyor, golun kiyisinda duruyor, (f) Tiled kontrolu yerine: haritadaki bir agaci gecici olarak `flipX` yapip (gid'e `0x80000000`, worktree kopyasinda, sonra geri al) aynali ve ayni yerde cizildigini gor.
- [ ] **Step 3: Gece dogrulamasi (8093)** - `preview_stop` 8096; `preview_start {name: 'dunya-deneme-gece'}`; ekran goruntusu: fenerlerin isik havuzu, kulube pencereleri yanik, cati karanlik, agac govdesinin golgesi var, su isigi gecirir (fener suyun yaninda suyu aydinlatiyor). Bitince `preview_stop`.
- [ ] **Step 4: Commit**

```bash
git add client/js/render/sprites.js client/js/render/renderer.js
git commit -m "Harita susleri karakterlerle siralanir; kirpma cizim kutusuyla; soluk ve gece yuzeyi"
```

- [ ] **Step 5: Gosterim** - en iyi 3-4 goruntuyu (gunduz genel, kulube onu, soluk agac, gece) `SendUserFile` ile kullaniciya gonder; kisa Turkce aciklama: ne goruluyor, ne henuz yok (canlilar 3., yeni karakter 4., canavar 5. alt parcada), ve 2. alt parcanin planina gecmeden geri bildirim iste. Bu alt parca icin `main`'e merge YOK (teslim A: hepsi birlikte).

---

## Self-review notlari (yazar)

- Spec 6.1-6.4'un her maddesi bir goreve bagli: 6.1 -> T2; 6.2 -> T1 (adlar/isik) + T2 (set) + T5 (katmanlar); 6.3 -> T3 (+ T4 cozum); 6.4 -> T1 (adlar, gid, butun setlerde isik), T6 (koleksiyon, animasyon hatalari), T7 (siralama, kirpma, `_spriteBoxOf/_spriteFileOf`, soluk), T4 (nesneden isik), T1 (panel renkleri). Spec 10'un `harita:carpisma` ve iki carpisma katmani -> T5. Spec 14'un "zemin seti / nesne seti / harita emniyetleri" testleri -> T2, T3, T5.
- Bilerek sonraya: `uretec: meadow-v2` ve `devredildi` korumalari, eski ureticilerin reddi, CONTENT.md bolumu, `canli` katmani, `EXTRA_SPAWNS` denetimi, konum emniyet agi -> 2. alt parca (gercek Meadowbrook orada geliyor). `egilir`, `uzunOt`, `canli` ozellikleri burada yazilir, 3. alt parcada okunur.
- Gece `soluk` nesnenin karanlik maskesi tam opak kalir (bilinen kucuk sinir; gosterimde goze batarsa 2. alt parcada ele alinir).
