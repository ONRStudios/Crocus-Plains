/**
 * server/game/inventory.js
 * ---------------------------------------------------------------------------
 * ENVANTER - tamamen sunucu otoritesinde.
 * Istemci "su slotu su slota tasi" der; sonucu SUNUCU hesaplar ve geri yollar.
 * ---------------------------------------------------------------------------
 */
import {
  INVENTORY_SLOTS, MAX_EXTRA_SLOTS, MAX_INVENTORY_SLOTS, EQUIP_SLOTS, BASE_CARRY_WEIGHT,
} from '../../shared/constants.js';
import { sumStats } from '../../shared/stats.js';
import { sameStack, statMultiplier, qualityOf } from '../../shared/quality.js';

export class Inventory {
  constructor(content, size = MAX_INVENTORY_SLOTS) {
    this.content = content;
    this.size = size;
    this.slots = new Array(size).fill(null);   // {item, qty, durability, meta}
    this.equip = {};                           // equipSlot -> {item, durability, meta}
  }

  /* --- Okuma ------------------------------------------------------------- */

  /**
   * KULLANILABILIR slot sayisi = taban + sirt cantasinin actigi kadar.
   * Dizinin boyu sabit; bunun otesindeki slotlar KILITLIDIR (BLOK C).
   */
  extraSlots() {
    const back = this.content.item(this.equip.back?.item);
    return Math.min(MAX_EXTRA_SLOTS, Math.max(0, back?.stats?.carrySlots ?? 0));
  }

  usableSlots() { return Math.min(this.size, INVENTORY_SLOTS + this.extraSlots()); }

  /** Slot kullanilabilir mi (kilitli degil mi)? */
  isUsable(i) { return i >= 0 && i < this.usableSlots(); }

  countOf(itemId) {
    let n = 0;
    for (const s of this.slots) if (s && s.item === itemId) n += s.qty;
    return n;
  }

  has(itemId, qty = 1) { return this.countOf(itemId) >= qty; }

  hasAll(list) { return list.every((i) => this.countOf(i.item) >= i.qty); }

  firstEmpty() {
    const limit = this.usableSlots();
    for (let i = 0; i < limit; i++) if (this.slots[i] === null) return i;
    return -1;
  }

  weight() {
    let w = 0;
    for (const s of this.slots) if (s) w += (this.content.item(s.item)?.weight ?? 0) * s.qty;
    for (const e of Object.values(this.equip)) if (e) w += this.content.item(e.item)?.weight ?? 0;
    return Math.round(w * 10) / 10;
  }

  maxWeight() {
    let extra = 0;
    for (const e of Object.values(this.equip)) {
      const st = this.content.item(e?.item)?.stats;
      if (st?.carrySlots) extra += st.carrySlots * 5;
    }
    return BASE_CARRY_WEIGHT + extra;
  }

  /** Takili esyalarin item tanimlarini dondurur (paperdoll + istatistik icin). */
  equippedDefs() {
    const out = {};
    for (const [slot, e] of Object.entries(this.equip)) {
      if (e) out[slot] = this.content.item(e.item);
    }
    return out;
  }

  /** Takili aletin verilen tipe uygun olup olmadigini soyler. -1 = uygun alet yok. */
  toolPower(toolType) {
    if (!toolType) return 0;
    const main = this.equip.mainhand && this.content.item(this.equip.mainhand.item);
    if (main?.tool?.type === toolType) return main.tool.power || 1;
    return -1;
  }

