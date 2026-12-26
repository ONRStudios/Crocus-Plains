# Gece isigi: dithering

Durum: ONAYLANDI (2026-12-26, "evet dithering ile basla renkler ayni kalsin").

## Neden
Her isik ic ice bes keskin halka ciziyor. Meydanda fenerler cogalinca halkalar birbirini kesiyor, yerde ag gibi bir desen cikiyor. Istenen: isik piksel piksel noktalarla yumusakca sonsun.

## Hedef
- Halka cizgisi yok; basamaklar arasi gecis 4x4 Bayer noktalariyla. Ortalama parlaklik bugunkuyle ayni, renk ayni (isik renklendirilmez).
- Ulasilan mesafe, golge cokgeni, karanlik cezasi, sunucu: degismez.
- Gece ve sehirde kare isi bugunkunden cok degil (olcut asagida).
- Atesin / fenerin dibindeki cadir, kapi diregi, kuyu gibi nesneler kendi golgesinde karanlik kalmaz.

## Olmayacaklar
Isiga renk, yeni ayar menusu, yeni paket, WebGL, vinyetin degismesi, hale resimleri.

## Yaklasimlar
1. **Yalniz dithering (secildi).** Halkalar gider, renkler canli kalir.
2. Dithering + hafif isik rengi: kampta sicak, meydanda soluk. Secilmedi.
3. Kalin basamakli dithering + renk: secilmedi.

## Nasil
- **Isik resmi:** bir yaricap icin bir kez hazirlanan kare resim. Merkezden uzakligi d olan pikselde `s = LIGHT_BANDS x (1 - d/r) + 0.5`; basamak `k = min(LIGHT_BANDS, floor(s + bayer))`; silinen karanlik `1 - (1 - LIGHT_BAND_ALPHA)^k`. d >= r: hic. Ortalamasi bugunku basamaklarla ayni.
- **Izgara:** Bayer deseni dunya pikseline oturur; duran iki isigin noktalari ayni izgarada bulusur. Yuruyen isikta (elde mesale) desen isikla gider.
- **Titreme:** yaricap degil PARLAKLIK titrer (en cok `2 x LIGHT_FLICKER` kadar kisilir). Yaricap oynarsa noktalar yanip soner, goz yorar.
- **On yuzler puruzsuz okur:** nesnenin yuzu ayaginin onundeki tek satirdan gerildigi icin noktali maskede dikey cizgiler cikar (denemede goruldu). Yuzler ayni karanligin noktasiz ikinci maskesinden okur. Ikinci maske oteki tuvalden kopyalanmaz (kirli okuma), kendi perdesini kendi boyar. Isik yoksa kurulmaz.
- **Hiz:** duran isigin golgesiyle kirpilmis iki resmi (noktali, puruzsuz) golge kaydinda saklanir; karede isik basina iki kopya, kirpma yok. Yeri her karede degisen isik (elde mesale) saklanmaz, cokgenle kirpilarak cizilir. Saklanan resim sayisinin tavani vardir.
- **Kendi golgesinde kalan nesne:** yuzun ornek satiri, ayagin alti nesnenin kendi isik kesen karosuysa o karonun altina iner. Yerlesim degismez; Tiled'da kaydirilan nesne de aydinlanir.

## Olcut
Gece, ayni sayfada, eski ve yeni cizim donusumlu, sakin makinede: meydan (576,135), kamp (219,322), oduncu (401,65). Ortanca kare isi bugunkunun 1,05 katini gecmez.
