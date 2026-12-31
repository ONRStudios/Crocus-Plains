/**
 * server/game/scene.js
 * ---------------------------------------------------------------------------
 * BIR SAHNENIN SIMULASYONU.
 *
 * - Her sahne AYRI simule edilir.
 * - Sahne icinde CHUNK bazli ilgi alani (AoI): oyuncu sadece kendi chunk'i +
 *   komsularindaki entity guncellemelerini alir.
 * - Snapshot'lar DELTA'dir: bir onceki duruma gore degisen alanlar gonderilir.
 * - Istemciden gelen HICBIR sonuc kabul edilmez; sadece tus durumu (input).
 * ---------------------------------------------------------------------------
 */
import {
  CHUNK_PX, AOI_CHUNK_RADIUS, TICK_MS, MAX_INPUTS_PER_TICK, MAX_INPUT_DT_MS,
  PLAYER_SPEED, PLAYER_RUN_MULT, PLAYER_HITBOX, RUN_STAMINA_PER_SEC, STAMINA_REGEN_PER_SEC,
  HUNGER_DRAIN_PER_MIN, STARVING_HP_LOSS_PER_MIN, PICKUP_RANGE, ENTITY,
  MOB_CHASE_SPEED_MAX, MOB_FLEE_SPEED_MAX, MOB_RETURN_SPEED, MOB_FLEE_SAFE_MULT,
  MOB_PACK_KEEP, MOB_SIGHT_LOST_MS, PROJECTILE_SPEED,
} from '../../shared/constants.js';
import { Collider, applyInput, dist, findFreeSpot, kaydir } from '../../shared/movement.js';
import { collisionBoxFor, occludesLight, shadowRectsFor, siperMi } from '../../shared/collision.js';
import { hasLineOfSight, gorusAcik } from '../../shared/shadow.js';
import { lightsFromMap, effectiveRadius, weatherProgress, blendWeather, yapiIsigi } from '../../shared/light.js';
import { moveSpeed, ambientLight, dayPhase, attackDamage } from '../../shared/formulas.js';
import { S2C, msg } from '../../shared/protocol.js';
import { ResourceNode, Mob, Npc, Station, Drop, PlotObject } from './entities.js';
import { collectSpawns } from './spawns.js';
import { checkWalkPortals } from './portals.js';
import { applyEffect, tickEffects } from './effects.js';
import { faintPenalty } from './economy.js';
import { uyanmaYeri, gotur } from './uyanma.js';
import { korumali, korumaBitir } from './varis.js';
import {
  canavarIzYaz, donusTikandi, engelde, engelsizYuru, estenAyril, govde, ilerledi, izYaz, sonrakiNokta,
  takipSifirla, ulasamiyor, yuzCevir,
} from './izSurme.js';
import { tickStalls } from './market.js';
import { tickRentals } from './rentals.js';
import { tickExplore } from './explore.js';
import { sisOlcusu } from '../../shared/fog.js';
import { tickUpkeep } from './upkeep.js';
import { farmState } from './farm.js';
import { wornArmorSkill } from '../../shared/armor.js';

const chunkKey = (x, y) => `${Math.floor(x / CHUNK_PX)},${Math.floor(y / CHUNK_PX)}`;

export class Scene {
  constructor(def, map, content, world = null) {
    this.id = def.id;
    this.def = def;
    this.map = map;
    this.content = content;
    /** Sahneler arasi gecis icin World'e geri referans (bkz. portals.js). */
    this.world = world;
    this.collider = new Collider(map);

    /**
     * STATIK HARITA ISIKLARI - haritanin 'lights' obje katmanindan.
     *
     * Bunlar ENTITY DEGIL: carpismalari yok, sprite'lari yok, 'E' ile
     * kullanilmazlar. Sadece "su noktadan su yaricapta isik cikar" derler;
     * cizim haritanin kendi sanatinda (duvar mesalesi, ates cukuru) durur.
     * Eskiden bunlar station_torch entity'siydi ve haritada gereksiz yer
     * kapliyordu - hatta kati olduklari icin yol bulmayi bozuyorlardi.
     */
    this.lights = lightsFromMap(map, content.lights);

    this.entities = new Map();      // id -> entity
    this.players = new Map();       // id -> Player
    this.chunks = new Map();        // "cx,cy" -> Set<entity>

    /**
     * UYUYAN CHUNK. Sunucu yalniz bir oyuncunun gordugu (3x3) chunk'lari
     * isler; geri kalani UYUR. Sahne ne kadar buyurse buyusun tick maliyeti
     * oyuncu sayisiyla orantili kalir, harita alaniyla degil.
     * `uyanik` bu tick'in kumesi, `islenen` son tick'te islenen entity sayisi.
     */
    this.uyanik = new Set();
    this.islenen = 0;
    this.snapshotIslenen = 0; // son snapshotta ag durumu hesaplanan entity sayisi
    this._esyaTaramasi = 0;

    /**
     * Gun ilerlemesi 0..1 (0 = clockOffset'in gosterdigi saat, varsayilan 06:00).
     *
     * START_TOD ortam degiskeni baslangic saatini EZER - gece isigini
     * sinamak icin: `START_TOD=0.66 npm start` (~21:50'de baslar). Gun 48
     * gercek dakika; gecenin gelmesini beklemek 20 dakika suruyordu ve
     * golge isini gorsel kontrol etmek icin sabit iki kere elle
     * degistirilmisti. Sayiyi elle degistirmek disari sizar, bu sizmaz.
     */
    const baslangic = Number(process.env.START_TOD);
    this.timeOfDay = Number.isFinite(baslangic) ? ((baslangic % 1) + 1) % 1 : 0.15;
    this.dayLengthMin = def.dayLengthMin ?? 48;
    this.dayLengthMs = this.dayLengthMin * 60000;
    this.lastTimeBroadcast = 0;
    /** Gun fazlari KODDA DEGIL veride (data/daycycle.json). */
    this.phases = content.dayPhases;

    /**
     * HAVA (BLOK H). Sahne basina, SUNUCUDA belirlenir.
     * Ic mekan hava almaz: catinin altinda yagmur yagmaz.
     */
    this.indoor = typeof def.indoorLight === 'number';
    this.weather = 'clear';
    this.weatherUntil = 0;
    /** Gecis icin: onceki hava ve degisim ani (bkz. weatherMix). */
    this.weatherPrev = 'clear';
    this.weatherAt = 0;
    this.weatherEffectId = null;
    this.nextWeatherRoll = 0;
    this.nextBoltAt = 0;
    /**
     * YANAN ATESLER (BLOK S3): yildirimin dustugu yerde kalan gecici
     * alevler. Entity DEGILLER - carpisma kutulari yok, sadece isik
     * verirler ve icinde durani yakarlar.
     */
    this.fires = [];

    /**
     * GECE YARATIKLARI (BLOK F). data/mobs.json'da nightOnly:true olan canlilar
     * dunyada surekli durmaz; spawn noktalari burada bekler, gece cikar,
     * safakta dagilir. Liste _spawnFromMap'ten ONCE var olmali.
     */
    this.nightSpawns = [];
    this._nightCreaturesOut = false;

    this.startPoint = this._resolveStartPoint();
    this._spawnFromMap();
    this._syncNightCreatures(this.isNight());

    const gates = map.portals.length ? `, ${map.portals.length} geçit` : '';
    console.log(`[scene:${this.id}] ${map.width}x${map.height} tile, ${this.entities.size} entity${gates}${this.lights.length ? `, ${this.lights.length} isik` : ``}, baslangic (${this.startPoint.x | 0}, ${this.startPoint.y | 0})`);
  }

  /* ======================================================================
   * KURULUM
   * ====================================================================== */

  _resolveStartPoint() {
    const z = this.map.findZone('player_start');
    if (z) return { x: z.x, y: z.y };
    return { x: this.map.pixelWidth / 2, y: this.map.pixelHeight / 2 };
  }

  _spawnFromMap() {
    const list = collectSpawns(this.id, this.map, this.content);
    for (const s of list) {
      const { type, def } = s.entry;
      // Gece yaratigi simdi dogmaz; noktasi kaydedilir, karanlikta cikar.
      /* GECE YARATIGI VE GECE BITKISI simdi dogmaz; noktasi kaydedilir,
       * karanlikta cikar. Ikisi de ayni listede: fark sadece hangi sinifin
       * kuruldugu, dogma/silinme kurali birebir ayni. */
      if (def.nightOnly && (type === 'mob' || type === 'node')) {
        this.nightSpawns.push({ tur: type, def, x: s.x, y: s.y, id: null });
        continue;
      }
      let e = null;
      if (type === 'node') e = new ResourceNode(def, s.x, s.y);
      else if (type === 'mob') e = new Mob(def, s.x, s.y);
      else if (type === 'npc') e = new Npc(def, s.x, s.y);
      else if (type === 'station') e = new Station(def, s.x, s.y, s.props);
      if (e) this.addEntity(e);
    }
  }

  /* ======================================================================
   * ENTITY YONETIMI + CHUNK INDEKSI
   * ====================================================================== */

  addEntity(e) {
    this.entities.set(e.id, e);
    this._indexChunk(e);
    if (e.type === ENTITY.PLAYER) this.players.set(e.id, e);
    this.refreshBlocker(e);
    return e;
  }

  /**
   * Engeli guncel konuma tasir; artik kati degilse kaldirir.
   * KURAL shared/collision.js'te - istemci de ayni yeri okur, ikisi sapamaz.
   */
  refreshBlocker(e) {
    const opts = {
      dead: e.isAlive ? !e.isAlive() : false,
      open: e.open === true,          // kapi acikssa kati degil (BLOK E2)
    };
    const box = collisionBoxFor(e.type, e.def, opts);
    /* opaque: golge dusurur mu, shadow: TAM OLARAK NEREDE keser (BLOK W/W4).
     * Ikisi de shared/collision.js'te - istemci ayni yeri okuyor. Golge izi
     * olup carpismasi olmayan sey de kaydedilir: yol kesmez, golge duser. */
    const golge = shadowRectsFor(e.type, e.def, opts);
    /* Canavarin engeli istemcinin bildigi yerde durur: agda TAM SAYI (entities.js netState). Yarim piksel fark,
     * bitisik duran oyuncuya istemcide "icindesin" dedirtir; tahmin canavara girer, her pakette geri cekilirdi. */
    const canli = e.type === ENTITY.MOB;
    if (box || golge) {
      this.collider.addBlocker(e.id, {
        x: canli ? Math.round(e.x) : e.x, y: canli ? Math.round(e.y) : e.y, w: box?.w ?? 0, h: box?.h ?? 0,
        opaque: !!golge, shadow: golge,
        siper: siperMi(e.type, e.def),
        canli,
      });
    } else this.collider.removeBlocker(e.id);
  }

