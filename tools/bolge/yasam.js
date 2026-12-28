/**
 * tools/bolge/yasam.js
 * ---------------------------------------------------------------------------
 * BUYUK BOLGENIN CANLILARI VE KAYNAKLARI: canavar, hayvan, maden, kesilen agac, olta yeri,
 * ay mantari, meyve, lif, ot ve kovan. Yerleri buradan cikar; yer dosyalarinda (yer.js) ve
 * kasabada duranlar yerinde kalir, yer dosyalarindakiler sayidan dusulur.
 *
 *   SAYILAR   TEHLIKE_SAYILARI ve KAYNAK_SAYILARI: tarif.js `tehlike` bolgesi basina kac tane
 *   DAGILIM   her nokta, zarla cekilen adaylardan turdeslerine en uzak olanidir: bosluk da izgara da
 *             olusmaz. Maden, meyve, ot ve mantar kucuk obek, kurt suru halinde konur
 *   AGAC      yeni agac dikilmez: bitki ortusundeki bir sus agaci kesilen agaca doner. Yabanda kalan
 *             ayni gorunuslu sus agaci iri turune cevrilir; oyuncu kesilecek agaci boyundan tanir
 *   YER       hicbir nokta yolda, parselde, kasabada, bir yerin cevresinde, varis noktasinin dibinde
 *             durmaz. Kati olanin (maden, kovan) cevresi butunuyle acik kalir: yolu kapatamaz
 *   GUVENLIK  saldiran canlinin evi guvenli yerlere ve ana yola UZAKLIK'tan yakin olmaz
 *
 * Rastgelelik yok (zar, bitki.js). Bir sayi tutturulamazsa uretim durur, nerede ne eksik soylenir.
 * Iskeletler burada yazmaz: kule, tas cember ve mezarligin dosyasindadirlar.
 * Tasarim: docs/superpowers/specs/2026-12-26-buyuk-bolge-yasam-design.md bolum 4, 5, 10, 12.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import { CHUNK_TILES, INTERACT_RANGE, PLAYER_HITBOX } from '../../shared/constants.js';
import { DOGA, cikisAcikligi, cokgenIci, gecitAcikligi, yolEgrileri } from './arazi.js';
import { YER_BOSLUK, zar } from './bitki.js';

const K = 16;
const BOLGESIZ = 'Bölgesiz', KASABA = 'Kasaba', HER_YER = 'Her yer', NEHIRLER = 'Nehirler', GOLLER = ['Kuzey gölü', 'Güney gölü'];   // GOLLER: tarif.goller sirasiyla

/** Saldiran canlinin evi: guvenli yere ve ana yolun kenarina en az; kapi: her noktanin varis noktasina en az uzakligi. Karo. */
export const UZAKLIK = { guvenli: 24, yolKenari: 12, kapi: 3 };

/** Bolge basina canli sayisi; o bolgedeki yer dosyalarinda duranlar da sayilir. */
export const TEHLIKE_SAYILARI = {
  'Çayır': { mob_sheep: 30, mob_pig: 24, mob_crow: 22, mob_slime: 26 },
  'Kuzey kayalığı': { mob_crow: 6, mob_slime: 4 },
  [BOLGESIZ]: { mob_sheep: 30, mob_pig: 22, mob_crow: 24, mob_slime: 24 },
  'Kuzey ormanı': { mob_wolf: 10, mob_boar: 22, mob_nightshade: 10, mob_crow: 6 },
  'Doğu ormanı': { mob_wolf: 4, mob_boar: 8, mob_nightshade: 4 },
  'Batı kayalığı': { mob_wolf: 2, mob_crow: 3 },
  'Kuzey bozkırı': { mob_spitter: 24, mob_crow: 6 },
  'Vadi bozkırı': { mob_spitter: 10 },
  'Delta ormanı': { mob_wolf: 8, mob_boar: 22, mob_nightshade: 10 },
  'Büyük bozkır': { mob_wolf: 36, mob_spitter: 50, mob_nightshade: 12 },
  'Güney kayalığı': { mob_wolf: 18, mob_spitter: 32, mob_nightshade: 12 },
};

