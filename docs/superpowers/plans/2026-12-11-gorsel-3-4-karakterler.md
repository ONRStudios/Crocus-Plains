# Gorsel 3. parca, 4. alt parca: karakterler - Uygulama Plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Butun karakter katmanlarini (23 eski + karakter ustunde bugun gorunmeyen 33 esya)
yeni B boyunda (16 en x 20 boy, kafa 14) tek bir iskeletten uretmek; golge, etiket ve katman
sirasini yeni cizime uydurmak.

**Architecture:** Tek kaynak bir ISKELET: her yon (asagi/sol/sag/yukari) ve poz (acik/kapali)
icin bolge harfli bir piksel izgarasi + tutma noktalari (el, tepe, boyun, sirt). Her katman
bu izgaradan uretilir: giysiler bolge boyar, aletler tutma noktasina oturur, arkada kalanlar
siluetle kirpilir. Boylece 56 katman x 16 hucre birbirine piksel piksel oturur ve oyunda
yone gore katman sirasi degistirmek gerekmez (sabit sira + uretecte kirpma).

**Tech Stack:** Node ES modulleri, `tools/dunya/firca.js` (Tuval, pngYaz), `tools/png.js`
(decodePNG - yalniz arac/test), istemci duz ES modulleri + canvas drawImage.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` bolum 11 ve 11.1
(kurallar: `2026-11-30-gorsel-1-arayuz-design.md` bolum 11). Tarz kaynagi: onayli taslagin
onden karakteri `docs/superpowers/specs/2026-12-04-dunya-taslak/kaynak/nesne.mjs:311-346`
(`KAFA`, `GOVDE_SOL`, `BACAK_ACIK`, `BACAK_KAPALI`, golge formulu, `INK = '#2a1f24'`).

## Global Constraints

- Sayfa duzeni aynen: her katman 128x128 PNG, hucre 32x32; satirlar 0 asagi, 1 sol, 2 sag,
  3 yukari; sutunlar 0 idle, 1 adim A, 2 idle, 3 adim B (150 ms). Kod hucre olcusu varsaymaz.
- Figur ~16 en x 20 boy, hucrenin alt-ortasinda: sutun 8..23, satir 12..31 (ayak alt satiri 31).
  KAFA 14 px (anahat dahil genislik).
- Dururken bacaklar ACIK (kare 0 ve 2 birebir ayni - duran karakter kipirdamaz); yururken
  kare 1 ve 3 bacaklar KAPALI, govde 1 px asagi. Tek istisna: `held_torch` alevi 1 ve 3'te
  farkli olabilir (0 ve 2 yine ayni).
- Disari tasan ayak pikseli yok.
- Ayni kalibin uc kademesi (bakir/demir/celik) AYNI bicim (ayni alfa maskesi), farkli metal paleti.
- Silah kabzasi ve kalkan tutamagi EL pikselinde; kilic kafaya carpmasin diye capraz.
- Bas esyasi: migfer saci ORTER (sac cizilmez); sapka/kep sacin USTUNE oturur (`sacUstu: true`).
- Yuzuk cizilmez (bu olcekte gorunmez).
- Eski 23 PNG + `_LAYOUT.txt` -> `assets/eski/karakter-v1/` (oyun oradan yuklemez).
- Ayni dosya adlari korunur (eski 23 katman); NPC'ler ayni katmanlari kullanir.
- Istemci sekil cizmez: karakter golgesi de PNG (`fillRect` lekesi oyuncu/NPC icin kalkar).
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz; yer tutucu uretec
  (`gen-placeholder-assets.js`) yeni karakter dosyalarini `--force` ile de ezmez.
- Yeni paket yok; depo herkese acik, her piksel bizim uretecimizden.
- Oyuncunun gordugu yazilar duzgun Turkce; kod yorumlari ASCII Turkce.
- Commit mesaji kisa ASCII Turkce, sonu: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `npm test` kendi sunucusunu kurar (8099); cevrimici test dosyalari TEK BASINA calistirilmaz
  (8080'e gider); 8080/8098 sunucularina ve veritabanlarina dokunulmaz.

## Kararlar (plan yazarinin, spec'in biraktigi yerler)

- K1 Sabit katman sirasi + uretecte kirpma: `LAYER_ORDER = ['base','legs','feet','chest',
  'neck','hands','back','head','offhand','mainhand']`. Adi `back_` ile baslayan katman hangi
  yuvadan gelirse gelsin (sadak `offhand` yuvasindadir) `back` sirasina konur. Sirt esyasi
  asagi/yan bakista govdenin silueti icinde KIRPILIR (kayis pikselleri haric), yukari bakista
  kirpilmaz ve govdenin ustunde, kafanin altinda gorunur. Spec 11.1'in "gerekirse yone gore
  genislet" secenegi boylece gereksiz.
- K2 Yan gorunusler aynadir: `sol = ayna(sag)`. Yan bakista ana el (mainhand) YAKIN el,
  yan el (offhand) UZAK el; uzak eldeki esya siluetle kirpilir. Asagi bakista ana el ekranin
  solunda (karakterin sagi), yukari bakista ekranin saginda.
- K3 KULLANICI KARARI (2026-12-11): karakterler CIPLAK baslar. Ten katmani yalniz deri
  (deri + golge tonu, yuz, anahat); atlet/sort/ic giysi YOK. Ayrinti cizilmez (sade piksel
  figur); giysiler ustune biner.
- K4 Golge ayri PNG: `assets/sprites/dunya/karakter_golge.png` 16x4, taslak formulu
  (merkez 8, 2.5; rx 6.5, ry 1.9; r<=0.5 dolu, r<=1 dama; renk [22,32,24,90]). Ayagin
  altina (x-8, y-4) cizilir.
- K5 Etiket yuksekligi: `KARAKTER_TEPE = 23` (20 px figur + 3 px sapka payi).
- K6 Metal paletleri (koyudan aciga): bakir `#4a2a1c #8a4b2c #c0703f #e8a46a`,
  demir `#2b2d33 #5a5e66 #8a8f98 #c2c6cc`, celik `#26303a #4f6272 #8aa2b4 #dde8f0`.
