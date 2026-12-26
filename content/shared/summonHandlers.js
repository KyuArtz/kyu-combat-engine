"use strict";

// Backwards-compatible alias. New profile composition should import its own
// summon handlers from the profile directory.
const { createLotcSummonHandlers } = require("../lotc/summons.js");
module.exports = {
  createLotcSummonHandlers,
  createSharedSummonHandlers: createLotcSummonHandlers,
};
