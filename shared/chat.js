/**
 * shared/chat.js
 * ---------------------------------------------------------------------------
 * SOHBET KANALLARI  (BLOK U)
 *
 * Kanal tanimlari BURADA, tek yerde: sunucu kimin duyacagina bunlarla karar
 * verir, istemci ayni tablodan rengi ve menuyu kurar. Iki tarafta iki ayri
 * liste olsaydi biri degisip digeri kalirdi - bu projede en pahali hatalar
 * hep "ayni bilgi iki yerde" seklinde geldi.
 * ---------------------------------------------------------------------------
 */

/**
 * PROXIMITY YARICAPI.
 *
 * Gorunen alan ekran genisliginin ucte biri kadar dunya pikseli (renderer
 * pixelScale = 3 x dpr, tuval de dpr kadar buyuk). 1920 genisliginde bir
 * pencerede bu 640x360 px, kosegeni ~734.
 *
 * 1024 SECILDI cunku:
 *   - gorunen genisligin ~1.6 kati: konustugun kisi ekrandan cikinca bile
 *     bir sure duyulur (kullanicinin istegi "ekrandan buyuk olsun"),
 *   - tam IKI CHUNK (2 x 512) - okunakli bir sayi,
 *   - oyuncunun ilgi alani (AoI) 3x3 chunk = 1536 px, yani bu yaricap onun
 *     ICINDE kaliyor: GORMEDIGIN birini duymuyorsun.
 */
export const PROXIMITY_RADIUS = 1024;

/** /world spam kalkani - saniye. */
export const WORLD_COOLDOWN_SEC = 15;

/**
 * KANALLAR. `cmd` sohbete yazilan komut, `color` istemcideki renk.
 * `scope` sunucunun kime yollayacagini soyler:
 *   near  - ayni sahnede, PROXIMITY_RADIUS icinde
 *   scene - ayni sahnedeki herkes
 *   world - sunucudaki herkes
 *   one   - tek kisi
 */
export const CHANNELS = {
  local:   { cmd: null,      ad: 'Yakin',   scope: 'near',  color: '#f0e6d2' },
  zone:    { cmd: '/z',      ad: 'Bolge',   scope: 'scene', color: '#7ec8f0' },
  world:   { cmd: '/world',  ad: 'Dunya',   scope: 'world', color: '#e2ba4c' },
  whisper: { cmd: '/w',      ad: 'Fisilti', scope: 'one',   color: '#c68ee0' },
  system:  { cmd: null,      ad: 'Sistem',  scope: 'scene', color: '#b3a68f' },
};

/** Sohbete yazilabilen kanallar (sistem oyuncunun yazacagi bir sey degil). */
export const YAZILABILIR = ['local', 'zone', 'world', 'whisper'];

/**
 * Yazilan satiri kanala ve metne ayirir.
 *
 * Komut yoksa PROXIMITY - varsayilan konusma bicimi budur, oyuncunun her
 * cumlenin basina bir sey yazmasi gerekmesin.
 *
 * @returns { channel, text, hedef } - hedef sadece fisiltida dolu.
 *          Gecersizse { hata } doner.
 */
export function parseChat(satir) {
  const s = String(satir ?? '').trim();
  if (!s) return { hata: 'bos' };
  if (s[0] !== '/') return { channel: 'local', text: s, hedef: null };

  const bosluk = s.indexOf(' ');
  const komut = (bosluk < 0 ? s : s.slice(0, bosluk)).toLowerCase();
  const kalan = bosluk < 0 ? '' : s.slice(bosluk + 1).trim();

  const giris = Object.entries(CHANNELS).find(([, c]) => c.cmd === komut);
  if (!giris) return { hata: `Bilinmeyen komut: ${komut}` };
  const [channel] = giris;

  if (channel === 'whisper') {
    /* /w Ahmet merhaba  ->  hedef "Ahmet", metin "merhaba" */
    if (!kalan) return { hata: 'Kime? Ornek: /w Ahmet merhaba' };
    const ikinci = kalan.indexOf(' ');
    if (ikinci < 0) return { hata: 'Ne diyeceksin? Ornek: /w Ahmet merhaba' };
    const hedef = kalan.slice(0, ikinci).trim();
    const metin = kalan.slice(ikinci + 1).trim();
    if (!hedef || !metin) return { hata: 'Ornek: /w Ahmet merhaba' };
    return { channel, text: metin, hedef };
  }

  if (!kalan) return { hata: 'Ne diyeceksin?' };
  return { channel, text: kalan, hedef: null };
}
