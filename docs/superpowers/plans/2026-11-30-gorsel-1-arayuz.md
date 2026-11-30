# Gorsel Yenileme 1. Parca (Arayuz, Ikonlar, Giris) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Butun arayuzu cigdem moru + safran piksel diline, Pixelify Sans + VT323 yazi tiplerine ve duzgun Turkceye gecirmek; 98 esya ikonunu, hava/harita/yolculuk simgelerini yeniden cizmek; hareketli bir giris manzarasi eklemek - oyunun DAVRANISI degismeden.

**Architecture:** Arayuz DOM + CSS kalir; cerceveler `box-shadow` ile keskin piksel kenar, renkler `:root` degiskenleri. Butun cizimler `tools/` altindaki ureticilerin yazdigi PNG'lerdir: ikonlar harf izgarasi + palet (`tools/ikonlar/`), giris manzarasi katmanlar + parca atlasi (`tools/gen-giris.js`). Istemci giris sahnesini sadece PNG parcalarini `drawImage` ile yerlestirerek oynatir (`client/js/ui/giris.js`); hareket hesabi saf modulde (`client/js/ui/girisHareket.js`) ve testli.

**Tech Stack:** Vanilla ES modules, DOM + CSS, Canvas 2D, Node 24 (tools/tests), `tools/png.js` (encode/decode), sifir yeni bagimlilik.

**Spec:** `docs/superpowers/specs/2026-11-30-gorsel-1-arayuz-design.md` (gorsel referans: `docs/superpowers/specs/2026-11-30-gorsel-taslak.html`)

## Global Constraints

