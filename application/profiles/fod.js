"use strict";

// Application-owned FOD composition; actor and skill content stays in the
// content profile, while battle wiring lives at the application boundary.
const fod = require("../../content/profiles/fod.js");
const enemyContent = fod.enemyContent;
const { createBattle } = require("../../combat-core/core/battle.js");
const { createDefaultBattleContentPort } = require("../../content/shared/defaultBattleContent.js");
const { createHeadlessUI } = require("../../combat-core/core/headlessUI.js");
const { createFodPassiveHandlers } = require("../../content/fod/passives.js");
const { DEFAULT_MAX_TURNS } = require("./battleLimits.js");

function createFodBattle(options = {}) {
  if (options.content !== undefined && options.contentPort !== undefined && options.content !== options.contentPort) {
    throw new TypeError("Pass either contentPort or the legacy content option, not two different content ports.");
  }
  const ids = fod.characterIds;
  return createBattle({
    ...options,
    ui: options.ui || createHeadlessUI(),
    output: options.output || { log() {} },
    partyFactory: options.partyFactory || (() => ids.map((id) => fod.createActor(id, "ally"))),
    encounter: options.encounter ?? (options.opponentFactory ? null : "fod_salvage_intercept"),
    maxActive: options.maxActive ?? 3,
    enemyMaxActive: options.enemyMaxActive ?? 5,
    maxTurns: options.maxTurns ?? DEFAULT_MAX_TURNS,
    passiveHandlers: (context) => ({
      ...createFodPassiveHandlers(context),
      ...(typeof options.passiveHandlers === "function" ? options.passiveHandlers(context) : options.passiveHandlers || {}),
    }),
    content: undefined,
    contentPort: createDefaultBattleContentPort({
      encounters: enemyContent.encounters,
      createPlayableRoster: fod.createPlayableRoster,
      playableFactions: fod.playableFactions,
      getCharacterPreview: fod.getCharacterPreview,
      validateEncounterData: enemyContent.validateEncounterData,
      createEncounterWaveEnemies: enemyContent.createEncounterWaveEnemies,
      createEncounterReinforcements: enemyContent.createEncounterReinforcements,
      enemyPolicies: enemyContent.enemyPolicies,
      ...(options.content || {}),
      ...(options.contentPort || {}),
      createSkills: options.contentPort?.createSkills || options.content?.createSkills || fod.createFodSkills,
    }),
  });
}

module.exports = { createFodBattle };
