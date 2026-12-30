/**
 * GECE ISIGI: DITHERING - client/js/render/isikResmi.js, renderer._isiklariIsle, shared/nesne.js yuzOnu.
 * Tasarim: docs/superpowers/specs/2026-12-26-isik-dithering-design.md. Sunucu gerekmez.
 *
 *   5.1 isikAlfasi: menzil keskin, merkez bugunku guc, noktalarin ortalamasi puruzsuz deger, tek yonlu
 *   5.2 isikResmi: ayni yaricap ayni tuval, halka cizgisi degil nokta, onbellek tavani
 *   5.3 desen dunya izgarasinda: iki duran isik ve kayan kamera ayni esikleri kullanir
 *   5.4 golge: isik cokgenin disina tasmaz; duran isik saklanan resimden kirpilmadan, tek kopyayla; ne zaman yenilenir;
 *       yuruyen isik tuval kurmaz; saklanan resim sayisi tavanli
 *   5.5 titreme: parlaklik kisilir, tam gucu asmaz; acik alev buyuyup kuculur, kenari yanip sonmez; metin kimlikli isik cizilir
 *   5.6 yuzler puruzsuz maskeden: dikey cizgi yok; isik yokken ikinci maske yok; pahali okuma artmaz; alacakaranlik
 *   5.7 yuzOnu: ayagin alti nesnenin kendi isik kesen karosuysa ornek o karonun altindan; gercek haritada cadir, kapi
 *
 * Goruntu, pikseli gercekten hesaplayan sahte tuvalde olculur (tests/_sahte-tuval.mjs), kod metninden degil.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(s, c, sonraki) { return s.startsWith('/shared/') ? { url: pathToFileURL(ROOT + s).href, shortCircuit: true } : sonraki(s, c); },
});

let pass = 0, fail = 0;
const ok = (ad, kosul, ayrinti = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
};
console.log('=== GECE ISIGI: DITHERING ===\n');

const { Tuval, SAYAC, icinde } = await import('./_sahte-tuval.mjs');
const { Renderer } = await import('../client/js/render/renderer.js');
const { BAYER4, isikAlfasi, isikResmi, RESIM_TAVANI, DEPO_TAVANI, DURMA_MS } = await import('../client/js/render/isikResmi.js');
const { Data } = await import('../client/js/assets.js');
const { ENTITY, LIGHT_BANDS, LIGHT_BAND_ALPHA, LIGHT_FLICKER, CAM_TITREME, ALEV_BUYUME } = await import('../shared/constants.js');
const { NESNE, nesneleriCoz, tabanHucreleri, yuzOnu } = await import('../shared/nesne.js');
const { Collider } = await import('../shared/movement.js');
const { hasLineOfSight } = await import('../shared/shadow.js');
const { TiledMap } = await import('../shared/tiledMap.js');
const { tileShadowTable } = await import('../shared/tiles.js');
const { readTilesetDefs } = await import('../server/game/tilesetDefs.js');
Data.lights = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lights.json'), 'utf8'));

const BASAMAK = Array.from({ length: LIGHT_BANDS + 1 }, (_, k) => 1 - (1 - LIGHT_BAND_ALPHA) ** k);
const ISINMA = 9;
const TAM = BASAMAK[LIGHT_BANDS], yakin = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
/** Isigin ortasi titremenin en sonuk aninda bile bundan cok karanlik siler. */
const EN_SONUK = TAM * (1 - 2 * LIGHT_FLICKER) - 0.03;

/* --- 5.1 ------------------------------------------------------------------------------------------------ */
console.log('--- 5.1) formul ---');
{
  ok('5.1a BAYER4: 16 esik, hepsi 0 ile 1 arasinda, her biri bir kez', BAYER4.length === 16 && new Set(BAYER4).size === 16 && BAYER4.every((b) => b > 0 && b < 1));
  const R = [64, 88, 104, 132], d = [];
  for (const r of R) for (let i = 0; i <= 400; i++) d.push([r * i / 400 * 1.1, r]);
  const hepsi = [null, ...BAYER4];
  ok('5.1b menzil keskin: d >= r iken hic isik yok', d.filter(([x, r]) => x >= r).every(([x, r]) => hepsi.every((b) => isikAlfasi(x, r, b) === 0)));
  ok('5.1c merkezde silinen karanlik eskisi kadar (1 - 0.66^5)', hepsi.every((b) => yakin(isikAlfasi(0, 104, b), TAM)), `${TAM.toFixed(4)}`);
  const ic = d.filter(([x, r]) => x < r), sapma = ic.map(([x, r]) => Math.abs(BAYER4.reduce((t, b) => t + isikAlfasi(x, r, b), 0) / 16 - isikAlfasi(x, r, null)));
  ok('5.1d 16 esigin ortalamasi puruzsuz degerden en cok 0.03 uzak', Math.max(...sapma) <= 0.03, `en cok ${Math.max(...sapma).toFixed(4)}`);
  // Eski cizim: i = 1..5 halkanin yaricapi r x i / 5; icinde kalinan her halka karanligin 0.34'unu siler. Bir basamak boyunca ortalama
  const eski = (x, r) => { let k = 0; for (let i = 1; i <= LIGHT_BANDS; i++) if (x < r * i / LIGHT_BANDS) k++; return BASAMAK[k]; };
  const ort = (f, r, a, b) => { let t = 0; for (let i = 0; i < 200; i++) t += f(a + (b - a) * (i + 0.5) / 200, r); return t / 200; };
  const bant = [1, 2, 3, 4].map((i) => Math.abs(ort((x, r) => isikAlfasi(x, r, null), 100, i * 20 - 10, i * 20 + 10) - ort(eski, 100, i * 20 - 10, i * 20 + 10)));
  ok('5.1e parlaklik bugunku halkalarin ortalamasi', Math.max(...bant) <= 0.03, bant.map((v) => v.toFixed(3)).join(' '));
  const sirali = [...BAYER4].sort((a, b) => a - b), adim = ic.every(([x, r]) => { const v = sirali.map((b) => isikAlfasi(x, r, b)); return v.every((y, i) => !i || y >= v[i - 1]) || v.every((y, i) => !i || y <= v[i - 1]); });
  ok('5.1f esik buyudukce alfa tek yonde degisir', adim);
  ok('5.1g noktalar yalniz basamak degerlerini alir, komsu iki basamagi', ic.every(([x, r]) => { const k = new Set(BAYER4.map((b) => BASAMAK.findIndex((v) => yakin(v, isikAlfasi(x, r, b))))); return !k.has(-1) && Math.max(...k) - Math.min(...k) <= 1; }));
  ok('5.1h merkezden disari hep azalir (ayni esikte)', hepsi.every((b) => { let o = 2; for (let x = 0; x <= 104; x += 0.5) { const v = isikAlfasi(x, 104, b); if (v > o + 1e-9) return false; o = v; } return true; }));
}

/* --- 5.2 ------------------------------------------------------------------------------------------------ */
console.log('\n--- 5.2) isik resmi ---');
{
  const r = 104, a = isikResmi(r), p = isikResmi(r, { puruzsuz: true }), al = (cv, x, y) => cv.px[(y * cv.width + x) * 4 + 3];
  ok('5.2a kenar 2r; ayni yaricap ayni tuval; noktali ve puruzsuz ayri', a.width === 2 * r && a.height === 2 * r && isikResmi(r) === a && isikResmi(r, { puruzsuz: true }) === p && p !== a);
  let disi = 0, ici = 0;
  for (let y = 0; y < 2 * r; y++) for (let x = 0; x < 2 * r; x++) { const d = Math.hypot(x + 0.5 - r, y + 0.5 - r); if (d >= r) disi += al(a, x, y) + al(p, x, y); else if (d < r * 0.88 && !al(a, x, y)) ici++; }
  ok('5.2b menzilin disi bos (kosegen, eksen), ici bastan basa isikli', disi === 0 && ici === 0 && al(a, 0, 0) === 0, `disarida ${disi}, bos ${ici}`);
  const satir = Array.from({ length: r }, (_, i) => BASAMAK.findIndex((v) => yakin(v, al(a, r + i, r), 0.003))), degisim = {};
  for (let i = 1; i < r; i++) if (satir[i] !== satir[i - 1]) { const k = Math.max(satir[i], satir[i - 1]); degisim[k] = (degisim[k] ?? 0) + 1; }
  ok('5.2c komsu basamaklar arasi nokta nokta gecer: satirda en az iki degisim (halka cizgisi bir kez degisirdi)', !satir.includes(-1) && [1, 2, 3, 4, 5].every((k) => degisim[k] >= 2), JSON.stringify(degisim));
  const fark = Array.from({ length: r - 1 }, (_, i) => Math.abs(al(p, r + i + 1, r) - al(p, r + i, r)));
  ok('5.2d puruzsuz resimde komsu pikseller arasi fark kucuk', Math.max(...fark) <= 0.02, `en cok ${Math.max(...fark).toFixed(4)}`);
  const N = RESIM_TAVANI + 20; for (let i = 0; i < N; i++) isikResmi(5 + i);
  SAYAC.tuval = 0; for (let i = 0; i < RESIM_TAVANI; i++) isikResmi(5 + N - 1 - i); const taze = SAYAC.tuval; isikResmi(5);
  ok('5.2e onbellek tavani: son kullanilanlar durur, en eskisi atilir', RESIM_TAVANI <= 64 && taze === 0 && SAYAC.tuval === 1, `tavan ${RESIM_TAVANI}`);
}