/** Bolge basina kaynak sayisi, ayni kuralla. Goller, nehirler ve 'Her yer' tehlike bolgesi degildir. */
export const KAYNAK_SAYILARI = {
  'Kuzey ormanı': { tree_oak: 98, tree_pine: 59, tree_birch: 39, hive_wild: 5, glowcap: 20 },
  'Doğu ormanı': { tree_oak: 35, tree_pine: 20, tree_birch: 14, hive_wild: 3, glowcap: 8 },
  'Delta ormanı': { tree_oak: 59, tree_pine: 35, tree_birch: 24, hive_wild: 4, glowcap: 12 },
  'Çayır': { tree_oak: 15, tree_pine: 9, tree_birch: 6 },
  [BOLGESIZ]: { tree_oak: 15, tree_pine: 9, tree_birch: 6 },
  'Kuzey kayalığı': { ore_stone: 14, ore_copper: 8 },
  'Batı kayalığı': { ore_stone: 8, ore_copper: 6, ore_coal: 8 },
  'Güney kayalığı': { ore_stone: 18, ore_copper: 12, ore_coal: 26, ore_iron: 18 },
  'Kuzey gölü': { fish_spot_river: 5 },
  'Güney gölü': { fish_spot_river: 6 },
  [NEHIRLER]: { fish_spot_river: 15 },
  [HER_YER]: { bush_berry: 60, plant_fiber: 180, herb_patch: 45 },
};

/** Kurt grubunun boyu; liste sirayla doner. Yazmayan bolgede tek gezer. */
const SURU = { 'Kuzey ormanı': [2, 1, 1], 'Doğu ormanı': [2], 'Delta ormanı': [2], 'Büyük bozkır': [3], 'Güney kayalığı': [3] };
/** Obek boylari ve uyelerin arasi (karo): kaynaklar. */
const OBEK = {
  ore_stone: [2, 3, 1], ore_copper: [2, 1, 3], ore_coal: [3, 2, 2], ore_iron: [2, 3, 2], glowcap: [3, 2, 2, 1],
  bush_berry: [2, 3, 1, 4], plant_fiber: [3, 4, 2, 3], herb_patch: [2, 3, 2, 1],
};
const SURU_ARASI = [2.1, 3.9], MADEN_ARASI = [3, 5], BITKI_ARASI = [1.6, 3.6];
const SURULER_ARASI = 20;                    // bir surunun haberi otekine gitmesin (pack 7 karo)
const AZ_ADIM = 12;                          // obek uyeleri birbirine bu kadar adimda yurunur: arada duvar yok
/** Kesilen agac hangi sus agacinin yerine gecer; ilki yetmezse sonraki de aday olur. */
const KESILEN = { tree_oak: ['agac_mese', 'yaban_mese'], tree_pine: ['cam'], tree_birch: ['hus'] };
/** Kesilene benzeyen sus agacinin iri turu. */
const IRISI = { agac_mese: 'yaban_mese', cam: 'cam_buyuk', hus: 'hus2' };
const PENCERE_ENCOK = 100;                   // 3 x 3 chunk'ta spawn
const DENEME = 20;                           // nokta basina karsilastirilan aday
/** Lif ilk mesalenin ve ipin malzemesi: yoldan gecen gorsun. Yola bu kadar yakin (karo) aday bu kat 'uzak' sayilir, once o secilir. */
const YOL_KENARI = [1, 9], YOL_PAYI = 2;
const CORAK = 0.45;                          // 'Her yer' kaynaklari bozkirda ve kayalikta bu oranda "yakin" sayilir: seyrek

const oku = (rel) => JSON.parse(fs.readFileSync(new URL(`../../data/${rel}`, import.meta.url), 'utf8'));
const { mobs } = oku('mobs.json'), { nodes } = oku('resource_nodes.json'), { stations } = oku('stations.json');
/** Gunduz ya da gece kendiliginden saldiran turler. */
const SALDIRAN = new Set(mobs.filter((m) => [m.temperament, m.nightBuff?.temperament].includes('aggressive')).map((m) => m.id));
/** Oyuncuyu durduran duragan turlerin carpisma kutusu (px). */
const KUTU = new Map([...nodes, ...stations].filter((d) => d.collision).map((d) => [d.id, d.collision]));

/** Tablolarda elle yanlis yazilmis bolge, tur ya da sayi; sessizce atlansa sayi eksik kalir, kimse fark etmezdi. */
function tablolariDenetle(tarif) {
  const sular = [...GOLLER, NEHIRLER];
  const bolgeler = [...tarif.tehlike.map((t) => t.ad), BOLGESIZ], kaynaklar = [...Object.keys(KESILEN), ...Object.keys(OBEK), 'hive_wild', 'fish_spot_river'];
  for (const [ad, tablo, yerler, turler] of [['TEHLIKE_SAYILARI', TEHLIKE_SAYILARI, bolgeler, mobs.map((m) => m.id)], ['KAYNAK_SAYILARI', KAYNAK_SAYILARI, [...bolgeler, ...sular, HER_YER], kaynaklar]]) {
    for (const [bolge, l] of Object.entries(tablo)) {
      if (!yerler.includes(bolge)) throw new Error(`tools/bolge/yasam.js ${ad}: "${bolge}" diye bir bölge yok; olanlar: ${yerler.join(', ')}`);
      for (const [tur, sayi] of Object.entries(l)) {
        const dur = (ne) => { throw new Error(`tools/bolge/yasam.js ${ad}, ${bolge}: "${tur}" ${ne}`); }, olta = tur === 'fish_spot_river';
        if (!turler.includes(tur)) dur(`bu tabloya yazılamaz; olanlar: ${turler.join(', ')}`);
        if (olta !== sular.includes(bolge)) dur(olta ? `olta yeridir, yalnız su satırlarına yazılır: ${sular.join(', ')}` : 'bu satıra yazılamaz; göl ve nehir satırlarına yalnız "fish_spot_river" (olta yeri) yazılır');
        if (!Number.isInteger(sayi) || sayi < 0) dur(`sayısı 0 ya da daha büyük bir tam sayı olmalı, yazılan: ${typeof sayi === 'string' ? `"${sayi}"` : sayi}`);
      }
    }
  }
}

