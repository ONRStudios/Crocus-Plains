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
import { CHANNELS, YAZILABILIR, parseChat } from '/shared/chat.js';
import { C2S } from '/shared/protocol.js';
import { $, el, applyItemIcon, itemIcon, qualityColor, bindItemTip, hideItemTip } from './common.js';
/** Slota ipucu bagla - dinleyici BIR KERE, veri her tazelemede tazelenir. */
function ipucuBagla(node, veri, ek = '') {
  node._tipVeri = veri;
  if (node._tipBagli) return;
  node._tipBagli = true;
  bindItemTip(node, () => node._tipVeri, ek);
}

import { Data } from '../assets.js';
import { ustPay } from '../etkilesim.js';
import { nadirDrop } from './sfx.js';

/**
 * SAATIN RENGI (BLOK H).
 * HUD'da FAZ ADI YAZMAZ - sadece saat. Ama saatin rengi gunun nerede
 * oldugunu bir bakista soyler: gunduz sicak sari, gece soguk mavi.
 */
const PHASE_COLOR = { dawn: '#e8a860', day: '#e9a93f', dusk: '#e08a58', night: '#9db4ff' };
/** Kutularin disina box-shadow ile cizilen cerceve (px, style.css): olculen kutuya girmez. */
const CERCEVE = 4;
const iki = (n) => String(n).padStart(2, '0');

export class Hud {
  constructor(net, input) {
    this.net = net;
    this.input = input;

    this.root = $('#hud');
    this.barHp = $('#bar-hp');
    this.barSt = $('#bar-st');
    this.barHu = $('#bar-hu');
    this.clock = $('#clock');
    this.weather = $('#weather');
    this.weatherIcon = $('.weather-icon', this.weather);
    this.weatherName = $('.weather-name', this.weather);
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
    /** Ust bantta duran HTML; null = gizli (index.html'de oyle baslar). */
    this._hedefHtml = null;
    /** HUD'un ekranin ust ortasinda orttugu yer (css px): E rozeti bunun altinda durur. */
    this.ustPay = 0;

    this._buildHotbar();
    this._bindChat();
    addEventListener('resize', () => this._ustOlc());
  }

  show() {
    this.root.classList.remove('hidden');
    this._ustOlc();                  // giris ekraninda gizliydi, olculecek yeri yoktu
  }

  /**
   * Ust ortayi orten kutulari olc: telefonda esya cubugu da ustte durur. Tarayiciya yerlesim
   * hesaplatir, HER KAREDE CAGRILMAZ: yalniz gosterilince, pencere ya da ust bant degisince.
   */
  _ustOlc() {
    const kutular = [this.hotbar, this.targetInfo].map((n) => {
      const { left, right, top, bottom } = n.getBoundingClientRect();
      return { left, right, top, bottom: bottom + CERCEVE };
    });
    this.ustPay = ustPay(kutular, innerWidth, innerHeight);
  }

  /* --- Cubuklar ---------------------------------------------------------- */
  setVitals(s) {
    if (s.hp !== undefined) this.barHp.style.width = `${(s.hp / s.mhp) * 100}%`;
    if (s.st !== undefined) this.barSt.style.width = `${(s.st / s.mst) * 100}%`;
    if (s.hu !== undefined) this.barHu.style.width = `${(s.hu / s.mhu) * 100}%`;
    if (s.coins !== undefined) {
      // Sayisi da saklanir: miktar secici "kac tane alabilirim"i bundan hesapliyor
      this.coinCount = s.coins;
      this.coins.textContent = `${s.coins} akçe`;
    }
  }

  /* --- Saat (BLOK H) -----------------------------------------------------
   * Sunucu saati 5 saniyede bir yollar; HUD DAKIKA DAKIKA ilerler.
   * Aradaki farki istemci kendi doldurur ve her pakette sunucuya hizalanir:
   * saati saniyede bir yollamak, hicbir sey degistirmeyen bir paketi 20 kat
   * sik gondermek olurdu. Sapma yok, cunku her yayinda sifirlaniyor.
   * ---------------------------------------------------------------------- */

  /** Sahne degisti: gunun uzunlugu ve baslangic saati bu sahneden gelir. */
  setSceneTime(info) {
    this.dayMs = (info.dayLengthMin ?? 48) * 60000;
    this.clockOffset = info.clockOffset ?? 0.25;
  }

  setTime(t) {
    this.tod = t.tod ?? this.tod ?? 0;
    this.todAt = performance.now();
    if (t.phase) this.clock.style.color = PHASE_COLOR[t.phase] || PHASE_COLOR.day;
    this.tickClock();
  }

  /** Her karede cagrilir; sadece DAKIKA degisince DOM'a dokunur. */
  tickClock() {
    if (this.tod === undefined) return;
    const dayMs = this.dayMs || 48 * 60000;
    const gun = (this.tod + (performance.now() - this.todAt) / dayMs) % 1;
    const saatlik = ((gun + (this.clockOffset ?? 0.25)) % 1) * 24;
    const saat = Math.floor(saatlik);
    const dakika = Math.floor((saatlik - saat) * 60);
    const metin = `${iki(saat)}:${iki(dakika)}`;
    if (metin !== this._clockText) {
      this._clockText = metin;
      this.clock.textContent = metin;
    }
  }

