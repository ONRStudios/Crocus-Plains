/**
 * tools/bolge/bitki.js
 * ---------------------------------------------------------------------------
 * BUYUK BOLGENIN BITKI ORTUSU: agac, cali, kaya, cicek tarlalari, ot, kiyi susleri.
 * Her sey gurultu ve zar'dan cikar (rastgelelik yok); adli cicek tarlalari tarif.js'te.
 *
 *   orman    sik ve seyrek yerleri olan agaclar, altinda mantar, kutuk, cali
 *   cayir    kucuk koruluklar, tek turun agir bastigi cicek tarlalari, uzun ot, seyrek karisik cicek
 *   bozkir   akasya, kuru agac, calilar, kuru ot
 *   kayalik  buyuk kayanin cevresinde kucukleri, cakil, tek tuk kuru agac
 *   kiyi     kumda deniz kabugu, cakil ve suruklenmis dal; suyun kenarinda saz, sigda nilufer
 *
 * KATI nesne (govde, kaya, cali) `yolYakin`daki kareye ve 33 yerin cevresine konmaz, birbirine
 * de degmez: araya her zaman yurunur. AGACIN tepesi yolu, evi, geciti ve parseli ortmez.
 * ---------------------------------------------------------------------------
 */
import { hash, gurultu } from '../dunya/firca.js';
import { DOGA } from './arazi.js';
import { gur } from './sinir.js';

const K = 16;

/**
 * Bagimsiz zarlar [0, 1): ayni (x, y, tohum) icin k = 0, 1, 2... birbirine benzemez. firca.js hash'inde
 * komsu tohumlar neredeyse sabit farklidir; yer ve tur secimi onunla yapilirsa susler caprazlara dizilir.
 */
export const zar = (x, y, tohum, k = 0) => hash(Math.floor(hash(x, y, tohum) * 4294967296) | 0, k * 31 + 7, k + 1);

const sec = (liste, r) => liste[Math.min(liste.length - 1, Math.floor(r * liste.length))];
const sikistir = (v) => Math.max(0, Math.min(1, v));

/** Kare turu: 0-3 doga (dort kosesi ayni), sonra gecis, kum ve su. */
const GECIS = 4, KUM = 5, KUM_KENARI = 6, SU_KENARI = 7, SIG = 8, DERIN = 9, YOL = 10;

/* Tur listeleri: tekrar eden ad daha sik cikar. */
const IGNE_ORMANI = ['cam', 'cam_buyuk', 'cam_buyuk', 'cam', 'yaban_mese', 'cam_buyuk'];
const YAPRAK_ORMANI = ['yaban_mese', 'yaban_mese2', 'hus', 'yaban_mese', 'cam_buyuk', 'hus2', 'yaban_mese2'];
const KORULUK = [['agac_mese', 'yaban_mese', 'agac_mese2', 'yaban_mese2'], ['hus', 'hus2', 'hus', 'agac_mese'], ['agac_pembe', 'agac_pembe', 'agac_mese2', 'hus'], ['yaban_mese2', 'cam', 'hus2', 'yaban_mese']];
const CICEK_KOMSU = { gelincik: 'papatya', lavanta: 'cigdem', papatya: 'kantaron', safran: 'karahindiba', kantaron: 'cigdem', cigdem: 'papatya' };
const TARLA_SIRASI = ['gelincik', 'lavanta', 'papatya', 'safran', 'kantaron', 'cigdem'];
/** Tek cicekli kucuk turler: ayni sikligi gostermek icin oyege 2-3 tane konur. */
const KUCUK = new Set(['papatya', 'cigdem', 'safran', 'karahindiba', 'karahindiba_s']);
const YER_BOSLUK = 7.9;                      // 33 yerin cevresi: 7 karo + govde payi

/**
 * @param arazi araziKur ciktisi
 * @param tarif TARIF
 * @param {Uint8Array} kilit kare basina: 0 bos, 1 bir sey konmaz, 2 agac tepesi de ortmez (ev, gecit, sur...)
 * @returns {{ ad: string, x: number, y: number, flipX?: boolean }[]} ayak noktasi, karo
 */
