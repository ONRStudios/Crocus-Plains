/**
 * shared/protocol.js
 * ---------------------------------------------------------------------------
 * AG PROTOKOLU - mesaj tipleri ve kucuk yardimcilar.
 *
 * Su an tasima formati JSON (okunakli, hata ayiklamasi kolay). Alan adlari
 * kisa tutuldu; ileride binary'e gecerken TIP ADLARI degismeyecek.
 *
 * ALTIN KURAL: Istemci -> sunucu mesajlari SADECE NIYET tasir.
 * ("saga basiyorum", "su agaci vurmak istiyorum")
 * Asla sonuc tasimaz. ("x=1234'e gittim", "3 kutuk aldim")
 * ---------------------------------------------------------------------------
 */

/* --- Istemci -> Sunucu --------------------------------------------------- */
export const C2S = {
  HELLO:        'hello',        // { token, name, appearance }
  INPUT:        'input',        // { seq, dt, u, d, l, r, run }
  INTERACT:     'interact',     // { targetId }        -> node/mob/npc/station
  CANCEL:       'cancel',       // {}                  -> devam eden isi iptal et
  CRAFT:        'craft',        // { recipeId, qty }
  USE_ITEM:     'useItem',      // { slot }
  MOVE_ITEM:    'moveItem',     // { from, to }
  DROP_ITEM:    'dropItem',     // { slot, qty }
  EQUIP:        'equip',        // { slot }
  UNEQUIP:      'unequip',      // { equipSlot }
  DIALOG:       'dialog',       // { npcId, option }
  BUY:          'buy',          // { npcId, item, qty }   -> NPC'den satin al
  SELL:         'sell',         // { npcId, slot, qty }   -> NPC'ye sat
  TRAVEL:       'travel',       // { stationId, stopId }  -> at arabasi / karavan
  PLOT_CLAIM:   'plotClaim',    // { plotKey }         -> tapu memurundan arazi al
  PLOT_UPKEEP:  'plotUpkeep',   // {}                  -> arazi aidatini ode (tapu memurunda)
  PLOT_REPAIR:  'plotRepair',   // { targetId }        -> yikik yapiyi onar
  /* SALDIRI, ETKILESIMDEN AYRI BIR NIYET.
   *
   * Ikisi ayni mesajdi ve sunucu hedefin durumuna gore karar veriyordu.
   * Sonuc: son vurusla olen canliya Bosluk'a tekrar basinca (istemci
   * daha "oldu" haberini almadan) yagma penceresi aciliyordu. Oyuncu
   * saldirmak istemisti, yagmalamak degil.
   *
   * Artik niyet istemciden gelir: Bosluk = vur, E = etkilesim. */
  ATTACK:       'attack',       // { targetId }         -> canliya vur
  /* TABELA. Dunyadaki tabelalar SABIT yazar (veride); arazidekinin
   * metnini SADECE SAHIBI degistirir. Metin sunucuda kirpilir ve
   * saklanir - istemci ne yazdigina karar veremez. */
  SIGN_SET:     'signSet',      // { targetId, text }   -> arazi tabelasina yaz
  BUILD_OPEN:   'buildOpen',    // {}                   -> insa menusunu ac
  PLOT_BUILD:   'plotBuild',    // { objectId, tx, ty } -> arazine yapi kur
  PLOT_FLOOR:   'plotFloor',    // { objectId, cells: [[tx, ty]] } -> arazinin zeminini dose
  PLOT_REMOVE:  'plotRemove',   // { targetId }         -> kendi yapini sok
  STORAGE_MOVE: 'storageMove',  // { targetId, dir, slot, qty } -> sandik <-> canta
  STALL_RENT:   'stallRent',    // { stallId }                  -> pazar standi kirala
  STALL_RELEASE:'stallRelease', // { stallId }                  -> standi birak
  STALL_LIST:   'stallList',    // { stallId, slot, qty, price } -> tezgaha mal koy
  STALL_TAKE:   'stallTake',    // { stallId, listingId, qty }   -> geri al / CAL
  STALL_BUY:    'stallBuy',     // { stallId, listingId, qty }   -> satin al
  RENT_BUILDING:'rentBuilding',  // { signId }  -> kiralik binayi tut
  PAY_RENT:     'payRent',       // { signId }  -> kirayi bir donem daha ode
  LEAVE_BUILDING:'leaveBuilding',// { signId }  -> binayi birak
  USE_PORTAL:   'usePortal',    // { id }              -> haritadaki gecit objesinin id'si
  CHAT:         'chat',         // { text }
  PING:         'ping',         // { t }
};

