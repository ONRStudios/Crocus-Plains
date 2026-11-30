# Gorsel yenileme 1. parca: arayuz, ikonlar, giris ekrani

Tarih: 2026-11-30. Dal: `gorsel-1-arayuz` (`golge-izi-cizim` uzerine).
Gorsel taslak: `docs/superpowers/specs/2026-11-30-gorsel-taslak.html`
(tarayicida ac; sahne, karakter, canta, yazi tipi, giris ekrani).

## 1. Neden

Kullanici: "UI'larimiz cok kotu, sprite'larimiz kotu, dunyayi
guzellestirmemiz lazim." Ornek aldigi oyun kiz kardesinin Buyulu Odak'i
(github.com/wepwawettt/buyulu-odak): sicak, ayrintili, piksel piksel
ozenli bir dunya; koyu panel + altin cerceve + piksel yazi tipi.

Is bes parcaya bolundu (kullanici onayladi, sirasi bu):

1. **Arayuz, ikonlar, giris ekrani gorseli** <- BU BELGE
2. Hesap sistemi (Firebase e-posta kaydi, sifre sifirlama, karakter-hesap baglantisi)
3. Karakterler ve canavarlar
4. Dunya ve cevre ogeleri (kelebek, ates bocegi, dusen yaprak, mantar, kutuk...)
5. Etkilesimler ("E" rozeti SADECE yakindayken, isimli konusma balonu, NPC sana doner)

Basari: oyunu acan biri ilk bakista "piksel sanat, sicak, ozenli" desin;
her pencere ayni aileden gorunsun; yazi rahat okunsun.

## 2. Hedefler

- Butun arayuz yeni gorsel dile gecer (bolum 5): giris ekrani, HUD (can/takat/
  aclik, saat/hava/akce/ping, hedef bilgisi, ilerleme cubugu, bildirimler),
  esya cubugu, sohbet, menu dugmeleri, dokunmatik kontroller, sahne gecis
  perdesi ve **butun pencereler**: canta, karakter, harita, ugraslar, uretim,
  diyalog, dukkan, yolculuk, arazi, insa, tabela, depo, pazar tezgahi, kira.
- Yazi tipi: basliklar **Pixelify Sans**, metin **VT323**. Dosyalar OYUNUN
  ICINDE, dis kaynaga baglanmaz: `assets/fonts/pixelifysans/PixelifySans[wght].ttf`
  ve `assets/fonts/vt323/VT323-Regular.ttf`, her birinin yaninda kendi
  `OFL.txt`'i. Kaynak: github.com/google/fonts `ofl/` (kullanici indirme
  izni verdi, 2026-11-30; indirildi ve dogrulandi: gecerli TTF, ikisinde de
  c C g G i I o O s S u U a-sapkali VAR). Sunucunun MIME tablosuna
  `.ttf: font/ttf` eklenir (`server/index.js`).
- **Oyuncunun gordugu butun yazilar duzgun Turkceye gecer** (kullanici
  karari, 2026-11-30): "Canta" -> "Çanta", "Mese Kutugu" ->
  "Meşe Kütüğü", "akce" -> "akçe". Bkz. bolum 7b. Bu parcanin SON adimi.
- Esya ikonlarinin HEPSI (`items.png`, 98 ikon - 0..97; atlas 104 hucre) yeniden cizilir; ayrica
  hava ikonlari (`weather.png`), harita simgeleri (`map_icons.png`) ve
  yolculuk cizgileri (`line_caravan.png`, `line_cart.png`).
- Giris ekrani: hareketli manzara (gun batimi, karli mor daglar, dag arkasina
  inen gunes, parlayan gol, ruzgarda sallanan safran cigdemleri, ucusan tac
  yapraklari / safran telleri / yapraklar, kayan bulutlar, uzakta kuslar).

## 3. Kapsam disi (sonraki parcalar) ve anti-hedefler

Kapsam disi: karakter/canavar sprite'lari (3. parca - giris ekranindaki
karakter onizlemesi eski sprite'lari gostermeye devam eder), zemin/agac/kaya
(4), "E" rozeti ve dunya icindeki konusma balonlari (5), Firebase'in
calismasi (2).

