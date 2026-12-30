/**
 * client/js/render/renderer.js
 * ---------------------------------------------------------------------------
 * CIZIM HATTI (render pipeline)
 *
 *   1. zemin tile katmanlari (chunk onbellekli)
 *   1c. tarla topragi - zemin sayilir, siralamaya girmez (ekini 2'de siralanir)
 *   2. golge + entity sprite'lari, susler, canlilar, yildirim atesleri, parsel
 *      kaziklari ve tabelalari (ayak y'sine gore siralanir = derinlik)
 *   3. ustte kalan tile katmani (cati vb. - arkasindan gecebilirsin)
 *   3a. hava (yagmur / sis / firtina) - perdenin ALTINDA: gece karanlikta secilmez,
 *       yalniz isigin aydinlattigi yerde gorunur
 *   4. isik/karanlik katmani (gece Don't Starve baskisi)
 *   4a. gece parlamasi (pencere/fener halesi, ates bocekleri) - perdenin ustunde
 *   4b. yildirim - perdenin USTUNDE: gokyuzunu kendisi aydinlatir
 *   5. ekran uzayinda etiketler (isim, can cubugu), en ustte E rozeti
 *
 * Pixel-art netligi: tuval dpr'a gore olceklenir, kamera TAM PIKSELE oturur,
 * imageSmoothing kapalidir.
 * ---------------------------------------------------------------------------
 */
import { ENTITY, DIRECTIONS, TILE_SIZE, LIGHT_FLICKER, CAM_TITREME, ALEV_BUYUME } from '/shared/constants.js';
import { Data, surfaceOf, ustBosluk, PATHS, KARAKTER_GOLGE, YANGIN } from '../assets.js';
import { KAPI_TEPE, HEDEF_MENZILI, NPC_BIRAKMA, rozetKaresi, npcYonu } from '../etkilesim.js';
import { SURFACE } from '/shared/surface.js';
import { lightsFromMap, effectiveRadius, yapiIsigi } from '/shared/light.js';
import { visibilityPolygon, noktaCokgende } from '/shared/shadow.js';
import {
  NESNE, nesneleriCoz, nesneKaresi, siraAnahtari, kutuGorunur, solukMu,
  kaynakKaresi, kaynakKutusu, izgaraKur, izgaradanGorunur, yuzOnu,
} from '/shared/nesne.js';
import { gokGurultusu } from '../ui/sfx.js';
import { CanliDunya, CANLI } from '../canli/dunya.js';
import { agacKaynagiMi } from '../canli/hava.js';
import { PAY as CANLI_PAY } from '../canli/zaman.js';
/** _agaclariTopla kaba elemesi: ayakPay'in ustu (px) ve alt kenarda uzun tac payi (px). */
const AGAC_AYAK_PAY = 64;
const AGAC_TAC_PAY = 256;
import { HAVUZ_DY, alevKisilmasi, emitKumeleri, geceGucu, isikTohumu, parlamaAlfa, titreme } from '../canli/gece.js';
import { YAGIS, Yagis, simsekParcalari } from '../canli/yagis.js';
import { canliCiz, canliListeCiz } from './canliCiz.js';
import { PARSEL, parselHavuzu, parselOgeleri } from './parselSus.js';
import { ParselZemin } from './parselZemin.js';
import { mermiCiz } from './mermi.js';
import { YuzSayfasi, katlar } from './yuzSayfasi.js';
import { isikAlfasi, IsikDeposu, pariltiResmi } from './isikResmi.js';
import { Onbellek } from './onbellek.js';
import {
  drawCharacter, drawNode, drawMob, drawMobDead, mobDeadSize, drawStation, drawBuild, buildSpriteFile,
  drawFarmSoil, drawCrop, cropFrameSize, drawStall, stallSpriteFile, drawItemIcon, drawWorldSprite, drawNesne,
  drawRozet, ROZET_HUCRE, walkFrame, karakterSayfasi,
  worldSpriteSize, mobFrameSize, characterFrameSize, nodeSpriteFile, KARAKTER_TEPE,
} from './sprites.js';

/** Can cubugu canavarindan biraz daha parlak durur (kat); bu alfanin altinda hic cizilmez. */
const CUBUK_PARLAK = 1.5, CUBUK_GIZLI = 0.1;

/** Isigin en genis hali (alev buyuyunce, yuvarlamayla): ekranda mi, bir serite degiyor mu sorulari buna bakar. */
const enGenis = (r) => r * (1 + ALEV_BUYUME / 2) + 2;

/** Nesnenin arkasinda kalan oyuncu, nesnenin ustunde bu alfayla gorunur. */
const HAYALET = 0.5;

/**
 * Gecenin duz karartma perdesinin TAVANI.
 *
 * Tam 1.0 olsaydi isiksiz bir yerde ekran simsiyah olurdu - oyuncu kendi
 * karakterini bile goremezdi. Kenarlarin tamamen kararmasini vinyet
 * saglar (bkz. _drawLight), duz perde degil.
 */
const DUZ_PERDE_TAVANI = 0.97;

/**
 * YUZ ORNEGININ AYAKTAN KAYMASI (BLOK W2 duzeltmesi).
 *
 * Yuz, tabaninin ONUNDEKI zemin satirinin isigini alir - TAM ayak satirinin
 * degil. Cunku ayak satiri nesnenin KENDI golgesinin BASLADIGI yerdir:
 * golge izi kutusunun alt kenari tam orada. Isik nesnenin guneyindeyse (yani
 * on yuzu isiga bakiyorsa) o satir sinirin kendisidir; Math.round kameranin
 * kesirli konumuna gore bazen bir piksel golgenin ICINE dusuyordu ve nesnenin
 * butun on yuzu kararyordu - kamera oynadikca da titriyordu. Kullanici
 * bildirdi: "ustteki kayalarda golge ilk izden basladigi icin on yuz
 * aydinlanmiyor".
 *
 * Bir piksel asagisi (floor(sy) + 1) entity'nin ve harita yuzunun golgesinin
 * disindadir. Tabani karo olarak isik kesen harita NESNESINDE degil: ayagi
 * karonun ortasindaysa o satir kendi karosunun golgesinde kalabilir, karonun
 * altina inilir (shared/nesne.js yuzOnu). Isik kuzeydeyse orasi da karanliktir -
 * dogru cevap yine cikar.
 */
const YUZ_ONU = 1;
/** Cati (maskede kirmizi) ayak seridinin ORTALAMASINI duz alir: serit her 24 px'te bir, en az 2 en cok 4 noktadan
 *  ornek alinir. Dikine gerilen serit catida keskin isik cizgisi birakiyordu (kullanici bildirdi). */
const CATI_ARA = 24, CATI_ORNEK = 4;
/** TACLI sprite (agac): resmi tabaninin en az bu kati genis. Isigini govdenin onundeki 10 px'ten degil butun eninin
 *  ortalamasindan alir. Mesale arkadayken o 10 px govdenin golgesidir: aydinlik cimende simsiyah bir agac
 *  duruyordu (kullanici bildirdi). Ornekler govdenin iki yaninda, biri ayagin onunde biri TAC_ARKA px arkasinda:
 *  hicbiri govdenin golgesine denk gelmez, yandaki agacin golgesi de tepeyi tek basina karartmaz. */
const TAC_ORANI = 2, TAC_ARKA = 14;
/** Tabani olmayan (ustunden yurunen) ve boyu bunu gecmeyen sus - cicek, ot, saz - ZEMIN
 *  sayilir: yuz gecisine girmez, altindaki yerin isigini alir. Ormanda nesnelerin ucte ikisi.
 *  Parsel kazigi da (14 px) boyledir: arazide gece FPS +%6. Tabela uzundur, yuzunu alir. */
const YER_SUSU_BOY = 18;

/**
 * ETIKET VE E ROZETI YERLESIMI (css px): yazinin taban cizgisi gorunen tepenin ETIKET_PAY
 * ustunde, rozetin alti o cizginin ROZET_PAY ustunde (yazinin boyu), rozet ekranin ust
 * kenarindan ve HUD'dan en az ROZET_KENAR asagida. ETIKET_BOY: yazinin boyu.
 */
const ETIKET_BOY = 11;
const ETIKET_PAY = 6;
const ROZET_PAY = 15;
const ROZET_KENAR = 2;
const ETIKET_YAZI = `bold ${ETIKET_BOY}px "Trebuchet MS", sans-serif`;
/** Bir kez yazilmis isimler ('dpr|renk|yazi' -> tuval): yazi cizmek resim basmaktan cok pahali. */
const etiketler = new Onbellek(512);
/** Iki kutu { sol, sag, ust, alt } ust uste biniyor mu? */
const kesisir = (a, b) => a.sol < b.sag && b.sol < a.sag && a.ust < b.alt && b.ust < a.alt;

/** Siralanan canli Parca'larin ortak sahte entity'si (CANLI turu). */
const CANLI_E = { t: CANLI };
/** Siralanan yildirim ateslerinin turu ve ortak sahte entity'si. */
const ATES = 'ates';
const ATES_E = { t: ATES };
/** Ates, ayni noktadaki kutugunun hemen ardindan siralanir (px). */
const ATES_SIRA_PAY = 0.01;
/** Isikli nesnenin gece halesi (isik turune gore); burada olmayan tur fener halesi. */
const HALE = { firepit: 'kor_isik', cigdem: 'cigdem_isik' };

let haleTurleri = null, halesizTurler = new Set();
/** lights.json'da hale: false olan tur mu (kristal, mum...)? Kume tur listesi basina bir kez kurulur. */
function halesiz(isik) {
  const turler = Data.lights?.types;
  if (turler !== haleTurleri) {
    haleTurleri = turler;
    halesizTurler = new Set((turler || []).filter((t) => t.hale === false).map((t) => t.id));
  }
  return halesizTurler.has(isik);
}

/**
 * Haritanin susleri (Tiled 'nesneler') cizime hazir: zemine yatan 'yer' olanlar zemin
 * gecisinde, digerleri karakterlerle birlikte siralanarak cizilir. Izgaralar sus
 * kirpmasi icin: her karede butun liste degil, kameraya degen hucreler.
 * Eski haritalarda katman yok -> listeler bos.
 */
function susListeleri(map) {
  const hepsi = map ? nesneleriCoz(map) : [];
  hepsi.forEach((n, i) => { n.sn = i; });          // izgara sonucu Tiled sirasina donsun
  const yer = hepsi.filter((n) => n.yer), dik = hepsi.filter((n) => !n.yer);
  return { hepsi, yer, dik, yerIzgara: izgaraKur(yer), dikIzgara: izgaraKur(dik) };
}

