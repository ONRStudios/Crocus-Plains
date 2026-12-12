/**
 * tools/dunya/karakter/baslik.js
 * ---------------------------------------------------------------------------
 * BASLIKLAR - keten sapka ve deri kep sacin USTUNE oturur (items.json "sacUstu"),
 * migfer saci ORTER (sac katmani cizilmez).
 *
 * Her baslik yon basina bir izgaradir (sac.js gibi): 18 sutun (figur sutunu -1..16) ve
 * satir 0 kafanin tepe satirinin BAS_UST (3) satir ustu. Baslik tepe capasina oturur: adim
 * pozunda kafa 1 px indigi icin o da iner. sol bakis sag bakisin aynasi (K2).
 *
 * Harfler: k anahat (INK), P parlak (metalde K6 en acik ton), A ana, B golge, C koyu; . bos.
 *
 * Modul yuklenirken denetlenir:
 *   migfer   her yon ve pozda iskeletin `s` bolgesinin TAMAMINI ve kafanin tepe anahatini
 *            orter; tepeden en fazla 2 px yukari cikar; yuze (d, D, y, g, m) girmez.
 *   sapka    tepeden en fazla 3 px yukari (KARAKTER_TEPE = 23 payi); yuze girmez; her sac
 *            biciminin kafanin ust 4 satirindaki pikselini orter (sapka sac gibi okunmasin),
 *            alttaki sac (uzun sacin yanlari ve arkasi) gorunur kalir.
 *
 *   baslikCiz(bicim, renk)  bicim: 'sapka' | 'kep' | 'migfer'  -> Tuval(128, 128)
 * ---------------------------------------------------------------------------
 */
import { INK } from '../nesne.js';
import { YONLER, POZLAR, figur } from './iskelet.js';
import { katmanCiz } from './katman.js';
import { SAC_BICIMLERI } from './sac.js';

const BAS_EN = 18, SOL_PAY = 1, BAS_UST = 3;
const YUZ = 'dDygm';
const ayna = (s) => [...s].reverse().join('');

/* KETEN SAPKA - genis kenarli: tepe kafanin 3 px ustune cikar, koyu kurdele, kenar
 * kafadan ve uzun sactan 1 px tasar; kenarin altinda sac gorunur. */
const SAPKA_ON = [
  '......kkkkkk......',
  '.....kAAAAABk.....',
  '....kAAAAAAABk....',
  '....kAAAAAAABk....',
  '....kCCCCCCCCk....',
  '.kkkAAAAAAAAAAkkk.',
  'kBBBBBBBBBBBBBBBBk',
  '.kkkkkkkkkkkkkkkk.',
];
const SAPKA = {
  asagi: SAPKA_ON,
  yukari: SAPKA_ON,
  sag: [
    '.....kkkkkk.......',
    '....kAAAAABk......',
    '...kAAAAAAABk.....',
    '...kAAAAAAABk.....',
    '...kCCCCCCCCk.....',
    '.kkAAAAAAAAAAkkk..',
    'kBBBBBBBBBBBBBBBk.',
    '.kkkkkkkkkkkkkkk..',
  ],
};

/* DERI KEP - yuvarlak tepe (2 px yukari), dikis, koyu bant ve onde siperlik. */
const KEP = {
  asagi: [
    '..................',
    '......kkkkkk......',
    '....kkAAAAAAkk....',
    '...kAAAAACAAABk...',
    '..kAAAAAACAAAABk..',
    '..kAAAAAACAAAABk..',
    '.kBBBBBBBBBBBBBBk.',
    '.kkCCCCCCCCCCCCkk.',
    '...kkkkkkkkkkkk...',
  ],
  yukari: [
    '..................',
    '......kkkkkk......',
    '....kkAAAAAAkk....',
    '...kAAAAACAAABk...',
    '..kAAAAAACAAAABk..',
    '..kAAAAAACAAAABk..',
    '.kBBBBBBBBBBBBBBk.',
    '.kkkkkkkkkkkkkkkk.',
  ],
  sag: [
    '..................',
    '......kkkkk.......',
    '....kkAAAAAkk.....',
    '...kAAAACAAABk....',
    '..kAAAAACAAAABk...',
    '..kAAAAACAAAABk...',
    '.kBBBBBBBBBBBBBk..',
    '.kkkkkkkkkkkCCCCk.',
    '............kkkk..',
  ],
};

/* MIGFER - sivri kubbe (tepeden 2 px yukari), percinli alin bandi; onde burunluk ve
 * yanak siperleri `s`'nin yuze inen uclarini orter; yan ve arkada ense siperi. Yuze
 * degen kenar koyu tonda (C): migfer her ten tonunda yuzden ayrilsin. */