/* --- Sahne: gercek _drawLight, gercek Collider; harita, dunya ve tuval sahte ------------------------------ */
const RENK = [10, 16, 40], KARANLIK = 0.95;
/** isiklar: { x, y, r } haritanin duran isiklari; duvarlar: 'tx,ty'; varliklar: entity'ler; atesler: yildirim atesleri. */
function sahne({ isiklar = [], duvarlar = [], varliklar = [], atesler = [], kam = [0, 0], w = 240, h = 180, isik = 0.05, map = null } = {}) {
  const duvar = new Set(duvarlar);
  map ||= { objectLayers: { lights: isiklar.map((l, i) => ({ id: i + 1, kind: l.tur ?? 'torch', x: l.x, y: l.y, props: { radius: l.r } })) }, isOpaqueTile: (x, y) => duvar.has(`${x},${y}`), tileShadesRow: (x, y) => duvar.has(`${x},${y}`) };
  const cv = new Tuval(), ana = new Tuval(); cv.width = ana.width = w; cv.height = ana.height = h;
  const lc = cv.getContext('2d'), durum = { isik, hava: null, kaynak: null, cizim: 0 };
  const R = Object.assign(Object.create(Renderer.prototype), {
    ctx: ana.getContext('2d'), lightCanvas: cv, lightCtx: lc, cam: { x: kam[0], y: kam[1], w, h }, fires: atesler, tilemap: null, canli: null,
    _golgeler: new Map(), _npcYon: new Map(), _local: { renderX: () => 0, renderY: () => 0 }, _emitNoktalari: () => null, _isikParca: {},
    world: { map, collider: new Collider(map), indoor: false, sceneId: 'a', selfId: -1, currentLight: () => durum.isik, currentTint: () => RENK, weatherMix: () => durum.hava,
      entities: new Map(varliklar.map((e) => [e.id, e])), _collisionBoxOf: () => null },
    _spriteFileOf: () => null, _spriteBoxOf: (e) => ({ w: e.n?.w ?? e.w, h: e.n?.h ?? e.h }),
    _drawEntity(g, it) { const { w: en, h: boy } = this._spriteBoxOf(it.e); g.fillStyle = 'rgb(200, 120, 60)'; g.fillRect(it.sx - en / 2, it.sy - boy, en, boy); },
  });
  const yuz = R._drawLitFaces; R._drawLitFaces = function (l, liste, t, guc, isikL, kaynak) { durum.kaynak = kaynak; return yuz.call(this, l, liste, t, guc, isikL, kaynak); };
  const ciz = lc.drawImage; lc.drawImage = function (...a) { durum.cizim++; return ciz.apply(this, a); };
  /** Bir kare; sayaclar yalniz bu karenin. */
  const kare = (t = 1000, liste = []) => { SAYAC.kirli = SAYAC.kirp = SAYAC.tuval = SAYAC.cagri = durum.cizim = 0; R._drawLight(liste, t); return { kirli: SAYAC.kirli, kirp: SAYAC.kirp, tuval: SAYAC.tuval, cagri: SAYAC.cagri, cizim: durum.cizim, px: cv.px.slice() }; };
  /** Ekran pikselinde perdenin silinen orani, 0..1. */
  const silinen = (x, y, k = cv) => 1 - k.px[(y * k.width + x) * 4 + 3] / KARANLIK;
  return { R, cv, kare, silinen, durum, map };
}
/** Iki goruntunun en cok ayrildigi deger. */
const enFark = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
/** Titremenin o andaki carpani: merkez pikselin silineni / tam guc. */
const carpan = (s, x, y) => s.silinen(x, y) / TAM;
/** Alevin en kucuk ve en buyuk yaricapi. */
const alevBoyu = (r) => { const halka = 4 * Math.round(r * ALEV_BUYUME / 4); return [r - halka / 2, r + halka / 2]; };
/** Alevin d uzaktaki pikselde sildigi, parlaklik carpani c iken: kucuk hali + buyuk haline tamamlayan halka. c = 1 en buyuk, 1 - 2 x LIGHT_FLICKER en kucuk. */
const alevAlfasi = (d, r, esik, c) => { const [k, b] = alevBoyu(r), a = isikAlfasi(d, k, esik), nefes = 1 - (1 - c) / (2 * LIGHT_FLICKER); return 1 - (1 - c * a) * (1 - c * nefes * (1 - (1 - isikAlfasi(d, b, esik)) / (1 - a))); };

/* --- 5.3 ------------------------------------------------------------------------------------------------ */
console.log('\n--- 5.3) dunya izgarasi ---');
{
  /** Her pikselin silineni, esigi DUNYA pikselinden okunan formule esit mi? */
  const desen = (s, mx, my, r) => {
    const { x: kx, y: ky } = s.R.cam, c = carpan(s, mx - kx, my - ky); let en = 0;
    for (let y = 0; y < s.cv.height; y++) for (let x = 0; x < s.cv.width; x++) {
      const wx = x + kx, wy = y + ky, d = Math.hypot(wx + 0.5 - mx, wy + 0.5 - my);
      en = Math.max(en, Math.abs(s.silinen(x, y) - alevAlfasi(d, r, BAYER4[(((wy % 4) + 4) % 4) * 4 + (((wx % 4) + 4) % 4)], c)));
    }
    return en;
  };
  const f = [[0, 0], [1, 0], [2, 3], [3, 1], [0, 2]].map(([a, b]) => { const s = sahne({ isiklar: [{ x: 120 + a, y: 90 + b, r: 60 }] }), v = []; for (let i = 0; i < 3; i++) { s.kare(); v.push(desen(s, 120 + a, 90 + b, 60)); } return Math.max(...v); });
  ok('5.3a merkezi 1, 2, 3 px kaymis duran isiklarda ayni dunya pikselinin esigi ayni', Math.max(...f) < 0.006, `en cok ${Math.max(...f).toFixed(4)}`);
  const s = sahne({ isiklar: [{ x: 120, y: 90, r: 60 }] }), k = [];
  for (const [x, y] of [[0, 0], [0, 0], [1, 0], [2, 3], [-3, 5], [7, -2]]) { s.R.cam.x = x; s.R.cam.y = y; s.kare(); k.push(desen(s, 120, 90, 60)); }
  ok('5.3b kamera kayinca duran isigin deseni dunyada yerinde kalir', Math.max(...k) < 0.006, `en cok ${Math.max(...k).toFixed(4)}`);
}

