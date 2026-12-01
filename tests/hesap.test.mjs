/**
 * HESAP SISTEMI (Gorsel 2) - sunucu gerekmez.
 *
 * Su an: giris modu ayari (dev | firebase), AUTH_MODE ezmesi, test anahtari
 * kurali ve yardimci sunucularin dev modunda kalmasi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { kimlikAyari, istemciAyari } from '../server/auth/ayar.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  GECTI  ${name}`); }
  else { fail++; console.log(`  KALDI  ${name}${detail ? '  -> ' + detail : ''}`); }
}
function firlatir(fn) {
  try { fn(); return null; } catch (e) { return e; }
}

const fb = (extra = {}) => ({ auth: { mode: 'firebase', firebase: { projectId: 'p', apiKey: 'k', authDomain: 'd', appId: 'a', ...extra } } });

/* 1 */
{
  const k = kimlikAyari({ auth: { mode: 'dev' } }, {}, '127.0.0.1');
  ok('1. Varsayilan dev', k.mode === 'dev' && k.uyarilar.length === 0, JSON.stringify(k));
}
/* 2 */
{
  const k = kimlikAyari(fb(), { AUTH_MODE: 'dev' }, '127.0.0.1');
  ok('2. AUTH_MODE ayari ezer', k.mode === 'dev', k.mode);
}
/* 3 */
{
  const e = firlatir(() => kimlikAyari(fb({ projectId: '' }), {}, '127.0.0.1'));
  ok('3. firebase + bos projectId acilmaz',
    !!e && e.message.includes('projectId') && e.message.includes('docs/DEPLOYMENT.md'), e && e.message);
}
/* 4 */
{
  const k = kimlikAyari(fb({ projectId: '' }), { FIREBASE_PROJECT_ID: 'x' }, '127.0.0.1');
  ok('4. FIREBASE_PROJECT_ID ezer', k.firebase.projectId === 'x', k.firebase.projectId);
}
/* 5 */
{
  const a = kimlikAyari({ auth: { mode: 'dev' } }, {}, '0.0.0.0');
  const b = kimlikAyari({ auth: { mode: 'dev' } }, {}, '127.0.0.1');
  ok('5. dev + disariya acik host uyarir',
    a.uyarilar.length === 1 && a.uyarilar[0].includes('dev') && b.uyarilar.length === 0, JSON.stringify(a.uyarilar));
}
/* 6 */
{
  const env = { FIREBASE_TEST_KEYS: 'data/test-keys.json' };
  const e = firlatir(() => kimlikAyari(fb(), env, '0.0.0.0'));
  const k = kimlikAyari(fb(), env, '127.0.0.1');
  ok('6. Test anahtari sadece yerelde',
    !!e && !!k.testAnahtarDosyasi && k.uyarilar.some((u) => u.includes('TEST ANAHTARI')),
    `${e && e.message} | ${k.testAnahtarDosyasi} | ${JSON.stringify(k.uyarilar)}`);
}
/* 7 */
{
  const d = istemciAyari(kimlikAyari({ auth: { mode: 'dev' } }, {}, '127.0.0.1'));
  const f = istemciAyari(kimlikAyari(fb(), { FIREBASE_TEST_KEYS: 'x.json' }, '127.0.0.1'));
  ok('7. istemciAyari sizdirmaz',
    d.firebase === null
    && JSON.stringify(Object.keys(f.firebase).sort()) === JSON.stringify(['apiKey', 'appId', 'authDomain', 'projectId'])
    && !JSON.stringify(f).includes('testAnahtar'), JSON.stringify(f));
}
/* 8 */
{
  const e = firlatir(() => kimlikAyari({ auth: { mode: 'google' } }, {}, '127.0.0.1'));
  ok('8. Bilinmeyen mod', !!e, 'firlatmadi');
}
/* 9 */
{
  const t = oku('config/tasarim.env'), n = oku('config/night.env');
  const run = oku('tests/run.mjs');
  const kur = run.slice(run.indexOf('async function sunucuKur'));
  ok('9. Yardimci sunucular dev modunda',
    /^AUTH_MODE=dev\s*$/m.test(t) && /^AUTH_MODE=dev\s*$/m.test(n) && /AUTH_MODE: 'dev'/.test(kur.slice(0, kur.indexOf('/* Cikti'))));
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
