/**
 * server/game/izSurme.js
 * ---------------------------------------------------------------------------
 * IZ SURME VE EVE DONUS (tasarim 7.3). Tam yol bulma YOK; ucuz bir kural var:
 *
 *   kovalarken : hedefe duz yol aciksa duz gider, kapaliysa OYUNCUNUN izinde
 *                duz gidebildigi EN YENI noktaya
 *   ulasamazsa : 4 sn ne yaklasabilir ne vurabilirse birakir (`ulasamadi`;
 *                tasmasi biten de boyle isaretlenir, scene._tickMobs)
 *   donerken   : aynisi KENDI izinde, EN ESKI (eve en yakin) noktaya
 *   tikanirsa  : `engelsiz` - kayaya, suya, suse bakmadan evine yurur
 *
 * Karar burada, hareket scene._mobMove'da. Suren kovalamanin ya da donusun
 * hesabi Mob.takip'te durur: { amac, iz, gecilen, ara, acik, bakAt,
 * yer, ilerlediAt, basladiAt, acikti, ekAt }.
 * ---------------------------------------------------------------------------
 */
import {
  CANAVAR_IZ_ARALIK, CHUNK_PX, ENTITY, ESTEN_HIZ, ESTEN_UZAKLIK, IZ_BAKIS_MS, IZ_NOKTA,
  MOB_DONUS_TIKALI_MS, MOB_DONUS_TOPLAM_MS, MOB_ULASAMAMA_EK_MS, MOB_ULASAMAMA_MS, OYUNCU_IZ_ARALIK,
  PLAYER_HITBOX, TILE_SIZE,
} from '../../shared/constants.js';
import { dist, findFreeSpot, footRect, kaydir, yuzDon } from '../../shared/movement.js';

const YOL_ADIMI = 6;         // px - duz yol bakilirken govde bu adimla suruklenir
const HEDEF_PAYI = 14;       // px - hedefin dibi dar olabilir: yolun son bu kadari kapali olsa da olur
const VARIS = 1;             // px - iz noktasinin tam ustune varildi; oyuncu oradan sonrakine gecebilmisti
const ILERLEME = 8;          // px - bundan az yer degistiren canavar ilerlemis sayilmaz

/** Carpisma kutusu yazmayan canli (karga) da duvardan gecmez. */
const KUTUSUZ = { w: 8, h: 6 };
export const govde = (e) => e.def.collision || KUTUSUZ;

/** Govdesi su an kati bir seyin icinde mi? Baska canavar sayilmaz. */
export function engelde(scene, e, x = e.x, y = e.y) {
  return scene.collider.blocked(...footRect(x, y, govde(e)), e.id, true);
}

/* --- Izler ----------------------------------------------------------- */

/** Son noktadan `aralik` px uzaklasildiysa yazar. Fazlasinda `atilan` sirasindaki nokta atilir. */
function noktaYaz(iz, x, y, aralik, atilan) {
  const son = iz[iz.length - 1];
  if (son && dist(son.x, son.y, x, y) < aralik) return;
  iz.push({ x, y, no: (son?.no ?? 0) + 1 });
  if (iz.length > IZ_NOKTA) iz.splice(atilan, 1);
}

/** Oyuncu gectigi yeri yazar (her tick, scene._tickPlayer). */
export function izYaz(player) {
  noktaYaz(player.iz ??= [], player.x, player.y, OYUNCU_IZ_ARALIK, 0);
}

/** Oyuncu sicradi (varis.js): eski noktalarin pesinden gidilmesin. Yeni dizi: suren takip de degistigini gorur. */
export function izSil(player) { player.iz = []; }

/** Kovalayan canavar gectigi yeri yazar; ilk nokta evidir ve atilmaz. */
export function canavarIzYaz(e) { noktaYaz(e.iz, e.x, e.y, CANAVAR_IZ_ARALIK, 1); }