/* --- 5.4 ------------------------------------------------------------------------------------------------ */
console.log('\n--- 5.4) golge ve saklanan resim ---');
{
  const DUVAR = ['9,3', '9,4', '9,5', '9,6', '5,7', '6,7'], isik = { x: 120, y: 90, r: 60 };
  const s = sahne({ isiklar: [isik], duvarlar: DUVAR, varliklar: [] }), nesneVar = [{ sx: 20, sy: 170, wx: 20, wy: 170, e: { id: 9, t: ENTITY.PLAYER, w: 8, h: 8 } }];
  const occ = s.R.world.collider.occluders(120, 90, 80), K = [-1, 0, 1];
  /** Isik bu pikseli (ya da bir komsusunu) goruyor mu: cokgenden bagimsiz, tek isinla. */
  const goren = (x, y) => K.some((b) => K.some((a) => hasLineOfSight(120, 90, x + 0.5 + a, y + 0.5 + b, occ)));
  /** [isigin gormedigi yere sizan, cokgenin icinde karanlik kalan] piksel sayisi. */
  const tasma = (cv) => { const { poly } = s.R._golgeler.get('m1'); let sizan = 0, sonuk = 0; for (let y = 0; y < 140; y++) for (let x = 0; x < 240; x++) { const v = s.silinen(x, y, cv), d = Math.hypot(x + 0.5 - 120, y + 0.5 - 90); if (v > 0.002 && (d >= alevBoyu(60)[1] || !goren(x, y))) sizan++; if (d < 50 && icinde(x + 0.5, y + 0.5, poly) && v < 0.1) sonuk++; } return [sizan, sonuk]; };
  s.kare(1000, nesneVar); const t1 = [tasma(s.cv), tasma(s.durum.kaynak)]; s.kare(1000, nesneVar); s.kare(1000, nesneVar); const t3 = [tasma(s.cv), tasma(s.durum.kaynak)];
  ok('5.4a isik golge cokgeninin disina tasmaz, icini aydinlatir (noktali ve puruzsuz maske, ilk ve sonraki kareler)', s.durum.kaynak !== s.cv && [...t1, ...t3].flat().every((n) => n === 0), JSON.stringify([t1, t3]));
  const COK = Array.from({ length: 6 }, (_, i) => ({ x: 20 + i * 40, y: 60 + (i % 3) * 30, r: 40 })), c = sahne({ isiklar: COK, duvarlar: DUVAR }), bir = c.kare(); for (let i = 0; i < 5; i++) c.kare();
  const d = c.kare(); const fn = sahne({ isiklar: COK.map((l) => ({ ...l, tur: 'lantern' })), duvarlar: DUVAR }); for (let i = 0; i < 6; i++) fn.kare(); const e1 = fn.kare();
  ok('5.4c duran isik kirpilmadan cizilir: fener tek kopya, alev halkasiyla iki; tuval kurulmaz', [d, e1].every((q) => q.kirp === 0 && q.tuval === 0) && d.cizim === 2 * COK.length && e1.cizim === COK.length, `${COK.length} isik: alev ${d.cizim}, fener ${e1.cizim} kopya, ${d.tuval} tuval`);
  // Hazirlik karelere yayilir: ilk karede cogu isik henuz kirpilarak cizilir, goruntu yine ayni
  ok('5.4b saklanan resim kirpilarak cizilenin aynisi', bir.kirp > 4 && enFark(bir.px, d.px) < 0.004, `ilk karede ${bir.kirp} kirpma, fark ${enFark(bir.px, d.px).toFixed(4)}`);

  /** Degisiklikten sonra: goruntu ayni sahnenin SIFIRDAN cizilenine esit, sonra yine kirpilmadan. */
  const yenilenir = (degis, yeni) => { const a = sahne({ isiklar: [isik], duvarlar: DUVAR }), once = (a.kare(), a.kare(), a.kare()).px; degis(a); const hemen = a.kare().px; for (let i = 0; i < 4; i++) a.kare(1000 + DURMA_MS); const son = a.kare(), b = yeni(); b.kare(); const taze = b.kare().px; return { degisti: enFark(once, taze) > 0.1, hemen: enFark(hemen, taze) < 0.004, son: enFark(son.px, taze) < 0.004, kirp: son.kirp }; };
  const engel = { x: 100, y: 96, w: 14, h: 8, opaque: true }, tazeEngel = () => { const b = sahne({ isiklar: [isik], duvarlar: DUVAR }); b.R.world.collider.addBlocker(7, engel); return b; };
  const v = { surum: yenilenir((a) => a.R.world.collider.addBlocker(7, engel), tazeEngel),
    yaricap: yenilenir((a) => { a.durum.hava = { radiusMult: 0.8 }; }, () => { const b = sahne({ isiklar: [isik], duvarlar: DUVAR }); b.durum.hava = { radiusMult: 0.8 }; return b; }) };
  const tezgah = (x) => ({ id: 3, t: ENTITY.STATION, k: 'ates', rx: x, ry: 98 }); Data.stations = { ates: { light: { radius: 60 } } };
  { const a = sahne({ varliklar: [tezgah(120)], duvarlar: DUVAR }), once = (a.kare(), a.kare(), a.kare()).px; a.R.world.entities.get(3).rx = 104; const hemen = a.kare().px; for (let i = 0; i < 4; i++) a.kare(1000 + DURMA_MS); const son = a.kare(), b = sahne({ varliklar: [tezgah(104)], duvarlar: DUVAR }), taze = (b.kare(), b.kare()).px; v.yer = { degisti: enFark(once, taze) > 0.1, hemen: enFark(hemen, taze) < 0.004, son: enFark(son.px, taze) < 0.004, kirp: son.kirp }; }
  ok('5.4d engel, yaricap ya da yer degisince goruntu hemen yenisi; saklanan resim de yenilenir', Object.values(v).every((q) => q.degisti && q.hemen && q.son && q.kirp === 0), JSON.stringify(v));
  { const a = sahne({ isiklar: COK }); for (let i = 0; i < 6; i++) a.kare(); a.R.world.collider.addBlocker(8, { x: 5000, y: 5000, w: 14, h: 8, opaque: true }); const q = a.kare();
    ok('5.4e uzakta bir engel degisince (agac kesildi) saklanan resimler durur', q.kirp === 0 && q.tuval === 0 && q.cizim === 2 * COK.length, `${q.kirp} kirpma, ${q.tuval} tuval`);
    // Golge kaydi yeni surumu benimser: ayni degisiklik icin engeller her karede bir daha taranmaz
    const col = a.R.world.collider, asil = col.occluders; let tarama = 0; col.occluders = (...k) => { tarama++; return asil.apply(col, k); }; a.kare();
    ok('5.4j uzaktaki degisiklikten sonraki ikinci karede engeller yeniden taranmaz', tarama === 0, `${tarama} tarama`); }
  // Havada menzil degisirken (8 sn gecis) her piksellik adimda resim yeniden hazirlanmaz: once durmasi beklenir
  { const a = sahne({ isiklar: [{ x: 120, y: 90, r: 100 }], duvarlar: DUVAR }); a.kare(); a.kare();
    const ilk = a.R._isikDeposu._m.get('m1').kayit, hava = (r) => ({ radiusMult: r / 100 }), t = (i) => 1000 + i * 16;
    /** Ayni menzil ve anda sifirdan cizilen sahne. */
    const taze = (r, an) => { const b = sahne({ isiklar: [{ x: 120, y: 90, r: 100 }], duvarlar: DUVAR }); b.durum.hava = hava(r); return b.kare(an).px; };
    let hazirlanan = 0, fark = 0, enCok = 0;
    for (let i = 1; i <= 60; i++) { a.durum.hava = hava(100 - i); const q = a.kare(t(i)); enCok = Math.max(enCok, q.cagri); if (a.R._isikDeposu._m.get('m1').kayit !== ilk) hazirlanan++; fark = Math.max(fark, enFark(q.px, taze(100 - i, t(i)))); }
    // 5 cizim: iki maskede alev ve halkasi, sonra maskenin ekrana inisi; resim hazirlansaydi 9 olurdu
    ok('5.4k menzil her karede 1 px degisirken (60 kare) resim hazirlanmaz, isik her karede dogru', hazirlanan === 0 && enCok === 5 && fark < 0.004, `${hazirlanan} karede yeni resim, en cok ${enCok} cizim, fark ${fark.toFixed(4)}`);
    const erken = a.kare(t(60) + DURMA_MS - 1).kirp; a.kare(t(60) + DURMA_MS); const son = a.kare(t(60) + DURMA_MS);
    ok('5.4l menzil 0.3 sn sabit kalinca yeniden saklanir', erken === 2 && son.kirp === 0 && son.cizim === 2 && a.R._isikDeposu._m.get('m1').kayit !== ilk && enFark(son.px, taze(40, t(60) + DURMA_MS)) < 0.004, `once ${erken}, sonra ${son.kirp} kirpma`); }

  const mesale = { id: 5, t: ENTITY.PLAYER, rx: 60, ry: 98, lt: 50 }, y = sahne({ varliklar: [mesale] }); y.kare(0); const goreli = (x) => { const o = []; for (let b = 40; b < 140; b++) for (let a = -50; a < 50; a++) o.push(y.silinen(x + a, b)); return Float32Array.from(o); };
  /** Desen isigin kendi izgarasinda: beklenen formul, o anki parlaklikla. */
  const desenFarki = () => { const X = Math.round(mesale.rx), c = carpan(y, X, 90), ex = X - alevBoyu(50)[0], ey = 90 - alevBoyu(50)[0]; return enFark(goreli(X), Float32Array.from({ length: 100 * 100 }, (_, i) => { const a = X - 50 + i % 100, b = 40 + Math.floor(i / 100); return alevAlfasi(Math.hypot(a + 0.5 - X, b + 0.5 - 90), 50, BAYER4[((b - ey) & 3) * 4 + ((a - ex) & 3)], c); })); };
  const yuru = []; let kayma = 0;
  for (let i = 1; i <= 30; i++) { mesale.rx = 60 + i * 0.4; yuru.push(y.kare(i * 5)); kayma = Math.max(kayma, desenFarki()); }
  // 5 cizim: iki maskede alev ve halkasi, maskenin ekrana inisi. Her adimda saklanacak resim hazirlansaydi daha cok olurdu
  ok('5.4f yuruyen isik (elde mesale) saklanmaz: hicbir karede tuval kurulmaz, resim hazirlanmaz; desen isikla gider', yuru.every((q) => q.tuval === 0 && q.kirp === 2 && q.cagri === 5) && kayma < 0.01, `en cok ${Math.max(...yuru.map((q) => q.cagri))} cizim, fark ${kayma.toFixed(4)}`);
  mesale.rx = 80; y.kare(1000); y.kare(1001); const once = desenFarki(); for (let i = 0; i < 3; i++) y.kare(1001 + DURMA_MS); const dur = y.kare(1001 + DURMA_MS), sonra = desenFarki();
  ok('5.4g mesaleyle durunca o da saklanir (kalabalik meydan), deseni ziplamaz', dur.kirp === 0 && dur.cizim === 2 && Math.max(once, sonra) < 0.01, `${dur.kirp} kirpma, fark ${once.toFixed(4)} / ${sonra.toFixed(4)}`);

  // Tavandan cok isik ayni ekranda: fazlasi kirpilarak cizilir, saklananlar her karede birbirini atmaz
  const COKLU = DEPO_TAVANI + 12, dizi = (n) => Array.from({ length: n }, (_, i) => ({ x: 8 + (i % 14) * 16, y: 8 + Math.floor(i / 14) * 16, r: 6 }));
  const e = sahne({ isiklar: dizi(COKLU), w: 230, h: 100 }); for (let i = 0; i < COKLU; i++) e.kare(); const f1 = e.kare(), f2 = e.kare();
  ok('5.4h ekranda tavandan cok isik: fazlasi kirpilir, saklanan resimler donup durmaz, hepsi yanar', DEPO_TAVANI <= 96 && [f1, f2].every((q) => q.tuval === 0 && q.kirp === 12 * 2) && dizi(COKLU).every((l) => e.silinen(l.x, l.y) > EN_SONUK), `tavan ${DEPO_TAVANI}, ${f1.kirp} kirpma, ${f1.tuval} tuval`);
  // Uzun yuruyus: 400 isikli yol. Kurulan tuval sayisi isik sayisiyla degil tavanla sinirli
  const yol = sahne({ isiklar: Array.from({ length: 400 }, (_, i) => ({ x: 60 + i * 60, y: 25 + (i % 4), r: 20 + (i % 3) })), w: 70, h: 50 }); let toplam = 0;
  for (let x = 0; x < 24000; x += 60) { yol.R.cam.x = x; toplam += yol.kare().tuval; }
  ok('5.4i buyuk haritada yururken bellek buyumez: kurulan tuval tavanla sinirli', toplam <= 2 * DEPO_TAVANI + RESIM_TAVANI + 4 + 3 * 17, `400 isik, ${toplam} tuval`);
}

