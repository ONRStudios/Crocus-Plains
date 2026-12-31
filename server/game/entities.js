/**
 * server/game/entities.js
 * ---------------------------------------------------------------------------
 * SUNUCU TARAFI ENTITY'LERI.
 *
 * Her entity'nin netState()'i ISTEMCIYE GIDECEK ALANLARI dondurur. Snapshot
 * gonderiminde bu nesne bir oncekiyle karsilastirilip SADECE DEGISENLER
 * yollanir (delta guncelleme) - sunucu bogulmasin diye.
 *
 * Alan adlari kisa: id, t(type), x, y, f(facing), m(moving), s(state)
 * ---------------------------------------------------------------------------
 */
import {
  DIR_INDEX, ENTITY, BASE_MAX_HP, BASE_MAX_STAMINA, BASE_MAX_HUNGER,
  MOB_LEASH_RANGE, MOB_ANGER_MS, MOB_FLEE_RANGE, MOB_ATTACK_RANGE, MOB_RANGED_RANGE,
} from '../../shared/constants.js';
import { resolveLayers } from '../../shared/paperdoll.js';
import { derivedStats } from '../../shared/stats.js';
import { wornArmorSkill, ARMOR_SKILL } from '../../shared/armor.js';
import { passiveTotal } from '../../shared/passives.js';

/** Zirh ugraslari - pasif sayilirken 'o sinifi giyiyor mu' diye bakilir. */
const ARMOR_SKILLS = new Set(Object.values(ARMOR_SKILL));

let _nextId = 1;
export function newEntityId() { return _nextId++; }

/**
 * Ag icin konum yuvarlamasi.
 *
 * TAM SAYI: istemci uzak entity'leri zaten interpolasyonla ciziyor, yani
 * 0.1 px'in gorsel karsiligi yok. Ondalik hem her sayiyi iki basamak
 * uzatiyor hem de goze gorunmeyen kipirdanmalar icin delta uretiyordu.
 *
 * Oyuncunun KENDI konumu icin rSelf var - orada kesinlik onemli, cunku
 * tahmin uzlastirmasi o sayiya bakiyor. Tam sayiya yuvarlansaydi istemci
 * her pakette yarim pikselllik bir "hata" gorup surekli duzeltirdi.
 */
const r1 = (v) => Math.round(v);

/** Oyuncunun KENDI konumu - uzlastirma icin ondalik korunur. */
const rSelf = (v) => Math.round(v * 10) / 10;

export class Entity {
  constructor(type, x, y) {
    this.id = newEntityId();
    this.type = type;
    this.x = x;
    this.y = y;
    this.chunkKey = null;
    this.removed = false;
  }
  netState() { return { id: this.id, t: this.type, x: r1(this.x), y: r1(this.y) }; }
}

/* ==========================================================================
 * KAYNAK NODE (agac, tas, cali, ot...)
 * ========================================================================== */
export class ResourceNode extends Entity {
  constructor(def, x, y) {
    super(ENTITY.NODE, x, y);
    this.def = def;
    this.uses = def.uses ?? 1;
    this.state = 'full';                 // 'full' | 'empty'
    this.respawnAt = 0;
    this.gatheredBy = null;              // ayni anda tek kisi toplasin
  }

  consume() {
    this.uses -= 1;
    if (this.uses <= 0) {
      this.state = 'empty';
      this.respawnAt = Date.now() + (this.def.respawnMs ?? 60000);
      return true;                       // tukendi
    }
    return false;
  }

  tryRespawn(now) {
    if (this.state === 'empty' && now >= this.respawnAt) {
      this.state = 'full';
      this.uses = this.def.uses ?? 1;
      this.respawnAt = 0;
      return true;
    }
    return false;
  }

  netState() {
    return { ...super.netState(), k: this.def.id, s: this.state };
  }
}

/* ==========================================================================
 * CANLI (MOB)
 * ========================================================================== */