/** Milyonlarca kez sorulur: Math.hypot burada uretimi belirgin yavaslatir. */
const boyu = (u, v) => Math.sqrt(u * u + v * v), uzaklik = (a, b) => boyu(a.x - b.x, a.y - b.y);
const piksel = (v) => Math.round(v * K) / K;
/** Noktanin cokgenin cizgisine uzakligi, karo. */
const cizgiye = (p, cokgen) => {
  let en = Infinity;
  for (let i = 0, j = cokgen.length - 1; i < cokgen.length; j = i++) {
    const [a, b] = cokgen[i], u = cokgen[j][0] - a, v = cokgen[j][1] - b, t = Math.max(0, Math.min(1, ((p.x - a) * u + (p.y - b) * v) / (u * u + v * v)));
    en = Math.min(en, boyu(p.x - a - t * u, p.y - b - t * v));
  }
  return en;
};

/**
 * @param {object} g
 * @param g.arazi araziKur ciktisi
 * @param g.tarif TARIF
 * @param {{ ad: string, x: number, y: number }[]} g.nesneler konmus nesneler (kasaba, yapilar, yerler); ayak noktasi, karo
 * @param {{ ad: string, x: number, y: number }[]} g.bitkiler bitki ortusu (bitki.js); baska alanlari oldugu gibi kalir
 * @param {{ kind: string, x: number, y: number }[]} g.sabitSpawnlar kasabanin ve yerlerin spawn'lari; ayak noktasi, karo
 * @param {ArrayLike<number>} g.kati kare basina carpisma (0: yurunur), butun nesneler ve bitkilerle
 * @param {Uint8Array} g.kilit bitki.js'in kilidi: 0 bos, 1 bir sey konmaz, 2 ustunde bir resim var
 * @param {{ x: number, y: number }} g.baslangic oyuncunun dogdugu nokta, karo
 * @param {(ad: string) => { w: number, h: number }} g.olcu resim boyu, px
 * @returns {{ spawnlar: { kind: string, x: number, y: number }[], bitkiler: object[] }} yeni noktalar (ayak, karo) ve
 *   kesilen agaclari cikmis, benzerleri irilesmis bitkiler
 */
