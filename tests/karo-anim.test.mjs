/**
 * HAREKETLI KARO - kare secimi ve hucre yigini testi.
 *
 * Kiyi suyu hareketli karodur; saydam/ustte duran katmanlar yuzunden hucrenin
 * TUM katmanlari birlikte, alttan uste cizilmelidir. Sunucu gerektirmez.
 */
import { kareIndex, canliHucre, hucreYigini } from '../shared/karoAnim.js';

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

console.log('=== HAREKETLI KARO ===\n');

/* Duzenek: tek set (firstgid 1), gid = local + 1. Yalniz local 10 animasyonlu. */
const KUM = 3, DERIN = 4, CIM = 2, SAYDAM = 5, SU = 10;
const anim = { frames: [10, 11, 12, 12, 11, 10], sureler: Array(6).fill(340), toplamMs: 2040 };
const ts = { firstgid: 1, animations: { [SU]: anim } };
const tf = (gid) => (gid >= 1 ? ts : null);
const katman = (gid, opacity = 1) => ({ data: [gid], opacity, visible: true });
const suK = katman(SU + 1), derinK = katman(DERIN + 1), cimK = katman(CIM + 1);
const kumK = katman(KUM + 1), bosK = katman(0), yariSaydamK = katman(SAYDAM + 1, 0.5);

ok('6.1 kare secimi', [0, 339, 340, 2039, 2040].map((t) => kareIndex(anim, t)).join() === '0,0,1,5,0');
ok('6.2 alt katman animasyonluysa hucre canli', canliHucre([suK, derinK], 0, tf) && !canliHucre([cimK], 0, tf));
ok('6.3 yigin alttan uste, animasyon o anki karede, ust katman ustte', (() => {
  const y = hucreYigini([kumK, suK, derinK], 0, tf, 400);
  return y.map((d) => d.local).join() === `${KUM},11,${DERIN}`; })());
ok('6.4 bos katman atlanir, opaklik tasinir', hucreYigini([bosK, yariSaydamK], 0, tf, 0).length === 1
  && hucreYigini([bosK, yariSaydamK], 0, tf, 0)[0].opacity === 0.5);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
