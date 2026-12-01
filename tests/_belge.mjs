/**
 * Test yardimcisi: sahte Firebase kimlik belgesi uretir (ag yok).
 * hesap.test.mjs ve sunucu uctan uca testi kullanir.
 */
import crypto from 'node:crypto';

export function anahtarCiftiUret() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { ozelAnahtar: privateKey, acikPem: publicKey.export({ type: 'spki', format: 'pem' }) };
}

/** Standart gecerli govde. `ek` alanlari ezer/ekler (zamanlar saniye cinsinden). */
export function standartGovde(projectId, ek = {}) {
  const simdi = Math.floor(Date.now() / 1000);
  return {
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'uid-1',
    email: 'a@b.c',
    email_verified: true,
    iat: simdi - 10,
    auth_time: simdi - 10,
    exp: simdi + 3600,
    firebase: { sign_in_provider: 'password' },
    ...ek,
  };
}

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

/** Compact JWT. RS256 disindaki alg icin de o basliklı bir belge uretir (saldiri testleri). */
export function imzala(govde, { kid = 'k1', alg = 'RS256', ozelAnahtar } = {}) {
  const veri = `${b64({ alg, typ: 'JWT', kid })}.${b64(govde)}`;
  let imza = '';
  if (alg === 'RS256') imza = crypto.sign('RSA-SHA256', Buffer.from(veri), ozelAnahtar).toString('base64url');
  else if (alg !== 'none') imza = crypto.createHmac('sha256', 'gizli').update(veri).digest('base64url');
  return `${veri}.${imza}`;
}
