# Yuzey maskesi: yone tepki veren on yuzler (BLOK W3)

Tarih: 2026-09-22. Dal: `blok-w-golgeli-isik` (W1 golge, W2 on yuz seridi
uzerine). Kullanici karari: yuzeyler isigin yonune tepki versin (Graveyard
Keeper / Eastward hissi), yuzeyin yonunu 4-5 duz renkle boyanmis bir maske
PNG'si soylesin, maskeleri simdilik uretici arac cikarsin.

## 1. Amac

W2 sonrasi her sprite ayaginin dibindeki zeminin isigini bir butun olarak
aliyor: mesale kayanin solundayken kayanin sag yuzu de ayni parlaklikta,
agacin tepesi govdesiyle ayni. Gercek pixel oyunlarinda yuzeyin yonu var:
sol yuz isik soldayken yanar, cati yerdeki isiktan etkilenmez, pencere
kendi isigini verir.

Sanatci hangi pikselin hangi yuz oldugunu KENDISI soylemek istiyor
("duvarlar, kayalar ve agaclar"). Kod tahmin etmez; maske yoksa bugunku
davranis (her sey on yuz) aynen kalir.

## 2. Maske dosyasi (sanatcinin dokundugu tek sey)

`X.png` sprite'inin yanina ayni boyutta `X.yuzey.png`. Ayni kare duzeni,
sadece duz renkler. Renk toleransi yok - tam deger:

| Renk (RGB, alfa 255) | Sinif   | Anlam |
|----------------------|---------|-------|
| bos / saydam         | FRONT   | on yuz - bugunku davranis, varsayilan |
| 255,0,0 kirmizi      | TOP     | ust / yatay: yerdeki isik ulasmaz, alcaksa biraz |
| 0,255,0 yesil        | LEFT    | sol yuz: isik soldaysa yanar |
| 0,0,255 mavi         | RIGHT   | sag yuz: isik sagdaysa yanar |
| 255,255,255 beyaz    | EMIT    | kendi isigi: gece hep aydinlik (pencere, firin agzi) |

Baska renk = FRONT sayilir, sessizce. Testler uretici aracin ciktisinda
palet disi renk olmadigini denetler.

Maske SADECE su sprite'lar icin aranir: kaynak node (`sprite`,
`spriteEmpty`), istasyon, yapi (`sprite`, `spriteOpen`, `spriteRuined`;
tarla haric), pazar standi (4 yon), kiralik tabelasi ve tileset
(`crocus_terrain.yuzey.png`). Karakter, canli, ekin, esya ikonu icin
aranmaz: canli bir tabeladir, on yuzdur.

Maske yoksa 404 normaldir; konsola tek satir uyari, oyun ayni devam eder.

## 3. Aydinlatma kurali

Her sprite icin (her karede, ekrandaki isik listesinden):

```
for isik L (wx, wy, r) in ekrandaki isiklar:
  d = |L - ayak|; d >= r ise atla
  ayak L'nin gorus cokgeninin DISINDAYSA atla   (cokgen zaten onbellekte)
  w = 1 - d / r
  v = (L - ayak) / d                             (ayaktan isiga birim vektor)
  on   += w * max(0,  v.y)     # ekran y asagi: isik guneydeyse on yuz
  sol  += w * max(0, -v.x)
  sag  += w * max(0,  v.x)
  toplam += w
pay[FRONT] = on / toplam, pay[LEFT] = sol / toplam, pay[RIGHT] = sag / toplam
(toplam 0 ise hepsi 0)
pay[TOP] = 1 (yone bakmaz)
```

Cizim W2 ile ayni: ayagin dibindeki 1 px'lik zemin seridi (butun isiklarin
toplami, gorunurluk dahil) sprite boyuna gerdirilir. Fark: sprite artik
sinif katmanlarina bolunmus; her sinif kendi payiyla (globalAlpha = pay)
cizilir ve kendi siluetiyle kirpilir.

TOP icin ek: ayaktan yukseklik ile solme. `topFade` px'te (varsayilan 24)
sifir. Kaya ustu (12 px) yari aydinlik, cati (32+) karanlik, yerdeki
duz yama (0-8 px) neredeyse zemin kadar aydinlik. FRONT/LEFT/RIGHT icin
W2'deki hafif tepe kararmasi (`YUZ_TEPE_KARARMA`) aynen kalir.

EMIT: maskede o piksellerin alti tamamen temizlenir (destination-out);
serit yok, parlama yok.

Isik yoksa (gunduz) hicbiri calismaz - `_drawLight` zaten erken doner.

## 4. Mimari

### shared/surface.js (yeni, saf - DOM yok, testlenebilir)
- `SURFACE = { FRONT:0, TOP:1, LEFT:2, RIGHT:3, EMIT:4 }`, `SURFACE_COLORS`
  (palet - uretici arac da BURADAN okur, tek dogruluk kaynagi).
- `classifyMask(rgba, n)` -> Uint8Array sinif/piksel.
- `splitByClass(rgba, classes, cls)` -> yeni rgba: sadece o sinifin
  pikselleri, digerleri saydam. Maskesi olmayan sayfa: FRONT = kendisi.
