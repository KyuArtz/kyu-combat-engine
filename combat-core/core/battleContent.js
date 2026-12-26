"use strict";

const REQUIRED_FUNCTIONS = [
  "validateEncounterData",
  "createEncounterWaveEnemies",
  "createEncounterReinforcements",
  "createPlayableRoster",
  "createSkills",
];
const REQUIRED_OBJECTS = ["encounters", "playableFactions", "enemyPolicies"];

function validateBattleContentPort(port) {
  if (!port || typeof port !== "object" || Array.isArray(port)) {
    throw new TypeError("contentPort must be an object implementing the battle content contract.");
  }
  for (const key of REQUIRED_OBJECTS) {
    if (port[key] === undefined || port[key] === null || typeof port[key] !== "object") {
      throw new TypeError(`Battle content port "${key}" must be an object.`);
    }
  }
  if (port.getCharacterPreview !== undefined && typeof port.getCharacterPreview !== "function") {
    throw new TypeError("Battle content port \"getCharacterPreview\" must be a function when provided.");
  }
  for (const key of REQUIRED_FUNCTIONS) {
    if (typeof port[key] !== "function") {
      throw new TypeError(`Battle content port "${key}" must be a function.`);
    }
  }
  return port;
}

function resolveBattleContent(port) {
  return validateBattleContentPort(port);
}

module.exports = { resolveBattleContent, validateBattleContentPort };
