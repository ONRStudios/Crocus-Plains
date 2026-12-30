/**
 * shared/constants.js
 * ---------------------------------------------------------------------------
 * Sunucu ve istemcinin AYNI sayilari kullandigi tek yer.
 * Bu dosya hem Node hem tarayici tarafindan import edilir -> saf JS, node: yok.
 * ---------------------------------------------------------------------------
 */

export const PROTOCOL_VERSION = 1;

/* --- Dunya olcusu -------------------------------------------------------- */
export const TILE_SIZE = 16;                 // px  (pixel standardi: 16x16)
export const CHUNK_TILES = 32;               // bir chunk = 32x32 tile
export const CHUNK_PX = CHUNK_TILES * TILE_SIZE;   // 512 px
export const AOI_CHUNK_RADIUS = 1;           // oyuncu 3x3 chunk gorur

/* --- Zaman --------------------------------------------------------------- */
export const TICK_RATE = 20;                 // sunucu simulasyon tick/sn
export const TICK_MS = 1000 / TICK_RATE;     // 50 ms
export const SNAPSHOT_EVERY_TICKS = 2;       // 10 snapshot/sn (delta)
export const CLIENT_INPUT_RATE = TICK_RATE;  // istemci de 20/sn input yollar
export const INTERP_DELAY_MS = 100;          // istemci interpolasyon gecikmesi
export const MAX_INPUTS_PER_TICK = 4;        // ANTI-CHEAT: tick basina islenecek max input
export const MAX_INPUT_DT_MS = 60;           // ANTI-CHEAT: tek inputun kabul edilen max dt

/* --- Oyuncu -------------------------------------------------------------- */
export const PLAYER_SPEED = 62;              // px/sn (yaklasik 3.9 tile/sn)
export const PLAYER_RUN_MULT = 1.45;         // kosarken (stamina harcar)
export const PLAYER_HITBOX = { w: 10, h: 6 };// ayak carpisma kutusu (x=merkez, y=alt)
/**
 * SPRITE OLCUSU BURADA YAZMAZ - kasitli olarak.
 *
 * Karakter kare olcusu PNG'nin kendisinden okunur (sheet genisligi / 4).
 * Su an 32x32; icindeki cizim 16x16, etrafi sapka/mizrak/sirt cantasi payi.
 * Sanatci PNG'leri 48x48'e buyutse kod degismez.
 *
 * Carpisma kutusu (PLAYER_HITBOX) sprite olcusunden BAGIMSIZDIR: sprite
 * buyudugunde oyuncunun carptigi alan buyumemelidir.
 */
export const RUN_STAMINA_PER_SEC = 6;
export const STAMINA_REGEN_PER_SEC = 4;
export const INTERACT_RANGE = 28;            // px - ANTI-CHEAT: sunucu bunu dogrular
export const PICKUP_RANGE = 20;

/* --- Gecitler (sahneden sahneye) ----------------------------------------- */
export const PORTAL_USE_RANGE = 26;          // px - kapidan girmek icin gereken yakinlik
export const PORTAL_COOLDOWN_MS = 800;       // ard arda gecis spam'ini engeller
/**
 * Gecisten sonra girdi gormezden gelme suresi. Istemci SCENE_CHANGE'i gorene
 * kadar (bir gidis-donus) eski sahnede basilmis tuslari yollamaya devam eder;
 * bunlar yeni sahnede uygulanirsa oyuncu varis noktasindan kayar.
 */
export const TRAVEL_INPUT_GRACE_MS = 250;
/** Kapidan gecen, giren ya da uyanan oyuncu en cok bu kadar korunur (server/game/varis.js). */
export const VARIS_KORUMA_MS = 5000;

/* --- Envanter / ekipman -------------------------------------------------- */
export const INVENTORY_SLOTS = 30;            // sirt cantasi olmadan
export const HOTBAR_SLOTS = 8;
/**
 * SIRT CANTASI ENVANTERI BUYUTUR (BLOK C).
 * Kusanilan "back" esyasinin stats.carrySlots degeri kadar EK SLOT acilir.
 * Slot dizisi her zaman MAX_INVENTORY_SLOTS uzunlugundadir; fazlasi KILITLI
 * durur. Boylece canta cikarilinca dizinin boyu degismez, sadece kilitlenir.
 */
