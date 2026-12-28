/**
 * PARSEL KAZIKLARI VE SATILIK TABELASI - client/js/render/parselSus.js, renderer._collectVisible.
 * Sunucu gerekmez.
 *
 * Parseller entity degil, sahneyle gelen bir liste (world.plots). Her parselin dort kosesine kazik, sahibi
 * yoksa alt kenarinin ortasina "satilik" tabelasi cizilir.
 *
 *   8.0 iki resim ve maskeleri on yukleme listelerinde (listede olmayan resim oyunda sessizce cizilmez)
 *   8.1 bos parsel 4 kazik + 1 tabela, sahipli parsel 4 kazik; yerleri; gercek haritalarda ust uste binmez
 *   8.2 parsel satilinca tabela kalkar, birakilinca doner (sunucunun yama paketiyle, yeniden baglanmadan)
 *   8.3 kamera disi parsel oge uretmez; resminin bir pikseli gorunen uretir
 *   8.4 derinlik: guneydeki oyuncu onde, kuzeydeki arkada
 *   8.5 kare basina yeni nesne uretilmez (havuz)
 *   8.6 `gorsel` yoksa, resim yuklenmediyse, parsel yoksa oge de hata da yok
 *   8.7 listeyi gezen oteki yerler: leke yok, etiket yok; oge basina tek resim
 *   8.8 gece: tabela haritadaki dik nesneyle ayni yuz isigini alir, kazik (kisa sus) hic almaz; ek pahali okuma yok
 *   8.9 kiralik bina odasi da bir parsel kaydidir ama arazi degildir: kazik da tabela da yok
 *
 * Gercek istemci: Renderer, ClientWorld, assets; resimler diskteki PNG'ler, tuval pikseli hesaplayan
 * sahte tuval (tests/_sahte-tuval.mjs). Paketler sunucunun kendi netPlot'uyla kurulur.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { decodePNG } from '../tools/png.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = (rel) => path.join(ROOT, rel);
registerHooks({
  resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c); },
});

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
/** ok() gibi, ama fn [kosul, ayrinti] dondurur: fn coker ise dosya durmaz, o test kalir. */
const dene = (ad, fn) => {
  let s;
  try { s = fn(); } catch (err) { s = [false, `hata: ${err.message}`]; }
  ok(ad, ...s);
};
console.log('=== PARSEL KAZIKLARI VE TABELASI ===\n');

const { Tuval, RESIM, SAYAC } = await import('./_sahte-tuval.mjs');
globalThis.addEventListener = () => {};
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(abs(url), 'utf8')) });

const { Data, PATHS, KARAKTER_GOLGE, loadContentData, buildImageManifest, buildMaskManifest, loadImages, loadSurfaceMasks, surfaceOf, img } = await import('../client/js/assets.js');
const { Renderer } = await import('../client/js/render/renderer.js');
const { ClientWorld } = await import('../client/js/world.js');
const { ENTITY } = await import('../shared/constants.js');
const { NESNE, izgaraKur } = await import('../shared/nesne.js');
const { netPlot } = await import('../server/game/plots.js');
const { parselOgeleri, parselHavuzu, PARSEL } = await import('../client/js/render/parselSus.js');

/* --- Gercek resimler sahte yukleyiciye --------------------------------------------------------------- */
const GORSEL = JSON.parse(fs.readFileSync(abs('data/plots.json'), 'utf8')).gorsel;
const TABELA = PATHS.sprite(GORSEL.tabela), KAZIK = PATHS.sprite(GORSEL.kazik);
const OYUNCU = PATHS.character('base_light');
for (const url of [TABELA, KAZIK, OYUNCU, PATHS.sprite(KARAKTER_GOLGE)].flatMap((u) => [u, u.replace('.png', '.yuzey.png')])) {
  if (!fs.existsSync(abs(url))) continue;                       // karakterin maskesi yok
  const p = decodePNG(fs.readFileSync(abs(url))), cv = new Tuval();
  cv.width = p.width; cv.height = p.height;
  cv.getContext('2d').putImageData({ data: p.rgba, width: p.width, height: p.height }, 0, 0);
  RESIM.set(url, cv);
}
await loadContentData();
const resimListesi = buildImageManifest({}), maskeListesi = buildMaskManifest();

