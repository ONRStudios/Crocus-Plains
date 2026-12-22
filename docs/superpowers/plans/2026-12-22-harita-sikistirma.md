# Harita sikistirma ve onbellek Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sunucu statik dosyalari ETag/304 ile dogrulanabilir ve metin turlerini gzip'li gondersin; buyuk bir dosyayi sikistirmak oyun tick'ini durdurmasin.

**Architecture:** `server/index.js`'teki dosya sunumu (MIME, yol cozme, akitma) `server/net/statik.js` modulune tasinir; `statikSunucu({ kok })` bir `sun(req, res)` verir. ETag boyut + degisme zamanindan gelir; gzip `zlib.gzip` (asenkron, is parcacigi havuzu) ile yapilir ve sikistirilmis bayt sinirli bir LRU onbellekte tutulur. `/status`, `/health`, `/auth-config` index.js'te kalir.

**Tech Stack:** Node 24, `node:http`, `node:zlib`, `node:fs/promises`; paket yok. Testler `tests/*.test.mjs`, `tests/run.mjs` `CEVRIMDISI`.

**Spec:** `docs/superpowers/specs/2026-12-22-harita-sikistirma-design.md`

## Global Constraints

- Dal `harita-parca`, worktree `C:/Users/onura/Desktop/Crocus Plains-gorsel3`. Push/merge YOK (kullanici ister). Yeni paket yok.
- Sikistirilan turler: `.tmj .tsj .json .js .mjs .css .html .svg .txt`. Sikistirilmayan: `.png .jpg .gif .ico .ogg .mp3 .wav .ttf` (ve MIME tablosundaki diger ikili turler).
- `Cache-Control` aynen: `.png` -> `public, max-age=300`, digerleri `no-cache`. MIME tablosu ve `STATIC_ROUTES` aynen tasinir.
- ETag zayif: `W/"<boyut>-<Math.floor(mtimeMs)>"`. 304 yaniti govdesiz, `ETag` ve `Cache-Control` basliklariyla.
- gzip seviyesi 6; onbellek siniri varsayilan `64 * 1024 * 1024` bayt (sikistirilmis toplam), asilinca en az yakin kullanilan atilir.
- Sikistirilabilir turde her yanitta `Vary: Accept-Encoding`.
- 404 metni aynen `404 - bulunamadı`.
- Kod yorumlari ASCII Turkce; commit mesaji kisa ASCII Turkce, son satir `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Cevrimici test dosyalarini TEK BASINA calistirma (8080'e baglanir). Hizli kontrol `npm run test:offline`; tam `npm test`'i kontrolcu calistirir. Node sureclerini ada gore oldurme. `git stash` yok.

## Review Focus

1. Bozuk yuzde kodlu adres (`/assets/%E0%A4%A`) bugun `decodeURIComponent` hatasiyla istek isleyicisini firlatip sunucuyu dusurebilir; 400 donmeli, sunucu ayakta kalmali -> Task 1 test 1.6.
2. Haritayi Tiled'da kaydedip sayfayi yenileyen kisi yeni haritayi gormeli: dosya degisince ETag ve (sikistirilmis) icerik yenilenir -> Task 1 test 1.3, Task 2 test 2.6.
3. gzip istemeyen ya da `gzip;q=0` diyen istemci duz icerik almali -> Task 2 test 2.2.
4. 20 MB'lik bir dosya ilk kez sikistirilirken oyun dongusu takilmamali -> Task 2 test 2.5.
5. Ayni dosyaya ayni anda gelen istekler tek sikistirmayi paylasmali (sahne gecisinde birkac oyuncu ayni haritayi ister) -> Task 2 test 2.4.

---

### Task 1: Statik sunum kendi modulunde, ETag ve 304

**Files:**
- Create: `server/net/statik.js`
- Modify: `server/index.js` (~76-184: MIME, STATIC_ROUTES, resolveStaticPath, serveStatic'in dosya kismi)
- Create: `tests/statik.test.mjs`
- Modify: `tests/run.mjs` - `CEVRIMDISI`'ye `['statik', 'statik dosya sunumu - etag, 304, gzip, onbellek']`

**Interfaces:**
- Produces: `export function statikSunucu({ kok: string }): { sun(req: http.IncomingMessage, res: http.ServerResponse): void }` - `kok` altinda `client/`, `assets/`, `data/`, `shared/` (bugunku STATIC_ROUTES). index.js: `const statik = statikSunucu({ kok: ROOT });` ve `serveStatic` `/status`, `/health`, `/auth-config`'ten sonra `return statik.sun(req, res);`.

- [ ] **Step 1: Write the failing test** `tests/statik.test.mjs`. Gecici bir kok klasoru kurar (`fs.mkdtempSync(path.join(os.tmpdir(), 'crocus-statik-'))`, sonda silinir): `client/index.html`, `assets/maps/a.tmj` (birkac KB JSON), `assets/b.png` (birkac bayt), `data/d.json`. `http.createServer(statik.sun)` 0 portunda dinler; istekler `http.request` ile (Accept-Encoding'i elle verebilmek icin), `ok(ad, kosul, ayrinti)` sayimi `tests/sinir.test.mjs` gibi.

```js
// 1.1 GET /assets/maps/a.tmj -> 200, govde dosyayla ayni bayt, content-type 'application/json; charset=utf-8',
//     cache-control 'no-cache', etag W/"<boyut>-<floor(mtimeMs)>"
// 1.2 ayni istek + if-none-match: <etag> -> 304, govde bos, etag ve cache-control var
// 1.3 dosyaya yeni icerik yaz ve fs.utimesSync ile mtime'i 5 sn ileri al -> eski etag'le istek 200, yeni icerik, yeni etag
// 1.4 GET /assets/b.png -> cache-control 'public, max-age=300', etag var; if-none-match ile 304
// 1.5 GET / -> client/index.html; GET /yok.txt -> 404 'text/plain; charset=utf-8', govde '404 - bulunamadı';
//     GET /assets/../../gizli.txt ve /assets/%2e%2e/%2e%2e/gizli.txt (gizli.txt kokun bir ustunde) -> 404
// 1.6 GET /assets/%E0%A4%A -> 400, ardindan GET /assets/maps/a.tmj hala 200 (sunucu ayakta)
// 1.7 GET /assets/maps (klasor) -> 404
```

- [ ] **Step 2: Run** `node tests/statik.test.mjs` - Expected: FAIL (`server/net/statik.js` yok).

- [ ] **Step 3: Implement** `statikSunucu` ve index.js'i ona bagla. `decodeURIComponent` hatasi -> 400 `text/plain; charset=utf-8`. `fs.stat` asenkron; govde bugunku gibi `fs.createReadStream(abs).pipe(res)`. index.js'ten artik kullanilmayan `fs`/`path` importlarini yalniz gercekten kullanilmiyorsa kaldir.

- [ ] **Step 4: Run** `node tests/statik.test.mjs` - Expected: hepsi gecti.

- [ ] **Step 5: Run** `npm run test:offline` - Expected: butun paketler gecti.

- [ ] **Step 6: Commit** `git add server/net/statik.js server/index.js tests/statik.test.mjs tests/run.mjs` ; mesaj `Statik sunum kendi modulunde: ETag ve 304`.

---

### Task 2: gzip ve sikistirilmis onbellek

**Files:**
- Modify: `server/net/statik.js`
- Modify: `tests/statik.test.mjs`
- Modify: `docs/DEPLOYMENT.md` - yeni alt bolum `## 2.9 Statik dosya sikistirma ve onbellek`

