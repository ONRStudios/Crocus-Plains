/**
 * server/content/content.js
 * ---------------------------------------------------------------------------
 * ICERIK KAYIT DEFTERI.
 *
 * data/*.json dosyalarini okur, capraz referanslari DOGRULAR ve bellege alir.
 * Amaç: yeni item / tarif / node / mob eklemek icin KOD DEGISTIRMEK GEREKMESIN.
 * Bir yazim hatasi varsa sunucu daha acilirken net bir hatayla soyler.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';
import { EQUIP_STAT_KEYS } from '../../shared/stats.js';
import { MOB_TEMPERAMENTS, PROJECTILE_KINDS } from '../../shared/constants.js';
import { uzaktanVurur } from '../../shared/formulas.js';
import { buildableStationKey } from '../../shared/stations.js';
import { tileShadowTable } from '../../shared/tiles.js';

function readJson(rootDir, rel) {
  const abs = path.join(rootDir, rel);
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    throw new Error(`İçerik dosyası okunamadı: ${rel}\n  ${e.message}`);
  }
}

const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));

/**
 * Sahneleri acik/kapali diye ayirir (data/scenes.json "kapali": true).
 * Kapali sahne YUKLENMEZ ama adi, haritasi ve verisi durur; yeni haritalar
 * gelince bayrak kalkar. Saf fonksiyon: testler dogrudan cagirir.
 *
 * DENEME SAHNESI ("deneme": true, hep "kapali": true): normal oyunda kapali;
 * denemeSahne (sunucuda DENEME_SAHNE ortam degiskeni) onun id'siyse kapalidan
 * cikar, acik listeye girer. Deneme sahnesi olmayan bir id hata.
 *
 * @returns {{ tum, acik, kapali: Set, ozellik: Set, denemeSahne: string, hatalar: string[] }}
 *   denemeSahne: acilan deneme sahnesinin kimligi; yoksa ''
 */
export function sahneleriAyir(scenesJson, { denemeSahne = '' } = {}) {
  const kayitlar = scenesJson?.scenes || [];
  const hatalar = [];
  let acilan = '';
  if (denemeSahne) {
    if (kayitlar.some((s) => s.id === denemeSahne && s.deneme)) acilan = denemeSahne;
    else hatalar.push(`DENEME_SAHNE=${denemeSahne}: data/scenes.json'da "deneme": true olan bir sahne değil`);
  }
  const kapaliMi = (s) => s.kapali && s.id !== acilan;
  const kapali = new Set(kayitlar.filter(kapaliMi).map((s) => s.id));
  const acik = kayitlar.filter((s) => !kapaliMi(s));
  for (const s of kayitlar) {
    if (s.default && s.kapali) hatalar.push(`data/scenes.json: varsayılan sahne "${s.id}" kapalı olamaz`);
    // Deneme sahnesi acik oyuna sizmasin
    if (s.deneme && !s.kapali) hatalar.push(`data/scenes.json: deneme sahnesi "${s.id}" "kapali": true olmalı`);
    // Hucre, merkezi acilan alana girince acilir: yarim hucreden dar alan oyuncunun bulundugu hucreyi bile acmayabilir
    const enAz = Math.ceil(s.sis?.hucre / 2);
    if (s.sis !== undefined && !['hucre', 'genis', 'yuksek'].every((a) => Number.isInteger(s.sis?.[a]) && s.sis[a] > 0)) {
      hatalar.push(`data/scenes.json: sahne "${s.id}" için "sis" alanındaki "hucre", "genis" ve "yuksek" sıfırdan büyük tam sayı olmalı`);
    } else if (s.sis !== undefined && (s.sis.genis < enAz || s.sis.yuksek < enAz)) {
      hatalar.push(`data/scenes.json: sahne "${s.id}" için "sis" alanındaki "genis" ve "yuksek" en az "hucre" değerinin yarısı (${enAz}) olmalı`);
    }
  }
  return { tum: kayitlar, acik, kapali, ozellik: new Set(scenesJson?.kapaliOzellikler || []), denemeSahne: acilan, hatalar };
}

export class Content {
  /** denemeSahne: DENEME_SAHNE ortam degiskeni (bkz. sahneleriAyir); bos = normal oyun. */
  constructor(rootDir, { denemeSahne = '' } = {}) {
    this.rootDir = rootDir;
    this._denemeIstegi = denemeSahne;
    this.warnings = [];
    this.load();
    this.validate();
  }

