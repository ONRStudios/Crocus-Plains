/**
 * client/js/etkilesim.js
 * ---------------------------------------------------------------------------
 * HEDEF BILGISI: E'ye basinca ne olacak?
 *
 * main.js hedefi secer; burasi onun adini, rozetin soluk olup olmadigini ve ust
 * banda (#target-info) ne yazilacagini soyler. Rozeti ve adi renderer cizer.
 * DOM yok, durum yok: ayni girdi ayni cevap. NPC'nin oyuncuya bakan yonu de burada (npcYonu).
 *
 * SOLUK ROZET: E'ye basinca sunucu reddedecekse rozet soluktur. Karar yine
 * sunucunun; buradaki haller onun kurallarinin aynasidir (actions.js startGather,
 * build.js toggleGate ve canReachChest, farm.js interactFarm).
 * ---------------------------------------------------------------------------
 */
import { ENTITY, INTERACT_RANGE } from '/shared/constants.js';
import { saldiriMenzili, uzaktanVurur } from '/shared/formulas.js';
import { gorusAcik } from '/shared/shadow.js';

/** Bir entity'nin hedef (ve rozetli) oldugu uzaklik, px. */
export const HEDEF_MENZILI = INTERACT_RANGE + 8;
/**
 * Bosluk'un canavar aradigi uzaklik, px: HEDEF_MENZILI, eldeki silah daha uzaga vuruyorsa onunki.
 * @param equip = panels.inventory.equip; items = Data.items
 */
export const saldiriHedefMenzili = (equip, items) => Math.max(HEDEF_MENZILI, saldiriMenzili(items[equip.mainhand?.item]));
/**
 * Bosluk'un vuracagi canavar. Uzaktan vuran silahta duvarin arkasindaki atlanir (sunucu da vurdurmaz);
 * gorunen yoksa en yakini secilir ki sunucu nedenini soylesin: "Arada engel var."
 */
export function saldiriHedefi(world, x, y, equip, items) {
  const menzil = saldiriHedefMenzili(equip, items);
  const gorunen = world.map && uzaktanVurur(items[equip.mainhand?.item])
    ? world.nearestMob(x, y, menzil, (e) => gorusAcik(world.map, x, y, e.rx, e.ry)) : null;
  return gorunen ?? world.nearestMob(x, y, menzil);
}
/** Oyuncuya donen NPC bu uzaklikta birakir, px: menzilin kenarinda gidip gelmesin diye daha genis. */
export const NPC_BIRAKMA = HEDEF_MENZILI + 8;
/** Caprazda NPC, buyuk eksen kucugun bu kati olmadan yon degistirmez. */
const CAPRAZ_PAY = 1.3;
/** Kapinin rozeti ayagindan bu kadar yukarida durur (dunya px): kapinin boyu haritada yazmaz. */
export const KAPI_TEPE = 40;
/** Belirme karesinin suresi (ms). */
export const ROZET_KARE_MS = 60;
/** resource_nodes.json "tool" turlerinin oyuncuya gorunen adi. */
export const ALET_ADI = { axe: 'balta', pickaxe: 'kazma', rod: 'olta' };

/** Hedef belireli gecenMs olduysa rozetin karesi: 0, 1, sonra hep 2. */
export function rozetKaresi(gecenMs) {
  return Math.min(2, Math.floor(gecenMs / ROZET_KARE_MS));
}

/**
 * HUD'un ekranin ust ortasinda orttugu yer (css px): yatay ortayi orten ve ekranin ust yarisinda
 * baslayan kutularin en alti, yoksa 0. Rozet ve ad bunun altindan baslar (renderer _hedefYeri).
 * Gizli ogenin kutusu sifirdir, ortaya varmaz. Alttaki esya cubugu sayilmaz.
 * @param kutular [{ left, right, top, bottom }]; en, boy = ekran
 */
export function ustPay(kutular, en, boy) {
  const orten = kutular.filter((k) => k.left <= en / 2 && k.right >= en / 2 && k.top < boy / 2);
  return Math.max(0, ...orten.map((k) => k.bottom));
}

/**
 * NPC'nin oyuncuya bakan yonu, DIRECTIONS sirasiyla (0 asagi, 1 sol, 2 sag, 3 yukari).
 * @param onceki su anki yonu; dx, dy = oyuncu - NPC (px)
 */
export function npcYonu(onceki, dx, dy) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax < 2 && ay < 2) return onceki;                   // oyuncu tam ustunde
  const oncekiTarafta = [dy > 0, dx < 0, dx > 0, dy < 0][onceki];
  if (oncekiTarafta && Math.max(ax, ay) < CAPRAZ_PAY * Math.min(ax, ay)) return onceki;
  if (ax > ay) return dx < 0 ? 1 : 2;
  return dy < 0 ? 3 : 0;
}

/** Kaynak: once seviye, sonra alet sorulur (sunucudaki sira). */
function kaynakBilgisi(e, ad, d) {
  const def = d.Data.nodes[e.k];
  if (!def) return null;
  if (d.seviye(def.skill) < (def.reqLevel ?? 1)) {
    return { soluk: true, uyari: true, ust: `<b>${ad}</b> — ${d.Data.skills[def.skill]?.name} sv.${def.reqLevel} gerekli` };
  }
  if (def.tool && !d.aletVar(def.tool)) {
    return { soluk: true, uyari: true, ust: `<b>${ad}</b> — ${ALET_ADI[def.tool] ?? def.tool} gerekli` };
  }
  return null;
}

/** Arazi yapisi: kapinin hali her zaman, sahibi yalniz baskasininsa yazilir. */
function yapiBilgisi(e, ad, d) {
  const tur = d.Data.buildables[e.k]?.kind, kapi = tur === 'gate', benim = e.o === d.benimId;
  if (benim && !kapi) return null;
  const hal = kapi ? (e.s === 'open' ? ' — açık' : ' — kilitli') : '';
  const sahip = !benim && e.n ? ` · ${e.n}` : '';
  return {
    soluk: !benim && (kapi || tur === 'farm' || (tur === 'storage' && !d.ayniParsel)),
    ust: `<b>${ad}</b>${hal}${sahip}`,
  };
}

/**
 * Hedefin rozeti ve ust bandi; hedef yoksa null. Kapi ve entity birlikte gelmez.
 * @param d { Data, ad(e), benimId, seviye(ugras), aletVar(tur), ayniParsel: oyuncu hedefin parselinde mi }
 * @returns { kimlik, e, kapi, ad, soluk, ust: HTML | null, uyari }
 */
export function hedefBilgisi({ e, kapi }, d) {
  const bos = { soluk: false, ust: null, uyari: false };
  if (kapi) return { kimlik: `k:${kapi.id}`, e: null, kapi, ad: kapi.label || 'Geçit', ...bos };
  if (!e) return null;
  const ad = d.ad(e);
  let ek = null;
  if (e.t === ENTITY.NODE) ek = kaynakBilgisi(e, ad, d);
  else if (e.t === ENTITY.BUILD) ek = yapiBilgisi(e, ad, d);
  else if (e.t === ENTITY.RENTAL && e.s === 'free') ek = { ust: `<b>${ad}</b> — kiralık` };
  return { kimlik: `e:${e.id}`, e, kapi: null, ad, ...bos, ...ek };
}
