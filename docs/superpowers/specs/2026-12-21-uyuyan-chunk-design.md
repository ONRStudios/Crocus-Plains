# Uyuyan chunk'lar: sunucu yalniz oyunculara yakin yeri isler

Tarih: 2026-12-21 - Dal: `uyuyan-chunk` (main 188fdd4 ustunde) - Kucuk is, kisa tasarim.

## 1. Amac ve neden

Kullanici ESO gibi buyuk bolgeler istiyor: buyuk haritalar, aralarinda belli
yerlerden gecis, icinde zindan ve ic mekanlar (zaten bu duzen: sahneler +
gecitler). Bolgeler buyudukce sunucu kimsenin olmadigi yeri de islememeli.
Kullanici: "evet uyuyan chunklarla basla", tasarimi onayladi ("evet uygun").

**Bugunku olcum (2026-12-21, bu PC, oyuncusuz, kapali sahneler de acik):**
butun sahneler tick basina toplam 0,33 ms (butce 50 ms, %0,7). En pahali
orman: 32 canavar + 243 kaynak, ~0,1 ms (chunk basina ~11 us). Orman
yogunlugunda 20x20 chunk'lik bir bolge kimse yokken ~4,6 ms/tick tutar;
E2 Micro kabaca 8 kat yavassa butcenin cogu. Bugun kazanc kucuk: bu is buyuk
bolgelerden ONCE zemini hazirlar. (Yakin vadeli asil darbogaz oyuncu basina
is: E2 taklidinde 40 oyuncuda tick %95 168 ms - bu isin konusu degil.)

## 2. Hedefler / hedef disi / olmamasi gerekenler

Hedefler
- Tick basina islenen canavar, kaynak, ekin ve yer esyasi sayisi DUNYANIN
  degil, oyuncularin cevresinin buyuklugune bagli olsun.
- Snapshot'in "her entity icin ag durumu ve fark" adimi da yalniz gorulen
  chunk'lari gezsin (bugun 10/sn butun sahneyi geziyor).
- Uyanan chunk kacirdigi zamani kendiliginden yakalasin.

Hedef disi
- Oyuncu basina is (hareket, paket boyutu), istemciye harita akisi, bolge
  birlestirme, sinir dekoru: sonraki adimlar.
- Pazar, kira, arazi aidati, hava, saat, gece yaratiklarinin cikip dagilmasi:
  chunk'a bagli degil, oldugu gibi kalir.

Olmamasi gerekenler
- Oyuncunun GORDUGU bir seyin donmasi ya da isinlanmasi.
- Uyanista ekinin yanlis asamada, kaynagin bos, olu canavarin olu gorunmesi
  (sureleri dolmussa).
- Gecitten yeni gelen oyuncunun ilk pakette bos dunya ya da eksik entity gormesi.
- Kimsenin olmadigi bolgede biriken yer esyasi (suresi dolan esya yine silinir).

## 3. Yaklasimlar

1. **SECILEN - uyanik chunk kumesi.** Uyanik = butun oyuncularin gordugu 3x3
   chunk'larin birlesimi (`visibleChunkKeys`, AOI ile ayni). Tick donguleri
   `this.entities` yerine bu chunk'larin entity'lerini gezer (`this.chunks`
   dizini zaten var). Yuk oyuncu sayisiyla buyur, dunyayla degil.
2. Uzaktakileri seyrek islemek (saniyede bir): yuk yine dunyayla buyur. Elendi.
3. Yalniz bos sahneyi uyutmak: buyuk bolgede tek oyuncu varsa ise yaramaz. Elendi.

## 4. Kararlar

- **Uyanik kume her tick oyuncular hareket ettikten SONRA** hesaplanir.
- **Snapshot kendi kumesini o anki oyuncu konumlarindan kurar**, tick'inkini
  kullanmaz: gecit kuyrugu tick'ten sonra islenir, yeni gelen oyuncunun
  chunk'lari tick'in kumesinde yoktur. Ilk pakette cevresi eksiksiz gitmeli.
- **Kacirilan zaman:** yeniden dogma (`deadUntil`), les ganimeti (`corpseAt`),
  kaynak (`respawnAt`), ekin (`farmState(now)`) zaten saate bakiyor; chunk
  uyaninca ilk tick'te yakalanir. Ek kayit tutulmaz.
- **Ekin gorunumu:** bugun 5 sn'de bir tazeleniyor. Yeni uyanan chunk'in
  ekinleri o tick'te hemen tazelenir (yoksa 5 sn eski asama gorunur).
- **Kavga ortasinda uyuyan canavar (KULLANICIYA BENIM KARARIM diye soylendi):**
  ai `chase`, `flee` ya da `return` iken chunk'i uyursa - ya da yuruyerek
  uyuyan bir chunk'a girerse - evine, tam canla, `idle` olarak doner
  (`_mobGiveUp` + varis sonucu tek adimda; engel ve chunk dizini tazelenir).
  Gorunmez: uyuyan chunk'i kimse gormuyor. `wander`/`idle` olan yerinde donar,
  uyaninca kaldigi yerden devam eder. Olu canavar olu kalir, sayaci isler.
- **Yer esyasi:** suresi uyurken de dolar. Butun sahneyi gezen ayri bir tarama
  SANIYEDE BIR calisir (bugun her tick); uyanik chunk'lardaki esya her tick.
- **Gece guclenmesi (can carpani):** uyanik canavarda her tick oldugu gibi;
  uyuyan canavar uyaninca ilk tick'te duzelir (oran korunur).

## 5. Test ve olcum

Yeni cevrimdisi paket (`tests/uyku.test.mjs`, `run.mjs` CEVRIMDISI listesi),
GERCEK `Scene` ile (sahte sunucu yok), SAYI olcer, sure degil:
- uyuyan chunk'taki canavar tick'lerce kipirdamaz; uyanik olan dusunur/yurur
- islenen entity sayisi: ayni oyuncu cevresiyle kucuk ve 20x20'lik dunyada esit
- uyaninca: suresi gecmis olu canavar evinde dogar, bos kaynak dolar, ekin
  dogru asamada (ilk snapshot'ta)
- kovalayan canavarin chunk'i uyuyunca evinde, tam canla, idle
- uyuyan chunk'taki suresi dolmus yer esyasi silinir
- gecitten gelen oyuncunun ilk snapshot'i cevresindeki entity'leri icerir
- oyuncusuz sahne hicbir canavari islemez
Olcum araci (test degil): bugunku olcum betigi + 20x20 sahte bolgede tek
oyuncuyla tick suresi, once/sonra.

## 6. Kurucuya kalan

Dongulerin tam bicimi, sayac adlari, uyanik kumenin tutulus yeri, sahte buyuk
harita kurulumu. Belge: `docs/CONTENT.md`'ye kisa bir "uyuyan chunk" notu
(yeni bir tick isi yazan bunu bilmeli: `this.entities` yerine uyanik chunk'lar).