/* --- 5.5 ------------------------------------------------------------------------------------------------ */
console.log('\n--- 5.5) titreme ---');
{
  /** Isigin 3 sn'lik titremesi, 30 Hz, yalniz isigin sigdigi ekranda: her karede [merkezde silinen, kapladigi alan / merkez, orta satirin sag yarisi]. */
  const izi = (tur) => { const s = sahne({ isiklar: [{ x: 68, y: 68, r: 60, tur }], w: 136, h: 136 }), V = []; s.kare(0); for (let t = 0; t < 3000; t += 33) { s.kare(t); const m = s.silinen(68, 68); let alan = 0; for (let b = 2; b < 134; b += 3) for (let a = 2; a < 134; a++) alan += s.silinen(a, b); V.push([m, alan / m, Array.from({ length: 68 }, (_, i) => s.silinen(68 + i, 68))]); } return V; };
  const V = izi('torch'), C = izi('lantern'), oranla = (L, k) => Math.max(...L.map((v) => v[k])) / Math.min(...L.map((v) => v[k])), [kucuk, buyuk] = alevBoyu(60);
  // Alan yaricapin karesiyle gider: +-%6 yaricap, alanda en cok 1.25 kat
  const alevde = oranla(V, 1), camda = oranla(C, 1);
  ok('5.5a acik alev parlarken buyur, kisilirken kuculur; camin ardindaki isik buyumez', alevde > 1.12 && alevde < 1.3 && yakin(camda, 1, 0.002) && V.every((v) => v[2].every((q, i) => i < buyuk || q < 0.002)), `alan ${alevde.toFixed(3)} kat, fenerde ${camda.toFixed(3)}; yaricap ${kucuk}-${buyuk}`);
  // Yaricap adim adim degisseydi kenar noktalari 0 -> 0.34 yanip sonerdi
  const adim = Math.max(...V.slice(1).map((v, k) => Math.max(...v[2].map((q, i) => Math.abs(q - V[k][2][i]))))), kenar = Array.from({ length: buyuk - kucuk }, (_, i) => Math.max(...V.map((v) => v[2][kucuk + i]))).reduce((a, b) => Math.max(a, b));
  ok('5.5i buyurken kenar noktalari yanip sonmez, yavasca belirir', adim < 0.05 && kenar > 0.2, `kareler arasi en cok ${adim.toFixed(3)}, kenarda en cok ${kenar.toFixed(3)}`);
  const M = V.map((v) => v[0]), alt = Math.min(...M) / TAM, ust = Math.max(...M);
  ok('5.5b parlaklik en cok 2 x LIGHT_FLICKER kisilir, tam gucu asmaz, gercekten titrer', alt >= 1 - 2 * LIGHT_FLICKER - 0.002 && ust <= TAM + 0.002 && ust - Math.min(...M) > LIGHT_FLICKER * 0.8, `en az ${alt.toFixed(3)}, en cok ${ust.toFixed(4)} / ${TAM.toFixed(4)}`);
  const f = sahne({ atesler: [{ x: 120, y: 98, r: 60, t0: 123, until: 1e9, sahne: 'a' }] }); for (let i = 0; i < 3; i++) f.kare(2000);
  ok('5.5c metin kimlikli isik (yildirim atesi, fire123) cizilir', f.silinen(120, 90) > EN_SONUK && f.silinen(100, 90) > 0.3, `${f.silinen(120, 90).toFixed(3)}`);
  // Ic mekan: sabit isik 0.82, gece kurali yok; ocak tam gucle yanar
  const ic = sahne({ isiklar: [{ x: 120, y: 90, r: 60 }], isik: 0.82 }); ic.R.world.indoor = true; for (let i = 0; i < 3; i++) ic.kare(2000);
  const p = (x) => 1 - ic.cv.px[(90 * 240 + x) * 4 + 3] / 0.18;
  ok('5.5d ic mekanda isik tam guc', p(120) > TAM * (1 - 2 * LIGHT_FLICKER) - 0.01 && yakin(p(10), 0, 0.01), `${p(120).toFixed(3)}`);
  const iki = sahne({ isiklar: [{ x: 60, y: 90, r: 40 }, { x: 180, y: 90, r: 40 }] }), g = []; for (let t = 0; t < 3000; t += 210) { iki.kare(t); g.push(iki.silinen(60, 90) - iki.silinen(180, 90)); }
  ok('5.5e iki komsu isik ayni anda titremez', Math.max(...g) - Math.min(...g) > 0.01);
  // Fener camin ardinda: alev gibi oynamaz, hafifce soluklanir
  const oyna = (tur) => { const q = sahne({ isiklar: [{ x: 8, y: 8, r: 60, tur }], w: 16, h: 16 }), v = []; q.kare(0); for (let t = 0; t < 9000; t += 130) { q.kare(t); v.push(q.silinen(8, 8)); } return Math.max(...v) - Math.min(...v); };
  const alev = oyna('torch'), cam = oyna('lantern');
  ok('5.5f camin ardindaki isik (fener) alevin CAM_TITREME kati titrer', yakin(cam / alev, CAM_TITREME, 0.02) && alev > LIGHT_FLICKER, `alev ${alev.toFixed(3)}, fener ${cam.toFixed(3)}`);
  // Kullanici 0.07'lik yavas dalgayi goremedi: titreme GOZLE GORULSUN, ama flas gibi carpmasin.
  // 12 sn, 30 Hz; oynama = en parlak ve en sonuk %5'in disi (tek tuk uc degil, surekli gorulen fark)
  const izle = (tur) => { const q = sahne({ isiklar: [{ x: 8, y: 8, r: 60, tur }], w: 16, h: 16 }), v = []; q.kare(0); for (let t = 0; t < 12000; t += 33) { q.kare(t); v.push(q.silinen(8, 8)); } const z = [...v].sort((m, n) => m - n), n = v.length; let don = 0, yon = 0, son = v[0]; for (const k of v) { if (Math.abs(k - son) > 0.05) { const y = Math.sign(k - son); if (y !== yon) don++; yon = y; son = k; } } return { oynama: 1 - z[Math.floor(n * 0.05)] / z[Math.floor(n * 0.95)], adim: Math.max(...v.slice(1).map((k, i) => Math.abs(k - v[i]))), don: don / 12, orta: v.reduce((m, k) => m + k, 0) / n }; };
  const A = izle('torch'), F = izle('lantern'), yaz = (q) => `oynama %${(q.oynama * 100).toFixed(1)}, kare basi en cok ${q.adim.toFixed(3)}, saniyede ${q.don.toFixed(1)} donus, ortalama ${q.orta.toFixed(3)}`;
  ok('5.5g titreme gozle gorulur: alev en az %20, fener en az %13 oynar', A.oynama >= 0.2 && F.oynama >= 0.13, `${yaz(A)} | ${yaz(F)}`);
  ok('5.5h ama flas gibi carpmaz: kareler arasi yumusak, saniyede en cok 6 donus, isik ortalamada sonuk kalmaz', A.adim < 0.07 && A.don > 1 && A.don <= 6 && A.orta > TAM * 0.85, yaz(A));
}

