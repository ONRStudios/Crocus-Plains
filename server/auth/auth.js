/**
 * server/auth/auth.js
 * ---------------------------------------------------------------------------
 * KIMLIK DOGRULAMA
 *
 * mode = "dev"
 *   Oyuncu bir takma ad yazar, hesap otomatik acilir. Sadece kendi agin /
 *   arkadaslarinla test icin. Sifre yok, dogrulama yok.
 *
 * mode = "firebase"
 *   Firebase sadece KIMLIK icindir (e-posta + sifre ya da Google). Tarayici
 *   bir kimlik belgesi (ID token) alir ve HELLO mesajinda yollar; sunucu
 *   belgeyi kendisi dogrular (server/auth/firebaseBelge.js, ag disinda tek
 *   istek: Google'in acik anahtarlari). Oyun verisi hep sunucunun SQLite
 *   dosyasinda kalir. Dogrulanmamis belge ile oyuna girilemez.
 *   Ayar: docs/DEPLOYMENT.md
 * ---------------------------------------------------------------------------
 */
import { MAX_NAME_LEN } from '../../shared/constants.js';
import { belgeDogrula } from './firebaseBelge.js';

const NAME_RE = /^[\p{L}\p{N} _.-]{2,16}$/u;

export function sanitizeName(raw) {
  const s = String(raw ?? '').trim().slice(0, MAX_NAME_LEN);
  if (!NAME_RE.test(s)) return null;
  return s;
}

/**
 * HELLO mesajindaki kimlik bilgisini dogrular.
 * @param kimlik  server/index.js'te kurulan { mode, firebase, anahtarBul, ... }
 * @returns { provider, uid, email, displayName, name } veya hata firlatir.
 *          Hata `gecici === true` ise (anahtar cekilemedi, belge suresi dolmus)
 *          session.js bunu ERR.AUTH_TEMPORARY olarak yollar; digerleri AUTH_FAILED.
 *          name: temiz oyuncu adi; firebase modunda null olabilir (karakter
 *          henuz yok ve ad yazilmamis/gecersiz).
 */
export async function authenticate(hello, kimlik) {
  if (kimlik.mode === 'dev') {
    const name = sanitizeName(hello?.name);
    if (!name) {
      throw new Error('Geçersiz isim. 2-16 karakter, harf/rakam/boşluk kullan.');
    }
    return { provider: 'dev', uid: name.toLowerCase(), email: null, displayName: name, name };
  }

  if (kimlik.mode === 'firebase') {
    if (!hello?.token || typeof hello.token !== 'string') throw new Error('Giriş belgesi eksik.');
    const id = await belgeDogrula(hello.token, {
      projectId: kimlik.firebase.projectId,
      anahtarBul: kimlik.anahtarBul,
    });
    return {
      provider: 'firebase', uid: id.uid, email: id.email, displayName: null,
      name: sanitizeName(hello.name),
    };
  }

  throw new Error(`Bilinmeyen auth modu: ${kimlik.mode}`);
}
