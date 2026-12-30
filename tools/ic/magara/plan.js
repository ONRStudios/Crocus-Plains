/**
 * tools/ic/magara/plan.js
 * ---------------------------------------------------------------------------
 * MAGARANIN PLANI: uc katin sekli, kullanicinin kagit cizimine gore. Kayanin,
 * suyun, ucurumun SEKLI yalniz buradan degisir (Tiled'da degil): plani
 * sekil.js karoya, boya.js resme cevirir.
 *
 * Olcu karodur (16 px), sol ust kose (0, 0). Alanlar:
 *   oda, yol    acik alan acar; dolgu acik alanin icine kaya sutunu koyar
 *   bosluk      ucurum          su       su          ada     suyun icinde kara
 *   kot         yuksek teras    merdiven [x, ayak y, en]: teras kenarindaki basamak
 *   kopru       su ve ucurumun ustunden gecit        tas     [x, y]: basma tasi (2 x 2 karo)
 *   camur, yosun, islak         zemin ortuleri
 *   birikinti   [x, y, rx, ry]: su birikintisi, yurunur
 *   duz         insan elinden cikma yer: duz duvar, tahta zemin
 *   giris       yolun olculdugu kare
 * Elips ve yol kenarlari gurultuyle girinti cikinti alir (sekil.js); kutu duz kalir.
 * ---------------------------------------------------------------------------
 */

const elips = (x, y, rx, ry = rx) => ({ tur: 'elips', x, y, rx, ry });
const kutu = (x, y, en, boy) => ({ tur: 'kutu', x, y, en, boy });
/** Noktalardan gecen serit; en: karo. */
const yol = (en, ...noktalar) => ({ tur: 'yol', en, noktalar });

/** Yazilmayan alan bos listedir: okuyan kod "var mi" diye bakmaz. */
const BOS = {
  oda: [], dolgu: [], yol: [], bosluk: [], su: [], kopru: [], tas: [], ada: [], kot: [], merdiven: [],
  camur: [], yosun: [], islak: [], birikinti: [], duz: [],
};

