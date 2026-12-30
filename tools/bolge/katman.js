/**
 * tools/bolge/katman.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin karo setleri ve zemin katmanlari: araziden (arazi.js) Tiled'in
 * gid dizilerine. Buyuk haritayi yazan gen-bolge.js ile kucuk yer haritalarini
 * yazan gen-yerler.js ortak kullanir: ikisinde de ayni yere ayni karo duser.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import { hash } from '../dunya/firca.js';
import { zeminKatmanlari, koseBiti } from '../dunya/harita.js';
import { bolgeId } from '../dunya/bolgeDuzen.js';
import { DOGA } from './arazi.js';
import { SPAWN_SETI } from './kasabaSpawn.js';

const DOGA_SETI = { [DOGA.orman]: 'orman_taban', [DOGA.bozkir]: 'bozkir', [DOGA.kayalik]: 'kayalik' };

/**
 * Karo setlerini sirayla okur: firstgid = onceki firstgid + (onceki en buyuk id + 1).
 * @param {string[]} adlar set adlari, haritadaki sirayla
 * @param {string} klasor setlerin klasoru, haritanin dosyasina gore
 * @returns {{ ilkGid: Record<string, number>, tilesets: { firstgid: number, source: string }[],
 *   karolar: Map<string, { set: string, id: number, gid: number, w: number, h: number, pay: number, ozellik: object }>, sonraki: number }}
 *   karolar: nesne ve spawn setlerinin karolari, adiyla (spawn'da turu). pay: oyundaki ayak, resmin altindan bu kadar
 *   px yukarida (ayakPay); ozellik: karonun Tiled ozellikleri. sonraki: listeye eklenecek setin firstgid'i
 */
export function setleriOku(adlar, klasor = '../tilesets') {
  const ilkGid = {}, tilesets = [], karolar = new Map();
  let siradaki = 1;
  for (const ad of adlar) {
    const def = JSON.parse(fs.readFileSync(new URL(`../../assets/tilesets/${ad}.tsj`, import.meta.url), 'utf8'));
    ilkGid[ad] = siradaki;
    tilesets.push({ firstgid: siradaki, source: `${klasor}/${ad}.tsj` });
    if (ad.endsWith('_nesne') || ad === SPAWN_SETI) for (const t of def.tiles) {
      const ozellik = Object.fromEntries((t.properties || []).map((p) => [p.name, p.value]));
      karolar.set(t.type, { set: ad, id: t.id, gid: siradaki + t.id, w: t.width ?? t.imagewidth, h: t.height ?? t.imageheight, pay: ozellik.ayakPay ?? 0, ozellik });
    }
    siradaki += Math.max(def.tilecount - 1, ...(def.tiles || []).map((t) => t.id)) + 1;
  }
  return { ilkGid, tilesets, karolar, sonraki: siradaki };
}

/**
 * Arazinin karo katmanlari: { cim, acik_cim, doga, yol, tas_yol, kum, su, derin, yukselti, sinir },
 * her biri H*W gid dizisi (0 = bos). parca: kasaba parcasinin dikdortgeni { x, y, w, h }.
 */
export function zeminVerileri({ W, H, kose, doga, yukselti, sinir }, ilkGid, parca) {
  const zemin = zeminKatmanlari(kose, ilkGid.meadow_zemin);
  const cesit = (x, y) => Math.floor(hash(x, y, 77) * 3);
  const bolge = (set, bit, x, y) => (bit ? ilkGid.bolge_zemin + bolgeId(set, bit, cesit(x, y)) : 0);
  const dogaVeri = [], tas = [], dogaKose = Array.from({ length: H + 1 }, (_, y) => doga.subarray(y * (W + 1), (y + 1) * (W + 1)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.max(dogaKose[y][x], dogaKose[y][x + 1], dogaKose[y + 1][x], dogaKose[y + 1][x + 1]);
    dogaVeri.push(d ? bolge(DOGA_SETI[d], koseBiti(dogaKose, x, y, (v) => v === d), x, y) : 0);
    tas.push(bolge('tas_yol', koseBiti(kose, x, y, (c) => c === 't'), x, y));
    // Parcanin disindaki yol cim sacaksiz karodur; tas yola degdigi karede altina kadar surer (arada cim seridi kalmaz)
    if (x >= parca.x && x < parca.x + parca.w && y >= parca.y && y < parca.y + parca.h) continue;
    const toprak = koseBiti(kose, x, y, (c) => c === 'p');
    zemin.yol[y * W + x] = toprak ? bolge('toprak_yol', koseBiti(kose, x, y, (c) => c === 'p' || c === 't'), x, y) : 0;
  }
  const yerel = (dizi, set) => Array.from(dizi, (id) => (id < 0 ? 0 : ilkGid[set] + id));
  return { ...zemin, doga: dogaVeri, tas_yol: tas, yukselti: yerel(yukselti, 'yukselti_zemin'), sinir: yerel(sinir, 'sinir_zemin') };
}
