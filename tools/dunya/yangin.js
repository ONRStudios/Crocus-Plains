// Yildirim atesi: yildirimin dustugu agacin kutugunde bir sure (data/weather.json, firtinanin
// lightning.fire.durationSec'i) yanan yaban atesi, iki kare.
// kaynak.js ile ayni tarz (ALEV, KOR, KUL; alevin anahati KOR); tablo kaynakSeti.js, uretec gen:kaynak.
//
// Kurallar:
//   - 32x32, ayak alt-orta. Yanmis kutuk, sunucunun biraktigi kutugun (kaynak.js kutukKesik)
//     tam ustune oturur: ates sonerken altindan kesik kutuk cikar.
//   - Kutuk, kul ve dagilmis kor iki karede birebir ayni; alevin ucu ve kivilcimlar degisir,
//     en alttaki 5 satir hic degismez. Dillerin DIBI iki karede ayni yerde: ates titrer, ziplamaz.
//   - Tas cemberi YOK: kamp atesi kurulmus bir ocak, bu yanan bir agac kalintisi.
import { Tuval } from './firca.js';
import { KOR, ALEV, KUL, parca, elipsIc } from './kaynak.js';

const KOMUR = ['#1d1418', '#2c2226'];                       // yanmis kabuk: golge yani, govde
const IS = [22, 18, 20];                                    // kavrulmus toprak (yari saydam)

/**
 * Karelerin degisen yani. diller: ortada iki buyuk alev, yanlarda birer kucuk dil - her biri
 * [dipteki x, tepe y, dip y, yari en, tepenin yana kaymasi, kivrim evresi]; kopuk: alevden kopan
 * parcanin sol ust kosesi; kivilcim: [x, y, ALEV tonu].
 */
const KARE = [
  {
    diller: [[12.5, 2, 25, 5, -1.5, 0.4], [19.5, 7, 25, 5, 2.2, 2], [6.5, 12, 26, 3, -2.5, 1], [26, 16, 26, 3, 2.5, 2]],
    kopuk: [26, 2],
    kivilcim: [[6, 3, 3], [30, 11, 2], [3, 9, 1], [19, 1, 2]],
  },
  {
    diller: [[12.5, 5, 25, 5, -1.8, 1.2], [19.5, 3, 25, 5, 1.5, 0.6], [6.5, 15, 26, 3, -2, 1.6], [26, 13, 26, 3, 1.6, 1.2]],
    kopuk: [5, 3],
    kivilcim: [[27, 2, 3], [29, 8, 1], [2, 12, 2], [13, 1, 2]],
  },
];

/** Yanmis kutuk: yildirimla yarilmis sivri tepe, catlaklarinda kor. Harfler: KUTUK_RENK. */
const KUTUK = [
  '...c.......',
  '..bc.......',
  '..bcd...c..',
  '..bcd..bd..',
  '..bccoobd..',
  '..bcOyocd..',
  '..bcoOccd..',
  '..bccoccd..',
  '..boccocd..',
  '.bbcoccodd.',
  'bbccocccddd',
  'bccdccocddd',
];
const KUTUK_RENK = { b: KUL[1], c: KOMUR[1], d: KOMUR[0], o: ALEV[0], O: ALEV[1], y: ALEV[2] };

/** Alev govdesi: dillerin birlesimi; her piksel en sicak dilin rengini alir. */
function alev(b, diller) {
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    let isi = -1;
    for (const [cx, ust, alt, en, kay, evre] of diller) {
      if (y < ust || y > alt) continue;
      const u = (y - ust + 0.5) / (alt - ust + 1), v = 1 - u;
      const g = en * Math.sin(Math.min(1, u * 1.2) * Math.PI / 2) * (u > 0.8 ? 1 - (u - 0.8) * 1.5 : 1);
      const o = cx + kay * v ** 1.5 + Math.sin(u * 6 + evre) * en * 0.22 * v;
      const d = Math.abs(x + 0.5 - o) / Math.max(0.55, g);
      if (d <= 1) isi = Math.max(isi, (1 - d) * (0.25 + 0.75 * u));
    }
    if (isi >= 0) b.koy(x, y, ALEV[isi > 0.66 ? 4 : isi > 0.42 ? 3 : isi > 0.22 ? 2 : isi > 0.08 ? 1 : 0]);
  }
}

/** Kavrulmus toprak, kul yigini ve dagilmis kor; kutugun arkasinda. */
function kul(t) {
  for (let y = 23; y < 32; y++) for (let x = 1; x < 31; x++) {
    if (elipsIc(x, y, 16, 28.2, 12, 3.4)) t.koy(x, y, KUL[(x * 3 + y * 5) % 7 < 1 ? 2 : (x + y) % 3 ? 0 : 1]);
    else if (elipsIc(x, y, 16, 28.2, 14, 4.4)) t.koy(x, y, [...IS, 110]);
  }
  [[6, 28, 1], [9, 29, 0], [8, 30, 0], [24, 29, 1], [26, 28, 0], [22, 30, 0]].forEach(([x, y, i]) => t.koy(x, y, ALEV[i]));
}

/** Atesin bir karesi (32x32). @param {0|1} kare */
export function yangin(kare) {
  const t = new Tuval(32, 32), { diller, kopuk, kivilcim } = KARE[kare];
  kul(t);
  parca(t, (b) => alev(b, diller), KOR[1]);
  parca(t, (b) => b.izgara(['.a.', '.ba', 'aca', '.a.'], { a: ALEV[1], b: ALEV[2], c: ALEV[3] }, ...kopuk), KOR[1]);
  parca(t, (b) => b.izgara(KUTUK, KUTUK_RENK, 11, 20), KOR[0]);
  kivilcim.forEach(([x, y, i]) => t.koy(x, y, ALEV[i]));
  return t;
}
