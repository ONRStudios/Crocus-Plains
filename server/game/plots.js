/**
 * server/game/plots.js
 * ---------------------------------------------------------------------------
 * ARAZI SISTEMI - BLOK E1
 *
 * BLOK E: "ARAZI SISTEMI (oyunun kalbi): her oyuncuya en fazla 1 arazi.
 *          Sart: en az bir skill line'da belirli seviye + belirli oynama suresi.
 *          Bedel: sehir merkezinden tek seferlik, dusuk ucret.
 *          TUM ARAZILER ESIT BUYUKLUKTE olmali - bu dogrulanmali."
 *
 * PARSELIN YERI KODDA DEGIL HARITADADIR
 * ---------------------------------------
 * Her parsel, Tiled haritasindaki "plots" obje katmanindaki bir DIKDORTGENDIR.
 * Sunucu onlari okur; kodda tek bir koordinat yazmaz. Gercek harita cizilirken
 * parselleri Tiled'da suruklemek, buyutmek ya da bastan dizmek yeter.
 *
 * SAHIPLIK KOORDINATA DEGIL ANAHTARA BAGLI
 * -----------------------------------------
 * Veritabani (scene_id, plot_key) -> owner_id tutar. plot_key = Tiled objesinin
 * ADI. Parseli tasidiginda sahibi degismez; sadece onbellek (tile_x/y/w/h)
 * tazelenir. Obje adini DEGISTIRIRSEN sahiplik kopar - o yuzden adlar
 * uretici tarafindan sabit veriliyor (bkz. tools/gen-plots.js).
 *
 * YETKILI SUNUCU: istemci "su parseli istiyorum" der. Sarti, ucreti, parselin
 * bos olup olmadigini ve tapu memuruna yakinligi SUNUCU dogrular.
 * ---------------------------------------------------------------------------
 */
import { TILE_SIZE, INTERACT_RANGE } from '../../shared/constants.js';
import { S2C, ERR, ERR_TEXT } from '../../shared/protocol.js';
import { zeminGecerli } from '../../shared/parselZemin.js';
import { Npc } from './entities.js';
import {
  syncPlotDefs, plotsOfScene, plotOwnedBy, plotByKey, claimPlot, logTransaction, payPlotUpkeep,
} from '../db/repositories.js';

function fail(player, code, extra = {}) {
  player.session.send(S2C.ERROR, { code, message: ERR_TEXT[code] || code, ...extra });
  return false;
}

/** Tiled obje katmaninin adi. Yeni bolge acarken ayni adi kullan. */
export const PLOT_LAYER = 'plots';

/* ==========================================================================
 * 1) HARITADAN OKUMA
 * ========================================================================== */

/**
 * Bir haritanin "plots" katmanindaki dikdortgenleri normalize eder.
 * Nokta obje ya da olcusuz dikdortgen ATLANIR (parsel bir ALANDIR).
 */
export function readMapPlots(map) {
  const objeler = map.objectLayers?.[PLOT_LAYER] || [];
  const out = [];
  for (const o of objeler) {
    if (!o.width || !o.height) continue;
    const key = (o.name || '').trim();
    if (!key) continue;
    out.push({
      key,
      objectId: o.id,
      /* 'land'     : tapu masasindan satin alinan arazi (BLOK E1)
       * 'building' : kiralik binanin ic mekani (BLOK E4) - satilik degil,
       *              sahipligi binanin kiraciligindan gelir */
      type: o.props.kind === 'building' ? 'building' : 'land',
      px: o.x, py: o.y, pw: o.width, ph: o.height,
      tileX: Math.round(o.x / TILE_SIZE),
      tileY: Math.round(o.y / TILE_SIZE),
      w: Math.round(o.width / TILE_SIZE),
      h: Math.round(o.height / TILE_SIZE),
    });
  }
  return out;
}

