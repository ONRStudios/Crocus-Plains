# Gorsel 3. parca / 2. alt parca: yeni Meadowbrook, ic mekanlar, kapatmalar - Uygulama plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyun 64x48 karoluk yeni, tek parca cizimli Meadowbrook'ta ve yeni tarzdaki 10 ic
mekanda calisir; arazi/madencilik/balikcilik/orman sahneleri kapali ama silinmemis; eski
konumdaki karakterler guvenle baslangica duser; npm test butun bunlari Turkce denetler.

**Architecture:** Kapanis veride (`scenes.json` `kapali`), sunucu kapali sahneyi yuklemez ve
saatini dondurur. Cizimler `tools/dunya/` ureticilerinden (bina, kaynak/istasyon, ic mekan
zemini ve esyasi); harita tek seferlik ureteclerle (`gen-meadowbrook`, `gen-ic-mekan`) `.tmj`
olarak yazilir, spawnlar Tiled'da resmiyle gorunen karo-nesneleridir. Istemci kaynak
agaclarini ayni ruzgar isleviyle sallar; susler mekansal izgarayla kirpilir.

**Tech Stack:** Node (ES modulleri), `node:sqlite`, tarayicida duz ES modulleri + Canvas 2D,
Tiled JSON (.tmj/.tsj), `tools/png.js` + `tools/dunya/firca.js`.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` (onayli) - bu plan
7. ve 8. bolumleri (alt parca 2a + 2b) uygular; 10. bolumun harita emniyetleri, eski
uretici reddi ve CONTENT.md bolumu ile 14. bolumun ilgili testleri de burada. 1. alt
parcanin son incelemesinden kalan maddeler Gorev 1, 5 ve 8'de.

## Global Constraints

- Haritalar Tiled `.tmj`; carpisma ayri katmanlarda: `collision_elle` (kullanicinin), `collision_oto` (aracin), ikisi de `collision=true`, sunucu birlesimini alir; istemci sekil cizmez, her sey PNG + `drawImage`; spawn yerlesimi kodda tutulursa isaretli blokta.
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz (`const FORCE = process.argv.includes('--force')`; npm'de `x` + `x:force` cifti).
- Yeni harita ureticileri (`gen-meadowbrook`, `gen-ic-mekan`) yazdiklari haritaya `uretec: "meadow-v2"` yazar ve haritada `devredildi: true` gorurse `--force` ile bile reddeder. Eski ureticiler (`gen-map`, `gen-biomes`, `gen-indoor-scenes`, `gen-plots`, `gen-market`, `gen-rentals`, `gen-lights`) `uretec: "meadow-v2"` haritaya `--force` ile bile yazmaz.
- Derleyici yok, yeni paket yok (sunucunun tek bagimliligi `ws`); butun pikseller bizim ureteclerimizden (depo HERKESE ACIK).
- Oyuncunun gordugu her yazi ve kullanicinin calistirdigi araclarin (harita-carpisma, admin) hata/uyari metinleri duzgun Turkce; kod yorumlari ve dosyalar ASCII Turkce (repo stili).
- Karo 16 px; hareket 62 px/s, kosu x1.45, carpisma kutusu 10x6, istemci tahmini ve sunucu karo carpismasi degismez.
- Binalar, tezgahlar ve kiralik binalar bugunku ADLARI ve kimlikleriyle: kapi zonlari `door_<bina>` (`building`/`to`/`toEntry`/`mode`/`label` aynen), donus girisleri `from_indoor_<sahne>`, tezgahlar `pazar_01..04`, kiralik binalar `kiralik_bati/dogu/guney` (ozellikleri aynen); `data/` dosyalarindaki sprite adlari degismez.
- Kapali sahnelerin `.tmj` dosyalari (homestead, darkwood, stonepass, mirefen) SILINMEZ ve DEGISMEZ; onlara bakan veri girdileri (`scenes.json`, `weather.json` byScene, `worldmap.json`, `EXTRA_SPAWNS` darkwood/mirefen/stonepass) silinmez.
- Calisma worktree `C:/Users/onura/Desktop/Crocus Plains-gorsel3`, dal `gorsel-3-dunya`; `main`'e commit yok, merge'u kullanici ister (teslim A: butun alt parcalar birlikte).
- Kullanicinin 8080 ve 8098 sunucularina ve veritabanlarina dokunulmaz. Deneme 8096 (`config/dunya-deneme.env`, `data/db/dunya-deneme.sqlite`), gece 8093 (`config/dunya-deneme-gece.env`, ayni veritabani; ayni anda calismazlar), ikisi de HOST 127.0.0.1. node sureclerini adla oldurme; yalniz kendi baslattigin PID'i durdur.
- `npm test` kendi sunucusunu kurar (8099); yeni cevrimdisi testler `tests/run.mjs` `CEVRIMDISI` listesine `[ad, aciklama]`. Test stili: `ok(ad, kosul, ayrinti)` + sonda `N/M gecti` ve `process.exit(fail ? 1 : 0)`; her dosya `node tests/<ad>.test.mjs` ile tek basina kosar.
- Commit mesajlari kisa ASCII Turkce, son satir: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Kapali sahnede (homestead) ya da eski 128x128 Meadowbrook koordinatinda kayitli karakter giris yapar -> Meadowbrook baslangicina konur, duvar icinde ya da harita disinda kalmaz (Gorev 3 testleri 3.1-3.5).
2. Kullanici Tiled'da bir binayi tasir ama kapi zonunu tasimaz -> `npm test` hangi kapinin binasindan kac piksel uzak oldugunu Turkce soyler (Gorev 8 testi 8.4).
3. Ayak payli (ayakPay) bir kaynak agaci Tiled'da spawn karo-nesnesi olarak konur -> oyundaki entity'nin ayak noktasi Tiled'daki resmin govde tabanina oturur, resim kaymaz (Gorev 3 testi 3.7, Gorev 8 testi 8.13).
4. Ic mekan uretimi bir esyayi kiralik binanin parsel dikdortgenine koyar -> oyuncu orada kuramaz; test yakalar (Gorev 10 testi 10.3).
5. Kapali sahne gunler sonra yeniden acilir -> sahipli parseller ayni anda yikintiya dusmez; kira ve yikinti saatleri kapali gecen sure kadar ileri alinir (Gorev 2 testleri 2.6-2.7).

---

## Hazirlik (gorev degil; yurutme basinda bir kere)

- Worktree 1. alt parcadan hazir (`C:/Users/onura/Desktop/Crocus Plains-gorsel3`, dal `gorsel-3-dunya`, 3d86f90 + bu plan). Yeni plan icin yeni SDD calisma alani (`sdd-workspace`).
- Taban cizgi: worktree'de `npm test` -> 43/43 gecmeli. Gecmeyen varsa ONCE kullaniciya sor.
- `preview_start` ana klasorun `launch.json`'unu okur: deneme sunucusunu Bash arka planda `node --env-file=config/dunya-deneme.env server/index.js` ile baslat, sonra `preview_start {url: 'http://127.0.0.1:8096'}`. Pencere gorunmezken rAF donmez: `local.state`/`local.prev`'e konum yaz, `__crocus.renderer.render(local, null, tMs)` ile elle ciz, tuvali DOM img kaplamasina kopyala; tam cozunurluk icin 8092 `dunya-taslak` sunucusuna `fetch` no-cors POST `/kaydet/<ad>.png`.

Bundan sonraki butun yollar worktree kokune gore.

---

### Task 1: 1. alt parcadan kalan kucukler

**Files:**
- Modify: `shared/tiledMap.js` (`tileInfo` geri donusu; constructor'daki isik `adAt`)
- Modify: `shared/nesne.js` (`fazOf` disari; `nesneKaresi` aynalama sirasi)
- Modify: `server/game/tilesetDefs.js:18`
- Modify: `tools/dunya/harita.js` (`carpismaOto`, `carpismaYenile`)
- Modify: `tools/harita-carpisma.js`, `tools/gen-meadow-nesne.js`
- Modify: `client/js/ui/panels.js` `_regionBitmap`, `tools/map-preview.js`
- Modify: `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md:471`
- Test: `tests/karo-seti.test.mjs`, `tests/nesne.test.mjs`, `tests/dunya-harita.test.mjs`, `tests/meadow-nesne.test.mjs`

**Interfaces:**
- Produces:
  - `tileInfo` eski ad geri donusu (`TILE_NAMES[local]`) yalniz eski sette: `ts.def ? ts.def.name === 'crocus_terrain' : /(^|\/)crocus_terrain\.tsj$/.test(ts.source || '')`. Tanimi verilmemis yeni set karosunun adi `''`.
  - Isik ad secimi (`adAt`): once adi `collision_elle` olan katmanlardaki `typed` karo; yoksa diger carpisma katmanlari ustten alta ilk `typed` karo; yoksa bugunku gibi gorunen katmanlar. (Kullanicinin elle boyadigi tur aracin hesapladigini ezer.)
  - `fazOf(id) -> number` (shared/nesne.js) = `hash(Number(id) || 0) * 2 * Math.PI`; `nesneleriCoz` `faz`'i bununla verir.
  - `nesneKaresi`: once `k = k < kare ? k : 0`, sonra aynalama yalniz `kare >= 3` ise (`k` 1 ya da 2 -> `3 - k`).
  - `carpismaOto(tmj, map, uyarilar = []) -> number[]`: `su`/`derin` katmani yoksa su engeli adimi atlanir (ic mekanlar icin). `engel` ozelligi `ENGEL_TURLERI` disindaki nesne: `uyarilar.push({ id, ad, engel })`, carpisma yazilmaz.
  - `carpismaYenile(tmj, map) -> { tmj, degisen, uyarilar }`.
  - `tools/harita-carpisma.js`: her harita kendi try/catch'inde; hata satiri `<harita>: HATA - <mesaj>`, uyari satiri `<harita>: UYARI - nesne <id> (<ad>): bilinmeyen engel türü "<engel>" - çarpışma yazılmadı (geçerli türler: duvar, govde, su, alcak)`; hata olan harita atlanir, digerleri islenir, sonda hata varsa `process.exit(1)`.
  - `readTilesetDefs` hatasi: `Karo seti bulunamadı: <yol>\n  (harita: <harita>)`.
  - `gen-meadow-nesne.js`: `--force` yokken var olan tsj'de olmayan adlar varsa tek satir: `  ! tsj'de olmayan <N> yeni nesne var (<ad1>, <ad2>, ...): eklemek için npm run gen:nesne:force`.
  - `panels.js _regionBitmap` ve `map-preview.js`: `visible === false` karo katmanlari renk seciminde atlanir.
  - Spec 471. satir: "Her nesne karosunda `taban` (carpisma ayak izi; ayak noktasina gore PIKSEL, `\"dx,dy,w,h\"`) ozelligi".

- [ ] **Step 1: Testleri yaz**

