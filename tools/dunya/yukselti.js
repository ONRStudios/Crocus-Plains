/**
 * tools/dunya/yukselti.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin yukselti duvari: ucurumdan alcak, sicak tasli, 16 x 48 uzun
 * kose karolari (cim / kuru / kaya paleti). Karo bicimi ve dikis kurali
 * sinir.js'teki ile ayni (oradaki alan ve parca yardimcilari kullanilir);
 * duzen tools/dunya/bolgeDuzen.js'te.
 *
 * Dolu kose = YUKSEK taraf. Yuksek taraf kuzeydeyse guneye bakan tas yuz
 * yukari tasar; guneydeyse arka dudak; dogu/batida yan duvar seridi. Ust
 * duzlugun ici CIZILMEZ (saydam): alttaki zemin karosu gorunur.
 * ---------------------------------------------------------------------------
 */
import { Tuval, hash } from './firca.js';
import { TAS as TAS_GRI, YOSUN as YOSUN_YESIL } from './nesne.js';
import { alanKur, sinirSatirlari, yuzSutunlari, kayaParca, wangId, renkHex, YUZEYSIZ } from './sinir.js';
import { orgu } from './tasOrgu.js';
import { YUKSELTI, yukseltiId } from './bolgeDuzen.js';
import { TILE_COLORS } from '../../shared/tiles.js';

const K = YUKSELTI.karoW;              // 16
const TASMA = YUKSELTI.karoH - K;      // 32: hucrenin ustundeki tasma alani
const GOLGE = [18, 34, 22];

/* ------------------------------------------------------------------ paletler */
const TOPRAK = ['#38302e', '#574940', '#786552', '#98836a', '#b6a180', '#d5c39f'];
const BOZ_TAS = ['#403a3c', '#625a58', '#847a72', '#a3988b', '#c0b5a4', '#dcd2c0'];
/** tas: duvar taslari (koyudan aciga); yosun: ust kenardaki ot (koyudan aciga). */
const PALET = {
  cim: { tas: TOPRAK, yosun: YOSUN_YESIL },
  kuru: { tas: TOPRAK, yosun: ['#6e6234', '#93823f', '#c0ad5c', '#e2d48c'] },
  kaya: { tas: BOZ_TAS, yosun: ['#5f6b48', '#7d8a5a', '#a3a88a', '#cbc8b2'] },
};

/* ------------------------------------------------------------------- olculer */
/* ofs/enAlt: yuzun ayak satiri; yuz: duvar yuksekligi; yan: yan serit genisligi. */
const DUVAR = { ofs: 3, enAlt: 12, yuz: 24, yan: 7, yanOran: 0.8 };
const YAN_GOLGE = [90, 45];
const SACAK = [3, 4, 3, 2, 4, 5, 4, 3, 2, 3, 5, 4, 3, 2, 3, 4];   // ust kenardan sarkan otun boyu
const KIRINTI = [                                                  // [x, rx, ry] yuz dibindeki tas kirintisi
  [[4, 2, 1.5], [11, 3, 2]],
  [[7, 2.5, 1.8]],
  [[3, 1.5, 1.2], [9, 2, 1.5], [13, 1.5, 1.2]],
];
const YUZ_ORGU = orgu([[2.5, 5, 0.6], [10.5, 4.5, 1], [6.5, 11, 0.8], [14.8, 11.5, 0.4], [2.2, 17, 0.9], [10, 17.5, 0.5], [6, 23.5, 0.7], [14, 23, 0.8]].map(([x, y, r], i) => ({ x, y, r, i })));
const YAN_ORGU = orgu([[3, 2, 0.4], [7, 5.5, 0.2], [2.6, 8.5, 0.5], [6.6, 12, 0.3], [2.4, 14, 0]].map(([x, y, r]) => ({ x, y, r })), { P: 64, dikey: 16 });