export const MAX_EXTRA_SLOTS = 24;
export const MAX_INVENTORY_SLOTS = INVENTORY_SLOTS + MAX_EXTRA_SLOTS;
export const EQUIP_SLOTS = ['head', 'chest', 'legs', 'feet', 'hands', 'mainhand', 'offhand', 'back', 'ring', 'neck'];
/** Tek islemde en fazla kac adet alinip satilabilir (kaza ve spam korumasi). */
export const MAX_TRADE_QTY = 999;

/** Tabelaya en fazla kac karakter yazilabilir - istemci de sunucu da bunu kirpar. */
export const SIGN_MAX_CHARS = 240;

export const BASE_CARRY_WEIGHT = 120;        // kg - asilirsa yavaslarsin

/* --- Ilerleme ------------------------------------------------------------ */
export const MAX_SKILL_LEVEL = 50;
/** LEVEL YOK: tek bir global seviye yoktur. Her ugras kendi seviyesini tasir. */
export const GLOBAL_LEVEL_EXISTS = false;

/* --- Hayatta kalma ------------------------------------------------------- */
export const BASE_MAX_HP = 100;

/**
 * Seviye basina can. EN YUKSEK ugras seviyesiyle carpilir (shared/formulas.js).
 *
 * TAM SAYI olmasi kasitli: once 2.4 idi ve ic hesap ondalikliydi. Ekranda
 * yuvarlanmis gorunuyordu ama artislar 2/3/2/3 diye dalgalaniyordu -
 * oyuncu "bu seviye neden 2, obur seviye neden 3 verdi" diye sorardi.
 * Her seviye tam +3: 50. seviyede 247 can, taze karakterin ~2.5 kati.
 */
export const HP_PER_LEVEL = 3;
export const BASE_MAX_STAMINA = 100;
export const BASE_MAX_HUNGER = 100;
export const HUNGER_DRAIN_PER_MIN = 1.1;
export const STARVING_HP_LOSS_PER_MIN = 4;

/* --- Harita paneli / kesif sisi ------------------------------------------
 * Bolge haritasi gezdikce acilir. Sis TILE basina degil HUCRE basina tutulur:
 * 128x128'lik bir harita tile basina 16 384 bit, 4x4 hucrede 1024 bit eder.
 * Gorsel fark yok (sis zaten kaba bir sey), veritabani ve ag yuku 16 kat az.
 *
 * Neyin acildigina SUNUCU karar verir - istemci sadece maskeyi cizer.
 */
export const FOG_CELL_TILES = 4;
/** Oyuncunun etrafinda acilan yaricap (tile). Ekranin gordugunden genis
 *  olmamali: haritada gormedigin yer acilmis gorunmesin. */
export const FOG_REVEAL_TILES = 7;
/** Sis ne siklikta yeniden hesaplanir. Her tick gereksiz - yurumek yavas. */
export const FOG_CHECK_MS = 400;

/* --- Canlilar (BLOK F) ---------------------------------------------------
 * MIZAC (temperament) uc tanedir; hangisi oldugu data/mobs.json'da yazar.
 *   neutral    - kendi halinde, VURULURSA karsilik verir
 *   skittish   - korkak, yaklasani gorunce kacar
 *   aggressive - menziline gireni kendiliginden kovalar
 *
 * HIZ TAVANLARI kaciscilik dengesinin tamamidir:
 *   Kovalayan mob YURUYEN oyuncudan yavas olmali - yoksa kacis diye bir sey
 *   kalmaz, her karsilasma olumune dovuse doner.
 *   Kacan hayvan yuruyen oyuncudan hizli ama KOSAN oyuncudan yavas olmali -
 *   yoksa ya avlanamaz ya da "isinlaniyor" hissi verir.
 * Sunucu bu tavanlari data'daki sayiya BAKMADAN uygular: bir canliya yanlislikla
 * 200 hiz yazilsa bile oyun kirilmaz.
 */