```js
// tests/karo-seti.test.mjs (1.12 metni degisir, yeniler eklenir; fikstur Task 1/alt parca 1 yaklasimi: bellekte harita)
ok('1.12 eksik set acik hata verir', atar(() => readTilesetDefs(yok, abs('assets/maps/x.tmj')), 'Karo seti bulunamadı'));
ok('1.16 tanim yokken yalniz crocus_terrain.tsj eski sirayi alir',
  setli('../tilesets/meadow_zemin.tsj').tileName(1 + 13) === '' && setli('../tilesets/crocus_terrain.tsj').tileName(1 + 13) === 'water');
ok('1.17 collision_elle kazanir: elle alcak + oto duvar -> isik gecer', iki.opaque[iElleAlcakOtoDuvar] === 0);
ok('1.18 elle bos + oto duvar -> keser; elle govde + oto alcak -> kismi',
  iki.opaque[iOtoDuvar] === 1 && iki.opaque[iElleGovdeOtoAlcak] === 2);

// tests/nesne.test.mjs
ok('4.8 aynali 2 kareli sallanmayan nesne zamanla doner, takas yok',
  nesneKaresi({ kare: 2, sallan: '', flipX: true, kareMs: 200, x: 0, faz: 0 }, 0.25) === 1);
ok('4.9 fazOf belirli, nesneleriCoz ayni fazi verir', fazOf(7) === fazOf(7) && coz.every((n) => n.faz === fazOf(n.id)));

// tests/dunya-harita.test.mjs
ok('5.15 su katmani olmayan haritada carpismaOto calisir', esit(carpismaOto(suSuz, suSuzMap), beklenenSuSuz));
ok('5.16 bilinmeyen engel uyarilir ve yazilmaz', uyarilar.length === 1 && uyarilar[0].engel === 'duvarr' && veri[hucre] === 0);
ok('5.17 arac bozuk haritada Turkce HATA verir, digerine devam eder',
  cikti.includes('HATA - Karo seti bulunamadı') && cikti.includes('dunya_deneme.tmj:') && kod === 1);
// 5.17: os.tmpdir() altinda '../tilesets/yok.tsj' kullanan bir tmj; komut:
// node tools/harita-carpisma.js <gecici.tmj> assets/maps/dunya_deneme.tmj   (--force YOK)

// tests/meadow-nesne.test.mjs
ok('3.15 isikli karolarin engeli golge dusurmez', isikli.every((t) => !p(t).taban || ['alcak', 'su'].includes(p(t).engel)));
```

