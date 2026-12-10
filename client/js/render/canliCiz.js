/**
 * client/js/render/canliCiz.js
 * ---------------------------------------------------------------------------
 * CANLI DUNYA CIZIMI - Parca'yi PNG seridinden tek kare olarak basar.
 * Sekil cizilmez; yalniz drawImage. Birlesim kipine dokunulmaz (isik
 * katmani 'lighter' / 'destination-out' kipini kendisi kurar).
 *
 * Capa: Parca'nin (x, y) noktasi karenin sol ustunden (ox, oy) uzakta
 * (shared/canliCizim.js). Kare genisligi resimden okunur (genislik / kare):
 * sanatci seridi buyutse de dilim dogru kalir.
 * ---------------------------------------------------------------------------
 */
import { CANLI_CIZIM, canliDosya } from '/shared/canliCizim.js';
import { img, PATHS } from '../assets.js';

/** ad -> yuklenen resmin adresi (kare basina metin uretmemek icin bir kez). */
const ADRES = {};
for (const ad of Object.keys(CANLI_CIZIM)) ADRES[ad] = PATHS.sprite(canliDosya(ad));

/**
 * Tek Parca cizer. Resim yoksa (henuz yuklenmedi ya da bilinmeyen ad) false,
 * hata yok.
 */
export function canliCiz(ctx, p, camX, camY) {
  const c = CANLI_CIZIM[p.ad];
  const image = c ? img(ADRES[p.ad]) : null;
  if (!image) return false;
  if (!(p.alfa > 0)) return true;                       // tamamen saydam: cizilecek bir sey yok
  const n = c.kare;
  const fw = image.width / n, fh = image.height;
  const sx = (((p.kare | 0) % n + n) % n) * fw;
  const dx = Math.round(p.x - c.ox - camX), dy = Math.round(p.y - c.oy - camY);
  const saydam = p.alfa < 1;
  if (!saydam && !p.ayna) {
    ctx.drawImage(image, sx, 0, fw, fh, dx, dy, fw, fh);
    return true;
  }
  ctx.save();
  if (saydam) ctx.globalAlpha *= p.alfa;
  if (p.ayna) {
    // sola bakan cizimi saga cevirir: kare kendi kutusunda yatay aynalanir
    ctx.translate(dx + fw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(image, sx, 0, fw, fh, 0, 0, fw, fh);
  } else {
    ctx.drawImage(image, sx, 0, fw, fh, dx, dy, fw, fh);
  }
  ctx.restore();
  return true;
}

/** Listeyi sirasiyla cizer; kamera disinda kalan Parca atlanir. */
export function canliListeCiz(ctx, liste, cam) {
  const x0 = cam.x, y0 = cam.y, x1 = cam.x + cam.w, y1 = cam.y + cam.h;
  for (let i = 0; i < liste.length; i++) {
    const p = liste[i];
    const c = CANLI_CIZIM[p.ad];
    if (!c) continue;
    const l = p.x - c.ox, u = p.y - c.oy;
    if (l + c.w < x0 || l > x1 || u + c.h < y0 || u > y1) continue;
    canliCiz(ctx, p, x0, y0);
  }
}
