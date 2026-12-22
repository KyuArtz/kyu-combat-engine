// Character and enemy skill registries. Both use declarative data interpreted by
// core/skillInterpreter.js; controllers remain responsible for choosing targets.
const { createSkillInterpreter } = require("../combat-core/core/skillInterpreter.js");
const characterSkillData = require("./skillData/index.js");
const enemySkillData = require("../data/enemySkills/index.js");

function getCharacterSkillData(characterId) {
  const definition = characterSkillData[characterId];
  return definition ? structuredClone(definition) : null;
}

function createSkills(context, { enemySkillData: enemySkillDefinitions = enemySkillData } = {}) {
  const interpreter = createSkillInterpreter(context);
  const build = (registry) =>
    Object.fromEntries(
      Object.entries(registry).map(([id, data]) => [id, interpreter.buildSkills(data)]),
    );
  return {
    skills: build(characterSkillData),
    enemySkills: build(enemySkillDefinitions),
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

module.exports = { createSkills, getCharacterSkillData };
