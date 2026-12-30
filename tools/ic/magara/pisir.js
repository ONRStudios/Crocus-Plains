/**
 * tools/ic/magara/pisir.js
 * ---------------------------------------------------------------------------
 * Boyanmis zemine (boya.js) kopru, basamak, basma tasi ve yapisik susleri isler,
 * sonra resmi karo setine cevirir.
 *
 * SAYFA: ilk kat.H satir haritanin kendisidir (karo no = b * W + a), yani haritadaki
 * her karo setteki kendi yerinden okunur. Altindaki satirlarda suyun geri kalan uc
 * karesi durur; yalniz kareden kareye degisen karolar oraya yazilir.
 * ---------------------------------------------------------------------------
 */
import { encodePNG } from '../../png.js';
import * as C from './cizim.js';
import { KARE_MS } from './boya.js';
import { KARO } from './sekil.js';

const K = 16;

/** Cizimi { t, ox, oy } butun su karelerine basar: dayanagi (x, y) pikseline gelir. */
function bas({ W, H, kareler }, { t, ox, oy }, x, y) {
  const x0 = Math.round(x - ox), y0 = Math.round(y - oy);
  for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) {
    const s = (j * t.w + i) * 4, px = x0 + i, py = y0 + j, alfa = t.d[s + 3] / 255;
    if (!alfa || px < 0 || py < 0 || px >= W || py >= H) continue;
    const o = (py * W + px) * 4;
    for (const resim of kareler) for (let c = 0; c < 3; c++) resim[o + c] = resim[o + c] * (1 - alfa) + t.d[s + c] * alfa;
  }
}

/** Terasin yuzu bu sutunda hangi satirlarda? [ust, alt] px; basamak oraya oturur. */
function terasYuzu({ W, teras }, x, y) {
  const satirlar = [];
  for (let j = y - 110; j < y + 60; j++) if (teras[j * W + x]) satirlar.push(j);
  if (!satirlar.length) throw new Error(`basamağın oturacağı teras yok (${x / K}, ${y / K}): tools/ic/magara/plan.js 'merdiven'`);
  return [satirlar[0], satirlar.at(-1)];
}

/** Gecitleri ve islenen susleri ([cizim, px, py]) resme basar; resim yerinde degisir. */
export function isle(kat, resim, islenen) {
  for (const p of kat.kopru) {
    const x = Math.floor(p.x), y = Math.floor(p.y), en = (Math.ceil(p.x + p.en) - x) * K, boy = (Math.ceil(p.y + p.boy) - y) * K;
    bas(resim, en > boy ? C.kopru(en, boy) : C.kopruDik(en, boy), x * K, y * K);
  }
  for (const [x, y, en] of kat.merdiven) {
    const orta = Math.round(x - en / 2) * K + en * K / 2, [ust, alt] = terasYuzu(resim, orta, Math.round(y) * K);
    bas(resim, C.basamak(en * K - 6, alt - ust + 4), orta, alt + 4);
  }
  for (const [x, y] of kat.tas) bas(resim, C.basmaTasi(Math.round(x * 3)), x * K, y * K);
  for (const [cizim, x, y] of islenen) bas(resim, cizim, x, y);
}

/* -------------------------------------------------------------------- karo seti */
/** Karonun adi (shared/tiles.js): yuruyus sesi ve onizleme rengi bundan. Kayanin alttan iki karosu on yuzdur. */
function karoAdi(izgara, a, b) {
  switch (izgara[b][a]) {
    case KARO.SU: return 'su_magara';
    case KARO.UCURUM: return 'magara_ucurum';
    case KARO.TERAS: return 'magara_duvar';
    case KARO.KAYA: return izgara[b + 1]?.[a] || izgara[b + 2]?.[a] ? 'magara_duvar' : 'magara_kaya';
    default: return 'magara_zemin';
  }
}

/** Karonun pikselleri `kaynak` resminden `hedef` resmine. Iki resmin eni ayni. */
function karoKopyala(hedef, kaynak, W, [ha, hb], [ka, kb]) {
  for (let y = 0; y < K; y++) {
    const s = ((kb * K + y) * W * K + ka * K) * 4, h = ((hb * K + y) * W * K + ha * K) * 4;
    hedef.set(kaynak.subarray(s, s + K * 4), h);
  }
}

/** Dort karede ayni olmayan karolar (su ve kiyisi). */
function oynayanKarolar(kat, { W, kareler }) {
  const [ilk, ...kalan] = kareler, satir = (resim, s) => Buffer.from(resim.buffer, resim.byteOffset + s, K * 4), out = [];
  for (let b = 0; b < kat.H; b++) for (let a = 0; a < kat.W; a++) {
    const degisir = Array.from({ length: K }, (_, y) => ((b * K + y) * W + a * K) * 4)
      .some((s) => kalan.some((resim) => satir(resim, s).compare(satir(ilk, s))));
    if (degisir) out.push([a, b]);
  }
  return out;
}

/** Boyanmis kattan karo seti: { tsj, png }. */
export function karoSeti(id, kat, resim) {
  const { W, H } = kat, oynayan = oynayanKarolar(kat, resim), ek = resim.kareler.length - 1;
  const satirlar = H + Math.ceil(oynayan.length * ek / W), sayfa = new Uint8Array(W * K * satirlar * K * 4);
  sayfa.set(resim.kareler[0]);
  const tiles = Array.from({ length: W * H }, (_, i) => ({ id: i, type: karoAdi(resim.karolar, i % W, Math.floor(i / W)) }));
  oynayan.forEach(([a, b], i) => {
    const animation = [{ tileid: b * W + a, duration: KARE_MS }];
    for (let n = 0; n < ek; n++) {
      const no = W * H + i * ek + n;
      karoKopyala(sayfa, resim.kareler[n + 1], W, [no % W, Math.floor(no / W)], [a, b]);
      animation.push({ tileid: no, duration: KARE_MS });
    }
    tiles[b * W + a].animation = animation;
  });
  const tsj = {
    type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: id,
    image: `${id}.png`, imagewidth: W * K, imageheight: satirlar * K, tilewidth: K, tileheight: K,
    columns: W, tilecount: W * satirlar, margin: 0, spacing: 0,
    properties: [{ name: 'yuzey', type: 'bool', value: false }],                    // yuzey maskesi yok: istemci aramasin
    tiles,
  };
  return { tsj, png: encodePNG(W * K, satirlar * K, sayfa) };
}
