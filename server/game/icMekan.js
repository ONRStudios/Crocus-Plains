/**
 * server/game/icMekan.js
 * ---------------------------------------------------------------------------
 * IC MEKAN ALANLARI (data/scenes.json)
 *
 *   karanlik : true / false  true: hep gece sayilir; "indoorLight" ve "tint" ister
 *   tint     : [r, g, b]     karartmanin sabit rengi
 *   disari   : { sahne, giris }  bu yerin acik dunyadaki karsiligi
 * ---------------------------------------------------------------------------
 */

/** Sahnenin acik dunyadaki noktasi { scene, x, y }; yoksa null. */
export function disariNoktasi(world, scene) {
  const d = scene?.def?.disari;
  if (!d) return null;
  const dis = world?.scenes.get(d.sahne);
  const giris = dis?.map.findEntry(d.giris);
  return giris ? { scene: dis, x: giris.x, y: giris.y } : null;
}

const renkMi = (t) => Array.isArray(t) && t.length === 3 && t.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);

/** Butun sahneler yuklendikten sonra: bozuk ic mekan taniminda sunucu acilmaz. */
export function icMekanDogrula(world) {
  const err = [];
  for (const { id, def } of world.scenes.values()) {
    const yer = `data/scenes.json: sahne "${id}"`;
    if (def.karanlik !== undefined && typeof def.karanlik !== 'boolean') {
      err.push(`${yer} "karanlik" alanı ${JSON.stringify(def.karanlik)} geçersiz - tırnaksız true ya da false yazın`);
    }
    if (def.karanlik && typeof def.indoorLight !== 'number') {
      err.push(`${yer} "karanlik" ama "indoorLight" alanı yok - sahneye "indoorLight": 0.06 gibi bir sayı yazın`);
    }
    if ((def.karanlik || def.tint !== undefined) && !renkMi(def.tint)) {
      err.push(`${yer} "tint" alanı ${def.tint === undefined ? 'yok, "karanlik" sahne onu ister' : 'bozuk'} - 0-255 arası üç tam sayı yazın, örneğin "tint": [6, 7, 12]`);
    }
    if (!def.disari) continue;
    const { sahne, giris } = def.disari;
    const dis = world.scenes.get(sahne);
    if (!dis || dis.indoor) {
      err.push(`${yer} "disari.sahne" alanı "${sahne ?? ''}" geçersiz - açık bir dış sahnenin id'sini yazın (kapalı sahne ya da iç mekân olmaz)`);
    } else if (!dis.map.findEntry(giris)) {
      err.push(`${yer} "disari.giris" alanı "${giris ?? ''}": "${sahne}" haritasında böyle bir varış noktası yok - oradaki bir giriş noktasının adını yazın`);
    }
  }
  if (err.length) throw new Error(`İÇ MEKÂN DOĞRULAMA HATASI (${err.length}):\n  - ${err.join('\n  - ')}`);
}
