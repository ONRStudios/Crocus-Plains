/**
 * tools/ic/magara/elle.js
 * ---------------------------------------------------------------------------
 * MAGARANIN ELLE KONANLARI: her katin nesneleri, canlilari, kaynaklari, kapilari.
 * Yerler kullanicinin begendigi denemeden gelir; aralarina serpilen susler
 * (dikit, sarmasik, moloz...) burada degil, yerlesim.js'tedir.
 *
 * Butun yerler KARO, (x, y) nesnenin AYAGIDIR.
 *   nesneler        [ad, x, y, ozellik?]    ozellik yalniz bu nesne icin karonunkini ezer
 *   kaynaklar       [tur, x, y]             dolu yere denk gelirse en yakin bos kareye kayar; olta yeri kaymaz
 *   canlilar        [tur, x, y, sayi]       sayi kadari o yerin cevresindeki bos karelere dagilir
 *   aglar           [x, y, en px, boy px, tohum]     zemin resmine islenir
 *   duvarKristali   [x, y]                  en yakin kaya yuzune islenir (isiksiz, kazilmaz)
 *   seyrek          [x, y, rx, ry, oran]    icine serpilen kati suslerin bu kadari konmaz
 *   isikliDuvar     bu sutunun dogusunda duvar mantarlari isildar (isildayan bahce)
 *   bosYol          [x0, y0, x1, y1] icine dikit ve moloz serpilmez
 *   girisler        varis noktalari; ilki oyuncunun baslangic noktasidir
 *   gecitler        kapilar; `alan` [en, boy] varsa yuruyunce, yoksa E ile gecilir
 *   yerler          [x, y, ad]              adli yerler (bos yer olcusu, harita)
 *   agiz            disaridan giren gun isigi
 *
 * Uc karo tutanlar (obek, sutun, halat_inis) ve tek dikitler x = n,5'tedir: kapanan
 * karo ancak orada cizimin tam altindadir (tools/dunya/icNesneSeti.js).
 * Mum ve isildayan mantar isigini kendi verir, kristalin isigi kaynagin ayagina konur.
 * ---------------------------------------------------------------------------
 */

/* Dev kafatasinin karosu 'duvar'dir: karanlikta inin ortasina simsiyah bir golge dusururdu. */
const ISIK_GECER = { engel: 'alcak' };

