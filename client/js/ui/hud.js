/**
 * client/js/ui/hud.js
 * ---------------------------------------------------------------------------
 * HUD: can/takat/aclik cubuklari, saat, ping, hedef bilgisi, ilerleme cubugu,
 * bildirimler, sohbet ve hotbar.
 *
 * Hepsi DOM - metin net, dokunmatikte buyur, cozunurlukten bagimsiz.
 * ---------------------------------------------------------------------------
 */
import { HOTBAR_SLOTS } from '/shared/constants.js';
import { C2S } from '/shared/protocol.js';
import { $, el, applyItemIcon, itemIcon, itemTooltip, qualityColor } from './common.js';
import { nadirDrop } from './sfx.js';

const PHASE_LABEL = { dawn: 'Safak', day: 'Gunduz', dusk: 'Aksam', night: 'GECE' };

export class Hud {
  constructor(net, input) {
    this.net = net;
    this.input = input;

    this.root = $('#hud');
    this.barHp = $('#bar-hp');
    this.barSt = $('#bar-st');
    this.barHu = $('#bar-hu');
    this.clock = $('#clock');
    this.netinfo = $('#netinfo');
    this.coins = $('#coins');
    this.targetInfo = $('#target-info');
    this.progress = $('#progress');
    this.progressLabel = $('.progress-label', this.progress);
    this.progressFill = $('.progress-fill', this.progress);
    this.toasts = $('#toasts');
    this.chatLog = $('#chat-log');
    this.chatInput = $('#chat-input');
    this.hotbar = $('#hotbar');

    this.activeProgress = null;
    this.selectedHotbar = 0;
    this.inventory = { slots: [], equip: {}, weight: 0, maxWeight: 100 };

    this._buildHotbar();
    this._bindChat();
  }

  show() { this.root.classList.remove('hidden'); }

  /* --- Cubuklar ---------------------------------------------------------- */
  setVitals(s) {
    if (s.hp !== undefined) this.barHp.style.width = `${(s.hp / s.mhp) * 100}%`;
    if (s.st !== undefined) this.barSt.style.width = `${(s.st / s.mst) * 100}%`;
    if (s.hu !== undefined) this.barHu.style.width = `${(s.hu / s.mhu) * 100}%`;
    if (s.coins !== undefined) this.coins.textContent = `${s.coins} akce`;
  }

  setTime(t) {
    const label = PHASE_LABEL[t.phase] || t.phase;
    const hour = Math.floor((((t.tod ?? 0) + 0.25) % 1) * 24);
    this.clock.textContent = `${label} · ${String(hour).padStart(2, '0')}:00`;
    this.clock.style.color = t.phase === 'night' ? '#9db4ff' : '#e2ba4c';
  }

  setNetInfo(ping, fps) {
    this.netinfo.textContent = `${ping} ms · ${fps} fps`;
  }

  /* --- Hedef bilgisi ----------------------------------------------------- */
  setTarget(text, warn = false) {
    if (!text) { this.targetInfo.classList.add('hidden'); return; }
    this.targetInfo.classList.remove('hidden');
    this.targetInfo.innerHTML = warn ? `<span class="req">${text}</span>` : text;
  }

  /* --- Ilerleme cubugu --------------------------------------------------- */
  setProgress(p) {
    if (!p || p.active === false) {
      this.activeProgress = null;
      this.progress.classList.add('hidden');
      return;
    }
    this.activeProgress = p;
    this.progressLabel.textContent = p.label || (p.kind === 'craft' ? 'Uretiliyor...' : 'Toplaniyor...');
    this.progress.classList.remove('hidden');
  }

  tickProgress(serverNow) {
    const p = this.activeProgress;
    if (!p) return;
    const k = (serverNow - p.startedAt) / (p.endsAt - p.startedAt);
    this.progressFill.style.width = `${Math.max(0, Math.min(1, k)) * 100}%`;
    if (k >= 1.2) this.setProgress(null);         // sunucudan bitis gelmediyse temizle
  }

