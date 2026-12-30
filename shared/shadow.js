/**
 * shared/shadow.js
 * ---------------------------------------------------------------------------
 * GOLGELI ISIK (BLOK W) - isik duvardan, kayadan, agac govdesinden gecmez.
 *
 * Eskiden her isik kaynagi karanlik maskesinde DUZ BIR DAIRE deliyordu:
 * duvarin arkasi da aydinlaniyor, ormanda agaclarin golgesi yoktu. Simdi
 * isik noktasindan cevreye isinlar atilir; isin OPAK bir seye carpinca
 * durur. Kalan noktalar birlestirilince GORUS COKGENI cikar - isigin
 * gercekten ulastigi alan.
 *
 * IKI TUR ENGEL, IKI YONTEM:
 *   HARITA (duvar, kaya, cit, kenar) - kare kare izgara yuruyusu. Duvarlar
 *       zaten kare; kare kenarinda durmak tam dogru sonuc.
 *   ENTITY (agac govdesi, tezgah, yapi) - carpisma KUTUSUNA analitik
 *       kesisim, piksel hassasiyetinde. Govde 10 px ise golgesi 10 px olur,
 *       16 degil. Ilk surumde kutular da kareye yuvarlaniyordu ve ormandaki
 *       her govde bir kare genisliginde kaba bir golge dusuruyordu.
 *
 * KOSE ISINLARI: 128 esit aralikli isina ek olarak her yakin kutunun dort
 * kosesine iki isin (bir tutam once, bir tutam sonra). Boylece ince bir
 * govdenin golgesi iki isin arasinda kaybolmaz, kenari tam koseden gecer.
 * Klasik 2D gorunurluk hilesi.
 *
 * IKI TARAF DA BUNU KULLANIR, ayni engellerle:
 *   istemci - cokgeni cizer (renderer._punchLight)
 *   sunucu  - "isikta miyim" sorusuna tek isinla cevap verir (_refreshDarkness)
 * Yoksa oyuncu duvarin arkasinda zifiri karanlikta durur ama sunucu
 * "mesalenin dibindesin" der; gordugun ile cezan ayrisir.
 *
 * ENGEL NESNESI (occ): { tile: (tx, ty) => boolean, rects: [{l, t, r, b}] }
 * Collider.occluders(x, y, r) bunu kurar - iki taraf da ayni fonksiyonu
 * cagirir.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE } from './constants.js';

export const SHADOW_RAYS = 128;
/** Kose isinlarinin kosenin iki yanina sapmasi (radyan). */
const KOSE_SAPMA = 0.0008;

/**
 * Isin bir DIKDORTGENE ne uzaklikta girer? (slab yontemi)
 *
 * Baslangic kutunun ICINDEYSE Infinity: isik kendi kutusunun icinde
 * dogabilir (kamp atesi kendi carpisma kutusunun ustunde durur), kendi
 * kutusunda olmemeli. Ayni kural haritada "kendi karesi saydam" olarak var.
 *
 * Isin HER ZAMAN yakin kenarda durur. Nesnenin on yuzunun aydinlanmasi
 * isinin isi degil (bir ara oyleydi: alttan giren isin uzak kenara
 * gidiyordu; duvarlarda kare kare kirik golgeler, catida isik birakti).
 * Yuz aydinlatmasi cizimde: sprite, ayaginin dibindeki zeminin isigini
 * alir (renderer._drawLitFaces).
 *
 * @returns {number} giris mesafesi, ya da Infinity (kesismiyor / iceride)
 */
function rectHit(x, y, dx, dy, rc) {
  let tmin = -Infinity, tmax = Infinity;
  if (dx !== 0) {
    const a = (rc.l - x) / dx, b = (rc.r - x) / dx;
    tmin = Math.max(tmin, Math.min(a, b)); tmax = Math.min(tmax, Math.max(a, b));
  } else if (x < rc.l || x >= rc.r) return Infinity;
  if (dy !== 0) {
    const a = (rc.t - y) / dy, b = (rc.b - y) / dy;
    tmin = Math.max(tmin, Math.min(a, b)); tmax = Math.min(tmax, Math.max(a, b));
  } else if (y < rc.t || y >= rc.b) return Infinity;
  if (tmax < 0 || tmin > tmax) return Infinity;    // arkada ya da hic kesmiyor
  if (tmin <= 0) return Infinity;                  // baslangic kutunun icinde
  return tmin;
}