dene('8.0 tabela ve kazik on yukleme listesinde, maskeleri de maske listesinde; dosyalar diskte', () => {
  const eksik = [['resim', resimListesi], ['maske', maskeListesi]].flatMap(([tur, l]) => [TABELA, KAZIK].filter((u) => !l.includes(u)).map((u) => `${tur}: ${u}`));
  const diskte = [TABELA, KAZIK].every((u) => fs.existsSync(abs(u)) && fs.existsSync(abs(u.replace('.png', '.yuzey.png'))));
  return [eksik.length === 0 && diskte, eksik.join(', ') || GORSEL.tabela];
});

/* --- 8.6'nin ilk yarisi: resimler henuz yuklenmedi ----------------------------------------------------- */
const kamera = (x, y, w = 240, h = 200) => ({ x, y, w, h });
/** Sunucudaki parsel -> istemciye giden paket (server/game/plots.js netPlot). */
const parsel = (key, px, py, ownerId = null, { pw = 96, ph = 80 } = {}) => netPlot({ key, px, py, pw, ph, ownerId, ownerName: ownerId ? 'Mehmet' : null, derelictSince: null });
const uret = (plots, cam, havuz = parselHavuzu()) => parselOgeleri(plots, cam, havuz);

dene('8.6 resim yuklenmeden oge yok, hata yok', () => {
  const o = uret([parsel('A', 100, 100)], kamera(40, 40));
  return [o.length === 0, `${o.length} oge`];
});

// Yalniz LISTEDEKI resimler yuklenir: listede olmayan, oyundaki gibi hic cizilmez
const bizim = (l) => l.filter((u) => u === TABELA || u === KAZIK);
await loadImages([...bizim(resimListesi), PATHS.sprite(KARAKTER_GOLGE), OYUNCU]);
await loadSurfaceMasks(bizim(maskeListesi));

const OLCU = { [GORSEL.tabela]: img(TABELA), [GORSEL.kazik]: img(KAZIK) };
/** Ogenin dunyadaki resim kutusu: x orta, y ayak. */
const kutu = (o) => { const r = OLCU[o.dosya]; return { sol: o.x - r.width / 2, sag: o.x + r.width / 2, ust: o.y - r.height, alt: o.y }; };
const say = (liste, dosya) => liste.filter((o) => o.dosya === dosya).length;
const ozet = (liste) => `${say(liste, GORSEL.kazik)} kazik, ${say(liste, GORSEL.tabela)} tabela`;

/* --- Gercek Renderer ve ClientWorld --------------------------------------------------------------------- */
const BEN = 5, KOMSU = 9;
/** Gunduz ya da gece bir sahne (gece oyuncunun elinde mesale var); zoom 1: dunya pikseli = cihaz pikseli. */
function sahneKur(plots, { oyuncu: [x, y], indoor = false, gece = false, en = 240, boy = 200 } = {}) {
  const W = new ClientWorld();
  Object.assign(W, { sceneId: 'meadowbrook', selfId: 1, selfCharacterId: BEN, indoor, timeOfDay: gece ? 0.8 : 0.3 });
  W.applySnapshot({ add: [{ id: 1, t: ENTITY.PLAYER, n: 'Deneme', x, y, ly: ['base_light'], f: 0, m: 0, lt: gece ? 40 : 0 }] });
  W.applyPlots({ sceneId: 'meadowbrook', size: { w: 6, h: 5 }, plots });
  const cv = new Tuval(); cv.clientWidth = en; cv.clientHeight = boy;
  const R = new Renderer(cv, W), log = [];
  R.setZoom(1);
  const g = R.ctx, cizim = g.drawImage, dolgu = g.fillRect;
  Object.assign(g, {
    drawImage(im, ...a) { log.push({ im, dx: a.length > 2 ? a[4] : a[0], dy: a.length > 2 ? a[5] : a[1] }); return cizim.call(this, im, ...a); },
    fillRect(...a) { log.push({ dolgu: a }); return dolgu.apply(this, a); },
    strokeRect() { log.push({ cizgi: 1 }); }, stroke() {},
  });
  const S = { x, y, W, R, log,
    /** Bir kare cizer: { sira: ana tuvale basilan resimler, liste: siralanan ogeler, cizgi, dolgu, yazi }. */
    kare() {
      log.length = 0; cv.yazilar = [];
      let liste = [];
      const asil = R._drawTarlaZemini;
      R._drawTarlaZemini = function (ctx, l) { liste = [...l]; return asil.call(this, ctx, l); };
      R.render({ renderX: () => S.x, renderY: () => S.y, state: { facing: 'down', moving: false } }, null, 5000);
      delete R._drawTarlaZemini;
      return { sira: log.filter((k) => k.im), liste, cizgi: log.filter((k) => k.cizgi).length, dolgu: log.filter((k) => k.dolgu).length, yazi: cv.yazilar.map((k) => k.yazi) };
    },
  };
  return S;
}
const cizilen = (kare, url) => kare.sira.filter((k) => k.im === img(url));
const oyuncuResmi = (kare) => kare.sira.findIndex((k) => k.im === img(OYUNCU));