  load() {
    const R = this.rootDir;
    /** Ulasim ayarlari (at arabasi / karavan ucretleri ve hat gorselleri). */
    this.travel = readJson(R, 'data/travel.json');

    const itemsFile = readJson(R, 'data/items.json');
    const recipesFile = readJson(R, 'data/recipes.json');
    const skillsFile = readJson(R, 'data/skills.json');
    const nodesFile = readJson(R, 'data/resource_nodes.json');
    const mobsFile = readJson(R, 'data/mobs.json');
    const cropsFile = readJson(R, 'data/crops.json');
    const passivesFile = readJson(R, 'data/passives.json');
    const stationsFile = readJson(R, 'data/stations.json');
    const npcsFile = readJson(R, 'data/npcs.json');
    const scenesFile = readJson(R, 'data/scenes.json');
    const effectsFile = readJson(R, 'data/effects.json');
    const qualityFile = readJson(R, 'data/quality.json');
    /** Ekonominin CIKIS ayarlari: onarim, istasyon ucreti, bayilma cezasi. */
    this.economy = readJson(R, 'data/economy.json');
    /** Arazi ayarlari (BLOK E1): bedel, sartlar, tapu masasi. Parsellerin
     *  YERI burada degil, Tiled haritasindaki "plots" katmanindadir. */
    this.plots = readJson(R, 'data/plots.json');
    /** Arazi aidati ve yikinti penceresi (yoksa aidat hic islemez). */
    this.upkeep = this.plots.upkeep || null;
    /** Yikik yapiyi onarma ayarlari. */
    this.repair = this.plots.repair || null;
    /** Araziye kurulabilen yapilar (BLOK E2): cit, kapi, sandik, tezgah, dekor. */
    const buildFile = readJson(R, 'data/buildables.json');
    /** Pazar standlari (BLOK E3): kira, sure, tezgah siniri, stant tanimi. */
    const marketFile = readJson(R, 'data/market.json');
    /** Kiralik binalar (BLOK E4): kira kademeleri, donem, tabela. */
    const buildingFile = readJson(R, 'data/buildings.json');

    this.itemList = itemsFile.items;
    this.recipeList = recipesFile.recipes;
    this.skillList = skillsFile.lines;
    this.nodeList = nodesFile.nodes;
    this.mobList = mobsFile.mobs;
    this.stationList = stationsFile.stations;
    this.npcList = npcsFile.npcs;
    /** Kapali sahneler yuklenmez: sceneList yalniz acik olanlar, sceneListTum hepsi. */
    const ayirim = sahneleriAyir(scenesFile, { denemeSahne: this._denemeIstegi });
    this.sceneListTum = ayirim.tum;
    this.sceneList = ayirim.acik;
    this.kapaliSahneler = ayirim.kapali;
    this.kapaliOzellikler = ayirim.ozellik;
    this.sahneHatalari = ayirim.hatalar;
    /** Acilan deneme sahnesinin id'si (girisYeri her girisi oraya koyar); yoksa ''. */
    this.denemeSahne = ayirim.denemeSahne;
    this.effectList = effectsFile.effects || [];
    /** Kalite kademeleri (BLOK D) - kalite item ORNEGINDE durur, bkz shared/quality.js */
    this.qualityTiers = qualityFile.tiers || [];
    this.defaultQuality = qualityFile.default || 'common';
    /** Aclik esikleri: en dusuk "below" kazanir (bkz. game/effects.js). */
    this.hungerTiers = [...(effectsFile.hungerTiers || [])].sort((a, b) => a.below - b.below);
    /** BLOK F - gece karanliginda disarida kalmanin stat cezasi (yoksa null). */
    this.nightPenalty = effectsFile.nightPenalty || null;
    /** Dovus disinda can yenilenmesi (yoksa null - hic iyilesme olmaz). */
    this.regen = effectsFile.regen || null;

    /**
     * GUN DONGUSU (BLOK H). Fazlar ve gecenin karanligi KODDA DEGIL burada:
     * "gece ne kadar karanlik olsun" bir denge ayaridir, mimari degil.
     */
    const dayFile = readJson(R, 'data/daycycle.json');
    this.dayPhases = dayFile.phases || [];
    /** 0.25 -> gunun basi 06:00. Istemci saati bununla yazar. */
    this.clockOffset = dayFile.clockOffset ?? 0.25;

    /** DINAMIK HAVA (BLOK H): sanslar, sureler, etkiler, yildirim. */
    this.weather = readJson(R, 'data/weather.json');
    this.weatherTypes = byId(this.weather.types || []);
    /** Hava gecisi: pat diye degil, bu sure boyunca karisarak. */
    this.weatherTransitionMs = (this.weather.transitionSec ?? 8) * 1000;

    /**
     * STATIK HARITA ISIKLARI (data/lights.json): tur basina yaricap/renk.
     * Haritadaki nokta sadece YERI soyler, olcusu buradan gelir - boylece
     * sehrin butun sokak isiklari tek satirdan ayarlanir.
     */
    this.lights = readJson(R, 'data/lights.json');
    /* HARITA KARELERININ GOLGE IZI (BLOK W4): tile adi -> ince seritler.
     * Sadece istisnalar; listede olmayan kati kare tum karesiyle keser. */
    this.tileShadows = tileShadowTable(readJson(R, 'data/tile_shadows.json'));
    this.lightTypes = byId(this.lights.types || []);
    this.maxSkillLevel = skillsFile.maxLevel ?? 50;

    this.items = byId(this.itemList);
    this.recipes = byId(this.recipeList);
    this.skills = byId(this.skillList);
    this.nodes = byId(this.nodeList);
    this.mobs = byId(this.mobList);
    /* EKINLER. Tohumdan da aranabilmeli: oyuncu tarlaya basinca "cantasindaki
     * hangi tohum ekilebilir" diye bakiyoruz, ekin adiyla degil. */
    this.cropList = cropsFile.crops || [];
    this.crops = byId(this.cropList);
    this.cropsBySeed = Object.fromEntries(this.cropList.map((c2) => [c2.seed, c2]));

    /* UGRAS PASIFLERI. Iki turlu aranir:
     *   ugrasa gore  - ugras menusunde "bu ugras ne veriyor" icin
     *   etkiye gore  - kodda "yakin dovus hasari kac artti" icin
     * Ayni etkiyi birden fazla ugras besleyebilir, degerler toplanir. */
    this.passiveList = passivesFile.passives || [];
    this.passivesBySkill = {};
    for (const p of this.passiveList) (this.passivesBySkill[p.skill] ||= []).push(p);
    /** Canli AYARLARI (tek tek canli degil): ganimet koruma penceresi vb. */
this.mobSettings = {
      lootProtectSec: mobsFile.lootProtectSec ?? 30,
      corpseSec: mobsFile.corpseSec ?? 60,
    };
    /* SIRALAMA DOGRULANIR: koruma les omrunden uzun olursa "sure dolunca
     * herkese acilir" asamasi hic yasanmaz. Ilk surumde tam olarak bu
     * olmustu (120 sn koruma, 45-90 sn les) ve sessizce yanlis calisiyordu. */
    if (this.mobSettings.lootProtectSec >= this.mobSettings.corpseSec) {
      console.warn(`[icerik] UYARI: ganimet korumasi (${this.mobSettings.lootProtectSec} sn) `
        + `leşin ömründen (${this.mobSettings.corpseSec} sn) kısa olmalı - `
        + 'yoksa leş kimseye açılmadan çözülür.');
    }
    this.stations = byId(this.stationList);
    this.npcs = byId(this.npcList);
    this.scenes = byId(this.sceneListTum);
    this.effects = byId(this.effectList);

    /** Tiled 'spawns' katmanindaki kind -> ne tur entity oldugu */
    this.buildableList = buildFile.objects || [];
    this.buildables = byId(this.buildableList);
    this.buildSettings = {
      maxPerPlot: buildFile.maxPerPlot ?? 150,
      maxLightsPerPlot: buildFile.maxLightsPerPlot ?? 60,
      refundRatio: buildFile.refundRatio ?? 1,
    };
    /**
     * Yapi tanimindaki "station" bir data/stations.json KIMLIGIDIR
     * (station_workbench). Uretim kodu ise ISTASYON ANAHTARINI arar
     * (workbench). Cevirmeyi burada bir kere yapiyoruz ki her uretimde
     * tekrar aranmasin ve iki isim karismasin.
     */
    for (const b of this.buildableList) {
      if (b.kind !== 'station') continue;
      const st = this.stations[b.station];
      b.stationKey = buildableStationKey(b, this.stations);
      /* Carpisma kutusunu ISTASYONDAN devral. Sehirdeki ors kati ama
       * arazine kurdugun icinden gecilir olsaydi tutarsiz gorunurdu -
       * ayni sprite, ayni nesne. Yapinin kendi "collision" alani varsa o
       * kazanir; yoksa istasyonunki kullanilir. */
      if (!b.collision && st?.collision) b.collision = st.collision;
    }

    this.market = {
      rent: marketFile.rent ?? 8,
      leaseMin: marketFile.leaseMin ?? 30,
      maxListings: marketFile.maxListings ?? 10,
      maxUnitPrice: marketFile.maxUnitPrice ?? 100000,
    };
    this.stallDef = marketFile.stall || null;

    this.buildings = {
      periodMin: buildingFile.periodMin ?? 10080,
      /** Kira gunu gectikten sonraki YIKINTI PENCERESI - bina hala kiracinindir. */
      derelictMin: buildingFile.derelictMin ?? 14400,
      latePenalty: buildingFile.latePenalty ?? 0,
      maxPerCharacter: buildingFile.maxPerCharacter ?? 1,
      tiers: buildingFile.tiers || {},
    };
    this.rentSign = buildingFile.sign || null;

    this.spawnKinds = new Map();
    for (const n of this.nodeList) this.spawnKinds.set(n.id, { type: 'node', def: n });
    for (const m of this.mobList) this.spawnKinds.set(m.id, { type: 'mob', def: m });
    for (const s of this.stationList) this.spawnKinds.set(s.id, { type: 'station', def: s });
    for (const n of this.npcList) this.spawnKinds.set(n.id, { type: 'npc', def: n });
  }

