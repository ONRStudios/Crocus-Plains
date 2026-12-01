/**
 * server/auth/firebaseBelge.js
 * ---------------------------------------------------------------------------
 * FIREBASE KIMLIK BELGESINI SUNUCU KENDISI DOGRULAR
 *
 * Istemci Firebase'den bir ID token (JWT, RS256) alir ve bize gonderir.
 * Kim olduguna burada karar verilir; hicbir npm paketi kullanilmaz, sadece
 * Node'un yerlesik `crypto` modulu. Siralama onemli:
 *   bicim/alg -> anahtar (kid) -> IMZA -> ancak ondan sonra govdeye guven.
 *
 * Guvenlik kurallari:
 *   - alg SADECE RS256 (none / HS256 / baska algoritma reddedilir; anahtar
 *     karisikligi saldirisi yok, cunku alg'e gore anahtar secilmez).
 *   - Imza govde okunmadan once dogrulanir (govde sadece JSON'a cevrilir).
 *   - Disariya sadece Turkce mesajli Error sizar.
 *   - Tekrar denenince gecebilecek hatalar (anahtar cekilemedi, belge suresi
 *     dolmus) `gecici = true` tasir; session.js bunu ERR.AUTH_TEMPORARY yapar.
 *     Ayrim Turkce metne bakarak YAPILMAZ.
 * ---------------------------------------------------------------------------
 */
import crypto from 'node:crypto';

export const GOOGLE_ANAHTAR_ADRESI =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
export const SAAT_PAYI_SN = 120;

const VARSAYILAN_ONBELLEK_SN = 3600;
const BILINMEYEN_KID_ARALIGI_MS = 60 * 1000;
const BASARISIZ_CEKME_BEKLEME_MS = 30 * 1000; // onbellek yokken cekme basarisizsa bu sure ag yok
const CEKME_ZAMAN_ASIMI_MS = 5000;

const MSG_BOZUK = 'Giriş belgesi bozuk.';
const MSG_TANINMADI = 'Giriş belgesi tanınmadı.';
const MSG_GECERSIZ = 'Giriş belgesi geçersiz.';
const MSG_OYUN = 'Giriş belgesi bu oyuna ait değil.';
const MSG_SURE = 'Oturumun süresi dolmuş, tekrar giriş yap.';
const MSG_EPOSTA = 'E-posta adresin henüz doğrulanmadı.';
const MSG_DOGRULANAMIYOR = 'Giriş şu an doğrulanamıyor, biraz sonra dene.';

const sayi = (x) => typeof x === 'number' && Number.isFinite(x);

/** Istemcinin belgeyi yenileyip tekrar deneyebilecegi hata (oturumu kapatmaz). */
function geciciHata(mesaj) {
  const e = new Error(mesaj);
  e.gecici = true;
  return e;
}

