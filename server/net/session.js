/**
 * server/net/session.js
 * ---------------------------------------------------------------------------
 * BIR BAGLANTININ OMRU.
 *
 * Guvenlik duruşu: istemciden gelen her mesaj DUSMANDIR.
 *  - boyut siniri
 *  - saniyelik mesaj butcesi (rate limit)
 *  - tip beyaz listesi
 *  - her alan tipine gore kirpilir
 * Istemci konum/hasar/miktar GONDEREMEZ; sadece niyet gonderir.
 * ---------------------------------------------------------------------------
 */
import {
  MAX_MSG_BYTES, CLIENT_INPUT_BUDGET_PER_SEC, CLIENT_ACTION_BUDGET_PER_SEC, MAX_CHAT_LEN, PROTOCOL_VERSION,
} from '../../shared/constants.js';
import { C2S, S2C, ERR, ERR_TEXT, safeParse, msg } from '../../shared/protocol.js';
import { parseChat, PROXIMITY_RADIUS, WORLD_COOLDOWN_SEC } from '../../shared/chat.js';
import { dist } from '../../shared/movement.js';
import { authenticate } from '../auth/auth.js';
import { sanitizeAppearance } from '../../shared/paperdoll.js';
import { Player, Mob } from '../game/entities.js';
import { Inventory } from '../game/inventory.js';
import { Skills } from '../game/skills.js';
import * as actions from '../game/actions.js';
import * as corpse from '../game/corpse.js';
import * as portals from '../game/portals.js';
import * as shop from '../game/shop.js';
import * as travel from '../game/travel.js';
import * as plots from '../game/plots.js';
import { girisYeri } from '../game/girisYeri.js';
import { varis } from '../game/varis.js';
import * as upkeep from '../game/upkeep.js';
import * as build from '../game/build.js';
import { requestFloor } from '../game/parselZemin.js';
import * as market from '../game/market.js';
import * as rentals from '../game/rentals.js';
import { enterScene as fogEnter, fogInfo } from '../game/explore.js';
import {
  findOrCreatePlayer, getCharacterByPlayer, adAlinmisMi, createCharacter,
  loadSkills, loadInventory, loadEquipment, saveInventory, logTransaction,
  getWorldState,
} from '../db/repositories.js';
import { GECIS_NOTU, gecisMesajlari } from '../db/gecis.js';

let _nextSessionId = 1;

export class Session {
  /**
   * GIDEN TRAFIK - butun oturumlar icin ortak.
   * /status ucundan okunur; sifirlanmaz, oran hesabi orada yapilir.
   */
  static out = { bytes: 0, msgs: 0, byType: {} };

  constructor(ws, ctx) {
    this.id = _nextSessionId++;
    this.ws = ws;
    this.ctx = ctx;                 // { world, content, config }
    this.player = null;
    this.sceneId = null;
    this.authed = false;
    this.closed = false;
    this.ip = ctx.ip || '?';

    /* Iki ayri kota: hareket ile eylem birbirinin butcesini yemesin
     * (bkz. shared/constants.js). */
    this.inputBudget = CLIENT_INPUT_BUDGET_PER_SEC;
    this.actionBudget = CLIENT_ACTION_BUDGET_PER_SEC;
    this.budgetResetAt = Date.now() + 1000;

    ws.on('message', (data, isBinary) => this._onMessage(data, isBinary));
    ws.on('close', () => this._onClose());
    ws.on('error', () => this._onClose());
  }

  /* --- Gonderim ---------------------------------------------------------- */

  sendRaw(str) {
    if (this.closed || this.ws.readyState !== 1) return;
    /* BANT GENISLIGI SAYACI. Bir MMO'da "oyuncu basina saniyede kac bayt"
     * tick suresi kadar onemli bir sayidir: tick 0.5 ms olsa da her
     * oyuncuya saniyede 50 KB yolluyorsan yuz oyuncuyu tasiyamazsin.
     * Tur bazinda ayirmak nerede israf oldugunu gosterir. */
    Session.out.bytes += str.length;
    Session.out.msgs++;
    this.ws.send(str);
  }