/** Guneye bakan yuzun tasi: j = ust kenardan asagi satir. */
function yuzTasi(tas, yosun, px, j, cesit) {
  const o = YUZ_ORGU(px, j), d = j / DUVAR.yuz;
  const ic = o.n.i === 2 || o.n.i === 5;                 // 2 ve 5 karonun icinde biter: cesit yalniz onlarda
  if (o.ara < 1.05) return tas[o.dy > 0 || d > 0.6 ? 0 : 1];
  let v = 3.35 - d * 1.35 - o.dx * 0.16 - o.dy * 0.34 + (hash(o.n.i, ic ? cesit : 0, 33) - 0.5) * 0.7;
  if (hash(px, j, 21 + cesit) < 0.08) v -= 0.8;
  if (o.ara < 2 && o.dy > 0) v -= 0.6;
  if (d > 0.72 && hash(px >> 1, j >> 1, 35) < 0.12) return yosun[0];
  return tas[Math.max(1, Math.min(5, Math.round(v)))];
}

/** Yan duvarin tasi: d = dudaktan disa uzaklik (1..DUVAR.yan); en distaki kontur. */
function yanTasi(tas, d, yon, py) {
  if (d >= DUVAR.yan) return tas[0];
  const o = YAN_ORGU(d + 1, py);
  if (o.ara < 1) return tas[d > 4 ? 0 : 1];
  const taban = yon === 'bati' ? 4 : 3;                  // batiya bakan yan isikta
  return tas[Math.max(1, Math.min(5, Math.round(taban - d * 0.32 - o.dy * 0.3)))];
}