  /* --- Bildirimler ------------------------------------------------------- */
  toast(text, kind = 'info') {
    if (!text) return;
    const n = el('div', `toast ${kind}`, text);
    this.toasts.appendChild(n);
    // Nadir dropun "an"i: ayri renk ve ayri SES (BLOK F)
    const sure = kind === 'rare' ? 4600 : 2600;
    if (kind === 'rare') nadirDrop();
    setTimeout(() => { n.style.opacity = '0'; n.style.transition = 'opacity .3s'; }, sure);
    setTimeout(() => n.remove(), sure + 400);
    while (this.toasts.children.length > 6) this.toasts.firstChild.remove();
  }

  /* --- Sohbet ------------------------------------------------------------ */
  _bindChat() {
    this.chatInput.addEventListener('focus', () => this.input.setTextFocus(true));
    this.chatInput.addEventListener('blur', () => this.input.setTextFocus(false));
    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = this.chatInput.value.trim();
        if (text) this.net.send(C2S.CHAT, { text });
        this.chatInput.value = '';
        this.closeChat();
      } else if (e.key === 'Escape') {
        this.chatInput.value = '';
        this.closeChat();
      }
    });
  }

  openChat() {
    this.chatInput.classList.remove('hidden');
    this.chatInput.focus();
  }

  closeChat() {
    this.chatInput.classList.add('hidden');
    this.chatInput.blur();
    this.input.setTextFocus(false);
  }

  get chatOpen() { return !this.chatInput.classList.contains('hidden'); }

  addChat({ from, text, channel }) {
    const line = el('div', channel === 'system' ? 'system' : '');
    if (channel === 'system') line.textContent = text;
    else {
      const f = el('span', 'from', `${from}: `);
      line.appendChild(f);
      line.appendChild(document.createTextNode(text));
    }
    this.chatLog.appendChild(line);
    while (this.chatLog.children.length > 60) this.chatLog.firstChild.remove();
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  /* --- Hotbar ------------------------------------------------------------ */
  _buildHotbar() {
    this.hotbar.innerHTML = '';
    for (let i = 0; i < HOTBAR_SLOTS; i++) {
      const slot = el('div', 'slot');
      slot.dataset.slot = String(i);
      const key = el('span', 'key', String(i + 1));
      const icon = el('div', 'icon');
      const qty = el('span', 'qty');
      slot.append(key, icon, qty);
      slot.addEventListener('click', () => this.useHotbar(i));
      this.hotbar.appendChild(slot);
    }
  }

  selectHotbar(i) {
    this.selectedHotbar = i;
    [...this.hotbar.children].forEach((c, idx) => c.classList.toggle('sel', idx === i));
  }

  useHotbar(i) {
    this.selectHotbar(i);
    const s = this.inventory.slots[i];
    if (s) this.net.send(C2S.USE_ITEM, { slot: i });
  }

  setInventory(inv) {
    this.inventory = inv;
    [...this.hotbar.children].forEach((slot, i) => {
      const s = inv.slots[i];
      const icon = slot.querySelector('.icon');
      const qty = slot.querySelector('.qty');
      if (!s) {
        icon.style.backgroundImage = 'none';
        qty.textContent = '';
        slot.title = '';
        slot.style.boxShadow = '';
        return;
      }
      applyItemIcon(icon, itemIcon(s.item), 32);
      icon.style.position = 'absolute';
      icon.style.left = '6px';
      icon.style.top = '6px';
      qty.textContent = s.qty > 1 ? String(s.qty) : '';
      slot.title = itemTooltip(s.item, s.dur != null ? `Dayaniklilik: ${s.dur}` : '', s.q);
      // Kalite cercevesi (BLOK D) - hotbarda da gorunsun
      slot.style.boxShadow = qualityColor(s.q) ? `inset 0 0 0 2px ${qualityColor(s.q)}` : '';
    });
    this.selectHotbar(this.selectedHotbar);
  }
}
