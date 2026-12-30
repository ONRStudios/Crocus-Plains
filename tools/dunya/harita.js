/**
 * tools/dunya/harita.js
 * ---------------------------------------------------------------------------
 * HARITA KITAPLIGI - kose haritasindan zemin katmanlari ve carpisma:
 *
 *   1) KOSE HARITASI (kose, GEN, YUK, DERE...): gosterim haritasinin (dunya_deneme,
 *      artik test fiksturu) onaylanan taslaktaki (docs/.../dunya-taslak/kaynak/sahne.mjs)
 *      sahne duzeni. Harf = karonun KOSE degeri: g cim, a acik cim, p yol,
 *      s kum, w sig su, d derin su. Formuller taslaktan BIREBIR.
 *      Yeni Meadowbrook'un kose haritasi tools/dunya/meadowbrookTarif.js'te.
 *   2) zeminKatmanlari: HERHANGI bir kose haritasindan karo katmanlari (taslak
 *      araziCiz kurali); olcu kose haritasindan okunur.
 *   3) carpismaOto / carpismaYenile: 'collision_oto' katmani. Su, sinir, yukselti
 *      ve nesne tabanlarindan turetilir; 'collision_elle' katmanina asla dokunulmaz.
 *   4) nesneCarpismasi: kayasi ve suyu uretecten gelen haritanin (`uretilenCarpisma`,
 *      magara) nesne engelleri. Onlar ayri katmandadir ('collision_nesne'): kayanin
 *      turu yalniz plandan bilinir, haritadan yeniden turetilemez.
 *
 * Ayni dosyayi ureticiler (tools/gen-dunya-deneme.js, tools/gen-meadowbrook.js),
 * arac (tools/harita-carpisma.js) ve testler okur.
 * ---------------------------------------------------------------------------
 */
import { hash, gurultu } from './firca.js';
import { ZEMIN, zeminId, doluId } from './zeminDuzen.js';
import { nesneleriCoz, tabanHucreleri } from '../../shared/nesne.js';
import { sinirCoz, SINIR_ENGEL, guneyeBakar } from './sinirDuzen.js';
import { yukseltiCoz } from './bolgeDuzen.js';

// Yalniz gosterim haritasinin (dunya_deneme) olcusu; zeminKatmanlari olcuyu kose haritasindan alir
export const GEN = 32, YUK = 18;

// Dere: kuzey kenarindan gole iner. Kose satiri -> su sutununun soldaki kosesi
export const DERE = [22, 22, 21, 21, 21, 21, 21, 21, 21, 22, 22, 22, 22];
// Yol: her kose sutunu icin ust satir (yol iki kose satiri genisliginde), hafif kivrilir
export const YOL_UST = (x) => (x <= 4 ? 8 : x <= 12 ? 7 : x <= 17 ? 8 : x <= 28 ? 7 : 6);
export const GOLET = { x: 24.5, y: 13.6, rx: 6, ry: 3.8 };              // kose biriminde
export const goletDeger = (x, y) => ((x - GOLET.x) / GOLET.rx) ** 2 + ((y - GOLET.y) / GOLET.ry) ** 2;

/** Kose haritasi (YUK+1 x GEN+1): g cim, a acik cim, p yol, s kum, w sig su, d derin su. */
export const kose = Array.from({ length: YUK + 1 }, (_, y) => Array.from({ length: GEN + 1 }, (_, x) => {
  const g = goletDeger(x, y);
  if (g < 0.24) return 'd';
  if (g < 0.62) return 'w';
  const c = y < DERE.length ? DERE[y] : -9;
  if (x === c || x === c + 1) return 'w';                               // dere suyu gol kumunu keser
  if (g < 1.15) return 's';
  if (x === c - 1 || x === c + 2) return 's';
  if ([YOL_UST(x), YOL_UST(x - 1)].some((u) => y === u || y === u + 1)) return 'p';   // ana yol; kivrimda bir sira genis
  if ((x === 7 || x === 8) && y >= 5 && y <= 8) return 'p';             // kulube kolu
  if (gurultu(x, y, 64, 8, 17) > 0.58) return 'a';                     // acik cim lekeleri
  return 'g';
}));

/** Karonun dort kosesi: SolUst=1 SagUst=2 SolAlt=4 SagAlt=8; icinde(harf) dogruysa bit yanar. */
export const koseBiti = (k, tx, ty, icinde) =>
  (icinde(k[ty][tx]) ? 1 : 0) | (icinde(k[ty][tx + 1]) ? 2 : 0)
  | (icinde(k[ty + 1][tx]) ? 4 : 0) | (icinde(k[ty + 1][tx + 1]) ? 8 : 0);