/* ==========================================================================
 * 2) ACILIS DOGRULAMASI
 *
 * BLOK E'nin "TUM ARAZILER ESIT BUYUKLUKTE olmali - BU DOGRULANMALI" maddesi
 * burada karsilaniyor. Elle harita duzenlerken bir parseli yanlislikla
 * buyutmek cok kolay; oyun icinde fark edilmez, adaletsizlik olarak birikir.
 * ========================================================================== */
export function validatePlots(world) {
  const err = [];
  const warn = [];
  let toplam = 0;

  const olcu = world.content.plots?.layout || {};

  for (const scene of world.scenes.values()) {
    const hepsi = readMapPlots(scene.map);
    if (!hepsi.length) continue;
    /* ESITLIK KURALI SADECE ARAZILER ICIN. Kiralik binalarin ic mekani da
     * parsel olarak tutuluyor ama onlar bina bina farkli buyuklukte - bir
     * lokanta ile bir atolye ayni olcuda olmak zorunda degil. */
    const list = hepsi.filter((p) => p.type === 'land');

    const yer = (k) => `${scene.id}/${k}`;

    // a) Anahtarlar benzersiz mi? (sahiplik buna bagli - cakisma felakettir)
    const gorulen = new Set();
    for (const p of hepsi) {
      if (gorulen.has(p.key)) err.push(`${yer(p.key)}: aynı adlı iki parsel var - parsel adları BENZERSİZ olmalı`);
      gorulen.add(p.key);
    }

    // b) Araziler esit olcude mi?
    const beklenen = olcu.sahneler?.[scene.id] || olcu.expectedTiles || null;
    if (!list.length) { toplam += hepsi.length; continue; }
    const ilk = list[0];
    const farkli = list.filter((p) => p.w !== ilk.w || p.h !== ilk.h);
    if (farkli.length) {
      err.push(
        `${scene.id}: parseller eşit ölçüde değil - ${list.length} parselin ${farkli.length} tanesi ` +
        `${ilk.w}x${ilk.h} dışında (örnek: ${farkli[0].key} = ${farkli[0].w}x${farkli[0].h})`,
      );
    } else if (beklenen && (ilk.w !== beklenen.w || ilk.h !== beklenen.h)) {
      warn.push(`${scene.id}: parsel ölçüsü ${ilk.w}x${ilk.h}, data/plots.json ise ${beklenen.w}x${beklenen.h} bekliyor`);
    }

    // c) Harita disina tasan var mi?
    for (const p of hepsi) {
      if (p.tileX < 0 || p.tileY < 0 || p.tileX + p.w > scene.map.width || p.tileY + p.h > scene.map.height) {
        err.push(`${yer(p.key)}: parsel harita dışına taşıyor`);
      }
    }

    // d) Ust uste binen var mi? (izgara duzeninde olmayabilir - kaba tarama yeter)
    for (let i = 0; i < hepsi.length; i++) {
      for (let j = i + 1; j < hepsi.length; j++) {
        const a = hepsi[i], b = hepsi[j];
        if (a.px < b.px + b.pw && b.px < a.px + a.pw && a.py < b.py + b.ph && b.py < a.py + a.ph) {
          err.push(`${yer(a.key)} ile ${yer(b.key)} üst üste biniyor`);
        }
      }
    }

    toplam += hepsi.length;
  }

  for (const w of warn) console.warn(`[arazi] ${w}`);
  if (err.length) {
    throw new Error(`ARAZİ DOĞRULAMA HATASI (${err.length}):\n  - ${err.join('\n  - ')}`);
  }
  if (toplam) console.log(`[arazi] ${toplam} parsel dogrulandi (hepsi esit olcude)`);
  return toplam;
}

/* ==========================================================================
 * 3) YUKLEME - harita + veritabani birlestirme
 * ========================================================================== */

/**
 * Her sahnenin parsellerini haritadan okur, veritabaniyla esitler ve
 * sahiplik bilgisiyle birlikte scene.plots icine koyar.
 * SIRALAMA: world.load() bittikten SONRA cagrilir.
 */