/* --- 5.6 ------------------------------------------------------------------------------------------------ */
console.log('\n--- 5.6) yuzler puruzsuz maskeden ---');
/** Harita nesnesi olan liste ogesi (ayak x, y dunya px; tabani genislige esit). */
const oge = (n, kam = { x: 0, y: 0 }) => ({ sx: n.x - kam.x, sy: n.y - kam.y, wx: n.x, wy: n.y, e: { id: `n${n.id ?? 1}`, t: NESNE, n } });
const nesne = (ek) => ({ id: 1, x: 120, y: 80, w: 120, h: 24, flipX: false, tabanPx: { dx: -60, dy: -8, w: 120, h: 8 }, ...ek });
{
  const s = sahne({ isiklar: [{ x: 120, y: 110, r: 104 }] }), n = nesne(); for (let i = 0; i < 3; i++) s.kare(1000, [oge(n)]);
  const sutun = (y) => Array.from({ length: 120 }, (_, i) => s.cv.px[(y * 240 + 60 + i) * 4 + 3]), fark = (v) => Math.max(...v.slice(1).map((q, i) => Math.abs(q - v[i])));
  const yuz = [58, 66, 78].map((y) => fark(sutun(y))), yer = fark(sutun(84));
  ok('5.6a genis nesnenin yuzunde komsu sutunlar arasi fark en cok 0.02 (yer noktali kalir)', Math.max(...yuz) <= 0.02 && yer > 0.1, `yuz ${Math.max(...yuz).toFixed(4)}, yer ${yer.toFixed(3)}`);
  let en = 0; for (let x = 64; x < 172; x += 4) { let t = 0; for (let b = 80; b < 84; b++) for (let a = 0; a < 4; a++) t += s.cv.px[(b * 240 + x + a) * 4 + 3] / 16; en = Math.max(en, Math.abs(t - s.cv.px[(70 * 240 + x + 2) * 4 + 3])); }
  ok('5.6b yuzun karanligi onundeki yerin ortalamasi kadar', en < 0.05, `en cok ${en.toFixed(3)}`);
  const b = sahne({}); b.kare(1000, [oge(n)]); const q = b.kare(1000, [oge(n)]);
  ok('5.6c isik yokken ikinci maske kurulmaz, yuz perdeden okur', (b.durum.kaynak ?? b.cv) === b.cv && q.tuval === 0 && yakin(b.silinen(120, 70), 0, 0.002));
  const L = Array.from({ length: 8 }, (_, i) => ({ x: 20 + i * 28, y: 110, r: 50 })), liste = Array.from({ length: 20 }, (_, i) => oge(nesne({ id: i + 1, x: 12 + i * 11, y: 60 + (i % 5) * 20, w: 10, h: 16, tabanPx: { dx: -4, dy: -4, w: 8, h: 4 } })));
  const c = sahne({ isiklar: L }), isinma = []; for (let i = 0; i < 8; i++) isinma.push(c.kare(1000, liste).kirli); const kirli = c.kare(1000, liste).kirli;
  // Eski cizimde de 4: isik maskesi (yuzler okur), siluet sayfasi, yuz sayfasi, maskenin ekrana inisi
  ok('5.6d karede pahali okuma eskisinden cok degil (4)', kirli <= 4, `${kirli}`);
  ok('5.6h saklanan resimler hazirlanirken karede pahali okuma en cok 9', Math.max(...isinma) <= ISINMA, isinma.join(' '));
  // Alt kenar: ornek satiri ekranin altinda kalan nesne de aydinlik (ayagi karosunun ortasinda, karo isigi kesiyor)
  const alt = nesne({ x: 120, y: 173, w: 14, h: 20, tabanPx: { dx: -7, dy: -10, w: 14, h: 10 } }), a = sahne({ isiklar: [{ x: 120, y: 200, r: 60 }], duvarlar: ['7,10'], h: 175 }); for (let i = 0; i < 3; i++) a.kare(1000, [oge(alt)]);
  ok('5.6e ekranin alt kenarindaki nesnenin onu ekran disinda kalsa da yuzu aydinlik', a.silinen(120, 165) > 0.4, `${a.silinen(120, 165).toFixed(3)}`);
  const kor = sahne({ isiklar: [{ x: 20, y: 20, r: 30 }], duvarlar: ['7,10'], h: 175 }); for (let i = 0; i < 3; i++) kor.kare(1000, [oge(alt)]);
  ok('5.6f ayni yerde isik yoksa karanlik kalir', kor.silinen(20, 20) > EN_SONUK && Math.abs(kor.silinen(120, 165)) < 0.003, `${kor.silinen(120, 165).toFixed(3)}`);
  // Alacakaranlik: guc 0 -> 1 arasinda ne yer ne yuz ziplar
  const z = sahne({ isiklar: [{ x: 120, y: 110, r: 104 }], isik: 0.86 }), yerV = [], yuzV = []; for (let i = 0; i < 4; i++) { z.durum.isik = 0.7; z.kare(1000, [oge(n)]); }
  for (let v = 0.86; v > 0.735; v -= 0.005) { z.durum.isik = v; z.kare(1000, [oge(n)]); const p = 1 - v, o = (x, y) => 1 - z.cv.px[(y * 240 + x) * 4 + 3] / p; yerV.push(o(120, 105)); yuzV.push(o(120, 70)); }
  const adim = (v) => Math.max(...v.slice(1).map((x, i) => x - v[i])), artar = (v) => v.every((x, i) => !i || x >= v[i - 1] - 0.003);
  ok('5.6g alacakaranlikta isik yavas gelir: 0.85 ustunde yok, sonra basamaksiz', [yerV, yuzV].every((v) => Math.abs(v[0]) < 0.003 && v.at(-1) > 0.6 && adim(v) < 0.06 && artar(v)), `adim ${adim(yerV).toFixed(3)} / ${adim(yuzV).toFixed(3)}, son ${yerV.at(-1).toFixed(2)} / ${yuzV.at(-1).toFixed(2)}`);
}