/**
 * Tek isin: (x, y)'den (dx, dy) BIRIM yonunde, en fazla maxDist piksel.
 *
 * Once entity kutulari (analitik, ucuz), sonra harita izgarasi - ama
 * izgara sadece kutunun verdigi mesafeye kadar yurutulur, otesi bosuna.
 *
 * Harita yuruyusu Amanatides-Woo: her adimda tam bir kare atlanir, kare
 * kenarina tam noktasinda varilir. ISIGIN KENDI KARESI SAYDAM sayilir -
 * duvara asili mesale duvarin icinde dogar, kendi karesinde olmemeli.
 *
 * @returns {number} isinin gidebildigi mesafe (px), 0..maxDist
 */
export function castRay(x, y, dx, dy, maxDist, occ, rects = occ.rects) {
  let en = maxDist;
  for (const rc of rects || []) {
    const t = rectHit(x, y, dx, dy, rc);
    if (t < en) en = t;
  }

  const tile = occ.tile;
  if (!tile) return en;
  let tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tDeltaX = stepX ? Math.abs(TILE_SIZE / dx) : Infinity;
  const tDeltaY = stepY ? Math.abs(TILE_SIZE / dy) : Infinity;
  let tMaxX = stepX > 0 ? ((tx + 1) * TILE_SIZE - x) / dx
    : stepX < 0 ? (tx * TILE_SIZE - x) / dx : Infinity;
  let tMaxY = stepY > 0 ? ((ty + 1) * TILE_SIZE - y) / dy
    : stepY < 0 ? (ty * TILE_SIZE - y) / dy : Infinity;

  let t = 0;
  for (let adim = 0; adim < 64; adim++) {
    if (tMaxX < tMaxY) { t = tMaxX; tMaxX += tDeltaX; tx += stepX; }
    else { t = tMaxY; tMaxY += tDeltaY; ty += stepY; }
    if (t >= en) return en;
    if (tile(tx, ty)) return t;
  }
  return en;
}

/**
 * GORUS COKGENI: isigin ulastigi alanin sinir noktalari, aciya gore sirali.
 *
 * @param x, y     isik merkezi (dunya px)
 * @param radius   isigin ulasabilecegi en uzak mesafe (px)
 * @param occ      engel nesnesi (bkz. dosya basi)
 * @param rays     esit aralikli isin sayisi (kose isinlari bunun ustune gelir)
 * @returns {Float32Array} [x0, y0, x1, y1, ...]
 */
