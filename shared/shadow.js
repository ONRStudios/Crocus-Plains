/**
 * shared/shadow.js
 * ---------------------------------------------------------------------------
 * GOLGELI ISIK (BLOK W) - isik duvardan, kayadan, agac govdesinden gecmez.
 *
 * Eskiden her isik kaynagi karanlik maskesinde DUZ BIR DAIRE deliyordu:
 * duvarin arkasi da aydinlaniyor, ormanda agaclarin golgesi yoktu. Simdi
 * isik noktasindan cevreye isinlar atilir; isin OPAK bir kareye carpinca
 * durur. Kalan noktalar birlestirilince GORUS COKGENI cikar - isigin
 * gercekten ulastigi alan.
 *
 * IKI TARAF DA BUNU KULLANIR, ayni izgara uzerinde:
 *   istemci - cokgeni cizer (renderer._punchLight)
 *   sunucu  - "isikta miyim" sorusuna tek isinla cevap verir (_refreshDarkness)
 * Yoksa oyuncu duvarin arkasinda zifiri karanlikta durur ama sunucu
 * "mesalenin dibindesin" der; gordugun ile cezan ayrisir.
 *
 * NEDEN TILE COZUNURLUGU: engeller zaten kare (harita duvari) ya da bir
 * kareye oturan kutu (agac govdesi). Piksel piksel yurumek 8 kat daha
 * pahali ve piksel sanatinda gozle fark edilmez - kenarlar zaten kare kare.
 *
 * ISIN SAYISI: 128. Mesale yaricapinda (76 px) iki isin arasi ~3.7 px,
 * en buyuk isikta (132 px) ~6.5 px. Bir kare kosesi iki isinin arasinda
 * kalirsa golgenin kenari en fazla o kadar kayar - kabul edilebilir.
 * Daha fazlasi cizim maliyetini artirir, gorunur bir sey kazandirmaz.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE } from './constants.js';

export const SHADOW_RAYS = 128;

/**
 * Tek isin: (x, y)'den (dx, dy) yonunde, en fazla maxDist piksel.
 * ISIGIN KENDI KARESI SAYDAM sayilir - duvara asili mesale duvarin icinde
 * dogar, kendi karesinde olmemeli. Sonraki ilk opak karede durur.
 *
 * Amanatides-Woo izgara yuruyusu: her adimda TAM BIR KARE atlanir, kare
 * kenarina tam noktasinda varilir. Boylece golge kenari kare kenarina oturur.
 *
 * @returns {number} isinin gidebildigi mesafe (px), 0..maxDist
 */
export function castRay(x, y, dx, dy, maxDist, opaqueTile) {
  let tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  // Bir sonraki dikey/yatay kare kenarina kac birim (t) kaldi
  const tDeltaX = stepX ? Math.abs(TILE_SIZE / dx) : Infinity;
  const tDeltaY = stepY ? Math.abs(TILE_SIZE / dy) : Infinity;
  let tMaxX = stepX > 0 ? ((tx + 1) * TILE_SIZE - x) / dx
    : stepX < 0 ? (tx * TILE_SIZE - x) / dx : Infinity;
  let tMaxY = stepY > 0 ? ((ty + 1) * TILE_SIZE - y) / dy
    : stepY < 0 ? (ty * TILE_SIZE - y) / dy : Infinity;

  // dx,dy birim vektor ise t = mesafe (px)
  let t = 0;
  for (let adim = 0; adim < 64; adim++) {
    if (tMaxX < tMaxY) { t = tMaxX; tMaxX += tDeltaX; tx += stepX; }
    else { t = tMaxY; tMaxY += tDeltaY; ty += stepY; }
    if (t >= maxDist) return maxDist;
    if (opaqueTile(tx, ty)) return t;
  }
  return maxDist;
}

/**
 * GORUS COKGENI: isigin ulastigi alanin sinir noktalari.
 *
 * @param x, y        isik merkezi (dunya px)
 * @param radius      isigin ulasabilecegi en uzak mesafe (px)
 * @param opaqueTile  (tx, ty) => boolean
 * @param rays        isin sayisi
 * @returns {Float32Array} [x0, y0, x1, y1, ...] - rays adet nokta, saat yonunde
 */
export function visibilityPolygon(x, y, radius, opaqueTile, rays = SHADOW_RAYS) {
  const out = new Float32Array(rays * 2);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    const d = castRay(x, y, dx, dy, radius, opaqueTile);
    out[i * 2] = x + dx * d;
    out[i * 2 + 1] = y + dy * d;
  }
  return out;
}

/**
 * IKI NOKTA ARASINDA ISIK GECER MI? (sunucu tarafi)
 *
 * Isiktan hedefe TEK isin. Baslangic karesi saydam (isik duvarin icinde
 * olabilir), hedefin kendi karesi de saydam (oyuncu zaten kati bir karede
 * duramaz). Aradaki bir kare opaksa: goremez, isikta degildir.
 *
 * Maliyet: mesafe / 16 kare okumasi - mesale icin en fazla 8-9 kare.
 */
export function hasLineOfSight(x0, y0, x1, y1, opaqueTile) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return true;
  const hedefTx = Math.floor(x1 / TILE_SIZE), hedefTy = Math.floor(y1 / TILE_SIZE);
  const ulasilan = castRay(x0, y0, dx / dist, dy / dist, dist, (tx, ty) =>
    (tx === hedefTx && ty === hedefTy) ? false : opaqueTile(tx, ty));
  return ulasilan >= dist;
}
