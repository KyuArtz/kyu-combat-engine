"use strict";
const { createRandomController, createBasicAttackController } = require("../core/controllers");
const { createHeadlessUI } = require("../core/headlessUI");
const { createEventBus } = require("../core/eventBus");
const { analyzeBattle, aggregateAnalytics } = require("./balanceAnalytics");

// Policy = who controls each side. "random" and "basic" keep the original behaviour (the enemy side is
// driven by the same kind of controller as the player). "ai" and "ai-basic" leave the enemy side to the
// engine's real enemy AI (targeting rules and skill policies); the player side plays random or basic.
const BATCH_POLICIES = Object.freeze(["random", "basic", "ai", "ai-basic"]);

async function runProfileBatch(profile, { battles = 10, startSeed = 1, maxTurns = 180, policy = "random", partyIds = null } = {}) {
  if (!profile || typeof profile.createBattle !== "function" || !Array.isArray(profile.characterIds)) throw new TypeError("A valid content profile is required.");
  if (!Number.isInteger(battles) || battles < 1 || battles > 250) throw new RangeError("battles must be an integer between 1 and 250.");
  if (!Number.isInteger(startSeed)) throw new TypeError("startSeed must be an integer.");
  if (!Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > 1000) throw new RangeError("maxTurns must be between 1 and 1000.");
  if (!BATCH_POLICIES.includes(policy)) throw new RangeError(`policy must be one of: ${BATCH_POLICIES.join(", ")}.`);
  if (partyIds != null && !Array.isArray(partyIds)) throw new TypeError("partyIds must be an array of character IDs.");
  const selectedIds = partyIds == null ? [...profile.characterIds] : [...partyIds];
  if (selectedIds.length < 1 || (partyIds != null && selectedIds.length > 5) || selectedIds.some(id => !profile.characterIds.includes(id)) || new Set(selectedIds).size !== selectedIds.length) {
    throw new TypeError("partyIds must contain between 1 and 5 unique valid character IDs from the active profile.");
  }
  const startedAt = Date.now(), analytics = [], outcomes = { VICTORY: 0, DEFEAT: 0, DRAW: 0, OTHER: 0 }, failures = [], battlesList = [];
  let totalTurns = 0;
  const playerBasic = policy === "basic" || policy === "ai-basic", enemyAI = policy.startsWith("ai");
  const actorFactory = (side) => selectedIds.map(id => profile.createActor(id, side));
  for (let i = 0; i < battles; i++) {
    const seed = startSeed + i;
    let battle;
    try {
      battle = profile.createBattle({
        ui: createHeadlessUI(), output: { log() {} }, events: createEventBus({ record: true }), seed, maxTurns,
        partyFactory: () => actorFactory("ally"), partyOrder: [...selectedIds], maxActive: partyIds ? selectedIds.length : 3,
        controllers: { player: playerBasic ? createBasicAttackController() : createRandomController({ seed: seed + 101, allowSwitch: true }), ...(enemyAI ? {} : { enemy: playerBasic ? createBasicAttackController() : createRandomController({ seed: seed + 202, allowSwitch: true }) }) },
      });
      const result = await battle.run();
      const completed = { result, rounds: battle.state.round, state: battle.state, events: battle.events };
      const turnCount = battle.events.history.filter(event => event.type === "TurnStarted").length; totalTurns += turnCount;
      analytics.push(analyzeBattle(completed));
      outcomes[result] = (outcomes[result] || 0) + 1;
      battlesList.push({ seed, result, rounds: battle.state.round, turns: turnCount, eventCount: battle.events.history.length });
    } catch (error) {
      failures.push({ seed, message: error.message, code: error.code || null });
      outcomes.OTHER++;
    } finally { if (battle) battle.close(); }
  }
  const aggregate = analytics.length ? aggregateAnalytics(analytics) : null;
  const completed = analytics.length;
  const avg = (key) => completed ? analytics.reduce((sum, report) => sum + Number(report[key] || 0), 0) / completed : 0;
  return {
    version: "combat-lab-batch-1", profile: { id: profile.id, name: profile.name },
    config: { battles, startSeed, endSeed: startSeed + battles - 1, maxTurns, policy, activeCount: selectedIds.length, partyIds: selectedIds },
    summary: { requested: battles, completed, failed: failures.length, outcomes, winRate: completed ? (outcomes.VICTORY || 0) / completed : 0, averageRounds: aggregate?.encounter?.averageRounds || 0, averageTurns: completed ? Number((totalTurns / completed).toFixed(2)) : 0, elapsedMs: Date.now() - startedAt },
    analytics: aggregate, failures, battleSummaries: battlesList,
  };
}
module.exports = { runProfileBatch, BATCH_POLICIES };
