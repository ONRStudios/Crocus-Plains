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
 * SIPER MI? Yakin dovus arkasina islemez: cit ve kapi (haritanin duvari ayrica, Collider.siperVar).
 * Agac, sandik, tezgah siper DEGIL: ince bir govdenin arkasinda durmak dokunulmazlik vermesin.
 */
export function siperMi(type, def) {
  return type === ENTITY.BUILD && (def?.kind === 'barrier' || def?.kind === 'gate');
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
 * Artik tanimda AYRI bir alan var (`shadow`) ve TEK yazimi var: satir satir
 * CIZIM (W5) - bkz. shadowDrawingRuns. '#' keser, '.' gecirir; en alt satir
 * ayak satiri, satirin ortasi ayak noktasi:
 *
 *   "collision": { "w": 10, "h": 8 },             yurume (degismez)
 *   "shadow": [".####.",                          yuvarlak kutuk: capraz
 *              "######",                          isikta kare kutugun
 *              "######",                          kosesi golgeyi
 *              "######",                          kalinlastirmaz
 *              ".####."]
 *   "shadow": ["###.......###"]                   citin iki diregi -
 *                                                 arasindan isik gecer
 *   "shadow": []                                  hic golge dusurmez
 *
 * HICBIR SEY YAZMAZSAN carpisma kutusu tek parca olarak kullanilir.
 * Eski parca yazimi ({x,y,w,h} listesi) KALKTI: kullanici "isimiz kalmadiysa
 * niye kaldirmiyoruz" dedi - ayni seyi soylemenin iki yolu olmasin. Yine de
 * yazilirsa uyari basilir ve hic yazilmamis gibi davranilir; sessizce
 * golgesiz kalmaz.
 *
 * @returns {Array<{x,y,w,h}>|null}  AYAK NOKTASINA gore parcalar: x merkezden
 *   sapma, y ALT kenarin ayaktan sapmasi (0 = ayak, negatif = yukari/arka).
 *   null = golge dusurmez.
 */
export function shadowRectsFor(type, def, opts = {}) {
  if (!occludesLight(type)) return null;
  // Acik kapi yol da kesmez isik da: kanat duvara yaslanmis durumda.
  if (type === ENTITY.BUILD && def?.kind === 'gate' && opts.open) return null;

  const ozel = def?.shadow;
  if (ozel === false) return null;              // "hic golge dusurmesin"
  if (Array.isArray(ozel) && !ozel.length) return null;
  if (isShadowDrawing(ozel)) {
    const { w: W, h: H, parcalar } = shadowDrawingRuns(ozel);
    // Cizimin sol ustunden ayak noktasina: yatayda orta, dikeyde alt kenar
    return parcalar.length
      ? parcalar.map((p) => ({ x: p.x + p.w / 2 - W / 2, y: p.y + p.h - H, w: p.w, h: p.h }))
      : null;
  }
  if (ozel !== undefined) cizimDegilUyarisi(def);
  const box = collisionBoxFor(type, def, opts);
  return box ? [{ x: 0, y: 0, w: box.w, h: box.h }] : null;
}

/* Engel her tazelendiginde cagrilir - uyari tanim basina BIR kez basilsin. */
const uyarilanlar = new WeakSet();
function cizimDegilUyarisi(def) {
  if (uyarilanlar.has(def)) return;
  uyarilanlar.add(def);
  console.warn(`[shadow] "${def.id ?? '?'}" golge izi cizim degil - yok sayildi, carpisma kutusu kullaniliyor (bkz. docs/CONTENT.md GOLGE IZI CIZIMI)`);
}

/** Golge alani satir satir cizim mi? (bos olmayan, hepsi yazi) */
export function isShadowDrawing(v) {
  return Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === 'string');
}

/**
 * GOLGE IZI CIZIMI -> DIKDORTGENLER (W5).
 *
 * '#' isigi keser, baska her karakter ('.') gecirir. Her satirin '#'
 * kosulari bulunur; bir onceki satirda AYNI sutunlarda ayni kosu varsa
 * o dikdortgen bir satir uzar, yoksa yenisi acilir. Yuvarlak bir kutuk
 * boylece 3 parca olur (ust serit, govde, alt serit) - satir basina bir
 * parca olsaydi isik hesabi bosuna sisardi.
 *
 * Koordinatlar CIZIMIN ICINDE: sol ust (0,0), y asagi. Nereye oturacagini
 * cagiran bilir - entity ayak noktasina (shadowRectsFor), tile karenin
 * sol ustune (shared/tiles.js tileShadowTable).
 *
 * @param {string[]} satirlar
 * @returns {{w:number, h:number, parcalar:Array<{x,y,w,h}>}}
 */
export function shadowDrawingRuns(satirlar) {
  const H = satirlar.length;
  const W = Math.max(0, ...satirlar.map((s) => s.length));
  const parcalar = [];
  let acik = new Map();                         // "x,w" -> ustteki satirdan suren parca
  for (let y = 0; y < H; y++) {
    const s = satirlar[y];
    const yeni = new Map();
    let bas = -1;
    for (let x = 0; x <= W; x++) {
      const dolu = x < W && s[x] === '#';
      if (dolu && bas < 0) bas = x;
      if (dolu || bas < 0) continue;
      const anahtar = `${bas},${x - bas}`;
      let p = acik.get(anahtar);
      if (p) p.h++;
      else { p = { x: bas, y, w: x - bas, h: 1 }; parcalar.push(p); }
      yeni.set(anahtar, p);
      bas = -1;
    }
    acik = yeni;
  }
  return { w: W, h: H, parcalar };
}
