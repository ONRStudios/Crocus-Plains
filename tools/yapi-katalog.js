/**
 * tools/yapi-katalog.js
 * ---------------------------------------------------------------------------
 * YAPI KATALOGU - goz denetimi icin tek resim: onizleme/yapi/katalog.png
 * (onizleme/ gitignore'da; oyun bu resmi kullanmaz).
 *
 * SAHNELER dizisindeki her sahne cim zeminde 4x buyuk dizilir; en altta ayni sahneler
 * gercek boyutta (1x). Resimler diskteki PNG'lerden (assets/sprites/), capa oyundaki gibi
 * alt-orta (ayak). Sahnelerdeki duz mavi cubuk 16x20'lik karakterin boyudur (20 px).
 *
 * Yeni sahne: SAHNELER'e { ad, w, h, ciz(t, oku) } ekle; w x h dunya pikseli, t cimi
 * boyanmis Tuval, oku('resources/x.png') diskteki PNG'yi Tuval olarak verir. Hava
 * sahneleri konumlari oyunun kendi modulunden alir (client/js/canli/yagis.js).
 *
 * Kullanim: npm run yapi:katalog
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Tuval, pngYaz } from './dunya/firca.js';
import { decodePNG } from './png.js';
import { KAYNAKLAR } from './dunya/kaynakSeti.js';
import { CANLI_CIZIMLERI } from './dunya/canli.js';
import { CANLI_CIZIM, canliDosya } from '../shared/canliCizim.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Istemci modulu "/shared/..." diye alir (tarayici adresi): diske bagla
registerHooks({
  resolve: (ad, baglam, sonraki) => (ad.startsWith('/shared/') ? { url: pathToFileURL(ROOT + ad).href, shortCircuit: true } : sonraki(ad, baglam)),
});
const { Yagis, simsekParcalari } = await import('../client/js/canli/yagis.js');
const CIKTI = 'onizleme/yapi/katalog.png';
const ZEMIN = '#26262e', CIM = '#5f8f4a', CUBUK = '#5b8fd6';
const OLCEK = 4, BOSLUK = 16, EN_COK = 1120;             // EN_COK: bir sahne satirinin en genis hali

const onbellek = new Map();
/** assets/sprites/ altindaki PNG'den Tuval; dosya yoksa durur, eskimisse uyarir. */
function oku(rel) {
  if (onbellek.has(rel)) return onbellek.get(rel);
  const dosya = path.join(ROOT, 'assets/sprites', rel);
  const canli = rel.startsWith('canli/'), uretec = canli ? 'gen:canli' : 'gen:kaynak';
  if (!fs.existsSync(dosya)) { console.error(`  ! ${rel} diskte yok - önce npm run ${uretec}`); process.exit(1); }
  const p = decodePNG(fs.readFileSync(dosya)), t = new Tuval(p.width, p.height);
  t.d.set(p.rgba);
  const y = canli ? CANLI_CIZIMLERI[path.basename(rel, '.png')]?.() : KAYNAKLAR.find((k) => k.dosya === rel)?.ciz();
  if (y && (y.w !== t.w || y.h !== t.h || !y.d.every((v, i) => v === t.d[i]))) {
    console.log(`  ! ${rel} diskte çizimden farklı (eskimiş olabilir; npm run ${uretec}:force)`);
  }
  onbellek.set(rel, t);
  return t;
}
/** Resmi ayagi (x, y) olacak sekilde basar. */
const ayakta = (t, src, x, y) => t.bas(src, Math.round(x - src.w / 2), y - src.h);
/** Oyunun yapinin altina koydugu golge lekesi (renderer.js _pikselElips). */
function leke(t, x, y, rx) {
  const yr = Math.max(1, Math.round(rx * 0.42));
  for (let dy = -yr; dy <= yr; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / (yr + 0.5)) ** 2));
    t.kutu(x - w, y - 1 + dy, w * 2, 1, [0, 0, 0, 56]);
  }
}
/** Karakter boyu olcegi. */
const cubuk = (t, x, y) => t.kutu(x - 1, y - 20, 3, 20, CUBUK);

