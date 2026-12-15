/**
 * client/js/render/sprites.js
 * ---------------------------------------------------------------------------
 * SPRITE CIZIMI - SADECE PNG BLIT.
 *
 * !!! BU DOSYADA MATEMATIKSEL CIZIM YOKTUR !!!
 * Tek yaptigi is: bir spritesheet PNG'sinden dogru hucreyi kesip ekrana
 * kopyalamak (drawImage). Hicbir karakter/item/mob kodla cizilmez.
 * Sanatci PNG'yi degistirdiginde burada tek satir degismez.
 *
 * ANCHOR (ayak noktasi) sozlesmesi:
 *   Tum dunya entity'lerinde (x, y) = AYAK noktasi (sprite'in alt-ortasi).
 *   Boylece y'ye gore siralama dogru derinlik verir.
 * ---------------------------------------------------------------------------
 */
import { DIRECTIONS } from '/shared/constants.js';
import { img, PATHS } from '../assets.js';

/* ==========================================================================
 * OLCU SOZLESMESI
 *
 * Sprite olculeri JSON'DA YAZMAZ - PNG'nin kendisinden okunur.
 * Sanatci agaci 32x48'den 32x64'e buyutmek isterse sadece PNG'yi degistirir;
 * ne kod ne data dosyasi ellenir.
 *
 *   Animasyonlu (karakter, paperdoll katmani, mob):
 *     4 sutun (frame) x 4 satir (yon) SHEET.  Kare olcusu = PNG / 4.
 *     64x64 PNG   -> 16x16 kare
 *     128x128 PNG -> 32x32 kare      <- karakterlerin yeni standardi
 *     64x128 PNG  -> 16x32 kare      (dar ve uzun da olabilir)
 *
 *   Duran dunya objesi (agac, kaya, istasyon, dekor):
 *     TEK PARCA PNG. Olcu = PNG'nin kendi olcusu, serbest.
 *
 * ANCHOR her ikisinde de ayni: (x, y) = ALT-ORTA (ayak noktasi).
 * Yani sprite ne kadar uzarsa YUKARI dogru uzar; ayak yerinde kalir.
 * ========================================================================== */
export const FRAMES_PER_DIR = 4;      // sutun: yuruyus karesi
export const DIR_ROWS = 4;            // satir: down, left, right, up
export const WALK_FRAME_MS = 150;

/** Yuruyus animasyon karesi (0..3). Duruyorsa 0. */
export function walkFrame(moving, timeMs, offset = 0) {
  if (!moving) return 0;
  return Math.floor((timeMs + offset) / WALK_FRAME_MS) % FRAMES_PER_DIR;
}

/** Bir sheet'in TEK KARE olcusu. PNG yuklenmediyse null. */
export function frameSize(image) {
  if (!image) return null;
  return { w: image.width / FRAMES_PER_DIR, h: image.height / DIR_ROWS };
}

/**
 * Sheet'ten tek kare cizer. Kare olcusu PNG'den turetilir.
 * @param col   sutun (frame)
 * @param row   satir (yon)
 * @param x,y   AYAK noktasi (alt-orta)
 */
function blitFrame(ctx, image, col, row, x, y) {
  if (!image) return;
  const fw = image.width / FRAMES_PER_DIR;
  const fh = image.height / DIR_ROWS;
  ctx.drawImage(image, col * fw, row * fh, fw, fh,
    Math.round(x - fw / 2), Math.round(y - fh), fw, fh);
}

/**
 * Tek parca dunya sprite'i - olcusu tamamen PNG'nin kendi olcusu.
 * @param x,y  AYAK noktasi (alt-orta)
 */
export function drawWorldSprite(ctx, file, x, y) {
  const image = img(PATHS.sprite(file));
  if (!image) return;
  ctx.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height));
}

/** Tek parca dunya sprite'inin olcusu (golge/etiket hesabi icin). */
export function worldSpriteSize(file) {
  const image = file ? img(PATHS.sprite(file)) : null;
  return image ? { w: image.width, h: image.height } : null;
}