const MIGFER = {
  asagi: [
    '..................',
    '........kk........',
    '......kkPAkk......',
    '....kkPPAAABkk....',
    '...kPPAAAAAAABk...',
    '..kPAAAAAAAAAABk..',
    '..kPAAAAAAAAAABk..',
    '..kAAAAAAAAAABBk..',
    '..kBPBBBBBBBBPBk..',
    '..kBC..CAAC..CBk..',
    '..kC..........Ck..',
  ],
  yukari: [
    '..................',
    '........kk........',
    '......kkPAkk......',
    '....kkPPAAABkk....',
    '...kPPAAAAAAABk...',
    '..kPAAAAAAAAAABk..',
    '..kPAAAAAAAAAABk..',
    '..kAAAAAAAAAABBk..',
    '..kBPBBBBBBBBPBk..',
    '..kAAAAAAAAAAABk..',
    '..kAAAAAAAAAAABk..',
    '..kAAAAAAAAAAABk..',
    '..kAAAAAAAAAABBk..',
    '..kBAAAAAAAAABBk..',
    '...kBBBBBBBBBBk...',
  ],
  sag: [
    '..................',
    '.......kk.........',
    '.....kkPAkk.......',
    '...kkPPAAABkk.....',
    '..kPPAAAAAAABk....',
    '..kPAAAAAAAABk....',
    '..kPAAAAAAAABk....',
    '..kAAAAAAAAABk....',
    '..kBBPBBBBPBBk....',
    '..kAAAAAAACC......',
    '..kAAAAACC........',
    '..kAAPAC..........',
    '..kBAAAC..........',
    '..kBAAC...........',
    '...kBBC...........',
  ],
};

export const BASLIK_BICIMLERI = { sapka: SAPKA, kep: KEP, migfer: MIGFER };
const SAC_USTU = ['sapka', 'kep'];

const izgara = (bicim, yon) => (yon === 'sol' ? bicim.sag.map(ayna) : bicim[yon]);
/** Izgara pikseli (figur sutunu gx, kafa satiri r: 0 = tepe satiri). */
const izgaraHarfi = (iz, gx, r) => (iz[r + BAS_UST] || '')[gx + SOL_PAY] || '.';

/* Bicim denetimi: modul yuklenirken - kurala uymayan baslik katman uretmesin. */
for (const [ad, bicim] of Object.entries(BASLIK_BICIMLERI)) {
  for (const yon of YONLER) {
    const iz = izgara(bicim, yon);
    for (const s of iz) {
      if (s.length !== BAS_EN) throw new Error(`Baslik ${ad}/${yon}: ${BAS_EN} karakter olmayan satir "${s}"`);
      for (const h of s) if (!'.kPABC'.includes(h)) throw new Error(`Baslik ${ad}/${yon}: bilinmeyen harf "${h}"`);
    }
    const ilk = iz.findIndex((s) => s !== '.'.repeat(BAS_EN));
    const pay = SAC_USTU.includes(ad) ? 3 : 2;
    if (ilk < BAS_UST - pay) throw new Error(`Baslik ${ad}/${yon}: tepeden ${BAS_UST - ilk} px yukari (en fazla ${pay})`);
    for (const poz of POZLAR) {
      const f = figur(yon, poz), tepe = f.capa.tepe[1] - f.y0;   // tepe satiri (izgara satiri)
      const hata = [];
      f.satirlar.forEach((s, gy) => [...s].forEach((c, gx) => {
        const b = izgaraHarfi(iz, gx, gy - tepe);
        if (YUZ.includes(c) && b !== '.') hata.push(`yuz ${gx},${gy}`);
        if (ad === 'migfer' && c === 's' && !'PABC'.includes(b)) hata.push(`sac yeri acik ${gx},${gy}`);
        if (ad === 'migfer' && c === 'k' && gy === tepe && b === '.') hata.push(`tepe anahati acik ${gx},${gy}`);
      }));
      if (SAC_USTU.includes(ad)) {
        for (const [sacAd, sac] of Object.entries(SAC_BICIMLERI)) {
          const sacIz = yon === 'sol' ? sac.sag.map(ayna) : sac[yon];
          sacIz.slice(0, 4).forEach((s, r) => [...s].forEach((h, i) => {
            if (h !== '.' && izgaraHarfi(iz, i - SOL_PAY, r) === '.') hata.push(`${sacAd} sac tepede gorunur ${i - SOL_PAY},${r}`);
          }));
        }
      }
      if (hata.length) throw new Error(`Baslik ${ad}/${yon}/${poz}: ${hata.join('; ')}`);
    }
  }
}

/** Baslik katmani: bicim (sapka/kep/migfer) ve renk ({ A, B, C } ya da metal { P, A, B, C }). */
export function baslikCiz(bicimAdi, renk) {
  const bicim = BASLIK_BICIMLERI[bicimAdi];
  if (!bicim) throw new Error(`Bilinmeyen baslik bicimi: ${bicimAdi} (${Object.keys(BASLIK_BICIMLERI).join(', ')})`);
  const harita = { k: INK, ...renk };
  return katmanCiz((t, ox, oy, yon, kare, fig) => {
    const ust = fig.capa.tepe[1] - BAS_UST;   // baslik tepeye oturur (adimda 1 px asagi)
    izgara(bicim, yon).forEach((s, gy) => [...s].forEach((h, i) => {
      if (h === '.') return;
      if (!harita[h]) throw new Error(`Baslik paletinde "${h}" tonu yok`);   // eksik ton maskeyi delmesin
      t.koy(ox + fig.x0 - SOL_PAY + i, oy + ust + gy, harita[h]);
    }));
  });
}
