/**
 * tools/bolge/yer.js
 * ---------------------------------------------------------------------------
 * YER: elle (Tiled'da) duzenlenen 40 x 28 karoluk kucuk harita (assets/maps/yer/NN-ad.tmj).
 * yerCoz onu buyuk haritanin diline cevirir ve denetler. Tasinan uc katman:
 *
 *   yol       acilan toprak: bolge_zemin "toprak_yol" karolari
 *   kum       meadow_zemin "kum" karolari; ikisi de yalniz KARAYI degistirir, kose kose
 *   nesneler  meadow_nesne, bolge_nesne ve yer_nesne parcalari
 *
 * altlik_* katmanlari cevredeki gercek araziyi gosterir: okunmaz, gen-yerler.js tazeler.
 *
 * El isi SESSIZCE KAYBOLMAZ: buyuk haritaya gelemeyecek her sey dosyasi, katmani ve
 * karesiyle bir "sorun" satiridir. Kare, Tiled'in alt cubugunda gorunen sayilardir.
 * Karolar gid'e gore degil set ADINA gore cozulur: Tiled kaydederken gid'leri degistirebilir.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { BOLGE, bolgeId } from '../dunya/bolgeDuzen.js';
import { ZEMIN, zeminId } from '../dunya/zeminDuzen.js';
import { setleriOku } from './katman.js';
import { TARIF } from './tarif.js';
import { YER_TARIFI } from './yerTarif.js';

export const YER_W = 40, YER_H = 28;
/** Yerin merkezi pencerenin bu kosesidir. */
const MERKEZ = { x: 20, y: 16 };
const K = 16;

/** Pencerenin sol ustu, buyuk haritada (karo). */
export const yerKosesi = (yer) => ({ x: yer.x - MERKEZ.x, y: yer.y - MERKEZ.y });
/** 3 -> '03-kule.tmj' */
export const yerDosyasi = (no) => `${String(no).padStart(2, '0')}-${YER_TARIFI[no].dosya}.tmj`;

const NESNE_SETLERI = ['meadow_nesne', 'bolge_nesne', 'yer_nesne'];
/** Boyanan iki katman: kose harfi ve hangi setin hangi karolari. `ilk`: o turun ilk yerel id'si (3 satir x 16 kose biti). */
const BOYA = {
  yol: { harf: 'p', set: 'bolge_zemin', tur: 'toprak_yol', ilk: bolgeId('toprak_yol', 0, 0), adet: BOLGE.cesit * BOLGE.sutun },
  kum: { harf: 's', set: 'meadow_zemin', tur: 'kum', ilk: zeminId('kum', 0, 0), adet: ZEMIN.cesit * ZEMIN.sutun },
};
const TASINAN = [...Object.keys(BOYA), 'nesneler'];

/* ------------------------------------------------------------------ gid */
export const AYNA = 0x80000000;
const GID_MASKESI = 0x1fffffff;

/** Setin adi: `source` dosya adindan (gomulu sette kendi adi). */
export const setAdi = (t) => (t.source ? path.basename(t.source).replace(/\.[^.]*$/, '') : t.name);

/** Bir set listesi icin gid -> { set, id, ayna, cevrik }; bos ya da hicbir sete dusmeyen gid -> null. cevrik: yatay ayna disinda bir cevirme. */
export function gidCozucu(tilesets) {
  const sirali = [...tilesets].sort((a, b) => b.firstgid - a.firstgid);
  return (gid) => {
    const g = gid & GID_MASKESI, t = g ? sirali.find((q) => q.firstgid <= g) : null, bayrak = gid - g;
    return t ? { set: setAdi(t), id: g - t.firstgid, ayna: bayrak >= AYNA, cevrik: bayrak % AYNA !== 0 } : null;
  };
}

/* ------------------------------------------------------------------ dosyanin bicimi */
/** Dosyayi okunamaz kilan sorunlar (dosya adi olmadan): harita degil, boyu yanlis, sonsuz, CSV degil, katmanlari grupta. */
function bicimSorunlari(tmj) {
  if (tmj?.type !== 'map' || !Array.isArray(tmj.layers) || !Array.isArray(tmj.tilesets)) return ['Tiled haritası değil'];
  if (tmj.infinite) return ["harita sonsuz (infinite); Tiled'da Map > Map Properties > Infinite kutusunu kapatın"];
  const liste = [];
  if (tmj.width !== YER_W || tmj.height !== YER_H) liste.push(`harita ${YER_W} x ${YER_H} karo olmalı, şimdi ${tmj.width} x ${tmj.height}; Tiled'da Map > Resize Map ile düzeltin`);
  if (tmj.tilewidth !== K || tmj.tileheight !== K) liste.push(`karo boyu ${K} x ${K} olmalı, şimdi ${tmj.tilewidth} x ${tmj.tileheight}`);
  if (tmj.layers.some((l) => l.type === 'tilelayer' && !Array.isArray(l.data))) liste.push("karo katmanları okunamıyor; Tiled'da Map > Map Properties > Tile Layer Format: CSV yapın");
  for (const l of tmj.layers) if (l.type === 'group') liste.push(`"${l.name}" katmanı bir grup, içi okunmaz; içindeki katmanları gruptan çıkarın`);
  return liste;
}

