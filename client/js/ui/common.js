/**
 * client/js/ui/common.js
 * ---------------------------------------------------------------------------
 * Arayuz yardimcilari. Ikonlar PNG atlasindan CSS ile kesilir - burada da
 * matematiksel cizim yok, sadece dogru hucreyi gostermek icin konumlandirma.
 * ---------------------------------------------------------------------------
 */
import { Data, PATHS } from '../assets.js';
import {
  EQUIP_STAT_KEYS, STAT_LABELS, STAT_LOWER_IS_BETTER, formatStat,
} from '/shared/stats.js';
import { hasQuality } from '/shared/quality.js';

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
 * ESYA ADININ RENGI.
 *
 * Kalitesi OLMAYAN esya (kutuk, cevher, lif) notr gri kalir - "Efsanevi
 * Kutuk" diye bir sey yok. Kalitesi olanlar kademenin rengini alir;
 * varsayilan kademe de artik bir renk tasiyor (kirik beyaz), o yuzden
 * qualityColor'in null dondurdugu durumda kademeye dogrudan bakiyoruz.
 */
export function itemNameColor(def, q) {
  if (!hasQuality(def)) return 'var(--tip-notr)';
  return qualityColor(q) || qualityTier(Data.qualityDefault)?.color || 'var(--tip-notr)';
}

/**
 * Esyanin KALITEYLE OLCEKLENMIS statlari.
 *
 * Kalite sadece EQUIP_STAT_KEYS'i olcekler - sunucu da oyle yapiyor
 * (inventory.totalStats). attackMs, range ve carrySlots carpandan
 * ETKILENMEZ, cunku sunucu onlari esya tanimindan HAM okuyor
 * (actions.js). Hepsini carpsaydik kutu yalan soylerdi: "Ender" bir
 * kilicin vurus araligi 900'den 1215'e cikmis, yani YAVASLAMIS gibi
 * gorunurdu.
 */
export function scaledStats(def, q) {
  const st = def?.stats;
  if (!st) return null;
  const k = qualityTier(q)?.stat ?? 1;
  const out = {};
  for (const [anahtar, v] of Object.entries(st)) {
    out[anahtar] = (k !== 1 && EQUIP_STAT_KEYS.includes(anahtar) && typeof v === 'number')
      ? Math.round(v * k * 10) / 10
      : v;
  }
  return out;
}

/**
 * KARSILASTIRMA icin takili esyalari veren kaynak.
 *
 * Kutu burada, envanter ise panellerin elinde. Kutunun paneli tanimasi
 * yerine panel kutuya "takililer buradan okunur" diyor - boylece hotbar,
 * canta, sandik ve dukkan ayni karsilastirmayi kendiliginden aliyor.
 */
let takiliKaynak = () => null;
export function setEquippedSource(fn) { takiliKaynak = fn || (() => null); }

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
    return { ad: 'Yanma süresi', deger: `${dk}:${String(sn).padStart(2, '0')}` };
  }
  if (def?.water?.uses) return { ad: 'Su', deger: `${dur} / ${durMax} sulama` };
  return { ad: 'Dayanıklılık', deger: `${dur} / ${durMax}` };
}


/**
 * Esya ipucunu doldurup gosterir.
 *
 * @param {object} s   slot verisi { item, qty, dur, durMax, q }
 * @param {MouseEvent} ev
 * @param {string} [ek] panele ozel ek satir (fiyat, sahip vb.)
 */
/** Ekipman slotunun insan dili karsiligi - "mainhand" kimseye bir sey demez. */
const EQUIP_SLOT_NAMES = {
  mainhand: 'Silah eli', offhand: 'Boş el', head: 'Baş', chest: 'Gövde',
  legs: 'Bacak', feet: 'Ayak', hands: 'El', ring: 'Yüzük', neck: 'Boyun', back: 'Sırt',
};

/** Alet turleri. "Alet: chopping (guc 1)" yerine "Balta - guc 1". */
const TOOL_NAMES = {
  axe: 'Balta', pickaxe: 'Kazma', hoe: 'Çapa', rod: 'Olta', knife: 'Bıçak', hammer: 'Çekiç',
};

const ARMOR_CLASS_NAMES = { light: 'Hafif', medium: 'Orta', heavy: 'Ağır' };

/** Ondaliksiz gosterilebiliyorsa ondaliksiz yaz (2.0 degil 2). */
function sayi(v) { return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10); }

