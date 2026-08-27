/**
 * client/js/ui/panels.js
 * ---------------------------------------------------------------------------
 * PANELLER: Canta, Ugraslar, Uretim, Diyalog.
 *
 * Buradaki hicbir sey oyunu DEGISTIRMEZ - sadece sunucuya niyet yollar
 * (kusan, kullan, tasi, uret) ve sunucudan gelen durumu gosterir.
 * ---------------------------------------------------------------------------
 */
import { INVENTORY_SLOTS, EQUIP_SLOTS } from '/shared/constants.js';
import { C2S } from '/shared/protocol.js';
import { Data } from '../assets.js';
import { $, el, applyItemIcon, itemName, itemIcon, itemTooltip, SKILL_CATEGORY_NAMES, $$ } from './common.js';

const EQUIP_LABEL = {
  head: 'Bas', chest: 'Govde', legs: 'Bacak', feet: 'Ayak', hands: 'El',
  mainhand: 'Sag el', offhand: 'Sol el', ring: 'Yuzuk', neck: 'Boyun',
};

export class Panels {
  constructor(net, hud) {
    this.net = net;
    this.hud = hud;

    this.inventory = { slots: [], equip: {}, weight: 0, maxWeight: 100 };
    this.skills = {};
    this.nearStation = null;      // { station, name } - yakindaki istasyon
    this.dragFrom = null;

    this.elInv = $('#panel-inventory');
    this.elSkills = $('#panel-skills');
    this.elCraft = $('#panel-craft');
    this.elDialog = $('#panel-dialog');
    this.elShop = $('#panel-shop');
    this.elTravel = $('#panel-travel');

    /** Acik dukkan / istasyon durumu - sunucudan gelen son menu. */
    this.shop = null;
    this.shopTab = 'sells';
    this.travel = null;
    this.travelTab = null;

    this.invSlots = $('#inv-slots');
    this.equipSlots = $('#equip-slots');
    this.weightEl = $('#weight');
    this.skillList = $('#skill-list');
    this.recipeList = $('#recipe-list');
    this.craftSearch = $('#craft-search');
    this.craftStation = $('#craft-station');

    this._buildInventory();
    this._bindChrome();
    this._buildSkills();
  }

  /* --- Panel acma / kapama ----------------------------------------------- */

  _bindChrome() {
    for (const btn of document.querySelectorAll('.window .close')) {
      btn.addEventListener('click', () => btn.closest('.window').classList.add('hidden'));
    }
    for (const btn of document.querySelectorAll('#menu-buttons button')) {
      btn.addEventListener('click', () => this.toggle(btn.dataset.panel));
    }
    this.craftSearch.addEventListener('focus', () => this.hud.input.setTextFocus(true));
    this.craftSearch.addEventListener('blur', () => this.hud.input.setTextFocus(false));
    this.craftSearch.addEventListener('input', () => this.renderRecipes());
    this.craftSearch.addEventListener('keydown', (e) => e.stopPropagation());
  }

  panelOf(name) {
    return {
      inventory: this.elInv, skills: this.elSkills, craft: this.elCraft,
      dialog: this.elDialog, shop: this.elShop, travel: this.elTravel,
    }[name];
  }

