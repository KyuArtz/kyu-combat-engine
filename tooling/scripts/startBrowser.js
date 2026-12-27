"use strict";

const { listProfiles } = require("../../application/profiles/index.js");
const profile = process.argv[2];
if (!listProfiles().some((entry) => entry.id === profile)) {
  console.error("Choose a registered Combat Lab profile.");
  process.exitCode = 1;
} else {
  process.env.COMBATLAB_PROFILE = profile;
  require("../../adapters/browser/server.js");
}