/* Isik tuvali karo ortasinda buyur (yakinlastirma, pencere boyu): yuzlerin okudugu ikinci maske de buyur */
{
  const L = [{ x: 260, y: 200, r: 80 }], n = nesne({ x: 260, y: 185, w: 20, h: 24, tabanPx: { dx: -8, dy: -8, w: 16, h: 8 } });
  const a = sahne({ isiklar: L }); for (let i = 0; i < 3; i++) a.kare(1000, [oge(n)]);
  a.cv.width = a.R.cam.w = 320; a.cv.height = a.R.cam.h = 240; a.R.ctx.canvas.width = 320; a.R.ctx.canvas.height = 240;
  const b = sahne({ isiklar: L, w: 320, h: 240 }); for (let i = 0; i < 3; i++) { a.kare(1000, [oge(n)]); b.kare(1000, [oge(n)]); }
  const yuz = (s) => { const o = []; for (let y = 162; y < 185; y++) for (let x = 250; x < 270; x++) o.push(s.silinen(x, y)); return o; };
  ok('5.6i isik tuvali buyuyunce yuzler yeni olcude sifirdan cizilenle ayni', Math.max(...yuz(b)) > 0.4 && enFark(yuz(a), yuz(b)) < 0.004, `fark ${enFark(yuz(a), yuz(b)).toFixed(4)}, en aydinlik ${Math.max(...yuz(a)).toFixed(3)} / ${Math.max(...yuz(b)).toFixed(3)}`);
}

