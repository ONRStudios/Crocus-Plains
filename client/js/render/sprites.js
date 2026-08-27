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
import { img, PATHS } from '../assets.js';

/* Karakter/mob sheet duzeni: 4 sutun (frame) x 4 satir (yon) */
export const FRAMES_PER_DIR = 4;
export const WALK_FRAME_MS = 150;

/** Yuruyus animasyon karesi (0..3). Duruyorsa 0. */
export function walkFrame(moving, timeMs, offset = 0) {
  if (!moving) return 0;
  return Math.floor((timeMs + offset) / WALK_FRAME_MS) % FRAMES_PER_DIR;
}

/**
 * Spritesheet'ten tek hucre cizer.
 * @param cell   hucre boyutu (kare)
 * @param col    sutun (frame)
 * @param row    satir (yon)
 * @param dx,dy  hedef SOL-UST kosesi
 */
function blitCell(ctx, image, cell, col, row, dx, dy) {
  if (!image) return;
  ctx.drawImage(image, col * cell, row * cell, cell, cell, dx, dy, cell, cell);
}

/**
 * Izgara indeksinden (satir-major) hucre cizer.
 * @param cols  sheet'teki sutun sayisi
 */
function blitIndex(ctx, image, cell, index, cols, dx, dy) {
  if (!image) return;
  const sx = (index % cols) * cell;
  const sy = Math.floor(index / cols) * cell;
  ctx.drawImage(image, sx, sy, cell, cell, dx, dy, cell, cell);
}

/* ==========================================================================
 * KARAKTER / NPC  (paperdoll - katman katman ayni izgara)
 * ========================================================================== */
export const CHAR_CELL = 16;

export function drawCharacter(ctx, layerNames, dirIndex, frame, x, y) {
  const dx = Math.round(x - CHAR_CELL / 2);
  const dy = Math.round(y - CHAR_CELL);
  for (const name of layerNames) {
    blitCell(ctx, img(PATHS.character(name)), CHAR_CELL, frame, dirIndex, dx, dy);
  }
}

/* ==========================================================================
 * KAYNAK NODE (agac, tas, cali...)
 * ========================================================================== */
export function drawNode(ctx, def, state, x, y) {
  const cell = def.cell ?? 32;
  const index = state === 'empty' ? def.spriteEmpty : def.spriteFull;
  const image = img(PATHS.sprite(def.sheet));
  if (!image) return;
  const cols = Math.max(1, Math.floor(image.width / cell));
  blitIndex(ctx, image, cell, index, cols, Math.round(x - cell / 2), Math.round(y - cell));
}

/* ==========================================================================
 * ISTASYON
 * ========================================================================== */
export function drawStation(ctx, def, x, y) {
  const cell = def.cell ?? 32;
  const image = img(PATHS.sprite(def.sheet));
  if (!image) return;
  const cols = Math.max(1, Math.floor(image.width / cell));
  blitIndex(ctx, image, cell, def.sprite ?? 0, cols, Math.round(x - cell / 2), Math.round(y - cell));
}

/* ==========================================================================
 * MOB
 * ========================================================================== */
export function drawMob(ctx, def, dirIndex, frame, x, y) {
  const cell = def.cell ?? 16;
  const image = img(PATHS.sprite(def.sheet));
  if (!image) return;
  blitCell(ctx, image, cell, frame, dirIndex, Math.round(x - cell / 2), Math.round(y - cell));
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
