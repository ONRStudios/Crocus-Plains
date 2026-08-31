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

/**
 * Bir esyanin sayacini okunakli yazar.
 *
 * Ayni alan (durability) iki farkli seyi tutuyor: aletlerde asinma,
 * mesalede YANMA SURESI. Ikisine de "Dayaniklilik: 599" demek yaniltici
 * olurdu - biri kirilana kadar vurus sayisi, obiru kalan saniye.
 */
export function sayacYazisi(id, dur) {
  if (dur == null) return '';
  const isik = Data.items[id]?.light;
  if (!isik?.burnSec) return `Dayaniklilik: ${dur}`;
  const dk = Math.floor(dur / 60), sn = Math.round(dur % 60);
  return `Yanma suresi: ${dk}:${String(sn).padStart(2, '0')}`;
}

export function itemTooltip(id, extra = '', q = null) {
  const d = Data.items[id];
  if (!d) return id;
  const t = q && q !== Data.qualityDefault ? qualityTier(q) : null;
  const bits = [t ? `${t.name} ${d.name}` : d.name];
  if (t) {
    bits.push(`Iscilik: statlar x${t.stat}, deger x${t.value}`);
  }
  if (d.tier) bits.push(`Kademe ${d.tier}`);
  if (d.equip) bits.push(`Kusanilir: ${d.equip}`);
  if (d.tool) bits.push(`Alet: ${d.tool.type} (guc ${d.tool.power})`);
  if (d.stats) {
    const s = Object.entries(d.stats).map(([k, v]) => `${k} +${v}`).join(', ');
    if (s) bits.push(s);
  }
  if (d.food) bits.push('Yiyecek');
  if (d.value) bits.push(`~${d.value} akce`);
  if (extra) bits.push(extra);
  return bits.join('\n');
}

export const SKILL_CATEGORY_NAMES = {
  gathering: 'Toplama',
  crafting: 'Uretim',
  combat: 'Savas',
  life: 'Yasam',
};