  send(type, payload = {}) {
    const str = msg(type, payload);
    Session.out.byType[type] = (Session.out.byType[type] || 0) + str.length;
    this.sendRaw(str);
  }

  error(code, message) { this.send(S2C.ERROR, { code, message }); }

  close(reason = '') {
    if (this.closed) return;
    try { this.ws.close(1000, reason); } catch { /* yoksay */ }
    this._onClose();
  }

  /* --- Alim -------------------------------------------------------------- */

  _onMessage(data, isBinary) {
    if (this.closed) return;

    if (isBinary || data.length > MAX_MSG_BYTES) {
      this.error(ERR.BAD_PROTOCOL, 'Geçersiz paket.');
      return this.close('bad packet');
    }

    /**
     * Once COZ, sonra butceden dus.
     *
     * Butce mesaj TURUNE gore isliyor (hareket ayri, eylem ayri), o yuzden
     * turu bilmeden dusemeyiz. Cozmek guvenli: boyut siniri yukarida zaten
     * uygulandi, yani en fazla MAX_MSG_BYTES'lik bir metin ayristiriliyor.
     */
    const m = safeParse(data.toString());
    if (!m || typeof m.t !== 'string') return this.error(ERR.BAD_PROTOCOL, 'Bozuk mesaj.');

    // Saniyelik butce - iki ayri kota (bkz. shared/constants.js)
    const now = Date.now();
    if (now >= this.budgetResetAt) {
      this.inputBudget = CLIENT_INPUT_BUDGET_PER_SEC;
      this.actionBudget = CLIENT_ACTION_BUDGET_PER_SEC;
      this.budgetResetAt = now + 1000;
    }
    if (m.t === C2S.INPUT) {
      /* Hareket seli SESSIZCE dusurulur: hata yollamak seli iki katina
       * cikarirdi (her fazla pakete bir cevap). Sunucu zaten tick basina
       * MAX_INPUTS_PER_TICK isliyor. */
      if (--this.inputBudget < 0) return;
    } else if (--this.actionBudget < 0) {
      this.error(ERR.RATE_LIMIT, 'Çok fazla istek.');
      return;
    }

    // HELLO ve PING giris oncesi serbest; digerleri icin once kimlik gerekir.
    if (!this.authed && m.t !== C2S.HELLO && m.t !== C2S.PING) {
      return this.error(ERR.AUTH_FAILED, 'Önce giriş yap.');
    }

    try {
      const r = this._dispatch(m);
      // _hello asenkron; reddedilirse baglantiyi dusurmeden bildir
      if (r && typeof r.catch === 'function') {
        r.catch((e) => {
          console.error(`[session ${this.id}] async hata (${m.t}):`, e);
          this.error(ERR.INVALID, 'İstek işlenemedi.');
        });
      }
    } catch (e) {
      console.error(`[session ${this.id}] hata (${m.t}):`, e);
      this.error(ERR.INVALID, 'İstek işlenemedi.');
    }
  }

