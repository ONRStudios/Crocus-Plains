/**
 * KAYNAK VE ISTASYON CIZIMLERI - tools/dunya/kaynakSeti.js tablosu ve uretilmis
 * assets/sprites/resources/* dosyalari. Sunucu gerekmez.
 *
 *   - tablodaki her dosya diskte, maskesi ayni olcude
 *   - agac seritleri kare sayisina bolunur, kutuklar tek kare
 *   - resource_nodes.json agac alanlari (kare, sallan, ayakPay, shadowBlob)
 *   - bataklik olta yeri tabloda yok (haritasi yok): yer tutucu uretecte kalan tek kaynak
 *   - sahiplik: yer tutucu uretec bu dosyalari --force ile de ezmez
 *   - olcu kurali: istasyonun cizim tabani carpisma kutusuyla ortusur
 *   - gen-meadow-kaynak --force olmadan yazmaz
 *   - 7.x buyuk bolgenin toplanacaklari, atli araba, parsel tabelasi ve kazigi: ayak hizasi,
 *     dort madenin renkle ve bicimle ayrilmasi, varis noktasi, spawn karolari
 *   - 8.x magara: kristal, magara mantari, magara olta yeri
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

import { decodePNG } from '../tools/png.js';
import { KAYNAKLAR } from '../tools/dunya/kaynakSeti.js';
import { sahipliMi, sahibi, atlanirMi } from '../tools/dunya/sahiplik.js';
import { CEVHER, KRISTAL_ISIK } from '../tools/dunya/maden.js';
import { SPAWN_TURLERI } from '../tools/dunya/spawnSeti.js';
import { SURFACE, classifyMask } from '../shared/surface.js';
import { collisionBoxFor, shadowRectsFor } from '../shared/collision.js';
import { Collider, footRect } from '../shared/movement.js';
import { ENTITY, PLAYER_HITBOX, TILE_SIZE } from '../shared/constants.js';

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
ok('6.5 bataklik olta yeri tabloda yok, yer tutucu uretecte kalir', !tablo('fish_spot_swamp') && var_('resources/fish_spot_swamp.png'));
ok('6.6 sahiplik: yeni cizim sahipli, eskisi degil', sahipliMi('assets/sprites/resources/tree_oak.png')
  && sahipliMi('assets\\sprites\\resources\\stall_up.yuzey.png') && !sahipliMi('assets/sprites/resources/fish_spot_swamp.png'));
// 6.7 yazma karari (saf): sahipli dosya force ile de atlanir, sahipsiz force ile yazilir
const SAHIPLI = 'assets/sprites/resources/tree_oak.png', SAHIPSIZ = 'assets/sprites/resources/fish_spot_swamp.png';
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

/* ==========================================================================
 * 7) BUYUK BOLGE: MADEN, BALIK YERI, AY MANTARI, ATLI ARABA, PARSEL TABELASI
 * ========================================================================== */
