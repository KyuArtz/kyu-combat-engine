"use strict";

const packageMetadata = require("../package.json");
const { createBattle } = require("../combat-core/core/battle.js");
const { createProfileBattle: composeProfileBattle } = require("../application/compositionRoot.js");
const profileRegistry = require("../application/profiles/index.js");
const { createEventBus } = require("../combat-core/core/eventBus.js");
const { defaultRngPort } = require("../combat-core/core/ports/runtimePorts.js");

/**
 * Public convenience factory. Accepts either a registered profile ID or a
 * profile object that implements the validated application profile contract.
 */
function createProfileBattle(profileOrId, options = {}) {
  const profile = typeof profileOrId === "string"
    ? profileRegistry.loadProfile(profileOrId)
    : profileOrId;
  return composeProfileBattle(profile, options);
}

const profiles = Object.freeze({
  register: profileRegistry.registerProfile,
  get: profileRegistry.getProfile,
  list: profileRegistry.listProfiles,
  load: profileRegistry.loadProfile,
});

// Keep this surface intentionally small. Deep implementation imports remain
// available for in-repository compatibility but are not part of the public API.
module.exports = Object.freeze({
  API_VERSION: "0.1",
  version: packageMetadata.version,
  createBattle,
  createProfileBattle,
  createEventBus,
  defaultRngPort,
  profiles,
});