export class Mob extends Entity {
  constructor(def, x, y) {
    super(ENTITY.MOB, x, y);
    this.def = def;
    this.homeX = x;
    this.homeY = y;
    this.maxHp = def.hp;
    this.hp = def.hp;
    // sideOnly (karga): on ve arka gorunusu yok, hep yana bakar (bkz. scene._moveEntityToward)
    this.facing = def.sideOnly ? 'right' : 'down';
    this.moving = false;
    this.speed = def.speed ?? 30;
    this.ai = 'idle';                    // idle | wander | chase | flee | return | dead
    this.nextThinkAt = 0;
    this.wanderTarget = null;
    this.targetId = null;
    this.attackReadyAt = 0;
    this.deadUntil = 0;
    /**
     * LESIN ICINDEKILER. Ganimet artik yere savrulmuyor: canli olunce
     * uzerinde kaliyor, oyuncu E ile lesi acip istedigini aliyor.
     *
     * Neden: yere dusen esya bir SURE sonra kayboluyordu ve cantasi dolu
     * oyuncu ganimetini kaybediyordu. Leste beklerse oyuncu once cantasini
     * bosaltip donebilir.
     *
     * lootOwnerId: oldureni. Yagma kurallari icin - baskasinin avini
     * hemen supurmek serbest olmamali.
     */
    this.corpseLoot = [];
    this.lootOwnerId = null;
    /**
     * ILK VURAN. Ganimet hakki bunundur - oldurucu darbeyi kim indirdiginin
     * degil.
     *
     * Yoksa "kill steal" serbest olur: birinin yipratip cani bitirdigi
     * canliya son anda vurup ganimeti almak, dogru oynayani cezalandirir.
     * Ilk vuran riski ustlenen taraftir.
     *
     * Mob canina donunce (yeniden dogunca) sifirlanir.
     */
    this.firstHitBy = null;
    /** Lesin olustugu an - ganimet koruma penceresi buradan sayilir. */
    this.corpseAt = 0;
    this.lastHitBy = null;

    /* --- BLOK F: mizac, tasma (leash), kacis ---------------------------- */
    /** "hostile" eski alandi; tanimda mizac yoksa ondan cevrilir. */
    this.temperament = def.temperament || (def.hostile ? 'aggressive' : 'neutral');
    this.leashRange = def.leashRange ?? MOB_LEASH_RANGE;
    this.fleeRange = def.fleeRange ?? MOB_FLEE_RANGE;
    /** Vurulan notr canlinin kizginligi - suresi dolunca isine doner. */
    this.angryUntil = 0;
    this.gorduAt = 0;                    // kovaladigi oyuncuyu en son ne zaman gordu
    this.fleeFromId = null;

    /* --- Iz surme ve eve donus (izSurme.js) ------------------------------ */
    this.iz = [{ x, y, no: 0 }];         // kovalarken gectigi yerler; ilki evi
    this.takip = null;                   // suren kovalamanin ya da donusun hesabi
    this.engelsiz = false;               // donusu tikandi: evine engellere bakmadan yurur
    this.ulasamadi = false;              // hedefine varamadan donuyor: yol yok ya da tasmasi bitti
  }

  isAlive() { return this.hp > 0; }

  /** Bas canavar (mobs.json `bas`) hedefine varamadan donerken hasar almaz; yoksa karsi kiyidan, tasmanin disindan bedava avlanirdi. */
  get dokunulmaz() { return this.def.bas === true && this.ai === 'return' && this.ulasamadi; }

  /** Evinden (spawn noktasindan) uzakligi - leash bunun uzerinden isler. */
  homeDist() { return Math.hypot(this.x - this.homeX, this.y - this.homeY); }

  /** Bu canli menzilli mi? */
  isRanged() { return this.def.attackType === 'ranged'; }

  /** Vurus menzili (px). Menzilli canlida cok daha uzun. */
  attackRange() {
    return this.def.attackRange ?? (this.isRanged() ? MOB_RANGED_RANGE : MOB_ATTACK_RANGE);
  }