console.log('\n--- buyuk bolge ---');
const MADENLER = ['stone', 'copper', 'coal', 'iron'];
const TOPLANACAK = [...MADENLER.map((m) => `ore_${m}`), 'fish_spot', 'glowcap', 'ore_crystal', 'cave_mushroom'];
const YENILER = [...TOPLANACAK.flatMap((a) => [a, `${a}_empty`]), 'coach_station', 'plot_sign', 'plot_stake'];
const res = (ad) => `resources/${ad}.png`;
/** Resmin (ya da seridin ilk karesinin) opak pikselleri: [{ x, y, renk }]. */
const opaklar = (dosya, en = png(dosya).w) => {
  const p = png(dosya), out = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < en; x++) {
    const i = (y * p.w + x) * 4;
    if (p.rgba[i + 3] >= OPAK) out.push({ x, y, renk: [p.rgba[i], p.rgba[i + 1], p.rgba[i + 2]] });
  }
  return out;
};
const alfalar = (dosya) => { const { rgba } = png(dosya); return Array.from({ length: rgba.length / 4 }, (_, i) => rgba[i * 4 + 3]); };
const hexi = (r) => `#${r.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const ciftler = (l) => l.flatMap((a, i) => l.slice(i + 1).map((b) => [a, b]));
const dene = (ad, f) => { let s; try { s = f(); } catch (e) { s = [false, e.message.split('\n')[0]]; } ok(ad, s[0], s[1]); };

dene('7.1 yeni cizimler tabloda, sahibi gen:kaynak, diskteki PNG cizimle bayt bayt ayni', () => {
  const hata = YENILER.filter((ad) => {
    const k = tablo(ad);
    if (!k || sahibi(`assets/sprites/${k.dosya}`) !== 'gen:kaynak' || !var_(k.dosya)) return true;
    const t = k.ciz(), p = png(k.dosya);
    return t.w !== p.w || t.h !== p.h || !p.rgba.every((v, i) => v === t.d[i]);
  });
  return [hata.length === 0, hata.join(', ') || `${YENILER.length} cizim`];
});
dene('7.2 maden ve mantar kendi golgesini tasir: son opak satir ayakPay kadar yukarida, bos hal ayni hizada', () => {
  const hata = [];
  for (const ad of TOPLANACAK.filter((a) => a !== 'fish_spot')) {
    const n = NODE[ad], alt = (d) => png(d).h - Math.max(...opaklar(d).map((q) => q.y)) - 1;
    const orta = (d) => { const xs = opaklar(d).map((q) => q.x); return (Math.min(...xs) + Math.max(...xs) + 1 - png(d).w) / 2; };
    if (n.shadowBlob !== false || !Number.isInteger(n.ayakPay)) hata.push(`${ad}: veri`);
    if (alt(n.sprite) !== n.ayakPay || alt(n.spriteEmpty) !== n.ayakPay) hata.push(`${ad}: alt ${alt(n.sprite)} / ${alt(n.spriteEmpty)}, ayakPay ${n.ayakPay}`);
    if (Math.abs(orta(n.sprite)) > 2 || Math.abs(orta(n.spriteEmpty)) > 2) hata.push(`${ad}: ayagin ortasinda degil`);
    if (Math.max(...opaklar(n.spriteEmpty).map((q) => q.y)) - Math.min(...opaklar(n.spriteEmpty).map((q) => q.y)) > 0.6 * (png(n.sprite).h - n.ayakPay)) hata.push(`${ad}: bos hali alcak degil`);
  }
  return [hata.length === 0, hata.join(' | ')];
});
dene('7.3 madenin tabani carpisma kutusuyla ortusur (en cok 3 px)', () => {
  const o = MADENLER.map((m) => {
    const n = NODE[`ore_${m}`], p = png(n.sprite), y1 = p.h - n.ayakPay, xs = opaklar(n.sprite).filter((q) => q.y >= y1 - n.collision.h).map((q) => q.x);
    return [m, Math.abs(Math.min(...xs) - (p.w - n.collision.w) / 2), Math.abs(Math.max(...xs) + 1 - (p.w + n.collision.w) / 2)];
  });
  return [o.every(([, a, b]) => a <= 3 && b <= 3), o.map((q) => q.join(' ')).join(', ')];
});
dene('7.4 dort maden renkle ayrilir: cevher renklerinin ortalamasi her ciftte >= 60', () => {
  const ort = Object.fromEntries(MADENLER.map((m) => {
    const kume = new Set(CEVHER[m]), l = opaklar(NODE[`ore_${m}`].sprite), c = l.filter((q) => kume.has(hexi(q.renk)));
    if (c.length < l.length * 0.15) throw new Error(`${m}: cevher pikseli az (${c.length}/${l.length})`);
    return [m, [0, 1, 2].map((i) => c.reduce((a, q) => a + q.renk[i], 0) / c.length)];
  }));
  const u = ciftler(MADENLER).map(([a, b]) => [`${a}-${b}`, Math.round(Math.hypot(...ort[a].map((v, i) => v - ort[b][i])))]);
  return [u.every(([, d]) => d >= 60), u.map((q) => q.join(' ')).join(', ')];
});
dene('7.5 dort maden bicimle de ayrilir: ayaklari ust uste konunca siluetler en cok %82 ortusur', () => {
  const sil = (m) => { const n = NODE[`ore_${m}`], p = png(n.sprite); return new Set(opaklar(n.sprite).map((q) => `${q.x - p.w / 2},${q.y - p.h + n.ayakPay}`)); };
  const u = ciftler(MADENLER).map(([a, b]) => { const A = sil(a), B = sil(b), o = [...A].filter((k) => B.has(k)).length; return [`${a}-${b}`, Math.round(100 * o / (A.size + B.size - o))]; });
  return [u.every(([, y]) => y <= 82), u.map(([c, y]) => `${c} %${y}`).join(', ')];
});
dene('7.6 balik yeri govdesiz: her piksel yari saydam, 4 kare birbirinden farkli, bir karodan yuksek degil', () => {
  const n = NODE.fish_spot_river, p = png(n.sprite), w = p.w / n.kare;
  const kareler = Array.from({ length: n.kare }, (_, k) => { let s = ''; for (let y = 0; y < p.h; y++) s += p.rgba.slice((y * p.w + k * w) * 4, (y * p.w + (k + 1) * w) * 4).join(); return s; });
  const enCok = Math.max(...alfalar(n.sprite), ...alfalar(n.spriteEmpty));
  return [n.kare === 4 && n.kare === tablo('fish_spot').kare && n.kareMs >= 150 && !n.sallan && n.shadowBlob === false && enCok < 255 && new Set(kareler).size === 4 && p.h <= TILE_SIZE,
    `${n.kare} kare, ${w}x${p.h}, en cok alfa ${enCok}`];
});
dene('7.7 ay mantari geceleri isir: sapkalari kendi isigi (EMIT), toplanmisinda isik yok', () => {
  const say = (d) => { const m = png(d.replace('.png', '.yuzey.png')), s = classifyMask(m.rgba, m.w * m.h); return s.filter((c) => c === SURFACE.EMIT).length; };
  const dolu = say(NODE.glowcap.sprite), bos = say(NODE.glowcap.spriteEmpty);
  return [NODE.glowcap.nightOnly === true && dolu >= 40 && bos === 0, `dolu ${dolu}, bos ${bos}`];
});
const DURAK = veri('stations.json').stations.find((s) => s.id === 'station_coach');
dene('7.8 atli araba: en cok 80x48, carpisma tabaninda, varis noktasi (bir karo guney) bos', () => {
  const p = png(DURAK.sprite), kutu = collisionBoxFor(ENTITY.STATION, DURAK), c = new Collider({ rectBlocked: () => false, isOpaqueTile: () => false });
  c.addBlocker(1, { x: 100, y: 100, ...kutu });
  const dolu = (x, y) => c.blocked(...footRect(x, y, PLAYER_HITBOX));
  // varan oyuncu tam (100, 116)'da belirir; arabanin icinden (ayagin ustu) gecemez
  return [p.w <= 80 && p.h <= 48 && kutu.w >= 60 && kutu.h <= 16 && dolu(100, 98) && [-24, 0, 24].every((dx) => !dolu(100 + dx, 100 + TILE_SIZE)),
    `${p.w}x${p.h}, kutu ${kutu.w}x${kutu.h}`];
});
dene('7.8b durak feneri varis noktasini aydinlatir: araba isigi kesmez, altina leke konmaz',
  () => [shadowRectsFor(ENTITY.STATION, DURAK) === null && DURAK.shadowBlob === false, '']);
dene('7.9 parsel tabelasi ve kazigi: veride, olculeri kucuk', () => {
  const g = veri('plots.json').gorsel, t = png(g.tabela), k = png(g.kazik);
  return [g.tabela === res('plot_sign') && g.kazik === res('plot_stake') && t.w <= 20 && t.h <= 24 && t.h > k.h && k.w <= 8 && k.h <= 14, `tabela ${t.w}x${t.h}, kazik ${k.w}x${k.h}`];
});
dene('7.10 spawn karolari: yeni yedi tur 19-25, eski numaralar ayni, olcu ve ayakPay veriyle bir', () => {
  const YEDI = ['ore_stone', 'ore_copper', 'ore_coal', 'ore_iron', 'fish_spot_river', 'glowcap', 'station_coach'];
  const tiles = JSON.parse(kaynak('assets/tilesets/meadow_spawn.tsj')).tiles;
  const hata = SPAWN_TURLERI.slice(0, 26).filter((k, i) => tiles.find((t) => t.type === k)?.id !== i);
  for (const k of YEDI) {
    const t = tiles.find((q) => q.type === k), n = NODE[k] ?? DURAK, p = png(n.sprite), oz = Object.fromEntries((t?.properties || []).map((o) => [o.name, o.value]));
    if (!t || t.width !== p.w / (n.kare || 1) || t.height !== p.h || t.imagewidth !== p.w || oz.kind !== k || oz.ayakPay !== n.ayakPay) hata.push(`${k}: karo veriyle ayni degil (npm run gen:spawn:force)`);
  }
  return [SPAWN_TURLERI.slice(19, 26).join() === YEDI.join() && hata.length === 0, hata.join(' | ')];
});

/* ==========================================================================
 * 8) MAGARA: KRISTAL, MAGARA MANTARI, MAGARA OLTA YERI
 * ========================================================================== */
console.log('\n--- magara ---');
const emitSay = (d) => { const m = png(d.replace('.png', '.yuzey.png')); return classifyMask(m.rgba, m.w * m.h).filter((c) => c === SURFACE.EMIT).length; };

dene('8.1 kristalin iki resmi de 14x13 pikseli gecmez', () => {
  const o = [NODE.ore_crystal.sprite, NODE.ore_crystal.spriteEmpty].map(png);
  return [o.every((p) => p.w <= 14 && p.h <= 13), o.map((p) => `${p.w}x${p.h}`).join(', ')];
});
dene('8.2 kristalin renkleri geceleri isir (EMIT); kirik dibinde o renkler de isik da yok', () => {
  const kume = new Set(KRISTAL_ISIK), say = (d) => opaklar(d).filter((q) => kume.has(hexi(q.renk))).length;
  const n = NODE.ore_crystal, dolu = emitSay(n.sprite), bos = emitSay(n.spriteEmpty);
  return [dolu >= 20 && dolu === say(n.sprite) && bos === 0 && say(n.spriteEmpty) === 0, `dolu ${dolu}, bos ${bos}`];
});
dene('8.3 magara mantari isiksiz', () => {
  const n = NODE.cave_mushroom, e = [n.sprite, n.spriteEmpty].map(emitSay);
  return [e.every((v) => v === 0), e.join(', ')];
});
dene('8.4 kristal kendi isigini kesmez: kucuk carpisma, golge izi yok', () => {
  const n = NODE.ore_crystal;
  return [n.collision.w === 12 && n.collision.h === 6 && shadowRectsFor(ENTITY.NODE, n) === null, ''];
});
dene('8.5 magara olta yeri nehir olta yerinin cizimini kullanir', () => {
  const m = NODE.fish_spot_cave, n = NODE.fish_spot_river;
  return [['sprite', 'spriteEmpty', 'kare', 'kareMs', 'shadowBlob', 'collision'].every((a) => m[a] === n[a]), ''];
});
dene('8.6 spawn karolari: magaranin uc dugumu 35-37, olcu veriyle bir', () => {
  const UC = ['ore_crystal', 'cave_mushroom', 'fish_spot_cave'], tiles = JSON.parse(kaynak('assets/tilesets/meadow_spawn.tsj')).tiles;
  const hata = UC.filter((k, i) => {
    const t = tiles.find((q) => q.type === k), n = NODE[k], p = png(n.sprite);
    return t?.id !== 35 + i || t.width !== p.w / (n.kare || 1) || t.height !== p.h || t.image !== `../sprites/${n.sprite}`;
  });
  return [hata.length === 0, hata.join(', ')];
});

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
