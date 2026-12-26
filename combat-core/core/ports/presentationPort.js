"use strict";

const REQUIRED_PRESENTATION_METHODS = [
  "ask", "close", "showParty", "showStatus", "createBattleMenu",
  "createDeploymentSelector", "log",
];

function validatePresentationPort(port) {
  if (!port || typeof port !== "object") {
    throw new TypeError("presentationPort must be an object implementing the presentation contract.");
  }
  for (const method of REQUIRED_PRESENTATION_METHODS) {
    if (typeof port[method] !== "function") {
      throw new TypeError(`presentationPort.${method} must be a function.`);
    }
  }
  return port;
}

// Adapts the legacy UI + output pair to the explicit presentation boundary.
function createPresentationPort({ ui, output = console }) {
  if (!ui || typeof ui !== "object") throw new TypeError("ui must be an object.");
  if (!output || typeof output.log !== "function") throw new TypeError("output.log must be a function.");
  return validatePresentationPort({
    ask: (...args) => ui.ask(...args),
    close: (...args) => ui.close(...args),
    showParty: (...args) => ui.showParty(...args),
    showStatus: (...args) => ui.showStatus(...args),
    createBattleMenu: (...args) => ui.createBattleMenu(...args),
    createDeploymentSelector: (...args) => ui.createDeploymentSelector(...args),
    log: (...args) => output.log(...args),
  });
}

module.exports = { REQUIRED_PRESENTATION_METHODS, createPresentationPort, validatePresentationPort };
