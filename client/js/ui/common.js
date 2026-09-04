/**
 * client/js/ui/common.js
 * ---------------------------------------------------------------------------
 * Arayuz yardimcilari. Ikonlar PNG atlasindan CSS ile kesilir - burada da
 * matematiksel cizim yok, sadece dogru hucreyi gostermek icin konumlandirma.
 * ---------------------------------------------------------------------------
 */
import { Data, PATHS } from '../assets.js';

export const ITEM_SHEET_COLS = 8;
export const ITEM_CELL = 16;

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

/** items.png atlasindan tek ikonu gosteren CSS. */
export function applyItemIcon(node, iconIndex, sizePx) {
  const scale = sizePx / ITEM_CELL;
  const col = (iconIndex ?? 0) % ITEM_SHEET_COLS;
  const row = Math.floor((iconIndex ?? 0) / ITEM_SHEET_COLS);
  node.style.width = `${sizePx}px`;
  node.style.height = `${sizePx}px`;
  node.style.backgroundImage = `url('${PATHS.items}')`;
  node.style.backgroundRepeat = 'no-repeat';
  node.style.imageRendering = 'pixelated';
  // items.png 8 sutun; toplam genislik 8*16 = 128 px
  node.style.backgroundSize = `${128 * scale}px auto`;
  node.style.backgroundPosition = `${-col * sizePx}px ${-row * sizePx}px`;
}

export function itemName(id) { return Data.items[id]?.name ?? id; }
export function itemIcon(id) { return Data.items[id]?.icon ?? 0; }

/* --- KALITE (BLOK D) -----------------------------------------------------
 * Kalite item TANIMINDA degil, cantadaki ORNEKTE durur; sunucu her slotla
 * birlikte "q" alanini yollar. Buradaki hesap sadece GOSTERIM icindir. */

export function qualityTier(q) {
  return Data.qualityTiers.find((t) => t.id === q) || null;
}

/** "Usta isi Bakir Balta" - varsayilan kalitede sadece "Bakir Balta". */
export function qualityName(id, q) {
  const ad = itemName(id);
  if (!q || q === Data.qualityDefault) return ad;
  const t = qualityTier(q);
  return t ? `${t.name} ${ad}` : ad;
}

export function qualityColor(q) {
  if (!q || q === Data.qualityDefault) return null;
  return qualityTier(q)?.color ?? null;
}

/* ==========================================================================
 * ESYA IPUCU  (slot uzerine gelince)
 *
 * Tarayicinin kendi "title" ipucu tek satirlik duz yazidir: kalite rengi
 * gosteremez, stat'lari ayiramaz ve en onemlisi SURE CUBUGU cizemez.
 * Oyuncunun "mesalem daha ne kadar yanar" sorusuna en hizli cevap bir
 * cubuktur, bir satir metin degil.
 * ========================================================================== */

/**
 * Doluluga gore renk: dolu YESIL, bosaldikca KIRMIZI.
 *
 * Ton dogrudan doluluktan turetiliyor (120 = yesil, 0 = kirmizi), yani ara
 * degerler sari-turuncudan geciyor. Basamakli olsaydi (yesil/sari/kirmizi)
 * oyuncu esigin hangi tarafinda oldugunu kestiremezdi.
 */
function cubukRengi(oran) {
  const ton = Math.max(0, Math.min(120, Math.round(oran * 120)));
  return `hsl(${ton}, 68%, 46%)`;
}

/** Sayaci okunakli yaz: sure ise dakika:saniye, degilse adet. */
function sayacMetni(def, dur, durMax) {
  if (def?.light?.burnSec) {
    const dk = Math.floor(dur / 60), sn = Math.round(dur % 60);
    return { ad: 'Yanma suresi', deger: `${dk}:${String(sn).padStart(2, '0')}` };
  }
  if (def?.water?.uses) return { ad: 'Su', deger: `${dur} / ${durMax} sulama` };
  return { ad: 'Dayaniklilik', deger: `${dur} / ${durMax}` };
}


