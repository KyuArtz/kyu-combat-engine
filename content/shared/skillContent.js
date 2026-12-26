"use strict";

const { createSkillInterpreter } = require("../../combat-core/core/skillInterpreter.js");

// Build executable skill objects from the definitions supplied by a profile or
// by a legacy caller. The definition registries themselves remain owned by the
// caller; this helper only binds them to one battle context.
function createSkillContent(context, {
  characterSkillData = {},
  enemySkillData = {},
} = {}) {
  const interpreter = createSkillInterpreter(context);
  const build = (registry) => Object.fromEntries(
    Object.entries(registry).map(([id, data]) => [id, interpreter.buildSkills(data)]),
  );
  return {
    skills: build(characterSkillData),
    enemySkills: build(enemySkillData),
    summonTurn: interpreter.summonTurn,
    summonDestroyed: interpreter.summonDestroyed,
    onBattleStart: interpreter.onBattleStart,
    onTurnStart: interpreter.onTurnStart,
    onTurnEnd: interpreter.onTurnEnd,
    onDamageTaken: interpreter.onDamageTaken,
    onDamageDealt: interpreter.onDamageDealt,
    onEvade: interpreter.onEvade,
    onControlSkip: interpreter.onControlSkip,
    onMissedAttack: interpreter.onMissedAttack,
    onEnemySkillTargeted: interpreter.onEnemySkillTargeted,
    onRoundStart: interpreter.onRoundStart,
    onUnitDefeated: interpreter.onUnitDefeated,
  };
}

module.exports = { createSkillContent };
