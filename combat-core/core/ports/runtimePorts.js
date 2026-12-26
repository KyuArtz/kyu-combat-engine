"use strict";

const { createEventBus } = require("../eventBus.js");
const rng = require("../rng.js");

// The default RNG port deliberately stores only serializable state on the battle.
// This keeps snapshots, previews and replay deterministic across adapters.
const defaultRngPort = Object.freeze({
  createState: (seed) => rng.createRngState(seed),
  nextFloat: (state) => rng.nextFloat(state),
});

function validateRngPort(port) {
  if (!port || typeof port.createState !== "function" || typeof port.nextFloat !== "function") {
    throw new TypeError("rngPort must implement createState(seed) and nextFloat(state).");
  }
  return port;
}

function validateEventPort(port) {
  for (const method of ["emit", "on", "onAny"]) {
    if (!port || typeof port[method] !== "function") {
      throw new TypeError(`eventPort must implement ${method}().`);
    }
  }
  return port;
}

function createDefaultEventPort(options) {
  return createEventBus(options);
}

module.exports = {
  createDefaultEventPort,
  defaultRngPort,
  validateEventPort,
  validateRngPort,
};