  /**
   * VURULDU. Tepki MIZACA gore degisir - saldiri kodunun bunu bilmesi
   * gerekmez, yoksa her yeni huy icin actions.js'i de degistirmek gerekirdi.
   *
   * @returns {boolean} YENI bir kovalama basladi mi (zaten bu saldirani
   *   kovaliyorsa ya da kaciyorsa false) - surusunu cagiracak olan buna bakar.
   */
  provoke(attackerId, now) {
    // Ilk vuran YALNIZ BIR KERE yazilir - ganimet hakki onundur
    if (this.firstHitBy === null) this.firstHitBy = attackerId;
    this.lastHitBy = attackerId;
    this.angryUntil = now + MOB_ANGER_MS;
    this.gorduAt = now;                  // izini kaybetme suresi bastan sayilir (scene._mobThink)
    this.nextThinkAt = 0;                 // hemen yeniden dusun
    if (this.temperament === 'skittish') {
      this.ai = 'flee';
      this.fleeFromId = attackerId;
      this.targetId = null;
      return false;
    }
    const yeni = this.ai !== 'chase' || this.targetId !== attackerId;
    this.ai = 'chase';
    this.targetId = attackerId;
    return yeni;
  }

  netState() {
    return {
      ...super.netState(),
      k: this.def.id,
      f: DIR_INDEX[this.facing] ?? 0,
      m: this.moving ? 1 : 0,
      hp: Math.max(0, Math.round(this.hp)),
      mhp: this.maxHp,
      s: this.hp > 0 ? 'alive' : 'dead',
      // Leste alinacak bir sey var mi - istemci "E: Yagmala" ipucunu buna gore yazar
      l: this.corpseLoot.length ? 1 : 0,
    };
  }
}

/* ==========================================================================
 * NPC  (karakterle ayni paperdoll sistemini kullanir)
 * ========================================================================== */
export class Npc extends Entity {
  constructor(def, x, y) {
    super(ENTITY.NPC, x, y);
    this.def = def;
    this.facing = def.facing || 'down';
    this.layers = def.layers || ['base_light'];
  }
  netState() {
    return {
      ...super.netState(),
      k: this.def.id,
      n: this.def.name,
      f: DIR_INDEX[this.facing] ?? 0,
      ly: this.layers,
    };
  }
}

/* ==========================================================================
 * CRAFT ISTASYONU
 * ========================================================================== */
export class Station extends Entity {
  constructor(def, x, y, props = {}) {
    super(ENTITY.STATION, x, y);
    this.def = def;
    /**
     * Haritadaki spawn objesinden gelen ozellikler.
     * Ulasim istasyonlari icin ONEMLI: ayni tanimdan (station_coach) uretilen
     * her istasyonun KENDI adi olur - "Kasaba Meydani", "Bati Kapisi"...
     * Bu ad duragin menude gorunen adidir.
     */
    this.props = props;
    this.label = props.label || def.name;
  }
  netState() {
    const s = { ...super.netState(), k: this.def.id };
    /* Duraklarin KENDI adi var ("Bati Kapisi"). Harita panelinde uc tane
     * "At Arabasi Istasyonu" yazmasi ise yaramaz; hangisi oldugu yazmali.
     * Tanimdakiyle ayniysa yollamiyoruz - bosuna bant genisligi. */
    if (this.label && this.label !== this.def.name) s.n = this.label;
    return s;
  }
}


/* ==========================================================================
 * ARAZI YAPISI  (BLOK E2 - cit, kapi, sandik, tezgah, dekor)
 *
 * Oyuncunun kendi arazisine kurdugu sey. Haritanin degil OYUNCUNUN esyasi;
 * plot_objects tablosunda durur, sunucu acilinca geri dogar.
 * ========================================================================== */
