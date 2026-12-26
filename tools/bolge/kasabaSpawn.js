/**
 * tools/bolge/kasabaSpawn.js
 * ---------------------------------------------------------------------------
 * KASABANIN CALISAN PARCALARI: kucuk haritadaki (assets/maps/meadowbrook.tmj) spawn'lar,
 * tezgahlar, kiralik binalar, kapilar ve giris noktalari buyuk haritaya buradan gecer.
 * Yerleri parcanin konumu kadar kayar, baska hicbir ozellikleri degismez.
 *
 * Gelmeyen uc sey: dusman balciklar (kasaba guvenlidir, canavar ovada dogar), eski guvenli
 * bolge (sinir artik buyuk haritanin `kasaba` zonu) ve player_start (gen-bolge.js koyar).
 *
 * El isi SESSIZCE KAYBOLMAZ: taninmayan zon ve baska setin karosu `sorunlar`a yazilir. Buyuk
 * haritanin ekledigi bir seye (ev, sur, su, kat duvari) dusen nesneyi cakisanlar() bulur.
 * Ikisinde de uretim durur.
 * ---------------------------------------------------------------------------
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLAYER_HITBOX } from '../../shared/constants.js';
import { footRect } from '../../shared/movement.js';
import { nesneleriCoz, tabanHucreleri, cizimKutusu } from '../../shared/nesne.js';
import { TiledMap } from '../../shared/tiledMap.js';
import { readTilesetDefs } from '../../server/game/tilesetDefs.js';
import { spawnAyak } from '../../server/game/spawns.js';

const K = 16, PARCA_REL = 'assets/maps/meadowbrook.tmj';
const PARCA_YOLU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..', PARCA_REL);
export const SPAWN_SETI = 'meadow_spawn';

const GELMEYEN_SPAWN = 'mob_slime', GELEN_ZON = ['door', 'portal', 'entry'], GELMEYEN_ZON = ['player_start', 'safe'];

const parcaAc = (tmj) => new TiledMap(tmj, PARCA_REL, { tilesetDefs: readTilesetDefs(tmj, PARCA_YOLU) });
const adi = (o) => (o.name ? `${o.kind} "${o.name}"` : o.kind);
const kare = (x, y) => `${Math.floor(x / K)},${Math.floor(y / K)}`;

/** Parcanin buyuk haritaya gelen nesneleri, oyunun okudugu halleriyle: { spawns, stalls, buildings, zones }. */
const gelenler = (map) => ({
  spawns: map.spawns.filter((o) => o.kind !== GELMEYEN_SPAWN),
  stalls: map.objectLayers.stalls ?? [],
  buildings: map.objectLayers.buildings ?? [],
  zones: map.zones.filter((z) => GELEN_ZON.includes(z.kind)),
});

/**
 * @param {object} parcaTmj kucuk haritanin ham JSON'u (degismez)
 * @param {{ x: number, y: number }} P parcanin buyuk haritadaki sol ust karosu
 * @param {number} [spawnGid] buyuk haritada meadow_spawn'in ilk gid'i; verilmezse karolar parcadaki numarayla kalir
 * @returns {{ spawnlar: object[], tezgahlar: object[], binalar: object[], zonlar: object[], sorunlar: string[] }}
 *   ham Tiled nesneleri, buyuk haritanin pikselinde; `id`leri parcanin numaralaridir
 */
