/**
 * server/db/gecis.js
 * ---------------------------------------------------------------------------
 * BUYUK MEADOWBROOK'A GECIS - eski kayitlarin bir kez tasinmasi
 *
 * Kucuk kasaba (64x48 karo) buyuk haritanin icinde, KAYMA kadar otede durur.
 * Kayitli konumlar ve kesif sisi kucuk haritanin koordinatlarini tasir;
 * tasinmazsa oyuncu haritanin kuzeybati kosesinde, kirda uyanir.
 *
 * KAYIT ESKI MI? Isaret degil veritabaninin kendisi soyler: market_stalls her
 * acilista haritadan tazelenen tezgah yerini tutar (loadStalls). Tezgahlar
 * hala eski yerdeyse kayit eski haritanindir. Boylece eski surume donup gelen
 * de tasinir, bir kez gecmis olan bir daha kaymaz. Bu yuzden loadStalls'tan
 * ONCE cagrilir.
 *
 * YALNIZ BIZ: dosyayi baska bir surec kullaniyorsa baslamaz (tekBaglantiOlmali).
 *
 * YARIDA KALIRSA: once yedek, sonra butun degisiklik tek islemde. Tasinmis
 * konum ve sis taninir (eski haritanin disinda, yeni boyda), is tekrar
 * baslarsa ikinci kez kaymaz.
 *
 * KAYMA ve ESKI yalniz bu gecise aittir; tests/gecis.test.mjs iki haritanin
 * kapilarindan yeniden hesaplar.
 * ---------------------------------------------------------------------------
 */
import { getDb, prep, tx, tekBaglantiOlmali } from './database.js';
import { setWorldState, stallsOfScene } from './repositories.js';
import { yedekAl } from './yedek.js';
import { TILE_SIZE } from '../../shared/constants.js';
import { sisOlcusu, fogGridSize, fogIndexAt, encodeFog, decodeFog } from '../../shared/fog.js';

const SAHNE = 'meadowbrook';
/** world_state anahtari: { at }. Yalniz ilk giris mesaji icin; isi baslatan ya da durduran bu degildir. */
export const GECIS_NOTU = 'gecis:buyuk-meadowbrook';

/** Eski kasabanin buyuk haritadaki yeri (karo). */
export const KAYMA = { x: 546, y: 112 };
/** Eski kasabanin olcusu ve sis hucresinin kenari (karo). */
export const ESKI = { en: 64, boy: 48, sisHucre: 4 };
/** Ondan onceki (Aralik 2026) kare haritanin kenari (karo). Oradaki yerlerin yeni haritada karsiligi yok. */
const DAHA_ESKI = 128;

/** Tezgahlar eski haritalarin alaninda mi? Yeni haritadaki yerleri ikisinin de disinda. */
function eskiKayitMi(harita) {
  const adlar = new Set((harita.objectLayers?.stalls || []).map((o) => (o.name || '').trim()));
  const hepsi = stallsOfScene(SAHNE);
  // Haritadan kalkmis tezgahin satiri silinmez, yeri de tazelenmez: haritadakiler varsa yalniz onlara bak
  const haritadaki = hepsi.filter((t) => adlar.has(t.stall_key));
  const bakilan = haritadaki.length ? haritadaki : hepsi;
  if (bakilan.length) return bakilan.some((t) => t.tile_x < DAHA_ESKI && t.tile_y < DAHA_ESKI);
  // Tezgah satiri hic yok: kasabada karakter varsa pazardan onceki surumun kaydi, yoksa bos veritabani
  return !!prep('SELECT 1 FROM characters WHERE scene_id = ? LIMIT 1').get(SAHNE);
}

/** Eski boydaki maskeyi buyuk haritaya tasir. Eski boyda degilse, bozuksa ya da bossa null. */
function sisiKaydir(maske, izgara, hucre) {
  const eski = fogGridSize(ESKI.en, ESKI.boy, ESKI.sisHucre);
  const px = (h, kayma) => ((h + 0.5) * ESKI.sisHucre + kayma) * TILE_SIZE;      // hucrenin merkez karosu
  const acik = [...decodeFog(maske, eski.w * eski.h)]
    .map((i) => fogIndexAt(px(i % eski.w, KAYMA.x), px(Math.floor(i / eski.w), KAYMA.y), TILE_SIZE, izgara, hucre));
  return acik.length ? encodeFog(acik, izgara.w * izgara.h) : null;
}

