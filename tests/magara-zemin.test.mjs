/**
 * MAGARANIN PLANI VE ZEMIN BOYACISI - uc katin olcusu, yollari, ayinin ini, engel turleri, boya.
 * Sunucu gerekmez, dosya yazmaz. Uc kat ayri is parcaciginda AYNI ANDA boyanir (kat basina ~5 sn);
 * her kat iki kez boyanir: ayni plan ayni bayti vermeli.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { KATLAR } from '../tools/ic/magara/plan.js';
import { KARO, koseler, karolar, yurunur, uzaklik, engeller, adalar } from '../tools/ic/magara/sekil.js';
import { boya, KARE_MS } from '../tools/ic/magara/boya.js';
import { parcalar } from '../tools/ic/magara/doku.js';
import { IC_ENGEL_TURLERI } from '../tools/dunya/zeminDuzen.js';
import { Collider, footRect } from '../shared/movement.js';
import { TiledMap } from '../shared/tiledMap.js';

const K = 16;
/** Bir katin boyanmasi, 5e7 adimlik sayma isinin en cok kac kati surer (8.6g) */
const ORAN = 400;
/** Karonun kendisi ve sekiz komsusu: [i, j] */
const CEVRE = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => [i, j]));

/* ---------------------------------------------------- is parcacigi: tek kati iki kez boyar */
if (!isMainThread) {
  const ozet = (b) => b.kareler.map((k) => createHash('sha1').update(k).digest('hex')).join();
  /* Sure bilgisayarin O ANKI hizina bolunur: ayni sayma isinin suresi, boyamadan once ve sonra. Islemci
   * yari hiza dustugunde (isinma, pil) duvar saati sinirini kod degismeden asiyordu. */
  const sayac = () => {
    const t = performance.now();
    let h = 2166136261;
    for (let i = 0; i < 5e7; i++) h = Math.imul(h ^ (i & 255), 16777619) >>> 0;
    return h ? (performance.now() - t) / 1000 : 0;
  };
  const kat = KATLAR[workerData], once = sayac(), t = performance.now();
  const b = boya(kat), sn = (performance.now() - t) / 1000, oran = sn / ((once + sayac()) / 2);
  parentPort.postMessage({ b, sn, oran, ayni: ozet(b) === ozet(boya(kat)) }, b.kareler.map((k) => k.buffer));
} else {
  const boyali = Object.fromEntries(await Promise.all(Object.keys(KATLAR).map((id) => new Promise((tamam, hata) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: id });
    w.once('message', (m) => tamam([id, m]));
    w.once('error', hata);
  }))));
  sina(boyali);
}

