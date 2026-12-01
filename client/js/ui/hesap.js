/**
 * hesap.js - Istemci hesap modulu (Firebase Auth sarmalayicisi)
 * ---------------------------------------------------------------------------
 * Firebase'in kendi JS SDK'si (gstatic'ten, sabit surum) giris, kayit, e-posta
 * dogrulama, sifre sifirlama ve Google girisini yapar; bu modul onu sarar,
 * hata kodlarini Turkceye cevirir ve sunucuya verilecek kimlik belgesini
 * (ID token) saglar. Tasarim: docs/superpowers/specs/2026-12-01-gorsel-2-hesap-design.md
 *
 * Saf modul: ust seviyede window/document/localStorage'a DOKUNMAZ, Node'da da
 * import edilir. SDK "kit" olarak enjekte edilir; verilmezse gstatic'ten yuklenir.
 * ---------------------------------------------------------------------------
 */

export const FIREBASE_SURUM = '13.4.0';
export const TEKRAR_GONDER_SN = 30;
export const SIFIRLAMA_MESAJI = 'Bu adres kayıtlıysa sıfırlama bağlantısı gönderildi.';

const GENEL_HATA = 'Giriş yapılamadı. Biraz sonra tekrar dene.';
const KIT_HATASI = 'Giriş kiti yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.';
const GOOGLE_KAPALI = 'Google ile giriş henüz açık değil.';
const AYAR_HATASI = 'Giriş ayarları eksik ya da yanlış. Sunucu yöneticisine haber ver.';
const YANLIS_SIFRE = 'E-posta ya da şifre yanlış.';
const YARIDA = 'Google girişi yarıda kaldı.';

export const HATA_METINLERI = {
  'auth/invalid-credential': YANLIS_SIFRE,
  'auth/wrong-password': YANLIS_SIFRE,
  'auth/user-not-found': YANLIS_SIFRE,
  'auth/invalid-email': 'Geçerli bir e-posta adresi yaz.',
  'auth/email-already-in-use': 'Bu e-posta zaten kayıtlı. Giriş yapmayı dene.',
  'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
  'auth/missing-password': 'Şifreni yaz.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.',
  'auth/network-request-failed': "İnternet bağlantısı yok ya da Firebase'e ulaşılamıyor.",
  'auth/popup-blocked': 'Tarayıcı açılır pencereyi engelledi. İzin verip tekrar dene.',
  'auth/popup-closed-by-user': YARIDA,
  'auth/cancelled-popup-request': YARIDA,
  'auth/unauthorized-domain': 'Google ile giriş bu adreste açık değil.',
  'auth/user-disabled': 'Bu hesap kapatılmış.',
  'auth/invalid-api-key': AYAR_HATASI,
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': AYAR_HATASI,
  'auth/operation-not-allowed': 'Bu giriş yöntemi henüz açık değil.',
};

/** Hata nesnesi (ya da kod metni) -> Turkce mesaj. Bilinmeyen -> genel mesaj. */
export function hataMesaji(h) {
  const kod = typeof h === 'string' ? h : (h && h.code);
  return (typeof kod === 'string' && Object.prototype.hasOwnProperty.call(HATA_METINLERI, kod))
    ? HATA_METINLERI[kod] : GENEL_HATA;
}

/** Giris ekraninin hangi adimda oldugunu secer (saf; kit'e bakmaz). */
export function adimSec({ mode, hazir, kullanici, karakterVar }) {
  if (mode === 'dev') return 'karakter-yeni';
  if (!hazir) return 'yukleniyor';
  if (!kullanici) return 'hesap';
  if (!kullanici.dogrulandi) return 'dogrula';
  return karakterVar ? 'karakter-donen' : 'karakter-yeni';
}

/**
 * Dugmeleri fn bitene kadar kilitler. Dugmelerden biri zaten kilitliyse (ikinci
 * esizamanli tiklama) fn'i cagirmadan hemen doner.
 */
export async function kilitliCalistir(dugmeler, fn) {
  if (dugmeler.some((d) => d.disabled)) return undefined;
  const onceki = dugmeler.map((d) => d.disabled);
  dugmeler.forEach((d) => { d.disabled = true; });
  try {
    return await fn();
  } finally {
    dugmeler.forEach((d, i) => { d.disabled = onceki[i]; });
  }
}