/** "Ad ....... deger" seklinde iki sutunlu satir. */
function ikiSutun(sinif, ad, deger) {
  const row = el('div', sinif);
  row.append(el('span', null, ad), el('span', null, deger));
  return row;
}

/**
 * Tek bir stat satiri. `fark` verilirse yanina renkli fark rozeti konur.
 * Yesil "bu esyayi takarsan iyilesir", kirmizi "kotulesir" demek.
 */
function statSatiri(anahtar, deger, fark) {
  const row = el('div', 'tip-stat-row');
  row.append(
    el('span', null, STAT_LABELS[anahtar] || anahtar),
    el('span', null, deger === 0 ? '-' : formatStat(anahtar, deger)),
  );
  if (fark) {
    const iyi = STAT_LOWER_IS_BETTER.has(anahtar) ? fark < 0 : fark > 0;
    row.appendChild(el('span', `tip-fark ${iyi ? 'iyi' : 'kotu'}`,
      `${fark > 0 ? '+' : '-'}${sayi(Math.abs(fark))}`));
  }
  return row;
}

/**
 * Kutunun icini doldurur.
 * @param {HTMLElement} kap
 * @param {object} s     slot verisi { item, qty, dur, durMax, q }
 * @param {object} d     item tanimi
 * @param {string} ek    panele ozel ek satir (fiyat, sahip vb.)
 * @param {object|null} karsi  karsilastirilacak statlar (fark rozetleri icin)
 */
function kutuyuDoldur(kap, s, d, ek, karsi) {
  const t = s.q && s.q !== Data.qualityDefault ? qualityTier(s.q) : null;

  /* 1) BASLIK */
  const baslik = el('h4', null, t ? `${t.name} ${d.name}` : d.name);
  baslik.style.color = itemNameColor(d, s.q);
  kap.appendChild(baslik);

  /* 2) NE ISE YARAR - kademe (tier) YAZILMIYOR: oyuncuya bir sey soylemiyor,
   *    kademe zaten hammaddesinden anlasiliyor. */
  if (d.equip) kap.appendChild(el('div', 'tip-line', EQUIP_SLOT_NAMES[d.equip] || d.equip));
  /* IKI ELLI SILAH sol eli kapatir - bunu SATIN ALMADAN once bilmeli.
   * Yoksa oyuncu palasini alir, kalkanini takamaz ve sebebini ancak
   * denedigi anda ogrenir. */
  if (d.twoHanded) kap.appendChild(el('div', 'tip-line', 'İki elli - sol el kapalı'));
  if (d.armorClass) {
    kap.appendChild(el('div', 'tip-line', `${ARMOR_CLASS_NAMES[d.armorClass] || d.armorClass} zırh`));
  }
  if (d.tool) {
    kap.appendChild(el('div', 'tip-line',
      `${TOOL_NAMES[d.tool.type] || d.tool.type} - güç ${d.tool.power ?? 1}`));
  }
  if (d.food) kap.appendChild(el('div', 'tip-line', 'Yiyecek'));

  /* 3) SAYILAR. Karsilastirma varsa IKI esyanin anahtarlarinin BIRLESIMI
   *    gezilir: takili esyada olup bunda olmayan bir stat (ornegin kalkanin
   *    blogu) yoksa kaybi gorunmezdi. */
  const st = scaledStats(d, s.q);
  if (st || karsi) {
    const anahtarlar = [...new Set([...Object.keys(st || {}), ...Object.keys(karsi || {})])];
    if (anahtarlar.length) {
      const blok = el('div', 'tip-stats');
      for (const k of anahtarlar) {
        const deger = st?.[k] ?? 0;
        const fark = karsi ? Math.round((deger - (karsi[k] ?? 0)) * 10) / 10 : 0;
        blok.appendChild(statSatiri(k, deger, fark));
      }
      kap.appendChild(blok);
    }
  }

  /* 4) ISCILIK - kalitenin ne yaptigini acikca yaz. */
  if (t) {
    kap.appendChild(ikiSutun('tip-line tip-dim', 'İşçilik', `statlar x${t.stat}, değer x${t.value}`));
  }

  /* 5) AGIRLIK VE DEGER en altta, kendi satirlarinda. Yigin varsa toplami da:
   *    "tek tas kac cekiyor" ile "cantamdaki yigin kac cekiyor" ayri sorular. */
  const alt = el('div', 'tip-alt');
  if (d.weight != null) {
    const tek = sayi(d.weight);
    const toplam = s.qty > 1 ? `  (yığın ${sayi(Math.round(d.weight * s.qty * 10) / 10)})` : '';
    alt.appendChild(ikiSutun('tip-line', 'Ağırlık', `${tek}${toplam}`));
  }
  if (d.value) {
    const carpan = qualityTier(s.q)?.value ?? 1;
    alt.appendChild(ikiSutun('tip-line', 'Değer', `~${Math.max(1, Math.round(d.value * carpan))} akçe`));
  }
  if (alt.childElementCount) kap.appendChild(alt);

  if (ek) kap.appendChild(el('div', 'tip-line', ek));

  /* 6) SURE CUBUGU en altta. Tavan sunucudan gelir (iscilik carpani orada
   *    hesaplaniyor); gelmiyorsa cubuk cizilmez - yanlis bir payda ile
   *    cizmektense hic cizmemek dogru. */
  if (s.dur != null && s.durMax > 0) {
    const oran = Math.max(0, Math.min(1, s.dur / s.durMax));
    const { ad, deger } = sayacMetni(d, s.dur, s.durMax);
    kap.appendChild(ikiSutun('tip-bar-label', ad, deger));

    const cubuk = el('div', 'tip-bar');
    const dolgu = el('i');
    dolgu.style.width = `${oran * 100}%`;
    dolgu.style.background = cubukRengi(oran);
    cubuk.appendChild(dolgu);
    kap.appendChild(cubuk);
  }
}

