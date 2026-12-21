# Uyuyan chunk'lar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sunucu canavar, kaynak, ekin ve yer esyasini yalniz oyunculara yakin chunk'larda islesin; snapshot da yalniz gorulen chunk'lari gezsin.

**Architecture:** `Scene` her tick oyuncular hareket ettikten sonra uyanik chunk kumesini (butun oyuncularin 3x3 `visibleChunkKeys` birlesimi) kurar ve bu chunk'larin entity'lerini TEK bir diziye toplar; dort entity dongusu `this.entities` yerine bu diziyi gezer. Kacirilan zaman zaten saat damgalarindan hesaplaniyor. Snapshot kendi kumesini o anki oyuncu konumlarindan kurar (gecitle yeni gelen oyuncu icin).

**Tech Stack:** Node 24, saf JS (ESM), paket yok. Testler `tests/*.test.mjs`, `tests/run.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-21-uyuyan-chunk-design.md`

## Global Constraints

- Dal `uyuyan-chunk`, worktree `C:/Users/onura/Desktop/Crocus Plains-gorsel3`. Push/merge YOK (kullanici ister).
- Kod yorumlari ASCII Turkce. Yeni paket yok. `assets/maps/meadowbrook.tmj`'ye dokunma.
- Commit mesaji kisa ASCII Turkce, son satir `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Cevrimici test dosyalarini TEK BASINA calistirma (8080'e baglanir). Hizli kontrol `npm run test:offline`; tam `npm test` arka planda, ayni anda iki tane degil. Node sureclerini ada gore oldurme.
- Testler SAYI olcer, sure degil. Testte GERCEK `Scene` kurulur (sahte sunucu yok); oyuncu yerine kucuk bir nesne kullanilir, `_tickPlayer` o sahnede bos fonksiyonla degistirilir (oyuncu hareketi bu isin konusu degil).
- Degismeyenler (spec 2): pazar, kira, aidat, hava, saat, gece yaratiklarinin cikip dagilmasi (`_syncNightCreatures`), atesler. Bunlar butun sahneyi gezmeye devam eder.

## Review Focus

1. Dongu sirasinda chunk degistiren canavar (sinirdan gecen) iki kez islenmemeli ya da atlanmamali -> tek dizi, tick basina bir kez (Task 1 test 1.6 ve 1.8).
2. Uyuyan chunk'taki OLU canavar "eve don" kuraliyla dirilmemeli (Task 1 test 1.5).
3. Gecitle gelen oyuncunun ilk snapshot'inda eksik ya da `undefined` entity olmamali (Task 2 test 2.1).
4. Ekin, uyanan chunk'ta 5 sn'lik kisitlamayi beklemeden dogru asamada gorunmeli - hem yuruyerek gelince (Task 1 test 1.9) hem gecitle gelince (Task 2 test 2.2).
5. Iki oyuncunun ortusen alani: entity bir kez sayilir (Task 1 test 1.8).

---

### Task 1: Uyanik chunk'lar ve tick donguleri

**Files:**
- Modify: `server/game/scene.js` - constructor (alanlar), `tick` (~270-288), `_tickNodes` (~794), `_tickMobs` (~805-843), `_tickFarms` (~854-865), `_tickDrops` (~1156-1160)
- Create: `tests/uyku.test.mjs`
- Modify: `tests/run.mjs` - `CEVRIMDISI` listesine `['uyku', 'uyuyan chunk - sunucu yalniz oyunculara yakin yeri isler']`
- Modify: `docs/CONTENT.md` - sona `## 47. Uyuyan chunk'lar (sunucu)`

**Interfaces:**
- Produces (Task 2 kullanir):
  - `Scene#_uyanikChunklar(): Set<string>` - `this.players` konumlarindan `visibleChunkKeys` birlesimi. Oyuncu yoksa bos kume.
  - `Scene#uyanik: Set<string>` - bu tick'in kumesi (constructor'da `new Set()`).
  - `Scene#_ekinTazele(e: PlotObject, now: number): void` - `_tickFarms`'in bugunku govdesi tek entity icin (`farmCrop`, `farmStage`, `farmWet`).
  - `Scene#islenen: number` - son tick'te uyanik dizideki entity sayisi (test sayaci).

- [ ] **Step 1: Testi yaz (`tests/uyku.test.mjs`)**