/**
 * HARITA SUSU (Tiled 'nesneler' katmani) - serit icinden bir kare cizer.
 * @param n     nesneleriCoz kaydi (rx: serit baslangici, w/h: kare olcusu)
 * @param kare  serit icindeki kare sirasi
 * @param x,y   AYAK noktasi (alt-orta)
 * @returns false: resim henuz yok
 */
export function drawNesne(ctx, n, kare, x, y, alpha = 1) {
  const image = img(PATHS.sprite(n.dosya));
  if (!image) return false;
  const dx = Math.round(x - n.w / 2), dy = Math.round(y - n.h);
  const solukluk = alpha < 1;
  if (solukluk) { ctx.save(); ctx.globalAlpha *= alpha; }
  if (n.flipX) {
    ctx.save();
    ctx.translate(dx + n.w, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(image, n.rx + kare * n.w, 0, n.w, n.h, 0, 0, n.w, n.h);
    ctx.restore();
  } else {
    ctx.drawImage(image, n.rx + kare * n.w, 0, n.w, n.h, dx, dy, n.w, n.h);
  }
  if (solukluk) ctx.restore();
  return true;
}

/* ==========================================================================
 * KARAKTER / NPC  (paperdoll - katman katman ayni izgara)
 * ========================================================================== */
/**
 * Karakterin ayaktan tepeye yuksekligi (dunya pikseli): 20 px figur + 3 px sapka
 * payi. Isim etiketi bunun ustune yazilir; hucre (32) degil, cizimin kendisi.
 */
export const KARAKTER_TEPE = 23;
/** Karakter figurunun boyu (iskelet FIGUR_BOY ile ayni): tiklama kutusu bu kadar uzun. */
export const KARAKTER_BOY = 20;

/**
 * Paperdoll: katmanlar ust uste ayni izgarada cizilir.
 *
 * Tum katmanlar AYNI kare olcusunu paylasmalidir (hepsi ayni sheet duzeni).
 * Kare 32x32 oldugu icin cizimin ustunde ve yaninda bos alan vardir -
 * sapka, mizrak, sirt cantasi tasmadan sigar.
 */
export function drawCharacter(ctx, layerNames, dirIndex, frame, x, y) {
  for (const name of layerNames) {
    blitFrame(ctx, img(PATHS.character(name)), frame, dirIndex, x, y);
  }
}

/** Karakter katmaninin kare olcusu (golge/etiket hesabi icin). */
export function characterFrameSize(layerName) {
  return frameSize(img(PATHS.character(layerName)));
}

/* ==========================================================================
 * KAYNAK NODE (agac, tas, cali...)  - tek parca PNG, serbest olcu
 * ========================================================================== */
export function drawNode(ctx, def, state, x, y, kare = 0) {
  const dosya = nodeSpriteFile(def, state);
  // Dolu hal serit (def.kare > 1): kare genisliginde dilim; bos hal tek parca
  if (state !== 'empty' && def.kare > 1) {
    const image = img(PATHS.sprite(dosya));
    if (!image) return;
    const w = image.width / def.kare, h = image.height;
    ctx.drawImage(image, kare * w, 0, w, h, Math.round(x - w / 2), Math.round(y - h), w, h);
    return;
  }
  drawWorldSprite(ctx, dosya, x, y);
}

/** Node'un o anki haline karsilik gelen PNG. Bos hali yoksa dolu hali cizilir. */
export function nodeSpriteFile(def, state) {
  return state === 'empty' ? (def.spriteEmpty || def.sprite) : def.sprite;
}

/* ==========================================================================
 * ISTASYON  - tek parca PNG, serbest olcu
 * ========================================================================== */
export function drawStation(ctx, def, x, y) {
  drawWorldSprite(ctx, def.sprite, x, y);
}

/* ==========================================================================
 * ARAZI YAPISI  (BLOK E2) - istasyonla ayni kural: tek parca PNG
 * ========================================================================== */
export function drawBuild(ctx, def, state, x, y, damaged = false) {
  drawWorldSprite(ctx, buildSpriteFile(def, state, damaged), x, y);
}

/* ==========================================================================
 * TARLA + UZERINDEKI EKIN
 *
 * Toprak ve ekin AYRI cizilir, iki ayri gecistedir: toprak ZEMINDIR (renderer
 * _drawTarlaZemini, golgelerden once), ekin dik durur ve ayak sirasina girer.
 * Toprak sulanmisligina gore degisir, ekin asamasina gore; ikisini tek sprite'a
 * gomseydik her ekin icin (asama x sulu/kuru) kadar PNG gerekirdi.
 *
 * Ekin cizimi tek SERITTIR - asamalar yan yana. Hucre genisligi PNG
 * genisligi / asama sayisi; yani asama sayisi veriden gelir, burada
 * tekrar yazilmaz.
 * ========================================================================== */
/** Tarlanin topragi. Yikik once bakilir (kapidaki gibi): sulanmis yikik tarla YIKIK gorunur. */
export function drawFarmSoil(ctx, def, x, y, { wet = false, damaged = false } = {}) {
  drawWorldSprite(ctx, wet && !damaged && def.spriteWet ? def.spriteWet : buildSpriteFile(def, null, damaged), x, y);
}

const asamaSayisi = (crop) => Math.max(1, crop.stages ?? 4);

/** Ekin seridinin tek hucresi. Ekin bilinmiyorsa ya da resmi yuklenmediyse null. */
export function cropFrameSize(crop) {
  const image = crop?.sprite ? img(PATHS.sprite(crop.sprite)) : null;
  return image ? { w: Math.floor(image.width / asamaSayisi(crop)), h: image.height } : null;
}

/** Ekinin o asamasi. @param x,y AYAK noktasi (karonun alt-ortasi) */
export function drawCrop(ctx, crop, stage, x, y) {
  const k = cropFrameSize(crop);
  if (!k) return;
  const i = Math.max(0, Math.min(asamaSayisi(crop) - 1, stage | 0));
  ctx.drawImage(img(PATHS.sprite(crop.sprite)), i * k.w, 0, k.w, k.h,
    Math.round(x - k.w / 2), Math.round(y - k.h), k.w, k.h);
}

/**
 * Kapinin acik hali AYRI PNG. Yikik hali de oyle (aidat odenmemis arazi).
 * Yikik once bakilir: yikik bir kapi hem acik hem yikiktir, ikisinden
 * gorunmesi gereken YIKIK olandir.
 */
export function buildSpriteFile(def, state, damaged = false) {
  if (damaged && def.spriteRuined) return def.spriteRuined;
  return state === 'open' && def.spriteOpen ? def.spriteOpen : def.sprite;
}

/* ==========================================================================
 * PAZAR STANDI  (BLOK E3) - dort yon AYRI PNG
 * ========================================================================== */
export function drawStall(ctx, def, dirIndex, x, y) {
  drawWorldSprite(ctx, stallSpriteFile(def, dirIndex), x, y);
}

export function stallSpriteFile(def, dirIndex) {
  return def?.sprite?.[DIRECTIONS[dirIndex] ?? 'down'] || def?.sprite?.down || null;
}

/* ==========================================================================
 * MOB  - animasyonlu sheet, kare olcusu PNG'den
 * ========================================================================== */
export function drawMob(ctx, def, dirIndex, frame, x, y) {
  blitFrame(ctx, img(PATHS.sprite(def.sheet)), frame, dirIndex, x, y);
}

/**
 * OLU HALI - ayri bir PNG, tek kare.
 *
 * Sayfaya bes+inci satir eklenmedi: hucre olcusu PNG'nin YUKSEKLIGINDEN
 * okunuyor (yukseklik / 4), satir eklemek butun mob'larin olcusunu bozardi.
 * Yikik yapilarda da ayni yol secilmisti (spriteRuined).
 *
 * Cizimi olmayan mob icin hicbir sey cizilmez - eskiden zaten oyleydi,
 * yani yeni bir mob eklemek olu cizimi yapmadan da calisir.
 */
export function drawMobDead(ctx, def, x, y) {
  if (!def.spriteDead) return;
  const image = img(PATHS.sprite(def.spriteDead));
  if (!image) return;
  ctx.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height));
}