  /** Panel acilmadan once icerigini tazele. */
  refresh(name) {
    if (name === 'craft') this.renderRecipes();
    else if (name === 'skills') this.renderSkills();
    else if (name === 'inventory') this.renderInventory();
    else if (name === 'shop') this.renderShop();
    else if (name === 'travel') this.renderTravel();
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

  anyOpen() {
    return [this.elInv, this.elSkills, this.elCraft, this.elDialog].some((p) => !p.classList.contains('hidden'));
  }

  closeAll() {
    for (const p of [this.elInv, this.elSkills, this.elCraft, this.elDialog]) p.classList.add('hidden');
  }

  /* ======================================================================
   * CANTA
   * ====================================================================== */

  _buildInventory() {
    this.invSlots.innerHTML = '';
    for (let i = 0; i < INVENTORY_SLOTS; i++) {
      const slot = el('div', 'slot');
      slot.dataset.slot = String(i);
      slot.draggable = true;
      slot.append(el('div', 'icon'), el('span', 'qty'));

      slot.addEventListener('click', () => {
        if (this.inventory.slots[i]) this.net.send(C2S.USE_ITEM, { slot: i });
      });
      slot.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const s = this.inventory.slots[i];
        if (s) this.net.send(C2S.DROP_ITEM, { slot: i, qty: s.qty });
      });
      slot.addEventListener('dragstart', () => { this.dragFrom = i; });
      slot.addEventListener('dragover', (e) => { e.preventDefault(); slot.classList.add('drag-over'); });
      slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.classList.remove('drag-over');
        if (this.dragFrom !== null && this.dragFrom !== i) {
          this.net.send(C2S.MOVE_ITEM, { from: this.dragFrom, to: i });
        }
        this.dragFrom = null;
      });
      this.invSlots.appendChild(slot);
    }

    this.equipSlots.innerHTML = '';
    for (const es of EQUIP_SLOTS) {
      const slot = el('div', 'slot');
      slot.dataset.equip = es;
      slot.style.position = 'relative';
      slot.append(el('div', 'icon'), el('span', 'equip-slot-label', EQUIP_LABEL[es] || es));
      slot.addEventListener('click', () => this.net.send(C2S.UNEQUIP, { equipSlot: es }));
      this.equipSlots.appendChild(slot);
    }
  }

  setInventory(inv) {
    this.inventory = inv;
    if (!this.elInv.classList.contains('hidden')) this.renderInventory();
    if (!this.elCraft.classList.contains('hidden')) this.renderRecipes();
  }

  renderInventory() {
    [...this.invSlots.children].forEach((slot, i) => {
      const s = this.inventory.slots[i];
      const icon = slot.querySelector('.icon');
      const qty = slot.querySelector('.qty');
      if (!s) {
        icon.style.backgroundImage = 'none';
        qty.textContent = '';
        slot.title = '';
        slot.draggable = false;
        return;
      }
      slot.draggable = true;
      applyItemIcon(icon, itemIcon(s.item), 32);
      icon.style.position = 'absolute'; icon.style.left = '6px'; icon.style.top = '6px';
      qty.textContent = s.qty > 1 ? String(s.qty) : '';
      slot.title = itemTooltip(s.item, s.dur != null ? `Dayaniklilik: ${s.dur}` : '');
    });

    [...this.equipSlots.children].forEach((slot) => {
      const e = this.inventory.equip[slot.dataset.equip];
      const icon = slot.querySelector('.icon');
      if (!e) { icon.style.backgroundImage = 'none'; slot.title = 'Bos'; return; }
      applyItemIcon(icon, itemIcon(e.item), 32);
      icon.style.position = 'absolute'; icon.style.left = '6px'; icon.style.top = '6px';
      slot.title = itemTooltip(e.item, e.dur != null ? `Dayaniklilik: ${e.dur}` : '');
    });

    const over = this.inventory.weight > this.inventory.maxWeight;
    this.weightEl.textContent = `Agirlik: ${this.inventory.weight} / ${this.inventory.maxWeight}`;
    this.weightEl.classList.toggle('over', over);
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
        row.title = def.desc || '';
        g.appendChild(row);
        this.skillRows[def.id] = { lv, fill, xp };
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

  /* ======================================================================
   * URETIM
   * ====================================================================== */

  setNearStation(station) {
    const changed = (this.nearStation?.station || null) !== (station?.station || null);
    this.nearStation = station;
    this.craftStation.textContent = station ? `Yakindaki: ${station.name}` : 'Elde yapilabilenler';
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
        stationKey ? 'Bu istasyonda gosterilecek tarif yok.' : 'Elde yapabilecegin bir sey yok. Bir tezgah/ocak bul.'));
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
      row.appendChild(icon);

      const body = el('div', 'body');
      body.appendChild(el('div', 'title', `${r.name}${out && out.qty > 1 ? ` x${out.qty}` : ''}`));
      const skillName = Data.skills[r.skill]?.name ?? r.skill;
      body.appendChild(el('div', 'meta',
        `${skillName} sv.${r.reqLevel ?? 1}${levelOk ? '' : ` (senin: ${lvl})`}` +
        `${r.station ? ` · ${r.station}` : ' · elde'} · ${(r.timeMs / 1000).toFixed(1)} sn`));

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
        row.title = levelOk ? 'Malzemen eksik' : 'Ugras seviyen yetersiz';
      }
      this.recipeList.appendChild(row);
    }
  }

  /* ======================================================================
   * DIYALOG
   * ====================================================================== */

  showDialog(m) {
    if (!m.node) { this.close('dialog'); return; }
    $('#dialog-name').textContent = m.name || 'Konusma';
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
    $('#shop-name').textContent = m.name || 'Dukkan';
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

    const satir = (itemId, fiyat, sagYazi, onClick, alinabilir) => {
      const row = el('div', 'shop-row');
      const ic = el('div', 'shop-icon');
      applyItemIcon(ic, itemIcon(itemId), 32);
      row.appendChild(ic);
      const ad = el('div', 'shop-text');
      ad.appendChild(el('div', 'shop-item', itemName(itemId)));
      ad.appendChild(el('div', 'shop-price', `${fiyat} akce`));
      row.appendChild(ad);
      const btn = el('button', 'shop-btn', sagYazi);
      btn.disabled = !alinabilir;
      btn.onclick = onClick;
      row.appendChild(btn);
      list.appendChild(row);
    };

    if (this.shopTab === 'sells') {
      for (const s of this.shop.sells || []) {
        satir(s.item, s.price, 'Al', () => {
          this.net.send(C2S.BUY, { npcId: this.shop.npcId, item: s.item, qty: 1 });
        }, true);
      }
      if (!(this.shop.sells || []).length) list.appendChild(el('p', 'panel-hint', 'Satilik bir sey yok.'));
    } else {
      // Alinan mallar: cantanda olani goster, yoksa gri
      for (const b of this.shop.buys || []) {
        const slot = this.inventory.slots.findIndex((sl) => sl && sl.item === b.item);
        const adet = slot >= 0 ? this.inventory.slots[slot].qty : 0;
        satir(b.item, b.price, adet ? `Sat (${adet})` : 'Yok', () => {
          if (slot < 0) return;
          this.net.send(C2S.SELL, { npcId: this.shop.npcId, slot, qty: adet });
        }, adet > 0);
      }
      if (!(this.shop.buys || []).length) list.appendChild(el('p', 'panel-hint', 'Burada bir sey alinmiyor.'));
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
    $('#travel-name').textContent = m.name || 'Istasyon';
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
      ad.appendChild(el('div', 'shop-price', st.where ? `${st.where} · ${st.price} akce` : `${st.price} akce`));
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
}
