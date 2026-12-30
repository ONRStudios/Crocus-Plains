/**
 * tools/dunya/canavarSeti.js
 * ---------------------------------------------------------------------------
 * CANAVAR TABLOSU - tools/gen-canavar.js bu tablodaki her canavari yazar:
 *   assets/sprites/mobs/<ad>.png        sayfa (4 kare x 4 yon, hucre tanimdan)
 *   assets/sprites/mobs/<ad>_dead.png   les (siki olculu tek kare)
 *   assets/sprites/mobs/<ad>_golge.png  golge (K5)
 * ve assets/sprites/mobs/_LAYOUT.txt. Tanimlar tools/dunya/canavar/<ad>.js (yalniz veri),
 * kurallar tools/dunya/canavar/sayfa.js.
 *
 *   CANAVARLAR       [tanim] - siralama CANAVAR_ADLARI ile ayni (tools/dunya/canavar/adlar.js)
 *   canavarIsleri()  [{ rel, uret: () => Buffer }] - rel proje kokune gore
 *
 * Tablo yuklenirken her tanim denetlenir (tanimDenetle). Dosyalarin sahipligi ad listesinden
 * gelir (tools/dunya/sahiplik.js): yer tutucu uretec bunlari --force ile de ezmez.
 * ---------------------------------------------------------------------------
 */
import { encodePNG } from '../png.js';
import { canavarDosyalari } from './canavar/adlar.js';
import { sayfaCiz, oluCiz, golgeCiz, tanimDenetle } from './canavar/sayfa.js';
import { domuz } from './canavar/domuz.js';
import { koyun } from './canavar/koyun.js';
import { balcik } from './canavar/balcik.js';
import { karga } from './canavar/karga.js';
import { yabanDomuzu } from './canavar/yabandomuzu.js';
import { puskurten } from './canavar/puskurten.js';
import { geceGolgesi } from './canavar/golge.js';
import { kurt } from './canavar/kurt.js';
import { iskelet } from './canavar/iskelet.js';
import { yarasa } from './canavar/yarasa.js';
import { orumcek } from './canavar/orumcek.js';
import { ayi } from './canavar/ayi.js';

export const CANAVARLAR = [
  domuz, koyun, balcik, karga, yabanDomuzu, puskurten, geceGolgesi, kurt, iskelet,
  yarasa, orumcek, ayi,
];
CANAVARLAR.forEach(tanimDenetle);

const MOBS = 'assets/sprites/mobs';
const pngTamponu = (t) => encodePNG(t.w, t.h, t.d);

/** mobs/_LAYOUT.txt metni: genel izgara, canavarlar, les/golge kurali. */
function duzenMetni() {
  const canavarlar = CANAVARLAR.map((c) => {
    const { en, boy } = c.hucre, les = oluCiz(c);
    return [
      `  ${`${c.ad}.png`.padEnd(11)} hucre ${en}x${boy}, sayfa ${4 * en}x${4 * boy}`,
      ...c.belge.map((s) => `              ${s}`),
      `              dosyalar: ${c.ad}_dead.png ${les.w}x${les.h} (les), ${c.ad}_golge.png ${c.golge.en}x${c.golge.boy} (golge)`,
    ].join('\n');
  }).join('\n');
  return `CROCUS PLAINS - CANAVAR SPRITE DUZENI
=====================================
Bu dosyayi tools/gen-canavar.js yazar (npm run gen:canavar:force). Cizimler
tools/dunya/canavar/<ad>.js (palet + harf izgaralari), tablo tools/dunya/canavarSeti.js.

IZGARA (her canavar sayfasi):
  4 sutun (kare) x 4 satir (yon). Hucre = PNG genisligi/4 x yuksekligi/4;
  OLCU KODA YAZILI DEGIL, oyun hucreyi PNG'den okur.
  SATIRLAR (yon):   0=asagi  1=sol  2=sag  3=yukari   (sol, sag bakisin piksel piksel aynasi)
  SUTUNLAR (kare):  her kare 150 ms; duran canavar yalniz kare 0'i gosterir
                    (ucan, mobs.json "ucar": durunca da dort kareyi oynatir).
  Cizim hucrenin ALT-ORTASINDA: alt satir (boy-1) ayak cizgisi (ucanin alti 6-8 px
  yukarida); ust satir ve sol/sag kenar sutunlari bos. Hucre SIKI: sayfadaki en ust dolu
  satir 1 ya da 2 (can cubugu hucre boyuna gore konur). Anahat INK #2a1f24 (gece
  golgesinde yok).

CANAVARLAR:
${canavarlar}

LES (<ad>_dead.png): ayri, tek kareli, siki olculu PNG; sayfaya satir eklenmez.
  Yatik poz, gozler kapali; ayakta duran kareden alcak, alt satiri yere basar.
GOLGE (<ad>_golge.png): ayri PNG, sayfada DEGIL - canavar kipirdasa da yerde kalir.
  Karakter golgesinin formulu (renk [22,32,24,90], ic dolu, kenar dama). Alt-orta
  noktasi ayaga gelir; canli ve les icin ayni.

Yeni canavar: tools/dunya/canavar/<ad>.js tanimi ve tools/dunya/canavarSeti.js tablosuna
satir (ad tools/dunya/canavar/adlar.js listesinde). Sonra npm run gen:canavar:force
(yeni canavar ya da degisen cizim; _LAYOUT.txt hep vardir, duz gen:canavar onu yazmaz) ve
npm run canavar:katalog (onizleme/canavar/katalog.png). Yeni canavarda once mob_<ad>'i
tools/dunya/spawnSeti.js SPAWN_TURLERI'ne ekle; hucre degistiyse ya da yeni canavarda
npm run gen:spawn:force (Tiled spawn karosu). Gorseller yerinde degistiyse
client/js/assets.js GORSEL_SURUMU'nu bir artir.
`;
}

/** Uretecin isleri: her canavarin sayfa, les ve golge PNG'si, sonra _LAYOUT.txt. */
export function canavarIsleri() {
  const isler = CANAVARLAR.flatMap((c) => {
    const [sayfa, les, golge] = canavarDosyalari(c.ad).map((f) => `assets/sprites/${f}`);
    return [
      { rel: sayfa, uret: () => pngTamponu(sayfaCiz(c)) },
      { rel: les, uret: () => pngTamponu(oluCiz(c)) },
      { rel: golge, uret: () => pngTamponu(golgeCiz(c.golge.en, c.golge.boy)) },
    ];
  });
  isler.push({ rel: `${MOBS}/_LAYOUT.txt`, uret: () => Buffer.from(duzenMetni(), 'utf8') });
  return isler;
}