function jsonNesne(b64) {
  try {
    const v = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} token
 * @param {{ projectId: string, anahtarBul: (kid: string) => Promise<import('node:crypto').KeyObject|null>, simdiMs?: number }} secenek
 * @returns {Promise<{ uid: string, email: string|null, saglayici: string|null }>}
 */
export async function belgeDogrula(token, { projectId, anahtarBul, simdiMs = Date.now() }) {
  // 1) bicim ve algoritma
  if (typeof token !== 'string') throw new Error(MSG_BOZUK);
  const parcalar = token.split('.');
  if (parcalar.length !== 3 || !parcalar[0] || !parcalar[1] || !parcalar[2]) throw new Error(MSG_BOZUK);
  const [h64, p64, s64] = parcalar;
  const baslik = jsonNesne(h64);
  const govde = jsonNesne(p64);
  if (!baslik || !govde || baslik.alg !== 'RS256' || typeof baslik.kid !== 'string' || !baslik.kid) {
    throw new Error(MSG_BOZUK);
  }

  // 2) anahtar
  let anahtar;
  try {
    anahtar = await anahtarBul(baslik.kid);
  } catch {
    throw geciciHata(MSG_DOGRULANAMIYOR);
  }
  if (!anahtar) throw new Error(MSG_TANINMADI);

  // 3) imza (govdeye guvenmeden once)
  let imzaTamam = false;
  try {
    imzaTamam = anahtar.asymmetricKeyType === 'rsa'
      && crypto.verify('RSA-SHA256', Buffer.from(`${h64}.${p64}`), anahtar, Buffer.from(s64, 'base64url'));
  } catch {
    imzaTamam = false;
  }
  if (!imzaTamam) throw new Error(MSG_GECERSIZ);

  // 4) kime ait
  if (govde.aud !== projectId || govde.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error(MSG_OYUN);
  }

  // 5) sure ve zamanlar (saat payi iki yone de SAAT_PAYI_SN)
  const simdi = Math.floor(simdiMs / 1000);
  if (!sayi(govde.exp) || !sayi(govde.iat)) throw new Error(MSG_GECERSIZ);
  if (govde.exp < simdi - SAAT_PAYI_SN) {
    /* Firebase kiti belgeyi suresi dolmadan kendisi yeniler; suresi gecmis belge
     * cogu zaman sunucu saatinin ileri kaydigini gosterir. */
    console.warn(`Uyarı: sunucu saati ${simdi - govde.exp} sn ileride olabilir (belgenin süresi geçmiş görünüyor).`);
    throw geciciHata(MSG_SURE);
  }
  if (govde.iat > simdi + SAAT_PAYI_SN) {
    console.warn(`Uyarı: sunucu saati ${govde.iat - simdi} sn geride olabilir (belgenin düzenlenme zamanı gelecekte).`);
    throw new Error(MSG_GECERSIZ);
  }
  if (govde.auth_time !== undefined && (!sayi(govde.auth_time) || govde.auth_time > simdi + SAAT_PAYI_SN)) {
    throw new Error(MSG_GECERSIZ);
  }

  // 6) kullanici
  if (typeof govde.sub !== 'string' || !govde.sub || govde.sub.length > 128) throw new Error(MSG_GECERSIZ);
  if (govde.email_verified !== true) throw new Error(MSG_EPOSTA);

  const fb = govde.firebase && typeof govde.firebase === 'object' ? govde.firebase : {};
  return {
    uid: govde.sub,
    email: typeof govde.email === 'string' ? govde.email : null,
    saglayici: typeof fb.sign_in_provider === 'string' ? fb.sign_in_provider : null,
  };
}

/** PEM sertifika ya da PEM acik anahtar -> KeyObject */
export function anahtarCevir(pem) {
  if (String(pem).includes('BEGIN CERTIFICATE')) return new crypto.X509Certificate(pem).publicKey;
  return crypto.createPublicKey(pem);
}

/** Sabit kid -> PEM haritasi (testler ve test anahtari dosyasi icin). */
export function sabitAnahtarKaynagi(harita) {
  const anahtarlar = new Map();
  for (const [kid, pem] of Object.entries(harita || {})) anahtarlar.set(kid, anahtarCevir(pem));
  return async (kid) => anahtarlar.get(kid) || null;
}

function maxAgeSn(basliklar) {
  const m = /max-age=(\d+)/i.exec((basliklar && basliklar.get && basliklar.get('cache-control')) || '');
  return m ? Number(m[1]) : VARSAYILAN_ONBELLEK_SN;
}

/**
 * Google'in herkese acik sertifikalarini onbellekli getirir.
 *  - Onbellekteki kid taze oldukca ag kullanilmaz.
 *  - Bilinmeyen kid en cok 60 sn'de bir yeniden cekmeyi tetikler.
 *  - Es zamanli sorgular tek cekmeyi paylasir.
 *  - Cekme hatasinda eski anahtarlar kullanilir; hic yoksa Turkce hata.
 *  - Her basarisiz cekme operatore BIR kez sebebiyle yazilir (uyar). Siklik
 *    zaten 30 sn / 60 sn beklemeleriyle sinirli.
 */
export function googleAnahtarKaynagi({
  fetchFn = fetch, simdi = Date.now, adres = GOOGLE_ANAHTAR_ADRESI, uyar = console.warn,
} = {}) {
  let anahtarlar = null;      // Map kid -> KeyObject
  let gecerliyseMs = 0;       // onbellek bu ana kadar taze
  let sonCekmeMs = -Infinity;
  let yolda = null;
  let beklemeBitisMs = 0;     // onbellek yokken basarisiz cekmeden sonra

  async function cek() {
    const t = simdi();
    sonCekmeMs = t;
    try {
      const res = await fetchFn(adres, { signal: AbortSignal.timeout(CEKME_ZAMAN_ASIMI_MS) });
      if (!res || res.status !== 200) throw new Error(`HTTP ${res ? res.status : 'yanit yok'}`);
      const veri = await res.json();
      const yeni = new Map();
      for (const [kid, pem] of Object.entries(veri || {})) {
        try { yeni.set(kid, anahtarCevir(pem)); } catch { /* bozuk kaydi atla */ }
      }
      if (yeni.size === 0) throw new Error('anahtar yok');
      anahtarlar = yeni;
      gecerliyseMs = t + maxAgeSn(res.headers) * 1000;
    } catch (e) {
      const bitis = simdi(); // sure cekmenin SONUNDAN sayilir
      /* Sebep operatore: ag hatasi (Windows'ta antivirus HTTPS taramasi sertifika
       * hatasi verebilir - alt sebep e.cause'ta), HTTP durumu ya da bos yanit. */
      const neden = [e && e.message, e && e.cause && e.cause.message].filter(Boolean).join(': ') || String(e);
      uyar(`Uyarı: Google giriş anahtarları alınamadı (${neden}). ${anahtarlar
        ? 'Eldeki eski anahtarlarla devam ediliyor.'
        : 'Elde anahtar yok: girişler "Giriş şu an doğrulanamıyor" ile reddediliyor.'} Adres: ${adres}`);
      if (!anahtarlar) {
        beklemeBitisMs = bitis + BASARISIZ_CEKME_BEKLEME_MS;
        throw geciciHata(MSG_DOGRULANAMIYOR);
      }
      gecerliyseMs = bitis + BILINMEYEN_KID_ARALIGI_MS; // eskiyi kullan, hemen tekrar yorma
    }
  }

  function cekPaylasimli() {
    if (!yolda) yolda = cek().finally(() => { yolda = null; });
    return yolda;
  }

  return async function bul(kid) {
    const t = simdi();
    const taze = anahtarlar && t < gecerliyseMs;
    if (taze && anahtarlar.has(kid)) return anahtarlar.get(kid); // baskasinin cekmesini beklemez
    if (yolda) {
      await yolda;
      return (anahtarlar && anahtarlar.get(kid)) || null;
    }
    if (!anahtarlar && t < beklemeBitisMs) throw geciciHata(MSG_DOGRULANAMIYOR);
    const cekmeGerek = !anahtarlar || !taze || t - sonCekmeMs >= BILINMEYEN_KID_ARALIGI_MS;
    if (cekmeGerek) await cekPaylasimli();
    return (anahtarlar && anahtarlar.get(kid)) || null;
  };
}
