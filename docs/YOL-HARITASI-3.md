# Yol haritasi 3 - BLOK V: icerik bosluklari

**Tarih:** 2026-09-06
**Dal:** `blok-v-icerik-bosluklari`

Onceki iki dalga hata ve cila dalgasiydi. Bu dalga ICERIK: oyunda gorunen
ama ulasilamayan seyleri baglamak.

---

## Neden bu dalga

Uc ayri sikayet ayni koke iniyordu - "veri var, yol yok":

- **Uc ugras ogrenilemiyordu.** Agir Zirh, Cift El ve Buyu menude
  goruniyor, ama o ugraslara ait TEK BIR esya yoktu.
- **Yedi esya ele gecmiyordu.** Cirak asasi, keten sapka, kirmizi/mavi
  gomlek, deri eldiven, bakir yuzuk, deri pantolon - hepsi tanimliydi,
  hicbirinin tarifi/kaynagi yoktu.
- **Uc tarif oluydu.** Yun pantolon (yun), guvec (patates), turta (bal) -
  uc hammadde de hicbir yerde uretilmiyordu.

Bunlara dalga sirasinda kesfedilen iki tanesi eklendi: **odak iksirinin**
tarifi yoktu (sadece nadir ganimetti) ve **donus tomarinin** hicbir
kaynagi yoktu.

---

## Kullanicinin verdigi kararlar (koddan okunamaz)

- **Agir zirh UC KADEME:** "bakir demir celik diye ilerler yani hepsinden
  yapilir armor degeri farkli olur." Tek kademe (sadece celik) olsaydi
  agir zirh yine ulasilamaz kalirdi - sadece daha ilerideki bir tarihte.
- **Yaban domuzu aynen kalsin ama Meadowbrook'ta olmasin.** Yerine evcil
  domuz: daha zayif, deri sansi yuksek. Gerekce: "craft ve skill almak cok
  zor suan."
- **Yun/bal/patates MEVCUT sistemlerden gelsin** (koyun, kovan node'u,
  tohum). Hayvancilik/agil sistemi (`animal_care`) ILERIDE - kullanici
  "ilerde 3 numarayi da dahil edicez" dedi.
- **Boya hattina girilmedi.** Kirmizi/mavi gomlek hazir mal olarak
  bakkalda. Tarif verilseydi civit/kok boya/mordan hattini da getirmek
  gerekirdi.
- **Ek itemlerden secilenler:** demir kalkan, demir uclu ok, balmumu+mum.

---

## Iki hata da bu dalgada duzeldi

**1. "Cayir arazilerinde tezgahimi kullanamiyorum."** E'ye basinca sunucu
uretim penceresini DOGRU aciyordu; sonraki karede istemcinin "yanimda hangi
istasyon var" taramasi sadece sehirdeki istasyonlari sayip pencereyi "elde
yapilabilenler"e dusuruyordu. Tezgah kuruluyor, aciliyor, ama tarifler
gorunmuyordu.

Ders: ayni ceviri (station_workbench -> workbench) UC yerde ayri ayri
yaziliydi. Biri unutulunca kimse fark etmedi. Artik `shared/stations.js`
icinde tek yerde.

**2. "Kiliclarin ne kadar hasar verdigi yazmiyor."** Dogruydu: esya kutusu
sadece cantada, ekipmanda, hotbarda ve sandikta aciliyordu. Bir silahin
hasarini ancak SATIN ALDIKTAN sonra gorebiliyordun. "Alayim mi", "yapayim
mi" sorulari tam olarak dukkanda, uretim listesinde ve pazar tezgahinda
soruluyor - uc yerde de hicbir sayi yoktu.

---

## Ne eklendi

| | Sayi |
|---|---|
| Yeni esya | 28 |
| Yeni tarif | 30 |
| Yeni canli | 2 (domuz, koyun) |
| Yeni node | 1 (yaban kovani) |
| Yeni ekin | 1 (patates) |
| Yeni ikon | 28 |

Ayrintili kural dokumu: `docs/CONTENT.md` bolum 37.

---

## Bu dalgada girilen tek MEKANIK

**Yay artik ok harciyor.** Ok item'i bastan beri vardi (uretiliyor,
kusaniliyor) ama atilmiyordu - yani ahsap ok da en az cirak asasi kadar olu
bir esyaydi. Demir uclu ok eklenince "daha sert" demenin bir karsiligi
olmasi gerekiyordu.

Kural: sol el okun TURUNU soyler, oklar CANTADAN gider; okun hasari SADECE
yayla sayilir. Bu bir denge degisikligi: **okculuk artik ok gerektiriyor.**

---

## ACIK KALANLAR

1. **BALIKCILIK MEKANIGI HIC YAZILMAMIS.** Ugras (`fishing`) var, olta
   (`rod_simple`) uretilebiliyor, `fish_river` tanimli - ama suya oltayi
   atacak kod yok. Ne node, ne etkilesim. Bu dalgada kesfedildi;
   `tests/content.test.mjs` icindeki `BILINEN_EKSIK` listesinde sebebiyle
   duruyor. Kendi isi.
2. **Hayvancilik (`animal_care`)** - kullanici ileride istiyor. Sut ve
   yumurta hala sadece kasaptan aliniyor.
3. **BLOK G (gorev panolari)** hala ertelenmis.
4. **Canli yonetim kanali** - `npm run admin` ban disinda sunucu kapaliyken
   calisiyor.
5. **PvP, posta (BLOK I), D2 craft merdiveni** ertelenmis durumda.
6. **Paperdoll:** yeni zirh parcalarinin karakter uzerinde cizimi yok
   (`paperdoll: null`). Envanterde ikonu var, karakterde gorunmuyor.
   Sanatci PNG'leri koyunca sadece o alan doldurulacak - kod degismez.