export function loadPlots(world) {
  for (const scene of world.scenes.values()) {
    const harita = readMapPlots(scene.map);
    scene.plots = [];
    scene.plotSize = null;
    if (!harita.length) continue;

    const sonuc = syncPlotDefs(scene.id, harita);
    if (sonuc.sahipsizKalan.length) {
      console.warn(
        `[arazi] ${scene.id}: haritada olmayan ama SAHIBI OLAN ${sonuc.sahipsizKalan.length} parsel var ` +
        `(${sonuc.sahipsizKalan.slice(0, 5).join(', ')}). Tiled'da objeyi geri koyunca yerine oturur.`,
      );
    }

    const satirlar = new Map(plotsOfScene(scene.id).map((r) => [r.plot_key, r]));
    for (const p of harita) {
      const r = satirlar.get(p.key);
      scene.plots.push({
        ...p,
        id: r?.id ?? null,
        ownerId: r?.owner_id ?? null,
        ownerName: r?.owner_name ?? null,
        claimedAt: r?.claimed_at ?? null,
        /* Aidat ve yikinti (tek pencere modeli - bkz. data/plots.json).
         * derelictSince null ise arazi saglam. */
        rentPaidUntil: r?.rent_paid_until ?? null,
        derelictSince: r?.derelict_since ?? null,
        ruinsForeign: !!r?.ruins_foreign,
        zemin: zeminGecerli(r?.zemin, p.w, p.h),
      });
    }
    /* GECMISE DONUK KORUMA
     * Aidat sistemi sonradan geldi: daha once alinmis arazilerin
     * rent_paid_until degeri NULL. Dokunmazsak hepsi ilk dakikada gecikmis
     * sayilir ve yikintiya duser - oyuncu, aldigi sirada var olmayan bir
     * kurala gore cezalandirilmis olur. Onlara bir donem taniyoruz. */
    const u = world.content.upkeep;
    if (u) {
      const donem = Date.now() + u.periodMin * 60000;
      let taninan = 0;
      for (const p of scene.plots) {
        if (!p.ownerId || p.type !== 'land' || p.rentPaidUntil) continue;
        p.rentPaidUntil = donem;
        payPlotUpkeep(p.id, donem);
        taninan++;
      }
      if (taninan) console.log(`[arazi] ${scene.id}: aidat sistemi oncesinden ${taninan} arazi var, hepsine bir donem tanindi`);
    }

    const araziler = scene.plots.filter((p) => p.type === 'land');
    scene.plotSize = araziler.length ? { w: araziler[0].w, h: araziler[0].h } : null;

    const dolu = scene.plots.filter((p) => p.ownerId).length;
    console.log(
      `[arazi] ${scene.id}: ${scene.plots.length} parsel` +
      (scene.plotSize ? ` (${scene.plotSize.w}x${scene.plotSize.h} tile)` : ' (bina içi)') + ', ' +
      `${dolu} sahipli, ${scene.plots.length - dolu} boş` +
      (sonuc.eklenen ? ` | ${sonuc.eklenen} yeni kayıt` : '') +
      (sonuc.tasinan ? ` | ${sonuc.tasinan} parsel taşınmış` : ''),
    );
  }
}

/** Butun sahnelerdeki parseller (tapu masasi bolgeleri listeler). */
export function plotRegions(world) {
  const out = [];
  for (const scene of world.scenes.values()) {
    if (scene.plots?.length) out.push({ scene, plots: scene.plots });
  }
  return out;
}

/** Bir dunya noktasi hangi parselin icinde? (yoksa null) */
export function plotAt(scene, x, y) {
  for (const p of scene.plots || []) {
    if (x >= p.px && x < p.px + p.pw && y >= p.py && y < p.py + p.ph) return p;
  }
  return null;
}

/* ==========================================================================
 * 4) ISTEMCIYE GIDEN LISTE
 *
 * Parseller entity DEGILDIR - haritanin bir parcasidir. Snapshot'a girmezler;
 * sahne degistiginde bir kere gonderilir, sahiplik degisince tazelenir.
 * ========================================================================== */
