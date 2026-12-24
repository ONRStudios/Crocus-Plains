/**
 * tools/gen-meadow-nesne.js
 * ---------------------------------------------------------------------------
 * Yeni dunya NESNE karo setini uretir (Tiled "resim koleksiyonu"):
 *
 *   assets/sprites/dunya/<ad>.png          nesnenin kare kare yan yana seridi
 *   assets/sprites/dunya/<ad>.yuzey.png    gece yuzey maskesi (kulube, agaclar, fener)
 *   assets/tilesets/meadow_nesne.tsj       her resim bir karo; type = ad
 *
 * Cizim kodu onaylanan taslaktan tasindi (tools/dunya/nesne.js); tablo ve ozellik
 * degerleri tools/dunya/nesneSeti.js, maske kurali tools/dunya/maske.js, yazma ve
 * kalici kimlik kurali tools/dunya/nesneYaz.js icinde.
 *
 * GUVENLIK: Var olan dosyanin uzerine yazmaz. Ustune yazmak: npm run gen:nesne:force
 * ---------------------------------------------------------------------------
 */
import { NESNELER } from './dunya/nesneSeti.js';
import { nesneSetiYaz } from './dunya/nesneYaz.js';

nesneSetiYaz('meadow_nesne', NESNELER, { force: process.argv.includes('--force'), komut: 'npm run gen:nesne:force' });