/**
 * Esya ipucunu doldurup gosterir.
 *
 * @param {object} s   slot verisi { item, qty, dur, durMax, q }
 * @param {MouseEvent} ev
 * @param {string} [ek] panele ozel ek satir (fiyat, sahip vb.)
 */
export function showItemTip(s, ev, ek = '') {
  const d = Data.items[s?.item];
  const tip = $('#item-tip');
  if (!d) { hideItemTip(); return; }

  tip.innerHTML = '';
  const t = s.q && s.q !== Data.qualityDefault ? qualityTier(s.q) : null;

  const baslik = el('h4', null, t ? `${t.name} ${d.name}` : d.name);
  baslik.style.color = qualityColor(s.q) || 'var(--gold)';
  tip.appendChild(baslik);

  if (t) tip.appendChild(el('div', 'tip-line', `Iscilik: statlar x${t.stat}, deger x${t.value}`));
  if (d.tier) tip.appendChild(el('div', 'tip-line', `Kademe ${d.tier}`));
  if (d.equip) tip.appendChild(el('div', 'tip-line', `Kusanilir: ${d.equip}`));
  if (d.armorClass) {
    const ad = { light: 'Hafif', medium: 'Orta', heavy: 'Agir' }[d.armorClass] || d.armorClass;
    tip.appendChild(el('div', 'tip-line', `${ad} zirh`));
  }
  if (d.tool) tip.appendChild(el('div', 'tip-line', `Alet: ${d.tool.type} (guc ${d.tool.power})`));
  if (d.stats) {
    const metin = Object.entries(d.stats).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ');
    if (metin) tip.appendChild(el('div', 'tip-stat', metin));
  }
  if (d.food) tip.appendChild(el('div', 'tip-line', 'Yiyecek'));
  if (ek) tip.appendChild(el('div', 'tip-line', ek));
  if (d.value) tip.appendChild(el('div', 'tip-value', `~${d.value} akce`));

  /* SURE CUBUGU en altta. Tavan sunucudan gelir (iscilik carpani orada
   * hesaplaniyor); gelmiyorsa cubuk cizilmez - yanlis bir payda ile
   * cizmektense hic cizmemek dogru. */
  if (s.dur != null && s.durMax > 0) {
    const oran = Math.max(0, Math.min(1, s.dur / s.durMax));
    const { ad, deger } = sayacMetni(d, s.dur, s.durMax);
    const etiket = el('div', 'tip-bar-label');
    etiket.append(el('span', null, ad), el('span', null, deger));
    tip.appendChild(etiket);

    const kap = el('div', 'tip-bar');
    const dolgu = el('i');
    dolgu.style.width = `${oran * 100}%`;
    dolgu.style.background = cubukRengi(oran);
    kap.appendChild(dolgu);
    tip.appendChild(kap);
  }

  tip.classList.remove('hidden');
  moveItemTip(ev);
}

/** Imleci izler, ekran disina tasmaz. */
export function moveItemTip(ev) {
  const tip = $('#item-tip');
  if (tip.classList.contains('hidden') || !ev) return;
  const r = tip.getBoundingClientRect();
  const x = Math.min(ev.clientX + 14, innerWidth - r.width - 8);
  const y = Math.min(ev.clientY + 14, innerHeight - r.height - 8);
  tip.style.left = `${Math.max(8, x)}px`;
  tip.style.top = `${Math.max(8, y)}px`;
}

export function hideItemTip() { $('#item-tip').classList.add('hidden'); }

/**
 * Bir slot elemanina ipucu baglar. Dort panel de bunu cagirir; ipucunun
 * nasil gorunecegi tek yerde tanimli kalsin.
 */
export function bindItemTip(node, getSlot, ek = '') {
  node.addEventListener('mouseenter', (ev) => showItemTip(getSlot(), ev, ek));
  node.addEventListener('mousemove', moveItemTip);
  node.addEventListener('mouseleave', hideItemTip);
}

export const SKILL_CATEGORY_NAMES = {
  gathering: 'Toplama',
  crafting: 'Uretim',
  combat: 'Savas',
  life: 'Yasam',
};