export function netPlot(p) {
  return {
    k: p.key, x: p.px, y: p.py, w: p.pw, h: p.ph,
    o: p.ownerName || null, oid: p.ownerId || null,
    // Yikik mi? Istemci parsel sinirini farkli cizsin (aidat odenmemis)
    d: p.derelictSince ? 1 : 0,
    // Dosenen zemin; yoksa sahipli arazinin ici topraktir (sahipsizinki haritanin cimi)
    ...(p.ownerId && p.zemin ? { z: p.zemin } : {}),
  };
}

/**
 * Sahne bilgisine eklenen arazi parcasi.
 *
 * NEDEN AYRI BIR MESAJ DEGIL: istemci ag dinleyicilerini WELCOME geldikten
 * SONRA baglar (harita indirilirken). Arada gelen "bir kere gonderilen" bir
 * mesaj sessizce duserdi - ilk giriste sinirlar hic gorunmezdi. Sahne
 * bilgisinin icinde gidince hem WELCOME hem SCENE_CHANGE yolunda garanti olur.
 */
export function plotsInfo(scene) {
  if (!scene.plots?.length) return { plots: [], plotSize: null };
  return { plots: scene.plots.map(netPlot), plotSize: scene.plotSize };
}

/** Bir parselin sahibi ya da zemini degisti - sahnedeki herkes gorsun. */
export function broadcastPlot(scene, plot) {
  scene.broadcast(S2C.PLOTS, { sceneId: scene.id, size: scene.plotSize, patch: [netPlot(plot)] });
}

/* ==========================================================================
 * 5) SARTLAR
 *
 * BLOK A: "Class yok, LEVEL YOK (tek bir global level)." O yuzden burada
 * "karakter seviyesi" diye bir sey aranmaz: EN YUKSEK UGRAS seviyesi bakilir.
 * Oduncu de, asci da, savasci da ayni kapidan gecer.
 * ========================================================================== */
export function eligibility(content, player, ownedPlot) {
  const cfg = content.plots || {};
  const req = cfg.requires || {};
  const enIyi = player.skills.topLines(1)[0] || { id: null, level: 1 };
  const oynamaDk = Math.floor((player.playtimeMs + (Date.now() - player.joinedAt)) / 60000);
  const fiyat = cfg.price ?? 0;
  const sinir = cfg.maxPerCharacter ?? 1;

  const eksikler = [];
  if (ownedPlot && sinir <= 1) eksikler.push('limit');
  if (enIyi.level < (req.anySkillLevel ?? 1)) eksikler.push('level');
  if (oynamaDk < (req.playtimeMin ?? 0)) eksikler.push('playtime');
  if (player.coins < fiyat) eksikler.push('coins');

  return {
    ok: eksikler.length === 0,
    missing: eksikler,
    price: fiyat,
    coins: player.coins,
    requires: { anySkillLevel: req.anySkillLevel ?? 1, playtimeMin: req.playtimeMin ?? 0 },
    progress: {
      bestSkill: enIyi.id,
      bestSkillName: enIyi.id ? content.skills[enIyi.id]?.name ?? enIyi.id : null,
      bestLevel: enIyi.level,
      playtimeMin: oynamaDk,
    },
  };
}

/* ==========================================================================
 * 6) TAPU MASASI
 * ========================================================================== */

/** Tapu memuru gercekten yanimizda mi? (ANTI-CHEAT: uzaktan tapu alinmaz) */
export function clerkNear(content, scene, player) {
  const memurId = content.plots?.office?.npc;
  if (!memurId) return null;
  for (const e of scene.entitiesNear(player.x, player.y, INTERACT_RANGE + 8)) {
    if (e instanceof Npc && e.def.id === memurId) return e;
  }
  return null;
}

/**
 * Sahibi olunan parselin aidat durumu (tapu masasi paneli icin).
 * Bellekteki parseli bulur - veritabani satiri sadece kimlik tasiyor,
 * yikinti sayaci sahnede duruyor.
 */
