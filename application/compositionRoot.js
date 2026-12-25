"use strict";

const { assertProfileContentContracts } = require("../content/contracts/index.js");

// Application boundary: selects a profile's battle factory and invokes it with
// runtime adapters/options. Profile data remains owned by content profiles.
function createProfileBattle(profile, options = {}) {
  if (!profile || typeof profile.createBattle !== "function") {
    throw new TypeError("A profile with createBattle(options) is required.");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("Battle options must be an object.");
  }
  // Re-check at the composition boundary in case a profile's exported content
  // was modified after registration (for example by an extension or test).
  assertProfileContentContracts(profile);
  return profile.createBattle(options);
}

module.exports = { createProfileBattle };