  _dispatch(m) {
    const p = this.player;
    const scene = p ? this.ctx.world.scene(this.sceneId) : null;

    switch (m.t) {
      case C2S.HELLO:     return this._hello(m);
      case C2S.PING:      return this.send(S2C.PONG, { ts: Number(m.ts) || 0, serverTime: Date.now() });

      case C2S.INPUT: {
        // ANTI-CHEAT: sadece tus durumlari ve sira numarasi alinir.
        p.inputQueue.push({
          seq: m.seq | 0,
          dt: Number(m.dt) || 0,
          up: !!m.u, down: !!m.d, left: !!m.l, right: !!m.r,
          run: !!m.run,
        });
        return;
      }

      case C2S.INTERACT:  return actions.handleInteract(scene, p, { targetId: m.targetId });
      case C2S.ATTACK:    return actions.handleAttack(scene, p, { targetId: m.targetId });
      case C2S.CANCEL:    return scene.cancelAction(p, 'user');
      case C2S.CRAFT:     return actions.handleCraft(scene, p, { recipeId: m.recipeId });
      case C2S.USE_ITEM:  return actions.handleUseItem(scene, p, { slot: m.slot });
      case C2S.MOVE_ITEM: return actions.handleMoveItem(scene, p, { from: m.from, to: m.to });
      case C2S.DROP_ITEM: return actions.handleDropItem(scene, p, { slot: m.slot, qty: m.qty });
      case C2S.EQUIP:     return actions.handleEquip(scene, p, { slot: m.slot });
      case C2S.UNEQUIP:   return actions.handleUnequip(scene, p, { equipSlot: String(m.equipSlot || '') });
      case C2S.DIALOG:    return actions.handleDialog(scene, p, { npcId: m.npcId, option: m.option });

      // ANTI-CHEAT: istemci sadece HANGI KAPI oldugunu soyler. Hedef sahneyi,
      // varis noktasini ve mesafeyi sunucu belirler.
      case C2S.USE_PORTAL: return portals.requestUsePortal(scene, p, m.id | 0);
      case C2S.BUY:        return shop.buyFromNpc(scene, p, m);
      case C2S.SELL:       return shop.sellToNpc(scene, p, m);
      case C2S.TRAVEL:     return travel.requestTravel(this.ctx.world, scene, p, m);

      // ARAZI (BLOK E1): istemci sadece HANGI PARSELI istedigini soyler.
      // Fiyat, sart, parselin bos olusu ve tapu memuruna yakinlik sunucuda.
      case C2S.PLOT_CLAIM: return plots.requestClaim(this.ctx.world, scene, p, {
        sceneId: String(m.sceneId || ''), plotKey: String(m.plotKey || ''),
      });

      /* ARAZI AIDATI: arazi sehir merkezinden alinir, aidati da orada odenir.
       * Yakinlik kontrolu tapu memuruna gore - uzaktan odeme yok. */
      case C2S.PLOT_UPKEEP: return upkeep.requestUpkeepPayment(
        this.ctx.world, scene, p, plots.clerkNear(this.ctx.world.content, scene, p),
      );
      /* Yikik yapiyi onarmak: kendi arazinde, kendi yikintin olacak. */
      case C2S.PLOT_REPAIR: return upkeep.requestRepair(this.ctx.world, scene, p, {
        targetId: m.targetId | 0,
      });

      /* ARAZI ICI SANDBOX (BLOK E2). Istemci "su yapiyi su tile'a kurmak
       * istiyorum" der; parselin sahibi, malzeme, seviye ve yerin bosluğu
       * sunucuda dogrulanir. */
      case C2S.BUILD_OPEN:   return build.openBuildMenu(this.ctx.world, scene, p);
      case C2S.PLOT_BUILD:   return build.requestBuild(this.ctx.world, scene, p, {
        objectId: String(m.objectId || ''), tx: m.tx | 0, ty: m.ty | 0,
      });
      case C2S.PLOT_FLOOR:   return requestFloor(this.ctx.world, scene, p, { objectId: m.objectId, cells: m.cells });
      case C2S.SIGN_SET:     return build.requestSignSet(scene, p, { targetId: m.targetId | 0, text: m.text });
      case C2S.PLOT_REMOVE:  return build.requestRemove(this.ctx.world, scene, p, { targetId: m.targetId | 0 });
      /* Ayni mesaj iki hedefe gider: arazi sandigi ve LES. Istemci icin
       * ikisi de ayni pencere, o yuzden ayri bir mesaj tanimlamak yerine
       * hedefin ne oldugu burada ayrilir. Lese esya KONULMAZ - yon ne
       * gelirse gelsin corpse.js sadece cikarir. */
      case C2S.STORAGE_MOVE: {
        const hedef = scene.entities.get(m.targetId | 0);
        if (hedef instanceof Mob) {
          return corpse.requestCorpseLoot(scene, p, {
            targetId: m.targetId | 0, slot: m.slot | 0, qty: m.qty | 0,
          });
        }
        return build.requestStorageMove(this.ctx.world, scene, p, {
          targetId: m.targetId | 0, dir: m.dir === 'in' ? 'in' : 'out',
          slot: m.slot | 0, qty: m.qty | 0,
        });
      }

      /* PAZAR STANDI (BLOK E3). Fiyat da adet de istemciden gelir ama
       * SUNUCU kirpar; "satici basinda mi" kontrolu de burada. */
      case C2S.STALL_RENT:    return market.requestRent(this.ctx.world, scene, p, { stallId: m.stallId | 0 });
      case C2S.STALL_RELEASE: return market.requestRelease(this.ctx.world, scene, p, { stallId: m.stallId | 0 });
      case C2S.STALL_LIST:    return market.requestList(this.ctx.world, scene, p, {
        stallId: m.stallId | 0, slot: m.slot | 0, qty: m.qty | 0, price: m.price | 0,
      });
      case C2S.STALL_TAKE:    return market.requestTake(this.ctx.world, scene, p, {
        stallId: m.stallId | 0, listingId: m.listingId | 0, qty: m.qty | 0,
      });
      /* KIRALIK BINA (BLOK E4). Kira kademesi ve sure sunucuda; istemci
       * sadece hangi tabelaya bastigini soyler. */
      case C2S.RENT_BUILDING:  return rentals.requestRent(this.ctx.world, scene, p, { signId: m.signId | 0 });
      case C2S.PAY_RENT:       return rentals.requestPayRent(this.ctx.world, scene, p, { signId: m.signId | 0 });
      case C2S.LEAVE_BUILDING: return rentals.requestLeave(this.ctx.world, scene, p, { signId: m.signId | 0 });

      case C2S.STALL_BUY:     return market.requestBuy(this.ctx.world, scene, p, {
        stallId: m.stallId | 0, listingId: m.listingId | 0, qty: m.qty | 0,
      });

      case C2S.CHAT:
        return this._chat(p, scene, String(m.text ?? '').slice(0, MAX_CHAT_LEN));

      default:
        return this.error(ERR.BAD_PROTOCOL, `Bilinmeyen mesaj: ${m.t}`);
    }
  }