function upkeepInfo(world, row) {
  const u = world.content.upkeep;
  if (!u) return {};
  const scene = world.scenes.get(row.scene_id);
  const plot = scene?.plots?.find((p) => p.key === row.plot_key);
  if (!plot) return {};

  const now = Date.now();
  const yikik = !!plot.derelictSince;
  return {
    upkeep: {
      perPeriod: u.perPeriod,
      cost: u.perPeriod + (yikik ? (u.latePenalty || 0) : 0),
      penalty: yikik ? (u.latePenalty || 0) : 0,
      status: yikik ? 'derelict' : ((plot.rentPaidUntil ?? 0) < now ? 'due' : 'ok'),
      /* Kalan sure: saglamsa aidat gunune, yikiksa ARAZIYI KAYBETMEYE kalan.
       * Ikincisi asil onemli olan - oyuncu ne kadar zamani oldugunu gormeli. */
      dueIn: Math.max(0, (plot.rentPaidUntil ?? now) - now),
      loseIn: yikik ? Math.max(0, plot.derelictSince + u.derelictMin * 60000 - now) : null,
    },
  };
}

function officePayload(world, player, npc = null) {
  const content = world.content;
  const uygunluk = eligibility(content, player, plotOwnedBy(player.characterId));
  const benim = plotOwnedBy(player.characterId);
  const limit = content.plots?.office?.listLimit ?? 24;

  const bolgeler = [];
  for (const { scene, plots } of plotRegions(world)) {
    // Tapu masasi SADECE arazi satar. Kiralik binalarin ic mekani da parsel
    // olarak tutuluyor ama onlar kiralanir, satilmaz (BLOK E4).
    const satilik = plots.filter((p) => p.type === 'land');
    if (!satilik.length) continue;
    const bos = satilik.filter((p) => !p.ownerId);
    bolgeler.push({
      sceneId: scene.id,
      name: scene.def.name,
      total: satilik.length,
      free: bos.length,
      plots: bos.slice(0, limit).map((p) => ({ key: p.key, tileX: p.tileX, tileY: p.tileY })),
    });
  }

  return {
    npcId: npc?.id ?? null,
    name: npc?.def?.name ?? 'Tapu Masası',
    ...uygunluk,
    mine: benim
      ? {
        sceneId: benim.scene_id,
        sceneName: world.content.scenes[benim.scene_id]?.name ?? benim.scene_id,
        key: benim.plot_key,
        tileX: benim.tile_x, tileY: benim.tile_y,
        w: benim.width, h: benim.height,
        /* AIDAT DURUMU - tapu masasinin en ustunde gorunur.
         * Arazisi yikintiya dusen oyuncu memura gelince ilk bunu gorur ve
         * odeyip kurtarir; "geri alma" ayri bir ekran degil, ayni satir. */
        ...upkeepInfo(world, benim),
      }
      : null,
    regions: bolgeler,
  };
}

/** Diyalogdaki "Arazi almak istiyorum" secenegi buraya duser. */
export function openLandOffice(world, scene, player, npc) {
  player.dialog = null;
  // Hicbir yuklu sahnede satilik arazi yoksa (arazi bolgesi kapali) panel acilmaz
  const arazi = plotRegions(world).some(({ plots }) => plots.some((p) => p.type === 'land'));
  if (!arazi) {
    player.session.send(S2C.TOAST, { text: 'Arazi bölgesi şimdilik kapalı.' });
    return true;
  }
  player.session.send(S2C.LAND_OFFICE, officePayload(world, player, npc));
  return true;
}

/* ==========================================================================
 * 7) SATIN ALMA
 * ========================================================================== */