- Kati kural 3: oyunda cizim PNG'den gelir; istemci kodu sekil CIZMEZ, sadece PNG parcasini `drawImage` ile yerlestirir. Prosedurel cizim SADECE `tools/` ureticilerinde.
- Ureticiler var olan dosyanin uzerine `--force` olmadan yazmaz.
- Atlas olculeri degismez: `items.png` 128x208 (16x16, 8 sutun), `weather.png` 64x16, `map_icons.png` 256x16, `line_cart.png`/`line_caravan.png` 64x40.
- Ikon indeksleri degismez: `ITEM_ICONS` sirasi (0..97) = `data/items.json` `icon`.
- Palet (`:root`): bg #1b1622, panel #2b2233, panel-2 #3a2f45, ink #140f18, text #f3e8d2, muted #b3a5bf, saffron #e9a93f, saffron-dark #9c6a2c, crocus #a283d8, crocus-dark #5d4a86, hp #d0524a, st #6fb35a, hu #e0a24a. Ikon dis cizgisi #3b2a2a.
- Yuvarlak kose yok (`border-radius` sadece `50%` - daire), bulanik golge yok (box-shadow blur = 0).
- Yazi: basliklar/dugmeler/saat Pixelify Sans 600, gerisi VT323; metin 20px, en kucuk 17px.
- Yazi tipi dosyalari `assets/fonts/`, yanlarinda `OFL.txt`; hicbir yerde `fonts.googleapis`.
- Kod kimlikleri, dosya adlari, yorumlar ASCII Turkce kalir; OYUNCUYA GORUNEN metin (Task 10-11'den sonra) duzgun Turkce.
- Kullanicinin oyun sunucusu (8080) ve gece sunucusu (8098) ELLENMEZ; gorsel kontrol `dev-tasarim` (8097, ayri veritabani).
- Dal `gorsel-1-arayuz`. Her task sonunda commit + `git push`; commit mesaji Turkce, sonunda `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Kullaniciya ilk gosterim giris ekrani (Task 3 sonu); sonra her task grubu ekran goruntusuyle gosterilir.

## Review Focus

- Telefon genisligi (375x812): yeni cerceve/punto ile pencereler ekrana sigmali ya da kaydirilabilmeli; tasan/erisilemeyen dugme olmamali. -> Task 4 ve 5'in gorsel adimi 375 px'te de bakar.
- Uzun ad/satir (uzun esya adi, uzun tarif, kalite + aciklama): yeni punto ile dukkan/uretim/ipucu satirlari tasmamali, sarmali ya da kirpilmali. -> Task 4 gorsel adimi en uzun adli esyayi (dukkan + ipucu) acar.
- Giris sahnesi dongusu: oyuna girince DURMALI, baglanti kopup giris geri gelince YENIDEN baslamali, iki kez baslatilinca iki dongu olmamali. -> Task 3 testi (enjekte edilmis rAF ile).
- Pencere boyutu/yon degisimi: giris tuvali yeniden olceklenmeli, bulaniklasmamali (tam sayi olcek). -> Task 3 `olcekHesapla` testi + gorsel adimda resize.
- Turkce karakterli karakter adi: "Ayşe", "Gülşen" ile giris ve sohbet calismali. -> Task 10 testi (`sanitizeName`).

---

### Task 1: Yazi tipleri, palet degiskenleri, tasarim sunucusu

**Files:**
- Create: `assets/fonts/pixelifysans/PixelifySans[wght].ttf`, `assets/fonts/pixelifysans/OFL.txt`, `assets/fonts/vt323/VT323-Regular.ttf`, `assets/fonts/vt323/OFL.txt` (kopya: `C:/Users/onura/AppData/Local/Temp/claude/dafa84b2e3d4726e/c0ed9e18-2c96-4dce-90d2-db4e2e28a451/scratchpad/indirilen-fontlar/`; yoksa ayni dosyalar github.com/google/fonts `ofl/pixelifysans`, `ofl/vt323` - kullanici indirme izni verdi)
- Create: `tests/ui-gorsel.test.mjs`, `tests/_ttf.mjs` (cmap okuyucu yardimci)
- Create: `config/tasarim.env` (`PORT=8097`, `DB_FILE=data/db/tasarim.sqlite`)
- Modify: `server/index.js` MIME tablosu (`'.ttf': 'font/ttf'`)
- Modify: `client/css/style.css` (`:root` paleti, iki `@font-face`, `html, body` yazi tipi)
- Modify: `tests/run.mjs` CEVRIMDISI listesi (`['ui-gorsel', 'arayuz gorunusu - yazi tipi, palet, cerceve, ikon, giris']`, `['surface', ...]` satirindan sonra)
- Modify: `.claude/launch.json` (`dev-tasarim`: `node --env-file=config/tasarim.env server/index.js`, port 8097)

**Interfaces:**
- Produces: `tests/_ttf.mjs` -> `ttfKodlari(buf: Buffer): Set<number>` (cmap format 4 + 12); CSS aileleri `'Pixelify Sans'`, `'VT323'`; CSS degiskenleri `--baslik`, `--metin` ve paletteki adlar.

- [ ] **Step 1: Testi yaz** (`tests/ui-gorsel.test.mjs`, kendi `ok()` sayaci, sonunda `process.exit(fail ? 1 : 0)` - `shadow.test.mjs` bicimi)
  - `1. Iki yazi tipi dosyasi ve OFL.txt yerinde` - dort dosya var, TTF'lerin ilk 4 baytı `00 01 00 00`.
  - `2. Turkce harflerin hepsi iki yazi tipinde de var` - `ttfKodlari` ile `'çÇğĞıİöÖşŞüÜâÂ'` her biri.
  - `3. CSS dis yazi tipi adresine baglanmiyor` - `style.css` ve `client/index.html` icinde `fonts.googleapis` / `fonts.gstatic` yok.
  - `4. @font-face yerel dosyalari gosteriyor` - `url('/assets/fonts/pixelifysans/PixelifySans[wght].ttf')` ve `url('/assets/fonts/vt323/VT323-Regular.ttf')` geciyor.
  - `5. Sunucu .ttf'yi font/ttf olarak veriyor` - `server/index.js` metninde `'.ttf': 'font/ttf'`.
  - `6. Palet degiskenleri tanimli` - `:root` blogunda spec'teki 13 ad ve degeri birebir.
- [ ] **Step 2: Calistir, kalmali** - `node tests/ui-gorsel.test.mjs` -> 1-6 KALDI.
- [ ] **Step 3: Uygula** - dosyalari kopyala; MIME satiri; `:root`'u yeni paletle degistir (eski adlar `--border`, `--text-dim` vb. CSS'te kullanildigi yerlerde yeni adlara baglanir - bu task'ta sadece degisken degerleri, kurallar Task 4-5'te); `@font-face { font-family: 'Pixelify Sans'; font-weight: 400 700; ... }`, `'VT323'`; `--baslik: 'Pixelify Sans', monospace; --metin: 'VT323', monospace;`; `body { font-family: var(--metin); font-size: 20px; }`. `config/tasarim.env` + launch.json girisi.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/ui-gorsel.test.mjs` -> 6/6; `npm run test:offline` -> hepsi gecer.
- [ ] **Step 5: Commit + push** - "Yazi tipleri oyunun icinde, yeni palet degiskenleri".

### Task 2: Giris manzarasi katmanlari (uretici)

**Files:**
- Create: `tools/gen-giris.js` (CLI; `--force`), `package.json` script `"gen:giris": "node tools/gen-giris.js"`
- Create (uretilen): `assets/sprites/ui/giris/gok.png`, `daglar.png`, `gol.png`, `tarla.png` (hepsi 320x180), `parcalar.png` + `parcalar.json`
- Modify: `tests/ui-gorsel.test.mjs`

**Interfaces:**
- Produces: `parcalar.json` = `{ "<ad>": { "x", "y", "w", "h" } }`. Adlar (istemci bunlari kullanir): `bulut_0..2`, `cigdem_k_0..2` (kucuk, 3 sallanma karesi), `cigdem_b_0..2` (buyuk), `tac`, `safran`, `yaprak_0..1`, `kus_0..1`, `parilti_0..1` (kisa/uzun). Ayrica `"_cicekler": [[x, y, "k"|"b"], ...]` (tarladaki cigdemlerin yerleri, uretici sabit tohumla secer) ve `"_ufuk": 104`.
- Gorunus taslaktaki `girisKatmanlari()` / `girisCiz()` ile ayni (renkler, ufuk 104, gunes (236,56), daglar, serviler, gol bantlari, on tepe); tek fark: hareketli her sey `parcalar.png`'de, katmanlarda DEGIL.

- [ ] **Step 1: Test ekle**
  - `7. Giris katmanlari 320x180` - dort PNG var, `decodePNG` olcusu 320x180; `daglar/gol/tarla`'da saydam piksel var, `gok`'ta yok.
  - `8. Parca atlasi tam ve sinir icinde` - yukaridaki her ad `parcalar.json`'da, her dikdortgen `parcalar.png` icinde, alani bos degil (en az bir opak piksel).
  - `9. Tarla cicek listesi dolu` - `_cicekler.length >= 60`, hepsi `y > _ufuk`.
- [ ] **Step 2: Calistir, kalmali** (7-9).
- [ ] **Step 3: `tools/gen-giris.js` yaz** - `tools/png.js` `Canvas` ile; taslaktaki cizimleri PNG'ye tasi; `save()` deseni `gen-placeholder-assets.js` gibi (`--force` yoksa var olan dosyayi atla). `npm run gen:giris`.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/ui-gorsel.test.mjs` 1-9.
- [ ] **Step 5: Katmanlari gozle kontrol** - dort katmani ve atlasi `Read` ile 3x buyuterek bak (gunes dag ustunde gorunuyor, gol bantlari, cicek kareleri ayni boyda).
- [ ] **Step 6: Commit + push** - "Giris manzarasi: PNG katmanlari ve parca atlasi".