export class PlotObject extends Entity {
  constructor(def, x, y, { rowId, plotId, plotKey, ownerId, ownerName, state, damaged = false }) {
    super(ENTITY.BUILD, x, y);
    this.def = def;
    this.rowId = rowId;              // plot_objects.id - kalicilik anahtari
    this.plotId = plotId;
    this.plotKey = plotKey;
    this.ownerId = ownerId;          // characters.id
    this.ownerName = ownerName || null;
    /**
     * Duruma gore degisen icerik:
     *   kapi   -> { open: bool }
     *   sandik -> { items: [{item, qty, durability, meta}] }
     * Sandigin ICERIGI netState'e GIRMEZ: hem gereksiz bant genisligi hem de
     * "uzaktan sandiga bakma" olurdu. Icerik sadece sandigi acana gider.
     */
    this.state = state || {};

    /**
     * YIKIK MI? (arazi aidati odenmedi)
     * Uc sonucu var: yikik cizimle gorunur, ISIK VERMEZ (shared/light.js
     * yapiIsigi) ve KAPI KILIT TUTMAZ. Sonuncusu yeni bir kural degil - E2
     * zaten "kilit acikssa yagmalanabilir" diyor; yikinti sadece kilidin
     * calismayi birakmasi demek.
     */
    this.damaged = !!damaged;
  }

  /** Kapi acik mi? Kapi olmayan her sey "acik" sayilir (gecis kurali yok). */
  get open() {
    if (this.def.kind !== 'gate') return true;
    if (this.damaged) return true;          // yikik kapi kilit tutmaz
    return this.state.open === true;
  }

  /** Sandiktaki dolu yigin sayisi. */
  itemCount() { return (this.state.items || []).filter(Boolean).length; }

  netState() {
    return {
      ...super.netState(),
      k: this.def.id,
      o: this.ownerId,
      n: this.ownerName || '',
      // Kapinin kilidi hem cizimi hem CARPISMAYI belirler (shared/collision.js)
      s: this.def.kind === 'gate' ? (this.open ? 'open' : 'locked') : 'set',
      // Yikik hali AYRI cizilir (data/buildables.json -> spriteRuined)
      d: this.damaged ? 1 : 0,
      /* TARLA: ekin ve asamasi. Yalnizca tarlada dolu - baska yapilarda
       * undefined kalir ve delta'ya girmez.
       *
       * Asama SUNUCUDA hesaplanip yollanir, istemci zamandan turetmez:
       * ekilme ani ve sulama sayisi istemcide olsaydi oyuncu kendi
       * saatini oynatarak ekini olgun gosterebilirdi. Cizim yanlis olurdu,
       * toplama yine reddedilirdi - ama oyuncuyu bosuna kosturmak da bir
       * hata. Tek dogru burada. */
      c: this.farmCrop ?? undefined,
      g: this.farmStage ?? undefined,
      w: this.farmWet ? 1 : undefined,
    };
  }
}


/* ==========================================================================
 * PAZAR STANDI  (BLOK E3)
 *
 * Dunyada HAZIR ve BOS durur; oyuncu kiralar, tezgahina mal koyar.
 * Standin yeri haritadan, kiracisi veritabanindan gelir.
 * ========================================================================== */
export class MarketStall extends Entity {
  constructor(def, x, y, { rowId, key, facing, ownerId, ownerName, expiresAt }) {
    super(ENTITY.STALL, x, y);
    this.def = def;
    this.rowId = rowId;                 // market_stalls.id
    this.key = key;                     // Tiled objesinin adi - kiracilik buna bagli
    this.facing = facing || 'down';
    this.ownerId = ownerId ?? null;
    this.ownerName = ownerName ?? null;
    this.expiresAt = expiresAt ?? null;
    /**
     * Kiraci SU AN tezgahin basinda mi? (her tick tazelenir)
     * BLOK E: "Satis icin standin BASINDA DURMAK zorunludur." Bu bayrak hem
     * satisin acik olup olmadigini hem de mallarin CALINABILIR olup
     * olmadigini belirler - ikisi ayni gercegin iki yuzu.
     */
    this.tenantPresent = false;
    /** Tezgahtaki farkli mal sayisi (bellekte; ayrinti sadece standi acana gider). */
    this.listingCount = 0;
  }