export const KATLAR = {
  ic_magara_1: {
    ...BOS,
    ad: 'Uğultulu Geçit', W: 124, H: 104, giris: [33, 99],
    oda: [
      elips(33, 76, 8, 11),                            // giris holu
      elips(52, 82, 9, 5.5),                           // avci konagi
      elips(72, 52, 27, 15), elips(86, 67, 11, 7), elips(56, 58, 9, 7),    // dikitli salon ve camur cukuru
      elips(40, 21, 21, 8.5), elips(66, 17, 20, 9.5), elips(91, 23, 15, 9), // yarasa galerisi
      elips(110, 13, 11, 8.5),                         // isildayan bahce
      elips(17, 27, 10, 9),                            // halatin yeri
      elips(111, 57, 10, 9),                           // orumcek oyugu
      elips(17, 76, 12, 14),                           // ucurumun cevresi
    ],
    dolgu: [elips(60, 50, 3.4, 3), elips(83, 48, 3.2, 3), elips(70, 15, 3.4, 3), elips(40, 20, 3, 3)],
    yol: [
      yol(6.5, [33, 103], [33, 86]),                   // giris yolu
      yol(7, [38, 82], [48, 82]), yol(6, [36, 67], [46, 64], [54, 61]),    // konaga ve salona
      yol(8, [98, 19], [106, 15]), yol(5, [96, 55], [104, 56]),            // bahceye ve oyuga
      yol(58, [71, 35], [72, 35]),                     // nehrin iki yakasi
      yol(9, [22, 24], [28, 22]),                      // halata
    ],
    bosluk: [elips(15, 76, 11.5, 15), elips(41, 66.5, 3.6, 7)],
    su: [yol(5.6, [40, 35], [52, 33.6], [66, 35], [82, 33.4], [102, 35.4])],
    kopru: [kutu(66, 30, 4, 10), kutu(37, 63.4, 9, 3.2)],
    tas: [[91, 31.5], [92, 33.5], [91.4, 35.6]],
    camur: [elips(60, 59, 7, 4), elips(78, 45, 6, 3), elips(36, 22, 6, 3), elips(88, 68, 6, 3.5)],
    yosun: [elips(110, 13, 10, 8), elips(100, 18, 6, 4), elips(52, 42, 9, 4), elips(88, 40, 8, 3), elips(16, 25, 6, 4)],
    islak: [elips(70, 41, 20, 3.5), elips(60, 28, 22, 3), elips(104, 60, 5, 3), elips(84, 55, 5, 3)],
    birikinti: [
      [77, 45, 2.2, 1], [58, 60, 2.6, 1.2], [46, 24, 1.8, 0.8], [87, 57, 1.7, 0.8],
      [94, 25, 2, 0.9], [33.6, 91, 1.5, 0.7], [66, 62, 1.6, 0.7],
    ],
  },

  ic_magara_2: {
    ...BOS,
    ad: 'Kayıp Sığınak', W: 132, H: 116, giris: [17, 21],
    oda: [
      elips(17, 20, 11, 9), elips(33, 20, 7, 8),       // halatin dibi, ucurumun iki yakasi
      elips(56, 19, 12, 7),                            // yosunlu galeri
      elips(96, 18, 20, 11.5),                         // kristal teras
      elips(92, 47, 21, 12.5),                         // orumcek yuvasi
      elips(46, 38, 8.5, 12), elips(50, 62, 14, 11),   // camurlu gecit
      elips(66, 82, 30, 15),                           // goletli salon
      elips(94, 93, 22, 11), elips(116, 94, 10, 8),    // dikit ormani, asagi inen halat
      elips(32, 94, 18, 10),                           // dev iskelet
      kutu(6, 54, 25, 17),                             // eski siginak
    ],
    dolgu: [elips(98, 20, 3.4, 3), elips(84, 46, 3.2, 3), elips(102, 48, 3.4, 3), elips(84, 88, 3.6, 3), elips(46, 86, 3.4, 3)],
    yol: [
      yol(7, [26, 20], [44, 20]), yol(9, [64, 18], [80, 17]),              // galeriye ve terasa
      yol(9, [48, 24], [46, 40], [47, 54]),            // camurlu gecit
      yol(5, [30, 62], [40, 62]),                      // siginagin kapisi
      yol(5.6, [92, 28], [92, 38]),                    // terastan yuvaya
      yol(4.6, [108, 52], [116, 62], [113, 76], [106, 86]),                // yuvadan dikit ormanina
    ],
    bosluk: [elips(33.5, 20, 4.4, 9)],
    su: [elips(60, 83, 9, 5.4), elips(67, 85.5, 5, 3.4)],
    kopru: [kutu(28, 18.6, 11, 3.2)],
    kot: [elips(100, 15, 29, 17.4)],
    merdiven: [[92, 33.4, 5]],
    camur: [elips(48, 70, 7, 4), elips(80, 92, 8, 4), elips(47, 36, 4, 6)],
    yosun: [elips(62, 90, 13, 3.6), elips(70, 76, 9, 3), elips(56, 17, 7, 3), elips(30, 97, 8, 4)],
    islak: [elips(60, 83, 13, 8.6), elips(112, 97, 5, 3), elips(100, 14, 6, 3)],
    birikinti: [
      [44, 44, 1.8, 0.9], [82, 90, 2.4, 1.1], [38, 96, 1.8, 0.8], [104, 20, 2, 0.9],
      [52, 66, 1.7, 0.8], [97, 54, 1.8, 0.8],
    ],
    duz: [kutu(6, 54, 25, 17)],
  },

  ic_magara_3: {
    ...BOS,
    ad: 'Dipsiz Göl', W: 132, H: 110, giris: [15, 50],
    oda: [
      elips(15, 49, 11, 10),                           // halatin dibi
      elips(33, 36, 9, 13), elips(33, 62, 9, 14), elips(35, 25, 6, 7), elips(34, 80, 6, 9),   // golun bati kiyisi
      elips(53, 24, 21, 20), elips(51, 49, 14, 12), elips(52, 76, 22, 27),                    // golun cevresi
      elips(75, 28, 8, 10), elips(76, 84, 9, 10),      // golun dogu kiyisi
      elips(101, 26, 23, 18),                          // kilicli teras
      elips(97, 56, 23, 24),                           // buyuk salon
      elips(101, 86, 22, 17),                          // yasli ayinin ini
    ],
    dolgu: [
      elips(90, 52, 3.6, 3.2), elips(108, 62, 4.4, 3.4), elips(76, 66, 3, 3.6),
      elips(92, 22, 3, 3), elips(114, 30, 3.4, 3),
      elips(88, 72, 3.2, 3), elips(106.5, 76, 4, 3.2), // inin iki kaya sutunu; arkadaki kafatasindan (100, 84) 3 karo uzakta
      elips(85, 13, 0.8),                              // terasla kaya arasinda kalan, varilmayan tek karoluk cep
    ],
    yol: [
      yol(8, [22, 48], [34, 48]), yol(11, [58, 49], [82, 52]),             // golun iki yakasi
      yol(8, [115, 71], [115, 82]),                    // inin dogusu: ayi (26 px) suslerin arasindan da gecsin
    ],
    su: [elips(53, 25, 12.6, 13), elips(52, 75, 15, 19.5), yol(17, [52, 36], [51, 56])],
    ada: [elips(53, 22, 4.6, 3.2)],
    kopru: [kutu(38, 47.4, 28, 3.6)],
    tas: [[57.4, 23], [59.4, 22.4], [61.4, 23.2], [63.4, 22.6], [65.4, 23.2]],
    kot: [elips(106, 20, 21, 21)],
    merdiven: [[100, 42, 6]],
    camur: [elips(33, 65, 5, 5), elips(78, 86, 5, 5), elips(100, 60, 8, 4)],
    yosun: [elips(34, 34, 6, 7), elips(76, 28, 5, 6), elips(104, 92, 12, 6), elips(88, 70, 7, 4), elips(53, 22, 4, 2.6)],
    islak: [elips(70, 50, 5, 12), elips(36, 50, 5, 12), elips(112, 58, 6, 4)],
    birikinti: [
      [84, 50, 2.4, 1.1], [104, 66, 2.2, 1], [92, 84, 2, 0.9], [112, 80, 1.8, 0.8],
      [18, 53, 1.6, 0.8], [101, 48, 1.7, 0.8],
    ],
  },
};