### Task 3: Giris ekrani (istemci) - kullaniciya ILK gosterim

**Files:**
- Create: `client/js/ui/girisHareket.js` (saf, DOM yok), `client/js/ui/giris.js`
- Modify: `client/index.html` (`#login`: arka plan `<canvas id="login-bg" width="320" height="180">`, logo, alt yazi; `#login-hesap` adimi GIZLI; mevcut karakter adimi `#login-karakter`), `client/css/style.css` (Giris ekrani bolumu), `client/js/main.js` (sahne baslat/durdur)
- Modify: `tests/ui-gorsel.test.mjs`

**Interfaces:**
- Consumes: Task 2 `parcalar.json` adlari, `_cicekler`, `_ufuk`.
- Produces (`girisHareket.js`):
  - `olcekHesapla(ekranW: number, ekranH: number): number` - `Math.max(1, Math.ceil(Math.max(ekranW / 320, ekranH / 180)))`
  - `sarmala(x: number, w: number): number` - `[0, w)` araligina modulo (negatif dahil)
  - `cicekKaresi(t: number, faz: number, ruzgar: number): 0|1|2` - 0 orta, 1 sol, 2 sag
  - `parcaKonumu(p: {x0, y0, v, faz, genlik}, t: number, W: number): {x, y}` - x saga kayar + sarmalanir, y sinusle dalgalanir; donen degerler TAM SAYI
