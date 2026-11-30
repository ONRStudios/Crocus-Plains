/**
 * server/auth/auth.js
 * ---------------------------------------------------------------------------
 * KIMLIK DOGRULAMA
 *
 * Aşama 1 (su an): mode = "dev"
 *   Oyuncu bir takma ad yazar, hesap otomatik acilir. Sadece kendi agin /
 *   arkadaslarinla test icin. Sifre yok, dogrulama yok.
 *
 * Aşama 2 (hedef): mode = "firebase"
 *   Google hesabiyla giris. Tarayici Firebase Auth ile ID Token alir, HELLO
 *   mesajinda gonderir, sunucu bu tokeni DOGRULAR. Dogrulanmamis token ile
 *   oyuna girilemez.
 *
 *   Etkinlestirmek icin:
 *     1) npm install firebase-admin
 *     2) config/server.config.json -> auth.mode = "firebase",
 *        auth.firebase.projectId = "<proje-kimligin>"
 *     3) Servis hesabi anahtarini GOOGLE_APPLICATION_CREDENTIALS ile ver
 *     4) Asagidaki verifyFirebaseToken icindeki TODO'yu ac
 * ---------------------------------------------------------------------------
 */
import { MAX_NAME_LEN } from '../../shared/constants.js';

const NAME_RE = /^[\p{L}\p{N} _.-]{2,16}$/u;

export function sanitizeName(raw) {
  const s = String(raw ?? '').trim().slice(0, MAX_NAME_LEN);
  if (!NAME_RE.test(s)) return null;
  return s;
}

let firebaseAdmin = null;

async function verifyFirebaseToken(idToken, config) {
  if (!firebaseAdmin) {
    try {
      // TODO (Aşama 2): firebase-admin kurulunca bu satir calisir.
      const mod = await import('firebase-admin/app');
      const authMod = await import('firebase-admin/auth');
      const app = mod.getApps().length ? mod.getApp() : mod.initializeApp({ projectId: config.firebase.projectId });
      firebaseAdmin = authMod.getAuth(app);
    } catch {
      throw new Error(
        'Firebase modu seçili ama "firebase-admin" kurulu değil.\n' +
        '  npm install firebase-admin\n' +
        '  ve config/server.config.json -> auth.firebase.projectId doldur.'
      );
    }
  }
  const decoded = await firebaseAdmin.verifyIdToken(idToken);
  return {
    provider: 'google',
    uid: decoded.uid,
    email: decoded.email ?? null,
    displayName: decoded.name ?? null,
  };
}

/**
 * HELLO mesajindaki kimlik bilgisini dogrular.
 * @returns { provider, uid, email, displayName } veya hata firlatir
 */
export async function authenticate(hello, config) {
  const mode = config.auth?.mode ?? 'dev';

  if (mode === 'dev') {
    const name = sanitizeName(hello?.name);
    if (!name) {
      throw new Error('Geçersiz isim. 2-16 karakter, harf/rakam/boşluk kullan.');
    }
    return { provider: 'dev', uid: name.toLowerCase(), email: null, displayName: name, name };
  }

  if (mode === 'firebase') {
    if (!hello?.token) throw new Error('Google giriş tokeni eksik.');
    const id = await verifyFirebaseToken(hello.token, config.auth);
    const name = sanitizeName(hello.name) || sanitizeName(id.displayName) || `Gezgin${id.uid.slice(0, 4)}`;
    return { ...id, name };
  }

  throw new Error(`Bilinmeyen auth modu: ${mode}`);
}
