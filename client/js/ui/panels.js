/**
 * client/js/ui/panels.js
 * ---------------------------------------------------------------------------
 * PANELLER: Canta, Ugraslar, Uretim, Diyalog.
 *
 * Buradaki hicbir sey oyunu DEGISTIRMEZ - sadece sunucuya niyet yollar
 * (kusan, kullan, tasi, uret) ve sunucudan gelen durumu gosterir.
 * ---------------------------------------------------------------------------
 */
import { INVENTORY_SLOTS, MAX_INVENTORY_SLOTS, EQUIP_SLOTS, ENTITY, TILE_SIZE, MAX_TRADE_QTY, SIGN_MAX_CHARS } from '/shared/constants.js';
import { bolgeHaritasiPikselleri, haritaOlcegi, haritaKademeleri, haritaYeri, haritaYakinlas } from '/shared/bolgeHaritasi.js';
import { fogIndexAt } from '/shared/fog.js';
import { C2S } from '/shared/protocol.js';
import { STAT_LABELS } from '/shared/stats.js';
import { qualityChances, masteryScore, hasQuality, stackKey } from '/shared/quality.js';
import { npcBuyPriceOf, npcTakesAny } from '/shared/formulas.js';
import { Data, loadImage, img, PATHS } from '../assets.js';
import { FRAMES_PER_DIR } from '../render/sprites.js';
import {
  $, el, applyItemIcon, itemName, itemIcon, qualityColor, qualityName, bindItemTip, hideItemTip,
  SKILL_CATEGORY_NAMES, setEquippedSource, $$,
} from './common.js';
/** Slota ipucu bagla - dinleyici BIR KERE, veri her tazelemede tazelenir. */
function ipucuBagla(node, veri, ek = '') {
  node._tipVeri = veri;
  if (node._tipBagli) return;
  node._tipBagli = true;
  bindItemTip(node, () => node._tipVeri, ek);
}


/**
 * Slotun kalite rengi (BLOK D). Varsayilan kalitede cerceve yok - envanter
 * her seyi renklendirirse hicbir sey goze carpmaz; sadece siradan olmayanlar
 * isaretlenir.
 */
function boyaKalite(slot, q) {
  const renk = qualityColor(q);
  slot.style.boxShadow = renk ? `inset 0 0 0 2px ${renk}` : '';
}

/** "3 sa 12 dk" - oynama suresi gibi uzun sureler icin. */
function sureMetni(ms) {
  const dk = Math.floor(ms / 60000);
  if (dk < 60) return `${dk} dk`;
  return `${Math.floor(dk / 60)} sa ${dk % 60} dk`;
}