/** Evine vardi, kondu ya da geri geldi: her sey bastan. */
export function takipSifirla(e) {
  e.iz = [{ x: e.homeX, y: e.homeY, no: 0 }];
  e.takip = null;
  e.engelsiz = false;
  e.ulasamadi = false;
}

/* --- Yol ------------------------------------------------------------- */

/**
 * Canavar buradan (x, y)'ye duz yuruyebilir mi? Govde kutusu 6 px adimla suruklenir, canavarlar sayilmaz.
 * Hedefin dibine sigmayan govde icin yolun sonu hos gorulur; ama arada siper (duvar, cit) varsa gorulmez.
 */
export function duzYol(scene, e, x, y) {
  const uzak = dist(e.x, e.y, x, y), adim = Math.max(1, Math.ceil(uzak / YOL_ADIMI));
  let sonX = e.x, sonY = e.y;
  for (let i = 1; i <= adim; i++) {
    const nx = e.x + (x - e.x) * i / adim, ny = e.y + (y - e.y) * i / adim;
    if (engelde(scene, e, nx, ny)) {
      return uzak * (1 - i / adim) < HEDEF_PAYI && !scene.collider.siperVar(sonX, sonY, x, y);
    }
    sonX = nx; sonY = ny;
  }
  return true;
}

/**
 * Suren kovalamanin ya da donusun hesabi. Hedef degisince yol bastan aranir ama sayac SURER: canavar her
 * vurusta vurana doner, sirayla atan iki okcu onu yoksa sonsuza dek karsi kiyida tutardi.
 */
function takipAl(e, now) {
  const amac = e.ai === 'return' ? 'ev' : e.targetId, eski = e.takip;
  if (eski?.amac === amac) return eski;
  e.takip = {
    amac, iz: null, gecilen: null, ara: null, acik: true, bakAt: 0,
    yer: { x: e.x, y: e.y }, ilerlediAt: now, basladiAt: now, acikti: false, ekAt: null,
  };
  if (eski && eski.amac !== 'ev' && amac !== 'ev') {
    const { yer, ilerlediAt, ekAt } = eski;
    Object.assign(e.takip, { yer, ilerlediAt, ekAt });
  }
  return e.takip;
}

const YONLER = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

/**
 * Oyuncudan genis govde onun siyirdigi koseye sigmaz ama yanindan gecer: iz noktasini govdenin sigdigi en
 * yakin yere kaydirir (en cok genislik farki kadar). Ayni kayma `sonraki` noktaya da uymali; yoksa kosede
 * iki nokta ayri yanlara kayar, arasi duz gidilemez. Yer yoksa noktanin kendisi.
 */
function sigdigiYer(scene, e, n, sonraki) {
  const { w, h } = govde(e), pay = Math.max((w - PLAYER_HITBOX.w) / 2, h - PLAYER_HITBOX.h);
  if (pay <= 0) return n;
  const sigar = (dx, dy) => !engelde(scene, e, n.x + dx, n.y + dy)
    && (!sonraki || !engelde(scene, e, sonraki.x + dx, sonraki.y + dy));
  if (sigar(0, 0)) return n;
  for (let r = 2; r <= pay + 1; r += 2) {
    for (const [yx, yy] of YONLER) {
      if (sigar(yx * r, yy * r)) return { x: n.x + yx * r, y: n.y + yy * r, no: n.no };
    }
  }
  return n;
}

/**
 * Izde duz gidilebilen nokta (yoksa null): kovalarken oyuncunun izinde en YENI, donerken kendi izinde en ESKI.
 * Varilan noktaya ve gerisine bir daha donulmez (`gecilen`): oyuncunun gectigi araliga sigmayan canavar iki
 * nokta arasinda gidip gelir, "ilerliyor" sayildigi icin hic birakmazdi.
 */
