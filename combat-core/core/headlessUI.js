"use strict";

// Legacy no-op presentation adapter retained for callers of the historical path.
function createHeadlessUI() {
  const noInput = () => {
    throw new Error("No interactive UI configured: pass `ui` (e.g. createTerminalUI()) or supply controllers.player and partyOrder.");
  };
  return {
    ask: () => Promise.reject(new Error("No interactive UI configured: pass `ui` to createBattle.")),
    close() {}, showParty() {}, showStatus() {},
    createBattleMenu: () => ({ chooseAction: noInput, showParty() {} }),
    createDeploymentSelector: () => ({ selectFormation: noInput, selectFaction: noInput, selectMixedFormation: noInput }),
  };
}

const UI_METHODS = ["ask", "close", "showParty", "showStatus", "createBattleMenu", "createDeploymentSelector"];
function validateUI(ui) {
  if (!ui || typeof ui !== "object") throw new TypeError("ui must be an object.");
  for (const method of UI_METHODS) if (typeof ui[method] !== "function") throw new TypeError(`ui.${method} must be a function.`);
  return ui;
}
module.exports = { createHeadlessUI, validateUI, UI_METHODS };