console.log('--- ogeler ---');
dene('8.1 bos parsel 4 kazik + 1 tabela, sahipli parsel 4 kazik', () => {
  const bos = [...uret([parsel('A', 100, 100)], kamera(40, 40))], dolu = [...uret([parsel('A', 100, 100, KOMSU)], kamera(40, 40))];
  return [ozet(bos) === '4 kazik, 1 tabela' && ozet(dolu) === '4 kazik, 0 tabela' && bos.length === 5 && dolu.length === 4, `bos: ${ozet(bos)}; sahipli: ${ozet(dolu)}`];
});
dene('8.1b kaziklar koselerde ve parselin icinde ayakta, tabela alt kenarin ortasinda sinirin ustunde', () => {
  const p = parsel('A', 100, 100), o = uret([p], kamera(40, 40)), k = o.filter((q) => q.dosya === GORSEL.kazik), t = o.find((q) => q.dosya === GORSEL.tabela);
  const kose = (sol, ust) => k.filter((q) => {
    const b = kutu(q);
    return (sol ? b.sol === p.x : b.sag === p.x + p.w) && (ust ? q.y > p.y && q.y <= p.y + 4 : q.y === p.y + p.h);
  }).length;
  const dort = [[1, 1], [0, 1], [1, 0], [0, 0]].map(([a, b]) => kose(a, b));
  return [dort.join() === '1,1,1,1' && t.x === p.x + p.w / 2 && t.y === p.y + p.h, `koseler ${dort}, tabela ${t.x},${t.y}`];
});
dene('8.1c gercek haritalarin butun parsellerinde hicbir resim otekinin ustune binmez', () => {
  const hata = [], sayilar = [];
  for (const ad of ['meadowbrook_ovasi', 'homestead']) {
    const harita = JSON.parse(fs.readFileSync(abs(`assets/maps/${ad}.tmj`), 'utf8'));
    const objeler = harita.layers.find((l) => l.name === 'plots').objects;
    const o = uret(objeler.map((q) => parsel(q.name, q.x, q.y, null, { pw: q.width, ph: q.height })), kamera(-50, -50, 1e5, 1e5)).map(kutu);
    if (o.length !== objeler.length * 5) hata.push(`${ad}: ${o.length} oge`);
    o.forEach((a, i) => o.slice(i + 1).forEach((b) => { if (a.sol < b.sag && b.sol < a.sag && a.ust < b.alt && b.ust < a.alt) hata.push(`${ad}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`); }));
    sayilar.push(`${ad} ${objeler.length} parsel`);
  }
  return [hata.length === 0, hata.slice(0, 3).join(' | ') || sayilar.join(', ')];
});