export const cimCesit = (tx, ty) => { const r = hash(tx, ty, 5); return r < 0.45 ? 0 : r < 0.7 ? 1 : r < 0.85 ? 2 : 3; };
const cesitOf = (tx, ty) => Math.floor(hash(tx, ty, 77) * ZEMIN.cesit);

/**
 * Kose haritasindan zemin katmanlari (her biri H*W gid dizisi, 0 = bos).
 * Olcu kose haritasindan: kose izgarasi karodan bir buyuk (H = satir - 1, W = sutun - 1).
 * Kural taslak araziCiz ile ayni; tam dolu karo (bit 15) icin cesit 0.
 */
export function zeminKatmanlari(k, firstgid) {
  const H = k.length - 1, W = k[0].length - 1;
  const cikis = { cim: [], acik_cim: [], yol: [], kum: [], su: [], derin: [] };
  const gecis = (set, b, cs) => (b ? firstgid + zeminId(set, b, b === 15 ? 0 : cs) : 0);
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const cc = cimCesit(tx, ty), cs = cesitOf(tx, ty);
      cikis.cim.push(firstgid + doluId('cim', cc));
      const ab = koseBiti(k, tx, ty, (c) => c === 'a');
      cikis.acik_cim.push(ab === 15 ? firstgid + doluId('acik', cc) : gecis('acik', ab, cs));
      cikis.yol.push(gecis('yol', koseBiti(k, tx, ty, (c) => c === 'p'), cs));
      cikis.kum.push(gecis('kum', koseBiti(k, tx, ty, (c) => c === 's' || c === 'w' || c === 'd'), cs));
      cikis.su.push(gecis('su', koseBiti(k, tx, ty, (c) => c === 'w' || c === 'd'), cs));
      cikis.derin.push(gecis('derin', koseBiti(k, tx, ty, (c) => c === 'd'), cs));
    }
  }
  return cikis;
}

const katman = (tmj, ad) => tmj.layers.find((l) => l.name === ad);
const bitSayisi = (b) => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) + ((b >> 3) & 1);

/** Bir gid meadow_zemin karosuysa kose biti (yerel id % 16), degilse 0. */
function zeminBiti(map, gid) {
  const bilgi = gid ? map.tileInfo(gid) : null;
  return bilgi && bilgi.tileset?.def?.name === 'meadow_zemin' ? bilgi.local % ZEMIN.sutun : 0;
}

/** Katmandaki `ad` setinden karolar, coz(local) ile: kare indisi -> sonuc ya da null. */
function setKarolari(tmj, map, katmanAdi, ad, coz) {
  const veri = katman(tmj, katmanAdi)?.data;
  return veri && veri.map((gid) => {
    const bilgi = gid ? map.tileInfo(gid) : null;
    return bilgi?.tileset?.def?.name === ad ? coz(bilgi.local) : null;
  });
}

/**
 * Haritanin KENDI engel seti (meadow_engel ya da ic_engel): { gid(tur), turler }.
 * Tur karonun adindan bulunur, sirasindan degil: iki setin sirasi farklidir. Sette olmayan tur 0.
 */
export function engelSeti(map) {
  const set = map.tilesets.find((t) => /_engel$/.test(t.def?.name || ''));
  if (!set) throw new Error('harita engel karo setini kullanmıyor (meadow_engel ya da ic_engel)');
  const karolar = set.def.tiles || [];
  return {
    turler: karolar.map((t) => t.type),
    gid: (tur) => { const t = karolar.find((k) => k.type === tur); return t ? set.firstgid + t.id : 0; },
  };
}

/** Nesnelerin tabanlarini karo dizisine yazar: once yurunurler 0 (kopru tahtasi), sonra katilar kendi turleriyle. */
function tabanlariYaz(map, out, engelGid, uyarilar) {
  const nesneler = nesneleriCoz(map).filter((n) => n.tabanPx);
  const yaz = (n, deger) => {
    for (const [x, y] of tabanHucreleri(n)) if (map.inBounds(x, y)) out[y * map.width + x] = deger;
  };
  for (const n of nesneler) if (n.props.yurunur) yaz(n, 0);
  for (const n of nesneler) {
    if (n.props.yurunur) continue;
    const gid = engelGid(n.props.engel);
    if (!gid) { uyarilar.push({ id: n.id, ad: n.ad, engel: n.props.engel }); continue; }
    yaz(n, gid);
  }
}

/** 'collision_nesne' katmani gid'leri: yalniz nesne tabanlari. */
export function nesneCarpismasi(map, uyarilar = []) {
  const out = new Array(map.width * map.height).fill(0);
  tabanlariYaz(map, out, engelSeti(map).gid, uyarilar);
  return out;
}

