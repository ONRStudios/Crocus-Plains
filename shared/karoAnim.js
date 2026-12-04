/**
 * shared/karoAnim.js
 * ---------------------------------------------------------------------------
 * HAREKETLI KARO MANTIGI (istemci cizimi ve test ortak kullanir).
 *
 * Bir karedeki (hucre) katmanlardan biri animasyonluysa o hucrenin TUM
 * katmanlari canli cizilir: saydam kare alttaki pisirilmis kareyi gostermez,
 * alttaki animasyon ustteki katmani ortmez.
 *
 * ts = { firstgid, animations }; animations[local] = { frames, sureler, toplamMs }
 * ---------------------------------------------------------------------------
 */

/** Zamana gore hangi kare? Kareler farkli surelerde olabilir. */
export function kareIndex(anim, timeMs) {
  let t = timeMs % anim.toplamMs;
  for (let i = 0; i < anim.sureler.length; i++) {
    t -= anim.sureler[i];
    if (t < 0) return i;
  }
  return 0;
}

/** Katmanlardan herhangi birinin i. karesindeki karo animasyonlu mu? */
export function canliHucre(layers, i, tilesetFor) {
  for (const layer of layers) {
    const gid = layer.data[i];
    if (!gid) continue;
    const ts = tilesetFor(gid);
    if (ts?.animations?.[gid - ts.firstgid]) return true;
  }
  return false;
}

/** Hucrenin cizim yigini, alttan uste; animasyonlu karo o anki karesiyle. */
export function hucreYigini(layers, i, tilesetFor, timeMs) {
  const out = [];
  for (const layer of layers) {
    const gid = layer.data[i];
    if (!gid) continue;
    const ts = tilesetFor(gid);
    if (!ts) continue;
    let local = gid - ts.firstgid;
    const anim = ts.animations?.[local];
    if (anim) local = anim.frames[kareIndex(anim, timeMs)];
    out.push({ ts, local, opacity: layer.opacity ?? 1 });
  }
  return out;
}