  /**
   * Gerekli alet cantada ama elde degilse OTOMATIK KUSANIR.
   * (Sunucu tarafinda yapilir - istemci "sunu kusan" diyemez, sadece is ister.)
   * @returns { power, equipped } power -1 ise uygun alet hic yok.
   */
  ensureTool(toolType) {
    const power = this.toolPower(toolType);
    if (power >= 0) return { power, equipped: false };

    // Cantada en guclu uygun aleti bul
    let bestSlot = -1, bestPower = -1;
    this.slots.forEach((s, i) => {
      const def = s && this.content.item(s.item);
      if (def?.tool?.type === toolType && (def.tool.power || 1) > bestPower) {
        bestPower = def.tool.power || 1;
        bestSlot = i;
      }
    });
    if (bestSlot < 0) return { power: -1, equipped: false };

    /* Kusanma yer yoklugundan reddedilebilir (elindeki aleti koyacak bos slot
     * yoksa). O zaman "taktim" demek yanlis olur - is de yapilamaz. */
    if (!this.equipFromSlot(bestSlot)) return { power: -1, equipped: false };
    return { power: this.toolPower(toolType), equipped: true };
  }

  /**
   * Takili esyalarin toplam istatistigi.
   * Hangi alanlarin toplandigi shared/stats.js icinde (EQUIP_STAT_KEYS):
   * yeni bir stat eklemek icin oraya bir anahtar + items.json'a bir satir.
   */
  totalStats() {
    /* Kalite (BLOK D): usta isi bir zirh, kaba olanindan daha cok korur.
     * Carpan item TANIMINA degil, kusanilan ORNEGE bakar. */
    return sumStats(Object.values(this.equip).map((e) => {
      const st = this.content.item(e?.item)?.stats;
      if (!st) return null;
      const k = this.qualityStat(e?.meta);
      if (k === 1) return st;
      return Object.fromEntries(Object.entries(st).map(([anahtar, v]) =>
        [anahtar, typeof v === 'number' ? Math.round(v * k * 10) / 10 : v]));
    }));
  }

  /* --- Yazma ------------------------------------------------------------- */

  /** Eklenebilecek adet (kismi ekleme oncesi kontrol icin). */
  spaceFor(itemId, qty, meta = null) {
    const limit = this.content.stackLimit(itemId);
    const usable = this.usableSlots();
    let space = 0;
    for (let i = 0; i < usable; i++) {
      const s = this.slots[i];
      if (s === null) space += limit;
      else if (sameStack(s.item, s.meta, itemId, meta)) space += Math.max(0, limit - s.qty);
      if (space >= qty) return qty;
    }
    return space;
  }

  /**
   * Ekler. Sigmayan miktari dondurur (0 = hepsi sigdi).
   * Once var olan yiginlari doldurur, sonra bos slot acar.
   *
   * KALITE (BLOK D): kalitesi farkli iki ornek AYNI YIGINA GIRMEZ. "Usta isi
   * balta" ile "kaba balta" ayni kutuda dursa hangisini sattigin belirsizlesir.
   */
  add(itemId, qty, meta = null) {
    // AKCE CANTAYA GIRMEZ - cuzdanda tutulur (bkz. Content.isCurrency).
    // Buraya bir yerden akce gelirse sessizce dusurmek yerine hic almiyoruz;
    // cagiran taraf player.coins'i kullanmali.
    if (this.content.isCurrency?.(itemId)) return qty;
    if (!this.content.item(itemId)) return qty;
    const limit = this.content.stackLimit(itemId);
    let left = qty;

    const usable = this.usableSlots();
    if (limit > 1) {
      for (let i = 0; i < usable; i++) {
        const s = this.slots[i];
        if (left <= 0) break;
        if (s && sameStack(s.item, s.meta, itemId, meta) && s.qty < limit) {
          const take = Math.min(limit - s.qty, left);
          s.qty += take; left -= take;
        }
      }
    }
    for (let i = 0; i < usable && left > 0; i++) {
      if (this.slots[i] !== null) continue;
      const take = Math.min(limit, left);
      const def = this.content.item(itemId);
      this.slots[i] = {
        item: itemId, qty: take,
        // Iyi isçilik alet daha uzun dayanir: dayaniklilik da kaliteyle carpilir
        durability: def.tool?.durability
          ? Math.round(def.tool.durability * this.qualityStat(meta))
          : null,
        meta,
      };
      left -= take;
    }
    return left;
  }

