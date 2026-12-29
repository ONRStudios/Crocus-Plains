# Crocus Plains — Kurulum ve Yayina Alma

Iki asama var:

- **Aşama 1** — Kendi PC'n internet sunucusu olur. Arkadaslarin senin dis IP'nden baglanir.
- **Aşama 2** — Oracle Cloud'daki bir sunucuya tasinir, 7/24 acik kalir.

---

# AŞAMA 1 — Kendi PC'm internet sunucusu

> Not: Bu **localhost degil**. Amac, disaridaki birinin senin bilgisayarina baglanabilmesi.

## 1.1 Sunucuyu calistir

```bash
npm install
npm run gen:assets
npm run gen:map
npm start
```

Acilista sunucu su satirlari basar:

```
Dinleniyor: 0.0.0.0:8080
Bu bilgisayardan : http://localhost:8080
Yerel agdan      : http://192.168.1.34:8080
```

`0.0.0.0` onemli: **tum ag arayuzlerini** dinliyor demek.
`config/server.config.json` icinde `host` degerini `127.0.0.1` yaparsan
sadece kendi bilgisayarindan baglanilir — istedigimiz bu **degil**.

## 1.2 Once yerel agda dogrula

Ayni wifi'daki baska bir cihazdan (telefon olur) tarayiciya yaz:

```
http://<PC-nin-yerel-IP-si>:8080
```

Yerel IP'yi sunucu zaten yazdiriyor. Elle bakmak istersen:

```powershell
ipconfig | Select-String "IPv4"
```

Acilmiyorsa neredeyse her zaman **Windows Guvenlik Duvari** engelliyordur.

## 1.3 Windows Guvenlik Duvari kurali

Yonetici PowerShell'de tek satir:

```powershell
New-NetFirewallRule -DisplayName "Crocus Plains 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow
```

Geri almak icin:

```powershell
Remove-NetFirewallRule -DisplayName "Crocus Plains 8080"
```

## 1.4 Sabit yerel IP ver (onemli)

Modem, PC'ne her acilista farkli bir yerel IP verebilir; o zaman port
yonlendirme kurali bosa duser. Iki yol:

- **Kolay yol:** Modem arayuzunde *DHCP Reservation* / *Statik DHCP* bolumunden
  PC'nin MAC adresine sabit bir IP baglа (orn. `192.168.1.50`).
- Alternatif: Windows'ta ag adaptorune elle statik IP ver.

MAC adresin:

```powershell
Get-NetAdapter | Select-Object Name, MacAddress, Status
```

## 1.5 Port yonlendirme (port forwarding)

Modem arayuzune gir (genelde `http://192.168.1.1`), **Port Forwarding /
Sanal Sunucu / NAT** bolumunu bul ve su kurali ekle:

| Alan | Deger |
|---|---|
| Servis adi | CrocusPlains |
| Protokol | TCP |
| Dis port (WAN) | 8080 |
| Ic IP (LAN) | PC'nin sabit yerel IP'si (orn. 192.168.1.50) |
| Ic port | 8080 |

Turkiye'de yaygin modemlerde menu adi: Turk Telekom/ZTE'de *Application → Port
Forwarding*, TP-Link'te *Advanced → NAT Forwarding → Virtual Servers*,
Huawei'de *Forward Rules → Port Mapping*.

## 1.6 Dis IP'ni ogren ve test et

```powershell
(Invoke-WebRequest -Uri "https://api.ipify.org").Content
```