function izNoktasi(scene, e, t, donuyor) {
  const { iz } = t;
  for (let i = 0; i < iz.length; i++) {
    const j = donuyor ? i : iz.length - 1 - i, ham = iz[j];
    if (t.gecilen !== null && (donuyor ? ham.no >= t.gecilen : ham.no <= t.gecilen)) return null;
    const n = donuyor ? ham : sigdigiYer(scene, e, ham, iz[j + 1]);    // kendi izine zaten sigar
    if (dist(e.x, e.y, n.x, n.y) <= VARIS) { t.gecilen = n.no; return null; }
    if (duzYol(scene, e, n.x, n.y)) return n;
  }
  return null;
}

const IZSIZ = Object.freeze([]);

/**
 * Canavar simdi nereye yurusun? Yola 300 ms'de bir, ara noktaya varinca ve birakmadan hemen once bakilir.
 * @param hedef kovalarken oyuncu, donerken evi {x, y}
 * @returns {{x:number, y:number, acik:boolean}} acik=false: ne duz yol ne iz noktasi var, nokta hedefin kendisi
 */
export function sonrakiNokta(scene, e, hedef, now) {
  const t = takipAl(e, now), donuyor = t.amac === 'ev';
  const iz = donuyor ? e.iz : hedef.iz ?? IZSIZ;
  if (t.iz !== iz) { t.iz = iz; t.gecilen = null; t.bakAt = 0; }    // sicrayan oyuncunun izi yeni dizidir

  const vardi = t.ara && dist(e.x, e.y, t.ara.x, t.ara.y) <= VARIS;
  if (now >= t.bakAt || vardi || (!t.acik && now - t.ilerlediAt >= MOB_ULASAMAMA_MS)) {
    t.bakAt = now + IZ_BAKIS_MS;
    const duz = duzYol(scene, e, hedef.x, hedef.y);
    t.ara = duz ? null : izNoktasi(scene, e, t, donuyor);
    t.acik = duz || t.ara !== null;
  }
  const { x, y } = t.ara ?? hedef;
  return { x, y, acik: t.acik };
}

/* --- Ilerleme -------------------------------------------------------- */

/** Vurdu ya da yol aldi: sayac ve ek sure hakki bastan. */
export function ilerledi(e, now) {
  if (!e.takip) return;
  e.takip.yer = { x: e.x, y: e.y };
  e.takip.ilerlediAt = now;
  e.takip.ekAt = null;
}

const yerDegisti = (e, t) => dist(e.x, e.y, t.yer.x, t.yer.y) >= ILERLEME;

/**
 * Kovalayan canavar MOB_ULASAMAMA_MS'dir ne yaklasabiliyor ne vurabiliyor mu? Sayac iki halde isler: yol yokken
 * (kiyida suruklense bile) ya da yerinde sayarken. Yalniz hizli kosan oyuncunun pesindeki canavar birakmaz.
 * Yol sure dolarken acildiysa yurumeye vakti olsun diye MOB_ULASAMAMA_EK_MS taninir; ilerleyene dek YALNIZ BIR
 * KEZ, yoksa acilip kapanan yol canavari tutardi.
 */
export function ulasamiyor(e, acik, now) {
  const t = takipAl(e, now);
  if (!acik) t.yer = { x: e.x, y: e.y };          // kiyida gidilen yol ilerleme degil
  else if (yerDegisti(e, t)) ilerledi(e, now);
  const gecen = now - t.ilerlediAt;
  if (acik && !t.acikti && gecen > MOB_ULASAMAMA_MS - MOB_ULASAMAMA_EK_MS) t.ekAt ??= now + MOB_ULASAMAMA_EK_MS;
  t.acikti = acik;
  return gecen >= MOB_ULASAMAMA_MS && now >= (t.ekAt ?? 0);
}

/** Donen canavar 3 sn ilerleyemedi ya da donusu 8 sn'yi asti mi? */
export function donusTikandi(e, now) {
  const t = takipAl(e, now);
  if (yerDegisti(e, t)) ilerledi(e, now);
  return now - t.ilerlediAt >= MOB_DONUS_TIKALI_MS || now - t.basladiAt >= MOB_DONUS_TOPLAM_MS;
}