/**
 * Uzerine gelinen esyanin YERINE gececek takili esya (varsa).
 *
 * Kusanilamayan esyada, takili slot bossa ve esyanin KENDISININ uzerine
 * gelindiginde karsilastirma yapilmaz - kendiyle kiyaslamak anlamsiz.
 */
function karsilastirilacak(s, d) {
  if (!d?.equip) return null;
  const takili = takiliKaynak()?.[d.equip];
  if (!takili?.item) return null;
  if (takili === s) return null;
  const def = Data.items[takili.item];
  return def ? { slot: takili, def } : null;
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
  const cmp = $('#item-tip-cmp');
  if (!d) { hideItemTip(); return; }

  /* KARSILASTIRMA (BLOK Q5): ayni slotta takili baska bir esya varsa onun
   * kutusu da acilir ve farklar ANA kutuda renklenir. Oyuncunun sorusu
   * "bunu taksam ne olur", cevabi iki kutuyu yan yana koymak. */
  const karsi = karsilastirilacak(s, d);

  tip.innerHTML = '';
  kutuyuDoldur(tip, s, d, ek, karsi ? scaledStats(karsi.def, karsi.slot.q) : null);
  tip.classList.remove('hidden');

  cmp.innerHTML = '';
  if (karsi) {
    cmp.appendChild(el('div', 'tip-cmp-baslik', 'Su an takılı'));
    kutuyuDoldur(cmp, karsi.slot, karsi.def, '', null);
    cmp.classList.remove('hidden');
  } else {
    cmp.classList.add('hidden');
  }

  moveItemTip(ev);
}

/** Imleci izler, ekran disina tasmaz. */
export function moveItemTip(ev) {
  const tip = $('#item-tip');
  const cmp = $('#item-tip-cmp');
  if (tip.classList.contains('hidden') || !ev) return;
  const r = tip.getBoundingClientRect();
  const acik = !cmp.classList.contains('hidden');
  const kr = acik ? cmp.getBoundingClientRect() : { width: 0, height: 0 };

  /* IKI KUTU ALT ALTA durur ve BIRLIKTE tasinir; ikisi birden ekrana
   * sigmiyorsa yukari kayarlar. Ayri ayri kirpilsalardi karsilastirma
   * kutusu ekran disinda kalabilirdi - yani tam da gorulmesi gereken sey. */
  const bosluk = acik ? 6 : 0;
  const toplamY = r.height + bosluk + kr.height;
  const x = Math.min(ev.clientX + 14, innerWidth - Math.max(r.width, kr.width) - 8);
  const y = Math.min(ev.clientY + 14, innerHeight - toplamY - 8);
  const sol = Math.max(8, x), ust = Math.max(8, y);

  tip.style.left = `${sol}px`;
  tip.style.top = `${ust}px`;
  if (acik) {
    cmp.style.left = `${sol}px`;
    cmp.style.top = `${ust + r.height + bosluk}px`;
  }
}

export function hideItemTip() {
  $('#item-tip').classList.add('hidden');
  $('#item-tip-cmp').classList.add('hidden');
}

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
  crafting: 'Üretim',
  combat: 'Savaş',
  life: 'Yaşam',
};