export function yasamKur({ arazi, tarif, nesneler, bitkiler, sabitSpawnlar, kati, kilit, baslangic, olcu }) {
  tablolariDenetle(tarif);
  const { W, H, kose, doga, yolYakin, yolUzak } = arazi, M = W + 1;
  const konan = [], spawnlar = [], eksikler = [];

  /* ================================================================ kareler */
  const engel = Uint8Array.from(kati, (v) => (v ? 1 : 0));               // carpisma + duragan spawn'larin tabani
  const varilir = yayil(Math.floor(baslangic.y) * W + Math.floor(baslangic.x));
  const kasabada = cokgenIci(tarif.kasaba.sinir), bolgeler = tarif.tehlike.map((t) => ({ ...t, icinde: cokgenIci(t.sinir) }));
  const bolgesi = (x, y) => (kasabada(x, y) ? KASABA : bolgeler.find((b) => b.icinde(x, y))?.ad ?? BOLGESIZ);
  const koseler = (x, y) => kose[y][x] + kose[y][x + 1] + kose[y + 1][x] + kose[y + 1][x + 1];
  /** Karenin dogasi: dort kosesi ayni ise o, degilse -1. */
  const dogasi = (x, y) => { const i = y * M + x, d = doga[i]; return doga[i + 1] === d && doga[i + M] === d && doga[i + M + 1] === d ? d : -1; };

  /** Yolcunun indigi ya da haritaya girdigi noktalar. Kasabanin kapilari sayilmaz: kasabaya nokta konmaz. */
  const varislar = [...sabitSpawnlar.filter((s) => s.kind === 'station_coach').map((s) => ({ x: s.x, y: s.y + 1 })), ...tarif.cikislar.map((c) => { const { on } = cikisAcikligi(tarif, c); return { x: on.x + 0.5, y: on.y + 0.5 }; })];
  const kapida = (p) => varislar.some((v) => uzaklik(v, p) < UZAKLIK.kapi);
  /** Bolge basina karaya nokta konabilen kareler: cimende, varilan, kilitsiz; yolun, bir yerin, kasabanin ve varis noktasinin dibinde degil. */
  const kareler = new Map([...bolgeler.map((b) => b.ad), BOLGESIZ].map((ad) => [ad, []]));
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (!varilir[i] || kilit[i] || yolYakin[i] || dogasi(x, y) < 0 || !/^[ga]+$/.test(koseler(x, y))) continue;
    if (tarif.yerler.some((q) => boyu(q.x - x, q.y - y) < YER_BOSLUK) || kapida({ x: x + 0.5, y: y + 1 })) continue;
    kareler.get(bolgesi(x + 0.5, y + 0.8))?.push(i);
  }
  const karaKareleri = new Set([...kareler.values()].flat());

  /** Karedeki ayak noktasi: hep ayni, karenin ortasindan biraz kayik. Madenin iki karelik tabani (x - 1, x) ortalanir. */
  const nokta = (tur, x, y) => ({ kind: tur, tx: x, ty: y, x: tur.startsWith('ore_') ? x : piksel(x + 0.5 + (zar(x, y, 910) - 0.5) * 0.4), y: piksel(y + 0.7 + zar(x, y, 911) * 0.25) });
  /** Noktanin durdugu kareler ve cevresindeki halka butunuyle acik: hicbir gecit kapanmaz, canli sikismaz. */
  const cevresiAcik = ({ kind, tx, ty }) => {
    for (let b = -1; b <= 1; b++) for (let a = kind.startsWith('ore_') ? -2 : -1; a <= 1; a++) { const i = (ty + b) * W + tx + a; if (engel[i] || !varilir[i]) return false; }
    return true;
  };

  /* ================================================================ guvenlik */
  const GUVENLI = [...sabitSpawnlar.filter((s) => s.kind.startsWith('npc_') || s.kind === 'station_coach'), ...nesneler.filter((n) => n.ad === 'kamp_atesi')];
  /** Kasabaya, parsele, duraga, kampa ve insana uzaklik, karo. */
  const guvenliye = (p) => {
    const boy = tarif.parselBoy;
    let en = kasabada(p.x, p.y) ? 0 : cizgiye(p, tarif.kasaba.sinir);
    for (const [a, b] of tarif.parseller) en = Math.min(en, Math.hypot(Math.max(a - p.x, 0, p.x - a - boy), Math.max(b - p.y, 0, p.y - b - boy)));
    for (const g of GUVENLI) en = Math.min(en, uzaklik(g, p));
    return en;
  };
  /** Karedeki canlinin evi guvenli yerlerden yeterince uzak mi; kare basina bir kez hesaplanir. */
  const uzakKare = new Uint8Array(W * H);                                 // 0 bakilmadi, 1 uzak, 2 yakin
  const guvenliyeUzak = (p) => { const i = p.ty * W + p.tx; return (uzakKare[i] ||= guvenliye(p) < UZAKLIK.guvenli ? 2 : 1) === 1; };
  /** Ana yolun (patika haric her yol) kenarina UZAKLIK.yolKenari'ndan yakin kareler. */
  const yolaYakin = new Uint8Array(W * H);
  {
    const yolKareleri = new Set(), R = UZAKLIK.yolKenari + 1;
    for (const { noktalar, yari } of yolEgrileri(tarif).filter((e) => e.tur !== 'patika')) for (const [a, b] of noktalar) {
      const r = Math.ceil(yari) + 1;
      for (let y = Math.max(0, Math.floor(b) - r); y <= Math.min(H - 1, b + r); y++) for (let x = Math.max(0, Math.floor(a) - r); x <= Math.min(W - 1, a + r); x++) if (Math.hypot(x + 0.5 - a, y + 0.5 - b) <= yari + 1 && /[pt]/.test(koseler(x, y))) yolKareleri.add(y * W + x);
    }
    const daire = [];                                                     // iki karenin birbirine en yakin noktalari arasi
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (Math.hypot(Math.max(Math.abs(a) - 1, 0), Math.max(Math.abs(b) - 1, 0)) < UZAKLIK.yolKenari) daire.push([a, b]);
    for (const i of yolKareleri) for (const [a, b] of daire) { const x = i % W + a, y = Math.floor(i / W) + b; if (x >= 0 && y >= 0 && x < W && y < H) yolaYakin[y * W + x] = 1; }
  }

  /* ================================================================ sayim */
  const CW = Math.ceil(W / CHUNK_TILES) + 2, pencere = new Uint16Array(CW * (Math.ceil(H / CHUNK_TILES) + 2));
  const pencereleri = ({ x, y }) => { const c = (Math.floor(y / CHUNK_TILES) + 1) * CW + Math.floor(x / CHUNK_TILES) + 1; return [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => c + b * CW + a)); };
  const pencereBos = (p, adet = 1) => pencereleri(p).every((c) => pencere[c] + adet <= PENCERE_ENCOK);
  /** Duragan turun carpisma kutusunun degdigi kareler; oyuncuyu durdurmayanda bos. */
  const tabani = ({ kind, x, y }) => {
    const kutu = KUTU.get(kind), l = [];
    if (kutu) for (let b = Math.floor(y - kutu.h / K); b < y; b++) for (let a = Math.floor(x - kutu.w / 2 / K); a < x + kutu.w / 2 / K; a++) l.push(b * W + a);
    return l;
  };
  /** Noktayi dunyaya yazar: sayimlara, engele. */
  const isle = (p) => {
    konan.push({ ...p, bolge: bolgesi(p.x, p.y) });
    for (const c of pencereleri(p)) pencere[c]++;
    for (const i of tabani(p)) engel[i] = 1;
  };
  const koy = ({ kind, x, y }) => { spawnlar.push({ kind, x, y }); isle({ kind, x, y }); };
  for (const s of sabitSpawnlar) isle(s);

  /** turu -> agirlik (bakilmayansa 0): noktanin konmuslara agirlikli en kisa uzakligi. */
  const enYakin = (p, agirlik) => { let en = Infinity; for (const q of konan) { const a = agirlik(q.kind); if (a) en = Math.min(en, uzaklik(p, q) * a); } return en; };
  /** Turdeslerine uzak nokta yeglenir; tek basina bu, noktalari bolgenin cizgisine dizerdi: cizgiye yakin olanin puani duser. */
  const seyrek = (p, v) => Math.min(v, 6 + 2 * Math.min(p.x, p.y, W - p.x, H - p.y, ...bolgeler.map((b) => cizgiye(p, b.sinir))));
  const araVar = (p, ara) => konan.every((q) => Math.abs(p.x - q.x) >= ara || uzaklik(p, q) >= ara);

  /**
   * Adaylardan biri: zarla cekilen ve uyan DENEME tanesinin puani en yuksek olani. Cekilenlerin hicbiri uymazsa
   * hepsine bakilir; null, gercekten yer yok demektir.
   */
  const sec = (adaylar, uyar, puan, tohum) => {
    let en = null, enPuan = -1, uyan = 0;
    const bak = (p) => { if (!uyar(p)) return; uyan++; const v = puan(p); if (v > enPuan) { en = p; enPuan = v; } };
    for (let j = 0; j < DENEME * 20 && uyan < DENEME && adaylar.length; j++) bak(adaylar[Math.floor(zar(spawnlar.length, j, tohum) * adaylar.length)]);
    if (!en) adaylar.forEach(bak);
    return en;
  };

  /** Turun karadaki adaylari ve kesin kosulu: bolgesi, dogasi, saldiransa guvenli yerlere uzakligi, acik cevresi, ek kosul. */
  const karada = (tur, bolge, ek = () => true) => {
    const istenen = DOGA[bolgeler.find((b) => b.ad === bolge)?.doga ?? 'cayir'], saldiran = SALDIRAN.has(tur);
    const liste = (bolge === HER_YER ? [...karaKareleri] : kareler.get(bolge)).filter((i) => (bolge === HER_YER || dogasi(i % W, Math.floor(i / W)) === istenen) && !(saldiran && yolaYakin[i])), olan = new Set(liste);
    const olur = (p) => { const b = bolgesi(p.x, p.y); return (bolge === HER_YER ? b !== KASABA : b === bolge) && (!saldiran || guvenliyeUzak(p)) && cevresiAcik(p) && ek(p); };
    return { adaylar: liste.map((i) => nokta(tur, i % W, Math.floor(i / W))), olur: (p) => olan.has(p.ty * W + p.tx) && olur(p) };
  };

  const gecitte = new Set(tarif.gecitler.flatMap((g) => gecitAcikligi(g).kareler).map(([x, y]) => y * W + x));
  /** a'dan b'ye en cok AZ_ADIM adimda, kat degistirmeden yurunur mu. */
  const yakinYol = (a, b) => {
    const hedef = b.ty * W + b.tx, gor = new Map([[a.ty * W + a.tx, 0]]);
    for (const [i, adim] of gor) {
      if (i === hedef) return true;
      if (adim < AZ_ADIM) for (const j of [i + 1, i - 1, i + W, i - W]) if (!engel[j] && !gecitte.has(j) && !gor.has(j)) gor.set(j, adim + 1);
    }
    return false;
  };
  /**
   * Merkezin cevresinde, onunla birlikte en cok `adet` nokta; birbirine en az az, en cok cok karo. siki: ust sinir
   * yalniz merkeze degil butun uyelere gore (suru).
   */
  const obek = (merkez, adet, [az, cok], uyar, siki, tohum) => {
    const uyeler = [merkez];
    for (let j = 0; j < 48 && uyeler.length < adet; j++) {
      const aci = zar(merkez.tx, merkez.ty, tohum, j * 2) * 2 * Math.PI, r = az + zar(merkez.tx, merkez.ty, tohum, j * 2 + 1) * (cok - az);
      const p = nokta(merkez.kind, Math.floor(merkez.x + Math.cos(aci) * r), Math.floor(merkez.y - 0.5 + Math.sin(aci) * r));
      if (uyeler.every((u, no) => { const d = uzaklik(u, p); return d >= az && (d <= cok || (no > 0 && !siki)); }) && uyar(p) && yakinYol(merkez, p)) uyeler.push(p);
    }
    return uyeler;
  };

  /**
   * Bir turun bir bolgedeki noktalari. boylar: obek boylari, sirayla doner. tam: obek eksik kalamaz (suru).
   */
  const serp = (tur, bolge, adet, { adaylar, olur, boylar = [1], arasi = BITKI_ARASI, tam = false, ara = 2, agirlik, puanla = seyrek, uyarEk = () => true }) => {
    const tohum = 1000 + [...(bolge + tur)].reduce((t, c) => (t * 31 + c.codePointAt(0)) % 100003, 7);
    const enBoy = Math.max(...boylar), uyar = (p) => pencereBos(p, enBoy) && araVar(p, ara) && uyarEk(p) && olur(p);
    let kalan = adet;
    for (let n = 0; kalan > 0; n++) {
      const boy = Math.min(kalan, boylar[n % boylar.length]), kur = (p) => obek(p, boy, arasi, uyar, tam, tohum + 1);
      const merkez = sec(adaylar, (p) => uyar(p) && (!tam || kur(p).length === boy), (p) => puanla(p, enYakin(p, agirlik)), tohum);
      if (!merkez) break;
      for (const p of kur(merkez)) { koy(p); kalan--; }
    }
    return kalan;
  };

  /** Tablodaki sayiya yer dosyalarindakiler dahildir: eksik kalani dagit'a verir, dagitilamayani not eder. */
  const tamamla = (tablo, dagit) => {
    for (const [bolge, turler] of Object.entries(tablo)) for (const [tur, istenen] of Object.entries(turler)) {
      const duran = konan.filter((q) => q.kind === tur && (bolge === HER_YER ? q.bolge !== KASABA : tur === 'fish_spot_river' ? suyu(q) === bolge : q.bolge === bolge)).length;
      if (duran >= istenen) continue;
      const kalan = dagit(tur, bolge, istenen - duran);
      if (kalan) eksikler.push(`${bolge}: ${tur} ${istenen} istendi, ${istenen - kalan} sığdı`);
    }
  };
  const suzgec = (tablo, kosul) => Object.fromEntries(Object.entries(tablo).map(([b, l]) => [b, Object.fromEntries(Object.entries(l).filter(([t]) => kosul(t)))]));

  /* ================================================================ agaclar */
  const kesilen = new Set();
  const kutusu = (b, ad) => { const { w, h } = olcu(ad); return { x0: b.x - w / 2 / K, x1: b.x + w / 2 / K, y0: b.y - h / K, y1: b.y }; };
  /** Agacin iri resmi bir resmi, yolun ortasini ya da parseli orter mi. */
  const iriOrter = (b) => {
    const { x0, x1, y0, y1 } = kutusu(b, IRISI[b.ad]), boy = tarif.parselBoy;
    if (tarif.parseller.some(([a, c]) => x0 < a + boy && x1 > a && y0 < c + boy && y1 > c)) return true;
    for (let y = Math.max(0, Math.floor(y0)); y < y1; y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) if (kilit[y * W + x] === 2 || yolUzak[y * M + x] < -0.2) return true;
    return false;
  };
  tamamla(suzgec(KAYNAK_SAYILARI, (t) => KESILEN[t]), (tur, bolge, adet) => {
    const adaylar = [];
    for (const ad of KESILEN[tur]) if (adaylar.length < adet) for (const b of bitkiler) {
      if (b.ad !== ad || bolgesi(b.x, b.y) !== bolge || kapida(b)) continue;
      // Sus agacinin tabani tek karedir, kesilenin kutusu yandaki kareye tasabilir: orasi acik olmali
      const p = { kind: tur, x: b.x, y: b.y, bitki: b }, kok = Math.floor(b.y - 1 / K) * W + Math.floor(b.x);
      if (tabani(p).every((i) => i === kok || !engel[i]) && [1, -1, W, -W].some((d) => varilir[kok + d])) adaylar.push(p);
    }
    // Iri turune donunce bir seyi ortecek olan, once kesilir
    const dar = adaylar.filter((p) => IRISI[p.bitki.ad] && iriOrter(p.bitki)), uyar = (p) => !kesilen.has(p.bitki) && pencereBos(p);
    let kalan = adet;
    for (; kalan > 0; kalan--) {
      const p = dar.shift() ?? sec(adaylar, uyar, (q) => enYakin(q, (k) => (k === tur ? 1 : k.startsWith('tree_') ? 1.5 : 0)), 920);
      if (!p) break;
      kesilen.add(p.bitki); koy(p);
    }
    return kalan;
  });
  // Kesilemeyen ve irilesince bir seyi ortecek agac oldugu gibi kalir; boylesi bugun yok, cikarsa yasam testi 7.8 yerini soyler
  const yeniBitkiler = bitkiler.filter((b) => !kesilen.has(b)).map((b) => (IRISI[b.ad] && !kasabada(b.x, b.y) && !iriOrter(b) ? { ...b, ad: IRISI[b.ad] } : b));

  /* ================================================================ toplananlar gorunur dursun */
  /** Agac tacinin ortebilecegi kareler; ve kare basina bitki ayaklari. */
  const tacta = new Uint8Array(W * H), ayaklar = new Map();
  for (const b of [...yeniBitkiler, ...spawnlar.map((s) => ({ ...s, ad: s.kind }))]) {
    const i = Math.floor(b.y) * W + Math.floor(b.x);
    if (ayaklar.has(i)) ayaklar.get(i).push(b); else ayaklar.set(i, [b]);
    if (olcu(b.ad).h < 40) continue;
    const { x0, x1, y0, y1 } = kutusu(b, b.ad);
    for (let y = Math.max(0, Math.floor(y0)); y < y1; y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) tacta[y * W + x] = 1;
  }
  /** Noktanin resmi agac tacinin ardinda degil ve icinde bitki ayagi yok. */
  const gorunur = (p) => {
    const { x0, x1, y0, y1 } = kutusu(p, p.kind);
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if ((ayaklar.get(y * W + x) ?? []).some((b) => b.x > x0 && b.x < x1 && b.y > y0 && b.y <= y1)) return false;
    return !tacta[Math.floor(p.y - 1 / K) * W + Math.floor(p.x)] && !(p.kind.startsWith('ore_') && tacta[p.ty * W + p.tx - 1]);
  };

  /* ================================================================ maden, kovan */
  const ormanKenari = ({ tx, ty }) => { for (let b = -4; b <= 4; b += 2) for (let a = -4; a <= 4; a += 2) if (doga[(ty + b) * M + tx + a] !== DOGA.orman) return true; return false; };
  tamamla(suzgec(KAYNAK_SAYILARI, (t) => t.startsWith('ore_') || t === 'hive_wild'), (tur, bolge, adet) => (tur === 'hive_wild'
    ? serp(tur, bolge, adet, { ...karada(tur, bolge, (p) => ormanKenari(p) && gorunur(p)), agirlik: (k) => (k === tur ? 1 : 0) })
    : serp(tur, bolge, adet, { ...karada(tur, bolge, gorunur), boylar: OBEK[tur], arasi: MADEN_ARASI, ara: 3, agirlik: (k) => (k === tur ? 1 : k.startsWith('ore_') ? 1.5 : 0) })));

  /* ================================================================ canlilar */
  tamamla(TEHLIKE_SAYILARI, (tur, bolge, adet) => {
    const secenek = { ...karada(tur, bolge), agirlik: (k) => (k === tur ? 1 : k.startsWith('mob_') ? 1.6 : 0) };
    if (tur !== 'mob_wolf') return serp(tur, bolge, adet, { ...secenek, ara: 3 });
    // Suruler birbirinden uzak durur; uyelerin birbirine uzakligini obek tutar
    const suruler = konan.filter((q) => q.kind === tur), uzakta = (p) => suruler.every((q) => uzaklik(p, q) >= SURULER_ARASI);
    let kalan = adet;
    for (let n = 0; kalan > 0; n++) {
      const boy = Math.min(kalan, SURU[bolge]?.[n % SURU[bolge].length] ?? 1), once = konan.length;
      kalan -= boy - serp(tur, bolge, boy, { ...secenek, boylar: [boy], arasi: SURU_ARASI, tam: true, uyarEk: uzakta });
      if (konan.length === once) break;
      suruler.push(...konan.slice(once));
    }
    return kalan;
  });

  /* ================================================================ ay mantari, meyve, lif, ot */
  const yolKenari = (p) => { const u = yolUzak[p.ty * M + p.tx]; return u >= YOL_KENARI[0] && u <= YOL_KENARI[1]; };
  tamamla(suzgec(KAYNAK_SAYILARI, (t) => ['glowcap', 'bush_berry', 'plant_fiber', 'herb_patch'].includes(t)), (tur, bolge, adet) => serp(tur, bolge, adet, {
    ...karada(tur, bolge, gorunur), boylar: OBEK[tur], agirlik: (k) => (k === tur ? 1 : OBEK[k] && !k.startsWith('ore_') ? 1.6 : 0),
    ...(bolge === HER_YER && { puanla: (p, v) => v * (dogasi(p.tx, p.ty) >= DOGA.bozkir ? CORAK : 1) * (tur === 'plant_fiber' && yolKenari(p) ? YOL_PAYI : 1) }),
  }));

  /* ================================================================ olta yerleri */
  /** Noktanin suyu: icinde ya da kiyisinda durdugu gol, yoksa nehirler. */
  function suyu(p) {
    const no = tarif.goller.findIndex(([a, b, rx, ry]) => Math.hypot((p.x - a) / rx, (p.y - b) / ry) < 1.3);
    return GOLLER[no] ?? NEHIRLER;
  }
  const suda = (x, y) => /^[wd]+$/.test(koseler(x, y));
  /** Varilan bir karede duran oyuncunun noktaya en cok yaklastigi, karo. */
  const kiyidan = (p) => {
    let en = Infinity;
    const ex = PLAYER_HITBOX.w / 2 / K, uy = PLAYER_HITBOX.h / K;
    for (let y = p.ty - 2; y <= p.ty + 2; y++) for (let x = p.tx - 2; x <= p.tx + 2; x++) if (varilir[y * W + x] && !engel[y * W + x]) {
      en = Math.min(en, Math.hypot(Math.max(x + ex - p.x, 0, p.x - x - 1 + ex), Math.max(y + uy - p.y, 0, p.y - y - 1 + 1 / K)));
    }
    return en;
  };
  const oltaNoktalari = [];
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    if (!suda(x, y) || kilit[y * W + x] || kasabada(x + 0.5, y + 0.5) || tarif.yerler.some((q) => boyu(q.x - x, q.y - y) < YER_BOSLUK)) continue;
    // Karenin icinde kiyiya en yakin yer: duz kiyida yurunen kare iki karo otededir, ortaya konsa uzanilmaz
    let en = null, enAz = (INTERACT_RANGE - 6) / K;
    for (const dx of [0.5, 0.25, 0.75]) for (const dy of [0.75, 0.5, 0.94]) { const p = { kind: 'fish_spot_river', tx: x, ty: y, x: piksel(x + dx), y: piksel(y + dy) }, d = kiyidan(p); if (d < enAz) { en = p; enAz = d; } }
    if (en && !kapida(en) && gorunur(en)) oltaNoktalari.push(en);
  }
  tamamla(suzgec(KAYNAK_SAYILARI, (t) => t === 'fish_spot_river'), (tur, su, adet) => {
    const adaylar = oltaNoktalari.filter((p) => suyu(p) === su);
    for (; adet > 0; adet--) {
      const p = sec(adaylar, (q) => pencereBos(q) && araVar(q, 3), (q) => enYakin(q, (k) => (k === tur ? 1 : 0)), 930);
      if (!p) break;
      koy(p);
    }
    return adet;
  });

  if (eksikler.length) throw new Error(`büyük bölgede istenen sayıda yer bulunamadı; sayıyı azaltın ya da kuralı gevşetin (tools/bolge/yasam.js):\n  ${eksikler.join('\n  ')}`);
  return { spawnlar, bitkiler: yeniBitkiler };

  /** Verilen kareden dort komsuyla yurunen kareler. */
  function yayil(ilk) {
    const gor = new Uint8Array(W * H), sira = [ilk];
    gor[ilk] = 1;
    for (const i of sira) for (const j of [i % W < W - 1 ? i + 1 : -1, i % W ? i - 1 : -1, i + W, i - W]) if (j >= 0 && j < gor.length && !gor[j] && !engel[j]) { gor[j] = 1; sira.push(j); }
    return gor;
  }
}
