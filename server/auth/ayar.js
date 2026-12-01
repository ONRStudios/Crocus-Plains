/**
 * server/auth/ayar.js
 * ---------------------------------------------------------------------------
 * GIRIS MODU AYARI
 *
 * Iki mod var:
 *   dev      isim yaz gir (sadece test / yerel)
 *   firebase e-posta + Firebase (internete acik sunucu icin)
 *
 * Oncelik: ortam degiskeni > config/server.config.json.
 *   AUTH_MODE, FIREBASE_PROJECT_ID, FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN,
 *   FIREBASE_APP_ID, FIREBASE_TEST_KEYS
 *
 * Hatali ayarda Turkce mesajli Error firlatir; index.js bunu yazip cikar.
 * ---------------------------------------------------------------------------
 */

const MODLAR = ['dev', 'firebase'];
const YEREL_HOSTLAR = ['127.0.0.1', 'localhost', '::1'];

/**
 * @returns {{ mode: 'dev'|'firebase',
 *             firebase: { projectId: string, apiKey: string, authDomain: string, appId: string },
 *             testAnahtarDosyasi: string|null,
 *             uyarilar: string[] }}
 */
export function kimlikAyari(config, env, host) {
  const auth = (config && config.auth) || {};
  const fbCfg = auth.firebase || {};
  const mode = String(env.AUTH_MODE || auth.mode || 'dev');

  if (!MODLAR.includes(mode)) {
    throw new Error(`Bilinmeyen giriş modu: "${mode}". Geçerli değerler: dev, firebase (AUTH_MODE ya da config/server.config.json içindeki auth.mode).`);
  }

  const firebase = {
    projectId: String(env.FIREBASE_PROJECT_ID || fbCfg.projectId || ''),
    apiKey: String(env.FIREBASE_API_KEY || fbCfg.apiKey || ''),
    authDomain: String(env.FIREBASE_AUTH_DOMAIN || fbCfg.authDomain || ''),
    appId: String(env.FIREBASE_APP_ID || fbCfg.appId || ''),
  };

  if (mode === 'firebase' && !firebase.projectId) {
    throw new Error('Giriş modu "firebase" ama projectId boş. config/server.config.json içindeki auth.firebase.projectId alanını ya da FIREBASE_PROJECT_ID ortam değişkenini doldur. Ayrıntı: docs/DEPLOYMENT.md');
  }

  const yerel = YEREL_HOSTLAR.includes(host);
  const uyarilar = [];
  let testAnahtarDosyasi = null;

  if (mode === 'dev' && !yerel) {
    uyarilar.push(`Giriş modu "dev" ve sunucu dışarıya açık (${host}): isim yazan HERKES istediği hesaba girebilir. İnternete açacaksan modu "firebase" yap (docs/DEPLOYMENT.md).`);
  }

  /* Bos web ayari sunucuyu DURDURMAZ (test sunucusu ve tasarim-hesap bilerek
   * bos calisir) ama tarayicida giris kiti kurulamaz: operator bilsin. */
  const bosAlanlar = mode === 'firebase' ? ['apiKey', 'authDomain', 'appId'].filter((a) => !firebase[a]) : [];
  if (bosAlanlar.length) {
    uyarilar.push(`Giriş modu "firebase" ama ${bosAlanlar.join(', ')} boş: tarayıcıda giriş çalışmaz. config/server.config.json içindeki auth.firebase alanlarını ya da FIREBASE_API_KEY / FIREBASE_AUTH_DOMAIN / FIREBASE_APP_ID ortam değişkenlerini doldur (docs/DEPLOYMENT.md 2.8).`);
  }

  if (mode === 'firebase' && env.FIREBASE_TEST_KEYS) {
    if (!yerel) {
      throw new Error(`FIREBASE_TEST_KEYS sadece yerel makinede (127.0.0.1, localhost, ::1) kullanılabilir; sunucu şu an "${host}" adresini dinliyor. Test anahtarı dışarıya açık sunucuda kimlik doğrulamayı delerdi.`);
    }
    testAnahtarDosyasi = String(env.FIREBASE_TEST_KEYS);
    uyarilar.push(`TEST ANAHTARI AÇIK: belgeler gerçek Google anahtarları yerine ${testAnahtarDosyasi} dosyasındaki test anahtarıyla doğrulanıyor. Sadece test içindir.`);
  }

  return { mode, firebase, testAnahtarDosyasi, uyarilar };
}

/** Tarayiciya giden kismi. Gizli/dahili hicbir alan icermez. */
export function istemciAyari(kimlik) {
  if (kimlik.mode !== 'firebase') return { mode: kimlik.mode, firebase: null };
  const { apiKey, authDomain, projectId, appId } = kimlik.firebase;
  return { mode: kimlik.mode, firebase: { apiKey, authDomain, projectId, appId } };
}