export const MOB_TEMPERAMENTS = ['neutral', 'skittish', 'aggressive'];
export const MOB_CHASE_SPEED_MAX = 0.92;   // x PLAYER_SPEED -> ~57 px/sn (oyuncu 62)
export const MOB_FLEE_SPEED_MAX  = 1.18;   // x PLAYER_SPEED -> ~73 px/sn (kosan oyuncu ~90)
/**
 * LEASH: mob EVINDEN bu kadar uzaklasirsa kovalamayi birakip yerine doner.
 * "Her mob bir walkable area'ya baglidir, disina cikmaz" kurali budur.
 * Donerken cani dolar: oyuncuyu sinirda tutup yormak bir taktik degildir.
 */
export const MOB_LEASH_RANGE     = 224;    // px (14 tile) - data'da leashRange ile ezilir
/** Suru canlisi (mobs.json -> pack) hedefini en az bu uzakliga kadar birakmaz (tasma ayrica gecerli). */
export const MOB_PACK_KEEP       = 280;    // px
export const MOB_RETURN_SPEED    = 1.15;   // eve donus hizi carpani (kavga bitti, acele yok)
export const MOB_ANGER_MS        = 8000;   // vurulan notr canli bu sure kizgin kalir
export const MOB_SIGHT_LOST_MS   = 3000;   // kovalayan canli hedefini bu kadar goremezse vazgecer
/* Iz surme ve eve donus (server/game/izSurme.js, tasarim 7.3) */
export const OYUNCU_IZ_ARALIK    = 16;     // px - oyuncu gectigi yeri bu aralikla yazar
export const CANAVAR_IZ_ARALIK   = 24;     // px - kovalayan canavar da; ilk noktasi evi
export const IZ_NOKTA            = 40;     // iki izde de en cok bu kadar nokta
export const IZ_BAKIS_MS         = 300;    // canavar yoluna bu aralikla bakar
export const MOB_ULASAMAMA_MS    = 4000;   // ne yaklasabilen ne vurabilen kovalayan birakir
export const MOB_ULASAMAMA_EK_MS = 600;    // yol son anda acildiysa bir kez bu kadar daha (en yavas canavar 12 px gider)
export const MOB_DONUS_TIKALI_MS = 3000;   // donerken bu kadar ilerleyemeyen engellere bakmadan yurur
export const MOB_DONUS_TOPLAM_MS = 8000;   // donusu bunu asan da
export const ESTEN_UZAKLIK       = 12;     // px - vuran canavar esine bundan yakinsa ayrilir
export const ESTEN_HIZ           = 10;     // px/sn
export const MOB_FLEE_RANGE      = 64;     // korkak canlinin varsayilan urkme mesafesi
export const MOB_FLEE_SAFE_MULT  = 1.8;    // urkme mesafesinin bu katina cikinca sakinlesir
export const MOB_ATTACK_RANGE    = 22;     // px - varsayilan yakin dovus menzili
export const MOB_RANGED_RANGE    = 96;     // px - varsayilan uzak menzil
export const PROJECTILE_SPEED    = 240;    // px/sn - atisin GORSEL ucus hizi
/** Mermi gorunusleri: mobs.json ve items.json `projectile`. Cizimleri client/js/render/mermi.js'te. */
export const PROJECTILE_KINDS    = ['thorn', 'arrow', 'bolt'];

/* --- Gun / gece / isik (BLOK H) ------------------------------------------
 * GUN FAZLARI ARTIK BURADA DEGIL: data/daycycle.json icinde.
 * Gecenin ne kadar karanlik olacagi bir DENGE ayaridir, kod degil - o yuzden
 * diger denge sayilari gibi veriye tasindi. Sunucu acilista dogrular,
 * istemci fazi bilmek zorunda degil (parlakligi sunucudan alir).
 */

/* ISIK YARICAPLARI ARTIK BURADA DEGIL: data/lights.json icinde.
 * Gun fazlariyla ayni gerekce - yaricap bir DENGE ayaridir, kod degil.
 * Statik harita isiklarinin turleri, oyuncunun isiksiz halesi ve havanin
 * menzil kisintisi (data/weather.json -> radiusMult) hep veride. Hesap
 * tek yerde: shared/light.js. */

