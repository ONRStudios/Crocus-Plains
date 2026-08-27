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
- **Yedek**: `data/db/` klasorunu ara sira kopyala.
- **Guvenlik**: Aşama 1'de auth modu `dev` — isim yazan giriyor, sifre yok.
  Adresi tanimadigin kisilere verme.

---

# AŞAMA 2 — Oracle Cloud'a tasima

Oracle Cloud'un *Always Free* katmani bu oyun icin fazlasiyla yeterli
(Ampere A1: 4 vCPU / 24 GB RAM'e kadar ucretsiz).

## 2.1 Sunucuyu olustur

1. Oracle Cloud → **Compute → Instances → Create Instance**
2. Image: **Ubuntu 22.04** (veya 24.04)
3. Shape: **VM.Standard.A1.Flex** — 2 OCPU / 12 GB yeterli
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
Environment=NODE_ENV=production
Environment=PORT=8080

[Install]
WantedBy=multi-user.target
```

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

## 2.8 Google (Firebase) girisine gecis

1. Firebase konsolunda proje ac, **Authentication → Google** saglayicisini etkinlestir
2. Sunucuda: `npm install firebase-admin`
3. `config/server.config.json`:
   ```json
   "auth": { "mode": "firebase", "firebase": { "projectId": "senin-proje-id" } }
   ```
4. Servis hesabi anahtarini `GOOGLE_APPLICATION_CREDENTIALS` ile ver
5. `server/auth/auth.js` icindeki `verifyFirebaseToken` zaten hazir
6. Istemcide Firebase SDK ile `getIdToken()` alinip HELLO mesajina `token`
   olarak konur (giris ekraninda yeri hazir)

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
