/**
 * tools/dunya/canavar/karga.js
 * ---------------------------------------------------------------------------
 * KARGA (mob_crow) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * K6: siyah-mavi govde (koyu lacivert, sirtta ve kanatta mavi parilti), kalin sari gaga, koyu
 * gozde beyaz parlama. Serceden (tools/dunya/canli.js serce, 9x8, kahverengi, 1 px gaga) uzak
 * dursun: daha iri, koyu, gagasi iki satir kalin. Cim ve toprak yolda anahat ve acik parilti
 * pikselleri okutur. Gaga asagi ve yan bakista var, yukari bakista (sirt) yok (test 4.3).
 * Cizim olcusu anahat dahil (duran): yan 12x9, on/arka 9x9 (kare 3'te kanatlar acik: 11x9).
 * K3: kare 0 = 2 duruyor (birebir ayni); 1 ve 3 sekme: govde 2 px yukarida, bacaklar altina
 * toplanmis (yan bakista geriye, on/arka bakista sarkik ve bitisik) - en alt satir duranin
 * 2 px ustunde (test 4.2); 3'te kanatlar 1 px acik (yan bakista sirttan kalkar, on/arka
 * bakista yanlara tasar). Golge ayri PNG, yerde kalir.
 * Hucre 16x12 (K1 hedefi): sekme karelerinin anahati satir 1'de - hucre siki.
 * ---------------------------------------------------------------------------
 */

/* K ana govde, D govde golgesi (karin, kuyruk alti), S mavi parilti (sirt, kanat), H parilti
 * isigi, B gaga, b gaga golgesi, W goz parlamasi, l bacak, x kapali goz (les). */
const palet = {
  K: '#30344a', D: '#20222f', S: '#465479', H: '#7b90c0',
  B: '#f6c63e', b: '#c99128', W: '#ffffff', l: '#6c6678', x: '#8b93ae',
};

/* Kare izgarasi: govde (5 satir) + bacak (2 satir) + sekme payi (2 satir) = 9 satir. Yan
 * izgara 10 eninde (gaga dahil); on/arka izgara 9 eninde (govde 7, kare 3'te kanatlar 1 px
 * tasar). */
const YAN_EN = 10, ON_EN = 9;
const bos = (en) => '.'.repeat(en);
/** Dort kare: 0 = 2 duran (ustte 2 bos satir), 1 ve 3 sekme (ayni govde 2 px yukarida,
 * bacaklar toplu, altta 2 bos satir; 3'te kanatli govde). */
const kareler = (en, govde, kanatli, bacak, toplu) => {
  const duran = [bos(en), bos(en), ...govde, ...bacak];
  return [duran, [...govde, ...toplu, bos(en), bos(en)], duran, [...kanatli, ...toplu, bos(en), bos(en)]];
};

/* YAN (saga bakar; sol bunun aynasi): capraz durus - kafa sag ustte, kuyruk sol altta kama;
 * gaga iki satir (ust BB, alt b), goz gagadan bir piksel geride. */
const YAN_GOVDE = [
  '.....KKK..',
  '....KKWKBB',
  '...SKKKKb.',
  '.SSHSKKKD.',
  'SSSSSDDD..',
];
/* Kanatlar 1 px acik: kanat sirttan kalkar (ust satirda kanat ucu). */
const YAN_KANAT = [
  '..SS.KKK..',
  '.SHSKKWKBB',
  '.SSSKKKKb.',
  '..SHSKKKD.',
  'SSSSSDDD..',
];
const YAN_BACAK = ['.....l.l..', '....ll.ll.'];        // duran: dik bacak, parmaklar onde
const YAN_TOPLU = ['....l.l...', '...l.l....'];        // sekme: bacaklar geriye toplanmis

/* ASAGI (yuz bize): yuvarlak kafa, gozler gaganin iki yaninda, gaga ortada asagi iner. */
const ON_GOVDE = [
  '...SHK...',
  '..KWBWK..',
  '.SKKbKKS.',
  '.SKKKKKS.',
  '..DKKKD..',
];
const ON_KANAT = [
  '...SHK...',
  'S.KWBWK.S',
  'SSKKbKKSS',
  '.SKKKKKS.',
  '..DKKKD..',
];
/* YUKARI (sirt bize): ense ve omuzlarda parilti, kanat uclari kuyrukta birlesir, kuyruk
 * bacaklarin arasindan asagi iner. Gaga ve goz yok. */
const ARKA_GOVDE = [
  '...KKK...',
  '..KSSSK..',
  '.SHKKKHS.',
  '.SSKKKSS.',
  '..SSKSS..',
];
const ARKA_KANAT = [
  '...KKK...',
  'S.KSSSK.S',
  'SSHKKKHSS',
  '.SSKKKSS.',
  '..SSKSS..',
];
const ON_BACAK = ['...l.l...', '..l...l..'];           // duran: ayaklar yana acik
const ON_TOPLU = ['...l.l...', '...l.l...'];           // sekme: sarkik, bitisik
const ARKA_BACAK = ['...lKl...', '..l.K.l..'];         // kuyruk ortada
const ARKA_TOPLU = ['...lKl...', '...lKl...'];

export const karga = {
  ad: 'crow',
  hucre: { en: 16, boy: 12 },
  palet,
  belge: [
    'karga (Meadowbrook): siyah-mavi govde, sirtta mavi parilti, kalin sari gaga, gozde',
    '  beyaz parlama; gaga asagi ve yan bakista, yukari bakista (sirt) yok',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 sekme, govde 2 px yukarida, bacaklar',
    '  altina toplanmis; 3\'te kanatlar 1 px acik - golge yerde kalir',
    'les: sirt ustu, ayaklar yukarida, goz kapali cizgi',
  ],
  gorunus: {
    asagi: kareler(ON_EN, ON_GOVDE, ON_KANAT, ON_BACAK, ON_TOPLU),
    yan: kareler(YAN_EN, YAN_GOVDE, YAN_KANAT, YAN_BACAK, YAN_TOPLU),
    yukari: kareler(ON_EN, ARKA_GOVDE, ARKA_KANAT, ARKA_BACAK, ARKA_TOPLU),
  },
  // LES: sirt ustu yatmis, karin (D) yukarida, iki kaskati ayak farkli boyda yukari, sagda
  // kafa: kapali goz cizgisi (xx) ve gaga
  olu: [
    '..l.l.......',
    '...l...l.l..',
    '...l....l...',
    '..DDDDDDDKK.',
    'SKKKKKKKKxxB',
    '.SSHSSSSSKbB',
  ],
  golge: { en: 8, boy: 3 },
};
