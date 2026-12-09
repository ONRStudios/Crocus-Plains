# Gorsel 3. parca / 3. alt parca: canli dunya ve yuruyus efektleri - Uygulama plani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Meadowbrook yasar: suda dalgacik, isilti, dere akintisi, balik, ordek ailesi, kurbaga; karada serce,
kelebek, yusufcuk; havada yaprak, tohum, bulut golgesi, baca dumani; gece ates bocegi ve pencere/fener
parlakligi; her yuruyen yolda toz, kumda iz birakir, otu egdirir, uzun otta kirinti sacar, sercesini kacirir.
Hepsi istemcide, PNG + `drawImage`, kare hizindan bagimsiz.

**Architecture:** Davranis DOM'suz modullerde (`client/js/canli/`): her canli turu bir "sistem"
(`adim(tSn, baglam)` + `topla(listeler)`), dogumlar `zamanla` ile (en cok 2 sn telafi), her sistemin kendi
tohumlu rastgele akisi. Yerler haritadan okunur: zemin Wang kose bitleri (`shared/zeminTuru.js`), `canli`
nesne katmani (`shared/canliKatman.js`), nesne ozellikleri (`canli`, `egilir`, `uzunOt`, `bacaX/bacaY`),
yuzey maskesinin EMIT pikselleri. Renderer cizim listelerini mevcut gecislere ekler: su alti ve yer izleri
zeminde, yerdekiler y-siralamada, havadakiler mermilerden sonra, gece parlamasi isik tuvalinde.

**Tech Stack:** Node (ES modulleri), tarayicida duz ES modulleri + Canvas 2D, Tiled JSON (.tmj/.tsj),
`tools/png.js` + `tools/dunya/firca.js`.

**Spec:** `docs/superpowers/specs/2026-12-04-gorsel-3-dunya-design.md` (onayli) - bu plan 9. bolumu (canli
dunya + yuruyus efektleri) uygular; 10. bolumun `canli` katmani, 14. bolumun hata ayiklama kancasi ve 15.
bolumun taslak dersleri de burada. Davranislarin kaynagi taslak:
`docs/superpowers/specs/2026-12-04-dunya-taslak/index.html` (satir 100-340) ve cizimleri
`docs/superpowers/specs/2026-12-04-dunya-taslak/kaynak/nesne.mjs`, `nesne2.mjs`, renk takimlari `gen.mjs`.
2. alt parcadan kalan iki madde (basamak taslari, eski ic mekan ureteci) Gorev 9'da.

## Global Constraints