- `tileNeedsFace(classes, rgba, ...)` -> tile'da FRONT/LEFT/RIGHT/EMIT
  opak pikseli var mi (kosulu: run'a girer mi).
- `directionShares(fx, fy, lights, gorunur)` -> `{front, left, right}`.
- `starAngles(poly, cx, cy)`, `pointInStar(poly, angles, cx, cy, px, py)`:
  gorus cokgeni yildiz-sekilli (merkezden acisal sirali); acida ikili arama,
  yaricap karsilastirma.

### client/js/assets.js
- `buildMaskManifest()` -> maske aranacak sprite URL'leri (bolum 2 listesi).
- `loadSurfaceMasks(urls)` -> `X.yuzey.png` dener; basarili olanlar
  `maskReady`'ye. Hata = tek `console.info`.
- `surfaceLayers(url)` -> `{ layers: Canvas|null x5, has: bool x5 }` tembel,
  onbellekli. Maske yoksa `{ layers:[img,null,null,null,null] }`.

### client/js/render/tilemap.js
- Tileset yuklenirken `crocus_terrain.yuzey.png` denenir; varsa
  `ts.surface = { layers, needsFace: Uint8Array(tileCount) }`.
- `faceRuns`: dizi tabani kosulu `_tileNeedsFace(tx, ty)`: maske varsa
  `needsFace[local]`, yoksa `tileIsFace(name)`.
- `drawTileTo(ctx, tx, ty, dx, dy, cls)`: `cls` verilirse sinif katmanindan
  cizer (maske yok: cls===FRONT && tileIsFace ise ts.image, degilse hic).
  `needsFace` olmayan tile (zemin) hic bir silueta girmez - cit araligindan
  gorunen cimen zemin isigini korur.

### client/js/render/renderer.js
- `_golgeBilgisi` kaydina `acilar` (tembel) eklenir.
- `_drawLitFaces` sinif katmanlariyla: yuz tuvali x4 (FRONT, TOP, LEFT,
  RIGHT), siluet tuvali x5 (+EMIT). Sprite basina: pay hesabi, sinif basina
  serit + siluet cizimi. Sonda: yuz_c &= sil_c; maske -= sil_c (5); maske
  += yuz_c (4). Bos sinif atlanir.
- Maske uygun entity turleri (NODE, STATION, BUILD-tarla-haric, STALL,
  RENTAL) dogrudan `surfaceLayers` ile cizilir (`_spriteFileOf(e)` -
  `_spriteBoxOf` ile ortak); digerleri `_drawEntity` ile FRONT siluetine.
- `_spriteBoxOf` ve `_spriteFileOf` tek yardimcidan turetilir.

### data/lights.json
```
"surfaces": { "enabled": true, "topFade": 24 }
```
`enabled:false` = W2 davranisi (her sey FRONT, pay 1). `shadows:false`
hala her seyi kapatir (W oncesi).

### tools/gen-placeholder-assets.js
- `autoMask(cv)`: siluetten tahmin. Opak kutu (bbox): ust %30 -> TOP;
  kalan satirlarda sol %25 -> LEFT, sag %25 -> RIGHT; ortasi FRONT.
  Kutu yuksekligi <= 10 px (kutuk, yama, tarla, olta yeri) -> tamamen TOP.
- Node, istasyon, yapi (tarla haric), yikinti, stant, tabela icin
  `X.yuzey.png` yazar (`save` ile - var olani ezmez, `--force` ezer).
- Tileset: `tileIsFace` isimleri bos (FRONT), diger her sey TOP.
- `_LAYOUT.txt` dosyalarina maske notu.

### tools/png.js
- `decodePNG(buffer)`: kendi encoder'imizin urettigi 8-bit RGBA, sikistirma
  0, filtre 0-4. Baska bicim -> hata. Testler icin.

## 5. Performans hedefi
W2 ile ayni siniftan: 100 entity'de <= 5 ms (W2: 3 ms). Tam boy tuval
islemi sayisi 9 temizleme + 13 bilesim, dunya cozunurlugunde (~600x340).
Pay hesabi: sprite x ekrandaki isik, cokgen yildiz aramasi O(log n).

## 6. Test
- `tests/surface.test.mjs` (cevrimdisi): palet siniflandirma (tam renk,
  yakin renk FRONT, saydam FRONT), `splitByClass`, `tileNeedsFace`,
  `directionShares` (on/sol/sag/arka isik; iki isik; gorunmeyen isik;
  isik yok), `starAngles`/`pointInStar` (kare engelli cokgen: engel
  arkasi disarida, onu iceride). Uretici arac ciktisi: bolum 2'deki her
  sprite icin maske var, olcu esit, sadece palet renkleri; tileset maskesi
  var ve olcusu esit. Kaynak-metin: renderer sinif katmanlari, tilemap
  fallback, assets manifest listesi.
- `tests/run.mjs`'e kaydedilir; `tests/shadow.test.mjs`'deki W2
  kontrolleri gerekirse yeni fonksiyon adlarina uyarlanir.
- Gorsel kontrol: `npm run dev:night` (8098) ile agac/kaya/duvar oniunde
  mesale; ekran goruntusu kullaniciya.

## 7. Kapsam disi (YAGNI)
Yumusak golge kenari (penumbra), gercek normal map / WebGL, arka yuz,
isigin yuksekligi, canli/karakter maskeleri, duvara asili isik (W'de
acik kalan konu).