/* --- Sunucu -> Istemci --------------------------------------------------- */
export const S2C = {
  WELCOME:      'welcome',      // { you, scene, map, tick, serverTime, content }
  SNAPSHOT:     'snapshot',     // { tick, add[], upd[], del[] }
  SELF:         'self',         // { seq, x, y, hp, stamina, hunger, ... }
  INVENTORY:    'inventory',    // { slots[], equip{}, weight }
  SKILLS:       'skills',       // { lines: { id: {xp, level} } }
  STATS:        'stats',        // { name, hp, stamina, hunger, stats{} } -> karakter penceresi
  STATION:      'station',      // { stationId, station, name, recipes[] } -> uretim istasyonu acildi
  PROGRESS:     'progress',     // { kind, targetId, startedAt, endsAt } | null
  CHAT:         'chat',         // { from, text, channel }
  TOAST:        'toast',        // { text, kind }
  XP:           'xp',           // { skill, amount, level, levelUp }
  DIALOG:       'dialog',       // { npcId, node }
  SHOP:         'shop',         // { npcId, buys, sells, buysAny? } buysAny: satirlar cantadan kurulur
  TRAVEL:       'travel',       // { stationId, lines[], coins } -> ulasim menusu
  PLOTS:        'plots',        // { sceneId, patch[] } -> bir parselin sahibi degisti
                                //   (TAM liste ayri mesaj degil, sahne bilgisinin icinde gelir)
  LAND_OFFICE:  'landOffice',   // { price, requires, eligible, mine, free[] } -> tapu masasi
  SIGN:         'sign',         // { targetId, title, text, canEdit } -> tabela okundu
  BUILD_MENU:   'buildMenu',    // { onPlot, plotKey, used, max, objects[] } -> insa paneli
  STORAGE:      'storage',      // { targetId, name, slots[], mine } -> sandik acildi
  STALL:        'stall',        // { stallId, mode, listings[], ... } -> pazar standi
  RENTAL:       'rental',       // { signId, mode, tier, rent, paidUntil, ... } -> kiralik bina
  MAP_FOG:      'mapFog',      // { add: [hucre...] } -> kesif sisi acildi (harita paneli)
  SHOT:         'shot',        // { x, y, tx, ty, ms, k } -> menzilli vurusun GORSEL mermisi
                                //   (hasar zaten islendi; bu paket sadece cizim icin)
  TIME:         'time',         // { tod, phase, light, weather } -> saat + parlaklik
  WEATHER:      'weather',      // { id, until } -> hava DEGISTI (BLOK H)
  BOLT:         'bolt',         // { x, y } -> yildirim dustu: ekran carpar, agac gider
  SCENE_CHANGE: 'sceneChange',  // { scene, you, via } -> BASKA SAHNEYE GECTIN
  ERROR:        'error',        // { code, message }
  PONG:         'pong',         // { t, serverTime }
};

/* --- Hata kodlari -------------------------------------------------------- */
export const ERR = {
  BAD_PROTOCOL:   'bad_protocol',
  AUTH_FAILED:    'auth_failed',      // kalici: istemci oturumu kapatir
  AUTH_TEMPORARY: 'auth_temporary',   // gecici (sunucu dolu, anahtar cekilemedi, belge suresi dolmus): istemci yeniler, tekrar dener
  NEED_CHARACTER: 'need_character',   // firebase: hesap var, karakter yok
  NAME_TAKEN:     'name_taken',
  RATE_LIMIT:     'rate_limit',
  TOO_FAR:        'too_far',
  BUSY:           'busy',
  NO_TOOL:        'no_tool',
  LOW_LEVEL:      'low_level',
  NO_SPACE:       'no_space',
  MISSING_ITEMS:  'missing_items',
  NO_STATION:     'no_station',
  DEPLETED:       'depleted',
  NOT_FOUND:      'not_found',
  NO_PORTAL:      'no_portal',
  INVALID:        'invalid',
  NO_COINS:       'no_coins',
  NO_ROUTE:       'no_route',
  NOT_SOLD:       'not_sold',
  PLOT_TAKEN:     'plot_taken',
  PLOT_LIMIT:     'plot_limit',
  NOT_ELIGIBLE:   'not_eligible',
  NOT_OWNER:      'not_owner',
  NOT_ON_PLOT:    'not_on_plot',
  PLOT_FULL:      'plot_full',
  PLOT_LIGHTS:    'plot_lights',
  BLOCKED:        'blocked',
  LOCKED:         'locked',
  NOT_EMPTY:      'not_empty',
  STALL_TAKEN:    'stall_taken',
  STALL_LIMIT:    'stall_limit',
  STALL_FULL:     'stall_full',
  SELLER_AWAY:    'seller_away',
  BAD_PRICE:      'bad_price',
  BUILDING_TAKEN: 'building_taken',
  BUILDING_LIMIT: 'building_limit',
  NO_AMMO:        'no_ammo',
  TWO_HANDED:     'two_handed',
  UNREACHABLE:    'unreachable',
};

