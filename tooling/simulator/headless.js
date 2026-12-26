"use strict";

// Shared deterministic headless runner for simulator tooling and test adapters.
const { createBattle } = require("../../combat-core/core/battle.js");
const { createDefaultBattleContentPort } = require("../../application/legacyDefaultBattleContent.js");
const { createBasicAttackController, createRandomController } = require("../../combat-core/core/controllers.js");
const { createEventBus } = require("../../combat-core/core/eventBus.js");
const threshold = require("../../combat-core/systems/thresholdCombatReadiness.js");

async function playHeadless({
  partyFactory,
  seed,
  scheduler = threshold,
  openingInitiative,
  controllers = {},
  partyOrder,
  maxActive,
  events,
  policy = "basic",
  policySeed = 1,
  encounter,
  opponentFactory,
  symmetricEvasion,
  onEncounterComplete,
  maxTurns,
  content,
  sides,
  statSet,
} = {}) {
  if (!partyOrder && partyFactory) partyOrder = partyFactory({ side: "ally" }).map((actor) => actor.id);
  const picks = [];
  const recording = {
    ...scheduler,
    nextActor(state, stat) {
      const actor = scheduler.nextActor(state, stat);
      if (actor) picks.push(actor);
      return actor;
    },
  };
  const playerController = controllers.player || (
    policy === "basic"
      ? createBasicAttackController()
      : policy === "random"
        ? createRandomController({ seed: policySeed })
        : null
  );
  if (!playerController) throw new TypeError(`Unknown headless policy "${policy}". Use "basic" or "random", or pass controllers.player.`);
  const eventBus = events || createEventBus({ record: true });
  const contentPort = createDefaultBattleContentPort(content || {});
  const battle = createBattle({
    output: { log() {} },
    readinessScheduler: recording,
    seed,
    ...(partyFactory ? { partyFactory } : {}),
    ...(partyOrder ? { partyOrder } : {}),
    ...(openingInitiative ? { openingInitiative } : {}),
    ...(encounter ? { encounter } : {}),
    ...(opponentFactory ? { opponentFactory } : {}),
    ...(symmetricEvasion !== undefined ? { symmetricEvasion } : {}),
    ...(maxActive !== undefined ? { maxActive } : {}),
    eventPort: eventBus,
    controllers: { player: playerController, ...controllers },
    ...(onEncounterComplete ? { onEncounterComplete } : {}),
    ...(maxTurns !== undefined ? { maxTurns } : {}),
    contentPort,
    ...(sides !== undefined ? { sides } : {}),
    ...(statSet !== undefined ? { statSet } : {}),
  });
  try {
    const result = await battle.run();
    return { result, picks, rounds: battle.state.round, state: battle.state, events: battle.events };
  } finally {
    battle.close();
  }
}

module.exports = { playHeadless };