  removeEntity(e) {
    if (!this.entities.has(e.id)) return;
    this.entities.delete(e.id);
    this.players.delete(e.id);
    this.collider.removeBlocker(e.id);
    const set = this.chunks.get(e.chunkKey);
    if (set) { set.delete(e); if (!set.size) this.chunks.delete(e.chunkKey); }
    // Artik hicbir chunk indeksinde degil. Bunu SIFIRLAMAK sart: entity baska
    // bir sahneye tasinirsa (gecit) _indexChunk ayni anahtari gorup "zaten
    // dogru yerdesin" diye erken cikar ve entity hicbir yere kaydolmaz.
    e.chunkKey = null;
    e.removed = true;
  }

  _indexChunk(e) {
    const key = chunkKey(e.x, e.y);
    if (key === e.chunkKey) return;
    if (e.chunkKey) {
      const old = this.chunks.get(e.chunkKey);
      if (old) { old.delete(e); if (!old.size) this.chunks.delete(e.chunkKey); }
    }
    let set = this.chunks.get(key);
    if (!set) { set = new Set(); this.chunks.set(key, set); }
    set.add(e);
    e.chunkKey = key;
  }

  visibleChunkKeys(x, y) {
    const cx = Math.floor(x / CHUNK_PX), cy = Math.floor(y / CHUNK_PX);
    const keys = [];
    for (let dy = -AOI_CHUNK_RADIUS; dy <= AOI_CHUNK_RADIUS; dy++) {
      for (let dx = -AOI_CHUNK_RADIUS; dx <= AOI_CHUNK_RADIUS; dx++) keys.push(`${cx + dx},${cy + dy}`);
    }
    return keys;
  }

  entitiesNear(x, y, radius) {
    const out = [];
    for (const key of this.visibleChunkKeys(x, y)) {
      const set = this.chunks.get(key);
      if (!set) continue;
      for (const e of set) if (dist(x, y, e.x, e.y) <= radius) out.push(e);
    }
    return out;
  }

  /* ======================================================================
   * OYUNCU GIRIS / CIKIS
   * ====================================================================== */

  addPlayer(player) {
    const spot = findFreeSpot(player.x, player.y, PLAYER_HITBOX, this.collider);
    player.x = spot.x; player.y = spot.y;
    this.addEntity(player);
    return player;
  }

  removePlayer(player) {
    // DIKKAT: burada diger oyuncularin "known" listesinden SILME.
    // Silinen entity'nin gittigi haberi (snapshot "del" listesi) tam da o
    // listeden hesaplanir: known'da olup artik gorunmeyen = silindi. Onceden
    // silersen haber hic gitmez ve entity istemcide HAYALET olarak kalir.
    // removeEntity onu chunk indeksinden dusurmesi yeterli.
    this.removeEntity(player);
  }

  broadcast(type, payload, exceptId = null) {
    const packet = msg(type, payload);
    for (const p of this.players.values()) {
      if (p.id === exceptId) continue;
      p.session.sendRaw(packet);
    }
  }

  /** Sadece belirli bir noktayi gorenlere yolla. */
  broadcastNear(x, y, type, payload) {
    const keys = new Set(this.visibleChunkKeys(x, y));
    const packet = msg(type, payload);
    for (const p of this.players.values()) {
      if (keys.has(chunkKey(p.x, p.y))) p.session.sendRaw(packet);
    }
  }

  /* ======================================================================
   * UYUYAN CHUNK
   * ====================================================================== */

  /** Oyunculardan en az birinin gordugu chunk anahtarlari. Oyuncu yoksa bos. */
  _uyanikChunklar() {
    const out = new Set();
    for (const p of this.players.values()) {
      for (const key of this.visibleChunkKeys(p.x, p.y)) out.add(key);
    }
    return out;
  }

  /** Uyanik chunk'lardaki entity'ler, tek dizi olarak (kopya). */
  _uyanikEntityler() {
    const out = [];
    for (const key of this.uyanik) {
      const set = this.chunks.get(key);
      if (set) for (const e of set) out.push(e);
    }
    return out;
  }

  /**
   * Uyanik kumeyi yeniler ve gecisleri isler.
   *
   * UYUYAN chunk'ta zaman akmaz ama KACIRILAN ZAMAN kendiliginden yakalanir:
   * olum/respawn, kaynak dogusu ve ekin buyumesi sayac degil SAAT DAMGASI
   * (deadUntil, respawnAt, plantedAt) tutar; uyaninca ilk tick "vakit
   * gelmis" gorur. Tek istisna ekin: ag durumu (farmStage) 5 sn'de bir
   * tazelendigi icin uyanista hemen tazelenir.
   */
  _uyanikGuncelle(now) {
    const yeni = this._uyanikChunklar();
    for (const key of this.uyanik) {
      if (yeni.has(key)) continue;
      const set = this.chunks.get(key);
      if (!set) continue;
      for (const e of [...set]) {
        // Kavga ortasinda uyuyan canavar evine doner: kimse kovalayani gormez
        if (e instanceof Mob && e.isAlive() && (e.ai === 'chase' || e.ai === 'flee' || e.ai === 'return')) {
          this._mobEveDon(e);
        }
      }
    }
    for (const key of yeni) {
      if (this.uyanik.has(key)) continue;
      const set = this.chunks.get(key);
      if (!set) continue;
      // Kopya: olu mob evine donunce chunk'i degisip bu kumeden cikabilir
      for (const e of [...set]) this._uyanisYakala(e, now);
    }
    this.uyanik = yeni;
  }

  /**
   * Uyumus chunk'tan yeni uyanan entity icin kacirilan zamani HEMEN yakalar.
   * Tick bunu zaten yapar ama oyuncu tick'ten SONRA gelebilir (gecit, ayni
   * sahnede arac yolculugu, tick'te bayilip baslangica tasinma): ilk paket
   * dolmus suresi olan kaynagi bos, olu canavari olu gostermemeli. Hepsi
   * saat damgasi karsilastirmasi oldugu icin tekrar cagrilmasi zararsiz.
   */
  _uyanisYakala(e, now) {
    if (e instanceof ResourceNode) e.tryRespawn(now);
    else if (e instanceof Mob) { if (!e.isAlive()) this._tickDeadMob(e, now); }
    else if (e instanceof PlotObject && e.def.kind === 'farm') this._ekinTazele(e, now);
  }

  /**
   * Canavari evine, tam canla ve bosta koyar. Yalniz UYUYAN bir chunk'ta
   * cagrilir; ayrildigi nokta kimse tarafindan gorulmez. Ev ise genelde
   * gorulmez (tek oyuncuda bagli alan ve birakma mesafesi ayni 3x3 icinde
   * kalir) ama iki oyuncu ya da genis zoom varsa ev baska birinin alaninda
   * olabilir ve canavar orada beliriverir.
   */
  _mobEveDon(e) {
    this._mobGiveUp(e);
    e.x = e.homeX; e.y = e.homeY;
    e.hp = e.maxHp;
    e.ai = 'idle';
    e.moving = false;
    e.wanderTarget = null;
    takipSifirla(e);
    this._indexChunk(e);
    this.refreshBlocker(e);
  }

  /* ======================================================================
   * TICK
   * ====================================================================== */

  tick(dtMs, now) {
    this._tickTime(dtMs, now);
    // Hava OYUNCULARDAN ONCE: bu tick'in hizi ve toplamasi guncel havaya gore
    this._tickWeather(now);
    /* Atesler OYUNCULARDAN ONCE: bu tick'in karanlik kontrolu yeni yanan
     * atesi gormeli, sonmus olani gormemeli. */
    this._tickFires(now, dtMs);
    for (const p of this.players.values()) this._tickPlayer(p, dtMs, now);
    this._uyanikGuncelle(now);
    /* TEK dizi: dongu sirasinda chunk degistiren entity ne atlanir ne iki
     * kez islenir (Set uzerinde gezerken tasinan eleman iki kez gorunebilir).
     * DIKKAT: tick sirasinda silinen entity (safakta dagilan gece canavari
     * gibi) dizide KALIR; her dongu `!this.entities.has(e.id)` ile atlamali,
     * yoksa silinmis entity chunk indeksine geri sokulur (hayalet). */
    const uyanikler = this._uyanikEntityler();
    this.islenen = uyanikler.length;
    this._tickNodes(now, uyanikler);
    this._tickMobs(dtMs, now, uyanikler);
    this._tickDrops(now, uyanikler);
    this._tickFarms(now, uyanikler);
    // Pazar: kiraci tezgahin basinda mi, kira doldu mu? (BLOK E3)
    tickStalls(this, now);
    // Kiralik bina: kira odenmediyse yeniden kiraya cikar (BLOK E4)
    tickRentals(this.world, this, now);
    // Arazi aidati: odenmeyen arazi yikintiya duser, penceresi dolan havuza
    tickUpkeep(this.world, this, now);
  }

  /**
   * Saat akar ve arada bir yayinlanir.
   *
   * Yayin araligi 5 sn'dir ama HUD DAKIKA DAKIKA ilerler: istemci iki paket
   * arasinda saati kendi yurutur ve her pakette sunucuya geri hizalanir
   * (bkz. client/js/ui/hud.js). Saati saniyede bir yollamak, hicbir sey
   * degistirmeyen bir paketi 20 kat sik gondermek olurdu.
   */
  _tickTime(dtMs, now) {
    this.timeOfDay = (this.timeOfDay + dtMs / this.dayLengthMs) % 1;
    if (now - this.lastTimeBroadcast > 5000) {
      this.lastTimeBroadcast = now;
      this.broadcast(S2C.TIME, {
        tod: Math.round(this.timeOfDay * 10000) / 10000,
        phase: this.phaseId(),
        light: Math.round(this.currentLight() * 100) / 100,
        weather: this.weather,
      });
    }
  }

