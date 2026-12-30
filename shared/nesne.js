/**
 * shared/nesne.js
 * ---------------------------------------------------------------------------
 * HARITA SUSLERI - Tiled'daki 'nesneler' katmaninin karo-nesnelerini cizime
 * ve isiga hazir kayitlara cevirir (bina, agac, cicek, fener...).
 *
 * NEDEN PAYLASIMLI: sunucu fener gibi isikli nesnelerin yerini bilmeli
 * (karanlik cezasi), istemci ayni nesneleri cizip siralamali. Ayak noktasi,
 * isik noktasi ve ruzgar karesi iki tarafta ayni hesaplanmazsa ekranda
 * isik duran yerde fener gorunmez. Burasi saf fonksiyonlar: DOM ve dosya yok,
 * tarayicida da sunucuda da ayni dosya yuklenir.
 *
 * KOORDINATLAR: Tiled'da karo-nesnenin orijini SOL-ALT kosedir (o.x, o.y).
 * Oyun mantigi "ayak noktasi" (alt-orta) ile calisir: x = o.x + w/2, y = o.y.
 * Siralama (y-sort) ve soluklasma bu noktaya gore yapilir.
 * ---------------------------------------------------------------------------
 */

/** Renderer'daki sahte entity turu (nesneler oyuncu/mob ile birlikte siralanir). */
export const NESNE = 'nesne';

// deterministik kucuk tamsayi hash -> [0,1) (tools/dunya/firca.js'tekinin kopyasi;
// shared/ tools/'dan almaz, tarayici yukleyemez)
export const hash = (x, y = 0) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
};

/** "dx,dy,w,h" (ayak noktasina gore piksel) -> {dx,dy,w,h}; bozuksa null. */
export function parseTaban(s) {
  if (typeof s !== 'string') return null;
  const p = s.split(',').map((v) => Number(v.trim()));
  if (p.length !== 4 || p.some((v) => !Number.isFinite(v))) return null;
  return { dx: p[0], dy: p[1], w: p[2], h: p[3] };
}

/** Ruzgar dalgasi (taslak index.html ile birebir): x'e gore faz kayar, zamanla nefes alir. */
export const ruzgar = (t, x, faz) =>
  Math.sin(t * 1.8 - x * 0.035 + faz * 0.25) * (0.75 + 0.25 * Math.sin(t * 0.31));

/** Dalga esigi asarsa sag (2) ya da sol (1) egik kare, yoksa duz (0). */
export const salla = (w, esik) => (w > esik ? 2 : w < -esik ? 1 : 0);

/** Nesnenin ruzgar fazi: kimlikten belirli (iki taraf ayni gorur). */
export const fazOf = (id) => hash(Number(id) || 0) * 2 * Math.PI;

/**
 * 'nesneler' katmanindaki karo-nesnelerini cizime hazir kayitlara cevirir.
 * Karosu ya da resmi olmayan nesne uyari verip atlanir (harita yine acilir).
 * Karonun olcusu kullanilir; Tiled'daki olcekleme yok sayilir.
 */