  /* --- Sohbet (BLOK U) --------------------------------------------------- */

  /**
   * Yazilan satiri kanalina gore yollar.
   *
   * Ayristirma PAYLASILAN kodda (shared/chat.js): istemci de ayni tabloyu
   * okuyor, yani "komut hangi kanal" sorusunun tek bir cevabi var.
   *
   * Kanal ne olursa olsun gonderen KENDI mesajini gorur - yoksa fisildayan
   * oyuncu ne yazdigini goremezdi.
   */
  _chat(p, scene, satir) {
    const { channel, text, hedef, hata } = parseChat(satir);
    if (hata) {
      if (hata !== 'bos') this.send(S2C.CHAT, { from: '', text: hata, channel: 'system' });
      return;
    }

    const paket = { from: p.name, text, channel };

    if (channel === 'local') {
      /* PROXIMITY: ayni sahnede ve yaricap icinde olanlar. broadcastNear
       * chunk bazli calisir - chunk kaba bir izgara, o yuzden mesafeyi
       * ayrica olcuyoruz; yoksa "duydum ama cok uzaktaydi" olurdu. */
      for (const o of scene.players.values()) {
        if (dist(p.x, p.y, o.x, o.y) <= PROXIMITY_RADIUS) o.session.send(S2C.CHAT, paket);
      }
      return;
    }

    if (channel === 'zone') { scene.broadcast(S2C.CHAT, paket); return; }

    if (channel === 'world') {
      /* SPAM KALKANI: dunya kanali herkesi rahatsiz eder, o yuzden tek
       * bekleme suresi olan kanal bu. */
      const now = Date.now();
      if (now < (this.worldChatAt ?? 0)) {
        const kalan = Math.ceil((this.worldChatAt - now) / 1000);
        this.send(S2C.CHAT, { from: '', text: `Dünya kanalı için ${kalan} saniye daha bekle.`, channel: 'system' });
        return;
      }
      this.worldChatAt = now + WORLD_COOLDOWN_SEC * 1000;
      for (const s of this.ctx.world.scenes.values()) s.broadcast(S2C.CHAT, paket);
      return;
    }

    if (channel === 'whisper') {
      /* Hedef BASKA BIR SAHNEDE de olabilir - fisilti mesafe tanimaz. */
      const alici = this.ctx.world.playerByName?.(hedef);
      if (!alici) {
        this.send(S2C.CHAT, { from: '', text: `"${hedef}" çevrimiçi değil.`, channel: 'system' });
        return;
      }
      alici.session.send(S2C.CHAT, { ...paket, to: alici.name });
      /* Gonderene de yollanir ama "kime" bilgisiyle: iki taraf da ayni
       * satiri gorse kim kime yazdi belli olmazdi. */
      if (alici.session !== this) this.send(S2C.CHAT, { ...paket, to: alici.name, giden: true });
      return;
    }
  }