/** Mob'un kare olcusu (golge/can cubugu hesabi icin). */
export function mobFrameSize(def) {
  return frameSize(def?.sheet ? img(PATHS.sprite(def.sheet)) : null);
}

/**
 * LESIN olcusu. Ayri bir PNG oldugu icin ayri olculur.
 *
 * Onemi: hedef halkasi ve etiket sprite'in YUKSEKLIGINE gore konuyor.
 * Canli olcusu kullanilirsa halka yatan lesin epey USTUNDE kalir ve
 * oyuncu neyi hedefledigini goremez.
 */
export function mobDeadSize(def) {
  const im = def?.spriteDead ? img(PATHS.sprite(def.spriteDead)) : null;
  return im ? { w: im.width, h: im.height } : null;
}

/* ==========================================================================
 * ITEM IKONU  (hem dunyada dusen esya hem UI icin)
 * ========================================================================== */
export const ITEM_CELL = 16;
export const ITEM_COLS = 8;

export function drawItemIcon(ctx, iconIndex, x, y, scale = 1) {
  const image = img(PATHS.items);
  if (!image) return;
  const sx = ((iconIndex ?? 0) % ITEM_COLS) * ITEM_CELL;
  const sy = Math.floor((iconIndex ?? 0) / ITEM_COLS) * ITEM_CELL;
  const size = ITEM_CELL * scale;
  ctx.drawImage(image, sx, sy, ITEM_CELL, ITEM_CELL, Math.round(x - size / 2), Math.round(y - size), size, size);
}