- Produces (`giris.js`): `class GirisSahnesi { constructor(canvas, { raf = requestAnimationFrame, caf = cancelAnimationFrame } = {}); yukle(): Promise<void>; baslat(): void; durdur(): void; get calisiyor(): boolean }`
- Hesap adimi id'leri (2. parca baglar): `#login-hesap`, `#hesap-eposta`, `#hesap-sifre`, `#hesap-giris`, `#hesap-kayit`, `#hesap-unuttum`, `#hesap-durum`.

- [ ] **Step 1: Test ekle** (Node `girisHareket.js` ve `giris.js`'i dogrudan import eder; `giris.js` DOM'a sadece metot icinde dokunur)
  - `10. olcekHesapla` - `(1920,1080)->6`, `(1366,768)->5`, `(375,812)->5`, `(320,180)->1`, `(100,50)->1`.
  - `11. sarmala` - `(330,320)->10`, `(-5,320)->315`, `(0,320)->0`.
  - `12. parcaKonumu tam sayi ve ekrani dolasiyor` - 1000 rastgele `t` icin `x` tam sayi ve `-10 <= x < W + 10`.
  - `13. GirisSahnesi iki kez baslatilinca tek dongu` - sahte `raf` (istekleri sayan), `baslat(); baslat();` -> bekleyen istek 1.
  - `14. durdur donguyu keser, baslat yeniden acar` - `durdur()` sonrasi `caf` cagrildi, `calisiyor === false`; tekrar `baslat()` -> `true`.
  - `15. Hesap adimi isaretlemede var ve gizli` - `index.html`'de `id="login-hesap"` ve ayni etikette `hidden` sinifi; yedi id'nin hepsi geciyor.
- [ ] **Step 2: Calistir, kalmali** (10-15).
- [ ] **Step 3: Uygula** - `girisHareket.js` fonksiyonlari; `GirisSahnesi` sadece `drawImage` (katmanlar + `parcalar.json` dikdortgenleri), tuval CSS'te ekrani kaplar, `olcekHesapla` ile `image-rendering: pixelated` tam sayi olcek, kirpma ortadan. `main.js`: sayfa acilinca `baslat()`, `loginScreen.classList.add('hidden')` yanina `durdur()`, `net.on('close')` icinde giris gorunurken `baslat()`. Giris paneli taslaktaki gibi (logo Pixelify Sans saffron + ink golge).
- [ ] **Step 4: Calistir, gecmeli** - `node tests/ui-gorsel.test.mjs` 1-15; `npm run test:offline`.
- [ ] **Step 5: Gorsel kontrol** - `preview_start dev-tasarim`; giris ekrani 1366x768 ve 375x812 ekran goruntusu; konsol hatasi yok; isim yaz -> gir -> oyun acilir; `__crocus` yokken bile tuval artik guncellenmiyor (iki goruntu arasinda tuval piksel ozeti ayni); pencereyi yeniden boyutlandir -> keskin. Hesap adimini gecici olarak gorunur yapip (javascript_tool, kaydetmeden) goruntusunu al.
- [ ] **Step 6: Commit + push**, sonra kullaniciya iki ekran goruntusunu (`SendUserFile`) goster ve gorusunu al; geri bildirim varsa uygula, yeniden goster.

### Task 4: Pencereler (genel stil + butun paneller) ve `ui.png`'nin kaldirilmasi