// ad, golge lekesi yaricapi (carpisma eni / 2.2; kendi golgesini tasiyan citte 0)
const YAPILAR = [
  ['fence_wood', 0], ['gate_wood', 7], ['gate_wood_open', 7], ['chest_wood', 6], ['torch_post', 3],
  ['fence_wood_ruined', 0], ['gate_wood_ruined', 7], ['chest_wood_ruined', 6], ['torch_post_ruined', 3],
];
/** Tarla karolari: sol ust kose (x, y), en x boy karo; toprak(i, j) dosya adini verir. */
const tarla = (t, oku, x, y, en, boy, toprak) => {
  for (let j = 0; j < boy; j++) for (let i = 0; i < en; i++) t.bas(oku(`resources/${toprak(i, j)}.png`), x + i * 16, y + j * 16);
};
/** Ekinin bir asamasi, sol ust kosesi (x, y) olan karonun ustunde (hucre 4 px yukari tasar). */
const ekin = (t, oku, id, asama, x, y) => t.bas(oku(`resources/crop_${id}.png`), x, y - 4, { kaynak: [asama * 16, 0, 16, 20] });

/** Canli dunya Parca'larini basar (client/js/render/canliCiz.js ile ayni capa; hava oturmus, alfa 1). */
const parcalar = (t, oku, liste) => {
  for (const p of liste) {
    const c = CANLI_CIZIM[p.ad];
    t.bas(oku(canliDosya(p.ad)), Math.round(p.x - c.ox), Math.round(p.y - c.oy), { kaynak: [p.kare * c.w, 0, c.w, c.h], aynala: p.ayna });
  }
};
/** Agacin duz karesi; ayagi (x, y). */
const agac = (t, oku, ad, x, y) => { const s = oku(`resources/${ad}.png`), w = s.w / 3; t.bas(s, Math.round(x - w / 2), y - s.h, { kaynak: [0, 0, w, s.h] }); };
/** Yagan hava: oyunun o andaki damla ve sicrama konumlari, agac ve karakter boyunun ustunde. */
const yagisSahnesi = (tur) => (t, oku) => {
  const y = new Yagis(), cam = { x: 0, y: 0, w: t.w, h: t.h };
  parcalar(t, oku, y.sicramalar(tur, 1, 2, cam));
  agac(t, oku, 'tree_oak', 34, 74); cubuk(t, 84, 60);
  parcalar(t, oku, y.damlalar(tur, 1, 2, cam));
};