export const ERR_TEXT = {
  [ERR.AUTH_TEMPORARY]: 'Giriş şu an yapılamıyor, biraz sonra tekrar dene.',
  [ERR.NEED_CHARACTER]: 'Karakterini oluştur.',
  [ERR.NAME_TAKEN]:   'Bu ad alınmış.',
  [ERR.TOO_FAR]:      'Çok uzaksın.',
  [ERR.BUSY]:         'Önce şu anki işini bitir.',
  [ERR.NO_TOOL]:      'Bunun için uygun bir alet lazım.',
  [ERR.LOW_LEVEL]:    'Bu iş için uğraş seviyen yetersiz.',
  [ERR.NO_SPACE]:     'Çantanda yer yok.',
  [ERR.MISSING_ITEMS]:'Malzemen eksik.',
  [ERR.NO_STATION]:   'Uygun bir istasyonun yanında değilsin.',
  [ERR.DEPLETED]:     'Burada alacak bir şey kalmamış.',
  [ERR.NOT_FOUND]:    'Bulunamadı.',
  [ERR.RATE_LIMIT]:   'Çok hızlı.',
  [ERR.NO_PORTAL]:    'Bu kapı henüz bir yere açılmıyor.',
  [ERR.INVALID]:      'Geçersiz istek.',
  [ERR.NO_COINS]:     'Akçen yetmiyor.',
  [ERR.NO_ROUTE]:     'Buradan oraya sefer yok.',
  [ERR.NOT_SOLD]:     'Burada bu alınıp satılmıyor.',
  [ERR.PLOT_TAKEN]:   'O arazinin sahibi çıktı.',
  [ERR.PLOT_LIMIT]:   'Zaten bir arazin var.',
  [ERR.NOT_ELIGIBLE]: 'Arazi almak için şartları henüz doldurmadın.',
  [ERR.NOT_OWNER]:    'Burası senin arazin değil.',
  [ERR.NOT_ON_PLOT]:  'Yapı ancak kendi arazinin içine kurulur.',
  [ERR.PLOT_FULL]:    'Arazine daha fazla yapı sığmıyor.',
  [ERR.PLOT_LIGHTS]:  'Arazine daha fazla ışık sığmıyor.',
  [ERR.BLOCKED]:      'Burası dolu.',
  [ERR.LOCKED]:       'Kapı kilitli.',
  [ERR.NOT_EMPTY]:    'Önce içini boşalt.',
  [ERR.STALL_TAKEN]:  'Bu standın kiracısı var.',
  [ERR.STALL_LIMIT]:  'Zaten bir standın var. Önce onu bırak.',
  [ERR.STALL_FULL]:   'Tezgâhta yer kalmadı.',
  [ERR.SELLER_AWAY]:  'Satıcı tezgâhın başında değil.',
  [ERR.BAD_PRICE]:    'Geçersiz fiyat.',
  [ERR.BUILDING_TAKEN]: 'Bu binanın kiracısı var.',
  [ERR.BUILDING_LIMIT]: 'Zaten bir binan var.',
  [ERR.NO_AMMO]:      'Okun kalmadı.',
  [ERR.TWO_HANDED]:   'İki elli silah taşırken sol elin dolu olmaz.',
  [ERR.UNREACHABLE]:  'Ulaşılamıyor.',
};

/** Guvenli JSON cozumleme - bozuk paket baglantiyi dusurmemeli. */
export function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

/**
 * Mesaj olustur. DIKKAT: payload icinde "t" alani KULLANMA - tip alani odur.
 * Yine de kazayla gelirse tip alani her zaman kazanir.
 */
export function msg(type, payload = {}) { return JSON.stringify({ ...payload, t: type }); }
