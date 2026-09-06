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

| | Once | Sonra |
|---|---|---|
| Esya | 74 | **106** |
| Tarif | 37 | **72** |
| Kaynak node | 11 | **14** (kovan + iki olta yeri) |
| Canli | 5 | **7** (domuz, koyun) |
| Ekin | 2 | **3** (patates) |
| Item ikonu | 66 | **98** |

Ayrintili kural dokumu: `docs/CONTENT.md` bolum 37 (zirh/silah/cephane) ve
38 (balikcilik).

---

## Bu dalgada girilen tek MEKANIK

**Yay artik ok harciyor.** Ok item'i bastan beri vardi (uretiliyor,
kusaniliyor) ama atilmiyordu - yani ahsap ok da en az cirak asasi kadar olu
bir esyaydi. Demir uclu ok eklenince "daha sert" demenin bir karsiligi
olmasi gerekiyordu.

Kural: sol el okun TURUNU soyler, oklar CANTADAN gider; okun hasari SADECE
yayla sayilir. Bu bir denge degisikligi: **okculuk artik ok gerektiriyor.**

---

## BALIKCILIK - DALGANIN ICINDE KAPANDI

Dalga sirasinda kesfedildi: ugras vardi, olta uretilebiliyordu, balik
tanimliydi - ama suya oltayi atacak hicbir sey yoktu.

Kullaniciya iki yol sunuldu ("her derin suya olta atmak mi, belli noktalar
mi?"). Karari **haritanin kendisi** verdi: Meadowbrook'ta karaya 2 kare
mesafede sadece **alti** derin su karesi var - nehrin derini ortada kaliyor,
kiyidan erisilmiyor. Yani "derin su" kurali baslangic haritasinda pratikte
balikcilik birakmiyordu.

**Secim: OLTA YERI (node).** Toplama sisteminin verdigi her sey bedavaya
geldi (olta zorunlulugu, seviye, sure, XP, respawn, alet asinmasi, kilit) ve
tek satir yeni mekanik yazilmadi. Kiyinin tamami oltalanabilir olsaydi balik
da sonsuz olurdu; o zaman sifirdan bir fren (yem, bekleme, azalan verim)
icat etmek gerekirdi.

Ayrinti: `docs/CONTENT.md` bolum 38. Kullanicinin cumlesi: *"avantaj kadar
dezavantajlar da onemli."*

## ACIK KALANLAR

1. **Hayvancilik (`animal_care`)** - kullanici ileride istiyor. Sut ve
   yumurta hala sadece kasaptan aliniyor.
2. **BLOK G (gorev panolari)** hala ertelenmis.
3. **Canli yonetim kanali** - `npm run admin` ban disinda sunucu kapaliyken
   calisiyor.
4. **PvP, posta (BLOK I), D2 craft merdiveni** ertelenmis durumda.
5. **Paperdoll:** yeni zirh parcalarinin karakter uzerinde cizimi yok
   (`paperdoll: null`). Envanterde ikonu var, karakterde gorunmuyor.
   Sanatci PNG'leri koyunca sadece o alan doldurulacak - kod degismez.