**Files:**
- Modify: `client/css/style.css` bolumleri: Genel panel, Envanter, Ugraslar, Karakter, Uretim, Diyalog, Dukkan ve Ulasim, Kalite, Tapu, Insa ve sandik, Pazar, Kiralik, Harita paneli (+ 622-755 arasi ek bolumler)
- Modify: `client/index.html` (pencere basliklari/dugme siniflari gerekirse - islev ayni)
- Delete: `assets/sprites/ui/ui.png`; `tools/gen-placeholder-assets.js` icinde `genUI()` ve cagrisi
- Modify: `tests/ui-gorsel.test.mjs`

**Interfaces:**
- Consumes: Task 1 degiskenleri.
- Produces: ortak siniflar - `.panel` (pencere), `.btn`, `.btn.ana`, `.yuva`/`.slot` (+ `.sel`), `.ipucu`; kalite renkleri `--q-uyduruk`, `--q-siradan`, `--q-kaliteli`, `--q-ender`, `--q-kusursuz`, `--q-efsanevi` (yeni palete uydurulmus, koyu panelde okunur).

- [ ] **Step 1: Test ekle**
  - `16. Bulanik golge yok` - `style.css`'teki her `box-shadow` degerinin virgulle ayrilmis her parcasinda (inset haric) 3. uzunluk 0 ya da yok.
  - `17. Yuvarlak kose yok` - her `border-radius` degeri `0` ya da `50%`.
  - `18. ui.png emekli` - `style.css`'te `var(--ui)` / `ui.png` yok; dosya yok; `gen-placeholder-assets.js`'te `genUI` yok.
  - `19. Kalite renkleri tanimli` - alti `--q-*` degiskeni `:root`'ta.
- [ ] **Step 2: Calistir, kalmali** (16-19).
- [ ] **Step 3: Uygula** - spec bolum 6'daki cerceve/dugme/yuva/ipucu kurallari; her pencere bolumu yeni siniflara; islevi degistiren hicbir DOM/JS degisikligi yok.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/ui-gorsel.test.mjs`; `npm run test:offline`.
- [ ] **Step 5: Gorsel tur** (`dev-tasarim`, 1366x768 VE 375x812): canta, karakter, harita, ugraslar, uretim, diyalog, dukkan (en uzun adli esyanin satiri + ipucu), yolculuk, arazi, insa, tabela, depo, pazar, kira - her birini ac, goruntu al, tasma/erisilemeyen dugme yok. Acilmasi zor olanlar (tapu, kira, pazar) icin `__crocus.panels` uzerinden ac.
- [ ] **Step 6: Commit + push**; goruntuleri kullaniciya goster.

### Task 5: HUD, esya cubugu, sohbet, menu, dokunmatik, gecis perdesi

**Files:**
- Modify: `client/css/style.css` bolumleri: Sahne gecis perdesi, HUD, Hotbar, Sohbet, Menu dugmeleri, Dokunmatik, Kucuk ekran

- [ ] **Step 1: Uygula** - taslaktaki HUD: sol ust kutu (can/takat/aclik cubuklari, ic parlama/golge), sag ust kutu (saat Pixelify Sans saffron, hava, ping, akce), esya cubugu `.yuva` bicimi + numara + adet, secili yuva saffron halka, sohbet kutusu yari saydam panel, menu dugmeleri `.btn`, dokunmatik dugmeler (daire `50%` serbest), gecis perdesi koyu bg + Pixelify Sans etiket. Test 16-17 bu bolumleri de kapsar.
- [ ] **Step 2: Calistir** - `node tests/ui-gorsel.test.mjs` gecer.
- [ ] **Step 3: Gorsel kontrol** (1366x768, 375x812 + dokunmatik): HUD okunur, esya cubugu/menu/sohbet ust uste binmiyor; gece sahnesinde (`START_TOD` gerekmez, HUD karanlik perdeden etkilenmez) okunur.
- [ ] **Step 4: Commit + push**; goruntu goster.

### Task 6: Ikon araci + 0-33 (malzeme, gida, iksir)