/** cit-cit-kapi-cit-cit sirasi. */
const citSirasi = (kapi) => (t, oku) => {
  leke(t, 52, 30, 7);
  ['fence_wood', 'fence_wood', kapi, 'fence_wood', 'fence_wood'].forEach((ad, i) => ayakta(t, oku(`resources/${ad}.png`), 20 + i * 16, 30));
  cubuk(t, 106, 30);
};
const SAHNELER = [
  {
    ad: 'tek tek', w: 244, h: 50,
    ciz(t, oku) {
      cubuk(t, 8, 46);
      YAPILAR.forEach(([ad, rx], i) => { const x = 28 + i * 25; if (rx) leke(t, x, 46, rx); ayakta(t, oku(`resources/${ad}.png`), x, 46); });
    },
  },
  { ad: 'çit sırası, kapı kapalı', w: 114, h: 36, ciz: citSirasi('gate_wood') },
  { ad: 'çit sırası, kapı açık', w: 114, h: 36, ciz: citSirasi('gate_wood_open') },
  {
    ad: 'dikey çit sütunu', w: 36, h: 76,
    ciz(t, oku) {                                          // ayak sirasi: yukaridaki once
      for (let i = 0; i < 4; i++) ayakta(t, oku('resources/fence_wood.png'), 12, 24 + i * 16);
      cubuk(t, 28, 72);
    },
  },
  {
    ad: 'tarla: kuru, ıslak, yıkık', w: 176, h: 64,
    ciz(t, oku) { ['farmland', 'farmland_wet', 'farmland_ruined'].forEach((ad, k) => tarla(t, oku, 8 + k * 56, 8, 3, 3, () => ad)); },
  },
  {
    ad: 'ekinler: dört aşama, kuru ve ıslak toprakta', w: 236, h: 48,
    ciz(t, oku) {
      ['wheat', 'potato', 'carrot'].forEach((id, k) => {
        const x = 8 + k * 72;
        tarla(t, oku, x, 8, 4, 2, (i, j) => (j ? 'farmland_wet' : 'farmland'));
        for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) ekin(t, oku, id, i, x + i * 16, 8 + j * 16);
      });
      cubuk(t, 228, 40);
    },
  },
  {
    ad: 'yıldırım ateşi: iki kare (kesik kütüğün üstünde), yanında kamp ateşi', w: 116, h: 46,
    ciz(t, oku) {
      ['wildfire_a', 'wildfire_b'].forEach((ad, i) => {
        const x = 20 + i * 36;
        ayakta(t, oku('resources/tree_oak_stump.png'), x, 44);   // mese ayakPay 6: atesin ayagi 6 px yukarida
        ayakta(t, oku(`resources/${ad}.png`), x, 38);
      });
      ayakta(t, oku('resources/campfire.png'), 88, 38);
      cubuk(t, 108, 38);
    },
  },
  { ad: 'yağmur: damlalar ve yerdeki sıçramalar', w: 130, h: 96, ciz: yagisSahnesi('rain') },
  { ad: 'fırtına', w: 130, h: 96, ciz: yagisSahnesi('storm') },
  {
    ad: 'sis tülleri: iki biçim ve aynası (oyunda altında sis perdesi de var)', w: 200, h: 64,
    ciz(t, oku) {
      cubuk(t, 60, 40); cubuk(t, 150, 40);
      parcalar(t, oku, [[0, 52, 14], [1, 148, 18], [0, 60, 46, true], [1, 146, 48, true]].map(([kare, x, y, ayna]) => ({ ad: 'sis_tul', kare, x, y, ayna: !!ayna })));
    },
  },
  {
    ad: 'şimşek: iki yıldırım, vurduğu yerde parlama', w: 120, h: 120,
    ciz(t, oku) {
      const cam = { x: 0, y: 0, w: 120, h: 120 };
      for (const [x, y, seed] of [[34, 108, 321.5], [84, 92, 77.7]]) parcalar(t, oku, simsekParcalari({ x, y, seed }, cam, []));
      cubuk(t, 110, 108);
    },
  },
];

/** En yakin komsuyla buyutur. */
function buyut(src, k) {
  const t = new Tuval(src.w * k, src.h * k);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.al(x, y); if (c) t.kutu(x * k, y * k, k, k, c);
  }
  return t;
}
/** Resimleri soldan saga dizer, satir dolunca alta gecer: { yerler: [[t, x, y]], h }. */
function diz(resimler, y0) {
  const yerler = [];
  let x = BOSLUK, y = y0, boy = 0;
  for (const t of resimler) {
    if (x > BOSLUK && x + t.w + BOSLUK > EN_COK) { x = BOSLUK; y += boy + BOSLUK; boy = 0; }
    yerler.push([t, x, y]); x += t.w + BOSLUK; boy = Math.max(boy, t.h);
  }
  return { yerler, h: y + boy + BOSLUK };
}

console.log('\nYapı kataloğu');
const sahneler = SAHNELER.map(({ ad, w, h, ciz }) => {
  const t = new Tuval(w, h);
  t.kutu(0, 0, w, h, CIM);
  ciz(t, oku);
  console.log(`  ${ad}: ${w}x${h}`);
  return t;
});
const buyukler = diz(sahneler.map((t) => buyut(t, OLCEK)), BOSLUK), gercek = diz(sahneler, buyukler.h);
const yerler = [...buyukler.yerler, ...gercek.yerler];
const katalog = new Tuval(Math.max(...yerler.map(([t, x]) => x + t.w)) + BOSLUK, gercek.h);
katalog.kutu(0, 0, katalog.w, katalog.h, ZEMIN);
for (const [t, x, y] of yerler) katalog.bas(t, x, y);

const dosya = path.join(ROOT, CIKTI);
fs.mkdirSync(path.dirname(dosya), { recursive: true });
pngYaz(katalog, dosya);
console.log(`+ yazıldı: ${CIKTI} (${katalog.w}x${katalog.h})`);