/**
 * Yerin dosyasini diskten okur.
 * @returns {{ tmj?: object, yok?: boolean, sorunlar: string[] }} sorun varsa tmj yok; yok: dosya hic yok. Sorunlarda dosya adi yazmaz
 */
export function yerOku(klasor, no) {
  let metin, tmj;
  try { metin = fs.readFileSync(path.join(klasor, yerDosyasi(no)), 'utf8'); } catch (e) {
    return e.code === 'ENOENT' ? { yok: true, sorunlar: ['dosya yok; ilk sürümünü yazmak için: npm run gen:yerler'] } : { sorunlar: [`dosya açılamadı (${e.code})`] };
  }
  try { tmj = JSON.parse(metin); } catch { return { sorunlar: ["dosya bozuk, okunamadı; Tiled'da yeniden kaydedin ya da sağlam bir kopyasını geri koyun"] }; }
  const sorunlar = bicimSorunlari(tmj);
  return sorunlar.length ? { sorunlar } : { tmj, sorunlar };
}

/* ------------------------------------------------------------------ cozme */
/** Nesne setlerinin karolari: 'set:id' -> { ad, w, h }. Bir kez okunur. */
let nesneKarolari = null;
const nesneKarosu = ({ set, id }) => {
  nesneKarolari ??= new Map([...setleriOku(NESNE_SETLERI).karolar].map(([ad, k]) => [`${k.set}:${k.id}`, { ad, w: k.w, h: k.h }]));
  return nesneKarolari.get(`${set}:${id}`);
};

/** Taninmayan ya da iki kez konmus katmanlar. */
function katmanSorunlari(layers) {
  const gorulen = new Set();
  return layers.flatMap(({ name = '', type }) => {
    if (name.startsWith('altlik_')) return [];
    if (!TASINAN.includes(name) || type !== (name === 'nesneler' ? 'objectgroup' : 'tilelayer')) return [`"${name}" katmanı tanınmıyor, büyük haritaya gelmez; taşınan katmanlar: ${TASINAN.join(', ')}`];
    if (gorulen.has(name)) return [`"${name}" katmanı iki kez var; tek katmanda birleştirin`];
    gorulen.add(name);
    return [];
  });
}

/**
 * Yer haritasini cozer ve denetler.
 * @param {object} tmj yer dosyasinin JSON'u
 * @param {{ no: number, x: number, y: number }} yer tarif.js YERLER satiri
 * @param arazi yersiz arazi (gen-bolge.js araziHazirla({ yersiz: true }))
 * @returns {{ toprak: { x: number, y: number, harf: 'p' | 's' }[],
 *   nesneler: { no: number, ad: string, x: number, y: number, flipX: boolean, properties?: object[] }[], sorunlar: string[] }}
 *   x, y buyuk haritada KARO: toprakta kose, nesnede ayak noktasi. Sorun varsa toprak ve nesneler kullanilmaz.
 */
