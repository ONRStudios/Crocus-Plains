/**
 * girisAkisi.js - Giris ekraninin hesap adimlari (SADECE DOM baglantisi)
 * ---------------------------------------------------------------------------
 * Kurallar hesap.js'te: hangi adimin gorunecegini adimSec, tiklama kilidini
 * kilitliCalistir, Turkce hata metnini hataMesaji verir. Burasi onlari
 * dugmelere baglar. Dev modunda HIC calismaz (giris bugunku gibi kalir).
 * Tasarim: docs/superpowers/specs/2026-12-01-gorsel-2-hesap-design.md (bolum 6)
 * ---------------------------------------------------------------------------
 */

import { Hesap, adimSec, kilitliCalistir, TEKRAR_GONDER_SN } from './hesap.js';
import { $ } from './common.js';

const KARAKTER_ANAHTARI = 'crocus.karakter.';

function depoOku(anahtar) {
  try { return localStorage.getItem(anahtar); } catch { return null; }
}
function depoYaz(anahtar, deger) {
  try { localStorage.setItem(anahtar, deger); } catch { /* yoksay */ }
}
function depoSil(anahtar) {
  try { localStorage.removeItem(anahtar); } catch { /* yoksay */ }
}

/** Sunucunun giris kipini sorar. Ulasilamazsa dev gibi davranir (uyari yazar). */
export async function girisAyariniAl() {
  try {
    const r = await fetch('/auth-config', { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    if (j && j.mode === 'firebase' && j.firebase) return j;
  } catch (e) {
    console.warn('[giris] /auth-config okunamadi, dev girisi kullaniliyor:', e.message);
    return { mode: 'dev', firebase: null };
  }
  return { mode: 'dev', firebase: null };
}

/**
 * Firebase modu giris akisi.
 * @param {object} o
 * @param {object} o.firebase   /auth-config'teki firebase ayari
 * @param {object} o.input      oyun Input'u (metin kutusu odagi icin)
 * @param {(ayar:object)=>Promise} o.oyunaGir  main.js startGame(ayar)
 * @param {()=>boolean} o.oyundaMi
 * @param {HTMLInputElement} o.adKutusu  #name
 * @returns {{ goster:Function, baglantiKoptu:Function }}
 */
export function girisAkisiKur({ firebase, input, oyunaGir, oyundaMi, adKutusu }) {
  const hesap = new Hesap();
  const durum = { hazir: false, kullanici: undefined };

  const paneller = {
    hesap: $('#login-hesap'),
    dogrula: $('#login-dogrula'),
    karakter: $('#login-karakter'),
  };
  const yeni = $('#karakter-yeni');
  const donen = $('#karakter-donen');
  const durumSatiri = {
    hesap: $('#hesap-durum'),
    dogrula: $('#dogrula-durum'),
    'karakter-yeni': $('#login-status'),
    'karakter-donen': $('#donen-durum'),
  };
  const eposta = $('#hesap-eposta');
  const sifre = $('#hesap-sifre');
  const girisBtn = $('#hesap-giris');
  const kayitBtn = $('#hesap-kayit');
  const unuttumBtn = $('#hesap-unuttum');
  const googleBtn = $('#hesap-google');
  const tamamBtn = $('#dogrula-tamam');
  const tekrarBtn = $('#dogrula-tekrar');
  const dogrulaCikisBtn = $('#dogrula-cikis');
  const oynaBtn = $('#play');
  const yeniCikisBtn = $('#yeni-cikis');
  const donenGirBtn = $('#donen-gir');
  const donenCikisBtn = $('#donen-cikis');
  const hesapDugmeleri = [girisBtn, kayitBtn, unuttumBtn, googleBtn];

  let adim = 'yukleniyor';

  const karakterAdi = (uid) => depoOku(KARAKTER_ANAHTARI + uid);

  function mevcutAdim() {
    const k = durum.kullanici || null;
    return adimSec({
      mode: 'firebase',
      hazir: durum.hazir,
      kullanici: k,
      karakterVar: !!(k && karakterAdi(k.uid)),
    });
  }

  function durumYaz(hedef, metin) {
    durumSatiri[hedef].textContent = metin || '';
  }

  /** adimSec'in sectigi adimi gosterir; kullanici oyundayken dokunmaz. */
  function goster() {
    if (oyundaMi()) return;
    adim = mevcutAdim();
    const hesapGoster = adim === 'hesap' || adim === 'yukleniyor';
    paneller.hesap.classList.toggle('hidden', !hesapGoster);
    paneller.dogrula.classList.toggle('hidden', adim !== 'dogrula');
    paneller.karakter.classList.toggle('hidden', !adim.startsWith('karakter'));
    yeni.classList.toggle('hidden', adim !== 'karakter-yeni');
    donen.classList.toggle('hidden', adim !== 'karakter-donen');
    yeniCikisBtn.classList.remove('hidden');
    hesapDugmeleri.forEach((d) => { d.disabled = adim === 'yukleniyor'; });
    if (adim === 'yukleniyor') durumYaz('hesap', 'Giriş kiti yükleniyor...');
    else if (adim === 'hesap' && durumSatiri.hesap.textContent === 'Giriş kiti yükleniyor...') durumYaz('hesap', '');
    if (adim === 'dogrula') {
      $('#dogrula-metin').textContent = `${durum.kullanici.email || 'E-posta adresine'} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya bastıktan sonra buraya dönüp "Doğruladım"a bas.`;
    }
    if (adim === 'karakter-donen') {
      $('#donen-ad').textContent = `Hoş geldin, ${karakterAdi(durum.kullanici.uid)}`;
    }
  }

  function hataYaz(hedef, e) {
    durumYaz(hedef, (e && e.message) || 'Bir şeyler ters gitti.');
  }

  /* ---- Tekrar gonder: TEKRAR_GONDER_SN boyunca kapali, uzerinde geri sayim ---- */
  let sayac = null;
  function tekrarSayaciBaslat() {
    if (sayac) clearInterval(sayac);
    let kalan = TEKRAR_GONDER_SN;
    tekrarBtn.disabled = true;
    tekrarBtn.textContent = `Tekrar gönder (${kalan})`;
    sayac = setInterval(() => {
      kalan -= 1;
      if (kalan <= 0) {
        clearInterval(sayac);
        sayac = null;
        tekrarBtn.disabled = false;
        tekrarBtn.textContent = 'Tekrar gönder';
      } else {
        tekrarBtn.textContent = `Tekrar gönder (${kalan})`;
      }
    }, 1000);
  }

  /* ---- Hesap adimi ---- */
  async function girisYap() {
    durumYaz('hesap', '');
    try { await hesap.girisYap(eposta.value.trim(), sifre.value); } catch (e) { hataYaz('hesap', e); }
  }
  async function kayitOl() {
    durumYaz('hesap', '');
    try {
      await hesap.kayitOl(eposta.value.trim(), sifre.value);
      return true;
    } catch (e) { hataYaz('hesap', e); return false; }
  }
  async function sifreUnuttum() {
    durumYaz('hesap', '');
    try { durumYaz('hesap', await hesap.sifreSifirla(eposta.value.trim())); } catch (e) { hataYaz('hesap', e); }
  }
  async function googleGiris() {
    durumYaz('hesap', '');
    try { await hesap.googleIleGiris(); } catch (e) { hataYaz('hesap', e); }
  }

  /* ---- Dogrula adimi ---- */
  async function dogruladim() {
    durumYaz('dogrula', '');
    try {
      // Firebase'in reload'u onAuthStateChanged'i tetiklemez: adimi DONUS DEGERINE gore degistir.
      if (await hesap.dogrulandiMi()) {
        if (durum.kullanici) durum.kullanici = { ...durum.kullanici, dogrulandi: true };
        goster();
      } else {
        durumYaz('dogrula', 'Henüz doğrulanmamış görünüyor.');
      }
    } catch (e) { hataYaz('dogrula', e); }
  }
  async function tekrarGonder() {
    durumYaz('dogrula', '');
    try {
      await hesap.dogrulamaGonder();
      durumYaz('dogrula', 'Doğrulama bağlantısı tekrar gönderildi.');
      return true;
    } catch (e) { hataYaz('dogrula', e); return false; }
  }

  /* ---- Cikis ---- */
  async function cikis(hedef) {
    try { await hesap.cikis(); } catch (e) { hataYaz(hedef, e); }
  }

  /* ---- Oyuna gir ---- */
  async function girYeni() {
    const hedef = 'karakter-yeni';
    await oyunaGir({
      durum: durumSatiri[hedef],
      hello: async () => ({ token: await hesap.belge(), name: adKutusu.value.trim() }),
      adGerekli: true,
      hata: (e) => hataIsle(e, hedef),
      basarili: basariliGiris,
    });
  }
  async function girDonen() {
    const hedef = 'karakter-donen';
    await oyunaGir({
      durum: durumSatiri[hedef],
      hello: async () => ({ token: await hesap.belge() }),
      adGerekli: false,
      hata: (e) => hataIsle(e, hedef),
      basarili: basariliGiris,
    });
  }
  function basariliGiris(welcome) {
    if (durum.kullanici) depoYaz(KARAKTER_ANAHTARI + durum.kullanici.uid, welcome.you.name);
  }
  /** Sunucu hata kodlarini ilgili adima baglar. */
  function hataIsle(e, hedef) {
    if (e && e.code === 'need_character') {
      // Bu cihazdaki "karakter var" notu yanlisti: yeni karakter adimina don.
      if (durum.kullanici) depoSil(KARAKTER_ANAHTARI + durum.kullanici.uid);
      goster();
      durumYaz('karakter-yeni', e.message);
    } else if (e && e.code === 'auth_failed') {
      // Oturum kullanilamaz: hesap adimina don, sunucunun sebebi orada gorunsun.
      durum.kullanici = null;
      goster();
      durumYaz('hesap', e.message || 'Giriş yapılamadı.');
      hesap.cikis().catch(() => { /* zaten cikis yapilmis olabilir */ });
    } else if (e && e.code === 'name_taken') {
      durumYaz(hedef, 'Bu ad alınmış.');
    } else {
      durumYaz(hedef, (e && e.message) || 'Bağlantı kurulamadı.');
    }
  }

  /* ---- Dugme baglari (hepsi kilitliCalistir icinden) ---- */
  const bagla = (dugme, kilitler, fn, sonra) => {
    dugme.addEventListener('click', () => {
      kilitliCalistir(kilitler, fn).then((sonuc) => { if (sonra) sonra(sonuc); });
    });
  };
  bagla(girisBtn, hesapDugmeleri, girisYap);
  bagla(kayitBtn, hesapDugmeleri, kayitOl, (basarili) => { if (basarili) tekrarSayaciBaslat(); });
  bagla(unuttumBtn, hesapDugmeleri, sifreUnuttum);
  bagla(googleBtn, hesapDugmeleri, googleGiris);
  bagla(tamamBtn, [tamamBtn, dogrulaCikisBtn], dogruladim);
  bagla(tekrarBtn, [tekrarBtn], tekrarGonder, (basarili) => { if (basarili) tekrarSayaciBaslat(); });
  bagla(dogrulaCikisBtn, [tamamBtn, tekrarBtn, dogrulaCikisBtn], () => cikis('dogrula'));
  bagla(oynaBtn, [oynaBtn, yeniCikisBtn], girYeni);
  bagla(yeniCikisBtn, [oynaBtn, yeniCikisBtn], () => cikis('karakter-yeni'));
  bagla(donenGirBtn, [donenGirBtn, donenCikisBtn], girDonen);
  bagla(donenCikisBtn, [donenGirBtn, donenCikisBtn], () => cikis('karakter-donen'));

  /* ---- Metin kutulari: oyun tuslari yazmayi bozmasin; Enter giris yapar ---- */
  for (const kutu of [eposta, sifre]) {
    kutu.addEventListener('focus', () => input.setTextFocus(true));
    kutu.addEventListener('blur', () => input.setTextFocus(false));
    kutu.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') girisBtn.click();
    });
  }

  /* ---- Baslat ---- */
  // Firebase kipinde karakter paneli, hesap adimi belli olana kadar gorunmesin (goster gizler).
  goster();

  hesap.onDegisti((k) => {
    durum.kullanici = k;
    durum.hazir = true;
    if (oyundaMi()) return;
    goster();
  });
  hesap.kur(firebase).then(() => {
    // Firebase henuz bildirmediyse (nadir) hesap adimini ac.
    if (!durum.hazir) { durum.hazir = true; durum.kullanici = null; goster(); }
  }).catch((e) => {
    durum.hazir = true;
    durum.kullanici = null;
    goster();
    hataYaz('hesap', e);
  });

  return {
    goster,
    /** Baglanti koptu: adimSec'in sectigi adima don, durum satirina haber yaz. */
    baglantiKoptu() {
      goster();
      durumYaz(adim === 'yukleniyor' ? 'hesap' : adim, 'Bağlantı koptu. Tekrar girebilirsin.');
    },
  };
}