/** "4:20" - buff sayaci icin. */
function kalanSure(ms) {
  const sn = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sn / 60)}:${String(sn % 60).padStart(2, '0')}`;
}

const EQUIP_LABEL = {
  head: 'Baş', chest: 'Gövde', legs: 'Bacak', feet: 'Ayak', hands: 'El',
  mainhand: 'Sağ el', offhand: 'Sol el', back: 'Sırt', ring: 'Yüzük', neck: 'Boyun',
};

export class Panels {
  constructor(net, hud, world = null, local = null) {
    this.net = net;
    this.hud = hud;
    /** Harita paneli canli dunya durumunu okur: harita, konum, sis, parseller. */
    this.world = world;
    this.local = local;

    this.inventory = { slots: [], equip: {}, weight: 0, maxWeight: 100, usable: INVENTORY_SLOTS };
    this.skills = {};
    this.nearStation = null;      // { station, name } - yakindaki istasyon
    this.drag = null;             // suruklenen esya (bkz. _dragStart)

    /** Karakter penceresi: statlarin TAMAMI sunucudan gelir (BLOK C). */
    this.stats = null;
    this.vitals = null;

    this.elChar = $('#panel-character');
    this.elInv = $('#panel-inventory');
    this.elSkills = $('#panel-skills');
    this.elCraft = $('#panel-craft');
    this.elDialog = $('#panel-dialog');
    this.elShop = $('#panel-shop');
    this.elTravel = $('#panel-travel');
    this.elLand = $('#panel-land');
    this.elBuild = $('#panel-build');
    this.elSign = $('#panel-sign');
    this.elStorage = $('#panel-storage');
    this.elStall = $('#panel-stall');
    this.elRental = $('#panel-rental');
    this.elMap = $('#panel-map');

    /** Acik dukkan / istasyon durumu - sunucudan gelen son menu. */
    this.shop = null;
    this.shopTab = 'sells';
    /** Harita paneli: acik sekme ve sahne basina saklanan tile bitmap'i. */
    this.mapTab = 'region';
    this._mapBitmap = null;
    this._mapBitmapScene = null;
    this._worldImage = null;
    this.travel = null;
    this.travelTab = null;
    /** Tapu masasi (BLOK E1) - sunucudan gelen son teklif. */
    this.land = null;
    this.landTab = null;
    /** Insa (BLOK E2): menu, secili kategori, yerlestirme/sokme modu. */
    this.build = null;
    this.buildTab = null;
    this.buildMode = null;
    this.onBuildMode = null;        // main.js baglar - mod degisimini o yonetir
    this.storage = null;
    /** Pazar standi (BLOK E3) - sunucudan gelen son durum. */
    this.stall = null;
    /** Kiralik bina (BLOK E4) - sunucudan gelen son durum. */
    this.rental = null;

    this.invSlots = $('#inv-slots');
    this.equipSlots = $('#equip-slots');
    this.weightEl = $('#weight');
    this.skillList = $('#skill-list');
    this.recipeList = $('#recipe-list');
    this.craftSearch = $('#craft-search');
    this.craftStation = $('#craft-station');

    /* KARSILASTIRMA KUTUSU (BLOK Q5) esya kutusuna "takililer buradan
     * okunur" der. Tek yerden verilir: hotbar, canta, sandik ve dukkan
     * slotlarinin hepsi ayni karsilastirmayi kendiliginden alir. */
    setEquippedSource(() => this.inventory?.equip || null);

    this._buildInventory();
    this._bindChrome();
    this._buildSkills();
    this._buildCharacter();
  }

  /* ======================================================================
   * TABELA
   *
   * Dunyadaki tabelalar SABIT yazar (metni veride); arazidekinin metnini
   * SADECE SAHIBI degistirir. Duzenleme alani sunucu "canEdit" derse
   * acilir - istemci bunu kendi kararlastirmaz.
   * ====================================================================== */

  showSign(m) {
    this.sign = m;
    $('#sign-title').textContent = m.owner && !m.canEdit ? `${m.title} - ${m.owner}` : m.title;

    const gosterge = $('#sign-text');
    const bos = !m.text?.trim();
    gosterge.textContent = bos
      ? (m.canEdit ? 'Tabela boş. Aşağıya yazabilirsin.' : 'Tabela boş.')
      : m.text;
    gosterge.classList.toggle('bos', bos);

    const duzen = $('#sign-edit');
    duzen.classList.toggle('hidden', !m.canEdit);
    if (m.canEdit) {
      const kutu = $('#sign-input');
      kutu.value = m.text || '';
      kutu.maxLength = SIGN_MAX_CHARS;
      this._signSayac();
    }
    this.open('sign');
  }

  _signSayac() {
    const kutu = $('#sign-input');
    $('#sign-count').textContent = `${kutu.value.length} / ${SIGN_MAX_CHARS}`;
  }

  _bindSign() {
    const kutu = $('#sign-input');
    /* Yazarken tuslar OYUNA GITMEMELI - yoksa metin yazarken karakter
     * yuruyor ve bosluk saldiriya donuyor. */
    kutu.addEventListener('focus', () => this.hud.input.setTextFocus(true));
    kutu.addEventListener('blur', () => this.hud.input.setTextFocus(false));
    kutu.addEventListener('keydown', (e) => e.stopPropagation());
    kutu.addEventListener('input', () => this._signSayac());
    $('#sign-save').addEventListener('click', () => {
      if (!this.sign) return;
      this.net.send(C2S.SIGN_SET, { targetId: this.sign.targetId, text: kutu.value });
    });
  }

  /* ======================================================================
   * MIKTAR SECICI
   *
   * Yigin halindeki esyayi atarken, satarken, sandiga koyarken kac tane
   * oldugunu sorar. Eskiden hepsi gidiyordu: 200 tas tasiyan oyuncu bir
   * tane atmak istedigi anda hepsini kaybediyordu.
   *
   * Iki durumda HIC SORULMAZ:
   *   - tek adet varsa (secilecek bir sey yok)
   *   - Shift basiliysa (bilerek hepsi - hizli oynayanin kestirmesi)
   * ====================================================================== */

  /**
   * @param {object} o  { baslik, item, max, shift }
   * @param {(n:number)=>void} onay  secilen adetle cagrilir
   */
  miktarSor(o, onay) {
    const max = Math.max(1, o.max | 0);
    if (max === 1 || o.shift) { onay(max); return; }

    const p = $('#qty-prompt');
    const range = $('#qty-range');
    const num = $('#qty-num');

    $('#qty-title').textContent = o.baslik || 'Ne kadar?';
    $('#qty-max').textContent = `${itemName(o.item)} · en fazla ${max}`;
    range.max = max; num.max = max;
    const baslangic = Math.max(1, Math.min(max, o.varsayilan ?? max));
    range.value = String(baslangic); num.value = String(baslangic);

    const yaz = (v) => {
      const n = Math.max(1, Math.min(max, Math.round(Number(v) || 1)));
      range.value = String(n); num.value = String(n);
    };
    range.oninput = () => yaz(range.value);
    num.oninput = () => yaz(num.value);
    $('#qty-minus').onclick = () => yaz(Number(num.value) - 1);
    $('#qty-plus').onclick = () => yaz(Number(num.value) + 1);
    $('#qty-half').onclick = () => yaz(Math.max(1, Math.floor(max / 2)));
    $('#qty-all').onclick = () => yaz(max);

    const kapat = () => {
      p.classList.add('hidden');
      this.hud.input.setTextFocus(false);
      document.removeEventListener('keydown', tus, true);
    };
    const tus = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); kapat(); }
      else if (e.key === 'Enter') { e.stopPropagation(); const n = Number(num.value) | 0; kapat(); onay(n); }
    };

    $('#qty-cancel').onclick = kapat;
    p.querySelector('.close').onclick = kapat;
    $('#qty-ok').onclick = () => { const n = Number(num.value) | 0; kapat(); onay(n); };

    /* Pencere aciklen tus girdisi OYUNA GITMEMELI - yoksa sayi yazarken
     * karakter yuruyor, Esc paneli degil oyunu etkiliyor. */
    this.hud.input.setTextFocus(true);
    document.addEventListener('keydown', tus, true);
    p.classList.remove('hidden');
    num.focus();
    num.select();
  }

  /* --- Panel acma / kapama ----------------------------------------------- */

  _bindChrome() {
    for (const btn of document.querySelectorAll('.window .close')) {
      btn.addEventListener('click', () => btn.closest('.window').classList.add('hidden'));
    }
    for (const btn of document.querySelectorAll('#menu-buttons button')) {
      btn.addEventListener('click', () => this.toggle(btn.dataset.panel));
    }
    this._bindSign();
    /* ESC YAZI KUTUSUNDAYKEN DE KAPATIR. Kutular tuslari oyuna birakmaz (harf yazarken yurunmesin), Esc de
     * orada kayboluyordu: tabelaya yazan ya da tarif arayan oyuncunun penceresi kapanmiyordu. Miktar sorusunun
     * kendi Esc'i var. */
    document.addEventListener('keydown', (e) => {
      const pencere = e.key === 'Escape' && /^(INPUT|TEXTAREA)$/.test(e.target?.tagName) && e.target.closest('.window');
      if (!pencere || pencere.id === 'qty-prompt') return;
      e.stopPropagation();
      e.target.blur();
      pencere.classList.add('hidden');
    }, true);
    this.craftSearch.addEventListener('focus', () => this.hud.input.setTextFocus(true));
    this.craftSearch.addEventListener('blur', () => this.hud.input.setTextFocus(false));
    this.craftSearch.addEventListener('input', () => this.renderRecipes());
    this.craftSearch.addEventListener('keydown', (e) => e.stopPropagation());
  }

  /** Butun pencereler, adiyla. TEK LISTE: Esc (anyOpen/closeAll) de buradan okur, yeni pencere unutulmasin. */
  _pencereler() {
    return {
      character: this.elChar,
      inventory: this.elInv, skills: this.elSkills, craft: this.elCraft,
      dialog: this.elDialog, shop: this.elShop, travel: this.elTravel,
      land: this.elLand, build: this.elBuild, storage: this.elStorage, stall: this.elStall, rental: this.elRental,
      map: this.elMap, sign: this.elSign,
    };
  }

  panelOf(name) { return this._pencereler()[name]; }

  /** Panel acilmadan once icerigini tazele. */
  refresh(name) {
    if (name === 'craft') this.renderRecipes();
    else if (name === 'skills') this.renderSkills();
    else if (name === 'inventory') this.renderInventory();
    else if (name === 'character') this.renderCharacter();
    else if (name === 'shop') this.renderShop();
    else if (name === 'travel') this.renderTravel();
    else if (name === 'land') this.renderLandOffice();
    else if (name === 'build') {
      /* INSA MENUSU HER ACILISTA SUNUCUDAN ISTENIR.
       *
       * Icerigi ANLIK duruma bagli: hangi parselin uzerinde duruyorsun,
       * cantanda malzeme var mi, ugras seviyen yetiyor mu. Onbellege
       * alinamaz.
       *
       * Hata buydu: menu SADECE B tusuna basilinca isteniyordu. HUD'daki
       * "Insa" dugmesi paneli aciyor ama veri istemiyordu, panel de veri
       * yoksa hicbir sey cizmeden donuyordu - arazisi olan oyuncu bos bir
       * pencere goruyordu. */
      this.net.send(C2S.BUILD_OPEN, {});
      this.renderBuild();
    }
    else if (name === 'storage') this.renderStorage();
    else if (name === 'stall') this.renderStall();
    else if (name === 'rental') this.renderRental();
    else if (name === 'map') this.renderMap();
  }

  toggle(name) {
    const p = this.panelOf(name);
    if (!p) return;
    const willOpen = p.classList.contains('hidden');
    if (willOpen) this.refresh(name);
    p.classList.toggle('hidden', !willOpen);
  }

  open(name) {
    const p = this.panelOf(name);
    if (!p) return;
    this.refresh(name);
    p.classList.remove('hidden');
  }
  close(name) { const p = this.panelOf(name); if (p) p.classList.add('hidden'); }

  anyOpen() { return Object.values(this._pencereler()).some((p) => !p.classList.contains('hidden')); }

  closeAll() { for (const p of Object.values(this._pencereler())) p.classList.add('hidden'); }

  /* ======================================================================
   * CANTA
   * ====================================================================== */

  _buildInventory() {
    this.invSlots.innerHTML = '';
    for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
      const slot = el('div', 'slot');
      slot.dataset.slot = String(i);
      slot.append(el('div', 'icon'), el('span', 'qty'));

      slot.addEventListener('pointerdown', (e) => this._dragStart(e, { kind: 'inv', index: i }));
      slot.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const s = this.inventory.slots[i];
        if (!s) return;
        // Kac tane atacagini SOR - "hepsi" varsayilani yigini kaza ile bitiriyordu
        this.miktarSor({ baslik: 'Kaç tane atılsın?', item: s.item, max: s.qty, shift: e.shiftKey },
          (n) => this.net.send(C2S.DROP_ITEM, { slot: i, qty: n }));
      });
      this.invSlots.appendChild(slot);
    }

    this.equipSlots.innerHTML = '';
    for (const es of EQUIP_SLOTS) {
      const slot = el('div', 'slot');
      slot.dataset.equip = es;
      slot.style.position = 'relative';
      slot.append(el('div', 'icon'), el('span', 'equip-slot-label', EQUIP_LABEL[es] || es));
      slot.addEventListener('pointerdown', (e) => this._dragStart(e, { kind: 'equip', slot: es }));
      this.equipSlots.appendChild(slot);
    }

    this._bindDrag();
  }

  /* ----------------------------------------------------------------------
   * SURUKLE-BIRAK  (BLOK C / BLOK L #15)
   *
   * Eski hâlde tarayicinin kendi HTML5 surukleme'si kullaniliyordu: imlecin
   * altinda esya GORUNMUYORDU ve dokunmatikte hic calismiyordu. Artik pointer
   * olaylari kullaniliyor - fare de dokunmatik de ayni yoldan gecer ve
   * esyanin ikonu imlecle birlikte hareket eder.
   *
   * KURAL: burasi sadece NIYET yollar. "Su slottan su slota" der; tasimayi,
   * birlestirmeyi, kusanmayi SUNUCU yapar ve sonucu INVENTORY ile geri yollar.
   * -------------------------------------------------------------------- */

  _bindDrag() {
    if (this._dragBound) return;
    this._dragBound = true;
    addEventListener('pointermove', (e) => this._dragMove(e));
    addEventListener('pointerup', (e) => this._dragEnd(e));
    addEventListener('pointercancel', () => this._dragCancel());
  }

  _itemAt(kaynak) {
    if (!kaynak) return null;
    if (kaynak.kind === 'inv') return this.inventory.slots[kaynak.index] || null;
    // Sandik ve LES ayni izgarayi kullanir - kaynak listesi de ayni
    if (kaynak.kind === 'storage') return this.storage?.slots?.[kaynak.index] || null;
    return this.inventory.equip[kaynak.slot] || null;
  }

  _dragStart(e, kaynak) {
    if (e.button) return;                       // sag tik yere birakma icin
    if (!this._itemAt(kaynak)) return;
    e.preventDefault();
    this.drag = { kaynak, x: e.clientX, y: e.clientY, tasindi: false, hayalet: null };
  }

  _dragMove(e) {
    const d = this.drag;
    if (!d) return;
    // Kucuk titremeler surukleme sayilmaz - yoksa her tiklama sürüklemeye doner
    if (!d.tasindi) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      d.tasindi = true;
      d.hayalet = this._hayaletYap(this._itemAt(d.kaynak));
    }
    if (!d.hayalet) return;
    d.hayalet.style.left = `${e.clientX}px`;
    d.hayalet.style.top = `${e.clientY}px`;
    this._vurgula(this._hedefBul(e));
  }

  _dragEnd(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this._vurgula(null);
    d.hayalet?.remove();

    /* Surukleme olmadiysa bu bir TIKLAMADIR.
     * Sandik/les slotunun KENDI onclick'i var (miktar sorar); burada bir
     * de kullan/kusan calistirmak iki is birden yapardi. */
    if (!d.tasindi) {
      if (d.kaynak.kind !== 'storage') this._slotTikla(d.kaynak);
      return;
    }

    const hedef = this._hedefBul(e);
    if (!hedef) return;                          // bosluga birakildi: bir sey olmaz

    const hedefIndex = hedef.dataset.slot !== undefined ? Number(hedef.dataset.slot) : null;
    const hedefEquip = hedef.dataset.equip || null;

    /* SANDIK/LES <-> CANTA SURUKLEME.
     *
     * Tiklamak da calisiyor ama surukleme daha dogal: oyuncu esyayi
     * "cantasina cekiyor". Hedef hangi izgarada oldugundan anlasilir
     * (data-storage / data-slot), yon de oradan cikar.
     *
     * Surukleyerek tasimada miktar SORULMAZ - surukleme zaten bilincli
     * bir jest. Miktar secmek isteyen tiklar. */
    const hedefStorage = hedef.dataset.storage !== undefined ? Number(hedef.dataset.storage) : null;

    if (d.kaynak.kind === 'storage') {
      // Lesten/sandiktan cantaya - hedef canta izgarasi olmali
      if (hedefIndex !== null) {
        const kay = this._itemAt(d.kaynak);
        if (kay) this.net.send(C2S.STORAGE_MOVE, {
          targetId: this.storage.targetId, dir: 'out', slot: d.kaynak.index, qty: kay.qty,
        });
      }
      return;
    }
    if (d.kaynak.kind === 'inv' && hedefStorage !== null) {
      // Cantadan sandiga. Les TEK YONLU - oraya birakilmaz.
      if (this.storage && !this.storage.readOnly) {
        const kay = this._itemAt(d.kaynak);
        if (kay) this.net.send(C2S.STORAGE_MOVE, {
          targetId: this.storage.targetId, dir: 'in', slot: d.kaynak.index, qty: kay.qty,
        });
      }
      return;
    }

    if (d.kaynak.kind === 'inv' && hedefIndex !== null) {
      if (hedefIndex !== d.kaynak.index) this.net.send(C2S.MOVE_ITEM, { from: d.kaynak.index, to: hedefIndex });
    } else if (d.kaynak.kind === 'inv' && hedefEquip) {
      // Hangi slota gidecegine SUNUCU karar verir (esyanin kendi slotu)
      this.net.send(C2S.EQUIP, { slot: d.kaynak.index });
    } else if (d.kaynak.kind === 'equip' && hedefIndex !== null) {
      this.net.send(C2S.UNEQUIP, { equipSlot: d.kaynak.slot });
    }
  }

  _dragCancel() {
    this.drag?.hayalet?.remove();
    this.drag = null;
    this._vurgula(null);
  }

  _hedefBul(e) {
    const alt = document.elementFromPoint(e.clientX, e.clientY);
    const slot = alt?.closest('[data-slot], [data-equip], [data-storage]');
    if (!slot) return null;
    if (slot.classList.contains('locked')) return null;    // kilitli slota birakilamaz
    return slot;
  }

  _vurgula(node) {
    if (this._vurgulu === node) return;
    this._vurgulu?.classList.remove('drag-over');
    this._vurgulu = node;
    node?.classList.add('drag-over');
  }

  /** Imlecin altinda giden ikon - "tut-cek" hissi bundan geliyor. */
  _hayaletYap(s) {
    if (!s) return null;
    const g = el('div', 'drag-ghost');
    applyItemIcon(g, itemIcon(s.item), 40);
    document.body.appendChild(g);
    return g;
  }

  _slotTikla(kaynak) {
    if (kaynak.kind === 'inv') {
      if (this.inventory.slots[kaynak.index]) this.net.send(C2S.USE_ITEM, { slot: kaynak.index });
    } else if (this.inventory.equip[kaynak.slot]) {
      this.net.send(C2S.UNEQUIP, { equipSlot: kaynak.slot });
    }
  }

  setInventory(inv) {
    // Sandik acikken cantadan esya tasidiysan alt izgara da guncellenmeli
    if (this.storage && !this.elStorage.classList.contains('hidden')) queueMicrotask(() => this.renderStorage());
    if (this.stall && !this.elStall.classList.contains('hidden')) queueMicrotask(() => this.renderStall());
    this.inventory = inv;
    if (!this.elInv.classList.contains('hidden')) this.renderInventory();
    if (!this.elCraft.classList.contains('hidden')) this.renderRecipes();
    /* DUKKAN da cantaya bakiyor: "Sat (5)" dugmesindeki sayi, satirin
     * tiklanabilir olup olmadigi ve kalite rengi envanterden okunuyor.
     * Bu listede olmadigi icin satistan sonra sayi oldugu gibi kaliyordu -
     * panel kapanip acilinca duzeliyordu, yani veri degil GORUNUM eskiydi. */
    if (this.shop && !this.elShop.classList.contains('hidden')) this.renderShop();
  }

  renderInventory() {
    /**
     * Sirt cantasi olmadan acilmayan slotlar KILITLI cizilir; birkac tanesi
     * gorunur kalir ki oyuncu "canta takarsam burasi acilir" desin.
     */
    const usable = this.inventory.usable ?? INVENTORY_SLOTS;
    const gorunur = Math.min(MAX_INVENTORY_SLOTS, usable + 6);

    [...this.invSlots.children].forEach((slot, i) => {
      slot.style.display = i < gorunur ? '' : 'none';
      const kilitli = i >= usable;
      slot.classList.toggle('locked', kilitli);

      const s = this.inventory.slots[i];
      const icon = slot.querySelector('.icon');
      const qty = slot.querySelector('.qty');
      if (kilitli) {
        icon.style.backgroundImage = 'none';
        qty.textContent = '';
        slot.title = 'Sırt çantası kuşanırsan bu slot açılır';
        return;
      }
      if (!s) {
        icon.style.backgroundImage = 'none';
        qty.textContent = '';
        slot.title = '';
        boyaKalite(slot, null);
        return;
      }
      applyItemIcon(icon, itemIcon(s.item), 32);
      icon.style.position = 'absolute'; icon.style.left = '6px'; icon.style.top = '6px';
      qty.textContent = s.qty > 1 ? String(s.qty) : '';
      ipucuBagla(slot, s);
      boyaKalite(slot, s.q);
    });

    [...this.equipSlots.children].forEach((slot) => {
      const e = this.inventory.equip[slot.dataset.equip];
      const icon = slot.querySelector('.icon');
      if (!e) { icon.style.backgroundImage = 'none'; slot.title = 'Boş'; boyaKalite(slot, null); return; }
      applyItemIcon(icon, itemIcon(e.item), 32);
      icon.style.position = 'absolute'; icon.style.left = '6px'; icon.style.top = '6px';
      ipucuBagla(slot, e);
      boyaKalite(slot, e.q);
    });

    const over = this.inventory.weight > this.inventory.maxWeight;
    const dolu = this.inventory.slots.filter(Boolean).length;
    this.weightEl.innerHTML = '';
    this.weightEl.append(
      el('div', null, `Ağırlık: ${this.inventory.weight} / ${this.inventory.maxWeight}`),
      el('div', 'weight-slots', `Slot: ${dolu} / ${usable}`),
    );
    this.weightEl.classList.toggle('over', over);
  }

  /* ======================================================================
   * KARAKTER PENCERESI  (BLOK C)
   *
   * Buradaki hicbir sayi istemcide HESAPLANMAZ. Sunucu shared/stats.js ile
   * hesaplar, STATS paketiyle yollar, burasi sadece cizer.
   * ====================================================================== */

  _buildCharacter() {
    const box = $('#char-vitals');
    box.innerHTML = '';
    this._vitalRows = {};
    for (const [anahtar, etiket, sinif] of [['hp', 'Can', 'hp'], ['st', 'Takat', 'st'], ['hu', 'Enerji', 'hu']]) {
      const row = el('div', 'bar-row');
      const bar = el('div', 'bar');
      const fill = el('i', `fill ${sinif}`);
      bar.appendChild(fill);
      const num = el('span', 'bar-num', '');
      row.append(el('span', 'bar-label', etiket), bar, num);
      box.appendChild(row);
      this._vitalRows[anahtar] = { fill, num };
    }
    this._effectRows = [];
  }

  setStats(m) {
    this.stats = m;
    if (!this.elChar.classList.contains('hidden')) this.renderCharacter();
  }

  /** SELF paketinden gelen anlik can/takat/aclik (saniyede 10 kez gelir). */
  setVitals(s) {
    this.vitals = s;
    if (!this.elChar.classList.contains('hidden')) this.renderVitals();
  }

  renderCharacter() {
    const m = this.stats;
    if (!m) return;
    const s = m.stats;

    $('#char-name').textContent = m.name || '-';
    this.renderVitals();
    this._renderDoll(m.layers || []);

    const grid = $('#char-stats');
    grid.innerHTML = '';
    const satir = (ad, deger, ipucu = '') => {
      const row = el('div', 'stat-row');
      row.append(el('span', 'stat-name', ad), el('span', 'stat-val', String(deger)));
      if (ipucu) row.title = ipucu;
      grid.appendChild(row);
    };
    const yuzde = (v) => `${v > 0 ? '+' : ''}%${Math.round(v)}`;

    satir('Taşıma', `${s.weight} / ${s.maxWeight} kg`, 'Kapasiteyi aşarsan yavaşlarsın.');
    satir(STAT_LABELS.damage, s.physicalDamage,
      'Silah + o silahın uğraş seviyesi. Çiftçilik seviyesi savaşta ise yaramaz.');
    satir(STAT_LABELS.magicDamage, s.magicDamage, 'Asa/büyü eşyası + Büyü uğraşı.');
    satir('Vuruş aralığı', `${(s.attackMs / 1000).toFixed(1)} sn`);
    satir(STAT_LABELS.armor, s.armor, 'Gelen fiziksel hasarı azaltır.');
    satir(STAT_LABELS.magicResist, s.magicResist);
    satir(STAT_LABELS.gatherSpeed, yuzde(s.gatherSpeed), 'Ekipman ve etkilerden gelen toplama hızı.');
    satir(STAT_LABELS.craftSpeed, yuzde(s.craftSpeed));
    satir(STAT_LABELS.craftQuality, yuzde(s.craftQuality));
    satir(STAT_LABELS.moveSpeed, yuzde(s.moveSpeed));
    satir('Akçe', m.coins ?? 0);
    satir('Oynama süresi', sureMetni(m.playtimeMs ?? 0));

    this._renderEffects(s.effects || []);
  }

  renderVitals() {
    if (!this._vitalRows) return;
    const s = this.stats?.stats;
    const v = this.vitals;
    const cift = {
      hp: [v?.hp ?? this.stats?.hp ?? 0, v?.mhp ?? s?.maxHp ?? 100],
      st: [v?.st ?? this.stats?.stamina ?? 0, v?.mst ?? s?.maxStamina ?? 100],
      hu: [v?.hu ?? this.stats?.hunger ?? 0, v?.mhu ?? s?.maxHunger ?? 100],
    };
    for (const [anahtar, [deger, max]] of Object.entries(cift)) {
      const row = this._vitalRows[anahtar];
      if (!row) continue;
      row.fill.style.width = `${max ? Math.max(0, Math.min(1, deger / max)) * 100 : 0}%`;
      row.num.textContent = `${Math.round(deger)} / ${Math.round(max)}`;
    }
    // Etki sayaclarini da tazele (panel acikken saniyede 10 kez gelir)
    const simdi = Date.now() + (this.net.serverTimeOffset || 0);
    for (const r of this._effectRows || []) {
      if (r.endsAt) r.time.textContent = kalanSure(r.endsAt - simdi);
    }
  }

  _renderEffects(list) {
    const box = $('#char-effects');
    box.innerHTML = '';
    this._effectRows = [];
    if (!list.length) {
      box.appendChild(el('p', 'panel-hint', 'Su an aktif bir etki yok. Yemek ve iksirler buraya düşer.'));
      return;
    }
    const simdi = Date.now() + (this.net.serverTimeOffset || 0);
    for (const e of list) {
      const row = el('div', `effect ${e.kind === 'debuff' ? 'bad' : 'good'}`);
      row.appendChild(el('span', 'effect-name', e.name || e.id));
      const ozet = e.note || Object.entries(e.stats || {})
        .filter(([, v]) => v)
        .map(([k, v]) => `${STAT_LABELS[k] || k} ${v > 0 ? '+' : ''}${v}`)
        .join(', ');
      row.appendChild(el('span', 'effect-note', ozet));
      const time = el('span', 'effect-time', e.endsAt ? kalanSure(e.endsAt - simdi) : 'surekli');
      row.appendChild(time);
      box.appendChild(row);
      this._effectRows.push({ time, endsAt: e.endsAt });
    }
  }

  /** Kusanilan hali - katmanlar sunucudan gelir, cizim PNG'den. */
  async _renderDoll(layerNames) {
    const cv = $('#char-doll');
    if (!cv || !layerNames.length) return;
    const images = [];
    for (const n of layerNames) {
      try { images.push(await loadImage(PATHS.character(n))); } catch { /* eksik PNG */ }
    }
    if (!images.length) return;
    const cell = images[0].width / FRAMES_PER_DIR;
    const kat = Math.max(1, Math.floor(96 / cell));
    if (cv.width !== cell * kat) { cv.width = cv.height = cell * kat; }
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const im of images) {
      const c = im.width / FRAMES_PER_DIR;
      g.drawImage(im, 0, 0, c, c, 0, 0, cv.width, cv.height);
    }
  }

  /* ======================================================================
   * UGRASLAR
   * ====================================================================== */

  _buildSkills() {
    this.skillList.innerHTML = '';
    const groups = {};
    for (const s of Data.skillList) (groups[s.category] ||= []).push(s);

    this.skillRows = {};
    for (const [cat, list] of Object.entries(groups)) {
      const g = el('div', 'skill-group');
      g.appendChild(el('h3', null, SKILL_CATEGORY_NAMES[cat] || cat));
      for (const def of list) {
        const row = el('div', 'skill-row');
        const nm = el('span', 'nm', def.name);
        const lv = el('span', 'lv', '1');
        const track = el('div', 'track');
        const fill = el('i');
        track.appendChild(fill);
        const xp = el('span', 'xp', '0 / 0');
        row.append(nm, lv, track, xp);
        g.appendChild(row);
        /* IPUCU KUTUSU - 'title' yerine kendi kutumuz. Pasiflerin degerini
         * ve tavanini yazmak icin bicimlenmis bir alan gerekiyor; tarayici
         * ipucu metni tek satirlik duz yazidir. */
        row.addEventListener('mouseenter', (ev) => this._skillTipShow(def, ev));
        row.addEventListener('mousemove', (ev) => this._skillTipMove(ev));
        row.addEventListener('mouseleave', () => this._skillTipHide());
        this.skillRows[def.id] = { lv, fill, xp, row };
      }
      this.skillList.appendChild(g);
    }
  }

  setSkills(lines) {
    this.skills = lines;
    if (!this.elSkills.classList.contains('hidden')) this.renderSkills();
  }

  renderSkills() {
    for (const [id, row] of Object.entries(this.skillRows)) {
      const s = this.skills[id];
      if (!s) continue;
      row.lv.textContent = String(s.level);
      const pct = s.need ? (s.into / s.need) * 100 : 100;
      row.fill.style.width = `${pct}%`;
      row.xp.textContent = s.need ? `${s.into} / ${s.need}` : 'ustat';
    }
  }

  /* --- Ugras ipucu ------------------------------------------------------ */

  _skillTipShow(def, ev) {
    const tip = $('#skill-tip');
    const s = this.skills[def.id];
    tip.innerHTML = '';
    tip.appendChild(el('h4', null, def.name));
    if (def.desc) tip.appendChild(el('div', 'tip-desc', def.desc));

    const pasifler = s?.passives || [];
    if (!pasifler.length) {
      tip.appendChild(el('div', 'tip-none', 'Bu uğraşın pasifi yok.'));
    } else {
      for (const p of pasifler) {
        const satir = el('div', 'tip-passive');
        satir.appendChild(el('span', null, p.name));
        /* SADECE SU ANKI DEGER. Tavani gostermek "daha ne kazanacagim"i
         * soylerdi ama oyunun sirrini da acardi: oyuncu pasifin nereye
         * varacagini bilmeden yukselmeli. */
        satir.appendChild(el('b', null, p.display));
        tip.appendChild(satir);
        if (p.desc) tip.appendChild(el('div', 'tip-passive-desc', p.desc));
      }
    }
    tip.classList.remove('hidden');
    this._skillTipMove(ev);
  }

  _skillTipMove(ev) {
    const tip = $('#skill-tip');
    if (tip.classList.contains('hidden')) return;
    // Ekran disina tasmasin - sag ve alt kenarda tarafi degistirir
    const r = tip.getBoundingClientRect();
    const x = Math.min(ev.clientX + 14, innerWidth - r.width - 8);
    const y = Math.min(ev.clientY + 14, innerHeight - r.height - 8);
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }

  _skillTipHide() { $('#skill-tip').classList.add('hidden'); }

  /* ======================================================================
   * URETIM
   * ====================================================================== */

  setNearStation(station) {
    const changed = (this.nearStation?.station || null) !== (station?.station || null);
    this.nearStation = station;
    this.craftStation.textContent = station ? `Yakındaki: ${station.name}` : 'Elde yapılabilenler';
    if (changed && !this.elCraft.classList.contains('hidden')) this.renderRecipes();
  }

  countOf(itemId) {
    let n = 0;
    for (const s of this.inventory.slots) if (s && s.item === itemId) n += s.qty;
    return n;
  }

  renderRecipes() {
    const q = this.craftSearch.value.trim().toLowerCase();
    const stationKey = this.nearStation?.station || null;
    this.recipeList.innerHTML = '';

    const list = Data.recipeList
      .filter((r) => !r.station || r.station === stationKey)
      .filter((r) => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => (a.reqLevel ?? 1) - (b.reqLevel ?? 1));

    if (!list.length) {
      this.recipeList.appendChild(el('p', 'panel-hint',
        stationKey ? 'Bu istasyonda gösterilecek tarif yok.' : 'Elde yapabileceğin bir şey yok. Bir tezgâh/ocak bul.'));
      return;
    }

    for (const r of list) {
      const lvl = this.skills[r.skill]?.level ?? 1;
      const levelOk = lvl >= (r.reqLevel ?? 1);
      const haveAll = (r.inputs || []).every((i) => this.countOf(i.item) >= i.qty);

      const row = el('div', `recipe${levelOk ? '' : ' locked'}`);
      const out = r.outputs?.[0];
      const icon = el('div', 'out-icon');
      if (out) applyItemIcon(icon, itemIcon(out.item), 32);
      /* URETMEDEN ONCE NE CIKACAGINI GOR: tarif satiri malzemeyi ve sureyi
       * yaziyor ama CIKAN ESYANIN statlarini yazmiyordu. "Demir Kilic yapayim
       * mi" sorusunun cevabi hasar sayisidir. Kutu takili silahla da
       * karsilastirir. Kalite burada VARSAYILAN gosterilir - ne cikacagi
       * zar atilana kadar belli degil, satirdaki iscilik yuzdeleri onu
       * ayrica soyluyor. */
      if (out) ipucuBagla(icon, { item: out.item, qty: out.qty ?? 1 });
      row.appendChild(icon);

      const body = el('div', 'body');
      body.appendChild(el('div', 'title', `${r.name}${out && out.qty > 1 ? ` x${out.qty}` : ''}`));
      const skillName = Data.skills[r.skill]?.name ?? r.skill;
      // Istasyon ucreti (BLOK D): sehirdeki ortak tezgah bedava degil
      const istasyonDef = r.station
        ? Object.values(Data.stations).find((s) => s.station === r.station) : null;
      const ucret = istasyonDef?.fee ?? 0;
      body.appendChild(el('div', 'meta',
        `${skillName} sv.${r.reqLevel ?? 1}${levelOk ? '' : ` (senin: ${lvl})`}` +
        `${r.station ? ` · ${r.station}` : ' · elde'} · ${(r.timeMs / 1000).toFixed(1)} sn` +
        `${ucret > 0 ? ` · ${ucret} akçe` : ''}`));

      /* KALITE ONIZLEMESI (BLOK D)
       * Zari sunucu atar; burasi sadece "bu seviyede ne cikar" diye gosterir.
       * Ayni formul iki tarafta da calisir (shared/quality.js). */
      const cikti = out && Data.items[out.item];
      if (cikti && hasQuality(cikti)) {
        const ustalik = masteryScore(lvl, r.reqLevel ?? 1, this.stats?.stats?.craftQuality ?? 0);
        const sans = qualityChances(Data.qualityTiers, ustalik)
          .filter((t) => t.pct >= 0.5 && t.id !== Data.qualityDefault);
        if (sans.length) {
          const kutu = el('div', 'quality-line');
          kutu.appendChild(el('span', 'quality-label', 'İşçilik:'));
          for (const t of sans) {
            const s = el('span', 'quality-chance', `%${Math.round(t.pct)} ${t.name}`);
            const renk = qualityColor(t.id);
            if (renk) s.style.color = renk;
            kutu.appendChild(s);
          }
          body.appendChild(kutu);
        }
      }

      const ing = el('div', 'ing');
      if (!r.inputs?.length) ing.appendChild(el('span', 'ok', 'malzeme gerekmez'));
      (r.inputs || []).forEach((i, idx) => {
        const have = this.countOf(i.item);
        const span = el('span', have >= i.qty ? 'ok' : 'missing', `${itemName(i.item)} ${have}/${i.qty}`);
        if (idx) ing.appendChild(document.createTextNode(' · '));
        ing.appendChild(span);
      });
      body.appendChild(ing);
      row.appendChild(body);

      if (levelOk && haveAll) {
        row.addEventListener('click', () => this.net.send(C2S.CRAFT, { recipeId: r.id }));
      } else {
        row.classList.add('locked');
        row.title = levelOk ? 'Malzemen eksik' : 'Uğraş seviyen yetersiz';
      }
      this.recipeList.appendChild(row);
    }
  }

  /* ======================================================================
   * DIYALOG
   * ====================================================================== */

  showDialog(m) {
    if (!m.node) { this.close('dialog'); return; }
    $('#dialog-name').textContent = m.name || 'Konuşma';
    $('#dialog-text').textContent = m.node.text || '';
    const opts = $('#dialog-options');
    opts.innerHTML = '';
    (m.node.options || []).forEach((o, i) => {
      const b = el('button', null, o.text);
      b.addEventListener('click', () => {
        if (!o.goto && !o.action) { this.close('dialog'); return; }
        this.net.send(C2S.DIALOG, { npcId: m.npcId, option: i });
      });
      opts.appendChild(b);
    });
    this.open('dialog');
  }

  /* ======================================================================
   * DUKKAN  (BLOK D: idare sadece TIER 1 alip satar)
   * ====================================================================== */

  showShop(m) {
    this.shop = m;
    this.shopTab = (m.sells || []).length ? 'sells' : 'buys';
    $('#shop-name').textContent = m.name || 'Dükkân';
    this.open('shop');
  }

  renderShop() {
    if (!this.shop) return;
    const list = $('#shop-list');
    list.innerHTML = '';

    // Sekmeler
    for (const b of $$('#panel-shop .shop-tabs button')) {
      b.classList.toggle('on', b.dataset.tab === this.shopTab);
      b.onclick = () => { this.shopTab = b.dataset.tab; this.renderShop(); };
    }

    const satir = (itemId, fiyat, sagYazi, onClick, alinabilir, q = null) => {
      const row = el('div', 'shop-row');
      const ic = el('div', 'shop-icon');
      applyItemIcon(ic, itemIcon(itemId), 32);
      if (qualityColor(q)) ic.style.boxShadow = `inset 0 0 0 2px ${qualityColor(q)}`;
      row.appendChild(ic);
      /* SATIN ALMADAN ONCE NE ALDIGINI GOR. Dukkan satiri sadece ad ve fiyat
       * yaziyordu: kilicin hasari, zirhin degeri, aletin gucu ancak esya
       * cantaya girdikten sonra gorunuyordu. Kutu ustelik TAKILI olanla
       * karsilastirma da yapiyor - "bu kilic elimdekinden iyi mi" sorusunun
       * cevabi tezgahin basinda verilmeli. */
      ipucuBagla(row, { item: itemId, qty: 1, q });
      const ad = el('div', 'shop-text');
      const baslik = el('div', 'shop-item', qualityName(itemId, q));
      if (qualityColor(q)) baslik.style.color = qualityColor(q);
      ad.appendChild(baslik);
      ad.appendChild(el('div', 'shop-price', `${fiyat} akçe`));
      row.appendChild(ad);
      const btn = el('button', 'shop-btn', sagYazi);
      btn.disabled = !alinabilir;
      btn.onclick = onClick;
      row.appendChild(btn);
      list.appendChild(row);
    };

    const sat = (slot, item, adet, e) => this.miktarSor(
      { baslik: 'Kaç tane satılsın?', item, max: adet, shift: e?.shiftKey },
      (n) => this.net.send(C2S.SELL, { npcId: this.shop.npcId, slot, qty: n }),
    );

    if (this.shopTab === 'sells') {
      for (const s of this.shop.sells || []) {
        satir(s.item, s.price, 'Al', (e) => {
          /* Kac tane alacagini sor. Ust sinir CANTANDAKI AKCE - alamayacagin
           * bir sayiyi surgude gostermek bos umut olurdu. */
          const akce = this.hud.coinCount ?? 0;
          const alabilir = Math.max(1, Math.min(MAX_TRADE_QTY, Math.floor(akce / Math.max(1, s.price))));
          this.miktarSor({ baslik: 'Kaç tane alınsın?', item: s.item, max: alabilir, varsayilan: 1, shift: e?.shiftKey },
            (n) => this.net.send(C2S.BUY, { npcId: this.shop.npcId, item: s.item, qty: n }));
        }, true);
      }
      if (!(this.shop.sells || []).length) list.appendChild(el('p', 'panel-hint', 'Satılık bir şey yok.'));
    } else if (this.shop.buysAny) {
      /* HER SEYI ALAN DUKKAN (gezgin tuccar): satirlar her cizimde CANTADAN. Pencere acikken
       * gelen mal gorunur, biten malin satiri kalkar. Ayni maldan ayni kalitede tek satir. */
      const gorulen = new Set();
      this.inventory.slots.forEach((s, slot) => {
        const def = s && Data.items[s.item];
        if (!npcTakesAny(def) || gorulen.has(stackKey(s.item, s))) return;
        gorulen.add(stackKey(s.item, s));
        satir(s.item, npcBuyPriceOf(def, Data.qualityTiers, s.q), `Sat (${s.qty})`, (e) => sat(slot, s.item, s.qty, e), true, s.q);
      });
      if (!gorulen.size) list.appendChild(el('p', 'panel-hint', 'Çantanda satacak bir şey yok.'));
    } else {
      // Alinan mallar: cantanda olani goster, yoksa gri
      for (const b of this.shop.buys || []) {
        const slot = this.inventory.slots.findIndex((sl) => sl && sl.item === b.item);
        const adet = slot >= 0 ? this.inventory.slots[slot].qty : 0;
        // b.price siradan malin YUVARLANMIS fiyati: kaliteyle carpilirsa odenenden sapar. Sunucunun hesabi cagrilir
        const q = slot >= 0 ? this.inventory.slots[slot].q : null;
        satir(b.item, npcBuyPriceOf(Data.items[b.item], Data.qualityTiers, q), adet ? `Sat (${adet})` : 'Yok', (e) => {
          if (slot >= 0) sat(slot, b.item, adet, e);
        }, adet > 0, q);
      }
      if (!(this.shop.buys || []).length) list.appendChild(el('p', 'panel-hint', 'Burada bir şey alınmıyor.'));
    }
  }

  /* ======================================================================
   * ULASIM  (BLOK B: tek tip istasyon, iki hat - fark menudeki resimde)
   * ====================================================================== */

  showTravel(m) {
    this.travel = m;
    // Once dolu olan hatti sec: tek duraklı bir sahnede sehir ici bos olabilir
    const dolu = (m.lines || []).find((l) => l.stops.length);
    this.travelTab = (dolu || m.lines?.[0])?.id ?? null;
    $('#travel-name').textContent = m.name || 'İstasyon';
    this.open('travel');
  }

  renderTravel() {
    if (!this.travel) return;
    const tabs = $('#travel-tabs');
    const list = $('#travel-list');
    tabs.innerHTML = '';
    list.innerHTML = '';

    for (const line of this.travel.lines || []) {
      const b = el('button', line.id === this.travelTab ? 'on' : null, line.name);
      b.onclick = () => { this.travelTab = line.id; this.renderTravel(); };
      tabs.appendChild(b);
    }

    const line = (this.travel.lines || []).find((l) => l.id === this.travelTab);
    if (!line) return;

    // ISTASYON AYNI, RESIM DEGISIR - tasarim karari boyle
    $('#travel-image').src = `/assets/sprites/${line.image}`;
    $('#travel-note').textContent = line.note || '';

    if (!line.stops.length) {
      list.appendChild(el('p', 'panel-hint', 'Bu hatta sefer yok.'));
      return;
    }

    for (const st of line.stops) {
      const row = el('div', 'shop-row');
      const ad = el('div', 'shop-text');
      ad.appendChild(el('div', 'shop-item', st.name));
      ad.appendChild(el('div', 'shop-price', st.where ? `${st.where} · ${st.price} akçe` : `${st.price} akçe`));
      row.appendChild(ad);
      const btn = el('button', 'shop-btn', 'Git');
      btn.disabled = this.travel.coins < st.price;
      btn.onclick = () => {
        this.net.send(C2S.TRAVEL, { stationId: this.travel.stationId, stopId: st.stopId });
        this.close('travel');
      };
      row.appendChild(btn);
      list.appendChild(row);
    }
  }
  /* ======================================================================
   * TAPU MASASI  (BLOK E1)
   *
   * "Bedel: sehir merkezinden tek seferlik, dusuk ucret. Sart: en az bir
   *  skill line'da belirli seviye + belirli oynama suresi."
   *
   * Buradaki hicbir sayi ISTEMCIDE hesaplanmaz: fiyat da, sartlar da, hangi
   * parselin bos oldugu da sunucudan gelir. Panel sadece gosterir ve
   * "su parseli istiyorum" der.
   * ====================================================================== */

  showLandOffice(m) {
    this.land = m;
    // Once bos parseli olan bolgeyi sec
    const dolu = (m.regions || []).find((r) => r.free > 0);
    this.landTab = (dolu || m.regions?.[0])?.sceneId ?? null;
    $('#land-name').textContent = m.name || 'Tapu Masası';
    this.open('land');
  }

  renderLandOffice() {
    if (!this.land) return;
    const m = this.land;
    const durum = $('#land-status');
    const tabs = $('#land-tabs');
    const list = $('#land-list');
    durum.innerHTML = '';
    tabs.innerHTML = '';
    list.innerHTML = '';

    /* --- Zaten arazin varsa: liste degil, arazinin adresi ---------------- */
    if (m.mine) {
      durum.appendChild(el('div', 'land-mine',
        `Arazin: ${m.mine.sceneName} — ${m.mine.key} (${m.mine.w}x${m.mine.h} tile)`));

      /* AIDAT - memura gelen oyuncunun ILK gormesi gereken sey bu.
       * Arazisi yikintiya dustuyse "geri alma" ayri bir ekran degil: ayni
       * satirda odeyip kurtariyor. */
      const u = m.mine.upkeep;
      if (u) {
        const yikik = u.status === 'derelict';
        durum.appendChild(el('div', yikik ? 'rental-warn' : 'rental-ok',
          yikik
            ? `ARAZİN YIKINTIDA — aidat ödenmedi. Kilitler tutmuyor, yapıların yıkık ve yağmalanabilir. `
              + `${sureMetni(u.loseIn ?? 0)} içinde ödemezsen arazi elinden gider.`
            : `Aidat: ${u.perPeriod} akçe · bir sonraki ödeme ${sureMetni(u.dueIn ?? 0)} sonra`));

        const btn = el('button', 'shop-btn wide',
          yikik ? `Arazini kurtar — ${u.cost} akçe (${u.perPeriod} aidat + ${u.penalty} gecikme)`
                : `Aidatı öde — ${u.cost} akçe`);
        btn.disabled = (m.coins ?? 0) < u.cost;
        btn.onclick = () => this.net.send(C2S.PLOT_UPKEEP, {});
        durum.appendChild(btn);

        if (yikik) {
          list.appendChild(el('p', 'panel-hint',
            'Aidatı ödemek araziyi kurtarır ama YIKIKLARI ONARMAZ - yapılarını tek tek, '
            + 'malzemeyle onarman gerekir. Arazi elinden giderse yıkıklar yerinde kalır '
            + 'ama yeni sahip onları tamir edemez, söküp kendi düzenini kurar.'));
        }
      }

      list.appendChild(el('p', 'panel-hint',
        'Her oyuncuya bir arazi. Yenisini almak için önce bundan vazgeçmen gerekir.'));
      return;
    }

    /* --- Sartlar: neyi tuttun, neyi tutmadin ---------------------------- */
    const satir = (etiket, deger, tamam) => {
      const row = el('div', tamam ? 'land-req ok' : 'land-req');
      row.appendChild(el('span', 'land-req-mark', tamam ? '✓' : '·'));
      row.appendChild(el('span', 'land-req-text', etiket));
      row.appendChild(el('span', 'land-req-val', deger));
      durum.appendChild(row);
    };

    const pr = m.progress || {};
    const rq = m.requires || {};
    satir(
      `Bir uğraşta seviye ${rq.anySkillLevel}`,
      pr.bestSkillName ? `${pr.bestSkillName} sv.${pr.bestLevel}` : `sv.${pr.bestLevel ?? 1}`,
      !m.missing.includes('level'),
    );
    satir(`${rq.playtimeMin} dakika oynama`, `${pr.playtimeMin ?? 0} dk`, !m.missing.includes('playtime'));
    satir(`Bedel ${m.price} akçe`, `${m.coins} akçe`, !m.missing.includes('coins'));

    /* --- Bolge sekmeleri ------------------------------------------------ */
    for (const r of m.regions || []) {
      const b = el('button', r.sceneId === this.landTab ? 'on' : null, `${r.name} (${r.free})`);
      b.onclick = () => { this.landTab = r.sceneId; this.renderLandOffice(); };
      tabs.appendChild(b);
    }

    const bolge = (m.regions || []).find((r) => r.sceneId === this.landTab);
    if (!bolge) { list.appendChild(el('p', 'panel-hint', 'Su an satılık arazi yok.')); return; }
    if (!bolge.plots.length) {
      list.appendChild(el('p', 'panel-hint', `${bolge.name} bölgesinde boş arazi kalmamış.`));
      return;
    }

    for (const p of bolge.plots) {
      const row = el('div', 'shop-row');
      const ad = el('div', 'shop-text');
      ad.appendChild(el('div', 'shop-item', p.key));
      ad.appendChild(el('div', 'shop-price', `${bolge.name} · ${p.tileX}, ${p.tileY}`));
      row.appendChild(ad);
      const btn = el('button', 'shop-btn', `Al (${m.price})`);
      btn.disabled = !m.ok;
      btn.onclick = () => this.net.send(C2S.PLOT_CLAIM, { sceneId: bolge.sceneId, plotKey: p.key });
      row.appendChild(btn);
      list.appendChild(row);
    }

    if (bolge.free > bolge.plots.length) {
      list.appendChild(el('p', 'panel-hint',
        `${bolge.free} boş araziden ilk ${bolge.plots.length} tanesi listelendi.`));
    }
  }

  /* ======================================================================
   * INSA  (BLOK E2 - arazi ici sandbox)
   *
   * "Ici tamamen SANDBOX: ev, tarla, agil, craft istasyonu, stand, dekor."
   *
   * Panel sadece SECER. Nereye kurulacagini fare belirler (main.js
   * yerlestirme modu), kurulup kurulamayacagina SUNUCU karar verir.
   * ====================================================================== */

  /**
   * Sunucunun CEVABI geldi - paneli ciz.
   *
   * BURADA open('build') CAGIRILAMAZ. refresh('build') menuyu sunucudan
   * ISTIYOR ve cevap buraya donuyor; cevap yeniden acmaya kalkinca istek ile
   * cevap birbirini besliyor ve dongu hic durmuyordu. Iki ayri sikayet ayni
   * kokten geliyordu:
   *   - kapatma dugmesi ise yaramiyor gorunuyordu (panel bir sonraki cevapta
   *     hemen geri aciliyordu),
   *   - istemci saniyede 60 mesaj butcesini asip "Cok fazla istek" yiyordu.
   *
   * ISTEMEK ile CIZMEK ayri isler: istegi kullanicinin acma eylemi baslatir
   * (B tusu, HUD dugmesi) ve panel o anda zaten gorunur olur; cevabin isi
   * sadece icini doldurmak.
   *
   * Gorunurluk kontrolu bir seyi daha halleder: cevap yoldayken kullanici
   * paneli kapattiysa cevap onu geri ACMAZ.
   */
  showBuildMenu(m) {
    this.build = m;
    if (!this.buildTab || !(m.objects || []).some((o) => o.category === this.buildTab)) {
      this.buildTab = m.objects?.[0]?.category ?? null;
    }
    if (!this.elBuild.classList.contains('hidden')) this.renderBuild();
  }

  /** Yerlestirme/sokme modunu main.js kurar; panel sadece gosterir. */
  setBuildMode(mode) {
    this.buildMode = mode;                 // { kind:'place', def } | { kind:'remove' } | null
    if (!this.elBuild.classList.contains('hidden')) this.renderBuild();
  }

  renderBuild() {
    const m = this.build;
    if (!m) {
      // Sunucudan cevap gelmeden: bos pencere yerine ne bekledigimizi soyle
      $('#build-status').innerHTML = '';
      $('#build-tabs').innerHTML = '';
      $('#build-list').innerHTML = '';
      $('#build-list').appendChild(el('p', 'panel-hint', 'İnşa listesi alınıyor...'));
      return;
    }
    const durum = $('#build-status');
    const tabs = $('#build-tabs');
    const list = $('#build-list');
    durum.innerHTML = '';
    tabs.innerHTML = '';
    list.innerHTML = '';

    /* --- Nerede duruyorum? --------------------------------------------- */
    if (!m.onPlot) {
      durum.appendChild(el('div', 'build-warn',
        'Kendi arazinin üzerinde değilsin. Yapı ancak kendi arazine kurulur.'));
    } else {
      durum.appendChild(el('div', 'build-ok',
        `${m.plotKey} · ${m.used}/${m.max} yapı`));
    }

    /* --- Sokme modu ----------------------------------------------------- */
    const sok = el('button', this.buildMode?.kind === 'remove' ? 'build-mode on' : 'build-mode',
      this.buildMode?.kind === 'remove' ? 'Sökme modu AÇIK — çık' : 'Sök');
    sok.disabled = !m.onPlot;
    sok.onclick = () => this.onBuildMode?.(this.buildMode?.kind === 'remove' ? null : { kind: 'remove' });
    durum.appendChild(sok);

    /* --- Tamir modu (aidat odenmemis arazide yikilan yapilar) ----------- */
    const tamir = el('button', this.buildMode?.kind === 'repair' ? 'build-mode on' : 'build-mode',
      this.buildMode?.kind === 'repair' ? 'Tamir modu AÇIK — çık' : 'Tamir et');
    tamir.disabled = !m.onPlot;
    tamir.onclick = () => this.onBuildMode?.(this.buildMode?.kind === 'repair' ? null : { kind: 'repair' });
    durum.appendChild(tamir);

    if (this.buildMode?.kind === 'place') {
      durum.appendChild(el('div', 'panel-hint',
        this.buildMode.def.kind === 'floor'
          ? `${this.buildMode.def.name} döşeniyor — basılı tutup sürükle, Esc ile vazgeç.`
          : `${this.buildMode.def.name} yerleştiriliyor — tıkla, Esc ile vazgeç.`));
    } else if (this.buildMode?.kind === 'remove') {
      durum.appendChild(el('div', 'panel-hint',
        'Sökmek istediğin yapıya tıkla. Sadece kendi yapılarını sökebilirsin.'));
    } else if (this.buildMode?.kind === 'repair') {
      durum.appendChild(el('div', 'panel-hint',
        'Yıkık yapıya tıkla - inşa malzemesinin yarısıyla onarılır. '
        + 'Araziyi başkası aldıysa yıkıkları onaramaz, sadece sökebilir.'));
    }

    /* --- Kategoriler ---------------------------------------------------- */
    const KAT = { sinir: 'Sınır', uretim: 'Üretim', depo: 'Depo', susleme: 'Süsleme', zemin: 'Zemin' };
    const kategoriler = [...new Set((m.objects || []).map((o) => o.category))];
    for (const k of kategoriler) {
      const b = el('button', k === this.buildTab ? 'on' : null, KAT[k] || k);
      b.onclick = () => { this.buildTab = k; this.renderBuild(); };
      tabs.appendChild(b);
    }

    /* --- Yapilar -------------------------------------------------------- */
    for (const o of (m.objects || []).filter((x) => x.category === this.buildTab)) {
      const row = el('div', 'shop-row');

      const ic = el('div', 'build-icon');
      ic.style.backgroundImage = `url('${PATHS.sprite(o.sprite)}')`;
      row.appendChild(ic);

      const ad = el('div', 'shop-text');
      ad.appendChild(el('div', 'shop-item', o.name));
      const malzeme = (o.cost || [])
        .map((c) => `${c.qty} ${itemName(c.item)}`).join(', ') || 'bedava';
      ad.appendChild(el('div', 'shop-price', malzeme));
      row.appendChild(ad);

      const seviyeYetersiz = o.level < o.reqLevel;
      const btn = el('button', 'shop-btn', seviyeYetersiz ? `sv.${o.reqLevel}` : (o.kind === 'floor' ? 'Döşe' : 'Kur'));
      btn.disabled = !m.onPlot || seviyeYetersiz || !o.afford;
      btn.title = seviyeYetersiz
        ? `${Data.skills[o.skill]?.name ?? o.skill} seviye ${o.reqLevel} gerekli`
        : (!o.afford ? 'Malzemen eksik' : `${o.tiles.w}x${o.tiles.h} tile yer kaplar`);
      btn.onclick = () => this.onBuildMode?.({ kind: 'place', def: Data.buildables[o.id] });
      row.appendChild(btn);
      list.appendChild(row);
    }

    if (!list.children.length) list.appendChild(el('p', 'panel-hint', 'Bu başlıkta yapı yok.'));
  }

  /* ======================================================================
   * SANDIK  (yagmanin hedefi - BLOK E2)
   *
   * Iki izgara: ustte sandik, altta cantan. Tikladigin esya karsi tarafa
   * gecer. Hangi tarafa gecebilecegine SUNUCU karar verir; yabanci birinin
   * sandigina esya KOYULAMAZ, sadece alinabilir.
   * ====================================================================== */

  showStorage(m) {
    /* Les bosaldi: sunucu 'closed' der, pencere kapanir. Bos bir yagma
     * penceresini acik birakmak oyuncuya "hala bir sey var" dedirtirdi. */
    if (m.closed) {
      if (this.storage?.targetId === m.targetId) { this.storage = null; this.close('storage'); }
      return;
    }
    this.storage = m;
    $('#storage-name').textContent = m.mine ? m.name : `${m.name} — ${m.owner || 'yabanci'}`;
    this.open('storage');
  }

  renderStorage() {
    const m = this.storage;
    if (!m) return;

    const ust = $('#storage-slots');
    const alt = $('#storage-bag');
    ust.innerHTML = '';
    alt.innerHTML = '';

    /**
     * @param kaynak  { kind:'storage'|'inv', index } - surukleme icin
     */
    const slotYap = (s, onClick, baslik, kaynak = null) => {
      const d = el('div', 'slot');
      /* HEDEF ISARETI hem dolu hem BOS slotta olmali: esyayi bos bir
       * goze birakmak da gecerli bir hareket. */
      if (kaynak?.kind === 'storage') d.dataset.storage = String(kaynak.index);
      else if (kaynak?.kind === 'inv') d.dataset.slot = String(kaynak.index);
      if (s && kaynak) {
        d.addEventListener('pointerdown', (e) => this._dragStart(e, kaynak));
      }
      if (s) {
        const ic = el('div', 'icon');
        applyItemIcon(ic, itemIcon(s.item), 32);
        ic.style.position = 'absolute';
        ic.style.left = '6px';
        ic.style.top = '6px';
        d.appendChild(ic);
        const q = el('span', 'qty', s.qty > 1 ? String(s.qty) : '');
        d.appendChild(q);
        ipucuBagla(d, s);
        boyaKalite(d, s.q);
        d.onclick = onClick;
        d.classList.add('clickable');
      } else {
        d.title = baslik || '';
      }
      return d;
    };

    // Sandik
    const dolu = m.slots || [];
    for (let i = 0; i < m.size; i++) {
      const s = dolu[i] || null;
      ust.appendChild(slotYap(s, (e) => {
        this.miktarSor({ baslik: 'Kaç tane alınsın?', item: s.item, max: s.qty, shift: e?.shiftKey },
          (n) => this.net.send(C2S.STORAGE_MOVE, { targetId: m.targetId, dir: 'out', slot: i, qty: n }));
      }, 'bos', { kind: 'storage', index: i }));
    }

    // Cantan
    const usable = this.inventory.usable ?? INVENTORY_SLOTS;
    for (let i = 0; i < usable; i++) {
      const s = this.inventory.slots[i] || null;
      alt.appendChild(slotYap(s, (e) => {
        /* TEK YONLU HEDEF (les): icine bir sey konmaz. Sunucu zaten
         * reddediyor ama tiklanabilir gorunmesi yanlis bir soz olurdu. */
        if (m.readOnly) return;
        // Yabancinin sandigina da koyabilirsin - hediye de birakabilirsin, cop de
        this.miktarSor({ baslik: 'Kaç tane konsun?', item: s.item, max: s.qty, shift: e?.shiftKey },
          (n) => this.net.send(C2S.STORAGE_MOVE, { targetId: m.targetId, dir: 'in', slot: i, qty: n }));
      }, 'bos', { kind: 'inv', index: i }));
    }

    $('#storage-hint').textContent = m.readOnly
      ? 'Leşin üzerindekiler. Al ya da bırak - bekleyen leş bir süre sonra çözülür.'
      : m.mine
        ? 'Kapıyı açık bırakırsan içeri giren bu sandığı boşaltabilir - ya da içine bir şeyler bırakabilir.'
        : 'Kapı açık kalmış. İstediğini al, istediğini bırak.';
  }

  /* ======================================================================
   * PAZAR STANDI  (BLOK E3)
   *
   * Tek panel, dort hal - hangisi oldugunu SUNUCU soyler (m.mode):
   *   free : bos, kiralik
   *   own  : kiracisi benim - mal koy, geri al, standi birak
   *   buy  : baskasinin, satici basinda -> satin al
   *   loot : baskasinin, satici YOK -> tezgahtaki mal sahipsiz
   *
   * Fiyati oyuncu yazar ama SUNUCU kirpar. Panel hicbir kurali uygulamaz,
   * sadece niyet gonderir.
   * ====================================================================== */

  showStall(m) {
    this.stall = m;
    $('#stall-name').textContent = m.owner ? `${m.name} — ${m.owner}` : m.name;
    this.open('stall');
  }

  renderStall() {
    const m = this.stall;
    if (!m) return;
    const durum = $('#stall-status');
    const list = $('#stall-list');
    const bag = $('#stall-bag');
    durum.innerHTML = '';
    list.innerHTML = '';
    bag.innerHTML = '';
    $('#stall-bag-title').classList.toggle('hidden', m.mode !== 'own');

    /* --- Ust satir: bu stant ne halde? --------------------------------- */
    if (m.mode === 'free') {
      durum.appendChild(el('div', 'stall-note', 'Bu stant boş. Kiralarsan tezgâhına mal dizebilirsin.'));
      const b = el('button', 'shop-btn wide', `Kirala — ${m.rent} akçe · ${m.leaseMin} dk`);
      b.disabled = m.coins < m.rent;
      b.onclick = () => this.net.send(C2S.STALL_RENT, { stallId: m.stallId });
      durum.appendChild(b);
    } else if (m.mode === 'own') {
      const dk = Math.max(0, Math.round((m.expiresIn ?? 0) / 60000));
      durum.appendChild(el('div', 'stall-ok', `Senin standın · kira bitimine ~${dk} dk`));
      durum.appendChild(el('div', 'panel-hint',
        'Satış için tezgâhın başında durman gerekir. Ayrılırsan tezgâhta kalan mal sahipsiz kalır.'));
      const b = el('button', 'build-mode', 'Standı bırak');
      b.onclick = () => this.net.send(C2S.STALL_RELEASE, { stallId: m.stallId });
      durum.appendChild(b);
    } else if (m.mode === 'buy') {
      durum.appendChild(el('div', 'stall-ok', `${m.owner} tezgâhın başında — alışverişe açık.`));
    } else {
      durum.appendChild(el('div', 'stall-warn',
        `${m.owner || 'Kiracı'} tezgâhın başında değil. Buradaki mal korumasız.`));
    }

    /* --- Tezgah --------------------------------------------------------- */
    for (const l of m.listings || []) {
      const row = el('div', 'shop-row');
      const ic = el('div', 'shop-icon');
      applyItemIcon(ic, itemIcon(l.item), 32);
      if (qualityColor(l.q)) ic.style.boxShadow = `inset 0 0 0 2px ${qualityColor(l.q)}`;
      row.appendChild(ic);
      // Pazarda da ayni kural: parayi vermeden once mali gor.
      ipucuBagla(row, { item: l.item, qty: l.qty, q: l.q });

      const ad = el('div', 'shop-text');
      const baslik = el('div', 'shop-item', `${qualityName(l.item, l.q)} x${l.qty}`);
      if (qualityColor(l.q)) baslik.style.color = qualityColor(l.q);
      ad.appendChild(baslik);
      ad.appendChild(el('div', 'shop-price',
        m.mode === 'loot' ? 'sahipsiz' : `${l.price} akçe / adet`));
      row.appendChild(ad);

      let btn;
      if (m.mode === 'own') {
        btn = el('button', 'shop-btn', 'Geri al');
        btn.onclick = () => this.net.send(C2S.STALL_TAKE, { stallId: m.stallId, listingId: l.id, qty: l.qty });
      } else if (m.mode === 'buy') {
        const tutar = l.price * l.qty;
        btn = el('button', 'shop-btn', `Al (${tutar})`);
        btn.disabled = m.coins < tutar;
        btn.onclick = () => this.net.send(C2S.STALL_BUY, { stallId: m.stallId, listingId: l.id, qty: l.qty });
      } else {
        btn = el('button', 'shop-btn', 'Al');
        btn.onclick = () => this.net.send(C2S.STALL_TAKE, { stallId: m.stallId, listingId: l.id, qty: l.qty });
      }
      row.appendChild(btn);
      list.appendChild(row);
    }
    if (!(m.listings || []).length) {
      list.appendChild(el('p', 'panel-hint', 'Tezgâh boş.'));
    }

    /* --- Kendi cantan: mal koy ------------------------------------------ */
    if (m.mode !== 'own') return;

    const doluCesit = (m.listings || []).length;
    if (doluCesit >= m.maxListings) {
      bag.appendChild(el('p', 'panel-hint',
        `Tezgâh doldu (${doluCesit}/${m.maxListings} çeşit). Bir şeyi geri al, yenisini koy.`));
      return;
    }

    const usable = this.inventory.usable ?? INVENTORY_SLOTS;
    let konabilir = 0;
    for (let i = 0; i < usable; i++) {
      const s = this.inventory.slots[i];
      if (!s) continue;
      konabilir++;
      const row = el('div', 'shop-row');
      const ic = el('div', 'shop-icon');
      applyItemIcon(ic, itemIcon(s.item), 32);
      row.appendChild(ic);

      const ad = el('div', 'shop-text');
      ad.appendChild(el('div', 'shop-item', `${itemName(s.item)} x${s.qty}`));
      row.appendChild(ad);

      const fiyat = el('input', 'stall-price');
      fiyat.type = 'number';
      fiyat.min = '1';
      fiyat.max = String(m.maxUnitPrice);
      fiyat.value = String(Math.max(1, Data.items[s.item]?.value ?? 1));
      fiyat.title = 'Birim fiyat (akçe)';
      fiyat.addEventListener('focus', () => this.hud.input.setTextFocus(true));
      fiyat.addEventListener('blur', () => this.hud.input.setTextFocus(false));
      fiyat.addEventListener('keydown', (e) => e.stopPropagation());
      row.appendChild(fiyat);

      const btn = el('button', 'shop-btn', 'Koy');
      btn.onclick = (e) => {
        // Yiginin TAMAMINI koymak zorunda degilsin - elinde de kalsin
        this.miktarSor({ baslik: 'Kaç tane konsun?', item: s.item, max: s.qty, shift: e?.shiftKey },
          (n) => this.net.send(C2S.STALL_LIST, {
            stallId: m.stallId, slot: i, qty: n, price: Number(fiyat.value) | 0,
          }));
      };
      row.appendChild(btn);
      bag.appendChild(row);
    }
    if (!konabilir) bag.appendChild(el('p', 'panel-hint', 'Çantanda satılacak bir şey yok.'));
  }

  /* ======================================================================
   * KIRALIK BINA  (BLOK E4)
   *
   * Kapinin yanindaki tabeladan acilir. Uc hal:
   *   free  : bos, kiralik
   *   own   : kiracisi benim - kirayi ode, binayi birak
   *   taken : baskasinin - sadece bilgi
   *
   * Ic mekan E2'nin insa sistemiyle doldurulur; bu panel sadece KIRA isidir.
   * ====================================================================== */

  showRental(m) {
    this.rental = m;
    $('#rental-name').textContent = m.name;
    this.open('rental');
  }

  renderRental() {
    const m = this.rental;
    if (!m) return;
    const durum = $('#rental-status');
    const eylem = $('#rental-actions');
    durum.innerHTML = '';
    eylem.innerHTML = '';

    /* Kademe: "merkeze yakin pahali, cevre ucuz" (BLOK E) */
    const kademe = el('div', 'rental-tier', `${m.tierName} · ${m.rent} akçe / ${sureMetni(m.periodMin * 60000)}`);
    durum.appendChild(kademe);
    if (m.tierNote) durum.appendChild(el('div', 'panel-hint', m.tierNote));

    if (m.mode === 'free') {
      durum.appendChild(el('div', 'rental-note',
        'Bina boş. Kiralarsan içi tamamen senin: tezgâh kur, sandık koy, dükkânını aç.'));
      const b = el('button', 'shop-btn wide', `Kirala — ${m.rent} akçe`);
      b.disabled = m.coins < m.rent;
      b.onclick = () => this.net.send(C2S.RENT_BUILDING, { signId: m.signId });
      eylem.appendChild(b);
    } else if (m.mode === 'own') {
      const kalan = m.paidIn ?? 0;
      const bitti = kalan <= 0;
      durum.appendChild(el('div', bitti ? 'rental-warn' : 'rental-ok',
        bitti
          ? `Kira DOLDU. ${sureMetni(m.graceMin * 60000)} içinde ödemezsen bina yeniden kiraya çıkar.`
          : `Senin binan · kira bitimine ${sureMetni(kalan)}`));
      durum.appendChild(el('div', 'panel-hint',
        'İçini kurmak için kapıdan gir ve B tuşuna bas. Bırakırsan içeridekiler orada kalır.'));

      const ode = el('button', 'shop-btn wide', `Kirayı öde — ${m.rent} akçe`);
      ode.disabled = m.coins < m.rent;
      ode.onclick = () => this.net.send(C2S.PAY_RENT, { signId: m.signId });
      eylem.appendChild(ode);

      const birak = el('button', 'build-mode', 'Binayı bırak');
      birak.onclick = () => this.net.send(C2S.LEAVE_BUILDING, { signId: m.signId });
      eylem.appendChild(birak);
    } else {
      durum.appendChild(el('div', 'rental-note',
        `${m.owner || 'Biri'} burayı kiralamış. Kapı açık - içeri girip bakabilirsin.`));
    }
  }


  /* ======================================================================
   * HARITA PANELI  (M)
   *
   * Iki sekme: BOLGE (bulundugun sahnenin haritasi) ve DUNYA (elle cizilmis
   * resim). Ikisi de ayni tuvale, yumusatma KAPALI cizilir - harita da oyunun
   * geri kalani gibi pixel art gorunsun.
   *
   * Bolge haritasi tile basina TEK PIKSEL cizilir ve sahne basina bir kere
   * uretilip saklanir; her karede yeniden cizilen sey sadece sis, isaretler
   * ve senin noktan.
   *
   * Renk tablosu shared/tiles.js icinde - diskteki onizleme PNG'leri
   * (tools/map-preview.js) ile AYNI tabloyu kullanir, yoksa onizlemede dogru
   * gorunup oyunda yanlis gorunen bir harita olurdu.
   * ====================================================================== */

  renderMap() {
    const tabs = $('#map-tabs');
    tabs.innerHTML = '';
    for (const [id, ad] of [['region', 'Bölge'], ['world', 'Dünya']]) {
      const b = el('button', this.mapTab === id ? 'on' : '', ad);
      b.onclick = () => { this.mapTab = id; this.renderMap(); };
      tabs.appendChild(b);
    }
    this._haritaIzle = true;                 // her acilista oyuncunun yerinden baslar
    $('#map-zoom').classList.toggle('hidden', this.mapTab !== 'region');
    this._loadWorldImage();
    this._bindMapHover();
    this._bindMapZoom();
    this.drawMap();
  }

  /**
   * Dunya haritasi cizimini bir kere yuklemeyi dener.
   * Dosya YOKSA sorun degil - panel "cizim bekleniyor" der ve oyun calisir.
   * Bu yuzden tekrar tekrar denemiyoruz: bir kere bakip birakiyoruz.
   */
  _loadWorldImage() {
    if (this._worldImage || this._worldTried) return;
    this._worldTried = true;
    const rel = Data.worldMap?.image;
    if (!rel) return;
    loadImage(PATHS.worldMap(rel))
      .then((im) => { this._worldImage = im; this.drawMap(); })
      .catch(() => { /* cizim henuz yok - bos cerceve gosterilir */ });
  }

  /**
   * Bolge haritasinin tile bitmap'i - sahne basina BIR KERE uretilir.
   * Uretimi ~16k piksellik bir ImageData; her karede yapmak israf olurdu.
   */
  _regionBitmap() {
    const m = this.world?.map;
    if (!m) return null;
    if (this._mapBitmap && this._mapBitmapScene === this.world.sceneId) return this._mapBitmap;

    const cv = document.createElement('canvas');
    cv.width = m.width; cv.height = m.height;
    const g = cv.getContext('2d');
    const img = g.createImageData(m.width, m.height);
    // Tile renkleri + kati nesnelerin tabani (bina, cit): shared/bolgeHaritasi.js
    img.data.set(bolgeHaritasiPikselleri(m));
    g.putImageData(img, 0, 0);

    this._mapBitmap = cv;
    this._mapBitmapScene = this.world.sceneId;
    return cv;
  }

  /** Bir dunya noktasi kesfedilmis mi? (sis maskesi - shared/fog.js ile ayni hesap) */
  _kesfedildi(wx, wy) {
    const fog = this.world?.fog;
    if (!fog?.w) return true;                       // sis yoksa her sey acik
    const i = fogIndexAt(wx, wy, TILE_SIZE, { w: fog.w, h: fog.h }, fog.hucre);
    return i >= 0 && fog.cells.has(i);
  }

  /**
   * SIMGE IPUCU: fare bir simgenin uzerine gelince yerin adi cikar.
   * Ad haritadaki objenin "label" ozelliginden gelir - Tiled'da zaten yazili,
   * ayrica bir yere girmek gerekmez.
   */
  _bindMapHover() {
    if (this._mapHoverBound) return;
    const cv = $('#map-canvas');
    const ipucu = $('#map-tip');
    if (!cv || !ipucu) return;
    this._mapHoverBound = true;

    cv.addEventListener('mousemove', (e) => {
      if (e.buttons) { ipucu.classList.add('hidden'); return; }      // surukluyor
      const kutu = cv.getBoundingClientRect();
      // Tuval CSS ile olcekleniyor: fareyi tuvalin kendi koordinatina cevir
      const olcek = cv.width / kutu.width;
      const mx = (e.clientX - kutu.left) * olcek;
      const my = (e.clientY - kutu.top) * olcek;

      let en = null, enD = 9 * this._haritaBirimi();
      for (const m of this._mapMarks || []) {
        const d = Math.hypot(m.x - mx, m.y - my);
        if (d < enD) { en = m; enD = d; }
      }
      if (!en) { ipucu.classList.add('hidden'); return; }
      ipucu.textContent = en.ad;
      ipucu.classList.remove('hidden');
      ipucu.style.left = `${(en.x / olcek)}px`;
      ipucu.style.top = `${(en.y / olcek) - 6}px`;
    });
    cv.addEventListener('mouseleave', () => ipucu.classList.add('hidden'));
  }

  /** Bir "harita pikseli" kac tuval pikseli: sik ekranda (dpr 2) simgeler ve kademeler de buyur. */
  _haritaBirimi() { return Math.max(1, Math.round(Math.min(devicePixelRatio || 1, 2))); }

  /** Tuval ekranda kac CIHAZ pikseliyse o kadar: tarayici bir daha olceklemez, pikseller esit kalir. */
  _haritaTuvali(cv) {
    const n = Math.round(cv.clientWidth * Math.min(devicePixelRatio || 1, 2));
    if (n && cv.width !== n) { cv.width = n; cv.height = n; }
  }

  /**
   * YAKINLIK: tekerlek imlecin oldugu yere, dugmeler ekranin ortasina yakinlasir; surukleyince
   * harita kayar ve oyuncuyu izlemeyi birakir, "Ben" dugmesi geri doner. Hesap shared/bolgeHaritasi.js'te.
   */
  _bindMapZoom() {
    if (this._mapZoomBound) return;
    const cv = $('#map-canvas');
    if (!cv) return;
    this._mapZoomBound = true;
    const yeri = (e) => { const r = cv.getBoundingClientRect(), o = cv.width / r.width; return [(e.clientX - r.left) * o, (e.clientY - r.top) * o]; };

    let teker = 0;                          // dokunmatik yuzey cok sayida kucuk olay yollar: biriktir
    cv.addEventListener('wheel', (e) => {
      if (this.mapTab !== 'region') return;
      e.preventDefault();
      teker += e.deltaMode ? Math.sign(e.deltaY) * 100 : e.deltaY;
      if (Math.abs(teker) < 50) return;
      this._haritaKademe(teker < 0 ? 1 : -1, ...yeri(e));
      teker = 0;
    }, { passive: false });

    let son = null;
    cv.addEventListener('pointerdown', (e) => { if (this.mapTab === 'region' && e.button === 0) { son = yeri(e); cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener('pointermove', (e) => {
      const G = this._harita;
      if (!son || !G) return;
      const [x, y] = yeri(e);
      if (!this._haritaIzle || Math.hypot(x - son[0], y - son[1]) > 3) {      // tiklama kaydirma sayilmaz
        this._haritaIzle = false;
        this._haritaOrta = { cx: G.cx - (x - son[0]) / G.k, cy: G.cy - (y - son[1]) / G.k };
        son = [x, y];
        this.drawMap();
      }
    });
    for (const olay of ['pointerup', 'pointercancel']) cv.addEventListener(olay, () => { son = null; });

    $('#map-yakin').onclick = () => this._haritaKademe(1);
    $('#map-uzak').onclick = () => this._haritaKademe(-1);
    $('#map-ben').onclick = () => { this._haritaIzle = true; this.drawMap(); };
  }

  /** Bir kademe yakinlas (1) ya da uzaklas (-1); (mx, my) tuvalde yerinde kalacak nokta. */
  _haritaKademe(yon, mx, my) {
    const G = this._harita, cv = $('#map-canvas'), yeni = G && G.kademeler[G.no + yon];
    if (!yeni) return;
    /* Oyuncuyu izlerken dugmeyle yakinlasmak izlemeyi bozmaz; tekerlek imlece gider. */
    if (mx !== undefined) {
      this._haritaOrta = haritaYakinlas(G, G.k, yeni, mx, my, cv.width, cv.height);
      this._haritaIzle = false;
    }
    this._haritaNo = G.no + yon;
    this.drawMap();
  }

  /** Bolge haritasinin su anki gorunumu: kademe, tuvaldeki yer, ortadaki karo. */
  _haritaGorunumu(cv, m) {
    const birim = this._haritaBirimi(), kademeler = haritaKademeleri(m.width, m.height, cv.width, cv.height, birim);
    /* Yeni bolgede: tamami karo basina bir piksele sigmiyorsa oyuncunun cevresinden (2. kademe) baslar. */
    if (this._haritaSahne !== this.world.sceneId) {
      this._haritaSahne = this.world.sceneId;
      this._haritaNo = kademeler[0] < birim ? 2 : 0;
      this._haritaIzle = true;
    }
    const no = Math.min(this._haritaNo, kademeler.length - 1), k = kademeler[no];
    const o = this._haritaIzle || !this._haritaOrta
      ? { cx: this.local.renderX() / TILE_SIZE, cy: this.local.renderY() / TILE_SIZE } : this._haritaOrta;
    this._harita = { k, no, kademeler, ...haritaYeri(m.width, m.height, cv.width, cv.height, k, o.cx, o.cy) };
    $('#map-yakin').disabled = no >= kademeler.length - 1;
    $('#map-uzak').disabled = no <= 0;
    return this._harita;
  }

  /** Panel acikken her karede cagrilir (main.js dongusu). */
  tickMap() {
    if (this.elMap.classList.contains('hidden')) return;
    this.drawMap();
  }

  drawMap() {
    const cv = $('#map-canvas');
    const bos = $('#map-placeholder');
    if (!cv || !this.world) return;
    this._haritaTuvali(cv);
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);

    this._mapMarks = [];
    if (this.mapTab === 'world') this._drawWorldMap(g, cv, bos);
    else this._drawRegionMap(g, cv, bos);

    this._drawMapCoords();
  }

  /** Kaynak bitmap'i tuvale SIGDIRAN olcek ve ofset (en-boy orani korunur). */
  _mapFit(cv, w, h) {
    const k = haritaOlcegi(w, h, cv.width, cv.height);
    return { k, ox: Math.round((cv.width - w * k) / 2), oy: Math.round((cv.height - h * k) / 2) };
  }

  /* --- Bolge sekmesi ---------------------------------------------------- */

  _drawRegionMap(g, cv, bos) {
    bos.classList.add('hidden');
    const bm = this._regionBitmap();
    const m = this.world.map;
    if (!bm || !m) return;

    const { k, ox, oy } = this._haritaGorunumu(cv, m);
    // Bolgenin tamami kuculerek siger: komsu pikseli atlamak yerine ortalamasini al, yoksa yollar kopar
    g.imageSmoothingEnabled = k < 1;
    g.imageSmoothingQuality = 'high';
    g.drawImage(bm, ox, oy, m.width * k, m.height * k);
    g.imageSmoothingEnabled = false;

    /* Isaretler SISTEN ONCE cizilir: gezmedigin yerdeki kapiyi gormemelisin.
     * Sis onlarin uzerini kapatir, sonra en uste senin noktan gelir. */
    this._drawRegionMarks(g, k, ox, oy);
    this._drawFog(g, cv, k, ox, oy);
    this._drawSelfDot(g, k, ox, oy);
  }

  /**
   * SIMGELER: kapilar, gecitler, duraklar, standlar ve kendi arazin.
   *
   * Simgeler haritaya ISLENMEZ - tile'larin uzerine ayri cizilir, tipki seni
   * gosteren beyaz nokta gibi. Yani simge cizimini degistirmek haritayi
   * yeniden uretmeyi gerektirmez.
   *
   * Boyut haritanin olcegiyle BUYUMEZ: 128 tile'lik haritada olcekle
   * buyuseydi simge kocaman, kucuk bir dukkan icinde ise gorunmez olurdu.
   *
   * Ustune gelince adi cikar - ad haritadaki objenin "label" ozelliginden
   * gelir, ayrica bir yere yazilmaz.
   */
  _drawRegionMarks(g, k, ox, oy) {
    const m = this.world.map;
    const TS = 16;
    const sheet = img(PATHS.mapIcons(Data.mapIcons?.sheet || ''));
    const hucre = Data.mapIcons?.cell ?? 16;
    const birim = this._haritaBirimi();
    // Simgenin ekrandaki olcusu (px): yakinda kendi 16 pikseli, bolgenin tamaminda ust uste binmesin diye kucuk
    const BOY = (k < birim ? 11 : 16) * birim;

    /** Hover icin: bu karede nereye ne cizdik. */
    this._mapMarks = [];

    const ekranX = (wx) => ox + (wx / TS) * k;
    const ekranY = (wy) => oy + (wy / TS) * k;

    const koy = (wx, wy, ikonAdi, ad) => {
      const x = ekranX(wx), y = ekranY(wy);
      const idx = Data.mapIcons?.icons?.[ikonAdi];
      if (sheet && idx !== undefined) {
        g.drawImage(sheet, idx * hucre, 0, hucre, hucre,
          Math.round(x - BOY / 2), Math.round(y - BOY / 2), BOY, BOY);
      } else {
        // Simgesi olmayan sey kaybolmaz - siradan bir nokta olur
        g.fillStyle = '#e2ba4c';
        g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
      }
      /* Sisin altindaki simgenin ADI da cikmamali: gormedigin kapinin ne
       * oldugunu haritaya fare tutarak ogrenmek kesif sisini delerdi. */
      if (ad && this._kesfedildi(wx, wy)) this._mapMarks.push({ x, y, ad });
    };

    // Kendi arazin - cerceve + simge (BLOK E1: parseller haritanin parcasi)
    for (const p of this.world.plots || []) {
      if (p.oid !== this.world.selfCharacterId) continue;
      g.strokeStyle = '#8fe08f';
      g.lineWidth = 1;
      g.strokeRect(Math.round(ekranX(p.x)) + 0.5, Math.round(ekranY(p.y)) + 0.5,
        Math.round((p.w / TS) * k), Math.round((p.h / TS) * k));
      koy(p.x + p.w / 2, p.y + p.h / 2, 'plot', 'Arazin');
    }

    /* Kapi ve gecitler: simge HEDEF SAHNEDEN gelir (scenes.json/mapIcon),
     * ad ise haritadaki objenin label'indan. Yeni bir dukkan actiginda
     * burada yazacak hicbir sey yok. */
    for (const portal of m.portals || []) {
      const hedef = Data.scenes?.[portal.to];
      const ikon = hedef?.mapIcon || (portal.mode === 'walk' ? 'gate' : 'door');
      koy(portal.x, portal.y, ikon, portal.label || hedef?.name || null);
    }

    /* Dunyadaki seyler (durak, kuyu, stant, kiralik tabela) - entity olarak
     * geliyorlar, tanimlarinda mapIcon varsa haritada da gorunurler. */
    for (const e of this.world.entities.values()) {
      if (e.t === ENTITY.STATION) {
        const def = Data.stations[e.k];
        // Duragin KENDI adi varsa onu yaz: uc tane "At Arabasi Istasyonu"
        // yerine "Bati Kapisi", "Kasaba Meydani"...
        if (def?.mapIcon) koy(e.x, e.y, def.mapIcon, e.n || def.name);
      } else if (e.t === ENTITY.STALL && Data.stallDef?.mapIcon) {
        koy(e.x, e.y, Data.stallDef.mapIcon, e.n ? `${e.n} standı` : 'Boş pazar standı');
      } else if (e.t === ENTITY.RENTAL && Data.rentSign?.mapIcon) {
        /* Tabelanin "n" alani kiraliyken KIRACININ adidir. Haritada tek
         * basina bir oyuncu adi gormek anlamsiz olurdu - burada tabelanin
         * ne SOYLEDIGI yaziyor: bos mu, kimin mi. */
        koy(e.x, e.y, Data.rentSign.mapIcon, e.o ? `Kiracı: ${e.n}` : 'Kiralık bina (boş)');
      }
    }
  }

  /**
   * KESIF SISI. Acilmamis hucreler kapatilir.
   * Hucre hesabi shared/fog.js icinde - sunucu ayni dosyayi kullaniyor, yoksa
   * harita bir hucre kayar ve gezdigin yer karanlik kalirdi.
   */
  _drawFog(g, cv, k, ox, oy) {
    const fog = this.world.fog;
    if (!fog?.w) return;
    const m = this.world.map;
    const hucre = fog.hucre * k;
    g.fillStyle = '#0d1020';
    // Yalniz tuvale degen hucreler
    const x0 = Math.max(0, Math.floor(-ox / hucre)), x1 = Math.min(fog.w - 1, Math.floor((cv.width - ox) / hucre));
    const y0 = Math.max(0, Math.floor(-oy / hucre)), y1 = Math.min(fog.h - 1, Math.floor((cv.height - oy) / hucre));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (fog.cells.has(cy * fog.w + cx)) continue;
        g.fillRect(Math.round(ox + cx * hucre), Math.round(oy + cy * hucre),
          Math.ceil(hucre), Math.ceil(hucre));
      }
    }
    // Haritanin disinda kalan cerceve payi da kapali dursun
    g.fillRect(0, 0, cv.width, oy);
    g.fillRect(0, oy + Math.round(m.height * k), cv.width, cv.height);
    g.fillRect(0, 0, ox, cv.height);
    g.fillRect(ox + Math.round(m.width * k), 0, cv.width, cv.height);
  }

  /** Sen - sisin de isaretlerin de ustunde, her zaman gorunur. */
  _drawSelfDot(g, k, ox, oy) {
    const TS = 16;
    const x = ox + (this.local.renderX() / TS) * k;
    const y = oy + (this.local.renderY() / TS) * k;
    const b = this._haritaBirimi(), r = Math.min(5 * b, Math.max(3 * b, k * 1.2));
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c8342f';
    g.lineWidth = 2 * b;
    g.beginPath(); g.arc(x, y, r + 2 * b, 0, Math.PI * 2); g.stroke();
  }

  /* --- Dunya sekmesi ----------------------------------------------------
   * Cizim SENIN. Bu kod sadece resmi gosterip uzerine "buradasin" carpisini
   * koyar. Resim yoksa panel bos bir cerceve ve nereye konacagini yazar -
   * eksik dosya oyunu kirmaz.
   * -------------------------------------------------------------------- */

  _drawWorldMap(g, cv, bos) {
    const wm = Data.worldMap || {};
    const im = this._worldImage;

    if (!im) {
      bos.classList.remove('hidden');
      return;
    }
    bos.classList.add('hidden');

    const { k, ox, oy } = this._mapFit(cv, im.width, im.height);
    g.drawImage(im, ox, oy, im.width * k, im.height * k);

    /* Cizimin AUTHORING olcusu ile gercek PNG olcusu farkli olabilir
     * (256'lik plana gore isaretlenip 512 cizilmis olabilir); isaretleri
     * resmin kendi olcusune goturuyoruz ki nokta yerinde kalsin. */
    const plan = wm.size || { w: im.width, h: im.height };
    const sx = im.width / (plan.w || im.width);
    const sy = im.height / (plan.h || im.height);

    const nokta = wm.regions?.[this._worldRegionId()];
    if (!nokta) return;

    const x = ox + nokta.x * sx * k;
    const y = oy + nokta.y * sy * k;
    const r = Math.max(4, 5 * k);
    g.strokeStyle = '#e2453f';
    g.lineWidth = Math.max(2, k);
    g.beginPath();
    g.moveTo(x - r, y - r); g.lineTo(x + r, y + r);
    g.moveTo(x + r, y - r); g.lineTo(x - r, y + r);
    g.stroke();
  }

  /**
   * Dunya haritasinda hangi bolgede sayilirim?
   *
   * Bina icindeysen o binanin acildigi BOLGEDE sayilirsin - ic mekanlarin
   * dunya haritasinda kendi noktasi yok (ve olmamali). "disari" yazilmamissa
   * cikis gecidinin hedefine bakip buluyoruz, yani yeni bir dukkan acildiginda
   * burada yazacak hicbir sey yok.
   */
  _worldRegionId() {
    const wm = Data.worldMap || {};
    const burasi = this.world.sceneId;
    const acik = (id) => wm.regions?.[id] && !Data.scenes?.[id]?.kapali;
    if (acik(burasi)) return burasi;
    // Ic kattan gecitler dis sahneye cikmayabilir: sahne kaydindaki "disari"
    const disari = Data.scenes?.[burasi]?.disari?.sahne;
    if (disari && acik(disari)) return disari;
    for (const p of this.world.map?.portals || []) {
      if (acik(p.to)) return p.to;
    }
    return null;
  }

  /* --- Koordinat satiri --------------------------------------------------
   * "Meadowbrook · 64, 66". Bolge adi olmadan koordinat yaniltici olurdu:
   * her sahne kendi sifirindan basliyor, yani "64,66'da bulusalim" hangi
   * bolge oldugu soylenmeden anlamsiz.
   * -------------------------------------------------------------------- */

  _drawMapCoords() {
    const kutu = $('#map-coords');
    if (!kutu) return;
    const TS = 16;
    const tx = Math.floor(this.local.renderX() / TS);
    const ty = Math.floor(this.local.renderY() / TS);
    kutu.textContent = `${this.world.sceneName || this.world.sceneId} · ${tx}, ${ty}`;
  }

}
