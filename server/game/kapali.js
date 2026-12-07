/**
 * server/game/kapali.js
 * ---------------------------------------------------------------------------
 * KAPALI SAHNELERIN SAATLERI
 *
 * Kapali bir sahne (data/scenes.json "kapali": true) yuklenmez; oyuncular
 * orada arazi kullanamaz. Bu surede kira ve yikinti saatleri islemesin diye
 * kapanis ani damgalanir (world_state "kapali_since:<sahne>", ms). Sahne
 * yeniden acilinca saatler kapali gecen sure kadar ileri alinir ve damga
 * silinir: sahipli parseller ayni anda yikintiya dusmez.
 *
 * Acilista, world.load()'dan sonra ve loadPlots'tan once bir kez cagrilir.
 * ---------------------------------------------------------------------------
 */
import { getWorldState, setWorldState, deleteWorldState, shiftPlotTimes } from '../db/repositories.js';
import { tx } from '../db/database.js';

export function kapaliSaatleriniIsle(content, now = Date.now()) {
  const damgalanan = [];
  const telafi = [];
  for (const sahne of content.sceneListTum) {
    const anahtar = `kapali_since:${sahne.id}`;
    const damga = getWorldState(anahtar);
    if (content.kapaliSahneler.has(sahne.id)) {
      if (damga === null) {
        setWorldState(anahtar, now);
        damgalanan.push(sahne.id);
      }
    } else if (damga !== null) {
      const ms = Math.max(0, now - damga);
      // Tek islem: ikisi arasinda surec olurse ayni sure ikinci kez eklenmesin
      const satir = tx(() => {
        const n = shiftPlotTimes(sahne.id, ms);
        deleteWorldState(anahtar);
        return n;
      });
      telafi.push({ sceneId: sahne.id, ms, satir });
    }
  }
  return { damgalanan, telafi };
}