  /**
   * KACINCI OYUN GUNU. Tarim sulamasi "gunde bir kere" derken bunu sayar.
   *
   * Sahnenin gorunen saatinden (timeOfDay) BAGIMSIZ, duvar saatinden
   * turetilir. Sebep: bu sayi veritabaninda saklaniyor (tarlanin hangi gun
   * sulandigi) ve sunucu yeniden baslayinca ayni kalmali. Sahne saati
   * acilista sifirlaniyor; ona baglasaydik restart sonrasi oyuncu ayni
   * tarlayi ikinci kez sulayabilirdi.
   *
   * Bedeli: gun sinirinin ekrandaki saatle tam ortusmemesi. Kural yine de
   * kesin - iki sulama arasi TAM bir oyun gunu geciyor.
   */
  dayNumber(now = Date.now()) { return Math.floor(now / this.dayLengthMs); }

  phaseId() { return dayPhase(this.timeOfDay, this.phases).id; }
  /** Gece kurallari isler mi? Karanlik ic mekanda hep; phaseId() gercek saati soyler. */
  isNight() { return this.def?.karanlik === true || this.phaseId() === 'night'; }

  /* --- Hava (BLOK H) -------------------------------------------------- */

  /**
   * DINAMIK HAVA.
   *
   * Kural basit: hava varken zar atilmaz, once mevcut hava bitsin. Bittiginde
   * bir sonraki zar zamani gelene kadar hava aciktir - yani yagmurdan sise
   * gecis olmaz, arada hep bir aciklik olur. Bu kasitli: surekli bir seyler
   * yagan dunya yorucu olur, havanin degismesi bir OLAY olmali.
   *
   * Sanslar data/weather.json icinde ve sahne bazinda ezilebilir.
   */
  _tickWeather(now) {
    if (this.indoor) return;                       // catinin altinda yagmur yagmaz

    if (this.weather !== 'clear' && now >= this.weatherUntil) {
      this._setWeather('clear', 0);
    }

    if (!this.nextWeatherRoll) {
      // Ilk zar hemen atilmasin - sunucu acilir acilmaz firtina cikmasi tuhaf olur
      this.nextWeatherRoll = now + (this.content.weather.rollEveryMin ?? 4) * 60000;
      return;
    }
    if (now < this.nextWeatherRoll) { this._tickLightning(now); return; }

    this.nextWeatherRoll = now + (this.content.weather.rollEveryMin ?? 4) * 60000;
    if (this.weather === 'clear') this._rollWeather(now);
    this._tickLightning(now);
  }

  _rollWeather(now) {
    const sanslar = this.content.weatherChancesFor(this.id);
    for (const [tur, ayar] of Object.entries(sanslar)) {
      if (Math.random() >= (ayar.chance ?? 0)) continue;
      const [enAz, enCok] = ayar.durationMin || [3, 6];
      const sure = (enAz + Math.random() * (enCok - enAz)) * 60000;
      this._setWeather(tur, now + sure);
      return;                                      // ilk tutan kazanir
    }
  }

  _setWeather(id, until) {
    if (this.weather === id) return;
    const tur = this.content.weatherType(id);
    /* GECIS: eski hava hemen silinmez, bir sure yenisiyle karisir. Istemciye
     * ilerlemeyi degil DEGISIM ANINI yolluyoruz - iki taraf t'yi kendi
     * hesaplasin diye (bkz. shared/light.js -> weatherProgress). */
    this.weatherPrev = this.weather;
    this.weatherAt = Date.now();
    this.weather = id;
    this.weatherUntil = until;
    this.weatherEffectId = tur?.effect || null;
    this.nextBoltAt = 0;
    this.broadcast(S2C.WEATHER, { id, until: until || 0, prev: this.weatherPrev, at: this.weatherAt });
    console.log(`[hava] ${this.id}: ${tur?.name || id}${until ? ` (${Math.round((until - Date.now()) / 60000)} dk)` : ''}`);
  }

  /**
   * YILDIRIM (sadece firtinada).
   *
   * Agaca duser: agac yok olur (uzun bir sure geri gelmez), cevresindeki
   * oyuncu agir hasar alir. Hedef, BIR OYUNCUNUN GORDUGU agaclar arasindan
   * secilir - kimsenin olmadigi yerde agaclarin sessizce kaybolmasi dunyayi
   * oyuncunun arkasindan degistirmek olurdu.
   */
  _tickLightning(now) {
    const ly = this.content.weatherType(this.weather)?.lightning;
    if (!ly) return;

    const [enAz, enCok] = ly.everySec || [10, 20];
    if (!this.nextBoltAt) {
      this.nextBoltAt = now + (enAz + Math.random() * (enCok - enAz)) * 1000;
      return;
    }
    if (now < this.nextBoltAt) return;
    this.nextBoltAt = now + (enAz + Math.random() * (enCok - enAz)) * 1000;

    const adaylar = [];
    for (const p of this.players.values()) {
      for (const e of this.entitiesNear(p.x, p.y, CHUNK_PX)) {
        if (e instanceof ResourceNode && e.def.skill === 'woodcutting' && e.state === 'full') adaylar.push(e);
      }
    }
    if (!adaylar.length) return;

    const agac = adaylar[Math.floor(Math.random() * adaylar.length)];

    // Agac yok olur - normalden cok daha gec geri gelir
    agac.uses = 0;
    agac.state = 'empty';
    agac.respawnAt = now + (agac.def.respawnMs ?? 120000) * (ly.treeRespawnMult ?? 3);

    // Cevredeki oyuncu agir hasar alir (max 3x3 tile)
    const r = ly.radius ?? 26;
    for (const p of this.players.values()) {
      if (p.down || dist(p.x, p.y, agac.x, agac.y) > r) continue;
      p.hp = Math.max(0, p.hp - (ly.damage ?? 40));
      this.markCombat(p, now);
      p.session.send(S2C.TOAST, { text: `Yıldırım çarptı! -${ly.damage ?? 40} can`, kind: 'damage' });
      if (p.hp <= 0) this._playerDown(p);
    }

    /* ATES KALIR (BLOK S3). Carpma bir andir; yanan agac bir sure durur,
     * isik verir ve icinde durani yakar.
     *
     * Ates bir ENTITY DEGIL, sahnenin kendi listesinde duruyor. Entity
     * yapsaydik snapshot/carpisma/paperdoll yollarinin hepsine dokunmak
     * gerekirdi; ustelik dunyaya kati obje koymak testlerin yol bulmasini
     * bozuyor (BLOK H'nin birinci tuzagi). Atesin carpisma kutusu yok -
     * icinden gecebilirsin, sadece canini yakar. */
    const at = ly.fire;
    if (at) {
      this.fires.push({
        x: agac.x, y: agac.y,
        until: now + (at.durationSec ?? 12) * 1000,
        radius: at.radius ?? 20,
        dps: at.dps ?? 25,
        lightRadius: at.lightRadius ?? 80,
      });
    }

    /* Ates istemciye BURADA, bir kere bildirilir - her tick yollamak
     * gereksiz trafik olurdu. Istemci sureyi kendi sayar ve kendi soner. */
    this.broadcastNear(agac.x, agac.y, S2C.BOLT, {
      x: Math.round(agac.x), y: Math.round(agac.y),
      fire: at ? { ms: (at.durationSec ?? 12) * 1000, r: at.lightRadius ?? 80 } : null,
    });
  }

  /**
   * YANAN ATESLER (BLOK S3).
   *
   * Sureleri dolani siler, icinde durani yakar. Hasar SANIYE BASINA:
   * tick basina sabit bir sayi verseydik hasar tick hizina baglanirdi -
   * sunucu yavaslayinca ates zayiflardi.
   */
  _tickFires(now, dtMs) {
    if (!this.fires.length) return;

    for (let i = this.fires.length - 1; i >= 0; i--) {
      if (this.fires[i].until <= now) this.fires.splice(i, 1);
    }
    if (!this.fires.length) return;

    for (const p of this.players.values()) {
      if (p.down) continue;
      for (const f of this.fires) {
        if (dist(p.x, p.y, f.x, f.y) > f.radius) continue;
        p.hp = Math.max(0, p.hp - f.dps * (dtMs / 1000));
        this.markCombat(p, now);
        /* Uyari saniyede bir: her tick bildirim yollamak ekrani doldururdu. */
        if (!p.atesUyariAt || now >= p.atesUyariAt) {
          p.atesUyariAt = now + 1000;
          p.session?.send(S2C.TOAST, { text: 'Alevlerin içindesin!', kind: 'damage' });
        }
        if (p.hp <= 0) this._playerDown(p);
        break;                              // ic ice atesler iki kat yakmasin
      }
    }
  }

  /* --- Oyuncu -------------------------------------------------------- */

  _tickPlayer(p, dtMs, now) {
    // Karanlikta mi, hava ne? Etki sisteminden ONCE bilinmeli ki cezasi
    // bu tick'in hareketine ve toplamasina yansisin.
    this._refreshDarkness(p, now);
    p.weatherEffect = this.weatherEffectId;
    // Once etkiler: suresi dolan buff'lar dusmeli, aclik esigi degistiyse
    // cezasi bu tick'in hareketine ve toplamasina yansimali.
    /* Pasif deger etkiden ONCE yazilir: karanlik cezasi kurulurken
     * madencinin alisikligini bilmesi gerekiyor (server/game/effects.js). */
    p.passiveDarkGather = p.passiveOf('dark_gather_speed');
    tickEffects(p, this.content, now);
    this._processInputs(p, dtMs);
    izYaz(p);                            // kovalayan canavar bu izden gider (izSurme.js)
    this._tickSurvival(p, dtMs);
    this._tickTorch(p, dtMs);
    this._tickAction(p, now);
    this._autoPickup(p);
    // Kesif sisi: gezdigi yer harita panelinde acilsin (sunucu karar verir)
    tickExplore(this, p, now);
    this._indexChunk(p);
    // Yuruyerek gecilen gecitler (biyom kenari, sehir kapisi). Gecisin kendisi
    // burada YAPILMAZ; kuyruga girer, World tick sonunda bosaltir.
    checkWalkPortals(this, p, now);
  }

