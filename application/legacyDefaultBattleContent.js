"use strict";

// Compatibility adapter for direct core.createBattle() callers. Profile-based
// applications should inject their own content port from the profile boundary.
const enemyContent = require("../characters/enemies.js");
const rosterContent = require("../characters/roster.js");
const skillContent = require("../characters/skills.js");
const enemyPolicies = require("../data/enemyAI/index.js");

function createDefaultBattleContentPort(overrides = {}) {
  const defaults = {
    encounters: enemyContent.encounters,
    validateEncounterData: enemyContent.validateEncounterData,
    createEncounterWaveEnemies: enemyContent.createEncounterWaveEnemies,
    createEncounterReinforcements: enemyContent.createEncounterReinforcements,
    createPlayableRoster: rosterContent.createPlayableRoster,
    playableFactions: rosterContent.PLAYABLE_FACTIONS,
    getCharacterPreview: rosterContent.getCharacterPreview,
    createSkills: skillContent.createSkills,
    enemyPolicies,
  };
  return { ...defaults, ...overrides };
}

module.exports = { createDefaultBattleContentPort };