/* --- 5.7 ------------------------------------------------------------------------------------------------ */
console.log('\n--- 5.7) kendi golgesinde kalan nesne ---');
{
  const opak = (...k) => { const s = new Set(k); return (x, y) => s.has(`${x},${y}`); }, n = (y, ek = {}) => nesne({ x: 168, y, w: 16, h: 24, tabanPx: { dx: -8, dy: -12, w: 16, h: 12 }, ...ek });
  ok('5.7a ayak karo sinirinda: bir piksel asagisi', yuzOnu(n(80), opak('10,4', '10,5')) === 1);
  ok('5.7b ayak karonun 13. pikselinde, taban karosu isigi kesiyor: alttaki karonun ilk satiri', yuzOnu(n(93), opak('10,5')) === 3 && Math.floor(93) + 3 === 96, `${yuzOnu(n(93), opak('10,5'))}`);
  ok('5.7c taban karosu isigi kesmiyor: bir piksel asagisi', yuzOnu(n(93), opak()) === 1 && yuzOnu(n(93), opak('11,5', '9,5', '10,6')) === 1);
  ok('5.7d kesirli ayak: ornek satiri yine alttaki karonun ilk satiri', Math.floor(92.6) + yuzOnu(n(92.6), opak('10,5')) === 96);
  // Taban ayagin yanina kaymis (dx 8..24): duz halde sag karo, aynada sol karo
  const kayik = (flipX) => n(93, { flipX, tabanPx: { dx: 8, dy: -12, w: 16, h: 12 } });
  ok('5.7e aynali nesnede taban da aynali', yuzOnu(kayik(false), opak('11,5')) === 3 && yuzOnu(kayik(true), opak('11,5')) === 1 && yuzOnu(kayik(true), opak('9,5')) === 3);
  ok('5.7f tabansiz nesne: bir piksel asagisi', yuzOnu(n(93, { tabanPx: null }), () => true) === 1);
  ok('5.7g alttaki karo baskasinin: orada durur (sonsuza inmez)', yuzOnu(n(93), () => true) === 3);
  // Kismi karo (kuyu, levha): isigi yalniz karonun ortasindaki leke keser, satir satir sorulur
  const leke = (x, y, s) => x === 10 && y === 5 && s >= 86 && s < 92;
  ok('5.7h karosu isigi yalniz ortasinda kesen nesne: ayak lekenin icindeyse alttaki karo, altindaysa bir piksel', yuzOnu(n(86), leke) === 10 && yuzOnu(n(91), leke) === 1 && yuzOnu(n(84), leke) === 1);
  // Cizimde: isigin onunde, ayagi kendi isik kesen karosunun ortasinda. Kapatinca (karo isigi kesmiyor) ayni sonuc beklenir
  const bak = (duvarlar) => { const s = sahne({ isiklar: [{ x: 168, y: 130, r: 80 }], duvarlar }), q = n(93); for (let i = 0; i < 3; i++) s.kare(1000, [oge(q)]); return s.silinen(168, 80); };
  ok('5.7i isigin onunde kendi karosunda duran nesne, karosu isigi kesmeyen kadar aydinlik', Math.abs(bak(['10,5']) - bak([])) < 0.12 && bak(['10,5']) > 0.4, `${bak(['10,5']).toFixed(3)} / ${bak([]).toFixed(3)}`);
}
{
  const REL = 'assets/maps/meadowbrook_ovasi.tmj', tmj = JSON.parse(fs.readFileSync(path.join(ROOT, REL), 'utf8'));
  // Oyundaki gibi: kismi karolar (agac govdesi, kuyu) data/tile_shadows.json'daki lekesiyle
  const map = new TiledMap(tmj, REL, { tilesetDefs: readTilesetDefs(tmj, path.join(ROOT, REL)), tileShadows: tileShadowTable(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tile_shadows.json'), 'utf8'))) });
  const nesneler = nesneleriCoz(map), kendiGolgesinde = (n, satir) => tabanHucreleri(n).some(([x, y]) => y === Math.floor(satir / 16) && map.tileShadesRow(x, y, satir)), golge = (tx, ty, y) => map.tileShadesRow(tx, ty, y);
  const duzelen = nesneler.filter((n) => kendiGolgesinde(n, Math.floor(n.y) + 1)), kalan = nesneler.filter((n) => kendiGolgesinde(n, Math.floor(n.y) + yuzOnu(n, golge)));
  ok('5.7j haritadaki hicbir nesnenin ornek satiri kendi karosunun golgesinde kalmaz', kalan.length === 0 && nesneler.every((n) => yuzOnu(n, golge) >= 1), `${nesneler.length} nesne, ${duzelen.length} tanesi bir piksel asagida kalirdi: ${[...new Set(duzelen.map((n) => n.ad))].join(', ')}`);
  map.objectLayers.lights = []; map.objectLayers.nesneler = [];     // yalniz testin isigi yansin
  /** Kendi golgesinden kurtulan ve onu acik olanlar (tam ve kismi isik kesen karo yok). Harita Tiled'da elle duzenlenir: olmayan ya da onu kapanan atlanir. */
  const ADLAR = ['cadir_deri', 'cadir_krem', 'mezar_kapi_direk', 'kuyu', 'yol_levhasi'], ortada = duzelen.filter((n) => { const alt = Math.floor((Math.floor(n.y) + 1) / 16), t = Math.floor(n.x / 16); return ADLAR.includes(n.ad) && [1, 2, 3].every((i) => [-1, 0, 1].every((a) => !map.opaque[(alt + i) * map.width + t + a])); });
  const sonuc = ortada.map((n) => { const kam = [Math.round(n.x) - 80, Math.round(n.y) - 80], s = sahne({ map, kam, w: 160, h: 160, atesler: [{ x: n.x, y: n.y + 48, r: 104, t0: 0, until: 1e9, sahne: 'a' }] }); for (let i = 0; i < 3; i++) s.kare(1000, [oge(n, s.R.cam)]); return { ad: n.ad, v: s.silinen(80, 80 - Math.round(n.h / 2)) }; });
  ok('5.7k haritada onunde (40 px guneyde) isik olan cadir, kapi diregi, kuyu aydinlanir', sonuc.every((q) => q.v > 0.45), sonuc.map((q) => `${q.ad} ${q.v.toFixed(2)}`).join(', ') || 'onu acik nesne kalmadi: hicbir sey sinanmadi');
}

/* --- 6) dort isik turu: eski turler --------------------------------------------------------------------- */
console.log('\n--- 6) dort isik turu: eski turler ayni ---');
const { createHash } = await import('node:crypto');
const { RESIM } = await import('./_sahte-tuval.mjs');
const { loadImages, PATHS } = await import('../client/js/assets.js');
const { canliUrlleri } = await import('../shared/canliCizim.js');
/* Sentetik hale resimleri (gercek cizim degisse de ozet oynamasin): her ad kendi renginde, yari saydam. */
for (const [i, url] of canliUrlleri().entries()) {
  const cv = new Tuval(); cv.width = 48; cv.height = 40;
  const g = cv.getContext('2d'); g.fillStyle = `rgba(${40 + i * 7 % 200}, 90, 60, 0.3)`; g.fillRect(0, 0, 48, 40);
  RESIM.set(url, cv);
}
await loadImages(canliUrlleri().map(PATHS.sprite));

/** Perdenin ve ekranin piksellerini bayt olarak ozete katar. */
const katla = (ozet, ...tuvaller) => { for (const cv of tuvaller) ozet.update(Uint8Array.from(cv.px, (v) => Math.round(v * 255))); };
{
  const TURLER = ['torch', 'brazier', 'firepit', 'lantern', 'window', 'arcane', 'cigdem'];
  /** Sirayla butun eski turler; yaricap turun kendisinden, haritada iki duvar, her isikta bir haleli nesne. */
  const yerler = TURLER.map((tur, i) => ({ tur, x: 50 + (i % 4) * 100, y: 60 + Math.floor(i / 4) * 130 }));
  const map = { objectLayers: { lights: yerler.map((l, i) => ({ id: i + 1, kind: l.tur, x: l.x, y: l.y, props: {} })) },
    isOpaqueTile: (x, y) => (x === 7 && y >= 2 && y <= 6) || (y === 10 && x >= 12 && x <= 15), tileShadesRow: () => false };
  const liste = yerler.map((l, i) => ({ sx: l.x, sy: l.y + 20, wx: l.x, wy: l.y + 20, e: { id: `n${i + 1}`, t: NESNE, n: { id: i + 1, isik: l.tur, x: l.x, y: l.y + 20, w: 10, h: 20 } } }));
  // Bir de isiksiz (pencereli) nesne: pencere halesi ve zemin havuzu da ozete girsin
  liste.push({ sx: 340, sy: 210, wx: 340, wy: 210, e: { id: 'n20', t: NESNE, n: { id: 20, isik: '', x: 340, y: 210, w: 10, h: 20 } } });
  // Ozetler 01073f0 kodundan (dort yeni tur eklenmeden once)
  const beklenen = { acik: '4b5af51e736efc7e', yagmur: '754d48ca631fa98c' };
  for (const [ad, hava] of [['acik', null], ['yagmur', { radiusMult: 0.8 }]]) {
    const s = sahne({ map, w: 400, h: 260 }); s.durum.hava = hava;
    s.R._emitNoktalari = () => [{ dx: 0, dy: -10 }]; s.R._emitler = new Map(); s.R._emitNesne = new WeakMap(); s.R._isikParca = { ad: '', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 };
    const ozet = createHash('sha256'); let hale = 0;
    for (const t of [0, 330, 1000, 1700, 2470, 3100, 4990]) {
      s.R.ctx.clearRect(0, 0, 400, 260);
      s.kare(t, liste);
      const once = SAYAC.cagri; s.R._drawParilti(liste, t); hale += SAYAC.cagri - once;
      katla(ozet, s.cv, s.R.ctx.canvas);
      ozet.update(yerler.map((l) => s.R._secilme(l.x + 30, l.y).toFixed(5)).join());
    }
    const bulunan = ozet.digest('hex').slice(0, 16);
    ok(`T5.5 eski turlerin karesi degisiklikten onceki kodla bayt bayt ayni (${ad})`, bulunan === beklenen[ad] && hale === 7 * liste.length, `${bulunan}, ${hale} hale`);
  }
}

/* --- 6) dort isik turu: yeni turler -------------------------------------------------------------------- */
console.log('\n--- 6) dort isik turu: kristal, mantar, mum, gun isigi ---');
const { lightsFromMap } = await import('../shared/light.js');
const TUR = Object.fromEntries(Data.lights.types.map((t) => [t.id, t]));
/** Harita nesnesi karosu: nesneleriCoz'un istedigi en az alanlar. */
const karoNesne = (id, isik) => ({ id, x: 40 * id, y: 100, props: { isik }, tile: { name: isik, image: 'x.png', rect: { x: 0, y: 0, w: 16, h: 16 } } });
{
  const turler = ['torch', 'brazier', 'firepit', 'lantern', 'window', 'arcane', 'cigdem', 'kristal', 'mantar', 'mum', 'agiz'];
  const L = lightsFromMap({ objectLayers: { lights: turler.map((kind, i) => ({ id: i + 1, kind, x: 0, y: 0, props: {} })), nesneler: [karoNesne(20, 'mum'), karoNesne(21, 'mantar')] } }, Data.lights);
  const dort = (l) => JSON.stringify([l.sabit, l.guc, l.parilti, l.hale]), ara = (k) => L.find((l) => l.kind === k);
  ok('T5.1a eski turler: sabit false, guc 1, parilti null, hale true', turler.slice(0, 7).every((k) => dort(ara(k)) === '[false,1,null,true]'), turler.slice(0, 7).map((k) => dort(ara(k))).join(' '));
  const yeni = { kristal: '[true,0.35,[44,70,104],false]', mantar: '[true,0.35,[8,48,38],false]', mum: '[false,1,null,false]', agiz: '[true,1,null,false]' };
  ok('T5.1b yeni turler dort alani verir', Object.entries(yeni).every(([k, v]) => dort(ara(k)) === v), Object.keys(yeni).map((k) => `${k} ${dort(ara(k))}`).join(' '));
  const olcu = { kristal: [15, '#d6ecff', true], mantar: [14, '#9ff0d0', true], mum: [13, '#ffc070', false], agiz: [64, '#cfd8e6', true] };
  ok('T5.1c yeni turlerin yaricapi, rengi, hava muafiyeti; varsayilan tur degismedi', Object.entries(olcu).every(([k, [r, c, w]]) => ara(k).radius === r && ara(k).color === c && ara(k).weatherProof === w) && Data.lights.defaultType === 'torch');
  ok('T5.1d nesnenin isik alanindan gelen isik da dort alani tasir', dort(L.find((l) => l.id === 20)) === yeni.mum && dort(L.find((l) => l.id === 21)) === yeni.mantar);
}

/** Turun kendi yaricapiyla haritada duran isik(lar). */
const turSahnesi = (turler, ek = {}) => sahne({ map: { objectLayers: { lights: turler.map(([kind, x, y], i) => ({ id: i + 1, kind, x, y, props: {} })) }, isOpaqueTile: () => false, tileShadesRow: () => false }, ...ek });
/** 5 sn'de 60 kare: her karede perde (cv) ve ekran (ctx) pikselleri; isinma kareleri sayilmaz. */
const altmisKare = (s) => { for (let i = 0; i < 4; i++) s.kare(0); return Array.from({ length: 60 }, (_, i) => { s.R.ctx.clearRect(0, 0, 240, 180); s.kare(i * 5000 / 60); return { perde: s.cv.px.slice(), ekran: s.R.ctx.canvas.px.slice() }; }); };
const esit = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
{
  const sabitler = [['kristal', 40, 40], ['mantar', 100, 40], ['agiz', 160, 100]];
  const K = altmisKare(turSahnesi(sabitler));
  ok('T5.2a sabit isik 5 sn boyunca bayt bayt ayni (delik ve parilti)', K.every((q) => esit(q.perde, K[0].perde) && esit(q.ekran, K[0].ekran)));
  const s = turSahnesi(sabitler); s.kare(0); s.kare(0);
  const merkez = [s.silinen(40, 40), s.silinen(100, 40), s.silinen(160, 100)];
  ok('T5.2b guc delik ne kadar acar: kristal ve mantar 0.35, gun isigi tam', yakin(merkez[0], 0.35 * TAM, 0.01) && yakin(merkez[1], 0.35 * TAM, 0.01) && yakin(merkez[2], TAM, 0.01), merkez.map((v) => v.toFixed(3)).join(' '));
  // Yagmurda gun isigi ve kristal (weatherProof) kisalmaz
  const y = turSahnesi(sabitler); y.durum.hava = { radiusMult: 0.5 }; y.kare(0); const q = y.kare(0);
  ok('T5.2c yagmur sabit ve camli isiga dokunmaz', esit(q.px, K[0].perde));

  const m = turSahnesi([['mum', 120, 90]]), M = altmisKare(m), mumda = M.map((q) => 1 - q.perde[(90 * 240 + 120) * 4 + 3] / KARANLIK);
  let disarida = 0, icte = 0;
  for (const q of M) for (let y = 70; y < 111; y++) for (let x = 100; x < 141; x++) { const v = 1 - q.perde[(y * 240 + x) * 4 + 3] / KARANLIK, d = Math.hypot(x + 0.5 - 120, y + 0.5 - 90); if (v > 0.002) { if (d >= 13 + 4 * Math.round(13 * ALEV_BUYUME / 4) / 2) disarida++; else icte++; } }
  ok('T5.2d mum titrer, menzili 13 px (+ buyume payi) gecmez', Math.max(...mumda) - Math.min(...mumda) > LIGHT_FLICKER * 0.8 && disarida === 0 && icte > 0, `oynama ${(Math.max(...mumda) - Math.min(...mumda)).toFixed(3)}, disarida ${disarida}`);

  // Perdenin ustundeki etiket (can cubugu) de kisik isigi bilir
  const soluk = turSahnesi([['kristal', 120, 90]]); soluk.kare(0); const tam = turSahnesi([['agiz', 120, 90]]); tam.kare(0);
  const sol = soluk.R._secilme(120, 90);
  ok('T5.2e secilme (can cubugu) kisik isikta azdir', sol < 0.4 && tam.R._secilme(120, 90) > 0.7, `${sol.toFixed(3)} / ${tam.R._secilme(120, 90).toFixed(3)}`);
}

/* --- hale ve parilti ------------------------------------------------------------------------------------ */
{
  /** drawImage'i (resim, kip, alfa, konum) kaydeden baglam. */
  const kayitci = () => ({ globalCompositeOperation: 'source-over', globalAlpha: 1, log: [], _y: [],
    save() { this._y.push([this.globalCompositeOperation, this.globalAlpha]); }, restore() { [this.globalCompositeOperation, this.globalAlpha] = this._y.pop(); }, translate() {}, scale() {},
    drawImage(im, ...a) { this.log.push({ im, kip: this.globalCompositeOperation, alfa: this.globalAlpha, x: a.at(-2), y: a.at(-1) }); } });
  const nesneOge = (isik, i) => ({ sx: 0, sy: 0, e: { id: `n${i}`, t: NESNE, n: { id: i, isik, x: 40 * i, y: 100, w: 16, h: 16 } } });
  const cizilen = (isik) => {
    const s = turSahnesi([]), ctx = kayitci(), lc = kayitci();
    Object.assign(s.R, { ctx, _emitNoktalari: () => [{ dx: 0, dy: -8 }], _emitler: new Map(), _emitNesne: new WeakMap(), _isikParca: { ad: '', kare: 0, x: 0, y: 0, ayna: false, alfa: 1, sira: 0 } });
    s.R._drawParilti([nesneOge(isik, 1)], 1000); s.R._delikleriAc(lc, [nesneOge(isik, 1)], 0.05);
    return [ctx.log.length, lc.log.length];
  };
  const halesiz = ['kristal', 'mantar', 'mum', 'agiz'].map(cizilen);
  ok('T5.4a hale: false nesneye ne sicak hale ne zemin havuzu; fenerin halesi durur', halesiz.every(([a, b]) => a === 0 && b === 0) && cizilen('lantern')[0] === 1, JSON.stringify([halesiz, cizilen('lantern')]));

  /** Ekrana (perdeden sonra) giden cizimler. */
  const ekran = (s) => { const g = s.R.ctx, asil = g.drawImage, log = []; g.drawImage = function (im, ...a) { log.push({ im, kip: this.globalCompositeOperation, alfa: this.globalAlpha, x: a[0], y: a[1] }); return asil.call(this, im, ...a); }; return log; };
  const otuz = Array.from({ length: 30 }, (_, i) => ['kristal', 20 + (i % 6) * 36, 20 + Math.floor(i / 6) * 32]);
  const s = turSahnesi(otuz), log = ekran(s); SAYAC.tuval = 0; s.R._drawLight([], 0);
  const perde = log.findIndex((c) => c.im === s.cv), P = log.filter((c, i) => i > perde);
  ok('T5.4b parilti perdeden SONRA, toplayarak (lighter); kip ve alfa geri doner', perde === 0 && P.length === 30 && P.every((c) => c.kip === 'lighter' && c.alfa === 1 && c.im !== s.cv) && s.R.ctx.globalCompositeOperation === 'source-over' && s.R.ctx.globalAlpha === 1, `${P.length} parilti`);
  ok('T5.4c parilti isigin ortasinda: sol ust kose merkez - yaricap', P[0]?.x === 20 - 15 && P[0]?.y === 20 - 15);
  ok('T5.4d yaricap ve renk basina BIR resim: 30 kristalde 1', new Set(P.map((c) => c.im)).size === 1, `${new Set(P.map((c) => c.im)).size}`);
  for (let i = 0; i < 20; i++) s.kare(i);                    // golgeli isik resimleri de hazirlansin
  log.length = 0; SAYAC.tuval = 0; s.R._drawLight([], 16);
  ok('T5.4e sonraki karede yeni parilti resmi kurulmaz', log.filter((c) => c.kip === 'lighter').length === 30 && log.filter((c) => c.kip === 'lighter').every((c) => c.im === P[0].im) && SAYAC.tuval === 0);
  {
    const iki = turSahnesi([['kristal', 40, 40], ['mantar', 100, 40], ['mum', 160, 40], ['agiz', 100, 120]]), l = ekran(iki); iki.R._drawLight([], 0);
    const p = l.filter((c) => c.kip === 'lighter');
    ok('T5.4f mum ve gun isiginda parilti yok; kristal ve mantarin resimleri ayri', p.length === 2 && p[0].im !== p[1].im);
  }
  const im = P[0]?.im, alfalar = new Set(), renkler = new Set();
  let dis = 0;
  if (im) for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
    const i = (y * im.width + x) * 4, a = Math.round(im.px[i + 3] * 4) / 4;
    alfalar.add(a); if (a) renkler.add([0, 1, 2].map((n) => Math.round(im.px[i + n] / im.px[i + 3] * 255)).join());
    if (a && Math.hypot(x + 0.5 - 15, y + 0.5 - 15) >= 15) dis++;
  }
  // Halka cizgisi degil nokta: her piksel kendi basamagi ya da bir ustu; bir ustune cikan cok piksel var
  let noktali = 0, sapan = 0;
  if (im) for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
    const u = 1 - Math.hypot(x + 0.5 - 15, y + 0.5 - 15) / 15; if (u <= 0) continue;
    const fark = Math.round(im.px[(y * im.width + x) * 4 + 3] * 4) - Math.min(4, Math.floor(u * 4));
    if (fark === 1) noktali++; else if (fark !== 0) sapan++;
  }
  ok('T5.4g resim 2r kenarli, yalniz 4 basamak ve turun rengi, menzil disi bos, basamaklar noktali', im?.width === 30 && im.height === 30 && [...alfalar].every((a) => [0, 0.25, 0.5, 0.75, 1].includes(a)) && alfalar.size >= 4 && [...renkler].join(' ') === '44,70,104' && dis === 0 && noktali > 100 && sapan === 0, `basamak ${[...alfalar].sort().join(' ')}, renk ${[...renkler].join(' ')}, ${noktali} noktali, ${sapan} sapan`);
  const g = turSahnesi([['kristal', 120, 90]], { isik: 0.99 }), gl = ekran(g); g.R._drawLight([], 0);
  ok('T5.4h gunduz parilti yok', gl.length === 0);

  /* --- tuval okunmaz --- */
  const proto = Object.getPrototypeOf(new Tuval().getContext('2d')), oku = proto.getImageData;
  let okuma = 0; proto.getImageData = function (...a) { okuma++; return oku.apply(this, a); };
  const t = turSahnesi([['kristal', 40, 40], ['mantar', 100, 90]]); t.durum.hava = { radiusMult: 0.9 };
  for (let i = 0; i < 20; i++) t.kare(i * 100);
  proto.getImageData = oku;
  ok('T5.6 parilti tuvali hic okunmaz (getImageData yok)', okuma === 0, `${okuma}`);
}

console.log(`\n${pass} gecti, ${fail} kaldi`);
process.exit(fail ? 1 : 0);