/**
 * Eski haritanin kayitlarini buyuk haritaya tasir. Dosyayi baskasi kullaniyorsa,
 * yedek alinamazsa ya da tasima hata verirse firlatir, kayitlar degismez;
 * yedek alindiysa hatanin `yedek` alani yolunu tasir.
 * @param dosya  veritabani dosyasi (yedek yanina yazilir)
 * @returns null: kayit eski haritanin degil. Yoksa { konum, baslangic, sis, yedek }:
 *          kayan, baslangica konan karakter ve tasinan sis sayisi; yedek null ise tasinacak satir yoktu
 */
export function buyukHaritayaGec({ dosya, world, content, simdi = Date.now() }) {
  const sahne = world.scenes.get(SAHNE);
  // Yuklu harita buyuk degilse (sahne kaydi geri alinmis) kaydirmak herkesi harita disina atardi
  if (!sahne || sahne.map.width < KAYMA.x + ESKI.en || sahne.map.height < KAYMA.y + ESKI.boy) return null;
  if (!eskiKayitMi(sahne.map)) return null;
  // Baska portta acik kalmis eski sunucu, tasinan konumlarin ustune 30 saniyede bir eskilerini yazardi
  tekBaglantiOlmali();

  const { hucre } = sisOlcusu(content.scenes[SAHNE]);
  const izgara = fogGridSize(sahne.map.width, sahne.map.height, hucre);
  const sisler = prep('SELECT character_id, cells FROM map_explored WHERE scene_id = ?').all(SAHNE)
    .map((r) => ({ kim: r.character_id, maske: sisiKaydir(r.cells, izgara, hucre) }))
    .filter((s) => s.maske);
  const dahaEskiPx = DAHA_ESKI * TILE_SIZE;
  const tasinacak = sisler.length
    || prep('SELECT 1 FROM characters WHERE scene_id = ? AND x < ? AND y < ? LIMIT 1').get(SAHNE, dahaEskiPx, dahaEskiPx);

  const sonuc = { konum: 0, baslangic: 0, sis: 0, yedek: null };
  if (tasinacak) sonuc.yedek = yedekAl(getDb(), dosya, 'gecis');
  try {
    tx(() => {
      /* updated_at'e DOKUNULMAZ: ilk giris mesaji ona bakar (gecisMesajlari).
       * Sira: kayanlar artik ikinci kosulun disinda. */
      sonuc.konum = Number(prep(`UPDATE characters SET x = x + ?, y = y + ?
                                 WHERE scene_id = ? AND x >= 0 AND y >= 0 AND x < ? AND y < ?`)
        .run(KAYMA.x * TILE_SIZE, KAYMA.y * TILE_SIZE, SAHNE, ESKI.en * TILE_SIZE, ESKI.boy * TILE_SIZE).changes);
      sonuc.baslangic = Number(prep('UPDATE characters SET x = ?, y = ? WHERE scene_id = ? AND x < ? AND y < ?')
        .run(sahne.startPoint.x, sahne.startPoint.y, SAHNE, dahaEskiPx, dahaEskiPx).changes);
      const sisYaz = prep('UPDATE map_explored SET cells = ? WHERE character_id = ? AND scene_id = ?');
      for (const s of sisler) sonuc.sis += Number(sisYaz.run(s.maske, s.kim, SAHNE).changes);
      setWorldState(GECIS_NOTU, { at: simdi });
    });
  } catch (e) {
    e.yedek = sonuc.yedek;
    throw e;
  }
  return sonuc;
}

/**
 * Giriste gosterilecek satirlar: gecisten beri ilk kez giren karaktere bir
 * satir. Karakter kaydedilince updated_at ilerler, satir bir daha cikmaz.
 * @param gecis  world_state'teki not ({ at }) ya da null
 */
export function gecisMesajlari(karakter, gecis, yeniMi) {
  if (yeniMi || !(karakter.updated_at < gecis?.at)) return [];
  return ['Meadowbrook büyüdü! Haritaya bakmak için M tuşuna bas.'];
}