export function visibilityPolygon(x, y, radius, occ, rays = SHADOW_RAYS) {
  const acilar = new Array(rays);
  for (let i = 0; i < rays; i++) acilar[i] = (i / rays) * Math.PI * 2 - Math.PI;   // [-pi, pi)

  /* ACISAL KOVALAR: her kutu, isiktan bakinca bir aci araligi kaplar. Isin
   * sadece kendi acisindaki kutulari sinar. Yoksa sik ormanda her isin her
   * govdeyi tek tek denerdi: 550 isin x 60 govde = 33 bin kesisim, isik
   * basina 0.7 ms. Kovayla isin basina 1-3 kutu kaliyor. */
  const KOVA = 64;
  const kovalar = new Array(KOVA);
  for (let i = 0; i < KOVA; i++) kovalar[i] = [];
  const kovaNo = (a) => Math.min(KOVA - 1, Math.floor((a + Math.PI) / (Math.PI * 2) * KOVA));
  const r2 = radius * radius;

  for (const rc of occ.rects || []) {
    // Isik kutunun icindeyse kutu onu hic kesmez (rectHit da oyle der) - atla
    if (x >= rc.l && x < rc.r && y >= rc.t && y < rc.b) continue;
    // Kutu yaricapin disindaysa (en yakin noktasi bile uzaksa) atla
    const ex = Math.max(rc.l - x, 0, x - rc.r), ey = Math.max(rc.t - y, 0, y - rc.b);
    if (ex * ex + ey * ey > r2) continue;

    let amin = Infinity, amax = -Infinity;
    for (const [kx, ky] of [[rc.l, rc.t], [rc.r, rc.t], [rc.l, rc.b], [rc.r, rc.b]]) {
      const a = Math.atan2(ky - y, kx - x);
      if (a < amin) amin = a;
      if (a > amax) amax = a;
      // Kose isini: bir tutam once, bir tutam sonra (kose yaricap icindeyse)
      const ux = kx - x, uy = ky - y;
      if (ux * ux + uy * uy <= r2) acilar.push(a - KOSE_SAPMA, a + KOSE_SAPMA);
    }
    /* -pi/pi sinirini asan kutu (isigin tam solunda): araligi iki parca
     * yerine tum kovalara yaz - nadir ve ucuz. */
    if (amax - amin > Math.PI) { for (let k = 0; k < KOVA; k++) kovalar[k].push(rc); continue; }
    for (let k = kovaNo(amin); k <= kovaNo(amax); k++) kovalar[k].push(rc);
  }

  // Aci [-pi, pi) araligina sar (kose isinlari siniri asabilir), sonra sirala
  for (let i = 0; i < acilar.length; i++) {
    let a = acilar[i];
    if (a < -Math.PI) a += Math.PI * 2; else if (a >= Math.PI) a -= Math.PI * 2;
    acilar[i] = a;
  }
  acilar.sort((a, b) => a - b);

  const out = new Float32Array(acilar.length * 2);
  for (let i = 0; i < acilar.length; i++) {
    const dx = Math.cos(acilar[i]), dy = Math.sin(acilar[i]);
    const d = castRay(x, y, dx, dy, radius, occ, kovalar[kovaNo(acilar[i])]);
    out[i * 2] = x + dx * d;
    out[i * 2 + 1] = y + dy * d;
  }
  return out;
}

/**
 * IKI NOKTA ARASINDA ISIK GECER MI? (sunucu tarafi)
 *
 * Isiktan hedefe TEK isin. Baslangic karesi/kutusu saydam (isik duvarin
 * icinde olabilir), hedefin kendi karesi de saydam (oyuncu zaten kati bir
 * karede duramaz). Aradaki bir engel opaksa: goremez, isikta degildir.
 *
 * Maliyet: mesafe / 16 kare okumasi + yakindaki kutu sayisi kadar kesisim.
 */
export function hasLineOfSight(x0, y0, x1, y1, occ) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return true;
  const hedefTx = Math.floor(x1 / TILE_SIZE), hedefTy = Math.floor(y1 / TILE_SIZE);
  const tile = occ.tile
    ? (tx, ty) => ((tx === hedefTx && ty === hedefTy) ? false : occ.tile(tx, ty))
    : null;
  const ulasilan = castRay(x0, y0, dx / dist, dy / dist, dist, { tile, rects: occ.rects });
  return ulasilan >= dist;
}

/** Ayak kutusunun (6 px) ortasi: duvara yaslanan ayagin alt kenari komsu karoya sayilir. */
const GOVDE_ORTASI = 3;

/**
 * GORUS: iki ayak noktasi birbirini goruyor mu? Canavarin fark etmesi, ok, buyu ve diken buna bakar;
 * sunucu ve istemci ayni kurali okur. Yalniz harita karosu engeldir: isigi TAM kesen (duvar, bina,
 * sinir kayaligi) ya da magaranin kaya yuzu (TiledMap.gorusKeser; sahte haritada isOpaqueTile).
 * Agac, cit, su ve sandik kesmez: bu yuzden Collider.occluders kutulari kullanilmaz.
 */
export function gorusAcik(map, x0, y0, x1, y1) {
  const tile = map.gorusKeser ? (tx, ty) => map.gorusKeser(tx, ty) : (tx, ty) => map.isOpaqueTile(tx, ty);
  return hasLineOfSight(x0, y0 - GOVDE_ORTASI, x1, y1 - GOVDE_ORTASI, { tile, rects: [] });
}

/** Nokta cokgenin (visibilityPolygon: [x0, y0, x1, y1, ...]) icinde mi? */
export function noktaCokgende(x, y, p) {
  let ic = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) ic = !ic;
  }
  return ic;
}