/**
 * 'collision_oto' katmani gid'leri. Sira (sonuncu kazanir):
 *   1) su ya da derin katmanda en az 2 kosesi su olan kare -> 'su' engeli
 *      (su/derin katmani yoksa adim atlanir: ic mekanlar)
 *   2) 'sinir' katmaninda sinir_zemin karosu ve en az 2 kosesi dolu kare ->
 *      SINIR_ENGEL[set] engeli (ucu de duvar: isigi tam keser); katman yoksa atlanir.
 *      On yuz: guneye bakan kare ve hemen kuzeyindeki sinir karesi 'alcak' (isigi
 *      gecirir), ikisinin kuzeyinde de 'duvar' kalan sinir karesi varsa; yoksa duvar.
 *      Haritanin dis halkasindaki sinir karesi hep duvar (isik kenara varmasin)
 *   3) 'yukselti' katmaninda karosu olan kare (bit 1..14) -> 'alcak'; guneye bakan
 *      karenin bir ustu de (yuz oraya tasar). Bit 15 duzlugun ici: yurunur. Sinirin
 *      'duvar'i 'alcak' yapilmaz (isik sizmasin); katman yoksa atlanir
 *   4) yurunur nesnelerin taban hucreleri -> 0 (kopru tahtasi)
 *   5) tabani olan diger nesnelerin taban hucreleri -> nesnenin 'engel' turu
 *      (engel setinde olmayan tur: uyarilar'a { id, ad, engel } eklenir, yazilmaz)
 */
export function carpismaOto(tmj, map, uyarilar = []) {
  const { gid: engelGid } = engelSeti(map);
  const W = map.width, H = map.height;
  const su = katman(tmj, 'su')?.data, derin = katman(tmj, 'derin')?.data;
  const out = new Array(W * H).fill(0);
  if (su || derin) {
    for (let i = 0; i < out.length; i++) {
      if ((su && bitSayisi(zeminBiti(map, su[i])) >= 2) || (derin && bitSayisi(zeminBiti(map, derin[i])) >= 2)) out[i] = engelGid('su');
    }
  }
  const sinir = setKarolari(tmj, map, 'sinir', 'sinir_zemin', sinirCoz);
  if (sinir) {
    const kati = (i) => i >= 0 && !!sinir[i] && bitSayisi(sinir[i].bit) >= 2;
    for (let i = 0; i < out.length; i++) if (kati(i)) out[i] = engelGid(SINIR_ENGEL[sinir[i].set]);
    // On yuz. Satirlar kuzeyden guneye islenir: arkadaki kare onceki bir yuzle 'alcak' olmussa burada gorulur
    const duvarKaldi = (i) => kati(i) && out[i] === engelGid('duvar');
    const kenar = (i) => i < W || i >= W * (H - 1) || i % W === 0 || i % W === W - 1;
    for (let i = 0; i < out.length; i++) {
      if (!kati(i) || kenar(i) || !guneyeBakar(sinir[i].bit)) continue;
      const ust = i - W;
      if (duvarKaldi(ust) && duvarKaldi(ust - W)) out[i] = out[ust] = engelGid('alcak');
    }
  }
  const yukselti = setKarolari(tmj, map, 'yukselti', 'yukselti_zemin', yukseltiCoz);
  if (yukselti) {
    const alcak = (i) => { if (i >= 0 && out[i] !== engelGid('duvar')) out[i] = engelGid('alcak'); };
    for (let i = 0; i < out.length; i++) {
      const bit = yukselti[i]?.bit;
      if (!bit || bit === 15) continue;
      alcak(i);
      if (guneyeBakar(bit)) alcak(i - W);
    }
  }
  tabanlariYaz(map, out, engelGid, uyarilar);
  return out;
}

/**
 * Nesne engellerini yeniden hesaplar: `uretilenCarpisma` haritasinda yalniz 'collision_nesne', digerlerinde
 * yalniz 'collision_oto' katmaninin data'si degisir. { tmj (kopya), degisen, uyarilar }
 */
export function carpismaYenile(tmj, map) {
  const yeni = JSON.parse(JSON.stringify(tmj));
  const uretilen = map.properties.uretilenCarpisma === true, ad = uretilen ? 'collision_nesne' : 'collision_oto';
  if (!katman(tmj, ad)) throw new Error(`${ad} katmanı yok`);
  const eski = katman(tmj, ad).data;
  const uyarilar = [];
  const veri = uretilen ? nesneCarpismasi(map, uyarilar) : carpismaOto(tmj, map, uyarilar);
  let degisen = 0;
  for (let i = 0; i < veri.length; i++) if (veri[i] !== eski[i]) degisen++;
  katman(yeni, ad).data = veri;
  return { tmj: yeni, degisen, uyarilar };
}
