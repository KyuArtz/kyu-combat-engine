"use strict";

// Backwards-compatible facade. LOTC character passives are profile-owned.
const { createLotcPassiveHandlers } = require("../lotc/passives.js");

module.exports = {
  createLotcPassiveHandlers,
  createSharedPassiveHandlers: createLotcPassiveHandlers,
};
