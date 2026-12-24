/**
 * shared/zeminTuru.js
 * ---------------------------------------------------------------------------
 * Bir noktanin zemin turu (cim/yol/kum/su/derin...). Kaynak: zemin setinin
 * Wang takimlari. Wang kose karosu dort kosesini ayri renkle tasir; piksel
 * ayagin karo icindeki ceyregine bakilir. Katmanlar USTTEN ALTA taranir: ilk
 * katmanin karosu o koseyi iceriyorsa tur odur.
 *
 * Dort kose biti: sol ust 1, sag ust 2, sol alt 4, sag alt 8.
 * ---------------------------------------------------------------------------
 */

/** Tiled corner wangid sirasi: [0]=ust, [1]=sag ust, [2]=sag, [3]=sag alt, [4]=alt, [5]=sol alt, [6]=sol, [7]=sol ust. */
const KOSE_INDEKS = [[7, 1], [1, 2], [5, 4], [3, 8]];

/** harita -> gid -> { tur, bit }. Harita basina bir kez hesaplanir. */
export function zeminTablosu(map) {
  const tablo = new Map();
  for (const ts of map.tilesets) {
    const def = ts.def;
    if (!def) continue;
    // once Wang karolari (kose maskesi), sonra tipli ama Wang'da olmayanlar (tam, 15)
    for (const ws of def.wangsets || []) {
      if (ws.type !== 'corner') continue;
      for (const wt of ws.wangtiles || []) {
        let bit = 0, renk = 0;
        for (const [i, b] of KOSE_INDEKS) {
          const r = wt.wangid[i];
          if (r > 0) { bit |= b; renk = r; }
        }
        if (!bit) continue;
        const ad = ws.colors?.[renk - 1]?.name;
        if (ad) tablo.set(ts.firstgid + wt.tileid, { tur: ad, bit });
      }
    }
    for (const t of def.tiles || []) {
      const gid = ts.firstgid + t.id;
      const tur = t.type || t.class;
      if (tur && !tablo.has(gid)) tablo.set(gid, { tur, bit: 15 });
    }
  }
  return tablo;
}

/** Piksel ayagin karo icindeki ceyregi: 1 sol ust, 2 sag ust, 4 sol alt, 8 sag alt. */
export function koseBiti(x, y) {
  const sag = ((x % 16) + 16) % 16 >= 8;
  const alt = ((y % 16) + 16) % 16 >= 8;
  return (alt ? 4 : 1) << (sag ? 1 : 0);
}

/** Hucrenin belirli kosesinin zemin turu; yoksa null. */
function koseTuru(map, tablo, tx, ty, bit) {
  const kat = map.tileLayers;
  const i = ty * map.width + tx;
  for (let l = kat.length - 1; l >= 0; l--) {
    const L = kat[l];
    if (L.aboveEntities) continue;
    const e = tablo.get(L.data[i]);
    if (e && (e.bit & bit)) return e.tur;
  }
  return null;
}

/** (x, y) piksel noktasinin zemin turu; harita disi ya da bos ise null. */
export function ayakZemini(map, tablo, x, y) {
  const tx = Math.floor(x / 16), ty = Math.floor(y / 16);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return null;
  return koseTuru(map, tablo, tx, ty, koseBiti(x, y));
}

/**
 * Hucre basina: 0 kara, 1 su (dort kose su/derin), 2 derin (dort kose derin).
 * Koseler yalniz su ya da derin karosu olan hucrede sorulur: buyuk haritanin yarim
 * milyon hucresinin cogu karadir, hepsini sormak acilisi uzatir.
 */
export function suIzgarasi(map, tablo) {
  const W = map.width, izg = new Uint8Array(W * map.height), bakildi = new Uint8Array(izg.length);
  const suGid = new Uint8Array(Math.max(0, ...tablo.keys()) + 1);
  for (const [gid, { tur }] of tablo) if (tur === 'su' || tur === 'derin') suGid[gid] = 1;
  for (const L of map.tileLayers) {
    if (L.aboveEntities) continue;
    for (let i = 0; i < izg.length; i++) {
      if (!suGid[L.data[i]] || bakildi[i]) continue;
      bakildi[i] = 1;
      let su = 0, derin = 0;
      for (const b of [1, 2, 4, 8]) {
        const t = koseTuru(map, tablo, i % W, Math.floor(i / W), b);
        if (t === 'su' || t === 'derin') su++;
        if (t === 'derin') derin++;
      }
      izg[i] = derin === 4 ? 2 : su === 4 ? 1 : 0;
    }
  }
  return izg;
}
