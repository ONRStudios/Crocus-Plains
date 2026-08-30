/**
 * client/js/ui/sfx.js
 * ---------------------------------------------------------------------------
 * KUCUK SESLER (BLOK F).
 *
 * Ses dosyasi YOK - sesler WebAudio ile anlik uretilir. Sebep: bu asamada
 * oyunun ses tasarimi yapilmadi; nadir bir dropun "an" hissini vermek icin
 * 200 baytlik bir zil yeter, 200 KB'lik bir mp3 gerekmez. Gercek ses paketi
 * gelince bu dosyanin ICI degisir, cagiran yerler degismez.
 *
 * Tarayici kurali: AudioContext ancak KULLANICI ETKILESIMINDEN sonra calisir.
 * Bu yuzden context ilk seste, tembel olarak acilir; kapaliysa uyandirilir.
 * Ses cikmamasi asla bir hata degildir - oyun sessiz devam eder.
 */

let ctx = null;
let sessiz = false;

function audio() {
  if (sessiz) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    sessiz = true;                       // tarayici izin vermiyor - bir daha deneme
    return null;
  }
}

/** Tek bir ton. freq Hz, sure saniye, ses 0..1 */
function ton(freq, baslangic, sure, ses = 0.09, tip = 'sine') {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + baslangic;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = tip;
  osc.frequency.setValueAtTime(freq, t0);
  // Sert bir "tik" olmasin diye hem giriste hem cikista yumusak zarf
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(ses, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + sure);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + sure + 0.02);
}

/**
 * NADIR BULUS. Yukari dogru uc notalik kisa bir arpej - envanterdeki
 * siradan "+1 kutuk" bildiriminden acikca ayrilsin diye.
 */
export function nadirDrop() {
  ton(784, 0.00, 0.16, 0.07);            // sol
  ton(1046, 0.07, 0.18, 0.07);           // do
  ton(1568, 0.15, 0.30, 0.06);           // sol (ust oktav)
}

/**
 * GOK GURULTUSU (BLOK H). Yildirim dusunce calar.
 * Nadir dropun zilinin tersi: alcak, gurultulu ve kisa. Notalar degil,
 * hizla dusen bir ugultu - "an" degil, "carpma" hissi.
 */
export function gokGurultusu() {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime;

  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(120, t0);
  osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.55);

  // Alcak gecirgen suzgec: tiz kismini alir, kalan "gumburtu" olur
  const suzgec = a.createBiquadFilter();
  suzgec.type = 'lowpass';
  suzgec.frequency.setValueAtTime(420, t0);
  suzgec.frequency.exponentialRampToValueAtTime(120, t0 + 0.6);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.13, t0 + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);

  osc.connect(suzgec).connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + 0.75);
}

/** Sesleri tamamen kapat (ileride ayarlar menusune baglanacak). */
export function sesiKapat(kapali = true) { sessiz = kapali; }