export function bitkiNesneleri(arazi, tarif, kilit) {
  const { W, H, kose, doga, yolYakin, yolUzak, suUzak } = arazi, M = W + 1, { parca: P } = tarif;
  const liste = [], dolu = Uint8Array.from(kilit, (v) => (v ? 1 : 0)), aralik = new Uint8Array(W * H);

  /* --- kareler --- */
  const zemin = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = kose[y][x] + kose[y][x + 1] + kose[y + 1][x] + kose[y + 1][x + 1], i = y * M + x;
    const su = [...h].filter((c) => c === 'w' || c === 'd').length;
    zemin[y * W + x] = /[pt]/.test(h) ? YOL : h === 'wwww' ? SIG : su === 4 ? DERIN : su ? SU_KENARI : h === 'ssss' ? KUM : h.includes('s') ? KUM_KENARI
      : doga[i] === doga[i + 1] && doga[i] === doga[i + M] && doga[i] === doga[i + M + 1] ? doga[i] : GECIS;
  }
  const ic = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
  const enAz = (alan, x, y) => { const i = y * M + x; return Math.min(alan[i], alan[i + 1], alan[i + M], alan[i + M + 1]); };
  const bos = (x, y) => ic(x, y) && !dolu[y * W + x] && zemin[y * W + x] <= GECIS;
  const yereYakin = (x, y) => tarif.yerler.some((q) => Math.hypot(q.x - x, q.y - y) < YER_BOSLUK);
  const parselde = (x, y, pay) => tarif.parseller.some(([a, b]) => x >= a - pay && x < a + tarif.parselBoy + pay && y >= b - pay && y < b + tarif.parselBoy + pay);

  const katiOlur = (x, y) => bos(x, y) && !aralik[y * W + x] && !yolYakin[y * W + x] && !parselde(x, y, 1) && !yereYakin(x, y);
  /** Genis tabanli (devrik kutuk, buyuk kaya): iki yani da uygun olmali. */
  const genisOlur = (x, y) => [-1, 0, 1].every((a) => bos(x + a, y) && !yolYakin[y * W + x + a]) && katiOlur(x, y);
  const agacOlur = (x, y) => {
    if (!genisOlur(x, y) || y < 4) return false;
    for (let b = 1; b <= 3; b++) {
      if (enAz(yolUzak, x, y - b) < 1.4 || parselde(x, y - b, 1)) return false;
      for (let a = -1; a <= 1; a++) if (kilit[(y - b) * W + x + a] === 2) return false;
    }
    return true;
  };

  /* --- koyma: piksele oturur --- */
  const piksel = (v) => Math.round(v * K) / K;
  const koy = (ad, x, y, flipX = false) => liste.push({ ad, x: piksel(x), y: piksel(y), ...(flipX ? { flipX } : {}) });
  /** Kati nesne: tabani (x, y) karesinde kalir; cevresindeki `ara` karoya baska kati konmaz. */
  const katiKoy = (ad, x, y, r, ara = 1) => {
    koy(ad, x + 0.5 + (r - 0.5) * 0.5, y + 0.72 + zar(x, y, 7) * 0.25);
    dolu[y * W + x] = 1;
    for (let b = -ara; b <= ara; b++) for (let a = -ara; a <= ara; a++) if (ic(x + a, y + b)) aralik[(y + b) * W + x + a] = 1;
  };
  /** Boy x boy karoluk her gozde bir nokta: f(x, y, z); x, y karo kesirli, z(k) o gozun bagimsiz zarlari. */
  const izgara = (boy, tohum, f) => {
    for (let gy = 0; gy < H / boy; gy++) for (let gx = 0; gx < W / boy; gx++) {
      const z = (k) => zar(gx, gy, tohum, k);
      const x = (gx + 0.05 + z(0) * 0.9) * boy, y = (gy + 0.05 + z(1) * 0.9) * boy;
      if (x < W && y < H) f(x, y, (k) => z(k + 2));
    }
  };
  /** Lekeler donuk kafestedir: kenarlari satira, sutuna uymaz. */
  const leke = (x, y, boy, tohum) => { const u = x * 0.8 + y * 0.6, v = y * 0.8 - x * 0.6; return gur(u, v, boy, tohum) * 0.72 + gur(v, u, boy / 2.7, tohum + 1) * 0.28; };
  /** Yer ortusunun ayagi: noktanin karesinden tasmaz (parsele, yola, suya sarkmaz). */
  const ayak = (y) => Math.floor(y) + 0.35 + (y % 1) * 0.6;
  const turu = (x, y) => zemin[Math.floor(y) * W + Math.floor(x)];

  agaclar(); kayaVeCali(); kiyi(); parcaCevresi(); tarlalar(); ortu(); yolCakili();
  return liste;

  /* ================================================================ agac */
  function agaclar() {
    izgara(4, 100, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy);
      if (turu(x, y) !== DOGA.orman || z(0) > 0.5 + sikistir((leke(x, y, 19, 51) - 0.34) * 2.6) * 0.45 || !agacOlur(x, y)) return;
      katiKoy(sec(leke(x, y, 34, 53) > 0.5 ? IGNE_ORMANI : YAPRAK_ORMANI, z(1)), x, y, z(2));
    });
    // Ormanin sik yerleri: araliklara ikinci el
    izgara(3, 150, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), q = leke(x, y, 19, 51);
      if (turu(x, y) !== DOGA.orman || q < 0.52 || z(0) > (q - 0.5) * 3.4 || !agacOlur(x, y)) return;
      katiKoy(sec(leke(x, y, 34, 53) > 0.5 ? IGNE_ORMANI : YAPRAK_ORMANI, z(1)), x, y, z(2));
    });
    // Cayirda agac koruluklarda toplanir, arada tek tuk
    izgara(5, 200, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), q = leke(x, y, 24, 55), koru = q > 0.63;
      if (turu(x, y) !== DOGA.cayir || z(0) > (koru ? 0.62 : 0.045) || !agacOlur(x, y)) return;
      katiKoy(sec(KORULUK[Math.floor(gur(x, y, 46, 57) * 11) % KORULUK.length], z(1)), x, y, z(2));
    });
    izgara(7, 250, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy);
      if (turu(x, y) !== DOGA.bozkir || z(0) > (leke(x, y, 26, 58) > 0.52 ? 0.55 : 0.2) || !agacOlur(x, y)) return;
      katiKoy(sec(['akasya', 'akasya2', 'akasya', 'kuru_agac', 'akasya2', 'kuru_agac2'], z(1)), x, y, z(2), 2);
    });
    izgara(9, 270, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy);
      if (turu(x, y) !== DOGA.kayalik || z(0) > 0.2 || !agacOlur(x, y)) return;
      katiKoy(z(1) < 0.5 ? 'kuru_agac' : 'kuru_agac2', x, y, z(2), 2);
    });
    // Su boyunda sogut ve hus
    izgara(6, 300, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), e = enAz(suUzak, x, y), t = turu(x, y);
      if (e < 2 || e > 13 || (t !== DOGA.cayir && t !== DOGA.orman) || z(0) > (leke(x, y, 16, 59) > 0.5 ? 0.5 : 0.12) || !agacOlur(x, y)) return;
      katiKoy(z(1) < 0.62 ? 'sogut' : sec(['hus', 'hus2'], z(2)), x, y, z(3), 2);
    });
  }

  /* ================================================================ kaya, cali, kutuk */
  function kayaVeCali() {
    // Kayalik: buyuk kaya, dibinde kucukleri ve cakil; dizilmez, obeklenir
    izgara(8, 400, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy);
      if (turu(x, y) !== DOGA.kayalik || z(0) > (leke(x, y, 21, 60) > 0.5 ? 0.92 : 0.4) || !genisOlur(x, y)) return;
      katiKoy('kaya_b', x, y, z(1), 0);
      const n = 2 + Math.floor(z(2) * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n + z(3) + z(4 + i) * 0.12) * 6.283, r = 1.7 + z(10 + i) * 1.8, cx = Math.floor(fx + Math.cos(a) * r), cy = Math.floor(fy + Math.sin(a) * r * 0.8);
        if (turu(cx, cy) === DOGA.kayalik && katiOlur(cx, cy)) katiKoy(sec(['kaya_o', 'kaya_k', 'kaya_o', 'cali_bos'], z(16 + i)), cx, cy, z(22 + i), 0);
        const px = fx + Math.cos(a + 0.6) * (r - 0.5), py = fy + Math.sin(a + 0.6) * (r - 0.3);
        if (bos(Math.floor(px), Math.floor(py))) koy(sec(['cakil1', 'cakil2', 'cakil3'], z(28 + i)), px, ayak(py));
      }
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (ic(x + a, y + b)) aralik[(y + b) * W + x + a] = 1;
    });
    izgara(6, 450, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), t = turu(x, y);
      if (t > GECIS || z(0) > [0.24, 0.5, 0.36, 0.3, 0.3][t] || !katiOlur(x, y)) return;
      const ad = sec([
        ['cali', 'cali_bos', 'kaya_k', 'cali', 'kaya_o', 'cali_bos'], ['cali', 'cali_bos', 'kutuk', 'devrik', 'cali', 'kaya_k', 'cali'],
        ['bozkir_calisi', 'bozkir_calisi', 'kaya_k', 'bozkir_calisi', 'kaya_o'], ['kaya_k', 'kaya_o', 'kaya_k', 'cali_bos'], ['cali', 'cali_bos', 'cali'],
      ][t], z(1));
      if (ad === 'devrik' && !genisOlur(x, y)) return;
      katiKoy(ad, x, y, z(2));
    });
  }

  /* ================================================================ kiyi */
  function kiyi() {
    // Genis kumda suruklenmis dal; en cok suyun yakininda
    izgara(6, 600, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), e = enAz(suUzak, x, y);
      if (![-1, 0, 1].every((a) => ic(x + a, y) && zemin[y * W + x + a] === KUM && !dolu[y * W + x + a]) || e > 5 || z(0) > 0.6) return;
      koy('suruklenmis_dal', x + 0.5, y + 0.8, z(1) < 0.5);
      for (let a = -1; a <= 1; a++) dolu[y * W + x + a] = 1;
    });
    izgara(2, 620, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy);
      if (!ic(x, y) || dolu[y * W + x]) return;
      const t = zemin[y * W + x], e = enAz(suUzak, x, y);
      if (t === KUM) {
        // Kabuklar dalganin biraktigi seritte sik, geride seyrek
        if (z(0) < (e < 2.2 ? 0.3 : 0.12)) koy(sec(['kabuk', 'kabuk2', 'cakil1', 'kabuk', 'cakil3', 'kabuk2', 'cakil2'], z(1)), fx, y + 0.8, z(2) < 0.5);
        else if (e > 3 && z(0) > 0.965) koy('uzun_ot2', fx, y + 0.8);
      } else if (t === KUM_KENARI && z(0) < 0.3) koy(z(1) < 0.4 ? 'uzun_ot' : z(1) < 0.75 ? 'uzun_ot2' : 'ot', fx, y + 0.85);
      else if (t === SIG && !yolYakin[y * W + x] && leke(x, y, 15, 72) > 0.56 && z(0) < 0.5) koy('nilufer', fx, y + 0.8, z(1) < 0.5);
    });
    // Saz obek obek: suya degen karede ve dar kiyinin kumunda
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const t = zemin[y * W + x];
      if (dolu[y * W + x] || (t !== SU_KENARI && t !== KUM_KENARI) || yolYakin[y * W + x]) continue;
      const e = enAz(suUzak, x, y);
      if (e > 1.6 || (t === KUM_KENARI && e < -2)) continue;                    // adacigin icinde uzaklik eksidir: cim kenarina saz bitmez
      const q = leke(x, y, 9, 74);
      if (q < 0.53 || zar(x, y, 640) > 0.35 + (q - 0.53) * 4) continue;
      const n = 1 + Math.floor(zar(x, y, 640, 1) * 2.6);
      for (let i = 0; i < n; i++) koy('saz', x + (i + 0.2 + zar(x, y, 640, 2 + i) * 0.6) / n, y + 0.62 + zar(x, y, 640, 6 + i) * 0.36);
      dolu[y * W + x] = 1;
    }
  }

  /* ================================================================ kasaba parcasinin cevresi */
  /**
   * Parcanin otlari kendi kuraliyla (tools/dunya/meadowbrookTarif.js: orman kusagi ve cayir lekeleri, ayni
   * hash) disari surer ve duzensiz bir genislikte soner: parcanin dikdortgeni belli olmaz.
   */
  function parcaCevresi() {
    for (let y = P.y - 26; y < P.y + P.h + 26; y++) for (let x = P.x - 26; x < P.x + P.w + 26; x++) {
      const agirlik = parcaPayi(x, y);
      if (!agirlik || !bos(x, y)) continue;
      const tx = x - P.x, ty = y - P.y, yer = (ad) => { koy(ad, x + 0.5 + (zar(x, y, 660, 1) - 0.5) * 0.7, y + 0.56 + zar(x, y, 660, 2) * 0.4); dolu[y * W + x] = 1; };
      if (ty <= 6 && tx > -10 * gur(x, y, 5, 76) && tx < 51 + 10 * gur(x, y, 5, 77)) {
        const r = (hash(tx, ty, 61) - 0.1) / Math.max(agirlik, 0.01);
        if (r >= 0 && r < 0.32) yer(r < 0.1 ? 'uzun_ot' : r < 0.2 ? 'uzun_ot2' : r < 0.22 ? 'mantar' : 'ot');
        continue;
      }
      const r = hash(tx, ty, 91) / Math.max(agirlik, 0.01);
      if (gurultu(tx, ty, 64, 6, 95) > 0.6 && r < 0.55) yer(sec(['papatya', 'cigdem', 'safran', 'karahindiba', 'karahindiba_s'], hash(tx, ty, 97)));
      else if (r < 0.16) yer(r < 0.08 ? 'ot' : r < 0.12 ? 'uzun_ot' : 'uzun_ot2');
    }
  }
  /** 1 parcanin dibinde, 0 uzakta; genisligi yerine gore 8-24 karo. */
  function parcaPayi(x, y) {
    const d = Math.hypot(Math.max(P.x - x, 0, x + 1 - P.x - P.w), Math.max(P.y - y, 0, y + 1 - P.y - P.h));
    return sikistir(1.25 * (1 - d / (8 + gur(x, y, 8, 78) * 16)));
  }

  /* ================================================================ cicek tarlalari */
  /** O yerin tarlasi: { ad, guc 0-1, adli } ya da null. Once tarifteki adli tarlalar (orman acikliginda da biter), sonra gurultu tepeleri. */
  function tarla(x, y) {
    const kenar = (leke(x, y, 7, 80) - 0.5) * 0.9;
    for (const [a, b, r, ad] of tarif.cicekTarlalari) {
      const d = Math.hypot(x - a, (y - b) * 1.25) / r + kenar;
      if (d < 1) return { ad, guc: sikistir((1 - d) * 2.4), adli: true };
    }
    const q = leke(x, y, 17, 82);
    return q < 0.6 ? null : { ad: TARLA_SIRASI[Math.floor(gur(x * 0.8 + y * 0.6, y * 0.8 - x * 0.6, 88, 84) * 13) % 6], guc: sikistir((q - 0.6) * 9) };
  }
  function tarlalar() {
    izgara(2, 700, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), t = turu(x, y);
      if ((t !== DOGA.cayir && t !== GECIS && t !== DOGA.orman) || !bos(x, y) || enAz(yolUzak, x, y) < 0.3 || parselde(x, y, 1)) return;
      const f = tarla(fx, fy);
      if (!f || (t === DOGA.orman && !f.adli) || z(0) > 0.12 + f.guc * 0.62 * (1 - parcaPayi(x, y) * 0.7)) return;
      const ad = f.ad === 'karisik' ? sec(TARLA_SIRASI, z(1)) : z(1) < 0.84 ? f.ad : CICEK_KOMSU[f.ad];
      koy(ad, fx, ayak(fy));
      if (KUCUK.has(ad)) for (let i = 0; i < (z(2) < 0.18 ? 2 : z(2) < 0.75 ? 1 : 0); i++) {
        const a = z(3 + i) * 6.283, sx = fx + Math.cos(a) * 0.8, sy = fy + Math.sin(a) * 0.7;
        if (bos(Math.floor(sx), Math.floor(sy))) koy(ad, sx, ayak(sy));
      }
      dolu[y * W + x] = 1;
    });
    // Aycicegi: yalniz tarifteki kucuk obekler (uzun boylu, gece pahali)
    for (const [no, [a, b, n]] of tarif.aycicegiObekleri.entries()) for (let i = 0; i < n; i++) {
      const aci = i * 2.4 + no, r = Math.sqrt(i) * 1.15 + zar(i, no, 740, 1) * 0.5, x = a + Math.cos(aci) * r * 1.2, y = b + Math.sin(aci) * r;
      if (bos(Math.floor(x), Math.floor(y))) { koy('aycicegi', x, ayak(y)); dolu[Math.floor(y) * W + Math.floor(x)] = 1; }
    }
  }

  /* ================================================================ yer ortusu */
  function ortu() {
    izgara(2, 750, (fx, fy, z) => {
      const x = Math.floor(fx), y = Math.floor(fy), t = turu(x, y), r = z(0), Y = ayak(fy);
      if (!bos(x, y) || enAz(yolUzak, x, y) < 0.2 || r < parcaPayi(x, y) * 0.9) return;
      const ot = leke(x, y, 14, 86), uzun = z(1) < 0.55 ? 'uzun_ot' : 'uzun_ot2', s = z(2);
      if (t === DOGA.cayir) {
        if (ot > 0.6) { if (z(3) < 0.2 + (ot - 0.6) * 3.4 && z(3) < 0.5) koy(uzun, fx, Y); }
        else if (z(3) < 0.22) koy(sec(['ot', 'papatya', 'ot', 'karahindiba', 'cigdem', 'ot', 'uzun_ot2', 'kantaron', 'karahindiba_s', 'safran'], s), fx, Y);
      } else if (t === DOGA.orman) {
        if (ot > 0.6) { if (z(3) < 0.5) koy(sec([uzun, uzun, 'cigdem', uzun, 'papatya'], s), fx, Y); }
        else if (z(3) < 0.27) koy(sec(['ot', 'mantar', 'ot', 'uzun_ot', 'ot', 'uzun_ot2', 'mantar', 'papatya', 'ot'], s), fx, Y);
      } else if (t === DOGA.bozkir) {
        if (ot > 0.46) { if (z(3) < 0.14 + (ot - 0.46) * 2.4 && z(3) < 0.62) koy(z(1) < 0.55 ? 'kuru_ot' : 'kuru_ot2', fx, Y); }
        else if (leke(x, y, 11, 88) > 0.6) { if (z(3) < 0.4) koy(sec(['gelincik', 'safran', 'gelincik', 'karahindiba_s'], s), fx, Y); }
        else if (z(3) < 0.16) koy(sec(['kuru_ot', 'cakil2', 'safran', 'kuru_ot2', 'cakil1', 'karahindiba_s', 'kuru_ot'], s), fx, Y);
      } else if (t === DOGA.kayalik) {
        if (ot > 0.62) { if (z(3) < 0.4) koy(sec(['lavanta', 'ot', 'lavanta', 'cakil1'], s), fx, Y); }
        else if (z(3) < 0.28) koy(sec(['cakil1', 'cakil2', 'ot', 'cakil3', 'cakil1', 'ot', 'cakil2'], s), fx, Y);
      } else if (z(3) < 0.3) koy(sec(['ot', uzun, 'ot'], s), fx, Y);             // iki alanin arasi
    });
  }

  /** Toprak yolda seyrek cakil (kasabanin ici gibi). */
  function yolCakili() {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if ([kose[y][x], kose[y][x + 1], kose[y + 1][x], kose[y + 1][x + 1]].some((c) => c !== 'p') || kilit[y * W + x] === 2) continue;
      if (x >= P.x && x < P.x + P.w && y >= P.y && y < P.y + P.h) continue;
      if (zar(x, y, 780) < 0.045) koy(sec(['cakil1', 'cakil2', 'cakil3'], zar(x, y, 780, 1)), x + 0.3 + zar(x, y, 780, 2) * 0.4, y + 0.6 + zar(x, y, 780, 3) * 0.3);
    }
  }
}