export function nesneleriCoz(map) {
  const out = [];
  for (const o of map.objectLayers?.nesneler || []) {
    const tile = o.tile;
    if (!tile || !tile.image || !tile.rect) {
      console.warn(`[nesne] ${o.id} numarali nesnenin karosu/resmi yok - atlandi`);
      continue;
    }
    const w = tile.rect.w, h = tile.rect.h;
    const p = o.props || {};
    out.push({
      id: o.id,
      ad: tile.name || o.kind || '',
      dosya: tile.image.replace(/^\/?assets\/sprites\//, ''),
      x: o.x + w / 2,
      y: o.y,
      w, h,
      rx: tile.rect.x,
      kare: Number(p.kare) || 1,
      kareMs: Number(p.kareMs) || 200,
      sallan: p.sallan || '',
      faz: fazOf(o.id),
      derinlik: Number(p.derinlik) || 0,
      soluk: p.soluk === true,
      yer: p.yer === true,
      isik: p.isik || '',
      isikY: Number(p.isikY) || 0,
      tabanPx: parseTaban(p.taban),
      flipX: !!o.flipX,
      props: p,
    });
  }
  return out;
}

/** O anki kare: ruzgarla sallanan (agac/ot), zamanla donen ya da sabit (0). */
export function nesneKaresi(n, tSec) {
  const kare = n.kare || 1;
  let k = 0;
  if (n.sallan === 'agac') k = salla(ruzgar(tSec * 0.7, n.x, n.faz), 0.6);
  else if (n.sallan === 'ot') k = salla(ruzgar(tSec, n.x, n.faz), 0.45);
  else if (kare > 1) k = Math.floor((tSec * 1000) / (n.kareMs || 200)) % kare;
  k = k < kare ? k : 0;
  // Aynali cizilen (flipX) sallanan nesnede egim yonu de aynalanir: ruzgarla ayni yone yatsin.
  // Yalniz 3+ kareli sette: 1/2 karesi egim degil, zamanla donen kare olabilir.
  if (n.flipX && n.sallan && kare >= 3 && (k === 1 || k === 2)) k = 3 - k;
  return k;
}

/** Y-siralama anahtari: kucuk olan once (arkada) cizilir. */
export const siraAnahtari = (n) => n.y - (n.derinlik || 0);

/** Resmin dunyadaki kutusu (ayak alt-orta). */
export const cizimKutusu = (n) => ({ x: n.x - n.w / 2, y: n.y - n.h, w: n.w, h: n.h });

const kesisir = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Kutu kameraya (pad kadar genisletilmis) degiyor mu? Ayagi disarida uzun agaclar da gorunur. */
export const kutuGorunur = (kutu, cam, pad = 0) =>
  kesisir(kutu, { x: cam.x - pad, y: cam.y - pad, w: cam.w + 2 * pad, h: cam.h + 2 * pad });

/** Oyuncu nesnenin arkasinda ve resmi ustune biniyor mu? Oyuncu o zaman nesnenin ustunden yari saydam gorunur (renderer: hayalet). */
export const solukMu = (n, oyuncuKutu, oyuncuAyakY) =>
  !!n.soluk && kesisir(cizimKutusu(n), oyuncuKutu) && oyuncuAyakY < siraAnahtari(n);

/**
 * Nesnenin tabaninin kapladigi karo hucreleri: merkezi tabanPx dikdortgeni
 * icinde kalanlar; hic yoksa dikdortgenin merkez hucresi; tabanPx yoksa [].
 * Aynali (flipX) nesnede resim ayagin etrafinda aynalanir; taban da onunla:
 * dx yerine -(dx + w). Boylece carpisma, emniyet testi ve onizleme ayni kareyi kullanir.
 */
export function tabanHucreleri(n, karo = 16) {
  const t = n.tabanPx;
  if (!t) return [];
  const dx = n.flipX ? -(t.dx + t.w) : t.dx;
  const x0 = n.x + dx, y0 = n.y + t.dy, x1 = x0 + t.w, y1 = y0 + t.h;
  const out = [];
  for (let ty = Math.floor(y0 / karo); ty <= Math.floor(y1 / karo); ty++) {
    for (let tx = Math.floor(x0 / karo); tx <= Math.floor(x1 / karo); tx++) {
      const cx = tx * karo + karo / 2, cy = ty * karo + karo / 2;
      if (cx >= x0 && cx < x1 && cy >= y0 && cy < y1) out.push([tx, ty]);
    }
  }
  if (!out.length) out.push([Math.floor((x0 + x1) / 2 / karo), Math.floor((y0 + y1) / 2 / karo)]);
  return out;
}

/**
 * YUZ ORNEGININ AYAKTAN KAYMASI (px, en az 1): nesnenin yuzu gece, ayaginin bu kadar
 * altindaki zemin satirinin isigini alir (renderer._drawLitFaces).
 *
 * Bir piksel asagisi cogu nesnede kendi golgesinin disidir. Ama harita nesnesinin tabani
 * KARO olarak isik keser (cadir, kapi diregi: karonun tamami; kuyu: kismi karo, yalniz
 * seridi) ve ayak karonun ortasina duserse o satir nesnenin kendi golgesinde kalabilir:
 * atesin dibindeki cadir simsiyah olurdu.
 * O zaman karonun altindaki ilk satira inilir. Baskasinin karosunda durulur: onunde
 * gercekten bir engel vardir.
 * @param opakMi  (tx, ty, y) => karonun y satirindaki (px) zemin karonun kendi golgesinde
 *                mi (TiledMap.tileShadesRow)
 */
export function yuzOnu(n, opakMi, karo = 16) {
  const ayak = Math.floor(n.y), kendi = tabanHucreleri(n, karo);
  let satir = ayak + 1;
  for (let ty = Math.floor(satir / karo); kendi.some(([x, y]) => y === ty && opakMi(x, y, satir)); ty++) satir = (ty + 1) * karo;
  return satir - ayak;
}

/* --- KAYNAK AGACI (NODE entity) ------------------------------------------- */

/** Kaynak dugumunun karesi: bos hal ya da tek kareli veri 0; yoksa nesneyle ayni ruzgar. */
export function kaynakKaresi(def, state, e, tSec) {
  if (state === 'empty' || !(def?.kare > 1)) return 0;
  return nesneKaresi({
    kare: def.kare, sallan: def.sallan || '', kareMs: def.kareMs || 200,
    x: e.x, faz: fazOf(e.id), flipX: false,
  }, tSec);
}

/** Kaynak resminin tek kare kutusu + ayak payi (bos hal de ayni pay: kutuk ayni hizada). */
export function kaynakKutusu(def, state, resimW, resimH) {
  const serit = state !== 'empty' && def?.kare > 1;
  return { w: resimW / (serit ? def.kare : 1), h: resimH, pay: Number(def?.ayakPay) || 0 };
}

/* --- MEKANSAL IZGARA (sus kirpmasi) --------------------------------------- */

/** Nesneleri cizimKutusu'nun degdigi butun hucrelere koyar: Map<'cx,cy', nesne[]>. */
export function izgaraKur(nesneler, hucre = 256) {
  const g = new Map();
  for (const n of nesneler) {
    const k = cizimKutusu(n);
    const x0 = Math.floor(k.x / hucre), x1 = Math.floor((k.x + k.w) / hucre);
    const y0 = Math.floor(k.y / hucre), y1 = Math.floor((k.y + k.h) / hucre);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const a = `${cx},${cy}`;
        if (!g.has(a)) g.set(a, []);
        g.get(a).push(n);
      }
    }
  }
  return g;
}

/** Kameraya (+pad) degen hucrelerin tekillestirilmis, kutuGorunur'den gecen nesneleri. */
export function izgaradanGorunur(izgara, cam, pad = 0, hucre = 256) {
  const x0 = Math.floor((cam.x - pad) / hucre), x1 = Math.floor((cam.x + cam.w + pad) / hucre);
  const y0 = Math.floor((cam.y - pad) / hucre), y1 = Math.floor((cam.y + cam.h + pad) / hucre);
  const goruldu = new Set(), out = [];
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      for (const n of izgara.get(`${cx},${cy}`) || []) {
        if (goruldu.has(n)) continue;
        goruldu.add(n);
        if (kutuGorunur(cizimKutusu(n), cam, pad)) out.push(n);
      }
    }
  }
  return out;
}