export function kasabaTasi(parcaTmj, P, spawnGid) {
  const map = parcaAc(parcaTmj), gelen = gelenler(map), sorunlar = [];
  const ham = new Map(parcaTmj.layers.flatMap((l) => l.objects ?? []).map((o) => [o.id, o]));
  const tasi = (liste) => liste.map(({ id }) => { const o = ham.get(id); return { ...o, x: o.x + P.x * K, y: o.y + P.y * K }; });

  for (const o of gelen.spawns) {
    const set = o.tile?.tileset.def?.name;
    if (o.gid && set !== SPAWN_SETI) sorunlar.push(`"spawns" katmanı ${kare(spawnAyak(o).x, spawnAyak(o).y - 1)}: "${o.tile?.name || o.gid}" karosu (${set ?? 'bilinmeyen set'}); bu katmana yalnız ${SPAWN_SETI} karosu konur`);
  }
  for (const z of map.zones) if (!GELEN_ZON.includes(z.kind) && !GELMEYEN_ZON.includes(z.kind)) sorunlar.push(`"zones" katmanı ${kare(z.x, z.y)}: ${adi(z)} tanınmıyor; buradan yalnız kapılar ve varış noktaları taşınır`);

  const kayma = spawnGid ? spawnGid - map.tilesets.find((t) => t.def?.name === SPAWN_SETI)?.firstgid : 0;
  return {
    spawnlar: tasi(gelen.spawns).map((o) => (o.gid ? { ...o, gid: o.gid + kayma } : o)),
    tezgahlar: tasi(gelen.stalls), binalar: tasi(gelen.buildings), zonlar: tasi(gelen.zones), sorunlar,
  };
}

const dibi = (o) => ({ x: o.x + o.width / 2, y: o.y + o.height });
/**
 * Katmanin nesnesini oyunun koydugu nokta (px). Dikdortgen cizilen tezgah ve kiralik bina ALT kenarinin
 * ortasina konur (server/game/market.js readMapStalls, rentals.js readMapBuildings); zon ortasindan sayilir.
 */
const AYAK = { spawns: spawnAyak, stalls: dibi, buildings: dibi, zones: (o) => ({ x: o.x + o.width / 2, y: o.y + o.height / 2 }) };

/** Yurunmeyen karede ne var: once nesnenin adi, yoksa zeminin turu. */
function engelAdi(buyuk, nesneler, x, y) {
  const n = nesneler.find((q) => tabanHucreleri(q).some(([a, b]) => a === x && b === y));
  if (n) return n.ad;
  const dolu = (ad) => buyuk.layer(ad)?.data[y * buyuk.width + x] > 0;
  return dolu('su') || dolu('derin') ? 'su' : dolu('yukselti') ? 'kat duvarı' : dolu('sinir') ? 'harita sınırı' : 'engel';
}

/**
 * Gelen nesnelerden ayagi buyuk haritanin EKLEDIGI bir engele dusenler. Kucuk haritada da dolu olan
 * kare sayilmaz (golun baligi suda durur). Yeni evin catisinin arkasi yurunur ama orada duran gorunmez:
 * evin resmi butunuyle doludur.
 * @param {TiledMap} buyuk carpismasi hesaplanmis buyuk harita
 * @returns {string[]} sorun satirlari
 */
export function cakisanlar(parcaTmj, buyuk, P) {
  const kucuk = parcaAc(parcaTmj), nesneler = nesneleriCoz(buyuk), sorunlar = [];
  const kucukte = (x, y) => kucuk.inBounds(x - P.x, y - P.y);
  const evler = nesneler.filter((n) => n.ad === 'kulube' && !kucukte(Math.floor(n.x / K), Math.floor(n.y / K) - 1));
  const engel = (px, py) => {
    const [sol, ust, sag, alt] = footRect(px, py, PLAYER_HITBOX);
    for (let y = Math.floor(ust / K); y * K < alt; y++) for (let x = Math.floor(sol / K); x * K < sag; x++) {
      if (buyuk.isSolidTile(x, y) && !(kucukte(x, y) && kucuk.isSolidTile(x - P.x, y - P.y))) return engelAdi(buyuk, nesneler, x, y);
    }
    return evler.some((n) => { const k = cizimKutusu(n); return px > k.x && px < k.x + k.w && py > k.y && py < k.y + k.h; }) ? 'kulube' : '';
  };
  for (const [katman, liste] of Object.entries(gelenler(kucuk))) for (const o of liste) {
    const { x, y } = AYAK[katman](o), ne = engel(x + P.x * K, y + P.y * K);
    if (ne) sorunlar.push(`"${katman}" katmanı ${kare(x, y - 1)}: ${adi(o)} buraya konamaz, büyük haritada ${kare(x + P.x * K, y + P.y * K - 1)} karesinde ${ne} var`);
  }
  return sorunlar;
}