Kurulum (veritabani gerekmez, denendi): `new Content(ROOT)`, `new World(content, ROOT, {})`.
Yardimcilar:
- `sahne(cEn, cBoy = cEn)`: `{ type:'map', width:32*cEn, height:32*cBoy, tilewidth:16, tileheight:16, tilesets:[], layers:[{ name:'zemin', type:'tilelayer', width, height, data: sifirlar }] }` -> `new Scene({ id:'uyku' }, new TiledMap(json, 'assets/maps/uyku.tmj', {}), content, world)`; `s._tickPlayer = () => {}`.
- `merkez(cx, cy) = { x: cx*512+256, y: cy*512+256 }`.
- `oyuncu(s, id, cx, cy)`: `{ id, x, y, known: new Set(), paket: [], session: { send(t, p) { if (t === S2C.SNAPSHOT) this.ust.paket.push(p); }, sendRaw() {} }, selfState: () => ({}) }` -> `s.players.set(id, o)` (entity listesine EKLEME).
- `kos(s, n, now)`: n kez `now += 50; s.tick(50, now)`, `now` dondurur.
- Canavar `content.mobs.mob_pig` (notr), kaynak `content.nodeList[0]`, ekin `content.buildable('farm_plot')` + `state: { crop: 'wheat', plantedAt }` (wheat 40 dk, 4 asama).

Testler (`ok(ad, kosul, ayrinti)`, ozet `N/M gecti`, kalan varsa cikis 1 - `tests/mobs.test.mjs` kalibi):
```js
// 1.1 Uyuyan chunk'taki canavar kipirdamaz, uyanik olan yurur
//   sahne(3); oyuncu chunk (0,0). Iki mob_pig: (300,256) ve merkez(2,2); ikisinde ai='wander',
//   wanderTarget = { x: e.x + 40, y: e.y }, nextThinkAt = Infinity. 40 tick.
ok('1.1 ...', uzak.x === uzakX0 && yakin.x > yakinX0);
// 1.2 Islenen sayisi dunyadan bagimsiz
//   sahne(3) ve sahne(20): her chunk merkezine 1 mob_pig + 1 kaynak (merkez + (40,0)).
//   Oyuncu chunk (1,1) merkezinde, 1 tick.
ok('1.2 ...', kucuk.islenen === 18 && buyuk.islenen === 18);
// 1.3 Oyuncusuz sahne hicbir seyi islemez: olu mob (hp 0, deadUntil = now + 100), 20 tick
ok('1.3 ...', s.islenen === 0 && mob.hp === 0);
// 1.4 Uyaninca toparlar: chunk (2,2)'de olu mob (deadUntil now+1000) ve bos kaynak
//   (state 'empty', respawnAt now+1000); oyuncu chunk (0,0); 100 tick -> hala olu/bos;
//   oyuncu merkez(2,2)'ye -> 1 tick
ok('1.4a ...', olu.hp === 0 && kaynak.state === 'empty');            // uyurken
ok('1.4b ...', olu.hp === olu.maxHp && olu.x === olu.homeX && kaynak.state === 'full');
// 1.5 Chunk uyuyunca: donen canavar evinde tam canla idle; dolanan yerinde; olu olu kalir
//   sahne(3), oyuncu chunk (1,1). Chunk (1,1)'de: donen (x = homeX + 60, hp 1, ai 'return'),
//   dolanan (ai 'wander', hedef +40, nextThinkAt Infinity, x0 kaydet), olu (hp 0, deadUntil now+1e9).
//   2 tick (dolananX1 = o anki x); oyuncuyu x = -5000'e tasi (alani haritanin disinda, butun chunk'lar uyur) -> 1 tick
ok('1.5a ...', donen.x === donen.homeX && donen.hp === donen.maxHp && donen.ai === 'idle');
ok('1.5b ...', dolanan.ai === 'wander' && dolanan.x === dolananX1);  // uyudugu andaki yer
ok('1.5c ...', olu.hp === 0);
// 1.6 Uyuyan chunk'a yuruyen donen canavar evine isinlanir (gorunmez: o chunk'i kimse gormuyor)
//   oyuncu chunk (0,0) -> uyanik x chunk 0..1. Mob home merkez(2,0), x = 1020 (chunk 1), ai 'return'. 60 tick.
ok('1.6 ...', mob.x === mob.homeX && mob.ai === 'idle');
// 1.7 Yer esyasi: uyuyan chunk'ta suresi dolan da silinir (seyrek tarama), uyanik olan aninda
//   uyanik chunk'ta Drop expiresAt now+100, uyuyan chunk'ta Drop expiresAt now+500.
ok('1.7a ...', !s.entities.has(yakinEsya.id));   // 3 tick sonra
ok('1.7b ...', !s.entities.has(uzakEsya.id));    // 40 tick (2 sn) sonra
// 1.8 Iki oyuncunun ortusen alani: entity bir kez sayilir
//   sahne(3), 9 chunk merkezinde birer mob_pig; oyuncular chunk (1,1) ve (1,2); 1 tick
ok('1.8 ...', s.islenen === 9);
// 1.9 Ekin uyaninca hemen tazelenir (5 sn kisitlamasini beklemez)
//   chunk (2,2)'de ekin, plantedAt = now - 41*60000 (olgun). Oyuncu chunk (0,0); 2 tick (kisitlama kuruldu);
//   oyuncu merkez(2,2)'ye -> 1 tick
ok('1.9 ...', ekin.farmStage === farmState(content, ekin, now).stage && farmState(content, ekin, now).ripe);
```