export function yerCoz(tmj, yer, arazi) {
  const dosya = `yer/${yerDosyasi(yer.no)}`, bicim = bicimSorunlari(tmj);
  if (bicim.length) return { toprak: [], nesneler: [], sorunlar: bicim.map((s) => `${dosya}: ${s}`) };

  const { W, H, kose, yukselti, sinir } = arazi, { x: kx, y: ky } = yerKosesi(yer), coz = gidCozucu(tmj.tilesets);
  const sorunlar = katmanSorunlari(tmj.layers).map((s) => `${dosya} ${s}`);
  const katman = (ad, type) => tmj.layers.find((l) => l.name === ad && l.type === type);

  /* --- boya: ayni sorunun kareleri tek satirda toplanir --- */
  const toprak = new Map(), kumlu = new Set();
  const suMu = (x, y) => 'wd'.includes(kose[y]?.[x] ?? '-');
  const kiyida = (x, y) => [-1, 0, 1].some((b) => [-1, 0, 1].some((a) => suMu(x + a, y + b)));
  for (const ad of ['kum', 'yol']) {                          // kum once: ayni koseye ikisi de boyanirsa kum kalir
    const { harf, set, tur, ilk, adet } = BOYA[ad], kareler = new Map();
    (katman(ad, 'tilelayer')?.data ?? []).forEach((gid, i) => {
      if (!gid) return;
      const a = i % YER_W, b = Math.floor(i / YER_W), x = kx + a, y = ky + b;
      const sorun = (ne) => { kareler.set(ne, (kareler.get(ne) ?? new Set()).add(`${a},${b}`)); };
      const k = coz(gid), bit = k ? k.id % 16 : 0;
      if (k?.set !== set || k.id < ilk || k.id >= ilk + adet || !bit) { sorun(`buraya konmayan karo (${k ? `${k.set}, no ${k.id}` : 'karo seti yok'}); bu katmana yalnız ${set} setinin "${tur}" karosu konur`); return; }
      if (k.ayna || k.cevrik) { sorun('çevrilmiş ya da aynalanmış karo; silip karoyu düz koyun'); return; }
      if (yukselti[y * W + x] >= 0) sorun('kat duvarının üstü boyanamaz; bu kareyi silin');
      if (sinir[y * W + x] >= 0) sorun('bölge sınırının üstü boyanamaz; bu kareyi silin');
      for (let n = 0; n < 4; n++) if (bit & (1 << n)) {
        const X = x + (n & 1), Y = y + (n >> 1), no = Y * (W + 1) + X, eski = kose[Y][X];
        if (suMu(X, Y)) { sorun('suyun üstü boyanamaz; bu kareyi silin'); continue; }
        if (ad === 'kum') kumlu.add(no);
        if (eski === harf || eski === 't' || (ad === 'yol' && kumlu.has(no))) continue;       // tas yol hep ustte kalir
        if (eski === 's' && kiyida(X, Y)) sorun('kıyıda kum kalmalı; toprağı sudan bir kare uzakta bitirin');
        else toprak.set(no, { x: X, y: Y, harf });
      }
    });
    for (const [ne, yerleri] of kareler) sorunlar.push(`${dosya} "${ad}" katmanı ${[...yerleri][0]}${yerleri.size > 1 ? ` ve ${yerleri.size - 1} kare daha` : ''}: ${ne}`);
  }

  /* --- nesneler --- */
  const nesneler = [];
  for (const o of katman('nesneler', 'objectgroup')?.objects ?? []) {
    const x = (o.x + (o.width ?? 0) / 2) / K, y = o.y / K;     // ayak: karo-nesnenin alt ortasi
    const sorun = (ne) => sorunlar.push(`${dosya} "nesneler" katmanı ${Math.floor(x)},${Math.ceil(y) - 1}: ${ne} (nesne no ${o.id})`);
    if (!o.gid) { sorun('karo olmayan nesne (dikdörtgen, nokta, yazı); silin'); continue; }
    const k = coz(o.gid), karo = k && nesneKarosu(k);
    if (!karo) { sorun(`buraya konmayan karo (${k ? `${k.set}, no ${k.id}` : 'karo seti yok'}); yalnız ${NESNE_SETLERI.join(', ')} nesneleri konur`); continue; }
    if (o.rotation || k.cevrik) sorun(`"${karo.ad}" döndürülmüş ya da baş aşağı çevrilmiş; Rotation 0 olmalı, yalnız yatay ayna (X) olur`);
    if (o.width !== karo.w || o.height !== karo.h) sorun(`"${karo.ad}" boyu değişmiş: ${o.width} x ${o.height}, ${karo.w} x ${karo.h} olmalı`);
    if (!(x >= 0 && x <= YER_W && y > 0 && y <= YER_H)) sorun(`"${karo.ad}" pencerenin dışında; ayağı ${YER_W} x ${YER_H} karonun içinde olmalı`);
    nesneler.push({ no: yer.no, ad: karo.ad, x: kx + x, y: ky + y, flipX: k.ayna, ...(o.properties?.length ? { properties: o.properties } : {}) });
  }
  return { toprak: [...toprak.values()], nesneler, sorunlar };
}

/**
 * Klasordeki yerlerin hepsi: { toprak, nesneler } (yerCoz'daki bicimde).
 * Eksik ya da sorunlu dosya varsa butun sorunlari tek hatada sayar.
 */
export function yerleriOku(klasor, arazi, yerler = TARIF.yerler) {
  const toprak = [], nesneler = [], sorunlar = [];
  for (const yer of yerler) {
    const dosya = yerOku(klasor, yer.no), c = dosya.tmj ? yerCoz(dosya.tmj, yer, arazi) : { toprak: [], nesneler: [], sorunlar: dosya.sorunlar.map((s) => `yer/${yerDosyasi(yer.no)}: ${s}`) };
    toprak.push(...c.toprak); nesneler.push(...c.nesneler); sorunlar.push(...c.sorunlar);
  }
  if (sorunlar.length) throw new Error(`yer haritaları büyük bölgeye taşınamıyor:\n  ${sorunlar.join('\n  ')}`);
  return { toprak, nesneler };
}