  validate() {
    const err = [];
    const warn = (m) => this.warnings.push(m);
    const needItem = (id, where) => { if (id && !this.items[id]) err.push(`${where}: bilinmeyen item "${id}"`); };
    const needSkill = (id, where) => { if (id && !this.skills[id]) err.push(`${where}: bilinmeyen uğraş "${id}"`); };
    // Yanlis yazilan mermi sessizce diken cizilirdi
    const needProjectile = (tur, where) => { if (tur && !PROJECTILE_KINDS.includes(tur)) err.push(`${where}: bilinmeyen mermi "${tur}" (${PROJECTILE_KINDS.join(' | ')})`); };

    for (const r of this.recipeList) {
      needSkill(r.skill, `recipes/${r.id}`);
      for (const i of r.inputs || []) needItem(i.item, `recipes/${r.id}.inputs`);
      for (const o of r.outputs || []) needItem(o.item, `recipes/${r.id}.outputs`);
      if (r.station && !this.stationList.some((s) => s.station === r.station)) {
        err.push(`recipes/${r.id}: "${r.station}" adlı istasyon data/stations.json içinde yok`);
      }
    }

    for (const n of this.nodeList) {
      needSkill(n.skill, `resource_nodes/${n.id}`);
      for (const y of n.yields || []) needItem(y.item, `resource_nodes/${n.id}.yields`);
    }

    /* --- Canlilar (BLOK F) ---------------------------------------------
     * Mizac yanlis yazilirsa canli sessizce "notr" olur ve kimse fark etmez:
     * agresif olmasi gereken gece yaratigi kuzu gibi durur. O yuzden
     * acilista yakaliyoruz.
     */
    for (const m of this.mobList) {
      needSkill(m.xpSkill, `mobs/${m.id}`);
      for (const l of m.loot || []) needItem(l.item, `mobs/${m.id}.loot`);
      if (m.temperament && !MOB_TEMPERAMENTS.includes(m.temperament)) {
        err.push(`mobs/${m.id}: bilinmeyen mizaç "${m.temperament}" (${MOB_TEMPERAMENTS.join(' | ')})`);
      }
      if (m.nightBuff?.temperament && !MOB_TEMPERAMENTS.includes(m.nightBuff.temperament)) {
        err.push(`mobs/${m.id}.nightBuff: bilinmeyen mizaç "${m.nightBuff.temperament}"`);
      }
      if (m.attackType && m.attackType !== 'melee' && m.attackType !== 'ranged') {
        err.push(`mobs/${m.id}: "attackType" melee veya ranged olmalı`);
      }
      if (m.attackType === 'ranged' && !(m.attackRange > 0)) {
        err.push(`mobs/${m.id}: menzilli canlının "attackRange" değeri olmalı`);
      }
      needProjectile(m.projectile, `mobs/${m.id}`);
      // Suru mesafesi yanlis yazilirsa suru sessizce tek tek saldirir
      if (m.pack !== undefined && !(typeof m.pack === 'number' && m.pack > 0)) {
        err.push(`mobs/${m.id}: "pack" 0'dan büyük bir sayı olmalı`);
      }
      // Isiga gelme mesafesi yanlissa canavar mesaleye sessizce aldirmaz
      if (m.isigaGelir !== undefined && !(typeof m.isigaGelir === 'number' && m.isigaGelir > 0)) {
        err.push(`mobs/${m.id}: "isigaGelir" 0'dan büyük bir sayı olmalı`);
      }
      // Isirik: etkisi yanlis yazilirsa canavar sessizce yalniz can yakar
      if (m.isirik !== undefined) {
        const yer = `mobs/${m.id}.isirik`;
        if (!m.isirik?.effect) err.push(`${yer}: "effect" alanı zorunlu`);
        else if (!this.effects[m.isirik.effect]) err.push(`${yer}: bilinmeyen etki "${m.isirik.effect}" (data/effects.json)`);
        if (!(typeof m.isirik?.ms === 'number' && m.isirik.ms > 0)) err.push(`${yer}: "ms" 0'dan büyük bir sayı olmalı`);
      }
      // Korkak canlinin kacacak yeri olmali; aggro menzili onun icin anlamsizdir
      if (m.temperament === 'skittish' && !(m.fleeRange > 0)) {
        warn(`mobs/${m.id}: korkak canlıda "fleeRange" yok, varsayılan kullanılacak`);
      }
    }

    for (const it of this.itemList) {
      if (it.icon === undefined) warn(`items/${it.id}: "icon" alanı yok, bilinmeyen ikon kullanılacak`);
      if (it.skill) needSkill(it.skill, `items/${it.id}`);
      needProjectile(it.projectile, `items/${it.id}`);
      if (uzaktanVurur(it) && !it.projectile) warn(`items/${it.id}: uzaktan vuran silahta "projectile" yok, atışı diken çizilir`);
      // Yiyecek/iksir bir etki veriyorsa o etki gercekten tanimli olmali
      if (it.buff?.id && !this.effects[it.buff.id]) {
        err.push(`items/${it.id}.buff: bilinmeyen etki "${it.buff.id}" (data/effects.json)`);
      }
      // Isik veren esya (BLOK H): yaricapsiz mesale sessizce hicbir sey yapmaz
      if (it.light && !(it.light.radius > 0)) {
        err.push(`items/${it.id}.light: "radius" 0'dan büyük olmalı`);
      }
    }

    /* --- Etkiler (buff/debuff) -----------------------------------------
     * Stat adi yanlis yazilirsa etki sessizce hicbir sey yapmaz. Bunu
     * calisma zamaninda fark etmek zor - o yuzden acilista yakaliyoruz.
     */
    for (const e of this.effectList) {
      if (e.kind !== 'buff' && e.kind !== 'debuff') err.push(`effects/${e.id}: "kind" buff veya debuff olmalı`);
      if (e.upgradesTo && !this.effects[e.upgradesTo]) {
        err.push(`effects/${e.id}.upgradesTo: bilinmeyen etki "${e.upgradesTo}"`);
      }
      for (const k of Object.keys(e.stats || {})) {
        if (!EQUIP_STAT_KEYS.includes(k)) {
          err.push(`effects/${e.id}.stats: bilinmeyen stat "${k}" (shared/stats.js -> EQUIP_STAT_KEYS)`);
        }
      }
    }
    /* --- Kalite kademeleri --------------------------------------------- */
    if (!this.qualityTiers.length) err.push('data/quality.json: hiç kalite kademesi yok');
    if (!this.qualityTiers.some((t) => t.id === this.defaultQuality)) {
      err.push(`data/quality.json: varsayılan kalite "${this.defaultQuality}" kademeler arasında yok`);
    }
    for (const t of this.qualityTiers) {
      if (typeof t.stat !== 'number' || typeof t.value !== 'number') {
        err.push(`quality/${t.id}: "stat" ve "value" sayı olmalı`);
      }
    }

    /* --- Arazi (BLOK E1) ------------------------------------------------
     * Sart yanlis yazilirsa arazi ya herkese bedava acilir ya da hic acilmaz;
     * ikisi de calisma zamaninda fark edilmesi zor hatalar. */
    {
      const pl = this.plots || {};
      if (typeof pl.price !== 'number' || pl.price < 0) err.push('plots.json: "price" sıfır ya da pozitif bir sayı olmalı');
      if (typeof pl.maxPerCharacter !== 'number' || pl.maxPerCharacter < 1) err.push('plots.json: "maxPerCharacter" en az 1 olmalı');
      const req = pl.requires || {};
      if (req.anySkillLevel != null && (typeof req.anySkillLevel !== 'number' || req.anySkillLevel < 1)) {
        err.push('plots.json/requires: "anySkillLevel" en az 1 olmalı');
      }
      if (req.anySkillLevel > this.maxSkillLevel) {
        err.push(`plots.json/requires: "anySkillLevel" (${req.anySkillLevel}) uğraş tavanının (${this.maxSkillLevel}) üstünde - arazi hiç açılmaz`);
      }
      if (req.playtimeMin != null && (typeof req.playtimeMin !== 'number' || req.playtimeMin < 0)) {
        err.push('plots.json/requires: "playtimeMin" sıfır ya da pozitif olmalı');
      }
      const memur = pl.office?.npc;
      if (!memur) err.push('plots.json/office: "npc" alanı yok - arazi alınacak bir masa olmaz');
      else if (!this.npcs[memur]) err.push(`plots.json/office: bilinmeyen NPC "${memur}" (data/npcs.json)`);
    }

    for (const t of this.hungerTiers) {
      if (!this.effects[t.effect]) err.push(`effects.json/hungerTiers: bilinmeyen etki "${t.effect}"`);
      if (typeof t.below !== 'number') err.push(`effects.json/hungerTiers: "below" bir sayı olmalı`);
    }

    /* --- Gun dongusu (BLOK H) -------------------------------------------
     * Fazlar 0'dan 1'e KESINTISIZ olmali. Bir bosluk kalirsa oyun o araliga
     * geldiginde son faza duser ve isik aniden siçrar - fark etmesi zor,
     * o yuzden acilista yakaliyoruz.
     */
    if (!this.dayPhases.length) err.push('daycycle.json: "phases" boş');
    else {
      let sinir = 0;
      for (const p of this.dayPhases) {
        if (Math.abs(p.from - sinir) > 0.0001) {
          err.push(`daycycle.json/${p.id}: faz ${sinir} yerine ${p.from} noktasında başlıyor - fazlar kesintisiz olmalı`);
        }
        if (!(p.light >= 0 && p.light <= 1)) err.push(`daycycle.json/${p.id}: "light" 0 ile 1 arasında olmalı`);
        sinir = p.to;
      }
      if (Math.abs(sinir - 1) > 0.0001) err.push(`daycycle.json: fazlar 1.0 yerine ${sinir} noktasında bitiyor`);
    }

    /* --- Can yenilenmesi -------------------------------------------------
     * Yanlis yazilmis bir sayi burada sessizce "hic iyilesme" ya da "aninda
     * iyilesme" demek olur; ikisi de oyunu degistirir, ikisi de fark etmesi
     * zordur. O yuzden acilista bakiyoruz.
     */
    if (this.regen) {
      const r = this.regen;
      if (!(r.perSec > 0)) err.push('effects.json/regen: "perSec" 0\'dan büyük olmalı');
      if (!(r.outOfCombatMs >= 0)) err.push('effects.json/regen: "outOfCombatMs" eksi olamaz');
      if (r.minHunger !== undefined && !(r.minHunger >= 0 && r.minHunger <= 100)) {
        err.push('effects.json/regen: "minHunger" 0 ile 100 arasında olmalı');
      }
      // Takattan hizli iyilesen can, takati anlamsiz kilar
      if (r.perSec >= 4) warn('effects.json/regen: can takattan hızlı yenileniyor - kasıtlı mi?');
    }

    if (this.nightPenalty) {
      const np = this.nightPenalty;
      if (!this.effects[np.effect]) err.push(`effects.json/nightPenalty: bilinmeyen etki "${np.effect}"`);
      if (!(np.belowLight > 0 && np.belowLight <= 1)) {
        err.push('effects.json/nightPenalty: "belowLight" 0 ile 1 arasında olmalı');
      }
      for (const f of np.phases || []) {
        if (!this.dayPhases.some((p) => p.id === f)) {
          err.push(`effects.json/nightPenalty.phases: "${f}" diye bir gün fazı yok (data/daycycle.json)`);
        }
      }
    }

    /* --- Isik turleri (data/lights.json) ---------------------------------
     * Bozuk "guc" isigi sessizce yok eder ya da cezayi yanlis kaldirir,
     * bozuk "parilti" ekranda renk yerine hicbir sey birakir; tirnak icinde
     * yazilan true/false hic yazilmamis sayilirdi (shared/light.js). */
    for (const t of this.lights.types || []) {
      if (t.guc !== undefined && !(typeof t.guc === 'number' && t.guc > 0 && t.guc <= 1)) {
        err.push(`lights.json/${t.id}: "guc" 0'dan büyük, en çok 1 olan bir sayı olmalı`);
      }
      const p = t.parilti;
      if (p !== undefined && !(Array.isArray(p) && p.length === 3 && p.every((v) => Number.isInteger(v) && v >= 0 && v <= 255))) {
        err.push(`lights.json/${t.id}: "parilti" 0 ile 255 arasında üç tam sayı olmalı, örneğin [44, 70, 104]`);
      }
      for (const alan of ['sabit', 'hale']) {
        if (t[alan] !== undefined && typeof t[alan] !== 'boolean') err.push(`lights.json/${t.id}: "${alan}" true ya da false olmalı (tırnaksız)`);
      }
    }

    /* --- Hava (BLOK H) --------------------------------------------------- */
    const havaSanslari = [this.weather.default || {}, ...Object.values(this.weather.byScene || {})];
    for (const grup of havaSanslari) {
      for (const [tur, ayar] of Object.entries(grup)) {
        if (!this.weatherTypes[tur]) err.push(`weather.json: "${tur}" diye bir hava türü tanımlı değil`);
        if (ayar.chance !== undefined && !(ayar.chance >= 0 && ayar.chance <= 1)) {
          err.push(`weather.json/${tur}: "chance" 0 ile 1 arasında olmalı`);
        }
        const d = ayar.durationMin;
        if (d && (!Array.isArray(d) || d.length !== 2 || d[0] > d[1])) {
          err.push(`weather.json/${tur}: "durationMin" [en az, en çok] olmalı`);
        }
      }
    }
    for (const sahne of Object.keys(this.weather.byScene || {})) {
      if (!this.sceneListTum.some((s) => s.id === sahne)) {
        warn(`weather.json/byScene: "${sahne}" diye bir sahne yok - bu ayar hiçbir zaman kullanılmayacak`);
      }
    }
    for (const t of this.weather.types || []) {
      if (t.effect && !this.effects[t.effect]) {
        err.push(`weather.json/${t.id}: bilinmeyen etki "${t.effect}" (data/effects.json)`);
      }
      if (t.lightMult !== undefined && !(t.lightMult > 0 && t.lightMult <= 1)) {
        err.push(`weather.json/${t.id}: "lightMult" 0 ile 1 arasında olmalı`);
      }
    }
    if (!this.weatherTypes.clear) err.push('weather.json: "clear" türü zorunlu - havanın açık hali de bir hava');

    for (const npc of this.npcList) {
      for (const s of npc.shop?.sells || []) needItem(s.item, `npcs/${npc.id}.shop.sells`);
      for (const b of npc.shop?.buys || []) needItem(b, `npcs/${npc.id}.shop.buys`);
    }

    err.push(...this.sahneHatalari);
    for (const tur of this.kapaliOzellikler) {
      if (!this.spawnKinds.has(tur)) warn(`data/scenes.json/kapaliOzellikler: "${tur}" diye bir spawn türü yok`);
    }
    if (!this.sceneList.some((s) => s.default)) err.push('data/scenes.json: hiçbir sahne "default": true değil');

    /* --- Sprite dosyalari gercekten var mi? -----------------------------
     * Sprite olculeri artik JSON'da degil, PNG'nin kendisinde. Bu, yolun
     * yanlis yazilmasini sessiz bir hataya cevirir: oyun acilir, sprite
     * cizilmez, kimse sebebini anlamaz. O yuzden acilista kontrol ediyoruz.
     */
    const needSprite = (rel, where) => {
      if (rel === undefined || rel === null) return;
      if (typeof rel !== 'string') {
        // Eski sema sayisal atlas indeksi kullaniyordu. Bir yerde kalmis olabilir.
        err.push(`${where}: dosya yolu bekleniyor, sayı geldi (${rel}). ` +
          `Atlas indeksi artık kullanılmıyor -> "resources/xxx.png" yaz.`);
        return;
      }
      const abs = path.join(this.rootDir, 'assets', 'sprites', rel);
      if (!fs.existsSync(abs)) err.push(`${where}: sprite dosyası yok -> assets/sprites/${rel}`);
    };
    for (const n of this.nodeList) {
      needSprite(n.sprite, `resource_nodes/${n.id}.sprite`);
      needSprite(n.spriteEmpty, `resource_nodes/${n.id}.spriteEmpty`);
      if (!n.sprite) err.push(`resource_nodes/${n.id}: "sprite" alanı zorunlu`);
    }
    for (const s of this.stationList) {
      needSprite(s.sprite, `stations/${s.id}.sprite`);
      if (!s.sprite) err.push(`stations/${s.id}: "sprite" alanı zorunlu`);
    }
    for (const m of this.mobList) {
      needSprite(m.sheet, `mobs/${m.id}.sheet`);
      if (!m.sheet) err.push(`mobs/${m.id}: "sheet" alanı zorunlu`);
    }

    /* --- Ariziye kurulabilen yapilar (BLOK E2) --------------------------
     * Yanlis yazilmis bir sprite ya da malzeme, yapiyi oyunun icinde
     * gorunmez/kurulamaz yapar - sebebini bulmak zordur. Acilista yakala. */
    // 'sign': okunacak metni olan yapi - dekordan farki E ile bir sey ACMASI
    const KINDS = ['barrier', 'gate', 'storage', 'station', 'decor', 'sign', 'farm', 'floor'];
    for (const b of this.buildableList) {
      const yer = `buildables/${b.id}`;
      if (!KINDS.includes(b.kind)) err.push(`${yer}: "kind" şu olmalı: ${KINDS.join(' | ')}`);
      needSkill(b.skill, yer);
      if (!b.sprite) err.push(`${yer}: "sprite" alanı zorunlu`);
      needSprite(b.sprite, `${yer}.sprite`);
      for (const c of b.cost || []) needItem(c.item, `${yer}.cost`);
      if (!(b.cost || []).length && b.kind !== 'floor') warn(`${yer}: malzemesi yok - bedavaya kurulur`);
      if (b.kind === 'floor') {
        if (typeof b.zemin !== 'string' || b.zemin.length !== 1) err.push(`${yer}: zeminin "zemin" alanı tek harf olmalı (toprak ".")`);
        else if (this.buildableList.some((d) => d !== b && d.zemin === b.zemin)) err.push(`${yer}: "${b.zemin}" harfi başka bir zeminin`);
        if ((b.cost || []).length) err.push(`${yer}: zemin bedava döşenir, "cost" yazılmaz`);
      }

      if (b.kind === 'gate') {
        if (!b.spriteOpen) err.push(`${yer}: kapının "spriteOpen" (açık hali) PNG'si zorunlu`);
        needSprite(b.spriteOpen, `${yer}.spriteOpen`);
        if (!b.collision) err.push(`${yer}: kapının kapalıyken çarpışma kutusu olmalı, yoksa kilit işe yaramaz`);
      }
      if (b.kind === 'storage' && !(b.slots > 0)) err.push(`${yer}: sandığın "slots" değeri pozitif olmalı`);
      if (b.kind === 'station') {
        const st = this.stations[b.station];
        if (!st) err.push(`${yer}: bilinmeyen istasyon "${b.station}" (data/stations.json)`);
        else if (!st.station) err.push(`${yer}: "${b.station}" bir üretim istasyonu değil`);
        else if (b.fee !== 0) {
          err.push(`${yer}: arazine kurduğun istasyon ÜCRETSİZ olmalı - "fee": 0 yaz (BLOK E)`);
        }
      }
    }
    if (typeof this.buildSettings.maxPerPlot !== 'number' || this.buildSettings.maxPerPlot < 1) {
      err.push('buildables.json: "maxPerPlot" en az 1 olmalı');
    }
    if (this.buildSettings.refundRatio < 0 || this.buildSettings.refundRatio > 1) {
      err.push('buildables.json: "refundRatio" 0 ile 1 arasında olmalı');
    }

    /* --- Pazar standi (BLOK E3) ------------------------------------------
     * Eksik bir yon PNG'si standi gorunmez yapar; bozuk bir sinir da pazari
     * ya kilitler ya da sonsuz yapar. Ikisi de acilista yakalanmali. */
    {
      const m = this.market;
      if (!(m.rent >= 0)) err.push('market.json: "rent" sıfır ya da pozitif olmalı');
      if (!(m.leaseMin > 0)) err.push('market.json: "leaseMin" pozitif olmalı');
      if (!(m.maxListings >= 1)) err.push('market.json: "maxListings" en az 1 olmalı');
      if (!(m.maxUnitPrice > 0)) err.push('market.json: "maxUnitPrice" pozitif olmalı');

      const sd = this.stallDef;
      if (!sd) err.push('market.json: "stall" tanımı yok');
      else {
        for (const yon of ['down', 'up', 'left', 'right']) {
          const rel = sd.sprite?.[yon];
          if (!rel) err.push(`market.json/stall.sprite: "${yon}" yönü için PNG yok`);
          else needSprite(rel, `market.json/stall.sprite.${yon}`);
        }
        if (!sd.id) err.push('market.json/stall: "id" alanı zorunlu');
      }
    }

    /* --- Kiralik bina (BLOK E4) ------------------------------------------
     * Kademe tablosu bozuksa bina ya bedavaya gider ya hic kiralanmaz. */
    {
      const bcfg = this.buildings;
      if (!(bcfg.periodMin > 0)) err.push('buildings.json: "periodMin" pozitif olmalı');
      if (!(bcfg.derelictMin > 0)) err.push('buildings.json: "derelictMin" pozitif olmalı');
      if (!(bcfg.latePenalty >= 0)) err.push('buildings.json: "latePenalty" sıfır ya da pozitif olmalı');
      if (!(bcfg.maxPerCharacter >= 1)) err.push('buildings.json: "maxPerCharacter" en az 1 olmalı');
      const kademeler = Object.entries(bcfg.tiers);
      if (!kademeler.length) err.push('buildings.json: hiç kira kademesi yok');
      for (const [id, t] of kademeler) {
        if (!(t.rent >= 0)) err.push(`buildings.json/tiers.${id}: "rent" sıfır ya da pozitif olmalı`);
        if (!t.name) err.push(`buildings.json/tiers.${id}: "name" alanı zorunlu`);
      }
      /* BLOK E: "Merkeze yakin = YUKSEK kira, cevre = UCUZ." Iki kademe ayni
       * fiyattaysa kural yazilmis ama uygulanmamis demektir. */
      if (kademeler.length >= 2 && new Set(kademeler.map(([, t]) => t.rent)).size === 1) {
        warn('buildings.json: bütün kademeler aynı fiyatta - "merkez pahalı, çevre ucuz" kuralı işlemiyor');
      }
      if (!this.rentSign) err.push('buildings.json: "sign" tanımı yok');
      else {
        if (!this.rentSign.id) err.push('buildings.json/sign: "id" alanı zorunlu');
        needSprite(this.rentSign.sprite, 'buildings.json/sign.sprite');
      }
    }

    if (err.length) {
      throw new Error(`İÇERİK DOĞRULAMA HATASI (${err.length}):\n  - ${err.join('\n  - ')}`);
    }
  }

