/**
 * TEST KOSUCUSU - tests/run.mjs. Sunucu kurmaz; ayni anda birkac kosucu acar.
 *
 *   1  taninmayan arguman reddedilir, hicbir paket kosmaz
 *   2  --yalniz ile hicbir paket kosmadiysa cikis kodu 1
 *   3  gecerli argumanlar ve package.json betikleri calisir
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

/** Dinleyeni olmayan port: --running burada sunucu bulamaz. */
const bosPort = await new Promise((coz) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => coz(port)); }); });
const kos = (...arg) => new Promise((coz) => {
  const p = spawn(process.execPath, [path.join(ROOT, 'tests/run.mjs'), ...arg], { cwd: ROOT, env: { ...process.env, PORT: String(bosPort) } });
  let cikti = '';
  for (const a of [p.stdout, p.stderr]) a.on('data', (d) => { cikti += d; });
  p.on('close', (kod) => coz({ kod, cikti, kosan: (cikti.match(/ \.\.\. /g) || []).length }));
});
const BILINMEYEN = /Bilinmeyen seçenek/;

console.log('=== TEST KOSUCUSU ===\n');
const [yazim, ciplak, sunucusuz, tek, ikili, online] = await Promise.all([
  kos('--ofline', '--yalniz=collision'), kos('collision', '--offline', '--yalniz=collision'), kos('--running', '--yalniz=fishing'),
  kos('--offline', '--yalniz=collision'), kos('--running', '--yalniz=collision,fishing'), kos('--online', '--yalniz=yok'),
]);
ok('1  taninmayan secenek Turkce hatayla reddedilir, paket kosmaz', yazim.kod === 1 && BILINMEYEN.test(yazim.cikti) && yazim.cikti.includes('--ofline') && yazim.kosan === 0, `kod ${yazim.kod}, ${yazim.kosan} paket`);
ok('1  secenek olmayan sozcuk de reddedilir', ciplak.kod === 1 && BILINMEYEN.test(ciplak.cikti) && ciplak.kosan === 0, `kod ${ciplak.kod}, ${ciplak.kosan} paket`);
ok('2  secilen paket sunucu olmadigi icin atlandiysa cikis kodu 1', sunucusuz.kod === 1 && sunucusuz.kosan === 0 && !/hepsi gecti/.test(sunucusuz.cikti), `kod ${sunucusuz.kod}: ${sunucusuz.cikti.trim().split('\n').at(-1)}`);
ok('3  --offline --yalniz= tek paketi kosar', tek.kod === 0 && tek.kosan === 1 && /1 paketin hepsi gecti/.test(tek.cikti), `kod ${tek.kod}, ${tek.kosan} paket`);
ok('3  --running: sunucu yokken cevrimdisi olan yine kosar', ikili.kod === 0 && ikili.kosan === 1, `kod ${ikili.kod}, ${ikili.kosan} paket`);
ok('3  --online taninir; yanlis paket adi kendi iletisini verir', online.kod === 1 && !BILINMEYEN.test(online.cikti) && /böyle bir test paketi yok: yok/.test(online.cikti), `kod ${online.kod}`);

const betikler = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts).filter((b) => b.startsWith('node tests/run.mjs'));
const sonuc = await Promise.all(betikler.map((b) => kos(...b.split(' ').slice(2), '--yalniz=yok')));
ok('3  package.json betiklerinin secenekleri taninir', betikler.length === 3 && sonuc.every((s) => !BILINMEYEN.test(s.cikti) && s.cikti.includes('böyle bir test paketi yok')), betikler.join(' | '));

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
