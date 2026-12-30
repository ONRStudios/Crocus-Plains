/**
 * server/game/effects.js
 * ---------------------------------------------------------------------------
 * ETKILER: buff / debuff ve IHTIYAC (aclik) cezalari.  (BLOK C)
 *
 * BLOK C - IHTIYAC SISTEMI:
 *   "Hunger/Energy belli esigin altina inince STATLAR DUSER."
 *   "Yemek bunlari doldurur, bazilari gecici buff verir."
 *   "Alkol: farkli buff/debuff dengesi."
 *
 * TASARIM: aclik cezasi da bir ETKIDIR. Boylece karakter penceresindeki
 * "aktif etkiler" listesi hem yemek buff'ini hem aclik cezasini ayni yerde
 * gosterir; oyuncu neden yavasladigini tek bakista gorur.
 *
 *   player.timedEffects : [{ id, endsAt }]  - yemek/iksir, suresi dolunca gider
 *   player.effects      : yukaridakiler + aclik etkisi, TAM tanimlariyla.
 *                         shared/stats.js bu listeyi toplayip stata cevirir.
 *
 * Suresi olan etkiler cikista SAKLANMAZ - kisa omurlu seylerdir, oyunu
 * kapatip acmak buff sifirlar. Aclik etkisi zaten aclik degerinden yeniden
 * hesaplanir, o yuzden kalicidir.
 * ---------------------------------------------------------------------------
 */
import { S2C } from '../../shared/protocol.js';

/** Tanimdan tam etki nesnesi uretir (statBlock bunu bekler). */
function tamEtki(def, endsAt = null, source = 'timed') {
  return {
    id: def.id,
    name: def.name || def.id,
    kind: def.kind || 'buff',
    stats: def.stats || {},
    note: def.note || null,
    endsAt,
    source,
  };
}

/**
 * Yiyecek / iksir / icki etkisi uygular.
 *
 * Ayni etki zaten varsa:
 *   - tanimda "upgradesTo" varsa ONA yukselir (bir bira cakirkeyif,
 *     ikincisi sarhos eder - alkolun buff/debuff dengesi budur)
 *   - yoksa suresi tazelenir; tanimda "sessizTazele" varsa bildirim tekrarlanmaz
 *
 * @returns uygulanan etki tanimi ya da null
 */
export function applyEffect(player, content, effectId, durationMs = null) {
  const def = content.effect(effectId);
  if (!def) return null;

  const mevcut = player.timedEffects.find((e) => e.id === def.id);
  if (mevcut && def.upgradesTo && content.effect(def.upgradesTo)) {
    // Yukselt: eskisini kaldir, ustunu uygula
    player.timedEffects = player.timedEffects.filter((e) => e.id !== def.id);
    return applyEffect(player, content, def.upgradesTo, durationMs);
  }

  const sure = Math.max(1000, durationMs ?? def.durationMs ?? 60000);
  const endsAt = Date.now() + sure;
  if (mevcut) mevcut.endsAt = Math.max(mevcut.endsAt, endsAt);
  else player.timedEffects.push({ id: def.id, endsAt });

  syncEffects(player, content);
  if (mevcut && def.sessizTazele) return def;
  player.session?.send(S2C.TOAST, {
    text: `${def.name}${def.note ? ` - ${def.note}` : ''}`,
    kind: def.kind === 'debuff' ? 'warn' : 'buff',
  });
  return def;
}

/** Bir etkiyi zorla kaldirir (ornegin ayilma iksiri). */
export function removeEffect(player, content, effectId) {
  const oncesi = player.timedEffects.length;
  player.timedEffects = player.timedEffects.filter((e) => e.id !== effectId);
  if (player.timedEffects.length !== oncesi) syncEffects(player, content);
}

/**
 * ACLIK ESIGI -> etki.
 * data/effects.json icindeki hungerTiers listesinden gelir; esikler ve
 * cezalar KODDA DEGIL, veride. En dusuk esik kazanir.
 */
export function hungerTierFor(content, hunger) {
  let secilen = null;
  for (const t of content.hungerTiers) {
    if (hunger < t.below) { secilen = t; break; }   // liste sirali (en dusuk once)
  }
  return secilen ? content.effect(secilen.effect) : null;
}

/**
 * KARANLIK CEZASI (BLOK F - gece etkisi).
 * Aclik gibi bu da bir ETKIDIR: karakter penceresinde neden yavasladigini
 * ayni listede gorursun. Oyuncunun karanlikta olup olmadigina SAHNE karar
 * verir (isik seviyesi + yakinda mesale var mi) ve player.inDark'a yazar -
 * etki sistemi haritayi bilmek zorunda kalmaz.
 */