**Interfaces:**
- Consumes: Task 1 `statikSunucu`.
- Produces: `statikSunucu({ kok, onbellekSiniri = 64 * 1024 * 1024 })` -> `{ sun(req, res), durum(): { sikistirma: number, onbellekBayt: number, kayit: number } }` - `sikistirma` simdiye kadar yapilan gzip sayisi, `onbellekBayt` onbellekteki sikistirilmis toplam, `kayit` onbellekteki dosya sayisi.

- [ ] **Step 1: Write the failing tests** (`tests/statik.test.mjs`'e ekle; gzip acmak icin `zlib.gunzipSync`):

```js
// 2.1 accept-encoding 'gzip, deflate' ile a.tmj -> content-encoding 'gzip', vary 'Accept-Encoding',
//     content-length === govde uzunlugu, gunzip(govde) dosyayla ayni bayt; etag Task 1 ile ayni bicim
// 2.2 accept-encoding yok -> content-encoding yok, duz govde, vary 'Accept-Encoding';
//     accept-encoding 'gzip;q=0, deflate' -> duz govde
// 2.3 accept-encoding gzip ile b.png -> content-encoding yok (png sikistirilmaz)
// 2.4 ayni anda 5 gzip istegi (Promise.all) yeni bir dosyaya -> hepsi ayni gzip govdesi, durum().sikistirma 1 artti;
//     ardindan 6. istek -> sikistirma artmadi (onbellekten)
// 2.5 ~20 MB'lik JSON dosyasi (test basinda yazilir); perf_hooks.monitorEventLoopDelay({ resolution: 10 }) acikken
//     ilk gzip istegi -> yanit dogru acilir ve olcumun max'i < 100 ms (olcum yalniz istek suresince acik:
//     dosyayi yazmak ve gunzipSync olcumun disinda)
// 2.6 dosya degisince (yeni icerik + mtime ileri) gzip istegi yeni icerigi verir
// 2.7 onbellekSiniri: 2 KB ile kurulmus ikinci bir statikSunucu, uc farkli ~1 KB (sikistirilmis) dosyaya gzip istegi
//     -> durum().onbellekBayt <= 2048 ve kayit < 3; en son istenen dosya onbellekte (tekrar istemek sikistirma saymaz)
// 2.8 if-none-match + accept-encoding gzip -> 304, govde bos
```

- [ ] **Step 2: Run** `node tests/statik.test.mjs` - Expected: 2.x FAIL.

- [ ] **Step 3: Implement.** Sikistirilabilir tur + `Accept-Encoding`'de q'su 0 olmayan `gzip` varsa: onbellek anahtari `abs|boyut|floor(mtimeMs)`; yoksa `fs.promises.readFile` + `util.promisify(zlib.gzip)(buf, { level: 6 })`, ayni anahtar icin bekleyen soz (Promise) paylasilir; sonuc `Map` LRU'ya yazilir (erisimde sona tasinir, toplam sinir asilinca bastan atilir; sinirdan buyuk tek dosya onbellege girmez ama yine gzip'li gider). Ayni yolun eski anahtarli kaydi yeni kayit yazilirken silinir. Yanit `res.end(gzipBuf)`. Okuma/sikistirma hatasi (dosya stat ile okuma arasinda silindi) -> 404, sunucu ayakta; basarisiz soz onbellekte kalmaz.