  _processInputs(p, dtMs) {
    // Sahne gecisinden hemen sonra: istemci SCENE_CHANGE'i gormeden once yola
    // cikmis tuslar yeni sahnede uygulanmasin, yoksa varis noktasindan kayar.
    if (Date.now() < p.inputBlockedUntil) {
      p.inputQueue.length = 0;
      p.moving = false;
      return;
    }

    // ANTI-CHEAT: birikmis input kuyrugu makul degilse at (hiz hilesi girisimi)
    if (p.inputQueue.length > 30) p.inputQueue.length = 0;

    let processed = 0;
    let movedThisTick = false;

    while (p.inputQueue.length && processed < MAX_INPUTS_PER_TICK) {
      const inp = p.inputQueue.shift();
      processed++;

      // ANTI-CHEAT: dt istemciden gelir ama SUNUCU kirpar
      const dtSec = Math.min(Math.max(inp.dt ?? TICK_MS, 0), MAX_INPUT_DT_MS) / 1000;

      // Hiz: ekipman + AKTIF ETKILER (ac oyuncu yavaslar - BLOK C)
      const stats = p.cachedStats;
      let speed = moveSpeed(PLAYER_SPEED, stats.moveSpeed, p.inventory.weight(), p.inventory.maxWeight());

      const wantsRun = !!inp.run && p.stamina > 1;
      if (wantsRun) {
        speed *= PLAYER_RUN_MULT;
        p.stamina = Math.max(0, p.stamina - RUN_STAMINA_PER_SEC * dtSec);
      }

      // Ilk yuruyus varis korumasini bitirir; yonsuz girdi bitirmez
      if (inp.up || inp.down || inp.left || inp.right) korumaBitir(p);
      applyInput(p, inp, dtSec, speed, PLAYER_HITBOX, this.collider, p.id);
      p.lastSeq = inp.seq | 0;
      if (p.moving) movedThisTick = true;
    }

    if (!p.inputQueue.length && !movedThisTick) p.moving = false;

    // Hareket eden oyuncunun devam eden isi iptal olur (toplama/uretim)
    if (movedThisTick && p.action) this.cancelAction(p, 'moved');
  }

  /**
   * KARANLIKTA MI? (BLOK F - gece etkisi)
   *
   * Iki sart: sahnenin isigi esigin altinda VE yakinda yanan bir isik yok.
   * Ic mekanlar sabit isiklidir (scenes.json/indoorLight), sehir ve arazi
   * bolgesi mesale doludur - ceza asil VAHSI DOGADA isler. Isik kaynagi
   * kimin olursa olsun sayilir: baskasinin mesalesinin altinda da guvendesin.
   *
   * Yarim saniyede bir bakilir; her tick'te cevre taramak bosuna yuk olurdu
   * ve karanlik saniyeler icinde degisen bir sey degil.
   */
  _refreshDarkness(p, now) {
    const np = this.content.nightPenalty;
    if (!np) { p.inDark = false; return; }
    if (now < (p.darkCheckAt || 0)) return;
    p.darkCheckAt = now + 500;

    // SADECE GECE. Safak, gunduz ve aksam stat degistirmez (data/effects.json)
    const faz = this.isNight() ? 'night' : this.phaseId();
    if (np.phases && !np.phases.includes(faz)) { p.inDark = false; return; }
    if (this.currentLight() >= np.belowLight) { p.inDark = false; return; }

    /* Once STATIK harita isiklari: sokak mesaleleri, ates cukurlari. Bunlar
     * entity olmadigi icin asagidaki entity taramasi onlari gormez. Sehirde
     * genellikle ilk burada eslesir, dongu erken biter. */
    /* GOLGE (BLOK W): menzilde olmak yetmez, isik SANA ULASMALI. Isiktan
     * oyuncuya tek isin (shared/shadow.js); arada duvar, kaya ya da agac
     * govdesi varsa o isik seni aydinlatmiyor demektir. Istemci de ayni
     * izgarayla ayni golgeyi ciziyor - gordugun ile cezan ayrismasin.
     *
     * Maliyet: aday isik basina en fazla 8-9 kare okumasi + yakindaki opak
     * kutulara birer kesisim, yarim saniyede bir. Isin ancak MESAFE tutunca
     * atilir - uzak isiklar bedava elenir.
     *
     * ENGELLER TEMBEL: cevredeki engelleri toplamak (Collider.occluders, 200 px
     * icindeki ~625 kova) kontrolun en pahali kismi - olcum 2026-12-09, gece
     * Meadowbrook: 34 us / kontrol, golgesiz 1 us. Ilk aday isikta BIR kez
     * toplanir; menzilde isik yoksa hic toplanmaz (vahsi doga gecesinin cogu).
     * Kural ayni, yalniz bosuna is yok.
     *
     * KAPATMA DUGMESI: data/lights.json -> shadows:false ise isin atilmaz,
     * eski kural (menzil yeter) geri gelir. Istemci de ayni bayraga bakar. */
    const golge = this.content.lights?.shadows !== false;
    let engeller = null;
    const ulasir = (x, y) => {
      if (!golge) return true;
      engeller ??= this.collider.occluders(p.x, p.y, 200);
      return hasLineOfSight(x, y, p.x, p.y, engeller);
    };

    const hava = this.weatherMix(now);
    for (const l of this.lights) {
      if (l.guc < 1) continue;          // kisik isik (kristal, mantar) mesale yerine gecmez
      const r = effectiveRadius(l.radius, l, hava);
      if (r > 0 && dist(p.x, p.y, l.x, l.y) <= r && ulasir(l.x, l.y)) { p.inDark = false; return; }
    }

    /* Yanan atesler (BLOK S3): entity olmadiklari icin asagidaki taramada
     * yoklar, ama isik kaynagidirlar - alevin dibinde karanlikta sayilmazsin. */
    for (const f of this.fires) {
      const r = effectiveRadius(f.lightRadius, null, hava);
      if (r > 0 && dist(p.x, p.y, f.x, f.y) <= r && ulasir(f.x, f.y)) { p.inDark = false; return; }
    }

    // Sonra ENTITY isiklari: arazidekiler ve ELDE TUTULAN mesaleler.
    // Her kaynagin KENDI yaricapi gecerlidir. Kimin tuttugu onemli degil:
    // yanindaki oyuncunun mesalesi de seni karanliktan cikarir (BLOK H).
    // Kendi mesalen icin isin atilmaz - kendine her zaman ulasirsin.
    for (const e of this.entitiesNear(p.x, p.y, 200)) {
      const r = this.lightRadiusOf(e);
      if (r > 0 && dist(p.x, p.y, e.x, e.y) <= r && (e === p || ulasir(e.x, e.y))) { p.inDark = false; return; }
    }
    p.inDark = true;
  }

  /**
   * Bir entity ne kadar genis isik yayiyor? (yoksa 0)
   * Tek kural: istasyon/yapi kendi tanimindan (yikiksa 0), oyuncu kusandigi esyadan.
   * Istemci de cizerken ayni iki kaynaga bakar - ikisi sapmasin.
   */
  lightRadiusOf(e) {
    const hava = this.weatherMix();
    if (e.type === ENTITY.PLAYER) {
      const src = e.lightSource?.() ?? null;
      return effectiveRadius(src?.radius ?? 0, src, hava);
    }
    const l = yapiIsigi(e.def, e.damaged);
    return effectiveRadius(l?.radius ?? 0, l, hava);
  }

  /**
   * MESALE YANAR VE BITER.
   *
   * Yanma sayaci esyanin kendi 'durability' alanidir: zaten kaydediliyor,
   * zaten istemciye gidiyor. Ayri bir alan acmak ayni seyi ikinci kez
   * saklamak olurdu.
   *
   * Sayac TEMBEL baslatilir (durability null ise burnSec'e cekilir): boylece
   * kusanma, sandiktan cikarma, kayittan yukleme - her yol kendiliginden
   * dogru calisir, her birine ayri kod yazmaya gerek kalmaz.
   *
   * Bitince YENISI OTOMATIK TAKILMAZ: yeni mesaleyi oyuncu yakar. Karanlikta
   * kalmak bir an olmali, arka planda sessizce cozulen bir sey degil.
   */
  _tickTorch(p, dtMs) {
    const e = p.inventory.equip.offhand;
    if (!e) return;
    const isik = this.content.item(e.item)?.light;
    if (!isik?.burnSec) return;

    if (e.durability == null) e.durability = isik.burnSec;
    const once = e.durability;
    /* MADENCILIK PASIFI: idareli mesale. Yanma suresini uzatmanin iki yolu
     * var - sayaci buyutmek ya da DAHA YAVAS TUKETMEK. Ikincisi secildi:
     * sayac buyutulseydi seviye atlayinca elindeki mesale birden uzardi,
     * yavas tuketimde ise pasif dogal olarak "bundan sonrasi" icin isler. */
    const idare = p.passiveOf('torch_burn_time');
    e.durability -= (dtMs / 1000) / (1 + idare / 100);

    /**
     * SAYAC ISLIYOR AMA GORUNMUYORDU. Envanter paketi sadece "degisince"
     * gidiyor (dirtyInventory) ve burasi onu yalnizca mesale BITTIGINDE
     * isaretliyordu. Sonuc: takiliyken sayi donuyor, cikarinca (o eylem
     * paketi tetikledigi icin) birden dusmus geliyordu.
     *
     * Her tick isaretlemek de yanlis olurdu - saniyede 10 envanter paketi
     * demek. Istemci sayiyi TAM SAYI goruyor (toNet -> Math.ceil), o yuzden
     * olcut de tam sayi: paket ancak GORUNEN sayi degisince gider,
     * yani saniyede bir kere.
     */
    if (Math.ceil(once) !== Math.ceil(e.durability)) p.dirtyInventoryView = true;

    const uyari = isik.warnSec ?? 60;
    if (once > uyari && e.durability <= uyari) {
      p.session?.send(S2C.TOAST, { text: 'Meşalen bitmek üzere.', kind: 'warn' });
    }

    if (e.durability <= 0) {
      delete p.inventory.equip.offhand;
      p.dirtyInventory = true;
      p.refreshVitals();                 // isik gitti -> statlar ve karanlik yeniden
      p.darkCheckAt = 0;                 // karanlik kontrolu beklemesin
      p.session?.send(S2C.TOAST, { text: 'Meşalen söndü.', kind: 'warn' });
    }
  }