function sina(boyali) {
  let pass = 0, fail = 0;
  const ok = (ad, kosul, ayrinti = '') => {
    if (kosul) { pass++; console.log(`GECTI  ${ad}${ayrinti ? `  (${ayrinti})` : ''}`); }
    else { fail++; console.log(`KALDI  ${ad}  ${ayrinti}`); }
  };
  const liste = (l) => `${l.length}${l.length ? `: ${l.slice(0, 6).join(' ')}` : ''}`;
  const adlar = Object.keys(KATLAR);
  /** Katin butun karolari: [a, b, deger] */
  const gez = (karo) => karo.flatMap((satir, b) => [...satir].map((v, a) => [a, b, v]));

  const kur = (id) => {
    const kat = KATLAR[id], karo = karolar(kat, koseler(kat));
    return { kat, karo, yol: uzaklik(kat, karo), engel: engeller(kat, karo) };
  };
  const katlar = Object.fromEntries(adlar.map((id) => [id, kur(id)]));

  /* --- 8.1 plan ve ulasilabilirlik --- */
  {
    const beklenen = {
      ic_magara_1: ['Uğultulu Geçit', 124, 104, 4000],
      ic_magara_2: ['Kayıp Sığınak', 132, 116, 5100],
      ic_magara_3: ['Dipsiz Göl', 132, 110, 5700],
    };
    ok('8.1a Uc kat, adlari ve olculeri', adlar.join() === Object.keys(beklenen).join()
      && adlar.every((id) => [KATLAR[id].ad, KATLAR[id].W, KATLAR[id].H].join() === beklenen[id].slice(0, 3).join()));
    const alanlar = ['oda', 'dolgu', 'yol', 'bosluk', 'su', 'kopru', 'tas', 'ada', 'kot', 'merdiven',
      'camur', 'yosun', 'islak', 'birikinti', 'duz'];
    const eksik = adlar.flatMap((id) => alanlar.filter((a) => !Array.isArray(KATLAR[id][a])).map((a) => `${id}.${a}`));
    ok('8.1b Her katta butun plan alanlari var', !eksik.length, liste(eksik));
    for (const id of adlar) {
      const { karo, yol } = katlar[id], acik = gez(karo).filter(([, , v]) => yurunur(v));
      const kopuk = acik.filter(([a, b]) => !Number.isFinite(yol[b][a])).map(([a, b]) => `${a},${b}`);
      ok(`8.1c ${id} her yurunur karoya giristen varilir`, !kopuk.length, `kopuk ${liste(kopuk)}`);
      ok(`8.1d ${id} yurunur alan yeterli`, acik.length >= beklenen[id][3], `${acik.length} karo, en az ${beklenen[id][3]}`);
    }
  }

  /* --- 8.2 giristen inise yol --- */
  {
    const inis = { ic_magara_1: [16, 25], ic_magara_2: [117, 93], ic_magara_3: [120, 86] };
    for (const [id, [a, b]] of Object.entries(inis)) {
      const d = katlar[id].yol[b][a];
      ok(`8.2 ${id} giristen inise 115-165 karo`, d >= 115 && d <= 165, `${d.toFixed(1)} karo, ${(d / 3.9).toFixed(0)} sn`);
    }
  }

  /* --- 8.3 ayinin ini --- */
  {
    const { kat, karo, yol } = katlar.ic_magara_3;
    const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const ayi = JSON.parse(fs.readFileSync(path.join(kok, 'data/mobs.json'), 'utf8')).mobs.find((m) => m.id === 'mob_bear');
    const EV = { x: 100 * K + 8, y: 90 * K + 12 }, ADIM = 4;                // ayak noktasi, px; hareketin en uzun adimi 4 px
    /** Kafatasinin tabani: 100,84'te duran dev kafatasinin kapattigi karolar. */
    const kafatasi = (a, b) => a >= 97 && a <= 102 && b >= 82 && b <= 83;

    /** Govdenin evden yuruyerek varabildigi ayak noktalari (4 px izgara). */
    const gezin = (govde, kati = () => false) => {
      const harita = {
        width: kat.W, height: kat.H, tileWidth: K, tileHeight: K, inBounds: TiledMap.prototype.inBounds,
        isSolidTile(a, b) { return !this.inBounds(a, b) || !yurunur(karo[b][a]) || kati(a, b); },
        rectBlocked: TiledMap.prototype.rectBlocked,
      };
      const collider = new Collider(harita), N = kat.W * K / ADIM, gorulen = new Set(), sira = [];
      const bas = (x, y) => {
        const no = (y / ADIM) * N + x / ADIM;
        if (gorulen.has(no) || collider.blocked(...footRect(x, y, govde))) return;
        gorulen.add(no); sira.push([x, y]);
      };
      bas(EV.x, EV.y);
      for (let i = 0; i < sira.length; i++) {
        const [x, y] = sira[i];
        bas(x + ADIM, y); bas(x - ADIM, y); bas(x, y + ADIM); bas(x, y - ADIM);
      }
      return { sira, var: (x, y) => gorulen.has((y / ADIM) * N + x / ADIM) };
    };
    /** Tasma icindeki karolardan kacinin vurus menziline ayi girebiliyor? */
    const olc = (govde, kati = () => false) => {
      const { var: varir } = gezin(govde, kati), menzil = ayi.attackRange, r = Math.ceil(menzil / ADIM) * ADIM;
      const vurur = (a, b) => {
        const X = a * K + 8, Y = b * K + 12;                                // karoda duran oyuncunun ayagi
        for (let j = -r; j <= r; j += ADIM) for (let i = -r; i <= r; i += ADIM) {
          if (Math.hypot(i, j) <= menzil && varir(X + i, Y + j)) return true;
        }
        return false;
      };
      const yakin = gez(karo).filter(([a, b, v]) => yurunur(v) && !kati(a, b) && Number.isFinite(yol[b][a])
        && Math.hypot(a * K + 8 - EV.x, b * K + 12 - EV.y) <= ayi.leashRange);
      const kacan = yakin.filter(([a, b]) => !vurur(a, b));
      return {
        yuzde: 100 * (1 - kacan.length / yakin.length), say: yakin.length,
        kacan: kacan.map(([a, b]) => `${a},${b}`), merkez: vurur(96, 84),
      };
    };

    ok('8.3a Ayinin olculeri testin bildigi gibi',
      ayi.collision.w === 26 && ayi.collision.h === 10 && ayi.attackRange === 26 && ayi.leashRange === 300);
    const ince = olc(ayi.collision);
    ok('8.3b Ayi tasmasindaki karolarin en az %97\'sine vurabilir',
      ince.yuzde >= 97, `%${ince.yuzde.toFixed(1)}, ${ince.say} karo, kacan ${liste(ince.kacan)}`);
    ok('8.3c Arenanin ortasi (96,84) bunlarin icinde', ince.merkez);
    // Susler icin pay: kafatasi yerindeyken, iki kat genis govde de her yere varir
    const kalin = olc({ w: 52, h: 20 }, kafatasi);
    ok('8.3d Kafatasi konunca iki kat genis govde de %97\'ye varir',
      kalin.yuzde >= 97 && kalin.merkez, `%${kalin.yuzde.toFixed(1)}, kacan ${liste(kalin.kacan)}`);
    /** Inin onundeki kaya sutunu: kafatasinin kuzey dogusunda, salonun ortasinda duran kaya karolari. */
    const sutun = gez(karo).filter(([a, b, v]) => v === KARO.KAYA && a >= 99 && a <= 113 && b >= 70 && b <= 86);
    const ara = Math.min(...sutun.map(([a, b]) => Math.max(a - 102, 97 - a, b - 83, 82 - b))) - 1;
    ok('8.3e Kafatasi ile kaya sutunu arasinda en az 3 bos karo', ara >= 3, `${ara} karo`);
    const dogu = [...new Set(sutun.map(([, b]) => b))].map((b) => {
      const sag = Math.max(...sutun.filter((q) => q[1] === b).map(([a]) => a));
      let n = 0; while (yurunur(karo[b][sag + 1 + n])) n++;
      return n;
    });
    ok('8.3f Kaya sutunu ile dogu duvari arasi en az 9 karo', dogu.every((n) => n >= 9), dogu.join());
    const bati = gez(karo).filter(([a, b, v]) => v === KARO.KAYA && a >= 80 && a <= 92 && b >= 68 && b <= 80);
    ok('8.3g In duz salon olmadi: iki kaya sutunu duruyor',
      sutun.length >= 35 && bati.length >= 50, `${sutun.length} ve ${bati.length} karo`);
  }

  /* --- 8.4 engel turleri --- */
  /** Karo adada mi? Haritanin kenarina degmeyen, 160 karodan kucuk kaya parcasi (sekil.js'ten ayri hesap). */
  const adaMi = (kat, karo) => {
    const ada = new Array(kat.W * kat.H).fill(false), gorulen = new Set();
    for (const [a, b, v] of gez(karo)) {
      if (v || gorulen.has(b * kat.W + a)) continue;
      const parca = [[a, b]];
      gorulen.add(b * kat.W + a);
      for (const [x, y] of parca) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const no = (y + j) * kat.W + x + i;
        if (karo[y + j]?.[x + i] === KARO.KAYA && !gorulen.has(no)) { gorulen.add(no); parca.push([x + i, y + j]); }
      }
      const kenarda = parca.some(([x, y]) => !x || !y || x === kat.W - 1 || y === kat.H - 1);
      if (!kenarda && parca.length < 160) for (const [x, y] of parca) ada[y * kat.W + x] = true;
    }
    return ada;
  };
  {
    /** Harflerden karo: '#' kaya, '.' zemin, '~' su, 'v' ucurum, '|' teras kenari, '=' gecit. */
    const HARF = { '#': KARO.KAYA, '.': KARO.ZEMIN, '~': KARO.SU, v: KARO.UCURUM, '|': KARO.TERAS, '=': KARO.GECIT };
    const cevir = (satirlar) => satirlar.map((s) => Uint8Array.from(s, (h) => HARF[h]));
    const kucuk = (satirlar) => engeller({ W: satirlar[0].length, H: satirlar.length }, cevir(satirlar));
    /** Zeminin ortasinda en x boy kaya; duvar karolari "a,b" (kayanin kendi icinde), sayilar tur basina. */
    const kutle = (en, boy) => {
      const W = en + 4, H = boy + 4, zemin = '.'.repeat(W), kayali = `..${'#'.repeat(en)}..`;
      const e = kucuk(Array.from({ length: H }, (_, b) => (b > 1 && b < boy + 2 ? kayali : zemin)));
      const l = []; e.forEach((t, i) => { if (t === 'duvar') l.push(`${i % W - 2},${Math.floor(i / W) - 2}`); });
      const say = (tur) => e.filter((t) => t === tur).length;
      return { l, yuz: say('kaya_yuzu') };
    };
    const olculer = [[1, 1], [2, 10], [7, 9], [12, 12]];
    ok('8.4a Salon ortasindaki kaya adasi butunuyle kaya_yuzu', olculer.every(([en, boy]) => {
      const k = kutle(en, boy);
      return k.yuz === en * boy && !k.l.length;
    }));
    // 13x14 (182 karo) ada degil: yanlarda ve ustte bir karo; altta kenar, on yuzun iki karosu ve yuzun ucunun uzandigi karo
    const buyuk = kutle(13, 14), icerisi = [];
    for (let b = 1; b < 10; b++) for (let a = 1; a < 12; a++) icerisi.push(`${a},${b}`);
    ok('8.4b Buyuk kayada yalniz kenar ve on yuz isigi gecirir, ici duvar', buyuk.l.join() === icerisi.join(), `${buyuk.l.length} duvar`);
    const kenar = kucuk(['######', '######', '######', '######', '######', '######', '......']);
    ok('8.4c Haritanin kenarina dayanan kaya kucuk de olsa ada degil', kenar[2] === 'duvar' && kenar[5 * 6 + 2] === 'kaya_yuzu');
    const tur = kucuk(['.~v|=#']);
    ok('8.4d Su ve ucurum su, teras kenari alcak, zemin ve gecit bos', tur.slice(0, 5).join() === ',su,su,alcak,', tur.join());
    for (const id of adlar) {
      const { kat, karo, engel } = katlar[id], bozuk = [];
      const kaya = (a, b) => !karo[b]?.[a], adada = adaMi(kat, karo), siniflanan = adalar(kat, karo);
      for (const [a, b, v] of gez(karo)) {
        const e = engel[b * kat.W + a];
        if (e && !IC_ENGEL_TURLERI.includes(e)) bozuk.push(`${a},${b} tur ${e}`);
        if (yurunur(v) !== (e === '')) bozuk.push(`${a},${b} yurunurluk`);
        if (v) continue;
        const ada = adada[b * kat.W + a];
        if (ada !== !!siniflanan[b * kat.W + a]) bozuk.push(`${a},${b} ada ${ada}`);
        if (ada) { if (e !== 'kaya_yuzu') bozuk.push(`${a},${b} adada ${e}`); continue; }
        const komsu = [-1, 0, 1].some((j) => [-1, 0, 1].some((i) => !kaya(a + i, b + j)));
        const yuz = komsu || !kaya(a, b + 2) || !kaya(a, b + 3);           // kenar ve on yuzun iki karosu
        let derin = true;                                                  // cevresinde iki, altinda dort karo kaya
        for (let j = -2; j <= 4; j++) for (let i = -2; i <= 2; i++) if (!kaya(a + i, b + j)) derin = false;
        if ((yuz && e !== 'kaya_yuzu') || (derin && e !== 'duvar')) bozuk.push(`${a},${b} ${e}`);
      }
      ok(`8.4e ${id} her karonun engeli dogru`, engel.length === kat.W * kat.H && !bozuk.length, liste(bozuk));
    }
  }

  /* --- 8.5, 8.6 boya --- */
  ok('8.6a Su karesi 260 ms', KARE_MS === 260);
  /** Malzeme, boyacinin paletinden okunur (renkler baska yerde kullanilmaz). */
  const MALZEME = {
    camur: ['#221813', '#2f211a', '#3b2a20', '#473327', '#543d2f', '#64493a', '#86684f'],
    yosun: ['#1d2b27', '#26392f', '#304a37', '#3e5d3f', '#527548', '#6f9155'],
    su: ['#0b1f2b', '#10303d', '#174352', '#205869', '#2f7384', '#4d98a3', '#83c4c6', '#c9ecea'],
  };
  /** '#rrggbb' -> Uint32Array'daki RGBA sayisi */
  const renkNo = (h) => {
    const n = parseInt(h.slice(1), 16);
    return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  };
  for (const id of adlar) {
    const { kat, karo, engel } = katlar[id], { b, sn, oran, ayni } = boyali[id];
    const { W, H } = b, kareler = b.kareler.map((k) => new Uint32Array(k.buffer)), ilk = kareler[0];
    ok(`8.6b ${id} dort kare, dunya pikseli`, W === kat.W * K && H === kat.H * K
      && kareler.length === 4 && kareler.every((k) => k.length === W * H)
      && b.acik.length === W * H && b.yuzBoy.length === W * H && b.teras.length === W * H);
    ok(`8.6c ${id} boyacinin karolari planinkiyle ayni`, b.karolar.every((s, y) => s.join() === karo[y].join()));

    // 8.5: isigi kesen karoda acik renk yok
    const parlak = [];
    for (const [a, c] of gez(karo)) {
      if (engel[c * kat.W + a] !== 'duvar') continue;
      let n = 0;
      for (const kare of kareler) for (let y = c * K; y < c * K + K; y++) for (let x = a * K; x < a * K + K; x++) {
        const r = kare[y * W + x];
        if ((r & 255) > 0x1d || ((r >> 8) & 255) > 0x19 || ((r >> 16) & 255) > 0x1f) n++;
      }
      if (n) parlak.push(`${a},${c}(${n} px)`);
    }
    ok(`8.5 ${id} duvar karosunda #1d191f'den acik piksel yok`, !parlak.length, liste(parlak));

    // Ada: pikselde ayri duran kaya karoda da ayridir (boyacinin adasi engelinki); ustu isikli taslar ve yosundur, kararmaz
    const karisik = [], adada = adalar(kat, karo);
    let ustPx = 0, ustParlak = 0, adaSay = 0;
    parcalar(b.acik, W, (p, n) => {
      if (b.acik[p[0]]) return;
      const turler = new Set();
      for (let i = 0; i < n; i++) {
        const no = (Math.floor(p[i] / W) >> 4) * kat.W + ((p[i] % W) >> 4);
        if (!karo[Math.floor(no / kat.W)][no % kat.W]) turler.add(adada[no]);
      }
      if (turler.size > 1) karisik.push(`${p[0] % W >> 4},${Math.floor(p[0] / W) >> 4}`);
      if (!turler.has(1)) return;
      adaSay++;
      for (let i = 0; i < n; i++) {
        if (b.yuzBoy[p[i]]) continue;
        const r = ilk[p[i]];
        ustPx++;
        ustParlak += ((r & 255) + ((r >> 8) & 255) + ((r >> 16) & 255)) / 3;
      }
    });
    ok(`8.4f ${id} boyacinin adasi engelin adasidir`, adaSay >= 4 && !karisik.length, `${adaSay} ada, karisik ${liste(karisik)}`);
    ok(`8.4g ${id} adalarin ustu kararmaz`, ustParlak / ustPx > 60, `ortalama parlaklik ${(ustParlak / ustPx).toFixed(1)}`);

    // 8.6 doluluk, renk sayisi, ayni bayt, sure
    const renkler = new Set();
    let saydam = 0;
    for (const kare of kareler) for (let i = 0; i < kare.length; i++) {
      renkler.add(kare[i]);
      if (kare[i] >>> 24 !== 255) saydam++;
    }
    ok(`8.6d ${id} her piksel dolu`, !saydam, `${saydam} saydam`);
    ok(`8.6e ${id} en cok 200 renk`, renkler.size <= 200, `${renkler.size} renk`);
    ok(`8.6f ${id} ayni plan ayni bayti verir`, ayni);
    ok(`8.6g ${id} uretim sayma isinin ${ORAN} katini gecmez`, oran < ORAN, `${oran.toFixed(0)} kat, ${sn.toFixed(1)} sn`);

    // Hareket: su karolari karelerde degisir (derinde parilti dusmeyen %3'e kadar karo haric); gecidin altindaki
    // su da oynar. Sudan ve birikintiden uzak karo hic degismez.
    const sulu = (v) => v === KARO.SU || v === KARO.GECIT;
    const suYakini = (a, c) => CEVRE.some(([i, j]) => sulu(karo[c + j]?.[a + i]));
    const birikintide = (a, c) => kat.birikinti.some(([x, y, rx, ry]) =>
      Math.abs(a + 0.5 - x) < rx * 1.3 + 1 && Math.abs(c + 0.5 - y) < ry * 1.3 + 1);
    /** Karonun herhangi bir pikseli ilk kareden farkli mi? */
    const oynarMi = (a, c) => {
      for (let y = c * K; y < c * K + K; y++) for (let i = y * W + a * K; i < y * W + a * K + K; i++) {
        if (kareler.some((kare) => kare[i] !== ilk[i])) return true;
      }
      return false;
    };
    const duran = [], oynayan = [];
    let su = 0;
    for (const [a, c, v] of gez(karo)) {
      const oynar = oynarMi(a, c);
      if (v === KARO.SU) { su++; if (!oynar) duran.push(`${a},${c}`); }
      else if (oynar && !suYakini(a, c) && !birikintide(a, c)) oynayan.push(`${a},${c}`);
    }
    const ayriKare = kareler.every((p, n) => kareler.every((q, k) => k <= n || p.some((r, i) => r !== q[i])));
    ok(`8.6h ${id} su dort karede degisir, su olmayan karo degismez`,
      su > 100 && ayriKare && duran.length <= su * 0.03 && !oynayan.length,
      `${su} su karosu, duran ${liste(duran)}, oynayan ${liste(oynayan)}`);

    // Dikis: karo sinirinda renk farki, karo icindekinden buyuk degil. Siginagin tahtasi 8 px'te bir derzlidir, sayilmaz.
    const tahta = (a, c) => kat.duz.some((d) => a >= d.x - 2 && a <= d.x + d.en + 1 && c >= d.y - 4 && c <= d.y + d.boy + 1);
    const fark = (p, q) => [0, 8, 16].reduce((t, bit) => t + Math.abs(((p >> bit) & 255) - ((q >> bit) & 255)), 0);
    /** sec(a, c): sayilacak karo. Sinirdaki ortalama fark / karo icindeki ortalama fark, yatay ve dikey. */
    const dikis = (sec) => {
      const t = [[0, 0, 0, 0], [0, 0, 0, 0]];                               // [sinir toplam, sinir sayi, ic toplam, ic sayi]
      for (let y = K; y < H; y++) for (let x = K; x < W; x++) {
        if (!sec(x >> 4, y >> 4)) continue;
        const i = y * W + x, u = t[0], d = t[1], yx = x & 15 ? 2 : 0, yy = y & 15 ? 2 : 0;
        u[yx] += fark(ilk[i], ilk[i - 1]); u[yx + 1]++;
        d[yy] += fark(ilk[i], ilk[i - W]); d[yy + 1]++;
      }
      return t.map((q) => (q[0] / q[1]) / (q[2] / q[3]));
    };
    const genel = dikis((a, c) => !tahta(a, c));
    ok(`8.6i ${id} karo sinirinda dikis yok`, genel.every((o) => o < 1.1), genel.map((o) => o.toFixed(3)).join(' / '));
    // Kayanin koyulasan ustu karo karo kesilmesin: duvar karolarinin cevresinde de ayni
    const duvarKiyisi = (a, c) => CEVRE.some(([i, j]) => engel[(c + j) * kat.W + a + i] === 'duvar');
    const kiyi = dikis((a, c) => !tahta(a, c) && karo[c][a] === KARO.KAYA && duvarKiyisi(a, c));
    ok(`8.6j ${id} koyu kaya ustunun kenarinda basamak yok`, kiyi.every((o) => o < 1.25), kiyi.map((o) => o.toFixed(3)).join(' / '));

    // Puruz: malzeme kenarinda uzun duz cizgi yok (kaya kenari: zemin maskesinden)
    const maskeler = Object.entries(MALZEME).map(([ad, renk]) => {
      const s = new Set(renk.map(renkNo));
      return [ad, Uint8Array.from(ilk, (r) => (s.has(r) ? 1 : 0))];
    });
    maskeler.push(['kaya', b.acik]);
    const duzler = maskeler.map(([ad, m]) => {
      let uzun = 0;
      /** Ardarda ayni yonde devam eden kenar parcasi; k: karsi piksel. */
      const tara = (n, uz, no, k) => {
        for (let s = 1; s < n; s++) for (let t = 0, seri = 0; t < uz; t++) {
          const i = no(s, t), kenar = m[i] !== m[i - k] && !tahta((i % W) >> 4, Math.floor(i / W) >> 4);
          seri = kenar ? seri + 1 : 0;
          uzun = Math.max(uzun, seri);
        }
      };
      tara(H, W, (y, x) => y * W + x, W);
      tara(W, H, (x, y) => y * W + x, 1);
      return [ad, uzun];
    });
    ok(`8.6k ${id} camur, yosun, su ve kaya kenari puruzlu`,
      duzler.every(([, n]) => n <= 24), duzler.map(([ad, n]) => `${ad} ${n} px`).join(', '));
  }

  console.log(`\n${pass} gecti, ${fail} kaldi`);
  process.exit(fail ? 1 : 0);
}
