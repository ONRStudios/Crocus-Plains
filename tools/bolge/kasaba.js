/**
 * tools/bolge/kasaba.js
 * ---------------------------------------------------------------------------
 * MEADOWBROOK YERLESIMI: bugunku kasaba parcasinin cevresindeki nesneler.
 *
 *   sur      yalniz birkac yerde (guney kapisi, bati ve dogu girisi, kuzey gozcu tepesi);
 *            kasaba cit ya da surla CEVRILMEZ, aralar acik cayirdir
 *   evler    14 kulube; her birinin citli sebze bahcesi, saksilari, cicekleri ve evden eve
 *            degisen esyasi (camasir ipi, odun, fici, bank, agac)
 *   insaat   katedral, banka ve postane icin citli uc yer
 *   fenerler sokak boyunca, yaklasik 15 karoda bir
 *
 * Yerler tarif.js `kasaba`da. Bir ev, bahce ya da insaat yeri yola, suya ya da baska birine
 * binerse uretim durur ve hangisi oldugunu soyler: sayiyi tarifte duzelt.
 * ---------------------------------------------------------------------------
 */
import { KAPI_DIREKLERI, KAPI_YANI, KULE_ALT } from '../dunya/bolgeNesneSeti.js';
import { yolEgrileri } from './arazi.js';
import { zar } from './bitki.js';

const K = 16;

/* ------------------------------------------------------------------ sur */
const SUR_ALT = 3 / K;                       // sur ayagi, oturdugu karo cizgisinin biraz altinda
const KULE_SUR = 36 / K;                     // kule ortasindan ilk sur_yatay ortasina
const DIKEY_SUR = 1.5;                       // dikey surun ortasindan alt ucundaki ilk sur_yatay ortasina

function surNesneleri({ kapi, kule, dikey }) {
  const liste = [];
  /** `adet` yatay parca; ilkinin ortasi x + yon * uzak. */
  const yatay = (x, y, yon, uzak, adet) => { for (let i = 0; i < adet; i++) liste.push({ ad: i % 2 ? 'sur_yatay2' : 'sur_yatay', x: x + yon * (uzak + 2 * i), y: y + SUR_ALT }); };
  const kuleKoy = ([x, y, sol, sag]) => {
    liste.push({ ad: 'sur_kule', x, y: y + SUR_ALT + KULE_ALT / K });
    yatay(x, y, -1, KULE_SUR, sol); yatay(x, y, 1, KULE_SUR, sag);
  };
  kule.forEach(kuleKoy);
  for (const [x, y0, y1, sagEk] of dikey) {
    for (let y = y0; y <= y1; y++) liste.push({ ad: ['sur_dikey', 'sur_dikey2', 'sur_dikey3'][y % 3], x, y: y + SUR_ALT });
    yatay(x, y1, 1, DIKEY_SUR, sagEk);
  }
  const [x, y, sol, sag] = kapi, yan = KAPI_YANI.sur_kule / K;
  liste.push({ ad: 'sur_kapi', x, y: y + SUR_ALT }, ...KAPI_DIREKLERI.map(({ dx, flipX }) => ({ ad: 'sur_direk', x: x + dx / K, y: y + SUR_ALT, flipX })));
  kuleKoy([x - yan, y, sol, 0]); kuleKoy([x + yan, y, 0, sag]);
  return liste;
}

/* ------------------------------------------------------------------ cit */
/** Cit halkasi: sol ust karo (x0, y0), w x h karo; alt kenarda `kapi` sutunlari bos. */
function citHalkasi(x0, y0, w, h, kapi) {
  const liste = [], x1 = x0 + w - 1, y1 = y0 + h - 1;
  for (let x = x0; x <= x1; x++) {
    liste.push({ ad: 'cit', x: x + 0.5, y: y0 + 0.75 });
    if (!kapi.includes(x)) liste.push({ ad: 'cit', x: x + 0.5, y: y1 + 0.75 });
  }
  for (let y = y0 + 1; y < y1; y++) liste.push({ ad: 'cit_dik', x: x0 + 2 / K, y: y + 0.75 }, { ad: 'cit_dik', x: x1 + 14 / K, y: y + 0.75 });
  return liste;
}

