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
      out[id] = { xp: l.xp, level: l.level, into: l.xpIntoLevel, need: l.xpNeeded };
    }
    return out;
  }

  toRows() {
    const out = {};
    for (const [id, l] of Object.entries(this.lines)) out[id] = { xp: l.xp, level: l.level };
    return out;
  }
}
