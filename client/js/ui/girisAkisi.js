/**
 * girisAkisi.js - Giris ekraninin hesap adimlari (SADECE DOM baglantisi)
 * ---------------------------------------------------------------------------
 * Kurallar hesap.js'te: hangi adimin gorunecegini adimSec, tiklama kilidini
 * kilitliCalistir, Turkce hata metnini hataMesaji verir. Burasi onlari
 * dugmelere baglar. Dev modunda HIC calismaz (giris bugunku gibi kalir).
 * Tasarim: docs/superpowers/specs/2026-12-01-gorsel-2-hesap-design.md (bolum 6)
 * ---------------------------------------------------------------------------
 */

import { Hesap, adimSec, kilitliCalistir, girisHatasiKarari, TEKRAR_GONDER_SN } from './hesap.js';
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
  /* Oyun bir kez acilip baglanti koptuysa sayfa "kirli": Hud/Panels kurulu, eski
   * dinleyiciler bagli. Tekrar girmek sayfayi yeniler (hatirlanan oturum
   * karakter-donen adimina duser), ikinci Hud kurulmaz. */
  let koptu = false;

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
    // Geri sayim sadece Dogrula adiminda yasar (baska hesap eski sayaci gormesin)
    if (adim !== 'dogrula') tekrarSayaciDurdur();
    if (adim === 'dogrula') {
      const kime = durum.kullanici.email ? `${durum.kullanici.email} adresine` : 'E-posta adresine';
      $('#dogrula-metin').textContent = `${kime} bir doğrulama bağlantısı gönderdik. Bağlantıya bastıktan sonra buraya dönüp "Doğruladım"a bas.`;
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
  /** Sayaci durdurur, dugmeyi ilk haline getirir (adim degisti ya da cikis). */
  function tekrarSayaciDurdur() {
    if (sayac) clearInterval(sayac);
    sayac = null;
    tekrarBtn.disabled = false;
    tekrarBtn.textContent = 'Tekrar gönder';
  }

  /* ---- Hesap adimi (ortak bilgisayar: basarili giris/kayittan sonra sifre kutuda kalmaz) ---- */
  async function girisYap() {
    durumYaz('hesap', '');
    try {
      await hesap.girisYap(eposta.value.trim(), sifre.value);
      sifre.value = '';
    } catch (e) { hataYaz('hesap', e); }
  }
  async function kayitOl() {
    durumYaz('hesap', '');
    try {
      await hesap.kayitOl(eposta.value.trim(), sifre.value);
      sifre.value = '';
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

  /* ---- Cikis (ortak bilgisayar: sifre ve eski mesajlar ekranda kalmaz) ---- */
  async function cikis(hedef) {
    sifre.value = '';
    durumYaz('hesap', '');
    durumYaz('dogrula', '');
    try { await hesap.cikis(); } catch (e) { hataYaz(hedef, e); }
  }

  /* ---- Oyuna gir ----
   * Sunucunun reddine ne yapilacagini girisHatasiKarari (hesap.js) secer; burasi
   * sadece uygular. auth_temporary (sunucu dolu, anahtar cekilemedi, belge suresi
   * dolmus) ilk seferde belge ZORLA yenilenip bir kez daha denenir; oturum kapanmaz. */
  async function gir(hedef) {
    if (koptu) { location.reload(); return; }
    const adGerekli = hedef === 'karakter-yeni';
    for (let deneme = 1; ; deneme++) {
      let hata = null;
      await oyunaGir({
        durum: durumSatiri[hedef],
        hello: async () => {
          const token = await hesap.belge({ zorla: deneme > 1 });
          return adGerekli ? { token, name: adKutusu.value.trim() } : { token };
        },
        adGerekli,
        hata: (e) => { hata = e || new Error('Bağlantı kurulamadı.'); },
        basarili: basariliGiris,
      });
      if (!hata) return;                                  // oyuna girildi (ya da ad kisa uyarisi yazildi)
      const karar = girisHatasiKarari(hata.code, deneme);
      if (karar !== 'tekrar-dene') { karariUygula(karar, hata, hedef); return; }
    }
  }
  function basariliGiris(welcome) {
    if (durum.kullanici) depoYaz(KARAKTER_ANAHTARI + durum.kullanici.uid, welcome.you.name);
  }
  /** girisHatasiKarari'nin kararini ekrana uygular. */
  function karariUygula(karar, e, hedef) {
    const mesaj = e.message || 'Bağlantı kurulamadı.';
    if (karar === 'karakter-yeni') {
      // Bu cihazdaki "karakter var" notu yanlisti: yeni karakter adimina don.
      if (durum.kullanici) depoSil(KARAKTER_ANAHTARI + durum.kullanici.uid);
      goster();
      durumYaz('karakter-yeni', mesaj);
    } else if (karar === 'cikis') {
      // Kalici ret: hesap adimina don, sunucunun sebebi orada gorunsun.
      durum.kullanici = null;
      sifre.value = '';
      durumYaz('dogrula', '');
      goster();
      durumYaz('hesap', mesaj);
      hesap.cikis().catch(() => { /* zaten cikis yapilmis olabilir */ });
    } else if (karar === 'ad-alinmis') {
      durumYaz(hedef, 'Bu ad alınmış.');
    } else {
      // 'goster': oturum acik kalir, mesaj adimSec'in sectigi adimda
      goster();
      durumYaz(adim === 'yukleniyor' ? 'hesap' : adim, mesaj);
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
  /* Cikis kilidinde tekrarBtn YOK: geri sayim onu 30 sn kapali tutar ve kilitliCalistir
   * kapali dugme gorunce hic calismaz (kayittan hemen sonra Cikis olu kaliyordu).
   * Tersi korunur: gonderim surerken Cikis kilitli, Cikis surerken gonderim reddedilir. */
  bagla(tekrarBtn, [tekrarBtn, dogrulaCikisBtn], tekrarGonder, (basarili) => { if (basarili) tekrarSayaciBaslat(); });
  bagla(dogrulaCikisBtn, [tamamBtn, dogrulaCikisBtn], () => cikis('dogrula'));
  bagla(oynaBtn, [oynaBtn, yeniCikisBtn], () => gir('karakter-yeni'));
  bagla(yeniCikisBtn, [oynaBtn, yeniCikisBtn], () => cikis('karakter-yeni'));
  bagla(donenGirBtn, [donenGirBtn, donenCikisBtn], () => gir('karakter-donen'));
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
    if (k) sifre.value = ''; // oturum acildi (sifre, kayit ya da Google): sifre kutuda kalmasin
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
    /** Baglanti koptu: adimSec'in sectigi adima don; sonraki Gir sayfayi yeniler. */
    baglantiKoptu() {
      koptu = true;
      goster();
      durumYaz(adim === 'yukleniyor' ? 'hesap' : adim, "Bağlantı koptu. Tekrar girmek için Gir'e bas.");
    },
  };
}
