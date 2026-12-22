"use strict";

function createHeadlessPresentation() {
  const noInput = () => {
    throw new Error("No interactive UI configured: pass a presentation adapter (e.g. createTerminalUI()) or supply controllers.player and partyOrder.");
  };
  return {
    ask: () => Promise.reject(new Error("No interactive UI configured: pass a presentation adapter to createBattle.")),
    close() {},
    showParty() {},
    showStatus() {},
    log() {},
    createBattleMenu: () => ({ chooseAction: noInput, showParty() {} }),
    createDeploymentSelector: () => ({
      selectFormation: noInput,
      selectFaction: noInput,
      selectMixedFormation: noInput,
    }),
  };
}

module.exports = { createHeadlessPresentation };