**Files:**
- Create: `tools/item-icons.js` (`export const ITEM_ICONS = [...]` - `gen-placeholder-assets.js`'teki dizi BIREBIR tasinir)
- Modify: `tools/gen-placeholder-assets.js` (`import { ITEM_ICONS } from './item-icons.js'`, yerel dizi silinir)
- Create: `tools/ikonlar/palet.js`, `tools/ikonlar/esya-1.js`, `tools/gen-ikonlar.js`; `package.json` script `"gen:ikonlar": "node tools/gen-ikonlar.js"`
- Modify (uretilen): `assets/sprites/items/items.png`
- Modify: `tests/ui-gorsel.test.mjs`

**Interfaces:**
- Produces:
  - `tools/ikonlar/palet.js` -> `export const PALET = { '<harf>': '#rrggbb', ... }` (ortak; `K` = `#3b2a2a` dis cizgi; `.` = saydam)
  - `tools/ikonlar/esya-N.js` -> `export const IKONLAR = { '<ITEM_ICONS adi>': ['16 karakter' x 16 satir], ... }`
  - `tools/gen-ikonlar.js` -> `export function esyaAtlasi(eskiRgba?: Uint8Array): { w: 128, h: 208, rgba: Uint8ClampedArray, eksik: string[] }` (izgarasi olmayan ad icin ESKI atlastaki hucreyi aynen kopyalar ve `eksik`'e ekler); CLI sadece dogrudan calistirildiginda yazar (`import.meta.url` = `process.argv[1]` kontrolu), `--force` ister.
- Stil kurallari (spec 8): dis cizgi K, isik sol ust, 2-3 ton, dithering yok, kenarda 1 px bosluk, malzeme aileleri ortak renk.

- [ ] **Step 1: Test ekle**
  - `20. ITEM_ICONS ayri modulde ve 98 ad` - `tools/item-icons.js` 98 eleman; `gen-placeholder-assets.js` artik dizi TANIMLAMIYOR.
  - `21. Her izgara 16x16 ve sadece palet harfleri` - butun `esya-*.js` dosyalari.
  - `22. Her izgaranin adi ITEM_ICONS'ta var` (yanlis yazilmis ad yakalanir).
  - `23. Ilk grup tamam` - `ITEM_ICONS[0..33]` hepsinin izgarasi var.
  - `24. Atlas olcusu ve dolu hucreler` - `items.png` 128x208; 0..97 her hucrede en az bir opak piksel.
- [ ] **Step 2: Calistir, kalmali** (20-24).
- [ ] **Step 3: Uygula** - `item-icons.js`'e tasima; palet; 34 izgara (taslaktaki odun/balta/ekmek/iksir/bakir stilinde, 16x16'ya buyutulmus); arac; `npm run gen:ikonlar -- --force`.
- [ ] **Step 4: Calistir, gecmeli** - `node tests/ui-gorsel.test.mjs`; `node tests/sprite-format.test.mjs`; `node tests/content.test.mjs`.
- [ ] **Step 5: Gozle kontrol** - atlasi 4x buyutup `Read`; ayni malzeme ayni renk, okunur; ayrica oyunda canta/esya cubugu.
- [ ] **Step 6: Commit + push**; atlas goruntusunu kullaniciya goster.

### Task 7: Ikonlar 34-68 (alet, silah, giysi, taki, para, kitap, deri/kumas, cicek, bal, sut, peynir, mesale, kova, celik kulce, mum)

**Files:** Create `tools/ikonlar/esya-2.js`; Modify `tools/gen-ikonlar.js` (esya-2'yi birlestir), uretilen `items.png`, `tests/ui-gorsel.test.mjs`.

- [ ] **Step 1: Test** - `25. Ikinci grup tamam` - `ITEM_ICONS[34..68]` izgarasi var.
- [ ] **Step 2: Calistir, kalmali.**
- [ ] **Step 3: Uygula** - 35 izgara; silahlar ve aletlerde metal ailesi: bakir turuncu (`#d98c4a`/`#f6be86`), demir gri, celik mavimsi gri; sap ahsabi ortak. `npm run gen:ikonlar -- --force`.
- [ ] **Step 4: Gecmeli** - testler; gozle atlas.
- [ ] **Step 5: Commit + push.**

### Task 8: Ikonlar 69-97 (zirh kademeleri, deri zirh, kalkan, demir ok, iki elliler, giysiler, asa, sapka, baliklar)

**Files:** Create `tools/ikonlar/esya-3.js`; Modify `tools/gen-ikonlar.js`, uretilen `items.png`, `tests/ui-gorsel.test.mjs`.

- [ ] **Step 1: Test** - `26. Butun ikonlar yeni` - `esyaAtlasi().eksik` BOS (98'in hepsinin izgarasi var).
- [ ] **Step 2: Calistir, kalmali.**
- [ ] **Step 3: Uygula** - 29 izgara; ayni parcanin bakir/demir/celik halleri AYNI SEKIL, farkli metal ailesi (kademe rengi okunur olmali); `fish_carp`/`fish_eel`/`fish_grilled`/`fish_soup` birbirinden ayirt edilir. `npm run gen:ikonlar -- --force`.
- [ ] **Step 4: Gecmeli** - testler; gozle atlas; oyunda canta + karakter penceresi.
- [ ] **Step 5: Commit + push**; tam atlasi kullaniciya goster.

### Task 9: Hava ikonlari, harita simgeleri, yolculuk cizgileri

**Files:** Create `tools/ikonlar/hud.js` (`HAVA` 4 izgara 16x16: acik, yagmur, sis, firtina - `data/weather.json` sirasi; `HARITA` 16 izgara 16x16: `data/mapicons.json` `icons` sirasi castle..board; `CIZGI` 2 izgara 64x40: `line_cart`, `line_caravan`); Modify `tools/gen-ikonlar.js` (uc dosyayi da yazar); uretilen `assets/sprites/ui/weather.png`, `map_icons.png`, `line_cart.png`, `line_caravan.png`; Modify `tools/gen-placeholder-assets.js` (`genWeatherIcons`, `genMapIcons`, `genTravelLineArt` ve cagrilari silinir - tek kaynak yeni arac); `tests/ui-gorsel.test.mjs`.

- [ ] **Step 1: Test**
  - `27. Hava ve harita izgaralari sira ve olcude` - `HAVA` 4, `HARITA` adlari `mapicons.json` `icons` anahtarlariyla birebir ve ayni sirada, hepsi 16x16; `CIZGI` 64x40.
  - `28. Uretilen dosyalar dogru olcude ve dolu` - dort PNG olculeri, her hucre dolu.
  - `29. Eski ureticide bu bolumler yok` - `genWeatherIcons|genMapIcons|genTravelLineArt` gecmiyor.
- [ ] **Step 2: Calistir, kalmali.**
- [ ] **Step 3: Uygula**, `npm run gen:ikonlar -- --force`.
- [ ] **Step 4: Gecmeli** - `node tests/ui-gorsel.test.mjs`, `node tests/map.test.mjs`, `node tests/daylight.test.mjs`, `node tests/sprite-format.test.mjs`.
- [ ] **Step 5: Gozle** - HUD hava ikonu, M paneli simgeleri, yolculuk penceresi.
- [ ] **Step 6: Commit + push.**

### Task 10: Turkce 1 - arayuz ve sunucu mesajlari

**Files:**
- Modify: `client/index.html`, `client/js/**/*.js` (oyuncuya gorunen dizgiler: etiket, dugme, ipucu, bildirim, hata), `server/**/*.js` (oyuncuya giden mesajlar: `error(...)`, `S2C.ERROR`, sistem sohbeti, `throw new Error('...')` metni oyuncuya ulasanlar)
- Modify: bu metinleri birebir karsilastiran testler (`tests/*.test.mjs`)
- Modify: `tests/ui-gorsel.test.mjs`

- [ ] **Step 1: Test ekle**
  - `30. index.html metninde ASCII-Turkce kalinti yok` - etiketleri soyulmus metinde su kaliplar YOK (buyuk/kucuk duyarsiz, kelime sinirli `\b`): `['Canta', 'Ugras', 'Ugraslar', 'akce', 'Uretim', 'Insa', 'Dukkan', 'Kusan', 'Kos', 'Tikla', 'Surukle', 'birak', 'adin', 'Sac', 'Yon', 'tuslari', 'Bosluk', 'yakinlastir', 'uzaklastir']`. Dizi testte tek sabit (`ASCII_KALIPLAR`); Task 11 ona ekler.
  - `31. Turkce harfli karakter adi gecerli` - `sanitizeName('Ayşe') === 'Ayşe'`, `sanitizeName('Gülşen İ.') !== null`.
- [ ] **Step 2: Calistir** - 30 KALDI, 31 durumu not edilir (geciyorsa kural zaten dogru: test kalir, koruyucu).
- [ ] **Step 3: Uygula** - butun oyuncuya gorunen dizgiler duzgun Turkce; kimlik/anahtar/yorum/konsol gunlugu ASCII kalir. Bir test oyuncu metnini karsilastiriyorsa: mumkunse `id`/kod uzerinden karsilastiracak sekilde duzelt, degilse yeni metne guncelle.
- [ ] **Step 4: Gecmeli** - `npm test` (tam; cevrimici paketler sunucu mesajlarina bakar).
- [ ] **Step 5: Commit + push.**

### Task 11: Turkce 2 - veri dosyalari ve harita etiketleri

**Files:**
- Modify: `data/*.json` oyuncuya gorunen alanlar (`name`, `desc`, `description`, `label`, `title`, `text`, `hint`, `lines`, `message` ve dosyaya ozel benzerleri): items, recipes, npcs, skills, scenes, resource_nodes, passives, buildables, effects, stations, mobs, quality, lights (`types[].name`), weather, daycycle, travel, crops, buildings, market
- Modify: `assets/maps/*.tmj` obje `label` ozellikleri (Tiled metni - JSON duzenlenir) ve bu etiketleri ureten `tools/gen-*.js` dizgileri (yeniden uretimde geri gelmesin)
- Modify: ilgili testler, `tests/ui-gorsel.test.mjs`

- [ ] **Step 1: Test ekle**
  - `32. Verideki oyuncu metinlerinde ASCII-Turkce kalinti yok` - `ASCII_KALIPLAR` + `['Kutugu', 'Mese', 'Hus', 'Kumas', 'Celik', 'Bakir', 'Kilic', 'Zirh', 'Gomlek', 'Agac', 'Iksir', 'Isik', 'Mesale', 'Sut', 'Yagmur', 'Firtina', 'Acik', 'Kucuk', 'Buyuk', 'Guzel']` `data/*.json`'daki oyuncu alanlarinda ve `.tmj` `label`'larinda YOK. (`Cam` belirsiz - cam/çam - listede YOK; elle bakilir.)
  - `33. Kimlikler ASCII kaldi` - butun `data/*.json` dosyalarindaki `id`, `item`, `icon` adi, `skill`, `tool` gibi anahtar DEGERLERI `/^[a-z0-9_:.-]+$/i` (yanlislikla kimlik cevrilmesini yakalar); `node tests/content.test.mjs` zaten her referansin var oldugunu sinar.
- [ ] **Step 2: Calistir, kalmali** (32).
- [ ] **Step 3: Uygula** - alan alan duzgun Turkce ("Meşe Kütüğü", "Çam Kütüğü", "Huş Kütüğü", "akçe"...); ozel adlar (Meadowbrook, Darkwood...) aynen.
- [ ] **Step 4: Gecmeli** - `npm test` tamami.
- [ ] **Step 5: Gozle** - dukkan, uretim, canta ipucu, harita ipucu (kapi etiketleri), ugraslar.
- [ ] **Step 6: Commit + push.**

### Task 12: Son tur ve belgeler

**Files:**
- Modify: `docs/CONTENT.md` (yeni bolum "ARAYUZ VE IKONLAR (gorsel yenileme 1)": palet, yazi tipleri + lisans, ikon izgarasi nasil duzenlenir / `npm run gen:ikonlar -- --force`, giris katmanlari ve `parcalar.json`, Turkce metin kurali)
- Modify: spec'e "uygulandi" notu yok (HISTORY git'te); hafiza notu guncellenir

- [ ] **Step 1:** `npm test` tamami -> 35 paketin hepsi gecer (34 + ui-gorsel).
- [ ] **Step 2:** Tam gorsel tur `dev-tasarim`'da: giris (masaustu + telefon), HUD, butun pencereler, gece sahnesi; konsol hatasi yok.
- [ ] **Step 3:** CONTENT.md bolumu.
- [ ] **Step 4:** Commit + push; kullaniciya ozet + ekran goruntuleri; merge'u kullanici isterse.