/* ------------------------------------------------------------------ evler */
const BAHCE_BOY = 4, GENIS_BAHCE = 7, DAR_BAHCE = 5;
const CIT_TASMA = 6;                         // cit_dik resmi halkanin karosundan bu kadar px disari tasar
const CICEKLER = ['papatya', 'lavanta', 'gelincik', 'cigdem', 'kantaron', 'safran'];
const EV_AGACI = ['agac_mese', 'agac_pembe', 'hus', 'yaban_mese', 'agac_mese2'];
/** Bahcenin oteki yanindaki esya: [ad, evden uzaklik, ayak y'sine kayma]. */
const EV_YANI = [
  [['camasir', 5.2, 0.1], ['kutuk', 7.9, -0.2]],
  [['odun', 4.3, -0.2], ['fici', 5.6, -0.2]],
  [['bank', 4.6, -0.1], ['fici', 3.4, -0.3]],
  [['camasir', 5.2, 0.1], ['odun', 8.2, -0.4]],
];

/** Evin bahcesinin karo dikdortgeni. */
function bahceYeri([x, y, yon], no) {
  const w = no % 3 === 1 ? GENIS_BAHCE : DAR_BAHCE;
  return { x: yon > 0 ? x + 4 : x - 4 - w, y: y - BAHCE_BOY, w };
}

/** Evin, bahcesinin ve bahce kapisinin onunun yerini tutar; esyalardan once hepsi icin cagrilir. */
function evYeriAyir(ev, no, alan) {
  const [x, y] = ev, b = bahceYeri(ev, no);
  alan.ayir(`ev ${x},${y}`, x - 3, y - 6, 6, 8, [y - 2, y - 1]);
  alan.ayir(`ev ${x},${y} bahçesi`, b.x, b.y, b.w, BAHCE_BOY);
  alan.tut(b.x + 2.5, y + 1.5, 1, `ev ${x},${y} bahçe kapısının önü`);
}

/** Bir ev, bahcesi ve cevresindeki esya. olcu(ad) -> { w, h } px. */
function evNesneleri(ev, no, alan, olcu) {
  const [x, y, yon] = ev, { x: bx, y: by, w: genis } = bahceYeri(ev, no);
  const liste = [{ ad: 'kulube', x, y }, ...citHalkasi(bx, by, genis, BAHCE_BOY, [bx + 2]), { ad: 'sebze_bahcesi', x: bx + 2.5, y: by + 2.9 }];
  if (genis === GENIS_BAHCE) for (const [dx, dy] of [[4.6, 2.1], [5.5, 1.8], [5.2, 2.8]]) liste.push({ ad: 'aycicegi', x: bx + dx, y: by + dy });
  liste.push({ ad: 'saksi_k', x: x - 2.6, y: y + 0.3 }, { ad: 'saksi_m', x: x + 2.6, y: y + 0.3 });
  // Kapinin onu (iki kare) acik kalir: cicekler iki yanda
  [-3.6, -2.1, -1.5, 1.4, 2.0, 3.2, 3.9].forEach((dx, q) => {
    const cx = x + dx, cy = y + 0.45 + zar(x, y, 801, q) * 0.45;
    if (alan.bosZemin(cx, cy)) liste.push({ ad: CICEKLER[(no + (q % 3) * 2) % CICEKLER.length], x: cx, y: cy });
  });
  for (const [ad, uzak, dy] of EV_YANI[no % EV_YANI.length]) {
    const ex = x - yon * uzak, ey = y + dy;
    if (ad === 'camasir' ? alan.bosResim(ex, ey, olcu(ad).w, olcu(ad).h) : alan.bosKati(ex, ey)) { liste.push({ ad, x: ex, y: ey }); alan.tut(ex, ey, 1); }
  }
  // Agac, taci (resminin kutusu) hicbir seyi ortmeyen ilk yere; yer yoksa evin agaci olmaz
  const agac = EV_AGACI[no % EV_AGACI.length], { w, h } = olcu(agac);
  for (let k = 0; k < 6; k++) {
    const ax = x - yon * (5 + zar(x, y, 801, 9 + k * 2) * (1.6 + k * 0.4)), ay = y - 3.2 - zar(x, y, 801, 10 + k * 2) * (1.4 + k * 0.4);
    if (!alan.bosKati(ax, ay) || !alan.bosResim(ax, ay, w + 2 * CIT_TASMA, h)) continue;
    liste.push({ ad: agac, x: ax, y: ay }); alan.tut(ax, ay, 1);
    break;
  }
  return liste;
}