- Kati kurallar: haritalar Tiled `.tmj`; carpisma yalniz Tiled katmanlarindan (`collision_elle` + `collision_oto`), kodda carpisma yok; istemci sekil cizmez - canli dunya dahil her sey PNG + `drawImage` (saydamlik, `'lighter'` ve `'destination-out'` serbest; `fillRect`/`arc`/yol cizimi yalniz bugunku istisnalar, ornegin gece perdesi); spawn yerlesimi kodda tutulursa `// === ... ===` isaretli blokta.
- Ordek yolu, dere, balik, kus alani gibi YERLER istemci koduna yazilmaz: hepsi haritadan (`canli` katmani) ya da zemin/nesne verisinden turetilir.
- `tools/` ureticileri var olan dosyanin ustune `--force` olmadan yazmaz (`const FORCE = process.argv.includes('--force')`; npm'de `x` + `x:force`). Harita ureticileri `uretec: meadow-v2` yazar, `devredildi: true` haritayi `--force` ile de reddeder. Devir gunune kadar Meadowbrook `npm run gen:meadowbrook:force` ile yeniden uretilebilir (kullanici arada Tiled'da kaydetmez).
- Yalniz istemci: sunucuya yeni bir sey eklenmez (`shared/tiledMap.js`'in ek ayristirma alanlari sunucuda kullanilmaz); canlilar her istemcide ayri, esitlenmez; yuruyus efektleri gorseldir: hiz 62 px/s, kosu x1.45, carpisma kutusu 10x6 ve tahmin degismez.
- Kare hizindan bagimsizlik: dogum `zamanla` ile (gecen sure kadar telafi, EN COK 2 sn); konumlar `t - t0`'dan ya da t'nin kapali fonksiyonundan; durum makineleri kendi olay zamanlarinda ilerler; her sistemin kendi tohumlu rastgele akisi var. Gizli panel ve arka sekme saniyede birkac kare cizer - gercek durum.
- Yalniz gorus alani + 48 px pay icin dogum; her turun tavani var (`TAVAN`, Gorev 2).
- Gece: canlilar `_drawLight`'tan ONCE cizilir (perdenin altinda kararir); ates bocegi yalniz disarida ve gun dongusunun karanliginda (hava karartmasi sayilmaz); ates bocegi ve pencere/fener parlakligi isik sistemine katilir (isik tuvaline `destination-out` delik + perdeden sonra `'lighter'` parilti). BLOK H ve W davranisi degismez, testleri yesil kalir.
- Performans: renderer isiklari ve gorunurluk cokgenlerini onbellekte tutar (`_lightCache`, `_golgeler`); yeni katmanlar sicak dongude kare basina dizi/nesne uretmez (listeler yeniden kullanilir, parcacik yalniz doguminda yaratilir, kalici canli kendi `Parca`'sini gunceller); statik veri (Wang tablosu, su izgarasi, EMIT noktalari, egilir izgarasi) harita ya da cizim basina bir kez hesaplanir.
- Davranis mantigi (dogum, tavan, telafi, kacis, iz secimi, egilme zamani) DOM'suz modullerde, node testleri sahte saatle surer. Istemci modulleri `/shared/...` mutlak yoluyla alir; testler `tests/smoothness.test.mjs`'teki `registerHooks` kalibiyla yukler.
- Derleyici yok, yeni paket yok; butun pikseller bizim ureteclerimizden (depo HERKESE ACIK).
- Oyuncunun gordugu ve araclarin hata/uyari metinleri duzgun Turkce (harfleriyle); kod yorumlari ve dosya adlari ASCII Turkce.
- Test stili: `ok(ad, kosul, ayrinti)` + sonda `N/M gecti` ve `process.exit(fail ? 1 : 0)`; her dosya `node tests/<ad>.test.mjs` ile tek basina kosar; yeni cevrimdisi testler `tests/run.mjs` `CEVRIMDISI` listesine `[ad, aciklama]`. `npm test` (bugun 49: 39 cevrimdisi + 10 cevrimici) kendi sunucusunu 8099'da kurar ve yesil kalir.
- Calisma worktree `C:/Users/onura/Desktop/Crocus Plains-gorsel3`, dal `gorsel-3-dunya`; `main`'e commit yok, merge'u kullanici ister.
- 8080 ve 8098 sunucularina ve veritabanlarina dokunulmaz. Deneme 8096 (`config/dunya-deneme.env`), gece 8093 (`config/dunya-deneme-gece.env`; ayni veritabani, ayni anda calismazlar), ikisi de HOST 127.0.0.1. node sureclerini adla oldurme; yalniz kendi baslattigin PID'i durdur.
- Commit mesajlari kisa ASCII Turkce, son satir: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Sekme arka planda ya da tarayici paneli gizli: dakikalarca saniyede 1-4 kare, sonra one gelir -> parcacik patlamasi olmaz; en cok 2 sn'lik dogum, tavanlar asilmaz (Gorev 2, test 2.4).
2. Oyuncu kapidan girer, sahne degisir ya da sahne icinde isinlanir -> iki nokta arasinda iz/toz cizgisi kalmaz; eski sahnenin canlilari gider, ic mekanda canli dogmaz (Gorev 4 testi 4.10, Gorev 8 testi 8.7).
3. Kullanici Tiled'da `canli` katmanini siler, bilinmeyen ad yazar, dereyi dikdortgen cizer ya da sifir boyutlu elips birakir -> oyun calisir, Turkce uyari sorunu soyler, kalan canlilar calisir (Gorev 3, testler 3.4-3.6).
4. Gunduz firtina sahneyi karartir -> ates bocegi cikmaz (gun dongusune bakar, havaya degil); aksam pencere parlamasi yavasca gelir; safakta yeni ates bocegi dogmaz (Gorev 7, testler 7.1-7.3).
5. Kalabalik meydan: 50 yuruyen gelir gider -> iz/toz tavanlari tutar, ayrilan yuruyenin kaydi silinir, egilmeler sinirli kalir (Gorev 8, test 8.9).

---

## Hazirlik (gorev degil; yurutme basinda bir kere)

- Worktree 2. alt parcadan hazir (dal `gorsel-3-dunya`, 53a6f5e + bu plan). Yeni plan icin yeni SDD calisma alani.
- Taban cizgi: worktree'de `npm test` -> 49/49 gecmeli. Gecmeyen varsa ONCE kullaniciya sor.
- Taslak (`docs/superpowers/specs/2026-12-04-dunya-taslak/index.html`) davranislarin tek kaynagi; bu plandaki sabitler oradan. Taslak PNG'leri (ayni klasor) olcu karsilastirmasi icin, oyuna KOPYALANMAZ.
- Deneme sunucusu: Bash arka planda `node --env-file=config/dunya-deneme.env server/index.js` (PID'i not et), sonra `preview_start {url: 'http://127.0.0.1:8096'}`; gece icin once 8096'yi kendi PID'iyle durdur, `config/dunya-deneme-gece.env` ile 8093. `preview_start` ana klasorun `launch.json`'unu okur, bu yuzden sunucu Bash'ten.

Bundan sonraki butun yollar worktree kokune gore.

---

### Task 1: Canli cizimleri (PNG ureteci)

**Files:**
- Create: `shared/canliCizim.js`
- Create: `tools/dunya/canli.js`, `tools/gen-meadow-canli.js`; Modify: `package.json` (`gen:canli`, `gen:canli:force`)
- Write (uretilen): `assets/sprites/canli/*.png`
- Modify: `client/js/assets.js` (`buildImageManifest`, `GORSEL_SURUMU`)
- Create: `tests/canli-cizim.test.mjs`; Modify: `tests/run.mjs` (`['canli-cizim', 'canli cizimleri - olcu, kare, iz ve toz rengi, bulut ditheri, isik yumusakligi']`)

**Interfaces:**
- Produces:
  - `shared/canliCizim.js`: `export const CANLI_CIZIM = { [ad]: { w, h, kare, ox, oy, isik? } }` - `w`/`h` bir karenin olcusu, kareler yatay serit; `(ox, oy)` cizim capasi: `Parca` (`x`,`y`) noktasi karenin sol ustunden `(ox, oy)` uzakta. `export const canliDosya = (ad) => \`canli/${ad}.png\``; `export const canliUrlleri = () => Object.keys(CANLI_CIZIM).map(canliDosya)`.
  - Tablo (taslak PNG olculeriyle dogrulandi):

    | ad | w x h | kare | ox, oy | not |
    |---|---|---|---|---|
    | `dalga_sig`, `dalga_derin` | 10x2 | 5 | 5, 1 | renk `['#9ad5ef','#dcf4fb']`, `['#66b2dc','#9ad5ef']` |
    | `isilti` | 5x5 | 4 | 2, 2 | |
    | `akinti` | 3x7 | 4 | 1, 3 | |
    | `balik` | 11x5 | 2 | 5, 2 | |
    | `ordek` | 16x12 | 2 | 8, 12 | |
    | `yavru` | 9x8 | 2 | 4, 8 | |
    | `kurbaga` | 9x7 | 3 | 4, 6 | 0 otur, 1 sis, 2 zipla |
    | `serce` | 9x8 | 4 | 4, 8 | 0 dur, 1 gaga, 2-3 ucus |
    | `kus_golge` | 7x3 | 1 | 3, 2 | |
    | `kelebek_t`, `kelebek_m`, `kelebek_b` | 7x5 | 2 | 3, 2 | `['#f2a541','#ffd166']`, `['#b9a0ec','#ede6ff']`, `['#f4f1e8','#ffffff']` |
    | `yusufcuk` | 11x5 | 2 | 5, 2 | |
    | `yaprak_t`, `yaprak_y`, `yaprak_h`, `tac` | 5x5 | 4 | 2, 2 | `['#d98a3a','#f2b45a']`, `['#5f9c48','#8cc95f']`, `['#c9b24a','#ecd977']`, `['#e88fb0','#fbd9e5']` |
    | `tohum` | 5x5 | 2 | 2, 2 | |
    | `duman` | 9x9 | 3 | 4, 4 | |
    | `bulut` | 140x64 | 1 | 0, 0 | dithered, renk `[18,40,34,46]` |
    | `toz` | 11x8 | 3 | 5, 7 | |
    | `ayak_izi` | 4x4 | 2 | 2, 3 | 0 dikey, 1 yatay yurume |
    | `ot_parca` | 3x3 | 2 | 1, 1 | |
    | `ates` | 5x5 | 2 | 2, 2 | |
    | `ates_isik` | 13x13 | 1 | 6, 6 | `isik: true` - YENI: yumusak sicak nokta (delik + parilti) |
    | `pencere_isik` | 28x20 | 1 | 14, 10 | `isik: true` |
    | `fener_isik` | 48x40 | 1 | 24, 20 | `isik: true` |
    | `zemin_isik` | 44x16 | 1 | 22, 8 | `isik: true` |
  - `tools/dunya/canli.js`: `export const CANLI_CIZIMLERI = { [ad]: () => Tuval }` - her ad icin butun karelerin yatay seridi; taslak `kaynak/nesne.mjs` (`kelebek`, `yaprak`, `isilti`, `dalgacik`, `atesBocegi`, `pencereIsigi`, `duman`, `bulutGolgesi`) ve `kaynak/nesne2.mjs` (`fenerIsigi`, `zeminIsigi`, `tohum`, `ordek`, `yavru`, `balik`, `yusufcuk`, `kurbaga`, `serce`, `kusGolge`, `akinti`, `toz`, `ayakIzi`, `otParca`) `tools/dunya/firca.js` `Tuval`'ine tasinir. `ates_isik`: merkezden kenara azalan alfa (merkez >= 200, kose 0), renk `#ffe9a8`, kenar halkasi dithered.
  - `tools/gen-meadow-canli.js [--force]`: her `CANLI_CIZIM` adini `assets/sprites/canli/<ad>.png`'ye yazar; serit olcusu tabloyla uyusmazsa yazmadan `HATA: <ad> çizimi <W>x<H>, tablo <w*kare>x<h> bekliyor` ve `process.exit(1)`. Cikti satirlari `tools/gen-meadow-kaynak.js` ile ayni (`atlandi` / `yazildi`).
  - `client/js/assets.js`: `buildImageManifest` `canliUrlleri().map(PATHS.sprite)`'i ekler; `GORSEL_SURUMU = 'g3-3'`.

- [ ] **Step 1: Testi yaz** - `tests/canli-cizim.test.mjs` (`kaynak-seti.test.mjs` yardimcilari: `png`, `var_`, `calistir`; zemin karolari `assets/tilesets/meadow_zemin.png`'den `ZEMIN.satir.<tur> * 16 + 15` tam karo).

```js
ok('1.1 tablodaki her cizim diskte, olcu w*kare x h', ADLAR.every((a) => var_(a) && png(a).w === T[a].w * T[a].kare && png(a).h === T[a].h),
  eksikler.join(', '));
ok('1.2 her karede gorunur piksel; cok kareli cizimde kareler farkli', ADLAR.every(kareleriDolu)
  && ADLAR.filter((a) => T[a].kare > 1).every(karelerFarkli));
ok('1.3 ayak izi: iki yon cizimi farkli, her birinde kumdan koyu cukur ve kumdan acik dudak',
  karelerFarkli('ayak_izi') && [0, 1].every((k) => enKoyu('ayak_izi', k) < kumParlak - 0.1 && enAcik('ayak_izi', k) > kumParlak + 0.05));
ok('1.4 toz yol renginden belirgin acik', ortParlak('toz') >= yolParlak + 0.12, `toz ${ortParlak('toz').toFixed(2)} yol ${yolParlak.toFixed(2)}`);
ok('1.5 bulut golgesi soluk ve dithered', enCokAlfa('bulut') <= 64 && kutuSaydamOrani('bulut') >= 0.3);
ok('1.6 isik cizimleri yumusak ve sicak', ISIKLAR.every((a) => merkezAlfa(a) > kenarAlfa(a) + 100 && sicak(a)));
ok('1.7 kelebek, yaprak ve dalgacik renkleri taslak takimlariyla ayni', RENKLER.every(([a, renkler]) => renkler.every((r) => renkVar(a, r))));
ok('1.8 --force olmadan yazmaz', cikti.includes('atlandi') && mtimeAyni);       // node tools/gen-meadow-canli.js
ok('1.9 istemci canli cizimlerini yukler, gorsel surumu g3-3',
  kaynak('client/js/assets.js').includes('canliUrlleri(') && kaynak('client/js/assets.js').includes("GORSEL_SURUMU = 'g3-3'"));
// parlaklik: (0.2126 r + 0.7152 g + 0.0722 b) / 255, yalniz alfa > 0 pikseller; ISIKLAR = isik:true olanlar
```

- [ ] **Step 2: Kos -> FAIL** - `node tests/canli-cizim.test.mjs` (tablo yok).
- [ ] **Step 3: Tablo, cizimler, uretec, npm betikleri, assets.js.**
- [ ] **Step 4: Uret ve kos** - `npm run gen:canli:force`; `node tests/canli-cizim.test.mjs` PASS; `npm run gen:canli` -> butun satirlar `atlandi`.
- [ ] **Step 5: Goz** - scratchpad betigiyle (commit edilmez) butun seritlerin 4x kolaji, koyu yesil ve kum zemin ustunde; Read ile bak: taslak PNG'leriyle ayni karakter, iz kumdan ayrisiyor, toz yoldan acik.
- [ ] **Step 6: Commit**

```bash
git add shared/canliCizim.js tools/dunya/canli.js tools/gen-meadow-canli.js package.json assets/sprites/canli client/js/assets.js tests/canli-cizim.test.mjs tests/run.mjs
git commit -m "Canli cizimleri: taslaktan ureteclere tasindi, istemci yukluyor"
```

---

### Task 2: Zaman, dogum cekirdegi ve zemin okuma

**Files:**
- Modify: `shared/nesne.js` (`hash` disari)
- Create: `client/js/canli/zaman.js`
- Create: `shared/zeminTuru.js`
- Create: `tests/canli-cekirdek.test.mjs`; Modify: `tests/run.mjs` (`['canli-cekirdek', 'canli cekirdek - kare hizindan bagimsiz dogum, 2 sn telafi, tavan, zemin kose biti, su izgarasi']`)

**Interfaces:**
- Produces:
  - `shared/nesne.js`: `export const hash` (bugunku tanim, davranis ayni).
  - `client/js/canli/zaman.js`:
    - `TELAFI_SN = 2`, `PAY = 48`.
    - `TAVAN = { dalgacik: 30, suIzi: 16, akinti: 40, isilti: 12, balik: 8, ordek: 3, kurbaga: 6, serce: 16, kelebek: 24, yusufcuk: 8, yaprak: 24, tohum: 12, duman: 18, bulut: 8, ates: 26, toz: 40, iz: 140, otParca: 30 }`.
    - `zamanla(saat: object, anahtar: string, aralik: number, tSn: number, fn: (tDogum: number) => void) -> number` (cagri sayisi). Ilk cagrida `saat[anahtar] = tSn - TELAFI_SN`; sonra `saat[anahtar] < tSn - TELAFI_SN` ise oraya cekilir; `while (tSn - saat[anahtar] >= aralik - 1e-9) { saat[anahtar] += aralik; fn(saat[anahtar]); }`.
    - `class Havuz { constructor(tavan); dizi: object[]; ekle(p: { t0, omur }) -> boolean; temizle(tSn) -> void }`: `ekle` once `p.t0` aninda olmus (`p.t0 - q.t0 >= q.omur`) parcaciklari atar, sonra dolu ise `false`. `temizle` yerinde, sira korunur. Ikisi de yeni dizi yaratmaz.
    - `gorusKutusu(kam: {x,y,w,h}, pay: number, hedef = {}) -> { x0, y0, x1, y1 }` (hedefe yazar), `kutuda(k, x, y) -> boolean`.
    - `tohumluRng(tohum: number) -> () => number` (mulberry32, `[0,1)`), `aralik(rng, a, b) -> number`, `sec(rng, dizi) -> eleman`.
  - `shared/zeminTuru.js`:
    - `zeminTablosu(map: TiledMap) -> Map<number, { tur: string, bit: number }>` (gid -> tur + kose biti). Kaynak: her tilesetin `def.wangsets` (yalniz `type: 'corner'`); `wangid` 8'li, kose bitleri `[7]` sol ust = 1, `[1]` sag ust = 2, `[5]` sol alt = 4, `[3]` sag alt = 8; `tur` = wang renginin adi. Wang'da olmayip `type`'i olan karo (tam cim/acik) `bit: 15`.
    - `koseBiti(x, y) -> 1|2|4|8`: piksel ayagin karo icindeki ceyregi (`x % 16 < 8` sol, `y % 16 < 8` ust).
    - `ayakZemini(map, tablo, x, y) -> string | null`: `aboveEntities` olmayan karo katmanlarinda USTTEN ALTA, tablodaki karosu bu biti iceren ilk katmanin `tur`'u.
    - `suIzgarasi(map, tablo) -> Uint8Array(width*height)`: dort kosesi de `su`/`derin` olan hucre 1, dordu de `derin` ise 2, degilse 0 (kose turu = o kose biti icin `ayakZemini` kurali).

- [ ] **Step 1: Testi yaz** - `tests/canli-cekirdek.test.mjs` (`registerHooks`; sentetik harita bellekte `TiledMap` + `defs`, `tests/nesne.test.mjs` gibi; gercek harita `readTilesetDefs` ile). Sahte saat: `kos(fps, sn, sistem)` her `1/fps` sn'de `zamanla` + `Havuz` kullanan deneme sistemini adimlar (aralik 0.1, omur `aralik(rng, 1, 3)`, kendi `tohumluRng(7)`'si).

```js
ok('2.1 ilk cagri son 2 sn\'yi doldurur, dogum zamanlari yayilir', ilk.length === 20 && yakin(ilk[0], 8.1) && yakin(ilk[19], 10));
ok('2.2 60 ve 4 kare/sn ayni parcaciklari verir', esitJson(anlik(kos(60, 30)), anlik(kos(4, 30))));   // anlik: [t0, omur] listesi
ok('2.3 5 sn bosluk: en cok 2 sn telafi', bosluk.dogan <= 20 && bosluk.enEskiT0 >= 15 - 2);
ok('2.4 300 sn arka sekme: patlama yok, tavan asilmaz', arka.dogan <= 20 && arka.boy <= 30);          // REVIEW FOCUS 1
ok('2.5 dolu havuz yeni dogumu reddeder, dogum aninda olmus olanlar once atilir', !doluEkle && olmusAtilip);
ok('2.6 gorus kutusu kamera + pay', esitJson(gorusKutusu({ x: 100, y: 50, w: 320, h: 180 }, 48), { x0: 52, y0: 2, x1: 468, y1: 278 }));
ok('2.7 tohumluRng belirli ve [0,1)', esitJson(ilk10(tohumluRng(5)), ilk10(tohumluRng(5))) && ilk10(tohumluRng(5)).every((v) => v >= 0 && v < 1));
ok('2.8 zemin tablosu: Wang karosunun turu ve biti, tam cim 15', tablo.get(yolTL).tur === 'yol' && tablo.get(yolTL).bit === 1
  && tablo.get(cimDolu).tur === 'cim' && tablo.get(cimDolu).bit === 15);
ok('2.9 ayak zemini ceyrege gore (sentetik: cim ustune yalniz sol ust yol)',
  ayakZemini(m1, t1, 3, 3) === 'yol' && ayakZemini(m1, t1, 12, 3) === 'cim' && ayakZemini(m1, t1, 3, 12) === 'cim');
ok('2.10 Meadowbrook: tam yol, kum ve su karosunun ortasi dogru tur', ayakZemini(mb, tb, ...orta(tamYol)) === 'yol'
  && ayakZemini(mb, tb, ...orta(tamKum)) === 'kum' && ayakZemini(mb, tb, ...orta(tamSu)) === 'su');
ok('2.11 su izgarasi: su hucresi carpismada kati, derin su icinde, gol ortasi derin', suHucreleri.length > 0
  && suHucreleri.every((i) => mb.collision[i]) && derinler.every((i) => su[i] > 0) && su[golOrtasi] === 2);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `zaman.js`, `zeminTuru.js`, `hash` disari** (Interfaces'e gore).
- [ ] **Step 4: Kos** - `node tests/canli-cekirdek.test.mjs` PASS; `node tests/nesne.test.mjs` PASS.
- [ ] **Step 5: Commit**

```bash
git add shared/nesne.js client/js/canli/zaman.js shared/zeminTuru.js tests/canli-cekirdek.test.mjs tests/run.mjs
git commit -m "Canli cekirdek: 2 sn telafili dogum, tavanli havuz, Wang kose bitinden zemin turu"
```

---

### Task 3: `canli` katmani - ayristirma, okuyucu, Meadowbrook'a yerler

**Files:**
- Modify: `shared/tiledMap.js` (`parseObject`)
- Create: `shared/canliKatman.js`
- Modify: `tools/dunya/meadowbrookTarif.js` (isaretli `CANLI YERLERI` blogu), `tools/gen-meadowbrook.js` (`canli` katmanini doldurur)
- Write (uretilen): `assets/maps/meadowbrook.tmj`
- Modify: `docs/CONTENT.md` (42. bolum: katman tablosunda `canli` satiri + yeni alt baslik "Canlı katmanı (`canli`)")
- Create: `tests/canli-katman.test.mjs`; Modify: `tests/run.mjs` (`['canli-katman', 'canli katmani - elips ve cizgi ayristirma, adlar, Turkce uyarilar']`), `tests/meadowbrook.test.mjs` (8.19-8.22)

**Interfaces:**
- Consumes: Task 2 `zeminTablosu`, `suIzgarasi`, `ayakZemini`.
- Produces:
  - `parseObject` ek alanlari: `ellipse: boolean` (`!!o.ellipse`), `polyline: Array<{x, y}> | null` (MUTLAK dunya pikseli: `o.x + p.x`, `o.y + p.y`). Diger alanlar aynen.
  - `shared/canliKatman.js`:
    - `CANLI_ADLARI = ['ordek_yolu', 'balik', 'dere', 'kus_alani']`.
    - `canliSekilleri(map) -> { ordekYollari: Elips[], baliklar: Elips[], dereler: Cizgi[], kusAlanlari: Alan[], uyarilar: string[] }`. Katman yoksa her sey bos, uyari yok.
    - `Elips = { id, cx, cy, rx, ry, hiz, faz }` - nesnenin sinir kutusundan (elips ya da dikdortgen kabul): `cx = x + w/2`, `rx = w/2`. `hiz` ozelligi (float, rad/sn, isaret yon); yoksa ordek `0.13`, balik `0.35 * (hash(id) < 0.5 ? -1 : 1)`. `faz` = `fazOf(id)`.
    - `Cizgi = { id, noktalar: Array<{x, y}>, birikim: number[], boy: number }` - akis noktalarin sirasiyla.
    - `Alan = { id, x, y, w, h, sayi }` - `sayi` ozelligi (int), yoksa 3.
    - `cizgiNoktasi(c: Cizgi, d: number, hedef: object) -> hedef` - `{ x, y, dx, dy }`, `(dx, dy)` birim yon; `d` `[0, boy]`'a kirpilir; yeni nesne yaratmaz.
    - Uyari metinleri (aynen): `canli katmanı: "<ad>" (nesne <id>) tanınmıyor, yok sayıldı (geçerli adlar: ordek_yolu, balik, dere, kus_alani)`; `canli katmanı: "<ad>" (nesne <id>) boyutsuz, yok sayıldı`; `canli katmanı: "dere" (nesne <id>) çizgi (polyline) olmalı, yok sayıldı`. Istemci bunlari `console.warn` ile bir kez yazar (Task 4).
  - `meadowbrookTarif.js`, `// === CANLI YERLERI (3. alt parca) ===` ... `// === /CANLI YERLERI ===` blogunda `export const CANLI_YERLERI` - `GOL`, `DERE`'den turetilir:
    - `ordek_yolu`: elips merkez `(GOL.x*16, GOL.y*16)`, `rx 56`, `ry 30`, `hiz 0.13`.
    - `balik` x4: golde `(GOL.x*16 - 16, GOL.y*16 + 8)` `rx 36 ry 14 hiz 0.35` ve `(GOL.x*16 + 14, GOL.y*16 - 7)` `rx 28 ry 10 hiz -0.5`; derede satir araligi `[3, 7]` ve `[13, 17]`: `cx = DERE[s0]*16 + 8`, `cy = (s0+s1)/2*16`, `rx 4`, `ry (s1-s0)*8 - 8`, `hiz 0.6` / `-0.45` (aralikta `DERE` sabit degilse uretec Turkce hata atar).
    - `dere`: cizgi, her kose satiri `r = 0..24` icin `(DERE[r]*16 + 8, r*16)`, ayni dogrultudaki ara noktalar atilir.
    - `kus_alani` x3 (karo dikdortgeni, ucu dahil): `(23,30)-(36,34)` `sayi 4`, `(13,8)-(21,12)` `sayi 3`, `(3,36)-(9,41)` `sayi 3` - guney cayiri (canavar spawnlari) bilerek disarida.
  - `gen-meadowbrook.js`: `canli` katmanina Tiled nesneleri yazar (elips: `ellipse: true`; cizgi: `polyline` goreli noktalar, nesne `x,y` ilk nokta; alan: dikdortgen), `name` = ad, ozellikler `hiz` (float) / `sayi` (int).

- [ ] **Step 1: Testleri yaz**

```js
// tests/canli-katman.test.mjs (bellekte harita; canli katmaninda elips, cizgi, dikdortgen, nokta)
ok('3.1 elips nesnesi ellipse=true, olcu korunur', e.ellipse === true && e.width === 40 && e.height === 20);
ok('3.2 cizgi noktalari mutlak dunya pikseli', c.polyline.length === 3 && c.polyline[1].x === 110 && c.polyline[1].y === 205);
ok('3.3 dikdortgen ve nokta degismez', r.ellipse === false && r.polyline === null && p.point === true);
ok('3.4 canli katmani yoksa bos sonuc, uyari yok', bos.baliklar.length === 0 && bos.dereler.length === 0 && bos.uyarilar.length === 0);  // REVIEW FOCUS 3
ok('3.5 bilinmeyen ad ve boyutsuz nesne Turkce uyariyla atlanir', u.uyarilar.some((s) => s.includes('"kurt" (nesne 9) tanınmıyor'))
  && u.uyarilar.some((s) => s.includes('boyutsuz')) && u.baliklar.length === 1);
ok('3.6 dikdortgen dere uyari verir, ordek yolu yine calisir', d.dereler.length === 0
  && d.uyarilar.some((s) => s.includes('çizgi (polyline) olmalı')) && d.ordekYollari.length === 1);
ok('3.7 hiz ve sayi ozellikleri okunur, yoksa varsayilan', o.ordekYollari[0].hiz === -0.2 && o.kusAlanlari[0].sayi === 5
  && v.ordekYollari[0].hiz === 0.13 && v.kusAlanlari[0].sayi === 3);
ok('3.8 cizgiNoktasi boy boyunca ilerler, yon birim', yakin(n.x, 100) && yakin(n.y, 150) && yakin(Math.hypot(n.dx, n.dy), 1)
  && yakin(cizgiNoktasi(cz, 1e9, {}).y, sonY));

// tests/meadowbrook.test.mjs
ok('8.19 canli katmani: 1 ordek yolu, 4 balik, 1 dere, 3 kus alani, uyari yok', s.ordekYollari.length === 1 && s.baliklar.length === 4
  && s.dereler.length === 1 && s.kusAlanlari.length === 3 && s.uyarilar.length === 0, s.uyarilar.join(' | '));
ok('8.20 ordek ve balik elipsleri suda (24 cevre noktasi su hucresinde)', [...s.ordekYollari, ...s.baliklar].every(elipsSuda),
  disaridakiler.join(', '));
ok('8.21 dere kuzey kenarindan gole iner, 4 px\'te bir ornek suda', dere.noktalar[0].y <= 16 && suda(sonNokta) && ornekler.every(suda));
ok('8.22 kus alanlari en az %85 yurunur cim, icinde canavar spawni yok', s.kusAlanlari.every((a) => cimOrani(a) >= 0.85 && !canavarIcinde(a)),
  oranlar.join(', '));
```

- [ ] **Step 2: Kos -> FAIL** - `node tests/canli-katman.test.mjs`, `node tests/meadowbrook.test.mjs` (8.19).
- [ ] **Step 3: `parseObject`, `canliKatman.js`, tarif blogu, uretec.**
- [ ] **Step 4: Uret** - `npm run gen:meadowbrook:force`. Scratchpad betigi (commit edilmez): yeni `meadowbrook.tmj` ile `git show HEAD:assets/maps/meadowbrook.tmj` katman katman karsilastirilir -> `canli` disinda butun katmanlar ve `collision_oto` AYNI.
- [ ] **Step 5: CONTENT.md** - tabloda `canli` satiri "ordek yolu, balik (elips), dere (çizgi), kuş alanı (dikdörtgen); 3. alt parça" olur; alt baslik: dort ad, sekilleri, `hiz`/`sayi` ozellikleri, akis yonu (dere noktalarin sirasiyla akar), yanlis ad/sekilde oyunun uyarip atladigi.
- [ ] **Step 6: Kos** - `node tests/canli-katman.test.mjs`, `node tests/meadowbrook.test.mjs`, `node tests/map.test.mjs`, `node tests/dunya-harita.test.mjs` PASS.
- [ ] **Step 7: Tam takim** - `npm test` -> hepsi gecti.
- [ ] **Step 8: Commit**

```bash
git add shared/tiledMap.js shared/canliKatman.js tools/dunya/meadowbrookTarif.js tools/gen-meadowbrook.js assets/maps/meadowbrook.tmj docs/CONTENT.md tests/canli-katman.test.mjs tests/meadowbrook.test.mjs tests/run.mjs
git commit -m "Canli katmani: elips ve cizgi ayristirma, Meadowbrook'ta ordek yolu, balik, dere, kus alani"
```

---

### Task 4: Su canlilari ve cizim hatti

**Files:**
- Create: `client/js/canli/dunya.js`, `client/js/canli/su.js`
- Create: `client/js/render/canliCiz.js`
- Modify: `client/js/render/renderer.js` (`setTilemap`, `render`, `_collectVisible`, `_drawEntity`, `_drawShadow`, `_drawLitFaces`, `_drawLabels`)
- Create: `tests/canli-su.test.mjs`; Modify: `tests/run.mjs` (`['canli-su', 'su canlilari - dalgacik, isilti, akinti, balik, ordek, kurbaga; cizim sirasi']`)

**Interfaces:**
- Consumes: Task 1 `CANLI_CIZIM`, `canliDosya`; Task 2 `zaman.js`, `zeminTablosu`, `suIzgarasi`; Task 3 `canliSekilleri`, `cizgiNoktasi`.
- Produces:
  - `client/js/canli/dunya.js`:
    - `export const CANLI = 'canli'` (cizim listesindeki tur).
    - `Parca = { ad: string, kare: number, x: number, y: number, ayna: boolean, alfa: number, sira: number }` (`x, y` capa noktasi, dunya px; `sira` y-siralama anahtari, dunya px).
    - `Listeler = { suAlti: Parca[], yer: Parca[], sirali: Parca[], hava: Parca[], bulut: Parca[], gece: Parca[], delik: Parca[] }` - kalici diziler, her `adim` basinda `length = 0`.
    - `KareBaglami = { gorus: {x0,y0,x1,y1}, ortam: { disari: boolean, ambiyans: number }, yuruyenler: Kayit[], agaclar: Array<{x, y, w, h}> }`.
    - Sistem sozlesmesi: `adim(tSn, b: KareBaglami)`, `topla(L: Listeler, tSn, b)`.
    - `class CanliDunya { constructor({ map, nesneler, tohum = (Math.random() * 2 ** 32) >>> 0 }); listeler: Listeler; adim(tSn, kam, ortam, yuruyenKaynak = [], agaclar = []) -> void; egikKare(n, tSn) -> number }` - sistemler sabit sirayla; sistem `i`'nin rastgele akisi `tohumluRng(tohum + i * 7919)`; kurulusta `canliSekilleri(map).uyarilar` her biri bir kez `console.warn`. Bu gorevde `egikKare` hep `-1`, `yuruyenler` bos.
  - `client/js/canli/su.js` (hepsi Sistem; `(rng)` yapici argumani):
    - `Dalgaciklar({ map, su, rng })`: aralik 0.14 sn; gorusteki su hucrelerinden rastgele; konum hucre icinde `(tx*16 + rng*16, ty*16 + 2 + rng*12)`; `yon` +-1; omur 1.7-2.5; ad derinse `dalga_derin`; havuz `TAVAN.dalgacik`. Cizim: `k = yas/omur`, `kare = min(4, floor(k*5))`, `x = p.x + yon*k*4`. Ayrica ayri `suIzi` havuzu (`TAVAN.suIzi`, ordek dumeni + kurbaga inisi; `dalga_sig`, `yon` 0) ve ona yazan `suIziEkle(x, y, tDogum, omur = 1.4) -> void`; `CanliDunya` bunu `Ordekler`/`Kurbagalar`'a `suIzi` adli fonksiyon olarak verir.
    - `Isiltilar({ su })`: `hash(tx, ty) < 0.08` olan su hucreleri; gorustekiler icin `f = (t*0.9 + hash(ty, tx)*3) % 3`, `f < 1` ise `kare = floor(f*4)`, hucre ortasi; kare basina en cok `TAVAN.isilti`.
    - `Akintilar({ dereler, rng })`: dere basina aralik 0.06 sn (yalniz cizginin kutusu gorusle kesisirse); `d = rng*boy`, `ofs` +-6, omur 1.1-2.2, hiz 14-20 px/sn; `d + yas*hiz > boy` ya da yas > omur -> silinir; `kare = min(3, floor(yas/omur*4))`; konum cizgi noktasi + dik yonde `ofs`; havuz `TAVAN.akinti`.
    - `Baliklar({ baliklar })`: `a = faz + t*hiz + sin(t*0.7 + i)*0.15`; `kare = floor(t*5 + i) % 2`; `ayna = -sin(a)*hiz > 0`; liste `suAlti`.
    - `Ordekler({ ordekYollari, suIzi })`: anne + 2 yavru, `a = t*hiz - [0, 0.34, 0.6][i] * sign(hiz)`; `kare = floor(t*2 + i) % 2`; `ayna = -sin(a)*hiz > 0`; anne her 0.45 sn (`zamanla`, dogum anindaki anne konumu) `suIzi(x - 8*(ayna ? 1 : -1), y - 1, tDogum)`; liste `sirali`, `sira = y`.
    - `Kurbagalar({ nesneler, suIzi, rng })`: `canli: 'nilufer'` nesneleri 64 px baglanti ile gruplanir, grup basina bir kurbaga (en cok `TAVAN.kurbaga`), her kurbaganin kendi akisi; oturma konumu `(n.x, n.y - n.h/2 + 1)`; `kare = (t % 2.6) < 0.35 ? 1 : 0`; grup >= 2 ise 5-10 sn'de bir gruptaki baska nilufere 0.6 sn'lik ziplama, yay `sin(PI*p)*9`, `kare 2`; inince `suIzi(b.x, b.y + 2, tInis)`; durum olay zamaninda ilerler; liste `sirali`.
  - `client/js/render/canliCiz.js`: `canliCiz(ctx, p: Parca, camX, camY) -> boolean` (resim yoksa `false`, hata yok; kare genisligi resimden `image.width / kare`; `ayna` yatay aynalama; `alfa < 1` ise `globalAlpha` carpilir, `save/restore`; birlesim kipini DEGISTIRMEZ); `canliListeCiz(ctx, liste, cam) -> void` (kamera disindakileri atlar).
  - Renderer:
    - `setTilemap`: `this.canli = map ? new CanliDunya({ map, nesneler: hepsi }) : null` (sahne degisince eski canlilar gider).
    - `render`: `_updateCamera`'dan sonra `this.canli?.adim(timeMs / 1000, this.cam, this._canliOrtam, BOS, BOS)` - `_canliOrtam` kalici nesne, her karede `disari = !this.world.indoor`, `ambiyans = 1` yazilir (Task 7 gercek degeri verir), `BOS` modul sabiti `[]` (Task 5-6 kendi dizilerini verir); `drawAnimated('below')`'dan SONRA ve yer nesnelerinden ONCE `canliListeCiz(suAlti)`; yer nesnelerinden sonra `canliListeCiz(yer)`; `_drawShots`'tan sonra `canliListeCiz(hava)` ve `canliListeCiz(bulut)`, sonra `above` katmani.
    - `_collectVisible`: `sirali`'daki her parca icin `{ e: CANLI_E, c: p, sx: p.x - cx, sy: p.y - cy, sira: p.sira - cy }` (`CANLI_E = { t: CANLI }` modul sabiti).
    - `_drawEntity`: `case CANLI: canliCiz(ctx, it.c, this.cam.x, this.cam.y)`. `_drawShadow`, `_drawLitFaces`, `_drawLabels` CANLI ogelerini atlar (canli perdenin altinda duz kararir).

- [ ] **Step 1: Testi yaz** - `tests/canli-su.test.mjs` (`registerHooks`; Meadowbrook `TiledMap` + `nesneleriCoz`; `new CanliDunya({ map, nesneler, tohum: 11 })`; gol kamerasi `{ x: 800, y: 340, w: 240, h: 160 }`, kuru kamera `{ x: 64, y: 560, w: 240, h: 160 }`). Kaynak denetimi yardimcilari: `R` = `renderer.js` metni; `govde(metin, ad)` = `ad(` ile baslayan metot tanimindan eslesen kapanis suslu parantezine kadar; `sira(metin, parca)` = `indexOf`, yoksa `Infinity`.

```js
ok('4.1 dalgaciklar yalniz gorunen su hucrelerinde', dalgalar.length > 0 && dalgalar.every(suHucresinde) && dalgalar.every(gorusPayinda));
ok('4.2 kuru gorus: dalgacik, isilti, akinti dogmaz', kuru.listeler.suAlti.length === 0);
ok('4.3 dalgacik karesi ve kaymasi', p.kare === Math.min(4, Math.floor(k * 5)) && yakin(p.x, p0.x + p0.yon * k * 4));
ok('4.4 akinti dere cizgisinin 7 px yakininda, sonu gecen silinir', akintilar.every((p) => cizgiyeUzaklik(p) <= 7) && !sonuGecenVar);
ok('4.5 balik elipsinde, kare 5/sn, yonune bakar', baliklar.every(elipsYakininda) && kareDegisti && aynaYonle);
ok('4.6 ordek ailesi: anne + 2 yavru 0.34/0.6 rad geride, dumen dogumlari 0.45 sn arayla', aile.length === 3 && gecikmeler
  && dumenAraliklari.length >= 10 && dumenAraliklari.every((d) => yakin(d, 0.45)));
ok('4.7 kurbaga: sis karesi, kendi grubunda atlar, inince su izi; tek nilufer grubu atlamaz', sisDogru && grupIci && inisIzi && tekGrupYerinde);
ok('4.8 isiltilar belirli, yalniz su hucresinde, tavan 12', esitJson(isilti(a), isilti(b)) && isilti(a).every(suHucresinde) && enCokIsilti <= 12);
ok('4.9 120 sn boyunca hicbir havuz tavanini asmaz', tavanlarTuttu);
ok('4.10 ic mekan haritasi: canli yok, hata yok', icListelerBos && !hataAtti);              // REVIEW FOCUS 2 (indoor_lodge.tmj)
const r = govde(R, 'render');
ok('4.11 cizim sirasi: su alti zemin animasyonundan sonra, yer nesnelerinden once; CANLI golge/yuz/etiket almaz',
  sira(r, "drawAnimated(ctx, this.cam, 'below'") < sira(r, 'suAlti') && sira(r, 'suAlti') < sira(r, 'yerGorunen')
  && ['_drawShadow', '_drawLitFaces', '_drawLabels'].every((f) => govde(R, f).includes('CANLI')));
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `dunya.js`, `su.js`, `canliCiz.js`, renderer baglantilari.**
- [ ] **Step 4: Kos** - `node tests/canli-su.test.mjs` PASS; `node tests/shadow.test.mjs`, `node tests/daylight.test.mjs`, `node tests/nesne.test.mjs` PASS.
- [ ] **Step 5: Goz** - 8096'da gol ve dere (Hazirlik): `__crocus.local.state` gole tasinir, `__crocus.renderer.render(local, null, t)` ile elle cizilir; dalgacik, isilti, akinti, balik, ordek ailesi, kurbaga gorunur; `read_console_messages` hatasiz.
- [ ] **Step 6: Commit**

```bash
git add client/js/canli/dunya.js client/js/canli/su.js client/js/render/canliCiz.js client/js/render/renderer.js tests/canli-su.test.mjs tests/run.mjs
git commit -m "Su canlilari: dalgacik, isilti, dere akintisi, balik, ordek ailesi, kurbaga"
```

---

### Task 5: Yuruyen takibi, serce, kelebek, yusufcuk

**Files:**
- Create: `client/js/canli/yuruyen.js`, `client/js/canli/kara.js`
- Modify: `client/js/canli/dunya.js` (takip + sistemler), `client/js/render/renderer.js` (`_yuruyenleriTopla`)
- Create: `tests/canli-kara.test.mjs`; Modify: `tests/run.mjs` (`['canli-kara', 'kara canlilari - yuruyen takibi, serce kacisi ve inisi, kelebek, yusufcuk']`)

**Interfaces:**
- Consumes: Task 2 `TELAFI_SN`, `tohumluRng`, `aralik`; Task 3 `kusAlanlari`; Task 4 Sistem sozlesmesi, `Listeler`.
- Produces:
  - `client/js/canli/yuruyen.js`: `SICRAMA_PX = 32`, `SICRAMA_HIZ = 200` (px/sn); `class Yuruyenler { liste: Kayit[]; guncelle(tSn, kaynak: Array<{ id, x, y }>) -> void }`. `Kayit = { id, x, y, px, py, adim, ux, uy, tOnce, sonHareket }`: `adim` bu guncellemedeki yol; ilk gorulmede ve isinlanmada 0. Isinlanma: `mesafe > SICRAMA_PX` VE (`tSn - tOnce > TELAFI_SN` YA DA `mesafe / (tSn - tOnce) > SICRAMA_HIZ`) - boylece 1 kare/sn'de 62 px'lik yurume yurume sayilir, kapi gecisi sayilmaz. `(ux, uy)` birim yon, `tOnce` onceki guncelleme zamani, `sonHareket` son `adim > 0` zamani. Kaynakta olmayan kayit silinir. Kayit nesneleri yeniden kullanilir.
  - `CanliDunya.adim` `yuruyenKaynak`'i `Yuruyenler`'e verir; `b.yuruyenler = takip.liste`.
  - `client/js/canli/kara.js`:
    - `Serceler({ kusAlanlari, map, rng })`: alan basina `sayi` serce (toplam en cok `TAVAN.serce`), her birinin kendi akisi `tohumluRng(rng() * 2 ** 32 >>> 0)`. Durumlar ve sabitler (taslak satir 240-270):
      - `yer`: 0.5-1.6 sn'de bir eylem: %40 gaga (0.35 sn, `kare 1`), %45 sekme (0.22 sn, dx +-8, dy +-4, yukseklik `sin(PI*p)*3`, `ayna = dx > 0`), kalani donus.
      - Kacis (her `adim`'da, yalniz `yer` durumunda): herhangi bir yuruyen `y` icin `r = (tSn - y.sonHareket < 0.4) ? 30 : 14`; mesafe `< r` ise `kalk`, `yon = sign(serce.x - y.x) || 1`, `vx = yon * aralik(58, 72)`; kendiliginden kalkis (`kalkis` zamani) `vx = +-aralik(45, 60)`. `vy = aralik(-16, -6)`, yukseklik `26 px/sn`, konum kapali fonksiyon.
      - `kalk` 3.5 sn -> `bekle` 4-9 sn -> `in`: hedef rastgele bir alanda, kati olmayan karede, en yakin yuruyene > 60 px (yoksa herhangi), baslangic `(hx +- 220, hy - 30)`, yukseklik 70, 2.6 sn, `e = 1 - (1-p)^2`; inince `kalkis = t + aralik(12, 26)`.
      - Cizim: yerde `serce` kare 0/1 -> `sirali` (`sira = y`); havada `serce` kare `2 + floor(t*12) % 2` `y - h`'de -> `hava`, `kus_golge` `(x, y)`'de -> `yer`.
    - `Kelebekler({ nesneler })`: `canli: 'kelebek'` cicekler, `hash(n.id, 11) < 0.12` olanlar (hash sirasiyla en cok `TAVAN.kelebek`); renk `['t','m','b'][floor(hash(n.id, 12)*3)]`; `f = n.faz`; `x = n.x + sin(t*0.7+f)*20 + sin(t*1.9+f)*5`, `y = n.y - 12 + cos(t*1.1+f)*9 + sin(t*3.3+f)*2`; `kare = floor(t*9+f) % 2`; gorusteyse `hava`.
    - `Yusufcuklar({ nesneler, rng })`: `canli: 'yusufcuk'` sazlar; `min(TAVAN.yusufcuk, ceil(saz/8))` yusufcuk, ev sazlari hash sirasiyla; asili `(saz.x + sin(t*6)*1.2, saz.y - 18 + cos(t*4.3)*1)`; 1-3.5 sn'de bir 96 px icindeki baska saza 0.45 sn smoothstep atilis (komsu yoksa yerinde); `kare = floor(t*24) % 2`; `ayna` hedef soldaysa; `hava`.
  - Renderer `_yuruyenleriTopla() -> Array<{id,x,y}>` (yeniden kullanilan dizi ve nesneler): yerel oyuncu (`selfId`, `local.renderX/Y()`), diger `ENTITY.PLAYER` ve `ENTITY.NPC` entity'leri (`e.rx/e.ry`). Canavarlar yuruyen sayilmaz.

- [ ] **Step 1: Testi yaz** - `tests/canli-kara.test.mjs` (sentetik alanlar + gercek Meadowbrook; sahte saat).

```js
ok('5.1 takip: adim, yon, son hareket; kaynaktan cikan silinir', k.adim === 5 && yakin(k.ux, 1) && k.sonHareket === 1 && takip.liste.length === 1);
ok('5.2 kapi sicramasi (300 px, 16 ms) ve 3 sn aradan sonraki 40 px adim sayilmaz; 1 kare/sn 62 px yurume sayilir',
  sicra.adim === 0 && sicra.sonHareket === onceki && uzunAra.adim === 0 && yakin(yavas.adim, 62));
ok('5.3 serce sayisi alan sayilarinin toplami, hepsi alaninda baslar', ss.length === 10 && ss.every(alanIcinde));
ok('5.4 yerde 0.5-1.6 sn\'de bir eylem; sekme en cok 8x4 px, 0.22 sn', eylemAraliklari.every((d) => d >= 0.5 && d <= 1.6) && sekmeler.every(sekmeSinirda));
ok('5.5 hareketli yuruyen 30 px\'e girince kacar, ters yone', kacti.durum === 'kalk' && Math.sign(kacti.vx) === 1);   // yuruyen solda
ok('5.6 duran yuruyen 20 px\'te kacirmaz, 10 px\'te kacirir', yirmi.durum === 'yer' && on.durum === 'kalk');
ok('5.7 3.5 sn ucus, 4-9 sn bekleme, 2.6 sn inis; inis alanda, kati olmayan karede, yuruyene > 60 px', donguDogru && inisler.every(inisGecerli));
ok('5.8 yuruyen yokken kendiliginden kalkis 12-26 sn sonra', kalkislar.every((d) => d >= 12 && d <= 26));
ok('5.9 serce durumu kare hizindan bagimsiz (60 ve 4 kare/sn, yuruyensiz, 120 sn)', esitJson(sercAnlik(60), sercAnlik(4)));
ok('5.10 kelebek: belirli secim, en cok 24, cicegin 26 px yakininda', esitJson(kel(1), kel(2)) && kel(1).length <= 24 && hepYakin);
ok('5.11 yusufcuk: saz ustunde titrer, 96 px icindeki saza 0.45 sn\'de atilir', asiliSinirda && atilislar.every((a) => a.mesafe <= 96 && yakin(a.sure, 0.45)));
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `yuruyen.js`, `kara.js`, `CanliDunya` ve renderer baglantisi.**
- [ ] **Step 4: Kos** - `node tests/canli-kara.test.mjs`, `node tests/canli-su.test.mjs` PASS.
- [ ] **Step 5: Goz** - 8096'da kus alani (23,30)-(36,34): serceler gagalar, seker; `local.state` adim adim sercenin ustune yuruturken elle cizim -> kacar, uzaga konar; cicek tarhinda kelebek, golun sazlarinda yusufcuk.
- [ ] **Step 6: Commit**

```bash
git add client/js/canli/yuruyen.js client/js/canli/kara.js client/js/canli/dunya.js client/js/render/renderer.js tests/canli-kara.test.mjs tests/run.mjs
git commit -m "Kara canlilari: yuruyen takibi, kacan serceler, kelebek ve yusufcuk"
```

---

### Task 6: Hava ve ortam - yaprak, tohum, bulut golgesi, baca dumani

**Files:**
- Create: `client/js/canli/hava.js`
- Modify: `client/js/canli/dunya.js`, `client/js/render/renderer.js` (`_agaclariTopla`)
- Create: `tests/canli-hava.test.mjs`; Modify: `tests/run.mjs` (`['canli-hava', 'hava canlilari - dusen yaprak, tohum, bulut golgesi, baca dumani']`)

**Interfaces:**
- Consumes: Task 2 `zamanla`, `Havuz`, `TAVAN`; Task 4 Sistem sozlesmesi.
- Produces (`client/js/canli/hava.js`):
  - `agacKaynagiMi(def, durum) -> boolean` = `def?.sallan === 'agac' && durum !== 'empty'`.
  - `Yapraklar({ nesneler, rng })`: kaynaklar `canli` `'yaprak'`/`'tac'` nesneleri + `b.agaclar`; kaynak kutusu `{ x: n.x, y: n.y - n.h*0.6, w: n.w*0.6 }`; aralik 0.3 sn (tek anahtar), gorusteki kaynaklardan rastgele; dogum `(x + (rng-0.5)*w, y + (rng-0.5)*8)`; ad `tac` ise `tac`, degilse `yaprak_t/y/h`'den rastgele; omur 3.2-4.4, dusus 9-15 px/sn, `faz` rastgele; `kare = floor(yas*6 + faz) % 4`; `x += sin(yas*2.2 + faz)*6 + yas*5`, `y += yas*dusus`; `alfa = min(1, (omur - yas)*1.5)`; havuz `TAVAN.yaprak`; `hava`.
  - `Tohumlar({ nesneler, rng })`: `canli: 'tohum'` nesneleri; aralik 0.9 sn; dogum `(n.x, n.y - n.h + 2)`; omur 7-10; `x += yas*7 + sin(yas*1.3 + faz)*4`, `y += -yas*2.4 + sin(yas*2.1 + faz)*2`; `kare = floor(yas*2) % 2`; `alfa = min(1, yas*2, (omur - yas)/1.5)`; havuz `TAVAN.tohum`; `hava`.
  - `Bulutlar({ genislik, yukseklik })`: sayi `min(TAVAN.bulut, max(2, round(genislik*yukseklik / 160000)))`; bulut `i`: `y = (i + hash(i, 21)) / sayi * yukseklik - 32`, `hiz = 4 + hash(i, 22)`, `ofs = hash(i, 23) * (genislik + 180)`; `x = ((t*hiz + ofs) % (genislik + 140 + 40)) - 140 - 20`; yalniz `b.ortam.disari` ve gorusle kesisen; `bulut`.
  - `Dumanlar({ nesneler, rng })`: `bacaX`/`bacaY`'li nesneler; baca noktasi `(n.x - n.w/2 + (n.flipX ? n.w - bacaX : bacaX), n.y - n.h + bacaY)`; baca basina aralik 0.55 sn (yalniz gorusteyse); omur 3; `kare = min(2, floor(yas*1.2))`; `x += sin(yas*1.5 + faz)*3 + yas*4`, `y += -yas*9`; `alfa = max(0, 0.85 - yas/3.2)`; havuz `TAVAN.duman`; `hava`.
  - Renderer `_agaclariTopla() -> Array<{x, y, w, h}>`: `ENTITY.NODE` ve `agacKaynagiMi(Data.nodes[e.k], e.s)`; kutu `_spriteBoxOf(e)`, ayak `e.ry + ayakPay`; gorus + pay icindekiler; yeniden kullanilan dizi ve nesneler.

- [ ] **Step 1: Testi yaz** - `tests/canli-hava.test.mjs`.

```js
ok('6.1 yapraklar gorunen agaclardan; pembe agac tac, digerleri uc yaprak rengi', yapraklar.every(kaynakTacinda) && pembedenTac && renklerYaprak);
ok('6.2 yaprak omru 3.2-4.4, dusus 9-15 px/sn, tavan 24', yapraklar.every(omurSinirda) && enCokYaprak <= 24);
ok('6.3 kaynak agaci yaprak dokur, tukenmis kutuk dokmez', agacKaynagiMi({ sallan: 'agac' }, 'full') && !agacKaynagiMi({ sallan: 'agac' }, 'empty')
  && !agacKaynagiMi({ sallan: 'ot' }, 'full') && entityAgacindanDogdu);
ok('6.4 tohum karahindibadan, 7-10 sn, saga ve yukari suzulur, tavan 12', tohumlar.every(karahindibadan) && sagaYukari && enCokTohum <= 12);
ok('6.5 bulut sayisi alana gore, x formulu, ic mekanda yok', bulutSayisi === 5 && yakin(b0.x, beklenenX) && icBulut === 0);   // 1024x768 -> 5
ok('6.6 duman bacadan cikar (aynali binada aynali), 0.55 sn, 3 sn, yukselir', ilkDuman.every(bacada) && aynaliDogru && yukseliyor);
ok('6.7 gorus disindaki baca ve agac dogurmaz', uzakKamera.listeler.hava.length === 0);
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `hava.js`, `CanliDunya` sistemleri, `_agaclariTopla`.**
- [ ] **Step 4: Kos** - `node tests/canli-hava.test.mjs`, `node tests/canli-su.test.mjs`, `node tests/canli-kara.test.mjs` PASS.
- [ ] **Step 5: Goz** - 8096'da orman kusagi (yaprak, kaynak agaci da), karahindiba tarhi (tohum), Han ve Asevi bacasi (duman), cayirda kayan bulut golgesi.
- [ ] **Step 6: Commit**

```bash
git add client/js/canli/hava.js client/js/canli/dunya.js client/js/render/renderer.js tests/canli-hava.test.mjs tests/run.mjs
git commit -m "Hava canlilari: dusen yaprak, karahindiba tohumu, bulut golgesi, baca dumani"
```

---

### Task 7: Gece - ates bocegi, pencere ve fener parlamasi

**Files:**
- Create: `client/js/canli/gece.js`
- Modify: `client/js/canli/dunya.js`, `client/js/world.js` (`ambiyansIsigi`), `client/js/assets.js` (`surfaceLayers` siniflari tutar), `client/js/render/renderer.js` (`_drawLight` delik gecisi, `_emitNoktalari`, `_drawParilti`)
- Create: `tests/canli-gece.test.mjs`; Modify: `tests/run.mjs` (`['canli-gece', 'gece - ates bocegi vakti, EMIT kumeleri, parlama alfasi, isik tuvali sirasi']`)

**Interfaces:**
- Consumes: Task 1 `ates`, `ates_isik`, `pencere_isik`, `fener_isik`, `zemin_isik`; Task 4 Sistem sozlesmesi, `canliCiz`.
- Produces:
  - `client/js/canli/gece.js`:
    - `ATES_ESIGI = 0.35`; `atesVakti(ortam) -> boolean` = `ortam.disari && ortam.ambiyans <= ATES_ESIGI`.
    - `AtesBocekleri({ nesneler, rng })`: kaynak = `canli: 'yusufcuk'` (saz) ve `uzunOt` nesneleri; vakitse aralik 0.22 sn, gorusteki kaynaktan `(n.x + (rng-0.5)*24, n.y - 4 - rng*14)`; omur 4-7; `x += sin(yas*0.9 + faz)*8`, `y += cos(yas*0.7 + faz)*5`; `kare = sin(yas*6 + faz) > 0 ? 1 : 0`; `alfa = sin(yas/omur * PI)`; vakit degilse yeni dogum yok, var olanlar omrunu bitirir; havuz `TAVAN.ates`. Her bocek `gece`'ye `ates`, `delik`'e ayni konum ve alfayla `ates_isik`.
    - `emitKumeleri(classes: Uint8Array, imgW: number, rx: number, w: number, h: number) -> Array<{ dx: number, dy: number, n: number }>`: `[rx, rx+w) x [0, h)` karesindeki `SURFACE.EMIT` pikselleri, 4-komsulu kumeler, `n >= 3`, soldan saga sirali; `ortX`/`ortY` piksel merkezlerinin (`x - rx + 0.5`, `y + 0.5`) ortalamasi; `dx = round(ortX - w/2)`, `dy = round(ortY - h)` (ayaga gore, negatif).
    - `HAVUZ_DY = 48`; `titreme(tSn, faz) -> number` = `0.9 + sin(t*7 + faz)*0.05 + sin(t*13 + faz)*0.03`; `parlamaAlfa(isik) -> number` = `clamp((0.98 - isik) / 0.88, 0, 1)`.
  - `client/js/world.js`: `ambiyansIsigi() -> number` = ic mekanda ya da faz yoksa `this.light`, degilse `ambientLight(this.timeOfDay, Data.dayPhases)` (HAVA CARPANI YOK). Renderer `ortam.ambiyans` icin bunu kullanir.
  - `client/js/assets.js` `surfaceLayers(url)` donusu `{ layers, masked, classes, w }` (`classes` `surfaceSplit`'ten; maskesizde `null`). Mevcut alanlar aynen.
  - Renderer:
    - `_emitNoktalari(n) -> Array<{dx, dy}> | null`: anahtar `n.dosya|n.rx|n.w`, onbellek `Map`; maske henuz yoksa `null` (sonraki karede tekrar dener), maskesizse `[]`.
    - `_drawLight`: `_drawLitFaces`'ten sonra, `drawImage(lightCanvas)`'tan once, `lc.globalCompositeOperation = 'destination-out'`: `canli.listeler.delik` (`canliCiz(lc, ...)`) ve gorunen NESNE'lerin isiksiz (`!n.isik`) EMIT noktalarindan `-dy <= HAVUZ_DY` olanlar icin `zemin_isik` `(n.x + (n.flipX ? -dx : dx), n.y + 4)`, alfa `0.7 * parlamaAlfa(isik)`.
    - `_drawParilti(list, timeMs)`: `_drawLight`'tan hemen sonra, `_drawWeather`'dan once; `a = parlamaAlfa(currentLight)`, `a <= 0` ise donus. `'lighter'` ile: gorunen NESNE'lerin EMIT noktalari - `n.isik` varsa `fener_isik` alfa `a * titreme(t, n.faz)`, yoksa `pencere_isik` alfa `a`; sonra `source-over` ile `gece` listesi (ates bocekleri).
    - EMIT piksellerinin kendi isigi (W3) DEGISMEZ; bu gorev yalniz hale, zemin havuzu ve ates bocegini ekler.

- [ ] **Step 1: Testi yaz** - `tests/canli-gece.test.mjs` (gercek maske: `decodePNG('assets/sprites/<han dosyasi>.yuzey.png')` + `classifyMask`).

```js
ok('7.1 ates bocegi vakti: disarida 0.1 evet, 0.55 hayir, ic mekanda hayir', atesVakti({ disari: true, ambiyans: 0.1 })
  && !atesVakti({ disari: true, ambiyans: 0.55 }) && !atesVakti({ disari: false, ambiyans: 0.1 }));
ok('7.2 firtina gunduzu ates bocegi yok: renderer ambiyansIsigi kullanir', govde(R, 'render').includes('ambiyansIsigi()')
  && kaynak('client/js/world.js').includes('ambiyansIsigi()'));                                                  // REVIEW FOCUS 4
ok('7.3 vakit bitince yeni dogum yok, var olanlar en cok 7 sn\'de biter', sonraDogan === 0 && yediSonraBos);
ok('7.4 kaynak saz ve uzun ot, 0.22 sn, 4-7 sn, tavan 26, alfa sin', bocekler.every(kaynakYakininda) && enCokBocek <= 26 && alfaDogru);
ok('7.5 her bocege bir parilti ve bir delik', L.gece.length === L.delik.length && L.delik.every((p) => p.ad === 'ates_isik'));
ok('7.6 emitKumeleri: iki pencere iki kume, tek piksel sayilmaz, kare ofseti', esitJson(emitKumeleri(sentetik, 12, 0, 12, 8),
  [{ dx: -3, dy: -5, n: 4 }, { dx: 3, dy: -5, n: 4 }]) && emitKumeleri(sentetik, 12, 0, 12, 8).length === 2 && ikinciKare.length === 1);
ok('7.7 gercek bina maskesi: en az 2 pencere, hepsi resmin icinde', hanKume.length >= 2 && hanKume.every(icinde));
ok('7.8 parlama: gunduz 0, aksam ~0.49, gece 1; titreme 0.82-0.98', parlamaAlfa(1) === 0 && yakin(parlamaAlfa(0.55), 0.489, 0.01)
  && parlamaAlfa(0.1) === 1 && titremeler.every((v) => v >= 0.82 && v <= 0.98));
const dl = govde(R, '_drawLight'), r = govde(R, 'render');      // yardimcilar Task 4'teki gibi
ok('7.9 renderer: delik isik tuvaline destination-out, parilti perdeden sonra', sira(dl, '_drawLitFaces(') < sira(dl, 'delik')
  && sira(dl, 'delik') < sira(dl, 'drawImage(this.lightCanvas') && sira(r, '_drawLight(list') < sira(r, '_drawParilti(') && sira(r, '_drawParilti(') < sira(r, '_drawWeather('));
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `gece.js`, `ambiyansIsigi`, `surfaceLayers`, renderer gecisleri.**
- [ ] **Step 4: Kos** - `node tests/canli-gece.test.mjs` PASS; `node tests/daylight.test.mjs`, `node tests/shadow.test.mjs` PASS.
- [ ] **Step 5: Goz** - 8093 (gece; once 8096'yi kendi PID'iyle durdur): golun sazlarinda ve cayirin uzun otlarinda ates bocekleri; binalarin pencerelerinde hale, kapilarinin onunde sicak havuz; fenerlerin camlarinda titreyen hale; canlilar perdenin altinda koyu; ekran goruntuleri.
- [ ] **Step 6: Commit**

```bash
git add client/js/canli/gece.js client/js/canli/dunya.js client/js/world.js client/js/assets.js client/js/render/renderer.js tests/canli-gece.test.mjs tests/run.mjs
git commit -m "Gece: ates bocekleri, pencere ve fener halesi isik sistemine katildi"
```

---

### Task 8: Yuruyus efektleri - toz, iz, egilme, ot kirintisi

**Files:**
- Create: `client/js/canli/yuruyus.js`
- Modify: `client/js/canli/dunya.js` (`egikKare`), `client/js/render/renderer.js` (iki `nesneKaresi` cagrisi)
- Create: `tests/canli-yuruyus.test.mjs`; Modify: `tests/run.mjs` (`['canli-yuruyus', 'yuruyus efektleri - yolda toz, kumda iz, egilme, ot kirintisi, isinlanma, kalabalik']`)

**Interfaces:**
- Consumes: Task 2 `zeminTablosu`, `ayakZemini`, `Havuz`, `TAVAN`; Task 5 `Kayit` (`adim`, `px/py`, `ux/uy`, `tOnce`).
- Produces (`client/js/canli/yuruyus.js`):
  - Sabitler: `TOZ_ADIM = 7`, `IZ_ADIM = 6`, `OT_ADIM = 6`, `EGILME_ADIM = 3` (px), `EGILME_SN = 0.45`, `IZ_OMUR = 8`, `TOZ_OMUR = 0.6`.
  - `ottaMi(n, x, y) -> boolean` = `n.props.uzunOt && |n.x - x| < 9 && y > n.y - 8 && y <= n.y + 1`.
  - `egilirIzgarasi(nesneler, genislik) -> Map<number, nesne[]>` - `egilir` nesneler ayak karesine gore (`ty * genislik + tx`), bir kez.
  - `class YuruyusEfektleri { constructor({ map, tablo, nesneler, rng }); adim(tSn, b); topla(L, tSn); egikKare(n, tSn) -> number }`:
    - Yuruyen basina (yalniz `adim > 0`) yol parcasi `(px,py) -> (x,y)`, zaman `tOnce -> tSn` dogrusal. Yuruyenin biriktiricileri (`tozD`, `izD`, `otD`, `izSol`; `Map<id, ...>`, ayrilan yuruyenin girdisi silinir) ARTIGI TASIR: efektler yol boyunca tam `TOZ_ADIM` / `IZ_ADIM` / `OT_ADIM` px'te bir, o yay uzunluguna denk gelen nokta ve zamanda dogar (taslaktaki "esigi asinca sifirla" kare hizina bagliydi). Her dogum noktasinda zemin o noktada okunur:
      - toz noktasinda `ayakZemini === 'yol'`: toz `(x - ux*5 + aralik(-1.5, 1.5), y + aralik(-1, 1))`, `ayna` rastgele; cizimde `k = yas/0.6`, `kare = min(2, floor(k*3))`, `y - k*3`; `sira = y - 1`; havuz `TAVAN.toz`; `sirali`.
      - iz noktasinda `'kum'`: `izSol` doner, `yan = izSol ? 2 : -2`, iz `(x - uy*yan, y + ux*yan)`, `kare = |ux| > |uy| ? 1 : 0`; `alfa = min(1, (8 - yas)/3)`; havuz `TAVAN.iz`; `yer`.
      - `su`, `derin`, `cim`, `acik`, `null`: toz ve iz yok.
      - ot noktasinda yakindaki bir nesne icin `ottaMi`: 2 `ot_parca` `(x + aralik(-5,5), y - aralik(3,8))`, `vx` +-20, `vy` -38..-20, yercekimi 80, `zemin = y + aralik(-2,2)`'de durur, omur 0.5-0.85, `alfa = min(1, (omur - yas)*4)`; havuz `TAVAN.otParca`; `hava`.
      - Egilme: parca boyunca `EGILME_ADIM` px'te bir ornek noktada, ayak karesi ve 8 komsusundaki `egilir` nesneler; `dx = n.x - x`, `|dx| < (n.props.uzunOt ? 11 : 6) && y > n.y - 7 && y < n.y + 4` ise `n.egilBitis = t + EGILME_SN`, `n.egilYon = dx < 0 ? 1 : 2` (kare 2 saga, 1 sola yatik - `salla` ile ayni anlam).
    - `egikKare(n, tSn)`: `n.egilBitis > tSn` ise `k = n.egilYon`, `n.flipX && n.kare >= 3` ise `3 - k`; degilse `-1`.
  - `CanliDunya.egikKare(n, tSn)` buna devreder.
  - Renderer: yer ve dik nesne karesi `const ek = this.canli ? this.canli.egikKare(n, t) : -1; kare = ek >= 0 ? ek : nesneKaresi(n, t)` (iki cagri yeri).
  - Uzun otun icindeki yuruyenin bacagini gizlemek bugunku y-siralamayla zaten oluyor (`uzun_ot` `derinlik` 0: ayagi otun ayagindan yukarida olan yuruyen once cizilir); yeni kod yok, test 8.10 sabitler.

- [ ] **Step 1: Testi yaz** - `tests/canli-yuruyus.test.mjs`. Sentetik harita (gercek `meadow_zemin.tsj` tanimiyla, bellekte): 8x4 karo, satir 0 tam yol, satir 1 tam kum, satir 2 tam su, satir 3 tam cim; egilir/uzun ot nesneleri elle. Yuruyusler `Yuruyenler` + `YuruyusEfektleri` ile sahte saatte, 62 px/sn, satir ortasindan (`y = satir*16 + 8`) `x = 20 -> 90.5` yatay (70.5 px) ya da dikey.

```js
ok('8.1 yolda tam 7 px\'te bir toz, toz yol disinda yok', tozlar.length === 10 && tozlar.every(yolda));
ok('8.2 kumda tam 6 px\'te bir iz, sag-sol sirayla, yatayda kare 1 dikeyde 0', izler.length === 11 && sagSolSirayla && yatayKare1 && dikeyKare0);
ok('8.3 iz 8 sn\'de silinir, son 3 sn soluklasir, tavan 140', sekizSonraYok && yakin(alfa(6.5), 0.5) && enCokIz <= 140);
ok('8.4 su, derin ve cimde iz ve toz yok', suYuruyusu.toz === 0 && suYuruyusu.iz === 0 && cimYuruyusu.toz === 0);
ok('8.5 egilir nesne yuruyenin tersine 0.45 sn egilir; aynali 3 karelide kare aynalanir', egikKare(sagdaki, t) === 2
  && egikKare(soldaki, t) === 1 && egikKare(sagdaki, t + 0.46) === -1 && egikKare(aynaliSagdaki, t) === 1);
ok('8.6 uzun otta ~6 px\'te 2 kirinti, kirinti zemine duser', kirintilar.length >= 2 && kirintilar.every((p) => p.vy < 0) && zemindeDurdu);
ok('8.7 isinlanma (kumda 100 px, tek karede 16 ms) iz ve toz birakmaz', isinlanmaSonrasi.iz === izOnce && isinlanmaSonrasi.toz === tozOnce);   // REVIEW FOCUS 2
ok('8.8 60 ve 4 kare/sn duz yuruyus ayni izleri birakir (0.5 px)', izler60.length === izler4.length && izlerYakin(izler60, izler4, 0.5));
ok('8.9 kalabalik: 50 yuruyen gelir gider, tavanlar tutar, takip unutur', tavanlarTuttu && takip.liste.length === 0 && biriktiriciBos);  // REVIEW FOCUS 5
ok('8.10 uzun otun icindeki yuruyen otun arkasinda cizilir', ottaNoktalar.every(([x, y]) => siraAnahtari(ot) > y));
// ottaNoktalar: gercek uzun_ot karosu, |x - ot.x| < 9 ve ot.y - 8 < y < ot.y (ayagin altindaki 1 px'lik bant yalniz kirinti icin)
ok('8.11 renderer: nesne kareleri egikKare\'ye bakar, yuruyenler oyuncu + NPC', (kaynak(Rd).match(/egikKare\(/g) || []).length >= 2
  && govde(R, '_yuruyenleriTopla').includes('ENTITY.NPC') && govde(R, '_yuruyenleriTopla').includes('ENTITY.PLAYER'));
```

- [ ] **Step 2: Kos -> FAIL.**
- [ ] **Step 3: `yuruyus.js`, `CanliDunya.egikKare`, renderer cagrilari.**
- [ ] **Step 4: Kos** - `node tests/canli-yuruyus.test.mjs`, `node tests/canli-kara.test.mjs`, `node tests/nesne.test.mjs` PASS.
- [ ] **Step 5: Goz** - 8096'da elle cizim dongusu (`local.state.x += 1` + `render`, 60 adim): meydan yolunda toz, golun kumunda iz (yatay/dikey iki cizim), cicek tarhinda egilen cicekler, uzun otta kirinti ve gizlenen bacak.
- [ ] **Step 6: Commit**

```bash
git add client/js/canli/yuruyus.js client/js/canli/dunya.js client/js/render/renderer.js tests/canli-yuruyus.test.mjs tests/run.mjs
git commit -m "Yuruyus efektleri: yolda toz, kumda iz, egilen otlar, uzun otta kirinti"
```

---

### Task 9: 2. alt parcadan kalanlar - basamak gecitleri, eski ic mekan ureteci

**Files:**
- Modify: `tools/dunya/nesneSeti.js` (`basamak`: `yurunur`, `taban`)
- Write (uretilen): `assets/tilesets/meadow_nesne.tsj`
- Modify: `tools/dunya/meadowbrookTarif.js` (`BASAMAKLAR` -> gecitler), yerlesim kurali
- Write (uretilen): `assets/maps/meadowbrook.tmj`
- Modify: `tools/gen-indoor-scenes.js` (ust duzey on denetim)
- Modify: `docs/CONTENT.md` (42. bolum "Basamak taşları")
- Test: `tests/meadow-nesne.test.mjs` (3.28), `tests/meadowbrook.test.mjs` (8.23, 8.24)

**Interfaces:**
- Consumes: Task 3'un yeniden uretilmis haritasi (`canli` katmani korunur).
- Produces:
  - `basamak` karosu: `yurunur: true`, `taban: '-6,-8,12,7'` (ayaga gore; 16x10 resmin icinde, tek karede), `engel` YOK. Kimligi degismez (`kimlikleriKoru`).
  - `BASAMAKLAR` (karo, `[tx, ty, dx]`): dereden uc gecit, her biri derenin kati genisligi boyunca uc tas - satir 4: `[55,4,-1],[56,4,1],[57,4,0]`; satir 15: `[54,15,1],[55,15,-1],[56,15,0]`; satir 22: `[54,22,0],[55,22,1],[56,22,-1]`; gol bati kiyisinda iki tasli iskele `[51,26,0],[52,26,1]`. Yerlesim kurali: karede en az 2 su kosesi (`koseHarfi` `'w'`/`'d'`) ve bos; degilse bugunku Turkce hata. Eski tek taslar (`(56,4)`, `(55,15)`, `(55,22)`, `(52,27)`) bu listeye katildi ya da kalkti.
  - `carpismaOto` bugunku `yurunur` kuraliyla tas karelerini 0 yapar (kod degismez).
  - `gen-indoor-scenes.js`: `BUILDINGS` dongusunden ve `patchScenes`'ten ONCE `eskiUreticiDur(BASE_MAP_REL, readJson(BASE_MAP_REL))` ve var olan her `assets/maps/<b.id>.tmj` icin `eskiUreticiDur(rel, readJson(rel))` - hicbir dosyaya yazmadan durur.
  - CONTENT.md "Basamak taşları": taslar yurunur (`yurunur` + `taban`), dere uc yerden taslarla gecilir, golde iskele; yeni tas koyarken taban karesinin yurunur kaldigi ve `npm run harita:carpisma:force` gerektigi.

- [ ] **Step 1: Testleri yaz**

```js
// tests/meadow-nesne.test.mjs
ok('3.28 basamak yurunur, tabani resmin icinde ve tek karede', p(tile('basamak')).yurunur === true && p(tile('basamak')).taban === '-6,-8,12,7'
  && !p(tile('basamak')).engel && tabanResimde('basamak'));
// tests/meadowbrook.test.mjs
ok('8.23 basamak taslari yurunur ve baslangictan ulasilir; 4, 15, 22. satirda dere karsiya gecilir',
  taslar.length === 11 && taslar.every((t) => !kati(...kare(t)) && yolBul('meadowbrook', ...kare(bas), ...kare(t)) !== null)
  && [[4, 54, 58], [15, 53, 57], [22, 53, 57]].every(([ty, x0, x1]) => aralikTam(x0, x1).every((x) => !kati(x, ty))), kapalilar.join(', '));
ok('8.24 eski ic mekan ureteci yazmadan once butun haritalari denetler', sira(GI, 'eskiUreticiDur(BASE_MAP_REL') < sira(GI, 'for (const b of BUILDINGS)')
  && onDenetimTumBinalar);   // on denetim BUILDINGS uzerinde dolasip her var olan .tmj'yi eskiUreticiDur'a veriyor
```

- [ ] **Step 2: Kos -> FAIL** - `node tests/meadow-nesne.test.mjs` (3.28), `node tests/meadowbrook.test.mjs` (8.23, 8.24).
- [ ] **Step 3: Tablo, tarif, on denetim, CONTENT.md.**
- [ ] **Step 4: Uret** - `npm run gen:nesne:force`, `npm run gen:meadowbrook:force`.
- [ ] **Step 5: Elle sinama (otomatik teste konmaz)** - `node tools/gen-indoor-scenes.js --force` -> cikis kodu 1, ilk satir `assets/maps/meadowbrook.tmj: bu harita yeni üreteçle yapıldı ...`; ardindan `git status --short` yalniz bu gorevin dosyalarini gosterir (`data/scenes.json` ve `indoor_*.tmj` DEGISMEDI).
- [ ] **Step 6: Kos** - `node tests/meadow-nesne.test.mjs`, `node tests/meadowbrook.test.mjs`, `node tests/dunya-harita.test.mjs`, `node tests/canli-katman.test.mjs` PASS; `npm test` -> hepsi gecti.
- [ ] **Step 7: Commit**

```bash
git add tools/dunya/nesneSeti.js assets/tilesets/meadow_nesne.tsj tools/dunya/meadowbrookTarif.js assets/maps/meadowbrook.tmj tools/gen-indoor-scenes.js docs/CONTENT.md tests/meadow-nesne.test.mjs tests/meadowbrook.test.mjs
git commit -m "Basamak taslari yurunur: dereden uc gecit, golde iskele; eski ic mekan ureteci once denetler"
```

---

### Task 10: Hata ayiklama kancasi ve son dogrulama

**Files:**
- Modify: `client/js/canli/dunya.js` (`ileri`), `client/js/render/renderer.js` (`zamanOfs`, `ileri`, `kirp`), `client/js/main.js` (`window.__crocus`)
- Test: `tests/canli-cekirdek.test.mjs` (2.12, 2.13)

**Interfaces:**
- Consumes: butun onceki gorevler.
- Produces:
  - `CanliDunya.ileri(sn) -> number`: son `adim`'in kamera/ortam/yuruyen/agac baglamiyla `round(sn*60)` kez `1/60` sn ileri adimlar; yeni `tSn`'yi dondurur.
  - Renderer: `zamanOfs = 0` (ms); `render` butun zaman kullanimlarinda (karo animasyonu, ruzgar, canli, isik titremesi) `timeMs + this.zamanOfs`; `ileri(sn)`: `this.canli?.ileri(sn); this.zamanOfs += sn * 1000`; `kirp(x, y, w, h, olcek = 3) -> string` - dunya pikseli dikdortgenini ana tuvalden en yakin komsu olcekle kopyalayip PNG dataURL dondurur.
  - `main.js`: `window.__crocus = { net, input, world, local, renderer, hud, panels, Data, ileri: (sn) => renderer.ileri(sn), kirp: (...a) => renderer.kirp(...a) }`.

- [ ] **Step 1: Testi yaz**

```js
// tests/canli-cekirdek.test.mjs
ok('2.12 ileri(10) 60 kare/sn adimlariyla ayni canli durumunu verir', esitJson(anlikDunya(ileriyle), anlikDunya(adimlarla)));
ok('2.13 hata ayiklama kancalari bagli', kaynak('client/js/main.js').includes('ileri: (sn) => renderer.ileri(sn)')
  && govde(R, 'render').includes('this.zamanOfs') && govde(R, 'kirp').includes('toDataURL'));
```

- [ ] **Step 2: Kos -> FAIL; Step 3: uygula; Step 4: Kos -> PASS** - `node tests/canli-cekirdek.test.mjs`.
- [ ] **Step 5: Tam takim** - `npm test` -> 57/57 gecti (47 cevrimdisi + 10 cevrimici; yeni sekiz: canli-cizim, canli-cekirdek, canli-katman, canli-su, canli-kara, canli-hava, canli-gece, canli-yuruyus).
- [ ] **Step 6: Commit**

```bash
git add client/js/canli/dunya.js client/js/render/renderer.js client/js/main.js tests/canli-cekirdek.test.mjs
git commit -m "Hata ayiklama: zamani elle ilerletme ve tuvalden kirpma kancalari"
```

- [ ] **Step 7: Tarayicida gunduz (8096)** - Hazirlik'taki gibi baslat, isimle gir. `__crocus.local.state` (ve `local.prev`) ile her noktaya git, `__crocus.ileri(5)`, `__crocus.renderer.render(__crocus.local, null, performance.now())`, `__crocus.kirp(...)` ile tam cozunurluk kirp (dataURL'i sayfada `<img>` olarak goster ya da ekran goruntusu al). Bakilacaklar ve kanitlari:
  - Gol + dere (896, 432 cevresi): dalgacik, isilti, akintinin GOLE dogru akmasi, balik golgesi, ordek ailesi + dumen, nilufer kurbagasi, saz yusufcuklari.
  - Kus alani (23,30)-(36,34): serceler; `local.state.x` 1'er px adimlarla serceye yuruturken elle cizim -> kacar, golgesi kayar, 12+ sn sonra uzaga konar.
  - Cicek ve karahindiba tarhi: kelebek, tohum; orman: yaprak (kaynak agaci dahil); Han/Asevi/Kasap/Bati dukkan/Guney atolye/Demirci bacasi: duman; cayirda bulut golgesi.
  - Yuruyus: meydan yolunda toz, kumda iz (8 sn'de silinir), egilen cicek, uzun otta kirinti ve gizli bacak; uc basamak gecidinden karsiya ve iskeleye yurunur (sunucu da gecirir - gercek tus yuruyusu, `computer` key).
  - Dusuk kare hizi: panel gizliyken 30 sn bekle, sonra `__crocus.renderer.canli.listeler`'deki boylar ve havuzlar tavanlarin altinda (patlama yok).
  - Basarim: gece meydaninda `performance.now()` ile 120 `render` ortalamasi, `renderer.canli = null` ile ayni olcum; fark rapora yazilir (3 ms'yi asarsa dur ve denetleyiciye bildir).
  - `read_console_messages` hatasiz, 404 yok; `canli katmanı` uyarisi yok.
- [ ] **Step 8: Tarayicida gece (8093)** - 8096'yi kendi PID'iyle durdur, gece sunucusunu baslat. Ates bocekleri (saz, uzun ot) ve yerdeki kucuk isik havuzlari; pencere halesi + kapi onu havuzu; fener halesinin titremesi; canlilarin perdenin altinda kararmasi; ic mekana girince canli yok, cikinca yeniden dolar (Review Focus 2). Bitince yalniz kendi PID'ini durdur.
- [ ] **Step 9: Rapor** - en iyi 5-6 kirpim (gunduz gol, kus alani, yuruyus izleri, gece meydan) + basarim farki + varsa sapmalar denetleyiciye. `main`'e merge YOK.

---

## Self-review notlari (yazar)

- Spec kapsami (9. bolum tablosu): kiyi dalgasi -> zaten var (6.1); dalgaciklar, isiltilar, dere akintisi, balik, ordek, kurbaga -> T4; serce, kelebek, yusufcuk -> T5; tohum, yaprak, bulut, duman -> T6; ates bocegi, pencere isigi -> T7 (pencerenin kendi isigi W3'te var, T7 hale ve havuz ekler). Kurallar: kare hizindan bagimsiz + 2 sn -> T2 (2.1-2.4), T5 (5.9), T8 (8.8); gorus + pay ve tavan -> T2 `TAVAN`/`PAY`, T4 4.2/4.9, T6 6.7; perde alti ve isik sistemi -> T4 cizim sirasi, T7. Yuruyus: kose biti -> T2 `ayakZemini`; toz/iz -> T8; egilme -> T8; uzun ot -> y-siralama (8.10) + kirinti (T8); serce kacisi -> T5. 10. bolum `canli` katmani -> T3. 14. bolum kanca -> T10. 15. bolum dersleri: iz cukur + dudak, toz yoldan acik -> T1 1.3/1.4; dogum kare hizindan bagimsiz -> T2.
- Kararlar (spec sessiz): saf harita okuyuculari ve cizim tablosu `shared/` altinda (araclar ve testler dogrudan alir, sunucu almaz); davranis `client/js/canli/` altinda. Ates bocegi esigi gun dongusu parlakligi <= 0.35 (aksam platosu 0.55'te yok, gece 0.10'da var). Her sistemin kendi tohumlu akisi - kare hizi testleri tam esitlik ister. Ordek dumeni ve kurbaga inisi ayri `suIzi` havuzunda (dalgacik tavani dogum sirasina bagli kalmasin). Canavarlar yuruyen sayilmaz (balcik kumda iz birakmasin). Kus alanlari guney cayirinin (canavar spawnlari) disinda uc yer. Basamak: her eski dere tasi uc tasli gecide, gol cifti iki tasli iskeleye donustu - yalitilmis yurunur kare kalmasin.
- Taslaktan bilerek sapilanlar: yuruyus efektleri "esigi asinca sifirla" yerine yol boyunca tam adimda ve artik tasinarak dogar (taslaktaki kare hizina bagliydi); isinlanma yalniz mesafeyle degil hizla ya da 2 sn'den uzun arayla taninir (1 kare/sn'de yurume iz birakir, kapi gecisi birakmaz); serce ucusu ekran disina cikmayi beklemez, 3.5 sn surer (dunya ekrandan buyuk).
- Zaten var, plana alinmadi: kiyi dalgasi karo animasyonu; bos `canli` katmani; karo ozellikleri `canli`/`egilir`/`uzunOt`/`bacaX`/`bacaY`/`yurunur`; pencere ve fener caminin gece kendi isigi (W3 EMIT); fener isigi (`isik: 'lantern'`, direk dibinde); mekansal izgara kirpmasi; ruzgar ve sallanma; uzun otta bacagin gizlenmesi (y-siralama, yalniz test 8.10); basamak tasinin kendi animasyonu.
- Plana alinmadi (acik soru): kapali bolgelerin dunya haritasi resminde gorunmesi - `assets/sprites/ui/world_map.png` hic yok, panel yer tutucu gosteriyor; yeniden uretilemedi.
- Sira mantigi: cizimler (T1) ve cekirdek (T2) once; `canli` katmani (T3) su ve kara canlilarindan once; T4 cizim hattini kurar, sonrakiler yalniz sistem ekler; yuruyen takibi serceyle (T5) gelir, T8 onu kullanir; kalanlar haritayi bir kez daha uretir (T9), `canli` katmani korunur.
