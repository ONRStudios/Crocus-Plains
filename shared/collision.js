/**
 * shared/collision.js
 * ---------------------------------------------------------------------------
 * "BU SEY SU AN KATI MI?" - TEK KAYNAK.
 *
 * Bu dosya neden var: kural daha once iki yerde AYRI AYRI yaziliydi.
 * server/game/scene.js her `def.collision` tanimini engel yapiyordu;
 * client/js/world.js ise mob'lar icin acikca `null` donduruyordu. Ikisi
 * ayrisinca sunucu "engellendin", istemci "gectim" der ve saniyede 10 kez
 * duzeltme gelir - oyuncu gorunmez bir seye surekli carpiyormus gibi
 * lastik bantlanir.
 *
 * Kural degisecekse SADECE burada degisir. Iki taraf da bunu cagirir.
 * ---------------------------------------------------------------------------
 */
import { ENTITY } from './constants.js';

/**
 * @param type  ENTITY.* - entity tipi
 * @param def   data/*.json tanimi (collision alanini tasiyan nesne) | null
 * @param opts  { dead, open } - mob olu mu? / kapi acik mi?
 * @returns {{w:number,h:number}|null}  null = katı degil, icinden gecilir
 */
export function collisionBoxFor(type, def, opts = {}) {
  // Oyuncular birbirini ENGELLEMEZ: yoksa biri kapiya durup yol keser.
  if (type === ENTITY.PLAYER) return null;
  // Yerdeki esya uzerinden yurunur.
  if (type === ENTITY.DROP) return null;
  // Les yol kesmez.
  if (type === ENTITY.MOB && opts.dead) return null;

  /* KAPI (BLOK E2)
   * Acik kapidan HERKES gecer, kapali kapidan HIC KIMSE - sahibi dahil.
   * Sahibi E ile acar.
   *
   * Neden "sahibi gecebilsin" demiyoruz: carpisma istemcide de sunucuda da
   * hesaplaniyor. Kural kisiye gore degisirse iki taraf ayni sonucu uretmek
   * icin "bu oyuncu kim" bilgisini de tasimak zorunda kalir; bir yerde
   * ayrisirsa oyuncu gorunmez bir seye carpip lastik bantlanir. Herkes icin
   * TEK bir gercek var: kapi acik mi, degil mi. */
  if (type === ENTITY.BUILD && def?.kind === 'gate') {
    return opts.open ? null : (def.collision || null);
  }

  return def?.collision || null;
}

/**
 * BU SEY ISIGI KESER MI? (BLOK W - golgeli isik)
 *
 * Kati olmakla golge dusurmek ayni sey degil. Agac govdesi, kaya, tezgah,
 * yapi: yerinde durur, arkasi karanlik kalir. CANLI ise golge dusurmez -
 * yuruyen domuzun arkasinda kayan bir karanlik hem tuhaf gorunur hem her
 * karede yeniden hesap ister. Oyuncu da dusurmez: elindeki mesalenin
 * isigini kendi govdesi kesmesin.
 *
 * Kural TEK yerde; iki taraf da (istemci cizim, sunucu 'isikta miyim')
 * engeli kaydederken buna bakar.
 */
export function occludesLight(type) {
  return type === ENTITY.NODE || type === ENTITY.STATION || type === ENTITY.BUILD
    || type === ENTITY.STALL || type === ENTITY.RENTAL;
}

/**
 * GOLGE IZI (BLOK W4): bu sey ISIGI TAM OLARAK NEREDE keser?
 *
 * Eskiden golge izi = carpisma kutusuydu, yani tek bir kutu ve YURUMEYLE
 * AYNI sey. Meseyi golgede inceltmek istersen yurume kutusu da inceliyordu;
 * citin iki diregi arasindan isik gecirmenin yolu yoktu; carpismasi olmayan
 * bir cali hic golge dusuremiyordu.
 *
 * Artik tanimda AYRI bir alan var (`shadow`), birden cok parca olabilir:
 *
 *   "collision": { "w": 10, "h": 8 },              yurume (degismez)
 *   "shadow":    [{ "w": 6, "h": 5 }]              isik: sadece govde
 *   "shadow":    [{ "x": -6, "w": 3, "h": 3 },     citin iki diregi -
 *                 { "x":  6, "w": 3, "h": 3 }]     arasindan isik gecer
 *   "shadow":    []                                hic golge dusurmez
 *
 * Parca koordinatlari AYAK NOKTASINA gore: x merkezden sapma, y ALT kenarin
 * ayaktan sapmasi (0 = ayak, negatif = yukari/arka). Carpisma kutusuyla ayni
 * sozlesme, o yuzden alan yoksa kutunun kendisi tek parca olarak kullanilir -
 * yani HICBIR SEY YAZMAZSAN bugunku davranis surer.
 *
 * @returns {Array<{x,y,w,h}>|null}  null = golge dusurmez
 */
export function shadowRectsFor(type, def, opts = {}) {
  if (!occludesLight(type)) return null;
  // Acik kapi yol da kesmez isik da: kanat duvara yaslanmis durumda.
  if (type === ENTITY.BUILD && def?.kind === 'gate' && opts.open) return null;

  const ozel = def?.shadow;
  if (ozel === false) return null;              // "hic golge dusurmesin"
  if (Array.isArray(ozel)) {
    const parcalar = ozel.map(normalizeShadowRect).filter(Boolean);
    return parcalar.length ? parcalar : null;
  }
  const box = collisionBoxFor(type, def, opts);
  return box ? [{ x: 0, y: 0, w: box.w, h: box.h }] : null;
}

/** Tek golge parcasini dogrular ve eksik alanlari tamamlar. Bozuksa null. */
export function normalizeShadowRect(r) {
  const w = Number(r?.w), h = Number(r?.h);
  if (!(w > 0) || !(h > 0)) return null;
  return { x: Number(r.x) || 0, y: Number(r.y) || 0, w, h };
}
