// Terminal implementation of the battle UI contract (see core/headlessUI.js).
// All readline / stdin / stdout use lives here, not in core/.
const readline = require("node:readline");
const { createBattleMenu } = require("./battleMenu.js");
const { createDeploymentSelector } = require("./deploymentSelection.js");
const { showParty, showStatus } = require("./statusDisplay.js");

function createTerminalUI({ input = process.stdin, promptOutput = process.stdout, output = console } = {}) {
  // The readline interface is created on first use, so scripted runs never touch stdin.
  let prompts = null;
  const ask = (question) =>
    new Promise((resolve) => {
      if (!prompts) prompts = readline.createInterface({ input, output: promptOutput });
      prompts.question(question, resolve);
    });
  return {
    ask,
    close() {
      if (prompts) prompts.close();
      prompts = null;
    },
    showParty: (party, out = output, title) => showParty(party, out, title),
    showStatus: (state, out = output) => showStatus(state, out),
    createBattleMenu,
    createDeploymentSelector,
  };
}

module.exports = { createTerminalUI };
