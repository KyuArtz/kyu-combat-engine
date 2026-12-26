"use strict";

// Legacy skill registry adapter. New profile composition calls the focused
// content helper with profile-owned definitions instead of reading global data.
const characterSkillData = require("./skillData/index.js");
const enemySkillData = require("../data/enemySkills/index.js");
const { buildLotcSkillSets } = require("../content/lotc/skillSets.js");
const { createSkillContent } = require("../content/shared/skillContent.js");
const lotcSkillData = Object.fromEntries(
  buildLotcSkillSets().map(({ id, definition }) => [id, definition]),
);

function getCharacterSkillData(characterId) {
  const definition = characterSkillData[characterId] || lotcSkillData[characterId];
  return definition ? structuredClone(definition) : null;
}

function createSkills(context, {
  characterSkillData: characterSkillDefinitions = characterSkillData,
  enemySkillData: enemySkillDefinitions = enemySkillData,
} = {}) {
  return createSkillContent(context, {
    characterSkillData: characterSkillDefinitions,
    enemySkillData: enemySkillDefinitions,
  });
}

module.exports = { createSkills, getCharacterSkillData };
