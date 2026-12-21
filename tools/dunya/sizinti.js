/**
 * tools/dunya/sizinti.js
 * ---------------------------------------------------------------------------
 * KENAR SIZINTISI: oyuncu baslangictan yuruyerek haritanin dis halkasindaki
 * (x=0, y=0, x=W-1, y=H-1) bir kareye varabiliyor mu? Varabiliyorsa sinir
 * boyasinda bosluk var demektir (oyuncu haritanin ucundan disari bakar).
 * Yurume gecidi (walk portal) icindeki kenar kareleri sizinti SAYILMAZ.
 *
 * Kati = harita disi ya da map.collision[i] !== 0. Spawn engelleri
 * (agac, tezgah...) bilerek SAYILMAZ: kenar kapali olmali, nesneye guvenilmez.
 *
 * BOS GECME: baslangic noktasi yoksa ya da hepsi kati karedeyse yayilma hic
 * baslamaz ve toplam 0 olur - ama hicbir sey denetlenmemistir. `baslangic`
 * yayilmanin basladigi (yurunur, ayri) kare sayisidir; 0 ise cagiran test
 * "denetlemedi" demelidir.
 * ---------------------------------------------------------------------------
 */

/** @returns {{ toplam: number, kareler: Array<[number, number]>, baslangic: number }} kareler y sonra x sirali */
export function sizintiBul(map) {
  const W = map.width, H = map.height, tw = map.tileWidth, th = map.tileHeight;
  const kati = (x, y) => !map.inBounds(x, y) || map.collision[y * W + x] !== 0;

  // Baslangiclar: player_start ve butun varis noktalari (piksel -> kare)
  const baslar = [];
  const ps = map.findZone('player_start');
  if (ps) baslar.push([Math.floor((ps.x + (ps.width || 0) / 2) / tw), Math.floor((ps.y + (ps.height || 0) / 2) / th)]);
  for (const e of map.entries) baslar.push([Math.floor(e.x / tw), Math.floor(e.y / th)]);

  const gorulen = new Uint8Array(W * H);
  const sira = [];
  for (const [x, y] of baslar) {
    if (kati(x, y) || gorulen[y * W + x]) continue;
    gorulen[y * W + x] = 1;
    sira.push([x, y]);
  }
  const baslangic = sira.length;
  for (let i = 0; i < sira.length; i++) {
    const [x, y] = sira[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (kati(nx, ny) || gorulen[ny * W + nx]) continue;
      gorulen[ny * W + nx] = 1;
      sira.push([nx, ny]);
    }
  }

  const gecitte = (x, y) => {
    const cx = x * tw + tw / 2, cy = y * th + th / 2;
    return map.walkPortals.some((p) => cx >= p.x && cx < p.x + p.w && cy >= p.y && cy < p.y + p.h);
  };
  const kareler = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!gorulen[y * W + x]) continue;
      if (x !== 0 && y !== 0 && x !== W - 1 && y !== H - 1) continue;
      if (!gecitte(x, y)) kareler.push([x, y]);
    }
  }
  return { toplam: kareler.length, kareler, baslangic };
}