- [ ] **Step 4: Run** `node tests/statik.test.mjs` - Expected: hepsi gecti.

- [ ] **Step 5: Olc ve belgele.** Gecici bir betikle (scratchpad'de, `statikSunucu({ kok: <depo kok> })`, 0 portu) `assets/maps/meadowbrook.tmj` ve `assets/maps/homestead.tmj` icin gzip'siz ve gzip'li inen bayti olc. `docs/DEPLOYMENT.md` `## 2.9`: sunucu metin dosyalarini gzip'ler ve ETag verir (tarayici ayni dosyayi ikinci kez indirmez, 304); olculen once/sonra baytlar; nginx'in arkasinda da calisir (nginx gzip'i acik olsa da sorun yok); brotli icin HTTPS gerekir, bugun yok. Duzgun Turkce.

- [ ] **Step 6: Run** `npm run test:offline` - Expected: butun paketler gecti.

- [ ] **Step 7: Commit** `git add server/net/statik.js tests/statik.test.mjs docs/DEPLOYMENT.md` ; mesaj `Statik dosyalar gzip li ve onbellekli`.

---

### Son kontrol (kontrolcu)

- Tam `npm test` arka planda.
- Deneme sunucusu 8096 (`config/dunya-deneme.env`): tarayicida ag isteklerinde meadowbrook.tmj `content-encoding: gzip` ile ve kucuk iner; bir ic mekana girip cikinca harita 304 ile gelir. Sunucu kendi PID'iyle durdurulur.