  /* --- Hava (BLOK H) -----------------------------------------------------
   * Saatin yaninda kucuk bir ikon ve adi. Havayi SUNUCU secer; burasi
   * sadece ne oldugunu yazar.
   * ---------------------------------------------------------------------- */
  setWeather(id) {
    const def = Data.weatherTypes[id] || Data.weatherTypes.clear;
    if (!def) return;
    this.weatherName.textContent = def.name || '';
    // weather.png tek sira, 16x16 hucre - ikon indeksi data/weather.json'da
    this.weatherIcon.style.backgroundPosition = `${-(def.icon ?? 0) * 16}px 0`;
    this.weather.classList.toggle('hidden', id === 'clear');
  }

  setNetInfo(ping, fps) {
    this.netinfo.textContent = `${ping} ms · ${fps} fps`;
  }

  /* --- Hedef bilgisi ----------------------------------------------------- */
  /** Her karede cagrilir; sadece YAZI degisince DOM'a dokunur. */
  setTarget(text, warn = false) {
    const html = text ? (warn ? `<span class="req">${text}</span>` : text) : null;
    if (html === this._hedefHtml) return;
    this._hedefHtml = html;
    this.targetInfo.classList.toggle('hidden', !html);
    if (html) this.targetInfo.innerHTML = html;
    this._ustOlc();
  }

  /* --- Ilerleme cubugu --------------------------------------------------- */
  setProgress(p) {
    if (!p || p.active === false) {
      this.activeProgress = null;
      this.progress.classList.add('hidden');
      return;
    }
    this.activeProgress = p;
    this.progressLabel.textContent = p.label || (p.kind === 'craft' ? 'Üretiliyor...' : 'Toplanıyor...');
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

    /**
     * SAG TIK -> KANAL MENUSU.
     *
     * Komutlari ezberlemek zorunda kalmayasin diye: sag tikla, kanali sec,
     * komut yazi kutusuna kendiliginden yazilsin. Hem sohbet kutusunda hem
     * de sohbet kaydinda calisir - hangisine tikladigini dusunmeyesin.
     */
    for (const hedef of [this.chatInput, this.chatLog]) {
      hedef.addEventListener('contextmenu', (e) => { e.preventDefault(); this._kanalMenusu(e); });
    }
    /* Menu disina tiklayinca kapansin - acik kalan bir menu ekrani kirletir. */
    addEventListener('pointerdown', (e) => {
      if (this._kanalMenu && !this._kanalMenu.contains(e.target)) this._kanalMenuKapat();
    });
  }

  _kanalMenuKapat() {
    this._kanalMenu?.remove();
    this._kanalMenu = null;
  }

  _kanalMenusu(ev) {
    this._kanalMenuKapat();
    const menu = el('div', 'chat-menu');

    for (const id of YAZILABILIR) {
      const k = CHANNELS[id];
      const satir = el('button', null, k.cmd ? `${k.ad}  ${k.cmd}` : `${k.ad}  (komutsuz)`);
      satir.style.color = k.color;
      satir.onclick = () => {
        this._kanalMenuKapat();
        this.openChat();
        /* Fisiltida imlec isim yazilacak yere gelsin - "/w " yazip
         * beklemek kullaniciya "simdi ismi yaz" demenin en kisa yolu. */
        this.chatInput.value = k.cmd ? `${k.cmd} ` : '';
        this.chatInput.selectionStart = this.chatInput.selectionEnd = this.chatInput.value.length;
      };
      menu.appendChild(satir);
    }

    document.body.appendChild(menu);
    /* Ekran disina tasmasin - sohbet sol altta, menu de oraya yakin acilir. */
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(ev.clientX, innerWidth - r.width - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(ev.clientY - r.height, innerHeight - r.height - 4))}px`;
    this._kanalMenu = menu;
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

  addChat({ from, text, channel, to, giden }) {
    const line = el('div', channel === 'system' ? 'system' : '');
    /* RENK KANALDAN gelir, paylasilan tablodan (shared/chat.js). Istemcide
     * ikinci bir renk listesi olsaydi sunucu bir kanal ekleyince burasi
     * sessizce eski rengi cizmeye devam ederdi. */
    const kanal = CHANNELS[channel] || CHANNELS.local;
    line.style.color = kanal.color;

    if (channel === 'system') line.textContent = text;
    else {
      /* FISILTININ YONU yazilir: iki taraf ayni satiri gorseydi kim kime
       * yazdi belli olmazdi. */
      const basi = channel === 'whisper'
        ? (giden ? `[${to}'a] ` : `[${from} fısıldıyor] `)
        : (channel === 'local' ? `${from}: ` : `[${kanal.ad}] ${from}: `);
      const f = el('span', 'from', basi);
      f.style.color = kanal.color;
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
      ipucuBagla(slot, s);
      // Kalite cercevesi (BLOK D) - hotbarda da gorunsun
      slot.style.boxShadow = qualityColor(s.q) ? `inset 0 0 0 2px ${qualityColor(s.q)}` : '';
    });
    this.selectHotbar(this.selectedHotbar);
  }
}