/* ------------------------------------------------------------------- katman */
/** -> { katman: [{ z, tasar, ciz(px, py) }], zemin(px, py) } (sinir.js bicimi). */
function duvar(ad, bit, cesit) {
  const { tas, yosun } = PALET[ad];
  const { k, P } = alanKur(bit, cesit, { kaba: 8, genlik: 0.14, tohum: 401, vGenlik: 0.15 });
  const fo = yuzSutunlari(sinirSatirlari(P), k).map((s) => (s < 0 ? -1 : Math.min(s + DUVAR.ofs, DUVAR.enAlt)));
  const H = DUVAR.yuz;
  const ustOt = (px, j) => yosun[j === -1 ? (hash(px, 1, 6) < 0.5 ? 1 : 0) : (hash(px, 0, 6) < 0.5 ? 2 : 1)];

  /* Yan serit iki yerden dogar:
   *   - duzluk: ayni satirda d piksel dogu/batida duzluk var ve kenar dikeye yakin
   *     (gurultusuz bilineer egim |du| >= yanOran * |dv|; kuzey kenari serit almaz);
   *   - yuzun ucu: karo icinde biten yuzun yaninda, ayak satirina kadar - yan duvar
   *     yuzle birlesir, basamak tek duvar okunur.
   * Dikis: P surekli alan, renk yalniz (d, py) ile; ust ve alt karo ayni seridi cizer. */
  const egim = (x, y) => {
    const u = Math.min(1, Math.max(0, x / K)), v = Math.min(1, Math.max(0, y / K));
    return [(k[1] - k[0]) * (1 - v) + (k[3] - k[2]) * v, (k[2] - k[0]) * (1 - u) + (k[3] - k[1]) * u];
  };
  const uclar = [];
  for (let x = 0; x < K; x++) {
    if (fo[x] < 0) continue;
    if (x > 0 && fo[x - 1] < 0) uclar.push({ x, yon: 'bati', f: fo[x] });
    if (x < K - 1 && fo[x + 1] < 0) uclar.push({ x, yon: 'dogu', f: fo[x] });
  }
  const SON = DUVAR.yan + YAN_GOLGE.length;
  /** -> { d, yon: 'bati'|'dogu', dip: 0|1|2 } ya da null. Sira: tas, yan golgesi, dip golgesi. */
  const serit = (px, py) => {
    if (px < 0 || px >= K || py < 0 || py >= K || P(px, py)) return null;
    let en = null, enSira = Infinity;
    const al = (d, yon, dip = 0) => { const s = dip ? SON + d : d; if (s < enSira) { enSira = s; en = { d, yon, dip }; } };
    const [du, dv] = egim(px + 0.5, py + 0.5);
    if (du !== 0 && Math.abs(du) >= DUVAR.yanOran * Math.abs(dv)) {
      for (let d = 1; d <= SON; d++) if (P(px + Math.sign(du) * d, py)) { al(d, du > 0 ? 'bati' : 'dogu'); break; }
    }
    if (fo[px] < 0) {
      for (const u of uclar) {
        const d = u.yon === 'bati' ? u.x - px : px - u.x;
        if (d < 1 || d > SON) continue;
        if (py <= u.f) al(d, u.yon);
        else if (py <= u.f + YAN_GOLGE.length && d <= DUVAR.yan) al(d, u.yon, py - u.f);
      }
    }
    return en;
  };
  /** Yuzun ucundaki sutunun yaninda yan serit var mi (o zaman uc konturu cizilmez). */
  const yanaDayali = (px, py) => {
    const s = (x) => { const a = serit(x, Math.max(0, py)); return a && !a.dip && a.d === 1; };
    return (px > 0 && fo[px - 1] < 0 && s(px - 1)) || (px < K - 1 && fo[px + 1] < 0 && s(px + 1));
  };

  const katman = [];
  // yuz: ayak satirindan H piksel yukari (tasar); ustte sarkan ot
  katman.push({
    z: 5, tasar: true,
    ciz: (px, py) => {
      const f = fo[px]; if (f < 0) return null;
      const j = py - (f - H);
      if (j < -1 || py > f) return null;
      const sac = SACAK[px];
      if (j >= 1 && j < sac) return yosun[j === sac - 1 ? 0 : j === 1 ? 2 : 1];
      if (j === sac) return tas[1];
      if (j <= 0) return ustOt(px, j);
      if (py === f) return tas[0];
      // yuzun dogu/bati ucu: yan duvara dayaliysa kontur yok (tek kaya), degilse koyu kontur
      if (((px > 0 && fo[px - 1] < 0) || (px < K - 1 && fo[px + 1] < 0)) && !yanaDayali(px, py)) return tas[0];
      return yuzTasi(tas, yosun, px, j, cesit);
    },
  });
  // yuzun ucundaki yan serit tasma alaninda da yuz boyunca yukari cikar; yalniz ucun yani
  // hucrenin ust satirinda duzluk degilse (duzlugun ustune tas cizilmesin)
  const tasanUclar = uclar.filter((u) => !P(u.yon === 'bati' ? u.x - 1 : u.x + 1, 0));
  if (tasanUclar.length) katman.push({
    z: 5.5, tasar: true,
    ciz: (px, py) => {
      if (py >= 0 || fo[px] >= 0) return null;
      for (const u of tasanUclar) {
        const d = u.yon === 'bati' ? u.x - px : px - u.x, j = py - (u.f - H);
        if (d < 1 || d > DUVAR.yan || j < -1) continue;
        return j <= 0 ? ustOt(px, j) : yanTasi(tas, d, u.yon, ((py % K) + K) % K);
      }
      return null;
    },
  });
  // dipte tas kirintisi (kendi hucresinde tamamlanir)
  for (const [x, rx, ry] of KIRINTI[cesit]) {
    const sut = fo.slice(Math.max(0, Math.floor(x - rx)), Math.ceil(x + rx) + 1);
    if (sut.some((f) => f < 0)) continue;
    const alt = Math.min(Math.max(...sut) + 3, K - 2);
    katman.push({ z: 6 + x / 100, ciz: kayaParca(x, Math.round(alt - ry), [[0, 0, rx, ry]], { yosun: false, tohum: 71 + x, tas }) });
  }

  const zemin = (px, py) => {
    if (P(px, py)) {
      const kenar = !P(px, py - 1) || !P(px - 1, py) || !P(px + 1, py);      // duzluk dudagi
      return kenar ? yosun[hash(px, py, 7) < 0.5 ? 3 : 2] : null;
    }
    const s = serit(px, py);
    if (s && !s.dip && s.d <= DUVAR.yan) return yanTasi(tas, s.d, s.yon, py);
    if (fo[px] >= 0 && py > fo[px] && py <= fo[px] + 3) return [...GOLGE, [110, 70, 35][py - fo[px] - 1]];
    if (s) return [...GOLGE, YAN_GOLGE[(s.dip || s.d - DUVAR.yan) - 1]];     // yan seridin dibi ve yani
    // arka dudak: duzlugun kuzeyinde uc sira tas ve ince golge
    if (P(px, py + 1)) return tas[2];
    if (P(px, py + 2)) return tas[1];
    if (P(px, py + 3)) return tas[0];
    return P(px, py + 4) ? [...GOLGE, 60] : null;
  };
  return { katman, zemin };
}