- K7 Yeni paperdoll adlari (items.json `paperdoll` alani):
  `head_hat_linen` (sacUstu), `head_cap_leather` (sacUstu), `head_helm_copper|iron|steel`;
  `chest_vest_leather`, `chest_cuirass_copper|iron|steel`;
  `hands_gloves_leather`, `hands_gauntlets_copper|iron|steel`;
  `legs_greaves_copper|iron|steel`; `feet_boots_copper|iron|steel`;
  `back_pouch_small`, `back_backpack_leather`, `back_quiver_wood` (arrow_wood),
  `back_quiver_iron` (arrow_iron); `off_shield_wood`, `off_shield_iron`, `off_bucket`;
  `held_rod`, `held_knife`, `held_hammer`, `held_bow`, `held_staff_apprentice`,
  `held_staff_birch`; `neck_amulet_herb`. Toplam 33.
- K8 Resimler yerinde degistigi icin `client/js/assets.js` `GORSEL_SURUMU` `'g3-3'` -> `'g3-4'`.

## Review Focus

1. Butun yuvalari dolu karakter (gomlek+pantolon+migfer+gogusluk+zirhli eldiven+dizlik+cizme+
   sirt cantasi+sadak+kalkan+kilic+muska): her yonde deri govdeden, bacaktan, ayaktan, elden
   sizmamali - Task 6 testi 6.9 (tam takim bileskesi).
2. Sapka + uzun sac: sac sapkanin ALTINDA kalmali (sira sac -> sapka) - Task 5 testi 5.6.
3. Yukari bakis + sirt cantasi + uzun sac: canta gorunur, sacin altinda - Task 6 testi 6.6.
4. Gece mesale yan bakista uzak elde: kirpmaya ragmen alev HER hucrede gorunur - Task 4 testi 4.5.
5. Eski tarayici onbellegi: ayni adla degisen PNG'ler surum ekiyle yenilenir - Task 7 testi 7.3.

---

### Task 1: Yedek, iskelet ve uretec catisi

**Files:**
- Create: `assets/eski/karakter-v1/` (23 PNG + `_LAYOUT.txt`, birebir kopya - git'ten:
  `git show 908b672:assets/sprites/characters/<ad>`)
