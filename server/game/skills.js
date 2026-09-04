/**
 * server/game/skills.js
 * ---------------------------------------------------------------------------
 * UGRAS (SKILL LINE) DURUMU.
 *
 * FELSEFE: Class yok, tek global level yok. Her ugrasin kendi XP havuzu var.
 * Oduncu de asci da savasci da "yuksek mertebeye" cikabilir - ama savas gucu
 * SADECE savas ugraslarindan gelir (bkz shared/formulas.js: attackDamage).
 * ---------------------------------------------------------------------------
 */
import { passivesFor } from '../../shared/passives.js';
import { levelFromXp, xpGain } from '../../shared/formulas.js';

export class Skills {
  constructor(content, saved = {}) {
    this.content = content;
    this.lines = {};
    for (const def of content.skillList) {
      const s = saved[def.id];
      const xp = s?.xp ?? 0;
      this.lines[def.id] = { xp, ...levelFromXp(xp) };
    }
  }

  level(skillId) { return this.lines[skillId]?.level ?? 1; }

  /**
   * EN YUKSEK UGRAS SEVIYESI - can bundan geliyor.
   * Hangi ugras oldugu onemli degil: canin bir kismi savas becerisi degil
   * TECRUBEDIR. Kirk yillik oduncu bir kurda yem olmamali.
   */
  highestLevel() {
    let en = 1;
    for (const l of Object.values(this.lines)) if (l.level > en) en = l.level;
    return en;
  }

  /**
   * Bir KATEGORIDEKI en yuksek seviye ve hangi ugras oldugu.
   * Kategori pasifleri bunu kullanir: "en iyi oldugun sey ne veriyor".
   */
  highestIn(category) {
    let en = { id: null, level: 0 };
    for (const def of this.content.skillList) {
      if (def.category !== category) continue;
      const lv = this.lines[def.id]?.level ?? 1;
      if (lv > en.level) en = { id: def.id, level: lv };
    }
    return en.id ? en : { id: null, level: 1 };
  }
  xp(skillId) { return this.lines[skillId]?.xp ?? 0; }

  /**
   * XP verir. Seviye atlarsa levelUp true doner.
   * @returns { skill, amount, xp, level, levelUp } | null
   */
  grant(skillId, amount) {
    const line = this.lines[skillId];
    if (!line || amount <= 0) return null;
    const before = line.level;
    line.xp += Math.round(amount);
    Object.assign(line, levelFromXp(line.xp));
    return {
      skill: skillId,
      amount: Math.round(amount),
      xp: line.xp,
      level: line.level,
      levelUp: line.level > before,
    };
  }

  /** Gorev/node zorluguna gore olceklenmis XP ver. */
  grantScaled(skillId, baseXp, reqLevel) {
    return this.grant(skillId, xpGain(baseXp, this.level(skillId), reqLevel));
  }

  /** En yuksek 3 ugras - "unvan" hissi icin (savas zorunlulugu yok). */
  topLines(n = 3) {
    return Object.entries(this.lines)
      .map(([id, l]) => ({ id, level: l.level, xp: l.xp }))
      .sort((a, b) => b.xp - a.xp)
      .slice(0, n);
  }

  toNet() {
    const out = {};
    for (const [id, l] of Object.entries(this.lines)) {
      out[id] = {
        xp: l.xp, level: l.level, into: l.xpIntoLevel, need: l.xpNeeded,
        /* PASIFLER O ANKI DEGERIYLE gider. Istemci hesaplamaz: pasifin
         * tavani veride ve sunucu otoritesinde; istemcinin isi yazmak.
         * Ugras menusunde ugrasin uzerine gelince gorunur - karakter
         * penceresindeki etki listesine GIRMEZ, orasi gecici seyler icin. */
        passives: passivesFor(this.content.passivesOf(id), l.level),
      };
    }
    return out;
  }

  toRows() {
    const out = {};
    for (const [id, l] of Object.entries(this.lines)) out[id] = { xp: l.xp, level: l.level };
    return out;
  }
}