/* -------------------------------------------------------------- resim, tsj */
/** Tek karoyu (16 x 48) t'ye (ox, oy) yerine cizer. Bit 0 ve 15 duz yerdir: bos kalir. */
function karoCiz(t, ox, oy, ad, bit, cesit) {
  if (bit === 0 || bit === 15) return;
  const { katman, zemin } = duvar(ad, bit, cesit);
  const sirali = [...katman].sort((a, b) => b.z - a.z);
  for (let ty = 0; ty < YUKSELTI.karoH; ty++) for (let px = 0; px < K; px++) {
    const py = ty - TASMA;
    let c = null;
    for (const s of sirali) { if (py < 0 && !s.tasar) continue; c = s.ciz(px, py); if (c) break; }
    if (!c && py >= 0) c = zemin(px, py);
    if (c) t.koy(ox + px, oy + ty, c);
  }
}

/** Butun karo seti: 256 x 432 (16 sutun x 9 satir). */
export function yukseltiResmi() {
  const t = new Tuval(YUKSELTI.sutun * K, YUKSELTI.paletler.length * YUKSELTI.cesit * YUKSELTI.karoH);
  for (const ad of YUKSELTI.paletler) for (let c = 0; c < YUKSELTI.cesit; c++) for (let bit = 1; bit < 15; bit++) {
    const id = yukseltiId(ad, bit, c);
    karoCiz(t, (id % YUKSELTI.sutun) * K, Math.floor(id / YUKSELTI.sutun) * YUKSELTI.karoH, ad, bit, c);
  }
  return t;
}


/** Tiled tileset JSON'u. Bit 15 (bos ic karo) Wang'da durur: Tiled'da yukselti alani boyanabilsin. */
export function yukseltiTsj(resim) {
  const tiles = [];
  const wangsets = YUKSELTI.paletler.map((ad) => {
    const tur = 'yukselti_' + ad, wangtiles = [];
    for (let c = 0; c < YUKSELTI.cesit; c++) for (let bit = 1; bit < 16; bit++) {
      const id = yukseltiId(ad, bit, c);
      tiles.push({ id, type: tur });
      wangtiles.push({ tileid: id, wangid: wangId(bit) });
    }
    const temsil = yukseltiId(ad, 3, 0);                 // guneye bakan yuz (bit 15 bos)
    return { name: ad, type: 'corner', tile: temsil, colors: [{ name: ad, color: renkHex(TILE_COLORS[tur]), probability: 1, tile: temsil }], wangtiles };
  });
  return {
    type: 'tileset', version: '1.10', tiledversion: '1.11.0', name: 'yukselti_zemin',
    image: 'yukselti_zemin.png', imagewidth: resim.w, imageheight: resim.h,
    tilewidth: YUKSELTI.karoW, tileheight: YUKSELTI.karoH, columns: YUKSELTI.sutun,
    tilecount: (resim.w / YUKSELTI.karoW) * (resim.h / YUKSELTI.karoH),
    margin: 0, spacing: 0, properties: YUZEYSIZ, tiles, wangsets,
  };
}
