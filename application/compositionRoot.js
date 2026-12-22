"use strict";

// Application boundary: selects a profile's battle factory and invokes it with
// runtime adapters/options. Profile data remains owned by content profiles.
function createProfileBattle(profile, options = {}) {
  if (!profile || typeof profile.createBattle !== "function") {
    throw new TypeError("A profile with createBattle(options) is required.");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("Battle options must be an object.");
  }
  return profile.createBattle(options);
}

module.exports = { createProfileBattle };