console.log('\n--- oyunda ---');
dene('8.2 satilinca tabela kalkar, birakilinca doner (yama paketi); kaziklar, sinir cizgisi ve sahip adi bugunku gibi', () => {
  const S = sahneKur([parsel('A', 100, 100), parsel('B', 100, 230)], { oyuncu: [148, 150] });
  const bak = () => { const k = S.kare(); return `${cizilen(k, KAZIK).length}/${cizilen(k, TABELA).length}/${k.cizgi}${k.yazi.includes('Mehmet') ? '/ad' : ''}`; };
  const yama = (oid) => S.W.applyPlots({ sceneId: 'meadowbrook', size: null, patch: [parsel('A', 100, 100, oid)] });
  const once = bak(); yama(KOMSU);
  const satildi = bak(); yama(BEN);
  const benim = cizilen(S.kare(), TABELA).length; yama(null);
  const birakildi = bak();
  return [once === '6/1/2' && satildi === '6/0/2/ad' && benim === 0 && birakildi === once, `once ${once}, satildi ${satildi}, benim ${benim}, birakildi ${birakildi}`];
});
dene('8.3 kamera disi parsel oge uretmez; resmin bir pikseli gorunuyorsa uretir (dort kenar, her oge)', () => {
  const p = parsel('A', 1000, 1000), hepsi = [...uret([p], kamera(900, 900, 400, 400))].map((o) => ({ ...o })), hata = [];
  if (hepsi.length !== 5) hata.push(`${hepsi.length} oge`);
  for (const o of hepsi) {
    const b = kutu(o), w = 400, h = 400, ox = o.x - 200, oy = o.y - 200;
    const yerler = { sol: (n) => kamera(b.sag - n, oy, w, h), sag: (n) => kamera(b.sol - w + n, oy, w, h), ust: (n) => kamera(ox, b.alt - n, w, h), alt: (n) => kamera(ox, b.ust - h + n, w, h) };
    for (const [ad, cam] of Object.entries(yerler)) for (const [n, var_] of [[1, true], [-2, false]]) {
      if (uret([p], cam(n)).some((q) => q.dosya === o.dosya && q.x === o.x && q.y === o.y) !== var_) hata.push(`${o.dosya} ${o.x},${o.y} ${ad} ${n}`);
    }
  }
  const havuz = parselHavuzu();
  const uzak = uret(Array.from({ length: 210 }, (_, i) => parsel(`P${i}`, 5000 + (i % 15) * 144, 5000 + Math.floor(i / 15) * 128)), kamera(900, 900), havuz);
  return [hata.length === 0 && uzak.length === 0 && havuz.ogeler.length === 0, hata.slice(0, 4).join(' | ') || `${uzak.length} oge`];
});
dene('8.4 tabelanin ve kazigin guneyindeki oyuncu onde, kuzeyindeki arkada cizilir', () => {
  const p = parsel('A', 100, 100), hata = [];
  for (const [ad, url, x, y] of [['tabela', TABELA, 148, 180], ['alt kazik', KAZIK, 104, 180], ['ust kazik', KAZIK, 104, 103]]) for (const [fark, onde] of [[3, true], [-3, false]]) {
    const S = sahneKur([p], { oyuncu: [x, y + fark] }), k = S.kare(), en = img(url).width / 2;
    const yer = k.sira.findIndex((q) => q.im === img(url) && q.dx === x - en - S.R.cam.x && q.dy === y - img(url).height - S.R.cam.y), ben = oyuncuResmi(k);
    if (yer < 0 || ben < 0 || (ben > yer) !== onde) hata.push(`${ad} ${fark}: oge ${yer}, oyuncu ${ben}`);
  }
  const o = uret([p], kamera(40, 40)), ayak = o.every((q) => q.sira === q.y);
  return [hata.length === 0 && ayak, hata.join(' | ')];
});
dene('8.5 kare basina yeni nesne uretilmez: kamera gezer, parsel cikar girer, ogeler ayni', () => {
  const S = sahneKur([parsel('A', 100, 100), parsel('B', 300, 100, KOMSU), parsel('C', 1000, 100)], { oyuncu: [148, 150] });
  const gorulen = new Set(), icerik = new Set(), sayi = [];
  for (const [x, y] of [[248, 150], [250, 152], [148, 150], [350, 150], [3000, 3000], [1048, 150], [248, 150]]) {
    S.x = x; S.y = y;
    const o = S.kare().liste.filter((it) => it.e.t === PARSEL);
    for (const it of o) { gorulen.add(it); icerik.add(it.e); }
    sayi.push(o.length);
  }
  const H = parselHavuzu(), a = uret([parsel('A', 100, 100)], kamera(40, 40), H), ilk = [...a], b = uret([parsel('A', 100, 100)], kamera(41, 40), H);
  const enCok = Math.max(...sayi);
  return [sayi[4] === 0 && sayi[0] === sayi[6] && enCok > 0 && gorulen.size === enCok && icerik.size === enCok && a === b && ilk.length === 5 && ilk.every((o, i) => o === b[i]), `kare basina ${sayi.join(' ')}; ${gorulen.size} ayri nesne`];
});
dene('8.6b `gorsel` yoksa ya da eksikse, parsel yoksa: eksigi atlar, hata yok', () => {
  const asil = Data.parselGorsel, p = [parsel('A', 100, 100)], bak = () => ozet(uret(p, kamera(40, 40))), sonuc = [];
  try {
    for (const g of [null, undefined, {}, { kazik: GORSEL.kazik }, { tabela: GORSEL.tabela }, { tabela: 'resources/yok.png', kazik: GORSEL.kazik }]) { Data.parselGorsel = g; sonuc.push(bak()); }
    Data.parselGorsel = null;
    sonuc.push(cizilen(sahneKur(p, { oyuncu: [148, 150] }).kare(), KAZIK).length);
  } finally { Data.parselGorsel = asil; }
  const parselsiz = [null, undefined, []].map((l) => uret(l, kamera(40, 40)).length);
  const bosSahne = sahneKur([], { oyuncu: [148, 150] }).kare().liste.length;
  return [!!asil && sonuc.join('; ') === '0 kazik, 0 tabela; 0 kazik, 0 tabela; 0 kazik, 0 tabela; 4 kazik, 0 tabela; 0 kazik, 1 tabela; 4 kazik, 0 tabela; 0' && parselsiz.join() === '0,0,0' && bosSahne === 1, sonuc.join('; ')];
});
dene('8.7 gunduz oge basina tek resim: altina leke, ustune yazi cizilmez', () => {
  const var_ = sahneKur([parsel('A', 100, 100)], { oyuncu: [148, 150] }).kare(), yok = sahneKur([], { oyuncu: [148, 150] }).kare();
  return [var_.sira.length - yok.sira.length === 5 && var_.dolgu === yok.dolgu && var_.yazi.length === yok.yazi.length, `resim +${var_.sira.length - yok.sira.length}, dolgu +${var_.dolgu - yok.dolgu}, yazi +${var_.yazi.length - yok.yazi.length}`];
});