/**
 * ISIK PIXEL-ART OLARAK CIZILIR (BLOK H).
 *
 * Isik maskesi ekran cozunurlugunde degil, DUNYA PIKSELI cozunurlugunde
 * cizilir ve sonra yumusatma kapali olarak buyutulur. Boylece isigin kenari
 * oyunun kendi piksel izgarasina oturur - dumanli bir degil, tile'larla ayni
 * dilden konusan bir aydinlik olur.
 *
 * BANDS: merkezden kenara bu kadar basamakta soner. Basamaklar halka cizgisiyle
 * degil 4x4 noktalarla (dithering) birbirine gecer: client/js/render/isikResmi.js.
 * Az olursa kaba, cok olursa yine "airbrush" gorunur. BAND_ALPHA: her basamagin
 * sildigi karanlik.
 */
export const LIGHT_BANDS = 5;
export const LIGHT_BAND_ALPHA = 0.34;
/** Alevin titremesi - gozle gorulmeli ama yormamali (0.07 hic secilmiyordu). Isigin PARLAKLIGI en cok bunun iki kati kisilir.
 *  Camin ardindaki isik (weatherProof: fener, pencere) bunun CAM_TITREME kati titrer. */
export const LIGHT_FLICKER = 0.2;
export const CAM_TITREME = 0.9;
/** Acik alevin (mesale, ates) yaricapi titremeyle bu oranda buyuyup kuculur: yaricap +-%6. Camin ardindaki isik buyumez.
 *  Yalniz gorunus: karanlik cezasi (sunucu) duragan yaricapa bakar. */
export const ALEV_BUYUME = 0.12;

/* --- Yon ----------------------------------------------------------------- */
export const DIRECTIONS = ['down', 'left', 'right', 'up'];
export const DIR_INDEX = { down: 0, left: 1, right: 2, up: 3 };

/* --- Entity tipleri ------------------------------------------------------ */
export const ENTITY = {
  PLAYER: 'player',
  NODE: 'node',
  MOB: 'mob',
  NPC: 'npc',
  STATION: 'station',
  DROP: 'drop',
  /** BLOK E2: oyuncunun arazisine kurdugu yapi (cit, kapi, sandik, tezgah). */
  BUILD: 'build',
  /** BLOK E3: pazar standi - dunyada hazir ve bos durur, oyuncu kiralar. */
  STALL: 'stall',
  /** BLOK E4: kiralik binanin kapisindaki tabela. */
  RENTAL: 'rental',
};

/* --- Ag ------------------------------------------------------------------ */
export const MAX_CHAT_LEN = 160;
export const MAX_NAME_LEN = 16;
export const MAX_MSG_BYTES = 4096;           // ANTI-CHEAT: buyuk paket reddedilir
/**
 * ANTI-CHEAT: saniyelik mesaj butcesi - IKI AYRI KOTA.
 *
 * NEDEN IKIYE AYRILDI: hareket paketi tick basina gider, yani duran bir
 * oyuncu bile SANIYEDE 20 mesaj yolluyor (TICK_RATE). Tek bir 60'lik
 * butcede yurumek kotanin ucte birini yiyordu; ustune biraz istek binince
 * oyuncu durup dururken "Cok fazla istek" yiyordu.
 *
 * Hareket paketini kismanin zaten bir anlami yok: sunucu tick basina en
 * fazla MAX_INPUTS_PER_TICK tanesini ISLIYOR (scene.js), gerisi kuyrukta
 * eriyor. Yani sel zaten simulasyon tarafinda kesiliyor.
 *
 * INPUT  : 40 = mesru hizin (20) iki kati, sunucunun isleyebilecegi
 *          tavanin (4 x 20 = 80) altinda.
 * EYLEM  : 30 = tiklama, menu, sohbet... Insan eli bunu asmaz; asan
 *          sey ya bozuk bir dongudur ya da bot.
 */
export const CLIENT_INPUT_BUDGET_PER_SEC = 40;
export const CLIENT_ACTION_BUDGET_PER_SEC = 30;
