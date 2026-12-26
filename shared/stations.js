/**
 * shared/stations.js
 * ---------------------------------------------------------------------------
 * "BU NESNE HANGI URETIM ISTASYONU?" - tek cevap, iki taraf. (Altta: E menzili.)
 *
 * Bir tezgahin IKI dogum yeri var ve oyuncu icin ikisi de aynidir:
 *
 *   1) SEHIRDEKI ISTASYON  - haritaya konmus, data/stations.json'dan gelir.
 *   2) ARAZIYE KURULAN YAPI - oyuncunun kendi diktigi, data/buildables.json.
 *
 * Ikisi arasinda bir isim farki var: yapinin "station" alani bir stations.json
 * KIMLIGIDIR ("station_workbench"), tarifin aradigi ise ISTASYON ANAHTARIDIR
 * ("workbench"). Bu ceviri uc yerde birden gerekiyordu - sunucu icerigi
 * yuklerken, sunucu uretim yaparken, istemci "yanimda tezgah var mi" diye
 * bakarken. Ucunde ayri ayri yazilinca biri unutuldu: istemci SADECE sehirdeki
 * istasyonu sayiyordu, arazine kurdugun tezgahin tarifleri hic gorunmuyordu.
 *
 * Bu yuzden ceviri artik BURADA, tek yerde. Kural degisirse uc yer birden
 * degisir.
 * ---------------------------------------------------------------------------
 */
import { ENTITY } from './constants.js';

/**
 * Araziye kurulan bir YAPININ istasyon anahtari.
 * @param {object|null} buildDef      data/buildables.json kaydi
 * @param {object} stationsById       data/stations.json kayitlari, id -> kayit
 * @returns {string|null}             "workbench" gibi, degilse null
 */
export function buildableStationKey(buildDef, stationsById) {
  if (!buildDef || buildDef.kind !== 'station') return null;
  return stationsById?.[buildDef.station]?.station ?? null;
}

/**
 * Dunyadaki bir VARLIGIN istasyon anahtari.
 *
 * Varlik istemcinin gordugu sade halidir: { t: tur, k: tanim kimligi }.
 * Istasyon degilse null doner - cit, sandik, kapi ve tarla buradan null alir.
 *
 * @param {{t:number,k:string}|null} e
 * @param {{stations:object, buildables:object}} data
 * @returns {string|null}
 */
export function entityStationKey(e, data) {
  if (!e) return null;
  if (e.t === ENTITY.STATION) return data?.stations?.[e.k]?.station ?? null;
  if (e.t === ENTITY.BUILD) return buildableStationKey(data?.buildables?.[e.k], data?.stations);
  return null;
}

/* ==========================================================================
 * E MENZILI
 *
 * Istemci hedef secerken, sunucu pencereyi acarken (actions.js openStation) ve
 * yolculugu onaylarken (travel.js requestTravel) asagidaki iki islevi sorar;
 * ayri ayri olculurse rozet gorunur ama sunucu "uzak" der.
 *
 * Uzaklik istasyonun AYAK NOKTASINDAN olculur. Genis istasyonda (atli araba,
 * 66 px) bu yetmez: ucuna degen oyuncu ayaga 38 px uzaktadir. Tanimda
 * "boxRange" varsa uzaklik carpisma kutusunun EN YAKIN noktasina olculur ve
 * menzil o sayidir. Yazmayan istasyon eski kuralinda kalir.
 * ========================================================================== */

/** Oyuncunun (px, py) ayagi (x, y)'de duran istasyona uzakligi, px. */
export function istasyonUzakligi(px, py, x, y, def) {
  const kutu = def?.boxRange ? def.collision : null;       // ayak = kutunun alt kenarinin ortasi
  if (!kutu) return Math.hypot(px - x, py - y);
  return Math.hypot(Math.max(0, Math.abs(px - x) - kutu.w / 2), Math.max(0, y - kutu.h - py, py - y));
}

/** Istasyona E ile uzanilan en buyuk uzaklik, px. ayaktan: boxRange yazmayan istasyonda gecerli menzil. */
export const istasyonMenzili = (def, ayaktan) => def?.boxRange ?? ayaktan;