  /** free = bos ve kiralik | open = satici basinda | away = mal var, satici yok */
  status() {
    if (!this.ownerId) return 'free';
    return this.tenantPresent ? 'open' : 'away';
  }

  netState() {
    return {
      ...super.netState(),
      k: this.def.id,
      f: DIR_INDEX[this.facing] ?? 0,
      o: this.ownerId,
      n: this.ownerName || '',
      s: this.status(),
      c: this.listingCount,
    };
  }
}


/* ==========================================================================
 * KIRALIK BINA TABELASI  (BLOK E4)
 *
 * Binanin kapisinin yanindaki tabela. Kiralama buradan yapilir; KAPI herkese
 * acik kalir, cunku kiralik bina bir DUKKANDIR - musteri girecek.
 * ========================================================================== */
export class RentalSign extends Entity {
  constructor(def, x, y, { rowId, key, label, tier, indoorScene, plotKey, ownerId, ownerName, paidUntil, derelictSince = null }) {
    super(ENTITY.RENTAL, x, y);
    this.def = def;
    this.rowId = rowId;              // buildings.id
    this.key = key;                  // Tiled objesinin adi - kiracilik buna bagli
    this.label = label || key;
    this.tier = tier || 'cevre';     // fiyat kademesi (data/buildings.json)
    this.indoorScene = indoorScene;
    /** Ic mekandaki parselin adi - kiracilik degisince sahibi de degisir. */
    this.plotKey = plotKey;
    this.ownerId = ownerId ?? null;
    this.ownerName = ownerName ?? null;
    this.paidUntil = paidUntil ?? null;
    /** Kira gecikti mi? Yikinti penceresi bu andan itibaren sayilir. */
    this.derelictSince = derelictSince ?? null;
  }

  netState() {
    return {
      ...super.netState(),
      k: this.def.id,
      n: this.ownerId ? (this.ownerName || '') : this.label,
      o: this.ownerId,
      tr: this.tier,
      s: this.ownerId ? (this.derelictSince ? 'derelict' : 'rented') : 'free',
    };
  }
}

/**
 * Bir entity hangi uretim istasyonu sayilir? (yoksa null)
 *
 * Iki kaynak var: haritadaki Station'lar ve oyuncunun arazisine kurdugu
 * PlotObject'ler. Uretim kodu ikisini de ayni sekilde gormeli - yoksa
 * "arazimdeki tezgah calismiyor" olur.
 */
export function stationKeyOf(e) {
  if (e instanceof Station) return e.def.station || null;
  if (e instanceof PlotObject && e.def.kind === 'station') return e.def.stationKey || null;
  return null;
}

/* ==========================================================================
 * YERE DUSEN ESYA
 * ========================================================================== */
export class Drop extends Entity {
  constructor(itemId, qty, x, y, ownerCharId = null, ttlMs = 120000) {
    super(ENTITY.DROP, x, y);
    this.item = itemId;
    this.qty = qty;
    this.ownerCharId = ownerCharId;     // ilk 30 sn sadece sahibi alabilir
    this.protectedUntil = Date.now() + 30000;
    /**
     * Otomatik toplamaya karsi kisa bekleme. Oyuncu bir esyayi yere
     * biraktiginda ayaginin dibine duser; bu olmadan aninda geri toplanir.
     */
    this.pickupAfter = 0;
    this.expiresAt = Date.now() + ttlMs;
  }
  netState() { return { ...super.netState(), it: this.item, q: this.qty }; }
}

/* ==========================================================================
 * OYUNCU
 * ========================================================================== */
