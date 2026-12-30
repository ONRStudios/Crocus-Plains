/**
 * tools/dunya/kaynakSeti.js
 * ---------------------------------------------------------------------------
 * Kaynak dugumleri, istasyonlar, oyuncunun kurdugu yapilar (ve yikiklari), tarla topragi ve
 * ekinler, yildirim atesi, pazar tezgahi, kiralik ve satilik parsel tabelasi cizimlerinin
 * TABLOSU: hangi dosya, hangi cizim, kac kare, hangi yuzey maskesi.
 *
 *   dosya   assets/sprites/ altina gore yol. Adlar data/ dosyalarindakiyle AYNI
 *           (resource_nodes.json sprite/spriteEmpty, stations.json, buildables.json
 *           sprite/spriteOpen/spriteWet/spriteRuined, crops.json sprite, market.json
 *           stall.sprite, buildings.json sign.sprite, plots.json gorsel); atesin adlari
 *           client/js/assets.js YANGIN.
 *   kare    serit kare sayisi (agaclar 3: suslerle ayni ruzgar; ekinler 4: buyume asamasi;
 *           olta yeri 4: yayilan halka; geri kalan 1 - atesin iki karesi iki AYRI dosya)
 *   maske   'agac' (siluetten: ust TOP, yanlar LEFT/RIGHT; 10 px'ten alcak olan tamamen
 *           TOP), 'bina' (ust renkleri TOP, isik renkleri EMIT, kalan FRONT),
 *           'fener' (isik renkleri EMIT, kalan FRONT), null (maske dosyasi yok: tarla
 *           ve parsel topragi zemindir, ekin tamamen on yuz sayilir, ates kendi isigini yakar)
 *   golgeZemin  (maske ayari) yari saydam yer golgesi de TOP: kutuklerin golgesi zemin
 *           gibi aydinlanir, kutuk 'tamamen TOP' kalir (tests/surface.test.mjs 38).
 *   hale    (maske ayari) bu renkteki yari saydam pikseller EMIT: ay mantarinin cevresi de isir.
 *
 * Agaclar suslerdeki agaclarin KENDISI (nesne.js, ayni tohum): kasaba susu ile orman
 * kaynagi yan yana ayni gorunur. Agacin ayak payi (data ayakPay) susteki derinlikle
 * ayni: mese 6, cam 4, hus 4; kutuk ayni payla ayni ayak hizasina oturur.
 *
 * Cit ve kapi maskesi 'bina', 'agac' DEGIL: agac kurali her karonun iki kenarini yan yuz
 * boyar, yan yana dizilen citte isik her karoda bir dikis yapardi. Cizimleri yapi.js'te.
 *
 * Madenler, olta yeri, ay mantari, magaranin kristali ve mantari maden.js'te; ulasim duraginin bekleyen arabasi atliAraba.js'te.
 * fish_spot_swamp burada YOK: bataklik haritasina kadar tools/gen-placeholder-assets.js yazar.
 * ---------------------------------------------------------------------------
 */
import { hex } from './firca.js';
import * as N from './nesne.js';
import * as K from './kaynak.js';
import * as Y from './yapi.js';
import * as E from './ekin.js';
import * as M from './maden.js';
import * as Z from './parselZemin.js';
import { atliAraba } from './atliAraba.js';
import { yangin } from './yangin.js';
import { renkKumesi, otoMaske } from './maske.js';
import { SURFACE, SURFACE_COLORS } from '../../shared/surface.js';

const memo = (f) => { let t = null; return () => t || (t = f()); };

const ATES = { ust: renkKumesi(K.ATES_UST), isik: renkKumesi(K.ATES_ISIK) };
const ZEMIN = { golgeZemin: true };
const OCAK = { ust: renkKumesi(K.OCAK_UST), isik: renkKumesi(K.OCAK_ISIK) };
const CIT = { ust: renkKumesi(Y.YAPI_UST) };
const MANTAR = { isik: renkKumesi(M.MANTAR_ISIK), golgeZemin: true, hale: M.HALE };
const MESALE = { isik: renkKumesi(Y.MESALE_ISIK) };
const KRISTAL = { isik: renkKumesi(M.KRISTAL_ISIK), golgeZemin: true };

