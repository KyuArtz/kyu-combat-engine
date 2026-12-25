"use strict";

// Application entry point: compose LOTC content with the terminal adapter.
const { createLotcBattle } = require("../profiles/lotc.js");
const { createTrainingOpponents } = require("../../content/shared/trainingOpponents.js");
const { createTerminalUI } = require("../../adapters/terminal/terminal.js");

function createLotcTerminalBattle(options = {}) {
  const {
    ui = createTerminalUI(),
    opponentFactory = createTrainingOpponents,
    selectPartyCharacters = true,
    maxActive = 3,
    maxTurns = 100,
    seed = process.env.KYU_SEED,
    ...battleOptions
  } = options;
  return createLotcBattle({
    ...battleOptions,
    ui,
    opponentFactory,
    selectPartyCharacters,
    maxActive,
    maxTurns,
    seed,
  });
}

async function main(options = {}) {
  let battle;
  try {
    battle = createLotcTerminalBattle(options);
    return await battle.run();
  } catch (error) {
    console.error("LOTC battle error:", error);
    process.exitCode = 1;
    return undefined;
  } finally {
    battle?.close();
  }
}

if (require.main === module) {
  main();
}

module.exports = { createLotcTerminalBattle, main };
