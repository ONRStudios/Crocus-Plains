/**
 * server/game/corpse.js
 * ---------------------------------------------------------------------------
 * LES YAGMASI - oldurdugun canlinin uzerindekiler.
 *
 * NEDEN AYRI BIR SANDIK DEGIL: ganimet eskiden yere dusuyordu. Cantasi dolu
 * oyuncu ganimetini kaybediyordu, dusen esyanin bir omru vardi ve ne
 * dustugunu gormeden ustune basmak gerekiyordu. Les bekler: cantani
 * bosaltip donebilirsin, ve icinde ne oldugunu gorup SECEREK alirsin.
 *
 * ARAYUZU SANDIKLA PAYLASIR (S2C.STORAGE): oyuncu icin ayni jest, ayni
 * pencere. Tek fark tek yonlu olmasi - lese esya KONULMAZ.
 *
 * Les kalicilastirilmaz. Sunucu yeniden baslarsa canlilar da yeniden dogar;
 * yarim yagmalanmis bir lesi diske yazmanin degeri yok.
 * ---------------------------------------------------------------------------
 */
import { S2C, ERR } from '../../shared/protocol.js';
import { INTERACT_RANGE } from '../../shared/constants.js';
import { dist } from '../../shared/movement.js';
import { Mob } from './entities.js';
import { logTransaction } from '../db/repositories.js';

function fail(player, code) {
  player.session?.send(S2C.ERROR, { code });
  return false;
}

/** Ganimet koruma penceresi bitti mi? */
function korumaBitti(scene, e, now) {
  const sn = scene.content?.mobSettings?.lootProtectSec ?? 120;
  return now >= (e.corpseAt || 0) + sn * 1000;
}

/**
 * Les yagmalanabilir mi - olu, menzilde, dolu ve HAKKI VAR MI.
 *
 * KILL STEAL'E KARSI: ilk vuran bir sure boyunca tek basina yagmalar.
 * Sadece kayit tutmak yetmezdi - kayit hirsizligi ONLEMEZ, sonradan
 * gorunur kilar. Sure dolunca les herkese acilir: oyuncunun baglantisi
 * koparsa ganimet kimseye nasip olmadan cozulmesin.
 */
export function canLoot(scene, player, e, now = Date.now()) {
  if (!(e instanceof Mob)) return false;
  if (e.isAlive() || !e.corpseLoot.length) return false;
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + 8) return false;
  if (e.lootOwnerId != null && e.lootOwnerId !== player.characterId && !korumaBitti(scene, e, now)) {
    return false;
  }
  return true;
}

/** Reddin SEBEBI: menzil mi, yoksa baskasinin hakki mi? Ikisi ayri mesaj. */
function lootRet(scene, player, e, now = Date.now()) {
  if (!(e instanceof Mob) || e.isAlive() || !e.corpseLoot.length) return ERR.NOT_FOUND;
  if (dist(player.x, player.y, e.x, e.y) > INTERACT_RANGE + 8) return ERR.TOO_FAR;
  return ERR.NOT_OWNER;
}

/**
 * Sandikla AYNI paket bicimi - istemci ayni pencereyi acar.
 * readOnly: lese esya konulamaz. Istemci "koy" yonunu hic gostermez;
 * sunucu da requestCorpseLoot icinde zaten sadece 'out' yapar.
 */
export function corpseNet(e, oldurenMi) {
  return {
    targetId: e.id,
    name: `${e.def.name} leşi`,
    owner: null,
    mine: oldurenMi,
    readOnly: true,
    slots: e.corpseLoot.map((s) => ({ item: s.item, qty: s.qty, dur: null, q: null })),
    size: Math.max(4, e.corpseLoot.length),
  };
}

export function openCorpse(scene, player, e) {
  if (!canLoot(scene, player, e)) return fail(player, lootRet(scene, player, e));
  player.openStorageId = e.id;
  player.session.send(S2C.STORAGE, corpseNet(e, e.lootOwnerId === player.characterId));
  return true;
}

/**
 * Bulunan esyayi oyuncuya verir. AKCE CANTAYA GIRMEZ (canta reddeder): cuzdana
 * eklenir, yer istemez. Digerleri cantaya.
 * @returns {number} sigmayan miktar
 */
export function bulunaniVer(content, player, { item, qty }, tur) {
  if (!content?.isCurrency(item)) return player.inventory.placeEntry({ item, qty });
  player.coins += qty;
  player.session?.send(S2C.TOAST, { text: `+${qty} akçe`, kind: 'loot' });
  logTransaction({ kind: tur, characterId: player.characterId, coins: qty });
  return 0;
}

/**
 * Lesten cantaya. Tek yon - lese esya konulmaz.
 *
 * ANTI-DUPE: once cantaya sigiyor mu diye bakilir, SONRA lesten dusulur.
 * Ters sirada, cantasi dolu oyuncu esyayi bosluga dokerdi.
 */
export function requestCorpseLoot(scene, player, { targetId, slot, qty }) {
  const e = scene.entities.get(targetId | 0);
  if (!(e instanceof Mob)) return fail(player, ERR.NOT_FOUND);
  if (!canLoot(scene, player, e)) return fail(player, lootRet(scene, player, e));

  const i = slot | 0;
  const kaynak = e.corpseLoot[i];
  if (!kaynak) return fail(player, ERR.INVALID);

  const istenen = Math.min(kaynak.qty, Math.max(1, qty | 0));
  const artan = bulunaniVer(scene.content, player, { item: kaynak.item, qty: istenen }, 'corpse_coin');
  if (artan >= istenen) return fail(player, ERR.NO_SPACE);

  const alinan = istenen - artan;
  kaynak.qty -= alinan;
  if (kaynak.qty <= 0) e.corpseLoot.splice(i, 1);
  player.dirtyInventory = true;

  /* DERI TOPLAMAK DERICILIK OGRETIR.
   *
   * Ayri bir "yuz" eylemi yok: lesten deri almak zaten o istir. Hangi
   * esyanin ne ogrettigi VERIDE (items.json -> gather), boylece yarin
   * kemik ya da post eklenince kod degismez. */
  const ogretir = scene.content?.item(kaynak.item)?.gather;
  if (ogretir?.skill && alinan > 0) {
    const xp = player.skills.grantScaled(ogretir.skill, (ogretir.xp ?? 1) * alinan, 1);
    if (xp) { player.session?.send(S2C.XP, xp); player.dirtySkills = true; }
  }

  /* Baskasinin avini almak KAYDA GECER. Yasak degil - dunyada bir sey
   * bulmak serbest olmali - ama izi kalsin. */
  if (e.lootOwnerId != null && e.lootOwnerId !== player.characterId) {
    logTransaction({
      kind: 'corpse_loot', characterId: player.characterId, counterpartyId: e.lootOwnerId,
      itemId: kaynak.item, qty: alinan, detail: { mob: e.def.id },
    });
  }

  if (!e.corpseLoot.length) {
    /* Les bosaldi: pencere kapansin ve ag durumu tazelensin ki "yagmalanabilir"
     * isareti sonsun. Lesin kendisi respawn saatine kadar yerde durur. */
    player.openStorageId = null;
    player.session.send(S2C.STORAGE, { targetId: e.id, closed: true });
  } else {
    player.session.send(S2C.STORAGE, corpseNet(e, e.lootOwnerId === player.characterId));
  }
  return true;
}
