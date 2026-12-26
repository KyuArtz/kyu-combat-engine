"use strict";
// Legacy application facade. New application/profile composition must inject
// a complete contentPort into the canonical Combat Core factory.
const battle = require("../combat-core/core/battle.js");
const { createDefaultBattleContentPort } = require("../application/legacyDefaultBattleContent.js");

function createBattle(options = {}) {
  if (options.contentPort !== undefined) return battle.createBattle(options);
  const contentPort = createDefaultBattleContentPort(options.content || {});
  return battle.createBattle({ ...options, content: undefined, contentPort });
}

module.exports = { ...battle, createBattle };