  /* --- Sorgu yardimcilari ------------------------------------------------ */

  item(id) { return this.items[id] || null; }
  buildable(id) { return this.buildables[id] || null; }
  effect(id) { return this.effects[id] || null; }

  /** Kalite kademesinin stat/fiyat carpanlari (yoksa 1). */
  qualityTier(id) { return this.qualityTiers.find((t) => t.id === id) || null; }
  recipe(id) { return this.recipes[id] || null; }
  node(id) { return this.nodes[id] || null; }
  mob(id) { return this.mobs[id] || null; }
  crop(id) { return this.crops[id] || null; }
  passivesOf(skillId) { return this.passivesBySkill[skillId] || []; }
  cropBySeed(seedId) { return this.cropsBySeed[seedId] || null; }
  weatherType(id) { return this.weatherTypes[id] || null; }

  /**
   * Bir sahnenin hava sanslari (BLOK H).
   * Varsayilan + o sahneye ozel ayar birlestirilir; sahne SADECE degistirmek
   * istedigi turu yazar, digerleri varsayilandan gelir. Boylece bataklik
   * "sis daha sik" demek icin yagmuru ve firtinayi tekrar yazmak zorunda kalmaz.
   */
  weatherChancesFor(sceneId) {
    const out = {};
    for (const [tur, ayar] of Object.entries(this.weather.default || {})) out[tur] = { ...ayar };
    for (const [tur, ayar] of Object.entries(this.weather.byScene?.[sceneId] || {})) {
      out[tur] = { ...(out[tur] || {}), ...ayar };
    }
    return out;
  }