/* ==========================================================================
 * E ROZETI  (yakindaki hedefin ustunde beliren tus)
 * ========================================================================== */
const ROZET_HUCRE = 16;

/**
 * @param kare   belirme karesi (0..2; 2 = duran hal)
 * @param soluk  true: E'ye basmak ise yaramayacak
 * @param x,y    ALT-ORTA nokta, TAM SAYI cihaz pikseli (burada yuvarlanmaz)
 */
export function drawRozet(ctx, kare, soluk, x, y, olcek) {
  const image = img(PATHS.rozet);
  if (!image) return;
  const h = ROZET_HUCRE, boy = h * olcek;
  ctx.drawImage(image, kare * h, soluk ? h : 0, h, h, x - boy / 2, y - boy, boy, boy);
}

/* ==========================================================================
 * UI ATLASI  (ui.png icindeki parcalarin koordinatlari)
 * assets/sprites/ui/_LAYOUT.txt ile birebir ayni olmali.
 * ========================================================================== */
export const UI = {
  panel:      { x: 0,  y: 0,  w: 48, h: 48, corner: 8 },
  slot:       { x: 48, y: 0,  w: 16, h: 16 },
  slotSel:    { x: 64, y: 0,  w: 16, h: 16 },
  slotLocked: { x: 80, y: 0,  w: 16, h: 16 },
  targetRing: { x: 96, y: 0,  w: 16, h: 16 },
  barFrame:   { x: 0,  y: 48, w: 64, h: 8 },
  barHp:      { x: 0,  y: 56, w: 64, h: 6 },
  barSt:      { x: 0,  y: 62, w: 64, h: 6 },
  barXp:      { x: 0,  y: 68, w: 64, h: 6 },
  barGather:  { x: 0,  y: 74, w: 64, h: 6 },
  button:     { x: 64, y: 64, w: 64, h: 16 },
  cursor:     { x: 0,  y: 80, w: 16, h: 16 },
};

export function drawUI(ctx, part, dx, dy, dw = part.w, dh = part.h) {
  const image = img(PATHS.ui);
  if (!image) return;
  ctx.drawImage(image, part.x, part.y, part.w, part.h, Math.round(dx), Math.round(dy), dw, dh);
}

/** Hedef vurgu cercevesi - node/mob uzerine. */
export function drawTargetRing(ctx, x, y, size = 16) {
  const image = img(PATHS.ui);
  if (!image) return;
  const p = UI.targetRing;
  ctx.drawImage(image, p.x, p.y, p.w, p.h, Math.round(x - size / 2), Math.round(y - size), size, size);
}