  /* --- Giris ------------------------------------------------------------- */

  /**
   * Girisi reddet: oyuncuya kod + Turkce sebep, operatore tek satir gunluk,
   * sonra baglantiyi kapat. Gunluge belge (token) ASLA yazilmaz.
   */
  _reddet(code, message, reason) {
    console.log(`[giris reddedildi] ${this.ip} ${code}: ${message}`);
    this.error(code, message);
    this.close(reason);
  }

  /** Ayni baglantida iki HELLO ic ice girmesin (ikincisi hayalet oyuncu birakirdi). */
  async _hello(m) {
    if (this.authed || this._helloBusy) return;
    this._helloBusy = true;
    try { await this._helloIc(m); } finally { this._helloBusy = false; }
  }

  async _helloIc(m) {
    const { world, content, config, kimlik } = this.ctx;

    if (m.v !== PROTOCOL_VERSION) {
      return this._reddet(ERR.BAD_PROTOCOL, `Sürüm uyuşmuyor (istemci ${String(m.v).slice(0, 16)}, sunucu ${PROTOCOL_VERSION}). Sayfayı yenile.`, 'version');
    }

    // Gecici: istemci oturumu kapatmaz, biraz sonra yine dener.
    if (world.playerCount() >= (config.limits?.maxPlayers ?? 200)) {
      return this._reddet(ERR.AUTH_TEMPORARY, 'Sunucu dolu.', 'full');
    }

    let identity;
    try {
      identity = await authenticate(m, kimlik);
    } catch (e) {
      /* Gecici mi kalici mi: dogrulayicinin isaretine bakilir (Turkce metne degil).
       * Gecici = anahtar cekilemedi / belge suresi dolmus (firebaseBelge.js). */
      return this._reddet(e && e.gecici ? ERR.AUTH_TEMPORARY : ERR.AUTH_FAILED, e.message, 'auth');
    }
    if (this.closed || this.authed) return;

    const account = findOrCreatePlayer(identity);

    if (account.banned_until && account.banned_until > Date.now()) {
      return this._reddet(ERR.AUTH_FAILED, 'Hesabın geçici olarak kapalı.', 'banned');
    }

    const scene = world.defaultScene();
    let character = getCharacterByPlayer(account.id);
    let isNew = false;

    if (!character) {
      /* Firebase modunda ad KULLANICIDAN gelir ve benzersiz olmali; dev modunda
       * ad zaten giris kimligidir (eski davranis aynen). */
      /* DIKKAT: adAlinmisMi ile createCharacter arasinda ASLA await olmamali;
       * benzersizlik bu senkron aralige dayanir (DB UNIQUE buyuk/kucuk harfe duyarli). */
      if (identity.provider === 'firebase') {
        if (!m.name) {
          return this._reddet(ERR.NEED_CHARACTER, ERR_TEXT[ERR.NEED_CHARACTER], 'need_character');
        }
        if (!identity.name) {
          return this._reddet(ERR.NEED_CHARACTER, 'Geçersiz ad. 2-16 karakter, harf/rakam/boşluk kullan.', 'need_character');
        }
        if (adAlinmisMi(identity.name)) {
          return this._reddet(ERR.NAME_TAKEN, ERR_TEXT[ERR.NAME_TAKEN], 'name_taken');
        }
      }
      isNew = true;
      const appearance = sanitizeAppearance(m.appearance);
      character = createCharacter({
        playerId: account.id,
        name: identity.name,
        sceneId: scene.id,
        x: scene.startPoint.x,
        y: scene.startPoint.y,
        appearance,
      });
    }

    // Ayni karakter baska yerde acilmis olabilir -> eskiyi dusur
    let dusuruldu = false;
    for (const s of world.scenes.values()) {
      for (const other of s.players.values()) {
        if (other.characterId === character.id && other.session !== this) {
          other.session.error(ERR.AUTH_FAILED, 'Başka bir yerden giriş yapıldı.');
          other.session.close('replaced');
          dusuruldu = true;
        }
      }
    }
    // Kapanirken kaydedildi: yukarida okunan satir eskidi (akce, can, yer, son kayit ani)
    if (dusuruldu) character = getCharacterByPlayer(account.id);

    if (this.closed) return;

    const inventory = new Inventory(content);
    inventory.loadFromRows(loadInventory(character.id), loadEquipment(character.id));

    if (isNew) {
      for (const s of config.world?.startingItems || []) {
        if (content.isCurrency(s.item)) continue;      // akce cantaya girmez
        inventory.add(s.item, s.qty);
      }
      character.coins = config.world?.startingCoins ?? 0;
      saveInventory(character.id, inventory.slots);
      logTransaction({ kind: 'grant', characterId: character.id, detail: { reason: 'yeni karakter' } });
    }

    const skills = new Skills(content, loadSkills(character.id));
    const appearance = sanitizeAppearance(JSON.parse(character.appearance || '{}'));

    // Giris emniyet agi: kapali sahne / harita disi / duvar -> baslangica
    const yer = girisYeri(world, character);
    if (yer.duzeltildi) {
      console.log(`[giris] ${character.name}: ${character.scene_id} (${Math.round(character.x)},${Math.round(character.y)}) ${yer.neden} -> ${yer.scene.id} baslangici`);
      character.scene_id = yer.scene.id;
      character.x = yer.x;
      character.y = yer.y;
    }
    const targetScene = yer.scene;
    const player = new Player({ session: this, character, inventory, skills, appearance });
    targetScene.addPlayer(player);
    varis(player);
    // Kesif sisi: bu sahnede nereleri gezmis? (harita paneli)
    fogEnter(player, targetScene);

    this.player = player;
    this.sceneId = targetScene.id;
    this.authed = true;

    this.send(S2C.WELCOME, {
      v: PROTOCOL_VERSION,
      you: {
        id: player.id,
        characterId: player.characterId,
        name: player.name,
        appearance,
        x: player.x, y: player.y,
        isNew,
      },
      // Arazi sinirlari sahne bilgisiyle birlikte gider (bkz. plots.js/plotsInfo)
      scene: { ...targetScene.netInfo(), ...plots.plotsInfo(targetScene), ...fogInfo(targetScene, player) },
      tick: world.tickCount,
      serverTime: Date.now(),
    });

    this.send(S2C.INVENTORY, inventory.toNet());
    this.send(S2C.SKILLS, { lines: skills.toNet() });
    this.send(S2C.STATS, player.statsNet());
    // Buyuk Meadowbrook'a gecisten sonraki ilk giris (bkz. server/db/gecis.js)
    for (const text of gecisMesajlari(character, getWorldState(GECIS_NOTU), isNew)) {
      this.send(S2C.CHAT, { from: '', text, channel: 'system' });
      this.send(S2C.TOAST, { text, kind: 'info' });
    }
    targetScene.broadcast(S2C.CHAT, { from: '', text: `${player.name} Meadowbrook'a geldi.`, channel: 'system' }, player.id);

    console.log(`[giris] ${player.name} (#${player.characterId}) -> ${targetScene.id} | cevrimici: ${world.playerCount()}`);
  }

  /* --- Cikis ------------------------------------------------------------- */

  _onClose() {
    if (this.closed) return;
    this.closed = true;
    const { world } = this.ctx;
    const p = this.player;
    if (p) {
      const scene = world.scene(this.sceneId);
      world.savePlayer(p, scene.id);     // gezdigi yerler (kesif sisi) de bunun icinde
      scene.removePlayer(p);
      scene.broadcast(S2C.CHAT, { from: '', text: `${p.name} ayrıldı.`, channel: 'system' });
      console.log(`[cikis] ${p.name} | cevrimici: ${world.playerCount()}`);
    }
    this.player = null;
  }
}