export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.world = world;
    this.tilemap = null;

    this.zoom = 3;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    /**
     * Bir dunya pikseli (texel) kac CIHAZ pikseli? TAM SAYI OLMAK ZORUNDA.
     *
     * Eskiden olcek dogrudan zoom*dpr idi. Windows'ta ekran olceklemesi %125
     * ise dpr=1.25, olcek 3.75 olur; texel'ler cihaz pikseline oturmaz ve
     * kamera kaydikca kimi piksel sirasi 4, kimi 3 cihaz pikseli genisliginde
     * cizilir -> hareket ederken titreme. Tam sayiya yuvarlayinca her texel
     * her karede ayni genislikte kalir.
     */
    this.pixelScale = 3;
    /** Bir dunya pikseli kac CSS pikseli (fare/etiket hesaplari icin). */
    this.cssScale = 3;
    this.cam = { x: 0, y: 0, w: 0, h: 0 };

    /** Isik katmani icin ayri tuval (gece karanligi + ates isiklari). */
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');

    /** Insaat onizlemesi: { def, tx, ty, ok } - main.js doldurur (BLOK E2). */
    this.ghost = null;

    /**
     * Ucan mermiler (BLOK F). Menzilli canli atis yapinca sunucu haber verir;
     * bunlar entity DEGIL, sadece kisa omurlu bir cizimdir - hasar sunucuda
     * coktan islendi. Bu yuzden AoI'ye, snapshot'a, carpismaya girmezler.
     */
    this.shots = [];

    /** Dusen yildirimlar (BLOK H): kisa omurlu, sadece cizim. */
    this.bolts = [];
    /** Cizilen yildirimin parcalari: kalici dizi, her karede yerinde yazilir. */
    this._simsek = [];
    /** Yagmur damlalari, sicramalar ve sis tulleri (konumlar zamandan hesaplanir). */
    this.yagis = new Yagis();
    /** BLOK S3: yildirimin biraktigi atesler. Sunucu bir kere haber
     *  verir, sureyi istemci sayar - her tick paket yollamaya gerek yok.
     *  Sahne degisince SILINMEZ (donen oyuncuyu sunucu hala yakar): her kayit
     *  dustugu sahnenin kimligini tasir, baska sahnede atlanir. */
    this.fires = [];
    /** Siradaki ateslerin cizim ogeleri: kalici havuz (_canliOgeler gibi). */
    this._atesOgeler = [];
    /** Isik golgeleri onbellegi: anahtar -> { x, y, r, ver, poly, t0? } (BLOK W). t0: kayit saklanacak resim
     *  icin bekliyorsa beklemenin basladigi an (ms); IsikDeposu (isikResmi.js) yazar. */
    this._golgeler = new Map();
    // Bu karede yanan isiklar (_isiklariIsle): can cubugu karanlikta gizlensin diye (_secilme)
    this._isiklar = [];
    /** Duran isiklarin hazir resimleri (isikResmi.js): ilk gece karesinde kurulur. */
    this._isikDeposu = null;
    /** Yuzlerin okudugu puruzsuz perdenin baglami (_duzPerde): ilk isikli karede kurulur. */
    this._duzMaske = null;
    /** On yuz gecisinin hazirlik sayfalari (BLOK W2/W3): ilk gece karesinde kurulur. */
    this._yuzSayfasi = null;

    this.showCollision = false;   // F3 ile ac/kapa - Tiled collision katmanini gosterir

    /** E rozetinin belirmesi: rozeti gorunen hedefin kimligi ve ilk gorundugu an (ms). */
    this._rozetKimlik = null;
    this._rozetT0 = 0;
    /** HUD'un ekranin ust ortasinda orttugu yer (css px): main.js her kareden once yazar. */
    this.ustPay = 0;
    /** Yerel oyuncuya donmus NPC'ler: entity id -> cizilen yon. Uzaklasilan silinir (_npcYonu). */
    this._npcYon = new Map();

    /** Canli dunya (su canlilari, kuslar...): sahne basina, setTilemap kurar. */
    this.canli = null;
    /** Hata ayiklama: render'a eklenen zaman kaymasi (ms); ileri() artirir. */
    this.zamanOfs = 0;
    /** Canli dunyanin ortami: kalici nesne, her karede yerinde yazilir. */
    this._canliOrtam = { disari: true, ambiyans: 1, yagis: false };
    /** Canli dunyaya verilen yuruyenler: kalici dizi ve { id, x, y } nesneleri. */
    this._yuruyenDizi = [];
    this._yuruyenNesne = [];
    this._agacDizi = [];
    this._agacNesne = [];
    /** Sirali canlilarin cizim ogeleri: kalici havuz, her karede yerinde yazilir. */
    this._canliOgeler = [];
    /** Parsel kaziklari ve tabelalari (parselSus.js) ile cizim ogeleri: kalici havuzlar. */
    this._parselHavuz = parselHavuzu();
    this._parselOgeler = [];
    /** Sahipli arazilerin topragi (parselZemin.js). */
    this._parselZemin = new ParselZemin();
    /** Pencere/fener EMIT kumeleri: 'dosya|rx|w' -> [{dx, dy, n}] (cizim basina bir kez). */
    this._emitler = new Map();
    /** Ayni sonuc nesne basina: kare basina anahtar metni kurulmaz (nesne -> kumeler). */
    this._emitNesne = new WeakMap();
    /** Hale ve zemin havuzu cizimi icin tek kalici Parca (kare basina nesne yok). */
    this._isikParca = { ad: '', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 };
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setTilemap(tilemapRenderer) {
    this.tilemap = tilemapRenderer;
    const map = tilemapRenderer?.map;
    /* Susler TilemapRenderer'da durur: bellekte tutulan harita (haritaOnbellek.js)
     * geri gelince on binlerce nesne yeniden cozulmez. */
    const susler = map ? (tilemapRenderer.susler ??= susListeleri(map)) : susListeleri(null);
    const { hepsi } = susler;
    this._yerNesneler = susler.yer;
    this._dikNesneler = susler.dik;
    this._yerIzgara = susler.yerIzgara;
    this._dikIzgara = susler.dikIzgara;
    this._lightMap = null;           // harita degisti: isik listesi ve golgeler yenilensin (_mapLights)
    this._rozetKimlik = null;        // kapi numaralari haritaya ozel: yeni sahnede rozet bastan belirir
    this._npcYon.clear();            // entity numaralari yeni sahnede yine kullanilabilir
    /* EMIT kumeleri sahne basina: yeni haritanin nesne resimleri ve maskeleri
     * loadTiledMap'te (setTilemap'ten once) yuklendi, eski kayitlar atilir. */
    this._emitler.clear();
    this._emitNesne = new WeakMap();
    /* Canli dunya haritanin su karolarindan, 'canli' katmanindan ve nilufer
     * nesnelerinden kurulur; sahne degisince eski canlilar gider. */
    this.canli = map ? new CanliDunya({ map, nesneler: hepsi, toprakMi: (x, y) => this.world.parselTopragi(x, y) }) : null;
    this._parselZemin.temizle();
  }

  setZoom(z) {
    this.zoom = Math.max(1, Math.min(6, z));
    this.resize();
  }

  resize() {
    const cssW = this.canvas.clientWidth || innerWidth;
    const cssH = this.canvas.clientHeight || innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);

    // Texel basina TAM SAYI cihaz pikseli - pixel-art'in netligi buna bagli
    this.pixelScale = Math.max(1, Math.round(this.zoom * this.dpr));
    this.cssScale = this.pixelScale / this.dpr;

    // Gorunur alan dunya pikseli cinsinden
    this.cam.w = this.canvas.width / this.pixelScale;
    this.cam.h = this.canvas.height / this.pixelScale;

    /**
     * ISIK MASKESI DUNYA PIKSELINDE (BLOK H): ekran cozunurlugunde degil.
     * Sonra yumusatma kapali buyutulur, boylece isigin kenari tile'larla
     * ayni izgaraya oturur. Ayrica maske 9 kat kucuk oldugu icin her karede
     * cizmesi de ucuzdur.
     */
    this.lightCanvas.width = Math.ceil(this.cam.w);
    this.lightCanvas.height = Math.ceil(this.cam.h);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** Dunya noktasini ekran (CSS px) noktasina cevirir. */
  toScreen(x, y) {
    return { x: (x - this.cam.x) * this.cssScale, y: (y - this.cam.y) * this.cssScale };
  }

  /** Ekran (CSS px) noktasini dunya noktasina cevirir. */
  toWorld(sx, sy) {
    return { x: sx / this.cssScale + this.cam.x, y: sy / this.cssScale + this.cam.y };
  }

  /**
   * Kamera kendi karakterinin YUVARLANMIS konumunu izler; karakter de ayni
   * yuvarlanmis konumda cizilir (_collectVisible). Ikisi ayri yuvarlansaydi
   * karakter yururken ekranda bir piksel ileri geri oynardi.
   *
   * CAPRAZDA iki eksen ayni hizda ilerler ama ayri karelerde bir piksel atlar: zemin
   * merdiven gibi titrer. O yuzden y, x'in atlamasini bekler (en cok bir piksel geriden
   * gelir); durunca ya da duz yururken hemen gercek yerine oturur.
   */
  _kamerayiOturt(local) {
    const x = local.renderX(), y = local.renderY(), B = this._ben ||= { x: Math.round(x), y: Math.round(y), hamX: x, hamY: y };
    const dx = Math.abs(x - B.hamX), dy = Math.abs(y - B.hamY), yeniX = Math.round(x);
    const bekle = dx > 0 && Math.abs(dx - dy) < 0.02 && yeniX === B.x;
    if (!bekle) B.y = Math.round(y);
    B.x = yeniX; B.hamX = x; B.hamY = y;
    this._updateCamera(B.x, B.y - 4);
  }

  /** Kendi karakterinin cizildigi tam piksel: son oturan kameranin izledigi yer. */
  _benYeri(local) { return this._ben || { x: Math.round(local.renderX()), y: Math.round(local.renderY()) }; }

  _updateCamera(cx, cy) {
    const map = this.world.map;
    let x = cx - this.cam.w / 2;
    let y = cy - this.cam.h / 2;
    if (map) {
      if (map.pixelWidth > this.cam.w) x = Math.max(0, Math.min(map.pixelWidth - this.cam.w, x));
      else x = (map.pixelWidth - this.cam.w) / 2;
      if (map.pixelHeight > this.cam.h) y = Math.max(0, Math.min(map.pixelHeight - this.cam.h, y));
      else y = (map.pixelHeight - this.cam.h) / 2;
    }
    /**
     * Kamerayi TAM DUNYA PIKSELINE otur. pixelScale tam sayi oldugu icin bu,
     * her texel'in tam sayi cihaz pikseline oturmasi demektir - kamera
     * kayarken hicbir sey yeniden orneklenmez, yani titreme olmaz.
     */
    this.cam.x = Math.round(x);
    this.cam.y = Math.round(y);
  }

  /**
   * Hata ayiklama: zamani sn saniye ileri sarar (canli dunya 1/60 adimlarla
   * surulur, karo animasyonu/ruzgar/isik titremesi kayar). Gercek saate bagli
   * ates sureleri de ayni kadar kayar ki sonmesin.
   */
  ileri(sn) {
    this.canli?.ileri(sn);
    const ms = sn * 1000;
    this.zamanOfs += ms;
    for (const f of this.fires) { f.t0 += ms; f.until += ms; }
  }

  /**
   * Hata ayiklama: dunya pikseli dikdortgenini (x, y, w, h) ana tuvalden en
   * yakin komsu olcekle `olcek` kati buyutup PNG dataURL olarak dondurur.
   * Son render'in kamerasina gore; dikdortgen gorus alani icinde olmali.
   */
  kirp(x, y, w, h, olcek = 3) {
    const s = this.pixelScale;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * olcek));
    c.height = Math.max(1, Math.round(h * olcek));
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(this.canvas, (x - this.cam.x) * s, (y - this.cam.y) * s, w * s, h * s, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  /**
   * @param local  LocalPlayer (tahmini konum)
   * @param hedef  etkilesim hedefi (client/js/etkilesim.js hedefBilgisi) | null
   */
  render(local, hedef, timeMs) {
    timeMs += this.zamanOfs;   // hata ayiklama: elle ilerletilen zaman (ileri)
    const ctx = this.ctx;
    const scale = this.pixelScale;

    this._local = local;
    this._kamerayiOturt(local);

    /* Canli dunya: kamera oturduktan sonra bir adim (dogum, durum, listeler).
     * ambiyans gunun KENDI karanligi (hava carpansiz): firtina gunduzu ates
     * bocegi cikarmaz. */
    this._canliOrtam.disari = !this.world.indoor;
    this._canliOrtam.ambiyans = this.world.ambiyansIsigi();
    this._canliOrtam.yagis = YAGIS[this.world.weather] !== undefined;   // ari ve ugur bocegi yagmurda gezmez
    this.canli?.adim(timeMs / 1000, this.cam, this._canliOrtam, this._yuruyenleriTopla(), this._agaclariTopla());
    const CL = this.canli ? this.canli.listeler : null;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#101a12';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 1) Zemin
    if (this.tilemap) {
      this.tilemap.draw(ctx, this.cam, 'below');
      // Akan su: chunk onbellegine pisirilmez, her karede o anki karesiyle cizilir
      this.tilemap.drawAnimated(ctx, this.cam, 'below', timeMs);
      // Su alti canlilari (balik, akinti, dalgacik, isilti): akan suyun ustunde, niluferin altinda
      if (CL) canliListeCiz(ctx, CL.suAlti, this.cam);
      // Sahipli arazinin topragi: haritanin cimini orter, yanindaki otlar onun kenarina sarkar
      if (!this.world.indoor) this._parselZemin.ciz(ctx, this.world.plots, this.cam);
      // Yere yatan suslar (patika, nilufer...): zeminin hemen ustunde, siralamaya girmez.
      // Yanindan gecilen egilir sus once yuruyus egilmesine bakar, yoksa ruzgar karesi.
      const yerGorunen = this._yerIzgara ? izgaradanGorunur(this._yerIzgara, this.cam, 8) : [];
      yerGorunen.sort((a, b) => a.sn - b.sn);
      const tSn = timeMs / 1000;
      for (const n of yerGorunen) {
        const ek = this.canli ? this.canli.egikKare(n, tSn) : -1;
        drawNesne(ctx, n, ek >= 0 ? ek : nesneKaresi(n, tSn), n.x - this.cam.x, n.y - this.cam.y);
      }
      // Yerdeki canli izleri: yer suslerinin ustunde, siralananlarin altinda
      if (CL) canliListeCiz(ctx, CL.yer, this.cam);
    }

    // 1b) Arazi sinirlari (BLOK E1) - zeminin ustunde, entity'lerin altinda:
    // uzerinde yuruyorsun, arkasindan gecmiyorsun.
    this._drawPlots(ctx);

    // 2) Entity'ler - ayak y'sine gore sirala. Yildirim atesleri de bu listede: onunde
    //    duran onlari orter. Isiktan ONCE cizilirler ki kendi isiklari karanligi
    //    ustlerinde de delsin
    const list = this._collectVisible(local, timeMs);
    list.sort((a, b) => a.sira - b.sira || a.sx - b.sx);

    // 1c) Tarla topragi: zemindir, ustunde durulur - golgelerden ve butun entity'lerden once
    this._drawTarlaZemini(ctx, list);

    // 1d) Yagmur sicramalari: topragin ustunde, golgelerin ve entity'lerin altinda
    this._drawSicramalar(timeMs);

    for (const it of list) this._drawShadow(ctx, it);
    for (const it of list) this._drawEntity(ctx, it, timeMs);

    // 2b) Ucan mermiler - canlilarin ustunde, catinin altinda (BLOK F)
    this._drawShots(ctx);

    // 2c) Havadaki canlilar ve bulut golgesi - catinin altinda, isiktan once (perdeyle kararir)
    if (CL) {
      canliListeCiz(ctx, CL.hava, this.cam);
      canliListeCiz(ctx, CL.bulut, this.cam);
    }

    // 3) Ustte kalan katman (cati vb.)
    if (this.tilemap) {
      this.tilemap.draw(ctx, this.cam, 'above');
      this.tilemap.drawAnimated(ctx, this.cam, 'above', timeMs);
    }

    // 3a) Hava - perdenin ALTINDA: karanlikta yagan yagmur parlamasin
    this._drawWeather(timeMs);

    // 3b) Insaat onizlemesi (BLOK E2)
    this._drawGhost(ctx);

    // 3c) Hata ayiklama: carpisma katmani
    if (this.showCollision) this._drawCollisionDebug(ctx);

    // 4) Isik / karanlik
    this._drawLight(list, timeMs);

    // 4a) Gece parlamasi - perdenin USTUNDE: pencere/fener halesi ve ates bocekleri
    this._drawParilti(list, timeMs);

    // 4b) Yildirim - perdenin ustunde: isigi kendinden
    this._drawBolts();

    // 5) Ekran uzayinda etiketler
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._drawLabels(ctx, list, hedef, timeMs);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  _collectVisible(local, timeMs = 0) {
    const pad = 64;
    const out = [];
    const { x: cx, y: cy, w, h } = this.cam;
    /* ARKADA KALAN OYUNCU: onu orten nesneler (agac, bina) saydamlasmaz; oyuncu en ondekinin ustune
     * bir kez daha, yari saydam cizilir (hayalet). Yani nesne yalniz bizim kadar saydam gorunur. */
    let benim = null, ortenSira = -Infinity, oyuncuKutu = null, ly = 0;
    if (this.world.entities.has(this.world.selfId)) {
      const ob = characterFrameSize('base_light') || { w: 16, h: 32 };
      ly = local.renderY();
      oyuncuKutu = { x: local.renderX() - ob.w / 2, y: ly - ob.h, w: ob.w, h: ob.h };
    }

    for (const e of this.world.entities.values()) {
      const isSelf = e.id === this.world.selfId;
      const ben = isSelf ? this._benYeri(local) : null;
      const wx = ben ? ben.x : e.rx, wy = ben ? ben.y : e.ry;
      /* Resmi biliniyorsa CIZIM KUTUSUYLA kirp: ayagi ekran disinda kalan uzun
       * bir entity'nin tepesi gorunuyorsa cizilsin. Yoksa eski ayak + 64 kurali. */
      const kutu = this._spriteBoxOf(e);
      // Kaynak agaci: resim ayak noktasinin 'ayakPay' kadar altina oturur (veri yoksa 0)
      const pay = e.t === ENTITY.NODE ? (Number(Data.nodes[e.k]?.ayakPay) || 0) : 0;
      if (kutu) {
        if (!kutuGorunur({ x: wx - kutu.w / 2, y: wy + pay - kutu.h, w: kutu.w, h: kutu.h }, this.cam, 16)) continue;
      } else if (wx < cx - pad || wx > cx + w + pad || wy < cy - pad || wy > cy + h + pad) continue;
      const sy = wy - cy;
      if (e.t === ENTITY.NODE) {
        if (kutu && oyuncuKutu && kutu.h > oyuncuKutu.h && solukMu({ x: wx, y: wy + pay, w: kutu.w, h: kutu.h, derinlik: pay, soluk: true }, oyuncuKutu, ly)) ortenSira = Math.max(ortenSira, sy);
        // Sira gercek ayaga gore, cizim ayagi pay kadar asagida (nesnelerin derinlik kurali)
        out.push({
          e, isSelf, wx, wy, sx: wx - cx, sy: sy + pay, sira: sy, pay,
          kare: kaynakKaresi(Data.nodes[e.k], e.s, { x: e.x ?? wx, id: e.id }, timeMs / 1000),
        });
        continue;
      }
      const o = { e, isSelf, wx, wy, sx: wx - cx, sy, sira: sy };
      if (isSelf) benim = o;
      out.push(o);
    }

    // Harita susleri: ayni listede, ayak noktasina (siraAnahtari) gore siralanirlar
    if (this._dikNesneler?.length) {
      const t = timeMs / 1000;
      const dikGorunen = izgaradanGorunur(this._dikIzgara, this.cam, 8);
      dikGorunen.sort((a, b) => a.sn - b.sn);
      for (const n of dikGorunen) {
        const sy = n.y - cy;
        // yuruyus egilmesi (canli dunya) ruzgar karesinin onune gecer
        const ek = this.canli ? this.canli.egikKare(n, t) : -1, sira = siraAnahtari(n) - cy;
        if (oyuncuKutu && solukMu(n, oyuncuKutu, ly)) ortenSira = Math.max(ortenSira, sira);
        out.push({
          e: { t: NESNE, id: 'n' + n.id, n }, isSelf: false, wx: n.x, wy: n.y,
          sx: n.x - cx, sy, sira, kare: ek >= 0 ? ek : nesneKaresi(n, t),
        });
      }
    }
    if (benim && ortenSira > -Infinity) out.push({ ...benim, sira: ortenSira + 0.001, hayalet: true, soluk: true });

    // Canlilar (ordek, kurbaga, serce...): kendi sira anahtarlariyla ayni listede.
    // Ogeler havuzdan: kare basina canli basina nesne uretilmez.
    if (this.canli) {
      const S = this.canli.listeler.sirali, H = this._canliOgeler;
      for (let i = 0; i < S.length; i++) {
        const p = S[i];
        const o = H[i] || (H[i] = { e: CANLI_E, c: null, sx: 0, sy: 0, sira: 0 });
        o.c = p; o.sx = p.x - cx; o.sy = p.y - cy; o.sira = p.sira - cy;
        out.push(o);
      }
    }
    if (this.fires?.length) this._atesleriTopla(out, timeMs);
    // Kiralik bina odasi da bir parsel kaydidir ama arazi degildir: ic mekanda kazik ve tabela yok
    if (this.world.plots?.length && !this.world.indoor) this._parselleriTopla(out);
    return out;
  }

  /**
   * YANAN ATESLER (BLOK S3). Suresi dolani listeden atar (baska sahnedeyken de),
   * bu sahnede yananlari ayagina gore siraya koyar: kutugunun ustune, ayagi daha
   * guneyde olanin altina. En cok 8 ates var (addBolt), ekran kirpmasi yapilmaz.
   */
  _atesleriTopla(out, timeMs) {
    const H = this._atesOgeler;
    let n = 0;
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      if (timeMs >= f.until) { this.fires.splice(i, 1); continue; }
      if (timeMs < f.t0 || f.sahne !== this.world.sceneId) continue;
      const o = H[n] || (H[n] = { e: ATES_E, f: null, sx: 0, sy: 0, sira: 0 });
      n++;
      o.f = f; o.sx = f.x - this.cam.x; o.sy = f.y - this.cam.y; o.sira = o.sy + ATES_SIRA_PAY;
      out.push(o);
    }
  }

  /** Parsel kaziklari ve satilik tabelalari: entity degiller, ayaklarina gore ayni listede siralanirlar. */
  _parselleriTopla(out) {
    const L = parselOgeleri(this.world.plots, this.cam, this._parselHavuz), H = this._parselOgeler;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      const o = H[i] || (H[i] = { e: null, sx: 0, sy: 0, sira: 0 });
      o.e = p; o.sx = p.x - this.cam.x; o.sy = p.y - this.cam.y; o.sira = p.sira - this.cam.y;
      out.push(o);
    }
  }

  /**
   * Canli dunyanin yuruyenleri (serce kacisi, yuruyus efektleri): yerel
   * oyuncu tahmini konumuyla, diger oyuncular ve NPC'ler cizim konumuyla.
   * Canavarlar yuruyen sayilmaz. Dizi ve { id, x, y } nesneleri yeniden
   * kullanilir: kare basina uretim yok.
   */
  _yuruyenleriTopla() {
    const D = this._yuruyenDizi, H = this._yuruyenNesne;
    const W = this.world, local = this._local;
    let n = 0;
    if (local && W.selfId != null) {
      const o = H[n] || (H[n] = { id: null, x: 0, y: 0 });
      o.id = W.selfId; o.x = local.renderX(); o.y = local.renderY();
      D[n++] = o;
    }
    for (const e of W.entities.values()) {
      if (e.id === W.selfId || (e.t !== ENTITY.PLAYER && e.t !== ENTITY.NPC)) continue;
      const o = H[n] || (H[n] = { id: null, x: 0, y: 0 });
      o.id = e.id; o.x = e.rx; o.y = e.ry;
      D[n++] = o;
    }
    D.length = n;
    return D;
  }

  /**
   * Yaprak dokebilen kaynak agaclari (tukenmis kutuk degil): gorus + canli pay
   * icindekiler { x, y (ayak), w, h }. Dizi ve nesneler yeniden kullanilir.
   */
  _agaclariTopla() {
    const D = this._agacDizi, H = this._agacNesne, cam = this.cam;
    let n = 0;
    for (const e of this.world.entities.values()) {
      if (e.t !== ENTITY.NODE) continue;
      const def = Data.nodes[e.k];
      if (!agacKaynagiMi(def, e.s)) continue;
      // kaba eleme once (kutu hesabi nesne uretir): alt kenarda uzun taclar icin genis pay
      if (e.rx < cam.x - CANLI_PAY || e.rx > cam.x + cam.w + CANLI_PAY
        || e.ry < cam.y - CANLI_PAY - AGAC_AYAK_PAY || e.ry > cam.y + cam.h + CANLI_PAY + AGAC_TAC_PAY) continue;
      const kutu = this._spriteBoxOf(e);
      if (!kutu) continue;
      const ayak = e.ry + (Number(def.ayakPay) || 0);
      if (e.rx < cam.x - CANLI_PAY || e.rx > cam.x + cam.w + CANLI_PAY
        || ayak < cam.y - CANLI_PAY || ayak - kutu.h > cam.y + cam.h + CANLI_PAY) continue;
      const o = H[n] || (H[n] = { x: 0, y: 0, w: 0, h: 0 });
      o.x = e.rx; o.y = ayak; o.w = kutu.w; o.h = kutu.h;
      D[n++] = o;
    }
    D.length = n;
    return D;
  }

  /**
   * Bir entity'nin sprite YUKSEKLIGI (dunya px). Olcu PNG'den gelir, bu yuzden
   * sanatci sprite'i buyuttugunde can cubugu ve E rozeti kendiliginden
   * dogru yere kayar - hicbir sayi elle guncellenmez.
   */
  _spriteHeightOf(e) {
    switch (e.t) {
      case ENTITY.NODE:
        return worldSpriteSize(nodeSpriteFile(Data.nodes[e.k] || {}, e.s))?.h ?? 32;
      case ENTITY.STATION:
        return worldSpriteSize(Data.stations[e.k]?.sprite)?.h ?? 32;
      case ENTITY.BUILD:
        return worldSpriteSize(buildSpriteFile(Data.buildables[e.k] || {}, e.s, e.d === 1))?.h ?? 24;
      case ENTITY.STALL:
        return worldSpriteSize(stallSpriteFile(Data.stallDef, e.f ?? 0))?.h ?? 34;
      case ENTITY.RENTAL:
        return worldSpriteSize(Data.rentSign?.sprite)?.h ?? 30;
      case ENTITY.MOB: {
        const def = Data.mobs[e.k];
        // Les YATIK ve alcaktir: rozet canli olcusuyle konursa havada kalir
        if (e.s === 'dead') return mobDeadSize(def)?.h ?? 12;
        return mobFrameSize(def)?.h ?? 16;
      }
      case ENTITY.PLAYER:
      case ENTITY.NPC:
        return characterFrameSize(e.ly?.[0] || 'base_light')?.h ?? 32;
      default:
        return 16;
    }
  }

  /**
   * Cizimin GORUNEN tepesi: cizildigi ayaktan yukari dunya px. Resmin ustundeki bos satirlar
   * sayilmaz (atli arabada 2, bataklik olta yerinde 6, yikik tabelada 19): yazi ve rozet havada kalmaz.
   */
  _cizimTepesi(e) {
    if (e.t === ENTITY.PLAYER || e.t === ENTITY.NPC) return KARAKTER_TEPE;
    const dosya = e.t === ENTITY.MOB && e.s === 'dead' ? Data.mobs[e.k]?.spriteDead : this._spriteFileOf(e);
    if (dosya) return this._spriteHeightOf(e) - ustBosluk(PATHS.sprite(dosya));
    // Ekili tarla: ekinin boyu. Seridin en uzun asamasi gecerli, ekin buyurken rozet oynamaz
    const ekin = e.t === ENTITY.BUILD ? Data.crops?.[e.c] : null, kutu = cropFrameSize(ekin);
    return kutu ? kutu.h - ustBosluk(PATHS.sprite(ekin.sprite)) : this._spriteHeightOf(e);
  }

  /**
   * Gorunen tarlalarin topragi. Ayak sirasina girseydi (karonun alt kenari)
   * tarlanin ustunde duran oyuncunun bacaklarini orterdi. Ekini _drawEntity
   * cizer: o dik durur, onunden ve arkasindan gecilir.
   */
  _drawTarlaZemini(ctx, list) {
    for (const it of list) {
      const e = it.e;
      if (e.t !== ENTITY.BUILD) continue;
      const def = Data.buildables[e.k];
      if (def?.kind === 'farm') drawFarmSoil(ctx, def, it.sx, it.sy, { wet: e.w === 1, damaged: e.d === 1 });
    }
  }

  /** Golge: bir SPRITE degil, isik efektidir - bu yuzden burada cizilir. */
  _drawShadow(ctx, it) {
    const e = it.e;
    if (e.t === ENTITY.DROP || e.t === NESNE || it.hayalet) return;   // sus golgesi cizimin icinde; hayaletinki asil oyuncuda
    if (e.t === CANLI || e.t === ATES || e.t === PARSEL) return;   // canli, ates, kazik: lekesiz, cizimi yeter
    /* Yassi yapilarin (cit, tarla) LEKESI altlarinda pislik gibi duruyor -
     * veride kapali. DIKKAT: "shadowBlob" bu leke; "shadow" ise isigin
     * kesildigi yer (BLOK W4, shared/collision.js). Ikisi ayri sey. */
    if (e.t === ENTITY.BUILD && Data.buildables[e.k]?.shadowBlob === false) return;
    if (e.t === ENTITY.NODE && Data.nodes[e.k]?.shadowBlob === false) return;   // kendi golgesini tasir
    if (e.t === ENTITY.STATION && Data.stations[e.k]?.shadowBlob === false) return;
    /* Oyuncu ve NPC: golge de PNG (istemci sekil cizmez). 16x4 resim ayagin altina
     * (x-8, y-4) oturur; ayagin son satiri y-1. Resim yuklenmediyse golge yok. */
    if (e.t === ENTITY.PLAYER || e.t === ENTITY.NPC) {
      drawWorldSprite(ctx, KARAKTER_GOLGE, it.sx, it.sy);
      return;
    }
    /* Canavar: golgesi de PNG (canli ve les icin ayni). DIKKAT: mobs.json'daki
     * "spriteShadow" golge RESMI; "shadow" isik kesen sekildir. PNG'si olmayan
     * canavar (bugun yok) asagidaki lekeye duser. */
    if (e.t === ENTITY.MOB) {
      const def = Data.mobs[e.k];
      if (def?.spriteShadow) {
        drawWorldSprite(ctx, def.spriteShadow, it.sx, it.sy);
        return;
      }
    }
    let rx = 5;
    if (e.t === ENTITY.NODE) rx = (Data.nodes[e.k]?.collision?.w ?? 8) / 1.6;
    else if (e.t === ENTITY.MOB) rx = (mobFrameSize(Data.mobs[e.k])?.w ?? 16) / 4;
    else if (e.t === ENTITY.STATION) rx = (Data.stations[e.k]?.collision?.w ?? 16) / 2.2;
    else if (e.t === ENTITY.BUILD) rx = (Data.buildables[e.k]?.collision?.w ?? 12) / 2.2;
    else if (e.t === ENTITY.STALL) rx = (Data.stallDef?.collision?.w ?? 28) / 2.2;
    else if (e.t === ENTITY.RENTAL) rx = 4;

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000';
    this._pikselElips(ctx, it.sx, it.sy - (it.pay || 0) - 1, rx, rx * 0.42);   // leke gercek ayakta
    ctx.restore();
  }

  /**
   * PIKSEL ELIPS - golgeler de oyunun izgarasina otursun.
   *
   * ctx.ellipse() bir VEKTOR sekildir: tuval cizimden once olcekledigi icin
   * kenari cihaz cozunurlugunde yumusatilir. Sonuc, kare kare bir dunyada
   * airbrush'la cizilmis gibi duran bir golge olur - isik icin cozdugumuz
   * problemin aynisi.
   *
   * Burada elipsi SATIR SATIR kendimiz dolduruyoruz: her satir tam bir dunya
   * pikseli yuksekliginde, genisligi tam sayiya yuvarli. Kenar basamak
   * basamak cikar. Yaricaplar kucuk oldugu icin (3-8 px) satir sayisi da
   * kucuk - maliyeti tek bir fill'den farksiz.
   */
  _pikselElips(ctx, cx, cy, rx, ry) {
    const x0 = Math.round(cx), y0 = Math.round(cy);
    const yr = Math.max(1, Math.round(ry));
    for (let dy = -yr; dy <= yr; dy++) {
      const k = 1 - (dy / (yr + 0.5)) ** 2;
      if (k <= 0) continue;
      const w = Math.round(rx * Math.sqrt(k));
      if (w <= 0) continue;
      ctx.fillRect(x0 - w, y0 + dy, w * 2, 1);
    }
  }

  /**
   * NPC'nin cizilecegi yon: yakindaki YEREL oyuncuya bakar, oyuncu uzaklasinca e.f'ye doner.
   * Yalniz cizimdir, e'ye yazilmaz. Gece ayni karede ikinci kez sorulur (_drawLitFaces): ayni cevap.
   */
  _npcYonu(e) {
    const asil = e.f ?? 0;
    if (!this._local) return asil;
    const dx = this._local.renderX() - e.rx, dy = this._local.renderY() - e.ry;
    const onceki = this._npcYon.get(e.id);
    if (Math.hypot(dx, dy) >= (onceki === undefined ? HEDEF_MENZILI : NPC_BIRAKMA)) {
      this._npcYon.delete(e.id);
      return asil;
    }
    const yon = npcYonu(onceki ?? asil, dx, dy);
    this._npcYon.set(e.id, yon);
    return yon;
  }

  /** Oyuncu ya da NPC'nin o anki cizimi: { ly katmanlar, yon, kare }; baska turde null. */
  _karakterHali(it, timeMs) {
    const e = it.e, ly = e.ly || ['base_light'];
    if (e.t === ENTITY.NPC) return { ly, yon: this._npcYonu(e), kare: 0 };
    if (e.t !== ENTITY.PLAYER) return null;
    // Kendi karakterimizde yon/hareket TAHMIN durumundan okunur (aninda tepki),
    // digerlerinde sunucudan gelen snapshot alanlarindan.
    const yon = it.isSelf ? Math.max(0, DIRECTIONS.indexOf(this._local.state.facing)) : (e.f ?? 0);
    const yuruyor = it.isSelf ? this._local.state.moving : e.m === 1;
    return { ly, yon, kare: walkFrame(yuruyor, timeMs, e.animOffset) };
  }

  _drawEntity(ctx, it, timeMs) {
    const e = it.e;
    const x = it.sx, y = it.sy;

    switch (e.t) {
      case NESNE:
        drawNesne(ctx, e.n, it.kare, it.sx, it.sy);
        break;
      case CANLI:
        canliCiz(ctx, it.c, this.cam.x, this.cam.y);
        break;
      case ATES:
        this._drawAtes(ctx, it, timeMs);
        break;
      case PARSEL:
        drawWorldSprite(ctx, e.dosya, x, y);
        break;
      case ENTITY.PLAYER:
      case ENTITY.NPC: {
        const { ly, yon, kare } = this._karakterHali(it, timeMs);
        if (it.hayalet) ctx.globalAlpha = HAYALET;
        drawCharacter(ctx, ly, yon, kare, x, y);
        if (it.hayalet) ctx.globalAlpha = 1;
        break;
      }
      case ENTITY.MOB: {
        const def = Data.mobs[e.k];
        if (!def) break;
        // Olu canli yok olmaz: lesi kalir ve uzerindekiler E ile alinir
        if (e.s === 'dead') { drawMobDead(ctx, def, x, y); break; }
        // Ucan (mobs.json "ucar") durunca da kanat cirpar
        drawMob(ctx, def, e.f ?? 0, walkFrame(e.m === 1 || def.ucar === true, timeMs, e.animOffset), x, y);
        break;
      }
      case ENTITY.NODE: {
        const def = Data.nodes[e.k];
        if (def) drawNode(ctx, def, e.s, x, y, it.kare || 0);
        break;
      }
      case ENTITY.STATION: {
        const def = Data.stations[e.k];
        if (def) drawStation(ctx, def, x, y);
        break;
      }
      case ENTITY.BUILD: {
        // Arazi yapisi (BLOK E2). Kapinin acik hali AYRI PNG - durumu e.s tasir.
        const def = Data.buildables[e.k];
        if (!def) break;
        // Tarla: topragi zemin gecisinde cizildi (_drawTarlaZemini), burada yalniz ekin
        if (def.kind === 'farm') { drawCrop(ctx, Data.crops?.[e.c], e.g ?? 0, x, y); break; }
        drawBuild(ctx, def, e.s, x, y, e.d === 1);
        break;
      }
      case ENTITY.STALL: {
        // Pazar standi (BLOK E3). Yonu e.f tasir; dort yon ayri PNG.
        if (Data.stallDef) drawStall(ctx, Data.stallDef, e.f ?? 0, x, y);
        break;
      }
      case ENTITY.RENTAL: {
        // Kiralik bina tabelasi (BLOK E4)
        if (Data.rentSign) drawStation(ctx, Data.rentSign, x, y);
        break;
      }
      case ENTITY.DROP: {
        const bob = Math.sin((timeMs + e.animOffset) / 320) * 1.5;
        drawItemIcon(ctx, Data.items[e.it]?.icon ?? 0, x, y - 2 + bob, 0.75);
        break;
      }
      default: break;
    }
  }

  /**
   * Bir entity ne kadar genis isik yayiyor? (yoksa 0)
   *
   * SUNUCUYLA AYNI IKI KAYNAK: yapinin/istasyonun kendi tanimi ve oyuncunun
   * kusandigi esya (netState -> lt). Sunucu tarafi scene.lightRadiusOf.
   * Ikisi ayrisirsa "isigin icinde duruyorum ama hala karanliktayim" olur.
   */
  _lightRadiusOf(it) {
    const e = it.e;
    const hava = this._havaKarisim();
    if (e.t === ENTITY.STATION) {
      const l = yapiIsigi(Data.stations[e.k]);
      return effectiveRadius(l?.radius ?? 0, l, hava);
    }
    if (e.t === ENTITY.BUILD) {
      const l = yapiIsigi(Data.buildables[e.k], e.d === 1);
      return effectiveRadius(l?.radius ?? 0, l, hava);
    }
    // OYUNCU ISIKLARI PAYLASILIR (BLOK H): kimin tuttugu onemli degil, ekranda
    // herkesin mesalesi karanligi deler. Kendi halen mesalen yoksa da vardir.
    if (e.t === ENTITY.PLAYER) {
      // lt HAM yaricap, lw "havadan etkilenmez" bayragi (entities.js netState)
      const tasinan = effectiveRadius(e.lt || 0, { weatherProof: e.lw === 1 }, hava);
      /* Kendi halen HAVADAN ETKILENMEZ: o bir isik kaynagi degil, "kendi
       * burnunu gorursun" payi. Yagmurda onu da kisarsak oyuncu firtinada
       * kor olur ve bu ceza degil eziyet olur. */
      return Math.max(tasinan, it.isSelf ? (Data.playerAura ?? 26) : 0);
    }
    return 0;
  }

  /** Isigi camin ardinda mi (havadan etkilenmez)? Oyuysa acik alevdir: titrerken buyuyup kuculur. */
  _camliMi(e) {
    if (e.t === ENTITY.PLAYER) return e.lw === 1;
    return !!yapiIsigi(e.t === ENTITY.STATION ? Data.stations[e.k] : Data.buildables[e.k])?.weatherProof;
  }

  /**
   * O anki hava - GECIS ortasindaysak eskisiyle yenisinin karisimi.
   *
   * Parlaklik, isik menzili ve pus ayni t'yi kullanir; boylece hava
   * degisimi tek bir hareket gibi gorunur, uc ayri sicrama gibi degil.
   * Sunucu da ayni fonksiyonu ayni t ile cagiriyor (server/game/scene.js).
   */
  _havaKarisim() { return this.world.weatherMix(); }

  /** Gecis ilerlemesi 0..1 - yagmurun capraz gecisi de bunu kullanir. */
  _havaT() { return this.world.weatherT(); }

  /**
   * Sahnenin STATIK isiklari - haritanin 'lights' obje katmanindan.
   * Harita basina bir kere cozulur; her karede yeniden kurmak bosuna is. Liste de
   * susler gibi TilemapRenderer'da durur: bellekteki harita geri gelince hazirdir.
   */
  _mapLights() {
    const map = this.world.map;
    if (!map) return [];
    if (this._lightMap !== map) {
      this._lightMap = map;
      const tm = this.tilemap?.map === map ? this.tilemap : {};
      this._lightCache = tm.isiklar ??= lightsFromMap(map, Data.lights);
      this._golgeler.clear();          // yeni sahne, eski golgeler gecersiz
      this._isikDeposu?.bosalt();
    }
    return this._lightCache;
  }

  /**
   * Karanlik maskesinde bir isik deligi acar: hazir isik resmi, golge
   * cokgeninin icinde (isikResmi.js). lc'nin alfasi isiklarin ortak gucudur.
   *
   * TITREME: parlaklik en cok 2 x LIGHT_FLICKER kisilir (canli/gece.js alevKisilmasi).
   * Acik alev parlayinca hafifce BUYUR, kisilinca kuculur (ALEV_BUYUME); kenar noktalari
   * yanip sonmez, yavasca belirir (isikResmi.js NEFES). Tohum kaynak kimliginden geliyor -
   * yan yana iki mesale ayni anda titrerse alev degil nabiz gibi gorunur.
   *
   * @param duran  yeri degismeyen isik (fener, ocak, yildirim atesi); tasinan mesalede false
   * @param duz    yuzlerin okudugu puruzsuz maskenin baglami (_duzPerde) | null
   * @param cam     camin ardindaki isik (fener, pencere): CAM_TITREME kati titrer, buyumez
   * @param sabit   hic titremez, buyumez (kristal, mantar, gun isigi)
   * @param acma    turun gucu (lights.json guc): delik perdeyi ne kadar acar, 0-1
   */
  _punchLight(lc, sx, sy, taban, timeMs, tohum0, duran = false, duz = null, cam = false, sabit = false, acma = 1) {
    const kisik = sabit ? 0 : alevKisilmasi(timeMs, isikTohumu(tohum0));
    const guc = lc.globalAlpha, r = Math.max(1, Math.round(taban));
    const x = Math.round(sx) + this.cam.x, y = Math.round(sy) + this.cam.y;
    const halka = cam || sabit ? 0 : 4 * Math.round(r * ALEV_BUYUME / 4), ic = Math.max(1, r - halka / 2);
    // +1: cokgenin kenari resmin en dis noktalarini yarim kesmesin
    const kayit = this._golgeBilgisi(tohum0, x, y, ic + halka + 1);
    this._isikDeposu.bas(lc, duz, kayit, { anahtar: tohum0, x, y, r: ic, duran, t: timeMs, halka, nefes: 1 - kisik }, guc * acma * (1 - 2 * LIGHT_FLICKER * (cam ? CAM_TITREME : 1) * kisik), this.cam);
    lc.globalAlpha = guc;
  }

  /**
   * Dunyadaki bir nokta bu karede ne kadar seciliyor, 0 (perdenin altinda) .. 1: gun isigi ve
   * yanan isiklar, golgeleriyle. Perdenin ustune cizilen etiketler (can cubugu) buna bakar.
   */
  _secilme(wx, wy) {
    let karanlik = Math.min(DUZ_PERDE_TAVANI, 1 - (this.world.currentLight() ?? 1));
    if (karanlik <= 0.02) return 1;
    const guc = this._geceGucu();
    for (const L of this._isiklar) {
      const uzak = Math.hypot(wx - L.wx, wy - L.wy);
      if (uzak >= L.r) continue;
      const poly = Data.lights?.shadows === false ? null : this._golgeler.get(L.key)?.poly;
      if (!poly || noktaCokgende(wx, wy, poly)) karanlik *= 1 - guc * (L.guc ?? 1) * isikAlfasi(uzak, L.r);
    }
    return 1 - karanlik;
  }

  /**
   * Bir isigin GORUS COKGENI - onbellekli.
   *
   * Isinlar her karede yeniden atilmaz. Cokgen sadece su ucunden biri
   * degisince hesaplanir: isik yer degistirdi (elde tutulan mesale),
   * yaricapi degisti (hava), ya da engeller degisti (biri cit kurdu -
   * collider.version). Sokak mesalesi boylece oyun boyunca BIR kere
   * hesaplanir; yuruyen oyuncunun mesalesi ise piksel basina bir kere -
   * ayni pikselde dururken hic.
   *
   * Konum TAM SAYIYA yuvarlanir: yarim piksel oynamak golgeyi degistirmez,
   * ama her karede yeni bir anahtar dogururdu.
   *
   * Engeller degisti ama BU isigin golgesi ayni kaldiysa (uzakta bir agac
   * kesildi) eski kayit doner: hazir isik resmi kayda baglidir, bosuna
   * yenilenmesin.
   *
   * Sahne degisince tablo sifirlanir (bkz. _mapLights).
   */
  _golgeBilgisi(anahtar, wx, wy, r) {
    const col = this.world.collider;
    // KAPATMA DUGMESI: data/lights.json -> shadows:false = eski duz daire
    if (!col || Data.lights?.shadows === false) return null;
    const x = Math.round(wx), y = Math.round(wy);
    const c = this._golgeler.get(anahtar);
    if (c && c.x === x && c.y === y && c.r === r && c.ver === col.version) return c;
    const occ = col.occluders(x, y, r);
    const kayit = { x, y, r, ver: col.version, poly: visibilityPolygon(x, y, r, occ) };
    if (c && c.x === x && c.y === y && c.r === r && c.poly.length === kayit.poly.length && c.poly.every((v, i) => v === kayit.poly[i])) {
      c.ver = col.version;
      return c;
    }
    this._golgeler.set(anahtar, kayit);
    return kayit;
  }


  /**
   * GECE KARANLIGI VE ISIK KAYNAKLARI  (BLOK H)
   *
   * Maske EKRAN cozunurlugunde degil DUNYA PIKSELI cozunurlugunde cizilir,
   * sonra yumusatma kapali olarak buyutulur. Sonuc: isigin kenari oyunun
   * kendi piksel izgarasina oturur - airbrush degil, pixel-art aydinlik.
   * Yumusak gecis yerine LIGHT_BANDS basamak var; basamaklar birbirine
   * nokta nokta (dithering) gecer, merkeze dogru karanlik silinir.
   */
  _drawLight(list, timeMs) {
    const light = this.world.currentLight() ?? 1;
    this._isiklar = [];
    if (light >= 0.98) return;

    const lc = this.lightCtx;
    const W = this.lightCanvas.width, H = this.lightCanvas.height;

    this._perde(lc, W, H, light);

    const guc = this._geceGucu();
    if (guc > 0) this._isiklariIsle(lc, list, timeMs, light, guc);

    // ctx donusumu zaten scale(pixelScale); yumusatma kapali oldugu icin
    // maske komsu-piksel yontemiyle buyur - kenarlar kare kare kalir.
    this.ctx.drawImage(this.lightCanvas, 0, 0);
    if (guc > 0) this._renkliIsik(guc);
  }

  /** RENKLI ISIK (kristal, mantar): perdenin USTUNE eklenir; delik soluktur, rengi bu verir. */
  _renkliIsik(guc) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = guc;
    for (const L of this._isiklar) {
      if (!L.parilti) continue;
      const r = Math.round(L.r);
      ctx.drawImage(pariltiResmi(r, L.parilti), Math.round(L.wx - this.cam.x) - r, Math.round(L.wy - this.cam.y) - r);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** Karanlik perdeyi g'nin tuvaline bastan boyar: W x H ekran, altta `alt` satir pay. */
  _perde(g, W, H, light, alt = 0) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H + alt);
    g.globalCompositeOperation = 'source-over';
    /* KARARTMANIN RENGI FAZA GORE DEGISIR: gece soguk lacivert, safak
     * amber, aksam kizil. Sabit lacivertle gun dogumu ile gun batimi ayni
     * gorunuyordu - oysa ikisi gunun iki ayri hissi. */
    const [tr, tg, tb] = this.world.currentTint();
    const karanlik = Math.min(DUZ_PERDE_TAVANI, 1 - light);
    g.fillStyle = `rgba(${tr}, ${tg}, ${tb}, ${karanlik})`;
    g.fillRect(0, 0, W, H + alt);

    /* VINYET: karanlik bastirdiginda ekranin KENARLARI tamamen kararsin.
     *
     * Duz perde her yeri esit karartiyordu: oyuncu ekranin kosesinde de tam
     * ortasinda da ayni kadar goruyordu. Vinyet "isigin ulastigi yer" ile
     * "ulasmadigi yer" ayrimini geri getiriyor - merkezde mevcut karanlik,
     * kenarda tam.
     *
     * Isik kaynaklari bunu da DELER: delme (destination-out) bundan sonra
     * geliyor, yani mesalenin cevresi vinyetin icinden de acilir. Kural
     * boylece "kenar karanlik" degil, "isigin olmadigi kenar karanlik".
     *
     * Gradyan her karede yeniden kurulmaz - sadece pencere, karanlik ya da
     * fazin rengi degisince (sisde de ayni kalip kullaniliyor). */
    if (karanlik > 0.02) {
      const anahtar = `${W}x${H}|${karanlik.toFixed(3)}|${tr},${tg},${tb}`;
      if (this._vinyetAnahtar !== anahtar) {
        /* Kenar tam kapansin diye: tavandaki karanlikta dis halka 1.0 olur.
         * Merkez saydam kalir, yani ortadaki parlaklik degismez. */
        const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30,
                                          W / 2, H / 2, Math.max(W, H) * 0.62);
        gr.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0)`);
        gr.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, ${(karanlik / DUZ_PERDE_TAVANI).toFixed(3)})`);
        this._vinyetGrad = gr; this._vinyetAnahtar = anahtar;
      }
      g.fillStyle = this._vinyetGrad;
      g.fillRect(0, 0, W, H + alt);
    }
  }

  /**
   * YUZLERIN OKUDUGU PERDE: isik maskesinin noktasiz ikizi (isikResmi.js
   * puruzsuz). Maskeden KOPYALANMAZ - az once cizilmis tuvali okumak pahalidir
   * (yuzSayfasi.js) - kendi perdesini boyar. Altinda bir karo pay var: ayagi
   * ekranin dibinde duran nesnenin onundeki satir da okunabilsin (yuzOnu).
   * @returns baglami; kip destination-out, isiklar basilmaya hazir
   */
  _duzPerde(light) {
    const W = this.lightCanvas.width, H = this.lightCanvas.height;
    const g = this._duzMaske ||= document.createElement('canvas').getContext('2d');
    if (g.canvas.width !== W || g.canvas.height !== H + TILE_SIZE) { g.canvas.width = W; g.canvas.height = H + TILE_SIZE; }
    g.globalAlpha = 1;
    this._perde(g, W, H, light, TILE_SIZE);
    g.globalCompositeOperation = 'destination-out';
    return g;
  }

  /** Gece isinin gucu, 0..1 (canli/gece.js). Ic mekanin isigi sabittir: ocak ve lamba hep tam. */
  _geceGucu() {
    return this.world.indoor ? 1 : geceGucu(this.world.currentLight() ?? 1);
  }

  /** Perdeye isik: delikler, on yuzler, kapi onu havuzlari. guc: alacakaranlikta 0 -> 1. */
  _isiklariIsle(lc, list, timeMs, light, guc) {
    const W = this.lightCanvas.width, H = this.lightCanvas.height;
    lc.globalCompositeOperation = 'destination-out';
    lc.globalAlpha = guc;

    /* ISIK LISTESI - uc kaynak, tek liste. Once hepsi karanligi deler,
     * sonra ayni liste on yuzleri aydinlatir (_drawLitFaces). duran: yeri
     * degismez (hazir resmi saklanir); tasinan yalniz oyuncunun mesalesi.
     *
     * a) STATIK HARITA ISIKLARI - sokak mesaleleri, ates cukurlari, isikli
     *    pencereler. Entity degiller: haritanin 'lights' katmanindan gelirler.
     * a2) YILDIRIM ATESLERI (BLOK S3) - kendi listelerinde. Sunucu da ayni
     *    effectiveRadius'u kullaniyor, iki taraf ayni cevabi veriyor.
     * b) ENTITY ISIKLARI - arazi yapilari, istasyonlar, mesaleler.
     *    -8: isik ayaktan degil govdeden ciksin.
     * Ekran disindakiler elenir - maskeyi kirpmak zaten yapiyor ama bosuna
     * isin atmayalim. */
    const hava = this._havaKarisim();
    const isiklar = this._isiklar;
    const ekranda = (sx, sy, r0) => { const r = enGenis(r0); return !(sx < -r || sy < -r || sx > W + r || sy > H + r); };
    for (const l of this._mapLights()) {
      const r = effectiveRadius(l.radius, l, hava);
      if (r && ekranda(l.x - this.cam.x, l.y - this.cam.y, r)) {
        isiklar.push({ wx: l.x, wy: l.y, r, key: `m${l.id}`, duran: true, cam: !!l.weatherProof, sabit: l.sabit, guc: l.guc, parilti: l.parilti });
      }
    }
    for (const f of this.fires) {
      if (timeMs < f.t0 || timeMs >= f.until || f.sahne !== this.world.sceneId) continue;
      const r = effectiveRadius(f.r, null, hava);
      if (r && ekranda(f.x - this.cam.x, f.y - this.cam.y, r)) isiklar.push({ wx: f.x, wy: f.y - 8, r, key: `fire${(f.t0 | 0)}`, duran: true });
    }
    /* Entity isiklari cizim listesinden DEGIL dunyadan toplanir: sprite'i ekran
     * disinda kalan bir istasyonun/mesalenin isigi ekrana yine de ulasir.
     * (Susler entity degil; fener isigi _mapLights'tan gelir.) */
    const yerel = this._local;
    for (const e of this.world.entities.values()) {
      const isSelf = e.id === this.world.selfId;
      const ben = isSelf ? this._benYeri(yerel) : null;
      const wx = ben ? ben.x : e.rx, wy = ben ? ben.y : e.ry;
      const taban = this._lightRadiusOf({ e, isSelf, wx, wy });
      if (taban && ekranda(wx - this.cam.x, wy - 8 - this.cam.y, taban)) {
        isiklar.push({ wx, wy: wy - 8, r: taban, key: `e${e.id}`, duran: e.t !== ENTITY.PLAYER, cam: this._camliMi(e) });
      }
    }

    (this._isikDeposu ||= new IsikDeposu()).yeniKare();
    const duz = isiklar.length && Data.lights?.shadows !== false ? this._duzPerde(light) : null;
    for (const L of isiklar) this._punchLight(lc, L.wx - this.cam.x, L.wy - this.cam.y, L.r, timeMs, L.key, L.duran, duz, L.cam, L.sabit, L.guc);

    // c) ON YUZLER (BLOK W2/W3): isik ondeyse nesne aydinlanir, golge arkasinda
    this._drawLitFaces(lc, list, timeMs, guc, isiklar, duz ? duz.canvas : this.lightCanvas);

    // d) CANLI DUNYA: ates bocegi isiklari ve kapi onundeki sicak havuz perdeyi deler
    this._delikleriAc(lc, list, light, guc);

    lc.globalAlpha = 1;
    lc.globalCompositeOperation = 'source-over';
  }

  /**
   * GECE DELIKLERI (isik tuvalinde, on yuzlerden sonra): ates bocegi
   * isiklari (canli dunyanin `delik` listesi) ve isiksiz (fener olmayan)
   * binalarin ayaga yakin EMIT kumeleri - kapi, zemin kat penceresi - icin
   * ayaginin onunde sicak bir havuz. Kip destination-out: perde orada incelir.
   * Havuzun gucu 0.7 x parlama; ust kat pencereleri (HAVUZ_DY'den yukari)
   * yere isik dusurmez. EMIT piksellerinin kendi isigi (W3) _drawLitFaces'te,
   * burada degismez. Sonda kip source-over, alfa 1.
   */
  _delikleriAc(lc, list, light, guc = 1) {
    lc.globalCompositeOperation = 'destination-out';
    lc.globalAlpha = 1;
    const D = this.canli?.listeler.delik;
    if (D) canliListeCiz(lc, D, this.cam);
    const alfa = 0.7 * parlamaAlfa(light) * guc;
    if (alfa > 0) {
      const P = this._isikParca, camX = this.cam.x, camY = this.cam.y;
      P.ad = 'zemin_isik'; P.alfa = alfa;
      for (let i = 0; i < list.length; i++) {
        const e = list[i].e;
        if (e.t !== NESNE || e.n.isik) continue;
        const n = e.n, K = this._emitNoktalari(n);
        if (!K) continue;
        for (let j = 0; j < K.length; j++) {
          if (-K[j].dy > HAVUZ_DY) continue;
          P.x = n.x + (n.flipX ? -K[j].dx : K[j].dx);
          P.y = n.y + 4;
          canliCiz(lc, P, camX, camY);
        }
      }
    }
    lc.globalCompositeOperation = 'source-over';
  }

  /**
   * GECE PARLAMASI - perdeden (_drawLight) SONRA, havadan once. Gorunen
   * nesnelerin EMIT kumelerine 'lighter' ile hale: isikli nesneye turunun
   * titreyen halesi (HALE, yoksa fener_isik; turu halesizse hic), binanin penceresine pencere_isik. Sonra ates bocekleri
   * source-over (perdenin ustunde parlak). Gunduz (parlama 0) hic cizilmez.
   */
  _drawParilti(list, timeMs) {
    const a = parlamaAlfa(this.world.currentLight() ?? 1) * this._geceGucu();
    if (a <= 0) return;
    const ctx = this.ctx, P = this._isikParca, camX = this.cam.x, camY = this.cam.y, t = timeMs / 1000;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < list.length; i++) {
      const e = list[i].e;
      if (e.t !== NESNE) continue;
      const n = e.n, K = halesiz(n.isik) ? null : this._emitNoktalari(n);
      if (!K || !K.length) continue;
      P.ad = n.isik ? (HALE[n.isik] || 'fener_isik') : 'pencere_isik';
      // Tohum yerdeki isiginkiyle ayni (_isiklariIsle: m + nesne numarasi): hale ve isik birlikte oynar
      P.alfa = n.isik ? a * titreme(t, n.isikTohum ??= isikTohumu(`m${n.id}`)) : a;
      for (let j = 0; j < K.length; j++) {
        P.x = n.x + (n.flipX ? -K[j].dx : K[j].dx);
        P.y = n.y + K[j].dy;
        canliCiz(ctx, P, camX, camY);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const G = this.canli?.listeler.gece;
    if (G) canliListeCiz(ctx, G, this.cam);
  }

  /**
   * Bir nesnenin pencere/fener cami noktalari (EMIT kumeleri, ayaga gore
   * {dx, dy}) - iki kat onbellek: once nesnenin kendisi (WeakMap; sicak
   * dongude metin anahtari kurulmaz), yoksa 'dosya|rx|w' (ayni resimli
   * nesneler tek hesap). Resim (ya da maskesi) henuz hazir degilse null:
   * hicbir onbellege yazilmaz, sonraki karede yeniden denenir. Maskesiz [].
   * Nesneler setTilemap'te yeniden kurulur; eski kayitlar kendiliginden duser.
   */
  _emitNoktalari(n) {
    let k = this._emitNesne.get(n);
    if (k) return k;
    const anahtar = `${n.dosya}|${n.rx}|${n.w}`;
    k = this._emitler.get(anahtar);
    if (!k) {
      const s = surfaceOf(PATHS.sprite(n.dosya));
      if (!s) return null;
      k = s.classes ? emitKumeleri(s.classes, s.w, n.rx ?? 0, n.w, n.h) : [];
      this._emitler.set(anahtar, k);
    }
    this._emitNesne.set(n, k);
    return k;
  }

  /**
   * ON YUZLER (BLOK W2 + W3): her sprite, AYAGININ DIBINDEKI zeminin isigini
   * alir; kendi isigi olan pikselleri (pencere, alev) hep aydinlik kalir.
   *
   * Hafif egik bakista sprite dikey bir tabela, golge zemine duser. Yuzun
   * isigi = tabaninin onundeki zemin satiri (surekli, butun isiklarin
   * toplami, gorunurluk dahil). Serit sprite'in ustune dikey surulur, alfa
   * ile maskelenir: saydam piksellerden gorunen arkadaki zemin kendi
   * golgesinde kalir. Bir ara isin duvar karesinin icinden gecirildi; o da
   * kare kare kirik golgeler ve aydinlik catilar birakti.
   *
   * KENDI ISIGI: sprite'in yaninda X.yuzey.png varsa (shared/surface.js) beyaz
   * (EMIT) piksellerine serit konmaz, maskede delik kalir. Oteki siniflar (cati,
   * yanlar) on yuzle AYNI isigi alir: yon payi, tepe kararmasi ve cati solmasi
   * 2026-12-15'te kalkti (CONTENT.md bolum 39). surfaces.enabled=false: maske yok.
   *
   * HIZ: parcalar once ortak sayfada hazirlanir, sonra topluca maskeye basilir
   * (yuzSayfasi.js). Eskiden tek kucuk tuval her parcada cizilip hemen
   * okunuyordu; karede ~480 pahali okuma, FPS 200 -> 5-30.
   *
   * Yuz sayfasi KARANLIK tasir (isik maskesinin kendisi gibi).
   *
   * ORNEKLEME GENISLIGI: entity'de ayak izi (carpisma kutusu) genisligi,
   * sprite'a yatay gerdirilir. Tacli agac (TAC_ORANI) haric: tepesi 32 px,
   * govdesi 10 px; o butun eninin ortalamasini duz alir.
   *
   * kaynak: seritlerin okundugu maske - isik varken PURUZSUZ ikizi (_duzPerde).
   * Noktali maskenin tek satiri sprite boyuna gerilince dikey cizgi olurdu.
   */
  _drawLitFaces(lc, list, timeMs, guc = 1, isiklar = null, kaynak = this.lightCanvas) {
    if (Data.lights?.shadows === false) return;
    const W = this.lightCanvas.width, H = this.lightCanvas.height, T = TILE_SIZE;
    const maskeli = Data.lights?.surfaces?.enabled !== false;
    const ekranda = (dx, dy, w, h) => !(dx + w <= 0 || dx >= W || dy + h <= 0 || dy >= H);
    /** Karenin parcalari, CIZIM SIRASIYLA (arkadan one). (sx, sy) ayak, fw ornekleme eni. */
    const P = [];

    // 1a) HARITA YUZLERI - duvar, ucurum, cit dizileri
    if (this.tilemap) {
      for (const r of this.tilemap.faceRuns(this.cam)) {
        const w = r.w * T, h = r.n * T;
        const sx = r.tx * T - this.cam.x + w / 2, sy = (r.ty + 1) * T - this.cam.y;
        const dx = Math.round(sx - w / 2), dy = Math.round(sy - h);
        if (ekranda(dx, dy, w, h)) P.push({ w, h, dx, dy, sx, sy, fw: w, r });
      }
    }

    // 1b) ENTITY'LER
    for (const it of list) {
      if (it.e.t === CANLI || it.e.t === ATES) continue;   // yuz almazlar: perdenin altinda duz kararirlar
      const kutu = this._spriteBoxOf(it.e);
      if (!kutu) continue;
      const { w, h } = kutu;
      if (h <= YER_SUSU_BOY && (it.e.t === PARSEL || (it.e.t === NESNE && !it.e.n.tabanPx))) continue;
      const dx = Math.round(it.sx - w / 2), dy = Math.round(it.sy - h);
      if (!ekranda(dx, dy, w, h)) continue;
      const fw = it.e.t === NESNE
        ? (it.e.n.tabanPx?.w ?? Math.min(w, 8))
        : (this.world._collisionBoxOf(it.e)?.w ?? Math.min(w, 8));
      const p = { w, h, dx, dy, sx: it.sx, sy: it.sy, fw, it };
      if (it.e.t === NESNE) p.onu = this._yuzOnu(it.e.n);
      const dosya = maskeli ? this._spriteFileOf(it.e) : null;
      const yuzey = dosya ? surfaceOf(PATHS.sprite(dosya)) : null;
      if (yuzey?.masked) {
        p.resim = yuzey.image;
        p.isik = yuzey.isik;
        p.yuzey = yuzey;                                // catisi asagida, serit bilinince
        // Serit: kaynak agacinin / susun bu karesinin dilimi (susta flipX ise aynali)
        p.kx = it.e.t === NESNE ? (it.e.n.rx ?? 0) + (it.kare ?? 0) * w : it.e.t === ENTITY.NODE ? (it.kare ?? 0) * w : 0;
        p.ayna = it.e.t === NESNE && !!it.e.n.flipX;
        if (w >= TAC_ORANI * fw) { p.tac = true; p.fw = w; }
      } else {
        // Oyuncu ve NPC: birlesik sayfadan tek kare; kirpma ve katman katman cizim gerekmez
        const hal = this._karakterHali(it, timeMs), sayfa = hal && karakterSayfasi(hal.ly);
        if (sayfa) { p.resim = sayfa; p.kx = hal.kare * w; p.ky = hal.yon * h; }
      }
      P.push(p);
    }
    if (!P.length) return;

    /* SERIT: ayagin onundeki zemin satiri. CATI (maskede kirmizi) bu seridin ORTALAMASINI duz alir.
     * Cogu sprite'ta cati ustte duz bir banttir (catiSatir): hucrenin ust satirlari ortalamayi, alttakiler
     * seridi alir - ek hucre yok. Yaninda duvar yukselen catilar (kale, demirci) kendi hucresinde (p.c).
     * Yalniz serit bir isigin dairesine degiyorsa: degmiyorsa serit duz perdedir
     * (en cok vinyetin yumusak egimi), gerilmesi cizgi birakmaz - ek is yok. isiklar verilmezse (testler)
     * her catiya uygulanir. */
    const isikDeger = ({ kx, kw, satir }) => isiklar.some((L) => {
      const cx = L.wx - this.cam.x, cy = L.wy - this.cam.y, r = enGenis(L.r);
      const dx = Math.max(kx, Math.min(kx + kw, cx)) - cx, dy = satir + 0.5 - cy;
      return dx * dx + dy * dy < r * r;
    });
    for (const p of P) {
      const satir = Math.min(kaynak.height - 1, Math.floor(p.sy) + (p.onu ?? YUZ_ONU));
      if (satir < 0) continue;
      const kx = Math.max(0, Math.min(W - 1, Math.round(p.sx - p.fw / 2)));
      p.serit = { kx, satir, kw: Math.max(1, Math.min(p.fw, W - kx)) };
      const yz = p.yuzey;
      if ((!yz?.cati && !p.tac) || (isiklar && !isikDeger(p.serit) && !(p.tac && isikDeger({ ...p.serit, satir: satir - TAC_ARKA })))) continue;
      if (p.tac) p.ust = p.h;
      else if (yz.catiSatir) p.ust = Math.min(p.h, yz.catiSatir);
      else { p.resim = yz.govde; p.cati = yz.cati; p.c = { w: p.w, h: p.h }; }
    }

    /* 2) ORTAK SAYFA. Sira onemli: once butun cizimler, sonra butun kopyalar
     * (yuzSayfasi.js - araya karistirmak FPS'i 300'den 5'e dusuruyordu). */
    const sayfa = this._yuzSayfasi ||= new YuzSayfasi();
    /* Her kat (birbirine degmeyen parcalar) sayfada bir bant, parcalar ekrandaki yerlerinde. Catisi kendi
     * hucresinde olanlarin catilari (p.c, govdeyle ayni yerde) katin ikinci bandinda. */
    const gruplar = katlar(P).map((kat) => {
      const catilar = [];
      for (const p of kat) if (p.c) { p.c.dx = p.dx; p.c.dy = p.dy; catilar.push(p.c); }
      return catilar.length ? [kat, catilar] : [kat];
    });
    const kopyalar = sayfa.yerlestir(gruplar.flat(), W, H);
    const sil = sayfa.sil.g, yuz = sayfa.yuz.g, en = sayfa.en, boy = sayfa.dolu;
    /** Resmin parcaya dusen karesini (x, y)'ye kopyalar; verilmezse parcanin sayfadaki yeri. */
    const kopya = (g, { kx, ky = 0, x: px, y: py, w, h, ayna }, resim, x = px, y = py) => {
      if (!ayna) { g.drawImage(resim, kx, ky, w, h, x, y, w, h); return; }
      g.save();
      g.translate(x + w, y);
      g.scale(-1, 1);
      g.drawImage(resim, kx, ky, w, h, 0, 0, w, h);
      g.restore();
    };
    /** Harita dizisinin karolari; cls verilirse yalniz o sinifin pikselleri. */
    const karolar = (g, { r, x, y }, cls = null) => {
      for (let i = 0; i < r.w; i++) for (let j = 0; j < r.n; j++) {
        this.tilemap.drawTileTo(g, r.tx + i, r.ty - j, x + i * T, y + (r.n - 1 - j) * T, cls);
      }
    };

    // 2a) SILUET
    for (const p of P) {
      const { x, y, w, h, it } = p;
      if (p.r) { karolar(sil, p); continue; }
      if (p.resim) {
        // Hayalet (nesnenin arkasindaki oyuncu): siluet de yari saydam, karanligi nesneninkiyle karisir
        if (it.soluk) sil.globalAlpha = HAYALET;
        kopya(sil, p, p.resim);
        if (p.c) kopya(sil, p, p.cati, p.c.x, p.c.y);
        if (it.soluk) sil.globalAlpha = 1;
        continue;
      }
      // MASKESIZ (canli, boyanmamis sanat)
      sil.save();
      if (it.e.t !== NESNE) { sil.beginPath(); sil.rect(x, y, w, h); sil.clip(); }   // kutusundan tasan cizim komsuya girmesin
      sil.translate(x - p.dx, y - p.dy);
      this._drawEntity(sil, it, timeMs);
      sil.restore();
    }

    // 2b) YUZ: ayagin onundeki zemin satiri, parca boyuna gerilmis
    for (const p of P) {
      if (!p.serit) continue;
      const { kx, satir, kw } = p.serit, ust = p.ust ?? 0;       // ust: catinin bandi, seridi almaz
      if (ust < p.h) yuz.drawImage(kaynak, kx, satir, kw, 1, p.x, p.y + ust, p.w, p.h - ust);
    }
    // 2c) CATI: seridin birkac noktasi 'lighter' ve 1/n alfayla toplanir = ortalama, hucreye duz
    // (seritlerle ayni maskeden okur: yeni pahali okuma yok)
    yuz.globalCompositeOperation = 'lighter';
    for (const p of P) {
      if (!p.c && !p.ust) continue;
      const { x, y, w } = p.c ?? p, h = p.c ? p.c.h : p.ust;      // kendi hucresi ya da hucrenin ust bandi
      const { kx, satir, kw } = p.serit, n = p.tac ? 4 : Math.max(2, Math.min(CATI_ORNEK, Math.ceil(kw / CATI_ARA)));
      yuz.globalAlpha = 1 / n;
      if (p.tac) {
        const arka = Math.max(0, satir - (p.onu ?? YUZ_ONU) - TAC_ARKA);
        for (let i = 0; i < n; i++) yuz.drawImage(kaynak, kx + Math.floor((i & 1 ? 0.75 : 0.25) * kw), i < 2 ? satir : arka, 1, 1, x, y, w, h);
      } else for (let i = 0; i < n; i++) yuz.drawImage(kaynak, kx + Math.floor((i + 0.5) * kw / n), satir, 1, 1, x, y, w, h);
    }
    yuz.globalAlpha = 1;
    yuz.globalCompositeOperation = 'source-over';
    // Butun sayfa TEK islemde siluetlere hapsedilir: serit saydam piksele ve komsuya tasmaz
    yuz.globalCompositeOperation = 'destination-in';
    yuz.drawImage(sayfa.sil.cv, 0, 0, en, boy, 0, 0, en, boy);
    // Kendi isigi: karanlik tasimaz, maskede sadece delik kalir
    yuz.globalCompositeOperation = 'destination-out';
    for (const p of P) {
      if (p.isik) kopya(yuz, p, p.isik);
      else if (p.r && maskeli) karolar(yuz, p, SURFACE.EMIT);
    }

    /* 3) MASKE: siluet deler, yuz karanligi geri koyar. Sayfalar artik degismiyor,
     * kopyalar ucuz. Delik SILUETTEN acilir, yuzden degil: aydinlik bir yuzun
     * karanligi yoktur, SAYDAMDIR - saydamlik delik acamaz. (Bir ara tek katmana
     * indirilmisti, isigin onunde duran sprite ZIFIRI kalmisti - kullanici bildirdi.)
     * Arkadan one: onde duran sprite arkasindakinin yuzunu EZER, aydinlik oyuncunun
     * ustunde arkasindaki duvarin karanligi kalmaz. guc < 1: eski maske ile yenisinin karisimi.
     * Yuz 'lighter' ile TOPLANIR: a alfali piksel cevrenin karanligini D(1 - a)'ya indirir, yuz a * F
     * ekler; F = D iken sonuc tam D. 'source-over' eklerken kalani bir daha kisar: yari saydam yer
     * golgesi, soluk agac ve guc < 1 iken her sprite cevresinden aydinlik cikar. */
    lc.globalAlpha = guc;
    let k = 0;
    for (const grup of gruplar) {                 // kat kat, her bant TEK kopya
      const bantlar = kopyalar.slice(k, k += grup.length);
      lc.globalCompositeOperation = 'destination-out';
      for (const b of bantlar) if (b.w && b.h) lc.drawImage(sayfa.sil.cv, b.x, b.sy, b.w, b.h, b.x, b.y, b.w, b.h);
      lc.globalCompositeOperation = 'lighter';
      for (const b of bantlar) if (b.w && b.h) lc.drawImage(sayfa.yuz.cv, b.x, b.sy, b.w, b.h, b.x, b.y, b.w, b.h);
    }
    lc.globalCompositeOperation = 'source-over';
  }

  /** Harita nesnesinin yuz ornegi ayagin kac px altindan (yuzOnu): nesne basina bir kez hesaplanir. */
  _yuzOnu(n) {
    const map = this.world.map;
    return map ? n.onu ??= yuzOnu(n, (tx, ty, y) => map.tileShadesRow(tx, ty, y)) : YUZ_ONU;
  }

  /**
   * Maske uygun entity'nin tek parca PNG dosyasi (assets/sprites'a gore);
   * degilse null. Tarla disarida: topragi zemin, ekini maskesiz (tamami on yuz).
   */
  _spriteFileOf(e) {
    switch (e.t) {
      case NESNE: return e.n.dosya;
      case PARSEL: return e.dosya;
      case ENTITY.NODE: return nodeSpriteFile(Data.nodes[e.k] || {}, e.s) || null;
      case ENTITY.STATION: return Data.stations[e.k]?.sprite || null;
      case ENTITY.BUILD: {
        const def = Data.buildables[e.k];
        return def && def.kind !== 'farm' ? buildSpriteFile(def, e.s, e.d === 1) : null;
      }
      case ENTITY.STALL: return Data.stallDef ? stallSpriteFile(Data.stallDef, e.f ?? 0) : null;
      case ENTITY.RENTAL: return Data.rentSign?.sprite || null;
      default: return null;
    }
  }

  /**
   * DIK duran cizimin kutusu {w, h} - alt-orta anchor; yoksa (ya da resmi henuz
   * yuklenmediyse) null: ekran kirpmasi ayak noktasina bakar, yuz isigi atlar.
   * Yere dusen esya ve tarlanin topragi sayilmaz; ekili tarlanin kutusu ekin hucresidir.
   */
  _spriteBoxOf(e) {
    // Sus: kutu serit genisligi degil KARE olcusu (dosyadan once bakilir)
    if (e.t === NESNE) return { w: e.n.w, h: e.n.h };
    const dosya = this._spriteFileOf(e);
    if (e.t === ENTITY.NODE) {
      const d = dosya ? worldSpriteSize(dosya) : null;
      if (!d) return null;
      const k = kaynakKutusu(Data.nodes[e.k] || {}, e.s, d.w, d.h);   // serit ise kare olcusu
      return { w: k.w, h: k.h };
    }
    if (dosya) return worldSpriteSize(dosya);
    switch (e.t) {
      case ENTITY.BUILD: return cropFrameSize(Data.crops?.[e.c]);   // tarla (diger yapilarin dosyasi var)
      case ENTITY.MOB: return e.s === 'dead' ? mobDeadSize(Data.mobs[e.k]) : mobFrameSize(Data.mobs[e.k]);
      case ENTITY.PLAYER:
      case ENTITY.NPC: return characterFrameSize(e.ly?.[0] || 'base_light');
      default: return null;
    }
  }

  /* ==========================================================================
   * HAVA  (BLOK H)
   *
   * Havayi SUNUCU secer; burasi sadece cizer. Damla, sicrama, sis tulu ve
   * simsek PNG'dir (assets/sprites/canli/). Saklanmazlar: konumlari zamandan ve
   * sira numarasindan HESAPLANIR (client/js/canli/yagis.js). Boylece pencere
   * boyutu degisince yeniden kurulacak bir parcacik havuzu olmaz.
   * ========================================================================== */

  /**
   * SICRAMALAR: yagmurun yere degdigi yer. Zemin gecisinde cizilir; catinin ve
   * karakterin altinda kalir, gece yerle birlikte kararir.
   */
  _drawSicramalar(timeMs) {
    const w = this.world, t = this._havaT(), tSn = timeMs / 1000;
    canliListeCiz(this.ctx, this.yagis.sicramalar(w.weatherPrev, 1 - t, tSn, this.cam), this.cam);
    canliListeCiz(this.ctx, this.yagis.sicramalar(w.weather, t, tSn, this.cam), this.cam);
  }

  _drawWeather(timeMs) {
    const w = this.world;
    const t = this._havaT();
    const karisim = this._havaKarisim();

    const ctx = this.ctx, cam = this.cam;
    const W = cam.w, H = cam.h;

    /* SIS: dibini birakir, uzagi kapatir. "Gorus dususu" tam olarak budur -
     * ekrani duz gri yapmak degil, ufku almak.
     *
     * Yogunluk KARISIMDAN gelir, yani sis acilirken/kapanirken yumusak
     * gecer. Gradyan her karede yeniden kurulmaz: sadece pencere boyu ya da
     * yogunluk degisince - her kare createRadialGradient cagirmak bosunaydi. */
    const pus = karisim?.fog ?? 0;
    if (pus > 0.002) {
      if (this._pusW !== W || this._pusH !== H || Math.abs((this._pusY ?? -1) - pus) > 0.004) {
        /* Sisin ORTASI DA PUSLU olmali - sadece kenari kapatmak "her yer
         * goruluyor" hissi veriyordu. Merkez temiz kalinca oyuncu cevresini
         * net goruyor ve sis bir cerceve suslemesine donusuyordu.
         *
         * Merkezde puslu ama secilebilir (0.35), yariyolda belirgin (0.72),
         * kenarda tam. Kapanan alan da genisledi: 0.60 -> 0.42. */
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.04,
                                           W / 2, H / 2, Math.max(W, H) * 0.42);
        g.addColorStop(0, `rgba(202, 210, 220, ${pus * 0.35})`);
        g.addColorStop(0.55, `rgba(202, 210, 220, ${pus * 0.72})`);
        g.addColorStop(1, `rgba(202, 210, 220, ${pus})`);
        this._pusGrad = g; this._pusW = W; this._pusH = H; this._pusY = pus;
      }
      ctx.fillStyle = this._pusGrad;
      ctx.fillRect(0, 0, W, H);
    }

    /* SIS TULLERI perdenin ustunde suzulur. Yalniz 'fog' turunun kendi payiyla:
     * yagmurun ve firtinanin pusu tul getirmez. */
    const tSn = timeMs / 1000;
    const sis = (w.weather === 'fog' ? t : 0) + (w.weatherPrev === 'fog' ? 1 - t : 0);
    canliListeCiz(ctx, this.yagis.sisler(sis, tSn, cam), cam);

    /* YAGIS CAPRAZ GECER: eskisi sonerken yenisi aciliyor. Tek bir "aktif
     * hava" cizilseydi yagmur bitince damlalar pat diye kaybolurdu. Liste ikisinde
     * de ayni dizidir: ikincisi istenmeden once ilki cizilir. */
    canliListeCiz(ctx, this.yagis.damlalar(w.weatherPrev, 1 - t, tSn, cam), cam);
    canliListeCiz(ctx, this.yagis.damlalar(w.weather, t, tSn, cam), cam);
  }

  /**
   * YILDIRIM. Sunucu "su noktaya dustu" der; hasar ve agacin yok olmasi
   * orada coktan islendi. Buradaki tek is carpma hissi: kisa bir beyaz
   * parlama ve gokten inen zikzak. Kayitlar dustukleri sahnenin kimligini tasir:
   * oyuncu bu arada iceri girerse yildirim ve ates orada gorunmez.
   */
  addBolt(m) {
    const simdi = performance.now(), sahne = this.world.sceneId;
    this.bolts.push({ x: m.x, y: m.y, t0: simdi, seed: Math.random() * 1000, sahne });
    if (this.bolts.length > 6) this.bolts.shift();
    /* Ates carpmadan biraz SONRA gorunur: once simsek, sonra tutusma. */
    if (m.fire) {
      // render zamani zamanOfs kadar kaymis olabilir (ileri); ates ayni saatte yasar
      const ts = simdi + this.zamanOfs;
      this.fires.push({ x: m.x, y: m.y, t0: ts + 180, until: ts + m.fire.ms, r: m.fire.r, sahne });
      if (this.fires.length > 8) this.fires.shift();
    }
    gokGurultusu();
  }

  /**
   * Tek YANAN ATES (BLOK S3), derinlik sirasindaki yerinde (_atesleriTopla).
   *
   * Iki kare arasinda gecis yaparak titrer; kare secimi ZAMANDAN
   * hesaplanir, saklanan bir sayac yok. Son saniyede sonuyormus gibi
   * solar ki pat diye kaybolmasin.
   */
  _drawAtes(ctx, it, timeMs) {
    const kalan = it.f.until - timeMs;
    ctx.save();
    if (kalan < 900) ctx.globalAlpha = kalan / 900;
    drawWorldSprite(ctx, YANGIN[((timeMs / 110) | 0) % 2], it.sx, it.sy);
    ctx.restore();
  }

  _drawBolts() {
    if (!this.bolts.length) return;
    const ctx = this.ctx;
    const now = performance.now();
    const W = this.cam.w, H = this.cam.h;

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      const k = (now - b.t0) / 620;
      if (k >= 1) { this.bolts.splice(i, 1); continue; }
      if (b.sahne !== this.world.sceneId) continue;

      // Ekran carpmasi: aninda parlar, hizla soner
      if (k < 0.30) {
        ctx.fillStyle = `rgba(255, 250, 232, ${0.5 * (1 - k / 0.30)})`;
        ctx.fillRect(0, 0, W, H);
      }

      // Gokten agacin dibine inen kol; bicimi b.seed'den gelir, gorunurken degismez
      if (k < 0.20) {
        ctx.save();
        ctx.globalAlpha = 1 - k / 0.20;
        canliListeCiz(ctx, simsekParcalari(b, this.cam, this._simsek), this.cam);
        ctx.restore();
      }
    }
  }

  /**
   * ARAZI SINIRLARI  (BLOK E1)
   *
   * Parseller entity degildir; sunucudan gelen dikdortgen listesidir
   * (world.plots). Cit ve kilit BLOK E2'nin isi - burada sadece sinir ve
   * sahiplik gorunur: bos parsel soluk altin, baskasininki mavi, seninki
   * yesil ve hafif dolgulu.
   */
  _drawPlots(ctx) {
    const list = this.world.plots;
    if (!list?.length) return;
    const benim = this.world.selfCharacterId;
    const cam = this.cam;

    ctx.save();
    ctx.lineWidth = 1;
    for (const p of list) {
      // Kamera disindakini cizme - 200+ parselde tek tek cizmek israf
      if (p.x + p.w < cam.x || p.x > cam.x + cam.w || p.y + p.h < cam.y || p.y > cam.y + cam.h) continue;

      const seninki = benim != null && p.oid === benim;
      const dolu = !!p.oid;
      const x = Math.round(p.x - cam.x) + 0.5;
      const y = Math.round(p.y - cam.y) + 0.5;

      if (seninki && this.world.indoor) {                 // disarida toprak zaten belli eder
        ctx.fillStyle = 'rgba(120, 230, 140, 0.10)';
        ctx.fillRect(x, y, p.w - 1, p.h - 1);
      }
      ctx.strokeStyle = seninki ? 'rgba(140, 240, 160, 0.85)'
        : dolu ? 'rgba(130, 175, 255, 0.45)'
          : 'rgba(226, 186, 76, 0.35)';
      ctx.strokeRect(x, y, p.w - 1, p.h - 1);

      // Kose isaretleri: sinir cizgisi soluk kaldiginda bile parsel okunsun
      const k = 5;
      ctx.beginPath();
      ctx.moveTo(x, y + k); ctx.lineTo(x, y); ctx.lineTo(x + k, y);
      ctx.moveTo(x + p.w - 1 - k, y); ctx.lineTo(x + p.w - 1, y); ctx.lineTo(x + p.w - 1, y + k);
      ctx.moveTo(x, y + p.h - 1 - k); ctx.lineTo(x, y + p.h - 1); ctx.lineTo(x + k, y + p.h - 1);
      ctx.moveTo(x + p.w - 1 - k, y + p.h - 1); ctx.lineTo(x + p.w - 1, y + p.h - 1); ctx.lineTo(x + p.w - 1, y + p.h - 1 - k);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Parselin ust kenarina sahip adi - ekran uzayinda, metin net kalsin. */
  _drawPlotLabels(ctx) {
    const list = this.world.plots;
    if (!list?.length) return;
    const benim = this.world.selfCharacterId;
    const z = this.cssScale;
    const cam = this.cam;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 3;

    for (const p of list) {
      if (p.x + p.w < cam.x || p.x > cam.x + cam.w || p.y + p.h < cam.y || p.y > cam.y + cam.h) continue;
      const seninki = benim != null && p.oid === benim;
      // Bos parsellerin adini her karede yazmiyoruz - 200 parselde yazi cormesi olur.
      if (!p.o && !seninki) continue;

      const sx = (p.x + p.w / 2 - cam.x) * z;
      const sy = (p.y - cam.y) * z - 3;
      const yazi = seninki ? (p.o || 'Senin') + ' - arazin' : p.o;
      ctx.strokeStyle = 'rgba(0,0,0,.85)';
      ctx.strokeText(yazi, sx, sy);
      ctx.fillStyle = seninki ? '#8ce89a' : '#9dc0ff';
      ctx.fillText(yazi, sx, sy);
    }
  }

  /**
   * INSAAT HAYALETI  (BLOK E2)
   *
   * Yerlestirme modunda imlecin altindaki tile'a yari saydam bir onizleme
   * cizer. Yesil = buraya sigar gibi gorunuyor, kirmizi = sigmaz.
   *
   * DIKKAT: buradaki renk bir TAHMINDIR, izin degil. Kurulup kurulamayacagina
   * SUNUCU karar verir; hayalet sadece nisan almani kolaylastirir.
   */
  /**
   * MENZILLI VURUSUN MERMISI (BLOK F).
   * Sunucu "su noktadan su noktaya, su kadar surede bir atis oldu" der; hasar
   * o an zaten islenmistir. Mermi bu yuzden tamamen gorseldir - carpisma da,
   * hedef sorgusu da yoktur. Suresi dolan kendini listeden siler.
   * Turune gore cizim (diken, ok, buyu): mermi.js.
   */
  addShot(m) {
    this.shots.push({ ...m, t0: performance.now() });
    if (this.shots.length > 32) this.shots.shift();
  }

  _drawShots(ctx) {
    if (!this.shots.length) return;
    const now = performance.now();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const k = (now - s.t0) / Math.max(1, s.ms);
      if (k >= 1) this.shots.splice(i, 1);
      else mermiCiz(ctx, s, k, this.cam);
    }
  }

  _drawGhost(ctx) {
    const g = this.ghost;
    if (!g?.def) return;
    const t = TILE_SIZE;
    const fw = g.def.tiles?.w ?? 1, fh = g.def.tiles?.h ?? 1;
    const px = g.tx * t - this.cam.x;
    const py = g.ty * t - this.cam.y;

    ctx.save();
    ctx.globalAlpha = 0.75;
    // Sprite'in kendisi - ayak noktasi alanin ALT-ORTASI
    drawBuild(ctx, g.def, g.def.kind === 'gate' ? 'open' : 'set',
      px + (fw * t) / 2, py + fh * t);
    ctx.globalAlpha = 1;

    ctx.lineWidth = 1;
    ctx.strokeStyle = g.ok ? 'rgba(140, 240, 160, .95)' : 'rgba(240, 120, 110, .95)';
    ctx.fillStyle = g.ok ? 'rgba(140, 240, 160, .16)' : 'rgba(240, 120, 110, .18)';
    ctx.fillRect(px, py, fw * t, fh * t);
    ctx.strokeRect(Math.round(px) + 0.5, Math.round(py) + 0.5, fw * t - 1, fh * t - 1);
    ctx.restore();
  }

  _drawCollisionDebug(ctx) {
    const map = this.world.map;
    if (!map) return;
    const t = map.tileWidth;
    const x0 = Math.floor(this.cam.x / t), x1 = Math.ceil((this.cam.x + this.cam.w) / t);
    const y0 = Math.floor(this.cam.y / t), y1 = Math.ceil((this.cam.y + this.cam.h) / t);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ff2d2d';
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (map.isSolidTile(tx, ty)) ctx.fillRect(tx * t - this.cam.x, ty * t - this.cam.y, t, t);
      }
    }
    ctx.fillStyle = '#2d7dff';
    for (const b of this.world.collider.blockers.values()) {
      if (b.w > 0 && b.h > 0) ctx.fillRect(b.x - b.w / 2 - this.cam.x, b.y - b.h - this.cam.y, b.w, b.h);
    }

    /* GOLGE IZI (BLOK W4) - SARI. Mavi kutu "nereden yurunmez", sari "isigi
     * nerede keser". Ikisi artik ayri sey; bu gosterge olmadan data
     * dosyasindaki sayilari korlemesine ayarlamak gerekirdi. */
    ctx.fillStyle = '#ffd42d';
    for (const b of this.world.collider.blockers.values()) {
      if (!b.opaque) continue;
      const parcalar = b.shadow || [{ x: 0, y: 0, w: b.w, h: b.h }];
      for (const g of parcalar) {
        if (!(g.w > 0) || !(g.h > 0)) continue;
        const gx = g.x || 0, gy = g.y || 0;
        ctx.fillRect(b.x + gx - g.w / 2 - this.cam.x, b.y + gy - g.h - this.cam.y, g.w, g.h);
      }
    }
    // Haritanin kismi kareleri (cit tile'i): ayni sari
    for (const g of map.shadowRectsNear?.(this.cam.x + this.cam.w / 2, this.cam.y + this.cam.h / 2,
      Math.max(this.cam.w, this.cam.h)) || []) {
      ctx.fillRect(g.l - this.cam.x, g.t - this.cam.y, g.r - g.l, g.b - g.t);
    }
    ctx.restore();
  }

  /**
   * Isim ve can cubugu (ekran uzayinda net metin), en ustte hedefin adi ve E rozeti.
   * Hedefin kendi yazisi (NPC, stant, kiralik tabela) da sona kalir: baska etiket ustune binmesin.
   */
  _drawLabels(ctx, list, hedef, timeMs) {
    const z = this.cssScale;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    this._drawPlotLabels(ctx);

    const hedefOge = hedef?.e ? list.find((it) => it.e === hedef.e) : null;
    const yer = this._hedefYeri(hedef, hedefOge);
    let ad = hedef?.ad, renk = hedef?.soluk ? '#b8aca0' : '#f0e6d2';   // kendi yazisi varsa dongude o gecer
    let ben = null;                  // hedef varken yerel oyuncunun adi: yazilacagina sonda karar verilir

    for (const it of list) {
      const e = it.e;
      if (e.t === NESNE || e.t === CANLI || e.t === ATES || e.t === PARSEL || it.hayalet) continue;
      const sx = it.sx * z, sy = it.sy * z;

      // Mob can cubugu (yaralandiysa). Karanliktaki canavarin yerini ele vermez: isikla birlikte belirir
      const cubuk = e.t === ENTITY.MOB && e.s !== 'dead' && e.hp < e.mhp ? Math.min(1, CUBUK_PARLAK * this._secilme(it.wx, it.wy)) : 0;
      if (cubuk > CUBUK_GIZLI) {
        const w = 26, h = 4;
        ctx.globalAlpha = cubuk;
        const bx = sx - w / 2, by = sy - this._spriteHeightOf(e) * z - 8;
        ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
        ctx.fillStyle = '#3a1414'; ctx.fillRect(bx, by, w, h);
        ctx.fillStyle = '#c94040'; ctx.fillRect(bx, by, w * (e.hp / e.mhp), h);
        ctx.globalAlpha = 1;
      }

      // Isim
      let label = null, color = '#f0e6d2';
      if (e.t === ENTITY.PLAYER) { label = e.n; color = it.isSelf ? '#e2ba4c' : '#cfe6ff'; }
      else if (e.t === ENTITY.NPC) { label = e.n; color = '#a8e6a0'; }
      else if (e.t === ENTITY.RENTAL) {
        // Kiralik bina: bos ise dikkat cekmeli, kiraliysa kimin oldugu yazsin
        if (e.s === 'free') { label = 'KİRALIK'; color = '#e2ba4c'; }
        else { label = e.n || 'Kiralı'; color = '#9dc0ff'; }
      }
      else if (e.t === ENTITY.STALL) {
        // Pazar standi: bos mu, satici basinda mi, mal sahipsiz mi?
        if (e.s === 'free') { label = 'KİRALIK'; color = '#e2ba4c'; }
        else if (e.s === 'open') { label = e.n || 'Satıcı'; color = '#8ce89a'; }
        else { label = `${e.n || 'Sahipsiz'} · sahipsiz`; color = '#e89a8c'; }
      }
      if (!label) continue;
      const y = sy - this._cizimTepesi(e) * z - ETIKET_PAY;
      if (it === hedefOge) { ad = label; renk = color; }
      else if (it.isSelf && yer) ben = { label, color, sx, y };
      else this._etiketYaz(ctx, label, color, sx, y);
    }

    if (!yer) { this._rozetKimlik = null; return; }
    if (hedef.kimlik !== this._rozetKimlik) { this._rozetKimlik = hedef.kimlik; this._rozetT0 = timeMs; }
    /* Alcak bir hedefin (tarla, yikik tabela, yerdeki esya) onunde durunca yerel oyuncunun adi
     * hedefin adina ya da rozete biner: o zaman yazilmaz. Baskalarinin adi hep yazilir. */
    if (ben) {
      const kutu = this._yaziKutusu(ctx, ben.label, ben.sx, ben.y), yari = ROZET_HUCRE * z / 2, alt = yer.y - ROZET_PAY;
      const rozet = { sol: yer.x - yari, sag: yer.x + yari, ust: alt - ROZET_HUCRE * z, alt };
      if (![this._yaziKutusu(ctx, ad, yer.x, yer.y), rozet].some((k) => kesisir(k, kutu))) this._etiketYaz(ctx, ben.label, ben.color, ben.sx, ben.y);
    }
    this._etiketYaz(ctx, ad, renk, yer.x, yer.y);
    // Rozet yuvarlanmis CIHAZ pikseline oturur: dpr 1.25 ve 1.5'te de bulanmaz
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawRozet(ctx, rozetKaresi(timeMs - this._rozetT0), hedef.soluk,
      Math.round(yer.x * this.dpr), Math.round((yer.y - ROZET_PAY) * this.dpr), this.pixelScale);
  }

  /**
   * Hedefin yazisinin yeri (css px, taban cizgisinin ortasi); hedef yoksa ya da gorus
   * disindaysa null. Rozet ekranin ustunden tasacaksa ya da HUD'un altinda kalacaksa yazi ve
   * rozet birlikte asagi kayar.
   */
  _hedefYeri(hedef, oge) {
    const z = this.cssScale;
    let x, ust;
    if (hedef?.kapi) { x = hedef.kapi.cx - this.cam.x; ust = hedef.kapi.cy - this.cam.y - KAPI_TEPE; }
    else if (oge) { x = oge.sx; ust = oge.sy - this._cizimTepesi(oge.e); }
    else return null;
    const enAz = this.ustPay + ROZET_KENAR + ROZET_HUCRE * z + ROZET_PAY;
    return { x: x * z, y: Math.max(enAz, ust * z - ETIKET_PAY) };
  }

  /** _etiketYaz'in ayni (x, y)'ye yazdigi yazinin kutusu (css px). */
  _yaziKutusu(ctx, yazi, x, y) {
    ctx.font = ETIKET_YAZI;          // olcum o anki yazi tipiyle yapilir
    const yari = ctx.measureText(yazi).width / 2;
    return { sol: x - yari, sag: x + yari, ust: y - ETIKET_BOY, alt: y };
  }

  /**
   * Dunya ustundeki tek satir yazi (css px); x orta, y taban cizgisi. ctx'in olcegi dpr'dir.
   * Yazi bir kez kendi tuvaline yazilir, sonra tam cihaz pikseline kopyalanir.
   */
  _etiketYaz(ctx, yazi, renk, x, y) {
    const d = this.dpr, pay = 3 * d;                          // taban cizgisinin altinda kontura yer
    const cv = etiketler.al(`${d}|${renk}|${yazi}`, () => {
      const t = document.createElement('canvas'), g = t.getContext('2d');
      g.font = ETIKET_YAZI;
      t.width = 2 * Math.ceil((g.measureText(yazi).width / 2 + 4) * d);      // cift: orta tam piksel
      t.height = Math.ceil((ETIKET_BOY + 9) * d);
      g.setTransform(d, 0, 0, d, t.width / 2, t.height - Math.round(pay));   // olcu degisince ayarlar sifirlanir
      g.font = ETIKET_YAZI;
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(yazi, 0, 0);
      g.fillStyle = renk;
      g.fillText(yazi, 0, 0);
      return t;
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cv, Math.round(x * d) - cv.width / 2, Math.round(y * d) - cv.height + Math.round(pay));
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
}