export const ELLE = {
  ic_magara_1: {
    nesneler: [
      // giris yolu: biri solda, biri yolun genisledigi agizda sagda (31-35 arasi bos kalir)
      ['mum', 30.2, 95.5], ['mum', 37.3, 85.6],
      // ucurumun halat koprusu: bati ucunda kuzey kosesi kayadir, mum onun dibinde
      ['mum', 35.4, 64.8], ['mum', 47.6, 62.6],
      // avci konagi
      ['kamp_atesi', 53, 83], ['oturak_kutuk', 50.6, 82.4], ['oturak_kutuk', 55.6, 84.6], ['deri_germe', 57, 80.4],
      ['fici', 47.5, 79.6], ['fici', 49, 79.2], ['ic_cuval', 58.4, 82.5],
      // dikitli salon
      ['sutun1', 61.5, 45], ['sutun2', 79.5, 58], ['sutun3', 90.5, 47], ['sutun4', 52.5, 56],
      ['obek1', 66.5, 51], ['obek3', 74.5, 47], ['obek4', 70.5, 60.4],
      ['dikit_b1', 55.5, 48.4], ['dikit_b2', 86.5, 53], ['dikit_b3', 94.5, 51.5],
      // nehrin koprusu
      ['mum', 65, 40.8], ['mum', 70.8, 40.8], ['mum', 65, 29.6], ['mum', 70.8, 29.6],
      // yarasa galerisi
      ['sutun2', 50.5, 20], ['sutun4', 80.5, 20], ['obek2', 61.5, 22], ['obek3', 90.5, 27], ['dikit_b4', 34.5, 26],
      // asagi inen halat
      ['halat_inis', 16.5, 25], ['mum', 18.4, 25.6],
      // isildayan bahce
      ['isikmantar1', 105, 12], ['isikmantar2', 109, 9.4], ['isikmantar3', 113, 11], ['isikmantar1', 116, 15],
      ['isikmantar2', 110, 16.4], ['isikmantar3', 106, 17.6], ['isikmantar1', 113.4, 18.6],
      // orumcek oyugu, camur cukuru
      ['kemik', 109, 60], ['kemik', 88, 71],
    ],
    kaynaklar: [
      ['glowcap', 107, 14], ['glowcap', 111, 12], ['glowcap', 115, 12.6], ['glowcap', 101, 18.5], ['glowcap', 114, 17],
      ['ore_stone', 104, 60], ['ore_stone', 48, 48], ['ore_copper', 114, 60], ['ore_coal', 88, 28],
      ['ore_crystal', 101.4, 26], ['ore_crystal', 54, 11.6], ['ore_crystal', 117, 54.5],
      ['cave_mushroom', 42, 84], ['cave_mushroom', 52, 43], ['cave_mushroom', 90, 40],
      ['cave_mushroom', 62, 61], ['cave_mushroom', 36, 24], ['cave_mushroom', 14, 29],
      ['fish_spot_cave', 52.5, 36.6],
    ],
    canlilar: [
      ['mob_bat', 66, 55, 3], ['mob_bat', 84, 50, 3], ['mob_bat', 60, 17, 3], ['mob_bat', 96, 22, 3],
      ['mob_slime', 88, 67, 3], ['mob_slime', 58, 59, 2], ['mob_slime', 40, 22, 2],
      ['mob_spider', 111, 57, 2],
    ],
    aglar: [[108, 54, 44, 32, 2], [115, 58, 44, 32, 4]],
    duvarKristali: [[100, 24.6]],
    seyrek: [],
    isikliDuvar: 98,
    bosYol: [30.4, 82, 36, 104],
    girisler: [
      { ad: 'from_outside', x: 33, y: 98.5, yon: 'up' },
      { ad: 'alttan', x: 16.5, y: 27.6, yon: 'down' },
      { ad: 'catlaktan', x: 51, y: 86, yon: 'down' },
    ],
    gecitler: [
      { ad: 'cikis', x: 30, y: 102, alan: [6, 1], hedef: 'meadowbrook', varis: 'giris_ic_magara_1', etiket: 'Çık' },
      { ad: 'asagi', x: 16.5, y: 25.4, hedef: 'ic_magara_2', varis: 'ustten', etiket: 'Halatla in' },
    ],
    agiz: [33, 102],
    yerler: [
      [33, 97, 'Giriş'], [28, 76, 'Uçurum kenarı'], [53, 81, 'Avcı konağı'], [41, 65, 'Asma köprü'],
      [72, 52, 'Dikitli salon'], [88, 67, 'Çamur çukuru'], [111, 57, 'Örümcek oyuğu'], [68, 35, 'Yeraltı nehri'],
      [66, 18, 'Yarasa galerisi'], [110, 13, 'Işıldayan bahçe'], [16, 26, 'Halat'],
    ],
  },

  ic_magara_2: {
    nesneler: [
      // yukari cikan halat, ucurumun koprusu
      ['halat_cikis', 14.5, 18.4], ['mum', 16.4, 18.8], ['mum', 27.6, 17.6], ['mum', 27.6, 23], ['mum', 39.8, 17.6],
      // eski siginak: yataklar ve kitaplik kuzey duvarina dayali, raf duvarda asili
      ['ic_yatak', 10, 56], ['ic_yatak', 14, 56], ['ic_yatak', 18, 56], ['ic_kitaplik', 24, 54.6], ['ic_raf', 27.4, 53.1],
      ['ic_masa', 19, 64.5], ['ic_sandalye', 17, 65.4], ['ic_sandalye', 21, 65.4], ['kamp_atesi', 25.5, 62.6],
      ['fici', 7.6, 55], ['fici', 7.6, 69.6], ['fici', 9.2, 70], ['ic_cuval', 11, 70],
      ['mum', 23, 66.4], ['mum', 28.6, 69.6], ['kemik', 14, 66],
      // kristal teras ve inisi
      ['sutun1', 88.5, 14], ['sutun3', 106.5, 24], ['obek2', 100.5, 12], ['mum', 89, 34.2], ['mum', 95.4, 34.2],
      // orumcek yuvasi
      ['kese1', 98.5, 43], ['kese2', 100.5, 44], ['kese3', 96.5, 45], ['kese1', 104.5, 53], ['kese2', 78.5, 49],
      ['kese3', 80.5, 51], ['kemik', 94, 52], ['kemik', 86, 55], ['obek1', 76.5, 43], ['dikit_b3', 108.5, 44],
      // goletli salon
      ['sutun4', 48.5, 77], ['sutun2', 78.5, 76], ['obek3', 56.5, 73], ['obek4', 74.5, 95], ['dikit_b2', 84.5, 83],
      ['isikmantar1', 52, 90.6], ['isikmantar2', 58, 92], ['isikmantar3', 66, 93], ['isikmantar1', 72, 90.4],
      ['isikmantar2', 74, 78], ['sandal_delik', 52, 88.6],
      // dev iskelet
      ['dev_iskelet', 28, 93], ['kemik', 36, 99], ['kemik', 22, 98],
      // dikit ormani, asagi inen halat
      ['sutun1', 90.5, 98], ['dikit_b1', 102.5, 90], ['halat_inis', 117.5, 93], ['mum', 119.4, 93.6],
    ],
    kaynaklar: [
      ['ore_copper', 104, 9.6], ['ore_copper', 114, 23], ['ore_coal', 74, 52], ['ore_coal', 24, 101], ['ore_stone', 60, 58],
      ['glowcap', 55, 92], ['glowcap', 69, 92],
      ['ore_crystal', 108, 13], ['ore_crystal', 112, 19], ['ore_crystal', 92, 9.8], ['ore_crystal', 84, 22], ['ore_crystal', 21, 90],
      ['cave_mushroom', 47, 33], ['cave_mushroom', 30, 98], ['cave_mushroom', 56, 20],
      ['fish_spot_cave', 62.5, 88.6],
    ],
    canlilar: [
      ['mob_bat', 56, 19, 3], ['mob_bat', 98, 20, 3], ['mob_bat', 80, 85, 3],
      ['mob_slime', 45, 37, 2], ['mob_slime', 62, 93, 3],
      ['mob_skeleton', 20, 63, 2], ['mob_skeleton', 50, 62, 1], ['mob_skeleton', 30, 97, 2],
      ['mob_spider', 88, 46, 2], ['mob_spider', 100, 50, 1], ['mob_spider', 98, 95, 2],
    ],
    aglar: [[86, 42, 60, 44, 1], [99, 46, 72, 50, 3], [82, 52, 54, 40, 5], [104, 41, 40, 30, 7], [76, 46, 44, 32, 9]],
    duvarKristali: [[110, 14.6], [106, 11.6]],
    seyrek: [],
    girisler: [
      { ad: 'ustten', x: 14.5, y: 20.4, yon: 'down' },
      { ad: 'alttan', x: 117.5, y: 95.6, yon: 'down' },
    ],
    gecitler: [
      { ad: 'yukari', x: 14.5, y: 19, hedef: 'ic_magara_1', varis: 'alttan', etiket: 'Halata tırman' },
      { ad: 'asagi', x: 117.5, y: 93.4, hedef: 'ic_magara_3', varis: 'ustten', etiket: 'Halatla in' },
    ],
    yerler: [
      [16, 21, 'Halatın dibi'], [33, 20, 'Uçurum köprüsü'], [56, 19, 'Yosunlu galeri'], [98, 16, 'Kristal teras'],
      [90, 47, 'Örümcek yuvası'], [47, 38, 'Çamurlu geçit'], [18, 63, 'Eski sığınak'], [62, 84, 'Göletli salon'],
      [28, 95, 'Dev iskelet'], [94, 94, 'Dikit ormanı'], [117, 95, 'Halat'],
    ],
  },

  ic_magara_3: {
    nesneler: [
      // yukari cikan halat, golun uzun koprusu
      ['halat_cikis', 12.5, 46.4], ['mum', 14.4, 46.8], ['mum', 36.6, 46.6], ['mum', 36.6, 51.8], ['mum', 66.8, 46.6], ['mum', 66.8, 51.8],
      // golun bati kiyisi, mantar adasi
      ['isikmantar1', 31, 31], ['isikmantar2', 35, 29], ['isikmantar3', 34, 38], ['sutun3', 30.5, 41], ['obek2', 30.5, 58],
      ['sandal_delik', 34, 66], ['isikmantar1', 51.4, 21.6], ['isikmantar3', 55, 21],
      // buyuk salon
      ['sutun1', 82.5, 46], ['sutun2', 92.5, 45.4], ['sutun4', 112.5, 54], ['sutun3', 84.5, 62], ['sutun1', 100.5, 70],
      ['obek1', 90.5, 60], ['obek4', 96.5, 50], ['obek3', 78.5, 54], ['obek2', 108.5, 68],
      ['dikit_b1', 104.5, 57], ['dikit_b2', 80.5, 72], ['dikit_b3', 94.5, 76], ['dikit_b4', 116.5, 62],
      // kilicli teras ve basamagi
      ['kilicli_tas', 105, 17], ['mum', 102.4, 18.4], ['mum', 108, 18.4], ['mum', 96.6, 43], ['mum', 103.6, 43],
      // yasli ayinin ini
      ['dev_kafatasi', 100, 84, ISIK_GECER], ['sutun2', 114.5, 82],
      ['kemik', 94, 88], ['kemik', 106, 88], ['kemik', 98, 93], ['kemik', 88, 84],
      ['isikmantar2', 110, 96], ['isikmantar1', 96, 98], ['isikmantar3', 104, 97],
      // yuzeye cikan catlak: kayanin yuzunde, mumu onundeki zeminde
      ['catlak', 121.3, 81], ['mum', 119.9, 82.2],
    ],
    kaynaklar: [
      ['ore_copper', 114, 12], ['ore_copper', 116, 70], ['ore_stone', 88, 38], ['ore_coal', 86, 88],
      ['glowcap', 32, 33], ['glowcap', 107, 98],
      ['ore_crystal', 53.4, 20.2], ['ore_crystal', 100, 12.4], ['ore_crystal', 112, 15], ['ore_crystal', 92, 30],
      ['fish_spot_cave', 50.5, 14], ['fish_spot_cave', 66.4, 83.6],
    ],
    canlilar: [
      ['mob_bear', 100, 90, 1],
      ['mob_bat', 32, 62, 3], ['mob_bat', 76, 28, 3], ['mob_bat', 104, 62, 4],
      ['mob_slime', 33, 34, 2], ['mob_slime', 76, 84, 3],
      ['mob_spider', 88, 52, 3], ['mob_spider', 110, 48, 2], ['mob_spider', 52, 100, 1],
      ['mob_skeleton', 105, 24, 4],
    ],
    aglar: [],
    duvarKristali: [[98, 14], [110, 13], [118, 22]],
    // inin dogusu: dikitler biraz seyrek, 26 px'lik ayi aralarindan rahat gecsin (tests/magara 10.5j-k)
    seyrek: [[114, 92, 9, 10, 0.3]],
    girisler: [{ ad: 'ustten', x: 12.5, y: 48.4, yon: 'down' }],
    gecitler: [
      { ad: 'yukari', x: 12.5, y: 47, hedef: 'ic_magara_2', varis: 'alttan', etiket: 'Halata tırman' },
      { ad: 'catlak', x: 121.3, y: 81.6, hedef: 'ic_magara_1', varis: 'catlaktan', etiket: 'Çatlaktan çık' },
    ],
    yerler: [
      [15, 49, 'Halatın dibi'], [33, 35, 'Yosunlu kıyı'], [33, 64, 'Batık sandal'], [52, 49, 'Uzun köprü'],
      [53, 22, 'Mantar adası'], [76, 28, 'Kuzey kıyı'], [96, 56, 'Büyük salon'], [106, 19, 'Kılıçlı teras'],
      [76, 84, 'Çamur kıyısı'], [100, 89, 'Yaşlı Ayı\'nın ini'], [121, 82, 'Çatlak'],
    ],
  },
};