- [ ] **Step 2: Calistir, kaldigini gor**

Run: `node tests/uyku.test.mjs`
Expected: 1.1, 1.2, 1.3, 1.4a, 1.5a, 1.5b, 1.6, 1.8 KALDI (`islenen` tanimsiz, uzak canavar yuruyor, oyuncusuz sahne isliyor). Cikis 1. 1.4b, 1.5c, 1.7a, 1.7b, 1.9 bugun de gecer: uyku eklenince bozulmasinlar diye varlar (1.9 ancak uyanista tazeleme unutulursa kalir).

- [ ] **Step 3: `scene.js`'i degistir**

- `tick`: `_tickPlayer` dongusunden SONRA `this._uyanikGuncelle(now)`, sonra `const uyanikler = this._uyanikEntityler()` (uyanik chunk set'lerinin kopyasi, TEK dizi: dongu sirasinda chunk degistiren entity'yi ne atlar ne iki kez isler); `this.islenen = uyanikler.length`; `_tickNodes(now, uyanikler)`, `_tickMobs(dtMs, now, uyanikler)`, `_tickDrops(now, uyanikler)`, `_tickFarms(now, uyanikler)`. Siralama ve diger cagrilar ayni.
- `_uyanikGuncelle(now)`: yeni kume = `_uyanikChunklar()`. Eskide olup yenide olmayan chunk'taki canli canavar (`isAlive()`) ai `chase|flee|return` ise `_mobEveDon(e)`. Yenide olup eskide olmayan chunk'taki `PlotObject` + `def.kind === 'farm'` icin `_ekinTazele(e, now)`. `this.uyanik = yeni`.
- `_mobEveDon(e)`: `_mobGiveUp(e)`; konum `homeX/homeY`; `hp = maxHp`; `ai = 'idle'`; `moving = false`; `wanderTarget = null`; `_indexChunk(e)`; `refreshBlocker(e)`.
- `_tickMobs`: diziyi gezer; `_syncNightCreatures` kontrolu dongunun disinda oldugu gibi. Canavar hareket edip `_indexChunk`'tan sonra `!this.uyanik.has(e.chunkKey)` ve ai `chase|flee|return` ise `_mobEveDon(e)`.
- `_tickFarms`: 5 sn kisitlamasi kalir; govde `_ekinTazele`'yi cagirir, yalniz dizidekiler.
- `_tickDrops(now, uyanikler)`: dizideki suresi dolan her tick silinir; ayrica `now >= this._esyaTaramasi` ise (`now + 1000` ile kurulur) butun `this.entities` gezilir.
- Constructor: `this.uyanik = new Set(); this.islenen = 0; this._esyaTaramasi = 0;`.
- Yorumlar: neden (spec 1), kacirilan zamanin neden kendiliginden yakalandigi (saat damgalari), eve donmenin neden gorunmez oldugu.

- [ ] **Step 4: Testler gecsin**

Run: `node tests/uyku.test.mjs` -> Expected: `13/13 gecti`, cikis 0.
Run: `npm run test:offline` -> Expected: son satir `... paketin hepsi gecti.` (uyku dahil).

- [ ] **Step 5: Belge**