// ad, cizim, kare, maske, maske ayari
const TABLO = [
  ['tree_oak', () => N.agac('mese', 1), 3, 'agac'], ['tree_oak_stump', () => K.kutukKesik('mese'), 1, 'agac', ZEMIN],
  ['tree_pine', () => N.cam(1), 3, 'agac'], ['tree_pine_stump', () => K.kutukKesik('cam'), 1, 'agac', ZEMIN],
  ['tree_birch', () => N.hus(1), 3, 'agac'], ['tree_birch_stump', () => K.kutukKesik('hus'), 1, 'agac', ZEMIN],
  ['bush_berry', () => N.cali(true), 1, 'agac'], ['bush_berry_empty', () => N.cali(false), 1, 'agac'],
  ['plant_fiber', K.lifOtu, 1, 'agac'], ['plant_fiber_empty', K.lifKesik, 1, 'agac'],
  ['herb_patch', K.sifaliOt, 1, 'agac'], ['herb_patch_empty', K.sifaliKesik, 1, 'agac'],
  ['hive', () => K.kovan(true), 1, 'agac'], ['hive_empty', () => K.kovan(false), 1, 'agac'],
  ['workbench', K.tezgah, 1, 'agac'], ['workbench_ruined', K.tezgahYikik, 1, 'agac'],
  ['forge', K.ocak, 1, 'bina', OCAK], ['forge_ruined', K.ocakYikik, 1, 'agac'],
  ['campfire', K.kampAtesi, 1, 'bina', ATES], ['campfire_ruined', K.atesYikik, 1, 'agac'],
  ['loom', K.dokuma, 1, 'agac'], ['loom_ruined', K.dokumaYikik, 1, 'agac'],
  ['anvil', K.ors, 1, 'agac'], ['anvil_ruined', K.orsYikik, 1, 'agac'],
  ['cauldron', K.kazan, 1, 'agac'], ['cauldron_ruined', K.kazanYikik, 1, 'agac'],
  ['signpost', K.tabelaIstasyon, 1, 'agac'], ['signpost_ruined', K.tabelaYikik, 1, 'agac'],
  ['well', K.kuyuIstasyon, 1, 'agac'],
  ['stall_down', () => K.pazarTezgahi('down'), 1, 'agac'], ['stall_up', () => K.pazarTezgahi('up'), 1, 'agac'],
  ['stall_left', () => K.pazarTezgahi('left'), 1, 'agac'], ['stall_right', () => K.pazarTezgahi('right'), 1, 'agac'],
  ['rent_sign', K.kiralikTabela, 1, 'agac'],
  ['plot_sign', K.parselTabela, 1, 'agac'], ['plot_stake', K.parselKazik, 1, 'agac'],
  ['fence_wood', Y.cit, 1, 'bina', CIT], ['fence_wood_ruined', Y.citYikik, 1, 'agac'],
  ['gate_wood', () => Y.kapi(false), 1, 'bina', CIT], ['gate_wood_open', () => Y.kapi(true), 1, 'bina', CIT],
  ['gate_wood_ruined', Y.kapiYikik, 1, 'agac'],
  ['chest_wood', Y.sandik, 1, 'agac'], ['chest_wood_ruined', Y.sandikYikik, 1, 'agac'],
  ['torch_post', Y.mesale, 1, 'fener', MESALE], ['torch_post_ruined', Y.mesaleYikik, 1, 'agac'],
  ['farmland', () => E.tarla('kuru'), 1, null], ['farmland_wet', () => E.tarla('islak'), 1, null],
  ['farmland_ruined', () => E.tarla('yikik'), 1, null],
  ['plot_dirt', Z.toprak, 4, null], ['plot_dirt_edge', Z.toprakKenar, 1, null],
  ['floor_grass', Z.cimKaresi, 1, null], ['floor_dirt', Z.toprakKaresi, 1, null],
  ['crop_wheat', () => E.ekin('wheat'), 4, null], ['crop_potato', () => E.ekin('potato'), 4, null],
  ['crop_carrot', () => E.ekin('carrot'), 4, null],
  ['wildfire_a', () => yangin(0), 1, null], ['wildfire_b', () => yangin(1), 1, null],
  ['ore_stone', M.tasYatagi, 1, 'agac'], ['ore_stone_empty', M.tasBos, 1, 'agac', ZEMIN],
  ['ore_copper', M.bakirDamari, 1, 'agac'], ['ore_copper_empty', M.bakirBos, 1, 'agac', ZEMIN],
  ['ore_coal', M.komurDamari, 1, 'agac'], ['ore_coal_empty', M.komurBos, 1, 'agac', ZEMIN],
  ['ore_iron', M.demirDamari, 1, 'agac'], ['ore_iron_empty', M.demirBos, 1, 'agac', ZEMIN],
  ['fish_spot', M.balikYeri, M.BALIK_KARE, 'agac', ZEMIN], ['fish_spot_empty', M.balikBos, 1, 'agac', ZEMIN],
  ['glowcap', M.ayMantari, 1, 'fener', MANTAR], ['glowcap_empty', M.ayMantariBos, 1, 'agac', ZEMIN],
  ['ore_crystal', M.kristal, 1, 'fener', KRISTAL], ['ore_crystal_empty', M.kristalBos, 1, 'agac', ZEMIN],
  ['cave_mushroom', M.magaraMantari, 1, 'agac', ZEMIN], ['cave_mushroom_empty', M.magaraMantariBos, 1, 'agac', ZEMIN],
  ['coach_station', atliAraba, 1, 'agac'],
];

/** KAYNAKLAR: [{ dosya, ciz, kare, maske, maskeAyar }] - ciz() ilk cagrida cizer ve onbellege alir. */
export const KAYNAKLAR = TABLO.map(([ad, f, kare, maske, maskeAyar = {}]) => ({
  dosya: `resources/${ad}.png`, ciz: memo(f), kare, maske, maskeAyar,
}));

/**
 * maskeUret(k) -> Tuval: k'nin yuzey maskesi. otoMaske kuralina ek olarak golgeZemin
 * ayari olanlarda yari saydam (alfa 1-127) yer golgesi pikselleri TOP, hale rengindekiler EMIT boyanir.
 */
export function maskeUret(k) {
  const tuval = k.ciz();
  const { golgeZemin, hale, ...ayar } = k.maskeAyar;
  const m = otoMaske(tuval, k.kare, { tur: k.maske, ...ayar });
  if (golgeZemin) {
    const renk = (sinif) => [...SURFACE_COLORS[sinif], 255], isik = hale && hex(hale).slice(0, 3).join();
    for (let y = 0; y < tuval.h; y++) for (let x = 0; x < tuval.w; x++) {
      const p = tuval.al(x, y);
      if (p && p[3] > 0 && p[3] < 128) m.koy(x, y, renk(p.slice(0, 3).join() === isik ? SURFACE.EMIT : SURFACE.TOP));
    }
  }
  return m;
}