  /** Bir itemin stack limiti (tanimsizsa 1). */
  stackLimit(id) { return this.items[id]?.stack ?? 1; }

  /**
   * Bu item PARA MI?
   *
   * Akce ESO'daki gibi bir SAYACTIR, cantada duran bir esya degil: stack'i
   * yoktur, yer kaplamaz, agirligi yoktur. Yerde dusmus halde gorunebilir
   * (mob loot'u) ama alindiginda cantaya degil CUZDANA gider.
   * Isaret: data/items.json -> category: "currency"
   */
  isCurrency(id) { return this.items[id]?.category === 'currency'; }

  /** Alet tipi (axe/pickaxe/...) -> itemin gucu; alet degilse null. */
  toolOf(itemId) { return this.items[itemId]?.tool ?? null; }

  defaultScene() { return this.sceneList.find((s) => s.default) || this.sceneList[0]; }

  summary() {
    return {
      items: this.itemList.length,
      recipes: this.recipeList.length,
      skills: this.skillList.length,
      nodes: this.nodeList.length,
      mobs: this.mobList.length,
      stations: this.stationList.length,
      npcs: this.npcList.length,
      effects: this.effectList.length,
      quality: this.qualityTiers.length,
      buildables: this.buildableList.length,
      stalls: this.stallDef ? 1 : 0,
      rentTiers: Object.keys(this.buildings.tiers).length,
      scenes: this.sceneList.length,
    };
  }
}
