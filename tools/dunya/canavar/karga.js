/**
 * tools/dunya/canavar/karga.js
 * ---------------------------------------------------------------------------
 * KARGA (mob_crow) - yalniz veri: palet ve harf izgaralari. Kurallar ve cizim
 * tools/dunya/canavar/sayfa.js'te (izgaralar anahatsiz; kontur INK ekler).
 *
 * K6: siyah-mavi govde (koyu lacivert, sirtta ve kanatta mavi parilti), kalin sari gaga, koyu
 * gozde beyaz parlama. Serceden (tools/dunya/canli.js serce, 9x8, kahverengi, 1 px gaga) uzak
 * dursun: daha iri, koyu, gagasi iki satir kalin. Cim ve toprak yolda anahat ve acik parilti
 * pikselleri okutur. ON VE ARKA GORUNUSU YOK (kullanici karari): karga hep yandan durur,
 * dikine giderken son baktigi yani korur (mobs.json sideOnly; testler 4.3-4.5, mobs 26b-26e).
 * Cizim olcusu anahat dahil (duran): 12x9.
 * K3: kare 0 = 2 duruyor (birebir ayni); 1 ve 3 sekme: govde 2 px yukarida, bacaklar altina
 * geriye toplanmis - en alt satir duranin 2 px ustunde (test 4.2); 3'te kanatlar sirttan
 * 1 px kalkar. Golge ayri PNG, yerde kalir.
 * Hucre 16x12 (K1 hedefi): sekme karelerinin anahati satir 1'de - hucre siki.
 * ---------------------------------------------------------------------------
 */

/* K ana govde, D govde golgesi (karin, kuyruk alti), S mavi parilti (sirt, kanat), H parilti
 * isigi, B gaga, b gaga golgesi, W goz parlamasi, l bacak, x kapali goz (les). */
const palet = {
  K: '#30344a', D: '#20222f', S: '#465479', H: '#7b90c0',
  B: '#f6c63e', b: '#c99128', W: '#ffffff', l: '#6c6678', x: '#8b93ae',
};

/* Kare izgarasi: govde (5 satir) + bacak (2 satir) + sekme payi (2 satir) = 9 satir; 10
 * eninde (gaga dahil). */
const YAN_EN = 10;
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

export const karga = {
  ad: 'crow',
  hucre: { en: 16, boy: 12 },
  palet,
  belge: [
    'karga (Meadowbrook): siyah-mavi govde, sirtta mavi parilti, kalin sari gaga, gozde',
    '  beyaz parlama; on ve arka gorunusu yok, dort satir da yandan (asagi = yukari = sag)',
    'kareler: 0 = 2 duruyor (birebir ayni); 1 ve 3 sekme, govde 2 px yukarida, bacaklar',
    '  altina toplanmis; 3\'te kanatlar 1 px acik - golge yerde kalir',
    'les: sirt ustu, ayaklar yukarida, goz kapali cizgi',
  ],
  gorunus: {
    yan: kareler(YAN_EN, YAN_GOVDE, YAN_KANAT, YAN_BACAK, YAN_TOPLU),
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
