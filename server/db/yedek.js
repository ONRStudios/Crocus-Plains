/**
 * server/db/yedek.js
 * ---------------------------------------------------------------------------
 * VERITABANI YEDEGI - acilistaki gecis (gecis.js) ve yonetim araci ortak kullanir.
 *
 * Dosyayi kopyalamak yetmez: son degisiklikler ana dosyada degil "-wal"
 * dosyasinda olabilir. VACUUM INTO ikisini birden okur ve tek, tutarli bir
 * veritabani yazar; sunucu acikken de calisir. Acik bir islemin (tx) icinde
 * calismaz.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * @param db     acik DatabaseSync
 * @param dosya  veritabani dosyasi; yedek onun yanina, adinin sonuna eklenerek yazilir
 * @returns yedegin tam yolu. Alinamazsa hata firlatir ve yarim dosya birakmaz; ayni adda dosya varsa ona dokunmaz.
 */
export function yedekAl(db, dosya, etiket) {
  const damga = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const hedef = path.resolve(`${dosya}.${etiket}-${damga}.bak`);
  try {
    fs.closeSync(fs.openSync(hedef, 'wx'));          // adi once biz alalim; VACUUM INTO bos dosyaya yazar
    db.prepare('VACUUM INTO ?').run(hedef);
    // SQLite bu dosyanin diske indigini beklemez; cagiran birazdan asil kaydi degistirecek
    const f = fs.openSync(hedef, 'r+');
    try { fs.fsyncSync(f); } finally { fs.closeSync(f); }
  } catch (e) {
    // Var olan dosya bizim degil, silinmez ('wx' de SQLite da "already exists" der)
    if (/already exists/.test(e.message)) throw new Error(`Yedek alınamadı: ${hedef} zaten var.`, { cause: e });
    try { fs.rmSync(hedef, { force: true }); } catch { /* yarim dosya silinemedi: asil sebep e */ }
    throw new Error(`Yedek alınamadı: ${hedef}\n  ${e.message}`, { cause: e });
  }
  return hedef;
}
