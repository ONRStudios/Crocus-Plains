/**
 * tools/ic/magara/cizimOrtak.js
 * ---------------------------------------------------------------------------
 * Magara cizimlerinin ortak paletleri ve kucuk yardimcilari. Ayakta duranlar
 * ayakta.js ve catlak.js'te, zemine islenenler cizim.js'te.
 *
 * Her cizim { t, ox, oy } verir: t resim, (ox, oy) haritadaki noktasina oturan
 * piksel. Ayakta duranda bu ayagin ortasidir; altinda yalniz golge ve etek kalir.
 * ---------------------------------------------------------------------------
 */
import { sinirla } from '../../dunya/yer/ortak.js';

/* Paletler koyudan aciga. */
/** Dikit ve sutun tasi: magaranin zemininden sicak ve acik, uzaktan secilsin. */
export const TAS = ['#141014', '#2b252a', '#423b3e', '#5a514f', '#756a64', '#93877b', '#b3a693', '#cfc3ae'];
export const YAPRAK = ['#152019', '#1f3325', '#2c4a30', '#3e643a', '#588247', '#7da15a'];
export const HALAT = ['#4c3a25', '#7c6138', '#a98a55', '#cfb27b'];

const DAMA = [[-0.4, 0.1], [0.35, -0.15]];
/** 2x2 dama kaymasi: iki ton arasindaki gecis noktali olur. */
export const dama = (x, y) => DAMA[y & 1][x & 1];
/** Tonu dama gecisiyle tas rengine cevirir; en koyu ton kontura kalir. */
export const tasRengi = (v, x, y, kat = 1) => TAS[sinirla(Math.round(v + dama(x, y) * kat), 1, 7)];

/** Ayakta duran cizim: dayanak ayagin ortasi, resmin altindan `alt` px yukarida. */
export const ayaktan = (t, alt) => ({ t, ox: t.w / 2, oy: t.h - alt });