Anti-hedefler - "calisiyor ama BASARISIZ" sayilir:
- Yazi okunmuyorsa (VT323 kucuk punto okunmaz: metin en az 18px).
- Turkce harf kutu/yanlis harf cikiyorsa.
- Piksel kenarlari bulaniksa (yuvarlak kose, yumusak golge, kesirli olcek).
- Bir esyanin ikonu baska esyanin ikonu olduysa (indeks kaydi).
- Oyunun DAVRANISI degistiyse: bu parca sadece gorunus. Bir dugme baska is
  yapmaya baslarsa, bir pencere acilmazsa, dokunmatik kontrol bozulursa hata.
- Oyun internetsiz acilmiyorsa (Google Fonts'a baglanmak gibi).

## 4. Kisitlar

- **Kati kural 3:** cizim PNG'den gelir. Giris manzarasi da PNG katmanlaridir;
  kod sadece katmanlari/parcalari `drawImage` ile yerlestirir ve kaydirir,
  sekil cizmez. (Taslaktaki prosedurel cizim SADECE taslak.)
- `tools/` altindaki ureticiler var olan dosyanin uzerine `--force` olmadan
  yazmaz (kati kurallar hafiza notu). Yeni araclar da boyle.
- Atlas olculeri DEGISMEZ: `items.png` 128x208 (16x16 hucre, 8 sutun),
  `weather.png` 64x16, `map_icons.png` 256x16, `line_*.png` 64x40.
  `tests/sprite-format.test.mjs` bunlari olcuyor.
- Ikon INDEKSLERI degismez: `data/items.json` `icon` alani
  `tools/gen-placeholder-assets.js` `ITEM_ICONS` sirasina bakar. Yeni cizim
  ayni sirayi kullanir; hucre basina ayni anlam.
- Arayuz DOM tabanli kalir (metin net, dokunmatik, erisilebilir).
- Depo HERKESE ACIK: yazi tipleri OFL lisansli; lisans metni yanlarina konur.

## 5. Yaklasimlar

**Cerceveler ve paneller**
- **A (SECILDI) CSS ile piksel cerceve:** `box-shadow` katmanlariyla 2-3 px
  keskin kenar (Buyulu Odak'in yontemi), duz renk dolgu, ofset golge.
  Her olcekte keskin, PNG gerektirmez, tek yerden (CSS degiskenleri) yonetilir.
- B 9-dilim PNG cerceve (`border-image`, bugunku `ui.png` gibi): susllu
  kose mumkun ama kesirli olcekte bulaniklasir, her degisiklik PNG ister.
- C Arayuzu canvas'a cizmek: metin bulanik, dokunmatik/erisilebilirlik kotu,
  butun pencereler bastan yazilir. Elendi.

**Ikonlar**
- **A (SECILDI) Metin piksel haritasi -> PNG ureten arac:** her ikon harf
  izgarasi + ortak palet (Buyulu Odak'in `sprite(rows, pal)` bicimi), arac
  PNG'ye yazar. Tekrar uretilebilir, gozden gecirilebilir, sonra Aseprite'ta
  elle duzeltilebilir.
- B Elle cizim (Aseprite): en iyi sonuc ama simdi kimse cizmiyor.
- C Yapay zeka goruntusu + kucultme: araci yok, 16x16'da kirli sonuc.

Kullanici "kalani sende" dedi; secimler benim.

## 6. Gorsel dil

**Palet** (CSS degiskenleri, `client/css/style.css` `:root`):

| Ad | Renk | Kullanim |
|----|------|----------|
| bg | #1b1622 | sayfa arka plani |
| panel | #2b2233 | pencere dolgusu |
| panel-2 | #3a2f45 | dugme, ic kutu |
| ink | #140f18 | en ic kontur, metin golgesi |
| text | #f3e8d2 | metin |
| muted | #b3a5bf | ikincil metin |
| saffron | #e9a93f | baslik, ana dugme, secili cerceve |
| saffron-dark | #9c6a2c | pencere dis cercevesi |
| crocus | #a283d8 | vurgu (sihir, iksir, bilgi) |
| crocus-dark | #5d4a86 | ikincil cerceve (ipucu, harita) |
| hp / st / hu | #d0524a / #6fb35a / #e0a24a | can / takat / aclik |
| outline | #3b2a2a | IKONLARIN dis cizgisi (saf siyah degil, sicak koyu) |

Kalite renkleri (Uyduruk .. Efsanevi) korunur ama bu palete uydurulur;
ayirt edilebilirlik ve koyu panel uzerinde okunurluk sart.

**Cerceve kurallari:** yuvarlak kose YOK, bulanik golge YOK. Pencere:
`0 0 0 3px ink, 0 0 0 6px saffron-dark, 0 6px 0 6px #0006`. Ic kutu/ipucu:
`0 0 0 2px ink, 0 0 0 4px crocus-dark`. Dugme: `inset -3px -3px 0 #0005,
inset 3px 3px 0 #fff2, 0 0 0 3px ink`; ana dugme saffron dolgu + ink metin.
Esya yuvasi: koyu ic (#241c2b), `inset 2px 2px 0 #0006, 0 0 0 2px ink`;
secili yuva ek `0 0 0 4px saffron`.

**Yazi:** basliklar, dugmeler, saat, pencere adlari Pixelify Sans 600;
geri kalan her sey VT323. Metin taban 20px, ipucu/kucuk 17-18px (asagisi
yasak). Ikonlar `image-rendering: pixelated`, tam sayi olcek (16 -> 32 / 48).

## 7. Giris ekrani

Mantiksal tuval 320x180, ekrani KAPLAYACAK sekilde tam sayi olcek (kenarlar
kirpilir), en yakin komsu. Katmanlar `assets/sprites/ui/giris/`:

| Dosya | Olcu | Icerik |
|-------|------|--------|
| gok.png | 320x180 | gok bantlari + gunes |
| daglar.png | 320x180 (saydam) | karli mor daglar, orta tepeler, serviler |
| gol.png | 320x180 (saydam) | gol bantlari + gunes yansimasi |
| tarla.png | 320x180 (saydam) | on tepe, cimen |
| parcalar.png | atlas | bulut x3, cigdem (kucuk/buyuk, 3 sallanma karesi), tac yapragi, safran teli, yaprak (2 kare), kus (2 kanat karesi), gol parlamasi (2 boy) |

Hareket (kod sadece yer degistirir): bulutlar yavas sola kayar, kuslar saga
kanat cirpar, cigdemler ruzgarla 3 kare arasinda sallanir, ucan parcaciklar
saga suzulur + dikeyde dalgalanir, gol parlamalari yanip soner. Dongu SADECE
giris ekrani acikken calisir; oyuna girince durur (oyunun karesini yemesin).

Panel: logo "Crocus Plains" (Pixelify Sans, saffron, ink golge), alt yazi.
Iki adim ayni stilde:
- **Hesap adimi** (e-posta, sifre, Giris yap, Kayit ol, Sifremi unuttum):
  markup + stil bu parcada HAZIRLANIR ama GIZLI; 2. parca acar ve baglar.
- **Karakter adimi** (ad, ten, sac, onizleme, Kontroller listesi): bugunku
  islev aynen, yeni stilde. `auth.mode = dev` iken giris buradan yapilir.

## 7b. Turkce harfler

Bugun oyuncuya gorunen yazilarin cogu Turkce harfsiz (ASCII): arayuz
("Canta", "Ugraslar", "akce"), veri adlari ("Mese Kutugu"). Hepsi duzgun
Turkceye cevrilir:

- **Cevrilen:** istemci arayuz metinleri (`client/index.html`,
  `client/js/ui/*`, `client/js/*` icindeki oyuncuya gorunen dizgiler),
  sunucunun oyuncuya yolladigi mesajlar (hata, sistem sohbeti, bildirim),
  `data/*.json` icindeki oyuncuya gorunen alanlar (`name`, `desc`,
  aciklama/etiket alanlari): esya, ugras, koylu, tarif, dukkan, canli,
  kaynak, istasyon, yapi, pazar, kira, sahne/yer, hava, etki, pasif.
- **Cevrilmeyen:** kimlikler (`id`, `log_oak`), dosya adlari, kod
  degiskenleri, yorumlar, belgeler, sunucu konsol gunlukleri, ozel adlar
  (Meadowbrook).
- Testler oyuncuya gorunen bir dizgiyi karsilastiriyorsa test de guncellenir.
  Karsilastirma `id` uzerinden yapilmaliysa o da duzeltilir.
- Isim kurali (`server/auth/auth.js` `NAME_RE`) zaten `\p{L}` kabul ediyor;
  Turkce harfli karakter adi calisir - dogrulanir.
- Bolum 3'teki anti-hedefe ek: yarim kalmis karisik yazi ("Meşe Kutugu")
  basarisizliktir. Test: bilinen ASCII kaliplari (Canta, Ugras, akce,
  Kutugu, Mese, ...) oyuncuya gorunen alanlarda KALMADI.

## 8. Ikon uretimi

Yeni arac `tools/gen-ikonlar.js` (`--force` olmadan yazmaz):
- `ITEM_ICONS` sirasini `tools/gen-placeholder-assets.js`'ten OKUR (kopyalamaz);
  her ad icin 16x16 harf izgarasi + palet. Eksik izgara = arac hata verir.
- Stil: sicak koyu dis cizgi (#3b2a2a), isik sol ustten (sol ust kenar acik,
  sag alt koyu), 2-3 ton gölgelendirme, dithering yok, hucre kenarina 1 px
  bosluk. Ayni malzeme ayni renk ailesi (bakir turuncu, demir gri, celik
  mavimsi gri, mese acik kahve, cam mor/ yesil...).
- Ayni arac `weather.png`, `map_icons.png`, `line_*.png` dosyalarini da
  ayni sira/olcuyle uretir.
- Bugunku `ui.png` (eski 9-dilim cerceve) CSS'ten kalkar; baska kullanim
  yoksa dosya ve ureticideki bolumu silinir, testler guncellenir.

## 9. Dogrulama

- `npm test` tamami gecer; yeni test: her `ITEM_ICONS` hucresi bos degil,
  atlas olculeri ayni, CSS'te dis yazi tipi adresi yok (`fonts.googleapis`),
  yazi tipi dosyalari ve lisansi yerinde, sunucu `.ttf`'yi `font/ttf` ile
  veriyor, giris katmanlari dogru olcude, ASCII-Turkce kalinti yok (7b).
- Gorsel kontrol: ayri port + ayri veritabaniyla sunucu (kullanicinin 8080'i ve
  gece sunucusu ellenmez); her pencere acilip ekran goruntusu alinir; telefon
  genisliginde (375 px) de bakilir.
- Kullanici gozden gecirmesi: giris ekrani, HUD + canta, ikon atlasi, diger
  pencereler. Her grup bitince ekran goruntusuyle gosterilir.

## 10. Kurucuya kalanlar

Tam ikon cizimleri (98 esya + 4 hava + 16 harita + 2 yolculuk), pencerelerin ic yerlesimi (sadece
stil degil; sikisik/dagnik olanlar duzenlenebilir ama ISLEV ayni), giris
manzarasinin piksel piksel cizimi, parcacik sayilari ve hizlari (taslaktaki
degerler baslangic), bildirim/ilerleme cubugu gibi kucuk ogelerin ayrintisi.

## 11. Sonraki parcalar icin alinmis kararlar (unutulmasin)

- Karakter B boyu: figur ~16 en x ~20 boy, 32x32 karede; KAFA 14 px.
  Yurume animasyonu yok: dururken bacaklar ACIK, yururken kapanip acilir,
  govde adimda 1 px seker; DURAN karakter kipirdamaz. Disari tasan ayak
  pikseli yok. Paperdoll korunur (ten/sac/giysi/zirh/silah katmanlari);
  silah kabzasi ve kalkan tutamagi EL pikselinin uzerinde; kilic kafaya
  carpmasin diye capraz.
- "E" rozeti HEP degil, sadece belli yakinliktayken.
- Dunyaya cevre ogeleri: kelebek, gece ates bocegi, dusen yaprak, mantar,
  kutuk, tas... "bir ton gercek dunya ogesi".
- Giris e-posta + Firebase hesabi; kimse sadece isim yazip girmeyecek.