export class Player extends Entity {
  constructor({ session, character, inventory, skills, appearance }) {
    super(ENTITY.PLAYER, character.x, character.y);
    this.session = session;
    this.characterId = character.id;
    this.playerId = character.player_id;
    this.name = character.name;
    this.appearance = appearance;
    this.inventory = inventory;
    this.skills = skills;

    this.facing = character.facing || 'down';
    this.moving = false;
    this.running = false;

    this.maxHp = BASE_MAX_HP;
    this.hp = character.hp ?? BASE_MAX_HP;
    this.maxStamina = BASE_MAX_STAMINA;
    this.stamina = character.stamina ?? BASE_MAX_STAMINA;
    this.maxHunger = BASE_MAX_HUNGER;
    this.hunger = character.hunger ?? BASE_MAX_HUNGER;
    this.coins = character.coins ?? 0;

    /**
     * ETKILER (BLOK C - ihtiyac sistemi, bkz. game/effects.js)
     *   timedEffects : yemek/iksir/icki - suresi dolunca gider
     *   effects      : yukaridakiler + aclik cezasi, tam tanimlariyla.
     *                  Statlari shared/stats.js bu listeden hesaplar.
     */
    this.timedEffects = [];
    this.effects = [];
    /**
     * BLOK F: gece disarida, isiksiz kaldin mi? Karari SAHNE verir
     * (scene._refreshDarkness); etki sistemi buradan okur.
     */
    this.inDark = false;
    this.darkCheckAt = 0;
    /** BLOK H: bulundugu sahnenin havasinin verdigi etki (yoksa null). */
    this.weatherEffect = null;

    /**
     * KESIF SISI (harita paneli).
     *   explored     : SU ANKI sahnede acilmis hucreler (Set<number>)
     *   exploredScene: o kumenin hangi sahneye ait oldugu - sahne degisince
     *                  eskisi kaydedilip yenisi yuklenir
     *   exploredDirty: kayda ihtiyaci var mi (her tick yazmayalim)
     * Kume BIR SAHNE icin tutulur; oyuncu ayni anda tek yerde olabilir.
     */
    this.explored = new Set();
    this.exploredScene = null;
    this.exploredDirty = false;
    this.fogCheckAt = 0;

    /**
     * CAN YENILENMESI: bu ana kadar iyilesme kapali.
     * Hasar ALINCA da VERINCE de ileri atilir (bkz. markCombat) - kacarken
     * iyilesmek dovusu anlamsiz kilardi. Bayilinca daha uzun sure kapanir.
     */
    this.regenBlockedUntil = 0;
    /** Karakter penceresi icin: stat blogu degisti mi? */
    this.dirtyStats = true;

    /** Devam eden is: { kind:'gather'|'craft', targetId, recipeId, startedAt, endsAt, repeat } */
    this.action = null;

    /** Ag: islenmis son input sirasi (reconciliation icin istemciye geri gider). */
    this.lastSeq = 0;
    this.inputQueue = [];

    /** AoI: bu oyuncunun bildigi entity id'leri. */
    this.known = new Set();
    this.knownChunks = new Set();

    /**
     * GECIT durumu (bkz. portals.js)
     * standingPortalId : su an uzerinde durdugu yuruyus gecidi - buradan
     *   CIKMADAN tekrar tetiklenmez, yoksa iki sahne arasinda savrulursun.
     * portalCooldownUntil : ard arda gecis spam'ini engeller.
     */
    this.standingPortalId = null;
    this.down = false;                    // bayildi, baska sahnede uyanacak (tick sonuna kadar; uyanma.js)
    this.portalCooldownUntil = 0;
    /** Gecisten sonra kisa sure girdi kabul edilmez (yolda kalan tuslar). */
    this.inputBlockedUntil = 0;
    /** Varis korumasi: bu ana kadar canavarlar gormez ve vurmaz (varis.js). */
    this.korumaUntil = 0;
    /** Gectigi yerler; kovalayan canavar bakar, her sicramada silinir (izSurme.js). */
    this.iz = [];

    this.attackReadyAt = 0;
    this.dirtyInventory = true;
    this.dirtySkills = true;
    /**
     * SADECE GORUNUM degisti: envanterin ekranda gorunen hali guncel degil,
     * ama ust sinirlari (can, takat, tasima) etkileyecek bir sey olmadi.
     * Mesalenin yanma sayaci boyle ilerler - saniyede bir tazelenmesi lazim
     * ama her saniye stat hesabi yaptirmasi gereksiz.
     */
    this.dirtyInventoryView = false;
    this.playtimeMs = character.playtime_ms ?? 0;
    this.joinedAt = Date.now();

    // Ust sinirlar ekipman + ugras seviyesinden gelir; kayittan gelen can/takat
    // yeni sinirlarin ustunde kalmasin diye ilk hesap burada yapilir.
    this.refreshVitals();
  }