  /** Bir item orneginin kalite carpani (stat + dayaniklilik). */
  qualityStat(meta) { return statMultiplier(this.content.qualityTiers || [], qualityOf(meta)); }

  /**
   * Cikarir. Yeterli yoksa hicbir sey yapmaz ve false doner.
   *
   * KALITE: malzeme olarak once EN KOTUSU harcanir. Saheser bir sisen varken
   * onu iksir tarifine yakmak istemezsin.
   */
  remove(itemId, qty) {
    if (this.countOf(itemId) < qty) return false;
    const sira = (this.content.qualityTiers || []).map((t) => t.id);
    const adaylar = this.slots
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s && s.item === itemId)
      .sort((a, b) => sira.indexOf(qualityOf(a.s.meta)) - sira.indexOf(qualityOf(b.s.meta)));

    let left = qty;
    for (const { s, i } of adaylar) {
      if (left <= 0) break;
      const take = Math.min(s.qty, left);
      s.qty -= take; left -= take;
      if (s.qty <= 0) this.slots[i] = null;
    }
    return true;
  }

  /**
   * TAM BIR YIGINI cantaya koyar - dayaniklilik ve kalite dahil.
   *
   * add() dayaniklilik tasimaz; sandiktan yipranmis bir balta alirken onu
   * kullansaydik balta sifirdan saglam cikardi (bedava onarim). Dayanikligi
   * olan esya yiginlanmaz zaten, dogrudan bos slota konur.
   * @returns cantaya SIGMAYAN miktar
   */
  placeEntry(entry) {
    if (entry.durability != null) {
      const i = this.firstEmpty();
      if (i < 0) return entry.qty;
      this.slots[i] = {
        item: entry.item, qty: entry.qty,
        durability: entry.durability, meta: entry.meta ?? null,
      };
      return 0;
    }
    return this.add(entry.item, entry.qty, entry.meta ?? null);
  }

  removeAll(list) {
    if (!this.hasAll(list)) return false;
    for (const i of list) this.remove(i.item, i.qty);
    return true;
  }

  removeFromSlot(slot, qty) {
    const s = this.slots[slot];
    if (!s) return null;
    const take = Math.min(s.qty, qty);
    const out = { item: s.item, qty: take, durability: s.durability, meta: s.meta };
    s.qty -= take;
    if (s.qty <= 0) this.slots[slot] = null;
    return out;
  }

  /** Slot tasima / birlestirme / takas. */
  move(from, to) {
    if (from === to) return false;
    // Kilitli (sirt cantasi olmadan acilmayan) slota tasinamaz
    if (!this.isUsable(from) || !this.isUsable(to)) return false;
    const a = this.slots[from], b = this.slots[to];
    if (!a) return false;
    if (b && sameStack(a.item, a.meta, b.item, b.meta)) {
      const limit = this.content.stackLimit(a.item);
      const take = Math.min(limit - b.qty, a.qty);
      if (take > 0) {
        b.qty += take; a.qty -= take;
        if (a.qty <= 0) this.slots[from] = null;
        return true;
      }
    }
    this.slots[from] = b; this.slots[to] = a;
    return true;
  }

  /* --- Ekipman ----------------------------------------------------------- */

  /**
   * Slottaki esyayi kusanir. Basarisizsa null, basarili ise takilan slot adi.
   *
   * YIGINDAN TEK PARCA ALINIR. Eskiden slot butunuyle bosaltiliyordu
   * (`this.slots[slot] = null`) ve `qty` hic okunmuyordu: bes mesalenin
   * birini takinca digerleri sessizce yok oluyordu.
   */
  equipFromSlot(slot) {
    const s = this.slots[slot];
    if (!s) return null;
    const def = this.content.item(s.item);
    if (!def?.equip || !EQUIP_SLOTS.includes(def.equip)) return null;

    /**
     * IKI ELLI SILAH SOL ELI KAPATIR.
     *
     * Iki yonu de var: pala kusanirken sol el bosalmali, pala takiliyken sol
     * ele bir sey takilamamali. Ikincisini burada REDDEDIYORUZ (kalkani
     * takmak icin once palayi birak) cunku sessizce silahini elinden almak,
     * oyuncunun istemedigi bir sey yapmaktir.
     *
     * Solu bosaltmak icin yer gerekiyor: yer yoksa kusanma HIC olmaz -
     * esyayi ucurmaktansa "cantanda yer yok" demek dogru.
     */
    if (def.equip === 'offhand' && this.content.item(this.equip.mainhand?.item)?.twoHanded) {
      return null;
    }
    if (def.equip === 'mainhand' && def.twoHanded && this.equip.offhand) {
      if (!this.unequip('offhand')) return null;
    }

    const prev = this.equip[def.equip] || null;
    const kalan = s.qty - 1;                 // takdiktan sonra slotta ne kalir

    /**
     * Kusandiktan SONRA kac slot kullanilabilir olacak? Sirt cantasi
     * degistiriyorsak bu sayi degisir - cikan esyayi kilitlenecek bir slota
     * koymak onu erisilemez yapardi.
     */
    const sonraki = def.equip === 'back'
      ? Math.min(this.size, INVENTORY_SLOTS + Math.min(MAX_EXTRA_SLOTS, def.stats?.carrySlots ?? 0))
      : this.usableSlots();

    /**
     * Kucuk cantayi cikarip buyugunu takmak: once kucugu cikarmak gerekmesin
     * diye takas serbest, AMA kucultme yapiyorsa acilmis slotlar bos olmali.
     * Cantanin durdugu slot ancak yigin bitiyorsa bosalmis sayilir.
     */
    if (def.equip === 'back' && prev) {
      for (let i = sonraki; i < this.slots.length; i++) {
        if (this.slots[i] && (i !== slot || kalan > 0)) return null;   // kucuk cantaya sigmaz
      }
    }

    /**
     * Cikan esya nereye donecek? Yigin bitiyorsa ayni slota; bitmiyorsa
     * ayri bir bos slota. Yer yoksa kusanma HIC olmaz - esyayi ucurmaktansa
     * "yer yok" demek dogru.
     */
    let geriSlot = -1;
    if (prev) {
      if (kalan > 0) {
        for (let i = 0; i < sonraki; i++) if (this.slots[i] === null) { geriSlot = i; break; }
      } else if (slot < sonraki) {
        geriSlot = slot;
      }
      if (geriSlot < 0) return null;
    }

    this.equip[def.equip] = { item: s.item, durability: s.durability, meta: s.meta };
    this.slots[slot] = kalan > 0
      ? { item: s.item, qty: kalan, durability: s.durability, meta: s.meta }
      : null;
    if (prev) {
      this.slots[geriSlot] = { item: prev.item, qty: 1, durability: prev.durability, meta: prev.meta };
    }
    return def.equip;
  }

  /**
   * Sirt cantasi cikarilirsa acilmis slotlar KILITLENIR. Icinde esya varken
   * cikarilmasina izin verirsek esyalar erisilemez hale gelir - o yuzden once
   * bosaltilmasi istenir. ("Cantayi bosaltmadan cikaramazsin.")
   */
  canRemoveBack() {
    const kalan = INVENTORY_SLOTS;          // canta cikinca kullanilabilir olacak sayi
    for (let i = kalan; i < this.slots.length; i++) if (this.slots[i]) return false;
    return true;
  }

  unequip(equipSlot) {
    const e = this.equip[equipSlot];
    if (!e) return false;
    if (equipSlot === 'back' && !this.canRemoveBack()) return false;
    const idx = this.firstEmpty();
    if (idx < 0) return false;
    this.slots[idx] = { item: e.item, qty: 1, durability: e.durability, meta: e.meta };
    delete this.equip[equipSlot];
    return true;
  }

  /**
   * BIR OK HARCA (BLOK V).
   *
   * Ok bastan beri vardi - uretiliyor, kusaniliyor, hicbir sey yapmiyordu.
   * Artik her atis bir ok goturuyor.
   *
   * SOL EL OK TURUNU SOYLER, OKLAR CANTADAN GIDER: kusanma yigindan tek
   * parca aldigi icin (mesaleyle ayni kural) sol elde her zaman bir ok
   * durur; okculuk o okun turunu ve hasarini oradan okur. Cantadaki ayni
   * turden yigin bitince sol eldeki SON ok atilir ve yay susar.
   *
   * @returns {boolean} false = atacak ok yok
   */
  consumeAmmo() {
    const e = this.equip.offhand;
    if (!e) return false;
    if (this.content.item(e.item)?.category !== 'ammo') return false;

    const slot = this.slots.findIndex((s) => s && s.item === e.item);
    if (slot >= 0) { this.removeFromSlot(slot, 1); return true; }

    delete this.equip.offhand;          // eldeki son ok
    return true;
  }

  /** Alet kullanimi -> dayaniklilik dusur; kirilirsa true doner. */
  wearMainhand(amount = 1) {
    const e = this.equip.mainhand;
    if (!e || e.durability === null || e.durability === undefined) return false;
    e.durability -= amount;
    if (e.durability <= 0) { delete this.equip.mainhand; return true; }
    return false;
  }

  /* --- Ag / kayit -------------------------------------------------------- */

  /**
   * Bir esyanin sayacinin TAVANI - arayuzdeki cubugun paydasi.
   *
   * Uc ayri kaynak ayni alani (durability) kullaniyor:
   *   alet   -> tool.durability, ISCILIGE gore buyur (kaliteli alet dayanikli)
   *   mesale -> light.burnSec
   *   kova   -> water.uses
   *
   * Tavani SUNUCU soyler cunku iscilik carpani burada hesaplaniyor; istemci
   * "usta isi baltanin tavani ne" sorusunu kendi cevaplayamaz.
   */
  _durMax(entry) {
    const def = this.content.item(entry.item);
    if (!def) return null;
    if (def.tool?.durability) {
      return Math.round(def.tool.durability * statMultiplier(this.content.qualityTiers || [], qualityOf(entry.meta)));
    }
    if (def.light?.burnSec) return def.light.burnSec;
    if (def.water?.uses) return def.water.uses;
    return null;
  }

  toNet() {
    const yuvarla = (d) => (d == null ? null : Math.max(0, Math.ceil(d)));
    const paket = (v) => ({
      item: v.item, dur: yuvarla(v.durability), durMax: this._durMax(v), q: qualityOf(v.meta),
    });
    return {
      /* dur TAM SAYI gider: mesalenin yanma sayaci saniyenin kesriyle azaliyor,
       * ama arayuze "599.85" yazmanin bir anlami yok. */
      slots: this.slots.map((s) => (s ? { ...paket(s), qty: s.qty } : null)),
      equip: Object.fromEntries(Object.entries(this.equip).map(([k, v]) => [k, paket(v)])),
      weight: this.weight(),
      maxWeight: this.maxWeight(),
      /** Sirt cantasi ile acilan slotlar: bunun otesi istemcide KILITLI cizilir. */
      usable: this.usableSlots(),
      base: INVENTORY_SLOTS,
    };
  }

  loadFromRows(rows, equipRows) {
    this.slots = new Array(this.size).fill(null);
    for (const r of rows) {
      if (r.slot >= 0 && r.slot < this.size) {
        this.slots[r.slot] = { item: r.item, qty: r.qty, durability: r.durability, meta: r.meta };
      }
    }
    this.equip = {};
    for (const [slot, e] of Object.entries(equipRows || {})) {
      if (EQUIP_SLOTS.includes(slot)) this.equip[slot] = { item: e.item, durability: e.durability, meta: e.meta };
    }
  }
}