export function requestClaim(world, scene, player, { sceneId, plotKey }) {
  const content = world.content;

  // 1) ANTI-CHEAT: tapu memurunun yaninda miyiz? (arazi SEHIR MERKEZINDEN alinir)
  const memur = clerkNear(content, scene, player);
  if (!memur) return fail(player, ERR.TOO_FAR);

  // 2) Hedef parsel gercek mi?
  const hedefSahne = world.scenes.get(String(sceneId || ''));
  const key = String(plotKey || '');
  const parsel = hedefSahne?.plots?.find((p) => p.key === key);
  if (!parsel || !parsel.id) return fail(player, ERR.NOT_FOUND);
  // Kiralik binanin ic mekani satin ALINAMAZ - kiralanir (BLOK E4)
  if (parsel.type !== 'land') return fail(player, ERR.INVALID);
  if (parsel.ownerId) return fail(player, ERR.PLOT_TAKEN);

  // 3) Sartlar - FIYAT VE SART ISTEMCIDEN GELMEZ
  const benim = plotOwnedBy(player.characterId);
  const uygunluk = eligibility(content, player, benim);
  if (!uygunluk.ok) {
    /* Sirasi onemli: once YAPISAL engel soylenir. Sadece "akcen yetmiyor"
     * demek yaniltici olurdu - parayi denklestiren oyuncu yine giremezdi. */
    if (uygunluk.missing.includes('limit')) return fail(player, ERR.PLOT_LIMIT);
    if (uygunluk.missing.some((m) => m === 'level' || m === 'playtime')) {
      return fail(player, ERR.NOT_ELIGIBLE, { missing: uygunluk.missing });
    }
    return fail(player, ERR.NO_COINS);
  }

  /* 4) YARIS KOSULU: iki oyuncu ayni parseli ayni anda isteyebilir. Kontrolu
   *    okuyup sonra yazmak yetmez - kayit sadece parsel HALA BOSSA guncellenir.
   *    Veritabani hayir derse akce alinmaz. */
  /* Ilk aidat donemi arazi alinirken baslar. Vermezsek arazi daha alinir
   * alinmaz "gecikmis" sayilir ve ilk dakikada yikintiya duserdi. */
  const donem = content.upkeep ? Date.now() + content.upkeep.periodMin * 60000 : null;
  if (!claimPlot(parsel.id, player.characterId, donem)) {
    const taze = plotByKey(hedefSahne.id, key);
    parsel.ownerId = taze?.owner_id ?? parsel.ownerId;
    return fail(player, ERR.PLOT_TAKEN);
  }

  // 5) Bedel - BLOK D'nin para CIKISI. Tek seferlik, kira degil.
  const fiyat = uygunluk.price;
  player.coins -= fiyat;
  logTransaction({
    kind: 'plot_buy', characterId: player.characterId, coins: -fiyat,
    detail: { scene: hedefSahne.id, plot: key },
  });

  parsel.ownerId = player.characterId;
  parsel.ownerName = player.name;
  parsel.claimedAt = Date.now();
  /* AIDAT TARIHI BELLEGE DE YAZILMALI.
   *
   * claimPlot veritabanini dogru guncelliyordu ama buradaki kopya null
   * kaliyordu; tickUpkeep bellege bakiyor. Sonuc: satin alinan arazi bir
   * dakika icinde "aidat odenmedi" diye YIKINTIYA dusuyor, kilitleri
   * dusuyor ve her yapisi yikik sprite'a geciyordu - hem de veritabaninda
   * aidat yedi gun ileriye odenmis gorunurken.
   *
   * derelictSince de temizlenir: havuza dusmus bir arazi yeniden alininca
   * eski yikinti damgasiyla gelmemeli (claimPlot da SQL tarafinda siliyor). */
  parsel.rentPaidUntil = donem;
  parsel.derelictSince = null;
  parsel.zemin = null;

  // Sahne icindekiler sinirlarin kimin oldugunu hemen gorsun
  broadcastPlot(hedefSahne, parsel);

  player.session.send(S2C.TOAST, {
    text: `${hedefSahne.def.name} - ${key} senin oldu. ${fiyat} akçe.`, kind: 'levelup',
  });
  // Masayi tazele: artik "arazin var" gorunsun
  player.session.send(S2C.LAND_OFFICE, officePayload(world, player, memur));

  console.log(`[arazi] ${player.name} -> ${hedefSahne.id}/${key} (${fiyat} akce)`);
  return true;
}