/* ------------------------------------------------------------------ insaat */
/** Insaat yerindeki esya: [ad, ortadan x, alttan y] - genislik ve yukseklik payi. */
const INSAAT_ESYASI = [
  ['odun', -0.32, 0.62], ['odun', -0.2, 0.5], ['fici', 0.33, 0.66], ['fici', 0.37, 0.48], ['kaya_b', 0.1, 0.68], ['kaya_o', 0.2, 0.55],
  ['cakil1', 0.02, 0.45], ['cakil3', -0.08, 0.7], ['cakil2', 0.27, 0.32], ['cakil1', -0.3, 0.3],
];
const BUYUK_INSAAT_ESYASI = [['odun', -0.36, 0.38], ['kaya_b', -0.02, 0.8], ['kaya_o', 0.06, 0.52], ['kaya_o', -0.1, 0.52], ['kaya_k', 0.14, 0.42]];

/** Kapi, alt citin ortasindaki iki karo: bariyerin tabani tam onlari kapatir. Bu yuzden genislik cift olmali. */
function insaatNesneleri([ad, cx, y, g, h], alan) {
  const x0 = Math.floor(cx - g / 2), ox = x0 + g / 2;
  if (g % 2) alan.hatalar.push(`${ad}: genişlik ${g}, çift olmalı (kapı iki karo, ortada)`);
  alan.ayir(ad, x0, y - h, g, h);
  return [
    ...citHalkasi(x0, y - h, g, h, [ox - 1, ox]),
    ...[...INSAAT_ESYASI, ...(g > 12 ? BUYUK_INSAAT_ESYASI : [])].map(([e, a, b]) => ({ ad: e, x: ox + a * g, y: y - b * h })),
    { ad: 'bariyer', x: ox, y: y - 1.2 }, { ad: 'tabela', x: ox + 1.9, y: y + 0.7 },
  ];
}

/* ------------------------------------------------------------------ fenerler */
const FENER_ARA = 15;

function sokakFenerleri(arazi, tarif, alan) {
  const { parca: P } = tarif, liste = [];
  for (const [no, e] of yolEgrileri(tarif).filter((q) => q.tur === 'sokak').entries()) {
    let yol = FENER_ARA / 2, yan = no % 2 ? 1 : -1;
    for (let i = 1; i < e.noktalar.length - 1; i++) {
      const [x, y] = e.noktalar[i], [a, b] = e.noktalar[i - 1], [c, d] = e.noktalar[i + 1], boy = Math.hypot(c - a, d - b);
      yol += Math.hypot(x - a, y - b);
      if (yol < FENER_ARA || !boy) continue;
      if (x > P.x - 3 && x < P.x + P.w + 3 && y > P.y - 3 && y < P.y + P.h + 3) continue;       // parcanin kendi fenerleri var
      // Yolun kenarindan disari dogru ilk bos kare; olmazsa oteki yan
      const yer = [yan, -yan].flatMap((s) => [1.2, 1.8, 2.4].map((pay) => [x - s * (d - b) / boy * (e.yari + pay), y + s * (c - a) / boy * (e.yari + pay)])).find(([p, q]) => alan.bosFener(p, q));
      if (!yer || liste.some((f) => Math.hypot(f.x - yer[0], f.y - yer[1]) < 8)) continue;
      const fx = Math.floor(yer[0]) + 0.5, fy = Math.floor(yer[1]) + 0.75;
      liste.push({ ad: 'fener', x: fx, y: fy });
      alan.tut(fx, fy, 1);
      yol = 0; yan = -yan;
    }
  }
  return liste;
}

