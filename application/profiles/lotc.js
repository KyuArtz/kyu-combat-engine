"use strict";

// Application-owned LOTC composition: profile data/handlers are supplied by
// content; the application wires them to the combat core and runtime ports.
const lotc = require("../../content/lotc/index.js");
const enemyContent = lotc.enemyContent;
const { createBattle } = require("../../combat-core/core/battle.js");
const { createDefaultBattleContentPort } = require("../../content/shared/defaultBattleContent.js");
const { createSkillContent } = require("../../content/shared/skillContent.js");
const { createSharedEffectHandlers } = require("../../content/shared/effectHandlers.js");
const { createLotcEffectRules } = require("../../content/lotc/effectRules.js");
const { createLotcPassiveHandlers } = require("../../content/lotc/passives.js");
const { createLotcSummonHandlers } = require("../../content/lotc/summons.js");

function mergeFactory(baseFactory, extra) {
  if (!extra) return baseFactory;
  return (context) => ({
    ...baseFactory(context),
    ...(typeof extra === "function" ? extra(context) : extra),
  });
}

function createLotcBattle(options = {}) {
  if (options.content !== undefined && options.contentPort !== undefined && options.content !== options.contentPort) {
    throw new TypeError("Pass either contentPort or the legacy content option, not two different content ports.");
  }
  const hasExplicitOpponentFactory = options.opponentFactory != null;
  const selectedEncounter = options.encounter ?? (hasExplicitOpponentFactory ? null : "lotc_ashen_border");
  return createBattle({
    ...options,
    maxActive: options.maxActive ?? 3,
    enemyMaxActive: options.enemyMaxActive ?? 5,
    encounter: selectedEncounter,
    content: undefined,
    contentPort: createDefaultBattleContentPort({
      encounters: enemyContent.encounters,
      createPlayableRoster: lotc.createPlayableRoster,
      playableFactions: lotc.playableFactions,
      getCharacterPreview: lotc.getCharacterPreview,
      validateEncounterData: enemyContent.validateEncounterData,
      createEncounterWaveEnemies: enemyContent.createEncounterWaveEnemies,
      createEncounterReinforcements: enemyContent.createEncounterReinforcements,
      enemyPolicies: enemyContent.enemyPolicies,
      createSkills: (context) => createSkillContent(context, {
        characterSkillData: lotc.skillData,
        enemySkillData: enemyContent.enemySkills,
      }),
      ...(options.content || {}),
      ...(options.contentPort || {}),
    }),
    effectHandlers: (context) => {
      context.profileEffectRules = createLotcEffectRules();
      return {
        ...createSharedEffectHandlers(context),
        ...(typeof options.effectHandlers === "function" ? options.effectHandlers(context) : options.effectHandlers || {}),
      };
    },
    passiveHandlers: mergeFactory(createLotcPassiveHandlers, options.passiveHandlers),
    summonHandlers: mergeFactory(createLotcSummonHandlers, options.summonHandlers),
  });
}

module.exports = { createLotcBattle };