- Create: `tools/dunya/karakter/iskelet.js`, `tools/dunya/karakter/katman.js`
- Create: `tools/dunya/karakterSeti.js` (bu gorevde bos tablo + ten paleti)
- Create: `tools/gen-karakter.js`, `tools/karakter-katalog.js`
- Modify: `package.json` (`gen:karakter`, `gen:karakter:force`, `karakter:katalog`)
- Modify: `tools/dunya/sahiplik.js` (karakter dosyalari sahipli)
- Test: `tests/karakter-iskelet.test.mjs`; `tests/run.mjs` CEVRIMDISI listesine
  `['karakter-iskelet', 'karakter iskeleti - olcu, kafa, pozlar, ayna, tutma noktalari, yedek']`

**Interfaces:**
- Produces (`iskelet.js`):
  - `YONLER = ['asagi','sol','sag','yukari']` (sayfa satir sirasi)
  - bolge harfleri: `k` anahat, `d` deri, `D` deri golge, `y` yanak, `g` goz, `m` agiz,
    `s` sac yeri (ten katmani deri boyar), `t` govde, `T` govde golge, `o` kol, `e` el,
    `w` bel, `p` bacak, `a` ayak, `.` bos
  - `figur(yon, poz) -> { satirlar: string[], x0: number, y0: number, capa: { elAna:[x,y],
    elYan:[x,y], tepe:[x,y], boyun:[x,y], sirt:[x,y] } }` - `poz` `'acik'|'kapali'`; capa
    koordinatlari HUCRE uzayinda (0..31); `x0,y0` izgaranin hucredeki sol-ust kosesi
  - `hucreFiguru(yon, kare) -> figur` (kare 0/2 acik, 1/3 kapali)
  - `siluet(yon, poz) -> Uint8Array(1024)` (hucre pikseli figurun bos olmayan pikseliyse 1)
  - `bolgePikselleri(yon, poz, harfler: string) -> Array<[x,y]>` (hucre uzayi)
- Produces (`katman.js`):
  - `katmanCiz(cizHucre) -> Tuval(128,128)`; `cizHucre(t, ox, oy, yon, kare, fig)` her 16
    hucre icin cagrilir (`ox,oy` hucre kosesi)
  - `bolgeBoya(t, ox, oy, fig, harita: {harf: renk})` - haritadaki harfleri boyar
  - `arkadaKirp(t, ox, oy, fig, koru = [])` - siluet pikselindeki boyamayi siler; `koru`
    hucre uzayi `[x,y]` listesi silinmez (kayislar)
- Produces (`karakterSeti.js`): `KARAKTER_KATMANLARI: Array<{ dosya, tur, ciz: () => Tuval }>`
  (`tur` `'ten'|'sac'|'giysi'|'tutulan'|'zirh'|'sirt'|'boyun'`), `TEN_PALETI`
- Produces (`gen-karakter.js`): tablodaki her `dosya` -> `assets/sprites/characters/<dosya>.png`;
  Tuval 128x128 degilse yazmadan Turkce hatayla durur; ayrica `_LAYOUT.txt` ve
  `assets/sprites/dunya/karakter_golge.png` (K4).