- [ ] **Step 2: Kos -> FAIL** - `node tests/karo-seti.test.mjs` (1.12, 1.16-1.18), `node tests/nesne.test.mjs` (4.9), `node tests/dunya-harita.test.mjs` (5.15-5.17).
- [ ] **Step 3: Uygula** (Interfaces'e gore). `gen-meadow-nesne` ipucu: eski tsj'deki `type` adlariyla `NESNELER` adlarini karsilastir.
- [ ] **Step 4: Kos** - dort dosya PASS; `node tests/map.test.mjs`, `node tests/shadow.test.mjs` PASS; `npm run gen:nesne` -> "atlandi" satirlari, ipucu satiri YOK (set zaten tam).
- [ ] **Step 5: Tam takim** - `npm test` -> hepsi gecti.
- [ ] **Step 6: Commit**

```bash
git add shared/tiledMap.js shared/nesne.js server/game/tilesetDefs.js tools/dunya/harita.js tools/harita-carpisma.js tools/gen-meadow-nesne.js client/js/ui/panels.js tools/map-preview.js docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md tests/karo-seti.test.mjs tests/nesne.test.mjs tests/dunya-harita.test.mjs tests/meadow-nesne.test.mjs
git commit -m "Alt parca 1 kalanlari: siki ad geri donusu, elle carpisma isikta kazanir, arac Turkce hata verir"
```

---

### Task 2: Kapali sahneler

**Files:**
- Modify: `data/scenes.json` (4 girdiye `"kapali": true`; ust duzeyde `kapaliOzellikler`; `_comment`'e aciklama)
- Modify: `server/content/content.js` (yeni `sahneleriAyir`, sahne alanlari, `weather.byScene` uyarisi)
- Modify: `server/game/portals.js` `validatePortals`
- Create: `server/game/kapali.js`
- Modify: `server/db/repositories.js` (`shiftPlotTimes`, `deleteWorldState`)
- Modify: `server/index.js` (`world.load()` ile `loadPlots` arasi)
- Modify: `server/game/plots.js` (`openLandOffice`; `officePayload` sahne adi geri donusu)
- Modify: `client/js/ui/panels.js` `_worldRegionId`
- Create: `tests/_kapali.mjs`, `tests/kapali.test.mjs`; Modify: `tests/run.mjs` (`['kapali', 'kapali sahneler - yuklenmez, gecit sessiz, saat donar, tapu masasi, altin ozet']`)
- Modify (bekci): `tests/homestead.test.mjs`, `tests/sandbox.test.mjs`, `tests/biome.test.mjs`, `tests/fishing.test.mjs`, `tests/economy.test.mjs` (ulasim bolumu), `tests/plots.test.mjs` (24-26), `tests/content.test.mjs` (yerlesim denetimleri)

**Interfaces:**
- Produces:
  - `data/scenes.json`: `homestead`, `darkwood`, `stonepass`, `mirefen` girdilerine `"kapali": true`. Ust duzeyde `"kapaliOzellikler": ["ore_stone", "ore_copper", "ore_iron", "ore_coal", "glowcap", "fish_spot_river", "fish_spot_swamp", "station_coach", "mob_nightshade", "mob_spitter", "mob_boar"]` - yeni haritalar gelene kadar hicbir ACIK sahneye konmayan spawn turleri (kapsam b).
  - `export function sahneleriAyir(scenesJson) -> { tum: object[], acik: object[], kapali: Set<string>, ozellik: Set<string>, hatalar: string[] }` (content.js). Hata: `default: true` sahne kapaliysa `data/scenes.json: varsayılan sahne "<id>" kapalı olamaz`.
  - `Content`: `sceneListTum` (hepsi), `sceneList` (yalniz acik - World yalniz bunlari yukler), `kapaliSahneler: Set`, `kapaliOzellikler: Set`; `scenes = byId(sceneListTum)` (kapali sahnenin ADI hala bulunur); `weather.byScene` "boyle sahne yok" uyarisi `sceneListTum`'a bakar. Bilinmeyen `kapaliOzellikler` turu -> uyari.
  - `validatePortals`: hedefi `content.kapaliSahneler`'de olan gecit sessizce atlanir (ne hata ne "olu gecit" uyarisi, sayilmaz). `executeTravel` yuklenmemis sahne icin bugunku `ERR.NO_PORTAL` yolunu kullanir (degismez).
  - `server/game/kapali.js`: `export function kapaliSaatleriniIsle(content, now = Date.now()) -> { damgalanan: string[], telafi: Array<{ sceneId, ms, satir }> }`. Anahtar `kapali_since:<sceneId>` (`world_state`, deger ms). Kapali sahnede damga yoksa `now` yazilir. Acik sahnede damga varsa `shiftPlotTimes(id, now - damga)` ve damga silinir. `server/index.js`'te `world.load()`'dan hemen sonra, `loadPlots`'tan once cagrilir; bir sey yaptiysa tek satir log.
  - `shiftPlotTimes(sceneId, ms) -> number` (degisen satir): `UPDATE plots SET rent_paid_until = rent_paid_until + ?, derelict_since = derelict_since + ? WHERE scene_id = ?` (NULL kalir). `deleteWorldState(key)`.
  - `openLandOffice`: hicbir yuklu sahnede `type === 'land'` parsel yoksa panel acilmaz; `player.session.send(S2C.TOAST, { text: 'Arazi bölgesi şimdilik kapalı.' })`, `return true`. `officePayload` `mine.sceneName` geri donusu `content.scenes[id]?.name`.
  - `panels.js _worldRegionId`: `Data.scenes?.[id]?.kapali` olan bolge atlanir.
  - `tests/_kapali.mjs`: `kapaliSahne(id) -> boolean`, `kapaliOzellik(kind) -> boolean` (scenes.json okur), `kapaliDogrula(ad, { sahneler = [], ozellikler = [] }) -> never`: (1) her sahne `kapali: true`, (2) `sahneleriAyir(...).acik`'ta yok, (3) her ozellik `kapaliOzellikler`'de; `GECTI/KALDI` satirlari, `N/M gecti`, `process.exit`. (Gorev 8 buraya "ulasilamaz" denetimlerini ekler.)
- Bekci kurali: kapali ozellige dayanan test dosyasi (ya da bolumu) basta `kapaliSahne`/`kapaliOzellik` sorar; kapaliysa sunucuya HIC baglanmadan `kapaliDogrula` cagirir; bayrak kalkinca eski test aynen kosar. homestead, sandbox -> `{ sahneler: ['homestead'], ozellikler: ['station_coach'] }`; biome -> `['darkwood', 'stonepass', 'mirefen']`; fishing -> `{ ozellikler: ['fish_spot_river'] }`; economy -> yalniz ulasim bolumu (`station_coach` kapaliysa iki `ok(... 'ulasim kapali')` satiri, yolculuk adimlari atlanir); plots 24-26 -> homestead kapaliysa "Meadowbrook'tan homestead'e gecit sart" yerine yalniz bayrak denetlenir; content -> yerlesim denetimleri (19d, 19e ve benzerleri) `kapaliOzellikler` turlerini saymaz.

- [ ] **Step 1: Testi yaz** - `tests/kapali.test.mjs`. Veritabani: `openDatabase('test.sqlite', fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-kapali-')))` (admin.test'in gecici klasor yolu gibi), sonda `closeDatabase()`.

```js
const ayir = sahneleriAyir(oku('data/scenes.json'));
ok('2.1 dort sahne kapali, acik liste onlarsiz', ayir.kapali.size === 4
  && ['homestead', 'darkwood', 'stonepass', 'mirefen'].every((id) => ayir.kapali.has(id))
  && !ayir.acik.some((s) => ayir.kapali.has(s.id)) && ayir.tum.length === ayir.acik.length + 4);
ok('2.2 varsayilan sahne kapali olamaz',
  sahneleriAyir({ scenes: [{ id: 'a', default: true, kapali: true }] }).hatalar.some((h) => h.includes('varsayılan sahne "a" kapalı')));
ok('2.3 Content yalniz acik sahneleri listeler, kapalinin adi bulunur',
  !content.sceneList.some((s) => s.kapali) && content.scenes.homestead?.name === 'Çayır Arazileri'
  && content.kapaliOzellikler.has('station_coach'));
ok('2.4 kapali sahneye gecit sessizce atlanir', uyariSayisi === 0 && !atti);   // world stub: tek sahne, portal to:'darkwood'; console.warn sayilir
ok('2.5 kapanis damgasi bir kez vurulur', ilk.damgalanan.includes('homestead') && ikinci.damgalanan.length === 0
  && getWorldState('kapali_since:homestead') === T0);
ok('2.6 acilinca kira ve yikinti saati kapali sure kadar ileri, NULL NULL kalir',
  satir.rent_paid_until === R0 + 5 * GUN && satir.derelict_since === D0 + 5 * GUN && bosSatir.rent_paid_until === null);
// 2.6: content stub'inda homestead ACIK (kapaliSahneler bos), now = T0 + 5*GUN
ok('2.7 telafi bir kez: damga silinir, tekrar kosunca degisiklik yok',
  getWorldState('kapali_since:homestead') === null && ucuncu.telafi.length === 0);
ok('2.8 arazi yoksa tapu masasi "kapali" der, panel acmaz',
  gonderilen.length === 1 && gonderilen[0].type === S2C.TOAST && gonderilen[0].p.text === 'Arazi bölgesi şimdilik kapalı.');
ok('2.9 dunya haritasi kapali bolgeyi saymaz', panelKaynagi.includes('.kapali'));
ok('2.10 kapali haritalar degismedi (altin ozet)', Object.entries(ALTIN).every(([rel, h]) => sha256(rel) === h));
// ALTIN: bu adimda dort .tmj'nin sha256'si hesaplanip sabit olarak yazilir
ok('2.11 kapaliOzellikler bilinen spawn turleri', [...ayir.ozellik].every((k) => content.spawnKinds.has(k)));
```

- [ ] **Step 2: Kos -> FAIL** - `node tests/kapali.test.mjs` (`sahneleriAyir` yok).
- [ ] **Step 3: Sunucu, veri ve istemci degisikliklerini yaz** (Interfaces).
- [ ] **Step 4: `tests/_kapali.mjs` ve bekcileri yaz.** Her bekci dosyanin en basinda (baglantidan once): `if (kapaliSahne('homestead')) kapaliDogrula('arazi bolgesi', {...});`.
- [ ] **Step 5: Kos** - `node tests/kapali.test.mjs` PASS; `node tests/content.test.mjs`, `node tests/plots.test.mjs` PASS.
- [ ] **Step 6: Tam takim** - `npm test` -> hepsi gecti; homestead/sandbox/biome/fishing ciktisi "kapali" satirlari gosterir; sunucu logunda `[portal]` hata yok, kapali sahne yuklenmedi.
- [ ] **Step 7: Commit**

```bash
git add data/scenes.json server/content/content.js server/game/portals.js server/game/kapali.js server/db/repositories.js server/index.js server/game/plots.js client/js/ui/panels.js tests/_kapali.mjs tests/kapali.test.mjs tests/run.mjs tests/homestead.test.mjs tests/sandbox.test.mjs tests/biome.test.mjs tests/fishing.test.mjs tests/economy.test.mjs tests/plots.test.mjs tests/content.test.mjs
git commit -m "Kapali sahneler: yuklenmez, saatleri donar, tapu masasi kapali der; testler bekci"
```

---

### Task 3: Giris emniyet agi, konum sifirlama, spawn ayak noktasi

**Files:**
- Create: `server/game/girisYeri.js`
- Modify: `server/net/session.js:430-432` (girista `girisYeri`)
- Modify: `server/game/spawns.js` (`spawnAyak`; `collectSpawns`; `EXTRA_SPAWNS` sinir denetimi)
- Modify: `tools/admin-islemler.js` (`konumlariSifirla`), `tools/admin.js` (menu girdisi)
- Create: `tests/giris.test.mjs`; Modify: `tests/run.mjs` (`['giris', 'giris emniyeti - kapali/disari/duvar konumu, spawn ayak noktasi, harita disi ek spawn']`)
- Modify: `tests/admin.test.mjs`

**Interfaces:**
- Produces:
  - `girisYeri(world, character) -> { scene, x, y, duzeltildi: boolean, neden: '' | 'kapali' | 'disarida' | 'duvar' }` (server/game/girisYeri.js). Sahne yuklu degilse (kapali ya da bilinmeyen) varsayilan sahne + `startPoint`, `'kapali'`; ayak karesi `!map.inBounds` -> sahnenin `startPoint`, `'disarida'`; `map.rectBlocked(...footRect(x, y, PLAYER_HITBOX))` -> `startPoint`, `'duvar'`; yoksa aynen. Yalniz HARITA carpismasi sayilir (entity engelini `addPlayer`'daki `findFreeSpot` cozer). `session.js` sahne ve konumu buradan alir: `new Player(...)`'dan ONCE `character.scene_id/x/y` guncellenir (oyuncu nesnesi konumu karakter satirindan okur); `duzeltildi` ise tek satir log.
  - `spawnAyak(o) -> { x, y }` (spawns.js): karo-nesnesi (`o.gid`) icin `x = o.x + o.width / 2`, `y = o.y - (Number(o.props?.ayakPay) || 0)`; nokta nesne icin `{ x: o.x, y: o.y }`. `collectSpawns` harita spawnlarini bununla okur.
  - `EXTRA_SPAWNS` girdisi `map.inBounds(tx, ty)` degilse atlanir ve `[spawns] <sahne>: EXTRA_SPAWNS (<tx>,<ty>) <kind> harita disinda - atlandi` uyarisi.
  - `konumlariSifirla(db, { sahneler: string[], hedef: { sahne, x, y } }) -> { tasinan: number, silinenKesif: number }` (admin-islemler.js): `sahneler`'deki butun karakterler hedefe; `map_explored`'dan `hedef.sahne` satirlari silinir. `admin.js` menusu "Konumları sıfırla (yeni Meadowbrook)": `sunucuKapaliOlmali` + `yedekAl('konum')`; `sahneler` = `meadowbrook` + `scenes.json`'daki kapalilar; hedef = `meadowbrook.tmj`'nin `player_start` zonu; onay sorusu sayiyi soyler.

- [ ] **Step 1: Testleri yaz** - `tests/giris.test.mjs` (bellekte 8x6 harita: kenarda duvar, ortada bos; `player_start` (40, 40); world stub `{ scenes: Map, defaultScene() }`):

```js
ok('3.1 kapali sahnedeki karakter varsayilan sahnenin baslangicina', (() => {
  const y = girisYeri(dunya, { scene_id: 'homestead', x: 500, y: 500 });
  return y.scene.id === 'meadowbrook' && y.x === 40 && y.y === 40 && y.neden === 'kapali'; })());
ok('3.2 harita disindaki konum baslangica', girisYeri(dunya, { scene_id: 'meadowbrook', x: 1500, y: 1900 }).neden === 'disarida');
ok('3.3 duvar icindeki konum baslangica', girisYeri(dunya, { scene_id: 'meadowbrook', x: 8, y: 16 }).neden === 'duvar');
ok('3.4 yurunur konum aynen kalir', (() => { const y = girisYeri(dunya, { scene_id: 'meadowbrook', x: 56, y: 60 });
  return !y.duzeltildi && y.x === 56 && y.y === 60; })());
ok('3.5 eski 128x128 koordinati (1024,1056) yeni 64x48 haritada baslangica',
  girisYeri(dunyaYeni, { scene_id: 'meadowbrook', x: 1024, y: 1056 }).duzeltildi);   // dunyaYeni: 64x48 fikstur
ok('3.6 nokta spawn ayagi aynen', esitXY(spawnAyak({ x: 40, y: 64, gid: 0, props: {} }), 40, 64));
ok('3.7 karo-nesnesi spawn ayagi alt-orta eksi ayakPay',
  esitXY(spawnAyak({ x: 100, y: 200, width: 40, gid: 7, props: { ayakPay: 6 } }), 120, 194));
ok('3.8 harita disi EXTRA_SPAWNS uyarilip atlanir', uyarilar.some((u) => u.includes('harita disinda')) && !liste.some((s) => s.x > 8 * 16));

// tests/admin.test.mjs (yeni)
ok('konumlariSifirla: meadowbrook ve kapali sahnedekiler hedefe, ic mekandaki yerinde, kesif silinir',
  r.tasinan === 2 && konum(a).scene_id === 'meadowbrook' && konum(a).x === 512 && konum(ic).scene_id === 'indoor_smithy'
  && db.prepare("SELECT COUNT(*) n FROM map_explored WHERE scene_id='meadowbrook'").get().n === 0);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: Uygula** (Interfaces).
- [ ] **Step 4: Kos** - `node tests/giris.test.mjs`, `node tests/admin.test.mjs` PASS.
- [ ] **Step 5: Tam takim** - `npm test` -> hepsi gecti (eski haritada spawn noktalari nokta nesne; davranis ayni).
- [ ] **Step 6: Commit**

```bash
git add server/game/girisYeri.js server/net/session.js server/game/spawns.js tools/admin-islemler.js tools/admin.js tests/giris.test.mjs tests/admin.test.mjs tests/run.mjs
git commit -m "Giris emniyet agi, konumlari sifirla komutu, karo-nesnesi spawn ayak noktasi"
```

---

### Task 4: Testlerin ortak yol bulucusu

Yeni haritada carpisma iki katmanda ve spawnlar karo-nesnesi; sekiz cevrimici testin her biri kendi `gridOf`/`bfs` kopyasiyla tek `collision` katmanini ve nokta spawn'i okuyor. Once ortak, haritadan bagimsiz bir yol bulucu; eski haritada davranis ayni kalir.

**Files:**
- Create: `tests/_yol.mjs`
- Modify: `tests/bazaar.test.mjs`, `tests/biome.test.mjs`, `tests/character.test.mjs`, `tests/economy.test.mjs`, `tests/homestead.test.mjs`, `tests/indoor.test.mjs`, `tests/landlord.test.mjs`, `tests/sandbox.test.mjs` (yerel `gridOf`/`bfs`/`mark` kopyalari silinir)

**Interfaces:**
- Consumes: Task 3 `spawnAyak`; `readTilesetDefs`; `EXTRA_SPAWNS`.
- Produces (`tests/_yol.mjs`):
  - `izgara(sceneId) -> { w, h, solid(tx, ty): boolean, map }` - `scenes.json`'daki haritadan `new TiledMap(json, rel, { tilesetDefs })`; kati = harita disi || `map.collision` (butun carpisma katmanlarinin birlesimi) || spawn engeli. Spawn engeli: `spawnAyak(o)` ayagindaki, `resource_nodes`/`stations`/`mobs` tanimindaki `collision` kutusunun kapladigi kareler (bugunku `mark` kurali birebir); `EXTRA_SPAWNS[sceneId]`'den harita icindekiler de. Sahne basina onbellek.
  - `yolBul(sceneId, fx, fy, tx, ty) -> Array<[tx, ty]> | null` - bugunku `bfs` birebir (hedef doluysa 4 kareye kadar en yakin bos komsu; 4 komsulu BFS).

- [ ] **Step 1: Ortak dosyayi yaz ve sekiz testi ona cevir** - yalniz yol bulma kopyalari degisir; testlerin adimlari ve beklentileri aynen.
- [ ] **Step 2: Kos** - `npm test` -> hepsi gecti; cevrimici sekiz paketin `N/M` sayilari Task 3 sonundakiyle ayni.
- [ ] **Step 3: Commit**

```bash
git add tests/_yol.mjs tests/bazaar.test.mjs tests/biome.test.mjs tests/character.test.mjs tests/economy.test.mjs tests/homestead.test.mjs tests/indoor.test.mjs tests/landlord.test.mjs tests/sandbox.test.mjs
git commit -m "Cevrimici testler tek yol bulucuyu kullanir: butun carpisma katmanlari ve karo-nesnesi spawn"
```

---

### Task 5: Istemci - sallanan kaynak agaci, ayak payi, mekansal kirpma, soluk gece

Spec 7.3 (kaynak agaci ayni ruzgarla sallanir) ve 1. alt parcanin kalanlari (sus kirpmasi, hareketli hucre kirpmasi, soluk nesnenin gece maskesi). Cizimler Task 6'da gelir; burada destek (alanlar yoksa bugunku davranis).

**Files:**
- Modify: `shared/nesne.js` (yeni saf yardimcilar)
- Modify: `client/js/render/sprites.js` (`drawNode`, `nodeFrameSize`)
- Modify: `client/js/render/renderer.js` (`setTilemap`, `_collectVisible`, `_drawShadow`, `_drawEntity` NODE, `_spriteBoxOf`, `_drawLitFaces` soluk)
- Modify: `client/js/render/tilemap.js` `drawAnimated` (hucre kirpma)
- Test: `tests/nesne.test.mjs`

**Interfaces:**
- Consumes: Task 1 `fazOf`; mevcut `nesneKaresi`, `kutuGorunur`.
- Produces (shared/nesne.js):
  - `kaynakKaresi(def, state, e, tSec) -> int` - `state === 'empty'` ya da `!(def.kare > 1)` -> 0; yoksa `nesneKaresi({ kare: def.kare, sallan: def.sallan || '', kareMs: def.kareMs || 200, x: e.x, faz: fazOf(e.id), flipX: false }, tSec)`.
  - `kaynakKutusu(def, state, resimW, resimH) -> { w, h, pay }` - `w = resimW / (state !== 'empty' && def.kare > 1 ? def.kare : 1)`, `h = resimH`, `pay = Number(def.ayakPay) || 0` (bos hal de ayni pay: kutuk ayni ayak hizasinda cizilir).
  - `izgaraKur(nesneler, hucre = 256) -> Map<string, nesne[]>` - her nesne `cizimKutusu`'nun degdigi butun hucrelere girer; `izgaradanGorunur(izgara, cam, pad, hucre = 256) -> nesne[]` - kameraya (+pad) degen hucrelerin TEKILLESTIRILMIS nesneleri, ardindan `kutuGorunur` suzgeci.
- Davranis (istemci):
  - Kaynak verisinin yeni alanlari (`data/resource_nodes.json`, Task 6 doldurur): `kare` (serit kare sayisi, yalniz `sprite`), `sallan` (`'agac'|'ot'`), `ayakPay` (px: resmin alti ayak noktasinin bu kadar altinda), `shadowBlob: false` (kendi golgesini tasir).
  - `drawNode(ctx, def, state, x, y, kare = 0)`: `sprite` serit ise kaynak dikdortgeni `(kare * w, 0, w, h)`; `x, y` CIZIM ayagi.
  - `_collectVisible` NODE: `sira = sy` (gercek ayak), sonra `sy += pay` (cizim ayagi), `kare = kaynakKaresi(...)`. Boylece govdenin arkasindaki oyuncu agacin arkasinda kalir, govdenin onundeki golge alaninda duran onde cizilir (nesnelerin `derinlik` kuralinin aynisi).
  - `_spriteBoxOf(NODE)` = `kaynakKutusu`'nun `{w, h}`'si; `_drawLitFaces` kaynak x'i zaten `it.kare * kutu.w` kullaniyor - NODE icin `it.kare` dolu olsun.
  - `_drawShadow`: `Data.nodes[e.k]?.shadowBlob === false` ise leke yok.
  - `setTilemap`: `this._nesneIzgara = izgaraKur(...)` (yer ve dik ayri); `_collectVisible` ve yer gecisi butun listeyi degil `izgaradanGorunur(..., 8)`'i dolasir.
  - `drawAnimated`: gorunen parcanin icinde kamera disindaki canli hucreler atlanir (`(tx+1)*16 <= cam.x || tx*16 >= cam.x+cam.w` vb.).
  - Soluk nesnenin gece/yuz gecisi (`_drawLitFaces` ve karanlik maskesi) ayni `0.5` alfayla: oyuncu binanin arkasindayken gece bina yari saydam ve karanligi da yari saydam.

- [ ] **Step 1: Testi yaz** - `tests/nesne.test.mjs`:

```js
const mese = { kare: 3, sallan: 'agac', ayakPay: 6 };
ok('4.10 bos kaynak ve tek kareli kaynak 0. kare', kaynakKaresi(mese, 'empty', { x: 0, id: 1 }, 3) === 0
  && kaynakKaresi({}, 'full', { x: 0, id: 1 }, 3) === 0);
ok('4.11 kaynak ruzgari nesneyle ayni islev', [0, 0.7, 1.3, 2.9].every((t) =>
  kaynakKaresi(mese, 'full', { x: 200, id: 9 }, t) === nesneKaresi({ kare: 3, sallan: 'agac', x: 200, faz: fazOf(9) }, t)));
ok('4.12 serit kutusu kare genisliginde, pay iki halde ayni', esitJson(kaynakKutusu(mese, 'full', 120, 56), { w: 40, h: 56, pay: 6 })
  && kaynakKutusu(mese, 'empty', 32, 20).w === 32 && kaynakKutusu(mese, 'empty', 32, 20).pay === 6);
ok('4.13 izgara: buyuk nesne degdigi her hucrede, sonuc tekil', (() => {
  const g = izgaraKur([buyuk], 256); const v = izgaradanGorunur(g, { x: 0, y: 0, w: 1024, h: 768 }, 8);
  return g.size >= 2 && v.length === 1; })());
ok('4.14 izgara: kamera disindaki nesne donmez', !izgaradanGorunur(izgaraKur([uzak]), cam, 8).length);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: Saf yardimcilari ve istemci baglamalarini yaz.**
- [ ] **Step 4: Kos** - `node tests/nesne.test.mjs` PASS; `npm test` -> hepsi gecti (veri alanlari henuz yok: davranis degismez).
- [ ] **Step 5: Commit**

```bash
git add shared/nesne.js client/js/render/sprites.js client/js/render/renderer.js client/js/render/tilemap.js tests/nesne.test.mjs
git commit -m "Kaynak agaci serit kare ve ayak payiyla cizilir; susler izgarayla kirpilir; soluk gece maskesi"
```

---

### Task 6: Kaynak ve istasyon cizimleri

Spec 7.4: kasabada ve ic mekanlarda kullanilan butun dugum (dolu/bos) ve istasyon cizimleri, 4 yonlu pazar tezgahi, kiralik tabelasi - yeni tarzda, AYNI dosya adlariyla. Kapali ozelliklerin cizimleri (maden, balik yeri, isiltili mantar, araba duragi) dokunulmaz.

**Files:**
- Create: `tools/dunya/kaynak.js` (yeni piksel tarifleri), `tools/dunya/kaynakSeti.js` (tablo), `tools/dunya/sahiplik.js`
- Create: `tools/gen-meadow-kaynak.js`; Modify: `package.json` (`gen:kaynak`, `gen:kaynak:force`)
- Modify: `tools/gen-placeholder-assets.js` (`save`, `saveText` sahipli dosyayi `--force` ile de atlar)
- Modify: `data/resource_nodes.json` (agaclar: `kare`, `sallan`, `ayakPay`, `shadowBlob`; gerekirse `collision`/`shadow`), `data/stations.json` (gerekirse `collision`)
- Write (uretilen): `assets/sprites/resources/<asagidaki dosyalar>.png` + `.yuzey.png`
- Create: `tests/kaynak-seti.test.mjs`; Modify: `tests/run.mjs` (`['kaynak-seti', 'kaynak ve istasyon cizimleri - dosyalar, serit kareleri, maskeler, sahiplik']`)

**Interfaces:**
- Consumes: `tools/dunya/nesne.js` cizimleri (`agac`, `cam`, `hus`, `kutuk`, `cali`, `kuyu`, `tabela`, `fici`, `odun`), `firca.js`, `maske.js` (`otoMaske`, `renkKumesi`), Task 5 alan anlamlari.
- Produces:
  - `KAYNAKLAR: Array<{ dosya: string, ciz: () => Tuval, kare: number, maske: 'agac'|'bina'|'fener'|null, maskeAyar? }>` (kaynakSeti.js), `dosya` `assets/sprites/` altina gore (`'resources/tree_oak.png'`). Liste:
    - `tree_oak` (`agac('mese')`, 3 kare) + `tree_oak_stump`; `tree_pine` (`cam`, 3) + `_stump`; `tree_birch` (`hus`, 3) + `_stump` - kutuklar 1 kare, ayni ayak hizasi.
    - `bush_berry` (`cali(true)`) / `bush_berry_empty` (`cali(false)`); `plant_fiber` / `_empty` (lif otu tutami / kesik saplar); `herb_patch` / `_empty` (minik cicekli sifali ot / saplar); `hive` / `hive_empty` (kutuk-kovan, bos hali petek gorunmez).
    - Istasyonlar ve `_ruined` halleri: `workbench`, `forge`, `campfire`, `loom`, `anvil`, `cauldron`, `signpost` (`tabela` tabanli); `well` (`kuyu`).
    - `stall_down`, `stall_up`, `stall_left`, `stall_right` (pazar tezgahi: tente + tezgah, 4 yon); `rent_sign` (kiralik tabelasi).
  - `SAHIPLENILEN: string[]` - yukaridaki butun `.png` ve `.yuzey.png` yollari (`assets/sprites/...`). `sahipliMi(rel) -> boolean` (sahiplik.js, `\` -> `/` normalize).
  - `gen-meadow-kaynak.js`: PNG + `otoMaske` yuzeyi; `--force` olmadan var olani atlar ("atlandi"); bu gorevde ACIKCA `npm run gen:kaynak:force` ile calistirilir (eski cizimler git gecmisinde).
  - `resource_nodes.json` agaclar: `"kare": 3, "sallan": "agac", "ayakPay": <AGAC_DERINLIK: mese 6, cam 4, hus 4>, "shadowBlob": false`. `collision` `{w: 10, h: 8}` korunur; yeni govde 8 px'ten darsa `shadow` cizimi govdeye gore guncellenir.
  - Olcu kurali: istasyonlarin cizim tabani `stations.json` `collision` kutusuyla ortusur (kutu cizimden genis ya da dar kalmaz; gerekirse `collision` guncellenir, tasma 2 px'i gecmez).

- [ ] **Step 1: Testi yaz** - `tests/kaynak-seti.test.mjs`:

```js
ok('6.1 tablodaki her dosya diskte, maske ayni olcude', KAYNAKLAR.every((k) => var_(k.dosya)
  && (!k.maske || esitOlcu(k.dosya, k.dosya.replace('.png', '.yuzey.png')))));
ok('6.2 serit genisligi kare sayisina bolunur, kutuklar tek kare', KAYNAKLAR.every((k) => png(k.dosya).w % k.kare === 0)
  && ['tree_oak_stump', 'tree_pine_stump', 'tree_birch_stump'].every((a) => tablo(a).kare === 1));
ok('6.3 veri: agac alanlari gecerli', ['tree_oak', 'tree_pine', 'tree_birch'].every((id) => {
  const n = NODE[id]; return n.kare === 3 && n.sallan === 'agac' && Number.isInteger(n.ayakPay)
    && n.ayakPay >= 0 && n.ayakPay < png(`resources/${id}.png`).h && n.shadowBlob === false; }));
ok('6.4 veri ile tablo uyumlu: kare sayisi = serit', Object.values(NODE).filter((n) => n.kare > 1)
  .every((n) => png(n.sprite).w / n.kare === Math.floor(png(n.sprite).w / n.kare)));
ok('6.5 kapali ozellik cizimleri dokunulmadi', !KAYNAKLAR.some((k) => /ore_|fish_spot|glowcap|coach/.test(k.dosya)));
ok('6.6 sahiplik: yeni cizim sahipli, eskisi degil', sahipliMi('assets/sprites/resources/tree_oak.png')
  && sahipliMi('assets\\sprites\\resources\\stall_up.yuzey.png') && !sahipliMi('assets/sprites/resources/ore_stone.png'));
ok('6.7 yer tutucu uretec sahipli dosyayi --force ile de atlar', kaynak('tools/gen-placeholder-assets.js').includes('sahipliMi('));
ok('6.8 istasyon tabani carpisma kutusuyla ortusur (en cok 2 px tasma)', istasyonTasmalari().length === 0, istasyonTasmalari().join(' | '));
ok('6.9 --force olmadan yazmaz', calistir('node tools/gen-meadow-kaynak.js').includes('atlandi') && mtimeAyni);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: Cizimleri, tabloyu, ureteci, sahiplik kontrolunu ve veri alanlarini yaz.** Tarz 1. alt parcanin nesneleriyle ayni palet/dithering; agaclar suslerdeki agaclarin aynisi (kasaba susu ile orman kaynagi yan yana ayni gorunur).
- [ ] **Step 4: Uret ve kos** - `npm run gen:kaynak:force`, sonra `node tests/kaynak-seti.test.mjs` PASS; `node tests/surface.test.mjs`, `node tests/sprite-format.test.mjs`, `node tests/content.test.mjs` PASS.
- [ ] **Step 5: Goz** - butun yeni cizimleri scratchpad'de 4x bir kolaja dok (agaclarin 3 karesi yan yana, kutuklar, istasyonlar, tezgahin 4 yonu), Read ile bak: palet tutarli, kutuk ile agac ayni ayak hizasinda, tezgahin yonleri dogru.
- [ ] **Step 6: Tarayici** - deneme sunucusu (8096, eski harita). Sunucu KAPALIYKEN `node:sqlite` ile (scratchpad'de tek seferlik betik) `data/db/dunya-deneme.sqlite`'ta karakteri bir kaynak agacinin yanina yaz (`UPDATE characters SET scene_id='meadowbrook', x=?, y=? WHERE name=?`; agac koordinati haritanin `spawns` katmanindan), sunucuyu baslat; iki anda iki goruntu: kare degisiyor, govdenin arkasinda duran oyuncu agacin arkasinda, golgesinde duran onunde; agac kesilince kutuk ayni yerde. `read_console_messages` hatasiz.
- [ ] **Step 7: Tam takim** - `npm test` -> hepsi gecti.
- [ ] **Step 8: Commit**

```bash
git add tools/dunya/kaynak.js tools/dunya/kaynakSeti.js tools/dunya/sahiplik.js tools/gen-meadow-kaynak.js tools/gen-placeholder-assets.js package.json data/resource_nodes.json data/stations.json assets/sprites/resources tests/kaynak-seti.test.mjs tests/run.mjs
git commit -m "Kaynak, istasyon, pazar tezgahi ve kiralik tabelasi yeni tarzda; yer tutucu uretec ezemez"
```

---

### Task 7: Binalar ve yeni susler

**Files:**
- Create: `tools/dunya/bina.js`
- Modify: `tools/dunya/nesneSeti.js` (TABLO'ya 10 bina + `bariyer` + `cit_dik`; `ozellikler`; `MASKE_AYAR`; `OZELLIK_TIPI`)
- Write (uretilen): `assets/sprites/dunya/bina_*.png` (+ `.yuzey.png`), `bariyer.png`, `cit_dik.png`, `assets/tilesets/meadow_nesne.tsj`
- Test: `tests/meadow-nesne.test.mjs`

**Interfaces:**
- Consumes: `nesne.js` `kulube()` (tarz ve palet kaynagi: cati, ahsap, tas, pencere, kapi, baca), `maske.js`.
- Produces:
  - `bina(tarif) -> { tuval, kapiX, kapiY, baca: [x, y] | null, taban: 'dx,dy,w,h' }` (bina.js). `tarif`: `{ gen, yuk, duvar: 'ahsap'|'tas'|'siva', cati: <palet adi>, kat: 1|2, kapi: { x, gen }, pencereler: [[x, y], ...], ekler: string[] }`; `kapiX/kapiY` resmin sol-ustune gore kapi esiginin alt-ortasi; `taban` ayak noktasina gore duvar ayak izi (kulubede `'-34,-34,68,27'`).
  - 10 karo (ad -> `bina` ozelligi = kapi zonunun `building`'i; olcu onerisi px):
    | ad | bina | olcu | karakter |
    |---|---|---|---|
    | `bina_kale` | `town_hall` | 176x144 | iki kule, bayrak, tas, genis kapi |
    | `bina_han` | `lodge` | 128x112 | iki kat, asili tabela, balkon |
    | `bina_demirci` | `smithy` | 112x96 | ors tabelasi, baca, acik ocak isigi |
    | `bina_bakkal` | `general_shop` | 104x92 | cizgili tente, vitrin |
    | `bina_asevi` | `kitchen` | 104x96 | baca, kapi yaninda ficilar |
    | `bina_tohumcu` | `seed_shop` | 96x88 | cicek saksilari, tohum cuvallari |
    | `bina_kasap` | `butcher` | 96x88 | kirmizi-beyaz tente, asili tabela |
    | `bina_bati_dukkan` | `rent_west` | 88x88 | sade dukkan, bos tabela tahtasi |
    | `bina_dogu_dukkan` | `rent_east` | 88x88 | sade dukkan, farkli cati rengi |
    | `bina_guney_atolye` | `rent_south` | 112x88 | genis atolye kapisi, odun yigini |
  - Bina karosu ozellikleri: `kare 1`, `derinlik` (duvar tabani; kulube 8 gibi), `soluk true`, `yuzey true` (cati TOP, pencere/fener cami EMIT), `taban`, `engel 'duvar'`, `kapiX`, `kapiY`, `bina`, ve bacasi olanlarda `bacaX`, `bacaY` (3. alt parcanin dumani). `OZELLIK_TIPI`'ne `kapiX, kapiY, bacaX, bacaY: 'int'`.
  - `bariyer`: "Yol kapalı" isareti - capraz tahta engel + kirmizi-beyaz serit, yazisiz; `engel 'alcak'`, KATI tablosundan taban. `cit_dik`: dikey cit parcasi (agil ve bahce kenarlari), `engel 'alcak'`.
  - Uretim: `npm run gen:nesne:force` (kimlikler `kimlikleriKoru` ile korunur, eski 43 karo ayni id).

- [ ] **Step 1: Testi yaz** - `tests/meadow-nesne.test.mjs` (yeni):

```js
const binalar = tiles.filter((t) => t.type.startsWith('bina_'));
ok('3.16 on bina karosu, bina ozellikleri benzersiz', binalar.length === 10
  && new Set(binalar.map((t) => p(t).bina)).size === 10
  && ['town_hall', 'smithy', 'general_shop', 'kitchen', 'lodge', 'seed_shop', 'butcher', 'rent_west', 'rent_east', 'rent_south']
    .every((b) => binalar.some((t) => p(t).bina === b)));
ok('3.17 kapi esigi resmin alt yarisinda ve taban genisliginin icinde', binalar.every((t) => {
  const b = parseTaban(p(t).taban), kx = p(t).kapiX - t.width / 2;
  return p(t).kapiY > t.height / 2 && p(t).kapiY <= t.height && kx >= b.dx && kx <= b.dx + b.w; }));
ok('3.18 taban resmin icinde, engel duvar, soluk', binalar.every((t) => tabanResimde(t) && p(t).engel === 'duvar' && p(t).soluk));
ok('3.19 her binanin maskesinde cati (TOP) ve pencere (EMIT) var', binalar.every((t) => maskeSay(t, 'TOP') > 0 && maskeSay(t, 'EMIT') > 0));
ok('3.20 eski 43 karonun kimligi degismedi', ESKI_KIMLIK.every(([ad, id]) => tiles.find((t) => t.type === ad)?.id === id));
ok('3.21 bariyer ve cit_dik alcak engelli', ['bariyer', 'cit_dik'].every((a) => p(tile(a)).engel === 'alcak' && parseTaban(p(tile(a)).taban)));
// ESKI_KIMLIK: bu adimda mevcut meadow_nesne.tsj'den [type, id] olarak sabit yazilir
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `bina.js` ve tabloyu yaz.** Her bina kendi karakterini tasir (tablo); cati/duvar/pencere tarifleri `kulube()`'den; ayni palet ailesi, dithering, 1 px INK kontur.
- [ ] **Step 4: Uret ve kos** - `npm run gen:nesne:force`, `node tests/meadow-nesne.test.mjs` PASS; `node tests/nesne.test.mjs`, `node tests/dunya-harita.test.mjs` PASS (gosterim haritasi ayni gid'lerle acilir).
- [ ] **Step 5: Goz** - on binayi ve maskelerini scratchpad'de 3x bir kolaja dok, Read ile bak: kapi esiklerinin uzerine kirmizi 1 px isaret koy (kolajda, dosyada degil) - kapi cizimiyle ortusuyor mu; binalar birbirinden ayirt ediliyor mu.
- [ ] **Step 6: Commit**

```bash
git add tools/dunya/bina.js tools/dunya/nesneSeti.js assets/sprites/dunya assets/tilesets/meadow_nesne.tsj tests/meadow-nesne.test.mjs
git commit -m "On bina ve yol kapali bariyeri: tek parca cizim, kapi esigi ve baca ozellikleri"
```

---

### Task 8: Yeni Meadowbrook

**Files:**
- Create: `tools/dunya/meadowbrookTarif.js` (yerlesim tarifi), `tools/dunya/spawnSeti.js`, `tools/dunya/emniyet.js`, `tools/dunya/koruma.js`
- Create: `tools/gen-meadowbrook.js`, `tools/gen-meadow-spawn.js`; Modify: `package.json` (`gen:meadowbrook`, `gen:meadowbrook:force`, `gen:spawn`, `gen:spawn:force`)
- Modify: `tools/dunya/harita.js` (`zeminKatmanlari` olcuyu kose haritasindan alir; `GEN/YUK` yalniz gosterim haritasinin)
- Write (uretilen): `assets/maps/meadowbrook.tmj`, `assets/tilesets/meadow_spawn.tsj`
- Modify: `server/game/spawns.js` (`EXTRA_SPAWNS.meadowbrook = []`, isaretli blok ve aciklama kalir)
- Modify: `data/scenes.json` (`dunya_deneme` girdisi cikar); `tools/gen-dunya-deneme.js` baslik yorumu ("artik sahne degil, test fiksturu")
- Modify (koruma): `tools/gen-map.js`, `tools/gen-biomes.js`, `tools/gen-indoor-scenes.js`, `tools/gen-plots.js`, `tools/gen-market.js`, `tools/gen-rentals.js`, `tools/gen-lights.js`
- Modify: `tests/_kapali.mjs` (ulasilamazlik denetimleri)
- Modify: yeni haritada kirilan cevrimici testler (beklenen: `economy`, `indoor`, `character`, `bazaar`, `landlord`, `chat`, `map`) - testin NIYETI degismez
- Modify: `docs/CONTENT.md` (yeni bolum 42)
- Create: `tests/meadowbrook.test.mjs`; Modify: `tests/run.mjs` (`['meadowbrook', 'yeni Meadowbrook - kapilar, carpisma, spawnlar, kapali gecit yok, uretec korumalari']`)

**Interfaces:**
- Consumes: Task 1 `carpismaOto`; Task 2 `kapaliSahneler`/`kapaliOzellikler`; Task 3 `spawnAyak`; Task 4 `izgara`/`yolBul`; Task 6 kaynak cizimleri; Task 7 bina karolari (`bina`, `kapiX`, `kapiY`).
- Produces:
  - `assets/maps/meadowbrook.tmj` 64x48; ozellikler `sceneId: meadowbrook`, `displayName: Meadowbrook`, `ambient: meadow`, `uretec: meadow-v2`. Setler: `meadow_zemin`, `meadow_nesne`, `meadow_engel`, `meadow_spawn`. Katmanlar (alttan uste, spec 10): `cim`, `acik_cim`, `yol`, `kum`, `su`, `derin` (karo), `nesneler`, `spawns` (karo-nesnesi), `canli` (bos; 3. alt parca doldurur), `zones`, `stalls`, `buildings`, `lights` (bos; fenerler nesneden isik), `collision_elle` (bos), `collision_oto`.
  - Yerlesim (tarif; karo koordinati, ayak = alt-orta; uretec tarifinden kesin sayilari kurar, testler disinda kalan her sey ayarlanabilir):
    | Oge | Yer |
    |---|---|
    | Orman kusagi (kaynak agaclari, cali, lif, sifali ot, 2 kovan) | y 0-6, x 0-50 |
    | Kale | ayak (30, 15) |
    | Meydan (yol tasi) | x 23-37, y 17-28; kuyu `station_well` (30, 21); `player_start` (30, 23); tabela `station_signpost` (33, 23); `station_workbench` (24, 23) |
    | Tezgahlar | `pazar_01` (26, 20) down, `pazar_02` (34, 20) down, `pazar_03` (26, 26) up, `pazar_04` (34, 26) up |
    | Bati sirasi | Tohumcu (9, 14), Bakkal (9, 22), Bati Dukkani (9, 30) |
    | Dogu sirasi | Han (46, 14), Demirci (46, 22), Asevi (46, 30) |
    | Guney sirasi | Kasap (16, 39), Guney Atolyesi (30, 39), Dogu Dukkani (44, 39) |
    | Dere + gol | dere kuzey kenarindan x~56'da iner; gol merkezi (56, 27), kose yaricapi rx 6, ry 4; dogu yolu dereyi (55, 19) civarinda koprüyle gecer |
    | Agil (domuz 3, koyun 5) | x 50-61, y 36-44; `cit`/`cit_dik` cevre, 2 karelik kapi boslugu |
    | Guney cayiri (balcik 5, karga 3, 1 kovan) | y 42-47, x 2-40 |
    | Bahceler | meydanin guneybatisi ve bina onleri: cicek, saksi, cit |
    | Kapali yollar | bati (0, 23), kuzey (40, 0), guney (37, 47), dogu (63, 19): yol kenara gider, `bariyer` + `devrik` |
  - Kaynak sayilari: `tree_oak` 14, `tree_birch` 8, `tree_pine` 8, `bush_berry` 6, `plant_fiber` 8, `herb_patch` 6, `hive_wild` 3.
  - Kapilar: her bina icin `door_<bina>` nokta zon = `(o.x + kapiX, o.y - h + kapiY)` (o = bina karo-nesnesi), ozellikler bugunku haritadaki gibi (`kind: door`, `building`, `to: indoor_<...>`, `toEntry: from_outside`, `mode: use`, `label`); donus `from_indoor_<sahne>` = kapi + (0, 24), `facing: down`. Kiralik: `kiralik_bati/dogu/guney` nokta = kapi + (-16, 16), ozellikler aynen (`indoor`, `tier`, `plot`, `label`). Ayrica `town_safe_zone` (kind `safe`, meydan + binalar).
  - Susler (`nesneler`): sus agaclari (kasaba ici), cicek/ot/uzun ot, kaya/cakil, cit, fener (yol boyu ~10, `isik`), bank, fici, odun, saksi, camasir, posta, saz/nilufer (gol), basamak, kopru; deterministik `hash` dagilimi; hicbiri yolu, kapiyi ya da spawn'i tikamaz (testler).
  - `meadow_spawn.tsj` (resim koleksiyonu, tileset ozelligi `yuzey: false`): Meadowbrook'ta kullanilan her spawn turu icin bir karo: `image` = verideki sprite (`../sprites/resources/tree_oak.png`, `../sprites/mobs/pig.png`...), alt dikdortgen ilk kare (dugum: `w = genislik / kare`; canavar: `genislik/4 x yukseklik/4`), ozellikler `kind` (string) ve dugumlerde `ayakPay` (int, veriyle ayni). `kimlikleriKoru` ile kalici id. (5. alt parca canavar cizimini degistirince `gen:spawn:force` yeniden kosar.)
  - `tools/dunya/emniyet.js` (test ve kullanici icin Turkce hata listeleri, bos = temiz):
    - `kapiHatalari(map) -> string[]` - her `door_*` zon, `bina` ozelligi zonun `building`'i olan nesnenin kapi esigine 8 px'ten uzaksa: `door_smithy: binanın kapısından 23 px uzakta (Tiled'da kapı noktasını binanın kapısına taşı)`; binasi yoksa `door_smithy: "smithy" binası haritada yok`.
    - `tabanHatalari(map) -> string[]` - tabanli kati nesnenin taban hucresi carpismasizsa: `nesne 41 (bina_han): (12,9) karesinde çarpışma yok - npm run harita:carpisma:force`.
    - `kapaliGecitHatalari(map, kapaliSahneler) -> string[]` - `to`'su kapali sahne olan gecit: `gate_x: kapalı sahneye ("homestead") geçit var`.
  - `tools/dunya/koruma.js`: `yeniUretecHaritasi(json) -> boolean` (`uretec === 'meadow-v2'`); `devredildiMi(json) -> boolean` (harita ozelligi `devredildi === true`; yeni ureticiler kullanir); `eskiUreticiDur(rel, json)` -> yeni haritaysa `<rel>: bu harita yeni üreteçle yapıldı (uretec: meadow-v2) - eski üreteç yazmıyor. Değişiklik için Tiled'ı ya da npm run gen:meadowbrook kullan.` ve `process.exit(1)`. Yedi eski uretec, hedef haritayi yazmadan once cagirir.
  - `gen-meadowbrook.js [--force] [--hedef <yol>]`: hedef var ve `--force` yoksa "atlandi"; hedefte `devredildi: true` varsa `--force` ile de reddeder (cikis 1, dosya degismez). `--hedef` yalniz testler icin (varsayilan `assets/maps/meadowbrook.tmj`).
  - `tests/_kapali.mjs` `kapaliDogrula`'ya: (4) hicbir acik sahne haritasinda kapali sahneye gecit yok (`kapaliGecitHatalari`), (5) acik sahnelerin harita spawnlarinda ve `EXTRA_SPAWNS`'inda `kapaliOzellikler` turu yok.
  - `docs/CONTENT.md` "## 42. Meadowbrook'u Tiled'da duzenlemek": katmanlar ve sirasi, arazi fircalari (katman basina tek renk Wang), nesne koyma (karo-nesnesi, ayak = alt-orta, `derinlik`, `soluk`), spawn koyma (karo-nesnesi, `kind`, ayakPay), `taban` (ayak noktasina gore PIKSEL `"dx,dy,w,h"`) ve `npm run harita:carpisma`, kapilar (`kapiX/kapiY`, `door_*`/`from_indoor_*`), kapali sahneler ve yeniden acma (bayragi sil + gecidi geri koy), `devredildi`, `npm test`'in Turkce harita uyarilari.

- [ ] **Step 1: Testi yaz** - `tests/meadowbrook.test.mjs` (`TiledMap` + `readTilesetDefs` ile gercek dosyadan; `tests/_yol.mjs`). `BEKLENEN_KAPILAR`, `BEKLENEN_TEZGAH`, `BEKLENEN_KIRALIK` sabitleri bu adimda, uretimden ONCE bugunku `meadowbrook.tmj`'den yazilir:

```js
ok('8.1 olcu ve ozellikler', m.width === 64 && m.height === 48 && m.properties.uretec === 'meadow-v2'
  && m.properties.sceneId === 'meadowbrook');
ok('8.2 katman sirasi', tmj.layers.map((l) => l.name).join() ===
  'cim,acik_cim,yol,kum,su,derin,nesneler,spawns,canli,zones,stalls,buildings,lights,collision_elle,collision_oto');
ok('8.3 kapilar bina kapisinda', kapiHatalari(m).length === 0, kapiHatalari(m).join(' | '));
ok('8.4 tasinan bina Turkce yakalanir', (() => {          // REVIEW FOCUS 2
  const j = kopya(tmj); nesneAdli(j, 'bina_demirci').x += 64;
  const h = kapiHatalari(haritaOf(j)); return h.length === 1 && /^door_smithy: binanın kapısından \d+ px uzakta/.test(h[0]); })());
ok('8.5 on kapi ve on donus girisi, ozellikler aynen', esitJson(kapiOzetleri(m), BEKLENEN_KAPILAR)
  && ICLER.every((id) => !!m.findEntry(`from_${id}`)));
// BEKLENEN_KAPILAR: bugunku meadowbrook.tmj'den (bu gorevin basinda, uretimden ONCE) {name, building, to, toEntry, mode, label} olarak sabit yazilir
ok('8.6 tezgahlar ve kiralik binalar aynen', esitJson(tezgahlar(m), BEKLENEN_TEZGAH) && esitJson(kiraliklar(m), BEKLENEN_KIRALIK));
ok('8.7 kati nesnelerin tabaninda carpisma var', tabanHatalari(m).length === 0, tabanHatalari(m).join(' | '));
ok('8.8 baslangic yurunur, kuyuya en cok 48 px', !izgara('meadowbrook').solid(...kare(bas)) && uzaklik(bas, kuyu) <= 48);
ok('8.9 baslangictan her kapiya, girise, tezgaha, kiralik tabelasina ve spawn komsusuna yol var',
  hedefler.every((h) => yolBul('meadowbrook', ...kare(bas), ...kare(h)) !== null), ulasilmayanlar.join(', '));
ok('8.10 spawn turleri tam, hepsi karo-nesnesi, kapali ozellik yok', GEREKEN.every((k) => turler.has(k))
  && m.spawns.every((o) => o.gid) && ![...turler].some((k) => content.kapaliOzellikler.has(k)));
ok('8.11 kapali sahneye ve yuruyerek gecit yok', kapaliGecitHatalari(m, content.kapaliSahneler).length === 0 && !m.walkPortals.length);
ok('8.12 EXTRA_SPAWNS.meadowbrook bos, dunya_deneme sahne degil', EXTRA_SPAWNS.meadowbrook.length === 0
  && !oku('data/scenes.json').scenes.some((s) => s.id === 'dunya_deneme'));
ok('8.13 spawn karosunun ayakPay ve dikdortgeni veriyle ayni', spawnTiles.every((t) => {   // REVIEW FOCUS 3
  const n = NODE[p(t).kind]; return !n || ((p(t).ayakPay ?? 0) === (n.ayakPay ?? 0) && t.width === png(n.sprite).w / (n.kare || 1)); }));
ok('8.14 dort yol sonunda bariyer, kenara en cok 2 karo', bariyerler.length === 4 && bariyerler.every(kenaraYakin));
ok('8.15 --force olmadan yazmaz', calistir('node tools/gen-meadowbrook.js').includes('atlandi') && mtimeAyni);
ok('8.16 devredildi haritayi --force ile de yazmaz', (() => {
  const g = geciciKopya({ devredildi: true });            // os.tmpdir() altinda
  const r = calistir(`node tools/gen-meadowbrook.js --force --hedef "${g}"`, true);
  return r.kod === 1 && r.cikti.includes('devredildi') && sha(g) === shaOnce; })());
ok('8.17 eski ureticiler korunuyor', yeniUretecHaritasi(tmj) && !yeniUretecHaritasi(oku('assets/maps/homestead.tmj'))
  && ESKI_URETICILER.every((f) => kaynak(f).includes('eskiUreticiDur(')));
```

- [ ] **Step 2: Kos -> FAIL** (8.1: eski harita 128x128).
- [ ] **Step 3: `harita.js` genellemesi, `emniyet.js`, `koruma.js`, spawn seti ve ureteci, tarif ve harita ureteci; eski ureticilere koruma; `EXTRA_SPAWNS.meadowbrook` bosalt; `scenes.json`'dan `dunya_deneme` cikar.**
- [ ] **Step 4: Uret ve kos** - `npm run gen:spawn`, `npm run gen:meadowbrook:force`, `node tests/meadowbrook.test.mjs` PASS; `npm run harita:carpisma` -> "0 kare degisecek"; `node tests/kapali.test.mjs`, `node tests/map.test.mjs`, `node tests/content.test.mjs` PASS.
- [ ] **Step 5: `_kapali.mjs` denetimlerini ekle; tam takim** - `npm test`; kirilan cevrimici testleri yeni haritaya uyarla (yol bulucu Task 4'ten; sabit koordinat yerine haritadan/entity listesinden ara) -> hepsi gecti.
- [ ] **Step 6: Onizleme** - `npm run map:preview` -> `meadowbrook.png`; Read ile bak: yollar her kapiya varıyor, gol + dere + kopru, orman kusagi, agil, eflatun (renksiz karo) yok.
- [ ] **Step 7: CONTENT.md bolum 42'yi yaz.**
- [ ] **Step 8: Commit**

```bash
git add tools/dunya/meadowbrookTarif.js tools/dunya/spawnSeti.js tools/dunya/emniyet.js tools/dunya/koruma.js tools/dunya/harita.js tools/gen-meadowbrook.js tools/gen-meadow-spawn.js tools/gen-dunya-deneme.js tools/gen-map.js tools/gen-biomes.js tools/gen-indoor-scenes.js tools/gen-plots.js tools/gen-market.js tools/gen-rentals.js tools/gen-lights.js package.json assets/maps/meadowbrook.tmj assets/tilesets/meadow_spawn.tsj server/game/spawns.js data/scenes.json docs/CONTENT.md tests
git commit -m "Yeni Meadowbrook 64x48: tek parca binalar, resimli spawnlar, kapali yollar; harita emniyet testleri"
```

---

### Task 9: Ic mekan zemin seti ve esyalar

**Files:**
- Create: `tools/dunya/icDuzen.js`, `tools/dunya/icMekan.js` (zemin/duvar ve esya piksel tarifleri), `tools/gen-ic-zemin.js`; Modify: `package.json` (`gen:ic-zemin`, `gen:ic-zemin:force`)
- Write (uretilen): `assets/tilesets/ic_zemin.png`, `assets/tilesets/ic_zemin.tsj`
- Modify: `tools/dunya/nesneSeti.js` (esyalar); Write: `assets/sprites/dunya/ic_*.png`, `assets/tilesets/meadow_nesne.tsj`
- Modify: `shared/tiles.js` `TILE_COLORS` (yeni adlar)
- Create: `tests/ic-zemin.test.mjs`; Modify: `tests/run.mjs` (`['ic-zemin', 'ic mekan zemin seti - zemin, duvar yuzu ve kenarlari']`), `tests/meadow-nesne.test.mjs`

**Interfaces:**
- Produces:
  - `ic_zemin` (16 sutun, tileset ozelligi `yuzey: false`), `icDuzen.js`'te sabitler:
    - satir 0: sutun 0-3 `ahsap` zemin cesitleri, 4-7 `tas` zemin cesitleri (Tiled `probability` cim gibi);
    - satir 1: sutun 0-3 `duvar_ahsap` duvar yuzu, 4-7 `duvar_tas` duvar yuzu (arka duvar, ust kenar bandi resmin icinde);
    - satir 2: `duvar_kenar` - sutun 0 sol, 1 sag, 2 alt, 3 sol-alt kose, 4 sag-alt kose, 5 sol-ust kose, 6 sag-ust kose.
    - Fonksiyonlar: `icZeminId(tur: 'ahsap'|'tas', cesit) -> id`, `icDuvarId(tur, cesit) -> id`, `icKenarId(yon: 'sol'|'sag'|'alt'|'solAlt'|'sagAlt'|'solUst'|'sagUst') -> id`.
  - `TILE_COLORS`: `ahsap`, `tas`, `duvar_ahsap`, `duvar_tas`, `duvar_kenar` (panel/onizleme rengi).
  - Esya karolari (meadow_nesne, `ic_` onekli): `ic_tezgah`, `ic_raf` (duvara asili), `ic_ocak` (duvar ocagi), `ic_yatak`, `ic_masa`, `ic_sandalye`, `ic_kitaplik` (duvar onu), `ic_pencere` (duvara asili, EMIT maske), `ic_cuval`, `ic_hali_k`, `ic_hali_b`, `ic_paspas`. Duvara asililar (`ic_raf`, `ic_pencere`) ve yer ortuleri (`ic_hali_*`, `ic_paspas`, `yer: true`) tabansiz; digerleri `taban` + `engel 'alcak'`. Ic mekanlarda dis susler de kullanilir (`fici`, `odun`, `saksi_k`).

- [ ] **Step 1: Testleri yaz**

```js
// tests/ic-zemin.test.mjs
ok('9.1 karo tipleri duzene uygun', tipi(icZeminId('ahsap', 0)) === 'ahsap' && tipi(icZeminId('tas', 3)) === 'tas'
  && tipi(icDuvarId('tas', 1)) === 'duvar_tas' && tipi(icKenarId('sagUst')) === 'duvar_kenar');
ok('9.2 zemin ve duvar yuzu karolari tam dolu', [...ZEMINLER, ...DUVARLAR].every(tamDolu));
ok('9.3 kenar karolarinda saydam kisim var (alttaki zemin gorunur)', KENARLAR.every((id) => saydamVar(id) && opakVar(id)));
ok('9.4 her yeni ad panel rengine sahip', ['ahsap', 'tas', 'duvar_ahsap', 'duvar_tas', 'duvar_kenar'].every((a) => TILE_COLORS[a]));
ok('9.5 tileset yuzey=false', tsjOzellik('yuzey') === false);
// tests/meadow-nesne.test.mjs
ok('3.22 ic esyalar var; asili ve yer ortuleri tabansiz, digerleri alcak', IC.every((a) => tile(a))
  && ['ic_raf', 'ic_pencere', 'ic_hali_k', 'ic_hali_b', 'ic_paspas'].every((a) => !p(tile(a)).taban)
  && IC.filter((a) => p(tile(a)).taban).every((a) => p(tile(a)).engel === 'alcak'));
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: Duzen, cizimler, uretec, tablo girdileri, renkler.**
- [ ] **Step 4: Uret ve kos** - `npm run gen:ic-zemin`, `npm run gen:nesne:force`; `node tests/ic-zemin.test.mjs`, `node tests/meadow-nesne.test.mjs`, `node tests/map.test.mjs` PASS.
- [ ] **Step 5: Goz** - `ic_zemin.png` 4x ve esyalar 3x kolaj; bir ornek oda (10x7) kolajda elle dizilip (scratchpad betigi, dosyaya yazmadan) Read ile bakilir: duvar yuzu + kenarlar + zemin + esyalar birbirine oturuyor.
- [ ] **Step 6: Commit**

```bash
git add tools/dunya/icDuzen.js tools/dunya/icMekan.js tools/gen-ic-zemin.js tools/dunya/nesneSeti.js package.json assets/tilesets/ic_zemin.png assets/tilesets/ic_zemin.tsj assets/sprites/dunya assets/tilesets/meadow_nesne.tsj shared/tiles.js tests/ic-zemin.test.mjs tests/meadow-nesne.test.mjs tests/run.mjs
git commit -m "Ic mekan zemin seti (ahsap, tas, duvar yuzu, kenarlar) ve esyalar"
```

---

### Task 10: Ic mekan ureteci - 10 ic mekan yeni tarzda

**Files:**
- Create: `tests/fixtures/ic-mekan-oncesi.json` (uretimden ONCE, bugunku dosyalardan)
- Create: `tools/dunya/icMekanTarif.js`, `tools/gen-ic-mekan.js`; Modify: `package.json` (`gen:ic-mekan`, `gen:ic-mekan:force`)
- Write (uretilen): `assets/maps/indoor_*.tmj` (10)
- Create: `tests/ic-mekan.test.mjs`; Modify: `tests/run.mjs` (`['ic-mekan', 'ic mekanlar - korunan zon/spawn/parsel, carpisma, parselde esya yok, ulasilabilirlik']`)

**Interfaces:**
- Consumes: Task 1 `carpismaOto` (su katmansiz); Task 8 `koruma.js` (`devredildi`/`meadow-v2`), `emniyet.js tabanHatalari`; Task 9 `icDuzen` id'leri ve `ic_*` karolari; Task 4 `izgara`/`yolBul`.
- Produces:
  - Fikstur: her ic mekan icin `{ width, height, properties: {sceneId, displayName, ambient}, backgroundcolor, zones: [{id, name, type, x, y, width, height, point, properties}], spawns: [...ayni alanlar], plots: [...ayni alanlar] }` - dosyadaki nesneler oldugu gibi (siralama id'ye gore).
  - `gen-ic-mekan.js [--force] [--hedef <klasor>]`: `indoor_*.tmj`'yi OKUR; korunanlar: olcu, `sceneId/displayName/ambient`, `backgroundcolor`, `zones`, `spawns`, `plots` katmanlarinin nesneleri AYNEN. Yeniden kurulanlar: setler `ic_zemin`, `meadow_nesne`, `meadow_engel`; katmanlar `zemin` (ahsap/tas: eski `wood_floor` -> ahsap, `stone_floor` -> tas), `duvar` (ust sira duvar yuzu, sol/sag/alt kenarlar ve koseler), `nesneler` (tariften), `spawns`, `zones`, `plots` (varsa), `lights` (bos), `collision_elle` (cerceve kareleri: `duvar`), `collision_oto` (`carpismaOto`). Ozellik `uretec: meadow-v2`. `devredildi` -> `--force` ile de ret; `--force` yoksa "atlandi". Bu gorevde ACIKCA `npm run gen:ic-mekan:force`.
  - `icMekanTarif.js`: sahne basina `{ zemin: 'ahsap'|'tas', esyalar: [{ ad, tx, ty }] }` (`tx, ty` = ayak karesi). Kural: esya taban hucresi giris noktasina, spawn noktalarina, `exit_door` dikdortgenine ve parsel dikdortgenine (`plots`) degmez; cikis paspasi `ic_paspas` `exit_door` uzerinde. Karakter (oneri): Kale - halilar, kitapliklar, uzun masa; Demirci - raf, fici, odun; Bakkal - tezgah, raflar, cuval, fici; Asevi - duvar ocagi, masa ve sandalyeler, fici; Han - iki yatak, masa, ocak, hali; Tohumcu - tezgah, saksilar, cuvallar; Kasap - tezgah, fici; kiralik uc bina - yalniz duvara asililar ve parsel disi koseler (oyuncu dolduracak).

- [ ] **Step 1: Fiksturu yaz** - scratchpad'de tek seferlik betik bugunku 10 dosyadan `tests/fixtures/ic-mekan-oncesi.json`'u uretir (betik commit edilmez); dosyaya Read ile bak (10 sahne, kiraliklarda `plots`).
- [ ] **Step 2: Testi yaz** - `tests/ic-mekan.test.mjs`:

```js
ok('10.1 olcu, ozellikler, zonlar, spawnlar, parseller fiksturla AYNI', ICLER.every((id) => esitJson(ozet(id), FIKSTUR[id])),
  farklar.join(' | '));
ok('10.2 hepsi yeni uretecle', ICLER.every((id) => harita(id).properties.uretec === 'meadow-v2'));
ok('10.3 hicbir esya tabani parsel dikdortgenine girmiyor', parselIhlalleri().length === 0, parselIhlalleri().join(' | '));  // REVIEW FOCUS 4
ok('10.4 giristen her spawn komsusuna ve cikis kapisina yol var', ICLER.every((id) => ulasilir(id)), ulasilmayanlar.join(', '));
ok('10.5 cerceve kati, ic alanin en az %70i yurunur', ICLER.every((id) => cerceveKati(id) && yurunurOran(id) >= 0.7));
ok('10.6 kati esyalarin tabaninda carpisma var', ICLER.every((id) => tabanHatalari(harita(id)).length === 0));
ok('10.7 esya karolari meadow_nesne\'de, zemin karolari ic_zemin\'de', ICLER.every(karolarGecerli));
ok('10.8 --force olmadan yazmaz; devredildi --force ile de reddedilir', atlarMi && reddederMi);   // gecici klasor + --hedef
```

- [ ] **Step 3: Kos -> FAIL** (uretec yok; 10.2).
- [ ] **Step 4: Tarif ve ureteci yaz; uret** - `npm run gen:ic-mekan:force`.
- [ ] **Step 5: Kos** - `node tests/ic-mekan.test.mjs` PASS; `node tests/rentals.test.mjs`, `node tests/map.test.mjs`, `node tests/meadowbrook.test.mjs` PASS.
- [ ] **Step 6: Tam takim** - `npm test` -> hepsi gecti (`indoor` butun binalara girip cikiyor; `landlord` kiralik binanin icine kuruyor).
- [ ] **Step 7: Onizleme** - `npm run map:preview` -> 10 ic mekan PNG'si; ucune Read ile bak (Han, Demirci, bir kiralik).
- [ ] **Step 8: Commit**

```bash
git add tests/fixtures/ic-mekan-oncesi.json tools/dunya/icMekanTarif.js tools/gen-ic-mekan.js package.json assets/maps/indoor_*.tmj tests/ic-mekan.test.mjs tests/run.mjs
git commit -m "On ic mekan yeni tarzda: zon, spawn ve parseller aynen; esyalar parsel disinda"
```

---

## Gosterim (son inceleme ve duzeltmeleri bittikten sonra; gorev degil)

- 8096 (gunduz): deneme veritabanindaki karakter `dunya_deneme`'deydi - giris emniyet agi onu Meadowbrook baslangicina koymali (ilk kanit). Ekran goruntuleri (tam cozunurluk, `/kaydet`): (a) meydan, kuyu, tezgahlar ve Kale; (b) gol + dere + kopru; (c) orman kusaginda sallanan kaynak agaclari ve kutuk; (d) agil; (e) kapali yol bariyeri; (f) iki ic mekan (Han, Demirci) ve bir kiralik bina ici. `read_console_messages` hatasiz (404 yok).
- 8093 (gece): meydanin fener isiklari, pencereleri yanan binalar, soluk binanin gece hali.
- En iyi 5-6 goruntuyu `SendUserFile` ile gonder; kisa Turkce aciklama: ne goruluyor, ne kapali (arazi, maden, balikcilik, orman), ne henuz yok (canlilar 3., karakterler 4., canavarlar 5. alt parcada); geri bildirim iste. `main`'e merge YOK (teslim A).

---

## Self-review notlari (yazar)

- Spec kapsami: 7.1 -> T8 (yerlesim tablosu, kapilar `kapiX/kapiY`, kapali yollar, adlar aynen); 7.2 -> T3 (`spawnAyak`, EXTRA sinir denetimi) + T8 (spawn karo seti, `EXTRA_SPAWNS.meadowbrook` bos, kalan/kaldirilan turler); 7.3 -> T5 (istemci) + T6 (veri alanlari, cizim); 7.4 -> T6 (kaynak/istasyon/tezgah/tabela, sahiplik) + T7 (10 bina, susler) - taslak katalogu 1. alt parcada zaten uretildi; 8.1 -> T9 + T10; 8.2 -> T2 (bayrak, yukleme, dogrulayicilar, saat dondurma, tapu memuru, dunya haritasi) + T8 (gecit/duraklar yok); 8.3 -> T3 (emniyet agi, konum sifirla). Spec 10: katman sirasi, iki carpisma katmani, `uretec`/`devredildi`, eski uretici reddi, harita emniyetleri (Turkce), CONTENT.md -> T8; `canli` katmani bos (3. alt parca). Spec 14: harita testleri yeniden yazilir (T4, T8), kapali ozellik testleri "kapali" (T2), EXTRA sinir (T3), konum emniyet agi (T3).
- 1. alt parca tasinanlari: siki geri donus, iki katman isik kurali, tilesetDefs Turkce, harita-carpisma hatasi + bilinmeyen engel, gen:nesne ipucu, aynalama sirasi, isik-engel testi, gizli katman, spec 10 piksel -> T1; altin ozet -> T2 (kapali dort harita - degismemesi gereken tek eski dosyalar onlar; meadowbrook ve ic mekanlar bu alt parcada BILEREK degisir); sus mekansal kirpma, hucre kirpma, soluk gece maskesi -> T5; `dunya_deneme` sahne listesinden -> T8; CONTENT.md piksel -> T8.
- Kararlar (spec sessiz): `kapaliOzellikler` listesi `scenes.json`'da (kapali sahnelere ait olmayan ama kapsam b ile kapanan turler: Meadowbrook'taki maden/olta/durak/orman canavari); `collision_elle` isikta kazanir; kaynak agaci `ayakPay` ile susun `derinlik` kuralina esitlenir; ic mekanin arka duvari tek sira (kiralik parseller 1. siradan basliyor, parsel degismez); `dunya_deneme.tmj` ve ureteci test fiksturu olarak kalir.
- Sira mantigi: T2 kapanisi eski haritada da yesil kalir (ulasilamazlik denetimi yeni haritaya kadar T8'de); T4 yol bulucusu yeni haritadan ONCE gelir ki T8 tam takimi yesil birakabilsin; T5 istemci destegi T6 serit cizimlerinden once (serit, desteksiz istemcide tek genis resim gibi gorunurdu).