/* ------------------------------------------------------------------ hepsi */
/** Kasabada kimin nereyi tuttugu. Kareler: arazinin kilidi (yol, su, parca...) ve onceden konanlar. */
function alanKur({ W, H, kilit, yolYakin, kose }) {
  const sahip = new Map(), hatalar = [];
  const karada = (x, y) => [kose[y][x], kose[y][x + 1], kose[y + 1][x], kose[y + 1][x + 1]].every((c) => c === 'g' || c === 'a');
  const bos = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !kilit[y * W + x] && !sahip.has(y * W + x) && karada(x, y);
  const kare = (x, y) => [Math.floor(x), Math.floor(y - 0.35)];
  return {
    hatalar,
    /** Dikdortgeni `ad` adina tutar; katiSatirlar (verilmezse hepsi) yolun 2 karo yakininda olamaz. */
    ayir(ad, x0, y0, w, h, katiSatirlar = null) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        if (!bos(x, y)) hatalar.push(`${ad}: ${x},${y} dolu (${sahip.get(y * W + x) || 'yol, su ya da parça'})`);
        else if (yolYakin[y * W + x] && (!katiSatirlar || katiSatirlar.includes(y))) hatalar.push(`${ad}: ${x},${y} yola çok yakın`);
      }
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) sahip.set(y * W + x, ad);
    },
    tut(x, y, r, ad = 'eşya') { const [a, b] = kare(x, y); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!sahip.has((b + j) * W + a + i)) sahip.set((b + j) * W + a + i, ad); },
    bosZemin: (x, y) => { const [a, b] = kare(x, y); return !kilit[b * W + a] && karada(a, b); },
    /** Ayagi (x, y)'de duran w x h px resmin degdigi her kare bos mu (alttan 4 px'e kadar degen satir sayilmaz). */
    bosResim: (x, y, w, h) => { for (let b = Math.floor(y - h / K); b < y - 0.25; b++) for (let a = Math.floor(x - w / 2 / K); a < x + w / 2 / K; a++) if (!bos(a, b)) return false; return true; },
    bosKati: (x, y) => { const [a, b] = kare(x, y); return [-1, 0, 1].every((i) => bos(a + i, b) && !yolYakin[b * W + a + i]); },
    bosFener: (x, y) => bos(Math.floor(x), Math.floor(y)),
  };
}

/**
 * Kasabanin parca disindaki nesneleri. olcu(ad) -> karonun { w, h } olcusu, px.
 * @returns {{ ad: string, x: number, y: number, flipX?: boolean }[]} ayak noktasi, karo
 */
export function kasabaNesneleri(arazi, tarif, olcu) {
  const { kasaba } = tarif, alan = alanKur(arazi), sur = surNesneleri(kasaba.sur);
  for (const p of sur) alan.tut(p.x, p.y, 1);
  kasaba.evler.forEach((e, no) => evYeriAyir(e, no, alan));
  const liste = [
    ...sur,
    ...kasaba.insaat.flatMap((i) => insaatNesneleri(i, alan)),
    ...kasaba.evler.flatMap((e, no) => evNesneleri(e, no, alan, olcu)),
    ...sokakFenerleri(arazi, tarif, alan),
  ];
  if (alan.hatalar.length) throw new Error(`Kasaba tarifi (tools/bolge/tarif.js kasaba) çakışıyor:\n  ${alan.hatalar.slice(0, 40).join('\n  ')}`);
  return liste;
}