  _tickSurvival(p, dtMs) {
    const dtMin = dtMs / 60000;
    p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN_PER_MIN * dtMin);
    if (p.hunger <= 0) {
      p.hp = Math.max(1, p.hp - STARVING_HP_LOSS_PER_MIN * dtMin);
    }
    if (!p.moving) {
      p.stamina = Math.min(p.maxStamina, p.stamina + STAMINA_REGEN_PER_SEC * (dtMs / 1000));
    }
    this._tickRegen(p, dtMs);
  }

  /**
   * CAN YENILENMESI - dovus disinda, yavas ve KARNIN TOKKEN.
   *
   * Uc sart da kasitli:
   *   dovus disinda : kacarken iyilesmek dovusu anlamsiz kilardi
   *   yavas         : takattan dort kat yavas - iyilesmek bir sure almali
   *   karnin tokken : yemegin isi stat cezasini kaldirmakla sinirli kalmasin.
   *                   "Ac adam iyilesmez."
   *
   * Sayilarin hepsi data/effects.json icinde; blok yoksa hic iyilesme olmaz.
   * Hareket etmek engel DEGIL: yurumek dinlenmeye engel olsaydi oyuncu
   * ilerlemek yerine bir kosede beklemek zorunda kalirdi.
   */
  _tickRegen(p, dtMs) {
    const r = this.content.regen;
    if (!r) return;
    if (p.hp >= p.maxHp) return;
    if (Date.now() < p.regenBlockedUntil) return;
    if (p.hunger < (r.minHunger ?? 0)) return;

    p.hp = Math.min(p.maxHp, p.hp + r.perSec * (dtMs / 1000));
  }

  /**
   * DOVUSE GIRDI: iyilesme sayaci sifirlanir.
   * Hasar ALAN da VEREN de burayi cagirir - tek yer olmasi onemli, yoksa
   * "vurunca iyilesme duruyor ama vurulunca durmuyor" gibi bir asimetri
   * fark edilmeden kalir.
   */
  markCombat(p, now = Date.now()) {
    const r = this.content.regen;
    if (!r || p.type !== ENTITY.PLAYER) return;
    p.regenBlockedUntil = Math.max(p.regenBlockedUntil, now + (r.outOfCombatMs ?? 0));
  }

  _tickAction(p, now) {
    const a = p.action;
    if (!a) return;
    if (now < a.endsAt) return;
    // Is bitti -> tamamlanmasini actions.js yapar (geri cagri)
    a.onComplete?.(this, p, a);
  }

  cancelAction(p, reason = 'cancel') {
    if (!p.action) return;
    const a = p.action;
    const target = this.entities.get(a.targetId);
    if (target instanceof ResourceNode && target.gatheredBy === p.id) target.gatheredBy = null;

    // ANTI-DUPE karsiligi: uretim iptal edilirse malzemeler GERI VERILIR.
    if (a.kind === 'craft' && Array.isArray(a.refund)) {
      for (const i of a.refund) p.inventory.add(i.item, i.qty);
      p.dirtyInventory = true;
      // Istasyon ucreti de geri (BLOK D) - iptal ceza degil
      if (a.refundCoins > 0) p.coins += a.refundCoins;
    }

    p.action = null;
    p.session.send(S2C.PROGRESS, { active: false, reason });
  }

  _autoPickup(p) {
    for (const e of this.entitiesNear(p.x, p.y, PICKUP_RANGE)) {
      if (e.type !== ENTITY.DROP) continue;
      const now = Date.now();
      if (now < (e.pickupAfter || 0)) continue;
      if (e.ownerCharId && e.ownerCharId !== p.characterId && now < e.protectedUntil) continue;
      const left = p.inventory.add(e.item, e.qty);
      const taken = e.qty - left;
      if (taken <= 0) continue;
      e.qty = left;
      p.dirtyInventory = true;
      p.session.send(S2C.TOAST, { text: `+${taken} ${this.content.item(e.item)?.name ?? e.item}`, kind: 'loot' });
      if (e.qty <= 0) this.removeEntity(e);
    }
  }

  /* --- Node'lar ------------------------------------------------------ */

  _tickNodes(now, uyanikler) {
    for (const e of uyanikler) {
      if (!this.entities.has(e.id)) continue;
      if (e instanceof ResourceNode) e.tryRespawn(now);
    }
  }

  /* --- Mob AI (BLOK F) ------------------------------------------------
   * Uc mizac (notr / korkak / agresif), TASMA (leash) ve iki menzil tipi.
   * Butun kararlar sunucuda verilir; istemci sadece sonucu cizer.
   * ------------------------------------------------------------------- */

  _tickMobs(dtMs, now, uyanikler) {
    const night = this.isNight();
    const dtSec = dtMs / 1000;

    // Gece yaratiklari karanlikta cikar, safakta dagilir
    if (night !== this._nightCreaturesOut) this._syncNightCreatures(night);

    for (const e of uyanikler) {
      if (!this.entities.has(e.id)) continue;   // safakta dagilan gece canavari
      if (!(e instanceof Mob)) continue;

      if (!e.isAlive()) { this._tickDeadMob(e, now); continue; }

      // Gece guclenmesi: can, hasar, aggro menzili ve MIZAC degisebilir
      const buff = night && e.def.nightBuff ? e.def.nightBuff : null;
      const mizac = buff?.temperament ?? (buff?.hostile ? 'aggressive' : null) ?? e.temperament;
      const aggroRange = buff?.aggroRange ?? e.def.aggroRange ?? 0;

      /* Can carpani gun ile birlikte gelir ve gider. ORANI koruruz: yarim
       * canla aksama giren canli gece de yarim canla devam eder - yoksa
       * karanlik basar basmaz herkes tam cana donerdi. */
      const hedefMaxHp = Math.round(e.def.hp * (buff?.hp ?? 1));
      if (e.maxHp !== hedefMaxHp) {
        const oran = e.maxHp > 0 ? e.hp / e.maxHp : 1;
        e.maxHp = hedefMaxHp;
        e.hp = Math.max(1, Math.round(hedefMaxHp * oran));
      }

      /* TASMA. Bu kontrol dusunme araliginin DISINDA: yarim saniye daha
       * kovalasa mob bagli oldugu alanin disina tasardi. Bas canavar boyle
       * donerken de dokunulmaz: tasmanin hemen disinda duran okcu onu hic
       * vurulmadan oldururdu. */
      if (e.ai !== 'return' && e.homeDist() > e.leashRange) this._mobGiveUp(e, true);

      if (now >= e.nextThinkAt) {
        e.nextThinkAt = now + 400 + Math.random() * 300;
        this._mobThink(e, mizac, aggroRange, now);
      }

      this._mobMove(e, dtSec, now, buff);
      this._indexChunk(e);
      /* Uyuyan chunk'a yuruyen kovalayan/kacan/donen canavar evine isinlanir:
       * ayrildigi nokta kimse tarafindan gorulmez ve orada islenmeyecek.
       * Ev genelde gorulmez ama iki oyuncu/genis zoomda gorunur olabilir. */
      if (!this.uyanik.has(e.chunkKey) && (e.ai === 'chase' || e.ai === 'flee' || e.ai === 'return')) {
        this._mobEveDon(e);
      }
    }
  }

  /** Olu mob: sayac dolunca EVINDE, cani dolu olarak geri doner. */
  /**
   * TARLALAR. Buyume SAKLANMAZ, hesaplanir - burada sadece sonucu ag
   * durumuna yaziyoruz ki istemci ekini dogru asamada cizsin.
   *
   * Bes saniyede bir yeter: en hizli ekin bile 26 dakikada dort asama
   * geciyor, yani bir asama ~6 dakika. Her tick gezmek bosuna is olurdu.
   */
  _tickFarms(now, uyanikler) {
    if (now < (this._nextFarmTick || 0)) return;
    this._nextFarmTick = now + 5000;

    for (const e of uyanikler) {
      if (!this.entities.has(e.id)) continue;
      if (!(e instanceof PlotObject) || e.def.kind !== 'farm') continue;
      this._ekinTazele(e, now);
    }
  }

  /** Tek tarlanin ag durumunu hesaplanan buyumeye esitler. */
  _ekinTazele(e, now) {
    const d = farmState(this.content, e, now);
    e.farmCrop = d.crop ? d.crop.id : undefined;
    e.farmStage = d.crop ? d.stage : undefined;
    e.farmWet = (e.state?.wetUntil ?? 0) > now;
  }

  _tickDeadMob(e, now) {
    /* LESIN KENDI OMRU. Once respawn'a bagliydi ve bu bir tesadüftu:
     * bir mob'un respawn'ini uzatmak lesini de o kadar yerde yatiriyordu.
     * Artik ganimet corpseSec dolunca cozulur; les govdesi respawn'a kadar
     * yerde kalir ama bos ('l' bayragi duser, hedeflenmez). */
    if (e.corpseLoot.length && e.corpseAt
        && now >= e.corpseAt + (this.content.mobSettings?.corpseSec ?? 60) * 1000) {
      e.corpseLoot = [];
      e.lootOwnerId = null;
    }
    if (now < e.deadUntil) return;
    /* Les cozuldu: uzerinde kalan ganimet de gider. Yagma icin bir sure
     * var ama sonsuz degil - yoksa dunya yagmalanmamis leslerle dolardi. */
    e.corpseLoot = [];
    e.lootOwnerId = null;
    e.firstHitBy = null;
    e.corpseAt = 0;
    e.hp = e.maxHp;
    e.x = e.homeX; e.y = e.homeY;
    e.ai = 'idle';
    e.targetId = null;
    e.fleeFromId = null;
    e.angryUntil = 0;
    e.lastHitBy = null;
    takipSifirla(e);
    this._indexChunk(e);
    // Yeniden dogan mob tekrar KATI olur - ve engeli ANA KONUMUNA tasinir.
    // Bu satir olmazsa engel oldugu yerde asili kalir: _moveEntityToward
    // ancak mob YURUDUGUNDE engeli tazeliyor.
    this.refreshBlocker(e);
  }

  /**
   * Kovalamayi/kacmayi birak, evine don. Varinca cani dolar (bkz. _mobMove).
   * @param ulasamadi hedefine varamadan mi: yol yok ya da tasmasi bitti (bas canavar bu donuste dokunulmazdir)
   */
  _mobGiveUp(e, ulasamadi = false) {
    e.ai = 'return';
    e.ulasamadi = ulasamadi;
    e.targetId = null;
    e.fleeFromId = null;
    e.angryUntil = 0;
    e.lastHitBy = null;
  }

  /** a, b'yi goruyor mu? Duvarin, binanin, sinir kayaliginin arkasi gorulmez (shared/shadow.js gorusAcik; magarada kaya yuzu de). */
  goruyor(a, b) { return gorusAcik(this.map, a.x, a.y, b.x, b.y); }

  /**
   * Menzil icindeki en yakin oyuncu (yoksa null). gorerek: duvarin arkasindakiler sayilmaz. Varis korumasindaki
   * sayilmaz. uyan(p): verilirse yalniz uyan oyuncu sayilir.
   */
  _nearestPlayer(e, radius, gorerek = false, now = Date.now(), uyan = null) {
    if (!(radius > 0)) return null;
    let best = null, bestD = radius;
    for (const p of this.players.values()) {
      if (p.down || korumali(p, now) || (uyan && !uyan(p))) continue;
      const d = dist(e.x, e.y, p.x, p.y);
      if (d < bestD && (!gorerek || this.goruyor(e, p))) { best = p; bestD = d; }
    }
    return best;
  }

  /**
   * SURU (mobs.json -> pack). Kovalamaya BASLAYAN canli, `pack` px icindeki
   * bos turdeslerini kendi hedefine cevirir. Yalniz baslangicta cagrilir:
   * gorerek (_mobThink) ya da vurularak (actions.attackMob). Haber alan haber
   * vermez, yoksa bir ok butun bozkiri ayaga kaldirirdi.
   *
   * Haber alan VURULMUS SAYILMAZ (provoke degil): ganimet hakki yazilmaz.
   * Uyuyan chunk'taki es atlanir: islenmedigi icin kovalar halde asili kalirdi.
   */
  suruUyar(e, now = Date.now()) {
    if (!e.def.pack) return;
    const hedef = this.entities.get(e.targetId);
    if (hedef && korumali(hedef, now)) return;
    for (const es of this.entitiesNear(e.x, e.y, e.def.pack)) {
      if (es === e || !(es instanceof Mob) || es.def.id !== e.def.id) continue;
      if (!es.isAlive() || es.targetId || es.ai === 'return') continue;
      if (!this.uyanik.has(es.chunkKey)) continue;
      es.ai = 'chase';
      es.targetId = e.targetId;
      es.gorduAt = now;                   // haber duvardan gecer; goremeyen es suresi dolunca birakir
      es.nextThinkAt = 0;                 // hedefini hemen kendi de tartsin
    }
  }

  /**
   * KARAR. Mizac neyi hedefleyecegini belirler:
   *   agresif  -> menziline gireni kovalar
   *   notr     -> kimseye bulasmaz, SADECE vurulursa karsilik verir
   *   korkak   -> yaklasani gorunce ters yone kacar
   */
  _mobThink(e, mizac, aggroRange, now) {
    /* Eve donen mob yolda hicbir seye bakmaz. Bakarsa oyuncu onu tasmanin
     * ucunda tutup sonsuza kadar gidip getirir. */
    if (e.ai === 'return') return;

    const kizgin = now < e.angryUntil && e.lastHitBy ? this.entities.get(e.lastHitBy) : null;
    const kizdiran = kizgin && !kizgin.removed && !korumali(kizgin, now) ? kizgin : null;

    if (mizac === 'skittish') {
      /* Histerezis: kacarken urkme mesafesi genisler. Yoksa mob sinirda
       * "kac - sakinles - kac" diye titrer. */
      const menzil = e.ai === 'flee' ? e.fleeRange * MOB_FLEE_SAFE_MULT : e.fleeRange;
      const korkulan = kizdiran || this._nearestPlayer(e, menzil, false, now);
      if (korkulan) { e.ai = 'flee'; e.fleeFromId = korkulan.id; e.targetId = null; return; }
      if (e.ai === 'flee') { this._mobGiveUp(e); return; }     // uzaklasti, yerine donsun
    } else {
      /* Suru canlisi hedefini daha uzaga kadar birakmaz: okla vurulan surunun
       * uzak uyeleri yoksa doner donmez vazgecerdi. */
      const birakma = e.def.pack ? Math.max(aggroRange * 2.2, MOB_PACK_KEEP) : aggroRange * 2.2;
      let hedef = e.targetId ? this.entities.get(e.targetId) : null;
      if (hedef && (hedef.removed || korumali(hedef, now) || dist(e.x, e.y, hedef.x, hedef.y) > birakma)) hedef = null;
      /* IZINI KAYBETTI: hedefini goremeyen kovalayan bir sure daha gider, sonra birakir.
       * Kizginlik da biter (_mobGiveUp), yoksa notr canli hemen yeniden baslardi. */
      if (hedef) {
        if (this.goruyor(e, hedef)) e.gorduAt = now;
        else if (now - e.gorduAt >= MOB_SIGHT_LOST_MS) { this._mobGiveUp(e); return; }
      }
      if (!hedef) {
        if (mizac === 'aggressive') {
          // Isiga gelen (mobs.json -> isigaGelir) yanan isik tasiyani daha uzaktan fark eder
          hedef = this._nearestPlayer(e, aggroRange, true, now)
            ?? this._nearestPlayer(e, e.def.isigaGelir, true, now, (p) => this.lightRadiusOf(p) > 0);
        } else hedef = kizdiran;            // notr: sadece vurana karsilik verir
      }
      if (hedef) {
        const yeni = e.ai !== 'chase' || e.targetId !== hedef.id;
        e.targetId = hedef.id;
        e.ai = 'chase';
        if (yeni) { e.gorduAt = now; this.suruUyar(e, now); }
        return;
      }
      if (e.ai === 'chase') { this._mobGiveUp(e); return; }    // kizginligi gecti
    }

    // Hedef yok -> kendi halinde dolan
    e.targetId = null;
    e.fleeFromId = null;
    if (Math.random() < 0.55) {
      const r = e.def.wanderRadius ?? 48;
      e.wanderTarget = {
        x: e.homeX + (Math.random() * 2 - 1) * r,
        y: e.homeY + (Math.random() * 2 - 1) * r,
      };
      e.ai = 'wander';
    } else {
      e.wanderTarget = null;
      e.ai = 'idle';
    }
  }

  /** Kovalama hizi - YURUYEN oyuncunun altinda kalir. Tavan koddadir, veride degil. */
  _chaseSpeed(e) { return Math.min(e.speed, PLAYER_SPEED * MOB_CHASE_SPEED_MAX); }

  /** Kacis hizi - yuruyenden hizli, KOSANDAN yavas. Yoksa av "isinlaniyor" gibi olur. */
  _fleeSpeed(e) {
    return Math.min(e.def.fleeSpeed ?? e.speed * 1.35, PLAYER_SPEED * MOB_FLEE_SPEED_MAX);
  }

  /** HAREKET. Duruma gore nereye, hangi hizla; varinca ne olur. Kovalama ve donus yolu: izSurme.js. */
  _mobMove(e, dtSec, now, buff) {
    if (e.engelsiz) {
      /* Kayanin icinden gecerken vurulan canavar once bos yere cikar, sonra kovalar: orada kovalamaya
       * baslasa bir daha kipirdayamazdi. Cikana dek karsilik veremez; boyle kabul edildi. */
      if (e.ai === 'return' || engelde(this, e)) {
        if (engelsizYuru(this, e, e.speed * MOB_RETURN_SPEED * dtSec)) this._mobVardi(e);
        return;
      }
      e.engelsiz = false;
    }

    if (e.ai === 'chase') { this._mobKovala(e, dtSec, now, buff); return; }
    if (e.ai === 'return') { this._mobDon(e, dtSec, now); return; }
    e.takip = null;

    let tx = null, ty = null, speed = e.speed;
    if (e.ai === 'flee' && e.fleeFromId) {
      const t = this.entities.get(e.fleeFromId);
      if (t && !t.removed) {
        const dx = e.x - t.x, dy = e.y - t.y;
        const len = Math.hypot(dx, dy) || 1;
        tx = e.x + (dx / len) * 48;
        ty = e.y + (dy / len) * 48;
        speed = this._fleeSpeed(e);
      } else { this._mobGiveUp(e); }
    } else if (e.ai === 'wander' && e.wanderTarget) {
      tx = e.wanderTarget.x; ty = e.wanderTarget.y;
    }

    if (tx !== null && dist(e.x, e.y, tx, ty) > 4) this._moveEntityToward(e, tx, ty, dtSec, speed);
    else e.moving = false;
  }

  /** Kovala: menzile girince dur ve vur; ulasamiyorsan birak. */
  _mobKovala(e, dtSec, now, buff) {
    const t = this.entities.get(e.targetId);
    /* Hedef gitti ya da sicradi (varis korumasi): pesinden gitme, hemen yeniden dusun (_mobThink: baska
     * hedef ya da ev). */
    if (!t || t.removed || korumali(t, now)) { e.moving = false; e.nextThinkAt = 0; return; }

    // Menzilli canli uzaktan durup atar; yakin dovuscu dibine girer
    const menzilde = dist(e.x, e.y, t.x, t.y) <= Math.max(6, e.attackRange() - 6);
    // Menzilde ama arada cit (uzaktan atan icin duvar) var: durup bekleme, cevresinden dolan
    const siperde = menzilde && (e.isRanged() ? !this.goruyor(e, t) : this.collider.siperVar(e.x, e.y, t.x, t.y));

    let acik = true;
    if (!menzilde || siperde) {
      canavarIzYaz(e);
      const nokta = sonrakiNokta(this, e, t, now);
      acik = nokta.acik;
      this._moveEntityToward(e, nokta.x, nokta.y, dtSec, this._chaseSpeed(e));
    } else {
      e.moving = false;
      estenAyril(this, e, t, dtSec);
      if (now >= e.attackReadyAt) this._mobAttack(e, now, buff);
    }
    if (ulasamiyor(e, acik, now)) this._mobGiveUp(e, true);
  }

  /** Evine don: geldigi yoldan, tikanirsa engellere bakmadan. */
  _mobDon(e, dtSec, now) {
    const ev = { x: e.homeX, y: e.homeY };
    if (dist(e.x, e.y, ev.x, ev.y) <= 4) { this._mobVardi(e); return; }
    if (donusTikandi(e, now)) e.engelsiz = true;     // sonraki tick'ten itibaren
    const nokta = sonrakiNokta(this, e, ev, now);
    this._moveEntityToward(e, nokta.x, nokta.y, dtSec, e.speed * MOB_RETURN_SPEED);
  }

  /**
   * Evine vardi: kavga bitti, cani dolar. Tasmanin ucunda yipratmak bir taktik
   * degildir - oyuncu ya dovusur ya birakir.
   */
  _mobVardi(e) {
    e.moving = false;
    e.hp = e.maxHp;
    e.ai = 'idle';
    takipSifirla(e);
  }

  /**
   * GECE YARATIKLARI (data/mobs.json -> nightOnly).
   * Gecenin tehlikesi sadece "moblar guclendi" degil: karanlikta dunyada
   * OLMAYAN turler cikar, safakta dagilirlar.
   */
  /**
   * GECENIN GETIRDIKLERI - yaratiklar ve sadece karanlikta biten bitkiler.
   *
   * Gece bir "gunduzun kisik hali" olmamali: kendi tehlikesi ve kendi
   * odulu olmali ki disari cikmak bir KARAR olsun. Gece yaratigi tehlike,
   * gece bitkisi odul.
   *
   * Gunduz olunca entity SILINIR (tohum noktasi kalir): yarim toplanmis bir
   * gece bitkisi sabaha kalmaz - ertesi gece yenisi biter.
   */
  _syncNightCreatures(night) {
    this._nightCreaturesOut = night;
    for (const rec of this.nightSpawns) {
      if (night && !rec.id) {
        const e = rec.tur === 'node' ? new ResourceNode(rec.def, rec.x, rec.y) : new Mob(rec.def, rec.x, rec.y);
        rec.id = this.addEntity(e).id;
      } else if (!night && rec.id) {
        const e = this.entities.get(rec.id);
        if (e) this.removeEntity(e);
        rec.id = null;
      }
    }
  }

  /**
   * Bir adim yurut. Kovalayan ve donen canavar TAM yonde gider (dar egimli araliktan sapmaz) ve oteki
   * canavarlara takilmaz; gezen ve kacan 8 yonde yurur, herkese takilir (birinin icinde kaldiysa cikana dek takilmaz).
   */
  _moveEntityToward(e, tx, ty, dtSec, speed) {
    const dx = tx - e.x, dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    const input = {
      right: dx / len > 0.25, left: dx / len < -0.25,
      down: dy / len > 0.25, up: dy / len < -0.25,
    };
    const box = govde(e), yan = e.facing;
    if (e.ai === 'chase' || e.ai === 'return') {
      const yol = Math.min(speed * dtSec, len);
      e.moving = true;
      yuzCevir(e, dx, dy);
      kaydir(e, dx / len * yol, dy / len * yol, box, this.collider, e.id, true);
    } else {
      applyInput(e, input, dtSec, speed, box, this.collider, e.id);
      if (e.def.sideOnly) yuzCevir(e, dx, dy, yan);     // applyInput yukari asagi da baktirir
    }
    this.refreshBlocker(e);
  }

  /**
   * ZIRH XP'SI - dayak yiyerek ogrenilir.
   * Ciplaksan hicbir sey ogrenmezsin: XP giydigin sinifin ugrasina gider.
   */
  _grantArmorXp(player, hasar) {
    const ugras = wornArmorSkill(Object.values(player.inventory.equippedDefs()));
    if (!ugras) return;
    const xp = player.skills.grant(ugras, Math.max(1, Math.round(hasar)));
    if (xp) {
      player.session?.send(S2C.XP, xp);
      player.dirtySkills = true;
      // Seviye can havuzunu degistirebilir (en yuksek ugras degistiyse)
      if (xp.levelUp) player.refreshVitals();
    }
  }

  _mobAttack(mob, now, buff) {
    const target = this.entities.get(mob.targetId);
    if (!target || target.type !== ENTITY.PLAYER || target.down || korumali(target, now)) return;
    const d = dist(mob.x, mob.y, target.x, target.y);
    if (d > mob.attackRange() + 4) return;
    // Citin, kapali kapinin, duvarin arkasini isiramaz; diken citin ustunden gecer, duvardan gecmez
    if (mob.isRanged() ? !this.goruyor(mob, target) : this.collider.siperVar(mob.x, mob.y, target.x, target.y)) return;

    const dmg = Math.max(1, Math.round((mob.def.damage || 1) * (buff?.damage ?? 1)));
    // Zirh: ekipman + aktif etkiler (BLOK C)
    let applied = attackDamage(dmg, 1, target.cachedStats.armor);

    /* ZIRH SINIFI PASIFLERI - burada, hasar dusmeden HEMEN once.
     *
     * dodge : darbe TAMAMEN savusturulur (orta zirhin kimligi)
     * kirma : hasar bir oranda azalir    (agir zirhin kimligi)
     * Hafif zirh burada bir sey yapmaz; onun bonusu hiz ve takatte. */
    const kacinma = target.passiveOf('dodge_chance');
    if (kacinma > 0 && Math.random() * 100 < kacinma) {
      applied = 0;
      target.session?.send(S2C.TOAST, { text: 'Savuşturdun!', kind: 'info', x: target.x, y: target.y });
    } else {
      const kirma = target.passiveOf('damage_reduction');
      if (kirma > 0) applied = Math.max(1, Math.round(applied * (1 - kirma / 100)));
    }

    target.hp = Math.max(0, target.hp - applied);
    this.markCombat(target, now);

    /* DAYAK YIYEREK OGRENILIR. XP giydigin zirh sinifinin ugrasina gider;
     * ciplaksan hicbir sey ogrenmezsin.
     *
     * Miktar YENEN hasarla orantili: hafif zirh daha cok yer, yani daha
     * hizli ogretir; agir korur ama yavas ogretir. Denge kendiliginden
     * kuruluyor, ayrica bir katsayi gerekmiyor. */
    if (applied > 0) this._grantArmorXp(target, applied);
    mob.attackReadyAt = now + (mob.def.attackMs || 1200);
    ilerledi(mob, now);                  // vurabilen canavar birakmaz (izSurme.ulasamiyor)

    const dx = target.x - mob.x, dy = target.y - mob.y;
    mob.facing = mob.def.sideOnly || Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');

    if (mob.isRanged()) this.mermiUcur(mob, target, mob.def.projectile);

    target.session.send(S2C.TOAST, { text: `-${applied} can (${mob.def.name})`, kind: 'damage' });

    if (target.hp <= 0) this._playerDown(target);
    else if (applied > 0 && mob.def.isirik) applyEffect(target, this.content, mob.def.isirik.effect, mob.def.isirik.ms);
  }

  /**
   * Menzilli vurusun GORUNEN atisi: canlininki de oyuncununki de (actions.js
   * attackMob) buradan gecer. Hasar atis aninda islenir, merminin varmasi
   * beklenmez: beklenseydi oyuncu ekranda merminin gelisini gorup kacabilirdi
   * ama sunucu zaten vurmus olurdu - sunucu ile ekran arasinda ikinci bir
   * gerceklik dogardi. Mermi bu yuzden SADECE gorseldir.
   * @param tur  PROJECTILE_KINDS'ten biri; yazilmamissa diken
   */
  mermiUcur(atan, hedef, tur) {
    this.broadcastNear(atan.x, atan.y, S2C.SHOT, {
      x: Math.round(atan.x), y: Math.round(atan.y - 8),
      tx: Math.round(hedef.x), ty: Math.round(hedef.y - 10),
      ms: Math.max(60, Math.round((dist(atan.x, atan.y, hedef.x, hedef.y) / PROJECTILE_SPEED) * 1000)),
      k: tur || 'thorn',
    });
  }

  _playerDown(p) {
    // Olum yok - "bayilma": en yakin durakta uyanirsin, biraz aclik kaybi. Sert ama tatli.
    if (p.down) return;                  // bu tick'te zaten bayildi
    p.hp = Math.round(p.maxHp * 0.4);
    p.hunger = Math.max(0, p.hunger - 15);
    /* Bayilmak "biraz bekle"ye donmesin: iyilesme bir sure tamamen kapali. */
    p.regenBlockedUntil = Date.now() + (this.content.regen?.afterFaintMs ?? 0);
    this.cancelAction(p, 'down');
    // BLOK D/F - bayilmanin bedeli: cuzdandan bir miktar + aletin yipranmasi.
    // Esya DUSMEZ; oran data/economy.json icinde.
    const { metin } = faintPenalty(this.content, p);

    const yer = uyanmaYeri(this, p.x, p.y);
    const yazilar = [{ text: `Bayıldın. Kendine geldiğin yer: ${yer.ad}.`, kind: 'down' }];
    if (metin) yazilar.push({ text: metin, kind: 'warn' });
    this.world?.yolculukIptal(p);        // tam o anda gectigi kapinin yerine
    gotur(this, p, yer, 'down', yazilar);
    p.down = yer.scene !== this;         // sahne degisiyorsa tick sonuna kadar (World._drainTravel)
  }

  /* --- Yere dusen esya ----------------------------------------------- */

  _tickDrops(now, uyanikler) {
    for (const e of uyanikler) {
      if (!this.entities.has(e.id)) continue;
      if (e.type === ENTITY.DROP && now >= e.expiresAt) this.removeEntity(e);
    }
    /* Uyuyan chunk'ta suresi dolan esya da bir gun silinmeli, yoksa sonsuza
     * dek birikir. Saniyede bir butun sahneyi gezmek bunun icin yeter. */
    if (now >= this._esyaTaramasi) {
      this._esyaTaramasi = now + 1000;
      for (const e of [...this.entities.values()]) {
        if (e.type === ENTITY.DROP && now >= e.expiresAt) this.removeEntity(e);
      }
    }
  }

  /**
   * @param pickupDelayMs oyuncunun kendi biraktigi esyayi hemen geri
   *        toplamamasi icin bekleme (varsayilan 0 = aninda toplanabilir)
   */
  spawnDrop(itemId, qty, x, y, ownerCharId = null, pickupDelayMs = 0) {
    const spot = findFreeSpot(x, y, { w: 6, h: 4 }, this.collider, 48);
    const drop = new Drop(itemId, qty, spot.x, spot.y, ownerCharId);
    drop.pickupAfter = Date.now() + pickupDelayMs;
    return this.addEntity(drop);
  }

  /* ======================================================================
   * SNAPSHOT (DELTA + AoI)
   * ====================================================================== */

  buildAndSendSnapshots(tick, now = Date.now()) {
    /* IZLEYENI OLMAYAN SAHNE PAKET KURMAZ. On bes sahne var ve cogu bos;
     * her biri saniyede 10 kere butun entity'lerini gezip fark hesapliyordu.
     * Kimse gormuyorsa o farkin alicisi da yok. */
    if (!this.players.size) return;

    /* 1) Gorulen chunk'lardaki entity'ler icin guncel ag durumu ve fark.
     *
     * Kume tick'ten KOPYALANMAZ, simdiki konumlardan kurulur: gecitle gelen
     * oyuncu tick'ten sonra sahneye indi (world._step: tick, gecit, snapshot),
     * yani onun chunk'lari tick'in uyanik kumesinde olmayabilir. Ilk paketi
     * (tam add) eksiksiz olmali, bu yuzden uyumus chunk'taki entity'lerin
     * kacirilan zamani (ekin, kaynak dogusu, olu canavar) once yakalanir.
     * Yakalama fark/cur hesabindan ONCE ve kopyalar uzerinde: olu canavar
     * evine donunce chunk'i degisir, hesaplanmadan kalmamali. Her entity tek
     * chunk kumesinde oldugundan ve gorulen kume anahtar kumesi oldugundan
     * asagida ayni entity iki kez gelmez. */
    const gorulen = this._uyanikChunklar();
    for (const key of gorulen) {
      if (this.uyanik.has(key)) continue;
      const set = this.chunks.get(key);
      if (set) for (const e of [...set]) this._uyanisYakala(e, now);
    }
    const cur = new Map();
    const delta = new Map();
    for (const key of gorulen) {
      const set = this.chunks.get(key);
      if (!set) continue;
      for (const e of set) {
        const s = e.netState();
        cur.set(e.id, s);
        const last = e._last;
        if (!last) { delta.set(e.id, null); continue; }
        let d = null;
        for (const k of Object.keys(s)) {
          const a = s[k], b = last[k];
          const same = Array.isArray(a) && Array.isArray(b)
            ? a.length === b.length && a.every((v, i) => v === b[i])
            : a === b;
          if (!same) { (d ||= { id: e.id }); d[k] = a; }
        }
        delta.set(e.id, d);
      }
    }
    this.snapshotIslenen = cur.size;

    // 2) Her oyuncuya kendi ilgi alanina gore paket
    for (const p of this.players.values()) {
      const visibleKeys = this.visibleChunkKeys(p.x, p.y);
      const visible = new Set();
      const add = [], upd = [];

      for (const key of visibleKeys) {
        const set = this.chunks.get(key);
        if (!set) continue;
        for (const e of set) {
          visible.add(e.id);
          if (!p.known.has(e.id)) add.push(cur.get(e.id));
          else { const d = delta.get(e.id); if (d) upd.push(d); }
        }
      }

      const del = [];
      for (const id of p.known) if (!visible.has(id)) del.push(id);

      p.known = visible;

      if (add.length || upd.length || del.length) {
        p.session.send(S2C.SNAPSHOT, { tick, add, upd, del });
      }

      /* KENDI DURUMU - sadece DEGISINCE.
       *
       * Once her snapshot'ta gidiyordu: dururken hicbir alani degismeyen
       * bir paket saniyede 10 kere yollaniyordu. Uzlastirma icin gereken
       * sey "her tick bir paket" degil, "degisince haber". Degismediginde
       * istemcinin duzeltecegi bir sey de yok.
       *
       * Karsilastirma metin uzerinden: alanlari tek tek gezmek yerine tek
       * bir string kiyaslamak hem kisa hem de yeni alan eklenince
       * kendiliginden dogru calisir. */
      const kendi = JSON.stringify(p.selfState());
      if (kendi !== p._lastSelf) {
        p._lastSelf = kendi;
        p.session.sendRaw(msg(S2C.SELF, JSON.parse(kendi)));
      }

      // Envanter/ugras degistiyse UST SINIRLAR da degismis olabilir (zirh
      // kusandin, savunma seviyen atladi). Tek cikis noktasi burasi olsun ki
      // her eylemde tek tek hatirlamak gerekmesin.
      if (p.dirtyInventory) {
        p.session.send(S2C.INVENTORY, p.inventory.toNet());
        p.dirtyInventory = false;
        p.dirtyInventoryView = false;
        p.refreshVitals();
      } else if (p.dirtyInventoryView) {
        /* SADECE GORUNUM: bir sayac ilerledi, ust sinirlari degistiren bir
         * sey olmadi. Burada refreshVitals cagirmak saniyede bir, icinde
         * hicbir sey degismemis bir STATS paketi dogururdu. */
        p.session.send(S2C.INVENTORY, p.inventory.toNet());
        p.dirtyInventoryView = false;
      }
      if (p.dirtySkills) {
        p.session.send(S2C.SKILLS, { lines: p.skills.toNet() });
        p.dirtySkills = false;
        p.refreshVitals();
      }
      if (p.dirtyStats) { p.session.send(S2C.STATS, p.statsNet()); p.dirtyStats = false; }
    }

    /* 3) Bir sonraki fark icin son durumu sakla - yalniz cur'dakiler.
     * Dogru, cunku bir oyuncunun bildigi entity gecen pakette onun alanindaydi
     * yani _last'i tazeydi; alana yeni giren her zaman tam add olarak gider,
     * eski _last'e bakilmaz. */
    for (const [id, s] of cur) {
      const e = this.entities.get(id);
      if (e) e._last = s;
    }
  }

  /** WELCOME icin sahne bilgisi. */
  /**
   * Sahnenin su anki isik seviyesi (0..1).
   *
   * IC MEKANLAR GUN DONGUSUNU IZLEMEZ. data/scenes.json icinde "indoorLight"
   * verilmisse o sabit deger kullanilir. Yoksa dukkanin ici gece zifiri
   * karanlik olurdu: disarisi karariyor diye tezgahtari goremezdin.
   * BLOK B'nin "her sahne ayri isiklandirma" gerekcesi tam olarak bu.
   *
   * Gun SAATI yine de akar (netInfo'daki timeOfDay) - iceride ne kadar
   * kaldigini bilirsin, sadece parlaklik sabittir.
   */
  /**
   * O ANKI hava - gecis ortasindaysak eskisiyle yenisinin karisimi.
   *
   * ONBELLEK YOK, bilerek. Once "ayni ms icinde bir kere hesapla" diye
   * sakliyordum ama anahtar sadece ZAMANDI: ayni milisaniyede hava
   * degisirse bayat karisim donuyordu. Hesap zaten birkac carpma; dogru
   * olmasi hizli olmasindan onemli.
   */
  weatherMix(now = Date.now()) {
    const t = weatherProgress(now, this.weatherAt, this.content.weatherTransitionMs);
    if (t >= 1) return this.content.weatherType(this.weather) || {};
    return blendWeather(this.content.weatherType(this.weatherPrev),
                        this.content.weatherType(this.weather), t);
  }

  currentLight() {
    if (this.indoor) return this.def.indoorLight;
    // Hava gorusu de kisar: yagmurda hava kararir, firtinada iyice (BLOK H)
    const hava = this.weatherMix()?.lightMult ?? 1;
    return ambientLight(this.timeOfDay, this.phases) * hava;
  }

  netInfo() {
    return {
      id: this.id,
      name: this.def.name,
      map: this.def.map,
      pixelWidth: this.map.pixelWidth,
      pixelHeight: this.map.pixelHeight,
      timeOfDay: Math.round(this.timeOfDay * 10000) / 10000,
      light: Math.round(this.currentLight() * 100) / 100,
      phase: this.phaseId(),
      /**
       * Saati istemci kendi yurutebilsin diye: gunun uzunlugu ve baslangic
       * saati. Sunucu 5 saniyede bir hizalar, arasini istemci doldurur -
       * HUD dakika dakika ilerler ama ag trafigi artmaz.
       */
      dayLengthMin: this.dayLengthMin,
      clockOffset: this.content.clockOffset,
      weather: this.weather,
      /* Gecis ortasinda giren oyuncu da ayni yerde baslasin diye: eski hava
       * ve degisim ani. Yoksa o kisi icin yagmur pat diye tam siddette acilir. */
      weatherPrev: this.weatherPrev,
      weatherAt: this.weatherAt,
      indoor: this.indoor,
      // Sabit karartma rengi (karanlik ic mekan); yazmayan sahnede gunun rengi
      ...(this.def.tint ? { tint: this.def.tint } : {}),
      // Istemci sis hucresinin boyunu buradan bilir; yazmayan sahnede alan yok
      ...(this.def.sis ? { sis: sisOlcusu(this.def) } : {}),
    };
  }
}