  layers() { return resolveLayers(this.appearance, this.inventory.equippedDefs()); }

  /**
   * ELDE TUTULAN ISIK (BLOK H).
   * Kusanilan esyalarin en genis isik yaricapi. 0 ise oyuncu isik tasimiyor.
   *
   * Bu deger netState'e girer, yani HERKES gorur: "oyuncu isiklari paylasilir"
   * kurali burada baslar. Baskasinin mesalesi hem cizimde karanligi deler
   * hem de karanlik cezasini kaldirir (bkz. scene._refreshDarkness).
   */
  lightRadius() { return this.lightSource()?.radius ?? 0; }

  /**
   * Kusandigi esyalar icinde EN GENIS isigi veren kaynagin tanimi.
   *
   * Yaricapin kendisi degil TANIMI donuyor: havanin isigi kisip kismayacagi
   * kaynagin weatherProof bayragina bagli (shared/light.js). Yagmurda mesale
   * boger ama fenerin cami vardir - o ayrimi yapabilmek icin tanim lazim.
   */
  lightSource() {
    let en = null;
    for (const def of Object.values(this.inventory.equippedDefs())) {
      const l = def?.light;
      if (l?.radius > 0 && (!en || l.radius > en.radius)) en = l;
    }
    return en;
  }

  /* ------------------------------------------------------------------
   * STATLAR  (BLOK C - karakter penceresi)
   * Hesap shared/stats.js'te; burada sadece kaynaklar toplanip verilir.
   * ------------------------------------------------------------------ */

  /**
   * Bir pasif etkinin toplam degeri.
   *
   * SAHNENIN DEGIL KARAKTERIN ozelligi: stat hattina da giriyor ve o hat
   * istemciye gidiyor. Sahnede kalsaydi istemci hareket pasifini bilmez,
   * sunucudan farkli hiz tahmin eder, lastik bantlanma olurdu.
   *
   * Zirh sinifi pasifleri SADECE o sinifi giyiyorken sayilir - agir zirh
   * ugrasini yukseltip kumas giyerek hasar kirmak olmaz.
   */
  passiveOf(effect) {
    const content = this.skills?.content;
    if (!content?.passiveList?.length) return 0;
    const giyili = Object.values(this.inventory.equippedDefs());
    const sinifUgrasi = wornArmorSkill(giyili);
    const seviye = (id) => {
      if (ARMOR_SKILLS.has(id) && id !== sinifUgrasi) return 1;
      return this.skills.level(id);
    };
    return passiveTotal(content.passiveList, seviye, effect);
  }