`docs/CONTENT.md` sonuna `## 47. Uyuyan chunk'lar (sunucu)`: uyanik = oyuncularin 3x3'u; YENI BIR TICK ISI YAZAN `this.entities` yerine `tick`'in uyanik dizisini kullanir (butun sahneyi gezmesi gerekiyorsa seyrek yap, esya taramasi gibi); kacirilan zaman icin sayac degil saat damgasi tut; kavga ortasinda uyuyan canavar evine doner; olcum (spec 1'deki sayilar). Test: `tests/uyku.test.mjs`.

- [ ] **Step 6: Commit**

```bash
git add server/game/scene.js tests/uyku.test.mjs tests/run.mjs docs/CONTENT.md
git commit -m "Uyuyan chunk: sunucu yalniz oyunculara yakin yeri isler" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Snapshot yalniz gorulen chunk'lari gezer

**Files:**
- Modify: `server/game/scene.js` - `buildAndSendSnapshots` (~1177-1271)
- Modify: `tests/uyku.test.mjs` - 2.x testleri
- Modify: `docs/CONTENT.md` - 47. bolume snapshot paragrafi

**Interfaces:**
- Consumes: Task 1'den `_uyanikChunklar()`, `uyanik`, `_ekinTazele(e, now)`.
- Produces: `buildAndSendSnapshots(tick: number, now: number = Date.now())`; `Scene#snapshotIslenen: number` (son snapshot'ta ag durumu hesaplanan entity sayisi = `cur.size`).

- [ ] **Step 1: Testleri ekle**

```js
// 2.1 Gecitle gelen oyuncunun ilk paketi eksiksiz
//   sahne(3), 9 chunk merkezinde birer mob_pig. A oyuncusu chunk (0,0), 4 tick.
//   Sonra (dunyanin gecit sirasi: tick'ten sonra, snapshot'tan once) B = oyuncu(s, 2, 2, 2); s.buildAndSendSnapshots(1, now)
const ekl = B.paket[0].add;
ok('2.1 ...', ekl.every(Boolean) && beklenen.every((id) => ekl.some((a) => a.id === id)));
//   beklenen = chunk (1,1), (2,1), (1,2), (2,2) mob'larinin id'leri
// 2.2 Ayni kurulumda chunk (2,2)'de olgun ekin (farmStage eski/undefined): B'nin ilk paketinde dogru asama
ok('2.2 ...', ekl.find((a) => a.id === ekin.id).g === farmState(content, ekin, now).stage);
// 2.3 Ag durumu yalniz gorulen chunk'lar icin: sahne(20), her chunk'a bir mob_pig, oyuncu chunk (1,1); 1 snapshot
ok('2.3 ...', s.snapshotIslenen === 9);
// 2.4 Fark hala gidiyor: oyuncunun yanindaki mob yurur -> ikinci snapshot'ta upd'de x
ok('2.4 ...', paket2.upd.some((u) => u.id === mob.id && u.x !== undefined));
```

- [ ] **Step 2: Calistir, kaldigini gor**

Run: `node tests/uyku.test.mjs` -> Expected: 2.2 (uyuyan chunk'taki ekin eski asamada) ve 2.3 (400) KALDI. 2.1 ve 2.4 bugun de gecer (bugunku kod butun entity'leri hesapliyor); snapshot daraltilinca bozulmasinlar diye varlar - 2.1, tick'in kumesini kullanan bir daraltmada `undefined` ile kalir.

- [ ] **Step 3: `buildAndSendSnapshots`'u degistir**

- Imza `buildAndSendSnapshots(tick, now = Date.now())`; `world._step` cagrisi degismez.
- 1. adim `this.entities` yerine `gorulen = this._uyanikChunklar()` chunk'larinin entity'lerini gezer. `this.uyanik`'ta olmayan bir chunk'taki ekin icin once `_ekinTazele(e, now)` (gecitle gelen oyuncu: o chunk bu tick islenmedi).
- `this.snapshotIslenen = cur.size`.
- 3. adim (`_last` saklama) degismez: yalniz `cur`'dakiler. Neden dogru (yorum): bir oyuncunun bildigi entity gecen pakette onun alanindaydi, yani `_last`'i tazeydi; alana yeni giren her zaman tam `add` olarak gider.

- [ ] **Step 4: Testler ve tam takim**

Run: `node tests/uyku.test.mjs` -> Expected: `17/17 gecti`.
Run: `npm run test:offline` -> Expected: `... paketin hepsi gecti.`
Run (arka planda): `npm test` -> Expected: `65 paketin hepsi gecti.` Cevrimici bir test uzaktaki bir seyin islenmesine dayaniyorsa: spec'e gore uyumasi dogruysa testi duzelt ve nedenini yaz; degilse bu bir hatadir, kodu duzelt.

- [ ] **Step 5: Belge ve commit**

47. bolume: snapshot ag durumunu yalniz gorulen chunk'lar icin hesaplar; gecitle gelen oyuncu icin kume o anki konumlardan kurulur.
```bash
git add server/game/scene.js tests/uyku.test.mjs docs/CONTENT.md
git commit -m "Snapshot yalniz gorulen chunk'lari gezer" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Son kontrol (yurutucu yapar, gorev degil)

Olcum (gitignore'lu `onizleme/uyuyan-chunk/`): bugunku sahne olcumu (spec 1) once/sonra; 20x20 sahte bolge (chunk basina orman yogunlugu: ~3,5 canavar, ~27 kaynak) tek oyunculu ve oyuncusuz tick suresi, once/sonra. Sonuclar kullaniciya ve `docs/CONTENT.md` 47. bolume.