- Produces (`karakter-katalog.js`): `onizleme/karakter/katalog.png` - verilen kiyafet
  takimlari (ciplak, koylu, zirhli, tam takim) x 4 yon x 4 kare, 4x buyuk; komut satirinda
  katman adlari verilirse o takimi da ekler. Goz denetimi icindir (onizleme/ gitignore'da).

- [ ] **Step 1: Yedegi al ve testi yaz**

`tests/karakter-iskelet.test.mjs` (yalniz iskelet ve yedek; PNG uretmez):
```js
ok('1.1 yedek: 23 PNG + _LAYOUT.txt, eski PNGler 128x128', yedekPng.length === 23 && layoutVar && yedekPng.every(o => o.w === 128 && o.h === 128));
ok('1.2 her yon/poz figuru 16 en, 20 boy, hucrede 8..23 x 12..31', /* her yon, her poz */);
ok('1.3 kafa anahat dahil 14 px (asagi ve yukari, kafanin en genis satiri)', ...);
ok('1.4 kapali pozda bacak satirlari ustundeki her satir acik pozun 1 px asagisi', ...);
ok('1.5 sol izgarasi sag izgarasinin aynasi, capalar da aynali', ...);
ok('1.6 ayak pikseli disari tasmaz: her `a` pikselinin ustunde `p`/`w`/`k`/`a` var ve ayaklar bacak sutunlarinin disina cikmaz', ...);
ok('1.7 her yon/pozda bes capa da figurun icinde ya da kenarinda; elAna ve elYan `e` pikseli', ...);
ok('1.8 asagi bakista elAna ekranin solunda, yukari bakista saginda; yan bakista elAna yakin (siluetin onunde)', ...);
ok('1.9 asagi bakis taslak onden karakterle ayni bicim (nesne.mjs KAFA/GOVDE_SOL/BACAK harf eslemesiyle)', ...);
ok('1.10 yer tutucu uretec karakter dosyalarini ezmez', atlanirMi('assets/sprites/characters/base_light.png', true, true) === 'sahipli');
ok('1.11 gen-karakter --force olmadan var olan dosyaya yazmaz', /* gecici kopya klasorde calistir ya da kaynak metni */);
```
Taslak harf eslemesi (1.9): `H,h -> s`, `s -> d`, `S -> D`, `c -> y`, `e -> g`, `t -> t`,
`T -> T` (kol sutununda `o`), `p` govde son satirinda `w`, bacakta `p`, `b -> a`, `k -> k`.

- [ ] **Step 2: Testin kirmizi oldugunu gor** - `node tests/karakter-iskelet.test.mjs` (modul yok).
- [ ] **Step 3: Yedek kopyasini al, `iskelet.js` / `katman.js` / `karakterSeti.js` (bos tablo) /
  `gen-karakter.js` / `karakter-katalog.js`'i yaz, sahiplik ve npm komutlarini ekle.**
  Asagi bakis taslaktan birebir; yan ve arka gorunus yeni cizim (yan: profil, tek goz, yakin
  kol onde; arka: yuz yok, `s` bolgesi kafanin tamami). Sahiplik: `SAHIPLENILEN`'e
  `KARAKTER_KATMANLARI`'ndan `assets/sprites/characters/<dosya>.png` ve `_LAYOUT.txt`.
- [ ] **Step 4: Yesil** - `node tests/karakter-iskelet.test.mjs` hepsi GECTI; `npm test` bir kez (57 + 1).
- [ ] **Step 5: Commit** - `Karakter iskeleti: yedek, bolge izgarasi, tutma noktalari, uretec catisi`

### Task 2: Ten (9), sac (3), golge; oyunda golge PNG ve etiket

**Files:**
- Create: `tools/dunya/karakter/ten.js`, `tools/dunya/karakter/sac.js`
- Modify: `tools/dunya/karakterSeti.js` (9 ten + 3 sac), `client/js/render/sprites.js`
  (`KARAKTER_TEPE`), `client/js/render/renderer.js` (`_drawShadow` oyuncu/NPC icin PNG;
  etiket yuksekligi), `client/js/assets.js` (golge PNG'si yuklenir)
- Generate: `npm run gen:karakter:force` -> 12 PNG + `_LAYOUT.txt` + `karakter_golge.png`
- Test: `tests/karakter-cizim.test.mjs` (yeni; run.mjs CEVRIMDISI:
  `['karakter-cizim', 'karakter katmanlari - olcu, idle sabit, adim, bolge ortme, kademe, kirpma']`)

**Interfaces:**
- Consumes: Task 1 `katmanCiz`, `bolgeBoya`, `figur`, `siluet`, `bolgePikselleri`.
- Produces: `TEN_PALETI[id] = { d, D, y }` (d = bugunku SKIN_COLORS ana, D = golge,
  y = d ile `#ee9a96`'nin %35 karisimi); sac adlari ayni (`hair_short_brown`,
  `hair_short_black`, `hair_long_blonde`); `export const KARAKTER_TEPE = 23` (sprites.js).
- Ten katmani K3: butun bolgeler deri (`d`, golge yanlari `D`; `t/T/o/w/p/a` de deri
  tonlariyla), yuz `y/g/m`, anahat `INK`. Ic giysi yok.

- [ ] **Step 1: Testi yaz** (`karakter-cizim.test.mjs`, tablodan yurur - sonraki gorevler satir ekler):
```js
ok('2.1 tablodaki her katman diskte ve 128x128', ...);
ok('2.2 her katmanda her satirda kare 0 ve kare 2 birebir ayni', ...);
ok('2.3 kare 1 ve 3 ayni (held_torch haric)', ...);
ok('2.4 ten ve sac katmanlarinin her hucrede pikselleri sutun 7..24 icinde (figur 8..23, uzun sac 1 px pay)', ...);
ok('2.5 ten: asagi kare 0 en ust opak satir 32 - 20 = 12 ve iki goz pikseli INK', ...);
ok('2.6 ten: dokuz tonun d rengi birbirinden farkli; liste SKIN_TONES ile ayni', ...);
ok('2.7 sac: kisa saclarin pikselleri kafa satirlarinda (hucre y <= 23); uzun sac asagi bakista omuza iner', ...);
ok('2.8 sac + ten bileskesinde yukari bakista `s` bolgesinde hic deri rengi kalmaz', ...);
ok('2.9 golge PNG 16x4, hem dolu hem dama piksel var, alfa <= 90', ...);
ok('2.10 renderer oyuncu/NPC golgesinde fillRect yok, karakter_golge cizimi var; etiket KARAKTER_TEPE ile', /* govde metni */);
```
- [ ] **Step 2: Kirmizi gor.** - [ ] **Step 3: Ciz, uret, oyunu bagla.**
- [ ] **Step 4: Yesil** - `node tests/karakter-cizim.test.mjs`, `node tests/appearance.test.mjs`,
  `node tests/sprite-format.test.mjs`; sonra `npm test` bir kez.
- [ ] **Step 5: Commit** - `Karakterler: yeni ten ve sac katmanlari, PNG golge, etiket yuksekligi`

### Task 3: Giysiler (3 gomlek, 2 pantolon, 1 cizme)

**Files:** Create `tools/dunya/karakter/giysi.js`; Modify `karakterSeti.js`; Generate 6 PNG
(`shirt_linen`, `shirt_red`, `shirt_blue`, `pants_wool`, `pants_leather`, `boots_leather`).

**Interfaces:** Consumes Task 1-2. Gomlek `t,T,o` bolgelerini (uzun kol, bilege kadar) ve
anahatlarini ortur; pantolon `w,p`; cizme `a` (+ bilek). Hicbiri kafa bolgesine (`k` disi
`s,d,D,y,g,m`) piksel koymaz. Renkler bugunku placeholder ile ayni aile (keten, kirmizi, mavi;
yun, deri) - taslak `t/T` iki tonu + 1 px kirisim/dikis detayi.

- [ ] **Step 1: Test** (karakter-cizim'e satir):
```js
ok('3.1 gomlek her hucrede tenin t/T/o piksellerinin hepsini ortuyor', ...);
ok('3.2 pantolon w/p, cizme a bolgesini tamamen ortuyor', ...);
ok('3.3 giysiler kafa bolgesine piksel koymuyor', ...);
ok('3.4 uc gomlegin alfa maskesi ayni, renkleri farkli', ...);
```
- [ ] **Step 2-4:** kirmizi -> ciz + `gen:karakter:force` -> yesil (karakter-cizim, appearance, character
  cevrimdisi kisimlari; `npm test` bir kez).
- [ ] **Step 5: Commit** - `Karakterler: gomlek, pantolon ve cizme yeni iskelette`

### Task 4: Bugunku elde tutulanlar (balta, kazma, capa, kilic, mesale)

**Files:** Create `tools/dunya/karakter/tutulan.js`; Modify `karakterSeti.js`; Generate 5 PNG
(`held_axe`, `held_pickaxe`, `held_hoe`, `held_sword`, `held_torch`).

**Interfaces:**
- Produces (`tutulan.js`): `eldeCiz(t, ox, oy, fig, el: 'elAna'|'elYan', cizim)` - cizimi
  tutma noktasina oturtur; tutma pikselinin KENDISI bos kalir (alttaki el gorunur), sap
  hemen ustunde ve altinda surer ("kabza el pikselinde"); `el === 'elYan'` ve yan bakista
  `arkadaKirp` uygular (K2).
- Alet basi: balta/kazma/capa bakir-demir ayrimi YOK (ayni PNG iki kademede kullaniliyor,
  items.json'a bak) - notr demir basi + ahsap sap. Kilic capraz, kafa bolgesine girmez.
  Mesale yan elde; alev kare 1/3'te 1 px oynar.

- [ ] **Step 1: Test:**
```js
ok('4.1 her alet hucresinde tutma noktasi bos, ustu ve alti opak (kabza elde)', ...);
ok('4.2 kilic hicbir hucrede kafa bolgesine (s,d,D,y,g,m) girmiyor ve capraz (en az 3 farkli sutun)', ...);
ok('4.3 aletler elAna, mesale elYan noktasinda', ...);
ok('4.4 yan bakista mesalenin siluet icindeki pikselleri kirpilmis', ...);
ok('4.5 mesale alevi (sicak renk) her 16 hucrede gorunur', ...);
```
- [ ] **Step 2-4:** kirmizi -> ciz + uret -> yesil (+ `node tests/daylight.test.mjs`; `npm test` bir kez).
- [ ] **Step 5: Commit** - `Karakterler: balta, kazma, capa, kilic ve mesale elde`

### Task 5: Zirh ve basliklar (18 PNG), bas esyasi kurali

**Files:** Create `tools/dunya/karakter/zirh.js`; Modify `karakterSeti.js`, `data/items.json`
(18 esyanin `paperdoll`'u, `hat_linen` ve `cap_leather`'a `"sacUstu": true`),
`shared/paperdoll.js` (`resolveLayers` bas kurali), `tests/appearance.test.mjs` (yeni satirlar).

**Interfaces:**
- K7 adlari: `head_*` (5), `chest_*` (4), `hands_*` (4), `legs_greaves_*` (3), `feet_boots_*` (3).
- `resolveLayers`: bas esyasi `paperdoll`'u varsa: `sacUstu` ise once sac, sonra baslik;
  degilse yalniz baslik. Yoksa sac. (`sacUstu` items.json alani, sunucu ayni tanimi kullanir.)
- Migfer `s` bolgesini ve kafanin ust anahatini tamamen ortur (tepe en fazla 2 px yukari);
  yelek `t/T` (kollar gomlekte kalir), gogusluk `t/T` + omuz (`o` ust 2 satiri);
  eldiven `e`; dizlik `p` (bel haric); cizme `a` + bilek. Kademe K6 paletleri.

- [ ] **Step 1: Test** (karakter-cizim + appearance):
```js
ok('5.1 her zirh kalibinin uc kademesinin alfa maskesi ayni, paletleri K6', ...);
ok('5.2 migfer her hucrede s bolgesini tamamen ortuyor', ...);
ok('5.3 eldiven e, dizlik p, cizme a bolgesini ortuyor', ...);
ok('5.4 items.json: 18 esyanin paperdoll dosyasi diskte', ...);
ok('5.5 migferle sac cizilmez', !resolveLayers(a, { head: helmDef }).includes(a.hair));
ok('5.6 sapkada once sac sonra sapka', (l => l.indexOf(a.hair) < l.indexOf('head_hat_linen'))(resolveLayers(a, { head: hatDef })));
```
- [ ] **Step 2-4:** kirmizi -> ciz + uret -> yesil (karakter-cizim, appearance; `npm test` bir kez).
- [ ] **Step 5: Commit** - `Karakterler: sapka, migfer, zirh, eldiven, dizlik ve cizmeler gorunur`

### Task 6: Yeni tutulanlar, kalkan, kova, sadak, sirt, muska (15 PNG) ve katman sirasi

**Files:** Modify `tools/dunya/karakter/tutulan.js`; Create `tools/dunya/karakter/sirt.js`;
Modify `karakterSeti.js`, `data/items.json` (15 `paperdoll`), `shared/paperdoll.js`
(`LAYER_ORDER` K1, `neck` yuvasi, `back_` tasima), `tests/appearance.test.mjs`
(test 10 yeni siraya), `tests/daylight.test.mjs` 29 gerekirse.

**Interfaces:**
- `resolveLayers` sirasi: base, legs, feet, chest, neck, hands, back (+ adi `back_` olan
  offhand), sac/baslik, offhand (back_ degilse), mainhand. `ring` hic eklenmez.
- `sirt.js`: `sirtCiz(t, ox, oy, fig, cizim, kayislar)` - asagi/yan bakista `arkadaKirp`
  (kayis pikselleri korunur), yukari bakista kirpmaz. Sadakta okun ucu omuzun ustunden gorunur.
- Yay dikey ve ana elde; asalar kafanin ustune cikar (hucre icinde kalir); olta capraz, ipi
  1 px; kalkan ve kova yan elde (yan bakista uzak el, kirpilir); muska `boyun` noktasinda
  1-2 px, yalniz asagi ve yan bakista.

- [ ] **Step 1: Test:**
```js
ok('6.1 items.json: 33 esyanin hepsinin paperdoll dosyasi diskte, yuzukte paperdoll yok', ...);
ok('6.2 sira: base<legs<feet<chest<neck<hands<back<sac<offhand<mainhand', ...);
ok('6.3 sadak offhand yuvasinda ama sirt sirasinda', ...);
ok('6.4 sirt cantasi asagi bakista govde (t/T) icine en fazla 6 piksel (kayis), yukari bakista en az 30 piksel', ...);
ok('6.5 kalkan yan bakista siluet icinde piksel birakmiyor', ...);
ok('6.6 yukari bakis + uzun sac + canta bileskesinde canta gorunur ve sac cantanin ustunde', ...);
ok('6.7 asalar ve yay hucre disina tasmiyor, tutma noktasi bos', ...);
ok('6.8 muska yukari bakista bos', ...);
ok('6.9 tam takim bileskesi (gomlek+pantolon+zirh+eldiven+cizme): her yonde t/T/o/w/p/a/e bolgelerinde deri rengi yok', ...);
```
- [ ] **Step 2-4:** kirmizi -> ciz + uret -> yesil (karakter-cizim, appearance, daylight,
  sprite-format; `npm test` bir kez).
- [ ] **Step 5: Commit** - `Karakterler: yay, asa, olta, kalkan, kova, sadak, canta ve muska gorunur`

### Task 7: Belge, surum eki, son denetim

**Files:** Modify `client/js/assets.js` (K8), `tests/canli-cizim.test.mjs` (surum
'g3-3' sabitini `GORSEL_SURUMU` okumasina cevir), `docs/CONTENT.md` (yeni bolum 43
"Karakter katmanlari": iskelet, bolge harfleri, yeni giysi ekleme adimlari, `sacUstu`,
`back_` kurali, kademe paletleri, `gen:karakter` ve `karakter:katalog`), `_LAYOUT.txt`
(uretec yazar: yeni figur olcusu, sira, `back_` ve `sacUstu` kurallari).

- [ ] **Step 1: Test:**
```js
ok('7.1 _LAYOUT.txt 16x20 figuru, LAYER_ORDER sirasini, back_ ve sacUstu kurallarini anlatiyor', ...);
ok('7.2 CONTENT.md 43. bolum var ve gen:karakter / karakter:katalog geciyor', ...);
ok('7.3 GORSEL_SURUMU g3-4 ve karakter adresleri surum eki aliyor', ...);
```
- [ ] **Step 2-4:** kirmizi -> yaz -> yesil; `npm test` bir kez.
- [ ] **Step 5: Commit** - `Karakterler: icerik rehberi, katman duzeni belgesi, gorsel surumu`
- [ ] **Step 6 (kontrolor): goz denetimi** - `npm run karakter:katalog` resmi; 8096'da Deneme
  karakterinin `ly`'si istemcide farkli takimlarla degistirilip `__crocus.kirp` ile 4 yon
  kirpilir (yuruyus karesi dahil); NPC'ler meydanda; gece mesale. Kullaniciya resimler.
