// Historical CLI/diagnostic facade. New integrations should import the package root.
// The programmatic helpers re-exported here remain available through the ./legacy subpath
// during the v0.1.13 compatibility cycle.
const { createBattle } = require("./combat-core/core/battle.js");
const { createTerminalUI } = require("./adapters/terminal/terminal.js");
const { PLAYABLE_FACTIONS } = require("./characters/roster.js");
const legacyReadiness = require("./combat-core/systems/combatReadiness.js");
const thresholdReadiness = require("./combat-core/systems/thresholdCombatReadiness.js");

function getReadinessScheduler(name = process.env.KYU_SCHEDULER || "threshold") {
  if (name === "legacy") return legacyReadiness;
  if (name === "threshold") return thresholdReadiness;
  throw new Error(
    `Unknown KYU_SCHEDULER "${name}". Use "legacy" or "threshold".`,
  );
}

function getOpeningInitiative(name = process.env.KYU_OPENING || "player-first") {
  if (name === "player-first" || name === "speed") return name;
  throw new Error(`Unknown KYU_OPENING "${name}". Use "player-first" or "speed".`);
}

async function main() {
  if (!PLAYABLE_FACTIONS.length) {
    console.log("No characters yet. Add a faction in characters/roster.js and an encounter in data/encounters/ to play.");
    return;
  }
  const schedulerName = process.env.KYU_SCHEDULER || "threshold";
  // KYU_SEED=12345 replays the same crits and enemy rolls. Unset = random seed.
  const battle = createBattle({
    ui: createTerminalUI(),
    readinessScheduler: getReadinessScheduler(schedulerName),
    seed: process.env.KYU_SEED,
    // KYU_OPENING=speed turns off the player-first opening and uses pure SPD order.
    openingInitiative: getOpeningInitiative(),
    selectPartyCharacters: true,
    encounter: process.env.KYU_ENCOUNTER || null,
    maxActive: 3,
  });
  try {
    console.log(`Readiness scheduler: ${schedulerName}`);
    await battle.run();
  } finally {
    battle.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Battle error:", error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  getReadinessScheduler,
  getOpeningInitiative,
  main,
  ...require("./tooling/simulator/stressTest.js"),
  ...require("./tooling/simulator/balanceAnalytics.js"),
  ...require("./tooling/simulator/compositionAnalysis.js"),
  ...require("./tooling/simulator/roleCoverage.js"),
  ...require("./tooling/simulator/statisticalAnalysis.js"),
};