  statBlock() {
    return derivedStats({
      skillLevel: (id) => this.skills.level(id),
      equipStats: this.inventory.totalStats(),
      mainhand: this.inventory.equippedDefs().mainhand || null,
      /* SOL EL de gerekiyor: cephanenin (ok) hasari SADECE yayla sayilir.
       * Yoksa elinde ok tutan kilicli oyuncunun kilici de sertlesirdi. */
      offhand: this.inventory.equippedDefs().offhand || null,
      weight: this.inventory.weight(),
      maxWeight: this.inventory.maxWeight(),
      effects: this.effects,
      // Can EN YUKSEK ugrastan gelir (shared/formulas.js -> maxHp)
      highestLevel: this.skills.highestLevel(),
      /* HAREKETI ETKILEYEN PASIF stat hattina girer ki ISTEMCI DE BILSIN.
       * Pasifler etki listesine girmez ama bu bir etki degil, bir SAYI -
       * ve o sayi iki tarafta ayni olmak zorunda (yoksa lastik bantlanma). */
      passiveMoveSpeed: this.passiveOf('light_move_speed'),
    });
  }

  /**
   * Ekipman / ugras seviyesi / etki degisti -> UST SINIRLAR degisti.
   * Yeni sinirin altinda kalan degerleri kirpar. Zirhini cikarinca canin
   * maksimumun ustunde kalmasin diye her degisimde cagrilir.
   */
  refreshVitals() {
    const s = this.statBlock();
    /**
     * Tick basina tek hesap: hareket hizi, toplama suresi ve zirh bu blogu
     * okur. Her degisim noktasi (kusanma, seviye, etki) burayi cagirdigi icin
     * onbellek hep tazedir.
     */
    this.cachedStats = s;
    this.maxHp = s.maxHp;
    this.maxStamina = s.maxStamina;
    this.maxHunger = s.maxHunger;
    this.hp = Math.min(this.hp, this.maxHp);
    this.stamina = Math.min(this.stamina, this.maxStamina);
    this.hunger = Math.min(this.hunger, this.maxHunger);
    this.dirtyStats = true;
    return s;
  }

  /** Karakter penceresine giden paket. */
  statsNet() {
    const s = this.statBlock();
    return {
      name: this.name,
      layers: this.layers(),          // kusanilan hali - pencerede cizilir
      hp: Math.round(this.hp), stamina: Math.round(this.stamina), hunger: Math.round(this.hunger),
      coins: this.coins,
      playtimeMs: this.playtimeMs + (Date.now() - this.joinedAt),
      stats: s,
    };
  }

  netState() {
    return {
      ...super.netState(),
      n: this.name,
      f: DIR_INDEX[this.facing] ?? 0,
      m: this.moving ? 1 : 0,
      hp: Math.round(this.hp),
      mhp: this.maxHp,
      ly: this.layers(),
      a: this.action ? this.action.kind : null,
      // Tasidigi isigin yaricapi (0 = yok). Isiklar paylasilir - BLOK H.
      /* Isigin HAM yaricapi - havanin kisintisi burada UYGULANMAZ. Iki taraf
       * da kisintiyi shared/light.js ile kendi yapar; hazir kisilmis sayi
       * gonderilse istemci ikinci kez kisar ve isik yagmurda iki kat sonerdi.
       * lw: bu isik havadan etkilenmiyor (fener, buyulu isik). */
      lt: this.lightRadius(),
      lw: this.lightSource()?.weatherProof === true ? 1 : 0,
    };
  }

  /** Sadece bu oyuncuya giden ozel durum (baskasi gormez). */
  selfState() {
    return {
      seq: this.lastSeq,
      x: rSelf(this.x),
      y: rSelf(this.y),
      f: DIR_INDEX[this.facing] ?? 0,
      hp: Math.round(this.hp), mhp: this.maxHp,
      st: Math.round(this.stamina), mst: this.maxStamina,
      hu: Math.round(this.hunger), mhu: this.maxHunger,
      coins: this.coins,
    };
  }

  toCharacterRow(sceneId) {
    return {
      id: this.characterId,
      sceneId,
      x: this.x, y: this.y, facing: this.facing,
      hp: this.hp, stamina: this.stamina, hunger: this.hunger,
      coins: this.coins,
      appearance: this.appearance,
      playtimeMs: this.playtimeMs + (Date.now() - this.joinedAt),
    };
  }
}