/** Varsayilan kit yukleyici: iki gstatic modulunu yukleyip tek nesnede birlestirir. */
async function varsayilanKitYukle(surum) {
  const taban = `https://www.gstatic.com/firebasejs/${surum}`;
  const [uygulama, kimlik] = await Promise.all([
    import(`${taban}/firebase-app.js`),
    import(`${taban}/firebase-auth.js`),
  ]);
  return { ...uygulama, ...kimlik };
}

function sar(e, mesaj) {
  const yeni = new Error(mesaj !== undefined ? mesaj : hataMesaji(e));
  yeni.code = e && e.code;
  return yeni;
}

export class Hesap {
  constructor({ kitYukle } = {}) {
    this._kitYukle = kitYukle || varsayilanKitYukle;
    this._kit = null;
    this._auth = null;
    this._dinleyiciler = [];
    this._son = undefined; // son bildirilen durum (undefined = henuz yok)
  }

  async kur(firebaseAyar) {
    let kit;
    try {
      kit = await this._kitYukle(FIREBASE_SURUM);
    } catch (e) {
      throw sar(e, KIT_HATASI);
    }
    try {
      const { apiKey, authDomain, projectId, appId } = firebaseAyar;
      const uygulama = kit.initializeApp({ apiKey, authDomain, projectId, appId });
      const auth = kit.getAuth(uygulama);
      auth.languageCode = 'tr';
      await kit.setPersistence(auth, kit.browserLocalPersistence);
      this._kit = kit;
      this._auth = auth;
      kit.onAuthStateChanged(auth, (u) => {
        this._son = u ? { uid: u.uid, email: u.email, dogrulandi: u.emailVerified === true } : null;
        for (const fn of this._dinleyiciler) fn(this._son);
      });
    } catch (e) {
      throw sar(e);
    }
  }

  onDegisti(fn) {
    this._dinleyiciler.push(fn);
    if (this._son !== undefined) fn(this._son);
  }

  async _calistir(is) {
    if (!this._kit) throw sar(null);
    try {
      return await is(this._kit, this._auth);
    } catch (e) {
      throw sar(e);
    }
  }

  girisYap(eposta, sifre) {
    return this._calistir(async (k, a) => { await k.signInWithEmailAndPassword(a, eposta, sifre); });
  }

  kayitOl(eposta, sifre) {
    return this._calistir(async (k, a) => {
      const sonuc = await k.createUserWithEmailAndPassword(a, eposta, sifre);
      await k.sendEmailVerification(sonuc.user);
    });
  }

  async googleIleGiris() {
    if (!this._kit) throw sar(null);
    try {
      await this._kit.signInWithPopup(this._auth, new this._kit.GoogleAuthProvider());
    } catch (e) {
      throw sar(e, e && e.code === 'auth/operation-not-allowed' ? GOOGLE_KAPALI : undefined);
    }
  }

  dogrulamaGonder() {
    return this._calistir(async (k, a) => { await k.sendEmailVerification(a.currentUser); });
  }

  /** Dogrulama baglantisina basildiktan sonra belgeyi yenileyip durumu soyler. */
  dogrulandiMi() {
    return this._calistir(async (k, a) => {
      const u = a.currentUser;
      if (!u) return false;
      await k.reload(u);
      await u.getIdToken(true); // emailVerified iddiasi yeni belgeye girsin
      return u.emailVerified === true;
    });
  }

  /** Adres kayitli olsun olmasin ayni cevabi verir (hesap sizdirmaz). */
  async sifreSifirla(eposta) {
    if (!this._kit) throw sar(null);
    try {
      await this._kit.sendPasswordResetEmail(this._auth, eposta);
    } catch (e) {
      if (!e || e.code !== 'auth/user-not-found') throw sar(e);
    }
    return SIFIRLAMA_MESAJI;
  }

  /** Sunucuya gidecek kimlik belgesi; SDK suresi dolmaya yakinsa kendisi yeniler. */
  belge() {
    return this._calistir(async (k, a) => {
      if (!a.currentUser) throw new Error('no user');
      return a.currentUser.getIdToken();
    });
  }

  cikis() {
    return this._calistir(async (k, a) => { await k.signOut(a); });
  }
}
