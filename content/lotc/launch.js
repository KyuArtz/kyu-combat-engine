
"use strict";

const { createLotcBattle } = require("./index.js");
const { createTrainingOpponents: opponentFactory } = require("../shared/trainingOpponents.js");
const { createTerminalUI } = require("../../adapters/terminal/terminal.js");


const battle = createLotcBattle({
  ui: createTerminalUI(),
  opponentFactory,
  selectPartyCharacters: true,
  maxActive: 3,
  maxTurns: 100,
  seed: process.env.KYU_SEED,
});

battle.run().catch((error) => {
  console.error("LOTC battle error:", error);
  process.exitCode = 1;
}).finally(() => battle.close());