console.log('\n--- gece ---');
{
  /** Gece karesi: isik maskesinin pikselleri ve pahali okuma sayisi. Mesaleli oyuncu tabelanin dibinde. */
  const gece = (plots, nesneler = []) => {
    const S = sahneKur(plots, { oyuncu: [162, 184], gece: true });
    if (nesneler.length) { S.R._dikNesneler = nesneler; S.R._dikIzgara = izgaraKur(nesneler); }
    SAYAC.kirli = 0;
    S.kare();
    return { px: S.R.lightCanvas.px, kirli: SAYAC.kirli };
  };
  const fark = (a, b) => a.px.reduce((n, v, i) => n + (Math.abs(v - b.px[i]) > 1e-6), 0);
  /** Ayni resimler, ayni yerde, haritanin kendi nesneleri olarak. */
  const nesneOlarak = (liste) => liste.map((o, i) => ({ id: i + 1, sn: i, t: NESNE, dosya: o.dosya, x: o.x, y: o.y, w: OLCU[o.dosya]?.width, h: OLCU[o.dosya]?.height, rx: 0, kare: 1, tabanPx: { dx: -4, dy: -4, w: 8, h: 4 } }));
  dene('8.8 gece yuz isigi: tabela ayni yerdeki dik harita nesnesiyle birebir ayni, kazik yuz gecisine girmez; resimlerin yuzey maskesi var', () => {
    const p = [parsel('A', 100, 100)], ogeler = nesneOlarak(uret(p, kamera(40, 40))), yalnizTabela = ogeler.filter((o) => PATHS.sprite(o.dosya) === TABELA);
    const a = gece(p), hepsi = gece([], ogeler), b = gece([], yalnizTabela), bos = gece([]), maskeli = [TABELA, KAZIK].every((u) => surfaceOf(u)?.masked);
    // fark(hepsi, b) > 0: kaziklar bu sahnede yuz alsaydi maske degisirdi, yani son kosul bos degil
    return [ogeler.length === 5 && yalnizTabela.length === 1 && maskeli && fark(b, bos) > 0 && fark(hepsi, b) > 0 && fark(a, b) === 0,
      `tabela bos geceden ${fark(b, bos)} deger farkli, kaziklar yuz alsa ${fark(hepsi, b)} daha; parsel - tabela ${fark(a, b)}; maskeli ${maskeli}`];
  });
  dene('8.8b pahali okuma parsel sayisiyla artmaz', () => {
    const cok = Array.from({ length: 4 }, (_, i) => parsel(`P${i}`, 60 + (i % 2) * 112, 40 + Math.floor(i / 2) * 96)), a = gece([cok[0]]).kirli, b = gece(cok).kirli;
    return [a === b && b > 0, `1 parsel ${a}, 4 parsel ${b}`];
  });
}
dene('8.9 kiralik bina odasinda (ic mekan) kazik ve tabela yok, bugunku cizgi durur', () => {
  const [ic, dis] = [true, false].map((indoor) => sahneKur([parsel('oda', 100, 100)], { oyuncu: [148, 150], indoor }).kare());
  const n = (k) => cizilen(k, KAZIK).length + cizilen(k, TABELA).length;
  return [n(ic) === 0 && ic.cizgi === 1 && n(dis) === 5, `icerde ${n(ic)}, disarida ${n(dis)}`];
});

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
