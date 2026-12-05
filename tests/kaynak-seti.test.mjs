/**
 * KAYNAK VE ISTASYON CIZIMLERI - tools/dunya/kaynakSeti.js tablosu ve uretilmis
 * assets/sprites/resources/* dosyalari. Sunucu gerekmez.
 *
 *   - tablodaki her dosya diskte, maskesi ayni olcude
 *   - agac seritleri kare sayisina bolunur, kutuklar tek kare
 *   - resource_nodes.json agac alanlari (kare, sallan, ayakPay, shadowBlob)
 *   - kapali ozelliklerin cizimleri (maden, olta yeri, ay mantari, araba) tabloda yok
 *   - sahiplik: yer tutucu uretec bu dosyalari --force ile de ezmez
 *   - olcu kurali: istasyonun cizim tabani carpisma kutusuyla ortusur
 *   - gen-meadow-kaynak --force olmadan yazmaz
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { KAYNAKLAR } from '../tools/dunya/kaynakSeti.js';
import { sahipliMi, atlanirMi } from '../tools/dunya/sahiplik.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
const spr = (dosya) => abs(path.posix.join('assets/sprites', dosya));
const veri = (f) => JSON.parse(fs.readFileSync(abs(path.posix.join('data', f)), 'utf8'));

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};

/* --- yardimcilar (dosya yollari assets/sprites/ altina gore) --------------- */
const onbellek = new Map();
const png = (dosya) => {
  if (!onbellek.has(dosya)) {
    const d = decodePNG(fs.readFileSync(spr(dosya)));
    onbellek.set(dosya, { w: d.width, h: d.height, rgba: d.rgba });
  }
  return onbellek.get(dosya);
};
const var_ = (dosya) => fs.existsSync(spr(dosya));
const esitOlcu = (a, b) => var_(a) && var_(b) && png(a).w === png(b).w && png(a).h === png(b).h;
const tablo = (ad) => KAYNAKLAR.find((k) => k.dosya === `resources/${ad}.png`);
const kaynak = (rel) => fs.readFileSync(abs(rel), 'utf8');
const calistir = (komut) => {
  try { return execSync(komut, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { console.log(`  (${komut} hata verdi: ${String(e.stderr || e.message).trim().split('\n')[0]})`); return ''; }
};
const NODE = Object.fromEntries(veri('resource_nodes.json').nodes.map((n) => [n.id, n]));

/**
 * OLCU KURALI: carpisma kutusu ayak noktasina (resmin alt ortasi) oturur ve alttan
 * h satir yukari cikar. Cizimin bu satirlardaki opak (alfa >= 128; golge sayilmaz)
 * pikselleri "taban"dir. Taban kutunun iki yanindan da en cok 2 px tasar ya da
 * iceride kalir; cizimin alt kenari kutunun altindan en cok 2 px yukarida biter.
 */
const OPAK = 128;
function tabanOlc(dosya, kutu) {
  const p = png(dosya), y0 = p.h - kutu.h;
  let x0 = Infinity, x1 = -Infinity, yUst = Infinity, yAlt = -Infinity;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (p.rgba[(y * p.w + x) * 4 + 3] < OPAK) continue;
    yUst = Math.min(yUst, y); yAlt = Math.max(yAlt, y);
    if (y >= y0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  }
  return { x0, x1, yUst, yAlt };
}
function istasyonTasmalari() {
  const tabloda = new Set(KAYNAKLAR.map((k) => k.dosya));
  const hedef = veri('stations.json').stations
    .filter((s) => s.collision && tabloda.has(s.sprite))
    .map((s) => ({ ad: s.id, dosya: s.sprite, kutu: s.collision }));
  const tezgah = veri('market.json').stall;
  for (const [yon, dosya] of Object.entries(tezgah.sprite)) hedef.push({ ad: `tezgah ${yon}`, dosya, kutu: tezgah.collision });
  const tabela = veri('buildings.json').sign;
  hedef.push({ ad: 'kiralik tabelasi', dosya: tabela.sprite, kutu: tabela.collision });

  const out = [];
  for (const { ad, dosya, kutu } of hedef) {
    if (!var_(dosya)) { out.push(`${ad}: ${dosya} yok`); continue; }
    const p = png(dosya), t = tabanOlc(dosya, kutu);
    const kx0 = p.w / 2 - kutu.w / 2, kx1 = p.w / 2 + kutu.w / 2 - 1;
    if (!Number.isFinite(t.x0)) { out.push(`${ad}: kutu satirlarinda cizim yok`); continue; }
    const sol = Math.abs(t.x0 - kx0), sag = Math.abs(t.x1 - kx1);
    const alt = p.h - 1 - t.yAlt, ust = Math.max(0, t.yUst - (p.h - kutu.h));
    if (sol > 2 || sag > 2 || alt > 2 || ust > 2) {
      out.push(`${ad}: taban x ${t.x0}..${t.x1}, kutu x ${kx0}..${kx1} (${kutu.w}x${kutu.h}); sol ${sol}, sag ${sag}, alt ${alt}, ust ${ust} px`);
    }
  }
  return out;
}

console.log('=== KAYNAK VE ISTASYON CIZIMLERI ===\n');

ok('6.1 tablodaki her dosya diskte, maske ayni olcude', KAYNAKLAR.every((k) => var_(k.dosya)
  && (!k.maske || esitOlcu(k.dosya, k.dosya.replace('.png', '.yuzey.png')))),
  KAYNAKLAR.filter((k) => !var_(k.dosya) || (k.maske && !esitOlcu(k.dosya, k.dosya.replace('.png', '.yuzey.png'))))
    .map((k) => k.dosya).join(', ') || `${KAYNAKLAR.length} dosya`);
ok('6.2 serit genisligi kare sayisina bolunur, kutuklar tek kare', KAYNAKLAR.every((k) => png(k.dosya).w % k.kare === 0)
  && ['tree_oak_stump', 'tree_pine_stump', 'tree_birch_stump'].every((a) => tablo(a).kare === 1));
ok('6.3 veri: agac alanlari gecerli', ['tree_oak', 'tree_pine', 'tree_birch'].every((id) => {
  const n = NODE[id]; return n.kare === 3 && n.sallan === 'agac' && Number.isInteger(n.ayakPay)
    && n.ayakPay >= 0 && n.ayakPay < png(`resources/${id}.png`).h && n.shadowBlob === false; }));
ok('6.4 veri ile tablo uyumlu: kare sayisi = serit', Object.values(NODE).filter((n) => n.kare > 1)
  .every((n) => png(n.sprite).w / n.kare === Math.floor(png(n.sprite).w / n.kare)));
ok('6.5 kapali ozellik cizimleri dokunulmadi', !KAYNAKLAR.some((k) => /ore_|fish_spot|glowcap|coach/.test(k.dosya)));
ok('6.6 sahiplik: yeni cizim sahipli, eskisi degil', sahipliMi('assets/sprites/resources/tree_oak.png')
  && sahipliMi('assets\\sprites\\resources\\stall_up.yuzey.png') && !sahipliMi('assets/sprites/resources/ore_stone.png'));
// 6.7 yazma karari (saf): sahipli dosya force ile de atlanir, sahipsiz force ile yazilir
const SAHIPLI = 'assets/sprites/resources/tree_oak.png', SAHIPSIZ = 'assets/sprites/resources/ore_stone.png';
ok('6.7 yer tutucu uretec sahipli dosyayi --force ile de atlar',
  atlanirMi(SAHIPLI, true, true) === 'sahipli' && atlanirMi(SAHIPLI, false, true) === 'sahipli'
  && atlanirMi('assets\\sprites\\resources\\stall_up.yuzey.png', true, true) === 'sahipli'
  && atlanirMi(SAHIPSIZ, true, true) === false && atlanirMi(SAHIPSIZ, true, false) === 'var'
  && atlanirMi(SAHIPSIZ, false, false) === false);
ok('6.7b yer tutucu uretec save/saveText karari atlanirMi ile veriyor',
  (kaynak('tools/gen-placeholder-assets.js').match(/const atla = atlanirMi\(relPath, fs\.existsSync\(abs\), FORCE\);/g) || []).length === 2);
ok('6.8 istasyon tabani carpisma kutusuyla ortusur (en cok 2 px tasma)', istasyonTasmalari().length === 0, istasyonTasmalari().join(' | '));

const uretilen = KAYNAKLAR.flatMap((k) => [k.dosya, ...(k.maske ? [k.dosya.replace('.png', '.yuzey.png')] : [])]).filter(var_);
const mtimeOnce = uretilen.map((d) => fs.statSync(spr(d)).mtimeMs);
const cikti = calistir('node tools/gen-meadow-kaynak.js');
const mtimeAyni = uretilen.length > 0 && uretilen.every((d, i) => fs.statSync(spr(d)).mtimeMs === mtimeOnce[i]);
ok('6.9 --force olmadan yazmaz', cikti.includes('atlandi') && mtimeAyni);

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