/** Yuruyen canavarin yuzu: baskin eksene; yalniz yan gorunusu olan (`sideOnly`) dikine giderken `yan`i korur. */
export function yuzCevir(e, dx, dy, yan = e.facing) {
  if (!e.def.sideOnly) yuzDon(e, dx, dy);
  else e.facing = Math.abs(dx) > Math.hypot(dx, dy) / 4 ? (dx > 0 ? 'right' : 'left') : yan;
}

/**
 * Evine engellere bakmadan, dumduz `yol` px yurur; tam evinin ustunde durur (kutusu bir kayaya degmesin).
 * @returns {boolean} vardi mi
 */
export function engelsizYuru(scene, e, yol) {
  const dx = e.homeX - e.x, dy = e.homeY - e.y, uzak = Math.hypot(dx, dy), vardi = uzak <= yol;
  if (vardi) { e.x = e.homeX; e.y = e.homeY; }
  else { e.x += dx / uzak * yol; e.y += dy / uzak * yol; yuzCevir(e, dx, dy); }
  e.moving = !vardi;
  scene.refreshBlocker(e);
  return vardi;
}

/**
 * Engelsiz yururken kayanin ya da suyun icinde olen canavarin lesi en yakin bos yere konur, yoksa yagmalanamazdi.
 * Vuran bos bir yerde durur: ondan uzaga bakilmaz, baska yer yoksa onun yani.
 */
export function lesiCikar(scene, e, vuran) {
  if (!engelde(scene, e)) return;
  const uzak = dist(e.x, e.y, vuran.x, vuran.y);
  const { x, y } = findFreeSpot(e.x, e.y, PLAYER_HITBOX, scene.collider, uzak + TILE_SIZE);
  const bos = !scene.collider.blocked(...footRect(x, y, PLAYER_HITBOX));
  e.x = bos ? x : vuran.x;
  e.y = bos ? y : vuran.y;
  scene._indexChunk(e);
}

/* --- Esinden ayrilma ------------------------------------------------- */

/** ESTEN_UZAKLIK px'ten yakin, ayaktaki en yakin canavar. Yalniz degdigi chunk'lara bakar (entitiesNear 3x3 gezer). */
function yakinEs(scene, e) {
  const chunk = (v) => Math.floor(v / CHUNK_PX), r = ESTEN_UZAKLIK;
  let en = null, enUzak = r;
  for (let cy = chunk(e.y - r); cy <= chunk(e.y + r); cy++) {
    for (let cx = chunk(e.x - r); cx <= chunk(e.x + r); cx++) {
      for (const es of scene.chunks?.get(`${cx},${cy}`) ?? []) {
        if (Math.abs(es.x - e.x) >= r || Math.abs(es.y - e.y) >= r) continue;    // cogu burada elenir
        if (es === e || es.type !== ENTITY.MOB || !es.isAlive()) continue;
        const d = dist(e.x, e.y, es.x, es.y);
        if (d < enUzak) { en = es; enUzak = d; }
      }
    }
  }
  return en;
}

/**
 * Vurus menzilinde duran canavar esiyle ust uste binmesin: hedefin CEVRESINDE, esinden uzaga kayar. Hedefe
 * uzakligi degismez: ne menzilden cikar ne oyuncunun ustune biner.
 */
export function estenAyril(scene, e, hedef, dtSec) {
  const es = yakinEs(scene, e);
  if (!es) return;
  const rx = e.x - hedef.x, ry = e.y - hedef.y, r = Math.hypot(rx, ry) || 1;
  const yan = rx * (es.y - hedef.y) - ry * (es.x - hedef.x);    // esi hangi yanda
  const yon = Math.abs(yan) > 0.01 ? -Math.sign(yan) : e.id < es.id ? 1 : -1;
  const aci = Math.atan2(ry, rx) + yon * ESTEN_HIZ * dtSec / r;
  kaydir(e, hedef.x + Math.cos(aci) * r - e.x, hedef.y + Math.sin(aci) * r - e.y, govde(e), scene.collider, e.id, true);
  scene.refreshBlocker(e);
}
