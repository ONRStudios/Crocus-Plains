/**
 * client/js/render/mermi.js
 * ---------------------------------------------------------------------------
 * UCAN MERMI: menzilli vurusun gorunen atisi. Hasar sunucuda atis aninda islenir
 * (S2C.SHOT); burada yalniz cizim var.
 *
 *   thorn  puskurtenin yesil dikeni
 *   arrow  yayin oku: kahverengi govde, acik uc
 *   bolt   asanin buyusu: mor-mavi kivilcim, kisa kuyruk
 *
 * Tur veriden gelir (items.json ve mobs.json `projectile`), adlari shared/constants.js
 * PROJECTILE_KINDS. Buradaki tabloda olmayan tur diken cizilir.
 *
 * Ok ve buyu tam piksele oturur: once uc yuvarlanir, gerisi uca gore dizilir; boylece
 * bicimi ucarken titremez. Kare basina nesne uretilmez, isik vermezler.
 * ---------------------------------------------------------------------------
 */

/** Ucun gerisindeki tek piksel; (x, y) uc, (yx, yy) birim yon, geri: px. */
function geride(ctx, x, y, yx, yy, geri) {
  ctx.fillRect(x + Math.round(-yx * geri), y + Math.round(-yy * geri), 1, 1);
}

function diken(ctx, s, k, cam) {
  const g = Math.max(0, k - 0.14);                // kuyruk: nereden geldigi okunsun
  const x = s.x + (s.tx - s.x) * k - cam.x, y = s.y + (s.ty - s.y) * k - cam.y;
  ctx.strokeStyle = 'rgba(154, 190, 96, .5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(s.x + (s.tx - s.x) * g - cam.x, s.y + (s.ty - s.y) * g - cam.y);
  ctx.lineTo(x, y);
  ctx.stroke();

  ctx.fillStyle = '#cfe487';
  ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
}

/** 8 px: 2 acik tuy, 4 kahverengi govde, 2 acik uc. Arkadan one cizilir, uc ustte kalir. */
function ok(ctx, s, k, cam) {
  const dx = s.tx - s.x, dy = s.ty - s.y, u = Math.hypot(dx, dy) || 1, yx = dx / u, yy = dy / u;
  const x = Math.round(s.x + dx * k - cam.x), y = Math.round(s.y + dy * k - cam.y);
  ctx.fillStyle = '#d8c49a';
  geride(ctx, x, y, yx, yy, 7); geride(ctx, x, y, yx, yy, 6);
  ctx.fillStyle = '#7a4a26';
  for (let i = 5; i > 1; i--) geride(ctx, x, y, yx, yy, i);
  ctx.fillStyle = '#f2ecd8';
  geride(ctx, x, y, yx, yy, 1); geride(ctx, x, y, yx, yy, 0);
}

/** Arti bicimli kivilcim, ortasi acik; ardinda koyulasan 5 px kuyruk. */
function buyu(ctx, s, k, cam) {
  const dx = s.tx - s.x, dy = s.ty - s.y, u = Math.hypot(dx, dy) || 1, yx = dx / u, yy = dy / u;
  const x = Math.round(s.x + dx * k - cam.x), y = Math.round(s.y + dy * k - cam.y);
  ctx.fillStyle = '#4b3fa8';
  geride(ctx, x, y, yx, yy, 6); geride(ctx, x, y, yx, yy, 5);
  ctx.fillStyle = '#6f5fe0';
  geride(ctx, x, y, yx, yy, 4); geride(ctx, x, y, yx, yy, 3); geride(ctx, x, y, yx, yy, 2);
  ctx.fillStyle = '#9c8bff';
  ctx.fillRect(x - 1, y, 3, 1);
  ctx.fillRect(x, y - 1, 1, 3);
  ctx.fillStyle = '#ece8ff';
  ctx.fillRect(x, y, 1, 1);
}

const CIZIM = { __proto__: null, thorn: diken, arrow: ok, bolt: buyu };

/** @param s sunucunun S2C.SHOT paketi; k: yolun ne kadari gidildi (0-1) */
export function mermiCiz(ctx, s, k, cam) { (CIZIM[s.k] ?? diken)(ctx, s, k, cam); }
