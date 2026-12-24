/**
 * tools/bolge/canli.js
 * ---------------------------------------------------------------------------
 * BUYUK BOLGENIN `canli` KATMANI (bicim: shared/canliKatman.js): balik ve ordek yolu
 * elipsleri, kus alanlari (yerleri tarif.js `canli`) ve kasaba parcasinin kendi canlilari.
 * Bocekler burada yazilmaz: arilari, ugur boceklerini ve cekirgeleri bitkiler tasir.
 * ---------------------------------------------------------------------------
 */
import { hash } from '../dunya/firca.js';

const K = 16;
const ozellik = (name, type, value) => ({ name, type, value });

/** Elipsin butunu suda mi (cevresinden 24 nokta, kose harfleriyle). */
function suda({ kose }, x, y, rx, ry) {
  return Array.from({ length: 24 }, (_, i) => i / 24 * 2 * Math.PI).every((a) => {
    const tx = Math.floor(x + rx * Math.cos(a)), ty = Math.floor(y + ry * Math.sin(a));
    return [kose[ty]?.[tx], kose[ty]?.[tx + 1], kose[ty + 1]?.[tx], kose[ty + 1]?.[tx + 1]].every((c) => c === 'w' || c === 'd');
  });
}

/** Katmanin Tiled nesneleri, `id`siz (kimligi tools/gen-bolge.js verir). tarif.parca.canli: parcanin ham nesneleri. */
export function canliKatmani(arazi, tarif) {
  const { parca: P, canli: C } = tarif;
  const parcadan = P.canli.map(({ id, ...o }) => ({ ...o, x: o.x + P.x * K, y: o.y + P.y * K }));
  const temel = (name, x, y, w, h) => ({ name, type: '', rotation: 0, visible: true, x: x * K, y: y * K, width: w * K, height: h * K });
  const elips = (ad, x, y, rx, ry, hiz) => {
    if (!suda(arazi, x, y, rx, ry)) throw new Error(`tarif.js canli: ${ad} elipsi suda değil (${x},${y})`);
    return { ...temel(ad, x - rx, y - ry, rx * 2, ry * 2), ellipse: true, properties: [ozellik('hiz', 'float', hiz)] };
  };
  return [
    ...parcadan,
    ...C.ordekYolu.map(([x, y, rx, ry], i) => elips('ordek_yolu', x, y, rx, ry, i % 2 ? -0.11 : 0.12)),
    ...C.balik.map(([x, y, rx, ry]) => elips('balik', x, y, rx, ry, Math.round((0.3 + hash(x, y, 9) * 0.25) * 100) / 100 * (hash(y, x, 9) < 0.5 ? -1 : 1))),
    ...C.kusAlani.map(([x, y, w, h, sayi]) => ({ ...temel('kus_alani', x, y, w, h), properties: [ozellik('sayi', 'int', sayi)] })),
  ];
}