Sonra **mobil veriyle** (wifi'yi kapat, telefonun kendi internetiyle) su adresi ac:

```
http://<DIS-IP>:8080
```

Kendi agindan dis IP'yi denemek cogu modemde calismaz (NAT loopback yok);
bu yuzden testi mutlaka **dis bir baglantidan** yap.

## 1.7 Ping / gecikme testi

**Sunucu ayakta mi?**

```bash
curl http://<DIS-IP>:8080/status
```

Donen JSON: cevrimici oyuncu sayisi, tick suresi (`perf.tickMs`), icerik sayilari.

**Ag gecikmesi:**

```powershell
Test-NetConnection <DIS-IP> -Port 8080 -InformationLevel Detailed
```

**Oyun ici gecikme:** oyuna girdiginde sag ust kosede `## ms · ## fps` yazar.
Bu deger istemci→sunucu→istemci gidis-donus suresidir.

Kaba olcut: `< 60 ms` cok iyi, `60–120 ms` iyi, `> 200 ms` hissedilir ama
oynanir (tahmin + interpolasyon bunu buyuk olcude gizler).

## 1.8 Port yonlendirme yapamiyorsan: tunel

Bazi operatorler **CGNAT** kullanir; o zaman senin "dis IP"n aslinda paylasimlidir
ve port yonlendirme calismaz. Belirtisi: modemdeki WAN IP'si `100.64.x.x`–`100.127.x.x`
araligindaysa CGNAT altindasin.

Cozum: tunel servisi.

**Cloudflare Tunnel (ucretsiz, hesapsiz hizli deneme):**

```bash
cloudflared tunnel --url http://localhost:8080
```

Sana `https://rastgele-ad.trycloudflare.com` gibi bir adres verir. WebSocket'i
destekler, istemci `wss://` ile kendiliginden baglanir — kodda degisiklik gerekmez.

**ngrok:**

```bash
ngrok http 8080
```

Tunel kullaniyorsan `config/server.config.json` icindeki `publicUrl` alanina
adresi yazabilirsin; sunucu acilista onu da basar.

## 1.9 PC sunucusu icin kucuk notlar

- **Uyku modu**: PC uyursa sunucu durur. `Guc Secenekleri → Uyku: Asla`.
- **Kayit**: oyuncu verisi 30 saniyede bir ve cikista `data/db/crocus.sqlite`
  dosyasina yazilir. `Ctrl+C` ile duzgun kapat — herkesi kaydeder.
- **Yedek**: `data/db/` klasorunu ara sira kopyala (sunucu kapaliyken). `npm run admin`
  icindeki **14 "Yedek al"** sunucu acikken de tek dosyalik yedek alir.
- **Bellek**: sunucu yaklasik 350 MB kullanir.
- **Guvenlik**: Aşama 1'de auth modu `dev` — isim yazan giriyor, sifre yok.
  Adresi tanimadigin kisilere verme.

## 1.10 Buyuk haritaya guncelleme ve geri donus

Meadowbrook'un haritasi buyudu (64x48 yerine 768x672 karo). Guncellemeden sonraki
**ilk acilista** sunucu once kaydin yedegini alir, sonra eski konumlari ve kesif
haritasini yeni haritaya tasir. Kasabada cikan oyuncu ayni yerde uyanir; suren
kiralar, sandiklar ve cantalar oldugu gibi kalir.

Buradaki komutlarin hepsi **proje klasorunde** calisir (`package.json`'in oldugu yer).

### Guncelleme

**1. Butun sunuculari kapat.** Calistiklari pencerelerde `Ctrl+C`. Yonetim aracini
(`npm run admin`) ve veritabanini acan baska programlari da kapat. Acik kalan sunucu
var mi:

```powershell
Get-NetTCPConnection -State Listen | Where-Object { (Get-Process -Id $_.OwningProcess).ProcessName -eq 'node' } | Select-Object LocalPort, OwningProcess
```

Hicbir sey yazmazsa acik sunucu yoktur. Penceresi olmayan bir sunucu kaldiysa
`OwningProcess` sayisiyla kapat (son 30 saniyesi kaydedilmemis olabilir):

```powershell
Stop-Process -Id 12345
```

**2. Guncelle ve ac:**

```powershell
git pull
npm start
```

`PORT DOLU` yazip kapanirsa eski sunucu hala aciktir. Kayda dokunulmamistir; eskisini
kapatip yeniden ac. **Baska portla acmayi deneme.**

**3. Gunlukte `[gecis]` satirini bul:**

```
[gecis] 3 karakter tasindi, 1 baslangica kondu, 2 sis; yedek: crocus.sqlite.gecis-2026-12-29-12-18-16.bak
```

| Parca | Anlami |
|---|---|
| `karakter tasindi` | kasabada cikmisti, ayni yerde uyanacak |
| `baslangica kondu` | cok eski (Aralik 2026'dan onceki) haritadaydi, kasaba meydaninda uyanacak |
| `sis` | kesif haritasi tasinan oyuncu |
| `yedek` | tasimadan onceki kaydin tamami, `data/db/` icinde |

Bina icinde cikan oyuncu sayilmaz, oldugu yerde kalir. Satir **bir kez** cikar:
sonraki acilislarda ve bos veritabaninda yoktur.

### `GEÇİŞ HATASI` yazip kapanirsa

Kayit **degismemistir**. Yazdigi sebebi gider ve yeniden ac:

- `Veritabanını başka bir program kullanıyor`: baska portta acik kalmis sunucu,
  yonetim araci ya da SQLite tarayicisi. Hepsini kapat.
- `Yedek alınamadı`: cogunlukla dolu disk. Yer ac.

Beklemeden eski surume donmek istersen **yedegi geri yukleme**, kayit zaten eskisi:

```powershell
git switch --detach 9aeeeaf
npm start
```

### Tasimadan sonra eski sunucu acilirsa

Sunucu ayni veritabanini kullanan baska bir sunucuyu yalniz **tasimadan once** fark eder.
Tasimadan sonra eski surumu baska portta acma: eski konumlari geri yazar, oyuncular
haritanin kosesinde uyanir. Olduysa butun sunuculari kapat, asagidaki 1. adimla yedegi
geri koy, surumu degistirmeden `npm start` yaz. Kayit yeniden tasinir.

### Eski surume donus

Kayit yedegin alindigi ana doner. Yeni haritada oynananlar silinmez, `data/db/` icinde
`yeni-harita-<tarih>` klasorunde kalir.

Bu bolum eski surumun belgesinde **yoktur**. Asagidaki "Yeniden guncellemek icin"
satirlarini once bir yere not al.

**1. Butun sunuculari kapat, yedegi geri koy.** Blok en yeni yedegi kendisi bulur:

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $kayit = 'data\db\crocus.sqlite'; $kopya = "$kayit.geri"; $yeni = $null
  try {
    if (-not (Test-Path data\db)) { throw 'burada data\db klasoru yok, proje klasorune gec.' }
    $yedek = Get-ChildItem "$kayit.gecis-*.bak" | Sort-Object Name | Select-Object -Last 1
    if (-not $yedek) { throw 'data\db icinde gecis yedegi yok.' }
    if (Test-Path $kayit) {
      try { (Get-Item $kayit).Open('Open', 'ReadWrite', 'None').Close() } catch { throw 'kayit kullaniliyor, acik kalan sunucuyu kapat.' }
    }
    Copy-Item $yedek.FullName $kopya
    $kisi = node -e "try{const d=new(require('node:sqlite').DatabaseSync)(process.argv[1]),n=d.prepare('SELECT count(*) n FROM characters').get().n;if(n>0&&d.prepare('PRAGMA integrity_check').get().integrity_check==='ok')console.log(n);else throw 0}catch{process.exit(1)}" $kopya
    if (-not $kisi) { throw "yedek okunamiyor: $($yedek.Name)." }
    $yeni = (New-Item -ItemType Directory ('data\db\yeni-harita-' + (Get-Date -Format yyyyMMdd-HHmmss))).FullName
    foreach ($f in $kayit, "$kayit-wal", "$kayit-shm") { if (Test-Path $f) { Move-Item $f $yeni } }
    Move-Item $kopya $kayit
    "TAMAM, 2. adima gec: $($yedek.Name) geri kondu ($kisi karakter). Onceki kayit: $yeni"
  } catch {
    $sebep = $_.Exception.Message; $kalan = $null
    if ($yeni) {
      Get-ChildItem $yeni | Move-Item -Destination data\db -ErrorAction SilentlyContinue
      $kalan = Get-ChildItem $yeni
      if (-not $kalan) { Remove-Item $yeni }
    }
    Remove-Item $kopya -ErrorAction SilentlyContinue
    if ($kalan) { "DUR: $sebep Su klasordeki dosyalari data\db icine geri tasi: $yeni" } else { "DUR: $sebep Kayit degismedi." }
  }
}
```

`DUR` yazdiysa 2. adima **gecme**. Yazdigi sebebi gider, blogu yeniden calistir. Blogu iki
kez calistirmak zarar vermez: o anki kayit da kendi `yeni-harita-<tarih>` klasorune konur.
O kaydi geri istersen sunucu kapaliyken klasordeki dosyalari `data/db` icine tasi; oradaki
`crocus.sqlite` dosyalarini once baska bir klasore al. Daha eski bir yedegi istiyorsan
yenilerini once `data/db` disina tasi.

**2. `TAMAM` yazdiysa** kucuk haritali son surume (`9aeeeaf`) gec ve ac:

```powershell
git switch --detach 9aeeeaf; if ($?) { npm start }
```

Eski surumde `[gecis]` satiri cikmaz. Cikiyorsa surum degismemis, kayit yeniden
tasinmistir: sunucuyu kapat, `git switch` satirinin yazdigi hatayi gider, 1. adimdan
yeniden basla.

**Yeniden guncellemek icin** sunucuyu kapat, sonra:

```powershell
git switch main
git pull
npm start
```

Kayit yeniden tasinir: yeni bir `[gecis]` satiri ve yeni bir yedek cikar.

Elle yapacaksan: veritabani **uc dosyadir** (`crocus.sqlite`, `crocus.sqlite-wal`,
`crocus.sqlite-shm`) ve ucu birlikte kaldirilir. Yalniz ilkini degistirirsen kalan `-wal`
yedegin ustune islenir, yeni konumlar uyari vermeden geri gelir. `Ctrl+C` ile kapanan
sunucuda son ikisi zaten yoktur.

### Linux sunucusunda (2.5'teki servisle)

Servis dosyasinda `RestartPreventExitStatus=3` satiri yoksa once onu ekle (2.5), sonra
`sudo systemctl daemon-reload` calistir.

Guncelleme. Son satir, sunucu acilana ya da hata verene kadar bekler (en cok 1 dakika):

```bash
sudo systemctl stop crocus
git pull
ac=$(date '+%F %T')
sudo systemctl start crocus
for i in {1..60}; do journalctl -u crocus --since "$ac" | grep -E '\[gecis\]|Dinleniyor|HATASI|DOLU' && break; sleep 1; done
```

`GEÇİŞ HATASI` yazdiysa kayit degismemistir: sebebi `journalctl -u crocus -n 20` gosterir.
Yedegi geri yukleme; sebebi giderip `sudo systemctl start crocus` yaz ya da eski surume gec:

```bash
git switch --detach 9aeeeaf && sudo systemctl start crocus
```

Tasinmis kaydi eski surume dondurmek icin:

```bash
(
  kayit=data/db/crocus.sqlite; kopya=$kayit.geri; yeni=
  dur() {
    rm -f "$kopya"
    if [ -n "$yeni" ]; then mv "$yeni"/* data/db/ 2>/dev/null; rmdir "$yeni" 2>/dev/null; fi
    if [ -n "$yeni" ] && [ -d "$yeni" ]; then echo "DUR: $1 Su klasordeki dosyalari data/db icine geri tasi: $yeni"; else echo "DUR: $1 Kayit degismedi."; fi
    exit 1
  }
  [ -d data/db ] || dur 'burada data/db klasoru yok, proje klasorune gec.'
  yedek=$(ls $kayit.gecis-*.bak 2>/dev/null | sort | tail -n 1)
  [ -n "$yedek" ] || dur 'data/db icinde gecis yedegi yok.'
  sudo systemctl stop crocus || dur 'servis durdurulamadi.'
  ls -l /proc/[0-9]*/fd 2>/dev/null | grep -qF "$(pwd -P)/$kayit" && dur 'kayit kullaniliyor, acik kalan sunucuyu kapat.'
  cp "$yedek" "$kopya" || dur 'yedek kopyalanamadi.'
  kisi=$(node -e "try{const d=new(require('node:sqlite').DatabaseSync)(process.argv[1]),n=d.prepare('SELECT count(*) n FROM characters').get().n;if(n>0&&d.prepare('PRAGMA integrity_check').get().integrity_check==='ok')console.log(n);else throw 0}catch{process.exit(1)}" "$kopya") || dur "yedek okunamiyor: $yedek."
  klasor=data/db/yeni-harita-$(date +%Y%m%d-%H%M%S)
  mkdir "$klasor" || dur 'yeni klasor acilamadi.'
  yeni=$klasor
  for f in $kayit $kayit-wal $kayit-shm; do
    if [ -e $f ]; then mv $f "$yeni"/ || dur "$f tasinamadi, acik kalan sunucuyu kapat."; fi
  done
  mv "$kopya" $kayit || dur 'yedek yerine konamadi.'
  git switch --detach 9aeeeaf || { echo 'DUR: yedek geri kondu ama surum degismedi. Git iletisindeki sorunu gider, sonra: git switch --detach 9aeeeaf && sudo systemctl start crocus'; exit 1; }
  sudo systemctl start crocus; sleep 5
  systemctl is-active --quiet crocus || { echo 'DUR: yedek geri kondu, surum degisti ama servis acilmadi: journalctl -u crocus -n 20'; exit 1; }
  echo "TAMAM: eski surum acildi, ${yedek##*/} geri kondu ($kisi karakter). Onceki kayit: $yeni"
)
```

`DUR` yazdiysa servis kapali kalmis olabilir; sebebi giderip blogu yeniden calistir. Yedegi
surumu degistirmeden geri koymak icin `git switch` ile baslayan satiri bloktan cikar.

---

# AŞAMA 2 — Oracle Cloud'a tasima

Oracle Cloud'un *Always Free* katmani bu oyun icin fazlasiyla yeterli
(Ampere A1: 4 vCPU / 24 GB RAM'e kadar ucretsiz).

## 2.1 Sunucuyu olustur

1. Oracle Cloud → **Compute → Instances → Create Instance**
2. Image: **Ubuntu 22.04** (veya 24.04)
3. Shape: **VM.Standard.A1.Flex** — 2 OCPU / 12 GB yeterli (oyun yaklasik 350 MB bellek kullanir)
4. SSH anahtarini indir/olustur
5. Public IP ver

## 2.2 Guvenlik listesi (Oracle tarafi)

**Networking → Virtual Cloud Network → Security Lists → Default → Add Ingress Rule**

| Alan | Deger |
|---|---|
| Source CIDR | `0.0.0.0/0` |
| IP Protocol | TCP |
| Destination Port Range | `80,443` (veya test icin `8080`) |

## 2.3 Ubuntu tarafi (iptables unutulmasin)

Oracle imajlarinda ayrica yerel iptables kurali vardir:

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 2.4 Node ve projeyi kur

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git
git clone <depo-adresin> crocus && cd crocus
npm install --omit=dev
npm run gen:assets      # kendi PNG'lerini koymadiysan
npm run gen:map         # kendi haritani koymadiysan
```

> Not: `assets/` ve `data/` klasorlerini depoya dahil et. Sunucuda
> `gen:assets` / `gen:map` calistirmak zorunda kalmazsin; zaten var olan
> dosyalarin uzerine de yazmaz.

## 2.5 Servis olarak calistir (systemd)

`/etc/systemd/system/crocus.service`:

```ini
[Unit]
Description=Crocus Plains
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/home/ubuntu/crocus
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=5
RestartPreventExitStatus=3
Environment=NODE_ENV=production
Environment=PORT=8080

[Install]
WantedBy=multi-user.target
```

`RestartPreventExitStatus=3`: kayit tasima hatasinda (1.10) sunucu 3 koduyla kapanir;
yeniden baslatilsaydi 5 saniyede bir yeni yedek yazip diski doldururdu.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now crocus
sudo systemctl status crocus
journalctl -u crocus -f          # canli log
```

## 2.6 Alan adi + HTTPS (nginx)

WebSocket'in `wss://` ile calismasi icin nginx'te `Upgrade` basliklari sart:

```nginx
server {
    server_name crocusplains.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
    }
}
```

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo certbot --nginx -d crocusplains.com
```

Istemci `location.protocol` degerine bakarak `ws://` ile `wss://` arasinda
kendisi secim yapar — kodda degisiklik gerekmez.

## 2.7 Veritabanini buyutmek

SQLite yuzlerce es zamanli oyuncuya kadar rahatlikla yeter. Daha ilerisi icin
PostgreSQL'e gecis:

- Degistirilecek dosyalar **sadece** `server/db/database.js` ve `server/db/repositories.js`
- Oyun mantiginin hicbir yerinde ham SQL yok
- `server/db/schema.sql` icindeki `INTEGER PRIMARY KEY AUTOINCREMENT` →
  `SERIAL PRIMARY KEY`, `ON CONFLICT ... DO UPDATE` sozdizimi zaten uyumlu

## 2.8 E-posta (Firebase) girisine gecis

Firebase **sadece kimlik** icin: "bu kisi su e-postanin sahibi" diye kefil
olur. Karakter, esya, arazi, akce... hepsi bugunku gibi sunucunun kendi SQLite
veritabaninda kalir. Depoya GIZLI hicbir sey girmez: `apiKey`, `authDomain`,
`projectId`, `appId` gizli degildir (tarayicida zaten herkes gorur), servis
hesabi anahtari gerekmez, `firebase-admin` kurulmaz. Sunucu, tarayicinin
yolladigi kimlik belgesini (ID token) kendi kucuk dogrulayicisiyla
(`server/auth/firebaseBelge.js`, Node'un `crypto`su) dogrular; yeni paket yok.

### Firebase konsolunda yapilacaklar (hesap ve sifre SENIN isin)

Proje acmak, giris yapmak ve sifreler sana aittir; asistan sadece yol gosterir.

1. <https://console.firebase.google.com> -> **Proje ekle**. Ucretsiz **Spark**
   plani yeter.
2. **Authentication -> Sign-in method**: **E-posta/Şifre** saglayicisini ac.
   **Google** saglayicisini istersen ac (kapaliysa dugme gorunur ama "Google ile
   giriş henüz açık değil" der).
3. **Authentication -> Templates**: dogrulama ve sifirlama postalarinin dilini
   **Turkce** yap.
4. **Proje ayarlari -> Genel -> Web uygulamasi ekle**. Cikan `apiKey`,
   `authDomain`, `projectId`, `appId` degerlerini `config/server.config.json`
   icindeki `auth.firebase` alanina yaz:
   ```json
   "auth": {
     "mode": "dev",
     "firebase": {
       "projectId": "senin-proje-id",
       "apiKey": "...",
       "authDomain": "senin-proje-id.firebaseapp.com",
       "appId": "..."
     }
   }
   ```
   (`mode` degerini bu asamada `dev` birak; gecis gununde cevrilir, asagida.)
5. **Authentication -> Settings -> Authorized domains**: oyunun acildigi alan
   adini ekle (ornek `crocusplains.com`). `localhost` zaten ekli gelir.
6. (Onerilir) `apiKey` depoda herkese acik durur. Gizli degildir ama baskasinin
   kendi sitesinde senin kotani harcamasini zorlastirmak icin **Google Cloud
   console -> APIs & Services -> Credentials** altinda Firebase'in olusturdugu
   "Browser key"i ac, **Application restrictions -> Websites (HTTP referrers)**
   sec ve sadece oyunun adreslerini yaz (ornek `https://crocusplains.com/*`,
   ev sunucusu icin `http://<ip-ya-da-alan-adi>:8080/*`, denemeler icin
   `http://localhost:*/*`) VE Firebase'in kendi giris sayfasini:
   `https://<proje-id>.firebaseapp.com/*` (bu `authDomain`; Google ile giris
   penceresi o adreste acilir ve ayni anahtari kullanir - eksik kalirsa
   e-posta girisi calisir ama Google girisi bozulur). Yanlis yazarsan tarayicida giris "Giriş yapılamadı"
   der ve tarayici konsolunda `auth/requests-from-referer-...-are-blocked`
   gorunur; adresi duzeltince gecer (degisiklik birkac dakikada yayilir).

Ayni degerler ortam degiskeniyle de verilebilir ve dosyayi ezer: `AUTH_MODE`,
`FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`,
`FIREBASE_APP_ID`. Tarayici bu ayarlari sunucudan `GET /auth-config` ile alir
(adres istemci koduna sabit yazilmaz); orada gizli bir sey yoktur.

### Gecis gunu: gercek sunucuyu firebase moduna cevirmek

Eski `dev` karakterleri TASINMAZ; herkes sifirdan baslar. Veritabani SILINMEZ,
kenara kaldirilir (geri donus mumkun). Adimlar:

1. Sunucuyu kapat (servis ise `sudo systemctl stop crocus`).
2. Veritabanini **kenara tasi** (`data/db/` icinde, varsa `-wal` ve `-shm`
   dosyalariyla birlikte):
   ```bash
   cd data/db
   mv crocus.sqlite     crocus-eski.sqlite
   mv crocus.sqlite-wal crocus-eski.sqlite-wal   # varsa
   mv crocus.sqlite-shm crocus-eski.sqlite-shm   # varsa
   ```
   Asla `rm` ile silme; bos veritabani sunucu acilinca kendisi kurulur.
3. `config/server.config.json` icinde `"mode": "firebase"` yap.
4. Sunucuyu ac. Bos veritabaniyla baslar; ilk giriste herkes e-posta ile kayit
   olur, e-postasini dogrular, karakter adini ve gorunusunu secer.

Korumalar:
- `firebase` modu ama `projectId` bos ise sunucu **acilmaz** ve ne yapilacagini
  Turkce soyler.
- `firebase` modu ama `apiKey`, `authDomain` ya da `appId` bos ise sunucu acilir
  ama hangi alanlarin bos oldugunu acilista yazar (tarayicida giris calismaz).
- `dev` modu ve sunucu disaridan erisilebilir (`host` `0.0.0.0` gibi) ise
  acilista buyuk bir uyari yazar: isim yazan herkes istedigi hesaba girebilir.
  Internete acik sunucuda `dev` kalmamali.
- **Ters vekil (nginx, 2.6) arkasinda bu koruma SUSAR.** Orada sunucu
  `127.0.0.1`'i dinler (`proxy_pass http://127.0.0.1:8080`), yani "yerel" gorunur
  ama internete aciktir. Bu yuzden: `dev` uyarisi yazilmaz (gercek sunucu MUTLAKA
  `firebase` modunda olmali, acilis ciktisinda modu kontrol et) ve
  `FIREBASE_TEST_KEYS` reddedilmez (orada ASLA tanimlama: test anahtarini bilen
  herkes istedigi hesaba girer).

### Giris sorunlarini sunucu gunlugunde gormek

- Her reddedilen giris bir satir yazar:
  `[giris reddedildi] <ip> <kod>: <sebep>` (ornek
  `[giris reddedildi] 85.1.2.3 auth_failed: E-posta adresin henüz doğrulanmadı.`).
  Kimlik belgesi (token) gunluge ASLA yazilmaz. `auth_temporary` kodlu retler
  (sunucu dolu, anahtar cekilemedi, belge suresi dolmus) oyuncuyu cikis
  yaptirmaz; tarayici bir kez kendiliginden tekrar dener.
- Google'in anahtarlari cekilemezse her basarisiz cekmede bir uyari cikar:
  `Uyarı: Google giriş anahtarları alınamadı (<sebep>) ...`. Sebep ag hatasi,
  `HTTP <durum>` ya da `anahtar yok` olabilir. Windows'ta antivirusun HTTPS
  taramasi `fetch failed: unable to verify the first certificate` gibi bir
  sertifika hatasi verebilir; o zaman antiviruste Node icin HTTPS taramasini
  kapat ya da `googleapis.com`'u istisnaya ekle. Elde anahtar yokken girisler
  "Giriş şu an doğrulanamıyor, biraz sonra dene." ile reddedilir.
- `Uyarı: sunucu saati ... sn ileride olabilir` (suresi gecmis belge) ya da
  `... sn geride olabilir` (belge gelecekte duzenlenmis) gorursen sunucu saatini
  esitle (Windows: Ayarlar -> Saat ve dil -> Simdi esitle; Ubuntu:
  `timedatectl set-ntp true`).

### Bilinen risk: ciplak IP ile Google girisi

Google'in acilir penceresi, sayfanin acildigi alan adinin **Authorized
domains** listesinde olmasini ister. Ev sunucusuna `http://123.45.67.89:8080`
gibi ciplak IP ile girilirse Google girisi calismayabilir (Firebase IP adresini
yetkili alan adi olarak kabul etmez). **E-posta/sifre girisi etkilenmez.**
Bu durumda "Google ile giriş yap" dugmesi Turkce bir aciklama gosterir ("Google
ile giriş bu adreste açık değil."). Kalici cozum bir alan adi: Oracle asamasinda
satin alinmis alan adi (2.6) ya da ucretsiz bir DDNS adi; sonra onu Authorized
domains listesine ekle. `localhost` uzerinde Google girisi sorunsuz denenir.

### Testler ve test anahtari

- `npm test`, `dev-tasarim` (8097) ve `dev:night` (8098) sunuculari her zaman
  `AUTH_MODE=dev` ile calisir; gercek sunucu `firebase`e gecince bozulmazlar.
  Testler internete ya da gercek bir Firebase projesine baglanmaz; kendi
  urettikleri RSA anahtariyla belge imzalarlar.
- Gecis gununden sonra `npm test -- --running` (ayaktaki 8080 sunucusuna karsi)
  CALISMAZ: cevrimici testler `dev` girisiyle (ad yazarak) baglanir, `firebase`
  modundaki gercek sunucu bunlari reddeder. Duz `npm test` kullan; kendi
  sunucusunu ayri portta, ayri veritabaniyla ve `dev` modunda kurar.
- `FIREBASE_TEST_KEYS` sadece testler icindir (belgeleri Google'in yerine test
  anahtariyla dogrulatir). Sunucu bunu yalnizca `127.0.0.1`, `localhost` ya da
  `::1` dinlerken kabul eder, baska adreste acilmaz. **Gercek sunucuda ASLA
  tanimlama.** Tanimlanirsa acilista "TEST ANAHTARI AÇIK" uyarisi yazilir.
- Giris ekraninin `firebase` gorunumunu gozle gormek icin: launch girdisi
  `dev-tasarim-hesap` (8095, `config/tasarim-hesap.env`). Proje sahtedir;
  giris denemesi Turkce hata verir, oyuna girilmez.

### Firebase JS kitini yukseltmek

Tarayici, Firebase'in kendi adresinden (gstatic) kiti yukler. Surum **tek
sabitte** durur: `client/js/ui/hesap.js` icindeki `FIREBASE_SURUM`. Yukseltmek
icin sadece onu degistir; en az iki haftalik bir surum sec ve
`https://www.gstatic.com/firebasejs/<surum>/firebase-app.js` ile
`.../firebase-auth.js` dosyalarinin ikisinin de var oldugunu kontrol et.
Sonra `npm test` ve `dev-tasarim-hesap` ile giris ekranini bir kez dene.

## 2.9 Statik dosya sıkıştırma ve önbellek

Sunucu metin dosyalarını (`.tmj`, `.tsj`, `.json`, `.js`, `.mjs`, `.css`,
`.html`, `.svg`, `.txt`) tarayıcı destekliyorsa gzip ile sıkıştırarak yollar.
Resim ve ses dosyaları zaten sıkışık olduğu için olduğu gibi gider.
Sıkıştırılmış sonuç bellekte tutulur (varsayılan en çok 64 MB), dosya
değişmediği sürece aynı dosya tekrar sıkıştırılmaz.

Her dosyaya bir ETag verilir. Tarayıcı aynı dosyayı ikinci kez isterken
`If-None-Match` ile sorar; dosya değişmediyse sunucu gövdesiz `304` döner ve
dosya yeniden indirilmez.

Ölçülen indirme boyutları (gzip'siz / gzip'li):

| Dosya | Sıkıştırmasız | gzip ile |
| --- | --- | --- |
| `assets/maps/meadowbrook_ovasi.tmj` | 20.320.904 bayt | 1.130.108 bayt |
| `assets/maps/indoor_town_hall.tmj` | 10.034 bayt | 1.413 bayt |

nginx'in arkasında da aynen çalışır; nginx'te gzip açık olsa bile sorun
olmaz (sunucu zaten `Content-Encoding` verdiği için nginx tekrar
sıkıştırmaz). Brotli şimdilik yok: tarayıcılar onu yalnızca HTTPS üzerinden
kabul ediyor ve bugün HTTPS kurulu değil.

Büyük harita oyuncu başına bir kez iner (1,1 MB). Sonraki girişlerde sunucu gövdesiz 304 döner, harita tarayıcının önbelleğinden açılır.

---

# Mobil sarmalama (Google Play / App Store)

Oyun bastan buna gore yazildi:

- Arayuz DOM tabanli ve olceklenebilir; dokunmatik kontroller hazir
- Tuval `devicePixelRatio`'ya gore olcekleniyor, pixel-art net kaliyor
- Baglanti adresi sabit degil; `location.host` uzerinden kuruluyor

**Capacitor ile:**

```bash
npm install @capacitor/core @capacitor/cli
npx cap init "Crocus Plains" com.crocusplains.game
npx cap add android
npx cap add ios
```

`capacitor.config.json` icinde uygulamayi dogrudan sunucuya yonlendir:

```json
{
  "server": { "url": "https://crocusplains.com", "cleartext": false }
}
```

Boylece uygulama magazadan indirilir ama icerik sunucudan gelir —
her guncellemede yeniden magaza onayi beklemezsin.

