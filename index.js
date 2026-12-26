// Historical diagnostic facade. New integrations should import the package root.
// Running this file directly now opens the browser Combat Lab; terminal battle
// gameplay is no longer a supported application entry point.
const legacyReadiness = require("./combat-core/systems/combatReadiness.js");
const thresholdReadiness = require("./combat-core/systems/thresholdCombatReadiness.js");

function getReadinessScheduler(name = process.env.KYU_SCHEDULER || "threshold") {
  if (name === "legacy") return legacyReadiness;
  if (name === "threshold") return thresholdReadiness;
  throw new Error(`Unknown KYU_SCHEDULER "${name}". Use "legacy" or "threshold".`);
}

function getOpeningInitiative(name = process.env.KYU_OPENING || "player-first") {
  if (name === "player-first" || name === "speed") return name;
  throw new Error(`Unknown KYU_OPENING "${name}". Use "player-first" or "speed".`);
}

function main() {
  require("./adapters/browser/server.js");
}

if (require.main === module) {
  main();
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