export function darkEffectFor(content, player) {
  if (!content.nightPenalty || !player.inDark) return null;
  const def = content.effect(content.nightPenalty.effect);
  if (!def) return null;

  /* MADENCILIK PASIFI: karanlik alisikligi.
   *
   * Pasif ayri bir bonus VERMEZ, karanligin CEZASINI kucultur. Boylece
   * "karanlikta aydinliktan hizli toplama" gibi tuhaf bir sonuc cikmaz -
   * en iyi ihtimalle ceza sifira yaklasir.
   *
   * Sadece TOPLAMA hizina dokunur: madencinin karanliga alisik olmasi
   * onu daha iyi dovusturmez. */
  const alisiklik = player.passiveDarkGather || 0;
  if (alisiklik <= 0 || !def.stats?.gatherSpeed) return def;
  return {
    ...def,
    stats: { ...def.stats, gatherSpeed: def.stats.gatherSpeed * (1 - Math.min(1, alisiklik / 100)) },
  };
}

/**
 * HAVA ETKISI (BLOK H).
 * Karanlik gibi bu da bir etkidir; hangi havanin hangi etkiyi verdigi
 * data/weather.json icinde. Karari SAHNE verir (o sahnede hava nedir),
 * etki sistemi sadece uygular. Sis'in stat etkisi yoktur - sisin bedeli
 * gormemektir, yavaslamak degil.
 */
export function weatherEffectFor(content, player) {
  return player.weatherEffect ? content.effect(player.weatherEffect) : null;
}

/**
 * player.effects listesini yeniden kurar ve ust sinirlari tazeler.
 *
 * HIZ DEGISTIYSE STATS HEMEN GIDER, snapshot'i (iki tick'te bir) beklemez: istemci yuruyusu ayni hizla tahmin
 * ediyor (client/js/localPlayer.js), gec ogrendigi her tick'te oyuncu geri cekilirdi.
 */
export function syncEffects(player, content) {
  const now = Date.now(), oncekiHiz = player.cachedStats?.moveSpeed;
  const liste = [];
  for (const t of player.timedEffects) {
    const def = content.effect(t.id);
    if (def) liste.push(tamEtki(def, t.endsAt, 'timed'));
  }
  const aclik = hungerTierFor(content, player.hunger);
  if (aclik) liste.push(tamEtki(aclik, null, 'hunger'));
  const karanlik = darkEffectFor(content, player);
  if (karanlik) liste.push(tamEtki(karanlik, null, 'dark'));
  const hava = weatherEffectFor(content, player);
  if (hava) liste.push(tamEtki(hava, null, 'weather'));

  player.effects = liste;
  player.refreshVitals();
  if (player.cachedStats?.moveSpeed !== oncekiHiz) {
    player.session?.send(S2C.STATS, player.statsNet());
    player.dirtyStats = false;
  }
  return liste;
}

/**
 * Her tick: suresi dolanlari dusur, aclik esigi degistiyse guncelle.
 * Degisiklik yoksa HICBIR sey yapmaz (bosuna hesap ve paket yok).
 */
export function tickEffects(player, content, now = Date.now()) {
  let degisti = false;

  // 1) Suresi dolanlar
  if (player.timedEffects.length) {
    const kalanlar = [];
    for (const t of player.timedEffects) {
      if (t.endsAt > now) { kalanlar.push(t); continue; }
      degisti = true;
      const def = content.effect(t.id);
      player.session?.send(S2C.TOAST, { text: `${def?.name || t.id} geçti`, kind: 'info' });
    }
    if (degisti) player.timedEffects = kalanlar;
  }

  // 2) Aclik esigi
  const olmasiGereken = hungerTierFor(content, player.hunger)?.id ?? null;
  const suanki = player.effects.find((e) => e.source === 'hunger')?.id ?? null;
  if (olmasiGereken !== suanki) {
    degisti = true;
    if (olmasiGereken) {
      const def = content.effect(olmasiGereken);
      player.session?.send(S2C.TOAST, { text: `${def.name}: ${def.note || 'statların düştü'}`, kind: 'warn' });
    } else {
      player.session?.send(S2C.TOAST, { text: 'Karnın doydu, kendine geldin.', kind: 'buff' });
    }
  }

  // 3) Karanlik (BLOK F): gece disarida, isiksiz
  const karanlikOlmali = darkEffectFor(content, player)?.id ?? null;
  const karanlikSuanki = player.effects.find((e) => e.source === 'dark')?.id ?? null;
  if (karanlikOlmali !== karanlikSuanki) {
    degisti = true;
    if (karanlikOlmali) {
      const def = content.effect(karanlikOlmali);
      player.session?.send(S2C.TOAST, { text: `${def.name}: ${def.note || 'statların düştü'}`, kind: 'warn' });
    } else {
      player.session?.send(S2C.TOAST, { text: 'Işığa çıkınca rahatladın.', kind: 'buff' });
    }
  }

  // 4) Hava (BLOK H): yagmur ve firtina statlara yansir, sis yansimaz
  const havaOlmali = weatherEffectFor(content, player)?.id ?? null;
  const havaSuanki = player.effects.find((e) => e.source === 'weather')?.id ?? null;
  if (havaOlmali !== havaSuanki) {
    degisti = true;
    if (havaOlmali) {
      const def = content.effect(havaOlmali);
      player.session?.send(S2C.TOAST, { text: `${def.name}: ${def.note || 'statların düştü'}`, kind: 'warn' });
    } else {
      player.session?.send(S2C.TOAST, { text: 'Hava açtı.', kind: 'buff' });
    }
  }

  if (degisti) syncEffects(player, content);
  return degisti;
}
