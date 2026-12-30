/**
 * tools/dunya/canavar/parca.js
 * ---------------------------------------------------------------------------
 * Parcali canavarlarin (yarasa.js, orumcek.js) izgara yardimcilari: govde ve kanat ya da
 * bacak ayri harf izgaralaridir, kare bunlarin ust uste basilmasidir. Izgara = [satir, ...].
 * ---------------------------------------------------------------------------
 */

/** en x boy kare: [izgara, x, y] parcalari sirayla basilir (arkadaki once); '.' bostur. */
export function birlestir(en, boy, ...parcalar) {
  const kare = Array.from({ length: boy }, () => Array(en).fill('.'));
  for (const [izgara, ox, oy] of parcalar) {
    izgara.forEach((satir, y) => [...satir].forEach((h, x) => { if (h !== '.') kare[oy + y][ox + x] = h; }));
  }
  return kare.map((satir) => satir.join(''));
}

/** Izgaranin yatay aynasi; koyu = { harf: bir ton koyusu } (isik soldan gelir, sag yan golgede). */
export const koyuAyna = (izgara, koyu) => izgara.map((s) => [...s].reverse().map((h) => koyu[h] || h).join(''));
