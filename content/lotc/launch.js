
"use strict";

const { createLotcBattle, registerLotcRoster } = require("./index");
const { createTrainingOpponents: opponentFactory } = require("../../data/trainingOpponents");
const { createTerminalUI } = require("../../ui/terminal");

registerLotcRoster();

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
